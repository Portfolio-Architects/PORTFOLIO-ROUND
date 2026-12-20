import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDotEnvIfPresent, resolveRepoRoot } from './cli.js';
import {
  DEFAULT_GOOGLE_TOKEN_URI,
  GA4_READONLY_SCOPE,
  GSC_READONLY_SCOPE,
  readResponseTextBounded,
  redactSecrets,
  sliceUtf16Safe,
  validateGoogleOAuthUrl,
} from './google-auth.js';

export const DEFAULT_GOOGLE_AUTH_URI = 'https://accounts.google.com/o/oauth2/v2/auth';
export const READONLY_ANALYTICS_SCOPES = [GA4_READONLY_SCOPE, GSC_READONLY_SCOPE] as const;
const OAUTH_CODE_EXCHANGE_TIMEOUT_MS = 15_000;
const OAUTH_CALLBACK_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_OAUTH_RESPONSE_BYTES = 1024 * 1024;
const MAX_OAUTH_ERROR_BYTES = 8 * 1024;

function timingSafeEqualStrings(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function writeSecretFileAtomic(filePath: string, content: string): void {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.includes('\0')) {
    throw new Error('Invalid file path for atomic secret write.');
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Preserve original failure
    }
    throw err;
  }
}

function safeRealpath(p: string): string {
  const resolved = path.resolve(p);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

export interface DesktopOAuthClientConfig {
  clientId: string;
  clientSecret: string;
  authUri: string;
  tokenUri: string;
  projectId?: string;
}

export interface AuthorizedUserOutputFile {
  type: 'authorized_user';
  client_id: string;
  client_secret: string;
  refresh_token: string;
  token_uri: string;
  quota_project_id?: string;
  scopes: string[];
  created_at: string;
}

export function parseDesktopOAuthClientJson(raw: unknown): DesktopOAuthClientConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('OAuth client JSON must be an object.');
  }
  const root = raw as Record<string, unknown>;
  const container =
    (root.installed && typeof root.installed === 'object' && !Array.isArray(root.installed)
      ? (root.installed as Record<string, unknown>)
      : null) ??
    (root.web && typeof root.web === 'object' && !Array.isArray(root.web)
      ? (root.web as Record<string, unknown>)
      : null) ??
    root;

  const clientId = typeof container.client_id === 'string' ? container.client_id.trim() : '';
  const clientSecret =
    typeof container.client_secret === 'string' ? container.client_secret.trim() : '';
  const authUri = validateGoogleOAuthUrl(container.auth_uri, DEFAULT_GOOGLE_AUTH_URI, 'auth_uri');
  const tokenUri = validateGoogleOAuthUrl(container.token_uri, DEFAULT_GOOGLE_TOKEN_URI, 'token_uri');
  const projectId =
    typeof container.project_id === 'string' ? container.project_id.trim() || undefined : undefined;

  if (!clientId || !clientSecret) {
    throw new Error(
      'Invalid OAuth client JSON: missing client_id or client_secret. Download a Desktop App OAuth Client JSON from Google Cloud Console.',
    );
  }

  return { clientId, clientSecret, authUri, tokenUri, projectId };
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function buildGoogleOAuthAuthorizeUrl(options: {
  client: DesktopOAuthClientConfig;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  scopes?: ReadonlyArray<string>;
}): string {
  const safeAuthUri = validateGoogleOAuthUrl(
    options.client.authUri,
    DEFAULT_GOOGLE_AUTH_URI,
    'auth_uri',
  );
  const url = new URL(safeAuthUri);
  url.searchParams.set('client_id', options.client.clientId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('response_type', 'code');
  const scopes =
    Array.isArray(options.scopes) && options.scopes.length > 0
      ? options.scopes.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [...READONLY_ANALYTICS_SCOPES];
  url.searchParams.set('scope', (scopes.length > 0 ? scopes : [...READONLY_ANALYTICS_SCOPES]).join(' '));
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', options.state);
  url.searchParams.set('code_challenge', options.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export async function exchangeAuthorizationCodeForRefreshToken(options: {
  client: DesktopOAuthClientConfig;
  code: string;
  redirectUri: string;
  codeVerifier: string;
  quotaProjectId?: string;
  fetchImpl?: typeof fetch;
}): Promise<AuthorizedUserOutputFile> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const tokenUri = validateGoogleOAuthUrl(
    options.client.tokenUri,
    DEFAULT_GOOGLE_TOKEN_URI,
    'token_uri',
  );
  const body = new URLSearchParams({
    client_id: options.client.clientId,
    client_secret: options.client.clientSecret,
    code: options.code,
    code_verifier: options.codeVerifier,
    grant_type: 'authorization_code',
    redirect_uri: options.redirectUri,
  });

  const secretsToRedact = [options.client.clientSecret, options.code, options.codeVerifier];
  let res: Response;
  try {
    res = await fetchImpl(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(OAUTH_CODE_EXCHANGE_TIMEOUT_MS),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `OAuth code exchange network error: ${sliceUtf16Safe(redactSecrets(rawMsg, secretsToRedact), 300)}`,
      { cause: err },
    );
  }

  if (!res.ok) {
    const text = await readResponseTextBounded(res, MAX_OAUTH_ERROR_BYTES).catch(() => '');
    const redacted = redactSecrets(text, secretsToRedact);
    throw new Error(`OAuth code exchange failed (HTTP ${res.status}): ${sliceUtf16Safe(redacted, 300)}`);
  }

  const rawBody = await readResponseTextBounded(res, MAX_OAUTH_RESPONSE_BYTES);
  const parsed = JSON.parse(rawBody) as unknown;
  const data =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as {
          refresh_token?: string;
          scope?: string;
        })
      : {};

  if (typeof data.refresh_token !== 'string' || !data.refresh_token.trim()) {
    throw new Error(
      'Google did not return a refresh_token. Revoke prior consent in Google Account Security and retry.',
    );
  }

  return {
    type: 'authorized_user',
    client_id: options.client.clientId,
    client_secret: options.client.clientSecret,
    refresh_token: data.refresh_token,
    token_uri: tokenUri,
    quota_project_id: options.quotaProjectId?.trim() || options.client.projectId,
    scopes:
      typeof data.scope === 'string' && data.scope.trim()
        ? data.scope.split(/\s+/).filter(Boolean)
        : [...READONLY_ANALYTICS_SCOPES],
    created_at: new Date().toISOString(),
  };
}

function openBrowserBestEffort(url: string): void {
  let safeUrl: string;
  try {
    safeUrl = validateGoogleOAuthUrl(url, '', 'auth_uri');
  } catch {
    return;
  }
  if (!safeUrl) return;

  if (process.platform === 'win32') {
    // Single-quote the URL inside PowerShell so `&` query parameters are passed verbatim without splitting.
    const psEscaped = safeUrl.replace(/'/g, "''");
    execFile('powershell.exe', ['-NoProfile', '-Command', `Start-Process '${psEscaped}'`], () => {});
  } else if (process.platform === 'darwin') {
    execFile('open', [safeUrl], () => {});
  } else {
    execFile('xdg-open', [safeUrl], () => {});
  }
}

async function runInteractiveLogin(): Promise<void> {
  const repoRoot = resolveRepoRoot();
  loadDotEnvIfPresent(repoRoot);

  const clientPathRel =
    process.env.GOOGLE_OAUTH_CLIENT_PATH?.trim() || '.secrets/google-oauth-client.json';
  const outputPathRel =
    process.env.GOOGLE_ANALYTICS_KEY_PATH?.trim() || '.secrets/round-analytics-oauth.json';
  if (clientPathRel.includes('\0') || outputPathRel.includes('\0')) {
    throw new Error('Invalid OAuth credential path: NUL byte is not allowed.');
  }
  const clientPath = path.isAbsolute(clientPathRel)
    ? clientPathRel
    : path.resolve(repoRoot, clientPathRel);
  const outputPath = path.isAbsolute(outputPathRel)
    ? outputPathRel
    : path.resolve(repoRoot, outputPathRel);

  if (!fs.existsSync(clientPath) || !fs.statSync(clientPath).isFile()) {
    console.error(`OAuth client JSON not found: ${clientPath}`);
    console.error(
      '1) Open https://console.cloud.google.com/apis/credentials?project=portfolio-asset-489611',
    );
    console.error('2) Create Credentials -> OAuth client ID -> Desktop app -> Download JSON');
    console.error(`3) Save it to ${clientPath} and re-run \`npm run analytics:login\`.`);
    process.exitCode = 1;
    return;
  }

  const client = parseDesktopOAuthClientJson(JSON.parse(fs.readFileSync(clientPath, 'utf8')));
  const state = crypto.randomBytes(16).toString('hex');
  const { codeVerifier, codeChallenge } = createPkcePair();

  const authCode = await new Promise<{ code: string; redirectUri: string }>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finishResolve = (value: { code: string; redirectUri: string }) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      server.close();
      resolve(value);
    };
    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      server.close();
      reject(err);
    };

    const callbackHeaders = {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };

    const server = http.createServer((req, res) => {
      try {
        if (req.method !== 'GET') {
          res.writeHead(405, {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            Allow: 'GET',
          });
          res.end('Method not allowed');
          return;
        }
        const address = server.address();
        const port = typeof address === 'object' && address ? address.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
        const reqUrl = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
        if (reqUrl.pathname !== '/oauth2callback') {
          res.writeHead(404, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
          res.end('Not found');
          return;
        }
        const error = reqUrl.searchParams.get('error');
        const returnedState = reqUrl.searchParams.get('state');
        const code = reqUrl.searchParams.get('code');

        if (error) {
          res.writeHead(400, callbackHeaders);
          res.end('<h2>인증이 취소되었습니다. 창을 닫아 주세요.</h2>');
          finishReject(new Error(`Google OAuth returned error: ${error}`));
          return;
        }
        if (!code || !returnedState || !timingSafeEqualStrings(returnedState, state)) {
          res.writeHead(400, callbackHeaders);
          res.end('<h2>인증 상태 검증에 실패했습니다.</h2>');
          finishReject(new Error('Invalid OAuth callback state or missing authorization code.'));
          return;
        }

        res.writeHead(200, callbackHeaders);
        res.end(
          '<h2>GA4 + Search Console 읽기 전용 인증이 완료되었습니다. 이 창을 닫으셔도 됩니다.</h2>',
        );
        finishResolve({ code, redirectUri });
      } catch (err) {
        finishReject(err);
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address !== 'object') {
        finishReject(new Error('Failed to bind local OAuth callback port.'));
        return;
      }
      timer = setTimeout(() => {
        finishReject(new Error('Timed out waiting for Google OAuth browser callback (5m).'));
      }, OAUTH_CALLBACK_TIMEOUT_MS);
      const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;
      const authorizeUrl = buildGoogleOAuthAuthorizeUrl({
        client,
        redirectUri,
        state,
        codeChallenge,
      });
      console.log('Opening browser for read-only GA4 + Search Console OAuth consent...');
      console.log(`If it did not open automatically, visit:\n${authorizeUrl}\n`);
      openBrowserBestEffort(authorizeUrl);
    });

    server.on('error', finishReject);
  });

  const saved = await exchangeAuthorizationCodeForRefreshToken({
    client,
    code: authCode.code,
    redirectUri: authCode.redirectUri,
    codeVerifier,
    quotaProjectId: process.env.GOOGLE_ANALYTICS_QUOTA_PROJECT || client.projectId,
  });

  writeSecretFileAtomic(outputPath, `${JSON.stringify(saved, null, 2)}\n`);
  console.log(`Saved read-only OAuth credentials to ${outputPath}`);
  console.log('Next: run `npm run analytics:check` or `npm run analytics:remote` to verify live data.');
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  safeRealpath(process.argv[1]).toLowerCase() ===
    safeRealpath(fileURLToPath(import.meta.url)).toLowerCase();

if (isDirectExecution) {
  runInteractiveLogin().catch((err) => {
    const rawMsg = err instanceof Error ? err.message : String(err);
    console.error(redactSecrets(rawMsg, [process.env.GOOGLE_ANALYTICS_KEY_JSON]));
    process.exitCode = 1;
  });
}
