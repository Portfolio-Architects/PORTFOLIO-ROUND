import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScenarioFlipCard } from '../src/components/ScenarioFlipCard.tsx';
import {
  initHorizontalScrollCues,
  reinitArticleBodyEnhancements,
} from '../src/lib/article-reading-ux.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';
import {
  fetchListedCompanyDetail,
  fetchPublishedBriefingBySlug,
} from '../src/lib/queries/details.js';
import { fetchUnifiedPublishedFeed } from '../src/lib/queries/feed.js';
import { alignPostPublishSeries } from '../src/lib/scenario-comparison.js';

const WEB_SRC_DIR = fileURLToPath(new URL('../src', import.meta.url));

describe('Briefing & Company detail pages + dual-entity TradingView guard (Task 11)', () => {
  it('returns published briefing with dual entities & hides draft or nonexistent slugs', async () => {
    const db = createSeededTestD1();
    try {
      const dell = await fetchPublishedBriefingBySlug(
        db,
        'dell-ai-server-margin-squeeze-memory-pricing-power',
      );
      expect(dell).not.toBeNull();
      expect(dell?.sourceUrl).toMatch(/^https:\/\//);
      expect(dell?.edges.some((e) => e.tvSymbol === 'NYSE:DELL')).toBe(true);
      expect(dell?.edges.some((e) => e.tvSymbol === 'KRX:005930')).toBe(true);
      expect(dell?.edges.some((e) => e.entityType === 'contextual_entity' && e.tvSymbol === null)).toBe(true);

      // Draft briefing must NOT be accessible publicly (404)
      const draft = await fetchPublishedBriefingBySlug(
        db,
        'ai-rack-tdp-surge-liquid-cooling-supply-chain',
      );
      expect(draft).toBeNull();

      // Missing or blank slug returns null (404)
      expect(await fetchPublishedBriefingBySlug(db, 'does-not-exist')).toBeNull();
      expect(await fetchPublishedBriefingBySlug(db, '   ')).toBeNull();

      // Deactivating a company excludes it from briefing edges & company chips (RSI Cycle 26)
      await db.prepare("UPDATE companies SET is_active = 0 WHERE id = 'kr-005930'").run();
      const dellAfterDeactivate = await fetchPublishedBriefingBySlug(
        db,
        'dell-ai-server-margin-squeeze-memory-pricing-power',
      );
      expect(dellAfterDeactivate?.edges.some((e) => e.companyId === 'kr-005930')).toBe(false);
      expect(dellAfterDeactivate?.companies.some((c) => c.id === 'kr-005930')).toBe(false);
    } finally {
      db.close();
    }
  });

  it('loads verified US & KR listed stocks with correct TradingView symbols and blocks contextual/invalid tickers', async () => {
    const db = createSeededTestD1();
    try {
      const samsung = await fetchListedCompanyDetail(db, 'kr', '005930');
      expect(samsung).not.toBeNull();
      expect(samsung?.tvSymbol).toBe('KRX:005930');
      expect(samsung?.briefingTimeline.length).toBeGreaterThanOrEqual(1);
      expect(samsung?.relatedColumns.length).toBeGreaterThanOrEqual(1);
      // Co-appearing value-chain peer stocks (e.g. Dell / Micron from shared briefings) resolve cleanly
      expect(samsung?.peerCompanies.length).toBeGreaterThanOrEqual(1);
      expect(samsung?.peerCompanies.some((p) => p.id === 'kr-005930')).toBe(false);
      expect(samsung?.peerCompanies.some((p) => p.tvSymbol === 'NYSE:DELL')).toBe(true);

      const micron = await fetchListedCompanyDetail(db, 'us', 'mu');
      expect(micron).not.toBeNull();
      expect(micron?.tvSymbol).toBe('NASDAQ:MU');
      expect(micron?.briefingTimeline.length).toBeGreaterThanOrEqual(1);

      // Verified 3rd-country listed stocks (e.g. Murata TSE:6981) resolve cleanly with mini-profile
      const murata = await fetchListedCompanyDetail(db, 'global', '6981');
      expect(murata).not.toBeNull();
      expect(murata?.tvSymbol).toBe('TSE:6981');
      expect(murata?.nameKo).toBe('무라타 제작소');
      expect(murata?.profile?.oneLiner).toContain('MLCC');
      expect(murata?.profile?.rows.length).toBe(5);
      expect(samsung?.profile).toBeNull();

      // Unlisted / contextual entity MUST NEVER open a stock detail page
      expect(await fetchListedCompanyDetail(db, 'global', 'openai')).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'us', 'OPENAI')).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'us', 'FAKE999')).toBeNull();
    } finally {
      db.close();
    }
  });

  it('links standalone published follow-up briefings bi-directionally with parent briefings and hides draft follow-ups', async () => {
    const db = createSeededTestD1();
    try {
      const parentSlug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
      const parentBefore = await fetchPublishedBriefingBySlug(db, parentSlug);
      expect(parentBefore).not.toBeNull();
      expect(parentBefore?.followupBriefings).toEqual([]);

      // Insert a published standalone follow-up briefing and a draft follow-up briefing
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at,
            parent_briefing_id
          ) VALUES
            (
              'brf-followup-pub-01', 'dell-followup-check', 'published',
              '델 후속 점검, 메모리 가격 강세 지속', 'semiconductor_ai', 'contrarian', 'US_KR',
              'SEC', 'https://example.com/followup-1', '후속 팩트 요약',
              '표면 뉴스', '이면 구조', '2차 영향', '반대 시나리오',
              4, '1차 분석 이후 메모리 단가 흐름을 점검한다.',
              '## 후속 점검\n\n핵심 수치는 유지됐다.', 'playing_out', '2026-12-12T03:00:00Z',
              ?
            ),
            (
              'brf-followup-draft-02', 'dell-followup-draft', 'draft',
              '비공개 초안 후속 노트', 'semiconductor_ai', 'contrarian', 'US_KR',
              'SEC', 'https://example.com/followup-2', '초안',
              '표면', '이면', '영향', '반대',
              4, '초안 요약', '본문', 'watching', NULL,
              ?
            )
        `)
        .bind(parentBefore!.id, parentBefore!.id)
        .run();

      const parentAfter = await fetchPublishedBriefingBySlug(db, parentSlug);
      expect(parentAfter?.followupBriefings).toHaveLength(1);
      expect(parentAfter?.followupBriefings[0]?.slug).toBe('dell-followup-check');
      expect(parentAfter?.latestFollowupDate).toBe('2026-12-12');
      // Linked follow-up must not duplicate in same-sector relatedBriefings
      expect(parentAfter?.relatedBriefings.some((r) => r.slug === 'dell-followup-check')).toBe(
        false,
      );

      const child = await fetchPublishedBriefingBySlug(db, 'dell-followup-check');
      expect(child).not.toBeNull();
      expect(child?.parentBriefing?.slug).toBe(parentSlug);
      expect(child?.parentBriefing?.title).toBe(parentBefore!.title);
      expect(child?.relatedBriefings.some((r) => r.slug === parentSlug)).toBe(false);

      // Self-referencing parent_briefing_id is neutralized in both detail and unified feed queries (RSI Cycle 45)
      await db
        .prepare('UPDATE briefings SET parent_briefing_id = id WHERE id = ?')
        .bind(parentBefore!.id)
        .run();
      const selfRefDetail = await fetchPublishedBriefingBySlug(db, parentSlug);
      expect(selfRefDetail?.parentBriefing).toBeNull();
      expect(selfRefDetail?.followupBriefings.some((fb) => fb.id === parentBefore!.id)).toBe(false);
      const feedAfter = await fetchUnifiedPublishedFeed(db);
      const feedSelfRef = feedAfter.find(
        (item) => item.kind === 'briefing' && item.id === parentBefore!.id,
      );
      expect(feedSelfRef?.kind === 'briefing' ? feedSelfRef.parentBriefing : 'missing').toBeNull();

      // Null or blank non_obvious_score must default to 4 (not Number(null) === 0 -> clamped 1) (RSI Cycle 58)
      const nullScoreRow = {
        id: 'brf-null-score',
        slug: 'null-score-slug',
        title: '테스트',
        sector_code: 'semiconductor_ai',
        signal_type: 'contrarian',
        market_scope: 'US_KR',
        source_name: 'SEC',
        source_url: 'https://example.com',
        source_fact_summary: '',
        surface_news: '표면',
        hidden_mechanism: '이면',
        second_order_impact: '영향',
        counter_scenario: '반대',
        non_obvious_score: null,
        editor_note: '',
        is_pinned: 0,
        published_at: '2026-12-20T00:00:00Z',
        updated_at: '2026-12-20T00:00:00Z',
        summary: '요약',
        body_markdown: '본문',
        cover_image_url: '',
        thesis_status: 'watching',
        confidence_pct: null,
        followup_logs_json: '[]',
        checkpoints_json: '[]',
        parent_briefing_id: null,
      };
      const makeFakeStmt = (rows: Record<string, unknown>[], firstRow: Record<string, unknown> | null) => ({
        bind: () => makeFakeStmt(rows, firstRow),
        first: async () => firstRow,
        all: async () => ({ results: rows }),
        run: async () => ({ success: true }),
      });
      const mockDb = {
        prepare: (sql: string) =>
          sql.includes('WHERE slug = ?')
            ? makeFakeStmt([], nullScoreRow)
            : sql.includes('FROM briefings b')
              ? makeFakeStmt([{ ...nullScoreRow, non_obvious_score: '' }], null)
              : makeFakeStmt([], null),
        exec: async () => ({}),
        batch: async () => [],
      } as unknown as Parameters<typeof fetchPublishedBriefingBySlug>[0];

      const detailNullScore = await fetchPublishedBriefingBySlug(mockDb, 'null-score-slug');
      expect(detailNullScore?.nonObviousScore).toBe(4);
      const feedBlankScore = await fetchUnifiedPublishedFeed(mockDb);
      expect(feedBlankScore[0]?.kind === 'briefing' ? feedBlankScore[0].nonObviousScore : -1).toBe(4);

      // RSI Cycle 79: fetchPublishedBriefingBySlug sanitizes coverImageUrl & sourceUrl and rejects control-char slugs/tickers
      const unsafeUrlRow = {
        ...nullScoreRow,
        slug: 'unsafe-urls-slug',
        cover_image_url: 'javascript:alert(1)',
        source_url: 'javascript:alert(2)',
      };
      const unsafeMockDb = {
        prepare: (sql: string) =>
          sql.includes('WHERE slug = ?') ? makeFakeStmt([], unsafeUrlRow) : makeFakeStmt([], null),
        exec: async () => ({}),
        batch: async () => [],
      } as unknown as Parameters<typeof fetchPublishedBriefingBySlug>[0];
      const sanitizedDetail = await fetchPublishedBriefingBySlug(unsafeMockDb, 'unsafe-urls-slug');
      expect(sanitizedDetail?.coverImageUrl).toBe('');
      expect(sanitizedDetail?.sourceUrl).toBe('');
      expect(await fetchPublishedBriefingBySlug(unsafeMockDb, 'bad\x00slug')).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'us', 'NV DA')).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'us', '..')).toBeNull();

      // RSI Cycle 95: reject lone-surrogate slugs/tickers, block boolean/whitespace int coercions,
      // and normalize full-ISO followup log dates to YYYY-MM-DD
      expect(await fetchPublishedBriefingBySlug(unsafeMockDb, 'bad-\uD800-slug')).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'us', 'NV\uDC00DA')).toBeNull();
      const coercedRow = {
        ...nullScoreRow,
        slug: 'coerced-ints-slug',
        confidence_pct: true,
        non_obvious_score: false,
        followup_logs_json: JSON.stringify([
          { date: '2026-12-18T09:30:00Z', tag: '점검', note: '후속 체크' },
        ]),
      };
      const coercedDb = {
        prepare: (sql: string) =>
          sql.includes('WHERE slug = ?')
            ? makeFakeStmt([], coercedRow)
            : sql.includes('FROM briefings b')
              ? makeFakeStmt([{ ...coercedRow, confidence_pct: '   ' }], null)
              : makeFakeStmt([], null),
        exec: async () => ({}),
        batch: async () => [],
      } as unknown as Parameters<typeof fetchPublishedBriefingBySlug>[0];
      const coercedDetail = await fetchPublishedBriefingBySlug(coercedDb, 'coerced-ints-slug');
      expect(coercedDetail?.confidencePct).toBeNull();
      expect(coercedDetail?.nonObviousScore).toBe(4);
      expect(coercedDetail?.latestFollowupDate).toBe('2026-12-18');
      const coercedFeed = await fetchUnifiedPublishedFeed(coercedDb);
      const coercedFeedItem = coercedFeed[0];
      expect(coercedFeedItem?.kind === 'briefing' ? coercedFeedItem.confidencePct : -1).toBeNull();
      expect(coercedFeedItem?.kind === 'briefing' ? coercedFeedItem.nonObviousScore : -1).toBe(4);
      expect(coercedFeedItem?.kind === 'briefing' ? coercedFeedItem.latestFollowupDate : null).toBe(
        '2026-12-18',
      );
    } finally {
      db.close();
    }
  });
});

describe('Briefing detail desktop & mobile reading UX contracts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps <summary> free of nested <a> elements, bounds sticky TOC height, and renders hairline mobile reading bar', () => {
    const headerDeck = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'components', 'BriefingHeaderDeck.astro'),
      'utf8',
    );
    const supplemental = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'components', 'BriefingSupplementalSections.astro'),
      'utf8',
    );
    const tocSidebar = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'components', 'BriefingTocSidebar.astro'),
      'utf8',
    );
    const detailPage = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'pages', 'briefings', '[slug].astro'),
      'utf8',
    );

    for (const [label, src] of [
      ['BriefingHeaderDeck', headerDeck],
      ['BriefingSupplementalSections', supplemental],
    ] as const) {
      const summaries = Array.from(src.matchAll(/<summary\b[\s\S]*?<\/summary>/g), (m) => m[0]);
      expect(summaries.length, `${label} should render <summary>`).toBeGreaterThan(0);
      for (const summaryHtml of summaries) {
        expect(summaryHtml, `${label} <summary> must not nest <a>`).not.toMatch(/<a\b/);
      }
    }

    expect(headerDeck).toContain('data-testid="source-citation-details"');
    expect(supplemental).not.toContain('rounded-xl border-2');
    expect(supplemental).toContain('rounded-[6px] border border-[var(--border-strong)]');

    expect(tocSidebar).toContain('lg:max-h-[calc(100vh-6rem)]');
    expect(tocSidebar).toContain('lg:overflow-y-auto');
    expect(tocSidebar).toContain('round-toc-rail');
    expect(tocSidebar).not.toContain('round-anchor-card');

    expect(detailPage).toContain('data-testid="mobile-reading-bar"');
    expect(detailPage).toContain('dark:border-[var(--border-strong)]');
    expect(detailPage).not.toContain('backdrop-blur');
  });

  it('renders inline SVG chart masks on var(--surface-canvas) and clamps ScenarioFlipCard top/bottom Y-axis labels', () => {
    const md = [
      '```chart',
      'type: multi-line',
      'title: 금리 비교',
      'series: A | tone=primary, B | tone=pressure',
      'baseline: 100 | label=기준선',
      '2025: 90 | 110',
      '2026: 120 | 95',
      '```',
      '',
      '```chart',
      'type: log-bar',
      'title: 탑재량 비교',
      '일반 서버: 2,000 | display=2,000',
      'AI 서버: 28,000 | display=28,000',
      '```',
    ].join('\n');

    const { html } = renderSafeMarkdown(md);
    expect(html).toContain('fill="var(--surface-canvas)"');
    expect(html).not.toContain('var(--surface-content)');

    const aligned = alignPostPublishSeries(
      [
        {
          tvSymbol: 'NASDAQ:NVDA',
          nameKo: '엔비디아',
          impactDirection: 'benefit',
          points: [
            { date: '2026-12-01', close: 100 },
            { date: '2026-12-10', close: 115 },
          ],
        },
        {
          tvSymbol: 'NYSE:DELL',
          nameKo: '델',
          impactDirection: 'pressure',
          points: [
            { date: '2026-12-01', close: 100 },
            { date: '2026-12-10', close: 92 },
          ],
        },
      ],
      '2026-12-01',
    );
    const cardHtml = renderToStaticMarkup(
      createElement(ScenarioFlipCard, {
        baseScenario: '기본',
        counterScenario: '반대',
        initialAligned: aligned,
      }),
    );
    expect(cardHtml).toContain('translate-y-0');
    expect(cardHtml).toContain('-translate-y-full');
  });

  it('toggles data-scroll-more on overflowing table/chart wraps and preserves trailing TOC anchors on live refresh', () => {
    const scrollListeners: Record<string, Array<() => void>> = {};
    const tableWrap = {
      scrollWidth: 640,
      clientWidth: 320,
      scrollLeft: 0,
      dataset: {} as Record<string, string | undefined>,
      addEventListener: (ev: string, fn: () => void) => {
        scrollListeners[ev] ??= [];
        scrollListeners[ev]!.push(fn);
      },
      removeEventListener: vi.fn(),
    };
    const fixedItems = [
      { href: '#verification-deck', attrs: {} as Record<string, string> },
      { href: '#followup-logs', attrs: {} as Record<string, string> },
      { href: '#related-reports', attrs: {} as Record<string, string> },
      { href: '#related-stocks', attrs: {} as Record<string, string> },
      { href: '/tools/us-stock-tax', attrs: { 'data-briefing-bridge-tool': 'us-stock-tax' } },
    ];
    const makeLi = (href: string, attrs: Record<string, string> = {}) => {
      const a = {
        href,
        textContent: '',
        className: '',
        dataset: {} as Record<string, string>,
        getAttribute: (name: string) => (name === 'href' ? href : (attrs[name] ?? null)),
        hasAttribute: (name: string) => name in attrs,
      };
      return {
        className: '',
        children: [a],
        appendChild: vi.fn(),
        hasAttribute: () => false,
        querySelector: (sel: string) => (sel === 'a' ? a : null),
      };
    };

    const initialLis = [makeLi('#old-heading'), ...fixedItems.map((f) => makeLi(f.href, f.attrs))];
    const ulChildren = [...initialLis];
    const ul = {
      get children() {
        return ulChildren;
      },
      set innerHTML(_val: string) {
        ulChildren.length = 0;
      },
      appendChild: (node: ReturnType<typeof makeLi>) => {
        ulChildren.push(node);
      },
    };
    const mockNav = {
      closest: () => ({}),
      querySelector: (sel: string) => (sel === 'ul' ? ul : null),
    };

    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      requestAnimationFrame: (cb: () => void) => {
        cb();
        return 1;
      },
      cancelAnimationFrame: vi.fn(),
    });
    vi.stubGlobal('document', {
      querySelectorAll: (sel: string) => (sel.includes('.editorial-table-wrap') ? [tableWrap] : []),
      querySelector: (sel: string) => (sel === 'nav[aria-label="본문 목차"]' ? mockNav : null),
      createElement: (tag: string) =>
        tag === 'li'
          ? {
              className: '',
              children: [] as unknown[],
              appendChild(child: unknown) {
                this.children.push(child);
              },
              hasAttribute: () => false,
              querySelector() {
                return this.children[0] ?? null;
              },
            }
          : {
              href: '',
              textContent: '',
              className: '',
              dataset: {} as Record<string, string>,
              getAttribute(name: string) {
                return name === 'href' ? this.href : null;
              },
              hasAttribute: () => false,
            },
    });

    initHorizontalScrollCues();
    expect(tableWrap.dataset.scrollMore).toBe('true');
    tableWrap.scrollLeft = 320;
    for (const fn of scrollListeners.scroll ?? []) fn();
    expect(tableWrap.dataset.scrollMore).toBeUndefined();

    reinitArticleBodyEnhancements([{ id: 'new-h2', text: '새 섹션', level: 2 }]);
    const resultingHrefs = ulChildren.map((li) => li.querySelector('a')?.getAttribute('href'));
    expect(resultingHrefs).toEqual([
      '#new-h2',
      '#verification-deck',
      '#followup-logs',
      '#related-reports',
      '#related-stocks',
      '/tools/us-stock-tax',
    ]);
  });
});
