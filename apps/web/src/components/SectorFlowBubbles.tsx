import type { SectorCode } from '@second-order/shared/client';
import {
  formatBubbleSectorLabel,
  formatValuationBubbleSubLabel,
  resolveSectorBubbleTone,
  resolveValuationBubbleTone,
  toneCssVars,
  type BubbleLayoutNode,
  type RankedSectorBubbleRow,
  type SectorBubbleToneLevel,
} from '../lib/sector-bubble-layout.js';
import type { FormattedVolumeParts } from '../lib/sector-flow-shared.js';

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

        const rowPrimaryPe = row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null;
        const rowPrimaryPeDisplay =
          row.valuation?.trailingPeDisplay ?? row.valuation?.forwardPeDisplay ?? '--';
        const rowSubPeLabel =
          row.valuation?.trailingPe !== null && row.valuation?.trailingPe !== undefined
            ? formatValuationBubbleSubLabel(row.valuation?.forwardPe)
            : row.valuation?.forwardPe !== null && row.valuation?.forwardPe !== undefined
              ? 'FWD'
              : null;

        const hasBubbleData = isPerMode ? hasValuation : hasLiveFlow;
        const tone: SectorBubbleToneLevel = isPerMode
          ? hasValuation
            ? resolveValuationBubbleTone(rowPrimaryPe, primaryValuationAvg)
            : 'flat'
          : hasLiveFlow && row.metrics
            ? resolveSectorBubbleTone(row.metrics.returnPct, row.metrics.direction)
            : 'flat';
        const colors = toneCssVars(tone);
        const bubbleVol = row.metrics
          ? formatVolume(row.metrics.dollarVolume, row.metrics.dollarVolumeDisplay)
          : null;
        const displayLabel = formatBubbleSectorLabel(row.label, node.r);
        const mainLineText = isPerMode
          ? rowPrimaryPeDisplay
          : row.metrics
            ? row.metrics.returnDisplay
            : '--';
        const subLineText = isPerMode ? rowSubPeLabel : bubbleVol?.text ?? null;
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

        const peSummaryParts: string[] = [];
        if (row.valuation?.trailingPeDisplay) {
          peSummaryParts.push(`TTM PER ${row.valuation.trailingPeDisplay}`);
        }
        if (row.valuation?.forwardPeDisplay) {
          peSummaryParts.push(`FWD PER ${row.valuation.forwardPeDisplay}`);
        }
        const peSummaryText = peSummaryParts.join(', ');

        const ariaText = isPerMode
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

        return (
          <g
            key={row.ticker}
            transform={`translate(${node.x} ${node.y})`}
            opacity={!hasBubbleData ? 0.55 : isDimmed ? 0.34 : 1}
            data-donut-slice={row.sectorCode}
            data-donut-ticker={row.ticker}
            data-sector-count={row.reportCount}
            data-dollar-volume={row.metrics?.dollarVolume ?? 0}
            data-return-pct={row.metrics?.returnPct ?? 0}
            data-forward-pe={row.valuation?.forwardPe ?? ''}
            data-trailing-pe={row.valuation?.trailingPe ?? ''}
            data-bubble-tone={tone}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            aria-label={ariaText}
            onClick={() => onToggleRow(row.ticker, row.sectorCode)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggleRow(row.ticker, row.sectorCode);
              }
            }}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') onSetHoveredTicker(row.ticker);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') onSetHoveredTicker(null);
            }}
            onFocus={() => onSetHoveredTicker(row.ticker)}
            onBlur={() => onSetHoveredTicker(null)}
            className="sector-bubble-group focus:outline-none"
          >
            <title>
              {`${row.label} (${row.ticker}) · ${row.topHoldings}${
                bubbleVol ? ` · ${bubbleVol.text}` : ''
              }${row.metrics ? ` · ${row.metrics.returnDisplay}` : ''}${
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

            {/* Subtle coral indicator dot when editorial notes exist for this sector */}
            {row.reportCount > 0 && (
              <circle
                cx={0}
                cy={-node.r + 7}
                r={2.2}
                fill={tone === 'up3' || tone === 'dn3' ? '#ffffff' : 'var(--brand-coral)'}
                opacity={tone === 'up3' || tone === 'dn3' ? 0.85 : 0.9}
              />
            )}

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
              y={showSubLine ? 1 : 8}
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
