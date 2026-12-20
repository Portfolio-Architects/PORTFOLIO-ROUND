import { formatPlainDecimal } from './numeric-input.js';
import { formatKrwKorean } from './format-krw.js';

export const DEPENDENT_INCOME_LIMIT_KRW = 1_000_000;
export const REVERSE_ROUNDTRIP_FEE_RATE = 0.003;

const BASIC_DEDUCTION_KRW = 2_500_000;
const TAX_RATE = 0.22;
const FALLBACK_USD_KRW_RATE = 1_400;
const MAX_PNL_KRW = 2_000_000_000;

export type DependentWarningLevel = 'none' | 'tax_free_trap' | 'over_deduction';

export interface DependentDeductionWarning {
  level: DependentWarningLevel;
  netGainKrw: number;
  excessOverDependentLimitKrw: number;
  /** Additional CGT saved by using the 100만~250만 slice (at most 33만 원) */
  marginalTaxSavedOver100mKrw: number;
}

export type ReverseLimitMode = 'basic_250m' | 'dependent_100m';

export type ReverseSellScenario =
  | 'profit_within_limit'
  | 'loss_offset_needed'
  | 'profit_limit_exceeded'
  | 'loss_not_needed'
  | 'flat_or_invalid';

export interface ReverseSellPlanInput {
  realizedNetPnlKrw: number;
  limitMode: ReverseLimitMode;
  buyPriceUsd: number;
  currentPriceUsd: number;
  usdKrwRate: number;
  ownedShares?: number | null;
}

export interface ReverseSellPlanResult {
  scenario: ReverseSellScenario;
  limitMode: ReverseLimitMode;
  targetLimitKrw: number;
  realizedNetPnlKrw: number;
  buyPriceUsd: number;
  currentPriceUsd: number;
  usdKrwRate: number;
  ownedShares: number | null;
  perSharePnlKrw: number;
  remainingAllowanceKrw: number;
  excessGainKrw: number;
  recommendedWholeShares: number;
  recommendedFractionalShares: number;
  cappedByOwnedShares: boolean;
  expectedSellProceedsKrw: number;
  expectedStockPnlKrw: number;
  projectedNetPnlKrw: number;
  baselineTaxKrw: number;
  projectedTaxKrw: number;
  estimatedTaxSavedKrw: number;
  estimatedRoundTripCostKrw: number;
  netBenefitAfterFeeKrw: number;
  dependentWarning: DependentDeductionWarning;
}

export interface UsStockYearEndCutoff {
  taxYear: number;
  safeUsTradeDateIso: string;
  safeKstDeadlineLabel: string;
  nextYearTaxYear: number;
}

export function clampNumber(value: number, min: number, max: number, fallback = min): number {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  const safeFallback = Number.isFinite(fallback) ? fallback : low;
  const raw = Number.isFinite(value) ? value : safeFallback;
  const clamped = Math.min(high, Math.max(low, raw));
  return clamped === 0 ? 0 : clamped;
}

export function safeRoundKrw(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value > Number.MAX_SAFE_INTEGER) return Number.MAX_SAFE_INTEGER;
  if (value < -Number.MAX_SAFE_INTEGER) return -Number.MAX_SAFE_INTEGER;
  const rounded = Math.round(value);
  return rounded === 0 ? 0 : rounded;
}

function floorTwoDecimals(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (val >= 1e12) return Math.floor(val);
  return Math.floor(val * 100 + 1e-9) / 100;
}

function ceilTwoDecimals(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (val >= 1e12) return Math.ceil(val);
  return Math.ceil(val * 100 - 1e-9) / 100;
}

/**
 * Evaluates whether annual realized overseas stock net gain exceeds Korea's
 * 1,000,000 KRW dependent income limit (calculated BEFORE the 2,500,000 KRW CGT deduction).
 */
export function evaluateDependentDeductionWarning(netGainKrw: number): DependentDeductionWarning {
  const safeNet = Number.isFinite(netGainKrw)
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.round(netGainKrw)))
    : 0;
  if (safeNet <= DEPENDENT_INCOME_LIMIT_KRW) {
    return {
      level: 'none',
      netGainKrw: safeNet,
      excessOverDependentLimitKrw: 0,
      marginalTaxSavedOver100mKrw: 0,
    };
  }
  const cappedExtraTaxFree = Math.min(safeNet, BASIC_DEDUCTION_KRW) - DEPENDENT_INCOME_LIMIT_KRW;
  return {
    level: safeNet <= BASIC_DEDUCTION_KRW ? 'tax_free_trap' : 'over_deduction',
    netGainKrw: safeNet,
    excessOverDependentLimitKrw: safeNet - DEPENDENT_INCOME_LIMIT_KRW,
    marginalTaxSavedOver100mKrw: Math.round(Math.max(0, cappedExtraTaxFree) * TAX_RATE),
  };
}

/**
 * Reverse calculator: given YTD realized PnL and a holding's average buy price / current price,
 * computes either (a) max shares to sell tax-free within 250만/100만 limit, or
 * (b) min losing shares to harvest so net gain drops to or below the target limit.
 */
export function calculateReverseSellPlan(input: ReverseSellPlanInput): ReverseSellPlanResult {
  const safeInput = input ?? ({} as ReverseSellPlanInput);
  const limitMode: ReverseLimitMode =
    safeInput.limitMode === 'dependent_100m' ? 'dependent_100m' : 'basic_250m';
  const targetLimitKrw =
    limitMode === 'dependent_100m' ? DEPENDENT_INCOME_LIMIT_KRW : BASIC_DEDUCTION_KRW;

  const realizedNetPnlKrw = Math.round(
    clampNumber(safeInput.realizedNetPnlKrw, -MAX_PNL_KRW, MAX_PNL_KRW, 0),
  );
  const buyPriceUsd = clampNumber(safeInput.buyPriceUsd, 0, 100_000_000, 0);
  const currentPriceUsd = clampNumber(safeInput.currentPriceUsd, 0, 100_000_000, 0);
  const usdKrwRate = clampNumber(safeInput.usdKrwRate, 500, 3_000, FALLBACK_USD_KRW_RATE);
  const ownedShares =
    typeof safeInput.ownedShares === 'number' &&
    Number.isFinite(safeInput.ownedShares) &&
    safeInput.ownedShares > 0
      ? Math.min(10_000_000, safeInput.ownedShares)
      : null;

  const baselineTaxKrw = Math.round(Math.max(0, realizedNetPnlKrw - BASIC_DEDUCTION_KRW) * TAX_RATE);
  const baseWarning = evaluateDependentDeductionWarning(realizedNetPnlKrw);

  const emptyResult = (
    scenario: ReverseSellScenario,
    perSharePnlKrw: number,
  ): ReverseSellPlanResult => ({
    scenario,
    limitMode,
    targetLimitKrw,
    realizedNetPnlKrw,
    buyPriceUsd,
    currentPriceUsd,
    usdKrwRate,
    ownedShares,
    perSharePnlKrw,
    remainingAllowanceKrw: Math.max(0, targetLimitKrw - realizedNetPnlKrw),
    excessGainKrw: Math.max(0, realizedNetPnlKrw - targetLimitKrw),
    recommendedWholeShares: 0,
    recommendedFractionalShares: 0,
    cappedByOwnedShares: false,
    expectedSellProceedsKrw: 0,
    expectedStockPnlKrw: 0,
    projectedNetPnlKrw: realizedNetPnlKrw,
    baselineTaxKrw,
    projectedTaxKrw: baselineTaxKrw,
    estimatedTaxSavedKrw: 0,
    estimatedRoundTripCostKrw: 0,
    netBenefitAfterFeeKrw: 0,
    dependentWarning: baseWarning,
  });

  if (buyPriceUsd <= 0 || currentPriceUsd <= 0) {
    return emptyResult('flat_or_invalid', 0);
  }

  const perSharePnlKrw = (currentPriceUsd - buyPriceUsd) * usdKrwRate;
  if (!Number.isFinite(perSharePnlKrw) || Math.abs(perSharePnlKrw) < 0.01) {
    return emptyResult('flat_or_invalid', 0);
  }

  // Profitable stock: compute max shares within target limit
  if (perSharePnlKrw > 0) {
    if (realizedNetPnlKrw >= targetLimitKrw) {
      return emptyResult('profit_limit_exceeded', perSharePnlKrw);
    }

    const remainingAllowanceKrw = targetLimitKrw - realizedNetPnlKrw;
    const rawShares = remainingAllowanceKrw / perSharePnlKrw;
    const rawWhole = Math.floor(rawShares + 1e-9);
    const rawFrac = floorTwoDecimals(rawShares);

    const cappedByOwnedShares = ownedShares !== null && rawShares > ownedShares + 1e-9;
    const recommendedWholeShares =
      ownedShares !== null ? Math.min(Math.floor(ownedShares + 1e-9), rawWhole) : rawWhole;
    const recommendedFractionalShares =
      ownedShares !== null ? Math.min(floorTwoDecimals(ownedShares), rawFrac) : rawFrac;

    const effectiveShares =
      recommendedWholeShares > 0 ? recommendedWholeShares : recommendedFractionalShares;
    const expectedSellProceedsKrw = safeRoundKrw(effectiveShares * currentPriceUsd * usdKrwRate);
    const expectedStockPnlKrw = safeRoundKrw(effectiveShares * perSharePnlKrw);
    const projectedNetPnlKrw = realizedNetPnlKrw + expectedStockPnlKrw;
    const projectedTaxKrw = safeRoundKrw(
      Math.max(0, projectedNetPnlKrw - BASIC_DEDUCTION_KRW) * TAX_RATE,
    );

    return {
      scenario: 'profit_within_limit',
      limitMode,
      targetLimitKrw,
      realizedNetPnlKrw,
      buyPriceUsd,
      currentPriceUsd,
      usdKrwRate,
      ownedShares,
      perSharePnlKrw,
      remainingAllowanceKrw,
      excessGainKrw: 0,
      recommendedWholeShares,
      recommendedFractionalShares,
      cappedByOwnedShares,
      expectedSellProceedsKrw,
      expectedStockPnlKrw,
      projectedNetPnlKrw,
      baselineTaxKrw,
      projectedTaxKrw,
      estimatedTaxSavedKrw: 0,
      estimatedRoundTripCostKrw: safeRoundKrw(expectedSellProceedsKrw * REVERSE_ROUNDTRIP_FEE_RATE),
      netBenefitAfterFeeKrw: 0,
      dependentWarning: evaluateDependentDeductionWarning(projectedNetPnlKrw),
    };
  }

  // Losing stock: compute minimum shares to offset excess gain
  if (realizedNetPnlKrw <= targetLimitKrw) {
    return emptyResult('loss_not_needed', perSharePnlKrw);
  }

  const excessGainKrw = realizedNetPnlKrw - targetLimitKrw;
  const perShareLossKrw = -perSharePnlKrw;
  const rawShares = excessGainKrw / perShareLossKrw;
  const rawWhole = Math.ceil(rawShares - 1e-9);
  const rawFrac = ceilTwoDecimals(rawShares);

  const cappedByOwnedShares = ownedShares !== null && rawShares > ownedShares + 1e-9;
  const ownedWholeShares = ownedShares !== null ? Math.floor(ownedShares + 1e-9) : null;
  const recommendedWholeShares = cappedByOwnedShares
    ? (ownedWholeShares ?? 0)
    : ownedWholeShares !== null && ownedWholeShares < rawWhole
      ? 0
      : rawWhole;
  const recommendedFractionalShares =
    ownedShares !== null
      ? cappedByOwnedShares
        ? floorTwoDecimals(ownedShares)
        : Math.min(ownedShares, rawFrac)
      : rawFrac;

  const effectiveShares =
    cappedByOwnedShares && ownedShares !== null
      ? ownedShares
      : recommendedWholeShares > 0
        ? recommendedWholeShares
        : recommendedFractionalShares;
  const expectedSellProceedsKrw = safeRoundKrw(effectiveShares * currentPriceUsd * usdKrwRate);
  const expectedStockPnlKrw = safeRoundKrw(-(effectiveShares * perShareLossKrw));
  const projectedNetPnlKrw = realizedNetPnlKrw + expectedStockPnlKrw;
  const projectedTaxKrw = safeRoundKrw(
    Math.max(0, projectedNetPnlKrw - BASIC_DEDUCTION_KRW) * TAX_RATE,
  );
  const estimatedTaxSavedKrw = Math.max(0, baselineTaxKrw - projectedTaxKrw);
  const estimatedRoundTripCostKrw = safeRoundKrw(
    expectedSellProceedsKrw * REVERSE_ROUNDTRIP_FEE_RATE,
  );

  return {
    scenario: 'loss_offset_needed',
    limitMode,
    targetLimitKrw,
    realizedNetPnlKrw,
    buyPriceUsd,
    currentPriceUsd,
    usdKrwRate,
    ownedShares,
    perSharePnlKrw,
    remainingAllowanceKrw: 0,
    excessGainKrw,
    recommendedWholeShares,
    recommendedFractionalShares,
    cappedByOwnedShares,
    expectedSellProceedsKrw,
    expectedStockPnlKrw,
    projectedNetPnlKrw,
    baselineTaxKrw,
    projectedTaxKrw,
    estimatedTaxSavedKrw,
    estimatedRoundTripCostKrw,
    netBenefitAfterFeeKrw: estimatedTaxSavedKrw - estimatedRoundTripCostKrw,
    dependentWarning: evaluateDependentDeductionWarning(projectedNetPnlKrw),
  };
}

const KO_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

function utcWeekday(year: number, monthIndex0: number, day: number): number {
  return new Date(Date.UTC(year, monthIndex0, day)).getUTCDay();
}

function isUsMarketOpenDecDay(year: number, day: number): boolean {
  const dow = utcWeekday(year, 11, day);
  if (dow === 0 || dow === 6) return false;
  if (day === 25) return false;
  if (day === 24 && dow === 5) return false;
  if (day === 26 && dow === 1) return false;
  return true;
}

/**
 * Computes the safe US regular-session sell cutoff date for Korean tax-year attribution
 * under T+1 settlement, accounting for KRX's year-end holiday on the final weekday of December.
 */
export function computeUsStockYearEndCutoff(taxYear: number): UsStockYearEndCutoff {
  const safeYear = Math.min(2099, Math.max(2024, Math.floor(Number.isFinite(taxYear) ? taxYear : 2026)));

  let lastDecWeekday = 31;
  while (utcWeekday(safeYear, 11, lastDecWeekday) === 0 || utcWeekday(safeYear, 11, lastDecWeekday) === 6) {
    lastDecWeekday -= 1;
  }

  let lastKrxOpenDay = lastDecWeekday - 1;
  while (
    lastKrxOpenDay > 20 &&
    (utcWeekday(safeYear, 11, lastKrxOpenDay) === 0 ||
      utcWeekday(safeYear, 11, lastKrxOpenDay) === 6 ||
      lastKrxOpenDay === 25)
  ) {
    lastKrxOpenDay -= 1;
  }

  let safeUsTradeDay = lastKrxOpenDay - 1;
  while (safeUsTradeDay > 15 && !isUsMarketOpenDecDay(safeYear, safeUsTradeDay)) {
    safeUsTradeDay -= 1;
  }

  const kstCloseDate = new Date(Date.UTC(safeYear, 11, safeUsTradeDay + 1));
  const kstMonth = kstCloseDate.getUTCMonth() + 1;
  const kstDay = kstCloseDate.getUTCDate();
  const kstDow = KO_WEEKDAYS[kstCloseDate.getUTCDay()];
  const pad2 = (n: number) => String(n).padStart(2, '0');

  return {
    taxYear: safeYear,
    safeUsTradeDateIso: `${safeYear}-12-${pad2(safeUsTradeDay)}`,
    safeKstDeadlineLabel: `${kstMonth}월 ${kstDay}일(${kstDow}) 새벽 장 마감 전`,
    nextYearTaxYear: safeYear + 1,
  };
}

export function formatReverseShares(shares: number): string {
  return formatPlainDecimal(shares, 2);
}

export function buildReversePlanShareText(params: {
  plan: ReverseSellPlanResult;
  yearEndCutoff: UsStockYearEndCutoff;
  shareUrl: string;
}): string {
  if (!params?.plan || !params.yearEndCutoff) return '';
  const { plan, yearEndCutoff, shareUrl } = params;
  const isDependentMode = plan.limitMode === 'dependent_100m';
  const limitLabel = isDependentMode ? '배우자·자녀 계좌 (100만 원)' : '내 계좌 (250만 원)';
  let summaryLine: string;
  if (plan.scenario === 'profit_within_limit') {
    const qtyLabel =
      plan.recommendedWholeShares > 0
        ? `최대 ${plan.recommendedWholeShares.toLocaleString('ko-KR')}주 (소수점 ${formatReverseShares(plan.recommendedFractionalShares)}주)`
        : `소수점 ${formatReverseShares(plan.recommendedFractionalShares)}주`;
    summaryLine = isDependentMode
      ? `부양가족 기준(100만 원) 안에서 팔 수 있는 수량: ${qtyLabel}`
      : `세금 0원으로 팔 수 있는 수량: ${qtyLabel}`;
  } else if (plan.scenario === 'loss_offset_needed') {
    const targetPrefix = isDependentMode
      ? '부양가족 기준(100만 원) 맞추려면'
      : '세금 0원 맞추려면';
    const savedSuffix =
      isDependentMode && plan.estimatedTaxSavedKrw <= 0
        ? ''
        : ` (세금 ${formatKrwKorean(plan.estimatedTaxSavedKrw)} 절약)`;
    summaryLine =
      plan.cappedByOwnedShares && plan.ownedShares !== null
        ? isDependentMode && plan.estimatedTaxSavedKrw <= 0
          ? `가진 ${formatReverseShares(plan.ownedShares)}주를 다 팔아도 예상 순차익 ${formatKrwKorean(plan.projectedNetPnlKrw)}`
          : `가진 ${formatReverseShares(plan.ownedShares)}주를 다 팔면 세금 ${formatKrwKorean(plan.estimatedTaxSavedKrw)} 절약 (남는 세금 ${formatKrwKorean(plan.projectedTaxKrw)})`
        : plan.recommendedWholeShares > 0
          ? `${targetPrefix} 최소 ${plan.recommendedWholeShares.toLocaleString('ko-KR')}주 팔기${savedSuffix}`
          : `${targetPrefix} 최소 소수점 ${formatReverseShares(plan.recommendedFractionalShares)}주 팔기${savedSuffix}`;
  } else if (plan.scenario === 'profit_limit_exceeded') {
    summaryLine = `올해 세금 없는 한도(${limitLabel})를 이미 넘어 추가로 팔면 22% 세금이 붙습니다.`;
  } else if (plan.scenario === 'loss_not_needed') {
    summaryLine = `올해 수익이 한도(${limitLabel}) 안쪽이라 세금 때문에 손실 종목을 팔 필요 없습니다.`;
  } else {
    summaryLine = '내 평균 매수가와 지금 주가를 입력해 팔 수량을 확인해 보세요.';
  }

  return [
    `[라운드] 미국주식 세금 0원 매도 수량 계산`,
    `기준: ${limitLabel}`,
    summaryLine,
    `${yearEndCutoff.taxYear}년 세금 반영 마지막 매도일: 한국시간 ${yearEndCutoff.safeKstDeadlineLabel}`,
    typeof shareUrl === 'string' ? shareUrl.trim() : '',
  ].join('\n');
}
