import { useEffect, useMemo, useRef, useState } from 'react';
import {
  trackShareEngage,
  trackShareLanding,
  trackToolFirstInteract,
  trackToolOptionSelect,
  type ToolInteractTrigger,
} from '../../lib/analytics-events.js';
import {
  buildUsStockTaxShareUrl,
  type UsStockTaxScorecardShare,
} from '../../lib/share/share-codec-core.js';
import {
  calculatePrecisionUsStockTax,
  calculateSimpleUsStockTax,
  computeUsStockYearEndCutoff,
  DEFAULT_GIFT_MARKET_VALUE_MULTIPLIER,
  DEFAULT_PRECISION_LOTS,
  DEFAULT_USD_KRW_RATE,
  evaluateDependentDeductionWarning,
  US_STOCK_PROFILE_BAND_LABELS,
  US_STOCK_STRATEGY_LABELS,
  type PrecisionTaxLotInput,
  type ReverseLimitMode,
} from '../../lib/tools/us-stock-tax.js';
import {
  commitNumericDraft,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../../lib/tools/numeric-input.js';
import type { ToolRankingSnapshot } from '../../lib/tools/ranking-stats.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import { recordToolCompletion } from '../../lib/tools/tool-progress.js';
import { ToolResultPanel } from './ToolResultPanel.js';
import { ToolSharedBenchmarkBanner } from './ToolSharedBenchmarkBanner.js';
import { UsStockPrecisionFlow } from './UsStockPrecisionFlow.js';
import { UsStockReversePlanner } from './UsStockReversePlanner.js';
import { UsStockTaxSimpleFlow } from './UsStockTaxSimpleFlow.js';

interface UsStockTaxCalculatorProps {
  initialUsdKrwRate: number | null;
  initialRanking: ToolRankingSnapshot;
  shareUrl: string;
  referenceYear?: number;
  initialSharedBenchmark?: UsStockTaxScorecardShare | null;
}

type InputMode = 'simple' | 'precision' | 'reverse';

export function UsStockTaxCalculator({
  initialUsdKrwRate,
  initialRanking,
  shareUrl,
  referenceYear = 2026,
  initialSharedBenchmark = null,
}: UsStockTaxCalculatorProps) {
  const defaultFx =
    typeof initialUsdKrwRate === 'number' && Number.isFinite(initialUsdKrwRate) && initialUsdKrwRate > 500
      ? Math.round(initialUsdKrwRate)
      : DEFAULT_USD_KRW_RATE;

  const [mode, setMode] = useState<InputMode>('simple');
  const [reverseInitialLimitMode, setReverseInitialLimitMode] =
    useState<ReverseLimitMode>('basic_250m');

  // Simple mode state (default: 1,000만 gain, 500만 loss, strategies OFF -> 165만 D grade)
  const [grossGainMan, setGrossGainMan] = useState<number>(1_000);
  const [grossGainDraft, setGrossGainDraft] = useState<string>('1000');
  const [harvestableLossMan, setHarvestableLossMan] = useState<number>(500);
  const [harvestableLossDraft, setHarvestableLossDraft] = useState<string>('500');
  const [enableTlh, setEnableTlh] = useState<boolean>(false);
  const [enableTwoYearSplit, setEnableTwoYearSplit] = useState<boolean>(false);
  const [enableSpouseGift, setEnableSpouseGift] = useState<boolean>(false);
  const [giftMarketDraft, setGiftMarketDraft] = useState<string | null>(null);
  const [openHelpKey, setOpenHelpKey] = useState<'tlh' | 'split' | 'gift' | 'dependent' | null>(null);
  const [showGiftValueEditor, setShowGiftValueEditor] = useState<boolean>(false);

  // Precision mode state
  const [usdKrwRate, setUsdKrwRate] = useState<number>(defaultFx);
  const [usdKrwDraft, setUsdKrwDraft] = useState<string>(String(defaultFx));
  const [lots, setLots] = useState<PrecisionTaxLotInput[]>(() => [...DEFAULT_PRECISION_LOTS]);
  const hasTrackedInteractRef = useRef<boolean>(false);
  const trackedLandingRef = useRef<boolean>(false);
  const [precisionSplit, setPrecisionSplit] = useState<boolean>(false);
  const [precisionSpouseGift, setPrecisionSpouseGift] = useState<boolean>(false);

  useEffect(() => {
    if (!initialSharedBenchmark || trackedLandingRef.current) return;
    trackedLandingRef.current = true;
    trackShareLanding({
      surface: 'us_stock_tax',
      shareKind: 'scorecard',
      sharedRefId: `${initialSharedBenchmark.grade}_${initialSharedBenchmark.strategyCode}`,
    });
  }, [initialSharedBenchmark]);

  const recordFirstInteract = (trigger: ToolInteractTrigger) => {
    if (hasTrackedInteractRef.current) return;
    hasTrackedInteractRef.current = true;
    trackToolFirstInteract('us-stock-tax', trigger, initialSharedBenchmark ? { fromShare: true } : undefined);
    if (initialSharedBenchmark) {
      trackShareEngage({
        surface: 'us_stock_tax',
        shareKind: 'scorecard',
        action: trigger,
      });
    }
  };

  const defaultGiftMarketMan = Math.round(grossGainMan * DEFAULT_GIFT_MARKET_VALUE_MULTIPLIER);
  const effectiveGiftMarketMan = (() => {
    if (giftMarketDraft === null) return defaultGiftMarketMan;
    const parsed = parseNumericDraft(giftMarketDraft);
    if (parsed === null) return grossGainMan;
    return Math.min(2_000_000, Math.max(grossGainMan, Math.round(parsed)));
  })();

  const updateGrossGain = (nextMan: number, syncDraft: boolean, trigger?: ToolInteractTrigger) => {
    if (trigger) recordFirstInteract(trigger);
    setGrossGainMan(nextMan);
    if (syncDraft) {
      setGrossGainDraft(String(nextMan));
    }
    if (giftMarketDraft !== null) {
      const parsedGift = parseNumericDraft(giftMarketDraft);
      if (parsedGift !== null && parsedGift < nextMan) {
        setGiftMarketDraft(String(nextMan));
      }
    }
  };

  const updateHarvestableLoss = (
    nextMan: number,
    syncDraft: boolean,
    trigger?: ToolInteractTrigger,
  ) => {
    if (trigger) recordFirstInteract(trigger);
    setHarvestableLossMan(nextMan);
    if (syncDraft) {
      setHarvestableLossDraft(String(nextMan));
    }
  };

  const simpleResult = useMemo(
    () =>
      calculateSimpleUsStockTax({
        grossGainKrw: grossGainMan * 10_000,
        harvestableLossKrw: harvestableLossMan * 10_000,
        enableTlh,
        enableTwoYearSplit,
        enableSpouseGift,
        giftMarketValueKrw: effectiveGiftMarketMan * 10_000,
      }),
    [
      grossGainMan,
      harvestableLossMan,
      enableTlh,
      enableTwoYearSplit,
      enableSpouseGift,
      effectiveGiftMarketMan,
    ],
  );

  // Marginal tax delta for each switch relative to current toggle state
  const switchDeltas = useMemo(() => {
    const baseInput = {
      grossGainKrw: grossGainMan * 10_000,
      harvestableLossKrw: harvestableLossMan * 10_000,
      enableTlh,
      enableTwoYearSplit,
      enableSpouseGift,
      giftMarketValueKrw: effectiveGiftMarketMan * 10_000,
    };
    const currTax = simpleResult.finalOptimizedTaxKrw;

    const tlhFlipped = calculateSimpleUsStockTax({
      ...baseInput,
      enableTlh: !enableTlh,
    }).finalOptimizedTaxKrw;
    const splitFlipped = calculateSimpleUsStockTax({
      ...baseInput,
      enableTwoYearSplit: !enableTwoYearSplit,
    }).finalOptimizedTaxKrw;
    const giftFlipped = calculateSimpleUsStockTax({
      ...baseInput,
      enableSpouseGift: !enableSpouseGift,
    }).finalOptimizedTaxKrw;

    return {
      tlh: Math.max(0, enableTlh ? tlhFlipped - currTax : currTax - tlhFlipped),
      split: Math.max(0, enableTwoYearSplit ? splitFlipped - currTax : currTax - splitFlipped),
      gift: Math.max(0, enableSpouseGift ? giftFlipped - currTax : currTax - giftFlipped),
    };
  }, [
    grossGainMan,
    harvestableLossMan,
    enableTlh,
    enableTwoYearSplit,
    enableSpouseGift,
    effectiveGiftMarketMan,
    simpleResult.finalOptimizedTaxKrw,
  ]);

  const precisionResult = useMemo(
    () =>
      calculatePrecisionUsStockTax({
        lots,
        usdKrwRate,
        enableTwoYearSplit: precisionSplit,
        enableSpouseGift: precisionSpouseGift,
      }),
    [lots, usdKrwRate, precisionSplit, precisionSpouseGift],
  );

  const active = mode === 'precision' ? precisionResult : simpleResult;
  const yearEndCutoff = useMemo(() => computeUsStockYearEndCutoff(referenceYear), [referenceYear]);
  const simpleDependentWarning = useMemo(
    () => evaluateDependentDeductionWarning(simpleResult.gainAfterTlhKrw),
    [simpleResult.gainAfterTlhKrw],
  );
  const precisionSpouseDependentWarning = useMemo(
    () => evaluateDependentDeductionWarning(precisionResult.spouseSummary.netGainKrw),
    [precisionResult.spouseSummary.netGainKrw],
  );

  const handleChangeFxDraft = (rawValue: string) => {
    const cleaned = sanitizeNumericDraft(rawValue, { allowDecimal: false });
    if (cleaned === null) return;
    setUsdKrwDraft(cleaned);
    const parsed = parseNumericDraft(cleaned);
    if (parsed !== null && parsed >= 500) {
      recordFirstInteract('lot_edit');
      setUsdKrwRate(Math.min(3000, Math.round(parsed)));
    }
  };

  const handleBlurFxDraft = () => {
    const committed = commitNumericDraft(usdKrwDraft, {
      min: 500,
      max: 3000,
      fallback: defaultFx,
      decimals: 0,
    });
    setUsdKrwRate(committed.value);
    setUsdKrwDraft(committed.text);
  };

  const markInteracted = (nextGrade: typeof active.grade) => {
    recordToolCompletion('us-stock-tax', nextGrade);
  };

  const gradeCaption =
    active.naiveTaxKrw === 0
      ? '연간 기본공제 250만 원 이하 구간이라 예상 양도세가 없습니다.'
      : active.taxSavedKrw === 0
        ? '절세 스위치를 켜서 올해 양도세를 얼마나 줄일 수 있는지 확인해 보세요.'
        : `기존 예상 세금의 ${active.defenseRatePct}%를 방어했습니다. (${active.lifestyleEquivalent})`;

  const shareMetrics = [
    { label: '전략 미적용 예상 세금', value: formatKrwKorean(active.naiveTaxKrw) },
    { label: '최종 예상 양도세', value: formatKrwKorean(active.finalOptimizedTaxKrw) },
    { label: '세금 방어율', value: `${active.defenseRatePct}%` },
  ];

  const privacySafeMetrics = [
    { label: '선택 절세 전략', value: US_STOCK_STRATEGY_LABELS[active.strategyCode] },
    { label: '세금 방어율', value: `${active.defenseRatePct}%` },
    { label: '절세 등급', value: `${active.grade}등급` },
  ];

  const shareOrigin = useMemo(() => {
    try {
      return new URL(shareUrl).origin;
    } catch {
      return 'https://roundfolio.net';
    }
  }, [shareUrl]);

  const isReverseMode = mode === 'reverse';

  return (
    <div data-testid="us-stock-tax-calculator" className="space-y-5">
      {initialSharedBenchmark && (
        <ToolSharedBenchmarkBanner
          kind="us_stock_tax"
          benchmark={initialSharedBenchmark}
          strategyLabel={US_STOCK_STRATEGY_LABELS[initialSharedBenchmark.strategyCode]}
          myGrade={active.grade}
          myDefenseRatePct={active.defenseRatePct}
        />
      )}
      <div
        className={
          isReverseMode
            ? 'mx-auto w-full max-w-[760px]'
            : 'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] lg:items-start lg:gap-8'
        }
      >
      {/* Left Interactive Workspace */}
      <div className="round-anchor-card min-w-0 space-y-6 p-5 sm:p-6">
        {/* Mode Switcher */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div className="inline-flex flex-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5">
            <button
              type="button"
              data-testid="mode-simple-btn"
              aria-pressed={mode === 'simple'}
              onClick={() => {
                if (mode !== 'simple') {
                  setMode('simple');
                  recordFirstInteract('mode_switch');
                  trackToolOptionSelect({
                    toolId: 'us-stock-tax',
                    optionGroup: 'mode',
                    optionValue: 'simple',
                  });
                }
              }}
              className={`cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                mode === 'simple'
                  ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              간편 계산
            </button>
            <button
              type="button"
              data-testid="mode-precision-btn"
              aria-pressed={mode === 'precision'}
              onClick={() => {
                if (mode !== 'precision') {
                  setMode('precision');
                  recordFirstInteract('mode_switch');
                  trackToolOptionSelect({
                    toolId: 'us-stock-tax',
                    optionGroup: 'mode',
                    optionValue: 'precision',
                  });
                }
              }}
              className={`cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                mode === 'precision'
                  ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              세부 입력
            </button>
            <button
              type="button"
              data-testid="mode-reverse-btn"
              aria-pressed={mode === 'reverse'}
              onClick={() => {
                if (mode !== 'reverse') {
                  setReverseInitialLimitMode('basic_250m');
                  setMode('reverse');
                  recordFirstInteract('mode_switch');
                  trackToolOptionSelect({
                    toolId: 'us-stock-tax',
                    optionGroup: 'mode',
                    optionValue: 'reverse',
                  });
                }
              }}
              className={`cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                mode === 'reverse'
                  ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              매도 수량 계산
            </button>
          </div>
        </div>

        {mode === 'reverse' ? (
          <UsStockReversePlanner
            usdKrwRate={usdKrwRate}
            usdKrwDraft={usdKrwDraft}
            defaultFx={defaultFx}
            shareUrl={shareUrl}
            yearEndCutoff={yearEndCutoff}
            initialLimitMode={reverseInitialLimitMode}
            onChangeFxDraft={handleChangeFxDraft}
            onBlurFxDraft={handleBlurFxDraft}
            onFirstInteract={recordFirstInteract}
          />
        ) : mode === 'simple' ? (
          <UsStockTaxSimpleFlow
            grossGainMan={grossGainMan}
            grossGainDraft={grossGainDraft}
            onSlideGrossGain={(nextMan) => updateGrossGain(nextMan, true, 'slider')}
            onSelectQuickGain={(nextMan) => updateGrossGain(nextMan, true, 'preset')}
            onChangeGrossGainDraft={(rawValue) => {
              const cleaned = sanitizeNumericDraft(rawValue, { allowDecimal: false });
              if (cleaned === null) return;
              setGrossGainDraft(cleaned);
              const parsed = parseNumericDraft(cleaned);
              const nextMan = parsed === null ? 0 : Math.min(200_000, Math.round(parsed));
              updateGrossGain(nextMan, false, 'input');
            }}
            onBlurGrossGainDraft={() => {
              const committed = commitNumericDraft(grossGainDraft, {
                min: 0,
                max: 200_000,
                fallback: 0,
                decimals: 0,
              });
              updateGrossGain(committed.value, true);
            }}
            harvestableLossMan={harvestableLossMan}
            harvestableLossDraft={harvestableLossDraft}
            onSlideLoss={(nextMan) => updateHarvestableLoss(nextMan, true, 'slider')}
            onChangeLossDraft={(rawValue) => {
              const cleaned = sanitizeNumericDraft(rawValue, { allowDecimal: false });
              if (cleaned === null) return;
              setHarvestableLossDraft(cleaned);
              const parsed = parseNumericDraft(cleaned);
              const nextMan = parsed === null ? 0 : Math.min(200_000, Math.round(parsed));
              updateHarvestableLoss(nextMan, false, 'input');
            }}
            onBlurLossDraft={() => {
              const committed = commitNumericDraft(harvestableLossDraft, {
                min: 0,
                max: 200_000,
                fallback: 0,
                decimals: 0,
              });
              updateHarvestableLoss(committed.value, true);
            }}
            enableTlh={enableTlh}
            enableTwoYearSplit={enableTwoYearSplit}
            enableSpouseGift={enableSpouseGift}
            onToggleTlh={(checked) => {
              setEnableTlh(checked);
              recordFirstInteract('strategy_toggle');
              trackToolOptionSelect({
                toolId: 'us-stock-tax',
                optionGroup: 'strategy_switch',
                optionValue: 'tlh',
                enabled: checked,
                mode: 'simple',
              });
              const nextRes = calculateSimpleUsStockTax({
                grossGainKrw: grossGainMan * 10_000,
                harvestableLossKrw: harvestableLossMan * 10_000,
                enableTlh: checked,
                enableTwoYearSplit,
                enableSpouseGift,
                giftMarketValueKrw: effectiveGiftMarketMan * 10_000,
              });
              markInteracted(nextRes.grade);
            }}
            onToggleTwoYearSplit={(checked) => {
              setEnableTwoYearSplit(checked);
              recordFirstInteract('strategy_toggle');
              trackToolOptionSelect({
                toolId: 'us-stock-tax',
                optionGroup: 'strategy_switch',
                optionValue: 'two_year_split',
                enabled: checked,
                mode: 'simple',
              });
              const nextRes = calculateSimpleUsStockTax({
                grossGainKrw: grossGainMan * 10_000,
                harvestableLossKrw: harvestableLossMan * 10_000,
                enableTlh,
                enableTwoYearSplit: checked,
                enableSpouseGift,
                giftMarketValueKrw: effectiveGiftMarketMan * 10_000,
              });
              markInteracted(nextRes.grade);
            }}
            onToggleSpouseGift={(checked) => {
              setEnableSpouseGift(checked);
              if (!checked) setShowGiftValueEditor(false);
              recordFirstInteract('strategy_toggle');
              trackToolOptionSelect({
                toolId: 'us-stock-tax',
                optionGroup: 'strategy_switch',
                optionValue: 'spouse_gift',
                enabled: checked,
                mode: 'simple',
              });
              const nextRes = calculateSimpleUsStockTax({
                grossGainKrw: grossGainMan * 10_000,
                harvestableLossKrw: harvestableLossMan * 10_000,
                enableTlh,
                enableTwoYearSplit,
                enableSpouseGift: checked,
                giftMarketValueKrw: effectiveGiftMarketMan * 10_000,
              });
              markInteracted(nextRes.grade);
            }}
            onResetStrategies={() => {
              setEnableTlh(false);
              setEnableTwoYearSplit(false);
              setEnableSpouseGift(false);
              setShowGiftValueEditor(false);
              recordFirstInteract('strategy_toggle');
              trackToolOptionSelect({
                toolId: 'us-stock-tax',
                optionGroup: 'strategy_switch',
                optionValue: 'reset_all',
                enabled: false,
                mode: 'simple',
              });
            }}
            openHelpKey={openHelpKey === 'dependent' ? null : openHelpKey}
            onToggleHelp={(key) => setOpenHelpKey((prev) => (prev === key ? null : key))}
            effectiveGiftMarketMan={effectiveGiftMarketMan}
            defaultGiftMarketMan={defaultGiftMarketMan}
            giftMarketDraft={giftMarketDraft}
            showGiftValueEditor={showGiftValueEditor}
            onToggleGiftValueEditor={() => setShowGiftValueEditor((prev) => !prev)}
            onChangeGiftMarketDraft={(rawValue) => {
              const cleaned = sanitizeNumericDraft(rawValue, { allowDecimal: false });
              if (cleaned === null) return;
              setGiftMarketDraft(cleaned);
            }}
            onBlurGiftMarketDraft={() => {
              if (giftMarketDraft === null) return;
              if (!giftMarketDraft.trim()) {
                setGiftMarketDraft(null);
                return;
              }
              const committed = commitNumericDraft(giftMarketDraft, {
                min: grossGainMan,
                max: 2_000_000,
                fallback: grossGainMan,
                decimals: 0,
              });
              setGiftMarketDraft(committed.text);
            }}
            simpleResult={simpleResult}
            switchDeltas={switchDeltas}
          />
        ) : (
          <UsStockPrecisionFlow
            usdKrwRate={usdKrwRate}
            usdKrwDraft={usdKrwDraft}
            onChangeFxDraft={handleChangeFxDraft}
            onBlurFxDraft={handleBlurFxDraft}
            lots={lots}
            setLots={setLots}
            precisionSplit={precisionSplit}
            setPrecisionSplit={setPrecisionSplit}
            precisionSpouseGift={precisionSpouseGift}
            setPrecisionSpouseGift={setPrecisionSpouseGift}
            precisionResult={precisionResult}
            spouseDependentWarningLevel={precisionSpouseDependentWarning.level}
            onFirstInteract={recordFirstInteract}
            onMarkInteracted={markInteracted}
          />
        )}

        {!isReverseMode && (
          <>
            {/* Dependent personal deduction trap warning (100만 < netGain <= 250만, CGT = 0원) */}
            {mode === 'simple' && simpleDependentWarning.level === 'tax_free_trap' && (
              <div
                data-testid="dependent-deduction-warning"
                className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-xs leading-[1.6] text-[var(--ink-secondary)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="break-keep">
                    <strong className="text-[var(--semantic-pressure)]">배우자·자녀 계좌 주의</strong> ·
                    양도세는 <span className="tabular-num">0</span>원이지만 수익이{' '}
                    <strong className="text-[var(--ink-primary)] tabular-num">100만 원</strong>을 넘으면
                    연말정산 부양가족 공제에서 빠집니다.{' '}
                    <button
                      type="button"
                      data-testid="jump-reverse-dependent-btn"
                      onClick={() => {
                        setReverseInitialLimitMode('dependent_100m');
                        setMode('reverse');
                        recordFirstInteract('mode_switch');
                        trackToolOptionSelect({
                          toolId: 'us-stock-tax',
                          optionGroup: 'mode',
                          optionValue: 'reverse',
                        });
                      }}
                      className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-3 hover:decoration-current"
                    >
                      100만 원 맞춤 주수 계산하기
                    </button>
                  </p>
                  <button
                    type="button"
                    aria-label="배우자·자녀 100만 원 기준 설명 보기"
                    aria-expanded={openHelpKey === 'dependent'}
                    onClick={() =>
                      setOpenHelpKey((prev) => (prev === 'dependent' ? null : 'dependent'))
                    }
                    className={`mt-0.5 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border text-[11px] font-bold transition-colors duration-150 ${
                      openHelpKey === 'dependent'
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'border-[var(--border-strong)] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    ?
                  </button>
                </div>
                {openHelpKey === 'dependent' && (
                  <p className="break-keep text-[11.5px] leading-[1.6] text-[var(--ink-muted)] tabular-num">
                    기본공제 250만 원을 빼기 전 수익이 100만 원을 넘으면 연말정산 기본공제(150만 원)와
                    자녀세액공제·해당 가족 카드·보험료 공제가 함께 빠집니다. 100만~250만 구간에서 추가로
                    아끼는 양도세는 최대 {formatKrwKorean(simpleDependentWarning.marginalTaxSavedOver100mKrw)}
                    이므로 부양가족 계좌라면 100만 원 이하로 파는 편이 안전합니다.
                  </p>
                )}
              </div>
            )}

            {/* Honest separation between immediate year-end vs 1-year hold spouse gift savings */}
            {active.requiresOneYearHold && (
              <div
                data-testid="spouse-gift-breakdown"
                className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs text-[var(--ink-secondary)] tabular-num"
              >
                <span>
                  당해 연말 즉시 절세:{' '}
                  <strong className="text-[var(--ink-primary)]">
                    {formatKrwKorean(active.immediateTaxSavedKrw)}
                  </strong>
                </span>
                <span>
                  배우자 증여(1년 보유 필요) 추가 절세:{' '}
                  <strong className="text-[var(--accent-ink)]">
                    {formatKrwKorean(active.spouseGiftAdditionalSavedKrw)}
                  </strong>
                </span>
              </div>
            )}
          </>
        )}

        {/* Year-end settlement cutoff note + tax disclaimer */}
        <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
          <p data-testid="year-end-cutoff-note" className="break-keep text-[var(--ink-secondary)] tabular-num">
            <strong className="text-[var(--ink-primary)]">
              {yearEndCutoff.taxYear}년 세금 반영 마지막 매도일:
            </strong>{' '}
            한국시간{' '}
            <strong className="text-[var(--ink-primary)]">{yearEndCutoff.safeKstDeadlineLabel}</strong>
            까지 (12월 31일 한국 휴장 반영 · 증권사 공지 확인)
          </p>
          <p>
            2026년 세법 기준 추정치이며 실제 신고 세액 및 투자 결과와 다를 수 있습니다.
          </p>
        </div>
      </div>

      {/* Right Result & Option C Gamification Panel (Simple & Precision modes) */}
      {!isReverseMode && (
        <ToolResultPanel
          toolId="us-stock-tax"
          toolTitle="해외주식 양도소득세 계산기"
          grade={active.grade}
          gradeCaption={gradeCaption}
          headlineLabel={
            active.requiresOneYearHold ? '최종 예상 양도세 (1년 보유 포함)' : '내야 할 예상 양도세'
          }
          headlineValue={formatKrwKorean(active.finalOptimizedTaxKrw)}
          subCaption={
            active.naiveTaxKrw === 0
              ? undefined
              : active.taxSavedKrw > 0
                ? `기존 ${formatKrwKorean(active.naiveTaxKrw)}에서 ${formatKrwKorean(active.taxSavedKrw)} 절감`
                : '줄인 세금 0원 · 방어율 0%'
          }
          profileBand={active.profileBand}
          profileBandLabel={US_STOCK_PROFILE_BAND_LABELS[active.profileBand]}
          strategyCode={active.strategyCode}
          strategyLabel={US_STOCK_STRATEGY_LABELS[active.strategyCode]}
          efficiencyBucket={active.efficiencyBucket}
          canSubmitRanking={active.naiveTaxKrw > 0}
          submitDisabledReason="예상 세금이 발생하는 구간(차익 250만 원 초과)에서 익명 랭킹에 기록할 수 있습니다."
          shareUrl={shareUrl}
          buildShareUrl={(tp) =>
            buildUsStockTaxShareUrl(shareOrigin, {
              grade: active.grade,
              defenseRatePct: active.defenseRatePct,
              strategyCode: active.strategyCode,
              topPercentile: tp,
            })
          }
          shareHeadlineLabel="세금 방어율"
          shareHeadlineValue={`${active.defenseRatePct}%`}
          shareMetrics={shareMetrics}
          privacySafeMetrics={privacySafeMetrics}
          optionalAmountToggleLabel="예상 절세액 함께 표시"
          optionalAmountHeadline={{
            label: '줄인 예상 양도세',
            value: formatKrwKorean(active.taxSavedKrw),
          }}
          initialRanking={initialRanking}
        />
      )}
      </div>
    </div>
  );
}
