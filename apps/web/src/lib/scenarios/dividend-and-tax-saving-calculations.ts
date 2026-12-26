import {
  calculateSimpleUsStockTax, computeUsStockYearEndCutoff, REVERSE_ROUNDTRIP_FEE_RATE,
  SPOUSE_GIFT_10Y_LIMIT_KRW, type UsStockYearEndCutoff,
} from '../tools/us-stock-tax.js';
import {
  ISA_CYCLE_YEARS, ISA_PENSION_TRANSFER_CREDIT_RATE_BASE,
  ISA_PENSION_TRANSFER_MAX_CREDIT_BASE_KRW, ISA_PENSION_TRANSFER_MAX_KRW,
  PENSION_CREDIT_ANNUAL_LIMIT_KRW, PENSION_EARLY_CANCEL_TAX_RATE,
  SALARY_BRACKET_RULES, simulateTaxSavingAccounts,
} from '../tools/tax-saving-accounts.js';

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
  const productiveIsaDomesticAllocationKrw = Math.min(20_000_000, Math.max(0, safeAnnual - existingIsaUsAllocationKrw));

  const youthIncomeDeductionKrw = params.isYouthEligible
    ? Math.min(2_000_000, Math.round(productiveIsaDomesticAllocationKrw * 0.1))
    : 0;
  const annualIncomeDeductionRefundKrw = Math.round(youthIncomeDeductionKrw * (params.marginalCombinedTaxRatePct / 100));
  const maxYouthIncomeDeductionKrw = params.isYouthEligible
    ? Math.min(2_000_000, Math.round(Math.min(20_000_000, safeAnnual) * 0.1))
    : 0;
  const maxYouthAnnualRefundKrw = Math.round(maxYouthIncomeDeductionKrw * (params.marginalCombinedTaxRatePct / 100));

  // Simple cumulative annual dividend on growing domestic principal (Year 1..N)
  let fiveYearDomesticDividendKrw = 0;
  for (let y = 1; y <= horizonYears; y += 1) {
    fiveYearDomesticDividendKrw += Math.round(productiveIsaDomesticAllocationKrw * y * (params.domesticDividendYieldPct / 100));
  }
  const generalAccountDomesticTaxKrw = Math.round(fiveYearDomesticDividendKrw * 0.154);
  const existingIsaExcessDomesticTaxKrw = Math.round(Math.max(0, fiveYearDomesticDividendKrw - 2_000_000) * 0.099);

  return {
    annualInvestKrw: safeAnnual, existingIsaUsAllocationKrw, productiveIsaDomesticAllocationKrw,
    youthIncomeDeductionKrw, annualIncomeDeductionRefundKrw,
    maxYouthIncomeDeductionKrw, maxYouthAnnualRefundKrw,
    fiveYearDomesticDividendKrw, generalAccountDomesticTaxKrw, existingIsaExcessDomesticTaxKrw,
    productiveIsaDomesticTaxKrw: 0,
  };
}

export interface Pension600Irp300RefundResult {
  readonly pensionOnlyContributionKrw: number;
  readonly irpAdditionalContributionKrw: number;
  readonly totalCreditContributionKrw: number;
  readonly pensionOnlyRefundUnder55mKrw: number;
  readonly pensionOnlyRefundOver55mKrw: number;
  readonly fullRefundUnder55mKrw: number;
  readonly fullRefundOver55mKrw: number;
  readonly irpExtraRefundUnder55mKrw: number;
  readonly irpExtraRefundOver55mKrw: number;
  readonly bracketRefundGapKrw: number;
  readonly earlyCancelTaxOnPrincipalKrw: number;
  readonly over55mEarlyCancelNetPrincipalLossKrw: number;
  readonly horizonYears: number;
  readonly simUnder55mPension55NetKrw: number;
  readonly simUnder55mEarlyCancelNetKrw: number;
  readonly simOver55mPension55NetKrw: number;
  readonly simOver55mEarlyCancelNetKrw: number;
  readonly simOver55mDirectNetKrw: number;
  readonly simUnder55mCumulativeRefundKrw: number;
  readonly simOver55mCumulativeRefundKrw: number;
  readonly simOver55mEarlyCancelPenaltyGapKrw: number;
}

export function computePension600Irp300RefundCase(params?: {
  horizonYears?: number;
  annualPriceReturnPct?: number;
  annualDividendYieldPct?: number;
}): Pension600Irp300RefundResult {
  const horizonYears = params?.horizonYears ?? 15;
  const annualPriceReturnPct = params?.annualPriceReturnPct ?? 7.5;
  const annualDividendYieldPct = params?.annualDividendYieldPct ?? 1.3;

  const pensionOnlyContributionKrw = 6_000_000;
  const totalCreditContributionKrw = PENSION_CREDIT_ANNUAL_LIMIT_KRW;
  const irpAdditionalContributionKrw = totalCreditContributionKrw - pensionOnlyContributionKrw;

  const under55Rate = SALARY_BRACKET_RULES.band_50m_55m.pensionCreditRate;
  const over55Rate = SALARY_BRACKET_RULES.over_55m.pensionCreditRate;

  const pensionOnlyRefundUnder55mKrw = Math.round(pensionOnlyContributionKrw * under55Rate);
  const pensionOnlyRefundOver55mKrw = Math.round(pensionOnlyContributionKrw * over55Rate);
  const fullRefundUnder55mKrw = Math.round(totalCreditContributionKrw * under55Rate);
  const fullRefundOver55mKrw = Math.round(totalCreditContributionKrw * over55Rate);
  const irpExtraRefundUnder55mKrw = fullRefundUnder55mKrw - pensionOnlyRefundUnder55mKrw;
  const irpExtraRefundOver55mKrw = fullRefundOver55mKrw - pensionOnlyRefundOver55mKrw;
  const bracketRefundGapKrw = fullRefundUnder55mKrw - fullRefundOver55mKrw;
  const earlyCancelTaxOnPrincipalKrw = Math.round(totalCreditContributionKrw * PENSION_EARLY_CANCEL_TAX_RATE);
  const over55mEarlyCancelNetPrincipalLossKrw = Math.max(0, earlyCancelTaxOnPrincipalKrw - fullRefundOver55mKrw);

  // Exact 900만/yr contribution (월 75만 원) through simulateTaxSavingAccounts engine
  const baseSimInput = {
    monthlyContributionKrw: Math.round(totalCreditContributionKrw / 12), horizonYears,
    annualPriceReturnPct, annualDividendYieldPct, reinvestTaxCredit: true,
    enableIsaToPensionTransfer: false, selectedStrategy: 'pension_only' as const,
  };
  const under55Pension55 = simulateTaxSavingAccounts({ ...baseSimInput, salaryBracket: 'band_50m_55m', withdrawalMode: 'pension_55' });
  const under55EarlyCancel = simulateTaxSavingAccounts({ ...baseSimInput, salaryBracket: 'band_50m_55m', withdrawalMode: 'early_cancel' });
  const over55Pension55 = simulateTaxSavingAccounts({ ...baseSimInput, salaryBracket: 'over_55m', withdrawalMode: 'pension_55' });
  const over55EarlyCancel = simulateTaxSavingAccounts({ ...baseSimInput, salaryBracket: 'over_55m', withdrawalMode: 'early_cancel' });

  const simOver55mPension55NetKrw = over55Pension55.strategies.pension_only.netAfterTaxKrw;
  const simOver55mEarlyCancelNetKrw = over55EarlyCancel.strategies.pension_only.netAfterTaxKrw;

  return {
    pensionOnlyContributionKrw, irpAdditionalContributionKrw, totalCreditContributionKrw,
    pensionOnlyRefundUnder55mKrw, pensionOnlyRefundOver55mKrw,
    fullRefundUnder55mKrw, fullRefundOver55mKrw,
    irpExtraRefundUnder55mKrw, irpExtraRefundOver55mKrw, bracketRefundGapKrw,
    earlyCancelTaxOnPrincipalKrw, over55mEarlyCancelNetPrincipalLossKrw, horizonYears,
    simUnder55mPension55NetKrw: under55Pension55.strategies.pension_only.netAfterTaxKrw,
    simUnder55mEarlyCancelNetKrw: under55EarlyCancel.strategies.pension_only.netAfterTaxKrw,
    simOver55mPension55NetKrw, simOver55mEarlyCancelNetKrw,
    simOver55mDirectNetKrw: over55Pension55.strategies.direct_only.netAfterTaxKrw,
    simUnder55mCumulativeRefundKrw: under55Pension55.strategies.pension_only.cumulativeTaxCreditRefundKrw,
    simOver55mCumulativeRefundKrw: over55Pension55.strategies.pension_only.cumulativeTaxCreditRefundKrw,
    simOver55mEarlyCancelPenaltyGapKrw: Math.max(0, simOver55mPension55NetKrw - simOver55mEarlyCancelNetKrw),
  };
}

export interface IsaMaturity300mTransferResult {
  readonly transferAmountKrw: number;
  readonly additionalCreditBaseKrw: number;
  readonly nonCreditedTransferPrincipalKrw: number;
  readonly combinedCreditLimitYearKrw: number;
  readonly extraRefundUnder55mKrw: number;
  readonly extraRefundOver55mKrw: number;
  readonly combinedRefundUnder55mKrw: number;
  readonly combinedRefundOver55mKrw: number;
  readonly monthlyContributionKrw: number;
  readonly horizonYears: number;
  readonly cycleCount: number;
  readonly simComboWithTransferNetKrw: number;
  readonly simComboWithoutTransferNetKrw: number;
  readonly simIsaOnlyWindmillNetKrw: number;
  readonly simDirectOnlyNetKrw: number;
  readonly transferExtraAdvantageNetKrw: number;
  readonly simCumulativeTransferRefundKrw: number;
  readonly simComboWithTransferTotalRefundKrw: number;
  readonly simComboWithTransferVsDirectKrw: number;
}

export function computeIsaMaturity300mTransferCase(params?: {
  transferAmountKrw?: number;
  monthlyContributionKrw?: number;
  horizonYears?: number;
}): IsaMaturity300mTransferResult {
  const safeTransfer = Math.max(0, Math.round(params?.transferAmountKrw ?? ISA_PENSION_TRANSFER_MAX_KRW));
  const transferAmountKrw = Math.min(ISA_PENSION_TRANSFER_MAX_KRW, safeTransfer);
  const additionalCreditBaseKrw = Math.min(
    ISA_PENSION_TRANSFER_MAX_CREDIT_BASE_KRW,
    Math.round(transferAmountKrw * ISA_PENSION_TRANSFER_CREDIT_RATE_BASE),
  );
  const nonCreditedTransferPrincipalKrw = Math.max(0, transferAmountKrw - additionalCreditBaseKrw);
  const combinedCreditLimitYearKrw = PENSION_CREDIT_ANNUAL_LIMIT_KRW + additionalCreditBaseKrw;

  const under55Rate = SALARY_BRACKET_RULES.band_50m_55m.pensionCreditRate;
  const over55Rate = SALARY_BRACKET_RULES.over_55m.pensionCreditRate;

  const extraRefundUnder55mKrw = Math.round(additionalCreditBaseKrw * under55Rate);
  const extraRefundOver55mKrw = Math.round(additionalCreditBaseKrw * over55Rate);
  const combinedRefundUnder55mKrw = Math.round(combinedCreditLimitYearKrw * under55Rate);
  const combinedRefundOver55mKrw = Math.round(combinedCreditLimitYearKrw * over55Rate);

  const monthlyContributionKrw = params?.monthlyContributionKrw ?? 1_500_000;
  const horizonYears = params?.horizonYears ?? 15;
  const cycleCount = Math.floor(horizonYears / ISA_CYCLE_YEARS);

  const baseSim = {
    salaryBracket: 'over_55m' as const, monthlyContributionKrw, horizonYears,
    annualPriceReturnPct: 7.5, annualDividendYieldPct: 1.3,
    withdrawalMode: 'pension_55' as const, reinvestTaxCredit: true, selectedStrategy: 'combo_optimal' as const,
  };
  const withTransfer = simulateTaxSavingAccounts({ ...baseSim, enableIsaToPensionTransfer: true });
  const withoutTransfer = simulateTaxSavingAccounts({ ...baseSim, enableIsaToPensionTransfer: false });
  const comboOn = withTransfer.strategies.combo_optimal;
  const comboOff = withoutTransfer.strategies.combo_optimal;

  return {
    transferAmountKrw, additionalCreditBaseKrw, nonCreditedTransferPrincipalKrw, combinedCreditLimitYearKrw,
    extraRefundUnder55mKrw, extraRefundOver55mKrw, combinedRefundUnder55mKrw, combinedRefundOver55mKrw,
    monthlyContributionKrw, horizonYears, cycleCount,
    simComboWithTransferNetKrw: comboOn.netAfterTaxKrw,
    simComboWithoutTransferNetKrw: comboOff.netAfterTaxKrw,
    simIsaOnlyWindmillNetKrw: withTransfer.strategies.isa_only.netAfterTaxKrw,
    simDirectOnlyNetKrw: withTransfer.strategies.direct_only.netAfterTaxKrw,
    transferExtraAdvantageNetKrw: Math.max(0, comboOn.netAfterTaxKrw - comboOff.netAfterTaxKrw),
    simCumulativeTransferRefundKrw: comboOn.isaTransferCreditRefundKrw,
    simComboWithTransferTotalRefundKrw: comboOn.cumulativeTaxCreditRefundKrw,
    simComboWithTransferVsDirectKrw: comboOn.vsDirectAdvantageKrw,
  };
}

export interface UsStockLossHarvestRebuyResult {
  readonly grossGainKrw: number;
  readonly harvestLossKrw: number;
  readonly losingPositionSellProceedsKrw: number;
  readonly baselineTaxKrw: number;
  readonly harvestedTaxKrw: number;
  readonly taxSavedKrw: number;
  readonly partialHarvestTaxKrw: number;
  readonly partialHarvestSavedKrw: number;
  readonly estimatedRoundTripFeeKrw: number;
  readonly netCashDefenseKrw: number;
  readonly futureTaxIfRecoveredSingleYearKrw: number;
  readonly cutoff2026: UsStockYearEndCutoff;
}

export function computeUsStockLossHarvestRebuyCase(params?: {
  grossGainKrw?: number;
  harvestLossKrw?: number;
  partialHarvestLossKrw?: number;
  losingPositionSellProceedsKrw?: number;
}): UsStockLossHarvestRebuyResult {
  const grossGainKrw = params?.grossGainKrw ?? 5_000_000;
  const harvestLossKrw = params?.harvestLossKrw ?? 2_500_000;
  const partialHarvestLossKrw = params?.partialHarvestLossKrw ?? 1_500_000;
  const losingPositionSellProceedsKrw = params?.losingPositionSellProceedsKrw ?? 10_000_000;

  const fullTlh = calculateSimpleUsStockTax({
    grossGainKrw, harvestableLossKrw: harvestLossKrw, enableTlh: true, enableTwoYearSplit: false, enableSpouseGift: false,
  });
  const partialTlh = calculateSimpleUsStockTax({
    grossGainKrw, harvestableLossKrw: partialHarvestLossKrw, enableTlh: true, enableTwoYearSplit: false, enableSpouseGift: false,
  });
  const futureRecovery = calculateSimpleUsStockTax({
    grossGainKrw: harvestLossKrw, harvestableLossKrw: 0, enableTlh: false, enableTwoYearSplit: false, enableSpouseGift: false,
  });
  const estimatedRoundTripFeeKrw = Math.round(losingPositionSellProceedsKrw * REVERSE_ROUNDTRIP_FEE_RATE);

  return {
    grossGainKrw, harvestLossKrw, losingPositionSellProceedsKrw,
    baselineTaxKrw: fullTlh.naiveTaxKrw,
    harvestedTaxKrw: fullTlh.finalOptimizedTaxKrw,
    taxSavedKrw: fullTlh.taxSavedKrw,
    partialHarvestTaxKrw: partialTlh.finalOptimizedTaxKrw,
    partialHarvestSavedKrw: partialTlh.taxSavedKrw,
    estimatedRoundTripFeeKrw,
    netCashDefenseKrw: Math.max(0, fullTlh.taxSavedKrw - estimatedRoundTripFeeKrw),
    futureTaxIfRecoveredSingleYearKrw: futureRecovery.naiveTaxKrw,
    cutoff2026: computeUsStockYearEndCutoff(2026),
  };
}

export interface UsStockSpouseGift30mResult {
  readonly grossGainKrw: number;
  readonly principalKrw: number;
  readonly giftMarketValueKrw: number;
  readonly soloSellTaxKrw: number;
  readonly twoYearSplitTaxKrw: number;
  readonly earlySellCarryoverTaxKrw: number;
  readonly afterOneYearGiftTaxKrw: number;
  readonly afterOneYearTaxSavedKrw: number;
  readonly overLimitMarketValueKrw: number;
  readonly overLimitGiftExemptGainKrw: number;
  readonly overLimitRemainingTaxKrw: number;
  readonly spouseGift10yLimitKrw: number;
}

export function computeUsStockSpouseGift30mCase(params?: {
  grossGainKrw?: number;
  principalKrw?: number;
  overLimitMarketValueKrw?: number;
}): UsStockSpouseGift30mResult {
  const grossGainKrw = params?.grossGainKrw ?? 30_000_000;
  const principalKrw = params?.principalKrw ?? 70_000_000;
  const giftMarketValueKrw = principalKrw + grossGainKrw;
  const overLimitMarketValueKrw = params?.overLimitMarketValueKrw ?? 750_000_000;

  const solo = calculateSimpleUsStockTax({
    grossGainKrw, harvestableLossKrw: 0, enableTlh: false, enableTwoYearSplit: false, enableSpouseGift: false,
  });
  const split = calculateSimpleUsStockTax({
    grossGainKrw, harvestableLossKrw: 0, enableTlh: false, enableTwoYearSplit: true, enableSpouseGift: false,
  });
  const giftAfterOneYear = calculateSimpleUsStockTax({
    grossGainKrw, harvestableLossKrw: 0, enableTlh: false, enableTwoYearSplit: false, enableSpouseGift: true, giftMarketValueKrw,
  });
  const giftOverLimit = calculateSimpleUsStockTax({
    grossGainKrw, harvestableLossKrw: 0, enableTlh: false, enableTwoYearSplit: false, enableSpouseGift: true, giftMarketValueKrw: overLimitMarketValueKrw,
  });

  return {
    grossGainKrw, principalKrw, giftMarketValueKrw,
    soloSellTaxKrw: solo.naiveTaxKrw,
    twoYearSplitTaxKrw: split.finalOptimizedTaxKrw,
    earlySellCarryoverTaxKrw: solo.naiveTaxKrw,
    afterOneYearGiftTaxKrw: giftAfterOneYear.finalOptimizedTaxKrw,
    afterOneYearTaxSavedKrw: giftAfterOneYear.taxSavedKrw,
    overLimitMarketValueKrw,
    overLimitGiftExemptGainKrw: giftOverLimit.giftExemptGainKrw,
    overLimitRemainingTaxKrw: giftOverLimit.finalOptimizedTaxKrw,
    spouseGift10yLimitKrw: SPOUSE_GIFT_10Y_LIMIT_KRW,
  };
}
