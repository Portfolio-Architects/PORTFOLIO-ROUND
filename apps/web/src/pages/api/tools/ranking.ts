import type { APIRoute } from 'astro';
import { getDbFromLocals, setNoStoreHeaders, setPublicCacheHeaders } from '../../../lib/db.js';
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

function extractClientIp(request: Request): string | null {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  return xff || null;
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

  const bandParam = url.searchParams.get('band') ?? ALLOWED_BANDS_BY_TOOL[toolParam][0]!;
  const db = getDbFromLocals(locals);
  const snapshot = await fetchToolRankingSnapshot(db, toolParam, bandParam);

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

  const db = getDbFromLocals(locals);
  const env = locals.runtime?.env;
  const result = await submitAnonymousToolRanking(db, {
    submission: parsed.data,
    clientIp: extractClientIp(request),
    salt: env?.RANKING_HASH_SALT ?? null,
    fallbackOrigin: env?.PUBLIC_SITE_URL ?? url.origin,
    isProduction: !import.meta.env?.DEV,
  });

  if (!result.accepted) {
    const status = result.reason === 'ip_daily_limit' ? 429 : 409;
    return new Response(JSON.stringify(result), { status, headers });
  }

  return new Response(JSON.stringify(result), { status: 201, headers });
};
