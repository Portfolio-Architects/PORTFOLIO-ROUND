import {
  formatValuationBubbleSubLabel,
  resolveValuationBubbleTone,
  toneCssVars,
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
      {rankedRows.map((row) => {
        const node = bubbleLayout.get(row.ticker);
        if (!node) return null;

        const isSelected = selectedHoldingTicker === row.ticker;
        const isHovered = hoveredHoldingTicker === row.ticker;
        const isFocused = isSelected || isHovered;
        const isDimmed = activeTicker !== null && !isFocused;

        const rowPrimaryPe = row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null;
        const rowPrimaryPeDisplay =
          row.valuation?.trailingPeDisplay ?? row.valuation?.forwardPeDisplay ?? '--';
        const rowSubPeLabel =
          row.valuation?.trailingPe !== null && row.valuation?.trailingPe !== undefined
            ? formatValuationBubbleSubLabel(row.valuation?.forwardPe)
            : row.valuation?.forwardPe !== null && row.valuation?.forwardPe !== undefined
              ? 'FWD'
              : null;

        const hasBubbleData = isPerMode ? hasValuation : hasLiveHoldings;
        const tone: SectorBubbleToneLevel = isPerMode
          ? hasValuation
            ? resolveValuationBubbleTone(rowPrimaryPe, primaryValuationAvg)
            : 'flat'
          : hasLiveHoldings && row.metrics
            ? resolveHoldingBubbleTone(row.metrics.returnPct, row.metrics.direction, marketPeriod)
            : 'flat';
        const colors = toneCssVars(tone);

        const capDisplay = formatMarketCapDisplay(row.marketCap, usdKrwRate);
        const displayLabel = formatBubbleHoldingLabel(row, node.r);
        const mainLineText = isPerMode
          ? rowPrimaryPeDisplay
          : row.metrics
            ? row.metrics.returnDisplay
            : '--';
        const subLineText = isPerMode ? rowSubPeLabel : capDisplay;
        const showSubLine = isPerMode
          ? Boolean(hasValuation && subLineText && node.r >= 30)
          : Boolean(hasLiveHoldings && subLineText && node.r >= 35);

        const baseNameFont =
          node.r >= 46 ? 12 : node.r >= 38 ? 11 : node.r >= 33 ? 10.4 : node.r >= 30 ? 9.8 : 9.2;
        const nameFontSize =
          (displayLabel.length >= 6 && node.r < 42) || (displayLabel.length >= 5 && node.r < 34)
            ? Math.max(9.0, baseNameFont - 0.8)
            : baseNameFont;
        const baseRetFont =
          node.r >= 46 ? 14.2 : node.r >= 38 ? 13 : node.r >= 33 ? 11.8 : node.r >= 30 ? 10.8 : 10.0;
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

        const peSummaryParts: string[] = [];
        if (row.valuation?.trailingPeDisplay) {
          peSummaryParts.push(`TTM PER ${row.valuation.trailingPeDisplay}`);
        }
        if (row.valuation?.forwardPeDisplay) {
          peSummaryParts.push(`FWD PER ${row.valuation.forwardPeDisplay}`);
        }
        const peSummaryText = peSummaryParts.join(', ');

        const ariaText = isPerMode
          ? `${row.label} ${row.ticker} ${peSummaryText || 'PER 정보 없음'} 상세 보기`
          : `${row.label} ${row.ticker} 현재가 ${row.item?.priceDisplay ?? '-'}, 수익률 ${
              row.metrics?.returnDisplay ?? '-'
            }${capDisplay ? `, 시가총액 ${capDisplay}` : ''}${
              peSummaryText ? `, ${peSummaryText}` : ''
            } 상세 보기`;

        return (
          <g
            key={row.ticker}
            transform={`translate(${node.x} ${node.y})`}
            opacity={!hasBubbleData ? 0.58 : isDimmed ? 0.34 : 1}
            data-holding-ticker={row.ticker}
            data-market-cap={row.marketCap ?? 0}
            data-return-pct={row.metrics?.returnPct ?? 0}
            data-forward-pe={row.valuation?.forwardPe ?? ''}
            data-trailing-pe={row.valuation?.trailingPe ?? ''}
            data-bubble-tone={tone}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            aria-label={ariaText}
            onClick={() => onToggleHolding(row.ticker)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggleHolding(row.ticker);
              }
            }}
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
            className="sector-bubble-group focus:outline-none"
          >
            <title>
              {`${row.label} (${row.ticker})${row.item ? ` · ${row.item.priceDisplay}` : ''}${
                row.metrics ? ` · ${row.metrics.returnDisplay}` : ''
              }${capDisplay ? ` · 시총 ${capDisplay}` : ''}${
                peSummaryText ? ` · ${peSummaryText}` : ''
              }`}
            </title>

            <circle
              r={node.r + 4}
              fill="none"
              stroke="var(--accent-ink)"
              strokeWidth="2.2"
              opacity="0"
              className="sector-bubble-focus-ring pointer-events-none"
            />

            {isFocused && (
              <circle
                r={node.r + 2.5}
                fill="none"
                stroke="var(--ink-primary)"
                strokeWidth="1.5"
                opacity="0.32"
              />
            )}

            <circle
              r={node.r}
              fill={colors.bg}
              stroke={colors.stroke}
              strokeWidth={isFocused ? 1.8 : 1}
            />

            <text
              y={nameY}
              textAnchor="middle"
              dominantBaseline="central"
              fill={colors.name}
              fontSize={nameFontSize}
              fontWeight="700"
              letterSpacing="-0.025em"
              className="pointer-events-none select-none"
            >
              {displayLabel}
            </text>

            <text
              y={mainY}
              textAnchor="middle"
              dominantBaseline="central"
              fill={colors.fg}
              fontSize={retFontSize}
              fontWeight="800"
              letterSpacing="-0.02em"
              className="tabular-num pointer-events-none select-none"
            >
              {mainLineText}
            </text>

            {showSubLine && subLineText && (
              <text
                y={subY}
                textAnchor="middle"
                dominantBaseline="central"
                fill={colors.sub}
                fontSize={subFontSize}
                fontWeight="600"
                letterSpacing="-0.015em"
                className="tabular-num pointer-events-none select-none"
              >
                {subLineText}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
