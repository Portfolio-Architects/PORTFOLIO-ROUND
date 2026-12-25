import {
  buildGoogleAuthHeaders,
  readResponseTextBounded,
  redactSecrets,
  sliceUtf16Safe,
} from './google-auth.js';

export const GSC_API_BASE_URL = 'https://searchconsole.googleapis.com/webmasters/v3';
const GSC_REQUEST_TIMEOUT_MS = 15_000;
const MAX_GSC_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_GSC_ERROR_BYTES = 8 * 1024;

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

export interface GscQueryPageRow extends GscMetricTotals {
  query: string;
  page: string;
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
  queryPages?: GscQueryPageRow[];
  devices?: GscDimensionRow[];
}

export interface GscRequestAuthOptions {
  quotaProjectId?: string;
  fetchImpl?: typeof fetch;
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
  const safeDays = Number.isFinite(days) ? Math.max(1, Math.min(365, Math.round(days))) : 28;
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const end = new Date(Date.UTC(safeNow.getUTCFullYear(), safeNow.getUTCMonth(), safeNow.getUTCDate()));
  end.setUTCDate(end.getUTCDate() - 2);
  const start = new Date(end.getTime());
  start.setUTCDate(start.getUTCDate() - (safeDays - 1));
  return {
    startDate: formatUtcDate(start),
    endDate: formatUtcDate(end),
  };
}

function safeFinite(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function normalizeRow(row: GscAnalyticsRow): GscDimensionRow {
  const safeRow = row && typeof row === 'object' ? row : {};
  const firstKey =
    Array.isArray(safeRow.keys) && typeof safeRow.keys[0] === 'string' ? safeRow.keys[0] : '';
  return {
    key: firstKey,
    clicks: Math.max(0, Math.round(safeFinite(safeRow.clicks))),
    impressions: Math.max(0, Math.round(safeFinite(safeRow.impressions))),
    ctr: Number(Math.max(0, safeFinite(safeRow.ctr)).toFixed(4)),
    position: Number(Math.max(0, safeFinite(safeRow.position)).toFixed(2)),
  };
}

function safeGscRows(res: GscQueryResponse): GscAnalyticsRow[] {
  const rows = res?.rows;
  if (!Array.isArray(rows)) return [];
  return rows.filter((r): r is GscAnalyticsRow => Boolean(r) && typeof r === 'object');
}

export async function discoverSearchConsoleSites(
  accessToken: string,
  options: GscRequestAuthOptions | typeof fetch = {},
): Promise<DiscoveredGscSite[]> {
  const resolved: GscRequestAuthOptions =
    typeof options === 'function'
      ? { fetchImpl: options }
      : options && typeof options === 'object'
        ? options
        : {};
  const fetchImpl = resolved.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchImpl(`${GSC_API_BASE_URL}/sites`, {
      method: 'GET',
      headers: buildGoogleAuthHeaders(accessToken, resolved.quotaProjectId),
      signal: AbortSignal.timeout(GSC_REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Search Console sites.list network error: ${sliceUtf16Safe(redactSecrets(rawMsg, [accessToken]), 300)}`,
      { cause: err },
    );
  }

  if (!res.ok) {
    const errText = await readResponseTextBounded(res, MAX_GSC_ERROR_BYTES).catch(() => '');
    throw new Error(
      `Search Console sites.list failed (HTTP ${res.status}): ${sliceUtf16Safe(redactSecrets(errText, [accessToken]), 300)}`,
    );
  }

  const rawBody = await readResponseTextBounded(res, MAX_GSC_RESPONSE_BYTES);
  const parsed = JSON.parse(rawBody) as unknown;
  const data =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as {
          siteEntry?: Array<{
            siteUrl?: string;
            permissionLevel?: string;
          }>;
        })
      : {};

  return (Array.isArray(data.siteEntry) ? data.siteEntry : [])
    .filter(
      (entry): entry is { siteUrl: string; permissionLevel?: string } =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof entry.siteUrl === 'string' &&
        entry.siteUrl.trim().length > 0,
    )
    .map((entry) => ({
      siteUrl: entry.siteUrl.trim(),
      permissionLevel:
        typeof entry.permissionLevel === 'string' && entry.permissionLevel.trim()
          ? entry.permissionLevel.trim()
          : 'unknown',
    }));
}

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

export function selectPreferredGscSite(
  sites: ReadonlyArray<DiscoveredGscSite>,
  preferredDomain = 'roundfolio.net',
): DiscoveredGscSite | null {
  if (!Array.isArray(sites) || sites.length === 0) return null;
  const validSites = sites.filter(
    (s): s is DiscoveredGscSite =>
      Boolean(s) && typeof s === 'object' && typeof s.siteUrl === 'string' && s.siteUrl.trim().length > 0,
  );
  if (validSites.length === 0) return null;
  const domainLower = typeof preferredDomain === 'string' ? preferredDomain.trim().toLowerCase() : '';
  if (!domainLower) return validSites[0] ?? null;
  const domainProp = validSites.find((s) => s.siteUrl.toLowerCase() === `sc-domain:${domainLower}`);
  if (domainProp) return domainProp;
  const urlProp = validSites.find((s) => {
    try {
      const host = new URL(s.siteUrl).hostname.toLowerCase();
      return host === domainLower || host.endsWith(`.${domainLower}`);
    } catch {
      return false;
    }
  });
  if (urlProp) return urlProp;
  return validSites[0] ?? null;
}

export async function querySearchAnalytics(
  accessToken: string,
  siteUrl: string,
  request: GscQueryRequest,
  options: GscRequestAuthOptions | typeof fetch = {},
): Promise<GscQueryResponse> {
  const resolved: GscRequestAuthOptions =
    typeof options === 'function'
      ? { fetchImpl: options }
      : options && typeof options === 'object'
        ? options
        : {};
  const fetchImpl = resolved.fetchImpl ?? fetch;
  const trimmedSite = typeof siteUrl === 'string' ? siteUrl.trim() : '';
  if (!trimmedSite) {
    throw new Error('Search Console siteUrl must not be empty.');
  }
  if (
    /[\s\p{Cc}]/u.test(trimmedSite) ||
    LONE_SURROGATE_RE.test(trimmedSite) ||
    trimmedSite === '.' ||
    trimmedSite === '..'
  ) {
    throw new Error(`Invalid Search Console siteUrl "${trimmedSite}".`);
  }
  const encodedSite = encodeURIComponent(trimmedSite);

  let res: Response;
  try {
    res = await fetchImpl(`${GSC_API_BASE_URL}/sites/${encodedSite}/searchAnalytics/query`, {
      method: 'POST',
      headers: buildGoogleAuthHeaders(accessToken, resolved.quotaProjectId, 'application/json'),
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(GSC_REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Search Console searchAnalytics.query network error for "${trimmedSite}": ${sliceUtf16Safe(redactSecrets(rawMsg, [accessToken]), 300)}`,
      { cause: err },
    );
  }

  if (!res.ok) {
    const errText = await readResponseTextBounded(res, MAX_GSC_ERROR_BYTES).catch(() => '');
    throw new Error(
      `Search Console searchAnalytics.query failed for "${trimmedSite}" (HTTP ${res.status}): ${sliceUtf16Safe(redactSecrets(errText, [accessToken]), 300)}`,
    );
  }

  const rawBody = await readResponseTextBounded(res, MAX_GSC_RESPONSE_BYTES);
  const parsed = JSON.parse(rawBody) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }
  return parsed as GscQueryResponse;
}

function normalizeQueryPageRow(row: GscAnalyticsRow): GscQueryPageRow | null {
  const safeRow = row && typeof row === 'object' ? row : {};
  const query =
    Array.isArray(safeRow.keys) && typeof safeRow.keys[0] === 'string' ? safeRow.keys[0].trim() : '';
  const page =
    Array.isArray(safeRow.keys) && typeof safeRow.keys[1] === 'string' ? safeRow.keys[1].trim() : '';
  if (!query || !page) return null;
  const clicks = Math.max(0, Math.round(safeFinite(safeRow.clicks)));
  const impressions = Math.max(0, Math.round(safeFinite(safeRow.impressions)));
  const ctr = Number(Math.max(0, safeFinite(safeRow.ctr)).toFixed(4));
  const position = Number(Math.max(0, safeFinite(safeRow.position)).toFixed(2));
  return {
    query,
    page,
    clicks: clicks === 0 ? 0 : clicks,
    impressions: impressions === 0 ? 0 : impressions,
    ctr: ctr === 0 ? 0 : ctr,
    position: position === 0 ? 0 : position,
  };
}

export async function collectRoundGscSummary(options: {
  accessToken: string;
  siteUrl: string;
  days?: number;
  now?: Date;
  quotaProjectId?: string;
  fetchImpl?: typeof fetch;
}): Promise<RoundGscSummary> {
  const rawDays = options.days;
  const days =
    typeof rawDays === 'number' && Number.isFinite(rawDays)
      ? Math.max(1, Math.min(365, Math.round(rawDays)))
      : 28;
  const trimmedSite = typeof options.siteUrl === 'string' ? options.siteUrl.trim() : '';
  if (!trimmedSite) {
    throw new Error('Search Console siteUrl must not be empty.');
  }
  const { startDate, endDate } = computeGscDateRange(days, options.now);
  const reqOpts: GscRequestAuthOptions = {
    quotaProjectId: options.quotaProjectId,
    fetchImpl: options.fetchImpl ?? fetch,
  };

  const [totalsRes, dailyRes, queriesRes, pagesRes, queryPagesRes, devicesRes] = await Promise.all([
    querySearchAnalytics(
      options.accessToken,
      trimmedSite,
      { startDate, endDate, type: 'web' },
      reqOpts,
    ),
    querySearchAnalytics(
      options.accessToken,
      trimmedSite,
      { startDate, endDate, dimensions: ['date'], rowLimit: Math.max(90, days), type: 'web' },
      reqOpts,
    ),
    querySearchAnalytics(
      options.accessToken,
      trimmedSite,
      { startDate, endDate, dimensions: ['query'], rowLimit: 25, type: 'web' },
      reqOpts,
    ),
    querySearchAnalytics(
      options.accessToken,
      trimmedSite,
      { startDate, endDate, dimensions: ['page'], rowLimit: 250, type: 'web' },
      reqOpts,
    ),
    querySearchAnalytics(
      options.accessToken,
      trimmedSite,
      { startDate, endDate, dimensions: ['query', 'page'], rowLimit: 250, type: 'web' },
      reqOpts,
    ),
    querySearchAnalytics(
      options.accessToken,
      trimmedSite,
      { startDate, endDate, dimensions: ['device'], rowLimit: 10, type: 'web' },
      reqOpts,
    ),
  ]);

  const totalRow = safeGscRows(totalsRes)[0];
  const totals: GscMetricTotals = {
    clicks: Math.max(0, Math.round(safeFinite(totalRow?.clicks))),
    impressions: Math.max(0, Math.round(safeFinite(totalRow?.impressions))),
    ctr: Number(Math.max(0, safeFinite(totalRow?.ctr)).toFixed(4)),
    position: Number(Math.max(0, safeFinite(totalRow?.position)).toFixed(2)),
  };

  const queryPages = safeGscRows(queryPagesRes)
    .map(normalizeQueryPageRow)
    .filter((row): row is GscQueryPageRow => row !== null)
    .sort(
      (a, b) =>
        b.impressions - a.impressions ||
        a.position - b.position ||
        a.query.localeCompare(b.query) ||
        a.page.localeCompare(b.page),
    );

  const devices = safeGscRows(devicesRes)
    .map(normalizeRow)
    .filter((row) => row.key.trim().length > 0)
    .sort((a, b) => b.impressions - a.impressions || a.key.localeCompare(b.key));

  return {
    siteUrl: trimmedSite,
    days,
    startDate,
    endDate,
    totals,
    daily: safeGscRows(dailyRes).map(normalizeRow),
    topQueries: safeGscRows(queriesRes).map(normalizeRow),
    topPages: safeGscRows(pagesRes).map(normalizeRow),
    queryPages,
    devices,
  };
}
