import type { APIRoute } from 'astro';
import { verifyBearerToken } from '../../../lib/auth.js';
import { getDbFromLocals, setNoStoreHeaders } from '../../../lib/db.js';

function readEnvToken(locals: App.Locals): string | undefined {
  const fromRuntime = locals.runtime?.env?.INGEST_API_TOKEN;
  if (fromRuntime) return fromRuntime;
  return typeof process !== 'undefined' && process.env ? process.env.INGEST_API_TOKEN : undefined;
}

/**
 * Returns recent raw_items url_hash values so GitHub Actions daily pipeline skips
 * already-collected articles before spending Stage 2/3 LLM tokens.
 */
export const GET: APIRoute = async ({ request, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!verifyBearerToken(request, readEnvToken(locals))) {
    return new Response(JSON.stringify({ error: 'Unauthorized: invalid ingest Bearer token' }), {
      status: 401,
      headers,
    });
  }

  const db = getDbFromLocals(locals);
  const res = await db
    .prepare(`
      SELECT url_hash
      FROM raw_items
      WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-14 days')
      ORDER BY created_at DESC
      LIMIT 5000
    `)
    .all<{ url_hash: string }>();

  const urlHashes = (res.results ?? []).map((r) => r.url_hash);
  return new Response(JSON.stringify({ urlHashes, count: urlHashes.length }), {
    status: 200,
    headers,
  });
};
