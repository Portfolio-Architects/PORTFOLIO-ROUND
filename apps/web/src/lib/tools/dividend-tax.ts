export type NhisStatus = 'employee' | 'dependent' | 'local';

export type DividendPresetId =
  | 'monthly_1m'
  | 'near_20m'
  | 'over_30m'
  | 'retiree_dependent';

export const FINANCIAL_INCOME_THRESHOLD_KRW = 20_000_000;
export const NHIS_FINANCIAL_CLIFF_KRW = 10_000_000;
export const DEPENDENT_INCOME_LIMIT_KRW = 20_000_000;
export const DEPENDENT_HIGH_PROPERTY_LIMIT_KRW = 10_000_000;

export const DOMESTIC_WITHHOLDING_NATIONAL_RATE = 0.14;
export const DOMESTIC_WITHHOLDING_LOCAL_RATE = 0.014;
export const DOMESTIC_WITHHOLDING_TOTAL_RATE = 0.154;
export const US_DIVIDEND_WITHHOLDING_RATE = 0.15;
export const LOCAL_INCOME_TAX_RATE = 0.10;

// 2026 statutory gross-up rate for qualifying domestic corporate dividends (소득세법 제17조 제3항)
export const DIVIDEND_GROSS_UP_RATE_2026 = 0.10;

// 2026 statutory NHIS rate (7.19%) and Long-Term Care ratio (13.14% of NHIS)
export const NHIS_RATE_2026 = 0.0719;
export const LTC_RATIO_OF_NHIS_2026 = 0.1314;
export const EFFECTIVE_NHIS_RATE_2026 = NHIS_RATE_2026 * (1 + LTC_RATIO_OF_NHIS_2026);

// ISA general account benchmark for annual savings comparison
export const ISA_GENERAL_TAX_FREE_KRW = 2_000_000;
export const ISA_SEPARATE_TAX_RATE = 0.099;

export const MAX_INCOME_INPUT_KRW = 10_000_000_000;

export interface ProgressiveTaxBracket {
  readonly upperKrw: number;
  readonly rate: number;
  readonly deductionKrw: number;
  readonly label: string;
}

/**
 * 2026 Korean Income Tax Act Article 55 national progressive tax brackets.
 * Local income tax (10%) applies separately on top of national tax.
 */
export const INCOME_TAX_BRACKETS_2026: readonly ProgressiveTaxBracket[] = [
  { upperKrw: 14_000_000, rate: 0.06, deductionKrw: 0, label: '6% (지방세 포함 6.6%)' },
  { upperKrw: 50_000_000, rate: 0.15, deductionKrw: 1_260_000, label: '15% (지방세 포함 16.5%)' },
  { upperKrw: 88_000_000, rate: 0.24, deductionKrw: 5_760_000, label: '24% (지방세 포함 26.4%)' },
  { upperKrw: 150_000_000, rate: 0.35, deductionKrw: 15_440_000, label: '35% (지방세 포함 38.5%)' },
  { upperKrw: 300_000_000, rate: 0.38, deductionKrw: 19_940_000, label: '38% (지방세 포함 41.8%)' },
  { upperKrw: 500_000_000, rate: 0.40, deductionKrw: 25_940_000, label: '40% (지방세 포함 44.0%)' },
  { upperKrw: 1_000_000_000, rate: 0.42, deductionKrw: 35_940_000, label: '42% (지방세 포함 46.2%)' },
  { upperKrw: Number.POSITIVE_INFINITY, rate: 0.45, deductionKrw: 65_940_000, label: '45% (지방세 포함 49.5%)' },
] as const;

export interface HighDividendBracket {
  readonly lowerKrw: number;
  readonly upperKrw: number;
  readonly nationalRate: number;
}

/**
 * 2026 Special Separate Taxation for qualifying Korean high-dividend listed companies.
 * Local income tax (10%) is added separately (15.4% / 22.0% / 27.5% / 33.0%).
 */
export const HIGH_DIVIDEND_SEPARATE_BRACKETS_2026: readonly HighDividendBracket[] = [
  { lowerKrw: 0, upperKrw: 20_000_000, nationalRate: 0.14 },
  { lowerKrw: 20_000_000, upperKrw: 300_000_000, nationalRate: 0.20 },
  { lowerKrw: 300_000_000, upperKrw: 5_000_000_000, nationalRate: 0.25 },
  { lowerKrw: 5_000_000_000, upperKrw: Number.POSITIVE_INFINITY, nationalRate: 0.30 },
] as const;

export interface OtherIncomePreset {
  readonly id: string;
  readonly label: string;
  readonly taxableBaseKrw: number;
  readonly note: string;
}

export const OTHER_INCOME_PRESETS: readonly OtherIncomePreset[] = [
  { id: 'none', label: '없음', taxableBaseKrw: 0, note: '과표 0원' },
  { id: 'salary_50m', label: '연봉 5,000만', taxableBaseKrw: 28_000_000, note: '과표 약 2,800만 (15%)' },
  { id: 'salary_80m', label: '연봉 8,000만', taxableBaseKrw: 54_000_000, note: '과표 약 5,400만 (24%)' },
  { id: 'salary_120m', label: '연봉 1.2억', taxableBaseKrw: 90_000_000, note: '과표 약 9,000만 (35%)' },
  { id: 'salary_200m', label: '연봉 2억+', taxableBaseKrw: 160_000_000, note: '과표 약 1.6억 (38%)' },
] as const;

export interface DividendTaxInput {
  krDividendKrw: number;
  usDividendKrw: number;
  interestKrw: number;
  krDividendIsGrossUpEligible: boolean;
  otherTaxableIncomeKrw: number;
  nhisStatus: NhisStatus;
  otherNonSalaryIncomeKrw: number;
  highPropertyDependent: boolean;
}

export interface DividendPreset {
  readonly id: DividendPresetId;
  readonly label: string;
  readonly input: DividendTaxInput;
}

export const DIVIDEND_PRESETS: readonly DividendPreset[] = [
  {
    id: 'monthly_1m',
    label: '월배당 100만',
    input: { krDividendKrw: 6_000_000, usDividendKrw: 6_000_000, interestKrw: 0, krDividendIsGrossUpEligible: true, otherTaxableIncomeKrw: 28_000_000, nhisStatus: 'employee', otherNonSalaryIncomeKrw: 0, highPropertyDependent: false },
  },
  {
    id: 'near_20m',
    label: '2,000만 직전',
    input: { krDividendKrw: 9_500_000, usDividendKrw: 8_000_000, interestKrw: 2_000_000, krDividendIsGrossUpEligible: true, otherTaxableIncomeKrw: 54_000_000, nhisStatus: 'employee', otherNonSalaryIncomeKrw: 0, highPropertyDependent: false },
  },
  {
    id: 'over_30m',
    label: '연 3,000만 고배당',
    input: { krDividendKrw: 15_000_000, usDividendKrw: 12_000_000, interestKrw: 3_000_000, krDividendIsGrossUpEligible: true, otherTaxableIncomeKrw: 54_000_000, nhisStatus: 'employee', otherNonSalaryIncomeKrw: 0, highPropertyDependent: false },
  },
  {
    id: 'retiree_dependent',
    label: '은퇴 피부양자',
    input: { krDividendKrw: 10_000_000, usDividendKrw: 6_000_000, interestKrw: 5_000_000, krDividendIsGrossUpEligible: true, otherTaxableIncomeKrw: 0, nhisStatus: 'dependent', otherNonSalaryIncomeKrw: 0, highPropertyDependent: false },
  },
] as const;

export const NHIS_STATUS_LABELS: Record<NhisStatus, string> = {
  employee: '직장가입자',
  dependent: '피부양자',
  local: '지역가입자',
};

export interface HighDividendComparison {
  applicable: boolean;
  separateNationalTaxKrw: number;
  separateTotalTaxKrw: number;
  remainingFinancialTaxKrw: number;
  combinedTaxWithSeparateKrw: number;
  normalTotalTaxKrw: number;
  /** Positive means 2026 high-dividend separate taxation saves money vs normal comprehensive tax */
  savingsVsComprehensiveKrw: number;
  recommendedMode: 'high_dividend_separate' | 'comprehensive' | 'same';
}

export interface NhisImpactResult {
  status: NhisStatus;
  financialIncomeCountedKrw: number;
  crossed10mCliff: boolean;
  countedTotalIncomeKrw: number;
  thresholdKrw: number;
  headroomToThresholdKrw: number;
  excessOverThresholdKrw: number;
  losesDependentStatus: boolean;
  annualNhisPremiumKrw: number;
  annualLtcPremiumKrw: number;
  annualTotalNhisKrw: number;
  monthlyTotalNhisKrw: number;
}

export interface DividendTaxResult {
  input: DividendTaxInput;
  totalFinancialIncomeKrw: number;
  comprehensiveTaxTriggered: boolean;
  headroomTo20mKrw: number;
  excessOver20mKrw: number;
  headroomTo10mCliffKrw: number;
  domesticWithheldNationalKrw: number;
  domesticWithheldLocalKrw: number;
  domesticWithheldTotalKrw: number;
  usWithheldTaxKrw: number;
  totalWithheldTaxKrw: number;
  grossUpBaseKrw: number;
  grossUpAmountKrw: number;
  comparisonCalc1Krw: number;
  comparisonCalc2Krw: number;
  usedComparisonRule: 'none' | 'combined_calc1' | 'withholding_floor_calc2';
  dividendTaxCreditKrw: number;
  foreignTaxCreditKrw: number;
  additionalNationalTaxKrw: number;
  additionalLocalTaxKrw: number;
  additionalTotalTaxKrw: number;
  marginalNationalRatePct: number;
  totalTaxKrw: number;
  nhisImpact: NhisImpactResult;
  totalBurdenKrw: number;
  effectiveTaxRatePct: number;
  effectiveTotalBurdenPct: number;
  annualNetAfterAllKrw: number;
  monthlyNetAfterAllKrw: number;
  highDividendComparison: HighDividendComparison;
  isaEstimatedAnnualSavingsKrw: number;
}

function clampKrw(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(MAX_INCOME_INPUT_KRW, Math.round(num));
}

function normalizeNhisStatus(raw: unknown): NhisStatus {
  if (raw === 'dependent' || raw === 'local' || raw === 'employee') return raw;
  return 'employee';
}

export function normalizeDividendTaxInput(
  raw?: Partial<DividendTaxInput> | null,
): DividendTaxInput {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    krDividendKrw: clampKrw(src.krDividendKrw, 0),
    usDividendKrw: clampKrw(src.usDividendKrw, 0),
    interestKrw: clampKrw(src.interestKrw, 0),
    krDividendIsGrossUpEligible: src.krDividendIsGrossUpEligible !== false,
    otherTaxableIncomeKrw: clampKrw(src.otherTaxableIncomeKrw, 0),
    nhisStatus: normalizeNhisStatus(src.nhisStatus),
    otherNonSalaryIncomeKrw: clampKrw(src.otherNonSalaryIncomeKrw, 0),
    highPropertyDependent: src.highPropertyDependent === true,
  };
}

/**
 * Computes piecewise-continuous 2026 Korean national progressive income tax (소득세법 제55조).
 */
export function calculateProgressiveIncomeTax(taxableBaseKrw: number): number {
  if (!Number.isFinite(taxableBaseKrw) || taxableBaseKrw <= 0) return 0;
  let remaining = taxableBaseKrw;
  let lower = 0;
  let tax = 0;

  for (const bracket of INCOME_TAX_BRACKETS_2026) {
    if (remaining <= 0) break;
    const width = Number.isFinite(bracket.upperKrw)
      ? Math.max(0, bracket.upperKrw - lower)
      : remaining;
    const taxableInBracket = Math.min(remaining, width);
    tax += taxableInBracket * bracket.rate;
    remaining -= taxableInBracket;
    lower = bracket.upperKrw;
  }

  return Math.round(tax);
}

export function resolveMarginalNationalRatePct(taxableBaseKrw: number): number {
  const safeBase = Number.isFinite(taxableBaseKrw) ? Math.max(0, taxableBaseKrw) : 0;
  for (const bracket of INCOME_TAX_BRACKETS_2026) {
    if (safeBase <= bracket.upperKrw) {
      return Math.round(bracket.rate * 100);
    }
  }
  return 45;
}

/**
 * Computes 2026 high-dividend special separate tax (national + 10% local income tax).
 */
export function calculateHighDividendSeparateTax(krDividendKrw: number): {
  nationalTaxKrw: number;
  localTaxKrw: number;
  totalTaxKrw: number;
} {
  const safeDiv = clampKrw(krDividendKrw, 0);
  if (safeDiv <= 0) {
    return { nationalTaxKrw: 0, localTaxKrw: 0, totalTaxKrw: 0 };
  }
  let national = 0;
  for (const bracket of HIGH_DIVIDEND_SEPARATE_BRACKETS_2026) {
    if (safeDiv <= bracket.lowerKrw) break;
    const slice = Math.min(safeDiv, bracket.upperKrw) - bracket.lowerKrw;
    national += Math.max(0, slice) * bracket.nationalRate;
  }
  const nationalTaxKrw = Math.round(national);
  const localTaxKrw = Math.round(nationalTaxKrw * LOCAL_INCOME_TAX_RATE);
  return {
    nationalTaxKrw,
    localTaxKrw,
    totalTaxKrw: nationalTaxKrw + localTaxKrw,
  };
}

interface CoreTaxOutcome {
  totalFinancialIncomeKrw: number;
  comprehensiveTaxTriggered: boolean;
  excessOver20mKrw: number;
  domesticWithheldNationalKrw: number;
  domesticWithheldLocalKrw: number;
  domesticWithheldTotalKrw: number;
  usWithheldTaxKrw: number;
  totalWithheldTaxKrw: number;
  grossUpBaseKrw: number;
  grossUpAmountKrw: number;
  comparisonCalc1Krw: number;
  comparisonCalc2Krw: number;
  usedComparisonRule: 'none' | 'combined_calc1' | 'withholding_floor_calc2';
  dividendTaxCreditKrw: number;
  foreignTaxCreditKrw: number;
  additionalNationalTaxKrw: number;
  additionalLocalTaxKrw: number;
  additionalTotalTaxKrw: number;
  marginalNationalRatePct: number;
  totalTaxKrw: number;
}

function computeCoreFinancialTax(params: {
  krDividendKrw: number;
  usDividendKrw: number;
  interestKrw: number;
  krDividendIsGrossUpEligible: boolean;
  otherTaxableIncomeKrw: number;
}): CoreTaxOutcome {
  const { krDividendKrw, usDividendKrw, interestKrw, krDividendIsGrossUpEligible, otherTaxableIncomeKrw } =
    params;

  const totalFinancialIncomeKrw = krDividendKrw + usDividendKrw + interestKrw;
  const domesticBase = krDividendKrw + interestKrw;
  const domesticWithheldNationalKrw = Math.round(domesticBase * DOMESTIC_WITHHOLDING_NATIONAL_RATE);
  const domesticWithheldLocalKrw = Math.round(domesticBase * DOMESTIC_WITHHOLDING_LOCAL_RATE);
  const domesticWithheldTotalKrw = domesticWithheldNationalKrw + domesticWithheldLocalKrw;
  const usWithheldTaxKrw = Math.round(usDividendKrw * US_DIVIDEND_WITHHOLDING_RATE);
  const totalWithheldTaxKrw = domesticWithheldTotalKrw + usWithheldTaxKrw;

  if (totalFinancialIncomeKrw <= FINANCIAL_INCOME_THRESHOLD_KRW) {
    return {
      totalFinancialIncomeKrw,
      comprehensiveTaxTriggered: false,
      excessOver20mKrw: 0,
      domesticWithheldNationalKrw,
      domesticWithheldLocalKrw,
      domesticWithheldTotalKrw,
      usWithheldTaxKrw,
      totalWithheldTaxKrw,
      grossUpBaseKrw: 0,
      grossUpAmountKrw: 0,
      comparisonCalc1Krw: 0,
      comparisonCalc2Krw: 0,
      usedComparisonRule: 'none',
      dividendTaxCreditKrw: 0,
      foreignTaxCreditKrw: 0,
      additionalNationalTaxKrw: 0,
      additionalLocalTaxKrw: 0,
      additionalTotalTaxKrw: 0,
      marginalNationalRatePct: resolveMarginalNationalRatePct(otherTaxableIncomeKrw),
      totalTaxKrw: totalWithheldTaxKrw,
    };
  }

  const excessOver20mKrw = totalFinancialIncomeKrw - FINANCIAL_INCOME_THRESHOLD_KRW;
  const grossUpEligibleDividend = krDividendIsGrossUpEligible ? krDividendKrw : 0;
  // Interest & non-gross-up dividends fill the first 20M slice first (taxpayer-favorable statutory order)
  const grossUpBaseKrw = Math.min(excessOver20mKrw, grossUpEligibleDividend);
  const grossUpAmountKrw = Math.round(grossUpBaseKrw * DIVIDEND_GROSS_UP_RATE_2026);

  const otherOnlyTaxKrw = calculateProgressiveIncomeTax(otherTaxableIncomeKrw);
  const combinedTaxableBaseKrw = otherTaxableIncomeKrw + excessOver20mKrw + grossUpAmountKrw;

  // Income Tax Act Article 62 comparison taxation (national tax)
  const comparisonCalc1Krw =
    calculateProgressiveIncomeTax(combinedTaxableBaseKrw) +
    Math.round(FINANCIAL_INCOME_THRESHOLD_KRW * DOMESTIC_WITHHOLDING_NATIONAL_RATE);
  const comparisonCalc2Krw =
    otherOnlyTaxKrw + Math.round(totalFinancialIncomeKrw * DOMESTIC_WITHHOLDING_NATIONAL_RATE);

  const usedComparisonRule =
    comparisonCalc1Krw > comparisonCalc2Krw ? 'combined_calc1' : 'withholding_floor_calc2';
  const finalCalculatedNationalKrw = Math.max(comparisonCalc1Krw, comparisonCalc2Krw);
  const marginalNationalBeforeCreditsKrw = Math.max(0, finalCalculatedNationalKrw - otherOnlyTaxKrw);

  // Article 56 dividend tax credit limit under comparison taxation
  const dividendCreditLimitKrw = Math.max(0, comparisonCalc1Krw - comparisonCalc2Krw);
  const dividendTaxCreditKrw = Math.min(grossUpAmountKrw, dividendCreditLimitKrw);

  // Article 57 foreign tax credit limit for US dividend 15% withholding
  const totalDenominatorKrw = otherTaxableIncomeKrw + totalFinancialIncomeKrw + grossUpAmountKrw;
  const foreignCreditLimitKrw =
    usDividendKrw > 0 && totalDenominatorKrw > 0
      ? Math.round(finalCalculatedNationalKrw * (usDividendKrw / totalDenominatorKrw))
      : 0;
  const foreignTaxCreditKrw = Math.min(usWithheldTaxKrw, foreignCreditLimitKrw);

  const additionalNationalTaxKrw = Math.max(
    0,
    marginalNationalBeforeCreditsKrw -
      dividendTaxCreditKrw -
      foreignTaxCreditKrw -
      domesticWithheldNationalKrw,
  );
  const additionalLocalTaxKrw = Math.round(additionalNationalTaxKrw * LOCAL_INCOME_TAX_RATE);
  const additionalTotalTaxKrw = additionalNationalTaxKrw + additionalLocalTaxKrw;

  return {
    totalFinancialIncomeKrw,
    comprehensiveTaxTriggered: true,
    excessOver20mKrw,
    domesticWithheldNationalKrw,
    domesticWithheldLocalKrw,
    domesticWithheldTotalKrw,
    usWithheldTaxKrw,
    totalWithheldTaxKrw,
    grossUpBaseKrw,
    grossUpAmountKrw,
    comparisonCalc1Krw,
    comparisonCalc2Krw,
    usedComparisonRule,
    dividendTaxCreditKrw,
    foreignTaxCreditKrw,
    additionalNationalTaxKrw,
    additionalLocalTaxKrw,
    additionalTotalTaxKrw,
    marginalNationalRatePct: resolveMarginalNationalRatePct(combinedTaxableBaseKrw),
    totalTaxKrw: totalWithheldTaxKrw + additionalTotalTaxKrw,
  };
}

function computeNhisImpact(
  input: DividendTaxInput,
  totalFinancialIncomeKrw: number,
): NhisImpactResult {
  const crossed10mCliff = totalFinancialIncomeKrw > NHIS_FINANCIAL_CLIFF_KRW;
  // NHIS counts financial income as 0 if <= 10M KRW, and counts the ENTIRE amount if > 10M KRW
  const financialIncomeCountedKrw = crossed10mCliff ? totalFinancialIncomeKrw : 0;
  const countedTotalIncomeKrw = financialIncomeCountedKrw + input.otherNonSalaryIncomeKrw;

  if (input.nhisStatus === 'employee') {
    const thresholdKrw = FINANCIAL_INCOME_THRESHOLD_KRW;
    const excessOverThresholdKrw = Math.max(0, countedTotalIncomeKrw - thresholdKrw);
    const annualNhisPremiumKrw = Math.round(excessOverThresholdKrw * NHIS_RATE_2026);
    const annualLtcPremiumKrw = Math.round(annualNhisPremiumKrw * LTC_RATIO_OF_NHIS_2026);
    const annualTotalNhisKrw = annualNhisPremiumKrw + annualLtcPremiumKrw;
    return {
      status: 'employee',
      financialIncomeCountedKrw,
      crossed10mCliff,
      countedTotalIncomeKrw,
      thresholdKrw,
      headroomToThresholdKrw: Math.max(0, thresholdKrw - countedTotalIncomeKrw),
      excessOverThresholdKrw,
      losesDependentStatus: false,
      annualNhisPremiumKrw,
      annualLtcPremiumKrw,
      annualTotalNhisKrw,
      monthlyTotalNhisKrw: Math.round(annualTotalNhisKrw / 12),
    };
  }

  if (input.nhisStatus === 'dependent') {
    const thresholdKrw = input.highPropertyDependent
      ? DEPENDENT_HIGH_PROPERTY_LIMIT_KRW
      : DEPENDENT_INCOME_LIMIT_KRW;
    const losesDependentStatus = countedTotalIncomeKrw > thresholdKrw;
    const excessOverThresholdKrw = Math.max(0, countedTotalIncomeKrw - thresholdKrw);
    // When losing dependent status, local subscriber income premium applies to the entire counted income
    const annualNhisPremiumKrw = losesDependentStatus
      ? Math.round(countedTotalIncomeKrw * NHIS_RATE_2026)
      : 0;
    const annualLtcPremiumKrw = Math.round(annualNhisPremiumKrw * LTC_RATIO_OF_NHIS_2026);
    const annualTotalNhisKrw = annualNhisPremiumKrw + annualLtcPremiumKrw;
    return {
      status: 'dependent',
      financialIncomeCountedKrw,
      crossed10mCliff,
      countedTotalIncomeKrw,
      thresholdKrw,
      headroomToThresholdKrw: Math.max(0, thresholdKrw - countedTotalIncomeKrw),
      excessOverThresholdKrw,
      losesDependentStatus,
      annualNhisPremiumKrw,
      annualLtcPremiumKrw,
      annualTotalNhisKrw,
      monthlyTotalNhisKrw: Math.round(annualTotalNhisKrw / 12),
    };
  }

  // Local subscriber: financial income <= 10M KRW is excluded; > 10M KRW counts ENTIRE amount
  const thresholdKrw = NHIS_FINANCIAL_CLIFF_KRW;
  const excessOverThresholdKrw = Math.max(0, totalFinancialIncomeKrw - thresholdKrw);
  const annualNhisPremiumKrw = Math.round(financialIncomeCountedKrw * NHIS_RATE_2026);
  const annualLtcPremiumKrw = Math.round(annualNhisPremiumKrw * LTC_RATIO_OF_NHIS_2026);
  const annualTotalNhisKrw = annualNhisPremiumKrw + annualLtcPremiumKrw;
  return {
    status: 'local',
    financialIncomeCountedKrw,
    crossed10mCliff,
    countedTotalIncomeKrw,
    thresholdKrw,
    headroomToThresholdKrw: Math.max(0, thresholdKrw - totalFinancialIncomeKrw),
    excessOverThresholdKrw,
    losesDependentStatus: false,
    annualNhisPremiumKrw,
    annualLtcPremiumKrw,
    annualTotalNhisKrw,
    monthlyTotalNhisKrw: Math.round(annualTotalNhisKrw / 12),
  };
}

/**
 * Full 2026 Korean dividend tax, comprehensive financial income taxation,
 * high-dividend separate taxation comparison, and NHIS impact calculator.
 */
export function calculateDividendTax(rawInput?: Partial<DividendTaxInput> | null): DividendTaxResult {
  const input = normalizeDividendTaxInput(rawInput);
  const core = computeCoreFinancialTax({
    krDividendKrw: input.krDividendKrw,
    usDividendKrw: input.usDividendKrw,
    interestKrw: input.interestKrw,
    krDividendIsGrossUpEligible: input.krDividendIsGrossUpEligible,
    otherTaxableIncomeKrw: input.otherTaxableIncomeKrw,
  });

  const nhisImpact = computeNhisImpact(input, core.totalFinancialIncomeKrw);
  const totalBurdenKrw = core.totalTaxKrw + nhisImpact.annualTotalNhisKrw;
  const annualNetAfterAllKrw = Math.max(0, core.totalFinancialIncomeKrw - totalBurdenKrw);
  const monthlyNetAfterAllKrw = Math.round(annualNetAfterAllKrw / 12);

  const effectiveTaxRatePct =
    core.totalFinancialIncomeKrw > 0
      ? Number(((core.totalTaxKrw / core.totalFinancialIncomeKrw) * 100).toFixed(1))
      : 0;
  const effectiveTotalBurdenPct =
    core.totalFinancialIncomeKrw > 0
      ? Number(((totalBurdenKrw / core.totalFinancialIncomeKrw) * 100).toFixed(1))
      : 0;

  // 2026 High-dividend separate taxation comparison (applicable when domestic dividend > 0 & total > 20M)
  const highDivSpec = calculateHighDividendSeparateTax(input.krDividendKrw);
  const remainingWithoutKrDiv = computeCoreFinancialTax({
    krDividendKrw: 0,
    usDividendKrw: input.usDividendKrw,
    interestKrw: input.interestKrw,
    krDividendIsGrossUpEligible: false,
    otherTaxableIncomeKrw: input.otherTaxableIncomeKrw,
  });
  const combinedTaxWithSeparateKrw = highDivSpec.totalTaxKrw + remainingWithoutKrDiv.totalTaxKrw;
  const savingsVsComprehensiveKrw = core.totalTaxKrw - combinedTaxWithSeparateKrw;
  const highDividendComparison: HighDividendComparison = {
    applicable: input.krDividendKrw > 0 && core.comprehensiveTaxTriggered,
    separateNationalTaxKrw: highDivSpec.nationalTaxKrw,
    separateTotalTaxKrw: highDivSpec.totalTaxKrw,
    remainingFinancialTaxKrw: remainingWithoutKrDiv.totalTaxKrw,
    combinedTaxWithSeparateKrw,
    normalTotalTaxKrw: core.totalTaxKrw,
    savingsVsComprehensiveKrw,
    recommendedMode:
      savingsVsComprehensiveKrw > 0
        ? 'high_dividend_separate'
        : savingsVsComprehensiveKrw < 0
          ? 'comprehensive'
          : 'same',
  };

  // Estimate annual savings if domestic dividend & interest were sheltered inside a brokerage ISA
  // (up to 2M tax-free, excess 9.9% separate taxation, completely excluded from 20M comprehensive & NHIS)
  const domesticShelteredKrw = input.krDividendKrw + input.interestKrw;
  const isaDomesticTaxKrw = Math.round(
    Math.max(0, domesticShelteredKrw - ISA_GENERAL_TAX_FREE_KRW) * ISA_SEPARATE_TAX_RATE,
  );
  const onlyUsCore = computeCoreFinancialTax({
    krDividendKrw: 0,
    usDividendKrw: input.usDividendKrw,
    interestKrw: 0,
    krDividendIsGrossUpEligible: false,
    otherTaxableIncomeKrw: input.otherTaxableIncomeKrw,
  });
  const onlyUsNhis = computeNhisImpact(input, input.usDividendKrw);
  const burdenWithIsaKrw = isaDomesticTaxKrw + onlyUsCore.totalTaxKrw + onlyUsNhis.annualTotalNhisKrw;
  const isaEstimatedAnnualSavingsKrw = Math.max(0, totalBurdenKrw - burdenWithIsaKrw);

  return {
    input,
    totalFinancialIncomeKrw: core.totalFinancialIncomeKrw,
    comprehensiveTaxTriggered: core.comprehensiveTaxTriggered,
    headroomTo20mKrw: Math.max(0, FINANCIAL_INCOME_THRESHOLD_KRW - core.totalFinancialIncomeKrw),
    excessOver20mKrw: core.excessOver20mKrw,
    headroomTo10mCliffKrw: Math.max(0, NHIS_FINANCIAL_CLIFF_KRW - core.totalFinancialIncomeKrw),
    domesticWithheldNationalKrw: core.domesticWithheldNationalKrw,
    domesticWithheldLocalKrw: core.domesticWithheldLocalKrw,
    domesticWithheldTotalKrw: core.domesticWithheldTotalKrw,
    usWithheldTaxKrw: core.usWithheldTaxKrw,
    totalWithheldTaxKrw: core.totalWithheldTaxKrw,
    grossUpBaseKrw: core.grossUpBaseKrw,
    grossUpAmountKrw: core.grossUpAmountKrw,
    comparisonCalc1Krw: core.comparisonCalc1Krw,
    comparisonCalc2Krw: core.comparisonCalc2Krw,
    usedComparisonRule: core.usedComparisonRule,
    dividendTaxCreditKrw: core.dividendTaxCreditKrw,
    foreignTaxCreditKrw: core.foreignTaxCreditKrw,
    additionalNationalTaxKrw: core.additionalNationalTaxKrw,
    additionalLocalTaxKrw: core.additionalLocalTaxKrw,
    additionalTotalTaxKrw: core.additionalTotalTaxKrw,
    marginalNationalRatePct: core.marginalNationalRatePct,
    totalTaxKrw: core.totalTaxKrw,
    nhisImpact,
    totalBurdenKrw,
    effectiveTaxRatePct,
    effectiveTotalBurdenPct,
    annualNetAfterAllKrw,
    monthlyNetAfterAllKrw,
    highDividendComparison,
    isaEstimatedAnnualSavingsKrw,
  };
}

function parseManParam(raw: string | null): number | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^(?:\d{1,7}|\d{1,3}(?:,\d{3})+)$/.test(trimmed)) return undefined;
  const num = Number(trimmed.replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.min(MAX_INCOME_INPUT_KRW, Math.round(num * 10_000));
}

/**
 * Parses safe URL search params (`?kr=1500&us=1200&int=300&other=5400&ins=employee&gu=1&ns=0&hp=0`)
 * where currency values are expressed in 만 원 (10,000 KRW) for compact share links.
 */
export function parseDividendTaxQuery(
  searchParams: URLSearchParams,
): Partial<DividendTaxInput> | null {
  if (!searchParams) return null;
  const kr = parseManParam(searchParams.get('kr'));
  const us = parseManParam(searchParams.get('us'));
  const interest = parseManParam(searchParams.get('int'));
  const other = parseManParam(searchParams.get('other'));
  const ns = parseManParam(searchParams.get('ns'));
  const insRaw = searchParams.get('ins');
  const guRaw = searchParams.get('gu');
  const hpRaw = searchParams.get('hp');

  const hasAny =
    kr !== undefined ||
    us !== undefined ||
    interest !== undefined ||
    other !== undefined ||
    ns !== undefined ||
    insRaw === 'employee' ||
    insRaw === 'dependent' ||
    insRaw === 'local';

  if (!hasAny) return null;

  return {
    ...(kr !== undefined ? { krDividendKrw: kr } : {}),
    ...(us !== undefined ? { usDividendKrw: us } : {}),
    ...(interest !== undefined ? { interestKrw: interest } : {}),
    ...(other !== undefined ? { otherTaxableIncomeKrw: other } : {}),
    ...(ns !== undefined ? { otherNonSalaryIncomeKrw: ns } : {}),
    ...(insRaw === 'employee' || insRaw === 'dependent' || insRaw === 'local'
      ? { nhisStatus: insRaw }
      : {}),
    ...(guRaw === '0' ? { krDividendIsGrossUpEligible: false } : {}),
    ...(hpRaw === '1' ? { highPropertyDependent: true } : {}),
  };
}

export function buildDividendTaxPresetUrl(origin: string, input: DividendTaxInput): string {
  const safeOrigin = origin.replace(/\/+$/, '');
  const norm = normalizeDividendTaxInput(input);
  const params = new URLSearchParams();
  params.set('kr', String(Math.round(norm.krDividendKrw / 10_000)));
  params.set('us', String(Math.round(norm.usDividendKrw / 10_000)));
  params.set('int', String(Math.round(norm.interestKrw / 10_000)));
  params.set('other', String(Math.round(norm.otherTaxableIncomeKrw / 10_000)));
  params.set('ins', norm.nhisStatus);
  if (!norm.krDividendIsGrossUpEligible) params.set('gu', '0');
  if (norm.otherNonSalaryIncomeKrw > 0) params.set('ns', String(Math.round(norm.otherNonSalaryIncomeKrw / 10_000)));
  if (norm.nhisStatus === 'dependent' && norm.highPropertyDependent) params.set('hp', '1');
  return `${safeOrigin}/tools/dividend-tax?${params.toString()}`;
}

export interface DividendTaxShareSummary {
  kind: 'dividend_tax';
  nhisStatus: NhisStatus;
  comprehensiveTaxTriggered: boolean;
  crossed10mCliff: boolean;
  losesDependentStatus: boolean;
  effectiveTaxRatePct: number;
  effectiveTotalBurdenPct: number;
  recommendedHighDivSeparate: boolean;
}

function clampTenths(val: number, maxTenths: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(maxTenths, Math.max(0, Math.round(val * 10)));
}

function parseStrictTenths(raw: string | null, maxTenths: number): number | null {
  if (!raw || !/^\d{1,4}$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maxTenths) return null;
  return Number((parsed / 10).toFixed(1));
}

function sanitizeShareOrigin(origin: string): string {
  try {
    const parsed = new URL(origin.trim());
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password) {
      return parsed.origin;
    }
  } catch { /* fall back */ }
  return 'https://roundfolio.net';
}

export function buildDividendTaxShareUrl(origin: string, result: DividendTaxResult): string {
  const sp = new URLSearchParams({
    sh: '1',
    ins: normalizeNhisStatus(result.input.nhisStatus),
    ct: result.comprehensiveTaxTriggered ? '1' : '0',
    cl: result.nhisImpact.crossed10mCliff ? '1' : '0',
    ld: result.nhisImpact.losesDependentStatus ? '1' : '0',
    tr: String(clampTenths(result.effectiveTaxRatePct, 600)),
    br: String(clampTenths(result.effectiveTotalBurdenPct, 800)),
    hd: result.highDividendComparison.applicable && result.highDividendComparison.recommendedMode === 'high_dividend_separate' ? '1' : '0',
  });
  return `${sanitizeShareOrigin(origin)}/tools/dividend-tax?${sp.toString()}`;
}

export function parseDividendTaxShare(searchParams: URLSearchParams | null | undefined): DividendTaxShareSummary | null {
  if (!searchParams || searchParams.get('sh') !== '1') return null;
  const ins = searchParams.get('ins');
  const ct = searchParams.get('ct');
  const cl = searchParams.get('cl');
  const ld = searchParams.get('ld');
  const hd = searchParams.get('hd');
  const tr = parseStrictTenths(searchParams.get('tr'), 600);
  const br = parseStrictTenths(searchParams.get('br'), 800);
  if ((ins !== 'employee' && ins !== 'dependent' && ins !== 'local') || (ct !== '0' && ct !== '1') || (cl !== '0' && cl !== '1') || (ld !== '0' && ld !== '1') || (hd !== '0' && hd !== '1') || tr === null || br === null) {
    return null;
  }
  return {
    kind: 'dividend_tax',
    nhisStatus: ins,
    comprehensiveTaxTriggered: ct === '1',
    crossed10mCliff: cl === '1',
    losesDependentStatus: ld === '1',
    effectiveTaxRatePct: tr,
    effectiveTotalBurdenPct: br,
    recommendedHighDivSeparate: hd === '1',
  };
}

export function buildDividendTaxShareText(
  result: DividendTaxResult,
  shareUrl: string,
  options?: { includeUrl?: boolean },
): string {
  const statusLabel = NHIS_STATUS_LABELS[result.nhisImpact.status];
  const taxLine = result.comprehensiveTaxTriggered ? '금융소득종합과세 대상' : '분리과세 종결 구간';
  const nhisLine = result.nhisImpact.losesDependentStatus
    ? '건보 피부양자 탈락 위험'
    : result.nhisImpact.crossed10mCliff
      ? '건보료 금융소득 합산 구간'
      : '건보료 미반영 구간';
  const lines = [
    `[라운드 배당소득세 건보료 계산기] ${statusLabel} 점검 결과`,
    `실효 총부담률 ${result.effectiveTotalBurdenPct.toFixed(1)}% (세금 ${result.effectiveTaxRatePct.toFixed(1)}%)`,
    `판정: ${taxLine}, ${nhisLine}`,
  ];
  if (result.highDividendComparison.applicable && result.highDividendComparison.recommendedMode === 'high_dividend_separate') {
    lines.push('2026 고배당 분리과세 특례 유리');
  }
  if (options?.includeUrl !== false) lines.push(`직접 계산해 보기: ${shareUrl}`);
  return lines.join('\n');
}

export function buildDividendTaxShareOgMeta(origin: string, share: DividendTaxShareSummary) {
  const statusLabel = NHIS_STATUS_LABELS[share.nhisStatus];
  const taxSummary = share.comprehensiveTaxTriggered ? '금융소득종합과세 대상' : '분리과세 종결';
  const nhisSummary = share.losesDependentStatus ? '피부양자 탈락 주의' : share.crossed10mCliff ? '건보료 합산 구간' : '건보료 미반영';
  const sp = new URLSearchParams({
    sh: '1', ins: share.nhisStatus, ct: share.comprehensiveTaxTriggered ? '1' : '0',
    cl: share.crossed10mCliff ? '1' : '0', ld: share.losesDependentStatus ? '1' : '0',
    tr: String(clampTenths(share.effectiveTaxRatePct, 600)),
    br: String(clampTenths(share.effectiveTotalBurdenPct, 800)),
    hd: share.recommendedHighDivSeparate ? '1' : '0',
  });
  return {
    ogTitle: `${statusLabel} 배당 건보료 실효 부담률 ${share.effectiveTotalBurdenPct.toFixed(1)}% | 라운드`,
    ogDescription: `${taxSummary}, ${nhisSummary}. 실제 배당금과 연봉 노출 없이 내 실효 세율과 건보료 부담을 비교해 보세요.`,
    ogImage: '/og/tools-dividend-tax.png',
    ogUrl: `${sanitizeShareOrigin(origin)}/tools/dividend-tax?${sp.toString()}`,
    ogImageAlt: `${statusLabel} 배당소득세 건보료 점검 결과`,
  };
}
