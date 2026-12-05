import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SectorCode, SectorRecord } from '@second-order/shared/client';
import {
  formatKrwVolumeParts,
  SECTOR_FLOW_SPECS,
  type FormattedVolumeParts,
  type SectorFlowDirection,
  type SectorFlowItem,
  type SectorFlowPeriod,
  type SectorFlowSnapshot,
  type SectorShareShift,
} from '../lib/sector-flow.js';

interface SignatureDonutProps {
  sectors?: SectorRecord[];
  initialSectorFlow: SectorFlowSnapshot | null;
  initialUsdKrwRate?: number | null;
  reportCountBySector: Map<SectorCode, number>;
  selectedSector: SectorCode | null;
  onSelectSector: (sector: SectorCode | null) => void;
  title: string;
  enableMap?: boolean;
  refreshIntervalMs?: number;
}

const MARKET_PERIOD_OPTIONS: Array<{
  value: SectorFlowPeriod;
  label: string;
  tooltip: string;
}> = [
  { value: '1d', label: '1일', tooltip: '최근 1거래일 기준' },
  { value: '1w', label: '5일', tooltip: '최근 5거래일(1주) 기준' },
  { value: '1m', label: '20일', tooltip: '최근 20거래일(1개월) 기준' },
];

const DEFAULT_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

function directionTextClass(direction: SectorFlowDirection): string {
  if (direction === 'up') return 'text-[var(--semantic-pressure)]';
  if (direction === 'down') return 'text-[var(--sector-cobalt)]';
  return 'text-[var(--ink-muted)]';
}

export function SignatureDonut({
  initialSectorFlow,
  initialUsdKrwRate = null,
  reportCountBySector,
  selectedSector,
  onSelectSector,
  title,
  enableMap = false,
  refreshIntervalMs = DEFAULT_REFRESH_INTERVAL_MS,
}: SignatureDonutProps) {
  const [marketPeriod, setMarketPeriod] = useState<SectorFlowPeriod>('1d');
  const [hoveredTicker, setHoveredTicker] = useState<string | null>(null);
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [sectorFlow, setSectorFlow] = useState<SectorFlowSnapshot | null>(initialSectorFlow);
  const [usdKrwRate, setUsdKrwRate] = useState<number | null>(
    initialUsdKrwRate && Number.isFinite(initialUsdKrwRate) && initialUsdKrwRate > 0
      ? initialUsdKrwRate
      : null,
  );

  // Stay synced with live USD/KRW rate broadcast by MarketPulseStrip
  useEffect(() => {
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

  const formatVolumeForDisplay = useCallback(
    (usd: number, fallbackUsdDisplay: string): FormattedVolumeParts => {
      if (usdKrwRate && usdKrwRate > 0) {
        return formatKrwVolumeParts(usd, usdKrwRate);
      }
      return { num: fallbackUsdDisplay, unit: '', text: fallbackUsdDisplay };
    },
    [usdKrwRate],
  );

  const lastFetchedMsRef = useRef<number>(
    initialSectorFlow?.fetchedAt ? Date.parse(initialSectorFlow.fetchedAt) || 0 : 0,
  );
  const inFlightRef = useRef(false);

  // Keep local ticker highlight synced when external reset clears selectedSector
  useEffect(() => {
    if (!selectedSector) {
      setSelectedTicker(null);
      return;
    }
    setSelectedTicker((prev) => {
      if (prev) {
        const match = SECTOR_FLOW_SPECS.find((s) => s.ticker === prev);
        if (match?.sectorCode === selectedSector) return prev;
      }
      return SECTOR_FLOW_SPECS.find((s) => s.sectorCode === selectedSector)?.ticker ?? null;
    });
  }, [selectedSector]);

  const fetchLatestFlow = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await fetch('/api/sector-flow', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as SectorFlowSnapshot;
      if (data && Array.isArray(data.items) && data.items.length > 0) {
        setSectorFlow(data);
        const parsed = Date.parse(data.fetchedAt);
        lastFetchedMsRef.current = Number.isFinite(parsed) ? parsed : Date.now();
      }
    } catch {
      // Preserve last valid snapshot on transient network failure
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const needsInitialFetch =
      !initialSectorFlow ||
      initialSectorFlow.items.length < SECTOR_FLOW_SPECS.length ||
      initialSectorFlow.stale ||
      Date.now() - lastFetchedMsRef.current >= refreshIntervalMs;

    if (needsInitialFetch) {
      void fetchLatestFlow();
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLatestFlow();
      }
    }, refreshIntervalMs);

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedMsRef.current >= refreshIntervalMs
      ) {
        void fetchLatestFlow();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchLatestFlow, initialSectorFlow, refreshIntervalMs]);

  const flowByTicker = useMemo(
    () => new Map<string, SectorFlowItem>((sectorFlow?.items ?? []).map((i) => [i.ticker, i])),
    [sectorFlow],
  );

  // Build 9 S&P Select Sector SPDR rows sorted by dollar volume descending
  const rankedRows = useMemo(() => {
    const rows = SECTOR_FLOW_SPECS.map((spec, idx) => {
      const flowItem = flowByTicker.get(spec.ticker) ?? null;
      const metrics = flowItem?.periods[marketPeriod] ?? null;
      return {
        ticker: spec.ticker,
        label: spec.label,
        colorHex: spec.colorHex,
        sectorCode: spec.sectorCode,
        topHoldings: spec.topHoldings,
        sortOrder: idx,
        reportCount: reportCountBySector.get(spec.sectorCode) ?? 0,
        flowItem,
        metrics,
      };
    });

    if (sectorFlow && sectorFlow.items.length > 0) {
      rows.sort((a, b) => {
        const dvDiff = (b.metrics?.dollarVolume ?? 0) - (a.metrics?.dollarVolume ?? 0);
        if (dvDiff !== 0) return dvDiff;
        const retDiff = (b.metrics?.returnPct ?? 0) - (a.metrics?.returnPct ?? 0);
        if (Math.abs(retDiff) > 0.001) return retDiff;
        return a.sortOrder - b.sortOrder;
      });
    }

    return rows;
  }, [flowByTicker, marketPeriod, reportCountBySector, sectorFlow]);

  const hasLiveFlow = Boolean(sectorFlow && sectorFlow.items.length > 0);
  const periodSummary = sectorFlow?.summary[marketPeriod] ?? null;
  const hasFlowStats = Boolean(
    hasLiveFlow &&
      periodSummary &&
      typeof periodSummary.baselineTotalDollarVolume === 'number' &&
      periodSummary.baselineTotalDollarVolume > 0 &&
      typeof periodSummary.volumeVsBaselineDisplay === 'string',
  );
  const baselineVol =
    hasFlowStats && periodSummary?.baselineTotalDollarVolume
      ? formatVolumeForDisplay(
          periodSummary.baselineTotalDollarVolume,
          periodSummary.baselineTotalDollarVolumeDisplay ?? '',
        )
      : null;
  const baselineHeading = marketPeriod === '1m' ? '직전 20일 대비' : '20일 평균 대비';
  const baselineSubPrefix =
    marketPeriod === '1d' ? '일평균' : marketPeriod === '1w' ? '5일 평균' : '직전';
  const shareShiftSubPrefix = marketPeriod === '1m' ? '직전 대비' : '평균 대비';

  const activeTicker = hoveredTicker ?? selectedTicker;
  const activeRow = activeTicker
    ? rankedRows.find((r) => r.ticker === activeTicker) ?? null
    : null;

  // Bold thick donut geometry: 240x240 viewBox, r=88, strokeWidth=38 (outer 107, inner hole 138px)
  // Large slices (>= 8% and wide enough for text) display crisp white curved labels directly inside the ring.
  const svgSize = 240;
  const cx = 120;
  const cy = 120;
  const radius = 88;
  const strokeWidth = 38;
  const circumference = 2 * Math.PI * radius;
  const totalWeight = rankedRows.reduce(
    (acc, row) => acc + (hasLiveFlow ? (row.metrics?.dollarVolume ?? 0) : 1),
    0,
  );
  const gapPx = rankedRows.length > 1 ? 2.2 : 0;

  let cumulativeFraction = 0;
  const segments = rankedRows.map((row) => {
    const weight = hasLiveFlow ? (row.metrics?.dollarVolume ?? 0) : 1;
    const fraction = totalWeight > 0 ? weight / totalWeight : 0;
    const startFraction = cumulativeFraction;
    const endFraction = startFraction + fraction;
    const rawLength = fraction * circumference;
    const dashLength = Math.max(2, rawLength - gapPx);
    const offset = -startFraction * circumference;
    cumulativeFraction = endFraction;

    // Build centered curved textPath arc for slices large enough to hold the sector label cleanly
    const startTheta = -Math.PI / 2 + startFraction * 2 * Math.PI;
    const endTheta = -Math.PI / 2 + endFraction * 2 * Math.PI;
    const midTheta = (startTheta + endTheta) / 2;
    const midNorm = ((midTheta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    // Flip text upright along the bottom arc (4 o'clock to 8 o'clock); keep top & side arcs flowing clockwise
    const isBottomHalf = midNorm > Math.PI / 6 && midNorm < Math.PI - Math.PI / 6;

    const padRad = Math.min(0.025, (endTheta - startTheta) * 0.06);
    const a1 = startTheta + padRad;
    const a2 = endTheta - padRad;
    const usableArcPx = Math.max(0, (a2 - a1) * radius);

    // Estimate label width in SVG units at fontSize 9.5px (measured ~8.5px per Korean char, ~3px per middot)
    const estLabelPx = Array.from(row.label).reduce(
      (acc, ch) => acc + (ch === '·' ? 3 : 8.5),
      0,
    );
    const showInnerLabel = hasLiveFlow && fraction >= 0.08 && usableArcPx >= estLabelPx + 4;

    let arcPathD = '';
    if (showInnerLabel) {
      const largeArc = a2 - a1 > Math.PI ? 1 : 0;
      const x1 = cx + radius * Math.cos(a1);
      const y1 = cy + radius * Math.sin(a1);
      const x2 = cx + radius * Math.cos(a2);
      const y2 = cy + radius * Math.sin(a2);
      arcPathD = isBottomHalf
        ? `M ${x2.toFixed(1)} ${y2.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 0 ${x1.toFixed(1)} ${y1.toFixed(1)}`
        : `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    }

    return {
      row,
      fraction,
      dashLength,
      offset,
      showInnerLabel,
      arcPathD,
    };
  });

  const handleToggleRow = (ticker: string, sectorCode: SectorCode) => {
    setHoveredTicker(null);
    if (selectedTicker === ticker) {
      setSelectedTicker(null);
      onSelectSector(null);
      return;
    }
    setSelectedTicker(ticker);
    onSelectSector(sectorCode);
  };

  const renderShareShiftCell = (
    kind: 'gain' | 'loss',
    heading: string,
    shift: SectorShareShift | null | undefined,
  ) => {
    if (!shift) {
      return (
        <div
          data-flow-stat={kind}
          className="flex items-baseline justify-between gap-2 px-1.5 py-1 @[440px]:flex-col @[440px]:items-stretch @[440px]:justify-start @[440px]:gap-0 @[440px]:border-l @[440px]:border-[var(--border-hairline)] @[440px]:px-3.5 @[440px]:py-0.5 @[440px]:last:pr-0"
        >
          <span className="text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
            {heading}
          </span>
          <span className="font-mono-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[440px]:mt-1 @[440px]:text-[15px]">
            --
          </span>
        </div>
      );
    }

    const isSelected = selectedTicker === shift.ticker;
    const isHovered = hoveredTicker === shift.ticker;

    return (
      <div className="@[440px]:border-l @[440px]:border-[var(--border-hairline)] @[440px]:px-2 @[440px]:last:pr-0">
        <button
          type="button"
          data-flow-stat={kind}
          data-flow-ticker={shift.ticker}
          aria-pressed={isSelected}
          aria-label={`${heading} ${shift.label} ${shareShiftSubPrefix} ${shift.deltaDisplay} 필터링`}
          onClick={() => handleToggleRow(shift.ticker, shift.sectorCode)}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setHoveredTicker(shift.ticker);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setHoveredTicker(null);
          }}
          onFocus={() => setHoveredTicker(shift.ticker)}
          onBlur={() => setHoveredTicker(null)}
          className={`flex w-full cursor-pointer items-baseline justify-between gap-2 rounded-lg px-1.5 py-1 text-left transition-colors duration-150 @[440px]:flex-col @[440px]:items-stretch @[440px]:justify-start @[440px]:gap-0 @[440px]:px-2 @[440px]:py-1 ${
            isSelected
              ? 'bg-[var(--surface-accent-soft)]'
              : isHovered
                ? 'bg-[var(--surface-canvas)]'
                : 'hover:bg-[var(--surface-canvas)]'
          }`}
        >
          <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
            {heading}
          </span>
          <span className="flex min-w-0 items-baseline gap-1.5 @[440px]:mt-1 @[440px]:flex-col @[440px]:gap-0.5">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[14px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
              <span
                className="h-2 w-2 shrink-0 rounded-[2.5px]"
                style={{ backgroundColor: shift.colorHex }}
                aria-hidden="true"
              />
              <span className="truncate">{shift.label}</span>
            </span>
            <span className="shrink-0 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
              <span className="hidden @[440px]:inline">{shareShiftSubPrefix} </span>
              <span className="font-mono-num">{shift.deltaDisplay}</span>
            </span>
          </span>
        </button>
      </div>
    );
  };

  return (
    <section
      aria-label="시장 섹터 거래대금 도넛 차트"
      data-testid="signature-donut"
      className="round-anchor-card @container p-4 sm:p-5"
    >
      {/* Row 1: Section Title + Active US Trading Date Range (Left) | Market Period Pill Switcher (Right) */}
      <div className="mb-4 border-b border-[var(--border-hairline)] pb-3.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-col gap-0.5 @[400px]:flex-row @[400px]:items-baseline @[400px]:gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand-coral)]"
                aria-hidden="true"
              />
              <h2 className="truncate text-[16px] font-extrabold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[17px]">
                {title}
              </h2>
              {!selectedSector && enableMap && (
                <a
                  href="/map"
                  className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                >
                  연결 지도
                </a>
              )}
            </div>
            {periodSummary?.dateRangeDisplay && (
              <span
                data-testid="donut-period-range"
                className="pl-4 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)] @[400px]:pl-0"
              >
                미국 증시{' '}
                <span className="font-mono-num">{periodSummary.dateRangeDisplay}</span>
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="시장 섹터 집계 기간"
            className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
          >
            {MARKET_PERIOD_OPTIONS.map((opt) => {
              const active = marketPeriod === opt.value;
              const optRange = sectorFlow?.summary[opt.value]?.dateRangeDisplay;
              const optTooltip = optRange
                ? `${opt.tooltip} (미국 증시 ${optRange})`
                : opt.tooltip;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-period-btn={opt.value}
                  title={optTooltip}
                  aria-label={optTooltip}
                  aria-pressed={active}
                  onClick={() => setMarketPeriod(opt.value)}
                  className={`rounded-[6px] border px-2.5 py-1 text-xs leading-[1.3] transition-colors duration-150 ${
                    active
                      ? 'border-[var(--border-hairline)] bg-[var(--surface-content)] font-bold text-[var(--ink-primary)]'
                      : 'border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Bold square donut with inside slice labels; side-by-side when card >= 540px */}
      <div className="grid grid-cols-1 items-center gap-4 @[540px]:grid-cols-[minmax(0,55fr)_minmax(240px,45fr)] @[540px]:gap-5">
        {/* Thick Donut SVG Ring + Curved Inside Labels + Proportional Center Readout */}
        <div className="flex min-w-0 flex-col items-center justify-center gap-2">
          <div className="relative flex aspect-square w-full max-w-[272px] items-center justify-center @[540px]:max-w-[288px]">
            <svg
              viewBox={`0 0 ${svgSize} ${svgSize}`}
              className="h-full w-full overflow-visible"
            >
              <defs>
                {segments.map(({ row, showInnerLabel, arcPathD }) =>
                  showInnerLabel ? (
                    <path
                      key={`arc-def-${row.ticker}`}
                      id={`donut-arc-${row.ticker}`}
                      d={arcPathD}
                      fill="none"
                    />
                  ) : null,
                )}
              </defs>

              <g transform={`rotate(-90 ${cx} ${cy})`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  strokeWidth={strokeWidth}
                  className="stroke-[var(--surface-recessed)]"
                />
                {segments.map(({ row, dashLength, offset }) => {
                  const isSelected = selectedTicker === row.ticker;
                  const isHovered = hoveredTicker === row.ticker;
                  const isDimmed = activeTicker !== null && activeTicker !== row.ticker;
                  return (
                    <circle
                      key={row.ticker}
                      cx={cx}
                      cy={cy}
                      r={radius}
                      fill="none"
                      stroke={row.colorHex}
                      strokeWidth={isSelected || isHovered ? strokeWidth + 3.5 : strokeWidth}
                      strokeDasharray={`${dashLength.toFixed(2)} ${circumference.toFixed(2)}`}
                      strokeDashoffset={offset.toFixed(2)}
                      opacity={!hasLiveFlow ? 0.35 : isDimmed ? 0.25 : 1}
                      data-donut-slice={row.sectorCode}
                      data-donut-ticker={row.ticker}
                      data-dollar-volume={row.metrics?.dollarVolume ?? 0}
                      data-return-pct={row.metrics?.returnPct ?? 0}
                      role="button"
                      tabIndex={0}
                      aria-label={`${row.label} ${row.ticker} (${row.topHoldings}) 거래대금 ${
                        row.metrics
                          ? usdKrwRate
                            ? `${formatVolumeForDisplay(row.metrics.dollarVolume, row.metrics.dollarVolumeDisplay).text} (${row.metrics.dollarVolumeDisplay})`
                            : row.metrics.dollarVolumeDisplay
                          : '-'
                      }, 수익률 ${row.metrics?.returnDisplay ?? '-'} 필터링`}
                      onClick={() => handleToggleRow(row.ticker, row.sectorCode)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleRow(row.ticker, row.sectorCode);
                        }
                      }}
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'mouse') setHoveredTicker(row.ticker);
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType === 'mouse') setHoveredTicker(null);
                      }}
                      className="cursor-pointer transition-[opacity,stroke-width] duration-150 focus:outline-none"
                    />
                  );
                })}
              </g>

              {/* Curved White Sector Labels Directly Inside Larger Ring Slices (>= 8%) */}
              <g className="pointer-events-none select-none">
                {segments.map(({ row, showInnerLabel }) => {
                  if (!showInnerLabel) return null;
                  const isDimmed = activeTicker !== null && activeTicker !== row.ticker;
                  return (
                    <text
                      key={`inner-label-${row.ticker}`}
                      data-donut-label={row.ticker}
                      fill="#ffffff"
                      fontSize="9.5"
                      fontWeight="700"
                      letterSpacing="-0.02em"
                      dominantBaseline="central"
                      textAnchor="middle"
                      opacity={isDimmed ? 0.35 : 0.96}
                      className="transition-opacity duration-150"
                    >
                      <textPath href={`#donut-arc-${row.ticker}`} startOffset="50%">
                        {row.label}
                      </textPath>
                    </text>
                  );
                })}
              </g>

              {/* Proportional SVG Center Readout */}
              <g className="pointer-events-none select-none" textAnchor="middle">
                {activeRow && activeRow.metrics ? (() => {
                  const vol = formatVolumeForDisplay(
                    activeRow.metrics.dollarVolume,
                    activeRow.metrics.dollarVolumeDisplay,
                  );
                  const centerUnit =
                    vol.unit && !vol.unit.endsWith('원') ? `${vol.unit}원` : vol.unit;
                  const dirColor =
                    activeRow.metrics.direction === 'up'
                      ? 'var(--semantic-pressure)'
                      : activeRow.metrics.direction === 'down'
                        ? 'var(--sector-cobalt)'
                        : 'var(--ink-muted)';
                  return (
                    <>
                      <text
                        x={cx}
                        y={cy - 20}
                        fontSize="11.5"
                        fontWeight="600"
                        fill="var(--ink-secondary)"
                      >
                        {activeRow.label}
                      </text>
                      <text
                        x={cx}
                        y={cy + 9}
                        data-testid="donut-center-value"
                        fontSize="24"
                        fontWeight="800"
                        fill="var(--ink-primary)"
                      >
                        <tspan className="font-mono-num">{vol.num}</tspan>
                        {centerUnit && (
                          <tspan fontSize="14.5" fontWeight="700" dx="1">
                            {centerUnit}
                          </tspan>
                        )}
                      </text>
                      <text
                        x={cx}
                        y={cy + 29}
                        fontSize="11"
                        fontWeight="600"
                        fill="var(--ink-muted)"
                      >
                        <tspan className="font-mono-num" fill="var(--ink-primary)">
                          {Math.round(activeRow.metrics.sharePct)}%
                        </tspan>
                        {' · '}
                        <tspan className="font-mono-num" fill={dirColor}>
                          {activeRow.metrics.returnDisplay}
                        </tspan>
                      </text>
                    </>
                  );
                })() : periodSummary ? (() => {
                  const totalVol = formatVolumeForDisplay(
                    periodSummary.totalDollarVolume,
                    periodSummary.totalDollarVolumeDisplay,
                  );
                  const centerUnit =
                    totalVol.unit && !totalVol.unit.endsWith('원')
                      ? `${totalVol.unit}원`
                      : totalVol.unit;
                  return (
                    <>
                      <text
                        x={cx}
                        y={cy - 12}
                        fontSize="11.5"
                        fontWeight="600"
                        fill="var(--ink-secondary)"
                      >
                        거래대금
                      </text>
                      <text
                        x={cx}
                        y={cy + 17}
                        data-testid="donut-center-value"
                        fontSize="25"
                        fontWeight="800"
                        fill="var(--ink-primary)"
                      >
                        <tspan className="font-mono-num">{totalVol.num}</tspan>
                        {centerUnit && (
                          <tspan fontSize="15" fontWeight="700" dx="1">
                            {centerUnit}
                          </tspan>
                        )}
                      </text>
                    </>
                  );
                })() : (
                  <>
                    <text
                      x={cx}
                      y={cy - 14}
                      fontSize="11.5"
                      fontWeight="600"
                      fill="var(--ink-secondary)"
                    >
                      거래대금
                    </text>
                    <text
                      x={cx}
                      y={cy + 10}
                      data-testid="donut-center-value"
                      fontSize="23"
                      fontWeight="800"
                      fill="var(--ink-muted)"
                      className="font-mono-num"
                    >
                      --
                    </text>
                    <text
                      x={cx}
                      y={cy + 27}
                      fontSize="10.5"
                      fontWeight="500"
                      fill="var(--ink-muted)"
                    >
                      시세 불러오는 중
                    </text>
                  </>
                )}
              </g>
            </svg>
          </div>

          {/* Fixed-Height Representative Holdings Strip (aligned directly beneath donut, zero legend overlap) */}
          <div
            data-testid="sector-holdings-readout"
            aria-live="polite"
            className="flex min-h-[26px] w-full items-center justify-center text-center"
          >
            {activeRow && (
              <div
                data-testid="sector-holdings-tooltip"
                className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-0.5 text-[11px] leading-[1.35]"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: activeRow.colorHex }}
                  aria-hidden="true"
                />
                <span className="font-medium text-[var(--ink-muted)]">대표 종목</span>
                <span className="font-semibold text-[var(--ink-primary)]">
                  {activeRow.topHoldings}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Sub-Column (40%): 9-Sector SPDR Ranking List (sorted by dollar volume desc) */}
        <div className="min-w-0">
          <div className="mb-1.5 flex h-5 items-center justify-between px-2 text-[10.5px] font-semibold text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-2">
              <span>섹터 · ETF</span>
              {selectedSector && (
                <button
                  type="button"
                  onClick={() => {
                    setHoveredTicker(null);
                    setSelectedTicker(null);
                    onSelectSector(null);
                  }}
                  className="rounded-full border border-[var(--accent-border)] bg-[var(--surface-accent-soft)] px-2 py-0.5 text-[10px] font-semibold leading-none text-[var(--accent-ink)] transition-colors duration-150 hover:border-[var(--accent-ink)]"
                >
                  전체 보기
                </button>
              )}
            </span>
            <span className="flex items-center gap-2">
              <span className="w-[62px] text-right">
                {usdKrwRate ? '거래대금(원)' : '거래대금'}
              </span>
              <span className="w-[52px] text-right">수익률</span>
            </span>
          </div>
          <ul data-testid="sector-flow-legend" className="flex flex-col gap-0.5">
            {rankedRows.map((row) => {
              const isSelected = selectedTicker === row.ticker;
              const isHovered = hoveredTicker === row.ticker;
              const rowVol = row.metrics
                ? formatVolumeForDisplay(row.metrics.dollarVolume, row.metrics.dollarVolumeDisplay)
                : null;
              const rowTitle =
                row.metrics && usdKrwRate
                  ? `대표 종목: ${row.topHoldings} · ${rowVol!.text} (${row.metrics.dollarVolumeDisplay})`
                  : `대표 종목: ${row.topHoldings}`;
              return (
                <li key={row.ticker}>
                  <button
                    type="button"
                    data-legend-sector={row.sectorCode}
                    data-legend-ticker={row.ticker}
                    data-legend-count={row.reportCount}
                    data-legend-dv={row.metrics?.dollarVolume ?? 0}
                    title={rowTitle}
                    aria-pressed={isSelected}
                    onClick={() => handleToggleRow(row.ticker, row.sectorCode)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setHoveredTicker(row.ticker);
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === 'mouse') setHoveredTicker(null);
                    }}
                    onFocus={() => setHoveredTicker(row.ticker)}
                    onBlur={() => setHoveredTicker(null)}
                    className={`flex w-full items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs leading-[1.35] transition-colors duration-150 ${
                      isSelected
                        ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]'
                        : isHovered
                          ? 'border-[var(--border-hairline)] bg-[var(--surface-canvas)]'
                          : 'border-transparent hover:bg-[var(--surface-canvas)]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: row.colorHex }}
                      />
                      <span
                        className={`truncate ${
                          isSelected
                            ? 'font-bold text-[var(--ink-primary)]'
                            : 'font-medium text-[var(--ink-primary)]'
                        }`}
                      >
                        {row.label}
                      </span>
                      <span className="font-mono-num shrink-0 text-[10px] font-medium text-[var(--ink-muted)]">
                        {row.ticker}
                      </span>
                      {row.reportCount > 0 && (
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                            isSelected
                              ? 'bg-[var(--surface-content)] text-[var(--accent-ink)]'
                              : 'bg-[var(--surface-recessed)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          글 <span className="font-mono-num">{row.reportCount}</span>
                        </span>
                      )}
                    </span>

                    <span className="flex shrink-0 items-baseline gap-2">
                      <span className="inline-flex w-[62px] items-baseline justify-end text-right text-[11px] font-semibold text-[var(--ink-primary)]">
                        {rowVol ? (
                          <>
                            <span className="font-mono-num">{rowVol.num}</span>
                            {rowVol.unit && (
                              <span className="text-[10.5px] font-semibold">{rowVol.unit}</span>
                            )}
                          </>
                        ) : (
                          <span className="font-mono-num">--</span>
                        )}
                      </span>
                      <span
                        data-sector-direction={row.metrics?.direction ?? 'flat'}
                        className={`font-mono-num w-[52px] text-right text-xs font-semibold ${
                          row.metrics
                            ? directionTextClass(row.metrics.direction)
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {row.metrics ? row.metrics.returnDisplay : '--'}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Row 3: Compact 3-Column Hairline Flow Rotation Stats (A2) */}
      {hasFlowStats && periodSummary && baselineVol && (
        <div
          data-testid="sector-flow-stats"
          className="mt-4 border-t border-[var(--border-hairline)] pt-3.5"
        >
          <div className="grid grid-cols-1 gap-1.5 @[440px]:grid-cols-3 @[440px]:gap-0">
            <div
              data-flow-stat="volume"
              className="flex items-baseline justify-between gap-2 px-1.5 py-1 @[440px]:flex-col @[440px]:items-stretch @[440px]:justify-start @[440px]:gap-0 @[440px]:py-1 @[440px]:pl-0 @[440px]:pr-3"
            >
              <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
                {baselineHeading}
              </span>
              <span className="flex items-baseline gap-1.5 @[440px]:mt-1 @[440px]:flex-col @[440px]:gap-0.5">
                <span className="font-mono-num text-[14px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
                  {periodSummary.volumeVsBaselineDisplay}
                </span>
                <span className="text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                  {baselineSubPrefix}{' '}
                  <span className="font-mono-num">{baselineVol.text}</span>
                </span>
              </span>
            </div>

            {renderShareShiftCell('gain', '비중 확대 1위', periodSummary.topShareGain)}
            {renderShareShiftCell('loss', '비중 축소 1위', periodSummary.topShareLoss)}
          </div>
        </div>
      )}
    </section>
  );
}
