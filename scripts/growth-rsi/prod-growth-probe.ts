import {
  CORE_PUBLIC_ROUTES,
  encodeNormalizedPath,
  extractArticleJsonLdMeta,
  extractDivInnerHtmlByMarker,
  extractPublishedSlugsFromSitemap,
  hasAboutContactEmailInHtml,
  hasAboutCoreToolsCoverage,
  hasStaticLastmodInSitemap,
  hasValidCanonicalLink,
  hasValidJsonLdScript,
  normalizePathForCompare,
  normalizeProdBaseUrl,
  validatePermanentRedirectLocation,
} from './prod-growth-probe-helpers.js';
import type {
  CoreRouteProbe,
  DraftBriefingSummary,
  EditorialTrack,
  ProdGrowthProbeResult,
  PublishedBriefingAudit,
} from './types.js';

export {
  CORE_PUBLIC_ROUTES,
  countScenarioCardsInHtml,
  CYCLE8_SCENARIO_ROUTE,
  decodeCloudflareEmailHex,
  EXPECTED_PUBLISHED_SCENARIO_COUNT,
  extractArticleJsonLdMeta,
  extractDivInnerHtmlByMarker,
  extractPublishedSlugsFromSitemap,
  extractScenarioSlugsFromSitemap,
  hasAboutContactEmailInHtml,
  hasAboutCoreToolsCoverage,
  hasStaticLastmodInSitemap,
  hasValidCanonicalLink,
  hasValidJsonLdScript,
  normalizeProdBaseUrl,
  Q1_WAVE1_PUBLIC_ROUTES,
  REPRESENTATIVE_SCENARIO_ROUTE,
  validatePermanentRedirectLocation,
} from './prod-growth-probe-helpers.js';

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

export function detectRawMarkdownLeaksInText(visibleText: string): string[] {
  const matches: string[] = [];
  for (const token of ['**', '==', '~~']) {
    if (visibleText.includes(token)) matches.push(token);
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
