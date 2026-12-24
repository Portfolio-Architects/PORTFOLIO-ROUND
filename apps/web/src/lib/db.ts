import {
  resolveSectors,
  resolveSiteTexts,
  type ResolvedSiteTexts,
  type SectorRecord,
} from '@second-order/shared';
import type { D1DatabaseLike, D1PreparedStatementLike } from './local-sqlite-d1.js';

export type DbClient = D1Database | D1DatabaseLike;
export type DbPreparedStatement = D1PreparedStatement | D1PreparedStatementLike;

export async function runDbBatch(
  db: DbClient,
  statements: readonly DbPreparedStatement[],
): Promise<void> {
  if (statements.length === 0) return;
  await (db as D1DatabaseLike).batch([...statements] as D1PreparedStatementLike[]);
}

const MARKET_PULSE_CACHE_UPSERT_SQL = `INSERT INTO market_pulse_cache (id, payload_json, updated_at)
VALUES (?, ?, ?)
ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`;

const MARKET_PULSE_CACHE_CREATE_SQL = `CREATE TABLE IF NOT EXISTS market_pulse_cache (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);`;

export async function writeMarketPulseCacheRow(
  db: DbClient,
  id: string,
  payloadJson: string,
  updatedAt: string,
): Promise<void> {
  try {
    await db.prepare(MARKET_PULSE_CACHE_UPSERT_SQL).bind(id, payloadJson, updatedAt).run();
  } catch {
    try {
      await db.exec(MARKET_PULSE_CACHE_CREATE_SQL);
      await db.prepare(MARKET_PULSE_CACHE_UPSERT_SQL).bind(id, payloadJson, updatedAt).run();
    } catch {
      // Never break response when D1 write fails
    }
  }
}

export function getDbFromLocals(locals: App.Locals): DbClient {
  const db = locals?.runtime?.env?.DB;
  if (!db) {
    throw new Error('Cloudflare D1 binding (DB) is not available in runtime.env');
  }
  return db;
}

export interface SiteContext {
  texts: ResolvedSiteTexts;
  sectors: SectorRecord[];
}

export async function loadSiteContext(db: DbClient): Promise<SiteContext> {
  try {
    const [textsRes, sectorsRes] = await Promise.all([
      db
        .prepare('SELECT key, custom_value, default_value FROM site_texts')
        .all<{ key: string; custom_value: string | null; default_value: string }>(),
      db
        .prepare('SELECT code, default_label, custom_label, color_hex, sort_order FROM sectors ORDER BY sort_order ASC')
        .all<{
          code: string;
          default_label: string;
          custom_label: string | null;
          color_hex: string;
          sort_order: number;
        }>(),
    ]);

    return {
      texts: resolveSiteTexts(textsRes.results ?? []),
      sectors: resolveSectors(sectorsRes.results ?? []),
    };
  } catch {
    // Graceful fallback when tables are temporarily unavailable
    return {
      texts: resolveSiteTexts([]),
      sectors: resolveSectors([]),
    };
  }
}

function sanitizeCacheSeconds(raw: number | undefined, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(0, Math.floor(raw));
}

export function setPublicCacheHeaders(
  headers: Headers,
  options: { browserMaxAge?: number; edgeMaxAge?: number; staleWhileRevalidate?: number } = {},
): void {
  if (!headers) return;
  const opts = options ?? {};
  // Browser always revalidates (max-age=0) so Cloudflare Edge Cache Purge reflects immediately
  // without stale browser cache; Cloudflare Zone Edge caches for edgeMaxAge seconds to protect
  // free-tier Pages Functions quotas.
  const browserMaxAge = sanitizeCacheSeconds(opts.browserMaxAge, 0);
  const edgeMaxAge = sanitizeCacheSeconds(opts.edgeMaxAge, 300);
  const swr = sanitizeCacheSeconds(opts.staleWhileRevalidate, 600);
  headers.set(
    'Cache-Control',
    browserMaxAge === 0
      ? `public, max-age=0, must-revalidate, s-maxage=${edgeMaxAge}`
      : `public, max-age=${browserMaxAge}, s-maxage=${edgeMaxAge}, stale-while-revalidate=${swr}`,
  );
  headers.set('CDN-Cache-Control', `public, max-age=${edgeMaxAge}, stale-while-revalidate=${swr}`);
}

export function setNoStoreHeaders(headers: Headers): void {
  if (!headers) return;
  headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  headers.set('CDN-Cache-Control', 'no-store');
}

/**
 * Creates a plain-text 404 response with explicit no-store headers so neither
 * Cloudflare Edge nor browsers negative-cache transient misses (e.g. newly published slugs).
 */
export function createNotFoundResponse(message = 'Not Found'): Response {
  const headers = new Headers({ 'Content-Type': 'text/plain; charset=utf-8' });
  setNoStoreHeaders(headers);
  return new Response(message, { status: 404, headers });
}

/**
 * Safely resolves the canonical site origin from PUBLIC_SITE_URL (when valid http/https)
 * or falls back to the current request URL's origin without trailing slashes.
 */
const SITE_ORIGIN_CONTROL_CHAR_RE = /\p{Cc}/u;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c|00)/i;
const MAX_SAFE_URL_LENGTH = 2048;

export function resolveSiteOrigin(
  publicSiteUrl: string | null | undefined,
  requestUrl: URL,
): string {
  const trimmed = typeof publicSiteUrl === 'string' ? publicSiteUrl.trim() : '';
  if (
    trimmed &&
    !SITE_ORIGIN_CONTROL_CHAR_RE.test(trimmed) &&
    !LONE_SURROGATE_RE.test(trimmed) &&
    !/\s/.test(trimmed)
  ) {
    try {
      const parsed = new URL(trimmed);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        !parsed.username &&
        !parsed.password &&
        parsed.origin &&
        parsed.origin !== 'null'
      ) {
        return parsed.origin;
      }
    } catch {
      // Fallback to requestUrl.origin when PUBLIC_SITE_URL is malformed
    }
  }
  if (
    requestUrl &&
    (requestUrl.protocol === 'https:' || requestUrl.protocol === 'http:') &&
    requestUrl.origin &&
    requestUrl.origin !== 'null'
  ) {
    return requestUrl.origin;
  }
  return 'https://roundfolio.net';
}

/**
 * Validates an external editorial citation URL for safe `<a href>` SSR rendering.
 * Accepts only credential-free `http:` / `https:` URLs without whitespace or control chars.
 */
export function sanitizeExternalHttpUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_SAFE_URL_LENGTH ||
    SITE_ORIGIN_CONTROL_CHAR_RE.test(trimmed) ||
    LONE_SURROGATE_RE.test(trimmed) ||
    /\s/.test(trimmed)
  ) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Validates a cover image URL for safe `<img src>` SSR rendering.
 * Accepts either a traversal-free root-relative path or a valid credential-free HTTP(S) URL.
 */
export function sanitizeSafeImageUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_SAFE_URL_LENGTH ||
    SITE_ORIGIN_CONTROL_CHAR_RE.test(trimmed) ||
    LONE_SURROGATE_RE.test(trimmed) ||
    /\s/.test(trimmed)
  ) {
    return null;
  }
  if (trimmed.startsWith('/')) {
    const pathnamePart = trimmed.split(/[?#]/, 1)[0] ?? '';
    if (
      pathnamePart === '/' ||
      trimmed.startsWith('//') ||
      trimmed.includes('\\') ||
      /(?:^|\/)\.\.(?:\/|$)/.test(pathnamePart) ||
      ENCODED_TRAVERSAL_RE.test(pathnamePart) ||
      /[<>"']/.test(trimmed)
    ) {
      return null;
    }
    return trimmed;
  }
  return sanitizeExternalHttpUrl(trimmed);
}

/**
 * Clips a search query string to at most `maxChars` UTF-16 code units without
 * splitting a UTF-16 surrogate pair across the truncation boundary.
 */
export function clipSearchQuery(raw: string | null | undefined, maxChars = 120): string {
  if (typeof raw !== 'string') return '';
  const limit = Number.isFinite(maxChars) ? Math.max(0, Math.floor(maxChars)) : 120;
  if (raw.length <= limit) return raw;
  if (limit === 0) return '';
  const lastCode = raw.charCodeAt(limit - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    return raw.slice(0, limit - 1);
  }
  return raw.slice(0, limit);
}

/**
 * Sanitizes a search-engine site-verification `<meta content>` token (Naver / Google).
 * Rejects control characters, whitespace, HTML angle brackets/quotes, or oversized values.
 */
export function sanitizeVerificationToken(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > 256 ||
    SITE_ORIGIN_CONTROL_CHAR_RE.test(trimmed) ||
    LONE_SURROGATE_RE.test(trimmed) ||
    /[\s<>"']/.test(trimmed)
  ) {
    return '';
  }
  return trimmed;
}
