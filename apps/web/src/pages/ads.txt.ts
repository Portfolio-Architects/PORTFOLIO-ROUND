import type { APIRoute } from 'astro';
import {
  createNotFoundResponse,
  getDbFromLocals,
  loadSiteContext,
  setNoStoreHeaders,
  setPublicCacheHeaders,
} from '../lib/db.js';

export const GET: APIRoute = async ({ locals }) => {
  let content: string;
  try {
    const db = getDbFromLocals(locals);
    const { texts } = await loadSiteContext(db);
    content = (texts['ads.ads_txt'] ?? '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\p{Cc}]/gu, (ch) => (ch === '\n' || ch === '\t' ? ch : ''))
      .trim();
  } catch (error) {
    console.error('[ads.txt] Failed to load ads.txt:', error);
    const errHeaders = new Headers({
      'Content-Type': 'text/plain; charset=utf-8',
      'Retry-After': '60',
    });
    setNoStoreHeaders(errHeaders);
    return new Response('ads.txt temporarily unavailable', { status: 503, headers: errHeaders });
  }

  if (!content) {
    return createNotFoundResponse();
  }

  const headers = new Headers({ 'Content-Type': 'text/plain; charset=utf-8' });
  setPublicCacheHeaders(headers, { browserMaxAge: 0, edgeMaxAge: 3600 });
  return new Response(`${content}\n`, { status: 200, headers });
};
