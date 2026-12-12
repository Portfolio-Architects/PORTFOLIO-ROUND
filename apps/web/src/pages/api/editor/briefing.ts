import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  CheckpointItemSchema,
  FollowupLogItemSchema,
  isFeatureEnabled,
  ThesisStatusSchema,
} from '@second-order/shared';
import { getDbFromLocals, loadSiteContext, setNoStoreHeaders } from '../../../lib/db.js';
import { extractBriefingEditDiffs } from '../../../lib/edit-diff.js';
import {
  isRequestEditorAuthenticated,
  isSameOriginMutation,
} from '../../../lib/editor-auth.js';
import { renderSafeMarkdown } from '../../../lib/markdown.js';
import { fetchLinkableCompanies } from '../../../lib/queries/details.js';

const OptionalHttpUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === '' || /^https?:\/\/.+/i.test(v),
    '출처 URL은 http:// 또는 https://로 시작해야 합니다.',
  );

const EditorBriefingPatchSchema = z.object({
  slug: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1, '제목을 입력해 주세요.').max(180),
  summary: z.string().trim().max(600),
  bodyMarkdown: z.string().trim().min(1, '본문을 입력해 주세요.').max(120_000),
  sourceName: z.string().trim().max(160),
  sourceUrl: OptionalHttpUrlSchema,
  sourceFactSummary: z.string().trim().max(1000),
  surfaceNews: z.string().trim().max(1500).optional(),
  hiddenMechanism: z.string().trim().max(1500).optional(),
  secondOrderImpact: z.string().trim().max(1500).optional(),
  baseScenario: z.string().trim().max(1200),
  counterScenario: z.string().trim().max(1000),
  confidencePct: z.number().int().min(0).max(100).nullable().optional(),
  biasNote: z.string().trim().max(1000),
  editorNote: z.string().trim().max(1000),
  thesisStatus: ThesisStatusSchema,
  checkpoints: z.array(CheckpointItemSchema).max(10).optional(),
  followupLogs: z.array(FollowupLogItemSchema).max(50),
  parentBriefingSlug: z.string().trim().max(160).optional(),
  learnStyle: z.boolean().optional().default(true),
  editReason: z.string().trim().max(200).optional().default(''),
});

const EditorPreviewSchema = z.object({
  bodyMarkdown: z.string().max(120_000),
  slug: z.string().trim().max(160).optional(),
});

export const GET: APIRoute = async ({ request, url, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  const auth = await isRequestEditorAuthenticated(request, url, locals);
  if (!auth.authenticated) {
    return new Response(JSON.stringify({ error: '편집 권한이 필요합니다.' }), {
      status: 401,
      headers,
    });
  }

  const slug = (url.searchParams.get('slug') ?? '').trim();
  if (!slug || slug.length > 160) {
    return new Response(JSON.stringify({ error: '유효한 slug가 필요합니다.' }), {
      status: 400,
      headers,
    });
  }

  const db = getDbFromLocals(locals);
  const res = await db
    .prepare(
      `SELECT id, diffs_json, edit_reason, learn_style, created_at
       FROM briefing_edit_logs
       WHERE slug = ?
       ORDER BY created_at DESC
       LIMIT 10`,
    )
    .bind(slug)
    .all<{
      id: string;
      diffs_json: string;
      edit_reason: string;
      learn_style: number;
      created_at: string;
    }>()
    .catch(() => ({ results: [] }));

  const logs = (res.results ?? []).map((row) => {
    let diffs: Array<{ field: string; label: string; before: string; after: string }> = [];
    try {
      const parsed = JSON.parse(row.diffs_json);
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
      id: row.id,
      createdAt: row.created_at,
      learnStyle: Number(row.learn_style) === 1,
      editReason: row.edit_reason ?? '',
      diffs,
    };
  });

  return new Response(JSON.stringify({ logs }), { status: 200, headers });
};

export const POST: APIRoute = async ({ request, url, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!isSameOriginMutation(request, url, locals)) {
    return new Response(JSON.stringify({ error: 'Forbidden origin' }), { status: 403, headers });
  }

  const auth = await isRequestEditorAuthenticated(request, url, locals);
  if (!auth.authenticated) {
    return new Response(JSON.stringify({ error: '편집 권한이 필요합니다.' }), {
      status: 401,
      headers,
    });
  }

  try {
    const raw = await request.json();
    const parsed = EditorPreviewSchema.safeParse(raw);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: '미리보기 입력값이 올바르지 않습니다.' }), {
        status: 400,
        headers,
      });
    }
    let linkableCompanies: Awaited<ReturnType<typeof fetchLinkableCompanies>> = [];
    if (locals?.runtime?.env?.DB) {
      const db = getDbFromLocals(locals);
      const { texts } = await loadSiteContext(db);
      if (isFeatureEnabled(texts, 'features.enable_company_pages')) {
        let briefingId: string | undefined;
        if (parsed.data.slug) {
          const row = await db
            .prepare('SELECT id FROM briefings WHERE slug = ? LIMIT 1')
            .bind(parsed.data.slug)
            .first<{ id: string }>();
          briefingId = row?.id;
        }
        linkableCompanies = await fetchLinkableCompanies(db, { briefingId });
      }
    }
    const { html } = renderSafeMarkdown(parsed.data.bodyMarkdown, { linkableCompanies });
    return new Response(JSON.stringify({ html }), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify({ error: '미리보기 생성에 실패했습니다.' }), {
      status: 400,
      headers,
    });
  }
};

export const PATCH: APIRoute = async ({ request, url, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!isSameOriginMutation(request, url, locals)) {
    return new Response(JSON.stringify({ error: 'Forbidden origin' }), { status: 403, headers });
  }

  const auth = await isRequestEditorAuthenticated(request, url, locals);
  if (!auth.authenticated) {
    return new Response(JSON.stringify({ error: '편집 권한이 필요합니다.' }), {
      status: 401,
      headers,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: '잘못된 JSON 요청입니다.' }), {
      status: 400,
      headers,
    });
  }

  const parsed = EditorBriefingPatchSchema.safeParse(body);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || '입력값을 확인해 주세요.';
    return new Response(JSON.stringify({ error: firstMsg }), { status: 400, headers });
  }

  const data = parsed.data;
  const db = getDbFromLocals(locals);
  const existing = await db
    .prepare(
      `SELECT id, title, summary, body_markdown, source_fact_summary,
              surface_news, hidden_mechanism, second_order_impact,
              base_scenario, counter_scenario, bias_note, editor_note, checkpoints_json,
              parent_briefing_id
       FROM briefings
       WHERE slug = ?
       LIMIT 1`,
    )
    .bind(data.slug)
    .first<{
      id: string;
      title: string | null;
      summary: string | null;
      body_markdown: string | null;
      source_fact_summary: string | null;
      surface_news: string | null;
      hidden_mechanism: string | null;
      second_order_impact: string | null;
      base_scenario: string | null;
      counter_scenario: string | null;
      bias_note: string | null;
      editor_note: string | null;
      checkpoints_json: string | null;
      parent_briefing_id: string | null;
    }>();

  if (!existing) {
    return new Response(JSON.stringify({ error: '해당 글을 찾을 수 없습니다.' }), {
      status: 404,
      headers,
    });
  }

  let nextParentBriefingId: string | null = existing.parent_briefing_id ?? null;
  if (data.parentBriefingSlug !== undefined) {
    if (data.parentBriefingSlug === '') {
      nextParentBriefingId = null;
    } else if (data.parentBriefingSlug === data.slug) {
      return new Response(
        JSON.stringify({ error: '자기 자신을 이전 글로 연결할 수 없습니다.' }),
        { status: 400, headers },
      );
    } else {
      const parentRow = await db
        .prepare('SELECT id FROM briefings WHERE slug = ? LIMIT 1')
        .bind(data.parentBriefingSlug)
        .first<{ id: string }>();
      if (!parentRow) {
        return new Response(
          JSON.stringify({ error: '연결할 이전 글 슬러그를 찾을 수 없습니다.' }),
          { status: 400, headers },
        );
      }
      nextParentBriefingId = parentRow.id;
    }
  }

  const nextSurfaceNews = data.surfaceNews !== undefined ? data.surfaceNews : (existing.surface_news ?? '');
  const nextHiddenMechanism =
    data.hiddenMechanism !== undefined ? data.hiddenMechanism : (existing.hidden_mechanism ?? '');
  const nextSecondOrderImpact =
    data.secondOrderImpact !== undefined
      ? data.secondOrderImpact
      : (existing.second_order_impact ?? '');
  const nextCheckpointsJson =
    data.checkpoints !== undefined
      ? JSON.stringify(data.checkpoints)
      : (existing.checkpoints_json ?? '[]');

  const extractedDiff = extractBriefingEditDiffs(
    {
      title: existing.title ?? '',
      summary: existing.summary ?? '',
      bodyMarkdown: existing.body_markdown ?? '',
      sourceFactSummary: existing.source_fact_summary ?? '',
      surfaceNews: existing.surface_news ?? '',
      hiddenMechanism: existing.hidden_mechanism ?? '',
      secondOrderImpact: existing.second_order_impact ?? '',
      baseScenario: existing.base_scenario ?? '',
      counterScenario: existing.counter_scenario ?? '',
      biasNote: existing.bias_note ?? '',
      editorNote: existing.editor_note ?? '',
    },
    {
      title: data.title,
      summary: data.summary,
      bodyMarkdown: data.bodyMarkdown,
      sourceFactSummary: data.sourceFactSummary,
      surfaceNews: nextSurfaceNews,
      hiddenMechanism: nextHiddenMechanism,
      secondOrderImpact: nextSecondOrderImpact,
      baseScenario: data.baseScenario,
      counterScenario: data.counterScenario,
      biasNote: data.biasNote,
      editorNote: data.editorNote,
    },
  );

  const updatedAt = new Date().toISOString();
  await db
    .prepare(
      `UPDATE briefings
       SET title = ?,
           summary = ?,
           body_markdown = ?,
           source_name = ?,
           source_url = ?,
           source_fact_summary = ?,
           surface_news = ?,
           hidden_mechanism = ?,
           second_order_impact = ?,
           base_scenario = ?,
           counter_scenario = ?,
           confidence_pct = ?,
           bias_note = ?,
           editor_note = ?,
           thesis_status = ?,
           checkpoints_json = ?,
           followup_logs_json = ?,
           parent_briefing_id = ?,
           updated_at = ?
       WHERE id = ?`,
    )
    .bind(
      data.title,
      data.summary,
      data.bodyMarkdown,
      data.sourceName,
      data.sourceUrl,
      data.sourceFactSummary,
      nextSurfaceNews,
      nextHiddenMechanism,
      nextSecondOrderImpact,
      data.baseScenario,
      data.counterScenario,
      data.confidencePct ?? null,
      data.biasNote,
      data.editorNote,
      data.thesisStatus,
      nextCheckpointsJson,
      JSON.stringify(data.followupLogs),
      nextParentBriefingId,
      updatedAt,
      existing.id,
    )
    .run();

  let loggedDiffCount = 0;
  if (extractedDiff.diffs.length > 0) {
    try {
      const logId = `edit-${crypto.randomUUID()}`;
      await db
        .prepare(
          `INSERT INTO briefing_edit_logs (
             id, briefing_id, slug, changed_fields_json, diffs_json, edit_reason, learn_style, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          logId,
          existing.id,
          data.slug,
          JSON.stringify(extractedDiff.changedFields),
          JSON.stringify(extractedDiff.diffs),
          data.editReason,
          data.learnStyle ? 1 : 0,
          updatedAt,
        )
        .run();
      loggedDiffCount = extractedDiff.diffs.length;
    } catch {
      // Never block saving an edited post if the edit log table is not yet migrated
    }
  }

  const { texts } = await loadSiteContext(db);
  const linkableCompanies = isFeatureEnabled(texts, 'features.enable_company_pages')
    ? await fetchLinkableCompanies(db, { briefingId: existing.id })
    : [];
  const { html: bodyHtml, toc } = renderSafeMarkdown(data.bodyMarkdown, { linkableCompanies });

  return new Response(
    JSON.stringify({
      ok: true,
      id: existing.id,
      updatedAt,
      loggedDiffCount,
      learnStyle: data.learnStyle,
      bodyHtml,
      toc,
    }),
    {
      status: 200,
      headers,
    },
  );
};
