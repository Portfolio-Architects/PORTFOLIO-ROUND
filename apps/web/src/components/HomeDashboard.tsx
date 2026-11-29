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
import { SignatureDonut, type SummaryMetricTile } from './SignatureDonut.js';
import { UnifiedFeed } from './UnifiedFeed.js';

interface HomeDashboardProps {
  initialItems: UnifiedFeedItem[];
  sectors: SectorRecord[];
  texts: {
    heroTitle: string;
    heroDescription: string;
    donutTitle: string;
    donutSubtitle: string;
    donutWatermark: string;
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
  updatedLabel: string;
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

const PERIOD_LABELS: Record<FeedPeriod, string> = {
  all: '전체 기간',
  '30d': '최근 30일',
  '7d': '최근 7일',
};

const MARKET_SUMMARY_LABELS: Record<FeedMarketFilter, string> = {
  ALL: '한·미·거시 전체',
  US: '미국 시장',
  KR: '한국 시장',
  GLOBAL: '거시·글로벌',
};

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
  sectors,
  texts,
  adConfig,
  features,
  initialFilter,
  updatedLabel,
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

  // Period-scoped summary breakdown for the bottom-left 2x2 mini-ring KPI grid
  const summaryMetrics = useMemo<SummaryMetricTile[]>(() => {
    const periodItems = filterFeedAndReconcileDonut(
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
    ).baseFiltered;
    const total = periodItems.length;
    const pctOf = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

    const usCount = periodItems.filter((i) =>
      i.kind === 'briefing'
        ? i.marketScope === 'US' || i.marketScope === 'US_KR'
        : i.companies.some((c) => c.market === 'US'),
    ).length;
    const krCount = periodItems.filter((i) =>
      i.kind === 'briefing'
        ? i.marketScope === 'KR' || i.marketScope === 'US_KR'
        : i.companies.some((c) => c.market === 'KR'),
    ).length;

    if (features.enableColumnsTab) {
      const briefingCount = periodItems.filter((i) => i.kind === 'briefing').length;
      const columnCount = periodItems.filter((i) => i.kind === 'column').length;
      return [
        {
          id: 'briefing',
          label: '통합 리포트',
          count: briefingCount,
          pct: pctOf(briefingCount),
          colorHex: '#2B5CE6',
          active: contentType === 'briefing',
          onClick: () => setContentType((prev) => (prev === 'briefing' ? 'all' : 'briefing')),
        },
        {
          id: 'column',
          label: '에디터 칼럼',
          count: columnCount,
          pct: pctOf(columnCount),
          colorHex: '#C87D18',
          active: contentType === 'column',
          onClick: () => {
            setThesisStatus('all');
            setContentType((prev) => (prev === 'column' ? 'all' : 'column'));
          },
        },
        {
          id: 'us',
          label: '미국 시장',
          count: usCount,
          pct: pctOf(usCount),
          colorHex: '#1E8A7A',
          active: market === 'US',
          onClick: () => setMarket((prev) => (prev === 'US' ? 'ALL' : 'US')),
        },
        {
          id: 'kr',
          label: '한국 시장',
          count: krCount,
          pct: pctOf(krCount),
          colorHex: '#2A8C58',
          active: market === 'KR',
          onClick: () => setMarket((prev) => (prev === 'KR' ? 'ALL' : 'KR')),
        },
      ];
    }

    const watchingCount = periodItems.filter(
      (i) => i.kind === 'briefing' && i.thesisStatus === 'watching',
    ).length;
    const playingOutCount = periodItems.filter(
      (i) => i.kind === 'briefing' && i.thesisStatus === 'playing_out',
    ).length;

    return [
      {
        id: 'watching',
        label: THESIS_STATUS_LABELS.watching,
        count: watchingCount,
        pct: pctOf(watchingCount),
        colorHex: '#C87D18',
        active: thesisStatus === 'watching',
        onClick: () => setThesisStatus((prev) => (prev === 'watching' ? 'all' : 'watching')),
      },
      {
        id: 'playing_out',
        label: THESIS_STATUS_LABELS.playing_out,
        count: playingOutCount,
        pct: pctOf(playingOutCount),
        colorHex: '#1F8A5B',
        active: thesisStatus === 'playing_out',
        onClick: () =>
          setThesisStatus((prev) => (prev === 'playing_out' ? 'all' : 'playing_out')),
      },
      {
        id: 'us',
        label: '미국 시장',
        count: usCount,
        pct: pctOf(usCount),
        colorHex: '#2B5CE6',
        active: market === 'US',
        onClick: () => setMarket((prev) => (prev === 'US' ? 'ALL' : 'US')),
      },
      {
        id: 'kr',
        label: '한국 시장',
        count: krCount,
        pct: pctOf(krCount),
        colorHex: '#1E8A7A',
        active: market === 'KR',
        onClick: () => setMarket((prev) => (prev === 'KR' ? 'ALL' : 'KR')),
      },
    ];
  }, [initialItems, period, serverNowMs, contentType, market, thesisStatus, features.enableColumnsTab]);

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
    /* Preserves user-confirmed 4.5:5.5 (9fr:11fr) desktop grid ratio */
    <div className="grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] xl:items-start xl:gap-12">
      {/* Left Column (45% width on desktop, sticky): 9-Sector Donut + Option B Legend + 2x2 Mini-Ring KPIs */}
      <aside className="xl:sticky xl:top-16">
        <SignatureDonut
          sectors={sectors}
          sliceMap={donut.bySector}
          totalCount={donut.total}
          selectedSector={selectedSector}
          onSelectSector={setSelectedSector}
          period={period}
          onChangePeriod={setPeriod}
          title={texts.donutTitle}
          subtitle={texts.donutSubtitle}
          watermark={texts.donutWatermark}
          updatedLabel={updatedLabel}
          summaryMetrics={summaryMetrics}
          enableMap={features.enableMap}
          centerTotalLabel={features.enableColumnsTab ? '리포트·칼럼 합계' : '발행 리포트 합계'}
        />
      </aside>

      {/* Right Column (55% width on desktop): Integrated Value-Chain & Thesis Report Feed */}
      <div className="min-w-0">
        <section className="pb-4">
          {/* Title Row + Inline Count Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[16px] font-bold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[17px]">
                {texts.heroTitle}
              </h1>
              <span className="rounded border border-[var(--border-hairline)] bg-[var(--surface-recessed)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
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
                  className="inline-flex items-center gap-1.5 rounded border border-[var(--accent-ink)] bg-[var(--surface-content)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]"
                >
                  <span>섹터: {activeSectorLabel}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {activeThesisLabel && (
                <button
                  type="button"
                  onClick={() => setThesisStatus('all')}
                  className="inline-flex items-center gap-1.5 rounded border border-[var(--border-strong)] bg-[var(--surface-content)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]"
                >
                  <span>가설: {activeThesisLabel}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="inline-flex items-center gap-1.5 rounded border border-[var(--border-strong)] bg-[var(--surface-content)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-primary)]"
                >
                  <span>검색어: &quot;{query.trim()}&quot;</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
          </div>

          <p className="mt-1 text-xs leading-[1.4] text-[var(--ink-secondary)]">
            {PERIOD_LABELS[period]} 기준 · {MARKET_SUMMARY_LABELS[market]}
          </p>

          {/* Split Control Row: Market Scope (+ optional legacy Content Type) & Search */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="시장 범위 필터"
                className="inline-flex rounded border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
              >
                {MARKET_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    data-market-filter={opt.value}
                    onClick={() => setMarket(opt.value)}
                    className={`rounded-[3px] border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                      market === opt.value
                        ? 'border-[var(--border-strong)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                        : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {features.enableColumnsTab && (
                <div className="inline-flex rounded border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5">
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
                      className={`rounded-[3px] border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                        contentType === opt.value
                          ? 'border-[var(--border-strong)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                          : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={texts.searchPlaceholder}
                aria-label="피드 검색"
                className="w-full rounded border border-[var(--border-strong)] bg-[var(--surface-content)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none sm:w-52"
              />
            </div>
          </div>

          {/* Horizontal Quick Living Thesis-Status Filter Row */}
          <div
            role="group"
            aria-label="가설 검증 상태 필터"
            className="mt-3 grid grid-cols-2 gap-1.5 border-y border-[var(--border-hairline)] py-2.5 sm:grid-cols-5"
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
                  className={`inline-flex items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 first:col-span-2 sm:first:col-span-1 ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                      : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: opt.dotColor, opacity: active ? 1 : 0.7 }}
                  />
                  <span className="truncate">{opt.label}</span>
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
          onSelectCompanyQuery={(term) => setQuery(term)}
          onResetFilters={hasNarrowingFilter ? handleResetFilters : undefined}
        />
      </div>
    </div>
  );
}
