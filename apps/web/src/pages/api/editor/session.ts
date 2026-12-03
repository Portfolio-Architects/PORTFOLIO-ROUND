import type { APIRoute } from 'astro';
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

  let provided: string;
  try {
    const body = (await request.json()) as { password?: unknown };
    provided = typeof body?.password === 'string' ? body.password.trim() : '';
  } catch {
    return new Response(JSON.stringify({ error: '잘못된 요청 형식입니다.' }), {
      status: 400,
      headers,
    });
  }

  const ok = provided.length > 0 && (await constantTimeStringEqual(provided, secret));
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
