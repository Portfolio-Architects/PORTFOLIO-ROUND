import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { formatKrwMan } from '../../lib/investor-life/birth.js';
import type { NetWorthPoint } from '../../lib/investor-life/types.js';
import {
  buildNetWorthChartGeometry,
  formatSignedChartDelta,
  stripLeadingAgePrefix,
} from './investor-life-chart-geometry.js';

interface InvestorLifeChartProps {
  history: readonly NetWorthPoint[];
  birthTierShortLabel: string;
}

export function InvestorLifeChart({ history, birthTierShortLabel }: InvestorLifeChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const readoutId = `il-chart-readout-${uid}`;
  const posGradId = `ilAreaPos-${uid}`;
  const negGradId = `ilAreaNeg-${uid}`;
  const posClipId = `ilClipPos-${uid}`;
  const negClipId = `ilClipNeg-${uid}`;

  const chart = useMemo(() => buildNetWorthChartGeometry(history), [history]);

  const resolveIndexFromClientX = useCallback(
    (clientX: number, svgEl: SVGSVGElement): number | null => {
      if (history.length === 0) return null;
      const rect = svgEl.getBoundingClientRect();
      if (rect.width <= 0) return null;
      if (history.length === 1) return 0;
      const svgX = ((clientX - rect.left) / rect.width) * chart.width;
      const ratio = (svgX - chart.padL) / chart.plotW;
      const clamped = Math.max(0, Math.min(1, ratio));
      return Math.round(clamped * (history.length - 1));
    },
    [history.length, chart.width, chart.padL, chart.plotW],
  );

  const handlePointerDown = useCallback(
    (e: PointerEvent<SVGSVGElement>) => {
      const idx = resolveIndexFromClientX(e.clientX, e.currentTarget);
      if (idx === null) return;
      activePointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Synthetic PointerEvents without an active pointer ID may throw NotFoundError
      }
      if (e.pointerType === 'mouse') {
        setHoverIdx(idx);
      } else {
        setHoverIdx(null);
        setPinnedIdx(idx);
      }
    },
    [resolveIndexFromClientX],
  );

  const handlePointerMove = useCallback(
    (e: PointerEvent<SVGSVGElement>) => {
      const idx = resolveIndexFromClientX(e.clientX, e.currentTarget);
      if (idx === null) return;
      if (e.pointerType === 'mouse') {
        setHoverIdx(idx);
      } else if (
        activePointerIdRef.current === e.pointerId ||
        e.buttons > 0 ||
        e.pointerType === 'touch' ||
        e.pointerType === 'pen'
      ) {
        setHoverIdx(null);
        setPinnedIdx(idx);
      }
    },
    [resolveIndexFromClientX],
  );

  const handlePointerEnd = useCallback((e: PointerEvent<SVGSVGElement>) => {
    if (activePointerIdRef.current === e.pointerId) {
      activePointerIdRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors when pointer already left capture
      }
    }
    if (e.pointerType === 'mouse') {
      const rect = e.currentTarget.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        setHoverIdx(null);
      }
    }
  }, []);

  const handlePointerLeave = useCallback((e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && activePointerIdRef.current !== e.pointerId) {
      setHoverIdx(null);
    }
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<SVGSVGElement>) => {
      if (history.length === 0) return;
      const current = hoverIdx ?? pinnedIdx ?? history.length - 1;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setHoverIdx(Math.max(0, current - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setHoverIdx(Math.min(history.length - 1, current + 1));
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        setHoverIdx(Math.max(0, current - 5));
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        setHoverIdx(Math.min(history.length - 1, current + 5));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setHoverIdx(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setHoverIdx(history.length - 1);
      }
    },
    [history.length, hoverIdx, pinnedIdx],
  );

  const inspectedIdx =
    hoverIdx !== null && history[hoverIdx]
      ? hoverIdx
      : pinnedIdx !== null && history[pinnedIdx]
        ? pinnedIdx
        : null;
  const activeIdx =
    inspectedIdx !== null ? inspectedIdx : history.length > 0 ? history.length - 1 : null;
  const activePoint = activeIdx !== null ? history[activeIdx] : undefined;
  const activeGapMan = activePoint
    ? activePoint.netWorthMan - activePoint.baselineNetWorthMan
    : 0;
  const finalAge = history[history.length - 1]?.age ?? 60;

  return (
    <figure
      data-testid="il-networth-chart"
      className="editorial-chart"
      style={{ marginBlock: 0 }}
      aria-label={`0세부터 ${finalAge}세 인생 순자산 곡선`}
    >
      <div
        className="editorial-chart-header"
        style={{ marginBottom: '0.75rem', borderBottomColor: 'var(--border-ink)' }}
      >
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

      {/* Warm Folio Active Age Readout Ledger Bar */}
      {activePoint && (
        <div
          id={readoutId}
          data-testid="il-chart-active-readout"
          aria-live="polite"
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5 border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-3 py-2 text-xs text-[var(--ink-secondary)] sm:px-4"
        >
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-num">
            <span className="font-bold text-[var(--ink-primary)]">
              <span className="font-mono-num">{activePoint.age}</span>세
            </span>
            <span className="text-[11.5px] text-[var(--ink-muted)]">
              (<span className="font-mono-num">{activePoint.year}</span>년)
            </span>
            {activePoint.milestoneLabel && (
              <span className="break-keep font-semibold text-[var(--accent-ink)]">
                {stripLeadingAgePrefix(activePoint.milestoneLabel, activePoint.age)}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 tabular-num sm:gap-x-3">
            <span className="whitespace-nowrap">
              내 순자산{' '}
              <strong
                className={`font-bold ${
                  activePoint.netWorthMan < 0
                    ? 'text-[var(--semantic-pressure)]'
                    : 'text-[var(--ink-primary)]'
                }`}
              >
                <span className="sm:hidden">
                  {formatKrwMan(activePoint.netWorthMan, { compact: true })}
                </span>
                <span className="hidden sm:inline">{formatKrwMan(activePoint.netWorthMan)}</span>
              </strong>
            </span>
            <span className="whitespace-nowrap text-[var(--ink-muted)]">
              기준선{' '}
              <span className="sm:hidden">
                {formatKrwMan(activePoint.baselineNetWorthMan, { compact: true })}
              </span>
              <span className="hidden sm:inline">
                {formatKrwMan(activePoint.baselineNetWorthMan)}
              </span>
            </span>
            {activeGapMan !== 0 && (
              <span
                data-testid="il-chart-baseline-gap"
                className={`whitespace-nowrap font-bold ${
                  activeGapMan > 0
                    ? 'text-[var(--semantic-benefit)]'
                    : 'text-[var(--semantic-pressure)]'
                }`}
              >
                {formatSignedChartDelta(activeGapMan)}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="editorial-line-wrap border-x border-b border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)]">
        <svg
          data-testid="il-networth-chart-svg"
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="editorial-line-svg touch-pan-y select-none"
          role="slider"
          aria-roledescription="연령별 순자산 차트"
          tabIndex={0}
          aria-valuemin={history[0]?.age ?? 0}
          aria-valuemax={finalAge}
          aria-valuenow={activePoint?.age ?? finalAge}
          aria-valuetext={
            activePoint
              ? `${activePoint.age}세 (${activePoint.year}년) 내 순자산 ${formatKrwMan(activePoint.netWorthMan)}, 기준선 ${formatKrwMan(activePoint.baselineNetWorthMan)}`
              : undefined
          }
          aria-describedby={activePoint ? readoutId : undefined}
          aria-label="연령별 순자산과 같은 출발선 평균 곡선 비교 차트. 좌우 화살표 키나 터치로 나이별 순자산을 확인할 수 있습니다."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
          onPointerLeave={handlePointerLeave}
          onKeyDown={handleKeyDown}
          onFocus={() =>
            setHoverIdx((prev) => prev ?? pinnedIdx ?? (history.length > 0 ? history.length - 1 : null))
          }
          onBlur={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={posGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand-coral)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--brand-coral)" stopOpacity="0.02" />
            </linearGradient>
            {chart.hasDeficit && (
              <>
                <linearGradient id={negGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--semantic-pressure)" stopOpacity="0.03" />
                  <stop offset="100%" stopColor="var(--semantic-pressure)" stopOpacity="0.2" />
                </linearGradient>
                <clipPath id={posClipId}>
                  <rect
                    x={chart.padL - 4}
                    y={chart.padT - 4}
                    width={chart.plotW + 8}
                    height={Math.max(0, chart.clampedZeroY + 0.5 - (chart.padT - 4))}
                  />
                </clipPath>
                <clipPath id={negClipId}>
                  <rect
                    x={chart.padL - 4}
                    y={chart.clampedZeroY}
                    width={chart.plotW + 8}
                    height={Math.max(0, chart.padT + chart.plotH + 6 - chart.clampedZeroY)}
                  />
                </clipPath>
              </>
            )}
          </defs>

          {/* Horizontal Gridlines & Compact Korean Labels */}
          {chart.yTicks.map((tick) => (
            <g key={tick.val}>
              <line
                x1={chart.padL}
                y1={tick.y}
                x2={chart.width - chart.padR}
                y2={tick.y}
                stroke={tick.val === 0 ? 'var(--border-strong)' : 'var(--il-dio-floor-line)'}
                strokeOpacity={tick.val === 0 ? 0.95 : 0.7}
                strokeWidth={tick.val === 0 ? 1.25 : 1}
              />
              <text
                x={chart.padL - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11.5"
                fill={tick.val < 0 ? 'var(--semantic-pressure)' : 'var(--ink-muted)'}
                className="tabular-num"
              >
                {tick.label}
              </text>
            </g>
          ))}

          {/* Area fill under player curve (positive coral / deficit crimson split at 0원 baseline) */}
          {chart.areaPath && (
            <>
              {(!chart.hasDeficit || chart.hasPositive) && (
                <path
                  d={chart.areaPath}
                  fill={`url(#${posGradId})`}
                  clipPath={chart.hasDeficit ? `url(#${posClipId})` : undefined}
                />
              )}
              {chart.hasDeficit && (
                <path
                  data-testid="il-chart-deficit-area"
                  d={chart.areaPath}
                  fill={`url(#${negGradId})`}
                  clipPath={chart.hasPositive ? `url(#${negClipId})` : undefined}
                />
              )}
            </>
          )}

          {/* Same-tier baseline dashed path */}
          {chart.baselinePath && (
            <path
              d={chart.baselinePath}
              fill="none"
              stroke="var(--ink-muted)"
              strokeWidth="1.8"
              strokeDasharray="5 5"
              strokeLinejoin="round"
              strokeOpacity="0.9"
            />
          )}

          {/* Player net worth solid path (positive coral + clipped deficit crimson below 0원) */}
          {chart.playerPath && (
            <>
              {(!chart.hasDeficit || chart.hasPositive) && (
                <path
                  data-testid="il-chart-player-path"
                  d={chart.playerPath}
                  fill="none"
                  stroke="var(--brand-coral)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  clipPath={chart.hasDeficit ? `url(#${posClipId})` : undefined}
                />
              )}
              {chart.hasDeficit && (
                <path
                  data-testid="il-chart-deficit-path"
                  d={chart.playerPath}
                  fill="none"
                  stroke="var(--semantic-pressure)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  clipPath={chart.hasPositive ? `url(#${negClipId})` : undefined}
                />
              )}
            </>
          )}

          {/* Subtle peak wealth marker */}
          {chart.peakPoint && (
            <g pointerEvents="none">
              <circle
                cx={chart.peakPoint.x}
                cy={chart.peakPoint.y}
                r="5.5"
                fill="var(--surface-content)"
                stroke="var(--semantic-watch)"
                strokeWidth="1.6"
              />
              <circle cx={chart.peakPoint.x} cy={chart.peakPoint.y} r="2.2" fill="var(--semantic-watch)" />
            </g>
          )}

          {/* Terminal endpoint anchor dot */}
          {chart.endPoint && inspectedIdx === null && (
            <g pointerEvents="none">
              <circle
                cx={chart.endPoint.x}
                cy={chart.endPoint.y}
                r="5"
                fill={chart.endPoint.isDeficit ? 'var(--semantic-pressure)' : 'var(--brand-coral)'}
                stroke="var(--surface-content)"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Top-lane editorial folio milestone flags with leader hairlines */}
          {chart.milestonePins.map((pin) => {
            const isSelected = inspectedIdx === pin.idx;
            return (
              <g
                key={pin.idx}
                data-testid={`il-chart-milestone-${pin.age}`}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setHoverIdx(null);
                  setPinnedIdx(pin.idx);
                }}
              >
                <line
                  x1={pin.x}
                  y1={32}
                  x2={pin.x}
                  y2={Math.max(34, pin.y - 6)}
                  stroke={isSelected ? 'var(--accent-ink)' : 'var(--ink-muted)'}
                  strokeWidth={isSelected ? 1.5 : 1.15}
                  strokeDasharray="3 3"
                />
                <rect
                  x={pin.boxX}
                  y={8}
                  width={pin.boxW}
                  height={24}
                  rx={2}
                  fill="var(--il-dio-wall)"
                  stroke={isSelected ? 'var(--brand-coral)' : 'var(--il-dio-floor-line)'}
                  strokeWidth={isSelected ? 1.4 : 1}
                />
                <rect
                  x={pin.boxX}
                  y={8}
                  width={pin.boxW}
                  height={2.2}
                  fill="var(--brand-coral)"
                  fillOpacity={isSelected ? 1 : 0.72}
                />
                <text
                  x={pin.boxX + pin.boxW / 2}
                  y={24}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="600"
                  fill={isSelected ? 'var(--accent-ink)' : 'var(--ink-primary)'}
                >
                  {pin.shortLabel}
                </text>
                <circle cx={pin.x} cy={pin.y} r="5" fill="var(--surface-content)" />
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r="3.2"
                  fill={isSelected ? 'var(--brand-coral)' : 'var(--accent-ink)'}
                />
              </g>
            );
          })}

          {/* X-axis age labels */}
          <g>
            {chart.xTicks.map((tick) => (
              <text
                key={tick.idx}
                x={tick.x}
                y={chart.height - 10}
                textAnchor="middle"
                fontSize="11.5"
                fill="var(--ink-muted)"
                className="tabular-num"
              >
                {tick.age}세
              </text>
            ))}
          </g>

          {/* Hover/Touch/Keyboard vertical guideline */}
          {inspectedIdx !== null && history[inspectedIdx] && (
            <g data-il-hover-guide pointerEvents="none">
              <line
                x1={chart.toX(inspectedIdx)}
                y1={chart.padT}
                x2={chart.toX(inspectedIdx)}
                y2={chart.padT + chart.plotH}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              <circle
                cx={chart.toX(inspectedIdx)}
                cy={chart.toY(history[inspectedIdx]!.baselineNetWorthMan)}
                r="3.5"
                fill="var(--ink-muted)"
                stroke="var(--surface-content)"
                strokeWidth="1.5"
              />
              <circle
                cx={chart.toX(inspectedIdx)}
                cy={chart.toY(history[inspectedIdx]!.netWorthMan)}
                r="5.5"
                fill={
                  history[inspectedIdx]!.netWorthMan < 0
                    ? 'var(--semantic-pressure)'
                    : 'var(--brand-coral)'
                }
                stroke="var(--surface-content)"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      </div>

      {/* Tactile Milestone Jump Strip — crisp 11.5px HTML legibility & >=36px mobile touch height */}
      {chart.milestonePins.length > 0 && (
        <div
          data-testid="il-chart-milestone-strip"
          className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-x border-b border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] px-2.5 py-2 sm:px-3.5"
        >
          {chart.milestonePins.map((pin) => {
            const isSelected = inspectedIdx === pin.idx;
            return (
              <button
                key={pin.idx}
                type="button"
                data-testid={`il-chart-milestone-btn-${pin.age}`}
                aria-pressed={isSelected}
                onClick={() => {
                  setHoverIdx(null);
                  setPinnedIdx((prev) => (prev === pin.idx ? null : pin.idx));
                }}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-[2px] border-b-2 px-2.5 py-1.5 text-[11.5px] leading-tight transition-colors sm:min-h-8 sm:px-2 sm:py-1 ${
                  isSelected
                    ? 'border-[var(--brand-coral)] bg-[var(--surface-content)] font-bold text-[var(--ink-primary)]'
                    : 'border-transparent text-[var(--ink-secondary)] hover:bg-[var(--surface-content)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span className="font-bold text-[var(--accent-ink)]">
                  <span className="font-mono-num">{pin.age}</span>세
                </span>
                <span className="break-keep">{pin.displayLabel}</span>
              </button>
            );
          })}
        </div>
      )}
    </figure>
  );
}
