import type { ProdProbeAudit, ProdRouteCheck, ProdSecurityCheck } from '../types.js';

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
  },
  {
    name: 'Unauthenticated GET /api/ingest/state returns 401',
    path: '/api/ingest/state',
    method: 'GET',
    expectedStatus: 401,
  },
  {
    name: 'Unauthenticated GET /api/investor-life/telemetry returns 401',
    path: '/api/investor-life/telemetry',
    method: 'GET',
    expectedStatus: 401,
  },
];

function inspectHtmlSeo(html: string, spec: RouteSpec): string[] {
  const issues: string[] = [];
  if (!/<html\b[^>]*\blang=["']ko["']/i.test(html)) {
    issues.push('Missing <html lang="ko">');
  }
  if (!/<title>[^<]+<\/title>/i.test(html)) {
    issues.push('Missing non-empty <title>');
  }
  if (!/<meta\b[^>]*name=["']description["'][^>]*content=["'][^"']+["']/i.test(html)) {
    issues.push('Missing meta description');
  }
  if (!/<link\b[^>]*rel=["']canonical["'][^>]*href=["']https?:\/\/[^"']+["']/i.test(html)) {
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
  const rawUrl = (options.baseUrl ?? process.env.PROD_SITE_URL ?? '').trim().replace(/\/+$/, '');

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

  const fetchImpl = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? 12_000;
  const routeChecks: ProdRouteCheck[] = [];
  const securityChecks: ProdSecurityCheck[] = [];
  const issues: string[] = [];
  let securityHeadersPresent: string[] = [];
  let securityHeadersMissing: string[] = [];
  let sitemapUrlCount: number | null = null;

  for (const spec of PUBLIC_ROUTE_SPECS) {
    const started = Date.now();
    try {
      const res = await fetchImpl(`${rawUrl}${spec.path}`, {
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
      const bodyText = await res.text();
      const bytes = Buffer.byteLength(bodyText, 'utf-8');
      const seoIssues: string[] = [];

      if (res.status === 200) {
        if (spec.kind === 'html') {
          seoIssues.push(...inspectHtmlSeo(bodyText, spec));
        } else if (spec.marker && !bodyText.includes(spec.marker)) {
          seoIssues.push(`Missing expected content "${spec.marker}"`);
        }

        if (spec.path === '/') {
          securityHeadersPresent = LIVE_SECURITY_HEADERS.filter((h) => res.headers.has(h));
          securityHeadersMissing = LIVE_SECURITY_HEADERS.filter((h) => !res.headers.has(h));
        }
        if (spec.path === '/sitemap.xml') {
          sitemapUrlCount = (bodyText.match(/<url>/gi) ?? []).length;
        }
      }

      const ok = res.status === 200 && seoIssues.length === 0;
      if (!ok) {
        issues.push(
          `GET ${spec.path}: status=${res.status}${seoIssues.length > 0 ? ` (${seoIssues.join('; ')})` : ''}`,
        );
      }

      routeChecks.push({
        path: spec.path,
        expectedStatus: 200,
        actualStatus: res.status,
        ok,
        ttfbMs,
        bytes,
        cacheControl: res.headers.get('cache-control'),
        cfCacheStatus: res.headers.get('cf-cache-status'),
        seoIssues,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      issues.push(`GET ${spec.path}: request error (${msg})`);
      routeChecks.push({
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
      });
    }
  }

  for (const spec of SECURITY_SPECS) {
    try {
      const res = await fetchImpl(`${rawUrl}${spec.path}`, {
        method: spec.method,
        redirect: 'manual',
        headers: spec.body ? { 'Content-Type': 'application/json' } : undefined,
        body: spec.body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const ok = res.status === spec.expectedStatus;
      if (!ok) {
        issues.push(
          `${spec.name}: expected HTTP ${spec.expectedStatus}, got HTTP ${res.status}`,
        );
      }
      securityChecks.push({
        name: spec.name,
        path: spec.path,
        method: spec.method,
        expectedStatus: spec.expectedStatus,
        actualStatus: res.status,
        ok,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      issues.push(`${spec.name}: request error (${msg})`);
      securityChecks.push({
        name: spec.name,
        path: spec.path,
        method: spec.method,
        expectedStatus: spec.expectedStatus,
        actualStatus: null,
        ok: false,
        error: msg,
      });
    }
  }

  const totalChecks = routeChecks.length + securityChecks.length;
  const passedChecks =
    routeChecks.filter((r) => r.ok).length + securityChecks.filter((s) => s.ok).length;
  const availabilityPct =
    totalChecks > 0 ? Number(((passedChecks / totalChecks) * 100).toFixed(1)) : 0;

  const ttfbs = routeChecks
    .map((r) => r.ttfbMs)
    .filter((v): v is number => typeof v === 'number');
  const avgTtfbMs =
    ttfbs.length > 0 ? Math.round(ttfbs.reduce((a, b) => a + b, 0) / ttfbs.length) : null;
  const maxTtfbMs = ttfbs.length > 0 ? Math.max(...ttfbs) : null;

  return {
    mode: 'live',
    baseUrl: rawUrl,
    checkedAt,
    routeChecks,
    securityChecks,
    availabilityPct,
    avgTtfbMs,
    maxTtfbMs,
    securityHeadersPresent,
    securityHeadersMissing,
    sitemapUrlCount,
    issues,
  };
}
