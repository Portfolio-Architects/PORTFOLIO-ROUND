import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SectorCode, SectorRecord } from '@second-order/shared';
import {
  SECTOR_FLOW_SPECS,
  type SectorFlowDirection,
  type SectorFlowItem,
  type SectorFlowPeriod,
  type SectorFlowSnapshot,
} from '../lib/sector-flow.js';

interface SignatureDonutProps {
  sectors: SectorRecord[];
  initialSectorFlow: SectorFlowSnapshot | null;
  reportCountBySector: Map<SectorCode, number>;
  selectedSector: SectorCode | null;
  onSelectSector: (sector: SectorCode | null) => void;
  title: string;
  subtitle: string;
  watermark: string;
  updatedLabel: string;
  enableMap?: boolean;
  refreshIntervalMs?: number;
}

const MARKET_PERIOD_OPTIONS: Array<{ value: SectorFlowPeriod; label: string }> = [
  { value: '1d', label: '1일' },
  { value: '1w', label: '1주' },
  { value: '1m', label: '1개월' },
];

const DEFAULT_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

function directionTextClass(direction: SectorFlowDirection): string {
  if (direction === 'up') return 'text-[var(--semantic-pressure)]';
  if (direction === 'down') return 'text-[var(--sector-cobalt)]';
  return 'text-[var(--ink-muted)]';
}

function formatKstShort(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const kst = new Date(ms + 9 * 60 * 60 * 1000);
  const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const min = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${mm}.${dd} ${hh}:${min}`;
}

export function SignatureDonut({
  sectors,
  initialSectorFlow,
  reportCountBySector,
  selectedSector,
  onSelectSector,
  title,
  subtitle,
  watermark,
  updatedLabel,
  enableMap = false,
  refreshIntervalMs = DEFAULT_REFRESH_INTERVAL_MS,
}: SignatureDonutProps) {
  const [marketPeriod, setMarketPeriod] = useState<SectorFlowPeriod>('1d');
  const [hoveredSector, setHoveredSector] = useState<SectorCode | null>(null);
  const [sectorFlow, setSectorFlow] = useState<SectorFlowSnapshot | null>(initialSectorFlow);

  const lastFetchedMsRef = useRef<number>(
    initialSectorFlow?.fetchedAt ? Date.parse(initialSectorFlow.fetchedAt) || 0 : 0,
  );
  const inFlightRef = useRef(false);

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

  const sectorsByCode = useMemo(
    () => new Map<SectorCode, SectorRecord>(sectors.map((s) => [s.code, s])),
    [sectors],
  );

  const flowByCode = useMemo(
    () => new Map<SectorCode, SectorFlowItem>((sectorFlow?.items ?? []).map((i) => [i.sectorCode, i])),
    [sectorFlow],
  );

  // Build the 8 market-tracked sector rows sorted by RVOL descending (tie-break by returnPct desc)
  const rankedRows = useMemo(() => {
    const rows = SECTOR_FLOW_SPECS.map((spec, idx) => {
      const sector = sectorsByCode.get(spec.sectorCode);
      const flowItem = flowByCode.get(spec.sectorCode) ?? null;
      const metrics = flowItem?.periods[marketPeriod] ?? null;
      return {
        sectorCode: spec.sectorCode,
        ticker: spec.ticker,
        displayLabel: sector?.displayLabel ?? spec.sectorCode,
        colorHex: sector?.colorHex ?? '#8A94A6',
        sortOrder: sector?.sortOrder ?? idx,
        reportCount: reportCountBySector.get(spec.sectorCode) ?? 0,
        flowItem,
        metrics,
      };
    });

    if (sectorFlow && sectorFlow.items.length > 0) {
      rows.sort((a, b) => {
        const rvolDiff = (b.metrics?.rvol ?? 0) - (a.metrics?.rvol ?? 0);
        if (Math.abs(rvolDiff) > 0.001) return rvolDiff;
        const retDiff = (b.metrics?.returnPct ?? 0) - (a.metrics?.returnPct ?? 0);
        if (Math.abs(retDiff) > 0.001) return retDiff;
        return a.sortOrder - b.sortOrder;
      });
    }

    return rows;
  }, [sectorsByCode, flowByCode, marketPeriod, reportCountBySector, sectorFlow]);

  const hasLiveFlow = Boolean(sectorFlow && sectorFlow.items.length > 0);
  const periodSummary = sectorFlow?.summary[marketPeriod] ?? null;

  const activeSectorCode = hoveredSector ?? selectedSector;
  const activeRow = activeSectorCode
    ? rankedRows.find((r) => r.sectorCode === activeSectorCode) ?? null
    : null;

  // SVG stroke-dasharray donut geometry (~20px ring thickness, 2px slice gap)
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const totalWeight = rankedRows.reduce(
    (acc, row) => acc + (hasLiveFlow ? (row.metrics?.rvol ?? 0) : 1),
    0,
  );
  const gapPx = rankedRows.length > 1 ? 2 : 0;

  let cumulativeFraction = 0;
  const segments = rankedRows.map((row) => {
    const weight = hasLiveFlow ? (row.metrics?.rvol ?? 0) : 1;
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

  const handleToggleSector = (code: SectorCode) => {
    onSelectSector(selectedSector === code ? null : code);
  };

  const liveTimestamp = sectorFlow?.fetchedAt ? formatKstShort(sectorFlow.fetchedAt) : '';

  return (
    <section aria-label="시장 섹터 자금 흐름 도넛 차트" data-testid="signature-donut">
      {/* Row 1: Section Title + Action/Reset (Left) | Market Period Tabs (Right) */}
      <div className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[16px] font-bold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[17px]">
              {title}
            </h2>
            {selectedSector ? (
              <button
                type="button"
                onClick={() => onSelectSector(null)}
                className="rounded border border-[var(--border-strong)] bg-[var(--surface-content)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
              >
                전체 보기
              </button>
            ) : enableMap ? (
              <a
                href="/map"
                className="rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              >
                연결 지도
              </a>
            ) : null}
          </div>

          <div
            role="group"
            aria-label="시장 섹터 집계 기간"
            className="inline-flex items-center gap-3.5 border-b border-[var(--border-hairline)]"
          >
            {MARKET_PERIOD_OPTIONS.map((opt) => {
              const active = marketPeriod === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-period-btn={opt.value}
                  aria-pressed={active}
                  onClick={() => setMarketPeriod(opt.value)}
                  className={`relative pb-1 text-xs leading-[1.4] transition-colors duration-150 ${
                    active
                      ? 'font-semibold text-[var(--ink-primary)] after:absolute after:right-0 after:-bottom-px after:left-0 after:h-[2px] after:bg-[var(--ink-primary)]'
                      : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="mt-1 text-xs leading-[1.5] text-[var(--ink-secondary)]">{subtitle}</p>
      </div>

      {/* Row 2: Horizontal Side-by-Side Split on Tablet/Desktop (Mobile stacks cleanly) */}
      <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-[216px_1fr] 2xl:grid-cols-[240px_1fr]">
        {/* Left Sub-Column: Signature 8-Sector RVOL SVG Donut Ring */}
        <div className="relative mx-auto flex h-[188px] w-[188px] shrink-0 items-center justify-center md:h-[216px] md:w-[216px] 2xl:h-[240px] 2xl:w-[240px]">
          <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90 overflow-visible">
            <circle
              cx="100"
              cy="100"
              r={radius}
              fill="none"
              strokeWidth="20"
              className="stroke-[var(--surface-recessed)]"
            />
            {segments.map(({ row, dashLength, offset }) => {
              const isSelected = selectedSector === row.sectorCode;
              const isHovered = hoveredSector === row.sectorCode;
              const isDimmed = selectedSector !== null && !isSelected;
              return (
                <circle
                  key={row.sectorCode}
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke={row.colorHex}
                  strokeWidth={isSelected || isHovered ? 22.5 : 20}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={offset}
                  opacity={!hasLiveFlow ? 0.35 : isDimmed ? 0.25 : 1}
                  data-donut-slice={row.sectorCode}
                  data-rvol={row.metrics?.rvol ?? 0}
                  data-return-pct={row.metrics?.returnPct ?? 0}
                  role="button"
                  tabIndex={0}
                  aria-label={`${row.displayLabel} ${row.ticker} 거래강도 ${row.metrics?.rvolDisplay ?? '-'}, 수익률 ${row.metrics?.returnDisplay ?? '-'} 필터링`}
                  onClick={() => handleToggleSector(row.sectorCode)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleSector(row.sectorCode);
                    }
                  }}
                  onMouseEnter={() => setHoveredSector(row.sectorCode)}
                  onMouseLeave={() => setHoveredSector(null)}
                  className="cursor-pointer transition-all duration-150 focus:outline-none"
                />
              );
            })}
          </svg>

          {/* Center Readout: 8-Sector Average Return (Default) or Selected/Hovered Sector Return & RVOL */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            {activeRow && activeRow.metrics ? (
              <>
                <span className="max-w-[132px] truncate text-[11px] font-semibold leading-[1.3] text-[var(--ink-secondary)]">
                  {activeRow.displayLabel}{' '}
                  <span className="font-mono-num text-[10px] font-medium text-[var(--ink-muted)]">
                    {activeRow.ticker}
                  </span>
                </span>
                <span
                  data-testid="donut-center-value"
                  className={`font-mono-num mt-0.5 text-[24px] font-extrabold leading-none tracking-tight sm:text-[26px] ${directionTextClass(activeRow.metrics.direction)}`}
                >
                  {activeRow.metrics.returnDisplay}
                </span>
                <span className="mt-1.5 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                  거래강도{' '}
                  <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {activeRow.metrics.rvolDisplay}
                  </span>
                </span>
              </>
            ) : periodSummary ? (
              <>
                <span className="text-[11px] font-semibold leading-[1.3] text-[var(--ink-secondary)]">
                  8개 섹터 평균
                </span>
                <span
                  data-testid="donut-center-value"
                  className={`font-mono-num mt-0.5 text-[24px] font-extrabold leading-none tracking-tight sm:text-[26px] ${directionTextClass(periodSummary.direction)}`}
                >
                  {periodSummary.avgReturnDisplay}
                </span>
                <span className="mt-1.5 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                  <span className="font-mono-num font-semibold text-[var(--semantic-pressure)]">
                    {periodSummary.upCount}
                  </span>
                  상승 ·{' '}
                  <span className="font-mono-num font-semibold text-[var(--sector-cobalt)]">
                    {periodSummary.downCount}
                  </span>
                  하락
                  {periodSummary.flatCount > 0 && (
                    <>
                      {' '}
                      · <span className="font-mono-num">{periodSummary.flatCount}</span>보합
                    </>
                  )}
                </span>
              </>
            ) : (
              <>
                <span className="text-[11px] font-semibold leading-[1.3] text-[var(--ink-secondary)]">
                  8개 섹터 흐름
                </span>
                <span
                  data-testid="donut-center-value"
                  className="font-mono-num mt-0.5 text-[22px] font-extrabold leading-none text-[var(--ink-muted)]"
                >
                  --
                </span>
                <span className="mt-1.5 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                  시세 불러오는 중
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right Sub-Column: 8-Sector RVOL Ranking List (sorted by RVOL desc) */}
        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between px-2 text-[10.5px] font-semibold text-[var(--ink-muted)]">
            <span>섹터 · 대표 ETF</span>
            <span className="flex items-center gap-2.5">
              <span>거래강도</span>
              <span className="w-14 text-right">수익률</span>
            </span>
          </div>
          <ul data-testid="sector-flow-legend" className="flex flex-col gap-0.5">
            {rankedRows.map((row) => {
              const isSelected = selectedSector === row.sectorCode;
              const isElevatedRvol = (row.metrics?.rvol ?? 0) >= 1.2;
              return (
                <li key={row.sectorCode}>
                  <button
                    type="button"
                    data-legend-sector={row.sectorCode}
                    data-legend-count={row.reportCount}
                    data-legend-rvol={row.metrics?.rvol ?? 0}
                    aria-pressed={isSelected}
                    onClick={() => handleToggleSector(row.sectorCode)}
                    onMouseEnter={() => setHoveredSector(row.sectorCode)}
                    onMouseLeave={() => setHoveredSector(null)}
                    className={`flex w-full items-center justify-between gap-2 rounded border px-2 py-1 text-left text-xs leading-[1.35] transition-colors duration-150 ${
                      isSelected
                        ? 'border-[var(--border-strong)] bg-[var(--surface-content)]'
                        : 'border-transparent hover:bg-[var(--surface-recessed)]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: row.colorHex }}
                      />
                      <span
                        className={`truncate ${
                          isSelected
                            ? 'font-bold text-[var(--ink-primary)]'
                            : 'font-medium text-[var(--ink-primary)]'
                        }`}
                      >
                        {row.displayLabel}
                      </span>
                      <span className="font-mono-num shrink-0 text-[10px] font-medium text-[var(--ink-muted)]">
                        {row.ticker}
                      </span>
                      {row.reportCount > 0 && (
                        <span className="shrink-0 rounded bg-[var(--surface-recessed)] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[var(--ink-secondary)]">
                          글 <span className="font-mono-num">{row.reportCount}</span>
                        </span>
                      )}
                    </span>

                    <span className="flex shrink-0 items-baseline gap-2.5">
                      <span
                        className={`font-mono-num text-[11px] ${
                          isElevatedRvol
                            ? 'font-semibold text-[var(--ink-primary)]'
                            : 'font-medium text-[var(--ink-muted)]'
                        }`}
                      >
                        {row.metrics ? row.metrics.rvolDisplay : '--'}
                      </span>
                      <span
                        data-sector-direction={row.metrics?.direction ?? 'flat'}
                        className={`font-mono-num w-14 text-right text-xs font-semibold ${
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

      {/* Row 3: Brand Watermark & Live Quote Timestamp */}
      <div className="mt-5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3 text-[11px] font-semibold leading-[1.3] text-[var(--ink-muted)]">
        <span>{watermark}</span>
        <span className="font-medium">
          {liveTimestamp ? (
            <>
              미국 ETF <span className="font-mono-num">{liveTimestamp}</span>
            </>
          ) : updatedLabel.startsWith('갱신 ') ? (
            <>
              갱신 <span className="font-mono-num">{updatedLabel.slice(3)}</span>
            </>
          ) : (
            updatedLabel
          )}
        </span>
      </div>
    </section>
  );
}
