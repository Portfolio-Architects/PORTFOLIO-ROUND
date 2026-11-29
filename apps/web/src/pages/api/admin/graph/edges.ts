import type { APIRoute } from 'astro';
import { z } from 'zod';
import { ImpactDirectionSchema, SectorCodeSchema } from '@second-order/shared';
import { getDbFromLocals } from '../../../../lib/db.js';
import {
  createManualGraphEdge,
  updateGraphEdgeWithOverride,
} from '../../../../lib/admin-service.js';
import {
  collectCompanyDetailPaths,
  getCorePublicPaths,
  purgeCloudflareCache,
} from '../../../../lib/cache-purge.js';

const CreateManualEdgeSchema = z.object({
  issueId: z.string().trim().optional(),
  newIssueTitle: z.string().trim().min(2).max(140).optional(),
  newIssueSummary: z.string().trim().max(600).optional(),
  newIssueSector: SectorCodeSchema.optional(),
  companyId: z.string().trim().min(1),
  impactDirection: ImpactDirectionSchema,
  rationale: z.string().trim().min(2).max(500),
});

const PatchGraphSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('issue'),
    id: z.string().trim().min(1),
    title: z.string().trim().min(2).max(140).optional(),
    summary: z.string().trim().max(600).optional(),
    hiddenByAdmin: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('edge').optional().default('edge'),
    id: z.string().trim().min(1),
    impactDirection: ImpactDirectionSchema.optional(),
    rationale: z.string().trim().min(2).max(500).optional(),
    hiddenByAdmin: z.boolean().optional(),
  }),
]);

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const db = getDbFromLocals(locals);
    const body = CreateManualEdgeSchema.parse(await request.json());
    const created = await createManualGraphEdge(db, body);
    const companyPaths = await collectCompanyDetailPaths(db, [created.companyId]);
    const purge = await purgeCloudflareCache(
      getCorePublicPaths(companyPaths),
      locals.runtime?.env ?? {},
    );
    return new Response(JSON.stringify({ ...created, cachePurge: purge }), {
      status: 201,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};

export const PATCH: APIRoute = async ({ request, locals }) => {
  try {
    const db = getDbFromLocals(locals);
    const raw = (await request.json()) as Record<string, unknown>;
    const body = PatchGraphSchema.parse({ ...raw, type: raw?.type === 'issue' ? 'issue' : 'edge' });
    const extraPaths: string[] = [];

    if (body.type === 'issue') {
      const existingIssue = await db
        .prepare('SELECT id FROM issue_nodes WHERE id = ?')
        .bind(body.id)
        .first<{ id: string }>();
      if (!existingIssue) {
        return new Response(JSON.stringify({ error: 'Issue node not found' }), { status: 404 });
      }
      const nowIso = new Date().toISOString();
      await db
        .prepare(`
          UPDATE issue_nodes
          SET title = COALESCE(?, title),
              summary = COALESCE(?, summary),
              hidden_by_admin = COALESCE(?, hidden_by_admin),
              updated_at = ?
          WHERE id = ?
        `)
        .bind(
          body.title ?? null,
          body.summary ?? null,
          body.hiddenByAdmin !== undefined ? (body.hiddenByAdmin ? 1 : 0) : null,
          nowIso,
          body.id,
        )
        .run();

      const linked = await db
        .prepare(
          'SELECT e.company_id, b.slug FROM issue_company_edges e LEFT JOIN briefings b ON b.id = e.briefing_id WHERE e.issue_id = ?',
        )
        .bind(body.id)
        .all<{ company_id: string; slug: string | null }>();
      const compPaths = await collectCompanyDetailPaths(
        db,
        (linked.results ?? []).map((r) => r.company_id),
      );
      extraPaths.push(
        ...compPaths,
        ...(linked.results ?? []).filter((r) => r.slug).map((r) => `/briefings/${r.slug}`),
      );
    } else {
      const edgeMeta = await db
        .prepare(
          'SELECT e.company_id, b.slug FROM issue_company_edges e LEFT JOIN briefings b ON b.id = e.briefing_id WHERE e.id = ?',
        )
        .bind(body.id)
        .first<{ company_id: string; slug: string | null }>();
      const ok = await updateGraphEdgeWithOverride(db, body.id, {
        impactDirection: body.impactDirection,
        rationale: body.rationale,
        hiddenByAdmin: body.hiddenByAdmin,
      });
      if (!ok) {
        return new Response(JSON.stringify({ error: 'Edge not found' }), { status: 404 });
      }
      if (edgeMeta) {
        const compPaths = await collectCompanyDetailPaths(db, [edgeMeta.company_id]);
        extraPaths.push(...compPaths);
        if (edgeMeta.slug) extraPaths.push(`/briefings/${edgeMeta.slug}`);
      }
    }

    const purge = await purgeCloudflareCache(
      getCorePublicPaths(extraPaths),
      locals.runtime?.env ?? {},
    );
    return new Response(JSON.stringify({ updated: true, cachePurge: purge }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  const url = new URL(request.url);
  const edgeId = url.searchParams.get('id');
  if (!edgeId) {
    return new Response(JSON.stringify({ error: 'Missing id query parameter' }), { status: 400 });
  }
  const db = getDbFromLocals(locals);
  const edgeMeta = await db
    .prepare(
      'SELECT e.company_id, b.slug FROM issue_company_edges e LEFT JOIN briefings b ON b.id = e.briefing_id WHERE e.id = ?',
    )
    .bind(edgeId)
    .first<{ company_id: string; slug: string | null }>();
  if (!edgeMeta) {
    return new Response(JSON.stringify({ error: 'Edge not found' }), { status: 404 });
  }
  await db.prepare('DELETE FROM issue_company_edges WHERE id = ?').bind(edgeId).run();
  const compPaths = await collectCompanyDetailPaths(db, [edgeMeta.company_id]);
  const extraPaths = edgeMeta.slug ? [...compPaths, `/briefings/${edgeMeta.slug}`] : compPaths;
  await purgeCloudflareCache(getCorePublicPaths(extraPaths), locals.runtime?.env ?? {});
  return new Response(JSON.stringify({ deleted: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
