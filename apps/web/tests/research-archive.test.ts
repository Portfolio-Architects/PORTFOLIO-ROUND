import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import type { SectorCode } from '@second-order/shared';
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

describe('Standalone /research archive view builder & sitemap integration', () => {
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
    makeBriefing('7', 'other', '자녀 해외주식 부양가족 100만 원 공제 기준'),
    makeBriefing('8', 'other', '연금저축 600만 원과 IRP 300만 원 비교'),
    makeBriefing('9', 'other', '2026년 한국 가구 순자산 평균과 중앙값'),
  ];

  it('builds 5-topic shelves including guide (other), hides 0-post topics automatically, and caps every shelf', () => {
    const view = buildResearchArchiveView(sampleItems, {
      topic: null,
      query: '',
      shelfLimit: 2,
    });

    expect(view.mode).toBe('shelves');
    expect(view.totalCount).toBe(9);

    // consumer (소비·바이오) has 0 posts -> hidden from tabs and shelves; other -> guide (절세·자산관리)
    expect(view.activeTopics.map((t) => [t.topic.id, t.count])).toEqual([
      ['economy', 1],
      ['tech', 3],
      ['industry', 2],
      ['guide', 3],
    ]);

    expect(view.shelves.map((s) => s.topic.id)).toEqual(['economy', 'tech', 'industry', 'guide']);

    const techShelf = view.shelves.find((s) => s.topic.id === 'tech')!;
    expect(techShelf.items).toHaveLength(2);
    expect(techShelf.totalCount).toBe(3);
    expect(techShelf.hasMore).toBe(true);

    // power_energy + defense_shipbuilding are bundled cleanly into industry
    const industryShelf = view.shelves.find((s) => s.topic.id === 'industry')!;
    expect(industryShelf.items.map((i) => i.id)).toEqual(['5', '6']);
    expect(industryShelf.hasMore).toBe(false);

    // other is promoted to the guide shelf and capped cleanly by shelfLimit
    const guideShelf = view.shelves.find((s) => s.topic.id === 'guide')!;
    expect(guideShelf.topic.label).toBe('절세·자산관리');
    expect(guideShelf.items.map((i) => i.id)).toEqual(['7', '8']);
    expect(guideShelf.totalCount).toBe(3);
    expect(guideShelf.hasMore).toBe(true);
    expect(view.otherItems).toEqual([]);
  });

  it('returns the full list in focused topic mode (including guide) and handles empty topics gracefully', () => {
    const techView = buildResearchArchiveView(sampleItems, {
      topic: 'tech',
      query: '',
      shelfLimit: 2,
    });

    expect(techView.mode).toBe('focused');
    expect(techView.selectedTopicDef?.id).toBe('tech');
    expect(techView.focusedItems.map((i) => i.id)).toEqual(['2', '3', '4']);
    expect(techView.shelves).toHaveLength(0);

    const guideView = buildResearchArchiveView(sampleItems, {
      topic: 'guide',
      query: '',
      shelfLimit: 2,
    });
    expect(guideView.mode).toBe('focused');
    expect(guideView.selectedTopicDef?.id).toBe('guide');
    expect(guideView.focusedItems.map((i) => i.id)).toEqual(['7', '8', '9']);

    const emptyConsumerView = buildResearchArchiveView(sampleItems, {
      topic: 'consumer',
      query: '',
    });
    expect(emptyConsumerView.mode).toBe('focused');
    expect(emptyConsumerView.selectedTopicDef?.id).toBe('consumer');
    expect(emptyConsumerView.focusedItems).toHaveLength(0);
  });

  it('filters across titles and company tickers/names in search mode, both globally and within a topic', () => {
    const globalSearch = buildResearchArchiveView(sampleItems, {
      topic: null,
      query: '005380',
    });
    expect(globalSearch.mode).toBe('search');
    expect(globalSearch.focusedItems.map((i) => i.id)).toEqual(['1']);

    const guideSearch = buildResearchArchiveView(sampleItems, {
      topic: null,
      query: '부양가족',
    });
    expect(guideSearch.mode).toBe('search');
    expect(guideSearch.focusedItems.map((i) => i.id)).toEqual(['7']);

    const scopedGuideSearch = buildResearchArchiveView(sampleItems, {
      topic: 'guide',
      query: '연금저축',
    });
    expect(scopedGuideSearch.mode).toBe('search');
    expect(scopedGuideSearch.focusedItems.map((i) => i.id)).toEqual(['8']);

    const scopedSearch = buildResearchArchiveView(sampleItems, {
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

  it('renders crawlable <a href="/research?topic=..."> links on topic tabs and shelf-more controls in SSR markup', () => {
    const manyGuides: BriefingFeedItem[] = [
      ...sampleItems,
      makeBriefing('10', 'other', '연금저축 600 vs IRP 300 세액공제 순서'),
      makeBriefing('11', 'other', '사적연금 1,500만 원 분리과세 인출 순서'),
      makeBriefing('12', 'other', '퇴직금 IRP 50% 감면 조건'),
    ];

    const shelvesHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: manyGuides,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: false,
        initialTopic: null,
        initialQuery: '',
      }),
    );

    expect(shelvesHtml).toContain('<a href="/research" data-research-topic="all" aria-current="page"');
    expect(shelvesHtml).toContain('<a href="/research?topic=guide" data-research-topic="guide"');
    expect(shelvesHtml).toContain('<a href="/research?topic=guide" data-shelf-more="guide"');
    expect(shelvesHtml).not.toMatch(/<button[^>]+data-research-topic=/);
    expect(shelvesHtml).not.toMatch(/<button[^>]+data-shelf-more=/);

    const focusedGuideHtml = renderToStaticMarkup(
      createElement(ResearchArchive, {
        initialItems: manyGuides,
        sectors: [],
        texts: { title: '리서치', description: '', emptyState: '없음' },
        adConfig: { enabled: false, label: '광고', adsenseClient: '', slotFeed: '' },
        enableCompanyPages: false,
        initialTopic: 'guide',
        initialQuery: '',
      }),
    );

    expect(focusedGuideHtml).toContain('<a href="/research?topic=guide" data-research-topic="guide" aria-current="page"');
    // All 6 guide articles (beyond shelfLimit=4) are directly linked in SSR HTML for crawlers
    for (const id of ['7', '8', '9', '10', '11', '12']) {
      expect(focusedGuideHtml).toContain(`href="/briefings/slug-${id}"`);
    }
    expect(focusedGuideHtml).toContain('<a href="/research"');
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
});
