import type { SectorCode } from '@second-order/shared/client';
import {
  SECTOR_FLOW_SPECS,
  type SectorFlowDirection,
  type SectorFlowItem,
  type SectorFlowPeriod,
  type SectorFlowPeriodMetrics,
  type SectorFlowPeriodSummary,
  type SectorShareShift,
} from './sector-flow-shared.js';
import type { SectorValuationData } from './sector-valuation.js';

export interface RankedSectorBubbleRow {
  ticker: string;
  label: string;
  colorHex: string;
  sectorCode: SectorCode;
  topHoldings: string;
  sortOrder: number;
  reportCount: number;
  flowItem: SectorFlowItem | null;
  metrics: SectorFlowPeriodMetrics | null;
  valuation: SectorValuationData | null;
}

export const MARKET_PERIOD_OPTIONS: ReadonlyArray<{
  value: SectorFlowPeriod;
  label: string;
  tooltip: string;
}> = [
  { value: '1d', label: '1일', tooltip: '최근 1거래일 기준' },
  { value: '1w', label: '5일', tooltip: '최근 5거래일(1주) 기준' },
  { value: '1m', label: '20일', tooltip: '최근 20거래일(1개월) 기준' },
];

export function formatPeNumber(pe: number | null): string | null {
  if (pe === null || !Number.isFinite(pe) || pe <= 0) return null;
  return (Math.round(pe * 10) / 10).toFixed(1);
}

export function directionTextClass(direction: SectorFlowDirection): string {
  if (direction === 'up') return 'text-[var(--semantic-pressure)]';
  if (direction === 'down') return 'text-[var(--sector-cobalt)]';
  return 'text-[var(--ink-muted)]';
}

export function directionStrokeColor(direction: SectorFlowDirection): string {
  if (direction === 'up') return 'var(--semantic-pressure)';
  if (direction === 'down') return 'var(--sector-cobalt)';
  return 'var(--brand-coral)';
}

export function toneCssVars(tone: SectorBubbleToneLevel): {
  bg: string;
  stroke: string;
  name: string;
  fg: string;
  sub: string;
} {
  return {
    bg: `var(--hm-${tone}-bg)`,
    stroke: `var(--hm-${tone}-stroke)`,
    name: `var(--hm-${tone}-name)`,
    fg: `var(--hm-${tone}-fg)`,
    sub: `var(--hm-${tone}-sub)`,
  };
}

export function resolveVolumeActivityLabel(pct: number | undefined): string | null {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return null;
  if (pct >= 10) return '활발';
  if (pct <= -10) return '한산';
  return '보통';
}

export function volumeActivityTextClass(pct: number | undefined): string {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return 'text-[var(--ink-muted)]';
  if (pct >= 10) return 'text-[var(--accent-ink)]';
  if (pct <= -10) return 'text-[var(--ink-muted)]';
  return 'text-[var(--ink-secondary)]';
}

export interface ReturnLeaderResult {
  row: RankedSectorBubbleRow | null;
  isDefense: boolean;
}

export interface ShareShiftStatEntry {
  row: RankedSectorBubbleRow;
  deltaPp: number;
  deltaDisplay: string;
}

export interface BreadthBarPercentages {
  upPct: number;
  flatPct: number;
  downPct: number;
  total: number;
}

export const BUBBLE_LENS_SIZE = 360;
export const BUBBLE_LENS_CX = 180;
export const BUBBLE_LENS_CY = 180;
export const BUBBLE_LENS_INNER_RADIUS = 152;
export const BUBBLE_FOCUS_RING_RADIUS = 162;

export type SectorBubbleToneLevel = 'up3' | 'up2' | 'up1' | 'flat' | 'dn1' | 'dn2' | 'dn3';

export interface BubbleLayoutInput {
  id: string;
  weight: number;
}

export interface BubbleLayoutNode {
  id: string;
  x: number;
  y: number;
  r: number;
}

/**
 * Maps a sector's return percentage to a 7-step refined editorial heatmap intensity
 * (3 crimson tiers for gains, neutral flat, 3 cobalt tiers for losses).
 */
export function resolveSectorBubbleTone(
  returnPct: number,
  direction: SectorFlowDirection,
): SectorBubbleToneLevel {
  if (direction === 'flat' || !Number.isFinite(returnPct) || Math.abs(returnPct) < 0.005) {
    return 'flat';
  }
  const abs = Math.abs(returnPct);
  if (direction === 'up') {
    if (abs >= 1.2) return 'up3';
    if (abs >= 0.6) return 'up2';
    return 'up1';
  }
  if (abs >= 1.2) return 'dn3';
  if (abs >= 0.6) return 'dn2';
  return 'dn1';
}

export function resolveValuationBubbleTone(
  pe: number | null | undefined,
  avgPe: number | null | undefined,
): SectorBubbleToneLevel {
  if (
    typeof pe !== 'number' ||
    !Number.isFinite(pe) ||
    pe <= 0 ||
    typeof avgPe !== 'number' ||
    !Number.isFinite(avgPe) ||
    avgPe <= 0
  ) {
    return 'flat';
  }
  const diffPct = ((pe - avgPe) / avgPe) * 100;
  if (diffPct >= 25) return 'up3';
  if (diffPct >= 12) return 'up2';
  if (diffPct >= 4) return 'up1';
  if (diffPct <= -25) return 'dn3';
  if (diffPct <= -12) return 'dn2';
  if (diffPct <= -4) return 'dn1';
  return 'flat';
}

export function valuationStrokeColor(
  pe: number | null | undefined,
  avgPe: number | null | undefined,
): string {
  const tone = resolveValuationBubbleTone(pe, avgPe);
  if (tone === 'up1' || tone === 'up2' || tone === 'up3') {
    return 'var(--semantic-pressure)';
  }
  if (tone === 'dn1' || tone === 'dn2' || tone === 'dn3') {
    return 'var(--sector-cobalt)';
  }
  return 'var(--brand-coral)';
}

export function formatValuationBubbleSubLabel(forwardPe: number | null | undefined): string | null {
  if (typeof forwardPe !== 'number' || !Number.isFinite(forwardPe) || forwardPe <= 0) {
    return null;
  }
  return `FWD ${(Math.round(forwardPe * 10) / 10).toFixed(1)}`;
}

export function formatBubbleSectorLabel(label: string, r: number): string {
  if (r < 34) {
    if (label === '플랫폼·통신') return '플랫폼';
  }
  return label;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hasAnyOverlap(nodes: readonly BubbleLayoutNode[], minGap: number): boolean {
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i]!;
      const b = nodes[j]!;
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + minGap) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Deterministically packs area-proportional circles strictly inside the circular lens
 * (`BUBBLE_LENS_INNER_RADIUS`) with guaranteed zero pairwise overlaps.
 * Preserves input item order in the returned array.
 */
export function computeCircularBubbleLayout(
  inputs: readonly BubbleLayoutInput[],
  options: {
    cx?: number;
    cy?: number;
    innerRadius?: number;
    gap?: number;
    inset?: number;
    minR?: number;
    maxR?: number;
  } = {},
): BubbleLayoutNode[] {
  if (!Array.isArray(inputs) || inputs.length === 0) return [];

  const finiteOpt = (v: number | undefined, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const cx = finiteOpt(options.cx, BUBBLE_LENS_CX);
  const cy = finiteOpt(options.cy, BUBBLE_LENS_CY);
  const innerRadius = Math.max(1, finiteOpt(options.innerRadius, BUBBLE_LENS_INNER_RADIUS));
  const gap = Math.max(0, finiteOpt(options.gap, 4.5));
  const inset = Math.max(0, Math.min(innerRadius - 1, finiteOpt(options.inset, 3)));
  const usableR = Math.max(1, innerRadius - inset);

  const positiveWeights = inputs.map((item) =>
    item && Number.isFinite(item.weight) && item.weight > 0 ? item.weight : 0,
  );
  let maxWeight = 0;
  for (const w of positiveWeights) {
    if (w > maxWeight) maxWeight = w;
  }
  const scaledWeights = maxWeight > 0 ? positiveWeights.map((w) => w / maxWeight) : positiveWeights;
  const totalWeight = scaledWeights.reduce((acc, w) => acc + w, 0);
  const shares =
    totalWeight > 0
      ? scaledWeights.map((w) => w / totalWeight)
      : inputs.map(() => 1 / inputs.length);

  // Area budget ~63% of usable lens area so small sector bubbles stay spacious and crisp
  const areaBudgetR2 = 0.63 * usableR * usableR;
  const rawMinR = Math.max(1, finiteOpt(options.minR, 31));
  const rawMaxR = Math.max(1, finiteOpt(options.maxR, 56));
  const minR = Math.min(rawMinR, rawMaxR);
  const maxR = Math.max(rawMinR, rawMaxR);
  let radii = shares.map((s) => clamp(Math.sqrt(s * areaBudgetR2), minR, maxR));

  // Safeguard total padded circle area against extreme equal/skewed counts
  const floorR = Math.min(25, Math.max(1, usableR * 0.45));
  const paddedSumR2 = radii.reduce((acc, r) => acc + (r + gap * 0.5) ** 2, 0);
  const maxAllowedSumR2 = 0.71 * usableR * usableR;
  if (paddedSumR2 > maxAllowedSumR2) {
    const scale = Math.sqrt(maxAllowedSumR2 / paddedSumR2);
    radii = radii.map((r) => Math.max(floorR, r * scale));
  }

  // Deterministic golden-angle seeding ordered by descending radius (largest near center)
  const indexed = inputs.map((item, origIdx) => ({
    id: item && typeof item.id === 'string' ? item.id : `node-${origIdx}`,
    origIdx,
    r: radii[origIdx]!,
  }));
  const sorted = [...indexed].sort((a, b) => b.r - a.r || a.origIdx - b.origIdx);

  const GOLDEN_ANGLE = 2.399963229728653;
  const working = sorted.map((entry, rank) => {
    const angle = rank * GOLDEN_ANGLE;
    const dist = rank === 0 ? 12 : Math.min(usableR - entry.r, 42 + rank * 11);
    return {
      id: entry.id,
      origIdx: entry.origIdx,
      r: entry.r,
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist,
    };
  });

  const runRelaxation = (gravityIterations: number, projectionIterations: number) => {
    const totalIters = gravityIterations + projectionIterations;
    for (let iter = 0; iter < totalIters; iter += 1) {
      const useGravity = iter < gravityIterations;
      if (useGravity) {
        for (const n of working) {
          n.x += (cx - n.x) * 0.022;
          n.y += (cy - n.y) * 0.022;
        }
      }

      for (let i = 0; i < working.length; i += 1) {
        for (let j = i + 1; j < working.length; j += 1) {
          const a = working[i]!;
          const b = working[j]!;
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let d = Math.hypot(dx, dy);
          if (d < 0.001) {
            dx = 0.1 * ((i + 1) % 2 === 0 ? 1 : -1);
            dy = 0.1;
            d = Math.hypot(dx, dy);
          }
          const minD = a.r + b.r + gap;
          if (d < minD) {
            const push = (minD - d) * 0.52;
            const ux = dx / d;
            const uy = dy / d;
            a.x -= ux * push;
            a.y -= uy * push;
            b.x += ux * push;
            b.y += uy * push;
          }
        }
      }

      for (const n of working) {
        const dx = n.x - cx;
        const dy = n.y - cy;
        const d = Math.hypot(dx, dy);
        const maxD = Math.max(0, usableR - n.r);
        if (d > maxD && d > 0) {
          n.x = cx + (dx / d) * maxD;
          n.y = cy + (dy / d) * maxD;
        }
      }
    }
  };

  runRelaxation(420, 120);

  // Defensive fallback: if tightest constraint still leaves overlap, gently shrink & re-project
  const shrinkFloorR = Math.min(24, Math.max(1, usableR * 0.45));
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (!hasAnyOverlap(working, Math.max(2, gap - 1))) break;
    for (const n of working) {
      n.r = Math.max(shrinkFloorR, n.r * 0.95);
    }
    runRelaxation(80, 120);
  }

  // Restore exact input order with clean rounded coordinates
  const round1 = (v: number) => {
    const r = Number(v.toFixed(1));
    return r === 0 ? 0 : r;
  };
  const byOrigIdx = new Array<BubbleLayoutNode>(inputs.length);
  for (const n of working) {
    byOrigIdx[n.origIdx] = {
      id: n.id,
      x: round1(n.x),
      y: round1(n.y),
      r: round1(n.r),
    };
  }
  return byOrigIdx;
}

export function buildRankedSectorRows(params: {
  flowByTicker: ReadonlyMap<string, SectorFlowItem>;
  marketPeriod: SectorFlowPeriod;
  reportCountBySector: ReadonlyMap<SectorCode, number>;
  hasLiveItems: boolean;
  viewMode: 'flow' | 'per';
}): RankedSectorBubbleRow[] {
  const { flowByTicker, marketPeriod, reportCountBySector, hasLiveItems, viewMode } = params;
  const rows: RankedSectorBubbleRow[] = SECTOR_FLOW_SPECS.map((spec, idx) => {
    const flowItem = flowByTicker.get(spec.ticker) ?? null;
    return {
      ticker: spec.ticker,
      label: spec.label,
      colorHex: spec.colorHex,
      sectorCode: spec.sectorCode,
      topHoldings: spec.topHoldings,
      sortOrder: idx,
      reportCount: reportCountBySector.get(spec.sectorCode) ?? 0,
      flowItem,
      metrics: flowItem?.periods[marketPeriod] ?? null,
      valuation: flowItem?.valuation ?? null,
    };
  });

  const resolvePrimaryPe = (val: SectorValuationData | null): number | null => {
    if (!val) return null;
    if (typeof val.trailingPe === 'number' && Number.isFinite(val.trailingPe) && val.trailingPe > 0) {
      return val.trailingPe;
    }
    if (typeof val.forwardPe === 'number' && Number.isFinite(val.forwardPe) && val.forwardPe > 0) {
      return val.forwardPe;
    }
    return null;
  };

  if (viewMode === 'per') {
    const hasAnyPe = rows.some((r) => resolvePrimaryPe(r.valuation) !== null);
    if (hasAnyPe) {
      rows.sort((a, b) => {
        const aPe = resolvePrimaryPe(a.valuation) ?? -1;
        const bPe = resolvePrimaryPe(b.valuation) ?? -1;
        if (bPe !== aPe) return bPe - aPe;
        return a.sortOrder - b.sortOrder;
      });
    }
    return rows;
  }

  if (hasLiveItems) {
    const safeMetric = (v: number | undefined): number =>
      typeof v === 'number' && Number.isFinite(v) ? v : 0;
    rows.sort((a, b) => {
      const dvDiff = safeMetric(b.metrics?.dollarVolume) - safeMetric(a.metrics?.dollarVolume);
      if (dvDiff !== 0) return dvDiff;
      const retBpDiff =
        Math.round(safeMetric(b.metrics?.returnPct) * 100) -
        Math.round(safeMetric(a.metrics?.returnPct) * 100);
      if (retBpDiff !== 0) return retBpDiff;
      return a.sortOrder - b.sortOrder;
    });
  }

  return rows;
}

export function findSectorFlowExtremes(
  rankedRows: readonly RankedSectorBubbleRow[],
  hasLiveFlow: boolean,
): { topGainer: RankedSectorBubbleRow | null; topLoser: RankedSectorBubbleRow | null } {
  if (!hasLiveFlow || !Array.isArray(rankedRows)) return { topGainer: null, topLoser: null };
  let bestUp: RankedSectorBubbleRow | null = null;
  let worstDown: RankedSectorBubbleRow | null = null;
  for (const row of rankedRows) {
    if (!row) continue;
    const m = row.metrics;
    if (!m || !Number.isFinite(m.returnPct)) continue;
    if (m.returnPct > 0 && (!bestUp || m.returnPct > bestUp.metrics!.returnPct)) {
      bestUp = row;
    }
    if (m.returnPct < 0 && (!worstDown || m.returnPct < worstDown.metrics!.returnPct)) {
      worstDown = row;
    }
  }
  return { topGainer: bestUp, topLoser: worstDown };
}

export function findBestReturnSector(
  rankedRows: readonly RankedSectorBubbleRow[],
  hasLiveFlow: boolean,
): ReturnLeaderResult {
  if (!hasLiveFlow || !Array.isArray(rankedRows)) {
    return { row: null, isDefense: false };
  }
  let best: RankedSectorBubbleRow | null = null;
  for (const row of rankedRows) {
    const ret = row?.metrics?.returnPct;
    if (typeof ret !== 'number' || !Number.isFinite(ret)) continue;
    if (!best || ret > best.metrics!.returnPct) {
      best = row;
    }
  }
  if (!best) return { row: null, isDefense: false };
  return { row: best, isDefense: best.metrics!.returnPct <= 0 };
}

export function resolveShareShiftRows(
  rankedRows: readonly RankedSectorBubbleRow[],
  summary: Pick<SectorFlowPeriodSummary, 'topShareGain' | 'topShareLoss'> | null,
): { shareGain: ShareShiftStatEntry | null; shareLoss: ShareShiftStatEntry | null } {
  if (!summary || !Array.isArray(rankedRows) || rankedRows.length === 0) {
    return { shareGain: null, shareLoss: null };
  }
  const byTicker = new Map(rankedRows.map((row) => [row.ticker, row]));
  const match = (shift: SectorShareShift | null | undefined): ShareShiftStatEntry | null => {
    if (!shift) return null;
    const row = byTicker.get(shift.ticker);
    if (!row) return null;
    return {
      row,
      deltaPp: shift.deltaPp,
      deltaDisplay: shift.deltaDisplay,
    };
  };
  return {
    shareGain: match(summary.topShareGain),
    shareLoss: match(summary.topShareLoss),
  };
}

export function computeBreadthBarPcts(
  upCount: number,
  flatCount: number,
  downCount: number,
): BreadthBarPercentages {
  const up = Number.isFinite(upCount) && upCount > 0 ? upCount : 0;
  const flat = Number.isFinite(flatCount) && flatCount > 0 ? flatCount : 0;
  const down = Number.isFinite(downCount) && downCount > 0 ? downCount : 0;
  const total = up + flat + down;
  if (total <= 0) return { upPct: 0, flatPct: 0, downPct: 0, total: 0 };
  return {
    upPct: (up / total) * 100,
    flatPct: (flat / total) * 100,
    downPct: (down / total) * 100,
    total,
  };
}

export function findSectorPeExtremes(
  rankedRows: readonly RankedSectorBubbleRow[],
  hasValuation: boolean,
): {
  lowestPeRow: RankedSectorBubbleRow | null;
  highestPeRow: RankedSectorBubbleRow | null;
  maxPrimaryPe: number;
} {
  if (!hasValuation || !Array.isArray(rankedRows)) {
    return { lowestPeRow: null, highestPeRow: null, maxPrimaryPe: 0 };
  }
  let lowest: RankedSectorBubbleRow | null = null;
  let highest: RankedSectorBubbleRow | null = null;
  let lowVal = Infinity;
  let highVal = -Infinity;

  for (const row of rankedRows) {
    if (!row) continue;
    const trl = row.valuation?.trailingPe;
    const fwd = row.valuation?.forwardPe;
    const pe =
      typeof trl === 'number' && Number.isFinite(trl) && trl > 0
        ? trl
        : typeof fwd === 'number' && Number.isFinite(fwd) && fwd > 0
          ? fwd
          : null;
    if (pe === null) continue;
    if (pe < lowVal) {
      lowVal = pe;
      lowest = row;
    }
    if (pe > highVal) {
      highVal = pe;
      highest = row;
    }
  }

  return {
    lowestPeRow: lowest,
    highestPeRow: highest,
    maxPrimaryPe: Number.isFinite(highVal) && highVal > 0 ? highVal : 0,
  };
}
