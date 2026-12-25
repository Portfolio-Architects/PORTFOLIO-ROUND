import { formatKrwKorean } from './format-krw.js';
import type { ShareCardPayload } from './share-card-canvas.js';
import {
  ACCOUNT_PRESETS,
  SALARY_BRACKET_RULES,
  simulateTaxSavingAccounts,
  type SalaryBracket,
} from './tax-saving-accounts.js';
import {
  buildConditionShareUrl,
  parseBoundedInt,
  parseEnumParam,
} from './url-state.js';
import type { ToolGrade } from './us-stock-tax.js';

export type UsEtfIndexId = 'sp500' | 'nasdaq100' | 'us_dividend';
export type UsEtfProviderId = 'ace' | 'tiger' | 'rise' | 'kodex' | 'sol';

export const US_ETF_REAL_COST_AS_OF = '2026-12-25';
export const US_ETF_REAL_COST_SOURCE = '금융투자협회 전자공시 (dis.kofia.or.kr)';

export interface UsEtfProductSpec {
  readonly providerId: UsEtfProviderId;
  readonly brand: string;
  readonly name: string;
  readonly surfaceTerPct: number;
  readonly realCostPct: number;
  readonly distributionCycle: string;
}

export interface UsEtfIndexSpec {
  readonly id: UsEtfIndexId;
  readonly label: string;
  readonly shortLabel: string;
  readonly directTicker: string;
  readonly directTerPct: number;
  readonly annualPriceReturnPct: number;
  readonly annualDividendYieldPct: number;
  readonly defaultProvider: UsEtfProviderId;
  readonly products: readonly UsEtfProductSpec[];
}

export const US_ETF_INDEX_SPECS: Readonly<Record<UsEtfIndexId, UsEtfIndexSpec>> = {
  sp500: {
    id: 'sp500',
    label: '미국 S&P500 (환노출형)',
    shortLabel: 'S&P500',
    directTicker: 'VOO',
    directTerPct: 0.03,
    annualPriceReturnPct: ACCOUNT_PRESETS[0]!.annualPriceReturnPct,
    annualDividendYieldPct: ACCOUNT_PRESETS[0]!.annualDividendYieldPct,
    defaultProvider: 'ace',
    products: [
      { providerId: 'ace', brand: 'ACE', name: 'ACE 미국S&P500', surfaceTerPct: 0.0047, realCostPct: 0.085, distributionCycle: '분기 분배' },
      { providerId: 'tiger', brand: 'TIGER', name: 'TIGER 미국S&P500', surfaceTerPct: 0.0068, realCostPct: 0.095, distributionCycle: '분기 분배' },
      { providerId: 'rise', brand: 'RISE', name: 'RISE 미국S&P500', surfaceTerPct: 0.0047, realCostPct: 0.097, distributionCycle: '분기 분배' },
      { providerId: 'kodex', brand: 'KODEX', name: 'KODEX 미국S&P500', surfaceTerPct: 0.0062, realCostPct: 0.108, distributionCycle: '분기 분배' },
      { providerId: 'sol', brand: 'SOL', name: 'SOL 미국S&P500', surfaceTerPct: 0.0500, realCostPct: 0.141, distributionCycle: '월 분배' },
    ],
  },
  nasdaq100: {
    id: 'nasdaq100',
    label: '미국 나스닥100 (환노출형)',
    shortLabel: '나스닥100',
    directTicker: 'QQQ',
    directTerPct: 0.20,
    annualPriceReturnPct: ACCOUNT_PRESETS[1]!.annualPriceReturnPct,
    annualDividendYieldPct: ACCOUNT_PRESETS[1]!.annualDividendYieldPct,
    defaultProvider: 'ace',
    products: [
      { providerId: 'ace', brand: 'ACE', name: 'ACE 미국나스닥100', surfaceTerPct: 0.0062, realCostPct: 0.127, distributionCycle: '분기 분배' },
      { providerId: 'rise', brand: 'RISE', name: 'RISE 미국나스닥100', surfaceTerPct: 0.0062, realCostPct: 0.128, distributionCycle: '분기 분배' },
      { providerId: 'tiger', brand: 'TIGER', name: 'TIGER 미국나스닥100', surfaceTerPct: 0.0068, realCostPct: 0.142, distributionCycle: '분기 분배' },
      { providerId: 'sol', brand: 'SOL', name: 'SOL 미국나스닥100', surfaceTerPct: 0.0500, realCostPct: 0.184, distributionCycle: '월 분배' },
      { providerId: 'kodex', brand: 'KODEX', name: 'KODEX 미국나스닥100', surfaceTerPct: 0.0062, realCostPct: 0.185, distributionCycle: '분기 분배' },
    ],
  },
  us_dividend: {
    id: 'us_dividend',
    label: '미국배당다우존스 (환노출형)',
    shortLabel: '미국배당다우존스',
    directTicker: 'SCHD',
    directTerPct: 0.06,
    annualPriceReturnPct: ACCOUNT_PRESETS[2]!.annualPriceReturnPct,
    annualDividendYieldPct: ACCOUNT_PRESETS[2]!.annualDividendYieldPct,
    defaultProvider: 'tiger',
    products: [
      { providerId: 'tiger', brand: 'TIGER', name: 'TIGER 미국배당다우존스', surfaceTerPct: 0.0100, realCostPct: 0.108, distributionCycle: '월 분배' },
      { providerId: 'ace', brand: 'ACE', name: 'ACE 미국배당다우존스', surfaceTerPct: 0.0100, realCostPct: 0.146, distributionCycle: '월 분배' },
      { providerId: 'sol', brand: 'SOL', name: 'SOL 미국배당다우존스', surfaceTerPct: 0.0100, realCostPct: 0.165, distributionCycle: '월 분배' },
      { providerId: 'kodex', brand: 'KODEX', name: 'KODEX 미국배당다우존스', surfaceTerPct: 0.0099, realCostPct: 0.175, distributionCycle: '월 분배' },
    ],
  },
};

export const US_ETF_INDEX_LIST: readonly UsEtfIndexSpec[] = [
  US_ETF_INDEX_SPECS.sp500,
  US_ETF_INDEX_SPECS.nasdaq100,
  US_ETF_INDEX_SPECS.us_dividend,
];

export interface UsEtfRealCostInput {
  indexId: UsEtfIndexId;
  monthlyMan: number;
  horizonYears: number;
  salaryBracket: SalaryBracket;
  providerId?: UsEtfProviderId;
}

export interface EvaluatedEtfCostRow {
  providerId: UsEtfProviderId;
  brand: string;
  name: string;
  surfaceTerPct: number;
  realCostPct: number;
  hiddenCostPct: number;
  realToSurfaceMultiple: number;
  distributionCycle: string;
  cumulativeSurfaceFeeDragKrw: number;
  cumulativeRealFeeDragKrw: number;
  hiddenFeeDragKrw: number;
  gapVsCheapestKrw: number;
  rank: number;
}

export interface AccountAfterTaxRow {
  code: 'direct' | 'isa' | 'pension' | 'combo';
  label: string;
  productLabel: string;
  costPct: number;
  netAfterTaxKrw: number;
  totalTaxPaidKrw: number;
  vsDirectKrw: number;
}

export interface UsEtfRealCostResult {
  asOf: string;
  source: string;
  input: Required<UsEtfRealCostInput>;
  indexSpec: UsEtfIndexSpec;
  totalPrincipalKrw: number;
  rows: readonly EvaluatedEtfCostRow[];
  selectedRow: EvaluatedEtfCostRow;
  cheapestRow: EvaluatedEtfCostRow;
  mostExpensiveRow: EvaluatedEtfCostRow;
  providerSpreadKrw: number;
  accounts: readonly AccountAfterTaxRow[];
  bestAccount: AccountAfterTaxRow;
  directAccount: AccountAfterTaxRow;
  accountAdvantageKrw: number;
  accountVsProviderMultiple: number;
}

function simulateGrossDcaEndingKrw(
  monthlyKrw: number,
  horizonYears: number,
  annualPriceReturnPct: number,
  annualDividendYieldPct: number,
  annualFeePct: number,
): number {
  const monthlyPriceRate = Math.pow(1 + annualPriceReturnPct / 100, 1 / 12) - 1;
  const monthlyDivNetRate = (annualDividendYieldPct / 100 / 12) * 0.85;
  const monthlyFeeRate = annualFeePct / 100 / 12;
  let value = 0;
  const months = horizonYears * 12;
  for (let m = 0; m < months; m += 1) {
    value += monthlyKrw;
    value *= 1 + monthlyPriceRate - monthlyFeeRate;
    value += value * monthlyDivNetRate;
  }
  return value;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizeUsEtfRealCostInput(
  raw?: Partial<UsEtfRealCostInput> | null,
): Required<UsEtfRealCostInput> {
  const src = raw && typeof raw === 'object' ? raw : {};
  const indexId: UsEtfIndexId =
    src.indexId === 'nasdaq100' || src.indexId === 'us_dividend' ? src.indexId : 'sp500';
  const indexSpec = US_ETF_INDEX_SPECS[indexId];
  const salaryBracket: SalaryBracket =
    src.salaryBracket === 'band_50m_55m' || src.salaryBracket === 'over_55m'
      ? src.salaryBracket
      : 'under_50m';
  const validProvider = indexSpec.products.some((p) => p.providerId === src.providerId)
    ? (src.providerId as UsEtfProviderId)
    : indexSpec.defaultProvider;

  return {
    indexId,
    monthlyMan: clampInt(src.monthlyMan, 10, 500, 50),
    horizonYears: clampInt(src.horizonYears, 3, 30, 15),
    salaryBracket,
    providerId: validProvider,
  };
}

export function calculateUsEtfRealCost(
  rawInput?: Partial<UsEtfRealCostInput> | null,
): UsEtfRealCostResult {
  const input = normalizeUsEtfRealCostInput(rawInput);
  const indexSpec = US_ETF_INDEX_SPECS[input.indexId];
  const monthlyKrw = input.monthlyMan * 10_000;
  const totalPrincipalKrw = monthlyKrw * 12 * input.horizonYears;

  const zeroFeeEnding = simulateGrossDcaEndingKrw(
    monthlyKrw,
    input.horizonYears,
    indexSpec.annualPriceReturnPct,
    indexSpec.annualDividendYieldPct,
    0,
  );

  const sortedProducts = [...indexSpec.products].sort((a, b) => a.realCostPct - b.realCostPct);
  const prelimRows = sortedProducts.map((p, idx) => {
    const surfaceEnding = simulateGrossDcaEndingKrw(
      monthlyKrw,
      input.horizonYears,
      indexSpec.annualPriceReturnPct,
      indexSpec.annualDividendYieldPct,
      p.surfaceTerPct,
    );
    const realEnding = simulateGrossDcaEndingKrw(
      monthlyKrw,
      input.horizonYears,
      indexSpec.annualPriceReturnPct,
      indexSpec.annualDividendYieldPct,
      p.realCostPct,
    );
    const cumulativeSurfaceFeeDragKrw = Math.max(0, Math.round(zeroFeeEnding - surfaceEnding));
    const cumulativeRealFeeDragKrw = Math.max(0, Math.round(zeroFeeEnding - realEnding));
    const hiddenFeeDragKrw = Math.max(0, cumulativeRealFeeDragKrw - cumulativeSurfaceFeeDragKrw);
    const hiddenCostPct = Math.max(0, Math.round((p.realCostPct - p.surfaceTerPct) * 10000) / 10000);
    const realToSurfaceMultiple =
      p.surfaceTerPct > 0 ? Math.round((p.realCostPct / p.surfaceTerPct) * 10) / 10 : 0;

    return {
      providerId: p.providerId,
      brand: p.brand,
      name: p.name,
      surfaceTerPct: p.surfaceTerPct,
      realCostPct: p.realCostPct,
      hiddenCostPct,
      realToSurfaceMultiple,
      distributionCycle: p.distributionCycle,
      cumulativeSurfaceFeeDragKrw,
      cumulativeRealFeeDragKrw,
      hiddenFeeDragKrw,
      gapVsCheapestKrw: 0,
      rank: idx + 1,
    };
  });

  const minDrag = prelimRows[0]!.cumulativeRealFeeDragKrw;
  const rows: EvaluatedEtfCostRow[] = prelimRows.map((row) => ({
    ...row,
    gapVsCheapestKrw: Math.max(0, row.cumulativeRealFeeDragKrw - minDrag),
  }));

  const cheapestRow = rows[0]!;
  const mostExpensiveRow = rows[rows.length - 1]!;
  const selectedRow = rows.find((r) => r.providerId === input.providerId) ?? cheapestRow;
  const providerSpreadKrw = Math.max(
    0,
    mostExpensiveRow.cumulativeRealFeeDragKrw - cheapestRow.cumulativeRealFeeDragKrw,
  );

  // Align account-level after-tax simulation directly with 2026 tax-saving-accounts.ts engine
  const directSim = simulateTaxSavingAccounts({
    salaryBracket: input.salaryBracket,
    monthlyContributionKrw: monthlyKrw,
    horizonYears: input.horizonYears,
    annualPriceReturnPct: indexSpec.annualPriceReturnPct,
    annualDividendYieldPct: indexSpec.annualDividendYieldPct,
    withdrawalMode: 'pension_55',
    reinvestTaxCredit: true,
    enableIsaToPensionTransfer: true,
    selectedStrategy: 'direct_only',
    annualFeeRatePct: indexSpec.directTerPct,
  });

  const krEtfSim = simulateTaxSavingAccounts({
    salaryBracket: input.salaryBracket,
    monthlyContributionKrw: monthlyKrw,
    horizonYears: input.horizonYears,
    annualPriceReturnPct: indexSpec.annualPriceReturnPct,
    annualDividendYieldPct: indexSpec.annualDividendYieldPct,
    withdrawalMode: 'pension_55',
    reinvestTaxCredit: true,
    enableIsaToPensionTransfer: true,
    selectedStrategy: 'combo_optimal',
    annualFeeRatePct: selectedRow.realCostPct,
  });

  const directNet = directSim.strategies.direct_only.netAfterTaxKrw;
  const directAccount: AccountAfterTaxRow = {
    code: 'direct',
    label: '미국 직투 단독',
    productLabel: indexSpec.directTicker,
    costPct: indexSpec.directTerPct,
    netAfterTaxKrw: directNet,
    totalTaxPaidKrw: directSim.strategies.direct_only.totalTaxPaidKrw,
    vsDirectKrw: 0,
  };

  const isaAccount: AccountAfterTaxRow = {
    code: 'isa',
    label: '중개형 ISA 3년 풍차',
    productLabel: selectedRow.name,
    costPct: selectedRow.realCostPct,
    netAfterTaxKrw: krEtfSim.strategies.isa_only.netAfterTaxKrw,
    totalTaxPaidKrw: krEtfSim.strategies.isa_only.totalTaxPaidKrw,
    vsDirectKrw: krEtfSim.strategies.isa_only.netAfterTaxKrw - directNet,
  };

  const pensionAccount: AccountAfterTaxRow = {
    code: 'pension',
    label: '연금저축·IRP 집중',
    productLabel: selectedRow.name,
    costPct: selectedRow.realCostPct,
    netAfterTaxKrw: krEtfSim.strategies.pension_only.netAfterTaxKrw,
    totalTaxPaidKrw: krEtfSim.strategies.pension_only.totalTaxPaidKrw,
    vsDirectKrw: krEtfSim.strategies.pension_only.netAfterTaxKrw - directNet,
  };

  const comboAccount: AccountAfterTaxRow = {
    code: 'combo',
    label: '연금·ISA 절세 조합',
    productLabel: selectedRow.name,
    costPct: selectedRow.realCostPct,
    netAfterTaxKrw: krEtfSim.strategies.combo_optimal.netAfterTaxKrw,
    totalTaxPaidKrw: krEtfSim.strategies.combo_optimal.totalTaxPaidKrw,
    vsDirectKrw: krEtfSim.strategies.combo_optimal.netAfterTaxKrw - directNet,
  };

  const accounts: readonly AccountAfterTaxRow[] = [
    comboAccount,
    pensionAccount,
    isaAccount,
    directAccount,
  ];
  const bestAccount = [...accounts].sort((a, b) => b.netAfterTaxKrw - a.netAfterTaxKrw)[0]!;
  const accountAdvantageKrw = Math.max(0, bestAccount.netAfterTaxKrw - directNet);
  const accountVsProviderMultiple =
    providerSpreadKrw > 0 ? Math.round((accountAdvantageKrw / providerSpreadKrw) * 10) / 10 : 0;

  return {
    asOf: US_ETF_REAL_COST_AS_OF,
    source: US_ETF_REAL_COST_SOURCE,
    input,
    indexSpec,
    totalPrincipalKrw,
    rows,
    selectedRow,
    cheapestRow,
    mostExpensiveRow,
    providerSpreadKrw,
    accounts,
    bestAccount,
    directAccount,
    accountAdvantageKrw,
    accountVsProviderMultiple,
  };
}

export function parseUsEtfRealCostQuery(
  searchParams: URLSearchParams | null | undefined,
): Partial<UsEtfRealCostInput> | null {
  if (!searchParams) return null;
  const indexId = parseEnumParam<UsEtfIndexId>(searchParams.get('index'), [
    'sp500',
    'nasdaq100',
    'us_dividend',
  ]);
  const monthlyMan = parseBoundedInt(searchParams.get('monthly'), 10, 500);
  const horizonYears = parseBoundedInt(searchParams.get('years'), 3, 30);
  const salaryBracket = parseEnumParam<SalaryBracket>(searchParams.get('bracket'), [
    'under_50m',
    'band_50m_55m',
    'over_55m',
  ]);
  const providerId = parseEnumParam<UsEtfProviderId>(searchParams.get('provider'), [
    'ace',
    'tiger',
    'rise',
    'kodex',
    'sol',
  ]);

  if (
    indexId === undefined &&
    monthlyMan === undefined &&
    horizonYears === undefined &&
    salaryBracket === undefined &&
    providerId === undefined
  ) {
    return null;
  }

  return {
    ...(indexId !== undefined ? { indexId } : {}),
    ...(monthlyMan !== undefined ? { monthlyMan } : {}),
    ...(horizonYears !== undefined ? { horizonYears } : {}),
    ...(salaryBracket !== undefined ? { salaryBracket } : {}),
    ...(providerId !== undefined ? { providerId } : {}),
  };
}

export function buildUsEtfRealCostConditionUrl(
  origin: string,
  input: Required<UsEtfRealCostInput>,
): string {
  return buildConditionShareUrl(origin, '/tools/us-etf-real-cost', [
    ['index', input.indexId],
    ['monthly', input.monthlyMan],
    ['years', input.horizonYears],
    ['bracket', input.salaryBracket],
    ['provider', input.providerId],
  ]);
}

export function buildUsEtfRealCostSummary(
  result: UsEtfRealCostResult,
  conditionUrl: string,
  options?: { includeUrl?: boolean },
): string {
  const bracketLabel = SALARY_BRACKET_RULES[result.input.salaryBracket].shortLabel;
  const lines = [
    `[라운드 ${result.indexSpec.shortLabel} ETF 실부담비용 비교]`,
    `선택 종목: ${result.selectedRow.name} (총보수 ${result.selectedRow.surfaceTerPct.toFixed(4)}% / 실부담 ${result.selectedRow.realCostPct.toFixed(3)}%, ${result.selectedRow.realToSurfaceMultiple}배)`,
    `조건: 월 ${result.input.monthlyMan.toLocaleString('ko-KR')}만 원 · ${result.input.horizonYears}년 · 총급여 ${bracketLabel}`,
    `누적 비용 격차(운용사 최대 vs 최저): ${formatKrwKorean(result.providerSpreadKrw)} / 절세계좌 우위(${result.bestAccount.label} vs 직투): +${formatKrwKorean(result.accountAdvantageKrw)}`,
  ];
  if (options?.includeUrl !== false) {
    lines.push(`같은 조건으로 다시 보기: ${conditionUrl}`);
  }
  return lines.join('\n');
}

export function buildUsEtfRealCostShareCardPayload(
  result: UsEtfRealCostResult,
  shareUrl: string,
): ShareCardPayload {
  const grade: ToolGrade =
    result.selectedRow.rank === 1
      ? 'S'
      : result.selectedRow.rank === 2
        ? 'A'
        : result.selectedRow.rank === 3
          ? 'B'
          : 'C';
  const topPercentile =
    result.selectedRow.rank === 1 ? 10 : result.selectedRow.rank === 2 ? 25 : 45;

  return {
    toolTitle: '국내상장 미국 ETF 실부담비용 비교기',
    grade,
    headlineLabel: `${result.selectedRow.name} 실부담비용률`,
    headlineValue: `${result.selectedRow.realCostPct.toFixed(3)}%`,
    strategyLabel: `총보수 ${result.selectedRow.surfaceTerPct.toFixed(4)}%의 ${result.selectedRow.realToSurfaceMultiple}배`,
    topPercentile,
    rankingModeLabel: '금투협 공시 기준',
    metrics: [
      {
        label: `${result.input.horizonYears}년 누적 실부담 드래그`,
        value: formatKrwKorean(result.selectedRow.cumulativeRealFeeDragKrw),
      },
      {
        label: '운용사 간 최대 비용 차',
        value: formatKrwKorean(result.providerSpreadKrw),
      },
      {
        label: `${result.bestAccount.label} vs 직투`,
        value: `+${formatKrwKorean(result.accountAdvantageKrw)}`,
      },
    ],
    shareUrl,
  };
}
