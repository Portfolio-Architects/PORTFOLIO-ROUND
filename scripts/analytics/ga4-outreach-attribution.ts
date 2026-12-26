import type {
  Ga4EventMetricRow,
  Ga4KoreaReferrerRow,
  Ga4SourceMediumRow,
} from './ga4-client.js';

export interface Ga4AttributionMetrics {
  sessions: number; activeUsers: number; engagedSessions: number; userEngagementDurationSec: number;
}

export interface Ga4NaverSearchBreakdown extends Ga4AttributionMetrics {
  pcSearch: Ga4AttributionMetrics; mobileSearch: Ga4AttributionMetrics;
  sourceOrganic: Ga4AttributionMetrics; matchedReferrers: string[];
}

export type Ga4OutreachChannel = 'bridge_blog' | 'stock_cafe' | 'threads' | 'other_external';

export interface Ga4OutreachBreakdown {
  bridge_blog: Ga4AttributionMetrics; stock_cafe: Ga4AttributionMetrics;
  threads: Ga4AttributionMetrics; other_external: Ga4AttributionMetrics; total: Ga4AttributionMetrics;
}

export interface Ga4EventGroupSummary {
  totalEvents: number; totalUsers: number; events: Ga4EventMetricRow[];
}

export type Ga4ConversionBottleNeck =
  | 'no_tool_activity'
  | 'zero_shares_with_tool_activity'
  | 'healthy_share_funnel';

export interface Ga4ToolConversionFunnel {
  toolFirstInteractEvents: number;
  toolNextClickEvents: number;
  toolBriefingClickEvents: number;
  toolOptionSelectEvents: number;
  toolOtherEvents: number;
  totalToolEvents: number;
  shareClickEvents: number;
  shareLandingEvents: number;
  shareEngageEvents: number;
  totalShareEvents: number;
  shareToToolRate: number;
  threadsSessions: number;
  threadsEngagedSessions: number;
  threadsEngagementRate: number;
  conversionBottleNeck: Ga4ConversionBottleNeck;
}

const SEARCH_ENGINE_EXACT_HOSTS = new Set<string>([
  'search.naver.com', 'm.search.naver.com', 'search.daum.net', 'm.search.daum.net',
  'bing.com', 'www.bing.com', 'duckduckgo.com', 'search.yahoo.com',
  'search.zum.com', 'yandex.com', 'yandex.ru', 'baidu.com', 'www.baidu.com',
]);

const BRIDGE_BLOG_HOSTS = new Set<string>(['blog.naver.com', 'm.blog.naver.com', 'tistory.com']);
const STOCK_CAFE_HOSTS = new Set<string>(['cafe.naver.com', 'm.cafe.naver.com']);
const BRIDGE_BLOG_SOURCES = new Set<string>([
  'bridge_blog', 'naver_blog', 'tistory', 'blog.naver.com', 'm.blog.naver.com', 'tistory.com',
]);
const STOCK_CAFE_SOURCES = new Set<string>([
  'stock_cafe', 'naver_cafe', 'cafe.naver.com', 'm.cafe.naver.com',
]);
const META_LINK_SHIM_HOSTS = new Set<string>([
  'l.facebook.com', 'lm.facebook.com', 'm.facebook.com', 'l.instagram.com',
]);

const GOOGLE_SEARCH_HOST_RE = /^(?:[a-z0-9-]+\.)*google\.[a-z.]{2,}$/;
const THREADS_HOST_RE = /^(?:[a-z0-9-]+\.)*threads\.(?:net|com)$/;
const THREADS_IG_TEXT_POST_RE = /^ig_text_post[a-z0-9_-]*$/;

const safeNonNeg = (value: number): number => (Number.isFinite(value) ? Math.max(0, value) : 0);
const safeString = (value: unknown, fallback = '(not set)'): string =>
  typeof value === 'string' ? value : fallback;
const safeInt = (value: number): number => Math.round(safeNonNeg(value));

export function extractLandingQueryPart(landingPage: string | undefined): string {
  if (typeof landingPage !== 'string') return '';
  const trimmed = landingPage.trim();
  if (!trimmed || trimmed === '(not set)') return '';
  const queryStart = trimmed.indexOf('?');
  if (queryStart < 0) return '';
  const hashStart = trimmed.indexOf('#', queryStart);
  return hashStart >= 0 ? trimmed.slice(queryStart, hashStart) : trimmed.slice(queryStart);
}

function extractLandingUtmSource(landingPage: string | undefined): string {
  const queryPart = extractLandingQueryPart(landingPage);
  if (!queryPart) return '';
  for (const [k, v] of new URLSearchParams(queryPart.slice(1))) {
    if (k.trim().toLowerCase() === 'utm_source') return v.trim().toLowerCase();
  }
  return '';
}

function emptyAttributionMetrics(): Ga4AttributionMetrics {
  return { sessions: 0, activeUsers: 0, engagedSessions: 0, userEngagementDurationSec: 0 };
}

function addAttributionMetrics(target: Ga4AttributionMetrics, row: Ga4AttributionMetrics): void {
  target.sessions += safeInt(row.sessions);
  target.activeUsers += safeInt(row.activeUsers);
  target.engagedSessions += safeInt(row.engagedSessions);
  target.userEngagementDurationSec += safeInt(row.userEngagementDurationSec);
}

function sumAttributionMetrics(...items: readonly Ga4AttributionMetrics[]): Ga4AttributionMetrics {
  const total = emptyAttributionMetrics();
  for (const item of items) addAttributionMetrics(total, item);
  return total;
}

export function mergeAttributionChannel(
  src: Ga4AttributionMetrics,
  ref: Ga4AttributionMetrics,
): Ga4AttributionMetrics {
  const sessions = Math.max(safeInt(src.sessions), safeInt(ref.sessions));
  return {
    sessions,
    activeUsers: Math.max(safeInt(src.activeUsers), safeInt(ref.activeUsers)),
    engagedSessions: Math.min(sessions, Math.max(safeInt(src.engagedSessions), safeInt(ref.engagedSessions))),
    userEngagementDurationSec: Math.max(
      safeInt(src.userEngagementDurationSec),
      safeInt(ref.userEngagementDurationSec),
    ),
  };
}

export function extractGa4Hostname(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '(not set)' || trimmed === '(direct)') return '';
  try {
    return new URL(trimmed).hostname.toLowerCase().replace(/\.+$/, '');
  } catch {
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed)) {
      return trimmed.toLowerCase().replace(/\.+$/, '');
    }
    return '';
  }
}

export function classifyNaverSearchHost(host: string): 'pc' | 'mobile' | null {
  if (host === 'search.naver.com') return 'pc';
  if (host === 'm.search.naver.com') return 'mobile';
  return null;
}

export function isSearchEngineHost(host: string): boolean {
  if (!host) return false;
  return SEARCH_ENGINE_EXACT_HOSTS.has(host) || GOOGLE_SEARCH_HOST_RE.test(host);
}

export function classifyOutreachChannelFromHost(
  host: string,
  siteDomain = 'roundfolio.net',
  landingPage?: string,
): Ga4OutreachChannel | null {
  if (typeof host !== 'string') return null;
  const h = host.trim().toLowerCase().replace(/\.+$/, '');
  if (!h) return null;
  const domainLower = siteDomain.trim().toLowerCase();
  if (domainLower && (h === domainLower || h.endsWith(`.${domainLower}`))) return null;
  if (BRIDGE_BLOG_HOSTS.has(h) || h.endsWith('.tistory.com')) return 'bridge_blog';
  if (STOCK_CAFE_HOSTS.has(h)) return 'stock_cafe';
  if (THREADS_HOST_RE.test(h)) return 'threads';
  if (
    META_LINK_SHIM_HOSTS.has(h) &&
    classifyOutreachChannelFromSource(extractLandingUtmSource(landingPage)) === 'threads'
  ) {
    return 'threads';
  }
  if (isSearchEngineHost(h)) return null;
  return 'other_external';
}

export function classifyOutreachChannelFromSource(
  source: string,
): 'bridge_blog' | 'stock_cafe' | 'threads' | null {
  if (typeof source !== 'string') return null;
  const s = source.trim().toLowerCase().replace(/\.+$/, '');
  if (!s) return null;
  if (BRIDGE_BLOG_SOURCES.has(s) || s.endsWith('.tistory.com')) return 'bridge_blog';
  if (STOCK_CAFE_SOURCES.has(s)) return 'stock_cafe';
  if (s === 'threads' || s === 'barcelona' || THREADS_IG_TEXT_POST_RE.test(s) || THREADS_HOST_RE.test(s)) {
    return 'threads';
  }
  return null;
}

export function buildNaverSearchBreakdown(
  koreaReferrers?: readonly Ga4KoreaReferrerRow[],
  sources?: readonly Ga4SourceMediumRow[],
): Ga4NaverSearchBreakdown {
  const pcSearch = emptyAttributionMetrics();
  const mobileSearch = emptyAttributionMetrics();
  const sourceOrganic = emptyAttributionMetrics();
  const matchedSet = new Set<string>();

  for (const row of Array.isArray(koreaReferrers) ? koreaReferrers : []) {
    if (!row || row.referrerType !== 'external') continue;
    const host = extractGa4Hostname(row.pageReferrer);
    const kind = classifyNaverSearchHost(host);
    if (kind === 'pc') {
      addAttributionMetrics(pcSearch, row);
      matchedSet.add(host);
    } else if (kind === 'mobile') {
      addAttributionMetrics(mobileSearch, row);
      matchedSet.add(host);
    }
  }

  const srcPc = emptyAttributionMetrics();
  const srcMobile = emptyAttributionMetrics();
  for (const row of Array.isArray(sources) ? sources : []) {
    if (!row) continue;
    const srcLower = safeString(row.source, '').trim().toLowerCase();
    const medLower = safeString(row.medium, '').trim().toLowerCase();
    const chLower = safeString(row.channel, '').trim().toLowerCase();
    const hostKind = classifyNaverSearchHost(extractGa4Hostname(srcLower));
    if (hostKind === 'pc') {
      addAttributionMetrics(srcPc, row);
      matchedSet.add('search.naver.com');
    } else if (hostKind === 'mobile') {
      addAttributionMetrics(srcMobile, row);
      matchedSet.add('m.search.naver.com');
    } else if (srcLower === 'naver' && (medLower === 'organic' || chLower === 'organic search')) {
      addAttributionMetrics(sourceOrganic, row);
    }
  }

  if (pcSearch.sessions === 0 && srcPc.sessions > 0) addAttributionMetrics(pcSearch, srcPc);
  if (mobileSearch.sessions === 0 && srcMobile.sessions > 0) {
    addAttributionMetrics(mobileSearch, srcMobile);
  }

  const combinedReferrers = sumAttributionMetrics(pcSearch, mobileSearch);
  const totals =
    combinedReferrers.sessions > 0 ? combinedReferrers : sumAttributionMetrics(sourceOrganic);

  return {
    ...totals,
    pcSearch,
    mobileSearch,
    sourceOrganic,
    matchedReferrers: Array.from(matchedSet).sort((a, b) => a.localeCompare(b)),
  };
}

export function buildOutreachBreakdown(
  koreaReferrers?: readonly Ga4KoreaReferrerRow[],
  sources?: readonly Ga4SourceMediumRow[],
  siteDomain = 'roundfolio.net',
): Ga4OutreachBreakdown {
  const refBridge = emptyAttributionMetrics();
  const refCafe = emptyAttributionMetrics();
  const refThreads = emptyAttributionMetrics();
  const refMetaShim = emptyAttributionMetrics();
  const refOther = emptyAttributionMetrics();

  for (const row of Array.isArray(koreaReferrers) ? koreaReferrers : []) {
    if (!row || row.referrerType !== 'external') continue;
    const host = extractGa4Hostname(row.pageReferrer);
    const channel = classifyOutreachChannelFromHost(host, siteDomain, row.landingPage);
    if (channel === 'bridge_blog') addAttributionMetrics(refBridge, row);
    else if (channel === 'stock_cafe') addAttributionMetrics(refCafe, row);
    else if (channel === 'threads') addAttributionMetrics(refThreads, row);
    else if (channel === 'other_external') {
      addAttributionMetrics(META_LINK_SHIM_HOSTS.has(host) ? refMetaShim : refOther, row);
    }
  }

  const srcBridge = emptyAttributionMetrics();
  const srcCafe = emptyAttributionMetrics();
  const srcThreads = emptyAttributionMetrics();
  const srcMetaShim = emptyAttributionMetrics();
  for (const row of Array.isArray(sources) ? sources : []) {
    if (!row) continue;
    const channel = classifyOutreachChannelFromSource(row.source);
    if (channel === 'bridge_blog') addAttributionMetrics(srcBridge, row);
    else if (channel === 'stock_cafe') addAttributionMetrics(srcCafe, row);
    else if (channel === 'threads') addAttributionMetrics(srcThreads, row);
    else {
      const srcHost = extractGa4Hostname(safeString(row.source, '').trim().replace(/\.+$/, ''));
      if (META_LINK_SHIM_HOSTS.has(srcHost)) addAttributionMetrics(srcMetaShim, row);
    }
  }

  const bridge_blog = mergeAttributionChannel(srcBridge, refBridge);
  const stock_cafe = mergeAttributionChannel(srcCafe, refCafe);
  const threads = mergeAttributionChannel(srcThreads, refThreads);
  const metaShimOther = mergeAttributionChannel(srcMetaShim, refMetaShim);
  const otherExternal = sumAttributionMetrics(refOther, metaShimOther);
  const total = sumAttributionMetrics(bridge_blog, stock_cafe, threads, otherExternal);

  return { bridge_blog, stock_cafe, threads, other_external: otherExternal, total };
}

export function summarizeToolAndShareEvents(
  roundCustomEvents?: readonly Ga4EventMetricRow[],
): {
  toolInteractionEvents: Ga4EventGroupSummary;
  shareEvents: Ga4EventGroupSummary;
} {
  const toolEvents: Ga4EventMetricRow[] = [];
  const shareRows: Ga4EventMetricRow[] = [];
  let toolTotal = 0;
  let toolUsers = 0;
  let shareTotal = 0;
  let shareUsers = 0;

  for (const row of Array.isArray(roundCustomEvents) ? roundCustomEvents : []) {
    if (!row || typeof row.eventName !== 'string') continue;
    const count = Math.round(safeNonNeg(row.eventCount));
    const users = Math.round(safeNonNeg(row.totalUsers));
    if (row.eventName.startsWith('tool_')) {
      toolEvents.push(row);
      toolTotal += count;
      toolUsers += users;
    } else if (row.eventName === 'share' || row.eventName.startsWith('share_')) {
      shareRows.push(row);
      shareTotal += count;
      shareUsers += users;
    }
  }

  return {
    toolInteractionEvents: { totalEvents: toolTotal, totalUsers: toolUsers, events: toolEvents },
    shareEvents: { totalEvents: shareTotal, totalUsers: shareUsers, events: shareRows },
  };
}

const roundRate = (numerator: number, denominator: number): number => {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  const rounded = Number(Math.min(1, Math.max(0, numerator / denominator)).toFixed(4));
  return rounded === 0 ? 0 : rounded;
};

export function buildToolConversionFunnel(
  roundCustomEvents?: readonly Ga4EventMetricRow[] | null,
  outreach?: Ga4OutreachBreakdown | null,
): Ga4ToolConversionFunnel {
  let toolFirstInteractEvents = 0;
  let toolNextClickEvents = 0;
  let toolBriefingClickEvents = 0;
  let toolOptionSelectEvents = 0;
  let toolOtherEvents = 0;
  let shareClickEvents = 0;
  let shareLandingEvents = 0;
  let shareEngageEvents = 0;
  let shareOtherEvents = 0;

  for (const row of Array.isArray(roundCustomEvents) ? roundCustomEvents : []) {
    if (!row || typeof row !== 'object' || typeof row.eventName !== 'string') continue;
    const count = safeInt(row.eventCount);
    const name = row.eventName;
    if (name === 'tool_first_interact') toolFirstInteractEvents += count;
    else if (name === 'tool_next_click') toolNextClickEvents += count;
    else if (name === 'tool_briefing_click') toolBriefingClickEvents += count;
    else if (name === 'tool_option_select') toolOptionSelectEvents += count;
    else if (name.startsWith('tool_')) toolOtherEvents += count;
    else if (name === 'share') shareClickEvents += count;
    else if (name === 'share_landing') shareLandingEvents += count;
    else if (name === 'share_engage') shareEngageEvents += count;
    else if (name.startsWith('share_')) shareOtherEvents += count;
  }

  const totalToolEvents =
    toolFirstInteractEvents +
    toolNextClickEvents +
    toolBriefingClickEvents +
    toolOptionSelectEvents +
    toolOtherEvents;
  const totalShareEvents =
    shareClickEvents + shareLandingEvents + shareEngageEvents + shareOtherEvents;
  const shareToToolRate = totalToolEvents > 0 ? roundRate(shareClickEvents, totalToolEvents) : 0;

  const threadsRaw =
    outreach && typeof outreach === 'object' && outreach.threads && typeof outreach.threads === 'object'
      ? outreach.threads
      : null;
  const threadsSessions = threadsRaw ? safeInt(threadsRaw.sessions) : 0;
  const threadsEngagedSessions = threadsRaw
    ? Math.min(threadsSessions, safeInt(threadsRaw.engagedSessions))
    : 0;
  const threadsEngagementRate =
    threadsSessions > 0 ? roundRate(threadsEngagedSessions, threadsSessions) : 0;

  const conversionBottleNeck: Ga4ConversionBottleNeck =
    totalToolEvents === 0
      ? 'no_tool_activity'
      : shareClickEvents === 0
        ? 'zero_shares_with_tool_activity'
        : 'healthy_share_funnel';

  return {
    toolFirstInteractEvents,
    toolNextClickEvents,
    toolBriefingClickEvents,
    toolOptionSelectEvents,
    toolOtherEvents,
    totalToolEvents,
    shareClickEvents,
    shareLandingEvents,
    shareEngageEvents,
    totalShareEvents,
    shareToToolRate,
    threadsSessions,
    threadsEngagedSessions,
    threadsEngagementRate,
    conversionBottleNeck,
  };
}
