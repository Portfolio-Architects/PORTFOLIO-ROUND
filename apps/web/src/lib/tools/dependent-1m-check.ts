import { FINANCIAL_INCOME_THRESHOLD_KRW } from './dividend-tax.js';
import { formatKrwKorean } from './format-krw.js';
import type { ShareCardPayload } from './share-card-canvas.js';
import {
  buildConditionShareUrl,
  parseBoundedFloat,
  parseBoundedInt,
  parseEnumParam,
} from './url-state.js';
import {
  DEPENDENT_INCOME_LIMIT_KRW,
  US_STOCK_BASIC_DEDUCTION_KRW,
  US_STOCK_TAX_RATE,
  type ToolGrade,
} from './us-stock-tax.js';

export const DEPENDENT_1M_CHECK_AS_OF = '2026-12-25';
export const DEPENDENT_1M_CHECK_SOURCE =
  '국세청·소득세법 제50·59조의2·59조의4·95·97조의2·103조';

export const BASIC_DEDUCTION_PER_DEPENDENT_KRW = 1_500_000;
export const UNIVERSITY_TUITION_CAP_KRW = 9_000_000;
export const EDUCATION_CREDIT_RATE_NATIONAL = 0.15;
export const EDUCATION_CREDIT_RATE_WITH_LOCAL = 0.165;
export const MEDICAL_CREDIT_RATE_NATIONAL = 0.15;

export type DependentRelation = 'spouse' | 'child' | 'parent';

export const DEPENDENT_RELATION_LABELS: Readonly<Record<DependentRelation, string>> = {
  child: '자녀',
  spouse: '배우자',
  parent: '부모님',
};

export const MARGINAL_TAX_RATE_OPTIONS: ReadonlyArray<{
  readonly ratePct: number;
  readonly label: string;
  readonly baseRangeLabel: string;
}> = [
  { ratePct: 6.6, label: '6.6%', baseRangeLabel: '과표 1,400만 이하' },
  { ratePct: 16.5, label: '16.5%', baseRangeLabel: '과표 1,400만~5,000만' },
  { ratePct: 26.4, label: '26.4%', baseRangeLabel: '과표 5,000만~8,800만' },
  { ratePct: 38.5, label: '38.5%', baseRangeLabel: '과표 8,800만~1.5억' },
  { ratePct: 41.8, label: '41.8%', baseRangeLabel: '과표 1.5억~3억' },
  { ratePct: 44.0, label: '44.0%', baseRangeLabel: '과표 3억~5억' },
  { ratePct: 46.2, label: '46.2%', baseRangeLabel: '과표 5억~10억' },
  { ratePct: 49.5, label: '49.5%', baseRangeLabel: '과표 10억 초과' },
] as const;

export const ALLOWED_MARGINAL_RATES: readonly number[] = MARGINAL_TAX_RATE_OPTIONS.map(
  (o) => o.ratePct,
);

export interface Dependent1mCheckInput {
  relation: DependentRelation;
  childCount: number;
  gainMan: number;
  lossMan: number;
  dividendMan: number;
  otherIncomeMan: number;
  marginalRatePct: number;
  medicalMan: number;
  tuitionMan: number;
}

export interface DeductionItemStatus {
  readonly id: string;
  readonly label: string;
  readonly status: 'lost' | 'survives' | 'kept';
  readonly detail: string;
}

export interface Dependent1mCheckResult {
  asOf: string;
  source: string;
  input: Dependent1mCheckInput;
  foreignStockNetGainKrw: number;
  foreignStockCgtKrw: number;
  dividendSeparateExempt: boolean;
  countedDividendKrw: number;
  countedOtherIncomeKrw: number;
  countedTotalIncomeKrw: number;
  isDisqualified: boolean;
  isTaxFreeTrapBand: boolean;
  headroomTo1mKrw: number;
  excessOver1mKrw: number;
  canFixWithTlh: boolean;
  additionalTlhNeededKrw: number | null;
  lostBasicDeductionTaxKrw: number;
  childCreditBeforeKrw: number;
  childCreditAfterKrw: number;
  lostChildCreditKrw: number;
  totalConfirmedYearEndLossKrw: number;
  gainIn100mTo250mBandKrw: number;
  cgtSavedOver1mBandKrw: number;
  netHouseholdImpactKrw: number;
  survivingMedicalMaxCreditKrw: number;
  survivingTuitionCreditNationalKrw: number;
  survivingTuitionCreditWithLocalKrw: number;
  deductionItems: readonly DeductionItemStatus[];
  verdictHeadline: string;
  actionSummary: string;
}

/**
 * 2026 Korean Income Tax Act Article 59-2 child tax credit (만 8~20세 기본공제 대상 자녀):
 * 1명 25만 / 2명 55만 / 3명째부터 1명당 +40만.
 */
export function computeChildTaxCreditKrw(eligibleChildCount: number): number {
  const n = Math.max(0, Math.floor(eligibleChildCount));
  if (n === 0) return 0;
  if (n === 1) return 250_000;
  if (n === 2) return 550_000;
  return 550_000 + (n - 2) * 400_000;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

const NATIONAL_TO_LOCAL_MARGINAL_RATE: Readonly<Record<number, number>> = {
  6: 6.6,
  15: 16.5,
  24: 26.4,
  35: 38.5,
  38: 41.8,
  40: 44.0,
  42: 46.2,
  45: 49.5,
};

function normalizeMarginalRate(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return 26.4;
  if (Object.prototype.hasOwnProperty.call(NATIONAL_TO_LOCAL_MARGINAL_RATE, num)) {
    return NATIONAL_TO_LOCAL_MARGINAL_RATE[num]!;
  }
  let closest = 26.4;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const rate of ALLOWED_MARGINAL_RATES) {
    const diff = Math.abs(rate - num);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = rate;
    }
  }
  return closest;
}

export function normalizeDependent1mCheckInput(
  raw?: Partial<Dependent1mCheckInput> | null,
): Dependent1mCheckInput {
  const src = raw && typeof raw === 'object' ? raw : {};
  const relation: DependentRelation =
    src.relation === 'spouse' || src.relation === 'parent' ? src.relation : 'child';

  return {
    relation,
    childCount: clampInt(src.childCount, 1, 5, 1),
    gainMan: clampInt(src.gainMan, 0, 50_000, 180),
    lossMan: clampInt(src.lossMan, 0, 50_000, 0),
    dividendMan: clampInt(src.dividendMan, 0, 20_000, 0),
    otherIncomeMan: clampInt(src.otherIncomeMan, 0, 20_000, 0),
    marginalRatePct: normalizeMarginalRate(src.marginalRatePct),
    medicalMan: clampInt(src.medicalMan, 0, 10_000, 100),
    tuitionMan: clampInt(src.tuitionMan, 0, 5_000, 0),
  };
}

export function calculateDependent1mCheck(
  rawInput?: Partial<Dependent1mCheckInput> | null,
): Dependent1mCheckResult {
  const input = normalizeDependent1mCheckInput(rawInput);

  const gainKrw = input.gainMan * 10_000;
  const lossKrw = input.lossMan * 10_000;
  const dividendKrw = input.dividendMan * 10_000;
  const countedOtherIncomeKrw = input.otherIncomeMan * 10_000;
  const medicalKrw = input.medicalMan * 10_000;
  const tuitionKrw = input.tuitionMan * 10_000;

  // Foreign stock capital gain income amount is net gain BEFORE the 250만 basic deduction
  const foreignStockNetGainKrw = Math.max(0, gainKrw - lossKrw);
  const foreignStockCgtKrw = Math.round(
    Math.max(0, foreignStockNetGainKrw - US_STOCK_BASIC_DEDUCTION_KRW) * US_STOCK_TAX_RATE,
  );

  // Separate-taxed financial income (<= 2,000만) is excluded from the 100만 dependent income test
  const dividendSeparateExempt = dividendKrw <= FINANCIAL_INCOME_THRESHOLD_KRW;
  const countedDividendKrw = dividendSeparateExempt ? 0 : dividendKrw;

  const countedTotalIncomeKrw =
    foreignStockNetGainKrw + countedDividendKrw + countedOtherIncomeKrw;
  const isDisqualified = countedTotalIncomeKrw > DEPENDENT_INCOME_LIMIT_KRW;
  const isTaxFreeTrapBand =
    isDisqualified &&
    foreignStockNetGainKrw > DEPENDENT_INCOME_LIMIT_KRW &&
    foreignStockNetGainKrw <= US_STOCK_BASIC_DEDUCTION_KRW &&
    foreignStockCgtKrw === 0;

  const headroomTo1mKrw = Math.max(0, DEPENDENT_INCOME_LIMIT_KRW - countedTotalIncomeKrw);
  const excessOver1mKrw = Math.max(0, countedTotalIncomeKrw - DEPENDENT_INCOME_LIMIT_KRW);

  const nonStockCountedKrw = countedDividendKrw + countedOtherIncomeKrw;
  const canFixWithTlh = isDisqualified && nonStockCountedKrw <= DEPENDENT_INCOME_LIMIT_KRW;
  const additionalTlhNeededKrw = !isDisqualified
    ? 0
    : canFixWithTlh
      ? Math.min(foreignStockNetGainKrw, excessOver1mKrw)
      : null;

  const lostBasicDeductionTaxKrw = isDisqualified
    ? Math.round(BASIC_DEDUCTION_PER_DEPENDENT_KRW * (input.marginalRatePct / 100))
    : 0;
  const childCreditBeforeKrw =
    input.relation === 'child' ? computeChildTaxCreditKrw(input.childCount) : 0;
  const childCreditAfterKrw =
    input.relation === 'child'
      ? isDisqualified
        ? computeChildTaxCreditKrw(input.childCount - 1)
        : childCreditBeforeKrw
      : 0;
  const lostChildCreditKrw = Math.max(0, childCreditBeforeKrw - childCreditAfterKrw);
  const totalConfirmedYearEndLossKrw = lostBasicDeductionTaxKrw + lostChildCreditKrw;

  const gainIn100mTo250mBandKrw = Math.max(
    0,
    Math.min(foreignStockNetGainKrw, US_STOCK_BASIC_DEDUCTION_KRW) - DEPENDENT_INCOME_LIMIT_KRW,
  );
  const cgtSavedOver1mBandKrw = Math.round(gainIn100mTo250mBandKrw * US_STOCK_TAX_RATE);
  const netHouseholdImpactKrw = cgtSavedOver1mBandKrw - totalConfirmedYearEndLossKrw;

  const survivingMedicalMaxCreditKrw = Math.round(medicalKrw * MEDICAL_CREDIT_RATE_NATIONAL);
  const eligibleTuitionKrw = Math.min(tuitionKrw, UNIVERSITY_TUITION_CAP_KRW);
  const survivingTuitionCreditNationalKrw = Math.round(
    eligibleTuitionKrw * EDUCATION_CREDIT_RATE_NATIONAL,
  );
  const survivingTuitionCreditWithLocalKrw = Math.round(
    eligibleTuitionKrw * EDUCATION_CREDIT_RATE_WITH_LOCAL,
  );

  const relLabel = DEPENDENT_RELATION_LABELS[input.relation];
  const deductionItems: DeductionItemStatus[] = [
    {
      id: 'basic',
      label: `인적공제 기본공제 (150만 원)`,
      status: isDisqualified ? 'lost' : 'kept',
      detail: isDisqualified
        ? `한계세율 ${input.marginalRatePct}% 기준 약 ${formatKrwKorean(lostBasicDeductionTaxKrw)} 세부담 증가`
        : '100만 원 이하라 기본공제 유지',
    },
    ...(input.relation === 'child'
      ? [
          {
            id: 'child_credit',
            label: `자녀세액공제 (${input.childCount}명 기준)`,
            status: isDisqualified ? ('lost' as const) : ('kept' as const),
            detail: isDisqualified
              ? `${formatKrwKorean(childCreditBeforeKrw)} → ${formatKrwKorean(childCreditAfterKrw)} (${formatKrwKorean(lostChildCreditKrw)} 감소)`
              : `연 ${formatKrwKorean(childCreditBeforeKrw)} 세액공제 유지 (만 8~20세 기준)`,
          },
        ]
      : []),
    {
      id: 'cards_insurance_k12',
      label: '신용카드·보장성 보험료·초중고 교육비',
      status: isDisqualified ? 'lost' : 'kept',
      detail: isDisqualified
        ? `해당 ${relLabel} 지출분 전부 공제 불가`
        : `해당 ${relLabel} 지출분 연말정산 공제 유지`,
    },
    {
      id: 'medical',
      label: '의료비 세액공제',
      status: 'survives',
      detail:
        medicalKrw > 0
          ? `소득·나이 무관 유지 (총급여 3% 초과분 15%, 최대 ${formatKrwKorean(survivingMedicalMaxCreditKrw)} 추정)`
          : '부양가족 탈락 시에도 소득·나이 제한 없이 계속 공제 가능',
    },
    {
      id: 'university_tuition',
      label: '대학생 등록금 교육비 세액공제',
      status: 'survives',
      detail:
        tuitionKrw > 0
          ? `소득요건 폐지로 유지 (연 900만 한도 15%, 국세 ${formatKrwKorean(survivingTuitionCreditNationalKrw)} · 지방세 포함 ${formatKrwKorean(survivingTuitionCreditWithLocalKrw)})`
          : '대학생 등록금은 연 900만 원 한도 15% 세액공제 예외 유지 (장애인 특수교육비 포함)',
    },
  ];

  const verdictHeadline = isDisqualified
    ? `${relLabel} 연말정산 부양가족 기본공제 탈락 (${formatKrwKorean(excessOver1mKrw)} 초과)`
    : `${relLabel} 부양가족 기본공제 유지 (${formatKrwKorean(headroomTo1mKrw)} 여유)`;

  const actionSummary = !isDisqualified
    ? `연간 합산 소득금액이 ${formatKrwKorean(countedTotalIncomeKrw)}으로 100만 원 이하입니다. 올해 추가 매도 차익은 ${formatKrwKorean(headroomTo1mKrw)} 안에서 끊어야 안전합니다.`
    : canFixWithTlh && additionalTlhNeededKrw !== null
      ? `연말 결제 마감 전 해외주식 평가손실 ${formatKrwKorean(additionalTlhNeededKrw)} 이상을 손익통산으로 확정하면 부양가족 자격을 되살릴 수 있습니다.`
      : `해외주식 외 소득금액(${formatKrwKorean(nonStockCountedKrw)})이 이미 100만 원을 넘어 손절만으로 복구할 수 없습니다. 대신 의료비와 대학생 등록금 예외 공제를 빠짐없이 챙겨야 합니다.`;

  return {
    asOf: DEPENDENT_1M_CHECK_AS_OF,
    source: DEPENDENT_1M_CHECK_SOURCE,
    input,
    foreignStockNetGainKrw,
    foreignStockCgtKrw,
    dividendSeparateExempt,
    countedDividendKrw,
    countedOtherIncomeKrw,
    countedTotalIncomeKrw,
    isDisqualified,
    isTaxFreeTrapBand,
    headroomTo1mKrw,
    excessOver1mKrw,
    canFixWithTlh,
    additionalTlhNeededKrw,
    lostBasicDeductionTaxKrw,
    childCreditBeforeKrw,
    childCreditAfterKrw,
    lostChildCreditKrw,
    totalConfirmedYearEndLossKrw,
    gainIn100mTo250mBandKrw,
    cgtSavedOver1mBandKrw,
    netHouseholdImpactKrw,
    survivingMedicalMaxCreditKrw,
    survivingTuitionCreditNationalKrw,
    survivingTuitionCreditWithLocalKrw,
    deductionItems,
    verdictHeadline,
    actionSummary,
  };
}

export function parseDependent1mCheckQuery(
  searchParams: URLSearchParams | null | undefined,
): Partial<Dependent1mCheckInput> | null {
  if (!searchParams) return null;
  const relation = parseEnumParam<DependentRelation>(searchParams.get('rel'), [
    'spouse',
    'child',
    'parent',
  ]);
  const childCount = parseBoundedInt(searchParams.get('child_count'), 1, 5);
  const gainMan = parseBoundedInt(searchParams.get('gain'), 0, 50_000);
  const lossMan = parseBoundedInt(searchParams.get('loss'), 0, 50_000);
  const dividendMan = parseBoundedInt(searchParams.get('div'), 0, 20_000);
  const otherIncomeMan = parseBoundedInt(searchParams.get('other'), 0, 20_000);
  const marginalRatePct = parseBoundedFloat(searchParams.get('bracket'), 6, 49.5, 1);
  const medicalMan = parseBoundedInt(searchParams.get('medical'), 0, 10_000);
  const tuitionMan = parseBoundedInt(searchParams.get('tuition'), 0, 5_000);

  if (
    relation === undefined &&
    childCount === undefined &&
    gainMan === undefined &&
    lossMan === undefined &&
    dividendMan === undefined &&
    otherIncomeMan === undefined &&
    marginalRatePct === undefined &&
    medicalMan === undefined &&
    tuitionMan === undefined
  ) {
    return null;
  }

  return {
    ...(relation !== undefined ? { relation } : {}),
    ...(childCount !== undefined ? { childCount } : {}),
    ...(gainMan !== undefined ? { gainMan } : {}),
    ...(lossMan !== undefined ? { lossMan } : {}),
    ...(dividendMan !== undefined ? { dividendMan } : {}),
    ...(otherIncomeMan !== undefined ? { otherIncomeMan } : {}),
    ...(marginalRatePct !== undefined ? { marginalRatePct } : {}),
    ...(medicalMan !== undefined ? { medicalMan } : {}),
    ...(tuitionMan !== undefined ? { tuitionMan } : {}),
  };
}

export function buildDependent1mCheckConditionUrl(
  origin: string,
  input: Dependent1mCheckInput,
): string {
  return buildConditionShareUrl(origin, '/tools/dependent-1m-check', [
    ['rel', input.relation],
    ['child_count', input.childCount],
    ['gain', input.gainMan],
    ['loss', input.lossMan],
    ['div', input.dividendMan],
    ['other', input.otherIncomeMan],
    ['bracket', input.marginalRatePct],
    ['medical', input.medicalMan],
    ['tuition', input.tuitionMan],
  ]);
}

export function buildDependent1mCheckSummary(
  result: Dependent1mCheckResult,
  conditionUrl: string,
  options?: { includeUrl?: boolean },
): string {
  const relLabel = DEPENDENT_RELATION_LABELS[result.input.relation];
  const tlhLine =
    result.isDisqualified && result.canFixWithTlh && result.additionalTlhNeededKrw !== null
      ? `복구 필요 손절액: ${formatKrwKorean(result.additionalTlhNeededKrw)}`
      : result.isDisqualified
        ? '예외 유지 공제: 의료비·대학생 등록금(연 900만 한도 15%)'
        : `100만 한도 여유: ${formatKrwKorean(result.headroomTo1mKrw)}`;
  const lines = [
    '[라운드 연말정산 부양가족 100만 판정 결과]',
    `대상: ${relLabel} / 합산 소득금액 ${formatKrwKorean(result.countedTotalIncomeKrw)} (해외주식 순차익 ${formatKrwKorean(result.foreignStockNetGainKrw)})`,
    `판정: ${result.isDisqualified ? `기본공제 탈락 (확정 세부담 증가 ${formatKrwKorean(result.totalConfirmedYearEndLossKrw)})` : '기본공제 유지'}`,
    tlhLine,
  ];
  if (options?.includeUrl !== false) {
    lines.push(`같은 조건으로 다시 보기: ${conditionUrl}`);
  }
  return lines.join('\n');
}

export function buildDependent1mCheckShareCardPayload(
  result: Dependent1mCheckResult,
  shareUrl: string,
): ShareCardPayload {
  const relLabel = DEPENDENT_RELATION_LABELS[result.input.relation];
  const grade: ToolGrade = !result.isDisqualified
    ? 'S'
    : result.canFixWithTlh
      ? 'C'
      : 'D';
  const topPercentile = grade === 'S' ? 15 : grade === 'C' ? 65 : 85;

  return {
    toolTitle: '연말정산 부양가족 100만 판정기',
    grade,
    headlineLabel: `${relLabel} 연말정산 부양가족 판정`,
    headlineValue: result.isDisqualified ? '기본공제 탈락' : '기본공제 유지',
    strategyLabel: `합산 소득금액 ${formatKrwKorean(result.countedTotalIncomeKrw)}`,
    topPercentile,
    rankingModeLabel: '2026 국세청 기준',
    metrics: [
      { label: '해외주식 순매매차익', value: formatKrwKorean(result.foreignStockNetGainKrw) },
      {
        label: result.isDisqualified ? '연말정산 추가 세부담' : '100만 원 한도 여유',
        value: result.isDisqualified
          ? `+${formatKrwKorean(result.totalConfirmedYearEndLossKrw)}`
          : formatKrwKorean(result.headroomTo1mKrw),
      },
      {
        label: result.isDisqualified && result.canFixWithTlh && result.additionalTlhNeededKrw !== null
          ? '추가 손익통산 필요액'
          : '예외 유지 공제',
        value:
          result.isDisqualified && result.canFixWithTlh && result.additionalTlhNeededKrw !== null
            ? formatKrwKorean(result.additionalTlhNeededKrw)
            : '의료비 · 대학 등록금',
      },
    ],
    shareUrl,
  };
}
