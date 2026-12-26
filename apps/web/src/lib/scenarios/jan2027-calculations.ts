import {
  calculateDividendTax,
  ISA_GENERAL_TAX_FREE_KRW,
  ISA_SEPARATE_TAX_RATE,
  type DividendTaxResult,
} from '../tools/dividend-tax.js';
import {
  PENSION_CREDIT_ANNUAL_LIMIT_KRW,
  SALARY_BRACKET_RULES,
  simulateTaxSavingAccounts,
} from '../tools/tax-saving-accounts.js';
import {
  calculateSimpleUsStockTax,
  DEPENDENT_INCOME_LIMIT_KRW,
  evaluateDependentDeductionWarning,
  US_STOCK_BASIC_DEDUCTION_KRW,
} from '../tools/us-stock-tax.js';
import { DEPENDENT_BASIC_DEDUCTION_KRW } from './calculations.js';

export const US_STOCK_NATIONAL_TAX_RATE = 0.2;
export const NON_FILING_PENALTY_RATE = 0.2;
export const LATE_FILING_1M_REDUCTION_RATE = 0.5;
export const LATE_FILING_3M_REDUCTION_RATE = 0.3;
export const DAILY_LATE_PAYMENT_PENALTY_RATE = 0.00022;
export const INSTALLMENT_NATIONAL_TAX_THRESHOLD_KRW = 10_000_000;
export const SENIOR_ADDITIONAL_DEDUCTION_KRW = 1_000_000;

export interface UsStockMayFiling20mResult {
  readonly grossGainKrw: number;
  readonly basicDeductionKrw: number;
  readonly taxableBaseKrw: number;
  readonly nationalTaxKrw: number;
  readonly localTaxKrw: number;
  readonly totalTaxKrw: number;
  readonly isInstallmentEligible: boolean;
  readonly nonFilingPenaltyFullKrw: number;
  readonly late1mFilingPenaltyKrw: number;
  readonly late1mPaymentDelayKrw: number;
  readonly late1mTotalExtraKrw: number;
  readonly late1mTotalPayableKrw: number;
  readonly late3mFilingPenaltyKrw: number;
  readonly late3mPaymentDelayKrw: number;
  readonly late3mTotalExtraKrw: number;
  readonly late3mTotalPayableKrw: number;
  readonly late1yPaymentDelayKrw: number;
  readonly late1yTotalExtraKrw: number;
  readonly late1yTotalPayableKrw: number;
}

export function computeUsStockMayFiling20mCase(params?: {
  grossGainKrw?: number;
}): UsStockMayFiling20mResult {
  const grossGainKrw = Math.max(0, Math.round(params?.grossGainKrw ?? 20_000_000));
  const basicDeductionKrw = US_STOCK_BASIC_DEDUCTION_KRW;
  const taxableBaseKrw = Math.max(0, grossGainKrw - basicDeductionKrw);
  const totalTaxKrw = calculateSimpleUsStockTax({
    grossGainKrw, harvestableLossKrw: 0, enableTlh: false, enableTwoYearSplit: false, enableSpouseGift: false,
  }).naiveTaxKrw;
  const nationalTaxKrw = Math.round(taxableBaseKrw * US_STOCK_NATIONAL_TAX_RATE);
  const localTaxKrw = Math.max(0, totalTaxKrw - nationalTaxKrw);
  const nonFilingPenaltyFullKrw = Math.round(totalTaxKrw * NON_FILING_PENALTY_RATE);
  const late1mFilingPenaltyKrw = Math.round(nonFilingPenaltyFullKrw * (1 - LATE_FILING_1M_REDUCTION_RATE));
  const late1mPaymentDelayKrw = Math.round(totalTaxKrw * DAILY_LATE_PAYMENT_PENALTY_RATE * 30);
  const late1mTotalExtraKrw = late1mFilingPenaltyKrw + late1mPaymentDelayKrw;
  const late3mFilingPenaltyKrw = Math.round(nonFilingPenaltyFullKrw * (1 - LATE_FILING_3M_REDUCTION_RATE));
  const late3mPaymentDelayKrw = Math.round(totalTaxKrw * DAILY_LATE_PAYMENT_PENALTY_RATE * 90);
  const late3mTotalExtraKrw = late3mFilingPenaltyKrw + late3mPaymentDelayKrw;
  const late1yPaymentDelayKrw = Math.round(totalTaxKrw * DAILY_LATE_PAYMENT_PENALTY_RATE * 365);
  const late1yTotalExtraKrw = nonFilingPenaltyFullKrw + late1yPaymentDelayKrw;

  return {
    grossGainKrw, basicDeductionKrw, taxableBaseKrw, nationalTaxKrw, localTaxKrw, totalTaxKrw,
    isInstallmentEligible: nationalTaxKrw > INSTALLMENT_NATIONAL_TAX_THRESHOLD_KRW,
    nonFilingPenaltyFullKrw, late1mFilingPenaltyKrw, late1mPaymentDelayKrw, late1mTotalExtraKrw,
    late1mTotalPayableKrw: totalTaxKrw + late1mTotalExtraKrw,
    late3mFilingPenaltyKrw, late3mPaymentDelayKrw, late3mTotalExtraKrw,
    late3mTotalPayableKrw: totalTaxKrw + late3mTotalExtraKrw,
    late1yPaymentDelayKrw, late1yTotalExtraKrw,
    late1yTotalPayableKrw: totalTaxKrw + late1yTotalExtraKrw,
  };
}

export function computeSalary80mTaxSavingComboCase(params?: {
  monthlyContributionKrw?: number;
  horizonYears?: number;
  annualPriceReturnPct?: number;
  annualDividendYieldPct?: number;
}) {
  const monthlyContributionKrw = params?.monthlyContributionKrw ?? 1_500_000;
  const annualContributionKrw = monthlyContributionKrw * 12;
  const horizonYears = params?.horizonYears ?? 15;
  const annualPriceReturnPct = params?.annualPriceReturnPct ?? 7.5;
  const annualDividendYieldPct = params?.annualDividendYieldPct ?? 1.3;

  const creditRate = SALARY_BRACKET_RULES.over_55m.pensionCreditRate;
  const pensionSavingsAnnualKrw = Math.min(6_000_000, annualContributionKrw);
  const irpAnnualKrw = Math.min(
    PENSION_CREDIT_ANNUAL_LIMIT_KRW - pensionSavingsAnnualKrw,
    Math.max(0, annualContributionKrw - pensionSavingsAnnualKrw),
  );
  const isaAnnualKrw = Math.max(0, annualContributionKrw - pensionSavingsAnnualKrw - irpAnnualKrw);
  const pensionSavingsAnnualRefundKrw = Math.round(pensionSavingsAnnualKrw * creditRate);
  const irpAnnualRefundKrw = Math.round(irpAnnualKrw * creditRate);

  const baseInput = {
    salaryBracket: 'over_55m' as const, monthlyContributionKrw, horizonYears,
    annualPriceReturnPct, annualDividendYieldPct, withdrawalMode: 'pension_55' as const,
    enableIsaToPensionTransfer: true, selectedStrategy: 'combo_optimal' as const,
  };
  const withReinvest = simulateTaxSavingAccounts({ ...baseInput, reinvestTaxCredit: true });
  const withoutReinvest = simulateTaxSavingAccounts({ ...baseInput, reinvestTaxCredit: false });
  const combo = withReinvest.strategies.combo_optimal;
  const comboNoReinvest = withoutReinvest.strategies.combo_optimal;

  return {
    monthlyContributionKrw, annualContributionKrw, horizonYears,
    totalPrincipalKrw: combo.totalPrincipalKrw,
    pensionSavingsAnnualKrw, irpAnnualKrw, isaAnnualKrw,
    pensionSavingsAnnualRefundKrw, irpAnnualRefundKrw,
    annualRefundKrw: pensionSavingsAnnualRefundKrw + irpAnnualRefundKrw,
    directOnlyNetKrw: withReinvest.strategies.direct_only.netAfterTaxKrw,
    isaOnlyNetKrw: withReinvest.strategies.isa_only.netAfterTaxKrw,
    pensionOnlyNetKrw: withReinvest.strategies.pension_only.netAfterTaxKrw,
    comboOptimalNetKrw: combo.netAfterTaxKrw,
    comboNoReinvestNetKrw: comboNoReinvest.netAfterTaxKrw,
    comboVsDirectAdvantageKrw: combo.vsDirectAdvantageKrw,
    reinvestBoostKrw: Math.max(0, combo.netAfterTaxKrw - comboNoReinvest.netAfterTaxKrw),
    comboCumulativeRefundKrw: combo.cumulativeTaxCreditRefundKrw,
    directTotalTaxPaidKrw: withReinvest.strategies.direct_only.totalTaxPaidKrw,
    comboTotalTaxPaidKrw: combo.totalTaxPaidKrw,
  } as const;
}

export type Salary80mTaxSavingComboResult = ReturnType<typeof computeSalary80mTaxSavingComboCase>;

export interface SeniorBracketLossRow {
  readonly combinedMarginalRatePct: number;
  readonly basicTaxLossKrw: number;
  readonly seniorTaxLossKrw: number;
  readonly totalExtraTaxKrw: number;
  readonly netHouseholdLossKrw: number;
}

function buildSeniorRow(ratePct: number, exceeds: boolean, cgtSaved: number): SeniorBracketLossRow {
  const rate = ratePct / 100;
  const basicTaxLossKrw = exceeds ? Math.round(DEPENDENT_BASIC_DEDUCTION_KRW * rate) : 0;
  const seniorTaxLossKrw = exceeds ? Math.round(SENIOR_ADDITIONAL_DEDUCTION_KRW * rate) : 0;
  const totalExtraTaxKrw = basicTaxLossKrw + seniorTaxLossKrw;
  return {
    combinedMarginalRatePct: ratePct, basicTaxLossKrw, seniorTaxLossKrw,
    totalExtraTaxKrw, netHouseholdLossKrw: totalExtraTaxKrw - cgtSaved,
  };
}

export function computeSeniorParentDependentCliffCase(params?: {
  realizedGainKrw?: number;
  harvestableLossKrw?: number;
}) {
  const realizedGainKrw = Math.max(0, Math.round(params?.realizedGainKrw ?? 1_600_000));
  const harvestableLossKrw = Math.max(0, Math.round(params?.harvestableLossKrw ?? 0));
  const netGainKrw = Math.max(0, realizedGainKrw - harvestableLossKrw);
  const parentCgtPayableKrw = calculateSimpleUsStockTax({
    grossGainKrw: netGainKrw, harvestableLossKrw: 0, enableTlh: false, enableTwoYearSplit: false, enableSpouseGift: false,
  }).naiveTaxKrw;
  const warning = evaluateDependentDeductionWarning(netGainKrw);
  const exceeds = warning.level !== 'none';

  return {
    realizedGainKrw, harvestableLossKrw, netGainKrw, parentCgtPayableKrw,
    exceedsDependentLimit: exceeds,
    excessOver1mKrw: warning.excessOverDependentLimitKrw,
    requiredLossHarvestKrw: Math.max(0, netGainKrw - DEPENDENT_INCOME_LIMIT_KRW),
    marginalCgtSavedOver1mKrw: warning.marginalTaxSavedOver100mKrw,
    combinedDeductionBaseKrw: DEPENDENT_BASIC_DEDUCTION_KRW + SENIOR_ADDITIONAL_DEDUCTION_KRW,
    rate165: buildSeniorRow(16.5, exceeds, warning.marginalTaxSavedOver100mKrw),
    rate264: buildSeniorRow(26.4, exceeds, warning.marginalTaxSavedOver100mKrw),
    rate385: buildSeniorRow(38.5, exceeds, warning.marginalTaxSavedOver100mKrw),
  } as const;
}

export type SeniorParentDependentCliffResult = ReturnType<typeof computeSeniorParentDependentCliffCase>;

export interface Dividend25mIsaSplitResult {
  readonly krDividendKrw: number;
  readonly usDividendKrw: number;
  readonly totalDividendKrw: number;
  readonly employeeAllGeneral: DividendTaxResult;
  readonly highSalaryAllGeneral: DividendTaxResult;
  readonly partialSplitIsaTaxKrw: number;
  readonly partialSplitTotalBurdenKrw: number;
  readonly partialSplitAnnualNetKrw: number;
  readonly partialSplitAnnualSavingsKrw: number;
  readonly fullSplitIsaTaxKrw: number;
  readonly fullSplitTotalBurdenKrw: number;
  readonly fullSplitAnnualNetKrw: number;
  readonly fullSplitAnnualSavingsKrw: number;
  readonly dependentAllGeneral: DividendTaxResult;
  readonly dependentAfterDomesticIsa: DividendTaxResult;
  readonly dependentAfterDomesticIsaBurdenKrw: number;
  readonly dependentIsaAnnualSavingsKrw: number;
}

export function computeDividend25mIsaSplitCase(params?: {
  krDividendKrw?: number;
  usDividendKrw?: number;
  otherTaxableIncomeKrw?: number;
}): Dividend25mIsaSplitResult {
  const krDividendKrw = params?.krDividendKrw ?? 12_000_000;
  const usDividendKrw = params?.usDividendKrw ?? 13_000_000;
  const totalDividendKrw = krDividendKrw + usDividendKrw;
  const otherTaxableIncomeKrw = params?.otherTaxableIncomeKrw ?? 54_000_000;
  const base = { interestKrw: 0, otherNonSalaryIncomeKrw: 0, highPropertyDependent: false };

  const employeeAllGeneral = calculateDividendTax({
    ...base, krDividendKrw, usDividendKrw, krDividendIsGrossUpEligible: true, otherTaxableIncomeKrw, nhisStatus: 'employee',
  });
  const highSalaryAllGeneral = calculateDividendTax({
    ...base, krDividendKrw, usDividendKrw, krDividendIsGrossUpEligible: true, otherTaxableIncomeKrw: 90_000_000, nhisStatus: 'employee',
  });
  const partialIsaKr = Math.round(krDividendKrw / 2);
  const partialGeneral = calculateDividendTax({
    ...base, krDividendKrw: krDividendKrw - partialIsaKr, usDividendKrw, krDividendIsGrossUpEligible: true, otherTaxableIncomeKrw, nhisStatus: 'employee',
  });
  const partialSplitIsaTaxKrw = Math.round(Math.max(0, partialIsaKr - ISA_GENERAL_TAX_FREE_KRW) * ISA_SEPARATE_TAX_RATE);
  const partialSplitTotalBurdenKrw = partialGeneral.totalBurdenKrw + partialSplitIsaTaxKrw;

  const fullSplitIsaTaxKrw = Math.round(Math.max(0, krDividendKrw - ISA_GENERAL_TAX_FREE_KRW) * ISA_SEPARATE_TAX_RATE);
  const usOnlyEmployee = calculateDividendTax({
    ...base, krDividendKrw: 0, usDividendKrw, krDividendIsGrossUpEligible: false, otherTaxableIncomeKrw, nhisStatus: 'employee',
  });
  const fullSplitTotalBurdenKrw = usOnlyEmployee.totalBurdenKrw + fullSplitIsaTaxKrw;

  const dependentAllGeneral = calculateDividendTax({
    ...base, krDividendKrw, usDividendKrw, krDividendIsGrossUpEligible: true, otherTaxableIncomeKrw: 0, nhisStatus: 'dependent',
  });
  const dependentAfterDomesticIsa = calculateDividendTax({
    ...base, krDividendKrw: 0, usDividendKrw, krDividendIsGrossUpEligible: false, otherTaxableIncomeKrw: 0, nhisStatus: 'dependent',
  });
  const dependentAfterDomesticIsaBurdenKrw = dependentAfterDomesticIsa.totalBurdenKrw + fullSplitIsaTaxKrw;

  return {
    krDividendKrw, usDividendKrw, totalDividendKrw, employeeAllGeneral, highSalaryAllGeneral,
    partialSplitIsaTaxKrw, partialSplitTotalBurdenKrw,
    partialSplitAnnualNetKrw: Math.max(0, totalDividendKrw - partialSplitTotalBurdenKrw),
    partialSplitAnnualSavingsKrw: Math.max(0, employeeAllGeneral.totalBurdenKrw - partialSplitTotalBurdenKrw),
    fullSplitIsaTaxKrw, fullSplitTotalBurdenKrw,
    fullSplitAnnualNetKrw: Math.max(0, totalDividendKrw - fullSplitTotalBurdenKrw),
    fullSplitAnnualSavingsKrw: Math.max(0, employeeAllGeneral.totalBurdenKrw - fullSplitTotalBurdenKrw),
    dependentAllGeneral, dependentAfterDomesticIsa, dependentAfterDomesticIsaBurdenKrw,
    dependentIsaAnnualSavingsKrw: Math.max(0, dependentAllGeneral.totalBurdenKrw - dependentAfterDomesticIsaBurdenKrw),
  };
}
