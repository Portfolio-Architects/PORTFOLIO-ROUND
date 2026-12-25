import type { SectorCode } from '@second-order/shared/client';
import type { RankedSectorBubbleRow } from '../lib/sector-bubble-layout.js';
import type { FormattedVolumeParts } from '../lib/sector-flow-shared.js';
import { ProportionLegendList } from './ProportionLegendList.tsx';

export interface SignatureDonutLegendProps {
  viewMode: 'flow' | 'per';
  hasLiveFlow: boolean;
  hasValuation: boolean;
  rankedRows: readonly RankedSectorBubbleRow[];
  maxPrimaryPe: number;
  selectedTicker: string | null;
  hoveredTicker: string | null;
  formatVolume: (usd: number, fallbackUsdDisplay: string) => FormattedVolumeParts;
  onSetHoveredTicker: (ticker: string | null) => void;
  onToggleRow: (ticker: string, sectorCode: SectorCode) => void;
}

export function SignatureDonutLegend({
  viewMode,
  hasLiveFlow,
  hasValuation,
  rankedRows,
  maxPrimaryPe,
  selectedTicker,
  hoveredTicker,
  formatVolume,
  onSetHoveredTicker,
  onToggleRow,
}: SignatureDonutLegendProps) {
  const isPerMode = viewMode === 'per';
  const maxSharePct = rankedRows.reduce((max, row) => {
    const share = row.metrics?.sharePct ?? 0;
    return Number.isFinite(share) && share > max ? share : max;
  }, 0);

  return (
    <ProportionLegendList
      testId="sector-flow-legend"
      heading={isPerMode ? '섹터별 PER' : '섹터별 비중'}
      subHeading={isPerMode ? 'TTM · FWD' : '거래대금 · 등락'}
      isPerMode={isPerMode}
      selectedTicker={selectedTicker}
      hoveredTicker={hoveredTicker}
      fwdWidthClass="w-[48px] @[590px]:w-[54px]"
      returnWidthClass="w-[48px] @[590px]:w-[52px]"
      items={rankedRows.map((row) => {
        const vol = row.metrics
          ? formatVolume(row.metrics.dollarVolume, row.metrics.dollarVolumeDisplay)
          : null;
        const primaryPe = row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null;
        const barPct = isPerMode
          ? hasValuation && primaryPe !== null && maxPrimaryPe > 0
            ? Math.max(4, Math.min(100, (primaryPe / maxPrimaryPe) * 100))
            : 0
          : hasLiveFlow && row.metrics && maxSharePct > 0
            ? Math.max(4, Math.min(100, (row.metrics.sharePct / maxSharePct) * 100))
            : 0;

        return {
          ticker: row.ticker,
          label: row.label,
          hasReportDot: row.reportCount > 0,
          barPct,
          direction: row.metrics?.direction ?? null,
          flowMetricText: vol ? vol.text : '--',
          returnDisplay: row.metrics ? row.metrics.returnDisplay : '--',
          trailingPe: row.valuation?.trailingPe ?? null,
          forwardPe: row.valuation?.forwardPe ?? null,
          dataAttrName: 'data-legend-ticker',
          onToggle: () => onToggleRow(row.ticker, row.sectorCode),
          onPointerEnter: () => onSetHoveredTicker(row.ticker),
          onPointerLeave: () => onSetHoveredTicker(null),
          onFocus: () => onSetHoveredTicker(row.ticker),
          onBlur: () => onSetHoveredTicker(null),
        };
      })}
    />
  );
}
