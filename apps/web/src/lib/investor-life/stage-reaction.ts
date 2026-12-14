import { deriveAgeStageCore } from './appearance-evolution.js';
import { formatKrwMan } from './birth.js';
import {
  deriveStageLocationForEvent,
  deriveStageLocationForHubAction,
} from './diorama-stage-locations.js';
import { getAdaptiveStatLabels, getInvestDepthTier } from './era-context.js';
import {
  createEmptyHabitTraces,
  getHabitTotalCount,
  getHabitVisualTier,
  normalizeHabitTraces,
} from './habit-traces.js';
import type {
  DioramaActivityKind,
  DioramaBubbleIcon,
  DioramaCameraPreset,
  DioramaCharacterPose,
  DioramaFxKind,
  DioramaLightingMode,
  DioramaStageLocation,
  DioramaVisitorRole,
  EventCategory,
  EventChoiceEffect,
  HabitTraceCounts,
  LifeSimState,
  LifeStats,
  RelationshipRole,
  StageReactionState,
} from './types.js';

export {
  createEmptyHabitTraces,
  getHabitTotalCount,
  getHabitVisualTier,
  normalizeHabitTraces,
};

const HUB_ACTION_HABIT_BUCKET: Readonly<Record<string, keyof HabitTraceCounts>> = Object.fromEntries(
  (
    [
      ['studyWork', 'career_work_hard career_first_job career_negotiate_raise career_pivot_corporate career_pivot_independent growth_skill_cert growth_open_arc'],
      ['financeInvest', 'career_side_hustle assets_repay_debt assets_trim_budget assets_pension_plan assets_reverse_mortgage growth_study_finance growth_bold_bet'],
      ['fitness', 'growth_exercise_health growth_bio_clinic'],
      ['social', 'rel_find_partner rel_date_partner rel_propose_marriage rel_plan_child rel_care_child rel_hangout_friend rel_meet_mentor rel_care_mother rel_care_father'],
      ['rest', 'career_rest career_retire_now growth_legacy_share'],
      ['home', 'assets_buy_home assets_sell_home assets_move_independent assets_upgrade_jeonse assets_move_seoul assets_move_rural'],
    ] as const
  ).flatMap(([bucket, keys]) => keys.split(' ').map((k) => [k, bucket] as const)),
);

export function accumulateHabitFromHubAction(
  prev: HabitTraceCounts | undefined,
  actionId: string,
): HabitTraceCounts {
  const base = normalizeHabitTraces(prev);
  const bucket = HUB_ACTION_HABIT_BUCKET[actionId];
  return bucket ? { ...base, [bucket]: base[bucket] + 1 } : base;
}

export function accumulateHabitFromEventChoice(
  prev: HabitTraceCounts | undefined,
  params: {
    eventCategory: EventCategory;
    eventId: string;
    effect: EventChoiceEffect;
    statDeltas: LifeStats;
    netWorthDeltaMan: number;
  },
): HabitTraceCounts {
  const base = normalizeHabitTraces(prev);
  const { eventCategory, eventId, effect, statDeltas, netWorthDeltaMan } = params;

  if (effect.triggerPassing) return base;
  const hasPositiveStat =
    statDeltas.career > 0 ||
    statDeltas.literacy > 0 ||
    statDeltas.happiness > 0 ||
    statDeltas.health > 0;
  if (
    (statDeltas.health <= -4 && statDeltas.happiness <= -3) ||
    (netWorthDeltaMan < 0 && !hasPositiveStat)
  ) {
    return base;
  }

  let bucket: keyof HabitTraceCounts | null = null;
  if (
    effect.buyHome ||
    effect.setHousing === 'owner' ||
    effect.setHousing === 'jeonse' ||
    effect.setHousing === 'monthly_rent' ||
    effect.setRegion
  ) {
    bucket = 'home';
  } else if (
    (effect.relationshipDeltas &&
      Object.values(effect.relationshipDeltas).some((v) => typeof v === 'number' && v > 0)) ||
    effect.addFlags?.some(
      (f) => f === 'married' || f === 'has_child' || f === 'cohabiting_partner',
    ) ||
    eventId.includes('marriage') ||
    eventId.includes('wedding') ||
    eventId.includes('childbirth') ||
    eventId.includes('dating')
  ) {
    bucket = 'social';
  } else if (
    effect.bioAugmentDelta ||
    (statDeltas.health >= 3 &&
      statDeltas.health >= statDeltas.career &&
      statDeltas.health >= statDeltas.literacy)
  ) {
    bucket = statDeltas.happiness >= 4 && statDeltas.health <= 3 ? 'rest' : 'fitness';
  } else if (
    eventCategory === 'market' ||
    (effect.investDepthDelta ?? 0) > 0 ||
    (effect.pensionDeltaMan ?? 0) > 0 ||
    effect.addFlags?.some(
      (f) =>
        f === 'allowance_ledger' ||
        f === 'childhood_shareholder' ||
        f === 'pension_disciplined' ||
        f === 'dividend_builder',
    ) ||
    statDeltas.literacy >= 3
  ) {
    bucket = 'financeInvest';
  } else if (eventCategory === 'career' || effect.setCareer || statDeltas.career >= 3) {
    bucket = 'studyWork';
  } else if (statDeltas.happiness >= 3 && statDeltas.health >= 0) {
    bucket = 'rest';
  } else if (eventCategory === 'youth' && (statDeltas.career > 0 || statDeltas.literacy > 0)) {
    bucket = statDeltas.literacy > statDeltas.career ? 'financeInvest' : 'studyWork';
  } else if (eventCategory === 'life' && statDeltas.happiness > 0) {
    bucket = 'social';
  }

  return bucket ? { ...base, [bucket]: base[bucket] + 1 } : base;
}

function sanitizeLineText(text: string): string {
  return text.replace(/[—·:'‘’]/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatCompactSignedMan(deltaMan: number): string {
  return `${deltaMan > 0 ? '+' : '-'}${formatKrwMan(Math.abs(deltaMan), { compact: true })}`;
}

function findRaisedRelationNote(prevState: LifeSimState, nextState: LifeSimState): string | null {
  const roles: readonly RelationshipRole[] = [
    'partner',
    'child',
    'friend',
    'mentor',
    'mother',
    'father',
  ];
  for (const role of roles) {
    const prevMember = prevState.relationships.find((m) => m.id === role);
    const nextMember = nextState.relationships.find((m) => m.id === role);
    if (!nextMember || nextMember.status !== 'active') continue;
    const roleLabel =
      role === 'mentor' && nextState.year < 1975 ? '일터 선배' : nextMember.roleLabel;
    if (!prevMember || prevMember.status !== 'active') return `${roleLabel} 인연 시작`;
    const diff = nextMember.closeness - prevMember.closeness;
    if (diff > 0) return `${roleLabel} 친밀 +${diff}`;
  }
  return null;
}

function buildCompactOutcomeDetail(prevState: LifeSimState, nextState: LifeSimState): string {
  const parts: string[] = [];
  const tr = nextState.lastTransition;
  const statLabels = getAdaptiveStatLabels(getInvestDepthTier(nextState.investDepth));

  const nwDelta = tr?.choiceNetWorthDeltaMan ?? tr?.netWorthDeltaMan ?? 0;
  if (nwDelta !== 0) parts.push(`순자산 ${formatCompactSignedMan(nwDelta)}`);

  const incomeDelta = nextState.annualIncomeMan - prevState.annualIncomeMan;
  if (incomeDelta !== 0) {
    const incomeLabel =
      nextState.year < 1975 ||
      nextState.career === 'startup_founder' ||
      nextState.career === 'freelancer' ||
      nextState.career === 'retired'
        ? '연소득'
        : '연봉';
    parts.push(`${incomeLabel} ${formatCompactSignedMan(incomeDelta)}`);
  }

  const relNote = findRaisedRelationNote(prevState, nextState);
  if (relNote) parts.push(relNote);

  const statDeltas: LifeStats = tr?.statDeltas ?? {
    career: nextState.stats.career - prevState.stats.career,
    literacy: nextState.stats.literacy - prevState.stats.literacy,
    happiness: nextState.stats.happiness - prevState.stats.happiness,
    health: nextState.stats.health - prevState.stats.health,
  };
  for (const item of statLabels) {
    const val = statDeltas[item.key];
    if (val !== 0) parts.push(`${item.shortLabel} ${val > 0 ? `+${val}` : val}`);
  }

  if (parts.length > 0) return sanitizeLineText(parts.slice(0, 3).join(', '));
  return sanitizeLineText(nextState.lastFeedback ?? nextState.lifeFeed[0]?.text ?? '활동을 마쳤습니다');
}

interface ReactionExtras {
  outfitOverride?: StageReactionState['outfitOverride'];
  location?: DioramaStageLocation;
  fx?: DioramaFxKind;
  camera?: DioramaCameraPreset;
  triggerSeq?: number;
}

function buildReaction(
  reactionKey: string,
  summaryTitle: string,
  summaryDetail: string,
  tone: StageReactionState['tone'],
  activity: DioramaActivityKind,
  pose: DioramaCharacterPose,
  characterXOffset: number,
  lighting: DioramaLightingMode,
  visitor: DioramaVisitorRole,
  bubbleIcon: DioramaBubbleIcon,
  moodOverride: StageReactionState['moodOverride'],
  extras?: ReactionExtras,
): StageReactionState {
  const base: StageReactionState = {
    reactionKey,
    activity,
    pose,
    characterXOffset,
    lighting,
    visitor,
    bubbleIcon,
    moodOverride,
    summaryTitle,
    summaryDetail,
    tone,
  };
  if (extras?.outfitOverride !== undefined) base.outfitOverride = extras.outfitOverride;
  if (extras?.location !== undefined) base.location = extras.location;
  if (extras?.fx !== undefined) base.fx = extras.fx;
  if (extras?.camera !== undefined) base.camera = extras.camera;
  if (extras?.triggerSeq !== undefined) base.triggerSeq = extras.triggerSeq;
  return base;
}

type StaticHubTuple = readonly [
  DioramaActivityKind,
  DioramaCharacterPose,
  number,
  DioramaLightingMode,
  DioramaVisitorRole,
  DioramaBubbleIcon,
  StageReactionState['moodOverride'],
  DioramaFxKind,
  DioramaCameraPreset,
  StageReactionState['outfitOverride']?,
];

const STATIC_HUB_REACTIONS: Readonly<Record<string, StaticHubTuple>> = {
  growth_skill_cert: ['study_focus', 'desk_work', -112, 'night_study', 'none', 'bulb', 'focused', 'focus_sparks', 'focus_desk'],
  growth_exercise_health: ['workout', 'workout_lift', -20, 'morning_fresh', 'none', 'sweat', 'joy', 'focus_sparks', 'focus_hero', 'athletic_wear'],
  growth_bio_clinic: ['celebrate', 'celebrate', 0, 'screen_glow', 'none', 'sparkle', 'joy', 'bio_pulse', 'celebrate_push'],
  career_rest: ['rest_tea', 'rest_mug', 72, 'cozy_lamp', 'none', 'tea', 'joy', 'steam_calm', 'focus_hero', 'home_lounge'],
  career_retire_now: ['rest_tea', 'rest_mug', 72, 'cozy_lamp', 'none', 'tea', 'joy', 'steam_calm', 'focus_hero', 'home_lounge'],
  growth_legacy_share: ['rest_tea', 'rest_mug', 72, 'cozy_lamp', 'none', 'tea', 'joy', 'steam_calm', 'focus_hero', 'home_lounge'],
  rel_find_partner: ['social_date', 'greet', -24, 'warm_sunset', 'partner_date', 'heart', 'joy', 'heart_bloom', 'focus_hero', 'date_smart'],
  rel_date_partner: ['social_date', 'greet', -24, 'warm_sunset', 'partner_date', 'heart', 'joy', 'heart_bloom', 'focus_hero', 'date_smart'],
  rel_plan_child: ['social_date', 'greet', -24, 'warm_sunset', 'partner_date', 'heart', 'joy', 'heart_bloom', 'focus_hero', 'date_smart'],
  rel_propose_marriage: ['social_date', 'greet', -24, 'warm_sunset', 'partner_date', 'heart', 'joy', 'confetti_burst', 'celebrate_push', 'date_smart'],
  rel_hangout_friend: ['social_visit', 'greet', 32, 'warm_sunset', 'friend', 'music', 'joy', 'music_notes', 'focus_hero'],
  rel_meet_mentor: ['social_visit', 'greet', 32, 'cozy_lamp', 'mentor', 'bulb', 'focused', 'focus_sparks', 'focus_hero'],
  rel_care_mother: ['social_visit', 'greet', 32, 'cozy_lamp', 'mother', 'heart', 'joy', 'heart_bloom', 'wide'],
  rel_care_father: ['social_visit', 'greet', 32, 'cozy_lamp', 'father', 'tea', 'joy', 'steam_calm', 'wide'],
  rel_care_child: ['social_visit', 'greet', 24, 'warm_sunset', 'adult_child', 'heart', 'joy', 'heart_bloom', 'wide'],
};

export function deriveStageReactionFromHubAction(
  prevState: LifeSimState,
  nextState: LifeSimState,
  actionId: string,
  seq = 1,
): StageReactionState {
  const latestFeed = nextState.lifeFeed[0];
  const rawTone = latestFeed?.tone ?? 'positive';
  const summaryTitle = sanitizeLineText(latestFeed?.title ?? '활동 완료');
  const summaryDetail = buildCompactOutcomeDetail(prevState, nextState);
  const rk = `hub-${actionId}-${nextState.turnCount}-${seq}`;
  const location = deriveStageLocationForHubAction(actionId, prevState);
  const mk = (
    activity: DioramaActivityKind,
    pose: DioramaCharacterPose,
    x: number,
    lighting: DioramaLightingMode,
    visitor: DioramaVisitorRole,
    icon: DioramaBubbleIcon,
    mood: StageReactionState['moodOverride'],
    extras?: Omit<ReactionExtras, 'location' | 'triggerSeq'> & { location?: DioramaStageLocation },
  ) =>
    buildReaction(rk, summaryTitle, summaryDetail, rawTone, activity, pose, x, lighting, visitor, icon, mood, {
      location: extras?.location ?? location,
      outfitOverride: extras?.outfitOverride,
      fx: extras?.fx,
      camera: extras?.camera,
      triggerSeq: seq,
    });

  const staticSpec = STATIC_HUB_REACTIONS[actionId];
  if (staticSpec) {
    const [act, pose, x, rawLight, vis, icon, mood, fx, cam, outfitOverride] = staticSpec;
    const light =
      (prevState.year < 1975 || nextState.year < 1975) && rawLight === 'screen_glow'
        ? 'cozy_lamp'
        : rawLight;
    return mk(act, pose, x, light, vis, icon, mood, { fx, camera: cam, outfitOverride });
  }

  switch (actionId) {
    case 'career_work_hard': {
      if (prevState.career === 'student' || prevState.career === 'infant') {
        return mk('study_focus', 'desk_work', -112, 'night_study', 'none', 'bulb', 'focused', {
          fx: 'focus_sparks',
          camera: 'focus_desk',
        });
      }
      if (prevState.career === 'retired') {
        return mk('work_grind', 'desk_work', -112, 'warm_sunset', 'none', 'sparkle', 'joy', {
          fx: 'steam_calm',
          camera: 'focus_hero',
        });
      }
      const bigWin = (nextState.lastTransition?.choiceNetWorthDeltaMan ?? 0) > 0;
      return mk('work_grind', 'desk_work', -112, 'night_study', 'none', bigWin ? 'sparkle' : 'sweat', bigWin ? 'joy' : 'focused', {
        fx: bigWin ? 'confetti_burst' : 'focus_sparks',
        camera: 'focus_desk',
      });
    }

    case 'career_first_job':
    case 'career_negotiate_raise':
    case 'career_pivot_corporate':
    case 'career_pivot_independent':
    case 'growth_open_arc': {
      const failed = rawTone === 'negative';
      return mk(
        failed ? 'crisis_brace' : 'celebrate',
        failed ? 'stand' : 'celebrate',
        failed ? -24 : 0,
        failed ? 'storm_dim' : 'morning_fresh',
        'none',
        failed ? 'sweat' : 'sparkle',
        failed ? 'stressed' : 'joy',
        {
          fx: failed ? 'storm_flash' : 'confetti_burst',
          camera: failed ? 'crisis_jolt' : 'celebrate_push',
        },
      );
    }

    case 'career_side_hustle':
    case 'growth_study_finance':
    case 'growth_bold_bet':
    case 'assets_repay_debt':
    case 'assets_pension_plan':
    case 'assets_trim_budget': {
      const isLoss =
        actionId === 'growth_bold_bet' &&
        (rawTone === 'negative' || (nextState.lastTransition?.choiceNetWorthDeltaMan ?? 0) < 0);
      const isPreStockEra = prevState.year < 1975 || nextState.year < 1975;
      if (isPreStockEra) {
        return mk(
          isLoss ? 'crisis_brace' : 'study_focus',
          isLoss ? 'stand' : 'desk_work',
          isLoss ? -16 : -84,
          isLoss ? 'storm_dim' : 'cozy_lamp',
          'none',
          isLoss ? 'sweat' : actionId === 'growth_bold_bet' ? 'sparkle' : 'bulb',
          isLoss ? 'stressed' : 'focused',
          {
            fx: isLoss ? 'storm_flash' : 'focus_sparks',
            camera: isLoss ? 'crisis_jolt' : 'focus_desk',
          },
        );
      }
      return mk(
        isLoss ? 'crisis_brace' : 'finance_chart',
        'chart_check',
        -84,
        isLoss ? 'storm_dim' : 'screen_glow',
        'none',
        isLoss ? 'sweat' : 'chart',
        isLoss ? 'stressed' : 'focused',
        {
          fx: isLoss ? 'chart_crash' : 'chart_surge',
          camera: isLoss ? 'crisis_jolt' : 'focus_desk',
        },
      );
    }

    case 'assets_buy_home':
    case 'assets_move_independent':
    case 'assets_upgrade_jeonse':
    case 'assets_move_seoul':
    case 'assets_move_rural':
    case 'assets_sell_home':
    case 'assets_reverse_mortgage': {
      const warmHome =
        actionId === 'assets_move_rural' ||
        actionId === 'assets_reverse_mortgage' ||
        actionId === 'assets_sell_home';
      const strained = rawTone === 'negative';
      return mk(
        'home_milestone',
        strained ? 'stand' : 'celebrate',
        16,
        strained ? 'storm_dim' : warmHome ? 'warm_sunset' : 'morning_fresh',
        'none',
        'key',
        strained ? 'stressed' : 'joy',
        {
          fx: strained ? 'storm_flash' : 'key_gleam',
          camera: strained ? 'crisis_jolt' : 'celebrate_push',
        },
      );
    }

    default:
      return mk('celebrate', 'celebrate', 0, 'morning_fresh', 'none', 'sparkle', 'joy', {
        fx: 'confetti_burst',
        camera: 'celebrate_push',
      });
  }
}

export function deriveStageReactionFromPortfolioPreset(
  _prevState: LifeSimState,
  nextState: LifeSimState,
  presetLabel?: string,
  seq = 1,
): StageReactionState {
  const alloc = nextState.allocation;
  const stockPct = alloc.krStockPct + alloc.usStockPct;
  const isPreStockEra = nextState.year < 1975;
  return buildReaction(
    `preset-${alloc.cashPct}-${alloc.krStockPct}-${alloc.usStockPct}-${seq}`,
    sanitizeLineText(presetLabel ? `자산 배분 ${presetLabel}` : '자산 배분 변경'),
    `현금 ${alloc.cashPct}%, 주식 ${stockPct}%, 고위험 ${alloc.highRiskPct}%`,
    'neutral',
    isPreStockEra ? 'study_focus' : 'finance_chart',
    isPreStockEra ? 'desk_work' : 'chart_check',
    -84,
    isPreStockEra ? 'cozy_lamp' : 'screen_glow',
    'none',
    isPreStockEra ? 'sparkle' : 'chart',
    'focused',
    {
      location: 'market_floor',
      fx: isPreStockEra ? 'focus_sparks' : 'chart_surge',
      camera: 'focus_desk',
      triggerSeq: seq,
    },
  );
}

export function deriveStageReactionFromEventChoice(
  prevState: LifeSimState,
  nextState: LifeSimState,
  seq = 1,
): StageReactionState {
  const prevEvent = prevState.currentEvent;
  const tr = nextState.lastTransition;
  const statDeltas: LifeStats = tr?.statDeltas ?? {
    career: nextState.stats.career - prevState.stats.career,
    literacy: nextState.stats.literacy - prevState.stats.literacy,
    happiness: nextState.stats.happiness - prevState.stats.happiness,
    health: nextState.stats.health - prevState.stats.health,
  };
  const nwDelta = tr?.choiceNetWorthDeltaMan ?? tr?.netWorthDeltaMan ?? 0;
  const enteredAdulthood =
    prevState.age < 20 && nextState.age >= 20 && nextState.turnMode === 'hub';
  const title = enteredAdulthood
    ? '성인기 개막'
    : sanitizeLineText(nextState.lifeFeed[0]?.title ?? '선택 완료');
  const detail = enteredAdulthood
    ? '스무 살 어른 삶이 열렸습니다'
    : buildCompactOutcomeDetail(prevState, nextState);
  const rk = `ev-${prevEvent?.id ?? 'turn'}-${nextState.turnCount}-${seq}`;
  const eventLocation = enteredAdulthood
    ? 'home'
    : deriveStageLocationForEvent(prevEvent, prevState);
  const mk = (
    tone: StageReactionState['tone'],
    activity: DioramaActivityKind,
    pose: DioramaCharacterPose,
    x: number,
    lighting: DioramaLightingMode,
    icon: DioramaBubbleIcon,
    mood: StageReactionState['moodOverride'],
    fx: DioramaFxKind,
    camera: DioramaCameraPreset,
    locationOverride?: DioramaStageLocation,
  ) =>
    buildReaction(rk, title, detail, tone, activity, pose, x, lighting, 'none', icon, mood, {
      location: locationOverride ?? eventLocation,
      fx,
      camera,
      triggerSeq: seq,
    });

  const isPreStockEra = prevState.year < 1975 || nextState.year < 1975;
  const isEarlyChildChoice =
    prevEvent?.id.startsWith('opening_') || (prevState.age <= 12 && nextState.age <= 12);
  const isNegative =
    (nwDelta < -500 && statDeltas.happiness <= 0) ||
    (statDeltas.health <= -4 && statDeltas.happiness <= -3) ||
    statDeltas.happiness <= -5;

  if (deriveAgeStageCore(nextState.age, nextState.bioAugmentLevel) === 'baby') {
    return mk(
      isNegative ? 'negative' : 'positive',
      isNegative ? 'crisis_brace' : 'celebrate',
      'stand',
      0,
      isNegative ? 'storm_dim' : 'morning_fresh',
      isNegative ? 'sweat' : 'sparkle',
      isNegative ? 'stressed' : 'joy',
      isNegative ? 'storm_flash' : 'confetti_burst',
      'wide',
      'home',
    );
  }
  if (enteredAdulthood) {
    return mk('positive', 'celebrate', 'celebrate', 0, 'morning_fresh', 'sparkle', 'joy', 'confetti_burst', 'celebrate_push', 'home');
  }
  if (isNegative) {
    const isMarketDrop = eventLocation === 'market_floor' || prevEvent?.category === 'market' || nwDelta < -500;
    return mk(
      'negative',
      'crisis_brace',
      'stand',
      -16,
      'storm_dim',
      'sweat',
      'stressed',
      !isPreStockEra && !isEarlyChildChoice && isMarketDrop ? 'chart_crash' : 'storm_flash',
      'crisis_jolt',
    );
  }
  if (nextState.housing === 'owner' && prevState.housing !== 'owner') {
    return mk('positive', 'home_milestone', 'celebrate', 12, 'morning_fresh', 'key', 'joy', 'key_gleam', 'celebrate_push');
  }
  if (
    (nextState.flags.includes('married') && !prevState.flags.includes('married')) ||
    (nextState.flags.includes('has_child') && !prevState.flags.includes('has_child'))
  ) {
    return mk('positive', 'social_date', 'celebrate', 0, 'warm_sunset', 'heart', 'joy', 'confetti_burst', 'celebrate_push');
  }
  if (eventLocation === 'bio_lab') {
    return mk(
      'positive',
      isPreStockEra ? 'study_focus' : 'finance_chart',
      isPreStockEra ? 'desk_work' : 'chart_check',
      -64,
      isPreStockEra ? 'cozy_lamp' : 'screen_glow',
      'sparkle',
      'focused',
      'bio_pulse',
      'focus_hero',
    );
  }
  const hasDeskVenue =
    eventLocation === 'home' ||
    eventLocation === 'school' ||
    eventLocation === 'office' ||
    eventLocation === 'market_floor' ||
    eventLocation === 'contract_office';
  if (prevEvent?.category === 'market' || statDeltas.literacy >= 3 || nwDelta > 0) {
    if (isPreStockEra || isEarlyChildChoice) {
      return hasDeskVenue
        ? mk('positive', 'study_focus', 'desk_work', -72, 'cozy_lamp', 'sparkle', 'focused', 'focus_sparks', 'focus_desk')
        : mk('positive', 'celebrate', 'celebrate', 0, 'cozy_lamp', 'sparkle', 'joy', 'focus_sparks', 'focus_hero');
    }
    return mk('positive', 'finance_chart', 'chart_check', -72, 'screen_glow', 'chart', 'focused', 'chart_surge', 'focus_desk');
  }
  if (prevEvent?.category === 'career' || statDeltas.career >= 3) {
    return hasDeskVenue
      ? mk('positive', 'study_focus', 'desk_work', -92, 'night_study', 'bulb', 'focused', 'focus_sparks', 'focus_desk')
      : mk('positive', 'celebrate', 'celebrate', 0, 'morning_fresh', 'sparkle', 'joy', 'focus_sparks', 'focus_hero');
  }
  if (statDeltas.health >= 3) {
    if (eventLocation === 'park_gym') {
      return mk('positive', 'workout', 'workout_lift', -16, 'morning_fresh', 'sparkle', 'joy', 'focus_sparks', 'focus_hero');
    }
    return mk('positive', 'rest_tea', 'rest_mug', 24, 'cozy_lamp', 'tea', 'joy', 'steam_calm', 'focus_hero');
  }
  if (prevEvent?.category === 'life') {
    return mk('positive', 'rest_tea', 'greet', 36, 'warm_sunset', 'heart', 'joy', 'heart_bloom', 'focus_hero');
  }
  return mk('positive', 'celebrate', 'celebrate', 0, 'morning_fresh', 'sparkle', 'joy', 'confetti_burst', 'celebrate_push');
}
