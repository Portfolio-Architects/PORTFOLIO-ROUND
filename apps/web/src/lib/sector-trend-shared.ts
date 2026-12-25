import type { SectorCode } from '@second-order/shared/client';
import {
  formatTradingDateRange,
  round1,
  round2,
  SECTOR_FLOW_SPECS,
} from './sector-flow-shared.js';

export type SectorTrendRange = '1m' | '3m' | '1y' | '3y' | '5y';
export type SectorTrendSpan = '1y' | '5y';
export type SectorTrendInterval = '1d' | '1wk';
export type SectorTrendMetric = 'return' | 'flow_share' | 'per';

export const SECTOR_TREND_MAX_VISIBLE = 5;
export const SECTOR_PER_HISTORY_MIN_DAYS = 5;
export const SECTOR_TREND_CACHE_TTL_MS = 15 * 60 * 1000;

export const SECTOR_TREND_RANGE_DAYS: Readonly<Record<SectorTrendRange, number>> = {
  '1m': 22,
  '3m': 63,
  '1y': 252,
  '3y': 756,
  '5y': 1260,
};

export const SECTOR_TREND_RANGE_WEEKS: Readonly<Record<SectorTrendRange, number>> = {
  '1m': 5,
  '3m': 14,
  '1y': 53,
  '3y': 157,
  '5y': 262,
};

export function isLongTrendRange(range: SectorTrendRange): boolean {
  return range === '3y' || range === '5y';
}

export const SECTOR_TREND_RANGE_OPTIONS: ReadonlyArray<{
  value: SectorTrendRange;
  label: string;
  tradingDays: number;
}> = [
  { value: '1m', label: '1개월', tradingDays: 22 },
  { value: '3m', label: '3개월', tradingDays: 63 },
  { value: '1y', label: '1년', tradingDays: 252 },
  { value: '3y', label: '3년', tradingDays: 756 },
  { value: '5y', label: '5년', tradingDays: 1260 },
];

export interface SectorTrendSeries {
  ticker: string;
  label: string;
  colorHex: string;
  sectorCode: SectorCode;
  closes: number[];
  dollarVolumes: number[];
  sharePct5d: number[];
  latestDollarVolume?: number | null;
}

export interface SectorTrendBenchmark {
  ticker: 'SPY';
  label: 'S&P 500';
  closes: number[];
}

export interface SectorPerHistorySeries {
  dates: string[];
  minDatesForTab: number;
  ready: boolean;
  byTicker: Record<
    string,
    {
      trailingPe: Array<number | null>;
      forwardPe: Array<number | null>;
    }
  >;
}

export interface SectorTrendSnapshot {
  dates: string[];
  series: SectorTrendSeries[];
  benchmark: SectorTrendBenchmark | null;
  interval?: SectorTrendInterval;
  perHistory?: SectorPerHistorySeries;
  fetchedAt: string;
  stale: boolean;
  ssrTrimmed?: boolean;
}

export interface SlicedTrendLine {
  ticker: string;
  label: string;
  colorHex: string;
  sectorCode: SectorCode;
  values: Array<number | null>;
  dollarVolumes?: number[];
  forwardPeValues?: Array<number | null>;
  valueKind?: 'ttm' | 'fwd';
  latestValue: number | null;
  latestDollarVolume: number | null;
  latestForwardPe: number | null;
}

export interface SlicedTrendWindow {
  metric: SectorTrendMetric;
  range: SectorTrendRange;
  dates: string[];
  dateRangeDisplay: string;
  lines: SlicedTrendLine[];
  benchmarkValues: Array<number | null> | null;
  benchmarkLatest: number | null;
}

export interface TrendAxisTick {
  val: number;
  y: number;
  label: string;
}

export interface TrendDateTick {
  idx: number;
  x: number;
  label: string;
}

export interface TrendChartGeometry {
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  plotWidth: number;
  plotHeight: number;
  minVal: number;
  maxVal: number;
  zeroY: number | null;
  yTicks: TrendAxisTick[];
  xTicks: TrendDateTick[];
  xAt: (idx: number) => number;
  yAt: (val: number) => number;
  seriesPaths: Record<string, string>;
  benchmarkPath: string | null;
}

/**
 * Computes 5-trading-day rolling average of each sector's daily share (%)
 * of total 9-sector dollar volume.
 * Normalizing by daily total first cancels market-wide holiday/half-day drops,
 * and averaging over valid days preserves a 100% daily sum across sectors.
 */
export function computeRollingSharePct5d(
  dollarVolumesBySector: readonly (readonly number[])[],
  windowSize = 5,
): number[][] {
  if (!Array.isArray(dollarVolumesBySector) || dollarVolumesBySector.length === 0) return [];
  const dayCount = dollarVolumesBySector[0]?.length ?? 0;
  if (dayCount === 0) return dollarVolumesBySector.map(() => []);

  const win = Math.max(1, Math.floor(windowSize));
  const dayTotals = new Array<number>(dayCount).fill(0);
  const cleanVolumes = dollarVolumesBySector.map((row) =>
    Array.from({ length: dayCount }, (_, d) => {
      const v = row[d];
      const safe = typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
      dayTotals[d] = (dayTotals[d] ?? 0) + safe;
      return safe;
    }),
  );

  const dailyShares = cleanVolumes.map((row) =>
    row.map((v, d) => {
      const total = dayTotals[d] ?? 0;
      return total > 0 ? (v / total) * 100 : null;
    }),
  );

  return dailyShares.map((sectorShares) => {
    const out = new Array<number>(dayCount).fill(0);
    for (let d = 0; d < dayCount; d += 1) {
      const start = Math.max(0, d - win + 1);
      let sum = 0;
      let validCount = 0;
      for (let k = start; k <= d; k += 1) {
        const share = sectorShares[k];
        if (share !== null && share !== undefined) {
          sum += share;
          validCount += 1;
        }
      }
      out[d] = validCount > 0 ? round2(sum / validCount) : 0;
    }
    return out;
  });
}

function findLastNonNull(arr: readonly (number | null)[]): number | null {
  for (let i = arr.length - 1; i >= 0; i -= 1) {
    const v = arr[i];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

function normalizeReturns(closes: readonly number[]): Array<number | null> {
  let baseClose: number | null = null;
  for (const c of closes) {
    if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
      baseClose = c;
      break;
    }
  }
  if (baseClose === null) return closes.map(() => null);
  return closes.map((c) => {
    if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) return null;
    return round2(((c / baseClose) - 1) * 100);
  });
}

function formatTrendRangeHeader(startDate: string, endDate: string): string {
  if (startDate === endDate) return formatTrendDateShort(startDate, false);
  if (startDate.slice(0, 4) !== endDate.slice(0, 4)) {
    return `${formatTrendDateShort(startDate, true)}~${formatTrendDateShort(endDate, true)}`;
  }
  return formatTradingDateRange(startDate, endDate);
}

export function sliceTrendWindow(
  snapshot: SectorTrendSnapshot | null,
  range: SectorTrendRange,
  metric: SectorTrendMetric,
): SlicedTrendWindow {
  const days = SECTOR_TREND_RANGE_DAYS[range] ?? 63;

  if (!snapshot) {
    return {
      metric,
      range,
      dates: [],
      dateRangeDisplay: '',
      lines: [],
      benchmarkValues: null,
      benchmarkLatest: null,
    };
  }

  if (metric === 'per') {
    const per = snapshot.perHistory;
    if (!per || !Array.isArray(per.dates) || per.dates.length === 0) {
      return {
        metric,
        range,
        dates: [],
        dateRangeDisplay: '',
        lines: [],
        benchmarkValues: null,
        benchmarkLatest: null,
      };
    }
    const startIdx = Math.max(0, per.dates.length - days);
    const dates = per.dates.slice(startIdx);
    const lines: SlicedTrendLine[] = SECTOR_FLOW_SPECS.map((spec) => {
      const entry = Object.prototype.hasOwnProperty.call(per.byTicker, spec.ticker)
        ? per.byTicker[spec.ticker]
        : undefined;
      const trlSlice = (entry?.trailingPe ?? []).slice(startIdx);
      const fwdSlice = (entry?.forwardPe ?? []).slice(startIdx);
      const paddedTrl = Array.from({ length: dates.length }, (_, i) => {
        const v = trlSlice[i];
        return typeof v === 'number' && Number.isFinite(v) && v > 0 ? round2(v) : null;
      });
      const paddedFwd = Array.from({ length: dates.length }, (_, i) => {
        const v = fwdSlice[i];
        return typeof v === 'number' && Number.isFinite(v) && v > 0 ? round2(v) : null;
      });
      const hasTrailing = paddedTrl.some((v) => v !== null);
      const values = hasTrailing ? paddedTrl : paddedFwd;
      return {
        ticker: spec.ticker,
        label: spec.label,
        colorHex: spec.colorHex,
        sectorCode: spec.sectorCode,
        values,
        forwardPeValues: paddedFwd,
        valueKind: hasTrailing ? 'ttm' : 'fwd',
        latestValue: findLastNonNull(values),
        latestDollarVolume: null,
        latestForwardPe: findLastNonNull(paddedFwd),
      };
    });

    return {
      metric,
      range,
      dates,
      dateRangeDisplay:
        dates.length > 0 ? formatTrendRangeHeader(dates[0]!, dates[dates.length - 1]!) : '',
      lines,
      benchmarkValues: null,
      benchmarkLatest: null,
    };
  }

  if (!Array.isArray(snapshot.dates) || snapshot.dates.length === 0 || !Array.isArray(snapshot.series)) {
    return {
      metric,
      range,
      dates: [],
      dateRangeDisplay: '',
      lines: [],
      benchmarkValues: null,
      benchmarkLatest: null,
    };
  }

  const pointCount =
    snapshot.interval === '1wk'
      ? (SECTOR_TREND_RANGE_WEEKS[range] ?? 157)
      : days;
  const startIdx = Math.max(0, snapshot.dates.length - pointCount);
  const dates = snapshot.dates.slice(startIdx);
  const specOrder = new Map(SECTOR_FLOW_SPECS.map((s, idx) => [s.ticker, idx]));
  const orderedSeries = [...snapshot.series].sort(
    (a, b) => (specOrder.get(a.ticker) ?? 99) - (specOrder.get(b.ticker) ?? 99),
  );

  const lines: SlicedTrendLine[] = orderedSeries.map((s) => {
    const closes = s.closes.slice(startIdx);
    const dollarVolumes = s.dollarVolumes.slice(startIdx);
    const sharePct5d = s.sharePct5d.slice(startIdx);
    const values =
      metric === 'return'
        ? normalizeReturns(closes)
        : sharePct5d.map((v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? round2(v) : null));
    const latestDv =
      dollarVolumes.length > 0 && Number.isFinite(dollarVolumes[dollarVolumes.length - 1])
        ? dollarVolumes[dollarVolumes.length - 1]!
        : typeof s.latestDollarVolume === 'number' && Number.isFinite(s.latestDollarVolume)
          ? s.latestDollarVolume
          : null;
    return {
      ticker: s.ticker,
      label: s.label,
      colorHex: s.colorHex,
      sectorCode: s.sectorCode,
      values,
      dollarVolumes,
      latestValue: findLastNonNull(values),
      latestDollarVolume: latestDv,
      latestForwardPe: null,
    };
  });

  const benchmarkValues =
    metric === 'return' && snapshot.benchmark && snapshot.benchmark.closes.length === snapshot.dates.length
      ? normalizeReturns(snapshot.benchmark.closes.slice(startIdx))
      : null;

  return {
    metric,
    range,
    dates,
    dateRangeDisplay:
      dates.length > 0 ? formatTrendRangeHeader(dates[0]!, dates[dates.length - 1]!) : '',
    lines,
    benchmarkValues,
    benchmarkLatest: benchmarkValues ? findLastNonNull(benchmarkValues) : null,
  };
}

/**
 * Trims a full 1-year SectorTrendSnapshot down to the initial default 3m return view
 * for compact SSR island serialization (~11 KB vs ~95+ KB) while preserving exact default
 * 3m SVG geometry, #1 dollar-volume default ticker selection, PER tab readiness, and object shape.
 */
export function trimSectorTrendForSsr(
  snapshot: SectorTrendSnapshot | null,
  maxDays = SECTOR_TREND_RANGE_DAYS['3m'],
): SectorTrendSnapshot | null {
  if (!snapshot || !Array.isArray(snapshot.dates) || snapshot.dates.length === 0) {
    return snapshot;
  }
  const safeDays = Math.max(2, Math.floor(maxDays));
  const startIdx = Math.max(0, snapshot.dates.length - safeDays);
  const dates = snapshot.dates.slice(startIdx);
  const series: SectorTrendSeries[] = snapshot.series.map((s) => {
    const rawDv = s.dollarVolumes;
    const tailDv =
      rawDv.length > 0 && Number.isFinite(rawDv[rawDv.length - 1])
        ? rawDv[rawDv.length - 1]!
        : typeof s.latestDollarVolume === 'number' && Number.isFinite(s.latestDollarVolume)
          ? s.latestDollarVolume
          : null;
    return {
      ticker: s.ticker,
      label: s.label,
      colorHex: s.colorHex,
      sectorCode: s.sectorCode,
      closes: s.closes.slice(startIdx),
      dollarVolumes: [],
      sharePct5d: [],
      ...(tailDv !== null ? { latestDollarVolume: tailDv } : {}),
    };
  });
  const benchmark =
    snapshot.benchmark && snapshot.benchmark.closes.length === snapshot.dates.length
      ? {
          ...snapshot.benchmark,
          closes: snapshot.benchmark.closes.slice(startIdx),
        }
      : null;
  const perHistory: SectorPerHistorySeries | undefined = snapshot.perHistory
    ? {
        dates: [],
        minDatesForTab: snapshot.perHistory.minDatesForTab,
        ready: Boolean(snapshot.perHistory.ready),
        byTicker: {},
      }
    : undefined;

  return {
    dates,
    series,
    benchmark,
    ...(snapshot.interval ? { interval: snapshot.interval } : {}),
    ...(perHistory ? { perHistory } : {}),
    fetchedAt: snapshot.fetchedAt,
    stale: snapshot.stale,
    ssrTrimmed: true,
  };
}

export function pickDefaultVisibleTrendTickers(
  windowData: SlicedTrendWindow,
  metric: SectorTrendMetric,
): string[] {
  const valid = windowData.lines.filter(
    (line) => line.latestValue !== null && Number.isFinite(line.latestValue),
  );
  if (valid.length === 0) {
    return windowData.lines.slice(0, 4).map((l) => l.ticker);
  }

  const picked: string[] = [];
  const add = (ticker: string | undefined) => {
    if (ticker && !picked.includes(ticker)) picked.push(ticker);
  };

  const byValDesc = [...valid].sort(
    (a, b) => (b.latestValue! - a.latestValue!) || a.ticker.localeCompare(b.ticker),
  );

  if (metric === 'flow_share') {
    for (const line of byValDesc.slice(0, 4)) add(line.ticker);
    return picked;
  }

  if (metric === 'per') {
    for (const line of byValDesc.slice(0, 2)) add(line.ticker);
    const byValAsc = [...byValDesc].reverse();
    for (const line of byValAsc.slice(0, 2)) add(line.ticker);
    for (const line of byValDesc) {
      if (picked.length >= 4) break;
      add(line.ticker);
    }
    return picked.slice(0, 4);
  }

  // 'return': top 2 gainers + worst loser + #1 dollar-volume leader (deduped -> 3~4 sectors)
  for (const line of byValDesc.slice(0, 2)) add(line.ticker);
  const worst = byValDesc[byValDesc.length - 1];
  add(worst?.ticker);

  const byDvDesc = [...valid]
    .filter((l) => typeof l.latestDollarVolume === 'number' && l.latestDollarVolume > 0)
    .sort(
      (a, b) =>
        (b.latestDollarVolume! - a.latestDollarVolume!) || a.ticker.localeCompare(b.ticker),
    );
  add(byDvDesc[0]?.ticker);

  // Guarantee at least 3 distinct lines when >= 3 valid sectors exist
  for (const line of byValDesc) {
    if (picked.length >= 3) break;
    add(line.ticker);
  }
  return picked.slice(0, 4);
}

export function toggleVisibleTrendTicker(
  current: readonly string[],
  ticker: string,
  focusedTicker: string | null = null,
  maxVisible = SECTOR_TREND_MAX_VISIBLE,
): string[] {
  const limit = Math.max(1, Math.floor(maxVisible));
  if (current.includes(ticker)) {
    if (current.length <= 1) return [...current];
    return current.filter((t) => t !== ticker);
  }
  if (current.length < limit) {
    return [...current, ticker];
  }
  const evictIdx = current.findIndex((t) => t !== focusedTicker);
  const dropIdx = evictIdx === -1 ? 0 : evictIdx;
  return [...current.slice(0, dropIdx), ...current.slice(dropIdx + 1), ticker];
}

export function formatTrendDateShort(isoDate: string, includeYear = false): string {
  if (typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return includeYear ? `${parts[0]!.slice(2)}.${parts[1]}.${parts[2]}` : `${parts[1]}.${parts[2]}`;
}

export function formatTrendAxisTick(val: number, metric: SectorTrendMetric): string {
  if (!Number.isFinite(val)) return '';
  const clean = Math.abs(val) < 1e-6 ? 0 : val;
  const text = Number.isInteger(clean) ? String(clean) : round1(clean).toFixed(1);
  if (metric === 'return') {
    return clean > 0 ? `+${text}%` : `${text}%`;
  }
  if (metric === 'flow_share') {
    return `${text}%`;
  }
  return `${text}배`;
}

export function formatTrendValue(val: number | null, metric: SectorTrendMetric): string {
  if (val === null || !Number.isFinite(val)) return '--';
  const r = round1(val);
  if (metric === 'return') {
    if (r > 0) return `+${r.toFixed(1)}%`;
    if (r < 0) return `-${Math.abs(r).toFixed(1)}%`;
    return '0.0%';
  }
  if (metric === 'flow_share') {
    return `${r.toFixed(1)}%`;
  }
  return `${r.toFixed(1)}배`;
}

function chooseNiceStep(rawRange: number, targetTicks: number): number {
  if (!Number.isFinite(rawRange) || rawRange <= 0) return 1;
  const rough = rawRange / Math.max(1, targetTicks);
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  let step: number;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 2.5) step = 2.5;
  else if (norm <= 5) step = 5;
  else step = 10;
  return step * mag;
}

function buildSegmentedPath(
  values: readonly (number | null)[],
  xAt: (idx: number) => number,
  yAt: (val: number) => number,
): string {
  const parts: string[] = [];
  let segLen = 0;
  let lastCoord = '';
  const flushSingleton = () => {
    if (segLen === 1 && lastCoord) {
      parts.push(`L${lastCoord}`);
    }
    segLen = 0;
    lastCoord = '';
  };

  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (v === null || v === undefined || !Number.isFinite(v)) {
      flushSingleton();
      continue;
    }
    const coord = `${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`;
    parts.push(`${segLen > 0 ? 'L' : 'M'}${coord}`);
    segLen += 1;
    lastCoord = coord;
  }
  flushSingleton();
  return parts.join(' ');
}

export function computeTrendChartGeometry(params: {
  windowData: SlicedTrendWindow;
  visibleTickers: readonly string[];
  backgroundTickers?: readonly string[];
  width: number;
  height: number;
}): TrendChartGeometry | null {
  const { windowData, visibleTickers, backgroundTickers, width, height } = params;
  const n = windowData.dates.length;
  if (n < 2) return null;

  const safeW = Math.max(240, Math.round(width));
  const safeH = Math.max(160, Math.round(height));
  const axisPad = safeW < 420 ? 40 : 46;
  const padLeft = axisPad;
  const padRight = axisPad;
  const padTop = 12;
  const padBottom = 24;
  const plotWidth = Math.max(120, safeW - padLeft - padRight);
  const plotHeight = Math.max(96, safeH - padTop - padBottom);

  const plottedSet = new Set([...visibleTickers, ...(backgroundTickers ?? [])]);
  const activeLines = windowData.lines.filter((l) => plottedSet.has(l.ticker));

  let rawMin = Infinity;
  let rawMax = -Infinity;
  const pushVal = (v: number | null | undefined) => {
    if (typeof v === 'number' && Number.isFinite(v)) {
      if (v < rawMin) rawMin = v;
      if (v > rawMax) rawMax = v;
    }
  };

  for (const line of activeLines) {
    for (const v of line.values) pushVal(v);
  }
  if (windowData.metric === 'return') {
    pushVal(0);
    if (windowData.benchmarkValues) {
      for (const v of windowData.benchmarkValues) pushVal(v);
    }
  }

  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    rawMin = windowData.metric === 'return' ? -5 : 0;
    rawMax = windowData.metric === 'return' ? 5 : 25;
  }

  if (Math.abs(rawMax - rawMin) < 0.5) {
    const pad = windowData.metric === 'flow_share' ? 2 : 3;
    rawMin -= pad;
    rawMax += pad;
  } else {
    const margin = (rawMax - rawMin) * 0.08;
    rawMin -= margin;
    rawMax += margin;
  }

  if (windowData.metric !== 'return' && rawMin < 0) {
    rawMin = 0;
  }

  const step = chooseNiceStep(rawMax - rawMin, 4);
  let minVal = Math.floor(rawMin / step) * step;
  let maxVal = Math.ceil(rawMax / step) * step;
  if (windowData.metric !== 'return' && minVal < 0) minVal = 0;
  if (maxVal <= minVal) maxVal = minVal + step;

  const xAt = (idx: number) =>
    n <= 1 ? padLeft : padLeft + (Math.max(0, Math.min(n - 1, idx)) / (n - 1)) * plotWidth;
  const yAt = (val: number) =>
    padTop + ((maxVal - val) / (maxVal - minVal)) * plotHeight;

  const yTicks: TrendAxisTick[] = [];
  const tickCount = Math.min(8, Math.round((maxVal - minVal) / step));
  for (let i = 0; i <= tickCount; i += 1) {
    const val = round2(minVal + i * step);
    if (val > maxVal + 1e-4) break;
    yTicks.push({
      val,
      y: yAt(val),
      label: formatTrendAxisTick(val, windowData.metric),
    });
  }

  const zeroY =
    windowData.metric === 'return' && minVal <= 0 && maxVal >= 0 ? yAt(0) : null;

  const desiredXTicks = safeW < 380 ? 4 : 5;
  const xTickIndices = new Set<number>([0, n - 1]);
  for (let i = 1; i < desiredXTicks - 1; i += 1) {
    xTickIndices.add(Math.round((i / (desiredXTicks - 1)) * (n - 1)));
  }
  const spanYears =
    windowData.dates[0]?.slice(0, 4) !== windowData.dates[n - 1]?.slice(0, 4);
  const formatXDate = (iso: string) => {
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return spanYears && (windowData.range === '1y' || windowData.range === '3y' || windowData.range === '5y') && n > 65
      ? `${parts[0]!.slice(2)}.${parts[1]}`
      : `${parts[1]}.${parts[2]}`;
  };
  const xTicks: TrendDateTick[] = [...xTickIndices]
    .sort((a, b) => a - b)
    .map((idx) => ({
      idx,
      x: xAt(idx),
      label: formatXDate(windowData.dates[idx] ?? ''),
    }));

  const seriesPaths: Record<string, string> = {};
  for (const line of activeLines) {
    const d = buildSegmentedPath(line.values, xAt, yAt);
    if (d) seriesPaths[line.ticker] = d;
  }

  const benchmarkPath =
    windowData.benchmarkValues
      ? buildSegmentedPath(windowData.benchmarkValues, xAt, yAt) || null
      : null;

  return {
    padLeft,
    padRight,
    padTop,
    padBottom,
    plotWidth,
    plotHeight,
    minVal,
    maxVal,
    zeroY,
    yTicks,
    xTicks,
    xAt,
    yAt,
    seriesPaths,
    benchmarkPath,
  };
}
