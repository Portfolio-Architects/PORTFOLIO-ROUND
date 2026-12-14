import {
  computeCalibratedSuccessProb,
  resolveContextualInvestEffect,
  resolveDebtRepayEffect,
  resolveSafeDefenseEffect,
  rollDeterministicOutcome,
  type ContextualDebtRepayParams,
  type ContextualInvestParams,
  type SafeDefenseParams,
  type SuccessProbCalibration,
} from './choice-helpers.js';
import type { ChoiceResolveContext, EventChoiceEffect, LifeSimState } from './types.js';

const IL_EFFECT_KEY_MAP: Readonly<Record<string, string>> = {
  s: 'statsDelta',
  o: 'outcomeText',
  c: 'cashDeltaMan',
  f: 'addFlags',
  d: 'investDepthDelta',
  m: 'milestoneTag',
  w: 'windfallCashMan',
  l: 'livingCostDeltaMan',
  i: 'incomeDeltaMan',
  q: 'scheduleEvent',
  r: 'rippleLabel',
  x: 'incomeMultiplier',
  h: 'highRiskDeltaMan',
  a: 'setAllocation',
  k: 'setCareer',
  t: 'setCareerTitle',
  p: 'pensionDeltaMan',
  b: 'debtDeltaMan',
  u: 'setHousing',
  g: 'startArcId',
  j: 'completeArcId',
  K: 'krStockDeltaMan',
  U: 'usStockDeltaMan',
  R: 'realEstateDeltaMan',
  F: 'removeFlags',
  H: 'addChildhoodHabit',
  v: 'relationshipDeltas',
  e: 'setRegion',
  y: 'buyHome',
  V: 'sellHome',
  n: 'bioAugmentDelta',
  N: 'chainNextEventId',
  D: 'incrementScamsDodged',
  P: 'triggerPassing',
  B: 'bioMaintenanceDeltaMan',
  G: 'debtForgiveMan',
};

const IL_EVENT_KEY_MAP: Readonly<Record<string, string>> = {
  I: 'id',
  C: 'category',
  N: 'minAge',
  X: 'maxAge',
  P: 'priority',
  T: 'title',
  D: 'description',
  H: 'choices',
  K: 'condition',
  S: 'isScheduledOnly',
  O: 'onlyOnce',
  R: 'repeatable',
  Y: 'minYear',
  M: 'maxYear',
  Z: 'isSpecial',
  A: 'depthAffinity',
  B: 'isCrisisSubStep',
  L: 'isMortalityCrisis',
};

const IL_CHOICE_EXTRA_MAP: Readonly<Record<string, string>> = {
  d: 'depthAffinity',
  k: 'condition',
  a: 'minAge',
  x: 'maxAge',
  s: 'isSpecial',
};

export function __ilSd(
  career?: number,
  literacy?: number,
  health?: number,
  happiness?: number,
): Record<string, number> {
  const out: Record<string, number> = {};
  if (career) out.career = career;
  if (literacy) out.literacy = literacy;
  if (health) out.health = health;
  if (happiness) out.happiness = happiness;
  return out;
}

export function __ilSe(
  eventId: string,
  arcId: string | undefined,
  delayYears: number,
  windowYears: number,
): Record<string, unknown> {
  return arcId !== undefined
    ? { eventId, arcId, delayYears, windowYears }
    : { eventId, delayYears, windowYears };
}

export function __ilSa(
  cashPct: number,
  krStockPct: number,
  usStockPct: number,
  highRiskPct: number,
): Record<string, number> {
  return { cashPct, krStockPct, usStockPct, highRiskPct };
}

const hasOwn = Object.prototype.hasOwnProperty;

function expandKeys(
  compact: Record<string, unknown>,
  map: Readonly<Record<string, string>>,
  target: Record<string, unknown> = {},
): Record<string, unknown> {
  for (const key in compact) {
    if (hasOwn.call(compact, key)) {
      target[hasOwn.call(map, key) ? map[key]! : key] = compact[key];
    }
  }
  return target;
}

export function __ilFx(compact: Record<string, unknown>): Record<string, unknown> {
  return expandKeys(compact, IL_EFFECT_KEY_MAP);
}

export function __ilCh(
  id: string,
  label: unknown,
  effect: unknown,
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  if (!extra) return { id, label, effect };
  return expandKeys(extra, IL_CHOICE_EXTRA_MAP, { id, label, effect });
}

export function __ilEv(
  idOrCompact: string | Record<string, unknown>,
  category?: string,
  minAge?: number,
  maxAge?: number,
  priority?: number,
  title?: unknown,
  description?: unknown,
  choices?: unknown,
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  if (typeof idOrCompact !== 'string') {
    return expandKeys(idOrCompact, IL_EVENT_KEY_MAP);
  }
  const base: Record<string, unknown> = {
    id: idOrCompact,
    category,
    minAge,
    maxAge,
    priority,
    title,
    description,
    choices,
  };
  return extra ? expandKeys(extra, IL_EVENT_KEY_MAP, base) : base;
}

/**
 * Compact browser-build wrapper for `rollDeterministicOutcome`.
 * Client play never passes `ctx.isPreview` (which is strictly a CLI bot-scoring audit seam),
 * so omitting dead `preview` objects in production client bundles saves JS parse/gzip weight
 * while keeping identical deterministic seed/age/event/choice roll outcomes.
 */
export function __ilRo(
  state: LifeSimState,
  eventId: string,
  choiceId: string,
  successProb: number,
  ctx: ChoiceResolveContext | undefined,
  success: EventChoiceEffect,
  failure: EventChoiceEffect,
): EventChoiceEffect {
  return rollDeterministicOutcome({
    state,
    eventId,
    choiceId,
    successProb,
    ctx,
    preview: success,
    success,
    failure,
  });
}

const IL_PROB_KEY_MAP: Readonly<Record<string, string>> = {
  b: 'baseProb',
  s: 'state',
  m: 'market',
  l: 'literacyWeight',
  c: 'careerWeight',
  h: 'healthWeight',
  t: 'tiesWeight',
  r: 'creditWeight',
  g: 'regimeBonus',
  n: 'minProb',
  x: 'maxProb',
};

const IL_INVEST_KEY_MAP: Readonly<Record<string, string>> = {
  s: 'state',
  m: 'market',
  x: 'ctx',
  b: 'targetBucket',
  a: 'amountMan',
  n: 'minBufferMan',
  c: 'chaseRisk',
  l: 'setAllocation',
  p: 'pensionDeltaMan',
  d: 'statsDelta',
  f: 'addFlags',
  g: 'milestoneTag',
  t: 'successText',
  z: 'zeroCashText',
  h: 'thinCashText',
  e: 'highDebtText',
  o: 'overheatedText',
};

export function __ilCp(compact: Record<string, unknown>): number {
  return computeCalibratedSuccessProb(
    expandKeys(compact, IL_PROB_KEY_MAP) as unknown as SuccessProbCalibration,
  );
}

export function __ilCi(compact: Record<string, unknown>): EventChoiceEffect {
  return resolveContextualInvestEffect(
    expandKeys(compact, IL_INVEST_KEY_MAP) as unknown as ContextualInvestParams,
  );
}

const IL_DEBT_REPAY_KEY_MAP: Readonly<Record<string, string>> = {
  s: 'state',
  m: 'market',
  x: 'ctx',
  r: 'maxRepayMan',
  w: 'windfallCashMan',
  d: 'statsDelta',
  f: 'addFlags',
  F: 'removeFlags',
  g: 'milestoneTag',
  t: 'successText',
  l: 'lowCashText',
  n: 'noDebtText',
};

const IL_SAFE_DEFENSE_KEY_MAP: Readonly<Record<string, string>> = {
  s: 'state',
  m: 'market',
  x: 'ctx',
  l: 'setAllocation',
  d: 'statsDelta',
  f: 'addFlags',
  g: 'milestoneTag',
  c: 'calmText',
  e: 'inflationErosionText',
};

export function __ilDr(compact: Record<string, unknown>): EventChoiceEffect {
  return resolveDebtRepayEffect(
    expandKeys(compact, IL_DEBT_REPAY_KEY_MAP) as unknown as ContextualDebtRepayParams,
  );
}

export function __ilDf(compact: Record<string, unknown>): EventChoiceEffect {
  return resolveSafeDefenseEffect(
    expandKeys(compact, IL_SAFE_DEFENSE_KEY_MAP) as unknown as SafeDefenseParams,
  );
}

export function __ilBh(priceMultiplier: number, ltvRatio: number): {
  priceMultiplier: number;
  ltvRatio: number;
} {
  return { priceMultiplier, ltvRatio };
}

const IL_REL_DELTA_KEY_MAP: Readonly<Record<string, string>> = {
  f: 'father',
  m: 'mother',
  p: 'partner',
  r: 'friend',
  t: 'mentor',
  c: 'child',
};

export function __ilRd(compact: Record<string, unknown>): Record<string, unknown> {
  return expandKeys(compact, IL_REL_DELTA_KEY_MAP);
}
