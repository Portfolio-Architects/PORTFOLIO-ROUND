const MAX_BEARER_TOKEN_LENGTH = 4096;
const textEncoder = new TextEncoder();

/**
 * Computes lowercase hex SHA-256 digest via Web Crypto API (Cloudflare Workers compatible).
 */
export async function sha256Hex(input: string): Promise<string> {
  const safeInput = typeof input === 'string' ? input : '';
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(safeInput));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Resolves the configured INGEST_API_TOKEN from Cloudflare runtime env or Node process.env.
 */
export function readIngestToken(locals: App.Locals | undefined): string | undefined {
  const rawRuntime = locals?.runtime?.env?.INGEST_API_TOKEN;
  const fromRuntime = typeof rawRuntime === 'string' ? rawRuntime.trim() : '';
  if (fromRuntime) return fromRuntime;
  const rawProcess =
    typeof process !== 'undefined' && process.env ? process.env.INGEST_API_TOKEN : undefined;
  const fromProcess = typeof rawProcess === 'string' ? rawProcess.trim() : '';
  return fromProcess || undefined;
}

const MAX_CLIENT_IP_LENGTH = 128;
const CONTROL_CHAR_RE = /\p{Cc}/u;

function normalizeClientIp(raw: string | undefined): string | null {
  const trimmed = raw?.trim() ?? '';
  if (
    !trimmed ||
    trimmed.length > MAX_CLIENT_IP_LENGTH ||
    CONTROL_CHAR_RE.test(trimmed) ||
    /\s/.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

/**
 * Extracts the client IP from Cloudflare or standard proxy headers.
 */
export function extractClientIp(request: Request): string | null {
  if (!request?.headers) return null;
  const cfIp = normalizeClientIp(request.headers.get('CF-Connecting-IP') ?? undefined);
  if (cfIp) return cfIp;
  const xff = normalizeClientIp(request.headers.get('X-Forwarded-For')?.split(',')[0]);
  return xff;
}

/**
 * Constant-time Bearer token comparison for /api/ingest/* endpoints.
 * Iterates across the full expected token length without early-returning on length mismatch
 * so timing does not leak the expected secret's length.
 */
export function verifyBearerToken(request: Request, expectedToken: string | undefined): boolean {
  if (!request?.headers) return false;
  const expected = typeof expectedToken === 'string' ? expectedToken.trim() : '';
  if (!expected) return false;
  const authHeader = request.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7).trim();
  if (provided.length > MAX_BEARER_TOKEN_LENGTH) return false;

  let diff = expected.length ^ provided.length;
  for (let i = 0; i < expected.length; i++) {
    const provCode = i < provided.length ? provided.charCodeAt(i) : 0;
    diff |= expected.charCodeAt(i) ^ provCode;
  }
  return diff === 0;
}
