import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_GOOGLE_TOKEN_URI = 'https://oauth2.googleapis.com/token';
export const GA4_READONLY_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
export const GSC_READONLY_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';

const ALLOWED_GOOGLE_OAUTH_HOSTS = new Set<string>([
  'oauth2.googleapis.com',
  'accounts.google.com',
  'www.googleapis.com',
]);

const DEFAULT_OAUTH_TIMEOUT_MS = 15_000;
const CONTROL_CHAR_RE = /\p{Cc}/u;
const MAX_OAUTH_RESPONSE_BYTES = 1024 * 1024;
const MAX_OAUTH_ERROR_BYTES = 8 * 1024;

export function sliceUtf16Safe(input: string, maxLen: number): string {
  if (typeof input !== 'string' || !Number.isFinite(maxLen) || maxLen <= 0) return '';
  const limit = Math.floor(maxLen);
  if (input.length <= limit) return input;
  let end = limit;
  const lastCode = input.charCodeAt(end - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    end -= 1;
  }
  return input.slice(0, end);
}

const NON_PRINTABLE_ASCII_RE = /[^\x20-\x7e]/;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

export async function readResponseTextBounded(res: Response, maxBytes: number): Promise<string> {
  if (!res) return '';
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await res.body?.cancel().catch(() => {});
    return '';
  }
  const limit = Math.floor(maxBytes);
  if (!res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    return sliceUtf16Safe(text, limit);
  }
  if (res.body.locked) {
    return '';
  }
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const decoder = new TextDecoder('utf-8');
  let received = 0;
  let result = '';
  let truncated = false;
  try {
    reader = res.body.getReader();
    while (received < limit) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = limit - received;
      if (value.byteLength < remaining) {
        result += decoder.decode(value, { stream: true });
        received += value.byteLength;
      } else {
        result += decoder.decode(
          value.byteLength === remaining ? value : value.subarray(0, remaining),
          { stream: true },
        );
        received += remaining;
        truncated = true;
        break;
      }
    }
    if (truncated) {
      await reader.cancel().catch(() => {});
    }
    result += decoder.decode();
  } finally {
    reader?.releaseLock();
  }
  return result;
}

export function buildGoogleAuthHeaders(
  accessToken: string,
  quotaProjectId?: string,
  contentType?: string,
): Record<string, string> {
  const token = typeof accessToken === 'string' ? accessToken.trim() : '';
  if (!token || CONTROL_CHAR_RE.test(token) || /\s/.test(token) || NON_PRINTABLE_ASCII_RE.test(token)) {
    throw new Error('Invalid Google OAuth access token.');
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  const project = typeof quotaProjectId === 'string' ? quotaProjectId.trim() : '';
  if (project) {
    if (
      CONTROL_CHAR_RE.test(project) ||
      /\s/.test(project) ||
      NON_PRINTABLE_ASCII_RE.test(project)
    ) {
      throw new Error('Invalid Google quota project ID.');
    }
    headers['x-goog-user-project'] = project;
  }
  if (typeof contentType === 'string' && contentType.trim()) {
    const cleanType = contentType.trim();
    if (CONTROL_CHAR_RE.test(cleanType) || NON_PRINTABLE_ASCII_RE.test(cleanType)) {
      throw new Error('Invalid Content-Type header value.');
    }
    headers['Content-Type'] = cleanType;
  }
  return headers;
}

export function validateGoogleOAuthUrl(
  rawUrl: unknown,
  fallback: string,
  fieldName = 'token_uri',
): string {
  if (rawUrl === undefined || rawUrl === null) return fallback;
  if (typeof rawUrl !== 'string') {
    throw new Error(`Invalid Google OAuth ${fieldName}: expected a string URL.`);
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (/[\s\p{Cc}]/u.test(trimmed) || LONE_SURROGATE_RE.test(trimmed)) {
    throw new Error(`Invalid Google OAuth ${fieldName}: URL must not contain whitespace, control, or malformed surrogate characters.`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid Google OAuth ${fieldName}: malformed URL.`);
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    !ALLOWED_GOOGLE_OAUTH_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    throw new Error(
      `Invalid Google OAuth ${fieldName}: untrusted host "${parsed.hostname}" (only verified Google OAuth HTTPS endpoints are allowed).`,
    );
  }
  return parsed.toString();
}

export function redactSecrets(text: string, secrets: ReadonlyArray<string | undefined>): string {
  if (typeof text !== 'string') return '';
  let out = text.replace(/(Authorization\s*:\s*Bearer\s+)[^\s"',;]+/gi, '$1[REDACTED]');
  if (!Array.isArray(secrets)) return out;
  for (const raw of secrets) {
    if (typeof raw !== 'string' || raw.length < 4) continue;
    out = out.split(raw).join('[REDACTED]');
    try {
      const encoded = encodeURIComponent(raw);
      if (encoded !== raw && encoded.length >= 4) {
        out = out.split(encoded).join('[REDACTED]');
      }
    } catch {
      // Skip URI encoding when secret contains lone UTF-16 surrogates
    }
  }
  return out;
}

export interface GoogleServiceAccountCredentials {
  kind: 'service_account';
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
  projectId?: string;
}

export interface GoogleAuthorizedUserCredentials {
  kind: 'authorized_user';
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  tokenUri: string;
  quotaProjectId?: string;
  accountLabel?: string;
}

export type GoogleAnalyticsCredentials =
  | GoogleServiceAccountCredentials
  | GoogleAuthorizedUserCredentials;

export interface LoadCredentialsOptions {
  repoRoot: string;
  keyPath?: string;
  keyJson?: string;
  quotaProjectOverride?: string;
}

export interface TokenExchangeOptions {
  credentials: GoogleAnalyticsCredentials;
  scopes: ReadonlyArray<string>;
  nowSeconds?: number;
  fetchImpl?: typeof fetch;
}

export interface GoogleAccessToken {
  accessToken: string;
  expiresIn: number;
  tokenType: string;
  quotaProjectId?: string;
}

function base64UrlEncode(input: string | Buffer): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export function describeCredentialIdentity(credentials: GoogleAnalyticsCredentials): string {
  if (credentials.kind === 'service_account') {
    return `Service Account (${credentials.clientEmail})`;
  }
  const suffix = credentials.quotaProjectId ? `, quota: ${credentials.quotaProjectId}` : '';
  const acct = credentials.accountLabel ? `${credentials.accountLabel}` : 'authorized_user';
  return `OAuth Read-Only (${acct}${suffix})`;
}

function parseCredentialsObject(
  raw: unknown,
  sourceLabel: string,
  quotaProjectOverride?: string,
): GoogleAnalyticsCredentials {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Invalid Google credential JSON (${sourceLabel}): expected an object.`);
  }
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === 'string' ? obj.type.trim() : '';
  const tokenUri = validateGoogleOAuthUrl(obj.token_uri, DEFAULT_GOOGLE_TOKEN_URI, 'token_uri');

  if (type === 'authorized_user' || typeof obj.refresh_token === 'string') {
    const clientId = typeof obj.client_id === 'string' ? obj.client_id.trim() : '';
    const clientSecret = typeof obj.client_secret === 'string' ? obj.client_secret.trim() : '';
    const refreshToken = typeof obj.refresh_token === 'string' ? obj.refresh_token.trim() : '';
    const quotaFromFile =
      typeof obj.quota_project_id === 'string' ? obj.quota_project_id.trim() : '';
    const quotaProjectId = quotaProjectOverride?.trim() || quotaFromFile || undefined;
    const accountLabel = typeof obj.account === 'string' ? obj.account.trim() || undefined : undefined;

    if (!clientId || !clientSecret || !refreshToken) {
      throw new Error(
        `Invalid authorized_user JSON (${sourceLabel}): missing client_id, client_secret, or refresh_token.`,
      );
    }

    return {
      kind: 'authorized_user',
      clientId,
      clientSecret,
      refreshToken,
      tokenUri,
      quotaProjectId,
      accountLabel,
    };
  }

  const clientEmail = typeof obj.client_email === 'string' ? obj.client_email.trim() : '';
  const privateKeyRaw = typeof obj.private_key === 'string' ? obj.private_key : '';
  const privateKey = privateKeyRaw.replace(/\\n/g, '\n').trim();
  const projectId = typeof obj.project_id === 'string' ? obj.project_id.trim() : undefined;

  if (!clientEmail || !clientEmail.includes('@')) {
    throw new Error(`Invalid service account JSON (${sourceLabel}): missing valid client_email.`);
  }
  if (!privateKey.includes('BEGIN') || !privateKey.includes('PRIVATE KEY')) {
    throw new Error(`Invalid service account JSON (${sourceLabel}): missing PEM private_key.`);
  }

  return {
    kind: 'service_account',
    clientEmail,
    privateKey,
    tokenUri,
    projectId,
  };
}

export function loadAnalyticsCredentials(
  options: LoadCredentialsOptions,
): GoogleAnalyticsCredentials {
  const safeOptions = options && typeof options === 'object' ? options : { repoRoot: process.cwd() };
  const inlineJson = typeof safeOptions.keyJson === 'string' ? safeOptions.keyJson.trim() : '';
  if (inlineJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(inlineJson);
    } catch {
      throw new Error('Failed to parse GOOGLE_ANALYTICS_KEY_JSON as valid JSON.');
    }
    return parseCredentialsObject(parsed, 'GOOGLE_ANALYTICS_KEY_JSON', safeOptions.quotaProjectOverride);
  }

  const keyPathRaw = typeof safeOptions.keyPath === 'string' ? safeOptions.keyPath.trim() : '';
  if (!keyPathRaw) {
    throw new Error(
      'Missing GOOGLE_ANALYTICS_KEY_PATH (or GOOGLE_ANALYTICS_KEY_JSON). Run `npm run analytics:login` or set it in .env.',
    );
  }
  if (keyPathRaw.includes('\0')) {
    throw new Error('Invalid GOOGLE_ANALYTICS_KEY_PATH: NUL byte is not allowed.');
  }

  const baseRoot = typeof safeOptions.repoRoot === 'string' && safeOptions.repoRoot ? safeOptions.repoRoot : process.cwd();
  const resolvedPath = path.isAbsolute(keyPathRaw)
    ? keyPathRaw
    : path.resolve(baseRoot, keyPathRaw);

  if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
    throw new Error(
      `Google analytics credential file not found at ${resolvedPath}. Run \`npm run analytics:login\` on PC to authorize read-only GA4 + Search Console access.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
  } catch {
    throw new Error(`Failed to parse Google analytics credential file at ${resolvedPath}`);
  }
  return parseCredentialsObject(parsed, resolvedPath, safeOptions.quotaProjectOverride);
}

/** Backward-compatible alias for service-account-only callers. */
export const loadServiceAccountCredentials = loadAnalyticsCredentials;

export function createSignedJwtAssertion(options: {
  credentials: GoogleServiceAccountCredentials;
  scopes: ReadonlyArray<string>;
  nowSeconds?: number;
}): string {
  const rawScopes: readonly unknown[] = Array.isArray(options?.scopes) ? options.scopes : [];
  const scopes = rawScopes
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.trim())
    .filter(Boolean);
  if (scopes.length === 0) {
    throw new Error('At least one OAuth scope is required.');
  }

  const iat =
    typeof options.nowSeconds === 'number' && Number.isFinite(options.nowSeconds) && options.nowSeconds >= 0
      ? Math.floor(options.nowSeconds)
      : Math.floor(Date.now() / 1000);
  const exp = iat + 3600;

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: options.credentials.clientEmail,
      scope: scopes.join(' '),
      aud: options.credentials.tokenUri,
      iat,
      exp,
    }),
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(options.credentials.privateKey));

  return `${signingInput}.${signature}`;
}

export async function fetchGoogleAccessToken(
  options: TokenExchangeOptions,
): Promise<GoogleAccessToken> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const tokenUri = validateGoogleOAuthUrl(
    options.credentials.tokenUri,
    DEFAULT_GOOGLE_TOKEN_URI,
    'token_uri',
  );
  const secretsToRedact =
    options.credentials.kind === 'authorized_user'
      ? [options.credentials.clientSecret, options.credentials.refreshToken]
      : [options.credentials.privateKey];

  const body =
    options.credentials.kind === 'authorized_user'
      ? new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: options.credentials.clientId,
          client_secret: options.credentials.clientSecret,
          refresh_token: options.credentials.refreshToken,
        })
      : new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion: createSignedJwtAssertion({
            credentials: { ...options.credentials, tokenUri },
            scopes: options.scopes,
            nowSeconds: options.nowSeconds,
          }),
        });

  let res: Response;
  try {
    res = await fetchImpl(tokenUri, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(DEFAULT_OAUTH_TIMEOUT_MS),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Google OAuth2 token exchange network error: ${sliceUtf16Safe(redactSecrets(rawMsg, secretsToRedact), 300)}`,
      { cause: err },
    );
  }

  if (!res.ok) {
    const errText = await readResponseTextBounded(res, MAX_OAUTH_ERROR_BYTES).catch(() => '');
    throw new Error(
      `Google OAuth2 token exchange failed (HTTP ${res.status}): ${sliceUtf16Safe(redactSecrets(errText, secretsToRedact), 300)}`,
    );
  }

  const rawBody = await readResponseTextBounded(res, MAX_OAUTH_RESPONSE_BYTES);
  const parsed = JSON.parse(rawBody) as unknown;
  const data =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as {
          access_token?: string;
          expires_in?: number;
          token_type?: string;
        })
      : {};

  if (typeof data.access_token !== 'string' || !data.access_token.trim()) {
    throw new Error('Google OAuth2 response did not include access_token.');
  }

  return {
    accessToken: data.access_token,
    expiresIn:
      typeof data.expires_in === 'number' && Number.isFinite(data.expires_in) && data.expires_in > 0
        ? data.expires_in
        : 3600,
    tokenType: typeof data.token_type === 'string' && data.token_type.trim() ? data.token_type : 'Bearer',
    quotaProjectId:
      options.credentials.kind === 'authorized_user'
        ? options.credentials.quotaProjectId
        : undefined,
  };
}
