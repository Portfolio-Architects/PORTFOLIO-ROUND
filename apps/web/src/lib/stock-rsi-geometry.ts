import type { StockChartPoint, StockChartRange } from './stock-chart.js';

export const RANGE_OPTIONS: Array<{ value: StockChartRange; label: string; tradingDays: number }> = [
  { value: '1m', label: '1개월', tradingDays: 22 },
  { value: '3m', label: '3개월', tradingDays: 65 },
  { value: '6m', label: '6개월', tradingDays: 130 },
  { value: '1y', label: '1년', tradingDays: 260 },
];

export function directionTextClass(dir: 'up' | 'down' | 'flat'): string {
  if (dir === 'up') return 'text-[var(--semantic-pressure)]';
  if (dir === 'down') return 'text-[var(--sector-cobalt)]';
  return 'text-[var(--ink-muted)]';
}

export function rsiTone(rsi: number | null): { label: string; badgeClass: string } {
  if (rsi === null || !Number.isFinite(rsi)) {
    return {
      label: '-',
      badgeClass: 'border-[var(--border-hairline)] bg-[var(--surface-recessed)] text-[var(--ink-muted)]',
    };
  }
  if (rsi >= 70) {
    return {
      label: '과매수',
      badgeClass:
        'border-[color-mix(in_srgb,var(--semantic-pressure)_35%,transparent)] bg-[color-mix(in_srgb,var(--semantic-pressure)_10%,transparent)] text-[var(--semantic-pressure)]',
    };
  }
  if (rsi <= 30) {
    return {
      label: '과매도',
      badgeClass:
        'border-[color-mix(in_srgb,var(--sector-cobalt)_35%,transparent)] bg-[color-mix(in_srgb,var(--sector-cobalt)_10%,transparent)] text-[var(--sector-cobalt)]',
    };
  }
  return {
    label: '중립',
    badgeClass: 'border-[var(--border-hairline)] bg-[var(--surface-recessed)] text-[var(--ink-secondary)]',
  };
}

export function formatStockPrice(price: number, currency: string): string {
  if (!Number.isFinite(price)) return '--';
  const normalized = Object.is(price, -0) ? 0 : price;
  const sign = normalized < 0 ? '-' : '';
  const abs = Math.abs(normalized);
  const cur = (typeof currency === 'string' && currency.trim() ? currency.trim() : 'USD').toUpperCase();
  if (cur === 'KRW') {
    const rounded = Math.round(abs);
    return `${rounded === 0 ? '' : sign}₩${rounded.toLocaleString('en-US')}`;
  }
  if (cur === 'JPY') {
    const rounded = Math.round(abs);
    return `${rounded === 0 ? '' : sign}¥${rounded.toLocaleString('en-US')}`;
  }
  if (cur === 'TWD') {
    const digits = abs >= 100 ? 0 : 1;
    const formatted = abs.toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    const effectiveSign = formatted === '0' || formatted === '0.0' ? '' : sign;
    return `${effectiveSign}NT$${formatted}`;
  }
  const formatted2 = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const effectiveSign = formatted2 === '0.00' ? '' : sign;
  if (cur === 'HKD') {
    return `${effectiveSign}HK$${formatted2}`;
  }
  if (cur === 'CNY' || cur === 'CNH') {
    return `${effectiveSign}CN¥${formatted2}`;
  }
  if (cur === 'EUR') {
    return `${effectiveSign}€${formatted2}`;
  }
  if (cur === 'USD') {
    return `${effectiveSign}$${formatted2}`;
  }
  return `${effectiveSign}${cur} ${formatted2}`;
}

export function formatSignedPct(rawPct: number): {
  pct: number;
  display: string;
  direction: 'up' | 'down' | 'flat';
} {
  if (!Number.isFinite(rawPct)) {
    return { pct: 0, display: '0.00%', direction: 'flat' };
  }
  const rounded = Math.round(rawPct * 100) / 100;
  if (rounded > 0) {
    return { pct: rounded, display: `+${rounded.toFixed(2)}%`, direction: 'up' };
  }
  if (rounded < 0) {
    return { pct: rounded, display: `-${Math.abs(rounded).toFixed(2)}%`, direction: 'down' };
  }
  return { pct: 0, display: '0.00%', direction: 'flat' };
}

export function formatCompactAxisPrice(price: number, currency: string): string {
  if (!Number.isFinite(price)) return '-';
  const normalized = Object.is(price, -0) ? 0 : price;
  const cur = (typeof currency === 'string' && currency.trim() ? currency.trim() : 'USD').toUpperCase();
  if (cur === 'KRW' || cur === 'JPY') {
    const rounded = Math.round(normalized);
    return (Object.is(rounded, -0) ? 0 : rounded).toLocaleString('en-US');
  }
  if (Math.abs(normalized) >= 100) {
    return normalized.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
  }
  const rounded2 = Math.round(normalized * 100) / 100;
  return (Object.is(rounded2, -0) ? 0 : rounded2).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDisplayDate(isoDate: string): string {
  return typeof isoDate === 'string' ? isoDate.replace(/-/g, '.') : '';
}

export function formatAxisDate(isoDate: string, range: StockChartRange): string {
  if (typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  if (range === '1y') return `${parts[0]!.slice(2)}.${parts[1]}`;
  return `${parts[1]}.${parts[2]}`;
}

export function formatVolume(vol: number): string {
  if (!Number.isFinite(vol) || vol <= 0) return '-';
  if (vol >= 1e9) return `${(vol / 1e9).toFixed(2)}B`;
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(2)}M`;
  if (vol >= 1e3) return `${Math.round(vol / 1e3).toLocaleString('en-US')}K`;
  return Math.round(vol).toLocaleString('en-US');
}

export interface StockRsiChartGeometry {
  xAt: (idx: number) => number;
  yPrice: (val: number) => number;
  yRsi: (val: number) => number;
  pricePath: string;
  areaPath: string;
  maPath: string;
  rsiPath: string;
  priceTicks: Array<{ val: number; y: number }>;
  dateTicks: Array<{ idx: number; x: number; label: string }>;
}

function buildSegmentedPath(
  points: readonly StockChartPoint[],
  readValue: (point: StockChartPoint) => number | null,
  xAt: (idx: number) => number,
  yAt: (val: number) => number,
): string {
  const segments: string[] = [];
  let open = false;
  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    const val = pt ? readValue(pt) : null;
    if (val === null || !Number.isFinite(val)) {
      open = false;
      continue;
    }
    segments.push(`${open ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(val).toFixed(1)}`);
    open = true;
  }
  return segments.join(' ');
}

export function computeStockRsiGeometry(params: {
  visiblePoints: readonly StockChartPoint[];
  padLeft: number;
  padTop: number;
  plotWidth: number;
  priceHeight: number;
  rsiTop: number;
  rsiHeight: number;
  svgWidth: number;
  range: StockChartRange;
}): StockRsiChartGeometry | null {
  const { visiblePoints, padLeft, padTop, plotWidth, priceHeight, rsiTop, rsiHeight, svgWidth, range } =
    params;
  if (
    !Array.isArray(visiblePoints) ||
    visiblePoints.length < 2 ||
    !Number.isFinite(padLeft) ||
    !Number.isFinite(padTop) ||
    !Number.isFinite(rsiTop) ||
    !Number.isFinite(plotWidth) ||
    plotWidth <= 0 ||
    !Number.isFinite(priceHeight) ||
    priceHeight <= 0 ||
    !Number.isFinite(rsiHeight) ||
    rsiHeight <= 0
  ) {
    return null;
  }

  const MAX_SAFE_PRICE = 1e150;
  const clampPrice = (v: number) => Math.max(-MAX_SAFE_PRICE, Math.min(MAX_SAFE_PRICE, v));
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const p of visiblePoints) {
    if (!p) continue;
    if (Number.isFinite(p.close)) {
      const c = clampPrice(p.close);
      if (c < minVal) minVal = c;
      if (c > maxVal) maxVal = c;
    }
    if (p.ma20 !== null && Number.isFinite(p.ma20)) {
      const m = clampPrice(p.ma20);
      if (m < minVal) minVal = m;
      if (m > maxVal) maxVal = m;
    }
  }
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return null;

  const span = maxVal - minVal;
  const pad = span > 0 ? span * 0.1 : Math.max(1, Math.abs(maxVal) * 0.05);
  const yMin = minVal >= 0 ? Math.max(0, minVal - pad) : minVal - pad;
  const yMax = maxVal + pad;
  const yRange = Math.max(1e-6, yMax - yMin);

  const xAt = (idx: number) =>
    padLeft + (visiblePoints.length > 1 ? (idx / (visiblePoints.length - 1)) * plotWidth : plotWidth / 2);
  const yPrice = (val: number) =>
    padTop + (1 - ((Number.isFinite(val) ? clampPrice(val) : yMin) - yMin) / yRange) * priceHeight;
  const yRsi = (val: number) =>
    rsiTop + (1 - Math.max(0, Math.min(100, Number.isFinite(val) ? val : 50)) / 100) * rsiHeight;

  const pricePath = buildSegmentedPath(visiblePoints, (p) => p.close, xAt, yPrice);
  const finitePriceIndices: number[] = [];
  for (let i = 0; i < visiblePoints.length; i += 1) {
    const pt = visiblePoints[i];
    if (pt && Number.isFinite(pt.close)) finitePriceIndices.push(i);
  }
  const areaPath =
    finitePriceIndices.length >= 2 && pricePath
      ? `${pricePath} L${xAt(finitePriceIndices[finitePriceIndices.length - 1]!).toFixed(1)},${(padTop + priceHeight).toFixed(1)} L${xAt(finitePriceIndices[0]!).toFixed(1)},${(padTop + priceHeight).toFixed(1)} Z`
      : '';

  const maPath = buildSegmentedPath(visiblePoints, (p) => p.ma20, xAt, yPrice);
  const rsiPath = buildSegmentedPath(visiblePoints, (p) => p.rsi14, xAt, yRsi);

  const priceTicks = [0, 0.33, 0.67, 1].map((frac) => ({
    val: yMax - frac * yRange,
    y: padTop + frac * priceHeight,
  }));

  const tickCount = svgWidth < 460 ? 4 : 5;
  const dateTicks: Array<{ idx: number; x: number; label: string }> = [];
  for (let t = 0; t < tickCount; t += 1) {
    const idx = Math.round((t / (tickCount - 1)) * (visiblePoints.length - 1));
    if (dateTicks.some((existing) => existing.idx === idx)) continue;
    dateTicks.push({
      idx,
      x: xAt(idx),
      label: formatAxisDate(visiblePoints[idx]!.date, range),
    });
  }

  return {
    xAt,
    yPrice,
    yRsi,
    pricePath,
    areaPath,
    maPath,
    rsiPath,
    priceTicks,
    dateTicks,
  };
}
