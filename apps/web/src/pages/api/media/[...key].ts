import type { APIRoute } from 'astro';
import { setNoStoreHeaders } from '../../../lib/db.js';

const SAFE_INLINE_MEDIA_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/avif',
  'image/gif',
]);

const ACTIVE_SCRIPTING_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
  'text/ecmascript',
  'application/ecmascript',
  'text/css',
  'image/svg+xml',
  'text/xml',
  'application/xml',
  'text/xsl',
  'application/xslt+xml',
  'multipart/related',
]);

const CONTROL_CHAR_RE = /\p{Cc}/u;
const NON_PRINTABLE_ASCII_RE = /[^\x20-\x7e]/;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c|00)/i;
const VALID_MIME_BASE_RE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}$/;

export function isValidMediaKey(key: string | undefined): key is string {
  if (typeof key !== 'string' || !key || key.length > 256 || key.trim().length === 0 || key !== key.trim()) {
    return false;
  }
  if (
    key.startsWith('/') ||
    key.endsWith('/') ||
    key.includes('..') ||
    key.includes('//') ||
    key.includes('\\') ||
    CONTROL_CHAR_RE.test(key) ||
    LONE_SURROGATE_RE.test(key) ||
    ENCODED_TRAVERSAL_RE.test(key)
  ) {
    return false;
  }
  const segments = key.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.trim().length === 0 || seg !== seg.trim()) {
      return false;
    }
  }
  return true;
}

function textNoStoreResponse(body: string, status: number): Response {
  const headers = new Headers({ 'Content-Type': 'text/plain; charset=utf-8' });
  setNoStoreHeaders(headers);
  return new Response(body, { status, headers });
}

export const GET: APIRoute = async ({ params, locals }) => {
  const key = params.key;
  if (!isValidMediaKey(key)) {
    return textNoStoreResponse('Invalid media key', 400);
  }

  const bucket = locals.runtime?.env?.MEDIA_BUCKET;
  if (!bucket) {
    return textNoStoreResponse('Media bucket unavailable', 503);
  }

  let object: R2ObjectBody | null;
  try {
    object = await bucket.get(key);
  } catch (error) {
    console.error('[media] Failed to read R2 object:', error);
    return textNoStoreResponse('Media storage temporarily unavailable', 503);
  }
  if (!object) {
    return textNoStoreResponse('Not Found', 404);
  }

  const rawTypeCandidate =
    typeof object.httpMetadata?.contentType === 'string'
      ? object.httpMetadata.contentType.trim()
      : 'application/octet-stream';
  const rawType = NON_PRINTABLE_ASCII_RE.test(rawTypeCandidate)
    ? 'application/octet-stream'
    : rawTypeCandidate;
  const baseType = rawType.split(';')[0]?.trim().toLowerCase() ?? 'application/octet-stream';
  const safeInline = SAFE_INLINE_MEDIA_TYPES.has(baseType);
  const isActiveScripting =
    ACTIVE_SCRIPTING_TYPES.has(baseType) ||
    baseType.endsWith('+xml') ||
    baseType.includes('html') ||
    baseType.includes('script') ||
    baseType.includes('xml');
  const contentType = safeInline
    ? baseType
    : isActiveScripting || !VALID_MIME_BASE_RE.test(baseType)
      ? 'application/octet-stream'
      : rawType || 'application/octet-stream';

  const headers = new Headers();
  headers.set('Content-Type', contentType);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (!safeInline) {
    headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
    headers.set('Content-Disposition', 'attachment');
  }

  return new Response(object.body, { status: 200, headers });
};
