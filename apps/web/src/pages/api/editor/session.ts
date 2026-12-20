import type { APIRoute } from 'astro';
import { readRequestJsonBounded } from '../../../lib/bounded-fetch.js';
import { setNoStoreHeaders } from '../../../lib/db.js';
import {
  buildClearEditorSessionCookie,
  buildEditorSessionCookie,
  constantTimeStringEqual,
  createEditorSessionToken,
  isLocalDevEditorBypassAllowed,
  isRequestEditorAuthenticated,
  isSameOriginMutation,
  resolveEditorSecret,
} from '../../../lib/editor-auth.js';

export const GET: APIRoute = async ({ request, url, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);
  const state = await isRequestEditorAuthenticated(request, url, locals);
  return new Response(JSON.stringify(state), { status: 200, headers });
};

export const POST: APIRoute = async ({ request, url, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!isSameOriginMutation(request, url, locals)) {
    return new Response(JSON.stringify({ error: 'Forbidden origin' }), { status: 403, headers });
  }

  const secret = resolveEditorSecret(locals);
  if (isLocalDevEditorBypassAllowed(url, secret)) {
    return new Response(
      JSON.stringify({ authenticated: true, localDevBypass: true, configured: true }),
      { status: 200, headers },
    );
  }

  if (!secret) {
    return new Response(
      JSON.stringify({
        error:
          '편집 비밀번호가 설정되지 않았습니다. Cloudflare Pages 환경변수에 EDITOR_PASSWORD(또는 INGEST_API_TOKEN)를 등록해 주세요.',
      }),
      { status: 503, headers },
    );
  }

  const jsonRead = await readRequestJsonBounded(request, 8 * 1024);
  if (!jsonRead.ok) {
    return new Response(
      JSON.stringify({
        error:
          jsonRead.reason === 'too_large'
            ? '요청 본문이 허용 크기를 초과했습니다.'
            : '잘못된 요청 형식입니다.',
      }),
      { status: jsonRead.reason === 'too_large' ? 413 : 400, headers },
    );
  }
  const rawBody = jsonRead.data;
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return new Response(JSON.stringify({ error: '잘못된 요청 형식입니다.' }), {
      status: 400,
      headers,
    });
  }
  const passwordField = (rawBody as { password?: unknown }).password;
  if (typeof passwordField !== 'string') {
    return new Response(JSON.stringify({ error: '비밀번호를 입력해 주세요.' }), {
      status: 400,
      headers,
    });
  }
  const provided = passwordField.trim();

  const ok =
    provided.length > 0 &&
    provided.length <= 512 &&
    (await constantTimeStringEqual(provided, secret));
  if (!ok) {
    // Brief constant delay to slow brute-force attempts
    await new Promise((resolve) => setTimeout(resolve, 250));
    return new Response(JSON.stringify({ error: '비밀번호가 일치하지 않습니다.' }), {
      status: 401,
      headers,
    });
  }

  const token = await createEditorSessionToken(secret);
  headers.append('Set-Cookie', buildEditorSessionCookie(token, url));
  return new Response(
    JSON.stringify({ authenticated: true, localDevBypass: false, configured: true }),
    { status: 200, headers },
  );
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!isSameOriginMutation(request, url, locals)) {
    return new Response(JSON.stringify({ error: 'Forbidden origin' }), { status: 403, headers });
  }

  headers.append('Set-Cookie', buildClearEditorSessionCookie(url));
  return new Response(JSON.stringify({ authenticated: false }), { status: 200, headers });
};
