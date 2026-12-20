import type { LifeEventDefinition } from '../../apps/web/src/lib/investor-life/types.js';
import { STRATEGY_PERSONAS, type PersonaId } from './personas.js';
import {
  clamp,
  normalizedShannonEntropy,
  round2,
  shannonEntropyBits,
  type ArcBalanceRow,
  type ConditionalChoiceAlert,
  type DeadChoiceEventReport,
  type LowEntropyEventReport,
  type LowJsdEventReport,
  type SkewedEventReport,
} from './evaluator-types.js';

export interface ChoiceDilemmaAuditInput {
  runs: number;
  activeEvents: readonly LifeEventDefinition[];
  strategicPicks: ReadonlyMap<string, Map<string, number>>;
  personaPicks: ReadonlyMap<string, Map<PersonaId, Map<string, number>>>;
  liveChoiceMap: ReadonlyMap<string, Map<string, number>>;
  liveWeight: number;
  conditionalStats: ReadonlyMap<string, { eventId: string; choiceId: string; visible: number; picked: number }>;
  arcCounters: ReadonlyMap<string, { entered: number; successCount: number; failCount: number }>;
}

export function computeChoiceDilemmaAudit(input: ChoiceDilemmaAuditInput) {
  const {
    runs,
    activeEvents,
    strategicPicks,
    personaPicks,
    liveChoiceMap,
    liveWeight,
    conditionalStats,
    arcCounters,
  } = input;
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
    const sortedShares = [...choiceShares].sort(
      (a, b) => b.sharePct - a.sharePct || a.choiceId.localeCompare(b.choiceId),
    );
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
      b.totalPicks - a.totalPicks ||
      a.eventId.localeCompare(b.eventId),
  );
  lowEntropyEvents.sort(
    (a, b) =>
      a.normalizedEntropy - b.normalizedEntropy ||
      b.totalPicks - a.totalPicks ||
      b.dominantSharePct - a.dominantSharePct ||
      a.eventId.localeCompare(b.eventId),
  );
  lowJsdEvents.sort(
    (a, b) =>
      a.personaJsd - b.personaJsd ||
      b.totalPicks - a.totalPicks ||
      a.normalizedEntropy - b.normalizedEntropy ||
      a.eventId.localeCompare(b.eventId),
  );
  deadChoiceEvents.sort(
    (a, b) =>
      a.minUnconditionalSharePct - b.minUnconditionalSharePct ||
      a.normalizedEntropy - b.normalizedEntropy ||
      b.totalPicks - a.totalPicks ||
      a.eventId.localeCompare(b.eventId),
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
    (a, b) =>
      a.conditionalPickRatePct - b.conditionalPickRatePct ||
      b.visibleCount - a.visibleCount ||
      a.eventId.localeCompare(b.eventId) ||
      a.choiceId.localeCompare(b.choiceId),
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
  return {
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
  };
}
