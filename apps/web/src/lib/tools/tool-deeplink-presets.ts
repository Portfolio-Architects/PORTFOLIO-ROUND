import type { InteractiveHubCard, InteractiveHubId } from '../seo/internal-links.js';
import type {
  AccountPresetId,
  AccountStrategyCode,
  SalaryBracket,
  WithdrawalMode,
} from './tax-saving-accounts.js';
import type { ReverseLimitMode } from './us-stock-tax-reverse.js';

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

export interface ResolvedBriefingHubDeepLink {
  href: string;
  presetSummary: string | null;
}

const MAX_US_STOCK_MAN = 200_000;
const MAX_USD_PRICE = 100_000;
const MIN_MONTHLY_MAN = 10;
const MAX_MONTHLY_MAN = 500;
const MIN_HORIZON_YEARS = 3;
const MAX_HORIZON_YEARS = 30;

function parseBoundedIntParam(
  raw: string | null,
  min: number,
  max: number,
): number | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^\d{1,6}$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function parseBoundedUsdParam(raw: string | null): number | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^\d{1,6}(?:\.\d{1,2})?$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.min(MAX_USD_PRICE, Math.max(1, Math.round(parsed * 100) / 100));
}

function parseBoolFlagParam(raw: string | null): boolean | undefined {
  if (raw === '1') return true;
  if (raw === '0') return false;
  return undefined;
}

/**
 * Parses safe, clamped preset query params for `/tools/us-stock-tax`.
 * Compatible with `?s=...` scorecard share links (returns null when no preset params exist).
 */
export function parseUsStockTaxPresetQuery(
  searchParams: URLSearchParams,
): UsStockTaxPresetInput | null {
  if (!searchParams) return null;

  const modeRaw = searchParams.get('mode');
  const mode: UsStockTaxMode | undefined =
    modeRaw === 'simple' || modeRaw === 'precision' || modeRaw === 'reverse'
      ? modeRaw
      : undefined;

  const limitRaw = searchParams.get('limit');
  const limitMode: ReverseLimitMode | undefined =
    limitRaw === 'basic_250m' || limitRaw === 'dependent_100m' ? limitRaw : undefined;

  const intentRaw = searchParams.get('intent');
  const reverseIntent: UsStockReverseIntent | undefined =
    intentRaw === 'profit_cap' || intentRaw === 'loss_offset' ? intentRaw : undefined;

  const realizedMan = parseBoundedIntParam(searchParams.get('realized'), 0, MAX_US_STOCK_MAN);
  const buyPriceUsd = parseBoundedUsdParam(searchParams.get('buy'));
  const currentPriceUsd = parseBoundedUsdParam(searchParams.get('cur'));
  const grossGainMan = parseBoundedIntParam(searchParams.get('gain'), 0, MAX_US_STOCK_MAN);
  const harvestableLossMan = parseBoundedIntParam(searchParams.get('loss'), 0, MAX_US_STOCK_MAN);
  const enableTlh = parseBoolFlagParam(searchParams.get('tlh'));
  const enableTwoYearSplit = parseBoolFlagParam(searchParams.get('split'));
  const enableSpouseGift = parseBoolFlagParam(searchParams.get('gift'));

  const hasAny =
    mode !== undefined ||
    limitMode !== undefined ||
    reverseIntent !== undefined ||
    realizedMan !== undefined ||
    buyPriceUsd !== undefined ||
    currentPriceUsd !== undefined ||
    grossGainMan !== undefined ||
    harvestableLossMan !== undefined ||
    enableTlh !== undefined ||
    enableTwoYearSplit !== undefined ||
    enableSpouseGift !== undefined;

  if (!hasAny) return null;

  return {
    ...(mode !== undefined ? { mode } : {}),
    ...(limitMode !== undefined ? { limitMode } : {}),
    ...(reverseIntent !== undefined ? { reverseIntent } : {}),
    ...(realizedMan !== undefined ? { realizedMan } : {}),
    ...(buyPriceUsd !== undefined ? { buyPriceUsd } : {}),
    ...(currentPriceUsd !== undefined ? { currentPriceUsd } : {}),
    ...(grossGainMan !== undefined ? { grossGainMan } : {}),
    ...(harvestableLossMan !== undefined ? { harvestableLossMan } : {}),
    ...(enableTlh !== undefined ? { enableTlh } : {}),
    ...(enableTwoYearSplit !== undefined ? { enableTwoYearSplit } : {}),
    ...(enableSpouseGift !== undefined ? { enableSpouseGift } : {}),
  };
}

/**
 * Parses safe, clamped preset query params for `/tools/tax-saving-accounts`.
 * Monthly amount snaps to the UI slider step (10만 원) within [10, 500].
 */
export function parseTaxSavingAccountsPresetQuery(
  searchParams: URLSearchParams,
): TaxSavingAccountsPresetInput | null {
  if (!searchParams) return null;

  const presetRaw = searchParams.get('preset');
  const presetId: AccountPresetId | undefined =
    presetRaw === 'sp500' || presetRaw === 'nasdaq100' || presetRaw === 'us_dividend'
      ? presetRaw
      : undefined;

  const bracketRaw = searchParams.get('bracket');
  const salaryBracket: SalaryBracket | undefined =
    bracketRaw === 'under_50m' || bracketRaw === 'band_50m_55m' || bracketRaw === 'over_55m'
      ? bracketRaw
      : undefined;

  const rawMonthly = parseBoundedIntParam(
    searchParams.get('monthly'),
    MIN_MONTHLY_MAN,
    MAX_MONTHLY_MAN,
  );
  const monthlyMan =
    rawMonthly !== undefined
      ? Math.min(MAX_MONTHLY_MAN, Math.max(MIN_MONTHLY_MAN, Math.round(rawMonthly / 10) * 10))
      : undefined;

  const horizonYears = parseBoundedIntParam(
    searchParams.get('years'),
    MIN_HORIZON_YEARS,
    MAX_HORIZON_YEARS,
  );

  const strategyRaw = searchParams.get('strategy');
  const selectedStrategy: AccountStrategyCode | undefined =
    strategyRaw === 'direct_only' ||
    strategyRaw === 'isa_only' ||
    strategyRaw === 'pension_only' ||
    strategyRaw === 'combo_optimal'
      ? strategyRaw
      : undefined;

  const withdrawRaw = searchParams.get('withdraw');
  const withdrawalMode: WithdrawalMode | undefined =
    withdrawRaw === 'pension_55' || withdrawRaw === 'early_cancel' ? withdrawRaw : undefined;

  const hasAny =
    presetId !== undefined ||
    salaryBracket !== undefined ||
    monthlyMan !== undefined ||
    horizonYears !== undefined ||
    selectedStrategy !== undefined ||
    withdrawalMode !== undefined;

  if (!hasAny) return null;

  return {
    ...(presetId !== undefined ? { presetId } : {}),
    ...(salaryBracket !== undefined ? { salaryBracket } : {}),
    ...(monthlyMan !== undefined ? { monthlyMan } : {}),
    ...(horizonYears !== undefined ? { horizonYears } : {}),
    ...(selectedStrategy !== undefined ? { selectedStrategy } : {}),
    ...(withdrawalMode !== undefined ? { withdrawalMode } : {}),
  };
}

interface BriefingHubPresetRule {
  query: string;
  summary: string;
}

type BriefingHubPresetMap = Readonly<
  Record<string, Partial<Readonly<Record<InteractiveHubId, BriefingHubPresetRule>>>>
>;

/**
 * Curated per-article calculator deep-links so readers jump straight from a briefing
 * into the calculator pre-populated with that article's real-world scenario.
 * Canonical hub `href` remains clean in `internal-links.ts` for SEO & validator parity.
 */
const BRIEFING_HUB_PRESETS: BriefingHubPresetMap = {
  'us-stock-tax-year-end-2026-sell-deadline-t1': {
    'us-stock-tax': {
      query: 'gain=1000&loss=500&tlh=1&split=1',
      summary: '수익 1,000만 원, 손실 500만 원 손익통산과 분할 익절 조건으로 바로 열립니다',
    },
  },
  'us-stock-dependent-1m-deduction-minor-gift': {
    'dependent-1m-check': {
      query: 'rel=child&child_count=1&gain=180&loss=0&bracket=26.4',
      summary: '자녀 1명 해외주식 차익 180만 원 부양가족 탈락과 예외 공제 조건으로 바로 열립니다',
    },
    'us-stock-tax': {
      query: 'mode=reverse&limit=dependent_100m&intent=profit_cap&realized=0',
      summary: '부양가족 100만 원 한도에 맞춘 최대 매도 주수 계산 모드로 바로 열립니다',
    },
  },
  'spouse-us-stock-gift-4month-average-tax-guide': {
    'us-stock-tax': {
      query: 'gain=3000&loss=0&gift=1',
      summary: '수익 3,000만 원 배우자 증여 절세 조건으로 바로 열립니다',
    },
  },
  'us-stock-tax-fifo-vs-moving-average-brokers': {
    'us-stock-tax': {
      query: 'gain=1200&loss=300&tlh=1',
      summary: '수익 1,200만 원, 손실 300만 원 손익통산 조건으로 바로 열립니다',
    },
  },
  'us-stock-tax-hometax-self-filing-late-penalty': {
    'us-stock-tax': {
      query: 'gain=1000&loss=0',
      summary: '수익 1,000만 원 기준 예상 양도세 165만 원 조건으로 바로 열립니다',
    },
  },
  'us-stock-dividend-vs-capital-gain-health-insurance': {
    'dividend-tax': {
      query: 'kr=600&us=1600&int=0&other=0&ins=dependent',
      summary: '연 배당 2,200만 원 피부양자 탈락 기준 조건으로 바로 열립니다',
    },
    'us-stock-tax': {
      query: 'gain=2200&loss=0',
      summary: '같은 2,200만 원 양도차익 세금 비교 조건으로 바로 열립니다',
    },
  },
  'pension-isa-us-dividend-foreign-tax-credit-2026': {
    'tax-saving-accounts': {
      query: 'preset=us_dividend&monthly=50&years=15&strategy=combo_optimal',
      summary: '미국 배당성장 ETF 월 50만 원, 15년 절세 조합 조건으로 바로 열립니다',
    },
    'us-etf-real-cost': {
      query: 'index=us_dividend&monthly=50&years=15',
      summary: '미국배당다우존스 ETF 4사 실부담비용과 계좌별 세후 비교 조건으로 바로 열립니다',
    },
    'dividend-tax': {
      query: 'kr=800&us=1400&int=0&other=5400&ins=employee',
      summary: '국내 800만 원, 미국 1,400만 원 직장인 외국납부세액공제 조건으로 바로 열립니다',
    },
  },
  'korea-listed-us-etf-real-expense-ratio-comparison': {
    'us-etf-real-cost': {
      query: 'index=sp500&monthly=50&years=15',
      summary: 'S&P500 5사 실부담비용률과 15년 계좌별 세후 비교 조건으로 바로 열립니다',
    },
    'tax-saving-accounts': {
      query: 'preset=sp500&monthly=50&years=15&strategy=combo_optimal',
      summary: 'S&P500 적립 월 50만 원, 15년 절세 조합과 직투 비교로 바로 열립니다',
    },
  },
  'pension-savings-600-vs-irp-300-tax-credit-order': {
    'tax-saving-accounts': {
      query: 'preset=sp500&bracket=over_55m&monthly=80&years=15&strategy=pension_only',
      summary: '월 80만 원, 연금저축과 IRP 집중 세액공제 조건으로 바로 열립니다',
    },
  },
  'year-end-pension-irp-deposit-deadline-isa-carryover': {
    'tax-saving-accounts': {
      query: 'preset=sp500&bracket=over_55m&monthly=80&years=15&strategy=combo_optimal',
      summary: '월 80만 원, 연금과 ISA 절세 조합 조건으로 바로 열립니다',
    },
  },
  'productive-finance-isa-vs-brokerage-isa-2027': {
    'productive-isa': {
      query: 'age=29&salary=5500&annual=2000&us_pct=60',
      summary: '만 29세, 연봉 5,500만 원, 미국 ETF 60% 투트랙 배분 조건으로 바로 열립니다',
    },
    'tax-saving-accounts': {
      query: 'preset=sp500&monthly=100&years=15&strategy=isa_only',
      summary: '월 100만 원, 중개형 ISA 3년 풍차와 직투 비교로 바로 열립니다',
    },
  },
  'private-pension-15m-limit-withdrawal-order-55': {
    'tax-saving-accounts': {
      query: 'preset=sp500&monthly=80&years=20&withdraw=pension_55&strategy=pension_only',
      summary: '월 80만 원, 20년 적립 후 55세 연금수령 조건으로 바로 열립니다',
    },
  },
  'irp-severance-pension-tax-50-percent-reduction-2026': {
    'tax-saving-accounts': {
      query: 'preset=sp500&monthly=80&years=20&withdraw=pension_55&strategy=pension_only',
      summary: '20년 장기 적립 후 55세 연금수령 세후 비교 조건으로 바로 열립니다',
    },
  },
  'korea-household-net-worth-2026-mean-vs-median': {
    'investor-life': {
      query: '',
      summary: '2026년 가계금융복지조사 순자산 구간을 0세부터 은퇴까지 직접 체험해 보세요',
    },
    'tax-saving-accounts': {
      query: 'preset=sp500&monthly=80&years=20&withdraw=pension_55&strategy=combo_optimal',
      summary: '월 80만 원, 20년 금융자산 축적 연금과 ISA 조합 조건으로 바로 열립니다',
    },
  },
  'national-pension-2026-reform-early-vs-deferred-breakeven': {
    'investor-life': {
      query: '',
      summary: '국민연금 수령 시점과 은퇴 후 현금흐름 변화를 한 평생 시뮬레이션으로 체험해 보세요',
    },
    'dividend-tax': {
      query: 'kr=1200&us=1200&int=0&other=0&ins=local',
      summary: '은퇴 후 지역가입자 연 배당 2,400만 원 세금과 건보료 조건으로 바로 열립니다',
    },
  },
  'korea-retirement-living-cost-354m-pension-gap-2026': {
    'investor-life': {
      query: '',
      summary: '은퇴 부부 생활비와 국민연금 부족분을 한 평생 시뮬레이션으로 직접 체험해 보세요',
    },
    'tax-saving-accounts': {
      query: 'preset=sp500&monthly=80&years=20&withdraw=pension_55&strategy=combo_optimal',
      summary: '월 80만 원, 20년 노후 자금 연금과 ISA 조합 조건으로 바로 열립니다',
    },
  },
  'trinity-4-percent-rule-sequence-risk-cash-bucket': {
    'investor-life': {
      query: '',
      summary: '초반 하락장과 은퇴 인출 버킷 전략을 한 평생 시뮬레이션으로 직접 체험해 보세요',
    },
    'dividend-tax': {
      query: 'kr=1200&us=1200&int=0&other=0&ins=local',
      summary: '은퇴 후 지역가입자 연 배당 2,400만 원 세금과 건보료 조건으로 바로 열립니다',
    },
  },
};

export function getCuratedBriefingHubOrder(briefingSlug: string): readonly InteractiveHubId[] {
  const slugKey = typeof briefingSlug === 'string' ? briefingSlug.trim() : '';
  const entry = slugKey ? BRIEFING_HUB_PRESETS[slugKey] : undefined;
  if (!entry) return [];
  return Object.keys(entry) as InteractiveHubId[];
}

export function resolveBriefingHubDeepLink(
  briefingSlug: string,
  hub: InteractiveHubCard,
): ResolvedBriefingHubDeepLink {
  const slugKey = typeof briefingSlug === 'string' ? briefingSlug.trim() : '';
  const rule = slugKey ? BRIEFING_HUB_PRESETS[slugKey]?.[hub.id] : undefined;
  if (!rule) {
    return { href: hub.href, presetSummary: null };
  }
  const cleanQuery = rule.query.trim().replace(/^\?+/, '');
  return {
    href: cleanQuery ? `${hub.href}?${cleanQuery}` : hub.href,
    presetSummary: rule.summary,
  };
}

export function listMappedBriefingHubPresetSlugs(): readonly string[] {
  return Object.keys(BRIEFING_HUB_PRESETS);
}

const TOOLS_FAQ_SIBLING_CLUSTER_MAP: Readonly<Record<string, readonly string[]>> = {
  'us-stock-dividend-vs-capital-gain-health-insurance': [
    'pension-isa-us-dividend-foreign-tax-credit-2026',
    'national-pension-2026-reform-early-vs-deferred-breakeven',
    'us-stock-dependent-1m-deduction-minor-gift',
    'productive-finance-isa-vs-brokerage-isa-2027',
  ],
  'pension-isa-us-dividend-foreign-tax-credit-2026': [
    'korea-listed-us-etf-real-expense-ratio-comparison',
    'pension-savings-600-vs-irp-300-tax-credit-order',
    'productive-finance-isa-vs-brokerage-isa-2027',
    'us-stock-dividend-vs-capital-gain-health-insurance',
  ],
  'korea-household-net-worth-2026-mean-vs-median': [
    'korea-retirement-living-cost-354m-pension-gap-2026',
    'national-pension-2026-reform-early-vs-deferred-breakeven',
    'trinity-4-percent-rule-sequence-risk-cash-bucket',
    'private-pension-15m-limit-withdrawal-order-55',
  ],
  'korea-retirement-living-cost-354m-pension-gap-2026': [
    'korea-household-net-worth-2026-mean-vs-median',
    'national-pension-2026-reform-early-vs-deferred-breakeven',
    'trinity-4-percent-rule-sequence-risk-cash-bucket',
    'private-pension-15m-limit-withdrawal-order-55',
  ],
  'national-pension-2026-reform-early-vs-deferred-breakeven': [
    'korea-retirement-living-cost-354m-pension-gap-2026',
    'trinity-4-percent-rule-sequence-risk-cash-bucket',
    'us-stock-dividend-vs-capital-gain-health-insurance',
    'private-pension-15m-limit-withdrawal-order-55',
  ],
  'trinity-4-percent-rule-sequence-risk-cash-bucket': [
    'korea-retirement-living-cost-354m-pension-gap-2026',
    'national-pension-2026-reform-early-vs-deferred-breakeven',
    'korea-household-net-worth-2026-mean-vs-median',
    'private-pension-15m-limit-withdrawal-order-55',
  ],
};

export function getCuratedSiblingBriefingSlugs(slug: string): readonly string[] {
  const key = typeof slug === 'string' ? slug.trim() : '';
  return key ? (TOOLS_FAQ_SIBLING_CLUSTER_MAP[key] ?? []) : [];
}
