function isPublicIpv4Octets(a: number, b: number, c: number, d: number): boolean {
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    !Number.isInteger(c) ||
    !Number.isInteger(d) ||
    a < 0 ||
    a > 255 ||
    b < 0 ||
    b > 255 ||
    c < 0 ||
    c > 255 ||
    d < 0 ||
    d > 255
  ) {
    return false;
  }
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  return true;
}

function decodeIpv4MappedIpv6(host: string): [number, number, number, number] | null {
  // Handle WHATWG URL hex-normalized form (e.g. ::ffff:a9fe:a9fe or ::ffff:0:a9fe:a9fe)
  const hexMatch = host.match(/^::ffff:(?:0:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMatch) {
    const hi = Number.parseInt(hexMatch[1]!, 16);
    const lo = Number.parseInt(hexMatch[2]!, 16);
    return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
  }
  // Handle dotted-quad form (e.g. ::ffff:127.0.0.1)
  const dotMatch = host.match(/^::ffff:(?:0:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (dotMatch) {
    return [
      Number(dotMatch[1]),
      Number(dotMatch[2]),
      Number(dotMatch[3]),
      Number(dotMatch[4]),
    ];
  }
  return null;
}

const CONTROL_CHAR_RE = /\p{Cc}/u;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const NON_PRINTABLE_ASCII_RE = /[^\x20-\x7e]/;
const MAX_PUBLIC_URL_LENGTH = 2048;
const GEMINI_MODEL_RE = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Truncates a string to at most `maxCodeUnits` UTF-16 code units without splitting
 * a trailing high surrogate pair (e.g. emoji or CJK Extension B characters).
 */
export function sliceUtf16Safe(input: string, maxCodeUnits: number): string {
  if (typeof input !== 'string' || !Number.isFinite(maxCodeUnits) || maxCodeUnits <= 0) return '';
  const limit = Math.floor(maxCodeUnits);
  if (input.length <= limit) return input;
  let end = limit;
  const lastCode = input.charCodeAt(end - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    end -= 1;
  }
  return input.slice(0, end);
}

/**
 * Redacts Authorization Bearer tokens and explicit secret strings (both raw and URL-encoded forms)
 * from log or error messages.
 */
export function redactSecrets(text: string, secrets: readonly (string | undefined)[] = []): string {
  if (typeof text !== 'string') return '';
  let out = text.replace(/(Authorization\s*:\s*Bearer\s+)[^\s"',;]+/gi, '$1***');
  if (!Array.isArray(secrets)) return out;
  for (const rawSecret of secrets) {
    if (typeof rawSecret !== 'string') continue;
    const secret = rawSecret.trim();
    if (secret.length < 6) continue;
    out = out.split(secret).join('***');
    try {
      const encoded = encodeURIComponent(secret);
      if (encoded !== secret) {
        out = out.split(encoded).join('***');
      }
    } catch {
      // Skip URI encoding when secret contains lone UTF-16 surrogates
    }
  }
  return out;
}

/**
 * Validates Gemini model path segments (blocks whitespace, slashes, query/fragment injection,
 * and `..` path traversal which `encodeURIComponent` preserves verbatim).
 */
export function isValidGeminiModelName(model: string): boolean {
  if (typeof model !== 'string') return false;
  const trimmed = model.trim();
  return GEMINI_MODEL_RE.test(trimmed) && !trimmed.includes('..') && trimmed !== '.';
}

/**
 * Returns a trimmed single-line HTTP header token (e.g. User-Agent), falling back when empty,
 * overlong, or containing control characters that would throw `TypeError: Invalid header value`.
 */
export function sanitizeHeaderToken(raw: string | undefined, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 256 || NON_PRINTABLE_ASCII_RE.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function isSafePublicHttpUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_PUBLIC_URL_LENGTH ||
    CONTROL_CHAR_RE.test(trimmed) ||
    LONE_SURROGATE_RE.test(trimmed) ||
    /\s/.test(trimmed)
  ) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  // Strip IPv6 brackets and trailing DNS root dots (prevents `localhost.` / `metadata.google.internal.` bypass)
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }

  // Block IPv4 loopback, private RFC1918, link-local / cloud metadata (169.254.169.254), CGNAT, and reserved ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    return isPublicIpv4Octets(Number(ipv4[1]), Number(ipv4[2]), Number(ipv4[3]), Number(ipv4[4]));
  }

  // Block IPv6 loopback, unspecified, deprecated IPv4-compatible (::/96), reserved/link-local/site-local (fe00::/8),
  // unique local (fc00::/7), multicast (ff00::/8), NAT64 (64:ff9b::), discard (100::/64),
  // 6to4 (2002::/16), Teredo (2001:0::/32), documentation (2001:db8::/32),
  // and ALL IPv4-mapped IPv6 forms (including WHATWG hex ::ffff:a9fe:a9fe)
  if (host.includes(':')) {
    if (host.startsWith('::ffff:')) {
      const mapped = decodeIpv4MappedIpv6(host);
      return mapped ? isPublicIpv4Octets(mapped[0], mapped[1], mapped[2], mapped[3]) : false;
    }
    if (
      host.startsWith('::') ||
      /^fe[0-9a-f]{2}:/i.test(host) ||
      /^f[cd][0-9a-f]{2}:/i.test(host) ||
      /^ff[0-9a-f]{2}:/i.test(host) ||
      /^64:ff9b:/i.test(host) ||
      /^100:/i.test(host) ||
      /^2002:/i.test(host) ||
      /^2001:(?:0:|0000:|:|0?db8:)/i.test(host)
    ) {
      return false;
    }
    return true;
  }

  // Reject single-label non-FQDN internal hostnames (e.g. `http://metadata/`, `http://redis:6379/`)
  if (!host.includes('.')) {
    return false;
  }

  return true;
}

/**
 * Clamps caller-supplied HTTP timeouts to a safe positive integer range so
 * NaN, <=0, Infinity, or >32-bit values never throw RangeError/TypeError in AbortSignal.timeout().
 */
export function resolvePositiveTimeoutMs(
  raw: number | undefined,
  fallbackMs: number,
  maxMs = 300_000,
): number {
  const safeMax = Number.isFinite(maxMs) && maxMs >= 1 ? Math.floor(maxMs) : 300_000;
  const safeFallback =
    Number.isFinite(fallbackMs) && fallbackMs >= 1 ? Math.min(safeMax, Math.floor(fallbackMs)) : 10_000;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return safeFallback;
  }
  return Math.min(safeMax, Math.max(1, Math.floor(raw)));
}

/**
 * Validates and normalizes an ingest API base URL (allows http/https including localhost for local dev,
 * while strictly blocking control characters, embedded credentials, query strings, fragments, and non-HTTP schemes).
 */
export function normalizeIngestSiteUrl(rawUrl: string): string {
  if (typeof rawUrl !== 'string') {
    throw new Error('Invalid ingest site URL');
  }
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    CONTROL_CHAR_RE.test(trimmed) ||
    LONE_SURROGATE_RE.test(trimmed) ||
    /\s/.test(trimmed)
  ) {
    throw new Error('Invalid ingest site URL');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid ingest site URL');
  }
  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    !parsed.hostname ||
    !parsed.origin ||
    parsed.origin === 'null' ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error('Invalid ingest site URL');
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanPath}`;
}
