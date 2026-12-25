import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SectorCode, SectorRecord } from '@second-order/shared/client';
import {
  BUBBLE_FOCUS_RING_RADIUS,
  BUBBLE_LENS_CX,
  BUBBLE_LENS_CY,
  BUBBLE_LENS_INNER_RADIUS,
  BUBBLE_LENS_SIZE,
  buildRankedSectorRows,
  computeCircularBubbleLayout,
  directionStrokeColor,
  directionTextClass,
  findBestReturnSector,
  findSectorFlowExtremes,
  findSectorPeExtremes,
  formatPeNumber,
  MARKET_PERIOD_OPTIONS,
  resolveShareShiftRows,
  resolveVolumeActivityLabel,
  valuationStrokeColor,
} from '../lib/sector-bubble-layout.js';
import {
  formatKrwVolumeParts,
  SECTOR_FLOW_SPECS,
  type FormattedVolumeParts,
  type SectorFlowItem,
  type SectorFlowPeriod,
  type SectorFlowSnapshot,
} from '../lib/sector-flow-shared.js';
import { SectorMobileChipGrid } from './SectorBoardStatCells.tsx';
import { SectorFlowBubbles } from './SectorFlowBubbles.tsx';
import { SectorHoldingsBubbles } from './SectorHoldingsBubbles.tsx';
import { SectorHoldingsLegend } from './SectorHoldingsLegend.tsx';
import { SectorHoldingsSummary } from './SectorHoldingsSummary.tsx';
import { SignatureDonutLegend } from './SignatureDonutLegend.tsx';
import { SignatureDonutSummary } from './SignatureDonutSummary.tsx';
import { useSectorHoldingsDrilldown } from './useSectorHoldingsDrilldown.js';

interface SignatureDonutProps {
  sectors?: SectorRecord[];
  initialSectorFlow: SectorFlowSnapshot | null;
  initialUsdKrwRate?: number | null;
  reportCountBySector: Map<SectorCode, number>;
  selectedSector: SectorCode | null;
  onSelectSector: (sector: SectorCode | null) => void;
  selectedDrilledTicker?: string | null;
  onSelectDrilledTicker?: (ticker: string | null) => void;
  onHoverSectorTicker?: (ticker: string | null) => void;
  title: string;
  enableMap?: boolean;
  enableCompanyPages?: boolean;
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
  selectedDrilledTicker = null,
  onSelectDrilledTicker,
  onHoverSectorTicker,
  title,
  enableMap = false,
  enableCompanyPages = true,
  refreshIntervalMs = DEFAULT_REFRESH_INTERVAL_MS,
  initialPeriod = '1d',
  fromSharedHome = false,
  onShareEngage,
}: SignatureDonutProps) {
  const [marketPeriod, setMarketPeriod] = useState<SectorFlowPeriod>(initialPeriod);
  const [viewMode, setViewMode] = useState<'flow' | 'per'>('flow');
  const [hoveredTicker, setHoveredTicker] = useState<string | null>(null);
  const [selectedTicker, setSelectedTicker] = useState<string | null>(() => {
    if (!selectedSector) return null;
    if (selectedDrilledTicker) {
      const exact = SECTOR_FLOW_SPECS.find(
        (s) => s.ticker === selectedDrilledTicker && s.sectorCode === selectedSector,
      );
      if (exact) return exact.ticker;
    }
    return SECTOR_FLOW_SPECS.find((s) => s.sectorCode === selectedSector)?.ticker ?? null;
  });
  const [sectorFlow, setSectorFlow] = useState<SectorFlowSnapshot | null>(initialSectorFlow);
  const [usdKrwRate, setUsdKrwRate] = useState<number | null>(
    initialUsdKrwRate && Number.isFinite(initialUsdKrwRate) && initialUsdKrwRate > 0
      ? initialUsdKrwRate
      : null,
  );

  // Mirror sector hover to sibling market board charts
  useEffect(() => {
    onHoverSectorTicker?.(hoveredTicker);
  }, [hoveredTicker, onHoverSectorTicker]);

  useEffect(
    () => () => {
      onHoverSectorTicker?.(null);
    },
    [onHoverSectorTicker],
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

  const safeIntervalMs =
    Number.isFinite(refreshIntervalMs) && refreshIntervalMs >= 10_000
      ? refreshIntervalMs
      : DEFAULT_REFRESH_INTERVAL_MS;
  const lastFetchedMsRef = useRef<number>(
    initialSectorFlow?.fetchedAt ? Date.parse(initialSectorFlow.fetchedAt) || 0 : 0,
  );
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  // Keep local ticker highlight synced when external reset or popstate updates selectedSector / drilledTicker
  useEffect(() => {
    if (!selectedSector) {
      setSelectedTicker(null);
      return;
    }
    if (selectedDrilledTicker) {
      const exact = SECTOR_FLOW_SPECS.find(
        (s) => s.ticker === selectedDrilledTicker && s.sectorCode === selectedSector,
      );
      if (exact) {
        setSelectedTicker(exact.ticker);
        return;
      }
    }
    setSelectedTicker((prev) => {
      if (prev) {
        const match = SECTOR_FLOW_SPECS.find((s) => s.ticker === prev);
        if (match?.sectorCode === selectedSector) return prev;
      }
      return SECTOR_FLOW_SPECS.find((s) => s.sectorCode === selectedSector)?.ticker ?? null;
    });
  }, [selectedSector, selectedDrilledTicker]);

  const fetchLatestFlow = useCallback(async () => {
    if (inFlightRef.current || !mountedRef.current) return;
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch('/api/sector-flow', {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok || !mountedRef.current) return;
      const data = (await res.json()) as SectorFlowSnapshot;
      if (mountedRef.current && data && Array.isArray(data.items) && data.items.length > 0) {
        setSectorFlow(data);
        const parsed = Date.parse(data.fetchedAt);
        lastFetchedMsRef.current = Number.isFinite(parsed) ? parsed : Date.now();
      }
    } catch {
      // Preserve last valid snapshot on transient network failure
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const needsInitialFetch =
      !initialSectorFlow ||
      initialSectorFlow.items.length < SECTOR_FLOW_SPECS.length ||
      initialSectorFlow.stale ||
      Date.now() - lastFetchedMsRef.current >= safeIntervalMs;

    if (needsInitialFetch) {
      void fetchLatestFlow();
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLatestFlow();
      }
    }, safeIntervalMs);

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedMsRef.current >= safeIntervalMs
      ) {
        void fetchLatestFlow();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchLatestFlow, initialSectorFlow, safeIntervalMs]);

  const flowByTicker = useMemo(
    () => new Map<string, SectorFlowItem>((sectorFlow?.items ?? []).map((i) => [i.ticker, i])),
    [sectorFlow],
  );

  const valuationSummary = sectorFlow?.valuationSummary ?? null;
  const primaryValuationAvg =
    valuationSummary?.avgTrailingPe ?? valuationSummary?.avgForwardPe ?? null;

  // Build 9 S&P Select Sector SPDR rows sorted by dollar volume (flow) or primary PER (per)
  const rankedRows = useMemo(
    () =>
      buildRankedSectorRows({
        flowByTicker,
        marketPeriod,
        reportCountBySector,
        hasLiveItems: Boolean(sectorFlow && sectorFlow.items.length > 0),
        viewMode,
      }),
    [flowByTicker, marketPeriod, reportCountBySector, sectorFlow, viewMode],
  );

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

  const { topGainer } = useMemo(
    () => findSectorFlowExtremes(rankedRows, hasLiveFlow),
    [hasLiveFlow, rankedRows],
  );

  const bestReturnLeader = useMemo(
    () => findBestReturnSector(rankedRows, hasLiveFlow),
    [hasLiveFlow, rankedRows],
  );

  const { shareGain, shareLoss } = useMemo(
    () => resolveShareShiftRows(rankedRows, periodSummary),
    [periodSummary, rankedRows],
  );

  const { lowestPeRow, highestPeRow, maxPrimaryPe } = useMemo(
    () => findSectorPeExtremes(rankedRows, hasValuation),
    [hasValuation, rankedRows],
  );

  const activeTicker = hoveredTicker ?? selectedTicker;
  const activeRow = activeTicker
    ? rankedRows.find((r) => r.ticker === activeTicker) ?? null
    : null;
  const drilledRow = selectedTicker
    ? rankedRows.find((r) => r.ticker === selectedTicker) ?? null
    : null;

  const handleExitDrilldown = useCallback(() => {
    setHoveredTicker(null);
    setSelectedTicker(null);
    onSelectDrilledTicker?.(null);
    onSelectSector(null);
  }, [onSelectDrilledTicker, onSelectSector]);

  const drilldown = useSectorHoldingsDrilldown({
    drilledSectorTicker: selectedTicker,
    marketPeriod,
    viewMode,
    onExitDrilldown: handleExitDrilldown,
  });

  // Deterministic circular-frame bubble packing (dollar volume in flow mode, mild PER scale in PER mode)
  const bubbleLayout = useMemo(() => {
    if (isPerMode) {
      const inputs = rankedRows.map((row) => {
        const pe = row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null;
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
  const activeHolding = drilledRow ? drilldown.activeHoldingRow : null;
  const activeHoldingPe =
    activeHolding?.valuation?.trailingPe ?? activeHolding?.valuation?.forwardPe ?? null;
  const activePrimaryPe =
    activeRow?.valuation?.trailingPe ?? activeRow?.valuation?.forwardPe ?? null;

  const activeSharePct = activeHolding
    ? isPerMode
      ? activeHoldingPe !== null && drilldown.holdingMaxPrimaryPe > 0
        ? Math.max(0, Math.min(100, (activeHoldingPe / drilldown.holdingMaxPrimaryPe) * 100))
        : 0
      : Math.max(0, Math.min(100, activeHolding.marketCapSharePct))
    : isPerMode
      ? activePrimaryPe !== null && maxPrimaryPe > 0
        ? Math.max(0, Math.min(100, (activePrimaryPe / maxPrimaryPe) * 100))
        : 0
      : activeRow?.metrics
        ? Math.max(0, Math.min(100, activeRow.metrics.sharePct))
        : 0;
  const focusRingArcLen = (activeSharePct / 100) * ringCirc;
  const focusRingColor = activeHolding
    ? isPerMode
      ? valuationStrokeColor(activeHoldingPe, drilldown.primaryHoldingValuationAvg)
      : activeHolding.metrics
        ? directionStrokeColor(activeHolding.metrics.direction)
        : 'var(--brand-coral)'
    : isPerMode
      ? valuationStrokeColor(activePrimaryPe, primaryValuationAvg)
      : activeRow?.metrics
        ? directionStrokeColor(activeRow.metrics.direction)
        : 'var(--brand-coral)';
  const showFocusRing = activeHolding
    ? isPerMode
      ? Boolean(activeHoldingPe !== null && drilldown.holdingMaxPrimaryPe > 0)
      : Boolean(activeHolding.marketCapSharePct > 0)
    : isPerMode
      ? Boolean(activeRow && activePrimaryPe !== null && maxPrimaryPe > 0)
      : Boolean(activeRow && activeRow.metrics);

  const handleToggleRow = (ticker: string, sectorCode: SectorCode) => {
    onShareEngage?.('select_sector');
    setHoveredTicker(null);
    if (selectedTicker === ticker) {
      handleExitDrilldown();
      return;
    }
    setSelectedTicker(ticker);
    onSelectDrilledTicker?.(ticker);
    onSelectSector(sectorCode);
  };

  const totalVol = periodSummary
    ? formatVolumeForDisplay(periodSummary.totalDollarVolume, periodSummary.totalDollarVolumeDisplay)
    : null;
  const totalUnit = totalVol?.unit && !totalVol.unit.endsWith('원') ? `${totalVol.unit}원` : (totalVol?.unit ?? '');

  const activeVol = activeRow?.metrics
    ? formatVolumeForDisplay(activeRow.metrics.dollarVolume, activeRow.metrics.dollarVolumeDisplay)
    : null;
  const drilledVol = drilledRow?.metrics
    ? formatVolumeForDisplay(drilledRow.metrics.dollarVolume, drilledRow.metrics.dollarVolumeDisplay)
    : null;
  const activeDateRangeDisplay = drilledRow
    ? isPerMode
      ? drilldown.snapshot?.summary['1d']?.dateRangeDisplay ?? valuationSummary?.asOfDisplay
      : drilldown.snapshot?.summary[marketPeriod]?.dateRangeDisplay ??
        periodSummary?.dateRangeDisplay
    : isPerMode
      ? valuationSummary?.asOfDisplay
      : periodSummary?.dateRangeDisplay;

  return (
    <section
      aria-label={
        drilledRow
          ? `${drilledRow.label} 대표종목 히트맵 버블 맵`
          : '시장 섹터 거래대금 버블 맵'
      }
      data-testid="signature-donut"
      data-drilldown-sector={drilledRow?.ticker ?? ''}
      className="@container flex flex-1 flex-col"
    >
      {/* Row 1: Editorial Serif Title + Active US Trading Date Range (Left) | Editorial Underline Period Tabs (Right) */}
      <div
        data-testid="donut-header"
        className="mb-4 border-b border-[var(--border-strong)] pb-3.5"
      >
        <div className="flex flex-col gap-y-2 @[440px]:flex-row @[440px]:items-baseline @[440px]:justify-between @[440px]:gap-x-3">
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {drilledRow && (
                <button
                  type="button"
                  data-testid="sector-drilldown-back"
                  aria-label="전체 섹터 맵으로 돌아가기"
                  title="전체 섹터로 돌아가기"
                  onClick={handleExitDrilldown}
                  className="-ml-2 inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--surface-recessed)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] lg:-ml-1 lg:h-8 lg:w-8"
                >
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      d="M15.5 10h-11m0 0l4.5-4.5M4.5 10l4.5 4.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              )}
              <h2 className="font-editorial-serif truncate text-[19px] font-bold leading-[1.3] tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[21px]">
                {drilledRow ? `${drilledRow.label} 대표종목` : title}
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
            {activeDateRangeDisplay && (
              <span
                data-testid="donut-period-range"
                className="shrink-0 whitespace-nowrap text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]"
              >
                <span className="tabular-num">{activeDateRangeDisplay}</span>
                {isPerMode || marketPeriod === '1d' ? ' 기준' : ''}
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="시장 섹터 집계 기간 및 밸류에이션 보기"
            className="inline-flex shrink-0 items-center gap-2.5 lg:items-baseline lg:gap-3"
          >
            {MARKET_PERIOD_OPTIONS.map((opt) => {
              const active = !isPerMode && marketPeriod === opt.value;
              const optRange =
                (drilledRow
                  ? drilldown.snapshot?.summary[opt.value]?.dateRangeDisplay
                  : undefined) ?? sectorFlow?.summary[opt.value]?.dateRangeDisplay;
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
                  className={`inline-flex min-h-[36px] cursor-pointer items-center border-b-[1.5px] px-1 pb-0.5 text-xs leading-[1.35] transition-colors duration-150 lg:min-h-0 lg:px-0 ${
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
              title={
                drilledRow
                  ? `${drilledRow.label} 대표종목 TTM·FWD PER 비교`
                  : '9개 미국 섹터 ETF TTM·FWD PER 비교'
              }
              aria-label={
                drilledRow
                  ? `${drilledRow.label} 대표종목 TTM·FWD PER 비교`
                  : '9개 미국 섹터 ETF TTM·FWD PER 비교'
              }
              aria-pressed={isPerMode}
              onClick={() => {
                if (!isPerMode) onShareEngage?.('switch_per');
                setViewMode('per');
              }}
              className={`inline-flex min-h-[36px] cursor-pointer items-center border-b-[1.5px] px-1 pb-0.5 text-xs leading-[1.35] transition-colors duration-150 lg:min-h-0 lg:px-0 ${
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

      {/* Row 2: Circular Frame Bubble Lens + Compact Side Legend (>=480px) or 2-Col Chip List (<480px) */}
      <div className="grid grid-cols-1 items-center gap-5 @[480px]:grid-cols-[minmax(244px,268px)_minmax(204px,1fr)] @[480px]:gap-5 @[520px]:grid-cols-[minmax(268px,288px)_minmax(216px,1fr)] @[520px]:gap-6 @[640px]:grid-cols-[316px_minmax(268px,308px)] @[640px]:justify-between @[640px]:gap-10">
        <div className="relative mx-auto aspect-square w-full max-w-[308px] @[480px]:mx-0 @[480px]:max-w-none">
          <svg
            viewBox={`12 12 ${BUBBLE_LENS_SIZE - 24} ${BUBBLE_LENS_SIZE - 24}`}
            className="h-full w-full overflow-visible"
            role="group"
            aria-label={
              drilledRow
                ? `${drilledRow.label} 대표종목 시가총액 및 수익률 원형 버블 맵`
                : '9개 미국 섹터 ETF 거래대금 및 수익률 원형 버블 맵'
            }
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

            {/* Drilled-in sector stock bubbles OR 9 area-proportional sector bubbles */}
            {drilledRow ? (
              <SectorHoldingsBubbles
                sectorTicker={drilledRow.ticker}
                viewMode={viewMode}
                marketPeriod={marketPeriod}
                rankedRows={drilldown.rankedHoldingRows}
                bubbleLayout={drilldown.holdingBubbleLayout}
                hasLiveHoldings={drilldown.hasLiveHoldings}
                hasValuation={drilldown.hasHoldingValuation}
                primaryValuationAvg={drilldown.primaryHoldingValuationAvg}
                usdKrwRate={usdKrwRate}
                selectedHoldingTicker={drilldown.selectedHoldingTicker}
                hoveredHoldingTicker={drilldown.hoveredHoldingTicker}
                onSetHoveredHoldingTicker={drilldown.setHoveredHoldingTicker}
                onToggleHolding={drilldown.toggleHolding}
              />
            ) : (
              <SectorFlowBubbles
                viewMode={viewMode}
                rankedRows={rankedRows}
                bubbleLayout={bubbleLayout}
                hasLiveFlow={hasLiveFlow}
                hasValuation={hasValuation}
                primaryValuationAvg={primaryValuationAvg}
                usdKrwRate={usdKrwRate}
                selectedTicker={selectedTicker}
                hoveredTicker={hoveredTicker}
                formatVolume={formatVolumeForDisplay}
                onSetHoveredTicker={setHoveredTicker}
                onToggleRow={handleToggleRow}
              />
            )}
          </svg>
        </div>

        {drilledRow ? (
          <SectorHoldingsLegend
            viewMode={viewMode}
            hasLiveHoldings={drilldown.hasLiveHoldings}
            hasValuation={drilldown.hasHoldingValuation}
            rankedRows={drilldown.rankedHoldingRows}
            maxPrimaryPe={drilldown.holdingMaxPrimaryPe}
            usdKrwRate={usdKrwRate}
            selectedHoldingTicker={drilldown.selectedHoldingTicker}
            hoveredHoldingTicker={drilldown.hoveredHoldingTicker}
            onSetHoveredHoldingTicker={drilldown.setHoveredHoldingTicker}
            onToggleHolding={drilldown.toggleHolding}
          />
        ) : (
          <SignatureDonutLegend
            viewMode={viewMode}
            hasLiveFlow={hasLiveFlow}
            hasValuation={hasValuation}
            rankedRows={rankedRows}
            maxPrimaryPe={maxPrimaryPe}
            selectedTicker={selectedTicker}
            hoveredTicker={hoveredTicker}
            formatVolume={formatVolumeForDisplay}
            onSetHoveredTicker={setHoveredTicker}
            onToggleRow={handleToggleRow}
          />
        )}
      </div>

      {/* Compact 2-Column Sector/Holding Chip List (shown when container < 480px where side legend is hidden) */}
      {drilledRow ? (
        <SectorMobileChipGrid
          testId="sector-holdings-mobile-chips"
          ariaLabel={`${drilledRow.label} 대표종목 빠른 선택`}
          items={drilldown.rankedHoldingRows.map((row) => {
            const pe = formatPeNumber(row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null);
            return {
              ticker: row.ticker,
              label: row.legendLabel,
              valueText: isPerMode ? (pe ? `${pe}배` : '--') : (row.metrics?.returnDisplay ?? '--'),
              valueToneClass: isPerMode
                ? 'text-[var(--ink-primary)]'
                : row.metrics
                  ? directionTextClass(row.metrics.direction)
                  : 'text-[var(--ink-muted)]',
              isSelected: drilldown.selectedHoldingTicker === row.ticker,
              onClick: () => drilldown.toggleHolding(row.ticker),
            };
          })}
        />
      ) : (
        <SectorMobileChipGrid
          testId="sector-flow-mobile-chips"
          ariaLabel="미국 9개 섹터 빠른 선택"
          items={rankedRows.map((row) => {
            const pe = formatPeNumber(row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null);
            return {
              ticker: row.ticker,
              label: row.label,
              valueText: isPerMode ? (pe ? `${pe}배` : '--') : (row.metrics?.returnDisplay ?? '--'),
              valueToneClass: isPerMode
                ? 'text-[var(--ink-primary)]'
                : row.metrics
                  ? directionTextClass(row.metrics.direction)
                  : 'text-[var(--ink-muted)]',
              hasReportDot: row.reportCount > 0,
              isSelected: selectedTicker === row.ticker,
              onClick: () => handleToggleRow(row.ticker, row.sectorCode),
            };
          })}
        />
      )}

      <div className="lg:mt-auto">
        {drilledRow ? (
          <SectorHoldingsSummary
            sectorRow={drilledRow}
            sectorVol={drilledVol}
            viewMode={viewMode}
            marketPeriod={marketPeriod}
            holdingsStatus={drilldown.status}
            hasLiveHoldings={drilldown.hasLiveHoldings}
            hasValuation={drilldown.hasHoldingValuation}
            periodSummary={drilldown.snapshot?.summary[marketPeriod] ?? null}
            valuationSummary={drilldown.holdingValuationSummary}
            activeHoldingRow={drilldown.activeHoldingRow}
            selectedHoldingTicker={drilldown.selectedHoldingTicker}
            hoveredHoldingTicker={drilldown.hoveredHoldingTicker}
            topGainer={drilldown.holdingTopGainer}
            topLoser={drilldown.holdingTopLoser}
            lowestPeRow={drilldown.holdingLowestPeRow}
            highestPeRow={drilldown.holdingHighestPeRow}
            usdKrwRate={usdKrwRate}
            enableCompanyPages={enableCompanyPages}
            onSetHoveredHoldingTicker={drilldown.setHoveredHoldingTicker}
            onToggleHolding={drilldown.toggleHolding}
            onExitDrilldown={handleExitDrilldown}
            onRetryLoad={drilldown.retryLoad}
          />
        ) : (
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
            bestReturnLeader={bestReturnLeader}
            shareGain={shareGain}
            shareLoss={shareLoss}
            lowestPeRow={lowestPeRow}
            highestPeRow={highestPeRow}
            volumeActivityLabel={volumeActivityLabel}
            baselineSubPrefix={baselineSubPrefix}
            fromSharedHome={fromSharedHome}
            onSetHoveredTicker={setHoveredTicker}
            onClearSelection={handleExitDrilldown}
            onToggleRow={handleToggleRow}
          />
        )}
      </div>
    </section>
  );
}
