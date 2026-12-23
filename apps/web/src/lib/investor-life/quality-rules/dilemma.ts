import {
  createInitialLifeState,
  resolveChoiceEffect,
  resolveChoiceLabel,
  resolveEventTitle,
  startPlayingLife,
} from '../engine.js';
import { resolveMarketYear } from '../market-timeline.js';
import type { EventChoiceEffect, LifeEventDefinition, LifeSimState } from '../types.js';

export type HumanDilemmaIssueKind =
  | 'pareto_dominated'
  | 'unviable_trap'
  | 'unanimous_winner';

export interface HumanDilemmaIssue {
  eventId: string;
  category: LifeEventDefinition['category'];
  minAge: number;
  maxAge: number;
  title: string;
  kind: HumanDilemmaIssueKind;
  choiceId: string;
  rivalChoiceId?: string;
  choiceLabel: string;
  gapOrMargin: number;
  detail: string;
}

function humanNetWealthMan(eff: EventChoiceEffect): number {
  return (
    (eff.windfallCashMan ?? 0) +
    (eff.cashDeltaMan ?? 0) +
    (eff.krStockDeltaMan ?? 0) +
    (eff.usStockDeltaMan ?? 0) +
    (eff.highRiskDeltaMan ?? 0) -
    (eff.debtDeltaMan ?? 0)
  );
}

function hasHumanStructuralPivot(eff: EventChoiceEffect): boolean {
  return Boolean(
    eff.setCareer ||
      eff.setHousing ||
      eff.setRegion ||
      eff.buyHome ||
      eff.sellHome ||
      eff.startArcId ||
      eff.triggerEarlyFire ||
      eff.triggerOptionalRetirement60 ||
      eff.triggerCyberTranscendence ||
      eff.bioAugmentDelta ||
      eff.enableReverseMortgage ||
      eff.triggerPassing ||
      eff.triggerBankruptcy ||
      eff.scheduleEvent ||
      eff.chainNextEventId,
  );
}

function scoreHumanAdultLenses(eff: EventChoiceEffect): {
  prudent: number;
  balanced: number;
  ambitious: number;
} {
  const nw = humanNetWealthMan(eff);
  const hr = eff.highRiskDeltaMan ?? 0;
  const eq = (eff.krStockDeltaMan ?? 0) + (eff.usStockDeltaMan ?? 0);
  const debt = eff.debtDeltaMan ?? 0;
  const inc = eff.incomeDeltaMan ?? 0;
  const mult = eff.incomeMultiplier ?? 1;
  const lc = eff.livingCostDeltaMan ?? 0;
  const pen = eff.pensionDeltaMan ?? 0;
  const st = eff.statsDelta ?? {};
  const c = st.career ?? 0;
  const l = st.literacy ?? 0;
  const ha = st.happiness ?? 0;
  const he = st.health ?? 0;
  const buyHome = eff.buyHome;

  const allocEquityPct = eff.setAllocation
    ? (eff.setAllocation.krStockPct ?? 0) +
      (eff.setAllocation.usStockPct ?? 0) +
      (eff.setAllocation.highRiskPct ?? 0)
    : null;

  const prudent =
    (nw - hr * 0.25) / 350 +
    eq / 600 +
    inc / 160 +
    (mult - 1) * 40 -
    lc / 140 +
    pen / 180 +
    l * 2.2 +
    c * 1.9 +
    he * 1.4 +
    ha * 1.1 +
    (debt > 0 && hr > 0 ? -3 : 0) +
    (buyHome ? (buyHome.isYeonkkeul ? -2 : 6) : 0) +
    (allocEquityPct !== null ? (allocEquityPct - 50) * 0.05 : 0);

  const balanced =
    (nw - hr * 0.4) / 400 +
    inc / 220 +
    (mult - 1) * 28 -
    lc / 130 +
    pen / 150 +
    ha * 2.5 +
    he * 2.4 +
    c * 1.2 +
    l * 1.1 +
    (buyHome ? (buyHome.isYeonkkeul ? -4 : 7) : 0) +
    (allocEquityPct !== null ? (50 - allocEquityPct) * 0.06 : 0);

  const ambitious =
    (nw + hr * 0.35 + eq * 0.25) / 350 +
    inc / 120 +
    (mult - 1) * 52 -
    lc / 180 +
    pen / 240 +
    c * 2.8 +
    l * 1.7 +
    ha * 0.7 +
    he * 0.8 +
    (buyHome ? 2 : 0) +
    (allocEquityPct !== null ? (allocEquityPct - 50) * 0.08 : 0);

  return { prudent, balanced, ambitious };
}

/**
 * Common-sense human dilemma audit (independent of bot personas.ts):
 * Evaluates all non-scheduled events across three realistic adult decision lenses
 * (prudent wealth builder, balanced work-life adult, ambitious climber) with zero random noise
 * and zero artificial gambler bonuses. Flags:
 * 1) Strict Pareto dominance (even best-case branch of B is strictly worse than A on every axis)
 * 2) Unviable cartoon traps (choice trails best by >= 22 pts across ALL three human lenses)
 * 3) Unanimous obvious winners (same #1 wins by >= 8.5 pts across ALL three human lenses)
 */
function round1Safe(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const rounded = Number(n.toFixed(1));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function finiteOrNegInf(n: number): number {
  return Number.isFinite(n) ? n : Number.NEGATIVE_INFINITY;
}

export function auditHumanCommonSenseDilemma(
  events: readonly LifeEventDefinition[],
): HumanDilemmaIssue[] {
  if (!Array.isArray(events)) return [];
  const issues: HumanDilemmaIssue[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));

  for (const ev of events) {
    if (!ev || ev.isScheduledOnly || !Array.isArray(ev.choices)) continue;
    if (!Number.isFinite(ev.minAge) || !Number.isFinite(ev.maxAge)) continue;
    const choices: readonly LifeEventDefinition['choices'][number][] = ev.choices;
    const uncond = choices.filter((c) => !c.condition && !c.isSpecial);
    if (uncond.length < 2) continue;

    const age = Math.min(ev.maxAge, Math.max(ev.minAge, 34));
    const year = Math.min(ev.maxYear ?? 2026, Math.max(ev.minYear ?? 2020, 2022));
    const market = resolveMarketYear(year, 'sideways', 2026 + year).market;
    const probe: LifeSimState = {
      ...base,
      age,
      year,
      currentMarket: market,
      career: age >= 61 ? 'retired' : age < 20 ? 'student' : 'sme_office',
      housing: 'jeonse',
      cashMan: 3500,
      krStockMan: 2500,
      usStockMan: 3500,
      otherDebtMan: 1500,
      mortgageDebtMan: 0,
      stats: { career: 58, literacy: 60, happiness: 58, health: 60 },
    };
    const title = resolveEventTitle(ev, probe, market);

    const rows = uncond.map((ch) => {
      const prev = resolveChoiceEffect(ev.id, ch, probe, market, { isPreview: true });
      const suc = resolveChoiceEffect(ev.id, ch, probe, market, { forceOutcome: 'success' });
      const fail = resolveChoiceEffect(ev.id, ch, probe, market, { forceOutcome: 'failure' });
      const isStochastic =
        humanNetWealthMan(suc) !== humanNetWealthMan(fail) ||
        JSON.stringify(suc.statsDelta ?? {}) !== JSON.stringify(fail.statsDelta ?? {});

      const sPrev = scoreHumanAdultLenses(prev);
      const sSuc = scoreHumanAdultLenses(suc);
      const sFail = scoreHumanAdultLenses(fail);

      const scores = isStochastic
        ? {
            prudent: sSuc.prudent * 0.5 + sFail.prudent * 0.5,
            balanced: sSuc.balanced * 0.45 + sFail.balanced * 0.55,
            ambitious: sSuc.ambitious * 0.68 + sFail.ambitious * 0.32,
          }
        : sPrev;

      return {
        id: ch.id,
        label: resolveChoiceLabel(ch, probe, market),
        eff: prev,
        suc,
        isStochastic,
        scores,
        pivot:
          hasHumanStructuralPivot(prev) ||
          hasHumanStructuralPivot(suc) ||
          hasHumanStructuralPivot(fail),
        hasAllocOrInvest: Boolean(
          prev.setAllocation ||
            (prev.krStockDeltaMan ?? 0) !== 0 ||
            (prev.usStockDeltaMan ?? 0) !== 0 ||
            (prev.highRiskDeltaMan ?? 0) !== 0 ||
            (suc.highRiskDeltaMan ?? 0) !== 0,
        ),
      };
    });

    // 1. Strict Pareto dominance (ignoring risk-return allocation shifts & structural life pivots)
    const paretoFlagged = new Set<string>();
    for (let i = 0; i < rows.length; i += 1) {
      for (let j = 0; j < rows.length; j += 1) {
        if (i === j) continue;
        const a = rows[i]!;
        const b = rows[j]!;
        if (paretoFlagged.has(b.id)) continue;
        if (a.pivot || b.pivot) continue;
        if (b.hasAllocOrInvest && !a.hasAllocOrInvest) continue;
        const bBest = b.isStochastic ? b.suc : b.eff;
        const aSt = a.eff.statsDelta ?? {};
        const bSt = bBest.statsDelta ?? {};
        const aVec = [
          humanNetWealthMan(a.eff),
          a.eff.incomeDeltaMan ?? 0,
          -(a.eff.livingCostDeltaMan ?? 0),
          a.eff.pensionDeltaMan ?? 0,
          aSt.career ?? 0,
          aSt.literacy ?? 0,
          aSt.happiness ?? 0,
          aSt.health ?? 0,
        ];
        const bVec = [
          humanNetWealthMan(bBest),
          bBest.incomeDeltaMan ?? 0,
          -(bBest.livingCostDeltaMan ?? 0),
          bBest.pensionDeltaMan ?? 0,
          bSt.career ?? 0,
          bSt.literacy ?? 0,
          bSt.happiness ?? 0,
          bSt.health ?? 0,
        ];
        const geAll = aVec.every((v, idx) => v >= bVec[idx]!);
        const gtOne = aVec.some((v, idx) => v > bVec[idx]!);
        if (geAll && gtOne) {
          paretoFlagged.add(b.id);
          issues.push({
            eventId: ev.id,
            category: ev.category,
            minAge: ev.minAge,
            maxAge: ev.maxAge,
            title,
            kind: 'pareto_dominated',
            choiceId: b.id,
            rivalChoiceId: a.id,
            choiceLabel: b.label,
            gapOrMargin: 0,
            detail: `${a.id} 선택지가 모든 지표에서 ${b.id} 선택지를 일방 지배함`,
          });
        }
      }
    }

    // 2. Unviable cartoon traps (minGap >= 22 across all 3 human adult lenses)
    const maxP = Math.max(...rows.map((r) => finiteOrNegInf(r.scores.prudent)));
    const maxB = Math.max(...rows.map((r) => finiteOrNegInf(r.scores.balanced)));
    const maxA = Math.max(...rows.map((r) => finiteOrNegInf(r.scores.ambitious)));
    for (const r of rows) {
      if (r.pivot || paretoFlagged.has(r.id)) continue;
      const minGap = Math.min(
        maxP - r.scores.prudent,
        maxB - r.scores.balanced,
        maxA - r.scores.ambitious,
      );
      if (Number.isFinite(minGap) && minGap >= 22) {
        const roundedGap = round1Safe(minGap);
        issues.push({
          eventId: ev.id,
          category: ev.category,
          minAge: ev.minAge,
          maxAge: ev.maxAge,
          title,
          kind: 'unviable_trap',
          choiceId: r.id,
          choiceLabel: r.label,
          gapOrMargin: roundedGap,
          detail: `3종 합리적 성인 기준 모두에서 최선 대비 ${roundedGap.toFixed(1)}점 이상 밀리는 함정 선택지`,
        });
      }
    }

    // 3. Unanimous obvious winner across all 3 human adult lenses (minMargin >= 8.5)
    const topP = [...rows].sort((x, y) => finiteOrNegInf(y.scores.prudent) - finiteOrNegInf(x.scores.prudent));
    const topB = [...rows].sort((x, y) => finiteOrNegInf(y.scores.balanced) - finiteOrNegInf(x.scores.balanced));
    const topA = [...rows].sort((x, y) => finiteOrNegInf(y.scores.ambitious) - finiteOrNegInf(x.scores.ambitious));
    if (topP[0]!.id === topB[0]!.id && topB[0]!.id === topA[0]!.id) {
      const minMargin = Math.min(
        topP[0]!.scores.prudent - topP[1]!.scores.prudent,
        topB[0]!.scores.balanced - topB[1]!.scores.balanced,
        topA[0]!.scores.ambitious - topA[1]!.scores.ambitious,
      );
      if (Number.isFinite(minMargin) && minMargin >= 8.5) {
        const roundedMargin = round1Safe(minMargin);
        issues.push({
          eventId: ev.id,
          category: ev.category,
          minAge: ev.minAge,
          maxAge: ev.maxAge,
          title,
          kind: 'unanimous_winner',
          choiceId: topP[0]!.id,
          choiceLabel: topP[0]!.label,
          gapOrMargin: roundedMargin,
          detail: `3종 합리적 성인 기준 모두가 ${topP[0]!.id}를 최소 +${roundedMargin.toFixed(1)}점 차 단독 정답으로 선택`,
        });
      }
    }
  }

  return issues;
}
