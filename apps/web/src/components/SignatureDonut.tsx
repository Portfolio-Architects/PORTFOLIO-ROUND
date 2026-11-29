import { useState } from 'react';
import type { DonutSliceCount, SectorCode, SectorRecord } from '@second-order/shared';
import type { FeedPeriod } from '../lib/queries/feed.js';

export interface SummaryMetricTile {
  id: string;
  label: string;
  count: number;
  pct: number;
  colorHex: string;
  active: boolean;
  onClick: () => void;
}

interface SignatureDonutProps {
  sectors: SectorRecord[];
  sliceMap: Map<SectorCode, DonutSliceCount>;
  totalCount: number;
  selectedSector: SectorCode | null;
  onSelectSector: (sector: SectorCode | null) => void;
  period: FeedPeriod;
  onChangePeriod: (period: FeedPeriod) => void;
  title: string;
  subtitle: string;
  watermark: string;
  updatedLabel: string;
  summaryMetrics: SummaryMetricTile[];
  enableMap?: boolean;
  centerTotalLabel?: string;
}

// Pivot Section 4 #8: Default period is 'all' ('전체'), with '30d' ('최근 30일') and '7d' ('최근 7일') toggles.
const PERIOD_OPTIONS: Array<{ value: FeedPeriod; label: string }> = [
  { value: 'all', label: '전체' },
  { value: '30d', label: '최근 30일' },
  { value: '7d', label: '최근 7일' },
];

function MiniRing({ pct, colorHex }: { pct: number; colorHex: string }) {
  const r = 13;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const dash = (clamped / 100) * c;
  return (
    <svg viewBox="0 0 36 36" className="h-9 w-9 shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx="18"
        cy="18"
        r={r}
        fill="none"
        strokeWidth="3.5"
        className="stroke-[var(--surface-recessed)]"
      />
      {clamped > 0 && (
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={colorHex}
          strokeWidth="3.5"
          strokeDasharray={`${dash} ${c}`}
        />
      )}
    </svg>
  );
}

export function SignatureDonut({
  sectors,
  sliceMap,
  totalCount,
  selectedSector,
  onSelectSector,
  period,
  onChangePeriod,
  title,
  subtitle,
  watermark,
  updatedLabel,
  summaryMetrics,
  enableMap = false,
  centerTotalLabel = '발행 리포트 합계',
}: SignatureDonutProps) {
  const [hoveredSector, setHoveredSector] = useState<SectorCode | null>(null);

  const activeSectorCode = hoveredSector ?? selectedSector;
  const activeSectorObj = activeSectorCode
    ? sectors.find((s) => s.code === activeSectorCode) ?? null
    : null;
  const activeCount = activeSectorCode
    ? (sliceMap.get(activeSectorCode)?.count ?? 0)
    : totalCount;

  // SVG stroke-dasharray donut geometry (~22px rendered ring thickness, 2px slice gap)
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const nonZeroSectors = sectors.filter((s) => (sliceMap.get(s.code)?.count ?? 0) > 0);
  const gapPx = nonZeroSectors.length > 1 ? 2 : 0;

  let cumulativeFraction = 0;
  const segments = nonZeroSectors.map((sector) => {
    const count = sliceMap.get(sector.code)?.count ?? 0;
    const fraction = totalCount > 0 ? count / totalCount : 0;
    const rawLength = fraction * circumference;
    const dashLength = Math.max(2, rawLength - gapPx);
    const offset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    return {
      sector,
      count,
      fraction,
      dashLength,
      offset,
    };
  });

  // Preserves user-confirmed Option B legend: active >0 sectors as 1-line rows + 0-count sectors under '신호 없음'
  const activeSectors = sectors.filter((s) => (sliceMap.get(s.code)?.count ?? 0) > 0);
  const zeroSectors = sectors.filter((s) => (sliceMap.get(s.code)?.count ?? 0) === 0);

  const handleToggleSector = (code: SectorCode) => {
    onSelectSector(selectedSector === code ? null : code);
  };

  return (
    <section aria-label="발행 섹터 분포 도넛 차트" data-testid="signature-donut">
      {/* Row 1: Section Title + Action Link/Reset (Left) | Period Tabs (Right) */}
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
            aria-label="도넛 집계 기간"
            className="inline-flex items-center gap-3.5 border-b border-[var(--border-hairline)]"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-period-btn={opt.value}
                  aria-pressed={active}
                  onClick={() => onChangePeriod(opt.value)}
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
        <p className="mt-1 text-xs leading-[1.5] text-[var(--ink-secondary)]">
          {subtitle}
        </p>
      </div>

      {/* Row 2: Horizontal Side-by-Side Split on Tablet/Desktop (Mobile stacks vertically) */}
      <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[216px_1fr] 2xl:grid-cols-[240px_1fr]">
        {/* Left Sub-Column: Signature 9-Sector SVG Donut Ring (Brand Anchor) */}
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
            {segments.map(({ sector, count, dashLength, offset }) => {
              const isSelected = selectedSector === sector.code;
              const isHovered = hoveredSector === sector.code;
              const isDimmed = selectedSector !== null && !isSelected;
              return (
                <circle
                  key={sector.code}
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke={sector.colorHex}
                  strokeWidth={isSelected || isHovered ? 22.5 : 20}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={offset}
                  opacity={isDimmed ? 0.25 : 1}
                  data-donut-slice={sector.code}
                  data-slice-count={count}
                  role="button"
                  tabIndex={0}
                  aria-label={`${sector.displayLabel} ${count}건 필터링`}
                  onClick={() => handleToggleSector(sector.code)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleSector(sector.code);
                    }
                  }}
                  onMouseEnter={() => setHoveredSector(sector.code)}
                  onMouseLeave={() => setHoveredSector(null)}
                  className="cursor-pointer transition-all duration-150 focus:outline-none"
                />
              );
            })}
          </svg>

          {/* Center Readout (Only centered element in the workspace) */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <span className="text-[11px] font-semibold leading-[1.3] text-[var(--ink-secondary)]">
              {activeSectorObj ? activeSectorObj.displayLabel : '전체 섹터'}
            </span>
            <span
              data-testid="donut-center-count"
              className="font-mono-num mt-0.5 text-[30px] font-extrabold leading-none tracking-tight text-[var(--ink-primary)]"
            >
              {activeCount}
            </span>
            <span className="mt-1 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
              {activeSectorObj && totalCount > 0 ? (
                <>
                  <span className="font-mono-num">{Math.round((activeCount / totalCount) * 100)}%</span> 비중
                </>
              ) : (
                centerTotalLabel
              )}
            </span>
          </div>
        </div>

        {/* Right Sub-Column: Active Sectors (1-Line Rows, No Bottom Bars) + Quiet Zero-Count Chips */}
        <div className="min-w-0">
          {activeSectors.length > 0 && (
            <ul className="flex flex-col gap-0.5">
              {activeSectors.map((sector) => {
                const count = sliceMap.get(sector.code)?.count ?? 0;
                const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                const isSelected = selectedSector === sector.code;
                return (
                  <li key={sector.code}>
                    <button
                      type="button"
                      data-legend-sector={sector.code}
                      data-legend-count={count}
                      aria-pressed={isSelected}
                      onClick={() => handleToggleSector(sector.code)}
                      onMouseEnter={() => setHoveredSector(sector.code)}
                      onMouseLeave={() => setHoveredSector(null)}
                      className={`flex w-full items-center justify-between gap-2 rounded border px-2 py-1 text-left text-xs leading-[1.35] transition-colors duration-150 ${
                        isSelected
                          ? 'border-[var(--border-strong)] bg-[var(--surface-content)]'
                          : 'border-transparent hover:bg-[var(--surface-recessed)]'
                      }`}
                    >
                      <span
                        className={`flex items-center gap-2 truncate ${
                          isSelected
                            ? 'font-bold text-[var(--ink-primary)]'
                            : 'font-medium text-[var(--ink-primary)]'
                        }`}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-[2px]"
                          style={{ backgroundColor: sector.colorHex }}
                        />
                        <span className="truncate">{sector.displayLabel}</span>
                      </span>
                      <span className="flex shrink-0 items-baseline gap-2.5">
                        <span className="text-[11px] text-[var(--ink-muted)]">
                          <span className="font-mono-num">{count}</span>건
                        </span>
                        <span className="font-mono-num w-8 text-right text-xs font-semibold text-[var(--ink-primary)]">
                          {pct}%
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {zeroSectors.length > 0 && (
            <div
              data-testid="legend-zero-sectors"
              className={
                activeSectors.length > 0
                  ? 'mt-2.5 border-t border-[var(--border-hairline)] px-2 pt-2'
                  : 'px-2'
              }
            >
              <div className="mb-1 text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                신호 없음
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {zeroSectors.map((sector) => {
                  const isSelected = selectedSector === sector.code;
                  return (
                    <button
                      key={sector.code}
                      type="button"
                      data-legend-sector={sector.code}
                      data-legend-count={0}
                      aria-pressed={isSelected}
                      onClick={() => handleToggleSector(sector.code)}
                      onMouseEnter={() => setHoveredSector(sector.code)}
                      onMouseLeave={() => setHoveredSector(null)}
                      className={`inline-flex items-center gap-1.5 rounded border px-1 py-0.5 text-xs leading-[1.35] transition-colors duration-150 ${
                        isSelected
                          ? 'border-[var(--border-strong)] bg-[var(--surface-content)] font-semibold text-[var(--ink-primary)]'
                          : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: sector.colorHex,
                          opacity: isSelected ? 1 : 0.45,
                        }}
                      />
                      <span>{sector.displayLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: 2x2 Flat Mini-Ring KPI Grid */}
      <div
        data-testid="donut-summary-grid"
        className="mt-6 grid grid-cols-2 gap-x-5 gap-y-3 border-t border-[var(--border-hairline)] pt-5"
      >
        {summaryMetrics.map((metric) => (
          <button
            key={metric.id}
            type="button"
            onClick={metric.onClick}
            aria-pressed={metric.active}
            className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 text-left transition-colors duration-150 ${
              metric.active
                ? 'border-[var(--border-strong)] bg-[var(--surface-content)]'
                : 'border-transparent hover:bg-[var(--surface-recessed)]'
            }`}
          >
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold leading-[1.3] text-[var(--ink-secondary)]">
                {metric.label}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[15px] font-bold text-[var(--ink-primary)]">
                  <span className="font-mono-num">{metric.count}</span>건
                </span>
                <span className="font-mono-num text-[11px] font-medium text-[var(--ink-muted)]">
                  {metric.pct}%
                </span>
              </div>
            </div>
            <MiniRing pct={metric.pct} colorHex={metric.colorHex} />
          </button>
        ))}
      </div>

      {/* Row 4: Brand Watermark & Timestamp */}
      <div className="mt-5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3 text-[11px] font-semibold leading-[1.3] text-[var(--ink-muted)]">
        <span>{watermark}</span>
        <span className="font-medium">
          {updatedLabel.startsWith('갱신 ') ? (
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
