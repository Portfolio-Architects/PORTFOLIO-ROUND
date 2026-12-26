import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { APIContext } from 'astro';
import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  getScenarioCategoryMeta,
  listPublishedScenarios,
} from '../src/lib/scenarios/catalog.js';
import { ALL_STATIC_OG_ASSET_PATHS, resolveToolOgImage } from '../src/lib/share/og-meta.js';
import { escapeXml } from '../src/lib/xml.js';
import { GET as rssGet } from '../src/pages/rss.xml.js';

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB_SRC_DIR = path.join(WEB_ROOT, 'src');

function makeApiContext(db: ReturnType<typeof createSeededTestD1>, reqPath: string): APIContext {
  return {
    url: new URL(`https://roundfolio.net${reqPath}`),
    request: new Request(`https://roundfolio.net${reqPath}`),
    locals: {
      runtime: {
        env: {
          DB: db as never,
          PUBLIC_SITE_URL: 'https://roundfolio.net',
        },
      },
    } as unknown as App.Locals,
  } as unknown as APIContext;
}

interface ParsedRssItem {
  title: string;
  link: string;
  guid: string;
  pubDate: string;
  creator: string;
  category: string;
  description: string;
  enclosureUrl: string;
  enclosureType: string;
}

function parseRssItems(xml: string): ParsedRssItem[] {
  const items: ParsedRssItem[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
  for (const match of itemMatches) {
    const block = match[1] ?? '';
    const enclosureMatch = block.match(
      /<enclosure url="([^"]+)" length="0" type="([^"]+)" \/>/,
    );
    items.push({
      title: block.match(/<title>([^<]*)<\/title>/)?.[1] ?? '',
      link: block.match(/<link>([^<]*)<\/link>/)?.[1] ?? '',
      guid: block.match(/<guid isPermaLink="true">([^<]*)<\/guid>/)?.[1] ?? '',
      pubDate: block.match(/<pubDate>([^<]*)<\/pubDate>/)?.[1] ?? '',
      creator: block.match(/<dc:creator>([^<]*)<\/dc:creator>/)?.[1] ?? '',
      category: block.match(/<category>([^<]*)<\/category>/)?.[1] ?? '',
      description: block.match(/<description>([^<]*)<\/description>/)?.[1] ?? '',
      enclosureUrl: enclosureMatch?.[1] ?? '',
      enclosureType: enclosureMatch?.[2] ?? '',
    });
  }
  return items;
}

describe('RSS 20-scenario crawl discovery & /about calculator directory contracts', () => {
  it('emits all 20 published scenarios in /rss.xml with valid links, guids, calculator OG enclosures, dynamic count, and deterministic lastBuildDate', async () => {
    const scenarios = listPublishedScenarios();
    expect(scenarios).toHaveLength(20);

    const db = createSeededTestD1();
    try {
      const res1 = await rssGet(makeApiContext(db, '/rss.xml'));
      expect(res1.status).toBe(200);
      expect(res1.headers.get('Content-Type')).toContain('application/rss+xml');
      const xml1 = await res1.text();

      await new Promise((resolve) => setTimeout(resolve, 20));
      const res2 = await rssGet(makeApiContext(db, '/rss.xml'));
      expect(res2.status).toBe(200);
      const xml2 = await res2.text();

      // Zero stale hardcoded '12가지' count; dynamic scenario count reflected on /tools/scenarios hub item
      expect(xml1).not.toContain('12가지');
      expect(xml1).toContain(`${scenarios.length}가지 실전 계산 시나리오`);

      // Deterministic <lastBuildDate> anchored to top item's <pubDate> (not Date.now())
      const buildDate1 = xml1.match(/<lastBuildDate>([^<]+)<\/lastBuildDate>/)?.[1];
      const buildDate2 = xml2.match(/<lastBuildDate>([^<]+)<\/lastBuildDate>/)?.[1];
      expect(buildDate1).toBeTruthy();
      expect(buildDate1).toBe(buildDate2);

      const items = parseRssItems(xml1);
      expect(items.length).toBeGreaterThanOrEqual(scenarios.length + 8);
      expect(buildDate1).toBe(items[0]?.pubDate);

      // Unique links across entire feed & draft isolation preserved
      const uniqueLinks = new Set(items.map((item) => item.link));
      expect(uniqueLinks.size).toBe(items.length);
      expect(xml1).not.toContain('ai-rack-tdp-surge-liquid-cooling-supply-chain');

      const itemByLink = new Map(items.map((item) => [item.link, item]));
      for (const scenario of scenarios) {
        const expectedUrl = `https://roundfolio.net${scenario.canonicalPath}`;
        const item = itemByLink.get(expectedUrl);
        expect(item, `Missing RSS item for ${scenario.slug}`).toBeDefined();
        if (!item) continue;

        const categoryMeta = getScenarioCategoryMeta(scenario.category);
        const calculatorPath = scenario.calculatorHref.split(/[?#]/, 1)[0] ?? '';
        const calcOg = resolveToolOgImage(calculatorPath);
        const expectedOgPath =
          calcOg !== '/og/tools.png'
            ? calcOg
            : resolveToolOgImage(categoryMeta.primaryToolHref);

        expect(item.title).toBe(escapeXml(scenario.title));
        expect(item.link).toBe(expectedUrl);
        expect(item.guid).toBe(expectedUrl);
        expect(item.pubDate).toBe(new Date(Date.parse(scenario.asOf)).toUTCString());
        expect(item.creator).toBe('라운드');
        expect(item.category).toBe(escapeXml(categoryMeta.shortLabel));
        expect(item.description.length).toBeGreaterThan(20);
        expect(item.enclosureUrl).toBe(`https://roundfolio.net${expectedOgPath}`);
        expect(item.enclosureType).toBe('image/png');
        expect(ALL_STATIC_OG_ASSET_PATHS).toContain(expectedOgPath);
      }

      // Empty/missing DB binding still fails gracefully with 503 + Retry-After + no-store
      const outageRes = await rssGet({
        locals: {} as App.Locals,
        url: new URL('https://roundfolio.net/rss.xml'),
      } as Parameters<typeof rssGet>[0]);
      expect(outageRes.status).toBe(503);
      expect(outageRes.headers.get('Retry-After')).toBe('60');
      expect(outageRes.headers.get('Cache-Control')).toContain('no-store');
    } finally {
      db.close();
    }
  });

  it('links all 6 calculators, /tools/scenarios (dynamic count), /tools, and /research in about.astro with hairline-only zero-AI-slop markup', () => {
    const aboutSrc = fs.readFileSync(path.join(WEB_SRC_DIR, 'pages', 'about.astro'), 'utf8');

    // Dual-engine section converts plain-text routes to clean inline <a> links
    const noticeMatch = aboutSrc.match(
      /<section[\s\S]*?data-testid="about-dual-engine-notice"[\s\S]*?<\/section>/,
    );
    expect(noticeMatch).not.toBeNull();
    const noticeHtml = noticeMatch?.[0] ?? '';

    expect(noticeHtml).toContain('href="/tools"');
    expect(noticeHtml).toContain('href="/tools/scenarios"');
    expect(noticeHtml).toContain('href="/research"');
    expect(noticeHtml).not.toContain('(/tools, /tools/scenarios)');
    expect(noticeHtml).not.toContain('(/research)');
    expect(noticeHtml).toContain('data-testid="about-calculator-directory"');

    // Dynamic scenario count wired via listPublishedScenarios().length
    expect(aboutSrc).toContain('listPublishedScenarios().length');
    expect(aboutSrc).not.toContain('12가지');

    // All 6 calculators + /tools/scenarios present in directory source
    for (const toolHref of [
      '/tools/us-stock-tax',
      '/tools/tax-saving-accounts',
      '/tools/dividend-tax',
      '/tools/us-etf-real-cost',
      '/tools/productive-isa',
      '/tools/dependent-1m-check',
      '/tools/scenarios',
    ]) {
      expect(aboutSrc, `Missing calculator directory link ${toolHref}`).toContain(`'${toolHref}'`);
    }

    // Zero AI-slop callout box styling & 0 KB client JS
    for (const forbiddenClass of [
      'rounded-2xl',
      'rounded-xl',
      'rounded-full',
      'border-l-[3px]',
      'border-l-2',
      'border-l-4',
      'shadow-',
    ]) {
      expect(aboutSrc, `Forbidden AI-slop style ${forbiddenClass}`).not.toContain(forbiddenClass);
    }
    expect(aboutSrc).not.toContain('<script');
    expect(aboutSrc).not.toContain('client:');
  });
});
