export const GSC_API_BASE_URL = 'https://searchconsole.googleapis.com/webmasters/v3';

export interface DiscoveredGscSite {
  siteUrl: string;
  permissionLevel: string;
}

export interface GscQueryRequest {
  startDate: string;
  endDate: string;
  dimensions?: Array<'query' | 'page' | 'date' | 'country' | 'device'>;
  rowLimit?: number;
  type?: 'web' | 'image' | 'video' | 'news' | 'discover';
}

export interface GscAnalyticsRow {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
}

export interface GscQueryResponse {
  rows?: GscAnalyticsRow[];
  responseAggregationType?: string;
}

export interface GscMetricTotals {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscDimensionRow extends GscMetricTotals {
  key: string;
}

export interface RoundGscSummary {
  siteUrl: string;
  days: number;
  startDate: string;
  endDate: string;
  totals: GscMetricTotals;
  daily: GscDimensionRow[];
  topQueries: GscDimensionRow[];
  topPages: GscDimensionRow[];
}

export interface GscRequestAuthOptions {
  quotaProjectId?: string;
  fetchImpl?: typeof fetch;
}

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

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Search Console data lags by ~2 days; shift window end back by 2 days by default.
 */
export function computeGscDateRange(
  days: number,
  now: Date = new Date(),
): { startDate: string; endDate: string } {
  const safeDays = Math.max(1, Math.min(365, Math.round(days)));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  end.setUTCDate(end.getUTCDate() - 2);
  const start = new Date(end.getTime());
  start.setUTCDate(start.getUTCDate() - (safeDays - 1));
  return {
    startDate: formatUtcDate(start),
    endDate: formatUtcDate(end),
  };
}

function normalizeRow(row: GscAnalyticsRow): GscDimensionRow {
  return {
    key: row.keys?.[0] ?? '',
    clicks: Math.round(row.clicks ?? 0),
    impressions: Math.round(row.impressions ?? 0),
    ctr: Number((row.ctr ?? 0).toFixed(4)),
    position: Number((row.position ?? 0).toFixed(2)),
  };
}

export async function discoverSearchConsoleSites(
  accessToken: string,
  options: GscRequestAuthOptions | typeof fetch = {},
): Promise<DiscoveredGscSite[]> {
  const resolved: GscRequestAuthOptions =
    typeof options === 'function' ? { fetchImpl: options } : options;
  const fetchImpl = resolved.fetchImpl ?? fetch;

  const res = await fetchImpl(`${GSC_API_BASE_URL}/sites`, {
    method: 'GET',
    headers: buildAuthHeaders(accessToken, resolved.quotaProjectId),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Search Console sites.list failed (HTTP ${res.status}): ${errText.slice(0, 300)}`,
    );
  }

  const data = (await res.json()) as {
    siteEntry?: Array<{
      siteUrl?: string;
      permissionLevel?: string;
    }>;
  };

  return (data.siteEntry ?? [])
    .filter((entry) => typeof entry.siteUrl === 'string' && entry.siteUrl.trim().length > 0)
    .map((entry) => ({
      siteUrl: entry.siteUrl!.trim(),
      permissionLevel: entry.permissionLevel?.trim() || 'unknown',
    }));
}

export function selectPreferredGscSite(
  sites: ReadonlyArray<DiscoveredGscSite>,
  preferredDomain = 'roundfolio.net',
): DiscoveredGscSite | null {
  if (sites.length === 0) return null;
  const domainLower = preferredDomain.toLowerCase();
  const domainProp = sites.find((s) => s.siteUrl.toLowerCase() === `sc-domain:${domainLower}`);
  if (domainProp) return domainProp;
  const urlProp = sites.find((s) => s.siteUrl.toLowerCase().includes(domainLower));
  if (urlProp) return urlProp;
  return sites[0] ?? null;
}

export async function querySearchAnalytics(
  accessToken: string,
  siteUrl: string,
  request: GscQueryRequest,
  options: GscRequestAuthOptions | typeof fetch = {},
): Promise<GscQueryResponse> {
  const resolved: GscRequestAuthOptions =
    typeof options === 'function' ? { fetchImpl: options } : options;
  const fetchImpl = resolved.fetchImpl ?? fetch;
  const encodedSite = encodeURIComponent(siteUrl.trim());

  const res = await fetchImpl(`${GSC_API_BASE_URL}/sites/${encodedSite}/searchAnalytics/query`, {
    method: 'POST',
    headers: buildAuthHeaders(accessToken, resolved.quotaProjectId, 'application/json'),
    body: JSON.stringify(request),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Search Console searchAnalytics.query failed for "${siteUrl}" (HTTP ${res.status}): ${errText.slice(0, 300)}`,
    );
  }

  return (await res.json()) as GscQueryResponse;
}

export async function collectRoundGscSummary(options: {
  accessToken: string;
  siteUrl: string;
  days?: number;
  now?: Date;
  quotaProjectId?: string;
  fetchImpl?: typeof fetch;
}): Promise<RoundGscSummary> {
  const days = Math.max(1, Math.min(365, Math.round(options.days ?? 28)));
  const { startDate, endDate } = computeGscDateRange(days, options.now);
  const reqOpts: GscRequestAuthOptions = {
    quotaProjectId: options.quotaProjectId,
    fetchImpl: options.fetchImpl ?? fetch,
  };

  const [totalsRes, dailyRes, queriesRes, pagesRes] = await Promise.all([
    querySearchAnalytics(
      options.accessToken,
      options.siteUrl,
      { startDate, endDate, type: 'web' },
      reqOpts,
    ),
    querySearchAnalytics(
      options.accessToken,
      options.siteUrl,
      { startDate, endDate, dimensions: ['date'], rowLimit: 90, type: 'web' },
      reqOpts,
    ),
    querySearchAnalytics(
      options.accessToken,
      options.siteUrl,
      { startDate, endDate, dimensions: ['query'], rowLimit: 25, type: 'web' },
      reqOpts,
    ),
    querySearchAnalytics(
      options.accessToken,
      options.siteUrl,
      { startDate, endDate, dimensions: ['page'], rowLimit: 20, type: 'web' },
      reqOpts,
    ),
  ]);

  const totalRow = totalsRes.rows?.[0];
  const totals: GscMetricTotals = {
    clicks: Math.round(totalRow?.clicks ?? 0),
    impressions: Math.round(totalRow?.impressions ?? 0),
    ctr: Number((totalRow?.ctr ?? 0).toFixed(4)),
    position: Number((totalRow?.position ?? 0).toFixed(2)),
  };

  return {
    siteUrl: options.siteUrl,
    days,
    startDate,
    endDate,
    totals,
    daily: (dailyRes.rows ?? []).map(normalizeRow),
    topQueries: (queriesRes.rows ?? []).map(normalizeRow),
    topPages: (pagesRes.rows ?? []).map(normalizeRow),
  };
}
