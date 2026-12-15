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

const km = (s: string): Readonly<Record<string, string>> =>
  Object.fromEntries(s.split(' ').map((p) => [p[0]!, p.slice(1)]));

const IL_EFFECT_KEY_MAP = km(
  'sstatsDelta ooutcomeText ccashDeltaMan faddFlags dinvestDepthDelta mmilestoneTag wwindfallCashMan llivingCostDeltaMan iincomeDeltaMan qscheduleEvent rrippleLabel xincomeMultiplier hhighRiskDeltaMan asetAllocation ksetCareer tsetCareerTitle ppensionDeltaMan bdebtDeltaMan usetHousing gstartArcId jcompleteArcId KkrStockDeltaMan UusStockDeltaMan RrealEstateDeltaMan FremoveFlags HaddChildhoodHabit vrelationshipDeltas esetRegion ybuyHome VsellHome nbioAugmentDelta NchainNextEventId DincrementScamsDodged PtriggerPassing BbioMaintenanceDeltaMan GdebtForgiveMan',
);

const IL_EVENT_KEY_MAP = km(
  'Iid Ccategory NminAge XmaxAge Ppriority Ttitle Ddescription Hchoices Kcondition SisScheduledOnly OonlyOnce Rrepeatable YminYear MmaxYear ZisSpecial AdepthAffinity BisCrisisSubStep LisMortalityCrisis WselectionWeight',
);

const IL_CHOICE_EXTRA_MAP = km('ddepthAffinity kcondition aminAge xmaxAge sisSpecial');

export function __ilSd(
  career?: number | '',
  literacy?: number | '',
  health?: number | '',
  happiness?: number | '',
): Record<string, number> {
  const out: Record<string, number> = {};
  if (career || career === '') out.career = career || 0;
  if (literacy || literacy === '') out.literacy = literacy || 0;
  if (health || health === '') out.health = health || 0;
  if (happiness || happiness === '') out.happiness = happiness || 0;
  return out;
}

export function __ilSe(
  eventId: string | number,
  arcId: string | number | undefined,
  delayYears: number,
  windowYears: number,
): Record<string, unknown> {
  const ev = resStr(eventId);
  const arc = resStr(arcId);
  return arc !== undefined
    ? { eventId: ev, arcId: arc, delayYears, windowYears }
    : { eventId: ev, delayYears, windowYears };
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

const STR_EFFECT_PROPS =
  'setCareer setRegion setHousing startArcId completeArcId chainNextEventId triggerPassing'.split(
    ' ',
  );

const resStr = (v: unknown): unknown => (typeof v === 'number' ? _strList[v] : v);
const resStrArr = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(resStr) : typeof v === 'string' || typeof v === 'number' ? [resStr(v)] : v;

function expandSdAndFlags(out: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(out.statsDelta)) {
    out.statsDelta = __ilSd(...(out.statsDelta as [number | '' | undefined]));
  }
  if (out.addFlags !== undefined) out.addFlags = resStrArr(out.addFlags);
  if (out.removeFlags !== undefined) out.removeFlags = resStrArr(out.removeFlags);
  return out;
}

function expandEffect(compact: Record<string, unknown>): Record<string, unknown> {
  const out = expandSdAndFlags(expandKeys(compact, IL_EFFECT_KEY_MAP));
  for (const k of STR_EFFECT_PROPS) {
    if (typeof out[k] === 'number') out[k] = _strList[out[k] as number];
  }
  return out;
}

export function __ilFx(compact: Record<string, unknown>): Record<string, unknown> {
  return expandEffect(compact);
}

export function __ilCh(
  a0: string | 0,
  a1: unknown,
  a2?: unknown,
  a3?: Record<string, unknown>,
): Record<string, unknown> {
  if (arguments.length === 2) {
    return { id: nextId(), label: a0, effect: a1 };
  }
  return expandChoiceExtra({ id: a0 || nextId(), label: a1, effect: a2 }, a3);
}

const IL_EVENT_CATS = ['youth', 'career', 'market', 'life', 'everyday'] as const;
const IL_DEPTH_AFFINITY = ['everyday', 'practical', 'deep'] as const;

function expandDepth(out: Record<string, unknown>, key: 'e' | 'E'): Record<string, unknown> {
  if (typeof out[key] === 'number') {
    out.depthAffinity = IL_DEPTH_AFFINITY[out[key] as number];
    delete out[key];
  }
  return out;
}

function expandChoiceExtra(
  base: Record<string, unknown>,
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  return extra ? expandDepth(expandKeys(extra, IL_CHOICE_EXTRA_MAP, base), 'E') : base;
}

export function __ilF(s: { flags: readonly string[] }, f: string | number): boolean {
  return s.flags.includes(typeof f === 'number' ? _strList[f]! : f);
}

export function __ilM(s: { cashMan: number }, n: number): number {
  return Math.min(s.cashMan, n);
}

export function __ilFo(
  ctx: ChoiceResolveContext | undefined,
  fallback: unknown,
  invert?: 1,
): boolean {
  const f = ctx?.forceOutcome;
  return invert
    ? f === 'failure' || (f !== 'success' && Boolean(fallback))
    : f === 'success' || (f !== 'failure' && Boolean(fallback));
}

let _activeN: () => string = () => '';
let _activeK: (n: number) => string[] = () => [];
let _idList: readonly string[] = [];
let _idCur = 0;
let _strList: readonly string[] = [];

function nextId(): string {
  return _idList[_idCur++] ?? '';
}

export function __ilUse(
  pair: readonly [() => string, (n: number) => string[]],
  ids?: readonly string[] | 0,
  idStart = 0,
  strs?: readonly string[],
): void {
  _activeN = pair[0];
  _activeK = pair[1];
  if (ids) {
    _idList = ids;
    _idCur = idStart;
  }
  if (strs) _strList = strs;
}

export function __ilN(): string {
  return _activeN();
}

export function __ilK(n: number): string[] {
  return _activeK(n);
}

export function __ilY(...ys: number[]): (_s: unknown, m: { year: number }) => string {
  const v = _activeK(ys.length + 1);
  return (_s, m) => {
    for (let i = 0; i < ys.length; i += 1) {
      const t = ys[i]!;
      if (t < 0 ? m.year >= -t : m.year < t) return v[i]!;
    }
    return v[ys.length]!;
  };
}

export function __ilA(...as: number[]): (s: { age: number }) => string {
  const v = _activeK(as.length + 1);
  return (s) => {
    for (let i = 0; i < as.length; i += 1) {
      const t = as[i]!;
      if (t < 0 ? s.age >= -t : s.age < t) return v[i]!;
    }
    return v[as.length]!;
  };
}

export function __ilD(minDebt = 0): (s: { otherDebtMan: number; mortgageDebtMan: number }) => string {
  const v = _activeK(2);
  return (s) => (s.otherDebtMan + s.mortgageDebtMan > minDebt ? v[0]! : v[1]!);
}

export function __ilCk(
  a0: string | Record<string, unknown>,
  a1?: Record<string, unknown> | string,
  a2?: string | Record<string, unknown>,
  a3?: Record<string, unknown>,
): Record<string, unknown> {
  const hasId = typeof a0 === 'string';
  const id = hasId ? a0 : nextId();
  const compact = (hasId ? a1 : a0) as Record<string, unknown>;
  const r1 = hasId ? a2 : a1;
  const r2 = hasId ? a3 : a2;
  const cursorKeys = typeof r1 === 'string' ? r1 : 'o';
  const extra = (typeof r1 === 'string' ? r2 : r1) as Record<string, unknown> | undefined;
  const label = _activeN();
  const effect = expandEffect(compact);
  for (let i = 0; i < cursorKeys.length; i += 1) {
    const k = cursorKeys[i]!;
    effect[hasOwn.call(IL_EFFECT_KEY_MAP, k) ? IL_EFFECT_KEY_MAP[k]! : k] = _activeN();
  }
  return expandChoiceExtra({ id, label, effect }, extra);
}

export function __ilCn(
  idOrEffect: unknown,
  effectOrExtra?: unknown,
  maybeExtra?: Record<string, unknown>,
): Record<string, unknown> {
  const hasId = typeof idOrEffect === 'string';
  const id = hasId ? idOrEffect : nextId();
  const effect = hasId ? effectOrExtra : idOrEffect;
  const extra = (hasId ? maybeExtra : effectOrExtra) as Record<string, unknown> | undefined;
  return expandChoiceExtra({ id, label: _activeN(), effect }, extra);
}

export function __ilCf(
  idOrCount: string | number | ((v: unknown) => unknown),
  countOrFactory?: number | ((v: unknown) => unknown) | Record<string, unknown>,
  factoryOrExtra?: ((v: unknown) => unknown) | Record<string, unknown>,
  maybeExtra?: Record<string, unknown>,
): Record<string, unknown> {
  if (typeof idOrCount === 'function') {
    return expandChoiceExtra(
      { id: nextId(), label: _activeN(), effect: idOrCount(_activeN()) },
      countOrFactory as Record<string, unknown> | undefined,
    );
  }
  const hasId = typeof idOrCount === 'string';
  const id = hasId ? idOrCount : nextId();
  const count = (hasId ? countOrFactory : idOrCount) as number;
  const factory = (hasId ? factoryOrExtra : countOrFactory) as (v: unknown) => unknown;
  const extra = (hasId ? maybeExtra : factoryOrExtra) as Record<string, unknown> | undefined;
  const label = _activeN();
  const v = count === 1 ? _activeN() : _activeK(count);
  return expandChoiceExtra({ id, label, effect: factory(v) }, extra);
}

let _rollEvId = '';
let _rollChId = '';

function bindRollChoiceIds(evId: string, choices: unknown): void {
  if (!Array.isArray(choices)) return;
  for (const ch of choices) {
    if (ch && typeof ch === 'object' && typeof (ch as { effect?: unknown }).effect === 'function') {
      const rec = ch as { id: string; effect: (s: unknown, m: unknown, c: unknown) => unknown };
      const orig = rec.effect;
      const chId = rec.id;
      rec.effect = (s, m, c) => {
        const pe = _rollEvId;
        const pc = _rollChId;
        _rollEvId = evId;
        _rollChId = chId;
        try {
          return orig(s, m, c);
        } finally {
          _rollEvId = pe;
          _rollChId = pc;
        }
      };
    }
  }
}

export function __ilEv(
  idOrCompactOrCat: string | number | Record<string, unknown>,
  a1?: string | number,
  a2?: number,
  a3?: number,
  a4?: unknown,
  a5?: unknown,
  a6?: unknown,
  a7?: unknown,
  a8?: Record<string, unknown>,
): Record<string, unknown> {
  if (typeof idOrCompactOrCat === 'object' && idOrCompactOrCat !== null) {
    const out = expandDepth(expandKeys(idOrCompactOrCat, IL_EVENT_KEY_MAP), 'e');
    if (typeof out.id === 'string') bindRollChoiceIds(out.id, out.choices);
    return out;
  }
  const hasId = typeof idOrCompactOrCat === 'string';
  const id = hasId ? idOrCompactOrCat : nextId();
  const category = hasId ? a1 : idOrCompactOrCat;
  const minAge = hasId ? a2 : (a1 as number | undefined);
  const maxAge = hasId ? a3 : a2;
  const priority = hasId ? (a4 as number | undefined) : a3;
  const maybeChoices = hasId ? a5 : a4;
  let title: unknown;
  let description: unknown;
  let choices: unknown;
  let extra: Record<string, unknown> | undefined;
  if (Array.isArray(maybeChoices)) {
    title = _activeN();
    description = _activeN();
    choices = maybeChoices;
    extra = (hasId ? a6 : a5) as Record<string, unknown> | undefined;
  } else {
    title = maybeChoices;
    description = hasId ? a6 : a5;
    choices = hasId ? a7 : a6;
    extra = (hasId ? a8 : a7) as Record<string, unknown> | undefined;
  }
  bindRollChoiceIds(id, choices);
  const base: Record<string, unknown> = {
    id,
    category: typeof category === 'number' ? IL_EVENT_CATS[category] : category,
    minAge,
    maxAge,
    priority,
    title,
    description,
    choices,
  };
  return extra ? expandDepth(expandKeys(extra, IL_EVENT_KEY_MAP, base), 'e') : base;
}

/**
 * Compact browser-build wrapper for `rollDeterministicOutcome`.
 * Client play never passes `ctx.isPreview` (which is strictly a CLI bot-scoring audit seam),
 * so omitting dead `preview` objects in production client bundles saves JS parse/gzip weight
 * while keeping identical deterministic seed/age/event/choice roll outcomes.
 */
export function __ilRo(
  state: LifeSimState,
  eventId: string | 0,
  choiceId: string | 0,
  successProb: number,
  ctx: ChoiceResolveContext | undefined,
  success: EventChoiceEffect,
  failure: EventChoiceEffect,
): EventChoiceEffect {
  return rollDeterministicOutcome({
    state,
    eventId: eventId || _rollEvId,
    choiceId: choiceId || _rollChId,
    successProb,
    ctx,
    preview: success,
    success,
    failure,
  });
}

export function __ilRk(
  state: LifeSimState,
  successProb: number,
  ctx: ChoiceResolveContext | undefined | 0,
  success: Record<string, unknown>,
  failure: Record<string, unknown>,
): EventChoiceEffect {
  return __ilRo(
    state,
    0,
    0,
    successProb,
    ctx || undefined,
    expandEffect(success) as unknown as EventChoiceEffect,
    expandEffect(failure) as unknown as EventChoiceEffect,
  );
}

const IL_PROB_KEY_MAP = km(
  'bbaseProb sstate mmarket lliteracyWeight ccareerWeight hhealthWeight ttiesWeight rcreditWeight gregimeBonus nminProb xmaxProb',
);

const IL_INVEST_KEY_MAP = km(
  'sstate mmarket xctx btargetBucket aamountMan nminBufferMan cchaseRisk lsetAllocation ppensionDeltaMan dstatsDelta faddFlags gmilestoneTag tsuccessText zzeroCashText hthinCashText ehighDebtText ooverheatedText',
);

function expandWithCtx(
  a0: unknown,
  m: unknown,
  x: unknown,
  compact: Record<string, unknown> | undefined,
  map: Readonly<Record<string, string>>,
): Record<string, unknown> {
  const out = expandSdAndFlags(
    compact
      ? expandKeys(compact, map, { state: a0, market: m, ctx: x })
      : expandKeys(a0 as Record<string, unknown>, map),
  );
  if (typeof out.targetBucket === 'number') out.targetBucket = _strList[out.targetBucket];
  return out;
}

export function __ilCp(
  a0: unknown,
  m?: unknown,
  compact?: Record<string, unknown>,
): number {
  const out = compact
    ? expandKeys(compact, IL_PROB_KEY_MAP, { state: a0, market: m })
    : expandKeys(a0 as Record<string, unknown>, IL_PROB_KEY_MAP);
  return computeCalibratedSuccessProb(out as unknown as SuccessProbCalibration);
}

export function __ilCi(
  a0: unknown,
  m?: unknown,
  x?: unknown,
  compact?: Record<string, unknown>,
): EventChoiceEffect {
  return resolveContextualInvestEffect(
    expandWithCtx(a0, m, x, compact, IL_INVEST_KEY_MAP) as unknown as ContextualInvestParams,
  );
}

const IL_DEBT_REPAY_KEY_MAP = km(
  'sstate mmarket xctx rmaxRepayMan wwindfallCashMan dstatsDelta faddFlags FremoveFlags gmilestoneTag tsuccessText llowCashText nnoDebtText',
);

const IL_SAFE_DEFENSE_KEY_MAP = km(
  'sstate mmarket xctx lsetAllocation dstatsDelta faddFlags gmilestoneTag ccalmText einflationErosionText',
);

export function __ilDr(
  a0: unknown,
  m?: unknown,
  x?: unknown,
  compact?: Record<string, unknown>,
): EventChoiceEffect {
  return resolveDebtRepayEffect(
    expandWithCtx(a0, m, x, compact, IL_DEBT_REPAY_KEY_MAP) as unknown as ContextualDebtRepayParams,
  );
}

export function __ilDf(
  a0: unknown,
  m?: unknown,
  x?: unknown,
  compact?: Record<string, unknown>,
): EventChoiceEffect {
  return resolveSafeDefenseEffect(
    expandWithCtx(a0, m, x, compact, IL_SAFE_DEFENSE_KEY_MAP) as unknown as SafeDefenseParams,
  );
}

export function __ilBh(priceMultiplier: number, ltvRatio: number): {
  priceMultiplier: number;
  ltvRatio: number;
} {
  return { priceMultiplier, ltvRatio };
}

const IL_REL_DELTA_KEY_MAP = km('ffather mmother ppartner rfriend tmentor cchild');

export function __ilRd(compact: Record<string, unknown>): Record<string, unknown> {
  return expandKeys(compact, IL_REL_DELTA_KEY_MAP);
}
