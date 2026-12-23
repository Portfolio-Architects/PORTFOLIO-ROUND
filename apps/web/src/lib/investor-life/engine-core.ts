import { nextRandom } from './birth.js';
import { buildTurnTransitionSummary, recordLedgerStep } from './cumulative-ledger.js';
import {
  deriveHubAutoAllocationShift,
  getHubActionRole,
  HUB_AXIS_LIST,
  HUB_PENSION_CAP_MAN,
  resolveHubAction,
} from './hub-actions.js';
import {
  activateRelationshipMember,
  syncRelationshipsWithState,
} from './relationships.js';
import { accumulateHabitFromHubAction } from './stage-reaction.js';
import type {
  ChronicleEntry,
  LifeFeedEntry,
  LifeSimState,
  LifeStats,
} from './types.js';
import { applyChoiceEffect } from './engine-core-effect.js';
import {
  ACTIONS_PER_PERIOD,
  applyAppearanceAndSnapshots,
  BANKRUPTCY_NET_WORTH_MAN,
  buildActiveLifeResult,
  buildAdvanceOutcomeText,
  buildAppearanceFeedEntry,
  clamp,
  cleanMan,
  computeNetWorthMan,
  getActiveLifeEvents,
  getDefaultTimeStepYears,
  hasAtLeastThreeVisibleChoices,
  normalizeAllocation,
  prependLifeFeed,
  syncCurrentAgeHistoryPoint,
  withUpdatedSnapshots,
} from './engine-core-helpers.js';
import {
  canTriggerHubEvent,
  hasAnyUnseenEventAt,
  selectNextEvent,
} from './engine-core-selection.js';
import { runCalendarYearsLoop } from './engine-core-settle.js';

export { deriveChoiceRiskTag, type EventChoiceRiskBucket, type EventChoiceRiskTag, type EventChoiceRiskTone } from './choice-tags.js';
export { deriveHubAutoAllocationShift, getHubActionRole, HUB_AXIS_LIST, HUB_PENSION_CAP_MAN };
export { resolveYearlyChoice } from './engine-core-choice.js';
export {
  ACTIONS_PER_PERIOD,
  applyScaledStatDelta,
  BANKRUPTCY_NET_WORTH_MAN,
  computeNetWorthMan,
  computeSameTierBaselineMan,
  DEFAULT_ALLOCATION,
  getActiveLifeEvents,
  getActiveTuningConfig,
  getAdultEventTimeStepYears,
  getAllEligibleChoices,
  getAllowedTimeSteps,
  getDefaultTimeStepYears,
  getRuntimeGeneratedEventsOverride,
  getVisibleChoices,
  hasRegisteredLifeEvents,
  normalizeAllocation,
  PORTFOLIO_PRESETS,
  registerLifeEventPools,
  registerResultBuilder,
  resolveChoiceEffect,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  RETIREMENT_AGE,
  withInvestorLifeRuntimeConfig,
  type PortfolioPreset,
} from './engine-core-helpers.js';
export {
  buildLifeStateFromProfile,
  createInitialLifeState,
  startPlayingLife,
} from './engine-core-init.js';
export {
  canQuickBuyHome,
  quickBuyHome,
  quickSellHome,
  updatePortfolioAllocation,
} from './engine-core-portfolio.js';
export { canTriggerHubEvent, getAvailableHubActions } from './engine-core-selection.js';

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
  const { nextState: afterChoiceRaw, statDeltas } = applyChoiceEffect(
    { ...state, rngState: resolved.nextRngState },
    resolved.effect,
    resolved.eventCategory,
  );

  // Gently align target portfolio allocation to the chosen 3-card role without disturbing action cash accounting
  let afterRaw = afterChoiceRaw;
  if (!resolved.effect.setAllocation) {
    const role = getHubActionRole(actionId);
    const shiftedAlloc = normalizeAllocation(
      deriveHubAutoAllocationShift(afterChoiceRaw.allocation, role, afterChoiceRaw.year),
      afterChoiceRaw.allocation,
    );
    afterRaw = {
      ...afterChoiceRaw,
      allocation: shiftedAlloc,
    };
  }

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

  // Immediate bankruptcy threshold check after high-risk Hub action (e.g. leverage loss or yeonkkeul)
  if (netWorthAfter <= BANKRUPTCY_NET_WORTH_MAN) {
    const alreadyUsedCliff = nextState.seenEventIds.includes('crisis_bankruptcy_rehab');
    if (!alreadyUsedCliff) {
      const rehabEv = getActiveLifeEvents().find((ev) => ev.id === 'crisis_bankruptcy_rehab');
      if (rehabEv && hasAtLeastThreeVisibleChoices(rehabEv, nextState, nextState.currentMarket)) {
        return withUpdatedSnapshots({
          ...nextState,
          pendingBankruptcyRehab: true,
          turnMode: 'event',
          currentEvent: rehabEv,
          actionsRemaining: 0,
          hubPeriodsCompleted: (state.hubPeriodsCompleted ?? 0) + 1,
          cyclesSinceLastEvent: 0,
        });
      }
    }
    const bankruptFlags = nextState.flags.includes('bankrupted')
      ? nextState.flags
      : [...nextState.flags, 'bankrupted'];
    const finalState: LifeSimState = withUpdatedSnapshots({
      ...nextState,
      flags: bankruptFlags,
      pendingBankruptcyRehab: false,
      phase: 'ended',
      turnMode: 'event',
      currentEvent: null,
      endReason: 'bankruptcy',
    });
    return {
      ...finalState,
      result: buildActiveLifeResult(finalState, 'bankruptcy'),
    };
  }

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
 * Advances adult time by 1~2 years (ages 20~59) or 5~7 years (ages 60+), settling every single
 * calendar year's real market returns, cashflows, housing, relationships, bankruptcy, and mortality rolls.
 * Automatically stops early if a critical historical crisis, scheduled multi-chapter arc,
 * bankruptcy cliff, age-60 retirement crossroad, or mortality crisis occurs.
 */
export function advanceLifeYears(state: LifeSimState, requestedYears?: number): LifeSimState {
  if (state.phase !== 'playing' || state.turnMode !== 'hub' || state.age < 20) {
    return state;
  }

  const defaultStep = getDefaultTimeStepYears(state.age);
  const rawStep =
    typeof requestedYears === 'number' && Number.isFinite(requestedYears)
      ? requestedYears
      : defaultStep;
  const stepYears =
    state.age < 60 ? clamp(Math.round(rawStep), 1, 3) : clamp(Math.round(rawStep), 1, 7);

  const netWorthBefore = computeNetWorthMan(state);
  const statsBefore = { ...state.stats };
  const incomeBefore = state.annualIncomeMan;
  const livingBefore = state.annualLivingCostMan;

  const {
    workingState,
    workingMarket,
    nextHistory,
    totalMarketCompoundDeltaMan,
    yearsElapsed,
    endReason,
    forcedMortalityCrisisEvent,
    stoppedForCriticalEvent,
    relationFeedEntries,
    latestAppearanceNote: latestAdvanceAppearanceNote,
  } = runCalendarYearsLoop({
    initialState: { ...state },
    initialMarket: state.currentMarket,
    steps: stepYears,
    stopOnCriticalEvent: true,
  });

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
      result: buildActiveLifeResult(finalState, endReason),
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

  // Hub-led cadence (~65% Hub : ~35% Major Events): 2~3 consecutive Hub turns before popping a weighty event
  const hasUnseen = hasAnyUnseenEventAt(settledState, workingMarket);
  if (hasUnseen) {
    const popStep = nextRandom(settledState.rngState);
    const nextRng = popStep.nextState;
    const isSenior = settledState.age >= 60;
    const mustPop = isSenior
      ? settledState.cyclesSinceLastEvent >= 4
      : settledState.cyclesSinceLastEvent >= 3;
    const popChance = isSenior
      ? settledState.cyclesSinceLastEvent >= 3
        ? 0.35
        : 0
      : settledState.cyclesSinceLastEvent === 0
        ? 0
        : settledState.cyclesSinceLastEvent === 1
          ? 0.04
          : 0.16;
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
