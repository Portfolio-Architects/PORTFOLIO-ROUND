import type { APIRoute } from 'astro';
import { verifyBearerToken } from '../../../lib/auth.js';
import { getDbFromLocals, setNoStoreHeaders } from '../../../lib/db.js';
import { isSameOriginMutation } from '../../../lib/editor-auth.js';
import { InvestorLifeTelemetryPayloadSchema } from '../../../lib/investor-life/telemetry-schema.js';
import {
  fetchInvestorLifeTelemetrySummary,
  submitInvestorLifeTelemetry,
} from '../../../lib/queries/investor-life-telemetry.js';

function extractClientIp(request: Request): string | null {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  return xff || null;
}

function readIngestToken(locals: App.Locals): string | undefined {
  const fromRuntime = locals.runtime?.env?.INGEST_API_TOKEN;
  if (fromRuntime) return fromRuntime;
  return typeof process !== 'undefined' && process.env ? process.env.INGEST_API_TOKEN : undefined;
}

export const GET: APIRoute = async ({ request, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!verifyBearerToken(request, readIngestToken(locals))) {
    return new Response(JSON.stringify({ error: 'Unauthorized: invalid ingest Bearer token' }), {
      status: 401,
      headers,
    });
  }

  const db = getDbFromLocals(locals);
  try {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
      status: 400,
      headers,
    });
  }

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

  const db = getDbFromLocals(locals);
  const env = locals.runtime?.env;
  let result;
  try {
    result = await submitInvestorLifeTelemetry(db, {
      payload: parsed.data,
      clientIp: extractClientIp(request),
      salt: env?.RANKING_HASH_SALT ?? null,
      fallbackOrigin: env?.PUBLIC_SITE_URL ?? url.origin,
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
