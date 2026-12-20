export const GA4_ADMIN_ACCOUNT_SUMMARIES_URL =
  'https://analyticsadmin.googleapis.com/v1beta/accountSummaries';
export const GA4_DATA_API_BASE_URL = 'https://analyticsdata.googleapis.com/v1beta';

export interface DiscoveredGa4Property {
  propertyId: string;
  displayName: string;
  accountName: string;
}

export interface Ga4RunReportRequest {
  dateRanges: Array<{ startDate: string; endDate: string }>;
  dimensions?: Array<{ name: string }>;
  metrics: Array<{ name: string }>;
  dimensionFilter?: Record<string, unknown>;
  limit?: number;
  orderBys?: Array<{
    desc?: boolean;
    metric?: { metricName: string };
    dimension?: { dimensionName: string; orderType?: 'ALPHANUMERIC' | 'NUMERIC' };
  }>;
}

export interface Ga4ReportRow {
  dimensionValues?: Array<{ value?: string }>;
  metricValues?: Array<{ value?: string }>;
}

export interface Ga4RunReportResponse {
  rows?: Ga4ReportRow[];
  rowCount?: number;
}

export interface Ga4OverviewMetrics {
  activeUsers: number;
  sessions: number;
  screenPageViews: number;
  engagedSessions: number;
  engagementRate: number;
  averageSessionDurationSec: number;
  userEngagementDurationSec: number;
}

export interface Ga4PageMetricRow {
  pagePath: string;
  screenPageViews: number;
  activeUsers: number;
  averageSessionDurationSec: number;
  engagedSessions: number;
  userEngagementDurationSec: number;
}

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

export interface Ga4KoreaSegmentSummary {
  overview: Ga4OverviewMetrics;
  avgEngagementPerSessionSec: number;
  topPages: Ga4PageMetricRow[];
}

export interface Ga4ChannelMetricRow {
  channel: string;
  sessions: number;
  activeUsers: number;
  engagedSessions: number;
}

export interface Ga4EventMetricRow {
  eventName: string;
  eventCount: number;
  totalUsers: number;
}

export interface Ga4DailyMetricRow {
  date: string;
  activeUsers: number;
  sessions: number;
  screenPageViews: number;
}

export interface RoundGa4Summary {
  propertyId: string;
  days: number;
  startDate: string;
  endDate: string;
  overview: Ga4OverviewMetrics;
  korea: Ga4KoreaSegmentSummary;
  engaged: Ga4EngagedSegmentSummary;
  countries: Ga4CountryMetricRow[];
  trafficQuality: Ga4TrafficQualityDiagnostics;
  daily: Ga4DailyMetricRow[];
  topPages: Ga4PageMetricRow[];
  channels: Ga4ChannelMetricRow[];
  events: Ga4EventMetricRow[];
  roundCustomEvents: Ga4EventMetricRow[];
}

export interface Ga4RequestAuthOptions {
  quotaProjectId?: string;
  fetchImpl?: typeof fetch;
}

const ROUND_CUSTOM_EVENT_SET = new Set<string>([
  'life_birth_roll',
  'life_play_start',
  'life_milestone',
  'life_abandon',
  'life_complete',
  'life_ending_reaction',
  'life_stats_submit',
  'tool_first_interact',
  'tool_option_select',
  'tool_ranking_submit',
  'tool_next_click',
  'share',
  'share_landing',
  'share_engage',
]);

function buildAuthHeaders(
  accessToken: string,
  quotaProjectId?: string,
  contentType?: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (quotaProjectId?.trim()) {
    headers['x-goog-user-project'] = quotaProjectId.trim();
  }
  if (contentType) {
    headers['Content-Type'] = contentType;
  }
  return headers;
}

function toNumber(raw: string | undefined): number {
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizePropertyId(raw: string): string {
  const trimmed = raw.trim().replace(/^properties\//i, '');
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid GA4 property ID "${raw}": expected numeric digits (e.g. 545224328).`);
  }
  return trimmed;
}

function formatGa4Date(yyyymmdd: string): string {
  if (/^\d{8}$/.test(yyyymmdd)) {
    return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
  }
  return yyyymmdd;
}

export async function discoverGa4Properties(
  accessToken: string,
  options: Ga4RequestAuthOptions | typeof fetch = {},
): Promise<DiscoveredGa4Property[]> {
  const resolved: Ga4RequestAuthOptions =
    typeof options === 'function' ? { fetchImpl: options } : options;
  const fetchImpl = resolved.fetchImpl ?? fetch;

  const res = await fetchImpl(`${GA4_ADMIN_ACCOUNT_SUMMARIES_URL}?pageSize=200`, {
    method: 'GET',
    headers: buildAuthHeaders(accessToken, resolved.quotaProjectId),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `GA4 Admin accountSummaries failed (HTTP ${res.status}): ${errText.slice(0, 300)}`,
    );
  }

  const data = (await res.json()) as {
    accountSummaries?: Array<{
      displayName?: string;
      propertySummaries?: Array<{
        property?: string;
        displayName?: string;
      }>;
    }>;
  };

  const results: DiscoveredGa4Property[] = [];
  for (const account of data.accountSummaries ?? []) {
    const accountName = account.displayName?.trim() || 'Unknown Account';
    for (const prop of account.propertySummaries ?? []) {
      const rawProp = prop.property?.trim() ?? '';
      const id = rawProp.replace(/^properties\//i, '');
      if (!/^\d+$/.test(id)) continue;
      results.push({
        propertyId: id,
        displayName: prop.displayName?.trim() || `Property ${id}`,
        accountName,
      });
    }
  }
  return results;
}

export function selectPreferredGa4Property(
  properties: ReadonlyArray<DiscoveredGa4Property>,
): DiscoveredGa4Property | null {
  if (properties.length === 0) return null;
  const preferred = properties.find((prop) =>
    /roundfolio|round/i.test(`${prop.displayName} ${prop.accountName}`),
  );
  return preferred ?? properties[0] ?? null;
}

export async function runGa4Report(
  accessToken: string,
  rawPropertyId: string,
  request: Ga4RunReportRequest,
  options: Ga4RequestAuthOptions | typeof fetch = {},
): Promise<Ga4RunReportResponse> {
  const resolved: Ga4RequestAuthOptions =
    typeof options === 'function' ? { fetchImpl: options } : options;
  const fetchImpl = resolved.fetchImpl ?? fetch;
  const propertyId = normalizePropertyId(rawPropertyId);

  const res = await fetchImpl(`${GA4_DATA_API_BASE_URL}/properties/${propertyId}:runReport`, {
    method: 'POST',
    headers: buildAuthHeaders(accessToken, resolved.quotaProjectId, 'application/json'),
    body: JSON.stringify(request),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `GA4 runReport failed for property ${propertyId} (HTTP ${res.status}): ${errText.slice(0, 300)}`,
    );
  }

  return (await res.json()) as Ga4RunReportResponse;
}

const HEADLESS_VIEWPORT_SET = new Set<string>(['800x600', '1600x1200', '1600x1333']);

function parseResolution(raw: string): { width: number; height: number } | null {
  const match = /^(\d+)x(\d+)$/i.exec(raw.trim());
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

export function classifyGa4TechRowAnomalies(row: Ga4TechSegmentRow): Ga4BotAnomalyReason[] {
  // Never flag segments with engaged sessions as automated bot traffic.
  if (row.engagedSessions > 0 || row.sessions <= 0) return [];

  const reasons: Ga4BotAnomalyReason[] = [];
  const res = parseResolution(row.screenResolution);

  if (row.deviceCategory === 'mobile' && res && Math.min(res.width, res.height) >= 900) {
    reasons.push('mobile_desktop_resolution');
  }
  if (HEADLESS_VIEWPORT_SET.has(row.screenResolution.trim().toLowerCase())) {
    reasons.push('headless_viewport');
  }
  if (
    !row.operatingSystem ||
    row.operatingSystem === '(not set)' ||
    !row.browser ||
    row.browser === '(not set)'
  ) {
    reasons.push('missing_client_metadata');
  }
  if (
    row.country !== 'South Korea' &&
    row.language !== 'Korean' &&
    row.userEngagementDurationSec <= row.sessions * 3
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

  for (const row of techRows) {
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
        stats.sessions > 0 ? Number((stats.engagedSessions / stats.sessions).toFixed(4)) : 0,
      userEngagementDurationSec: Math.round(stats.userEngagementDurationSec),
    }))
    .sort((a, b) => b.sessions - a.sessions || b.engagedSessions - a.engagedSessions);

  anomalies.sort((a, b) => b.sessions - a.sessions || a.country.localeCompare(b.country));

  const totalSessions = overview.sessions > 0 ? overview.sessions : techTotalSessions;
  const cappedSuspectedBots = Math.min(totalSessions, suspectedBotSessions);
  const humanLikelySessions = Math.max(0, totalSessions - cappedSuspectedBots);
  const suspectedBotShare =
    totalSessions > 0 ? Number((cappedSuspectedBots / totalSessions).toFixed(4)) : 0;
  const humanLikelyEngagedRate =
    humanLikelySessions > 0
      ? Number(Math.min(1, overview.engagedSessions / humanLikelySessions).toFixed(4))
      : 0;

  const engagedDurationSec =
    engagedBucketDuration > 0 ? Math.round(engagedBucketDuration) : overview.userEngagementDurationSec;
  const avgEngagementPerEngagedSessionSec =
    overview.engagedSessions > 0
      ? Number((engagedDurationSec / overview.engagedSessions).toFixed(1))
      : 0;

  return {
    countries,
    engaged: {
      engagedSessions: overview.engagedSessions,
      activeUsers: engagedBucketUsers,
      screenPageViews: engagedBucketPageViews,
      userEngagementDurationSec: engagedDurationSec,
      avgEngagementPerEngagedSessionSec,
      nonKoreaEngagedSessions,
      nonKoreaEngagedCountries: Array.from(nonKoreaEngagedCountrySet),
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

function parseOverviewRow(res: Ga4RunReportResponse): Ga4OverviewMetrics {
  const vals = res.rows?.[0]?.metricValues ?? [];
  return {
    activeUsers: Math.round(toNumber(vals[0]?.value)),
    sessions: Math.round(toNumber(vals[1]?.value)),
    screenPageViews: Math.round(toNumber(vals[2]?.value)),
    engagedSessions: Math.round(toNumber(vals[3]?.value)),
    engagementRate: Number(toNumber(vals[4]?.value).toFixed(4)),
    averageSessionDurationSec: Number(toNumber(vals[5]?.value).toFixed(1)),
    userEngagementDurationSec: Math.round(toNumber(vals[6]?.value)),
  };
}

function parsePageRows(res: Ga4RunReportResponse): Ga4PageMetricRow[] {
  return (res.rows ?? []).map((row) => ({
    pagePath: row.dimensionValues?.[0]?.value ?? '/',
    screenPageViews: Math.round(toNumber(row.metricValues?.[0]?.value)),
    activeUsers: Math.round(toNumber(row.metricValues?.[1]?.value)),
    averageSessionDurationSec: Number(toNumber(row.metricValues?.[2]?.value).toFixed(1)),
    engagedSessions: Math.round(toNumber(row.metricValues?.[3]?.value)),
    userEngagementDurationSec: Math.round(toNumber(row.metricValues?.[4]?.value)),
  }));
}

export async function collectRoundGa4Summary(options: {
  accessToken: string;
  propertyId: string;
  days?: number;
  quotaProjectId?: string;
  fetchImpl?: typeof fetch;
}): Promise<RoundGa4Summary> {
  const days = Math.max(1, Math.min(365, Math.round(options.days ?? 28)));
  const startDate = `${days}daysAgo`;
  const endDate = 'today';
  const propertyId = normalizePropertyId(options.propertyId);
  const reqOpts: Ga4RequestAuthOptions = {
    quotaProjectId: options.quotaProjectId,
    fetchImpl: options.fetchImpl ?? fetch,
  };
  const southKoreaFilter = {
    filter: {
      fieldName: 'country',
      stringFilter: { value: 'South Korea' },
    },
  };
  const overviewMetrics = [
    { name: 'activeUsers' },
    { name: 'sessions' },
    { name: 'screenPageViews' },
    { name: 'engagedSessions' },
    { name: 'engagementRate' },
    { name: 'averageSessionDuration' },
    { name: 'userEngagementDuration' },
  ];
  const pageMetrics = [
    { name: 'screenPageViews' },
    { name: 'activeUsers' },
    { name: 'averageSessionDuration' },
    { name: 'engagedSessions' },
    { name: 'userEngagementDuration' },
  ];

  const [
    overviewRes,
    dailyRes,
    pagesRes,
    channelsRes,
    eventsRes,
    koreaOverviewRes,
    koreaPagesRes,
    techRes,
  ] = await Promise.all([
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        metrics: overviewMetrics,
      },
      reqOpts,
    ),
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        dimensions: [{ name: 'date' }],
        metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }],
        orderBys: [{ dimension: { dimensionName: 'date', orderType: 'ALPHANUMERIC' }, desc: false }],
        limit: 90,
      },
      reqOpts,
    ),
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        dimensions: [{ name: 'pagePath' }],
        metrics: pageMetrics,
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 15,
      },
      reqOpts,
    ),
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        dimensions: [{ name: 'sessionDefaultChannelGroup' }],
        metrics: [{ name: 'sessions' }, { name: 'activeUsers' }, { name: 'engagedSessions' }],
        orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
        limit: 10,
      },
      reqOpts,
    ),
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        dimensions: [{ name: 'eventName' }],
        metrics: [{ name: 'eventCount' }, { name: 'totalUsers' }],
        orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
        limit: 50,
      },
      reqOpts,
    ),
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        metrics: overviewMetrics,
        dimensionFilter: southKoreaFilter,
      },
      reqOpts,
    ),
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        dimensions: [{ name: 'pagePath' }],
        metrics: pageMetrics,
        dimensionFilter: southKoreaFilter,
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 15,
      },
      reqOpts,
    ),
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        dimensions: [
          { name: 'country' },
          { name: 'deviceCategory' },
          { name: 'operatingSystem' },
          { name: 'browser' },
          { name: 'screenResolution' },
          { name: 'language' },
        ],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
          { name: 'engagedSessions' },
          { name: 'screenPageViews' },
          { name: 'userEngagementDuration' },
        ],
        orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
        limit: 100,
      },
      reqOpts,
    ),
  ]);

  const overview = parseOverviewRow(overviewRes);
  const koreaOverview = parseOverviewRow(koreaOverviewRes);
  const koreaTopPages = parsePageRows(koreaPagesRes);
  const koreaAvgEngagementPerSessionSec =
    koreaOverview.sessions > 0
      ? Number((koreaOverview.userEngagementDurationSec / koreaOverview.sessions).toFixed(1))
      : 0;

  const techRows: Ga4TechSegmentRow[] = (techRes.rows ?? []).map((row) => ({
    country: row.dimensionValues?.[0]?.value ?? '(not set)',
    deviceCategory: row.dimensionValues?.[1]?.value ?? '(not set)',
    operatingSystem: row.dimensionValues?.[2]?.value ?? '(not set)',
    browser: row.dimensionValues?.[3]?.value ?? '(not set)',
    screenResolution: row.dimensionValues?.[4]?.value ?? '(not set)',
    language: row.dimensionValues?.[5]?.value ?? '(not set)',
    activeUsers: Math.round(toNumber(row.metricValues?.[0]?.value)),
    sessions: Math.round(toNumber(row.metricValues?.[1]?.value)),
    engagedSessions: Math.round(toNumber(row.metricValues?.[2]?.value)),
    screenPageViews: Math.round(toNumber(row.metricValues?.[3]?.value)),
    userEngagementDurationSec: Math.round(toNumber(row.metricValues?.[4]?.value)),
  }));

  const { countries, engaged, trafficQuality } = buildGa4TrafficQualityAnalysis(overview, techRows);

  const daily: Ga4DailyMetricRow[] = (dailyRes.rows ?? []).map((row) => ({
    date: formatGa4Date(row.dimensionValues?.[0]?.value ?? ''),
    activeUsers: Math.round(toNumber(row.metricValues?.[0]?.value)),
    sessions: Math.round(toNumber(row.metricValues?.[1]?.value)),
    screenPageViews: Math.round(toNumber(row.metricValues?.[2]?.value)),
  }));

  const topPages = parsePageRows(pagesRes);

  const channels: Ga4ChannelMetricRow[] = (channelsRes.rows ?? []).map((row) => ({
    channel: row.dimensionValues?.[0]?.value ?? '(not set)',
    sessions: Math.round(toNumber(row.metricValues?.[0]?.value)),
    activeUsers: Math.round(toNumber(row.metricValues?.[1]?.value)),
    engagedSessions: Math.round(toNumber(row.metricValues?.[2]?.value)),
  }));

  const events: Ga4EventMetricRow[] = (eventsRes.rows ?? []).map((row) => ({
    eventName: row.dimensionValues?.[0]?.value ?? '(unknown)',
    eventCount: Math.round(toNumber(row.metricValues?.[0]?.value)),
    totalUsers: Math.round(toNumber(row.metricValues?.[1]?.value)),
  }));

  const roundCustomEvents = events.filter((item) => ROUND_CUSTOM_EVENT_SET.has(item.eventName));

  return {
    propertyId,
    days,
    startDate,
    endDate,
    overview,
    korea: {
      overview: koreaOverview,
      avgEngagementPerSessionSec: koreaAvgEngagementPerSessionSec,
      topPages: koreaTopPages,
    },
    engaged,
    countries,
    trafficQuality,
    daily,
    topPages,
    channels,
    events,
    roundCustomEvents,
  };
}
