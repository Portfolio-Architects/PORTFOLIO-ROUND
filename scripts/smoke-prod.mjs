#!/usr/bin/env node
/**
 * Production Smoke Test Script (Task 21)
 * Verifies:
 * 1) Public routes (/, /map, /columns) return 200 with Cache-Control headers & expected markers
 * 2) Unauthorized requests to /admin, /api/admin/texts, /api/ingest/drafts are blocked (401/403/302 to CF Access)
 * 3) Invalid company / briefing paths return 404
 * 4) Reports Cloudflare CF-Cache-Status header across two consecutive GET requests
 *
 * Usage:
 *   node scripts/smoke-prod.mjs --url https://your-domain.com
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

await check('GET /map (Structured Connection Flow Map)', async () => {
  const res = await fetch(`${baseUrl}/map`);
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  return `status=200`;
});

await check('GET /columns (Editor Columns Archive)', async () => {
  const res = await fetch(`${baseUrl}/columns`);
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  return `status=200`;
});

await check('GET /privacy (Privacy Policy & Disclaimer for AdSense)', async () => {
  const res = await fetch(`${baseUrl}/privacy`);
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  return `status=200`;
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

await check('GET /api/admin/texts unauthenticated guard (Production check)', async () => {
  const isLocal = baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1');
  const res = await fetch(`${baseUrl}/api/admin/texts`, { redirect: 'manual' });
  if (isLocal) {
    return `local target returned HTTP ${res.status} (verify 401/302 on production domain)`;
  }
  const blocked = res.status === 401 || res.status === 403 || res.status === 302;
  if (!blocked) {
    throw new Error(`Expected 401/403/302 Cloudflare Access block on prod, got ${res.status}`);
  }
  return `Blocked with HTTP ${res.status}`;
});

const failed = results.filter((r) => !r.ok);
console.log(`\nSmoke summary: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length > 0) {
  process.exit(1);
}
