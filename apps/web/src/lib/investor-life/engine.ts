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
import { ARC_EVENTS } from './events-arcs.js';
import { CAREER_EVENTS } from './events-career.js';
import { LIFE_EVENTS } from './events-life.js';
import { MARKET_EVENTS } from './events-market.js';
import { YOUTH_EVENTS } from './events-youth.js';
import { GENERATED_LIFE_EVENTS } from './generated-events.js';
import { getRegionalHomePriceMan, resolveMarketYear } from './market-timeline.js';
import { INVESTOR_LIFE_TUNING, type InvestorLifeTuningConfig } from './tuning.js';
import type {
  BirthProfile,
  BirthTierId,
  ChoiceResolveContext,
  ChronicleEntry,
  EventChoiceEffect,
  LifeEndReason,
  LifeEventChoice,
  LifeEventDefinition,
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
  ScheduledArcEvent,
  YearlyMarketData,
} from './types.js';

export const BASE_LIFE_EVENTS: readonly LifeEventDefinition[] = [
  ...YOUTH_EVENTS,
  ...CAREER_EVENTS,
  ...MARKET_EVENTS,
  ...LIFE_EVENTS,
  ...ARC_EVENTS,
];

export const ALL_LIFE_EVENTS: readonly LifeEventDefinition[] = [
  ...BASE_LIFE_EVENTS,
  ...GENERATED_LIFE_EVENTS,
];

let runtimeTuningOverride: InvestorLifeTuningConfig | null = null;
let runtimeGeneratedEventsOverride: readonly LifeEventDefinition[] | null = null;

export function getActiveTuningConfig(): InvestorLifeTuningConfig {
  return runtimeTuningOverride ?? INVESTOR_LIFE_TUNING;
}

export function getActiveLifeEvents(): readonly LifeEventDefinition[] {
  if (runtimeGeneratedEventsOverride) {
    return [...BASE_LIFE_EVENTS, ...runtimeGeneratedEventsOverride];
  }
  return ALL_LIFE_EVENTS;
}

export function withInvestorLifeRuntimeConfig<T>(
  overrides: {
    tuning?: InvestorLifeTuningConfig | null;
    generatedEvents?: readonly LifeEventDefinition[] | null;
  },
  fn: () => T,
): T {
  const prevTuning = runtimeTuningOverride;
  const prevEvents = runtimeGeneratedEventsOverride;
  if (overrides.tuning !== undefined) {
    runtimeTuningOverride = overrides.tuning;
  }
  if (overrides.generatedEvents !== undefined) {
    runtimeGeneratedEventsOverride = overrides.generatedEvents;
  }
  try {
    return fn();
  } finally {
    runtimeTuningOverride = prevTuning;
    runtimeGeneratedEventsOverride = prevEvents;
  }
}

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
 * near 97~100 by age 38, while keeping early/mid growth crisp and all 46 endings reachable.
 */
export function applyScaledStatDelta(current: number, rawDelta: number | undefined): number {
  if (!rawDelta) return current;
  if (rawDelta < 0) return clampStat(current + rawDelta);

  const scaling = getActiveTuningConfig().statScaling;
  let gain: number;
  if (current >= 92) {
    gain = rawDelta >= scaling.band92PlusMinRawDelta ? 1 : 0;
  } else if (current >= 85) {
    gain = rawDelta >= scaling.band85_91MinRawDelta ? 1 : 0;
  } else if (current >= 78) {
    gain = Math.round(rawDelta * scaling.band78_84Factor);
  } else if (current >= 70) {
    gain = Math.round(rawDelta * scaling.band70_77Factor);
  } else if (current >= 60) {
    gain = Math.max(1, Math.round(rawDelta * scaling.band60_69Factor));
  } else {
    gain = Math.max(1, Math.round(rawDelta * scaling.under60Factor));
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
  const start20 = tier.initialCashMan * 2.4 + tier.age20SupportMan * 0.9;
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

function hasAtLeastThreeVisibleChoices(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): boolean {
  let count = 0;
  for (let i = 0; i < event.choices.length; i += 1) {
    const c = event.choices[i]!;
    if (!c.condition || c.condition(state, market)) {
      count += 1;
      if (count >= 3) return true;
    }
  }
  return false;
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

export function resolveChoiceEffect(
  eventId: string,
  choice: LifeEventChoice,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
  ctx?: ChoiceResolveContext,
): EventChoiceEffect {
  const baseEffect =
    typeof choice.effect === 'function' ? choice.effect(state, market, ctx) : choice.effect;
  const statOverride = getActiveTuningConfig().choiceStatOverrides[`${eventId}:${choice.id}`];
  if (!statOverride) return baseEffect;
  return {
    ...baseEffect,
    statsDelta: {
      career: (baseEffect.statsDelta?.career ?? 0) + (statOverride.career ?? 0),
      literacy: (baseEffect.statsDelta?.literacy ?? 0) + (statOverride.literacy ?? 0),
      happiness: (baseEffect.statsDelta?.happiness ?? 0) + (statOverride.happiness ?? 0),
      health: (baseEffect.statsDelta?.health ?? 0) + (statOverride.health ?? 0),
    },
  };
}

function getEffectiveEventPriority(
  ev: LifeEventDefinition,
  weightOverrides: Record<string, number>,
): number {
  const basePriority = ev.priority ?? 40;
  // Never shift priority of critical historical era or milestone events (>= 88)
  if (basePriority >= 88) return basePriority;
  const override = weightOverrides[ev.id];
  if (override === undefined || override === 1) return basePriority;
  // Scale priority nudge strongly enough for low-priority blind-spot events (6~40) to enter
  // adult topBand (~65~80) while never overriding critical historical era events (>= 88)
  const delta =
    override > 1
      ? Math.round(Math.log2(override) * 32)
      : Math.round(Math.log2(override) * 20);
  return clamp(basePriority + delta, 10, 87);
}

function selectNextEvent(
  state: LifeSimState,
  market: YearlyMarketData,
  rngState: number,
): { event: LifeEventDefinition; nextRngState: number } {
  const activeEvents = getActiveLifeEvents();
  const tuning = getActiveTuningConfig();
  const weightOverrides = tuning.eventWeightOverrides;
  const seen = new Set(state.seenEventIds);
  const scored: Array<{ ev: LifeEventDefinition; prio: number }> = [];
  let hasCriticalMilestone = false;

  for (let i = 0; i < activeEvents.length; i += 1) {
    const ev = activeEvents[i]!;
    if (ev.isScheduledOnly) continue;
    if (state.age < ev.minAge || state.age > ev.maxAge) continue;
    if (seen.has(ev.id)) continue;
    if (ev.condition && !ev.condition(state, market)) continue;
    if (!hasAtLeastThreeVisibleChoices(ev, state, market)) continue;
    const prio = getEffectiveEventPriority(ev, weightOverrides);
    if (prio >= 95) hasCriticalMilestone = true;
    scored.push({ ev, prio });
  }

  // Due scheduled multi-chapter arc follow-up events take priority unless a critical milestone (>= 95) fires
  if (!hasCriticalMilestone && state.scheduledEvents.length > 0) {
    const dueEntries = state.scheduledEvents
      .filter((entry) => !seen.has(entry.eventId) && state.age >= entry.targetAge && state.age <= entry.maxAge)
      .sort((a, b) => a.targetAge - b.targetAge);
    for (let i = 0; i < dueEntries.length; i += 1) {
      const entry = dueEntries[i]!;
      const scheduledEv = activeEvents.find((ev) => ev.id === entry.eventId);
      if (
        scheduledEv &&
        (!scheduledEv.condition || scheduledEv.condition(state, market)) &&
        hasAtLeastThreeVisibleChoices(scheduledEv, state, market)
      ) {
        return { event: scheduledEv, nextRngState: rngState };
      }
    }
  }

  if (scored.length === 0) {
    // Extremely rare safety fallback if every single event in the pool was seen
    let fallback: LifeEventDefinition | undefined;
    for (let i = 0; i < activeEvents.length; i += 1) {
      const ev = activeEvents[i]!;
      if (ev.isScheduledOnly) continue;
      if (
        state.age >= ev.minAge &&
        state.age <= ev.maxAge &&
        (!ev.condition || ev.condition(state, market)) &&
        hasAtLeastThreeVisibleChoices(ev, state, market)
      ) {
        fallback = ev;
        break;
      }
    }
    return { event: fallback ?? LIFE_EVENTS[LIFE_EVENTS.length - 1]!, nextRngState: rngState };
  }

  // Sort by effective priority descending, pick deterministically from top tier with category variety
  scored.sort((a, b) => b.prio - a.prio);
  const topPriority = scored[0]!.prio;

  // Hard high-priority milestone/era events (priority >= 88) fire directly from the top band
  const bandMargin = topPriority >= 88 ? 4 : 22;
  const minBandPriority = topPriority - bandMargin;
  const lastCategory = state.chronicle[0]?.eventId.split('_')[0] ?? '';

  const topBand: LifeEventDefinition[] = [];
  const variedBand: LifeEventDefinition[] = [];
  for (let i = 0; i < scored.length; i += 1) {
    const item = scored[i]!;
    if (item.prio < minBandPriority) break;
    topBand.push(item.ev);
    if (item.ev.category !== lastCategory) {
      variedBand.push(item.ev);
    }
  }
  const pool = variedBand.length > 0 && topPriority < 92 ? variedBand : topBand;

  const step = nextRandom(rngState);
  let totalWeight = 0;
  let allUniform = true;
  const weights: number[] = new Array(pool.length);
  for (let i = 0; i < pool.length; i += 1) {
    const ev = pool[i]!;
    const w = Math.max(0.05, (ev.selectionWeight ?? 1) * (weightOverrides[ev.id] ?? 1));
    weights[i] = w;
    totalWeight += w;
    if (w !== 1) allUniform = false;
  }
  if (allUniform) {
    const idx = Math.min(pool.length - 1, Math.floor(step.value * pool.length));
    return { event: pool[idx]!, nextRngState: step.nextState };
  }

  const target = step.value * totalWeight;
  let cumulative = 0;
  for (let i = 0; i < pool.length; i += 1) {
    cumulative += weights[i]!;
    if (target < cumulative) {
      return { event: pool[i]!, nextRngState: step.nextState };
    }
  }
  return { event: pool[pool.length - 1]!, nextRngState: step.nextState };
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
        (profile.birthTier === 'top5'
          ? 12
          : profile.birthTier === 'upper'
            ? 6
            : profile.birthTier === 'middle'
              ? 0
              : profile.birthTier === 'lower'
                ? -8
                : -14) +
        (traitMeta.statBonus.career ?? 0),
    ),
    literacy: clampStat(
      38 +
        regionMeta.literacyStartBonus +
        (profile.birthTier === 'top5'
          ? 10
          : profile.birthTier === 'upper'
            ? 5
            : profile.birthTier === 'middle'
              ? 0
              : profile.birthTier === 'lower'
                ? -6
                : -10) +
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
  const baseLiving = cleanMan(2560 + tierMeta.baselineAnnualLivingDelta);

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
    scheduledEvents: [],
    activeArcIds: [],
    lowestNetWorthMan: initialCash,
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
  const dsrAffordable =
    state.annualIncomeMan > 0
      ? state.otherDebtMan < 5000 && estAnnualDebtService <= affordableMortgageAnnual
      : liquidAssetsMan >= cleanMan(priceMan * 0.55);
  const canBuy =
    state.phase === 'playing' &&
    state.age >= 20 &&
    state.housing !== 'owner' &&
    liquidAssetsMan >= requiredDownMan &&
    dsrAffordable;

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
    const rawPriceMan = cleanMan(
      getRegionalHomePriceMan(currentRegion, state.year) * (effect.buyHome.priceMultiplier ?? 1),
    );
    const targetLtv = clamp(effect.buyHome.ltvRatio ?? 0.55, 0.1, 0.8);
    const liquidBefore =
      buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan;
    // Non-yeonkkeul home purchases respect realistic Korean DSR (living essentials + existing debt)
    // instead of issuing unaffordable mortgages that trap conservative households in chronic deficits
    let priceMan = rawPriceMan;
    if (!effect.buyHome.isYeonkkeul) {
      const regionalBaseLiving = cleanMan(
        annualLivingCostMan * REGION_META[currentRegion].livingCostMultiplier,
      );
      const affordableMortgageAnnual = Math.max(
        450,
        Math.min(
          annualIncomeMan * 0.42,
          (annualIncomeMan - regionalBaseLiving * 0.88) * 0.72,
        ) - cleanMan(otherDebtMan * 0.08),
      );
      const maxByDown = Math.max(12000, cleanMan(liquidBefore / 0.28));
      const maxByIncome =
        annualIncomeMan > 0
          ? Math.max(12000, cleanMan(liquidBefore + affordableMortgageAnnual / 0.068))
          : rawPriceMan;
      priceMan = Math.min(rawPriceMan, Math.max(12000, Math.min(maxByDown, maxByIncome)));
    }
    const reserveCash = !effect.buyHome.isYeonkkeul && liquidBefore >= 1800 ? 350 : 0;
    const downPayment = Math.min(
      cleanMan(priceMan * (1 - targetLtv)),
      Math.max(0, liquidBefore - reserveCash),
    );
    const { remainingShortfall } = withdrawFromFinancialAssets(buckets, downPayment);
    const maxMortgageCap = effect.buyHome.isYeonkkeul
      ? cleanMan(priceMan * 0.82)
      : cleanMan(priceMan * 0.7);
    const rawMortgage = cleanMan(priceMan - downPayment + remainingShortfall);
    const actualMortgage = Math.min(rawMortgage, maxMortgageCap);
    const unfundedGap = Math.max(0, rawMortgage - actualMortgage);
    if (unfundedGap > 0) {
      otherDebtMan = cleanMan(otherDebtMan + unfundedGap);
    }
    homeValueMan = priceMan;
    mortgageDebtMan = actualMortgage;
    mortgageRatePct = state.currentMarket.loanRatePct;
    housing = 'owner';
  }

  // Genuine narrative cash inflows (severance, bonuses, inheritance, business exits) deposit first
  if (effect.windfallCashMan && effect.windfallCashMan > 0) {
    buckets.cashMan = cleanMan(buckets.cashMan + effect.windfallCashMan);
  }

  // Cash & Asset deltas with strict quantitative double-entry accounting:
  // - Zero unfunded equity minting (mandatory expenses/losses NEVER fund equity or debt repayment)
  // - Zero free debt erasure and zero excess cash destruction when repaying beyond actual debt
  // - Zero unintended otherDebtMan overflow for equity purchases (unleveraged or mixed-leveraged)
  // - Explicit negative equity deltas execute before cashDeltaMan < 0 so losses are never cannibalized
  const explicitCashInflow =
    effect.cashDeltaMan && effect.cashDeltaMan > 0 ? cleanMan(effect.cashDeltaMan) : 0;
  if (explicitCashInflow > 0) {
    buckets.cashMan = cleanMan(buckets.cashMan + explicitCashInflow);
  }

  const equityEntries: Array<
    ['krStockMan' | 'usStockMan' | 'highRiskMan', number | undefined]
  > = [
    ['krStockMan', effect.krStockDeltaMan],
    ['usStockMan', effect.usStockDeltaMan],
    ['highRiskMan', effect.highRiskDeltaMan],
  ];

  // Process negative equity deltas first so actual sold/lost equity is measured quantitatively
  let actualEquityOutflow = 0;
  for (const [bucketKey, rawDelta] of equityEntries) {
    if (rawDelta && rawDelta < 0) {
      const actualSold = Math.min(buckets[bucketKey], cleanMan(-rawDelta));
      buckets[bucketKey] = cleanMan(buckets[bucketKey] - actualSold);
      actualEquityOutflow = cleanMan(actualEquityOutflow + actualSold);
    }
  }

  // Equity proceeds that already landed in cashDeltaMan > 0 must not be double-counted as direct swap funding
  const directEquitySwapFunding = Math.max(0, cleanMan(actualEquityOutflow - explicitCashInflow));

  const totalPositiveEquityRequested = cleanMan(
    Math.max(0, effect.krStockDeltaMan ?? 0) +
      Math.max(0, effect.usStockDeltaMan ?? 0) +
      Math.max(0, effect.highRiskDeltaMan ?? 0),
  );
  const explicitDebtFunding =
    effect.debtDeltaMan && effect.debtDeltaMan > 0 ? cleanMan(effect.debtDeltaMan) : 0;
  const requestedDebtRepay =
    effect.debtDeltaMan && effect.debtDeltaMan < 0 ? cleanMan(-effect.debtDeltaMan) : 0;

  let actualDebtRepayCashOutflow = 0;
  let actualEquityCashOutflow = 0;
  if (effect.cashDeltaMan && effect.cashDeltaMan < 0) {
    const requestedOutflow = cleanMan(-effect.cashDeltaMan);

    // Separate cashDeltaMan < 0 into non-overlapping buckets:
    // (1) debt repayment cash, (2) adult equity purchase cash, (3) genuine mandatory expense/loss
    const debtRepayNeedingCash = Math.max(0, cleanMan(requestedDebtRepay - directEquitySwapFunding));
    const requestedDebtCashPortion = Math.min(requestedOutflow, debtRepayNeedingCash);
    const afterDebtRequest = cleanMan(requestedOutflow - requestedDebtCashPortion);

    const swapLeftForEquity = Math.max(0, cleanMan(directEquitySwapFunding - requestedDebtRepay));
    const equityNeedingCash =
      state.age >= 20
        ? Math.max(0, cleanMan(totalPositiveEquityRequested - explicitDebtFunding - swapLeftForEquity))
        : 0;
    const requestedEquityCashPortion = Math.min(afterDebtRequest, equityNeedingCash);

    const mandatoryExpenseOutflow = cleanMan(
      requestedOutflow - requestedDebtCashPortion - requestedEquityCashPortion,
    );

    // 1. Mandatory non-equity expenses/losses may overflow into otherDebtMan and NEVER fund equity/repay
    if (mandatoryExpenseOutflow > 0) {
      const { remainingShortfall } = withdrawFromFinancialAssets(buckets, mandatoryExpenseOutflow);
      if (remainingShortfall > 0) {
        otherDebtMan = cleanMan(otherDebtMan + remainingShortfall);
      }
    }

    // 2. Debt repayment cash is capped at both repayable debt and available liquid assets
    if (requestedDebtCashPortion > 0) {
      const repayableDebt = cleanMan(otherDebtMan + mortgageDebtMan);
      const debtCap = Math.max(
        0,
        cleanMan(repayableDebt - Math.min(repayableDebt, directEquitySwapFunding)),
      );
      const availableLiquid = cleanMan(
        buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
      );
      actualDebtRepayCashOutflow = Math.min(requestedDebtCashPortion, debtCap, availableLiquid);
      if (actualDebtRepayCashOutflow > 0) {
        withdrawFromFinancialAssets(buckets, actualDebtRepayCashOutflow);
      }
    }

    // 3. Equity purchase cash is strictly capped at available liquid assets (never creates otherDebtMan)
    if (requestedEquityCashPortion > 0) {
      const availableLiquid = cleanMan(
        buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
      );
      actualEquityCashOutflow = Math.min(requestedEquityCashPortion, availableLiquid);
      if (actualEquityCashOutflow > 0) {
        withdrawFromFinancialAssets(buckets, actualEquityCashOutflow);
      }
    }
  }

  // Debt delta (positive adds debt and provides explicit investment funding; negative repays strictly within funds)
  let remainingDirectSwap = directEquitySwapFunding;
  if (effect.debtDeltaMan) {
    if (effect.debtDeltaMan > 0) {
      otherDebtMan = cleanMan(otherDebtMan + explicitDebtFunding);
    } else {
      const totalDebtBefore = cleanMan(otherDebtMan + mortgageDebtMan);
      const cappedRepay = Math.min(totalDebtBefore, requestedDebtRepay);
      const fromSwap = Math.min(cappedRepay, remainingDirectSwap);
      remainingDirectSwap = cleanMan(remainingDirectSwap - fromSwap);
      const fromExplicitCash = Math.min(cleanMan(cappedRepay - fromSwap), actualDebtRepayCashOutflow);
      const remainingNeed = cleanMan(cappedRepay - fromSwap - fromExplicitCash);
      const fromCash = remainingNeed > 0 ? Math.min(buckets.cashMan, remainingNeed) : 0;
      if (fromCash > 0) {
        buckets.cashMan = cleanMan(buckets.cashMan - fromCash);
      }
      const actualRepay = cleanMan(fromSwap + fromExplicitCash + fromCash);
      let rem = actualRepay;
      const repayOther = Math.min(otherDebtMan, rem);
      otherDebtMan = cleanMan(otherDebtMan - repayOther);
      rem = cleanMan(rem - repayOther);
      if (rem > 0 && mortgageDebtMan > 0) {
        const repayMortgage = Math.min(mortgageDebtMan, rem);
        mortgageDebtMan = cleanMan(mortgageDebtMan - repayMortgage);
      }
    }
  }

  // Remaining explicit funding budget for positive equity additions (strict quantitative cap)
  let remainingExplicitEquityFunding = cleanMan(
    actualEquityCashOutflow + remainingDirectSwap + explicitDebtFunding,
  );
  for (const [bucketKey, rawDelta] of equityEntries) {
    if (!rawDelta || rawDelta <= 0) continue;
    const requestedAdd = cleanMan(rawDelta);
    if (state.age < 20) {
      buckets[bucketKey] = cleanMan(buckets[bucketKey] + requestedAdd);
      continue;
    }
    const fundedDirectly = Math.min(requestedAdd, remainingExplicitEquityFunding);
    remainingExplicitEquityFunding = cleanMan(remainingExplicitEquityFunding - fundedDirectly);
    const extraNeeded = cleanMan(requestedAdd - fundedDirectly);
    const fromCash = extraNeeded > 0 ? Math.min(buckets.cashMan, extraNeeded) : 0;
    if (fromCash > 0) {
      buckets.cashMan = cleanMan(buckets.cashMan - fromCash);
    }
    const totalAdded = cleanMan(fundedDirectly + fromCash);
    if (totalAdded > 0) {
      buckets[bucketKey] = cleanMan(buckets[bucketKey] + totalAdded);
    }
  }

  // Income & Living cost adjustments (progressive tax/diminishing-return damping above thresholdMan)
  if (effect.incomeDeltaMan) {
    let delta = effect.incomeDeltaMan;
    if (delta > 0 && annualIncomeMan > 0) {
      const damping = getActiveTuningConfig().incomeDamping;
      if (annualIncomeMan >= damping.thresholdMan) {
        delta = cleanMan(delta * damping.ratio);
      } else if (annualIncomeMan + delta > damping.thresholdMan) {
        const under = damping.thresholdMan - annualIncomeMan;
        const over = delta - under;
        delta = cleanMan(under + over * damping.ratio);
      }
    }
    annualIncomeMan = clamp(cleanMan(annualIncomeMan + delta), 0, 16500);
  }
  if (effect.incomeMultiplier) {
    const damping = getActiveTuningConfig().incomeDamping;
    if (effect.incomeMultiplier > 1 && annualIncomeMan > 0) {
      const rawNext = cleanMan(annualIncomeMan * effect.incomeMultiplier);
      if (annualIncomeMan >= damping.thresholdMan) {
        const gain = rawNext - annualIncomeMan;
        annualIncomeMan = clamp(cleanMan(annualIncomeMan + gain * damping.ratio), 0, 16500);
      } else if (rawNext > damping.thresholdMan) {
        const over = rawNext - damping.thresholdMan;
        annualIncomeMan = clamp(
          cleanMan(damping.thresholdMan + over * damping.ratio),
          0,
          16500,
        );
      } else {
        annualIncomeMan = clamp(rawNext, 0, 16500);
      }
    } else {
      annualIncomeMan = clamp(cleanMan(annualIncomeMan * effect.incomeMultiplier), 0, 16500);
    }
  }
  if (effect.livingCostDeltaMan) {
    annualLivingCostMan = clamp(cleanMan(annualLivingCostMan + effect.livingCostDeltaMan), 1680, 12000);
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

  let activeArcIds = state.activeArcIds;
  if (effect.startArcId && !activeArcIds.includes(effect.startArcId)) {
    activeArcIds = [...activeArcIds, effect.startArcId];
  }
  let scheduledEvents = state.scheduledEvents;
  if (effect.scheduleEvent) {
    const nextTargetAge = state.age + Math.max(1, effect.scheduleEvent.delayYears);
    const nextMaxAge = nextTargetAge + Math.max(1, effect.scheduleEvent.windowYears ?? 3);
    const nextEntry: ScheduledArcEvent = {
      eventId: effect.scheduleEvent.eventId,
      arcId: effect.scheduleEvent.arcId,
      targetAge: nextTargetAge,
      maxAge: nextMaxAge,
    };
    scheduledEvents = [
      ...scheduledEvents.filter((s) => s.eventId !== nextEntry.eventId),
      nextEntry,
    ];
  }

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
      scheduledEvents,
      activeArcIds,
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
  const market = state.currentMarket;
  const choice = event.choices.find(
    (c) => c.id === choiceId && (!c.condition || c.condition(state, market)),
  );
  if (!choice) return state;

  const resolvedEffect = resolveChoiceEffect(event.id, choice, state, market);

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

  // Age 20 adult transition: realistic parental support or student tuition debt
  const nextFlags = [...afterChoice.flags];
  if (afterChoice.age === 19) {
    const support = BIRTH_TIER_META[afterChoice.profile.birthTier].age20SupportMan;
    if (support > 0) {
      const gifted = Math.round(support * 0.9);
      const giftKr = cleanMan(gifted * 0.2);
      const giftUs = cleanMan(gifted * 0.25);
      const giftCash = Math.max(0, gifted - giftKr - giftUs);
      buckets.cashMan = cleanMan(buckets.cashMan + giftCash);
      buckets.krStockMan = cleanMan(buckets.krStockMan + giftKr);
      buckets.usStockMan = cleanMan(buckets.usStockMan + giftUs);
    }
    const isVocational = nextFlags.includes('vocational_early_start');
    const avoidedLoan = nextFlags.includes('avoided_student_loan');
    const alreadyTookLoan = nextFlags.includes('student_loan');
    const workedSelfSupport = nextFlags.includes('teen_part_time');
    if (!isVocational && !avoidedLoan && afterChoice.profile.birthTier === 'lower') {
      const addDebt = alreadyTookLoan ? 350 : workedSelfSupport ? 750 : 1200;
      otherDebtMan = cleanMan(otherDebtMan + addDebt);
      if (!nextFlags.includes('student_loan')) nextFlags.push('student_loan');
    } else if (!isVocational && !avoidedLoan && afterChoice.profile.birthTier === 'bottom10') {
      const addDebt = alreadyTookLoan ? 750 : workedSelfSupport ? 1150 : 1750;
      otherDebtMan = cleanMan(otherDebtMan + addDebt);
      if (!nextFlags.includes('student_loan')) nextFlags.push('student_loan');
    }
  }

  // True real purchasing-power market return rates (subtracting inflation & realistic retail tax/fee/FX drag)
  const effectiveInflation = clamp(market.inflationPct, 0.5, 9.0);
  const cashRealPct = clamp(market.depositRatePct * 0.846 - effectiveInflation, -3.5, 3.8);
  const krRealPct = clamp(market.kospiPct - effectiveInflation - 1.64, -55, 58);
  const usRealPct = clamp(market.usStockKrwPct - effectiveInflation - 2.08, -45, 48);
  const highRiskRealPct = clamp(market.highRiskPct - effectiveInflation - 3.3, -75, 85);
  const regionHousingTilt =
    afterChoice.currentRegion === 'seoul_gangnam'
      ? 0.7
      : afterChoice.currentRegion === 'seoul_other'
        ? 0.4
        : afterChoice.currentRegion === 'rural_town'
          ? -0.5
          : 0;
  const housingRealPct = clamp(
    market.housingPct - effectiveInflation * 0.84 + regionHousingTilt - 0.25,
    -15,
    14,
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

    // Organic career wage drift (realistic real wage curve above inflation)
    if (
      annualIncomeMan > 0 &&
      afterChoice.career !== 'student' &&
      afterChoice.career !== 'fulltime_trader'
    ) {
      const careerBoost = (nextStats.career - 52) * 0.00018;
      const ageGrowth =
        afterChoice.age < 41 ? 0.0045 + careerBoost : afterChoice.age < 50 ? -0.002 : -0.027;
      annualIncomeMan = clamp(cleanMan(annualIncomeMan * (1 + ageGrowth)), 1800, 17000);
    }

    let housingCost = 0;
    let mortgagePrincipalPay = 0;

    const isSingleHousehold =
      !afterChoice.flags.includes('married') && !afterChoice.flags.includes('has_child');

    if (afterChoice.housing === 'monthly_rent') {
      // College students in a dorm/studio and unmarried single 1-person studio renters
      // do not pay full multi-person household apartment rent
      housingCost =
        afterChoice.career === 'student'
          ? cleanMan(regionMeta.rentAnnualMan * 0.36)
          : isSingleHousehold
            ? cleanMan(regionMeta.rentAnnualMan * 0.78)
            : regionMeta.rentAnnualMan;
    } else if (afterChoice.housing === 'jeonse') {
      // Single 1-person studio jeonse carries a smaller deposit than a multi-person family apartment
      housingCost = cleanMan(
        regionMeta.jeonseDepositMan *
          (Math.max(2.0, market.loanRatePct) / 100) *
          (afterChoice.career === 'student' ? 0.3 : isSingleHousehold ? 0.33 : 0.45),
      );
    } else if (afterChoice.housing === 'owner') {
      // Real-terms mortgage interest (subtracting partial inflation erosion on fixed KRW principal)
      // and realistic 30-year base amortization (with optional extra paydown from positive surplus below)
      const realMortgageRatePct = clamp(mortgageRatePct - effectiveInflation * 0.55, 1.5, 6.8);
      const interest = cleanMan(mortgageDebtMan * (realMortgageRatePct / 100));
      mortgagePrincipalPay =
        mortgageDebtMan > 0
          ? Math.min(mortgageDebtMan, Math.max(400, cleanMan(mortgageDebtMan * 0.034)))
          : 0;
      const upkeepTax = cleanMan(homeValueMan * 0.0075);
      housingCost = interest + mortgagePrincipalPay + upkeepTax;
    }

    // Mandatory non-mortgage interest is computed first (subsidized student-loan rate while enrolled <24)
    // so stretched households never spend phantom luxury or filial budgets before servicing debt interest
    const realOtherRatePct =
      afterChoice.career === 'student' && afterChoice.age < 24 && otherDebtMan <= 3500
        ? clamp(market.loanRatePct * 0.4 - effectiveInflation * 0.5, 0.5, 2.5)
        : clamp(market.loanRatePct + 1.5 - effectiveInflation * 0.5, 3.0, 11.0);
    const otherInterest = cleanMan(otherDebtMan * (realOtherRatePct / 100));

    // Lifestyle inflation scales strictly off net discretionary margin AFTER fixed essentials, housing, and interest
    const regionalBaseLiving = cleanMan(
      afterChoice.annualLivingCostMan * regionMeta.livingCostMultiplier,
    );
    const effectiveBaseLiving =
      afterChoice.career === 'student'
        ? cleanMan(regionalBaseLiving * (afterChoice.housing === 'parents' ? 0.22 : 0.28))
        : afterChoice.housing === 'parents'
          ? cleanMan(regionalBaseLiving * 0.85)
          : isSingleHousehold &&
              (afterChoice.housing === 'monthly_rent' || afterChoice.housing === 'jeonse')
            ? cleanMan(regionalBaseLiving * 0.86)
            : regionalBaseLiving;

    // Realistic Korean filial support transfer for employed adults from lower/bottom10 households
    // scales progressively out of positive cashflow margin AFTER essentials, housing, and debt interest
    const preSupportMargin = Math.max(
      0,
      annualIncomeMan - effectiveBaseLiving - housingCost - otherInterest,
    );
    const familySupportOutflow =
      afterChoice.age >= 24 && afterChoice.career !== 'student' && preSupportMargin > 0
        ? afterChoice.profile.birthTier === 'bottom10'
          ? Math.min(preSupportMargin, cleanMan(Math.max(380, annualIncomeMan * 0.18)))
          : afterChoice.profile.birthTier === 'lower'
            ? Math.min(preSupportMargin, cleanMan(Math.max(180, annualIncomeMan * 0.1)))
            : 0
        : 0;

    const netDiscretionary = Math.max(
      0,
      annualIncomeMan - effectiveBaseLiving - housingCost - otherInterest - familySupportOutflow,
    );
    const incomeLifestyleAdd = cleanMan(netDiscretionary * 0.58);
    const livingBase = effectiveBaseLiving + incomeLifestyleAdd;

    const totalOutflow = livingBase + familySupportOutflow + housingCost + otherInterest;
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
      // Homeowners with surplus gradually prepay remaining mortgage principal (stronger after age 44)
      if (mortgageDebtMan > 0 && investable > 0) {
        const prepayShare = afterChoice.age >= 44 ? 0.45 : 0.2;
        const payMort = Math.min(mortgageDebtMan, cleanMan(investable * prepayShare));
        mortgageDebtMan = cleanMan(mortgageDebtMan - payMort);
        investable = cleanMan(investable - payMort);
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
    if (afterChoice.age >= 36 && afterChoice.age % 3 === 0 && nextStats.health > 35) {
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

  const lowestNetWorthMan = Math.min(afterChoice.lowestNetWorthMan, netWorthMan);
  const scheduledEvents = afterChoice.scheduledEvents.filter(
    (s) => s.eventId !== event.id && !seenEventIds.includes(s.eventId) && s.maxAge >= nextAge,
  );

  const settledState: LifeSimState = {
    ...afterChoice,
    ...buckets,
    homeValueMan,
    mortgageDebtMan,
    mortgageRatePct,
    otherDebtMan,
    annualIncomeMan,
    stats: nextStats,
    flags: nextFlags,
    age: nextAge,
    year: nextYear,
    seenEventIds,
    scheduledEvents,
    lowestNetWorthMan,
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
