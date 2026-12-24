import type { APIRoute } from 'astro';
import {
  getDbFromLocals,
  setNoStoreHeaders,
  setPublicCacheHeaders,
  type DbClient,
} from '../../lib/db.js';
import { loadSectorHoldings, normalizeSectorTicker } from '../../lib/sector-holdings.js';

export const GET: APIRoute = async ({ url, locals }) => {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
  });

  const sectorTicker = normalizeSectorTicker(url.searchParams.get('sector'));
  if (!sectorTicker) {
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Invalid or unsupported sector ticker' }), {
      status: 400,
      headers,
    });
  }

  let db: DbClient | null;
  try {
    db = getDbFromLocals(locals);
  } catch {
    db = null;
  }

  let snapshot: Awaited<ReturnType<typeof loadSectorHoldings>>;
  try {
    snapshot = await loadSectorHoldings(db, sectorTicker, {
      ctx: locals.runtime?.ctx,
    });
  } catch (error) {
    console.error(`[sector-holdings] Failed to load snapshot for ${sectorTicker}:`, error);
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Sector holdings data temporarily unavailable' }), {
      status: 503,
      headers,
    });
  }

  if (!snapshot || snapshot.items.length === 0) {
    setNoStoreHeaders(headers);
    return new Response(
      JSON.stringify(
        snapshot ?? { error: 'Sector holdings data temporarily unavailable' },
      ),
      {
        status: snapshot ? 200 : 503,
        headers,
      },
    );
  }

  if (!snapshot.stale) {
    setPublicCacheHeaders(headers, {
      browserMaxAge: 60,
      edgeMaxAge: 300,
      staleWhileRevalidate: 600,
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
