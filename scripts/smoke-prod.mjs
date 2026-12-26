#!/usr/bin/env node
/**
 * Production Smoke Test Script — Usage: node scripts/smoke-prod.mjs --url https://roundfolio.net
 * Verifies public routes + Cycle 8 scenario/deadline/Threads parity, /admin 404, /api/ingest 401, and invalid company 404.
 */

const args = process.argv.slice(2);
const urlEqArg = args.find((arg) => arg.startsWith('--url='));
const urlFlagIdx = args.indexOf('--url');
const explicitFlagValue =
  urlFlagIdx >= 0 ? (args[urlFlagIdx + 1] && !args[urlFlagIdx + 1].startsWith('--') ? args[urlFlagIdx + 1] : '') : null;
const baseUrlRaw =
  urlEqArg !== undefined ? urlEqArg.slice('--url='.length) : explicitFlagValue !== null ? explicitFlagValue : process.env.PROD_SITE_URL || 'http://localhost:4321';

function hasLoneSurrogate(input) {
  if (typeof input !== 'string') return false;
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

let parsedBaseUrl;
try {
  const trimmed = baseUrlRaw.trim();
  if (!trimmed || /[\s\p{Cc}]/u.test(trimmed) || hasLoneSurrogate(trimmed)) {
    throw new Error('URL must not be empty or contain whitespace, control, or malformed surrogate characters');
  }
  parsedBaseUrl = new URL(trimmed);
  if (parsedBaseUrl.protocol !== 'http:' && parsedBaseUrl.protocol !== 'https:') throw new Error(`Unsupported protocol "${parsedBaseUrl.protocol}"`);
  if (!parsedBaseUrl.origin || parsedBaseUrl.origin === 'null') throw new Error('Opaque origin is not allowed in --url');
  if (parsedBaseUrl.username || parsedBaseUrl.password) throw new Error('Embedded credentials are not allowed in --url');
  if (parsedBaseUrl.search || parsedBaseUrl.hash) throw new Error('Query strings and fragments are not allowed in --url');
} catch (err) {
  const safeRaw = String(baseUrlRaw).replace(/\/\/[^/@\s]+@/g, '//***@');
  console.error(`Invalid --url value "${safeRaw}": ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
const baseUrl = `${parsedBaseUrl.origin}${parsedBaseUrl.pathname.replace(/\/+$/, '')}`;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const EXPECTED_SCENARIO_COUNT = 20;
const CYCLE8_SCENARIO_ROUTE = '/tools/scenarios/us-stock-tax-may-filing-20m';
const THREADS_PRESET_DEEPLINK = '/tools/us-stock-tax?utm_source=threads&gain=1000&loss=500&tlh=1&split=1';
const DEPENDENT_DEADLINE_CUTOFF_MS = Date.parse('2027-02-01T00:00:00+09:00');
const DIVIDEND_DEADLINE_CUTOFF_MS = Date.parse('2027-01-01T00:00:00+09:00');
const CORE_SEO_CONCURRENCY = 4;

const fetchWithTimeout = (url, init = {}) =>
  fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
const drainOrCancel = (res) => res.body?.cancel().catch(() => {});

async function readTextBounded(res, maxBytes = MAX_RESPONSE_BYTES) {
  if (!res) return '';
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await drainOrCancel(res);
    return '';
  }
  const limit = Math.floor(maxBytes);
  if (!res.body || typeof res.body.getReader !== 'function') {
    const txt = await res.text();
    if (txt.length <= limit) return txt;
    const lastCode = txt.charCodeAt(limit - 1);
    return lastCode >= 0xd800 && lastCode <= 0xdbff ? txt.slice(0, limit - 1) : txt.slice(0, limit);
  }
  if (res.body.locked) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let received = 0;
  let out = '';
  try {
    while (received < limit) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = limit - received;
      if (value.byteLength < remaining) {
        out += decoder.decode(value, { stream: true });
        received += value.byteLength;
      } else {
        out += decoder.decode(value.byteLength === remaining ? value : value.subarray(0, remaining), { stream: true });
        await reader.cancel().catch(() => {});
        break;
      }
    }
    out += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return out;
}

const CORE_SEO_ROUTES = [
  '/tools', '/tools/us-stock-tax', '/tools/tax-saving-accounts', '/tools/dividend-tax',
  '/tools/us-etf-real-cost', '/tools/productive-isa', '/tools/dependent-1m-check',
  '/tools/scenarios', '/tools/scenarios/us-stock-tax-gain-5m', '/investor-life', '/research',
];

const SITEMAP_REQUIRED_LASTMOD_ROUTES = [
  '/', '/investor-life', '/tools', '/tools/us-stock-tax', '/tools/tax-saving-accounts',
  '/tools/dividend-tax', '/tools/us-etf-real-cost', '/tools/productive-isa',
  '/tools/dependent-1m-check', '/tools/scenarios', '/tools/scenarios/us-stock-tax-gain-5m', '/research',
];

function normalizePathname(pathname) {
  const withoutQuery = String(pathname || '').split(/[?#]/, 1)[0] ?? '';
  let decoded = withoutQuery;
  try { decoded = decodeURIComponent(withoutQuery); } catch { /* malformed percent-encoding */ }
  return decoded.replace(/\/+$/, '') || '/';
}

function hasValidCanonicalLink(html, expectedPath) {
  if (typeof html !== 'string' || !html) return false;
  const expectedNorm = expectedPath ? normalizePathname(expectedPath) : null;
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel\s*=\s*["']canonical["']/i.test(tag)) continue;
    const hrefMatch = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (!hrefMatch?.[1]) continue;
    try {
      const parsed = new URL(hrefMatch[1].trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      if (expectedNorm && normalizePathname(parsed.pathname) !== expectedNorm) continue;
      return true;
    } catch { /* ignore malformed href */ }
  }
  return false;
}

function hasValidJsonLdScript(html) {
  if (typeof html !== 'string' || !html) return false;
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = (match[1] ?? '').trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && (Array.isArray(parsed) ? parsed.length > 0 : Object.keys(parsed).length > 0)) {
        return true;
      }
    } catch { /* keep scanning JSON-LD blocks */ }
  }
  return false;
}

const isFullAppHtml = (html) => /<main\b|data-tool-page-id=|tools-scenarios-index/i.test(html);

function countUniqueScenarioCards(html) {
  const slugs = new Set();
  for (const m of html.matchAll(/\bdata-scenario-card=["']([^"']+)["']/gi)) {
    const slug = (m[1] ?? '').trim();
    if (slug) slugs.add(slug);
  }
  return slugs.size;
}

async function fetchVerifiedSeoPage(routePath, expectedCanonicalPath = routePath) {
  const res = await fetchWithTimeout(`${baseUrl}${routePath}`, { redirect: 'follow' });
  if (res.status !== 200) {
    await drainOrCancel(res);
    throw new Error(`${routePath} expected 200, got ${res.status}`);
  }
  const html = await readTextBounded(res);
  if (!hasValidCanonicalLink(html, expectedCanonicalPath)) throw new Error(`${routePath} missing valid <link rel="canonical">`);
  if (!hasValidJsonLdScript(html)) throw new Error(`${routePath} missing valid JSON-LD`);
  return html;
}

const results = [];
async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
    console.log(`✅ [PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ name, ok: false, detail: err.message });
    console.error(`❌ [FAIL] ${name} — ${err.message}`);
  }
}

let homeHtml = '';
let aboutHtml = '';
let sitemapXml = '';

await check('GET / (Home Dashboard, Signature Donut & SEO JSON-LD)', async () => {
  const res = await fetchWithTimeout(`${baseUrl}/`, { redirect: 'follow' });
  if (res.status !== 200) {
    await drainOrCancel(res);
    throw new Error(`Expected 200, got ${res.status}`);
  }
  homeHtml = await readTextBounded(res);
  if (!homeHtml.includes('signature-donut')) throw new Error('Missing signature-donut marker');
  if (!hasValidCanonicalLink(homeHtml, '/')) throw new Error('Missing valid canonical link on /');
  if (!hasValidJsonLdScript(homeHtml)) throw new Error('Missing valid JSON-LD on /');
  const cc = res.headers.get('cache-control') || '';
  const cf1 = res.headers.get('cf-cache-status') || 'N/A (local)';
  const res2 = await fetchWithTimeout(`${baseUrl}/`);
  const cf2 = res2.headers.get('cf-cache-status') || 'N/A (local)';
  await drainOrCancel(res2);
  return `status=200, cache-control="${cc}", CF-Cache-Status=${cf1} -> ${cf2}`;
});

await check('Core SEO routes (6 calculators, /tools, /tools/scenarios + Cycle 8 parity, /investor-life, /research)', async () => {
  const targets = [
    ...CORE_SEO_ROUTES.map((route) => ({ route, canonical: route })),
    { route: CYCLE8_SCENARIO_ROUTE, canonical: CYCLE8_SCENARIO_ROUTE },
    { route: THREADS_PRESET_DEEPLINK, canonical: '/tools/us-stock-tax' },
  ];
  const failures = new Array(targets.length).fill(null);
  const nowMs = Date.now();
  let scenarioCountLabel = 'stub';
  let deadlineLabel = nowMs < DEPENDENT_DEADLINE_CUTOFF_MS ? 'stub' : 'expired';
  let threadsCopyLabel = 'stub';
  let nextIdx = 0;

  const runWorker = async () => {
    while (nextIdx < targets.length) {
      const idx = nextIdx;
      nextIdx += 1;
      const { route, canonical } = targets[idx];
      try {
        const html = await fetchVerifiedSeoPage(route, canonical);
        if (!isFullAppHtml(html)) continue;
        if (route === '/tools/scenarios') {
          const cardCount = countUniqueScenarioCards(html);
          scenarioCountLabel = `${cardCount}/${EXPECTED_SCENARIO_COUNT}`;
          if (cardCount < EXPECTED_SCENARIO_COUNT) failures[idx] = `/tools/scenarios listed ${cardCount}/${EXPECTED_SCENARIO_COUNT} scenarios`;
        } else if (route === '/tools/dependent-1m-check' && nowMs < DEPENDENT_DEADLINE_CUTOFF_MS) {
          if (!html.includes('tool-yearend-deadline-strip')) failures[idx] = '/tools/dependent-1m-check missing active tool-yearend-deadline-strip';
          else deadlineLabel = 'ok';
        } else if (route === '/tools/dividend-tax' && nowMs < DIVIDEND_DEADLINE_CUTOFF_MS) {
          if (!html.includes('tool-yearend-deadline-strip')) failures[idx] = '/tools/dividend-tax missing active tool-yearend-deadline-strip';
          else deadlineLabel = 'ok';
        } else if (route === THREADS_PRESET_DEEPLINK) {
          if (!html.includes('tool-social-landing-banner') || !html.includes('tool-social-landing-copy')) {
            failures[idx] = 'Threads preset deep link missing tool-social-landing-copy';
          } else {
            threadsCopyLabel = 'ok';
          }
        }
      } catch (err) {
        failures[idx] = err instanceof Error ? err.message : String(err);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CORE_SEO_CONCURRENCY, targets.length) }, () => runWorker()));
  const errors = failures.filter(Boolean);
  if (errors.length > 0) throw new Error(errors.join('; '));
  return `${CORE_SEO_ROUTES.length} core SEO routes verified (200 + canonical + JSON-LD), c8=${CYCLE8_SCENARIO_ROUTE}, scenarios=${scenarioCountLabel}, deadline=${deadlineLabel}, threads-copy=${threadsCopyLabel}`;
});

await check('GET /about (Editorial About Page)', async () => {
  aboutHtml = await fetchVerifiedSeoPage('/about');
  return 'status=200 + canonical + JSON-LD';
});

await check('GET /privacy (Privacy Policy & Disclaimer)', async () => {
  await fetchVerifiedSeoPage('/privacy');
  return 'status=200 + canonical + JSON-LD';
});

await check('GET /robots.txt, /sitemap.xml (<lastmod>), /rss.xml -> 200', async () => {
  const [robotsRes, sitemapRes, rssRes] = await Promise.all([
    fetchWithTimeout(`${baseUrl}/robots.txt`),
    fetchWithTimeout(`${baseUrl}/sitemap.xml`),
    fetchWithTimeout(`${baseUrl}/rss.xml`),
  ]);
  await drainOrCancel(robotsRes);
  if (robotsRes.status !== 200) {
    await Promise.all([drainOrCancel(sitemapRes), drainOrCancel(rssRes)]);
    throw new Error(`/robots.txt expected 200, got ${robotsRes.status}`);
  }
  if (sitemapRes.status !== 200) {
    await Promise.all([drainOrCancel(sitemapRes), drainOrCancel(rssRes)]);
    throw new Error(`/sitemap.xml expected 200, got ${sitemapRes.status}`);
  }
  sitemapXml = await readTextBounded(sitemapRes);
  for (const staticPath of SITEMAP_REQUIRED_LASTMOD_ROUTES) {
    const escaped = staticPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!new RegExp(`<loc>https?:\\/\\/[^<\\/]+${escaped}<\\/loc>\\s*<lastmod>[^<]+<\\/lastmod>`).test(sitemapXml)) {
      await drainOrCancel(rssRes);
      throw new Error(`/sitemap.xml missing <lastmod> for static route ${staticPath}`);
    }
  }
  if (rssRes.status !== 200) {
    await drainOrCancel(rssRes);
    throw new Error(`/rss.xml expected 200, got ${rssRes.status}`);
  }
  const rssXml = await readTextBounded(rssRes);
  if (!rssXml.includes('<lastBuildDate>')) throw new Error('/rss.xml missing <lastBuildDate>');
  return 'all crawler endpoints returned 200 with static <lastmod> & <lastBuildDate>';
});

await check('GET first published /briefings/[slug] (Article JSON-LD image + contextual hubs)', async () => {
  const rawLoc = sitemapXml.match(/<loc>([^<]*\/briefings\/[^<]+)<\/loc>/)?.[1];
  if (!rawLoc) return 'skipped (no published briefings in sitemap yet)';
  const slugPath = new URL(rawLoc.replace(/&amp;/g, '&')).pathname;
  const res = await fetchWithTimeout(`${baseUrl}${slugPath}`, { redirect: 'follow' });
  if (res.status !== 200) {
    await drainOrCancel(res);
    throw new Error(`${slugPath} expected 200, got ${res.status}`);
  }
  const html = await readTextBounded(res);
  if (!hasValidCanonicalLink(html)) throw new Error(`${slugPath} missing valid canonical`);
  const ldMatches = Array.from(html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  if (ldMatches.length === 0) throw new Error(`${slugPath} missing JSON-LD script`);
  let articleNode = null;
  for (const match of ldMatches) {
    let parsed;
    try { parsed = JSON.parse(match[1]); } catch { continue; }
    articleNode = parsed?.['@type'] === 'Article'
      ? parsed
      : Array.isArray(parsed?.['@graph']) ? (parsed['@graph'].find((n) => n?.['@type'] === 'Article') ?? null) : null;
    if (articleNode) break;
  }
  if (!articleNode) throw new Error(`${slugPath} expected Article JSON-LD`);
  if (!articleNode.image?.url) throw new Error(`${slugPath} missing Article image.url`);
  if (!html.includes('briefing-contextual-hubs')) throw new Error(`${slugPath} missing contextual interactive hubs section`);
  const cf1 = res.headers.get('cf-cache-status') || 'N/A (local)';
  const res2 = await fetchWithTimeout(`${baseUrl}${slugPath}`, { redirect: 'follow' });
  const cf2 = res2.headers.get('cf-cache-status') || 'N/A (local)';
  await drainOrCancel(res2);
  if (html.includes('&quot;bodyMarkdown&quot;')) throw new Error(`${slugPath} leaked raw bodyMarkdown in anonymous HTML props`);
  return `${slugPath} verified (Article + image + hubs, no raw bodyMarkdown leak, CF-Cache-Status=${cf1} -> ${cf2})`;
});

const marketDataWarnings = [];

await check('GET /api/sector-flow & /api/market-pulse (Freshness & PER Coverage)', async () => {
  const [sfRes, mpRes] = await Promise.all([
    fetchWithTimeout(`${baseUrl}/api/sector-flow`, { headers: { Accept: 'application/json' } }),
    fetchWithTimeout(`${baseUrl}/api/market-pulse`, { headers: { Accept: 'application/json' } }),
  ]);
  if (sfRes.status !== 200 || mpRes.status !== 200) {
    await Promise.all([drainOrCancel(sfRes), drainOrCancel(mpRes)]);
    throw new Error(sfRes.status !== 200 ? `/api/sector-flow expected 200, got ${sfRes.status}` : `/api/market-pulse expected 200, got ${mpRes.status}`);
  }
  const [sf, mp] = [JSON.parse(await readTextBounded(sfRes)), JSON.parse(await readTextBounded(mpRes))];
  const sfItems = Array.isArray(sf?.items) ? sf.items : [];
  const mpItems = Array.isArray(mp?.items) ? mp.items : [];
  if (sfItems.length === 0) throw new Error('/api/sector-flow returned 0 items');
  if (mpItems.length === 0) throw new Error('/api/market-pulse returned 0 items');

  const nowMs = Date.now();
  const ageHours = (iso) => {
    const ms = typeof iso === 'string' ? Date.parse(iso) : Number.NaN;
    return Number.isFinite(ms) ? Number(Math.max(0, (nowMs - ms) / 3_600_000).toFixed(1)) : null;
  };
  const [sfAgeH, mpAgeH] = [ageHours(sf?.fetchedAt), ageHours(mp?.fetchedAt)];
  const forwardPeCount = sfItems.filter((it) => typeof it?.valuation?.forwardPe === 'number' && Number.isFinite(it.valuation.forwardPe) && it.valuation.forwardPe > 0).length;
  const trailingPeCount = sfItems.filter((it) => typeof it?.valuation?.trailingPe === 'number' && Number.isFinite(it.valuation.trailingPe) && it.valuation.trailingPe > 0).length;

  if (sfItems.length < 9) marketDataWarnings.push(`sector-flow 섹터 수 부족 (${sfItems.length}/9)`);
  if (sf?.stale === true && (sfAgeH === null || sfAgeH >= 2)) marketDataWarnings.push(`sector-flow stale=true 지속 (${sfAgeH ?? '?'}h, 외부 소스 갱신 지연)`);
  if (sfAgeH !== null && sfAgeH > 24) marketDataWarnings.push(`sector-flow fetchedAt ${sfAgeH}h 경과 (>24h)`);
  if (forwardPeCount < 9) marketDataWarnings.push(`Forward PER 누락 (${forwardPeCount}/9, SSGA HTML 파싱 점검 필요)`);
  if (trailingPeCount < 9) marketDataWarnings.push(`Trailing PER 누락 (${trailingPeCount}/9, Yahoo Quote 점검 필요)`);
  if (mpItems.length < 10) marketDataWarnings.push(`market-pulse 지표 수 부족 (${mpItems.length}/10)`);
  if (mp?.stale === true && (mpAgeH === null || mpAgeH >= 2)) marketDataWarnings.push(`market-pulse stale=true 지속 (${mpAgeH ?? '?'}h)`);
  if (mpAgeH !== null && mpAgeH > 24) marketDataWarnings.push(`market-pulse fetchedAt ${mpAgeH}h 경과 (>24h)`);
  return `sectors=${sfItems.length}/9, fwdPER=${forwardPeCount}/9, ttmPER=${trailingPeCount}/9, pulse=${mpItems.length}/10, age=${sfAgeH ?? '?'}h, warnings=${marketDataWarnings.length}`;
});

await check('GET /companies/global/openai (Unlisted Contextual Entity -> 404)', async () => {
  const res = await fetchWithTimeout(`${baseUrl}/companies/global/openai`);
  await drainOrCancel(res);
  if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  return '404 properly returned';
});

await check('POST /api/ingest/drafts, POST /api/ingest/editorial-draft & GET /api/ingest/state without Bearer token -> 401', async () => {
  const specs = [
    { name: 'drafts', path: '/api/ingest/drafts', init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ drafts: [] }) } },
    { name: 'editorial-draft', path: '/api/ingest/editorial-draft', init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) } },
    { name: 'state', path: '/api/ingest/state', init: {} },
  ];
  for (const spec of specs) {
    const res = await fetchWithTimeout(`${baseUrl}${spec.path}`, { ...spec.init, redirect: 'manual' });
    await drainOrCancel(res);
    if (res.status !== 401) throw new Error(`Expected 401 on ${spec.name}, got ${res.status}`);
    if (!/no-store/i.test(res.headers.get('cache-control') || '')) throw new Error(`Expected Cache-Control: no-store on 401 ${spec.name} response`);
  }
  return '401 Unauthorized + no-store directly enforced on all three ingest endpoints';
});

await check('Removed /admin & /api/admin routes return 404 directly (no Cloudflare Access redirect)', async () => {
  for (const adminPath of ['/admin', '/admin/drafts', '/api/admin/texts']) {
    const res = await fetchWithTimeout(`${baseUrl}${adminPath}`, { redirect: 'manual' });
    await drainOrCancel(res);
    if (res.status !== 404) throw new Error(`${adminPath} expected 404, got ${res.status}`);
  }
  return 'all removed admin paths returned 404 directly';
});

const briefingMatches = sitemapXml.match(/<loc>[^<]*\/briefings\/[^<]+<\/loc>/g) ?? [];
const scenarioMatches = sitemapXml.match(/<loc>[^<]*\/tools\/scenarios\/[^<]+<\/loc>/g) ?? [];
const hasNaverMeta = /name="naver-site-verification"/i.test(homeHtml);
const hasAdsenseMeta = /name="google-adsense-account"/i.test(homeHtml);
const hasAboutEmail =
  /href=["']mailto:[^"'\s]+@[^"'\s]+["']/i.test(aboutHtml) ||
  /data-cfemail=["'][0-9a-f]{6,}["']/i.test(aboutHtml) ||
  /href=["']\/cdn-cgi\/l\/email-protection#[0-9a-f]{6,}["']/i.test(aboutHtml);
let adsTxtStatus = 'ERR';
try {
  const adsRes = await fetchWithTimeout(`${baseUrl}/ads.txt`);
  await drainOrCancel(adsRes);
  adsTxtStatus = String(adsRes.status);
} catch { /* keep ERR */ }

console.log('\nℹ️  [INFO] Search & AdSense Readiness Summary:');
console.log(`   - Published briefings in sitemap: ${briefingMatches.length} / 20편`);
console.log(`   - Published scenarios in sitemap: ${scenarioMatches.length} / ${EXPECTED_SCENARIO_COUNT}편`);
console.log(`   - naver-site-verification meta:   ${hasNaverMeta ? 'present' : 'missing'}`);
console.log(`   - /about contact mailto link:     ${hasAboutEmail ? 'present' : 'missing (D1 about.contact_email 필요)'}`);
console.log(`   - google-adsense-account meta:    ${hasAdsenseMeta ? 'present' : 'pending (신청 시 D1 ads.adsense_client 입력)'}`);
console.log(`   - /ads.txt HTTP status:           ${adsTxtStatus} (${adsTxtStatus === '200' ? 'configured' : 'pending'})`);
if (marketDataWarnings.length > 0) {
  console.warn('\n⚠️  [WARN] Market Data Freshness / PER Coverage Alerts:');
  for (const w of marketDataWarnings) console.warn(`   - ${w}`);
}

const failed = results.filter((r) => !r.ok);
console.log(`\nSmoke summary: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length > 0) process.exitCode = 1;
