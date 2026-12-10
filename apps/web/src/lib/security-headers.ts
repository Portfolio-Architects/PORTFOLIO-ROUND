export const GLOBAL_SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'],
  ['X-Frame-Options', 'SAMEORIGIN'],
];

/**
 * Attaches recommended global HTTP security headers to SSR/API responses
 * without overwriting headers explicitly set by individual route handlers.
 */
export function applySecurityHeaders(headers: Headers): void {
  for (const [name, value] of GLOBAL_SECURITY_HEADERS) {
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }
}
