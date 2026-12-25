import { toEfficiencyBucket } from './numeric-input.js';
import type { ToolGrade } from './us-stock-tax.js';

export type SalaryBracket = 'under_50m' | 'band_50m_55m' | 'over_55m';
export type WithdrawalMode = 'pension_55' | 'early_cancel';
export type AccountStrategyCode = 'direct_only' | 'isa_only' | 'pension_only' | 'combo_optimal';
export type AccountPresetId = 'sp500' | 'nasdaq100' | 'us_dividend';

export const SALARY_BRACKET_RULES: Record<
  SalaryBracket,
  {
    label: string;
    shortLabel: string;
    pensionCreditRate: number;
    isaTaxFreeLimitKrw: number;
    isaTypeLabel: string;
  }
> = {
  under_50m: {
    label: '5,000만 원 이하',
    shortLabel: '5,000만 이하',
    pensionCreditRate: 0.165,
    isaTaxFreeLimitKrw: 4_000_000,
    isaTypeLabel: '서민형 (400만 비과세)',
  },
  band_50m_55m: {
    label: '5,000만~5,500만 원',
    shortLabel: '5,000만~5,500만',
    pensionCreditRate: 0.165,
    isaTaxFreeLimitKrw: 2_000_000,
    isaTypeLabel: '일반형 (200만 비과세)',
  },
  over_55m: {
    label: '5,500만 원 초과',
    shortLabel: '5,500만 초과',
    pensionCreditRate: 0.132,
    isaTaxFreeLimitKrw: 2_000_000,
    isaTypeLabel: '일반형 (200만 비과세)',
  },
};

export const ACCOUNT_STRATEGY_LABELS: Record<AccountStrategyCode, string> = {
  direct_only: '미국 직투 단독',
  isa_only: '중개형 ISA 3년 풍차',
  pension_only: '연금저축·IRP 집중',
  combo_optimal: '연금·ISA 절세 조합',
};

export interface AccountPreset {
  id: AccountPresetId;
  label: string;
  summary: string;
  monthlyContributionKrw: number;
  annualPriceReturnPct: number;
  annualDividendYieldPct: number;
  horizonYears: number;
}

export const ACCOUNT_PRESETS: readonly AccountPreset[] = [
  {
    id: 'sp500',
    label: 'S&P500 적립',
    summary: '월 50만 · 가격 7.5% · 배당 1.3%',
    monthlyContributionKrw: 500_000,
    annualPriceReturnPct: 7.5,
    annualDividendYieldPct: 1.3,
    horizonYears: 15,
  },
  {
    id: 'nasdaq100',
    label: '나스닥100 적립',
    summary: '월 50만 · 가격 9.8% · 배당 0.7%',
    monthlyContributionKrw: 500_000,
    annualPriceReturnPct: 9.8,
    annualDividendYieldPct: 0.7,
    horizonYears: 15,
  },
  {
    id: 'us_dividend',
    label: '미국 배당성장 ETF',
    summary: '월 50만 · 가격 4.5% · 배당 3.5%',
    monthlyContributionKrw: 500_000,
    annualPriceReturnPct: 4.5,
    annualDividendYieldPct: 3.5,
    horizonYears: 15,
  },
];

// 2026 Korean tax law constants
export const DIRECT_ANNUAL_DEDUCTION_KRW = 2_500_000;
export const DIRECT_CGT_RATE = 0.22;
export const US_DIVIDEND_WITHHOLDING_RATE = 0.15;
export const ISA_ANNUAL_LIMIT_KRW = 20_000_000;
export const ISA_EXCESS_TAX_RATE = 0.099;
export const ISA_CYCLE_YEARS = 3;
export const ISA_PENSION_TRANSFER_MAX_KRW = 30_000_000;
export const ISA_PENSION_TRANSFER_CREDIT_RATE_BASE = 0.1;
export const ISA_PENSION_TRANSFER_MAX_CREDIT_BASE_KRW = 3_000_000;
export const PENSION_CREDIT_ANNUAL_LIMIT_KRW = 9_000_000;
export const PENSION_TOTAL_ANNUAL_LIMIT_KRW = 18_000_000;
export const PENSION_RECEIPT_TAX_RATE = 0.055;
export const PENSION_EARLY_CANCEL_TAX_RATE = 0.165;
// 2026.7.1 amendment (소득세법 시행령 제189조의2 제4항):
// Indirect overseas dividend foreign tax is capped at the 14% domestic withholding rate and
// accrued at 55% into the pension account's foreign tax credit pool (공제적립액).
export const FOREIGN_TAX_CREDIT_DOMESTIC_CAP_RATE = 0.14;
export const PENSION_FOREIGN_TAX_CREDIT_ACCRUAL_RATIO = 0.55;

export interface TaxSavingAccountsInput {
  salaryBracket: SalaryBracket;
  monthlyContributionKrw: number;
  horizonYears: number;
  annualPriceReturnPct: number;
  annualDividendYieldPct: number;
  withdrawalMode: WithdrawalMode;
  reinvestTaxCredit: boolean;
  enableIsaToPensionTransfer: boolean;
  selectedStrategy: AccountStrategyCode;
  /** Optional annual ETF real expense ratio (%) deducted monthly without 0.1% rounding */
  annualFeeRatePct?: number;
}

export interface StrategyYearPoint {
  year: number;
  netAfterTaxKrw: number;
  cumulativePrincipalKrw: number;
}

export interface StrategySimulationResult {
  strategyCode: AccountStrategyCode;
  label: string;
  totalPrincipalKrw: number;
  cumulativeTaxCreditRefundKrw: number;
  isaTransferCreditRefundKrw: number;
  usDividendWithholdingPaidKrw: number;
  domesticTaxPaidKrw: number;
  totalTaxPaidKrw: number;
  grossEndingBalanceKrw: number;
  netAfterTaxKrw: number;
  vsDirectAdvantageKrw: number;
  effectiveReturnPct: number;
  yearlyCurve: StrategyYearPoint[];
}

export interface TaxSavingAccountsResult {
  input: TaxSavingAccountsInput;
  pensionCreditRatePct: number;
  isaTaxFreeLimitKrw: number;
  isaTypeLabel: string;
  strategies: Record<AccountStrategyCode, StrategySimulationResult>;
  orderedStrategies: StrategySimulationResult[];
  bestStrategy: StrategySimulationResult;
  worstStrategy: StrategySimulationResult;
  selectedResult: StrategySimulationResult;
  efficiencyScore: number;
  efficiencyBucket: number;
  grade: ToolGrade;
  profileBand: SalaryBracket;
  strategyCode: AccountStrategyCode;
}

interface DirectBucket {
  value: number;
  costBasis: number;
  usDividendTaxPaid: number;
}

interface IsaBucket {
  value: number;
  cyclePrincipal: number;
  cycleNetDividends: number;
  cycleUsDividendTaxPaid: number;
  totalUsDividendTaxPaid: number;
  settledDomesticTaxPaid: number;
  yearContribution: number;
}

interface PensionBucket {
  value: number;
  creditedPrincipal: number;
  nonCreditedPrincipal: number;
  usDividendTaxPaid: number;
  foreignTaxCreditPool: number;
  yearTotalContribution: number;
  yearCreditedContribution: number;
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  const clamped = Math.min(max, Math.max(min, value));
  return clamped === 0 ? 0 : clamped;
}

function computeIsaCycleSettlementTax(isa: IsaBucket, isaTaxFreeLimitKrw: number): number {
  const cycleGain = Math.max(0, isa.value - isa.cyclePrincipal);
  const taxableExcess = Math.max(0, cycleGain - isaTaxFreeLimitKrw);
  if (taxableExcess <= 0) return 0;

  const grossDomesticTax = taxableExcess * ISA_EXCESS_TAX_RATE;
  // 2025 amendment: foreign tax credit offset at ISA maturity against 9.9% domestic tax
  // on the overseas dividend share of taxable profit (already taxed at 15% in the US).
  const divShare = cycleGain > 0 ? Math.min(1, isa.cycleNetDividends / cycleGain) : 0;
  const dividendPortionDomesticTax = grossDomesticTax * divShare;
  const foreignTaxCreditOffset = Math.min(dividendPortionDomesticTax, isa.cycleUsDividendTaxPaid);
  return Math.max(0, grossDomesticTax - foreignTaxCreditOffset);
}

function computeDirectLiquidationTax(
  direct: DirectBucket,
  deductionRemainingKrw = DIRECT_ANNUAL_DEDUCTION_KRW,
): number {
  const gain = Math.max(0, direct.value - direct.costBasis);
  return Math.max(0, gain - Math.max(0, deductionRemainingKrw)) * DIRECT_CGT_RATE;
}

function computePensionLiquidationTax(
  pension: PensionBucket,
  withdrawalMode: WithdrawalMode,
): number {
  // Non-credited principal is returned tax-free; credited principal + all earnings are taxed.
  const taxableBase = Math.max(0, pension.value - pension.nonCreditedPrincipal);
  if (taxableBase <= 0) return 0;

  const rate =
    withdrawalMode === 'early_cancel' ? PENSION_EARLY_CANCEL_TAX_RATE : PENSION_RECEIPT_TAX_RATE;
  const grossDomesticTax = taxableBase * rate;
  // 2026.7.1 amendment (소득세법 제129조 제8항 · 시행령 제189조의2 제4항):
  // On normal pension receipt (5.5%), the accrued foreign tax credit pool
  // (간접투자외국법인세액 14% 한도 × 55% 공제적립액) offsets domestic pension withholding tax directly.
  // Early cancellation (16.5% other income tax) is modeled conservatively without credit offset.
  if (withdrawalMode === 'early_cancel') {
    return grossDomesticTax;
  }
  const foreignTaxCreditOffset = Math.min(grossDomesticTax, pension.foreignTaxCreditPool);
  return Math.max(0, grossDomesticTax - foreignTaxCreditOffset);
}

function simulateSingleStrategy(
  strategyCode: AccountStrategyCode,
  input: TaxSavingAccountsInput,
): StrategySimulationResult {
  const bracketRule = SALARY_BRACKET_RULES[input.salaryBracket];
  const monthlyFeeRate =
    typeof input.annualFeeRatePct === 'number' && input.annualFeeRatePct > 0
      ? input.annualFeeRatePct / 100 / 12
      : 0;
  const monthlyPriceRate =
    Math.pow(1 + input.annualPriceReturnPct / 100, 1 / 12) - 1 - monthlyFeeRate;
  const monthlyDivRate = input.annualDividendYieldPct / 100 / 12;

  const direct: DirectBucket = { value: 0, costBasis: 0, usDividendTaxPaid: 0 };
  const isa: IsaBucket = {
    value: 0,
    cyclePrincipal: 0,
    cycleNetDividends: 0,
    cycleUsDividendTaxPaid: 0,
    totalUsDividendTaxPaid: 0,
    settledDomesticTaxPaid: 0,
    yearContribution: 0,
  };
  const pension: PensionBucket = {
    value: 0,
    creditedPrincipal: 0,
    nonCreditedPrincipal: 0,
    usDividendTaxPaid: 0,
    foreignTaxCreditPool: 0,
    yearTotalContribution: 0,
    yearCreditedContribution: 0,
  };

  let totalPrincipalKrw = 0;
  let cumulativeTaxCreditRefundKrw = 0;
  let isaTransferCreditRefundKrw = 0;
  let realizedDirectCgtPaidKrw = 0;
  let finalYearDirectDeductionRemaining = DIRECT_ANNUAL_DEDUCTION_KRW;
  const yearlyCurve: StrategyYearPoint[] = [];
  const isIsaStrategy = strategyCode === 'isa_only' || strategyCode === 'combo_optimal';

  for (let year = 1; year <= input.horizonYears; year += 1) {
    isa.yearContribution = 0;
    pension.yearTotalContribution = 0;
    pension.yearCreditedContribution = 0;
    let yearDirectDeductionRemaining = DIRECT_ANNUAL_DEDUCTION_KRW;

    // Beginning-of-year ISA rollover top-up (realistic Jan 2 refill up to 2,000만 annual cap from direct spillover)
    if (isIsaStrategy && direct.value > 0) {
      const isaRoom = Math.max(0, ISA_ANNUAL_LIMIT_KRW - isa.yearContribution);
      const sweepGross = Math.min(direct.value, isaRoom);
      if (sweepGross > 0) {
        const sellRatio = sweepGross / direct.value;
        const soldCostBasis = direct.costBasis * sellRatio;
        const realizedGain = Math.max(0, sweepGross - soldCostBasis);
        const deductionUsed = Math.min(yearDirectDeductionRemaining, realizedGain);
        yearDirectDeductionRemaining -= deductionUsed;
        const sweepCgt = Math.max(0, realizedGain - deductionUsed) * DIRECT_CGT_RATE;
        realizedDirectCgtPaidKrw += sweepCgt;

        direct.value = Math.max(0, direct.value - sweepGross);
        direct.costBasis = Math.max(0, direct.costBasis - soldCostBasis);

        const netSweepToIsa = Math.max(0, sweepGross - sweepCgt);
        isa.value += netSweepToIsa;
        isa.cyclePrincipal += netSweepToIsa;
        isa.yearContribution += netSweepToIsa;
      }
    }

    for (let month = 1; month <= 12; month += 1) {
      let remaining = input.monthlyContributionKrw;
      totalPrincipalKrw += remaining;

      if (strategyCode === 'direct_only') {
        direct.value += remaining;
        direct.costBasis += remaining;
      } else if (strategyCode === 'isa_only') {
        const isaRoom = Math.max(0, ISA_ANNUAL_LIMIT_KRW - isa.yearContribution);
        const toIsa = Math.min(remaining, isaRoom);
        isa.value += toIsa;
        isa.cyclePrincipal += toIsa;
        isa.yearContribution += toIsa;
        remaining -= toIsa;
        if (remaining > 0) {
          direct.value += remaining;
          direct.costBasis += remaining;
        }
      } else if (strategyCode === 'pension_only') {
        const pensionRoom = Math.max(
          0,
          PENSION_TOTAL_ANNUAL_LIMIT_KRW - pension.yearTotalContribution,
        );
        const toPension = Math.min(remaining, pensionRoom);
        const creditRoom = Math.max(
          0,
          PENSION_CREDIT_ANNUAL_LIMIT_KRW - pension.yearCreditedContribution,
        );
        const creditedPart = Math.min(toPension, creditRoom);
        const nonCreditedPart = toPension - creditedPart;
        pension.value += toPension;
        pension.creditedPrincipal += creditedPart;
        pension.nonCreditedPrincipal += nonCreditedPart;
        pension.yearTotalContribution += toPension;
        pension.yearCreditedContribution += creditedPart;
        remaining -= toPension;
        if (remaining > 0) {
          direct.value += remaining;
          direct.costBasis += remaining;
        }
      } else {
        // combo_optimal: Priority 1 Pension credit cap (900만/년) -> Priority 2 ISA (2,000만/년) -> Overflow Direct
        const creditRoom = Math.max(
          0,
          PENSION_CREDIT_ANNUAL_LIMIT_KRW - pension.yearCreditedContribution,
        );
        const toPension = Math.min(remaining, creditRoom);
        pension.value += toPension;
        pension.creditedPrincipal += toPension;
        pension.yearTotalContribution += toPension;
        pension.yearCreditedContribution += toPension;
        remaining -= toPension;

        if (remaining > 0) {
          const isaRoom = Math.max(0, ISA_ANNUAL_LIMIT_KRW - isa.yearContribution);
          const toIsa = Math.min(remaining, isaRoom);
          isa.value += toIsa;
          isa.cyclePrincipal += toIsa;
          isa.yearContribution += toIsa;
          remaining -= toIsa;
        }

        if (remaining > 0) {
          direct.value += remaining;
          direct.costBasis += remaining;
        }
      }

      // Monthly price growth + US 15% dividend withholding (2025 foreign tax credit pre-refund abolition)
      if (direct.value > 0) {
        direct.value *= 1 + monthlyPriceRate;
        const grossDiv = direct.value * monthlyDivRate;
        const usTax = grossDiv * US_DIVIDEND_WITHHOLDING_RATE;
        const netDiv = grossDiv - usTax;
        direct.usDividendTaxPaid += usTax;
        direct.value += netDiv;
        direct.costBasis += netDiv;
      }

      if (isa.value > 0) {
        isa.value *= 1 + monthlyPriceRate;
        const grossDiv = isa.value * monthlyDivRate;
        const usTax = grossDiv * US_DIVIDEND_WITHHOLDING_RATE;
        const netDiv = grossDiv - usTax;
        isa.cycleUsDividendTaxPaid += usTax;
        isa.totalUsDividendTaxPaid += usTax;
        isa.cycleNetDividends += netDiv;
        isa.value += netDiv;
      }

      if (pension.value > 0) {
        pension.value *= 1 + monthlyPriceRate;
        const grossDiv = pension.value * monthlyDivRate;
        const usTax = grossDiv * US_DIVIDEND_WITHHOLDING_RATE;
        const netDiv = grossDiv - usTax;
        const eligibleForeignTax =
          grossDiv * Math.min(US_DIVIDEND_WITHHOLDING_RATE, FOREIGN_TAX_CREDIT_DOMESTIC_CAP_RATE);
        pension.usDividendTaxPaid += usTax;
        pension.foreignTaxCreditPool +=
          eligibleForeignTax * PENSION_FOREIGN_TAX_CREDIT_ACCRUAL_RATIO;
        pension.value += netDiv;
      }
    }

    // Annual pension tax credit refund (settled after year-end tax filing)
    if (pension.yearCreditedContribution > 0) {
      const annualRefund = pension.yearCreditedContribution * bracketRule.pensionCreditRate;
      cumulativeTaxCreditRefundKrw += annualRefund;
      if (input.reinvestTaxCredit) {
        if (strategyCode === 'pension_only') {
          const nonCreditRoom = Math.max(
            0,
            PENSION_TOTAL_ANNUAL_LIMIT_KRW - pension.yearTotalContribution,
          );
          const toPensionNonCredit = Math.min(annualRefund, nonCreditRoom);
          pension.value += toPensionNonCredit;
          pension.nonCreditedPrincipal += toPensionNonCredit;
          pension.yearTotalContribution += toPensionNonCredit;
          const spill = annualRefund - toPensionNonCredit;
          if (spill > 0) {
            direct.value += spill;
            direct.costBasis += spill;
          }
        } else {
          // In combo_optimal, reinvest refund into ISA if annual limit remains, else direct
          const isaRoom = Math.max(0, ISA_ANNUAL_LIMIT_KRW - isa.yearContribution);
          const toIsa = Math.min(annualRefund, isaRoom);
          isa.value += toIsa;
          isa.cyclePrincipal += toIsa;
          isa.yearContribution += toIsa;
          const spill = annualRefund - toIsa;
          if (spill > 0) {
            direct.value += spill;
            direct.costBasis += spill;
          }
        }
      }
    }

    // ISA 3-year windmill maturity settlement & rollover.
    // On final year maturity (e.g. 3/6/9/12/15y), combo_optimal with pension_55 + transfer enabled
    // also executes the final ISA-to-pension conversion before pension receipt settlement.
    const isIsaMaturityYear = isIsaStrategy && year % ISA_CYCLE_YEARS === 0 && isa.value > 0;
    const shouldRunFinalMaturityTransfer =
      isIsaMaturityYear &&
      year === input.horizonYears &&
      strategyCode === 'combo_optimal' &&
      input.enableIsaToPensionTransfer &&
      input.withdrawalMode === 'pension_55';

    if (isIsaMaturityYear && (year < input.horizonYears || shouldRunFinalMaturityTransfer)) {
      const cycleDomesticTax = computeIsaCycleSettlementTax(isa, bracketRule.isaTaxFreeLimitKrw);
      isa.settledDomesticTaxPaid += cycleDomesticTax;
      let proceeds = Math.max(0, isa.value - cycleDomesticTax);

      // Optional ISA maturity transfer to Pension account (combo_optimal only, up to 3,000만 -> 10% max 300만 credit base)
      if (strategyCode === 'combo_optimal' && input.enableIsaToPensionTransfer && proceeds > 0) {
        const transferAmount = Math.min(ISA_PENSION_TRANSFER_MAX_KRW, proceeds);
        const additionalCreditBase = Math.min(
          ISA_PENSION_TRANSFER_MAX_CREDIT_BASE_KRW,
          transferAmount * ISA_PENSION_TRANSFER_CREDIT_RATE_BASE,
        );
        const transferRefund = additionalCreditBase * bracketRule.pensionCreditRate;

        pension.value += transferAmount;
        pension.creditedPrincipal += additionalCreditBase;
        pension.nonCreditedPrincipal += Math.max(0, transferAmount - additionalCreditBase);
        proceeds -= transferAmount;

        cumulativeTaxCreditRefundKrw += transferRefund;
        isaTransferCreditRefundKrw += transferRefund;
        if (input.reinvestTaxCredit) {
          direct.value += transferRefund;
          direct.costBasis += transferRefund;
        }
      }

      // Close matured ISA and park proceeds in direct pool so Jan 2 of next year refills the fresh ISA up to 2,000만/yr
      isa.value = 0;
      isa.cyclePrincipal = 0;
      isa.cycleNetDividends = 0;
      isa.cycleUsDividendTaxPaid = 0;
      if (proceeds > 0) {
        direct.value += proceeds;
        direct.costBasis += proceeds;
      }
    }

    if (year === input.horizonYears) {
      finalYearDirectDeductionRemaining = yearDirectDeductionRemaining;
    }

    // End-of-year hypothetical liquidation value for yearly progression chart
    // Respects remaining annual 250만 direct CGT deduction so same-year deduction is never double-counted
    const snapDirectTax = computeDirectLiquidationTax(direct, yearDirectDeductionRemaining);
    const snapIsaTax = computeIsaCycleSettlementTax(isa, bracketRule.isaTaxFreeLimitKrw);
    const snapPensionTax = computePensionLiquidationTax(pension, input.withdrawalMode);
    const unreinvestedCash = input.reinvestTaxCredit ? 0 : cumulativeTaxCreditRefundKrw;
    const snapNet = Math.round(
      direct.value -
        snapDirectTax +
        (isa.value - snapIsaTax) +
        (pension.value - snapPensionTax) +
        unreinvestedCash,
    );

    yearlyCurve.push({
      year,
      netAfterTaxKrw: Math.max(0, snapNet),
      cumulativePrincipalKrw: Math.round(totalPrincipalKrw),
    });
  }

  // Final liquidation at horizonYears (uses only remaining basic CGT deduction for the final calendar year)
  const finalDirectTax = computeDirectLiquidationTax(direct, finalYearDirectDeductionRemaining);
  const finalIsaTax = computeIsaCycleSettlementTax(isa, bracketRule.isaTaxFreeLimitKrw);
  const finalPensionTax = computePensionLiquidationTax(pension, input.withdrawalMode);
  const unreinvestedCash = input.reinvestTaxCredit ? 0 : cumulativeTaxCreditRefundKrw;

  const grossEndingBalanceKrw = Math.round(
    direct.value + isa.value + pension.value + unreinvestedCash,
  );
  const domesticTaxPaidKrw = Math.round(
    isa.settledDomesticTaxPaid +
      realizedDirectCgtPaidKrw +
      finalDirectTax +
      finalIsaTax +
      finalPensionTax,
  );
  const usDividendWithholdingPaidKrw = Math.round(
    direct.usDividendTaxPaid + isa.totalUsDividendTaxPaid + pension.usDividendTaxPaid,
  );
  const totalTaxPaidKrw = domesticTaxPaidKrw + usDividendWithholdingPaidKrw;
  const netAfterTaxKrw = Math.max(
    0,
    Math.round(
      direct.value -
        finalDirectTax +
        (isa.value - finalIsaTax) +
        (pension.value - finalPensionTax) +
        unreinvestedCash,
    ),
  );

  const rawEffectiveReturnPct =
    totalPrincipalKrw > 0
      ? Math.round(((netAfterTaxKrw - totalPrincipalKrw) / totalPrincipalKrw) * 1000) / 10
      : 0;
  const effectiveReturnPct = Object.is(rawEffectiveReturnPct, -0) ? 0 : rawEffectiveReturnPct;

  return {
    strategyCode,
    label: ACCOUNT_STRATEGY_LABELS[strategyCode],
    totalPrincipalKrw: Math.round(totalPrincipalKrw),
    cumulativeTaxCreditRefundKrw: Math.round(cumulativeTaxCreditRefundKrw),
    isaTransferCreditRefundKrw: Math.round(isaTransferCreditRefundKrw),
    usDividendWithholdingPaidKrw,
    domesticTaxPaidKrw,
    totalTaxPaidKrw,
    grossEndingBalanceKrw,
    netAfterTaxKrw,
    vsDirectAdvantageKrw: 0, // populated after direct_only is known
    effectiveReturnPct,
    yearlyCurve,
  };
}

export function computeAccountEfficiencyGrade(score: number): ToolGrade {
  if (!Number.isFinite(score)) return 'D';
  if (score >= 90) return 'S';
  if (score >= 70) return 'A';
  if (score >= 45) return 'B';
  if (score >= 20) return 'C';
  return 'D';
}

export function simulateTaxSavingAccounts(
  rawInput: TaxSavingAccountsInput,
): TaxSavingAccountsResult {
  const safeRaw = rawInput ?? ({} as TaxSavingAccountsInput);
  const salaryBracket: SalaryBracket = Object.prototype.hasOwnProperty.call(
    SALARY_BRACKET_RULES,
    safeRaw.salaryBracket,
  )
    ? safeRaw.salaryBracket
    : 'under_50m';
  const withdrawalMode: WithdrawalMode =
    safeRaw.withdrawalMode === 'early_cancel' ? 'early_cancel' : 'pension_55';
  const selectedStrategy: AccountStrategyCode = Object.prototype.hasOwnProperty.call(
    ACCOUNT_STRATEGY_LABELS,
    safeRaw.selectedStrategy,
  )
    ? safeRaw.selectedStrategy
    : 'combo_optimal';

  const input: TaxSavingAccountsInput = {
    salaryBracket,
    monthlyContributionKrw: Math.round(
      clamp(safeRaw.monthlyContributionKrw, 100_000, 5_000_000, 500_000),
    ),
    horizonYears: Math.round(clamp(safeRaw.horizonYears, 3, 30, 15)),
    annualPriceReturnPct: Math.round(clamp(safeRaw.annualPriceReturnPct, 0, 20, 7.5) * 10) / 10,
    annualDividendYieldPct:
      Math.round(clamp(safeRaw.annualDividendYieldPct, 0, 10, 1.3) * 10) / 10,
    withdrawalMode,
    reinvestTaxCredit: Boolean(safeRaw.reinvestTaxCredit),
    enableIsaToPensionTransfer: Boolean(safeRaw.enableIsaToPensionTransfer),
    selectedStrategy,
    ...(typeof safeRaw.annualFeeRatePct === 'number' && Number.isFinite(safeRaw.annualFeeRatePct)
      ? { annualFeeRatePct: clamp(safeRaw.annualFeeRatePct, 0, 3, 0) }
      : {}),
  };

  const codes: readonly AccountStrategyCode[] = [
    'direct_only',
    'isa_only',
    'pension_only',
    'combo_optimal',
  ];

  const rawMap = {} as Record<AccountStrategyCode, StrategySimulationResult>;
  for (const code of codes) {
    rawMap[code] = simulateSingleStrategy(code, input);
  }

  const directNet = rawMap.direct_only.netAfterTaxKrw;
  for (const code of codes) {
    rawMap[code] = {
      ...rawMap[code],
      vsDirectAdvantageKrw: rawMap[code].netAfterTaxKrw - directNet,
    };
  }

  const orderedStrategies = [...Object.values(rawMap)].sort(
    (a, b) => b.netAfterTaxKrw - a.netAfterTaxKrw,
  );
  const bestStrategy = orderedStrategies[0]!;
  const worstStrategy = orderedStrategies[orderedStrategies.length - 1]!;
  const selectedResult = rawMap[input.selectedStrategy];

  const spread = bestStrategy.netAfterTaxKrw - worstStrategy.netAfterTaxKrw;
  const efficiencyScore =
    spread > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((selectedResult.netAfterTaxKrw - worstStrategy.netAfterTaxKrw) / spread) * 100),
          ),
        )
      : 100;

  const bracketRule = SALARY_BRACKET_RULES[input.salaryBracket];

  return {
    input,
    pensionCreditRatePct: Math.round(bracketRule.pensionCreditRate * 1000) / 10,
    isaTaxFreeLimitKrw: bracketRule.isaTaxFreeLimitKrw,
    isaTypeLabel: bracketRule.isaTypeLabel,
    strategies: rawMap,
    orderedStrategies,
    bestStrategy,
    worstStrategy,
    selectedResult,
    efficiencyScore,
    efficiencyBucket: toEfficiencyBucket(efficiencyScore),
    grade: computeAccountEfficiencyGrade(efficiencyScore),
    profileBand: input.salaryBracket,
    strategyCode: input.selectedStrategy,
  };
}
