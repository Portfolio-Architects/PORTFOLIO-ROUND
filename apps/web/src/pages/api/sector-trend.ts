import type { APIRoute } from 'astro';
import {
  getDbFromLocals,
  setNoStoreHeaders,
  setPublicCacheHeaders,
  type DbClient,
} from '../../lib/db.js';
import { loadSectorTrend } from '../../lib/sector-trend.js';
import type { SectorTrendSpan } from '../../lib/sector-trend-shared.js';

export const GET: APIRoute = async ({ locals, url }) => {
  let db: DbClient | null;
  try {
    db = getDbFromLocals(locals);
  } catch {
    db = null;
  }

  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
  });
  const span: SectorTrendSpan = url?.searchParams.get('span') === '5y' ? '5y' : '1y';

  let snapshot: Awaited<ReturnType<typeof loadSectorTrend>>;
  try {
    snapshot = await loadSectorTrend(db, {
      span,
      ctx: locals.runtime?.ctx,
    });
  } catch (error) {
    console.error('[sector-trend] Failed to load snapshot:', error);
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Sector trend data temporarily unavailable' }), {
      status: 503,
      headers,
    });
  }

  if (snapshot.series.length === 0 || snapshot.dates.length < 2) {
    setNoStoreHeaders(headers);
  } else if (!snapshot.stale) {
    setPublicCacheHeaders(headers, {
      browserMaxAge: 120,
      edgeMaxAge: 600,
      staleWhileRevalidate: 1200,
    });
  } else {
    setPublicCacheHeaders(headers, {
      browserMaxAge: 30,
      edgeMaxAge: 60,
      staleWhileRevalidate: 300,
    });
  }

  return new Response(JSON.stringify(snapshot), {
    status: 200,
    headers,
  });
};
