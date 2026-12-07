import fs from 'node:fs';
import path from 'node:path';
import { BIRTH_TIER_IDS } from '../../apps/web/src/lib/investor-life/birth.js';
import { ENDING_BY_ID, ENDING_IDS, INVESTOR_LIFE_ENDINGS } from '../../apps/web/src/lib/investor-life/endings.js';
import {
  computeNetWorthMan,
  createInitialLifeState,
  getActiveLifeEvents,
  getVisibleChoices,
  resolveYearlyChoice,
  startPlayingLife,
  withInvestorLifeRuntimeConfig,
} from '../../apps/web/src/lib/investor-life/engine.js';
import type { InvestorLifeTuningConfig } from '../../apps/web/src/lib/investor-life/tuning.js';
import type {
  BirthTierId,
  EndingId,
  LifeEventDefinition,
} from '../../apps/web/src/lib/investor-life/types.js';
import type { InvestorLifeTelemetrySummary } from '../../apps/web/src/lib/queries/investor-life-telemetry.js';
import { STRATEGY_PERSONAS, type PersonaId } from './personas.js';
import { resolveRepoRoot } from './taste.js';

export interface SkewedEventReport {
  eventId: string;
  category: string;
  minAge: number;
  maxAge: number;
  totalPicks: number;
  dominantChoiceId: string;
  dominantSharePct: number;
  normalizedEntropy: number;
  choiceShares: Array<{ choiceId: string; sharePct: number }>;
}

export interface BlindSpotEventReport {
  eventId: string;
  category: string;
  minAge: number;
  maxAge: number;
  priority: number;
  exposures: number;
}

export interface EndingDistributionRow {
  endingId: EndingId;
  title: string;
  category: string;
  count: number;
  sharePct: number;
}

export interface DiagnosisBottleneck {
  rank: number;
  axis: 'choice_dilemma' | 'event_coverage' | 'ending_diversity' | 'economic_realism' | 'human_engagement';
  severity: number;
  targetId: string;
  summary: string;
  suggestedDirection: string;
}

export interface FitnessScoreBreakdown {
  totalScore: number;
  choiceDilemmaScore: number;
  eventCoverageScore: number;
  endingDiversityScore: number;
  economicRealismScore: number;
  humanEngagementScore: number | null;
  liveEngagementIncluded: boolean;
  liveWeight: number;
}

export interface DiagnosisReport {
  generatedAt: string;
  runs: number;
  eventPoolSize: number;
  personaCounts: Record<PersonaId, number>;
  liveTelemetryMode: 'blended' | 'bot_only';
  liveRuns: number;
  liveVotes: number;
  fitness: FitnessScoreBreakdown;
  metrics: {
    avgChoiceNormalizedEntropy: number;
    evaluatedChoiceEvents: number;
    skewedEventCount: number;
    exposedEventCount: number;
    zeroExposureEventCount: number;
    reachedEndingsCount: number;
    maxEndingSharePct: number;
    maxEndingId: EndingId;
    age38Stat97PlusRatePct: number;
    age38AvgCareer: number;
    age38AvgLiteracy: number;
    tierMedianNetWorthMan: Record<BirthTierId, number>;
    middleMedianNetWorthMan: number;
    tierMonotonicPairs: number;
    lowerUpwardMobilityRatePct: number;
    over10EokRatePct: number;
    safetyFamilyBankruptcyRatePct: number;
    arcEntryRatePct: number;
    arcCompletionRatePct: number;
    invariantErrorCount: number;
    liveCompletionRatePct: number | null;
    livePeakDropBucket: string | null;
    livePositiveReactionRatePct: number | null;
  };
  topBottlenecks: DiagnosisBottleneck[];
  skewedEvents: SkewedEventReport[];
  zeroExposureEvents: BlindSpotEventReport[];
  rareExposureEvents: BlindSpotEventReport[];
  endingDistribution: EndingDistributionRow[];
  sampleInvariantErrors: string[];
}

export interface EvaluateSimulationOptions {
  runs?: number;
  seedOffset?: number;
  offline?: boolean;
  siteUrl?: string;
  ingestToken?: string;
  liveTelemetryOverride?: InvestorLifeTelemetrySummary | null;
  tuningOverride?: InvestorLifeTuningConfig;
  generatedEventsOverride?: readonly LifeEventDefinition[];
  fetchFn?: typeof fetch;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function round2(val: number): number {
  return Number(val.toFixed(2));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

function normalizedShannonEntropy(probabilities: number[], numCategories: number): number {
  if (numCategories <= 1) return 1;
  let h = 0;
  for (const p of probabilities) {
    if (p > 0) {
      h -= p * Math.log2(p);
    }
  }
  const maxH = Math.log2(numCategories);
  return maxH > 0 ? clamp(h / maxH, 0, 1) : 1;
}

export function deterministicRunSeed(runIndex: number): number {
  const s = (Math.imul(runIndex + 1, 2654435761) ^ 0x5bf03635) >>> 0;
  return s === 0 ? 0x9e3779b9 : s;
}

export async function fetchRemoteLiveTelemetry(options: {
  offline?: boolean;
  siteUrl?: string;
  ingestToken?: string;
  fetchFn?: typeof fetch;
}): Promise<InvestorLifeTelemetrySummary | null> {
  if (options.offline) return null;
  const siteUrl = (options.siteUrl ?? process.env.PROD_SITE_URL ?? '').trim().replace(/\/+$/, '');
  const token = (options.ingestToken ?? process.env.INGEST_API_TOKEN ?? '').trim();
  if (!siteUrl || !token) return null;

  const fetchImpl = options.fetchFn ?? fetch;
  try {
    const res = await fetchImpl(`${siteUrl}/api/investor-life/telemetry`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as InvestorLifeTelemetrySummary;
    if (!json || typeof json !== 'object' || !json.funnel || !json.reactions) return null;
    return json;
  } catch {
    return null;
  }
}

export function evaluateSimulationSync(options: {
  runs?: number;
  seedOffset?: number;
  liveTelemetry?: InvestorLifeTelemetrySummary | null;
  tuningOverride?: InvestorLifeTuningConfig;
  generatedEventsOverride?: readonly LifeEventDefinition[];
}): DiagnosisReport {
  const runs = Math.max(12, Math.floor(options.runs ?? 5000));
  const seedOffset = Math.max(0, Math.floor(options.seedOffset ?? 0));
  const liveTelemetry = options.liveTelemetry ?? null;

  return withInvestorLifeRuntimeConfig(
    {
      tuning: options.tuningOverride,
      generatedEvents: options.generatedEventsOverride,
    },
    () => {
      const activeEvents = getActiveLifeEvents();
      const eventExposure = new Map<string, number>();
      const strategicPicks = new Map<string, Map<string, number>>();
      for (const ev of activeEvents) {
        eventExposure.set(ev.id, 0);
        strategicPicks.set(ev.id, new Map<string, number>());
      }

      const personaCounts: Record<PersonaId, number> = {
        random_explorer: 0,
        income_climber: 0,
        literacy_compounder: 0,
        risk_gambler: 0,
        safety_family: 0,
        adaptive_human: 0,
      };

      const endingCounts = Object.fromEntries(
        ENDING_IDS.map((id) => [id, 0]),
      ) as Record<EndingId, number>;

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
        let turns = 0;

        while (state.phase === 'playing' && turns < 60 && state.currentEvent) {
          if (!recordedAge38 && state.age === 38) {
            recordedAge38 = true;
            age38Reached += 1;
            age38CareerSum += state.stats.career;
            age38LiteracySum += state.stats.literacy;
            if (state.stats.career >= 97 || state.stats.literacy >= 97) {
              age38Stat97Plus += 1;
            }
          }

          const pre = persona.decidePreTurnActions(state, botRng);
          state = pre.state;
          botRng = pre.rngState;

          const ev = state.currentEvent;
          if (!ev) break;

          if (seenInRun.has(ev.id)) {
            recordInvariantError(`Duplicate event ${ev.id} in seed ${seed}`);
          }
          seenInRun.add(ev.id);
          eventExposure.set(ev.id, (eventExposure.get(ev.id) ?? 0) + 1);

          const choices = getVisibleChoices(ev, state, state.currentMarket);
          if (choices.length < 3) {
            recordInvariantError(`Event ${ev.id} offered ${choices.length} choices at age ${state.age}`);
          }

          const picked = persona.pickChoice(state, ev.id, choices, botRng);
          botRng = picked.rngState;

          if (persona.isStrategic) {
            const counts = strategicPicks.get(ev.id);
            if (counts) {
              counts.set(picked.choice.id, (counts.get(picked.choice.id) ?? 0) + 1);
            }
          }

          state = resolveYearlyChoice(state, picked.choice.id);
          turns += 1;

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
          recordInvariantError(`Run failed to terminate within 60 turns for seed ${seed}`);
          continue;
        }

        const endingId = state.result.ending.id;
        endingCounts[endingId] += 1;
        completedCount += 1;
        netWorthByTier[state.profile.birthTier].push(state.result.finalNetWorthMan);

        if (state.result.finalNetWorthMan >= 100000) {
          over10EokCount += 1;
        }
        if (persona.id === 'safety_family') {
          safetyFamilyTotal += 1;
          if (state.endReason === 'bankruptcy' || endingId === 'margin_night_bankrupt') {
            safetyFamilyBankrupt += 1;
          }
        }
        if (state.activeArcIds.length > 0) {
          arcEnteredRuns += 1;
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

      // Build live telemetry lookup
      const liveRuns = liveTelemetry?.funnel.totalRuns ?? 0;
      const liveVotes = liveTelemetry?.reactions.totalVotes ?? 0;
      const liveWeight = liveRuns > 0 ? Math.min(0.7, liveRuns / 500) : 0;
      const liveChoiceMap = new Map<string, Map<string, number>>();
      if (liveTelemetry) {
        for (const item of liveTelemetry.choices) {
          const m = new Map<string, number>();
          for (const ch of item.choices) {
            m.set(ch.choiceId, ch.pickCount);
          }
          liveChoiceMap.set(item.eventId, m);
        }
      }

      // 1. Choice Dilemma Score (25 pts)
      const skewedEvents: SkewedEventReport[] = [];
      let entropySum = 0;
      let evaluatedChoiceEvents = 0;

      for (const ev of activeEvents) {
        const botMap = strategicPicks.get(ev.id) ?? new Map<string, number>();
        const botTotal = [...botMap.values()].reduce((a, b) => a + b, 0);
        const liveMap = liveChoiceMap.get(ev.id);
        const liveTotal = liveMap ? [...liveMap.values()].reduce((a, b) => a + b, 0) : 0;

        if (botTotal < 10 && liveTotal < 5) continue;
        evaluatedChoiceEvents += 1;

        const useBlend = liveTotal >= 5 && liveWeight > 0 && botTotal > 0;
        const useLiveOnly = liveTotal >= 5 && botTotal === 0;
        const probs: number[] = [];
        const choiceShares: Array<{ choiceId: string; sharePct: number }> = [];
        let dominantChoiceId = ev.choices[0]!.id;
        let dominantShare = -1;

        for (const ch of ev.choices) {
          const pBot = botTotal > 0 ? (botMap.get(ch.id) ?? 0) / botTotal : 0;
          const pLive = liveTotal > 0 ? (liveMap?.get(ch.id) ?? 0) / liveTotal : 0;
          const p = useLiveOnly
            ? pLive
            : useBlend
              ? (1 - liveWeight) * pBot + liveWeight * pLive
              : pBot;
          probs.push(p);
          choiceShares.push({ choiceId: ch.id, sharePct: Number((p * 100).toFixed(1)) });
          if (p > dominantShare) {
            dominantShare = p;
            dominantChoiceId = ch.id;
          }
        }

        const normH = normalizedShannonEntropy(probs, ev.choices.length);
        entropySum += normH;

        if (dominantShare >= 0.82) {
          skewedEvents.push({
            eventId: ev.id,
            category: ev.category,
            minAge: ev.minAge,
            maxAge: ev.maxAge,
            totalPicks: botTotal + liveTotal,
            dominantChoiceId,
            dominantSharePct: Number((dominantShare * 100).toFixed(1)),
            normalizedEntropy: round2(normH),
            choiceShares: choiceShares.sort((a, b) => b.sharePct - a.sharePct),
          });
        }
      }

      skewedEvents.sort(
        (a, b) =>
          b.dominantSharePct - a.dominantSharePct ||
          a.normalizedEntropy - b.normalizedEntropy ||
          b.totalPicks - a.totalPicks,
      );

      const avgChoiceNormalizedEntropy =
        evaluatedChoiceEvents > 0 ? entropySum / evaluatedChoiceEvents : 0;
      const skewedRate =
        evaluatedChoiceEvents > 0 ? skewedEvents.length / evaluatedChoiceEvents : 0;
      const choiceDilemmaScore = round2(
        clamp(25 * (0.7 * avgChoiceNormalizedEntropy + 0.3 * (1 - skewedRate)), 0, 25),
      );

      // 2. Event Coverage Score (20 pts)
      const zeroExposureEvents: BlindSpotEventReport[] = [];
      const rareExposureEvents: BlindSpotEventReport[] = [];
      const healthyThreshold = Math.max(2, Math.floor(runs * 0.001));
      let exposedEventCount = 0;
      let healthyExposureCount = 0;
      let overExposedNonMilestone = 0;

      for (const ev of activeEvents) {
        const exp = eventExposure.get(ev.id) ?? 0;
        if (exp > 0) exposedEventCount += 1;
        if (exp >= healthyThreshold) healthyExposureCount += 1;

        if (exp === 0) {
          zeroExposureEvents.push({
            eventId: ev.id,
            category: ev.category,
            minAge: ev.minAge,
            maxAge: ev.maxAge,
            priority: ev.priority ?? 40,
            exposures: 0,
          });
        } else if (exp < healthyThreshold) {
          rareExposureEvents.push({
            eventId: ev.id,
            category: ev.category,
            minAge: ev.minAge,
            maxAge: ev.maxAge,
            priority: ev.priority ?? 40,
            exposures: exp,
          });
        }

        const isUniversalMilestone = ev.minAge === ev.maxAge || (ev.priority ?? 40) >= 92;
        if (!isUniversalMilestone && exp / runs > 0.65) {
          overExposedNonMilestone += 1;
        }
      }

      const exposedRate = activeEvents.length > 0 ? exposedEventCount / activeEvents.length : 0;
      const healthyRate = activeEvents.length > 0 ? healthyExposureCount / activeEvents.length : 0;
      const overExposedPenalty = Math.min(4, overExposedNonMilestone * 0.6);
      const eventCoverageScore = round2(
        clamp(20 * (0.65 * exposedRate + 0.35 * healthyRate) - overExposedPenalty, 0, 20),
      );

      // 3. Ending Diversity Score (20 pts)
      const totalEndingsObserved = ENDING_IDS.reduce((acc, id) => acc + endingCounts[id], 0);
      const endingDistribution: EndingDistributionRow[] = ENDING_IDS.map((id) => {
        const count = endingCounts[id];
        const def = ENDING_BY_ID[id];
        return {
          endingId: id,
          title: def.title,
          category: def.category,
          count,
          sharePct:
            totalEndingsObserved > 0
              ? Number(((count / totalEndingsObserved) * 100).toFixed(2))
              : 0,
        };
      }).sort((a, b) => b.count - a.count || a.endingId.localeCompare(b.endingId));

      const endingProbs = ENDING_IDS.map((id) =>
        totalEndingsObserved > 0 ? endingCounts[id] / totalEndingsObserved : 0,
      );
      const endingEntropyNorm = normalizedShannonEntropy(endingProbs, INVESTOR_LIFE_ENDINGS.length);
      const reachedEndingsCount = ENDING_IDS.filter((id) => endingCounts[id] > 0).length;
      const reachedEndingRate = reachedEndingsCount / INVESTOR_LIFE_ENDINGS.length;
      const topEnding = endingDistribution[0]!;
      const maxEndingShare = totalEndingsObserved > 0 ? topEnding.count / totalEndingsObserved : 0;
      const monopolyPenalty = maxEndingShare > 0.28 ? (maxEndingShare - 0.28) * 35 : 0;
      const endingDiversityScore = round2(
        clamp(20 * (0.65 * endingEntropyNorm + 0.35 * reachedEndingRate) - monopolyPenalty, 0, 20),
      );

      // 4. Economic Realism Score (20 pts)
      const age38Stat97PlusRate = age38Reached > 0 ? age38Stat97Plus / age38Reached : 0;
      const age38Score =
        age38Stat97PlusRate <= 0.05
          ? 5
          : clamp(5 - (age38Stat97PlusRate - 0.05) * 25, 0, 5);

      const tierMedianNetWorthMan = Object.fromEntries(
        BIRTH_TIER_IDS.map((tier) => [tier, median(netWorthByTier[tier])]),
      ) as Record<BirthTierId, number>;

      let tierMonotonicPairs = 0;
      for (let idx = 0; idx < BIRTH_TIER_IDS.length - 1; idx += 1) {
        const highTier = BIRTH_TIER_IDS[idx]!;
        const lowTier = BIRTH_TIER_IDS[idx + 1]!;
        if (tierMedianNetWorthMan[highTier] >= tierMedianNetWorthMan[lowTier]) {
          tierMonotonicPairs += 1;
        }
      }
      const monotonicScore = (tierMonotonicPairs / 4) * 5;

      const lowerUpwardMobilityRate = lowerTotal > 0 ? lowerUpwardSuccess / lowerTotal : 0;
      const over10EokRate = completedCount > 0 ? over10EokCount / completedCount : 0;
      const safetyFamilyBankruptcyRate =
        safetyFamilyTotal > 0 ? safetyFamilyBankrupt / safetyFamilyTotal : 0;
      const arcEntryRate = completedCount > 0 ? arcEnteredRuns / completedCount : 0;
      const arcCompletionRate = completedCount > 0 ? arcCompletedRuns / completedCount : 0;

      // Realistic Korean strategy difficulty band: 12%~28% full marks, penalized below 8% or above 32%
      let mobilityScore = 5;
      if (lowerUpwardMobilityRate < 0.08) {
        mobilityScore = clamp((lowerUpwardMobilityRate / 0.08) * 3.5, 0, 3.5);
      } else if (lowerUpwardMobilityRate < 0.12) {
        mobilityScore = clamp(3.5 + ((lowerUpwardMobilityRate - 0.08) / 0.04) * 1.5, 3.5, 5);
      } else if (lowerUpwardMobilityRate > 0.32) {
        mobilityScore = clamp(4.2 - (lowerUpwardMobilityRate - 0.32) * 12, 0, 4.2);
      } else if (lowerUpwardMobilityRate > 0.28) {
        mobilityScore = clamp(5 - ((lowerUpwardMobilityRate - 0.28) / 0.04) * 0.8, 4.2, 5);
      }

      const invariantScore = invariantErrorCount === 0 ? 5 : 0;
      const economicRealismScore = round2(
        clamp(age38Score + monotonicScore + mobilityScore + invariantScore, 0, 20),
      );

      // 5. Human Engagement Score (15 pts when liveRuns >= 20, else normalize 4 axes to 100)
      let humanEngagementScore: number | null = null;
      let liveCompletionRatePct: number | null = null;
      let livePeakDropBucket: string | null = null;
      let livePositiveReactionRatePct: number | null = null;
      const liveEngagementIncluded = liveRuns >= 20 && liveTelemetry !== null;

      if (liveTelemetry && liveRuns > 0) {
        liveCompletionRatePct = liveTelemetry.funnel.completionRatePct;
        const abandonedBuckets = [...liveTelemetry.funnel.buckets]
          .filter((b) => b.abandoned > 0)
          .sort((a, b) => b.abandoned - a.abandoned);
        if (abandonedBuckets.length > 0) {
          livePeakDropBucket = abandonedBuckets[0]!.ageBucket;
        }
        if (liveVotes > 0) {
          livePositiveReactionRatePct = Number(
            (
              ((liveTelemetry.reactions.byCode.fun + liveTelemetry.reactions.byCode.moved) /
                liveVotes) *
              100
            ).toFixed(1),
          );
        }
      }

      let totalScore: number;
      if (liveEngagementIncluded && liveTelemetry) {
        const compRate = liveTelemetry.funnel.completedRuns / Math.max(1, liveRuns);
        const compPts = clamp((compRate / 0.6) * 6, 0, 6);

        const totalAband = liveTelemetry.funnel.abandonedRuns;
        const peakAbandCount = liveTelemetry.funnel.buckets.reduce(
          (m, b) => Math.max(m, b.abandoned),
          0,
        );
        const peakDropShare = totalAband > 0 ? peakAbandCount / totalAband : 0;
        const dropPts =
          peakDropShare <= 0.3 ? 4 : clamp(4 - (peakDropShare - 0.3) * 10, 0, 4);

        const posPts =
          liveVotes >= 10
            ? clamp(
                ((liveTelemetry.reactions.byCode.fun + liveTelemetry.reactions.byCode.moved) /
                  liveVotes) *
                  5,
                0,
                5,
              )
            : 3.5;

        humanEngagementScore = round2(clamp(compPts + dropPts + posPts, 0, 15));
        totalScore = round2(
          choiceDilemmaScore +
            eventCoverageScore +
            endingDiversityScore +
            economicRealismScore +
            humanEngagementScore,
        );
      } else {
        const sum4 =
          choiceDilemmaScore + eventCoverageScore + endingDiversityScore + economicRealismScore;
        totalScore = round2((sum4 / 85) * 100);
      }

      // Extract TOP 5 priority bottlenecks
      const candidates: Array<Omit<DiagnosisBottleneck, 'rank'>> = [];

      if (invariantErrorCount > 0) {
        candidates.push({
          axis: 'economic_realism',
          severity: 100,
          targetId: 'engine_invariants',
          summary: `시뮬레이션 불변식 오류 ${invariantErrorCount}건 발생 (${sampleInvariantErrors[0] ?? ''})`,
          suggestedDirection: '엔진 잔고·중복 사건·배분 합계 불변식 즉시 복구',
        });
      }

      for (const sk of skewedEvents.slice(0, 3)) {
        candidates.push({
          axis: 'choice_dilemma',
          severity: Math.round(sk.dominantSharePct),
          targetId: sk.eventId,
          summary: `${sk.eventId} 선택지 ${sk.dominantChoiceId} 쏠림 ${sk.dominantSharePct}% (엔트로피 ${sk.normalizedEntropy})`,
          suggestedDirection: `choiceStatOverrides로 비주류 선택지 보상을 보강해 가짜 딜레마 해소`,
        });
      }

      if (zeroExposureEvents.length > 0) {
        const sampleIds = zeroExposureEvents.slice(0, 5).map((e) => e.eventId);
        candidates.push({
          axis: 'event_coverage',
          severity: Math.min(92, 60 + zeroExposureEvents.length * 2),
          targetId: sampleIds.join(', '),
          summary: `노출 0건 사각 사건 ${zeroExposureEvents.length}개 (${sampleIds.join(', ')})`,
          suggestedDirection: 'eventWeightOverrides 상향 또는 사각 구간 조건 완화·선언형 사건 보강',
        });
      }

      if (maxEndingShare > 0.22) {
        candidates.push({
          axis: 'ending_diversity',
          severity: Math.round(55 + (maxEndingShare - 0.22) * 150),
          targetId: topEnding.endingId,
          summary: `단일 결말 ${topEnding.endingId}(${topEnding.title}) 비중 ${topEnding.sharePct}% 집중`,
          suggestedDirection: '결말 분포 편중 완화를 위해 스탯 체감·소득 감쇠 또는 사건 가중치 분산',
        });
      }

      const deadEndings = endingDistribution.filter((e) => e.count === 0);
      if (deadEndings.length > 0) {
        const sampleDead = deadEndings.slice(0, 4).map((e) => e.endingId);
        candidates.push({
          axis: 'ending_diversity',
          severity: Math.min(88, 52 + deadEndings.length * 4),
          targetId: sampleDead.join(', '),
          summary: `${runs}판 자연 플레이 미도달 결말 ${deadEndings.length}종 (${sampleDead.join(', ')})`,
          suggestedDirection: '해당 결말 연결 사건 가중치 상향 또는 선언형 분기 사건 추가',
        });
      }

      if (age38Stat97PlusRate > 0.05) {
        candidates.push({
          axis: 'economic_realism',
          severity: Math.round(65 + age38Stat97PlusRate * 80),
          targetId: 'stat_scaling_age38',
          summary: `38세 조기 스탯 97+ 포화 비율 ${(age38Stat97PlusRate * 100).toFixed(1)}%`,
          suggestedDirection: 'tuning.json statScaling 70+ 구간 계수 하향 조정',
        });
      }

      if (tierMonotonicPairs < 4) {
        candidates.push({
          axis: 'economic_realism',
          severity: 80,
          targetId: 'tier_monotonicity',
          summary: `출발 분위별 순자산 중앙값 단조성 ${tierMonotonicPairs}/4 구간 유지`,
          suggestedDirection: '소득 감쇠 및 출발 분위별 현금흐름 밸런스 재조정',
        });
      }

      if (lowerTotal > 0 && (lowerUpwardMobilityRate < 0.08 || lowerUpwardMobilityRate > 0.32)) {
        const pct = round2(lowerUpwardMobilityRate * 100);
        candidates.push({
          axis: 'economic_realism',
          severity: lowerUpwardMobilityRate < 0.08 ? 82 : 76,
          targetId: 'lower_upward_mobility',
          summary: `하위 출발층 5억 이상 달성 비율 ${pct}% (권장 범위 12~28%)`,
          suggestedDirection:
            lowerUpwardMobilityRate > 0.32
              ? '소득 감쇠·생활비·선택지 기회비용 강화로 현실적 난이도 조정'
              : '하위 출발층 역전 기회 사건 가중치 상향',
        });
      }

      if (liveEngagementIncluded && livePeakDropBucket) {
        candidates.push({
          axis: 'human_engagement',
          severity: 84,
          targetId: `funnel_${livePeakDropBucket}`,
          summary: `실유저 최다 이탈 구간 ${livePeakDropBucket}세 (전체 완주율 ${liveCompletionRatePct ?? 0}%)`,
          suggestedDirection: `${livePeakDropBucket}세 구간에 흥미로운 분기 사건 보강 및 반복 사건 비중 축소`,
        });
      }

      if (liveEngagementIncluded && liveTelemetry && liveVotes >= 10) {
        const predictableEndings = liveTelemetry.reactions.byEnding
          .filter((e) => e.total >= 5 && e.predictable / e.total >= 0.45)
          .sort((a, b) => b.predictable / b.total - a.predictable / a.total);
        if (predictableEndings[0]) {
          const pe = predictableEndings[0];
          candidates.push({
            axis: 'human_engagement',
            severity: 82,
            targetId: pe.endingId,
            summary: `엔딩 ${pe.endingId}의 뻔했다 반응 비율 ${((pe.predictable / pe.total) * 100).toFixed(1)}%`,
            suggestedDirection: '해당 결말 직전 중반 사건 다양성과 반전 선택지 보강',
          });
        }
      }

      const topBottlenecks: DiagnosisBottleneck[] = candidates
        .sort((a, b) => b.severity - a.severity)
        .slice(0, 5)
        .map((item, idx) => ({ ...item, rank: idx + 1 }));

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
          evaluatedChoiceEvents,
          skewedEventCount: skewedEvents.length,
          exposedEventCount,
          zeroExposureEventCount: zeroExposureEvents.length,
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
          invariantErrorCount,
          liveCompletionRatePct,
          livePeakDropBucket,
          livePositiveReactionRatePct,
        },
        topBottlenecks,
        skewedEvents: skewedEvents.slice(0, 20),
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

  return evaluateSimulationSync({
    runs: options.runs,
    seedOffset: options.seedOffset,
    liveTelemetry,
    tuningOverride: options.tuningOverride,
    generatedEventsOverride: options.generatedEventsOverride,
  });
}

export function formatDiagnosisMarkdown(report: DiagnosisReport): string {
  const lines: string[] = [];
  lines.push('# 투자자 인생 시뮬레이션 진단 리포트');
  lines.push('');
  lines.push(
    `생성 시각 ${report.generatedAt} / 시뮬레이션 ${report.runs.toLocaleString('en-US')}판 / 전체 사건 ${report.eventPoolSize}종 / 신호 모드 ${report.liveTelemetryMode === 'blended' ? `하이브리드 (실유저 ${report.liveRuns}판, 가중치 ${report.fitness.liveWeight})` : '봇 단독'}`,
  );
  lines.push('');

  lines.push('## 시뮬레이션 건강도 점수');
  lines.push('');
  lines.push('| 항목 | 점수 | 만점 | 핵심 수치 |');
  lines.push('| --- | ---: | ---: | --- |');
  lines.push(`| 종합 건강도 | **${report.fitness.totalScore}** | 100 | ${report.fitness.liveEngagementIncluded ? '5축 합산' : '4축 85점 기준 100점 정규화'} |`);
  lines.push(`| 선택지 딜레마 | ${report.fitness.choiceDilemmaScore} | 25 | 평균 엔트로피 ${report.metrics.avgChoiceNormalizedEntropy}, 쏠림 사건 ${report.metrics.skewedEventCount}건 |`);
  lines.push(`| 사건 노출 커버리지 | ${report.fitness.eventCoverageScore} | 20 | 노출 ${report.metrics.exposedEventCount}/${report.eventPoolSize}종, 미노출 ${report.metrics.zeroExposureEventCount}종 |`);
  lines.push(`| 결말 다양성 | ${report.fitness.endingDiversityScore} | 20 | 자연 도달 ${report.metrics.reachedEndingsCount}/${INVESTOR_LIFE_ENDINGS.length}종, 최대 비중 ${report.metrics.maxEndingSharePct}% (${report.metrics.maxEndingId}) |`);
  lines.push(`| 경제 현실성 | ${report.fitness.economicRealismScore} | 20 | 중위 중앙값 ${report.metrics.middleMedianNetWorthMan.toLocaleString('en-US')}만, 10억+ ${report.metrics.over10EokRatePct}%, 하위층 5억+ ${report.metrics.lowerUpwardMobilityRatePct}%, 안정형 파산 ${report.metrics.safetyFamilyBankruptcyRatePct}%, 38세 97+ ${report.metrics.age38Stat97PlusRatePct}%, 단조성 ${report.metrics.tierMonotonicPairs}/4, 아크 진입 ${report.metrics.arcEntryRatePct}%/완료 ${report.metrics.arcCompletionRatePct}%, 오류 ${report.metrics.invariantErrorCount}건 |`);
  lines.push(
    `| 실유저 참여도 | ${report.fitness.humanEngagementScore ?? '대기'} | 15 | ${report.fitness.liveEngagementIncluded ? `완주율 ${report.metrics.liveCompletionRatePct ?? 0}%, 긍정 반응 ${report.metrics.livePositiveReactionRatePct ?? 0}%` : `실유저 ${report.liveRuns}판 (20판 미만 미반영)`} |`,
  );
  lines.push('');

  lines.push('## 우선 개선 과제 TOP 5');
  lines.push('');
  if (report.topBottlenecks.length === 0) {
    lines.push('발견된 주요 병목이 없습니다.');
  } else {
    lines.push('| 순위 | 축 | 대상 | 진단 요약 | 개선 방향 |');
    lines.push('| ---: | --- | --- | --- | --- |');
    for (const b of report.topBottlenecks) {
      lines.push(`| ${b.rank} | ${b.axis} | \`${b.targetId}\` | ${b.summary} | ${b.suggestedDirection} |`);
    }
  }
  lines.push('');

  lines.push('## 쏠림 선택지 상위 사건');
  lines.push('');
  if (report.skewedEvents.length === 0) {
    lines.push('선택지 82% 이상 쏠림 사건이 없습니다.');
  } else {
    lines.push('| 사건 ID | 나이 | 지배 선택지 | 비중 | 엔트로피 | 표본 수 |');
    lines.push('| --- | --- | --- | ---: | ---: | ---: |');
    for (const sk of report.skewedEvents.slice(0, 12)) {
      lines.push(
        `| \`${sk.eventId}\` | ${sk.minAge}~${sk.maxAge}세 | \`${sk.dominantChoiceId}\` | ${sk.dominantSharePct}% | ${sk.normalizedEntropy} | ${sk.totalPicks} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 사각지대 미노출 사건');
  lines.push('');
  if (report.zeroExposureEvents.length === 0) {
    lines.push('미노출 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 분류 | 나이 | 우선순위 |');
    lines.push('| --- | --- | --- | ---: |');
    for (const ev of report.zeroExposureEvents.slice(0, 20)) {
      lines.push(`| \`${ev.eventId}\` | ${ev.category} | ${ev.minAge}~${ev.maxAge}세 | ${ev.priority} |`);
    }
  }
  lines.push('');

  lines.push('## 출발 분위별 순자산 중앙값');
  lines.push('');
  lines.push('| 출발 분위 | 60세 순자산 중앙값 (만 원) |');
  lines.push('| --- | ---: |');
  for (const tier of BIRTH_TIER_IDS) {
    lines.push(`| ${tier} | ${report.metrics.tierMedianNetWorthMan[tier].toLocaleString('en-US')} |`);
  }
  lines.push('');

  lines.push(`## ${INVESTOR_LIFE_ENDINGS.length}개 결말 분포`);
  lines.push('');
  lines.push('| 결말 ID | 결말명 | 분류 | 건수 | 비중 |');
  lines.push('| --- | --- | --- | ---: | ---: |');
  for (const row of report.endingDistribution) {
    lines.push(`| \`${row.endingId}\` | ${row.title} | ${row.category} | ${row.count} | ${row.sharePct}% |`);
  }
  lines.push('');

  return lines.join('\n');
}

export function writeDiagnosisReports(
  report: DiagnosisReport,
  repoRoot = resolveRepoRoot(),
): { jsonPath: string; mdPath: string } {
  const reportsDir = path.join(repoRoot, 'editorial', 'investor-life-reports');
  fs.mkdirSync(reportsDir, { recursive: true });
  const jsonPath = path.join(reportsDir, 'latest-diagnosis.json');
  const mdPath = path.join(reportsDir, 'latest-diagnosis.md');
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  fs.writeFileSync(mdPath, formatDiagnosisMarkdown(report), 'utf-8');
  return { jsonPath, mdPath };
}
