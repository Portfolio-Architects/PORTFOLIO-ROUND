import type { KeyboardEvent, PointerEvent } from 'react';
import {
  formatValuationBubbleSubLabel,
  toneCssVars,
  type BubbleLayoutNode,
  type SectorBubbleToneLevel,
} from '../lib/sector-bubble-layout.js';

export interface PeSummaryInput {
  trailingPe?: number | null;
  trailingPeDisplay?: string | null;
  forwardPe?: number | null;
  forwardPeDisplay?: string | null;
}

export function resolveBubblePeDisplay(valuation: PeSummaryInput | null | undefined): {
  primaryPe: number | null;
  primaryPeDisplay: string;
  subPeLabel: string | null;
  peSummaryText: string;
} {
  const primaryPe = valuation?.trailingPe ?? valuation?.forwardPe ?? null;
  const primaryPeDisplay = valuation?.trailingPeDisplay ?? valuation?.forwardPeDisplay ?? '--';
  const subPeLabel =
    valuation?.trailingPe !== null && valuation?.trailingPe !== undefined
      ? formatValuationBubbleSubLabel(valuation?.forwardPe)
      : valuation?.forwardPe !== null && valuation?.forwardPe !== undefined
        ? 'FWD'
        : null;
  const parts: string[] = [];
  if (valuation?.trailingPeDisplay) parts.push(`TTM PER ${valuation.trailingPeDisplay}`);
  if (valuation?.forwardPeDisplay) parts.push(`FWD PER ${valuation.forwardPeDisplay}`);
  return {
    primaryPe,
    primaryPeDisplay,
    subPeLabel,
    peSummaryText: parts.join(', '),
  };
}

export interface CircularBubbleItemProps {
  node: BubbleLayoutNode;
  tone: SectorBubbleToneLevel;
  opacity: number;
  isSelected: boolean;
  isFocused: boolean;
  ariaLabel: string;
  titleText: string;
  displayLabel: string;
  mainLineText: string;
  subLineText: string | null;
  showSubLine: boolean;
  nameFontSize: number;
  retFontSize: number;
  subFontSize: number;
  nameY: number;
  mainY: number;
  subY: number;
  showReportDot?: boolean;
  dataAttrs: Record<string, string | number>;
  onActivate: () => void;
  onPointerEnter: (e: PointerEvent<SVGGElement>) => void;
  onPointerMove?: (e: PointerEvent<SVGGElement>) => void;
  onPointerLeave: (e: PointerEvent<SVGGElement>) => void;
  onFocus: () => void;
  onBlur: () => void;
}

export function CircularBubbleItem({
  node,
  tone,
  opacity,
  isSelected,
  isFocused,
  ariaLabel,
  titleText,
  displayLabel,
  mainLineText,
  subLineText,
  showSubLine,
  nameFontSize,
  retFontSize,
  subFontSize,
  nameY,
  mainY,
  subY,
  showReportDot = false,
  dataAttrs,
  onActivate,
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onBlur,
}: CircularBubbleItemProps) {
  const colors = toneCssVars(tone);
  const handleKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActivate();
    }
  };

  return (
    <g
      transform={`translate(${node.x} ${node.y})`}
      opacity={opacity}
      {...dataAttrs}
      data-bubble-tone={tone}
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={ariaLabel}
      onClick={onActivate}
      onKeyDown={handleKeyDown}
      onPointerEnter={onPointerEnter}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      className="sector-bubble-group focus:outline-none"
    >
      <title>{titleText}</title>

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

      {showReportDot && (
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
}
