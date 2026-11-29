import type { APIRoute } from 'astro';
import { getDbFromLocals } from '../../../../lib/db.js';
import { updateAdminBriefing } from '../../../../lib/admin-service.js';
import {
  collectCompanyDetailPaths,
  getCorePublicPaths,
  purgeCloudflareCache,
} from '../../../../lib/cache-purge.js';

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const id = params.id ?? '';
  if (!id) {
    return new Response(JSON.stringify({ error: 'Missing briefing id' }), { status: 400 });
  }
  try {
    const db = getDbFromLocals(locals);
    const body = await request.json();
    const updated = await updateAdminBriefing(db, id, body);
    if (!updated) {
      return new Response(JSON.stringify({ error: 'Briefing not found' }), { status: 404 });
    }

    const companyPaths = await collectCompanyDetailPaths(db, updated.companyIds);
    const purge = await purgeCloudflareCache(
      getCorePublicPaths([`/briefings/${updated.slug}`, ...companyPaths]),
      locals.runtime?.env ?? {},
    );

    return new Response(JSON.stringify({ ...updated, cachePurge: purge }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message || 'Update failed' }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  const id = params.id ?? '';
  const db = getDbFromLocals(locals);
  const existing = await db
    .prepare('SELECT slug FROM briefings WHERE id = ?')
    .bind(id)
    .first<{ slug: string }>();
  if (!existing) {
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
  }
  const [edgeCompanies, taggedCompanies] = await Promise.all([
    db
      .prepare('SELECT company_id FROM issue_company_edges WHERE briefing_id = ?')
      .bind(id)
      .all<{ company_id: string }>(),
    db
      .prepare('SELECT company_id FROM briefing_companies WHERE briefing_id = ?')
      .bind(id)
      .all<{ company_id: string }>(),
  ]);
  const companyPaths = await collectCompanyDetailPaths(
    db,
    [
      ...(edgeCompanies.results ?? []).map((r) => r.company_id),
      ...(taggedCompanies.results ?? []).map((r) => r.company_id),
    ],
  );
  await db.prepare('DELETE FROM briefings WHERE id = ?').bind(id).run();
  await purgeCloudflareCache(
    getCorePublicPaths([`/briefings/${existing.slug}`, ...companyPaths]),
    locals.runtime?.env ?? {},
  );
  return new Response(JSON.stringify({ deleted: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
