import type { APIRoute } from 'astro';
import { getDbFromLocals, setPublicCacheHeaders, type DbClient } from '../../lib/db.js';
import { loadMarketPulse } from '../../lib/market-pulse.js';

export const GET: APIRoute = async ({ locals }) => {
  let db: DbClient | null;
  try {
    db = getDbFromLocals(locals);
  } catch {
    db = null;
  }

  const snapshot = await loadMarketPulse(db, {
    ctx: locals.runtime?.ctx,
  });

  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
  });

  if (snapshot.items.length > 0 && !snapshot.stale) {
    setPublicCacheHeaders(headers, {
      browserMaxAge: 60,
      edgeMaxAge: 180,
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
