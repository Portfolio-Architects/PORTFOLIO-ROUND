import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { APIContext } from 'astro';
import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  buildScenarioPageJsonLd,
  listPublishedScenarios,
} from '../src/lib/scenarios/catalog.js';
import {
  buildArticleJsonLd,
  buildCollectionPageJsonLd,
  buildInvestorLifeJsonLd,
  buildToolPageJsonLd,
} from '../src/lib/seo/json-ld.js';
import { resolveToolOgImage } from '../src/lib/share/og-meta.js';
import { GET as llmsTxtGet } from '../src/pages/llms.txt.js';
import { GET as robotsTxtGet } from '../src/pages/robots.txt.js';
import { GET as rssGet } from '../src/pages/rss.xml.js';
import { GET as sitemapGet } from '../src/pages/sitemap.xml.js';

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB_SRC_DIR = path.join(WEB_ROOT, 'src');
const WEB_PUBLIC_DIR = path.join(WEB_ROOT, 'public');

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

describe('Phase 2 technical SEO, JSON-LD enrichment, RSS completeness & 404/crawl contracts', () => {
  it('enriches tool WebApplication JSON-LD with image, browserRequirements, and featureList defaults', () => {
    const usTaxLd = buildToolPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: 'https://roundfolio.net/tools/us-stock-tax',
      name: '2026 해외주식 양도소득세 계산기 (미국주식 250만원 공제)',
      description: '설명',
      dateModified: '2026-12-25',
      faqs: [{ question: '질문', answer: '답변' }],
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 계산기', path: '/tools' },
        { name: '해외주식 양도소득세 계산기', path: '/tools/us-stock-tax' },
      ],
    });
    const graph = usTaxLd['@graph'] as Array<Record<string, unknown>>;
    const app = graph[0]!;
    expect(app['@type']).toBe('WebApplication');
    expect(app['@id']).toBe('https://roundfolio.net/tools/us-stock-tax#webapp');
    expect(app.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/og/tools-us-stock-tax.png',
      width: 1200,
      height: 630,
    });
    expect(app.browserRequirements).toBe('JavaScript 지원 최신 웹 브라우저');
    expect(Array.isArray(app.featureList)).toBe(true);
    expect((app.featureList as string[]).length).toBeGreaterThanOrEqual(3);

    const dividendLd = buildToolPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: 'https://roundfolio.net/tools/dividend-tax',
      name: '2026 배당소득세 금융소득종합과세 건보료 계산기',
      description: '설명',
      dateModified: '2026-12-25',
      faqs: [],
      breadcrumbs: [],
    });
    const divApp = (dividendLd['@graph'] as Array<Record<string, unknown>>)[0]!;
    expect(divApp.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/og/tools-dividend-tax.png',
      width: 1200,
      height: 630,
    });

    for (const [q1Path, expectedOg] of [
      ['/tools/us-etf-real-cost', '/og/tools-us-etf-real-cost.png'],
      ['/tools/productive-isa', '/og/tools-productive-isa.png'],
      ['/tools/dependent-1m-check', '/og/tools-dependent-1m-check.png'],
    ] as const) {
      const q1Ld = buildToolPageJsonLd({
        siteOrigin: 'https://roundfolio.net',
        canonicalUrl: `https://roundfolio.net${q1Path}`,
        name: `도구 ${q1Path}`,
        description: '설명',
        dateModified: '2026-12-25',
        faqs: [],
        breadcrumbs: [],
      });
      const q1App = (q1Ld['@graph'] as Array<Record<string, unknown>>)[0]!;
      expect(q1App.image, q1Path).toEqual({
        '@type': 'ImageObject',
        url: `https://roundfolio.net${expectedOg}`,
        width: 1200,
        height: 630,
      });
      expect(Array.isArray(q1App.featureList), q1Path).toBe(true);
      expect((q1App.featureList as string[]).length, q1Path).toBeGreaterThanOrEqual(4);
    }
  });

  it('deduplicates Organization @id in /investor-life JSON-LD while preserving exact @graph @type order', () => {
    const ld = buildInvestorLifeJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: 'https://roundfolio.net/investor-life',
      name: '인생 시뮬레이션 게임 투자 인생 (무료 웹 재테크 RPG)',
      description: '설명',
      dateModified: '2026-12-20',
      faqs: [{ question: '질문', answer: '답변' }],
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 인생 시뮬레이션', path: '/investor-life' },
      ],
    });
    const graph = ld['@graph'] as Array<Record<string, unknown>>;
    expect(graph.map((n) => n['@type'])).toEqual([
      'WebApplication',
      'VideoGame',
      'FAQPage',
      'BreadcrumbList',
    ]);
    const webAppPub = graph[0]!.publisher as Record<string, unknown>;
    const gamePub = graph[1]!.publisher as Record<string, unknown>;
    expect(webAppPub['@type']).toBe('Organization');
    expect(webAppPub['@id']).toBe('https://roundfolio.net/#organization');
    expect(gamePub).toEqual({ '@id': 'https://roundfolio.net/#organization' });
  });

  it('strips URL fragments from BreadcrumbList items and emits optional Article keywords & about nodes', () => {
    const article = buildArticleJsonLd({
      siteOrigin: 'https://roundfolio.net',
      articleUrl: 'https://roundfolio.net/briefings/sample-slug#top',
      headline: '샘플 글',
      description: '요약',
      brandName: '라운드',
      keywords: ['연금저축', 'ISA', '연금저축', '배당소득세'],
      aboutNames: ['삼성전기', '애플', '삼성전기'],
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 계산기', path: '/tools' },
        { name: '계산기 FAQ', path: '/tools#tools-faq' },
        { name: '샘플 글', path: '/briefings/sample-slug' },
      ],
    });
    const mainEntity = article.mainEntityOfPage as {
      '@id': string;
      breadcrumb: { itemListElement: Array<{ item: string }> };
    };
    expect(mainEntity['@id']).toBe('https://roundfolio.net/briefings/sample-slug');
    expect(mainEntity.breadcrumb.itemListElement[2]?.item).toBe('https://roundfolio.net/tools');
    expect(article.keywords).toBe('연금저축, ISA, 배당소득세');
    expect(article.about).toEqual([
      { '@type': 'Thing', name: '삼성전기' },
      { '@type': 'Thing', name: '애플' },
    ]);
  });

  it('links CollectionPage mainEntity to ItemList @id with numberOfItems', () => {
    const ld = buildCollectionPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      url: 'https://roundfolio.net/research',
      name: '산업 밸류체인 리서치와 투자 노트',
      description: '설명',
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '리서치', path: '/research' },
      ],
      items: [
        { name: '삼성전기, 애플 MLCC 단가 인하 요구 거절', path: '/briefings/semco-apple-mlcc-price-negotiation' },
        { name: '엔화 820원, 여행주 웃는데 현대차는 부담?', path: '/briefings/krw-jpy-820-travel-vs-hyundai' },
      ],
    });
    const graph = ld['@graph'] as Array<Record<string, unknown>>;
    expect(graph.map((n) => n['@type'])).toEqual(['CollectionPage', 'ItemList', 'BreadcrumbList']);
    expect(graph[0]!.mainEntity).toEqual({ '@id': 'https://roundfolio.net/research#itemlist' });
    expect(graph[1]!['@id']).toBe('https://roundfolio.net/research#itemlist');
    expect(graph[1]!.numberOfItems).toBe(2);
  });

  it('includes evergreen calculators & investor-life, dc:creator, and enclosure OG images in /rss.xml', async () => {
    const db = createSeededTestD1();
    try {
      const res = await rssGet(makeApiContext(db, '/rss.xml'));
      expect(res.status).toBe(200);
      const xml = await res.text();
      expect(xml).toContain('xmlns:dc="http://purl.org/dc/elements/1.1/"');
      expect(xml).toContain('<dc:creator>라운드</dc:creator>');
      expect(xml).toContain('<link>https://roundfolio.net/tools/us-stock-tax</link>');
      expect(xml).toContain('<link>https://roundfolio.net/tools/tax-saving-accounts</link>');
      expect(xml).toContain('<link>https://roundfolio.net/tools/dividend-tax</link>');
      expect(xml).toContain('<link>https://roundfolio.net/tools/us-etf-real-cost</link>');
      expect(xml).toContain('<link>https://roundfolio.net/tools/productive-isa</link>');
      expect(xml).toContain('<link>https://roundfolio.net/tools/dependent-1m-check</link>');
      expect(xml).toContain('<link>https://roundfolio.net/tools/scenarios</link>');
      expect(xml).toContain('<link>https://roundfolio.net/investor-life</link>');
      expect(xml).toContain(
        '<enclosure url="https://roundfolio.net/og/tools-dividend-tax.png" length="0" type="image/png" />',
      );
      expect(xml).toContain(
        '<enclosure url="https://roundfolio.net/og/tools-us-etf-real-cost.png" length="0" type="image/png" />',
      );
      expect(xml).toContain(
        '<enclosure url="https://roundfolio.net/og/tools-productive-isa.png" length="0" type="image/png" />',
      );
      expect(xml).toContain(
        '<enclosure url="https://roundfolio.net/og/tools-dependent-1m-check.png" length="0" type="image/png" />',
      );
      expect(xml).toContain(
        '<enclosure url="https://roundfolio.net/og/tools.png" length="0" type="image/png" />',
      );
    } finally {
      db.close();
    }
  });

  it('enforces BaseLayout, OpenGraphHead, 404.astro, index/research/about/tools SEO and IndexNow static contracts', () => {
    const baseLayout = fs.readFileSync(path.join(WEB_SRC_DIR, 'layouts', 'BaseLayout.astro'), 'utf8');
    expect(baseLayout).toContain('max-image-preview:large, max-snippet:-1, max-video-preview:-1');
    expect(baseLayout).toContain('trimmedTitle.includes(brandName) || trimmedTitle.length >= 40');
    expect(baseLayout).toContain('articlePublishedTime?: string;');
    expect(baseLayout).toContain('articleModifiedTime?: string;');
    expect(baseLayout).toContain('articleSection?: string;');

    const ogHead = fs.readFileSync(path.join(WEB_SRC_DIR, 'components', 'OpenGraphHead.astro'), 'utf8');
    expect(ogHead).toContain('<meta property="og:locale" content="ko_KR" />');
    expect(ogHead).toContain('article:published_time');
    expect(ogHead).toContain('article:modified_time');
    expect(ogHead).toContain('article:section');

    const page404 = fs.readFileSync(path.join(WEB_SRC_DIR, 'pages', '404.astro'), 'utf8');
    expect(page404).toContain("Astro.url.pathname.startsWith('/api/')");
    expect(page404).toContain("'Content-Type': 'application/json; charset=utf-8'");
    expect(page404).toContain('JSON.stringify({ error: \'Not Found\' })');
    expect(page404.indexOf("startsWith('/api/')")).toBeLessThan(
      page404.indexOf('getDbFromLocals(Astro.locals)'),
    );
    expect(page404).toContain('Astro.response.status = 404;');
    expect(page404).toContain('setNoStoreHeaders(Astro.response.headers)');
    expect(page404).toContain('robotsContent="noindex, nofollow"');
    expect(page404).toContain('canonicalPath="/404"');
    expect(page404).toContain('/tools/us-etf-real-cost');
    expect(page404).toContain('/tools/productive-isa');
    expect(page404).toContain('/tools/dependent-1m-check');
    expect(page404).toContain('/tools/scenarios');
    expect(page404).not.toContain('rounded-2xl');

    const homePage = fs.readFileSync(path.join(WEB_SRC_DIR, 'pages', 'index.astro'), 'utf8');
    expect(homePage).toContain('mastheadTitleAsH1={true}');
    expect(homePage).toContain("robotsContent={initialQuery ? 'noindex, follow' : undefined}");
    expect(homePage).toContain('US_STOCK_TAX_CARD_META.subtitle');
    expect(homePage).toContain('US_ETF_REAL_COST_CARD_META.subtitle');
    expect(homePage).toContain('PRODUCTIVE_ISA_CARD_META.subtitle');
    expect(homePage).toContain('DEPENDENT_1M_CHECK_CARD_META.subtitle');

    const homeDash = fs.readFileSync(path.join(WEB_SRC_DIR, 'components', 'HomeDashboard.tsx'), 'utf8');
    expect(homeDash).not.toContain('<h1');
    expect(homeDash).toContain('href="/tools#tools-faq"');
    expect(homeDash).not.toContain('href="/research?topic=guide"');

    const researchPage = fs.readFileSync(path.join(WEB_SRC_DIR, 'pages', 'research.astro'), 'utf8');
    expect(researchPage).toContain("'산업 밸류체인 리서치와 투자 노트'");
    expect(researchPage).toContain('items: researchJsonLdItems');
    expect(researchPage).toContain("robotsContent={isFilteredView ? 'noindex, follow' : undefined}");
    expect(researchPage).toContain('href="/tools/scenarios"');

    const aboutPage = fs.readFileSync(path.join(WEB_SRC_DIR, 'pages', 'about.astro'), 'utf8');
    expect(aboutPage).toContain("const aboutSeoTitle = '서비스 소개와 편집 원칙';");
    expect(aboutPage).toContain('ogImage="/og/home.png"');
    expect(aboutPage).toContain('ogImageAlt="라운드 서비스 소개와 편집 원칙"');

    const investorLifePage = fs.readFileSync(path.join(WEB_SRC_DIR, 'pages', 'investor-life.astro'), 'utf8');
    expect(investorLifePage).toContain('data-testid="life-section-jump"');
    expect(investorLifePage).toContain('id="life-guide"');
    expect(investorLifePage).toContain('id="life-faq"');
    expect(investorLifePage).toContain('id="life-related-notes"');
    expect(investorLifePage).toContain('open={idx < 2}');

    const toolsIndex = fs.readFileSync(path.join(WEB_SRC_DIR, 'pages', 'tools', 'index.astro'), 'utf8');
    expect(toolsIndex).toContain(
      "const seoTitle = '2026 주식 절세 계산기 모음 (ETF 비용, ISA, 양도세, 건보료)';",
    );
    expect(toolsIndex).toContain("path: '/tools/scenarios'");
    expect(toolsIndex).toContain('data-testid="tools-research-bridge"');
    expect(toolsIndex).toContain('href="/research"');

    const keyFiles = fs
      .readdirSync(WEB_PUBLIC_DIR)
      .filter((name) => /^[a-f0-9]{32}\.txt$/.test(name));
    expect(keyFiles).toHaveLength(1);
    const keyStem = keyFiles[0]!.slice(0, -4);
    expect(fs.readFileSync(path.join(WEB_PUBLIC_DIR, keyFiles[0]!), 'utf8').trim()).toBe(keyStem);
  });

  it('adds featureList to /investor-life WebApplication JSON-LD without altering @graph order', () => {
    const ld = buildInvestorLifeJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: 'https://roundfolio.net/investor-life',
      name: '한국 투자 인생 시뮬레이션, 세대별 자산 격차와 은퇴 체험',
      description: '설명',
      dateModified: '2026-12-25',
      faqs: [{ question: '질문', answer: '답변' }],
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 인생 시뮬레이션', path: '/investor-life' },
      ],
    });
    const graph = ld['@graph'] as Array<Record<string, unknown>>;
    expect(graph.map((n) => n['@type'])).toEqual([
      'WebApplication',
      'VideoGame',
      'FAQPage',
      'BreadcrumbList',
    ]);
    const webApp = graph[0]!;
    expect(Array.isArray(webApp.featureList)).toBe(true);
    expect((webApp.featureList as string[]).length).toBeGreaterThanOrEqual(3);
  });

  it('serves live D1-backed /llms.txt, explicit AI/Naver robots.txt, and Google Image Sitemap <image:image> entries', async () => {
    const robotsRes = await robotsTxtGet(makeApiContext(null as never, '/robots.txt'));
    expect(robotsRes.status).toBe(200);
    const robotsText = await robotsRes.text();
    for (const agent of [
      'User-agent: Googlebot',
      'User-agent: Yeti',
      'User-agent: Bingbot',
      'User-agent: OAI-SearchBot',
      'User-agent: ChatGPT-User',
      'User-agent: PerplexityBot',
      'User-agent: Claude-SearchBot',
      'User-agent: *',
      'Sitemap: https://roundfolio.net/sitemap.xml',
    ]) {
      expect(robotsText).toContain(agent);
    }
    expect(robotsText.match(/Disallow: \/api\//g)?.length).toBe(2);

    const db = createSeededTestD1();
    try {
      const llmsRes = await llmsTxtGet(makeApiContext(db, '/llms.txt'));
      expect(llmsRes.status).toBe(200);
      expect(llmsRes.headers.get('Content-Type')).toContain('text/plain');
      expect(llmsRes.headers.get('CDN-Cache-Control')).toContain('max-age=1800');
      const llmsText = await llmsRes.text();
      expect(llmsText).toContain('# 라운드 (Round)');
      expect(llmsText).toContain('https://roundfolio.net/tools/us-stock-tax');
      expect(llmsText).toContain('https://roundfolio.net/tools/tax-saving-accounts');
      expect(llmsText).toContain('https://roundfolio.net/tools/dividend-tax');
      expect(llmsText).toContain('https://roundfolio.net/tools/us-etf-real-cost');
      expect(llmsText).toContain('https://roundfolio.net/tools/productive-isa');
      expect(llmsText).toContain('https://roundfolio.net/tools/dependent-1m-check');
      expect(llmsText).toContain('https://roundfolio.net/tools/scenarios');
      expect(llmsText).toContain('https://roundfolio.net/tools/scenarios/us-stock-tax-gain-10m');
      expect(llmsText).toContain('https://roundfolio.net/investor-life');
      expect(llmsText).toContain('https://roundfolio.net/briefings/');
      expect(llmsText).toContain('https://roundfolio.net/sitemap.xml');

      const llmsOutage = await llmsTxtGet({
        url: new URL('https://roundfolio.net/llms.txt'),
        request: new Request('https://roundfolio.net/llms.txt'),
        locals: {} as App.Locals,
      } as unknown as APIContext);
      expect(llmsOutage.status).toBe(503);
      expect(llmsOutage.headers.get('Retry-After')).toBe('60');
      expect(llmsOutage.headers.get('Cache-Control')).toContain('no-store');

      const sitemapRes = await sitemapGet(makeApiContext(db, '/sitemap.xml'));
      expect(sitemapRes.status).toBe(200);
      const sitemapXml = await sitemapRes.text();
      expect(sitemapXml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
      expect(sitemapXml).toContain(
        '<image:image><image:loc>https://roundfolio.net/og/tools-dividend-tax.png</image:loc><image:title>배당소득세 건보료 계산기</image:title></image:image>',
      );
      expect(sitemapXml).toContain(
        '<image:image><image:loc>https://roundfolio.net/og/investor-life.png</image:loc><image:title>투자 인생 시뮬레이션</image:title></image:image>',
      );
      expect(sitemapXml).toMatch(
        /<loc>https:\/\/roundfolio\.net\/tools\/dividend-tax<\/loc><lastmod>[^<]+<\/lastmod><priority>0\.9<\/priority><image:image>/,
      );
      expect(sitemapXml).toContain(
        '<loc>https://roundfolio.net/tools/us-etf-real-cost</loc>',
      );
      expect(sitemapXml).toMatch(
        /<loc>https:\/\/roundfolio\.net\/tools\/us-etf-real-cost<\/loc><lastmod>[^<]+<\/lastmod><priority>0\.9<\/priority><image:image><image:loc>https:\/\/roundfolio\.net\/og\/tools-us-etf-real-cost\.png<\/image:loc>/,
      );
      expect(sitemapXml).toMatch(
        /<loc>https:\/\/roundfolio\.net\/tools\/productive-isa<\/loc><lastmod>[^<]+<\/lastmod><priority>0\.9<\/priority><image:image><image:loc>https:\/\/roundfolio\.net\/og\/tools-productive-isa\.png<\/image:loc>/,
      );
      expect(sitemapXml).toMatch(
        /<loc>https:\/\/roundfolio\.net\/tools\/dependent-1m-check<\/loc><lastmod>[^<]+<\/lastmod><priority>0\.9<\/priority><image:image><image:loc>https:\/\/roundfolio\.net\/og\/tools-dependent-1m-check\.png<\/image:loc>/,
      );
      expect(sitemapXml).toContain('<loc>https://roundfolio.net/tools/scenarios</loc>');
      expect(sitemapXml).toContain(
        '<loc>https://roundfolio.net/tools/scenarios/us-stock-tax-gain-10m</loc>',
      );
    } finally {
      db.close();
    }
  });

  it('verifies all 6 calculator OG PNGs exist (1200x630 PNG), are wired in all 6 .astro pages, and appear in /sitemap.xml', async () => {
    const calculatorOgContracts = [
      { slug: 'us-stock-tax', ogPath: '/og/tools-us-stock-tax.png' },
      { slug: 'tax-saving-accounts', ogPath: '/og/tools-tax-saving-accounts.png' },
      { slug: 'dividend-tax', ogPath: '/og/tools-dividend-tax.png' },
      { slug: 'us-etf-real-cost', ogPath: '/og/tools-us-etf-real-cost.png' },
      { slug: 'productive-isa', ogPath: '/og/tools-productive-isa.png' },
      { slug: 'dependent-1m-check', ogPath: '/og/tools-dependent-1m-check.png' },
    ] as const;

    const db = createSeededTestD1();
    try {
      const sitemapRes = await sitemapGet(makeApiContext(db, '/sitemap.xml'));
      expect(sitemapRes.status).toBe(200);
      const sitemapXml = await sitemapRes.text();

      for (const { slug, ogPath } of calculatorOgContracts) {
        const pngFile = path.join(WEB_PUBLIC_DIR, ogPath.replace(/^\/+/, ''));
        expect(fs.existsSync(pngFile), `${ogPath} must exist on disk`).toBe(true);
        const buf = fs.readFileSync(pngFile);
        expect(buf.length, `${ogPath} byte size`).toBeGreaterThan(1000);
        expect(buf.subarray(0, 8).toString('hex'), `${ogPath} PNG magic`).toBe(
          '89504e470d0a1a0a',
        );
        expect(buf.readUInt32BE(16), `${ogPath} width`).toBe(1200);
        expect(buf.readUInt32BE(20), `${ogPath} height`).toBe(630);

        const astroSource = fs.readFileSync(
          path.join(WEB_SRC_DIR, 'pages', 'tools', `${slug}.astro`),
          'utf8',
        );
        expect(astroSource, `${slug}.astro ogImage wiring`).toContain(ogPath);

        const escapedLoc = `https://roundfolio\\.net/tools/${slug}`;
        const escapedImg = `https://roundfolio\\.net${ogPath.replace(/\./g, '\\.')}`;
        expect(sitemapXml, `${slug} sitemap image tag`).toMatch(
          new RegExp(
            `<loc>${escapedLoc}</loc><lastmod>[^<]+</lastmod><priority>0\\.9</priority><image:image><image:loc>${escapedImg}</image:loc>`,
          ),
        );
      }
    } finally {
      db.close();
    }
  });

  it('resolves parent-calculator dedicated OG images on scenarios/[slug].astro and emits 12-item ItemList JSON-LD on scenarios/index.astro', () => {
    const scenarios = listPublishedScenarios();
    expect(scenarios).toHaveLength(12);

    // 1. scenarios/[slug].astro resolves parent calculator dedicated OG image via resolveToolOgImage instead of generic /og/tools.png
    const slugPageSrc = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'pages', 'tools', 'scenarios', '[slug].astro'),
      'utf8',
    );
    expect(slugPageSrc).toContain('resolveToolOgImage');
    expect(slugPageSrc).toContain('ogImage={ogImage}');
    expect(slugPageSrc).not.toContain('ogImage="/og/tools.png"');
    expect(slugPageSrc).toContain("scenario.calculatorHref.split(/[?#]/, 1)[0]");

    for (const scenario of scenarios) {
      const parentToolPath = scenario.calculatorHref.split(/[?#]/, 1)[0] ?? '';
      const resolvedOg = resolveToolOgImage(parentToolPath);
      expect(resolvedOg, `${scenario.slug} must use parent calculator OG image`).not.toBe('/og/tools.png');
      expect(resolvedOg, `${scenario.slug} OG path format`).toMatch(/^\/og\/tools-[a-z0-9-]+\.png$/);

      const pngFile = path.join(WEB_PUBLIC_DIR, resolvedOg.replace(/^\/+/, ''));
      expect(fs.existsSync(pngFile), `${resolvedOg} for ${scenario.slug} must exist`).toBe(true);
      const buf = fs.readFileSync(pngFile);
      expect(buf.readUInt32BE(16), `${resolvedOg} width`).toBe(1200);
      expect(buf.readUInt32BE(20), `${resolvedOg} height`).toBe(630);

      // Verify single WebPage + FAQPage + BreadcrumbList graph with zero duplicate schema types
      const ld = buildScenarioPageJsonLd({
        siteOrigin: 'https://roundfolio.net',
        scenario,
        brandName: '라운드',
      });
      const graph = ld['@graph'] as Array<Record<string, unknown>>;
      expect(graph.map((n) => n['@type'])).toEqual(['WebPage', 'FAQPage', 'BreadcrumbList']);
    }

    // 2. scenarios/index.astro wires buildCollectionPageJsonLd to emit ItemList covering all 12 scenario URLs
    const scenariosIndexSrc = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'pages', 'tools', 'scenarios', 'index.astro'),
      'utf8',
    );
    expect(scenariosIndexSrc).toContain('buildCollectionPageJsonLd');
    expect(scenariosIndexSrc).toContain('url: `${siteOrigin}/tools/scenarios`');
    expect(scenariosIndexSrc).toContain('items: scenarios.map');
    expect(scenariosIndexSrc).toContain('jsonLd={collectionJsonLd}');

    const directoryLd = buildCollectionPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      url: 'https://roundfolio.net/tools/scenarios',
      name: '2026~2027 상황별 투자 절세 계산 시나리오 모음 (양도세, ETF, ISA, 건보료)',
      description: '12가지 실전 계산표',
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 계산기', path: '/tools' },
        { name: '상황별 투자 세금 계산 시나리오', path: '/tools/scenarios' },
      ],
      items: scenarios.map((item) => ({
        name: item.title,
        path: item.canonicalPath,
        description: item.summary,
      })),
    });
    const dirGraph = directoryLd['@graph'] as Array<Record<string, unknown>>;
    expect(dirGraph.map((n) => n['@type'])).toEqual([
      'CollectionPage',
      'ItemList',
      'BreadcrumbList',
    ]);
    expect(dirGraph[0]!.mainEntity).toEqual({
      '@id': 'https://roundfolio.net/tools/scenarios#itemlist',
    });
    const itemList = dirGraph[1] as {
      '@id': string;
      numberOfItems: number;
      itemListElement: Array<{ position: number; name: string; url: string }>;
    };
    expect(itemList['@id']).toBe('https://roundfolio.net/tools/scenarios#itemlist');
    expect(itemList.numberOfItems).toBe(12);
    expect(itemList.itemListElement).toHaveLength(12);
    expect(itemList.itemListElement.map((e) => e.url)).toEqual(
      scenarios.map((s) => `https://roundfolio.net${s.canonicalPath}`),
    );
  });
});
