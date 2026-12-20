import { defineMiddleware } from 'astro:middleware';
import { resolveCanonicalRedirectUrl } from './lib/canonical-host.js';
import { applySecurityHeaders, finalizeMiddlewareResponseHeaders } from './lib/security-headers.js';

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
    applySecurityHeaders(redirectHeaders, { isHttps: context.url.protocol === 'https:' });
    return new Response(null, {
      status: 301,
      headers: redirectHeaders,
    });
  }

  const response = await next();
  const headers = new Headers(response.headers);
  finalizeMiddlewareResponseHeaders(headers, {
    status: response.status,
    requestUrl: context.url,
    publicSiteUrl,
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
