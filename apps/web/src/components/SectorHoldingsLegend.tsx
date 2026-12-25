import {
  formatMarketCapDisplay,
  type RankedSectorHoldingRow,
} from '../lib/sector-holdings-shared.js';
import { ProportionLegendList } from './ProportionLegendList.tsx';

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
  const maxMarketCap = rankedRows.reduce((max, row) => {
    const cap =
      typeof row.marketCap === 'number' && Number.isFinite(row.marketCap) && row.marketCap > 0
        ? row.marketCap
        : 0;
    return cap > max ? cap : max;
  }, 0);

  return (
    <ProportionLegendList
      testId="sector-holdings-legend"
      heading={isPerMode ? '종목별 PER' : '대표종목 시총'}
      subHeading={isPerMode ? 'TTM · FWD' : '시총 · 등락'}
      isPerMode={isPerMode}
      selectedTicker={selectedHoldingTicker}
      hoveredTicker={hoveredHoldingTicker}
      fwdWidthClass="min-w-[54px] @[590px]:min-w-[58px]"
      returnWidthClass="min-w-[52px] @[590px]:min-w-[56px]"
      items={rankedRows.map((row) => {
        const capDisplay = formatMarketCapDisplay(row.marketCap, usdKrwRate);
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

        return {
          ticker: row.ticker,
          label: row.legendLabel,
          barPct,
          direction: row.metrics?.direction ?? null,
          flowMetricText: capDisplay ?? '--',
          returnDisplay: row.metrics ? row.metrics.returnDisplay : '--',
          trailingPe: row.valuation?.trailingPe ?? null,
          forwardPe: row.valuation?.forwardPe ?? null,
          dataAttrName: 'data-holding-legend-ticker',
          onToggle: () => onToggleHolding(row.ticker),
          onPointerEnter: () => onSetHoveredHoldingTicker(row.ticker, 'pointer'),
          onPointerLeave: () => onSetHoveredHoldingTicker(null, 'pointer'),
          onFocus: () => onSetHoveredHoldingTicker(row.ticker, 'focus'),
          onBlur: () => onSetHoveredHoldingTicker(null, 'focus'),
        };
      })}
    />
  );
}
