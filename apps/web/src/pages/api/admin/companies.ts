import type { APIRoute } from 'astro';
import { getDbFromLocals } from '../../../lib/db.js';

/**
 * Authenticated admin company search across all synced US (SEC) + KR (OpenDART) + contextual entities.
 * Eliminates the 500-row alphabetical truncation that hides Korean & C-Z US stocks after full master sync.
 */
export const GET: APIRoute = async ({ request, locals }) => {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') ?? '').trim();
  const entityType = url.searchParams.get('entityType') ?? '';
  const limitRaw = Number(url.searchParams.get('limit') ?? '50');
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.trunc(limitRaw)), 100) : 50;

  const db = getDbFromLocals(locals);

  let rows: Array<Record<string, unknown>>;
  if (q) {
    const like = `%${q}%`;
    const upper = q.toUpperCase();
    const res = await db
      .prepare(`
        SELECT id, entity_type, market, ticker, tv_symbol, name_ko, name_en
        FROM companies
        WHERE is_active = 1
          AND (? = '' OR entity_type = ?)
          AND (
            UPPER(COALESCE(ticker, '')) = ?
            OR UPPER(COALESCE(ticker, '')) LIKE ?
            OR LOWER(name_ko) LIKE LOWER(?)
            OR LOWER(name_en) LIKE LOWER(?)
            OR LOWER(aliases_json) LIKE LOWER(?)
          )
        ORDER BY
          CASE WHEN UPPER(COALESCE(ticker, '')) = ? THEN 0 ELSE 1 END,
          CASE WHEN market = 'KR' THEN 0 WHEN entity_type = 'contextual_entity' THEN 1 ELSE 2 END,
          name_ko ASC
        LIMIT ?
      `)
      .bind(entityType, entityType, upper, `${upper}%`, like, like, like, upper, limit)
      .all<Record<string, unknown>>();
    rows = res.results ?? [];
  } else {
    const res = await db
      .prepare(`
        SELECT id, entity_type, market, ticker, tv_symbol, name_ko, name_en
        FROM companies
        WHERE is_active = 1
          AND (? = '' OR entity_type = ?)
        ORDER BY
          CASE WHEN aliases_json != '[]' THEN 0 ELSE 1 END,
          CASE WHEN market = 'KR' THEN 0 WHEN entity_type = 'contextual_entity' THEN 1 ELSE 2 END,
          name_ko ASC
        LIMIT ?
      `)
      .bind(entityType, entityType, limit)
      .all<Record<string, unknown>>();
    rows = res.results ?? [];
  }

  const companies = rows.map((c) => ({
    id: String(c.id),
    entityType: c.entity_type,
    market: String(c.market),
    ticker: c.ticker ? String(c.ticker) : null,
    tvSymbol: c.tv_symbol ? String(c.tv_symbol) : null,
    nameKo: String(c.name_ko),
    nameEn: String(c.name_en ?? ''),
  }));

  return new Response(JSON.stringify({ companies }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
