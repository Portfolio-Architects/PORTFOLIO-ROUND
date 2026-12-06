import { useMemo, useState } from 'react';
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
import type { ToolRankingSnapshot } from '../../lib/tools/ranking-stats.js';
import { formatKrwKorean } from '../../lib/tools/share-card-canvas.js';
import { recordToolCompletion } from '../../lib/tools/tool-progress.js';
import { ToolResultPanel } from './ToolResultPanel.js';

interface TaxSavingAccountsCalculatorProps {
  initialRanking: ToolRankingSnapshot;
  shareUrl: string;
}

const STRATEGY_COLORS: Record<AccountStrategyCode, string> = {
  combo_optimal: 'var(--brand-coral)',
  pension_only: 'var(--sector-cobalt)',
  isa_only: 'var(--semantic-benefit)',
  direct_only: 'var(--ink-muted)',
};

function StrategyLineChart({
  strategies,
  horizonYears,
}: {
  strategies: Record<AccountStrategyCode, StrategySimulationResult>;
  horizonYears: number;
}) {
  const order: readonly AccountStrategyCode[] = [
    'combo_optimal',
    'pension_only',
    'isa_only',
    'direct_only',
  ];

  const allValues = order.flatMap((code) =>
    strategies[code].yearlyCurve.map((pt) => pt.netAfterTaxKrw),
  );
  const maxVal = Math.max(10_000_000, ...allValues);

  const formatAxisEok = (krw: number): string => {
    if (!Number.isFinite(krw) || krw <= 0) return '0';
    const totalMan = Math.round(krw / 10_000);
    if (totalMan >= 10_000) {
      const eok = totalMan / 10_000;
      return eok >= 100 ? `${Math.round(eok).toLocaleString('en-US')}억` : `${eok.toFixed(1)}억`;
    }
    return `${totalMan.toLocaleString('en-US')}만`;
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(maxVal * ratio));
  const maxTickLabelLen = Math.max(...ticks.map((t) => formatAxisEok(t).length));

  const width = 620;
  const height = 230;
  const padLeft = Math.min(82, Math.max(58, Math.ceil(maxTickLabelLen * 8 + 16)));
  const padRight = 24;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (year: number) =>
    horizonYears <= 1
      ? padLeft + plotW / 2
      : padLeft + ((year - 1) / (horizonYears - 1)) * plotW;
  const yFor = (val: number) => padTop + plotH - (val / maxVal) * plotH;

  return (
    <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
          연도별 세후 실수령 자산 추이
        </h3>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] text-[var(--ink-secondary)]">
          {order.map((code) => (
            <span key={code} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-[3px] w-3 rounded-full"
                style={{ backgroundColor: STRATEGY_COLORS[code] }}
              />
              <span>{ACCOUNT_STRATEGY_LABELS[code]}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="4가지 절세 계좌 전략의 연도별 세후 실수령 자산 추이 그래프"
          className="block h-auto w-full min-w-[320px]"
        >
          {ticks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--ink-muted)"
                  fontSize="10.5"
                >
                  {formatAxisEok(tick)}
                </text>
              </g>
            );
          })}

          {order.map((code) => {
            const pts = strategies[code].yearlyCurve;
            const pathD = pts
              .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xFor(pt.year).toFixed(1)} ${yFor(pt.netAfterTaxKrw).toFixed(1)}`)
              .join(' ');
            return (
              <path
                key={code}
                d={pathD}
                fill="none"
                stroke={STRATEGY_COLORS[code]}
                strokeWidth={code === 'combo_optimal' ? 2.6 : 2}
                strokeDasharray={code === 'direct_only' ? '4 3' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          })}

          {[1, Math.max(2, Math.round(horizonYears / 2)), horizonYears]
            .filter((v, idx, arr) => arr.indexOf(v) === idx)
            .map((yr) => (
              <text
                key={yr}
                x={xFor(yr)}
                y={height - 10}
                textAnchor="middle"
                fill="var(--ink-muted)"
                fontSize="11"
              >
                {yr}년차
              </text>
            ))}
        </svg>
      </div>
    </div>
  );
}

export function TaxSavingAccountsCalculator({
  initialRanking,
  shareUrl,
}: TaxSavingAccountsCalculatorProps) {
  const [activePreset, setActivePreset] = useState<AccountPresetId | null>('sp500');
  const [salaryBracket, setSalaryBracket] = useState<SalaryBracket>('under_50m');
  const [monthlyMan, setMonthlyMan] = useState<number>(50);
  const [horizonYears, setHorizonYears] = useState<number>(15);
  const [annualPriceReturnPct, setAnnualPriceReturnPct] = useState<number>(7.5);
  const [priceReturnDraft, setPriceReturnDraft] = useState<string>('7.5');
  const [annualDividendYieldPct, setAnnualDividendYieldPct] = useState<number>(1.3);
  const [dividendYieldDraft, setDividendYieldDraft] = useState<string>('1.3');
  const [withdrawalMode, setWithdrawalMode] = useState<WithdrawalMode>('pension_55');
  const [reinvestTaxCredit, setReinvestTaxCredit] = useState<boolean>(true);
  const [enableIsaToPensionTransfer, setEnableIsaToPensionTransfer] = useState<boolean>(true);
  const [selectedStrategy, setSelectedStrategy] = useState<AccountStrategyCode>('combo_optimal');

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
  const advantageText =
    selected.vsDirectAdvantageKrw > 0
      ? `미국 직투보다 ${formatKrwKorean(selected.vsDirectAdvantageKrw)} 더 수령`
      : selected.vsDirectAdvantageKrw < 0
        ? `미국 직투보다 ${formatKrwKorean(Math.abs(selected.vsDirectAdvantageKrw))} 적게 수령`
        : '미국 직투 단독 기준선';

  const gradeCaption =
    withdrawalMode === 'early_cancel'
      ? `중도 해지 16.5% 기타소득세 반영 결과입니다. 현재 조건 최고 전략은 ${result.bestStrategy.label}입니다.`
      : `선택한 ${selected.label} 전략은 4개 전략 중 세후 효율 ${result.efficiencyScore}점입니다.`;

  const shareMetrics = [
    { label: '최종 세후 실수령액', value: formatKrwKorean(selected.netAfterTaxKrw) },
    {
      label: '미국 직투 대비 격차',
      value: `${selected.vsDirectAdvantageKrw > 0 ? '+' : ''}${formatKrwKorean(selected.vsDirectAdvantageKrw)}`,
    },
    { label: '누적 세액공제 환급', value: formatKrwKorean(selected.cumulativeTaxCreditRefundKrw) },
  ];

  return (
    <div
      data-testid="tax-saving-accounts-calculator"
      className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] lg:items-start lg:gap-8"
    >
      {/* Left Interactive Simulator */}
      <div className="round-anchor-card min-w-0 space-y-6 p-5 sm:p-6">
        {/* 3 One-Click Presets */}
        <div className="space-y-2.5 border-b border-[var(--border-hairline)] pb-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-bold text-[var(--ink-primary)]">
              대표 투자 프리셋
            </h2>
            <span className="text-[11.5px] text-[var(--ink-muted)]">
              클릭 한 번으로 바로 비교합니다
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {ACCOUNT_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`preset-${preset.id}`}
                  aria-pressed={isSelected}
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors duration-150 ${
                    isSelected
                      ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="text-xs font-bold text-[var(--ink-primary)]">{preset.label}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)] tabular-num">
                    {preset.summary}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3-Tier Salary Bracket */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-bold text-[var(--ink-primary)]">총급여 구간</span>
            <span
              data-testid="active-tax-rule-summary"
              className="text-[11.5px] font-semibold text-[var(--accent-ink)]"
            >
              연금 공제 <span className="font-mono-num">{result.pensionCreditRatePct}%</span> · ISA{' '}
              {result.isaTypeLabel}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(['under_50m', 'band_50m_55m', 'over_55m'] as const).map((bracket) => {
              const rule = SALARY_BRACKET_RULES[bracket];
              const active = salaryBracket === bracket;
              return (
                <button
                  key={bracket}
                  type="button"
                  data-testid={`salary-${bracket}`}
                  aria-pressed={active}
                  onClick={() => {
                    setSalaryBracket(bracket);
                    recordNextCompletion({ salaryBracket: bracket });
                  }}
                  className={`rounded-lg border px-3 py-2 text-left transition-colors duration-150 ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="text-xs font-bold">{rule.shortLabel}</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      active ? 'opacity-85' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    공제 <span className="font-mono-num">{(rule.pensionCreditRate * 100).toFixed(1)}%</span> ·
                    ISA <span className="font-mono-num">{rule.isaTaxFreeLimitKrw / 10_000}</span>만
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Contribution, Horizon & Return Controls */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="space-y-2">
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
                setActivePreset(null);
                setMonthlyMan(nextMonthlyMan);
                recordNextCompletion({ monthlyContributionKrw: nextMonthlyMan * 10_000 });
              }}
              className="w-full accent-[var(--brand-coral)]"
            />
          </div>

          <div className="space-y-2">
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
                setActivePreset(null);
                setHorizonYears(nextYears);
                recordNextCompletion({ horizonYears: nextYears });
              }}
              className="w-full accent-[var(--brand-coral)]"
            />
          </div>
        </div>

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

        {/* Tax Law Toggles: Withdrawal Mode, Credit Reinvestment, ISA->Pension Transfer */}
        <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--ink-primary)]">수령 방식</span>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5">
              <button
                type="button"
                data-testid="withdrawal-pension-55"
                aria-pressed={withdrawalMode === 'pension_55'}
                onClick={() => {
                  setWithdrawalMode('pension_55');
                  recordNextCompletion({ withdrawalMode: 'pension_55' });
                }}
                className={`rounded-[6px] px-3 py-1 text-xs font-semibold transition-colors duration-150 ${
                  withdrawalMode === 'pension_55'
                    ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                만 55세 연금 수령 (5.5%)
              </button>
              <button
                type="button"
                data-testid="withdrawal-early-cancel"
                aria-pressed={withdrawalMode === 'early_cancel'}
                onClick={() => {
                  setWithdrawalMode('early_cancel');
                  recordNextCompletion({ withdrawalMode: 'early_cancel' });
                }}
                className={`rounded-[6px] px-3 py-1 text-xs font-semibold transition-colors duration-150 ${
                  withdrawalMode === 'early_cancel'
                    ? 'bg-[var(--semantic-pressure)] text-white'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                중도 해지 (16.5%)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--ink-primary)]">
              <input
                type="checkbox"
                data-testid="toggle-reinvest-credit"
                checked={reinvestTaxCredit}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setReinvestTaxCredit(checked);
                  recordNextCompletion({ reinvestTaxCredit: checked });
                }}
                className="h-4 w-4 accent-[var(--brand-coral)]"
              />
              <span>세액공제 환급금 재투자</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--ink-primary)]">
              <input
                type="checkbox"
                data-testid="toggle-isa-transfer"
                checked={enableIsaToPensionTransfer}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setEnableIsaToPensionTransfer(checked);
                  recordNextCompletion({ enableIsaToPensionTransfer: checked });
                }}
                className="h-4 w-4 accent-[var(--brand-coral)]"
              />
              <span>ISA 3년 만기 연금저축 이전 (최대 300만 추가 공제)</span>
            </label>
          </div>
        </div>

        {/* 4-Strategy After-Tax Comparison Bars (Click to Select Strategy) */}
        <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
              4가지 계좌 전략 세후 실수령액 비교
            </h3>
            <span className="text-[11.5px] text-[var(--ink-muted)]">
              전략을 누르면 우측 등급과 랭킹 기준이 바뀝니다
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
                      <span className="font-mono-num text-xs font-bold text-[var(--ink-muted)]">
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

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-[3px] bg-[var(--surface-recessed)]">
                    <div
                      className="h-full rounded-[3px] transition-all duration-300"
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

        {/* Yearly Growth Line Chart */}
        <StrategyLineChart strategies={result.strategies} horizonYears={horizonYears} />

        <p className="border-t border-[var(--border-hairline)] pt-3 text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
          2026년 세법 기준 추정치이며 실제 신고 세액 및 투자 결과와 다를 수 있습니다. ISA는 3년
          만기 해지·재가입을 기본 반영하며, 2025년 개정 외국납부세액 선환급 폐지에 따라 미국 배당금
          15% 원천징수를 선차감해 계산합니다.
        </p>
      </div>

      {/* Right Result & Option C Gamification Panel */}
      <ToolResultPanel
        toolId="tax-saving-accounts"
        toolTitle="연금저축 ISA vs 미국 직투 비교"
        grade={result.grade}
        gradeCaption={gradeCaption}
        headlineLabel={`${selected.label} 세후 실수령액`}
        headlineValue={formatKrwKorean(selected.netAfterTaxKrw)}
        subCaption={advantageText}
        profileBand={result.profileBand}
        profileBandLabel={`총급여 ${SALARY_BRACKET_RULES[salaryBracket].label}`}
        strategyCode={result.strategyCode}
        strategyLabel={selected.label}
        efficiencyBucket={result.efficiencyBucket}
        canSubmitRanking={true}
        shareUrl={shareUrl}
        shareMetrics={shareMetrics}
        initialRanking={initialRanking}
      />
    </div>
  );
}
