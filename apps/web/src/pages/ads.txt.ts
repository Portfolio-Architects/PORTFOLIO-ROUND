import type { APIRoute } from 'astro';
import { getDbFromLocals, loadSiteContext, setPublicCacheHeaders } from '../lib/db.js';

export const GET: APIRoute = async ({ locals }) => {
  const db = getDbFromLocals(locals);
  const { texts } = await loadSiteContext(db);
  const content = (texts['ads.ads_txt'] ?? '').trim();

  if (!content) {
    return new Response('Not Found', { status: 404 });
  }

  const headers = new Headers({ 'Content-Type': 'text/plain; charset=utf-8' });
  setPublicCacheHeaders(headers, { browserMaxAge: 0, edgeMaxAge: 3600 });
  return new Response(`${content}\n`, { status: 200, headers });
};
