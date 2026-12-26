import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import type { SectorCode, SectorRecord } from '@second-order/shared';
import { ResearchArchive } from '../src/components/ResearchArchive.js';
import type { BriefingFeedItem } from '../src/lib/feed-filter.js';
import { buildResearchArchiveView } from '../src/lib/research-archive.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { GET as sitemapGet } from '../src/pages/sitemap.xml.js';

function makeBriefing(
  id: string,
  sectorCode: SectorCode,
  title: string,
  extra: Partial<BriefingFeedItem> = {},
): BriefingFeedItem {
  return {
    kind: 'briefing',
    id,
    slug: `slug-${id}`,
    title,
    summary: `${title} 요약`,
    excerpt: `${title} 발췌`,
    coverImageUrl: '',
    sectorCode,
    editorialTrack: sectorCode === 'other' ? 'tools_faq' : 'industry',
    signalType: 'bottleneck',
    marketScope: 'US_KR',
    thesisStatus: 'watching',
    confidencePct: null,
    readableCharCount: 1800,
    readingMinutes: 4,
    hasTable: false,
    hasChart: false,
    followupCount: 0,
    latestFollowupDate: null,
    sourceName: '',
    sourceUrl: '',
    sourceFactSummary: '',
    surfaceNews: '',
    hiddenMechanism: '',
    secondOrderImpact: '',
    counterScenario: '',
    nonObviousScore: 80,
    editorNote: '',
    isPinned: false,
    publishedAt: '2026-12-04T00:00:00.000Z',
    issueSlug: null,
    issueTitle: null,
    companies: [],
    ...extra,
  };
}

describe('Standalone /research 2-tier archive view builder & sitemap integration', () => {
  const sampleItems: BriefingFeedItem[] = [
    makeBriefing('1', 'macro_shift', '엔화 820원, 여행주 웃는데 현대차는 부담?', {
      companies: [
        {
          id: 'c-hyundai',
          entityType: 'listed_stock',
          market: 'KR',
          ticker: '005380',
          tvSymbol: 'KRX:005380',
          nameKo: '현대차',
          nameEn: 'Hyundai Motor',
          impactDirection: 'pressure',
        },
      ],
    }),
    makeBriefing('2', 'semiconductor_ai', '삼성전기, 애플 MLCC 단가 인하 요구 거절', {
      companies: [
        {
          id: 'c-semco',
          entityType: 'listed_stock',
          market: 'KR',
          ticker: '009150',
          tvSymbol: 'KRX:009150',
          nameKo: '삼성전기',
          nameEn: 'Samsung Electro-Mechanics',
          impactDirection: 'benefit',
        },
      ],
    }),
    makeBriefing('3', 'semiconductor_ai', 'HBM4 본딩 장비 공급망 변화'),
    makeBriefing('4', 'semiconductor_ai', 'AI 서버 기판 리드타임 확대'),
    makeBriefing('5', 'power_energy', '변압기 납기 3년, 미국 전력망 증설'),
    makeBriefing('6', 'defense_shipbuilding', '유럽 방산 수주 잔고와 엔진 병목'),
    // Calculator FAQ guides (`tools_faq`) — excluded from /research shelves and moved to /tools#tools-faq
    makeBriefing('7', 'other', '자녀 해외주식 부양가족 100만 원 공제 기준'),
    makeBriefing('8', 'other', '연금저축 600만 원과 IRP 300만 원 비교'),
    makeBriefing('9', 'other', '2026년 한국 가구 순자산 평균과 중앙값'),
  ];

  it('excludes tools_faq guides from /research, builds 4-sector industry shelves, hides empty topics, and auto-hides perspectives when 0 exist', () => {
    const view = buildResearchArchiveView(sampleItems, {
      topic: null,
      query: '',
      shelfLimit: 2,
    });

    expect(view.mode).toBe('shelves');
    expect(view.totalCount).toBe(6);
    expect(view.perspectiveCount).toBe(0);
    expect(view.industryCount).toBe(6);
    expect(view.featuredPerspective).toBeNull();
    expect(view.secondaryPerspectives).toEqual([]);

    // consumer (소비·바이오) has 0 posts -> hidden; tools_faq (7, 8, 9) excluded completely
    expect(view.activeTopics.map((t) => [t.topic.id, t.count])).toEqual([
      ['economy', 1],
      ['tech', 3],
      ['industry', 2],
    ]);

    expect(view.shelves.map((s) => s.topic.id)).toEqual(['economy', 'tech', 'industry']);

    const techShelf = view.shelves.find((s) => s.topic.id === 'tech')!;
    expect(techShelf.items).toHaveLength(2);
    expect(techShelf.totalCount).toBe(3);
    expect(techShelf.hasMore).toBe(true);

    // power_energy + defense_shipbuilding are bundled cleanly into industry
    const industryShelf = view.shelves.find((s) => s.topic.id === 'industry')!;
    expect(industryShelf.items.map((i) => i.id)).toEqual(['5', '6']);
    expect(industryShelf.hasMore).toBe(false);
    expect(view.otherItems).toEqual([]);

    // SSR markup omits round-perspectives-section cleanly when 0 published perspectives exist
    const ssrHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: sampleItems,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: false,
        initialTopic: null,
        initialQuery: '',
      }),
    );
    expect(ssrHtml).not.toContain('data-testid="round-perspectives-section"');
    expect(ssrHtml).toContain('data-testid="industry-research-section"');
    expect(ssrHtml).not.toContain('slug-7');
    expect(ssrHtml).not.toContain('slug-8');
  });

  it('splits perspective essays into top 라운드의 시선 hero + secondary grid (even when sectorCode is other) while keeping industry below', () => {
    const withPerspectives: BriefingFeedItem[] = [
      makeBriefing('p1', 'semiconductor_ai', 'AI 생산성의 역설, 고객이 사라지면', {
        editorialTrack: 'perspective',
        coverImageUrl: '/illustrations/paradox.webp',
        publishedAt: '2026-12-23T00:00:00.000Z',
      }),
      makeBriefing('p2', 'other', '단타 없이 부를 쌓는 매일의 질서', {
        editorialTrack: 'perspective',
        coverImageUrl: '/illustrations/habits.webp',
        publishedAt: '2026-12-22T00:00:00.000Z',
      }),
      ...sampleItems,
    ];

    const view = buildResearchArchiveView(withPerspectives, {
      topic: null,
      query: '',
      shelfLimit: 4,
    });

    expect(view.perspectiveCount).toBe(2);
    expect(view.industryCount).toBe(6);
    expect(view.totalCount).toBe(8);
    expect(view.featuredPerspective?.id).toBe('p1');
    expect(view.secondaryPerspectives.map((i) => i.id)).toEqual(['p2']);
    // Perspective posts must not duplicate into bottom industry shelves
    const allIndustryIds = view.shelves.flatMap((s) => s.items.map((i) => i.id));
    expect(allIndustryIds).not.toContain('p1');
    expect(allIndustryIds).not.toContain('p2');

    const html = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: withPerspectives,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: false,
        initialTopic: null,
        initialQuery: '',
      }),
    );

    expect(html).toContain('data-testid="round-perspectives-section"');
    expect(html).toContain('라운드의 시선');
    expect(html).toContain('산업·기업 추적 노트');
    expect(html).toContain('/illustrations/paradox.webp');
    expect(html).toContain('bg-[#F9F8F6]');
    expect(html).toContain('slug-p2');
    expect(html).not.toContain('slug-7');
  });

  it('returns the full list in focused topic mode and handles empty topics gracefully', () => {
    const techView = buildResearchArchiveView(sampleItems, {
      topic: 'tech',
      query: '',
      shelfLimit: 2,
    });

    expect(techView.mode).toBe('focused');
    expect(techView.selectedTopicDef?.id).toBe('tech');
    expect(techView.focusedItems.map((i) => i.id)).toEqual(['2', '3', '4']);
    expect(techView.shelves).toHaveLength(0);

    const emptyConsumerView = buildResearchArchiveView(sampleItems, {
      topic: 'consumer',
      query: '',
    });
    expect(emptyConsumerView.mode).toBe('focused');
    expect(emptyConsumerView.selectedTopicDef?.id).toBe('consumer');
    expect(emptyConsumerView.focusedItems).toHaveLength(0);
  });

  it('filters across titles and company tickers/names in search mode (including perspective, excluding tools_faq)', () => {
    const itemsWithPerspective: BriefingFeedItem[] = [
      makeBriefing('p1', 'macro_shift', '국가는 사기업이 될까, 백만장자 이주와 한국', {
        editorialTrack: 'perspective',
      }),
      ...sampleItems,
    ];

    const globalSearch = buildResearchArchiveView(itemsWithPerspective, {
      topic: null,
      query: '005380',
    });
    expect(globalSearch.mode).toBe('search');
    expect(globalSearch.focusedItems.map((i) => i.id)).toEqual(['1']);

    const perspectiveSearch = buildResearchArchiveView(itemsWithPerspective, {
      topic: null,
      query: '백만장자',
    });
    expect(perspectiveSearch.mode).toBe('search');
    expect(perspectiveSearch.focusedItems.map((i) => i.id)).toEqual(['p1']);

    // tools_faq guides are excluded from /research search (they live in /tools#tools-faq)
    const excludedTaxSearch = buildResearchArchiveView(itemsWithPerspective, {
      topic: null,
      query: '부양가족',
    });
    expect(excludedTaxSearch.mode).toBe('search');
    expect(excludedTaxSearch.focusedItems).toHaveLength(0);

    const scopedSearch = buildResearchArchiveView(itemsWithPerspective, {
      topic: 'tech',
      query: '현대차',
    });
    expect(scopedSearch.mode).toBe('search');
    expect(scopedSearch.focusedItems).toHaveLength(0);
  });

  it('includes /research in /sitemap.xml alongside /', async () => {
    const db = createSeededTestD1();
    try {
      const ctx = {
        url: new URL('https://journal.example.com/sitemap.xml'),
        request: new Request('https://journal.example.com/sitemap.xml'),
        locals: {
          runtime: {
            env: {
              DB: db as never,
              PUBLIC_SITE_URL: 'https://journal.example.com',
            },
          },
        } as unknown as App.Locals,
      } as unknown as APIContext;

      const res = await sitemapGet(ctx);
      expect(res.status).toBe(200);
      const xml = await res.text();
      expect(xml).toContain('<loc>https://journal.example.com/</loc>');
      expect(xml).toContain('<loc>https://journal.example.com/research</loc>');
    } finally {
      db.close();
    }
  });

  it('guards NaN shelfLimit in buildResearchArchiveView so shelves never collapse to empty (RSI Cycle 61)', () => {
    const view = buildResearchArchiveView(sampleItems, {
      topic: null,
      query: '',
      shelfLimit: Number.NaN,
    });
    expect(view.mode).toBe('shelves');
    expect(view.shelves.length).toBeGreaterThan(0);
    expect(view.shelves.every((s) => s.items.length > 0)).toBe(true);

    // Cycle 106: non-array items, non-string query, and invalid topic during search fall back cleanly
    const badInputView = buildResearchArchiveView(null as unknown as typeof sampleItems, {
      topic: null,
      query: undefined as unknown as string,
    });
    expect(badInputView.mode).toBe('shelves');
    expect(badInputView.totalCount).toBe(0);

    const invalidTopicSearch = buildResearchArchiveView(sampleItems, {
      topic: 'nonexistent_topic' as unknown as 'tech',
      query: '현대차',
    });
    expect(invalidTopicSearch.mode).toBe('search');
    expect(invalidTopicSearch.focusedItems.length).toBeGreaterThan(0);
  });

  it('renders crawlable <a href="/research?topic=..."> links on 4-sector topic tabs and shelf-more controls in SSR markup', () => {
    const manyTech: BriefingFeedItem[] = [
      ...sampleItems,
      makeBriefing('10', 'semiconductor_ai', 'TSMC CoWoS 패키징 증설 병목'),
      makeBriefing('11', 'semiconductor_ai', 'ASML High-NA EUV 도입 속도'),
    ];

    const shelvesHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: manyTech,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: false,
        initialTopic: null,
        initialQuery: '',
      }),
    );

    expect(shelvesHtml).toContain('<a href="/research" data-research-topic="all" aria-current="page"');
    expect(shelvesHtml).toContain('<a href="/research?topic=tech" data-research-topic="tech"');
    expect(shelvesHtml).toContain('<a href="/research?topic=tech" data-shelf-more="tech"');
    expect(shelvesHtml).not.toContain('data-research-topic="guide"');
    expect(shelvesHtml).not.toMatch(/<button[^>]+data-research-topic=/);
    expect(shelvesHtml).not.toMatch(/<button[^>]+data-shelf-more=/);

    const focusedTechHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: manyTech,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: false,
        initialTopic: 'tech',
        initialQuery: '',
      }),
    );

    expect(focusedTechHtml).toContain('<a href="/research?topic=tech" data-research-topic="tech" aria-current="page"');
    // All 5 tech articles (beyond shelfLimit=4) are directly linked in SSR HTML for crawlers
    for (const id of ['2', '3', '4', '10', '11']) {
      expect(focusedTechHtml).toContain(`href="/briefings/slug-${id}"`);
    }
    expect(focusedTechHtml).toContain('<a href="/research"');
  });

  it('extracts featured companies appearing in >= 2 reports and renders crawlable quick-filter links', () => {
    const withSharedStocks: BriefingFeedItem[] = [
      ...sampleItems,
      makeBriefing('13', 'mobility_battery', '현대차 토요타 하이브리드 실적 비교', {
        companies: [
          {
            id: 'c-hyundai',
            entityType: 'listed_stock',
            market: 'KR',
            ticker: '005380',
            tvSymbol: 'KRX:005380',
            nameKo: '현대차',
            nameEn: 'Hyundai Motor',
            impactDirection: 'benefit',
          },
        ],
      }),
    ];

    const view = buildResearchArchiveView(withSharedStocks, { topic: null, query: '' });
    expect(view.featuredCompanies).toEqual([
      { id: 'c-hyundai', nameKo: '현대차', ticker: '005380', count: 2 },
    ]);

    const html = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: withSharedStocks,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: false,
        initialTopic: null,
        initialQuery: '',
      }),
    );
    expect(html).toContain('data-testid="research-company-quick-filters"');
    expect(html).toContain('data-research-company="현대차"');
    expect(html).toContain('href="/research?q=%ED%98%84%EB%8C%80%EC%B0%A8"');
  });

  it('resolves matchedCompany for exact company name/ticker search and renders a direct company page link only when enableCompanyPages is on', () => {
    const byName = buildResearchArchiveView(sampleItems, { topic: null, query: '현대차' });
    expect(byName.matchedCompany).toEqual({
      id: 'c-hyundai',
      nameKo: '현대차',
      market: 'KR',
      ticker: '005380',
      tvSymbol: 'KRX:005380',
      count: 1,
    });

    const byTicker = buildResearchArchiveView(sampleItems, { topic: null, query: '009150' });
    expect(byTicker.matchedCompany?.id).toBe('c-semco');

    const byKeyword = buildResearchArchiveView(sampleItems, { topic: null, query: '변압기' });
    expect(byKeyword.matchedCompany).toBeNull();

    const enabledHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: sampleItems,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: true,
        initialTopic: null,
        initialQuery: '현대차',
      }),
    );
    expect(enabledHtml).toContain('data-testid="research-matched-company-link"');
    expect(enabledHtml).toContain('href="/companies/kr/005380"');
    expect(enabledHtml).toContain('주가·RSI 차트 및 기업 페이지 보기');

    const disabledHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: sampleItems,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: false,
        initialTopic: null,
        initialQuery: '현대차',
      }),
    );
    expect(disabledHtml).not.toContain('data-testid="research-matched-company-link"');
  });

  it('supports view=companies directory mode sorted by count then recency and renders crawlable company cards', () => {
    const withMoreCompanies: BriefingFeedItem[] = [
      ...sampleItems,
      makeBriefing('14', 'mobility_battery', '현대차 하이브리드 미국 점유율 확대', {
        publishedAt: '2026-12-10T00:00:00.000Z',
        companies: [
          {
            id: 'c-hyundai',
            entityType: 'listed_stock',
            market: 'KR',
            ticker: '005380',
            tvSymbol: 'KRX:005380',
            nameKo: '현대차',
            nameEn: 'Hyundai Motor',
            impactDirection: 'benefit',
          },
          {
            id: 'c-unlisted',
            entityType: 'contextual_entity',
            market: 'GLOBAL',
            ticker: null,
            tvSymbol: null,
            nameKo: '미국 상무부',
            nameEn: 'US DOC',
          },
        ],
      }),
      makeBriefing('15', 'mobility_battery', '현대차 관세 시나리오와 현지 생산', {
        publishedAt: '2026-12-12T00:00:00.000Z',
        companies: [
          {
            id: 'c-hyundai',
            entityType: 'listed_stock',
            market: 'KR',
            ticker: '005380',
            tvSymbol: 'KRX:005380',
            nameKo: '현대차',
            nameEn: 'Hyundai Motor',
            impactDirection: 'watch',
          },
        ],
      }),
    ];

    const view = buildResearchArchiveView(withMoreCompanies, {
      topic: null,
      query: '',
      view: 'companies',
    });

    expect(view.mode).toBe('companies');
    expect(view.companyGroups.map((g) => [g.id, g.count])).toEqual([
      ['c-hyundai', 3],
      ['c-semco', 1],
    ]);
    // Latest report appears first inside the group
    expect(view.companyGroups[0]?.items.map((i) => i.id)).toEqual(['15', '14', '1']);

    const html = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: withMoreCompanies,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: true,
        initialTopic: null,
        initialQuery: '',
        initialView: 'companies',
      }),
    );

    expect(html).toContain('data-research-view="companies" aria-current="page"');
    expect(html).toContain('data-testid="research-companies-view"');
    expect(html).toContain('data-research-company-card="005380"');
    expect(html).toContain('data-research-company-card="009150"');
    expect(html).toContain('관련 글 3편 모두 보기');
    expect(html).toContain('href="/companies/kr/005380"');
    expect(html).not.toContain('data-testid="research-company-quick-filters"');
    expect(html).not.toContain('미국 상무부');
  });

  it('renders 40px mobile touch targets, linear-gradient nav mask, active filter status with 필터 초기화 reset, and dark-mode cover polish', () => {
    const withPerspectiveAndShared: BriefingFeedItem[] = [
      makeBriefing('p1', 'semiconductor_ai', 'AI 인프라 비용과 전력 병목', {
        editorialTrack: 'perspective',
        coverImageUrl: '/illustrations/power.webp',
      }),
      ...sampleItems,
      makeBriefing('16', 'mobility_battery', '현대차 미국 현지화 전략', {
        companies: [
          {
            id: 'c-hyundai',
            entityType: 'listed_stock',
            market: 'KR',
            ticker: '005380',
            tvSymbol: 'KRX:005380',
            nameKo: '현대차',
            nameEn: 'Hyundai Motor',
            impactDirection: 'benefit',
          },
        ],
      }),
    ];

    const shelvesHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: withPerspectiveAndShared,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: true,
        initialTopic: null,
        initialQuery: '',
      }),
    );

    expect(shelvesHtml).toContain('max-w-[1280px]');
    expect(shelvesHtml).toContain('linear-gradient');
    expect(shelvesHtml).toContain('min-h-[40px]');
    expect(shelvesHtml).toContain('dark:border-[var(--border-strong)]');
    expect(shelvesHtml).toContain('dark:bg-[var(--surface-recessed)]');

    const combinedFilterHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: withPerspectiveAndShared,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: true,
        initialTopic: 'tech',
        initialQuery: '삼성전기',
      }),
    );

    expect(combinedFilterHtml).toContain('data-testid="research-active-filters"');
    expect(combinedFilterHtml).toContain('data-testid="research-filter-reset"');
    expect(combinedFilterHtml).toContain('필터 초기화');
    expect(combinedFilterHtml).toContain('검색어만 지우기');
    expect(combinedFilterHtml).toContain('적용 조건');
  });

  it('declutters research cards with balanced 2-line wrapping, aligned headlines above parent links, quiet follow-up links, and single-row mobile controls (Cycle 11)', () => {
    const sectors: SectorRecord[] = [
      {
        code: 'semiconductor_ai',
        defaultLabel: '반도체·AI',
        customLabel: null,
        displayLabel: '반도체·AI',
        colorHex: '#2B5CE6',
        sortOrder: 1,
      },
      {
        code: 'macro_shift',
        defaultLabel: '거시·환율',
        customLabel: null,
        displayLabel: '거시·환율',
        colorHex: '#545049',
        sortOrder: 8,
      },
    ];
    const fourCompanies = [
      {
        id: 'c-hyundai',
        entityType: 'listed_stock' as const,
        market: 'KR' as const,
        ticker: '005380',
        tvSymbol: 'KRX:005380',
        nameKo: '현대차',
        nameEn: 'Hyundai Motor',
        impactDirection: 'benefit' as const,
      },
      {
        id: 'c-semco',
        entityType: 'listed_stock' as const,
        market: 'KR' as const,
        ticker: '009150',
        tvSymbol: 'KRX:009150',
        nameKo: '삼성전기',
        nameEn: 'Samsung Electro-Mechanics',
        impactDirection: 'benefit' as const,
      },
      {
        id: 'c-nvda',
        entityType: 'listed_stock' as const,
        market: 'US' as const,
        ticker: 'NVDA',
        tvSymbol: 'NASDAQ:NVDA',
        nameKo: '엔비디아',
        nameEn: 'NVIDIA',
        impactDirection: 'watch' as const,
      },
      {
        id: 'c-tsm',
        entityType: 'listed_stock' as const,
        market: 'US' as const,
        ticker: 'TSM',
        tvSymbol: 'NYSE:TSM',
        nameKo: 'TSMC',
        nameEn: 'TSMC',
        impactDirection: 'pressure' as const,
      },
    ];
    const items: BriefingFeedItem[] = [
      makeBriefing('p1', 'semiconductor_ai', 'AI 투자비 폭증과 현금흐름의 한계', {
        editorialTrack: 'perspective',
        coverImageUrl: '/illustrations/capex.webp',
      }),
      makeBriefing('f1', 'semiconductor_ai', '삼성전기 MLCC 단가 협상 이후 원가 변화', {
        sourceName: 'Reuters',
        sourceUrl: 'https://example.com/reuters',
        parentBriefing: {
          id: '2',
          slug: 'slug-2',
          title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
          publishedAt: '2026-12-01T00:00:00.000Z',
        },
        followupBriefingCount: 2,
        companies: fourCompanies,
      }),
      makeBriefing('m1', 'macro_shift', '원엔 환율 820원대 진입과 수출주 손익', {
        companies: [fourCompanies[0]!],
      }),
    ];

    const shelvesHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: items,
        sectors,
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: true,
        initialTopic: null,
        initialQuery: '',
      }),
    );

    // Balanced Korean headline & pretty 2-line excerpt wrapping
    expect(shelvesHtml).toContain('text-balance break-keep line-clamp-2');
    expect(shelvesHtml).toContain('line-clamp-2 text-pretty break-normal');
    expect(shelvesHtml).toContain('sm:break-keep');

    // Consistent top-left context labels even on 1:1 shelves (AI·반도체, 경제·환율)
    expect(shelvesHtml).toContain('>반도체·AI<');
    expect(shelvesHtml).toContain('>거시·환율<');

    // Decluttered card chrome: no repetitive 전문 읽기, no verbose 출처:, no duplicate 이어지는 글 / 이전 글 labels
    expect(shelvesHtml).not.toContain('전문 읽기');
    expect(shelvesHtml).not.toContain('출처:');
    expect(shelvesHtml).not.toContain('이어지는 글');
    expect(shelvesHtml).not.toContain('이전 글');
    expect(shelvesHtml).toContain('후속 <span class="font-mono-num">2</span>편');

    // Follow-up parent link renders AFTER the card <h3> headline (aligned baseline across columns)
    const cardStart = shelvesHtml.indexOf('data-research-card="slug-f1"');
    const cardEnd = shelvesHtml.indexOf('</article>', cardStart);
    const cardHtml = shelvesHtml.slice(cardStart, cardEnd);
    const h3Idx = cardHtml.indexOf('<h3 ');
    const parentIdx = cardHtml.indexOf('data-research-parent-link="slug-2"');
    expect(h3Idx).toBeGreaterThan(-1);
    expect(parentIdx).toBeGreaterThan(h3Idx);

    // Single-row mobile quick-filters (overflow-x-auto) & hidden sm:inline-flex on redundant mobile 총 N편
    const quickFiltersIdx = shelvesHtml.indexOf('data-testid="research-company-quick-filters"');
    const quickFiltersTag = shelvesHtml.slice(
      quickFiltersIdx,
      shelvesHtml.indexOf('>', quickFiltersIdx) + 1,
    );
    expect(quickFiltersTag).toContain('overflow-x-auto');
    expect(quickFiltersTag).toContain('flex-nowrap');
    expect(shelvesHtml).toContain('hidden sm:inline-flex');

    // Focused topic view also clamps excerpt to 2 lines, caps companies to 3 (+1), and drops 출처:
    const focusedHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: items,
        sectors,
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: true,
        initialTopic: 'tech',
        initialQuery: '',
      }),
    );
    expect(focusedHtml).not.toContain('line-clamp-3');
    expect(focusedHtml).not.toContain('출처:');
    expect(focusedHtml).not.toContain('전문 읽기');
    expect(focusedHtml).toContain('+1');

    // Company directory preview titles use balanced 2-line wrapping
    const companiesHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: items,
        sectors,
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: true,
        initialTopic: null,
        initialQuery: '',
        initialView: 'companies',
      }),
    );
    expect(companiesHtml).toContain('text-balance break-keep line-clamp-2');
  });
});
