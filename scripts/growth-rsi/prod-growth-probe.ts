import type {
  CoreRouteProbe,
  DraftBriefingSummary,
  EditorialTrack,
  ProdGrowthProbeResult,
  PublishedBriefingAudit,
} from './types.js';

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

const STATIC_LASTMOD_ROUTES = [
  '/',
  '/investor-life',
  '/tools',
  '/tools/us-stock-tax',
  '/tools/tax-saving-accounts',
  '/tools/dividend-tax',
  ...Q1_WAVE1_PUBLIC_ROUTES,
  '/research',
] as const;

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_BRIEFING_AUDITS = 50;
const BRIEFING_AUDIT_CONCURRENCY = 3;

export interface CollectProdGrowthProbeOptions {
  prodUrl?: string;
  offline?: boolean;
  ingestToken?: string;
  fetchImpl?: typeof fetch;
}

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

async function readResponseTextBounded(
  res: Response,
  maxBytes = MAX_RESPONSE_BYTES,
): Promise<string> {
  if (!res.body || typeof res.body.getReader !== 'function') {
    const txt = await res.text();
    return txt.length <= maxBytes ? txt : txt.slice(0, maxBytes);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let received = 0;
  let out = '';
  try {
    while (received < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - received;
      if (value.byteLength <= remaining) {
        out += decoder.decode(value, { stream: true });
        received += value.byteLength;
      } else {
        out += decoder.decode(value.subarray(0, remaining), { stream: true });
        await reader.cancel().catch(() => {});
        break;
      }
    }
    out += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return out;
}

async function safeFetch(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit = {},
): Promise<Response | null> {
  try {
    return await fetchImpl(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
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

export function hasValidJsonLdScript(html: string): boolean {
  if (!html) return false;
  const matches = html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const match of matches) {
    const raw = (match[1] ?? '').trim();
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed) ? parsed.length > 0 : Object.keys(parsed).length > 0) {
          return true;
        }
      }
    } catch {
      // Keep scanning other JSON-LD script blocks
    }
  }
  return false;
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
      if (depth === 0) {
        return html.slice(openEnd + 1, match.index);
      }
    } else {
      depth += 1;
    }
  }
  return html.slice(openEnd + 1);
}

function decodeBasicHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function extractVisibleProseFromArticleHtml(html: string): string {
  const proseInner = extractDivInnerHtmlByMarker(html, 'data-testid="briefing-prose-body"');
  if (!proseInner) return '';

  // Remove interactive chart figures (same convention as countReadableChars stripping ```chart fences)
  const withoutCharts = proseInner.replace(
    /<figure\b[^>]*data-editorial-chart[^>]*>[\s\S]*?<\/figure>/gi,
    ' ',
  );
  const withoutBlocks = withoutCharts
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, ' ');
  const plain = decodeBasicHtmlEntities(withoutBlocks.replace(/<[^>]+>/g, ' '));
  return plain.replace(/\s+/g, ' ').trim();
}

export function extractArticleJsonLdMeta(html: string): {
  hasArticleJsonLd: boolean;
  hasArticleImage: boolean;
  publishedAt: string | null;
} {
  const matches = html.matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const match of matches) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(match[1] ?? '');
    } catch {
      continue;
    }
    const candidates: Array<Record<string, unknown>> = [];
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      candidates.push(obj);
      if (Array.isArray(obj['@graph'])) {
        for (const node of obj['@graph']) {
          if (node && typeof node === 'object') {
            candidates.push(node as Record<string, unknown>);
          }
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

export function detectRawMarkdownLeaksInText(visibleText: string): string[] {
  const matches: string[] = [];
  for (const token of ['**', '==', '~~']) {
    if (visibleText.includes(token)) {
      matches.push(token);
    }
  }
  return matches;
}

export function auditBriefingHtml(
  slug: string,
  url: string,
  status: number | null,
  html: string,
): PublishedBriefingAudit {
  if (status !== 200 || !html) {
    return {
      slug,
      url,
      status,
      ok: false,
      readableCharCount: 0,
      meets1500Chars: false,
      hasArticleJsonLd: false,
      hasArticleImage: false,
      hasContextualHubs: false,
      hasRawMarkdownLeak: false,
      rawMarkdownMatches: [],
      publishedAt: null,
    };
  }
  const visibleProse = extractVisibleProseFromArticleHtml(html);
  const readableCharCount = visibleProse.length;
  const ldMeta = extractArticleJsonLdMeta(html);
  const hasContextualHubs = html.includes('briefing-contextual-hubs');
  const rawMarkdownMatches = detectRawMarkdownLeaksInText(visibleProse);
  return {
    slug,
    url,
    status,
    ok: true,
    readableCharCount,
    meets1500Chars: readableCharCount >= 1500,
    hasArticleJsonLd: ldMeta.hasArticleJsonLd,
    hasArticleImage: ldMeta.hasArticleImage,
    hasContextualHubs,
    hasRawMarkdownLeak: rawMarkdownMatches.length > 0,
    rawMarkdownMatches,
    publishedAt: ldMeta.publishedAt,
  };
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIdx = 0;
  const runWorker = async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx;
      nextIdx += 1;
      results[idx] = await worker(items[idx]!);
    }
  };
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

export function createOfflineProdProbe(prodUrl: string): ProdGrowthProbeResult {
  return {
    mode: 'offline',
    prodUrl,
    checkedAt: new Date().toISOString(),
    coreRoutes: CORE_PUBLIC_ROUTES.map((p) => ({
      path: p,
      status: null,
      ok: false,
      hasCanonical: false,
      hasJsonLd: false,
    })),
    sitemapOk: false,
    sitemapHasStaticLastmod: false,
    rssOk: false,
    rssHasLastBuildDate: false,
    robotsOk: false,
    aboutHasMailto: false,
    aboutCoversCoreTools: false,
    privacyOk: false,
    hasNaverMeta: false,
    hasAdsenseMeta: false,
    adsTxtStatus: null,
    adminBlocked404: false,
    ingestBlocked401: false,
    publishedSlugs: [],
    publishedAudits: [],
    draftBriefings: [],
    draftStateSource: 'offline',
  };
}

export async function collectProdGrowthProbe(
  options: CollectProdGrowthProbeOptions = {},
): Promise<ProdGrowthProbeResult> {
  const prodUrl = normalizeProdBaseUrl(options.prodUrl);
  if (options.offline) {
    return createOfflineProdProbe(prodUrl);
  }
  const fetchImpl = options.fetchImpl ?? fetch;

  let homeHtml = '';
  let aboutHtml = '';
  const coreRoutes: CoreRouteProbe[] = await runWithConcurrency(
    CORE_PUBLIC_ROUTES,
    4,
    async (routePath) => {
      const res = await safeFetch(fetchImpl, `${prodUrl}${routePath}`, { redirect: 'follow' });
      if (!res) {
        return { path: routePath, status: null, ok: false, hasCanonical: false, hasJsonLd: false };
      }
      const html = res.status === 200 ? await readResponseTextBounded(res) : '';
      if (res.status !== 200) {
        await res.body?.cancel().catch(() => {});
      }
      if (routePath === '/') homeHtml = html;
      if (routePath === '/about') aboutHtml = html;
      return {
        path: routePath,
        status: res.status,
        ok: res.status === 200,
        hasCanonical: hasValidCanonicalLink(html, routePath),
        hasJsonLd: hasValidJsonLdScript(html),
      };
    },
  );

  const [robotsRes, sitemapRes, rssRes, adsTxtRes, adminRes, ingestDraftsRes, ingestStateUnauthRes] =
    await Promise.all([
      safeFetch(fetchImpl, `${prodUrl}/robots.txt`),
      safeFetch(fetchImpl, `${prodUrl}/sitemap.xml`),
      safeFetch(fetchImpl, `${prodUrl}/rss.xml`),
      safeFetch(fetchImpl, `${prodUrl}/ads.txt`),
      safeFetch(fetchImpl, `${prodUrl}/admin`, { redirect: 'manual' }),
      safeFetch(fetchImpl, `${prodUrl}/api/ingest/drafts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drafts: [] }),
      }),
      safeFetch(fetchImpl, `${prodUrl}/api/ingest/state`),
    ]);

  const robotsOk = robotsRes?.status === 200;
  await robotsRes?.body?.cancel().catch(() => {});

  const sitemapOk = sitemapRes?.status === 200;
  const sitemapXml = sitemapOk && sitemapRes ? await readResponseTextBounded(sitemapRes) : '';
  if (!sitemapOk) await sitemapRes?.body?.cancel().catch(() => {});
  const sitemapHasStaticLastmod = sitemapOk && hasStaticLastmodInSitemap(sitemapXml);

  const rssOk = rssRes?.status === 200;
  const rssXml = rssOk && rssRes ? await readResponseTextBounded(rssRes) : '';
  if (!rssOk) await rssRes?.body?.cancel().catch(() => {});
  const rssHasLastBuildDate = rssOk && rssXml.includes('<lastBuildDate>');

  const adsTxtStatus = adsTxtRes?.status ?? null;
  await adsTxtRes?.body?.cancel().catch(() => {});

  const adminBlocked404 = adminRes?.status === 404;
  await adminRes?.body?.cancel().catch(() => {});

  const ingestBlocked401 =
    ingestDraftsRes?.status === 401 && ingestStateUnauthRes?.status === 401;
  await ingestDraftsRes?.body?.cancel().catch(() => {});
  await ingestStateUnauthRes?.body?.cancel().catch(() => {});

  const publishedSlugs = extractPublishedSlugsFromSitemap(sitemapXml);
  const slugsToAudit = publishedSlugs.slice(0, MAX_BRIEFING_AUDITS);
  const publishedAudits = await runWithConcurrency(
    slugsToAudit,
    BRIEFING_AUDIT_CONCURRENCY,
    async (slug) => {
      const url = `${prodUrl}/briefings/${encodeURIComponent(slug)}`;
      const res = await safeFetch(fetchImpl, url, { redirect: 'follow' });
      if (!res) return auditBriefingHtml(slug, url, null, '');
      const html = res.status === 200 ? await readResponseTextBounded(res) : '';
      if (res.status !== 200) await res.body?.cancel().catch(() => {});
      return auditBriefingHtml(slug, url, res.status, html);
    },
  );

  // Query pending draft briefings if INGEST_API_TOKEN is available
  let draftBriefings: DraftBriefingSummary[] = [];
  let draftStateSource: ProdGrowthProbeResult['draftStateSource'] = 'unavailable';
  const trimmedToken = (options.ingestToken ?? '').trim();
  if (trimmedToken) {
    const stateRes = await safeFetch(fetchImpl, `${prodUrl}/api/ingest/state`, {
      headers: { Authorization: `Bearer ${trimmedToken}`, Accept: 'application/json' },
    });
    if (stateRes?.status === 200) {
      try {
        const text = await readResponseTextBounded(stateRes, 1024 * 1024);
        const parsed = JSON.parse(text) as { draftBriefings?: unknown };
        if (Array.isArray(parsed.draftBriefings)) {
          draftBriefings = parsed.draftBriefings
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
            .map((item) => {
              const rawTrack = String(item.editorialTrack ?? item.editorial_track ?? '').trim();
              const editorialTrack: EditorialTrack | undefined =
                rawTrack === 'industry' || rawTrack === 'perspective' || rawTrack === 'tools_faq'
                  ? rawTrack
                  : undefined;
              return {
                slug: String(item.slug ?? '').trim(),
                title: String(item.title ?? '').trim(),
                sectorCode: String(item.sectorCode ?? 'other').trim(),
                readableCharCount: Number(item.readableCharCount ?? 0) || 0,
                updatedAt: String(item.updatedAt ?? '').trim(),
                ...(editorialTrack ? { editorialTrack } : {}),
              };
            })
            .filter((item) => item.slug.length > 0 && item.readableCharCount >= 100);
          draftStateSource = 'api';
        }
      } catch {
        draftStateSource = 'unavailable';
      }
    } else {
      await stateRes?.body?.cancel().catch(() => {});
    }
  }

  const privacyRoute = coreRoutes.find((r) => r.path === '/privacy');
  return {
    mode: 'live',
    prodUrl,
    checkedAt: new Date().toISOString(),
    coreRoutes,
    sitemapOk,
    sitemapHasStaticLastmod,
    rssOk,
    rssHasLastBuildDate,
    robotsOk,
    aboutHasMailto: hasAboutContactEmailInHtml(aboutHtml),
    aboutCoversCoreTools: hasAboutCoreToolsCoverage(aboutHtml),
    privacyOk: Boolean(privacyRoute?.ok),
    hasNaverMeta: /name="naver-site-verification"/i.test(homeHtml),
    hasAdsenseMeta: /name="google-adsense-account"/i.test(homeHtml),
    adsTxtStatus,
    adminBlocked404,
    ingestBlocked401,
    publishedSlugs,
    publishedAudits,
    draftBriefings,
    draftStateSource,
  };
}

const MISSING_URL_PROBE_TIMEOUT_MS = 5_000;
const MAX_MISSING_URL_REDIRECT_PROBES = 10;
const MISSING_URL_PROBE_CONCURRENCY = 5;

export interface MissingUrlRedirectProbe {
  path: string;
  url: string;
  status: number | null;
  isPermanentRedirect: boolean;
  redirectLocation: string | null;
}

export interface ProbeMissingBriefingRedirectsOptions {
  prodUrl: string;
  paths: readonly string[];
  offline?: boolean;
  fetchImpl?: typeof fetch;
  maxCandidates?: number;
  timeoutMs?: number;
}

function normalizePathForCompare(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? '';
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    // Keep raw pathname when percent-encoding is malformed
  }
  return decoded.replace(/\/+$/, '') || '/';
}

function encodeNormalizedPath(normalizedPath: string): string {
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

async function probeSingleMissingBriefingRedirect(options: {
  prodUrl: string;
  path: string;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}): Promise<MissingUrlRedirectProbe> {
  const requestUrl = `${options.prodUrl}${encodeNormalizedPath(options.path)}`;
  const sendRequest = async (method: 'HEAD' | 'GET'): Promise<Response | null> => {
    try {
      return await options.fetchImpl(requestUrl, {
        method,
        redirect: 'manual',
        signal: AbortSignal.timeout(options.timeoutMs),
      });
    } catch {
      return null;
    }
  };

  let res = await sendRequest('HEAD');
  if (res && (res.status === 405 || res.status === 501)) {
    await res.body?.cancel().catch(() => {});
    res = await sendRequest('GET');
  }
  if (!res) {
    return {
      path: options.path,
      url: requestUrl,
      status: null,
      isPermanentRedirect: false,
      redirectLocation: null,
    };
  }
  const status = res.status;
  const rawLocation = res.headers.get('location');
  await res.body?.cancel().catch(() => {});

  const redirectLocation =
    status === 301 || status === 308
      ? validatePermanentRedirectLocation(rawLocation, requestUrl, options.prodUrl, options.path)
      : null;

  return {
    path: options.path,
    url: requestUrl,
    status,
    isPermanentRedirect: redirectLocation !== null,
    redirectLocation,
  };
}

export async function probeMissingBriefingRedirects(
  options: ProbeMissingBriefingRedirectsOptions,
): Promise<Map<string, MissingUrlRedirectProbe>> {
  const results = new Map<string, MissingUrlRedirectProbe>();
  if (options.offline || options.paths.length === 0) {
    return results;
  }
  const maxCandidates =
    typeof options.maxCandidates === 'number' && Number.isFinite(options.maxCandidates)
      ? Math.max(0, Math.floor(options.maxCandidates))
      : MAX_MISSING_URL_REDIRECT_PROBES;
  if (maxCandidates === 0) {
    return results;
  }
  const prodUrl = normalizeProdBaseUrl(options.prodUrl);
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs =
    typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? Math.floor(options.timeoutMs)
      : MISSING_URL_PROBE_TIMEOUT_MS;

  const uniquePaths: string[] = [];
  const seen = new Set<string>();
  for (const rawPath of options.paths) {
    const cleanPath = normalizePathForCompare(rawPath.trim());
    if (!cleanPath.startsWith('/briefings/') || seen.has(cleanPath)) continue;
    seen.add(cleanPath);
    uniquePaths.push(cleanPath);
    if (uniquePaths.length >= maxCandidates) break;
  }
  if (uniquePaths.length === 0) {
    return results;
  }

  const probed = await runWithConcurrency(
    uniquePaths,
    MISSING_URL_PROBE_CONCURRENCY,
    (candidatePath) =>
      probeSingleMissingBriefingRedirect({
        prodUrl,
        path: candidatePath,
        fetchImpl,
        timeoutMs,
      }),
  );
  for (const item of probed) {
    results.set(item.path, item);
  }
  return results;
}
