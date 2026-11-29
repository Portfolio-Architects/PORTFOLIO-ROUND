import { defineMiddleware } from 'astro:middleware';
import { authenticateAdminRequest } from './lib/auth.js';
import { setNoStoreHeaders } from './lib/db.js';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readProcessEnv(key: string): string | undefined {
  return typeof process !== 'undefined' && process.env ? process.env[key] : undefined;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = new URL(context.request.url);
  const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
  const isAdminApi = pathname === '/api/admin' || pathname.startsWith('/api/admin/');

  if (isAdminPage || isAdminApi) {
    const env = context.locals.runtime?.env ?? {};
    const auth = await authenticateAdminRequest(context.request, {
      ADMIN_DEV_BYPASS: env.ADMIN_DEV_BYPASS ?? readProcessEnv('ADMIN_DEV_BYPASS'),
      ADMIN_DEV_EMAIL: env.ADMIN_DEV_EMAIL ?? readProcessEnv('ADMIN_DEV_EMAIL'),
      CF_ACCESS_TEAM_DOMAIN: env.CF_ACCESS_TEAM_DOMAIN ?? readProcessEnv('CF_ACCESS_TEAM_DOMAIN'),
      CF_ACCESS_AUD: env.CF_ACCESS_AUD ?? readProcessEnv('CF_ACCESS_AUD'),
    });

    if (!auth.authenticated || !auth.user) {
      const safeReason = auth.reason ?? 'Admin authentication required';
      if (isAdminApi) {
        return new Response(
          JSON.stringify({
            error: 'Unauthorized',
            reason: safeReason,
          }),
          {
            status: 401,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          },
        );
      }

      return new Response(
        `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>403 접근 제한</title></head>
        <body style="font-family:Pretendard,sans-serif;background:#fafafb;color:#1c2128;max-width:520px;margin:80px auto;padding:24px;line-height:1.65;">
          <h1>관리자 인증이 필요합니다</h1>
          <p>이 경로는 Cloudflare Access로 보호되어 있습니다.</p>
          <p style="color:#545d68;font-size:14px;">사유: ${escapeHtml(safeReason)}</p>
          <p><a href="/" style="color:#1e3a5f;">공개 대시보드로 돌아가기</a></p>
        </body></html>`,
        {
          status: 403,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        },
      );
    }

    context.locals.adminUser = auth.user;
    const response = await next();
    setNoStoreHeaders(response.headers);
    return response;
  }

  return next();
});
