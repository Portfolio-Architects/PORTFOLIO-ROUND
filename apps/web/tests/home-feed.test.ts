import { describe, expect, it } from 'vitest';
import { SECTOR_CODES } from '@second-order/shared';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  HOME_FEED_PAGE_SIZE,
  selectHomeFeedPool,
  sliceHomeFeedWindow,
} from '../src/lib/feed-filter.js';
import {
  fetchPublishedColumnFeedItems,
  fetchUnifiedPublishedFeed,
  filterFeedAndReconcileDonut,
  mergeUnifiedFeedItems,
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

      // Parallel split path (briefings + conditional columns merge) must match includeColumns=true identically
      const splitColumns = await fetchPublishedColumnFeedItems(db);
      expect(mergeUnifiedFeedItems(integratedFeed, splitColumns)).toEqual(feed);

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

  it('caps unfiltered home feed to 3 items, expands in 3-item steps, and bypasses cap when filters are active', () => {
    expect(HOME_FEED_PAGE_SIZE).toBe(3);
    const items = Array.from({ length: 8 }, (_, i) => `item-${i + 1}`);

    // <= 3 items: never capped
    const shortWin = sliceHomeFeedWindow(items.slice(0, 3), {
      hasActiveFilter: false,
      visibleLimit: HOME_FEED_PAGE_SIZE,
    });
    expect(shortWin).toEqual({
      items: ['item-1', 'item-2', 'item-3'],
      totalCount: 3,
      remainingCount: 0,
      isCapped: false,
      hasMore: false,
      nextIncrement: 0,
    });

    // > 3 items, initial window
    const page1 = sliceHomeFeedWindow(items, {
      hasActiveFilter: false,
      visibleLimit: 3,
    });
    expect(page1.items).toEqual(['item-1', 'item-2', 'item-3']);
    expect(page1.totalCount).toBe(8);
    expect(page1.remainingCount).toBe(5);
    expect(page1.isCapped).toBe(true);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextIncrement).toBe(3);

    // Expanded by +3
    const page2 = sliceHomeFeedWindow(items, {
      hasActiveFilter: false,
      visibleLimit: 6,
    });
    expect(page2.items).toHaveLength(6);
    expect(page2.remainingCount).toBe(2);
    expect(page2.isCapped).toBe(true);
    expect(page2.hasMore).toBe(true);
    expect(page2.nextIncrement).toBe(2);

    // Expanded past total
    const page3 = sliceHomeFeedWindow(items, {
      hasActiveFilter: false,
      visibleLimit: 9,
    });
    expect(page3.items).toHaveLength(8);
    expect(page3.remainingCount).toBe(0);
    expect(page3.isCapped).toBe(false);
    expect(page3.hasMore).toBe(false);

    // Active filter or search bypasses cap completely
    const filtered = sliceHomeFeedWindow(items, {
      hasActiveFilter: true,
      visibleLimit: 3,
    });
    expect(filtered.items).toHaveLength(8);
    expect(filtered.remainingCount).toBe(0);
    expect(filtered.isCapped).toBe(false);
    expect(filtered.hasMore).toBe(false);
  });

  it('prioritizes the 8 market sectors on the default home view while surfacing other guides on search or direct filter', () => {
    const mixed = [
      { id: 'guide-1', sectorCode: 'other' as const },
      { id: 'guide-2', sectorCode: 'other' as const },
      { id: 'semi-1', sectorCode: 'semiconductor_ai' as const },
      { id: 'macro-1', sectorCode: 'macro_shift' as const },
    ];

    // Default unfiltered home view keeps market/company sectors paired with the US sector bubble map
    expect(
      selectHomeFeedPool(mixed, { hasActiveFilter: false }).map((item) => item.id),
    ).toEqual(['semi-1', 'macro-1']);

    // Active search or direct filter (e.g. ?q=... or ?sector=other) exposes other guides normally
    expect(
      selectHomeFeedPool(mixed, { hasActiveFilter: true }).map((item) => item.id),
    ).toEqual(['guide-1', 'guide-2', 'semi-1', 'macro-1']);

    // Fallback: if only other guides exist, never return an empty home feed
    const onlyGuides = [
      { id: 'guide-1', sectorCode: 'other' as const },
      { id: 'guide-2', sectorCode: 'other' as const },
    ];
    expect(
      selectHomeFeedPool(onlyGuides, { hasActiveFilter: false }).map((item) => item.id),
    ).toEqual(['guide-1', 'guide-2']);
  });

  it('surfaces parent linkage and followup counts in unified feed and matches parent title in search', async () => {
    const db = createSeededTestD1();
    try {
      const parentId = 'brf-dell-memory-01';
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at,
            parent_briefing_id
          ) VALUES (
            'brf-feed-followup-01', 'dell-feed-followup', 'published',
            '엔스케일 중단 이후 서버 리스 점검', 'semiconductor_ai', 'contrarian', 'US_KR',
            'SEC', 'https://example.com/feed-followup', '팩트 요약',
            '표면', '이면', '영향', '반대',
            4, '후속 요약', '후속 본문', 'watching', '2026-12-12T03:00:00Z',
            ?
          )
        `)
        .bind(parentId)
        .run();

      const feed = await fetchUnifiedPublishedFeed(db);
      const parentItem = feed.find((item) => item.kind === 'briefing' && item.id === parentId);
      const childItem = feed.find(
        (item) => item.kind === 'briefing' && item.id === 'brf-feed-followup-01',
      );
      expect(parentItem?.kind === 'briefing' && parentItem.followupBriefingCount).toBe(1);
      expect(childItem?.kind === 'briefing' && childItem.parentBriefing?.id).toBe(parentId);
      expect(childItem?.kind === 'briefing' && childItem.parentBriefing?.slug).toBe(
        'dell-ai-server-margin-squeeze-memory-pricing-power',
      );

      // Searching parent title keyword should also surface linked follow-up note
      const searchResult = filterFeedAndReconcileDonut(feed, {
        period: 'all',
        contentType: 'all',
        market: 'ALL',
        sector: null,
        query: '델',
      });
      expect(searchResult.visibleItems.some((item) => item.id === 'brf-feed-followup-01')).toBe(
        true,
      );

      // NaN nowMs, visibleLimit, or pageSize must never wipe out the feed window (RSI Cycle 61)
      const nanNowRes = filterFeedAndReconcileDonut(
        feed,
        { period: '30d', contentType: 'all', market: 'ALL', sector: null, query: '' },
        Number.NaN,
      );
      expect(nanNowRes.visibleItems.length).toBeGreaterThan(0);

      const nanWin = sliceHomeFeedWindow(['a', 'b', 'c', 'd', 'e'], {
        hasActiveFilter: false,
        visibleLimit: Number.NaN,
        pageSize: Number.NaN,
      });
      expect(nanWin.items).toEqual(['a', 'b', 'c']);
      expect(nanWin.remainingCount).toBe(2);

      // Unsafe briefing/column source_url & cover_image_url are sanitized to '' before client serialization (RSI Cycle 72)
      await db
        .prepare(
          "UPDATE briefings SET source_url = 'javascript:alert(1)', cover_image_url = '//evil.example/a.png' WHERE id = 'brf-feed-followup-01'",
        )
        .run();
      await db
        .prepare(
          "UPDATE columns SET cover_image_url = '/api/media/../secret.png' WHERE status = 'published'",
        )
        .run();
      const sanitizedFeed = await fetchUnifiedPublishedFeed(db, { includeColumns: true });
      const sanitizedChild = sanitizedFeed.find(
        (item) => item.kind === 'briefing' && item.id === 'brf-feed-followup-01',
      );
      expect(sanitizedChild?.kind === 'briefing' && sanitizedChild.sourceUrl).toBe('');
      expect(sanitizedChild?.coverImageUrl).toBe('');
      const cols = sanitizedFeed.filter((item) => item.kind === 'column');
      expect(cols.length).toBeGreaterThan(0);
      for (const col of cols) {
        expect(col.coverImageUrl).toBe('');
      }

      // Cycle 104: non-array feed items and non-string query never throw
      const emptySafe = filterFeedAndReconcileDonut(null as unknown as typeof feed, {
        period: 'all',
        contentType: 'all',
        market: 'ALL',
        sector: null,
        query: null as unknown as string,
      });
      expect(emptySafe.visibleItems).toEqual([]);
      expect(emptySafe.donut.total).toBe(0);
      expect(selectHomeFeedPool(null as unknown as typeof feed, { hasActiveFilter: false })).toEqual([]);
      expect(
        sliceHomeFeedWindow(null as unknown as string[], { hasActiveFilter: false, visibleLimit: 4 }).items,
      ).toEqual([]);

      // Editorial track precedence on unfiltered home feed:
      // keeps `perspective` (even with sectorCode='other') & `industry`, excludes `tools_faq`
      const trackPool = selectHomeFeedPool(
        [
          { id: 'persp-other', sectorCode: 'other' as const, editorialTrack: 'perspective' as const },
          { id: 'ind-semi', sectorCode: 'semiconductor_ai' as const, editorialTrack: 'industry' as const },
          { id: 'faq-tax', sectorCode: 'other' as const, editorialTrack: 'tools_faq' as const },
        ],
        { hasActiveFilter: false },
      );
      expect(trackPool.map((item) => item.id)).toEqual(['persp-other', 'ind-semi']);
    } finally {
      db.close();
    }
  });
});
