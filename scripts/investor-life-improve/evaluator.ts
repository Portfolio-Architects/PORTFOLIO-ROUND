import { OPENING_EVENT_IDS } from '../../apps/web/src/lib/investor-life/birth.js';
import { ENDING_IDS } from '../../apps/web/src/lib/investor-life/endings.js';
import {
  computeNetWorthMan,
  createInitialLifeState,
  getActiveLifeEvents,
  getVisibleChoices,
  resolveChoiceLabel,
  resolveYearlyChoice,
  startPlayingLife,
  withInvestorLifeRuntimeConfig,
} from '../../apps/web/src/lib/investor-life/engine.js';
import { LIFE_AXIS_IDS, WEALTH_BAND_IDS } from '../../apps/web/src/lib/investor-life/era-context.js';
import {
  auditCumulativeLedgerConsistency,
  auditHumanCommonSenseDilemma,
  auditOpenEndingConsistency,
  auditOutcomeTextConsistency,
  auditStoryImmersionConsistency,
  auditTurnLedgerAndBeatConsistency,
  detectChoiceContextMismatch,
} from '../../apps/web/src/lib/investor-life/quality-rules.js';
import { buildResultBeatIfMajor } from '../../apps/web/src/lib/investor-life/story-immersion.js';
import type { InvestorLifeTuningConfig } from '../../apps/web/src/lib/investor-life/tuning.js';
import type {
  BirthTierId,
  EndingId,
  LifeAxisId,
  LifeEventDefinition,
  LifeSimState,
  WealthBandId,
} from '../../apps/web/src/lib/investor-life/types.js';
import type { InvestorLifeTelemetrySummary } from '../../apps/web/src/lib/queries/investor-life-telemetry.js';
import { extractTopDiagnosisBottlenecks } from './evaluator-bottlenecks.js';
import { computeChoiceDilemmaAudit } from './evaluator-dilemma.js';
import { formatDiagnosisMarkdown, writeDiagnosisReports } from './evaluator-report.js';
import { computeAxisScores } from './evaluator-scoring.js';
import {
  round2,
  type DiagnosisReport,
  type EvaluateSimulationOptions,
} from './evaluator-types.js';
import { runPersonaHubPeriod, STRATEGY_PERSONAS, type PersonaId } from './personas.js';
import { fetchRemoteLiveTelemetry } from './telemetry-remote.js';

export { fetchRemoteLiveTelemetry, formatDiagnosisMarkdown, writeDiagnosisReports };
export type {
  ArcBalanceRow,
  BlindSpotEventReport,
  ConditionalChoiceAlert,
  DeadChoiceEventReport,
  DiagnosisBottleneck,
  DiagnosisReport,
  EndingDistributionRow,
  EvaluateSimulationOptions,
  FitnessScoreBreakdown,
  LowEntropyEventReport,
  LowJsdEventReport,
  SkewedEventReport,
} from './evaluator-types.js';

export const FIXED_MILESTONE_IDS: ReadonlySet<string> = new Set<string>([
  ...OPENING_EVENT_IDS,
  'life_60_retirement_crossroad',
]);

export function deterministicRunSeed(runIndex: number): number {
  const s = (Math.imul(runIndex + 1, 2654435761) ^ 0x5bf03635) >>> 0;
  return s === 0 ? 0x9e3779b9 : s;
}

export function evaluateSimulationSync(options: {
  runs?: number;
  seedOffset?: number;
  liveTelemetry?: InvestorLifeTelemetrySummary | null;
  tuningOverride?: InvestorLifeTuningConfig;
  generatedEventsOverride?: readonly LifeEventDefinition[];
}): DiagnosisReport {
  const rawRuns = options.runs ?? 5000;
  const runs = Number.isFinite(rawRuns) ? Math.max(12, Math.floor(rawRuns)) : 5000;
  const rawSeedOffset = options.seedOffset ?? 0;
  const seedOffset = Number.isFinite(rawSeedOffset) ? Math.max(0, Math.floor(rawSeedOffset)) : 0;
  const liveTelemetry = options.liveTelemetry ?? null;

  return withInvestorLifeRuntimeConfig(
    {
      tuning: options.tuningOverride,
      generatedEvents: options.generatedEventsOverride,
    },
    () => {
      const activeEvents = getActiveLifeEvents();
      const obviousDilemmaEvents = auditHumanCommonSenseDilemma(activeEvents);
      const outcomeAuditViolations = auditOutcomeTextConsistency(activeEvents);
      const storyImmersionStaticViolations = auditStoryImmersionConsistency(activeEvents);
      const eventExposure = new Map<string, number>();
      const hubActionUsage = new Map<string, number>();
      const strategicPicks = new Map<string, Map<string, number>>();
      const personaPicks = new Map<string, Map<PersonaId, Map<string, number>>>();
      const conditionalStats = new Map<string, { eventId: string; choiceId: string; visible: number; picked: number }>();
      for (const ev of activeEvents) {
        eventExposure.set(ev.id, 0);
        strategicPicks.set(ev.id, new Map<string, number>());
        personaPicks.set(ev.id, new Map<PersonaId, Map<string, number>>());
        for (const ch of ev.choices) {
          if (ch.condition) {
            conditionalStats.set(`${ev.id}:${ch.id}`, {
              eventId: ev.id,
              choiceId: ch.id,
              visible: 0,
              picked: 0,
            });
          }
        }
      }

      const ARC_FLAG_PREFIX: Record<string, string> = {
        arc_startup: 'arc_startup',
        arc_realestate: 'arc_realestate',
        arc_global: 'arc_global',
        arc_corporate: 'arc_corporate',
        arc_leverage: 'arc_leverage',
        arc_family_care: 'arc_family',
        arc_side_business: 'arc_side',
        arc_dividend_income: 'arc_dividend',
        arc_career_pivot: 'arc_pivot',
        arc_value_conviction: 'arc_value',
      };
      const arcCounters = new Map<
        string,
        { entered: number; successCount: number; failCount: number }
      >(
        Object.keys(ARC_FLAG_PREFIX).map((id) => [
          id,
          { entered: 0, successCount: 0, failCount: 0 },
        ]),
      );

      const personaCounts: Record<PersonaId, number> = {
        random_explorer: 0,
        income_climber: 0,
        literacy_compounder: 0,
        risk_gambler: 0,
        safety_family: 0,
        everyday_life: 0,
        adaptive_human: 0,
      };

      const endingCounts = Object.fromEntries(
        ENDING_IDS.map((id) => [id, 0]),
      ) as Record<EndingId, number>;

      const lifeAxisCounts = Object.fromEntries(
        LIFE_AXIS_IDS.map((id) => [id, 0]),
      ) as Record<LifeAxisId, number>;

      const wealthBandCounts = Object.fromEntries(
        WEALTH_BAND_IDS.map((id) => [id, 0]),
      ) as Record<WealthBandId, number>;

      const netWorthByTier: Record<BirthTierId, number[]> = {
        top5: [],
        upper: [],
        middle: [],
        lower: [],
        bottom10: [],
      };

      let age38Reached = 0;
      let age38Stat97Plus = 0;
      let age38CareerSum = 0;
      let age38LiteracySum = 0;
      let lowerTotal = 0;
      let lowerUpwardSuccess = 0;
      let completedCount = 0;
      let over10EokCount = 0;
      let safetyFamilyTotal = 0;
      let safetyFamilyBankrupt = 0;
      let arcEnteredRuns = 0;
      let arcCompletedRuns = 0;
      let turnsSum = 0;
      let minTurns = Number.POSITIVE_INFINITY;
      let maxTurns = 0;
      let lifespanAllSum = 0;
      let lifespanAllCount = 0;
      let lifespanPre1965Sum = 0;
      let lifespanPre1965Count = 0;
      let lifespanModernSum = 0;
      let lifespanModernCount = 0;
      let lifespanFutureSum = 0;
      let lifespanFutureCount = 0;
      let retired60Count = 0;
      let cyberLongevityCount = 0;
      let everydayDepthSum = 0;
      let everydayDepthCount = 0;
      let investorDepthSum = 0;
      let investorDepthCount = 0;
      let seniorOnsetDebtCount = 0;
      const uniqueOpenEndingTitles = new Set<string>();
      const endedStatesForAudit: LifeSimState[] = [];
      let choiceContextMismatchCount = 0;
      let ledgerTurnErrorCount = 0;
      let storyBeatErrorCount = 0;
      let invariantErrorCount = 0;
      const sampleInvariantErrors: string[] = [];

      const recordInvariantError = (msg: string) => {
        invariantErrorCount += 1;
        if (sampleInvariantErrors.length < 20) {
          sampleInvariantErrors.push(msg);
        }
      };

      for (let i = 0; i < runs; i += 1) {
        const persona = STRATEGY_PERSONAS[i % STRATEGY_PERSONAS.length]!;
        personaCounts[persona.id] += 1;
        const seed = deterministicRunSeed(seedOffset + i);
        let botRng = (seed ^ 0x9e3779b9) >>> 0;
        let state = startPlayingLife(createInitialLifeState(seed));

        const seenInRun = new Set<string>();
        let recordedAge38 = false;
        let recordedAge60 = false;
        let surplusAtAge60 = false;
        let turns = 0;

        while (state.phase === 'playing' && turns < 260) {
          if (!recordedAge38 && state.age >= 38) {
            recordedAge38 = true;
            age38Reached += 1;
            age38CareerSum += state.stats.career;
            age38LiteracySum += state.stats.literacy;
            if (state.stats.career >= 97 || state.stats.literacy >= 97) {
              age38Stat97Plus += 1;
            }
          }
          if (!recordedAge60 && state.age >= 60) {
            recordedAge60 = true;
            surplusAtAge60 = computeNetWorthMan(state) >= 0;
          }

          const pre = persona.decidePreTurnActions(state, botRng);
          state = pre.state;
          botRng = pre.rngState;

          const auditStep = (prevS: LifeSimState, nextS: LifeSimState) => {
            if (prevS.turnMode === 'hub' && nextS.age === prevS.age) {
              for (const actId of nextS.usedActionIdsThisPeriod) {
                if (!prevS.usedActionIdsThisPeriod.includes(actId)) {
                  hubActionUsage.set(actId, (hubActionUsage.get(actId) ?? 0) + 1);
                }
              }
            }
            if (i < 500) {
              const beat = buildResultBeatIfMajor(prevS, nextS);
              const turnAuditViolations = auditTurnLedgerAndBeatConsistency(prevS, nextS, beat);
              for (const v of turnAuditViolations) {
                if (v.kind === 'story_immersion_mismatch') {
                  storyBeatErrorCount += 1;
                } else {
                  ledgerTurnErrorCount += 1;
                }
                if (sampleInvariantErrors.length < 20) {
                  sampleInvariantErrors.push(v.detail);
                }
              }
            }
          };

          if (!state.currentEvent) {
            if (state.turnMode !== 'hub') break;
            const hubRes = runPersonaHubPeriod(persona, state, botRng, auditStep);
            state = hubRes.state;
            botRng = hubRes.rngState;
            turns += Math.max(1, hubRes.steps);
            if (hubRes.steps === 0) break;
          } else {
            const ev = state.currentEvent;

            if (seenInRun.has(ev.id) && state.age < 95) {
              recordInvariantError(`Duplicate event ${ev.id} in seed ${seed} at age ${state.age}`);
            }
            seenInRun.add(ev.id);
            eventExposure.set(ev.id, (eventExposure.get(ev.id) ?? 0) + 1);

            const choices = getVisibleChoices(ev, state, state.currentMarket);
            if (choices.length < 3) {
              recordInvariantError(`Event ${ev.id} offered ${choices.length} choices at age ${state.age}`);
            }
            for (const ch of choices) {
              const mismatch = detectChoiceContextMismatch(
                resolveChoiceLabel(ch, state, state.currentMarket),
                state,
              );
              if (mismatch) {
                choiceContextMismatchCount += 1;
              }
            }

            const picked = persona.pickChoice(state, ev.id, choices, botRng);
            botRng = picked.rngState;

            if (persona.isStrategic) {
              for (const ch of choices) {
                if (ch.condition) {
                  const cStat = conditionalStats.get(`${ev.id}:${ch.id}`);
                  if (cStat) cStat.visible += 1;
                }
              }
              if (picked.choice.condition) {
                const cStat = conditionalStats.get(`${ev.id}:${picked.choice.id}`);
                if (cStat) cStat.picked += 1;
              }
              const counts = strategicPicks.get(ev.id);
              if (counts) {
                counts.set(picked.choice.id, (counts.get(picked.choice.id) ?? 0) + 1);
              }
              const byPersona = personaPicks.get(ev.id);
              if (byPersona) {
                let pm = byPersona.get(persona.id);
                if (!pm) {
                  pm = new Map<string, number>();
                  byPersona.set(persona.id, pm);
                }
                pm.set(picked.choice.id, (pm.get(picked.choice.id) ?? 0) + 1);
              }
            }

            const prevState = state;
            state = resolveYearlyChoice(prevState, picked.choice.id);
            turns += 1;
            auditStep(prevState, state);
          }

          const allocSum =
            state.allocation.cashPct +
            state.allocation.krStockPct +
            state.allocation.usStockPct +
            state.allocation.highRiskPct;
          if (allocSum !== 100) {
            recordInvariantError(`Allocation sum ${allocSum} != 100 in seed ${seed}`);
          }
          if (
            state.cashMan < 0 ||
            state.krStockMan < 0 ||
            state.usStockMan < 0 ||
            state.highRiskMan < 0 ||
            !Number.isFinite(computeNetWorthMan(state))
          ) {
            recordInvariantError(`Invalid balance in seed ${seed} at age ${state.age}`);
          }
        }

        if (state.phase !== 'ended' || !state.result) {
          recordInvariantError(`Run failed to terminate within 260 turns for seed ${seed} (age ${state.age})`);
          continue;
        }

        const endingId = state.result.ending.id;
        endingCounts[endingId] += 1;
        lifeAxisCounts[state.result.openEnding.lifeAxis] += 1;
        wealthBandCounts[state.result.openEnding.wealthBand] += 1;
        if (
          state.result.openEnding.wealthBand === 'debt' &&
          surplusAtAge60 &&
          state.result.finalAge > 60
        ) {
          seniorOnsetDebtCount += 1;
        }
        uniqueOpenEndingTitles.add(state.result.openEnding.title);
        endedStatesForAudit.push(state);
        completedCount += 1;
        turnsSum += turns;
        if (turns < minTurns) minTurns = turns;
        if (turns > maxTurns) maxTurns = turns;
        if (state.result.endReason === 'retirement_60') {
          retired60Count += 1;
        } else {
          lifespanAllSum += state.result.finalAge;
          lifespanAllCount += 1;
          if (state.profile.birthYear < 1965) {
            lifespanPre1965Sum += state.result.finalAge;
            lifespanPre1965Count += 1;
          } else if (state.profile.birthYear <= 2005) {
            lifespanModernSum += state.result.finalAge;
            lifespanModernCount += 1;
          } else {
            lifespanFutureSum += state.result.finalAge;
            lifespanFutureCount += 1;
          }
        }
        if (state.result.endReason === 'cyber_transcendence' || state.result.finalAge >= 100) {
          cyberLongevityCount += 1;
        }
        if (persona.id === 'everyday_life') {
          everydayDepthSum += state.investDepth;
          everydayDepthCount += 1;
        } else if (persona.id === 'literacy_compounder' || persona.id === 'risk_gambler') {
          investorDepthSum += state.investDepth;
          investorDepthCount += 1;
        }
        netWorthByTier[state.profile.birthTier].push(state.result.finalNetWorthMan);

        if (state.result.finalNetWorthMan >= 100000) {
          over10EokCount += 1;
        }
        if (persona.id === 'safety_family') {
          safetyFamilyTotal += 1;
          if (state.lowestNetWorthMan <= -10000 || state.result.finalNetWorthMan <= -10000) {
            safetyFamilyBankrupt += 1;
          }
        }
        if (state.activeArcIds.length > 0) {
          arcEnteredRuns += 1;
          for (const arcId of state.activeArcIds) {
            const counter = arcCounters.get(arcId);
            const prefix = ARC_FLAG_PREFIX[arcId];
            if (counter && prefix) {
              counter.entered += 1;
              if (state.flags.includes(`${prefix}_success`)) {
                counter.successCount += 1;
              } else if (state.flags.includes(`${prefix}_fail`)) {
                counter.failCount += 1;
              }
            }
          }
        }
        if (state.flags.some((f) => f.startsWith('arc_') && (f.endsWith('_success') || f.endsWith('_fail')))) {
          arcCompletedRuns += 1;
        }

        if (state.profile.birthTier === 'lower' || state.profile.birthTier === 'bottom10') {
          lowerTotal += 1;
          if (state.result.finalNetWorthMan >= 50000) {
            lowerUpwardSuccess += 1;
          }
        }
      }

      const openEndingAuditViolations = auditOpenEndingConsistency(endedStatesForAudit);
      for (const v of openEndingAuditViolations) {
        recordInvariantError(v.detail);
      }
      const cumulativeLedgerViolations = auditCumulativeLedgerConsistency(endedStatesForAudit);
      const outcomeConsistencyErrorCount = outcomeAuditViolations.length;
      const ledgerConsistencyErrorCount = ledgerTurnErrorCount + cumulativeLedgerViolations.length;
      const storyImmersionErrorCount = storyImmersionStaticViolations.length + storyBeatErrorCount;
      for (const v of [
        ...outcomeAuditViolations.slice(0, 5),
        ...cumulativeLedgerViolations.slice(0, 5),
        ...storyImmersionStaticViolations.slice(0, 5),
      ]) {
        if (sampleInvariantErrors.length < 20) {
          sampleInvariantErrors.push(v.detail);
        }
      }
      const avgTurns = completedCount > 0 ? round2(turnsSum / completedCount) : 0;
      const safeMinTurns = completedCount > 0 ? minTurns : 0;
      const avgLifespanAll =
        lifespanAllCount > 0 ? round2(lifespanAllSum / lifespanAllCount) : 0;
      const avgLifespanPre1965 =
        lifespanPre1965Count > 0 ? round2(lifespanPre1965Sum / lifespanPre1965Count) : 0;
      const avgLifespanModern =
        lifespanModernCount > 0 ? round2(lifespanModernSum / lifespanModernCount) : 0;
      const avgLifespanFuture =
        lifespanFutureCount > 0 ? round2(lifespanFutureSum / lifespanFutureCount) : 0;
      const retired60RatePct =
        completedCount > 0 ? round2((retired60Count / completedCount) * 100) : 0;
      const cyberLongevityRatePct =
        completedCount > 0 ? round2((cyberLongevityCount / completedCount) * 100) : 0;
      const everydayAvgInvestDepth =
        everydayDepthCount > 0 ? round2(everydayDepthSum / everydayDepthCount) : 0;
      const investorAvgInvestDepth =
        investorDepthCount > 0 ? round2(investorDepthSum / investorDepthCount) : 0;

      // Build live telemetry lookup
      const rawLiveRuns = liveTelemetry?.funnel?.totalRuns;
      const liveRuns =
        typeof rawLiveRuns === 'number' && Number.isFinite(rawLiveRuns) && rawLiveRuns > 0
          ? Math.floor(rawLiveRuns)
          : 0;
      const rawLiveVotes = liveTelemetry?.reactions?.totalVotes;
      const liveVotes =
        typeof rawLiveVotes === 'number' && Number.isFinite(rawLiveVotes) && rawLiveVotes > 0
          ? Math.floor(rawLiveVotes)
          : 0;
      const liveWeight = liveRuns > 0 ? Math.min(0.7, liveRuns / 500) : 0;
      const liveChoiceMap = new Map<string, Map<string, number>>();
      if (liveTelemetry && Array.isArray(liveTelemetry.choices)) {
        for (const item of liveTelemetry.choices) {
          if (!item || typeof item.eventId !== 'string' || !Array.isArray(item.choices)) continue;
          const m = new Map<string, number>();
          for (const ch of item.choices) {
            if (
              ch &&
              typeof ch.choiceId === 'string' &&
              typeof ch.pickCount === 'number' &&
              Number.isFinite(ch.pickCount) &&
              ch.pickCount >= 0
            ) {
              m.set(ch.choiceId, ch.pickCount);
            }
          }
          liveChoiceMap.set(item.eventId, m);
        }
      }

      const {
        skewedEvents,
        lowEntropyEvents,
        lowJsdEvents,
        deadChoiceEvents,
        evaluatedChoiceEvents,
        avgChoiceNormalizedEntropy,
        avgChoicePersonaJsd,
        choiceDilemmaScore,
        conditionalChoiceAlerts,
        arcBalanceSummary,
      } = computeChoiceDilemmaAudit({
        runs,
        activeEvents,
        strategicPicks,
        personaPicks,
        liveChoiceMap,
        liveWeight,
        conditionalStats,
        arcCounters,
      });


      const {
        zeroExposureEvents, rareExposureEvents, healthyThreshold, exposedEventCount,
        maxNonMilestoneExposureShare, eventCoverageScore, endingDistribution, reachedEndingsCount,
        topEnding, maxEndingShare, lifeAxisNormalizedEntropy, lifeAxisMaxShare, lifeAxisMinShare,
        lifeAxisMaxId, lifeAxisMinId, lifeAxisMaxSharePct, lifeAxisMinSharePct, endingDiversityScore,
        age38Stat97PlusRate, tierMedianNetWorthMan, tierMonotonicPairs, lowerUpwardMobilityRate,
        over10EokRate, safetyFamilyBankruptcyRate, arcEntryRate, arcCompletionRate,
        debtWealthBandRate, debtWealthBandRatePct, economicRealismScore, hubActionsTotal,
        hubTopActionId, hubActionsCatalogSize, hubUnusedActionIds, hubActionsUsedDistinct,
        hubActionsPerRun, hubTopActionSharePct, humanEngagementScore, liveCompletionRatePct,
        livePeakDropBucket, livePositiveReactionRatePct, liveEngagementIncluded, totalScore,
      } = computeAxisScores({
        runs, activeEvents, fixedMilestoneIds: FIXED_MILESTONE_IDS, eventExposure, endingCounts,
        lifeAxisCounts, wealthBandCounts, completedCount, age38Reached, age38Stat97Plus,
        netWorthByTier, lowerTotal, lowerUpwardSuccess, over10EokCount, safetyFamilyTotal,
        safetyFamilyBankrupt, arcEnteredRuns, arcCompletedRuns, invariantErrorCount,
        hubActionUsage, liveRuns, liveVotes, liveTelemetry, choiceDilemmaScore,
      });


      const topBottlenecks = extractTopDiagnosisBottlenecks({
        runs, activeEvents, invariantErrorCount, sampleInvariantErrors, skewedEvents, deadChoiceEvents,
        zeroExposureEvents, conditionalChoiceAlerts, maxEndingShare, topEnding, debtWealthBandRate,
        debtWealthBandRatePct, seniorOnsetDebtCount, lifeAxisMaxShare, lifeAxisMinShare, lifeAxisMaxId,
        lifeAxisMinId, lifeAxisMaxSharePct, lifeAxisMinSharePct, avgChoiceNormalizedEntropy, lowEntropyEvents,
        choiceContextMismatchCount, obviousDilemmaEvents, outcomeConsistencyErrorCount, outcomeAuditViolations,
        ledgerConsistencyErrorCount, storyImmersionErrorCount, storyImmersionStaticViolations, lowJsdEvents,
        rareExposureEvents, healthyThreshold, hubUnusedActionIds, hubActionsCatalogSize, hubTopActionSharePct,
        hubTopActionId, evaluatedChoiceEvents, endingDistribution, tierMedianNetWorthMan, over10EokRate,
        safetyFamilyBankruptcyRate, arcBalanceSummary, maxNonMilestoneExposureShare, age38Stat97PlusRate,
        tierMonotonicPairs, lowerTotal, lowerUpwardMobilityRate, liveEngagementIncluded, livePeakDropBucket,
        liveCompletionRatePct, liveTelemetry, liveVotes,
      });

      return {
        generatedAt: new Date().toISOString(),
        runs,
        eventPoolSize: activeEvents.length,
        personaCounts,
        liveTelemetryMode: liveWeight > 0 ? 'blended' : 'bot_only',
        liveRuns,
        liveVotes,
        fitness: {
          totalScore,
          choiceDilemmaScore,
          eventCoverageScore,
          endingDiversityScore,
          economicRealismScore,
          humanEngagementScore,
          liveEngagementIncluded,
          liveWeight: round2(liveWeight),
        },
        metrics: {
          avgChoiceNormalizedEntropy: round2(avgChoiceNormalizedEntropy),
          avgChoicePersonaJsd: round2(avgChoicePersonaJsd),
          evaluatedChoiceEvents,
          skewedEventCount: skewedEvents.length,
          deadChoiceEventCount: deadChoiceEvents.length,
          conditionalChoiceAlertCount: conditionalChoiceAlerts.length,
          exposedEventCount,
          zeroExposureEventCount: zeroExposureEvents.length,
          maxNonMilestoneExposurePct: round2(maxNonMilestoneExposureShare * 100),
          reachedEndingsCount,
          maxEndingSharePct: topEnding.sharePct,
          maxEndingId: topEnding.endingId,
          age38Stat97PlusRatePct: round2(age38Stat97PlusRate * 100),
          age38AvgCareer: age38Reached > 0 ? round2(age38CareerSum / age38Reached) : 0,
          age38AvgLiteracy: age38Reached > 0 ? round2(age38LiteracySum / age38Reached) : 0,
          tierMedianNetWorthMan,
          middleMedianNetWorthMan: tierMedianNetWorthMan.middle,
          tierMonotonicPairs,
          lowerUpwardMobilityRatePct: round2(lowerUpwardMobilityRate * 100),
          over10EokRatePct: round2(over10EokRate * 100),
          safetyFamilyBankruptcyRatePct: round2(safetyFamilyBankruptcyRate * 100),
          arcEntryRatePct: round2(arcEntryRate * 100),
          arcCompletionRatePct: round2(arcCompletionRate * 100),
          avgTurns,
          minTurns: safeMinTurns,
          maxTurns,
          avgLifespanAll,
          avgLifespanPre1965,
          avgLifespanModern,
          avgLifespanFuture,
          retired60RatePct,
          cyberLongevityRatePct,
          uniqueOpenEndingTitles: uniqueOpenEndingTitles.size,
          openEndingConsistencyErrors: openEndingAuditViolations.length,
          everydayAvgInvestDepth,
          investorAvgInvestDepth,
          lifeAxisCounts,
          wealthBandCounts,
          debtWealthBandRatePct,
          seniorOnsetDebtCount,
          lifeAxisMaxSharePct,
          lifeAxisMinSharePct,
          lifeAxisNormalizedEntropy,
          lowEntropyEventCount: lowEntropyEvents.length,
          lowJsdEventCount: lowJsdEvents.length,
          choiceContextMismatchCount,
          obviousDilemmaEventCount: obviousDilemmaEvents.length,
          outcomeConsistencyErrorCount,
          ledgerConsistencyErrorCount,
          storyImmersionErrorCount,
          invariantErrorCount,
          hubActionsTotal,
          hubActionsPerRun,
          hubActionsUsedDistinct,
          hubActionsCatalogSize,
          hubTopActionId,
          hubTopActionSharePct,
          hubUnusedActionIds,
          liveCompletionRatePct,
          livePeakDropBucket,
          livePositiveReactionRatePct,
        },
        topBottlenecks,
        skewedEvents: skewedEvents.slice(0, 20),
        lowEntropyEvents: lowEntropyEvents.slice(0, 40),
        lowJsdEvents: lowJsdEvents.slice(0, 30),
        obviousDilemmaEvents: obviousDilemmaEvents.slice(0, 30),
        deadChoiceEvents: deadChoiceEvents.slice(0, 20),
        conditionalChoiceAlerts: conditionalChoiceAlerts.slice(0, 20),
        arcBalanceSummary,
        zeroExposureEvents,
        rareExposureEvents: rareExposureEvents.slice(0, 20),
        endingDistribution,
        sampleInvariantErrors,
      };
    },
  );
}

export async function evaluateSimulation(
  options: EvaluateSimulationOptions = {},
): Promise<DiagnosisReport> {
  const liveTelemetry =
    options.liveTelemetryOverride !== undefined
      ? options.liveTelemetryOverride
      : await fetchRemoteLiveTelemetry({
          offline: options.offline,
          siteUrl: options.siteUrl,
          ingestToken: options.ingestToken,
          fetchFn: options.fetchFn,
        });

  // Yield one event-loop turn before CPU-bound synchronous simulation so IPC/RPC timers are never starved
  await new Promise<void>((resolve) => setImmediate(resolve));

  return evaluateSimulationSync({
    runs: options.runs,
    seedOffset: options.seedOffset,
    liveTelemetry,
    tuningOverride: options.tuningOverride,
    generatedEventsOverride: options.generatedEventsOverride,
  });
}
