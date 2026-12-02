import { useEffect, useMemo, useState } from 'react';
import {
  isSectorCode,
  THESIS_STATUS_LABELS,
  type SectorCode,
  type SectorRecord,
  type ThesisStatus,
} from '@second-order/shared';
import {
  filterFeedAndReconcileDonut,
  type FeedContentTypeFilter,
  type FeedMarketFilter,
  type FeedPeriod,
  type FeedThesisFilter,
  type UnifiedFeedItem,
} from '../lib/queries/feed.js';
import type { SectorFlowSnapshot } from '../lib/sector-flow.js';
import { SignatureDonut } from './SignatureDonut.js';
import { UnifiedFeed } from './UnifiedFeed.js';

interface HomeDashboardProps {
  initialItems: UnifiedFeedItem[];
  initialSectorFlow: SectorFlowSnapshot | null;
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
  serverNowMs: number;
}

const THESIS_FILTER_OPTIONS: Array<{
  value: FeedThesisFilter;
  label: string;
  dotColor: string;
}> = [
  { value: 'all', label: '전체 가설', dotColor: 'var(--ink-primary)' },
  { value: 'watching', label: THESIS_STATUS_LABELS.watching, dotColor: 'var(--semantic-watch)' },
  { value: 'playing_out', label: THESIS_STATUS_LABELS.playing_out, dotColor: 'var(--semantic-benefit)' },
  { value: 'revised', label: THESIS_STATUS_LABELS.revised, dotColor: 'var(--sector-cobalt)' },
  { value: 'wrong', label: THESIS_STATUS_LABELS.wrong, dotColor: 'var(--semantic-pressure)' },
];

const MARKET_OPTIONS: Array<{ value: FeedMarketFilter; label: string }> = [
  { value: 'ALL', label: '전체' },
  { value: 'US', label: '미국' },
  { value: 'KR', label: '한국' },
  { value: 'GLOBAL', label: '거시·글로벌' },
];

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
  sectors,
  texts,
  adConfig,
  features,
  initialFilter,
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

  const sectorsByCode = useMemo(
    () => new Map<SectorCode, SectorRecord>(sectors.map((s) => [s.code, s])),
    [sectors],
  );

  // Sync URL query params without full page reload (default period is 'all')
  useEffect(() => {
    const params = new URLSearchParams();
    if (period !== 'all') params.set('period', period);
    if (features.enableColumnsTab && contentType !== 'all') params.set('type', contentType);
    if (market !== 'ALL') params.set('market', market);
    if (selectedSector) params.set('sector', selectedSector);
    if (thesisStatus !== 'all') params.set('status', thesisStatus);
    if (query.trim()) params.set('q', query.trim());

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [period, contentType, market, selectedSector, thesisStatus, query, features.enableColumnsTab]);

  // Keep desktop header search & mobile quick search drawer synced with feed query
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('round:search-sync', { detail: { query } }));
  }, [query]);

  useEffect(() => {
    const onExternalSearch = (ev: Event) => {
      const detail = (ev as CustomEvent<{ query?: string }>).detail;
      if (detail && typeof detail.query === 'string') {
        setQuery(detail.query);
      }
    };
    window.addEventListener('round:search-change', onExternalSearch);
    return () => window.removeEventListener('round:search-change', onExternalSearch);
  }, []);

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
      setQuery(sp.get('q') ?? '');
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
  };

  return (
    /* Preserves user-confirmed 4.5:5.5 (9fr:11fr) desktop grid ratio & mobile donut-first order */
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] xl:items-start xl:gap-10">
      {/* Left Column (45% width on desktop, sticky): Live 9-Sector SPDR Dollar Volume Donut Anchor Card */}
      <aside className="xl:sticky xl:top-16">
        <SignatureDonut
          sectors={sectors}
          initialSectorFlow={initialSectorFlow}
          reportCountBySector={reportCountBySector}
          selectedSector={selectedSector}
          onSelectSector={setSelectedSector}
          title={texts.donutTitle}
          enableMap={features.enableMap}
        />
      </aside>

      {/* Right Column (55% width on desktop): Integrated Value-Chain & Thesis Report Feed */}
      <div data-feed-section className="min-w-0">
        <section className="pb-5">
          {/* Row 1: Editorial Feed Title + Count Pill + Active Clear Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[18px] font-extrabold leading-[1.35] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[20px]">
                {texts.heroTitle}
              </h1>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                표시 중{' '}
                <strong
                  data-testid="feed-visible-count"
                  className="font-mono-num text-[var(--ink-primary)]"
                >
                  {visibleItems.length}
                </strong>
                건
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {activeSectorLabel && (
                <button
                  type="button"
                  onClick={() => setSelectedSector(null)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--surface-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]"
                >
                  <span>섹터: {activeSectorLabel}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {activeThesisLabel && (
                <button
                  type="button"
                  onClick={() => setThesisStatus('all')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-content)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                >
                  <span>가설: {activeThesisLabel}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-content)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                >
                  <span>검색어: &quot;{query.trim()}&quot;</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Streamlined Filter Controls (Market Scope + optional Content Type + Mobile/Tablet inline search) */}
          <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="시장 범위 필터"
                className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
              >
                {MARKET_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    data-market-filter={opt.value}
                    onClick={() => setMarket(opt.value)}
                    className={`rounded-[6px] border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                      market === opt.value
                        ? 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                        : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {features.enableColumnsTab && (
                <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5">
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
                      className={`rounded-[6px] border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                        contentType === opt.value
                          ? 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                          : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile/tablet inline search (desktop uses single synced #global-header-search in top bar) */}
            <div className="flex items-center gap-2 lg:hidden">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={texts.searchPlaceholder}
                aria-label="피드 검색"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-56"
              />
            </div>
          </div>

          {/* Row 3: Lightweight Pill-Style Living Thesis-Status Filters */}
          <div
            role="group"
            aria-label="가설 검증 상태 필터"
            className="mt-3 flex flex-wrap items-center gap-1.5"
          >
            {THESIS_FILTER_OPTIONS.map((opt) => {
              const active = thesisStatus === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-thesis-filter={opt.value}
                  aria-pressed={active}
                  onClick={() => {
                    setThesisStatus(opt.value);
                    if (opt.value !== 'all' && contentType === 'column') {
                      setContentType('all');
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-150 ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                      : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-content)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: opt.dotColor, opacity: active ? 1 : 0.72 }}
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Unified Feed Stream */}
        <UnifiedFeed
          items={visibleItems}
          sectorsByCode={sectorsByCode}
          emptyStateText={texts.emptyState}
          adConfig={adConfig}
          enableCompanyPages={features.enableCompanyPages}
          enableMap={features.enableMap}
          highlightLead={!hasNarrowingFilter}
          onSelectCompanyQuery={(term) => setQuery(term)}
          onResetFilters={hasNarrowingFilter ? handleResetFilters : undefined}
        />
      </div>
    </div>
  );
}
