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
  const [rawRes, pubRes, archRes] = await Promise.all([
    db
      .prepare(`
        SELECT url_hash
        FROM raw_items
        WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-14 days')
        ORDER BY created_at DESC
        LIMIT 5000
      `)
      .all<{ url_hash: string }>(),
    db
      .prepare(`
        SELECT title, sector_code
        FROM briefings
        WHERE status = 'published'
        ORDER BY COALESCE(published_at, updated_at) DESC
        LIMIT 8
      `)
      .all<{ title: string; sector_code: string }>(),
    db
      .prepare(`
        SELECT title, editor_note
        FROM briefings
        WHERE status = 'archived'
        ORDER BY updated_at DESC
        LIMIT 5
      `)
      .all<{ title: string; editor_note: string }>(),
  ]);

  const urlHashes = (rawRes.results ?? []).map((r) => r.url_hash);
  const recentPublished = (pubRes.results ?? []).map((r) => ({
    title: r.title,
    sectorCode: r.sector_code,
  }));
  const recentArchived = (archRes.results ?? []).map((r) => ({
    title: r.title,
    editorNote: r.editor_note,
  }));

  return new Response(
    JSON.stringify({
      urlHashes,
      count: urlHashes.length,
      recentPublished,
      recentArchived,
    }),
    {
      status: 200,
      headers,
    },
  );
};
