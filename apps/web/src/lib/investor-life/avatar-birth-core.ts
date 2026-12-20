import { deriveSeedAvatar, sanitizeAvatarCustomization } from './avatar-catalog.js';
import { hashBirthUint } from './birth-backdrop.js';
import type {
  AvatarPortraitSpec,
  DioramaEraWindow,
  DioramaFatigueLevel,
  DioramaOutfitKind,
} from './diorama-types.js';
import type {
  AvatarCustomization,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
  CareerId,
  DioramaAgeStage,
  DioramaMoodKind,
  LifeAxisId,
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

export function deriveAgeStage(age: number, bioAugmentLevel = 0): DioramaAgeStage {
  return deriveAgeStageCore(age, bioAugmentLevel);
}

export const AGE_STAGE_LABELS: Readonly<Record<DioramaAgeStage, string>> = {
  baby: '아기',
  child: '어린이',
  teen: '청소년',
  young_adult: '청년',
  midlife: '중년',
  older_adult: '장년',
  senior: '노년',
  bio_longevity: '초장수',
};

export function resolveGenderFromState(state: LifeSimState): AvatarGenderId {
  if (state.profile.avatar?.gender === 'male' || state.profile.avatar?.gender === 'female') {
    return state.profile.avatar.gender;
  }
  return hashBirthUint(state.profile.seed, 0x31d9) % 2 === 0 ? 'male' : 'female';
}

export function resolveStoredAvatarFromState(state: LifeSimState): AvatarCustomization {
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
  const seeded = deriveSeedAvatar(state.profile.seed);
  return { gender, hair: seeded.hair, faceDetail: seeded.faceDetail };
}

export function deriveEraWindow(year: number): DioramaEraWindow {
  if (year <= 1944) return 'hanok_1900';
  if (year <= 1955) return 'market_1945';
  if (year <= 1974) return 'industrial_1956';
  if (year <= 1996) return 'growth_1975';
  if (year <= 2009) return 'crisis_1997';
  if (year <= 2026) return 'modern_2010';
  if (year <= 2055) return 'future_ai_2027';
  return 'bio_2056';
}

export function deriveOutfitKind(params: {
  ageStage: DioramaAgeStage;
  career: CareerId;
  year: number;
  bioAugmentLevel: number;
}): DioramaOutfitKind {
  const { ageStage, career, year, bioAugmentLevel } = params;
  if (ageStage === 'baby') return 'baby_romper';
  if (ageStage === 'child') return year < 1956 ? 'kid_hanbok' : 'kid_casual';
  if (ageStage === 'teen') return year < 1983 ? 'teen_classic' : 'teen_blazer';
  if (ageStage === 'bio_longevity' || (bioAugmentLevel > 0 && year >= 2056)) return 'bio_tunic';
  if (ageStage === 'senior' || career === 'retired') return 'senior_cardigan';
  if (year < 1956) return 'trad_coat';

  switch (career) {
    case 'tech_it':
    case 'startup_founder':
      return 'tech_hoodie';
    case 'fulltime_trader':
      return 'trader_vest';
    case 'freelancer':
      return 'craft_apron';
    case 'student':
      return year < 1983 ? 'teen_classic' : 'teen_blazer';
    case 'infant':
      return 'baby_romper';
    case 'conglomerate':
    case 'sme_office':
    case 'public_servant':
    case 'professional':
    default:
      return 'office_suit';
  }
}

export function derivePortraitSpec(params: {
  avatar: AvatarCustomization;
  age: number;
  year: number;
  career?: CareerId;
  bioAugmentLevel?: number;
  mood?: DioramaMoodKind;
  fatigue?: DioramaFatigueLevel;
  lifeAxis?: LifeAxisId;
}): AvatarPortraitSpec {
  const bio = params.bioAugmentLevel ?? 0;
  const ageStage = deriveAgeStage(params.age, bio);
  const inferredCareer: CareerId =
    params.career ??
    (params.age <= 4
      ? 'infant'
      : params.age <= 19
        ? 'student'
        : params.age >= 65
          ? 'retired'
          : params.lifeAxis === 'entrepreneur_builder'
            ? 'startup_founder'
            : params.lifeAxis === 'compound_investor'
              ? 'fulltime_trader'
              : 'conglomerate');
  const outfit = deriveOutfitKind({
    ageStage,
    career: inferredCareer,
    year: params.year,
    bioAugmentLevel: bio,
  });
  return {
    avatar: sanitizeAvatarCustomization(params.avatar),
    age: params.age,
    year: params.year,
    ageStage,
    outfit,
    mood: params.mood ?? (params.age >= 60 ? 'joy' : 'calm'),
    fatigue: params.fatigue ?? 'none',
    bioAugmentLevel: bio,
    eraWindow: deriveEraWindow(params.year),
  };
}
