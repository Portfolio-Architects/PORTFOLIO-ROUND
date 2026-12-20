const EDITOR_COOKIE_NAME = 'round_editor_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return new Uint8Array(digest);
}

/**
 * Timing-safe string equality via fixed-length SHA-256 digest comparison
 * so neither content nor length leaks over timing side channels.
 */
export async function constantTimeStringEqual(a: string, b: string): Promise<boolean> {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const [hashA, hashB] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  let diff = 0;
  for (let i = 0; i < hashA.length; i += 1) {
    diff |= hashA[i]! ^ hashB[i]!;
  }
  return diff === 0;
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const keyBytes = await sha256Bytes(`round-editor-hmac-v1:${secret}`);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(payload));
  return toHex(new Uint8Array(sig));
}

export function resolveEditorSecret(locals: App.Locals | undefined): string | null {
  const env = locals?.runtime?.env;
  const procEnv = typeof process !== 'undefined' && process.env ? process.env : undefined;
  const candidates = [
    env?.EDITOR_PASSWORD,
    procEnv?.EDITOR_PASSWORD,
    env?.INGEST_API_TOKEN,
    procEnv?.INGEST_API_TOKEN,
  ];
  for (const raw of candidates) {
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.length >= 4) return trimmed;
    }
  }
  return null;
}

export function isLocalDevEditorBypassAllowed(url: URL, secret: string | null): boolean {
  if (secret || !url || typeof url.hostname !== 'string') return false;
  const isDevBuild = Boolean(import.meta.env?.DEV);
  if (!isDevBuild) return false;
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

export function parseCookieHeader(cookieHeader: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (typeof cookieHeader !== 'string' || !cookieHeader) return map;
  let start = 0;
  let scannedSegments = 0;
  while (start < cookieHeader.length && scannedSegments < 200 && map.size < 100) {
    const semiIdx = cookieHeader.indexOf(';', start);
    const end = semiIdx === -1 ? cookieHeader.length : semiIdx;
    scannedSegments += 1;
    const eqIdx = cookieHeader.indexOf('=', start);
    if (eqIdx > start && eqIdx < end) {
      const key = cookieHeader.slice(start, eqIdx).trim();
      const val = cookieHeader.slice(eqIdx + 1, end).trim();
      if (key && !map.has(key)) {
        map.set(key, val);
      }
    }
    if (semiIdx === -1) break;
    start = semiIdx + 1;
  }
  return map;
}

export async function createEditorSessionToken(
  secret: string,
  nowMs = Date.now(),
): Promise<string> {
  const safeNow = Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
  const exp = safeNow + SESSION_TTL_MS;
  const payload = `v1.${exp}`;
  const sig = await signPayload(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifyEditorSessionToken(
  token: string | undefined,
  secret: string | null,
  nowMs = Date.now(),
): Promise<boolean> {
  if (
    typeof token !== 'string' ||
    typeof secret !== 'string' ||
    !token ||
    !secret ||
    token.length > 128 ||
    !Number.isFinite(nowMs)
  ) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const expRaw = parts[1] ?? '';
  const providedSig = parts[2] ?? '';
  if (!/^\d{13,15}$/.test(expRaw) || !/^[0-9a-f]{64}$/.test(providedSig)) {
    return false;
  }
  const exp = Number(expRaw);
  if (!Number.isSafeInteger(exp) || exp <= nowMs || exp > nowMs + SESSION_TTL_MS + 60_000) {
    return false;
  }
  const expectedSig = await signPayload(`v1.${expRaw}`, secret);
  return constantTimeStringEqual(providedSig, expectedSig);
}

export async function isRequestEditorAuthenticated(
  request: Request,
  url: URL,
  locals: App.Locals | undefined,
): Promise<{ authenticated: boolean; localDevBypass: boolean; configured: boolean }> {
  const secret = resolveEditorSecret(locals);
  if (isLocalDevEditorBypassAllowed(url, secret)) {
    return { authenticated: true, localDevBypass: true, configured: true };
  }
  if (!secret) {
    return { authenticated: false, localDevBypass: false, configured: false };
  }
  const cookies = parseCookieHeader(request?.headers?.get('Cookie') ?? null);
  const token = cookies.get(EDITOR_COOKIE_NAME);
  const valid = await verifyEditorSessionToken(token, secret);
  return { authenticated: valid, localDevBypass: false, configured: true };
}

export function buildEditorSessionCookie(token: string, url: URL): string {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const secureAttr = url?.protocol === 'https:' ? '; Secure' : '';
  const safeToken = typeof token === 'string' ? token.replace(/[^A-Za-z0-9._-]/g, '') : '';
  return `${EDITOR_COOKIE_NAME}=${safeToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}${secureAttr}`;
}

export function buildClearEditorSessionCookie(url: URL): string {
  const secureAttr = url?.protocol === 'https:' ? '; Secure' : '';
  return `${EDITOR_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureAttr}`;
}

export function isSameOriginMutation(
  request: Request,
  url: URL,
  locals: App.Locals | undefined,
): boolean {
  if (!request?.headers || !url?.origin || url.origin === 'null') return false;
  const originHeader = request.headers.get('Origin')?.trim();
  if (!originHeader || originHeader === 'null' || /\p{Cc}/u.test(originHeader)) return false;
  const allowedOrigins = new Set<string>([url.origin]);
  const rawPublicOrigin = locals?.runtime?.env?.PUBLIC_SITE_URL;
  const publicOrigin = typeof rawPublicOrigin === 'string' ? rawPublicOrigin.trim() : '';
  if (publicOrigin && !/\p{Cc}/u.test(publicOrigin)) {
    try {
      const parsed = new URL(publicOrigin);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        !parsed.username &&
        !parsed.password &&
        parsed.origin &&
        parsed.origin !== 'null'
      ) {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // ignore malformed PUBLIC_SITE_URL
    }
  }
  return allowedOrigins.has(originHeader);
}
