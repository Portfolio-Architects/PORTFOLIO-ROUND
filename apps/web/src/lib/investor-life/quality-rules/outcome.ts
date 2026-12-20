import { CAREER_LABELS, REGION_LIST } from '../birth.js';
import { createInitialLifeState, startPlayingLife } from '../engine.js';
import { resolveMarketYear } from '../market-timeline.js';
import type { EventChoiceEffect, LifeEventDefinition, LifeSimState } from '../types.js';
import { estimateDoubleEntryNetWorthDelta, stripNarrativeKeys } from './choice-preview.js';
import {
  AUDIT_ALL_FLAGS,
  findForbiddenAiPhrases,
  GRADE_RANK_PATTERN,
  hasDecorativePunctuation,
  type QualityViolation,
} from './constants.js';

const VALID_RO_COMPOUND_SUFFIXES =
  /(?:경로|통로|판로|항로|선로|진로|근로|행로|순환로|테헤란로|중앙로|삼성로|간선로|광로)$/;

/**
 * Detects broken Korean instrumental/directional particle attachment (`으로`/`로`),
 * including attached postpositions (`로는`/`로도`/`로서`/`로써`/`로부터`/`로까지`),
 * e.g. `직장인로`, `과장로서`, `투자자으로`, `길으로`.
 */
export function detectKoreanParticleRoMismatch(text: string): string | null {
  if (typeof text !== 'string' || !text) return null;
  for (const m of text.matchAll(
    /(?<![가-힣])([가-힣]+?)(으로|로)(?=(?:는|도|만|서|써|부터|까지)?(?:\s|$|[,.!?]))/g,
  )) {
    const stem = m[1]!;
    const part = m[2]!;
    const full = m[0];
    const code = stem.charCodeAt(stem.length - 1);
    if (code < 0xac00 || code > 0xd7a3) continue;
    const jong = (code - 0xac00) % 28;
    if (part === '으로' && (jong === 0 || jong === 8)) {
      return `Invalid Korean particle "${full}" (expected "${stem}로")`;
    }
    if (
      part === '로' &&
      stem.length >= 2 &&
      jong !== 0 &&
      jong !== 8 &&
      !VALID_RO_COMPOUND_SUFFIXES.test(full)
    ) {
      return `Invalid Korean particle "${full}" (expected "${stem}으로")`;
    }
  }
  return null;
}

const OUTCOME_ZERO_DEBT_REPAY_RE =
  /(?:대출\s*(?:원금)?을?\s*(?:줄였|갚았|상환|청산|털어|정리|덜었)|빚을?\s*(?:줄였|갚았|털어|정리|청산|덜었)|남은\s*빚을\s*(?:정리|갚|줄))/;
const OUTCOME_ZERO_DEBT_NEGATION_RE =
  /(?:학자금|대출\s*없이|대출을\s*내지|빚\s*없이|빚을\s*지지|남은\s*대출|갚을\s*대출이\s*없|없어|안\s*지|피했|막았|대출\s*상환\s*(?:계획|부담))/;
const OUTCOME_ZERO_REPAY_CLAIM_RE =
  /(?:소액만\s*상환|일부\s*상환|원금은?\s*조금만\s*줄이|대출\s*원금을?\s*(?:줄였|갚았|상환|청산|털어|정리|덜었))/;
const OUTCOME_ZERO_REPAY_NEGATION_RE =
  /(?:못하고|미뤘|못했|계획을\s*세웠|상환\s*부담|줄이지\s*못)/;
const OUTCOME_FULL_DEBT_CLEAR_RE =
  /(?:빚을?\s*(?:모두|완전히)\s*(?:정리|털어|갚았|청산)|은퇴\s*전날\s*빚을\s*정리하고\s*나니\s*어깨\s*위의\s*짐이\s*완전히|학자금\s*빚을\s*빠르게\s*정리하자)/;
const OUTCOME_ZERO_STOCK_SELL_RE =
  /(?:보유\s*(?:중인\s*)?(?:주식|종목|배당주)을?\s*(?:팔|매도|정리|청산)|주식을\s*(?:전량|일부|모두)?\s*(?:매도|팔아|처분|정리|청산)|꿈의\s*주식을\s*정리|아픈\s*손절을\s*실행|기존\s*물량을\s*끝까지\s*지켜)/;
const OUTCOME_ZERO_STOCK_NEGATION_RE = /(?:없어|않았|못했|대신|비워\s*둔)/;
const OUTCOME_ZERO_CASH_BUY_RE =
  /(?:일부만\s*옮겼|소액만\s*옮겼|분할\s*매수|추가\s*매수\s*자금|종잣돈을\s*넣어|현금을\s*투입|광고가\s*한창일\s*때\s*들어가|떨어지는\s*칼날을\s*잡았|주식을\s*(?:샀|매수|담았)|지분을?\s*담았|지분에\s*조금씩\s*돈을\s*실었|일부를?\s*분할해\s*담았|비중을\s*늘렸|자금을\s*나누었|기술주에\s*힘을\s*실었|나눠\s*담은\s*지수가|기업에\s*먼저\s*투자했|헬스케어에\s*투자했)/;
const OUTCOME_ZERO_CASH_NEGATION_RE = /(?:미루|보류|포기|없어|없었|부족해|않았|못했|대신|관망)/;
const OUTCOME_ALREADY_OWNER_RE =
  /(?:첫\s*집을?\s*(?:장만|마련)|내\s*집을?\s*처음\s*(?:장만|마련)|무주택을\s*벗어)/;
const OUTCOME_SIGN_GAIN_RE =
  /(?:큰\s*수익|차익을\s*실현|원금을\s*지켰|자산이\s*크게\s*불|목돈을\s*손에\s*쥐)/;
const OUTCOME_SIGN_GAIN_CAVEAT_RE = /(?:손실|줄었|깎였|비용|부담|대출|세금|반납|값)/;
const OUTCOME_SIGN_LOSS_RE =
  /(?:전액\s*손실|원금\s*(?:대부분|절반|모두)을?\s*(?:날렸|잃었)|막대한\s*빚을\s*졌)/;
const OUTCOME_SIGN_LOSS_CAVEAT_RE = /(?:만회|회복|보상|보험|합의금|매각|청산|건졌|남겼)/;

/**
 * Single Source of Truth checker verifying a resolved turn's `outcomeText` against
 * the pre-choice player state and actual `EventChoiceEffect` deltas.
 */
export function detectOutcomeContextMismatch(
  outcomeText: string,
  eff: EventChoiceEffect,
  stateBefore: Pick<
    LifeSimState,
    | 'age'
    | 'cashMan'
    | 'krStockMan'
    | 'usStockMan'
    | 'highRiskMan'
    | 'otherDebtMan'
    | 'mortgageDebtMan'
    | 'housing'
    | 'career'
    | 'annualIncomeMan'
  >,
): string | null {
  if (typeof outcomeText !== 'string') return 'outcome_too_short';
  const trimmed = outcomeText.trim();
  if (trimmed.length < 8) return 'outcome_too_short';
  if (trimmed.length > 165) return 'outcome_too_long';
  if (!eff || typeof eff !== 'object' || !stateBefore || typeof stateBefore !== 'object') {
    return null;
  }

  const nwDelta = estimateDoubleEntryNetWorthDelta(eff, stateBefore);
  if (!Number.isFinite(nwDelta)) {
    return 'non_finite_net_worth_delta';
  }

  const totalDebtBefore = stateBefore.otherDebtMan + stateBefore.mortgageDebtMan;
  const totalStocksBefore =
    stateBefore.krStockMan + stateBefore.usStockMan + stateBefore.highRiskMan;
  const totalLiquidBefore = stateBefore.cashMan + totalStocksBefore;
  const posEqReq =
    Math.max(0, eff.krStockDeltaMan ?? 0) +
    Math.max(0, eff.usStockDeltaMan ?? 0) +
    Math.max(0, eff.highRiskDeltaMan ?? 0);

  if (
    totalDebtBefore <= 0 &&
    (eff.debtDeltaMan ?? 0) === 0 &&
    (eff.debtForgiveMan ?? 0) <= 0 &&
    !eff.buyHome &&
    OUTCOME_ZERO_DEBT_REPAY_RE.test(trimmed) &&
    !OUTCOME_ZERO_DEBT_NEGATION_RE.test(trimmed)
  ) {
    return 'zero_debt_repay_outcome';
  }

  if (
    totalDebtBefore > 0 &&
    (eff.debtDeltaMan ?? 0) === 0 &&
    (eff.debtForgiveMan ?? 0) <= 0 &&
    !eff.buyHome &&
    !eff.sellHome &&
    OUTCOME_ZERO_REPAY_CLAIM_RE.test(trimmed) &&
    !OUTCOME_ZERO_REPAY_NEGATION_RE.test(trimmed)
  ) {
    return 'zero_repay_debt_outcome';
  }

  if (
    totalDebtBefore > 100 &&
    (eff.debtDeltaMan ?? 0) <= 0 &&
    (eff.debtForgiveMan ?? 0) <= 0 &&
    totalDebtBefore + (eff.debtDeltaMan ?? 0) > 100 &&
    OUTCOME_FULL_DEBT_CLEAR_RE.test(trimmed)
  ) {
    return 'unpaid_debt_full_payoff_outcome';
  }

  if (
    totalStocksBefore <= 0 &&
    (eff.krStockDeltaMan ?? 0) >= 0 &&
    (eff.usStockDeltaMan ?? 0) >= 0 &&
    (eff.highRiskDeltaMan ?? 0) >= 0 &&
    OUTCOME_ZERO_STOCK_SELL_RE.test(trimmed) &&
    !OUTCOME_ZERO_STOCK_NEGATION_RE.test(trimmed)
  ) {
    return 'zero_stock_sell_outcome';
  }

  if (
    stateBefore.age >= 20 &&
    totalLiquidBefore <= 0 &&
    posEqReq === 0 &&
    (eff.debtDeltaMan ?? 0) <= 0 &&
    (eff.windfallCashMan ?? 0) <= 0 &&
    (eff.cashDeltaMan ?? 0) >= 0 &&
    !eff.buyHome &&
    !eff.sellHome &&
    OUTCOME_ZERO_CASH_BUY_RE.test(trimmed) &&
    !OUTCOME_ZERO_CASH_NEGATION_RE.test(trimmed)
  ) {
    return 'zero_cash_false_invest_outcome';
  }

  if (
    stateBefore.age >= 20 &&
    totalLiquidBefore <= 0 &&
    (eff.pensionDeltaMan ?? 0) > 0 &&
    (eff.cashDeltaMan ?? 0) >= 0 &&
    /(?:현금이\s*부족해|투자를\s*미루|여유\s*현금이\s*없어|관망했)/.test(trimmed)
  ) {
    return 'zero_cash_free_pension_outcome';
  }

  if (
    stateBefore.housing === 'owner' &&
    !eff.buyHome &&
    !eff.sellHome &&
    OUTCOME_ALREADY_OWNER_RE.test(trimmed)
  ) {
    return 'already_owner_first_home_outcome';
  }

  if (
    !eff.buyHome &&
    nwDelta <= -1500 &&
    OUTCOME_SIGN_GAIN_RE.test(trimmed) &&
    !OUTCOME_SIGN_GAIN_CAVEAT_RE.test(trimmed)
  ) {
    return 'sign_contradiction_gain_on_loss';
  }
  if (
    nwDelta >= 1500 &&
    OUTCOME_SIGN_LOSS_RE.test(trimmed) &&
    !OUTCOME_SIGN_LOSS_CAVEAT_RE.test(trimmed)
  ) {
    return 'sign_contradiction_loss_on_gain';
  }

  return null;
}

/**
 * Exhaustive meta-audit of `outcomeText` truthfulness & editorial compliance across all events:
 * - Zero decorative punctuation, forbidden AI phrases, raw markdown, grade ranks, or Korean `으로/로` errors
 * - Zero factual contradictions against live state (`zero_debt`, `zero_stock`, `zero_cash`, `owner`, `partial_debt_zero_cash`)
 * - Zero asymmetric zero-liquid failure guards (choices that guard zero-capital `success` text must also guard `failure` text)
 */
export function auditOutcomeTextConsistency(
  events: readonly LifeEventDefinition[],
): QualityViolation[] {
  if (!Array.isArray(events)) return [];
  const violations: QualityViolation[] = [];
  const base = startPlayingLife(createInitialLifeState(2026));
  const seen = new Set<string>();

  const push = (
    kind: QualityViolation['kind'],
    eventId: string,
    field: string,
    detail: string,
    year?: number,
  ) => {
    const key = `${kind}|${eventId}|${field}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({ kind, eventId, field, ...(year !== undefined ? { year } : {}), detail });
  };

  const arcActiveFlags = AUDIT_ALL_FLAGS.filter((f) => f.startsWith('arc_') && f.endsWith('_active'));
  const outcomeProbeCareers = Object.keys(CAREER_LABELS) as Array<keyof typeof CAREER_LABELS>;
  const outcomeProbeRegions = REGION_LIST.map((r) => r.id);
  const outcomeProbeHousings = ['jeonse', 'monthly_rent', 'owner', 'parents'] as const;
  const outcomeProbeRegimes = ['sideways', 'crash', 'expansion', 'correction', 'rate_shock'] as const;
  const outcomeProbeYears = [1950, 1965, 1986, 1997, 2000, 2005, 2008, 2013, 2017, 2020, 2021, 2022, 2024, 2070, 2090, 2115];
  const outcomeProbeFlagSets: readonly string[][] = [
    ['married', 'has_child', 'student_loan', 'margin_addicted', 'vocational_early_start', 'moved_to_seoul', 'stayed_hometown', ...arcActiveFlags],
    ['married', 'student_loan', ...arcActiveFlags],
    ['divorced', 'has_child'],
    ['single_by_choice'],
    ['childhood_shareholder', 'teen_part_time', 'student_loan', 'startup_founder', 'fulltime_trader', 'high_birth_slipped', 'vocational_early_start', 'margin_addicted'],
    [],
  ];
  const outcomeProbeWealths = [
    { cashMan: 10000, krStockMan: 5000, usStockMan: 5000, highRiskMan: 3000, otherDebtMan: 2000, birthTier: 'middle' as const },
    { cashMan: 60000, krStockMan: 35000, usStockMan: 35000, highRiskMan: 25000, otherDebtMan: 6000, birthTier: 'top5' as const },
    { cashMan: 14000, krStockMan: 6000, usStockMan: 1000, highRiskMan: 4000, otherDebtMan: 3000, birthTier: 'bottom10' as const },
  ] as const;
  const outcomeProbeSeeds = [base.profile.seed, 2027, 2028, 2029, 100, 101] as const;

  const findMatchingOutcomeProbe = (
    ev: LifeEventDefinition,
  ): { commonBase: LifeSimState; market: LifeSimState['currentMarket']; probeYear: number } => {
    const defaultAge = Math.min(ev.maxAge, Math.max(ev.minAge, 35));
    const defaultYear = Math.min(ev.maxYear ?? 2024, Math.max(ev.minYear ?? 2020, 2022));
    const defaultMarket = resolveMarketYear(defaultYear, 'sideways', 400 + defaultYear).market;
    const defaultBase: LifeSimState = {
      ...base,
      profile: {
        ...base.profile,
        birthYear: Math.max(1900, Math.min(2026, defaultYear - defaultAge)),
      },
      age: defaultAge,
      year: defaultYear,
      career: defaultAge < 20 ? 'student' : defaultAge >= 61 ? 'retired' : 'sme_office',
      housing: defaultAge < 20 ? 'parents' : 'jeonse',
      currentMarket: defaultMarket,
      stats: { career: 65, literacy: 65, happiness: 65, health: 65 },
      flags: [...outcomeProbeFlagSets[0]!],
      cashMan: 10000,
      krStockMan: 5000,
      usStockMan: 5000,
      highRiskMan: 3000,
      otherDebtMan: 2000,
      mortgageDebtMan: 0,
      annualIncomeMan: 6000,
    };
    if (!ev.condition || ev.condition(defaultBase, defaultMarket)) {
      return { commonBase: defaultBase, market: defaultMarket, probeYear: defaultYear };
    }

    const candidateYears = outcomeProbeYears.filter(
      (y) =>
        (ev.minYear === undefined || y >= ev.minYear) &&
        (ev.maxYear === undefined || y <= ev.maxYear),
    );
    if (candidateYears.length === 0) candidateYears.push(defaultYear);
    const candidateAges = ev.maxAge === defaultAge ? [defaultAge] : [ev.maxAge, defaultAge];

    // Fast path 1: try each candidate year/regime/career/region/housing/flag/wealth independently (catches ~95% in <1ms)
    for (const yr of candidateYears) {
      const m = resolveMarketYear(yr, 'sideways', 400 + yr).market;
      const stYr = {
        ...defaultBase,
        profile: { ...defaultBase.profile, birthYear: Math.max(1900, Math.min(2026, yr - defaultAge)) },
        year: yr,
        bioAugmentLevel: yr >= 2060 ? 2 : 0,
        currentMarket: m,
      };
      if (ev.condition(stYr, m)) return { commonBase: stYr, market: m, probeYear: yr };
    }
    for (const regime of outcomeProbeRegimes) {
      const m = { ...resolveMarketYear(defaultYear, regime, 400 + defaultYear).market, regime };
      const stReg = { ...defaultBase, currentMarket: m };
      if (ev.condition(stReg, m)) return { commonBase: stReg, market: m, probeYear: defaultYear };
    }
    for (const career of outcomeProbeCareers) {
      const stC = { ...defaultBase, career };
      if (ev.condition(stC, defaultMarket)) return { commonBase: stC, market: defaultMarket, probeYear: defaultYear };
    }
    for (const region of outcomeProbeRegions) {
      const stR = { ...defaultBase, profile: { ...defaultBase.profile, birthRegion: region }, currentRegion: region };
      if (ev.condition(stR, defaultMarket)) return { commonBase: stR, market: defaultMarket, probeYear: defaultYear };
    }
    for (const housing of outcomeProbeHousings) {
      const stH = {
        ...defaultBase,
        housing,
        homeValueMan: housing === 'owner' ? 60000 : 0,
        mortgageDebtMan: housing === 'owner' ? 12000 : 0,
      };
      if (ev.condition(stH, defaultMarket)) return { commonBase: stH, market: defaultMarket, probeYear: defaultYear };
    }
    for (const flags of outcomeProbeFlagSets) {
      for (const age of candidateAges) {
        for (const seed of outcomeProbeSeeds) {
          const stF = {
            ...defaultBase,
            profile: { ...defaultBase.profile, seed, birthYear: Math.max(1900, Math.min(2026, defaultYear - age)) },
            age,
            flags,
            stats: { career: 65, literacy: 65, happiness: 50, health: 25 },
          };
          if (ev.condition(stF, defaultMarket)) return { commonBase: stF, market: defaultMarket, probeYear: defaultYear };
        }
      }
    }
    for (const wp of outcomeProbeWealths) {
      const stW = {
        ...defaultBase,
        profile: { ...defaultBase.profile, birthTier: wp.birthTier },
        cashMan: wp.cashMan,
        krStockMan: wp.krStockMan,
        usStockMan: wp.usStockMan,
        highRiskMan: wp.highRiskMan,
        otherDebtMan: wp.otherDebtMan,
      };
      if (ev.condition(stW, defaultMarket)) return { commonBase: stW, market: defaultMarket, probeYear: defaultYear };
    }

    for (const yr of candidateYears) {
      for (const age of candidateAges) {
        const birthYear = Math.max(1900, Math.min(2026, yr - age));
        for (const regime of outcomeProbeRegimes) {
          const market = { ...resolveMarketYear(yr, regime, 400 + yr).market, regime };
          for (const wp of outcomeProbeWealths) {
            for (const region of outcomeProbeRegions) {
              for (const career of outcomeProbeCareers) {
                for (const housing of outcomeProbeHousings) {
                  for (const flags of outcomeProbeFlagSets) {
                    for (const seed of outcomeProbeSeeds) {
                      const st: LifeSimState = {
                        ...base,
                        profile: {
                          ...base.profile,
                          seed,
                          birthYear,
                          birthRegion: region,
                          birthTier: wp.birthTier,
                        },
                        age,
                        year: yr,
                        currentRegion: region,
                        career,
                        housing,
                        currentMarket: market,
                        flags,
                        bioAugmentLevel: yr >= 2060 ? 2 : 0,
                        stats: { career: 65, literacy: 65, happiness: 50, health: 25 },
                        cashMan: wp.cashMan,
                        krStockMan: wp.krStockMan,
                        usStockMan: wp.usStockMan,
                        highRiskMan: wp.highRiskMan,
                        homeValueMan: housing === 'owner' ? 60000 : 0,
                        mortgageDebtMan: housing === 'owner' ? 12000 : 0,
                        otherDebtMan: wp.otherDebtMan,
                        annualIncomeMan: 6000,
                      };
                      if (ev.condition(st, market)) {
                        return { commonBase: st, market, probeYear: yr };
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
    return { commonBase: defaultBase, market: defaultMarket, probeYear: defaultYear };
  };

  for (const ev of events) {
    if (!ev || typeof ev.id !== 'string' || !Array.isArray(ev.choices)) continue;
    const { commonBase, market, probeYear } = findMatchingOutcomeProbe(ev);

    const edgeProbes: Array<{ tag: string; state: LifeSimState }> = [
      { tag: 'rich', state: commonBase },
      { tag: 'zero_debt', state: { ...commonBase, otherDebtMan: 0, mortgageDebtMan: 0 } },
      {
        tag: 'zero_stock',
        state: { ...commonBase, krStockMan: 0, usStockMan: 0, highRiskMan: 0 },
      },
      {
        tag: 'zero_cash',
        state: { ...commonBase, cashMan: 0, krStockMan: 0, usStockMan: 0, highRiskMan: 0 },
      },
      {
        tag: 'partial_debt_zero_cash',
        state: {
          ...commonBase,
          cashMan: 0,
          krStockMan: 0,
          usStockMan: 0,
          highRiskMan: 0,
          otherDebtMan: 5000,
          mortgageDebtMan: 0,
        },
      },
      {
        tag: 'owner',
        state: {
          ...commonBase,
          housing: 'owner',
          homeValueMan: 50000,
          mortgageDebtMan: 12000,
          cashMan: 15000,
        },
      },
    ];

    for (const ch of ev.choices) {
      // 1. Asymmetric zero-liquid failure guard check for function choices
      if (typeof ch.effect === 'function' && ev.maxAge >= 20) {
        const richSt = edgeProbes[0]!.state;
        const zeroSt = edgeProbes[3]!.state;
        const sRich = ch.effect(richSt, market, { forceOutcome: 'success' });
        const sZero = ch.effect(zeroSt, market, { forceOutcome: 'success' });
        const fRich = ch.effect(richSt, market, { forceOutcome: 'failure' });
        const fZero = ch.effect(zeroSt, market, { forceOutcome: 'failure' });
        const zeroFailMoved =
          Math.abs(fZero.cashDeltaMan ?? 0) +
          Math.abs(fZero.krStockDeltaMan ?? 0) +
          Math.abs(fZero.usStockDeltaMan ?? 0) +
          Math.abs(fZero.highRiskDeltaMan ?? 0) +
          Math.abs(fZero.debtDeltaMan ?? 0);
        if (
          sRich.outcomeText &&
          sZero.outcomeText &&
          fRich.outcomeText &&
          fZero.outcomeText &&
          sRich.outcomeText !== sZero.outcomeText &&
          fRich.outcomeText === fZero.outcomeText &&
          zeroFailMoved === 0
        ) {
          push(
            'outcome_text_mismatch',
            ev.id,
            `choice.${ch.id}.asymmetric_zero_liquid_failure`,
            `Asymmetric zero-liquid failure outcomeText in ${ev.id}:${ch.id} — success guards 0-cash ("${sZero.outcomeText}") but failure ignores 0-cash ("${fZero.outcomeText}")`,
            probeYear,
          );
        }
      }

      // 2. Per-probe outcomeText truthfulness & writing checks
      for (const { tag, state: probeState } of edgeProbes) {
        if (ev.condition && !ev.condition(probeState, market)) continue;
        if (ch.condition && !ch.condition(probeState, market)) continue;

        const branches =
          typeof ch.effect === 'function'
            ? (() => {
                const actualEff = ch.effect(probeState, market);
                const sucEff = ch.effect(probeState, market, { forceOutcome: 'success' });
                const failEff = ch.effect(probeState, market, { forceOutcome: 'failure' });
                const actualSig = stripNarrativeKeys(actualEff as unknown as Record<string, unknown>);
                const sucSig = stripNarrativeKeys(sucEff as unknown as Record<string, unknown>);
                const failSig = stripNarrativeKeys(failEff as unknown as Record<string, unknown>);
                const isSuccessReachable = actualSig === sucSig || actualSig === failSig;
                return [
                  { branch: 'actual' as const, eff: actualEff, checkContext: true },
                  { branch: 'success' as const, eff: sucEff, checkContext: isSuccessReachable },
                  { branch: 'failure' as const, eff: failEff, checkContext: true },
                ];
              })()
            : [{ branch: 'static' as const, eff: ch.effect, checkContext: true }];

        for (const { branch, eff, checkContext } of branches) {
          const txt = typeof eff?.outcomeText === 'string' ? eff.outcomeText : '';
          if (!txt) {
            push(
              'outcome_text_mismatch',
              ev.id,
              `choice.${ch.id}.${branch}.missing`,
              `Missing outcomeText in ${ev.id}:${ch.id} (${branch}, ${tag})`,
              probeYear,
            );
            continue;
          }
          if (hasDecorativePunctuation(txt)) {
            push(
              'decorative_punctuation',
              ev.id,
              `choice.${ch.id}.${branch}.outcomeText`,
              `Decorative punctuation in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          if (txt.includes('**') || txt.includes('==')) {
            push(
              'raw_markdown',
              ev.id,
              `choice.${ch.id}.${branch}.markdown`,
              `Raw markdown in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          if (GRADE_RANK_PATTERN.test(txt)) {
            push(
              'grade_rank',
              ev.id,
              `choice.${ch.id}.${branch}.grade`,
              `Grade rank in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          for (const bad of findForbiddenAiPhrases(txt)) {
            push(
              'forbidden_phrase',
              ev.id,
              `choice.${ch.id}.${branch}.forbidden.${bad}`,
              `Forbidden AI phrase "${bad}" in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          const particleErr = detectKoreanParticleRoMismatch(txt);
          if (particleErr) {
            push(
              'outcome_text_mismatch',
              ev.id,
              `choice.${ch.id}.${branch}.particle`,
              `${particleErr} in ${ev.id}:${ch.id}.outcomeText (${branch}): "${txt}"`,
              probeYear,
            );
          }
          if (checkContext) {
            const mismatch = detectOutcomeContextMismatch(txt, eff, probeState);
            if (mismatch) {
              push(
                'outcome_text_mismatch',
                ev.id,
                `choice.${ch.id}.${mismatch}`,
                `Outcome mismatch (${mismatch}, probe=${tag}, branch=${branch}) in ${ev.id}:${ch.id}: "${txt}"`,
                probeYear,
              );
            }
          }
        }
      }
    }
  }

  return violations;
}
