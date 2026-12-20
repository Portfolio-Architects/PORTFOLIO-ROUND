import { shouldNoindexPagesHost } from './canonical-host.js';
import { setNoStoreHeaders } from './db.js';

export const GLOBAL_SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'],
  ['X-Frame-Options', 'SAMEORIGIN'],
];

export const HSTS_SECURITY_HEADER: readonly [string, string] = [
  'Strict-Transport-Security',
  'max-age=31536000; includeSubDomains',
];

export interface ApplySecurityHeadersOptions {
  isHttps?: boolean;
}

/**
 * Attaches recommended global HTTP security headers to SSR/API responses
 * without overwriting headers explicitly set by individual route handlers.
 * Includes Strict-Transport-Security on HTTPS responses so production enforces HSTS.
 */
export function applySecurityHeaders(
  headers: Headers,
  options?: ApplySecurityHeadersOptions,
): void {
  if (!headers) return;
  for (const [name, value] of GLOBAL_SECURITY_HEADERS) {
    if (!headers.get(name)?.trim()) {
      headers.set(name, value);
    }
  }
  if (options?.isHttps && !headers.get(HSTS_SECURITY_HEADER[0])?.trim()) {
    headers.set(HSTS_SECURITY_HEADER[0], HSTS_SECURITY_HEADER[1]);
  }
}

/**
 * Finalizes response headers in Astro middleware:
 * - Applies global security headers + HSTS on HTTPS
 * - Forces no-store on >=400 error/404 responses lacking an explicit Cache-Control header
 * - Adds X-Robots-Tag: noindex, nofollow on *.pages.dev hosts when a custom domain is configured
 */
export function finalizeMiddlewareResponseHeaders(
  headers: Headers,
  params: {
    status: number;
    requestUrl: URL;
    publicSiteUrl?: string | null;
  },
): void {
  if (!headers || !params?.requestUrl) return;
  applySecurityHeaders(headers, { isHttps: params.requestUrl.protocol === 'https:' });

  if (Number.isFinite(params.status) && params.status >= 400 && !headers.get('Cache-Control')?.trim()) {
    setNoStoreHeaders(headers);
  }

  if (shouldNoindexPagesHost(params.requestUrl, params.publicSiteUrl)) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
}
