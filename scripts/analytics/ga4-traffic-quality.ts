import type {
  Ga4DailyMetricRow,
  Ga4OverviewMetrics,
} from './ga4-client.js';
import { extractLandingQueryPart } from './ga4-outreach-attribution.js';

export {
  buildNaverSearchBreakdown,
  buildOutreachBreakdown,
  buildToolConversionFunnel,
  classifyNaverSearchHost,
  classifyOutreachChannelFromHost,
  classifyOutreachChannelFromSource,
  extractGa4Hostname,
  isSearchEngineHost,
  mergeAttributionChannel,
  summarizeToolAndShareEvents,
  type Ga4AttributionMetrics,
  type Ga4ConversionBottleNeck,
  type Ga4EventGroupSummary,
  type Ga4NaverSearchBreakdown,
  type Ga4OutreachBreakdown,
  type Ga4OutreachChannel,
  type Ga4ToolConversionFunnel,
} from './ga4-outreach-attribution.js';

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

const HEADLESS_VIEWPORT_SET = new Set<string>(['800x600', '1600x1200', '1600x1333']);
const GTM_PROBE_QUERY_RE = /[?&]gtm_latency(?:=|&|$)/i;
const GA_IGNORE_EDGE_PUNCT_RE = /^[\s`'"<>()[\]{}]+|[\s`'"<>()[\]{}.,;!?]+$/g;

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
