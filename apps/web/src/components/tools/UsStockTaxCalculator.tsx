import { useMemo, useRef, useState } from 'react';
import {
  calculatePrecisionUsStockTax,
  calculateSimpleUsStockTax,
  DEFAULT_GIFT_MARKET_VALUE_MULTIPLIER,
  DEFAULT_PRECISION_LOTS,
  DEFAULT_USD_KRW_RATE,
  PRECISION_ACCOUNT_LABELS,
  SPOUSE_GIFT_10Y_LIMIT_KRW,
  US_STOCK_PROFILE_BAND_LABELS,
  US_STOCK_STRATEGY_LABELS,
  type PrecisionAccountType,
  type PrecisionTaxLotInput,
} from '../../lib/tools/us-stock-tax.js';
import {
  commitNumericDraft,
  formatPlainDecimal,
  parseNumericDraft,
  sanitizeNumericDraft,
} from '../../lib/tools/numeric-input.js';
import type { ToolRankingSnapshot } from '../../lib/tools/ranking-stats.js';
import { formatKrwKorean } from '../../lib/tools/share-card-canvas.js';
import { recordToolCompletion } from '../../lib/tools/tool-progress.js';
import { ToolResultPanel } from './ToolResultPanel.js';

interface UsStockTaxCalculatorProps {
  initialUsdKrwRate: number | null;
  initialRanking: ToolRankingSnapshot;
  shareUrl: string;
}

type InputMode = 'simple' | 'precision';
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
}: UsStockTaxCalculatorProps) {
  const defaultFx =
    typeof initialUsdKrwRate === 'number' && Number.isFinite(initialUsdKrwRate) && initialUsdKrwRate > 500
      ? Math.round(initialUsdKrwRate)
      : DEFAULT_USD_KRW_RATE;

  const [mode, setMode] = useState<InputMode>('simple');

  // Simple mode state (default: 1,000만 gain, 500만 loss, strategies OFF -> 165만 D grade)
  const [grossGainMan, setGrossGainMan] = useState<number>(1_000);
  const [grossGainDraft, setGrossGainDraft] = useState<string>('1000');
  const [harvestableLossMan, setHarvestableLossMan] = useState<number>(500);
  const [harvestableLossDraft, setHarvestableLossDraft] = useState<string>('500');
  const [enableTlh, setEnableTlh] = useState<boolean>(false);
  const [enableTwoYearSplit, setEnableTwoYearSplit] = useState<boolean>(false);
  const [enableSpouseGift, setEnableSpouseGift] = useState<boolean>(false);
  const [giftMarketDraft, setGiftMarketDraft] = useState<string | null>(null);

  // Precision mode state
  const [usdKrwRate, setUsdKrwRate] = useState<number>(defaultFx);
  const [usdKrwDraft, setUsdKrwDraft] = useState<string>(String(defaultFx));
  const [lots, setLots] = useState<PrecisionTaxLotInput[]>(() => [...DEFAULT_PRECISION_LOTS]);
  const [lotDrafts, setLotDrafts] = useState<Record<string, string>>({});
  const nextLotSeqRef = useRef<number>(1);
  const [precisionSplit, setPrecisionSplit] = useState<boolean>(false);
  const [precisionSpouseGift, setPrecisionSpouseGift] = useState<boolean>(false);

  const defaultGiftMarketMan = Math.round(grossGainMan * DEFAULT_GIFT_MARKET_VALUE_MULTIPLIER);
  const effectiveGiftMarketMan = (() => {
    if (giftMarketDraft === null) return defaultGiftMarketMan;
    const parsed = parseNumericDraft(giftMarketDraft);
    if (parsed === null) return grossGainMan;
    return Math.min(2_000_000, Math.max(grossGainMan, Math.round(parsed)));
  })();

  const updateGrossGain = (nextMan: number, syncDraft: boolean) => {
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

  const updateHarvestableLoss = (nextMan: number, syncDraft: boolean) => {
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

  const active = mode === 'simple' ? simpleResult : precisionResult;

  const markInteracted = (nextGrade: typeof active.grade) => {
    recordToolCompletion('us-stock-tax', nextGrade);
  };

  const handleAddLot = () => {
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

  return (
    <div
      data-testid="us-stock-tax-calculator"
      className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] lg:items-start lg:gap-8"
    >
      {/* Left Interactive Workspace */}
      <div className="round-anchor-card min-w-0 space-y-6 p-5 sm:p-6">
        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-0.5">
            <button
              type="button"
              data-testid="mode-simple-btn"
              aria-pressed={mode === 'simple'}
              onClick={() => setMode('simple')}
              className={`rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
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
              onClick={() => setMode('precision')}
              className={`rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                mode === 'precision'
                  ? 'bg-[var(--surface-content)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              종목별 정밀 입력
            </button>
          </div>
          <span className="text-xs text-[var(--ink-muted)]">
            연간 공제 <span className="font-mono-num">250</span>만 원 · 세율{' '}
            <span className="font-mono-num">22%</span>
          </span>
        </div>

        {mode === 'simple' ? (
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
                  onChange={(e) => updateGrossGain(Number(e.target.value), true)}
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
                      updateGrossGain(nextMan, false);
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
                    className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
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
                  onChange={(e) => updateHarvestableLoss(Number(e.target.value), true)}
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
                      updateHarvestableLoss(nextMan, false);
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
                    className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                  />
                  <span className="shrink-0 text-xs font-medium text-[var(--ink-secondary)]">
                    만 원
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Tax-Defense Strategy Switches */}
            <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
                  절세 전략 스위치
                </h2>
                <span className="text-[11.5px] text-[var(--ink-muted)]">
                  켜면 예상 세금과 등급이 바로 바뀝니다
                </span>
              </div>

              {/* Switch 1: Intra-account TLH */}
              <label
                data-testid="toggle-tlh"
                className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors duration-150 ${
                  enableTlh
                    ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[var(--ink-primary)]">
                    <span className="font-mono-num mr-1.5 text-[var(--accent-ink)]">1.</span>
                    계좌 내 손익통산 (연내 즉시 실행)
                  </div>
                  <p className="mt-1 break-keep text-xs leading-[1.55] text-[var(--ink-secondary)]">
                    손실 종목을 올해 결제 마감일 전에 팔아 매매차익과 상계합니다. 필요하면 매도 직후
                    재매수할 수 있습니다.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={enableTlh}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEnableTlh(checked);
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
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand-coral)]"
                />
              </label>

              {/* Switch 2: Two-year split sale */}
              <label
                data-testid="toggle-two-year-split"
                className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors duration-150 ${
                  enableTwoYearSplit
                    ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[var(--ink-primary)]">
                    <span className="font-mono-num mr-1.5 text-[var(--accent-ink)]">2.</span>
                    연말·연초 2년 분할 익절 (연내 즉시 실행)
                  </div>
                  <p className="mt-1 break-keep text-xs leading-[1.55] text-[var(--ink-secondary)]">
                    수익 매도를 올해 12월과 내년 1월 결제분으로 나눠 연간 기본공제{' '}
                    <span className="font-mono-num">250</span>만 원을 최대{' '}
                    <span className="font-mono-num">500</span>만 원까지 활용합니다.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={enableTwoYearSplit}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEnableTwoYearSplit(checked);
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
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand-coral)]"
                />
              </label>

              {/* Switch 3: Spouse gift (1-year hold required under 2025 amendment) */}
              <div
                className={`rounded-xl border p-3.5 transition-colors duration-150 ${
                  enableSpouseGift
                    ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)]'
                }`}
              >
                <label
                  data-testid="toggle-spouse-gift"
                  className="flex cursor-pointer items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[var(--ink-primary)]">
                      <span className="font-mono-num mr-1.5 text-[var(--accent-ink)]">3.</span>
                      배우자 증여 취득가액 상향 (증여 후 1년 보유 필수)
                    </div>
                    <p className="mt-1 break-keep text-xs leading-[1.55] text-[var(--ink-secondary)]">
                      10년 합산 <span className="font-mono-num">6</span>억 원 평가액 한도 내 증여 후{' '}
                      <strong className="text-[var(--ink-primary)]">1년 이상 보유한 뒤 매도</strong>
                      해야 이월과세를 피할 수 있습니다.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={enableSpouseGift}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEnableSpouseGift(checked);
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
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand-coral)]"
                  />
                </label>

                {enableSpouseGift && (
                  <div className="mt-3.5 space-y-2 border-t border-[var(--border-hairline)] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="gift-market-value-input"
                        className="text-xs font-semibold text-[var(--ink-primary)]"
                      >
                        증여할 주식 평가액 (원금 + 수익)
                      </label>
                      <span className="text-xs font-semibold text-[var(--ink-secondary)] tabular-num">
                        비과세 반영 비율{' '}
                        <span className="font-mono-num text-[var(--accent-ink)]">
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
                        className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-3 py-1.5 text-sm font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                      />
                      <span className="shrink-0 text-xs text-[var(--ink-secondary)]">만 원</span>
                    </div>
                    <p className="break-keep text-[11.5px] leading-[1.55] text-[var(--ink-muted)]">
                      {simpleResult.giftLimitExceeded
                        ? `평가액이 10년 증여세 면제 한도(${formatKrwKorean(SPOUSE_GIFT_10Y_LIMIT_KRW)})를 초과해 한도 비율만큼만 취득가액 상향을 반영했습니다.`
                        : '2025년 개정 세법상 증여일로부터 1년 이내 매도하면 기존 취득가액으로 과세됩니다.'}
                    </p>
                  </div>
                )}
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
                  onChange={(e) => {
                    const cleaned = sanitizeNumericDraft(e.target.value, { allowDecimal: false });
                    if (cleaned === null) return;
                    setUsdKrwDraft(cleaned);
                    const parsed = parseNumericDraft(cleaned);
                    if (parsed !== null && parsed >= 500) {
                      setUsdKrwRate(Math.min(3000, Math.round(parsed)));
                    }
                  }}
                  onBlur={() => {
                    const committed = commitNumericDraft(usdKrwDraft, {
                      min: 500,
                      max: 3000,
                      fallback: defaultFx,
                      decimals: 0,
                    });
                    setUsdKrwRate(committed.value);
                    setUsdKrwDraft(committed.text);
                  }}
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
                            className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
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
                            className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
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
                            className="font-mono-num w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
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

        {/* Before -> After Tax Summary Strip */}
        <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-5 sm:grid-cols-3">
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

        <p className="border-t border-[var(--border-hairline)] pt-3 text-[11.5px] leading-[1.6] text-[var(--ink-muted)]">
          2026년 세법 기준 추정치이며 실제 신고 세액 및 투자 결과와 다를 수 있습니다.
        </p>
      </div>

      {/* Right Result & Option C Gamification Panel */}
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
        shareMetrics={shareMetrics}
        initialRanking={initialRanking}
      />
    </div>
  );
}
