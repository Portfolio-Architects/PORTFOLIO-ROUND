import {
  AGE_STAGE_LABELS,
  createInitialEvolvedAppearance,
  deriveAgeStage,
  syncEvolvedAppearanceOnTransition,
  updateLifeSnapshots,
} from './avatar-diorama.js';
import {
  BIRTH_TIER_META,
  CAREER_LABELS,
  formatKrwMan,
  generateBirthProfile,
  nextRandom,
  REGION_META,
} from './birth.js';
import { computeBirthInitialStats } from './birth-preview.js';
import {
  buildTurnTransitionSummary,
  createEmptyLedger,
  recordLedgerStep,
} from './cumulative-ledger.js';
import { getAdaptiveCityLabel, getInvestDepthTier } from './era-context.js';
import {
  getAvailableHubActions as getAvailableHubActionsRaw,
  HUB_AXIS_LIST,
  HUB_PENSION_CAP_MAN,
  resolveHubAction,
} from './hub-actions.js';
import { getRegionalHomePriceMan, resolveMarketYear } from './market-timeline-core.js';
import { checkAnnualMortality, MAX_LIFESPAN_AGE } from './mortality.js';
import {
  activateRelationshipMember,
  applyRelationshipDeltas,
  createInitialRelationships,
  settleRelationshipsOneYear,
  syncRelationshipsWithState,
} from './relationships.js';
import { buildClientLifeSimResult } from './result-builder.js';
import {
  getActiveTuningConfig,
  getRuntimeGeneratedEventsOverride,
  withInvestorLifeRuntimeConfig,
} from './runtime-config.js';
import {
  accumulateHabitFromEventChoice,
  accumulateHabitFromHubAction,
  createEmptyHabitTraces,
} from './stage-reaction.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import { withParticle } from './story-immersion.js';
import type {
  BirthProfile,
  BirthTierId,
  ChoiceResolveContext,
  ChronicleEntry,
  EventChoiceEffect,
  HubActionView,
  HubAxisId,
  InvestDepthTier,
  LifeEndReason,
  LifeEventChoice,
  LifeEventDefinition,
  LifeFeedEntry,
  LifeSimResult,
  LifeSimState,
  LifeStats,
  PortfolioAllocation,
  ScheduledArcEvent,
  YearlyMarketData,
} from './types.js';

export { HUB_AXIS_LIST, HUB_PENSION_CAP_MAN };

export const ACTIONS_PER_PERIOD = 1;

export function getDefaultTimeStepYears(age: number): number {
  if (age < 50) return 3;
  if (age < 75) return 4;
  return 5;
}

export function getAllowedTimeSteps(age: number): readonly [number, number] {
  return age < 50 ? [1, 3] : [4, 5];
}

export function canTriggerHubEvent(state: LifeSimState, eventId: string): boolean {
  if (state.seenEventIds.includes(eventId)) return false;
  const triggered = getActiveLifeEvents().find((ev) => ev.id === eventId);
  if (!triggered) return false;
  if (state.age < triggered.minAge || state.age > triggered.maxAge) return false;
  if (!isEventEligibleForYear(triggered, state.currentMarket.year)) return false;
  if (triggered.condition && !triggered.condition(state, state.currentMarket)) return false;
  return hasAtLeastThreeVisibleChoices(triggered, state, state.currentMarket);
}

export function getAvailableHubActions(
  state: LifeSimState,
  axis?: HubAxisId,
): HubActionView[] {
  return getAvailableHubActionsRaw(state, axis, (eventId) =>
    canTriggerHubEvent(state, eventId),
  );
}

function applySeniorPensionInitialization(params: {
  age: number;
  year: number;
  career: LifeSimState['career'];
  birthTier: LifeSimState['profile']['birthTier'];
  annualPensionMan: number;
  flags: readonly string[];
}): { annualPensionMan: number; flags: string[] } {
  if (params.age < 60 || params.flags.includes('senior_pension_initialized')) {
    return { annualPensionMan: params.annualPensionMan, flags: [...params.flags] };
  }
  const nextFlags = [...params.flags];
  nextFlags.push('senior_pension_initialized');
  const basePension =
    params.year < 1988
      ? 420
      : params.career === 'public_servant'
        ? 1680
        : params.birthTier === 'top5' || params.birthTier === 'upper'
          ? 1120
          : params.birthTier === 'middle'
            ? 880
            : params.birthTier === 'lower'
              ? 780
              : 660;
  const habitBonus = nextFlags.includes('pension_disciplined') ? 200 : 0;
  const configuredThreshold = params.year < 1988 ? 360 : 800;
  let annualPensionMan = params.annualPensionMan;
  if (annualPensionMan < configuredThreshold) {
    annualPensionMan = cleanMan(annualPensionMan + basePension + habitBonus);
  } else if (habitBonus > 0) {
    annualPensionMan = cleanMan(annualPensionMan + habitBonus);
  }
  return { annualPensionMan, flags: nextFlags };
}

function prependLifeFeed(
  existing: readonly LifeFeedEntry[],
  additions: readonly LifeFeedEntry[],
): LifeFeedEntry[] {
  if (additions.length === 0) return [...existing];
  const seen = new Set<string>();
  const merged: LifeFeedEntry[] = [];
  for (const item of [...additions, ...existing]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length >= 40) break;
  }
  return merged;
}

type ResultBuilderFn = (state: LifeSimState, endReason: LifeEndReason) => LifeSimResult;

let registeredBaseEvents: readonly LifeEventDefinition[] = [];
let registeredGeneratedEvents: readonly LifeEventDefinition[] = [];
let registeredAllEvents: readonly LifeEventDefinition[] = [];
let activeResultBuilder: ResultBuilderFn = buildClientLifeSimResult;

export {
  getActiveTuningConfig,
  getRuntimeGeneratedEventsOverride,
  withInvestorLifeRuntimeConfig,
};

export function registerLifeEventPools(
  baseEvents: readonly LifeEventDefinition[],
  generatedEvents: readonly LifeEventDefinition[],
): void {
  registeredBaseEvents = baseEvents;
  registeredGeneratedEvents = generatedEvents;
  registeredAllEvents = [...baseEvents, ...generatedEvents];
}

export function hasRegisteredLifeEvents(): boolean {
  return registeredAllEvents.length > 0;
}

export function registerResultBuilder(builder: ResultBuilderFn): void {
  activeResultBuilder = builder;
}

export function getActiveLifeEvents(): readonly LifeEventDefinition[] {
  const runtimeGeneratedEventsOverride = getRuntimeGeneratedEventsOverride();
  if (runtimeGeneratedEventsOverride) {
    return [...registeredBaseEvents, ...runtimeGeneratedEventsOverride];
  }
  if (registeredAllEvents.length > 0) {
    return registeredAllEvents;
  }
  return [...registeredBaseEvents, ...registeredGeneratedEvents];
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
 * near 97~100 by age 38, while keeping early/mid growth crisp and all 60 endings reachable.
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
  if (age <= 9) {
    const t = clamp(age / 9, 0, 1);
    return cleanMan(tier.initialCashMan * (0.35 + 0.65 * t));
  }
  if (age <= 19) {
    const t = Math.max(0, (age - 10) / 9);
    return cleanMan(tier.initialCashMan + tier.initialCashMan * 1.4 * t);
  }
  if (age <= RETIREMENT_AGE) {
    const progress = clamp((age - 20) / (RETIREMENT_AGE - 20), 0, 1);
    // Realistic compounding S-curve from age 20 start to age 60 tier baseline
    const start20 = tier.initialCashMan * 2.4 + tier.age20SupportMan * 0.9;
    const curved = Math.pow(progress, 1.75);
    return cleanMan(start20 + (tier.baselineNetWorth60Man - start20) * curved);
  }
  // Ages 61..132: gentle senior plateau through 70 then modest retirement drawdown
  const seniorYears = age - RETIREMENT_AGE;
  const multiplier =
    seniorYears <= 10
      ? 1 + seniorYears * 0.008
      : Math.max(0.55, 1.08 - (seniorYears - 10) * 0.011);
  return cleanMan(tier.baselineNetWorth60Man * multiplier);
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

function isEventEligibleForYear(ev: LifeEventDefinition, calendarYear: number): boolean {
  if (ev.minYear !== undefined && calendarYear < ev.minYear) return false;
  if (ev.maxYear !== undefined && calendarYear > ev.maxYear) return false;
  return true;
}

function isEventEligibleForDepth(ev: LifeEventDefinition, investDepth: number): boolean {
  if (ev.minInvestDepth !== undefined && investDepth < ev.minInvestDepth) return false;
  if (ev.maxInvestDepth !== undefined && investDepth > ev.maxInvestDepth) return false;
  return true;
}

const CHILDHOOD_ANCHOR_EVENT_IDS = new Set<string>([
  'youth_10_new_year_money',
  'youth_11_first_stock_drop',
  'youth_12_gangnam_academy',
  'youth_12_rural_gap',
  'youth_17_gangnam_burnout',
  'youth_14_imf_parents_shock',
  'youth_14_gfc_family_tight',
  'youth_14_covid_online_class',
]);

const MODERN_SCENE2_AGES = [
  10, 12, 10, 10, 5, 6, 10, 7, 8, 10,
  9, 12, 11, 10, 8, 13, 13, 9, 11, 10,
] as const;

const HISTORIC_SCENE2_AGES = [
  5, 6, 7, 8, 9, 10, 11, 12, 13,
  5, 6, 7, 8, 9, 10, 11, 12, 13,
] as const;

function getChildhoodPriorityWeight(prio: number): number {
  if (prio >= 92) return 2.8;
  if (prio >= 80) return 2.1;
  if (prio >= 60) return 1.6;
  if (prio >= 35) return 1.25;
  return 0.5;
}

const CORE_FAMILY_CROSSROAD_IDS = new Set<string>([
  'life_29_marriage_decision',
  'hist_general_family_wedding',
  'life_32_childbirth_choice',
  'hist_family_childbirth_choice',
  'life_40_single_midlife_crossroad',
  'life_40_midlife_divorce_crossroad',
  'life_46_remarriage_rebuild_crossroad',
  'senior_65_twilight_divorce_jolhon',
]);

function getDepthAffinityAdjustment(
  ev: LifeEventDefinition,
  tier: InvestDepthTier,
): { prioShift: number; weightMult: number } {
  if (CORE_FAMILY_CROSSROAD_IDS.has(ev.id)) {
    return { prioShift: 0, weightMult: 1 };
  }
  const aff = ev.depthAffinity;
  if (!aff) return { prioShift: 0, weightMult: 1 };
  if (tier === 'everyday') {
    if (aff === 'everyday') return { prioShift: 6, weightMult: 1.8 };
    if (aff === 'practical') return { prioShift: 0, weightMult: 1.0 };
    return { prioShift: -10, weightMult: 0.35 };
  }
  if (tier === 'practical') {
    if (aff === 'practical') return { prioShift: 3, weightMult: 1.25 };
    return { prioShift: 0, weightMult: 1.0 };
  }
  if (aff === 'deep') return { prioShift: 7, weightMult: 1.85 };
  if (aff === 'practical') return { prioShift: 2, weightMult: 1.1 };
  return { prioShift: -4, weightMult: 0.72 };
}

function findUnseenMortalityCrisis(
  state: LifeSimState,
  market: YearlyMarketData,
  rngState: number,
): { event: LifeEventDefinition | null; nextRngState: number } {
  const activeEvents = getActiveLifeEvents();
  const seen = new Set(state.seenEventIds);
  const candidates = activeEvents.filter(
    (ev) =>
      ev.isMortalityCrisis &&
      !seen.has(ev.id) &&
      state.age >= ev.minAge &&
      state.age <= ev.maxAge &&
      isEventEligibleForYear(ev, market.year) &&
      (!ev.condition || ev.condition(state, market)) &&
      hasAtLeastThreeVisibleChoices(ev, state, market),
  );
  if (candidates.length === 0) return { event: null, nextRngState: rngState };
  const weights = candidates.map((ev) => (ev.maxYear !== undefined ? 3 : 1));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  const step = nextRandom(rngState);
  let cursor = step.value * totalWeight;
  for (let i = 0; i < candidates.length; i += 1) {
    cursor -= weights[i]!;
    if (cursor <= 0) {
      return { event: candidates[i]!, nextRngState: step.nextState };
    }
  }
  return { event: candidates[candidates.length - 1]!, nextRngState: step.nextState };
}

function hasAnyUnseenMortalityCrisis(state: LifeSimState, market: YearlyMarketData): boolean {
  const activeEvents = getActiveLifeEvents();
  const seen = new Set(state.seenEventIds);
  return activeEvents.some(
    (ev) =>
      ev.isMortalityCrisis &&
      !seen.has(ev.id) &&
      state.age >= ev.minAge &&
      state.age <= ev.maxAge &&
      isEventEligibleForYear(ev, market.year) &&
      (!ev.condition || ev.condition(state, market)) &&
      hasAtLeastThreeVisibleChoices(ev, state, market),
  );
}

function hasAnyUnseenEventAt(state: LifeSimState, market: YearlyMarketData): boolean {
  const activeEvents = getActiveLifeEvents();
  const seen = new Set(state.seenEventIds);
  for (let i = 0; i < activeEvents.length; i += 1) {
    const ev = activeEvents[i]!;
    if (ev.isScheduledOnly || ev.isCrisisSubStep || ev.isMortalityCrisis) continue;
    if (seen.has(ev.id)) continue;
    if (state.age < ev.minAge || state.age > ev.maxAge) continue;
    if (!isEventEligibleForYear(ev, market.year)) continue;
    if (!isEventEligibleForDepth(ev, state.investDepth)) continue;
    if (ev.condition && !ev.condition(state, market)) continue;
    if (!hasAtLeastThreeVisibleChoices(ev, state, market)) continue;
    return true;
  }
  return false;
}

function hasCriticalUnseenEventAt(state: LifeSimState, market: YearlyMarketData): boolean {
  const activeEvents = getActiveLifeEvents();
  const seen = new Set(state.seenEventIds);
  // Check due scheduled arc event
  if (
    state.scheduledEvents.some(
      (entry) =>
        !seen.has(entry.eventId) &&
        state.age >= entry.targetAge &&
        state.age <= entry.maxAge &&
        activeEvents.some(
          (ev) =>
            ev.id === entry.eventId &&
            isEventEligibleForYear(ev, market.year) &&
            (!ev.condition || ev.condition(state, market)) &&
            hasAtLeastThreeVisibleChoices(ev, state, market),
        ),
    )
  ) {
    return true;
  }

  for (let i = 0; i < activeEvents.length; i += 1) {
    const ev = activeEvents[i]!;
    if (ev.isScheduledOnly || ev.isCrisisSubStep || ev.isMortalityCrisis) continue;
    if ((ev.priority ?? 40) < 88) continue;
    if (seen.has(ev.id)) continue;
    if (state.age < ev.minAge || state.age > ev.maxAge) continue;
    if (!isEventEligibleForYear(ev, market.year)) continue;
    if (!isEventEligibleForDepth(ev, state.investDepth)) continue;
    if (ev.condition && !ev.condition(state, market)) continue;
    if (!hasAtLeastThreeVisibleChoices(ev, state, market)) continue;
    return true;
  }
  return false;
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
  const depthTier = getInvestDepthTier(state.investDepth);

  // Age-0 opening scene: deterministically matched to birth era, region, and family backdrop (zero fixed doljabi)
  if (state.age === 0 && !seen.has(state.profile.openingEventId)) {
    const matchedOpening = activeEvents.find(
      (ev) =>
        ev.id === state.profile.openingEventId &&
        ev.minAge === 0 &&
        isEventEligibleForYear(ev, market.year) &&
        hasAtLeastThreeVisibleChoices(ev, state, market),
    );
    if (matchedOpening) {
      return { event: matchedOpening, nextRngState: rngState };
    }
    const fallbackOpening = activeEvents.find(
      (ev) =>
        ev.id.startsWith('opening_0_') &&
        !seen.has(ev.id) &&
        isEventEligibleForYear(ev, market.year) &&
        hasAtLeastThreeVisibleChoices(ev, state, market),
    );
    if (fallbackOpening) {
      return { event: fallbackOpening, nextRngState: rngState };
    }
  }

  // Non-fatal bankruptcy rehabilitation branch takes priority when debt threshold was breached
  if (state.pendingBankruptcyRehab) {
    const rehabIds = ['crisis_bankruptcy_rehab', 'crisis_bankruptcy_rehab_2'];
    for (const rehabId of rehabIds) {
      if (seen.has(rehabId)) continue;
      const rehabEv = activeEvents.find((ev) => ev.id === rehabId);
      if (
        rehabEv &&
        (!rehabEv.condition || rehabEv.condition(state, market)) &&
        hasAtLeastThreeVisibleChoices(rehabEv, state, market)
      ) {
        return { event: rehabEv, nextRngState: rngState };
      }
    }
  }

  const scored: Array<{ ev: LifeEventDefinition; prio: number; depthWeight: number }> = [];
  let hasCriticalMilestone = false;

  for (let i = 0; i < activeEvents.length; i += 1) {
    const ev = activeEvents[i]!;
    if (ev.isScheduledOnly || ev.isCrisisSubStep || ev.isMortalityCrisis) continue;
    if (state.age < ev.minAge || state.age > ev.maxAge) continue;
    if (!isEventEligibleForYear(ev, market.year)) continue;
    if (!isEventEligibleForDepth(ev, state.investDepth)) continue;
    if (seen.has(ev.id)) continue;
    if (ev.condition && !ev.condition(state, market)) continue;
    if (!hasAtLeastThreeVisibleChoices(ev, state, market)) continue;
    const basePrio = getEffectiveEventPriority(ev, weightOverrides);
    const depthAdj = getDepthAffinityAdjustment(ev, depthTier);
    const prio =
      basePrio >= 88 ? basePrio : clamp(basePrio + depthAdj.prioShift, 10, 87);
    if (prio >= 95) hasCriticalMilestone = true;
    scored.push({ ev, prio, depthWeight: depthAdj.weightMult });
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
        isEventEligibleForYear(scheduledEv, market.year) &&
        (!scheduledEv.condition || scheduledEv.condition(state, market)) &&
        hasAtLeastThreeVisibleChoices(scheduledEv, state, market)
      ) {
        return { event: scheduledEv, nextRngState: rngState };
      }
    }
  }

  if (scored.length === 0) {
    // Era- and age-appropriate safety fallback if every single unseen event in the current band was exhausted
    let fallback: LifeEventDefinition | undefined;
    const fallbackCandidates: LifeEventDefinition[] = [];
    for (let i = 0; i < activeEvents.length; i += 1) {
      const ev = activeEvents[i]!;
      if (ev.isScheduledOnly || ev.isCrisisSubStep || ev.isMortalityCrisis) continue;
      if (
        state.age >= ev.minAge &&
        state.age <= ev.maxAge &&
        isEventEligibleForYear(ev, market.year) &&
        (!ev.condition || ev.condition(state, market)) &&
        hasAtLeastThreeVisibleChoices(ev, state, market)
      ) {
        fallbackCandidates.push(ev);
      }
    }
    if (fallbackCandidates.length > 0) {
      const step = nextRandom(rngState);
      const idx = Math.min(
        fallbackCandidates.length - 1,
        Math.floor(step.value * fallbackCandidates.length),
      );
      return { event: fallbackCandidates[idx]!, nextRngState: step.nextState };
    }
    for (let i = 0; i < activeEvents.length; i += 1) {
      const ev = activeEvents[i]!;
      if (ev.isScheduledOnly || ev.isCrisisSubStep || ev.isMortalityCrisis) continue;
      if (
        isEventEligibleForYear(ev, market.year) &&
        (!ev.condition || ev.condition(state, market)) &&
        hasAtLeastThreeVisibleChoices(ev, state, market)
      ) {
        fallback = ev;
        break;
      }
    }
    return {
      event:
        fallback ??
        registeredBaseEvents[registeredBaseEvents.length - 1] ??
        activeEvents[activeEvents.length - 1]!,
      nextRngState: rngState,
    };
  }

  // Sort by effective priority descending, pick deterministically from top tier with category variety
  scored.sort((a, b) => b.prio - a.prio);
  const topPriority = scored[0]!.prio;

  // In 3-scene childhood (ages 1..19), only 1 mid-childhood and 1 teen scene occur per run.
  // Keep youth-category scenes focused on childhood/teen experiences (avoiding multi-step adult macro chains),
  // preserve iconic age-10 / first-drawdown / regional / crisis anchors, and sample broadly across
  // all eligible age-band youth events with priority weights so lower-priority teen scenes never starve.
  if (state.turnMode === 'childhood_scene' && state.age > 0 && state.age < 20) {
    const youthOnly = scored.filter((item) => item.ev.category === 'youth');
    const childhoodScored = youthOnly.length > 0 ? youthOnly : scored;
    const anchors = childhoodScored.filter(
      (item) =>
        CHILDHOOD_ANCHOR_EVENT_IDS.has(item.ev.id) &&
        (item.ev.id !== 'youth_12_gangnam_academy' || state.age === 11 || state.age === 12) &&
        (item.ev.id !== 'youth_12_rural_gap' || state.age === 12) &&
        (item.ev.id !== 'youth_17_gangnam_burnout' || state.age === 17),
    );
    if (anchors.length > 0) {
      const topAnchorPrio = anchors[0]!.prio;
      const anchorPool = anchors.filter((item) => item.prio >= topAnchorPrio - 4);
      const step = nextRandom(rngState);
      const idx = Math.min(anchorPool.length - 1, Math.floor(step.value * anchorPool.length));
      return { event: anchorPool[idx]!.ev, nextRngState: step.nextState };
    }

    const step = nextRandom(rngState);
    let totalWeight = 0;
    const weights: number[] = new Array(childhoodScored.length);
    for (let i = 0; i < childhoodScored.length; i += 1) {
      const item = childhoodScored[i]!;
      const w = Math.max(
        0.05,
        (item.ev.selectionWeight ?? 1) *
          (weightOverrides[item.ev.id] ?? 1) *
          item.depthWeight *
          getChildhoodPriorityWeight(item.prio),
      );
      weights[i] = w;
      totalWeight += w;
    }
    const target = step.value * totalWeight;
    let cumulative = 0;
    for (let i = 0; i < childhoodScored.length; i += 1) {
      cumulative += weights[i]!;
      if (target < cumulative) {
        return { event: childhoodScored[i]!.ev, nextRngState: step.nextState };
      }
    }
    return { event: childhoodScored[childhoodScored.length - 1]!.ev, nextRngState: step.nextState };
  }

  // Hard high-priority milestone/era events (priority >= 88) fire directly from the top band.
  // For normal adult/senior pools (< 88), widen the band with smooth priority weighting so
  // lower-priority general events remain reachable without starving narrative milestones.
  const isCriticalBand = topPriority >= 88;
  const bandMargin = isCriticalBand ? 4 : 56;
  const minBandPriority = topPriority - bandMargin;
  const lastCategory = state.chronicle[0]?.eventId.split('_')[0] ?? '';

  const topBand: Array<{ ev: LifeEventDefinition; prio: number; depthWeight: number }> = [];
  const variedBand: Array<{ ev: LifeEventDefinition; prio: number; depthWeight: number }> = [];
  for (let i = 0; i < scored.length; i += 1) {
    const item = scored[i]!;
    if (item.prio < minBandPriority) break;
    topBand.push({ ev: item.ev, prio: item.prio, depthWeight: item.depthWeight });
    if (item.ev.category !== lastCategory) {
      variedBand.push({ ev: item.ev, prio: item.prio, depthWeight: item.depthWeight });
    }
  }
  const pool = variedBand.length > 0 && topPriority < 92 ? variedBand : topBand;

  const step = nextRandom(rngState);
  let totalWeight = 0;
  let allUniform = true;
  const weights: number[] = new Array(pool.length);
  for (let i = 0; i < pool.length; i += 1) {
    const item = pool[i]!;
    const prioWeight = isCriticalBand ? 1 : Math.pow(Math.max(15, item.prio) / 50, 1.35);
    const w = Math.max(
      0.05,
      (item.ev.selectionWeight ?? 1) * (weightOverrides[item.ev.id] ?? 1) * item.depthWeight * prioWeight,
    );
    weights[i] = w;
    totalWeight += w;
    if (w !== 1) allUniform = false;
  }
  if (allUniform) {
    const idx = Math.min(pool.length - 1, Math.floor(step.value * pool.length));
    return { event: pool[idx]!.ev, nextRngState: step.nextState };
  }

  const target = step.value * totalWeight;
  let cumulative = 0;
  for (let i = 0; i < pool.length; i += 1) {
    cumulative += weights[i]!;
    if (target < cumulative) {
      return { event: pool[i]!.ev, nextRngState: step.nextState };
    }
  }
  return { event: pool[pool.length - 1]!.ev, nextRngState: step.nextState };
}

function withUpdatedSnapshots(state: LifeSimState): LifeSimState {
  const nextSnapshots = updateLifeSnapshots(state.lifeSnapshots, state);
  if (nextSnapshots === state.lifeSnapshots) return state;
  return {
    ...state,
    lifeSnapshots: nextSnapshots,
  };
}

function applyAppearanceAndSnapshots(
  state: LifeSimState,
  prevAppearance?: LifeSimState['evolvedAppearance'],
): { state: LifeSimState; appearanceNote?: string } {
  const evolved = syncEvolvedAppearanceOnTransition(state, prevAppearance);
  const withAppearance: LifeSimState =
    evolved.appearance === state.evolvedAppearance
      ? state
      : { ...state, evolvedAppearance: evolved.appearance };
  return {
    state: withUpdatedSnapshots(withAppearance),
    appearanceNote: evolved.changed ? evolved.note : undefined,
  };
}

function buildAppearanceFeedEntry(state: LifeSimState, note: string): LifeFeedEntry {
  const stageLabel = AGE_STAGE_LABELS[deriveAgeStage(state.age, state.bioAugmentLevel)];
  return {
    id: `evo_${state.age}_${state.year}_${state.career}`,
    age: state.age,
    year: state.year,
    kind: 'milestone',
    title: `${stageLabel} 변화`,
    text: note,
    tone: 'neutral',
  };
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
  const tierMeta = BIRTH_TIER_META[profile.birthTier];

  const stats: LifeStats = computeBirthInitialStats(profile);

  const startAge = 0;
  const startYear = profile.birthYear;
  const { market, nextRngState: rngAfterMarket } = resolveMarketYear(
    startYear,
    'sideways',
    rngInput,
  );

  const initialCash = cleanMan(tierMeta.initialCashMan * 0.45);
  const baseLiving = cleanMan(2560 + tierMeta.baselineAnnualLivingDelta);
  const initialRelationships = createInitialRelationships(profile);
  const birthCityLabel = getAdaptiveCityLabel(profile.birthCityName, profile.birthYear);
  const initialFeed: LifeFeedEntry[] = [
    {
      id: `birth_0_${profile.seed}`,
      age: startAge,
      year: startYear,
      kind: 'opening',
      title: `${startYear}년 ${profile.characterName} 출생`,
      text: `${birthCityLabel}에서 삶이 시작됩니다. ${profile.familyBackdrop}`,
      tone: 'neutral',
    },
  ];

  const baseState: LifeSimState = {
    profile,
    rngState: rngAfterMarket,
    phase,
    turnMode: 'childhood_scene',
    childhoodScenesDone: 0,
    actionsRemaining: 0,
    usedActionIdsThisPeriod: [],
    recentHubActionIds: [],
    hubPeriodsCompleted: 0,
    cyclesSinceLastEvent: 0,
    relationships: initialRelationships,
    lifeFeed: initialFeed,
    age: startAge,
    year: startYear,
    turnCount: 0,
    currentRegion: profile.birthRegion,
    career: 'infant',
    careerTitle: CAREER_LABELS.infant,
    housing: 'parents',
    stats,
    lastStatDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
    investDepth: 0,
    bioAugmentLevel: 0,
    bioMaintenanceCostMan: 0,
    annualPensionMan: 0,
    reverseMortgageActive: false,
    pendingBankruptcyRehab: false,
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
    habitTraces: createEmptyHabitTraces(),
    currentMarket: market,
    currentEvent: null,
    lastFeedback: null,
    lastTransition: null,
    ledger: createEmptyLedger(),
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
    evolvedAppearance: createInitialEvolvedAppearance('infant'),
    endReason: null,
    result: null,
  };

  const { event, nextRngState } = selectNextEvent(baseState, market, rngAfterMarket);
  return withUpdatedSnapshots({
    ...baseState,
    rngState: nextRngState,
    currentEvent: event,
  });
}

export function startPlayingLife(state: LifeSimState): LifeSimState {
  if (state.phase === 'playing') return state;
  return {
    ...state,
    phase: 'playing',
  };
}

const LIQUID_BUCKET_KEYS: ReadonlyArray<keyof Pick<LifeSimState, 'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan'>> = [
  'cashMan',
  'krStockMan',
  'usStockMan',
  'highRiskMan',
];

const BUCKET_ALLOC_KEY: Record<
  'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan',
  keyof PortfolioAllocation
> = {
  cashMan: 'cashPct',
  krStockMan: 'krStockPct',
  usStockMan: 'usStockPct',
  highRiskMan: 'highRiskPct',
};

function apportionInteger(
  total: number,
  weights: ReadonlyArray<{ key: 'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan'; weight: number; cap?: number }>,
): Record<'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan', number> {
  const result: Record<'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan', number> = {
    cashMan: 0,
    krStockMan: 0,
    usStockMan: 0,
    highRiskMan: 0,
  };
  const target = Math.max(0, cleanMan(total));
  if (target <= 0) return result;

  const active = weights.filter((w) => w.weight > 0 && (w.cap === undefined || w.cap > 0));
  const weightSum = active.reduce((acc, w) => acc + w.weight, 0);
  if (weightSum <= 0) return result;

  const rows = active.map((w) => {
    const raw = (target * w.weight) / weightSum;
    const cap = w.cap !== undefined ? Math.max(0, cleanMan(w.cap)) : Number.POSITIVE_INFINITY;
    const base = Math.min(cap, Math.floor(raw));
    return { key: w.key, weight: w.weight, cap, raw, base, frac: raw - Math.floor(raw) };
  });

  let assigned = 0;
  for (const row of rows) {
    result[row.key] = row.base;
    assigned += row.base;
  }

  let remainder = cleanMan(target - assigned);
  if (remainder > 0) {
    const ranked = [...rows].sort((a, b) => b.frac - a.frac || b.weight - a.weight);
    while (remainder > 0) {
      let progressed = false;
      for (const row of ranked) {
        if (remainder <= 0) break;
        if (result[row.key] < row.cap) {
          result[row.key] = cleanMan(result[row.key] + 1);
          remainder = cleanMan(remainder - 1);
          progressed = true;
        }
      }
      if (!progressed) break;
    }
  }
  return result;
}

/**
 * Rebalances liquid buckets in-place to match target allocation with exact integer conservation
 * and zero leakage into 0%-allocated buckets.
 */
function rebalanceBucketsToAllocation(
  buckets: { cashMan: number; krStockMan: number; usStockMan: number; highRiskMan: number },
  allocation: PortfolioAllocation,
): void {
  const totalLiquid = cleanMan(
    buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
  );
  if (totalLiquid <= 0) return;

  const next = apportionInteger(
    totalLiquid,
    LIQUID_BUCKET_KEYS.map((key) => ({ key, weight: allocation[BUCKET_ALLOC_KEY[key]] })),
  );
  buckets.cashMan = next.cashMan;
  buckets.krStockMan = next.krStockMan;
  buckets.usStockMan = next.usStockMan;
  buckets.highRiskMan = next.highRiskMan;
}

/**
 * Directs new investable cashflow into underweight target buckets first (cashflow rebalancing)
 * while strictly keeping 0%-allocated buckets untouched and conserving exact integer sum.
 */
function depositAlignedWithAllocation(
  buckets: { cashMan: number; krStockMan: number; usStockMan: number; highRiskMan: number },
  amount: number,
  allocation: PortfolioAllocation,
): void {
  const deposit = Math.max(0, cleanMan(amount));
  if (deposit <= 0) return;

  const totalAfter = cleanMan(
    buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan + deposit,
  );
  const deficitWeights = LIQUID_BUCKET_KEYS.map((key) => {
    const pct = allocation[BUCKET_ALLOC_KEY[key]];
    if (pct <= 0) return { key, weight: 0 };
    const desired = (totalAfter * pct) / 100;
    return { key, weight: Math.max(0, desired - buckets[key]) };
  });
  const totalDeficit = deficitWeights.reduce((acc, w) => acc + w.weight, 0);
  const weights =
    totalDeficit > 0
      ? deficitWeights
      : LIQUID_BUCKET_KEYS.map((key) => ({ key, weight: allocation[BUCKET_ALLOC_KEY[key]] }));

  const adds = apportionInteger(deposit, weights);
  for (const key of LIQUID_BUCKET_KEYS) {
    buckets[key] = cleanMan(buckets[key] + adds[key]);
  }
}

/**
 * Withdraws annual living/deficit drawdowns from overweight buckets relative to target allocation
 * first so long-horizon drawdowns do not drain cash to 0% while leaving volatile risk assets at 90%+.
 */
function withdrawAlignedWithAllocation(
  buckets: { cashMan: number; krStockMan: number; usStockMan: number; highRiskMan: number },
  amountNeeded: number,
  allocation: PortfolioAllocation,
): { remainingShortfall: number } {
  const need = Math.max(0, cleanMan(amountNeeded));
  if (need <= 0) return { remainingShortfall: 0 };

  const totalLiquid = cleanMan(
    buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan,
  );
  if (totalLiquid <= need) {
    buckets.cashMan = 0;
    buckets.krStockMan = 0;
    buckets.usStockMan = 0;
    buckets.highRiskMan = 0;
    return { remainingShortfall: cleanMan(need - totalLiquid) };
  }

  const totalAfter = cleanMan(totalLiquid - need);
  const excessWeights = LIQUID_BUCKET_KEYS.map((key) => {
    const pct = allocation[BUCKET_ALLOC_KEY[key]];
    const desired = (totalAfter * pct) / 100;
    return { key, weight: Math.max(0, buckets[key] - desired), cap: buckets[key] };
  });
  const totalExcess = excessWeights.reduce((acc, w) => acc + w.weight, 0);
  const weights =
    totalExcess > 0
      ? excessWeights
      : LIQUID_BUCKET_KEYS.map((key) => ({ key, weight: buckets[key], cap: buckets[key] }));

  const cuts = apportionInteger(need, weights);
  let withdrawn = 0;
  for (const key of LIQUID_BUCKET_KEYS) {
    const take = Math.min(buckets[key], cuts[key]);
    buckets[key] = cleanMan(buckets[key] - take);
    withdrawn = cleanMan(withdrawn + take);
  }
  if (withdrawn < need) {
    return withdrawFromFinancialAssets(buckets, cleanMan(need - withdrawn));
  }
  return { remainingShortfall: 0 };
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
  const buckets = {
    cashMan: state.cashMan,
    krStockMan: state.krStockMan,
    usStockMan: state.usStockMan,
    highRiskMan: state.highRiskMan,
  };
  rebalanceBucketsToAllocation(buckets, allocation);

  return {
    ...state,
    allocation,
    ...buckets,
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
  const isRetiredCashOnly =
    (state.age >= 60 || state.career === 'retired') && state.annualIncomeMan <= 0;
  const requiredDownMan = isRetiredCashOnly ? priceMan : cleanMan(priceMan * 0.35);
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
  const dsrAffordable = isRetiredCashOnly
    ? state.otherDebtMan === 0 && liquidAssetsMan >= cleanMan(priceMan * 1.15)
    : state.annualIncomeMan > 0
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

  const netWorthBefore = computeNetWorthMan(state);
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

  const creditAdjustPct = deriveLifeStatusProfile(state).mortgageRateAdjustPct;
  const effectiveMortgageRatePct = Number(
    clamp(state.currentMarket.loanRatePct + creditAdjustPct, 1.5, 18.0).toFixed(2),
  );

  const regionShort = REGION_META[state.currentRegion].shortLabel;
  const priceLabel = formatKrwMan(check.priceMan, { compact: true });
  const priceBand = priceLabel.endsWith('만') ? `${priceLabel} 원대` : `${priceLabel}대`;
  const outcomeText = `${regionShort} 자가를 ${priceBand}에 매수했습니다.`;
  const milestoneTag = `${regionShort} 내 집 마련`;
  const rippleLabel = `${regionShort} ${priceBand} 내 집 매수`;
  const zeroStats: LifeStats = { career: 0, literacy: 0, happiness: 0, health: 0 };

  const nextBase: LifeSimState = {
    ...state,
    ...buckets,
    housing: 'owner',
    homeValueMan: check.priceMan,
    mortgageDebtMan,
    mortgageRatePct: effectiveMortgageRatePct,
    flags,
  };
  const netWorthAfter = computeNetWorthMan(nextBase);
  const choiceNetWorthDeltaMan = cleanMan(netWorthAfter - netWorthBefore);

  const nextLedger = recordLedgerStep({
    prevLedger: state.ledger,
    age: state.age,
    year: state.year,
    eventCategory: 'market',
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    incomeDeltaMan: 0,
    livingCostDeltaMan: 0,
    statDeltas: zeroStats,
    rippleLabel,
  });

  const lastTransition = buildTurnTransitionSummary({
    fromAge: state.age,
    toAge: state.age,
    fromYear: state.year,
    toYear: state.year,
    yearsElapsed: 0,
    choiceLabel: `${regionShort} 자가 매수`,
    outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    incomeDeltaMan: 0,
    livingCostDeltaMan: 0,
    statDeltas: zeroStats,
  });

  const entry: ChronicleEntry = {
    age: state.age,
    year: state.year,
    eventId: 'quick_buy_home',
    eventTitle: '내 집 마련',
    choiceLabel: `${regionShort} 자가 매수`,
    outcomeText,
    netWorthMan: netWorthAfter,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    yearsElapsed: 0,
    isMilestone: true,
    milestoneTag,
    rippleLabel,
    statDeltas: zeroStats,
  };

  const feedEntry: LifeFeedEntry = {
    id: `quick_buy_home_${state.age}_${state.chronicle.length + 1}`,
    age: state.age,
    year: state.year,
    kind: 'action',
    title: '내 집 마련',
    text: outcomeText,
    tone: 'positive',
  };

  return withUpdatedSnapshots({
    ...nextBase,
    habitTraces: accumulateHabitFromHubAction(state.habitTraces, 'assets_buy_home'),
    lowestNetWorthMan: Math.min(state.lowestNetWorthMan, netWorthAfter),
    lastStatDeltas: zeroStats,
    lastFeedback: outcomeText,
    lastTransition,
    ledger: nextLedger,
    chronicle: [entry, ...state.chronicle],
    lifeFeed: prependLifeFeed(state.lifeFeed, [feedEntry]),
    netWorthHistory: syncCurrentAgeHistoryPoint(state.netWorthHistory, nextBase, milestoneTag),
  });
}

export function quickSellHome(state: LifeSimState): LifeSimState {
  if (state.phase !== 'playing' || state.housing !== 'owner' || state.homeValueMan <= 0) {
    return state;
  }
  const netWorthBefore = computeNetWorthMan(state);
  const saleProceeds = cleanMan(state.homeValueMan * 0.97); // ~3% brokerage/tax friction
  const netEquity = saleProceeds - state.mortgageDebtMan;
  const cashMan = netEquity >= 0 ? cleanMan(state.cashMan + netEquity) : state.cashMan;
  const otherDebtMan =
    netEquity < 0 ? cleanMan(state.otherDebtMan + Math.abs(netEquity)) : state.otherDebtMan;

  const flags = state.flags.includes('home_sold_once')
    ? state.flags
    : [...state.flags, 'home_sold_once'];

  const isUnderwater = netEquity < 0;
  const hasMortgage = state.mortgageDebtMan > 0;
  const shortfallLabel = isUnderwater ? formatKrwMan(Math.abs(netEquity), { compact: true }) : '';
  const outcomeText = isUnderwater
    ? `보유 주택을 매도해 대출 일부를 상환하고 남은 차액 ${withParticle(shortfallLabel, 'eulReul')} 부채로 넘겼습니다.`
    : !hasMortgage
      ? '보유 주택을 매도해 전세로 옮기고 현금으로 전환했습니다.'
      : netEquity > 0
        ? '보유 주택을 매도해 주택 대출을 정리하고 남은 금액을 현금으로 전환했습니다.'
        : '보유 주택을 매도해 주택 대출을 모두 정리하고 전세로 옮겼습니다.';
  const rippleLabel = isUnderwater
    ? `보유 주택 매도 뒤 남은 대출 차액 ${shortfallLabel} 정리`
    : !hasMortgage
      ? '보유 주택을 매도해 현금을 확보함'
      : netEquity > 0
        ? '보유 주택을 매도해 주택 대출을 정리하고 현금을 확보함'
        : '보유 주택을 매도해 주택 대출을 정리함';
  const zeroStats: LifeStats = { career: 0, literacy: 0, happiness: 0, health: 0 };

  const nextBase: LifeSimState = {
    ...state,
    housing: 'jeonse',
    homeValueMan: 0,
    mortgageDebtMan: 0,
    reverseMortgageActive: false,
    cashMan,
    otherDebtMan,
    flags,
  };
  const netWorthAfter = computeNetWorthMan(nextBase);
  const choiceNetWorthDeltaMan = cleanMan(netWorthAfter - netWorthBefore);

  const nextLedger = recordLedgerStep({
    prevLedger: state.ledger,
    age: state.age,
    year: state.year,
    eventCategory: 'market',
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    incomeDeltaMan: 0,
    livingCostDeltaMan: 0,
    statDeltas: zeroStats,
    rippleLabel,
  });

  const lastTransition = buildTurnTransitionSummary({
    fromAge: state.age,
    toAge: state.age,
    fromYear: state.year,
    toYear: state.year,
    yearsElapsed: 0,
    choiceLabel: '보유 주택 매도',
    outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    incomeDeltaMan: 0,
    livingCostDeltaMan: 0,
    statDeltas: zeroStats,
  });

  const entry: ChronicleEntry = {
    age: state.age,
    year: state.year,
    eventId: 'quick_sell_home',
    eventTitle: '주택 매도',
    choiceLabel: '보유 주택 매도',
    outcomeText,
    netWorthMan: netWorthAfter,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    yearsElapsed: 0,
    isMilestone: false,
    rippleLabel,
    statDeltas: zeroStats,
  };

  const feedEntry: LifeFeedEntry = {
    id: `quick_sell_home_${state.age}_${state.chronicle.length + 1}`,
    age: state.age,
    year: state.year,
    kind: 'action',
    title: '주택 매도',
    text: outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan !== 0 ? choiceNetWorthDeltaMan : undefined,
    tone: isUnderwater ? 'negative' : 'neutral',
  };

  return withUpdatedSnapshots({
    ...nextBase,
    habitTraces: accumulateHabitFromHubAction(state.habitTraces, 'assets_sell_home'),
    lowestNetWorthMan: Math.min(state.lowestNetWorthMan, netWorthAfter),
    lastStatDeltas: zeroStats,
    lastFeedback: outcomeText,
    lastTransition,
    ledger: nextLedger,
    chronicle: [entry, ...state.chronicle],
    lifeFeed: prependLifeFeed(state.lifeFeed, [feedEntry]),
    netWorthHistory: syncCurrentAgeHistoryPoint(state.netWorthHistory, nextBase),
  });
}

function applyChoiceEffect(
  state: LifeSimState,
  effect: EventChoiceEffect,
  eventCategory: LifeEventDefinition['category'],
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

  // Handle home sale first if upgrade event does sellHome + buyHome, or if switching housing away from owner
  const shouldSellExistingHome =
    effect.sellHome ||
    (effect.setHousing !== undefined && effect.setHousing !== 'owner' && !effect.buyHome);
  const soldExistingHome = Boolean(shouldSellExistingHome && homeValueMan > 0);
  if (soldExistingHome) {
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
    const targetLtv = clamp(effect.buyHome.ltvRatio ?? 0.55, 0, 0.8);
    const liquidBefore =
      buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan;
    // Non-yeonkkeul home purchases respect realistic Korean DSR (living essentials + existing debt)
    // instead of issuing unaffordable mortgages that trap conservative households in chronic deficits
    let priceMan = rawPriceMan;
    if (!effect.buyHome.isYeonkkeul && targetLtv > 0) {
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
    const reserveCash =
      targetLtv === 0 ? 0 : !effect.buyHome.isYeonkkeul && liquidBefore >= 1800 ? 350 : 0;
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
    const creditAdjustPct = deriveLifeStatusProfile(state).mortgageRateAdjustPct;
    mortgageRatePct = Number(
      clamp(state.currentMarket.loanRatePct + creditAdjustPct, 1.5, 18.0).toFixed(2),
    );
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

  // Court-approved debt write-down / restructuring (legitimately reduces debt without cash outflow)
  if (effect.debtForgiveMan && effect.debtForgiveMan > 0) {
    let forgive = cleanMan(effect.debtForgiveMan);
    const forgiveOther = Math.min(otherDebtMan, forgive);
    otherDebtMan = cleanMan(otherDebtMan - forgiveOther);
    forgive = cleanMan(forgive - forgiveOther);
    if (forgive > 0 && mortgageDebtMan > 0) {
      const forgiveMort = Math.min(mortgageDebtMan, forgive);
      mortgageDebtMan = cleanMan(mortgageDebtMan - forgiveMort);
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
  if (effect.incomeMultiplier !== undefined) {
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

  // Allocation update (for adults, immediately rebalances existing liquid buckets into the chosen target)
  if (effect.setAllocation) {
    allocation = normalizeAllocation(effect.setAllocation, allocation);
    if (state.age >= 20) {
      rebalanceBucketsToAllocation(buckets, allocation);
    }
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

  // Senior pension, reverse mortgage, far-future bio augmentation & adaptive investment depth
  const annualPensionMan = Math.max(
    0,
    cleanMan(state.annualPensionMan + (effect.pensionDeltaMan ?? 0)),
  );
  const bioAugmentLevel = clamp(
    state.bioAugmentLevel + (effect.bioAugmentDelta ?? 0),
    0,
    3,
  );
  const bioMaintenanceCostMan = Math.max(
    0,
    cleanMan(state.bioMaintenanceCostMan + (effect.bioMaintenanceDeltaMan ?? 0)),
  );
  const reverseMortgageActive =
    housing === 'owner' &&
    homeValueMan > 0 &&
    ((!soldExistingHome && state.reverseMortgageActive) || Boolean(effect.enableReverseMortgage));

  let investDepthDelta = effect.investDepthDelta;
  if (investDepthDelta === undefined) {
    if (state.age < 10) {
      investDepthDelta = 0;
    } else if (
      (effect.krStockDeltaMan ?? 0) > 0 ||
      (effect.usStockDeltaMan ?? 0) > 0 ||
      (effect.highRiskDeltaMan ?? 0) > 0 ||
      effect.setCareer === 'fulltime_trader'
    ) {
      investDepthDelta = 5;
    } else if (
      eventCategory === 'market' &&
      ((effect.statsDelta?.literacy ?? 0) >= 3 ||
        (effect.setAllocation &&
          (effect.setAllocation.krStockPct ?? 0) +
            (effect.setAllocation.usStockPct ?? 0) +
            (effect.setAllocation.highRiskPct ?? 0) >=
            55))
    ) {
      investDepthDelta = 4;
    } else if ((effect.statsDelta?.literacy ?? 0) >= 5) {
      investDepthDelta = 3;
    } else if (eventCategory === 'life' && (effect.statsDelta?.happiness ?? 0) >= 4) {
      investDepthDelta = -1;
    } else {
      investDepthDelta = 0;
    }
  }
  const investDepth = clamp(cleanMan(state.investDepth + investDepthDelta), 0, 100);

  // Age 7 student transition & Age 25 adult first-job safety fallback
  if (state.age >= 7 && career === 'infant') {
    career = 'student';
    careerTitle = CAREER_LABELS.student;
  }
  if (state.age >= 25 && (career === 'student' || career === 'infant')) {
    career = 'sme_office';
    careerTitle = CAREER_LABELS.sme_office;
    annualIncomeMan = Math.max(annualIncomeMan, cleanMan(3300 + nextStats.career * 14));
  }

  const nextFlagsList = [...flagSet];
  const updatedRelationships = syncRelationshipsWithState({
    relationships: applyRelationshipDeltas(
      state.relationships ?? [],
      effect.relationshipDeltas,
      state.age,
      nextFlagsList,
    ),
    age: state.age,
    career,
    flags: nextFlagsList,
  });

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
      annualPensionMan,
      bioAugmentLevel,
      bioMaintenanceCostMan,
      reverseMortgageActive,
      investDepth,
      allocation,
      stats: nextStats,
      lastStatDeltas: statDeltas,
      flags: nextFlagsList,
      relationships: updatedRelationships,
      scheduledEvents,
      activeArcIds,
      scamsDodged: state.scamsDodged + (effect.incrementScamsDodged ?? 0),
      childhoodHabits,
    },
    statDeltas,
  };
}

/**
 * Settles exactly one calendar year of real market returns, income/pension/living costs,
 * housing/debt amortization, aging drift, and non-fatal bankruptcy rehab trigger.
 */
function settleOneCalendarYear(
  curState: LifeSimState,
  market: YearlyMarketData,
): {
  nextState: LifeSimState;
  marketCompoundDeltaMan: number;
  netWorthMan: number;
  financialAssetsMan: number;
  homeEquityMan: number;
} {
  const buckets = {
    cashMan: curState.cashMan,
    krStockMan: curState.krStockMan,
    usStockMan: curState.usStockMan,
    highRiskMan: curState.highRiskMan,
  };
  let homeValueMan = curState.homeValueMan;
  let mortgageDebtMan = curState.mortgageDebtMan;
  let otherDebtMan = curState.otherDebtMan;
  let annualIncomeMan = curState.annualIncomeMan;
  let annualPensionMan = curState.annualPensionMan;
  let bioMaintenanceCostMan = curState.bioMaintenanceCostMan;
  let mortgageRatePct = curState.mortgageRatePct;
  let career = curState.career;
  let careerTitle = curState.careerTitle;
  const nextStats = { ...curState.stats };
  let homeOwnedYears = curState.homeOwnedYears;
  const nextFlags = [...curState.flags];
  let pendingBankruptcyRehab = curState.pendingBankruptcyRehab;

  // Age 19 -> 20 adult transition: realistic parental support or student tuition debt (fires once)
  if (curState.age === 19 && !nextFlags.includes('age19_settled')) {
    nextFlags.push('age19_settled');
    const support = BIRTH_TIER_META[curState.profile.birthTier].age20SupportMan;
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
    if (!isVocational && !avoidedLoan && curState.profile.birthTier === 'lower') {
      const addDebt = alreadyTookLoan ? 350 : workedSelfSupport ? 750 : 1200;
      otherDebtMan = cleanMan(otherDebtMan + addDebt);
      if (!nextFlags.includes('student_loan')) nextFlags.push('student_loan');
    } else if (!isVocational && !avoidedLoan && curState.profile.birthTier === 'bottom10') {
      const addDebt = alreadyTookLoan ? 750 : workedSelfSupport ? 1150 : 1750;
      otherDebtMan = cleanMan(otherDebtMan + addDebt);
      if (!nextFlags.includes('student_loan')) nextFlags.push('student_loan');
    }
  }

  // Age 60 pension initialization: guarantees base national pension is never cancelled by small
  // pre-60 personal pension add-ons, and always credits the pension_disciplined habit bonus once.
  const pensionInit = applySeniorPensionInitialization({
    age: curState.age,
    year: market.year,
    career,
    birthTier: curState.profile.birthTier,
    annualPensionMan,
    flags: nextFlags,
  });
  annualPensionMan = pensionInit.annualPensionMan;
  nextFlags.length = 0;
  nextFlags.push(...pensionInit.flags);

  // True real purchasing-power market return rates (subtracting inflation & realistic retail fee/tax friction)
  const effectiveInflation = clamp(market.inflationPct, 0.5, 13.5);
  const cashRealPct = clamp(market.depositRatePct * 0.846 - effectiveInflation, -3.8, 3.8);
  const krRealPct = clamp(market.kospiPct - effectiveInflation - 0.95, -55, 58);
  const usRealPct = clamp(market.usStockKrwPct - effectiveInflation - 1.3, -45, 48);
  const highRiskRealPct = clamp(market.highRiskPct - effectiveInflation - 2.0, -75, 85);
  const regionHousingTilt =
    curState.currentRegion === 'seoul_gangnam'
      ? 0.7
      : curState.currentRegion === 'seoul_other'
        ? 0.4
        : curState.currentRegion === 'rural_town'
          ? -0.5
          : 0;
  const housingRealPct = clamp(
    market.housingPct - effectiveInflation * 0.84 + regionHousingTilt - 0.25,
    -15,
    14,
  );

  const assetsBeforeReturns =
    buckets.cashMan +
    buckets.krStockMan +
    buckets.usStockMan +
    buckets.highRiskMan +
    homeValueMan;

  buckets.cashMan = Math.max(0, cleanMan(buckets.cashMan * (1 + cashRealPct / 100)));
  buckets.krStockMan = Math.max(0, cleanMan(buckets.krStockMan * (1 + krRealPct / 100)));
  buckets.usStockMan = Math.max(0, cleanMan(buckets.usStockMan * (1 + usRealPct / 100)));
  buckets.highRiskMan = Math.max(0, cleanMan(buckets.highRiskMan * (1 + highRiskRealPct / 100)));

  const creditAdjustPct = deriveLifeStatusProfile(curState).mortgageRateAdjustPct;

  if (curState.housing === 'owner' && homeValueMan > 0) {
    homeValueMan = Math.max(5000, cleanMan(homeValueMan * (1 + housingRealPct / 100)));
    homeOwnedYears += 1;
    const targetLoanRatePct = clamp(market.loanRatePct + creditAdjustPct, 1.5, 18.0);
    mortgageRatePct = Number((mortgageRatePct * 0.55 + targetLoanRatePct * 0.45).toFixed(2));
  }

  const assetsAfterReturns =
    buckets.cashMan +
    buckets.krStockMan +
    buckets.usStockMan +
    buckets.highRiskMan +
    homeValueMan;
  const marketCompoundDeltaMan = cleanMan(assetsAfterReturns - assetsBeforeReturns);

  if (curState.age < 10) {
    // Early childhood (0..9): tiny piggy-bank / family gift growth
    const earlyGift =
      curState.profile.birthTier === 'top5'
        ? 14
        : curState.profile.birthTier === 'upper'
          ? 8
          : curState.profile.birthTier === 'middle'
            ? 4
            : 2;
    buckets.cashMan = cleanMan(buckets.cashMan + earlyGift);
  } else if (curState.age < 20) {
    // Youth (10..19): small yearly pocket money accumulation
    const pocketSave =
      curState.profile.birthTier === 'top5'
        ? 45
        : curState.profile.birthTier === 'upper'
          ? 28
          : curState.profile.birthTier === 'middle'
            ? 15
            : 8;
    buckets.cashMan = cleanMan(buckets.cashMan + pocketSave);
  } else if (curState.age < 60) {
    // Adult cashflow settlement (20..59)
    const regionMeta = REGION_META[curState.currentRegion];

    if (
      annualIncomeMan > 0 &&
      career !== 'student' &&
      career !== 'infant' &&
      career !== 'fulltime_trader' &&
      career !== 'retired'
    ) {
      const careerBoost = (nextStats.career - 52) * 0.00018;
      const ageGrowth =
        curState.age < 41 ? 0.0045 + careerBoost : curState.age < 50 ? -0.002 : -0.027;
      annualIncomeMan = clamp(cleanMan(annualIncomeMan * (1 + ageGrowth)), 1800, 17000);
    }

    let housingCost = 0;
    let mortgagePrincipalPay = 0;
    const isSingleHousehold =
      !nextFlags.includes('married') && !nextFlags.includes('has_child');

    if (curState.housing === 'monthly_rent') {
      housingCost =
        career === 'student'
          ? cleanMan(regionMeta.rentAnnualMan * 0.36)
          : isSingleHousehold
            ? cleanMan(regionMeta.rentAnnualMan * 0.78)
            : regionMeta.rentAnnualMan;
    } else if (curState.housing === 'jeonse') {
      housingCost = cleanMan(
        regionMeta.jeonseDepositMan *
          (Math.max(2.0, market.loanRatePct) / 100) *
          (career === 'student' ? 0.3 : isSingleHousehold ? 0.33 : 0.45),
      );
    } else if (curState.housing === 'owner') {
      const realMortgageRatePct = clamp(mortgageRatePct - effectiveInflation * 0.55, 1.5, 6.8);
      const interest = cleanMan(mortgageDebtMan * (realMortgageRatePct / 100));
      mortgagePrincipalPay =
        mortgageDebtMan > 0
          ? Math.min(mortgageDebtMan, Math.max(400, cleanMan(mortgageDebtMan * 0.034)))
          : 0;
      const upkeepTax = cleanMan(homeValueMan * 0.0075);
      housingCost = interest + mortgagePrincipalPay + upkeepTax;
    }

    const realOtherRatePct =
      career === 'student' && curState.age < 24 && otherDebtMan <= 3500
        ? clamp(market.loanRatePct * 0.4 - effectiveInflation * 0.5, 0.5, 2.5)
        : clamp(market.loanRatePct + 1.5 + creditAdjustPct - effectiveInflation * 0.5, 2.5, 11.5);
    const otherInterest = cleanMan(otherDebtMan * (realOtherRatePct / 100));

    const regionalBaseLiving = cleanMan(
      curState.annualLivingCostMan * regionMeta.livingCostMultiplier,
    );
    const effectiveBaseLiving =
      career === 'student'
        ? cleanMan(regionalBaseLiving * (curState.housing === 'parents' ? 0.22 : 0.28))
        : curState.housing === 'parents'
          ? cleanMan(regionalBaseLiving * 0.85)
          : isSingleHousehold &&
              (curState.housing === 'monthly_rent' || curState.housing === 'jeonse')
            ? cleanMan(regionalBaseLiving * 0.86)
            : regionalBaseLiving;

    const preSupportMargin = Math.max(
      0,
      annualIncomeMan - effectiveBaseLiving - housingCost - otherInterest,
    );
    const familySupportOutflow =
      curState.age >= 24 && career !== 'student' && career !== 'retired' && preSupportMargin > 0
        ? curState.profile.birthTier === 'bottom10'
          ? Math.min(preSupportMargin, cleanMan(Math.max(400, annualIncomeMan * 0.19)))
          : curState.profile.birthTier === 'lower'
            ? Math.min(preSupportMargin, cleanMan(Math.max(240, annualIncomeMan * 0.145)))
            : 0
        : 0;

    const netDiscretionary = Math.max(
      0,
      annualIncomeMan - effectiveBaseLiving - housingCost - otherInterest - familySupportOutflow,
    );
    const incomeLifestyleAdd = cleanMan(netDiscretionary * 0.735);
    const livingBase = effectiveBaseLiving + incomeLifestyleAdd;

    const totalOutflow = livingBase + familySupportOutflow + housingCost + otherInterest;
    const annualSurplus = annualIncomeMan - totalOutflow;

    if (mortgagePrincipalPay > 0) {
      mortgageDebtMan = Math.max(0, cleanMan(mortgageDebtMan - mortgagePrincipalPay));
    }

    if (annualSurplus >= 0) {
      let investable = annualSurplus;
      if (otherDebtMan > 0 && investable > 0) {
        const payOther = Math.min(otherDebtMan, cleanMan(investable * 0.5));
        otherDebtMan = cleanMan(otherDebtMan - payOther);
        investable = cleanMan(investable - payOther);
      }
      if (mortgageDebtMan > 0 && investable > 0) {
        const prepayShare = curState.age >= 44 ? 0.45 : 0.2;
        const payMort = Math.min(mortgageDebtMan, cleanMan(investable * prepayShare));
        mortgageDebtMan = cleanMan(mortgageDebtMan - payMort);
        investable = cleanMan(investable - payMort);
      }
      if (investable > 0) {
        depositAlignedWithAllocation(buckets, investable, curState.allocation);
      }
    } else {
      const { remainingShortfall } = withdrawAlignedWithAllocation(
        buckets,
        -annualSurplus,
        curState.allocation,
      );
      if (remainingShortfall > 0) {
        // After both personal rehab events are exhausted, court minimum-subsistence protection caps runaway spiral
        const rehabExhausted =
          curState.seenEventIds.includes('crisis_bankruptcy_rehab') &&
          curState.seenEventIds.includes('crisis_bankruptcy_rehab_2');
        const addedDebt = rehabExhausted ? Math.min(remainingShortfall, 900) : remainingShortfall;
        otherDebtMan = cleanMan(otherDebtMan + addedDebt);
      }
    }

    if (curState.age >= 36 && curState.age % 3 === 0 && nextStats.health > 32) {
      nextStats.health = clampStat(nextStats.health - 1);
    }
    if (
      curState.currentRegion === 'metro_suburb' &&
      curState.age % 2 === 0 &&
      career !== 'student' &&
      career !== 'fulltime_trader' &&
      career !== 'retired'
    ) {
      nextStats.health = clampStat(nextStats.health - 1);
    }
  } else {
    // Senior & Far-Future Longevity cashflow settlement (60..132)
    const regionMeta = REGION_META[curState.currentRegion];
    const autoRetireAge = curState.bioAugmentLevel >= 1 ? 85 : 72;
    if (career !== 'retired' && curState.age >= autoRetireAge) {
      career = 'retired';
      careerTitle = CAREER_LABELS.retired;
      annualIncomeMan = 0;
    } else if (career !== 'retired' && annualIncomeMan > 0) {
      annualIncomeMan = Math.max(1200, cleanMan(annualIncomeMan * 0.95));
    }

    const activeWage = career === 'retired' ? 0 : annualIncomeMan;
    const currentFinancialMan =
      buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan;
    // Korea Basic Pension (기초연금, 2014+) & prior senior welfare allowance (1998+) for low-asset retirees
    const basicPensionAdd =
      curState.age >= 65 &&
      market.year >= 2014 &&
      activeWage === 0 &&
      annualPensionMan < 1200 &&
      currentFinancialMan < 12000
        ? 380
        : curState.age >= 65 &&
            market.year >= 1998 &&
            activeWage === 0 &&
            annualPensionMan < 900 &&
            currentFinancialMan < 6000
          ? 240
          : 0;
    const maxReverseMortgageDebt = cleanMan(homeValueMan * 0.85);
    const reverseMortgageHeadroom = Math.max(0, maxReverseMortgageDebt - mortgageDebtMan);
    const reverseMortgagePayout =
      curState.reverseMortgageActive && reverseMortgageHeadroom > 0
        ? Math.min(reverseMortgageHeadroom, cleanMan(homeValueMan * 0.028))
        : 0;
    if (reverseMortgagePayout > 0) {
      mortgageDebtMan = cleanMan(mortgageDebtMan + reverseMortgagePayout);
    }
    // Korean statutory reverse mortgage (주택연금) is non-recourse: debt cannot exceed home value after a crash
    if (curState.reverseMortgageActive && mortgageDebtMan > homeValueMan) {
      mortgageDebtMan = homeValueMan;
    }

    const totalSeniorInflow =
      annualPensionMan + basicPensionAdd + activeWage + reverseMortgagePayout;

    let housingCost = 0;
    let mortgagePrincipalPay = 0;
    if (curState.housing === 'monthly_rent') {
      housingCost = cleanMan(regionMeta.rentAnnualMan * 0.72);
    } else if (curState.housing === 'jeonse') {
      housingCost = cleanMan(
        regionMeta.jeonseDepositMan * (Math.max(2.0, market.loanRatePct) / 100) * 0.32,
      );
    } else if (curState.housing === 'owner') {
      const upkeepTax = cleanMan(homeValueMan * 0.0075);
      if (curState.reverseMortgageActive) {
        housingCost = upkeepTax;
      } else {
        const realMortgageRatePct = clamp(mortgageRatePct - effectiveInflation * 0.55, 1.5, 6.8);
        const interest = cleanMan(mortgageDebtMan * (realMortgageRatePct / 100));
        mortgagePrincipalPay =
          mortgageDebtMan > 0
            ? Math.min(mortgageDebtMan, Math.max(300, cleanMan(mortgageDebtMan * 0.04)))
            : 0;
        housingCost = interest + mortgagePrincipalPay + upkeepTax;
      }
    }

    // Retirees holding high-interest unsecured debt alongside idle excess cash above a 1,500만 emergency buffer
    // retire expensive otherDebtMan before paying another year of deadweight interest.
    if (otherDebtMan > 0 && buckets.cashMan > 1500) {
      const idleDebtPay = Math.min(otherDebtMan, cleanMan(buckets.cashMan - 1500));
      buckets.cashMan = cleanMan(buckets.cashMan - idleDebtPay);
      otherDebtMan = cleanMan(otherDebtMan - idleDebtPay);
    }

    const realOtherRatePct = clamp(market.loanRatePct + 1.2 - effectiveInflation * 0.5, 2.5, 9.5);
    const otherInterest = cleanMan(otherDebtMan * (realOtherRatePct / 100));

    // Bio-augmentation maintenance cost escalates gently in extreme old age (95+)
    if (curState.bioAugmentLevel >= 1 && curState.age >= 95 && bioMaintenanceCostMan > 0) {
      bioMaintenanceCostMan = Math.min(18000, cleanMan(bioMaintenanceCostMan * 1.04));
    }

    const rawMedicalCareAdd =
      curState.age >= 80
        ? nextStats.health < 45
          ? 340
          : 150
        : nextStats.health < 40
          ? 200
          : 60;
    // Health insurance out-of-pocket cap (본인부담상한제) protects low-asset retirees from runaway medical bills
    const medicalCareAdd =
      currentFinancialMan < 3000 && activeWage === 0
        ? Math.min(rawMedicalCareAdd, 120)
        : rawMedicalCareAdd;
    const ageLivingFactor =
      curState.age >= 85 ? 0.66 : curState.age >= 75 ? 0.75 : 0.84;
    const liquidityTightenFactor =
      currentFinancialMan < 2500
        ? 0.72
        : currentFinancialMan < 6000
          ? 0.86
          : 1.0;
    const baseSeniorLiving = cleanMan(
      curState.annualLivingCostMan *
        regionMeta.livingCostMultiplier *
        ageLivingFactor *
        liquidityTightenFactor,
    );
    const seniorWealthLifestyleAdd =
      currentFinancialMan > 10000
        ? cleanMan(Math.min(14000, (currentFinancialMan - 10000) * 0.042))
        : 0;
    const totalOutflow =
      baseSeniorLiving +
      seniorWealthLifestyleAdd +
      medicalCareAdd +
      housingCost +
      otherInterest +
      bioMaintenanceCostMan;
    const seniorSurplus = totalSeniorInflow - totalOutflow;

    const unpaidIdx = nextFlags.indexOf('bio_maintenance_unpaid');
    const canClearUnpaidBio = curState.bioAugmentLevel === 0 || bioMaintenanceCostMan > 180;
    if (seniorSurplus >= 0) {
      if (mortgagePrincipalPay > 0) {
        mortgageDebtMan = Math.max(0, cleanMan(mortgageDebtMan - mortgagePrincipalPay));
      }
      if (unpaidIdx !== -1 && canClearUnpaidBio) nextFlags.splice(unpaidIdx, 1);
      if (curState.bioAugmentLevel >= 1 && bioMaintenanceCostMan === 0 && unpaidIdx === -1) {
        nextFlags.push('bio_maintenance_unpaid');
      }
      let investable = seniorSurplus;
      if (otherDebtMan > 0 && investable > 0) {
        const payOther = Math.min(otherDebtMan, cleanMan(investable * 0.6));
        otherDebtMan = cleanMan(otherDebtMan - payOther);
        investable = cleanMan(investable - payOther);
      }
      if (investable > 0) {
        depositAlignedWithAllocation(buckets, investable, curState.allocation);
      }
    } else {
      let { remainingShortfall } = withdrawAlignedWithAllocation(
        buckets,
        -seniorSurplus,
        curState.allocation,
      );
      // Only reduce mortgageDebtMan by the portion of mortgagePrincipalPay actually funded by income or liquid assets
      // (prevents underwater/cash-zero seniors from receiving free mortgage principal forgiveness).
      if (mortgagePrincipalPay > 0) {
        const paidPrincipal = Math.max(0, cleanMan(mortgagePrincipalPay - remainingShortfall));
        const unpaidPrincipal = cleanMan(mortgagePrincipalPay - paidPrincipal);
        if (paidPrincipal > 0) {
          mortgageDebtMan = Math.max(0, cleanMan(mortgageDebtMan - paidPrincipal));
        }
        if (unpaidPrincipal > 0) {
          remainingShortfall = Math.max(0, cleanMan(remainingShortfall - unpaidPrincipal));
        }
      }
      // Senior homeowners tap home equity up to 85% LTV (reverse mortgage / downsizing) so price dips don't create negative equity
      const maxTapDebt = cleanMan(homeValueMan * 0.85);
      if (remainingShortfall > 0 && curState.housing === 'owner' && maxTapDebt > mortgageDebtMan) {
        const equityTap = Math.min(remainingShortfall, cleanMan(maxTapDebt - mortgageDebtMan));
        mortgageDebtMan = cleanMan(mortgageDebtMan + equityTap);
        remainingShortfall = cleanMan(remainingShortfall - equityTap);
      }
      if (remainingShortfall > 0) {
        // Retirees with depleted assets are cushioned by basic pension, health-insurance cap, and public care
        // rather than receiving unrealistic multi-thousand-man unsecured bank loans at ages 80-100.
        if (bioMaintenanceCostMan > 0) {
          if (unpaidIdx === -1) {
            nextFlags.push('bio_maintenance_unpaid');
            bioMaintenanceCostMan = Math.min(bioMaintenanceCostMan, 180);
          } else {
            bioMaintenanceCostMan = 0;
          }
        } else if (curState.bioAugmentLevel >= 1 && unpaidIdx === -1) {
          nextFlags.push('bio_maintenance_unpaid');
        }
      } else if (unpaidIdx !== -1 && canClearUnpaidBio) {
        nextFlags.splice(unpaidIdx, 1);
      } else if (curState.bioAugmentLevel >= 1 && bioMaintenanceCostMan === 0 && unpaidIdx === -1) {
        nextFlags.push('bio_maintenance_unpaid');
      }
    }

    // Gentle biological aging health drift (softened by far-future bio augmentation)
    if (curState.age >= 100) {
      const drop = curState.bioAugmentLevel >= 2 ? 1 : 2;
      nextStats.health = Math.max(5, clampStat(nextStats.health - drop));
    } else if (curState.age >= 80 && curState.age % 2 === 0) {
      const drop = curState.bioAugmentLevel >= 1 ? 1 : 2;
      nextStats.health = Math.max(8, clampStat(nextStats.health - drop));
    } else if (
      curState.age >= 60 &&
      curState.age % (curState.bioAugmentLevel >= 1 ? 3 : 2) === 0
    ) {
      nextStats.health = Math.max(12, clampStat(nextStats.health - 1));
    }
  }

  const nextAge = curState.age + 1;
  const nextYear = curState.profile.birthYear + nextAge;
  if (nextAge >= 7 && career === 'infant') {
    career = 'student';
    careerTitle = CAREER_LABELS.student;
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

  // Non-fatal bankruptcy rehabilitation trigger (replaces abrupt bankruptcy game-over)
  if (
    netWorthMan <= BANKRUPTCY_NET_WORTH_MAN &&
    (!curState.seenEventIds.includes('crisis_bankruptcy_rehab') ||
      !curState.seenEventIds.includes('crisis_bankruptcy_rehab_2'))
  ) {
    pendingBankruptcyRehab = true;
  }

  const isCrashYear =
    market.regime === 'crash' ||
    market.year === 1929 ||
    market.year === 1950 ||
    market.year === 1997 ||
    market.year === 2000 ||
    market.year === 2008 ||
    market.year === 2022;
  const crashesSurvived =
    curState.age >= 20 && isCrashYear ? curState.crashesSurvived + 1 : curState.crashesSurvived;

  const nextState: LifeSimState = {
    ...curState,
    ...buckets,
    homeValueMan,
    mortgageDebtMan,
    mortgageRatePct,
    otherDebtMan,
    annualIncomeMan,
    annualPensionMan,
    bioMaintenanceCostMan,
    career,
    careerTitle,
    stats: nextStats,
    flags: nextFlags,
    age: nextAge,
    year: nextYear,
    lowestNetWorthMan: Math.min(curState.lowestNetWorthMan, netWorthMan),
    crashesSurvived,
    homeOwnedYears,
    pendingBankruptcyRehab,
  };

  return {
    nextState,
    marketCompoundDeltaMan,
    netWorthMan,
    financialAssetsMan,
    homeEquityMan,
  };
}

function getNextChildhoodTargetAge(
  state: LifeSimState,
  nextScenesDone: number,
): number {
  if (nextScenesDone >= 3) return 20;
  const unsignedSeed = state.profile.seed >>> 0;
  if (nextScenesDone === 1) {
    const birthYear = state.profile.birthYear;
    if (birthYear + 10 >= 1975) {
      return MODERN_SCENE2_AGES[unsignedSeed % MODERN_SCENE2_AGES.length]!;
    }
    if (birthYear >= 1955) {
      // 1955~1964 industrial-transition cohort spans 1965~1974 across ages 10..13 & 14..19
      return 10 + (unsignedSeed % 4);
    }
    return HISTORIC_SCENE2_AGES[unsignedSeed % HISTORIC_SCENE2_AGES.length]!;
  }
  const q = Math.floor(unsignedSeed / 20);
  if (
    state.age === 10 &&
    state.flags.includes('childhood_shareholder') &&
    state.profile.birthYear + 12 >= 1975 &&
    q % 4 === 1
  ) {
    return 11 + ((q >>> 2) % 2);
  }
  return 14 + ((q + 1) % 6);
}

function syncCurrentAgeHistoryPoint(
  history: readonly LifeSimState['netWorthHistory'][number][],
  state: LifeSimState,
  milestoneLabel?: string,
): LifeSimState['netWorthHistory'] {
  const netWorthMan = computeNetWorthMan(state);
  const financialAssetsMan = cleanMan(
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan,
  );
  const homeEquityMan = cleanMan(state.homeValueMan - state.mortgageDebtMan);
  const point = {
    age: state.age,
    year: state.year,
    netWorthMan,
    financialAssetsMan,
    homeEquityMan,
    baselineNetWorthMan: computeSameTierBaselineMan(state.profile.birthTier, state.age),
    regime: state.currentMarket.regime,
    milestoneLabel,
  };
  const next = [...history];
  const last = next[next.length - 1];
  if (last && last.age === state.age) {
    next[next.length - 1] = {
      ...point,
      milestoneLabel: milestoneLabel ?? last.milestoneLabel,
    };
  } else {
    next.push(point);
  }
  return next;
}

function buildAdvanceOutcomeText(
  fromAge: number,
  toAge: number,
  yearsElapsed: number,
  market: YearlyMarketData,
  marketCompoundDeltaMan: number,
  isRetired: boolean,
): string {
  const regimePhrase =
    market.regime === 'crash'
      ? '거친 하락장을 건너며'
      : market.regime === 'rate_shock'
        ? '높은 금리 압박 속에서'
        : market.regime === 'expansion'
          ? '활기찬 경기 흐름 속에서'
          : market.regime === 'correction'
            ? '조정 장세를 지나며'
            : '잔잔한 장세 속에서';
  const assetPhrase =
    marketCompoundDeltaMan >= 1500
      ? '보유 자산이 눈에 띄게 불어났습니다.'
      : marketCompoundDeltaMan <= -1500
        ? '보유 자산 가치가 제법 출렁였습니다.'
        : isRetired
          ? '노후 생활비와 자산을 차분히 정산했습니다.'
          : '저축과 일상을 차근차근 쌓아 올렸습니다.';
  return `${fromAge}세에서 ${toAge}세까지 ${yearsElapsed}년이 흘렀습니다. ${regimePhrase} ${assetPhrase}`;
}

/**
 * Resolves a childhood scene or an adult pop-in crossroad card in 1 click:
 * - Immediate terminal choices (`retirement_60`, `cyber_transcendence`, `triggerPassing`) end the life.
 * - Same-year chained crisis sub-steps (`chainNextEventId`) stay in `'event'` mode at age + 0.
 * - Childhood (`age < 20`): advances through 3 rapid formative scenes (0 -> ~10 -> ~17 -> 20 adult hub).
 * - Adulthood (`age >= 20`): resolves at age + 0 and returns cleanly to the active 4-axis Hub so the
 *   player can react to the event before advancing time.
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
  const netWorthBeforeChoice = computeNetWorthMan(state);
  const { nextState: afterChoiceRaw, statDeltas } = applyChoiceEffect(
    state,
    resolvedEffect,
    event.category,
  );
  const syncedRelAfterChoice = syncRelationshipsWithState({
    relationships: afterChoiceRaw.relationships,
    age: afterChoiceRaw.age,
    career: afterChoiceRaw.career,
    flags: afterChoiceRaw.flags,
    eventId: event.id,
    choiceId: choice.id,
  });
  const netWorthAfterChoice = computeNetWorthMan(afterChoiceRaw);
  const choiceNetWorthDeltaMan = cleanMan(netWorthAfterChoice - netWorthBeforeChoice);
  const nextHabitTraces = accumulateHabitFromEventChoice(state.habitTraces, {
    eventCategory: event.category,
    eventId: event.id,
    effect: resolvedEffect,
    statDeltas,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
  });
  const afterChoice: LifeSimState = {
    ...afterChoiceRaw,
    relationships: syncedRelAfterChoice,
    habitTraces: nextHabitTraces,
    turnCount: state.turnCount + 1,
    pendingBankruptcyRehab:
      event.id === 'crisis_bankruptcy_rehab' || event.id === 'crisis_bankruptcy_rehab_2'
        ? false
        : afterChoiceRaw.pendingBankruptcyRehab,
  };

  const incomeDeltaMan = cleanMan(afterChoice.annualIncomeMan - state.annualIncomeMan);
  const livingCostDeltaMan = cleanMan(
    afterChoice.annualLivingCostMan - state.annualLivingCostMan,
  );

  const resolvedEventTitle = resolveEventTitle(event, state, market);
  const resolvedChoiceLabel = resolveChoiceLabel(choice, state, market);
  const outcomeText =
    resolvedEffect.outcomeText ?? `${resolvedChoiceLabel} 선택을 마치고 기록을 남겼습니다.`;
  const seenEventIds = [...afterChoice.seenEventIds, event.id];

  const eventFeedEntry: LifeFeedEntry = {
    id: `ev_${event.id}_${afterChoice.age}_${afterChoice.turnCount}`,
    age: state.age,
    year: state.year,
    kind: resolvedEffect.milestoneTag ? 'milestone' : 'event',
    title: resolvedEventTitle,
    text: outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan !== 0 ? choiceNetWorthDeltaMan : undefined,
    tone:
      choiceNetWorthDeltaMan > 0
        ? 'positive'
        : choiceNetWorthDeltaMan < 0
          ? 'negative'
          : 'neutral',
  };

  // 1. Immediate explicit ending choices (60-year optional retirement, transcendence, or fatal mortality crisis outcome)
  let immediateEndReason: LifeEndReason | null = null;
  if (resolvedEffect.triggerOptionalRetirement60) {
    immediateEndReason = 'retirement_60';
  } else if (resolvedEffect.triggerCyberTranscendence) {
    immediateEndReason = 'cyber_transcendence';
  } else if (resolvedEffect.triggerPassing) {
    immediateEndReason = resolvedEffect.triggerPassing;
  }

  if (immediateEndReason) {
    const nextLedger = recordLedgerStep({
      prevLedger: afterChoice.ledger,
      age: afterChoice.age,
      year: afterChoice.year,
      eventCategory: event.category,
      choiceNetWorthDeltaMan,
      marketCompoundDeltaMan: 0,
      incomeDeltaMan,
      livingCostDeltaMan,
      statDeltas,
      rippleLabel: resolvedEffect.rippleLabel ?? resolvedEffect.milestoneTag,
    });
    const lastTransition = buildTurnTransitionSummary({
      fromAge: state.age,
      toAge: afterChoice.age,
      fromYear: state.year,
      toYear: afterChoice.year,
      yearsElapsed: 0,
      choiceLabel: resolvedChoiceLabel,
      outcomeText,
      netWorthDeltaMan: choiceNetWorthDeltaMan,
      choiceNetWorthDeltaMan,
      marketCompoundDeltaMan: 0,
      cashflowDeltaMan: 0,
      incomeDeltaMan,
      livingCostDeltaMan,
      statDeltas,
    });
    const entry: ChronicleEntry = {
      age: afterChoice.age,
      year: afterChoice.year,
      eventId: event.id,
      eventTitle: resolvedEventTitle,
      choiceLabel: resolvedChoiceLabel,
      outcomeText,
      netWorthMan: netWorthAfterChoice,
      netWorthDeltaMan: choiceNetWorthDeltaMan,
      choiceNetWorthDeltaMan,
      marketCompoundDeltaMan: 0,
      cashflowDeltaMan: 0,
      yearsElapsed: 0,
      isMilestone: true,
      milestoneTag: resolvedEffect.milestoneTag,
      rippleLabel: resolvedEffect.rippleLabel,
      statDeltas,
    };
    const finalHistory = syncCurrentAgeHistoryPoint(
      afterChoice.netWorthHistory,
      afterChoice,
      resolvedEffect.milestoneTag,
    );
    const finalState: LifeSimState = applyAppearanceAndSnapshots(
      {
        ...afterChoice,
        seenEventIds,
        lowestNetWorthMan: Math.min(afterChoice.lowestNetWorthMan, netWorthAfterChoice),
        lastFeedback: outcomeText,
        lastTransition,
        ledger: nextLedger,
        chronicle: [entry, ...afterChoice.chronicle],
        lifeFeed: prependLifeFeed(afterChoice.lifeFeed, [eventFeedEntry]),
        netWorthHistory: finalHistory,
        phase: 'ended',
        turnMode: 'event',
        currentEvent: null,
        endReason: immediateEndReason,
      },
      state.evolvedAppearance,
    ).state;
    return {
      ...finalState,
      result: activeResultBuilder(finalState, immediateEndReason),
    };
  }

  // 2. Same-year multi-step inflection chain (yearsElapsed = 0, no duplicate calendar settlement)
  if (resolvedEffect.chainNextEventId && !seenEventIds.includes(resolvedEffect.chainNextEventId)) {
    const activeEvents = getActiveLifeEvents();
    const chainedEv = activeEvents.find((ev) => ev.id === resolvedEffect.chainNextEventId);
    if (
      chainedEv &&
      (!chainedEv.condition || chainedEv.condition(afterChoice, market)) &&
      hasAtLeastThreeVisibleChoices(chainedEv, afterChoice, market)
    ) {
      const nextLedger = recordLedgerStep({
        prevLedger: afterChoice.ledger,
        age: afterChoice.age,
        year: afterChoice.year,
        eventCategory: event.category,
        choiceNetWorthDeltaMan,
        marketCompoundDeltaMan: 0,
        incomeDeltaMan,
        livingCostDeltaMan,
        statDeltas,
        rippleLabel: resolvedEffect.rippleLabel ?? resolvedEffect.milestoneTag,
      });
      const lastTransition = buildTurnTransitionSummary({
        fromAge: state.age,
        toAge: afterChoice.age,
        fromYear: state.year,
        toYear: afterChoice.year,
        yearsElapsed: 0,
        choiceLabel: resolvedChoiceLabel,
        outcomeText,
        netWorthDeltaMan: choiceNetWorthDeltaMan,
        choiceNetWorthDeltaMan,
        marketCompoundDeltaMan: 0,
        cashflowDeltaMan: 0,
        incomeDeltaMan,
        livingCostDeltaMan,
        statDeltas,
        isSameYearChain: true,
      });
      const entry: ChronicleEntry = {
        age: afterChoice.age,
        year: afterChoice.year,
        eventId: event.id,
        eventTitle: resolvedEventTitle,
        choiceLabel: resolvedChoiceLabel,
        outcomeText,
        netWorthMan: netWorthAfterChoice,
        netWorthDeltaMan: choiceNetWorthDeltaMan,
        choiceNetWorthDeltaMan,
        marketCompoundDeltaMan: 0,
        cashflowDeltaMan: 0,
        yearsElapsed: 0,
        isMilestone: Boolean(resolvedEffect.milestoneTag),
        milestoneTag: resolvedEffect.milestoneTag,
        rippleLabel: resolvedEffect.rippleLabel,
        statDeltas,
      };
      const updatedHistory = syncCurrentAgeHistoryPoint(
        afterChoice.netWorthHistory,
        afterChoice,
        resolvedEffect.milestoneTag,
      );
      const evoChain = applyAppearanceAndSnapshots(afterChoice, state.evolvedAppearance);
      const chainEntry: ChronicleEntry = evoChain.appearanceNote
        ? { ...entry, appearanceNote: evoChain.appearanceNote }
        : entry;
      const chainFeeds = evoChain.appearanceNote
        ? [eventFeedEntry, buildAppearanceFeedEntry(evoChain.state, evoChain.appearanceNote)]
        : [eventFeedEntry];
      return {
        ...evoChain.state,
        seenEventIds,
        lowestNetWorthMan: Math.min(afterChoice.lowestNetWorthMan, netWorthAfterChoice),
        lastFeedback: outcomeText,
        lastTransition,
        ledger: nextLedger,
        chronicle: [chainEntry, ...afterChoice.chronicle],
        lifeFeed: prependLifeFeed(afterChoice.lifeFeed, chainFeeds),
        netWorthHistory: updatedHistory,
        turnMode: state.turnMode === 'childhood_scene' ? 'childhood_scene' : 'event',
        currentEvent: chainedEv,
      };
    }
  }

  // 3. Adult pop-in crossroad resolved -> return cleanly to the Active 4-Axis Hub at current age
  if (state.age >= 20) {
    const pensionReady = applySeniorPensionInitialization({
      age: afterChoice.age,
      year: afterChoice.year,
      career: afterChoice.career,
      birthTier: afterChoice.profile.birthTier,
      annualPensionMan: afterChoice.annualPensionMan,
      flags: afterChoice.flags,
    });
    const afterChoiceReady: LifeSimState =
      pensionReady.annualPensionMan !== afterChoice.annualPensionMan ||
      pensionReady.flags.length !== afterChoice.flags.length
        ? {
            ...afterChoice,
            annualPensionMan: pensionReady.annualPensionMan,
            flags: pensionReady.flags,
          }
        : afterChoice;

    const nextLedger = recordLedgerStep({
      prevLedger: afterChoiceReady.ledger,
      age: afterChoiceReady.age,
      year: afterChoiceReady.year,
      eventCategory: event.category,
      choiceNetWorthDeltaMan,
      marketCompoundDeltaMan: 0,
      incomeDeltaMan,
      livingCostDeltaMan,
      statDeltas,
      rippleLabel: resolvedEffect.rippleLabel ?? resolvedEffect.milestoneTag,
    });
    const lastTransition = buildTurnTransitionSummary({
      fromAge: state.age,
      toAge: afterChoiceReady.age,
      fromYear: state.year,
      toYear: afterChoiceReady.year,
      yearsElapsed: 0,
      choiceLabel: resolvedChoiceLabel,
      outcomeText,
      netWorthDeltaMan: choiceNetWorthDeltaMan,
      choiceNetWorthDeltaMan,
      marketCompoundDeltaMan: 0,
      cashflowDeltaMan: 0,
      incomeDeltaMan,
      livingCostDeltaMan,
      statDeltas,
    });
    const evoAdult = applyAppearanceAndSnapshots(afterChoiceReady, state.evolvedAppearance);
    const adultReadyState = evoAdult.state;
    const entry: ChronicleEntry = {
      age: adultReadyState.age,
      year: adultReadyState.year,
      eventId: event.id,
      eventTitle: resolvedEventTitle,
      choiceLabel: resolvedChoiceLabel,
      outcomeText,
      netWorthMan: netWorthAfterChoice,
      netWorthDeltaMan: choiceNetWorthDeltaMan,
      choiceNetWorthDeltaMan,
      marketCompoundDeltaMan: 0,
      cashflowDeltaMan: 0,
      yearsElapsed: 0,
      isMilestone: Boolean(resolvedEffect.milestoneTag),
      milestoneTag: resolvedEffect.milestoneTag,
      rippleLabel: resolvedEffect.rippleLabel,
      ...(evoAdult.appearanceNote ? { appearanceNote: evoAdult.appearanceNote } : {}),
      statDeltas,
    };
    const scheduledEvents = adultReadyState.scheduledEvents.filter(
      (s) =>
        s.eventId !== event.id &&
        !seenEventIds.includes(s.eventId) &&
        s.maxAge >= adultReadyState.age,
    );
    const updatedHistory = syncCurrentAgeHistoryPoint(
      adultReadyState.netWorthHistory,
      adultReadyState,
      resolvedEffect.milestoneTag,
    );
    const adultFeedAdditions = evoAdult.appearanceNote
      ? [eventFeedEntry, buildAppearanceFeedEntry(adultReadyState, evoAdult.appearanceNote)]
      : [eventFeedEntry];
    return withUpdatedSnapshots({
      ...adultReadyState,
      seenEventIds,
      scheduledEvents,
      lowestNetWorthMan: Math.min(adultReadyState.lowestNetWorthMan, netWorthAfterChoice),
      lastFeedback: outcomeText,
      lastTransition,
      ledger: nextLedger,
      chronicle: [entry, ...adultReadyState.chronicle],
      lifeFeed: prependLifeFeed(adultReadyState.lifeFeed, adultFeedAdditions),
      netWorthHistory: updatedHistory,
      turnMode: 'hub',
      currentEvent: null,
      actionsRemaining: ACTIONS_PER_PERIOD,
      usedActionIdsThisPeriod: [],
      cyclesSinceLastEvent: 0,
    });
  }

  // 4. Childhood fast 3-scene progression (age 0 -> ~10..12 -> ~17..18 -> 20 Adult Hub)
  // Surviving a childhood mortality crisis preserves childhoodScenesDone so no formative scene is skipped.
  const nextScenesDone =
    state.turnMode === 'childhood_scene'
      ? state.childhoodScenesDone + 1
      : state.childhoodScenesDone;
  const targetAge = Math.max(afterChoice.age + 1, getNextChildhoodTargetAge(afterChoice, nextScenesDone));
  const yearsToTarget = Math.max(1, targetAge - afterChoice.age);

  let workingState: LifeSimState = {
    ...afterChoice,
    seenEventIds,
    childhoodScenesDone: nextScenesDone,
  };
  let workingMarket = market;
  let workingRng = afterChoice.rngState;
  const nextHistory = [...afterChoice.netWorthHistory];
  let totalMarketCompoundDeltaMan = 0;
  let yearsElapsed = 0;
  let endReason: LifeEndReason | null = null;
  let forcedMortalityCrisisEvent: LifeEventDefinition | null = null;
  const extraFeedEntries: LifeFeedEntry[] = [];
  let latestChildhoodAppearanceNote: string | undefined;

  for (let stepIdx = 0; stepIdx < yearsToTarget; stepIdx += 1) {
    const settled = settleOneCalendarYear(workingState, workingMarket);
    workingState = settled.nextState;
    totalMarketCompoundDeltaMan = cleanMan(
      totalMarketCompoundDeltaMan + settled.marketCompoundDeltaMan,
    );
    yearsElapsed += 1;

    const relStep = settleRelationshipsOneYear({
      relationships: workingState.relationships,
      age: workingState.age - 1,
      year: workingState.year - 1,
      flags: workingState.flags,
      rngState: workingRng,
    });
    workingRng = relStep.rngState;
    if (relStep.feedEntries.length > 0) extraFeedEntries.push(...relStep.feedEntries);
    workingState = {
      ...workingState,
      relationships: syncRelationshipsWithState({
        relationships: relStep.relationships,
        age: workingState.age,
        career: workingState.career,
        flags: workingState.flags,
      }),
    };

    nextHistory.push({
      age: workingState.age,
      year: workingState.year,
      netWorthMan: settled.netWorthMan,
      financialAssetsMan: settled.financialAssetsMan,
      homeEquityMan: settled.homeEquityMan,
      baselineNetWorthMan: computeSameTierBaselineMan(
        workingState.profile.birthTier,
        workingState.age,
      ),
      regime: workingMarket.regime,
      milestoneLabel: stepIdx === 0 ? resolvedEffect.milestoneTag : undefined,
    });

    const { market: nextMarket, nextRngState: rngAfterMarket } = resolveMarketYear(
      workingState.year,
      workingMarket.regime,
      workingRng,
    );
    workingMarket = nextMarket;
    workingRng = rngAfterMarket;
    workingState = {
      ...workingState,
      currentMarket: workingMarket,
      rngState: workingRng,
    };

    const evoStep = applyAppearanceAndSnapshots(workingState);
    workingState = evoStep.state;
    if (evoStep.appearanceNote) {
      latestChildhoodAppearanceNote = evoStep.appearanceNote;
    }

    const hasUnseenCrisis =
      workingState.age < 60 && hasAnyUnseenMortalityCrisis(workingState, workingMarket);
    const mortality = checkAnnualMortality(
      workingState,
      workingState.year,
      workingRng,
      hasUnseenCrisis,
    );
    workingRng = mortality.nextRngState;
    workingState = { ...workingState, rngState: workingRng };

    if (mortality.outcome === 'natural_passing' || mortality.outcome === 'health_passing') {
      endReason = mortality.outcome;
      break;
    }
    if (mortality.outcome === 'trigger_crisis_card') {
      const picked = findUnseenMortalityCrisis(workingState, workingMarket, workingRng);
      workingRng = picked.nextRngState;
      workingState = { ...workingState, rngState: workingRng };
      if (picked.event) {
        forcedMortalityCrisisEvent = picked.event;
        break;
      }
      if (workingState.stats.health <= 0) {
        endReason = 'health_passing';
        break;
      }
    }

    if (workingState.age >= 20) break;
  }

  const finalNetWorth = computeNetWorthMan(workingState);
  const totalTurnNetWorthDeltaMan = cleanMan(finalNetWorth - netWorthBeforeChoice);
  const totalCashflowDeltaMan = cleanMan(
    totalTurnNetWorthDeltaMan - choiceNetWorthDeltaMan - totalMarketCompoundDeltaMan,
  );

  const nextLedger = recordLedgerStep({
    prevLedger: afterChoice.ledger,
    age: state.age,
    year: state.year,
    eventCategory: event.category,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: totalMarketCompoundDeltaMan,
    incomeDeltaMan,
    livingCostDeltaMan,
    statDeltas,
    rippleLabel: resolvedEffect.rippleLabel ?? resolvedEffect.milestoneTag,
  });

  const lastTransition = buildTurnTransitionSummary({
    fromAge: state.age,
    toAge: workingState.age,
    fromYear: state.year,
    toYear: workingState.year,
    yearsElapsed,
    choiceLabel: resolvedChoiceLabel,
    outcomeText,
    netWorthDeltaMan: totalTurnNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: totalMarketCompoundDeltaMan,
    cashflowDeltaMan: totalCashflowDeltaMan,
    incomeDeltaMan,
    livingCostDeltaMan,
    statDeltas,
    isRetired: false,
    hasPension: false,
  });

  const entry: ChronicleEntry = {
    age: state.age,
    year: state.year,
    eventId: event.id,
    eventTitle: resolvedEventTitle,
    choiceLabel: resolvedChoiceLabel,
    outcomeText,
    netWorthMan: finalNetWorth,
    netWorthDeltaMan: totalTurnNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: totalMarketCompoundDeltaMan,
    cashflowDeltaMan: totalCashflowDeltaMan,
    yearsElapsed,
    isMilestone: Boolean(resolvedEffect.milestoneTag),
    milestoneTag: resolvedEffect.milestoneTag,
    rippleLabel: resolvedEffect.rippleLabel,
    ...(latestChildhoodAppearanceNote ? { appearanceNote: latestChildhoodAppearanceNote } : {}),
    statDeltas,
  };

  if (latestChildhoodAppearanceNote) {
    extraFeedEntries.push(buildAppearanceFeedEntry(workingState, latestChildhoodAppearanceNote));
  }

  const scheduledEvents = workingState.scheduledEvents.filter(
    (s) => s.eventId !== event.id && !seenEventIds.includes(s.eventId) && s.maxAge >= workingState.age,
  );

  const enteringAdulthood = !endReason && !forcedMortalityCrisisEvent && workingState.age >= 20;
  if (enteringAdulthood) {
    extraFeedEntries.unshift({
      id: `adult_start_${workingState.year}`,
      age: workingState.age,
      year: workingState.year,
      kind: 'milestone',
      title: '성인기 개막',
      text: `스무 살이 되어 ${workingState.profile.characterName}의 어른 삶이 열립니다. 이제 일, 자산, 인간관계, 도전을 직접 선택해 삶을 굴려 보세요.`,
      tone: 'positive',
    });
  }

  const settledState: LifeSimState = withUpdatedSnapshots({
    ...workingState,
    scheduledEvents,
    lastFeedback: outcomeText,
    lastTransition,
    ledger: nextLedger,
    chronicle: [entry, ...afterChoice.chronicle],
    lifeFeed: prependLifeFeed(afterChoice.lifeFeed, [...extraFeedEntries, eventFeedEntry]),
    netWorthHistory: nextHistory,
  });

  if (endReason) {
    const finalState: LifeSimState = withUpdatedSnapshots({
      ...settledState,
      phase: 'ended',
      turnMode: 'event',
      currentEvent: null,
      endReason,
    });
    return {
      ...finalState,
      result: activeResultBuilder(finalState, endReason),
    };
  }

  if (forcedMortalityCrisisEvent) {
    return {
      ...settledState,
      turnMode: 'event',
      currentEvent: forcedMortalityCrisisEvent,
    };
  }

  // Reached age 20 -> unlock the Active 4-Axis Life Hub!
  if (enteringAdulthood) {
    return {
      ...settledState,
      turnMode: 'hub',
      currentEvent: null,
      actionsRemaining: ACTIONS_PER_PERIOD,
      usedActionIdsThisPeriod: [],
      cyclesSinceLastEvent: 0,
    };
  }

  // Otherwise present next childhood scene (Scene 2 or Scene 3)
  const { event: nextEvent, nextRngState } = selectNextEvent(
    settledState,
    workingMarket,
    settledState.rngState,
  );

  return {
    ...settledState,
    rngState: nextRngState,
    turnMode: 'childhood_scene',
    currentEvent: nextEvent,
  };
}

/**
 * Executes one active player-chosen action in the Adult 4-Axis Hub (일 커리어, 자산 주거, 인간관계, 성장 도전).
 * Uses the exact double-entry applyChoiceEffect + cumulative ledger pipeline and decrements actionsRemaining.
 */
export function performHubAction(state: LifeSimState, actionId: string): LifeSimState {
  if (
    state.phase !== 'playing' ||
    state.turnMode !== 'hub' ||
    state.age < 20 ||
    state.actionsRemaining <= 0
  ) {
    return state;
  }

  const resolved = resolveHubAction(state, actionId, (eventId) =>
    canTriggerHubEvent(state, eventId),
  );
  if (!resolved) return state;

  const netWorthBefore = computeNetWorthMan(state);
  const { nextState: afterRaw, statDeltas } = applyChoiceEffect(
    { ...state, rngState: resolved.nextRngState },
    resolved.effect,
    resolved.eventCategory,
  );

  let nextRelationships = afterRaw.relationships;
  if (resolved.activateRelation) {
    nextRelationships = activateRelationshipMember(
      nextRelationships,
      resolved.activateRelation.id,
      afterRaw.age,
      resolved.activateRelation.initialCloseness,
      afterRaw.flags,
      resolved.activateRelation.roleLabel,
      resolved.activateRelation.name,
    );
  }
  nextRelationships = syncRelationshipsWithState({
    relationships: nextRelationships,
    age: afterRaw.age,
    career: afterRaw.career,
    flags: afterRaw.flags,
  });

  const netWorthAfter = computeNetWorthMan(afterRaw);
  const choiceNetWorthDeltaMan = cleanMan(netWorthAfter - netWorthBefore);
  const incomeDeltaMan = cleanMan(afterRaw.annualIncomeMan - state.annualIncomeMan);
  const livingCostDeltaMan = cleanMan(
    afterRaw.annualLivingCostMan - state.annualLivingCostMan,
  );
  const outcomeText =
    resolved.effect.outcomeText ?? `${resolved.actionLabel} 활동을 마쳤습니다.`;

  const nextLedger = recordLedgerStep({
    prevLedger: afterRaw.ledger,
    age: afterRaw.age,
    year: afterRaw.year,
    eventCategory: resolved.eventCategory,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    incomeDeltaMan,
    livingCostDeltaMan,
    statDeltas,
    rippleLabel: resolved.effect.rippleLabel ?? resolved.effect.milestoneTag,
  });

  const lastTransition = buildTurnTransitionSummary({
    fromAge: state.age,
    toAge: afterRaw.age,
    fromYear: state.year,
    toYear: afterRaw.year,
    yearsElapsed: 0,
    choiceLabel: resolved.actionLabel,
    outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    incomeDeltaMan,
    livingCostDeltaMan,
    statDeltas,
  });

  const entry: ChronicleEntry = {
    age: afterRaw.age,
    year: afterRaw.year,
    eventId: `hub_${actionId}`,
    eventTitle: resolved.feedTitle,
    choiceLabel: resolved.actionLabel,
    outcomeText,
    netWorthMan: netWorthAfter,
    netWorthDeltaMan: choiceNetWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan: 0,
    cashflowDeltaMan: 0,
    yearsElapsed: 0,
    isMilestone: Boolean(resolved.effect.milestoneTag),
    milestoneTag: resolved.effect.milestoneTag,
    rippleLabel: resolved.effect.rippleLabel,
    statDeltas,
  };

  const feedEntry: LifeFeedEntry = {
    id: `hub_${actionId}_${afterRaw.age}_${state.turnCount + 1}`,
    age: afterRaw.age,
    year: afterRaw.year,
    kind: resolved.axis === 'relations' ? 'relation' : 'action',
    title: resolved.feedTitle,
    text: outcomeText,
    netWorthDeltaMan: choiceNetWorthDeltaMan !== 0 ? choiceNetWorthDeltaMan : undefined,
    tone: resolved.feedTone,
  };

  const updatedHistory = syncCurrentAgeHistoryPoint(
    afterRaw.netWorthHistory,
    afterRaw,
    resolved.effect.milestoneTag,
  );

  const prevRecentHub = Array.isArray(state.recentHubActionIds) ? state.recentHubActionIds : [];
  const nextRecentHub = [
    actionId,
    ...prevRecentHub.filter((id) => id !== actionId),
  ].slice(0, 2);

  const hubBaseState: LifeSimState = {
    ...afterRaw,
    habitTraces: accumulateHabitFromHubAction(state.habitTraces, actionId),
    turnCount: state.turnCount + 1,
    actionsRemaining: Math.max(0, state.actionsRemaining - 1),
    usedActionIdsThisPeriod: [...state.usedActionIdsThisPeriod, actionId],
    recentHubActionIds: nextRecentHub,
    relationships: nextRelationships,
    lowestNetWorthMan: Math.min(afterRaw.lowestNetWorthMan, netWorthAfter),
    lastFeedback: outcomeText,
    lastTransition,
    ledger: nextLedger,
    netWorthHistory: updatedHistory,
    turnMode: 'hub',
    currentEvent: null,
  };
  const evoHub = applyAppearanceAndSnapshots(hubBaseState, state.evolvedAppearance);
  const hubChronicleEntry: ChronicleEntry = evoHub.appearanceNote
    ? { ...entry, appearanceNote: evoHub.appearanceNote }
    : entry;
  const hubFeedEntries = evoHub.appearanceNote
    ? [feedEntry, buildAppearanceFeedEntry(evoHub.state, evoHub.appearanceNote)]
    : [feedEntry];

  let nextState: LifeSimState = {
    ...evoHub.state,
    chronicle: [hubChronicleEntry, ...afterRaw.chronicle],
    lifeFeed: prependLifeFeed(afterRaw.lifeFeed, hubFeedEntries),
  };

  // Optional direct crossroad trigger (e.g. proposing marriage or igniting startup/arc from Hub)
  if (resolved.triggerEventId && canTriggerHubEvent(nextState, resolved.triggerEventId)) {
    const triggered = getActiveLifeEvents().find((ev) => ev.id === resolved.triggerEventId);
    if (triggered) {
      nextState = {
        ...nextState,
        turnMode: 'event',
        currentEvent: triggered,
        hubPeriodsCompleted: (state.hubPeriodsCompleted ?? 0) + 1,
        cyclesSinceLastEvent: 0,
      };
    }
  }

  return withUpdatedSnapshots(nextState);
}

/**
 * Advances adult time by 1~3 years (ages 20~49) or 4~5 years (ages 50+), settling every single
 * calendar year's real market returns, cashflows, housing, relationships, and mortality rolls.
 * Automatically stops early if a critical historical crisis, scheduled multi-chapter arc,
 * bankruptcy rehab, age-60 retirement crossroad, or mortality crisis occurs.
 */
export function advanceLifeYears(state: LifeSimState, requestedYears?: number): LifeSimState {
  if (state.phase !== 'playing' || state.turnMode !== 'hub' || state.age < 20) {
    return state;
  }

  const defaultStep = getDefaultTimeStepYears(state.age);
  const rawStep = requestedYears ?? defaultStep;
  const stepYears =
    state.age < 50 ? clamp(Math.round(rawStep), 1, 3) : clamp(Math.round(rawStep), 1, 5);

  const netWorthBefore = computeNetWorthMan(state);
  const statsBefore = { ...state.stats };
  const incomeBefore = state.annualIncomeMan;
  const livingBefore = state.annualLivingCostMan;

  let workingState: LifeSimState = { ...state };
  let workingMarket = state.currentMarket;
  let workingRng = state.rngState;
  const nextHistory = [...state.netWorthHistory];
  let totalMarketCompoundDeltaMan = 0;
  let yearsElapsed = 0;
  let endReason: LifeEndReason | null = null;
  let forcedMortalityCrisisEvent: LifeEventDefinition | null = null;
  let stoppedForCriticalEvent = false;
  const relationFeedEntries: LifeFeedEntry[] = [];
  let latestAdvanceAppearanceNote: string | undefined;

  for (let stepIdx = 0; stepIdx < stepYears; stepIdx += 1) {
    const settled = settleOneCalendarYear(workingState, workingMarket);
    workingState = settled.nextState;
    totalMarketCompoundDeltaMan = cleanMan(
      totalMarketCompoundDeltaMan + settled.marketCompoundDeltaMan,
    );
    yearsElapsed += 1;

    const relStep = settleRelationshipsOneYear({
      relationships: workingState.relationships,
      age: workingState.age - 1,
      year: workingState.year - 1,
      flags: workingState.flags,
      rngState: workingRng,
    });
    workingRng = relStep.rngState;
    if (relStep.feedEntries.length > 0) relationFeedEntries.push(...relStep.feedEntries);
    workingState = {
      ...workingState,
      relationships: syncRelationshipsWithState({
        relationships: relStep.relationships,
        age: workingState.age,
        career: workingState.career,
        flags: workingState.flags,
      }),
    };

    nextHistory.push({
      age: workingState.age,
      year: workingState.year,
      netWorthMan: settled.netWorthMan,
      financialAssetsMan: settled.financialAssetsMan,
      homeEquityMan: settled.homeEquityMan,
      baselineNetWorthMan: computeSameTierBaselineMan(
        workingState.profile.birthTier,
        workingState.age,
      ),
      regime: workingMarket.regime,
    });

    const { market: nextMarket, nextRngState: rngAfterMarket } = resolveMarketYear(
      workingState.year,
      workingMarket.regime,
      workingRng,
    );
    workingMarket = nextMarket;
    workingRng = rngAfterMarket;
    workingState = {
      ...workingState,
      currentMarket: workingMarket,
      rngState: workingRng,
    };

    const evoStep = applyAppearanceAndSnapshots(workingState);
    workingState = evoStep.state;
    if (evoStep.appearanceNote) {
      latestAdvanceAppearanceNote = evoStep.appearanceNote;
    }

    const hasUnseenCrisis =
      workingState.age < 60 && hasAnyUnseenMortalityCrisis(workingState, workingMarket);
    const mortality = checkAnnualMortality(
      workingState,
      workingState.year,
      workingRng,
      hasUnseenCrisis,
    );
    workingRng = mortality.nextRngState;
    workingState = { ...workingState, rngState: workingRng };

    if (mortality.outcome === 'natural_passing' || mortality.outcome === 'health_passing') {
      endReason = mortality.outcome;
      break;
    }
    if (mortality.outcome === 'trigger_crisis_card') {
      const picked = findUnseenMortalityCrisis(workingState, workingMarket, workingRng);
      workingRng = picked.nextRngState;
      workingState = { ...workingState, rngState: workingRng };
      if (picked.event) {
        forcedMortalityCrisisEvent = picked.event;
        break;
      }
      if (workingState.stats.health <= 0) {
        endReason = 'health_passing';
        break;
      }
    }

    if (workingState.age >= MAX_LIFESPAN_AGE) {
      endReason = 'natural_passing';
      break;
    }

    // Auto-stop early on critical years (bankruptcy rehab, scheduled arcs, era crises, age 60 retirement)
    if (workingState.pendingBankruptcyRehab || hasCriticalUnseenEventAt(workingState, workingMarket)) {
      stoppedForCriticalEvent = true;
      break;
    }
  }

  const finalNetWorth = computeNetWorthMan(workingState);
  const totalNetWorthDeltaMan = cleanMan(finalNetWorth - netWorthBefore);
  const cashflowDeltaMan = cleanMan(totalNetWorthDeltaMan - totalMarketCompoundDeltaMan);
  const statDeltas: LifeStats = {
    career: workingState.stats.career - statsBefore.career,
    literacy: workingState.stats.literacy - statsBefore.literacy,
    happiness: workingState.stats.happiness - statsBefore.happiness,
    health: workingState.stats.health - statsBefore.health,
  };
  const incomeDeltaMan = cleanMan(workingState.annualIncomeMan - incomeBefore);
  const livingCostDeltaMan = cleanMan(workingState.annualLivingCostMan - livingBefore);

  const isRetired =
    state.career === 'retired' || workingState.career === 'retired' || state.age >= 60;
  const outcomeText = buildAdvanceOutcomeText(
    state.age,
    workingState.age,
    yearsElapsed,
    workingMarket,
    totalMarketCompoundDeltaMan,
    isRetired,
  );
  const choiceLabel = `${yearsElapsed}년 시간 넘기기`;

  const nextLedger = recordLedgerStep({
    prevLedger: workingState.ledger,
    age: state.age,
    year: state.year,
    eventCategory: 'market',
    choiceNetWorthDeltaMan: 0,
    marketCompoundDeltaMan: totalMarketCompoundDeltaMan,
    incomeDeltaMan,
    livingCostDeltaMan,
    statDeltas,
  });

  const lastTransition = buildTurnTransitionSummary({
    fromAge: state.age,
    toAge: workingState.age,
    fromYear: state.year,
    toYear: workingState.year,
    yearsElapsed,
    choiceLabel,
    outcomeText,
    netWorthDeltaMan: totalNetWorthDeltaMan,
    choiceNetWorthDeltaMan: 0,
    marketCompoundDeltaMan: totalMarketCompoundDeltaMan,
    cashflowDeltaMan,
    incomeDeltaMan,
    livingCostDeltaMan,
    statDeltas,
    isRetired,
    hasPension: state.annualPensionMan > 0 || workingState.annualPensionMan > 0,
  });

  const entry: ChronicleEntry = {
    age: state.age,
    year: state.year,
    toAge: workingState.age,
    toYear: workingState.year,
    eventId: 'time_advance',
    eventTitle: `${state.age}→${workingState.age}세 시간 경과`,
    choiceLabel,
    outcomeText,
    netWorthMan: finalNetWorth,
    netWorthDeltaMan: totalNetWorthDeltaMan,
    choiceNetWorthDeltaMan: 0,
    marketCompoundDeltaMan: totalMarketCompoundDeltaMan,
    cashflowDeltaMan,
    yearsElapsed,
    isMilestone: false,
    ...(latestAdvanceAppearanceNote ? { appearanceNote: latestAdvanceAppearanceNote } : {}),
    statDeltas,
  };

  if (latestAdvanceAppearanceNote) {
    relationFeedEntries.push(buildAppearanceFeedEntry(workingState, latestAdvanceAppearanceNote));
  }

  const advanceFeedEntry: LifeFeedEntry = {
    id: `adv_${state.age}_${workingState.age}_${state.turnCount + 1}`,
    age: workingState.age,
    year: workingState.year,
    kind: 'advance',
    title: `${workingState.year}년 (${yearsElapsed}년 경과)`,
    text: outcomeText,
    netWorthDeltaMan: totalNetWorthDeltaMan !== 0 ? totalNetWorthDeltaMan : undefined,
    tone:
      totalNetWorthDeltaMan > 0
        ? 'positive'
        : totalNetWorthDeltaMan < 0
          ? 'negative'
          : 'neutral',
  };

  const scheduledEvents = workingState.scheduledEvents.filter(
    (s) => !workingState.seenEventIds.includes(s.eventId) && s.maxAge >= workingState.age,
  );

  const passChronicleEntries: ChronicleEntry[] = relationFeedEntries
    .filter((feed) => feed.id.startsWith('rel_pass_'))
    .map((feed) => ({
      age: feed.age,
      year: feed.year,
      eventId: feed.id,
      eventTitle: feed.title,
      choiceLabel: '가족의 이별',
      outcomeText: feed.text,
      netWorthMan: finalNetWorth,
      netWorthDeltaMan: 0,
      choiceNetWorthDeltaMan: 0,
      marketCompoundDeltaMan: 0,
      cashflowDeltaMan: 0,
      yearsElapsed: 0,
      isMilestone: true,
      milestoneTag: feed.title,
      statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
    }));

  const settledState: LifeSimState = withUpdatedSnapshots({
    ...workingState,
    turnCount: state.turnCount + 1,
    hubPeriodsCompleted: (workingState.hubPeriodsCompleted ?? 0) + 1,
    lastStatDeltas: statDeltas,
    scheduledEvents,
    lastFeedback: outcomeText,
    lastTransition,
    ledger: nextLedger,
    chronicle: [entry, ...passChronicleEntries, ...workingState.chronicle],
    lifeFeed: prependLifeFeed(workingState.lifeFeed, [...relationFeedEntries, advanceFeedEntry]),
    netWorthHistory: nextHistory,
  });

  if (endReason) {
    const finalState: LifeSimState = withUpdatedSnapshots({
      ...settledState,
      phase: 'ended',
      turnMode: 'event',
      currentEvent: null,
      endReason,
    });
    return {
      ...finalState,
      result: activeResultBuilder(finalState, endReason),
    };
  }

  if (forcedMortalityCrisisEvent) {
    return {
      ...settledState,
      turnMode: 'event',
      currentEvent: forcedMortalityCrisisEvent,
      actionsRemaining: 0,
      usedActionIdsThisPeriod: [],
      cyclesSinceLastEvent: 0,
    };
  }

  if (stoppedForCriticalEvent) {
    const { event: criticalEvent, nextRngState } = selectNextEvent(
      settledState,
      workingMarket,
      settledState.rngState,
    );
    return {
      ...settledState,
      rngState: nextRngState,
      turnMode: 'event',
      currentEvent: criticalEvent,
      actionsRemaining: 0,
      usedActionIdsThisPeriod: [],
      cyclesSinceLastEvent: 0,
    };
  }

  // Tight alternating rhythm: 1 core hub action <-> 1 narrative dilemma event (~78-80% immediate pop, guaranteed after 1 quiet hub)
  const hasUnseen = hasAnyUnseenEventAt(settledState, workingMarket);
  if (hasUnseen) {
    const popStep = nextRandom(settledState.rngState);
    const nextRng = popStep.nextState;
    const mustPop = settledState.cyclesSinceLastEvent >= 1;
    const popChance = workingState.age < 50 ? 0.78 : 0.8;
    if (mustPop || popStep.value < popChance) {
      const picked = selectNextEvent(settledState, workingMarket, nextRng);
      return {
        ...settledState,
        rngState: picked.nextRngState,
        turnMode: 'event',
        currentEvent: picked.event,
        actionsRemaining: 0,
        usedActionIdsThisPeriod: [],
        cyclesSinceLastEvent: 0,
      };
    }
    return {
      ...settledState,
      rngState: nextRng,
      turnMode: 'hub',
      currentEvent: null,
      actionsRemaining: ACTIONS_PER_PERIOD,
      usedActionIdsThisPeriod: [],
      cyclesSinceLastEvent: settledState.cyclesSinceLastEvent + 1,
    };
  }

  return {
    ...settledState,
    turnMode: 'hub',
    currentEvent: null,
    actionsRemaining: ACTIONS_PER_PERIOD,
    usedActionIdsThisPeriod: [],
    cyclesSinceLastEvent: settledState.cyclesSinceLastEvent + 1,
  };
}
