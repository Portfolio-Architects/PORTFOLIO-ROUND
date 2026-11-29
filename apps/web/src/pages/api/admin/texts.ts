import type { APIRoute } from 'astro';
import { getDbFromLocals, loadSiteContext } from '../../../lib/db.js';
import { updateSiteTextsAndSectors } from '../../../lib/admin-service.js';
import { getCorePublicPaths, purgeCloudflareCache } from '../../../lib/cache-purge.js';

export const GET: APIRoute = async ({ locals }) => {
  const db = getDbFromLocals(locals);
  const ctx = await loadSiteContext(db);
  return new Response(JSON.stringify(ctx), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};

export const PUT: APIRoute = async ({ request, locals }) => {
  try {
    const db = getDbFromLocals(locals);
    const body = (await request.json()) as {
      texts?: Record<string, string | null>;
      sectors?: Record<string, string | null>;
    };
    const result = await updateSiteTextsAndSectors(db, body);
    const purge = await purgeCloudflareCache(getCorePublicPaths(), locals.runtime?.env ?? {});
    return new Response(JSON.stringify({ ...result, cachePurge: purge }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};
