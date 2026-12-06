import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  formatSignedPct,
  formatStockPrice,
  type StockChartPoint,
  type StockChartRange,
  type StockChartSnapshot,
} from '../lib/stock-chart.js';
import {
  fetchClientStockChart,
  getClientCachedStockChart,
  seedClientStockChartCache,
} from '../lib/stock-chart-client-cache.js';

interface StockRsiChartProps {
  tvSymbol: string;
  companyName: string;
  initialSnapshot?: StockChartSnapshot | null;
  compact?: boolean;
  hideCompanyIdentity?: boolean;
  noticeText?: string;
}

const RANGE_OPTIONS: Array<{ value: StockChartRange; label: string; tradingDays: number }> = [
  { value: '1m', label: '1개월', tradingDays: 22 },
  { value: '3m', label: '3개월', tradingDays: 65 },
  { value: '6m', label: '6개월', tradingDays: 130 },
  { value: '1y', label: '1년', tradingDays: 260 },
];

function directionTextClass(dir: 'up' | 'down' | 'flat'): string {
  if (dir === 'up') return 'text-[var(--semantic-pressure)]';
  if (dir === 'down') return 'text-[var(--sector-cobalt)]';
  return 'text-[var(--ink-muted)]';
}

function rsiTone(rsi: number | null): { label: string; badgeClass: string } {
  if (rsi === null) {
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

function formatCompactAxisPrice(price: number, currency: string): string {
  const cur = (currency || 'USD').toUpperCase();
  if (cur === 'KRW' || cur === 'JPY') {
    return Math.round(price).toLocaleString('en-US');
  }
  if (price >= 100) {
    return price.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
  }
  return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDisplayDate(isoDate: string): string {
  return isoDate.replace(/-/g, '.');
}

function formatAxisDate(isoDate: string, range: StockChartRange): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  if (range === '1y') return `${parts[0]!.slice(2)}.${parts[1]}`;
  return `${parts[1]}.${parts[2]}`;
}

function formatVolume(vol: number): string {
  if (!Number.isFinite(vol) || vol <= 0) return '-';
  if (vol >= 1e9) return `${(vol / 1e9).toFixed(2)}B`;
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(2)}M`;
  if (vol >= 1e3) return `${Math.round(vol / 1e3).toLocaleString('en-US')}K`;
  return Math.round(vol).toLocaleString('en-US');
}

export function StockRsiChart({
  tvSymbol,
  companyName,
  initialSnapshot = null,
  compact = false,
  hideCompanyIdentity = false,
  noticeText = '참고용 지표이며 매매 권유가 아닙니다.',
}: StockRsiChartProps) {
  const [snapshot, setSnapshot] = useState<StockChartSnapshot | null>(initialSnapshot);
  const snapshotRef = useRef<StockChartSnapshot | null>(initialSnapshot);
  snapshotRef.current = snapshot;
  const [loading, setLoading] = useState<boolean>(!initialSnapshot);
  const [error, setError] = useState<boolean>(false);
  const [range, setRange] = useState<StockChartRange>('6m');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const [svgWidth, setSvgWidth] = useState<number>(720);
  const gradId = useId().replace(/:/g, '');

  useEffect(() => {
    let cancelled = false;

    const revalidateInBackground = () => {
      void fetchClientStockChart(tvSymbol, { refresh: true }).then((fresh) => {
        if (cancelled || !fresh) return;
        setSnapshot(fresh);
        setError(false);
      });
    };

    if (initialSnapshot) {
      seedClientStockChartCache(initialSnapshot);
      setLoading(false);
      if (initialSnapshot.stale) {
        revalidateInBackground();
      }
      return () => {
        cancelled = true;
      };
    }

    const clientCached = getClientCachedStockChart(tvSymbol);
    if (clientCached) {
      setSnapshot(clientCached);
      setError(false);
      setLoading(false);
      if (clientCached.stale) {
        revalidateInBackground();
      }
      return () => {
        cancelled = true;
      };
    }

    setError(false);
    setLoading(true);
    void fetchClientStockChart(tvSymbol, { refresh: false }).then((data) => {
      if (cancelled) return;
      if (data) {
        setSnapshot(data);
        setError(false);
        setLoading(false);
        if (data.stale) {
          revalidateInBackground();
        }
      } else {
        if (!snapshotRef.current) setError(true);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [initialSnapshot, tvSymbol]);

  useEffect(() => {
    const el = chartWrapRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next >= 220) setSvgWidth(next);
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visiblePoints = useMemo<StockChartPoint[]>(() => {
    if (!snapshot || snapshot.points.length === 0) return [];
    const opt = RANGE_OPTIONS.find((r) => r.value === range) ?? RANGE_OPTIONS[2]!;
    return snapshot.points.slice(-opt.tradingDays);
  }, [range, snapshot]);

  // Reset hover index when visible points change
  useEffect(() => {
    setHoverIdx(null);
  }, [range, tvSymbol]);

  const tvUrl = `https://www.tradingview.com/symbols/${encodeURIComponent(tvSymbol.replace(':', '-'))}/`;

  const activePoint =
    hoverIdx !== null && visiblePoints[hoverIdx]
      ? visiblePoints[hoverIdx]!
      : visiblePoints.length > 0
        ? visiblePoints[visiblePoints.length - 1]!
        : null;

  const firstPoint = visiblePoints[0] ?? null;
  const periodChange = useMemo(() => {
    if (!firstPoint || !activePoint || firstPoint.close <= 0) {
      return { pct: 0, display: '0.00%', direction: 'flat' as const };
    }
    const rawPct = ((activePoint.close - firstPoint.close) / firstPoint.close) * 100;
    return formatSignedPct(rawPct);
  }, [activePoint, firstPoint]);

  const rangeStats = useMemo(() => {
    if (visiblePoints.length === 0) return null;
    let minLow = Infinity;
    let maxHigh = -Infinity;
    for (const p of visiblePoints) {
      if (p.low < minLow) minLow = p.low;
      if (p.high > maxHigh) maxHigh = p.high;
    }
    return { minLow, maxHigh };
  }, [visiblePoints]);

  // Layout geometry
  const padLeft = 8;
  const padRight = svgWidth < 460 ? 54 : 66;
  const padTop = 14;
  const priceHeight = compact ? 175 : 228;
  const panelGap = 24;
  const rsiTop = padTop + priceHeight + panelGap;
  const rsiHeight = compact ? 78 : 96;
  const xAxisHeight = 22;
  const totalHeight = rsiTop + rsiHeight + xAxisHeight;
  const plotWidth = Math.max(120, svgWidth - padLeft - padRight);

  const chartGeometry = useMemo(() => {
    if (visiblePoints.length < 2) return null;

    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const p of visiblePoints) {
      if (p.close < minVal) minVal = p.close;
      if (p.close > maxVal) maxVal = p.close;
      if (p.ma20 !== null) {
        if (p.ma20 < minVal) minVal = p.ma20;
        if (p.ma20 > maxVal) maxVal = p.ma20;
      }
    }
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return null;
    const span = maxVal - minVal;
    const pad = span > 0 ? span * 0.1 : Math.max(1, maxVal * 0.05);
    const yMin = Math.max(0, minVal - pad);
    const yMax = maxVal + pad;
    const yRange = Math.max(1e-6, yMax - yMin);

    const xAt = (idx: number) =>
      padLeft + (visiblePoints.length > 1 ? (idx / (visiblePoints.length - 1)) * plotWidth : plotWidth / 2);
    const yPrice = (val: number) => padTop + (1 - (val - yMin) / yRange) * priceHeight;
    const yRsi = (val: number) => rsiTop + (1 - Math.max(0, Math.min(100, val)) / 100) * rsiHeight;

    const priceCoords = visiblePoints.map((p, idx) => ({
      x: xAt(idx),
      y: yPrice(p.close),
    }));
    const pricePath = priceCoords
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${pricePath} L${priceCoords[priceCoords.length - 1]!.x.toFixed(1)},${(padTop + priceHeight).toFixed(1)} L${priceCoords[0]!.x.toFixed(1)},${(padTop + priceHeight).toFixed(1)} Z`;

    const maSegments: string[] = [];
    let maOpen = false;
    for (let i = 0; i < visiblePoints.length; i += 1) {
      const ma = visiblePoints[i]!.ma20;
      if (ma === null) {
        maOpen = false;
        continue;
      }
      const cmd = maOpen ? 'L' : 'M';
      maSegments.push(`${cmd}${xAt(i).toFixed(1)},${yPrice(ma).toFixed(1)}`);
      maOpen = true;
    }
    const maPath = maSegments.join(' ');

    const rsiSegments: string[] = [];
    let rsiOpen = false;
    for (let i = 0; i < visiblePoints.length; i += 1) {
      const r = visiblePoints[i]!.rsi14;
      if (r === null) {
        rsiOpen = false;
        continue;
      }
      const cmd = rsiOpen ? 'L' : 'M';
      rsiSegments.push(`${cmd}${xAt(i).toFixed(1)},${yRsi(r).toFixed(1)}`);
      rsiOpen = true;
    }
    const rsiPath = rsiSegments.join(' ');

    const priceTicks = [0, 0.33, 0.67, 1].map((frac) => {
      const val = yMax - frac * yRange;
      return { val, y: padTop + frac * priceHeight };
    });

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
  }, [padLeft, padTop, plotWidth, priceHeight, range, rsiHeight, rsiTop, svgWidth, visiblePoints]);

  const handlePointer = (clientX: number, rect: DOMRect) => {
    if (visiblePoints.length < 2) return;
    const relX = clientX - rect.left - padLeft;
    const clamped = Math.max(0, Math.min(plotWidth, relX));
    const idx = Math.round((clamped / plotWidth) * (visiblePoints.length - 1));
    setHoverIdx(idx);
  };

  const lineStrokeColor =
    periodChange.direction === 'down' ? 'var(--sector-cobalt)' : 'var(--semantic-pressure)';
  const currentRsiInfo = rsiTone(activePoint?.rsi14 ?? null);
  const activeIdx =
    hoverIdx !== null && visiblePoints[hoverIdx]
      ? hoverIdx
      : visiblePoints.length > 0
        ? visiblePoints.length - 1
        : null;

  return (
    <div
      data-testid="stock-rsi-chart"
      data-tv-symbol={tvSymbol}
      className="round-anchor-card p-4 sm:p-5"
    >
      {/* Top Row: Price, Period Return, RSI(14) Readout + Range Switcher + TradingView Link */}
      <div className="flex flex-col gap-2.5 border-b border-[var(--border-hairline)] pb-3.5 md:flex-row md:items-start md:justify-between md:gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {hideCompanyIdentity ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand-coral)]"
                  aria-hidden="true"
                />
                <span>주가 · RSI(14)</span>
              </span>
            ) : (
              <>
                <span className="text-xs font-bold text-[var(--ink-secondary)]">{companyName}</span>
                <span className="font-mono-num text-[11px] font-medium text-[var(--ink-muted)]">
                  {tvSymbol}
                </span>
              </>
            )}
            {activePoint && (
              <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                {formatDisplayDate(activePoint.date)}
              </span>
            )}
          </div>

          {snapshot && activePoint ? (
            <div className="mt-1.5 flex items-center justify-between gap-1.5 md:justify-start md:items-baseline md:gap-2.5">
              <div className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap md:gap-2">
                <span
                  data-testid="stock-chart-price"
                  className="font-mono-num text-[19px] font-extrabold leading-none tracking-[-0.03em] text-[var(--ink-primary)] min-[390px]:text-[21px] md:text-[28px] md:tracking-[-0.02em]"
                >
                  {formatStockPrice(activePoint.close, snapshot.currency)}
                </span>
                <span
                  className={`font-mono-num text-[12px] font-bold tracking-[-0.02em] min-[390px]:text-[13px] md:text-sm md:tracking-normal ${directionTextClass(periodChange.direction)}`}
                >
                  {periodChange.display}
                </span>
              </div>
              <span
                data-testid="stock-chart-rsi-badge"
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-semibold min-[390px]:text-[10.5px] md:px-2 md:text-[11px] ${currentRsiInfo.badgeClass}`}
              >
                <span className="font-mono-num">
                  RSI<span className="hidden min-[430px]:inline">(14)</span>{' '}
                  {activePoint.rsi14 !== null ? activePoint.rsi14.toFixed(1) : '--'}
                </span>
                {activePoint.rsi14 !== null && <span>{currentRsiInfo.label}</span>}
              </span>
            </div>
          ) : (
            <div className="mt-1.5 h-7 w-44 animate-pulse rounded bg-[var(--surface-recessed)]" />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 md:shrink-0 md:flex-col md:items-end md:gap-2">
          <div
            role="group"
            aria-label="주가 차트 기간"
            className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5"
          >
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-chart-range={opt.value}
                  aria-pressed={active}
                  onClick={() => setRange(opt.value)}
                  className={`rounded-[6px] border px-2 py-1 text-[11px] font-semibold transition-colors duration-150 sm:px-2.5 sm:text-xs ${
                    active
                      ? 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <a
            href={tvUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current sm:text-xs"
          >
            <span className="sm:hidden">TradingView ↗</span>
            <span className="hidden sm:inline">TradingView에서 크게 보기</span>
          </a>
        </div>
      </div>

      {/* Main Dual-Panel Chart Area */}
      <div ref={chartWrapRef} className="mt-3 w-full">
        {loading && !snapshot ? (
          <div
            role="status"
            aria-label="일봉 시세와 RSI(14) 차트 불러오는 중"
            className="flex flex-col justify-between rounded-lg bg-[var(--surface-canvas)]/70 p-3"
            style={{ height: `${totalHeight}px` }}
          >
            <div className="flex flex-1 flex-col justify-between py-2">
              <div className="h-px w-full bg-[var(--border-hairline)]/80" />
              <div className="h-20 w-full animate-pulse rounded-md bg-[var(--surface-recessed)]" />
              <div className="h-px w-full bg-[var(--border-hairline)]/80" />
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <div className="h-2.5 w-12 animate-pulse rounded bg-[var(--surface-recessed)]" />
              <div className="h-12 w-full animate-pulse rounded-md bg-[var(--surface-recessed)]" />
            </div>
          </div>
        ) : error && !snapshot ? (
          <div
            className="flex flex-col items-center justify-center gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-4 text-center"
            style={{ height: `${Math.min(260, totalHeight)}px` }}
          >
            <p className="text-xs leading-[1.6] text-[var(--ink-secondary)]">
              일봉 시세를 일시적으로 불러오지 못했습니다. TradingView에서 바로 차트를 확인할 수 있습니다.
            </p>
            <a
              href={tvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-[var(--accent-border)] bg-[var(--surface-accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:border-[var(--accent-ink)]"
            >
              TradingView에서 차트 열기
            </a>
          </div>
        ) : chartGeometry && snapshot ? (
          <svg
            width={svgWidth}
            height={totalHeight}
            viewBox={`0 0 ${svgWidth} ${totalHeight}`}
            role="img"
            aria-label={`${companyName} (${tvSymbol}) 일봉 주가 및 RSI(14) 차트`}
            className="block w-full select-none touch-none overflow-visible"
            onPointerMove={(e) => handlePointer(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerDown={(e) => handlePointer(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={`price-area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={lineStrokeColor} stopOpacity="0.16" />
                <stop offset="100%" stopColor={lineStrokeColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Price Gridlines & Right Axis Price Labels */}
            {chartGeometry.priceTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={padLeft + plotWidth}
                  y2={tick.y}
                  stroke="var(--border-hairline)"
                  strokeDasharray={idx === chartGeometry.priceTicks.length - 1 ? undefined : '2 3'}
                />
                <text
                  x={padLeft + plotWidth + 8}
                  y={tick.y + 3.5}
                  fill="var(--ink-muted)"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {formatCompactAxisPrice(tick.val, snapshot.currency)}
                </text>
              </g>
            ))}

            {/* Price Area + MA20 + Close Line */}
            <path d={chartGeometry.areaPath} fill={`url(#price-area-${gradId})`} />
            {chartGeometry.maPath && (
              <path
                d={chartGeometry.maPath}
                fill="none"
                stroke="var(--ink-muted)"
                strokeWidth="1.25"
                strokeDasharray="4 3"
                opacity="0.65"
              />
            )}
            <path
              d={chartGeometry.pricePath}
              fill="none"
              stroke={lineStrokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* RSI(14) Panel Header Label */}
            <text
              x={padLeft}
              y={rsiTop - 7}
              fill="var(--ink-muted)"
              fontSize="10"
              fontWeight="600"
              className="font-mono-num"
            >
              RSI(14)
            </text>

            {/* RSI 30-70 Neutral Zone */}
            <rect
              x={padLeft}
              y={chartGeometry.yRsi(70)}
              width={plotWidth}
              height={chartGeometry.yRsi(30) - chartGeometry.yRsi(70)}
              fill="var(--surface-recessed)"
              opacity="0.7"
            />

            {/* RSI Reference Lines: 70 / 50 / 30 */}
            {[
              { level: 70, color: 'var(--semantic-pressure)', dash: '3 3', opacity: 0.55 },
              { level: 50, color: 'var(--border-strong)', dash: '2 4', opacity: 0.7 },
              { level: 30, color: 'var(--sector-cobalt)', dash: '3 3', opacity: 0.55 },
            ].map((refLine) => {
              const y = chartGeometry.yRsi(refLine.level);
              return (
                <g key={refLine.level}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={padLeft + plotWidth}
                    y2={y}
                    stroke={refLine.color}
                    strokeDasharray={refLine.dash}
                    opacity={refLine.opacity}
                  />
                  <text
                    x={padLeft + plotWidth + 8}
                    y={y + 3.5}
                    fill="var(--ink-muted)"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    {refLine.level}
                  </text>
                </g>
              );
            })}

            {/* RSI Bottom Baseline */}
            <line
              x1={padLeft}
              y1={rsiTop + rsiHeight}
              x2={padLeft + plotWidth}
              y2={rsiTop + rsiHeight}
              stroke="var(--border-hairline)"
            />

            {/* RSI(14) Polyline */}
            {chartGeometry.rsiPath && (
              <path
                d={chartGeometry.rsiPath}
                fill="none"
                stroke="var(--brand-coral)"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Shared X-Axis Date Labels */}
            {chartGeometry.dateTicks.map((tick, idx) => (
              <text
                key={tick.idx}
                x={tick.x}
                y={rsiTop + rsiHeight + 16}
                textAnchor={
                  idx === 0
                    ? 'start'
                    : idx === chartGeometry.dateTicks.length - 1
                      ? 'end'
                      : 'middle'
                }
                fill="var(--ink-muted)"
                fontSize="10"
                className="font-mono-num"
              >
                {tick.label}
              </text>
            ))}

            {/* Interactive Crosshair & Active Point Dots */}
            {activeIdx !== null && activePoint && (
              <g pointerEvents="none">
                {hoverIdx !== null && (
                  <line
                    x1={chartGeometry.xAt(activeIdx)}
                    y1={padTop}
                    x2={chartGeometry.xAt(activeIdx)}
                    y2={rsiTop + rsiHeight}
                    stroke="var(--ink-muted)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.7"
                  />
                )}
                <circle
                  cx={chartGeometry.xAt(activeIdx)}
                  cy={chartGeometry.yPrice(activePoint.close)}
                  r={hoverIdx !== null ? 4.5 : 3.5}
                  fill={lineStrokeColor}
                  stroke="var(--surface-content)"
                  strokeWidth="2"
                />
                {activePoint.rsi14 !== null && (
                  <circle
                    cx={chartGeometry.xAt(activeIdx)}
                    cy={chartGeometry.yRsi(activePoint.rsi14)}
                    r={hoverIdx !== null ? 4 : 3}
                    fill="var(--brand-coral)"
                    stroke="var(--surface-content)"
                    strokeWidth="1.75"
                  />
                )}
              </g>
            )}
          </svg>
        ) : null}
      </div>

      {/* Compact Legend & Key Range Stats */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--ink-muted)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-[2px] w-3 rounded-full"
              style={{ backgroundColor: lineStrokeColor }}
            />
            <span>종가</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-3 border-t border-dashed border-[var(--ink-muted)]" />
            <span>20일 이동평균</span>
            {activePoint?.ma20 !== null && activePoint?.ma20 !== undefined && snapshot && (
              <span className="font-mono-num text-[var(--ink-secondary)]">
                {formatStockPrice(activePoint.ma20, snapshot.currency)}
              </span>
            )}
          </span>
          {rangeStats && snapshot && (
            <span>
              기간 최고{' '}
              <span className="font-mono-num text-[var(--ink-secondary)]">
                {formatStockPrice(rangeStats.maxHigh, snapshot.currency)}
              </span>{' '}
              · 최저{' '}
              <span className="font-mono-num text-[var(--ink-secondary)]">
                {formatStockPrice(rangeStats.minLow, snapshot.currency)}
              </span>
            </span>
          )}
          {activePoint && activePoint.volume > 0 && (
            <span>
              거래량{' '}
              <span className="font-mono-num text-[var(--ink-secondary)]">
                {formatVolume(activePoint.volume)}
              </span>
            </span>
          )}
        </div>
        <span>{noticeText}</span>
      </div>
    </div>
  );
}
