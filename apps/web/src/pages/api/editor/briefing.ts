import type { APIRoute } from 'astro';
import { z } from 'zod';
import { FollowupLogItemSchema, ThesisStatusSchema } from '@second-order/shared';
import { getDbFromLocals, setNoStoreHeaders } from '../../../lib/db.js';
import {
  isRequestEditorAuthenticated,
  isSameOriginMutation,
} from '../../../lib/editor-auth.js';
import { renderSafeMarkdown } from '../../../lib/markdown.js';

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
  baseScenario: z.string().trim().max(1200),
  counterScenario: z.string().trim().max(1000),
  confidencePct: z.number().int().min(0).max(100).nullable().optional(),
  biasNote: z.string().trim().max(1000),
  editorNote: z.string().trim().max(1000),
  thesisStatus: ThesisStatusSchema,
  followupLogs: z.array(FollowupLogItemSchema).max(50),
});

const EditorPreviewSchema = z.object({
  bodyMarkdown: z.string().max(120_000),
});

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
    const { html } = renderSafeMarkdown(parsed.data.bodyMarkdown);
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
    .prepare('SELECT id FROM briefings WHERE slug = ? LIMIT 1')
    .bind(data.slug)
    .first<{ id: string }>();

  if (!existing) {
    return new Response(JSON.stringify({ error: '해당 글을 찾을 수 없습니다.' }), {
      status: 404,
      headers,
    });
  }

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
           base_scenario = ?,
           counter_scenario = ?,
           confidence_pct = ?,
           bias_note = ?,
           editor_note = ?,
           thesis_status = ?,
           followup_logs_json = ?,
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
      data.baseScenario,
      data.counterScenario,
      data.confidencePct ?? null,
      data.biasNote,
      data.editorNote,
      data.thesisStatus,
      JSON.stringify(data.followupLogs),
      updatedAt,
      existing.id,
    )
    .run();

  return new Response(JSON.stringify({ ok: true, id: existing.id, updatedAt }), {
    status: 200,
    headers,
  });
};
