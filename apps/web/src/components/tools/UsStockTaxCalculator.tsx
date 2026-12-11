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
} from '../../lib/share/share-codec.js';
import {
  calculatePrecisionUsStockTax,
  calculateSimpleUsStockTax,
  computeUsStockYearEndCutoff,
  DEFAULT_GIFT_MARKET_VALUE_MULTIPLIER,
  DEFAULT_PRECISION_LOTS,
  DEFAULT_USD_KRW_RATE,
  evaluateDependentDeductionWarning,
  PRECISION_ACCOUNT_LABELS,
  SPOUSE_GIFT_10Y_LIMIT_KRW,
  US_STOCK_PROFILE_BAND_LABELS,
  US_STOCK_STRATEGY_LABELS,
  type PrecisionAccountType,
  type PrecisionTaxLotInput,
  type ReverseLimitMode,
} from '../../lib/tools/us-stock-tax.js';
import {
  commitNumericDraft,
  formatPlainDecimal,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../../lib/tools/numeric-input.js';
import type { ToolRankingSnapshot } from '../../lib/tools/ranking-stats.js';
import { formatKrwKorean } from '../../lib/tools/format-krw.js';
import { recordToolCompletion } from '../../lib/tools/tool-progress.js';
import { ToolResultPanel } from './ToolResultPanel.js';
import { ToolSharedBenchmarkBanner } from './ToolSharedBenchmarkBanner.js';
import { UsStockReversePlanner } from './UsStockReversePlanner.js';

interface UsStockTaxCalculatorProps {
  initialUsdKrwRate: number | null;
  initialRanking: ToolRankingSnapshot;
  shareUrl: string;
  referenceYear?: number;
  initialSharedBenchmark?: UsStockTaxScorecardShare | null;
}

type InputMode = 'simple' | 'precision' | 'reverse';
type PrecisionLotNumericField = 'buyPrice' | 'currentPrice' | 'sellShares';

const LOT_FIELD_MAX: Record<PrecisionLotNumericField, number> = {
  buyPrice: 100_000_000,
  currentPrice: 100_000_000,
  sellShares: 10_000_000,
};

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
  const [lotDrafts, setLotDrafts] = useState<Record<string, string>>({});
  const nextLotSeqRef = useRef<number>(1);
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

  const handleAddLot = () => {
    recordFirstInteract('lot_edit');
    trackToolOptionSelect({
      toolId: 'us-stock-tax',
      optionGroup: 'precision_lot',
      optionValue: 'add',
      mode: 'precision',
    });
    const seq = nextLotSeqRef.current;
    nextLotSeqRef.current += 1;
    setLots((prev) => [
      ...prev,
      {
        id: `lot-${Date.now()}-${seq}`,
        ticker: 'TSLA',
        accountType: 'self_overseas',
        buyPrice: 200,
        currentPrice: 260,
        sellShares: 30,
      },
    ]);
  };

  const handleUpdateLot = <K extends keyof PrecisionTaxLotInput>(
    id: string,
    field: K,
    value: PrecisionTaxLotInput[K],
  ) => {
    recordFirstInteract('lot_edit');
    setLots((prev) => prev.map((lot) => (lot.id === id ? { ...lot, [field]: value } : lot)));
  };

  const getLotDraftValue = (
    lot: PrecisionTaxLotInput,
    field: PrecisionLotNumericField,
  ): string => lotDrafts[`${lot.id}:${field}`] ?? formatPlainDecimal(lot[field], 6);

  const handleLotNumericChange = (
    lotId: string,
    field: PrecisionLotNumericField,
    rawValue: string,
  ) => {
    const cleaned = sanitizeNumericDraft(rawValue, { allowDecimal: true });
    if (cleaned === null) return;
    const key = `${lotId}:${field}`;
    setLotDrafts((prev) => ({ ...prev, [key]: cleaned }));
    const parsed = parseNumericDraft(cleaned);
    const nextVal = parsed === null ? 0 : Math.min(LOT_FIELD_MAX[field], Math.max(0, parsed));
    handleUpdateLot(lotId, field, nextVal);
  };

  const handleLotNumericBlur = (lotId: string, field: PrecisionLotNumericField) => {
    const key = `${lotId}:${field}`;
    const draft = lotDrafts[key];
    if (draft === undefined) return;
    const committed = commitNumericDraft(draft, {
      min: 0,
      max: LOT_FIELD_MAX[field],
      fallback: 0,
      decimals: 6,
    });
    handleUpdateLot(lotId, field, committed.value);
    setLotDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleRemoveLot = (id: string) => {
    if (lots.length <= 1) return;
    setLots((prev) => (prev.length > 1 ? prev.filter((lot) => lot.id !== id) : prev));
    setLotDrafts((prev) => {
      const prefix = `${id}:`;
      let changed = false;
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (k.startsWith(prefix)) {
          changed = true;
        } else {
          next[k] = v;
        }
      }
      return changed ? next : prev;
    });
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
          <div className="space-y-6">
            {/* Gain & Loss Sliders */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="simple-gain-input"
                    className="text-xs font-bold text-[var(--ink-primary)]"
                  >
                    올해 예상 매도 차익
                  </label>
                  <span className="text-xs font-bold text-[var(--accent-ink)] tabular-num">
                    {formatKrwKorean(grossGainMan * 10_000)}
                  </span>
                </div>
                <input
                  id="simple-gain-slider"
                  data-testid="simple-gain-slider"
                  type="range"
                  min={0}
                  max={20_000}
                  step={50}
                  value={Math.min(20_000, grossGainMan)}
                  onChange={(e) => updateGrossGain(Number(e.target.value), true, 'slider')}
                  className="w-full accent-[var(--brand-coral)]"
                />
                <div className="flex items-center gap-2">
                  <input
                    id="simple-gain-input"
                    data-testid="simple-gain-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={grossGainDraft}
                    onChange={(e) => {
                      const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: false });
                      if (cleaned === null) return;
                      setGrossGainDraft(cleaned);
                      const parsed = parseNumericDraft(cleaned);
                      const nextMan = parsed === null ? 0 : Math.min(200_000, Math.round(parsed));
                      updateGrossGain(nextMan, false, 'input');
                    }}
                    onBlur={() => {
                      const committed = commitNumericDraft(grossGainDraft, {
                        min: 0,
                        max: 200_000,
                        fallback: 0,
                        decimals: 0,
                      });
                      updateGrossGain(committed.value, true);
                    }}
                    className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                  />
                  <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">
                    만 원
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="simple-loss-input"
                    className="text-xs font-bold text-[var(--ink-primary)]"
                  >
                    보유 중인 평가손실 종목
                  </label>
                  <span className="text-xs font-bold text-[var(--sector-cobalt)] tabular-num">
                    {formatKrwKorean(harvestableLossMan * 10_000)}
                  </span>
                </div>
                <input
                  id="simple-loss-slider"
                  data-testid="simple-loss-slider"
                  type="range"
                  min={0}
                  max={10_000}
                  step={50}
                  value={Math.min(10_000, harvestableLossMan)}
                  onChange={(e) => updateHarvestableLoss(Number(e.target.value), true, 'slider')}
                  className="w-full accent-[var(--sector-cobalt)]"
                />
                <div className="flex items-center gap-2">
                  <input
                    id="simple-loss-input"
                    data-testid="simple-loss-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={harvestableLossDraft}
                    onChange={(e) => {
                      const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: false });
                      if (cleaned === null) return;
                      setHarvestableLossDraft(cleaned);
                      const parsed = parseNumericDraft(cleaned);
                      const nextMan = parsed === null ? 0 : Math.min(200_000, Math.round(parsed));
                      updateHarvestableLoss(nextMan, false, 'input');
                    }}
                    onBlur={() => {
                      const committed = commitNumericDraft(harvestableLossDraft, {
                        min: 0,
                        max: 200_000,
                        fallback: 0,
                        decimals: 0,
                      });
                      updateHarvestableLoss(committed.value, true);
                    }}
                    className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                  />
                  <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">
                    만 원
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Tax-Defense Strategy Switches (1-line toggle list + live marginal savings) */}
            <div className="border-t border-[var(--border-hairline)] pt-5">
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <h2 className="text-[13.5px] font-bold text-[var(--ink-primary)]">절세 방법</h2>
                {enableTlh || enableTwoYearSplit || enableSpouseGift ? (
                  <button
                    type="button"
                    onClick={() => {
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
                    className="cursor-pointer text-[11.5px] font-medium text-[var(--ink-muted)] transition-colors duration-150 hover:text-[var(--ink-primary)]"
                  >
                    모두 끄기
                  </button>
                ) : (
                  <span className="text-[11.5px] text-[var(--ink-muted)]">
                    켜면 예상 세금에 바로 반영
                  </span>
                )}
              </div>

              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                {/* Switch 1: Intra-account TLH */}
                <div>
                  <div className="flex items-center justify-between gap-2.5 py-3">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <label
                        htmlFor="switch-tlh-input"
                        className="cursor-pointer truncate text-[13.5px] font-bold text-[var(--ink-primary)]"
                      >
                        손실 종목 같이 팔기
                      </label>
                      <button
                        type="button"
                        aria-label="손실 종목 같이 팔기 설명 보기"
                        aria-expanded={openHelpKey === 'tlh'}
                        onClick={() => setOpenHelpKey((prev) => (prev === 'tlh' ? null : 'tlh'))}
                        className={`inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] font-bold transition-colors duration-150 ${
                          openHelpKey === 'tlh'
                            ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                            : 'border-[var(--border-strong)] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        ?
                      </button>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        data-testid="delta-tlh"
                        className={`tabular-num text-xs ${
                          enableTlh && switchDeltas.tlh > 0
                            ? 'font-bold text-[var(--semantic-benefit)]'
                            : switchDeltas.tlh > 0
                              ? 'font-semibold text-[var(--ink-secondary)]'
                              : 'font-medium text-[var(--ink-muted)]'
                        }`}
                      >
                        {switchDeltas.tlh > 0
                          ? `−${formatKrwKorean(switchDeltas.tlh)}`
                          : enableTlh
                            ? '적용 중'
                            : harvestableLossMan === 0
                              ? '손실 없음'
                              : '추가 절세 없음'}
                      </span>

                      <label
                        data-testid="toggle-tlh"
                        className="relative inline-flex cursor-pointer items-center"
                      >
                        <input
                          id="switch-tlh-input"
                          type="checkbox"
                          role="switch"
                          aria-label="손실 종목 같이 팔기"
                          checked={enableTlh}
                          onChange={(e) => {
                            const checked = e.target.checked;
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
                          className="peer sr-only"
                        />
                        <span className="h-[22px] w-[38px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                        <span className="pointer-events-none absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                      </label>
                    </div>
                  </div>

                  {openHelpKey === 'tlh' && (
                    <p className="pb-3 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">
                      손실 난 종목을 올해 결제 마감일 전에 팔아 차익과 상계(손익통산)합니다.
                      필요하면 매도 직후 다시 살 수 있습니다.
                    </p>
                  )}
                </div>

                {/* Switch 2: Two-year split sale */}
                <div>
                  <div className="flex items-center justify-between gap-2.5 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor="switch-split-input"
                          className="cursor-pointer truncate text-[13.5px] font-bold text-[var(--ink-primary)]"
                        >
                          12월·1월 나눠 팔기
                        </label>
                        <button
                          type="button"
                          aria-label="12월·1월 나눠 팔기 설명 보기"
                          aria-expanded={openHelpKey === 'split'}
                          onClick={() =>
                            setOpenHelpKey((prev) => (prev === 'split' ? null : 'split'))
                          }
                          className={`inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] font-bold transition-colors duration-150 ${
                            openHelpKey === 'split'
                              ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                              : 'border-[var(--border-strong)] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          ?
                        </button>
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                        내년 공제 250만 원 미리 사용
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        data-testid="delta-two-year-split"
                        className={`tabular-num text-xs ${
                          enableTwoYearSplit && switchDeltas.split > 0
                            ? 'font-bold text-[var(--semantic-benefit)]'
                            : switchDeltas.split > 0
                              ? 'font-semibold text-[var(--ink-secondary)]'
                              : 'font-medium text-[var(--ink-muted)]'
                        }`}
                      >
                        {switchDeltas.split > 0
                          ? `−${formatKrwKorean(switchDeltas.split)}`
                          : enableTwoYearSplit
                            ? '적용 중'
                            : '추가 절세 없음'}
                      </span>

                      <label
                        data-testid="toggle-two-year-split"
                        className="relative inline-flex cursor-pointer items-center"
                      >
                        <input
                          id="switch-split-input"
                          type="checkbox"
                          role="switch"
                          aria-label="12월·1월 나눠 팔기"
                          checked={enableTwoYearSplit}
                          onChange={(e) => {
                            const checked = e.target.checked;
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
                          className="peer sr-only"
                        />
                        <span className="h-[22px] w-[38px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                        <span className="pointer-events-none absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                      </label>
                    </div>
                  </div>

                  {openHelpKey === 'split' && (
                    <p className="pb-3 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">
                      수익 매도를 올해 12월과 내년 1월 결제분으로 나눠 기본공제{' '}
                      <span className="tabular-num">250</span>만 원을 두 해치(최대{' '}
                      <span className="tabular-num">500</span>만 원) 씁니다. 다만 내년 공제를 미리
                      당겨 쓰는 방식이라 내년에도 <span className="tabular-num">250</span>만 원
                      이상 차익을 낼 계획이면 총 세금은 같고 납부 시점만 1년 미뤄집니다.
                    </p>
                  )}
                </div>

                {/* Switch 3: Spouse gift (1-year hold required under 2025 amendment) */}
                <div>
                  <div className="flex items-center justify-between gap-2.5 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor="switch-gift-input"
                          className="cursor-pointer truncate text-[13.5px] font-bold text-[var(--ink-primary)]"
                        >
                          배우자 증여 후 매도
                        </label>
                        <button
                          type="button"
                          aria-label="배우자 증여 후 매도 설명 보기"
                          aria-expanded={openHelpKey === 'gift'}
                          onClick={() =>
                            setOpenHelpKey((prev) => (prev === 'gift' ? null : 'gift'))
                          }
                          className={`inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] font-bold transition-colors duration-150 ${
                            openHelpKey === 'gift'
                              ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                              : 'border-[var(--border-strong)] text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          ?
                        </button>
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                        증여 후 1년 보유 필요
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        data-testid="delta-spouse-gift"
                        className={`tabular-num text-xs ${
                          enableSpouseGift && switchDeltas.gift > 0
                            ? 'font-bold text-[var(--semantic-benefit)]'
                            : switchDeltas.gift > 0
                              ? 'font-semibold text-[var(--ink-secondary)]'
                              : 'font-medium text-[var(--ink-muted)]'
                        }`}
                      >
                        {switchDeltas.gift > 0
                          ? `−${formatKrwKorean(switchDeltas.gift)}`
                          : enableSpouseGift
                            ? '적용 중'
                            : '추가 절세 없음'}
                      </span>

                      <label
                        data-testid="toggle-spouse-gift"
                        className="relative inline-flex cursor-pointer items-center"
                      >
                        <input
                          id="switch-gift-input"
                          type="checkbox"
                          role="switch"
                          aria-label="배우자 증여 후 매도"
                          checked={enableSpouseGift}
                          onChange={(e) => {
                            const checked = e.target.checked;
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
                          className="peer sr-only"
                        />
                        <span className="h-[22px] w-[38px] rounded-full bg-[var(--border-strong)] transition-colors duration-150 peer-checked:bg-[var(--brand-coral)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-ink)]" />
                        <span className="pointer-events-none absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-white transition-transform duration-150 peer-checked:translate-x-4" />
                      </label>
                    </div>
                  </div>

                  {openHelpKey === 'gift' && (
                    <p className="pb-2.5 break-keep text-xs leading-[1.6] text-[var(--ink-secondary)]">
                      부부 사이는 <span className="tabular-num">10</span>년간{' '}
                      <span className="tabular-num">6</span>억 원까지 증여세가 없습니다. 주식을
                      배우자에게 증여하면 매수가가 증여 시점 가격으로 새로 잡혀 그동안 쌓인 수익의
                      양도세가 사라집니다. 단, 증여 후{' '}
                      <strong className="text-[var(--ink-primary)]">1년 이상 보유한 뒤 매도</strong>
                      해야 인정됩니다.
                    </p>
                  )}

                  {enableSpouseGift && (
                    <div className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-secondary)]">
                        <span className="tabular-num">
                          증여 평가액{' '}
                          <strong className="text-[var(--ink-primary)]">
                            {formatKrwKorean(effectiveGiftMarketMan * 10_000)}
                          </strong>
                          {simpleResult.giftLimitExceeded
                            ? ` · 6억 한도 초과 (${Math.round(simpleResult.giftRatio * 100)}% 반영)`
                            : ' 기준'}
                        </span>
                        <button
                          type="button"
                          data-testid="toggle-gift-value-editor"
                          aria-expanded={showGiftValueEditor}
                          onClick={() => setShowGiftValueEditor((prev) => !prev)}
                          className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-3 hover:decoration-current"
                        >
                          {showGiftValueEditor ? '접기' : '평가액 수정'}
                        </button>
                      </div>

                      {showGiftValueEditor && (
                        <div className="mt-2.5 space-y-1.5 rounded-lg bg-[var(--surface-canvas)] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label
                              htmlFor="gift-market-value-input"
                              className="text-xs font-semibold text-[var(--ink-primary)]"
                            >
                              증여할 주식 평가액 (원금 + 수익)
                            </label>
                            <span className="tabular-num text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                              비과세 반영{' '}
                              <span className="text-[var(--accent-ink)]">
                                {Math.round(simpleResult.giftRatio * 100)}%
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              id="gift-market-value-input"
                              data-testid="gift-market-value-input"
                              type="text"
                              inputMode="numeric"
                              autoComplete="off"
                              value={giftMarketDraft ?? String(defaultGiftMarketMan)}
                              onChange={(e) => {
                                const cleaned = sanitizeNumericDraft(e.target.value, {
                                  allowDecimal: false,
                                });
                                if (cleaned === null) return;
                                setGiftMarketDraft(cleaned);
                              }}
                              onBlur={() => {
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
                              className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                            />
                            <span className="shrink-0 text-xs text-[var(--ink-secondary)]">
                              만 원
                            </span>
                          </div>
                          <p className="break-keep text-[11px] leading-[1.55] text-[var(--ink-muted)]">
                            {simpleResult.giftLimitExceeded
                              ? `평가액이 10년 증여세 면제 한도(${formatKrwKorean(SPOUSE_GIFT_10Y_LIMIT_KRW)})를 초과해 한도 비율만큼만 반영했습니다.`
                              : '기본값은 차익의 2.5배로 자동 추정합니다. 실제 보유 평가액을 알고 있으면 수정하세요.'}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Precision Mode: Per-Account Tax-Lot Input */
          <div data-testid="precision-mode-panel" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs leading-[1.55] text-[var(--ink-secondary)]">
                본인 해외, 배우자 해외, 국내 계좌를 분리 계산하며{' '}
                <strong className="text-[var(--ink-primary)]">
                  본인과 배우자 계좌는 절대 교차 손익통산하지 않습니다.
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="precision-fx-input"
                  className="text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  적용 환율
                </label>
                <input
                  id="precision-fx-input"
                  data-testid="precision-fx-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={usdKrwDraft}
                  onChange={(e) => handleChangeFxDraft(e.target.value)}
                  onBlur={handleBlurFxDraft}
                  className="font-mono-num w-24 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1 text-right text-xs font-semibold text-[var(--ink-primary)]"
                />
                <span className="text-xs text-[var(--ink-muted)]">원</span>
              </div>
            </div>

            <div className="space-y-3">
              {lots.map((lot, index) => {
                const evalLot = precisionResult.lots[index];
                const isDomestic = lot.accountType === 'domestic_krw';
                const unitLabel = isDomestic ? '원' : 'USD';
                return (
                  <div
                    key={lot.id}
                    data-testid="precision-lot-row"
                    className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5"
                  >
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]">
                          계좌 구분
                        </label>
                        <select
                          aria-label="계좌 구분"
                          value={lot.accountType}
                          onChange={(e) =>
                            handleUpdateLot(
                              lot.id,
                              'accountType',
                              e.target.value as PrecisionAccountType,
                            )
                          }
                          className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
                        >
                          <option value="self_overseas">본인 해외 (22%)</option>
                          <option value="spouse_overseas">배우자 해외 (22%)</option>
                          <option value="domestic_krw">국내 주식 (0%)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]">
                          티커
                        </label>
                        <input
                          type="text"
                          value={lot.ticker}
                          onChange={(e) => handleUpdateLot(lot.id, 'ticker', e.target.value)}
                          className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-1.5 text-xs font-semibold uppercase text-[var(--ink-primary)]"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2 sm:col-span-6">
                        <div>
                          <label
                            htmlFor={`${lot.id}-buy-price`}
                            className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]"
                          >
                            매수가 ({unitLabel})
                          </label>
                          <input
                            id={`${lot.id}-buy-price`}
                            data-testid="precision-lot-buy-price"
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={getLotDraftValue(lot, 'buyPrice')}
                            onChange={(e) =>
                              handleLotNumericChange(lot.id, 'buyPrice', e.target.value)
                            }
                            onBlur={() => handleLotNumericBlur(lot.id, 'buyPrice')}
                            className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-right text-xs font-semibold text-[var(--ink-primary)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`${lot.id}-current-price`}
                            className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]"
                          >
                            매도가 ({unitLabel})
                          </label>
                          <input
                            id={`${lot.id}-current-price`}
                            data-testid="precision-lot-current-price"
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={getLotDraftValue(lot, 'currentPrice')}
                            onChange={(e) =>
                              handleLotNumericChange(lot.id, 'currentPrice', e.target.value)
                            }
                            onBlur={() => handleLotNumericBlur(lot.id, 'currentPrice')}
                            className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-right text-xs font-semibold text-[var(--ink-primary)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`${lot.id}-sell-shares`}
                            className="mb-1 block text-[11px] font-semibold text-[var(--ink-muted)]"
                          >
                            매도 수량
                          </label>
                          <input
                            id={`${lot.id}-sell-shares`}
                            data-testid="precision-lot-sell-shares"
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={getLotDraftValue(lot, 'sellShares')}
                            onChange={(e) =>
                              handleLotNumericChange(lot.id, 'sellShares', e.target.value)
                            }
                            onBlur={() => handleLotNumericBlur(lot.id, 'sellShares')}
                            className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-right text-xs font-semibold text-[var(--ink-primary)]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-xs">
                      <span className="text-[var(--ink-secondary)]">
                        원화 손익{' '}
                        <strong
                          className="tabular-num"
                          style={{
                            color:
                              (evalLot?.pnlKrw ?? 0) > 0
                                ? 'var(--semantic-pressure)'
                                : (evalLot?.pnlKrw ?? 0) < 0
                                  ? 'var(--sector-cobalt)'
                                  : 'var(--ink-primary)',
                          }}
                        >
                          {(evalLot?.pnlKrw ?? 0) > 0 ? '+' : ''}
                          {formatKrwKorean(evalLot?.pnlKrw ?? 0)}
                        </strong>
                      </span>
                      {lots.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLot(lot.id)}
                          className="text-[11.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--semantic-pressure)]"
                        >
                          삭제
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                data-testid="add-lot-btn"
                onClick={handleAddLot}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ink)]"
              >
                + 매도 종목 추가
              </button>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                  <input
                    type="checkbox"
                    checked={precisionSplit}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPrecisionSplit(checked);
                      recordFirstInteract('strategy_toggle');
                      trackToolOptionSelect({
                        toolId: 'us-stock-tax',
                        optionGroup: 'strategy_switch',
                        optionValue: 'two_year_split',
                        enabled: checked,
                        mode: 'precision',
                      });
                      const nextRes = calculatePrecisionUsStockTax({
                        lots,
                        usdKrwRate,
                        enableTwoYearSplit: checked,
                        enableSpouseGift: precisionSpouseGift,
                      });
                      markInteracted(nextRes.grade);
                    }}
                    className="h-3.5 w-3.5 accent-[var(--brand-coral)]"
                  />
                  <span>2년 분할 익절</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                  <input
                    type="checkbox"
                    checked={precisionSpouseGift}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPrecisionSpouseGift(checked);
                      recordFirstInteract('strategy_toggle');
                      trackToolOptionSelect({
                        toolId: 'us-stock-tax',
                        optionGroup: 'strategy_switch',
                        optionValue: 'spouse_gift',
                        enabled: checked,
                        mode: 'precision',
                      });
                      const nextRes = calculatePrecisionUsStockTax({
                        lots,
                        usdKrwRate,
                        enableTwoYearSplit: precisionSplit,
                        enableSpouseGift: checked,
                      });
                      markInteracted(nextRes.grade);
                    }}
                    className="h-3.5 w-3.5 accent-[var(--brand-coral)]"
                  />
                  <span>본인 수익분 배우자 증여 (1년 보유)</span>
                </label>
              </div>
            </div>

            {/* Per-account isolated tax breakdown */}
            <div className="border-t border-[var(--border-hairline)] pt-4">
              <h3 className="mb-2.5 text-xs font-bold text-[var(--ink-primary)]">
                계좌별 분리 정산 결과
              </h3>
              <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
                {[
                  precisionResult.selfSummary,
                  precisionResult.spouseSummary,
                  precisionResult.domesticSummary,
                ].map((acc) => (
                  <div
                    key={acc.accountType}
                    data-testid={`precision-summary-${acc.accountType}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--ink-primary)]">
                        {PRECISION_ACCOUNT_LABELS[acc.accountType]}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)] tabular-num">
                        수익 {formatKrwKorean(acc.positiveGainKrw)} · 손실 상계{' '}
                        {formatKrwKorean(acc.harvestedLossKrw)}
                      </div>
                      {acc.accountType === 'spouse_overseas' &&
                        precisionSpouseDependentWarning.level !== 'none' && (
                          <div
                            data-testid="precision-spouse-dependent-note"
                            className="mt-1 break-keep text-[11px] font-medium text-[var(--semantic-pressure)] tabular-num"
                          >
                            수익 100만 원 초과 · 연말정산 배우자 공제에서 빠질 수 있음
                          </div>
                        )}
                    </div>
                    <div className="text-right tabular-num">
                      <div className="font-bold text-[var(--ink-primary)]">
                        세금 {formatKrwKorean(acc.finalTaxKrw)}
                      </div>
                      {acc.taxSavedKrw > 0 && (
                        <div className="text-[11px] font-semibold text-[var(--semantic-benefit)]">
                          {formatKrwKorean(acc.taxSavedKrw)} 절감
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Before -> After Tax Summary Strip (Simple & Precision modes) */}
        {!isReverseMode && (
          <>
            <div className="border-t border-[var(--border-hairline)] pt-5">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13.5px] font-bold text-[var(--ink-primary)]">예상 세금 요약</h2>
                <span
                  data-testid="tax-rule-basis"
                  className="tabular-num text-[11.5px] font-medium text-[var(--ink-secondary)]"
                >
                  연 250만 원 공제 후 22% 적용
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
                  <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
                    전략 미적용 시 예상 세금
                  </div>
                  <div
                    data-testid="us-tax-naive"
                    className="mt-1 text-[17px] font-extrabold text-[var(--ink-secondary)] tabular-num"
                  >
                    {formatKrwKorean(active.naiveTaxKrw)}
                  </div>
                  {mode === 'simple' && (
                    <div className="mt-1 text-[11px] text-[var(--ink-muted)] tabular-num">
                      {grossGainMan > 250
                        ? `(${formatKrwKorean(grossGainMan * 10_000)} − 250만 원) × 22%`
                        : '기본공제 250만 원 이하'}
                    </div>
                  )}
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
                  <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
                    {active.requiresOneYearHold ? '최종 예상 세금 (1년 보유 포함)' : '최종 예상 양도세'}
                  </div>
                  <div
                    data-testid="us-tax-final"
                    className="mt-1 text-[17px] font-extrabold text-[var(--ink-primary)] tabular-num"
                  >
                    {formatKrwKorean(active.finalOptimizedTaxKrw)}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
                  <div className="text-[11.5px] font-semibold text-[var(--semantic-benefit)]">
                    총 절세 방어 금액
                  </div>
                  <div
                    data-testid="us-tax-saved"
                    className="mt-1 text-[17px] font-extrabold text-[var(--semantic-benefit)] tabular-num"
                  >
                    {formatKrwKorean(active.taxSavedKrw)}
                  </div>
                </div>
              </div>
            </div>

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
                    className={`mt-0.5 inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] font-bold transition-colors duration-150 ${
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
          headlineLabel="줄인 예상 양도세"
          headlineValue={formatKrwKorean(active.taxSavedKrw)}
          subCaption={
            active.naiveTaxKrw > 0
              ? `최종 예상 세금 ${formatKrwKorean(active.finalOptimizedTaxKrw)} · 방어율 ${active.defenseRatePct}%`
              : '기본공제 250만 원 이하 비과세 구간'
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
