import {
  BIRTH_TIER_META,
  CAREER_LABELS,
  formatKrwMan,
  generateBirthProfile,
  nextRandom,
  REGION_META,
  TRAIT_LIST,
} from './birth.js';
import { buildLifeSimResult } from './endings.js';
import { CAREER_EVENTS } from './events-career.js';
import { LIFE_EVENTS } from './events-life.js';
import { MARKET_EVENTS } from './events-market.js';
import { YOUTH_EVENTS } from './events-youth.js';
import { getRegionalHomePriceMan, resolveMarketYear } from './market-timeline.js';
import type {
  BirthProfile,
  BirthTierId,
  ChronicleEntry,
  EventChoiceEffect,
  LifeEndReason,
  LifeEventChoice,
  LifeEventDefinition,
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
  YearlyMarketData,
} from './types.js';

export const ALL_LIFE_EVENTS: readonly LifeEventDefinition[] = [
  ...YOUTH_EVENTS,
  ...CAREER_EVENTS,
  ...MARKET_EVENTS,
  ...LIFE_EVENTS,
];

export const DEFAULT_ALLOCATION: PortfolioAllocation = {
  cashPct: 25,
  krStockPct: 25,
  usStockPct: 45,
  highRiskPct: 5,
};

export interface PortfolioPreset {
  id: string;
  label: string;
  allocation: PortfolioAllocation;
}

export const PORTFOLIO_PRESETS: readonly PortfolioPreset[] = [
  {
    id: 'safe',
    label: '예적금 안전',
    allocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
  },
  {
    id: 'balanced',
    label: '한미 균형',
    allocation: { cashPct: 25, krStockPct: 25, usStockPct: 45, highRiskPct: 5 },
  },
  {
    id: 'us_focus',
    label: '미국 중심',
    allocation: { cashPct: 15, krStockPct: 15, usStockPct: 65, highRiskPct: 5 },
  },
  {
    id: 'aggressive',
    label: '공격 성장',
    allocation: { cashPct: 5, krStockPct: 20, usStockPct: 45, highRiskPct: 30 },
  },
] as const;

export const RETIREMENT_AGE = 60;
export const BANKRUPTCY_NET_WORTH_MAN = -10000;

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function clampStat(val: number): number {
  return Math.round(clamp(val, 0, 100));
}

/**
 * Smooth diminishing returns for positive stat gains above 70 (70~84 and 85~99)
 * so career & literacy remain dynamic across a 50-year life instead of saturating
 * near 97~100 by age 38, while keeping early/mid growth crisp and all 28 endings reachable.
 */
export function applyScaledStatDelta(current: number, rawDelta: number | undefined): number {
  if (!rawDelta) return current;
  if (rawDelta < 0) return clampStat(current + rawDelta);

  let gain: number;
  if (current >= 92) {
    gain = rawDelta >= 10 ? 1 : 0;
  } else if (current >= 85) {
    gain = rawDelta >= 7 ? 1 : 0;
  } else if (current >= 78) {
    gain = Math.round(rawDelta * 0.18);
  } else if (current >= 70) {
    gain = Math.round(rawDelta * 0.28);
  } else if (current >= 60) {
    gain = Math.max(1, Math.round(rawDelta * 0.5));
  } else {
    gain = Math.max(1, Math.round(rawDelta * 0.7));
  }

  return clampStat(current + gain);
}

function cleanMan(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val);
  return Object.is(r, -0) ? 0 : r;
}

export function normalizeAllocation(
  input: Partial<PortfolioAllocation>,
  base: PortfolioAllocation = DEFAULT_ALLOCATION,
): PortfolioAllocation {
  const raw = {
    cashPct: Math.max(0, Math.round(input.cashPct ?? base.cashPct)),
    krStockPct: Math.max(0, Math.round(input.krStockPct ?? base.krStockPct)),
    usStockPct: Math.max(0, Math.round(input.usStockPct ?? base.usStockPct)),
    highRiskPct: Math.max(0, Math.round(input.highRiskPct ?? base.highRiskPct)),
  };

  const sum = raw.cashPct + raw.krStockPct + raw.usStockPct + raw.highRiskPct;
  if (sum <= 0) {
    return { ...DEFAULT_ALLOCATION };
  }

  const keys: Array<keyof PortfolioAllocation> = [
    'cashPct',
    'krStockPct',
    'usStockPct',
    'highRiskPct',
  ];
  const scaled: PortfolioAllocation = {
    cashPct: Math.floor((raw.cashPct / sum) * 100),
    krStockPct: Math.floor((raw.krStockPct / sum) * 100),
    usStockPct: Math.floor((raw.usStockPct / sum) * 100),
    highRiskPct: Math.floor((raw.highRiskPct / sum) * 100),
  };

  let remainder =
    100 - (scaled.cashPct + scaled.krStockPct + scaled.usStockPct + scaled.highRiskPct);
  // Distribute remainder to the largest fractional parts deterministically
  const remainders = keys
    .map((k) => ({ key: k, frac: (raw[k] / sum) * 100 - scaled[k] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainders.length && remainder > 0; i += 1) {
    scaled[remainders[i]!.key] += 1;
    remainder -= 1;
  }

  return scaled;
}

export function computeNetWorthMan(state: Pick<
  LifeSimState,
  'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan' | 'homeValueMan' | 'mortgageDebtMan' | 'otherDebtMan'
>): number {
  return cleanMan(
    state.cashMan +
      state.krStockMan +
      state.usStockMan +
      state.highRiskMan +
      state.homeValueMan -
      state.mortgageDebtMan -
      state.otherDebtMan,
  );
}

export function computeSameTierBaselineMan(birthTier: BirthTierId, age: number): number {
  const tier = BIRTH_TIER_META[birthTier];
  if (age <= 19) {
    const t = Math.max(0, (age - 10) / 9);
    return cleanMan(tier.initialCashMan + tier.initialCashMan * 1.4 * t);
  }
  const progress = clamp((age - 20) / (RETIREMENT_AGE - 20), 0, 1);
  // Realistic compounding S-curve from age 20 start to age 60 tier baseline
  const start20 = tier.initialCashMan * 2.4 + tier.age20SupportMan * 0.45;
  const curved = Math.pow(progress, 1.75);
  return cleanMan(start20 + (tier.baselineNetWorth60Man - start20) * curved);
}

function hashChoiceShuffleSeed(seed: number, age: number, eventId: string): number {
  let h = ((seed >>> 0) ^ Math.imul(age + 31, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < eventId.length; i += 1) {
    h = Math.imul(h ^ eventId.charCodeAt(i), 0x85ebca6b) >>> 0;
    h = ((h << 13) | (h >>> 19)) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) || 0x9e3779b9;
}

function countVisibleChoices(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): number {
  let count = 0;
  for (const c of event.choices) {
    if (!c.condition || c.condition(state, market)) count += 1;
  }
  return count;
}

/**
 * Returns visible choices deterministically shuffled per (seed, age, event.id)
 * so unlocked conditional choices do not always sit at button #4/#5 while preserving
 * exact choice.id mapping and stable order across re-renders within the same turn.
 */
export function getVisibleChoices(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): LifeEventChoice[] {
  const filtered = event.choices.filter((c) => !c.condition || c.condition(state, market));
  if (filtered.length <= 1) return filtered;

  const shuffled = [...filtered];
  let rng = hashChoiceShuffleSeed(state.profile.seed, state.age, event.id);
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const step = nextRandom(rng);
    rng = step.nextState;
    const j = Math.floor(step.value * (i + 1));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }
  return shuffled;
}

export function resolveEventTitle(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): string {
  return typeof event.title === 'function' ? event.title(state, market) : event.title;
}

export function resolveEventDescription(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): string {
  return typeof event.description === 'function' ? event.description(state, market) : event.description;
}

export function resolveChoiceLabel(
  choice: LifeEventChoice,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): string {
  return typeof choice.label === 'function' ? choice.label(state, market) : choice.label;
}

function selectNextEvent(
  state: LifeSimState,
  market: YearlyMarketData,
  rngState: number,
): { event: LifeEventDefinition; nextRngState: number } {
  const seen = new Set(state.seenEventIds);
  const candidates = ALL_LIFE_EVENTS.filter((ev) => {
    if (seen.has(ev.id)) return false;
    if (state.age < ev.minAge || state.age > ev.maxAge) return false;
    if (ev.condition && !ev.condition(state, market)) return false;
    return countVisibleChoices(ev, state, market) >= 3;
  });

  if (candidates.length === 0) {
    // Extremely rare safety fallback if every single event in the pool was seen
    const fallback =
      ALL_LIFE_EVENTS.find(
        (ev) =>
          state.age >= ev.minAge &&
          state.age <= ev.maxAge &&
          (!ev.condition || ev.condition(state, market)) &&
          countVisibleChoices(ev, state, market) >= 3,
      ) ?? LIFE_EVENTS[LIFE_EVENTS.length - 1]!;
    return { event: fallback, nextRngState: rngState };
  }

  // Sort by priority descending, pick deterministically from top tier with category variety
  const sorted = [...candidates].sort((a, b) => (b.priority ?? 40) - (a.priority ?? 40));
  const topPriority = sorted[0]!.priority ?? 40;

  // Hard high-priority milestone/era events (priority >= 88) fire directly from the top band
  const bandMargin = topPriority >= 88 ? 4 : 16;
  const lastCategory = state.chronicle[0]?.eventId.split('_')[0] ?? '';

  const topBand = sorted.filter((ev) => (ev.priority ?? 40) >= topPriority - bandMargin);
  const variedBand = topBand.filter((ev) => ev.category !== lastCategory);
  const pool = variedBand.length > 0 && topPriority < 92 ? variedBand : topBand;

  const step = nextRandom(rngState);
  const idx = Math.min(pool.length - 1, Math.floor(step.value * pool.length));
  return { event: pool[idx]!, nextRngState: step.nextState };
}

export function createInitialLifeState(seed?: number): LifeSimState {
  const { profile, nextRngState } = generateBirthProfile(seed);
  return buildLifeStateFromProfile(profile, nextRngState, 'birth');
}

export function buildLifeStateFromProfile(
  profile: BirthProfile,
  rngInput: number,
  phase: 'birth' | 'playing' = 'playing',
): LifeSimState {
  const regionMeta = REGION_META[profile.birthRegion];
  const tierMeta = BIRTH_TIER_META[profile.birthTier];
  const traitMeta = TRAIT_LIST.find((t) => t.id === profile.trait)!;

  const stats: LifeStats = {
    career: clampStat(
      40 +
        regionMeta.careerStartBonus +
        (profile.birthTier === 'top5' ? 6 : profile.birthTier === 'upper' ? 3 : profile.birthTier === 'bottom10' ? -3 : 0) +
        (traitMeta.statBonus.career ?? 0),
    ),
    literacy: clampStat(
      38 +
        regionMeta.literacyStartBonus +
        (profile.birthTier === 'top5' ? 4 : profile.birthTier === 'upper' ? 2 : 0) +
        (traitMeta.statBonus.literacy ?? 0),
    ),
    happiness: clampStat(56 + (traitMeta.statBonus.happiness ?? 0)),
    health: clampStat(72 + (traitMeta.statBonus.health ?? 0)),
  };

  const startAge = 10;
  const startYear = profile.birthYear + startAge;
  const { market, nextRngState: rngAfterMarket } = resolveMarketYear(
    startYear,
    'sideways',
    rngInput,
  );

  const initialCash = cleanMan(tierMeta.initialCashMan);
  const baseLiving = cleanMan(2400 + tierMeta.baselineAnnualLivingDelta);

  const baseState: LifeSimState = {
    profile,
    rngState: rngAfterMarket,
    phase,
    age: startAge,
    year: startYear,
    currentRegion: profile.birthRegion,
    career: 'student',
    careerTitle: CAREER_LABELS.student,
    housing: 'parents',
    stats,
    lastStatDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
    cashMan: initialCash,
    krStockMan: 0,
    usStockMan: 0,
    highRiskMan: 0,
    homeValueMan: 0,
    mortgageDebtMan: 0,
    mortgageRatePct: market.loanRatePct,
    otherDebtMan: 0,
    annualIncomeMan: 0,
    annualLivingCostMan: baseLiving,
    allocation: { ...DEFAULT_ALLOCATION },
    flags: [],
    seenEventIds: [],
    crashesSurvived: 0,
    scamsDodged: 0,
    homeOwnedYears: 0,
    childhoodHabits: [],
    currentMarket: market,
    currentEvent: null,
    lastFeedback: null,
    chronicle: [],
    netWorthHistory: [
      {
        age: startAge,
        year: startYear,
        netWorthMan: initialCash,
        financialAssetsMan: initialCash,
        homeEquityMan: 0,
        baselineNetWorthMan: computeSameTierBaselineMan(profile.birthTier, startAge),
        regime: market.regime,
      },
    ],
    endReason: null,
    result: null,
  };

  const { event, nextRngState } = selectNextEvent(baseState, market, rngAfterMarket);
  return {
    ...baseState,
    rngState: nextRngState,
    currentEvent: event,
  };
}

export function startPlayingLife(state: LifeSimState): LifeSimState {
  if (state.phase === 'playing') return state;
  return {
    ...state,
    phase: 'playing',
  };
}

/**
 * Rebalances existing liquid financial assets into the requested 4-asset allocation
 * with zero loss and exact integer sum preservation.
 */
export function updatePortfolioAllocation(
  state: LifeSimState,
  nextInput: Partial<PortfolioAllocation>,
): LifeSimState {
  const allocation = normalizeAllocation(nextInput, state.allocation);
  const totalLiquid = cleanMan(
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan,
  );

  if (totalLiquid <= 0) {
    return { ...state, allocation };
  }

  const krStockMan = cleanMan((totalLiquid * allocation.krStockPct) / 100);
  const usStockMan = cleanMan((totalLiquid * allocation.usStockPct) / 100);
  const highRiskMan = cleanMan((totalLiquid * allocation.highRiskPct) / 100);
  const cashMan = Math.max(0, totalLiquid - krStockMan - usStockMan - highRiskMan);

  return {
    ...state,
    allocation,
    cashMan,
    krStockMan,
    usStockMan,
    highRiskMan,
  };
}

function withdrawFromFinancialAssets(
  buckets: { cashMan: number; krStockMan: number; usStockMan: number; highRiskMan: number },
  amountNeeded: number,
): { remainingShortfall: number } {
  let rem = Math.max(0, cleanMan(amountNeeded));
  const order: Array<keyof typeof buckets> = ['cashMan', 'krStockMan', 'usStockMan', 'highRiskMan'];
  for (const key of order) {
    if (rem <= 0) break;
    const take = Math.min(buckets[key], rem);
    buckets[key] = cleanMan(buckets[key] - take);
    rem = cleanMan(rem - take);
  }
  return { remainingShortfall: rem };
}

export function canQuickBuyHome(state: LifeSimState): {
  canBuy: boolean;
  priceMan: number;
  requiredDownMan: number;
  liquidAssetsMan: number;
} {
  const priceMan = getRegionalHomePriceMan(state.currentRegion, state.year);
  const requiredDownMan = cleanMan(priceMan * 0.35);
  const liquidAssetsMan = cleanMan(
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan,
  );
  const canBuy =
    state.phase === 'playing' &&
    state.age >= 20 &&
    state.housing !== 'owner' &&
    liquidAssetsMan >= requiredDownMan;

  return { canBuy, priceMan, requiredDownMan, liquidAssetsMan };
}

export function quickBuyHome(state: LifeSimState): LifeSimState {
  const check = canQuickBuyHome(state);
  if (!check.canBuy) return state;

  const buckets = {
    cashMan: state.cashMan,
    krStockMan: state.krStockMan,
    usStockMan: state.usStockMan,
    highRiskMan: state.highRiskMan,
  };
  withdrawFromFinancialAssets(buckets, check.requiredDownMan);
  const mortgageDebtMan = cleanMan(check.priceMan - check.requiredDownMan);
  const flags = state.flags.includes('bought_home')
    ? state.flags
    : [...state.flags, 'bought_home'];

  return {
    ...state,
    ...buckets,
    housing: 'owner',
    homeValueMan: check.priceMan,
    mortgageDebtMan,
    mortgageRatePct: state.currentMarket.loanRatePct,
    flags,
    lastFeedback: `${REGION_META[state.currentRegion].shortLabel} 자가를 ${formatKrwMan(check.priceMan, { compact: true })}대에 매수했습니다.`,
  };
}

export function quickSellHome(state: LifeSimState): LifeSimState {
  if (state.phase !== 'playing' || state.housing !== 'owner' || state.homeValueMan <= 0) {
    return state;
  }
  const saleProceeds = cleanMan(state.homeValueMan * 0.97); // ~3% brokerage/tax friction
  const netEquity = saleProceeds - state.mortgageDebtMan;
  const cashMan = netEquity >= 0 ? cleanMan(state.cashMan + netEquity) : state.cashMan;
  const otherDebtMan =
    netEquity < 0 ? cleanMan(state.otherDebtMan + Math.abs(netEquity)) : state.otherDebtMan;

  const flags = state.flags.includes('home_sold_once')
    ? state.flags
    : [...state.flags, 'home_sold_once'];

  return {
    ...state,
    housing: 'jeonse',
    homeValueMan: 0,
    mortgageDebtMan: 0,
    cashMan,
    otherDebtMan,
    flags,
    lastFeedback: '보유 주택을 매도해 대출을 정리하고 현금으로 전환했습니다.',
  };
}

function applyChoiceEffect(
  state: LifeSimState,
  effect: EventChoiceEffect,
): {
  nextState: LifeSimState;
  statDeltas: LifeStats;
} {
  const buckets = {
    cashMan: state.cashMan,
    krStockMan: state.krStockMan,
    usStockMan: state.usStockMan,
    highRiskMan: state.highRiskMan,
  };
  let homeValueMan = state.homeValueMan;
  let mortgageDebtMan = state.mortgageDebtMan;
  let mortgageRatePct = state.mortgageRatePct;
  let otherDebtMan = state.otherDebtMan;
  let housing = effect.setHousing ?? state.housing;
  const currentRegion = effect.setRegion ?? state.currentRegion;
  let career = effect.setCareer ?? state.career;
  let careerTitle =
    effect.setCareerTitle ?? (effect.setCareer ? CAREER_LABELS[effect.setCareer] : state.careerTitle);
  let annualIncomeMan = state.annualIncomeMan;
  let annualLivingCostMan = state.annualLivingCostMan;
  let allocation = state.allocation;

  // Handle home sale first if upgrade event does sellHome + buyHome
  if (effect.sellHome && homeValueMan > 0) {
    const netSale = cleanMan(homeValueMan * 0.97) - mortgageDebtMan;
    if (netSale >= 0) {
      buckets.cashMan = cleanMan(buckets.cashMan + netSale);
    } else {
      otherDebtMan = cleanMan(otherDebtMan + Math.abs(netSale));
    }
    homeValueMan = 0;
    mortgageDebtMan = 0;
    if (!effect.buyHome) {
      housing = effect.setHousing ?? 'jeonse';
    }
  }

  // Handle home purchase
  if (effect.buyHome) {
    const priceMan = cleanMan(
      getRegionalHomePriceMan(currentRegion, state.year) * (effect.buyHome.priceMultiplier ?? 1),
    );
    const targetLtv = clamp(effect.buyHome.ltvRatio ?? 0.55, 0.1, 0.8);
    const downPayment = cleanMan(priceMan * (1 - targetLtv));
    const { remainingShortfall } = withdrawFromFinancialAssets(buckets, downPayment);
    const actualMortgage = cleanMan(priceMan - downPayment + remainingShortfall);
    homeValueMan = priceMan;
    mortgageDebtMan = actualMortgage;
    mortgageRatePct = state.currentMarket.loanRatePct;
    housing = 'owner';
  }

  // Cash & Asset deltas (if an adult event adds stock without explicit cash deduction, fund up to 65% from cash so events represent allocation shifts rather than infinite windfalls)
  if (effect.cashDeltaMan) {
    if (effect.cashDeltaMan >= 0) {
      buckets.cashMan = cleanMan(buckets.cashMan + effect.cashDeltaMan);
    } else {
      const { remainingShortfall } = withdrawFromFinancialAssets(buckets, -effect.cashDeltaMan);
      if (remainingShortfall > 0) {
        otherDebtMan = cleanMan(otherDebtMan + remainingShortfall);
      }
    }
  }
  const hasExplicitCashOutflow = typeof effect.cashDeltaMan === 'number' && effect.cashDeltaMan < 0;
  const applyEquityAddition = (
    bucketKey: 'krStockMan' | 'usStockMan' | 'highRiskMan',
    rawDelta: number | undefined,
  ) => {
    if (!rawDelta) return;
    if (rawDelta < 0) {
      buckets[bucketKey] = Math.max(0, cleanMan(buckets[bucketKey] + rawDelta));
      return;
    }
    if (state.age >= 20 && !hasExplicitCashOutflow && rawDelta <= 2500) {
      // Shift from existing cash where available + modest net contribution bonus (35%)
      const fromCash = Math.min(buckets.cashMan, cleanMan(rawDelta * 0.65));
      buckets.cashMan = cleanMan(buckets.cashMan - fromCash);
      buckets[bucketKey] = cleanMan(buckets[bucketKey] + fromCash + cleanMan(rawDelta * 0.35));
    } else {
      buckets[bucketKey] = cleanMan(buckets[bucketKey] + rawDelta);
    }
  };
  applyEquityAddition('krStockMan', effect.krStockDeltaMan);
  applyEquityAddition('usStockMan', effect.usStockDeltaMan);
  applyEquityAddition('highRiskMan', effect.highRiskDeltaMan);

  // Debt delta (negative repays mortgage/other debt cleanly)
  if (effect.debtDeltaMan) {
    if (effect.debtDeltaMan > 0) {
      otherDebtMan = cleanMan(otherDebtMan + effect.debtDeltaMan);
    } else {
      let repay = cleanMan(-effect.debtDeltaMan);
      const repayOther = Math.min(otherDebtMan, repay);
      otherDebtMan = cleanMan(otherDebtMan - repayOther);
      repay -= repayOther;
      if (repay > 0 && mortgageDebtMan > 0) {
        const repayMortgage = Math.min(mortgageDebtMan, repay);
        mortgageDebtMan = cleanMan(mortgageDebtMan - repayMortgage);
      }
    }
  }

  // Income & Living cost adjustments (cap realistic after-tax income growth so multipliers don't compound unboundedly)
  if (effect.incomeDeltaMan) {
    annualIncomeMan = clamp(cleanMan(annualIncomeMan + effect.incomeDeltaMan), 0, 26000);
  }
  if (effect.incomeMultiplier) {
    const dampedMult =
      effect.incomeMultiplier > 1 && annualIncomeMan >= 9000
        ? 1 + (effect.incomeMultiplier - 1) * 0.55
        : effect.incomeMultiplier;
    annualIncomeMan = clamp(cleanMan(annualIncomeMan * dampedMult), 0, 26000);
  }
  if (effect.livingCostDeltaMan) {
    annualLivingCostMan = clamp(cleanMan(annualLivingCostMan + effect.livingCostDeltaMan), 1600, 12000);
  }

  // Allocation update
  if (effect.setAllocation) {
    allocation = normalizeAllocation(effect.setAllocation, allocation);
  }

  // Stats deltas (with diminishing returns above 60)
  const prevStats = state.stats;
  const nextStats: LifeStats = {
    career: applyScaledStatDelta(prevStats.career, effect.statsDelta?.career),
    literacy: applyScaledStatDelta(prevStats.literacy, effect.statsDelta?.literacy),
    happiness: applyScaledStatDelta(prevStats.happiness, effect.statsDelta?.happiness),
    health: applyScaledStatDelta(prevStats.health, effect.statsDelta?.health),
  };
  const statDeltas: LifeStats = {
    career: nextStats.career - prevStats.career,
    literacy: nextStats.literacy - prevStats.literacy,
    happiness: nextStats.happiness - prevStats.happiness,
    health: nextStats.health - prevStats.health,
  };

  // Flags & Habits
  const flagSet = new Set(state.flags);
  if (effect.addFlags) {
    for (const f of effect.addFlags) flagSet.add(f);
  }
  if (effect.removeFlags) {
    for (const f of effect.removeFlags) flagSet.delete(f);
  }

  const childhoodHabits = effect.addChildhoodHabit
    ? [...state.childhoodHabits, effect.addChildhoodHabit]
    : state.childhoodHabits;

  // Age 20 automatic first-job safety fallback if still student by 25
  if (state.age >= 25 && career === 'student') {
    career = 'sme_office';
    careerTitle = CAREER_LABELS.sme_office;
    annualIncomeMan = Math.max(annualIncomeMan, cleanMan(3300 + nextStats.career * 14));
  }

  return {
    nextState: {
      ...state,
      ...buckets,
      homeValueMan,
      mortgageDebtMan,
      mortgageRatePct,
      otherDebtMan,
      housing,
      currentRegion,
      career,
      careerTitle,
      annualIncomeMan,
      annualLivingCostMan,
      allocation,
      stats: nextStats,
      lastStatDeltas: statDeltas,
      flags: [...flagSet],
      scamsDodged: state.scamsDodged + (effect.incrementScamsDodged ?? 0),
      childhoodHabits,
    },
    statDeltas,
  };
}

/**
 * Resolves the current year's choice in 1 click:
 * 1. Applies choice effect
 * 2. Settles that year's income, living cost, housing, debt interest, and market returns
 * 3. Appends chronicle log & net-worth snapshot
 * 4. Checks early termination or 60-year retirement, else advances +1 year and selects next event
 */
export function resolveYearlyChoice(state: LifeSimState, choiceId: string): LifeSimState {
  if (state.phase !== 'playing' || !state.currentEvent) return state;

  const event = state.currentEvent;
  const visibleChoices = getVisibleChoices(event, state, state.currentMarket);
  const choice = visibleChoices.find((c) => c.id === choiceId);
  if (!choice) return state;

  const market = state.currentMarket;
  const resolvedEffect =
    typeof choice.effect === 'function' ? choice.effect(state, market) : choice.effect;

  const { nextState: afterChoice, statDeltas } = applyChoiceEffect(state, resolvedEffect);

  // Settle yearly income, living costs, interest, and market returns
  const buckets = {
    cashMan: afterChoice.cashMan,
    krStockMan: afterChoice.krStockMan,
    usStockMan: afterChoice.usStockMan,
    highRiskMan: afterChoice.highRiskMan,
  };
  let homeValueMan = afterChoice.homeValueMan;
  let mortgageDebtMan = afterChoice.mortgageDebtMan;
  let otherDebtMan = afterChoice.otherDebtMan;
  let annualIncomeMan = afterChoice.annualIncomeMan;
  let mortgageRatePct = afterChoice.mortgageRatePct;
  const nextStats = { ...afterChoice.stats };
  let homeOwnedYears = afterChoice.homeOwnedYears;

  // Age 20 adult transition: small parental support if applicable
  if (afterChoice.age === 19) {
    const support = BIRTH_TIER_META[afterChoice.profile.birthTier].age20SupportMan;
    if (support > 0) {
      buckets.cashMan = cleanMan(buckets.cashMan + Math.round(support * 0.35));
    }
  }

  // True real purchasing-power market return rates (subtracting inflation & realistic retail tax/fee drag)
  const effectiveInflation = clamp(market.inflationPct, 0.5, 9.0);
  const cashRealPct = clamp(market.depositRatePct * 0.846 - effectiveInflation, -3.5, 3.8);
  const krRealPct = clamp(market.kospiPct - effectiveInflation - 1.2, -55, 65);
  const usRealPct = clamp(market.usStockKrwPct - effectiveInflation - 1.5, -45, 55);
  const highRiskRealPct = clamp(market.highRiskPct - effectiveInflation - 2.2, -75, 95);
  const regionHousingTilt =
    afterChoice.currentRegion === 'seoul_gangnam'
      ? 0.7
      : afterChoice.currentRegion === 'seoul_other'
        ? 0.4
        : afterChoice.currentRegion === 'rural_town'
          ? -0.5
          : 0;
  const housingRealPct = clamp(
    market.housingPct - effectiveInflation * 0.75 + regionHousingTilt,
    -15,
    16,
  );

  // Apply market returns to existing holdings
  buckets.cashMan = Math.max(0, cleanMan(buckets.cashMan * (1 + cashRealPct / 100)));
  buckets.krStockMan = Math.max(0, cleanMan(buckets.krStockMan * (1 + krRealPct / 100)));
  buckets.usStockMan = Math.max(0, cleanMan(buckets.usStockMan * (1 + usRealPct / 100)));
  buckets.highRiskMan = Math.max(0, cleanMan(buckets.highRiskMan * (1 + highRiskRealPct / 100)));

  if (afterChoice.housing === 'owner' && homeValueMan > 0) {
    homeValueMan = Math.max(5000, cleanMan(homeValueMan * (1 + housingRealPct / 100)));
    homeOwnedYears += 1;
    // Variable rate blends gently toward current market loan rate
    mortgageRatePct = Number((mortgageRatePct * 0.55 + market.loanRatePct * 0.45).toFixed(2));
  }

  // Adult cashflow settlement (age 20+)
  if (afterChoice.age >= 20) {
    const regionMeta = REGION_META[afterChoice.currentRegion];

    // Organic career wage drift (realistic real wage curve)
    if (
      annualIncomeMan > 0 &&
      afterChoice.career !== 'student' &&
      afterChoice.career !== 'fulltime_trader'
    ) {
      const careerBoost = (nextStats.career - 50) * 0.00035;
      const ageGrowth =
        afterChoice.age < 45 ? 0.018 + careerBoost : afterChoice.age < 54 ? 0.004 : -0.018;
      annualIncomeMan = clamp(cleanMan(annualIncomeMan * (1 + ageGrowth)), 1800, 26000);
    }

    // Lifestyle inflation modestly tracks higher income (12% of income above 5,000만 원)
    const incomeLifestyleAdd = Math.max(0, cleanMan((annualIncomeMan - 5000) * 0.14));
    const livingBase = cleanMan(
      (afterChoice.annualLivingCostMan + incomeLifestyleAdd) * regionMeta.livingCostMultiplier,
    );
    let housingCost = 0;
    let mortgagePrincipalPay = 0;

    if (afterChoice.housing === 'monthly_rent') {
      housingCost = regionMeta.rentAnnualMan;
    } else if (afterChoice.housing === 'jeonse') {
      housingCost = cleanMan(
        regionMeta.jeonseDepositMan * (Math.max(2.0, market.loanRatePct) / 100) * 0.45,
      );
    } else if (afterChoice.housing === 'owner') {
      const interest = cleanMan(mortgageDebtMan * (mortgageRatePct / 100));
      mortgagePrincipalPay = Math.min(mortgageDebtMan, cleanMan(mortgageDebtMan * 0.055));
      const upkeepTax = cleanMan(homeValueMan * 0.0045);
      housingCost = interest + mortgagePrincipalPay + upkeepTax;
    }

    const otherInterest = cleanMan(otherDebtMan * ((market.loanRatePct + 1.5) / 100));
    const totalOutflow = livingBase + housingCost + otherInterest;
    const annualSurplus = annualIncomeMan - totalOutflow;

    if (mortgagePrincipalPay > 0) {
      mortgageDebtMan = Math.max(0, cleanMan(mortgageDebtMan - mortgagePrincipalPay));
    }

    if (annualSurplus >= 0) {
      let investable = annualSurplus;
      // Automatically pay down high-interest non-mortgage debt first
      if (otherDebtMan > 0 && investable > 0) {
        const payOther = Math.min(otherDebtMan, cleanMan(investable * 0.5));
        otherDebtMan = cleanMan(otherDebtMan - payOther);
        investable = cleanMan(investable - payOther);
      }

      if (investable > 0) {
        const addKr = cleanMan((investable * afterChoice.allocation.krStockPct) / 100);
        const addUs = cleanMan((investable * afterChoice.allocation.usStockPct) / 100);
        const addHr = cleanMan((investable * afterChoice.allocation.highRiskPct) / 100);
        const addCash = Math.max(0, investable - addKr - addUs - addHr);
        buckets.cashMan = cleanMan(buckets.cashMan + addCash);
        buckets.krStockMan = cleanMan(buckets.krStockMan + addKr);
        buckets.usStockMan = cleanMan(buckets.usStockMan + addUs);
        buckets.highRiskMan = cleanMan(buckets.highRiskMan + addHr);
      }
    } else {
      // Deficit: withdraw from financial buckets, then accumulate other debt
      const { remainingShortfall } = withdrawFromFinancialAssets(buckets, -annualSurplus);
      if (remainingShortfall > 0) {
        otherDebtMan = cleanMan(otherDebtMan + remainingShortfall);
      }
    }

    // Gentle aging & suburban commute health drift so exercise/rest choices stay meaningful
    if (afterChoice.age >= 36 && afterChoice.age % 3 === 0 && nextStats.health > 45) {
      nextStats.health = clampStat(nextStats.health - 1);
    }
    if (
      afterChoice.currentRegion === 'metro_suburb' &&
      afterChoice.age % 2 === 0 &&
      afterChoice.career !== 'student' &&
      afterChoice.career !== 'fulltime_trader'
    ) {
      nextStats.health = clampStat(nextStats.health - 1);
    }
  } else {
    // Ages 10-19 small yearly pocket money accumulation
    const pocketSave =
      afterChoice.profile.birthTier === 'top5'
        ? 45
        : afterChoice.profile.birthTier === 'upper'
          ? 28
          : afterChoice.profile.birthTier === 'middle'
            ? 15
            : 8;
    buckets.cashMan = cleanMan(buckets.cashMan + pocketSave);
  }

  const netWorthMan = computeNetWorthMan({
    ...buckets,
    homeValueMan,
    mortgageDebtMan,
    otherDebtMan,
  });
  const financialAssetsMan = cleanMan(
    buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
  );
  const homeEquityMan = cleanMan(homeValueMan - mortgageDebtMan);

  const isCrashYear =
    market.regime === 'crash' ||
    market.year === 1997 ||
    market.year === 2000 ||
    market.year === 2008 ||
    market.year === 2022;
  const crashesSurvived =
    afterChoice.age >= 20 && isCrashYear
      ? afterChoice.crashesSurvived + 1
      : afterChoice.crashesSurvived;

  const resolvedEventTitle = resolveEventTitle(event, state, market);
  const resolvedChoiceLabel = resolveChoiceLabel(choice, state, market);
  const outcomeText =
    resolvedEffect.outcomeText ?? `${resolvedChoiceLabel} 선택을 마치고 한 해를 정산했습니다.`;

  const entry: ChronicleEntry = {
    age: afterChoice.age,
    year: afterChoice.year,
    eventId: event.id,
    eventTitle: resolvedEventTitle,
    choiceLabel: resolvedChoiceLabel,
    outcomeText,
    netWorthMan,
    isMilestone: Boolean(resolvedEffect.milestoneTag),
    milestoneTag: resolvedEffect.milestoneTag,
    statDeltas,
  };

  const nextAge = afterChoice.age + 1;
  const nextYear = afterChoice.profile.birthYear + nextAge;
  const seenEventIds = [...afterChoice.seenEventIds, event.id];

  const historyPoint = {
    age: nextAge,
    year: nextYear,
    netWorthMan,
    financialAssetsMan,
    homeEquityMan,
    baselineNetWorthMan: computeSameTierBaselineMan(afterChoice.profile.birthTier, nextAge),
    regime: market.regime,
    milestoneLabel: resolvedEffect.milestoneTag,
  };
  const netWorthHistory = [...afterChoice.netWorthHistory, historyPoint];

  // Determine end conditions
  let endReason: LifeEndReason | null = null;
  if (resolvedEffect.triggerEarlyFire) {
    endReason = 'early_fire';
  } else if (nextStats.health <= 0 || afterChoice.flags.includes('health_collapsed')) {
    endReason = 'health_crisis';
  } else if (
    netWorthMan <= BANKRUPTCY_NET_WORTH_MAN ||
    afterChoice.flags.includes('bankrupted')
  ) {
    endReason = 'bankruptcy';
  } else if (nextAge >= RETIREMENT_AGE) {
    endReason = 'retirement_60';
  }

  const settledState: LifeSimState = {
    ...afterChoice,
    ...buckets,
    homeValueMan,
    mortgageDebtMan,
    mortgageRatePct,
    otherDebtMan,
    annualIncomeMan,
    stats: nextStats,
    age: nextAge,
    year: nextYear,
    seenEventIds,
    crashesSurvived,
    homeOwnedYears,
    lastFeedback: outcomeText,
    chronicle: [entry, ...afterChoice.chronicle],
    netWorthHistory,
  };

  if (endReason) {
    const finalState: LifeSimState = {
      ...settledState,
      phase: 'ended',
      currentEvent: null,
      endReason,
    };
    return {
      ...finalState,
      result: buildLifeSimResult(finalState, endReason),
    };
  }

  // Advance to next calendar year market & pick next conditional event
  const { market: nextMarket, nextRngState: rngAfterMarket } = resolveMarketYear(
    nextYear,
    market.regime,
    settledState.rngState,
  );
  const stateForPick: LifeSimState = {
    ...settledState,
    currentMarket: nextMarket,
    rngState: rngAfterMarket,
  };
  const { event: nextEvent, nextRngState } = selectNextEvent(
    stateForPick,
    nextMarket,
    rngAfterMarket,
  );

  return {
    ...stateForPick,
    rngState: nextRngState,
    currentEvent: nextEvent,
  };
}
