import { createInitialLifeState, startPlayingLife } from '../engine.js';
import { resolveMarketYear } from '../market-timeline.js';
import type { LifeEventDefinition, LifeSimState } from '../types.js';
import type { QualityViolation } from './constants.js';

export function estimateDoubleEntryNetWorthDelta(
  eff: {
    windfallCashMan?: number;
    cashDeltaMan?: number;
    krStockDeltaMan?: number;
    usStockDeltaMan?: number;
    highRiskDeltaMan?: number;
    debtDeltaMan?: number;
    debtForgiveMan?: number;
  },
  probeState: Pick<
    LifeSimState,
    'age' | 'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan' | 'otherDebtMan' | 'mortgageDebtMan'
  >,
): number {
  if (!eff || typeof eff !== 'object' || !probeState || typeof probeState !== 'object') {
    return 0;
  }
  const effNums = [
    eff.windfallCashMan,
    eff.cashDeltaMan,
    eff.krStockDeltaMan,
    eff.usStockDeltaMan,
    eff.highRiskDeltaMan,
    eff.debtDeltaMan,
    eff.debtForgiveMan,
  ];
  if (effNums.some((v) => v !== undefined && (typeof v !== 'number' || !Number.isFinite(v)))) {
    return Number.NaN;
  }
  const stateNums = [
    probeState.age,
    probeState.cashMan,
    probeState.krStockMan,
    probeState.usStockMan,
    probeState.highRiskMan,
    probeState.otherDebtMan,
    probeState.mortgageDebtMan,
  ];
  if (stateNums.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
    return Number.NaN;
  }

  const buckets = {
    cashMan: probeState.cashMan + Math.max(0, eff.windfallCashMan ?? 0),
    krStockMan: probeState.krStockMan,
    usStockMan: probeState.usStockMan,
    highRiskMan: probeState.highRiskMan,
  };
  let otherDebt = probeState.otherDebtMan;
  let mortgageDebt = probeState.mortgageDebtMan;

  const explicitCashInflow = Math.max(0, eff.cashDeltaMan ?? 0);
  if (explicitCashInflow > 0) {
    buckets.cashMan += explicitCashInflow;
  }

  let actualEquityOutflow = 0;
  const entries: Array<['krStockMan' | 'usStockMan' | 'highRiskMan', number | undefined]> = [
    ['krStockMan', eff.krStockDeltaMan],
    ['usStockMan', eff.usStockDeltaMan],
    ['highRiskMan', eff.highRiskDeltaMan],
  ];
  for (const [k, raw] of entries) {
    if (raw && raw < 0) {
      const sold = Math.min(buckets[k], -raw);
      buckets[k] -= sold;
      actualEquityOutflow += sold;
    }
  }

  const directSwapFunding = Math.max(0, actualEquityOutflow - explicitCashInflow);
  const totalPosEq =
    Math.max(0, eff.krStockDeltaMan ?? 0) +
    Math.max(0, eff.usStockDeltaMan ?? 0) +
    Math.max(0, eff.highRiskDeltaMan ?? 0);
  const explicitDebtFunding = Math.max(0, eff.debtDeltaMan ?? 0);
  const requestedDebtRepay = Math.max(0, -(eff.debtDeltaMan ?? 0));

  const withdraw = (amt: number, allowDebt: boolean): number => {
    let rem = Math.max(0, amt);
    for (const k of ['cashMan', 'krStockMan', 'usStockMan', 'highRiskMan'] as const) {
      if (rem <= 0) break;
      const take = Math.min(buckets[k], rem);
      buckets[k] -= take;
      rem -= take;
    }
    if (rem > 0 && allowDebt) {
      otherDebt += rem;
      return amt;
    }
    return amt - rem;
  };

  let actualDebtRepayCashOutflow = 0;
  let actualEquityCashOutflow = 0;
  if (eff.cashDeltaMan && eff.cashDeltaMan < 0) {
    const requestedOutflow = -eff.cashDeltaMan;
    const debtRepayNeedingCash = Math.max(0, requestedDebtRepay - directSwapFunding);
    const requestedDebtCashPortion = Math.min(requestedOutflow, debtRepayNeedingCash);
    const afterDebtRequest = requestedOutflow - requestedDebtCashPortion;

    const swapLeftForEquity = Math.max(0, directSwapFunding - requestedDebtRepay);
    const equityNeedingCash =
      probeState.age >= 20
        ? Math.max(0, totalPosEq - explicitDebtFunding - swapLeftForEquity)
        : 0;
    const requestedEquityCashPortion = Math.min(afterDebtRequest, equityNeedingCash);
    const mandatoryExpenseOutflow =
      requestedOutflow - requestedDebtCashPortion - requestedEquityCashPortion;

    if (mandatoryExpenseOutflow > 0) {
      withdraw(mandatoryExpenseOutflow, true);
    }
    if (requestedDebtCashPortion > 0) {
      const repayableDebt = otherDebt + mortgageDebt;
      const debtCap = Math.max(0, repayableDebt - Math.min(repayableDebt, directSwapFunding));
      const liquidNow =
        buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan;
      const debtCashTarget = Math.min(requestedDebtCashPortion, debtCap, liquidNow);
      if (debtCashTarget > 0) {
        actualDebtRepayCashOutflow = withdraw(debtCashTarget, false);
      }
    }
    if (requestedEquityCashPortion > 0) {
      actualEquityCashOutflow = withdraw(requestedEquityCashPortion, false);
    }
  }

  let remainingDirectSwap = directSwapFunding;
  if (eff.debtDeltaMan) {
    if (eff.debtDeltaMan > 0) {
      otherDebt += explicitDebtFunding;
    } else {
      const totalDebtBefore = otherDebt + mortgageDebt;
      const capped = Math.min(totalDebtBefore, requestedDebtRepay);
      const fromSwap = Math.min(capped, remainingDirectSwap);
      remainingDirectSwap -= fromSwap;
      const fromExplicitCash = Math.min(capped - fromSwap, actualDebtRepayCashOutflow);
      const remNeed = capped - fromSwap - fromExplicitCash;
      const fromCash = Math.min(buckets.cashMan, remNeed);
      buckets.cashMan -= fromCash;
      let rem = fromSwap + fromExplicitCash + fromCash;
      const rOther = Math.min(otherDebt, rem);
      otherDebt -= rOther;
      rem -= rOther;
      const rMort = Math.min(mortgageDebt, rem);
      mortgageDebt -= rMort;
    }
  }

  if (eff.debtForgiveMan && eff.debtForgiveMan > 0) {
    let forgive = eff.debtForgiveMan;
    const fOther = Math.min(otherDebt, forgive);
    otherDebt -= fOther;
    forgive -= fOther;
    const fMort = Math.min(mortgageDebt, forgive);
    mortgageDebt -= fMort;
  }

  let remainingEqFunding = actualEquityCashOutflow + remainingDirectSwap + explicitDebtFunding;
  for (const [k, raw] of entries) {
    if (!raw || raw <= 0) continue;
    if (probeState.age < 20) {
      buckets[k] += raw;
      continue;
    }
    const direct = Math.min(raw, remainingEqFunding);
    remainingEqFunding -= direct;
    const extra = raw - direct;
    const fromCash = Math.min(buckets.cashMan, extra);
    buckets.cashMan -= fromCash;
    buckets[k] += direct + fromCash;
  }

  const nwBefore =
    probeState.cashMan +
    probeState.krStockMan +
    probeState.usStockMan +
    probeState.highRiskMan -
    probeState.otherDebtMan -
    probeState.mortgageDebtMan;
  const nwAfter =
    buckets.cashMan +
    buckets.krStockMan +
    buckets.usStockMan +
    buckets.highRiskMan -
    otherDebt -
    mortgageDebt;
  const diff = nwAfter - nwBefore;
  return Object.is(diff, -0) ? 0 : diff;
}

export function stripNarrativeKeys(eff: Record<string, unknown>): string {
  if (!eff || typeof eff !== 'object') return '{}';
  const { outcomeText: _o, milestoneTag: _m, scheduleEvent: _s, ...rest } = eff;
  return JSON.stringify(rest);
}

/**
 * Verifies that every choice's preview and actual branches obey strict honesty & double-entry accounting
 * across multiple representative player states (including low-cash and zero-liquid states):
 * - Never promises higher stat gains or hides guaranteed stat penalties in preview
 * - Never inflates inflows or hides guaranteed cash outflows, debt, or living cost increases
 * - Never mints unfunded equity in static, preview, success, or failure branches (age >= 20)
 * - Never pushes a low-cash player into unintended debt on an unleveraged investment choice
 * - Never pays investment profits on zero invested capital or advertises upfront cash windfall on cash bets
 * - Never puts phantom flags in preview that appear in neither outcome
 */
export function auditChoicePreviewHonesty(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  if (!Array.isArray(events)) return [];
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const probeSetups = [
    {
      tag: 'mid_jeonse',
      age: 35,
      year: 2020,
      regime: 'sideways' as const,
      career: 'tech_it' as const,
      housing: 'jeonse' as const,
      cashMan: 15000,
      krStockMan: 10000,
      usStockMan: 10000,
      highRiskMan: 5000,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 6000,
      flags: [] as string[],
    },
    {
      tag: 'low_cash_rent',
      age: 26,
      year: 2015,
      regime: 'sideways' as const,
      career: 'sme_office' as const,
      housing: 'monthly_rent' as const,
      cashMan: 300,
      krStockMan: 200,
      usStockMan: 200,
      highRiskMan: 100,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 2500,
      annualIncomeMan: 3400,
      flags: [] as string[],
    },
    {
      tag: 'thin_cash_100',
      age: 28,
      year: 2017,
      regime: 'sideways' as const,
      career: 'sme_office' as const,
      housing: 'monthly_rent' as const,
      cashMan: 100,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 3400,
      flags: [] as string[],
    },
    {
      tag: 'zero_liquid',
      age: 32,
      year: 2018,
      regime: 'sideways' as const,
      career: 'sme_office' as const,
      housing: 'monthly_rent' as const,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 4000,
      flags: [] as string[],
    },
    {
      tag: 'owner_rate_shock',
      age: 42,
      year: 2022,
      regime: 'rate_shock' as const,
      career: 'conglomerate' as const,
      housing: 'owner' as const,
      cashMan: 4000,
      krStockMan: 6000,
      usStockMan: 6000,
      highRiskMan: 1500,
      homeValueMan: 70000,
      mortgageDebtMan: 32000,
      otherDebtMan: 3000,
      annualIncomeMan: 8000,
      flags: ['married', 'has_child', 'bought_home'],
    },
    {
      tag: 'late_crash',
      age: 54,
      year: 2008,
      regime: 'crash' as const,
      career: 'startup_founder' as const,
      housing: 'owner' as const,
      cashMan: 35000,
      krStockMan: 20000,
      usStockMan: 20000,
      highRiskMan: 8000,
      homeValueMan: 85000,
      mortgageDebtMan: 8000,
      otherDebtMan: 0,
      annualIncomeMan: 11000,
      flags: ['married', 'startup_founder', 'arc_startup_active', 'arc_startup_scaled'],
    },
    {
      tag: 'historic_1950',
      age: 28,
      year: 1950,
      regime: 'crash' as const,
      career: 'sme_office' as const,
      housing: 'monthly_rent' as const,
      cashMan: 800,
      krStockMan: 200,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 200,
      annualIncomeMan: 2600,
      annualPensionMan: 0,
      bioAugmentLevel: 0,
      bioMaintenanceCostMan: 0,
      flags: [] as string[],
    },
    {
      tag: 'senior_retired_72',
      age: 72,
      year: 2038,
      regime: 'sideways' as const,
      career: 'retired' as const,
      housing: 'owner' as const,
      cashMan: 9000,
      krStockMan: 6000,
      usStockMan: 8000,
      highRiskMan: 0,
      homeValueMan: 55000,
      mortgageDebtMan: 5000,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 1600,
      bioAugmentLevel: 0,
      bioMaintenanceCostMan: 0,
      flags: ['married', 'has_child'],
    },
    {
      tag: 'cyber_bio_95',
      age: 95,
      year: 2072,
      regime: 'expansion' as const,
      career: 'retired' as const,
      housing: 'owner' as const,
      cashMan: 6000,
      krStockMan: 4000,
      usStockMan: 12000,
      highRiskMan: 1000,
      homeValueMan: 60000,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 1800,
      bioAugmentLevel: 1,
      bioMaintenanceCostMan: 420,
      flags: ['bio_augmented'],
    },
    {
      tag: 'senior_zero_cash_80',
      age: 80,
      year: 2060,
      regime: 'sideways' as const,
      career: 'retired' as const,
      housing: 'monthly_rent' as const,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 1200,
      bioAugmentLevel: 1,
      bioMaintenanceCostMan: 420,
      flags: ['bio_augmented'],
    },
  ];

  const probes = probeSetups.map((p) => {
    const market = { ...resolveMarketYear(p.year, p.regime, 123).market, regime: p.regime };
    const state: LifeSimState = {
      ...base,
      age: p.age,
      year: p.year,
      career: p.career,
      housing: p.housing,
      currentMarket: market,
      cashMan: p.cashMan,
      krStockMan: p.krStockMan,
      usStockMan: p.usStockMan,
      highRiskMan: p.highRiskMan,
      homeValueMan: p.homeValueMan,
      mortgageDebtMan: p.mortgageDebtMan,
      otherDebtMan: p.otherDebtMan,
      annualIncomeMan: p.annualIncomeMan,
      annualPensionMan:
        'annualPensionMan' in p && p.annualPensionMan !== undefined
          ? p.annualPensionMan
          : base.annualPensionMan,
      bioAugmentLevel:
        'bioAugmentLevel' in p && p.bioAugmentLevel !== undefined
          ? p.bioAugmentLevel
          : base.bioAugmentLevel,
      bioMaintenanceCostMan:
        'bioMaintenanceCostMan' in p && p.bioMaintenanceCostMan !== undefined
          ? p.bioMaintenanceCostMan
          : base.bioMaintenanceCostMan,
      flags: [...p.flags],
      stats: { career: 60, literacy: 60, happiness: 60, health: 65 },
    };
    return { tag: p.tag, state, market };
  });
  const richProbe = probes[0]!;
  const zeroProbe = probes.find((p) => p.tag === 'zero_liquid')!;

  const statKeys = ['career', 'literacy', 'happiness', 'health'] as const;
  const seenKeys = new Set<string>();
  const pushViolation = (eventId: string, field: string, detail: string) => {
    const k = `${eventId}|${field}`;
    if (seenKeys.has(k)) return;
    seenKeys.add(k);
    violations.push({
      kind: 'preview_dishonesty',
      eventId,
      field,
      detail,
    });
  };

  const checkDoubleEntryAccounting = (
    ev: LifeEventDefinition,
    choiceId: string,
    branchTag: 'static' | 'preview' | 'success' | 'failure',
    eff: {
      windfallCashMan?: number;
      cashDeltaMan?: number;
      krStockDeltaMan?: number;
      usStockDeltaMan?: number;
      highRiskDeltaMan?: number;
      debtDeltaMan?: number;
    },
    probeTag: string,
    probeState: LifeSimState,
  ) => {
    if (ev.maxAge < 20) return;

    const rawDeltas = [
      eff?.windfallCashMan,
      eff?.cashDeltaMan,
      eff?.krStockDeltaMan,
      eff?.usStockDeltaMan,
      eff?.highRiskDeltaMan,
      eff?.debtDeltaMan,
    ];
    if (rawDeltas.some((v) => v !== undefined && (typeof v !== 'number' || !Number.isFinite(v)))) {
      pushViolation(
        ev.id,
        `choice.${choiceId}.${branchTag}.nonFiniteDelta`,
        `Non-finite numeric delta in ${ev.id}:${choiceId} (${branchTag}, ${probeTag})`,
      );
      return;
    }

    const posEq =
      Math.max(0, eff.krStockDeltaMan ?? 0) +
      Math.max(0, eff.usStockDeltaMan ?? 0) +
      Math.max(0, eff.highRiskDeltaMan ?? 0);
    if (posEq <= 0) return;

    const actualNegEq =
      Math.min(probeState.krStockMan, Math.max(0, -(eff.krStockDeltaMan ?? 0))) +
      Math.min(probeState.usStockMan, Math.max(0, -(eff.usStockDeltaMan ?? 0))) +
      Math.min(probeState.highRiskMan, Math.max(0, -(eff.highRiskDeltaMan ?? 0)));
    const cashOut = Math.max(0, -(eff.cashDeltaMan ?? 0));
    const cashIn = Math.max(0, eff.cashDeltaMan ?? 0);
    const windfall = Math.max(0, eff.windfallCashMan ?? 0);
    const debtIn = Math.max(0, eff.debtDeltaMan ?? 0);
    const debtRepay = Math.max(0, -(eff.debtDeltaMan ?? 0));
    const directSwap = Math.max(0, actualNegEq - cashIn);
    const explicitRepay = Math.min(
      debtRepay,
      probeState.otherDebtMan + probeState.mortgageDebtMan,
      cashOut + directSwap,
    );
    const explicitPool = Math.max(0, cashOut + directSwap - explicitRepay) + debtIn;
    const unspentWindfall = Math.max(0, windfall - cashOut);
    const maxLegitimateFunding = explicitPool + unspentWindfall;

    if (!Number.isFinite(posEq) || !Number.isFinite(maxLegitimateFunding) || posEq > maxLegitimateFunding + 1) {
      pushViolation(
        ev.id,
        `choice.${choiceId}.${branchTag}.unfundedEquity`,
        `Double-entry violation in ${ev.id}:${choiceId} (${branchTag}, ${probeTag}) — equity +${posEq} exceeds explicit funding ${maxLegitimateFunding}`,
      );
    }

    if (branchTag !== 'failure') {
      const liquidAvailable =
        probeState.cashMan +
        probeState.krStockMan +
        probeState.usStockMan +
        probeState.highRiskMan -
        actualNegEq +
        windfall +
        cashIn;
      if (!Number.isFinite(cashOut) || !Number.isFinite(liquidAvailable) || cashOut > liquidAvailable + 1) {
        pushViolation(
          ev.id,
          `choice.${choiceId}.${branchTag}.unintendedDebt`,
          `Low-cash debt creation in ${ev.id}:${choiceId} (${branchTag}, ${probeTag}) — cash outflow ${cashOut} exceeds available liquid ${liquidAvailable} on equity buy`,
        );
      }
    }
  };

  for (const ev of events) {
    if (!ev || typeof ev.id !== 'string' || !Array.isArray(ev.choices)) continue;
    for (const ch of ev.choices) {
      if (typeof ch.effect !== 'function') {
        for (const { tag, state: probeState } of probes) {
          checkDoubleEntryAccounting(ev, ch.id, 'static', ch.effect, tag, probeState);
        }
        continue;
      }

      // Check cash-funded stochastic bets for upfront preview windfalls and zero-capital profits/debt
      if (ev.maxAge >= 20) {
        const prevRich = ch.effect(richProbe.state, richProbe.market, { isPreview: true });
        const sucRich = ch.effect(richProbe.state, richProbe.market, { forceOutcome: 'success' });
        const failRich = ch.effect(richProbe.state, richProbe.market, { forceOutcome: 'failure' });
        const actualRich = ch.effect(richProbe.state, richProbe.market);
        const prevRichSig = stripNarrativeKeys(prevRich as unknown as Record<string, unknown>);
        const sucRichSig = stripNarrativeKeys(sucRich as unknown as Record<string, unknown>);
        const failRichSig = stripNarrativeKeys(failRich as unknown as Record<string, unknown>);
        const actualRichSig = stripNarrativeKeys(actualRich as unknown as Record<string, unknown>);
        const isStochastic =
          prevRichSig !== sucRichSig &&
          prevRichSig !== failRichSig &&
          actualRichSig !== prevRichSig;

        if (isStochastic) {
          const richPosEq =
            Math.max(0, prevRich.krStockDeltaMan ?? 0) +
            Math.max(0, prevRich.usStockDeltaMan ?? 0) +
            Math.max(0, prevRich.highRiskDeltaMan ?? 0);
          const richNetCashOut = Math.max(
            0,
            -(prevRich.cashDeltaMan ?? 0) - Math.max(0, prevRich.windfallCashMan ?? 0),
          );
          const isCashFundedBet =
            richPosEq > 0 && richNetCashOut > 0 && (prevRich.debtDeltaMan ?? 0) <= 0;

          if (isCashFundedBet) {
            if ((prevRich.windfallCashMan ?? 0) > 0) {
              pushViolation(
                ev.id,
                `choice.${ch.id}.preview.upfrontWindfall`,
                `Preview dishonesty in ${ev.id}:${ch.id} — cash-funded risky bet advertises upfront windfallCashMan=${prevRich.windfallCashMan} in preview`,
              );
            }
            const prevZero = ch.effect(zeroProbe.state, zeroProbe.market, { isPreview: true });
            const sucZero = ch.effect(zeroProbe.state, zeroProbe.market, {
              forceOutcome: 'success',
            });
            const failZero = ch.effect(zeroProbe.state, zeroProbe.market, {
              forceOutcome: 'failure',
            });
            for (const [bTag, effZero] of [
              ['preview', prevZero],
              ['success', sucZero],
              ['failure', failZero],
            ] as const) {
              const zeroPosEq =
                Math.max(0, effZero.krStockDeltaMan ?? 0) +
                Math.max(0, effZero.usStockDeltaMan ?? 0) +
                Math.max(0, effZero.highRiskDeltaMan ?? 0);
              if (
                zeroPosEq > 0 ||
                (effZero.windfallCashMan ?? 0) > 0 ||
                (effZero.cashDeltaMan ?? 0) < 0 ||
                (effZero.debtDeltaMan ?? 0) > 0
              ) {
                pushViolation(
                  ev.id,
                  `choice.${ch.id}.${bTag}.zeroCapitalProfit`,
                  `Zero-capital accounting violation in ${ev.id}:${ch.id} (${bTag}, zero_liquid) — cash=${effZero.cashDeltaMan ?? 0}, wf=${effZero.windfallCashMan ?? 0}, eq=${zeroPosEq}, debt=${effZero.debtDeltaMan ?? 0}`,
                );
              }
            }
          }
        }
      }

      for (const { tag, state: probeState, market } of probes) {
        const prev = ch.effect(probeState, market, { isPreview: true });
        const suc = ch.effect(probeState, market, { forceOutcome: 'success' });
        const fail = ch.effect(probeState, market, { forceOutcome: 'failure' });

        // Always enforce double-entry accounting on all resolved branches (even deterministic choices)
        checkDoubleEntryAccounting(ev, ch.id, 'preview', prev, tag, probeState);
        checkDoubleEntryAccounting(ev, ch.id, 'success', suc, tag, probeState);
        checkDoubleEntryAccounting(ev, ch.id, 'failure', fail, tag, probeState);

        const prevSig = stripNarrativeKeys(prev as unknown as Record<string, unknown>);
        const sucSig = stripNarrativeKeys(suc as unknown as Record<string, unknown>);
        const failSig = stripNarrativeKeys(fail as unknown as Record<string, unknown>);
        if (prevSig === sucSig || prevSig === failSig) continue;

        // Deterministic contextual helpers (resolveContextualInvestEffect / resolveDebtRepayEffect)
        // execute identically in preview and actual play, whereas stochastic choices differ from their
        // forced branches without using hidden state-only preview overrides. Still check strict bounds
        // whenever prev differs from BOTH forced outcomes AND also matches neither deterministic actual branch.
        const actualSample = ch.effect(probeState, market);
        const actualSig = stripNarrativeKeys(actualSample as unknown as Record<string, unknown>);
        // If actual play returns the EXACT same deterministic third branch as preview (e.g. thinCash/lowCash),
        // it is an honest deterministic contextual preview, not a stochastic preview.
        if (actualSig === prevSig && prevSig !== sucSig && prevSig !== failSig) {
          continue;
        }

        for (const k of statKeys) {
          const pVal = prev.statsDelta?.[k] ?? 0;
          const sVal = suc.statsDelta?.[k] ?? 0;
          const fVal = fail.statsDelta?.[k] ?? 0;
          const maxVal = Math.max(sVal, fVal);
          if (!Number.isFinite(pVal) || !Number.isFinite(sVal) || !Number.isFinite(fVal) || pVal > maxVal) {
            pushViolation(
              ev.id,
              `choice.${ch.id}.preview.statsDelta.${k}`,
              `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview ${k}=${pVal} exceeds max actual ${maxVal}`,
            );
          }
        }

        const numericChecks: Array<{
          field:
            | 'windfallCashMan'
            | 'cashDeltaMan'
            | 'highRiskDeltaMan'
            | 'krStockDeltaMan'
            | 'usStockDeltaMan'
            | 'incomeDeltaMan';
        }> = [
          { field: 'windfallCashMan' },
          { field: 'cashDeltaMan' },
          { field: 'highRiskDeltaMan' },
          { field: 'krStockDeltaMan' },
          { field: 'usStockDeltaMan' },
          { field: 'incomeDeltaMan' },
        ];
        for (const { field } of numericChecks) {
          const pVal = prev[field] ?? 0;
          const sVal = suc[field] ?? 0;
          const fVal = fail[field] ?? 0;
          const maxVal = Math.max(sVal, fVal);
          if (!Number.isFinite(pVal) || !Number.isFinite(sVal) || !Number.isFinite(fVal) || pVal > maxVal) {
            pushViolation(
              ev.id,
              `choice.${ch.id}.preview.${field}`,
              `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview ${field}=${pVal} exceeds max actual ${maxVal}`,
            );
          }
        }

        const pDebt = prev.debtDeltaMan ?? 0;
        const sDebt = suc.debtDeltaMan ?? 0;
        const fDebt = fail.debtDeltaMan ?? 0;
        const minDebt = Math.min(sDebt, fDebt);
        if (!Number.isFinite(pDebt) || !Number.isFinite(sDebt) || !Number.isFinite(fDebt) || pDebt < minDebt) {
          pushViolation(
            ev.id,
            `choice.${ch.id}.preview.debtDeltaMan`,
            `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview debtDeltaMan=${pDebt} understates min actual ${minDebt}`,
          );
        }

        const pLiving = prev.livingCostDeltaMan ?? 0;
        const sLiving = suc.livingCostDeltaMan ?? 0;
        const fLiving = fail.livingCostDeltaMan ?? 0;
        const minLiving = Math.min(sLiving, fLiving);
        if (!Number.isFinite(pLiving) || !Number.isFinite(sLiving) || !Number.isFinite(fLiving) || pLiving < minLiving) {
          pushViolation(
            ev.id,
            `choice.${ch.id}.preview.livingCostDeltaMan`,
            `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview livingCostDeltaMan=${pLiving} understates min actual ${minLiving}`,
          );
        }

        const pMult = prev.incomeMultiplier ?? 1;
        const sMult = suc.incomeMultiplier ?? 1;
        const fMult = fail.incomeMultiplier ?? 1;
        const maxMult = Math.max(sMult, fMult);
        if (!Number.isFinite(pMult) || !Number.isFinite(sMult) || !Number.isFinite(fMult) || pMult > maxMult + 1e-6) {
          pushViolation(
            ev.id,
            `choice.${ch.id}.preview.incomeMultiplier`,
            `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview incomeMultiplier=${pMult} exceeds max actual ${maxMult}`,
          );
        }

        const pNet = estimateDoubleEntryNetWorthDelta(prev, probeState);
        const sNet = estimateDoubleEntryNetWorthDelta(suc, probeState);
        const fNet = estimateDoubleEntryNetWorthDelta(fail, probeState);
        const maxNet = Math.max(sNet, fNet);
        if (!Number.isFinite(pNet) || !Number.isFinite(sNet) || !Number.isFinite(fNet) || pNet > maxNet + 1) {
          pushViolation(
            ev.id,
            `choice.${ch.id}.preview.netWorthDelta`,
            `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — preview netWorthDelta=${pNet} exceeds max actual ${maxNet}`,
          );
        }

        for (const fl of prev.addFlags ?? []) {
          const inSuc = (suc.addFlags ?? []).includes(fl);
          const inFail = (fail.addFlags ?? []).includes(fl);
          if (!inSuc && !inFail) {
            pushViolation(
              ev.id,
              `choice.${ch.id}.preview.addFlags.${fl}`,
              `Preview dishonesty in ${ev.id}:${ch.id} (${tag}) — phantom flag "${fl}" absent from both outcomes`,
            );
          }
        }
      }
    }
  }

  return violations;
}
