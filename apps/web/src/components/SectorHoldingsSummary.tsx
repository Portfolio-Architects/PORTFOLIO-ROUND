import type { ReactNode } from 'react';
import {
  directionTextClass,
  type RankedSectorBubbleRow,
} from '../lib/sector-bubble-layout.js';
import type { FormattedVolumeParts, SectorFlowPeriod } from '../lib/sector-flow-shared.js';
import {
  formatMarketCapDisplay,
  type RankedSectorHoldingRow,
  type SectorHoldingsPeriodSummary,
  type SectorHoldingsValuationSummary,
} from '../lib/sector-holdings-shared.js';
import {
  PerTermPopoverPortal,
  PerTermTrigger,
  usePerTermPopover,
} from './PerTermPopover.js';
import {
  formatCompactPePair,
  SectorKpiValuationLine,
  SectorPeStatValue,
  SectorReportBadge,
  SectorStatButtonCell,
  SectorStaticThirdCol,
} from './SectorBoardStatCells.tsx';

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

  const renderStatCell = (
    kind: 'gain' | 'loss' | 'low-pe' | 'high-pe',
    heading: string,
    row: RankedSectorHoldingRow | null,
    isFirst: boolean,
    ariaValue: string | null,
    valueNode: ReactNode,
  ) => (
    <SectorStatButtonCell
      kind={kind}
      heading={heading}
      position={isFirst ? 'first' : 'middle'}
      ticker={row?.ticker ?? null}
      tickerDataAttr="data-holding-stat-ticker"
      displayName={row?.legendLabel ?? null}
      ariaLabel={row && ariaValue ? `${heading} ${row.label} ${ariaValue} 상세 보기` : null}
      valueNode={valueNode}
      isSelected={Boolean(row && selectedHoldingTicker === row.ticker)}
      isHovered={Boolean(row && hoveredHoldingTicker === row.ticker)}
      onClick={() => row && onToggleHolding(row.ticker)}
      onPointerEnter={() => row && onSetHoveredHoldingTicker(row.ticker, 'pointer')}
      onPointerLeave={() => onSetHoveredHoldingTicker(null, 'pointer')}
      onFocus={() => row && onSetHoveredHoldingTicker(row.ticker, 'focus')}
      onBlur={() => onSetHoveredHoldingTicker(null, 'focus')}
    />
  );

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
    return renderStatCell(
      kind,
      heading,
      row,
      isFirst,
      val ? formatCompactPePair(val) : null,
      <SectorPeStatValue kind={kind} valuation={val} />,
    );
  };

  const renderKpiContent = () => {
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
            <SectorReportBadge count={sectorRow.reportCount} extraClass="text-[11.5px]" />
          </div>

          <div className="flex items-baseline justify-between gap-2 whitespace-nowrap leading-none">
            {statusNote}
          </div>
        </>
      );
    }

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

        <SectorKpiValuationLine
          trl={sectorRow.valuation?.trailingPeDisplay ?? null}
          fwd={sectorRow.valuation?.forwardPeDisplay ?? null}
          popover={perPopover}
          reportCount={sectorRow.reportCount}
          fallbackNode={
            periodSummary ? (
              <span>
                <span className="text-[var(--semantic-pressure)]">
                  상승 <span className="tabular-num font-bold">{periodSummary.upCount}</span>
                </span>
                {' · '}
                <span className="text-[var(--sector-cobalt)]">
                  하락 <span className="tabular-num font-bold">{periodSummary.downCount}</span>
                </span>
              </span>
            ) : undefined
          }
        />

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
            <SectorStaticThirdCol
              kind="avg-pe"
              heading="종목 평균"
              primaryNode={
                hasValuation &&
                valuationSummary &&
                (valuationSummary.avgTrailingPeDisplay || valuationSummary.avgForwardPeDisplay) ? (
                  <span className="tabular-num text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
                    {valuationSummary.avgTrailingPeDisplay
                      ? `TTM ${valuationSummary.avgTrailingPeDisplay}`
                      : `FWD ${valuationSummary.avgForwardPeDisplay}`}
                  </span>
                ) : null
              }
              secondaryNode={
                hasValuation &&
                valuationSummary?.avgTrailingPeDisplay &&
                valuationSummary?.avgForwardPeDisplay ? (
                  <span className="tabular-num text-[11px] font-medium leading-[1.3] text-[var(--ink-muted)]">
                    FWD {valuationSummary.avgForwardPeDisplay}
                  </span>
                ) : null
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 @[320px]:grid-cols-3">
            {renderMoverStatCell('gain', '상승 1위', topGainer, true)}
            {renderMoverStatCell('loss', '하락 1위', topLoser, false)}
            <SectorStaticThirdCol
              kind="breadth"
              heading="상승·하락"
              primaryNode={
                hasLiveHoldings && periodSummary ? (
                  <span className="text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] text-[var(--ink-primary)] @[440px]:text-[15px]">
                    <span className="text-[var(--semantic-pressure)]">
                      상승 <span className="tabular-num">{periodSummary.upCount}</span>
                    </span>
                    <span className="text-[var(--ink-muted)]"> · </span>
                    <span className="text-[var(--sector-cobalt)]">
                      하락 <span className="tabular-num">{periodSummary.downCount}</span>
                    </span>
                  </span>
                ) : null
              }
              secondaryNode={
                hasLiveHoldings && periodSummary ? (
                  <span
                    className={`tabular-num text-[11px] font-semibold leading-[1.3] ${directionTextClass(periodSummary.direction)}`}
                  >
                    평균 {periodSummary.avgReturnDisplay}
                  </span>
                ) : null
              }
            />
          </div>
        )}
      </div>
      <PerTermPopoverPortal popover={perPopover} />
    </>
  );
}
