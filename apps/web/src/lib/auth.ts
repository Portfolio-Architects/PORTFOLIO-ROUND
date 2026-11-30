/**
 * Constant-time Bearer token comparison for /api/ingest/* endpoints.
 */
export function verifyBearerToken(request: Request, expectedToken: string | undefined): boolean {
  const expected = expectedToken?.trim();
  if (!expected) return false;
  const authHeader = request.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7).trim();
  if (provided.length !== expected.length) return false;

  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}
