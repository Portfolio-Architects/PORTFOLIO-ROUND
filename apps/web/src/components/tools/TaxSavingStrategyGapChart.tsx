import {
  ACCOUNT_STRATEGY_LABELS,
  type AccountStrategyCode,
  type StrategySimulationResult,
} from '../../lib/tools/tax-saving-accounts.js';

export const STRATEGY_COLORS: Record<AccountStrategyCode, string> = {
  combo_optimal: 'var(--strat-combo)',
  pension_only: 'var(--strat-pension)',
  isa_only: 'var(--strat-isa)',
  direct_only: 'var(--strat-direct)',
};

function computeNiceGapTicks(minVal: number, maxVal: number): {
  domainMin: number;
  domainMax: number;
  ticks: number[];
} {
  const safeMin = Number.isFinite(minVal) ? minVal : 0;
  const safeMax = Number.isFinite(maxVal) ? maxVal : 0;
  const span = Math.max(1_000_000, safeMax - safeMin);
  const rawStep = span / 4;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow10;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * pow10;

  const domainMin = safeMin < 0 ? Math.floor(safeMin / step) * step : 0;
  const domainMax = safeMax > 0 ? Math.ceil(safeMax / step) * step : step;

  const ticks: number[] = [];
  for (let v = domainMin; v <= domainMax + step * 0.01; v += step) {
    ticks.push(Math.round(v));
  }
  if (!ticks.includes(0) && domainMin < 0 && domainMax > 0) {
    ticks.push(0);
    ticks.sort((a, b) => a - b);
  }
  return { domainMin, domainMax, ticks };
}

function formatGapTickKrw(krw: number, signed = true): string {
  if (!Number.isFinite(krw) || Math.abs(krw) < 5_000) return '0';
  const sign = signed ? (krw > 0 ? '+' : '−') : krw < 0 ? '−' : '';
  const absMan = Math.round(Math.abs(krw) / 10_000);
  if (absMan >= 10_000) {
    const eok = absMan / 10_000;
    const formatted = Number.isInteger(eok)
      ? eok.toLocaleString('ko-KR')
      : eok >= 10
        ? eok.toFixed(1)
        : eok.toFixed(2).replace(/\.?0+$/, '');
    return `${sign}${formatted}억`;
  }
  return `${sign}${absMan.toLocaleString('ko-KR')}만`;
}

export function StrategyGapChart({
  strategies,
  horizonYears,
  selectedStrategy,
}: {
  strategies: Record<AccountStrategyCode, StrategySimulationResult>;
  horizonYears: number;
  selectedStrategy: AccountStrategyCode;
}) {
  const taxSavingOrder: readonly Exclude<AccountStrategyCode, 'direct_only'>[] = [
    'isa_only',
    'pension_only',
    'combo_optimal',
  ];
  const legendOrder: readonly Exclude<AccountStrategyCode, 'direct_only'>[] = [
    'combo_optimal',
    'pension_only',
    'isa_only',
  ];

  const safeHorizon =
    Number.isFinite(horizonYears) && horizonYears >= 1 ? Math.round(horizonYears) : 1;
  const directCurve = strategies.direct_only.yearlyCurve;
  const buildGapSeries = (code: Exclude<AccountStrategyCode, 'direct_only'>) =>
    strategies[code].yearlyCurve.map((pt, idx) => {
      const diff = pt.netAfterTaxKrw - (directCurve[idx]?.netAfterTaxKrw ?? 0);
      return { year: pt.year, gapKrw: Number.isFinite(diff) ? diff : 0 };
    });
  const gapSeries: Record<
    Exclude<AccountStrategyCode, 'direct_only'>,
    Array<{ year: number; gapKrw: number }>
  > = {
    combo_optimal: buildGapSeries('combo_optimal'),
    pension_only: buildGapSeries('pension_only'),
    isa_only: buildGapSeries('isa_only'),
  };

  const allGaps = legendOrder.flatMap((code) => gapSeries[code].map((pt) => pt.gapKrw));
  const rawMin = Math.min(0, ...allGaps);
  const rawMax = Math.max(0, ...allGaps);
  const { domainMin, domainMax, ticks } = computeNiceGapTicks(rawMin, rawMax);
  const domainSpan = Math.max(1, domainMax - domainMin);

  const width = 560;
  const height = 240;
  const padLeft = 68;
  const padRight = 84;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (year: number) =>
    safeHorizon <= 1
      ? padLeft + plotW / 2
      : padLeft + ((year - 1) / (safeHorizon - 1)) * plotW;
  const yFor = (val: number) => padTop + plotH - ((val - domainMin) / domainSpan) * plotH;
  const zeroY = yFor(0);

  const activeFocus: Exclude<AccountStrategyCode, 'direct_only'> =
    selectedStrategy === 'direct_only' ? 'combo_optimal' : selectedStrategy;

  // Draw non-focused lines first, active focused line + soft area on top
  const renderOrder = [
    ...taxSavingOrder.filter((c) => c !== activeFocus),
    activeFocus,
  ];

  // Collision-safe right-edge endpoint labels (minimum 17px vertical spacing)
  const rawEndLabels = legendOrder.map((code) => {
    const pts = gapSeries[code];
    const last = pts[pts.length - 1];
    const gapVal = last?.gapKrw ?? 0;
    return {
      code,
      gapVal,
      targetY: yFor(gapVal),
      labelY: yFor(gapVal),
    };
  });
  rawEndLabels.sort((a, b) => a.targetY - b.targetY);
  const minLabelGap = 17;
  for (let i = 1; i < rawEndLabels.length; i += 1) {
    const prev = rawEndLabels[i - 1]!;
    const curr = rawEndLabels[i]!;
    if (curr.labelY - prev.labelY < minLabelGap) {
      curr.labelY = prev.labelY + minLabelGap;
    }
  }
  const maxLabelY = padTop + plotH + 4;
  const lastIdx = rawEndLabels.length - 1;
  if (lastIdx >= 0 && rawEndLabels[lastIdx]!.labelY > maxLabelY) {
    rawEndLabels[lastIdx]!.labelY = maxLabelY;
    for (let i = lastIdx - 1; i >= 0; i -= 1) {
      const next = rawEndLabels[i + 1]!;
      const curr = rawEndLabels[i]!;
      if (next.labelY - curr.labelY < minLabelGap) {
        curr.labelY = Math.max(padTop + 4, next.labelY - minLabelGap);
      }
    }
  }

  const activePts = gapSeries[activeFocus];
  const activeAreaD =
    activePts.length >= 2
      ? [
          `M ${xFor(activePts[0]!.year).toFixed(1)} ${zeroY.toFixed(1)}`,
          ...activePts.map((pt) => `L ${xFor(pt.year).toFixed(1)} ${yFor(pt.gapKrw).toFixed(1)}`),
          `L ${xFor(activePts[activePts.length - 1]!.year).toFixed(1)} ${zeroY.toFixed(1)}`,
          'Z',
        ].join(' ')
      : '';

  const xTicks =
    safeHorizon <= 1
      ? [1]
      : safeHorizon === 2
        ? [1, 2]
        : [1, Math.max(2, Math.round(safeHorizon / 2)), safeHorizon].filter(
            (v, idx, arr) => arr.indexOf(v) === idx,
          );

  return (
    <div
      data-testid="strategy-gap-chart"
      className="space-y-3 border-t border-[var(--border-hairline)] pt-5"
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
            미국 직투 대비 연도별 누적 격차
          </h3>
          <span className="text-[11px] font-medium text-[var(--ink-muted)]">
            0원 기준선 = 미국 직투 단독
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] text-[var(--ink-secondary)]">
          {legendOrder.map((code) => (
            <span key={code} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-[3px] w-3 rounded-full"
                style={{ backgroundColor: STRATEGY_COLORS[code] }}
              />
              <span className={code === activeFocus ? 'font-bold text-[var(--ink-primary)]' : ''}>
                {ACCOUNT_STRATEGY_LABELS[code]}
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="w-full overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="미국 직투 대비 3가지 절세 전략의 연도별 세후 누적 격차 그래프"
          className="block h-auto w-full min-w-[460px] sm:min-w-0"
        >
          {/* Subtle blush wash below 0 baseline when negative gap exists (e.g., early cancel) */}
          {domainMin < 0 && (
            <rect
              x={padLeft}
              y={zeroY}
              width={plotW}
              height={Math.max(0, padTop + plotH - zeroY)}
              fill="var(--semantic-pressure)"
              fillOpacity="0.05"
            />
          )}

          {/* Horizontal Gridlines & Nice Ticks */}
          {ticks.map((tick) => {
            const y = yFor(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={isZero ? 'var(--border-strong)' : 'var(--border-hairline)'}
                  strokeWidth={isZero ? '1.4' : '1'}
                  strokeDasharray={isZero ? '4 3' : undefined}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill={isZero ? 'var(--ink-primary)' : 'var(--ink-muted)'}
                  fontSize="12"
                  fontWeight={isZero ? '700' : '500'}
                  className="tabular-num"
                >
                  {formatGapTickKrw(tick, true)}
                </text>
              </g>
            );
          })}

          {/* Soft Area Fill Under Focused Strategy Curve */}
          {activeAreaD && (
            <path
              d={activeAreaD}
              fill={STRATEGY_COLORS[activeFocus]}
              fillOpacity="0.1"
            />
          )}

          {/* 3 Cumulative Advantage Curves */}
          {renderOrder.map((code) => {
            const pts = gapSeries[code];
            const isFocused = code === activeFocus;
            const pathD = pts
              .map(
                (pt, idx) =>
                  `${idx === 0 ? 'M' : 'L'} ${xFor(pt.year).toFixed(1)} ${yFor(pt.gapKrw).toFixed(1)}`,
              )
              .join(' ');
            const last = pts[pts.length - 1];
            return (
              <g key={code}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={STRATEGY_COLORS[code]}
                  strokeWidth={isFocused ? 2.8 : 1.9}
                  strokeOpacity={isFocused ? 1 : 0.78}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {last && (
                  <circle
                    cx={xFor(last.year)}
                    cy={yFor(last.gapKrw)}
                    r={isFocused ? 4.2 : 3}
                    fill={STRATEGY_COLORS[code]}
                    stroke="var(--surface-content)"
                    strokeWidth="1.5"
                  />
                )}
              </g>
            );
          })}

          {/* Collision-Free Right-Edge Final Gap Labels */}
          {rawEndLabels.map((item) => {
            const isFocused = item.code === activeFocus;
            return (
              <text
                key={`end-${item.code}`}
                x={width - padRight + 8}
                y={item.labelY + 4}
                textAnchor="start"
                fill={STRATEGY_COLORS[item.code]}
                fontSize={isFocused ? '12.5' : '11.5'}
                fontWeight={isFocused ? '800' : '600'}
                className="tabular-num"
              >
                {formatGapTickKrw(item.gapVal, true)}
              </text>
            );
          })}

          {/* X-Axis Year Labels */}
          {xTicks.map((yr) => (
            <text
              key={yr}
              x={xFor(yr)}
              y={height - 8}
              textAnchor="middle"
              fill="var(--ink-muted)"
              fontSize="12"
              className="tabular-num"
            >
              {yr}년차
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}
