export const Q1_WAVE1_PUBLIC_ROUTES = [
  '/tools/us-etf-real-cost',
  '/tools/productive-isa',
  '/tools/dependent-1m-check',
  '/tools/scenarios',
] as const;

export const REPRESENTATIVE_SCENARIO_ROUTE = '/tools/scenarios/us-stock-tax-gain-5m' as const;
export const CYCLE8_SCENARIO_ROUTE = '/tools/scenarios/us-stock-tax-may-filing-20m' as const;
export const EXPECTED_PUBLISHED_SCENARIO_COUNT = 20 as const;

export const CORE_PUBLIC_ROUTES = [
  '/',
  '/tools',
  '/tools/us-stock-tax',
  '/tools/tax-saving-accounts',
  '/tools/dividend-tax',
  ...Q1_WAVE1_PUBLIC_ROUTES,
  REPRESENTATIVE_SCENARIO_ROUTE,
  CYCLE8_SCENARIO_ROUTE,
  '/investor-life',
  '/research',
  '/about',
  '/privacy',
] as const;

export const STATIC_LASTMOD_ROUTES = [
  '/',
  '/investor-life',
  '/tools',
  '/tools/us-stock-tax',
  '/tools/tax-saving-accounts',
  '/tools/dividend-tax',
  ...Q1_WAVE1_PUBLIC_ROUTES,
  '/research',
] as const;

export function normalizeProdBaseUrl(raw?: string): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  const candidate = trimmed || 'https://roundfolio.net';
  const parsed = new URL(candidate);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported prod URL protocol: ${parsed.protocol}`);
  }
  if (!parsed.origin || parsed.origin === 'null' || parsed.username || parsed.password) {
    throw new Error('Invalid prod URL origin or embedded credentials');
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

export function normalizePathForCompare(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? '';
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    // Keep raw pathname when percent-encoding is malformed
  }
  return decoded.replace(/\/+$/, '') || '/';
}

export function encodeNormalizedPath(normalizedPath: string): string {
  const withLeadingSlash = normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`;
  return withLeadingSlash
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function validatePermanentRedirectLocation(
  rawLocation: string | null,
  requestUrl: string,
  prodUrl: string,
  normalizedSourcePath: string,
): string | null {
  const trimmed = typeof rawLocation === 'string' ? rawLocation.trim() : '';
  if (!trimmed || /\p{Cc}/u.test(trimmed)) return null;
  let targetUrl: URL;
  let prodOrigin: string;
  try {
    targetUrl = new URL(trimmed, requestUrl);
    prodOrigin = new URL(prodUrl).origin;
  } catch {
    return null;
  }
  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') return null;
  if (targetUrl.origin !== prodOrigin) return null;
  if (normalizePathForCompare(targetUrl.pathname) === normalizePathForCompare(normalizedSourcePath)) {
    return null;
  }
  return `${targetUrl.pathname}${targetUrl.search}`;
}

export function decodeCloudflareEmailHex(hex: string): string | null {
  const clean = hex.trim();
  if (clean.length < 6 || clean.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(clean)) return null;
  const key = Number.parseInt(clean.slice(0, 2), 16);
  if (!Number.isFinite(key)) return null;
  let out = '';
  for (let i = 2; i < clean.length; i += 2) {
    const byte = Number.parseInt(clean.slice(i, i + 2), 16);
    out += String.fromCharCode(byte ^ key);
  }
  return out;
}

export function hasAboutContactEmailInHtml(aboutHtml: string): boolean {
  if (!aboutHtml) return false;
  if (/href=["']mailto:[^"'\s]+@[^"'\s]+\.[^"'\s]+["']/i.test(aboutHtml)) return true;
  for (const m of aboutHtml.matchAll(/data-cfemail=["']([0-9a-f]{6,})["']/gi)) {
    const decoded = decodeCloudflareEmailHex(m[1] ?? '');
    if (decoded && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(decoded.trim())) return true;
  }
  for (const m of aboutHtml.matchAll(/href=["']\/cdn-cgi\/l\/email-protection#([0-9a-f]{6,})["']/gi)) {
    const decoded = decodeCloudflareEmailHex(m[1] ?? '');
    if (decoded && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(decoded.trim())) return true;
  }
  return false;
}

export function hasAboutCoreToolsCoverage(aboutHtml: string): boolean {
  if (!aboutHtml) return false;
  const hasProseMarker = aboutHtml.includes('class="editorial-prose"');
  const scope = hasProseMarker
    ? extractDivInnerHtmlByMarker(aboutHtml, 'class="editorial-prose"')
    : aboutHtml;
  const coversCalculator =
    /\/tools\/(?:us-stock-tax|tax-saving-accounts|dividend-tax|us-etf-real-cost|productive-isa|dependent-1m-check|scenarios)\b/i.test(
      scope,
    ) || scope.includes('계산기');
  const coversInvestorLife =
    /\/investor-life\b/i.test(scope) || scope.includes('투자 인생');
  return coversCalculator && coversInvestorLife;
}

function extractSitemapSlugsByPrefix(sitemapXml: string, prefix: 'briefings' | 'tools/scenarios'): string[] {
  const seen = new Set<string>();
  const slugs: string[] = [];
  const re = new RegExp(`<loc>[^<]*\\/${prefix}\\/([^<]+)<\\/loc>`, 'gi');
  for (const m of sitemapXml.matchAll(re)) {
    const rawSlug = (m[1] ?? '').replace(/&amp;/g, '&').trim();
    if (!rawSlug) continue;
    let decoded = rawSlug;
    try { decoded = decodeURIComponent(rawSlug); } catch { /* Keep raw slug if malformed */ }
    if (!seen.has(decoded)) {
      seen.add(decoded);
      slugs.push(decoded);
    }
  }
  return slugs;
}

export function extractPublishedSlugsFromSitemap(sitemapXml: string): string[] {
  return extractSitemapSlugsByPrefix(sitemapXml, 'briefings');
}

export function extractScenarioSlugsFromSitemap(sitemapXml: string): string[] {
  return extractSitemapSlugsByPrefix(sitemapXml, 'tools/scenarios');
}

export function countScenarioCardsInHtml(html: string): number {
  if (!html) return 0;
  const seen = new Set<string>();
  for (const m of html.matchAll(/\bdata-scenario-card=["']([^"']+)["']/gi)) {
    const slug = (m[1] ?? '').trim();
    if (slug) seen.add(slug);
  }
  return seen.size;
}

export function hasStaticLastmodInSitemap(sitemapXml: string): boolean {
  for (const staticPath of STATIC_LASTMOD_ROUTES) {
    const escapedPath = staticPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<loc>https?:\\/\\/[^<\\/]+${escapedPath}<\\/loc>\\s*<lastmod>[^<]+<\\/lastmod>`);
    if (!re.test(sitemapXml)) return false;
  }
  return true;
}

export function hasValidCanonicalLink(html: string, expectedPath?: string): boolean {
  if (!html) return false;
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  const expectedNorm = expectedPath ? normalizePathForCompare(expectedPath) : null;
  for (const tag of linkTags) {
    if (!/\brel\s*=\s*["']canonical["']/i.test(tag)) continue;
    const hrefMatch = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (!hrefMatch?.[1]) continue;
    try {
      const parsed = new URL(hrefMatch[1].trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      if (expectedNorm && normalizePathForCompare(parsed.pathname) !== expectedNorm) continue;
      return true;
    } catch {
      continue;
    }
  }
  return false;
}

function parseJsonLdScriptBlocks(html: string): unknown[] {
  if (!html) return [];
  const blocks: unknown[] = [];
  const matches = html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const match of matches) {
    const raw = (match[1] ?? '').trim();
    if (!raw) continue;
    try {
      blocks.push(JSON.parse(raw));
    } catch {
      // Keep scanning other JSON-LD script blocks
    }
  }
  return blocks;
}

export function hasValidJsonLdScript(html: string): boolean {
  for (const parsed of parseJsonLdScriptBlocks(html)) {
    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed) ? parsed.length > 0 : Object.keys(parsed).length > 0) {
        return true;
      }
    }
  }
  return false;
}

export function extractArticleJsonLdMeta(html: string): {
  hasArticleJsonLd: boolean;
  hasArticleImage: boolean;
  publishedAt: string | null;
} {
  for (const parsed of parseJsonLdScriptBlocks(html)) {
    if (!parsed || typeof parsed !== 'object') continue;
    const obj = parsed as Record<string, unknown>;
    const candidates: Array<Record<string, unknown>> = [obj];
    if (Array.isArray(obj['@graph'])) {
      for (const node of obj['@graph']) {
        if (node && typeof node === 'object') {
          candidates.push(node as Record<string, unknown>);
        }
      }
    }
    const article = candidates.find((c) => c['@type'] === 'Article');
    if (article) {
      const img = article.image;
      const hasArticleImage =
        (typeof img === 'string' && img.trim().length > 0) ||
        Boolean(
          img &&
            typeof img === 'object' &&
            typeof (img as { url?: unknown }).url === 'string' &&
            String((img as { url?: unknown }).url).trim().length > 0,
        );
      const publishedAt =
        typeof article.datePublished === 'string' && article.datePublished.trim()
          ? article.datePublished.trim()
          : null;
      return { hasArticleJsonLd: true, hasArticleImage, publishedAt };
    }
  }
  return { hasArticleJsonLd: false, hasArticleImage: false, publishedAt: null };
}

/**
 * Extracts inner HTML of a `<div>` identified by an attribute substring, tracking nested
 * `<div>...</div>` depth so nested chart/table wrappers never truncate prose early.
 */
export function extractDivInnerHtmlByMarker(html: string, attrMarker: string): string {
  const markerIdx = html.indexOf(attrMarker);
  if (markerIdx < 0) return '';
  const openStart = html.lastIndexOf('<div', markerIdx);
  if (openStart < 0) return '';
  const openEnd = html.indexOf('>', markerIdx);
  if (openEnd < 0) return '';

  const tagRe = /<(\/?)div\b[^>]*>/gi;
  tagRe.lastIndex = openEnd + 1;
  let depth = 1;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html)) !== null) {
    if (match[1] === '/') {
      depth -= 1;
      if (depth === 0) return html.slice(openEnd + 1, match.index);
    } else {
      depth += 1;
    }
  }
  return html.slice(openEnd + 1);
}
