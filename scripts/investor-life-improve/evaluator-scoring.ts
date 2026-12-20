import { BIRTH_TIER_IDS } from '../../apps/web/src/lib/investor-life/birth.js';
import { ENDING_BY_ID, ENDING_IDS, INVESTOR_LIFE_ENDINGS } from '../../apps/web/src/lib/investor-life/endings.js';
import { LIFE_AXIS_IDS } from '../../apps/web/src/lib/investor-life/era-context.js';
import { HUB_ACTION_CATALOG_IDS } from '../../apps/web/src/lib/investor-life/quality-rules.js';
import type { BirthTierId, EndingId, LifeAxisId, LifeEventDefinition, WealthBandId } from '../../apps/web/src/lib/investor-life/types.js';
import type { InvestorLifeTelemetrySummary } from '../../apps/web/src/lib/queries/investor-life-telemetry.js';
import {
  clamp,
  median,
  normalizedShannonEntropy,
  round2,
  type BlindSpotEventReport,
  type EndingDistributionRow,
} from './evaluator-types.js';

export interface AxisScoringInput {
  runs: number;
  activeEvents: readonly LifeEventDefinition[];
  fixedMilestoneIds: ReadonlySet<string>;
  eventExposure: ReadonlyMap<string, number>;
  endingCounts: Record<EndingId, number>;
  lifeAxisCounts: Record<LifeAxisId, number>;
  wealthBandCounts: Record<WealthBandId, number>;
  completedCount: number;
  age38Reached: number;
  age38Stat97Plus: number;
  netWorthByTier: Record<BirthTierId, number[]>;
  lowerTotal: number;
  lowerUpwardSuccess: number;
  over10EokCount: number;
  safetyFamilyTotal: number;
  safetyFamilyBankrupt: number;
  arcEnteredRuns: number;
  arcCompletedRuns: number;
  invariantErrorCount: number;
  hubActionUsage: ReadonlyMap<string, number>;
  liveRuns: number;
  liveVotes: number;
  liveTelemetry: InvestorLifeTelemetrySummary | null;
  choiceDilemmaScore: number;
}

export function computeAxisScores(input: AxisScoringInput) {
  const {
    runs, activeEvents, fixedMilestoneIds: FIXED_MILESTONE_IDS, eventExposure, endingCounts,
    lifeAxisCounts, wealthBandCounts, completedCount, age38Reached, age38Stat97Plus,
    netWorthByTier, lowerTotal, lowerUpwardSuccess, over10EokCount, safetyFamilyTotal,
    safetyFamilyBankrupt, arcEnteredRuns, arcCompletedRuns, invariantErrorCount,
    hubActionUsage, liveRuns, liveVotes, liveTelemetry, choiceDilemmaScore,
  } = input;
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
      const share = runs > 0 ? exp / runs : 0;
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
  let lifeAxisMaxShare = -1;
  let lifeAxisMinShare = 2;
  let lifeAxisMaxId: LifeAxisId = LIFE_AXIS_IDS[0]!;
  let lifeAxisMinId: LifeAxisId = LIFE_AXIS_IDS[0]!;
  for (let idx = 0; idx < LIFE_AXIS_IDS.length; idx += 1) {
    const p = lifeAxisProbs[idx] ?? 0;
    if (p > lifeAxisMaxShare) {
      lifeAxisMaxShare = p;
      lifeAxisMaxId = LIFE_AXIS_IDS[idx]!;
    }
    if (p < lifeAxisMinShare) {
      lifeAxisMinShare = p;
      lifeAxisMinId = LIFE_AXIS_IDS[idx]!;
    }
  }
  if (lifeAxisMaxShare < 0) lifeAxisMaxShare = 0;
  if (lifeAxisMinShare > 1) lifeAxisMinShare = 0;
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
    if (
      cnt > hubTopActionCount ||
      (cnt === hubTopActionCount && cnt > 0 && (!hubTopActionId || actId.localeCompare(hubTopActionId) < 0))
    ) {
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
    const rawCompPct = liveTelemetry.funnel?.completionRatePct;
    liveCompletionRatePct =
      typeof rawCompPct === 'number' && Number.isFinite(rawCompPct) ? clamp(rawCompPct, 0, 100) : 0;
    const rawBuckets = Array.isArray(liveTelemetry.funnel?.buckets)
      ? liveTelemetry.funnel.buckets
      : [];
    const abandonedBuckets = rawBuckets
      .filter(
        (b) =>
          Boolean(b) &&
          typeof b.ageBucket === 'string' &&
          typeof b.abandoned === 'number' &&
          Number.isFinite(b.abandoned) &&
          b.abandoned > 0,
      )
      .sort((a, b) => b.abandoned - a.abandoned || a.ageBucket.localeCompare(b.ageBucket));
    if (abandonedBuckets.length > 0) {
      livePeakDropBucket = abandonedBuckets[0]!.ageBucket;
    }
    if (liveVotes > 0) {
      const rawFun = liveTelemetry.reactions?.byCode?.fun;
      const rawMoved = liveTelemetry.reactions?.byCode?.moved;
      const safeFun = typeof rawFun === 'number' && Number.isFinite(rawFun) && rawFun > 0 ? rawFun : 0;
      const safeMoved =
        typeof rawMoved === 'number' && Number.isFinite(rawMoved) && rawMoved > 0 ? rawMoved : 0;
      livePositiveReactionRatePct = Number(
        clamp(((safeFun + safeMoved) / liveVotes) * 100, 0, 100).toFixed(1),
      );
    }
  }

  let totalScore: number;
  if (liveEngagementIncluded && liveTelemetry) {
    const rawCompleted = liveTelemetry.funnel?.completedRuns;
    const safeCompleted =
      typeof rawCompleted === 'number' && Number.isFinite(rawCompleted) && rawCompleted > 0
        ? rawCompleted
        : 0;
    const compRate = safeCompleted / Math.max(1, liveRuns);
    const compPts = clamp((compRate / 0.6) * 6, 0, 6);

    const rawAband = liveTelemetry.funnel?.abandonedRuns;
    const totalAband =
      typeof rawAband === 'number' && Number.isFinite(rawAband) && rawAband > 0 ? rawAband : 0;
    const rawBuckets = Array.isArray(liveTelemetry.funnel?.buckets)
      ? liveTelemetry.funnel.buckets
      : [];
    const peakAbandCount = rawBuckets.reduce(
      (m, b) =>
        b && typeof b.abandoned === 'number' && Number.isFinite(b.abandoned)
          ? Math.max(m, b.abandoned)
          : m,
      0,
    );
    const peakDropShare = totalAband > 0 ? peakAbandCount / totalAband : 0;
    const dropPts =
      peakDropShare <= 0.3 ? 4 : clamp(4 - (peakDropShare - 0.3) * 10, 0, 4);

    const rawFun = liveTelemetry.reactions?.byCode?.fun;
    const rawMoved = liveTelemetry.reactions?.byCode?.moved;
    const safeFun = typeof rawFun === 'number' && Number.isFinite(rawFun) && rawFun > 0 ? rawFun : 0;
    const safeMoved =
      typeof rawMoved === 'number' && Number.isFinite(rawMoved) && rawMoved > 0 ? rawMoved : 0;
    const posPts =
      liveVotes >= 10
        ? clamp(((safeFun + safeMoved) / liveVotes) * 5, 0, 5)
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
  return {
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
  };
}
