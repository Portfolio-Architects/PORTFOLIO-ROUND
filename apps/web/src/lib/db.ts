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

export function setPublicCacheHeaders(
  headers: Headers,
  options: { browserMaxAge?: number; edgeMaxAge?: number; staleWhileRevalidate?: number } = {},
): void {
  // Browser always revalidates (max-age=0) so Cloudflare Edge Cache Purge reflects immediately
  // without stale browser cache; Cloudflare Zone Edge caches for edgeMaxAge seconds to protect
  // free-tier Pages Functions quotas.
  const browserMaxAge = options.browserMaxAge ?? 0;
  const edgeMaxAge = options.edgeMaxAge ?? 300;
  const swr = options.staleWhileRevalidate ?? 600;
  headers.set(
    'Cache-Control',
    browserMaxAge === 0
      ? `public, max-age=0, must-revalidate, s-maxage=${edgeMaxAge}`
      : `public, max-age=${browserMaxAge}, s-maxage=${edgeMaxAge}, stale-while-revalidate=${swr}`,
  );
  headers.set('CDN-Cache-Control', `public, max-age=${edgeMaxAge}, stale-while-revalidate=${swr}`);
}

export function setNoStoreHeaders(headers: Headers): void {
  headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  headers.set('CDN-Cache-Control', 'no-store');
}
