import type { APIRoute } from 'astro';
import { extractClientIp } from '../../../lib/auth.js';
import { readRequestJsonBounded } from '../../../lib/bounded-fetch.js';
import {
  getDbFromLocals,
  resolveSiteOrigin,
  setNoStoreHeaders,
  setPublicCacheHeaders,
} from '../../../lib/db.js';
import { isSameOriginMutation } from '../../../lib/editor-auth.js';
import { isBirthTierId } from '../../../lib/investor-life/birth.js';
import { InvestorLifeStatsSubmissionSchema } from '../../../lib/investor-life/stats-schema.js';
import {
  fetchInvestorLifeStatsSnapshot,
  submitAnonymousInvestorLifeRun,
} from '../../../lib/queries/investor-life.js';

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

  let snapshot;
  try {
    const db = getDbFromLocals(locals);
    snapshot = await fetchInvestorLifeStatsSnapshot(db, tierParam);
  } catch (error) {
    console.error('[investor-life/stats] Failed to load stats snapshot:', error);
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Stats storage temporarily unavailable' }), {
      status: 503,
      headers,
    });
  }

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

  const jsonRead = await readRequestJsonBounded(request, 16 * 1024);
  if (!jsonRead.ok) {
    return new Response(
      JSON.stringify({
        error: jsonRead.reason === 'too_large' ? 'Payload too large' : 'Invalid JSON payload',
      }),
      { status: jsonRead.reason === 'too_large' ? 413 : 400, headers },
    );
  }
  const body = jsonRead.data;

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

  const env = locals.runtime?.env;
  let result;
  try {
    const db = getDbFromLocals(locals);
    result = await submitAnonymousInvestorLifeRun(db, {
      submission: parsed.data,
      clientIp: extractClientIp(request),
      salt: env?.RANKING_HASH_SALT ?? null,
      fallbackOrigin: resolveSiteOrigin(env?.PUBLIC_SITE_URL, url),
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
