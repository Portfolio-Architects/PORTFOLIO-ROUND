export interface AdminUser {
  email: string;
  mode: 'cloudflare_access' | 'dev_bypass';
}

export interface AdminAuthEnv {
  ADMIN_DEV_BYPASS?: string;
  ADMIN_DEV_EMAIL?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
}

export interface AuthResult {
  authenticated: boolean;
  user?: AdminUser;
  reason?: string;
}

interface JwkKey {
  kid?: string;
  kty: string;
  alg?: string;
  n?: string;
  e?: string;
}

const jwksCache = new Map<string, { expiresAt: number; keys: JwkKey[] }>();

function base64UrlToUint8Array(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart<T>(part: string): T {
  const bytes = base64UrlToUint8Array(part);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

export function isLocalhostRequest(request: Request): boolean {
  try {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

export function extractAccessJwt(request: Request): string | null {
  const headerToken = request.headers.get('Cf-Access-Jwt-Assertion')?.trim();
  if (headerToken) return headerToken;

  const cookieHeader = request.headers.get('Cookie') ?? '';
  for (const cookie of cookieHeader.split(';')) {
    const [k, ...rest] = cookie.trim().split('=');
    if (k === 'CF_Authorization' && rest.length > 0) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

async function fetchJwks(
  teamDomain: string,
  fetchFn: typeof fetch,
  forceRefresh = false,
): Promise<JwkKey[]> {
  const normalizedDomain = teamDomain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const now = Date.now();
  const cached = jwksCache.get(normalizedDomain);
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.keys;
  }

  const res = await fetchFn(`https://${normalizedDomain}/cdn-cgi/access/certs`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Cloudflare Access JWKS (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = data.keys ?? [];
  jwksCache.set(normalizedDomain, { expiresAt: now + 5 * 60 * 1000, keys });
  return keys;
}

export async function verifyCloudflareAccessJwt(
  token: string,
  teamDomain: string,
  expectedAud: string,
  options: { fetchFn?: typeof fetch; jwksOverride?: JwkKey[]; nowSeconds?: number } = {},
): Promise<AuthResult> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { authenticated: false, reason: 'Malformed JWT' };
  }
  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];

  let header: { kid?: string; alg?: string };
  let payload: { aud?: string | string[]; iss?: string; exp?: number; nbf?: number; email?: string; sub?: string };
  try {
    header = decodeJwtPart(headerB64);
    payload = decodeJwtPart(payloadB64);
  } catch {
    return { authenticated: false, reason: 'Invalid JWT JSON payload' };
  }

  if (header.alg !== 'RS256') {
    return { authenticated: false, reason: 'Unsupported JWT algorithm' };
  }

  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { authenticated: false, reason: 'JWT expired' };
  }
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 60) {
    return { authenticated: false, reason: 'JWT not yet valid' };
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
  if (!audiences.includes(expectedAud)) {
    return { authenticated: false, reason: 'JWT audience mismatch' };
  }

  const normalizedDomain = teamDomain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const expectedIssuer = `https://${normalizedDomain}`;
  if (payload.iss !== expectedIssuer) {
    return { authenticated: false, reason: 'JWT issuer mismatch' };
  }

  let keys = options.jwksOverride ?? (await fetchJwks(normalizedDomain, options.fetchFn ?? fetch));
  let matchingKey = keys.find((k) => (!header.kid || k.kid === header.kid) && k.kty === 'RSA');
  if (!matchingKey && !options.jwksOverride && header.kid) {
    // Handle Cloudflare Access key rotation cleanly with a single forced JWKS refresh
    keys = await fetchJwks(normalizedDomain, options.fetchFn ?? fetch, true);
    matchingKey = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  }
  if (!matchingKey) {
    return { authenticated: false, reason: 'No matching JWKS key found' };
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    matchingKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlToUint8Array(sigB64);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signatureBytes,
    signingInput,
  );

  if (!valid) {
    return { authenticated: false, reason: 'JWT signature verification failed' };
  }

  return {
    authenticated: true,
    user: {
      email: payload.email || payload.sub || 'cf-access-admin',
      mode: 'cloudflare_access',
    },
  };
}

/**
 * Authenticates /admin/* and /api/admin/* requests.
 * - Production: strictly requires valid Cloudflare Access JWT (RS256 verified against JWKS).
 * - Local dev: allows explicit ADMIN_DEV_BYPASS=true ONLY on localhost when CF_ACCESS_AUD is unset.
 */
export async function authenticateAdminRequest(
  request: Request,
  env: AdminAuthEnv,
  options: { fetchFn?: typeof fetch; jwksOverride?: JwkKey[]; nowSeconds?: number } = {},
): Promise<AuthResult> {
  const cfDomain = env.CF_ACCESS_TEAM_DOMAIN?.trim() ?? '';
  const cfAud = env.CF_ACCESS_AUD?.trim() ?? '';

  // Explicit local development bypass ONLY on localhost when production Cloudflare Access is not configured
  if (env.ADMIN_DEV_BYPASS === 'true' && !cfAud && isLocalhostRequest(request)) {
    return {
      authenticated: true,
      user: {
        email: env.ADMIN_DEV_EMAIL?.trim() || 'editor@localhost',
        mode: 'dev_bypass',
      },
    };
  }

  if (!cfDomain || !cfAud) {
    return {
      authenticated: false,
      reason: 'Cloudflare Access is not configured and local dev bypass is disabled.',
    };
  }

  const token = extractAccessJwt(request);
  if (!token) {
    return {
      authenticated: false,
      reason: 'Missing Cf-Access-Jwt-Assertion header or CF_Authorization cookie.',
    };
  }

  try {
    return await verifyCloudflareAccessJwt(token, cfDomain, cfAud, options);
  } catch (err) {
    return {
      authenticated: false,
      reason: `Access JWT verification error: ${(err as Error).message}`,
    };
  }
}

/**
 * Constant-time Bearer token comparison for /api/ingest/* endpoints.
 */
export function verifyBearerToken(request: Request, expectedToken: string | undefined): boolean {
  const expected = expectedToken?.trim();
  if (!expected) return false;
  const authHeader = request.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7).trim();
  if (provided.length !== expected.length) return false;

  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}
