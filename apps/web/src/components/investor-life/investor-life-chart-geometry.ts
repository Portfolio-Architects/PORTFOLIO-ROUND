import { formatKrwMan } from '../../lib/investor-life/birth.js';
import type { NetWorthPoint } from '../../lib/investor-life/types.js';

export interface ChartTickY {
  val: number;
  y: number;
  label: string;
}

export interface ChartTickX {
  age: number;
  year: number;
  idx: number;
  x: number;
}

export interface ChartMilestonePin {
  idx: number;
  age: number;
  x: number;
  y: number;
  label: string;
  displayLabel: string;
  shortLabel: string;
  boxX: number;
  boxW: number;
}

export interface NetWorthChartGeometry {
  width: number;
  height: number;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  plotW: number;
  plotH: number;
  playerPath: string;
  baselinePath: string;
  areaPath: string;
  zeroY: number;
  clampedZeroY: number;
  hasPositive: boolean;
  hasDeficit: boolean;
  yTicks: ChartTickY[];
  xTicks: ChartTickX[];
  peakPoint: { idx: number; x: number; y: number; age: number; val: number } | null;
  endPoint: { idx: number; x: number; y: number; isDeficit: boolean } | null;
  milestonePins: ChartMilestonePin[];
  toX: (idx: number) => number;
  toY: (val: number) => number;
}

const LOG_POS_TICKS = [
  1, 2, 3, 5, 10, 20, 30, 40, 50, 100, 250, 500, 1000, 2500, 5000, 10000,
].map((eok) => eok * 10000);

const LOG_MAJOR_EOK = [1, 10, 100, 1000, 10000, 5, 50, 250, 500, 2500, 5000];

function finiteOrZero(val: number): number {
  return Number.isFinite(val) ? val : 0;
}

/**
 * Signed pseudo-log compression when max net worth or debt trough is large compared
 * to small early years, while staying strictly monotonic across negative debt and wealth.
 */
export function transformChartValue(val: number, useLog: boolean): number {
  const safe = finiteOrZero(val);
  if (!useLog) return safe;
  const sign = safe < 0 ? -1 : 1;
  return sign * Math.log10(1 + Math.abs(safe) / 5000);
}

export interface NetWorthYScaleResult {
  minRaw: number;
  maxRaw: number;
  isAllNonPositive: boolean;
  useLog: boolean;
  hasPositive: boolean;
  hasDeficit: boolean;
  gridTicks: number[];
  toX: (idx: number) => number;
  toY: (val: number) => number;
  zeroY: number;
  clampedZeroY: number;
}

export function computeNetWorthYScale(
  history: readonly NetWorthPoint[],
  opts: {
    plotX: number;
    plotY: number;
    plotW: number;
    plotH: number;
    style: 'svg' | 'canvas';
  },
): NetWorthYScaleResult {
  const { plotX, plotY, plotW, plotH, style } = opts;
  const allRaw = history.flatMap((p) => [
    finiteOrZero(p.netWorthMan),
    finiteOrZero(p.baselineNetWorthMan),
    0,
  ]);
  const minRaw = Math.min(0, ...allRaw);
  const rawMax = Math.max(0, ...allRaw);
  const isAllNonPositive = rawMax <= 0 && minRaw < 0;
  const maxRaw = isAllNonPositive ? 0 : Math.max(2000, rawMax);
  const hasPositive = history.some((p) => finiteOrZero(p.netWorthMan) > 0);
  const hasDeficit = history.some((p) => finiteOrZero(p.netWorthMan) < 0);

  // Use smooth signed log scale if either peak or debt trough exceeds 15억 so small early swings stay readable
  const useLog = Math.max(maxRaw, Math.abs(minRaw)) >= 150000;

  const isCanvas = style === 'canvas';
  let paddedMinT: number;
  let paddedMaxT: number;
  let priorityOrder: number[];

  const buildPriority = (sorted: number[], major: number[] = []) => [
    0,
    ...(sorted[0]! < 0 ? [sorted[0]!] : []),
    ...(sorted[sorted.length - 1]! > 0 ? [sorted[sorted.length - 1]!] : []),
    ...major,
    ...sorted,
  ];

  if (useLog) {
    const logCands: number[] = [0];
    if (minRaw < -1000 && -5000 >= minRaw * 1.1) logCands.push(-5000);
    for (const v of LOG_POS_TICKS) {
      if (minRaw < -1000 && v <= 10000000 && -v >= minRaw * 1.1) logCands.push(-v);
      if (!isAllNonPositive && v <= maxRaw * 1.05) logCands.push(v);
    }
    if (minRaw < -1000 && !logCands.some((v) => v < 0)) {
      logCands.push(Math.round(minRaw / 1000) * 1000);
    }
    if (!isAllNonPositive && maxRaw > 100000000) {
      logCands.push(Math.round(maxRaw / 10000000) * 10000000);
    }
    const sorted = Array.from(new Set(logCands)).sort((a, b) => a - b);
    const minT = transformChartValue(minRaw, true);
    const maxT = transformChartValue(maxRaw, true);
    const spanT = Math.max(1e-6, maxT - minT);
    const minCandT = transformChartValue(sorted[0] ?? minRaw, true);
    const maxCandT = transformChartValue(sorted[sorted.length - 1] ?? maxRaw, true);
    paddedMinT = isCanvas
      ? minRaw < 0
        ? Math.min(minT - spanT * 0.08, minCandT)
        : 0
      : Math.min(minT - spanT * 0.06, minCandT);
    paddedMaxT = isAllNonPositive
      ? 0
      : Math.max(maxT + spanT * (isCanvas ? 0.1 : 0.08), maxCandT);
    const major = isCanvas
      ? LOG_MAJOR_EOK.flatMap((eok) => [eok * 10000, -eok * 10000]).filter((v) =>
          sorted.includes(v),
        )
      : [];
    priorityOrder = buildPriority(sorted, major);
  } else {
    const negStep = minRaw <= -5000 ? 5000 : minRaw <= -1000 ? 1000 : minRaw <= -200 ? 200 : 100;
    const baseTick =
      minRaw < -1000 || (isAllNonPositive && minRaw < 0)
        ? Math.min(-negStep, Math.round(minRaw / negStep) * negStep)
        : 0;
    if (isCanvas) {
      const magRef = isAllNonPositive ? Math.abs(minRaw) : maxRaw;
      const posStep =
        magRef >= 10000 ? 5000 : magRef >= 4000 ? 2000 : magRef >= 1000 ? 1000 : magRef >= 200 ? 200 : 100;
      const topTick = isAllNonPositive ? 0 : Math.round(maxRaw / posStep) * posStep;
      const span = Math.max(posStep, maxRaw - minRaw);
      paddedMinT = minRaw < 0 ? Math.min(minRaw - span * 0.08, baseTick) : 0;
      paddedMaxT = isAllNonPositive ? 0 : Math.max(maxRaw + span * 0.1, topTick);
      const midNeg = baseTick < 0 ? Math.round(baseTick / 2 / negStep) * negStep : 0;
      priorityOrder = isAllNonPositive
        ? [0, baseTick, ...(midNeg < 0 ? [midNeg] : [])]
        : minRaw < -1000
          ? [0, baseTick, topTick]
          : [0, topTick, Math.round(topTick / 2 / posStep) * posStep];
    } else {
      const rawCands: number[] = [0];
      if (baseTick < 0) {
        rawCands.push(baseTick);
        if (minRaw <= -15000 || (isAllNonPositive && minRaw <= -400)) {
          const midStep = minRaw <= -15000 ? 5000 : negStep;
          const midNeg = Math.round((minRaw * 0.5) / midStep) * midStep;
          if (midNeg < 0) rawCands.push(midNeg);
        }
      }
      if (!isAllNonPositive) {
        const posFractions = minRaw < -1000 ? [0.5, 1] : [0.33, 0.67, 1];
        const step = maxRaw >= 15000 ? 5000 : maxRaw >= 5000 ? 2500 : 1000;
        for (const frac of posFractions) {
          const cand = Math.round((maxRaw * frac) / step) * step;
          if (cand > 0) rawCands.push(cand);
        }
      }
      const sorted = Array.from(new Set(rawCands)).sort((a, b) => a - b);
      const spanT = Math.max(1e-6, maxRaw - minRaw);
      paddedMinT = Math.min(minRaw - spanT * 0.06, sorted[0] ?? minRaw);
      paddedMaxT = isAllNonPositive
        ? 0
        : Math.max(maxRaw + spanT * 0.08, sorted[sorted.length - 1] ?? maxRaw);
      priorityOrder = buildPriority(sorted);
    }
  }

  const toX = (idx: number) =>
    plotX + (history.length > 1 ? (idx / (history.length - 1)) * plotW : 0);
  const ySpan = Math.max(1e-6, paddedMaxT - paddedMinT);
  const toY = (val: number) =>
    plotY + ((paddedMaxT - transformChartValue(val, useLog)) / ySpan) * plotH;

  const keptVals: number[] = [];
  for (const cand of priorityOrder) {
    if (keptVals.includes(cand)) continue;
    const cy = toY(cand);
    const minGapPx =
      style === 'canvas' ? (useLog ? (cand < 0 ? 16 : 20) : cand < 0 ? 12 : 18) : 22;
    if (cand === 0 || keptVals.every((k) => Math.abs(toY(k) - cy) >= minGapPx)) {
      keptVals.push(cand);
    }
  }
  const gridTicks = keptVals.sort((a, b) => a - b);
  const zeroY = toY(0);
  const clampedZeroY = Math.min(plotY + plotH, Math.max(plotY, zeroY));

  return {
    minRaw,
    maxRaw,
    isAllNonPositive,
    useLog,
    hasPositive,
    hasDeficit,
    gridTicks,
    toX,
    toY,
    zeroY,
    clampedZeroY,
  };
}

export function formatSignedChartDelta(deltaMan: number): string {
  const rounded = Math.round(finiteOrZero(deltaMan));
  if (rounded === 0) return '0원';
  const absText = formatKrwMan(Math.abs(rounded), { compact: true });
  return rounded > 0 ? `+${absText}` : `-${absText}`;
}

export function stripLeadingAgePrefix(label: string, age: number): string {
  const prefix = `${age}세 `;
  return label.startsWith(prefix) ? label.slice(prefix.length) : label;
}

export function buildNetWorthChartGeometry(
  history: readonly NetWorthPoint[],
): NetWorthChartGeometry {
  const width = 680;
  const height = 302;
  const padL = 60;
  const padR = 22;
  const padT = 50;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const safeHistory = history.length > 0 ? history : [];
  const { hasPositive, hasDeficit, gridTicks, toX, toY, zeroY, clampedZeroY } =
    computeNetWorthYScale(safeHistory, {
      plotX: padL,
      plotY: padT,
      plotW,
      plotH,
      style: 'svg',
    });

  const playerPath = safeHistory
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(pt.netWorthMan).toFixed(1)}`)
    .join(' ');

  const baselinePath = safeHistory
    .map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(pt.baselineNetWorthMan).toFixed(1)}`,
    )
    .join(' ');

  const areaPath =
    safeHistory.length > 1
      ? `${playerPath} L ${toX(safeHistory.length - 1).toFixed(1)} ${clampedZeroY.toFixed(1)} L ${toX(0).toFixed(1)} ${clampedZeroY.toFixed(1)} Z`
      : '';

  const yTicks: ChartTickY[] = gridTicks.map((val) => ({
    val,
    y: toY(val),
    label: formatKrwMan(val, { compact: true }),
  }));

  // Dynamic X ticks for 0..finalAge (step 10 up to 85, step 20 for 86..132)
  const maxAge = safeHistory[safeHistory.length - 1]?.age ?? 60;
  const ageStep = maxAge > 85 ? 20 : 10;
  const xTicks: ChartTickX[] = safeHistory
    .map((pt, idx) => ({ age: pt.age, year: pt.year, idx, x: toX(idx) }))
    .filter(
      (item, idx, arr) =>
        idx === 0 ||
        idx === arr.length - 1 ||
        (item.age > 0 && item.age % ageStep === 0 && maxAge - item.age >= ageStep * 0.55),
    );

  // Peak net worth marker (only when distinct from final point and positive)
  let peakIdx = -1;
  let peakVal = 0;
  safeHistory.forEach((pt, idx) => {
    const val = finiteOrZero(pt.netWorthMan);
    if (val > peakVal) {
      peakVal = val;
      peakIdx = idx;
    }
  });
  const peakPoint =
    peakIdx > 0 && peakIdx < safeHistory.length - 1 && peakVal > 0
      ? {
          idx: peakIdx,
          x: toX(peakIdx),
          y: toY(peakVal),
          age: safeHistory[peakIdx]!.age,
          val: peakVal,
        }
      : null;

  const endPoint =
    safeHistory.length > 0
      ? {
          idx: safeHistory.length - 1,
          x: toX(safeHistory.length - 1),
          y: toY(safeHistory[safeHistory.length - 1]!.netWorthMan),
          isDeficit: finiteOrZero(safeHistory[safeHistory.length - 1]!.netWorthMan) < 0,
        }
      : null;

  // Non-overlapping top-lane editorial milestone flags spread across the full timeline (max 4)
  const rawMilestones = safeHistory
    .map((pt, idx) => ({ pt, idx, x: toX(idx), y: toY(pt.netWorthMan) }))
    .filter((m) => Boolean(m.pt.milestoneLabel));

  const orderedMilestones =
    rawMilestones.length <= 4
      ? rawMilestones
      : [
          rawMilestones[0]!,
          rawMilestones[Math.floor(rawMilestones.length / 3)]!,
          rawMilestones[Math.floor((rawMilestones.length * 2) / 3)]!,
          rawMilestones[rawMilestones.length - 1]!,
          ...rawMilestones,
        ];

  const milestonePins: ChartMilestonePin[] = [];
  for (const m of orderedMilestones) {
    if (milestonePins.length >= 4) break;
    if (milestonePins.some((p) => p.idx === m.idx)) continue;
    const label = m.pt.milestoneLabel!;
    const displayLabel = stripLeadingAgePrefix(label, m.pt.age);
    const shortLabel = label.length > 10 ? `${label.slice(0, 9)}…` : label;
    const boxW = Math.min(138, Math.max(82, shortLabel.length * 11 + 22));
    const boxX = Math.max(padL, Math.min(width - padR - boxW, m.x - boxW / 2));
    const overlaps = milestonePins.some(
      (p) => !(boxX + boxW + 8 < p.boxX || boxX > p.boxX + p.boxW + 8),
    );
    if (!overlaps) {
      milestonePins.push({
        idx: m.idx,
        age: m.pt.age,
        x: m.x,
        y: m.y,
        label,
        displayLabel,
        shortLabel,
        boxX,
        boxW,
      });
    }
  }
  milestonePins.sort((a, b) => a.idx - b.idx);

  return {
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    plotW,
    plotH,
    playerPath,
    baselinePath,
    areaPath,
    zeroY,
    clampedZeroY,
    hasPositive,
    hasDeficit,
    yTicks,
    xTicks,
    peakPoint,
    endPoint,
    milestonePins,
    toX,
    toY,
  };
}
