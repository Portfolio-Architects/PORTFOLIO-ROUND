import type { InteractiveHubCard, InteractiveHubId } from '../seo/internal-links.js';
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
import { stripSocialTrackingParams } from './url-state.js';
import { calculateUsEtfRealCost, normalizeUsEtfRealCostInput, parseUsEtfRealCostQuery } from './us-etf-real-cost.js';
import {
  calculateReverseSellPlan,
  calculateSimpleUsStockTax,
  DEFAULT_USD_KRW_RATE,
  type ReverseLimitMode,
} from './us-stock-tax.js';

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
  const out: UsStockTaxPresetInput = {};
  const modeRaw = searchParams.get('mode');
  if (modeRaw === 'simple' || modeRaw === 'precision' || modeRaw === 'reverse') out.mode = modeRaw;
  const limitRaw = searchParams.get('limit');
  if (limitRaw === 'basic_250m' || limitRaw === 'dependent_100m') out.limitMode = limitRaw;
  const intentRaw = searchParams.get('intent');
  if (intentRaw === 'profit_cap' || intentRaw === 'loss_offset') out.reverseIntent = intentRaw;
  const realizedMan = parseBoundedIntParam(searchParams.get('realized'), 0, MAX_US_STOCK_MAN);
  if (realizedMan !== undefined) out.realizedMan = realizedMan;
  const buyPriceUsd = parseBoundedUsdParam(searchParams.get('buy'));
  if (buyPriceUsd !== undefined) out.buyPriceUsd = buyPriceUsd;
  const currentPriceUsd = parseBoundedUsdParam(searchParams.get('cur'));
  if (currentPriceUsd !== undefined) out.currentPriceUsd = currentPriceUsd;
  const grossGainMan = parseBoundedIntParam(searchParams.get('gain'), 0, MAX_US_STOCK_MAN);
  if (grossGainMan !== undefined) out.grossGainMan = grossGainMan;
  const harvestableLossMan = parseBoundedIntParam(searchParams.get('loss'), 0, MAX_US_STOCK_MAN);
  if (harvestableLossMan !== undefined) out.harvestableLossMan = harvestableLossMan;
  const enableTlh = parseBoolFlagParam(searchParams.get('tlh'));
  if (enableTlh !== undefined) out.enableTlh = enableTlh;
  const enableTwoYearSplit = parseBoolFlagParam(searchParams.get('split'));
  if (enableTwoYearSplit !== undefined) out.enableTwoYearSplit = enableTwoYearSplit;
  const enableSpouseGift = parseBoolFlagParam(searchParams.get('gift'));
  if (enableSpouseGift !== undefined) out.enableSpouseGift = enableSpouseGift;
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Parses safe, clamped preset query params for `/tools/tax-saving-accounts`.
 * Monthly amount snaps to the UI slider step (10만 원) within [10, 500].
 */
export function parseTaxSavingAccountsPresetQuery(
  searchParams: URLSearchParams,
): TaxSavingAccountsPresetInput | null {
  if (!searchParams) return null;
  const out: TaxSavingAccountsPresetInput = {};
  const presetRaw = searchParams.get('preset');
  if (presetRaw === 'sp500' || presetRaw === 'nasdaq100' || presetRaw === 'us_dividend') {
    out.presetId = presetRaw;
  }
  const bracketRaw = searchParams.get('bracket');
  if (bracketRaw === 'under_50m' || bracketRaw === 'band_50m_55m' || bracketRaw === 'over_55m') {
    out.salaryBracket = bracketRaw;
  }
  const rawMonthly = parseBoundedIntParam(searchParams.get('monthly'), MIN_MONTHLY_MAN, MAX_MONTHLY_MAN);
  if (rawMonthly !== undefined) {
    out.monthlyMan = Math.min(MAX_MONTHLY_MAN, Math.max(MIN_MONTHLY_MAN, Math.round(rawMonthly / 10) * 10));
  }
  const horizonYears = parseBoundedIntParam(searchParams.get('years'), MIN_HORIZON_YEARS, MAX_HORIZON_YEARS);
  if (horizonYears !== undefined) out.horizonYears = horizonYears;
  const strategyRaw = searchParams.get('strategy');
  if (
    strategyRaw === 'direct_only' ||
    strategyRaw === 'isa_only' ||
    strategyRaw === 'pension_only' ||
    strategyRaw === 'combo_optimal'
  ) {
    out.selectedStrategy = strategyRaw;
  }
  const withdrawRaw = searchParams.get('withdraw');
  if (withdrawRaw === 'pension_55' || withdrawRaw === 'early_cancel') {
    out.withdrawalMode = withdrawRaw;
  }
  return Object.keys(out).length > 0 ? out : null;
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

export type SocialLandingToolId = Exclude<InteractiveHubId, 'investor-life'>;

export type InstantVerdictTone = 'benefit' | 'pressure' | 'default';

export interface SocialLandingContext {
  toolId: SocialLandingToolId;
  isThreads: boolean;
  hasPreset: boolean;
  isSharedCondition: boolean;
  matchedByRefererOnly: boolean;
  leadLabel: string | null;
  message: string;
  instantVerdict: string | null;
  instantVerdictTone: InstantVerdictTone;
  resetHref: string | null;
}

export interface ToolNextCheckLink {
  id: SocialLandingToolId;
  href: string;
  label: string;
}

const TOOL_NEXT_CHECK_LINKS: Readonly<
  Record<SocialLandingToolId, readonly [ToolNextCheckLink, ToolNextCheckLink]>
> = {
  'us-stock-tax': [
    { id: 'dependent-1m-check', href: '/tools/dependent-1m-check', label: '부양가족 100만 원 체크' },
    { id: 'tax-saving-accounts', href: '/tools/tax-saving-accounts', label: '절세 3종 계좌 비교' },
  ],
  'tax-saving-accounts': [
    { id: 'us-etf-real-cost', href: '/tools/us-etf-real-cost', label: '미국 ETF 실부담비용 비교' },
    { id: 'productive-isa', href: '/tools/productive-isa', label: '2027 생산적금융 ISA 비교' },
  ],
  'dividend-tax': [
    { id: 'tax-saving-accounts', href: '/tools/tax-saving-accounts', label: '절세 3종 계좌 비교' },
    { id: 'productive-isa', href: '/tools/productive-isa', label: '2027 생산적금융 ISA 비교' },
  ],
  'us-etf-real-cost': [
    { id: 'tax-saving-accounts', href: '/tools/tax-saving-accounts', label: '절세 3종 계좌 비교' },
    { id: 'productive-isa', href: '/tools/productive-isa', label: '2027 생산적금융 ISA 비교' },
  ],
  'productive-isa': [
    { id: 'tax-saving-accounts', href: '/tools/tax-saving-accounts', label: '절세 3종 계좌 비교' },
    { id: 'dividend-tax', href: '/tools/dividend-tax', label: '배당소득세 건보료 체크' },
  ],
  'dependent-1m-check': [
    { id: 'us-stock-tax', href: '/tools/us-stock-tax', label: '해외주식 양도세 계산' },
    { id: 'dividend-tax', href: '/tools/dividend-tax', label: '배당소득세 건보료 체크' },
  ],
};

export function getToolNextCheckLinks(
  toolId: SocialLandingToolId,
): readonly [ToolNextCheckLink, ToolNextCheckLink] {
  return TOOL_NEXT_CHECK_LINKS[toolId];
}

const TOOL_PRESET_KEYS: Readonly<Record<SocialLandingToolId, readonly string[]>> = {
  'us-stock-tax': ['mode', 'limit', 'intent', 'realized', 'buy', 'cur', 'gain', 'loss', 'tlh', 'split', 'gift'],
  'tax-saving-accounts': ['preset', 'bracket', 'monthly', 'years', 'strategy', 'withdraw'],
  'dividend-tax': ['kr', 'us', 'int', 'other', 'ins', 'gu', 'ns', 'hp', 'dividend'],
  'us-etf-real-cost': ['index', 'monthly', 'years', 'bracket', 'provider'],
  'productive-isa': ['age', 'salary', 'military', 'fin_tax', 'annual', 'us_pct', 'yield', 'years'],
  'dependent-1m-check': ['rel', 'child_count', 'gain', 'loss', 'div', 'dividend', 'other', 'bracket', 'medical', 'tuition'],
};

const INDEX_SHORT_LABELS: Readonly<Record<string, string>> = {
  sp500: 'S&P500',
  nasdaq100: '나스닥100',
  us_dividend: '미국 배당성장',
};

const RELATION_SHORT_LABELS: Readonly<Record<string, string>> = {
  child: '자녀',
  spouse: '배우자',
  parent: '부모님',
};

const NHIS_SHORT_LABELS: Readonly<Record<string, string>> = {
  employee: '직장가입자',
  dependent: '피부양자',
  local: '지역가입자',
};

function isThreadsSourceToken(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  return (
    v === 'threads' ||
    v === 'threads.net' ||
    v === 'threads.com' ||
    v.startsWith('threads_') ||
    v.startsWith('threads-')
  );
}

function isThreadsRefererUrl(referer: string | null | undefined): boolean {
  if (!referer) return false;
  try {
    const host = new URL(referer.trim()).hostname.toLowerCase();
    return host === 'threads.net' || host === 'threads.com' || host.endsWith('.threads.net') || host.endsWith('.threads.com');
  } catch {
    return false;
  }
}

function hasAnyPresetQueryParam(
  toolId: SocialLandingToolId,
  sp: URLSearchParams | null | undefined,
): boolean {
  if (!sp) return false;
  if (toolId === 'us-stock-tax') return parseUsStockTaxPresetQuery(sp) !== null;
  if (toolId === 'tax-saving-accounts') return parseTaxSavingAccountsPresetQuery(sp) !== null;
  if (toolId === 'dividend-tax' && sp.get('sh') === '1' && sp.has('ct') && sp.has('br')) {
    return ['kr', 'us', 'int', 'other', 'ns', 'gu', 'hp', 'dividend'].some((k) => Boolean(sp.get(k)?.trim()));
  }
  return TOOL_PRESET_KEYS[toolId].some((k) => Boolean(sp.get(k)?.trim()));
}

function parseLoosePositiveInt(raw: string | null): number | null {
  if (!raw) return null;
  const clean = raw.trim().replace(/,/g, '');
  if (!/^\d{1,7}$/.test(clean)) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : null;
}

function describeToolPresetDetail(
  toolId: SocialLandingToolId,
  sp: URLSearchParams | null | undefined,
): string | null {
  if (!sp) return null;
  if (toolId === 'us-stock-tax') {
    if (sp.get('mode') === 'reverse') {
      return sp.get('limit') === 'dependent_100m'
        ? '부양가족 100만 원 매도 수량'
        : '250만 원 비과세 매도 수량';
    }
    const gain = parseLoosePositiveInt(sp.get('gain'));
    const loss = parseLoosePositiveInt(sp.get('loss'));
    if (gain !== null && loss !== null && loss > 0) {
      return `수익 ${gain.toLocaleString('ko-KR')}만 원, 손실 ${loss.toLocaleString('ko-KR')}만 원`;
    }
    if (gain !== null) return `수익 ${gain.toLocaleString('ko-KR')}만 원`;
    return null;
  }

  if (toolId === 'tax-saving-accounts' || toolId === 'us-etf-real-cost') {
    const parts: string[] = [];
    const idxKey = sp.get(toolId === 'tax-saving-accounts' ? 'preset' : 'index');
    if (idxKey && INDEX_SHORT_LABELS[idxKey]) parts.push(INDEX_SHORT_LABELS[idxKey]!);
    const monthly = parseLoosePositiveInt(sp.get('monthly'));
    if (monthly !== null && monthly > 0) parts.push(`월 ${monthly.toLocaleString('ko-KR')}만 원`);
    const years = parseLoosePositiveInt(sp.get('years'));
    if (years !== null && years > 0) parts.push(`${years}년`);
    return parts.length > 0 ? parts.join(', ') : null;
  }

  if (toolId === 'dividend-tax') {
    const kr = parseLoosePositiveInt(sp.get('kr')) ?? 0;
    const us = parseLoosePositiveInt(sp.get('us')) ?? 0;
    const intr = parseLoosePositiveInt(sp.get('int')) ?? 0;
    const divAlias = parseLoosePositiveInt(sp.get('dividend')) ?? 0;
    const total = kr + us + intr + divAlias;
    const ins = sp.get('ins');
    const insLabel = ins ? NHIS_SHORT_LABELS[ins] : undefined;
    if (total > 0 && insLabel) return `연 금융소득 ${total.toLocaleString('ko-KR')}만 원, ${insLabel}`;
    if (total > 0) return `연 금융소득 ${total.toLocaleString('ko-KR')}만 원`;
    return insLabel ? `${insLabel} 기준` : null;
  }

  if (toolId === 'productive-isa') {
    const parts: string[] = [];
    const age = parseLoosePositiveInt(sp.get('age'));
    if (age !== null && age > 0) parts.push(`만 ${age}세`);
    const salary = parseLoosePositiveInt(sp.get('salary'));
    if (salary !== null && salary > 0) parts.push(`연봉 ${salary.toLocaleString('ko-KR')}만 원`);
    const annual = parseLoosePositiveInt(sp.get('annual'));
    if (annual !== null && annual > 0 && parts.length < 2) {
      parts.push(`연 투자 ${annual.toLocaleString('ko-KR')}만 원`);
    }
    return parts.length > 0 ? parts.join(', ') : null;
  }

  if (toolId === 'dependent-1m-check') {
    const rel = sp.get('rel');
    const relLabel = rel ? RELATION_SHORT_LABELS[rel] : undefined;
    const gain = parseLoosePositiveInt(sp.get('gain'));
    const div = parseLoosePositiveInt(sp.get('div')) ?? parseLoosePositiveInt(sp.get('dividend'));
    if (relLabel && gain !== null && gain > 0) {
      return `${relLabel} 해외주식 차익 ${gain.toLocaleString('ko-KR')}만 원`;
    }
    if (gain !== null && gain > 0) return `해외주식 차익 ${gain.toLocaleString('ko-KR')}만 원`;
    if (relLabel && div !== null && div > 0) return `${relLabel} 배당 ${div.toLocaleString('ko-KR')}만 원`;
    return relLabel ? `${relLabel} 공제 기준` : null;
  }

  return null;
}

function computeInstantVerdict(
  toolId: SocialLandingToolId,
  sp: URLSearchParams | null,
): { text: string; tone: InstantVerdictTone } | null {
  if (!sp) return null;
  if (toolId === 'us-stock-tax') {
    const p = parseUsStockTaxPresetQuery(sp);
    if (!p || p.mode === 'precision') return null;
    if (p.mode === 'reverse') {
      if (p.buyPriceUsd && p.currentPriceUsd && p.buyPriceUsd !== p.currentPriceUsd) {
        const rev = calculateReverseSellPlan({
          realizedNetPnlKrw: (p.realizedMan ?? 0) * 10_000,
          limitMode: p.limitMode ?? 'basic_250m',
          buyPriceUsd: p.buyPriceUsd,
          currentPriceUsd: p.currentPriceUsd,
          usdKrwRate: DEFAULT_USD_KRW_RATE,
        });
        if (rev.recommendedWholeShares > 0) {
          const lossNeed = rev.scenario === 'loss_offset_needed';
          return {
            text: `${lossNeed ? '손절 필요' : '비과세 최대'} ${rev.recommendedWholeShares.toLocaleString('ko-KR')}주`,
            tone: lossNeed ? 'pressure' : 'benefit',
          };
        }
      }
      return { text: p.limitMode === 'dependent_100m' ? '부양가족 100만 원 한도 기준' : '연 250만 원 비과세 한도 기준', tone: 'default' };
    }
    const r = calculateSimpleUsStockTax({
      grossGainKrw: (p.grossGainMan ?? 1_000) * 10_000,
      harvestableLossKrw: (p.harvestableLossMan ?? 500) * 10_000,
      enableTlh: p.enableTlh ?? false,
      enableTwoYearSplit: p.enableTwoYearSplit ?? false,
      enableSpouseGift: p.enableSpouseGift ?? false,
    });
    if (r.taxSavedKrw > 0) {
      return { text: `예상 양도세 ${formatKrwKorean(r.finalOptimizedTaxKrw)} · ${formatKrwKorean(r.taxSavedKrw)} 절세`, tone: 'benefit' };
    }
    return r.finalOptimizedTaxKrw === 0
      ? { text: '예상 양도세 0원 · 비과세 구간', tone: 'benefit' }
      : { text: `예상 양도세 ${formatKrwKorean(r.finalOptimizedTaxKrw)}`, tone: 'default' };
  }
  if (toolId === 'tax-saving-accounts') {
    const p = parseTaxSavingAccountsPresetQuery(sp);
    if (!p) return null;
    const preset = ACCOUNT_PRESETS.find((x) => x.id === (p.presetId ?? 'sp500')) ?? ACCOUNT_PRESETS[0]!;
    const r = simulateTaxSavingAccounts({
      salaryBracket: p.salaryBracket ?? 'under_50m',
      monthlyContributionKrw: (p.monthlyMan ?? Math.round(preset.monthlyContributionKrw / 10_000)) * 10_000,
      horizonYears: p.horizonYears ?? preset.horizonYears,
      annualPriceReturnPct: preset.annualPriceReturnPct,
      annualDividendYieldPct: preset.annualDividendYieldPct,
      withdrawalMode: p.withdrawalMode ?? 'pension_55',
      reinvestTaxCredit: true,
      enableIsaToPensionTransfer: true,
      selectedStrategy: p.selectedStrategy ?? 'combo_optimal',
    });
    const diff = r.selectedResult.vsDirectAdvantageKrw;
    if (diff === 0) return { text: `${r.selectedResult.label} · 세후 ${formatKrwKorean(r.selectedResult.netAfterTaxKrw)}`, tone: 'default' };
    return {
      text: `${r.selectedResult.label} · 직투 대비 ${diff > 0 ? '+' : '-'}${formatKrwKorean(Math.abs(diff))}`,
      tone: diff > 0 ? 'benefit' : 'pressure',
    };
  }
  if (toolId === 'dividend-tax') {
    const p = parseDividendTaxQuery(sp);
    if (!p) return null;
    const r = calculateDividendTax(normalizeDividendTaxInput({ ...DIVIDEND_PRESETS[2]!.input, ...p }));
    const tag = r.nhisImpact.losesDependentStatus ? '피부양자 탈락 위험' : r.comprehensiveTaxTriggered ? '종합과세 대상' : '분리과세 종결';
    return {
      text: `세후 월 ${formatKrwKorean(r.monthlyNetAfterAllKrw)} · ${tag}`,
      tone: r.nhisImpact.losesDependentStatus ? 'pressure' : !r.comprehensiveTaxTriggered ? 'benefit' : 'default',
    };
  }
  if (toolId === 'us-etf-real-cost') {
    const p = parseUsEtfRealCostQuery(sp);
    if (!p) return null;
    const r = calculateUsEtfRealCost(normalizeUsEtfRealCostInput(p));
    return {
      text: `${r.selectedRow.name} 실부담 ${r.selectedRow.realCostPct.toFixed(3)}% · 절세계좌 +${formatKrwKorean(Math.max(0, r.accountAdvantageKrw))}`,
      tone: r.accountAdvantageKrw > 0 ? 'benefit' : 'default',
    };
  }
  if (toolId === 'productive-isa') {
    const p = parseProductiveIsaQuery(sp);
    if (!p) return null;
    const r = calculateProductiveIsa(normalizeProductiveIsaInput(p));
    return r.eligibility.eligibleForProductiveIsa
      ? { text: `${r.eligibility.tierLabel} · 기존 ISA 대비 +${formatKrwKorean(Math.max(0, r.advantageVsSingleIsaKrw))}`, tone: r.advantageVsSingleIsaKrw > 0 ? 'benefit' : 'default' }
      : { text: `${r.eligibility.tierLabel} · 기존 ISA 활용`, tone: 'default' };
  }
  if (toolId === 'dependent-1m-check') {
    const p = parseDependent1mCheckQuery(sp);
    if (!p) return null;
    const r = calculateDependent1mCheck(normalizeDependent1mCheckInput(p));
    return r.isDisqualified
      ? { text: `기본공제 탈락 · 추가 세부담 ${formatKrwKorean(r.totalConfirmedYearEndLossKrw)}`, tone: 'pressure' }
      : { text: `기본공제 유지 · 100만 한도 여유 ${formatKrwKorean(r.headroomTo1mKrw)}`, tone: 'benefit' };
  }
  return null;
}

/**
 * Resolves a lightweight SSR landing context notice when a visitor arrives from Threads
 * (`utm_source=threads`/`threads.net`/`threads.com` or Threads Referer) or with active
 * calculator preset query parameters. Returns `null` on clean direct/organic visits.
 */
export function resolveSocialLandingContext(params: {
  toolId: SocialLandingToolId;
  searchParams: URLSearchParams | null | undefined;
  referer?: string | null;
  hasActivePreset?: boolean;
  hasSharedBenchmark?: boolean;
}): SocialLandingContext | null {
  const { toolId, searchParams, referer, hasActivePreset, hasSharedBenchmark = false } = params;
  const isThreadsQuery =
    isThreadsSourceToken(searchParams?.get('utm_source')) ||
    isThreadsSourceToken(searchParams?.get('ref')) ||
    isThreadsSourceToken(searchParams?.get('src'));
  const isThreadsRef = isThreadsRefererUrl(referer);
  const isThreads = isThreadsQuery || isThreadsRef;
  const cleanParams = searchParams ? stripSocialTrackingParams(searchParams) : null;

  const hasPreset =
    typeof hasActivePreset === 'boolean'
      ? hasActivePreset
      : hasAnyPresetQueryParam(toolId, cleanParams);

  if (!isThreads && (!hasPreset || hasSharedBenchmark)) return null;

  const isSharedCondition = Boolean(hasPreset && cleanParams?.get('sh') === '1');
  const detail = hasPreset ? describeToolPresetDetail(toolId, cleanParams) : null;
  const verdict = hasPreset ? computeInstantVerdict(toolId, cleanParams) : null;
  const matchedByRefererOnly = Boolean(
    isThreadsRef && !isThreadsQuery && !hasPreset && (!cleanParams || [...cleanParams.keys()].length === 0),
  );

  if (isThreads && !hasPreset) {
    return {
      toolId,
      isThreads: true,
      hasPreset: false,
      isSharedCondition: false,
      matchedByRefererOnly,
      leadLabel: '쓰레드에서 연결됨',
      message: hasSharedBenchmark
        ? '공유된 결과와 내 조건을 로그인 없이 바로 비교해 보세요.'
        : '내 숫자를 넣으면 로그인 없이 바로 계산됩니다.',
      instantVerdict: null,
      instantVerdictTone: 'default',
      resetHref: null,
    };
  }

  return {
    toolId,
    isThreads,
    hasPreset: true,
    isSharedCondition,
    matchedByRefererOnly: isThreads ? matchedByRefererOnly : false,
    leadLabel: isThreads ? '쓰레드 예시' : isSharedCondition ? '공유된 조건' : '예시 조건',
    message: detail
      ? `${detail} 값이 미리 채워졌습니다. 내 숫자로 바로 바꿔 계산해 보세요.`
      : isThreads
        ? '예시 값이 미리 채워졌습니다. 내 숫자로 바로 바꿔 계산해 보세요.'
        : isSharedCondition
          ? '공유된 입력 조건이 미리 채워졌습니다. 내 숫자로 바로 바꿔 계산해 보세요.'
          : '예시 조건이 미리 채워졌습니다. 내 숫자로 바로 바꿔 계산해 보세요.',
    instantVerdict: verdict?.text ?? null,
    instantVerdictTone: verdict?.tone ?? 'default',
    resetHref: `/tools/${toolId}`,
  };
}

