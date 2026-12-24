import type { SectorCode } from '@second-order/shared/client';
import {
  directionTextClass,
  formatPeNumber,
  type RankedSectorBubbleRow,
} from '../lib/sector-bubble-layout.js';
import type { FormattedVolumeParts } from '../lib/sector-flow-shared.js';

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
  const activeTicker = hoveredTicker ?? selectedTicker;

  const maxSharePct = rankedRows.reduce((max, row) => {
    const share = row.metrics?.sharePct ?? 0;
    return Number.isFinite(share) && share > max ? share : max;
  }, 0);

  return (
    <div
      data-testid="sector-flow-legend"
      className="hidden min-w-0 flex-col @[480px]:flex @[480px]:min-h-[364px]"
    >
      {/* Extensible Legend Header Row (room for additional legend tabs) */}
      <div className="mb-1.5 flex items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] px-1 pb-2 text-[10.5px] @[590px]:px-1.5 @[590px]:text-[11px]">
        <div className="flex items-baseline gap-2.5">
          <span className="font-bold text-[var(--ink-primary)]">
            {isPerMode ? '섹터별 PER' : '섹터별 비중'}
          </span>
        </div>
        <span className="font-medium text-[var(--ink-muted)]">
          {isPerMode ? 'TTM · FWD' : '거래대금 · 등락'}
        </span>
      </div>

      {/* 9 Compact Hairline Proportion Rows synced bidirectionally with bubbles */}
      <div className="flex flex-col">
        {rankedRows.map((row) => {
          const isSelected = selectedTicker === row.ticker;
          const isHovered = hoveredTicker === row.ticker;
          const isFocused = isSelected || isHovered;
          const isDimmed = activeTicker !== null && !isFocused;

          const vol = row.metrics
            ? formatVolume(row.metrics.dollarVolume, row.metrics.dollarVolumeDisplay)
            : null;
          const trlNum = formatPeNumber(row.valuation?.trailingPe ?? null);
          const fwdNum = formatPeNumber(row.valuation?.forwardPe ?? null);
          const primaryPe = row.valuation?.trailingPe ?? row.valuation?.forwardPe ?? null;

          const barPct = isPerMode
            ? hasValuation && primaryPe !== null && maxPrimaryPe > 0
              ? Math.max(4, Math.min(100, (primaryPe / maxPrimaryPe) * 100))
              : 0
            : hasLiveFlow && row.metrics && maxSharePct > 0
              ? Math.max(4, Math.min(100, (row.metrics.sharePct / maxSharePct) * 100))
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
              data-legend-ticker={row.ticker}
              aria-pressed={isSelected}
              onClick={() => onToggleRow(row.ticker, row.sectorCode)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') onSetHoveredTicker(row.ticker);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') onSetHoveredTicker(null);
              }}
              onFocus={() => onSetHoveredTicker(row.ticker)}
              onBlur={() => onSetHoveredTicker(null)}
              className={`round-hairline-cell group flex w-full cursor-pointer flex-col gap-1.5 px-1 py-1.5 text-left transition-opacity duration-150 @[590px]:px-1.5 ${
                isSelected ? 'bg-[var(--surface-content)]' : ''
              } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
            >
              <div className="flex items-baseline justify-between gap-1.5 text-[11.5px] leading-[1.3] @[590px]:gap-2 @[590px]:text-[12px]">
                <span className="flex min-w-0 items-center gap-1 @[590px]:gap-1.5">
                  <span
                    className={`truncate transition-colors duration-150 ${
                      isFocused
                        ? 'font-bold text-[var(--accent-ink)]'
                        : 'font-semibold text-[var(--ink-primary)]'
                    }`}
                  >
                    {row.label}
                  </span>
                  {row.reportCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-coral)]"
                    />
                  )}
                </span>

                {isPerMode ? (
                  <span className="tabular-num flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[11px] @[590px]:gap-2 @[590px]:text-[11.5px]">
                    <span className="font-bold text-[var(--ink-primary)]">
                      {trlNum ? `${trlNum}배` : '--'}
                    </span>
                    <span className="w-[48px] text-right font-medium text-[var(--ink-muted)] @[590px]:w-[54px]">
                      {fwdNum ? `FWD ${fwdNum}` : '--'}
                    </span>
                  </span>
                ) : (
                  <span className="tabular-num flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[11px] @[590px]:gap-2 @[590px]:text-[11.5px]">
                    <span className="font-medium text-[var(--ink-secondary)]">
                      {vol ? vol.text : '--'}
                    </span>
                    <span
                      className={`w-[48px] text-right font-bold @[590px]:w-[52px] ${
                        row.metrics ? directionTextClass(row.metrics.direction) : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {row.metrics ? row.metrics.returnDisplay : '--'}
                    </span>
                  </span>
                )}
              </div>

              {/* Ultra-thin 1.5px proportion fill riding directly on the 1px hairline track */}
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
