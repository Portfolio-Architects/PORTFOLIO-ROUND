import type { SectorCode } from '@second-order/shared/client';
import {
  formatBubbleSectorLabel,
  resolveSectorBubbleTone,
  resolveValuationBubbleTone,
  type BubbleLayoutNode,
  type RankedSectorBubbleRow,
  type SectorBubbleToneLevel,
} from '../lib/sector-bubble-layout.js';
import type { FormattedVolumeParts } from '../lib/sector-flow-shared.js';
import { CircularBubbleItem, resolveBubblePeDisplay } from './CircularBubbleItem.tsx';

export interface SectorFlowBubblesProps {
  viewMode: 'flow' | 'per';
  rankedRows: readonly RankedSectorBubbleRow[];
  bubbleLayout: ReadonlyMap<string, BubbleLayoutNode>;
  hasLiveFlow: boolean;
  hasValuation: boolean;
  primaryValuationAvg: number | null;
  usdKrwRate: number | null;
  selectedTicker: string | null;
  hoveredTicker: string | null;
  formatVolume: (usd: number, fallbackUsdDisplay: string) => FormattedVolumeParts;
  onSetHoveredTicker: (ticker: string | null) => void;
  onToggleRow: (ticker: string, sectorCode: SectorCode) => void;
}

export function SectorFlowBubbles({
  viewMode,
  rankedRows,
  bubbleLayout,
  hasLiveFlow,
  hasValuation,
  primaryValuationAvg,
  usdKrwRate,
  selectedTicker,
  hoveredTicker,
  formatVolume,
  onSetHoveredTicker,
  onToggleRow,
}: SectorFlowBubblesProps) {
  const isPerMode = viewMode === 'per';
  const activeTicker = hoveredTicker ?? selectedTicker;

  return (
    <g key="sectors-all" className="sector-drilldown-enter">
      {rankedRows.map((row) => {
        const node = bubbleLayout.get(row.ticker);
        if (!node) return null;

        const isSelected = selectedTicker === row.ticker;
        const isHovered = hoveredTicker === row.ticker;
        const isFocused = isSelected || isHovered;
        const isDimmed = activeTicker !== null && !isFocused;

        const { primaryPe, primaryPeDisplay, subPeLabel, peSummaryText } = resolveBubblePeDisplay(
          row.valuation,
        );
        const hasBubbleData = isPerMode ? hasValuation : hasLiveFlow;
        const tone: SectorBubbleToneLevel = isPerMode
          ? hasValuation
            ? resolveValuationBubbleTone(primaryPe, primaryValuationAvg)
            : 'flat'
          : hasLiveFlow && row.metrics
            ? resolveSectorBubbleTone(row.metrics.returnPct, row.metrics.direction)
            : 'flat';

        const bubbleVol = row.metrics
          ? formatVolume(row.metrics.dollarVolume, row.metrics.dollarVolumeDisplay)
          : null;
        const displayLabel = formatBubbleSectorLabel(row.label, node.r);
        const mainLineText = isPerMode
          ? primaryPeDisplay
          : row.metrics
            ? row.metrics.returnDisplay
            : '--';
        const subLineText = isPerMode ? subPeLabel : (bubbleVol?.text ?? null);
        const showSubLine = isPerMode
          ? Boolean(hasValuation && subLineText && node.r >= 30)
          : Boolean(hasLiveFlow && subLineText && node.r >= 38);
        const nameFontSize =
          node.r >= 46 ? 12 : node.r >= 38 ? 11 : node.r >= 33 ? 10.6 : 10.2;
        const retFontSize =
          node.r >= 46 ? 14.4 : node.r >= 38 ? 13.2 : node.r >= 33 ? 12.2 : 11.4;
        const subFontSize = node.r >= 46 ? 10.6 : node.r >= 38 ? 9.8 : 9.2;
        const nameY = showSubLine ? (node.r >= 35 ? -15 : -13.5) : -7.5;
        const subY = node.r >= 35 ? 16.5 : 14.5;

        const ariaLabel = isPerMode
          ? `${row.label} ${row.ticker} (${row.topHoldings}) ${peSummaryText || 'PER 정보 없음'} 대표종목 보기`
          : `${row.label} ${row.ticker} (${row.topHoldings}) 거래대금 ${
              row.metrics
                ? usdKrwRate && bubbleVol
                  ? `${bubbleVol.text} (${row.metrics.dollarVolumeDisplay})`
                  : row.metrics.dollarVolumeDisplay
                : '-'
            }, 비중 ${row.metrics ? `${row.metrics.sharePct.toFixed(1)}%` : '-'}, 수익률 ${
              row.metrics?.returnDisplay ?? '-'
            }${peSummaryText ? `, ${peSummaryText}` : ''} 대표종목 보기`;

        const titleText = `${row.label} (${row.ticker}) · ${row.topHoldings}${
          bubbleVol ? ` · ${bubbleVol.text}` : ''
        }${row.metrics ? ` · ${row.metrics.returnDisplay}` : ''}${
          peSummaryText ? ` · ${peSummaryText}` : ''
        }`;

        return (
          <CircularBubbleItem
            key={row.ticker}
            node={node}
            tone={tone}
            opacity={!hasBubbleData ? 0.55 : isDimmed ? 0.34 : 1}
            isSelected={isSelected}
            isFocused={isFocused}
            ariaLabel={ariaLabel}
            titleText={titleText}
            displayLabel={displayLabel}
            mainLineText={mainLineText}
            subLineText={subLineText}
            showSubLine={showSubLine}
            nameFontSize={nameFontSize}
            retFontSize={retFontSize}
            subFontSize={subFontSize}
            nameY={nameY}
            mainY={showSubLine ? 1 : 8}
            subY={subY}
            showReportDot={row.reportCount > 0}
            dataAttrs={{
              'data-donut-slice': row.sectorCode,
              'data-donut-ticker': row.ticker,
              'data-sector-count': row.reportCount,
              'data-dollar-volume': row.metrics?.dollarVolume ?? 0,
              'data-return-pct': row.metrics?.returnPct ?? 0,
              'data-forward-pe': row.valuation?.forwardPe ?? '',
              'data-trailing-pe': row.valuation?.trailingPe ?? '',
            }}
            onActivate={() => onToggleRow(row.ticker, row.sectorCode)}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') onSetHoveredTicker(row.ticker);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') onSetHoveredTicker(null);
            }}
            onFocus={() => onSetHoveredTicker(row.ticker)}
            onBlur={() => onSetHoveredTicker(null)}
          />
        );
      })}
    </g>
  );
}
