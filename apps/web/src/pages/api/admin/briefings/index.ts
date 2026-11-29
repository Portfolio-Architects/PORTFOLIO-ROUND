import type { APIRoute } from 'astro';
import { getDbFromLocals } from '../../../../lib/db.js';
import { createAdminBriefing } from '../../../../lib/admin-service.js';
import {
  collectCompanyDetailPaths,
  getCorePublicPaths,
  purgeCloudflareCache,
} from '../../../../lib/cache-purge.js';

export const GET: APIRoute = async ({ locals }) => {
  const db = getDbFromLocals(locals);
  const res = await db
    .prepare('SELECT * FROM briefings ORDER BY created_at DESC LIMIT 100')
    .all();
  return new Response(JSON.stringify({ briefings: res.results ?? [] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const db = getDbFromLocals(locals);
    const body = await request.json();
    const created = await createAdminBriefing(db, body);
    const companyPaths = await collectCompanyDetailPaths(db, created.companyIds);

    const purge = await purgeCloudflareCache(
      getCorePublicPaths([`/briefings/${created.slug}`, ...companyPaths]),
      locals.runtime?.env ?? {},
    );

    return new Response(JSON.stringify({ ...created, cachePurge: purge }), {
      status: 201,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message || 'Invalid briefing payload' }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }
};
