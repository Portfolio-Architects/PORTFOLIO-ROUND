import { describe, expect, it } from 'vitest';
import { SECTOR_CODES } from '@second-order/shared';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  fetchUnifiedPublishedFeed,
  filterFeedAndReconcileDonut,
  type ColumnFeedItem,
} from '../src/lib/queries/feed.js';

describe('Home dashboard unified feed & signature donut reconciliation (Task 10)', () => {
  it('excludes drafts, defaults to integrated reports only, supports includeColumns, and reconciles 9-sector donut 100% across filters', async () => {
    const db = createSeededTestD1();
    try {
      // Default integrated feed (enable_columns_tab = false): 6 published integrated reports (draft excluded)
      const integratedFeed = await fetchUnifiedPublishedFeed(db);
      expect(integratedFeed).toHaveLength(6);
      expect(integratedFeed.every((i) => i.kind === 'briefing')).toBe(true);
      expect(integratedFeed.some((i) => i.id === 'brf-draft-liquid-cooling-06')).toBe(false);
      // Pinned Dell report appears first
      expect(integratedFeed[0]?.isPinned).toBe(true);
      expect(integratedFeed[0]?.id).toBe('brf-dell-memory-01');

      // With includeColumns = true: 6 published reports + 2 published columns = 8
      const feed = await fetchUnifiedPublishedFeed(db, { includeColumns: true });
      expect(feed).toHaveLength(8);
      expect(feed.some((i) => i.id === 'brf-draft-liquid-cooling-06')).toBe(false);

      // Verify GLOBAL market filter returns macro_shift essay cleanly
      const globalOnly = filterFeedAndReconcileDonut(integratedFeed, {
        period: 'all',
        contentType: 'all',
        market: 'GLOBAL',
        sector: null,
        query: '',
      });
      expect(globalOnly.visibleItems.map((i) => i.id)).toEqual(['brf-macro-ai-capex-07']);
      expect(globalOnly.donut.bySector.get('macro_shift')?.count).toBe(1);

      // Verify thesisStatus filter reconciles with donut
      const wrongThesis = filterFeedAndReconcileDonut(integratedFeed, {
        period: 'all',
        contentType: 'all',
        market: 'ALL',
        sector: null,
        thesisStatus: 'wrong',
        query: '',
      });
      expect(wrongThesis.visibleItems.map((i) => i.id)).toEqual(['brf-battery-tariff-05']);
      expect(wrongThesis.donut.total).toBe(1);

      // Verify exact reconciliation across combinations of period, contentType, market, thesisStatus, query, sector
      const filterCombos = [
        { period: 'all' as const, contentType: 'all' as const, market: 'ALL' as const, query: '' },
        { period: '30d' as const, contentType: 'briefing' as const, market: 'ALL' as const, query: '' },
        { period: '7d' as const, contentType: 'column' as const, market: 'ALL' as const, query: '' },
        { period: '30d' as const, contentType: 'all' as const, market: 'US' as const, query: '' },
        { period: 'all' as const, contentType: 'all' as const, market: 'KR' as const, query: '' },
        { period: 'all' as const, contentType: 'all' as const, market: 'GLOBAL' as const, query: '' },
        { period: 'all' as const, contentType: 'all' as const, market: 'ALL' as const, query: '메모리' },
      ];

      for (const base of filterCombos) {
        const allRes = filterFeedAndReconcileDonut(feed, { ...base, sector: null });
        expect(allRes.donut.total).toBe(allRes.visibleItems.length);

        let sumSlices = 0;
        for (const sectorCode of SECTOR_CODES) {
          const sliceCount = allRes.donut.bySector.get(sectorCode)?.count ?? 0;
          sumSlices += sliceCount;

          const sectorFiltered = filterFeedAndReconcileDonut(feed, {
            ...base,
            sector: sectorCode,
          });
          // Clicking any donut slice MUST yield exact same item count on right feed
          expect(sectorFiltered.visibleItems.length).toBe(sliceCount);
        }
        expect(sumSlices).toBe(allRes.donut.total);
      }
    } finally {
      db.close();
    }
  });

  it('filters columns by tagged company market and shows untagged/GLOBAL-only columns in ALL only', () => {
    const nowIso = new Date().toISOString();
    const columns: ColumnFeedItem[] = [
      {
        kind: 'column',
        id: 'col-untagged',
        slug: 'col-untagged',
        title: '거시 프레임워크 칼럼 (종목 태그 없음)',
        summary: '종목 태그가 없는 칼럼은 전체(ALL)에서만 노출되어야 합니다.',
        coverImageUrl: '',
        sectorCode: 'other',
        isPinned: false,
        publishedAt: nowIso,
        companies: [],
      },
      {
        kind: 'column',
        id: 'col-global-only',
        slug: 'col-global-only',
        title: '비상장 글로벌 기업 참고 칼럼',
        summary: 'GLOBAL 참고 엔티티만 태그된 칼럼.',
        coverImageUrl: '',
        sectorCode: 'semiconductor_ai',
        isPinned: false,
        publishedAt: nowIso,
        companies: [
          {
            id: 'ctx-openai',
            entityType: 'contextual_entity',
            market: 'GLOBAL',
            ticker: null,
            tvSymbol: null,
            nameKo: 'OpenAI',
            nameEn: 'OpenAI',
          },
        ],
      },
      {
        kind: 'column',
        id: 'col-us-only',
        slug: 'col-us-only',
        title: '미국 메모리 칼럼',
        summary: '미국 종목만 태그.',
        coverImageUrl: '',
        sectorCode: 'semiconductor_ai',
        isPinned: false,
        publishedAt: nowIso,
        companies: [
          {
            id: 'us-mu',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'MU',
            tvSymbol: 'NASDAQ:MU',
            nameKo: '마이크론 테크놀로지',
            nameEn: 'Micron Technology',
          },
        ],
      },
      {
        kind: 'column',
        id: 'col-kr-only',
        slug: 'col-kr-only',
        title: '한국 변압기 칼럼',
        summary: '한국 종목만 태그.',
        coverImageUrl: '',
        sectorCode: 'power_energy',
        isPinned: false,
        publishedAt: nowIso,
        companies: [
          {
            id: 'kr-267260',
            entityType: 'listed_stock',
            market: 'KR',
            ticker: '267260',
            tvSymbol: 'KRX:267260',
            nameKo: 'HD현대일렉트릭',
            nameEn: 'HD Hyundai Electric',
          },
        ],
      },
    ];

    const allRes = filterFeedAndReconcileDonut(columns, {
      period: 'all',
      contentType: 'column',
      market: 'ALL',
      sector: null,
      query: '',
    });
    expect(allRes.visibleItems.map((i) => i.id)).toEqual([
      'col-untagged',
      'col-global-only',
      'col-us-only',
      'col-kr-only',
    ]);
    expect(allRes.donut.total).toBe(4);

    const usRes = filterFeedAndReconcileDonut(columns, {
      period: 'all',
      contentType: 'column',
      market: 'US',
      sector: null,
      query: '',
    });
    expect(usRes.visibleItems.map((i) => i.id)).toEqual(['col-us-only']);
    expect(usRes.donut.total).toBe(1);
    expect(usRes.donut.bySector.get('other')?.count).toBe(0);

    const krRes = filterFeedAndReconcileDonut(columns, {
      period: 'all',
      contentType: 'column',
      market: 'KR',
      sector: null,
      query: '',
    });
    expect(krRes.visibleItems.map((i) => i.id)).toEqual(['col-kr-only']);
    expect(krRes.donut.total).toBe(1);
    expect(krRes.donut.bySector.get('other')?.count).toBe(0);
  });
});
