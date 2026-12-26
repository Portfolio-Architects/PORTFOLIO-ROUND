import type {
  Ga4DailyMetricRow,
  Ga4EventMetricRow,
  Ga4KoreaReferrerRow,
  Ga4OverviewMetrics,
  Ga4SourceMediumRow,
} from './ga4-client.js';

export interface Ga4CountryMetricRow {
  country: string;
  sessions: number;
  activeUsers: number;
  engagedSessions: number;
  engagementRate: number;
  userEngagementDurationSec: number;
}

export type Ga4BotAnomalyReason =
  | 'mobile_desktop_resolution'
  | 'headless_viewport'
  | 'gtm_probe'
  | 'ga_ignore_probe'
  | 'missing_client_metadata'
  | 'non_kr_zero_engagement';

export interface Ga4TechSegmentRow {
  country: string;
  deviceCategory: string;
  operatingSystem: string;
  browser: string;
  screenResolution: string;
  language: string;
  landingPage?: string;
  activeUsers: number;
  sessions: number;
  engagedSessions: number;
  screenPageViews: number;
  userEngagementDurationSec: number;
}

export interface Ga4AnomalyBucket extends Ga4TechSegmentRow {
  reasons: Ga4BotAnomalyReason[];
}

export interface Ga4EngagedSegmentSummary {
  engagedSessions: number;
  activeUsers: number;
  screenPageViews: number;
  userEngagementDurationSec: number;
  avgEngagementPerEngagedSessionSec: number;
  nonKoreaEngagedSessions: number;
  nonKoreaEngagedCountries: string[];
}

export interface Ga4TrafficQualityDiagnostics {
  totalSessions: number;
  suspectedBotSessions: number;
  suspectedBotEngagedSessions: number;
  suspectedBotShare: number;
  humanLikelySessions: number;
  humanLikelyEngagedRate: number;
  koreaTotalSessions?: number;
  koreaSuspectedBotSessions?: number;
  koreaSuspectedBotShare?: number;
  reasonCounts: Record<Ga4BotAnomalyReason, number>;
  topAnomalies: Ga4AnomalyBucket[];
}

export interface Ga4AttributionMetrics {
  sessions: number;
  activeUsers: number;
  engagedSessions: number;
  userEngagementDurationSec: number;
}

export interface Ga4NaverSearchBreakdown extends Ga4AttributionMetrics {
  pcSearch: Ga4AttributionMetrics;
  mobileSearch: Ga4AttributionMetrics;
  sourceOrganic: Ga4AttributionMetrics;
  matchedReferrers: string[];
}

export type Ga4OutreachChannel = 'bridge_blog' | 'stock_cafe' | 'threads' | 'other_external';

export interface Ga4OutreachBreakdown {
  bridge_blog: Ga4AttributionMetrics;
  stock_cafe: Ga4AttributionMetrics;
  threads: Ga4AttributionMetrics;
  other_external: Ga4AttributionMetrics;
  total: Ga4AttributionMetrics;
}

export interface Ga4EventGroupSummary {
  totalEvents: number;
  totalUsers: number;
  events: Ga4EventMetricRow[];
}

const HEADLESS_VIEWPORT_SET = new Set<string>(['800x600', '1600x1200', '1600x1333']);
const GTM_PROBE_QUERY_RE = /[?&]gtm_latency(?:=|&|$)/i;
const GA_IGNORE_EDGE_PUNCT_RE = /^[\s`'"<>()[\]{}]+|[\s`'"<>()[\]{}.,;!?]+$/g;

function extractLandingQueryPart(landingPage: string | undefined): string {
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

export function isGtmProbeLandingPage(landingPage: string | undefined): boolean {
  const queryPart = extractLandingQueryPart(landingPage);
  if (!queryPart) return false;
  return GTM_PROBE_QUERY_RE.test(queryPart);
}

function safeDecodeQueryComponent(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return raw;
  }
}

export function isGaIgnoreProbeLandingPage(landingPage: string | undefined): boolean {
  const queryPart = extractLandingQueryPart(landingPage);
  if (!queryPart) return false;
  const rawParams = queryPart.slice(1).split('&');
  for (const segment of rawParams) {
    if (!segment) continue;
    const eqIndex = segment.indexOf('=');
    const rawKey = eqIndex >= 0 ? segment.slice(0, eqIndex) : segment;
    const key = safeDecodeQueryComponent(rawKey).trim().toLowerCase();
    if (key !== 'ga_ignore') continue;
    const rawVal = eqIndex >= 0 ? segment.slice(eqIndex + 1) : '';
    const decodedVal = safeDecodeQueryComponent(rawVal);
    const cleaned = decodedVal.trim().replace(GA_IGNORE_EDGE_PUNCT_RE, '').toLowerCase();
    // Explicit opt-in (?ga_ignore=0 / false without trailing garbage) is legitimate owner re-enable.
    if (cleaned === '0' || cleaned === 'false') {
      if (decodedVal.trim().toLowerCase() !== cleaned) return true;
      continue;
    }
    return true;
  }
  return false;
}

function parseResolution(raw: string): { width: number; height: number } | null {
  if (typeof raw !== 'string') return null;
  const match = /^(\d+)x(\d+)$/i.exec(raw.trim());
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

function safeNonNeg(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function safeString(value: unknown, fallback = '(not set)'): string {
  return typeof value === 'string' ? value : fallback;
}

export function classifyGa4TechRowAnomalies(row: Ga4TechSegmentRow): Ga4BotAnomalyReason[] {
  if (!row || typeof row !== 'object') return [];
  const sessions = safeNonNeg(row.sessions);
  const engagedSessions = safeNonNeg(row.engagedSessions);
  const engagementSec = safeNonNeg(row.userEngagementDurationSec);

  if (sessions <= 0) return [];

  const reasons: Ga4BotAnomalyReason[] = [];
  const screenResolution = safeString(row.screenResolution, '').trim();
  const deviceCategory = safeString(row.deviceCategory, '').trim().toLowerCase();
  const operatingSystem = safeString(row.operatingSystem, '');
  const browser = safeString(row.browser, '');
  const country = safeString(row.country, '');
  const language = safeString(row.language, '');
  const landingPage = typeof row.landingPage === 'string' ? row.landingPage : undefined;
  const res = parseResolution(screenResolution);

  // Structural bot/probe signals apply regardless of GA4 engagedSessions (>10s headless dwell).
  if (deviceCategory === 'mobile' && res && Math.min(res.width, res.height) >= 900) {
    reasons.push('mobile_desktop_resolution');
  }
  if (HEADLESS_VIEWPORT_SET.has(screenResolution.toLowerCase())) {
    reasons.push('headless_viewport');
  }
  if (isGtmProbeLandingPage(landingPage)) {
    reasons.push('gtm_probe');
  }
  if (isGaIgnoreProbeLandingPage(landingPage)) {
    reasons.push('ga_ignore_probe');
  }

  const missingOs = !operatingSystem || operatingSystem === '(not set)';
  const missingBrowser = !browser || browser === '(not set)';
  const isKoreaMobileWebView =
    country === 'South Korea' &&
    deviceCategory === 'mobile' &&
    (!missingOs || !missingBrowser || Boolean(res));

  // Soft heuristics avoid false positives on KR mobile in-app WebViews and real privacy browsers:
  // - 0 engaged sessions: missing OS/browser (except KR mobile WebViews), or non-KR near-zero dwell.
  // - >0 engaged sessions: non-KR/non-Korean traffic missing BOTH OS and browser with <=5s/session dwell.
  if (engagedSessions === 0) {
    if ((missingOs || missingBrowser) && !isKoreaMobileWebView) {
      reasons.push('missing_client_metadata');
    }
    if (
      country !== 'South Korea' &&
      language !== 'Korean' &&
      engagementSec <= sessions * 3
    ) {
      reasons.push('non_kr_zero_engagement');
    }
  } else if (
    missingOs &&
    missingBrowser &&
    country !== 'South Korea' &&
    language !== 'Korean' &&
    engagementSec <= sessions * 5
  ) {
    reasons.push('missing_client_metadata');
  }

  return reasons;
}

export function buildGa4TrafficQualityAnalysis(
  overview: Ga4OverviewMetrics,
  techRows: ReadonlyArray<Ga4TechSegmentRow>,
): {
  countries: Ga4CountryMetricRow[];
  engaged: Ga4EngagedSegmentSummary;
  trafficQuality: Ga4TrafficQualityDiagnostics;
} {
  const countryMap = new Map<
    string,
    {
      sessions: number;
      activeUsers: number;
      engagedSessions: number;
      userEngagementDurationSec: number;
    }
  >();

  const reasonCounts: Record<Ga4BotAnomalyReason, number> = {
    mobile_desktop_resolution: 0,
    headless_viewport: 0,
    gtm_probe: 0,
    ga_ignore_probe: 0,
    missing_client_metadata: 0,
    non_kr_zero_engagement: 0,
  };

  const anomalies: Ga4AnomalyBucket[] = [];
  let suspectedBotSessions = 0;
  let suspectedBotEngagedSessions = 0;
  let suspectedBotDuration = 0;
  let hasHumanEngagedRow = false;
  let engagedBucketUsers = 0;
  let engagedBucketPageViews = 0;
  let engagedBucketDuration = 0;
  let nonKoreaEngagedSessions = 0;
  const nonKoreaEngagedCountrySet = new Set<string>();
  let techTotalSessions = 0;
  let koreaTotalSessions = 0;
  let koreaSuspectedBotSessions = 0;

  for (const rawRow of Array.isArray(techRows) ? techRows : []) {
    if (!rawRow || typeof rawRow !== 'object') continue;
    const row: Ga4TechSegmentRow = {
      country: safeString(rawRow.country),
      deviceCategory: safeString(rawRow.deviceCategory),
      operatingSystem: safeString(rawRow.operatingSystem),
      browser: safeString(rawRow.browser),
      screenResolution: safeString(rawRow.screenResolution),
      language: safeString(rawRow.language),
      ...(typeof rawRow.landingPage === 'string' ? { landingPage: rawRow.landingPage } : {}),
      sessions: safeNonNeg(rawRow.sessions),
      activeUsers: safeNonNeg(rawRow.activeUsers),
      engagedSessions: safeNonNeg(rawRow.engagedSessions),
      screenPageViews: safeNonNeg(rawRow.screenPageViews),
      userEngagementDurationSec: safeNonNeg(rawRow.userEngagementDurationSec),
    };
    techTotalSessions += row.sessions;
    if (row.country === 'South Korea') koreaTotalSessions += row.sessions;

    const existing = countryMap.get(row.country) ?? {
      sessions: 0,
      activeUsers: 0,
      engagedSessions: 0,
      userEngagementDurationSec: 0,
    };
    existing.sessions += row.sessions;
    existing.activeUsers += row.activeUsers;
    existing.engagedSessions += row.engagedSessions;
    existing.userEngagementDurationSec += row.userEngagementDurationSec;
    countryMap.set(row.country, existing);

    const reasons = classifyGa4TechRowAnomalies(row);
    if (reasons.length > 0) {
      suspectedBotSessions += row.sessions;
      if (row.country === 'South Korea') koreaSuspectedBotSessions += row.sessions;
      suspectedBotEngagedSessions += Math.min(row.sessions, row.engagedSessions);
      suspectedBotDuration += row.userEngagementDurationSec;
      for (const reason of reasons) {
        reasonCounts[reason] += row.sessions;
      }
      anomalies.push({ ...row, reasons });
      continue;
    }

    if (row.engagedSessions > 0) {
      hasHumanEngagedRow = true;
      engagedBucketUsers += row.activeUsers;
      engagedBucketPageViews += row.screenPageViews;
      engagedBucketDuration += row.userEngagementDurationSec;
      if (row.country !== 'South Korea') {
        nonKoreaEngagedSessions += row.engagedSessions;
        nonKoreaEngagedCountrySet.add(row.country);
      }
    }
  }

  const countries: Ga4CountryMetricRow[] = Array.from(countryMap.entries())
    .map(([country, stats]) => ({
      country,
      sessions: stats.sessions,
      activeUsers: stats.activeUsers,
      engagedSessions: stats.engagedSessions,
      engagementRate:
        stats.sessions > 0
          ? Number(Math.min(1, stats.engagedSessions / stats.sessions).toFixed(4))
          : 0,
      userEngagementDurationSec: Math.round(stats.userEngagementDurationSec),
    }))
    .sort(
      (a, b) =>
        b.sessions - a.sessions ||
        b.engagedSessions - a.engagedSessions ||
        a.country.localeCompare(b.country),
    );

  anomalies.sort(
    (a, b) =>
      b.sessions - a.sessions ||
      a.country.localeCompare(b.country) ||
      a.deviceCategory.localeCompare(b.deviceCategory) ||
      a.screenResolution.localeCompare(b.screenResolution) ||
      a.operatingSystem.localeCompare(b.operatingSystem) ||
      a.browser.localeCompare(b.browser) ||
      (a.landingPage ?? '').localeCompare(b.landingPage ?? ''),
  );

  const safeOverviewSessions = safeNonNeg(overview?.sessions ?? 0);
  const safeOverviewEngaged = safeNonNeg(overview?.engagedSessions ?? 0);
  const safeOverviewDuration = safeNonNeg(overview?.userEngagementDurationSec ?? 0);

  const totalSessions = safeOverviewSessions > 0 ? safeOverviewSessions : techTotalSessions;
  const cappedSuspectedBots = Math.min(totalSessions, suspectedBotSessions);
  const cappedSuspectedBotEngaged = Math.min(
    safeOverviewEngaged,
    cappedSuspectedBots,
    suspectedBotEngagedSessions,
  );
  const humanLikelySessions = Math.max(0, totalSessions - cappedSuspectedBots);
  const humanLikelyEngagedSessions = Math.max(0, safeOverviewEngaged - cappedSuspectedBotEngaged);
  const suspectedBotShare =
    totalSessions > 0 ? Number((cappedSuspectedBots / totalSessions).toFixed(4)) : 0;
  const humanLikelyEngagedRate =
    humanLikelySessions > 0
      ? Number(Math.min(1, humanLikelyEngagedSessions / humanLikelySessions).toFixed(4))
      : 0;
  const cappedKoreaBots = Math.min(koreaTotalSessions, koreaSuspectedBotSessions);
  const koreaSuspectedBotShare =
    koreaTotalSessions > 0 ? Number((cappedKoreaBots / koreaTotalSessions).toFixed(4)) : 0;

  const engagedDurationSec =
    humanLikelyEngagedSessions === 0
      ? 0
      : hasHumanEngagedRow
        ? Math.round(engagedBucketDuration)
        : Math.max(0, Math.round(safeOverviewDuration - suspectedBotDuration));
  const avgEngagementPerEngagedSessionSec =
    humanLikelyEngagedSessions > 0
      ? Number((engagedDurationSec / humanLikelyEngagedSessions).toFixed(1))
      : 0;

  return {
    countries,
    engaged: {
      engagedSessions: humanLikelyEngagedSessions,
      activeUsers: engagedBucketUsers,
      screenPageViews: engagedBucketPageViews,
      userEngagementDurationSec: engagedDurationSec,
      avgEngagementPerEngagedSessionSec,
      nonKoreaEngagedSessions,
      nonKoreaEngagedCountries: Array.from(nonKoreaEngagedCountrySet).sort((a, b) =>
        a.localeCompare(b),
      ),
    },
    trafficQuality: {
      totalSessions,
      suspectedBotSessions: cappedSuspectedBots,
      suspectedBotEngagedSessions: cappedSuspectedBotEngaged,
      suspectedBotShare,
      humanLikelySessions,
      humanLikelyEngagedRate,
      koreaTotalSessions,
      koreaSuspectedBotSessions: cappedKoreaBots,
      koreaSuspectedBotShare,
      reasonCounts,
      topAnomalies: anomalies.slice(0, 15),
    },
  };
}

const safeInt = (value: number): number => Math.round(safeNonNeg(value));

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

const SEARCH_ENGINE_EXACT_HOSTS = new Set<string>([
  'search.naver.com',
  'm.search.naver.com',
  'search.daum.net',
  'm.search.daum.net',
  'bing.com',
  'www.bing.com',
  'duckduckgo.com',
  'search.yahoo.com',
  'search.zum.com',
  'yandex.com',
  'yandex.ru',
  'baidu.com',
  'www.baidu.com',
]);

const GOOGLE_SEARCH_HOST_RE = /^(?:[a-z0-9-]+\.)*google\.[a-z.]{2,}$/;
const THREADS_HOST_RE = /^(?:[a-z0-9-]+\.)*threads\.(?:net|com)$/;
const THREADS_IG_TEXT_POST_RE = /^ig_text_post[a-z0-9_-]*$/;
const META_LINK_SHIM_HOSTS = new Set<string>([
  'l.facebook.com', 'lm.facebook.com', 'm.facebook.com', 'l.instagram.com',
]);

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
  if (h === 'blog.naver.com' || h === 'm.blog.naver.com' || h === 'tistory.com' || h.endsWith('.tistory.com')) {
    return 'bridge_blog';
  }
  if (h === 'cafe.naver.com' || h === 'm.cafe.naver.com') return 'stock_cafe';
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
  if (
    s === 'bridge_blog' ||
    s === 'naver_blog' ||
    s === 'tistory' ||
    s === 'blog.naver.com' ||
    s === 'm.blog.naver.com' ||
    s === 'tistory.com' ||
    s.endsWith('.tistory.com')
  ) {
    return 'bridge_blog';
  }
  if (
    s === 'stock_cafe' ||
    s === 'naver_cafe' ||
    s === 'cafe.naver.com' ||
    s === 'm.cafe.naver.com'
  ) {
    return 'stock_cafe';
  }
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

function parseIsoDayMs(raw: string): number {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return Number.NaN;
  return Date.parse(`${trimmed}T00:00:00Z`);
}

function roundTwo(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(Math.max(0, val).toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function computeKoreaHuman7dAvgDau(input: {
  koreaDaily?: readonly Ga4DailyMetricRow[];
  koreaOverview?: Ga4OverviewMetrics;
  days?: number;
  trafficQuality?: Ga4TrafficQualityDiagnostics;
  referenceDate?: string;
}): number {
  const tq = input.trafficQuality;
  let botShare = 0;
  if (tq) {
    if (safeNonNeg(tq.totalSessions) > 0 && safeNonNeg(tq.humanLikelySessions) <= 0) {
      return 0;
    }
    if (
      typeof tq.koreaTotalSessions === 'number' &&
      tq.koreaTotalSessions > 0 &&
      typeof tq.koreaSuspectedBotShare === 'number'
    ) {
      botShare = Math.min(1, safeNonNeg(tq.koreaSuspectedBotShare));
    } else {
      botShare = Math.min(1, safeNonNeg(tq.suspectedBotShare));
    }
  }
  const humanRatio = Math.max(0, 1 - botShare);
  if (humanRatio <= 0) return 0;

  const validDays =
    typeof input.days === 'number' && Number.isFinite(input.days) && input.days > 0
      ? Math.round(input.days)
      : 28;
  const windowDays = Math.min(7, Math.max(1, validDays));

  if (Array.isArray(input.koreaDaily)) {
    const parsedRows = input.koreaDaily
      .map((r) => ({ ms: parseIsoDayMs(r?.date ?? ''), users: safeNonNeg(r?.activeUsers ?? 0) }))
      .filter((r) => Number.isFinite(r.ms));
    if (parsedRows.length === 0) return 0;

    const refMs = input.referenceDate ? parseIsoDayMs(input.referenceDate) : Number.NaN;
    const endMs = Number.isFinite(refMs)
      ? refMs
      : parsedRows.reduce((max, r) => (r.ms > max ? r.ms : max), parsedRows[0]!.ms);
    const cutoffMs = endMs - (windowDays - 1) * 86_400_000;

    let windowUsers = 0;
    for (const row of parsedRows) {
      if (row.ms >= cutoffMs && row.ms <= endMs) {
        windowUsers += row.users;
      }
    }
    return roundTwo((windowUsers / windowDays) * humanRatio);
  }

  if (input.koreaOverview) {
    const rawDailyAvg = safeNonNeg(input.koreaOverview.activeUsers) / Math.max(1, validDays);
    return roundTwo(rawDailyAvg * humanRatio);
  }

  return 0;
}
