import type { ReactNode } from 'react';
import { formatPeNumber } from '../lib/sector-bubble-layout.js';
import { PerTermTrigger, type PerTermPopoverController } from './PerTermPopover.js';

export interface PePairInput {
  trailingPe: number | null;
  forwardPe: number | null;
}

export function formatCompactPePair(valuation: PePairInput | null | undefined): string {
  if (!valuation) return '--';
  const trl = formatPeNumber(valuation.trailingPe);
  const fwd = formatPeNumber(valuation.forwardPe);
  if (trl && fwd) return `TTM ${trl} · FWD ${fwd}`;
  if (trl) return `TTM ${trl}배`;
  if (fwd) return `FWD ${fwd}배`;
  return '--';
}

export function SectorReportBadge({
  count,
  extraClass = '',
}: {
  count: number;
  extraClass?: string;
}) {
  if (count <= 0) return null;
  return (
    <span className={`shrink-0 font-medium text-[var(--accent-ink)] ${extraClass}`}>
      노트 <span className="tabular-num font-semibold">{count}</span>건
    </span>
  );
}

export interface SectorStatButtonCellProps {
  kind: string;
  heading: string;
  position: 'first' | 'middle' | 'last';
  compactSpacing?: boolean;
  ticker: string | null;
  tickerDataAttr: 'data-flow-ticker' | 'data-holding-stat-ticker';
  displayName: string | null;
  ariaLabel: string | null;
  valueNode: ReactNode;
  isSelected: boolean;
  isHovered: boolean;
  leaderMode?: 'gain' | 'defense';
  onClick: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
}

export function SectorStatButtonCell({
  kind,
  heading,
  position,
  compactSpacing = false,
  ticker,
  tickerDataAttr,
  displayName,
  ariaLabel,
  valueNode,
  isSelected,
  isHovered,
  leaderMode,
  onClick,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
}: SectorStatButtonCellProps) {
  const isFullRowOnNarrow = position === 'last';
  const cellLayoutClass = compactSpacing
    ? position === 'first'
      ? 'py-3 pl-0 pr-3 @[420px]:py-4 @[420px]:pl-0 @[420px]:pr-2.5 @[480px]:pr-4'
      : position === 'last'
        ? 'col-span-2 border-t border-[var(--border-hairline)] py-2.5 px-0 @[420px]:col-span-1 @[420px]:border-t-0 @[420px]:border-l @[420px]:border-[var(--border-hairline)] @[420px]:py-4 @[420px]:pl-2.5 @[420px]:pr-0 @[480px]:pl-4'
        : 'border-l border-[var(--border-hairline)] py-3 pl-3 pr-0 @[420px]:py-4 @[420px]:px-2.5 @[480px]:px-4'
    : position === 'first'
      ? 'py-3 pl-0 pr-3 @[420px]:py-4 @[420px]:pl-0 @[420px]:pr-3.5 @[480px]:pr-4'
      : 'border-l border-[var(--border-hairline)] py-3 pl-3 pr-0 @[420px]:py-4 @[420px]:px-3.5 @[480px]:px-4';

  const flexDirClass = isFullRowOnNarrow
    ? 'items-baseline justify-between gap-2 @[420px]:flex-col @[420px]:items-stretch @[420px]:justify-start @[420px]:gap-0'
    : 'flex-col items-stretch justify-start gap-0';

  if (!ticker || !displayName || !ariaLabel || !valueNode) {
    return (
      <div
        data-flow-stat={kind}
        {...(leaderMode ? { 'data-return-leader-mode': leaderMode } : {})}
        className={`flex ${flexDirClass} ${cellLayoutClass}`}
      >
        <span className="text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
          {heading}
        </span>
        <span
          className={`tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[420px]:mt-1 @[420px]:text-[15px] ${
            isFullRowOnNarrow ? '' : 'mt-1'
          }`}
        >
          --
        </span>
      </div>
    );
  }

  const isActive = isSelected || isHovered;
  return (
    <button
      type="button"
      data-flow-stat={kind}
      {...{ [tickerDataAttr]: ticker }}
      {...(leaderMode ? { 'data-return-leader-mode': leaderMode } : {})}
      aria-pressed={isSelected}
      aria-label={ariaLabel}
      onClick={onClick}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') onPointerEnter();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onPointerLeave();
      }}
      onFocus={onFocus}
      onBlur={onBlur}
      className={`group relative flex w-full cursor-pointer text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-ink)] ${flexDirClass} ${cellLayoutClass} ${
        isActive
          ? 'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-[var(--brand-coral)]'
          : 'hover:before:pointer-events-none hover:before:absolute hover:before:inset-x-0 hover:before:top-0 hover:before:h-[2px] hover:before:bg-[var(--border-ink)]'
      }`}
    >
      <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
        {heading}
      </span>
      <span
        className={`flex min-w-0 ${
          isFullRowOnNarrow
            ? 'items-baseline gap-1.5 @[420px]:mt-1 @[420px]:flex-col @[420px]:gap-0.5'
            : 'mt-1 flex-col gap-0.5'
        }`}
      >
        <span
          className={`truncate text-[13.5px] font-extrabold leading-[1.3] tracking-[-0.02em] transition-colors duration-150 @[440px]:text-[15px] ${
            isActive
              ? 'text-[var(--accent-ink)]'
              : 'text-[var(--ink-primary)] group-hover:text-[var(--accent-ink)]'
          }`}
        >
          {displayName}
        </span>
        {valueNode}
      </span>
    </button>
  );
}

export function SectorPeStatValue({
  kind,
  valuation,
}: {
  kind: 'low-pe' | 'high-pe';
  valuation: PePairInput | null | undefined;
}) {
  if (!valuation) return null;
  const fwdNum = formatPeNumber(valuation.forwardPe);
  const trlNum = formatPeNumber(valuation.trailingPe);
  const pairText = formatCompactPePair(valuation);
  const toneClass =
    kind === 'low-pe' ? 'text-[var(--sector-cobalt)]' : 'text-[var(--semantic-pressure)]';
  return (
    <span
      className={`tabular-num flex flex-wrap items-baseline gap-x-1 text-[10.5px] font-bold leading-[1.3] @[400px]:text-[11px] ${toneClass}`}
    >
      {trlNum && fwdNum ? (
        <>
          <span className="whitespace-nowrap">TTM {trlNum}</span>{' '}
          <span aria-hidden="true">·</span>{' '}
          <span className="whitespace-nowrap">FWD {fwdNum}</span>
        </>
      ) : (
        <span className="whitespace-nowrap">{pairText}</span>
      )}
    </span>
  );
}

export function SectorStaticThirdCol({
  kind,
  heading,
  primaryNode,
  secondaryNode,
}: {
  kind: 'avg-pe' | 'breadth';
  heading: string;
  primaryNode: ReactNode;
  secondaryNode: ReactNode;
}) {
  return (
    <div
      data-flow-stat={kind}
      className="col-span-2 flex items-baseline justify-between gap-2 border-t border-[var(--border-hairline)] px-0 py-2.5 @[420px]:col-span-1 @[420px]:flex-col @[420px]:items-stretch @[420px]:justify-start @[420px]:gap-0 @[420px]:border-t-0 @[420px]:border-l @[420px]:border-[var(--border-hairline)] @[420px]:py-4 @[420px]:pl-3.5 @[420px]:pr-0 @[480px]:pl-4"
    >
      <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
        {heading}
      </span>
      {primaryNode ? (
        <span className="flex items-baseline gap-1.5 @[420px]:mt-1 @[420px]:flex-col @[420px]:gap-0.5">
          {primaryNode}
          {secondaryNode}
        </span>
      ) : (
        <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[420px]:mt-1 @[420px]:text-[15px]">
          --
        </span>
      )}
    </div>
  );
}

export interface SectorMobileChipItem {
  ticker: string;
  label: string;
  valueText: string;
  valueToneClass: string;
  hasReportDot?: boolean;
  isSelected: boolean;
  onClick: () => void;
}

export function SectorMobileChipGrid({
  testId,
  ariaLabel,
  items,
}: {
  testId: string;
  ariaLabel: string;
  items: readonly SectorMobileChipItem[];
}) {
  if (items.length === 0) return null;
  return (
    <div
      data-testid={testId}
      role="group"
      aria-label={ariaLabel}
      className="mt-4 grid grid-cols-2 gap-1.5 @[480px]:hidden"
    >
      {items.map((item) => (
        <button
          key={item.ticker}
          type="button"
          data-mobile-chip-ticker={item.ticker}
          aria-pressed={item.isSelected}
          onClick={item.onClick}
          className={`flex min-h-[38px] min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-ink)] ${
            item.isSelected
              ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]'
              : 'border-[var(--border-hairline)] bg-[var(--surface-content)] hover:border-[var(--border-strong)]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-1">
            <span
              className={`truncate text-[12px] leading-[1.3] ${
                item.isSelected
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
          <span
            className={`tabular-num shrink-0 whitespace-nowrap text-[11.5px] font-bold leading-[1.3] ${item.valueToneClass}`}
          >
            {item.valueText}
          </span>
        </button>
      ))}
    </div>
  );
}

export function SectorKpiValuationLine({
  trl,
  fwd,
  popover,
  reportCount,
  fallbackNode,
}: {
  trl: string | null | undefined;
  fwd: string | null | undefined;
  popover: PerTermPopoverController;
  reportCount: number;
  fallbackNode?: ReactNode;
}) {
  return (
    <div
      data-testid="sector-valuation-detail"
      className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] leading-[1.35]"
    >
      <span className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-[var(--ink-muted)]">
        {trl && (
          <span>
            <PerTermTrigger term="ttm" popover={popover} /> PER{' '}
            <strong className="tabular-num font-bold text-[var(--ink-primary)]">{trl}</strong>
          </span>
        )}
        {trl && fwd && <span aria-hidden="true">·</span>}
        {fwd && (
          <span>
            <PerTermTrigger term="fwd" popover={popover} />
            {trl ? ' ' : ' PER '}
            <strong className="tabular-num font-bold text-[var(--ink-primary)]">{fwd}</strong>
          </span>
        )}
        {!trl && !fwd && fallbackNode}
      </span>
      <SectorReportBadge count={reportCount} />
    </div>
  );
}
