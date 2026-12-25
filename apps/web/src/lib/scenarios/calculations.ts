import {
  calculateSimpleUsStockTax,
  computeUsStockYearEndCutoff,
  DEPENDENT_INCOME_LIMIT_KRW,
  evaluateDependentDeductionWarning,
  US_STOCK_BASIC_DEDUCTION_KRW,
  US_STOCK_TAX_RATE,
} from '../tools/us-stock-tax.js';
import {
  calculateDividendTax,
  EFFECTIVE_NHIS_RATE_2026,
  LTC_RATIO_OF_NHIS_2026,
  NHIS_RATE_2026,
} from '../tools/dividend-tax.js';
import {
  ACCOUNT_PRESETS,
  simulateTaxSavingAccounts,
} from '../tools/tax-saving-accounts.js';

export {
  ACCOUNT_PRESETS,
  calculateDividendTax,
  calculateSimpleUsStockTax,
  computeUsStockYearEndCutoff,
  DEPENDENT_INCOME_LIMIT_KRW,
  EFFECTIVE_NHIS_RATE_2026,
  evaluateDependentDeductionWarning,
  LTC_RATIO_OF_NHIS_2026,
  NHIS_RATE_2026,
  simulateTaxSavingAccounts,
  US_STOCK_BASIC_DEDUCTION_KRW,
  US_STOCK_TAX_RATE,
};

/**
 * Formats KRW precisely in Korean units (`165만 원`, `17만 6,000원`, `1억 2,340만 원`, `0원`).
 */
export function formatKrwPrecise(amountKrw: number): string {
  if (!Number.isFinite(amountKrw)) return '0원';
  const rounded = Math.round(amountKrw);
  if (rounded === 0) return '0원';
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);

  if (abs < 10_000) {
    return `${sign}${abs.toLocaleString('ko-KR')}원`;
  }

  const eok = Math.floor(abs / 100_000_000);
  const remAfterEok = abs % 100_000_000;
  const man = Math.floor(remAfterEok / 10_000);
  const won = remAfterEok % 10_000;

  if (eok > 0) {
    if (man === 0) return `${sign}${eok.toLocaleString('ko-KR')}억 원`;
    return `${sign}${eok.toLocaleString('ko-KR')}억 ${man.toLocaleString('ko-KR')}만 원`;
  }
  if (won === 0) {
    return `${sign}${man.toLocaleString('ko-KR')}만 원`;
  }
  return `${sign}${man.toLocaleString('ko-KR')}만 ${won.toLocaleString('ko-KR')}원`;
}

export function formatManApprox(amountKrw: number): string {
  if (!Number.isFinite(amountKrw)) return '0원';
  const roundedMan = Math.round(amountKrw / 10_000) * 10_000;
  return formatKrwPrecise(roundedMan);
}

export interface PurchaseTranche {
  readonly priceUsd: number;
  readonly shares: number;
}

export interface FifoVsMovingAverageResult {
  readonly totalShares: number;
  readonly totalCostKrw: number;
  readonly averagePriceUsd: number;
  readonly partialSellProceedsKrw: number;
  readonly fifoPartialCostKrw: number;
  readonly fifoPartialGainKrw: number;
  readonly fifoPartialTaxKrw: number;
  readonly movingAvgPartialCostKrw: number;
  readonly movingAvgPartialGainKrw: number;
  readonly movingAvgPartialTaxKrw: number;
  readonly partialYearTaxDiffKrw: number;
  readonly fullSaleGainKrw: number;
  readonly fullSaleTaxKrw: number;
}

export function computeFifoVsMovingAverageCase(params: {
  usdKrwRate: number;
  tranches: readonly PurchaseTranche[];
  sellPriceUsd: number;
  sellShares: number;
}): FifoVsMovingAverageResult {
  const { usdKrwRate, tranches, sellPriceUsd, sellShares } = params;
  const totalShares = tranches.reduce((sum, t) => sum + t.shares, 0);
  const totalCostUsd = tranches.reduce((sum, t) => sum + t.priceUsd * t.shares, 0);
  const averagePriceUsd = totalShares > 0 ? totalCostUsd / totalShares : 0;
  const totalCostKrw = Math.round(totalCostUsd * usdKrwRate);

  const partialSellProceedsKrw = Math.round(sellPriceUsd * sellShares * usdKrwRate);

  let remainingToSell = sellShares;
  let fifoCostUsd = 0;
  for (const tranche of tranches) {
    if (remainingToSell <= 0) break;
    const take = Math.min(remainingToSell, tranche.shares);
    fifoCostUsd += take * tranche.priceUsd;
    remainingToSell -= take;
  }
  const fifoPartialCostKrw = Math.round(fifoCostUsd * usdKrwRate);
  const fifoPartialGainKrw = Math.max(0, partialSellProceedsKrw - fifoPartialCostKrw);
  const fifoPartialTaxKrw = calculateSimpleUsStockTax({
    grossGainKrw: fifoPartialGainKrw,
    harvestableLossKrw: 0,
    enableTlh: false,
    enableTwoYearSplit: false,
    enableSpouseGift: false,
  }).naiveTaxKrw;

  const movingAvgPartialCostKrw = Math.round(averagePriceUsd * sellShares * usdKrwRate);
  const movingAvgPartialGainKrw = Math.max(0, partialSellProceedsKrw - movingAvgPartialCostKrw);
  const movingAvgPartialTaxKrw = calculateSimpleUsStockTax({
    grossGainKrw: movingAvgPartialGainKrw,
    harvestableLossKrw: 0,
    enableTlh: false,
    enableTwoYearSplit: false,
    enableSpouseGift: false,
  }).naiveTaxKrw;

  const fullSaleProceedsKrw = Math.round(sellPriceUsd * totalShares * usdKrwRate);
  const fullSaleGainKrw = Math.max(0, fullSaleProceedsKrw - totalCostKrw);
  const fullSaleTaxKrw = calculateSimpleUsStockTax({
    grossGainKrw: fullSaleGainKrw,
    harvestableLossKrw: 0,
    enableTlh: false,
    enableTwoYearSplit: false,
    enableSpouseGift: false,
  }).naiveTaxKrw;

  return {
    totalShares,
    totalCostKrw,
    averagePriceUsd,
    partialSellProceedsKrw,
    fifoPartialCostKrw,
    fifoPartialGainKrw,
    fifoPartialTaxKrw,
    movingAvgPartialCostKrw,
    movingAvgPartialGainKrw,
    movingAvgPartialTaxKrw,
    partialYearTaxDiffKrw: fifoPartialTaxKrw - movingAvgPartialTaxKrw,
    fullSaleGainKrw,
    fullSaleTaxKrw,
  };
}

export const DEPENDENT_BASIC_DEDUCTION_KRW = 1_500_000;

export function computeChildTaxCreditNationalKrw(childCount: number): number {
  const safeCount = Math.max(0, Math.floor(childCount));
  if (safeCount === 0) return 0;
  if (safeCount === 1) return 250_000;
  if (safeCount === 2) return 550_000;
  return 550_000 + (safeCount - 2) * 400_000;
}

export interface DependentTrapLossResult {
  readonly netGainKrw: number;
  readonly cgtPayableKrw: number;
  readonly exceedsDependentLimit: boolean;
  readonly excessOver1mKrw: number;
  readonly marginalCgtSavedOver1mKrw: number;
  readonly basicDeductionTaxLossKrw: number;
  readonly childCreditTaxLossKrw: number;
  readonly totalMinYearEndLossKrw: number;
  readonly netHouseholdLossKrw: number;
  readonly requiredLossHarvestKrw: number;
}

export function computeDependentTrapLoss(params: {
  realizedGainKrw: number;
  harvestableLossKrw: number;
  parentMarginalNationalRatePct: number;
  childCount: number;
}): DependentTrapLossResult {
  const netGainKrw = Math.max(0, Math.round(params.realizedGainKrw - params.harvestableLossKrw));
  const cgtPayableKrw = calculateSimpleUsStockTax({
    grossGainKrw: netGainKrw,
    harvestableLossKrw: 0,
    enableTlh: false,
    enableTwoYearSplit: false,
    enableSpouseGift: false,
  }).naiveTaxKrw;
  const warning = evaluateDependentDeductionWarning(netGainKrw);
  const exceedsDependentLimit = warning.level !== 'none';
  const combinedMarginalRate = (params.parentMarginalNationalRatePct / 100) * 1.1;

  const basicDeductionTaxLossKrw = exceedsDependentLimit
    ? Math.round(DEPENDENT_BASIC_DEDUCTION_KRW * combinedMarginalRate)
    : 0;
  const childCreditTaxLossKrw = exceedsDependentLimit
    ? Math.max(
        0,
        computeChildTaxCreditNationalKrw(params.childCount) -
          computeChildTaxCreditNationalKrw(Math.max(0, params.childCount - 1)),
      )
    : 0;
  const totalMinYearEndLossKrw = basicDeductionTaxLossKrw + childCreditTaxLossKrw;
  const netHouseholdLossKrw = totalMinYearEndLossKrw - warning.marginalTaxSavedOver100mKrw;

  return {
    netGainKrw,
    cgtPayableKrw,
    exceedsDependentLimit,
    excessOver1mKrw: warning.excessOverDependentLimitKrw,
    marginalCgtSavedOver1mKrw: warning.marginalTaxSavedOver100mKrw,
    basicDeductionTaxLossKrw,
    childCreditTaxLossKrw,
    totalMinYearEndLossKrw,
    netHouseholdLossKrw,
    requiredLossHarvestKrw: Math.max(0, netGainKrw - DEPENDENT_INCOME_LIMIT_KRW),
  };
}

export interface EtfAccumulationResult {
  readonly totalPrincipalKrw: number;
  readonly grossEndingBalanceKrw: number;
  readonly netEndingBalanceKrw: number;
  readonly cumulativeFeeDragKrw: number;
}

export function simulateEtfRealCostAccumulation(params: {
  monthlyContributionKrw: number;
  horizonYears: number;
  grossAnnualReturnPct: number;
  annualExpenseRatioPct: number;
}): EtfAccumulationResult {
  const months = Math.max(1, Math.round(params.horizonYears * 12));
  const totalPrincipalKrw = Math.round(params.monthlyContributionKrw * months);
  const grossMonthly = Math.pow(1 + params.grossAnnualReturnPct / 100, 1 / 12) - 1;
  const netAnnualPct = Math.max(0, params.grossAnnualReturnPct - params.annualExpenseRatioPct);
  const netMonthly = Math.pow(1 + netAnnualPct / 100, 1 / 12) - 1;

  let grossVal = 0;
  let netVal = 0;
  for (let m = 0; m < months; m += 1) {
    grossVal = (grossVal + params.monthlyContributionKrw) * (1 + grossMonthly);
    netVal = (netVal + params.monthlyContributionKrw) * (1 + netMonthly);
  }

  const grossEndingBalanceKrw = Math.round(grossVal);
  const netEndingBalanceKrw = Math.round(netVal);
  return {
    totalPrincipalKrw,
    grossEndingBalanceKrw,
    netEndingBalanceKrw,
    cumulativeFeeDragKrw: Math.max(0, grossEndingBalanceKrw - netEndingBalanceKrw),
  };
}

export interface ProductiveIsaAllocationResult {
  readonly annualInvestKrw: number;
  readonly existingIsaUsAllocationKrw: number;
  readonly productiveIsaDomesticAllocationKrw: number;
  readonly youthIncomeDeductionKrw: number;
  readonly annualIncomeDeductionRefundKrw: number;
  readonly maxYouthIncomeDeductionKrw: number;
  readonly maxYouthAnnualRefundKrw: number;
  readonly fiveYearDomesticDividendKrw: number;
  readonly generalAccountDomesticTaxKrw: number;
  readonly existingIsaExcessDomesticTaxKrw: number;
  readonly productiveIsaDomesticTaxKrw: 0;
}

export function computeProductiveIsaAllocation(params: {
  annualInvestKrw: number;
  usTargetPct: number;
  isYouthEligible: boolean;
  marginalCombinedTaxRatePct: number;
  domesticDividendYieldPct: number;
  horizonYears?: number;
}): ProductiveIsaAllocationResult {
  const horizonYears = params.horizonYears ?? 5;
  const safeAnnual = Math.max(0, Math.round(params.annualInvestKrw));
  const usRatio = Math.min(1, Math.max(0, params.usTargetPct / 100));
  const existingIsaUsAllocationKrw = Math.min(20_000_000, Math.round(safeAnnual * usRatio));
  const productiveIsaDomesticAllocationKrw = Math.min(
    20_000_000,
    Math.max(0, safeAnnual - existingIsaUsAllocationKrw),
  );

  const youthIncomeDeductionKrw = params.isYouthEligible
    ? Math.min(2_000_000, Math.round(productiveIsaDomesticAllocationKrw * 0.1))
    : 0;
  const annualIncomeDeductionRefundKrw = Math.round(
    youthIncomeDeductionKrw * (params.marginalCombinedTaxRatePct / 100),
  );

  const maxYouthIncomeDeductionKrw = params.isYouthEligible
    ? Math.min(2_000_000, Math.round(Math.min(20_000_000, safeAnnual) * 0.1))
    : 0;
  const maxYouthAnnualRefundKrw = Math.round(
    maxYouthIncomeDeductionKrw * (params.marginalCombinedTaxRatePct / 100),
  );

  // Simple cumulative annual dividend on growing domestic principal (Year 1..N)
  let fiveYearDomesticDividendKrw = 0;
  for (let y = 1; y <= horizonYears; y += 1) {
    fiveYearDomesticDividendKrw += Math.round(
      productiveIsaDomesticAllocationKrw * y * (params.domesticDividendYieldPct / 100),
    );
  }
  const generalAccountDomesticTaxKrw = Math.round(fiveYearDomesticDividendKrw * 0.154);
  const existingIsaExcessDomesticTaxKrw = Math.round(
    Math.max(0, fiveYearDomesticDividendKrw - 2_000_000) * 0.099,
  );

  return {
    annualInvestKrw: safeAnnual,
    existingIsaUsAllocationKrw,
    productiveIsaDomesticAllocationKrw,
    youthIncomeDeductionKrw,
    annualIncomeDeductionRefundKrw,
    maxYouthIncomeDeductionKrw,
    maxYouthAnnualRefundKrw,
    fiveYearDomesticDividendKrw,
    generalAccountDomesticTaxKrw,
    existingIsaExcessDomesticTaxKrw,
    productiveIsaDomesticTaxKrw: 0,
  };
}
