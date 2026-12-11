import fs from 'node:fs';
import path from 'node:path';
import { BIRTH_TIER_IDS, OPENING_EVENT_IDS } from '../../apps/web/src/lib/investor-life/birth.js';
import { ENDING_BY_ID, ENDING_IDS, INVESTOR_LIFE_ENDINGS } from '../../apps/web/src/lib/investor-life/endings.js';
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
import {
  LIFE_AXIS_IDS,
  LIFE_AXIS_LABELS,
  WEALTH_BAND_IDS,
  WEALTH_BAND_LABELS,
} from '../../apps/web/src/lib/investor-life/era-context.js';
import {
  auditCumulativeLedgerConsistency,
  auditHumanCommonSenseDilemma,
  auditOpenEndingConsistency,
  auditOutcomeTextConsistency,
  auditStoryImmersionConsistency,
  auditTurnLedgerAndBeatConsistency,
  detectChoiceContextMismatch,
  HUB_ACTION_CATALOG_IDS,
  type HumanDilemmaIssue,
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
import { runPersonaHubPeriod, STRATEGY_PERSONAS, type PersonaId } from './personas.js';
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

export type LowEntropyEventReport = SkewedEventReport;

export interface LowJsdEventReport {
  eventId: string;
  category: string;
  minAge: number;
  maxAge: number;
  activePersonas: number;
  totalPicks: number;
  personaJsd: number;
  normalizedEntropy: number;
  choiceShares: Array<{ choiceId: string; sharePct: number }>;
}

export interface DeadChoiceEventReport {
  eventId: string;
  category: string;
  minAge: number;
  maxAge: number;
  totalPicks: number;
  deadChoiceIds: string[];
  minUnconditionalSharePct: number;
  normalizedEntropy: number;
  choiceShares: Array<{ choiceId: string; sharePct: number }>;
}

export interface ConditionalChoiceAlert {
  eventId: string;
  choiceId: string;
  visibleCount: number;
  pickCount: number;
  conditionalPickRatePct: number;
  issue: 'never_visible' | 'dead_unlock' | 'dominant_unlock';
}

export interface ArcBalanceRow {
  arcId: string;
  entered: number;
  completed: number;
  completionRatePct: number;
  successCount: number;
  failCount: number;
  successRatePct: number;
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
    avgChoicePersonaJsd: number;
    evaluatedChoiceEvents: number;
    skewedEventCount: number;
    deadChoiceEventCount: number;
    conditionalChoiceAlertCount: number;
    exposedEventCount: number;
    zeroExposureEventCount: number;
    maxNonMilestoneExposurePct: number;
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
    avgTurns: number;
    minTurns: number;
    maxTurns: number;
    avgLifespanAll: number;
    avgLifespanPre1965: number;
    avgLifespanModern: number;
    avgLifespanFuture: number;
    retired60RatePct: number;
    cyberLongevityRatePct: number;
    uniqueOpenEndingTitles: number;
    openEndingConsistencyErrors: number;
    everydayAvgInvestDepth: number;
    investorAvgInvestDepth: number;
    lifeAxisCounts: Record<LifeAxisId, number>;
    wealthBandCounts: Record<WealthBandId, number>;
    debtWealthBandRatePct: number;
    seniorOnsetDebtCount: number;
    lifeAxisMaxSharePct: number;
    lifeAxisMinSharePct: number;
    lifeAxisNormalizedEntropy: number;
    lowEntropyEventCount: number;
    lowJsdEventCount: number;
    choiceContextMismatchCount: number;
    obviousDilemmaEventCount: number;
    outcomeConsistencyErrorCount: number;
    ledgerConsistencyErrorCount: number;
    storyImmersionErrorCount: number;
    invariantErrorCount: number;
    hubActionsTotal: number;
    hubActionsPerRun: number;
    hubActionsUsedDistinct: number;
    hubActionsCatalogSize: number;
    hubTopActionId: string;
    hubTopActionSharePct: number;
    hubUnusedActionIds: string[];
    liveCompletionRatePct: number | null;
    livePeakDropBucket: string | null;
    livePositiveReactionRatePct: number | null;
  };
  topBottlenecks: DiagnosisBottleneck[];
  skewedEvents: SkewedEventReport[];
  lowEntropyEvents: LowEntropyEventReport[];
  lowJsdEvents: LowJsdEventReport[];
  obviousDilemmaEvents: HumanDilemmaIssue[];
  deadChoiceEvents: DeadChoiceEventReport[];
  conditionalChoiceAlerts: ConditionalChoiceAlert[];
  arcBalanceSummary: ArcBalanceRow[];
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

function shannonEntropyBits(probabilities: number[]): number {
  let h = 0;
  for (const p of probabilities) {
    if (p > 0) {
      h -= p * Math.log2(p);
    }
  }
  return h;
}

function normalizedShannonEntropy(probabilities: number[], numCategories: number): number {
  if (numCategories <= 1) return 1;
  const maxH = Math.log2(numCategories);
  return maxH > 0 ? clamp(shannonEntropyBits(probabilities) / maxH, 0, 1) : 1;
}

export const FIXED_MILESTONE_IDS: ReadonlySet<string> = new Set<string>([
  ...OPENING_EVENT_IDS,
  'life_60_retirement_crossroad',
]);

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
      const lowEntropyEvents: LowEntropyEventReport[] = [];
      const lowJsdEvents: LowJsdEventReport[] = [];
      const deadChoiceEvents: DeadChoiceEventReport[] = [];
      const strategicPersonaIds = STRATEGY_PERSONAS.filter((p) => p.isStrategic).map((p) => p.id);
      let entropySum = 0;
      let jsdSum = 0;
      let jsdEvaluatedCount = 0;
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
        const deadChoiceIds: string[] = [];
        let dominantChoiceId = ev.choices[0]!.id;
        let dominantShare = -1;
        let minUnconditionalShare = 1;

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
          if (!ch.condition) {
            if (p < minUnconditionalShare) minUnconditionalShare = p;
            if (botTotal + liveTotal >= 15 && p < 0.02) {
              deadChoiceIds.push(ch.id);
            }
          }
        }

        const normH = normalizedShannonEntropy(probs, ev.choices.length);
        entropySum += normH;
        const sortedShares = [...choiceShares].sort((a, b) => b.sharePct - a.sharePct);
        const byPersona = personaPicks.get(ev.id);
        if (byPersona && ev.choices.length > 1) {
          const personaDists: number[][] = [];
          for (const pid of strategicPersonaIds) {
            const pm = byPersona.get(pid);
            if (!pm) continue;
            let pTot = 0;
            for (const c of pm.values()) pTot += c;
            if (pTot >= 5) {
              personaDists.push(ev.choices.map((ch) => (pm.get(ch.id) ?? 0) / pTot));
            }
          }
          if (personaDists.length >= 2) {
            const meanDist = ev.choices.map(
              (_, idx) => personaDists.reduce((acc, d) => acc + d[idx]!, 0) / personaDists.length,
            );
            const hMeanBits = shannonEntropyBits(meanDist);
            const avgPersonaHBits =
              personaDists.reduce((acc, d) => acc + shannonEntropyBits(d), 0) / personaDists.length;
            const maxJsdBits = Math.min(Math.log2(personaDists.length), Math.log2(ev.choices.length));
            const evJsd =
              maxJsdBits > 0 ? clamp((hMeanBits - avgPersonaHBits) / maxJsdBits, 0, 1) : 0;
            jsdSum += evJsd;
            jsdEvaluatedCount += 1;
            if (personaDists.length >= 3 && botTotal >= 25 && evJsd < 0.25) {
              lowJsdEvents.push({
                eventId: ev.id,
                category: ev.category,
                minAge: ev.minAge,
                maxAge: ev.maxAge,
                activePersonas: personaDists.length,
                totalPicks: botTotal,
                personaJsd: Number(evJsd.toFixed(3)),
                normalizedEntropy: Number(normH.toFixed(3)),
                choiceShares: sortedShares,
              });
            }
          }
        }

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
            choiceShares: sortedShares,
          });
        }

        if (normH < 0.75) {
          lowEntropyEvents.push({
            eventId: ev.id,
            category: ev.category,
            minAge: ev.minAge,
            maxAge: ev.maxAge,
            totalPicks: botTotal + liveTotal,
            dominantChoiceId,
            dominantSharePct: Number((dominantShare * 100).toFixed(1)),
            normalizedEntropy: Number(normH.toFixed(3)),
            choiceShares: sortedShares,
          });
        }

        if (deadChoiceIds.length > 0) {
          deadChoiceEvents.push({
            eventId: ev.id,
            category: ev.category,
            minAge: ev.minAge,
            maxAge: ev.maxAge,
            totalPicks: botTotal + liveTotal,
            deadChoiceIds,
            minUnconditionalSharePct: Number((minUnconditionalShare * 100).toFixed(1)),
            normalizedEntropy: round2(normH),
            choiceShares: sortedShares,
          });
        }
      }

      skewedEvents.sort(
        (a, b) =>
          b.dominantSharePct - a.dominantSharePct ||
          a.normalizedEntropy - b.normalizedEntropy ||
          b.totalPicks - a.totalPicks,
      );
      lowEntropyEvents.sort(
        (a, b) =>
          a.normalizedEntropy - b.normalizedEntropy ||
          b.totalPicks - a.totalPicks ||
          b.dominantSharePct - a.dominantSharePct,
      );
      lowJsdEvents.sort(
        (a, b) =>
          a.personaJsd - b.personaJsd ||
          b.totalPicks - a.totalPicks ||
          a.normalizedEntropy - b.normalizedEntropy,
      );
      deadChoiceEvents.sort(
        (a, b) =>
          a.minUnconditionalSharePct - b.minUnconditionalSharePct ||
          a.normalizedEntropy - b.normalizedEntropy ||
          b.totalPicks - a.totalPicks,
      );

      const avgChoiceNormalizedEntropy =
        evaluatedChoiceEvents > 0 ? entropySum / evaluatedChoiceEvents : 0;
      const avgChoicePersonaJsd = jsdEvaluatedCount > 0 ? jsdSum / jsdEvaluatedCount : 0;
      const skewedRate =
        evaluatedChoiceEvents > 0 ? skewedEvents.length / evaluatedChoiceEvents : 0;
      const choiceDilemmaScore = round2(
        clamp(25 * (0.7 * avgChoiceNormalizedEntropy + 0.3 * (1 - skewedRate)), 0, 25),
      );

      const conditionalChoiceAlerts: ConditionalChoiceAlert[] = [];
      for (const stat of conditionalStats.values()) {
        if (runs >= 500 && stat.visible === 0) {
          conditionalChoiceAlerts.push({
            eventId: stat.eventId,
            choiceId: stat.choiceId,
            visibleCount: 0,
            pickCount: 0,
            conditionalPickRatePct: 0,
            issue: 'never_visible',
          });
        } else if (stat.visible >= 25) {
          const rate = stat.picked / stat.visible;
          const ratePct = Number((rate * 100).toFixed(1));
          if (rate < 0.03) {
            conditionalChoiceAlerts.push({
              eventId: stat.eventId,
              choiceId: stat.choiceId,
              visibleCount: stat.visible,
              pickCount: stat.picked,
              conditionalPickRatePct: ratePct,
              issue: 'dead_unlock',
            });
          } else if (rate >= 0.95) {
            conditionalChoiceAlerts.push({
              eventId: stat.eventId,
              choiceId: stat.choiceId,
              visibleCount: stat.visible,
              pickCount: stat.picked,
              conditionalPickRatePct: ratePct,
              issue: 'dominant_unlock',
            });
          }
        }
      }
      conditionalChoiceAlerts.sort(
        (a, b) => a.conditionalPickRatePct - b.conditionalPickRatePct || b.visibleCount - a.visibleCount,
      );

      const arcBalanceSummary: ArcBalanceRow[] = [...arcCounters.entries()].map(([arcId, c]) => {
        const completed = c.successCount + c.failCount;
        return {
          arcId,
          entered: c.entered,
          completed,
          completionRatePct: c.entered > 0 ? round2((completed / c.entered) * 100) : 0,
          successCount: c.successCount,
          failCount: c.failCount,
          successRatePct: completed > 0 ? round2((c.successCount / completed) * 100) : 0,
        };
      });

      // 2. Event Coverage Score (20 pts)
      const zeroExposureEvents: BlindSpotEventReport[] = [];
      const rareExposureEvents: BlindSpotEventReport[] = [];
      const healthyThreshold = Math.max(2, Math.floor(runs * 0.001));
      let exposedEventCount = 0;
      let healthyExposureCount = 0;
      let overExposedNonMilestone = 0;
      let maxNonMilestoneExposureShare = 0;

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

        const isUniversalMilestone =
          FIXED_MILESTONE_IDS.has(ev.id) || ev.minAge === ev.maxAge || (ev.priority ?? 40) >= 92;
        if (!isUniversalMilestone) {
          const share = exp / runs;
          if (share > maxNonMilestoneExposureShare) {
            maxNonMilestoneExposureShare = share;
          }
          if (share > 0.65) {
            overExposedNonMilestone += 1;
          }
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

      const lifeAxisProbs = LIFE_AXIS_IDS.map((id) =>
        completedCount > 0 ? (lifeAxisCounts[id] ?? 0) / completedCount : 0,
      );
      const lifeAxisEntropyRaw = normalizedShannonEntropy(lifeAxisProbs, LIFE_AXIS_IDS.length);
      const lifeAxisNormalizedEntropy = round2(lifeAxisEntropyRaw);
      let lifeAxisMaxShare = 0;
      let lifeAxisMinShare = 1;
      let lifeAxisMaxId: LifeAxisId = LIFE_AXIS_IDS[0]!;
      let lifeAxisMinId: LifeAxisId = LIFE_AXIS_IDS[0]!;
      for (let idx = 0; idx < LIFE_AXIS_IDS.length; idx += 1) {
        const p = lifeAxisProbs[idx] ?? 0;
        if (p >= lifeAxisMaxShare) {
          lifeAxisMaxShare = p;
          lifeAxisMaxId = LIFE_AXIS_IDS[idx]!;
        }
        if (p <= lifeAxisMinShare) {
          lifeAxisMinShare = p;
          lifeAxisMinId = LIFE_AXIS_IDS[idx]!;
        }
      }
      const lifeAxisMaxSharePct = round2(lifeAxisMaxShare * 100);
      const lifeAxisMinSharePct = round2(lifeAxisMinShare * 100);
      const lifeAxisMonopolyPenalty =
        runs >= 500 && lifeAxisMaxShare > 0.2 ? (lifeAxisMaxShare - 0.2) * 20 : 0;

      const endingDiversityScore = round2(
        clamp(
          20 * (0.55 * endingEntropyNorm + 0.35 * reachedEndingRate + 0.1 * lifeAxisEntropyRaw) -
            monopolyPenalty -
            lifeAxisMonopolyPenalty,
          0,
          20,
        ),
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

      const debtWealthBandRate =
        completedCount > 0 ? (wealthBandCounts.debt ?? 0) / completedCount : 0;
      const debtWealthBandRatePct = round2(debtWealthBandRate * 100);
      const debtRealismPenalty =
        runs >= 500 && debtWealthBandRate > 0.11
          ? clamp((debtWealthBandRate - 0.11) * 20, 0, 3)
          : runs >= 500 && debtWealthBandRate < 0.02
            ? clamp((0.02 - debtWealthBandRate) * 40, 0, 1)
            : 0;

      const invariantScore = invariantErrorCount === 0 ? 5 : 0;
      const economicRealismScore = round2(
        clamp(age38Score + monotonicScore + mobilityScore + invariantScore - debtRealismPenalty, 0, 20),
      );

      let hubActionsTotal = 0;
      let hubTopActionId = '';
      let hubTopActionCount = 0;
      for (const [actId, cnt] of hubActionUsage.entries()) {
        hubActionsTotal += cnt;
        if (cnt > hubTopActionCount) {
          hubTopActionCount = cnt;
          hubTopActionId = actId;
        }
      }
      const hubActionsCatalogSize = HUB_ACTION_CATALOG_IDS.length;
      const hubUnusedActionIds = HUB_ACTION_CATALOG_IDS.filter(
        (id) => (hubActionUsage.get(id) ?? 0) === 0,
      );
      const hubActionsUsedDistinct = hubActionsCatalogSize - hubUnusedActionIds.length;
      const hubActionsPerRun = completedCount > 0 ? round2(hubActionsTotal / completedCount) : 0;
      const hubTopActionSharePct =
        hubActionsTotal > 0 ? round2((hubTopActionCount / hubActionsTotal) * 100) : 0;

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
          suggestedDirection: `사건 트레이드오프 재설계 또는 choiceStatOverrides로 비주류 선택지 보상을 보강해 가짜 딜레마 해소`,
        });
      }

      const skewedIdSet = new Set(skewedEvents.map((s) => s.eventId));
      for (const dc of deadChoiceEvents.filter((d) => !skewedIdSet.has(d.eventId)).slice(0, 3)) {
        candidates.push({
          axis: 'choice_dilemma',
          severity: Math.round(68 - dc.minUnconditionalSharePct * 4),
          targetId: dc.eventId,
          summary: `${dc.eventId} 상시 선택지 ${dc.deadChoiceIds.join(', ')} 선택률 ${dc.minUnconditionalSharePct}% (엔트로피 ${dc.normalizedEntropy})`,
          suggestedDirection: '지배당하는 허수아비 선택지에 현실적 트레이드오프 보상 또는 확률 유혹 분기 부여',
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

      for (const ca of conditionalChoiceAlerts.slice(0, 2)) {
        candidates.push({
          axis: 'choice_dilemma',
          severity: ca.issue === 'never_visible' ? 72 : 62,
          targetId: `${ca.eventId}:${ca.choiceId}`,
          summary: `조건부 선택지 ${ca.eventId}:${ca.choiceId} 상태 이상 (${ca.issue}, 노출 ${ca.visibleCount}회 중 ${ca.conditionalPickRatePct}%)`,
          suggestedDirection: '해금 선택지가 100% 공짜 정답이거나 3% 미만 함정이 되지 않도록 트레이드오프 조정',
        });
      }

      if (maxEndingShare > 0.14) {
        candidates.push({
          axis: 'ending_diversity',
          severity: Math.round(55 + (maxEndingShare - 0.14) * 150),
          targetId: topEnding.endingId,
          summary: `단일 결말 ${topEnding.endingId}(${topEnding.title}) 비중 ${topEnding.sharePct}% 집중 (기준 14% 이하)`,
          suggestedDirection: '결말 분포 편중 완화를 위해 스탯 체감·소득 감쇠 또는 사건 가중치 분산',
        });
      }

      if (runs >= 500) {
        if (debtWealthBandRate > 0.11) {
          candidates.push({
            axis: 'economic_realism',
            severity: Math.min(94, Math.round(72 + (debtWealthBandRate - 0.11) * 180)),
            targetId: 'senior_debt_band_rate',
            summary: `최종 적자 결말(wealthBand=debt) 비율 ${debtWealthBandRatePct}% (권장 4~9%, 60세 흑자->노후 적자 ${seniorOnsetDebtCount}건)`,
            suggestedDirection:
              '노후 기초연금·소비 축소·무담보 적자 방지 및 바이오 시술 진입 조건을 정비해 60세 이후 비현실적 부채 누적 차단',
          });
        }
        if (lifeAxisMaxShare > 0.2 || lifeAxisMinShare < 0.04) {
          candidates.push({
            axis: 'ending_diversity',
            severity: Math.min(
              90,
              Math.round(
                68 +
                  Math.max(0, lifeAxisMaxShare - 0.2) * 160 +
                  Math.max(0, 0.04 - lifeAxisMinShare) * 200,
              ),
            ),
            targetId: lifeAxisMaxShare > 0.2 ? lifeAxisMaxId : lifeAxisMinId,
            summary: `개방형 생애축 편중 — 최대 ${lifeAxisMaxId} ${lifeAxisMaxSharePct}% (기준 18% 이하) / 최소 ${lifeAxisMinId} ${lifeAxisMinSharePct}% (기준 4.5% 이상)`,
            suggestedDirection:
              'open-ending.ts 생애축 가중치 중복 합산 제거 및 유입 사건 선택지 트레이드오프 균형화',
          });
        }
        if (avgChoiceNormalizedEntropy < 0.89) {
          const topLowIds = lowEntropyEvents.slice(0, 4).map((e) => e.eventId);
          candidates.push({
            axis: 'choice_dilemma',
            severity: Math.min(88, Math.round(66 + (0.89 - avgChoiceNormalizedEntropy) * 220)),
            targetId: topLowIds.join(', ') || 'choice_entropy',
            summary: `평균 선택지 엔트로피 ${round2(avgChoiceNormalizedEntropy)} (목표 0.90+, 0.75 미만 저엔트로피 ${lowEntropyEvents.length}건)`,
            suggestedDirection: `하위 저엔트로피 사건(${topLowIds.join(', ')})의 우위 선택지 기회비용 보강 및 비주류 선택지 균형 조정`,
          });
        }
        if (choiceContextMismatchCount > 0) {
          candidates.push({
            axis: 'choice_dilemma',
            severity: Math.min(92, 68 + Math.round(Math.log10(choiceContextMismatchCount + 1) * 10)),
            targetId: 'choice_context_mismatch',
            summary: `실행 중 상태-라벨 모순 선택지 노출 ${choiceContextMismatchCount}건 (무부채 상환·무주식 매도 등)`,
            suggestedDirection: '해당 선택지 라벨을 state 기반 동적 함수로 전환하고 무현금·무부채 분기 문구 정합성 확보',
          });
        }
        if (obviousDilemmaEvents.length > 0) {
          const ids = [...new Set(obviousDilemmaEvents.map((e) => e.eventId))].slice(0, 4);
          candidates.push({
            axis: 'choice_dilemma',
            severity: Math.min(88, 66 + obviousDilemmaEvents.length * 4),
            targetId: ids.join(', '),
            summary: `인간 상식 기준 뻔한 딜레마(일방 지배·함정·만장일치 정답) ${obviousDilemmaEvents.length}건 (${ids.join(', ')})`,
            suggestedDirection: '지배당하는 선택지의 현실 기회비용·보상을 보강하고 정답 쏠림 선택지에 체감 비용을 부여해 회색지대 딜레마 확보',
          });
        }
        if (outcomeConsistencyErrorCount > 0) {
          const ids = [...new Set(outcomeAuditViolations.map((v) => v.eventId))].slice(0, 4);
          candidates.push({
            axis: 'choice_dilemma',
            severity: Math.min(95, 74 + outcomeConsistencyErrorCount * 2),
            targetId: ids.join(', ') || 'outcome_text_consistency',
            summary: `결과 문구(outcomeText) 상태·수치 정합성 위반 ${outcomeConsistencyErrorCount}건 (${ids.join(', ')})`,
            suggestedDirection: '무현금 실패 분기·무부채 상환·무주식 매도 결과 문구를 실제 변동과 일치하게 분기 처리',
          });
        }
        if (ledgerConsistencyErrorCount > 0) {
          candidates.push({
            axis: 'economic_realism',
            severity: Math.min(96, 76 + ledgerConsistencyErrorCount * 3),
            targetId: 'cumulative_ledger_consistency',
            summary: `누적 장부·스킵 요약·파급 태그 정합성 위반 ${ledgerConsistencyErrorCount}건`,
            suggestedDirection: '누적 장부 보존 법칙과 연령·연금·시대 조건별 스킵 요약 및 파급 태그 규칙 보정',
          });
        }
        if (storyImmersionErrorCount > 0) {
          const ids = [...new Set(storyImmersionStaticViolations.map((v) => v.eventId))].slice(0, 4);
          candidates.push({
            axis: 'choice_dilemma',
            severity: Math.min(94, 72 + storyImmersionErrorCount * 3),
            targetId: ids.join(', ') || 'story_immersion_consistency',
            summary: `서사 몰입(인물·기억·복선·결과 비트) 정합성 위반 ${storyImmersionErrorCount}건`,
            suggestedDirection: '화자·조사·연령·시대·톤-헤드라인 불일치를 story-immersion.ts에서 제거',
          });
        }
        const severeLowJsd = lowJsdEvents.filter((e) => e.personaJsd < 0.16);
        if (severeLowJsd.length > 0) {
          const ids = severeLowJsd.slice(0, 4).map((e) => e.eventId);
          candidates.push({
            axis: 'choice_dilemma',
            severity: Math.min(76, 56 + severeLowJsd.length * 4),
            targetId: ids.join(', '),
            summary: `다중 페르소나 전략 분화 저하 사건(JSD < 0.16) ${severeLowJsd.length}건 (${ids.join(', ')})`,
            suggestedDirection: '선택지별 스탯·자산·리스크 축을 명확히 분리해 전략 페르소나별 의미 있는 선택 분화 확보',
          });
        }
        if (rareExposureEvents.length > 0) {
          const rareIds = rareExposureEvents.slice(0, 4).map((e) => e.eventId);
          candidates.push({
            axis: 'event_coverage',
            severity: Math.min(78, 56 + rareExposureEvents.length * 4),
            targetId: rareIds.join(', '),
            summary: `희소 노출 사건 ${rareExposureEvents.length}건 (${healthyThreshold}회 미만: ${rareIds.join(', ')})`,
            suggestedDirection: '희소 사건의 연령·연도 범위 및 우선순위·조건을 완화해 자연 노출 확보',
          });
        }
        if (runs >= 1000 && hubUnusedActionIds.length > 0) {
          candidates.push({
            axis: 'event_coverage',
            severity: Math.min(72, 52 + hubUnusedActionIds.length * 3),
            targetId: hubUnusedActionIds.slice(0, 4).join(', '),
            summary: `능동 허브 미사용 행동 ${hubUnusedActionIds.length}/${hubActionsCatalogSize}종 (${hubUnusedActionIds.slice(0, 4).join(', ')})`,
            suggestedDirection: '페르소나 허브 성향과 행동 효용을 정비해 전 허브 행동이 자연스럽게 선택되도록 균형화',
          });
        }
        if (runs >= 1000 && hubTopActionSharePct > 38) {
          candidates.push({
            axis: 'economic_realism',
            severity: Math.min(74, Math.round(54 + (hubTopActionSharePct - 38) * 1.5)),
            targetId: hubTopActionId || 'hub_action_concentration',
            summary: `능동 허브 단일 행동 ${hubTopActionId} 집중도 ${hubTopActionSharePct}% (권장 38% 이하)`,
            suggestedDirection: '반복 행동 체감 곡선 도입 및 허브 4축 행동 보상 다변화',
          });
        }
        if (runs >= 2000 && evaluatedChoiceEvents < activeEvents.length) {
          const missingEvalCount = activeEvents.length - evaluatedChoiceEvents;
          candidates.push({
            axis: 'event_coverage',
            severity: Math.min(72, 55 + missingEvalCount * 4),
            targetId: 'unevaluated_choice_events',
            summary: `전략 봇 표본 부족으로 선택지 딜레마 미평가 사건 ${missingEvalCount}건 (${evaluatedChoiceEvents}/${activeEvents.length})`,
            suggestedDirection: '미평가 사건의 조건·우선순위를 완화해 전략 봇 10회 이상 표본 확보',
          });
        }
        const lowReachEndings = endingDistribution.filter((e) => e.count > 0 && e.sharePct < 0.35);
        if (lowReachEndings.length > 0) {
          const sampleLow = lowReachEndings
            .slice(-4)
            .reverse()
            .map((e) => `${e.endingId}(${e.sharePct}%)`);
          candidates.push({
            axis: 'ending_diversity',
            severity: Math.min(76, 54 + lowReachEndings.length * 3),
            targetId: lowReachEndings
              .slice(-3)
              .reverse()
              .map((e) => e.endingId)
              .join(', '),
            summary: `하위 도달 결말 ${lowReachEndings.length}종 (< 0.35%: ${sampleLow.join(', ')})`,
            suggestedDirection: '은퇴 후 소득 초기화 등 v4.0 조건 충돌 해소 및 결말 판정 임계치 보정',
          });
        }
        if (tierMedianNetWorthMan.middle < 35000 || tierMedianNetWorthMan.middle > 42000) {
          candidates.push({
            axis: 'economic_realism',
            severity: 74,
            targetId: 'middle_median_net_worth',
            summary: `중위 출발 60세 순자산 중앙값 ${tierMedianNetWorthMan.middle.toLocaleString('en-US')}만 (권장 3.5~4.2억)`,
            suggestedDirection: '소득 감쇠·생활비·주거비 곡선을 조정해 중위 3.5~4.2억 기준선 유지',
          });
        }
        if (over10EokRate < 0.1 || over10EokRate > 0.15) {
          candidates.push({
            axis: 'economic_realism',
            severity: 70,
            targetId: 'over_10eok_rate',
            summary: `전체 10억 이상 달성률 ${round2(over10EokRate * 100)}% (권장 10~15%)`,
            suggestedDirection: '상위 복리 수익률과 고소득 감쇠 구간 균형 조정',
          });
        }
        if (safetyFamilyBankruptcyRate >= 0.06) {
          candidates.push({
            axis: 'economic_realism',
            severity: 85,
            targetId: 'safety_family_bankruptcy',
            summary: `안정 가족형 파산율 ${round2(safetyFamilyBankruptcyRate * 100)}% (기준 6% 미만)`,
            suggestedDirection: '주거비 DSR 안전장치 및 보수적 선택지 부채 함정 점검',
          });
        }
        for (const arc of arcBalanceSummary) {
          if (arc.entered >= 40 && arc.completionRatePct < 88) {
            candidates.push({
              axis: 'ending_diversity',
              severity: 66,
              targetId: `${arc.arcId}_completion`,
              summary: `연작 아크 ${arc.arcId} 완주율 저하 ${arc.completionRatePct}% (${arc.completed}/${arc.entered})`,
              suggestedDirection: '중도 파산·노령 지연으로 결말에 못 닿는 아크 부채 충격과 단계 간격 완화',
            });
          }
          if (arc.completed >= 40 && (arc.successRatePct < 28 || arc.successRatePct > 75)) {
            candidates.push({
              axis: 'ending_diversity',
              severity: 64,
              targetId: arc.arcId,
              summary: `연작 아크 ${arc.arcId} 성공률 편중 ${arc.successRatePct}% (${arc.successCount}/${arc.completed})`,
              suggestedDirection: '중간 단계 분기 난이도와 성공·실패 확률 보정으로 쌍둥이 결말 균형 확보',
            });
          }
        }
        if (maxNonMilestoneExposureShare > 0.65) {
          candidates.push({
            axis: 'event_coverage',
            severity: 62,
            targetId: 'non_milestone_overexposure',
            summary: `비고정 사건 최대 노출률 ${round2(maxNonMilestoneExposureShare * 100)}% (기준 65% 이하)`,
            suggestedDirection: '상위 과다 노출 일반 사건의 eventWeightOverrides 하향 분산',
          });
        }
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
  lines.push('# 투자 인생 시뮬레이션 진단 리포트');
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
  lines.push(`| 선택지 딜레마 | ${report.fitness.choiceDilemmaScore} | 25 | 평균 엔트로피 ${report.metrics.avgChoiceNormalizedEntropy}, 전략 분화 JSD ${report.metrics.avgChoicePersonaJsd}, 쏠림 ${report.metrics.skewedEventCount}건, 저엔트로피(<0.75) ${report.metrics.lowEntropyEventCount}건, 저분화(JSD<0.25) ${report.metrics.lowJsdEventCount}건, 사문화 ${report.metrics.deadChoiceEventCount}건, 해금 경보 ${report.metrics.conditionalChoiceAlertCount}건, 상태모순 ${report.metrics.choiceContextMismatchCount}건, 상식뻔함 ${report.metrics.obviousDilemmaEventCount}건 |`);
  lines.push(`| 사건 노출 커버리지 | ${report.fitness.eventCoverageScore} | 20 | 노출 ${report.metrics.exposedEventCount}/${report.eventPoolSize}종, 미노출 ${report.metrics.zeroExposureEventCount}종, 희소 ${report.rareExposureEvents.length}종, 비고정 최대 노출 ${report.metrics.maxNonMilestoneExposurePct}% |`);
  lines.push(`| 결말 다양성 | ${report.fitness.endingDiversityScore} | 20 | 자연 도달 ${report.metrics.reachedEndingsCount}/${INVESTOR_LIFE_ENDINGS.length}종, 최대 비중 ${report.metrics.maxEndingSharePct}% (${report.metrics.maxEndingId}), 생애축 엔트로피 ${report.metrics.lifeAxisNormalizedEntropy} (최대 ${report.metrics.lifeAxisMaxSharePct}% / 최소 ${report.metrics.lifeAxisMinSharePct}%) |`);
  lines.push(`| 경제 현실성 | ${report.fitness.economicRealismScore} | 20 | 중위 중앙값 ${report.metrics.middleMedianNetWorthMan.toLocaleString('en-US')}만, 10억+ ${report.metrics.over10EokRatePct}%, 하위층 5억+ ${report.metrics.lowerUpwardMobilityRatePct}%, 적자 결말 ${report.metrics.debtWealthBandRatePct}%, 안정형 파산 ${report.metrics.safetyFamilyBankruptcyRatePct}%, 38세 97+ ${report.metrics.age38Stat97PlusRatePct}%, 단조성 ${report.metrics.tierMonotonicPairs}/4, 아크 진입 ${report.metrics.arcEntryRatePct}%/완료 ${report.metrics.arcCompletionRatePct}%, 오류 ${report.metrics.invariantErrorCount}건 |`);
  lines.push(
    `| 실유저 참여도 | ${report.fitness.humanEngagementScore ?? '대기'} | 15 | ${report.fitness.liveEngagementIncluded ? `완주율 ${report.metrics.liveCompletionRatePct ?? 0}%, 긍정 반응 ${report.metrics.livePositiveReactionRatePct ?? 0}%` : `실유저 ${report.liveRuns}판 (20판 미만 미반영)`} |`,
  );
  lines.push('');

  lines.push('## v4.0 250년 생애·수명·몰입 지표');
  lines.push('');
  lines.push('| 지표 | 수치 | 비고 |');
  lines.push('| --- | --- | --- |');
  lines.push(`| 평균 진행 스텝 | ${report.metrics.avgTurns}회 (최소 ${report.metrics.minTurns}, 최대 ${report.metrics.maxTurns}) | 능동 허브 행동, 시간 경과, 돌발 사건 합산 기준 |`);
  lines.push(`| 평균 수명 (60세 은퇴 제외) | 전체 ${report.metrics.avgLifespanAll}세 | 1900~1964 ${report.metrics.avgLifespanPre1965}세 / 1965~2005 ${report.metrics.avgLifespanModern}세 / 2006~2026 ${report.metrics.avgLifespanFuture}세 |`);
  lines.push(`| 60세 은퇴 정산 / 100세+ 장수 | ${report.metrics.retired60RatePct}% / ${report.metrics.cyberLongevityRatePct}% | 선택 은퇴 및 먼 미래 생체 연장 |`);
  lines.push(`| 노후 적자 결말 (` + '`wealthBand=debt`' + `) | ${report.metrics.debtWealthBandRatePct}% (60세 흑자->노후 적자 ${report.metrics.seniorOnsetDebtCount}건) | 권장 4% ~ 9% |`);
  lines.push(`| 개방형 생애축 편중 | 최대 ${report.metrics.lifeAxisMaxSharePct}% / 최소 ${report.metrics.lifeAxisMinSharePct}% (정규화 엔트로피 ${report.metrics.lifeAxisNormalizedEntropy}) | 목표 최대 18% 이하, 최소 4.5% 이상 |`);
  lines.push(`| 열린 결말 고유 제목 / 모순 오류 | ${report.metrics.uniqueOpenEndingTitles}종 / ${report.metrics.openEndingConsistencyErrors}건 | 0건 필수 |`);
  lines.push(`| 결과 문구 / 누적 장부 / 서사 몰입 감사 | ${report.metrics.outcomeConsistencyErrorCount}건 / ${report.metrics.ledgerConsistencyErrorCount}건 / ${report.metrics.storyImmersionErrorCount}건 | 각 0건 필수 |`);
  lines.push(`| 자동 난이도 분화 (investDepth) | 일상형 ${report.metrics.everydayAvgInvestDepth} vs 투자형 ${report.metrics.investorAvgInvestDepth} | 선택 기반 자동 분화 |`);
  lines.push(`| 능동 허브 행동 다양성 | ${report.metrics.hubActionsUsedDistinct}/${report.metrics.hubActionsCatalogSize}종 (판당 ${report.metrics.hubActionsPerRun}회, 최다 \`${report.metrics.hubTopActionId}\` ${report.metrics.hubTopActionSharePct}%) | 미사용 ${report.metrics.hubUnusedActionIds.length}종 (최다 38% 이하 권장) |`);
  lines.push('');

  lines.push('## 최종 자산 구간 분포 및 노후 적자 요약');
  lines.push('');
  lines.push('| 자산 구간 ID | 라벨 | 건수 | 비중 |');
  lines.push('| --- | --- | ---: | ---: |');
  for (const bandId of WEALTH_BAND_IDS) {
    const cnt = report.metrics.wealthBandCounts[bandId] ?? 0;
    const pct = report.runs > 0 ? round2((cnt / report.runs) * 100) : 0;
    lines.push(`| \`${bandId}\` | ${WEALTH_BAND_LABELS[bandId]} | ${cnt} | ${pct}% |`);
  }
  lines.push('');
  lines.push(
    `적자 결말 총 ${report.metrics.wealthBandCounts.debt ?? 0}건(${report.metrics.debtWealthBandRatePct}%) 가운데 60세 시점 흑자였다가 노후(61세+) 적자로 전환된 사례는 ${report.metrics.seniorOnsetDebtCount}건입니다.`,
  );
  lines.push('');

  lines.push('## 10개 삶의 축 분포');
  lines.push('');
  lines.push('| 삶의 축 ID | 라벨 | 건수 | 비중 |');
  lines.push('| --- | --- | ---: | ---: |');
  for (const axisId of LIFE_AXIS_IDS) {
    const cnt = report.metrics.lifeAxisCounts[axisId] ?? 0;
    const pct = report.runs > 0 ? round2((cnt / report.runs) * 100) : 0;
    lines.push(`| \`${axisId}\` | ${LIFE_AXIS_LABELS[axisId]} | ${cnt} | ${pct}% |`);
  }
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

  lines.push('## 저엔트로피 사건 상위 목록 (정규화 엔트로피 0.75 미만)');
  lines.push('');
  if (report.lowEntropyEvents.length === 0) {
    lines.push('정규화 엔트로피 0.75 미만 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 분류 | 나이 | 지배 선택지 | 비중 | 엔트로피 | 표본 수 |');
    lines.push('| --- | --- | --- | --- | ---: | ---: | ---: |');
    for (const le of report.lowEntropyEvents.slice(0, 20)) {
      lines.push(
        `| \`${le.eventId}\` | ${le.category} | ${le.minAge}~${le.maxAge}세 | \`${le.dominantChoiceId}\` | ${le.dominantSharePct}% | ${le.normalizedEntropy} | ${le.totalPicks} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 전략 분화 저하 사건 상위 목록 (다중 페르소나 JSD 0.25 미만)');
  lines.push('');
  if (report.lowJsdEvents.length === 0) {
    lines.push('다중 페르소나 JSD 0.25 미만 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 분류 | 나이 | 활성 페르소나 | JSD | 엔트로피 | 표본 수 |');
    lines.push('| --- | --- | --- | ---: | ---: | ---: | ---: |');
    for (const lj of report.lowJsdEvents.slice(0, 20)) {
      lines.push(
        `| \`${lj.eventId}\` | ${lj.category} | ${lj.minAge}~${lj.maxAge}세 | ${lj.activePersonas} | ${lj.personaJsd} | ${lj.normalizedEntropy} | ${lj.totalPicks} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 인간 상식 기준 뻔한 딜레마 진단');
  lines.push('');
  if (report.obviousDilemmaEvents.length === 0) {
    lines.push('인간 상식 기준 일방 지배·함정·만장일치 정답 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 유형 | 대상 선택지 | 진단 내용 |');
    lines.push('| --- | --- | --- | --- |');
    for (const ob of report.obviousDilemmaEvents.slice(0, 20)) {
      lines.push(`| \`${ob.eventId}\` | ${ob.kind} | \`${ob.choiceId}\` | ${ob.detail} |`);
    }
  }
  lines.push('');

  lines.push('## 결과 문구·누적 장부·서사 몰입 메타 감사');
  lines.push('');
  lines.push('| 감사 영역 | 위반 건수 | 기준 |');
  lines.push('| --- | ---: | --- |');
  lines.push(`| 결과 문구 정합성 (\`outcomeText\`) | ${report.metrics.outcomeConsistencyErrorCount} | 0건 |`);
  lines.push(`| 누적 장부·스킵 요약·파급 태그 | ${report.metrics.ledgerConsistencyErrorCount} | 0건 |`);
  lines.push(`| 서사 몰입 (인물·기억·복선·결과 비트) | ${report.metrics.storyImmersionErrorCount} | 0건 |`);
  lines.push('');

  lines.push('## 사문화 선택지 상위 사건 (상시 선택지 2% 미만)');
  lines.push('');
  if (report.deadChoiceEvents.length === 0) {
    lines.push('상시 선택지 2% 미만 사문화 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 나이 | 사문화 선택지 | 최소 비중 | 엔트로피 | 표본 수 |');
    lines.push('| --- | --- | --- | ---: | ---: | ---: |');
    for (const dc of report.deadChoiceEvents.slice(0, 12)) {
      lines.push(
        `| \`${dc.eventId}\` | ${dc.minAge}~${dc.maxAge}세 | \`${dc.deadChoiceIds.join(', ')}\` | ${dc.minUnconditionalSharePct}% | ${dc.normalizedEntropy} | ${dc.totalPicks} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 조건부 해금 선택지 경보');
  lines.push('');
  if (report.conditionalChoiceAlerts.length === 0) {
    lines.push('조건부 해금 선택지 이상 항목이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 선택지 ID | 상태 | 노출 수 | 선택률 |');
    lines.push('| --- | --- | --- | ---: | ---: |');
    for (const ca of report.conditionalChoiceAlerts) {
      lines.push(
        `| \`${ca.eventId}\` | \`${ca.choiceId}\` | ${ca.issue} | ${ca.visibleCount} | ${ca.conditionalPickRatePct}% |`,
      );
    }
  }
  lines.push('');

  lines.push('## 10개 멀티챕터 연작 아크 균형');
  lines.push('');
  lines.push('| 아크 ID | 진입 | 완주 | 완주율 | 성공 | 실패 | 성공률 |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const arc of report.arcBalanceSummary) {
    lines.push(
      `| \`${arc.arcId}\` | ${arc.entered} | ${arc.completed} | ${arc.completionRatePct}% | ${arc.successCount} | ${arc.failCount} | ${arc.successRatePct}% |`,
    );
  }
  lines.push('');

  lines.push('## 사각지대 미노출 및 희소 노출 사건');
  lines.push('');
  if (report.zeroExposureEvents.length === 0 && report.rareExposureEvents.length === 0) {
    lines.push('미노출 및 희소 노출 사건이 0건입니다.');
  } else {
    lines.push('| 사건 ID | 분류 | 나이 | 우선순위 | 노출 수 |');
    lines.push('| --- | --- | --- | ---: | ---: |');
    for (const ev of [...report.zeroExposureEvents, ...report.rareExposureEvents].slice(0, 20)) {
      lines.push(
        `| \`${ev.eventId}\` | ${ev.category} | ${ev.minAge}~${ev.maxAge}세 | ${ev.priority} | ${ev.exposures} |`,
      );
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
