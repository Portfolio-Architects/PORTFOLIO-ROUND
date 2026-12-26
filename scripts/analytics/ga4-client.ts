import {
  buildGoogleAuthHeaders,
  readResponseTextBounded,
  redactSecrets,
  sliceUtf16Safe,
} from './google-auth.js';
import {
  buildGa4TrafficQualityAnalysis,
  buildNaverSearchBreakdown,
  buildOutreachBreakdown,
  classifyGa4TechRowAnomalies,
  classifyNaverSearchHost,
  classifyOutreachChannelFromHost,
  classifyOutreachChannelFromSource,
  computeKoreaHuman7dAvgDau,
  extractGa4Hostname,
  isGaIgnoreProbeLandingPage,
  isGtmProbeLandingPage,
  isSearchEngineHost,
  summarizeToolAndShareEvents,
  type Ga4AnomalyBucket,
  type Ga4AttributionMetrics,
  type Ga4BotAnomalyReason,
  type Ga4CountryMetricRow,
  type Ga4EngagedSegmentSummary,
  type Ga4EventGroupSummary,
  type Ga4NaverSearchBreakdown,
  type Ga4OutreachBreakdown,
  type Ga4OutreachChannel,
  type Ga4TechSegmentRow,
  type Ga4TrafficQualityDiagnostics,
} from './ga4-traffic-quality.js';

export {
  buildGa4TrafficQualityAnalysis,
  buildNaverSearchBreakdown,
  buildOutreachBreakdown,
  classifyGa4TechRowAnomalies,
  classifyNaverSearchHost,
  classifyOutreachChannelFromHost,
  classifyOutreachChannelFromSource,
  computeKoreaHuman7dAvgDau,
  extractGa4Hostname,
  isGaIgnoreProbeLandingPage,
  isGtmProbeLandingPage,
  isSearchEngineHost,
  summarizeToolAndShareEvents,
  type Ga4AnomalyBucket,
  type Ga4AttributionMetrics,
  type Ga4BotAnomalyReason,
  type Ga4CountryMetricRow,
  type Ga4EngagedSegmentSummary,
  type Ga4EventGroupSummary,
  type Ga4NaverSearchBreakdown,
  type Ga4OutreachBreakdown,
  type Ga4OutreachChannel,
  type Ga4TechSegmentRow,
  type Ga4TrafficQualityDiagnostics,
};

export const GA4_ADMIN_ACCOUNT_SUMMARIES_URL =
  'https://analyticsadmin.googleapis.com/v1beta/accountSummaries';
export const GA4_DATA_API_BASE_URL = 'https://analyticsdata.googleapis.com/v1beta';
const GA4_REQUEST_TIMEOUT_MS = 15_000;
const MAX_GA4_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_GA4_ERROR_BYTES = 8 * 1024;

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

export interface Ga4SourceMediumRow {
  channel: string;
  source: string;
  medium: string;
  sessions: number;
  activeUsers: number;
  engagedSessions: number;
  userEngagementDurationSec: number;
}

export type Ga4ReferrerType = 'external' | 'internal' | 'direct';

export interface Ga4KoreaReferrerRow {
  pageReferrer: string;
  landingPage: string;
  referrerType: Ga4ReferrerType;
  sessions: number;
  activeUsers: number;
  engagedSessions: number;
  userEngagementDurationSec: number;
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
  koreaDaily?: Ga4DailyMetricRow[];
  koreaHuman7dAvgDau?: number;
  topPages: Ga4PageMetricRow[];
  channels: Ga4ChannelMetricRow[];
  sources?: Ga4SourceMediumRow[];
  koreaReferrers?: Ga4KoreaReferrerRow[];
  naverSearchBreakdown?: Ga4NaverSearchBreakdown;
  outreachBreakdown?: Ga4OutreachBreakdown;
  events: Ga4EventMetricRow[];
  roundCustomEvents: Ga4EventMetricRow[];
  toolInteractionEvents?: Ga4EventGroupSummary;
  shareEvents?: Ga4EventGroupSummary;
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
  'briefing_read_depth',
  'briefing_bridge_click',
  'tool_briefing_click',
  'share',
  'share_landing',
  'share_engage',
]);

function toNumber(raw: string | undefined): number {
  if (typeof raw !== 'string' || raw.trim() === '') return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return parsed === 0 ? 0 : parsed;
}

function roundInt(val: number): number {
  const rounded = Math.round(val);
  return rounded === 0 ? 0 : rounded;
}

function roundFixed(val: number, digits: number): number {
  const rounded = Number(val.toFixed(digits));
  return rounded === 0 ? 0 : rounded;
}

function normalizePropertyId(raw: string): string {
  if (typeof raw !== 'string') {
    throw new Error('Invalid GA4 property ID: expected numeric digits (e.g. 545224328).');
  }
  const trimmed = raw.trim().replace(/^properties\//i, '');
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid GA4 property ID "${raw}": expected numeric digits (e.g. 545224328).`);
  }
  return trimmed;
}

function formatGa4Date(yyyymmdd: string): string {
  if (typeof yyyymmdd !== 'string') return '';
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
    typeof options === 'function'
      ? { fetchImpl: options }
      : options && typeof options === 'object'
        ? options
        : {};
  const fetchImpl = resolved.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchImpl(`${GA4_ADMIN_ACCOUNT_SUMMARIES_URL}?pageSize=200`, {
      method: 'GET',
      headers: buildGoogleAuthHeaders(accessToken, resolved.quotaProjectId),
      signal: AbortSignal.timeout(GA4_REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `GA4 Admin accountSummaries network error: ${sliceUtf16Safe(redactSecrets(rawMsg, [accessToken]), 300)}`,
      { cause: err },
    );
  }

  if (!res.ok) {
    const errText = await readResponseTextBounded(res, MAX_GA4_ERROR_BYTES).catch(() => '');
    throw new Error(
      `GA4 Admin accountSummaries failed (HTTP ${res.status}): ${sliceUtf16Safe(redactSecrets(errText, [accessToken]), 300)}`,
    );
  }

  const rawBody = await readResponseTextBounded(res, MAX_GA4_RESPONSE_BYTES);
  const parsed = JSON.parse(rawBody) as unknown;
  const data =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as {
          accountSummaries?: Array<{
            displayName?: string;
            propertySummaries?: Array<{
              property?: string;
              displayName?: string;
            }>;
          }>;
        })
      : {};

  const results: DiscoveredGa4Property[] = [];
  for (const account of Array.isArray(data.accountSummaries) ? data.accountSummaries : []) {
    if (!account || typeof account !== 'object') continue;
    const accountName = typeof account.displayName === 'string' && account.displayName.trim()
      ? account.displayName.trim()
      : 'Unknown Account';
    for (const prop of Array.isArray(account.propertySummaries) ? account.propertySummaries : []) {
      if (!prop || typeof prop !== 'object') continue;
      const rawProp = typeof prop.property === 'string' ? prop.property.trim() : '';
      const id = rawProp.replace(/^properties\//i, '');
      if (!/^\d+$/.test(id)) continue;
      results.push({
        propertyId: id,
        displayName:
          typeof prop.displayName === 'string' && prop.displayName.trim()
            ? prop.displayName.trim()
            : `Property ${id}`,
        accountName,
      });
    }
  }
  return results;
}

export function selectPreferredGa4Property(
  properties: ReadonlyArray<DiscoveredGa4Property>,
): DiscoveredGa4Property | null {
  if (!Array.isArray(properties) || properties.length === 0) return null;
  const valid = properties.filter((p): p is DiscoveredGa4Property => Boolean(p) && typeof p === 'object');
  if (valid.length === 0) return null;
  const preferred = valid.find((prop) =>
    /roundfolio|round/i.test(`${prop.displayName ?? ''} ${prop.accountName ?? ''}`),
  );
  return preferred ?? valid[0] ?? null;
}

export async function runGa4Report(
  accessToken: string,
  rawPropertyId: string,
  request: Ga4RunReportRequest,
  options: Ga4RequestAuthOptions | typeof fetch = {},
): Promise<Ga4RunReportResponse> {
  const resolved: Ga4RequestAuthOptions =
    typeof options === 'function'
      ? { fetchImpl: options }
      : options && typeof options === 'object'
        ? options
        : {};
  const fetchImpl = resolved.fetchImpl ?? fetch;
  const propertyId = normalizePropertyId(rawPropertyId);

  let res: Response;
  try {
    res = await fetchImpl(`${GA4_DATA_API_BASE_URL}/properties/${propertyId}:runReport`, {
      method: 'POST',
      headers: buildGoogleAuthHeaders(accessToken, resolved.quotaProjectId, 'application/json'),
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(GA4_REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `GA4 runReport network error for property ${propertyId}: ${sliceUtf16Safe(redactSecrets(rawMsg, [accessToken]), 300)}`,
      { cause: err },
    );
  }

  if (!res.ok) {
    const errText = await readResponseTextBounded(res, MAX_GA4_ERROR_BYTES).catch(() => '');
    throw new Error(
      `GA4 runReport failed for property ${propertyId} (HTTP ${res.status}): ${sliceUtf16Safe(redactSecrets(errText, [accessToken]), 300)}`,
    );
  }

  const rawBody = await readResponseTextBounded(res, MAX_GA4_RESPONSE_BYTES);
  const parsed = JSON.parse(rawBody) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }
  return parsed as Ga4RunReportResponse;
}

function safeGa4Rows(res: Ga4RunReportResponse): Ga4ReportRow[] {
  const rows = res?.rows;
  if (!Array.isArray(rows)) return [];
  return rows.filter((row): row is Ga4ReportRow => Boolean(row) && typeof row === 'object');
}

function parseOverviewRow(res: Ga4RunReportResponse): Ga4OverviewMetrics {
  const firstRow = safeGa4Rows(res)[0];
  const vals = Array.isArray(firstRow?.metricValues) ? firstRow.metricValues : [];
  return {
    activeUsers: roundInt(toNumber(vals[0]?.value)),
    sessions: roundInt(toNumber(vals[1]?.value)),
    screenPageViews: roundInt(toNumber(vals[2]?.value)),
    engagedSessions: roundInt(toNumber(vals[3]?.value)),
    engagementRate: roundFixed(toNumber(vals[4]?.value), 4),
    averageSessionDurationSec: roundFixed(toNumber(vals[5]?.value), 1),
    userEngagementDurationSec: roundInt(toNumber(vals[6]?.value)),
  };
}

function parsePageRows(res: Ga4RunReportResponse): Ga4PageMetricRow[] {
  return safeGa4Rows(res).map((row) => ({
    pagePath:
      Array.isArray(row.dimensionValues) && typeof row.dimensionValues[0]?.value === 'string'
        ? row.dimensionValues[0].value
        : '/',
    screenPageViews: roundInt(toNumber(row.metricValues?.[0]?.value)),
    activeUsers: roundInt(toNumber(row.metricValues?.[1]?.value)),
    averageSessionDurationSec: roundFixed(toNumber(row.metricValues?.[2]?.value), 1),
    engagedSessions: roundInt(toNumber(row.metricValues?.[3]?.value)),
    userEngagementDurationSec: roundInt(toNumber(row.metricValues?.[4]?.value)),
  }));
}

export function classifyGa4ReferrerType(
  rawReferrer: string | undefined,
  siteDomain = 'roundfolio.net',
): Ga4ReferrerType {
  if (typeof rawReferrer !== 'string') return 'direct';
  const trimmed = rawReferrer.trim();
  if (!trimmed || trimmed === '(not set)' || trimmed === '(direct)') return 'direct';
  const domainLower = siteDomain.trim().toLowerCase();
  try {
    const host = new URL(trimmed).hostname.toLowerCase();
    if (domainLower && (host === domainLower || host.endsWith(`.${domainLower}`))) {
      return 'internal';
    }
    return 'external';
  } catch {
    return 'external';
  }
}

function parseDailyRows(res: Ga4RunReportResponse): Ga4DailyMetricRow[] {
  return safeGa4Rows(res).map((row) => ({
    date: formatGa4Date(row.dimensionValues?.[0]?.value ?? ''),
    activeUsers: roundInt(toNumber(row.metricValues?.[0]?.value)),
    sessions: roundInt(toNumber(row.metricValues?.[1]?.value)),
    screenPageViews: roundInt(toNumber(row.metricValues?.[2]?.value)),
  }));
}

export async function collectRoundGa4Summary(options: {
  accessToken: string;
  propertyId: string;
  days?: number;
  quotaProjectId?: string;
  fetchImpl?: typeof fetch;
}): Promise<RoundGa4Summary> {
  const rawDays = options.days;
  const days =
    typeof rawDays === 'number' && Number.isFinite(rawDays)
      ? Math.max(1, Math.min(365, Math.round(rawDays)))
      : 28;
  const startDate = `${days}daysAgo`;
  const endDate = 'today';
  const dateRanges = [{ startDate, endDate }];
  const propertyId = normalizePropertyId(options.propertyId);
  const reqOpts: Ga4RequestAuthOptions = {
    quotaProjectId: options.quotaProjectId,
    fetchImpl: options.fetchImpl ?? fetch,
  };
  const query = (req: Omit<Ga4RunReportRequest, 'dateRanges'>) =>
    runGa4Report(options.accessToken, propertyId, { dateRanges, ...req }, reqOpts);
  const southKoreaFilter = {
    filter: { fieldName: 'country', stringFilter: { value: 'South Korea' } },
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
  const sourceMetrics = [
    { name: 'sessions' },
    { name: 'activeUsers' },
    { name: 'engagedSessions' },
    { name: 'userEngagementDuration' },
  ];
  const dailyMetrics = [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }];
  const dailyOrder = [
    { dimension: { dimensionName: 'date', orderType: 'ALPHANUMERIC' as const }, desc: false },
  ];
  const dailyLimit = Math.max(90, days + 2);

  const [
    overviewRes,
    dailyRes,
    koreaDailyRes,
    pagesRes,
    channelsRes,
    eventsRes,
    koreaOverviewRes,
    koreaPagesRes,
    techRes,
    sourcesRes,
    koreaReferrersRes,
  ] = await Promise.all([
    query({ metrics: overviewMetrics }),
    query({ dimensions: [{ name: 'date' }], metrics: dailyMetrics, orderBys: dailyOrder, limit: dailyLimit }),
    query({
      dimensions: [{ name: 'date' }],
      metrics: dailyMetrics,
      dimensionFilter: southKoreaFilter,
      orderBys: dailyOrder,
      limit: dailyLimit,
    }),
    query({
      dimensions: [{ name: 'pagePath' }],
      metrics: pageMetrics,
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: 15,
    }),
    query({
      dimensions: [{ name: 'sessionDefaultChannelGroup' }],
      metrics: [{ name: 'sessions' }, { name: 'activeUsers' }, { name: 'engagedSessions' }],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 10,
    }),
    query({
      dimensions: [{ name: 'eventName' }],
      metrics: [{ name: 'eventCount' }, { name: 'totalUsers' }],
      orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
      limit: 50,
    }),
    query({ metrics: overviewMetrics, dimensionFilter: southKoreaFilter }),
    query({
      dimensions: [{ name: 'pagePath' }],
      metrics: pageMetrics,
      dimensionFilter: southKoreaFilter,
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: 15,
    }),
    query({
      dimensions: [
        { name: 'country' },
        { name: 'deviceCategory' },
        { name: 'operatingSystem' },
        { name: 'browser' },
        { name: 'screenResolution' },
        { name: 'language' },
        { name: 'landingPagePlusQueryString' },
      ],
      metrics: [
        { name: 'activeUsers' },
        { name: 'sessions' },
        { name: 'engagedSessions' },
        { name: 'screenPageViews' },
        { name: 'userEngagementDuration' },
      ],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 250,
    }),
    query({
      dimensions: [
        { name: 'sessionDefaultChannelGroup' },
        { name: 'sessionSource' },
        { name: 'sessionMedium' },
      ],
      metrics: sourceMetrics,
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 25,
    }),
    query({
      dimensions: [{ name: 'pageReferrer' }, { name: 'landingPagePlusQueryString' }],
      metrics: sourceMetrics,
      dimensionFilter: southKoreaFilter,
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 30,
    }),
  ]);

  const overview = parseOverviewRow(overviewRes);
  const koreaOverview = parseOverviewRow(koreaOverviewRes);
  const koreaTopPages = parsePageRows(koreaPagesRes);
  const koreaAvgEngagementPerSessionSec =
    koreaOverview.sessions > 0
      ? roundFixed(koreaOverview.userEngagementDurationSec / koreaOverview.sessions, 1)
      : 0;

  const techRows: Ga4TechSegmentRow[] = safeGa4Rows(techRes).map((row) => ({
    country: row.dimensionValues?.[0]?.value ?? '(not set)',
    deviceCategory: row.dimensionValues?.[1]?.value ?? '(not set)',
    operatingSystem: row.dimensionValues?.[2]?.value ?? '(not set)',
    browser: row.dimensionValues?.[3]?.value ?? '(not set)',
    screenResolution: row.dimensionValues?.[4]?.value ?? '(not set)',
    language: row.dimensionValues?.[5]?.value ?? '(not set)',
    ...(typeof row.dimensionValues?.[6]?.value === 'string'
      ? { landingPage: row.dimensionValues[6].value }
      : {}),
    activeUsers: roundInt(toNumber(row.metricValues?.[0]?.value)),
    sessions: roundInt(toNumber(row.metricValues?.[1]?.value)),
    engagedSessions: roundInt(toNumber(row.metricValues?.[2]?.value)),
    screenPageViews: roundInt(toNumber(row.metricValues?.[3]?.value)),
    userEngagementDurationSec: roundInt(toNumber(row.metricValues?.[4]?.value)),
  }));

  const { countries, engaged, trafficQuality } = buildGa4TrafficQualityAnalysis(overview, techRows);
  const daily = parseDailyRows(dailyRes);
  const koreaDaily = parseDailyRows(koreaDailyRes);
  const koreaHuman7dAvgDau = computeKoreaHuman7dAvgDau({
    koreaDaily,
    koreaOverview,
    days,
    trafficQuality,
  });
  const topPages = parsePageRows(pagesRes);

  const channels: Ga4ChannelMetricRow[] = safeGa4Rows(channelsRes).map((row) => ({
    channel: row.dimensionValues?.[0]?.value ?? '(not set)',
    sessions: roundInt(toNumber(row.metricValues?.[0]?.value)),
    activeUsers: roundInt(toNumber(row.metricValues?.[1]?.value)),
    engagedSessions: roundInt(toNumber(row.metricValues?.[2]?.value)),
  }));

  const sources: Ga4SourceMediumRow[] = safeGa4Rows(sourcesRes).map((row) => ({
    channel: row.dimensionValues?.[0]?.value ?? '(not set)',
    source: row.dimensionValues?.[1]?.value ?? '(not set)',
    medium: row.dimensionValues?.[2]?.value ?? '(not set)',
    sessions: roundInt(toNumber(row.metricValues?.[0]?.value)),
    activeUsers: roundInt(toNumber(row.metricValues?.[1]?.value)),
    engagedSessions: roundInt(toNumber(row.metricValues?.[2]?.value)),
    userEngagementDurationSec: roundInt(toNumber(row.metricValues?.[3]?.value)),
  }));

  const koreaReferrers: Ga4KoreaReferrerRow[] = safeGa4Rows(koreaReferrersRes)
    .map((row) => {
      const pageReferrer = (row.dimensionValues?.[0]?.value ?? '').trim();
      const landingPage = (row.dimensionValues?.[1]?.value ?? '/').trim() || '/';
      const referrerType = classifyGa4ReferrerType(pageReferrer);
      return {
        pageReferrer,
        landingPage,
        referrerType,
        sessions: roundInt(toNumber(row.metricValues?.[0]?.value)),
        activeUsers: roundInt(toNumber(row.metricValues?.[1]?.value)),
        engagedSessions: roundInt(toNumber(row.metricValues?.[2]?.value)),
        userEngagementDurationSec: roundInt(toNumber(row.metricValues?.[3]?.value)),
      };
    })
    .filter((row) => row.referrerType !== 'direct')
    .sort((a, b) => {
      if (a.referrerType !== b.referrerType) {
        return a.referrerType === 'external' ? -1 : 1;
      }
      return b.sessions - a.sessions || a.pageReferrer.localeCompare(b.pageReferrer);
    });

  const naverSearchBreakdown = buildNaverSearchBreakdown(koreaReferrers, sources);
  const outreachBreakdown = buildOutreachBreakdown(koreaReferrers, sources);

  const events: Ga4EventMetricRow[] = safeGa4Rows(eventsRes).map((row) => ({
    eventName: row.dimensionValues?.[0]?.value ?? '(unknown)',
    eventCount: roundInt(toNumber(row.metricValues?.[0]?.value)),
    totalUsers: roundInt(toNumber(row.metricValues?.[1]?.value)),
  }));

  const roundCustomEvents = events.filter((item) => ROUND_CUSTOM_EVENT_SET.has(item.eventName));
  const { toolInteractionEvents, shareEvents } = summarizeToolAndShareEvents(roundCustomEvents);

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
    koreaDaily,
    koreaHuman7dAvgDau,
    topPages,
    channels,
    sources,
    koreaReferrers,
    naverSearchBreakdown,
    outreachBreakdown,
    events,
    roundCustomEvents,
    toolInteractionEvents,
    shareEvents,
  };
}
