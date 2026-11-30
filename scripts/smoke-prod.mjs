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
 *   node scripts/smoke-prod.mjs --url https://portfolio-trade.pages.dev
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

await check('GET / (Home Dashboard & Signature Donut)', async () => {
  const res = await fetch(`${baseUrl}/`, { redirect: 'follow' });
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  const html = await res.text();
  if (!html.includes('signature-donut')) throw new Error('Missing signature-donut marker');
  const cc = res.headers.get('cache-control') || '';
  const cf1 = res.headers.get('cf-cache-status') || 'N/A (local)';
  const res2 = await fetch(`${baseUrl}/`);
  const cf2 = res2.headers.get('cf-cache-status') || 'N/A (local)';
  return `status=200, cache-control="${cc}", CF-Cache-Status=${cf1} -> ${cf2}`;
});

await check('GET /about (Editorial About Page)', async () => {
  const res = await fetch(`${baseUrl}/about`);
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  return `status=200`;
});

await check('GET /privacy (Privacy Policy & Disclaimer)', async () => {
  const res = await fetch(`${baseUrl}/privacy`);
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  return `status=200`;
});

await check('GET /robots.txt, /sitemap.xml, /rss.xml -> 200', async () => {
  for (const path of ['/robots.txt', '/sitemap.xml', '/rss.xml']) {
    const res = await fetch(`${baseUrl}${path}`);
    if (res.status !== 200) throw new Error(`${path} expected 200, got ${res.status}`);
  }
  return `all crawler endpoints returned 200`;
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

const failed = results.filter((r) => !r.ok);
console.log(`\nSmoke summary: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length > 0) {
  process.exit(1);
}
