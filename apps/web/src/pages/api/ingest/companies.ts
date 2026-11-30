import type { APIRoute } from 'astro';
import { verifyBearerToken } from '../../../lib/auth.js';
import { getDbFromLocals, setNoStoreHeaders } from '../../../lib/db.js';
import { ingestCompaniesIntoD1 } from '../../../lib/ingest-service.js';

export const POST: APIRoute = async ({ request, locals }) => {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  setNoStoreHeaders(headers);

  const expectedToken =
    locals.runtime?.env?.INGEST_API_TOKEN ??
    (typeof process !== 'undefined' && process.env ? process.env.INGEST_API_TOKEN : undefined);
  if (!verifyBearerToken(request, expectedToken)) {
    return new Response(JSON.stringify({ error: 'Unauthorized: invalid ingest Bearer token' }), {
      status: 401,
      headers,
    });
  }

  try {
    const db = getDbFromLocals(locals);
    const body = await request.json();
    const result = await ingestCompaniesIntoD1(db, body);
    return new Response(JSON.stringify(result), { status: 200, headers });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message || 'Invalid company ingest payload' }),
      { status: 400, headers },
    );
  }
};
