import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { APIContext } from 'astro';
import { describe, expect, it } from 'vitest';
import { US_STOCK_TAX_GUIDE } from '../src/data/tools/us-stock-tax-guide.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  buildScenarioPageJsonLd,
  getScenarioBySlug,
  getScenarioCategoryMeta,
  listPublishedScenarios,
} from '../src/lib/scenarios/catalog.js';
import { selectRecommendedScenariosForBriefing } from '../src/lib/seo/internal-link-hubs.js';
import { selectContextualHubsForBriefing } from '../src/lib/seo/internal-links.js';
import {
  buildArticleJsonLd,
  buildCollectionPageJsonLd,
  buildFaqPageJsonLd,
  buildInvestorLifeJsonLd,
  buildToolPageJsonLd,
  buildToolsFaqArticleKeywords,
  extractEditorialFaqItemsFromMarkdown,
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

  it('resolves parent-calculator dedicated OG images on scenarios/[slug].astro and emits 20-item ItemList JSON-LD on scenarios/index.astro', () => {
    const scenarios = listPublishedScenarios();
    expect(scenarios).toHaveLength(20);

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

    // 2. scenarios/index.astro wires buildCollectionPageJsonLd dynamically for all 20 scenarios with zero stale '12가지'
    const scenariosIndexSrc = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'pages', 'tools', 'scenarios', 'index.astro'),
      'utf8',
    );
    expect(scenariosIndexSrc).toContain('buildCollectionPageJsonLd');
    expect(scenariosIndexSrc).toContain('url: `${siteOrigin}/tools/scenarios`');
    expect(scenariosIndexSrc).toContain('items: scenarios.map');
    expect(scenariosIndexSrc).toContain('jsonLd={collectionJsonLd}');
    expect(scenariosIndexSrc).toContain('${scenarios.length}가지 실전 계산표입니다.');
    expect(scenariosIndexSrc).not.toContain('12가지');

    const directoryLd = buildCollectionPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      url: 'https://roundfolio.net/tools/scenarios',
      name: '2026~2027 상황별 투자 절세 계산 시나리오 모음 (양도세, 연금저축, ISA, ETF, 건보료)',
      description: `${scenarios.length}가지 실전 계산표`,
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
    expect(itemList.numberOfItems).toBe(20);
    expect(itemList.itemListElement).toHaveLength(20);
    const emittedUrls = itemList.itemListElement.map((e) => e.url);
    expect(emittedUrls).toEqual(
      scenarios.map((s) => `https://roundfolio.net${s.canonicalPath}`),
    );
    for (const newSlug of [
      'tax-saving-pension-600-irp-300-refund',
      'tax-saving-isa-maturity-300m-transfer',
      'us-stock-tax-loss-harvesting-rebuy',
      'us-stock-tax-spouse-gift-30m',
      'us-stock-tax-may-filing-20m',
      'tax-saving-salary-80m-combo',
      'dependent-1m-parents-senior-cliff',
      'dividend-tax-25m-isa-split',
    ]) {
      expect(emittedUrls).toContain(`https://roundfolio.net/tools/scenarios/${newSlug}`);
    }
  });

  it('mounts ToolCompanionDiscovery across all 6 calculators and syncs us-stock-tax regular vs after-hours cutoff FAQ in #tool-faq and FAQPage JSON-LD', () => {
    const calculatorSlugs = [
      'us-stock-tax',
      'tax-saving-accounts',
      'dividend-tax',
      'us-etf-real-cost',
      'productive-isa',
      'dependent-1m-check',
    ] as const;

    for (const slug of calculatorSlugs) {
      const pageSrc = fs.readFileSync(
        path.join(WEB_SRC_DIR, 'pages', 'tools', `${slug}.astro`),
        'utf8',
      );
      expect(pageSrc, `${slug}.astro must mount ToolCompanionDiscovery`).toContain(
        '<ToolCompanionDiscovery',
      );
      expect(pageSrc, `${slug}.astro must fetch companion discovery`).toContain(
        `getToolCompanionDiscovery('${slug}')`,
      );
      expect(pageSrc, `${slug}.astro must pass discovery prop`).toContain(
        'discovery={companionDiscovery}',
      );
    }

    const usTaxSrc = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'pages', 'tools', 'us-stock-tax.astro'),
      'utf8',
    );
    expect(usTaxSrc).toContain('faqs: pageFaqs');
    expect(usTaxSrc).toContain('{pageFaqs.map((faq, idx) => (');
    expect(usTaxSrc).toContain('id="tool-faq"');

    const questionMatch = usTaxSrc.match(
      /const afterHoursCutoffFaq\s*=\s*\{[\s\S]*?question:\s*'([^']+)'/,
    );
    const answerMatch = usTaxSrc.match(
      /const afterHoursCutoffFaq\s*=\s*\{[\s\S]*?answer:\s*\n?\s*'([^']+)'/,
    );
    expect(questionMatch?.[1], 'afterHoursCutoffFaq.question').toBeTruthy();
    expect(answerMatch?.[1], 'afterHoursCutoffFaq.answer').toBeTruthy();

    const cutoffFaq = {
      question: questionMatch![1]!,
      answer: answerMatch![1]!,
    };
    expect(cutoffFaq.question).toContain('연말 양도세 매도 마감 시간은 정규장과 애프터마켓이 다른가요');
    expect(cutoffFaq.answer).toContain('T+1');
    expect(cutoffFaq.answer).toContain('12월 30일 오전 6시');
    expect(cutoffFaq.answer).toContain('정규장');
    expect(cutoffFaq.answer).toContain('애프터마켓');
    expect(cutoffFaq.answer).toContain('프리마켓');
    expect(cutoffFaq.answer).toContain('결제 마감 공지');

    // Never hardcode unverified broker cutoff minutes or personal SNS handles
    for (const forbiddenSpec of ['09:50', '토스', '카카오페이']) {
      expect(usTaxSrc).not.toContain(forbiddenSpec);
    }
    expect(cutoffFaq.answer).not.toMatch(/@[a-z0-9_]+/i);

    const combinedFaqs = [
      ...US_STOCK_TAX_GUIDE.faqs.slice(0, 2),
      cutoffFaq,
      ...US_STOCK_TAX_GUIDE.faqs.slice(2),
    ];
    const forbiddenAiPhrases = [
      '공식이 깨졌다',
      '신호탄',
      '판도가 바뀌었다',
      '게임의 룰이 달라졌다',
      '계산이 달라졌다',
      '이야기가 달라진다',
      '짚어본다',
      '살펴본다',
      '알아본다',
      '촉발',
      '역설적',
      '협상력 제고',
      '수급 상황',
      '보려고 한다',
      '할 생각이다',
      '요컨대',
      '정리하자면',
      '무엇보다',
      '사실상',
      '남는 장사',
      '뽑아내다',
    ];
    for (const faq of combinedFaqs) {
      expect(faq.question).not.toMatch(/[—:·'‘’]|\*\*|==/);
      expect(faq.answer).not.toContain('**');
      expect(faq.answer).not.toContain('==');
      for (const phrase of forbiddenAiPhrases) {
        expect(`${faq.question} ${faq.answer}`).not.toContain(phrase);
      }
    }

    const usTaxLd = buildToolPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: 'https://roundfolio.net/tools/us-stock-tax',
      name: '해외주식 양도소득세 계산기 (2026 미국주식 세금 250만 공제)',
      description: '설명',
      dateModified: US_STOCK_TAX_GUIDE.updatedAt,
      faqs: combinedFaqs,
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 계산기', path: '/tools' },
        { name: US_STOCK_TAX_GUIDE.title, path: '/tools/us-stock-tax' },
      ],
    });
    const graph = usTaxLd['@graph'] as Array<Record<string, unknown>>;
    const faqNode = graph.find((node) => node['@type'] === 'FAQPage') as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity).toHaveLength(US_STOCK_TAX_GUIDE.faqs.length + 1);
    const matchedCutoffEntity = faqNode.mainEntity.find(
      (entry) => entry.name === cutoffFaq.question,
    );
    expect(matchedCutoffEntity?.acceptedAnswer.text).toBe(cutoffFaq.answer);
  });

  it('extracts strictly verified question-form H2/H3 FAQs from markdown, strips formatting/links/tables, and enforces >= 2 FAQPage threshold', () => {
    const sampleMarkdown = [
      '# 최상위 제목인데 질문인가요?',
      '',
      'H1 본문은 FAQ 대상이 아니며 절대 포함되지 않는다.',
      '',
      '## 60일 기한과 300만 원 추가 세액공제 계산',
      '',
      '일반 서술형 소제목은 질문이 아니므로 FAQ로 추출하면 안 된다. 최소 40자가 넘더라도 무조건 제외한다.',
      '',
      '## **연금저축**과 [중개형 ISA](/tools/tax-saving-accounts) 외국납부세액공제는 어떻게 달라지나요?',
      '',
      '==**2025년 선환급 폐지 이후 미국 배당 ETF 분배금에 현지 15% 세금이 먼저 빠진다.**== 다만 **연금저축펀드**에서는 `2026년 7월` 크레딧 상계와 2~3년 이상 장기 복리 과세이연이 남고 [절세계좌 비교기](/tools/tax-saving-accounts)에서 세후 격차를 대조할 수 있다.',
      '',
      '| 구분 | 연금저축 | 중개형 ISA |',
      '|---|---|---|',
      '| 현지 원천세 | 15% | 15% |',
      '| 과세이연 | 만 55세까지 | 만기 정산 |',
      '',
      '```chart',
      '## 차트 코드블록 내부의 가짜 질문인가요?',
      'type: bar',
      '연금저축: 100 | tone=teal',
      '```',
      '',
      '### 미국 배당 15% 원천징수는 지방소득세가 안 붙는 건가요',
      '',
      '한미 조세조약상 미국 현지 원천징수 **15%**가 한국 국내 배당 국세 14%보다 높아 연 2,000만 원 이하에서는 국내 추가 원천징수와 지방소득세 1.4%가 붙지 않는다.',
      '',
      '### 당일 재매수해도 양도세 손익통산이 인정될까',
      '',
      '한국 세법에는 미국식 워시세일 규정이 없어 손실 종목을 매도 체결한 뒤 당일 재매수해도 연간 해외주식 양도차익과 손익통산이 인정된다.',
      '',
      '### 부양가족 100만 원 기준은 250만 원 공제 전인지 후인지',
      '',
      '해외주식 양도소득 기본공제 250만 원을 빼기 전 연간 순매매차익이 100만 원을 넘으면 부모 연말정산 기본공제 대상에서 탈락한다.',
      '',
      '### 5월 정정하면 가산세 0원일까',
      '',
      '연말정산 실수를 다음 해 5월 종합소득세 확정신고 기간 안에 수정 신고하면 무신고나 과소신고 가산세 0원으로 정리할 수 있다.',
      '',
      '### 6번째 추가 질문도 추출되나요?',
      '',
      '최대 5개 상한이 적용되므로 여섯 번째 질문 섹션은 응답 본문이 40자를 넘더라도 JSON-LD 비대화를 막기 위해 잘려야 한다.',
      '',
      '### 답변이 너무 짧은 질문인가요?',
      '',
      '네, 40자 미만입니다.',
      '',
      '#### H4 소제목도 제외되나요?',
      '',
      'H4 이하 깊은 소제목은 본문 FAQ 항목으로 취급하지 않으며 40자가 넘더라도 무조건 건너뛴다.',
    ].join('\n');

    const extracted = extractEditorialFaqItemsFromMarkdown(sampleMarkdown);
    expect(extracted).toHaveLength(5);
    expect(extracted[0]!.question).toBe(
      '연금저축과 중개형 ISA 외국납부세액공제는 어떻게 달라지나요?',
    );
    expect(extracted[0]!.answer).toContain('2025년 선환급 폐지 이후');
    expect(extracted[0]!.answer).toContain('2~3년');
    expect(extracted[0]!.answer).toContain('절세계좌 비교기');
    expect(extracted[0]!.answer).not.toMatch(/\*\*|==|`|\[|\]|\/tools\/|\||type: bar|현지 원천세/);
    expect(extracted.map((item) => item.question)).toEqual([
      '연금저축과 중개형 ISA 외국납부세액공제는 어떻게 달라지나요?',
      '미국 배당 15% 원천징수는 지방소득세가 안 붙는 건가요',
      '당일 재매수해도 양도세 손익통산이 인정될까',
      '부양가족 100만 원 기준은 250만 원 공제 전인지 후인지',
      '5월 정정하면 가산세 0원일까',
    ]);

    const faqPageLd = buildFaqPageJsonLd(extracted);
    expect(faqPageLd).toBeTruthy();
    expect(faqPageLd!['@type']).toBe('FAQPage');
    expect((faqPageLd!.mainEntity as unknown[]).length).toBe(5);

    // Enforces >= 2 threshold: single valid Q&A section must NOT emit FAQPage JSON-LD
    const singleQaMd = [
      '## 연금저축 600만 원 한도는 어떻게 계산하나요?',
      '',
      '총급여 5,500만 원 이하는 16.5% 세율로 최대 99만 원을, 초과는 13.2% 세율로 최대 79만 2,000원을 연말정산에서 환급받는다.',
      '',
      '## 일반 설명 소제목',
      '',
      '이 문단은 질문형 제목이 아니므로 추출 대상에서 완전히 제외되어야 한다.',
    ].join('\n');
    const singleExtracted = extractEditorialFaqItemsFromMarkdown(singleQaMd);
    expect(singleExtracted).toHaveLength(1);
    expect(buildFaqPageJsonLd(singleExtracted)).toBeNull();
    expect(extractEditorialFaqItemsFromMarkdown('')).toEqual([]);
    expect(extractEditorialFaqItemsFromMarkdown(null as unknown as string)).toEqual([]);
  });

  it('enriches tools_faq Article keywords and wires briefings/[slug].astro for tool OG fallback and verified FAQPage JSON-LD without altering Engine B tracks', () => {
    const sampleToolsFaq = {
      id: 'b-tools-1',
      slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
      title: '연금저축·ISA 미국 배당 ETF 외국납부세액공제 폐지 이후 세후 비교',
      summary:
        '미국 배당성장 ETF를 연금저축펀드와 중개형 ISA, 미국 직투로 적립할 때 외국납부세액공제 변경과 배당소득세 차이를 계산했다.',
      bodyMarkdown:
        '## 연금저축 미국 배당 ETF 외국납부세액공제는 어떻게 바뀌었나요?\n\n선환급 폐지 이후 미국 현지 15% 원천징수가 먼저 차감되지만 연금계좌 과세이연과 세액공제 효과가 남는다.',
      sectorCode: 'other' as const,
      marketScope: 'US_KR' as const,
      publishedAt: '2026-12-20T09:00:00Z',
    };

    const hubs = selectContextualHubsForBriefing(sampleToolsFaq, 2);
    const scenarios = selectRecommendedScenariosForBriefing(sampleToolsFaq, 2);
    const keywords = buildToolsFaqArticleKeywords({
      articleSection: '계산기 FAQ',
      briefingTitle: sampleToolsFaq.title,
      briefingSummary: sampleToolsFaq.summary,
      primaryToolTitle: hubs[0]?.title,
      secondaryToolTitle: hubs[1]?.title,
      hubKeywords: [
        ...hubs.flatMap((h) => h.keywords),
        ...scenarios.flatMap((s) => s.keywords),
      ],
      scenarioLabels: scenarios.flatMap((s) => {
        const full = getScenarioBySlug(s.slug);
        return [full ? getScenarioCategoryMeta(full.category).shortLabel : '', s.title];
      }),
      aboutNames: [],
    });

    expect(keywords.length).toBeGreaterThanOrEqual(5);
    expect(keywords.length).toBeLessThanOrEqual(12);
    expect(keywords.every((kw) => kw.trim().length > 0)).toBe(true);
    expect(new Set(keywords.map((kw) => kw.toLowerCase())).size).toBe(keywords.length);
    expect(keywords).toContain('연금저축 ISA 비교 계산기');
    expect(keywords).toContain('연금저축');
    expect(keywords).toContain('ISA');
    expect(keywords).toContain('외국납부세액공제');
    expect(keywords.some((kw) => /^\d+만$/.test(kw))).toBe(false);

    const articleLd = buildArticleJsonLd({
      siteOrigin: 'https://roundfolio.net',
      articleUrl: 'https://roundfolio.net/briefings/pension-isa-us-dividend-foreign-tax-credit-2026',
      headline: sampleToolsFaq.title,
      description: sampleToolsFaq.summary,
      brandName: '라운드',
      imageUrl: resolveToolOgImage('/tools/tax-saving-accounts'),
      articleSection: '계산기 FAQ',
      keywords,
      aboutNames: [],
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 계산기', path: '/tools' },
        { name: '계산기 FAQ', path: '/tools#tools-faq' },
        { name: sampleToolsFaq.title, path: '/briefings/pension-isa-us-dividend-foreign-tax-credit-2026' },
      ],
    });
    expect(articleLd.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/og/tools-tax-saving-accounts.png',
      width: 1200,
      height: 630,
    });
    expect(String(articleLd.keywords)).toContain('연금저축 ISA 비교 계산기');
    expect(String(articleLd.keywords)).toContain('외국납부세액공제');

    // Static wiring & line-budget contracts on briefings/[slug].astro, briefing-page-meta.ts, and json-ld.ts
    const slugPageSrc = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'pages', 'briefings', '[slug].astro'),
      'utf8',
    );
    const metaHelperSrc = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'lib', 'seo', 'briefing-page-meta.ts'),
      'utf8',
    );
    expect(slugPageSrc.split(/\r?\n/).length).toBeLessThanOrEqual(800);
    expect(slugPageSrc).toContain('resolveBriefingPageMeta');
    expect(slugPageSrc).toContain('jsonLd={isDraft ? null : articleJsonLd}');
    expect(slugPageSrc).toContain('{safeJsonLd && <script type="application/ld+json" set:html={safeJsonLd} />}');
    expect(metaHelperSrc).toContain('resolveToolOgImage');
    expect(metaHelperSrc).toContain('isToolsFaqTrack && !safeCoverImageUrl');
    expect(metaHelperSrc).toContain('resolveResearchSectorOgImage(briefing.sectorCode, briefing.coverImageUrl)');
    expect(metaHelperSrc).toContain('buildToolsFaqArticleKeywords');
    expect(metaHelperSrc).toContain('extractEditorialFaqItemsFromMarkdown(briefing.bodyMarkdown)');
    expect(metaHelperSrc).toContain('!isDraft && editorialFaqItems.length >= 2 ? buildFaqPageJsonLd(editorialFaqItems) : null');

    const jsonLdSrc = fs.readFileSync(path.join(WEB_SRC_DIR, 'lib', 'seo', 'json-ld.ts'), 'utf8');
    expect(jsonLdSrc.split(/\r?\n/).length).toBeLessThanOrEqual(780);
  });
});


