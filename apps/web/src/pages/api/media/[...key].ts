import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ params, locals }) => {
  const key = params.key;
  if (!key || key.includes('..')) {
    return new Response('Invalid media key', { status: 400 });
  }

  const bucket = locals.runtime?.env?.MEDIA_BUCKET;
  if (!bucket) {
    return new Response('Media bucket unavailable', { status: 503 });
  }

  const object = await bucket.get(key);
  if (!object) {
    return new Response('Not Found', { status: 404 });
  }

  const headers = new Headers();
  headers.set('Content-Type', object.httpMetadata?.contentType ?? 'application/octet-stream');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Content-Type-Options', 'nosniff');

  return new Response(object.body, { status: 200, headers });
};
