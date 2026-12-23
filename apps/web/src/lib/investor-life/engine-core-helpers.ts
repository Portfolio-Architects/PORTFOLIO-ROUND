import {
  AGE_STAGE_LABELS,
  deriveAgeStage,
  syncEvolvedAppearanceOnTransition,
  updateLifeSnapshots,
} from './avatar-diorama.js';
import { BIRTH_TIER_META, nextRandom } from './birth.js';
import { deriveChoiceRiskTag, type EventChoiceRiskBucket } from './choice-tags.js';
import { cleanMan } from './cumulative-ledger.js';
import { buildClientLifeSimResult } from './result-builder.js';
import {
  getActiveTuningConfig,
  getRuntimeGeneratedEventsOverride,
  withInvestorLifeRuntimeConfig,
} from './runtime-config.js';
import type {
  BirthTierId,
  ChoiceResolveContext,
  EventChoiceEffect,
  LifeEndReason,
  LifeEventChoice,
  LifeEventDefinition,
  LifeFeedEntry,
  LifeSimResult,
  LifeSimState,
  PortfolioAllocation,
  YearlyMarketData,
} from './types.js';

export const ACTIONS_PER_PERIOD = 1;

export function getDefaultTimeStepYears(age: number): number {
  if (age < 60) return 2;
  if (age < 70) return 5;
  return 7;
}

export function getAdultEventTimeStepYears(age: number): number {
  if (age < 60) return 1;
  if (age < 70) return 5;
  return 7;
}

export function getAllowedTimeSteps(age: number): readonly [number, number] {
  return age < 60 ? [1, 2] : [5, 7];
}

export function applySeniorPensionInitialization(params: {
  age: number;
  year: number;
  career: LifeSimState['career'];
  birthTier: LifeSimState['profile']['birthTier'];
  annualPensionMan: number;
  flags: readonly string[];
}): { annualPensionMan: number; flags: string[] } {
  if (params.age < 60 || params.flags.includes('senior_pension_initialized')) {
    return { annualPensionMan: params.annualPensionMan, flags: [...params.flags] };
  }
  const nextFlags = [...params.flags];
  nextFlags.push('senior_pension_initialized');
  const basePension =
    params.year < 1988
      ? 420
      : params.career === 'public_servant'
        ? 1680
        : params.birthTier === 'top5' || params.birthTier === 'upper'
          ? 1120
          : params.birthTier === 'middle'
            ? 880
            : params.birthTier === 'lower'
              ? 780
              : 660;
  const habitBonus = nextFlags.includes('pension_disciplined') ? 200 : 0;
  const configuredThreshold = params.year < 1988 ? 360 : 800;
  let annualPensionMan = params.annualPensionMan;
  if (annualPensionMan < configuredThreshold) {
    annualPensionMan = cleanMan(annualPensionMan + basePension + habitBonus);
  } else if (habitBonus > 0) {
    annualPensionMan = cleanMan(annualPensionMan + habitBonus);
  }
  return { annualPensionMan, flags: nextFlags };
}

export function prependLifeFeed(
  existing: readonly LifeFeedEntry[],
  additions: readonly LifeFeedEntry[],
): LifeFeedEntry[] {
  if (additions.length === 0) return [...existing];
  const seen = new Set<string>();
  const merged: LifeFeedEntry[] = [];
  for (const item of [...additions, ...existing]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length >= 40) break;
  }
  return merged;
}

type ResultBuilderFn = (state: LifeSimState, endReason: LifeEndReason) => LifeSimResult;

let registeredBaseEvents: readonly LifeEventDefinition[] = [];
let registeredGeneratedEvents: readonly LifeEventDefinition[] = [];
let registeredAllEvents: readonly LifeEventDefinition[] = [];
let activeResultBuilder: ResultBuilderFn = buildClientLifeSimResult;

export {
  getActiveTuningConfig,
  getRuntimeGeneratedEventsOverride,
  withInvestorLifeRuntimeConfig,
};

export function registerLifeEventPools(
  baseEvents: readonly LifeEventDefinition[],
  generatedEvents: readonly LifeEventDefinition[],
): void {
  registeredBaseEvents = baseEvents;
  registeredGeneratedEvents = generatedEvents;
  registeredAllEvents = [...baseEvents, ...generatedEvents];
}

export function hasRegisteredLifeEvents(): boolean {
  return registeredAllEvents.length > 0;
}

export function registerResultBuilder(builder: ResultBuilderFn): void {
  activeResultBuilder = builder;
}

export function buildActiveLifeResult(state: LifeSimState, endReason: LifeEndReason): LifeSimResult {
  return activeResultBuilder(state, endReason);
}

export function getRegisteredBaseEvents(): readonly LifeEventDefinition[] {
  return registeredBaseEvents;
}

export function getActiveLifeEvents(): readonly LifeEventDefinition[] {
  const runtimeGeneratedEventsOverride = getRuntimeGeneratedEventsOverride();
  if (runtimeGeneratedEventsOverride) {
    return [...registeredBaseEvents, ...runtimeGeneratedEventsOverride];
  }
  if (registeredAllEvents.length > 0) {
    return registeredAllEvents;
  }
  return [...registeredBaseEvents, ...registeredGeneratedEvents];
}

export const DEFAULT_ALLOCATION: PortfolioAllocation = {
  cashPct: 25,
  krStockPct: 25,
  usStockPct: 45,
  highRiskPct: 5,
};

export interface PortfolioPreset {
  id: string;
  label: string;
  allocation: PortfolioAllocation;
}

export const PORTFOLIO_PRESETS: readonly PortfolioPreset[] = [
  {
    id: 'safe',
    label: '예적금 안전',
    allocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
  },
  {
    id: 'balanced',
    label: '한미 균형',
    allocation: { cashPct: 25, krStockPct: 25, usStockPct: 45, highRiskPct: 5 },
  },
  {
    id: 'us_focus',
    label: '미국 중심',
    allocation: { cashPct: 15, krStockPct: 15, usStockPct: 65, highRiskPct: 5 },
  },
  {
    id: 'aggressive',
    label: '공격 성장',
    allocation: { cashPct: 5, krStockPct: 20, usStockPct: 45, highRiskPct: 30 },
  },
] as const;

export const RETIREMENT_AGE = 60;
export const BANKRUPTCY_NET_WORTH_MAN = -5000;

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function clampStat(val: number): number {
  return Math.round(clamp(val, 0, 100));
}

/**
 * Smooth diminishing returns for positive stat gains above 70 (70~84 and 85~99)
 * so career & literacy remain dynamic across a 50-year life instead of saturating
 * near 97~100 by age 38, while keeping early/mid growth crisp and all 60 endings reachable.
 */
export function applyScaledStatDelta(current: number, rawDelta: number | undefined): number {
  const base = clampStat(current);
  if (!rawDelta || !Number.isFinite(rawDelta)) return base;
  if (rawDelta < 0) return clampStat(base + rawDelta);

  const scaling = getActiveTuningConfig().statScaling;
  let gain: number;
  if (base >= 92) {
    gain = rawDelta >= scaling.band92PlusMinRawDelta ? 1 : 0;
  } else if (base >= 85) {
    gain = rawDelta >= scaling.band85_91MinRawDelta ? 1 : 0;
  } else if (base >= 78) {
    gain = Math.round(rawDelta * scaling.band78_84Factor);
  } else if (base >= 70) {
    gain = Math.round(rawDelta * scaling.band70_77Factor);
  } else if (base >= 60) {
    gain = Math.max(1, Math.round(rawDelta * scaling.band60_69Factor));
  } else {
    gain = Math.max(1, Math.round(rawDelta * scaling.under60Factor));
  }

  return clampStat(base + gain);
}

export { cleanMan };

export function normalizeAllocation(
  input: Partial<PortfolioAllocation>,
  base: PortfolioAllocation = DEFAULT_ALLOCATION,
): PortfolioAllocation {
  const safePct = (val: number | undefined, fallback: number): number =>
    Math.min(
      1_000_000,
      Math.max(
        0,
        Math.round(
          typeof val === 'number' && Number.isFinite(val)
            ? val
            : Number.isFinite(fallback)
              ? fallback
              : 0,
        ),
      ),
    );
  const raw = {
    cashPct: safePct(input.cashPct, base.cashPct),
    krStockPct: safePct(input.krStockPct, base.krStockPct),
    usStockPct: safePct(input.usStockPct, base.usStockPct),
    highRiskPct: safePct(input.highRiskPct, base.highRiskPct),
  };

  const sum = raw.cashPct + raw.krStockPct + raw.usStockPct + raw.highRiskPct;
  if (sum <= 0) {
    return { ...DEFAULT_ALLOCATION };
  }

  const keys: Array<keyof PortfolioAllocation> = [
    'cashPct',
    'krStockPct',
    'usStockPct',
    'highRiskPct',
  ];
  const scaled: PortfolioAllocation = {
    cashPct: Math.floor((raw.cashPct / sum) * 100),
    krStockPct: Math.floor((raw.krStockPct / sum) * 100),
    usStockPct: Math.floor((raw.usStockPct / sum) * 100),
    highRiskPct: Math.floor((raw.highRiskPct / sum) * 100),
  };

  let remainder =
    100 - (scaled.cashPct + scaled.krStockPct + scaled.usStockPct + scaled.highRiskPct);
  // Distribute remainder to the largest fractional parts deterministically
  const remainders = keys
    .map((k) => ({ key: k, frac: (raw[k] / sum) * 100 - scaled[k] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainders.length && remainder > 0; i += 1) {
    scaled[remainders[i]!.key] += 1;
    remainder -= 1;
  }

  return scaled;
}

export function computeNetWorthMan(state: Pick<
  LifeSimState,
  'cashMan' | 'krStockMan' | 'usStockMan' | 'highRiskMan' | 'homeValueMan' | 'mortgageDebtMan' | 'otherDebtMan'
>): number {
  return cleanMan(
    state.cashMan +
      state.krStockMan +
      state.usStockMan +
      state.highRiskMan +
      state.homeValueMan -
      state.mortgageDebtMan -
      state.otherDebtMan,
  );
}

export function computeSameTierBaselineMan(birthTier: BirthTierId, age: number): number {
  const tier = BIRTH_TIER_META[birthTier];
  if (age <= 9) {
    const t = clamp(age / 9, 0, 1);
    return cleanMan(tier.initialCashMan * (0.35 + 0.65 * t));
  }
  if (age <= 19) {
    const t = Math.max(0, (age - 10) / 9);
    return cleanMan(tier.initialCashMan + tier.initialCashMan * 1.4 * t);
  }
  if (age <= RETIREMENT_AGE) {
    const progress = clamp((age - 20) / (RETIREMENT_AGE - 20), 0, 1);
    // Realistic compounding S-curve from age 20 start to age 60 tier baseline
    const start20 = tier.initialCashMan * 2.4 + tier.age20SupportMan * 0.9;
    const curved = Math.pow(progress, 1.75);
    return cleanMan(start20 + (tier.baselineNetWorth60Man - start20) * curved);
  }
  // Ages 61..132: gentle senior plateau through 70 then modest retirement drawdown
  const seniorYears = age - RETIREMENT_AGE;
  const multiplier =
    seniorYears <= 10
      ? 1 + seniorYears * 0.008
      : Math.max(0.55, 1.08 - (seniorYears - 10) * 0.011);
  return cleanMan(tier.baselineNetWorth60Man * multiplier);
}

function hashChoiceShuffleSeed(seed: number, age: number, eventId: string): number {
  let h = ((seed >>> 0) ^ Math.imul(age + 31, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < eventId.length; i += 1) {
    h = Math.imul(h ^ eventId.charCodeAt(i), 0x85ebca6b) >>> 0;
    h = ((h << 13) | (h >>> 19)) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) || 0x9e3779b9;
}

export function hasAtLeastThreeVisibleChoices(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): boolean {
  let count = 0;
  for (let i = 0; i < event.choices.length; i += 1) {
    const c = event.choices[i]!;
    if (!c.condition || c.condition(state, market)) {
      count += 1;
      if (count >= 3) return true;
    }
  }
  return false;
}

export function getAllEligibleChoices(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): LifeEventChoice[] {
  return event.choices.filter((c) => !c.condition || c.condition(state, market));
}

function isPriorityAnchorChoice(
  choice: LifeEventChoice,
  state: LifeSimState,
  market: YearlyMarketData,
): boolean {
  const eff =
    typeof choice.effect === 'function'
      ? choice.effect(state, market, { isPreview: true })
      : choice.effect;
  return Boolean(
    eff.triggerOptionalRetirement60 ||
      eff.triggerCyberTranscendence ||
      eff.triggerBankruptcy ||
      eff.triggerEarlyFire,
  );
}

/**
 * Returns at most 3 visible choices deterministically selected for risk/balance/safe contrast
 * and shuffled per (seed, age, event.id), preserving unlocked special/terminal choices and
 * stable order across re-renders within the same turn.
 */
export function getVisibleChoices(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): LifeEventChoice[] {
  const filtered = getAllEligibleChoices(event, state, market);
  if (filtered.length <= 1) return filtered;

  let rng = hashChoiceShuffleSeed(state.profile.seed, state.age, event.id);
  const pickOneFrom = <T,>(items: readonly T[]): T => {
    const step = nextRandom(rng);
    rng = step.nextState;
    const idx = Math.min(items.length - 1, Math.floor(step.value * items.length));
    return items[idx]!;
  };

  let selected: LifeEventChoice[];
  if (filtered.length <= 3) {
    selected = [...filtered];
  } else {
    const tagged = filtered.map((choice) => ({
      choice,
      bucket: deriveChoiceRiskTag(event, choice, state, market).bucket,
      isAnchor: isPriorityAnchorChoice(choice, state, market),
    }));
    const pickedIds = new Set<string>();
    const coveredBuckets = new Set<EventChoiceRiskBucket>();
    selected = [];

    const addItem = (item: (typeof tagged)[number]) => {
      if (pickedIds.has(item.choice.id) || selected.length >= 3) return;
      pickedIds.add(item.choice.id);
      coveredBuckets.add(item.bucket);
      selected.push(item.choice);
    };

    const anchorCandidates = tagged.filter((t) => t.isAnchor);
    if (anchorCandidates.length > 0) {
      addItem(pickOneFrom(anchorCandidates));
    }

    const specialCandidates = tagged.filter((t) => t.choice.isSpecial && !pickedIds.has(t.choice.id));
    if (specialCandidates.length > 0 && selected.length < 3) {
      addItem(pickOneFrom(specialCandidates));
    }

    const bucketOrder: readonly EventChoiceRiskBucket[] = ['risky', 'balanced', 'safe'];
    for (const bucket of bucketOrder) {
      if (selected.length >= 3) break;
      if (coveredBuckets.has(bucket)) continue;
      const bucketCandidates = tagged.filter(
        (t) => t.bucket === bucket && !pickedIds.has(t.choice.id),
      );
      if (bucketCandidates.length > 0) {
        addItem(pickOneFrom(bucketCandidates));
      }
    }

    while (selected.length < 3) {
      const remaining = tagged.filter((t) => !pickedIds.has(t.choice.id));
      if (remaining.length === 0) break;
      addItem(pickOneFrom(remaining));
    }
  }

  for (let i = selected.length - 1; i > 0; i -= 1) {
    const step = nextRandom(rng);
    rng = step.nextState;
    const j = Math.floor(step.value * (i + 1));
    const tmp = selected[i]!;
    selected[i] = selected[j]!;
    selected[j] = tmp;
  }
  return selected;
}

export function resolveEventTitle(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): string {
  return typeof event.title === 'function' ? event.title(state, market) : event.title;
}

export function resolveEventDescription(
  event: LifeEventDefinition,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): string {
  return typeof event.description === 'function' ? event.description(state, market) : event.description;
}

export function resolveChoiceLabel(
  choice: LifeEventChoice,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): string {
  return typeof choice.label === 'function' ? choice.label(state, market) : choice.label;
}

export function resolveChoiceEffect(
  eventId: string,
  choice: LifeEventChoice,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
  ctx?: ChoiceResolveContext,
): EventChoiceEffect {
  const baseEffect =
    typeof choice.effect === 'function' ? choice.effect(state, market, ctx) : choice.effect;
  const statOverride = getActiveTuningConfig().choiceStatOverrides[`${eventId}:${choice.id}`];
  if (!statOverride) return baseEffect;
  return {
    ...baseEffect,
    statsDelta: {
      career: (baseEffect.statsDelta?.career ?? 0) + (statOverride.career ?? 0),
      literacy: (baseEffect.statsDelta?.literacy ?? 0) + (statOverride.literacy ?? 0),
      happiness: (baseEffect.statsDelta?.happiness ?? 0) + (statOverride.happiness ?? 0),
      health: (baseEffect.statsDelta?.health ?? 0) + (statOverride.health ?? 0),
    },
  };
}

export function withUpdatedSnapshots(state: LifeSimState): LifeSimState {
  const nextSnapshots = updateLifeSnapshots(state.lifeSnapshots, state);
  if (nextSnapshots === state.lifeSnapshots) return state;
  return {
    ...state,
    lifeSnapshots: nextSnapshots,
  };
}

export function applyAppearanceAndSnapshots(
  state: LifeSimState,
  prevAppearance?: LifeSimState['evolvedAppearance'],
): { state: LifeSimState; appearanceNote?: string } {
  const evolved = syncEvolvedAppearanceOnTransition(state, prevAppearance);
  const withAppearance: LifeSimState =
    evolved.appearance === state.evolvedAppearance
      ? state
      : { ...state, evolvedAppearance: evolved.appearance };
  return {
    state: withUpdatedSnapshots(withAppearance),
    appearanceNote: evolved.changed ? evolved.note : undefined,
  };
}

export function buildAppearanceFeedEntry(state: LifeSimState, note: string): LifeFeedEntry {
  const stageLabel = AGE_STAGE_LABELS[deriveAgeStage(state.age, state.bioAugmentLevel)];
  return {
    id: `evo_${state.age}_${state.year}_${state.career}`,
    age: state.age,
    year: state.year,
    kind: 'milestone',
    title: `${stageLabel} 변화`,
    text: note,
    tone: 'neutral',
  };
}

const MODERN_SCENE2_AGES = [
  10, 12, 10, 10, 5, 6, 10, 7, 8, 10,
  9, 12, 11, 10, 8, 13, 13, 9, 11, 10,
] as const;

const HISTORIC_SCENE2_AGES = [
  5, 6, 7, 8, 9, 10, 11, 12, 13,
  5, 6, 7, 8, 9, 10, 11, 12, 13,
] as const;

export function getNextChildhoodTargetAge(
  state: LifeSimState,
  nextScenesDone: number,
): number {
  if (nextScenesDone >= 3) return 20;
  const unsignedSeed = state.profile.seed >>> 0;
  if (nextScenesDone === 1) {
    const birthYear = state.profile.birthYear;
    if (birthYear + 10 >= 1975) {
      return MODERN_SCENE2_AGES[unsignedSeed % MODERN_SCENE2_AGES.length]!;
    }
    if (birthYear >= 1955) {
      // 1955~1964 industrial-transition cohort spans 1965~1974 across ages 10..13 & 14..19
      return 10 + (unsignedSeed % 4);
    }
    return HISTORIC_SCENE2_AGES[unsignedSeed % HISTORIC_SCENE2_AGES.length]!;
  }
  const q = Math.floor(unsignedSeed / 20);
  if (
    state.age === 10 &&
    state.flags.includes('childhood_shareholder') &&
    state.profile.birthYear + 12 >= 1975 &&
    q % 4 === 1
  ) {
    return 11 + ((q >>> 2) % 2);
  }
  return 14 + ((q + 1) % 6);
}

export function syncCurrentAgeHistoryPoint(
  history: readonly LifeSimState['netWorthHistory'][number][],
  state: LifeSimState,
  milestoneLabel?: string,
): LifeSimState['netWorthHistory'] {
  const netWorthMan = computeNetWorthMan(state);
  const financialAssetsMan = cleanMan(
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan,
  );
  const homeEquityMan = cleanMan(state.homeValueMan - state.mortgageDebtMan);
  const point = {
    age: state.age,
    year: state.year,
    netWorthMan,
    financialAssetsMan,
    homeEquityMan,
    baselineNetWorthMan: computeSameTierBaselineMan(state.profile.birthTier, state.age),
    regime: state.currentMarket.regime,
    milestoneLabel,
  };
  const next = [...history];
  const last = next[next.length - 1];
  if (last && last.age === state.age) {
    next[next.length - 1] = {
      ...point,
      milestoneLabel: milestoneLabel ?? last.milestoneLabel,
    };
  } else {
    next.push(point);
  }
  return next;
}

export function buildAdvanceOutcomeText(
  fromAge: number,
  toAge: number,
  yearsElapsed: number,
  market: YearlyMarketData,
  marketCompoundDeltaMan: number,
  isRetired: boolean,
): string {
  const regimePhrase =
    market.regime === 'crash'
      ? '거친 하락장을 건너며'
      : market.regime === 'rate_shock'
        ? '높은 금리 압박 속에서'
        : market.regime === 'expansion'
          ? '활기찬 경기 흐름 속에서'
          : market.regime === 'correction'
            ? '조정 장세를 지나며'
            : '잔잔한 장세 속에서';
  const assetPhrase =
    marketCompoundDeltaMan >= 1500
      ? '보유 자산이 눈에 띄게 불어났습니다.'
      : marketCompoundDeltaMan <= -1500
        ? '보유 자산 가치가 제법 출렁였습니다.'
        : isRetired
          ? '노후 생활비와 자산을 차분히 정산했습니다.'
          : '저축과 일상을 차근차근 쌓아 올렸습니다.';
  return `${fromAge}세에서 ${toAge}세까지 ${yearsElapsed}년이 흘렀습니다. ${regimePhrase} ${assetPhrase}`;
}
