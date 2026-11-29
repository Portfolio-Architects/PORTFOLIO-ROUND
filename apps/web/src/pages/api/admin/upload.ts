import type { APIRoute } from 'astro';
import { getDbFromLocals } from '../../../lib/db.js';
import {
  R2_FREE_QUOTA_BYTES,
  validateImageUploadBuffer,
} from '../../../lib/admin-service.js';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return new Response(JSON.stringify({ error: 'file 필드가 필요합니다.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const validation = validateImageUploadBuffer(bytes, file.type);

    if (!validation.valid) {
      return new Response(JSON.stringify({ error: validation.error }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const bucket = locals.runtime?.env?.MEDIA_BUCKET;
    if (!bucket) {
      return new Response(
        JSON.stringify({ error: 'Cloudflare R2 버킷 바인딩(MEDIA_BUCKET)이 설정되지 않았습니다.' }),
        { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }

    const now = new Date();
    const ym = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const rand = crypto.randomUUID().slice(0, 12);
    const r2Key = `columns/${ym}/${rand}.${validation.ext}`;

    await bucket.put(r2Key, bytes, {
      httpMetadata: {
        contentType: validation.contentType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });

    const baseUrl = (
      locals.runtime?.env?.R2_PUBLIC_BASE_URL || `${new URL(request.url).origin}/api/media`
    ).replace(/\/$/, '');
    const publicUrl = `${baseUrl}/${r2Key}`;

    const db = getDbFromLocals(locals);
    await db
      .prepare(`
        INSERT INTO media_assets (id, r2_key, public_url, content_type, size_bytes)
        VALUES (?, ?, ?, ?, ?)
      `)
      .bind(`med-${rand}`, r2Key, publicUrl, validation.contentType, bytes.byteLength)
      .run();

    const usage = await db
      .prepare('SELECT COALESCE(SUM(size_bytes), 0) AS total_bytes FROM media_assets')
      .first<{ total_bytes: number }>();

    return new Response(
      JSON.stringify({
        url: publicUrl,
        r2Key,
        contentType: validation.contentType,
        sizeBytes: bytes.byteLength,
        totalUsedBytes: Number(usage?.total_bytes ?? bytes.byteLength),
        quotaBytes: R2_FREE_QUOTA_BYTES,
      }),
      { status: 201, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message || 'Upload failed' }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }
};
