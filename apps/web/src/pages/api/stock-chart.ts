import type { APIRoute } from 'astro';
import { getDbFromLocals, setPublicCacheHeaders } from '../../lib/db.js';
import { loadStockChart, readCachedStockChart } from '../../lib/stock-chart.js';

const TV_SYMBOL_PATTERN = /^[A-Z0-9_]{2,12}:[A-Z0-9._-]{1,16}$/;

export const GET: APIRoute = async ({ locals, url }) => {
  const rawSymbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
  if (!TV_SYMBOL_PATTERN.test(rawSymbol)) {
    return new Response(JSON.stringify({ error: 'Invalid symbol parameter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const db = getDbFromLocals(locals);
  const waitForFresh = url.searchParams.get('refresh') === '1';

  // Run allowlist verification and D1 cache lookup in parallel (halves DB round-trip latency)
  const [registered, preloadedCache] = await Promise.all([
    db
      .prepare(
        `SELECT id FROM companies
         WHERE UPPER(tv_symbol) = ? AND entity_type = 'listed_stock'
         LIMIT 1`,
      )
      .bind(rawSymbol)
      .first<{ id: string }>(),
    readCachedStockChart(db, rawSymbol),
  ]);

  if (!registered) {
    return new Response(JSON.stringify({ error: 'Symbol not registered' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const ctx = locals.runtime?.ctx;
  const snapshot = await loadStockChart(db, rawSymbol, {
    preloadedCache,
    staleWhileRevalidate: !waitForFresh,
    waitUntil: ctx?.waitUntil ? (p) => ctx.waitUntil(p) : undefined,
  });
  if (!snapshot) {
    return new Response(JSON.stringify({ error: 'Chart data temporarily unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setPublicCacheHeaders(headers, {
    browserMaxAge: snapshot.stale ? 0 : 120,
    edgeMaxAge: snapshot.stale ? 30 : 600,
    staleWhileRevalidate: snapshot.stale ? 120 : 1800,
  });

  return new Response(JSON.stringify(snapshot), { status: 200, headers });
};
