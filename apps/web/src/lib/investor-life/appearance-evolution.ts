import { deriveLifeStatusProfile, type StanceId } from './status-axes.js';
import type {
  AppearanceArchetypeId,
  AvatarCustomization,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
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

function hashEvolutionUint(seed: number, salt: number): number {
  let x = ((seed >>> 0) ^ (salt >>> 0)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function pickBySeed<T>(items: readonly T[], seed: number, salt: number): T {
  return items[hashEvolutionUint(seed, salt) % items.length]!;
}

function computeNetWorthManInternal(state: LifeSimState): number {
  return (
    state.cashMan +
    state.krStockMan +
    state.usStockMan +
    state.highRiskMan +
    (state.homeValueMan - state.mortgageDebtMan) -
    state.otherDebtMan
  );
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

const FACE_NOTE_LABELS: Readonly<Partial<Record<AvatarFaceDetailId, string>>> = {
  glasses: '둥근 안경',
  horn_glasses: '뿔테 안경',
  half_rim: '반무테 안경',
  sunglasses: '선글라스',
  bandaid: '반창고',
  hairpin: '머리핀',
  pearl_earrings: '진주 귀걸이',
  hoop_earrings: '링 귀걸이',
  mustache: '콧수염',
  beard: '턱수염',
  stubble: '거친 수염자국',
  freckles: '주근깨',
};

const HAIR_NOTE_LABELS: Readonly<Partial<Record<AvatarHairId, string>>> = {
  pomade: '포마드 머리',
  parted: '가르마 머리',
  dandy: '단정한 댄디컷',
  two_block: '투블럭 머리',
  wolf: '울프컷',
  comma: '쉼표머리',
  curly: '웨이브 머리',
  buzz: '짧은 스포츠컷',
  bob: '단발 머리',
  long: '긴 생머리',
  wavy_long: '긴 웨이브 머리',
  ponytail: '포니테일',
  half_up: '반묶음 머리',
  bun: '올림머리',
  twin_tails: '양갈래 머리',
  braid: '땋은 머리',
  pixie: '짧은 숏컷',
};

function withParticle(word: string, kind: 'iGa' | 'waGwa' | 'euroRo'): string {
  const trimmed = word.trim();
  if (!trimmed) return word;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  const jong = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : 0;
  if (kind === 'iGa') return `${word}${jong !== 0 ? '이' : '가'}`;
  if (kind === 'euroRo') return `${word}${jong !== 0 && jong !== 8 ? '으로' : '로'}`;
  return `${word}${jong !== 0 ? '과' : '와'}`;
}

function buildEvolutionSummaryNote(
  prev: EvolvedAppearanceState | undefined,
  next: EvolvedAppearanceState,
): string | undefined {
  if (next.stage === 'baby') return undefined;
  const stageChanged = !prev || prev.stage !== next.stage;
  const careerChanged = Boolean(prev && prev.careerKey !== next.careerKey);
  const faceChanged = !prev || prev.faceDetail !== next.faceDetail;
  const hairChanged = !prev || prev.hair !== next.hair;

  if (!stageChanged && !careerChanged) return undefined;

  const faceWord = faceChanged ? FACE_NOTE_LABELS[next.faceDetail] : undefined;
  const hairWord = hairChanged ? HAIR_NOTE_LABELS[next.hair] : undefined;

  if (next.stage === 'bio_longevity' && stageChanged) {
    return '초장수기에 들어서며 백은발과 바이오 튜닉 차림으로 바뀌었다.';
  }
  if (next.stage === 'senior' && stageChanged) {
    return faceWord
      ? `노년에 들어서며 은발에 ${withParticle(faceWord, 'iGa')} 자연스럽게 어우러졌다.`
      : '노년에 들어서며 은발과 함께 온화한 인상이 깊어졌다.';
  }
  if (next.stage === 'older_adult' && stageChanged) {
    return faceWord
      ? `장년에 접어들며 은은한 새치에 ${withParticle(faceWord, 'iGa')} 더해져 분위기가 깊어졌다.`
      : '장년에 접어들며 머리에 은은한 새치가 섞이기 시작했다.';
  }
  if (next.stage === 'child' && stageChanged) {
    if (faceWord === '둥근 안경') return '어린이가 되며 둥근 안경을 쓰기 시작했다.';
    if (faceWord === '반창고') return '어린이가 되며 볼에 반창고를 붙이고 뛰어다니기 시작했다.';
    if (faceWord === '머리핀') return '어린이가 되며 머리핀으로 단정하게 머리를 넘겼다.';
    return hairWord
      ? `어린이가 되며 ${withParticle(hairWord, 'euroRo')} 자랐다.`
      : '어린이가 되며 또렷한 인상이 드러나기 시작했다.';
  }
  if (next.stage === 'teen' && stageChanged) {
    if (faceWord) return `청소년기에 들어서며 ${withParticle(faceWord, 'iGa')} 돋보이는 인상이 잡혔다.`;
    return hairWord
      ? `청소년기에 들어서며 ${withParticle(hairWord, 'euroRo')} 스타일이 달라졌다.`
      : '청소년기에 들어서며 교복이 어울리는 모습으로 자랐다.';
  }
  if (next.stage === 'young_adult' && stageChanged) {
    if (faceWord) return `청년기에 들어서며 ${withParticle(faceWord, 'waGwa')} 함께 어른다운 분위기가 잡혔다.`;
    return hairWord
      ? `청년기에 들어서며 ${withParticle(hairWord, 'euroRo')} 단장했다.`
      : '청년기에 들어서며 성인다운 인상이 자리 잡았다.';
  }
  if (next.stage === 'midlife' && stageChanged) {
    if (faceWord) return `중년에 들어서며 ${withParticle(faceWord, 'iGa')} 자연스럽게 어울리게 됐다.`;
    return hairWord
      ? `중년에 들어서며 ${withParticle(hairWord, 'euroRo')} 차분해졌다.`
      : '중년에 들어서며 한결 단단한 인상이 자리 잡았다.';
  }
  if (careerChanged && (hairWord || faceWord)) {
    if (hairWord && faceWord) {
      return `일터가 바뀌며 ${withParticle(hairWord, 'waGwa')} ${withParticle(faceWord, 'euroRo')} 분위기가 달라졌다.`;
    }
    if (hairWord) {
      return `일터가 바뀌며 ${withParticle(hairWord, 'euroRo')} 분위기가 달라졌다.`;
    }
    return `일터가 바뀌며 ${withParticle(faceWord!, 'iGa')} 돋보이는 분위기로 달라졌다.`;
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

  const gender = resolveGenderFromState(state);
  const seed = state.profile.seed;
  const trait = state.profile.trait;
  const { career: cStat, literacy: lStat, happiness: hStat, health: hpStat } = state.stats;
  const flags = state.flags ?? [];
  const netWorthMan = computeNetWorthManInternal(state);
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
      hair = gender === 'male' ? pickBySeed(['dandy', 'parted'] as const, seed, 0x101) : pickBySeed(['bob', 'braid'] as const, seed, 0x101);
      faceDetail = lStat >= 38 || trait === 'number_sense' ? 'glasses' : gender === 'female' ? 'hairpin' : 'none';
    } else if (activeScore >= socialScore && activeScore >= drivenScore) {
      archetype = 'active';
      hair = gender === 'male' ? pickBySeed(['short', 'buzz'] as const, seed, 0x102) : pickBySeed(['ponytail', 'twin_tails'] as const, seed, 0x102);
      faceDetail = hpStat >= 78 || trait === 'stamina' ? 'bandaid' : 'freckles';
    } else if (socialScore >= drivenScore) {
      archetype = 'social';
      hair = gender === 'male' ? pickBySeed(['curly', 'comma'] as const, seed, 0x103) : pickBySeed(['twin_tails', 'wavy_long'] as const, seed, 0x103);
      faceDetail = gender === 'female' ? pickBySeed(['blush', 'hairpin'] as const, seed, 0x104) : 'freckles';
    } else {
      archetype = 'driven';
      hair = gender === 'male' ? pickBySeed(['short', 'two_block'] as const, seed, 0x105) : pickBySeed(['ponytail', 'bob'] as const, seed, 0x105);
      faceDetail = gender === 'male' ? 'thick_brows' : 'hairpin';
    }
  } else if (stage === 'teen') {
    const academicScore = lStat + cStat * 0.55 + (trait === 'number_sense' || trait === 'competitive' ? 10 : 0);
    const creativeScore = lStat * 0.5 + hStat * 0.5 + state.investDepth * 0.6 + (trait === 'curious' ? 14 : 0);
    const socialActiveScore = hpStat * 0.65 + hStat * 0.65 + (trait === 'stamina' || trait === 'social' ? 12 : 0);

    if (isStrained || state.profile.birthTier === 'bottom10') {
      archetype = 'strained_grit';
      hair = gender === 'male' ? pickBySeed(['buzz', 'short'] as const, seed, 0x201) : pickBySeed(['pixie', 'bob'] as const, seed, 0x201);
      faceDetail = gender === 'male' ? 'thick_brows' : 'freckles';
    } else if (academicScore >= creativeScore && academicScore >= socialActiveScore) {
      archetype = 'scholar';
      hair = gender === 'male' ? pickBySeed(['parted', 'dandy'] as const, seed, 0x202) : pickBySeed(['bob', 'long'] as const, seed, 0x202);
      faceDetail = lStat >= 48 ? 'horn_glasses' : 'glasses';
    } else if (creativeScore >= socialActiveScore) {
      archetype = 'creative';
      hair = gender === 'male' ? pickBySeed(['two_block', 'wolf'] as const, seed, 0x203) : pickBySeed(['half_up', 'wavy_long'] as const, seed, 0x203);
      faceDetail = gender === 'female' ? pickBySeed(['eyelashes', 'mole'] as const, seed, 0x204) : 'none';
    } else {
      archetype = 'active';
      hair = gender === 'male' ? pickBySeed(['comma', 'curly'] as const, seed, 0x205) : pickBySeed(['ponytail', 'braid'] as const, seed, 0x205);
      faceDetail = gender === 'female' ? pickBySeed(['blush', 'hairpin'] as const, seed, 0x206) : hpStat >= 80 ? 'bandaid' : 'freckles';
    }
  } else if (stage === 'young_adult' || stage === 'midlife') {
    const isMid = stage === 'midlife';
    const career = state.career;

    if (career === 'fulltime_trader' || stance === 'aggressive') {
      archetype = 'trader_bold';
      hair =
        gender === 'male'
          ? pickBySeed(isMid ? (['pomade', 'wolf'] as const) : (['wolf', 'comma'] as const), seed, 0x301)
          : pickBySeed(isMid ? (['wavy_long', 'pixie'] as const) : (['long', 'wavy_long'] as const), seed, 0x301);
      if (isStrained) {
        faceDetail = gender === 'male' ? 'stubble' : 'hoop_earrings';
      } else {
        faceDetail =
          netWorthMan >= 25_000 || stance === 'aggressive'
            ? 'sunglasses'
            : gender === 'male'
              ? 'beard'
              : 'hoop_earrings';
      }
    } else if (career === 'tech_it' || career === 'startup_founder') {
      archetype = 'tech_builder';
      hair =
        gender === 'male'
          ? pickBySeed(isMid ? (['dandy', 'wolf'] as const) : (['two_block', 'comma'] as const), seed, 0x302)
          : pickBySeed(isMid ? (['pixie', 'bob'] as const) : (['ponytail', 'half_up'] as const), seed, 0x302);
      if (isStrained) {
        faceDetail = gender === 'male' ? 'stubble' : 'horn_glasses';
      } else {
        faceDetail =
          lStat >= 55 || career === 'tech_it'
            ? 'horn_glasses'
            : gender === 'male'
              ? 'thick_brows'
              : 'hoop_earrings';
      }
    } else if (career === 'conglomerate' || career === 'public_servant' || career === 'professional') {
      archetype = 'corporate';
      hair =
        gender === 'male'
          ? isMid || cStat >= 64
            ? 'pomade'
            : 'parted'
          : isMid || cStat >= 64
            ? 'bun'
            : pickBySeed(['half_up', 'bob'] as const, seed, 0x303);
      if (gender === 'male') {
        faceDetail = isMid || lStat >= 62 ? 'half_rim' : lStat >= 48 ? 'glasses' : 'thick_brows';
      } else {
        faceDetail = isProsperous || isMid ? 'pearl_earrings' : lStat >= 55 ? 'glasses' : 'eyelashes';
      }
    } else if (career === 'freelancer' || (hStat >= 68 && stance !== 'real_estate')) {
      archetype = 'freelance_calm';
      hair =
        gender === 'male'
          ? pickBySeed(['curly', 'comma'] as const, seed, 0x304)
          : pickBySeed(['wavy_long', 'braid', 'long'] as const, seed, 0x304);
      faceDetail =
        gender === 'male'
          ? isMid
            ? pickBySeed(['beard', 'mustache'] as const, seed, 0x305)
            : 'freckles'
          : pickBySeed(['mole', 'blush', 'freckles'] as const, seed, 0x305);
    } else {
      archetype = isStrained ? 'strained_grit' : 'steady_worker';
      hair =
        gender === 'male'
          ? pickBySeed(isStrained ? (['short', 'buzz'] as const) : (['dandy', 'parted', 'short'] as const), seed, 0x306)
          : pickBySeed(isStrained ? (['bob', 'pixie'] as const) : (['bob', 'long', 'half_up'] as const), seed, 0x306);
      if (isStrained) {
        faceDetail = gender === 'male' ? 'stubble' : 'glasses';
      } else if (stance === 'compound' || lStat >= 56) {
        faceDetail = 'glasses';
      } else {
        faceDetail = gender === 'female' ? pickBySeed(['blush', 'eyelashes'] as const, seed, 0x307) : 'none';
      }
    }
  } else if (stage === 'older_adult') {
    if (isStrained) {
      archetype = 'strained_grit';
      hair = gender === 'male' ? pickBySeed(['short', 'buzz'] as const, seed, 0x401) : pickBySeed(['bob', 'pixie'] as const, seed, 0x401);
      faceDetail = gender === 'male' ? 'stubble' : 'glasses';
    } else if (isProsperous || status.credit >= 72) {
      archetype = 'prosperous_elder';
      hair = gender === 'male' ? pickBySeed(['pomade', 'parted'] as const, seed, 0x402) : pickBySeed(['bun', 'bob'] as const, seed, 0x402);
      faceDetail = gender === 'male' ? pickBySeed(['half_rim', 'mustache'] as const, seed, 0x403) : 'pearl_earrings';
    } else if (state.career === 'startup_founder' || state.career === 'fulltime_trader' || stance === 'aggressive') {
      archetype = 'trader_bold';
      hair = gender === 'male' ? pickBySeed(['parted', 'wolf'] as const, seed, 0x404) : pickBySeed(['pixie', 'wavy_long'] as const, seed, 0x404);
      faceDetail = gender === 'male' ? pickBySeed(['beard', 'sunglasses'] as const, seed, 0x405) : 'hoop_earrings';
    } else {
      archetype = 'steady_worker';
      hair = gender === 'male' ? pickBySeed(['dandy', 'curly'] as const, seed, 0x406) : pickBySeed(['half_up', 'braid'] as const, seed, 0x406);
      faceDetail = gender === 'male' ? pickBySeed(['glasses', 'mustache'] as const, seed, 0x407) : pickBySeed(['glasses', 'blush'] as const, seed, 0x407);
    }
  } else if (stage === 'bio_longevity') {
    archetype = 'bio_future';
    hair =
      gender === 'male'
        ? pickBySeed(['dandy', 'two_block', 'parted'] as const, seed, 0x501)
        : pickBySeed(['pixie', 'wavy_long', 'bun'] as const, seed, 0x501);
    faceDetail =
      state.bioAugmentLevel >= 2
        ? 'sunglasses'
        : gender === 'male'
          ? 'half_rim'
          : 'pearl_earrings';
  } else {
    // senior (65+)
    if (isStrained) {
      archetype = 'strained_grit';
      hair = gender === 'male' ? pickBySeed(['short', 'buzz'] as const, seed, 0x601) : pickBySeed(['bob', 'pixie'] as const, seed, 0x601);
      faceDetail = gender === 'male' ? 'stubble' : 'glasses';
    } else if (isProsperous || hStat >= 62) {
      archetype = 'prosperous_elder';
      hair = gender === 'male' ? pickBySeed(['parted', 'pomade'] as const, seed, 0x602) : pickBySeed(['bun', 'bob'] as const, seed, 0x602);
      faceDetail =
        gender === 'male'
          ? pickBySeed(['half_rim', 'beard', 'mustache'] as const, seed, 0x603)
          : pickBySeed(['pearl_earrings', 'blush'] as const, seed, 0x603);
    } else {
      archetype = 'steady_worker';
      hair = gender === 'male' ? pickBySeed(['dandy', 'curly'] as const, seed, 0x604) : pickBySeed(['bob', 'braid'] as const, seed, 0x604);
      faceDetail = gender === 'male' ? 'glasses' : 'glasses';
    }
  }

  return {
    stage,
    careerKey: state.career,
    hair,
    faceDetail,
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
