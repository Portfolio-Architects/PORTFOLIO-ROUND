import type {
  ProdMarketDataHealth,
  ProdProbeAudit,
  ProdRouteCheck,
  ProdSecurityCheck,
} from '../types.js';

const EXPECTED_SECTOR_FLOW_ITEMS = 9;
const EXPECTED_MARKET_PULSE_ITEMS = 10;
const MARKET_DATA_PERSISTENT_STALE_HOURS = 2;
const MARKET_DATA_STALE_HOURS_THRESHOLD = 24;

function computeAgeHours(isoTimestamp: unknown, nowMs: number): number | null {
  if (typeof isoTimestamp !== 'string' || !isoTimestamp.trim()) return null;
  const parsed = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsed)) return null;
  const diffHours = (nowMs - parsed) / (60 * 60 * 1000);
  if (!Number.isFinite(diffHours)) return null;
  return Number(Math.max(0, diffHours).toFixed(1));
}

function isRealMarketSnapshot(payload: Record<string, unknown>): boolean {
  const items = Array.isArray(payload.items) ? payload.items : [];
  return 'fetchedAt' in payload || 'stale' in payload || items.length > 0;
}

export function evaluateProdMarketDataHealth(
  sectorFlowRaw: unknown,
  marketPulseRaw: unknown,
  nowMs = Date.now(),
): ProdMarketDataHealth | null {
  const sfObj =
    sectorFlowRaw && typeof sectorFlowRaw === 'object' && !Array.isArray(sectorFlowRaw)
      ? (sectorFlowRaw as Record<string, unknown>)
      : null;
  const mpObj =
    marketPulseRaw && typeof marketPulseRaw === 'object' && !Array.isArray(marketPulseRaw)
      ? (marketPulseRaw as Record<string, unknown>)
      : null;

  const hasSf = Boolean(sfObj && isRealMarketSnapshot(sfObj));
  const hasMp = Boolean(mpObj && isRealMarketSnapshot(mpObj));
  if (!hasSf && !hasMp) return null;

  const warnings: string[] = [];

  const sfItems = hasSf && Array.isArray(sfObj?.items) ? sfObj.items : [];
  const sfStale = Boolean(hasSf && sfObj?.stale === true);
  const sfFetchedAt =
    hasSf && typeof sfObj?.fetchedAt === 'string' && sfObj.fetchedAt.trim()
      ? sfObj.fetchedAt
      : null;
  const sfAgeHours = hasSf ? computeAgeHours(sfFetchedAt, nowMs) : null;
  let forwardPeCount = 0;
  let trailingPeCount = 0;
  for (const rawItem of sfItems) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
    const val = (rawItem as { valuation?: { forwardPe?: unknown; trailingPe?: unknown } }).valuation;
    if (typeof val?.forwardPe === 'number' && Number.isFinite(val.forwardPe) && val.forwardPe > 0) {
      forwardPeCount += 1;
    }
    if (
      typeof val?.trailingPe === 'number' &&
      Number.isFinite(val.trailingPe) &&
      val.trailingPe > 0
    ) {
      trailingPeCount += 1;
    }
  }

  if (hasSf) {
    if (sfItems.length < EXPECTED_SECTOR_FLOW_ITEMS) {
      warnings.push(
        `sector-flow 섹터 수 부족 (${sfItems.length}/${EXPECTED_SECTOR_FLOW_ITEMS})`,
      );
    }
    if (sfStale && (sfAgeHours === null || sfAgeHours >= MARKET_DATA_PERSISTENT_STALE_HOURS)) {
      warnings.push(
        `sector-flow 스냅샷이 ${sfAgeHours ?? '?'}시간 이상 stale 상태로 고정됨 (Yahoo/SSGA 갱신 점검 필요)`,
      );
    }
    if (sfAgeHours !== null && sfAgeHours > MARKET_DATA_STALE_HOURS_THRESHOLD) {
      warnings.push(
        `sector-flow 갱신 지연 (${sfAgeHours}시간 경과, 기준 ${MARKET_DATA_STALE_HOURS_THRESHOLD}시간 이하)`,
      );
    }
    if (forwardPeCount < EXPECTED_SECTOR_FLOW_ITEMS) {
      warnings.push(
        `sector-flow Forward PER 누락 (${forwardPeCount}/${EXPECTED_SECTOR_FLOW_ITEMS}, SSGA 파싱 점검 필요)`,
      );
    }
    if (trailingPeCount < EXPECTED_SECTOR_FLOW_ITEMS) {
      warnings.push(
        `sector-flow Trailing PER 누락 (${trailingPeCount}/${EXPECTED_SECTOR_FLOW_ITEMS}, Yahoo Quote 점검 필요)`,
      );
    }
  }

  const mpItems = hasMp && Array.isArray(mpObj?.items) ? mpObj.items : [];
  const mpStale = Boolean(hasMp && mpObj?.stale === true);
  const mpFetchedAt =
    hasMp && typeof mpObj?.fetchedAt === 'string' && mpObj.fetchedAt.trim()
      ? mpObj.fetchedAt
      : null;
  const mpAgeHours = hasMp ? computeAgeHours(mpFetchedAt, nowMs) : null;

  if (hasMp) {
    if (mpItems.length < EXPECTED_MARKET_PULSE_ITEMS) {
      warnings.push(
        `market-pulse 지표 수 부족 (${mpItems.length}/${EXPECTED_MARKET_PULSE_ITEMS})`,
      );
    }
    if (mpStale && (mpAgeHours === null || mpAgeHours >= MARKET_DATA_PERSISTENT_STALE_HOURS)) {
      warnings.push(
        `market-pulse 스냅샷이 ${mpAgeHours ?? '?'}시간 이상 stale 상태로 고정됨`,
      );
    }
    if (mpAgeHours !== null && mpAgeHours > MARKET_DATA_STALE_HOURS_THRESHOLD) {
      warnings.push(
        `market-pulse 갱신 지연 (${mpAgeHours}시간 경과, 기준 ${MARKET_DATA_STALE_HOURS_THRESHOLD}시간 이하)`,
      );
    }
  }

  return {
    sectorFlowExpected: EXPECTED_SECTOR_FLOW_ITEMS,
    sectorFlowItemCount: sfItems.length,
    sectorFlowStale: sfStale,
    sectorFlowFetchedAt: sfFetchedAt,
    sectorFlowAgeHours: sfAgeHours,
    forwardPeCount,
    trailingPeCount,
    marketPulseExpected: EXPECTED_MARKET_PULSE_ITEMS,
    marketPulseItemCount: mpItems.length,
    marketPulseStale: mpStale,
    marketPulseFetchedAt: mpFetchedAt,
    marketPulseAgeHours: mpAgeHours,
    warnings,
  };
}

export interface CollectProdProbeOptions {
  offline?: boolean;
  baseUrl?: string | null;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const LIVE_SECURITY_HEADERS = [
  'strict-transport-security',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
  'x-frame-options',
] as const;

interface RouteSpec {
  path: string;
  kind: 'html' | 'xml' | 'text' | 'json';
  requireJsonLd?: boolean;
  marker?: string;
}

const PUBLIC_ROUTE_SPECS: readonly RouteSpec[] = [
  { path: '/', kind: 'html', marker: 'signature-donut' },
  { path: '/investor-life', kind: 'html', requireJsonLd: true },
  { path: '/tools', kind: 'html', requireJsonLd: true },
  { path: '/tools/us-stock-tax', kind: 'html', requireJsonLd: true },
  { path: '/tools/tax-saving-accounts', kind: 'html', requireJsonLd: true },
  { path: '/tools/dividend-tax', kind: 'html', requireJsonLd: true },
  { path: '/research', kind: 'html', requireJsonLd: true },
  { path: '/about', kind: 'html' },
  { path: '/privacy', kind: 'html' },
  { path: '/robots.txt', kind: 'text', marker: 'Disallow: /api/' },
  { path: '/sitemap.xml', kind: 'xml', marker: '<urlset' },
  { path: '/rss.xml', kind: 'xml', marker: '<rss' },
  { path: '/api/market-pulse', kind: 'json', marker: '"items"' },
  { path: '/api/sector-flow', kind: 'json', marker: '"items"' },
  {
    path: '/api/tools/ranking?tool=us-stock-tax&band=gain_10m_50m',
    kind: 'json',
    marker: '"strategies"',
  },
];

interface SecuritySpec {
  name: string;
  path: string;
  method: 'GET' | 'POST';
  expectedStatus: number;
  body?: string;
  requireNoStore?: boolean;
}

const SECURITY_SPECS: readonly SecuritySpec[] = [
  { name: 'Removed /admin returns 404', path: '/admin', method: 'GET', expectedStatus: 404 },
  {
    name: 'Removed /api/admin/texts returns 404',
    path: '/api/admin/texts',
    method: 'GET',
    expectedStatus: 404,
  },
  {
    name: 'Unlisted entity /companies/global/openai returns 404',
    path: '/companies/global/openai',
    method: 'GET',
    expectedStatus: 404,
  },
  {
    name: 'Unauthenticated POST /api/ingest/drafts returns 401',
    path: '/api/ingest/drafts',
    method: 'POST',
    expectedStatus: 401,
    body: JSON.stringify({ drafts: [] }),
    requireNoStore: true,
  },
  {
    name: 'Unauthenticated GET /api/ingest/state returns 401',
    path: '/api/ingest/state',
    method: 'GET',
    expectedStatus: 401,
    requireNoStore: true,
  },
  {
    name: 'Unauthenticated GET /api/investor-life/telemetry returns 401',
    path: '/api/investor-life/telemetry',
    method: 'GET',
    expectedStatus: 401,
    requireNoStore: true,
  },
];

const MAX_PROBE_BODY_BYTES = 2 * 1024 * 1024;

function hasLoneSurrogate(input: string): boolean {
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function sliceUtf8BytesSafe(input: string, maxBytes: number): string {
  if (typeof input !== 'string') return '';
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return '';
  const limit = Math.floor(maxBytes);
  if (Buffer.byteLength(input, 'utf-8') <= limit) return input;
  let bytes = 0;
  let endIdx = 0;
  for (const ch of input) {
    const chBytes = Buffer.byteLength(ch, 'utf-8');
    if (bytes + chBytes > limit) break;
    bytes += chBytes;
    endIdx += ch.length;
  }
  return input.slice(0, endIdx);
}

async function readProbeTextBounded(res: Response, maxBytes: number): Promise<string> {
  if (!res) return '';
  if (res.body && res.body.locked) {
    throw new Error('Response body stream is already locked');
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await res.body?.cancel().catch(() => {});
    return '';
  }
  const limit = Math.floor(maxBytes);
  if (!res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    return sliceUtf8BytesSafe(text, limit);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let received = 0;
  let result = '';
  let truncated = false;
  try {
    while (received < limit) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = limit - received;
      if (value.byteLength < remaining) {
        result += decoder.decode(value, { stream: true });
        received += value.byteLength;
      } else {
        result += decoder.decode(
          value.byteLength === remaining ? value : value.subarray(0, remaining),
          { stream: true },
        );
        received += remaining;
        truncated = true;
        break;
      }
    }
    if (truncated) {
      await reader.cancel().catch(() => {});
    }
    result += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return result;
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  if (!Array.isArray(items) || items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIdx = 0;
  const runWorker = async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx;
      nextIdx += 1;
      results[idx] = await worker(items[idx]!);
    }
  };
  const safeConcurrency =
    Number.isFinite(concurrency) && concurrency >= 1 ? Math.floor(concurrency) : 1;
  const poolSize = Math.min(safeConcurrency, items.length);
  await Promise.all(Array.from({ length: poolSize }, () => runWorker()));
  return results;
}

function inspectHtmlSeo(html: string, spec: RouteSpec): string[] {
  const issues: string[] = [];
  if (!/<html\b[^>]*\blang=["']ko["']/i.test(html)) {
    issues.push('Missing <html lang="ko">');
  }
  if (!/<title\b[^>]*>[^<]*\S[^<]*<\/title>/i.test(html)) {
    issues.push('Missing non-empty <title>');
  }
  const hasMetaDesc =
    /<meta\b[^>]*name=["']description["'][^>]*content=["'][^"']+["']/i.test(html) ||
    /<meta\b[^>]*content=["'][^"']+["'][^>]*name=["']description["']/i.test(html);
  if (!hasMetaDesc) {
    issues.push('Missing meta description');
  }
  const hasCanonical =
    /<link\b[^>]*rel=["']canonical["'][^>]*href=["']https?:\/\/[^"']+["']/i.test(html) ||
    /<link\b[^>]*href=["']https?:\/\/[^"']+["'][^>]*rel=["']canonical["']/i.test(html);
  if (!hasCanonical) {
    issues.push('Missing canonical link');
  }
  if (!/<meta\b[^>]*property=["']og:title["']/i.test(html)) {
    issues.push('Missing og:title');
  }
  if (spec.requireJsonLd && !/<script\b[^>]*type=["']application\/ld\+json["']/i.test(html)) {
    issues.push('Missing JSON-LD structured data');
  }
  if (spec.marker && !html.includes(spec.marker)) {
    issues.push(`Missing expected marker "${spec.marker}"`);
  }
  return issues;
}

export async function collectProdProbe(
  options: CollectProdProbeOptions = {},
): Promise<ProdProbeAudit> {
  const checkedAt = new Date().toISOString();
  const baseCandidate =
    typeof options.baseUrl === 'string'
      ? options.baseUrl
      : options.baseUrl === undefined
        ? (process.env.PROD_SITE_URL ?? '')
        : '';
  const rawUrl = baseCandidate.trim().replace(/\/+$/, '');

  if (options.offline || !rawUrl) {
    return {
      mode: 'offline',
      baseUrl: rawUrl || null,
      checkedAt,
      routeChecks: [],
      securityChecks: [],
      availabilityPct: null,
      avgTtfbMs: null,
      maxTtfbMs: null,
      securityHeadersPresent: [],
      securityHeadersMissing: [],
      sitemapUrlCount: null,
      issues: [],
    };
  }

  let normalizedBaseUrl: string;
  try {
    if (/\p{Cc}/u.test(rawUrl) || /\s/.test(rawUrl) || hasLoneSurrogate(rawUrl)) {
      throw new Error('Control, whitespace, or malformed surrogate characters are not allowed in baseUrl');
    }
    const parsedBase = new URL(rawUrl);
    if (parsedBase.protocol !== 'http:' && parsedBase.protocol !== 'https:') {
      throw new Error(`Unsupported scheme: ${parsedBase.protocol}`);
    }
    if (parsedBase.username || parsedBase.password) {
      throw new Error('Embedded credentials are not allowed in baseUrl');
    }
    if (!parsedBase.origin || parsedBase.origin === 'null') {
      throw new Error('Opaque origin is not allowed in baseUrl');
    }
    normalizedBaseUrl = parsedBase.origin;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const safeUrlLabel = rawUrl.replace(/\/\/[^/@\s]+@/g, '//***@');
    return {
      mode: 'live',
      baseUrl: safeUrlLabel,
      checkedAt,
      routeChecks: [],
      securityChecks: [],
      availabilityPct: 0,
      avgTtfbMs: null,
      maxTtfbMs: null,
      securityHeadersPresent: [],
      securityHeadersMissing: [...LIVE_SECURITY_HEADERS],
      sitemapUrlCount: null,
      issues: [`Invalid prod probe baseUrl "${safeUrlLabel}": ${msg}`],
    };
  }

  const fetchImpl = options.fetchFn ?? fetch;
  const rawTimeout = options.timeoutMs;
  const timeoutMs =
    typeof rawTimeout === 'number' && Number.isFinite(rawTimeout) && rawTimeout > 0
      ? Math.min(120_000, Math.max(100, Math.floor(rawTimeout)))
      : 12_000;
  const issues: string[] = [];
  let homepageChecked = false;
  let securityHeadersPresent: string[] = [];
  let securityHeadersMissing: string[] = [];
  let sitemapUrlCount: number | null = null;
  let sectorFlowPayload: unknown = null;
  let marketPulsePayload: unknown = null;

  const routeResults = await mapWithConcurrency(PUBLIC_ROUTE_SPECS, 5, async (spec) => {
    const started = Date.now();
    try {
      const res = await fetchImpl(`${normalizedBaseUrl}${spec.path}`, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept:
            spec.kind === 'json'
              ? 'application/json'
              : spec.kind === 'xml'
                ? 'application/xml,text/xml'
                : 'text/html,text/plain',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const ttfbMs = Date.now() - started;
      let bodyText = '';
      if (res.status === 200) {
        bodyText = await readProbeTextBounded(res, MAX_PROBE_BODY_BYTES);
      } else {
        await res.body?.cancel().catch(() => {});
      }
      const bytes = Buffer.byteLength(bodyText, 'utf-8');
      const seoIssues: string[] = [];

      if (res.status === 200) {
        if (spec.kind === 'html') {
          seoIssues.push(...inspectHtmlSeo(bodyText, spec));
        } else {
          if (spec.kind === 'json') {
            try {
              const parsedJson = JSON.parse(bodyText) as unknown;
              if (spec.path === '/api/sector-flow') {
                sectorFlowPayload = parsedJson;
              } else if (spec.path === '/api/market-pulse') {
                marketPulsePayload = parsedJson;
              }
            } catch {
              seoIssues.push('Invalid JSON response body');
            }
          }
          if (spec.marker && !bodyText.includes(spec.marker)) {
            seoIssues.push(`Missing expected content "${spec.marker}"`);
          }
        }

        if (spec.path === '/') {
          homepageChecked = true;
          securityHeadersPresent = LIVE_SECURITY_HEADERS.filter((h) => res.headers.has(h));
          securityHeadersMissing = LIVE_SECURITY_HEADERS.filter((h) => !res.headers.has(h));
        }
        if (spec.path === '/sitemap.xml') {
          sitemapUrlCount = (bodyText.match(/<url\b[^>]*>/gi) ?? []).length;
        }
      }

      const ok = res.status === 200 && seoIssues.length === 0;
      const issue = ok
        ? null
        : `GET ${spec.path}: status=${res.status}${seoIssues.length > 0 ? ` (${seoIssues.join('; ')})` : ''}`;

      const check: ProdRouteCheck = {
        path: spec.path,
        expectedStatus: 200,
        actualStatus: res.status,
        ok,
        ttfbMs,
        bytes,
        cacheControl: res.headers.get('cache-control'),
        cfCacheStatus: res.headers.get('cf-cache-status'),
        seoIssues,
      };
      return { check, issue };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const check: ProdRouteCheck = {
        path: spec.path,
        expectedStatus: 200,
        actualStatus: null,
        ok: false,
        ttfbMs: null,
        bytes: 0,
        cacheControl: null,
        cfCacheStatus: null,
        seoIssues: [],
        error: msg,
      };
      return { check, issue: `GET ${spec.path}: request error (${msg})` };
    }
  });

  const routeChecks = routeResults.map((r) => r.check);
  if (!homepageChecked) {
    securityHeadersMissing = [...LIVE_SECURITY_HEADERS];
  }
  for (const r of routeResults) {
    if (r.issue) issues.push(r.issue);
  }

  const securityResults = await mapWithConcurrency(SECURITY_SPECS, 5, async (spec) => {
    try {
      const res = await fetchImpl(`${normalizedBaseUrl}${spec.path}`, {
        method: spec.method,
        redirect: 'manual',
        headers: spec.body ? { 'Content-Type': 'application/json' } : undefined,
        body: spec.body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      await res.body?.cancel().catch(() => {});
      const statusOk = res.status === spec.expectedStatus;
      const cc = res.headers.get('cache-control') ?? '';
      const noStoreOk = !spec.requireNoStore || cc.toLowerCase().includes('no-store');
      const ok = statusOk && noStoreOk;
      let issue: string | null = null;
      if (!statusOk) {
        issue = `${spec.name}: expected HTTP ${spec.expectedStatus}, got HTTP ${res.status}`;
      } else if (!noStoreOk) {
        issue = `${spec.name}: missing Cache-Control no-store (got "${cc || 'none'}")`;
      }
      const check: ProdSecurityCheck = {
        name: spec.name,
        path: spec.path,
        method: spec.method,
        expectedStatus: spec.expectedStatus,
        actualStatus: res.status,
        ok,
      };
      return { check, issue };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const check: ProdSecurityCheck = {
        name: spec.name,
        path: spec.path,
        method: spec.method,
        expectedStatus: spec.expectedStatus,
        actualStatus: null,
        ok: false,
        error: msg,
      };
      return { check, issue: `${spec.name}: request error (${msg})` };
    }
  });

  const securityChecks = securityResults.map((r) => r.check);
  for (const r of securityResults) {
    if (r.issue) issues.push(r.issue);
  }

  const totalChecks = routeChecks.length + securityChecks.length;
  const passedChecks =
    routeChecks.filter((r) => r.ok).length + securityChecks.filter((s) => s.ok).length;
  const availabilityPct =
    totalChecks > 0 ? Number(((passedChecks / totalChecks) * 100).toFixed(1)) : 0;

  const ttfbs = routeChecks
    .map((r) => r.ttfbMs)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const avgTtfbMs =
    ttfbs.length > 0 ? Math.round(ttfbs.reduce((a, b) => a + b, 0) / ttfbs.length) : null;
  const maxTtfbMs = ttfbs.length > 0 ? Math.max(...ttfbs) : null;

  const marketDataHealth = evaluateProdMarketDataHealth(
    sectorFlowPayload,
    marketPulsePayload,
    Date.now(),
  );

  return {
    mode: 'live',
    baseUrl: normalizedBaseUrl,
    checkedAt,
    routeChecks,
    securityChecks,
    availabilityPct,
    avgTtfbMs,
    maxTtfbMs,
    securityHeadersPresent,
    securityHeadersMissing,
    sitemapUrlCount,
    ...(marketDataHealth ? { marketDataHealth } : {}),
    issues,
  };
}
