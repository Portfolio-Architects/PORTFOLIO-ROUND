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
import {
  fetchToolRankingSnapshot,
  submitAnonymousToolRanking,
} from '../../../lib/queries/tools.js';
import {
  ALLOWED_BANDS_BY_TOOL,
  TOOL_IDS,
  type ToolId,
} from '../../../lib/tools/ranking-stats.js';
import { ToolRankingSubmissionSchema } from '../../../lib/tools/ranking-schema.js';

function isToolId(value: string | null): value is ToolId {
  return value !== null && (TOOL_IDS as readonly string[]).includes(value);
}

export const GET: APIRoute = async ({ locals, url }) => {
  const toolParam = url.searchParams.get('tool');
  if (!isToolId(toolParam)) {
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Invalid tool parameter' }), {
      status: 400,
      headers,
    });
  }

  const rawBandParam = url.searchParams.get('band');
  const allowedBands = ALLOWED_BANDS_BY_TOOL[toolParam];
  if (rawBandParam !== null && !allowedBands.includes(rawBandParam)) {
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Invalid band parameter' }), {
      status: 400,
      headers,
    });
  }
  const bandParam = rawBandParam ?? allowedBands[0]!;
  let snapshot;
  try {
    const db = getDbFromLocals(locals);
    snapshot = await fetchToolRankingSnapshot(db, toolParam, bandParam);
  } catch (error) {
    console.error('[tools/ranking] Failed to load ranking snapshot:', error);
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
    setNoStoreHeaders(headers);
    return new Response(JSON.stringify({ error: 'Ranking storage temporarily unavailable' }), {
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

  const parsed = ToolRankingSubmissionSchema.safeParse(body);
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
    result = await submitAnonymousToolRanking(db, {
      submission: parsed.data,
      clientIp: extractClientIp(request),
      salt: env?.RANKING_HASH_SALT ?? null,
      fallbackOrigin: resolveSiteOrigin(env?.PUBLIC_SITE_URL, url),
      isProduction: !import.meta.env?.DEV,
    });
  } catch (error) {
    console.error('[tools/ranking] Failed to record anonymous ranking:', error);
    return new Response(
      JSON.stringify({ error: 'Ranking storage temporarily unavailable' }),
      { status: 503, headers },
    );
  }

  if (!result.accepted) {
    const status = result.reason === 'ip_daily_limit' ? 429 : 409;
    return new Response(JSON.stringify(result), { status, headers });
  }

  return new Response(JSON.stringify(result), { status: 201, headers });
};
