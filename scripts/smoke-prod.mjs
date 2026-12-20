#!/usr/bin/env node
/**
 * Production Smoke Test Script
 * Verifies:
 * 1) Public routes (/, /about, /privacy, /robots.txt, /sitemap.xml, /rss.xml) return 200
 * 2) Removed admin routes (/admin, /admin/drafts, /api/admin/texts) return 404 directly
 * 3) Unauthorized requests to /api/ingest/drafts and /api/ingest/state are blocked with 401
 * 4) Invalid company paths return 404
 *
 * Usage:
 *   node scripts/smoke-prod.mjs --url https://roundfolio.net
 */

const args = process.argv.slice(2);
const urlFlagIdx = args.indexOf('--url');
const baseUrlRaw =
  (urlFlagIdx >= 0 ? args[urlFlagIdx + 1] : null) ||
  process.env.PROD_SITE_URL ||
  'http://localhost:4321';
const baseUrl = baseUrlRaw.replace(/\/$/, '');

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
  const res = await fetch(`${baseUrl}/`, { redirect: 'follow' });
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  homeHtml = await res.text();
  if (!homeHtml.includes('signature-donut')) throw new Error('Missing signature-donut marker');
  if (!homeHtml.includes('rel="canonical"')) throw new Error('Missing canonical link on /');
  if (!homeHtml.includes('application/ld+json')) throw new Error('Missing JSON-LD on /');
  const cc = res.headers.get('cache-control') || '';
  const cf1 = res.headers.get('cf-cache-status') || 'N/A (local)';
  const res2 = await fetch(`${baseUrl}/`);
  const cf2 = res2.headers.get('cf-cache-status') || 'N/A (local)';
  return `status=200, cache-control="${cc}", CF-Cache-Status=${cf1} -> ${cf2}`;
});

await check('Core SEO routes (/tools, /tools/us-stock-tax, /tools/tax-saving-accounts, /investor-life, /research)', async () => {
  const seoRoutes = [
    '/tools',
    '/tools/us-stock-tax',
    '/tools/tax-saving-accounts',
    '/investor-life',
    '/research',
  ];
  for (const route of seoRoutes) {
    const res = await fetch(`${baseUrl}${route}`, { redirect: 'follow' });
    if (res.status !== 200) throw new Error(`${route} expected 200, got ${res.status}`);
    const html = await res.text();
    if (!html.includes('rel="canonical"')) throw new Error(`${route} missing <link rel="canonical">`);
    if (!html.includes('application/ld+json')) throw new Error(`${route} missing JSON-LD`);
  }
  return `${seoRoutes.length} core SEO routes verified (200 + canonical + JSON-LD)`;
});

await check('GET /about (Editorial About Page)', async () => {
  const res = await fetch(`${baseUrl}/about`);
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  aboutHtml = await res.text();
  if (!aboutHtml.includes('rel="canonical"')) throw new Error('/about missing canonical');
  if (!aboutHtml.includes('application/ld+json')) throw new Error('/about missing JSON-LD');
  return `status=200 + canonical + JSON-LD`;
});

await check('GET /privacy (Privacy Policy & Disclaimer)', async () => {
  const res = await fetch(`${baseUrl}/privacy`);
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  const html = await res.text();
  if (!html.includes('rel="canonical"')) throw new Error('/privacy missing canonical');
  if (!html.includes('application/ld+json')) throw new Error('/privacy missing JSON-LD');
  return `status=200 + canonical + JSON-LD`;
});

await check('GET /robots.txt, /sitemap.xml (<lastmod>), /rss.xml -> 200', async () => {
  const robotsRes = await fetch(`${baseUrl}/robots.txt`);
  if (robotsRes.status !== 200) throw new Error(`/robots.txt expected 200, got ${robotsRes.status}`);

  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
  if (sitemapRes.status !== 200) throw new Error(`/sitemap.xml expected 200, got ${sitemapRes.status}`);
  sitemapXml = await sitemapRes.text();
  for (const staticPath of [
    '/',
    '/investor-life',
    '/tools',
    '/tools/us-stock-tax',
    '/tools/tax-saving-accounts',
    '/research',
  ]) {
    const escapedPath = staticPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<loc>[^<]*${escapedPath}</loc><lastmod>[^<]+</lastmod>`);
    if (!re.test(sitemapXml)) {
      throw new Error(`/sitemap.xml missing <lastmod> for static route ${staticPath}`);
    }
  }

  const rssRes = await fetch(`${baseUrl}/rss.xml`);
  if (rssRes.status !== 200) throw new Error(`/rss.xml expected 200, got ${rssRes.status}`);
  const rssXml = await rssRes.text();
  if (!rssXml.includes('<lastBuildDate>')) throw new Error('/rss.xml missing <lastBuildDate>');

  return `all crawler endpoints returned 200 with static <lastmod> & <lastBuildDate>`;
});

await check('GET first published /briefings/[slug] (Article JSON-LD image + contextual hubs)', async () => {
  const firstLoc = sitemapXml.match(/<loc>([^<]*\/briefings\/[^<]+)<\/loc>/)?.[1];
  if (!firstLoc) {
    return 'skipped (no published briefings in sitemap yet)';
  }
  const slugPath = new URL(firstLoc).pathname;
  const res = await fetch(`${baseUrl}${slugPath}`, { redirect: 'follow' });
  if (res.status !== 200) throw new Error(`${slugPath} expected 200, got ${res.status}`);
  const html = await res.text();
  if (!html.includes('rel="canonical"')) throw new Error(`${slugPath} missing canonical`);
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!ldMatch) throw new Error(`${slugPath} missing JSON-LD script`);
  const parsed = JSON.parse(ldMatch[1]);
  if (parsed['@type'] !== 'Article') throw new Error(`${slugPath} expected Article JSON-LD`);
  if (!parsed.image?.url) throw new Error(`${slugPath} missing Article image.url`);
  if (!html.includes('briefing-contextual-hubs')) {
    throw new Error(`${slugPath} missing contextual interactive hubs section`);
  }
  return `${slugPath} verified (Article + image + contextual hubs)`;
});

await check('GET /companies/global/openai (Unlisted Contextual Entity -> 404)', async () => {
  const res = await fetch(`${baseUrl}/companies/global/openai`);
  if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  return `404 properly returned`;
});

await check('POST /api/ingest/drafts & GET /api/ingest/state without Bearer token -> 401', async () => {
  const res = await fetch(`${baseUrl}/api/ingest/drafts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ drafts: [] }),
  });
  if (res.status !== 401) throw new Error(`Expected 401 on drafts, got ${res.status}`);
  const stateRes = await fetch(`${baseUrl}/api/ingest/state`);
  if (stateRes.status !== 401) throw new Error(`Expected 401 on state, got ${stateRes.status}`);
  return `401 Unauthorized properly enforced on both ingest endpoints`;
});

await check('Removed /admin & /api/admin routes return 404 directly (no Cloudflare Access redirect)', async () => {
  for (const path of ['/admin', '/admin/drafts', '/api/admin/texts']) {
    const res = await fetch(`${baseUrl}${path}`, { redirect: 'manual' });
    if (res.status !== 404) {
      throw new Error(`${path} expected 404, got ${res.status}`);
    }
  }
  return `all removed admin paths returned 404 directly`;
});

// Informational AdSense & Search Readiness Summary (never fails pre-approval deploys)
const briefingMatches = sitemapXml.match(/<loc>[^<]*\/briefings\/[^<]+<\/loc>/g) ?? [];
const hasNaverMeta = /name="naver-site-verification"/i.test(homeHtml);
const hasAdsenseMeta = /name="google-adsense-account"/i.test(homeHtml);
const hasAboutEmail = /href="mailto:/i.test(aboutHtml);
let adsTxtStatus;
try {
  const adsRes = await fetch(`${baseUrl}/ads.txt`);
  adsTxtStatus = String(adsRes.status);
} catch {
  adsTxtStatus = 'ERR';
}

console.log('\nℹ️  [INFO] Search & AdSense Readiness Summary:');
console.log(`   - Published briefings in sitemap: ${briefingMatches.length} / 20편`);
console.log(`   - naver-site-verification meta:   ${hasNaverMeta ? 'present' : 'missing'}`);
console.log(`   - /about contact mailto link:     ${hasAboutEmail ? 'present' : 'missing (D1 about.contact_email 필요)'}`);
console.log(`   - google-adsense-account meta:    ${hasAdsenseMeta ? 'present' : 'pending (신청 시 D1 ads.adsense_client 입력)'}`);
console.log(`   - /ads.txt HTTP status:           ${adsTxtStatus} (${adsTxtStatus === '200' ? 'configured' : 'pending'})`);

const failed = results.filter((r) => !r.ok);
console.log(`\nSmoke summary: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length > 0) {
  process.exit(1);
}
