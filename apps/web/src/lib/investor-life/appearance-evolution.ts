import { hashBirthUint as hashEvolutionUint } from './birth-backdrop.js';
import { computeStateNetWorthMan, withParticle } from './era-context.js';
import { deriveLifeStatusProfile, type StanceId } from './status-axes.js';
import type {
  AppearanceArchetypeId,
  AvatarCustomization,
  AvatarEyeStyleId,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
  AvatarHairToneId,
  CareerId,
  DioramaAgeStage,
  EvolvedAppearanceState,
  LifeSimState,
} from './types.js';

export const UNIFORM_BABY_HAIR: AvatarHairId = 'short';
export const UNIFORM_BABY_FACE: AvatarFaceDetailId = 'none';

export function deriveAgeStageCore(age: number, bioAugmentLevel = 0): DioramaAgeStage {
  if (bioAugmentLevel > 0 || age >= 100) return 'bio_longevity';
  if (age <= 4) return 'baby';
  if (age <= 12) return 'child';
  if (age <= 19) return 'teen';
  if (age <= 34) return 'young_adult';
  if (age <= 49) return 'midlife';
  if (age <= 64) return 'older_adult';
  return 'senior';
}

function pickBySeed<T>(items: readonly T[], seed: number, salt: number): T {
  return items[hashEvolutionUint(seed, salt) % items.length]!;
}

export function createInitialEvolvedAppearance(
  career: CareerId = 'infant',
): EvolvedAppearanceState {
  return {
    stage: 'baby',
    careerKey: career,
    hair: UNIFORM_BABY_HAIR,
    faceDetail: UNIFORM_BABY_FACE,
    archetype: 'infant_start',
  };
}

export function resolveGenderFromState(state: LifeSimState): AvatarGenderId {
  if (state.profile.avatar?.gender === 'male' || state.profile.avatar?.gender === 'female') {
    return state.profile.avatar.gender;
  }
  return hashEvolutionUint(state.profile.seed, 0x31d9) % 2 === 0 ? 'male' : 'female';
}

const parseMap = <K extends string>(s: string): Readonly<Partial<Record<K, string>>> =>
  Object.fromEntries(s.split('|').map((row) => row.split(':'))) as Partial<Record<K, string>>;

const FACE_NOTE_LABELS = /*#__PURE__*/ parseMap<AvatarFaceDetailId>(
  'glasses:둥근 안경|horn_glasses:뿔테 안경|half_rim:반무테 안경|sunglasses:선글라스|bandaid:반창고|hairpin:머리핀|hairband:단정한 머리띠|pearl_earrings:진주 귀걸이|hoop_earrings:링 귀걸이|drop_earrings:드롭 귀걸이|lip_tint:선명한 코랄 립|mustache:콧수염|beard:턱수염|goatee:단정한 염소수염|brow_scar:눈썹 흉터|ear_stud:이어 스터드|stubble:거친 수염자국|freckles:주근깨',
);

const HAIR_NOTE_LABELS = /*#__PURE__*/ parseMap<AvatarHairId>(
  'pomade:포마드 머리|parted:가르마 머리|dandy:단정한 댄디컷|two_block:투블럭 머리|wolf:울프컷|comma:쉼표머리|curly:웨이브 머리|buzz:짧은 스포츠컷|slick_back:깔끔한 올백 머리|ivy_league:단정한 아이비리그컷|mullet:개성 있는 세미 울프컷|bob:단발 머리|long:긴 생머리|wavy_long:긴 웨이브 머리|ponytail:포니테일|half_up:반묶음 머리|bun:올림머리|twin_tails:양갈래 머리|braid:땋은 머리|pixie:짧은 숏컷|layered_c:자연스러운 C컬 레이어드|hime_cut:세련된 히메컷|low_chignon:단아한 쪽머리',
);

const STAGE_NOTE_TEMPLATES: Readonly<
  Partial<Record<DioramaAgeStage, readonly [string, 'iGa' | 'waGwa', string, string, string]>>
> = {
  teen: ['청소년기에 들어서며 ', 'iGa', ' 돋보이는 인상이 잡혔다.', ' 스타일이 달라졌다.', '교복이 어울리는 모습으로 자랐다.'],
  young_adult: ['청년기에 들어서며 ', 'waGwa', ' 함께 어른다운 분위기가 잡혔다.', ' 단장했다.', '성인다운 인상이 자리 잡았다.'],
  midlife: ['중년에 들어서며 ', 'iGa', ' 자연스럽게 어울리게 됐다.', ' 차분해졌다.', '한결 단단한 인상이 자리 잡았다.'],
};

const CHILD_FACE_NOTES: Readonly<Record<string, string>> = {
  '둥근 안경': '어린이가 되며 둥근 안경을 쓰기 시작했다.',
  반창고: '어린이가 되며 볼에 반창고를 붙이고 뛰어다니기 시작했다.',
  머리핀: '어린이가 되며 머리핀으로 단정하게 머리를 넘겼다.',
};

function buildEvolutionSummaryNote(
  prev: EvolvedAppearanceState | undefined,
  next: EvolvedAppearanceState,
): string | undefined {
  if (next.stage === 'baby') return undefined;
  const stageChanged = !prev || prev.stage !== next.stage;
  const careerChanged = Boolean(prev && prev.careerKey !== next.careerKey);
  if (!stageChanged && !careerChanged) return undefined;

  const faceWord = !prev || prev.faceDetail !== next.faceDetail ? FACE_NOTE_LABELS[next.faceDetail] : undefined;
  const hairWord = !prev || prev.hair !== next.hair ? HAIR_NOTE_LABELS[next.hair] : undefined;

  if (stageChanged) {
    if (next.stage === 'bio_longevity') {
      return '초장수기에 들어서며 백은발과 바이오 튜닉 차림으로 바뀌었다.';
    }
    if (next.stage === 'senior') {
      return faceWord
        ? `노년에 들어서며 은발에 ${withParticle(faceWord, 'iGa')} 자연스럽게 어우러졌다.`
        : '노년에 들어서며 은발과 함께 온화한 인상이 깊어졌다.';
    }
    if (next.stage === 'older_adult') {
      return faceWord
        ? `장년에 접어들며 은은한 새치에 ${withParticle(faceWord, 'iGa')} 더해져 분위기가 깊어졌다.`
        : '장년에 접어들며 머리에 은은한 새치가 섞이기 시작했다.';
    }
    if (next.stage === 'child') {
      if (faceWord && CHILD_FACE_NOTES[faceWord]) return CHILD_FACE_NOTES[faceWord];
      return hairWord
        ? `어린이가 되며 ${withParticle(hairWord, 'euroRo')} 자랐다.`
        : '어린이가 되며 또렷한 인상이 드러나기 시작했다.';
    }
    const tpl = STAGE_NOTE_TEMPLATES[next.stage];
    if (tpl) {
      const [prefix, facePart, faceEnd, hairEnd, fallbackEnd] = tpl;
      if (faceWord) return `${prefix}${withParticle(faceWord, facePart)}${faceEnd}`;
      return hairWord
        ? `${prefix}${withParticle(hairWord, 'euroRo')}${hairEnd}`
        : `${prefix}${fallbackEnd}`;
    }
  }
  if (careerChanged && (hairWord || faceWord)) {
    if (hairWord && faceWord) {
      return `일터가 바뀌며 ${withParticle(hairWord, 'waGwa')} ${withParticle(faceWord, 'euroRo')} 분위기가 달라졌다.`;
    }
    return hairWord
      ? `일터가 바뀌며 ${withParticle(hairWord, 'euroRo')} 분위기가 달라졌다.`
      : `일터가 바뀌며 ${withParticle(faceWord!, 'iGa')} 돋보이는 분위기로 달라졌다.`;
  }
  return undefined;
}

/**
 * Deterministically derives hair & signature face detail for a life stage transition
 * or major adult career change from accumulated 4-axis life trajectory.
 */
export function deriveEvolvedAppearance(
  state: LifeSimState,
  targetStage?: DioramaAgeStage,
): EvolvedAppearanceState {
  const stage = targetStage ?? deriveAgeStageCore(state.age, state.bioAugmentLevel);
  if (stage === 'baby') {
    return createInitialEvolvedAppearance(state.career);
  }

  const isM = resolveGenderFromState(state) === 'male';
  const seed = state.profile.seed;
  const pg = <T,>(m: readonly T[], f: readonly T[], salt: number): T =>
    pickBySeed(isM ? m : f, seed, salt);
  const mf = <T,>(m: T, f: T): T => (isM ? m : f);
  const trait = state.profile.trait;
  const { career: cStat, literacy: lStat, happiness: hStat, health: hpStat } = state.stats;
  const flags = state.flags ?? [];
  const netWorthMan = computeStateNetWorthMan(state);
  const status = deriveLifeStatusProfile(state);
  const stance: StanceId = status.stanceId;
  const isStrained =
    hpStat < 40 ||
    hStat < 36 ||
    state.otherDebtMan >= 3500 ||
    netWorthMan < -1000 ||
    flags.includes('burnout_warning');
  const isProsperous = netWorthMan >= 60_000 || (state.housing === 'owner' && netWorthMan >= 30_000);
  const hasStudyHabit =
    flags.includes('allowance_ledger') ||
    flags.includes('childhood_shareholder') ||
    state.childhoodHabits.length > 0;

  const isClassic = state.year <= 1974;
  const isFuture = state.year >= 2027;
  let hair: AvatarHairId;
  let faceDetail: AvatarFaceDetailId;
  let archetype: AppearanceArchetypeId;

  if (stage === 'child') {
    const studyScore = lStat + (trait === 'number_sense' || trait === 'curious' ? 12 : 0) + (hasStudyHabit ? 8 : 0);
    const activeScore = hpStat + (trait === 'stamina' ? 14 : 0) - (state.profile.birthTier === 'top5' ? 4 : 0);
    const socialScore = hStat + (trait === 'social' ? 14 : 0);
    const drivenScore = cStat + (trait === 'competitive' ? 12 : 0);

    if (studyScore >= activeScore && studyScore >= socialScore && studyScore >= drivenScore) {
      archetype = 'scholar';
      hair = pg(['dandy', 'parted'], isClassic ? ['braid', 'bob'] : ['bob', 'braid', 'layered_c'], 0x101);
      faceDetail = lStat >= 38 || trait === 'number_sense' ? 'glasses' : isM ? 'none' : pickBySeed(['hairpin', 'hairband'], seed, 0x101);
    } else if (activeScore >= socialScore && activeScore >= drivenScore) {
      archetype = 'active';
      hair = pg(isClassic ? ['buzz', 'short'] : ['short', 'ivy_league', 'buzz'], ['ponytail', 'twin_tails'], 0x102);
      faceDetail = hpStat >= 78 || trait === 'stamina' ? 'bandaid' : 'freckles';
    } else if (socialScore >= drivenScore) {
      archetype = 'social';
      hair = pg(['curly', 'comma'], ['twin_tails', 'wavy_long'], 0x103);
      faceDetail = isM ? 'freckles' : pickBySeed(['blush', 'hairpin', 'hairband'], seed, 0x104);
    } else {
      archetype = 'driven';
      hair = pg(isClassic ? ['short', 'buzz'] : ['ivy_league', 'two_block', 'short'], ['ponytail', 'bob'], 0x105);
      faceDetail = mf('thick_brows', 'hairband');
    }
  } else if (stage === 'teen') {
    const academicScore = lStat + cStat * 0.55 + (trait === 'number_sense' || trait === 'competitive' ? 10 : 0);
    const creativeScore = lStat * 0.5 + hStat * 0.5 + state.investDepth * 0.6 + (trait === 'curious' ? 14 : 0);
    const socialActiveScore = hpStat * 0.65 + hStat * 0.65 + (trait === 'stamina' || trait === 'social' ? 12 : 0);

    if (isStrained || state.profile.birthTier === 'bottom10') {
      archetype = 'strained_grit';
      hair = pg(['buzz', 'short'], ['pixie', 'bob'], 0x201);
      faceDetail = isM ? (hpStat >= 68 ? 'brow_scar' : 'thick_brows') : 'freckles';
    } else if (academicScore >= creativeScore && academicScore >= socialActiveScore) {
      archetype = 'scholar';
      hair = pg(['parted', 'dandy'], isClassic ? ['bob', 'braid'] : ['bob', 'layered_c', 'long'], 0x202);
      faceDetail = lStat >= 48 ? 'horn_glasses' : 'glasses';
    } else if (creativeScore >= socialActiveScore) {
      archetype = 'creative';
      hair = pg(
        isClassic ? ['dandy', 'curly'] : isFuture ? ['two_block', 'wolf', 'mullet'] : ['two_block', 'mullet', 'wolf'],
        isClassic ? ['braid', 'bob'] : isFuture ? ['hime_cut', 'layered_c'] : ['half_up', 'wavy_long', 'hime_cut'],
        0x203,
      );
      faceDetail = isM
        ? isClassic
          ? 'none'
          : pickBySeed(['none', 'ear_stud'], seed, 0x204)
        : pickBySeed(['eyelashes', 'mole', 'hairband'], seed, 0x204);
    } else {
      archetype = 'active';
      hair = pg(isClassic ? ['short', 'buzz'] : ['ivy_league', 'comma', 'curly'], ['ponytail', 'braid', 'layered_c'], 0x205);
      faceDetail = isM
        ? hpStat >= 80
          ? 'bandaid'
          : 'freckles'
        : pickBySeed(['blush', 'hairpin', 'hairband'], seed, 0x206);
    }
  } else if (stage === 'young_adult' || stage === 'midlife') {
    const isMid = stage === 'midlife';
    const career = state.career;

    if (career === 'fulltime_trader' || stance === 'aggressive') {
      archetype = 'trader_bold';
      hair = pg(
        isClassic ? ['slick_back', 'pomade'] : isMid ? ['slick_back', 'pomade', 'wolf'] : ['mullet', 'wolf', 'ivy_league'],
        isClassic ? ['low_chignon', 'bob'] : isFuture ? ['hime_cut', 'pixie'] : isMid ? ['layered_c', 'pixie'] : ['wavy_long', 'hime_cut'],
        0x301,
      );
      faceDetail = isStrained
        ? mf('stubble', 'hoop_earrings')
        : netWorthMan >= 25_000 || stance === 'aggressive'
          ? 'sunglasses'
          : pg(['goatee', 'beard', 'brow_scar'], ['drop_earrings', 'lip_tint', 'hoop_earrings'], 0x309);
    } else if (career === 'tech_it' || career === 'startup_founder') {
      archetype = 'tech_builder';
      hair = pg(
        isClassic ? ['parted', 'dandy'] : isMid ? ['dandy', 'slick_back', 'wolf'] : ['ivy_league', 'two_block', 'comma'],
        isClassic ? ['bob', 'half_up'] : isFuture ? ['hime_cut', 'layered_c', 'pixie'] : isMid ? ['layered_c', 'pixie', 'bob'] : ['ponytail', 'layered_c', 'half_up'],
        0x302,
      );
      faceDetail = isStrained
        ? mf('stubble', 'horn_glasses')
        : lStat >= 55 || career === 'tech_it'
          ? 'horn_glasses'
          : pg(['ear_stud', 'goatee', 'thick_brows'], ['lip_tint', 'hoop_earrings', 'eyelashes'], 0x30a);
    } else if (career === 'conglomerate' || career === 'public_servant' || career === 'professional') {
      archetype = 'corporate';
      hair = isM
        ? isMid || cStat >= 64
          ? 'pomade'
          : isClassic
            ? 'slick_back'
            : pickBySeed(['parted', 'slick_back', 'ivy_league'], seed, 0x303)
        : isClassic
          ? 'low_chignon'
          : isMid || cStat >= 64
            ? pickBySeed(['bun', 'low_chignon'], seed, 0x303)
            : pickBySeed(['layered_c', 'half_up', 'bob'], seed, 0x303);
      faceDetail = isM
        ? isMid || lStat >= 62
          ? 'half_rim'
          : lStat >= 48
            ? 'glasses'
            : 'thick_brows'
        : isProsperous || isMid
          ? pickBySeed(['pearl_earrings', 'drop_earrings'], seed, 0x308)
          : lStat >= 55
            ? 'glasses'
            : pickBySeed(['lip_tint', 'eyelashes'], seed, 0x308);
    } else if (career === 'freelancer' || (hStat >= 68 && stance !== 'real_estate')) {
      archetype = 'freelance_calm';
      hair = pg(
        isClassic ? ['curly', 'parted'] : ['mullet', 'curly', 'comma'],
        isClassic ? ['braid', 'low_chignon'] : ['layered_c', 'wavy_long', 'braid', 'hime_cut'],
        0x304,
      );
      faceDetail = isM
        ? isMid
          ? pickBySeed(['goatee', 'beard', 'mustache'], seed, 0x305)
          : isClassic
            ? 'freckles'
            : pickBySeed(['ear_stud', 'freckles'], seed, 0x305)
        : pickBySeed(['mole', 'lip_tint', 'hairband', 'blush'], seed, 0x305);
    } else {
      archetype = isStrained ? 'strained_grit' : 'steady_worker';
      hair = pg(
        isStrained ? ['short', 'buzz'] : isClassic ? ['dandy', 'parted', 'slick_back'] : ['dandy', 'ivy_league', 'parted'],
        isStrained ? ['bob', 'pixie'] : isClassic ? ['low_chignon', 'bob', 'braid'] : ['layered_c', 'bob', 'half_up'],
        0x306,
      );
      faceDetail = isStrained
        ? mf('stubble', 'glasses')
        : stance === 'compound' || lStat >= 56
          ? 'glasses'
          : isM
            ? 'none'
            : pickBySeed(['lip_tint', 'blush', 'eyelashes'], seed, 0x307);
    }
  } else if (stage === 'older_adult') {
    if (isStrained) {
      archetype = 'strained_grit';
      hair = pg(['short', 'buzz'], ['bob', 'pixie'], 0x401);
      faceDetail = mf('stubble', 'glasses');
    } else if (isProsperous || status.credit >= 72) {
      archetype = 'prosperous_elder';
      hair = pg(['slick_back', 'pomade', 'parted'], isClassic ? ['low_chignon', 'bun'] : ['low_chignon', 'bun', 'layered_c'], 0x402);
      faceDetail = pg(['half_rim', 'mustache', 'goatee'], ['pearl_earrings', 'drop_earrings'], 0x403);
    } else if (state.career === 'startup_founder' || state.career === 'fulltime_trader' || stance === 'aggressive') {
      archetype = 'trader_bold';
      hair = pg(['slick_back', 'parted', 'wolf'], ['pixie', 'layered_c', 'wavy_long'], 0x404);
      faceDetail = pg(['beard', 'goatee', 'sunglasses'], ['drop_earrings', 'hoop_earrings'], 0x405);
    } else {
      archetype = 'steady_worker';
      hair = pg(['dandy', 'curly'], isClassic ? ['low_chignon', 'braid'] : ['half_up', 'layered_c', 'braid'], 0x406);
      faceDetail = pg(['glasses', 'mustache', 'goatee'], ['glasses', 'lip_tint', 'blush'], 0x407);
    }
  } else if (stage === 'bio_longevity') {
    archetype = 'bio_future';
    hair = pg(['slick_back', 'two_block', 'ivy_league'], ['hime_cut', 'layered_c', 'pixie', 'bun'], 0x501);
    faceDetail = state.bioAugmentLevel >= 2 ? 'sunglasses' : pg(['half_rim', 'ear_stud'], ['drop_earrings', 'pearl_earrings'], 0x502);
  } else {
    // senior (65+)
    if (isStrained) {
      archetype = 'strained_grit';
      hair = pg(['short', 'buzz'], ['bob', 'pixie'], 0x601);
      faceDetail = mf('stubble', 'glasses');
    } else if (isProsperous || hStat >= 62) {
      archetype = 'prosperous_elder';
      hair = pg(['slick_back', 'parted', 'pomade'], ['low_chignon', 'bun', 'bob'], 0x602);
      faceDetail = pg(['half_rim', 'beard', 'mustache', 'goatee'], ['pearl_earrings', 'drop_earrings', 'blush'], 0x603);
    } else {
      archetype = 'steady_worker';
      hair = pg(['dandy', 'curly'], ['low_chignon', 'bob', 'braid'], 0x604);
      faceDetail = 'glasses';
    }
  }

  const hairTone: AvatarHairToneId = isClassic
    ? pickBySeed(['jet', 'espresso'], seed, 0x701)
    : isFuture
      ? pickBySeed(['ash', 'jet', 'espresso', 'chestnut'], seed, 0x701)
      : pickBySeed(['espresso', 'jet', 'chestnut', 'ash'], seed, 0x701);
  const eyeStyle: AvatarEyeStyleId =
    archetype === 'trader_bold' || archetype === 'driven' || archetype === 'strained_grit'
      ? 'sharp'
      : archetype === 'social' || archetype === 'active'
        ? 'cheerful'
        : archetype === 'scholar' || archetype === 'corporate' || archetype === 'prosperous_elder'
          ? pickBySeed(['calm', 'gentle'], seed, 0x702)
          : pickBySeed(['gentle', 'calm', 'cheerful', 'sharp'], seed, 0x702);

  return {
    stage,
    careerKey: state.career,
    hair,
    faceDetail,
    hairTone,
    eyeStyle,
    archetype,
  };
}

export interface AppearanceTransitionResult {
  appearance: EvolvedAppearanceState;
  changed: boolean;
  note?: string;
}

/**
 * Updates evolved appearance ONLY when entering a new life stage or changing major adult career,
 * preventing turn-by-turn hair/face flickering within the same chapter.
 */
export function syncEvolvedAppearanceOnTransition(
  state: LifeSimState,
  prevAppearance?: EvolvedAppearanceState,
): AppearanceTransitionResult {
  const currentStage = deriveAgeStageCore(state.age, state.bioAugmentLevel);
  const existing = prevAppearance ?? state.evolvedAppearance;

  const needsStageEvolution = !existing || existing.stage !== currentStage;
  const needsCareerEvolution =
    Boolean(existing) &&
    state.age >= 20 &&
    currentStage !== 'baby' &&
    existing!.careerKey !== state.career;

  if (!needsStageEvolution && !needsCareerEvolution && existing) {
    return { appearance: existing, changed: false };
  }

  const next = deriveEvolvedAppearance(state, currentStage);
  const note = buildEvolutionSummaryNote(existing, next);
  return {
    appearance: note ? { ...next, summaryNote: note } : next,
    changed: Boolean(
      !existing ||
        existing.stage !== next.stage ||
        existing.hair !== next.hair ||
        existing.faceDetail !== next.faceDetail ||
        existing.careerKey !== next.careerKey,
    ),
    note,
  };
}

/**
 * Returns the active character avatar from evolvedAppearance (or safe profile fallback).
 */
export function resolveEffectiveAvatar(state: LifeSimState): AvatarCustomization {
  const gender = resolveGenderFromState(state);
  if (state.evolvedAppearance) {
    return {
      gender,
      hair: state.evolvedAppearance.hair,
      faceDetail: state.evolvedAppearance.faceDetail,
      ...(state.evolvedAppearance.hairTone ? { hairTone: state.evolvedAppearance.hairTone } : {}),
      ...(state.evolvedAppearance.eyeStyle ? { eyeStyle: state.evolvedAppearance.eyeStyle } : {}),
    };
  }
  const stage = deriveAgeStageCore(state.age, state.bioAugmentLevel);
  if (stage === 'baby') {
    return { gender, hair: UNIFORM_BABY_HAIR, faceDetail: UNIFORM_BABY_FACE };
  }
  if (state.profile.avatar) {
    return {
      gender,
      hair: state.profile.avatar.hair,
      faceDetail: state.profile.avatar.faceDetail,
    };
  }
  const derived = deriveEvolvedAppearance(state, stage);
  return { gender, hair: derived.hair, faceDetail: derived.faceDetail };
}
