import { describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import type { SectorCode } from '@second-order/shared';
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
    makeBriefing('7', 'other', '미분류 시장 메모'),
  ];

  it('builds topic shelves, hides 0-post topics automatically, caps items per shelf, and separates other items', () => {
    const view = buildResearchArchiveView(sampleItems, {
      topic: null,
      query: '',
      shelfLimit: 2,
    });

    expect(view.mode).toBe('shelves');
    expect(view.totalCount).toBe(7);

    // consumer (소비·바이오) has 0 posts -> hidden from tabs and shelves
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

    // other stays out of the 4 topic shelves without disappearing
    expect(view.otherItems.map((i) => i.id)).toEqual(['7']);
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

  it('filters across titles and company tickers/names in search mode, both globally and within a topic', () => {
    const globalSearch = buildResearchArchiveView(sampleItems, {
      topic: null,
      query: '005380',
    });
    expect(globalSearch.mode).toBe('search');
    expect(globalSearch.focusedItems.map((i) => i.id)).toEqual(['1']);

    const otherSearch = buildResearchArchiveView(sampleItems, {
      topic: null,
      query: '미분류',
    });
    expect(otherSearch.mode).toBe('search');
    expect(otherSearch.focusedItems.map((i) => i.id)).toEqual(['7']);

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
});
