import type { APIRoute } from 'astro';
import { getDbFromLocals } from '../../../../lib/db.js';
import { updateAdminColumn } from '../../../../lib/admin-service.js';
import {
  collectCompanyDetailPaths,
  getCorePublicPaths,
  purgeCloudflareCache,
} from '../../../../lib/cache-purge.js';

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const id = params.id ?? '';
  try {
    const db = getDbFromLocals(locals);
    const body = await request.json();
    const updated = await updateAdminColumn(db, id, body);
    if (!updated) {
      return new Response(JSON.stringify({ error: 'Column not found' }), { status: 404 });
    }
    const companyPaths = await collectCompanyDetailPaths(db, updated.companyIds);
    const purge = await purgeCloudflareCache(
      getCorePublicPaths([`/columns/${updated.slug}`, ...companyPaths]),
      locals.runtime?.env ?? {},
    );
    return new Response(JSON.stringify({ ...updated, cachePurge: purge }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message || 'Update column failed' }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  const id = params.id ?? '';
  const db = getDbFromLocals(locals);
  const existing = await db
    .prepare('SELECT slug FROM columns WHERE id = ?')
    .bind(id)
    .first<{ slug: string }>();
  if (!existing) {
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
  }
  const tagged = await db
    .prepare('SELECT company_id FROM column_companies WHERE column_id = ?')
    .bind(id)
    .all<{ company_id: string }>();
  const companyPaths = await collectCompanyDetailPaths(
    db,
    (tagged.results ?? []).map((r) => r.company_id),
  );
  await db.prepare('DELETE FROM columns WHERE id = ?').bind(id).run();
  await purgeCloudflareCache(
    getCorePublicPaths([`/columns/${existing.slug}`, ...companyPaths]),
    locals.runtime?.env ?? {},
  );
  return new Response(JSON.stringify({ deleted: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
