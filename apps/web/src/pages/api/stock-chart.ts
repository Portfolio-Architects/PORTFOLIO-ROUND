import type { APIRoute } from 'astro';
import { getDbFromLocals, setNoStoreHeaders, setPublicCacheHeaders } from '../../lib/db.js';
import { findCuratedSectorHoldingByTicker } from '../../lib/sector-holdings-catalog.js';
import { loadStockChart, readCachedStockChart } from '../../lib/stock-chart.js';

const TV_SYMBOL_PATTERN = /^[A-Z0-9_]{2,12}:[A-Z0-9._-]{1,16}$/;

function jsonNoStoreError(message: string, status: number): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);
  return new Response(JSON.stringify({ error: message }), { status, headers });
}

export const GET: APIRoute = async ({ locals, url }) => {
  const rawSymbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
  if (!TV_SYMBOL_PATTERN.test(rawSymbol) || rawSymbol.includes('..') || rawSymbol.endsWith(':.')) {
    return jsonNoStoreError('Invalid symbol parameter', 400);
  }

  const waitForFresh = url.searchParams.get('refresh') === '1';

  let registered: { id: string; is_active: number | null } | null;
  let preloadedCache: Awaited<ReturnType<typeof readCachedStockChart>>;
  let snapshot: Awaited<ReturnType<typeof loadStockChart>>;
  try {
    const db = getDbFromLocals(locals);
    // Run allowlist verification and D1 cache lookup in parallel (halves DB round-trip latency)
    [registered, preloadedCache] = await Promise.all([
      db
        .prepare(
          `SELECT id, is_active FROM companies
           WHERE tv_symbol = ? AND entity_type = 'listed_stock'
           LIMIT 1`,
        )
        .bind(rawSymbol)
        .first<{ id: string; is_active: number | null }>(),
      readCachedStockChart(db, rawSymbol),
    ]);

    let allowed = Boolean(registered && Number(registered.is_active ?? 1) === 1);
    if (!registered) {
      const colonIdx = rawSymbol.indexOf(':');
      const exchange = colonIdx > 0 ? rawSymbol.slice(0, colonIdx) : '';
      const tickerPart = colonIdx > 0 ? rawSymbol.slice(colonIdx + 1) : '';
      const curated =
        exchange === 'NASDAQ' || exchange === 'NYSE'
          ? findCuratedSectorHoldingByTicker(tickerPart)
          : null;
      if (curated && curated.tvSymbol === rawSymbol) {
        // Ensure a deactivated DB row for this US ticker is never resurrected by curated fallback
        const existingByTicker = await db
          .prepare(
            `SELECT id, is_active FROM companies
             WHERE entity_type = 'listed_stock'
               AND market = 'US'
               AND (ticker = ? OR ticker = ?)
             LIMIT 1`,
          )
          .bind(curated.ticker, curated.yahooSymbol)
          .first<{ id: string; is_active: number | null }>();
        allowed = !existingByTicker || Number(existingByTicker.is_active ?? 1) === 1;
      }
    }

    if (!allowed) {
      return jsonNoStoreError('Symbol not registered', 404);
    }

    const ctx = locals.runtime?.ctx;
    snapshot = await loadStockChart(db, rawSymbol, {
      preloadedCache,
      staleWhileRevalidate: !waitForFresh,
      waitUntil: ctx?.waitUntil ? (p) => ctx.waitUntil(p) : undefined,
    });
  } catch (error) {
    console.error('[stock-chart] Failed to load chart:', error);
    return jsonNoStoreError('Chart data temporarily unavailable', 503);
  }
  if (!snapshot) {
    return jsonNoStoreError('Chart data temporarily unavailable', 503);
  }

  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  if (waitForFresh || !snapshot.points?.length) {
    setNoStoreHeaders(headers);
  } else {
    setPublicCacheHeaders(headers, {
      browserMaxAge: snapshot.stale ? 0 : 120,
      edgeMaxAge: snapshot.stale ? 30 : 600,
      staleWhileRevalidate: snapshot.stale ? 120 : 1800,
    });
  }

  return new Response(JSON.stringify(snapshot), { status: 200, headers });
};
