import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatDollarVolume,
  formatKrwVolumeParts,
  SECTOR_FLOW_SPECS,
} from '../lib/sector-flow-shared.js';
import {
  computeTrendChartGeometry,
  formatTrendDateShort,
  formatTrendValue,
  isLongTrendRange,
  pickDefaultVisibleTrendTickers,
  SECTOR_TREND_CACHE_TTL_MS,
  SECTOR_TREND_MAX_VISIBLE,
  SECTOR_TREND_RANGE_OPTIONS,
  sliceTrendWindow,
  toggleVisibleTrendTicker,
  type SectorTrendMetric,
  type SectorTrendRange,
  type SectorTrendSnapshot,
  type SectorTrendSpan,
} from '../lib/sector-trend-shared.js';

export interface SectorTrendChartProps {
  initialSectorTrend: SectorTrendSnapshot | null;
  initialUsdKrwRate?: number | null;
  focusedSectorTicker: string | null;
  hoveredSectorTicker: string | null;
}

const METRIC_LABELS: Readonly<Record<SectorTrendMetric, string>> = {
  return: '수익률',
  flow_share: '거래대금 비중',
  per: 'PER',
};

const IS_PROD_SSR = Boolean(import.meta.env.SSR && import.meta.env.PROD);

const TAB_BASE = 'inline-flex min-h-[36px] cursor-pointer items-center border-b-[1.5px] px-0.5 pb-0.5 text-xs leading-[1.35] transition-colors duration-150 lg:min-h-0 lg:px-0';
const TAB_ACTIVE = 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]';
const TAB_IDLE = 'border-transparent font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]';

function formatCompactDailyVolume(usd: number | null, usdKrwRate: number | null): string | null {
  if (usd === null || !Number.isFinite(usd) || usd <= 0) return null;
  if (usdKrwRate && Number.isFinite(usdKrwRate) && usdKrwRate > 0) {
    return formatKrwVolumeParts(usd, usdKrwRate).text;
  }
  return formatDollarVolume(usd);
}

function valueToneClass(val: number | null, metric: SectorTrendMetric): string {
  if (val === null || !Number.isFinite(val)) return 'text-[var(--ink-muted)]';
  if (metric !== 'return') return 'text-[var(--ink-primary)]';
  if (val > 0) return 'text-[var(--semantic-pressure)]';
  if (val < 0) return 'text-[var(--sector-cobalt)]';
  return 'text-[var(--ink-muted)]';
}

export function SectorTrendChart({
  initialSectorTrend,
  initialUsdKrwRate = null,
  focusedSectorTicker,
  hoveredSectorTicker,
}: SectorTrendChartProps) {
  const [snapshots, setSnapshots] = useState<Record<SectorTrendSpan, SectorTrendSnapshot | null>>({
    '1y': initialSectorTrend,
    '5y': null,
  });
  const [loadingBySpan, setLoadingBySpan] = useState<Record<SectorTrendSpan, boolean>>({
    '1y': !initialSectorTrend || initialSectorTrend.dates.length < 2,
    '5y': false,
  });
  const [failedBySpan, setFailedBySpan] = useState<Record<SectorTrendSpan, boolean>>({
    '1y': false,
    '5y': false,
  });
  const [metric, setMetric] = useState<SectorTrendMetric>('return');
  const [range, setRange] = useState<SectorTrendRange>('3m');
  const [customTickersByMetric, setCustomTickersByMetric] = useState<
    Partial<Record<SectorTrendMetric, string[]>>
  >({});
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoveredLegendTicker, setHoveredLegendTicker] = useState<string | null>(null);
  const [usdKrwRate, setUsdKrwRate] = useState<number | null>(
    initialUsdKrwRate && Number.isFinite(initialUsdKrwRate) && initialUsdKrwRate > 0
      ? initialUsdKrwRate
      : null,
  );

  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const snapshotsRef = useRef(snapshots);
  snapshotsRef.current = snapshots;
  const lastFetchedMsRef = useRef<Record<SectorTrendSpan, number>>({
    '1y': initialSectorTrend?.fetchedAt ? Date.parse(initialSectorTrend.fetchedAt) || 0 : 0,
    '5y': 0,
  });
  const inFlightRef = useRef<Record<SectorTrendSpan, boolean>>({ '1y': false, '5y': false });
  const abortRef = useRef<Record<SectorTrendSpan, AbortController | null>>({ '1y': null, '5y': null });
  const [chartSize, setChartSize] = useState<{ width: number; height: number }>({
    width: 560,
    height: 280,
  });

  // Stay synced with live USD/KRW rate broadcast by MarketPulseStrip
  useEffect(() => {
    if (IS_PROD_SSR) return;
    const onPulse = (ev: Event) => {
      const detail = (ev as CustomEvent<{ items?: Array<{ id?: string; value?: number }> }>).detail;
      const fx = detail?.items?.find((item) => item.id === 'usdkrw')?.value;
      if (typeof fx === 'number' && Number.isFinite(fx) && fx > 0) {
        setUsdKrwRate(fx);
      }
    };
    window.addEventListener('round:market-pulse', onPulse);
    return () => window.removeEventListener('round:market-pulse', onPulse);
  }, []);

  const loadTrendSpan = useCallback(async (span: SectorTrendSpan) => {
    if (IS_PROD_SSR || inFlightRef.current[span]) return;
    inFlightRef.current[span] = true;
    const controller = new AbortController();
    abortRef.current[span] = controller;
    try {
      const url = span === '5y' ? '/api/sector-trend?span=5y' : '/api/sector-trend';
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        setFailedBySpan((p) => ({ ...p, [span]: true }));
        return;
      }
      const data = (await res.json()) as SectorTrendSnapshot;
      if (data && Array.isArray(data.dates) && data.dates.length >= 2 && Array.isArray(data.series)) {
        setSnapshots((p) => ({ ...p, [span]: data }));
        setFailedBySpan((p) => ({ ...p, [span]: false }));
        const parsed = Date.parse(data.fetchedAt);
        lastFetchedMsRef.current[span] = Number.isFinite(parsed) ? parsed : Date.now();
      } else {
        setFailedBySpan((p) => ({ ...p, [span]: true }));
      }
    } catch {
      if (!controller.signal.aborted) setFailedBySpan((p) => ({ ...p, [span]: true }));
    } finally {
      if (abortRef.current[span] === controller) abortRef.current[span] = null;
      inFlightRef.current[span] = false;
      if (!controller.signal.aborted) setLoadingBySpan((p) => ({ ...p, [span]: false }));
    }
  }, []);

  const perReady = Boolean(snapshots['1y']?.perHistory?.ready);
  const effectiveMetric: SectorTrendMetric = metric === 'per' && !perReady ? 'return' : metric;
  const activeSpan: SectorTrendSpan = effectiveMetric !== 'per' && isLongTrendRange(range) ? '5y' : '1y';
  const activeSnapshot = snapshots[activeSpan];
  const needsFull1yHydration = Boolean(
    activeSpan === '1y' &&
      snapshots['1y']?.ssrTrimmed &&
      (effectiveMetric !== 'return' || range === '1y'),
  );
  const loading = loadingBySpan[activeSpan] || needsFull1yHydration;
  const fetchFailed = failedBySpan[activeSpan];
  const activeSpanRef = useRef(activeSpan);
  activeSpanRef.current = activeSpan;

  useEffect(() => {
    if (IS_PROD_SSR) return;
    const isNeedsFetch = (s: SectorTrendSnapshot | null, fetchedMs: number) =>
      !s ||
      s.dates.length < 2 ||
      s.series.length < SECTOR_FLOW_SPECS.length ||
      !s.benchmark ||
      s.stale ||
      !Number.isFinite(fetchedMs) ||
      Date.now() - fetchedMs >= SECTOR_TREND_CACHE_TTL_MS;
    const initMs = initialSectorTrend?.fetchedAt ? Date.parse(initialSectorTrend.fetchedAt) : Number.NaN;
    if (isNeedsFetch(initialSectorTrend, initMs)) {
      void loadTrendSpan('1y');
    } else {
      setLoadingBySpan((p) => ({ ...p, '1y': false }));
    }
    const onVis = () => {
      const span = activeSpanRef.current;
      if (document.visibilityState === 'visible' && Date.now() - lastFetchedMsRef.current[span] >= SECTOR_TREND_CACHE_TTL_MS) {
        void loadTrendSpan(span);
      }
    };
    const aborts = abortRef.current;
    document.addEventListener('visibilitychange', onVis);
    return () => {
      aborts['1y']?.abort();
      aborts['5y']?.abort();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [initialSectorTrend, loadTrendSpan]);

  useEffect(() => {
    if (IS_PROD_SSR || !needsFull1yHydration) return;
    setLoadingBySpan((p) => ({ ...p, '1y': true }));
    void loadTrendSpan('1y');
  }, [needsFull1yHydration, loadTrendSpan]);

  useEffect(() => {
    if (IS_PROD_SSR || activeSpan !== '5y') return;
    const cur = snapshotsRef.current['5y'];
    const staleOrMissing =
      !cur ||
      cur.dates.length < 2 ||
      cur.series.length < SECTOR_FLOW_SPECS.length ||
      !cur.benchmark ||
      cur.stale ||
      !lastFetchedMsRef.current['5y'] ||
      Date.now() - lastFetchedMsRef.current['5y'] >= SECTOR_TREND_CACHE_TTL_MS;
    if (staleOrMissing) {
      if (!cur) setLoadingBySpan((p) => ({ ...p, '5y': true }));
      void loadTrendSpan('5y');
    }
  }, [activeSpan, loadTrendSpan]);

  useEffect(() => {
    if (IS_PROD_SSR) return;
    const el = chartWrapRef.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      const w = Math.round(width);
      const h = Math.round(height);
      if (w >= 220 && h >= 140) setChartSize((p) => (p.width === w && p.height === h ? p : { width: w, height: h }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { if (metric === 'per' && !perReady) setMetric('return'); }, [metric, perReady]);
  useEffect(() => { setHoverIdx(null); setHoveredLegendTicker(null); }, [effectiveMetric, range]);

  const windowData = useMemo(() => sliceTrendWindow(activeSnapshot, range, effectiveMetric), [activeSnapshot, range, effectiveMetric]);
  const defaultTickers = useMemo(() => pickDefaultVisibleTrendTickers(windowData, effectiveMetric), [windowData, effectiveMetric]);
  const validTickersSet = useMemo(
    () => new Set(windowData.lines.filter((l) => l.values.some((v) => v !== null)).map((l) => l.ticker)),
    [windowData.lines],
  );

  const selectedTickers = useMemo(() => {
    const custom = customTickersByMetric[effectiveMetric];
    if (custom && custom.length > 0) {
      const filtered = custom.filter((t) => validTickersSet.has(t));
      if (filtered.length > 0) return filtered;
    }
    return defaultTickers;
  }, [customTickersByMetric, defaultTickers, effectiveMetric, validTickersSet]);

  const emphasisTicker = useMemo(() => {
    const raw = hoveredLegendTicker ?? hoveredSectorTicker ?? focusedSectorTicker;
    return raw && validTickersSet.has(raw) ? raw : null;
  }, [focusedSectorTicker, hoveredLegendTicker, hoveredSectorTicker, validTickersSet]);

  const renderedTickers = useMemo(() => {
    if (emphasisTicker && !selectedTickers.includes(emphasisTicker)) {
      return [...selectedTickers, emphasisTicker];
    }
    return selectedTickers;
  }, [emphasisTicker, selectedTickers]);

  const backgroundTickers = useMemo(() => {
    const fg = new Set(renderedTickers);
    return windowData.lines
      .filter((l) => validTickersSet.has(l.ticker) && !fg.has(l.ticker))
      .map((l) => l.ticker);
  }, [renderedTickers, validTickersSet, windowData.lines]);

  const geometry = useMemo(
    () =>
      computeTrendChartGeometry({
        windowData,
        visibleTickers: renderedTickers,
        backgroundTickers,
        width: chartSize.width,
        height: chartSize.height,
      }),
    [backgroundTickers, chartSize.height, chartSize.width, renderedTickers, windowData],
  );

  const activeIdx = useMemo(() => {
    const n = windowData.dates.length;
    if (n === 0) return null;
    if (hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n) return hoverIdx;
    return n - 1;
  }, [hoverIdx, windowData.dates.length]);

  const linesByTicker = useMemo(
    () => new Map(windowData.lines.map((l) => [l.ticker, l])),
    [windowData.lines],
  );

  const activeReadoutLines = useMemo(() => {
    if (activeIdx === null) return [];
    const list = renderedTickers
      .map((ticker) => linesByTicker.get(ticker))
      .filter((line): line is NonNullable<typeof line> => Boolean(line));
    const sorted = list.sort((a, b) => {
      if (a.ticker === emphasisTicker) return -1;
      if (b.ticker === emphasisTicker) return 1;
      const av = a.values[activeIdx] ?? -Infinity;
      const bv = b.values[activeIdx] ?? -Infinity;
      return bv - av;
    });
    return sorted.slice(0, SECTOR_TREND_MAX_VISIBLE);
  }, [activeIdx, emphasisTicker, linesByTicker, renderedTickers]);

  const handleToggleSector = (ticker: string) => {
    if (!validTickersSet.has(ticker)) return;
    setCustomTickersByMetric((prev) => {
      const current = prev[effectiveMetric] ?? defaultTickers;
      const next = toggleVisibleTrendTicker(
        current,
        ticker,
        focusedSectorTicker,
        SECTOR_TREND_MAX_VISIBLE,
      );
      return {
        ...prev,
        [effectiveMetric]: next,
      };
    });
  };

  const resolvePointerIdx = (clientX: number, rect: DOMRect): number | null => {
    if (!geometry || windowData.dates.length < 2 || rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * chartSize.width;
    const relX = svgX - geometry.padLeft;
    const clamped = Math.max(0, Math.min(geometry.plotWidth, relX));
    return Math.round((clamped / geometry.plotWidth) * (windowData.dates.length - 1));
  };

  const handlePointerAt = (clientX: number, rect: DOMRect, allowTouchToggleOff = false) => {
    const idx = resolvePointerIdx(clientX, rect);
    if (idx === null) return;
    setHoverIdx((prev) => {
      if (allowTouchToggleOff && prev !== null) {
        const tolerance = Math.max(1, Math.round(windowData.dates.length * 0.03));
        if (Math.abs(idx - prev) <= tolerance) return null;
      }
      return idx;
    });
  };

  const availableMetrics: SectorTrendMetric[] = perReady
    ? ['return', 'flow_share', 'per']
    : ['return', 'flow_share'];

  const spansMultipleYears =
    windowData.dates.length > 1 &&
    windowData.dates[0]!.slice(0, 4) !== windowData.dates[windowData.dates.length - 1]!.slice(0, 4);
  const isWeekly = activeSnapshot?.interval === '1wk';
  const activeDateText =
    activeIdx !== null && windowData.dates[activeIdx]
      ? formatTrendDateShort(windowData.dates[activeIdx]!, spansMultipleYears)
      : '';
  const benchmarkValAtActive =
    activeIdx !== null && windowData.benchmarkValues
      ? windowData.benchmarkValues[activeIdx] ?? null
      : null;

  // Render non-emphasized lines first, emphasized line last so it sits crisply on top
  const orderedPlotTickers = useMemo(() => {
    if (!emphasisTicker) return renderedTickers;
    return [
      ...renderedTickers.filter((t) => t !== emphasisTicker),
      ...renderedTickers.filter((t) => t === emphasisTicker),
    ];
  }, [emphasisTicker, renderedTickers]);

  const hasChartData = Boolean(
    !needsFull1yHydration && geometry && windowData.dates.length >= 2 && windowData.lines.length > 0,
  );
  const prefetchFull1y = () => {
    if (!IS_PROD_SSR && snapshotsRef.current['1y']?.ssrTrimmed) {
      void loadTrendSpan('1y');
    }
  };

  return (
    <section
      aria-label="9개 미국 섹터 흐름 추이 선그래프"
      data-testid="sector-trend-chart"
      data-trend-active-metric={effectiveMetric}
      data-trend-active-range={range}
      data-trend-focused-ticker={emphasisTicker ?? ''}
      className="@container flex min-w-0 flex-1 flex-col"
    >
      {/* Row 1: Editorial Serif Title + Range Display (Left) | Metric & Range Underline Tabs (Right) */}
      <div
        data-testid="trend-header"
        className="border-b border-[var(--border-strong)] pb-3.5"
      >
        <div className="flex flex-col gap-y-2 @[580px]:flex-row @[580px]:items-baseline @[580px]:justify-between @[580px]:gap-x-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-editorial-serif truncate text-[19px] font-bold leading-[1.3] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
              섹터 흐름 추이
            </h2>
            {windowData.dateRangeDisplay && (
              <span
                data-testid="trend-date-range"
                className="tabular-num inline-block whitespace-nowrap text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]"
              >
                {windowData.dateRangeDisplay}
              </span>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-baseline gap-x-3 gap-y-1.5">
            <div
              role="group"
              aria-label="섹터 추이 지표 선택"
              className="inline-flex items-baseline gap-2.5"
            >
              {availableMetrics.map((m) => {
                const active = effectiveMetric === m;
                return (
                  <button
                    key={m}
                    type="button"
                    data-trend-metric={m}
                    aria-pressed={active}
                    onPointerEnter={m !== 'return' ? prefetchFull1y : undefined}
                    onClick={() => setMetric(m)}
                    className={`${TAB_BASE} ${active ? TAB_ACTIVE : TAB_IDLE}`}
                  >
                    {METRIC_LABELS[m]}
                  </button>
                );
              })}
            </div>

            <span
              aria-hidden="true"
              className="h-3 w-px self-center bg-[var(--border-strong)]"
            />

            <div
              role="group"
              aria-label="섹터 추이 기간 선택"
              className="inline-flex items-baseline gap-2.5"
            >
              {SECTOR_TREND_RANGE_OPTIONS.map((opt) => {
                const active = range === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-trend-range={opt.value}
                    aria-pressed={active}
                    onPointerEnter={opt.value === '1y' ? prefetchFull1y : undefined}
                    onClick={() => setRange(opt.value)}
                    className={`${TAB_BASE} ${active ? TAB_ACTIVE : TAB_IDLE}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Fixed-height Crosshair Readout Bar (Zero CLS across tabs, ranges & hover) */}
      <div
        data-testid="trend-readout"
        className="flex min-h-[82px] flex-wrap content-center items-center gap-x-2 gap-y-1 border-b border-[var(--border-hairline)] py-2 text-[11px] leading-[18px] @[580px]:min-h-[60px] @[580px]:gap-x-2.5 @[580px]:text-[11.5px]"
      >
        {hasChartData && activeIdx !== null ? (
          <>
            <span className="tabular-num inline-block min-w-[74px] shrink-0 font-semibold text-[var(--ink-secondary)]">
              {activeDateText}
              {hoverIdx === null ? ' 기준' : ''}
            </span>
            {effectiveMetric === 'return' && benchmarkValAtActive !== null && (
              <span
                data-testid="trend-benchmark-readout"
                className="inline-flex shrink-0 items-center gap-1 text-[var(--ink-secondary)]"
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-0 w-3 border-t border-dashed border-[var(--ink-muted)]"
                />
                <span className="font-medium">S&amp;P 500</span>
                <span className="tabular-num font-semibold">
                  {formatTrendValue(benchmarkValAtActive, 'return')}
                </span>
              </span>
            )}
            {activeReadoutLines.map((line) => {
              const val = line.values[activeIdx] ?? null;
              const isEmp = emphasisTicker === line.ticker;
              const dailyVol =
                effectiveMetric === 'flow_share'
                  ? formatCompactDailyVolume(line.dollarVolumes?.[activeIdx] ?? null, usdKrwRate)
                  : null;
              const fwdPe =
                effectiveMetric === 'per' ? (line.forwardPeValues?.[activeIdx] ?? null) : null;

              return (
                <span
                  key={line.ticker}
                  data-readout-ticker={line.ticker}
                  className={`inline-flex shrink-0 items-center gap-1 transition-opacity duration-150 ${
                    emphasisTicker && !isEmp ? 'opacity-55' : 'opacity-100'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full @[580px]:h-2 @[580px]:w-2"
                    style={{ backgroundColor: line.colorHex }}
                  />
                  <span
                    className={
                      isEmp ? 'font-bold text-[var(--ink-primary)]' : 'font-medium text-[var(--ink-secondary)]'
                    }
                  >
                    {line.label}
                  </span>
                  <span
                    className={`tabular-num font-bold ${valueToneClass(val, effectiveMetric)}`}
                  >
                    {effectiveMetric === 'per' && val !== null
                      ? `${line.valueKind === 'fwd' ? 'FWD' : 'TTM'} ${formatTrendValue(val, 'per')}`
                      : formatTrendValue(val, effectiveMetric)}
                  </span>
                  {dailyVol && (
                    <span className="tabular-num text-[10.5px] font-medium text-[var(--ink-muted)] @[580px]:text-[11px]">
                      ({isWeekly ? `주간 ${dailyVol}` : dailyVol})
                    </span>
                  )}
                  {effectiveMetric === 'per' && line.valueKind === 'ttm' && fwdPe !== null && (
                    <span className="tabular-num text-[10.5px] font-medium text-[var(--ink-muted)] @[580px]:text-[11px]">
                      FWD {fwdPe.toFixed(1)}
                    </span>
                  )}
                </span>
              );
            })}
            {hoverIdx !== null && (
              <button
                type="button"
                data-testid="trend-crosshair-reset"
                onClick={() => setHoverIdx(null)}
                aria-label="선택한 날짜 해제하고 최신 기준으로 돌아가기"
                className="ml-auto inline-flex min-h-[28px] shrink-0 cursor-pointer items-center border-b border-[var(--accent-border)] text-[11px] font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:border-[var(--accent-ink)]"
              >
                최신으로
              </button>
            )}
          </>
        ) : (
          <span className="text-[var(--ink-muted)]">
            {loading ? '9개 섹터 시계열 불러오는 중' : '섹터 추이 데이터를 준비 중입니다.'}
          </span>
        )}
      </div>

      {/* Row 3: Responsive Pure SVG Multi-Line Plot */}
      <div
        ref={chartWrapRef}
        className="relative mt-2 h-[224px] w-full sm:h-[272px] lg:h-auto lg:min-h-[264px] lg:flex-1"
      >
        {loading && !hasChartData ? (
          <div
            role="status"
            aria-label="섹터 흐름 추이 차트 불러오는 중"
            className="flex h-full flex-col justify-between py-3"
          >
            <div className="h-px w-full bg-[var(--border-hairline)]" />
            <div className="h-28 w-full animate-pulse rounded bg-[var(--surface-recessed)]" />
            <div className="h-px w-full bg-[var(--border-hairline)]" />
          </div>
        ) : !hasChartData || !geometry ? (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 text-center">
            <p className="text-xs leading-[1.6] text-[var(--ink-secondary)]">
              {fetchFailed
                ? '섹터 추이 시세를 일시적으로 불러오지 못했습니다.'
                : '표시할 섹터 시계열 데이터가 아직 없습니다.'}
            </p>
            {fetchFailed && (
              <button
                type="button"
                onClick={() => {
                  setLoadingBySpan((p) => ({ ...p, [activeSpan]: true }));
                  setFailedBySpan((p) => ({ ...p, [activeSpan]: false }));
                  void loadTrendSpan(activeSpan);
                }}
                className="cursor-pointer border-b border-[var(--accent-border)] pb-px text-xs font-semibold text-[var(--accent-ink)] hover:border-current"
              >
                다시 불러오기
              </button>
            )}
          </div>
        ) : (
          <svg
            width={chartSize.width}
            height={chartSize.height}
            viewBox={`0 0 ${chartSize.width} ${chartSize.height}`}
            role="img"
            aria-label={`9개 미국 섹터 ${METRIC_LABELS[effectiveMetric]} 추이 선그래프`}
            className="block h-full w-full touch-pan-y select-none overflow-visible lg:absolute lg:inset-0"
            onPointerDown={(e) =>
              handlePointerAt(e.clientX, e.currentTarget.getBoundingClientRect(), e.pointerType !== 'mouse')
            }
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse' || e.buttons > 0) {
                handlePointerAt(e.clientX, e.currentTarget.getBoundingClientRect(), false);
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setHoverIdx(null);
            }}
          >
            {/* Horizontal Gridlines + Symmetrical Left & Right Y-Axis Labels */}
            {geometry.yTicks.map((tick, idx) => {
              const isZero = tick.val === 0 && effectiveMetric === 'return';
              const axisFill = isZero ? 'var(--ink-primary)' : 'var(--ink-secondary)';
              const axisWeight = isZero ? '700' : '600';
              return (
                <g key={idx}>
                  <line x1={geometry.padLeft} y1={tick.y} x2={geometry.padLeft + geometry.plotWidth} y2={tick.y} stroke="var(--border-hairline)" strokeWidth="1" strokeDasharray={isZero ? undefined : '2 3'} />
                  <text data-trend-yaxis="left" x={geometry.padLeft - 6} y={tick.y + 3.5} textAnchor="end" fill={axisFill} fontSize="11" fontWeight={axisWeight} className="tabular-num">{tick.label}</text>
                  <text data-trend-yaxis="right" x={geometry.padLeft + geometry.plotWidth + 6} y={tick.y + 3.5} textAnchor="start" fill={axisFill} fontSize="11" fontWeight={axisWeight} className="tabular-num">{tick.label}</text>
                </g>
              );
            })}

            {/* 0% Baseline for Return Comparison */}
            {geometry.zeroY !== null && (
              <line x1={geometry.padLeft} y1={geometry.zeroY} x2={geometry.padLeft + geometry.plotWidth} y2={geometry.zeroY} stroke="var(--border-strong)" strokeWidth="1" />
            )}

            {/* Background Context Lines (remaining sectors for full 9-sector spread) */}
            {backgroundTickers.map((ticker) => {
              const line = linesByTicker.get(ticker);
              const d = geometry.seriesPaths[ticker];
              if (!line || !d) return null;
              return (
                <path key={`bg-${ticker}`} data-trend-bg-line={ticker} d={d} fill="none" stroke={line.colorHex} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" opacity={emphasisTicker ? 0.14 : 0.25} />
              );
            })}

            {/* S&P 500 (SPY) Dashed Benchmark Line */}
            {geometry.benchmarkPath && (
              <path data-trend-benchmark="SPY" d={geometry.benchmarkPath} fill="none" stroke="var(--ink-muted)" strokeWidth="1.35" strokeDasharray="4 3" strokeLinecap="round" strokeLinejoin="round" opacity={emphasisTicker ? 0.55 : 0.8} />
            )}

            {/* Foreground Highlighted Sector Trend Polylines */}
            {orderedPlotTickers.map((ticker) => {
              const line = linesByTicker.get(ticker);
              const d = geometry.seriesPaths[ticker];
              if (!line || !d) return null;
              const isEmp = emphasisTicker === ticker;
              const strokeWidth = emphasisTicker ? (isEmp ? 2.6 : 1.35) : 1.9;
              const opacity = emphasisTicker ? (isEmp ? 1 : 0.36) : 0.95;
              return (
                <path key={ticker} data-trend-line={ticker} data-trend-emphasized={isEmp ? 'true' : 'false'} d={d} fill="none" stroke={line.colorHex} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" opacity={opacity} />
              );
            })}

            {/* X-Axis Date Labels */}
            {geometry.xTicks.map((tick, idx) => (
              <text key={tick.idx} x={tick.x} y={geometry.padTop + geometry.plotHeight + 17} textAnchor={idx === 0 ? 'start' : idx === geometry.xTicks.length - 1 ? 'end' : 'middle'} fill="var(--ink-secondary)" fontSize="11" fontWeight="600" className="tabular-num">{tick.label}</text>
            ))}

            {/* Crosshair Vertical Line & Active Point Markers */}
            {activeIdx !== null && (
              <g pointerEvents="none">
                {hoverIdx !== null && (
                  <line data-testid="trend-crosshair-line" x1={geometry.xAt(activeIdx)} y1={geometry.padTop} x2={geometry.xAt(activeIdx)} y2={geometry.padTop + geometry.plotHeight} stroke="var(--ink-muted)" strokeWidth="1" strokeDasharray="3 3" opacity="0.7" />
                )}
                {orderedPlotTickers.map((ticker) => {
                  const line = linesByTicker.get(ticker);
                  const val = line?.values[activeIdx] ?? null;
                  if (!line || val === null || !Number.isFinite(val)) return null;
                  const isEmp = emphasisTicker === ticker;
                  return (
                    <circle key={ticker} cx={geometry.xAt(activeIdx)} cy={geometry.yAt(val)} r={isEmp ? 4.2 : hoverIdx !== null ? 3.4 : 2.8} fill={line.colorHex} stroke="var(--surface-canvas)" strokeWidth="1.5" opacity={emphasisTicker && !isEmp ? 0.45 : 1} />
                  );
                })}
              </g>
            )}
          </svg>
        )}
      </div>

      {/* Row 4: 9-Sector Hairline Toggle Legend (3x3 Grid, Max 5 Active Lines) */}
      <div
        data-testid="trend-sector-legend"
        className="mt-3 grid grid-cols-3 border-y border-[var(--border-hairline)]"
      >
        {SECTOR_FLOW_SPECS.map((spec, idx) => {
          const line = linesByTicker.get(spec.ticker);
          const hasData = validTickersSet.has(spec.ticker);
          const isSelected = hasData && selectedTickers.includes(spec.ticker);
          const isEmphasized = hasData && emphasisTicker === spec.ticker;
          const isRendered = isSelected || isEmphasized;
          const latestVal = line?.latestValue ?? null;
          const colBorder = idx % 3 !== 2 ? 'border-r border-[var(--border-hairline)]' : '';
          const rowBorder = idx < 6 ? 'border-b border-[var(--border-hairline)]' : '';

          return (
            <button
              key={spec.ticker}
              type="button"
              disabled={!hasData}
              data-trend-toggle={spec.ticker}
              data-trend-active={isRendered ? 'true' : 'false'}
              aria-pressed={isSelected}
              onClick={() => handleToggleSector(spec.ticker)}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse' && hasData) setHoveredLegendTicker(spec.ticker); }}
              onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHoveredLegendTicker((p) => (p === spec.ticker ? null : p)); }}
              onFocus={() => { if (hasData) setHoveredLegendTicker(spec.ticker); }}
              onBlur={() => setHoveredLegendTicker((p) => (p === spec.ticker ? null : p))}
              className={`round-hairline-cell relative flex min-w-0 flex-col gap-0.5 px-2 py-2.5 text-left transition-colors duration-150 sm:px-3 ${colBorder} ${rowBorder} ${
                hasData ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'
              } ${isEmphasized ? 'bg-[var(--surface-content)]' : ''}`}
            >
              {isEmphasized && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                  style={{ backgroundColor: spec.colorHex }}
                />
              )}
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full transition-opacity duration-150"
                  style={
                    isRendered
                      ? { backgroundColor: spec.colorHex }
                      : { border: `1.5px solid ${spec.colorHex}`, opacity: 0.55 }
                  }
                />
                <span
                  className={`truncate text-[11.5px] leading-[1.3] sm:text-[12px] ${
                    isRendered
                      ? 'font-bold text-[var(--ink-primary)]'
                      : 'font-medium text-[var(--ink-muted)]'
                  }`}
                >
                  {spec.label}
                </span>
              </span>
              <span
                className={`tabular-num pl-3.5 text-[11px] leading-[1.3] sm:text-[11.5px] ${
                  isRendered
                    ? `font-bold ${valueToneClass(latestVal, effectiveMetric)}`
                    : 'font-medium text-[var(--ink-muted)]'
                }`}
              >
                {formatTrendValue(latestVal, effectiveMetric)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Row 5: Quiet Legal & Comparison Footer (matches left SectorFlowShareBar hairline row height) */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[var(--border-hairline)] py-3.5 text-[11px] leading-[1.45] text-[var(--ink-muted)]">
        <span>
          최대 <span className="tabular-num">{SECTOR_TREND_MAX_VISIBLE}</span>개 비교
          {effectiveMetric === 'return' ? ' · 점선 S&P 500' : ''}
        </span>
        <span>참고용 지표이며 매매 권유가 아닙니다.</span>
      </div>
    </section>
  );
}
