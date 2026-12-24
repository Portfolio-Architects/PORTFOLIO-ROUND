import type { ReactNode } from 'react';
import {
  directionTextClass,
  formatPeNumber,
  type RankedSectorBubbleRow,
} from '../lib/sector-bubble-layout.js';
import type { FormattedVolumeParts, SectorFlowPeriod } from '../lib/sector-flow-shared.js';
import {
  formatMarketCapDisplay,
  type RankedSectorHoldingRow,
  type SectorHoldingsPeriodSummary,
  type SectorHoldingsValuationSummary,
  type SectorHoldingValuation,
} from '../lib/sector-holdings-shared.js';
import {
  PerTermPopoverPortal,
  PerTermTrigger,
  usePerTermPopover,
} from './PerTermPopover.js';

export interface SectorHoldingsSummaryProps {
  sectorRow: RankedSectorBubbleRow;
  sectorVol: FormattedVolumeParts | null;
  viewMode: 'flow' | 'per';
  marketPeriod: SectorFlowPeriod;
  holdingsStatus: 'idle' | 'loading' | 'ready' | 'error';
  hasLiveHoldings: boolean;
  hasValuation: boolean;
  periodSummary: SectorHoldingsPeriodSummary | null;
  valuationSummary: SectorHoldingsValuationSummary | null;
  activeHoldingRow: RankedSectorHoldingRow | null;
  selectedHoldingTicker: string | null;
  hoveredHoldingTicker: string | null;
  topGainer: RankedSectorHoldingRow | null;
  topLoser: RankedSectorHoldingRow | null;
  lowestPeRow: RankedSectorHoldingRow | null;
  highestPeRow: RankedSectorHoldingRow | null;
  usdKrwRate: number | null;
  enableCompanyPages: boolean;
  onSetHoveredHoldingTicker: (ticker: string | null, source?: 'pointer' | 'focus') => void;
  onToggleHolding: (ticker: string) => void;
  onExitDrilldown: () => void;
  onRetryLoad: () => void;
}

function formatCompactPePair(valuation: SectorHoldingValuation | null): string {
  if (!valuation) return '--';
  const trl = formatPeNumber(valuation.trailingPe);
  const fwd = formatPeNumber(valuation.forwardPe);
  if (trl && fwd) return `TTM ${trl} · FWD ${fwd}`;
  if (trl) return `TTM ${trl}배`;
  if (fwd) return `FWD ${fwd}배`;
  return '--';
}

export function SectorHoldingsSummary({
  sectorRow,
  sectorVol,
  viewMode,
  marketPeriod,
  holdingsStatus,
  hasLiveHoldings,
  hasValuation,
  periodSummary,
  valuationSummary,
  activeHoldingRow,
  selectedHoldingTicker,
  hoveredHoldingTicker,
  topGainer,
  topLoser,
  lowestPeRow,
  highestPeRow,
  usdKrwRate,
  enableCompanyPages,
  onSetHoveredHoldingTicker,
  onToggleHolding,
  onExitDrilldown,
  onRetryLoad,
}: SectorHoldingsSummaryProps) {
  const isPerMode = viewMode === 'per';
  const perPopover = usePerTermPopover(
    `drill:${sectorRow.ticker}:${viewMode}:${activeHoldingRow?.ticker ?? 'sector'}`,
  );
  const periodShortLabel =
    marketPeriod === '1d' ? '1일' : marketPeriod === '1w' ? '5일' : '20일';

  const clearSelectionBtn = (
    <button
      type="button"
      onClick={onExitDrilldown}
      className="shrink-0 cursor-pointer whitespace-nowrap border-b border-[var(--accent-border)] pb-px text-[11.5px] font-semibold leading-none text-[var(--accent-ink)] transition-colors duration-150 hover:border-[var(--accent-ink)]"
    >
      전체 보기
    </button>
  );

  const renderReportBadge = (count: number) =>
    count > 0 ? (
      <span className="shrink-0 text-[11.5px] font-medium text-[var(--accent-ink)]">
        노트 <span className="tabular-num font-semibold">{count}</span>건
      </span>
    ) : null;

  const renderStatCell = (
    kind: 'gain' | 'loss' | 'low-pe' | 'high-pe',
    heading: string,
    row: RankedSectorHoldingRow | null,
    isFirst: boolean,
    ariaValue: string | null,
    valueNode: ReactNode,
  ) => {
    const cellLayoutClass = isFirst
      ? 'py-2.5 px-0 @[320px]:py-4 @[320px]:pl-0 @[320px]:pr-3.5 @[440px]:pr-4'
      : 'border-t border-[var(--border-hairline)] py-2.5 px-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:px-3.5 @[440px]:px-4';

    if (!row || !ariaValue || !valueNode) {
      return (
        <div
          data-flow-stat={kind}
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

    const isSelected = selectedHoldingTicker === row.ticker;
    const isHovered = hoveredHoldingTicker === row.ticker;
    const isActive = isSelected || isHovered;

    return (
      <button
        type="button"
        data-flow-stat={kind}
        data-holding-stat-ticker={row.ticker}
        aria-pressed={isSelected}
        aria-label={`${heading} ${row.label} ${ariaValue} 상세 보기`}
        onClick={() => onToggleHolding(row.ticker)}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onSetHoveredHoldingTicker(row.ticker, 'pointer');
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') onSetHoveredHoldingTicker(null, 'pointer');
        }}
        onFocus={() => onSetHoveredHoldingTicker(row.ticker, 'focus')}
        onBlur={() => onSetHoveredHoldingTicker(null, 'focus')}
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
            {row.legendLabel}
          </span>
          {valueNode}
        </span>
      </button>
    );
  };

  const renderMoverStatCell = (
    kind: 'gain' | 'loss',
    heading: string,
    row: RankedSectorHoldingRow | null,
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
    row: RankedSectorHoldingRow | null,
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

  const renderThirdCol = (
    kind: 'avg-pe' | 'breadth',
    heading: string,
    primaryNode: ReactNode,
    secondaryNode: ReactNode,
  ) => (
    <div
      data-flow-stat={kind}
      className="flex items-baseline justify-between gap-2 border-t border-[var(--border-hairline)] px-0 py-2.5 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:pl-3.5 @[320px]:pr-0 @[440px]:pl-4"
    >
      <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
        {heading}
      </span>
      {primaryNode ? (
        <span className="flex items-baseline gap-1.5 @[320px]:mt-1 @[320px]:flex-col @[320px]:gap-0.5">
          {primaryNode}
          {secondaryNode}
        </span>
      ) : (
        <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[320px]:mt-1 @[320px]:text-[15px]">
          --
        </span>
      )}
    </div>
  );

  const renderKpiContent = () => {
    // 1. Active individual stock detail (1st click or hover)
    if (activeHoldingRow) {
      const capDisplay = formatMarketCapDisplay(activeHoldingRow.marketCap, usdKrwRate);
      const trl = activeHoldingRow.valuation?.trailingPeDisplay ?? null;
      const fwd = activeHoldingRow.valuation?.forwardPeDisplay ?? null;
      const chartHref = `/companies/us/${encodeURIComponent(activeHoldingRow.ticker)}`;

      return (
        <>
          <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
            <div className="flex min-w-0 items-baseline gap-1.5 overflow-hidden">
              <span className="truncate text-[14px] font-extrabold leading-none tracking-[-0.025em] text-[var(--ink-primary)] @[360px]:text-[15px] sm:text-[16px]">
                {activeHoldingRow.label}
              </span>
              <span className="tabular-num shrink-0 text-[10.5px] font-semibold leading-none text-[var(--ink-muted)] @[360px]:text-[11px]">
                {activeHoldingRow.ticker}
              </span>
              <span
                data-testid="donut-center-value"
                className="tabular-num shrink-0 text-[14px] font-extrabold leading-none tracking-[-0.02em] text-[var(--ink-primary)] @[360px]:text-[15px] sm:text-[16px]"
              >
                {activeHoldingRow.item?.priceDisplay ?? '--'}
              </span>
              {activeHoldingRow.metrics && (
                <span
                  data-holding-direction={activeHoldingRow.metrics.direction}
                  className={`tabular-num shrink-0 text-[12.5px] font-bold leading-none @[360px]:text-[13px] ${directionTextClass(activeHoldingRow.metrics.direction)}`}
                >
                  {activeHoldingRow.metrics.returnDisplay}
                </span>
              )}
            </div>

            {enableCompanyPages ? (
              <a
                href={chartHref}
                data-testid="holding-chart-link"
                className="shrink-0 whitespace-nowrap border-b border-[var(--accent-border)] pb-px text-[11.5px] font-semibold leading-none text-[var(--accent-ink)] transition-colors duration-150 hover:border-[var(--accent-ink)]"
              >
                기업 차트 →
              </a>
            ) : (
              clearSelectionBtn
            )}
          </div>

          <div
            data-testid="holding-detail-metrics"
            className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] leading-[1.35]"
          >
            <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-[var(--ink-muted)]">
              <span className="shrink-0">
                시총{' '}
                <strong className="tabular-num font-bold text-[var(--ink-primary)]">
                  {capDisplay ?? '--'}
                </strong>
              </span>
              {(trl || fwd) && <span aria-hidden="true">·</span>}
              {trl && (
                <span className="shrink-0">
                  <PerTermTrigger term="ttm" popover={perPopover} />{' '}
                  <strong className="tabular-num font-bold text-[var(--ink-primary)]">{trl}</strong>
                </span>
              )}
              {trl && fwd && <span aria-hidden="true">·</span>}
              {fwd && (
                <span className="truncate">
                  <PerTermTrigger term="fwd" popover={perPopover} />{' '}
                  <strong className="tabular-num font-bold text-[var(--ink-primary)]">{fwd}</strong>
                </span>
              )}
              {!trl && !fwd && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>PER --</span>
                </>
              )}
            </span>
            {enableCompanyPages && clearSelectionBtn}
          </div>

          <div className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] leading-none text-[var(--ink-muted)]">
            <span className="truncate">
              {activeHoldingRow.nameEn}
              {activeHoldingRow.marketCapSharePct > 0
                ? ` · 섹터 내 시총 ${activeHoldingRow.marketCapSharePct.toFixed(1)}%`
                : ''}
            </span>
            <span className="shrink-0 text-[11px]">{periodShortLabel} 기준</span>
          </div>
        </>
      );
    }

    // 2. Drilled sector overview (no stock selected/hovered yet)
    const statusNote =
      holdingsStatus === 'loading' ? (
        <span className="text-[11.5px] font-medium text-[var(--ink-muted)]">
          대표종목 시세 불러오는 중
        </span>
      ) : holdingsStatus === 'error' ? (
        <span className="flex items-baseline gap-2 text-[11.5px]">
          <span className="text-[var(--ink-muted)]">종목 시세를 불러오지 못했습니다</span>
          <button
            type="button"
            onClick={onRetryLoad}
            className="cursor-pointer border-b border-[var(--accent-border)] pb-px font-semibold text-[var(--accent-ink)] hover:border-[var(--accent-ink)]"
          >
            다시 시도
          </button>
        </span>
      ) : (
        <span className="truncate text-[11.5px] text-[var(--ink-muted)]">
          종목을 누르면 현재가·PER과 기업 차트로 연결됩니다
        </span>
      );

    if (isPerMode) {
      const trl =
        valuationSummary?.avgTrailingPeDisplay ?? sectorRow.valuation?.trailingPeDisplay ?? null;
      const fwd =
        valuationSummary?.avgForwardPeDisplay ?? sectorRow.valuation?.forwardPeDisplay ?? null;
      const primaryTerm = trl ? 'ttm' : fwd ? 'fwd' : null;
      const primaryDisplay = trl ?? fwd ?? '--';

      return (
        <>
          <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
            <div className="flex min-w-0 items-baseline gap-2 overflow-hidden">
              <span className="shrink-0 text-[15px] font-extrabold leading-none tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[16px]">
                {sectorRow.label}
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
            {hasValuation && valuationSummary ? (
              <span className="font-semibold text-[var(--ink-muted)]">
                <span className="text-[var(--sector-cobalt)]">
                  평균 미만 <span className="tabular-num">{valuationSummary.belowAvgCount}</span>
                </span>
                {' · '}
                <span className="text-[var(--semantic-pressure)]">
                  평균 이상 <span className="tabular-num">{valuationSummary.aboveAvgCount}</span>
                </span>
              </span>
            ) : (
              <span className="text-[var(--ink-muted)]">종목 PER 집계 중</span>
            )}
            {renderReportBadge(sectorRow.reportCount)}
          </div>

          <div className="flex items-baseline justify-between gap-2 whitespace-nowrap leading-none">
            {statusNote}
          </div>
        </>
      );
    }

    const trl = sectorRow.valuation?.trailingPeDisplay ?? null;
    const fwd = sectorRow.valuation?.forwardPeDisplay ?? null;

    return (
      <>
        <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
          <div className="flex min-w-0 items-baseline gap-2 overflow-hidden">
            <span className="shrink-0 text-[15px] font-extrabold leading-none tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[16px]">
              {sectorRow.label}
            </span>
            {sectorRow.metrics && sectorVol ? (
              <>
                <span
                  data-testid="donut-center-value"
                  className="tabular-num shrink-0 text-[15px] font-extrabold leading-none tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[16px]"
                >
                  {sectorVol.num}
                  {sectorVol.unit && (
                    <span className="ml-0.5 text-[12px] font-bold">{sectorVol.unit}</span>
                  )}
                </span>
                <span
                  data-sector-direction={sectorRow.metrics.direction}
                  className={`tabular-num shrink-0 text-[13px] font-bold leading-none ${directionTextClass(sectorRow.metrics.direction)}`}
                >
                  {sectorRow.metrics.returnDisplay}
                </span>
                <span className="tabular-num truncate text-[11.5px] font-medium leading-none text-[var(--ink-muted)]">
                  비중 {sectorRow.metrics.sharePct.toFixed(1)}%
                </span>
              </>
            ) : (
              <span
                data-testid="donut-center-value"
                className="tabular-num shrink-0 text-[15px] font-extrabold leading-none text-[var(--ink-muted)]"
              >
                {periodSummary ? periodSummary.avgReturnDisplay : '--'}
              </span>
            )}
          </div>
          {clearSelectionBtn}
        </div>

        <div
          data-testid="sector-valuation-detail"
          className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] leading-[1.35]"
        >
          <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-[var(--ink-muted)]">
            {trl && (
              <span>
                <PerTermTrigger term="ttm" popover={perPopover} /> PER{' '}
                <strong className="tabular-num font-bold text-[var(--ink-primary)]">{trl}</strong>
              </span>
            )}
            {trl && fwd && <span aria-hidden="true">·</span>}
            {fwd && (
              <span>
                <PerTermTrigger term="fwd" popover={perPopover} />
                {trl ? ' ' : ' PER '}
                <strong className="tabular-num font-bold text-[var(--ink-primary)]">{fwd}</strong>
              </span>
            )}
            {!trl && !fwd && periodSummary && (
              <span>
                <span className="text-[var(--semantic-pressure)]">
                  상승 <span className="tabular-num font-bold">{periodSummary.upCount}</span>
                </span>
                {' · '}
                <span className="text-[var(--sector-cobalt)]">
                  하락 <span className="tabular-num font-bold">{periodSummary.downCount}</span>
                </span>
              </span>
            )}
          </span>
          {renderReportBadge(sectorRow.reportCount)}
        </div>

        <div className="flex items-baseline justify-between gap-2 whitespace-nowrap leading-none">
          {statusNote}
        </div>
      </>
    );
  };

  return (
    <>
      <div className="mt-4 border-t border-[var(--border-hairline)] py-3.5">
        <div
          data-testid="sector-flow-kpi"
          aria-live="polite"
          className="flex h-[72px] flex-col justify-between overflow-hidden"
        >
          {renderKpiContent()}
        </div>
      </div>

      <div
        data-testid="sector-flow-stats"
        data-stats-scope="holdings"
        className="border-y border-[var(--border-hairline)]"
      >
        {isPerMode ? (
          <div className="grid grid-cols-1 @[320px]:grid-cols-3">
            {renderPeStatCell('low-pe', '최저 PER', lowestPeRow, true)}
            {renderPeStatCell('high-pe', '최고 PER', highestPeRow, false)}
            {renderThirdCol(
              'avg-pe',
              '종목 평균',
              hasValuation && valuationSummary && (valuationSummary.avgTrailingPeDisplay || valuationSummary.avgForwardPeDisplay) ? (
                <span className="tabular-num text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
                  {valuationSummary.avgTrailingPeDisplay
                    ? `TTM ${valuationSummary.avgTrailingPeDisplay}`
                    : `FWD ${valuationSummary.avgForwardPeDisplay}`}
                </span>
              ) : null,
              hasValuation &&
                valuationSummary?.avgTrailingPeDisplay &&
                valuationSummary?.avgForwardPeDisplay ? (
                <span className="tabular-num text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                  FWD {valuationSummary.avgForwardPeDisplay}
                </span>
              ) : null,
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 @[320px]:grid-cols-3">
            {renderMoverStatCell('gain', '상승 1위', topGainer, true)}
            {renderMoverStatCell('loss', '하락 1위', topLoser, false)}
            {renderThirdCol(
              'breadth',
              '상승·하락',
              hasLiveHoldings && periodSummary ? (
                <span className="text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] @[440px]:text-[15px]">
                  <span className="text-[var(--semantic-pressure)]">
                    상승 <span className="tabular-num">{periodSummary.upCount}</span>
                  </span>
                  <span className="text-[var(--ink-muted)]"> · </span>
                  <span className="text-[var(--sector-cobalt)]">
                    하락 <span className="tabular-num">{periodSummary.downCount}</span>
                  </span>
                </span>
              ) : null,
              hasLiveHoldings && periodSummary ? (
                <span
                  className={`tabular-num text-[11px] font-semibold leading-[1.3] ${directionTextClass(periodSummary.direction)}`}
                >
                  평균 {periodSummary.avgReturnDisplay}
                </span>
              ) : null,
            )}
          </div>
        )}
      </div>
      <PerTermPopoverPortal popover={perPopover} />
    </>
  );
}
