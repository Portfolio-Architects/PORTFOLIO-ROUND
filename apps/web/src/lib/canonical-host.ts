const LEGACY_PAGES_HOSTS = new Set(['portfolio-trade.pages.dev']);

function isLocalOrPagesHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower.endsWith('.pages.dev')
  );
}

/**
 * Resolves a permanent 301 redirect URL when a non-API GET/HEAD request hits
 * either the legacy `portfolio-trade.pages.dev` host or the `www.` alias of
 * the configured canonical custom domain.
 */
export function resolveCanonicalRedirectUrl(
  requestUrl: URL,
  method: string,
  publicSiteUrl?: string | null,
): string | null {
  const upperMethod = method.toUpperCase();
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
    return null;
  }
  if (requestUrl.pathname.startsWith('/api/')) {
    return null;
  }

  const trimmed = publicSiteUrl?.trim();
  if (!trimmed) {
    return null;
  }

  let canonical: URL;
  try {
    canonical = new URL(trimmed);
  } catch {
    return null;
  }

  if (canonical.protocol !== 'https:' || isLocalOrPagesHost(canonical.hostname)) {
    return null;
  }

  const reqHost = requestUrl.hostname.toLowerCase();
  const canonicalHost = canonical.hostname.toLowerCase();
  if (reqHost === canonicalHost) {
    return null;
  }

  const isWwwAlias = reqHost === `www.${canonicalHost}`;
  const isLegacyPagesHost = LEGACY_PAGES_HOSTS.has(reqHost);
  if (!isWwwAlias && !isLegacyPagesHost) {
    return null;
  }

  return `${canonical.origin}${requestUrl.pathname}${requestUrl.search}`;
}

/**
 * Returns true when the response should carry `X-Robots-Tag: noindex, nofollow`
 * (e.g. Cloudflare Pages preview subdomains or non-redirected `*.pages.dev` hits).
 */
export function shouldNoindexPagesHost(requestUrl: URL, publicSiteUrl?: string | null): boolean {
  const reqHost = requestUrl.hostname.toLowerCase();
  if (!reqHost.endsWith('.pages.dev')) {
    return false;
  }
  const trimmed = publicSiteUrl?.trim();
  if (!trimmed) {
    return false;
  }
  try {
    const canonical = new URL(trimmed);
    return !isLocalOrPagesHost(canonical.hostname);
  } catch {
    return false;
  }
}
