import type { InteractiveHubId } from '../seo/internal-links.js';
import { calculateDependent1mCheck, normalizeDependent1mCheckInput, parseDependent1mCheckQuery } from './dependent-1m-check.js';
import { calculateDividendTax, DIVIDEND_PRESETS, normalizeDividendTaxInput, parseDividendTaxQuery } from './dividend-tax.js';
import { formatKrwKorean } from './format-krw.js';
import { calculateProductiveIsa, normalizeProductiveIsaInput, parseProductiveIsaQuery } from './productive-isa.js';
import {
  ACCOUNT_PRESETS,
  simulateTaxSavingAccounts,
  type AccountPresetId,
  type AccountStrategyCode,
  type SalaryBracket,
  type WithdrawalMode,
} from './tax-saving-accounts.js';
import { parseBoolFlag, parseBoundedInt, parseEnumParam } from './url-state.js';
import { calculateUsEtfRealCost, normalizeUsEtfRealCostInput, parseUsEtfRealCostQuery } from './us-etf-real-cost.js';
import {
  calculateReverseSellPlan,
  calculateSimpleUsStockTax,
  DEFAULT_USD_KRW_RATE,
  DEPENDENT_INCOME_LIMIT_KRW,
  US_STOCK_BASIC_DEDUCTION_KRW,
  type ReverseLimitMode,
} from './us-stock-tax.js';

/**
 * Pure SSR instant-verdict engine for all 6 tax & investment calculators.
 * Never import this module from client `.tsx` islands or browser scripts (0 KB client JS).
 */

export type InstantVerdictToolId = Exclude<InteractiveHubId, 'investor-life'>;
export type InstantVerdictTone = 'benefit' | 'pressure' | 'default';

export interface InstantVerdictResult {
  text: string;
  tone: InstantVerdictTone;
}

export type UsStockTaxMode = 'simple' | 'precision' | 'reverse';
export type UsStockReverseIntent = 'profit_cap' | 'loss_offset';

export interface UsStockTaxPresetInput {
  mode?: UsStockTaxMode;
  limitMode?: ReverseLimitMode;
  reverseIntent?: UsStockReverseIntent;
  realizedMan?: number;
  buyPriceUsd?: number;
  currentPriceUsd?: number;
  grossGainMan?: number;
  harvestableLossMan?: number;
  enableTlh?: boolean;
  enableTwoYearSplit?: boolean;
  enableSpouseGift?: boolean;
}

export interface TaxSavingAccountsPresetInput {
  presetId?: AccountPresetId;
  salaryBracket?: SalaryBracket;
  monthlyMan?: number;
  horizonYears?: number;
  selectedStrategy?: AccountStrategyCode;
  withdrawalMode?: WithdrawalMode;
}

const MAX_US_STOCK_MAN = 200_000;
const MAX_USD_PRICE = 100_000;
const MIN_MONTHLY_MAN = 10;
const MAX_MONTHLY_MAN = 500;
const MIN_HORIZON_YEARS = 3;
const MAX_HORIZON_YEARS = 30;
const DIVIDEND_EXPLICIT_INPUT_KEYS = ['kr', 'us', 'int', 'other', 'ns', 'gu', 'hp'] as const;

const verdict = (text: string, tone: InstantVerdictTone): InstantVerdictResult => ({ text, tone });

function parseBoundedUsdParam(raw: string | null): number | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^\d{1,6}(?:\.\d{1,2})?$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.min(MAX_USD_PRICE, Math.max(1, Math.round(parsed * 100) / 100));
}

/** Parses safe, clamped preset query params for `/tools/us-stock-tax` (null on scorecard links). */
export function parseUsStockTaxPresetQuery(searchParams: URLSearchParams): UsStockTaxPresetInput | null {
  if (!searchParams) return null;
  const out: UsStockTaxPresetInput = {};
  const mode = parseEnumParam<UsStockTaxMode>(searchParams.get('mode'), ['simple', 'precision', 'reverse']);
  if (mode) out.mode = mode;
  const limitMode = parseEnumParam<ReverseLimitMode>(searchParams.get('limit'), ['basic_250m', 'dependent_100m']);
  if (limitMode) out.limitMode = limitMode;
  const reverseIntent = parseEnumParam<UsStockReverseIntent>(searchParams.get('intent'), ['profit_cap', 'loss_offset']);
  if (reverseIntent) out.reverseIntent = reverseIntent;
  const realizedMan = parseBoundedInt(searchParams.get('realized'), 0, MAX_US_STOCK_MAN);
  if (realizedMan !== undefined) out.realizedMan = realizedMan;
  const buyPriceUsd = parseBoundedUsdParam(searchParams.get('buy'));
  if (buyPriceUsd !== undefined) out.buyPriceUsd = buyPriceUsd;
  const currentPriceUsd = parseBoundedUsdParam(searchParams.get('cur'));
  if (currentPriceUsd !== undefined) out.currentPriceUsd = currentPriceUsd;
  const grossGainMan = parseBoundedInt(searchParams.get('gain'), 0, MAX_US_STOCK_MAN);
  if (grossGainMan !== undefined) out.grossGainMan = grossGainMan;
  const harvestableLossMan = parseBoundedInt(searchParams.get('loss'), 0, MAX_US_STOCK_MAN);
  if (harvestableLossMan !== undefined) out.harvestableLossMan = harvestableLossMan;
  const enableTlh = parseBoolFlag(searchParams.get('tlh'));
  if (enableTlh !== undefined) out.enableTlh = enableTlh;
  const enableTwoYearSplit = parseBoolFlag(searchParams.get('split'));
  if (enableTwoYearSplit !== undefined) out.enableTwoYearSplit = enableTwoYearSplit;
  const enableSpouseGift = parseBoolFlag(searchParams.get('gift'));
  if (enableSpouseGift !== undefined) out.enableSpouseGift = enableSpouseGift;
  return Object.keys(out).length > 0 ? out : null;
}

/** Parses safe, clamped preset query params for `/tools/tax-saving-accounts` (10만 원 monthly snap). */
export function parseTaxSavingAccountsPresetQuery(
  searchParams: URLSearchParams,
): TaxSavingAccountsPresetInput | null {
  if (!searchParams) return null;
  const out: TaxSavingAccountsPresetInput = {};
  const presetId = parseEnumParam<AccountPresetId>(searchParams.get('preset'), ['sp500', 'nasdaq100', 'us_dividend']);
  if (presetId) out.presetId = presetId;
  const salaryBracket = parseEnumParam<SalaryBracket>(searchParams.get('bracket'), ['under_50m', 'band_50m_55m', 'over_55m']);
  if (salaryBracket) out.salaryBracket = salaryBracket;
  const rawMonthly = parseBoundedInt(searchParams.get('monthly'), MIN_MONTHLY_MAN, MAX_MONTHLY_MAN);
  if (rawMonthly !== undefined) {
    out.monthlyMan = Math.min(MAX_MONTHLY_MAN, Math.max(MIN_MONTHLY_MAN, Math.round(rawMonthly / 10) * 10));
  }
  const horizonYears = parseBoundedInt(searchParams.get('years'), MIN_HORIZON_YEARS, MAX_HORIZON_YEARS);
  if (horizonYears !== undefined) out.horizonYears = horizonYears;
  const selectedStrategy = parseEnumParam<AccountStrategyCode>(searchParams.get('strategy'), ['direct_only', 'isa_only', 'pension_only', 'combo_optimal']);
  if (selectedStrategy) out.selectedStrategy = selectedStrategy;
  const withdrawalMode = parseEnumParam<WithdrawalMode>(searchParams.get('withdraw'), ['pension_55', 'early_cancel']);
  if (withdrawalMode) out.withdrawalMode = withdrawalMode;
  return Object.keys(out).length > 0 ? out : null;
}

function formatSharesCount(whole: number, fractional: number): string {
  return whole > 0 ? `${whole.toLocaleString('ko-KR')}주` : `${fractional}주`;
}

function computeUsStockTaxVerdict(sp: URLSearchParams): InstantVerdictResult | null {
  const p = parseUsStockTaxPresetQuery(sp);
  if (!p || p.mode === 'precision') return null;

  if (p.mode === 'reverse') {
    const limitMode: ReverseLimitMode = p.limitMode ?? 'basic_250m';
    const isDependent = limitMode === 'dependent_100m';
    const limitLabel = isDependent ? '부양가족 100만 한도' : '연 250만 비과세';
    const targetLimitKrw = isDependent ? DEPENDENT_INCOME_LIMIT_KRW : US_STOCK_BASIC_DEDUCTION_KRW;
    const realizedNetPnlKrw = (p.realizedMan ?? 0) * 10_000;

    if (p.buyPriceUsd && p.currentPriceUsd && p.buyPriceUsd !== p.currentPriceUsd) {
      const rev = calculateReverseSellPlan({
        realizedNetPnlKrw,
        limitMode,
        buyPriceUsd: p.buyPriceUsd,
        currentPriceUsd: p.currentPriceUsd,
        usdKrwRate: DEFAULT_USD_KRW_RATE,
      });
      if (rev.scenario === 'profit_within_limit') {
        const shares = formatSharesCount(rev.recommendedWholeShares, rev.recommendedFractionalShares);
        return verdict(`${isDependent ? '100만 한도 최대' : '비과세 최대'} ${shares}`, 'benefit');
      }
      if (rev.scenario === 'loss_offset_needed') {
        const shares = formatSharesCount(rev.recommendedWholeShares, rev.recommendedFractionalShares);
        return verdict(`손절 필요 ${shares} · ${formatKrwKorean(rev.excessGainKrw)} 초과`, 'pressure');
      }
      if (rev.scenario === 'profit_limit_exceeded') {
        return verdict(`${limitLabel} ${formatKrwKorean(rev.excessGainKrw)} 초과 · 손실 상계 필요`, 'pressure');
      }
      if (rev.scenario === 'loss_not_needed') {
        return verdict(`${limitLabel} 여유 ${formatKrwKorean(rev.remainingAllowanceKrw)} · 손절 불필요`, 'benefit');
      }
    }

    if (realizedNetPnlKrw > targetLimitKrw) {
      return verdict(`${limitLabel} ${formatKrwKorean(realizedNetPnlKrw - targetLimitKrw)} 초과 · 손실 상계 필요`, 'pressure');
    }
    if (realizedNetPnlKrw > 0) {
      return verdict(`${limitLabel} 여유 ${formatKrwKorean(targetLimitKrw - realizedNetPnlKrw)}`, 'benefit');
    }
    return verdict(isDependent ? '부양가족 100만 원 한도 기준' : '연 250만 원 비과세 한도 기준', 'default');
  }

  const r = calculateSimpleUsStockTax({
    grossGainKrw: (p.grossGainMan ?? 1_000) * 10_000,
    harvestableLossKrw: (p.harvestableLossMan ?? 500) * 10_000,
    enableTlh: p.enableTlh ?? false,
    enableTwoYearSplit: p.enableTwoYearSplit ?? false,
    enableSpouseGift: p.enableSpouseGift ?? false,
  });
  if (r.taxSavedKrw > 0) {
    const suffix = r.requiresOneYearHold ? ' (증여 1년 보유)' : '';
    return verdict(`예상 양도세 ${formatKrwKorean(r.finalOptimizedTaxKrw)} · ${formatKrwKorean(r.taxSavedKrw)} 절세${suffix}`, 'benefit');
  }
  return r.finalOptimizedTaxKrw === 0
    ? verdict('예상 양도세 0원 · 비과세 구간', 'benefit')
    : verdict(`예상 양도세 ${formatKrwKorean(r.finalOptimizedTaxKrw)}`, 'default');
}

function computeTaxSavingAccountsVerdict(sp: URLSearchParams): InstantVerdictResult | null {
  const p = parseTaxSavingAccountsPresetQuery(sp);
  if (!p) return null;

  const preset = ACCOUNT_PRESETS.find((x) => x.id === (p.presetId ?? 'sp500')) ?? ACCOUNT_PRESETS[0]!;
  const withdrawalMode: WithdrawalMode = p.withdrawalMode ?? 'pension_55';
  const selectedStrategy: AccountStrategyCode = p.selectedStrategy ?? 'combo_optimal';
  const r = simulateTaxSavingAccounts({
    salaryBracket: p.salaryBracket ?? 'under_50m',
    monthlyContributionKrw: (p.monthlyMan ?? Math.round(preset.monthlyContributionKrw / 10_000)) * 10_000,
    horizonYears: p.horizonYears ?? preset.horizonYears,
    annualPriceReturnPct: preset.annualPriceReturnPct,
    annualDividendYieldPct: preset.annualDividendYieldPct,
    withdrawalMode,
    reinvestTaxCredit: true,
    enableIsaToPensionTransfer: true,
    selectedStrategy,
  });

  const diff = r.selectedResult.vsDirectAdvantageKrw;
  const netLabel = formatKrwKorean(r.selectedResult.netAfterTaxKrw);
  const isEarlyCancelPension =
    withdrawalMode === 'early_cancel' &&
    (selectedStrategy === 'pension_only' || selectedStrategy === 'combo_optimal');

  if (selectedStrategy === 'direct_only' && r.bestStrategy.vsDirectAdvantageKrw > 0) {
    return verdict(`${r.selectedResult.label} · 세후 ${netLabel} (절세 조합 +${formatKrwKorean(r.bestStrategy.vsDirectAdvantageKrw)})`, 'default');
  }
  if (diff === 0) return verdict(`${r.selectedResult.label} · 세후 ${netLabel}`, 'default');
  if (diff < 0) {
    return verdict(`${r.selectedResult.label}${isEarlyCancelPension ? ' 중도해지' : ''} · 직투 대비 -${formatKrwKorean(Math.abs(diff))}`, 'pressure');
  }
  if (isEarlyCancelPension) {
    return verdict(`${r.selectedResult.label} 중도해지 · 직투 대비 +${formatKrwKorean(diff)}`, 'default');
  }
  return verdict(`${r.selectedResult.label} · 직투 대비 +${formatKrwKorean(diff)} (세후 ${netLabel})`, 'benefit');
}

function computeDividendTaxVerdict(sp: URLSearchParams): InstantVerdictResult | null {
  if (
    sp.get('sh') === '1' &&
    sp.has('ct') &&
    sp.has('br') &&
    !DIVIDEND_EXPLICIT_INPUT_KEYS.some((k) => Boolean(sp.get(k)?.trim()))
  ) {
    return null;
  }
  const p = parseDividendTaxQuery(sp);
  if (!p) return null;

  const r = calculateDividendTax(normalizeDividendTaxInput({ ...DIVIDEND_PRESETS[2]!.input, ...p }));
  if (r.totalFinancialIncomeKrw === 0) return verdict('세후 월 0원 · 금융소득 0원', 'default');

  const monthlyNet = formatKrwKorean(r.monthlyNetAfterAllKrw);
  if (r.nhisImpact.losesDependentStatus) {
    return verdict(`세후 월 ${monthlyNet} · 피부양자 탈락 위험 (건보 연 ${formatKrwKorean(r.nhisImpact.annualTotalNhisKrw)})`, 'pressure');
  }
  if (r.comprehensiveTaxTriggered) {
    const extraAnnualKrw = r.additionalTotalTaxKrw + r.nhisImpact.annualTotalNhisKrw;
    return extraAnnualKrw > 0
      ? verdict(`세후 월 ${monthlyNet} · 종합과세 대상 (추가 연 ${formatKrwKorean(extraAnnualKrw)})`, 'pressure')
      : verdict(`세후 월 ${monthlyNet} · 종합과세 대상`, 'default');
  }
  if (r.nhisImpact.annualTotalNhisKrw > 0) {
    return verdict(`세후 월 ${monthlyNet} · 분리과세 종결 · 건보 연 ${formatKrwKorean(r.nhisImpact.annualTotalNhisKrw)}`, 'pressure');
  }
  if (r.nhisImpact.status === 'dependent' && r.nhisImpact.crossed10mCliff) {
    return verdict(`세후 월 ${monthlyNet} · 분리과세 종결 (고재산 피부양자 1,000만 초과)`, 'default');
  }
  return verdict(`세후 월 ${monthlyNet} · 분리과세 종결`, 'benefit');
}

function computeUsEtfRealCostVerdict(sp: URLSearchParams): InstantVerdictResult | null {
  const p = parseUsEtfRealCostQuery(sp);
  if (!p) return null;

  const r = calculateUsEtfRealCost(normalizeUsEtfRealCostInput(p));
  const prefix = `${r.selectedRow.name} 실부담 ${r.selectedRow.realCostPct.toFixed(3)}%`;
  if (r.accountAdvantageKrw > 0) {
    return verdict(`${prefix} · 절세계좌 +${formatKrwKorean(r.accountAdvantageKrw)}`, 'benefit');
  }
  return verdict(`${prefix} · ${r.input.horizonYears}년 비용 ${formatKrwKorean(r.selectedRow.cumulativeRealFeeDragKrw)}`, 'default');
}

function computeProductiveIsaVerdict(sp: URLSearchParams): InstantVerdictResult | null {
  const p = parseProductiveIsaQuery(sp);
  if (!p) return null;

  const r = calculateProductiveIsa(normalizeProductiveIsaInput(p));
  if (!r.eligibility.eligibleForProductiveIsa) {
    return verdict(`${r.eligibility.tierLabel} · 연금저축·일반계좌 검토`, 'pressure');
  }
  if (r.input.usEtfSharePct === 100) {
    return verdict(`${r.eligibility.tierLabel} · 미국 ETF 100%는 기존 ISA 유지`, 'default');
  }
  if (r.advantageVsSingleIsaKrw > 0) {
    return verdict(`${r.eligibility.tierLabel} · ${r.input.years}년 기존 ISA 대비 +${formatKrwKorean(r.advantageVsSingleIsaKrw)}`, 'benefit');
  }
  return verdict(`${r.eligibility.tierLabel} · 기존 ISA 한도 내 (총 3억 한도 확보)`, 'default');
}

function computeDependent1mCheckVerdict(sp: URLSearchParams): InstantVerdictResult | null {
  const p = parseDependent1mCheckQuery(sp);
  if (!p) return null;

  const r = calculateDependent1mCheck(normalizeDependent1mCheckInput(p));
  if (r.isDisqualified) {
    const lossText = formatKrwKorean(r.totalConfirmedYearEndLossKrw);
    if (r.canFixWithTlh && r.additionalTlhNeededKrw !== null && r.additionalTlhNeededKrw > 0) {
      return verdict(`기본공제 탈락 · 추가 세부담 ${lossText} (손실 ${formatKrwKorean(r.additionalTlhNeededKrw)} 상계 시 유지)`, 'pressure');
    }
    return verdict(`기본공제 탈락 · 추가 세부담 ${lossText} (손익통산 복구 불가)`, 'pressure');
  }
  if (r.headroomTo1mKrw === 0) {
    return verdict('기본공제 유지 · 100만 원 한도 도달 (추가 여유 0원)', 'benefit');
  }
  return verdict(`기본공제 유지 · 100만 한도 여유 ${formatKrwKorean(r.headroomTo1mKrw)}`, 'benefit');
}

/**
 * Computes a verified 1-line SSR instant verdict for any of the 6 calculators
 * directly from the calculator's pure calculation engine.
 */
export function computeInstantVerdict(
  toolId: InstantVerdictToolId,
  searchParams: URLSearchParams | null | undefined,
): InstantVerdictResult | null {
  if (!searchParams) return null;
  switch (toolId) {
    case 'us-stock-tax':
      return computeUsStockTaxVerdict(searchParams);
    case 'tax-saving-accounts':
      return computeTaxSavingAccountsVerdict(searchParams);
    case 'dividend-tax':
      return computeDividendTaxVerdict(searchParams);
    case 'us-etf-real-cost':
      return computeUsEtfRealCostVerdict(searchParams);
    case 'productive-isa':
      return computeProductiveIsaVerdict(searchParams);
    case 'dependent-1m-check':
      return computeDependent1mCheckVerdict(searchParams);
    default:
      return null;
  }
}
