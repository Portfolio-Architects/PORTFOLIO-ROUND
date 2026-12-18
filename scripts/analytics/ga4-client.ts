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
}

export interface Ga4PageMetricRow {
  pagePath: string;
  screenPageViews: number;
  activeUsers: number;
  averageSessionDurationSec: number;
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

  const [overviewRes, dailyRes, pagesRes, channelsRes, eventsRes] = await Promise.all([
    runGa4Report(
      options.accessToken,
      propertyId,
      {
        dateRanges: [{ startDate, endDate }],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
          { name: 'screenPageViews' },
          { name: 'engagedSessions' },
          { name: 'engagementRate' },
          { name: 'averageSessionDuration' },
        ],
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
        metrics: [
          { name: 'screenPageViews' },
          { name: 'activeUsers' },
          { name: 'averageSessionDuration' },
        ],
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
  ]);

  const overviewVals = overviewRes.rows?.[0]?.metricValues ?? [];
  const overview: Ga4OverviewMetrics = {
    activeUsers: Math.round(toNumber(overviewVals[0]?.value)),
    sessions: Math.round(toNumber(overviewVals[1]?.value)),
    screenPageViews: Math.round(toNumber(overviewVals[2]?.value)),
    engagedSessions: Math.round(toNumber(overviewVals[3]?.value)),
    engagementRate: Number(toNumber(overviewVals[4]?.value).toFixed(4)),
    averageSessionDurationSec: Number(toNumber(overviewVals[5]?.value).toFixed(1)),
  };

  const daily: Ga4DailyMetricRow[] = (dailyRes.rows ?? []).map((row) => ({
    date: formatGa4Date(row.dimensionValues?.[0]?.value ?? ''),
    activeUsers: Math.round(toNumber(row.metricValues?.[0]?.value)),
    sessions: Math.round(toNumber(row.metricValues?.[1]?.value)),
    screenPageViews: Math.round(toNumber(row.metricValues?.[2]?.value)),
  }));

  const topPages: Ga4PageMetricRow[] = (pagesRes.rows ?? []).map((row) => ({
    pagePath: row.dimensionValues?.[0]?.value ?? '/',
    screenPageViews: Math.round(toNumber(row.metricValues?.[0]?.value)),
    activeUsers: Math.round(toNumber(row.metricValues?.[1]?.value)),
    averageSessionDurationSec: Number(toNumber(row.metricValues?.[2]?.value).toFixed(1)),
  }));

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
    daily,
    topPages,
    channels,
    events,
    roundCustomEvents,
  };
}
