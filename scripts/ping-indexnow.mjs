#!/usr/bin/env node
/**
 * Lightweight post-deploy IndexNow submitter for Naver Search Advisor & Bing.
 * Reads the 32-char hex verification key from `apps/web/public/<key>.txt`,
 * discovers canonical URLs from live `/sitemap.xml` (or `--urls`), and submits
 * them to IndexNow endpoints without touching Cloudflare Worker/client bundles.
 *
 * Usage:
 *   node scripts/ping-indexnow.mjs --dry-run
 *   node scripts/ping-indexnow.mjs --site https://roundfolio.net
 *   node scripts/ping-indexnow.mjs --urls https://roundfolio.net/tools/dividend-tax
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const INDEXNOW_KEY_RE = /^[a-f0-9]{32}$/;
const DEFAULT_ENDPOINTS = [
  'https://api.indexnow.org/indexnow',
  'https://searchadvisor.naver.com/indexnow',
];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(REPO_ROOT, 'apps', 'web', 'public');

function parseArgs(argv) {
  const opts = {
    site: process.env.PROD_SITE_URL || 'https://roundfolio.net',
    key: '',
    urls: [],
    dryRun: false,
    endpoints: [...DEFAULT_ENDPOINTS],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--site' && argv[i + 1]) {
      opts.site = argv[++i];
    } else if (arg === '--key' && argv[i + 1]) {
      opts.key = argv[++i];
    } else if (arg === '--urls' && argv[i + 1]) {
      opts.urls.push(
        ...argv[++i]
          .split(',')
          .map((u) => u.trim())
          .filter(Boolean),
      );
    } else if (arg === '--endpoint' && argv[i + 1]) {
      opts.endpoints = [argv[++i]];
    }
  }
  return opts;
}

function discoverKeyFromPublicDir(publicDir) {
  const entries = fs.readdirSync(publicDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.txt')) continue;
    const stem = entry.name.slice(0, -4);
    if (!INDEXNOW_KEY_RE.test(stem)) continue;
    const body = fs.readFileSync(path.join(publicDir, entry.name), 'utf8').trim();
    if (body === stem) {
      return stem;
    }
  }
  throw new Error(`No valid 32-char hex IndexNow key file found in ${publicDir}`);
}

function extractLocUrlsFromSitemap(xml, expectedHost) {
  const urls = [];
  const seen = new Set();
  for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/gi)) {
    const raw = (match[1] || '').replace(/&amp;/g, '&').trim();
    if (!raw || seen.has(raw)) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.hostname.toLowerCase() !== expectedHost.toLowerCase()) continue;
      seen.add(raw);
      urls.push(parsed.href);
    } catch {
      // Skip malformed loc entries
    }
  }
  return urls;
}

async function fetchSitemapUrls(siteOrigin, expectedHost) {
  const sitemapUrl = `${siteOrigin}/sitemap.xml`;
  const res = await fetch(sitemapUrl, {
    headers: { Accept: 'application/xml, text/xml' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${sitemapUrl}: HTTP ${res.status}`);
  }
  const xml = await res.text();
  return extractLocUrlsFromSitemap(xml, expectedHost);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const siteUrl = new URL(opts.site);
  if (siteUrl.protocol !== 'https:' && siteUrl.protocol !== 'http:') {
    throw new Error(`Unsupported site protocol: ${siteUrl.protocol}`);
  }
  const siteOrigin = siteUrl.origin;
  const host = siteUrl.hostname;

  const key = opts.key.trim() || discoverKeyFromPublicDir(PUBLIC_DIR);
  if (!INDEXNOW_KEY_RE.test(key)) {
    throw new Error(`Invalid IndexNow key format (expected 32 lowercase hex chars): ${key}`);
  }
  const keyLocation = `${siteOrigin}/${key}.txt`;

  const urlList =
    opts.urls.length > 0
      ? opts.urls
          .map((raw) => {
            const parsed = new URL(raw, siteOrigin);
            return parsed.hostname.toLowerCase() === host.toLowerCase() ? parsed.href : null;
          })
          .filter(Boolean)
      : await fetchSitemapUrls(siteOrigin, host);

  if (urlList.length === 0) {
    throw new Error('No eligible URLs found to submit to IndexNow.');
  }

  const payload = {
    host,
    key,
    keyLocation,
    urlList: urlList.slice(0, 10_000),
  };

  if (opts.dryRun) {
    process.stdout.write(`${JSON.stringify({ dryRun: true, endpoints: opts.endpoints, payload }, null, 2)}\n`);
    return;
  }

  let succeeded = 0;
  for (const endpoint of opts.endpoints) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    const ok = res.status >= 200 && res.status < 300;
    if (ok) succeeded += 1;
    const text = (await res.text().catch(() => '')).slice(0, 200);
    process.stdout.write(
      `[indexnow] ${endpoint} -> HTTP ${res.status} (${urlList.length} URLs)${text ? ` ${text}` : ''}\n`,
    );
  }

  if (succeeded === 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  process.stderr.write(`[indexnow] Error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
