import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SectorCode, SectorRecord } from '@second-order/shared';
import {
  formatKrwVolumeParts,
  SECTOR_FLOW_SPECS,
  type FormattedVolumeParts,
  type SectorFlowDirection,
  type SectorFlowItem,
  type SectorFlowPeriod,
  type SectorFlowSnapshot,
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

  const activeTicker = hoveredTicker ?? selectedTicker;
  const activeRow = activeTicker
    ? rankedRows.find((r) => r.ticker === activeTicker) ?? null
    : null;

  // SVG stroke-dasharray donut geometry (~18px stroke in 200x200 viewBox, 2px slice gap)
  const radius = 85;
  const circumference = 2 * Math.PI * radius;
  const totalWeight = rankedRows.reduce(
    (acc, row) => acc + (hasLiveFlow ? (row.metrics?.dollarVolume ?? 0) : 1),
    0,
  );
  const gapPx = rankedRows.length > 1 ? 2 : 0;

  let cumulativeFraction = 0;
  const segments = rankedRows.map((row) => {
    const weight = hasLiveFlow ? (row.metrics?.dollarVolume ?? 0) : 1;
    const fraction = totalWeight > 0 ? weight / totalWeight : 0;
    const rawLength = fraction * circumference;
    const dashLength = Math.max(2, rawLength - gapPx);
    const offset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    return {
      row,
      fraction,
      dashLength,
      offset,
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
                미국장{' '}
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
                ? `${opt.tooltip} (미국장 ${optRange})`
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

      {/* Row 2: 6:4 Donut-to-Legend Split when card has horizontal room (Mobile stacks cleanly) */}
      <div className="grid grid-cols-1 items-center gap-5 @[456px]:grid-cols-[minmax(0,6fr)_minmax(252px,4fr)] @[456px]:gap-4 @[640px]:gap-5">
        {/* Left Sub-Column (60%): Signature 9-Sector SPDR Dollar Volume SVG Donut Ring + Aligned Holdings Readout */}
        <div className="flex min-w-0 flex-col items-center justify-center gap-3">
          <div className="relative flex aspect-square w-full max-w-[208px] items-center justify-center @[456px]:max-w-[272px] @[640px]:max-w-[300px]">
            <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90 overflow-visible">
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                strokeWidth="18"
                className="stroke-[var(--surface-recessed)]"
              />
              {segments.map(({ row, dashLength, offset }) => {
                const isSelected = selectedTicker === row.ticker;
                const isHovered = hoveredTicker === row.ticker;
                const isDimmed = selectedTicker !== null && !isSelected;
                return (
                  <circle
                    key={row.ticker}
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="none"
                    stroke={row.colorHex}
                    strokeWidth={isSelected || isHovered ? 20.5 : 18}
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={offset}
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
            </svg>

            {/* Center Readout: Total 9-Sector Dollar Volume + Avg Return (or Selected/Hovered Sector) */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              {activeRow && activeRow.metrics ? (() => {
                const vol = formatVolumeForDisplay(
                  activeRow.metrics.dollarVolume,
                  activeRow.metrics.dollarVolumeDisplay,
                );
                return (
                  <>
                    <span className="max-w-[132px] truncate text-[11px] font-semibold leading-[1.3] text-[var(--ink-secondary)] @[540px]:max-w-[168px] @[540px]:text-xs">
                      {activeRow.label}{' '}
                      <span className="font-mono-num text-[10px] font-medium text-[var(--ink-muted)] @[540px]:text-[11px]">
                        {activeRow.ticker}
                      </span>
                    </span>
                    <span
                      data-testid="donut-center-value"
                      className="mt-1 inline-flex items-baseline justify-center text-[23px] font-extrabold leading-none tracking-tight text-[var(--ink-primary)] @[540px]:text-[28px] @[640px]:text-[30px]"
                    >
                      <span className="font-mono-num">{vol.num}</span>
                      {vol.unit && (
                        <span className="ml-[1px] text-[0.66em] font-bold tracking-normal">
                          {vol.unit}
                        </span>
                      )}
                    </span>
                    <span className="mt-1.5 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)] @[540px]:text-xs">
                      <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {Math.round(activeRow.metrics.sharePct)}%
                      </span>{' '}
                      ·{' '}
                      <span
                        className={`font-mono-num font-semibold ${directionTextClass(activeRow.metrics.direction)}`}
                      >
                        {activeRow.metrics.returnDisplay}
                      </span>
                    </span>
                  </>
                );
              })() : periodSummary ? (() => {
                const totalVol = formatVolumeForDisplay(
                  periodSummary.totalDollarVolume,
                  periodSummary.totalDollarVolumeDisplay,
                );
                return (
                  <>
                    <span className="text-[11px] font-semibold leading-[1.3] text-[var(--ink-secondary)] @[540px]:text-xs">
                      거래대금
                    </span>
                    <span
                      data-testid="donut-center-value"
                      className="mt-1.5 inline-flex items-baseline justify-center text-[24px] font-extrabold leading-none tracking-tight text-[var(--ink-primary)] @[540px]:text-[29px] @[640px]:text-[32px]"
                    >
                      <span className="font-mono-num">{totalVol.num}</span>
                      {totalVol.unit && (
                        <span className="ml-[1px] text-[0.66em] font-bold tracking-normal">
                          {totalVol.unit}
                        </span>
                      )}
                    </span>
                  </>
                );
              })() : (
                <>
                  <span className="text-[11px] font-semibold leading-[1.3] text-[var(--ink-secondary)] @[540px]:text-xs">
                    거래대금
                  </span>
                  <span
                    data-testid="donut-center-value"
                    className="font-mono-num mt-1 text-[22px] font-extrabold leading-none text-[var(--ink-muted)] @[540px]:text-[26px]"
                  >
                    --
                  </span>
                  <span className="mt-1.5 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)] @[540px]:text-xs">
                    시세 불러오는 중
                  </span>
                </>
              )}
            </div>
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
              <span className="w-[50px] text-right">거래대금</span>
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
                      <span className="inline-flex w-[50px] items-baseline justify-end text-right text-[11px] font-semibold text-[var(--ink-primary)]">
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
    </section>
  );
}
