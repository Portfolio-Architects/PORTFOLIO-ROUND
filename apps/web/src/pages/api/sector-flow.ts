import type { APIRoute } from 'astro';
import {
  getDbFromLocals,
  setNoStoreHeaders,
  setPublicCacheHeaders,
  type DbClient,
} from '../../lib/db.js';
import { loadSectorFlow } from '../../lib/sector-flow.js';

export const GET: APIRoute = async ({ locals }) => {
  let db: DbClient | null;
  try {
    db = getDbFromLocals(locals);
  } catch {
    db = null;
  }

  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
  });

  let snapshot: Awaited<ReturnType<typeof loadSectorFlow>>;
  try {
    snapshot = await loadSectorFlow(db, {
      ctx: locals.runtime?.ctx,
    });
  } catch (error) {
    console.error('[sector-flow] Failed to load snapshot:', error);
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Sector flow data temporarily unavailable' }), {
      status: 503,
      headers,
    });
  }

  if (snapshot.items.length === 0) {
    setNoStoreHeaders(headers);
  } else if (!snapshot.stale) {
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
