import type { ImpactDirection } from '@second-order/shared';
import type { StockChartRange } from './stock-chart.js';

export interface ScenarioComparisonCompanyInput {
  tvSymbol: string;
  nameKo: string;
  impactDirection?: ImpactDirection | null;
  entityType?: string;
}

export interface ScenarioPricePoint {
  date: string; // YYYY-MM-DD
  close: number;
}

export interface ScenarioSeriesInput {
  tvSymbol: string;
  nameKo: string;
  impactDirection?: ImpactDirection | null;
  points: readonly ScenarioPricePoint[];
}

export interface AlignedScenarioSeries {
  tvSymbol: string;
  nameKo: string;
  impactDirection: ImpactDirection;
  colorVar: string;
  dashed: boolean;
  /** Relative percentage return from dates[0] (index 0 is always 0.0) */
  returns: number[];
  latestReturnPct: number;
}

export interface AlignedScenarioChart {
  dates: string[];
  series: AlignedScenarioSeries[];
  axisMin: number;
  axisMax: number;
  yTicks: number[];
  /** True when the chart starts cleanly at the briefing's publishedDate baseline */
  anchoredAtPublish?: boolean;
}

const RANGE_CALENDAR_DAYS: Record<StockChartRange, number> = {
  '1m': 31,
  '3m': 92,
  '6m': 183,
  '1y': 366,
};

const NICE_STEPS = [2, 5, 10, 20, 25, 50, 100, 150, 200, 250, 500, 1000];

const BENEFIT_COLORS = ['var(--semantic-benefit)', 'var(--sector-cobalt)'];
const PRESSURE_COLORS = ['var(--semantic-pressure)', 'var(--brand-coral)'];
const WATCH_COLORS = ['var(--semantic-watch)', 'var(--ink-secondary)'];

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function subtractCalendarDays(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((v) => !Number.isFinite(v))) return isoDate;
  const d = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!));
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/**
 * Selects up to `maxCount` (default 3) listed stocks from a briefing so both
 * benefit and pressure sides are represented without turning the chart into spaghetti.
 */
export function selectComparisonStocks(
  companies: readonly ScenarioComparisonCompanyInput[],
  maxCount = 3,
): Array<{ tvSymbol: string; nameKo: string; impactDirection: ImpactDirection }> {
  const seen = new Set<string>();
  const benefit: Array<{ tvSymbol: string; nameKo: string; impactDirection: ImpactDirection }> = [];
  const pressure: Array<{ tvSymbol: string; nameKo: string; impactDirection: ImpactDirection }> = [];
  const watch: Array<{ tvSymbol: string; nameKo: string; impactDirection: ImpactDirection }> = [];

  for (const c of companies) {
    if (c.entityType && c.entityType !== 'listed_stock') continue;
    const sym = (c.tvSymbol || '').trim().toUpperCase();
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);

    const dir: ImpactDirection =
      c.impactDirection === 'benefit' || c.impactDirection === 'pressure'
        ? c.impactDirection
        : 'watch';
    const item = { tvSymbol: sym, nameKo: c.nameKo, impactDirection: dir };

    if (dir === 'benefit') benefit.push(item);
    else if (dir === 'pressure') pressure.push(item);
    else watch.push(item);
  }

  const picked: Array<{ tvSymbol: string; nameKo: string; impactDirection: ImpactDirection }> = [];
  const queues = [benefit, pressure, watch];

  // Round-robin between benefit & pressure first so opposing sides are always paired
  if (benefit.length > 0 && pressure.length > 0) {
    picked.push(benefit.shift()!);
    if (picked.length < maxCount) {
      picked.push(pressure.shift()!);
    }
  }

  while (picked.length < maxCount) {
    let addedAny = false;
    for (const q of queues) {
      if (q.length > 0 && picked.length < maxCount) {
        picked.push(q.shift()!);
        addedAny = true;
      }
    }
    if (!addedAny) break;
  }

  // Present cleanly grouped: benefit -> pressure -> watch
  const order: Record<ImpactDirection, number> = { benefit: 0, pressure: 1, watch: 2 };
  return picked.sort((a, b) => order[a.impactDirection] - order[b.impactDirection]);
}

function findCloseAtOrBefore(points: readonly ScenarioPricePoint[], targetDate: string): number | null {
  let lo = 0;
  let hi = points.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const d = points[mid]!.date;
    if (d <= targetDate) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (best < 0) return null;
  const close = points[best]!.close;
  return Number.isFinite(close) && close > 0 ? close : null;
}

export function buildNicePercentAxis(
  minPct: number,
  maxPct: number,
): { axisMin: number; axisMax: number; yTicks: number[] } {
  const safeMin = Math.min(0, Number.isFinite(minPct) ? minPct : 0);
  const safeMax = Math.max(0, Number.isFinite(maxPct) ? maxPct : 0);
  const span = Math.max(safeMax - safeMin, 4);

  let step = NICE_STEPS[NICE_STEPS.length - 1]!;
  for (const candidate of NICE_STEPS) {
    if (span / candidate <= 4.5) {
      step = candidate;
      break;
    }
  }

  const maxTick = Math.ceil(safeMax / step) * step;
  const minTick = Math.floor(safeMin / step) * step;

  // Avoid excessive empty vertical space when data barely crosses 0 on one side
  let axisMax = maxTick;
  let upperTickLimit = maxTick;
  if (safeMax > 0 && safeMax < step * 0.35) {
    axisMax = Math.max(safeMax * 1.2, step * 0.18);
    upperTickLimit = 0;
  } else if (safeMax === 0) {
    axisMax = step * 0.12;
    upperTickLimit = 0;
  }

  let axisMin = minTick;
  let lowerTickLimit = minTick;
  if (safeMin < 0 && Math.abs(safeMin) < step * 0.35) {
    axisMin = -Math.max(Math.abs(safeMin) * 1.2, step * 0.18);
    lowerTickLimit = 0;
  } else if (safeMin === 0) {
    axisMin = -step * 0.12;
    lowerTickLimit = 0;
  }

  const yTicks: number[] = [];
  for (let v = lowerTickLimit; v <= upperTickLimit; v += step) {
    yTicks.push(v);
  }
  if (!yTicks.includes(0)) {
    yTicks.push(0);
    yTicks.sort((a, b) => a - b);
  }

  return { axisMin, axisMax, yTicks };
}

/**
 * Aligns multi-market daily closes (KRX/TSE/US) onto a unified trading-date grid
 * with forward-fill across regional holidays, normalized to 0.0% at the common start date.
 */
export function alignNormalizedSeries(
  inputs: readonly ScenarioSeriesInput[],
  range: StockChartRange,
): AlignedScenarioChart | null {
  const validInputs = inputs
    .map((s) => ({
      ...s,
      impactDirection: (s.impactDirection === 'benefit' || s.impactDirection === 'pressure'
        ? s.impactDirection
        : 'watch') as ImpactDirection,
      points: [...s.points]
        .filter((p) => p && typeof p.date === 'string' && Number.isFinite(p.close) && p.close > 0)
        .sort((a, b) => a.date.localeCompare(b.date)),
    }))
    .filter((s) => s.points.length >= 2);

  if (validInputs.length < 2) return null;

  let globalLatestDate = '';
  for (const s of validInputs) {
    const lastDate = s.points[s.points.length - 1]!.date;
    if (lastDate > globalLatestDate) globalLatestDate = lastDate;
  }
  if (!globalLatestDate) return null;

  const cutoffDate = subtractCalendarDays(globalLatestDate, RANGE_CALENDAR_DAYS[range]);

  const dateSet = new Set<string>();
  for (const s of validInputs) {
    for (const p of s.points) {
      if (p.date >= cutoffDate) {
        dateSet.add(p.date);
      }
    }
  }
  const candidateDates = Array.from(dateSet).sort();
  if (candidateDates.length < 2) return null;

  // Find earliest date in window where every series has an available close (at or before that date)
  let startIdx = -1;
  for (let i = 0; i < candidateDates.length; i += 1) {
    const d = candidateDates[i]!;
    if (validInputs.every((s) => findCloseAtOrBefore(s.points, d) !== null)) {
      startIdx = i;
      break;
    }
  }
  if (startIdx < 0 || candidateDates.length - startIdx < 2) return null;

  const dates = candidateDates.slice(startIdx);
  let minPct = 0;
  let maxPct = 0;

  let benefitIdx = 0;
  let pressureIdx = 0;
  let watchIdx = 0;

  const series: AlignedScenarioSeries[] = validInputs.map((s) => {
    const baseClose = findCloseAtOrBefore(s.points, dates[0]!)!;
    const returns = dates.map((d, idx) => {
      if (idx === 0) return 0;
      const close = findCloseAtOrBefore(s.points, d) ?? baseClose;
      const pct = round1(((close - baseClose) / baseClose) * 100);
      if (pct < minPct) minPct = pct;
      if (pct > maxPct) maxPct = pct;
      return pct;
    });

    let colorVar: string;
    let dashed = false;
    if (s.impactDirection === 'benefit') {
      colorVar = BENEFIT_COLORS[benefitIdx % BENEFIT_COLORS.length]!;
      benefitIdx += 1;
    } else if (s.impactDirection === 'pressure') {
      colorVar = PRESSURE_COLORS[pressureIdx % PRESSURE_COLORS.length]!;
      dashed = true;
      pressureIdx += 1;
    } else {
      colorVar = WATCH_COLORS[watchIdx % WATCH_COLORS.length]!;
      dashed = watchIdx > 0;
      watchIdx += 1;
    }

    return {
      tvSymbol: s.tvSymbol,
      nameKo: s.nameKo,
      impactDirection: s.impactDirection,
      colorVar,
      dashed,
      returns,
      latestReturnPct: returns[returns.length - 1] ?? 0,
    };
  });

  const { axisMin, axisMax, yTicks } = buildNicePercentAxis(minPct, maxPct);

  return {
    dates,
    series,
    axisMin,
    axisMax,
    yTicks,
  };
}

/**
 * Aligns multi-market daily closes strictly from the briefing's publication date (`publishedDate`)
 * onward, normalizing every stock to 0.0% at its closing price on (or most recently before) `publishedDate`.
 */
export function alignPostPublishSeries(
  inputs: readonly ScenarioSeriesInput[],
  publishedDate: string | null | undefined,
): AlignedScenarioChart | null {
  const validInputs = inputs
    .map((s) => ({
      ...s,
      impactDirection: (s.impactDirection === 'benefit' || s.impactDirection === 'pressure'
        ? s.impactDirection
        : 'watch') as ImpactDirection,
      points: [...s.points]
        .filter((p) => p && typeof p.date === 'string' && Number.isFinite(p.close) && p.close > 0)
        .sort((a, b) => a.date.localeCompare(b.date)),
    }))
    .filter((s) => s.points.length >= 2);

  if (validInputs.length < 2) return null;

  const anchorDate = publishedDate ? publishedDate.slice(0, 10) : '';
  if (!anchorDate || !/^\d{4}-\d{2}-\d{2}$/.test(anchorDate)) {
    return alignNormalizedSeries(validInputs, '3m');
  }

  // Earliest date at which EVERY series already has a known close
  let earliestCommonDate = '';
  for (const s of validInputs) {
    const first = s.points[0]!.date;
    if (!earliestCommonDate || first > earliestCommonDate) {
      earliestCommonDate = first;
    }
  }

  const anchoredAtPublish = anchorDate >= earliestCommonDate;
  const effectiveStart = anchoredAtPublish ? anchorDate : earliestCommonDate;

  const dateSet = new Set<string>();
  dateSet.add(effectiveStart);
  for (const s of validInputs) {
    for (const p of s.points) {
      if (p.date >= effectiveStart) {
        dateSet.add(p.date);
      }
    }
  }

  const dates = Array.from(dateSet).sort();
  if (dates.length === 0) return null;
  if (!validInputs.every((s) => findCloseAtOrBefore(s.points, dates[0]!) !== null)) {
    return null;
  }

  let minPct = 0;
  let maxPct = 0;
  let benefitIdx = 0;
  let pressureIdx = 0;
  let watchIdx = 0;

  const series: AlignedScenarioSeries[] = validInputs.map((s) => {
    const baseClose = findCloseAtOrBefore(s.points, dates[0]!)!;
    const returns = dates.map((d, idx) => {
      if (idx === 0) return 0;
      const close = findCloseAtOrBefore(s.points, d) ?? baseClose;
      const pct = round1(((close - baseClose) / baseClose) * 100);
      if (pct < minPct) minPct = pct;
      if (pct > maxPct) maxPct = pct;
      return pct;
    });

    let colorVar: string;
    let dashed = false;
    if (s.impactDirection === 'benefit') {
      colorVar = BENEFIT_COLORS[benefitIdx % BENEFIT_COLORS.length]!;
      benefitIdx += 1;
    } else if (s.impactDirection === 'pressure') {
      colorVar = PRESSURE_COLORS[pressureIdx % PRESSURE_COLORS.length]!;
      dashed = true;
      pressureIdx += 1;
    } else {
      colorVar = WATCH_COLORS[watchIdx % WATCH_COLORS.length]!;
      dashed = watchIdx > 0;
      watchIdx += 1;
    }

    return {
      tvSymbol: s.tvSymbol,
      nameKo: s.nameKo,
      impactDirection: s.impactDirection,
      colorVar,
      dashed,
      returns,
      latestReturnPct: returns[returns.length - 1] ?? 0,
    };
  });

  const { axisMin, axisMax, yTicks } = buildNicePercentAxis(minPct, maxPct);

  return {
    dates,
    series,
    axisMin,
    axisMax,
    yTicks,
    anchoredAtPublish,
  };
}

export function formatReturnPct(pct: number): string {
  if (!Number.isFinite(pct)) return '0.0%';
  const rounded = round1(pct);
  if (rounded > 0) return `+${rounded.toFixed(1)}%`;
  if (rounded < 0) return `-${Math.abs(rounded).toFixed(1)}%`;
  return '0.0%';
}
