import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SectorCode, SectorRecord } from '@second-order/shared/client';
import {
  BUBBLE_FOCUS_RING_RADIUS,
  BUBBLE_LENS_CX,
  BUBBLE_LENS_CY,
  BUBBLE_LENS_INNER_RADIUS,
  BUBBLE_LENS_SIZE,
  computeCircularBubbleLayout,
  directionStrokeColor,
  directionTextClass,
  formatBubbleSectorLabel,
  MARKET_PERIOD_OPTIONS,
  resolveSectorBubbleTone,
  resolveVolumeActivityLabel,
  toneCssVars,
  type SectorBubbleToneLevel,
} from '../lib/sector-bubble-layout.js';
import {
  formatKrwVolumeParts,
  SECTOR_FLOW_SPECS,
  type FormattedVolumeParts,
  type SectorFlowItem,
  type SectorFlowPeriod,
  type SectorFlowSnapshot,
} from '../lib/sector-flow.js';
import { SectorFlowShareBar } from './share/SectorFlowShareBar.js';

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
  initialPeriod?: SectorFlowPeriod;
  fromSharedHome?: boolean;
  onShareEngage?: (action: string) => void;
}

const DEFAULT_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

export function SignatureDonut({
  initialSectorFlow,
  initialUsdKrwRate = null,
  reportCountBySector,
  selectedSector,
  onSelectSector,
  title,
  enableMap = false,
  refreshIntervalMs = DEFAULT_REFRESH_INTERVAL_MS,
  initialPeriod = '1d',
  fromSharedHome = false,
  onShareEngage,
}: SignatureDonutProps) {
  const [marketPeriod, setMarketPeriod] = useState<SectorFlowPeriod>(initialPeriod);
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
  const baselineSubPrefix =
    marketPeriod === '1d' ? '20일 평균' : marketPeriod === '1w' ? '5일 평균' : '직전 20일';
  const volumeActivityLabel = resolveVolumeActivityLabel(periodSummary?.volumeVsBaselinePct);

  const { topGainer, topLoser } = useMemo(() => {
    if (!hasLiveFlow) return { topGainer: null, topLoser: null };
    let bestUp: (typeof rankedRows)[number] | null = null;
    let worstDown: (typeof rankedRows)[number] | null = null;
    for (const row of rankedRows) {
      const m = row.metrics;
      if (!m || !Number.isFinite(m.returnPct)) continue;
      if (m.returnPct > 0 && (!bestUp || m.returnPct > bestUp.metrics!.returnPct)) {
        bestUp = row;
      }
      if (m.returnPct < 0 && (!worstDown || m.returnPct < worstDown.metrics!.returnPct)) {
        worstDown = row;
      }
    }
    return { topGainer: bestUp, topLoser: worstDown };
  }, [hasLiveFlow, rankedRows]);

  const activeTicker = hoveredTicker ?? selectedTicker;
  const activeRow = activeTicker
    ? rankedRows.find((r) => r.ticker === activeTicker) ?? null
    : null;

  // Deterministic circular-frame bubble packing (area proportional to dollar volume)
  const bubbleLayout = useMemo(() => {
    const inputs = rankedRows.map((row) => ({
      id: row.ticker,
      weight: hasLiveFlow ? Math.max(0, row.metrics?.dollarVolume ?? 0) : 1,
    }));
    const nodes = computeCircularBubbleLayout(inputs);
    return new Map(nodes.map((node) => [node.id, node]));
  }, [hasLiveFlow, rankedRows]);

  const ringCirc = 2 * Math.PI * BUBBLE_FOCUS_RING_RADIUS;
  const activeSharePct = activeRow?.metrics ? Math.max(0, Math.min(100, activeRow.metrics.sharePct)) : 0;
  const focusRingArcLen = (activeSharePct / 100) * ringCirc;
  const focusRingColor = activeRow?.metrics
    ? directionStrokeColor(activeRow.metrics.direction)
    : 'var(--brand-coral)';

  const handleToggleRow = (ticker: string, sectorCode: SectorCode) => {
    onShareEngage?.('select_sector');
    setHoveredTicker(null);
    if (selectedTicker === ticker) {
      setSelectedTicker(null);
      onSelectSector(null);
      return;
    }
    setSelectedTicker(ticker);
    onSelectSector(sectorCode);
  };

  const renderMoverStatCell = (
    kind: 'gain' | 'loss',
    heading: string,
    row: (typeof rankedRows)[number] | null,
    isFirst: boolean,
  ) => {
    const borderClass = isFirst
      ? '@[320px]:pl-0 @[320px]:pr-1.5 @[440px]:pr-2'
      : '@[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:px-1.5 @[440px]:px-2';

    if (!row || !row.metrics) {
      return (
        <div className={borderClass}>
          <div
            data-flow-stat={kind}
            className="flex items-baseline justify-between gap-2 px-1.5 py-1 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 @[320px]:py-1"
          >
            <span className="text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
              {heading}
            </span>
            <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[320px]:mt-1 @[320px]:text-[15px]">
              --
            </span>
          </div>
        </div>
      );
    }

    const isSelected = selectedTicker === row.ticker;
    const isHovered = hoveredTicker === row.ticker;

    return (
      <div className={borderClass}>
        <button
          type="button"
          data-flow-stat={kind}
          data-flow-ticker={row.ticker}
          aria-pressed={isSelected}
          aria-label={`${heading} ${row.label} ${row.metrics.returnDisplay} 필터링`}
          onClick={() => handleToggleRow(row.ticker, row.sectorCode)}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setHoveredTicker(row.ticker);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setHoveredTicker(null);
          }}
          onFocus={() => setHoveredTicker(row.ticker)}
          onBlur={() => setHoveredTicker(null)}
          className={`flex w-full cursor-pointer items-baseline justify-between gap-2 rounded-lg px-1.5 py-1 text-left transition-colors duration-150 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 @[320px]:px-1.5 @[320px]:py-1 @[440px]:px-2 ${
            isSelected
              ? 'bg-[var(--surface-accent-soft)]'
              : isHovered
                ? 'bg-[var(--surface-recessed)]/75'
                : 'hover:bg-[var(--surface-recessed)]/75'
          }`}
        >
          <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
            {heading}
          </span>
          <span className="flex min-w-0 items-baseline gap-1.5 @[320px]:mt-1 @[320px]:flex-col @[320px]:gap-0.5">
            <span className="truncate text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
              {row.label}
            </span>
            <span
              className={`tabular-num shrink-0 text-[11.5px] font-bold leading-[1.3] ${directionTextClass(row.metrics.direction)}`}
            >
              {row.metrics.returnDisplay}
            </span>
          </span>
        </button>
      </div>
    );
  };

  const totalVol = periodSummary
    ? formatVolumeForDisplay(periodSummary.totalDollarVolume, periodSummary.totalDollarVolumeDisplay)
    : null;
  const totalUnit = totalVol?.unit && !totalVol.unit.endsWith('원') ? `${totalVol.unit}원` : (totalVol?.unit ?? '');

  const activeVol = activeRow?.metrics
    ? formatVolumeForDisplay(activeRow.metrics.dollarVolume, activeRow.metrics.dollarVolumeDisplay)
    : null;

  return (
    <section
      aria-label="시장 섹터 거래대금 버블 맵"
      data-testid="signature-donut"
      className="@container"
    >
      {/* Row 1: Editorial Serif Title + Active US Trading Date Range (Left) | Editorial Underline Period Tabs (Right) */}
      <div className="mb-4 border-b border-[var(--border-ink)] pb-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-col gap-0.5 @[400px]:flex-row @[400px]:items-baseline @[400px]:gap-2.5">
            <div className="flex min-w-0 items-baseline gap-2.5">
              <h2 className="font-editorial-serif truncate text-[19px] font-bold leading-[1.3] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
                {title}
              </h2>
              {!selectedSector && enableMap && (
                <a
                  href="/map"
                  className="shrink-0 border-b border-[var(--border-strong)] pb-px text-[11px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]"
                >
                  연결 지도
                </a>
              )}
            </div>
            {periodSummary?.dateRangeDisplay && (
              <span
                data-testid="donut-period-range"
                className="text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]"
              >
                <span className="tabular-num">{periodSummary.dateRangeDisplay}</span>
                {marketPeriod === '1d' ? ' 기준' : ''}
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="시장 섹터 집계 기간"
            className="inline-flex items-baseline gap-3.5"
          >
            {MARKET_PERIOD_OPTIONS.map((opt) => {
              const active = marketPeriod === opt.value;
              const optRange = sectorFlow?.summary[opt.value]?.dateRangeDisplay;
              const optTooltip = optRange
                ? `${opt.tooltip} (${optRange})`
                : opt.tooltip;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-period-btn={opt.value}
                  title={optTooltip}
                  aria-label={optTooltip}
                  aria-pressed={active}
                  onClick={() => {
                    if (marketPeriod !== opt.value) onShareEngage?.('switch_period');
                    setMarketPeriod(opt.value);
                  }}
                  className={`cursor-pointer border-b-[1.5px] pb-0.5 text-xs leading-[1.35] transition-colors duration-150 ${
                    active
                      ? 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                      : 'border-transparent font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Circular Frame Bubble Lens + Interactive Outer Focus Ring */}
      <div className="flex flex-col items-center">
        <div className="relative mx-auto aspect-square w-full max-w-[348px]">
          <svg
            viewBox={`0 0 ${BUBBLE_LENS_SIZE} ${BUBBLE_LENS_SIZE}`}
            className="h-full w-full overflow-visible"
            role="group"
            aria-label="9개 미국 섹터 ETF 거래대금 및 수익률 원형 버블 맵"
          >
            {/* Soft warm circular backdrop */}
            <circle
              cx={BUBBLE_LENS_CX}
              cy={BUBBLE_LENS_CY}
              r={BUBBLE_LENS_INNER_RADIUS + 3}
              fill="var(--surface-content)"
            />

            {/* Calm base Round frame ring */}
            <circle
              cx={BUBBLE_LENS_CX}
              cy={BUBBLE_LENS_CY}
              r={BUBBLE_FOCUS_RING_RADIUS}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="2.5"
              opacity="0.55"
            />

            {/* Interactive Focus Ring: fills active sector's market share (%) from 12 o'clock */}
            <g transform={`rotate(-90 ${BUBBLE_LENS_CX} ${BUBBLE_LENS_CY})`}>
              <circle
                data-testid="sector-focus-ring"
                data-focus-share={activeRow?.metrics ? activeSharePct.toFixed(1) : '0'}
                cx={BUBBLE_LENS_CX}
                cy={BUBBLE_LENS_CY}
                r={BUBBLE_FOCUS_RING_RADIUS}
                fill="none"
                stroke={focusRingColor}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={`${focusRingArcLen.toFixed(2)} ${ringCirc.toFixed(2)}`}
                opacity={activeRow && activeRow.metrics ? 0.92 : 0}
                className="sector-focus-ring-arc pointer-events-none"
              />
            </g>

            {/* 9 Area-Proportional Sector Bubbles */}
            {rankedRows.map((row) => {
              const node = bubbleLayout.get(row.ticker);
              if (!node) return null;

              const isSelected = selectedTicker === row.ticker;
              const isHovered = hoveredTicker === row.ticker;
              const isFocused = isSelected || isHovered;
              const isDimmed = activeTicker !== null && !isFocused;

              const tone: SectorBubbleToneLevel =
                hasLiveFlow && row.metrics
                  ? resolveSectorBubbleTone(row.metrics.returnPct, row.metrics.direction)
                  : 'flat';
              const colors = toneCssVars(tone);
              const bubbleVol = row.metrics
                ? formatVolumeForDisplay(row.metrics.dollarVolume, row.metrics.dollarVolumeDisplay)
                : null;
              const displayLabel = formatBubbleSectorLabel(row.label, node.r);
              const showVolLine = hasLiveFlow && bubbleVol !== null && node.r >= 38;
              const nameFontSize =
                node.r >= 46 ? 12 : node.r >= 38 ? 11 : node.r >= 33 ? 10.8 : 10.2;
              const retFontSize =
                node.r >= 46 ? 14.4 : node.r >= 38 ? 13.2 : node.r >= 33 ? 12.2 : 11.4;
              const volFontSize = node.r >= 46 ? 10.8 : 10;

              const ariaText = `${row.label} ${row.ticker} (${row.topHoldings}) 거래대금 ${
                row.metrics
                  ? usdKrwRate && bubbleVol
                    ? `${bubbleVol.text} (${row.metrics.dollarVolumeDisplay})`
                    : row.metrics.dollarVolumeDisplay
                  : '-'
              }, 비중 ${row.metrics ? `${row.metrics.sharePct.toFixed(1)}%` : '-'}, 수익률 ${
                row.metrics?.returnDisplay ?? '-'
              } 필터링`;

              return (
                <g
                  key={row.ticker}
                  transform={`translate(${node.x} ${node.y})`}
                  opacity={!hasLiveFlow ? 0.55 : isDimmed ? 0.34 : 1}
                  data-donut-slice={row.sectorCode}
                  data-donut-ticker={row.ticker}
                  data-sector-count={row.reportCount}
                  data-dollar-volume={row.metrics?.dollarVolume ?? 0}
                  data-return-pct={row.metrics?.returnPct ?? 0}
                  data-bubble-tone={tone}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={ariaText}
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
                  onFocus={() => setHoveredTicker(row.ticker)}
                  onBlur={() => setHoveredTicker(null)}
                  className="sector-bubble-group focus:outline-none"
                >
                  <title>
                    {`${row.label} (${row.ticker}) · ${row.topHoldings}${
                      bubbleVol ? ` · ${bubbleVol.text}` : ''
                    }${row.metrics ? ` · ${row.metrics.returnDisplay}` : ''}`}
                  </title>

                  <circle
                    r={node.r + 4}
                    fill="none"
                    stroke="var(--accent-ink)"
                    strokeWidth="2.2"
                    opacity="0"
                    className="sector-bubble-focus-ring pointer-events-none"
                  />

                  {isFocused && (
                    <circle
                      r={node.r + 2.5}
                      fill="none"
                      stroke="var(--ink-primary)"
                      strokeWidth="1.5"
                      opacity="0.32"
                    />
                  )}

                  <circle
                    r={node.r}
                    fill={colors.bg}
                    stroke={colors.stroke}
                    strokeWidth={isFocused ? 1.8 : 1}
                  />

                  {/* Subtle coral indicator dot when editorial notes exist for this sector */}
                  {row.reportCount > 0 && (
                    <circle
                      cx={0}
                      cy={-node.r + 7}
                      r={2.2}
                      fill={tone === 'up3' || tone === 'dn3' ? '#ffffff' : 'var(--brand-coral)'}
                      opacity={tone === 'up3' || tone === 'dn3' ? 0.85 : 0.9}
                    />
                  )}

                  <text
                    y={showVolLine ? -15 : -7.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={colors.name}
                    fontSize={nameFontSize}
                    fontWeight="700"
                    letterSpacing="-0.025em"
                    className="pointer-events-none select-none"
                  >
                    {displayLabel}
                  </text>

                  <text
                    y={showVolLine ? 1 : 8}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={colors.fg}
                    fontSize={retFontSize}
                    fontWeight="800"
                    letterSpacing="-0.02em"
                    className="tabular-num pointer-events-none select-none"
                  >
                    {row.metrics ? row.metrics.returnDisplay : '--'}
                  </text>

                  {showVolLine && bubbleVol && (
                    <text
                      y={16.5}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={colors.sub}
                      fontSize={volFontSize}
                      fontWeight="600"
                      letterSpacing="-0.015em"
                      className="tabular-num pointer-events-none select-none"
                    >
                      {bubbleVol.text}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Row 3: Unified Fixed-Height KPI & Active Sector Detail Block (locked h-[50px] for zero layout shift) */}
      <div
        data-testid="sector-flow-kpi"
        aria-live="polite"
        className="mt-3.5 flex h-[50px] flex-col justify-between overflow-hidden"
      >
        {activeRow && activeRow.metrics && activeVol ? (
          <>
            <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
              <div className="flex min-w-0 items-baseline gap-2 overflow-hidden">
                <span className="shrink-0 text-[15px] font-extrabold leading-none tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[16px]">
                  {activeRow.label}
                </span>
                <span
                  data-testid="donut-center-value"
                  className="tabular-num shrink-0 text-[15px] font-extrabold leading-none tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[16px]"
                >
                  {activeVol.num}
                  {activeVol.unit && (
                    <span className="ml-0.5 text-[12px] font-bold">{activeVol.unit}</span>
                  )}
                </span>
                <span
                  data-sector-direction={activeRow.metrics.direction}
                  className={`tabular-num shrink-0 text-[13px] font-bold leading-none ${directionTextClass(activeRow.metrics.direction)}`}
                >
                  {activeRow.metrics.returnDisplay}
                </span>
                <span className="tabular-num truncate text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
                  비중 {activeRow.metrics.sharePct.toFixed(1)}%
                </span>
              </div>
              {selectedSector && (
                <button
                  type="button"
                  onClick={() => {
                    setHoveredTicker(null);
                    setSelectedTicker(null);
                    onSelectSector(null);
                  }}
                  className="shrink-0 cursor-pointer whitespace-nowrap border-b border-[var(--accent-border)] pb-px text-[11.5px] font-semibold leading-none text-[var(--accent-ink)] transition-colors duration-150 hover:border-[var(--accent-ink)]"
                >
                  전체 보기
                </button>
              )}
            </div>

            <div
              data-testid="sector-holdings-tooltip"
              className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[12px] leading-none"
            >
              <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden">
                <span className="shrink-0 text-[11.5px] font-medium text-[var(--ink-muted)]">
                  대표 종목
                </span>
                <span className="truncate font-semibold text-[var(--ink-primary)]">
                  {activeRow.topHoldings}
                </span>
              </span>
              {activeRow.reportCount > 0 && (
                <span className="shrink-0 text-[11.5px] font-medium text-[var(--accent-ink)]">
                  노트 <span className="tabular-num font-semibold">{activeRow.reportCount}</span>건
                </span>
              )}
            </div>
          </>
        ) : totalVol && periodSummary ? (
          <>
            <div className="text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
              총 거래대금
            </div>
            <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
              <span
                data-testid="donut-center-value"
                className="tabular-num shrink-0 text-[22px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ink-primary)] sm:text-[23px]"
              >
                {totalVol.num}
                {totalUnit && (
                  <span className="ml-0.5 text-[13px] font-bold">{totalUnit}</span>
                )}
              </span>
              <span className="shrink-0 text-[12px] font-semibold leading-none text-[var(--ink-muted)]">
                <span className="text-[var(--semantic-pressure)]">
                  상승 <span className="tabular-num">{periodSummary.upCount}</span>
                </span>
                {' · '}
                <span className="text-[var(--sector-cobalt)]">
                  하락 <span className="tabular-num">{periodSummary.downCount}</span>
                </span>
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
              총 거래대금
            </div>
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              <span
                data-testid="donut-center-value"
                className="tabular-num text-[22px] font-extrabold leading-none text-[var(--ink-muted)] sm:text-[23px]"
              >
                --
              </span>
              <span className="text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
                시세 불러오는 중
              </span>
            </div>
          </>
        )}
      </div>

      {/* Row 4: Intuitive 3-Column Market Summary (Top Gainer / Top Loser / Volume Activity) */}
      {hasLiveFlow && periodSummary && (
        <>
          <div
            data-testid="sector-flow-stats"
            className="mt-3 border-y border-[var(--border-hairline)] py-3"
          >
            <div className="grid grid-cols-1 gap-1.5 @[320px]:grid-cols-3 @[320px]:gap-0">
              {renderMoverStatCell('gain', '상승 1위', topGainer, true)}
              {renderMoverStatCell('loss', '하락 1위', topLoser, false)}

              <div className="@[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:pl-2.5 @[320px]:pr-0 @[440px]:pl-3.5">
                <div
                  data-flow-stat="volume"
                  className="flex items-baseline justify-between gap-2 px-1.5 py-1 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 @[320px]:px-0 @[320px]:py-1"
                >
                  <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
                    평소 대비 거래
                  </span>
                  {volumeActivityLabel && periodSummary.volumeVsBaselineDisplay ? (
                    <span className="flex items-baseline gap-1.5 @[320px]:mt-1 @[320px]:flex-col @[320px]:gap-0.5">
                      <span className="text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
                        {volumeActivityLabel}
                      </span>
                      <span className="tabular-num text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                        {baselineSubPrefix} {periodSummary.volumeVsBaselineDisplay}
                      </span>
                    </span>
                  ) : (
                    <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[320px]:mt-1 @[320px]:text-[15px]">
                      --
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
          <SectorFlowShareBar
            period={marketPeriod}
            dateRangeDisplay={periodSummary.dateRangeDisplay}
            upCount={periodSummary.upCount}
            downCount={periodSummary.downCount}
            leaderTicker={topGainer?.ticker ?? periodSummary.leaderTicker}
            rows={rankedRows
              .filter((r) => r.metrics !== null)
              .map((r) => ({
                ticker: r.ticker,
                label: r.label,
                returnPct: r.metrics!.returnPct,
                returnDisplay: r.metrics!.returnDisplay,
                direction: r.metrics!.direction,
                sharePct: r.metrics!.sharePct,
              }))}
            fromSharedHome={fromSharedHome}
          />
        </>
      )}
    </section>
  );
}
