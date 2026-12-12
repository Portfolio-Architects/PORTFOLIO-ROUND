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
  const [rawRes, pubRes, archRes, editLogsRes] = await Promise.all([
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
    db
      .prepare(`
        SELECT l.id, l.slug, b.title, l.diffs_json, l.edit_reason, l.created_at
        FROM briefing_edit_logs l
        LEFT JOIN briefings b ON b.id = l.briefing_id
        WHERE l.learn_style = 1
        ORDER BY l.created_at DESC
        LIMIT 20
      `)
      .all<{
        id: string;
        slug: string;
        title: string | null;
        diffs_json: string;
        edit_reason: string;
        created_at: string;
      }>()
      .catch(() => ({ results: [] })),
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
  const recentEditDiffs = (editLogsRes.results ?? [])
    .map((r) => {
      let diffs: Array<{ field: string; label: string; before: string; after: string }> = [];
      try {
        const parsed = JSON.parse(r.diffs_json);
        if (Array.isArray(parsed)) {
          diffs = parsed.filter(
            (d): d is { field: string; label: string; before: string; after: string } =>
              Boolean(d) &&
              typeof d === 'object' &&
              typeof (d as { field?: unknown }).field === 'string' &&
              typeof (d as { label?: unknown }).label === 'string' &&
              typeof (d as { before?: unknown }).before === 'string' &&
              typeof (d as { after?: unknown }).after === 'string',
          );
        }
      } catch {
        diffs = [];
      }
      return {
        id: r.id,
        slug: r.slug,
        title: r.title || r.slug,
        editReason: r.edit_reason || undefined,
        createdAt: r.created_at,
        diffs,
      };
    })
    .filter((entry) => entry.diffs.length > 0);

  return new Response(
    JSON.stringify({
      urlHashes,
      count: urlHashes.length,
      recentPublished,
      recentArchived,
      recentEditDiffs,
    }),
    {
      status: 200,
      headers,
    },
  );
};
