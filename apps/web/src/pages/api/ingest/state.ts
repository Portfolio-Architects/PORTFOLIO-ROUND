import type { APIRoute } from 'astro';
import { countReadableChars } from '@second-order/shared';
import { readIngestToken, verifyBearerToken } from '../../../lib/auth.js';
import { getDbFromLocals, setNoStoreHeaders } from '../../../lib/db.js';
import { parseStoredEditDiffsJson } from '../../../lib/edit-diff.js';

const DEFAULT_EDIT_LOGS_LIMIT = 100;
const MAX_EDIT_LOGS_LIMIT = 200;

function parseEditLogsLimit(request: Request): number {
  try {
    const raw = new URL(request.url).searchParams.get('editLogsLimit');
    if (raw === null || !raw.trim()) return DEFAULT_EDIT_LOGS_LIMIT;
    const parsed = Number.parseInt(raw.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_EDIT_LOGS_LIMIT;
    return Math.min(MAX_EDIT_LOGS_LIMIT, parsed);
  } catch {
    return DEFAULT_EDIT_LOGS_LIMIT;
  }
}

/**
 * Returns recent raw_items url_hash values so GitHub Actions daily pipeline skips
 * already-collected articles before spending Stage 2/3 LLM tokens.
 */
export const GET: APIRoute = async ({ request, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!verifyBearerToken(request, readIngestToken(locals))) {
    return new Response(JSON.stringify({ error: 'Unauthorized: invalid ingest Bearer token' }), {
      status: 401,
      headers,
    });
  }

  const editLogsLimit = parseEditLogsLimit(request);

  let rawRes: { results?: Array<{ url_hash: string }> };
  let pubRes: { results?: Array<{ title: string; sector_code: string }> };
  let archRes: { results?: Array<{ title: string; editor_note: string }> };
  let editLogsRes: {
    results?: Array<{
      id: string;
      slug: string;
      title: string | null;
      diffs_json: string;
      edit_reason: string;
      created_at: string;
    }>;
  };
  let draftRes: {
    results?: Array<{
      slug: string;
      title: string;
      sector_code: string;
      body_markdown: string;
      updated_at: string;
    }>;
  };
  try {
    const db = getDbFromLocals(locals);
    [rawRes, pubRes, archRes, editLogsRes, draftRes] = await Promise.all([
    db
      .prepare(`
        SELECT url_hash
        FROM raw_items
        WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-14 days')
        ORDER BY created_at DESC, url_hash ASC
        LIMIT 5000
      `)
      .all<{ url_hash: string }>(),
    db
      .prepare(`
        SELECT title, sector_code
        FROM briefings
        WHERE status = 'published'
          AND editorial_track IN ('industry', 'perspective')
        ORDER BY COALESCE(published_at, updated_at) DESC, id DESC
        LIMIT 8
      `)
      .all<{ title: string; sector_code: string }>(),
    db
      .prepare(`
        SELECT title, editor_note
        FROM briefings
        WHERE status = 'archived'
          AND editorial_track IN ('industry', 'perspective')
        ORDER BY updated_at DESC, id DESC
        LIMIT 5
      `)
      .all<{ title: string; editor_note: string }>(),
    db
      .prepare(`
        SELECT l.id, l.slug, b.title, l.diffs_json, l.edit_reason, l.created_at
        FROM briefing_edit_logs l
        LEFT JOIN briefings b ON b.id = l.briefing_id
        WHERE l.learn_style = 1
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT ?
      `)
      .bind(editLogsLimit)
      .all<{
        id: string;
        slug: string;
        title: string | null;
        diffs_json: string;
        edit_reason: string;
        created_at: string;
      }>()
      .catch(() => ({ results: [] })),
    db
      .prepare(`
        SELECT slug, title, sector_code, body_markdown, updated_at
        FROM briefings
        WHERE status = 'draft' AND LENGTH(TRIM(COALESCE(body_markdown, ''))) >= 100
        ORDER BY updated_at DESC, id DESC
        LIMIT 30
      `)
      .all<{
        slug: string;
        title: string;
        sector_code: string;
        body_markdown: string;
        updated_at: string;
      }>()
      .catch(() => ({ results: [] })),
    ]);
  } catch (err) {
    console.error('[api/ingest/state] storage failure:', err);
    return new Response(
      JSON.stringify({ error: 'Ingest state storage temporarily unavailable' }),
      { status: 503, headers },
    );
  }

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
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title || r.slug,
      editReason: r.edit_reason || undefined,
      createdAt: r.created_at,
      diffs: parseStoredEditDiffsJson(r.diffs_json),
    }))
    .filter((entry) => entry.diffs.length > 0);

  const draftBriefings = (draftRes.results ?? [])
    .map((r) => ({
      slug: r.slug,
      title: r.title,
      sectorCode: r.sector_code,
      readableCharCount: countReadableChars(r.body_markdown ?? ''),
      updatedAt: r.updated_at,
    }))
    .filter((d) => d.readableCharCount >= 100);

  return new Response(
    JSON.stringify({
      urlHashes,
      count: urlHashes.length,
      recentPublished,
      recentArchived,
      recentEditDiffs,
      draftBriefings,
    }),
    {
      status: 200,
      headers,
    },
  );
};
