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
} from './google-auth.js';

export const DEFAULT_GOOGLE_AUTH_URI = 'https://accounts.google.com/o/oauth2/v2/auth';
export const READONLY_ANALYTICS_SCOPES = [GA4_READONLY_SCOPE, GSC_READONLY_SCOPE] as const;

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
  if (!raw || typeof raw !== 'object') {
    throw new Error('OAuth client JSON must be an object.');
  }
  const root = raw as Record<string, unknown>;
  const container =
    (root.installed && typeof root.installed === 'object'
      ? (root.installed as Record<string, unknown>)
      : null) ??
    (root.web && typeof root.web === 'object' ? (root.web as Record<string, unknown>) : null) ??
    root;

  const clientId = typeof container.client_id === 'string' ? container.client_id.trim() : '';
  const clientSecret =
    typeof container.client_secret === 'string' ? container.client_secret.trim() : '';
  const authUri =
    typeof container.auth_uri === 'string' && container.auth_uri.trim().startsWith('https://')
      ? container.auth_uri.trim()
      : DEFAULT_GOOGLE_AUTH_URI;
  const tokenUri =
    typeof container.token_uri === 'string' && container.token_uri.trim().startsWith('https://')
      ? container.token_uri.trim()
      : DEFAULT_GOOGLE_TOKEN_URI;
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
  const url = new URL(options.client.authUri);
  url.searchParams.set('client_id', options.client.clientId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set(
    'scope',
    (options.scopes ?? READONLY_ANALYTICS_SCOPES).join(' '),
  );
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
  const body = new URLSearchParams({
    client_id: options.client.clientId,
    client_secret: options.client.clientSecret,
    code: options.code,
    code_verifier: options.codeVerifier,
    grant_type: 'authorization_code',
    redirect_uri: options.redirectUri,
  });

  const res = await fetchImpl(options.client.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`OAuth code exchange failed (HTTP ${res.status}): ${text.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    refresh_token?: string;
    scope?: string;
  };

  if (!data.refresh_token) {
    throw new Error(
      'Google did not return a refresh_token. Revoke prior consent in Google Account Security and retry.',
    );
  }

  return {
    type: 'authorized_user',
    client_id: options.client.clientId,
    client_secret: options.client.clientSecret,
    refresh_token: data.refresh_token,
    token_uri: options.client.tokenUri,
    quota_project_id: options.quotaProjectId?.trim() || options.client.projectId,
    scopes: data.scope ? data.scope.split(/\s+/).filter(Boolean) : [...READONLY_ANALYTICS_SCOPES],
    created_at: new Date().toISOString(),
  };
}

function openBrowserBestEffort(url: string): void {
  if (process.platform === 'win32') {
    // Single-quote the URL inside PowerShell so `&` query parameters are passed verbatim without splitting.
    const psEscaped = url.replace(/'/g, "''");
    execFile('powershell.exe', ['-NoProfile', '-Command', `Start-Process '${psEscaped}'`], () => {});
  } else if (process.platform === 'darwin') {
    execFile('open', [url], () => {});
  } else {
    execFile('xdg-open', [url], () => {});
  }
}

async function runInteractiveLogin(): Promise<void> {
  const repoRoot = resolveRepoRoot();
  loadDotEnvIfPresent(repoRoot);

  const clientPathRel =
    process.env.GOOGLE_OAUTH_CLIENT_PATH?.trim() || '.secrets/google-oauth-client.json';
  const clientPath = path.isAbsolute(clientPathRel)
    ? clientPathRel
    : path.resolve(repoRoot, clientPathRel);

  const outputPathRel =
    process.env.GOOGLE_ANALYTICS_KEY_PATH?.trim() || '.secrets/round-analytics-oauth.json';
  const outputPath = path.isAbsolute(outputPathRel)
    ? outputPathRel
    : path.resolve(repoRoot, outputPathRel);

  if (!fs.existsSync(clientPath)) {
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
    const server = http.createServer((req, res) => {
      try {
        const address = server.address();
        const port = typeof address === 'object' && address ? address.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
        const reqUrl = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
        if (reqUrl.pathname !== '/oauth2callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const error = reqUrl.searchParams.get('error');
        const returnedState = reqUrl.searchParams.get('state');
        const code = reqUrl.searchParams.get('code');

        if (error) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h2>인증이 취소되었습니다. 창을 닫아 주세요.</h2>');
          server.close();
          reject(new Error(`Google OAuth returned error: ${error}`));
          return;
        }
        if (!code || returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h2>인증 상태 검증에 실패했습니다.</h2>');
          server.close();
          reject(new Error('Invalid OAuth callback state or missing authorization code.'));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<h2>GA4 + Search Console 읽기 전용 인증이 완료되었습니다. 이 창을 닫으셔도 됩니다.</h2>',
        );
        server.close();
        resolve({ code, redirectUri });
      } catch (err) {
        server.close();
        reject(err);
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address !== 'object') {
        server.close();
        reject(new Error('Failed to bind local OAuth callback port.'));
        return;
      }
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

    server.on('error', reject);
  });

  const saved = await exchangeAuthorizationCodeForRefreshToken({
    client,
    code: authCode.code,
    redirectUri: authCode.redirectUri,
    codeVerifier,
    quotaProjectId: process.env.GOOGLE_ANALYTICS_QUOTA_PROJECT || client.projectId,
  });

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(saved, null, 2)}\n`, 'utf8');
  console.log(`Saved read-only OAuth credentials to ${outputPath}`);
  console.log('Next: run `npm run analytics:check` or `npm run analytics:remote` to verify live data.');
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runInteractiveLogin().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
