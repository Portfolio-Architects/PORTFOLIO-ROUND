import { formatKrwMan, nextRandom, REGION_META } from './birth.js';
import { getRegionalHomePriceMan } from './market-timeline-core.js';
import type {
  CareerId,
  EventCategory,
  EventChoiceEffect,
  HubActionView,
  HubAxisId,
  HubCardRole,
  LifeSimState,
  PortfolioAllocation,
  RelationshipRole,
} from './types.js';

export interface HubAxisMeta {
  id: HubAxisId;
  label: string;
  shortLabel: string;
  summary: string;
}

export const HUB_AXIS_LIST: readonly HubAxisMeta[] = [
  { id: 'career', label: '일과 진로', shortLabel: '일', summary: '성과와 급여, 이직과 독립을 직접 선택합니다' },
  { id: 'assets', label: '자산 주거', shortLabel: '자산', summary: '자산 배분과 집, 대출과 생활비를 관리합니다' },
  { id: 'relations', label: '인간관계', shortLabel: '관계', summary: '가족과 단짝, 선배와 반려자의 인연을 챙깁니다' },
  { id: 'growth', label: '성장 도전', shortLabel: '성장', summary: '건강과 공부, 자격증과 큰 도전을 실행합니다' },
] as const;

export type HubEventEligibilityFn = (eventId: string) => boolean;

export const HUB_PENSION_CAP_MAN = 1600;

export interface HubActionResolution {
  axis: HubAxisId;
  actionLabel: string;
  eventCategory: EventCategory;
  effect: EventChoiceEffect;
  nextRngState: number;
  activateRelation?: {
    id: RelationshipRole;
    initialCloseness: number;
    roleLabel?: string;
    name?: string;
  };
  triggerEventId?: string;
  feedTitle: string;
  feedTone: 'positive' | 'negative' | 'neutral';
}

export function fmtHubKrw(manValue: number): string {
  return formatKrwMan(manValue, { compact: true });
}

export function createHubResolverContext(state: LifeSimState, view: HubActionView) {
  let rng = state.rngState;
  const roll = (): number => {
    const step = nextRandom(rng);
    rng = step.nextState;
    return step.value;
  };
  const hubRes = (
    axis: HubAxisId,
    eventCategory: EventCategory,
    feedTitle: string,
    effect: EventChoiceEffect,
    feedTone: HubActionResolution['feedTone'] = 'positive',
    extra?: Pick<HubActionResolution, 'activateRelation' | 'triggerEventId'>,
  ): HubActionResolution => ({
    axis,
    actionLabel: view.label,
    eventCategory,
    nextRngState: rng,
    ...extra,
    feedTitle,
    feedTone,
    effect,
  });
  return { roll, hubRes };
}

export function cleanMan(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val);
  return Object.is(r, -0) ? 0 : r;
}

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function computeLiquidMan(state: LifeSimState): number {
  return cleanMan(state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan);
}

export function computeDebtRepayPlan(state: LifeSimState): {
  totalDebt: number;
  liquid: number;
  canRepay: boolean;
  repayAmt: number;
  usesInvestments: boolean;
} {
  const totalDebt = cleanMan(state.otherDebtMan + state.mortgageDebtMan);
  const liquid = computeLiquidMan(state);
  const canRepay = totalDebt > 0 && (state.cashMan >= 200 || liquid >= 500);
  const fundingPool = state.cashMan >= 200 ? state.cashMan : liquid;
  const repayAmt = canRepay
    ? Math.min(totalDebt, Math.max(200, cleanMan(fundingPool * 0.45)))
    : 0;
  const usesInvestments = canRepay && state.cashMan < repayAmt;
  return { totalDebt, liquid, canRepay, repayAmt, usesInvestments };
}

export function computePensionPlanSpec(state: LifeSimState): {
  capped: boolean;
  canPlan: boolean;
  costMan: number;
  pensionAddMan: number;
} {
  const capped = state.annualPensionMan >= HUB_PENSION_CAP_MAN;
  const canPlan = !capped && state.cashMan >= 150;
  const costMan = state.cashMan >= 450 ? 320 : 120;
  const pensionAddMan = costMan >= 300 ? 150 : 70;
  return { capped, canPlan, costMan, pensionAddMan };
}

export function canAffordHomeHub(state: LifeSimState): {
  canBuy: boolean;
  priceMan: number;
  requiredDownMan: number;
  liquidAssetsMan: number;
} {
  const priceMan = getRegionalHomePriceMan(state.currentRegion, state.year);
  const isRetiredCashOnly =
    (state.age >= 60 || state.career === 'retired') && state.annualIncomeMan <= 0;
  const requiredDownMan = isRetiredCashOnly ? priceMan : cleanMan(priceMan * 0.35);
  const liquidAssetsMan = computeLiquidMan(state);
  const estMortgage = Math.max(0, priceMan - requiredDownMan);
  const estAnnualDebtService = cleanMan(estMortgage * 0.068);
  const regionalBaseLiving = cleanMan(
    state.annualLivingCostMan * REGION_META[state.currentRegion].livingCostMultiplier,
  );
  const estOtherDebtService = cleanMan(state.otherDebtMan * 0.08);
  const affordableMortgageAnnual = Math.max(
    0,
    Math.min(
      state.annualIncomeMan * 0.42,
      (state.annualIncomeMan - regionalBaseLiving * 0.88) * 0.72,
    ) - estOtherDebtService,
  );
  const dsrAffordable = isRetiredCashOnly
    ? state.otherDebtMan === 0 && liquidAssetsMan >= cleanMan(priceMan * 1.15)
    : state.annualIncomeMan > 0
      ? state.otherDebtMan < 5000 && estAnnualDebtService <= affordableMortgageAnnual
      : liquidAssetsMan >= cleanMan(priceMan * 0.55);
  const canBuy =
    state.age >= 20 &&
    state.housing !== 'owner' &&
    liquidAssetsMan >= requiredDownMan &&
    dsrAffordable;

  return { canBuy, priceMan, requiredDownMan, liquidAssetsMan };
}

export function canYeonkkeulHomeHub(state: LifeSimState): {
  canYeonkkeul: boolean;
  priceMan: number;
  minDownMan: number;
  liquidAssetsMan: number;
} {
  const homeCheck = canAffordHomeHub(state);
  const minDownMan = cleanMan(homeCheck.priceMan * 0.15);
  const canYeonkkeul =
    state.age >= 24 &&
    state.age < 58 &&
    state.housing !== 'owner' &&
    !homeCheck.canBuy &&
    state.annualIncomeMan > 0 &&
    homeCheck.liquidAssetsMan >= minDownMan;
  return {
    canYeonkkeul,
    priceMan: homeCheck.priceMan,
    minDownMan,
    liquidAssetsMan: homeCheck.liquidAssetsMan,
  };
}

const ATTACK_HUB_ACTION_IDS = new Set<string>([
  'growth_leverage_bet',
  'assets_yeonkkeul_home',
  'growth_bold_bet',
  'growth_open_arc',
  'career_pivot_independent',
  'career_side_hustle',
]);

const DEFENSE_HUB_ACTION_IDS = new Set<string>([
  'assets_repay_debt',
  'assets_sell_home',
  'assets_trim_budget',
  'assets_move_rural',
  'career_rest',
  'career_retire_now',
  'growth_exercise_health',
  'growth_legacy_share',
  'rel_find_partner',
  'rel_date_partner',
  'rel_propose_marriage',
  'rel_plan_child',
  'rel_care_child',
  'rel_hangout_friend',
  'rel_meet_mentor',
  'rel_care_mother',
  'rel_care_father',
]);

export function getHubActionRole(actionId: string): HubCardRole {
  if (ATTACK_HUB_ACTION_IDS.has(actionId)) return 'attack';
  if (DEFENSE_HUB_ACTION_IDS.has(actionId) || actionId.startsWith('rel_')) return 'defense';
  return 'steady';
}

/**
 * Gently shifts portfolio allocation in response to the chosen 3-card hub role
 * (attack -> deploys cash into risk/stocks, steady -> trims excess high-risk into core stocks,
 * defense -> builds cash buffer) while strictly preserving 100% integer sum.
 */
export function deriveHubAutoAllocationShift(
  current: PortfolioAllocation,
  role: HubCardRole,
  year: number,
): PortfolioAllocation {
  const next: PortfolioAllocation = {
    cashPct: Math.max(0, Math.round(current.cashPct)),
    krStockPct: Math.max(0, Math.round(current.krStockPct)),
    usStockPct: Math.max(0, Math.round(current.usStockPct)),
    highRiskPct: Math.max(0, Math.round(current.highRiskPct)),
  };

  if (role === 'attack') {
    const takeCash = Math.min(10, next.cashPct);
    next.cashPct -= takeCash;
    if (year < 1975) {
      next.krStockPct += takeCash;
    } else {
      const hrRoom = Math.max(0, 50 - next.highRiskPct);
      const hrAdd = Math.min(Math.floor(takeCash / 2), hrRoom);
      next.highRiskPct += hrAdd;
      next.usStockPct += takeCash - hrAdd;
      if (takeCash < 5 && next.highRiskPct < 45 && next.krStockPct >= 5) {
        next.krStockPct -= 5;
        next.highRiskPct += 5;
      }
    }
    return next;
  }

  if (role === 'steady') {
    if (next.highRiskPct > 20) {
      const trim = Math.min(5, next.highRiskPct - 20);
      next.highRiskPct -= trim;
      if (year < 1975) {
        next.krStockPct += trim;
      } else {
        next.usStockPct += trim;
      }
    } else if (next.cashPct > 55) {
      const deploy = Math.min(5, next.cashPct - 55);
      next.cashPct -= deploy;
      if (year < 1975) {
        next.krStockPct += deploy;
      } else {
        next.usStockPct += deploy;
      }
    }
    return next;
  }

  // defense: shift up to 10%p into cash from highRisk -> krStock -> usStock
  let remaining = Math.min(10, 100 - next.cashPct);
  for (const key of ['highRiskPct', 'krStockPct', 'usStockPct'] as const) {
    if (remaining <= 0) break;
    const take = Math.min(next[key], remaining);
    next[key] -= take;
    next.cashPct += take;
    remaining -= take;
  }
  return next;
}

export function nextPromotedTitle(career: CareerId, currentTitle: string, year: number): string {
  if (year < 1975) {
    if (currentTitle.includes('부장')) return '상사 임원';
    if (currentTitle.includes('과장')) return '상사 부장';
    if (currentTitle.includes('계장') || currentTitle.includes('주임')) return '상사 과장';
    return '주임 서기';
  }
  if (career === 'public_servant') {
    if (currentTitle.includes('국장') || currentTitle.includes('팀장')) return '고위 간부';
    if (currentTitle.includes('사무관') || currentTitle.includes('과장')) return '부서 팀장';
    return '책임 주무관';
  }
  if (career === 'tech_it') {
    if (currentTitle.includes('리드') || currentTitle.includes('이사')) return '기술 임원';
    if (currentTitle.includes('시니어') || currentTitle.includes('팀장')) return '개발 리드';
    return '시니어 개발자';
  }
  if (career === 'professional') {
    if (currentTitle.includes('파트너') || currentTitle.includes('대표')) return '대표 파트너';
    return '파트너 전문가';
  }
  if (currentTitle.includes('부장')) return '기업 임원';
  if (currentTitle.includes('차장')) return '부서 부장';
  if (currentTitle.includes('과장')) return '팀 차장';
  if (currentTitle.includes('대리')) return '핵심 과장';
  return '실무 대리';
}
