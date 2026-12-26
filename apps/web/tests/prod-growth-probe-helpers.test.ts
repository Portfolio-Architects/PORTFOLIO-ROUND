import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as probeMain from '../../../scripts/growth-rsi/prod-growth-probe.js';
import {
  CORE_PUBLIC_ROUTES,
  countScenarioCardsInHtml,
  CYCLE8_SCENARIO_ROUTE,
  decodeCloudflareEmailHex,
  encodeNormalizedPath,
  EXPECTED_PUBLISHED_SCENARIO_COUNT,
  extractArticleJsonLdMeta,
  extractDivInnerHtmlByMarker,
  extractPublishedSlugsFromSitemap,
  extractScenarioSlugsFromSitemap,
  hasAboutContactEmailInHtml,
  hasAboutCoreToolsCoverage,
  hasStaticLastmodInSitemap,
  hasValidCanonicalLink,
  hasValidJsonLdScript,
  normalizePathForCompare,
  normalizeProdBaseUrl,
  Q1_WAVE1_PUBLIC_ROUTES,
  REPRESENTATIVE_SCENARIO_ROUTE,
  STATIC_LASTMOD_ROUTES,
  validatePermanentRedirectLocation,
} from '../../../scripts/growth-rsi/prod-growth-probe-helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');

function encodeCloudflareEmailHex(email: string, key = 0x5a): string {
  const bytes = [key, ...Array.from(email, (ch) => ch.charCodeAt(0) ^ key)];
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function countLines(relPath: string): number {
  const raw = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
  return raw.trimEnd().split(/\r?\n/).length;
}

describe('prod-growth-probe-helpers pure extraction, validation & decomposition contracts', () => {
  it('re-exports every moved constant and helper identically from prod-growth-probe.ts', () => {
    expect(probeMain.Q1_WAVE1_PUBLIC_ROUTES).toBe(Q1_WAVE1_PUBLIC_ROUTES);
    expect(probeMain.REPRESENTATIVE_SCENARIO_ROUTE).toBe(REPRESENTATIVE_SCENARIO_ROUTE);
    expect(probeMain.CYCLE8_SCENARIO_ROUTE).toBe(CYCLE8_SCENARIO_ROUTE);
    expect(probeMain.EXPECTED_PUBLISHED_SCENARIO_COUNT).toBe(EXPECTED_PUBLISHED_SCENARIO_COUNT);
    expect(probeMain.CORE_PUBLIC_ROUTES).toBe(CORE_PUBLIC_ROUTES);
    expect(probeMain.normalizeProdBaseUrl).toBe(normalizeProdBaseUrl);
    expect(probeMain.decodeCloudflareEmailHex).toBe(decodeCloudflareEmailHex);
    expect(probeMain.hasAboutContactEmailInHtml).toBe(hasAboutContactEmailInHtml);
    expect(probeMain.hasAboutCoreToolsCoverage).toBe(hasAboutCoreToolsCoverage);
    expect(probeMain.extractPublishedSlugsFromSitemap).toBe(extractPublishedSlugsFromSitemap);
    expect(probeMain.extractScenarioSlugsFromSitemap).toBe(extractScenarioSlugsFromSitemap);
    expect(probeMain.countScenarioCardsInHtml).toBe(countScenarioCardsInHtml);
    expect(probeMain.hasStaticLastmodInSitemap).toBe(hasStaticLastmodInSitemap);
    expect(probeMain.hasValidCanonicalLink).toBe(hasValidCanonicalLink);
    expect(probeMain.hasValidJsonLdScript).toBe(hasValidJsonLdScript);
    expect(probeMain.extractArticleJsonLdMeta).toBe(extractArticleJsonLdMeta);
    expect(probeMain.extractDivInnerHtmlByMarker).toBe(extractDivInnerHtmlByMarker);
    expect(probeMain.validatePermanentRedirectLocation).toBe(validatePermanentRedirectLocation);
  });

  it('normalizes prod base URLs and paths while validating same-origin permanent redirects', () => {
    expect(normalizeProdBaseUrl()).toBe('https://roundfolio.net');
    expect(normalizeProdBaseUrl('  https://roundfolio.net/// ')).toBe('https://roundfolio.net');
    expect(normalizeProdBaseUrl('http://127.0.0.1:4321/base/')).toBe('http://127.0.0.1:4321/base');
    expect(() => normalizeProdBaseUrl('ftp://roundfolio.net')).toThrow(/Unsupported prod URL/);
    expect(() => normalizeProdBaseUrl('https://user:pass@roundfolio.net')).toThrow(/credentials/);

    expect(normalizePathForCompare('/briefings/test-slug/?utm_source=x#top')).toBe(
      '/briefings/test-slug',
    );
    expect(normalizePathForCompare('/briefings/%ED%85%8C%EC%8A%A4%ED%8A%B8/')).toBe(
      '/briefings/테스트',
    );
    expect(normalizePathForCompare('/briefings/%E0%A4%A/')).toBe('/briefings/%E0%A4%A');
    expect(normalizePathForCompare('///')).toBe('/');

    expect(encodeNormalizedPath('briefings/hello world')).toBe('/briefings/hello%20world');
    expect(encodeNormalizedPath('/briefings/테스트')).toBe('/briefings/%ED%85%8C%EC%8A%A4%ED%8A%B8');

    const reqUrl = 'https://roundfolio.net/briefings/old-slug';
    expect(
      validatePermanentRedirectLocation(
        '/briefings/new-slug?ref=301',
        reqUrl,
        'https://roundfolio.net',
        '/briefings/old-slug',
      ),
    ).toBe('/briefings/new-slug?ref=301');
    expect(
      validatePermanentRedirectLocation(
        'https://roundfolio.net/briefings/old-slug/',
        reqUrl,
        'https://roundfolio.net',
        '/briefings/old-slug',
      ),
    ).toBeNull();
    expect(
      validatePermanentRedirectLocation(
        'https://evil.example/briefings/new-slug',
        reqUrl,
        'https://roundfolio.net',
        '/briefings/old-slug',
      ),
    ).toBeNull();
    expect(
      validatePermanentRedirectLocation(
        '/briefings/new\r\nslug',
        reqUrl,
        'https://roundfolio.net',
        '/briefings/old-slug',
      ),
    ).toBeNull();
  });

  it('extracts sitemap briefing/scenario slugs, checks static lastmod, and counts scenario cards', () => {
    const sitemapXml = [
      '<?xml version="1.0" encoding="UTF-8"?><urlset>',
      ...STATIC_LASTMOD_ROUTES.map(
        (route) =>
          `<url><loc>https://roundfolio.net${route}</loc><lastmod>2026-12-26T00:00:00Z</lastmod></url>`,
      ),
      '<url><loc>https://roundfolio.net/briefings/alpha-1</loc></url>',
      '<url><loc>https://roundfolio.net/briefings/alpha-1</loc></url>',
      '<url><loc>https://roundfolio.net/briefings/%ED%95%9C%EA%B8%80&amp;slug</loc></url>',
      '<url><loc>https://roundfolio.net/tools/scenarios/us-stock-tax-gain-5m</loc></url>',
      '<url><loc>https://roundfolio.net/tools/scenarios/us-stock-tax-may-filing-20m</loc></url>',
      '<url><loc>https://roundfolio.net/tools/scenarios/us-stock-tax-gain-5m</loc></url>',
      '</urlset>',
    ].join('');

    expect(hasStaticLastmodInSitemap(sitemapXml)).toBe(true);
    expect(
      hasStaticLastmodInSitemap(
        sitemapXml.replace('<loc>https://roundfolio.net/research</loc><lastmod>2026-12-26T00:00:00Z</lastmod>', ''),
      ),
    ).toBe(false);
    expect(extractPublishedSlugsFromSitemap(sitemapXml)).toEqual(['alpha-1', '한글&slug']);
    expect(extractScenarioSlugsFromSitemap(sitemapXml)).toEqual([
      'us-stock-tax-gain-5m',
      'us-stock-tax-may-filing-20m',
    ]);

    const hubHtml = `
      <a data-scenario-card="s-1">A</a>
      <a data-scenario-card="s-2">B</a>
      <a data-scenario-card="s-1">Duplicate</a>
      <a data-scenario-card="   ">Empty</a>
    `;
    expect(countScenarioCardsInHtml(hubHtml)).toBe(2);
    expect(countScenarioCardsInHtml('')).toBe(0);
    expect(EXPECTED_PUBLISHED_SCENARIO_COUNT).toBe(20);
    expect(CORE_PUBLIC_ROUTES).toContain(CYCLE8_SCENARIO_ROUTE);
  });

  it('validates canonical links, JSON-LD scripts, Article JSON-LD metadata, About HTML, and nested divs', () => {
    expect(
      hasValidCanonicalLink(
        '<head><link rel="stylesheet" href="/a.css" /><link rel="canonical" href="https://roundfolio.net/tools/scenarios/" /></head>',
        '/tools/scenarios',
      ),
    ).toBe(true);
    expect(
      hasValidCanonicalLink(
        '<head><link rel="canonical" href="javascript:alert(1)" /></head>',
        '/tools',
      ),
    ).toBe(false);

    const mixedJsonLdHtml = `
      <script type="application/ld+json">{malformed</script>
      <script type="application/ld+json">{}</script>
      <script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":"Article","image":{"url":"https://roundfolio.net/og/test.png"},"datePublished":"2026-12-26T00:00:00Z"}]}</script>
    `;
    expect(hasValidJsonLdScript(mixedJsonLdHtml)).toBe(true);
    expect(hasValidJsonLdScript('<script type="application/ld+json">[]</script>')).toBe(false);
    expect(extractArticleJsonLdMeta(mixedJsonLdHtml)).toEqual({
      hasArticleJsonLd: true,
      hasArticleImage: true,
      publishedAt: '2026-12-26T00:00:00Z',
    });
    expect(extractArticleJsonLdMeta('<html></html>')).toEqual({
      hasArticleJsonLd: false,
      hasArticleImage: false,
      publishedAt: null,
    });

    const encodedHex = encodeCloudflareEmailHex('contact@roundfolio.net');
    expect(decodeCloudflareEmailHex(encodedHex)).toBe('contact@roundfolio.net');
    expect(decodeCloudflareEmailHex('123')).toBeNull();
    expect(hasAboutContactEmailInHtml(`<a data-cfemail="${encodedHex}">email</a>`)).toBe(true);
    expect(
      hasAboutContactEmailInHtml(`<a href="/cdn-cgi/l/email-protection#${encodedHex}">email</a>`),
    ).toBe(true);
    expect(hasAboutContactEmailInHtml('<p>No contact</p>')).toBe(false);

    const aboutHtml = `
      <nav><a href="/tools/us-stock-tax">Nav</a><a href="/investor-life">Nav2</a></nav>
      <div class="editorial-prose">
        <div><p>세금 계산기와 투자 인생 시뮬레이션을 제공합니다.</p></div>
      </div>
    `;
    expect(hasAboutCoreToolsCoverage(aboutHtml)).toBe(true);
    expect(
      hasAboutCoreToolsCoverage(
        '<nav><a href="/tools/us-stock-tax">Nav</a><a href="/investor-life">Nav2</a></nav><div class="editorial-prose"><p>소개만 있음</p></div>',
      ),
    ).toBe(false);

    const nestedHtml =
      '<div data-testid="briefing-prose-body"><div class="inner"><span>앞</span></div><p>뒤</p></div><div>외부</div>';
    expect(extractDivInnerHtmlByMarker(nestedHtml, 'data-testid="briefing-prose-body"')).toBe(
      '<div class="inner"><span>앞</span></div><p>뒤</p>',
    );
    expect(extractDivInnerHtmlByMarker(nestedHtml, 'missing-marker')).toBe('');
  });

  it('enforces pure-SSR contract on BriefingContextLinksSection and line budgets on all decomposed files', () => {
    const contextLinksSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/web/src/components/BriefingContextLinksSection.astro'),
      'utf8',
    );
    const supplementalSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'apps/web/src/components/BriefingSupplementalSections.astro'),
      'utf8',
    );

    // Pure SSR (0 KB client JS) and hairline design invariants
    expect(contextLinksSrc).not.toMatch(/<script\b/i);
    expect(contextLinksSrc).not.toMatch(/\bclient:(?:load|idle|visible|media|only)\b/);
    expect(contextLinksSrc).not.toContain('rounded-2xl');
    expect(contextLinksSrc).not.toContain('rounded-xl border-2');
    for (const marker of [
      'data-testid="parent-briefing-footer"',
      'data-testid="briefing-contextual-hubs"',
      'data-testid="related-briefings-section"',
      'data-testid="detail-research-topic-link"',
      'data-contextual-hub=',
      'data-contextual-preset=',
      'data-detail-company-chip="listed_stock"',
      'data-detail-company-chip="contextual_entity"',
    ]) {
      expect(contextLinksSrc, `BriefingContextLinksSection missing ${marker}`).toContain(marker);
    }

    // BriefingSupplementalSections delegates all 4 link variants while retaining legacy summary/card contracts
    expect(supplementalSrc).toContain("import BriefingContextLinksSection from './BriefingContextLinksSection.astro';");
    for (const variant of [
      'variant="parent-briefing"',
      'variant="contextual-hubs"',
      'variant="related-briefings"',
      'variant="company-tags"',
    ]) {
      expect(supplementalSrc, `BriefingSupplementalSections missing ${variant}`).toContain(variant);
    }

    // Strict line-budget assertions for both decomposed pairs
    expect(countLines('scripts/growth-rsi/prod-growth-probe-helpers.ts')).toBeLessThanOrEqual(320);
    expect(countLines('scripts/growth-rsi/prod-growth-probe.ts')).toBeLessThanOrEqual(560);
    expect(countLines('apps/web/src/components/BriefingContextLinksSection.astro')).toBeLessThanOrEqual(280);
    expect(countLines('apps/web/src/components/BriefingSupplementalSections.astro')).toBeLessThanOrEqual(560);
  });
});
