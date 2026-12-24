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
  pickDefaultVisibleTrendTickers,
  SECTOR_TREND_CACHE_TTL_MS,
  SECTOR_TREND_MAX_VISIBLE,
  SECTOR_TREND_RANGE_OPTIONS,
  sliceTrendWindow,
  toggleVisibleTrendTicker,
  type SectorTrendMetric,
  type SectorTrendRange,
  type SectorTrendSnapshot,
} from '../lib/sector-trend-shared.js';

export interface SectorTrendChartProps {
  initialSectorTrend: SectorTrendSnapshot | null;
  initialUsdKrwRate?: number | null;
  focusedSectorTicker: string | null;
  hoveredSectorTicker: string | null;
}

const METRIC_LABELS: Readonly<Record<SectorTrendMetric, string>> = {
  return: '수익률',
  flow_share: '자금 비중',
  per: 'PER',
};

const IS_PROD_SSR = Boolean(import.meta.env.SSR && import.meta.env.PROD);

const TAB_BASE = 'cursor-pointer border-b-[1.5px] pb-0.5 text-xs leading-[1.35] transition-colors duration-150';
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
  const [snapshot, setSnapshot] = useState<SectorTrendSnapshot | null>(initialSectorTrend);
  const [loading, setLoading] = useState<boolean>(
    !initialSectorTrend || initialSectorTrend.dates.length < 2,
  );
  const [fetchFailed, setFetchFailed] = useState<boolean>(false);
  const [metric, setMetric] = useState<SectorTrendMetric>('return');
  const [range, setRange] = useState<SectorTrendRange>('3m');
  const [customTickersByMetric, setCustomTickersByMetric] = useState<
    Partial<Record<SectorTrendMetric, string[]>>
  >({});
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [usdKrwRate, setUsdKrwRate] = useState<number | null>(
    initialUsdKrwRate && Number.isFinite(initialUsdKrwRate) && initialUsdKrwRate > 0
      ? initialUsdKrwRate
      : null,
  );

  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const lastFetchedMsRef = useRef<number>(
    initialSectorTrend?.fetchedAt ? Date.parse(initialSectorTrend.fetchedAt) || 0 : 0,
  );
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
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

  const loadLatestTrend = useCallback(async () => {
    if (IS_PROD_SSR || inFlightRef.current) return;
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch('/api/sector-trend', {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        setFetchFailed(true);
        return;
      }
      const data = (await res.json()) as SectorTrendSnapshot;
      if (data && Array.isArray(data.dates) && data.dates.length >= 2 && Array.isArray(data.series)) {
        setSnapshot(data);
        setFetchFailed(false);
        const parsed = Date.parse(data.fetchedAt);
        lastFetchedMsRef.current = Number.isFinite(parsed) ? parsed : Date.now();
      } else {
        setFetchFailed(true);
      }
    } catch {
      if (!controller.signal.aborted) setFetchFailed(true);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      inFlightRef.current = false;
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (IS_PROD_SSR) return;
    const initialFetchedMs = initialSectorTrend?.fetchedAt
      ? Date.parse(initialSectorTrend.fetchedAt)
      : Number.NaN;
    const isInitialExpired =
      !Number.isFinite(initialFetchedMs) ||
      Date.now() - initialFetchedMs >= SECTOR_TREND_CACHE_TTL_MS;
    const needsFetch =
      !initialSectorTrend ||
      initialSectorTrend.dates.length < 2 ||
      initialSectorTrend.series.length < SECTOR_FLOW_SPECS.length ||
      !initialSectorTrend.benchmark ||
      initialSectorTrend.stale ||
      isInitialExpired;
    if (needsFetch) {
      void loadLatestTrend();
    } else {
      setLoading(false);
    }

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedMsRef.current >= SECTOR_TREND_CACHE_TTL_MS
      ) {
        void loadLatestTrend();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      abortRef.current?.abort();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [initialSectorTrend, loadLatestTrend]);

  useEffect(() => {
    if (IS_PROD_SSR) return;
    const el = chartWrapRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w >= 220 && h >= 140) {
        setChartSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const perReady = Boolean(snapshot?.perHistory?.ready);
  const effectiveMetric: SectorTrendMetric = metric === 'per' && !perReady ? 'return' : metric;

  useEffect(() => {
    if (metric === 'per' && !perReady) {
      setMetric('return');
    }
  }, [metric, perReady]);

  useEffect(() => {
    setHoverIdx(null);
  }, [effectiveMetric, range]);

  const windowData = useMemo(
    () => sliceTrendWindow(snapshot, range, effectiveMetric),
    [snapshot, range, effectiveMetric],
  );

  const defaultTickers = useMemo(
    () => pickDefaultVisibleTrendTickers(windowData, effectiveMetric),
    [windowData, effectiveMetric],
  );

  const validTickersSet = useMemo(
    () =>
      new Set(
        windowData.lines
          .filter((l) => l.values.some((v) => v !== null))
          .map((l) => l.ticker),
      ),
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
    const raw = hoveredSectorTicker ?? focusedSectorTicker;
    return raw && validTickersSet.has(raw) ? raw : null;
  }, [focusedSectorTicker, hoveredSectorTicker, validTickersSet]);

  const renderedTickers = useMemo(() => {
    if (emphasisTicker && !selectedTickers.includes(emphasisTicker)) {
      return [...selectedTickers, emphasisTicker];
    }
    return selectedTickers;
  }, [emphasisTicker, selectedTickers]);

  const geometry = useMemo(
    () =>
      computeTrendChartGeometry({
        windowData,
        visibleTickers: renderedTickers,
        width: chartSize.width,
        height: chartSize.height,
      }),
    [chartSize.height, chartSize.width, renderedTickers, windowData],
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
    return list.sort((a, b) => {
      if (a.ticker === emphasisTicker) return -1;
      if (b.ticker === emphasisTicker) return 1;
      const av = a.values[activeIdx] ?? -Infinity;
      const bv = b.values[activeIdx] ?? -Infinity;
      return bv - av;
    });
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

  const handlePointerAt = (clientX: number, rect: DOMRect) => {
    if (!geometry || windowData.dates.length < 2 || rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * chartSize.width;
    const relX = svgX - geometry.padLeft;
    const clamped = Math.max(0, Math.min(geometry.plotWidth, relX));
    const idx = Math.round((clamped / geometry.plotWidth) * (windowData.dates.length - 1));
    setHoverIdx(idx);
  };

  const availableMetrics: SectorTrendMetric[] = perReady
    ? ['return', 'flow_share', 'per']
    : ['return', 'flow_share'];

  const activeDateText =
    activeIdx !== null && windowData.dates[activeIdx]
      ? formatTrendDateShort(windowData.dates[activeIdx]!)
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

  const hasChartData = Boolean(geometry && windowData.dates.length >= 2 && windowData.lines.length > 0);

  return (
    <section
      aria-label="9개 미국 섹터 흐름 추이 선그래프"
      data-testid="sector-trend-chart"
      data-trend-active-metric={effectiveMetric}
      data-trend-active-range={range}
      data-trend-focused-ticker={emphasisTicker ?? ''}
      className="flex min-w-0 flex-col"
    >
      {/* Row 1: Editorial Serif Title + Range Display (Left) | Metric & Range Underline Tabs (Right) */}
      <div className="border-b border-[var(--border-strong)] pb-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-editorial-serif truncate text-[19px] font-bold leading-[1.3] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
              섹터 흐름 추이
            </h2>
            {windowData.dateRangeDisplay && (
              <span
                data-testid="trend-date-range"
                className="tabular-num text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]"
              >
                {windowData.dateRangeDisplay}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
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

      {/* Row 2: Fixed-height Crosshair Readout Bar (Zero CLS on hover/touch) */}
      <div
        data-testid="trend-readout"
        className="flex min-h-[46px] flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--border-hairline)] py-2 text-[11.5px] leading-[1.45]"
      >
        {hasChartData && activeIdx !== null ? (
          <>
            <span className="tabular-num shrink-0 font-semibold text-[var(--ink-secondary)]">
              {activeDateText}
              {hoverIdx === null ? ' 기준' : ''}
            </span>
            {effectiveMetric === 'return' && benchmarkValAtActive !== null && (
              <span
                data-testid="trend-benchmark-readout"
                className="inline-flex shrink-0 items-center gap-1.5 text-[var(--ink-secondary)]"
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
                  className={`inline-flex shrink-0 items-center gap-1.5 transition-opacity duration-150 ${
                    emphasisTicker && !isEmp ? 'opacity-55' : 'opacity-100'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full"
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
                    <span className="tabular-num text-[11px] font-medium text-[var(--ink-muted)]">
                      ({dailyVol})
                    </span>
                  )}
                  {effectiveMetric === 'per' && line.valueKind === 'ttm' && fwdPe !== null && (
                    <span className="tabular-num text-[11px] font-medium text-[var(--ink-muted)]">
                      FWD {fwdPe.toFixed(1)}
                    </span>
                  )}
                </span>
              );
            })}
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
        className="relative mt-2 h-[224px] w-full sm:h-[272px] lg:h-[364px]"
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
                  setLoading(true);
                  setFetchFailed(false);
                  void loadLatestTrend();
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
            className="block h-full w-full touch-pan-y select-none overflow-visible"
            onPointerDown={(e) => handlePointerAt(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse' || e.buttons > 0) {
                handlePointerAt(e.clientX, e.currentTarget.getBoundingClientRect());
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setHoverIdx(null);
            }}
          >
            {/* Horizontal Gridlines + Right Y-Axis Labels */}
            {geometry.yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={geometry.padLeft}
                  y1={tick.y}
                  x2={geometry.padLeft + geometry.plotWidth}
                  y2={tick.y}
                  stroke="var(--border-hairline)"
                  strokeWidth="1"
                  strokeDasharray={tick.val === 0 && effectiveMetric === 'return' ? undefined : '2 3'}
                />
                <text
                  x={geometry.padLeft + geometry.plotWidth + 6}
                  y={tick.y + 3.5}
                  fill="var(--ink-muted)"
                  fontSize="10"
                  className="tabular-num"
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* 0% Baseline for Return Comparison */}
            {geometry.zeroY !== null && (
              <line
                x1={geometry.padLeft}
                y1={geometry.zeroY}
                x2={geometry.padLeft + geometry.plotWidth}
                y2={geometry.zeroY}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
            )}

            {/* S&P 500 (SPY) Dashed Benchmark Line */}
            {geometry.benchmarkPath && (
              <path
                data-trend-benchmark="SPY"
                d={geometry.benchmarkPath}
                fill="none"
                stroke="var(--ink-muted)"
                strokeWidth="1.35"
                strokeDasharray="4 3"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={emphasisTicker ? 0.55 : 0.8}
              />
            )}

            {/* Sector Trend Polylines */}
            {orderedPlotTickers.map((ticker) => {
              const line = linesByTicker.get(ticker);
              const d = geometry.seriesPaths[ticker];
              if (!line || !d) return null;
              const isEmp = emphasisTicker === ticker;
              const strokeWidth = emphasisTicker ? (isEmp ? 2.6 : 1.35) : 1.85;
              const opacity = emphasisTicker ? (isEmp ? 1 : 0.36) : 0.92;
              return (
                <path
                  key={ticker}
                  data-trend-line={ticker}
                  data-trend-emphasized={isEmp ? 'true' : 'false'}
                  d={d}
                  fill="none"
                  stroke={line.colorHex}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={opacity}
                />
              );
            })}

            {/* X-Axis Date Labels */}
            {geometry.xTicks.map((tick, idx) => (
              <text
                key={tick.idx}
                x={tick.x}
                y={geometry.padTop + geometry.plotHeight + 17}
                textAnchor={
                  idx === 0
                    ? 'start'
                    : idx === geometry.xTicks.length - 1
                      ? 'end'
                      : 'middle'
                }
                fill="var(--ink-muted)"
                fontSize="10"
                className="tabular-num"
              >
                {tick.label}
              </text>
            ))}

            {/* Crosshair Vertical Line & Active Point Markers */}
            {activeIdx !== null && (
              <g pointerEvents="none">
                {hoverIdx !== null && (
                  <line
                    data-testid="trend-crosshair-line"
                    x1={geometry.xAt(activeIdx)}
                    y1={geometry.padTop}
                    x2={geometry.xAt(activeIdx)}
                    y2={geometry.padTop + geometry.plotHeight}
                    stroke="var(--ink-muted)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.7"
                  />
                )}
                {orderedPlotTickers.map((ticker) => {
                  const line = linesByTicker.get(ticker);
                  const val = line?.values[activeIdx] ?? null;
                  if (!line || val === null || !Number.isFinite(val)) return null;
                  const isEmp = emphasisTicker === ticker;
                  return (
                    <circle
                      key={ticker}
                      cx={geometry.xAt(activeIdx)}
                      cy={geometry.yAt(val)}
                      r={isEmp ? 4.2 : hoverIdx !== null ? 3.4 : 2.8}
                      fill={line.colorHex}
                      stroke="var(--surface-content)"
                      strokeWidth="1.5"
                      opacity={emphasisTicker && !isEmp ? 0.45 : 1}
                    />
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

      {/* Row 5: Quiet Legal & Comparison Footer */}
      <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[11px] leading-[1.45] text-[var(--ink-muted)]">
        <span>
          최대 <span className="tabular-num">{SECTOR_TREND_MAX_VISIBLE}</span>개 비교
          {effectiveMetric === 'return' ? ' · 점선 S&P 500' : ''}
        </span>
        <span>참고용 지표이며 매매 권유가 아닙니다.</span>
      </div>
    </section>
  );
}
