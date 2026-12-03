import { defineMiddleware } from 'astro:middleware';
import { resolveCanonicalRedirectUrl, shouldNoindexPagesHost } from './lib/canonical-host.js';

export const onRequest = defineMiddleware(async (context, next) => {
  const publicSiteUrl = context.locals.runtime?.env?.PUBLIC_SITE_URL;
  const redirectTarget = resolveCanonicalRedirectUrl(
    context.url,
    context.request.method,
    publicSiteUrl,
  );

  if (redirectTarget) {
    return new Response(null, {
      status: 301,
      headers: {
        Location: redirectTarget,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  const response = await next();

  if (shouldNoindexPagesHost(context.url, publicSiteUrl)) {
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return response;
});
