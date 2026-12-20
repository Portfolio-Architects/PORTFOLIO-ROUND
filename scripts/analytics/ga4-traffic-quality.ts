import type { Ga4OverviewMetrics } from './ga4-client.js';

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
  | 'missing_client_metadata'
  | 'non_kr_zero_engagement';

export interface Ga4TechSegmentRow {
  country: string;
  deviceCategory: string;
  operatingSystem: string;
  browser: string;
  screenResolution: string;
  language: string;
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
  suspectedBotShare: number;
  humanLikelySessions: number;
  humanLikelyEngagedRate: number;
  reasonCounts: Record<Ga4BotAnomalyReason, number>;
  topAnomalies: Ga4AnomalyBucket[];
}

const HEADLESS_VIEWPORT_SET = new Set<string>(['800x600', '1600x1200', '1600x1333']);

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

  // Never flag segments with engaged sessions as automated bot traffic.
  if (engagedSessions > 0 || sessions <= 0) return [];

  const reasons: Ga4BotAnomalyReason[] = [];
  const screenResolution = safeString(row.screenResolution, '').trim();
  const deviceCategory = safeString(row.deviceCategory, '');
  const operatingSystem = safeString(row.operatingSystem, '');
  const browser = safeString(row.browser, '');
  const country = safeString(row.country, '');
  const language = safeString(row.language, '');
  const res = parseResolution(screenResolution);

  if (deviceCategory === 'mobile' && res && Math.min(res.width, res.height) >= 900) {
    reasons.push('mobile_desktop_resolution');
  }
  if (HEADLESS_VIEWPORT_SET.has(screenResolution.toLowerCase())) {
    reasons.push('headless_viewport');
  }
  if (
    !operatingSystem ||
    operatingSystem === '(not set)' ||
    !browser ||
    browser === '(not set)'
  ) {
    reasons.push('missing_client_metadata');
  }
  if (
    country !== 'South Korea' &&
    language !== 'Korean' &&
    engagementSec <= sessions * 3
  ) {
    reasons.push('non_kr_zero_engagement');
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
    missing_client_metadata: 0,
    non_kr_zero_engagement: 0,
  };

  const anomalies: Ga4AnomalyBucket[] = [];
  let suspectedBotSessions = 0;
  let engagedBucketUsers = 0;
  let engagedBucketPageViews = 0;
  let engagedBucketDuration = 0;
  let nonKoreaEngagedSessions = 0;
  const nonKoreaEngagedCountrySet = new Set<string>();
  let techTotalSessions = 0;

  for (const rawRow of Array.isArray(techRows) ? techRows : []) {
    if (!rawRow || typeof rawRow !== 'object') continue;
    const row: Ga4TechSegmentRow = {
      country: safeString(rawRow.country),
      deviceCategory: safeString(rawRow.deviceCategory),
      operatingSystem: safeString(rawRow.operatingSystem),
      browser: safeString(rawRow.browser),
      screenResolution: safeString(rawRow.screenResolution),
      language: safeString(rawRow.language),
      sessions: safeNonNeg(rawRow.sessions),
      activeUsers: safeNonNeg(rawRow.activeUsers),
      engagedSessions: safeNonNeg(rawRow.engagedSessions),
      screenPageViews: safeNonNeg(rawRow.screenPageViews),
      userEngagementDurationSec: safeNonNeg(rawRow.userEngagementDurationSec),
    };
    techTotalSessions += row.sessions;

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

    if (row.engagedSessions > 0) {
      engagedBucketUsers += row.activeUsers;
      engagedBucketPageViews += row.screenPageViews;
      engagedBucketDuration += row.userEngagementDurationSec;
      if (row.country !== 'South Korea') {
        nonKoreaEngagedSessions += row.engagedSessions;
        nonKoreaEngagedCountrySet.add(row.country);
      }
      continue;
    }

    const reasons = classifyGa4TechRowAnomalies(row);
    if (reasons.length > 0) {
      suspectedBotSessions += row.sessions;
      for (const reason of reasons) {
        reasonCounts[reason] += row.sessions;
      }
      anomalies.push({ ...row, reasons });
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
      a.browser.localeCompare(b.browser),
  );

  const safeOverviewSessions = safeNonNeg(overview?.sessions ?? 0);
  const safeOverviewEngaged = safeNonNeg(overview?.engagedSessions ?? 0);
  const safeOverviewDuration = safeNonNeg(overview?.userEngagementDurationSec ?? 0);

  const totalSessions = safeOverviewSessions > 0 ? safeOverviewSessions : techTotalSessions;
  const cappedSuspectedBots = Math.min(totalSessions, suspectedBotSessions);
  const humanLikelySessions = Math.max(0, totalSessions - cappedSuspectedBots);
  const suspectedBotShare =
    totalSessions > 0 ? Number((cappedSuspectedBots / totalSessions).toFixed(4)) : 0;
  const humanLikelyEngagedRate =
    humanLikelySessions > 0
      ? Number(Math.min(1, safeOverviewEngaged / humanLikelySessions).toFixed(4))
      : 0;

  const engagedDurationSec =
    engagedBucketDuration > 0 ? Math.round(engagedBucketDuration) : Math.round(safeOverviewDuration);
  const avgEngagementPerEngagedSessionSec =
    safeOverviewEngaged > 0
      ? Number((engagedDurationSec / safeOverviewEngaged).toFixed(1))
      : 0;

  return {
    countries,
    engaged: {
      engagedSessions: safeOverviewEngaged,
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
      suspectedBotShare,
      humanLikelySessions,
      humanLikelyEngagedRate,
      reasonCounts,
      topAnomalies: anomalies.slice(0, 15),
    },
  };
}
