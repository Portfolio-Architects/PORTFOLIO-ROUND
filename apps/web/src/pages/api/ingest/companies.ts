import type { APIRoute } from 'astro';
import { ZodError } from 'zod';
import { readIngestToken, verifyBearerToken } from '../../../lib/auth.js';
import { readRequestJsonBounded } from '../../../lib/bounded-fetch.js';
import { getDbFromLocals, setNoStoreHeaders } from '../../../lib/db.js';
import { ingestCompaniesIntoD1 } from '../../../lib/ingest-service.js';

export const POST: APIRoute = async ({ request, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  if (!verifyBearerToken(request, readIngestToken(locals))) {
    return new Response(JSON.stringify({ error: 'Unauthorized: invalid ingest Bearer token' }), {
      status: 401,
      headers,
    });
  }

  const jsonRead = await readRequestJsonBounded(request, 4 * 1024 * 1024);
  if (!jsonRead.ok) {
    return new Response(
      JSON.stringify({
        error: jsonRead.reason === 'too_large' ? 'Payload too large' : 'Invalid JSON payload',
      }),
      { status: jsonRead.reason === 'too_large' ? 413 : 400, headers },
    );
  }
  const body = jsonRead.data;

  try {
    const db = getDbFromLocals(locals);
    const result = await ingestCompaniesIntoD1(db, body);
    return new Response(JSON.stringify(result), { status: 200, headers });
  } catch (err) {
    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      const issuePath = firstIssue?.path.length ? `${firstIssue.path.join('.')}: ` : '';
      return new Response(
        JSON.stringify({
          error: `Invalid company ingest payload (${issuePath}${firstIssue?.message || 'validation failed'})`,
        }),
        { status: 400, headers },
      );
    }
    console.error('[api/ingest/companies] storage failure:', err);
    return new Response(
      JSON.stringify({ error: 'Company ingest storage temporarily unavailable' }),
      { status: 503, headers },
    );
  }
};
