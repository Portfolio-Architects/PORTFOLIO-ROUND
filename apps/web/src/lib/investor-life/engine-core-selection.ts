import { nextRandom } from './birth.js';
import { getInvestDepthTier } from './era-context.js';
import { getAvailableHubActions as getAvailableHubActionsRaw } from './hub-actions.js';
import { getActiveTuningConfig } from './runtime-config.js';
import type {
  HubActionView,
  HubAxisId,
  InvestDepthTier,
  LifeEventDefinition,
  LifeSimState,
  YearlyMarketData,
} from './types.js';
import {
  clamp,
  getActiveLifeEvents,
  getRegisteredBaseEvents,
  hasAtLeastThreeVisibleChoices,
} from './engine-core-helpers.js';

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

export function findUnseenMortalityCrisis(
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

export function hasAnyUnseenMortalityCrisis(state: LifeSimState, market: YearlyMarketData): boolean {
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

export function hasAnyUnseenEventAt(state: LifeSimState, market: YearlyMarketData): boolean {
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

export function hasDueScheduledEventAt(state: LifeSimState, market: YearlyMarketData): boolean {
  if (state.scheduledEvents.length === 0) return false;
  const activeEvents = getActiveLifeEvents();
  const seen = new Set(state.seenEventIds);
  return state.scheduledEvents.some(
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
  );
}

export function hasCriticalUnseenEventAt(state: LifeSimState, market: YearlyMarketData): boolean {
  if (hasDueScheduledEventAt(state, market)) {
    return true;
  }

  const activeEvents = getActiveLifeEvents();
  const seen = new Set(state.seenEventIds);
  for (let i = 0; i < activeEvents.length; i += 1) {
    const ev = activeEvents[i]!;
    if (ev.isScheduledOnly || ev.isCrisisSubStep || ev.isMortalityCrisis) continue;
    const minPrio = ev.id === 'cyber_2056_longevity_clinic' ? 94 : 95;
    if ((ev.priority ?? 40) < minPrio) continue;
    if (ev.id === 'life_59_eve_of_retirement') continue;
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

export function selectNextEvent(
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

  // One-time bankruptcy cliff survival card takes priority when debt threshold is breached
  if (state.pendingBankruptcyRehab && !seen.has('crisis_bankruptcy_rehab')) {
    const rehabEv = activeEvents.find((ev) => ev.id === 'crisis_bankruptcy_rehab');
    if (
      rehabEv &&
      (!rehabEv.condition || rehabEv.condition(state, market)) &&
      hasAtLeastThreeVisibleChoices(rehabEv, state, market)
    ) {
      return { event: rehabEv, nextRngState: rngState };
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
    const baseEvents = getRegisteredBaseEvents();
    return {
      event:
        fallback ??
        baseEvents[baseEvents.length - 1] ??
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
  // For normal adult/senior pools (< 88), focus slightly more on market/crisis/major crossroads
  // so the ~35% event pop-ins feel weighty rather than minor daily filler.
  const isCriticalBand = topPriority >= 88;
  const bandMargin = isCriticalBand ? 4 : 42;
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
    const prioWeight = isCriticalBand ? 1 : Math.pow(Math.max(15, item.prio) / 48, 1.55);
    const categoryBoost =
      !isCriticalBand && item.ev.category === 'market'
        ? 1.2
        : !isCriticalBand && item.ev.id.includes('_general_')
          ? 0.65
          : 1;
    const w = Math.max(
      0.05,
      (item.ev.selectionWeight ?? 1) *
        (weightOverrides[item.ev.id] ?? 1) *
        item.depthWeight *
        prioWeight *
        categoryBoost,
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
