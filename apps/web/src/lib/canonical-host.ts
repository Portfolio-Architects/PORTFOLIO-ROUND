const LEGACY_PAGES_HOSTS = new Set(['portfolio-trade.pages.dev']);
const CONTROL_CHAR_RE = /\p{Cc}/u;

function parseConfiguredOriginUrl(publicSiteUrl?: string | null): URL | null {
  const trimmed = publicSiteUrl?.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      parsed.username ||
      parsed.password ||
      !parsed.origin ||
      parsed.origin === 'null'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
}

function isLocalOrPagesHost(hostname: string): boolean {
  const lower = normalizeHostname(hostname);
  return (
    !lower ||
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.startsWith('127.') ||
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('::ffff:127.') ||
    lower.startsWith('::ffff:7f') ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.pages.dev')
  );
}

/**
 * Resolves a permanent 301 redirect URL when a non-API GET/HEAD request hits
 * either the legacy `portfolio-trade.pages.dev` host, the `www.` alias of
 * the configured canonical custom domain, or a non-root path with trailing slash(es).
 */
export function resolveCanonicalRedirectUrl(
  requestUrl: URL,
  method: string,
  publicSiteUrl?: string | null,
): string | null {
  if (!requestUrl || typeof requestUrl.hostname !== 'string' || typeof method !== 'string') {
    return null;
  }
  const upperMethod = method.toUpperCase();
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
    return null;
  }
  if (requestUrl.pathname.startsWith('/api/')) {
    return null;
  }

  const canonical = parseConfiguredOriginUrl(publicSiteUrl);
  if (!canonical || canonical.protocol !== 'https:' || isLocalOrPagesHost(canonical.hostname)) {
    return null;
  }

  const reqHost = normalizeHostname(requestUrl.hostname);
  const canonicalHost = normalizeHostname(canonical.hostname);
  const normalizedPathname =
    requestUrl.pathname.length > 1 && requestUrl.pathname.endsWith('/')
      ? requestUrl.pathname.replace(/\/+$/, '') || '/'
      : requestUrl.pathname;
  const hasTrailingSlashRedirect = normalizedPathname !== requestUrl.pathname;

  if (reqHost === canonicalHost) {
    if (!hasTrailingSlashRedirect) {
      return null;
    }
    return `${canonical.origin}${normalizedPathname}${requestUrl.search}`;
  }

  const isWwwAlias = reqHost === `www.${canonicalHost}`;
  const isLegacyPagesHost = LEGACY_PAGES_HOSTS.has(reqHost);
  if (!isWwwAlias && !isLegacyPagesHost) {
    return null;
  }

  return `${canonical.origin}${normalizedPathname}${requestUrl.search}`;
}

/**
 * Returns true when the response should carry `X-Robots-Tag: noindex, nofollow`
 * (e.g. Cloudflare Pages preview subdomains or non-redirected `*.pages.dev` hits).
 */
export function shouldNoindexPagesHost(requestUrl: URL, publicSiteUrl?: string | null): boolean {
  if (!requestUrl || typeof requestUrl.hostname !== 'string') {
    return false;
  }
  const reqHost = normalizeHostname(requestUrl.hostname);
  if (!reqHost.endsWith('.pages.dev')) {
    return false;
  }
  const canonical = parseConfiguredOriginUrl(publicSiteUrl);
  return canonical !== null && !isLocalOrPagesHost(canonical.hostname);
}
