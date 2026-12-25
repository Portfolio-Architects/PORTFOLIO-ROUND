import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  CheckpointItemSchema,
  countReadableChars,
  EditorialTrackSchema,
  FollowupLogItemSchema,
  isFeatureEnabled,
  OptionalHttpUrlSchema as SharedOptionalHttpUrlSchema,
  resolveEditorialTrack,
  SafeImageUrlSchema,
  ThesisStatusSchema,
  type ContentStatus,
  type EditorialTrack,
} from '@second-order/shared';
import { readRequestJsonBounded } from '../../../lib/bounded-fetch.js';
import { getDbFromLocals, loadSiteContext, setNoStoreHeaders } from '../../../lib/db.js';
import { extractBriefingEditDiffs, parseStoredEditDiffsJson } from '../../../lib/edit-diff.js';
import {
  isRequestEditorAuthenticated,
  isSameOriginMutation,
} from '../../../lib/editor-auth.js';
import { buildNaverEntryKit } from '../../../lib/editorial/naver-entry-kit.js';
import { renderSafeMarkdown } from '../../../lib/markdown.js';
import { fetchBriefingBySlug, fetchLinkableCompanies } from '../../../lib/queries/details.js';

const OptionalHttpUrlSchema = SharedOptionalHttpUrlSchema.refine(
  (v) => v === '' || (v.length <= 500 && !/\s/.test(v)),
  '출처 URL은 500자 이하의 올바른 http:// 또는 https:// 주소여야 합니다.',
);

const NO_CONTROL_CHAR_RE = /\p{Cc}/u;
const SafeSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .refine((v) => !NO_CONTROL_CHAR_RE.test(v), '유효한 slug가 필요합니다.');

const EditorBriefingPatchSchema = z.object({
  slug: SafeSlugSchema,
  title: z.string().trim().min(1, '제목을 입력해 주세요.').max(180),
  summary: z.string().trim().max(600),
  bodyMarkdown: z.string().trim().min(1, '본문을 입력해 주세요.').max(120_000),
  editorialTrack: EditorialTrackSchema.optional(),
  coverImageUrl: SafeImageUrlSchema.refine(
    (v) => v === '' || v.length <= 500,
    '커버 이미지 주소는 500자 이하의 올바른 경로 또는 http(s) URL이어야 합니다.',
  ).optional(),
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
  parentBriefingSlug: z
    .string()
    .trim()
    .max(160)
    .refine((v) => !NO_CONTROL_CHAR_RE.test(v), '이전 글 슬러그가 올바르지 않습니다.')
    .optional(),
  learnStyle: z.boolean().optional().default(true),
  editReason: z.string().trim().max(200).optional().default(''),
  targetStatus: z.enum(['draft', 'published']).optional(),
});

const EditorPreviewSchema = z.object({
  bodyMarkdown: z.string().max(120_000),
  slug: z
    .string()
    .trim()
    .max(160)
    .refine((v) => !NO_CONTROL_CHAR_RE.test(v), '유효한 slug가 필요합니다.')
    .optional(),
});

const EditorNaverKitSchema = z.object({
  action: z.literal('naver_kit'),
  slug: z.string().trim().max(160).default(''),
  title: z.string().max(240).default(''),
  summary: z.string().max(1200).optional(),
  bodyMarkdown: z.string().max(120_000).optional(),
  sourceName: z.string().max(200).optional(),
  surfaceNews: z.string().max(2000).optional(),
  hiddenMechanism: z.string().max(2000).optional(),
  secondOrderImpact: z.string().max(2000).optional(),
  baseScenario: z.string().max(2000).optional(),
  counterScenario: z.string().max(2000).optional(),
  checkpoints: z.array(CheckpointItemSchema).max(10).optional(),
  siteOrigin: z.string().max(200).optional(),
  linkTarget: z
    .enum([
      'article',
      'us-stock-tax',
      'tax-saving-accounts',
      'dividend-tax',
      'us-etf-real-cost',
      'productive-isa',
      'dependent-1m-check',
      'scenarios',
    ])
    .optional(),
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
  if (!slug || slug.length > 160 || /\p{Cc}/u.test(slug)) {
    return new Response(JSON.stringify({ error: '유효한 slug가 필요합니다.' }), {
      status: 400,
      headers,
    });
  }

  const includeBriefing = url.searchParams.get('includeBriefing') === '1';

  try {
    const db = getDbFromLocals(locals);
    const [logsRes, detail] = await Promise.all([
      db
        .prepare(
          `SELECT id, diffs_json, edit_reason, learn_style, created_at
           FROM briefing_edit_logs
           WHERE slug = ?
           ORDER BY created_at DESC, id DESC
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
        .catch(() => ({ results: [] })),
      includeBriefing ? fetchBriefingBySlug(db, slug, { includeDraft: true }) : Promise.resolve(null),
    ]);

    if (includeBriefing && !detail) {
      return new Response(JSON.stringify({ error: '해당 글을 찾을 수 없습니다.' }), {
        status: 404,
        headers,
      });
    }

    const logs = (logsRes.results ?? []).map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      learnStyle: Number(row.learn_style) === 1,
      editReason: row.edit_reason ?? '',
      diffs: parseStoredEditDiffsJson(row.diffs_json),
    }));

    const editableBriefing = detail
      ? {
          slug: detail.slug,
          status: detail.status,
          editorialTrack: detail.editorialTrack,
          coverImageUrl: detail.coverImageUrl,
          title: detail.title,
          summary: detail.summary,
          bodyMarkdown: detail.bodyMarkdown,
          sourceName: detail.sourceName,
          sourceUrl: detail.sourceUrl,
          sourceFactSummary: detail.sourceFactSummary,
          surfaceNews: detail.surfaceNews,
          hiddenMechanism: detail.hiddenMechanism,
          secondOrderImpact: detail.secondOrderImpact,
          baseScenario: detail.baseScenario,
          counterScenario: detail.counterScenario,
          confidencePct: detail.confidencePct,
          biasNote: detail.biasNote,
          editorNote: detail.editorNote,
          thesisStatus: detail.thesisStatus,
          checkpoints: detail.checkpoints,
          followupLogs: detail.followupLogs,
          parentBriefingSlug: detail.parentBriefing?.slug ?? '',
        }
      : undefined;

    return new Response(
      JSON.stringify(editableBriefing ? { logs, briefing: editableBriefing } : { logs }),
      { status: 200, headers },
    );
  } catch (err) {
    console.error('[api/editor/briefing] GET storage failure:', err);
    return new Response(JSON.stringify({ error: '편집 이력을 불러올 수 없습니다.' }), {
      status: 503,
      headers,
    });
  }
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

  const jsonRead = await readRequestJsonBounded(request, 512 * 1024);
  if (!jsonRead.ok) {
    return new Response(
      JSON.stringify({
        error:
          jsonRead.reason === 'too_large'
            ? '미리보기 요청 본문이 허용 크기를 초과했습니다.'
            : '미리보기 생성에 실패했습니다.',
      }),
      { status: jsonRead.reason === 'too_large' ? 413 : 400, headers },
    );
  }

  try {
    if (
      jsonRead.data &&
      typeof jsonRead.data === 'object' &&
      !Array.isArray(jsonRead.data) &&
      (jsonRead.data as { action?: unknown }).action === 'naver_kit'
    ) {
      const kitParsed = EditorNaverKitSchema.safeParse(jsonRead.data);
      if (!kitParsed.success) {
        return new Response(JSON.stringify({ error: '네이버 요약 입력값이 올바르지 않습니다.' }), {
          status: 400,
          headers,
        });
      }
      const kit = buildNaverEntryKit(kitParsed.data);
      return new Response(JSON.stringify({ kit }), { status: 200, headers });
    }

    const parsed = EditorPreviewSchema.safeParse(jsonRead.data);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: '미리보기 입력값이 올바르지 않습니다.' }), {
        status: 400,
        headers,
      });
    }
    let linkableCompanies: Awaited<ReturnType<typeof fetchLinkableCompanies>> = [];
    if (locals?.runtime?.env?.DB) {
      try {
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
      } catch {
        linkableCompanies = [];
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

  const jsonRead = await readRequestJsonBounded(request, 512 * 1024);
  if (!jsonRead.ok) {
    return new Response(
      JSON.stringify({
        error:
          jsonRead.reason === 'too_large'
            ? '요청 본문이 허용 크기를 초과했습니다.'
            : '잘못된 JSON 요청입니다.',
      }),
      { status: jsonRead.reason === 'too_large' ? 413 : 400, headers },
    );
  }
  const body = jsonRead.data;

  const parsed = EditorBriefingPatchSchema.safeParse(body);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || '입력값을 확인해 주세요.';
    return new Response(JSON.stringify({ error: firstMsg }), { status: 400, headers });
  }

  const data = parsed.data;
  try {
    const db = getDbFromLocals(locals);
    const existing = await db
      .prepare(
        `SELECT id, status, published_at, sector_code, editorial_track, cover_image_url,
                title, summary, body_markdown, source_fact_summary,
                surface_news, hidden_mechanism, second_order_impact,
                base_scenario, counter_scenario, confidence_pct, bias_note, editor_note, checkpoints_json,
                parent_briefing_id
         FROM briefings
         WHERE slug = ?
         LIMIT 1`,
      )
      .bind(data.slug)
      .first<{
        id: string;
        status?: ContentStatus | null;
        published_at?: string | null;
        sector_code?: string | null;
        editorial_track?: string | null;
        cover_image_url?: string | null;
        title: string | null;
        summary: string | null;
        body_markdown: string | null;
        source_fact_summary: string | null;
        surface_news: string | null;
        hidden_mechanism: string | null;
        second_order_impact: string | null;
        base_scenario: string | null;
        counter_scenario: string | null;
        confidence_pct: number | null;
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
          .prepare('SELECT id, parent_briefing_id FROM briefings WHERE slug = ? LIMIT 1')
          .bind(data.parentBriefingSlug)
          .first<{ id: string; parent_briefing_id: string | null }>();
        if (!parentRow) {
          return new Response(
            JSON.stringify({ error: '연결할 이전 글 슬러그를 찾을 수 없습니다.' }),
            { status: 400, headers },
          );
        }
        if (parentRow.id === existing.id) {
          return new Response(
            JSON.stringify({ error: '자기 자신을 이전 글로 연결할 수 없습니다.' }),
            { status: 400, headers },
          );
        }
        // Reject multi-hop parent cycles (e.g. A -> B -> A) by walking ancestor chain
        const visitedAncestors = new Set<string>([existing.id, parentRow.id]);
        let cursorParentId: string | null = parentRow.parent_briefing_id ?? null;
        for (let depth = 0; depth < 20 && cursorParentId; depth++) {
          if (cursorParentId === existing.id || visitedAncestors.has(cursorParentId)) {
            return new Response(
              JSON.stringify({ error: '이전 글 연결이 순환 구조를 만듭니다.' }),
              { status: 400, headers },
            );
          }
          visitedAncestors.add(cursorParentId);
          const ancestor = await db
            .prepare('SELECT parent_briefing_id FROM briefings WHERE id = ? LIMIT 1')
            .bind(cursorParentId)
            .first<{ parent_briefing_id: string | null }>();
          cursorParentId = ancestor?.parent_briefing_id ?? null;
        }
        if (cursorParentId) {
          return new Response(
            JSON.stringify({ error: '이전 글 연결 깊이가 너무 깊어 연결할 수 없습니다.' }),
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
    const nextConfidencePct =
      data.confidencePct !== undefined ? data.confidencePct : (existing.confidence_pct ?? null);
    const nextEditorialTrack: EditorialTrack =
      data.editorialTrack !== undefined
        ? data.editorialTrack
        : resolveEditorialTrack(existing.editorial_track, existing.sector_code);
    const nextCoverImageUrl =
      data.coverImageUrl !== undefined ? data.coverImageUrl : (existing.cover_image_url ?? '');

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

    const currentStatus: ContentStatus =
      existing.status === 'draft' || existing.status === 'archived' || existing.status === 'published'
        ? existing.status
        : 'published';
    const nextStatus: ContentStatus = data.targetStatus ?? currentStatus;
    if (data.targetStatus === 'published' && countReadableChars(data.bodyMarkdown) < 100) {
      return new Response(
        JSON.stringify({ error: '발행하려면 본문이 최소 100자 이상이어야 합니다.' }),
        { status: 400, headers },
      );
    }

    const updatedAt = new Date().toISOString();
    const nextPublishedAt =
      data.targetStatus === 'published'
        ? existing.published_at || updatedAt
        : (existing.published_at ?? null);
    await db
      .prepare(
        `UPDATE briefings
         SET title = ?,
             summary = ?,
             body_markdown = ?,
             editorial_track = ?,
             cover_image_url = ?,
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
             status = ?,
             published_at = ?,
             updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        data.title,
        data.summary,
        data.bodyMarkdown,
        nextEditorialTrack,
        nextCoverImageUrl,
        data.sourceName,
        data.sourceUrl,
        data.sourceFactSummary,
        nextSurfaceNews,
        nextHiddenMechanism,
        nextSecondOrderImpact,
        data.baseScenario,
        data.counterScenario,
        nextConfidencePct,
        data.biasNote,
        data.editorNote,
        data.thesisStatus,
        nextCheckpointsJson,
        JSON.stringify(data.followupLogs),
        nextParentBriefingId,
        nextStatus,
        nextPublishedAt,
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

    let linkableCompanies: Awaited<ReturnType<typeof fetchLinkableCompanies>> = [];
    try {
      const { texts } = await loadSiteContext(db);
      if (isFeatureEnabled(texts, 'features.enable_company_pages')) {
        linkableCompanies = await fetchLinkableCompanies(db, { briefingId: existing.id });
      }
    } catch {
      linkableCompanies = [];
    }
    const { html: bodyHtml, toc } = renderSafeMarkdown(data.bodyMarkdown, { linkableCompanies });

    return new Response(
      JSON.stringify({
        ok: true,
        id: existing.id,
        status: nextStatus,
        publishedAt: nextPublishedAt,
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
  } catch (err) {
    console.error('[api/editor/briefing] PATCH storage failure:', err);
    return new Response(JSON.stringify({ error: '저장 처리 중 일시적인 오류가 발생했습니다.' }), {
      status: 503,
      headers,
    });
  }
};
