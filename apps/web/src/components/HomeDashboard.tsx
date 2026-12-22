import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isSectorCode,
  THESIS_STATUS_LABELS,
  type SectorCode,
  type SectorRecord,
  type ThesisStatus,
} from '@second-order/shared/client';
import { trackShareEngage } from '../lib/analytics-events.js';
import {
  filterFeedAndReconcileDonut,
  HOME_FEED_PAGE_SIZE,
  selectHomeFeedPool,
  sliceHomeFeedWindow,
  type FeedContentTypeFilter,
  type FeedMarketFilter,
  type FeedPeriod,
  type FeedThesisFilter,
  type UnifiedFeedItem,
} from '../lib/feed-filter.js';
import type { SectorFlowPeriod, SectorFlowSnapshot } from '../lib/sector-flow.js';
import { useSearchSyncBridge } from './FeedCompanyLinks.js';
import { SignatureDonut } from './SignatureDonut.js';
import { UnifiedFeed } from './UnifiedFeed.js';

interface HomeDashboardProps {
  initialItems: UnifiedFeedItem[];
  initialSectorFlow: SectorFlowSnapshot | null;
  initialUsdKrwRate?: number | null;
  sectors: SectorRecord[];
  texts: {
    heroTitle: string;
    heroDescription: string;
    donutTitle: string;
    emptyState: string;
    searchPlaceholder: string;
  };
  adConfig: {
    enabled: boolean;
    label: string;
    adsenseClient: string;
    slotFeed: string;
  };
  features: {
    enableMap: boolean;
    enableCompanyPages: boolean;
    enableColumnsTab: boolean;
  };
  initialFilter: {
    period: FeedPeriod;
    contentType: FeedContentTypeFilter;
    market: FeedMarketFilter;
    sector: SectorCode | null;
    thesisStatus: FeedThesisFilter;
    query: string;
  };
  initialFlowPeriod?: SectorFlowPeriod;
  fromSharedHome?: boolean;
  serverNowMs: number;
}

function parseThesisParam(raw: string | null): FeedThesisFilter {
  if (
    raw === 'watching' ||
    raw === 'playing_out' ||
    raw === 'revised' ||
    raw === 'wrong' ||
    raw === 'none'
  ) {
    return raw;
  }
  return 'all';
}

export function HomeDashboard({
  initialItems,
  initialSectorFlow,
  initialUsdKrwRate = null,
  sectors,
  texts,
  adConfig,
  features,
  initialFilter,
  initialFlowPeriod = '1d',
  fromSharedHome = false,
  serverNowMs,
}: HomeDashboardProps) {
  const [period, setPeriod] = useState<FeedPeriod>(initialFilter.period);
  const [contentType, setContentType] = useState<FeedContentTypeFilter>(
    features.enableColumnsTab ? initialFilter.contentType : 'all',
  );
  const [market, setMarket] = useState<FeedMarketFilter>(initialFilter.market);
  const [selectedSector, setSelectedSector] = useState<SectorCode | null>(initialFilter.sector);
  const [thesisStatus, setThesisStatus] = useState<FeedThesisFilter>(initialFilter.thesisStatus);
  const [query, setQuery] = useState<string>(initialFilter.query);
  const [visibleLimit, setVisibleLimit] = useState<number>(HOME_FEED_PAGE_SIZE);
  const hasSyncedOnceRef = useRef(false);
  const trackedShareEngageRef = useRef(false);

  const handleShareEngage = useCallback(
    (action: string) => {
      if (!fromSharedHome || trackedShareEngageRef.current) return;
      trackedShareEngageRef.current = true;
      trackShareEngage({
        surface: 'home',
        shareKind: 'sector_flow',
        action,
      });
    },
    [fromSharedHome],
  );

  const sectorsByCode = useMemo(
    () => new Map<SectorCode, SectorRecord>(sectors.map((s) => [s.code, s])),
    [sectors],
  );

  // Sync URL query params without full page reload (preserve initial ?sh=1&fp=... landing until user filters)
  useEffect(() => {
    const params = new URLSearchParams();
    if (period !== 'all') params.set('period', period);
    if (features.enableColumnsTab && contentType !== 'all') params.set('type', contentType);
    if (market !== 'ALL') params.set('market', market);
    if (selectedSector) params.set('sector', selectedSector);
    if (thesisStatus !== 'all') params.set('status', thesisStatus);
    if (query.trim()) params.set('q', query.trim());

    const qs = params.toString();
    if (!hasSyncedOnceRef.current) {
      hasSyncedOnceRef.current = true;
      if (!qs && fromSharedHome) return;
    }
    const hash = window.location.hash;
    const nextUrl = qs ? `${window.location.pathname}?${qs}${hash}` : `${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [
    period,
    contentType,
    market,
    selectedSector,
    thesisStatus,
    query,
    features.enableColumnsTab,
    fromSharedHome,
  ]);

  // Keep desktop header search & mobile quick search drawer synced with feed query
  useSearchSyncBridge(query, setQuery);

  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const p = sp.get('period');
      setPeriod(p === '30d' || p === '7d' ? p : 'all');
      const t = sp.get('type');
      setContentType(
        features.enableColumnsTab && (t === 'briefing' || t === 'column') ? t : 'all',
      );
      const m = sp.get('market');
      setMarket(m === 'US' || m === 'KR' || m === 'GLOBAL' ? m : 'ALL');
      const s = sp.get('sector');
      setSelectedSector(s && isSectorCode(s) ? s : null);
      setThesisStatus(parseThesisParam(sp.get('status')));
      setQuery((sp.get('q') ?? '').slice(0, 120));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [features.enableColumnsTab]);

  const { visibleItems, donut } = useMemo(
    () =>
      filterFeedAndReconcileDonut(
        initialItems,
        {
          period,
          contentType,
          market,
          sector: selectedSector,
          thesisStatus,
          query,
        },
        serverNowMs,
      ),
    [initialItems, period, contentType, market, selectedSector, thesisStatus, query, serverNowMs],
  );

  const reportCountBySector = useMemo(() => {
    const counts = new Map<SectorCode, number>();
    for (const [code, slice] of donut.bySector.entries()) {
      counts.set(code, slice.count);
    }
    return counts;
  }, [donut.bySector]);

  const activeSectorLabel = selectedSector ? sectorsByCode.get(selectedSector)?.displayLabel : null;
  const activeThesisLabel =
    thesisStatus !== 'all' ? THESIS_STATUS_LABELS[thesisStatus as ThesisStatus] : null;
  const hasNonPeriodFilter =
    contentType !== 'all' ||
    market !== 'ALL' ||
    selectedSector !== null ||
    thesisStatus !== 'all' ||
    query.trim() !== '';
  const hasNarrowingFilter = period !== 'all' || hasNonPeriodFilter;

  useEffect(() => {
    if (!hasNarrowingFilter) {
      setVisibleLimit(HOME_FEED_PAGE_SIZE);
    }
  }, [hasNarrowingFilter]);

  const homeFeedPool = useMemo(
    () => selectHomeFeedPool(visibleItems, { hasActiveFilter: hasNarrowingFilter }),
    [visibleItems, hasNarrowingFilter],
  );

  const hiddenGuideCount = !hasNarrowingFilter
    ? Math.max(0, visibleItems.length - homeFeedPool.length)
    : 0;

  const feedWindow = useMemo(
    () =>
      sliceHomeFeedWindow(homeFeedPool, {
        hasActiveFilter: hasNarrowingFilter,
        visibleLimit,
      }),
    [homeFeedPool, hasNarrowingFilter, visibleLimit],
  );

  const emptySectorFallback = useMemo(
    () =>
      selectedSector && feedWindow.items.length === 0
        ? selectHomeFeedPool(initialItems, { hasActiveFilter: false }).slice(0, 3)
        : [],
    [selectedSector, feedWindow.items.length, initialItems],
  );

  const handleResetFilters = () => {
    const itemsInCurrentPeriod = filterFeedAndReconcileDonut(
      initialItems,
      {
        period,
        contentType: 'all',
        market: 'ALL',
        sector: null,
        thesisStatus: 'all',
        query: '',
      },
      serverNowMs,
    ).visibleItems.length;

    if (!hasNonPeriodFilter || itemsInCurrentPeriod === 0) {
      setPeriod('all');
    }
    setContentType('all');
    setMarket('ALL');
    setSelectedSector(null);
    setThesisStatus('all');
    setQuery('');
    setVisibleLimit(HOME_FEED_PAGE_SIZE);
  };

  return (
    /* Fluid split (lg 42:58 -> xl clamped 496..560px -> 2xl clamped 560..624px) so laptop & desktop both pair bubble lens + side legend cleanly without stretching */
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,42fr)_minmax(0,58fr)] lg:items-start lg:gap-7 xl:grid-cols-[clamp(496px,43%,560px)_minmax(0,1fr)] xl:gap-7 2xl:grid-cols-[clamp(560px,39%,624px)_minmax(0,1fr)] 2xl:gap-9">
      {/* Left Column (45% width on desktop >=1024px, sticky): Live 9-Sector SPDR Dollar Volume Bubble Map */}
      <aside className="lg:sticky lg:top-16">
        <SignatureDonut
          sectors={sectors}
          initialSectorFlow={initialSectorFlow}
          initialUsdKrwRate={initialUsdKrwRate}
          reportCountBySector={reportCountBySector}
          selectedSector={selectedSector}
          onSelectSector={setSelectedSector}
          title={texts.donutTitle}
          enableMap={features.enableMap}
          initialPeriod={initialFlowPeriod}
          fromSharedHome={fromSharedHome}
          onShareEngage={handleShareEngage}
        />
      </aside>

      {/* Right Column (55% width on desktop): Integrated Value-Chain & Thesis Report Feed */}
      <div
        data-feed-section
        onClick={(ev) => {
          if (
            (ev.target as Element | null)?.closest(
              'a[href^="/briefings/"], a[href^="/columns/"], a[data-company-chip]',
            )
          ) {
            handleShareEngage('open_content');
          }
        }}
        className="min-w-0 lg:border-l lg:border-[var(--border-hairline)] lg:pl-7 2xl:pl-9"
      >
        <section className="border-b border-[var(--border-strong)] pb-3.5">
          {/* Row 1: Editorial Serif Feed Title + Quiet Count Text + Active Clear Tags */}
          <div className="flex flex-wrap items-baseline justify-between gap-2.5">
            <h1 className="font-editorial-serif text-[19px] font-bold leading-[1.3] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
              {texts.heroTitle}
            </h1>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeSectorLabel && (
                <button
                  type="button"
                  onClick={() => setSelectedSector(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[var(--surface-accent-soft)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:text-[var(--ink-primary)]"
                >
                  <span>섹터: {activeSectorLabel}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {activeThesisLabel && (
                <button
                  type="button"
                  onClick={() => setThesisStatus('all')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[var(--surface-recessed)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-primary)]"
                >
                  <span>가설: {activeThesisLabel}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[var(--surface-recessed)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-primary)]"
                >
                  <span>검색어: &quot;{query.trim()}&quot;</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              <span className="text-xs text-[var(--ink-muted)]">
                표시 중{' '}
                <strong
                  data-testid="feed-visible-count"
                  className="font-mono-num font-semibold text-[var(--ink-primary)]"
                >
                  {feedWindow.items.length}
                </strong>
                {feedWindow.isCapped ? (
                  <>
                    {' '}
                    / <span className="font-mono-num">{feedWindow.totalCount}</span>건
                  </>
                ) : (
                  '건'
                )}
              </span>
            </div>
          </div>

          {/* Optional Content Type switcher (when columns tab is enabled) */}
          {features.enableColumnsTab && (
            <div className="mt-3 flex flex-wrap items-center gap-4">
              {(
                [
                  { value: 'all', label: '전체' },
                  { value: 'briefing', label: '리포트' },
                  { value: 'column', label: '칼럼' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-type-filter={opt.value}
                  onClick={() => {
                    setContentType(opt.value);
                    if (opt.value === 'column') setThesisStatus('all');
                  }}
                  className={`cursor-pointer border-b-[1.5px] pb-0.5 text-xs transition-colors duration-150 ${
                    contentType === opt.value
                      ? 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                      : 'border-transparent font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Unified Feed Stream */}
        <UnifiedFeed
          items={feedWindow.items}
          sectorsByCode={sectorsByCode}
          emptyStateText={texts.emptyState}
          emptySectorLabel={selectedSector ? activeSectorLabel : null}
          fallbackItems={emptySectorFallback}
          adConfig={adConfig}
          enableCompanyPages={features.enableCompanyPages}
          enableMap={features.enableMap}
          highlightLead={!hasNarrowingFilter}
          onSelectCompanyQuery={(term) => setQuery(term)}
          onResetFilters={hasNarrowingFilter ? handleResetFilters : undefined}
        />

        {!hasNarrowingFilter && (feedWindow.totalCount > HOME_FEED_PAGE_SIZE || hiddenGuideCount > 0) && (
          <div
            data-testid="home-feed-pagination"
            className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4"
          >
            {feedWindow.hasMore ? (
              <button
                type="button"
                data-testid="home-feed-load-more"
                onClick={() => setVisibleLimit((prev) => prev + HOME_FEED_PAGE_SIZE)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-recessed)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--surface-content)]"
              >
                <span>더 보기</span>
                <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                  <span className="font-mono-num">{feedWindow.remainingCount}</span>건 남음
                </span>
              </button>
            ) : (
              <span className="text-xs text-[var(--ink-muted)]">
                전체 <span className="font-mono-num">{feedWindow.totalCount}</span>건 표시 중
              </span>
            )}
            <div className="flex flex-wrap items-center gap-4">
              {hiddenGuideCount > 0 && (
                <a
                  href="/research?topic=guide"
                  data-testid="home-feed-guide-link"
                  className="text-xs font-medium text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors duration-150 hover:text-[var(--accent-ink)] hover:decoration-current"
                >
                  절세·자산관리 가이드 <span className="font-mono-num">{hiddenGuideCount}</span>편
                </a>
              )}
              <a
                href="/research"
                data-testid="home-feed-archive-link"
                className="text-xs font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current"
              >
                리서치 전체 보기
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
