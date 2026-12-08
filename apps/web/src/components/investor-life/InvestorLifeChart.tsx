import { useCallback, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatKrwMan } from '../../lib/investor-life/birth.js';
import type { NetWorthPoint } from '../../lib/investor-life/types.js';

interface InvestorLifeChartProps {
  history: readonly NetWorthPoint[];
  birthTierShortLabel: string;
}

/**
 * Signed pseudo-log compression when max net worth is huge compared to small early years,
 * while staying strictly monotonic and smooth across negative debt and positive wealth.
 */
function transformValue(val: number, useLog: boolean): number {
  if (!useLog) return val;
  const sign = val < 0 ? -1 : 1;
  return sign * Math.log10(1 + Math.abs(val) / 5000);
}

export function InvestorLifeChart({ history, birthTierShortLabel }: InvestorLifeChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    const width = 680;
    const height = 296;
    const padL = 62;
    const padR = 22;
    const padT = 46;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const safeHistory = history.length > 0 ? history : [];
    const allRaw = safeHistory.flatMap((p) => [p.netWorthMan, p.baselineNetWorthMan, 0]);
    const minRaw = Math.min(0, ...allRaw);
    const maxRaw = Math.max(10000, ...allRaw);

    // Use smooth signed log scale if peak exceeds 15억 so early 20s-30s trajectory stays readable
    const useLog = maxRaw >= 150000;
    const minT = transformValue(minRaw, useLog);
    const maxT = transformValue(maxRaw, useLog);
    const spanT = Math.max(1e-6, maxT - minT);
    const paddedMinT = minT - spanT * 0.06;
    const paddedMaxT = maxT + spanT * 0.08;

    const toX = (idx: number) =>
      padL + (safeHistory.length > 1 ? (idx / (safeHistory.length - 1)) * plotW : 0);
    const toY = (val: number) => {
      const tv = transformValue(val, useLog);
      return padT + ((paddedMaxT - tv) / (paddedMaxT - paddedMinT)) * plotH;
    };

    const playerPath = safeHistory
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(pt.netWorthMan).toFixed(1)}`)
      .join(' ');

    const baselinePath = safeHistory
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(pt.baselineNetWorthMan).toFixed(1)}`,
      )
      .join(' ');

    const zeroY = toY(0);
    const areaPath =
      safeHistory.length > 1
        ? `${playerPath} L ${toX(safeHistory.length - 1).toFixed(1)} ${Math.min(padT + plotH, zeroY).toFixed(1)} L ${toX(0).toFixed(1)} ${Math.min(padT + plotH, zeroY).toFixed(1)} Z`
        : '';

    // Clean Y ticks
    const tickCandidates = useLog
      ? [minRaw < -1000 ? -10000 : null, 0, 10000, 50000, 100000, 250000, 500000, 1000000].filter(
          (v): v is number => v !== null && v >= minRaw * 1.1 && v <= maxRaw * 1.05,
        )
      : [
          minRaw < -1000 ? Math.round(minRaw / 5000) * 5000 : 0,
          Math.round((maxRaw * 0.33) / 5000) * 5000,
          Math.round((maxRaw * 0.67) / 5000) * 5000,
          Math.round(maxRaw / 5000) * 5000,
        ];

    const yTicks = Array.from(new Set(tickCandidates))
      .sort((a, b) => a - b)
      .map((val) => ({
        val,
        y: toY(val),
        label: formatKrwMan(val, { compact: true }),
      }));

    // Dynamic X ticks for 0..finalAge (step 10 up to 85, step 20 for 86..132)
    const maxAge = safeHistory[safeHistory.length - 1]?.age ?? 60;
    const ageStep = maxAge > 85 ? 20 : 10;
    const xTicks = safeHistory
      .map((pt, idx) => ({ age: pt.age, year: pt.year, idx, x: toX(idx) }))
      .filter(
        (item, idx, arr) =>
          idx === 0 ||
          idx === arr.length - 1 ||
          (item.age > 0 && item.age % ageStep === 0 && maxAge - item.age >= ageStep * 0.55),
      );

    // Non-overlapping top-lane milestone markers spread evenly across the full timeline (max 4)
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

    const milestonePins: Array<{
      idx: number;
      age: number;
      x: number;
      y: number;
      label: string;
      boxX: number;
      boxW: number;
    }> = [];

    for (const m of orderedMilestones) {
      if (milestonePins.length >= 4) break;
      if (milestonePins.some((p) => p.idx === m.idx)) continue;
      const label = m.pt.milestoneLabel!;
      const boxW = Math.min(132, Math.max(76, label.length * 10.5 + 18));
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
          boxX,
          boxW,
        });
      }
    }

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
      yTicks,
      xTicks,
      milestonePins,
      toX,
      toY,
    };
  }, [history]);

  const selectIndexFromClientX = useCallback(
    (clientX: number, svgEl: SVGSVGElement) => {
      if (history.length === 0) return;
      const rect = svgEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      if (history.length === 1) {
        setHoveredIdx(0);
        return;
      }
      const svgX = ((clientX - rect.left) / rect.width) * chart.width;
      const ratio = (svgX - chart.padL) / chart.plotW;
      const clamped = Math.max(0, Math.min(1, ratio));
      setHoveredIdx(Math.round(clamped * (history.length - 1)));
    },
    [history.length, chart.width, chart.padL, chart.plotW],
  );

  const handlePointerDown = useCallback(
    (e: PointerEvent<SVGSVGElement>) => {
      selectIndexFromClientX(e.clientX, e.currentTarget);
    },
    [selectIndexFromClientX],
  );

  const handlePointerMove = useCallback(
    (e: PointerEvent<SVGSVGElement>) => {
      if (e.pointerType === 'mouse' || e.buttons > 0 || e.pointerType === 'touch' || e.pointerType === 'pen') {
        selectIndexFromClientX(e.clientX, e.currentTarget);
      }
    },
    [selectIndexFromClientX],
  );

  const handlePointerLeave = useCallback((e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse') {
      setHoveredIdx(null);
    }
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<SVGSVGElement>) => {
      if (history.length === 0) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setHoveredIdx((prev) => Math.max(0, (prev ?? history.length - 1) - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setHoveredIdx((prev) => Math.min(history.length - 1, (prev ?? history.length - 1) + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setHoveredIdx(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setHoveredIdx(history.length - 1);
      }
    },
    [history.length],
  );

  const activePoint =
    hoveredIdx !== null && history[hoveredIdx]
      ? history[hoveredIdx]!
      : history[history.length - 1];

  const finalAge = history[history.length - 1]?.age ?? 60;

  return (
    <figure
      data-testid="il-networth-chart"
      className="editorial-chart !my-0"
      aria-label={`0세부터 ${finalAge}세 인생 순자산 곡선`}
    >
      <div className="editorial-chart-header">
        <div className="min-w-0">
          <h3 className="editorial-chart-title">인생 순자산 궤적</h3>
        </div>
        <div className="editorial-chart-legend">
          <span className="editorial-chart-legend-item">
            <span
              className="editorial-chart-legend-swatch"
              style={{ backgroundColor: 'var(--brand-coral)' }}
            />
            <span>내 순자산</span>
          </span>
          <span className="editorial-chart-legend-item">
            <span
              className="editorial-chart-legend-swatch"
              style={{
                backgroundColor: 'transparent',
                borderTop: '2px dashed var(--ink-muted)',
                height: '0px',
              }}
            />
            <span>{birthTierShortLabel} 평균 기준선</span>
          </span>
        </div>
      </div>

      {activePoint && (
        <div
          data-testid="il-chart-active-readout"
          aria-live="polite"
          className="mb-3 flex flex-wrap items-baseline justify-between gap-2 text-xs text-[var(--ink-secondary)]"
        >
          <div className="tabular-num">
            <span className="font-semibold text-[var(--ink-primary)]">
              <span className="font-mono-num">{activePoint.age}</span>세
            </span>{' '}
            (<span className="font-mono-num">{activePoint.year}</span>년)
            {activePoint.milestoneLabel ? ` ${activePoint.milestoneLabel}` : ''}
          </div>
          <div className="flex flex-wrap items-baseline gap-3 tabular-num">
            <span>
              내 순자산{' '}
              <strong className="font-bold text-[var(--ink-primary)]">
                {formatKrwMan(activePoint.netWorthMan)}
              </strong>
            </span>
            <span>
              기준선 {formatKrwMan(activePoint.baselineNetWorthMan)}
            </span>
          </div>
        </div>
      )}

      <div className="editorial-line-wrap">
        <svg
          data-testid="il-networth-chart-svg"
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="editorial-line-svg touch-pan-y select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-ink)]"
          role="img"
          tabIndex={0}
          aria-label="연령별 순자산과 같은 출발선 평균 곡선 비교 차트. 좌우 화살표 키나 터치로 나이별 순자산을 확인할 수 있습니다."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onKeyDown={handleKeyDown}
          onFocus={() =>
            setHoveredIdx((prev) => prev ?? (history.length > 0 ? history.length - 1 : null))
          }
          onBlur={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id="ilAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand-coral)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--brand-coral)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Compact Korean Labels */}
          {chart.yTicks.map((tick) => (
            <g key={tick.val}>
              <line
                x1={chart.padL}
                y1={tick.y}
                x2={chart.width - chart.padR}
                y2={tick.y}
                stroke={tick.val === 0 ? 'var(--border-strong)' : 'var(--border-hairline)'}
                strokeWidth={tick.val === 0 ? 1.2 : 1}
              />
              <text
                x={chart.padL - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--ink-muted)"
                className="tabular-num"
              >
                {tick.label}
              </text>
            </g>
          ))}

          {/* Area fill under player curve */}
          {chart.areaPath && <path d={chart.areaPath} fill="url(#ilAreaGrad)" />}

          {/* Same-tier baseline dashed path */}
          {chart.baselinePath && (
            <path
              d={chart.baselinePath}
              fill="none"
              stroke="var(--ink-muted)"
              strokeWidth="1.8"
              strokeDasharray="5 5"
              strokeLinejoin="round"
            />
          )}

          {/* Player net worth solid path */}
          {chart.playerPath && (
            <path
              data-testid="il-chart-player-path"
              d={chart.playerPath}
              fill="none"
              stroke="var(--brand-coral)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Top-lane milestone pins with leader lines */}
          {chart.milestonePins.map((pin) => (
            <g key={pin.idx} data-testid={`il-chart-milestone-${pin.age}`}>
              <line
                x1={pin.x}
                y1={28}
                x2={pin.x}
                y2={Math.max(30, pin.y - 6)}
                stroke="var(--accent-border)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <rect
                x={pin.boxX}
                y={6}
                width={pin.boxW}
                height={22}
                rx={6}
                fill="var(--surface-content)"
                stroke="var(--accent-border)"
                strokeWidth="1"
              />
              <text
                x={pin.boxX + pin.boxW / 2}
                y={20.5}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="var(--accent-ink)"
              >
                {pin.label.length > 11 ? `${pin.label.slice(0, 10)}…` : pin.label}
              </text>
              <circle cx={pin.x} cy={pin.y} r="4.8" fill="var(--surface-content)" />
              <circle cx={pin.x} cy={pin.y} r="3.2" fill="var(--ink-primary)" />
            </g>
          ))}

          {/* X-axis age labels */}
          {chart.xTicks.map((tick) => (
            <text
              key={tick.idx}
              x={tick.x}
              y={chart.height - 10}
              textAnchor="middle"
              fontSize="11"
              fill="var(--ink-muted)"
              className="tabular-num"
            >
              {tick.age}세
            </text>
          ))}

          {/* Hover/Touch/Keyboard vertical guideline */}
          {hoveredIdx !== null && history[hoveredIdx] && (
            <g pointerEvents="none">
              <line
                x1={chart.toX(hoveredIdx)}
                y1={chart.padT}
                x2={chart.toX(hoveredIdx)}
                y2={chart.padT + chart.plotH}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              <circle
                cx={chart.toX(hoveredIdx)}
                cy={chart.toY(history[hoveredIdx]!.netWorthMan)}
                r="5"
                fill="var(--brand-coral)"
                stroke="var(--surface-content)"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      </div>
    </figure>
  );
}
