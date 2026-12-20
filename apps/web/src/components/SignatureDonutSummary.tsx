import type { ReactNode } from 'react';
import type { SectorCode } from '@second-order/shared/client';
import { directionTextClass } from '../lib/sector-bubble-layout.js';
import type {
  FormattedVolumeParts,
  SectorFlowItem,
  SectorFlowPeriod,
  SectorFlowPeriodMetrics,
  SectorFlowPeriodSummary,
} from '../lib/sector-flow.js';
import {
  formatPeNumber,
  type SectorValuationData,
  type SectorValuationSummary,
} from '../lib/sector-valuation.js';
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
  valuation: SectorValuationData | null;
}

export interface SignatureDonutSummaryProps {
  viewMode: 'flow' | 'per';
  marketPeriod: SectorFlowPeriod;
  hasLiveFlow: boolean;
  hasValuation: boolean;
  periodSummary: SectorFlowPeriodSummary | null;
  valuationSummary: SectorValuationSummary | null;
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
  lowestPeRow: RankedSectorBubbleRow | null;
  highestPeRow: RankedSectorBubbleRow | null;
  volumeActivityLabel: string | null;
  baselineSubPrefix: string;
  fromSharedHome: boolean;
  onSetHoveredTicker: (ticker: string | null) => void;
  onClearSelection: () => void;
  onToggleRow: (ticker: string, sectorCode: SectorCode) => void;
}

function formatCompactPePair(valuation: SectorValuationData | null): string {
  if (!valuation) return '--';
  const fwd = formatPeNumber(valuation.forwardPe);
  const trl = formatPeNumber(valuation.trailingPe);
  if (fwd && trl) return `선행 ${fwd} · 후행 ${trl}`;
  if (fwd) return `선행 ${fwd}배`;
  if (trl) return `후행 ${trl}배`;
  return '--';
}

export function SignatureDonutSummary({
  viewMode,
  marketPeriod,
  hasLiveFlow,
  hasValuation,
  periodSummary,
  valuationSummary,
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
  lowestPeRow,
  highestPeRow,
  volumeActivityLabel,
  baselineSubPrefix,
  fromSharedHome,
  onSetHoveredTicker,
  onClearSelection,
  onToggleRow,
}: SignatureDonutSummaryProps) {
  const isPerMode = viewMode === 'per';
  const periodShortLabel =
    marketPeriod === '1d' ? '1일' : marketPeriod === '1w' ? '5일' : '20일';

  const hasActiveValuation = Boolean(
    activeRow?.valuation &&
      (activeRow.valuation.forwardPeDisplay || activeRow.valuation.trailingPeDisplay),
  );
  const hasAvgValuation = Boolean(
    valuationSummary &&
      (valuationSummary.avgForwardPeDisplay || valuationSummary.avgTrailingPeDisplay),
  );

  const renderStatCell = (
    kind: 'gain' | 'loss' | 'low-pe' | 'high-pe',
    heading: string,
    row: RankedSectorBubbleRow | null,
    isFirst: boolean,
    ariaValue: string | null,
    valueNode: ReactNode,
  ) => {
    const borderClass = isFirst
      ? '@[320px]:pl-0 @[320px]:pr-1.5 @[440px]:pr-2'
      : '@[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:px-1.5 @[440px]:px-2';

    if (!row || !ariaValue || !valueNode) {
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
          aria-label={`${heading} ${row.label} ${ariaValue} 필터링`}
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
            {valueNode}
          </span>
        </button>
      </div>
    );
  };

  const renderMoverStatCell = (
    kind: 'gain' | 'loss',
    heading: string,
    row: RankedSectorBubbleRow | null,
    isFirst: boolean,
  ) =>
    renderStatCell(
      kind,
      heading,
      row,
      isFirst,
      row?.metrics?.returnDisplay ?? null,
      row?.metrics ? (
        <span
          className={`tabular-num shrink-0 text-[11.5px] font-bold leading-[1.3] ${directionTextClass(row.metrics.direction)}`}
        >
          {row.metrics.returnDisplay}
        </span>
      ) : null,
    );

  const renderPeStatCell = (
    kind: 'low-pe' | 'high-pe',
    heading: string,
    row: RankedSectorBubbleRow | null,
    isFirst: boolean,
  ) => {
    const val = row?.valuation ?? null;
    const fwdNum = val ? formatPeNumber(val.forwardPe) : null;
    const trlNum = val ? formatPeNumber(val.trailingPe) : null;
    const pairText = val ? formatCompactPePair(val) : null;
    const toneClass =
      kind === 'low-pe' ? 'text-[var(--sector-cobalt)]' : 'text-[var(--semantic-pressure)]';
    return renderStatCell(
      kind,
      heading,
      row,
      isFirst,
      pairText,
      val ? (
        <span
          className={`tabular-num flex flex-wrap items-baseline gap-x-1 text-[10.5px] font-bold leading-[1.3] @[400px]:text-[11px] ${toneClass}`}
        >
          {fwdNum && trlNum ? (
            <>
              <span className="whitespace-nowrap">선행 {fwdNum}</span>{' '}
              <span aria-hidden="true">·</span>{' '}
              <span className="whitespace-nowrap">후행 {trlNum}</span>
            </>
          ) : (
            <span className="whitespace-nowrap">{pairText}</span>
          )}
        </span>
      ) : null,
    );
  };

  const renderKpiContent = () => {
    if (isPerMode) {
      if (activeRow) {
        const fwd = activeRow.valuation?.forwardPeDisplay;
        const trl = activeRow.valuation?.trailingPeDisplay;
        const primaryLabel = fwd ? '선행' : trl ? '후행' : null;
        const primaryDisplay = fwd ?? trl ?? '--';

        return (
          <>
            <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
              <div className="flex min-w-0 items-baseline gap-2 overflow-hidden">
                <span className="shrink-0 text-[15px] font-extrabold leading-none tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[16px]">
                  {activeRow.label}
                </span>
                <span className="inline-flex shrink-0 items-baseline gap-1">
                  {primaryLabel && (
                    <span className="text-[11px] font-medium leading-none text-[var(--ink-muted)]">
                      {primaryLabel}
                    </span>
                  )}
                  <span
                    data-testid="donut-center-value"
                    className="tabular-num text-[15px] font-extrabold leading-none tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[16px]"
                  >
                    {primaryDisplay}
                  </span>
                </span>
                {fwd && trl && (
                  <span
                    data-testid="sector-valuation-detail"
                    className="tabular-num truncate text-[12px] font-semibold leading-none text-[var(--ink-secondary)]"
                  >
                    후행 {trl}
                  </span>
                )}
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

            <div className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] leading-none">
              <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-[var(--ink-muted)]">
                {activeRow.metrics && activeVol ? (
                  <>
                    <span>{periodShortLabel}</span>
                    <span
                      className={`tabular-num font-bold ${directionTextClass(activeRow.metrics.direction)}`}
                    >
                      {activeRow.metrics.returnDisplay}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-num truncate font-medium text-[var(--ink-secondary)]">
                      거래대금 {activeVol.text}
                    </span>
                  </>
                ) : (
                  <span>{activeRow.ticker}</span>
                )}
              </span>
              {activeRow.reportCount > 0 && (
                <span className="shrink-0 font-medium text-[var(--accent-ink)]">
                  노트 <span className="tabular-num font-semibold">{activeRow.reportCount}</span>건
                </span>
              )}
            </div>

            <div
              data-testid="sector-holdings-tooltip"
              className="flex items-baseline gap-1.5 whitespace-nowrap text-[11.5px] leading-none"
            >
              <span className="shrink-0 font-medium text-[var(--ink-muted)]">대표 종목</span>
              <span className="truncate font-semibold text-[var(--ink-primary)]">
                {activeRow.topHoldings}
              </span>
            </div>
          </>
        );
      }

      if (hasValuation && valuationSummary) {
        const primaryAvgDisplay =
          valuationSummary.avgForwardPeDisplay ?? valuationSummary.avgTrailingPeDisplay ?? '--';
        const primaryAvgTag = valuationSummary.avgForwardPeDisplay ? '선행' : '후행';

        return (
          <>
            <div className="text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
              섹터 평균 PER
            </div>
            <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
              <span className="inline-flex shrink-0 items-baseline gap-1.5">
                <span
                  data-testid="donut-center-value"
                  className="tabular-num text-[22px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ink-primary)] sm:text-[23px]"
                >
                  {primaryAvgDisplay}
                </span>
                <span className="text-[11.5px] font-semibold leading-none text-[var(--ink-muted)]">
                  {primaryAvgTag}
                </span>
              </span>
              {valuationSummary.avgForwardPeDisplay && valuationSummary.avgTrailingPeDisplay && (
                <span
                  data-testid="sector-valuation-avg"
                  className="tabular-num shrink-0 text-[12px] font-semibold leading-none text-[var(--ink-secondary)]"
                >
                  후행 평균 {valuationSummary.avgTrailingPeDisplay}
                </span>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] font-semibold leading-none text-[var(--ink-muted)]">
              <span>
                <span className="text-[var(--sector-cobalt)]">
                  평균 미만 <span className="tabular-num">{valuationSummary.belowAvgCount}</span>
                </span>
                {' · '}
                <span className="text-[var(--semantic-pressure)]">
                  평균 이상 <span className="tabular-num">{valuationSummary.aboveAvgCount}</span>
                </span>
              </span>
            </div>
          </>
        );
      }

      return (
        <div className="flex h-full flex-col justify-center gap-1.5">
          <div className="text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
            섹터 평균 PER
          </div>
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <span
              data-testid="donut-center-value"
              className="tabular-num text-[22px] font-extrabold leading-none text-[var(--ink-muted)] sm:text-[23px]"
            >
              --
            </span>
            <span className="text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
              PER 불러오는 중
            </span>
          </div>
        </div>
      );
    }

    // Flow mode ('1d' | '1w' | '1m')
    if (activeRow && activeRow.metrics && activeVol) {
      const flowHeader = (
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
      );

      if (hasActiveValuation && activeRow.valuation) {
        const fwd = activeRow.valuation.forwardPeDisplay;
        const trl = activeRow.valuation.trailingPeDisplay;

        return (
          <>
            {flowHeader}

            <div
              data-testid="sector-valuation-detail"
              className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] leading-none"
            >
              <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-[var(--ink-muted)]">
                {fwd && (
                  <span>
                    선행 PER{' '}
                    <strong className="tabular-num font-bold text-[var(--ink-primary)]">
                      {fwd}
                    </strong>
                  </span>
                )}
                {fwd && trl && <span aria-hidden="true">·</span>}
                {trl && (
                  <span>
                    {fwd ? '후행 ' : '후행 PER '}
                    <strong className="tabular-num font-bold text-[var(--ink-primary)]">
                      {trl}
                    </strong>
                  </span>
                )}
              </span>
              {activeRow.reportCount > 0 && (
                <span className="shrink-0 font-medium text-[var(--accent-ink)]">
                  노트 <span className="tabular-num font-semibold">{activeRow.reportCount}</span>건
                </span>
              )}
            </div>

            <div
              data-testid="sector-holdings-tooltip"
              className="flex items-baseline gap-1.5 whitespace-nowrap text-[11.5px] leading-none"
            >
              <span className="shrink-0 font-medium text-[var(--ink-muted)]">대표 종목</span>
              <span className="truncate font-semibold text-[var(--ink-primary)]">
                {activeRow.topHoldings}
              </span>
            </div>
          </>
        );
      }

      return (
        <div className="flex h-full flex-col justify-center gap-2">
          {flowHeader}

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
        </div>
      );
    }

    if (totalVol && periodSummary) {
      return (
        <div
          className={`flex h-full flex-col ${hasAvgValuation ? 'justify-between' : 'justify-center gap-1.5'}`}
        >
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
          {hasAvgValuation && valuationSummary && (
            <div
              data-testid="sector-valuation-avg"
              className="flex items-baseline gap-1.5 whitespace-nowrap text-[11.5px] leading-none text-[var(--ink-muted)]"
            >
              <span className="shrink-0 font-medium">섹터 평균</span>
              <span className="tabular-num truncate font-semibold text-[var(--ink-secondary)]">
                {valuationSummary.avgForwardPeDisplay && valuationSummary.avgTrailingPeDisplay
                  ? `선행 PER ${valuationSummary.avgForwardPeDisplay} · 후행 ${valuationSummary.avgTrailingPeDisplay}`
                  : valuationSummary.avgForwardPeDisplay
                    ? `선행 PER ${valuationSummary.avgForwardPeDisplay}`
                    : `후행 PER ${valuationSummary.avgTrailingPeDisplay}`}
              </span>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col justify-center gap-1.5">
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
      </div>
    );
  };

  return (
    <>
      {/* Row 3: Unified Fixed-Height KPI & Active Sector Detail Block (locked h-[68px] for zero layout shift) */}
      <div
        data-testid="sector-flow-kpi"
        aria-live="polite"
        className="mt-3.5 flex h-[68px] flex-col justify-between overflow-hidden"
      >
        {renderKpiContent()}
      </div>

      {/* Row 4: Intuitive 3-Column Market Summary (Flow Movers/Volume or Valuation Min/Max/Avg) */}
      {hasLiveFlow && periodSummary && (
        <>
          <div
            data-testid="sector-flow-stats"
            className="mt-3 border-y border-[var(--border-hairline)] py-3"
          >
            {isPerMode ? (
              <div className="grid grid-cols-1 gap-1.5 @[320px]:grid-cols-3 @[320px]:gap-0">
                {renderPeStatCell('low-pe', '최저 PER', lowestPeRow, true)}
                {renderPeStatCell('high-pe', '최고 PER', highestPeRow, false)}

                <div className="@[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:pl-2.5 @[320px]:pr-0 @[440px]:pl-3.5">
                  <div
                    data-flow-stat="avg-pe"
                    className="flex items-baseline justify-between gap-2 px-1.5 py-1 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 @[320px]:px-0 @[320px]:py-1"
                  >
                    <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
                      섹터 평균
                    </span>
                    {hasAvgValuation && valuationSummary ? (
                      <span className="flex items-baseline gap-1.5 @[320px]:mt-1 @[320px]:flex-col @[320px]:gap-0.5">
                        <span className="tabular-num text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
                          {valuationSummary.avgForwardPeDisplay
                            ? `선행 ${valuationSummary.avgForwardPeDisplay}`
                            : `후행 ${valuationSummary.avgTrailingPeDisplay}`}
                        </span>
                        {valuationSummary.avgForwardPeDisplay &&
                          valuationSummary.avgTrailingPeDisplay && (
                            <span className="tabular-num text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                              후행 {valuationSummary.avgTrailingPeDisplay}
                            </span>
                          )}
                      </span>
                    ) : (
                      <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[320px]:mt-1 @[320px]:text-[15px]">
                        --
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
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
            )}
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
