import { useMemo, useState } from 'react';
import { trackToolOptionSelect } from '../../lib/analytics-events.js';
import {
  ACCOUNT_PRESET_SHARE_LABELS,
  buildTaxSavingAccountsShareUrl,
  formatSignedPct,
  type TaxSavingAccountsScorecardShare,
} from '../../lib/share/share-codec-core.js';
import {
  ACCOUNT_PRESETS,
  ACCOUNT_STRATEGY_LABELS,
  SALARY_BRACKET_RULES,
  simulateTaxSavingAccounts,
  type AccountPresetId,
  type AccountStrategyCode,
  type SalaryBracket,
  type TaxSavingAccountsInput,
  type WithdrawalMode,
} from '../../lib/tools/tax-saving-accounts.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import type { ToolRankingSnapshot } from '../../lib/tools/ranking-stats.js';
import type { TaxSavingAccountsPresetInput } from '../../lib/tools/tool-deeplink-presets.js';
import { recordToolCompletion } from '../../lib/tools/tool-progress.js';
import {
  buildTaxSavingAccountsConditionSummary,
  buildTaxSavingAccountsConditionUrl,
} from '../../lib/tools/url-state.js';
import { TaxSavingAdvancedAndBars } from './TaxSavingAdvancedAndBars.js';
import { StrategyGapChart } from './TaxSavingStrategyGapChart.js';
import { ToolResultPanel } from './ToolResultPanel.js';
import { ToolSharedBenchmarkBanner } from './ToolSharedBenchmarkBanner.js';
import { resolveShareOrigin, ToolPresetNotice, useToolShareLifecycle } from './ToolSharedUi.js';

const PRESET_SHORT_LABELS: Record<AccountPresetId, string> = {
  sp500: 'S&P500 적립',
  nasdaq100: '나스닥100',
  us_dividend: '미국 배당성장',
};

const PRESET_ETF_PAIRS: Record<AccountPresetId, { taxSaving: string; direct: string }> = {
  sp500: { taxSaving: 'KODEX·TIGER 미국S&P500', direct: 'VOO' },
  nasdaq100: { taxSaving: 'KODEX·TIGER 미국나스닥100', direct: 'QQQ' },
  us_dividend: { taxSaving: 'KODEX·ACE 미국배당다우존스', direct: 'SCHD' },
};

const SALARY_COMPACT_LABELS: Record<SalaryBracket, string> = {
  under_50m: '5,000만 이하',
  band_50m_55m: '5,000~5,500만',
  over_55m: '5,500만 초과',
};

const OVERFLOW_LIMITS: Partial<Record<AccountStrategyCode, readonly [number, string]>> = {
  pension_only: [1_800, '연금·IRP 1,800만'],
  isa_only: [2_000, 'ISA 2,000만'],
  combo_optimal: [2_900, '연금 900만 · ISA 2,000만'],
};

interface TaxSavingAccountsCalculatorProps {
  initialRankingsByBand?: Record<SalaryBracket, ToolRankingSnapshot>;
  shareUrl?: string;
  initialSharedBenchmark?: TaxSavingAccountsScorecardShare | null;
  initialPreset?: TaxSavingAccountsPresetInput | null;
  hasSharedCondition?: boolean;
}

export function TaxSavingAccountsCalculator({
  initialRankingsByBand,
  shareUrl = 'https://roundfolio.net/tools/tax-saving-accounts',
  initialSharedBenchmark = null,
  initialPreset = null,
  hasSharedCondition = false,
}: TaxSavingAccountsCalculatorProps = {}) {
  const activeQueryPreset = initialSharedBenchmark ? null : initialPreset;
  const initialPresetObj =
    ACCOUNT_PRESETS.find(
      (p) => p.id === (initialSharedBenchmark?.presetId ?? activeQueryPreset?.presetId ?? 'sp500'),
    ) ?? ACCOUNT_PRESETS[0]!;
  const [activePreset, setActivePreset] = useState<AccountPresetId | null>(initialPresetObj.id);
  const [salaryBracket, setSalaryBracket] = useState<SalaryBracket>(
    activeQueryPreset?.salaryBracket ?? 'under_50m',
  );
  const [monthlyMan, setMonthlyMan] = useState<number>(
    activeQueryPreset?.monthlyMan ?? Math.round(initialPresetObj.monthlyContributionKrw / 10_000),
  );
  const [horizonYears, setHorizonYears] = useState<number>(
    initialSharedBenchmark?.horizonYears ??
      activeQueryPreset?.horizonYears ??
      initialPresetObj.horizonYears,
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
  const [withdrawalMode, setWithdrawalMode] = useState<WithdrawalMode>(
    activeQueryPreset?.withdrawalMode ?? 'pension_55',
  );
  const [reinvestTaxCredit, setReinvestTaxCredit] = useState<boolean>(true);
  const [enableIsaToPensionTransfer, setEnableIsaToPensionTransfer] = useState<boolean>(true);
  const [selectedStrategy, setSelectedStrategy] = useState<AccountStrategyCode>(
    initialSharedBenchmark?.strategyCode ??
      activeQueryPreset?.selectedStrategy ??
      'combo_optimal',
  );
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const recordFirstInteract = useToolShareLifecycle({
    toolId: 'tax-saving-accounts',
    surface: 'tax_saving_accounts',
    sharedRefId: initialSharedBenchmark
      ? `${initialSharedBenchmark.grade}_${initialSharedBenchmark.strategyCode}`
      : null,
  });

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
  const activeEtfPair = activePreset ? PRESET_ETF_PAIRS[activePreset] : null;
  const annualMan = monthlyMan * 12;
  const overflowCap = OVERFLOW_LIMITS[vsChallenger.strategyCode];
  const overflowAllocation =
    overflowCap && annualMan > overflowCap[0]
      ? {
          taxSavingText: overflowCap[1],
          spillText: `직투 ${(annualMan - overflowCap[0]).toLocaleString('ko-KR')}만`,
        }
      : null;

  const vsDirectPct =
    directResult.netAfterTaxKrw > 0
      ? Math.round(
          ((selected.netAfterTaxKrw - directResult.netAfterTaxKrw) / directResult.netAfterTaxKrw) *
            100,
        )
      : 0;

  const shareOrigin = useMemo(() => resolveShareOrigin(shareUrl), [shareUrl]);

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

  const [presetNoticeOpen, setPresetNoticeOpen] = useState<boolean>(Boolean(activeQueryPreset));

  const handleResetLoadedPreset = () => {
    const def = ACCOUNT_PRESETS[0]!;
    setPresetNoticeOpen(false);
    setActivePreset(def.id);
    setSalaryBracket('under_50m');
    setMonthlyMan(Math.round(def.monthlyContributionKrw / 10_000));
    setHorizonYears(def.horizonYears);
    setAnnualPriceReturnPct(def.annualPriceReturnPct);
    setPriceReturnDraft(String(def.annualPriceReturnPct));
    setAnnualDividendYieldPct(def.annualDividendYieldPct);
    setDividendYieldDraft(String(def.annualDividendYieldPct));
    setWithdrawalMode('pension_55');
    setSelectedStrategy('combo_optimal');
  };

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
      {presetNoticeOpen && !initialSharedBenchmark && (
        <ToolPresetNotice
          onReset={handleResetLoadedPreset}
          label={hasSharedCondition ? '공유된 조건이 자동 입력됐습니다.' : undefined}
        />
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] lg:items-start lg:gap-8">
      {/* Interactive Simulator Workspace */}
      <div className="round-anchor-card min-w-0 space-y-5 p-4.5 sm:space-y-6 sm:p-6">
        {/* 1. Compact 1-Line Investment Presets */}
        <div
          role="group"
          aria-label="대표 투자 프리셋"
          className="grid grid-cols-3 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-1"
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
                className={`cursor-pointer truncate rounded-[4px] px-2 py-2 text-center text-xs transition-colors duration-150 ${
                  isSelected
                    ? 'bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                    : 'font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {PRESET_SHORT_LABELS[preset.id]}
              </button>
            );
          })}
        </div>

        {/* 2. Instant VS Hero Result Panel (Always visible above the fold) */}
        <div
          data-testid="vs-hero-summary"
          aria-live="polite"
          className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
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
          <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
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
                  className={`cursor-pointer truncate rounded-[4px] border px-1 py-2 text-center text-[11px] tracking-tight transition-colors duration-150 sm:px-2 sm:text-xs sm:tracking-normal ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {SALARY_COMPACT_LABELS[bracket]}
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
                className="mt-1.5 rounded-[4px] border border-[var(--accent-border)] bg-[var(--surface-accent-soft)] px-3 py-2 text-[11.5px] leading-[1.45] tabular-num"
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

        <TaxSavingAdvancedAndBars
          showAdvanced={showAdvanced}
          setShowAdvanced={setShowAdvanced}
          annualPriceReturnPct={annualPriceReturnPct}
          setAnnualPriceReturnPct={setAnnualPriceReturnPct}
          priceReturnDraft={priceReturnDraft}
          setPriceReturnDraft={setPriceReturnDraft}
          annualDividendYieldPct={annualDividendYieldPct}
          setAnnualDividendYieldPct={setAnnualDividendYieldPct}
          dividendYieldDraft={dividendYieldDraft}
          setDividendYieldDraft={setDividendYieldDraft}
          withdrawalMode={withdrawalMode}
          setWithdrawalMode={setWithdrawalMode}
          reinvestTaxCredit={reinvestTaxCredit}
          setReinvestTaxCredit={setReinvestTaxCredit}
          enableIsaToPensionTransfer={enableIsaToPensionTransfer}
          setEnableIsaToPensionTransfer={setEnableIsaToPensionTransfer}
          setActivePreset={setActivePreset}
          orderedStrategies={result.orderedStrategies}
          selectedStrategy={selectedStrategy}
          setSelectedStrategy={setSelectedStrategy}
          maxNet={maxNet}
          onFirstInteract={recordFirstInteract}
          onRecordNextCompletion={recordNextCompletion}
        />

        {/* Yearly Cumulative Advantage vs Direct Account Chart */}
        <StrategyGapChart
          strategies={result.strategies}
          horizonYears={horizonYears}
          selectedStrategy={selectedStrategy}
        />

        <p className="border-t border-[var(--border-hairline)] pt-3 text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
          2026년 세법 기준 추정치이며 실제 신고 세액 및 투자 결과와 다를 수 있습니다. ISA는 3년
          만기 해지·재가입을 기본 반영하며, 미국 배당금 15% 원천징수를 선차감한 뒤 ISA 만기 정산과
          2026년 7월 시행 연금 수령 시 외국납부세액 크레딧 상계를 반영합니다(중도 해지는 16.5%
          기타소득세 기준으로 보수 계산).
        </p>
      </div>

      <ToolResultPanel
        toolId="tax-saving-accounts"
        toolTitle="연금저축 ISA 비교 계산기"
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
        conditionShare={(() => {
          const conditionUrl = buildTaxSavingAccountsConditionUrl(shareOrigin, {
            preset: activePreset,
            bracket: salaryBracket,
            monthlyMan,
            years: horizonYears,
            strategy: selectedStrategy,
            withdraw: withdrawalMode,
          });
          return {
            conditionUrl,
            summaryTitle: `연금저축 ISA 비교 ${formattedSignedDiffKrw} | 라운드`,
            summaryText: buildTaxSavingAccountsConditionSummary({
              presetLabel: activePreset ? PRESET_SHORT_LABELS[activePreset] : '직접 입력',
              bracketLabel: SALARY_COMPACT_LABELS[salaryBracket],
              monthlyMan,
              years: horizonYears,
              strategyLabel: ACCOUNT_STRATEGY_LABELS[selectedStrategy],
              selectedNetKrw: selected.netAfterTaxKrw,
              directNetKrw: directResult.netAfterTaxKrw,
              diffKrw: selectedDiffKrw,
              conditionUrl,
            }),
            pngFilename: `round-tax-saving-accounts-${monthlyMan}m-${horizonYears}y.png`,
          };
        })()}
        initialRanking={fallbackRankingsByBand[salaryBracket]}
        initialRankingsByBand={fallbackRankingsByBand}
      />
      </div>
    </div>
  );
}
