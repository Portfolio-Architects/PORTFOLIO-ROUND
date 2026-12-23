import { buildTurnTransitionSummary, recordLedgerStep } from './cumulative-ledger.js';
import { syncRelationshipsWithState } from './relationships.js';
import { accumulateHabitFromEventChoice } from './stage-reaction.js';
import type {
  ChronicleEntry,
  LifeEndReason,
  LifeFeedEntry,
  LifeSimState,
} from './types.js';
import { applyChoiceEffect } from './engine-core-effect.js';
import {
  ACTIONS_PER_PERIOD,
  applyAppearanceAndSnapshots,
  applySeniorPensionInitialization,
  BANKRUPTCY_NET_WORTH_MAN,
  buildActiveLifeResult,
  buildAppearanceFeedEntry,
  cleanMan,
  computeNetWorthMan,
  getActiveLifeEvents,
  getAdultEventTimeStepYears,
  getNextChildhoodTargetAge,
  hasAtLeastThreeVisibleChoices,
  prependLifeFeed,
  resolveChoiceEffect,
  resolveChoiceLabel,
  resolveEventTitle,
  syncCurrentAgeHistoryPoint,
  withUpdatedSnapshots,
} from './engine-core-helpers.js';
import { selectNextEvent } from './engine-core-selection.js';
import { runCalendarYearsLoop } from './engine-core-settle.js';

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

  // 1. Immediate explicit ending choices (bankruptcy, 60-year optional retirement, transcendence, or fatal mortality crisis outcome)
  let immediateEndReason: LifeEndReason | null = null;
  if (resolvedEffect.triggerBankruptcy) {
    immediateEndReason = 'bankruptcy';
  } else if (resolvedEffect.triggerOptionalRetirement60) {
    immediateEndReason = 'retirement_60';
  } else if (resolvedEffect.triggerCyberTranscendence) {
    immediateEndReason = 'cyber_transcendence';
  } else if (resolvedEffect.triggerPassing) {
    immediateEndReason = resolvedEffect.triggerPassing;
  }

  if (immediateEndReason) {
    const terminalFlags =
      immediateEndReason === 'bankruptcy' && !afterChoice.flags.includes('bankrupted')
        ? [...afterChoice.flags, 'bankrupted']
        : afterChoice.flags;
    const terminalAfterChoice: LifeSimState =
      terminalFlags === afterChoice.flags ? afterChoice : { ...afterChoice, flags: terminalFlags };
    const nextLedger = recordLedgerStep({
      prevLedger: terminalAfterChoice.ledger,
      age: terminalAfterChoice.age,
      year: terminalAfterChoice.year,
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
      toAge: terminalAfterChoice.age,
      fromYear: state.year,
      toYear: terminalAfterChoice.year,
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
      age: terminalAfterChoice.age,
      year: terminalAfterChoice.year,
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
      terminalAfterChoice.netWorthHistory,
      terminalAfterChoice,
      resolvedEffect.milestoneTag,
    );
    const finalState: LifeSimState = applyAppearanceAndSnapshots(
      {
        ...terminalAfterChoice,
        seenEventIds,
        lowestNetWorthMan: Math.min(terminalAfterChoice.lowestNetWorthMan, netWorthAfterChoice),
        lastFeedback: outcomeText,
        lastTransition,
        ledger: nextLedger,
        chronicle: [entry, ...terminalAfterChoice.chronicle],
        lifeFeed: prependLifeFeed(terminalAfterChoice.lifeFeed, [eventFeedEntry]),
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
      result: buildActiveLifeResult(finalState, immediateEndReason),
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

  // 3. Adult pop-in crossroad resolved:
  // - Surviving crisis_bankruptcy_rehab returns directly to Hub (age + 0) for a breather turn.
  // - Choices that immediately plunge net worth <= BANKRUPTCY_NET_WORTH_MAN enter cliff duel (1st) or bankruptcy ending (2nd).
  // - All other adult events advance time by getAdultEventTimeStepYears(age) and return to Hub.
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

    const survivedBankruptcyCliff = event.id === 'crisis_bankruptcy_rehab';
    const breachedBankruptcyNow =
      !survivedBankruptcyCliff && netWorthAfterChoice <= BANKRUPTCY_NET_WORTH_MAN;

    if (survivedBankruptcyCliff || breachedBankruptcyNow) {
      const alreadyUsedCliff = seenEventIds.includes('crisis_bankruptcy_rehab');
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

      if (breachedBankruptcyNow) {
        if (!alreadyUsedCliff) {
          const rehabEv = getActiveLifeEvents().find((ev) => ev.id === 'crisis_bankruptcy_rehab');
          if (rehabEv && hasAtLeastThreeVisibleChoices(rehabEv, adultReadyState, market)) {
            return withUpdatedSnapshots({
              ...adultReadyState,
              seenEventIds,
              scheduledEvents,
              pendingBankruptcyRehab: true,
              lowestNetWorthMan: Math.min(adultReadyState.lowestNetWorthMan, netWorthAfterChoice),
              lastFeedback: outcomeText,
              lastTransition,
              ledger: nextLedger,
              chronicle: [entry, ...adultReadyState.chronicle],
              lifeFeed: prependLifeFeed(adultReadyState.lifeFeed, adultFeedAdditions),
              netWorthHistory: updatedHistory,
              turnMode: 'event',
              currentEvent: rehabEv,
              actionsRemaining: 0,
              usedActionIdsThisPeriod: [],
              cyclesSinceLastEvent: 0,
            });
          }
        }
        const bankruptFlags = adultReadyState.flags.includes('bankrupted')
          ? adultReadyState.flags
          : [...adultReadyState.flags, 'bankrupted'];
        const finalState: LifeSimState = withUpdatedSnapshots({
          ...adultReadyState,
          flags: bankruptFlags,
          seenEventIds,
          scheduledEvents,
          pendingBankruptcyRehab: false,
          lowestNetWorthMan: Math.min(adultReadyState.lowestNetWorthMan, netWorthAfterChoice),
          lastFeedback: outcomeText,
          lastTransition,
          ledger: nextLedger,
          chronicle: [entry, ...adultReadyState.chronicle],
          lifeFeed: prependLifeFeed(adultReadyState.lifeFeed, adultFeedAdditions),
          netWorthHistory: updatedHistory,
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

    const yearsToAdvance = getAdultEventTimeStepYears(afterChoiceReady.age);
    const {
      workingState,
      workingMarket,
      nextHistory,
      totalMarketCompoundDeltaMan,
      yearsElapsed,
      endReason,
      forcedMortalityCrisisEvent,
      stoppedForCriticalEvent,
      relationFeedEntries: extraFeedEntries,
      latestAppearanceNote: latestAdultAppearanceNote,
    } = runCalendarYearsLoop({
      initialState: {
        ...afterChoiceReady,
        seenEventIds,
        lowestNetWorthMan: Math.min(afterChoiceReady.lowestNetWorthMan, netWorthAfterChoice),
      },
      initialMarket: market,
      steps: yearsToAdvance,
      firstStepMilestoneTag: resolvedEffect.milestoneTag,
      stopOnBankruptcyArcOrAge60: true,
    });

    const finalNetWorth = computeNetWorthMan(workingState);
    const totalTurnNetWorthDeltaMan = cleanMan(finalNetWorth - netWorthBeforeChoice);
    const totalCashflowDeltaMan = cleanMan(
      totalTurnNetWorthDeltaMan - choiceNetWorthDeltaMan - totalMarketCompoundDeltaMan,
    );
    const totalStatDeltas = {
      career: workingState.stats.career - state.stats.career,
      literacy: workingState.stats.literacy - state.stats.literacy,
      happiness: workingState.stats.happiness - state.stats.happiness,
      health: workingState.stats.health - state.stats.health,
    };
    const totalIncomeDeltaMan = cleanMan(workingState.annualIncomeMan - state.annualIncomeMan);
    const totalLivingCostDeltaMan = cleanMan(
      workingState.annualLivingCostMan - state.annualLivingCostMan,
    );
    const isRetired =
      state.career === 'retired' || workingState.career === 'retired' || state.age >= 60;

    const nextLedger = recordLedgerStep({
      prevLedger: afterChoiceReady.ledger,
      age: state.age,
      year: state.year,
      eventCategory: event.category,
      choiceNetWorthDeltaMan,
      marketCompoundDeltaMan: totalMarketCompoundDeltaMan,
      incomeDeltaMan: totalIncomeDeltaMan,
      livingCostDeltaMan: totalLivingCostDeltaMan,
      statDeltas: totalStatDeltas,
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
      incomeDeltaMan: totalIncomeDeltaMan,
      livingCostDeltaMan: totalLivingCostDeltaMan,
      statDeltas: totalStatDeltas,
      isRetired,
      hasPension: state.annualPensionMan > 0 || workingState.annualPensionMan > 0,
    });
    const entry: ChronicleEntry = {
      age: state.age,
      year: state.year,
      toAge: workingState.age,
      toYear: workingState.year,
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
      ...(latestAdultAppearanceNote ? { appearanceNote: latestAdultAppearanceNote } : {}),
      statDeltas: totalStatDeltas,
    };

    if (latestAdultAppearanceNote) {
      extraFeedEntries.push(buildAppearanceFeedEntry(workingState, latestAdultAppearanceNote));
    }

    const passChronicleEntries: ChronicleEntry[] = extraFeedEntries
      .filter((feed) => feed.id.startsWith('rel_pass_'))
      .map((feed) => ({
        age: feed.age, year: feed.year, eventId: feed.id, eventTitle: feed.title,
        choiceLabel: '가족의 이별', outcomeText: feed.text, netWorthMan: finalNetWorth,
        netWorthDeltaMan: 0, choiceNetWorthDeltaMan: 0, marketCompoundDeltaMan: 0,
        cashflowDeltaMan: 0, yearsElapsed: 0, isMilestone: true, milestoneTag: feed.title,
        statDeltas: { career: 0, literacy: 0, happiness: 0, health: 0 },
      }));

    const scheduledEvents = workingState.scheduledEvents.filter(
      (s) => s.eventId !== event.id && !seenEventIds.includes(s.eventId) && s.maxAge >= workingState.age,
    );

    const settledState: LifeSimState = withUpdatedSnapshots({
      ...workingState,
      lastStatDeltas: totalStatDeltas,
      scheduledEvents,
      lastFeedback: outcomeText,
      lastTransition,
      ledger: nextLedger,
      chronicle: [entry, ...passChronicleEntries, ...afterChoiceReady.chronicle],
      lifeFeed: prependLifeFeed(afterChoiceReady.lifeFeed, [...extraFeedEntries, eventFeedEntry]),
      netWorthHistory: nextHistory,
    });

    if (endReason) {
      const finalState: LifeSimState = withUpdatedSnapshots({
        ...settledState, phase: 'ended', turnMode: 'event', currentEvent: null, endReason,
      });
      return { ...finalState, result: buildActiveLifeResult(finalState, endReason) };
    }
    if (forcedMortalityCrisisEvent) {
      return {
        ...settledState, turnMode: 'event', currentEvent: forcedMortalityCrisisEvent,
        actionsRemaining: 0, usedActionIdsThisPeriod: [], cyclesSinceLastEvent: 0,
      };
    }
    if (stoppedForCriticalEvent) {
      const { event: criticalEvent, nextRngState } = selectNextEvent(
        settledState, workingMarket, settledState.rngState,
      );
      return {
        ...settledState, rngState: nextRngState, turnMode: 'event', currentEvent: criticalEvent,
        actionsRemaining: 0, usedActionIdsThisPeriod: [], cyclesSinceLastEvent: 0,
      };
    }
    return {
      ...settledState, turnMode: 'hub', currentEvent: null,
      actionsRemaining: ACTIONS_PER_PERIOD, usedActionIdsThisPeriod: [], cyclesSinceLastEvent: 0,
    };
  }

  // 4. Childhood fast 3-scene progression (age 0 -> ~10..12 -> ~17..18 -> 20 Adult Hub)
  // Surviving a childhood mortality crisis preserves childhoodScenesDone so no formative scene is skipped.
  const nextScenesDone =
    state.turnMode === 'childhood_scene'
      ? state.childhoodScenesDone + 1
      : state.childhoodScenesDone;
  const targetAge = Math.max(afterChoice.age + 1, getNextChildhoodTargetAge(afterChoice, nextScenesDone));
  const yearsToTarget = Math.max(1, targetAge - afterChoice.age);

  const {
    workingState,
    workingMarket,
    nextHistory,
    totalMarketCompoundDeltaMan,
    yearsElapsed,
    endReason,
    forcedMortalityCrisisEvent,
    relationFeedEntries: extraFeedEntries,
    latestAppearanceNote: latestChildhoodAppearanceNote,
  } = runCalendarYearsLoop({
    initialState: {
      ...afterChoice,
      seenEventIds,
      childhoodScenesDone: nextScenesDone,
    },
    initialMarket: market,
    steps: yearsToTarget,
    firstStepMilestoneTag: resolvedEffect.milestoneTag,
    stopAtAge20: true,
  });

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
      result: buildActiveLifeResult(finalState, endReason),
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
