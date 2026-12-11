import { useEffect, useMemo, useRef, useState } from 'react';
import {
  trackShareEngage,
  trackShareLanding,
  trackToolFirstInteract,
  trackToolOptionSelect,
  type ToolInteractTrigger,
} from '../../lib/analytics-events.js';
import {
  ACCOUNT_PRESET_SHARE_LABELS,
  buildTaxSavingAccountsShareUrl,
  formatSignedPct,
  type TaxSavingAccountsScorecardShare,
} from '../../lib/share/share-codec.js';
import {
  ACCOUNT_PRESETS,
  ACCOUNT_STRATEGY_LABELS,
  SALARY_BRACKET_RULES,
  simulateTaxSavingAccounts,
  type AccountPresetId,
  type AccountStrategyCode,
  type SalaryBracket,
  type StrategySimulationResult,
  type TaxSavingAccountsInput,
  type WithdrawalMode,
} from '../../lib/tools/tax-saving-accounts.js';
import {
  commitNumericDraft,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../../lib/tools/numeric-input.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import type { ToolRankingSnapshot } from '../../lib/tools/ranking-stats.js';
import { recordToolCompletion } from '../../lib/tools/tool-progress.js';
import { ToolResultPanel } from './ToolResultPanel.js';
import { ToolSharedBenchmarkBanner } from './ToolSharedBenchmarkBanner.js';

const STRATEGY_COLORS: Record<AccountStrategyCode, string> = {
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
  const span = Math.max(1_000_000, maxVal - minVal);
  const rawStep = span / 4;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow10;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * pow10;

  const domainMin = minVal < 0 ? Math.floor(minVal / step) * step : 0;
  const domainMax = maxVal > 0 ? Math.ceil(maxVal / step) * step : step;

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

function StrategyGapChart({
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

  const directCurve = strategies.direct_only.yearlyCurve;
  const gapSeries: Record<
    Exclude<AccountStrategyCode, 'direct_only'>,
    Array<{ year: number; gapKrw: number }>
  > = {
    combo_optimal: strategies.combo_optimal.yearlyCurve.map((pt, idx) => ({
      year: pt.year,
      gapKrw: pt.netAfterTaxKrw - (directCurve[idx]?.netAfterTaxKrw ?? 0),
    })),
    pension_only: strategies.pension_only.yearlyCurve.map((pt, idx) => ({
      year: pt.year,
      gapKrw: pt.netAfterTaxKrw - (directCurve[idx]?.netAfterTaxKrw ?? 0),
    })),
    isa_only: strategies.isa_only.yearlyCurve.map((pt, idx) => ({
      year: pt.year,
      gapKrw: pt.netAfterTaxKrw - (directCurve[idx]?.netAfterTaxKrw ?? 0),
    })),
  };

  const allGaps = legendOrder.flatMap((code) => gapSeries[code].map((pt) => pt.gapKrw));
  const rawMin = Math.min(0, ...allGaps);
  const rawMax = Math.max(0, ...allGaps);
  const { domainMin, domainMax, ticks } = computeNiceGapTicks(rawMin, rawMax);
  const domainSpan = Math.max(1, domainMax - domainMin);

  const width = 560;
  const height = 232;
  const padLeft = 64;
  const padRight = 76;
  const padTop = 20;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (year: number) =>
    horizonYears <= 1
      ? padLeft + plotW / 2
      : padLeft + ((year - 1) / (horizonYears - 1)) * plotW;
  const yFor = (val: number) => padTop + plotH - ((val - domainMin) / domainSpan) * plotH;
  const zeroY = yFor(0);

  const activeFocus: Exclude<AccountStrategyCode, 'direct_only'> =
    selectedStrategy === 'direct_only' ? 'combo_optimal' : selectedStrategy;

  // Draw non-focused lines first, active focused line + soft area on top
  const renderOrder = [
    ...taxSavingOrder.filter((c) => c !== activeFocus),
    activeFocus,
  ];

  // Collision-safe right-edge endpoint labels (minimum 15px vertical spacing)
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
  const minLabelGap = 15;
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

  const xTicks = [1, Math.max(2, Math.round(horizonYears / 2)), horizonYears].filter(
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

      <div className="w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="미국 직투 대비 3가지 절세 전략의 연도별 세후 누적 격차 그래프"
          className="block h-auto w-full"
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
                  fontSize="11"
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
                    stroke="var(--surface-recessed)"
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
                fontSize={isFocused ? '11.5' : '10.5'}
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
              fontSize="11"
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

interface TaxSavingAccountsCalculatorProps {
  initialRankingsByBand?: Record<SalaryBracket, ToolRankingSnapshot>;
  shareUrl?: string;
  initialSharedBenchmark?: TaxSavingAccountsScorecardShare | null;
}

export function TaxSavingAccountsCalculator({
  initialRankingsByBand,
  shareUrl = 'https://roundfolio.net/tools/tax-saving-accounts',
  initialSharedBenchmark = null,
}: TaxSavingAccountsCalculatorProps = {}) {
  const initialPresetObj = ACCOUNT_PRESETS.find(
    (p) => p.id === (initialSharedBenchmark?.presetId ?? 'sp500'),
  ) ?? ACCOUNT_PRESETS[0]!;
  const [activePreset, setActivePreset] = useState<AccountPresetId | null>(initialPresetObj.id);
  const [salaryBracket, setSalaryBracket] = useState<SalaryBracket>('under_50m');
  const [monthlyMan, setMonthlyMan] = useState<number>(50);
  const [horizonYears, setHorizonYears] = useState<number>(
    initialSharedBenchmark?.horizonYears ?? initialPresetObj.horizonYears,
  );
  const [annualPriceReturnPct, setAnnualPriceReturnPct] = useState<number>(
    initialPresetObj.annualPriceReturnPct,
  );
  const [priceReturnDraft, setPriceReturnDraft] = useState<string>(
    String(initialPresetObj.annualPriceReturnPct),
  );
  const [annualDividendYieldPct, setAnnualDividendYieldPct] = useState<number>(
    initialPresetObj.annualDividendYieldPct,
  );
  const [dividendYieldDraft, setDividendYieldDraft] = useState<string>(
    String(initialPresetObj.annualDividendYieldPct),
  );
  const [withdrawalMode, setWithdrawalMode] = useState<WithdrawalMode>('pension_55');
  const [reinvestTaxCredit, setReinvestTaxCredit] = useState<boolean>(true);
  const [enableIsaToPensionTransfer, setEnableIsaToPensionTransfer] = useState<boolean>(true);
  const [selectedStrategy, setSelectedStrategy] = useState<AccountStrategyCode>(
    initialSharedBenchmark?.strategyCode ?? 'combo_optimal',
  );
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const hasTrackedInteractRef = useRef<boolean>(false);
  const trackedLandingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!initialSharedBenchmark || trackedLandingRef.current) return;
    trackedLandingRef.current = true;
    trackShareLanding({
      surface: 'tax_saving_accounts',
      shareKind: 'scorecard',
      sharedRefId: `${initialSharedBenchmark.grade}_${initialSharedBenchmark.strategyCode}`,
    });
  }, [initialSharedBenchmark]);

  const recordFirstInteract = (trigger: ToolInteractTrigger) => {
    if (hasTrackedInteractRef.current) return;
    hasTrackedInteractRef.current = true;
    trackToolFirstInteract(
      'tax-saving-accounts',
      trigger,
      initialSharedBenchmark ? { fromShare: true } : undefined,
    );
    if (initialSharedBenchmark) {
      trackShareEngage({
        surface: 'tax_saving_accounts',
        shareKind: 'scorecard',
        action: trigger,
      });
    }
  };

  const result = useMemo(
    () =>
      simulateTaxSavingAccounts({
        salaryBracket,
        monthlyContributionKrw: monthlyMan * 10_000,
        horizonYears,
        annualPriceReturnPct,
        annualDividendYieldPct,
        withdrawalMode,
        reinvestTaxCredit,
        enableIsaToPensionTransfer,
        selectedStrategy,
      }),
    [
      salaryBracket,
      monthlyMan,
      horizonYears,
      annualPriceReturnPct,
      annualDividendYieldPct,
      withdrawalMode,
      reinvestTaxCredit,
      enableIsaToPensionTransfer,
      selectedStrategy,
    ],
  );

  const recordNextCompletion = (overrides: Partial<TaxSavingAccountsInput>) => {
    const nextRes = simulateTaxSavingAccounts({
      salaryBracket,
      monthlyContributionKrw: monthlyMan * 10_000,
      horizonYears,
      annualPriceReturnPct,
      annualDividendYieldPct,
      withdrawalMode,
      reinvestTaxCredit,
      enableIsaToPensionTransfer,
      selectedStrategy,
      ...overrides,
    });
    recordToolCompletion('tax-saving-accounts', nextRes.grade);
  };

  const applyPreset = (presetId: AccountPresetId) => {
    const preset = ACCOUNT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    recordFirstInteract('preset');
    trackToolOptionSelect({
      toolId: 'tax-saving-accounts',
      optionGroup: 'preset',
      optionValue: presetId,
    });
    setActivePreset(presetId);
    setMonthlyMan(Math.round(preset.monthlyContributionKrw / 10_000));
    setAnnualPriceReturnPct(preset.annualPriceReturnPct);
    setPriceReturnDraft(String(preset.annualPriceReturnPct));
    setAnnualDividendYieldPct(preset.annualDividendYieldPct);
    setDividendYieldDraft(String(preset.annualDividendYieldPct));
    setHorizonYears(preset.horizonYears);

    recordNextCompletion({
      monthlyContributionKrw: preset.monthlyContributionKrw,
      horizonYears: preset.horizonYears,
      annualPriceReturnPct: preset.annualPriceReturnPct,
      annualDividendYieldPct: preset.annualDividendYieldPct,
    });
  };

  const selected = result.selectedResult;
  const maxNet = Math.max(1, result.bestStrategy.netAfterTaxKrw);
  const directResult = result.strategies.direct_only;
  const vsChallenger =
    selectedStrategy !== 'direct_only'
      ? selected
      : result.bestStrategy.strategyCode !== 'direct_only'
        ? result.bestStrategy
        : result.strategies.combo_optimal;
  const vsDiffKrw = vsChallenger.netAfterTaxKrw - directResult.netAfterTaxKrw;
  const presetShortLabels: Record<AccountPresetId, string> = {
    sp500: 'S&P500 적립',
    nasdaq100: '나스닥100',
    us_dividend: '미국 배당성장',
  };
  const presetEtfPairs: Record<AccountPresetId, { taxSaving: string; direct: string }> = {
    sp500: { taxSaving: 'KODEX·TIGER 미국S&P500', direct: 'VOO' },
    nasdaq100: { taxSaving: 'KODEX·TIGER 미국나스닥100', direct: 'QQQ' },
    us_dividend: { taxSaving: 'KODEX·ACE 미국배당다우존스', direct: 'SCHD' },
  };
  const activeEtfPair = activePreset ? presetEtfPairs[activePreset] : null;
  const annualMan = monthlyMan * 12;
  const overflowAllocation = (() => {
    if (vsChallenger.strategyCode === 'pension_only' && annualMan > 1_800) {
      return {
        taxSavingText: '연금·IRP 1,800만',
        spillText: `직투 ${(annualMan - 1_800).toLocaleString('ko-KR')}만`,
      };
    }
    if (vsChallenger.strategyCode === 'isa_only' && annualMan > 2_000) {
      return {
        taxSavingText: 'ISA 2,000만',
        spillText: `직투 ${(annualMan - 2_000).toLocaleString('ko-KR')}만`,
      };
    }
    if (vsChallenger.strategyCode === 'combo_optimal' && annualMan > 2_900) {
      return {
        taxSavingText: '연금 900만 · ISA 2,000만',
        spillText: `직투 ${(annualMan - 2_900).toLocaleString('ko-KR')}만`,
      };
    }
    return null;
  })();
  const salaryCompactLabels: Record<SalaryBracket, string> = {
    under_50m: '5,000만 이하',
    band_50m_55m: '5,000~5,500만',
    over_55m: '5,500만 초과',
  };

  const vsDirectPct =
    directResult.netAfterTaxKrw > 0
      ? Math.round(
          ((selected.netAfterTaxKrw - directResult.netAfterTaxKrw) / directResult.netAfterTaxKrw) *
            100,
        )
      : 0;

  const shareOrigin = useMemo(() => {
    try {
      return new URL(shareUrl).origin;
    } catch {
      return 'https://roundfolio.net';
    }
  }, [shareUrl]);

  const fallbackRankingsByBand = useMemo(() => {
    if (initialRankingsByBand) return initialRankingsByBand;
    const empty = (band: SalaryBracket): ToolRankingSnapshot => ({
      toolId: 'tax-saving-accounts',
      requestedBand: band,
      effectiveBand: band,
      mode: 'baseline',
      totalToolSubmissions: 0,
      effectiveSampleCount: 0,
      liveThreshold: 100,
      bandFallbackToAll: false,
      strategies: [],
      efficiencyBuckets: [],
    });
    return {
      under_50m: empty('under_50m'),
      band_50m_55m: empty('band_50m_55m'),
      over_55m: empty('over_55m'),
    };
  }, [initialRankingsByBand]);

  const selectedDiffKrw = selected.vsDirectAdvantageKrw;
  const formattedSignedDiffKrw =
    selectedDiffKrw > 0 ? `+${formatKrwKorean(selectedDiffKrw)}` : formatKrwKorean(selectedDiffKrw);
  const vsDirectLabel = vsDirectPct < 0 ? '직투 대비 세후 격차' : '직투 대비 세후 우위';
  const accountGradeCaption =
    selectedStrategy === 'direct_only'
      ? '미국 직투 단독 기준선입니다. 절세계좌 조합과 세후 실수령액 차이를 비교해 보세요.'
      : selectedDiffKrw > 0
        ? `미국 직투보다 세후 실수령액이 ${formatSignedPct(vsDirectPct)} 유리합니다.`
        : selectedDiffKrw < 0
          ? `현재 조건에서는 미국 직투가 세후 ${formatSignedPct(Math.abs(vsDirectPct))} 유리합니다.`
          : '현재 조건에서는 미국 직투와 세후 실수령액이 같습니다.';

  const accountPrivacyMetrics = [
    { label: '선택 계좌 전략', value: ACCOUNT_STRATEGY_LABELS[selectedStrategy] },
    { label: vsDirectLabel, value: formatSignedPct(vsDirectPct) },
    {
      label: '비교 조건',
      value: `${activePreset ? `${ACCOUNT_PRESET_SHARE_LABELS[activePreset]} · ` : ''}${horizonYears}년`,
    },
  ];

  const accountAmountMetrics = [
    { label: '선택 전략 세후 실수령', value: formatKrwKorean(selected.netAfterTaxKrw) },
    { label: '미국 직투 세후 실수령', value: formatKrwKorean(directResult.netAfterTaxKrw) },
    {
      label: '직투 대비 세후 격차',
      value: formattedSignedDiffKrw,
    },
  ];

  return (
    <div data-testid="tax-saving-accounts-calculator" className="space-y-5">
      {initialSharedBenchmark && (
        <ToolSharedBenchmarkBanner
          kind="tax_saving_accounts"
          benchmark={initialSharedBenchmark}
          strategyLabel={ACCOUNT_STRATEGY_LABELS[initialSharedBenchmark.strategyCode]}
          myGrade={result.grade}
          myVsDirectPct={vsDirectPct}
        />
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] lg:items-start lg:gap-8">
      {/* Interactive Simulator Workspace */}
      <div className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6">
        {/* 1. Compact 1-Line Investment Presets */}
        <div
          role="group"
          aria-label="대표 투자 프리셋"
          className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-1"
        >
          {ACCOUNT_PRESETS.map((preset) => {
            const isSelected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`preset-${preset.id}`}
                aria-pressed={isSelected}
                onClick={() => applyPreset(preset.id)}
                className={`cursor-pointer truncate rounded-lg px-2 py-2 text-center text-xs transition-colors duration-150 ${
                  isSelected
                    ? 'bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                    : 'font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {presetShortLabels[preset.id]}
              </button>
            );
          })}
        </div>

        {/* 2. Instant VS Hero Result Panel (Always visible above the fold) */}
        <div
          data-testid="vs-hero-summary"
          aria-live="polite"
          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] font-medium text-[var(--ink-muted)] tabular-num">
            <span>
              {horizonYears}년 · 월 {monthlyMan.toLocaleString('ko-KR')}만 원 기준
            </span>
            {withdrawalMode === 'early_cancel' ? (
              <span className="font-semibold text-[var(--semantic-pressure)]">중도 해지 16.5% 적용</span>
            ) : (
              <span>세후 실수령액 비교</span>
            )}
          </div>

          <div
            data-testid="vs-hero-verdict"
            className="mt-1.5 break-keep text-[19px] font-extrabold leading-[1.3] tracking-[-0.025em] text-[var(--ink-primary)] tabular-num sm:text-[21px]"
          >
            {vsDiffKrw > 0 ? (
              <>
                절세계좌가{' '}
                <span className="text-[var(--semantic-benefit)]">
                  +{formatKrwKorean(vsDiffKrw)}
                </span>{' '}
                더 유리
              </>
            ) : vsDiffKrw < 0 ? (
              <>
                미국 직투가{' '}
                <span className="text-[var(--semantic-pressure)]">
                  +{formatKrwKorean(Math.abs(vsDiffKrw))}
                </span>{' '}
                더 유리
              </>
            ) : (
              '절세계좌와 미국 직투 동일'
            )}
          </div>

          <div
            data-testid="vs-hero-etf-pair"
            className="mt-1 h-[18px] truncate text-[11.5px] leading-[18px] font-medium text-[var(--ink-secondary)] tabular-num"
          >
            {activeEtfPair ? (
              <>
                <span>{activeEtfPair.taxSaving}</span>
                <span className="mx-1.5 text-[var(--ink-muted)]">vs</span>
                <span>{activeEtfPair.direct}</span>
              </>
            ) : (
              <span>
                직접 입력 · 주가 {annualPriceReturnPct}% · 배당 {annualDividendYieldPct}%
              </span>
            )}
          </div>

          <div className="mt-3.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-[var(--border-hairline)] pt-3">
            <div className="min-w-0">
              <div className="truncate text-[11.5px] font-semibold text-[var(--accent-ink)]">
                {vsChallenger.label}
              </div>
              <div
                data-testid="vs-hero-tax-saving-net"
                className="mt-0.5 text-[16px] font-extrabold leading-[1.25] tracking-[-0.02em] text-[var(--ink-primary)] tabular-num sm:text-[18px]"
              >
                {formatKrwKorean(vsChallenger.netAfterTaxKrw)}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-num">
                세금 {formatKrwKorean(vsChallenger.totalTaxPaidKrw)}
              </div>
            </div>

            <span
              aria-hidden="true"
              className="px-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[var(--ink-muted)]"
            >
              VS
            </span>

            <div className="min-w-0 text-right">
              <div className="truncate text-[11.5px] font-semibold text-[var(--ink-muted)]">
                미국 직투 단독
              </div>
              <div
                data-testid="vs-hero-direct-net"
                className="mt-0.5 text-[16px] font-extrabold leading-[1.25] tracking-[-0.02em] text-[var(--ink-secondary)] tabular-num sm:text-[18px]"
              >
                {formatKrwKorean(directResult.netAfterTaxKrw)}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-num">
                세금 {formatKrwKorean(directResult.totalTaxPaidKrw)}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Compact 1-Line Salary Bracket Selector */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-bold text-[var(--ink-primary)]">총급여</span>
            <span
              data-testid="active-tax-rule-summary"
              className="tabular-num text-[11px] font-semibold text-[var(--accent-ink)]"
            >
              연금 공제 {result.pensionCreditRatePct}% · ISA {result.isaTypeLabel}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['under_50m', 'band_50m_55m', 'over_55m'] as const).map((bracket) => {
              const active = salaryBracket === bracket;
              return (
                <button
                  key={bracket}
                  type="button"
                  data-testid={`salary-${bracket}`}
                  aria-pressed={active}
                  onClick={() => {
                    if (salaryBracket !== bracket) {
                      recordFirstInteract('salary_bracket');
                      trackToolOptionSelect({
                        toolId: 'tax-saving-accounts',
                        optionGroup: 'salary_bracket',
                        optionValue: bracket,
                      });
                    }
                    setSalaryBracket(bracket);
                    recordNextCompletion({ salaryBracket: bracket });
                  }}
                  className={`cursor-pointer truncate rounded-lg border px-2 py-2 text-center text-[11.5px] transition-colors duration-150 sm:text-xs ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {salaryCompactLabels[bracket]}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Contribution & Horizon Sliders */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="monthly-contrib-slider" className="text-xs font-bold text-[var(--ink-primary)]">
                월 투자 금액
              </label>
              <span className="text-xs font-bold text-[var(--accent-ink)] tabular-num">
                월 {monthlyMan.toLocaleString('ko-KR')}만 원 (연 {(monthlyMan * 12).toLocaleString('ko-KR')}만 원)
              </span>
            </div>
            <input
              id="monthly-contrib-slider"
              data-testid="monthly-contrib-slider"
              type="range"
              min={10}
              max={500}
              step={10}
              value={monthlyMan}
              onChange={(e) => {
                const nextMonthlyMan = Number(e.target.value);
                recordFirstInteract('slider');
                setMonthlyMan(nextMonthlyMan);
                recordNextCompletion({ monthlyContributionKrw: nextMonthlyMan * 10_000 });
              }}
              className="w-full accent-[var(--brand-coral)]"
            />
            {overflowAllocation && (
              <div
                data-testid="monthly-overflow-note"
                role="status"
                className="mt-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--surface-accent-soft)] px-3 py-2 text-[11.5px] leading-[1.45] tabular-num"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-coral)]"
                  />
                  <span className="font-bold text-[var(--accent-ink)]">연 한도 초과</span>
                  <span className="font-medium text-[var(--ink-secondary)]">
                    초과분은 직투 자동 분산
                  </span>
                </div>
                <div className="mt-0.5 pl-3 font-semibold text-[var(--ink-primary)]">
                  <span>{overflowAllocation.taxSavingText}</span>
                  <span className="mx-1 text-[var(--ink-muted)]">·</span>
                  <span className="font-bold text-[var(--accent-ink)]">
                    {overflowAllocation.spillText}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="horizon-years-slider" className="text-xs font-bold text-[var(--ink-primary)]">
                투자 기간
              </label>
              <span className="text-xs font-bold text-[var(--ink-primary)] tabular-num">
                {horizonYears}년 (원금 {formatKrwKorean(monthlyMan * 10_000 * 12 * horizonYears)})
              </span>
            </div>
            <input
              id="horizon-years-slider"
              data-testid="horizon-years-slider"
              type="range"
              min={3}
              max={30}
              step={1}
              value={horizonYears}
              onChange={(e) => {
                const nextYears = Number(e.target.value);
                recordFirstInteract('slider');
                setHorizonYears(nextYears);
                recordNextCompletion({ horizonYears: nextYears });
              }}
              className="w-full accent-[var(--brand-coral)]"
            />
          </div>
        </div>

        {/* 5. Collapsible Advanced Conditions (Returns, Withdrawal Mode & Tax-Rule Switches) */}
        <div className="border-t border-[var(--border-hairline)] pt-3.5">
          <button
            type="button"
            data-testid="toggle-advanced-settings"
            aria-expanded={showAdvanced}
            onClick={() => {
              const nextOpen = !showAdvanced;
              setShowAdvanced(nextOpen);
              if (nextOpen) {
                recordFirstInteract('advanced_toggle');
                trackToolOptionSelect({
                  toolId: 'tax-saving-accounts',
                  optionGroup: 'advanced',
                  optionValue: 'open',
                });
              }
            }}
            className="flex w-full cursor-pointer items-center justify-between gap-2 py-1 text-left"
          >
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="shrink-0 text-xs font-bold text-[var(--ink-primary)]">세부 조건</span>
              <span className="truncate text-[11.5px] text-[var(--ink-muted)] tabular-num">
                주가 {annualPriceReturnPct}% · 배당 {annualDividendYieldPct}% ·{' '}
                <span className={withdrawalMode === 'early_cancel' ? 'font-semibold text-[var(--semantic-pressure)]' : ''}>
                  {withdrawalMode === 'early_cancel' ? '중도 해지 16.5%' : '55세 연금 수령'}
                </span>
              </span>
            </div>
            <span className="shrink-0 text-xs font-semibold text-[var(--accent-ink)]">
              {showAdvanced ? '접기' : '변경'}
            </span>
          </button>

          {showAdvanced && (
            <div data-testid="advanced-settings-panel" className="mt-3.5 space-y-4 border-t border-[var(--border-hairline)] pt-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="price-return-input" className="text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                    연 예상 주가상승률 (%)
                  </label>
                  <input
                    id="price-return-input"
                    data-testid="price-return-input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={priceReturnDraft}
                    onChange={(e) => {
                      const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: true });
                      if (cleaned === null) return;
                      setPriceReturnDraft(cleaned);
                      setActivePreset(null);
                      const parsed = parseNumericDraft(cleaned);
                      if (parsed === null) return;
                      const nextReturn = Math.min(20, Math.max(0, parsed));
                      recordFirstInteract('input');
                      setAnnualPriceReturnPct(nextReturn);
                      recordNextCompletion({ annualPriceReturnPct: nextReturn });
                    }}
                    onBlur={() => {
                      const wasIncomplete = parseNumericDraft(priceReturnDraft) === null;
                      const committed = commitNumericDraft(priceReturnDraft, {
                        min: 0,
                        max: 20,
                        fallback: 0,
                        decimals: 1,
                      });
                      setAnnualPriceReturnPct(committed.value);
                      setPriceReturnDraft(committed.text);
                      if (wasIncomplete) {
                        recordNextCompletion({ annualPriceReturnPct: committed.value });
                      }
                    }}
                    className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dividend-yield-input" className="text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                    연 배당률 (% · 미국 15% 선차감)
                  </label>
                  <input
                    id="dividend-yield-input"
                    data-testid="dividend-yield-input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={dividendYieldDraft}
                    onChange={(e) => {
                      const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: true });
                      if (cleaned === null) return;
                      setDividendYieldDraft(cleaned);
                      setActivePreset(null);
                      const parsed = parseNumericDraft(cleaned);
                      if (parsed === null) return;
                      const nextYield = Math.min(10, Math.max(0, parsed));
                      recordFirstInteract('input');
                      setAnnualDividendYieldPct(nextYield);
                      recordNextCompletion({ annualDividendYieldPct: nextYield });
                    }}
                    onBlur={() => {
                      const wasIncomplete = parseNumericDraft(dividendYieldDraft) === null;
                      const committed = commitNumericDraft(dividendYieldDraft, {
                        min: 0,
                        max: 10,
                        fallback: 0,
                        decimals: 1,
                      });
                      setAnnualDividendYieldPct(committed.value);
                      setDividendYieldDraft(committed.text);
                      if (wasIncomplete) {
                        recordNextCompletion({ annualDividendYieldPct: committed.value });
                      }
                    }}
                    className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink-primary)]">수령 방식</span>
                <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-0.5">
                  <button
                    type="button"
                    data-testid="withdrawal-pension-55"
                    aria-pressed={withdrawalMode === 'pension_55'}
                    onClick={() => {
                      if (withdrawalMode !== 'pension_55') {
                        recordFirstInteract('withdrawal_mode');
                        trackToolOptionSelect({
                          toolId: 'tax-saving-accounts',
                          optionGroup: 'withdrawal_mode',
                          optionValue: 'pension_55',
                        });
                      }
                      setWithdrawalMode('pension_55');
                      recordNextCompletion({ withdrawalMode: 'pension_55' });
                    }}
                    className={`cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                      withdrawalMode === 'pension_55'
                        ? 'bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    만 55세 연금 (5.5%)
                  </button>
                  <button
                    type="button"
                    data-testid="withdrawal-early-cancel"
                    aria-pressed={withdrawalMode === 'early_cancel'}
                    onClick={() => {
                      if (withdrawalMode !== 'early_cancel') {
                        recordFirstInteract('withdrawal_mode');
                        trackToolOptionSelect({
                          toolId: 'tax-saving-accounts',
                          optionGroup: 'withdrawal_mode',
                          optionValue: 'early_cancel',
                        });
                      }
                      setWithdrawalMode('early_cancel');
                      recordNextCompletion({ withdrawalMode: 'early_cancel' });
                    }}
                    className={`cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                      withdrawalMode === 'early_cancel'
                        ? 'bg-[var(--semantic-pressure)] text-white'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    중도 해지 (16.5%)
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <span>세액공제 환급금 재투자</span>
                  <span className="relative inline-flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      role="switch"
                      data-testid="toggle-reinvest-credit"
                      checked={reinvestTaxCredit}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        recordFirstInteract('strategy_toggle');
                        trackToolOptionSelect({
                          toolId: 'tax-saving-accounts',
                          optionGroup: 'tax_rule_switch',
                          optionValue: 'reinvest_credit',
                          enabled: checked,
                        });
                        setReinvestTaxCredit(checked);
                        recordNextCompletion({ reinvestTaxCredit: checked });
                      }}
                      className="peer sr-only"
                    />
                    <span className="h-[20px] w-[36px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                    <span className="pointer-events-none absolute top-[2px] left-[2px] h-[16px] w-[16px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                  </span>
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <span>ISA 3년 만기 연금저축 이전 (최대 300만 추가 공제)</span>
                  <span className="relative inline-flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      role="switch"
                      data-testid="toggle-isa-transfer"
                      checked={enableIsaToPensionTransfer}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        recordFirstInteract('strategy_toggle');
                        trackToolOptionSelect({
                          toolId: 'tax-saving-accounts',
                          optionGroup: 'tax_rule_switch',
                          optionValue: 'isa_transfer',
                          enabled: checked,
                        });
                        setEnableIsaToPensionTransfer(checked);
                        recordNextCompletion({ enableIsaToPensionTransfer: checked });
                      }}
                      className="peer sr-only"
                    />
                    <span className="h-[20px] w-[36px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                    <span className="pointer-events-none absolute top-[2px] left-[2px] h-[16px] w-[16px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* 4-Strategy After-Tax Comparison Bars (Click to Select Strategy) */}
        <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
              4가지 계좌 전략 세후 실수령액 비교
            </h3>
            <span className="text-[11.5px] text-[var(--ink-muted)]">
              전략 선택 시 위 VS 비교와 그래프 기준이 바뀝니다
            </span>
          </div>

          <div className="space-y-2.5">
            {result.orderedStrategies.map((item, rankIdx) => {
              const isSelected = item.strategyCode === selectedStrategy;
              const widthPct = Math.max(8, Math.round((item.netAfterTaxKrw / maxNet) * 100));
              return (
                <button
                  key={item.strategyCode}
                  type="button"
                  data-testid={`strategy-row-${item.strategyCode}`}
                  data-rank={rankIdx + 1}
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (selectedStrategy !== item.strategyCode) {
                      recordFirstInteract('strategy_select');
                      trackToolOptionSelect({
                        toolId: 'tax-saving-accounts',
                        optionGroup: 'strategy',
                        optionValue: item.strategyCode,
                      });
                    }
                    setSelectedStrategy(item.strategyCode);
                    recordNextCompletion({ selectedStrategy: item.strategyCode });
                  }}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors duration-150 ${
                    isSelected
                      ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="tabular-num text-xs font-bold text-[var(--ink-muted)]">
                        #{rankIdx + 1}
                      </span>
                      <span className="text-[13px] font-bold text-[var(--ink-primary)]">
                        {item.label}
                      </span>
                    </div>
                    <div className="text-right tabular-num">
                      <span
                        data-testid={`strategy-net-${item.strategyCode}`}
                        className="text-[15px] font-extrabold text-[var(--ink-primary)]"
                      >
                        {formatKrwKorean(item.netAfterTaxKrw)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 h-[7px] w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: STRATEGY_COLORS[item.strategyCode],
                      }}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-[var(--ink-secondary)] tabular-num">
                    <span>
                      {item.strategyCode === 'direct_only'
                        ? '비교 기준선'
                        : item.vsDirectAdvantageKrw === 0
                          ? '직투와 동일'
                          : `직투 대비 ${item.vsDirectAdvantageKrw > 0 ? '+' : ''}${formatKrwKorean(item.vsDirectAdvantageKrw)}`}
                    </span>
                    <span>
                      세액공제 {formatKrwKorean(item.cumulativeTaxCreditRefundKrw)} · 총 세금{' '}
                      {formatKrwKorean(item.totalTaxPaidKrw)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Yearly Cumulative Advantage vs Direct Account Chart */}
        <StrategyGapChart
          strategies={result.strategies}
          horizonYears={horizonYears}
          selectedStrategy={selectedStrategy}
        />

        <p className="border-t border-[var(--border-hairline)] pt-3 text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
          2026년 세법 기준 추정치이며 실제 신고 세액 및 투자 결과와 다를 수 있습니다. ISA는 3년
          만기 해지·재가입을 기본 반영하며, 2025년 개정 외국납부세액 선환급 폐지에 따라 미국 배당금
          15% 원천징수를 선차감해 계산합니다.
        </p>
      </div>

      <ToolResultPanel
        toolId="tax-saving-accounts"
        toolTitle="절세계좌 시뮬레이터"
        grade={result.grade}
        gradeCaption={accountGradeCaption}
        headlineLabel="직투 대비 세후 격차"
        headlineValue={formattedSignedDiffKrw}
        subCaption={`${ACCOUNT_STRATEGY_LABELS[selectedStrategy]} · 직투 대비 ${formatSignedPct(vsDirectPct)} (${horizonYears}년)`}
        profileBand={result.profileBand}
        profileBandLabel={`총급여 ${SALARY_BRACKET_RULES[salaryBracket].label}`}
        strategyCode={result.strategyCode}
        strategyLabel={ACCOUNT_STRATEGY_LABELS[result.strategyCode]}
        efficiencyBucket={result.efficiencyBucket}
        canSubmitRanking={true}
        shareUrl={shareUrl}
        buildShareUrl={(tp) =>
          buildTaxSavingAccountsShareUrl(shareOrigin, {
            grade: result.grade,
            strategyCode: result.strategyCode,
            vsDirectPct,
            horizonYears,
            presetId: activePreset ?? undefined,
            topPercentile: tp,
          })
        }
        shareHeadlineLabel={vsDirectLabel}
        shareHeadlineValue={formatSignedPct(vsDirectPct)}
        shareMetrics={accountAmountMetrics}
        privacySafeMetrics={accountPrivacyMetrics}
        optionalAmountToggleLabel="예상 세후 격차 함께 표시"
        optionalAmountHeadline={{
          label: '직투 대비 세후 격차',
          value: formattedSignedDiffKrw,
        }}
        initialRanking={fallbackRankingsByBand[salaryBracket]}
        initialRankingsByBand={fallbackRankingsByBand}
      />
      </div>
    </div>
  );
}
