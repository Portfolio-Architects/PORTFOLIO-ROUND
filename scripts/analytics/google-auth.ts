import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_GOOGLE_TOKEN_URI = 'https://oauth2.googleapis.com/token';
export const GA4_READONLY_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
export const GSC_READONLY_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';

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
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Invalid Google credential JSON (${sourceLabel}): expected an object.`);
  }
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === 'string' ? obj.type.trim() : '';
  const tokenUri =
    typeof obj.token_uri === 'string' && obj.token_uri.trim().startsWith('https://')
      ? obj.token_uri.trim()
      : DEFAULT_GOOGLE_TOKEN_URI;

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
  const inlineJson = options.keyJson?.trim();
  if (inlineJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(inlineJson);
    } catch {
      throw new Error('Failed to parse GOOGLE_ANALYTICS_KEY_JSON as valid JSON.');
    }
    return parseCredentialsObject(parsed, 'GOOGLE_ANALYTICS_KEY_JSON', options.quotaProjectOverride);
  }

  const keyPathRaw = options.keyPath?.trim();
  if (!keyPathRaw) {
    throw new Error(
      'Missing GOOGLE_ANALYTICS_KEY_PATH (or GOOGLE_ANALYTICS_KEY_JSON). Run `npm run analytics:login` or set it in .env.',
    );
  }

  const resolvedPath = path.isAbsolute(keyPathRaw)
    ? keyPathRaw
    : path.resolve(options.repoRoot, keyPathRaw);

  if (!fs.existsSync(resolvedPath)) {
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
  return parseCredentialsObject(parsed, resolvedPath, options.quotaProjectOverride);
}

/** Backward-compatible alias for service-account-only callers. */
export const loadServiceAccountCredentials = loadAnalyticsCredentials;

export function createSignedJwtAssertion(options: {
  credentials: GoogleServiceAccountCredentials;
  scopes: ReadonlyArray<string>;
  nowSeconds?: number;
}): string {
  const scopes = options.scopes.map((s) => s.trim()).filter(Boolean);
  if (scopes.length === 0) {
    throw new Error('At least one OAuth scope is required.');
  }

  const iat = options.nowSeconds ?? Math.floor(Date.now() / 1000);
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
            credentials: options.credentials,
            scopes: options.scopes,
            nowSeconds: options.nowSeconds,
          }),
        });

  const res = await fetchImpl(options.credentials.tokenUri, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Google OAuth2 token exchange failed (HTTP ${res.status}): ${errText.slice(0, 300)}`,
    );
  }

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    token_type?: string;
  };

  if (!data.access_token) {
    throw new Error('Google OAuth2 response did not include access_token.');
  }

  return {
    accessToken: data.access_token,
    expiresIn: typeof data.expires_in === 'number' ? data.expires_in : 3600,
    tokenType: data.token_type ?? 'Bearer',
    quotaProjectId:
      options.credentials.kind === 'authorized_user'
        ? options.credentials.quotaProjectId
        : undefined,
  };
}
