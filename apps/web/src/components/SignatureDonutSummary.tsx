import type { ReactNode } from 'react';
import type { SectorCode } from '@second-order/shared/client';
import {
  computeBreadthBarPcts,
  directionTextClass,
  formatPeNumber,
  volumeActivityTextClass,
  type RankedSectorBubbleRow,
  type ReturnLeaderResult,
  type ShareShiftStatEntry,
} from '../lib/sector-bubble-layout.js';
import {
  formatSignedOneDecimal,
  type FormattedVolumeParts,
  type SectorFlowPeriod,
  type SectorFlowPeriodSummary,
} from '../lib/sector-flow-shared.js';
import type {
  SectorValuationData,
  SectorValuationSummary,
} from '../lib/sector-valuation.js';
import {
  PerTermPopoverPortal,
  PerTermTrigger,
  usePerTermPopover,
} from './PerTermPopover.js';
import { SectorFlowShareBar } from './share/SectorFlowShareBar.js';

export type { RankedSectorBubbleRow };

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
  bestReturnLeader: ReturnLeaderResult;
  shareGain: ShareShiftStatEntry | null;
  shareLoss: ShareShiftStatEntry | null;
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
  const trl = formatPeNumber(valuation.trailingPe);
  const fwd = formatPeNumber(valuation.forwardPe);
  if (trl && fwd) return `TTM ${trl} · FWD ${fwd}`;
  if (trl) return `TTM ${trl}배`;
  if (fwd) return `FWD ${fwd}배`;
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
  bestReturnLeader,
  shareGain,
  shareLoss,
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
  const perPopover = usePerTermPopover(`${viewMode}:${activeRow?.ticker ?? 'all'}`);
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
    kind: 'share-gain' | 'share-loss' | 'return-leader' | 'low-pe' | 'high-pe',
    heading: string,
    row: RankedSectorBubbleRow | null,
    position: 'first' | 'middle' | 'last',
    ariaValue: string | null,
    valueNode: ReactNode,
    leaderMode?: 'gain' | 'defense',
  ) => {
    const cellLayoutClass =
      position === 'first'
        ? 'py-2.5 px-0 @[320px]:py-4 @[320px]:pl-0 @[320px]:pr-2.5 @[440px]:pr-4'
        : position === 'last'
          ? 'border-t border-[var(--border-hairline)] py-2.5 px-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:pl-2.5 @[320px]:pr-0 @[440px]:pl-4'
          : 'border-t border-[var(--border-hairline)] py-2.5 px-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:px-2.5 @[440px]:px-4';

    if (!row || !ariaValue || !valueNode) {
      return (
        <div
          data-flow-stat={kind}
          {...(leaderMode ? { 'data-return-leader-mode': leaderMode } : {})}
          className={`flex items-baseline justify-between gap-2 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 ${cellLayoutClass}`}
        >
          <span className="text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
            {heading}
          </span>
          <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[320px]:mt-1 @[320px]:text-[15px]">
            --
          </span>
        </div>
      );
    }

    const isSelected = selectedTicker === row.ticker;
    const isHovered = hoveredTicker === row.ticker;
    const isActive = isSelected || isHovered;

    return (
      <button
        type="button"
        data-flow-stat={kind}
        data-flow-ticker={row.ticker}
        {...(leaderMode ? { 'data-return-leader-mode': leaderMode } : {})}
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
        className={`group relative flex w-full cursor-pointer items-baseline justify-between gap-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-ink)] @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 ${cellLayoutClass} ${
          isActive
            ? 'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-[var(--brand-coral)]'
            : 'hover:before:pointer-events-none hover:before:absolute hover:before:inset-x-0 hover:before:top-0 hover:before:h-[2px] hover:before:bg-[var(--border-ink)]'
        }`}
      >
        <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
          {heading}
        </span>
        <span className="flex min-w-0 items-baseline gap-1.5 @[320px]:mt-1 @[320px]:flex-col @[320px]:gap-0.5">
          <span
            className={`truncate text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] transition-colors duration-150 @[440px]:text-[15px] ${
              isActive
                ? 'text-[var(--accent-ink)]'
                : 'text-[var(--ink-primary)] group-hover:text-[var(--accent-ink)]'
            }`}
          >
            {row.label}
          </span>
          {valueNode}
        </span>
      </button>
    );
  };

  const renderShareShiftStatCell = (
    kind: 'share-gain' | 'share-loss',
    heading: string,
    entry: ShareShiftStatEntry | null,
    position: 'first' | 'middle',
  ) => {
    const metrics = entry?.row.metrics ?? null;
    const ariaValue = entry
      ? `${entry.deltaDisplay}${metrics ? ` ${metrics.returnDisplay}` : ''}`
      : null;

    return renderStatCell(
      kind,
      heading,
      entry?.row ?? null,
      position,
      ariaValue,
      entry ? (
        <span className="tabular-num flex flex-wrap items-baseline gap-x-1 text-[10.5px] font-bold leading-[1.3] @[400px]:text-[11.5px]">
          <span
            className={`whitespace-nowrap ${
              kind === 'share-gain'
                ? 'text-[var(--ink-primary)]'
                : 'text-[var(--ink-secondary)]'
            }`}
          >
            {entry.deltaDisplay}
          </span>
          {metrics && (
            <>
              <span aria-hidden="true" className="text-[var(--ink-muted)]">
                ·
              </span>
              <span className={`whitespace-nowrap ${directionTextClass(metrics.direction)}`}>
                {metrics.returnDisplay}
              </span>
            </>
          )}
        </span>
      ) : null,
    );
  };

  const renderReturnLeaderStatCell = (leader: ReturnLeaderResult) => {
    const heading = leader.isDefense ? '방어 1위' : '수익률 1위';
    const row = leader.row;
    return renderStatCell(
      'return-leader',
      heading,
      row,
      'last',
      row?.metrics?.returnDisplay ?? null,
      row?.metrics ? (
        <span
          className={`tabular-num shrink-0 text-[11.5px] font-bold leading-[1.3] ${directionTextClass(row.metrics.direction)}`}
        >
          {row.metrics.returnDisplay}
        </span>
      ) : null,
      leader.isDefense ? 'defense' : 'gain',
    );
  };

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
      isFirst ? 'first' : 'middle',
      pairText,
      val ? (
        <span
          className={`tabular-num flex flex-wrap items-baseline gap-x-1 text-[10.5px] font-bold leading-[1.3] @[400px]:text-[11px] ${toneClass}`}
        >
          {trlNum && fwdNum ? (
            <>
              <span className="whitespace-nowrap">TTM {trlNum}</span>{' '}
              <span aria-hidden="true">·</span>{' '}
              <span className="whitespace-nowrap">FWD {fwdNum}</span>
            </>
          ) : (
            <span className="whitespace-nowrap">{pairText}</span>
          )}
        </span>
      ) : null,
    );
  };

  const clearSelectionBtn = selectedSector ? (
    <button
      type="button"
      onClick={onClearSelection}
      className="shrink-0 cursor-pointer whitespace-nowrap border-b border-[var(--accent-border)] pb-px text-[11.5px] font-semibold leading-none text-[var(--accent-ink)] transition-colors duration-150 hover:border-[var(--accent-ink)]"
    >
      전체 보기
    </button>
  ) : null;

  const renderReportBadge = (count: number, extraClass = '') =>
    count > 0 ? (
      <span className={`shrink-0 font-medium text-[var(--accent-ink)] ${extraClass}`}>
        노트 <span className="tabular-num font-semibold">{count}</span>건
      </span>
    ) : null;

  const renderHoldingsLine = (topHoldings: string, reportCount?: number) => (
    <div
      data-testid="sector-holdings-tooltip"
      className={`flex items-baseline whitespace-nowrap leading-none ${
        reportCount !== undefined ? 'justify-between gap-2 text-[12px]' : 'gap-1.5 text-[11.5px]'
      }`}
    >
      <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden">
        <span className="shrink-0 text-[11.5px] font-medium text-[var(--ink-muted)]">대표 종목</span>
        <span className="truncate font-semibold text-[var(--ink-primary)]">{topHoldings}</span>
      </span>
      {reportCount !== undefined && renderReportBadge(reportCount, 'text-[11.5px]')}
    </div>
  );

  const renderLoadingKpi = (heading: string, statusLabel: string) => (
    <div className="flex h-full flex-col justify-center gap-1.5">
      <div className="text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
        {heading}
      </div>
      <div className="flex items-baseline gap-2 whitespace-nowrap">
        <span
          data-testid="donut-center-value"
          className="tabular-num text-[22px] font-extrabold leading-none text-[var(--ink-muted)] sm:text-[23px]"
        >
          --
        </span>
        <span className="text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
          {statusLabel}
        </span>
      </div>
    </div>
  );

  const renderAvgPeThirdCol = (primaryText: string | null, secondaryText: string | null) => (
    <div
      data-flow-stat="avg-pe"
      className="flex items-baseline justify-between gap-2 border-t border-[var(--border-hairline)] px-0 py-2.5 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:pl-3.5 @[320px]:pr-0 @[440px]:pl-4"
    >
      <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
        섹터 평균
      </span>
      {primaryText ? (
        <span className="flex items-baseline gap-1.5 @[320px]:mt-1 @[320px]:flex-col @[320px]:gap-0.5">
          <span className="tabular-num text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
            {primaryText}
          </span>
          {secondaryText && (
            <span className="tabular-num text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
              {secondaryText}
            </span>
          )}
        </span>
      ) : (
        <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[320px]:mt-1 @[320px]:text-[15px]">
          --
        </span>
      )}
    </div>
  );

  const renderKpiContent = () => {
    if (isPerMode) {
      if (activeRow) {
        const trl = activeRow.valuation?.trailingPeDisplay;
        const fwd = activeRow.valuation?.forwardPeDisplay;
        const primaryTerm = trl ? 'ttm' : fwd ? 'fwd' : null;
        const primaryDisplay = trl ?? fwd ?? '--';

        return (
          <>
            <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
              <div className="flex min-w-0 items-baseline gap-2 overflow-hidden">
                <span className="shrink-0 text-[15px] font-extrabold leading-none tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[16px]">
                  {activeRow.label}
                </span>
                <span className="inline-flex shrink-0 items-baseline gap-1">
                  {primaryTerm && (
                    <span className="text-[11px] font-medium leading-[1.35] text-[var(--ink-muted)]">
                      <PerTermTrigger term={primaryTerm} popover={perPopover} />
                    </span>
                  )}
                  <span
                    data-testid="donut-center-value"
                    className="tabular-num text-[15px] font-extrabold leading-none tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[16px]"
                  >
                    {primaryDisplay}
                  </span>
                </span>
                {trl && fwd && (
                  <span
                    data-testid="sector-valuation-detail"
                    className="tabular-num truncate text-[12px] font-semibold leading-[1.35] text-[var(--ink-secondary)]"
                  >
                    <PerTermTrigger term="fwd" popover={perPopover} /> {fwd}
                  </span>
                )}
              </div>
              {clearSelectionBtn}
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
              {renderReportBadge(activeRow.reportCount)}
            </div>

            {renderHoldingsLine(activeRow.topHoldings)}
          </>
        );
      }

      if (hasValuation && valuationSummary) {
        const primaryAvgDisplay =
          valuationSummary.avgTrailingPeDisplay ?? valuationSummary.avgForwardPeDisplay ?? '--';
        const primaryAvgTerm = valuationSummary.avgTrailingPeDisplay ? 'ttm' : 'fwd';
        const primaryAvgVal = valuationSummary.avgTrailingPe ?? valuationSummary.avgForwardPe ?? null;
        let belowCount = 0;
        let aboveCount = 0;
        if (primaryAvgVal !== null) {
          for (const row of rankedRows) {
            const pe = row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null;
            if (typeof pe === 'number' && Number.isFinite(pe) && pe > 0) {
              if (pe < primaryAvgVal) belowCount += 1;
              else aboveCount += 1;
            }
          }
        }
        const displayBelowCount =
          belowCount + aboveCount > 0 ? belowCount : valuationSummary.belowAvgCount;
        const displayAboveCount =
          belowCount + aboveCount > 0 ? aboveCount : valuationSummary.aboveAvgCount;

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
                <span className="text-[11.5px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
                  <PerTermTrigger term={primaryAvgTerm} popover={perPopover} />
                </span>
              </span>
              {valuationSummary.avgTrailingPeDisplay && valuationSummary.avgForwardPeDisplay && (
                <span
                  data-testid="sector-valuation-avg"
                  className="tabular-num shrink-0 text-[12px] font-semibold leading-[1.35] text-[var(--ink-secondary)]"
                >
                  <PerTermTrigger term="fwd" popover={perPopover} /> 평균{' '}
                  {valuationSummary.avgForwardPeDisplay}
                </span>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] font-semibold leading-none text-[var(--ink-muted)]">
              <span>
                <span className="text-[var(--sector-cobalt)]">
                  평균 미만 <span className="tabular-num">{displayBelowCount}</span>
                </span>
                {' · '}
                <span className="text-[var(--semantic-pressure)]">
                  평균 이상 <span className="tabular-num">{displayAboveCount}</span>
                </span>
              </span>
            </div>
          </>
        );
      }

      return renderLoadingKpi('섹터 평균 PER', 'PER 불러오는 중');
    }

    // Flow mode ('1d' | '1w' | '1m')
    if (activeRow && activeRow.metrics && activeVol) {
      const hoverShareDeltaDisplay =
        typeof activeRow.metrics.shareDeltaPp === 'number' &&
        Number.isFinite(activeRow.metrics.shareDeltaPp)
          ? formatSignedOneDecimal(activeRow.metrics.shareDeltaPp, '%p').display
          : null;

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
              {hoverShareDeltaDisplay && (
                <span
                  data-testid="sector-hover-share-delta"
                  className="ml-1 font-semibold text-[var(--ink-secondary)]"
                >
                  ({hoverShareDeltaDisplay})
                </span>
              )}
            </span>
          </div>
          {clearSelectionBtn}
        </div>
      );

      if (hasActiveValuation && activeRow.valuation) {
        const trl = activeRow.valuation.trailingPeDisplay;
        const fwd = activeRow.valuation.forwardPeDisplay;

        return (
          <>
            {flowHeader}

            <div
              data-testid="sector-valuation-detail"
              className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] leading-[1.35]"
            >
              <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-[var(--ink-muted)]">
                {trl && (
                  <span>
                    <PerTermTrigger term="ttm" popover={perPopover} /> PER{' '}
                    <strong className="tabular-num font-bold text-[var(--ink-primary)]">
                      {trl}
                    </strong>
                  </span>
                )}
                {trl && fwd && <span aria-hidden="true">·</span>}
                {fwd && (
                  <span>
                    <PerTermTrigger term="fwd" popover={perPopover} />
                    {trl ? ' ' : ' PER '}
                    <strong className="tabular-num font-bold text-[var(--ink-primary)]">
                      {fwd}
                    </strong>
                  </span>
                )}
              </span>
              {renderReportBadge(activeRow.reportCount)}
            </div>

            {renderHoldingsLine(activeRow.topHoldings)}
          </>
        );
      }

      return (
        <div className="flex h-full flex-col justify-center gap-2">
          {flowHeader}
          {renderHoldingsLine(activeRow.topHoldings, activeRow.reportCount)}
        </div>
      );
    }

    if (totalVol && periodSummary) {
      const breadth = computeBreadthBarPcts(
        periodSummary.upCount,
        periodSummary.flatCount,
        periodSummary.downCount,
      );
      const hasVolumeActivity = Boolean(
        volumeActivityLabel && periodSummary.volumeVsBaselineDisplay,
      );

      return (
        <div className="flex h-full flex-col justify-between">
          <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
            <span className="shrink-0 text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
              총 거래대금
            </span>
            <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-[11.5px] font-semibold leading-none text-[var(--ink-muted)]">
              <span className="shrink-0">
                <span className="text-[var(--semantic-pressure)]">
                  상승 <span className="tabular-num">{periodSummary.upCount}</span>
                </span>
                {' · '}
                <span className="text-[var(--sector-cobalt)]">
                  하락 <span className="tabular-num">{periodSummary.downCount}</span>
                </span>
              </span>
              <span aria-hidden="true" className="shrink-0">
                ·
              </span>
              <span className="truncate font-medium">
                평균{' '}
                <strong
                  data-testid="sector-avg-return"
                  className={`tabular-num font-bold ${directionTextClass(periodSummary.direction)}`}
                >
                  {periodSummary.avgReturnDisplay}
                </strong>
              </span>
            </span>
          </div>

          <div className="flex items-baseline gap-2.5 whitespace-nowrap">
            <span
              data-testid="donut-center-value"
              className="tabular-num shrink-0 text-[22px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ink-primary)] sm:text-[23px]"
            >
              {totalVol.num}
              {totalUnit && (
                <span className="ml-0.5 text-[13px] font-bold">{totalUnit}</span>
              )}
            </span>
            {hasVolumeActivity && (
              <span
                data-testid="sector-volume-activity"
                className="flex min-w-0 items-baseline gap-1.5 overflow-hidden leading-none"
              >
                <span
                  className={`shrink-0 text-[12.5px] font-extrabold tracking-[-0.02em] ${volumeActivityTextClass(periodSummary.volumeVsBaselinePct)}`}
                >
                  {volumeActivityLabel}
                </span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-[11px] text-[var(--ink-muted)]"
                >
                  ·
                </span>
                <span className="tabular-num truncate text-[11.5px] font-medium text-[var(--ink-muted)]">
                  {baselineSubPrefix} {periodSummary.volumeVsBaselineDisplay}
                </span>
              </span>
            )}
          </div>

          <div
            data-testid="sector-breadth-bar"
            data-up-count={periodSummary.upCount}
            data-flat-count={periodSummary.flatCount}
            data-down-count={periodSummary.downCount}
            aria-hidden="true"
            className="flex h-[3px] w-full overflow-hidden bg-[var(--border-hairline)]"
          >
            {breadth.upPct > 0 && (
              <div className="h-full transition-all duration-200" style={{ width: `${breadth.upPct.toFixed(2)}%`, backgroundColor: 'var(--semantic-pressure)', opacity: 0.85 }} />
            )}
            {breadth.flatPct > 0 && (
              <div className="h-full transition-all duration-200" style={{ width: `${breadth.flatPct.toFixed(2)}%`, backgroundColor: 'var(--border-strong)' }} />
            )}
            {breadth.downPct > 0 && (
              <div className="h-full transition-all duration-200" style={{ width: `${breadth.downPct.toFixed(2)}%`, backgroundColor: 'var(--sector-cobalt)', opacity: 0.85 }} />
            )}
          </div>
        </div>
      );
    }

    return renderLoadingKpi('총 거래대금', '시세 불러오는 중');
  };

  return (
    <>
      {/* Row 3: Unified Fixed-Height KPI & Active Sector Detail Block (hairline-framed, locked h-[72px] for zero layout shift) */}
      <div className="mt-4 border-t border-[var(--border-hairline)] py-3.5">
        <div
          data-testid="sector-flow-kpi"
          aria-live="polite"
          className="flex h-[72px] flex-col justify-between overflow-hidden"
        >
          {renderKpiContent()}
        </div>
      </div>

      {/* Row 4: Continuous 1px Edge-to-Edge 3-Column Market Summary (Flow Movers/Volume or Valuation Min/Max/Avg) */}
      {hasLiveFlow && periodSummary && (
        <>
          <div
            data-testid="sector-flow-stats"
            className="border-y border-[var(--border-hairline)]"
          >
            {isPerMode ? (
              <div className="grid grid-cols-1 @[320px]:grid-cols-3">
                {renderPeStatCell('low-pe', '최저 PER', lowestPeRow, true)}
                {renderPeStatCell('high-pe', '최고 PER', highestPeRow, false)}
                {renderAvgPeThirdCol(
                  hasAvgValuation && valuationSummary
                    ? valuationSummary.avgTrailingPeDisplay
                      ? `TTM ${valuationSummary.avgTrailingPeDisplay}`
                      : `FWD ${valuationSummary.avgForwardPeDisplay}`
                    : null,
                  hasAvgValuation &&
                    valuationSummary?.avgTrailingPeDisplay &&
                    valuationSummary?.avgForwardPeDisplay
                    ? `FWD ${valuationSummary.avgForwardPeDisplay}`
                    : null,
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 @[320px]:grid-cols-3">
                {renderShareShiftStatCell('share-gain', '거래 쏠림', shareGain, 'first')}
                {renderShareShiftStatCell('share-loss', '거래 감소', shareLoss, 'middle')}
                {renderReturnLeaderStatCell(bestReturnLeader)}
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
      <PerTermPopoverPortal popover={perPopover} />
    </>
  );
}
