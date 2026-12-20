import type { APIRoute } from 'astro';
import { z } from 'zod';
import { CompanyProfileRowSchema } from '@second-order/shared';
import { readRequestJsonBounded } from '../../../lib/bounded-fetch.js';
import { getDbFromLocals, setNoStoreHeaders } from '../../../lib/db.js';
import {
  isRequestEditorAuthenticated,
  isSameOriginMutation,
} from '../../../lib/editor-auth.js';

const CompanyProfilePatchSchema = z.object({
  companyId: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .refine((v) => !/\p{Cc}/u.test(v), '유효한 종목 ID가 필요합니다.'),
  oneLiner: z.string().trim().max(260),
  rows: z.array(CompanyProfileRowSchema).max(12),
});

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

  const jsonRead = await readRequestJsonBounded(request, 64 * 1024);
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

  const parsed = CompanyProfilePatchSchema.safeParse(body);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || '입력값을 확인해 주세요.';
    return new Response(JSON.stringify({ error: firstMsg }), { status: 400, headers });
  }

  const { companyId, oneLiner, rows } = parsed.data;
  try {
    const db = getDbFromLocals(locals);

    const existing = await db
      .prepare("SELECT id FROM companies WHERE id = ? AND entity_type = 'listed_stock' LIMIT 1")
      .bind(companyId)
      .first<{ id: string }>();

    if (!existing) {
      return new Response(JSON.stringify({ error: '해당 상장사를 찾을 수 없습니다.' }), {
        status: 404,
        headers,
      });
    }

    const hasContent = oneLiner.length > 0 || rows.length > 0;
    const profileObj = hasContent ? { oneLiner, rows } : null;
    const profileJson = profileObj ? JSON.stringify(profileObj) : '{}';
    const updatedAt = new Date().toISOString();

    await db
      .prepare('UPDATE companies SET profile_json = ?, updated_at = ? WHERE id = ?')
      .bind(profileJson, updatedAt, existing.id)
      .run();

    return new Response(
      JSON.stringify({ ok: true, id: existing.id, profile: profileObj, updatedAt }),
      { status: 200, headers },
    );
  } catch (err) {
    console.error('[api/editor/company-profile] storage failure:', err);
    return new Response(JSON.stringify({ error: '저장 처리 중 일시적인 오류가 발생했습니다.' }), {
      status: 503,
      headers,
    });
  }
};
