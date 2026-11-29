import type { APIRoute } from 'astro';
import { getDbFromLocals } from '../../../../lib/db.js';
import { createAdminColumn } from '../../../../lib/admin-service.js';
import {
  collectCompanyDetailPaths,
  getCorePublicPaths,
  purgeCloudflareCache,
} from '../../../../lib/cache-purge.js';

export const GET: APIRoute = async ({ locals }) => {
  const db = getDbFromLocals(locals);
  const res = await db.prepare('SELECT * FROM columns ORDER BY updated_at DESC').all();
  return new Response(JSON.stringify({ columns: res.results ?? [] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const db = getDbFromLocals(locals);
    const body = await request.json();
    const created = await createAdminColumn(db, body);
    const companyPaths = await collectCompanyDetailPaths(db, created.companyIds);

    const purge = await purgeCloudflareCache(
      getCorePublicPaths([`/columns/${created.slug}`, ...companyPaths]),
      locals.runtime?.env ?? {},
    );

    return new Response(JSON.stringify({ ...created, cachePurge: purge }), {
      status: 201,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message || 'Invalid column payload' }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }
};
