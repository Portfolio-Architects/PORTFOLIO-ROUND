import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import {
  initBriefingBridgeTracking,
  initReadingProgressBar,
} from '../src/lib/article-reading-ux.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { fetchListedCompanyDetail, fetchPublishedBriefingBySlug } from '../src/lib/queries/details.js';
import { fetchPublishedColumnBySlug } from '../src/lib/queries/columns.js';
import { mergeUnifiedFeedItems } from '../src/lib/queries/feed.js';
import { sanitizeExternalHttpUrl, sanitizeSafeImageUrl } from '../src/lib/db.js';
import { fetchRelatedBriefingsForInvestorLife } from '../src/lib/queries/investor-life.js';
import {
  fetchRelatedBriefingsForTool,
  fetchRelatedBriefingsForToolsHub,
  fetchToolFaqBriefingsForCalculator,
  fetchToolFaqGroupsForHub,
} from '../src/lib/queries/tools.js';
import {
  getScenarioBySlug,
  listPublishedScenarios,
  listScenariosByCategory,
  SCENARIO_CATEGORIES,
} from '../src/lib/scenarios/catalog.js';
import {
  getToolCompanionDiscovery,
  SCENARIO_RECOMMENDATION_CARDS,
  selectRecommendedScenariosForBriefing,
  type CalculatorHubId,
} from '../src/lib/seo/internal-link-hubs.js';
import {
  buildSerpMetaDescription,
  classifyToolFaqBucket,
  getInteractiveHubCard,
  groupToolFaqBriefings,
  rankBriefingsForHub,
  rankBriefingsForToolsHub,
  rankRelatedBriefingsForArticle,
  scoreBriefingForHub,
  selectContextualHubsForBriefing,
  type InteractiveHubId,
  type LinkableBriefingCandidate,
} from '../src/lib/seo/internal-links.js';
import { rankRecoveryBriefingsForMissingPath } from '../src/lib/seo/not-found-recovery.js';
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildBreadcrumbListNode,
  buildCollectionPageJsonLd,
  buildHomeJsonLd,
  buildInvestorLifeJsonLd,
  buildToolPageJsonLd,
  buildWebPageJsonLd,
  serializeSafeJsonLd,
} from '../src/lib/seo/json-ld.js';
import { GET as rssGet } from '../src/pages/rss.xml.js';
import { GET as sitemapGet } from '../src/pages/sitemap.xml.js';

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

describe('Phase 0 SEO JSON-LD builders', () => {
  it('builds WebSite (SearchAction) + Organization (512px PNG logo) for home without sameAs', () => {
    const ld = buildHomeJsonLd({
      siteOrigin: 'https://roundfolio.net/',
      brandName: '라운드',
      description: '미국 섹터 자금 흐름과 절세 계산기',
    });
    const graph = ld['@graph'] as Array<Record<string, unknown>>;
    expect(graph).toHaveLength(2);

    const webSite = graph.find((n) => n['@type'] === 'WebSite')!;
    expect(webSite.url).toBe('https://roundfolio.net/');
    const action = webSite.potentialAction as Record<string, unknown>;
    expect(action['@type']).toBe('SearchAction');
    expect((action.target as Record<string, unknown>).urlTemplate).toBe(
      'https://roundfolio.net/research?q={search_term_string}',
    );

    const org = graph.find((n) => n['@type'] === 'Organization')!;
    expect(org.url).toBe('https://roundfolio.net/');
    expect(org.logo).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/icons/icon-512.png',
      width: 512,
      height: 512,
    });
    expect(org.sameAs).toBeUndefined();
  });

  it('builds WebApplication + FAQPage + BreadcrumbList for tools and adds VideoGame for /investor-life', () => {
    const toolLd = buildToolPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: 'https://roundfolio.net/tools/tax-saving-accounts',
      name: '2026 연금저축 ISA vs 미국 직투 비교 계산기',
      description: '설명',
      dateModified: '2026-12-20',
      faqs: [{ question: '질문 1', answer: '답변 1' }],
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 계산기', path: '/tools' },
        { name: '연금저축 ISA 비교 계산기', path: '/tools/tax-saving-accounts' },
      ],
    });
    const toolGraph = toolLd['@graph'] as Array<Record<string, unknown>>;
    expect(toolGraph.map((n) => n['@type'])).toEqual([
      'WebApplication',
      'FAQPage',
      'BreadcrumbList',
    ]);
    expect(toolGraph[0]?.isAccessibleForFree).toBe(true);
    expect(toolGraph[0]?.dateModified).toBe('2026-12-20');

    const lifeLd = buildInvestorLifeJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: 'https://roundfolio.net/investor-life',
      name: '인생 시뮬레이션 게임 투자 인생 (무료 웹 재테크 RPG)',
      description: '무료 웹 인생 시뮬레이션 게임 설명',
      dateModified: '2026-12-20',
      faqs: [{ question: '질문', answer: '답변' }],
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 인생 시뮬레이션', path: '/investor-life' },
      ],
    });
    const lifeGraph = lifeLd['@graph'] as Array<Record<string, unknown>>;
    expect(lifeGraph.map((n) => n['@type'])).toEqual([
      'WebApplication',
      'VideoGame',
      'FAQPage',
      'BreadcrumbList',
    ]);
    const game = lifeGraph.find((n) => n['@type'] === 'VideoGame')!;
    expect(game.applicationCategory).toBe('GameApplication');
    expect(game.gamePlatform).toBe('Web Browser');
    expect(game.playMode).toBe('SinglePlayer');
    expect(game.isAccessibleForFree).toBe(true);
    expect(game.genre).toEqual(['인생 시뮬레이션', '텍스트 RPG', '재테크 게임']);
    expect(game.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/og/investor-life.png',
      width: 1200,
      height: 630,
    });
  });

  it('builds Article JSON-LD with guaranteed 1200x630 image fallback, publisher logo, wordCount & embedded BreadcrumbList', () => {
    const fallbackArticle = buildArticleJsonLd({
      siteOrigin: 'https://roundfolio.net',
      articleUrl: 'https://roundfolio.net/briefings/sample-slug',
      headline: '샘플 리서치 제목',
      description: '샘플 요약',
      datePublished: '2026-12-20T00:00:00Z',
      dateModified: '2026-12-20T02:00:00Z',
      brandName: '라운드',
      imageUrl: '/og/research-semiconductor_ai.png',
      articleSection: '반도체·AI',
      wordCount: 2150,
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '리서치', path: '/research' },
        { name: '샘플 리서치 제목', path: '/briefings/sample-slug' },
      ],
    });

    expect(fallbackArticle['@type']).toBe('Article');
    expect(fallbackArticle.headline).toBe('샘플 리서치 제목');
    expect(fallbackArticle.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/og/research-semiconductor_ai.png',
      width: 1200,
      height: 630,
    });
    expect(fallbackArticle.articleSection).toBe('반도체·AI');
    expect(fallbackArticle.wordCount).toBe(2150);
    expect((fallbackArticle.author as Record<string, unknown>).url).toBe(
      'https://roundfolio.net/about',
    );
    expect((fallbackArticle.publisher as Record<string, unknown>).logo).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/icons/icon-512.png',
      width: 512,
      height: 512,
    });
    const mainEntity = fallbackArticle.mainEntityOfPage as Record<string, unknown>;
    const bc = mainEntity.breadcrumb as Record<string, unknown>;
    expect(bc['@type']).toBe('BreadcrumbList');
    expect((bc.itemListElement as unknown[]).length).toBe(3);

    // Empty, whitespace, root slash, protocol-relative, or unsafe scheme imageUrl falls back safely to 1200x630 /og/research.png
    for (const badImage of [undefined, '', '   ', '/', '//evil.com/x.png', 'javascript:alert(1)', 'data:image/png;base64,AA']) {
      const emptyImg = buildArticleJsonLd({
        siteOrigin: 'https://roundfolio.net',
        articleUrl: 'https://roundfolio.net/briefings/no-cover',
        headline: '커버 없는 글',
        description: '요약',
        brandName: '라운드',
        imageUrl: badImage,
        breadcrumbs: [{ name: '홈', path: '/' }],
      });
      expect(emptyImg.image, `badImage=${String(badImage)}`).toEqual({
        '@type': 'ImageObject',
        url: 'https://roundfolio.net/og/research.png',
        width: 1200,
        height: 630,
      });
      // Single-item breadcrumb (< 2 items) is omitted per Google Rich Results BreadcrumbList rules
      expect((emptyImg.mainEntityOfPage as Record<string, unknown>).breadcrumb).toBeUndefined();
    }

    // Empty faqs and single-item breadcrumbs omit invalid empty FAQPage / 1-item BreadcrumbList nodes
    const emptyToolLd = buildToolPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: '/tools/us-stock-tax',
      name: '테스트 도구',
      description: '설명',
      dateModified: '2026-12-20',
      faqs: [],
      breadcrumbs: [{ name: '홈', path: '/' }],
    });
    expect((emptyToolLd['@graph'] as Array<Record<string, unknown>>).map((n) => n['@type'])).toEqual([
      'WebApplication',
    ]);
  });

  it('builds CollectionPage + ItemList, WebPage/AboutPage, and standalone BreadcrumbList cleanly', () => {
    const toolsHub = buildCollectionPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      url: 'https://roundfolio.net/tools',
      name: '투자 계산기',
      description: '설명',
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '투자 계산기', path: '/tools' },
      ],
      items: [
        { name: '해외주식 양도소득세 계산기', path: '/tools/us-stock-tax' },
        { name: '연금저축 ISA 비교 계산기', path: '/tools/tax-saving-accounts' },
      ],
    });
    const hubGraph = toolsHub['@graph'] as Array<Record<string, unknown>>;
    expect(hubGraph.map((n) => n['@type'])).toEqual([
      'CollectionPage',
      'ItemList',
      'BreadcrumbList',
    ]);

    const aboutLd = buildWebPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      pageType: 'AboutPage',
      url: 'https://roundfolio.net/about',
      name: '라운드 소개',
      description: '소개',
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '라운드 소개', path: '/about' },
      ],
    });
    expect((aboutLd['@graph'] as Array<Record<string, unknown>>).map((n) => n['@type'])).toEqual([
      'AboutPage',
      'BreadcrumbList',
    ]);

    const bcOnly = buildBreadcrumbJsonLd('https://roundfolio.net', [
      { name: '홈', path: '/' },
      { name: '리서치', path: '/research' },
    ]);
    expect(bcOnly['@type']).toBe('BreadcrumbList');
  });

  it('emits YMYL E-E-A-T trust fields (publishingPrinciples, correctionsPolicy, contactPoint, citation, isAccessibleForFree) with strict URL/email guards', () => {
    const homeWithContact = buildHomeJsonLd({
      siteOrigin: 'https://roundfolio.net',
      brandName: '라운드',
      description: '미국 섹터 자금 흐름과 밸류체인 리서치',
      contactEmail: 'editor@roundfolio.net',
    });
    const homeGraph = homeWithContact['@graph'] as Array<Record<string, unknown>>;
    const org = homeGraph.find((n) => n['@type'] === 'Organization')!;
    expect(org.description).toBe('미국 섹터 자금 흐름과 밸류체인 리서치');
    expect(org.publishingPrinciples).toBe('https://roundfolio.net/about');
    expect(org.correctionsPolicy).toBe('https://roundfolio.net/about');
    expect(org.contactPoint).toEqual({
      '@type': 'ContactPoint',
      contactType: 'editorial',
      email: 'editor@roundfolio.net',
      url: 'https://roundfolio.net/about',
      availableLanguage: ['Korean'],
    });
    expect(org.sameAs).toBeUndefined();

    // Invalid/malicious contact emails are silently omitted
    for (const badEmail of ['', 'not-an-email', 'a@b', 'bad <script>@example.com', 'a@b.c\n']) {
      const homeBad = buildHomeJsonLd({
        siteOrigin: 'https://roundfolio.net',
        brandName: '라운드',
        description: '설명',
        contactEmail: badEmail,
      });
      const orgBad = (homeBad['@graph'] as Array<Record<string, unknown>>).find(
        (n) => n['@type'] === 'Organization',
      )!;
      expect(orgBad.contactPoint, `badEmail=${badEmail}`).toBeUndefined();
    }

    // Article emits isAccessibleForFree, publishingPrinciples, correctionsPolicy, canonical publisher @id, and safe citation
    const citedArticle = buildArticleJsonLd({
      siteOrigin: 'https://roundfolio.net',
      articleUrl: '/briefings/sk-hynix-samsung-micron-hbm4-rubin-share',
      headline: '삼성전자 HBM 점유율 35% 추격',
      description: '요약',
      brandName: '라운드',
      sourceUrl: 'https://www.jedec.org/',
      sourceName: 'JEDEC JESD270-4',
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '리서치', path: '/research' },
      ],
    });
    expect(citedArticle.isAccessibleForFree).toBe(true);
    expect(citedArticle.publishingPrinciples).toBe('https://roundfolio.net/about');
    expect(citedArticle.correctionsPolicy).toBe('https://roundfolio.net/about');
    expect((citedArticle.publisher as Record<string, unknown>)['@id']).toBe(
      'https://roundfolio.net/#organization',
    );
    expect(citedArticle.citation).toEqual({
      '@type': 'CreativeWork',
      name: 'JEDEC JESD270-4',
      url: 'https://www.jedec.org/',
    });

    // Unsafe citation URLs are rejected
    for (const badSource of [
      'javascript:alert(1)',
      'https://user:pass@example.com/report',
      '/relative/path',
      'https://bad.example/a"b',
    ]) {
      const uncited = buildArticleJsonLd({
        siteOrigin: 'https://roundfolio.net',
        articleUrl: '/briefings/test',
        headline: '제목',
        description: '요약',
        brandName: '라운드',
        sourceUrl: badSource,
        sourceName: '출처',
        breadcrumbs: [],
      });
      expect(uncited.citation, `badSource=${badSource}`).toBeUndefined();
    }

    // AboutPage embeds Organization as both publisher and mainEntity without breaking @graph shape
    const aboutEnriched = buildWebPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      pageType: 'AboutPage',
      url: '/about',
      name: '라운드 소개와 편집 원칙',
      description: '라운드 소개',
      brandName: '라운드',
      contactEmail: 'editor@roundfolio.net',
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '라운드 소개', path: '/about' },
      ],
    });
    const aboutGraph = aboutEnriched['@graph'] as Array<Record<string, unknown>>;
    expect(aboutGraph.map((n) => n['@type'])).toEqual(['AboutPage', 'BreadcrumbList']);
    const aboutNode = aboutGraph[0]!;
    const mainEntity = aboutNode.mainEntity as Record<string, unknown>;
    expect(mainEntity['@type']).toBe('Organization');
    expect(mainEntity['@id']).toBe('https://roundfolio.net/#organization');
    expect(mainEntity.publishingPrinciples).toBe('https://roundfolio.net/about');
    expect((mainEntity.contactPoint as Record<string, unknown>).email).toBe(
      'editor@roundfolio.net',
    );
  });
});

describe('Phase 0 bidirectional internal links scoring & D1 integration', () => {
  const candidates: LinkableBriefingCandidate[] = [
    {
      id: 'tax-1',
      slug: 'us-stock-dependent-1m',
      title: '자녀 해외주식 수익 150만 원, 양도세는 0원인데 연말정산은 탈락?',
      summary: '부양가족 100만 원 기준과 250만 원 기본공제, 배우자 증여 이월과세 정리',
      sectorCode: 'other',
      publishedAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'tax-2',
      slug: 'us-stock-fifo-vs-moving',
      title: '키움 선입선출 vs 토스 이동평균, 해외주식 양도세 계산 차이',
      summary: '증권사별 취득가 산정 방식과 5월 홈택스 양도소득세 신고',
      sectorCode: 'other',
      publishedAt: '2026-12-11T00:00:00Z',
    },
    {
      id: 'isa-1',
      slug: 'pension-isa-foreign-tax-credit',
      title: '연금계좌 외국납부세액공제 시행, 미국 배당 ETF 다시 유리할까',
      summary: '중개형 ISA와 연금저축 IRP 계좌의 해외 배당 과세이연 비교',
      sectorCode: 'other',
      publishedAt: '2026-12-12T00:00:00Z',
    },
    {
      id: 'isa-2',
      slug: 'korea-listed-us-etf-real-expense',
      title: '국내상장 미국 S&P500 나스닥100 ETF 실부담비용률 비교',
      summary: '중개형 ISA와 연금저축에 담는 국내상장 미국 배당성장 ETF 비교',
      sectorCode: 'other',
      publishedAt: '2026-12-13T00:00:00Z',
    },
    {
      id: 'life-1',
      slug: 'korea-household-net-worth-2026',
      title: '2026년 한국 가구 순자산 평균 5억인데 중앙값은 2.4억',
      summary: '가계금융복지조사 연령대별 순자산과 은퇴 적정생활비',
      sectorCode: 'other',
      publishedAt: '2026-12-14T00:00:00Z',
    },
    {
      id: 'life-2',
      slug: 'trinity-4-percent-rule-bucket',
      title: '은퇴 자금 4% 룰, 초반 폭락장 맞으면 몇 년 먼저 바닥날까',
      summary: '시퀀스 리스크와 초기 3년 현금 버킷 노후 현금흐름 방어',
      sectorCode: 'other',
      publishedAt: '2026-12-15T00:00:00Z',
    },
    {
      id: 'semi-1',
      slug: 'nvidia-visa-visual-battery',
      title: '엔비디아 AI 칩과 북미 배터리 AMPC 세액공제 점검',
      summary: 'Visual inspection and visa policy notes for foundry engineers',
      sectorCode: 'semiconductor_ai',
      marketScope: 'US',
      publishedAt: '2026-12-18T00:00:00Z',
    },
  ];

  it('guards ASCII keywords (ISA/IRP/IMF) against English substring false matches and ranks each hub cluster accurately', () => {
    // "visa" / "visual" and corporate "AMPC 세액공제" must NOT false-match tax-saving-accounts
    expect(scoreBriefingForHub(candidates[6]!, 'tax-saving-accounts')).toBe(0);
    expect(scoreBriefingForHub(candidates[6]!, 'us-stock-tax')).toBe(0);

    expect(scoreBriefingForHub(candidates[1]!, 'us-stock-tax')).toBeGreaterThan(
      scoreBriefingForHub(candidates[0]!, 'us-stock-tax'),
    );
    expect(rankBriefingsForHub(candidates, 'us-stock-tax', 2).map((c) => c.id)).toEqual([
      'tax-2',
      'tax-1',
    ]);
    expect(scoreBriefingForHub(candidates[3]!, 'tax-saving-accounts')).toBeGreaterThan(
      scoreBriefingForHub(candidates[2]!, 'tax-saving-accounts'),
    );
    expect(rankBriefingsForHub(candidates, 'tax-saving-accounts', 2).map((c) => c.id)).toEqual([
      'isa-2',
      'isa-1',
    ]);
    expect(scoreBriefingForHub(candidates[5]!, 'investor-life')).toBeGreaterThan(
      scoreBriefingForHub(candidates[4]!, 'investor-life'),
    );
    expect(rankBriefingsForHub(candidates, 'investor-life', 2).map((c) => c.id)).toEqual([
      'life-2',
      'life-1',
    ]);

    // Tools hub balances us-stock-tax and tax-saving-accounts without duplicates
    const hubBalanced = rankBriefingsForToolsHub(candidates, 4).map((c) => c.id);
    expect(new Set(hubBalanced).size).toBe(4);
    expect(hubBalanced.slice(0, 2)).toEqual(['tax-2', 'isa-2']);
    expect(hubBalanced.slice(2, 4)).toEqual(['tax-1', 'isa-1']);
  });

  it('selects contextual hubs by keyword relevance and uses market-aware fallbacks for general articles', () => {
    expect(selectContextualHubsForBriefing(candidates[0]!, 2).map((h) => h.id)).toEqual([
      'dependent-1m-check',
      'us-stock-tax',
    ]);
    expect(selectContextualHubsForBriefing(candidates[1]!, 2)[0]?.id).toBe('us-stock-tax');
    expect(selectContextualHubsForBriefing(candidates[2]!, 2)[0]?.id).toBe('tax-saving-accounts');
    expect(selectContextualHubsForBriefing(candidates[3]!, 2).map((h) => h.id)).toEqual([
      'us-etf-real-cost',
      'tax-saving-accounts',
    ]);
    expect(selectContextualHubsForBriefing(candidates[4]!, 2)[0]?.id).toBe('investor-life');

    const productiveIsaGuide: LinkableBriefingCandidate = {
      id: 'pisa-1',
      slug: 'productive-isa-sample',
      title: '2027년 생산적금융 ISA 전액 비과세, 기존 중개형과 둘 다 열까',
      summary: '청년형 ISA 소득공제와 2계좌 중복 보유 전략',
      sectorCode: 'other',
      publishedAt: '2026-12-20T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(productiveIsaGuide, 2).map((h) => h.id)).toEqual([
      'productive-isa',
      'tax-saving-accounts',
    ]);

    // General US stock article with 0 keyword hits -> 2 practical calculators (us-stock-tax + tax-saving-accounts)
    expect(selectContextualHubsForBriefing(candidates[6]!, 2).map((h) => h.id)).toEqual([
      'us-stock-tax',
      'tax-saving-accounts',
    ]);

    // General KR / macro_shift article with 0 keyword hits -> 2 practical calculators (tax-saving-accounts + us-stock-tax)
    const krMacro: LinkableBriefingCandidate = {
      id: 'kr-macro',
      slug: 'krw-jpy-820',
      title: '엔화 820원, 여행주 웃는데 현대차는 부담?',
      summary: '원엔 환율 하락과 국내 수출 기업 수익성 비교',
      sectorCode: 'macro_shift',
      marketScope: 'KR',
      publishedAt: '2026-12-10T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(krMacro, 2).map((h) => h.id)).toEqual([
      'tax-saving-accounts',
      'us-stock-tax',
    ]);

    // Dividend & NHIS dependent article ranks dividend-tax hub #1
    const dividendNhis: LinkableBriefingCandidate = {
      id: 'div-nhis',
      slug: 'us-stock-dividend-vs-capital-gain-health-insurance',
      title: '해외주식 배당금 2,000만 원 넘으면 건강보험료 피부양자 탈락할까',
      summary: '금융소득종합과세와 지역가입자 건보료 1,000만 원 기준 정리',
      sectorCode: 'other',
      marketScope: 'KR',
      publishedAt: '2026-12-16T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(dividendNhis, 2)[0]?.id).toBe('dividend-tax');
  });

  it('prioritizes same-cluster guides inside other/macro_shift without polluting unrelated market sectors', () => {
    // Tax guide inside `other` recommends other tax guide FIRST before newer ISA/life guides
    const relatedForTax = rankRelatedBriefingsForArticle(candidates[0]!, candidates, 3);
    expect(relatedForTax[0]?.id).toBe('tax-2');

    // Retirement guide inside `other` recommends other retirement guide FIRST
    const relatedForLife = rankRelatedBriefingsForArticle(candidates[4]!, candidates, 3);
    expect(relatedForLife[0]?.id).toBe('life-2');

    // Unrelated semiconductor_ai article is NOT polluted by `other` guides
    const relatedForSemi = rankRelatedBriefingsForArticle(candidates[6]!, candidates, 4);
    expect(relatedForSemi).toEqual([]);

    // Cross-sector articles sharing a tagged company (e.g., Hyundai across macro_shift & mobility_battery) connect automatically
    const crossSectorShared = rankRelatedBriefingsForArticle(
      {
        id: 'fx-hyundai',
        slug: 'krw-jpy-820-travel-vs-hyundai',
        title: '엔화 820원, 여행주 웃는데 현대차는 부담?',
        sectorCode: 'macro_shift',
        companyIds: ['kr-005380'],
        publishedAt: '2026-12-03T00:00:00Z',
      },
      [
        {
          id: 'ev-hyundai',
          slug: 'ev-slowdown-lges-ess-hyundai-toyota-hybrid',
          title: '전기차 둔화에 ESS로 옮긴 배터리, 현대차와 토요타 하이브리드 승부는?',
          sectorCode: 'mobility_battery',
          companyIds: ['kr-005380', 'us-tm'],
          publishedAt: '2026-12-20T00:00:00Z',
        },
        candidates[0]!,
      ],
      4,
    );
    expect(crossSectorShared.map((c) => c.id)).toEqual(['ev-hyundai']);

    // Sub-cluster priority inside `macro_shift`
    const macroCandidates: LinkableBriefingCandidate[] = [
      {
        id: 'm-tax-1',
        slug: 'macro-tax-1',
        title: '해외주식 양도세 손익통산과 250만 원 공제',
        sectorCode: 'macro_shift',
        publishedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'm-fx-1',
        slug: 'macro-fx-1',
        title: '원엔 환율 820원대 흐름',
        sectorCode: 'macro_shift',
        publishedAt: '2026-12-19T00:00:00Z',
      },
      {
        id: 'm-tax-2',
        slug: 'macro-tax-2',
        title: '해외주식 양도세 5월 홈택스 신고 가이드',
        sectorCode: 'macro_shift',
        publishedAt: '2026-12-02T00:00:00Z',
      },
    ];
    expect(
      rankRelatedBriefingsForArticle(macroCandidates[0]!, macroCandidates, 2).map((c) => c.id),
    ).toEqual(['m-tax-2', 'm-fx-1']);
  });

  it('integrates cluster ranking in D1 queries for tools, investor-life, and briefing detail pages', async () => {
    const db = createSeededTestD1();
    try {
      const insertGuide = db.prepare(`
        INSERT INTO briefings (
          id, slug, status, title, sector_code, signal_type, market_scope,
          source_name, source_url, source_fact_summary,
          surface_news, hidden_mechanism, second_order_impact, counter_scenario,
          non_obvious_score, summary, body_markdown, thesis_status, published_at
        ) VALUES (?, ?, 'published', ?, 'other', 'contrarian', 'KR',
          '', '', '', '', '', '', '', 4, ?, ?, 'none', ?)
      `);

      await insertGuide
        .bind(
          'brf-guide-tax-1',
          'guide-us-stock-tax-dependent',
          '자녀 해외주식 수익 150만 원 양도세와 부양가족 공제',
          '해외주식 양도소득세 250만 원과 부양가족 100만 원 기준',
          '손익통산과 배우자 증여 이월과세 핵심 정리',
          '2026-12-01T00:00:00Z',
        )
        .run();
      await insertGuide
        .bind(
          'brf-guide-tax-2',
          'guide-us-stock-tax-hometax',
          '5월 해외주식 양도세 홈택스 셀프신고와 가산세',
          '양도소득세 무신고 가산세와 기한후신고 감면',
          '홈택스와 위택스 해외주식 양도세 신고 절차',
          '2026-12-02T00:00:00Z',
        )
        .run();
      await insertGuide
        .bind(
          'brf-guide-isa-1',
          'guide-isa-pension-foreign-tax',
          '연금계좌 외국납부세액공제와 중개형 ISA 배당 비교',
          '연금저축 IRP와 중개형 ISA 과세이연 세후 비교',
          '국내상장 미국 S&P500 ETF와 미국 직투 비교',
          '2026-12-03T00:00:00Z',
        )
        .run();
      await insertGuide
        .bind(
          'brf-guide-life-1',
          'guide-korea-retirement-living-cost',
          '은퇴 부부 적정생활비 354만 원과 국민연금 부족분',
          '2026년 가계금융복지조사 순자산과 노후 현금흐름',
          '4% 룰과 초기 3년 현금 버킷 은퇴 시뮬레이션',
          '2026-12-04T00:00:00Z',
        )
        .run();

      const usTaxList = await fetchRelatedBriefingsForTool(db, 'us-stock-tax', 4);
      expect(usTaxList.slice(0, 2).map((b) => b.slug)).toEqual([
        'guide-us-stock-tax-hometax',
        'guide-us-stock-tax-dependent',
      ]);

      const accountList = await fetchRelatedBriefingsForTool(db, 'tax-saving-accounts', 4);
      expect(accountList[0]?.slug).toBe('guide-isa-pension-foreign-tax');

      const lifeList = await fetchRelatedBriefingsForInvestorLife(db, 4);
      expect(lifeList[0]?.slug).toBe('guide-korea-retirement-living-cost');

      const hubList = await fetchRelatedBriefingsForToolsHub(db, 4);
      expect(hubList.slice(0, 2).map((b) => b.slug)).toEqual([
        'guide-us-stock-tax-hometax',
        'guide-isa-pension-foreign-tax',
      ]);

      // Inside `other`, tax guide recommends the other tax guide first despite newer ISA/life guides
      const taxDetail = await fetchPublishedBriefingBySlug(db, 'guide-us-stock-tax-dependent');
      expect(taxDetail?.relatedBriefings[0]?.slug).toBe('guide-us-stock-tax-hometax');
    } finally {
      db.close();
    }
  });
});

describe('Phase 0 crawler endpoints (/sitemap.xml <lastmod> & /rss.xml deterministic <lastBuildDate>)', () => {
  it('outputs <lastmod> for every core static route in /sitemap.xml and deterministic <lastBuildDate> with 360-char excerpts in /rss.xml', async () => {
    const db = createSeededTestD1();
    try {
      const sitemapRes = await sitemapGet(makeApiContext(db, '/sitemap.xml'));
      expect(sitemapRes.status).toBe(200);
      const xml = await sitemapRes.text();

      for (const route of [
        '/',
        '/investor-life',
        '/tools',
        '/tools/us-stock-tax',
        '/tools/tax-saving-accounts',
        '/tools/dividend-tax',
        '/research',
        '/about',
        '/privacy',
      ]) {
        const expectedLoc = `<loc>https://roundfolio.net${route}</loc>`;
        const pattern = new RegExp(
          `${expectedLoc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}<lastmod>\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z</lastmod>`,
        );
        expect(xml, `Missing <lastmod> for ${route}`).toMatch(pattern);
      }

      // /rss.xml returns deterministic <lastBuildDate> anchored to latest published_at (not Date.now())
      const rssRes1 = await rssGet(makeApiContext(db, '/rss.xml'));
      const rssXml1 = await rssRes1.text();
      await new Promise((resolve) => setTimeout(resolve, 25));
      const rssRes2 = await rssGet(makeApiContext(db, '/rss.xml'));
      const rssXml2 = await rssRes2.text();

      const buildDate1 = rssXml1.match(/<lastBuildDate>([^<]+)<\/lastBuildDate>/)?.[1];
      const buildDate2 = rssXml2.match(/<lastBuildDate>([^<]+)<\/lastBuildDate>/)?.[1];
      const firstPubDate = rssXml1.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1];
      expect(buildDate1).toBeTruthy();
      expect(buildDate1).toBe(buildDate2);
      expect(buildDate1).toBe(firstPubDate);

      // Long body excerpt reaches up to 360 chars (> old 280-char ceiling)
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at
          ) VALUES (
            'brf-rss-long-01', 'rss-long-excerpt-test', 'published',
            'RSS 장문 발췌 검증 글', 'other', 'contrarian', 'KR',
            '', '', '', '', '', '', '', 4, ?, '', 'none', '2027-01-05T00:00:00Z'
          )
        `)
        .bind('가나다라마바사아자차카타파하 '.repeat(35))
        .run();

      const rssLongXml = await (await rssGet(makeApiContext(db, '/rss.xml'))).text();
      const firstItemDesc = rssLongXml.match(/<item>[\s\S]*?<description>([^<]+)<\/description>/)?.[1] ?? '';
      expect(firstItemDesc.length).toBeGreaterThan(290);
      expect(firstItemDesc.length).toBeLessThanOrEqual(365);

      // Control characters in titles/summaries must be stripped for valid XML 1.0 feeds
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at
          ) VALUES (
            'brf-rss-ctrl-01', 'rss-control-char-test', 'published',
            ?, 'other', 'contrarian', 'KR',
            '', '', '', '', '', '', '', 4, ?, '', 'none', '2027-01-06T00:00:00Z'
          )
        `)
        .bind('제어문자\u0007\u0008\u000B테스트 제목', '본문\u000C\u001F요약')
        .run();

      const rssCtrlXml = await (await rssGet(makeApiContext(db, '/rss.xml'))).text();
      expect(rssCtrlXml).toContain('<title>제어문자테스트 제목</title>');
      expect(rssCtrlXml).toContain('<description>본문요약</description>');
      expect(rssCtrlXml.includes('\u0007')).toBe(false);
      expect(rssCtrlXml.includes('\u0008')).toBe(false);
      expect(rssCtrlXml.includes('\u000B')).toBe(false);
      expect(rssCtrlXml.includes('\u001F')).toBe(false);
    } finally {
      db.close();
    }
  });

  it('hardens JSON-LD serialization against script breakout and rejects non-HTTP origins or backslash relative paths', () => {
    const ld = buildArticleJsonLd({
      siteOrigin: 'javascript://evil.com',
      articleUrl: '/\\evil.com/phish',
      headline: '테스트 </script><script>alert(1)</script> & <!--\u2028\u2029',
      description: '설명 > 확인',
      brandName: '라운드',
      imageUrl: '/\\evil.com/x.png',
      wordCount: Number.POSITIVE_INFINITY,
      breadcrumbs: [{ name: '홈', path: '/bad path' }],
    });
    const serialized = serializeSafeJsonLd(ld);
    expect(serialized).not.toContain('</script>');
    expect(serialized).not.toContain('<');
    expect(serialized).not.toContain('>');
    expect(serialized).not.toContain('&');
    expect(serialized).not.toContain('\u2028');
    expect(serialized).not.toContain('\u2029');
    expect(serialized).not.toContain('"wordCount":null');

    const reparsed = JSON.parse(serialized) as {
      mainEntityOfPage: { '@id': string };
      image: { url: string };
      publisher: { url: string };
      wordCount?: unknown;
    };
    expect(reparsed.wordCount).toBeUndefined();
    expect(reparsed.publisher.url).toBe('https://roundfolio.net/');
    expect(reparsed.mainEntityOfPage['@id']).toBe('https://roundfolio.net/');
    expect(reparsed.image.url).toBe('https://roundfolio.net/og/research.png');
  });

  it('guards internal-links ranking limits against NaN and deduplicates duplicate candidate slugs (RSI Cycle 43)', () => {
    const sample = [
      {
        slug: 'tax-guide-a',
        title: '해외주식 양도소득세 250만 원 공제 정리',
        sectorCode: 'other' as const,
        publishedAt: '2026-12-01T00:00:00Z',
      },
      {
        slug: 'tax-guide-a',
        title: '해외주식 양도소득세 250만 원 공제 정리 (중복 행)',
        sectorCode: 'other' as const,
        publishedAt: '2026-12-01T00:00:00Z',
      },
      {
        slug: 'isa-guide-b',
        title: '중개형 ISA 연금저축 절세 비교',
        sectorCode: 'other' as const,
        publishedAt: '2026-12-02T00:00:00Z',
      },
    ];

    expect(rankBriefingsForHub(sample, 'us-stock-tax', Number.NaN).length).toBeGreaterThan(0);
    expect(rankBriefingsForToolsHub(sample, Number.NaN).length).toBeGreaterThan(0);
    expect(selectContextualHubsForBriefing(sample[0]!, Number.NaN)).toHaveLength(2);

    const related = rankRelatedBriefingsForArticle(sample[2]!, sample, Number.NaN);
    expect(related.map((r) => r.slug)).toEqual(['tax-guide-a']);
  });

  it('rejects credential-embedded URLs and relative path traversal in JSON-LD builders (RSI Cycle 69)', () => {
    const ld = buildArticleJsonLd({
      siteOrigin: 'https://user:secret@roundfolio.net',
      articleUrl: 'https://user:pass@evil.example/a',
      headline: '보안 테스트',
      description: '설명',
      brandName: '라운드',
      imageUrl: '/og/../secret.png',
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '비정상', path: '/briefings/..\\evil' },
      ],
    });
    expect((ld.publisher as Record<string, unknown>).url).toBe('https://roundfolio.net/');
    expect((ld.mainEntityOfPage as Record<string, unknown>)['@id']).toBe('https://roundfolio.net/');
    expect(ld.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/og/research.png',
      width: 1200,
      height: 630,
    });
    const bc = (ld.mainEntityOfPage as { breadcrumb: { itemListElement: Array<{ item: string }> } })
      .breadcrumb.itemListElement;
    expect(bc[1]?.item).toBe('https://roundfolio.net/');
  });

  it('closes query/hash/encoded path traversal & root image paths in JSON-LD, filters blank/malformed slugs in internal links & XML feeds (RSI Cycle 79)', async () => {
    // Query/hash/percent-encoded traversal and root-query image URLs must fall back cleanly
    for (const badImage of [
      '/?v=1',
      '/og/..?x=1',
      '/og/..#frag',
      '/og/%2e%2e/secret.png',
      '/og/a%2fb.png',
      '/og/a%5cb.png',
      '/og/a%00.png',
      `/og/${'a'.repeat(2100)}.png`,
    ]) {
      const ld = buildArticleJsonLd({
        siteOrigin: 'https://roundfolio.net',
        articleUrl: '/briefings/..#frag',
        headline: '경로 우회 차단 테스트',
        description: '설명',
        brandName: '라운드',
        imageUrl: badImage,
        breadcrumbs: [
          { name: '홈', path: '/' },
          { name: '우회', path: '/briefings/%2e%2e/admin' },
        ],
      });
      expect(ld.image, badImage).toEqual({
        '@type': 'ImageObject',
        url: 'https://roundfolio.net/og/research.png',
        width: 1200,
        height: 630,
      });
      expect((ld.mainEntityOfPage as Record<string, unknown>)['@id']).toBe('https://roundfolio.net/');
      const bc = (ld.mainEntityOfPage as { breadcrumb: { itemListElement: Array<{ item: string }> } })
        .breadcrumb.itemListElement;
      expect(bc[1]?.item).toBe('https://roundfolio.net/');
    }

    // Internal-link rankers skip blank slugs and deduplicate rankBriefingsForHub
    const mixedCandidates: LinkableBriefingCandidate[] = [
      { slug: '   ', title: '해외주식 양도소득세 빈 슬러그', sectorCode: 'other', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'valid-tax', title: '해외주식 양도소득세 정상 가이드', sectorCode: 'other', publishedAt: '2026-12-19T00:00:00Z' },
      { slug: 'valid-tax', title: '해외주식 양도소득세 중복 행', sectorCode: 'other', publishedAt: '2026-12-19T00:00:00Z' },
    ];
    expect(rankBriefingsForHub(mixedCandidates, 'us-stock-tax', 4).map((x) => x.slug)).toEqual(['valid-tax']);
    expect(rankBriefingsForToolsHub(mixedCandidates, 4).map((x) => x.slug)).toEqual(['valid-tax']);
    expect(
      rankRelatedBriefingsForArticle(
        { slug: 'current-tax', title: '해외주식 양도세', sectorCode: 'other', publishedAt: '2026-12-18T00:00:00Z' },
        mixedCandidates,
        4,
      ).map((x) => x.slug),
    ).toEqual(['valid-tax']);

    // sitemap.xml & rss.xml skip slash/traversal/control-char slugs and clamp out-of-range dates
    const db = createSeededTestD1();
    try {
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at, updated_at
          ) VALUES
            ('brf-bad-slug-1', '../evil', 'published', '악성 슬러그', 'other', 'contrarian', 'KR',
              '', '', '', '', '', '', '', 4, '요약', '본문', 'none', '2026-12-20T00:00:00Z', '2026-12-20T00:00:00Z'),
            ('brf-bad-slug-2', 'a/b', 'published', '슬래시 슬러그', 'other', 'contrarian', 'KR',
              '', '', '', '', '', '', '', 4, '요약', '본문', 'none', '2026-12-20T00:00:00Z', '2026-12-20T00:00:00Z'),
            ('brf-future-date', 'valid-slug-future-date', 'published', '미래 연도 보정', 'other', 'contrarian', 'KR',
              '', '', '', '', '', '', '', 4, '요약', '본문', 'none', '2500-01-01T00:00:00Z', '2500-01-01T00:00:00Z')
        `)
        .run();

      const sitemapXml = await (await sitemapGet(makeApiContext(db, '/sitemap.xml'))).text();
      expect(sitemapXml).not.toContain('..%2Fevil');
      expect(sitemapXml).not.toContain('a%2Fb');
      expect(sitemapXml).toContain('<loc>https://roundfolio.net/briefings/valid-slug-future-date</loc><priority>');

      const rssXml = await (await rssGet(makeApiContext(db, '/rss.xml'))).text();
      expect(rssXml).not.toContain('..%2Fevil');
      expect(rssXml).not.toContain('a%2Fb');
      expect(rssXml).not.toContain('2500');
    } finally {
      db.close();
    }
  });

  it('drops invalid JSON-LD dates, guards non-string SEO/DB/query inputs, and enforces deterministic feed tie-breaking (RSI Cycle 86)', async () => {
    // 1. Invalid/whitespace/out-of-range dates are omitted from Article & WebApplication JSON-LD
    const article = buildArticleJsonLd({
      siteOrigin: null as unknown as string,
      articleUrl: '/briefings/test',
      headline: '제목',
      description: '요약',
      datePublished: '   ',
      dateModified: '2500-01-01T00:00:00Z',
      brandName: '라운드',
      breadcrumbs: [],
    });
    expect(article.datePublished).toBeUndefined();
    expect(article.dateModified).toBeUndefined();
    expect((article.mainEntityOfPage as Record<string, unknown>)['@id']).toBe(
      'https://roundfolio.net/briefings/test',
    );
    expect(serializeSafeJsonLd(undefined as unknown as Record<string, unknown>)).toBe('{}');

    const tool = buildToolPageJsonLd({
      siteOrigin: 'https://roundfolio.net',
      canonicalUrl: '/tools/us-stock-tax',
      name: '도구',
      description: '설명',
      dateModified: 'not-a-date',
      faqs: [],
      breadcrumbs: [],
    });
    const appNode = (tool['@graph'] as Array<Record<string, unknown>>)[0]!;
    expect(appNode.dateModified).toBeUndefined();

    // 2. rankRelatedBriefingsForArticle guards non-string current.slug
    const related = rankRelatedBriefingsForArticle(
      {
        slug: undefined as unknown as string,
        title: '해외주식 양도세',
        sectorCode: 'other',
        publishedAt: '2026-12-20T00:00:00Z',
      },
      [
        {
          slug: 'tax-guide-a',
          title: '해외주식 양도세 가이드',
          sectorCode: 'other',
          publishedAt: '2026-12-19T00:00:00Z',
        },
      ],
      4,
    );
    expect(related.map((r) => r.slug)).toEqual(['tax-guide-a']);

    // 3. Non-string URL & query arguments fail closed cleanly without throwing TypeError
    expect(sanitizeExternalHttpUrl(123 as unknown as string)).toBeNull();
    expect(sanitizeSafeImageUrl({} as unknown as string)).toBeNull();

    const db = createSeededTestD1();
    try {
      expect(await fetchPublishedBriefingBySlug(db, undefined as unknown as string)).toBeNull();
      expect(await fetchPublishedColumnBySlug(db, null as unknown as string)).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'US', undefined as unknown as string)).toBeNull();
    } finally {
      db.close();
    }

    // 4. mergeUnifiedFeedItems breaks identical publishedAt ties deterministically by slug
    const merged = mergeUnifiedFeedItems(
      [
        {
          kind: 'column',
          id: 'c2',
          slug: 'zeta-post',
          title: 'Z',
          summary: '',
          coverImageUrl: '',
          sectorCode: 'other',
          isPinned: false,
          publishedAt: '2026-12-20T00:00:00Z',
          companies: [],
        },
      ],
      [
        {
          kind: 'column',
          id: 'c1',
          slug: 'alpha-post',
          title: 'A',
          summary: '',
          coverImageUrl: '',
          sectorCode: 'other',
          isPinned: false,
          publishedAt: '2026-12-20T00:00:00Z',
          companies: [],
        },
      ],
    );
    expect(merged.map((m) => m.slug)).toEqual(['alpha-post', 'zeta-post']);

    // 5. RSI Cycle 95: embedded-whitespace JSON-LD origin rejected, non-array breadcrumbs/candidates & non-string fields guarded
    const homeLd = buildHomeJsonLd({
      siteOrigin: 'https://roundfolio.net evil.example',
      brandName: '라운드',
      description: '설명',
    });
    const homeGraph = homeLd['@graph'] as Array<Record<string, unknown>>;
    expect(homeGraph[0]?.url).toBe('https://roundfolio.net/');
    expect(
      buildBreadcrumbListNode('https://roundfolio.net', null as unknown as []).itemListElement,
    ).toEqual([]);
    expect(
      scoreBriefingForHub(
        {
          slug: 123 as unknown as string,
          title: null as unknown as string,
          summary: undefined,
          bodyMarkdown: 456 as unknown as string,
          sectorCode: 'other',
          publishedAt: '2026-12-20',
        },
        'us-stock-tax',
      ),
    ).toBe(0);
    expect(rankBriefingsForHub(null as unknown as [], 'us-stock-tax', 4)).toEqual([]);
    expect(rankBriefingsForToolsHub(undefined as unknown as [], 6)).toEqual([]);
    expect(
      rankRelatedBriefingsForArticle(null as unknown as Parameters<typeof rankRelatedBriefingsForArticle>[0], [], 4),
    ).toEqual([]);

    // 6. RSI Cycle 110: lone UTF-16 surrogates, non-array/nullish JSON-LD lists, and nullish internal-links hub guards
    const surrogateArticle = buildArticleJsonLd({
      siteOrigin: 'https://roundfolio.net/\uD800',
      articleUrl: '/briefings/bad\uDC00slug',
      headline: '서로게이트 테스트',
      description: '설명',
      datePublished: '2026-12-20\uD800',
      brandName: '라운드',
      imageUrl: '/og/bad\uD800.png',
      breadcrumbs: null as unknown as [],
    });
    expect((surrogateArticle.publisher as Record<string, unknown>).url).toBe('https://roundfolio.net/');
    expect((surrogateArticle.mainEntityOfPage as Record<string, unknown>)['@id']).toBe('https://roundfolio.net/');
    expect((surrogateArticle.image as Record<string, unknown>).url).toBe('https://roundfolio.net/og/research.png');
    expect(surrogateArticle.datePublished).toBeUndefined();

    expect(
      buildToolPageJsonLd({
        siteOrigin: 'https://roundfolio.net',
        canonicalUrl: '/tools/us-stock-tax',
        name: '도구',
        description: '설명',
        dateModified: '2026-12-20',
        faqs: null as unknown as [],
        breadcrumbs: [null as unknown as { name: string; path: string }],
      })['@graph'],
    ).toHaveLength(1);
    expect(
      buildInvestorLifeJsonLd({
        siteOrigin: 'https://roundfolio.net',
        canonicalUrl: '/investor-life',
        name: '인생',
        description: '설명',
        dateModified: '2026-12-20',
        faqs: undefined as unknown as [],
        breadcrumbs: undefined as unknown as [],
      })['@graph'],
    ).toHaveLength(2);
    expect(
      buildCollectionPageJsonLd({
        siteOrigin: 'https://roundfolio.net',
        url: '/tools',
        name: '도구',
        description: '설명',
        breadcrumbs: null as unknown as [],
        items: 'bad' as unknown as [],
      })['@graph'],
    ).toHaveLength(1);
    expect(
      buildWebPageJsonLd({
        siteOrigin: 'https://roundfolio.net',
        pageType: 'WebPage',
        url: '/about',
        name: '소개',
        description: '설명',
        breadcrumbs: null as unknown as [],
      })['@graph'],
    ).toHaveLength(1);

    expect(getInteractiveHubCard('unknown' as InteractiveHubId).id).toBe('us-stock-tax');
    expect(
      selectContextualHubsForBriefing(null as unknown as LinkableBriefingCandidate, 2),
    ).toHaveLength(2);
  });

  it('groups all tools_faq guides into 3 calculator FAQ buckets with 100% coverage and isolates other-sector perspective essays', async () => {
    const faqCandidates: LinkableBriefingCandidate[] = [
      { slug: 'us-tax-deadline', title: '2026 미국주식 양도세 매도 마감, 12월 30일 오전 지나면 내년 세금', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-22T00:00:00Z' },
      { slug: 'spouse-gift-4m', title: '배우자 해외주식 증여, 4개월 종가평균 때문에 세금이 늘 수도 있을까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'hometax-self-file', title: '5월 해외주식 양도세 홈택스 셀프신고와 무신고 가산세 20%', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'fifo-vs-moving', title: '같은 미국주식 팔았는데 세금이 다르다? 선입선출과 이동평균 차이', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'child-150m-dependent', title: '자녀 해외주식 수익 150만 원, 양도세는 0원인데 연말정산은 탈락?', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'irp-1231-cutoff', title: '12월 31일 밤에 넣은 IRP는 세액공제 탈락? 연금저축 ISA 막차 마감 시간', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-23T00:00:00Z' },
      { slug: 'retirement-irp-21y', title: '퇴직금 IRP 21년 나눠 받으면 퇴직소득세 절반으로 줄까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'pension-15m-limit', title: '연금저축 연 1,500만 원 넘게 받으면 16.5% 세금 폭탄일까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'pension-600-irp-300', title: '연금저축 600만 원과 IRP 300만 원, 왜 나눠 넣으라고 할까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'productive-isa-2027', title: '2027년 생산적금융 ISA 전액 비과세, 기존 중개형과 둘 다 열까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'foreign-tax-credit-isa', title: '연금계좌 외국납부세액공제 시행, 미국 배당 ETF 다시 유리할까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'kr-us-etf-real-cost', title: '총보수 0.0047%인데 실부담은 20배? 국내상장 미국 ETF 비용 비교', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'dividend-10m-nhis', title: '미국주식 배당 1,000만 원 넘으면 건강보험료 피부양자 탈락할까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'nps-early-delay', title: '국민연금 5년 일찍 받으면 30% 감액, 몇 살 넘어야 연기수령이 이득일까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'trinity-4pct-rule', title: '은퇴 자금 4% 룰, 초반 폭락장 맞으면 몇 년 먼저 바닥날까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'retired-couple-354m', title: '은퇴 부부 생활비 월 354만 원, 국민연금 평균 68만 원으로 버틸까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'korea-net-worth-5eok', title: '2026년 한국 가구 순자산 평균 5억인데 중앙값은 2.4억, 왜 절반일까', sectorCode: 'other', editorialTrack: 'tools_faq', publishedAt: '2026-12-20T00:00:00Z' },
      // Perspective essay with sectorCode='other' MUST NOT be misclassified into tools_faq
      { slug: 'perspective-life-habits', title: '부자가 되는 방법, 단타 대신 매일 반복하는 질서', sectorCode: 'other', editorialTrack: 'perspective', publishedAt: '2026-12-23T00:00:00Z' },
      // Industry briefing MUST NOT appear in tools_faq
      { slug: 'industry-nvidia', title: '엔비디아 주가 반토막.. PER 13배, 과잉반응?', sectorCode: 'semiconductor_ai', editorialTrack: 'industry', publishedAt: '2026-12-16T00:00:00Z' },
    ];

    const groups = groupToolFaqBriefings(faqCandidates);
    expect(groups).toHaveLength(3);
    const allGroupedSlugs = groups.flatMap((g) => g.items.map((i) => i.slug));
    expect(allGroupedSlugs).toHaveLength(17);
    expect(new Set(allGroupedSlugs).size).toBe(17);
    expect(allGroupedSlugs).not.toContain('perspective-life-habits');
    expect(allGroupedSlugs).not.toContain('industry-nvidia');

    expect(classifyToolFaqBucket(faqCandidates[0]!)).toBe('us-stock-tax');
    expect(classifyToolFaqBucket(faqCandidates[5]!)).toBe('tax-saving-accounts');
    expect(classifyToolFaqBucket(faqCandidates[12]!)).toBe('dividend-retirement');
    expect(classifyToolFaqBucket(faqCandidates[13]!)).toBe('dividend-retirement');
    expect(groups.find((g) => g.bucket.id === 'us-stock-tax')?.items).toHaveLength(5);
    expect(groups.find((g) => g.bucket.id === 'tax-saving-accounts')?.items).toHaveLength(7);
    expect(groups.find((g) => g.bucket.id === 'dividend-retirement')?.items).toHaveLength(5);

    // Related-article ranking keeps `perspective` (`other`) strictly isolated from `tools_faq` (`other`)
    const relatedForPerspective = rankRelatedBriefingsForArticle(
      faqCandidates[17]!,
      faqCandidates,
      4,
    );
    expect(relatedForPerspective).toEqual([]);

    // D1 integration for fetchToolFaqGroupsForHub & fetchToolFaqBriefingsForCalculator
    const db = createSeededTestD1();
    try {
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, editorial_track, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at
          ) VALUES
            ('brf-faq-1', 'faq-us-tax-cutoff', 'published', '2026 미국주식 양도세 매도 마감', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '양도소득세 손익통산 정리', '해외주식 양도세', 'none', '2026-12-22T00:00:00Z'),
            ('brf-faq-2', 'faq-irp-cutoff', 'published', '연금저축 600만 원과 IRP 300만 원', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '연금저축과 중개형 ISA 세액공제', 'IRP 세액공제', 'none', '2026-12-22T00:00:00Z'),
            ('brf-faq-3', 'faq-div-nhis', 'published', '미국주식 배당 1,000만 원 건보료 피부양자', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '배당소득세 금융소득종합과세 건보료', '배당 건보료', 'none', '2026-12-22T00:00:00Z'),
            ('brf-persp-1', 'persp-other-essay', 'published', '단타 없이 매일 쌓는 부의 태도', 'other', 'perspective', 'contrarian', 'US_KR', '', '', '', '', '', '', '', 5, '라운드의 시선 에세이', '단타를 멀리하는 태도', 'none', '2026-12-23T00:00:00Z')
        `)
        .run();

      const hubGroups = await fetchToolFaqGroupsForHub(db);
      const hubSlugs = hubGroups.flatMap((g) => g.items.map((i) => i.slug));
      expect(hubSlugs).toEqual(expect.arrayContaining(['faq-us-tax-cutoff', 'faq-irp-cutoff', 'faq-div-nhis']));
      expect(hubSlugs).not.toContain('persp-other-essay');

      const usTaxFaqs = await fetchToolFaqBriefingsForCalculator(db, 'us-stock-tax', 8);
      expect(usTaxFaqs.map((b) => b.slug)).toContain('faq-us-tax-cutoff');
      expect(usTaxFaqs.map((b) => b.slug)).not.toContain('persp-other-essay');
    } finally {
      db.close();
    }
  });

  it('prioritizes curated BRIEFING_HUB_PRESETS hubs, balances dividend-tax on /tools, backfills single-sector industry briefings, and formats sentence-boundary SERP meta descriptions', () => {
    // 1. Curated preset hubs win over keyword noise (pension-isa-us-dividend-foreign-tax-credit-2026 keeps BOTH tax-saving-accounts & dividend-tax)
    const pensionForeignTax: LinkableBriefingCandidate = {
      id: 'pft-1',
      slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
      title: '연금계좌 외국납부세액공제 시행, 미국 배당 ETF 다시 유리할까',
      summary: '복리 저축과 월급 자산 배분, 은퇴 노후 연금저축 ISA 비교',
      bodyMarkdown: '복리 저축 월급 폭락장 자산 배분 연금저축 중개형 ISA 미국 배당 ETF 비교',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      marketScope: 'KR',
      publishedAt: '2026-12-15T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(pensionForeignTax, 2).map((h) => h.id)).toEqual([
      'tax-saving-accounts',
      'us-etf-real-cost',
    ]);
    expect(selectContextualHubsForBriefing(pensionForeignTax, 3).map((h) => h.id)).toEqual([
      'tax-saving-accounts',
      'us-etf-real-cost',
      'dividend-tax',
    ]);

    // 2. Fallback order includes dividend-tax ahead of investor-life
    const zeroHitArticle: LinkableBriefingCandidate = {
      slug: 'neutral-semiconductor-note',
      title: '반도체 패키징 증설 점검',
      sectorCode: 'semiconductor_ai',
      marketScope: 'US',
      publishedAt: '2026-12-20T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(zeroHitArticle, 3).map((h) => h.id)).toEqual([
      'us-stock-tax',
      'tax-saving-accounts',
      'dividend-tax',
    ]);

    // 3. rankBriefingsForToolsHub includes primary dividend-tax guides alongside us-stock-tax & tax-saving-accounts
    const toolsPool: LinkableBriefingCandidate[] = [
      { slug: 'tax-guide-1', title: '해외주식 양도소득세 손익통산 250만 원', sectorCode: 'other', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'isa-guide-1', title: '연금저축 600만 원과 중개형 ISA 비교', sectorCode: 'other', publishedAt: '2026-12-20T00:00:00Z' },
      { slug: 'div-guide-1', title: '미국주식 배당금 2,000만 원 금융소득종합과세와 건보료 피부양자', sectorCode: 'other', publishedAt: '2026-12-20T00:00:00Z' },
    ];
    expect(rankBriefingsForToolsHub(toolsPool, 3).map((i) => i.slug)).toEqual([
      'tax-guide-1',
      'isa-guide-1',
      'div-guide-1',
    ]);

    // 4. Single-sector industry briefing (e.g. semco-apple-mlcc in materials_industrial) backfills same-topic then recent industry briefings, never tools_faq
    const industryPool: LinkableBriefingCandidate[] = [
      {
        id: 'semco',
        slug: 'semco-apple-mlcc-price-negotiation',
        title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
        sectorCode: 'materials_industrial',
        editorialTrack: 'industry',
        publishedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'power',
        slug: 'power-grid-transformer',
        title: '변압기 수주와 전력망 증설',
        sectorCode: 'power_energy',
        editorialTrack: 'industry',
        publishedAt: '2026-12-10T00:00:00Z',
      },
      {
        id: 'nvda',
        slug: 'nvidia-per-13',
        title: '엔비디아 PER 13배 점검',
        sectorCode: 'semiconductor_ai',
        editorialTrack: 'industry',
        publishedAt: '2026-12-18T00:00:00Z',
      },
      {
        id: 'faq-leak',
        slug: 'us-stock-tax-deadline',
        title: '미국주식 양도세 매도 마감',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-23T00:00:00Z',
      },
    ];
    const semcoRelated = rankRelatedBriefingsForArticle(industryPool[0]!, industryPool, 4);
    // power_energy shares the 'industry' research topic with materials_industrial, so it ranks before newer semiconductor_ai
    expect(semcoRelated.map((r) => r.slug)).toEqual(['power-grid-transformer', 'nvidia-per-13']);
    expect(semcoRelated.some((r) => r.slug === 'us-stock-tax-deadline')).toBe(false);

    // 5. buildSerpMetaDescription prefers sentence boundary, protects decimals, and handles long single-sentence & unsafe text
    const twoSentences =
      '2025년 선환급 폐지 이후 미국 배당에 이중과세 논란이 컸던 절세계좌가 2026년 7월 연금계좌 크레딧 상계 시행으로 한 번 더 바뀌었다. 재투자 단계와 인출 단계에서 실제로 달라지는 세금을 숫자로 따져봤다.';
    const serpCut = buildSerpMetaDescription(twoSentences, 105);
    expect(serpCut.length).toBeLessThanOrEqual(105);
    expect(serpCut.endsWith('바뀌었다.')).toBe(true);

    const decimalText =
      '삼성전자와 SK하이닉스의 분기 영업이익률이 13.5%에서 24.8%로 뛰는 구간에서 설비투자 부담과 현금흐름 변화를 함께 점검하면 수급 방향이 선명해진다.';
    const decimalCut = buildSerpMetaDescription(decimalText, 80);
    expect(decimalCut.length).toBeLessThanOrEqual(80);
    expect(decimalCut).not.toMatch(/13\.$/);
    expect(decimalCut.endsWith('…')).toBe(true);

    expect(buildSerpMetaDescription('짧은 요약입니다.', 105)).toBe('짧은 요약입니다.');
    expect(buildSerpMetaDescription('정상\uD800요약\u0007문장', 105)).toBe('정상요약 문장');
    expect(buildSerpMetaDescription(null as unknown as string)).toBe('');
  });
});

describe('Briefing organic read-depth & bridge click telemetry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fires briefing_read_depth (50/90 once) and briefing_bridge_click (tool/related/followup)', () => {
    const gtagCalls: Array<unknown[]> = [];
    const winListeners = new Map<string, Set<EventListener>>();
    const docListeners = new Map<string, Set<EventListener>>();
    const add = (m: Map<string, Set<EventListener>>, t: string, fn: EventListener) => {
      if (!m.has(t)) m.set(t, new Set());
      m.get(t)!.add(fn);
    };
    const del = (m: Map<string, Set<EventListener>>, t: string, fn: EventListener) => {
      m.get(t)?.delete(fn);
    };

    const fillEl = { style: { transform: '' }, dataset: {} as Record<string, string> };
    const bodyEl = {
      dataset: { briefingSlug: 'pension-isa-2026', briefingTrack: 'tools_faq' },
      offsetHeight: 2000,
      getBoundingClientRect: () => ({ top: 200 - (winObj.scrollY as number) }),
    };

    const rafQueue: FrameRequestCallback[] = [];
    const flushRaf = () => {
      while (rafQueue.length > 0) {
        const cb = rafQueue.shift()!;
        cb(0);
      }
    };

    const winObj: Record<string, unknown> = {
      location: { hostname: 'roundfolio.net' },
      navigator: { webdriver: false },
      localStorage: { getItem: () => null },
      gtag: (...args: unknown[]) => gtagCalls.push(args),
      innerHeight: 1000,
      scrollY: 0,
      requestAnimationFrame: (cb: FrameRequestCallback) => {
        rafQueue.push(cb);
        return rafQueue.length;
      },
      cancelAnimationFrame: () => {},
      addEventListener: (t: string, fn: EventListener) => add(winListeners, t, fn),
      removeEventListener: (t: string, fn: EventListener) => del(winListeners, t, fn),
    };
    const docObj = {
      getElementById: (id: string) => (id === 'reading-progress-fill' ? fillEl : null),
      querySelector: (sel: string) => (sel === '[data-article-body]' ? bodyEl : null),
      addEventListener: (t: string, fn: EventListener) => add(docListeners, t, fn),
      removeEventListener: (t: string, fn: EventListener) => del(docListeners, t, fn),
    };

    vi.stubGlobal('window', winObj);
    vi.stubGlobal('document', docObj);

    initReadingProgressBar();
    initBriefingBridgeTracking();

    // Scroll to ~60%, then ~95%, then ~98% (each depth fires once)
    winObj.scrollY = 850;
    for (const fn of winListeners.get('scroll') ?? []) fn({} as Event);
    flushRaf();
    winObj.scrollY = 1450;
    for (const fn of winListeners.get('scroll') ?? []) fn({} as Event);
    flushRaf();
    winObj.scrollY = 1500;
    for (const fn of winListeners.get('scroll') ?? []) fn({} as Event);
    flushRaf();

    // Click tool bridge, related report, and followup briefing links
    const dispatchAnchor = (opts: { href: string; isTool?: boolean; inRelated?: boolean; inFollowup?: boolean }) => {
      const anchor = {
        getAttribute: (k: string) => (k === 'href' ? opts.href : null),
        matches: (sel: string) => Boolean(opts.isTool && sel.includes('data-briefing-bridge-tool')),
        closest: (sel: string) => {
          if (sel === 'a[href]') return anchor;
          if (sel === '#related-reports' && opts.inRelated) return {};
          if (sel === '#followup-logs' && opts.inFollowup) return {};
          return null;
        },
      };
      for (const fn of docListeners.get('click') ?? []) {
        fn({ target: anchor, defaultPrevented: false } as unknown as Event);
      }
    };

    dispatchAnchor({ href: '/tools/dividend-tax?kr=600&us=1600', isTool: true });
    dispatchAnchor({ href: '/briefings/next-note', inRelated: true });
    dispatchAnchor({ href: '/briefings/followup-note', inFollowup: true });

    // In-body [data-article-body] links to /tools, /investor-life, and /briefings/ also fire bridge clicks
    const dispatchInBodyAnchor = (href: string) => {
      const anchor = {
        getAttribute: (k: string) => (k === 'href' ? href : null),
        matches: () => false,
        closest: (sel: string) => {
          if (sel === 'a[href]') return anchor;
          if (sel === '[data-article-body]') return bodyEl;
          return null;
        },
      };
      for (const fn of docListeners.get('click') ?? []) {
        fn({ target: anchor, defaultPrevented: false } as unknown as Event);
      }
    };
    dispatchInBodyAnchor('/investor-life');
    dispatchInBodyAnchor('/briefings/inline-sibling');

    expect(gtagCalls).toEqual([
      ['event', 'briefing_read_depth', { slug: 'pension-isa-2026', depth_pct: 50, track: 'tools_faq' }],
      ['event', 'briefing_read_depth', { slug: 'pension-isa-2026', depth_pct: 90, track: 'tools_faq' }],
      ['event', 'briefing_bridge_click', { slug: 'pension-isa-2026', target_type: 'tool', target_href: '/tools/dividend-tax' }],
      ['event', 'briefing_bridge_click', { slug: 'pension-isa-2026', target_type: 'related', target_href: '/briefings/next-note' }],
      ['event', 'briefing_bridge_click', { slug: 'pension-isa-2026', target_type: 'followup', target_href: '/briefings/followup-note' }],
      ['event', 'briefing_bridge_click', { slug: 'pension-isa-2026', target_type: 'tool', target_href: '/investor-life' }],
      ['event', 'briefing_bridge_click', { slug: 'pension-isa-2026', target_type: 'related', target_href: '/briefings/inline-sibling' }],
    ]);
  });
});

describe('Cycle 2 topic-cluster linking, keyword hygiene, calculator FAQ ranking & smart 404 recovery', () => {
  it('restores investor-life as #1 hub for all 4 C-axis briefings and fixes dividend-tax & AI hardware keyword bleeding', () => {
    const cAxisBriefings: LinkableBriefingCandidate[] = [
      {
        slug: 'korea-household-net-worth-2026-mean-vs-median',
        title: '2026년 한국 가구 순자산 평균 5억인데 중앙값은 2.4억, 왜 절반일까',
        summary: '가계금융복지조사 연령대별 순자산과 은퇴 준비',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T08:30:00Z',
      },
      {
        slug: 'korea-retirement-living-cost-354m-pension-gap-2026',
        title: '은퇴 부부 생활비 월 354만 원, 국민연금 평균 68만 원으로 버틸까',
        summary: '적정생활비와 국민연금 부족분 역산',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T08:50:00Z',
      },
      {
        slug: 'national-pension-2026-reform-early-vs-deferred-breakeven',
        title: '국민연금 5년 일찍 받으면 30% 감액, 몇 살 넘어야 연기수령이 이득일까',
        summary: '조기수령과 연기수령 손익분기 나이',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T10:00:00Z',
      },
      {
        slug: 'trinity-4-percent-rule-sequence-risk-cash-bucket',
        title: '은퇴 자금 4% 룰, 초반 폭락장 맞으면 몇 년 먼저 바닥날까',
        summary: '시퀀스 리스크와 현금 버킷 전략',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T10:20:00Z',
      },
    ];
    for (const item of cAxisBriefings) {
      const hubs = selectContextualHubsForBriefing(item, 2);
      expect(hubs[0]?.id, item.slug).toBe('investor-life');
    }

    // Dividend + NHIS article must prioritize dividend-tax ahead of us-stock-tax
    const dividendNhis: LinkableBriefingCandidate = {
      slug: 'us-stock-dividend-vs-capital-gain-health-insurance',
      title: '미국주식 배당 1,000만 원 넘으면 건강보험료 피부양자 탈락할까',
      summary: '해외주식 양도차익은 0원이고 배당금은 건보료 피부양자와 금융소득종합과세에 합산된다.',
      bodyMarkdown: '양도소득세 250만 원 손익통산 부양가족 건보료 건강보험료 피부양자 금융소득종합과세 배당금',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-20T09:50:00Z',
    };
    expect(selectContextualHubsForBriefing(dividendNhis, 2).map((h) => h.id)).toEqual([
      'dividend-tax',
      'us-stock-tax',
    ]);

    // Hardware aging ("노후화") must not trigger investor-life on AI CapEx semiconductor research
    const aiCapex: LinkableBriefingCandidate = {
      slug: 'big-tech-ai-capex-fcf-negative-chip-demand',
      title: '빅테크 4사 중 3곳 현금흐름 마이너스, 엔비디아 AI 칩 수요는 버틸까',
      bodyMarkdown: '광케이블은 20년 쓰지만 AI 칩은 2~3년 만에 노후화된다.',
      sectorCode: 'semiconductor_ai',
      editorialTrack: 'industry',
      marketScope: 'US',
      publishedAt: '2026-12-23T00:00:00Z',
    };
    expect(scoreBriefingForHub(aiCapex, 'investor-life')).toBe(0);
    expect(selectContextualHubsForBriefing(aiCapex, 2).map((h) => h.id)).toEqual([
      'us-stock-tax',
      'tax-saving-accounts',
    ]);
  });

  it('cross-links dividend/NHIS sibling cluster and ranks calculator FAQ shelves by relevance', async () => {
    const pool: LinkableBriefingCandidate[] = [
      {
        slug: 'us-stock-dividend-vs-capital-gain-health-insurance',
        title: '미국주식 배당 1,000만 원 넘으면 건강보험료 피부양자 탈락할까',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T09:50:00Z',
      },
      {
        slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
        title: '연금계좌 외국납부세액공제 시행, 미국 배당 ETF 다시 유리할까',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T08:20:00Z',
      },
      {
        slug: 'national-pension-2026-reform-early-vs-deferred-breakeven',
        title: '국민연금 5년 일찍 받으면 30% 감액, 몇 살 넘어야 연기수령이 이득일까',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T10:00:00Z',
      },
      {
        slug: 'us-stock-dependent-1m-deduction-minor-gift',
        title: '자녀 해외주식 수익 150만 원, 양도세는 0원인데 연말정산은 탈락?',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T08:00:00Z',
      },
      {
        slug: 'us-stock-tax-fifo-vs-moving-average-brokers',
        title: '같은 미국주식 팔았는데 세금이 다르다? 선입선출과 이동평균 차이',
        sectorCode: 'other',
        editorialTrack: 'tools_faq',
        publishedAt: '2026-12-20T08:40:00Z',
      },
    ];
    const rel = rankRelatedBriefingsForArticle(pool[0]!, pool, 3).map((r) => r.slug);
    expect(rel).toEqual([
      'national-pension-2026-reform-early-vs-deferred-breakeven',
      'pension-isa-us-dividend-foreign-tax-credit-2026',
      'us-stock-dependent-1m-deduction-minor-gift',
    ]);

    const db = createSeededTestD1();
    try {
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, editorial_track, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at
          ) VALUES
            ('brf-c2-div', 'us-stock-dividend-vs-capital-gain-health-insurance', 'published', '미국주식 배당 1,000만 원 넘으면 건강보험료 피부양자 탈락할까', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '금융소득종합과세와 건보료 피부양자 기준', '배당금 건강보험료 건보료 피부양자', 'none', '2026-12-18T00:00:00Z'),
            ('brf-c2-ret', 'korea-household-net-worth-2026-mean-vs-median', 'published', '2026년 한국 가구 순자산 평균 5억인데 중앙값은 2.4억', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '가계금융복지조사 순자산', '순자산 중앙값 은퇴', 'none', '2026-12-23T00:00:00Z'),
            ('brf-c2-pft', 'pension-isa-us-dividend-foreign-tax-credit-2026', 'published', '연금계좌 외국납부세액공제 시행, 미국 배당 ETF 다시 유리할까', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '연금저축과 ISA 외국납부세액', '연금저축 중개형 ISA 배당금', 'none', '2026-12-19T00:00:00Z')
        `)
        .run();

      const divFaqs = await fetchToolFaqBriefingsForCalculator(db, 'dividend-retirement', 6);
      expect(divFaqs[0]?.slug).toBe('us-stock-dividend-vs-capital-gain-health-insurance');
      expect(divFaqs.map((b) => b.slug)).toContain('pension-isa-us-dividend-foreign-tax-credit-2026');
    } finally {
      db.close();
    }
  });

  it('matches retired D-track 404 slugs to live industry notes and retired tax slugs to tax FAQs + hub', () => {
    const liveCandidates = [
      { slug: 'year-end-pension-irp-deposit-deadline-isa-carryover', title: '12월 31일 밤에 넣은 IRP는 세액공제 탈락? 연금저축 ISA 막차 마감 시간', sectorCode: 'other' as const, editorialTrack: 'tools_faq' as const, publishedAt: '2026-12-23' },
      { slug: 'us-stock-tax-year-end-2026-sell-deadline-t1', title: '2026 미국주식 양도세 매도 마감, 12월 30일 오전 지나면 내년 세금', sectorCode: 'other' as const, editorialTrack: 'tools_faq' as const, publishedAt: '2026-12-22' },
      { slug: 'nvidia-halved-per-13-fcf-20-overreaction-or-peak', title: '엔비디아 주가 반토막.. PER 13배, 과잉반응? 정점 신호?', sectorCode: 'semiconductor_ai' as const, editorialTrack: 'industry' as const, publishedAt: '2026-12-22' },
      { slug: 'big-tech-ai-capex-fcf-negative-chip-demand', title: '빅테크 4사 중 3곳 현금흐름 마이너스, 엔비디아 AI 칩 수요는 버틸까', sectorCode: 'semiconductor_ai' as const, editorialTrack: 'industry' as const, publishedAt: '2026-12-21' },
      { slug: 'semco-apple-mlcc-price-negotiation', title: '삼성전기, 애플 MLCC 단가 인하 요구 거절', sectorCode: 'materials_industrial' as const, editorialTrack: 'industry' as const, publishedAt: '2026-12-19' },
      { slug: 'krw-jpy-820-travel-vs-hyundai', title: '엔화 820원, 여행주 웃는데 현대차는 부담?', sectorCode: 'macro_shift' as const, editorialTrack: 'industry' as const, publishedAt: '2026-12-20' },
    ];

    const foundry = rankRecoveryBriefingsForMissingPath(
      'tsmc-asml-samsung-foundry-high-na-euv-gap',
      liveCandidates,
      4,
    );
    expect(foundry.matchedByTopic).toBe(true);
    expect(foundry.briefings.slice(0, 3).map((b) => b.slug)).toEqual(
      expect.arrayContaining([
        'nvidia-halved-per-13-fcf-20-overreaction-or-peak',
        'big-tech-ai-capex-fcf-negative-chip-demand',
        'semco-apple-mlcc-price-negotiation',
      ]),
    );
    expect(foundry.briefings.slice(0, 3).every((b) => b.editorialTrack === 'industry')).toBe(true);

    const hyundaiEv = rankRecoveryBriefingsForMissingPath(
      'ev-slowdown-lges-ess-hyundai-toyota-hybrid',
      liveCandidates,
      4,
    );
    expect(hyundaiEv.matchedByTopic).toBe(true);
    expect(hyundaiEv.briefings[0]?.slug).toBe('krw-jpy-820-travel-vs-hyundai');

    const taxMissing = rankRecoveryBriefingsForMissingPath('/briefings/missing-isa-irp-tax', liveCandidates, 4);
    expect(taxMissing.matchedByTopic).toBe(true);
    expect(taxMissing.recommendedHub?.id).toBe('tax-saving-accounts');
    expect(taxMissing.briefings[0]?.slug).toBe('year-end-pension-irp-deposit-deadline-isa-carryover');

    const etfMissing = rankRecoveryBriefingsForMissingPath('/briefings/missing-sp500-etf-expense', liveCandidates, 4);
    expect(etfMissing.recommendedHub?.id).toBe('us-etf-real-cost');

    const pisaMissing = rankRecoveryBriefingsForMissingPath('/briefings/missing-productive-isa-2027', liveCandidates, 4);
    expect(pisaMissing.recommendedHub?.id).toBe('productive-isa');

    const depMissing = rankRecoveryBriefingsForMissingPath('/briefings/missing-dependent-1m-minor', liveCandidates, 4);
    expect(depMissing.recommendedHub?.id).toBe('dependent-1m-check');

    const unknown = rankRecoveryBriefingsForMissingPath('/totally-random-zzz-xyz', liveCandidates, 4);
    expect(unknown.matchedByTopic).toBe(false);
    expect(unknown.briefings).toHaveLength(4);
    expect(unknown.briefings[0]?.slug).toBe('year-end-pension-irp-deposit-deadline-isa-carryover');
  });

  it('routes Q1 Wave 1 calculator keys in fetchToolFaqBriefingsForCalculator to their matching FAQ guides first', async () => {
    const db = createSeededTestD1();
    try {
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, editorial_track, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at
          ) VALUES
            ('brf-q1-etf', 'korea-listed-us-etf-real-expense-ratio-comparison', 'published', '총보수 0.0047%인데 실부담은 20배? 국내상장 미국 ETF 비용 비교', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, 'S&P500 나스닥100 실부담비용률 비교', 'TIGER KODEX ACE 실부담비용', 'none', '2026-12-20T08:10:00Z'),
            ('brf-q1-pisa', 'productive-finance-isa-vs-brokerage-isa-2027', 'published', '2027년 생산적금융 ISA 전액 비과세, 기존 중개형과 둘 다 열까', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '청년형 ISA 소득공제와 중복 보유 비교', '생산적금융 ISA 국민성장형', 'none', '2026-12-20T09:20:00Z'),
            ('brf-q1-dep', 'us-stock-dependent-1m-deduction-minor-gift', 'published', '자녀 해외주식 수익 150만 원, 양도세는 0원인데 연말정산은 탈락?', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '부양가족 100만 원 인적공제 탈락 기준', '의료비 등록금 예외 공제', 'none', '2026-12-20T08:00:00Z'),
            ('brf-q1-div', 'us-stock-dividend-vs-capital-gain-health-insurance', 'published', '미국주식 배당 1,000만 원 넘으면 건강보험료 피부양자 탈락할까', 'other', 'tools_faq', 'regulation_policy', 'KR', '', '', '', '', '', '', '', 4, '배당소득세 금융소득종합과세 건보료', '건강보험료 피부양자', 'none', '2026-12-20T09:50:00Z')
        `)
        .run();

      const etfFaqs = await fetchToolFaqBriefingsForCalculator(db, 'us-etf-real-cost', 6);
      expect(etfFaqs[0]?.slug).toBe('korea-listed-us-etf-real-expense-ratio-comparison');

      const pisaFaqs = await fetchToolFaqBriefingsForCalculator(db, 'productive-isa', 6);
      expect(pisaFaqs[0]?.slug).toBe('productive-finance-isa-vs-brokerage-isa-2027');

      const depFaqs = await fetchToolFaqBriefingsForCalculator(db, 'dependent-1m-check', 6);
      expect(depFaqs[0]?.slug).toBe('us-stock-dependent-1m-deduction-minor-gift');

      const divFaqs = await fetchToolFaqBriefingsForCalculator(db, 'dividend-tax', 6);
      expect(divFaqs[0]?.slug).toBe('us-stock-dividend-vs-capital-gain-health-insurance');
    } finally {
      db.close();
    }
  });
});

describe('Cycle 1 CTR & 0-impression Q1 hub/scenario discovery (c1-ctr-links)', () => {
  it('surfaces Q1 calculators and matching /tools/scenarios deep-links for high-impression briefing topics without false positives', () => {
    // 1. Foreign tax credit + US dividend ETF briefing surfaces tax-saving-accounts, dividend-tax, and us-etf-real-cost
    const foreignTaxCreditEtf: LinkableBriefingCandidate = {
      slug: 'uncurated-foreign-tax-credit-us-dividend',
      title: '연금계좌 외국납부세액공제 시행, 미국 배당 ETF 다시 유리할까',
      summary: '중개형 ISA와 연금저축에서 미국 배당 분배금 과세이연 비교',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    const ftcHubs = selectContextualHubsForBriefing(foreignTaxCreditEtf, 3).map((h) => h.href);
    expect(ftcHubs).toEqual([
      '/tools/tax-saving-accounts',
      '/tools/dividend-tax',
      '/tools/us-etf-real-cost',
    ]);
    expect(selectRecommendedScenariosForBriefing(foreignTaxCreditEtf, 2)[0]?.href).toBe(
      '/tools/scenarios/us-etf-dividend-dow-isa-vs-pension',
    );

    const usDividendFtcOnly: LinkableBriefingCandidate = {
      slug: 'uncurated-us-dividend-ftc-nhis',
      title: '미국 배당주 외국납부세액공제와 건보료 피부양자 기준',
      summary: '금융소득 2,000만 원 초과 시 해외 배당 세금 계산',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(usDividendFtcOnly, 2)[0]?.href).toBe(
      '/tools/dividend-tax',
    );

    // 2. ETF real expense briefing (including spaced "S&P 500" / "나스닥 100") surfaces /tools/us-etf-real-cost #1
    const etfRealCostBriefing: LinkableBriefingCandidate = {
      slug: 'uncurated-sp500-nasdaq100-ter-check',
      title: '국내상장 S&P 500과 나스닥 100 ETF 실부담비용과 운용보수 차이',
      summary: '총보수와 기타비용, 매매중개수수료를 합친 실제 부담 비교',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(etfRealCostBriefing, 2).map((h) => h.href)).toEqual([
      '/tools/us-etf-real-cost',
      '/tools/tax-saving-accounts',
    ]);
    expect(
      selectRecommendedScenariosForBriefing(etfRealCostBriefing, 2).map((s) => s.href),
    ).toEqual([
      '/tools/scenarios/us-etf-sp500-real-cost-5-providers',
      '/tools/scenarios/us-etf-nasdaq100-real-cost-compare',
    ]);

    // 3. ISA briefings (생산적금융 ISA and general 중개형 ISA) reliably surface /tools/productive-isa
    const productiveIsaShort: LinkableBriefingCandidate = {
      slug: 'uncurated-productive-isa-vs-brokerage',
      title: '2027 생산적금융 ISA와 중개형 ISA 비교',
      summary: '국내주식 비과세와 해외 ETF 계좌 배분 기준',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(productiveIsaShort, 2).map((h) => h.href)).toEqual([
      '/tools/productive-isa',
      '/tools/tax-saving-accounts',
    ]);

    const brokerageIsaGuide: LinkableBriefingCandidate = {
      slug: 'uncurated-brokerage-isa-maturity',
      title: '중개형 ISA 비과세 한도와 3년 만기 풍차돌리기',
      summary: '서민형 ISA와 일반형 ISA 만기 이전 절세 비교',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(brokerageIsaGuide, 2).map((h) => h.href)).toContain(
      '/tools/productive-isa',
    );
    expect(
      selectRecommendedScenariosForBriefing(productiveIsaShort, 2).map((s) => s.href),
    ).toEqual(
      expect.arrayContaining([
        '/tools/scenarios/productive-isa-youth-dual-account',
        '/tools/scenarios/productive-isa-us-etf-investor-split',
      ]),
    );

    // 4. Dependent / spouse gift / FIFO vs moving-average briefings surface /tools/dependent-1m-check
    const dependentBriefing: LinkableBriefingCandidate = {
      slug: 'uncurated-dependent-1m-check',
      title: '부양가족 100만 원 초과 해외주식 수익과 연말정산 공제 탈락',
      summary: '자녀 해외주식 순매매차익과 의료비, 등록금 예외 공제 확인',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(dependentBriefing, 2)[0]?.href).toBe(
      '/tools/dependent-1m-check',
    );
    expect(selectRecommendedScenariosForBriefing(dependentBriefing, 1)[0]?.href).toBe(
      '/tools/scenarios/dependent-1m-child-180m-trap',
    );

    const fifoBriefing: LinkableBriefingCandidate = {
      slug: 'uncurated-fifo-vs-moving-avg',
      title: '같은 해외주식 팔았는데 양도세가 다르다? 선입선출과 이동평균 차이',
      summary: '취득가 계산 방식에 따른 양도차익과 100만 원 기준 점검',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(fifoBriefing, 2).map((h) => h.href)).toEqual([
      '/tools/us-stock-tax',
      '/tools/dependent-1m-check',
    ]);
    expect(selectRecommendedScenariosForBriefing(fifoBriefing, 2)[0]?.href).toBe(
      '/tools/scenarios/us-stock-tax-fifo-vs-moving-average',
    );

    const spouseGiftBriefing: LinkableBriefingCandidate = {
      slug: 'uncurated-spouse-gift-4m',
      title: '배우자 해외주식 증여, 4개월 종가평균과 1년 이월과세',
      summary: '증여 후 매도 차익에 따른 배우자 공제 탈락 주의점',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    expect(selectContextualHubsForBriefing(spouseGiftBriefing, 2).map((h) => h.href)).toEqual([
      '/tools/us-stock-tax',
      '/tools/dependent-1m-check',
    ]);
    expect(selectRecommendedScenariosForBriefing(spouseGiftBriefing, 2)[0]?.href).toBe(
      '/tools/scenarios/us-stock-tax-gain-30m',
    );

    // 5. Unrelated semiconductor briefing must NOT false-match any tax scenario
    const unrelatedSemi: LinkableBriefingCandidate = {
      slug: 'nvidia-battery-ampc-check',
      title: '엔비디아 AI 칩과 북미 배터리 AMPC 세액공제 점검',
      summary: 'Visual inspection and visa policy notes for foundry engineers',
      sectorCode: 'semiconductor_ai',
      editorialTrack: 'industry',
      marketScope: 'US',
      publishedAt: '2026-12-25T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(unrelatedSemi, 3)).toEqual([]);
  });

  it('wires all 3 legacy calculator pages to real Q1 companion calculators, verified /tools/scenarios/ deep-links, and clean SEO metadata', () => {
    const webToolsDir = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      'src',
      'pages',
      'tools',
    );
    const legacySpecs: ReadonlyArray<{
      toolId: CalculatorHubId;
      file: string;
      expectedQ1Hrefs: readonly string[];
      expectedSeoKeywords: readonly string[];
    }> = [
      {
        toolId: 'us-stock-tax',
        file: 'us-stock-tax.astro',
        expectedQ1Hrefs: ['/tools/dependent-1m-check', '/tools/us-etf-real-cost', '/tools/dividend-tax'],
        expectedSeoKeywords: ['해외주식 양도소득세 계산기', '미국주식 세금'],
      },
      {
        toolId: 'tax-saving-accounts',
        file: 'tax-saving-accounts.astro',
        expectedQ1Hrefs: ['/tools/us-etf-real-cost', '/tools/productive-isa', '/tools/dividend-tax'],
        expectedSeoKeywords: ['연금저축 IRP ISA 비교 계산기', '세액공제'],
      },
      {
        toolId: 'dividend-tax',
        file: 'dividend-tax.astro',
        expectedQ1Hrefs: ['/tools/us-etf-real-cost', '/tools/productive-isa', '/tools/dependent-1m-check'],
        expectedSeoKeywords: ['배당소득세 건보료 피부양자 계산기', '금융소득종합과세'],
      },
    ];

    const coveredScenarioSlugs = new Set<string>();
    const coveredQ1Tools = new Set<string>();

    const companionComponentPath = path.resolve(
      webToolsDir,
      '..',
      '..',
      'components',
      'tools',
      'ToolCompanionDiscovery.astro',
    );
    const companionComponentSrc = fs.readFileSync(companionComponentPath, 'utf-8');
    expect(companionComponentSrc).toContain('data-testid="tool-companion-discovery"');
    expect(companionComponentSrc).toContain('data-testid="tool-q1-companion-links"');
    expect(companionComponentSrc).toContain('discovery.scenarios.map');
    expect(companionComponentSrc).toContain('discovery.companionTools.map');
    expect(companionComponentSrc).not.toContain('backdrop-blur');
    expect(companionComponentSrc).not.toContain('rounded-2xl');
    expect(companionComponentSrc).not.toMatch(/border-l-\[3px\]|border-l-4/);

    for (const spec of legacySpecs) {
      const src = fs.readFileSync(path.join(webToolsDir, spec.file), 'utf-8');
      expect(src.split(/\r?\n/).length, `${spec.file} must stay under 700 lines`).toBeLessThan(700);
      expect(src).toContain(`getToolCompanionDiscovery('${spec.toolId}')`);
      expect(src).toContain('<ToolCompanionDiscovery');
      expect(src).toContain('discovery={companionDiscovery}');

      // Zero prohibited UI styles or raw markdown leaks in page templates
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('rounded-2xl');
      expect(src).not.toMatch(/border-l-\[3px\]|border-l-4/);

      // Verify sharpened SEO title & description stay synced and free of decorative punctuation
      const seoTitleMatch = src.match(/const seoTitle\s*=\s*'([^']+)'/);
      const seoDescMatch = src.match(/const seoDescription\s*=\s*\n?\s*'([^']+)'/);
      expect(seoTitleMatch?.[1], `${spec.file} seoTitle`).toBeTruthy();
      expect(seoDescMatch?.[1], `${spec.file} seoDescription`).toBeTruthy();
      expect(seoTitleMatch![1]!).not.toMatch(/[—:·'‘’]/);
      expect(seoDescMatch![1]!).not.toMatch(/[—:·'‘’]|\*\*|==/);
      for (const kw of spec.expectedSeoKeywords) {
        expect(`${seoTitleMatch![1]} ${seoDescMatch![1]}`).toContain(kw);
      }

      const discovery = getToolCompanionDiscovery(spec.toolId);
      expect(discovery.scenariosHubHref).toBe('/tools/scenarios');
      expect(discovery.companionTools.map((t) => t.href)).toEqual(spec.expectedQ1Hrefs);
      expect(discovery.scenarios.length).toBeGreaterThanOrEqual(4);

      for (const tool of discovery.companionTools) {
        coveredQ1Tools.add(tool.href);
      }
      for (const scenario of discovery.scenarios) {
        expect(scenario.href).toBe(`/tools/scenarios/${scenario.slug}`);
        expect(getScenarioBySlug(scenario.slug), `Invalid scenario slug ${scenario.slug}`).not.toBeNull();
        expect(scenario.title).not.toMatch(/[—:·'‘’]|\*\*|==/);
        expect(scenario.summary).not.toMatch(/[—:·'‘’]|\*\*|==/);
        coveredScenarioSlugs.add(scenario.slug);
      }
    }

    // All 4 zero-impression Q1/dividend calculators and all 12 published scenarios are covered
    for (const q1Href of [
      '/tools/us-etf-real-cost',
      '/tools/productive-isa',
      '/tools/dependent-1m-check',
      '/tools/dividend-tax',
    ]) {
      expect(coveredQ1Tools.has(q1Href), `Missing Q1 hub link ${q1Href}`).toBe(true);
    }
    const publishedSlugs = listPublishedScenarios().map((s) => s.slug);
    expect(SCENARIO_RECOMMENDATION_CARDS.map((c) => c.slug)).toEqual(publishedSlugs);
    for (const slug of publishedSlugs) {
      expect(coveredScenarioSlugs.has(slug), `Missing legacy cross-link for scenario ${slug}`).toBe(true);
    }
  });

  it('guarantees 1-hop crawl discovery of all 20 /tools/scenarios/<slug> URLs from parent calculators, /tools hub, /tools/scenarios directory, and sibling cross-links', () => {
    const webSrcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
    const scenarios = listPublishedScenarios();
    expect(scenarios).toHaveLength(20);
    expect(SCENARIO_CATEGORIES).toHaveLength(5);

    // 1. Every scenario belongs to its parent calculator's ToolCompanionDiscovery list (1 hop from parent calculator)
    for (const scenario of scenarios) {
      const parentToolId = (scenario.calculatorHref.split(/[?#]/, 1)[0] ?? '')
        .replace(/^\/tools\//, '') as CalculatorHubId;
      const discovery = getToolCompanionDiscovery(parentToolId);
      const linkedSlugs = discovery.scenarios.map((s) => s.slug);
      expect(
        linkedSlugs,
        `Parent calculator ${parentToolId} must link to ${scenario.slug} in 1 hop`,
      ).toContain(scenario.slug);
      const matched = discovery.scenarios.find((s) => s.slug === scenario.slug);
      expect(matched?.href).toBe(`/tools/scenarios/${scenario.slug}`);
    }

    // 2. /tools hub directly renders all 5 scenario categories and links all 20 canonical scenario URLs + /tools/scenarios
    const toolsHubSrc = fs.readFileSync(path.join(webSrcDir, 'pages', 'tools', 'index.astro'), 'utf-8');
    expect(toolsHubSrc).toContain('<ToolYearEndDeadlineStrip target="hub" />');
    expect(toolsHubSrc).toContain('data-testid="tools-scenarios-directory"');
    expect(toolsHubSrc).toContain('data-testid="tools-open-scenarios"');
    expect(toolsHubSrc).toContain('href="/tools/scenarios"');
    expect(toolsHubSrc).toContain('data-tools-hub-scenario={scenario.slug}');
    expect(toolsHubSrc).toContain('href={scenario.canonicalPath}');
    expect(toolsHubSrc).toContain('href={`/tools/scenarios#cat-${category.id}`}');
    expect(toolsHubSrc).toContain("data-grid-span={isLastOdd ? 'full' : undefined}");
    expect(toolsHubSrc).not.toMatch(/All 12|12가지|12개/);
    const groupedFromCategories = SCENARIO_CATEGORIES.flatMap((cat) =>
      listScenariosByCategory(cat.id).map((s) => s.canonicalPath),
    );
    expect(new Set(groupedFromCategories)).toEqual(new Set(scenarios.map((s) => s.canonicalPath)));

    // 3. /tools/scenarios directory links all 20 scenarios dynamically with zero hardcoded '12가지'
    const scenariosIndexSrc = fs.readFileSync(
      path.join(webSrcDir, 'pages', 'tools', 'scenarios', 'index.astro'),
      'utf-8',
    );
    expect(scenariosIndexSrc).toContain('data-scenario-card={scenario.slug}');
    expect(scenariosIndexSrc).toContain('href={scenario.canonicalPath}');
    expect(scenariosIndexSrc).toContain('data-testid="scenarios-parent-calculators"');
    expect(scenariosIndexSrc).not.toContain('12가지');
    const scenariosDescMatch = scenariosIndexSrc.match(/const seoDescription\s*=\s*\n?\s*`([^`]+)`/);
    expect(scenariosDescMatch?.[1]).toBeTruthy();
    expect(scenariosDescMatch![1]!).toContain('${scenarios.length}가지 실전 계산표입니다.');
    expect(scenariosDescMatch![1]!).not.toMatch(/[—:·'‘’]|\*\*|==/);

    // 4. scenarios/[slug].astro wires canonical parent tool link, category anchor breadcrumb, and same-calculator sibling cross-links
    const scenarioDetailSrc = fs.readFileSync(
      path.join(webSrcDir, 'pages', 'tools', 'scenarios', '[slug].astro'),
      'utf-8',
    );
    expect(scenarioDetailSrc).toContain('data-testid="scenario-parent-tool-link"');
    expect(scenarioDetailSrc).toContain('href={parentToolPath}');
    expect(scenarioDetailSrc).toContain('href={`/tools/scenarios#cat-${scenario.category}`}');
    expect(scenarioDetailSrc).toContain('data-scenario-sibling={sib.slug}');
    expect(scenarioDetailSrc).toContain("item.calculatorHref.split(/[?#]/, 1)[0]");

    // 5. ToolCompanionDiscovery.astro wires semantic landmark and zero-JS companion click attributes
    const companionSrc = fs.readFileSync(
      path.join(webSrcDir, 'components', 'tools', 'ToolCompanionDiscovery.astro'),
      'utf-8',
    );
    expect(companionSrc).toContain('data-tool-discovery-id={discovery.toolId}');
    expect(companionSrc).toContain('data-tool-next-from={discovery.toolId}');
    expect(companionSrc).toContain('data-tool-next-to={tool.id}');

    // 6. All 4 SSR Astro templates keep 0 KB client JS and obey GEMINI.md UI hygiene
    for (const [label, src] of [
      ['tools/index.astro', toolsHubSrc],
      ['scenarios/index.astro', scenariosIndexSrc],
      ['scenarios/[slug].astro', scenarioDetailSrc],
      ['ToolCompanionDiscovery.astro', companionSrc],
    ] as const) {
      expect(src, `${label} must ship 0 KB client JS`).not.toMatch(/<script\b/i);
      expect(src, `${label} must not hydrate React islands`).not.toMatch(/\bclient:/);
      expect(src, `${label} no backdrop-blur`).not.toContain('backdrop-blur');
      expect(src, `${label} no rounded-2xl`).not.toContain('rounded-2xl');
      expect(src, `${label} no AI callout left border`).not.toMatch(/border-l-\[3px\]|border-l-4/);
    }
  });

  it('mounts ToolCompanionDiscovery on all 6 calculator Astro pages with verified 1-hop scenarios, distinct headings, and 0 KB JS on Q1 pages', () => {
    const webToolsDir = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      'src',
      'pages',
      'tools',
    );
    const allCalculatorSpecs: ReadonlyArray<{
      toolId: CalculatorHubId;
      file: string;
      isZeroClientJsQ1: boolean;
      expectedCompanionHrefs: readonly string[];
    }> = [
      {
        toolId: 'us-stock-tax',
        file: 'us-stock-tax.astro',
        isZeroClientJsQ1: false,
        expectedCompanionHrefs: ['/tools/dependent-1m-check', '/tools/us-etf-real-cost', '/tools/dividend-tax'],
      },
      {
        toolId: 'tax-saving-accounts',
        file: 'tax-saving-accounts.astro',
        isZeroClientJsQ1: false,
        expectedCompanionHrefs: ['/tools/us-etf-real-cost', '/tools/productive-isa', '/tools/dividend-tax'],
      },
      {
        toolId: 'dividend-tax',
        file: 'dividend-tax.astro',
        isZeroClientJsQ1: true,
        expectedCompanionHrefs: ['/tools/us-etf-real-cost', '/tools/productive-isa', '/tools/dependent-1m-check'],
      },
      {
        toolId: 'us-etf-real-cost',
        file: 'us-etf-real-cost.astro',
        isZeroClientJsQ1: true,
        expectedCompanionHrefs: ['/tools/tax-saving-accounts', '/tools/productive-isa', '/tools/dividend-tax'],
      },
      {
        toolId: 'productive-isa',
        file: 'productive-isa.astro',
        isZeroClientJsQ1: true,
        expectedCompanionHrefs: ['/tools/tax-saving-accounts', '/tools/us-etf-real-cost', '/tools/dividend-tax'],
      },
      {
        toolId: 'dependent-1m-check',
        file: 'dependent-1m-check.astro',
        isZeroClientJsQ1: true,
        expectedCompanionHrefs: ['/tools/us-stock-tax', '/tools/dividend-tax', '/tools/tax-saving-accounts'],
      },
    ];

    for (const spec of allCalculatorSpecs) {
      const src = fs.readFileSync(path.join(webToolsDir, spec.file), 'utf-8');
      expect(src.split(/\r?\n/).length, `${spec.file} line cap`).toBeLessThan(700);
      expect(src, `${spec.file} ToolCompanionDiscovery import`).toContain(
        "import ToolCompanionDiscovery from '../../components/tools/ToolCompanionDiscovery.astro';",
      );
      expect(src, `${spec.file} getToolCompanionDiscovery call`).toContain(
        `getToolCompanionDiscovery('${spec.toolId}')`,
      );
      expect(src, `${spec.file} mounts ToolCompanionDiscovery`).toContain('<ToolCompanionDiscovery');
      expect(src, `${spec.file} passes discovery prop`).toContain('discovery={companionDiscovery}');
      expect(src, `${spec.file} links #tool-scenarios in jump nav`).toContain('href="#tool-scenarios"');

      // Tier 2.5 placement right after #tool-guide and before #tool-next-tools
      const guideIdx = src.indexOf('id="tool-guide"');
      const discoveryIdx = src.indexOf('<ToolCompanionDiscovery');
      const nextToolsIdx = src.indexOf('id="tool-next-tools"');
      expect(guideIdx, `${spec.file} has #tool-guide`).toBeGreaterThan(-1);
      expect(discoveryIdx, `${spec.file} mounts discovery after #tool-guide`).toBeGreaterThan(guideIdx);
      expect(nextToolsIdx, `${spec.file} mounts discovery before #tool-next-tools`).toBeGreaterThan(discoveryIdx);

      const headingMatch = src.match(/<ToolCompanionDiscovery[\s\S]*?heading="([^"]+)"/);
      expect(headingMatch?.[1], `${spec.file} discovery heading`).toBeTruthy();
      expect(headingMatch![1], `${spec.file} must not duplicate ToolSocialLandingBanner heading`).not.toBe(
        '다음 절세 체크',
      );
      expect(headingMatch![1], `${spec.file} AGENTS.md clean heading`).not.toMatch(/[—:·'‘’]|\*\*|==/);

      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('rounded-2xl');
      expect(src).not.toMatch(/border-l-\[3px\]|border-l-4/);
      if (spec.isZeroClientJsQ1) {
        expect(src, `${spec.file} must not hydrate React islands`).not.toMatch(/\bclient:/);
        expect(src, `${spec.file} must not inline script tags`).not.toMatch(/<script\b/i);
      }

      const discovery = getToolCompanionDiscovery(spec.toolId);
      expect(discovery.scenariosHubHref).toBe('/tools/scenarios');
      expect(discovery.companionTools.map((t) => t.href)).toEqual(spec.expectedCompanionHrefs);
      expect(discovery.scenarios.length).toBeGreaterThanOrEqual(4);
      for (const scenario of discovery.scenarios) {
        expect(getScenarioBySlug(scenario.slug), `${spec.toolId} scenario ${scenario.slug}`).not.toBeNull();
      }
    }
  });

  it('registers all Cycle 6 and Cycle 8 scenarios (20 total) in SCENARIO_RECOMMENDATION_CARDS, keyword routing, and tool companion discovery', () => {
    const newSlugs = [
      'tax-saving-pension-600-irp-300-refund',
      'tax-saving-isa-maturity-300m-transfer',
      'us-stock-tax-loss-harvesting-rebuy',
      'us-stock-tax-spouse-gift-30m',
      'us-stock-tax-may-filing-20m',
      'tax-saving-salary-80m-combo',
      'dependent-1m-parents-senior-cliff',
      'dividend-tax-25m-isa-split',
    ] as const;

    expect(SCENARIO_RECOMMENDATION_CARDS).toHaveLength(20);
    const registeredSlugs = SCENARIO_RECOMMENDATION_CARDS.map((card) => card.slug);
    for (const slug of newSlugs) {
      expect(registeredSlugs, `Missing scenario slug ${slug}`).toContain(slug);
    }
    for (const card of SCENARIO_RECOMMENDATION_CARDS) {
      expect(card.href).toBe(`/tools/scenarios/${card.slug}`);
      expect(card.keywords.length, `${card.slug} routing keywords`).toBeGreaterThanOrEqual(4);
      expect(card.relatedHubIds.length, `${card.slug} relatedHubIds`).toBeGreaterThanOrEqual(1);
      expect(card.title, `${card.slug} title`).not.toMatch(/[—:·'‘’]|\*\*|==/);
      expect(card.summary, `${card.slug} summary`).not.toMatch(/[—:·'‘’]|\*\*|==/);
    }

    // Briefing keyword recommendations hit each of the Cycle 6 & Cycle 8 scenarios #1
    const pensionIrpBriefing: LinkableBriefingCandidate = {
      slug: 'c6-test-pension-irp-900m',
      title: '연금저축 600만 원과 IRP 300만 원, 총 900만 원 연금 세액공제 환급 비교',
      summary: '총급여 구간별 세액공제 한도와 중도해지 기타소득세 주의점',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-26T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(pensionIrpBriefing, 2)[0]?.slug).toBe(
      'tax-saving-pension-600-irp-300-refund',
    );
    expect(selectContextualHubsForBriefing(pensionIrpBriefing, 2)[0]?.href).toBe(
      '/tools/tax-saving-accounts',
    );

    const isaMaturityBriefing: LinkableBriefingCandidate = {
      slug: 'c6-test-isa-maturity-300m',
      title: 'ISA 만기 60일 내 연금전환, 300만 원 추가 세액공제 계산',
      summary: '중개형 ISA 만기 전환과 3년 풍차돌리기 절세 비교',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-26T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(isaMaturityBriefing, 2)[0]?.slug).toBe(
      'tax-saving-isa-maturity-300m-transfer',
    );
    expect(selectContextualHubsForBriefing(isaMaturityBriefing, 2).map((h) => h.href)).toEqual([
      '/tools/tax-saving-accounts',
      '/tools/productive-isa',
    ]);

    const lossHarvestingBriefing: LinkableBriefingCandidate = {
      slug: 'c6-test-tlh-rebuy',
      title: '해외주식 연말 손익통산과 당일 재매수, 한국은 워시세일 규정이 없을까',
      summary: '손실 확정 후 즉시 재매수로 양도세 0원 만드는 조건과 T+1 매도 마감',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-26T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(lossHarvestingBriefing, 2)[0]?.slug).toBe(
      'us-stock-tax-loss-harvesting-rebuy',
    );
    expect(selectContextualHubsForBriefing(lossHarvestingBriefing, 2)[0]?.href).toBe(
      '/tools/us-stock-tax',
    );

    const spouseGift30mBriefing: LinkableBriefingCandidate = {
      slug: 'c6-test-spouse-gift-6eok',
      title: '미국주식 수익 3,000만 원 배우자 증여, 6억 공제와 1년 이월과세 정리',
      summary: '증여세 0원 한도와 2개월 평균 평가 기준 비교',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-26T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(spouseGift30mBriefing, 2)[0]?.slug).toBe(
      'us-stock-tax-spouse-gift-30m',
    );

    const mayFilingBriefing: LinkableBriefingCandidate = {
      slug: 'c8-test-may-filing-20m',
      title: '미국주식 2,000만 원 5월 확정신고, 증권사 대행과 무신고 가산세 20% 비교',
      summary: '위택스 지방소득세 납부와 기한후신고 납부지연 가산세 정리',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-26T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(mayFilingBriefing, 2)[0]?.slug).toBe(
      'us-stock-tax-may-filing-20m',
    );

    const salary80mBriefing: LinkableBriefingCandidate = {
      slug: 'c8-test-salary-80m-combo',
      title: '총급여 8,000만 원 직장인 절세계좌 조합, 5,500만 초과 13.2% 118만 8,000원 환급',
      summary: '연금저축과 중개형 ISA 조합 15년 시뮬레이션',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-26T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(salary80mBriefing, 2)[0]?.slug).toBe(
      'tax-saving-salary-80m-combo',
    );

    const seniorParentBriefing: LinkableBriefingCandidate = {
      slug: 'c8-test-senior-parent-cliff',
      title: '만 70세 부모님 해외주식 양도차익, 경로우대 포함 250만 원 소득공제 탈락 주의',
      summary: '노부모 직계존속 부모 부양가족 연말정산 공제 유지 조건',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-26T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(seniorParentBriefing, 2)[0]?.slug).toBe(
      'dependent-1m-parents-senior-cliff',
    );

    const div25mBriefing: LinkableBriefingCandidate = {
      slug: 'c8-test-div-25m-isa-split',
      title: '연 배당 2,500만 원 ISA 분산 전략, 금융소득종합과세와 보수외 건보료 피하기',
      summary: '중개형 ISA 배당 분산으로 직장인 보수외와 피부양자 탈락 방어',
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      publishedAt: '2026-12-26T00:00:00Z',
    };
    expect(selectRecommendedScenariosForBriefing(div25mBriefing, 2)[0]?.slug).toBe(
      'dividend-tax-25m-isa-split',
    );

    // Companion discovery wires all Cycle 6 & Cycle 8 scenarios into their parent & cross-linked calculators
    const taxSavingDiscovery = getToolCompanionDiscovery('tax-saving-accounts');
    expect(taxSavingDiscovery.scenarios.slice(0, 3).map((s) => s.slug)).toEqual([
      'tax-saving-pension-600-irp-300-refund',
      'tax-saving-isa-maturity-300m-transfer',
      'tax-saving-salary-80m-combo',
    ]);

    const usStockDiscovery = getToolCompanionDiscovery('us-stock-tax');
    expect(usStockDiscovery.scenarios.map((s) => s.slug)).toEqual(
      expect.arrayContaining([
        'us-stock-tax-loss-harvesting-rebuy',
        'us-stock-tax-spouse-gift-30m',
        'us-stock-tax-may-filing-20m',
        'dependent-1m-parents-senior-cliff',
      ]),
    );

    const dependentDiscovery = getToolCompanionDiscovery('dependent-1m-check');
    expect(dependentDiscovery.scenarios.map((s) => s.slug)).toContain(
      'dependent-1m-parents-senior-cliff',
    );

    const dividendDiscovery = getToolCompanionDiscovery('dividend-tax');
    expect(dividendDiscovery.scenarios.map((s) => s.slug)).toContain(
      'dividend-tax-25m-isa-split',
    );

    const productiveIsaDiscovery = getToolCompanionDiscovery('productive-isa');
    expect(productiveIsaDiscovery.scenarios.map((s) => s.slug)).toEqual(
      expect.arrayContaining([
        'tax-saving-isa-maturity-300m-transfer',
        'dividend-tax-25m-isa-split',
      ]),
    );
  });
});



