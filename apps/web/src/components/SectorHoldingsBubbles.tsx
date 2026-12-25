import {
  computeCircularBubbleLayout,
  resolveValuationBubbleTone,
  type BubbleLayoutNode,
  type SectorBubbleToneLevel,
} from '../lib/sector-bubble-layout.js';
import type { SectorFlowPeriod } from '../lib/sector-flow-shared.js';
import {
  formatBubbleHoldingLabel,
  formatMarketCapDisplay,
  resolveHoldingBubbleTone,
  type RankedSectorHoldingRow,
} from '../lib/sector-holdings-shared.js';
import { CircularBubbleItem, resolveBubblePeDisplay } from './CircularBubbleItem.tsx';

const LOADING_PLACEHOLDER_NODES = computeCircularBubbleLayout(
  [3.4, 2.8, 2.2, 1.9, 1.6, 1.4, 1.3, 1.2].map((weight, idx) => ({ id: `p${idx}`, weight })),
  { minR: 31, maxR: 52 },
);

export interface SectorHoldingsBubblesProps {
  sectorTicker: string;
  viewMode: 'flow' | 'per';
  marketPeriod: SectorFlowPeriod;
  rankedRows: readonly RankedSectorHoldingRow[];
  bubbleLayout: ReadonlyMap<string, BubbleLayoutNode>;
  hasLiveHoldings: boolean;
  hasValuation: boolean;
  primaryValuationAvg: number | null;
  usdKrwRate: number | null;
  selectedHoldingTicker: string | null;
  hoveredHoldingTicker: string | null;
  onSetHoveredHoldingTicker: (ticker: string | null, source?: 'pointer' | 'focus') => void;
  onToggleHolding: (ticker: string) => void;
}

export function SectorHoldingsBubbles({
  sectorTicker,
  viewMode,
  marketPeriod,
  rankedRows,
  bubbleLayout,
  hasLiveHoldings,
  hasValuation,
  primaryValuationAvg,
  usdKrwRate,
  selectedHoldingTicker,
  hoveredHoldingTicker,
  onSetHoveredHoldingTicker,
  onToggleHolding,
}: SectorHoldingsBubblesProps) {
  const isPerMode = viewMode === 'per';
  const activeTicker = hoveredHoldingTicker ?? selectedHoldingTicker;

  return (
    <g
      key={`holdings-${sectorTicker}`}
      data-testid="sector-holdings-bubbles"
      data-holdings-sector={sectorTicker}
      className="sector-drilldown-enter"
    >
      {rankedRows.length === 0
        ? LOADING_PLACEHOLDER_NODES.map((node) => (
            <circle
              key={node.id}
              cx={node.x}
              cy={node.y}
              r={node.r}
              fill="var(--hm-flat-bg)"
              stroke="var(--hm-flat-stroke)"
              strokeWidth="1"
              opacity="0.52"
            />
          ))
        : rankedRows.map((row) => {
            const node = bubbleLayout.get(row.ticker);
            if (!node) return null;

            const isSelected = selectedHoldingTicker === row.ticker;
            const isHovered = hoveredHoldingTicker === row.ticker;
            const isFocused = isSelected || isHovered;
            const isDimmed = activeTicker !== null && !isFocused;

            const { primaryPe, primaryPeDisplay, subPeLabel, peSummaryText } =
              resolveBubblePeDisplay(row.valuation);
            const hasBubbleData = isPerMode ? hasValuation : hasLiveHoldings;
            const tone: SectorBubbleToneLevel = isPerMode
              ? hasValuation
                ? resolveValuationBubbleTone(primaryPe, primaryValuationAvg)
                : 'flat'
              : hasLiveHoldings && row.metrics
                ? resolveHoldingBubbleTone(
                    row.metrics.returnPct,
                    row.metrics.direction,
                    marketPeriod,
                  )
                : 'flat';

            const capDisplay = formatMarketCapDisplay(row.marketCap, usdKrwRate);
            const displayLabel = formatBubbleHoldingLabel(row, node.r);
            const mainLineText = isPerMode
              ? primaryPeDisplay
              : row.metrics
                ? row.metrics.returnDisplay
                : '--';
            const subLineText = isPerMode ? subPeLabel : capDisplay;
            const showSubLine = isPerMode
              ? Boolean(hasValuation && subLineText && node.r >= 30)
              : Boolean(hasLiveHoldings && subLineText && node.r >= 35);

            const baseNameFont =
              node.r >= 46
                ? 12
                : node.r >= 38
                  ? 11
                  : node.r >= 33
                    ? 10.4
                    : node.r >= 30
                      ? 9.8
                      : 9.2;
            const nameFontSize =
              (displayLabel.length >= 6 && node.r < 42) || (displayLabel.length >= 5 && node.r < 34)
                ? Math.max(9.0, baseNameFont - 0.8)
                : baseNameFont;
            const baseRetFont =
              node.r >= 46
                ? 14.2
                : node.r >= 38
                  ? 13
                  : node.r >= 33
                    ? 11.8
                    : node.r >= 30
                      ? 10.8
                      : 10.0;
            const retFontSize =
              mainLineText.length >= 7 && node.r < 35
                ? Math.max(9.4, baseRetFont - 1.1)
                : mainLineText.length >= 6 && node.r < 31
                  ? Math.max(9.6, baseRetFont - 0.8)
                  : baseRetFont;
            const baseSubFont = node.r >= 46 ? 10.4 : node.r >= 38 ? 9.6 : 9;
            const subFontSize =
              subLineText && subLineText.length >= 8 && node.r < 38
                ? Math.max(8.4, baseSubFont - 0.8)
                : baseSubFont;
            const nameY = showSubLine ? (node.r >= 35 ? -15 : -13.5) : -7.5;
            const mainY = showSubLine ? 1 : node.r < 31 ? 7 : 8;
            const subY = node.r >= 35 ? 16.5 : 14.5;

            const ariaLabel = isPerMode
              ? `${row.label} ${row.ticker} ${peSummaryText || 'PER 정보 없음'} 상세 보기`
              : `${row.label} ${row.ticker} 현재가 ${row.item?.priceDisplay ?? '-'}, 수익률 ${
                  row.metrics?.returnDisplay ?? '-'
                }${capDisplay ? `, 시가총액 ${capDisplay}` : ''}${
                  peSummaryText ? `, ${peSummaryText}` : ''
                } 상세 보기`;

            const titleText = `${row.label} (${row.ticker})${row.item ? ` · ${row.item.priceDisplay}` : ''}${
              row.metrics ? ` · ${row.metrics.returnDisplay}` : ''
            }${capDisplay ? ` · 시총 ${capDisplay}` : ''}${
              peSummaryText ? ` · ${peSummaryText}` : ''
            }`;

            return (
              <CircularBubbleItem
                key={row.ticker}
                node={node}
                tone={tone}
                opacity={!hasBubbleData ? 0.58 : isDimmed ? 0.34 : 1}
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
                mainY={mainY}
                subY={subY}
                dataAttrs={{
                  'data-holding-ticker': row.ticker,
                  'data-market-cap': row.marketCap ?? 0,
                  'data-return-pct': row.metrics?.returnPct ?? 0,
                  'data-forward-pe': row.valuation?.forwardPe ?? '',
                  'data-trailing-pe': row.valuation?.trailingPe ?? '',
                }}
                onActivate={() => onToggleHolding(row.ticker)}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') onSetHoveredHoldingTicker(row.ticker, 'pointer');
                }}
                onPointerMove={(e) => {
                  if (e.pointerType === 'mouse') onSetHoveredHoldingTicker(row.ticker, 'pointer');
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') onSetHoveredHoldingTicker(null, 'pointer');
                }}
                onFocus={() => onSetHoveredHoldingTicker(row.ticker, 'focus')}
                onBlur={() => onSetHoveredHoldingTicker(null, 'focus')}
              />
            );
          })}
    </g>
  );
}
