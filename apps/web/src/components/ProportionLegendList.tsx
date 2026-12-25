import { directionTextClass, formatPeNumber } from '../lib/sector-bubble-layout.js';
import type { SectorFlowDirection } from '../lib/sector-flow-shared.js';

export interface ProportionLegendItem {
  ticker: string;
  label: string;
  hasReportDot?: boolean;
  barPct: number;
  direction?: SectorFlowDirection | null;
  flowMetricText: string;
  returnDisplay: string;
  trailingPe: number | null;
  forwardPe: number | null;
  dataAttrName: 'data-legend-ticker' | 'data-holding-legend-ticker';
  onToggle: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
}

export interface ProportionLegendListProps {
  testId: string;
  heading: string;
  subHeading: string;
  isPerMode: boolean;
  selectedTicker: string | null;
  hoveredTicker: string | null;
  fwdWidthClass: string;
  returnWidthClass: string;
  items: readonly ProportionLegendItem[];
}

export function ProportionLegendList({
  testId,
  heading,
  subHeading,
  isPerMode,
  selectedTicker,
  hoveredTicker,
  fwdWidthClass,
  returnWidthClass,
  items,
}: ProportionLegendListProps) {
  const activeTicker = hoveredTicker ?? selectedTicker;

  return (
    <div
      data-testid={testId}
      className="hidden min-w-0 flex-col @[480px]:flex @[480px]:min-h-[364px]"
    >
      <div className="mb-1.5 flex items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] px-1 pb-2 text-[10.5px] @[590px]:px-1.5 @[590px]:text-[11px]">
        <span className="font-bold text-[var(--ink-primary)]">{heading}</span>
        <span className="font-medium text-[var(--ink-muted)]">{subHeading}</span>
      </div>

      <div className="flex flex-col">
        {items.map((item) => {
          const isSelected = selectedTicker === item.ticker;
          const isHovered = hoveredTicker === item.ticker;
          const isFocused = isSelected || isHovered;
          const isDimmed = activeTicker !== null && !isFocused;

          const trlNum = formatPeNumber(item.trailingPe);
          const fwdNum = formatPeNumber(item.forwardPe);

          const barColor = isFocused
            ? 'var(--brand-coral)'
            : isPerMode
              ? 'var(--ink-primary)'
              : item.direction === 'up'
                ? 'var(--semantic-pressure)'
                : item.direction === 'down'
                  ? 'var(--sector-cobalt)'
                  : 'var(--ink-secondary)';

          return (
            <button
              key={item.ticker}
              type="button"
              {...{ [item.dataAttrName]: item.ticker }}
              aria-pressed={isSelected}
              onClick={item.onToggle}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') item.onPointerEnter();
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') item.onPointerLeave();
              }}
              onFocus={item.onFocus}
              onBlur={item.onBlur}
              className={`round-hairline-cell group flex w-full cursor-pointer flex-col gap-1.5 px-1 py-1.5 text-left transition-opacity duration-150 @[590px]:px-1.5 ${
                isSelected ? 'bg-[var(--surface-content)]' : ''
              } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
            >
              <div className="flex items-baseline justify-between gap-1.5 text-[11.5px] leading-[1.3] @[590px]:gap-2 @[590px]:text-[12px]">
                {item.hasReportDot !== undefined ? (
                  <span className="flex min-w-0 items-center gap-1 @[590px]:gap-1.5">
                    <span
                      className={`truncate transition-colors duration-150 ${
                        isFocused
                          ? 'font-bold text-[var(--accent-ink)]'
                          : 'font-semibold text-[var(--ink-primary)]'
                      }`}
                    >
                      {item.label}
                    </span>
                    {item.hasReportDot && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-coral)]"
                      />
                    )}
                  </span>
                ) : (
                  <span
                    className={`truncate transition-colors duration-150 ${
                      isFocused
                        ? 'font-bold text-[var(--accent-ink)]'
                        : 'font-semibold text-[var(--ink-primary)]'
                    }`}
                  >
                    {item.label}
                  </span>
                )}

                {isPerMode ? (
                  <span className="tabular-num flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[11px] @[590px]:gap-2 @[590px]:text-[11.5px]">
                    <span className="font-bold text-[var(--ink-primary)]">
                      {trlNum ? `${trlNum}배` : '--'}
                    </span>
                    <span className={`${fwdWidthClass} text-right font-medium text-[var(--ink-muted)]`}>
                      {fwdNum ? `FWD ${fwdNum}` : '--'}
                    </span>
                  </span>
                ) : (
                  <span className="tabular-num flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[11px] @[590px]:gap-2 @[590px]:text-[11.5px]">
                    <span className="font-medium text-[var(--ink-secondary)]">
                      {item.flowMetricText}
                    </span>
                    <span
                      className={`${returnWidthClass} text-right font-bold ${
                        item.direction
                          ? directionTextClass(item.direction)
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {item.returnDisplay}
                    </span>
                  </span>
                )}
              </div>

              <div className="relative h-[2px] w-full bg-[var(--border-hairline)]">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${item.barPct.toFixed(1)}%`,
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
