import { toEfficiencyBucket } from './numeric-input.js';
import { clampNumber, safeRoundKrw } from './us-stock-tax-reverse.js';
export { toEfficiencyBucket };

export const US_STOCK_BASIC_DEDUCTION_KRW = 2_500_000;
export const US_STOCK_TAX_RATE = 0.22;
export const SPOUSE_GIFT_10Y_LIMIT_KRW = 600_000_000;
export const DEFAULT_USD_KRW_RATE = 1_400;
export const DEFAULT_GIFT_MARKET_VALUE_MULTIPLIER = 2.5;

export const MAX_SIMPLE_GAIN_KRW = 2_000_000_000;
export const MAX_SIMPLE_LOSS_KRW = 2_000_000_000;

export {
  calculateReverseSellPlan,
  computeUsStockYearEndCutoff,
  DEPENDENT_INCOME_LIMIT_KRW,
  evaluateDependentDeductionWarning,
  REVERSE_ROUNDTRIP_FEE_RATE,
  type DependentDeductionWarning,
  type DependentWarningLevel,
  type ReverseLimitMode,
  type ReverseSellPlanInput,
  type ReverseSellPlanResult,
  type ReverseSellScenario,
  type UsStockYearEndCutoff,
} from './us-stock-tax-reverse.js';

export type ToolGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export type UsStockProfileBand = 'gain_under_10m' | 'gain_10m_50m' | 'gain_over_50m';

export type UsStockStrategyCode =
  | 'none'
  | 'tlh_only'
  | 'split_only'
  | 'tlh_split'
  | 'spouse_gift_combo';

export type PrecisionAccountType = 'self_overseas' | 'spouse_overseas' | 'domestic_krw';

export interface SimpleUsStockTaxInput {
  grossGainKrw: number;
  harvestableLossKrw: number;
  enableTlh: boolean;
  enableTwoYearSplit: boolean;
  enableSpouseGift: boolean;
  giftMarketValueKrw?: number;
}

export interface SimpleUsStockTaxResult {
  grossGainKrw: number;
  harvestableLossKrw: number;
  appliedLossKrw: number;
  gainAfterTlhKrw: number;
  giftMarketValueKrw: number;
  giftRatio: number;
  giftLimitExceeded: boolean;
  giftExemptGainKrw: number;
  requiresOneYearHold: boolean;
  naiveTaxKrw: number;
  immediateOptimizedTaxKrw: number;
  finalOptimizedTaxKrw: number;
  immediateTaxSavedKrw: number;
  spouseGiftAdditionalSavedKrw: number;
  taxSavedKrw: number;
  defenseRatePct: number;
  efficiencyBucket: number;
  grade: ToolGrade;
  strategyCode: UsStockStrategyCode;
  profileBand: UsStockProfileBand;
  lifestyleEquivalent: string;
}

export interface PrecisionTaxLotInput {
  id: string;
  ticker: string;
  accountType: PrecisionAccountType;
  buyPrice: number;
  currentPrice: number;
  sellShares: number;
}

export interface PrecisionUsStockTaxInput {
  lots: readonly PrecisionTaxLotInput[];
  usdKrwRate: number;
  enableTwoYearSplit: boolean;
  enableSpouseGift: boolean;
}

export interface PrecisionLotEvaluated {
  id: string;
  ticker: string;
  accountType: PrecisionAccountType;
  buyPrice: number;
  currentPrice: number;
  sellShares: number;
  sellValueKrw: number;
  costBasisKrw: number;
  pnlKrw: number;
}

export interface PrecisionAccountSummary {
  accountType: PrecisionAccountType;
  label: string;
  lotCount: number;
  positiveGainKrw: number;
  harvestedLossKrw: number;
  netGainKrw: number;
  deductionAppliedKrw: number;
  naiveTaxKrw: number;
  immediateTaxKrw: number;
  finalTaxKrw: number;
  taxSavedKrw: number;
}

export interface PrecisionUsStockTaxResult {
  usdKrwRate: number;
  lots: PrecisionLotEvaluated[];
  selfSummary: PrecisionAccountSummary;
  spouseSummary: PrecisionAccountSummary;
  domesticSummary: PrecisionAccountSummary;
  crossTaxpayerLossOffsetAllowed: false;
  crossTaxpayerLossOffsetKrw: 0;
  selfProfitableMarketValueKrw: number;
  giftRatio: number;
  giftLimitExceeded: boolean;
  requiresOneYearHold: boolean;
  naiveTaxKrw: number;
  immediateOptimizedTaxKrw: number;
  finalOptimizedTaxKrw: number;
  immediateTaxSavedKrw: number;
  spouseGiftAdditionalSavedKrw: number;
  taxSavedKrw: number;
  defenseRatePct: number;
  efficiencyBucket: number;
  grade: ToolGrade;
  strategyCode: UsStockStrategyCode;
  profileBand: UsStockProfileBand;
  lifestyleEquivalent: string;
}

export const US_STOCK_PROFILE_BAND_LABELS: Record<UsStockProfileBand, string> = {
  gain_under_10m: '차익 1,000만 원 미만',
  gain_10m_50m: '차익 1,000만~5,000만 원',
  gain_over_50m: '차익 5,000만 원 초과',
};

export const US_STOCK_STRATEGY_LABELS: Record<UsStockStrategyCode, string> = {
  none: '전략 미적용',
  tlh_only: '손익통산 단독',
  split_only: '2년 분할 익절',
  tlh_split: '손익통산 + 2년 분할',
  spouse_gift_combo: '배우자 증여 조합',
};

export const PRECISION_ACCOUNT_LABELS: Record<PrecisionAccountType, string> = {
  self_overseas: '본인 해외계좌 (22%)',
  spouse_overseas: '배우자 해외계좌 (22% · 별도 납세자)',
  domestic_krw: '국내 주식계좌 (해외 양도세 0%)',
};

export const DEFAULT_PRECISION_LOTS: readonly PrecisionTaxLotInput[] = [
  {
    id: 'lot-nvda',
    ticker: 'NVDA',
    accountType: 'self_overseas',
    buyPrice: 95,
    currentPrice: 145,
    sellShares: 140,
  },
  {
    id: 'lot-intc',
    ticker: 'INTC',
    accountType: 'self_overseas',
    buyPrice: 40,
    currentPrice: 22,
    sellShares: 200,
  },
  {
    id: 'lot-aapl-spouse',
    ticker: 'AAPL',
    accountType: 'spouse_overseas',
    buyPrice: 175,
    currentPrice: 230,
    sellShares: 40,
  },
];

export function classifyUsStockProfileBand(totalPositiveGainKrw: number): UsStockProfileBand {
  const safeGain = Number.isFinite(totalPositiveGainKrw) ? Math.max(0, totalPositiveGainKrw) : 0;
  if (safeGain < 10_000_000) return 'gain_under_10m';
  if (safeGain <= 50_000_000) return 'gain_10m_50m';
  return 'gain_over_50m';
}

export function computeUsStockDefenseGrade(
  naiveTaxKrw: number,
  finalOptimizedTaxKrw: number,
): { defenseRatePct: number; grade: ToolGrade } {
  const safeNaive = Number.isFinite(naiveTaxKrw) ? Math.max(0, naiveTaxKrw) : 0;
  if (safeNaive <= 0) {
    return { defenseRatePct: 100, grade: 'S' };
  }
  const safeFinal = Number.isFinite(finalOptimizedTaxKrw)
    ? Math.max(0, finalOptimizedTaxKrw)
    : safeNaive;
  const saved = Math.max(0, safeNaive - safeFinal);
  const defenseRatePct = Math.min(100, Math.max(0, Math.round((saved / safeNaive) * 100)));

  let grade: ToolGrade;
  if (safeFinal === 0 || defenseRatePct >= 80) {
    grade = 'S';
  } else if (defenseRatePct >= 50) {
    grade = 'A';
  } else if (defenseRatePct >= 25) {
    grade = 'B';
  } else if (defenseRatePct >= 1) {
    grade = 'C';
  } else {
    grade = 'D';
  }

  return { defenseRatePct, grade };
}

export function formatLifestyleEquivalent(savedKrw: number): string {
  const safe = Number.isFinite(savedKrw) ? Math.max(0, Math.round(savedKrw)) : 0;
  if (safe <= 0) return '아직 줄인 세금이 없습니다';
  if (safe < 250_000) {
    const cups = Math.max(1, Math.round(safe / 5_000));
    return `커피 약 ${cups.toLocaleString('ko-KR')}잔 값`;
  }
  if (safe < 1_000_000) {
    return '국내 1박 2일 여행 경비 수준';
  }
  if (safe < 3_000_000) {
    return '일본 왕복 항공권과 숙박 경비 수준';
  }
  if (safe < 10_000_000) {
    return '유럽 여행 1회 경비 수준';
  }
  const months = Math.max(2, Math.round(safe / 1_500_000));
  return `월세·생활비 약 ${months.toLocaleString('ko-KR')}개월치 수준`;
}

function resolveSimpleStrategyCode(params: {
  enableTlh: boolean;
  appliedLossKrw: number;
  enableTwoYearSplit: boolean;
  enableSpouseGift: boolean;
  spouseGiftAdditionalSavedKrw: number;
  naiveTaxKrw: number;
}): UsStockStrategyCode {
  if (params.naiveTaxKrw <= 0) return 'none';
  if (params.enableSpouseGift && params.spouseGiftAdditionalSavedKrw > 0) return 'spouse_gift_combo';
  const effectiveTlh = params.enableTlh && params.appliedLossKrw > 0;
  if (effectiveTlh && params.enableTwoYearSplit) return 'tlh_split';
  if (effectiveTlh) return 'tlh_only';
  if (params.enableTwoYearSplit) return 'split_only';
  return 'none';
}

export function calculateSimpleUsStockTax(input: SimpleUsStockTaxInput): SimpleUsStockTaxResult {
  const safeInput = input ?? ({} as SimpleUsStockTaxInput);
  const grossGainKrw = Math.round(clampNumber(safeInput.grossGainKrw, 0, MAX_SIMPLE_GAIN_KRW, 0));
  const harvestableLossKrw = Math.round(
    clampNumber(safeInput.harvestableLossKrw, 0, MAX_SIMPLE_LOSS_KRW, 0),
  );

  // Baseline tax without any tax-defense strategy
  const naiveTaxableKrw = Math.max(0, grossGainKrw - US_STOCK_BASIC_DEDUCTION_KRW);
  const naiveTaxKrw = Math.round(naiveTaxableKrw * US_STOCK_TAX_RATE);

  // Step 1: Intra-account tax-loss harvesting (immediate year-end action)
  const appliedLossKrw = safeInput.enableTlh ? Math.min(grossGainKrw, harvestableLossKrw) : 0;
  const gainAfterTlhKrw = Math.max(0, grossGainKrw - appliedLossKrw);

  // Step 2: Two-year split sale (immediate year-end/next-year action, up to 500만 deduction)
  const maxImmediateDeduction = safeInput.enableTwoYearSplit
    ? US_STOCK_BASIC_DEDUCTION_KRW * 2
    : US_STOCK_BASIC_DEDUCTION_KRW;
  const immediateTaxableKrw = Math.max(0, gainAfterTlhKrw - maxImmediateDeduction);
  const immediateOptimizedTaxKrw = Math.round(immediateTaxableKrw * US_STOCK_TAX_RATE);

  // Step 3: Spouse gift cost-basis step-up (10-year 6억 market value cap, 1-year hold required under 2025 law)
  const defaultMarketVal = Math.round(grossGainKrw * DEFAULT_GIFT_MARKET_VALUE_MULTIPLIER);
  const rawGiftVal =
    typeof safeInput.giftMarketValueKrw === 'number' && Number.isFinite(safeInput.giftMarketValueKrw)
      ? Math.round(safeInput.giftMarketValueKrw)
      : defaultMarketVal;
  const giftMarketValueKrw =
    grossGainKrw > 0
      ? Math.round(clampNumber(rawGiftVal, grossGainKrw, 20_000_000_000, defaultMarketVal))
      : 0;

  let giftRatio = 0;
  let giftExemptGainKrw = 0;
  let finalOptimizedTaxKrw = immediateOptimizedTaxKrw;

  if (safeInput.enableSpouseGift && gainAfterTlhKrw > 0 && giftMarketValueKrw > 0) {
    giftRatio = Math.min(1, SPOUSE_GIFT_10Y_LIMIT_KRW / giftMarketValueKrw);
    giftExemptGainKrw = Math.round(gainAfterTlhKrw * giftRatio);
    const remainingGainAfterGift = Math.max(0, gainAfterTlhKrw - giftExemptGainKrw);
    const finalTaxableKrw = Math.max(0, remainingGainAfterGift - maxImmediateDeduction);
    finalOptimizedTaxKrw = Math.round(finalTaxableKrw * US_STOCK_TAX_RATE);
  }

  const immediateTaxSavedKrw = Math.max(0, naiveTaxKrw - immediateOptimizedTaxKrw);
  const spouseGiftAdditionalSavedKrw = Math.max(
    0,
    immediateOptimizedTaxKrw - finalOptimizedTaxKrw,
  );
  const taxSavedKrw = Math.max(0, naiveTaxKrw - finalOptimizedTaxKrw);

  const { defenseRatePct, grade } = computeUsStockDefenseGrade(naiveTaxKrw, finalOptimizedTaxKrw);
  const strategyCode = resolveSimpleStrategyCode({
    enableTlh: Boolean(safeInput.enableTlh),
    appliedLossKrw,
    enableTwoYearSplit: Boolean(safeInput.enableTwoYearSplit),
    enableSpouseGift: Boolean(safeInput.enableSpouseGift),
    spouseGiftAdditionalSavedKrw,
    naiveTaxKrw,
  });

  // Ranking consistency: if strategyCode === 'none', efficiencyBucket must stay 0
  const efficiencyBucket =
    strategyCode === 'none' ? 0 : toEfficiencyBucket(defenseRatePct);

  return {
    grossGainKrw,
    harvestableLossKrw,
    appliedLossKrw,
    gainAfterTlhKrw,
    giftMarketValueKrw,
    giftRatio,
    giftLimitExceeded: Boolean(safeInput.enableSpouseGift) && giftMarketValueKrw > SPOUSE_GIFT_10Y_LIMIT_KRW,
    giftExemptGainKrw,
    requiresOneYearHold: Boolean(safeInput.enableSpouseGift) && spouseGiftAdditionalSavedKrw > 0,
    naiveTaxKrw,
    immediateOptimizedTaxKrw,
    finalOptimizedTaxKrw,
    immediateTaxSavedKrw,
    spouseGiftAdditionalSavedKrw,
    taxSavedKrw,
    defenseRatePct,
    efficiencyBucket,
    grade,
    strategyCode,
    profileBand: classifyUsStockProfileBand(grossGainKrw),
    lifestyleEquivalent: formatLifestyleEquivalent(taxSavedKrw),
  };
}

export function calculatePrecisionUsStockTax(
  input: PrecisionUsStockTaxInput,
): PrecisionUsStockTaxResult {
  const safeInput = input ?? ({} as PrecisionUsStockTaxInput);
  const usdKrwRate = clampNumber(safeInput.usdKrwRate, 500, 3_000, DEFAULT_USD_KRW_RATE);
  const deductionCap = safeInput.enableTwoYearSplit
    ? US_STOCK_BASIC_DEDUCTION_KRW * 2
    : US_STOCK_BASIC_DEDUCTION_KRW;

  const rawLots = Array.isArray(safeInput.lots) ? safeInput.lots : [];
  const evaluatedLots: PrecisionLotEvaluated[] = rawLots
    .filter((lot): lot is PrecisionTaxLotInput => Boolean(lot && typeof lot === 'object'))
    .map((lot, idx) => {
      const accountType: PrecisionAccountType =
        lot.accountType === 'spouse_overseas' || lot.accountType === 'domestic_krw'
          ? lot.accountType
          : 'self_overseas';
      const buyPrice = clampNumber(lot.buyPrice, 0, 100_000_000, 0);
      const currentPrice = clampNumber(lot.currentPrice, 0, 100_000_000, 0);
      const sellShares = clampNumber(lot.sellShares, 0, 10_000_000, 0);
      const fx = accountType === 'domestic_krw' ? 1 : usdKrwRate;
      const costBasisKrw = safeRoundKrw(buyPrice * sellShares * fx);
      const sellValueKrw = safeRoundKrw(currentPrice * sellShares * fx);
      const pnlKrw = safeRoundKrw(sellValueKrw - costBasisKrw);
      return {
        id: typeof lot.id === 'string' && lot.id.trim() ? lot.id : `lot-${idx + 1}`,
        ticker: (typeof lot.ticker === 'string' ? lot.ticker.trim().toUpperCase() : '') || 'TICKER',
        accountType,
        buyPrice,
        currentPrice,
        sellShares,
        sellValueKrw,
        costBasisKrw,
        pnlKrw,
      };
    });

  // Strict per-account isolation (ASSET TaxLotExecutionRouter invariant):
  // self_overseas and spouse_overseas are separate taxpayers -> NEVER cross-offset losses.
  const selfLots = evaluatedLots.filter((l) => l.accountType === 'self_overseas');
  const spouseLots = evaluatedLots.filter((l) => l.accountType === 'spouse_overseas');
  const domesticLots = evaluatedLots.filter((l) => l.accountType === 'domestic_krw');

  const selfPositiveGainKrw = safeRoundKrw(
    selfLots.reduce((acc, l) => acc + Math.max(0, l.pnlKrw), 0),
  );
  const selfHarvestedLossKrw = safeRoundKrw(
    selfLots.reduce((acc, l) => acc + Math.max(0, -l.pnlKrw), 0),
  );
  const selfNetGainKrw = Math.max(0, selfPositiveGainKrw - selfHarvestedLossKrw);
  const selfNaiveTaxKrw = safeRoundKrw(
    Math.max(0, selfPositiveGainKrw - US_STOCK_BASIC_DEDUCTION_KRW) * US_STOCK_TAX_RATE,
  );
  const selfImmediateTaxKrw = safeRoundKrw(
    Math.max(0, selfNetGainKrw - deductionCap) * US_STOCK_TAX_RATE,
  );

  // Spouse gift applies ONLY to self_overseas profitable lots (never double-applied to spouse_overseas
  // and never gifting losing lots — remaining ungifted gain still nets against self_overseas losses)
  const selfProfitableMarketValueKrw = safeRoundKrw(
    selfLots.filter((l) => l.pnlKrw > 0).reduce((acc, l) => acc + l.sellValueKrw, 0),
  );

  let giftRatio = 0;
  let selfRemainingGain = selfNetGainKrw;
  let selfFinalTaxKrw = selfImmediateTaxKrw;
  if (safeInput.enableSpouseGift && selfNetGainKrw > 0 && selfProfitableMarketValueKrw > 0) {
    giftRatio = Math.min(1, SPOUSE_GIFT_10Y_LIMIT_KRW / selfProfitableMarketValueKrw);
    const giftExemptGain = safeRoundKrw(selfPositiveGainKrw * giftRatio);
    selfRemainingGain = Math.max(0, selfPositiveGainKrw - giftExemptGain - selfHarvestedLossKrw);
    selfFinalTaxKrw = Math.min(
      selfImmediateTaxKrw,
      safeRoundKrw(Math.max(0, selfRemainingGain - deductionCap) * US_STOCK_TAX_RATE),
    );
  }

  const selfSummary: PrecisionAccountSummary = {
    accountType: 'self_overseas',
    label: PRECISION_ACCOUNT_LABELS.self_overseas,
    lotCount: selfLots.length,
    positiveGainKrw: selfPositiveGainKrw,
    harvestedLossKrw: selfHarvestedLossKrw,
    netGainKrw: selfNetGainKrw,
    deductionAppliedKrw: Math.min(selfRemainingGain, deductionCap),
    naiveTaxKrw: selfNaiveTaxKrw,
    immediateTaxKrw: selfImmediateTaxKrw,
    finalTaxKrw: selfFinalTaxKrw,
    taxSavedKrw: Math.max(0, selfNaiveTaxKrw - selfFinalTaxKrw),
  };

  // Spouse overseas taxpayer (independent 250만 / 500만 deduction, zero cross-taxpayer netting)
  const spousePositiveGainKrw = safeRoundKrw(
    spouseLots.reduce((acc, l) => acc + Math.max(0, l.pnlKrw), 0),
  );
  const spouseHarvestedLossKrw = safeRoundKrw(
    spouseLots.reduce((acc, l) => acc + Math.max(0, -l.pnlKrw), 0),
  );
  const spouseNetGainKrw = Math.max(0, spousePositiveGainKrw - spouseHarvestedLossKrw);
  const spouseNaiveTaxKrw = safeRoundKrw(
    Math.max(0, spousePositiveGainKrw - US_STOCK_BASIC_DEDUCTION_KRW) * US_STOCK_TAX_RATE,
  );
  const spouseFinalTaxKrw = safeRoundKrw(
    Math.max(0, spouseNetGainKrw - deductionCap) * US_STOCK_TAX_RATE,
  );

  const spouseSummary: PrecisionAccountSummary = {
    accountType: 'spouse_overseas',
    label: PRECISION_ACCOUNT_LABELS.spouse_overseas,
    lotCount: spouseLots.length,
    positiveGainKrw: spousePositiveGainKrw,
    harvestedLossKrw: spouseHarvestedLossKrw,
    netGainKrw: spouseNetGainKrw,
    deductionAppliedKrw: Math.min(spouseNetGainKrw, deductionCap),
    naiveTaxKrw: spouseNaiveTaxKrw,
    immediateTaxKrw: spouseFinalTaxKrw,
    finalTaxKrw: spouseFinalTaxKrw,
    taxSavedKrw: Math.max(0, spouseNaiveTaxKrw - spouseFinalTaxKrw),
  };

  // Domestic KRW account (completely separated from overseas 22% CGT aggregation)
  const domesticPositiveGainKrw = safeRoundKrw(
    domesticLots.reduce((acc, l) => acc + Math.max(0, l.pnlKrw), 0),
  );
  const domesticHarvestedLossKrw = safeRoundKrw(
    domesticLots.reduce((acc, l) => acc + Math.max(0, -l.pnlKrw), 0),
  );
  const domesticSummary: PrecisionAccountSummary = {
    accountType: 'domestic_krw',
    label: PRECISION_ACCOUNT_LABELS.domestic_krw,
    lotCount: domesticLots.length,
    positiveGainKrw: domesticPositiveGainKrw,
    harvestedLossKrw: domesticHarvestedLossKrw,
    netGainKrw: safeRoundKrw(domesticPositiveGainKrw - domesticHarvestedLossKrw),
    deductionAppliedKrw: 0,
    naiveTaxKrw: 0,
    immediateTaxKrw: 0,
    finalTaxKrw: 0,
    taxSavedKrw: 0,
  };

  const naiveTaxKrw = safeRoundKrw(selfNaiveTaxKrw + spouseNaiveTaxKrw);
  const immediateOptimizedTaxKrw = safeRoundKrw(selfImmediateTaxKrw + spouseFinalTaxKrw);
  const finalOptimizedTaxKrw = safeRoundKrw(selfFinalTaxKrw + spouseFinalTaxKrw);
  const immediateTaxSavedKrw = Math.max(0, naiveTaxKrw - immediateOptimizedTaxKrw);
  const spouseGiftAdditionalSavedKrw = Math.max(
    0,
    immediateOptimizedTaxKrw - finalOptimizedTaxKrw,
  );
  const taxSavedKrw = Math.max(0, naiveTaxKrw - finalOptimizedTaxKrw);

  const { defenseRatePct, grade } = computeUsStockDefenseGrade(naiveTaxKrw, finalOptimizedTaxKrw);

  const hasIntraAccountTlh =
    (selfPositiveGainKrw > 0 && selfHarvestedLossKrw > 0) ||
    (spousePositiveGainKrw > 0 && spouseHarvestedLossKrw > 0);
  let strategyCode: UsStockStrategyCode;
  if (naiveTaxKrw <= 0) {
    strategyCode = 'none';
  } else if (safeInput.enableSpouseGift && spouseGiftAdditionalSavedKrw > 0) {
    strategyCode = 'spouse_gift_combo';
  } else if (hasIntraAccountTlh && safeInput.enableTwoYearSplit) {
    strategyCode = 'tlh_split';
  } else if (hasIntraAccountTlh) {
    strategyCode = 'tlh_only';
  } else if (safeInput.enableTwoYearSplit) {
    strategyCode = 'split_only';
  } else {
    strategyCode = 'none';
  }

  const efficiencyBucket =
    strategyCode === 'none' ? 0 : toEfficiencyBucket(defenseRatePct);

  const totalOverseasPositiveGainKrw = safeRoundKrw(selfPositiveGainKrw + spousePositiveGainKrw);

  return {
    usdKrwRate,
    lots: evaluatedLots,
    selfSummary,
    spouseSummary,
    domesticSummary,
    crossTaxpayerLossOffsetAllowed: false,
    crossTaxpayerLossOffsetKrw: 0,
    selfProfitableMarketValueKrw,
    giftRatio,
    giftLimitExceeded:
      Boolean(safeInput.enableSpouseGift) && selfProfitableMarketValueKrw > SPOUSE_GIFT_10Y_LIMIT_KRW,
    requiresOneYearHold: Boolean(safeInput.enableSpouseGift) && spouseGiftAdditionalSavedKrw > 0,
    naiveTaxKrw,
    immediateOptimizedTaxKrw,
    finalOptimizedTaxKrw,
    immediateTaxSavedKrw,
    spouseGiftAdditionalSavedKrw,
    taxSavedKrw,
    defenseRatePct,
    efficiencyBucket,
    grade,
    strategyCode,
    profileBand: classifyUsStockProfileBand(totalOverseasPositiveGainKrw),
    lifestyleEquivalent: formatLifestyleEquivalent(taxSavedKrw),
  };
}
