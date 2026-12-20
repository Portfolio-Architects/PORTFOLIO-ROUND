import type { APIRoute } from 'astro';
import { extractClientIp, readIngestToken, verifyBearerToken } from '../../../lib/auth.js';
import { readRequestJsonBounded } from '../../../lib/bounded-fetch.js';
import { getDbFromLocals, resolveSiteOrigin, setNoStoreHeaders } from '../../../lib/db.js';
import { isSameOriginMutation } from '../../../lib/editor-auth.js';
import { InvestorLifeTelemetryPayloadSchema } from '../../../lib/investor-life/telemetry-schema.js';
import {
  fetchInvestorLifeTelemetrySummary,
  submitInvestorLifeTelemetry,
} from '../../../lib/queries/investor-life-telemetry.js';

export const GET: APIRoute = async ({ request, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!verifyBearerToken(request, readIngestToken(locals))) {
    return new Response(JSON.stringify({ error: 'Unauthorized: invalid ingest Bearer token' }), {
      status: 401,
      headers,
    });
  }

  try {
    const db = getDbFromLocals(locals);
    const summary = await fetchInvestorLifeTelemetrySummary(db);
    return new Response(JSON.stringify(summary), { status: 200, headers });
  } catch (error) {
    console.error('[investor-life/telemetry] Failed to load telemetry summary:', error);
    return new Response(JSON.stringify({ error: 'Telemetry storage temporarily unavailable' }), {
      status: 503,
      headers,
    });
  }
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

  const jsonRead = await readRequestJsonBounded(request, 64 * 1024);
  if (!jsonRead.ok) {
    return new Response(
      JSON.stringify({
        error: jsonRead.reason === 'too_large' ? 'Payload too large' : 'Invalid JSON payload',
      }),
      { status: jsonRead.reason === 'too_large' ? 413 : 400, headers },
    );
  }
  const body = jsonRead.data;

  const parsed = InvestorLifeTelemetryPayloadSchema.safeParse(body);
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
    result = await submitInvestorLifeTelemetry(db, {
      payload: parsed.data,
      clientIp: extractClientIp(request),
      salt: env?.RANKING_HASH_SALT ?? null,
      fallbackOrigin: resolveSiteOrigin(env?.PUBLIC_SITE_URL, url),
      isProduction: !import.meta.env?.DEV,
    });
  } catch (error) {
    console.error('[investor-life/telemetry] Failed to record anonymous telemetry:', error);
    return new Response(JSON.stringify({ error: 'Telemetry storage temporarily unavailable' }), {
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
