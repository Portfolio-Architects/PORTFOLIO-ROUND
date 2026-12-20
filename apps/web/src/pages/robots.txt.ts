import type { APIRoute } from 'astro';
import { resolveSiteOrigin, setPublicCacheHeaders } from '../lib/db.js';

export const GET: APIRoute = async ({ locals, url }) => {
  const siteOrigin = resolveSiteOrigin(locals.runtime?.env?.PUBLIC_SITE_URL, url);
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    `Sitemap: ${siteOrigin}/sitemap.xml`,
    '',
  ].join('\n');

  const headers = new Headers({ 'Content-Type': 'text/plain; charset=utf-8' });
  setPublicCacheHeaders(headers, { browserMaxAge: 0, edgeMaxAge: 3600 });
  return new Response(body, { status: 200, headers });
};
