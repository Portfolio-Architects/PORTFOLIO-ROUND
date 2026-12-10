import { defineMiddleware } from 'astro:middleware';
import { resolveCanonicalRedirectUrl, shouldNoindexPagesHost } from './lib/canonical-host.js';
import { applySecurityHeaders } from './lib/security-headers.js';

export const onRequest = defineMiddleware(async (context, next) => {
  const publicSiteUrl = context.locals.runtime?.env?.PUBLIC_SITE_URL;
  const redirectTarget = resolveCanonicalRedirectUrl(
    context.url,
    context.request.method,
    publicSiteUrl,
  );

  if (redirectTarget) {
    const redirectHeaders = new Headers({
      Location: redirectTarget,
      'Cache-Control': 'public, max-age=3600',
    });
    applySecurityHeaders(redirectHeaders);
    return new Response(null, {
      status: 301,
      headers: redirectHeaders,
    });
  }

  const response = await next();
  const headers = new Headers(response.headers);
  applySecurityHeaders(headers);

  if (shouldNoindexPagesHost(context.url, publicSiteUrl)) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
