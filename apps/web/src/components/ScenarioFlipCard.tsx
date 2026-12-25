import { useEffect, useMemo, useRef, useState } from 'react';
import type { ImpactDirection } from '@second-order/shared/client';
import { fetchClientStockChart } from '../lib/stock-chart-client-cache.js';
import {
  alignPostPublishSeries,
  formatReturnPct,
  type AlignedScenarioChart,
  type ScenarioPricePoint,
  type ScenarioSeriesInput,
} from '../lib/scenario-comparison.js';

export interface ScenarioStockInput {
  tvSymbol: string;
  nameKo: string;
  impactDirection: ImpactDirection;
  initialPoints?: ScenarioPricePoint[];
}

interface ScenarioFlipCardProps {
  baseScenario: string;
  counterScenario: string;
  biasNote?: string;
  confidencePct?: number | null;
  comparisonStocks?: ScenarioStockInput[];
  publishedDate?: string | null;
  initialAligned?: AlignedScenarioChart | null;
}

const ROLE_SHORT_LABEL: Record<ImpactDirection, string> = {
  benefit: '수혜',
  pressure: '부담',
  watch: '관찰',
};

function formatAxisDate(isoDate: string, spanDays: number): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const yy = parts[0]!.slice(2);
  const mm = parts[1]!;
  const dd = parts[2]!;
  return spanDays > 180 ? `${yy}.${mm}` : `${mm}.${dd}`;
}

function formatFullDisplayDate(isoDate: string): string {
  return isoDate.replace(/-/g, '.');
}

function formatYTick(tick: number): string {
  if (tick > 0) return `+${tick}%`;
  if (tick < 0) return `${tick}%`;
  return '0%';
}

function daysBetween(startIso: string, endIso: string): number {
  const a = Date.parse(`${startIso}T00:00:00Z`);
  const b = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/**
 * Unboxed editorial scenario comparison with a post-publication relative return chart
 * (tracking linked benefit vs pressure listed companies from publishedDate = 0.0% onward)
 * and simultaneous side-by-side base/counter scenario text columns.
 */
export function ScenarioFlipCard({
  baseScenario,
  counterScenario,
  biasNote = '',
  confidencePct = null,
  comparisonStocks = [],
  publishedDate = null,
  initialAligned = null,
}: ScenarioFlipCardProps) {
  const [liveBaseScenario, setLiveBaseScenario] = useState(baseScenario);
  const [liveCounterScenario, setLiveCounterScenario] = useState(counterScenario);
  const [liveBiasNote, setLiveBiasNote] = useState(biasNote);

  useEffect(() => {
    setLiveBaseScenario(baseScenario);
  }, [baseScenario]);

  useEffect(() => {
    setLiveCounterScenario(counterScenario);
  }, [counterScenario]);

  useEffect(() => {
    setLiveBiasNote(biasNote);
  }, [biasNote]);

  useEffect(() => {
    const onFieldsUpdated = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          baseScenario?: string;
          counterScenario?: string;
          biasNote?: string;
        }>
      ).detail;
      if (!detail) return;
      if (typeof detail.baseScenario === 'string') setLiveBaseScenario(detail.baseScenario);
      if (typeof detail.counterScenario === 'string') {
        setLiveCounterScenario(detail.counterScenario);
      }
      if (typeof detail.biasNote === 'string') setLiveBiasNote(detail.biasNote);
    };
    window.addEventListener('round:briefing-fields-updated', onFieldsUpdated);
    return () => window.removeEventListener('round:briefing-fields-updated', onFieldsUpdated);
  }, []);

  const hasBase = liveBaseScenario.trim().length > 0;
  const hasCounter = liveCounterScenario.trim().length > 0;
  const hasBias = liveBiasNote.trim().length > 0;
  const hasInitialAligned = Boolean(
    initialAligned &&
      Array.isArray(initialAligned.dates) &&
      initialAligned.dates.length > 0 &&
      Array.isArray(initialAligned.series) &&
      initialAligned.series.length >= 2,
  );

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pointsBySymbol, setPointsBySymbol] = useState<Record<string, ScenarioPricePoint[]>>(() => {
    const init: Record<string, ScenarioPricePoint[]> = {};
    for (const s of comparisonStocks) {
      if (Array.isArray(s.initialPoints) && s.initialPoints.length >= 2) {
        init[s.tvSymbol] = s.initialPoints;
      }
    }
    return init;
  });
  const [loadingSymbols, setLoadingSymbols] = useState<boolean>(() =>
    !hasInitialAligned && comparisonStocks.length >= 2
      ? comparisonStocks.some((s) => !s.initialPoints || s.initialPoints.length < 2)
      : false,
  );
  const plotRef = useRef<HTMLDivElement | null>(null);

  // Hydrate any uncached symbols via existing /api/stock-chart endpoint (D1-cached + allowlisted)
  const missingSymbolsKey = hasInitialAligned
    ? ''
    : comparisonStocks
        .filter((s) => !pointsBySymbol[s.tvSymbol] || pointsBySymbol[s.tvSymbol]!.length < 2)
        .map((s) => s.tvSymbol)
        .join(',');

  useEffect(() => {
    if (hasInitialAligned || comparisonStocks.length < 2 || !missingSymbolsKey) {
      setLoadingSymbols(false);
      return;
    }

    const targets = missingSymbolsKey.split(',').filter(Boolean);
    let cancelled = false;
    setLoadingSymbols(true);

    Promise.all(
      targets.map(async (sym) => {
        const snapshot = await fetchClientStockChart(sym, { refresh: false });
        if (!snapshot || snapshot.points.length < 2) return null;
        return {
          sym,
          points: snapshot.points.map((p) => ({ date: p.date, close: p.close })),
        };
      }),
    )
      .then((results) => {
        if (cancelled) return;
        setPointsBySymbol((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const item of results) {
            if (item && item.points.length >= 2) {
              next[item.sym] = item.points;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingSymbols(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [comparisonStocks.length, hasInitialAligned, missingSymbolsKey]);

  const aligned = useMemo(() => {
    if (hasInitialAligned && initialAligned) return initialAligned;
    if (comparisonStocks.length < 2) return null;
    const inputs: ScenarioSeriesInput[] = comparisonStocks
      .map((s) => ({
        tvSymbol: s.tvSymbol,
        nameKo: s.nameKo,
        impactDirection: s.impactDirection,
        points: pointsBySymbol[s.tvSymbol] ?? [],
      }))
      .filter((s) => s.points.length >= 2);
    return alignPostPublishSeries(inputs, publishedDate);
  }, [comparisonStocks, hasInitialAligned, initialAligned, pointsBySymbol, publishedDate]);

  // Deduplicated X-axis ticks (show every date up to 5 points; otherwise 4 evenly spaced dates)
  const xTickIndices = useMemo(() => {
    if (!aligned || aligned.dates.length < 2) return [];
    const n = aligned.dates.length;
    if (n <= 5) {
      return Array.from({ length: n }, (_, i) => i);
    }
    const last = n - 1;
    return Array.from(new Set([0, Math.round(last / 3), Math.round((last * 2) / 3), last]));
  }, [aligned]);

  if (!hasBase && !hasCounter && !hasBias) return null;

  const hasBoth = hasBase && hasCounter;
  const validConfidence =
    hasBoth && typeof confidencePct === 'number' && Number.isFinite(confidencePct)
      ? Math.max(5, Math.min(95, Math.round(confidencePct)))
      : null;
  const counterPct = validConfidence !== null ? 100 - validConfidence : null;

  const hasChartCurve = Boolean(aligned && aligned.dates.length >= 2);
  const activeIdx =
    aligned && hoverIdx !== null && hoverIdx >= 0 && hoverIdx < aligned.dates.length
      ? hoverIdx
      : aligned
        ? aligned.dates.length - 1
        : null;

  const activeDate = aligned && activeIdx !== null ? aligned.dates[activeIdx] : null;
  const firstDate = aligned ? aligned.dates[0] : null;
  const totalSpanDays = firstDate && aligned ? daysBetween(firstDate, aligned.dates[aligned.dates.length - 1]!) : 0;

  const resolveIndexAtClientX = (clientX: number): number | null => {
    if (!aligned || !plotRef.current || aligned.dates.length < 2) return null;
    const rect = plotRef.current.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * (aligned.dates.length - 1));
  };

  const handlePointerMove = (clientX: number, pointerType: string, buttons: number) => {
    if (pointerType !== 'mouse' && buttons === 0) return;
    const idx = resolveIndexAtClientX(clientX);
    if (idx !== null) setHoverIdx(idx);
  };

  const handlePointerDown = (clientX: number, pointerType: string) => {
    const idx = resolveIndexAtClientX(clientX);
    if (idx === null) return;
    if (pointerType !== 'mouse' && hoverIdx === idx) {
      setHoverIdx(null);
      return;
    }
    setHoverIdx(idx);
  };

  const showMarketChart = Boolean(aligned) || (comparisonStocks.length >= 2 && loadingSymbols);
  const showConfidenceBar = validConfidence !== null && counterPct !== null;

  return (
    <section
      aria-label="시나리오 비교"
      data-testid="scenario-flip-card"
      className="pt-5 pb-5"
    >
      {/* Post-Publication Real-Data Stock Return Comparison Chart */}
      {showMarketChart && (
        <div data-testid="scenario-comparison-visual" className="pb-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)] sm:text-[14px]">
              발행 이후 수익률 비교
            </h3>
            {firstDate && activeDate && (
              <span className="inline-flex items-center text-[11px] text-[var(--ink-muted)]">
                {hoverIdx !== null ? (
                  <>
                    <span className="font-mono-num">{formatFullDisplayDate(activeDate)}</span>
                    <button
                      type="button"
                      data-testid="scenario-crosshair-reset"
                      onClick={() => setHoverIdx(null)}
                      className="ml-2 cursor-pointer text-[11px] font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-2 hover:decoration-current"
                    >
                      선택 해제
                    </button>
                  </>
                ) : firstDate === activeDate ? (
                  <>
                    <span className="font-mono-num">{formatFullDisplayDate(firstDate)}</span> 기준
                  </>
                ) : (
                  <span className="font-mono-num">
                    {formatFullDisplayDate(firstDate)} ~ {formatFullDisplayDate(activeDate)}
                  </span>
                )}
              </span>
            )}
          </div>

          {aligned ? (
            <>
              {/* Live Interactive Legend Row */}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                {aligned.series.map((s) => {
                  const val =
                    activeIdx !== null && activeIdx < s.returns.length
                      ? s.returns[activeIdx]!
                      : s.latestReturnPct;
                  return (
                    <div key={s.tvSymbol} className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block w-3.5 shrink-0"
                        style={
                          s.dashed
                            ? { borderTop: `2px dashed ${s.colorVar}` }
                            : { height: '2px', backgroundColor: s.colorVar }
                        }
                      />
                      <span className="font-semibold text-[var(--ink-primary)]">{s.nameKo}</span>
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        {ROLE_SHORT_LABEL[s.impactDirection]}
                      </span>
                      <span
                        className="font-mono-num font-bold"
                        style={{ color: s.colorVar }}
                      >
                        {formatReturnPct(val)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {hasChartCurve ? (
                <>
                  {/* Clean Unboxed Multi-Line SVG Plot with Crisp HTML Axes */}
                  <div className="mt-3.5 flex items-stretch gap-2">
                    <div className="min-w-0 flex-1">
                      <div
                        ref={plotRef}
                        className="relative h-[160px] w-full cursor-crosshair select-none touch-pan-y sm:h-[180px]"
                        onPointerMove={(e) => handlePointerMove(e.clientX, e.pointerType, e.buttons)}
                        onPointerDown={(e) => handlePointerDown(e.clientX, e.pointerType)}
                        onPointerLeave={(e) => {
                          if (e.pointerType === 'mouse') setHoverIdx(null);
                        }}
                      >
                        {(() => {
                          const span = Math.max(aligned.axisMax - aligned.axisMin, 1);
                          const toY = (val: number) =>
                            ((aligned.axisMax - val) / span) * 100;
                          const toX = (idx: number) =>
                            aligned.dates.length > 1
                              ? (idx / (aligned.dates.length - 1)) * 100
                              : 0;
                          const showPointDots = aligned.dates.length <= 15;

                          return (
                            <>
                              <svg
                                viewBox="0 0 100 100"
                                preserveAspectRatio="none"
                                className="block h-full w-full overflow-visible"
                                role="img"
                                aria-label="발행일 이후 관련 종목 상대 수익률 추이 그래프"
                              >
                                {/* Horizontal Y-axis Hairline Grid */}
                                {aligned.yTicks.map((tick) => {
                                  const y = toY(tick);
                                  const isZero = tick === 0;
                                  return (
                                    <line
                                      key={tick}
                                      x1="0"
                                      y1={y}
                                      x2="100"
                                      y2={y}
                                      stroke={
                                        isZero
                                          ? 'var(--border-strong)'
                                          : 'var(--border-hairline)'
                                      }
                                      strokeWidth={isZero ? '1.1' : '1'}
                                      strokeDasharray={isZero ? undefined : '2 3'}
                                      vectorEffect="non-scaling-stroke"
                                    />
                                  );
                                })}

                                {/* Series Polylines */}
                                {aligned.series.map((s) => {
                                  const d = s.returns
                                    .map(
                                      (ret, idx) =>
                                        `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(2)} ${toY(ret).toFixed(2)}`,
                                    )
                                    .join(' ');
                                  return (
                                    <path
                                      key={s.tvSymbol}
                                      d={d}
                                      fill="none"
                                      stroke={s.colorVar}
                                      strokeWidth={s.dashed ? '1.9' : '2.2'}
                                      strokeDasharray={s.dashed ? '5 3.5' : undefined}
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      vectorEffect="non-scaling-stroke"
                                    />
                                  );
                                })}
                              </svg>

                              {/* Crisp Circular Trading-Day Nodes when post-publish window is short */}
                              {showPointDots &&
                                aligned.series.map((s) =>
                                  s.returns.map((val, idx) => (
                                    <span
                                      key={`${s.tvSymbol}-${idx}`}
                                      aria-hidden="true"
                                      className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[var(--surface-canvas)]"
                                      style={{
                                        left: `${toX(idx)}%`,
                                        top: `${toY(val)}%`,
                                        backgroundColor: s.colorVar,
                                      }}
                                    />
                                  )),
                                )}

                              {/* Interactive Crosshair & Circular Active Dots */}
                              {hoverIdx !== null && activeIdx !== null && (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--ink-muted)]/55"
                                    style={{ left: `${toX(activeIdx)}%` }}
                                  />
                                  {aligned.series.map((s) => {
                                    const val = s.returns[activeIdx] ?? 0;
                                    return (
                                      <span
                                        key={`hover-${s.tvSymbol}`}
                                        aria-hidden="true"
                                        className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--surface-canvas)]"
                                        style={{
                                          left: `${toX(activeIdx)}%`,
                                          top: `${toY(val)}%`,
                                          backgroundColor: s.colorVar,
                                        }}
                                      />
                                    );
                                  })}
                                </>
                              )}
                            </>
                          );
                        })()}
                      </div>

                      {/* X-Axis Dates */}
                      <div className="mt-2 flex items-center justify-between font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                        {xTickIndices.map((idx) => (
                          <span key={idx}>
                            {formatAxisDate(aligned.dates[idx]!, totalSpanDays)}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Right-Aligned Crisp HTML Y-Axis Labels */}
                    <div className="relative h-[160px] w-11 shrink-0 sm:h-[180px] sm:w-12">
                      {aligned.yTicks.map((tick) => {
                        const span = Math.max(aligned.axisMax - aligned.axisMin, 1);
                        const topPct = Math.max(0, Math.min(100, ((aligned.axisMax - tick) / span) * 100));
                        const isZero = tick === 0;
                        const translateClass =
                          topPct <= 2 ? 'translate-y-0' : topPct >= 98 ? '-translate-y-full' : '-translate-y-1/2';
                        return (
                          <span
                            key={tick}
                            className={`font-mono-num absolute right-0 text-[10.5px] leading-none whitespace-nowrap ${translateClass} ${
                              isZero
                                ? 'font-semibold text-[var(--ink-secondary)]'
                                : 'text-[var(--ink-muted)]'
                            }`}
                            style={{ top: `${topPct}%` }}
                          >
                            {formatYTick(tick)}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
                    {aligned.anchoredAtPublish && firstDate ? (
                      <>
                        발행일(<span className="font-mono-num">{formatFullDisplayDate(firstDate)}</span>) 종가{' '}
                        <span className="font-mono-num">0%</span> 기준 · 참고용 지표이며 매매 권유가 아닙니다.
                      </>
                    ) : (
                      <>
                        최근 <span className="font-mono-num">1</span>년 시작일 종가{' '}
                        <span className="font-mono-num">0%</span> 기준 · 참고용 지표이며 매매 권유가 아닙니다.
                      </>
                    )}
                  </p>
                </>
              ) : (
                <p className="mt-2.5 text-xs text-[var(--ink-muted)]">
                  발행일(<span className="font-mono-num">{firstDate ? formatFullDisplayDate(firstDate) : ''}</span>) 종가 기준이며 다음 거래일부터 수익률 추이가 표시됩니다.
                </p>
              )}
            </>
          ) : (
            <div className="mt-3 flex h-[150px] items-center justify-center text-xs text-[var(--ink-muted)]">
              주가 데이터를 불러오는 중입니다…
            </div>
          )}
        </div>
      )}

      {/* Optional Author-Set Proportion Bar (Only shown when numeric confidencePct is explicitly entered) */}
      {showConfidenceBar && (
        <div
          data-testid={showMarketChart ? 'scenario-confidence-bar' : 'scenario-comparison-visual'}
          className={showMarketChart ? 'border-t border-[var(--border-hairline)] py-4' : 'pb-5'}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[var(--semantic-benefit)]">
              기본 시나리오 <span className="font-mono-num">{validConfidence}%</span>
            </span>
            <span className="text-[var(--semantic-watch)]">
              반대 시나리오 <span className="font-mono-num">{counterPct}%</span>
            </span>
          </div>
          <div className="relative mt-2">
            <div
              className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]"
              role="img"
              aria-label={`기본 시나리오 ${validConfidence}%, 반대 시나리오 ${counterPct}% 비중 비교`}
            >
              <div
                className="h-full bg-[var(--semantic-benefit)]"
                style={{ width: `${validConfidence}%` }}
              />
              <div className="h-full w-[2px] shrink-0 bg-[var(--surface-canvas)]" />
              <div className="h-full flex-1 bg-[var(--semantic-watch)]" />
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-[-2px] bottom-[-2px] left-1/2 w-px -translate-x-1/2 bg-[var(--ink-primary)]/25"
            />
          </div>
        </div>
      )}

      {/* Unified 3-Part Editorial Analysis Band (Base Scenario + Counter Scenario + Caution) */}
      <div
        className={`divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-transparent ${
          showMarketChart || showConfidenceBar ? 'mt-2' : ''
        }`}
      >
        {(hasBase || hasCounter) && (
          <div
            className={`grid grid-cols-1 divide-y divide-[var(--border-hairline)] ${
              hasBoth ? 'md:grid-cols-2 md:divide-x md:divide-y-0' : ''
            }`}
          >
            {hasBase && (
              <div
                data-scenario-panel="base"
                className="px-1 py-4 md:px-5 md:py-5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[var(--semantic-benefit)]"
                    aria-hidden="true"
                  />
                  <h3 className="text-[13px] font-bold text-[var(--semantic-benefit)]">
                    기본 시나리오
                  </h3>
                </div>
                <p
                  data-editable-field="baseScenario"
                  className="mt-2 break-keep text-left text-[14px] leading-[1.75] text-[var(--ink-primary)] sm:text-[14.5px]"
                >
                  {liveBaseScenario}
                </p>
              </div>
            )}

            {hasCounter && (
              <div
                data-scenario-panel="counter"
                className="px-1 py-4 md:px-5 md:py-5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[var(--semantic-watch)]"
                    aria-hidden="true"
                  />
                  <h3 className="text-[13px] font-bold text-[var(--semantic-watch)]">
                    반대 시나리오
                  </h3>
                </div>
                <p
                  data-editable-field="counterScenario"
                  className="mt-2 break-keep text-left text-[14px] leading-[1.75] text-[var(--ink-primary)] sm:text-[14.5px]"
                >
                  {liveCounterScenario}
                </p>
              </div>
            )}
          </div>
        )}

        {hasBias && (
          <div
            data-scenario-panel="caution"
            className="px-1 py-4 md:px-5 md:py-5"
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand-coral)]"
                aria-hidden="true"
              />
              <h3 className="text-[13px] font-bold text-[var(--accent-ink)]">
                주의할 점
              </h3>
            </div>
            <p
              data-editable-field="biasNote"
              className="mt-2 break-keep text-left text-[14px] leading-[1.75] text-[var(--ink-primary)] sm:text-[14.5px]"
            >
              {liveBiasNote}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
