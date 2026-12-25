import {
  DOMESTIC_WITHHOLDING_TOTAL_RATE,
  resolveMarginalNationalRatePct,
} from './dividend-tax.js';
import { formatKrwKorean } from './format-krw.js';
import type { ShareCardPayload } from './share-card-canvas.js';
import {
  DIRECT_ANNUAL_DEDUCTION_KRW,
  DIRECT_CGT_RATE,
  ISA_ANNUAL_LIMIT_KRW,
  ISA_CYCLE_YEARS,
  ISA_EXCESS_TAX_RATE,
  US_DIVIDEND_WITHHOLDING_RATE,
} from './tax-saving-accounts.js';
import {
  buildConditionShareUrl,
  parseBoolFlag,
  parseBoundedFloat,
  parseBoundedInt,
} from './url-state.js';
import type { ToolGrade } from './us-stock-tax.js';

export const PRODUCTIVE_ISA_AS_OF = '2026-12-25';
export const PRODUCTIVE_ISA_SOURCE =
  '2026년 12월 2일 국회 본회의 통과 조세특례제한법 (2027년 1월 1일 시행)';

export const PRODUCTIVE_ISA_ANNUAL_CAP_KRW = 20_000_000;
export const PRODUCTIVE_ISA_LIFETIME_CAP_KRW = 200_000_000;
export const EXISTING_ISA_ANNUAL_CAP_KRW = ISA_ANNUAL_LIMIT_KRW;
export const EXISTING_ISA_LIFETIME_CAP_KRW = 100_000_000;
export const YOUTH_ISA_MIN_AGE = 15;
export const YOUTH_ISA_MAX_AGE = 34;
export const YOUTH_ISA_MAX_MILITARY_YEARS = 6;
export const YOUTH_ISA_SALARY_CAP_KRW = 75_000_000;
export const YOUTH_ISA_DEDUCTION_RATE = 0.10;
export const YOUTH_ISA_DEDUCTION_MAX_KRW = 2_000_000;
export const EXISTING_ISA_LOW_INCOME_SALARY_CAP_KRW = 50_000_000;
export const EXISTING_ISA_GENERAL_TAX_FREE_KRW = 2_000_000;
export const EXISTING_ISA_LOW_INCOME_TAX_FREE_KRW = 4_000_000;

const DOMESTIC_PRICE_GROWTH_PCT = 4.0;
const US_ETF_PRICE_GROWTH_PCT = 7.5;
const US_ETF_DIVIDEND_YIELD_PCT = 1.3;

export type ProductiveIsaTier = 'youth' | 'national_growth' | 'ineligible';

export interface ProductiveIsaInput {
  age: number;
  salaryMan: number;
  militaryYears: number;
  finTaxSubject: boolean;
  annualBudgetMan: number;
  usEtfSharePct: number;
  dividendYieldPct: number;
  years: number;
}

export interface ProductiveIsaEligibility {
  eligibleForProductiveIsa: boolean;
  tier: ProductiveIsaTier;
  tierLabel: string;
  effectiveAge: number;
  existingIsaTypeLabel: string;
  existingIsaTaxFreeLimitKrw: number;
  estimatedTaxableBaseKrw: number;
  marginalRateWithLocalPct: number;
  reason: string;
}

export interface ProductiveIsaScenarioResult {
  code: 'dual_track' | 'existing_isa_only' | 'general_only';
  label: string;
  totalPrincipalKrw: number;
  totalTaxPaidKrw: number;
  youthDeductionSavedKrw: number;
  netAfterTaxKrw: number;
  vsGeneralKrw: number;
}

export interface ProductiveIsaAllocation {
  annualTargetUsKrw: number;
  annualTargetDomesticKrw: number;
  annualToExistingIsaKrw: number;
  annualToProductiveIsaKrw: number;
  annualToGeneralKrw: number;
  totalExistingIsaPrincipalKrw: number;
  totalProductiveIsaPrincipalKrw: number;
  totalGeneralPrincipalKrw: number;
}

export interface ProductiveIsaResult {
  asOf: string;
  source: string;
  input: ProductiveIsaInput;
  eligibility: ProductiveIsaEligibility;
  allocation: ProductiveIsaAllocation;
  annualYouthDeductionBaseKrw: number;
  annualYouthTaxSavingKrw: number;
  cumulativeYouthTaxSavingKrw: number;
  cumulativeDividendTaxSavingKrw: number;
  advantageVsSingleIsaKrw: number;
  advantageVsGeneralKrw: number;
  scenarios: {
    dualTrack: ProductiveIsaScenarioResult;
    existingIsaOnly: ProductiveIsaScenarioResult;
    generalOnly: ProductiveIsaScenarioResult;
  };
  orderedScenarios: readonly ProductiveIsaScenarioResult[];
  recommendationHeadline: string;
  caveats: readonly string[];
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * Estimates Korean taxable income base from total salary (소득세법 제47조 근로소득공제 + 기본공제 + 4대보험).
 */
export function estimateTaxableBaseFromSalaryKrw(salaryKrw: number): number {
  const s = Math.max(0, salaryKrw);
  let earnedDeduction: number;
  if (s <= 5_000_000) {
    earnedDeduction = s * 0.7;
  } else if (s <= 15_000_000) {
    earnedDeduction = 3_500_000 + (s - 5_000_000) * 0.4;
  } else if (s <= 45_000_000) {
    earnedDeduction = 7_500_000 + (s - 15_000_000) * 0.15;
  } else if (s <= 100_000_000) {
    earnedDeduction = 12_000_000 + (s - 45_000_000) * 0.05;
  } else {
    earnedDeduction = Math.min(20_000_000, 14_750_000 + (s - 100_000_000) * 0.02);
  }
  const basicAndSocial = 1_500_000 + Math.min(s * 0.09, 7_500_000);
  return Math.max(0, Math.round(s - earnedDeduction - basicAndSocial));
}

export function normalizeProductiveIsaInput(
  raw?: Partial<ProductiveIsaInput> | null,
): ProductiveIsaInput {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    age: Math.round(clampNum(src.age, 15, 80, 30)),
    salaryMan: Math.round(clampNum(src.salaryMan, 0, 30_000, 5_000)),
    militaryYears: Math.round(clampNum(src.militaryYears, 0, YOUTH_ISA_MAX_MILITARY_YEARS, 0)),
    finTaxSubject: src.finTaxSubject === true,
    annualBudgetMan: Math.round(clampNum(src.annualBudgetMan, 100, 6_000, 2_400)),
    usEtfSharePct: Math.round(clampNum(src.usEtfSharePct, 0, 100, 60)),
    dividendYieldPct: Math.round(clampNum(src.dividendYieldPct, 0.5, 10, 4.0) * 10) / 10,
    years: Math.round(clampNum(src.years, 3, 15, 5)),
  };
}

function evaluateEligibility(input: ProductiveIsaInput): ProductiveIsaEligibility {
  const salaryKrw = input.salaryMan * 10_000;
  const effectiveAge = Math.max(0, input.age - input.militaryYears);
  const existingIsaLowIncome = salaryKrw <= EXISTING_ISA_LOW_INCOME_SALARY_CAP_KRW;
  const existingIsaTaxFreeLimitKrw = existingIsaLowIncome
    ? EXISTING_ISA_LOW_INCOME_TAX_FREE_KRW
    : EXISTING_ISA_GENERAL_TAX_FREE_KRW;
  const existingIsaTypeLabel = existingIsaLowIncome
    ? '서민형 (400만 비과세)'
    : '일반형 (200만 비과세)';
  const estimatedTaxableBaseKrw = estimateTaxableBaseFromSalaryKrw(salaryKrw);
  const marginalNationalPct = resolveMarginalNationalRatePct(estimatedTaxableBaseKrw);
  const marginalRateWithLocalPct = Math.round(marginalNationalPct * 1.1 * 10) / 10;

  if (input.finTaxSubject) {
    return {
      eligibleForProductiveIsa: false,
      tier: 'ineligible',
      tierLabel: '가입 제한 (금융소득종합과세)',
      effectiveAge,
      existingIsaTypeLabel,
      existingIsaTaxFreeLimitKrw,
      estimatedTaxableBaseKrw,
      marginalRateWithLocalPct,
      reason: '직전 3개년 중 1회 이상 금융소득종합과세 대상자는 생산적금융 ISA에 가입할 수 없습니다.',
    };
  }

  if (
    input.age >= YOUTH_ISA_MIN_AGE &&
    effectiveAge <= YOUTH_ISA_MAX_AGE &&
    salaryKrw <= YOUTH_ISA_SALARY_CAP_KRW
  ) {
    return {
      eligibleForProductiveIsa: true,
      tier: 'youth',
      tierLabel: '청년형 생산적금융 ISA',
      effectiveAge,
      existingIsaTypeLabel,
      existingIsaTaxFreeLimitKrw,
      estimatedTaxableBaseKrw,
      marginalRateWithLocalPct,
      reason:
        input.militaryYears > 0
          ? `병역 ${input.militaryYears}년 차감 연령 만 ${effectiveAge}세, 총급여 7,500만 원 이하로 납입액 10%(연 최대 200만 원) 소득공제 대상입니다.`
          : '만 15~34세 및 총급여 7,500만 원 이하 요건을 충족해 이자·배당 전액 비과세와 연 최대 200만 원 소득공제를 함께 받습니다.',
    };
  }

  return {
    eligibleForProductiveIsa: true,
    tier: 'national_growth',
    tierLabel: '국민성장형 생산적금융 ISA',
    effectiveAge,
    existingIsaTypeLabel,
    existingIsaTaxFreeLimitKrw,
    estimatedTaxableBaseKrw,
    marginalRateWithLocalPct,
    reason:
      effectiveAge > YOUTH_ISA_MAX_AGE
        ? '청년 연령 기준(병역 차감 후 만 34세) 초과로 국민성장형(이자·배당 전액 비과세, 총 2억 한도)에 해당합니다.'
        : '총급여 7,500만 원 초과로 소득공제는 제외되지만 국민성장형 전액 비과세와 총 2억 한도를 활용할 수 있습니다.',
  };
}

function simulatePortfolioScenario(params: {
  mode: 'dual_track' | 'existing_isa_only' | 'general_only';
  input: ProductiveIsaInput;
  eligibility: ProductiveIsaEligibility;
}): {
  scenario: ProductiveIsaScenarioResult;
  totalExistingIsaPrincipalKrw: number;
  totalProductiveIsaPrincipalKrw: number;
  totalGeneralPrincipalKrw: number;
  cumulativeDomesticDivTaxPaidKrw: number;
} {
  const { mode, input, eligibility } = params;
  const annualBudgetKrw = input.annualBudgetMan * 10_000;
  const targetUsAnnual = Math.round((annualBudgetKrw * input.usEtfSharePct) / 100);
  const targetDomAnnual = annualBudgetKrw - targetUsAnnual;
  const domDivRate = input.dividendYieldPct / 100;
  const domGrowthRate = DOMESTIC_PRICE_GROWTH_PCT / 100;
  const usGrowthRate = US_ETF_PRICE_GROWTH_PCT / 100;
  const usDivRate = US_ETF_DIVIDEND_YIELD_PCT / 100;
  const youthRate = eligibility.tier === 'youth' ? eligibility.marginalRateWithLocalPct / 100 : 0;

  let existingIsaCumPrincipal = 0;
  let productiveIsaCumPrincipal = 0;
  let totalGeneralPrincipalKrw = 0;

  // Existing ISA sub-buckets (settled together on 3-year cycle)
  let exIsaUsVal = 0;
  let exIsaDomVal = 0;
  let exIsaCyclePrincipal = 0;
  let exIsaCycleUsDivNet = 0;
  let exIsaCycleUsWht = 0;

  // Productive ISA (domestic only, 0% domestic dividend/gain tax)
  let prodIsaDomVal = 0;

  // General taxable account
  let genUsVal = 0;
  let genUsBasis = 0;
  let genDomVal = 0;

  let totalTaxPaid = 0;
  let cumulativeDomesticDivTaxPaid = 0;
  let youthDeductionSaved = 0;

  const settleExistingIsa = () => {
    const totalVal = exIsaUsVal + exIsaDomVal;
    const cycleGain = Math.max(0, totalVal - exIsaCyclePrincipal);
    const excess = Math.max(0, cycleGain - eligibility.existingIsaTaxFreeLimitKrw);
    if (excess > 0) {
      const grossTax = excess * ISA_EXCESS_TAX_RATE;
      const usDivShare = cycleGain > 0 ? Math.min(1, exIsaCycleUsDivNet / cycleGain) : 0;
      const ftcOffset = Math.min(grossTax * usDivShare, exIsaCycleUsWht);
      const netTax = Math.max(0, grossTax - ftcOffset);
      totalTaxPaid += netTax;
      if (totalVal > 0) {
        const ratio = (totalVal - netTax) / totalVal;
        exIsaUsVal *= ratio;
        exIsaDomVal *= ratio;
      }
    }
    exIsaCyclePrincipal = exIsaUsVal + exIsaDomVal;
    exIsaCycleUsDivNet = 0;
    exIsaCycleUsWht = 0;
  };

  for (let year = 1; year <= input.years; year += 1) {
    let yearExIsaUsed = 0;
    let yearProdIsaUsed = 0;

    const exIsaAnnualRoom = () =>
      mode === 'general_only'
        ? 0
        : Math.max(
            0,
            Math.min(
              EXISTING_ISA_ANNUAL_CAP_KRW - yearExIsaUsed,
              EXISTING_ISA_LIFETIME_CAP_KRW - existingIsaCumPrincipal,
            ),
          );

    const prodIsaAnnualRoom = () =>
      mode === 'dual_track' && eligibility.eligibleForProductiveIsa
        ? Math.max(
            0,
            Math.min(
              PRODUCTIVE_ISA_ANNUAL_CAP_KRW - yearProdIsaUsed,
              PRODUCTIVE_ISA_LIFETIME_CAP_KRW - productiveIsaCumPrincipal,
            ),
          )
        : 0;

    // 1. Allocate US ETF budget -> Existing ISA first (Productive ISA forbids US ETFs), overflow General
    const usToExIsa = Math.min(targetUsAnnual, exIsaAnnualRoom());
    if (usToExIsa > 0) {
      exIsaUsVal += usToExIsa;
      exIsaCyclePrincipal += usToExIsa;
      existingIsaCumPrincipal += usToExIsa;
      yearExIsaUsed += usToExIsa;
    }
    const usToGen = targetUsAnnual - usToExIsa;
    if (usToGen > 0) {
      genUsVal += usToGen;
      genUsBasis += usToGen;
      totalGeneralPrincipalKrw += usToGen;
    }

    // 2. Allocate Domestic budget -> Productive ISA first (dual_track), then Existing ISA room, then General
    const domToProdIsa = Math.min(targetDomAnnual, prodIsaAnnualRoom());
    if (domToProdIsa > 0) {
      prodIsaDomVal += domToProdIsa;
      productiveIsaCumPrincipal += domToProdIsa;
      yearProdIsaUsed += domToProdIsa;
    }
    let domRemaining = targetDomAnnual - domToProdIsa;
    const domToExIsa = Math.min(domRemaining, exIsaAnnualRoom());
    if (domToExIsa > 0) {
      exIsaDomVal += domToExIsa;
      exIsaCyclePrincipal += domToExIsa;
      existingIsaCumPrincipal += domToExIsa;
      yearExIsaUsed += domToExIsa;
      domRemaining -= domToExIsa;
    }
    if (domRemaining > 0) {
      genDomVal += domRemaining;
      totalGeneralPrincipalKrw += domRemaining;
    }

    // 3. Youth Productive ISA 10% income deduction (capped at 200만/yr deduction base)
    if (yearProdIsaUsed > 0 && youthRate > 0) {
      const dedBase = Math.min(
        YOUTH_ISA_DEDUCTION_MAX_KRW,
        yearProdIsaUsed * YOUTH_ISA_DEDUCTION_RATE,
      );
      youthDeductionSaved += dedBase * youthRate;
    }

    // 4. Annual returns & dividend taxation
    if (exIsaUsVal > 0) {
      exIsaUsVal *= 1 + usGrowthRate;
      const grossDiv = exIsaUsVal * usDivRate;
      const wht = grossDiv * US_DIVIDEND_WITHHOLDING_RATE;
      const netDiv = grossDiv - wht;
      totalTaxPaid += wht;
      exIsaCycleUsWht += wht;
      exIsaCycleUsDivNet += netDiv;
      exIsaUsVal += netDiv;
    }
    if (exIsaDomVal > 0) {
      exIsaDomVal *= 1 + domGrowthRate;
      const grossDiv = exIsaDomVal * domDivRate;
      exIsaDomVal += grossDiv;
    }
    if (prodIsaDomVal > 0) {
      prodIsaDomVal *= 1 + domGrowthRate;
      // 100% tax-free domestic dividend/interest inside Productive ISA
      prodIsaDomVal += prodIsaDomVal * domDivRate;
    }
    if (genUsVal > 0) {
      genUsVal *= 1 + usGrowthRate;
      const grossDiv = genUsVal * usDivRate;
      const wht = grossDiv * US_DIVIDEND_WITHHOLDING_RATE;
      const netDiv = grossDiv - wht;
      totalTaxPaid += wht;
      genUsVal += netDiv;
      genUsBasis += netDiv;
    }
    if (genDomVal > 0) {
      genDomVal *= 1 + domGrowthRate;
      const grossDiv = genDomVal * domDivRate;
      const domTax = grossDiv * DOMESTIC_WITHHOLDING_TOTAL_RATE;
      totalTaxPaid += domTax;
      cumulativeDomesticDivTaxPaid += domTax;
      genDomVal += grossDiv - domTax;
    }

    if (mode !== 'general_only' && year % ISA_CYCLE_YEARS === 0 && year < input.years) {
      settleExistingIsa();
    }
  }

  // Final settlement at horizon end
  if (mode !== 'general_only') {
    settleExistingIsa();
  }
  const genUsGain = Math.max(0, genUsVal - genUsBasis);
  const genUsCgt = Math.max(0, genUsGain - DIRECT_ANNUAL_DEDUCTION_KRW) * DIRECT_CGT_RATE;
  totalTaxPaid += genUsCgt;
  genUsVal = Math.max(0, genUsVal - genUsCgt);

  const totalPrincipalKrw = annualBudgetKrw * input.years;
  const netAfterTaxKrw = Math.round(
    exIsaUsVal + exIsaDomVal + prodIsaDomVal + genUsVal + genDomVal + youthDeductionSaved,
  );

  const label =
    mode === 'dual_track'
      ? '기존 ISA + 생산적금융 ISA (2계좌)'
      : mode === 'existing_isa_only'
        ? '기존 중개형 ISA 단독'
        : '일반 과세 계좌 단독';

  return {
    scenario: {
      code: mode,
      label,
      totalPrincipalKrw,
      totalTaxPaidKrw: Math.round(totalTaxPaid),
      youthDeductionSavedKrw: Math.round(youthDeductionSaved),
      netAfterTaxKrw,
      vsGeneralKrw: 0,
    },
    totalExistingIsaPrincipalKrw: Math.round(existingIsaCumPrincipal),
    totalProductiveIsaPrincipalKrw: Math.round(productiveIsaCumPrincipal),
    totalGeneralPrincipalKrw: Math.round(totalGeneralPrincipalKrw),
    cumulativeDomesticDivTaxPaidKrw: Math.round(cumulativeDomesticDivTaxPaid),
  };
}

export function calculateProductiveIsa(
  rawInput?: Partial<ProductiveIsaInput> | null,
): ProductiveIsaResult {
  const input = normalizeProductiveIsaInput(rawInput);
  const eligibility = evaluateEligibility(input);

  const dualSim = simulatePortfolioScenario({ mode: 'dual_track', input, eligibility });
  const singleSim = simulatePortfolioScenario({ mode: 'existing_isa_only', input, eligibility });
  const generalSim = simulatePortfolioScenario({ mode: 'general_only', input, eligibility });

  const generalNet = generalSim.scenario.netAfterTaxKrw;
  const dualTrack: ProductiveIsaScenarioResult = {
    ...dualSim.scenario,
    vsGeneralKrw: dualSim.scenario.netAfterTaxKrw - generalNet,
  };
  const existingIsaOnly: ProductiveIsaScenarioResult = {
    ...singleSim.scenario,
    vsGeneralKrw: singleSim.scenario.netAfterTaxKrw - generalNet,
  };
  const generalOnly: ProductiveIsaScenarioResult = {
    ...generalSim.scenario,
    vsGeneralKrw: 0,
  };

  const annualBudgetKrw = input.annualBudgetMan * 10_000;
  const annualTargetUsKrw = Math.round((annualBudgetKrw * input.usEtfSharePct) / 100);
  const annualTargetDomesticKrw = annualBudgetKrw - annualTargetUsKrw;
  const annualToProductiveIsaKrw = eligibility.eligibleForProductiveIsa
    ? Math.min(annualTargetDomesticKrw, PRODUCTIVE_ISA_ANNUAL_CAP_KRW)
    : 0;
  const annualUsToExisting = Math.min(annualTargetUsKrw, EXISTING_ISA_ANNUAL_CAP_KRW);
  const annualDomOverflowToExisting = Math.min(
    annualTargetDomesticKrw - annualToProductiveIsaKrw,
    Math.max(0, EXISTING_ISA_ANNUAL_CAP_KRW - annualUsToExisting),
  );
  const annualToExistingIsaKrw = annualUsToExisting + annualDomOverflowToExisting;
  const annualToGeneralKrw = Math.max(
    0,
    annualBudgetKrw - annualToExistingIsaKrw - annualToProductiveIsaKrw,
  );

  const annualYouthDeductionBaseKrw =
    eligibility.tier === 'youth'
      ? Math.round(
          Math.min(YOUTH_ISA_DEDUCTION_MAX_KRW, annualToProductiveIsaKrw * YOUTH_ISA_DEDUCTION_RATE),
        )
      : 0;
  const annualYouthTaxSavingKrw = Math.round(
    annualYouthDeductionBaseKrw * (eligibility.marginalRateWithLocalPct / 100),
  );
  const cumulativeYouthTaxSavingKrw = dualTrack.youthDeductionSavedKrw;
  const cumulativeDividendTaxSavingKrw = Math.max(
    0,
    generalSim.cumulativeDomesticDivTaxPaidKrw - dualSim.cumulativeDomesticDivTaxPaidKrw,
  );

  const advantageVsSingleIsaKrw = dualTrack.netAfterTaxKrw - existingIsaOnly.netAfterTaxKrw;
  const advantageVsGeneralKrw = dualTrack.netAfterTaxKrw - generalOnly.netAfterTaxKrw;

  const caveats: string[] = [];
  if (!eligibility.eligibleForProductiveIsa) {
    caveats.push('직전 3개년 금융소득종합과세 대상자는 생산적금융 ISA 가입이 제한됩니다.');
  }
  if (input.usEtfSharePct === 100) {
    caveats.push(
      '미국 ETF 비중이 100%이면 생산적금융 ISA에는 담을 수 없어 기존 중개형 ISA 단독 운용과 동일합니다.',
    );
  } else if (input.usEtfSharePct > 0) {
    caveats.push(
      '생산적금융 ISA는 국내 주식·국내 주식형 펀드·국민성장펀드·BDC 전용이라 미국 ETF는 기존 중개형 ISA에 유지해야 합니다.',
    );
  }
  if (annualBudgetKrw > EXISTING_ISA_ANNUAL_CAP_KRW + PRODUCTIVE_ISA_ANNUAL_CAP_KRW) {
    caveats.push(
      '두 계좌 합산 연 한도(4,000만 원)를 넘는 금액은 일반 계좌나 연금저축·IRP로 분산해야 합니다.',
    );
  }

  let recommendationHeadline: string;
  if (!eligibility.eligibleForProductiveIsa) {
    recommendationHeadline = '금융소득종합과세 이력으로 생산적금융 ISA 가입이 제한됩니다.';
  } else if (input.usEtfSharePct === 100) {
    recommendationHeadline =
      '미국 ETF 100% 비중이라면 기존 중개형 ISA를 유지하고 국내 자산 배분 시 2계좌를 여는 편이 맞습니다.';
  } else if (advantageVsSingleIsaKrw > 0) {
    recommendationHeadline = `2계좌 투트랙 배분 시 기존 ISA 단독보다 ${input.years}년 세후 ${formatKrwKorean(advantageVsSingleIsaKrw)} 더 유리합니다.`;
  } else {
    recommendationHeadline =
      '기존 ISA 비과세 한도 내 구간이라 세후 차이는 크지 않지만 2계좌 총 3억 원 한도를 미리 확보할 수 있습니다.';
  }

  const orderedScenarios = [dualTrack, existingIsaOnly, generalOnly].sort(
    (a, b) => b.netAfterTaxKrw - a.netAfterTaxKrw,
  );

  return {
    asOf: PRODUCTIVE_ISA_AS_OF,
    source: PRODUCTIVE_ISA_SOURCE,
    input,
    eligibility,
    allocation: {
      annualTargetUsKrw,
      annualTargetDomesticKrw,
      annualToExistingIsaKrw,
      annualToProductiveIsaKrw,
      annualToGeneralKrw,
      totalExistingIsaPrincipalKrw: dualSim.totalExistingIsaPrincipalKrw,
      totalProductiveIsaPrincipalKrw: dualSim.totalProductiveIsaPrincipalKrw,
      totalGeneralPrincipalKrw: dualSim.totalGeneralPrincipalKrw,
    },
    annualYouthDeductionBaseKrw,
    annualYouthTaxSavingKrw,
    cumulativeYouthTaxSavingKrw,
    cumulativeDividendTaxSavingKrw,
    advantageVsSingleIsaKrw,
    advantageVsGeneralKrw,
    scenarios: { dualTrack, existingIsaOnly, generalOnly },
    orderedScenarios,
    recommendationHeadline,
    caveats,
  };
}

export function parseProductiveIsaQuery(
  searchParams: URLSearchParams | null | undefined,
): Partial<ProductiveIsaInput> | null {
  if (!searchParams) return null;
  const age = parseBoundedInt(searchParams.get('age'), 15, 80);
  const salaryMan = parseBoundedInt(searchParams.get('salary'), 0, 30_000);
  const militaryYears = parseBoundedInt(searchParams.get('military'), 0, YOUTH_ISA_MAX_MILITARY_YEARS);
  const finTaxSubject = parseBoolFlag(searchParams.get('fin_tax'));
  const annualBudgetMan = parseBoundedInt(searchParams.get('annual'), 100, 6_000);
  const usEtfSharePct = parseBoundedInt(searchParams.get('us_pct'), 0, 100);
  const dividendYieldPct = parseBoundedFloat(searchParams.get('yield'), 0.5, 10, 1);
  const years = parseBoundedInt(searchParams.get('years'), 3, 15);

  if (
    age === undefined &&
    salaryMan === undefined &&
    militaryYears === undefined &&
    finTaxSubject === undefined &&
    annualBudgetMan === undefined &&
    usEtfSharePct === undefined &&
    dividendYieldPct === undefined &&
    years === undefined
  ) {
    return null;
  }

  return {
    ...(age !== undefined ? { age } : {}),
    ...(salaryMan !== undefined ? { salaryMan } : {}),
    ...(militaryYears !== undefined ? { militaryYears } : {}),
    ...(finTaxSubject !== undefined ? { finTaxSubject } : {}),
    ...(annualBudgetMan !== undefined ? { annualBudgetMan } : {}),
    ...(usEtfSharePct !== undefined ? { usEtfSharePct } : {}),
    ...(dividendYieldPct !== undefined ? { dividendYieldPct } : {}),
    ...(years !== undefined ? { years } : {}),
  };
}

export function buildProductiveIsaConditionUrl(
  origin: string,
  input: ProductiveIsaInput,
): string {
  return buildConditionShareUrl(origin, '/tools/productive-isa', [
    ['age', input.age],
    ['salary', input.salaryMan],
    ['military', input.militaryYears],
    ['fin_tax', input.finTaxSubject],
    ['annual', input.annualBudgetMan],
    ['us_pct', input.usEtfSharePct],
    ['yield', input.dividendYieldPct],
    ['years', input.years],
  ]);
}

export function buildProductiveIsaSummary(
  result: ProductiveIsaResult,
  conditionUrl: string,
  options?: { includeUrl?: boolean },
): string {
  const lines = [
    '[라운드 2027 생산적금융 ISA 중복·배분 비교]',
    `자격: ${result.eligibility.tierLabel} / 연 투자 ${result.input.annualBudgetMan.toLocaleString('ko-KR')}만 원 (미국 ETF ${result.input.usEtfSharePct}%)`,
    `연간 추천 배분: 기존 ISA ${formatKrwKorean(result.allocation.annualToExistingIsaKrw)} + 생산적금융 ISA ${formatKrwKorean(result.allocation.annualToProductiveIsaKrw)}`,
    `${result.input.years}년 세후 효과: 기존 ISA 단독 대비 +${formatKrwKorean(Math.max(0, result.advantageVsSingleIsaKrw))} (청년 소득공제 누적 ${formatKrwKorean(result.cumulativeYouthTaxSavingKrw)})`,
  ];
  if (options?.includeUrl !== false) {
    lines.push(`같은 조건으로 다시 보기: ${conditionUrl}`);
  }
  return lines.join('\n');
}

export function buildProductiveIsaShareCardPayload(
  result: ProductiveIsaResult,
  shareUrl: string,
): ShareCardPayload {
  const grade: ToolGrade = !result.eligibility.eligibleForProductiveIsa
    ? 'D'
    : result.eligibility.tier === 'youth' && result.advantageVsSingleIsaKrw > 0
      ? 'S'
      : result.advantageVsSingleIsaKrw > 0
        ? 'A'
        : 'B';
  const topPercentile = grade === 'S' ? 10 : grade === 'A' ? 22 : grade === 'B' ? 45 : 80;

  return {
    toolTitle: '2027 생산적금융 ISA 비교기',
    grade,
    headlineLabel: `기존 ISA 단독 대비 ${result.input.years}년 추가 절세`,
    headlineValue: `+${formatKrwKorean(Math.max(0, result.advantageVsSingleIsaKrw))}`,
    strategyLabel: result.eligibility.tierLabel,
    topPercentile,
    rankingModeLabel: '2027 시행 조특법 기준',
    metrics: [
      {
        label: '연간 2계좌 배분 (기존/생산적)',
        value: `${formatKrwKorean(result.allocation.annualToExistingIsaKrw)} / ${formatKrwKorean(result.allocation.annualToProductiveIsaKrw)}`,
      },
      {
        label: '청년형 소득공제 누적 절세',
        value: formatKrwKorean(result.cumulativeYouthTaxSavingKrw),
      },
      {
        label: `${result.input.years}년 투트랙 세후 잔고`,
        value: formatKrwKorean(result.scenarios.dualTrack.netAfterTaxKrw),
      },
    ],
    shareUrl,
  };
}
