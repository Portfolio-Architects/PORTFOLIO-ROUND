import { directionTextClass, formatPeNumber } from '../lib/sector-bubble-layout.js';
import {
  formatMarketCapDisplay,
  type RankedSectorHoldingRow,
} from '../lib/sector-holdings-shared.js';

export interface SectorHoldingsLegendProps {
  viewMode: 'flow' | 'per';
  hasLiveHoldings: boolean;
  hasValuation: boolean;
  rankedRows: readonly RankedSectorHoldingRow[];
  maxPrimaryPe: number;
  usdKrwRate: number | null;
  selectedHoldingTicker: string | null;
  hoveredHoldingTicker: string | null;
  onSetHoveredHoldingTicker: (ticker: string | null, source?: 'pointer' | 'focus') => void;
  onToggleHolding: (ticker: string) => void;
}

export function SectorHoldingsLegend({
  viewMode,
  hasLiveHoldings,
  hasValuation,
  rankedRows,
  maxPrimaryPe,
  usdKrwRate,
  selectedHoldingTicker,
  hoveredHoldingTicker,
  onSetHoveredHoldingTicker,
  onToggleHolding,
}: SectorHoldingsLegendProps) {
  const isPerMode = viewMode === 'per';
  const activeTicker = hoveredHoldingTicker ?? selectedHoldingTicker;

  const maxMarketCap = rankedRows.reduce((max, row) => {
    const cap =
      typeof row.marketCap === 'number' && Number.isFinite(row.marketCap) && row.marketCap > 0
        ? row.marketCap
        : 0;
    return cap > max ? cap : max;
  }, 0);

  return (
    <div
      data-testid="sector-holdings-legend"
      className="hidden min-w-0 flex-col @[480px]:flex @[480px]:min-h-[364px]"
    >
      <div className="mb-1.5 flex items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] px-1 pb-2 text-[10.5px] @[590px]:px-1.5 @[590px]:text-[11px]">
        <span className="font-bold text-[var(--ink-primary)]">
          {isPerMode ? '종목별 PER' : '대표종목 시총'}
        </span>
        <span className="font-medium text-[var(--ink-muted)]">
          {isPerMode ? 'TTM · FWD' : '시총 · 등락'}
        </span>
      </div>

      <div className="flex flex-col">
        {rankedRows.map((row) => {
          const isSelected = selectedHoldingTicker === row.ticker;
          const isHovered = hoveredHoldingTicker === row.ticker;
          const isFocused = isSelected || isHovered;
          const isDimmed = activeTicker !== null && !isFocused;

          const capDisplay = formatMarketCapDisplay(row.marketCap, usdKrwRate);
          const trlNum = formatPeNumber(row.valuation?.trailingPe ?? null);
          const fwdNum = formatPeNumber(row.valuation?.forwardPe ?? null);
          const primaryPe = row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null;

          const barPct = isPerMode
            ? hasValuation && primaryPe !== null && maxPrimaryPe > 0
              ? Math.max(4, Math.min(100, (primaryPe / maxPrimaryPe) * 100))
              : 0
            : hasLiveHoldings &&
                typeof row.marketCap === 'number' &&
                row.marketCap > 0 &&
                maxMarketCap > 0
              ? Math.max(4, Math.min(100, (row.marketCap / maxMarketCap) * 100))
              : 0;

          const barColor = isFocused
            ? 'var(--brand-coral)'
            : isPerMode
              ? 'var(--ink-primary)'
              : row.metrics?.direction === 'up'
                ? 'var(--semantic-pressure)'
                : row.metrics?.direction === 'down'
                  ? 'var(--sector-cobalt)'
                  : 'var(--ink-secondary)';

          return (
            <button
              key={row.ticker}
              type="button"
              data-holding-legend-ticker={row.ticker}
              aria-pressed={isSelected}
              onClick={() => onToggleHolding(row.ticker)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') onSetHoveredHoldingTicker(row.ticker, 'pointer');
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') onSetHoveredHoldingTicker(null, 'pointer');
              }}
              onFocus={() => onSetHoveredHoldingTicker(row.ticker, 'focus')}
              onBlur={() => onSetHoveredHoldingTicker(null, 'focus')}
              className={`round-hairline-cell group flex w-full cursor-pointer flex-col gap-1.5 px-1 py-1.5 text-left transition-opacity duration-150 @[590px]:px-1.5 ${
                isSelected ? 'bg-[var(--surface-content)]' : ''
              } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
            >
              <div className="flex items-baseline justify-between gap-1.5 text-[11.5px] leading-[1.3] @[590px]:gap-2 @[590px]:text-[12px]">
                <span
                  className={`truncate transition-colors duration-150 ${
                    isFocused
                      ? 'font-bold text-[var(--accent-ink)]'
                      : 'font-semibold text-[var(--ink-primary)]'
                  }`}
                >
                  {row.legendLabel}
                </span>

                {isPerMode ? (
                  <span className="tabular-num flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[11px] @[590px]:gap-2 @[590px]:text-[11.5px]">
                    <span className="font-bold text-[var(--ink-primary)]">
                      {trlNum ? `${trlNum}배` : '--'}
                    </span>
                    <span className="min-w-[54px] text-right font-medium text-[var(--ink-muted)] @[590px]:min-w-[58px]">
                      {fwdNum ? `FWD ${fwdNum}` : '--'}
                    </span>
                  </span>
                ) : (
                  <span className="tabular-num flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[11px] @[590px]:gap-2 @[590px]:text-[11.5px]">
                    <span className="font-medium text-[var(--ink-secondary)]">
                      {capDisplay ?? '--'}
                    </span>
                    <span
                      className={`min-w-[52px] text-right font-bold @[590px]:min-w-[56px] ${
                        row.metrics
                          ? directionTextClass(row.metrics.direction)
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {row.metrics ? row.metrics.returnDisplay : '--'}
                    </span>
                  </span>
                )}
              </div>

              <div className="relative h-[2px] w-full bg-[var(--border-hairline)]">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${barPct.toFixed(1)}%`,
                    backgroundColor: barColor,
                    opacity: isFocused ? 1 : 0.72,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
