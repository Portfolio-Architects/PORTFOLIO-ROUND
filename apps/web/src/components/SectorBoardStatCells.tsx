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
  const cellLayoutClass = compactSpacing
    ? position === 'first'
      ? 'py-2.5 px-0 @[320px]:py-4 @[320px]:pl-0 @[320px]:pr-2.5 @[440px]:pr-4'
      : position === 'last'
        ? 'border-t border-[var(--border-hairline)] py-2.5 px-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:pl-2.5 @[320px]:pr-0 @[440px]:pl-4'
        : 'border-t border-[var(--border-hairline)] py-2.5 px-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:px-2.5 @[440px]:px-4'
    : position === 'first'
      ? 'py-2.5 px-0 @[320px]:py-4 @[320px]:pl-0 @[320px]:pr-3.5 @[440px]:pr-4'
      : 'border-t border-[var(--border-hairline)] py-2.5 px-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:px-3.5 @[440px]:px-4';

  if (!ticker || !displayName || !ariaLabel || !valueNode) {
    return (
      <div
        data-flow-stat={kind}
        {...(leaderMode ? { 'data-return-leader-mode': leaderMode } : {})}
        className={`flex items-baseline justify-between gap-2 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 ${cellLayoutClass}`}
      >
        <span className="text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
          {heading}
        </span>
        <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[320px]:mt-1 @[320px]:text-[15px]">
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
      className={`group relative flex w-full cursor-pointer items-baseline justify-between gap-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-ink)] @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 ${cellLayoutClass} ${
        isActive
          ? 'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-[var(--brand-coral)]'
          : 'hover:before:pointer-events-none hover:before:absolute hover:before:inset-x-0 hover:before:top-0 hover:before:h-[2px] hover:before:bg-[var(--border-ink)]'
      }`}
    >
      <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
        {heading}
      </span>
      <span className="flex min-w-0 items-baseline gap-1.5 @[320px]:mt-1 @[320px]:flex-col @[320px]:gap-0.5">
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
      className="flex items-baseline justify-between gap-2 border-t border-[var(--border-hairline)] px-0 py-2.5 @[320px]:flex-col @[320px]:items-stretch @[320px]:justify-start @[320px]:gap-0 @[320px]:border-t-0 @[320px]:border-l @[320px]:border-[var(--border-hairline)] @[320px]:py-4 @[320px]:pl-3.5 @[320px]:pr-0 @[440px]:pl-4"
    >
      <span className="shrink-0 text-[11px] font-semibold leading-[1.35] text-[var(--ink-muted)]">
        {heading}
      </span>
      {primaryNode ? (
        <span className="flex items-baseline gap-1.5 @[320px]:mt-1 @[320px]:flex-col @[320px]:gap-0.5">
          {primaryNode}
          {secondaryNode}
        </span>
      ) : (
        <span className="tabular-num text-[14px] font-extrabold leading-[1.3] text-[var(--ink-muted)] @[320px]:mt-1 @[320px]:text-[15px]">
          --
        </span>
      )}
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
