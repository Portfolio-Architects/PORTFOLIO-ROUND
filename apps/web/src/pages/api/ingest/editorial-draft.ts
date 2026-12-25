import type { APIRoute } from 'astro';
import { IngestEditorialDraftRequestSchema } from '@second-order/shared';
import { readIngestToken, verifyBearerToken } from '../../../lib/auth.js';
import { readRequestJsonBounded } from '../../../lib/bounded-fetch.js';
import { getDbFromLocals, setNoStoreHeaders } from '../../../lib/db.js';
import { ingestEditorialDraftIntoD1 } from '../../../lib/editorial-draft-ingest.js';

export const POST: APIRoute = async ({ request, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);
  const reply = (body: Record<string, unknown>, status: number) =>
    new Response(JSON.stringify(body), { status, headers });

  if (!verifyBearerToken(request, readIngestToken(locals))) {
    return reply({ error: 'Unauthorized: invalid ingest Bearer token' }, 401);
  }

  const jsonRead = await readRequestJsonBounded(request, 512 * 1024);
  if (!jsonRead.ok) {
    return reply(
      { error: jsonRead.reason === 'too_large' ? 'Payload too large' : 'Invalid JSON payload' },
      jsonRead.reason === 'too_large' ? 413 : 400,
    );
  }

  const parsed = IngestEditorialDraftRequestSchema.safeParse(jsonRead.data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const pathPrefix = issue?.path.length ? `${issue.path.join('.')}: ` : '';
    return reply(
      { error: `Invalid editorial draft payload (${pathPrefix}${issue?.message || 'validation failed'})` },
      400,
    );
  }

  try {
    const result = await ingestEditorialDraftIntoD1(getDbFromLocals(locals), parsed.data);
    if (result.action === 'rejected_engine_b_lock') {
      return reply(
        { error: 'Engine B track (industry/perspective) cannot be auto-published', ...result },
        403,
      );
    }
    if (result.action === 'rejected_gate_failed') {
      return reply(
        { error: 'Engine A auto-publish gate validation failed', ...result },
        422,
      );
    }
    if (result.action === 'skipped_published') {
      return reply({ error: 'Published or archived briefing cannot be overwritten', ...result }, 409);
    }
    return reply({ ...result }, 200);
  } catch (err) {
    console.error('[api/ingest/editorial-draft] storage failure:', err);
    return reply({ error: 'Editorial draft storage temporarily unavailable' }, 503);
  }
};
