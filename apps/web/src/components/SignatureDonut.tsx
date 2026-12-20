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
  formatBubbleSectorLabel,
  formatValuationBubbleSubLabel,
  MARKET_PERIOD_OPTIONS,
  resolveSectorBubbleTone,
  resolveValuationBubbleTone,
  resolveVolumeActivityLabel,
  toneCssVars,
  valuationStrokeColor,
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
import { SignatureDonutSummary } from './SignatureDonutSummary.tsx';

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
  const [viewMode, setViewMode] = useState<'flow' | 'per'>('flow');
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

  const valuationSummary = sectorFlow?.valuationSummary ?? null;
  const primaryValuationAvg =
    valuationSummary?.avgForwardPe ?? valuationSummary?.avgTrailingPe ?? null;

  // Build 9 S&P Select Sector SPDR rows sorted by dollar volume (flow) or primary PER (per)
  const rankedRows = useMemo(() => {
    const rows = SECTOR_FLOW_SPECS.map((spec, idx) => {
      const flowItem = flowByTicker.get(spec.ticker) ?? null;
      const metrics = flowItem?.periods[marketPeriod] ?? null;
      const valuation = flowItem?.valuation ?? null;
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
        valuation,
      };
    });

    if (viewMode === 'per') {
      const hasAnyPe = rows.some(
        (r) =>
          (r.valuation?.forwardPe !== null && r.valuation?.forwardPe !== undefined) ||
          (r.valuation?.trailingPe !== null && r.valuation?.trailingPe !== undefined),
      );
      if (hasAnyPe) {
        rows.sort((a, b) => {
          const aPe = a.valuation?.forwardPe ?? a.valuation?.trailingPe ?? -1;
          const bPe = b.valuation?.forwardPe ?? b.valuation?.trailingPe ?? -1;
          if (bPe !== aPe) return bPe - aPe;
          return a.sortOrder - b.sortOrder;
        });
      }
      return rows;
    }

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
  }, [flowByTicker, marketPeriod, reportCountBySector, sectorFlow, viewMode]);

  const hasLiveFlow = Boolean(sectorFlow && sectorFlow.items.length > 0);
  const hasValuation = useMemo(
    () =>
      rankedRows.some(
        (row) =>
          (row.valuation?.forwardPe !== null && row.valuation?.forwardPe !== undefined) ||
          (row.valuation?.trailingPe !== null && row.valuation?.trailingPe !== undefined),
      ),
    [rankedRows],
  );
  const isPerMode = viewMode === 'per';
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

  const { lowestPeRow, highestPeRow, maxPrimaryPe } = useMemo(() => {
    if (!hasValuation) {
      return { lowestPeRow: null, highestPeRow: null, maxPrimaryPe: 0 };
    }
    let lowest: (typeof rankedRows)[number] | null = null;
    let highest: (typeof rankedRows)[number] | null = null;
    let lowVal = Infinity;
    let highVal = -Infinity;

    for (const row of rankedRows) {
      const pe = row.valuation?.forwardPe ?? row.valuation?.trailingPe ?? null;
      if (pe === null || !Number.isFinite(pe) || pe <= 0) continue;
      if (pe < lowVal) {
        lowVal = pe;
        lowest = row;
      }
      if (pe > highVal) {
        highVal = pe;
        highest = row;
      }
    }

    return {
      lowestPeRow: lowest,
      highestPeRow: highest,
      maxPrimaryPe: Number.isFinite(highVal) && highVal > 0 ? highVal : 0,
    };
  }, [hasValuation, rankedRows]);

  const activeTicker = hoveredTicker ?? selectedTicker;
  const activeRow = activeTicker
    ? rankedRows.find((r) => r.ticker === activeTicker) ?? null
    : null;

  // Deterministic circular-frame bubble packing (dollar volume in flow mode, mild PER scale in PER mode)
  const bubbleLayout = useMemo(() => {
    if (isPerMode) {
      const inputs = rankedRows.map((row) => {
        const pe = row.valuation?.forwardPe ?? row.valuation?.trailingPe ?? null;
        return {
          id: row.ticker,
          weight: hasValuation ? Math.max(1, pe ?? primaryValuationAvg ?? 15) : 1,
        };
      });
      const nodes = computeCircularBubbleLayout(inputs, { minR: 35, maxR: 48 });
      return new Map(nodes.map((node) => [node.id, node]));
    }

    const inputs = rankedRows.map((row) => ({
      id: row.ticker,
      weight: hasLiveFlow ? Math.max(0, row.metrics?.dollarVolume ?? 0) : 1,
    }));
    const nodes = computeCircularBubbleLayout(inputs);
    return new Map(nodes.map((node) => [node.id, node]));
  }, [hasLiveFlow, hasValuation, isPerMode, primaryValuationAvg, rankedRows]);

  const ringCirc = 2 * Math.PI * BUBBLE_FOCUS_RING_RADIUS;
  const activePrimaryPe =
    activeRow?.valuation?.forwardPe ?? activeRow?.valuation?.trailingPe ?? null;
  const activeSharePct = isPerMode
    ? activePrimaryPe !== null && maxPrimaryPe > 0
      ? Math.max(0, Math.min(100, (activePrimaryPe / maxPrimaryPe) * 100))
      : 0
    : activeRow?.metrics
      ? Math.max(0, Math.min(100, activeRow.metrics.sharePct))
      : 0;
  const focusRingArcLen = (activeSharePct / 100) * ringCirc;
  const focusRingColor = isPerMode
    ? valuationStrokeColor(activePrimaryPe, primaryValuationAvg)
    : activeRow?.metrics
      ? directionStrokeColor(activeRow.metrics.direction)
      : 'var(--brand-coral)';
  const showFocusRing = isPerMode
    ? Boolean(activeRow && activePrimaryPe !== null && maxPrimaryPe > 0)
    : Boolean(activeRow && activeRow.metrics);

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
            {isPerMode
              ? valuationSummary?.asOfDisplay && (
                  <span
                    data-testid="donut-period-range"
                    className="text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]"
                  >
                    <span className="tabular-num">{valuationSummary.asOfDisplay}</span> 기준
                  </span>
                )
              : periodSummary?.dateRangeDisplay && (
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
            aria-label="시장 섹터 집계 기간 및 밸류에이션 보기"
            className="inline-flex items-baseline gap-3"
          >
            {MARKET_PERIOD_OPTIONS.map((opt) => {
              const active = !isPerMode && marketPeriod === opt.value;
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
                    if (isPerMode || marketPeriod !== opt.value) {
                      onShareEngage?.('switch_period');
                    }
                    setViewMode('flow');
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
            <span
              aria-hidden="true"
              className="h-3 w-px self-center bg-[var(--border-strong)]"
            />
            <button
              type="button"
              data-view-btn="per"
              title="9개 미국 섹터 ETF 선행·후행 PER 비교"
              aria-label="9개 미국 섹터 ETF 선행·후행 PER 비교"
              aria-pressed={isPerMode}
              onClick={() => {
                if (!isPerMode) onShareEngage?.('switch_per');
                setViewMode('per');
              }}
              className={`cursor-pointer border-b-[1.5px] pb-0.5 text-xs leading-[1.35] transition-colors duration-150 ${
                isPerMode
                  ? 'border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                  : 'border-transparent font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              PER
            </button>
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
                data-focus-share={showFocusRing ? activeSharePct.toFixed(1) : '0'}
                cx={BUBBLE_LENS_CX}
                cy={BUBBLE_LENS_CY}
                r={BUBBLE_FOCUS_RING_RADIUS}
                fill="none"
                stroke={focusRingColor}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={`${focusRingArcLen.toFixed(2)} ${ringCirc.toFixed(2)}`}
                opacity={showFocusRing ? 0.92 : 0}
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

              const rowPrimaryPe =
                row.valuation?.forwardPe ?? row.valuation?.trailingPe ?? null;
              const rowPrimaryPeDisplay =
                row.valuation?.forwardPeDisplay ?? row.valuation?.trailingPeDisplay ?? '--';
              const rowSubPeLabel =
                row.valuation?.forwardPe !== null && row.valuation?.forwardPe !== undefined
                  ? formatValuationBubbleSubLabel(row.valuation?.trailingPe)
                  : row.valuation?.trailingPe !== null && row.valuation?.trailingPe !== undefined
                    ? '후행'
                    : null;

              const hasBubbleData = isPerMode ? hasValuation : hasLiveFlow;
              const tone: SectorBubbleToneLevel = isPerMode
                ? hasValuation
                  ? resolveValuationBubbleTone(rowPrimaryPe, primaryValuationAvg)
                  : 'flat'
                : hasLiveFlow && row.metrics
                  ? resolveSectorBubbleTone(row.metrics.returnPct, row.metrics.direction)
                  : 'flat';
              const colors = toneCssVars(tone);
              const bubbleVol = row.metrics
                ? formatVolumeForDisplay(row.metrics.dollarVolume, row.metrics.dollarVolumeDisplay)
                : null;
              const displayLabel = formatBubbleSectorLabel(row.label, node.r);
              const mainLineText = isPerMode
                ? rowPrimaryPeDisplay
                : row.metrics
                  ? row.metrics.returnDisplay
                  : '--';
              const subLineText = isPerMode ? rowSubPeLabel : bubbleVol?.text ?? null;
              const showSubLine = isPerMode
                ? Boolean(hasValuation && subLineText && node.r >= 30)
                : Boolean(hasLiveFlow && subLineText && node.r >= 38);
              const nameFontSize =
                node.r >= 46 ? 12 : node.r >= 38 ? 11 : node.r >= 33 ? 10.6 : 10.2;
              const retFontSize =
                node.r >= 46 ? 14.4 : node.r >= 38 ? 13.2 : node.r >= 33 ? 12.2 : 11.4;
              const subFontSize = node.r >= 46 ? 10.6 : node.r >= 38 ? 9.8 : 9.2;
              const nameY = showSubLine ? (node.r >= 35 ? -15 : -13.5) : -7.5;
              const subY = node.r >= 35 ? 16.5 : 14.5;

              const peSummaryParts: string[] = [];
              if (row.valuation?.forwardPeDisplay) {
                peSummaryParts.push(`선행 PER ${row.valuation.forwardPeDisplay}`);
              }
              if (row.valuation?.trailingPeDisplay) {
                peSummaryParts.push(`후행 PER ${row.valuation.trailingPeDisplay}`);
              }
              const peSummaryText = peSummaryParts.join(', ');

              const ariaText = isPerMode
                ? `${row.label} ${row.ticker} (${row.topHoldings}) ${peSummaryText || 'PER 정보 없음'} 필터링`
                : `${row.label} ${row.ticker} (${row.topHoldings}) 거래대금 ${
                    row.metrics
                      ? usdKrwRate && bubbleVol
                        ? `${bubbleVol.text} (${row.metrics.dollarVolumeDisplay})`
                        : row.metrics.dollarVolumeDisplay
                      : '-'
                  }, 비중 ${row.metrics ? `${row.metrics.sharePct.toFixed(1)}%` : '-'}, 수익률 ${
                    row.metrics?.returnDisplay ?? '-'
                  }${peSummaryText ? `, ${peSummaryText}` : ''} 필터링`;

              return (
                <g
                  key={row.ticker}
                  transform={`translate(${node.x} ${node.y})`}
                  opacity={!hasBubbleData ? 0.55 : isDimmed ? 0.34 : 1}
                  data-donut-slice={row.sectorCode}
                  data-donut-ticker={row.ticker}
                  data-sector-count={row.reportCount}
                  data-dollar-volume={row.metrics?.dollarVolume ?? 0}
                  data-return-pct={row.metrics?.returnPct ?? 0}
                  data-forward-pe={row.valuation?.forwardPe ?? ''}
                  data-trailing-pe={row.valuation?.trailingPe ?? ''}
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
                    }${row.metrics ? ` · ${row.metrics.returnDisplay}` : ''}${
                      peSummaryText ? ` · ${peSummaryText}` : ''
                    }`}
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
                    y={nameY}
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
                    y={showSubLine ? 1 : 8}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={colors.fg}
                    fontSize={retFontSize}
                    fontWeight="800"
                    letterSpacing="-0.02em"
                    className="tabular-num pointer-events-none select-none"
                  >
                    {mainLineText}
                  </text>

                  {showSubLine && subLineText && (
                    <text
                      y={subY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={colors.sub}
                      fontSize={subFontSize}
                      fontWeight="600"
                      letterSpacing="-0.015em"
                      className="tabular-num pointer-events-none select-none"
                    >
                      {subLineText}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <SignatureDonutSummary
        viewMode={viewMode}
        marketPeriod={marketPeriod}
        hasLiveFlow={hasLiveFlow}
        hasValuation={hasValuation}
        periodSummary={periodSummary}
        valuationSummary={valuationSummary}
        rankedRows={rankedRows}
        activeRow={activeRow}
        activeVol={activeVol}
        totalVol={totalVol}
        totalUnit={totalUnit}
        selectedSector={selectedSector}
        selectedTicker={selectedTicker}
        hoveredTicker={hoveredTicker}
        topGainer={topGainer}
        topLoser={topLoser}
        lowestPeRow={lowestPeRow}
        highestPeRow={highestPeRow}
        volumeActivityLabel={volumeActivityLabel}
        baselineSubPrefix={baselineSubPrefix}
        fromSharedHome={fromSharedHome}
        onSetHoveredTicker={setHoveredTicker}
        onClearSelection={() => {
          setHoveredTicker(null);
          setSelectedTicker(null);
          onSelectSector(null);
        }}
        onToggleRow={handleToggleRow}
      />
    </section>
  );
}
