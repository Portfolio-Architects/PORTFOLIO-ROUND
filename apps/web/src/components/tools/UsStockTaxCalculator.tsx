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
import { ToolResultPanel } from './ToolResultPanel.js';
import { ToolSharedBenchmarkBanner } from './ToolSharedBenchmarkBanner.js';
import {
  resolveShareOrigin,
  ToolHelpToggleButton,
  ToolPresetNotice,
  useToolOutboundClickTracking,
  useToolShareLifecycle,
} from './ToolSharedUi.js';
import { UsStockPrecisionFlow } from './UsStockPrecisionFlow.js';
import { UsStockReversePlanner } from './UsStockReversePlanner.js';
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

type InputMode = 'simple' | 'precision' | 'reverse';
type UsTaxQuickScenarioId = 'zero_tax_shares' | 'dependent_100m' | 'tlh_split' | 'spouse_gift_30m';

const INPUT_MODE_TABS: ReadonlyArray<{ value: InputMode; testId: string; label: string }> = [
  { value: 'simple', testId: 'mode-simple-btn', label: '간편 계산' },
  { value: 'precision', testId: 'mode-precision-btn', label: '세부 입력' },
  { value: 'reverse', testId: 'mode-reverse-btn', label: '매도 수량 계산' },
];

const US_TAX_QUICK_SCENARIOS: ReadonlyArray<{ id: UsTaxQuickScenarioId; label: string }> = [
  { id: 'zero_tax_shares', label: '세금 0원 매도 주수' },
  { id: 'dependent_100m', label: '부양가족 100만 원' },
  { id: 'tlh_split', label: '손익통산 · 분할 익절' },
  { id: 'spouse_gift_30m', label: '배우자 증여 3,000만' },
];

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
    if (scenarioId === 'tlh_split') {
      setGrossGainMan(1_000);
      setGrossGainDraft('1000');
      setHarvestableLossMan(500);
      setHarvestableLossDraft('500');
      setEnableTlh(true);
      setEnableTwoYearSplit(true);
      setEnableSpouseGift(false);
      const res = calculateSimpleUsStockTax({
        grossGainKrw: 10_000_000,
        harvestableLossKrw: 5_000_000,
        enableTlh: true,
        enableTwoYearSplit: true,
        enableSpouseGift: false,
      });
      markInteracted(res.grade);
      return;
    }

    setGrossGainMan(3_000);
    setGrossGainDraft('3000');
    setHarvestableLossMan(0);
    setHarvestableLossDraft('0');
    setEnableTlh(false);
    setEnableTwoYearSplit(false);
    setEnableSpouseGift(true);
    const giftRes = calculateSimpleUsStockTax({
      grossGainKrw: 30_000_000,
      harvestableLossKrw: 0,
      enableTlh: false,
      enableTwoYearSplit: false,
      enableSpouseGift: true,
    });
    markInteracted(giftRes.grade);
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
      <div className="round-anchor-card min-w-0 space-y-6 p-5 sm:p-6">
        {/* Mode Switcher & 1-Line Quick-Start Scenarios */}
        <div className="space-y-3 border-b border-[var(--border-hairline)] pb-4">
          <div className="inline-flex flex-wrap rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5">
            {INPUT_MODE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                data-testid={tab.testId}
                aria-pressed={mode === tab.value}
                onClick={() => {
                  if (mode !== tab.value) {
                    setActiveQuickScenario(null);
                    if (tab.value === 'reverse') {
                      setReverseInitialLimitMode('basic_250m');
                      setReversePresetSeed(null);
                      setReversePresetVersion((v) => v + 1);
                    }
                    setMode(tab.value);
                    recordFirstInteract('mode_switch');
                    trackToolOptionSelect({
                      toolId: 'us-stock-tax',
                      optionGroup: 'mode',
                      optionValue: tab.value,
                    });
                  }
                }}
                className={`cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                  mode === tab.value
                    ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="대표 절세 시나리오"
            data-testid="us-stock-tax-quick-scenarios"
            className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1.5 pt-0.5 text-xs"
          >
            {US_TAX_QUICK_SCENARIOS.map((sc) => {
              const isActive = activeQuickScenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  data-testid={`quick-scenario-${sc.id}`}
                  aria-pressed={isActive}
                  onClick={() => applyQuickScenario(sc.id)}
                  className={`cursor-pointer border-b pb-0.5 transition-colors duration-150 ${
                    isActive
                      ? 'border-[var(--accent-ink)] font-bold text-[var(--accent-ink)]'
                      : 'border-transparent font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {sc.label}
                </button>
              );
            })}
          </div>
        </div>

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
                        setReversePresetSeed(null);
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
                  <ToolHelpToggleButton
                    label="배우자·자녀 100만 원 기준 설명 보기"
                    open={openHelpKey === 'dependent'}
                    onToggle={() =>
                      setOpenHelpKey((prev) => (prev === 'dependent' ? null : 'dependent'))
                    }
                    className="mt-0.5"
                  />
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
    </div>
  );
}
