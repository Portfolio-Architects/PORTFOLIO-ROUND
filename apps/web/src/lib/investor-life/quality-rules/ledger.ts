import { buildCumulativeImpactModel } from '../cumulative-ledger.js';
import { computeNetWorthMan } from '../engine.js';
import type { ResultBeatPayload } from '../story-immersion.js';
import type { LifeSimState } from '../types.js';
import {
  ERA_ANACHRONISM_RULES,
  findForbiddenAiPhrases,
  hasDecorativePunctuation,
  type QualityViolation,
} from './constants.js';

const POSITIVE_BEAT_HEADLINE_RE = /(?:큰\s*자산\s*도약|시장\s*복리\s*도약)/;
const NEGATIVE_BEAT_HEADLINE_RE = /(?:큰\s*자산\s*충격|장세\s*자산\s*충격)/;

/**
 * Verifies per-turn cumulative ledger conservation, transition breakdown identity,
 * skippedNote truthfulness, activeRipples editorial/era accuracy, and ResultBeat tone-headline consistency.
 */
export function auditTurnLedgerAndBeatConsistency(
  prevState: LifeSimState,
  nextState: LifeSimState,
  beat: ResultBeatPayload | null,
): QualityViolation[] {
  const violations: QualityViolation[] = [];
  if (!prevState || !nextState) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: 'missing_state',
      field: 'state',
      detail: 'Missing prevState or nextState for turn ledger audit',
    });
    return violations;
  }
  const tr = nextState.lastTransition;
  const entry = Array.isArray(nextState.chronicle) ? nextState.chronicle[0] : undefined;
  const turnId = `seed:${prevState.profile?.seed ?? 'unknown'}:${prevState.age}->${nextState.age}`;

  if (!tr || !entry) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'lastTransition',
      detail: `Missing lastTransition or chronicle entry after turn ${turnId}`,
    });
    return violations;
  }

  const prevNw = computeNetWorthMan(prevState);
  const nextNw = computeNetWorthMan(nextState);
  const expectedNetDelta = nextNw - prevNw;
  const breakdownSum =
    (tr.choiceNetWorthDeltaMan ?? 0) +
    (tr.marketCompoundDeltaMan ?? 0) +
    (tr.cashflowDeltaMan ?? 0);

  if (!Number.isFinite(tr.netWorthDeltaMan) || !Number.isFinite(expectedNetDelta) || tr.netWorthDeltaMan !== expectedNetDelta) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'netWorthDeltaMan',
      detail: `Transition netWorthDeltaMan=${tr.netWorthDeltaMan} != actual ${expectedNetDelta} in ${turnId}`,
    });
  }
  if (!Number.isFinite(breakdownSum) || breakdownSum !== tr.netWorthDeltaMan) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'breakdownSum',
      detail: `Breakdown sum (${breakdownSum}) != netWorthDeltaMan (${tr.netWorthDeltaMan}) in ${turnId}`,
    });
  }
  if (
    !Number.isFinite(tr.yearsElapsed) ||
    tr.yearsElapsed !== nextState.age - prevState.age ||
    tr.toYear - tr.fromYear !== tr.yearsElapsed
  ) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'yearsElapsed',
      detail: `yearsElapsed=${tr.yearsElapsed} disagrees with age ${prevState.age}->${nextState.age} or year ${tr.fromYear}->${tr.toYear} in ${turnId}`,
    });
  }

  if (tr.skippedNote) {
    if (tr.skippedNote.includes('연금과 노후 생활비') && tr.fromAge < 60) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'skippedNote.prematureSenior',
        year: tr.fromYear,
        detail: `Premature senior-pension skippedNote at fromAge=${tr.fromAge} (${turnId}): "${tr.skippedNote}"`,
      });
    }
    if (tr.skippedNote.includes('연금과 노후 생활비') && tr.fromYear < 1988) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'skippedNote.pre1988Pension',
        year: tr.fromYear,
        detail: `Pre-1988 pension skippedNote at year=${tr.fromYear} (${turnId}): "${tr.skippedNote}"`,
      });
    }
    if (nextState.career === 'retired' && tr.fromAge < 60 && tr.skippedNote.includes('저축과 복리를')) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'skippedNote.earlyRetiredSaving',
        year: tr.fromYear,
        detail: `Early-retired turn claimed active saving in skippedNote (${turnId}): "${tr.skippedNote}"`,
      });
    }
    if (hasDecorativePunctuation(tr.skippedNote) || findForbiddenAiPhrases(tr.skippedNote).length > 0) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'skippedNote.writing',
        detail: `Writing violation in skippedNote (${turnId}): "${tr.skippedNote}"`,
      });
    }
  }

  // Ledger step delta conservation vs previous ledger
  const expectedChoiceCash = prevState.ledger.choiceCashFlowMan + (entry.choiceNetWorthDeltaMan ?? 0);
  const expectedMktGain = prevState.ledger.marketCompoundGainMan + (entry.marketCompoundDeltaMan ?? 0);
  if (
    !Number.isFinite(nextState.ledger.choiceCashFlowMan) ||
    !Number.isFinite(expectedChoiceCash) ||
    nextState.ledger.choiceCashFlowMan !== expectedChoiceCash
  ) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'ledger.choiceCashFlowMan',
      detail: `ledger.choiceCashFlowMan=${nextState.ledger.choiceCashFlowMan} != expected ${expectedChoiceCash} in ${turnId}`,
    });
  }
  if (
    !Number.isFinite(nextState.ledger.marketCompoundGainMan) ||
    !Number.isFinite(expectedMktGain) ||
    nextState.ledger.marketCompoundGainMan !== expectedMktGain
  ) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'ledger.marketCompoundGainMan',
      detail: `ledger.marketCompoundGainMan=${nextState.ledger.marketCompoundGainMan} != expected ${expectedMktGain} in ${turnId}`,
    });
  }
  for (const statKey of ['career', 'literacy', 'happiness', 'health'] as const) {
    const expStat = prevState.ledger.choiceStatTotals[statKey] + tr.statDeltas[statKey];
    if (
      !Number.isFinite(nextState.ledger.choiceStatTotals[statKey]) ||
      !Number.isFinite(expStat) ||
      nextState.ledger.choiceStatTotals[statKey] !== expStat
    ) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: `ledger.choiceStatTotals.${statKey}`,
        detail: `ledger.choiceStatTotals.${statKey}=${nextState.ledger.choiceStatTotals[statKey]} != expected ${expStat} in ${turnId}`,
      });
    }
  }

  // Active ripples integrity
  const ripples = Array.isArray(nextState.ledger.activeRipples) ? nextState.ledger.activeRipples : [];
  if (ripples.length > 12) {
    violations.push({
      kind: 'ledger_inconsistency',
      eventId: turnId,
      field: 'ledger.activeRipples.length',
      detail: `activeRipples exceeded cap 12 (${ripples.length}) in ${turnId}`,
    });
  }
  const rippleLabels = new Set<string>();
  for (const r of ripples) {
    if (rippleLabels.has(r.label)) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'ledger.activeRipples.duplicate',
        detail: `Duplicate ripple label "${r.label}" in ${turnId}`,
      });
    }
    rippleLabels.add(r.label);
    if (hasDecorativePunctuation(r.label) || findForbiddenAiPhrases(r.label).length > 0) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'ledger.activeRipples.writing',
        detail: `Writing violation in ripple "${r.label}" (${turnId})`,
      });
    }
    for (const rule of ERA_ANACHRONISM_RULES) {
      if (r.year < rule.minYear && rule.term.test(r.label)) {
        violations.push({
          kind: 'era_anachronism',
          eventId: turnId,
          field: 'ledger.activeRipples.era',
          year: r.year,
          detail: `Ripple anachronism "${r.label}" at ${r.year} (< ${rule.minYear}) in ${turnId}`,
        });
      }
    }
  }

  // Result Beat consistency
  if (beat) {
    if (beat.tone === 'negative' && POSITIVE_BEAT_HEADLINE_RE.test(beat.headlineTag)) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.toneHeadline',
        detail: `ResultBeat tone=negative conflicts with positive headline "${beat.headlineTag}" in ${turnId}`,
      });
    }
    if (beat.tone === 'positive' && NEGATIVE_BEAT_HEADLINE_RE.test(beat.headlineTag)) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.toneHeadline',
        detail: `ResultBeat tone=positive conflicts with negative headline "${beat.headlineTag}" in ${turnId}`,
      });
    }
    const cDelta = beat.choiceNetWorthDeltaMan ?? beat.netWorthDeltaMan;
    if (!Number.isFinite(beat.netWorthDeltaMan) || !Number.isFinite(cDelta)) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: turnId,
        field: 'resultBeat.nonFiniteDelta',
        detail: `ResultBeat has non-finite netWorthDelta=${beat.netWorthDeltaMan} (choice=${cDelta}) in ${turnId}`,
      });
    }
    if (
      (beat.tone === 'positive' && beat.netWorthDeltaMan <= -4500) ||
      (beat.tone === 'negative' && beat.netWorthDeltaMan >= 4500)
    ) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.severeNetWorthToneConflict',
        detail: `ResultBeat tone=${beat.tone} conflicts with netWorthDelta=${beat.netWorthDeltaMan} (choice=${cDelta}) in ${turnId}`,
      });
    }
    if (
      (beat.netWorthDeltaMan <= -4500 && POSITIVE_BEAT_HEADLINE_RE.test(beat.headlineTag)) ||
      (beat.netWorthDeltaMan >= 4500 && NEGATIVE_BEAT_HEADLINE_RE.test(beat.headlineTag))
    ) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.severeNetWorthHeadlineConflict',
        detail: `ResultBeat headline "${beat.headlineTag}" conflicts with netWorthDelta=${beat.netWorthDeltaMan} (choice=${cDelta}) in ${turnId}`,
      });
    }
    if (
      !entry.milestoneTag &&
      Math.abs(cDelta) < 500 &&
      (beat.headlineTag === '큰 자산 도약' || beat.headlineTag === '큰 자산 충격')
    ) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.zeroChoiceSwingHeadline',
        detail: `ResultBeat uses choice-swing headline "${beat.headlineTag}" when choiceDelta=${cDelta} (passive swing=${beat.netWorthDeltaMan}) in ${turnId}`,
      });
    }
    if (
      hasDecorativePunctuation(beat.headlineTag) ||
      findForbiddenAiPhrases(`${beat.headlineTag} ${beat.outcomeText}`).length > 0
    ) {
      violations.push({
        kind: 'story_immersion_mismatch',
        eventId: turnId,
        field: 'resultBeat.writing',
        detail: `Writing violation in ResultBeat (${turnId}): "${beat.headlineTag}"`,
      });
    }
  }

  return violations;
}

/**
 * Verifies cumulative ledger model invariants across ended states (full chronicle conservation
 * and buildCumulativeImpactModel editorial/tone compliance).
 */
export function auditCumulativeLedgerConsistency(
  endedStates: readonly LifeSimState[],
): QualityViolation[] {
  if (!Array.isArray(endedStates)) return [];
  const violations: QualityViolation[] = [];
  for (const state of endedStates) {
    if (!state || !state.ledger || !Array.isArray(state.chronicle)) continue;
    const id = `seed:${state.profile?.seed ?? 'unknown'}:${state.age}`;
    let sumChoice = 0;
    let sumMarket = 0;
    const sumStats = { career: 0, literacy: 0, happiness: 0, health: 0 };
    for (const entry of state.chronicle) {
      if (!entry) continue;
      sumChoice += entry.choiceNetWorthDeltaMan ?? 0;
      sumMarket += entry.marketCompoundDeltaMan ?? 0;
      if (entry.statDeltas) {
        sumStats.career += entry.statDeltas.career;
        sumStats.literacy += entry.statDeltas.literacy;
        sumStats.happiness += entry.statDeltas.happiness;
        sumStats.health += entry.statDeltas.health;
      }
    }
    if (
      !Number.isFinite(state.ledger.choiceCashFlowMan) ||
      !Number.isFinite(sumChoice) ||
      state.ledger.choiceCashFlowMan !== sumChoice
    ) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: id,
        field: 'finalLedger.choiceCashFlowMan',
        detail: `Final ledger choiceCashFlowMan=${state.ledger.choiceCashFlowMan} != chronicle sum ${sumChoice} in ${id}`,
      });
    }
    if (
      !Number.isFinite(state.ledger.marketCompoundGainMan) ||
      !Number.isFinite(sumMarket) ||
      state.ledger.marketCompoundGainMan !== sumMarket
    ) {
      violations.push({
        kind: 'ledger_inconsistency',
        eventId: id,
        field: 'finalLedger.marketCompoundGainMan',
        detail: `Final ledger marketCompoundGainMan=${state.ledger.marketCompoundGainMan} != chronicle sum ${sumMarket} in ${id}`,
      });
    }
    for (const k of ['career', 'literacy', 'happiness', 'health'] as const) {
      if (
        !Number.isFinite(state.ledger.choiceStatTotals[k]) ||
        !Number.isFinite(sumStats[k]) ||
        state.ledger.choiceStatTotals[k] !== sumStats[k]
      ) {
        violations.push({
          kind: 'ledger_inconsistency',
          eventId: id,
          field: `finalLedger.choiceStatTotals.${k}`,
          detail: `Final ledger choiceStatTotals.${k}=${state.ledger.choiceStatTotals[k]} != chronicle sum ${sumStats[k]} in ${id}`,
        });
      }
    }

    const model = buildCumulativeImpactModel(state);
    for (const m of model.moneyMetrics) {
      if (m.value === '0원') {
        violations.push({
          kind: 'ledger_inconsistency',
          eventId: id,
          field: `impactModel.${m.id}`,
          detail: `Zero-value money metric "${m.label}" leaked into buildCumulativeImpactModel in ${id}`,
        });
      }
      if (
        hasDecorativePunctuation(m.label) ||
        m.label.includes('/') ||
        findForbiddenAiPhrases(m.label).length > 0
      ) {
        violations.push({
          kind: 'ledger_inconsistency',
          eventId: id,
          field: `impactModel.${m.id}.writing`,
          detail: `Editorial violation in impactModel label "${m.label}" in ${id}`,
        });
      }
      if (m.id === 'living_cost') {
        const expectedTone = state.ledger.choiceLivingCostDeltaMan > 0 ? 'pressure' : 'benefit';
        if (m.tone !== expectedTone) {
          violations.push({
            kind: 'ledger_inconsistency',
            eventId: id,
            field: 'impactModel.living_cost.tone',
            detail: `living_cost tone=${m.tone} != expected ${expectedTone} for delta=${state.ledger.choiceLivingCostDeltaMan} in ${id}`,
          });
        }
      }
    }
    for (const text of [...model.statMetrics.map((s) => s.label), ...model.highlights]) {
      if (hasDecorativePunctuation(text) || text.includes('/') || findForbiddenAiPhrases(text).length > 0) {
        violations.push({
          kind: 'ledger_inconsistency',
          eventId: id,
          field: 'impactModel.writing',
          detail: `Editorial violation in impactModel text "${text}" in ${id}`,
        });
      }
    }
  }
  return violations;
}
