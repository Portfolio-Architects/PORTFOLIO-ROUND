import type { SectorCode } from '@second-order/shared/client';
import { directionTextClass } from '../lib/sector-bubble-layout.js';
import type {
  FormattedVolumeParts,
  SectorFlowItem,
  SectorFlowPeriod,
  SectorFlowPeriodMetrics,
  SectorFlowPeriodSummary,
} from '../lib/sector-flow.js';
import { SectorFlowShareBar } from './share/SectorFlowShareBar.js';

export interface RankedSectorBubbleRow {
  ticker: string;
  label: string;
  colorHex: string;
  sectorCode: SectorCode;
  topHoldings: string;
  sortOrder: number;
  reportCount: number;
  flowItem: SectorFlowItem | null;
  metrics: SectorFlowPeriodMetrics | null;
}

export interface SignatureDonutSummaryProps {
  marketPeriod: SectorFlowPeriod;
  hasLiveFlow: boolean;
  periodSummary: SectorFlowPeriodSummary | null;
  rankedRows: readonly RankedSectorBubbleRow[];
  activeRow: RankedSectorBubbleRow | null;
  activeVol: FormattedVolumeParts | null;
  totalVol: FormattedVolumeParts | null;
  totalUnit: string;
  selectedSector: SectorCode | null;
  selectedTicker: string | null;
  hoveredTicker: string | null;
  topGainer: RankedSectorBubbleRow | null;
  topLoser: RankedSectorBubbleRow | null;
  volumeActivityLabel: string | null;
  baselineSubPrefix: string;
  fromSharedHome: boolean;
  onSetHoveredTicker: (ticker: string | null) => void;
  onClearSelection: () => void;
  onToggleRow: (ticker: string, sectorCode: SectorCode) => void;
}

export function SignatureDonutSummary({
  marketPeriod,
  hasLiveFlow,
  periodSummary,
  rankedRows,
  activeRow,
  activeVol,
  totalVol,
  totalUnit,
  selectedSector,
  selectedTicker,
  hoveredTicker,
  topGainer,
  topLoser,
  volumeActivityLabel,
  baselineSubPrefix,
  fromSharedHome,
  onSetHoveredTicker,
  onClearSelection,
  onToggleRow,
}: SignatureDonutSummaryProps) {
  const renderMoverStatCell = (
    kind: 'gain' | 'loss',
    heading: string,
    row: RankedSectorBubbleRow | null,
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
          onClick={() => onToggleRow(row.ticker, row.sectorCode)}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') onSetHoveredTicker(row.ticker);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') onSetHoveredTicker(null);
          }}
          onFocus={() => onSetHoveredTicker(row.ticker)}
          onBlur={() => onSetHoveredTicker(null)}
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

  return (
    <>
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
                  onClick={onClearSelection}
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
    </>
  );
}
