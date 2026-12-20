import type { HumanDilemmaIssue } from '../../apps/web/src/lib/investor-life/quality-rules.js';
import type { InvestorLifeTuningConfig } from '../../apps/web/src/lib/investor-life/tuning.js';
import type {
  BirthTierId,
  EndingId,
  LifeAxisId,
  LifeEventDefinition,
  WealthBandId,
} from '../../apps/web/src/lib/investor-life/types.js';
import type { InvestorLifeTelemetrySummary } from '../../apps/web/src/lib/queries/investor-life-telemetry.js';
import type { PersonaId } from './personas.js';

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

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function median(values: number[]): number {
  if (!Array.isArray(values)) return 0;
  const finite = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (finite.length === 0) return 0;
  const sorted = finite.sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med =
    sorted.length % 2 === 1 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
  return med === 0 ? 0 : med;
}

export function shannonEntropyBits(probabilities: number[]): number {
  if (!Array.isArray(probabilities)) return 0;
  let h = 0;
  for (const p of probabilities) {
    if (typeof p === 'number' && Number.isFinite(p) && p > 0 && p <= 1) {
      h -= p * Math.log2(p);
    }
  }
  return h === 0 ? 0 : h;
}

export function normalizedShannonEntropy(probabilities: number[], numCategories: number): number {
  if (!Number.isFinite(numCategories) || numCategories <= 1) return 1;
  const maxH = Math.log2(numCategories);
  return maxH > 0 ? clamp(shannonEntropyBits(probabilities) / maxH, 0, 1) : 1;
}
