import { useMemo, useState } from 'react';
import {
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
import type { UsStockTaxPresetInput } from '../../lib/tools/tool-deeplink-presets.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import { recordToolCompletion } from '../../lib/tools/tool-progress.js';
import { buildUsStockTaxConditionShareConfig } from '../../lib/tools/url-state.js';
import { ToolMobileStickyBar } from './ToolMobileStickyBar.js';
import { ToolResultPanel } from './ToolResultPanel.js';
import { ToolSharedBenchmarkBanner } from './ToolSharedBenchmarkBanner.js';
import {
  resolveShareOrigin,
  ToolPresetNotice,
  useToolOutboundClickTracking,
  useToolShareLifecycle,
} from './ToolSharedUi.js';
import { UsStockPrecisionFlow } from './UsStockPrecisionFlow.js';
import { UsStockReversePlanner } from './UsStockReversePlanner.js';
import {
  buildUsStockTaxPanelPresentation,
  US_TAX_SIMPLE_SCENARIO_CONFIGS,
  UsStockTaxModeBar,
  UsStockTaxNoticesAndFooter,
  type UsTaxInputMode,
  type UsTaxQuickScenarioId,
} from './UsStockTaxExtras.js';
import { UsStockTaxSimpleFlow } from './UsStockTaxSimpleFlow.js';

interface UsStockTaxCalculatorProps {
  initialUsdKrwRate: number | null;
  initialRanking: ToolRankingSnapshot;
  shareUrl: string;
  referenceYear?: number;
  initialSharedBenchmark?: UsStockTaxScorecardShare | null;
  initialPreset?: UsStockTaxPresetInput | null;
  isReverseShareLanding?: boolean;
  hasSharedCondition?: boolean;
}

type InputMode = UsTaxInputMode;

export function UsStockTaxCalculator({
  initialUsdKrwRate,
  initialRanking,
  shareUrl,
  referenceYear = 2026,
  initialSharedBenchmark = null,
  initialPreset = null,
  isReverseShareLanding = false,
  hasSharedCondition = false,
}: UsStockTaxCalculatorProps) {
  const defaultFx =
    typeof initialUsdKrwRate === 'number' && Number.isFinite(initialUsdKrwRate) && initialUsdKrwRate > 500
      ? Math.round(initialUsdKrwRate)
      : DEFAULT_USD_KRW_RATE;

  const activePreset = initialSharedBenchmark ? null : initialPreset;
  const initialGrossGain = activePreset?.grossGainMan ?? 1_000;
  const initialHarvestableLoss = activePreset?.harvestableLossMan ?? 500;

  const [mode, setMode] = useState<InputMode>(
    isReverseShareLanding ? 'reverse' : (activePreset?.mode ?? 'simple'),
  );
  const [reverseInitialLimitMode, setReverseInitialLimitMode] = useState<ReverseLimitMode>(
    activePreset?.limitMode ?? 'basic_250m',
  );
  const [reversePresetSeed, setReversePresetSeed] = useState<
    Pick<UsStockTaxPresetInput, 'reverseIntent' | 'realizedMan' | 'buyPriceUsd' | 'currentPriceUsd'> | null
  >(() =>
    activePreset &&
    (activePreset.reverseIntent !== undefined ||
      activePreset.realizedMan !== undefined ||
      activePreset.buyPriceUsd !== undefined ||
      activePreset.currentPriceUsd !== undefined)
      ? {
          reverseIntent: activePreset.reverseIntent,
          realizedMan: activePreset.realizedMan,
          buyPriceUsd: activePreset.buyPriceUsd,
          currentPriceUsd: activePreset.currentPriceUsd,
        }
      : null,
  );

  // Simple mode state (default: 1,000만 gain, 500만 loss, strategies OFF -> 165만 D grade)
  const [grossGainMan, setGrossGainMan] = useState<number>(initialGrossGain);
  const [grossGainDraft, setGrossGainDraft] = useState<string>(String(initialGrossGain));
  const [harvestableLossMan, setHarvestableLossMan] = useState<number>(initialHarvestableLoss);
  const [harvestableLossDraft, setHarvestableLossDraft] = useState<string>(
    String(initialHarvestableLoss),
  );
  const [enableTlh, setEnableTlh] = useState<boolean>(activePreset?.enableTlh ?? false);
  const [enableTwoYearSplit, setEnableTwoYearSplit] = useState<boolean>(
    activePreset?.enableTwoYearSplit ?? false,
  );
  const [enableSpouseGift, setEnableSpouseGift] = useState<boolean>(
    activePreset?.enableSpouseGift ?? false,
  );
  const [giftMarketDraft, setGiftMarketDraft] = useState<string | null>(null);
  const [openHelpKey, setOpenHelpKey] = useState<'tlh' | 'split' | 'gift' | 'dependent' | null>(null);
  const [showGiftValueEditor, setShowGiftValueEditor] = useState<boolean>(false);

  // Precision mode state
  const [usdKrwRate, setUsdKrwRate] = useState<number>(defaultFx);
  const [usdKrwDraft, setUsdKrwDraft] = useState<string>(String(defaultFx));
  const [lots, setLots] = useState<PrecisionTaxLotInput[]>(() => [...DEFAULT_PRECISION_LOTS]);
  const [precisionSplit, setPrecisionSplit] = useState<boolean>(false);
  const [precisionSpouseGift, setPrecisionSpouseGift] = useState<boolean>(false);

  const recordFirstInteract = useToolShareLifecycle({
    toolId: 'us-stock-tax',
    surface: 'us_stock_tax',
    sharedRefId: initialSharedBenchmark
      ? `${initialSharedBenchmark.grade}_${initialSharedBenchmark.strategyCode}`
      : isReverseShareLanding
        ? 'reverse_share'
        : null,
  });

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

  const { gradeCaption, shareMetrics, privacySafeMetrics } = buildUsStockTaxPanelPresentation(active);

  const shareOrigin = useMemo(() => resolveShareOrigin(shareUrl), [shareUrl]);

  const handleToggleSimpleStrategy = (
    optionValue: 'tlh' | 'two_year_split' | 'spouse_gift',
    checked: boolean,
  ) => {
    if (optionValue === 'tlh') setEnableTlh(checked);
    else if (optionValue === 'two_year_split') setEnableTwoYearSplit(checked);
    else {
      setEnableSpouseGift(checked);
      if (!checked) setShowGiftValueEditor(false);
    }
    recordFirstInteract('strategy_toggle');
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'strategy_switch',
      optionValue,
      enabled: checked,
      mode: 'simple',
    });
    const nextRes = calculateSimpleUsStockTax({
      grossGainKrw: grossGainMan * 10_000,
      harvestableLossKrw: harvestableLossMan * 10_000,
      enableTlh: optionValue === 'tlh' ? checked : enableTlh,
      enableTwoYearSplit: optionValue === 'two_year_split' ? checked : enableTwoYearSplit,
      enableSpouseGift: optionValue === 'spouse_gift' ? checked : enableSpouseGift,
      giftMarketValueKrw: effectiveGiftMarketMan * 10_000,
    });
    markInteracted(nextRes.grade);
  };

  const handleManDraftChange = (
    rawValue: string,
    setDraft: (v: string) => void,
    updateFn: (nextMan: number, syncDraft: boolean, trigger?: ToolInteractTrigger) => void,
  ) => {
    const cleaned = sanitizeNumericDraft(rawValue, { allowDecimal: false });
    if (cleaned === null) return;
    setDraft(cleaned);
    const parsed = parseNumericDraft(cleaned);
    updateFn(parsed === null ? 0 : Math.min(200_000, Math.round(parsed)), false, 'input');
  };

  const handleManDraftBlur = (
    draft: string,
    updateFn: (nextMan: number, syncDraft: boolean) => void,
  ) => {
    const committed = commitNumericDraft(draft, { min: 0, max: 200_000, fallback: 0, decimals: 0 });
    updateFn(committed.value, true);
  };

  const [presetNoticeOpen, setPresetNoticeOpen] = useState<boolean>(
    Boolean(activePreset && !isReverseShareLanding),
  );
  const [activeQuickScenario, setActiveQuickScenario] = useState<UsTaxQuickScenarioId | null>(null);
  const [reversePresetVersion, setReversePresetVersion] = useState<number>(0);

  const handleResetLoadedPreset = () => {
    setPresetNoticeOpen(false);
    setActiveQuickScenario(null);
    setMode('simple');
    setReverseInitialLimitMode('basic_250m');
    setReversePresetSeed(null);
    setGrossGainMan(1_000);
    setGrossGainDraft('1000');
    setHarvestableLossMan(500);
    setHarvestableLossDraft('500');
    setEnableTlh(false);
    setEnableTwoYearSplit(false);
    setEnableSpouseGift(false);
    setGiftMarketDraft(null);
  };

  const applyQuickScenario = (scenarioId: UsTaxQuickScenarioId) => {
    setPresetNoticeOpen(false);
    setActiveQuickScenario(scenarioId);
    recordFirstInteract('preset');
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'quick_scenario',
      optionValue: scenarioId,
    });

    if (scenarioId === 'zero_tax_shares' || scenarioId === 'dependent_100m') {
      const nextLimit: ReverseLimitMode =
        scenarioId === 'dependent_100m' ? 'dependent_100m' : 'basic_250m';
      setReverseInitialLimitMode(nextLimit);
      setReversePresetSeed({ reverseIntent: 'profit_cap', realizedMan: 0 });
      setReversePresetVersion((v) => v + 1);
      setMode('reverse');
      return;
    }

    setMode('simple');
    setShowGiftValueEditor(false);
    setGiftMarketDraft(null);
    const cfg = US_TAX_SIMPLE_SCENARIO_CONFIGS[scenarioId];
    setGrossGainMan(cfg.gainMan);
    setGrossGainDraft(String(cfg.gainMan));
    setHarvestableLossMan(cfg.lossMan);
    setHarvestableLossDraft(String(cfg.lossMan));
    setEnableTlh(cfg.tlh);
    setEnableTwoYearSplit(cfg.split);
    setEnableSpouseGift(cfg.gift);
    const res = calculateSimpleUsStockTax({
      grossGainKrw: cfg.gainMan * 10_000,
      harvestableLossKrw: cfg.lossMan * 10_000,
      enableTlh: cfg.tlh,
      enableTwoYearSplit: cfg.split,
      enableSpouseGift: cfg.gift,
    });
    markInteracted(res.grade);
  };

  const isReverseMode = mode === 'reverse';
  useToolOutboundClickTracking('us-stock-tax', isReverseMode);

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
      {presetNoticeOpen && !initialSharedBenchmark && !isReverseShareLanding && (
        <ToolPresetNotice
          onReset={handleResetLoadedPreset}
          label={hasSharedCondition ? '공유된 조건이 자동 입력됐습니다.' : undefined}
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
      <div className="round-tool-workspace min-w-0 space-y-6 p-5 sm:p-6">
        <UsStockTaxModeBar
          mode={mode}
          activeQuickScenario={activeQuickScenario}
          onSelectMode={(nextMode) => {
            if (mode !== nextMode) {
              setActiveQuickScenario(null);
              if (nextMode === 'reverse') {
                setReverseInitialLimitMode('basic_250m');
                setReversePresetSeed(null);
                setReversePresetVersion((v) => v + 1);
              }
              setMode(nextMode);
              recordFirstInteract('mode_switch');
              trackToolOptionSelect({
                toolId: 'us-stock-tax',
                optionGroup: 'mode',
                optionValue: nextMode,
              });
            }
          }}
          onSelectQuickScenario={applyQuickScenario}
        />

        {mode === 'reverse' ? (
          <UsStockReversePlanner
            key={`${reverseInitialLimitMode}-${reversePresetVersion}`}
            usdKrwRate={usdKrwRate}
            usdKrwDraft={usdKrwDraft}
            defaultFx={defaultFx}
            shareUrl={shareUrl}
            yearEndCutoff={yearEndCutoff}
            initialLimitMode={reverseInitialLimitMode}
            initialIntent={reversePresetSeed?.reverseIntent}
            initialRealizedMan={reversePresetSeed?.realizedMan}
            initialBuyPriceUsd={reversePresetSeed?.buyPriceUsd}
            initialCurrentPriceUsd={reversePresetSeed?.currentPriceUsd}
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
            onChangeGrossGainDraft={(raw) =>
              handleManDraftChange(raw, setGrossGainDraft, updateGrossGain)
            }
            onBlurGrossGainDraft={() => handleManDraftBlur(grossGainDraft, updateGrossGain)}
            harvestableLossMan={harvestableLossMan}
            harvestableLossDraft={harvestableLossDraft}
            onSlideLoss={(nextMan) => updateHarvestableLoss(nextMan, true, 'slider')}
            onChangeLossDraft={(raw) =>
              handleManDraftChange(raw, setHarvestableLossDraft, updateHarvestableLoss)
            }
            onBlurLossDraft={() => handleManDraftBlur(harvestableLossDraft, updateHarvestableLoss)}
            enableTlh={enableTlh}
            enableTwoYearSplit={enableTwoYearSplit}
            enableSpouseGift={enableSpouseGift}
            onToggleTlh={(checked) => handleToggleSimpleStrategy('tlh', checked)}
            onToggleTwoYearSplit={(checked) => handleToggleSimpleStrategy('two_year_split', checked)}
            onToggleSpouseGift={(checked) => handleToggleSimpleStrategy('spouse_gift', checked)}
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

        <UsStockTaxNoticesAndFooter
          isReverseMode={isReverseMode}
          showDependentTrap={mode === 'simple' && simpleDependentWarning.level === 'tax_free_trap'}
          marginalTaxSavedOver100mKrw={simpleDependentWarning.marginalTaxSavedOver100mKrw}
          dependentHelpOpen={openHelpKey === 'dependent'}
          onToggleDependentHelp={() =>
            setOpenHelpKey((prev) => (prev === 'dependent' ? null : 'dependent'))
          }
          onJumpReverseDependent={() => {
            setReverseInitialLimitMode('dependent_100m');
            setReversePresetSeed(null);
            setMode('reverse');
            recordFirstInteract('mode_switch');
            trackToolOptionSelect({
              toolId: 'us-stock-tax',
              optionGroup: 'mode',
              optionValue: 'reverse',
            });
          }}
          requiresOneYearHold={active.requiresOneYearHold}
          immediateTaxSavedKrw={active.immediateTaxSavedKrw}
          spouseGiftAdditionalSavedKrw={active.spouseGiftAdditionalSavedKrw}
          yearEndCutoff={yearEndCutoff}
        />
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
          conditionShare={buildUsStockTaxConditionShareConfig({
            origin: shareOrigin, gainMan: grossGainMan, lossMan: harvestableLossMan,
            tlh: enableTlh, split: enableTwoYearSplit, gift: enableSpouseGift,
            naiveTaxKrw: active.naiveTaxKrw, finalTaxKrw: active.finalOptimizedTaxKrw,
            taxSavedKrw: active.taxSavedKrw, defenseRatePct: active.defenseRatePct,
            strategyLabel: US_STOCK_STRATEGY_LABELS[active.strategyCode],
          })}
          initialRanking={initialRanking}
        />
      )}
      </div>
      {!isReverseMode && (
        <ToolMobileStickyBar
          label="예상 양도세"
          value={formatKrwKorean(active.finalOptimizedTaxKrw)}
          grade={active.grade}
          tone={active.finalOptimizedTaxKrw === 0 ? 'benefit' : 'default'}
          secondaryText={
            active.taxSavedKrw > 0 ? `${formatKrwKorean(active.taxSavedKrw)} 절감` : undefined
          }
        />
      )}
    </div>
  );
}
