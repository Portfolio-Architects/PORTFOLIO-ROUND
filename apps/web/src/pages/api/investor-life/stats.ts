import type { APIRoute } from 'astro';
import { getDbFromLocals, setNoStoreHeaders, setPublicCacheHeaders } from '../../../lib/db.js';
import { isSameOriginMutation } from '../../../lib/editor-auth.js';
import { isBirthTierId } from '../../../lib/investor-life/birth.js';
import { InvestorLifeStatsSubmissionSchema } from '../../../lib/investor-life/stats-schema.js';
import {
  fetchInvestorLifeStatsSnapshot,
  submitAnonymousInvestorLifeRun,
} from '../../../lib/queries/investor-life.js';

function extractClientIp(request: Request): string | null {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  return xff || null;
}

export const GET: APIRoute = async ({ locals, url }) => {
  const tierParam = url.searchParams.get('tier');
  if (!isBirthTierId(tierParam)) {
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Invalid tier parameter' }), {
      status: 400,
      headers,
    });
  }

  const db = getDbFromLocals(locals);
  const snapshot = await fetchInvestorLifeStatsSnapshot(db, tierParam);

  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setPublicCacheHeaders(headers, {
    browserMaxAge: 0,
    edgeMaxAge: 120,
    staleWhileRevalidate: 300,
  });

  return new Response(JSON.stringify(snapshot), { status: 200, headers });
};

export const POST: APIRoute = async ({ request, locals, url }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!isSameOriginMutation(request, url, locals)) {
    return new Response(JSON.stringify({ error: 'Forbidden origin' }), {
      status: 403,
      headers,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
      status: 400,
      headers,
    });
  }

  const parsed = InvestorLifeStatsSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        error: 'Validation failed',
        issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
      }),
      { status: 400, headers },
    );
  }

  const db = getDbFromLocals(locals);
  const env = locals.runtime?.env;
  let result;
  try {
    result = await submitAnonymousInvestorLifeRun(db, {
      submission: parsed.data,
      clientIp: extractClientIp(request),
      salt: env?.RANKING_HASH_SALT ?? null,
      fallbackOrigin: env?.PUBLIC_SITE_URL ?? url.origin,
      isProduction: !import.meta.env?.DEV,
    });
  } catch (error) {
    console.error('[investor-life/stats] Failed to record anonymous run:', error);
    return new Response(JSON.stringify({ error: 'Stats storage temporarily unavailable' }), {
      status: 503,
      headers,
    });
  }

  if (!result.accepted) {
    const status = result.reason === 'ip_daily_limit' ? 429 : 409;
    return new Response(JSON.stringify(result), { status, headers });
  }

  return new Response(JSON.stringify(result), { status: 201, headers });
};
