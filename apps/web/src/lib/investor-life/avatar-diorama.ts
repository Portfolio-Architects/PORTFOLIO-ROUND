import {
  createInitialEvolvedAppearance,
  deriveAgeStageCore,
  deriveEvolvedAppearance,
  resolveEffectiveAvatar,
  syncEvolvedAppearanceOnTransition,
  UNIFORM_BABY_FACE,
  UNIFORM_BABY_HAIR,
  type AppearanceTransitionResult,
} from './appearance-evolution.js';
import {
  AVATAR_FACE_DETAIL_IDS,
  AVATAR_FACE_DETAIL_OPTIONS,
  AVATAR_GENDER_IDS,
  AVATAR_GENDER_OPTIONS,
  AVATAR_HAIR_IDS,
  AVATAR_HAIR_OPTIONS,
  DEFAULT_AVATAR_CUSTOMIZATION,
  derivePartnerHair,
  deriveSeedAvatar,
  FEMALE_FACE_DETAIL_IDS,
  FEMALE_FACE_DETAIL_OPTIONS,
  FEMALE_HAIR_OPTIONS,
  FEMALE_PREFERRED_HAIR_IDS,
  getFaceDetailOptionsForGender,
  getHairOptionsForGender,
  getOppositeGender,
  hashStringSeed,
  inferGenderFromHair,
  isAvatarFaceDetailId,
  isAvatarGenderId,
  isAvatarHairId,
  MALE_FACE_DETAIL_IDS,
  MALE_FACE_DETAIL_OPTIONS,
  MALE_HAIR_OPTIONS,
  MALE_PREFERRED_HAIR_IDS,
  MAX_CUSTOM_NAME_LENGTH,
  recommendFaceDetailForGender,
  recommendHairForGender,
  sanitizeAvatarCustomization,
  sanitizeCustomCharacterName,
  type AvatarOptionMeta,
} from './avatar-catalog.js';
import {
  ALBUM_SLOT_LABELS,
  ALBUM_SLOT_ORDER,
  captureDioramaSnapshotFromState,
  COUNTRY_CAPITAL_PROFILES,
  COUNTRY_IDS,
  DEFAULT_COUNTRY_ID,
  extractFamilyPresenceFromState,
  getAlbumSlotDisplayLabel,
  getAlbumSlotForStage,
  isCountryId,
  resolveCountryId,
  resolveEpilogueAlbumSnapshots,
  selectShareCardAlbumSnapshots,
  updateLifeSnapshots,
} from './diorama-album.js';
import { getAdaptiveHousingLabel, getEraDisplayName } from './era-context.js';
import { normalizeHabitTraces } from './habit-traces.js';
import { deriveLifeStatusProfile, type StanceId } from './status-axes.js';
import type { EventAtmosphere } from './story-immersion.js';
import type {
  AppearanceArchetypeId,
  AvatarCustomization,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
  CareerId,
  CountryCapitalProfile,
  CountryId,
  DioramaAgeStage,
  DioramaAlbumSlot,
  DioramaCameraPreset,
  DioramaFxKind,
  DioramaLifeSnapshot,
  DioramaMoodKind,
  DioramaStageEraTier,
  DioramaStageLocation,
  EvolvedAppearanceState,
  HabitTraceCounts,
  HousingStatus,
  LifeAxisId,
  LifeSimState,
  MarketRegime,
  StageHoverPreview,
  StageReactionState,
} from './types.js';

export {
  ALBUM_SLOT_LABELS,
  ALBUM_SLOT_ORDER,
  AVATAR_FACE_DETAIL_IDS,
  AVATAR_FACE_DETAIL_OPTIONS,
  AVATAR_GENDER_IDS,
  AVATAR_GENDER_OPTIONS,
  AVATAR_HAIR_IDS,
  AVATAR_HAIR_OPTIONS,
  captureDioramaSnapshotFromState,
  COUNTRY_CAPITAL_PROFILES,
  COUNTRY_IDS,
  createInitialEvolvedAppearance,
  DEFAULT_AVATAR_CUSTOMIZATION,
  DEFAULT_COUNTRY_ID,
  deriveEvolvedAppearance,
  derivePartnerHair,
  deriveSeedAvatar,
  FEMALE_FACE_DETAIL_IDS,
  FEMALE_FACE_DETAIL_OPTIONS,
  FEMALE_HAIR_OPTIONS,
  FEMALE_PREFERRED_HAIR_IDS,
  getAlbumSlotDisplayLabel,
  getAlbumSlotForStage,
  getFaceDetailOptionsForGender,
  getHairOptionsForGender,
  getOppositeGender,
  hashStringSeed,
  inferGenderFromHair,
  isAvatarFaceDetailId,
  isAvatarGenderId,
  isAvatarHairId,
  isCountryId,
  MALE_FACE_DETAIL_IDS,
  MALE_FACE_DETAIL_OPTIONS,
  MALE_HAIR_OPTIONS,
  MALE_PREFERRED_HAIR_IDS,
  MAX_CUSTOM_NAME_LENGTH,
  recommendFaceDetailForGender,
  recommendHairForGender,
  resolveCountryId,
  resolveEffectiveAvatar,
  resolveEpilogueAlbumSnapshots,
  sanitizeAvatarCustomization,
  sanitizeCustomCharacterName,
  selectShareCardAlbumSnapshots,
  syncEvolvedAppearanceOnTransition,
  UNIFORM_BABY_FACE,
  UNIFORM_BABY_HAIR,
  updateLifeSnapshots,
  type AppearanceArchetypeId,
  type AppearanceTransitionResult,
  type AvatarCustomization,
  type AvatarFaceDetailId,
  type AvatarGenderId,
  type AvatarHairId,
  type AvatarOptionMeta,
  type CountryCapitalProfile,
  type CountryId,
  type DioramaAgeStage,
  type DioramaAlbumSlot,
  type DioramaCameraPreset,
  type DioramaFxKind,
  type DioramaLifeSnapshot,
  type DioramaMoodKind,
  type DioramaStageEraTier,
  type DioramaStageLocation,
  type EvolvedAppearanceState,
  type HabitTraceCounts,
  type StageHoverPreview,
  type StageReactionState,
};

export type DioramaEraWindow =
  | 'hanok_1900'
  | 'market_1945'
  | 'industrial_1956'
  | 'growth_1975'
  | 'crisis_1997'
  | 'modern_2010'
  | 'future_ai_2027'
  | 'bio_2056';

export type DioramaRoomTier =
  | 'hanok_floor'
  | 'compact_rent'
  | 'warm_home'
  | 'owned_home'
  | 'penthouse_estate'
  | 'bio_sanctuary';

export type DioramaOutfitKind =
  | 'baby_romper'
  | 'kid_hanbok'
  | 'kid_casual'
  | 'teen_classic'
  | 'teen_blazer'
  | 'trad_coat'
  | 'office_suit'
  | 'tech_hoodie'
  | 'trader_vest'
  | 'craft_apron'
  | 'senior_cardigan'
  | 'bio_tunic'
  | 'athletic_wear'
  | 'home_lounge'
  | 'date_smart';

export type DioramaWeatherKind = 'clear' | 'sunset' | 'storm';

export type DioramaFatigueLevel = 'none' | 'mild' | 'heavy';

export interface DioramaSceneSpec {
  seed: number;
  countryId: CountryId;
  avatar: AvatarCustomization;
  age: number;
  year: number;
  ageStage: DioramaAgeStage;
  ageStageLabel: string;
  eraWindow: DioramaEraWindow;
  eraDisplayName: string;
  roomTier: DioramaRoomTier;
  outfit: DioramaOutfitKind;
  mood: DioramaMoodKind;
  fatigue: DioramaFatigueLevel;
  weather: DioramaWeatherKind;
  housing: HousingStatus;
  housingLabel: string;
  career: CareerId;
  careerTitle: string;
  stanceId: StanceId;
  netWorthMan: number;
  otherDebtMan: number;
  health: number;
  happiness: number;
  careerStat: number;
  literacyStat: number;
  investDepth: number;
  bioAugmentLevel: number;
  isHealthyVibrant: boolean;
  isStrainedRoom: boolean;
  hasPartnerInHome: boolean;
  partnerGender: AvatarGenderId;
  partnerHair: AvatarHairId;
  hasYoungChild: boolean;
  childAge: number;
  hasAdultChild: boolean;
  hasLivingParent: boolean;
  hasSavingHabit: boolean;
  habitTraces: HabitTraceCounts;
  reaction?: StageReactionState | null;
  location: DioramaStageLocation;
  eraTier: DioramaStageEraTier;
  fx: DioramaFxKind;
  camera: DioramaCameraPreset;
  sceneCutKey: string;
  contextLabel?: string;
}

export interface AvatarPortraitSpec {
  avatar: AvatarCustomization;
  age: number;
  year: number;
  ageStage: DioramaAgeStage;
  outfit: DioramaOutfitKind;
  mood: DioramaMoodKind;
  fatigue?: DioramaFatigueLevel;
  bioAugmentLevel: number;
  eraWindow: DioramaEraWindow;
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

export function deriveStageEraTier(year: number): DioramaStageEraTier {
  if (year <= 1974) return 'historic';
  if (year <= 2026) return 'modern';
  return 'future';
}

export function deriveRoomTier(params: {
  year: number;
  housing: HousingStatus;
  netWorthMan: number;
  bioAugmentLevel: number;
  age: number;
}): DioramaRoomTier {
  if (params.year >= 2056 && (params.bioAugmentLevel > 0 || params.age >= 95)) {
    return 'bio_sanctuary';
  }
  if (params.year < 1962 && (params.housing === 'parents' || params.housing === 'monthly_rent')) {
    return 'hanok_floor';
  }
  if (params.housing === 'owner') {
    return params.netWorthMan >= 100_000 ? 'penthouse_estate' : 'owned_home';
  }
  if (params.netWorthMan >= 150_000 && params.age >= 25) {
    return 'penthouse_estate';
  }
  if (params.housing === 'monthly_rent') {
    return 'compact_rent';
  }
  return 'warm_home';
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

export function deriveMoodKind(params: {
  happiness: number;
  health: number;
  careerStat?: number;
  investDepth?: number;
  marketRegime?: MarketRegime;
  atmosphere?: EventAtmosphere;
  isHub?: boolean;
}): DioramaMoodKind {
  if (params.atmosphere === 'crisis' || params.marketRegime === 'crash') return 'stressed';
  if (params.health < 34) return 'tired';
  if (params.happiness < 36) return 'stressed';
  if (params.happiness >= 70 && params.health >= 52) return 'joy';
  if (params.isHub || (params.careerStat ?? 0) >= 68 || (params.investDepth ?? 0) >= 50) {
    return 'focused';
  }
  return 'calm';
}

export function deriveFatigueLevel(params: {
  health: number;
  happiness: number;
  hasBurnout?: boolean;
  otherDebtMan?: number;
  mood: DioramaMoodKind;
}): DioramaFatigueLevel {
  if (params.health < 32 || (params.hasBurnout && params.health < 50) || params.mood === 'tired') {
    return 'heavy';
  }
  if (
    params.health < 48 ||
    params.happiness < 38 ||
    params.hasBurnout ||
    (params.otherDebtMan ?? 0) >= 3500 ||
    params.mood === 'stressed'
  ) {
    return 'mild';
  }
  return 'none';
}

export function deriveWeatherKind(params: {
  age: number;
  marketRegime?: MarketRegime;
  atmosphere?: EventAtmosphere;
  isEpilogue?: boolean;
}): DioramaWeatherKind {
  if (params.atmosphere === 'crisis' || params.marketRegime === 'crash') return 'storm';
  if (params.isEpilogue || params.age >= 65) return 'sunset';
  return 'clear';
}

function computeStateNetWorthMan(state: LifeSimState): number {
  return (
    state.cashMan +
    state.krStockMan +
    state.usStockMan +
    state.highRiskMan +
    (state.homeValueMan - state.mortgageDebtMan) -
    state.otherDebtMan
  );
}

export function deriveDioramaSceneFromSnapshot(params: {
  snapshot: DioramaLifeSnapshot;
  seed: number;
  avatar?: Partial<AvatarCustomization> | null;
  contextLabel?: string;
  isEpilogue?: boolean;
}): DioramaSceneSpec {
  const { snapshot, seed, contextLabel, isEpilogue = false } = params;
  const fallbackAvatar = deriveSeedAvatar(seed);
  const avatar = sanitizeAvatarCustomization(snapshot.avatar ?? params.avatar, fallbackAvatar);
  const ageStage = deriveAgeStage(snapshot.age, snapshot.bioAugmentLevel);
  const eraWindow = deriveEraWindow(snapshot.year);
  const roomTier = deriveRoomTier({
    year: snapshot.year,
    housing: snapshot.housing,
    netWorthMan: snapshot.netWorthMan,
    bioAugmentLevel: snapshot.bioAugmentLevel,
    age: snapshot.age,
  });
  const outfit = deriveOutfitKind({
    ageStage,
    career: snapshot.career,
    year: snapshot.year,
    bioAugmentLevel: snapshot.bioAugmentLevel,
  });
  const mood = deriveMoodKind({
    happiness: snapshot.happiness,
    health: snapshot.health,
    careerStat: snapshot.careerStat,
    investDepth: snapshot.investDepth,
    marketRegime: snapshot.marketRegime,
  });
  const otherDebtMan = snapshot.otherDebtMan ?? 0;
  const hasBurnout = Boolean(snapshot.hasBurnout);
  const fatigue = deriveFatigueLevel({
    health: snapshot.health,
    happiness: snapshot.happiness,
    hasBurnout,
    otherDebtMan,
    mood,
  });
  const weather = deriveWeatherKind({
    age: snapshot.age,
    marketRegime: snapshot.marketRegime,
    isEpilogue,
  });
  const isStrainedRoom =
    snapshot.health < 42 ||
    snapshot.happiness < 36 ||
    hasBurnout ||
    otherDebtMan >= 3000 ||
    snapshot.netWorthMan < 0;
  const isHealthyVibrant =
    !isStrainedRoom && snapshot.health >= 65 && snapshot.happiness >= 55;

  return {
    seed,
    countryId: resolveCountryId(snapshot.countryId),
    avatar,
    age: snapshot.age,
    year: snapshot.year,
    ageStage,
    ageStageLabel: AGE_STAGE_LABELS[ageStage],
    eraWindow,
    eraDisplayName: getEraDisplayName(snapshot.year),
    roomTier,
    outfit,
    mood,
    fatigue,
    weather,
    housing: snapshot.housing,
    housingLabel: getAdaptiveHousingLabel(snapshot.housing, snapshot.year),
    career: snapshot.career,
    careerTitle: snapshot.careerTitle,
    stanceId: snapshot.stanceId ?? 'balanced',
    netWorthMan: snapshot.netWorthMan,
    otherDebtMan,
    health: snapshot.health,
    happiness: snapshot.happiness,
    careerStat: snapshot.careerStat,
    literacyStat: snapshot.literacyStat ?? 50,
    investDepth: snapshot.investDepth,
    bioAugmentLevel: snapshot.bioAugmentLevel,
    isHealthyVibrant,
    isStrainedRoom,
    hasPartnerInHome: snapshot.hasPartnerInHome,
    partnerGender: getOppositeGender(avatar.gender),
    partnerHair: derivePartnerHair(seed, avatar.hair, getOppositeGender(avatar.gender)),
    hasYoungChild: snapshot.hasYoungChild,
    childAge: snapshot.childAge ?? (snapshot.hasYoungChild ? 7 : 0),
    hasAdultChild: snapshot.hasAdultChild,
    hasLivingParent: snapshot.hasLivingParent,
    hasSavingHabit: snapshot.hasSavingHabit,
    habitTraces: normalizeHabitTraces(snapshot.habitTraces),
    reaction: null,
    location: 'home',
    eraTier: deriveStageEraTier(snapshot.year),
    fx: 'none',
    camera: 'wide',
    sceneCutKey: `snap-${snapshot.slot}-${snapshot.year}-${snapshot.age}`,
    contextLabel,
  };
}

export function deriveDioramaSceneFromState(
  state: LifeSimState,
  options?: {
    atmosphere?: EventAtmosphere;
    isHub?: boolean;
    isEpilogue?: boolean;
    contextLabel?: string;
    overrideYear?: number;
    overrideAge?: number;
    reaction?: StageReactionState | null;
    location?: DioramaStageLocation;
    fx?: DioramaFxKind;
    camera?: DioramaCameraPreset;
    sceneCutKey?: string;
  },
): DioramaSceneSpec {
  const age = options?.overrideAge ?? state.age;
  const year = options?.overrideYear ?? state.year;
  const avatar = resolveEffectiveAvatar(state);
  const family = extractFamilyPresenceFromState(state);
  const netWorthMan = computeStateNetWorthMan(state);
  const status = deriveLifeStatusProfile(state);
  const ageStage = deriveAgeStage(age, state.bioAugmentLevel);
  const eraWindow = deriveEraWindow(year);
  const roomTier = deriveRoomTier({
    year,
    housing: state.housing,
    netWorthMan,
    bioAugmentLevel: state.bioAugmentLevel,
    age,
  });
  const baseOutfit = deriveOutfitKind({
    ageStage,
    career: state.career,
    year,
    bioAugmentLevel: state.bioAugmentLevel,
  });
  const reaction = options?.reaction ?? null;
  const outfit: DioramaOutfitKind =
    ageStage !== 'baby' && reaction?.outfitOverride ? reaction.outfitOverride : baseOutfit;
  const baseMood = deriveMoodKind({
    happiness: state.stats.happiness,
    health: state.stats.health,
    careerStat: state.stats.career,
    investDepth: state.investDepth,
    marketRegime: state.currentMarket.regime,
    atmosphere: options?.atmosphere,
    isHub: options?.isHub,
  });
  const mood = reaction?.moodOverride ?? baseMood;
  const flags = state.flags ?? [];
  const hasBurnout = flags.includes('burnout_warning');
  const fatigue = deriveFatigueLevel({
    health: state.stats.health,
    happiness: state.stats.happiness,
    hasBurnout,
    otherDebtMan: state.otherDebtMan,
    mood,
  });
  const weather = deriveWeatherKind({
    age,
    marketRegime: state.currentMarket.regime,
    atmosphere: options?.atmosphere,
    isEpilogue: options?.isEpilogue ?? state.phase === 'ended',
  });
  const isStrainedRoom =
    state.stats.health < 42 ||
    state.stats.happiness < 36 ||
    hasBurnout ||
    state.otherDebtMan >= 3000 ||
    netWorthMan < 0;
  const isHealthyVibrant =
    !isStrainedRoom && state.stats.health >= 65 && state.stats.happiness >= 55;

  const eraTier = deriveStageEraTier(year);
  const location: DioramaStageLocation =
    ageStage === 'baby' || options?.isEpilogue
      ? 'home'
      : (options?.location ?? reaction?.location ?? 'home');
  const fx: DioramaFxKind = options?.isEpilogue
    ? 'none'
    : (options?.fx ?? reaction?.fx ?? 'none');
  const camera: DioramaCameraPreset =
    ageStage === 'baby' || options?.isEpilogue
      ? 'wide'
      : (options?.camera ?? reaction?.camera ?? 'wide');
  const sceneCutKey =
    options?.sceneCutKey ??
    (reaction?.reactionKey
      ? `${location}:${reaction.reactionKey}`
      : `${location}:${year}:${age}:${options?.isHub ? 'hub' : 'ev'}`);

  return {
    seed: state.profile.seed,
    countryId: resolveCountryId(state.profile.countryId),
    avatar,
    age,
    year,
    ageStage,
    ageStageLabel: AGE_STAGE_LABELS[ageStage],
    eraWindow,
    eraDisplayName: getEraDisplayName(year),
    roomTier,
    outfit,
    mood,
    fatigue,
    weather,
    housing: state.housing,
    housingLabel: getAdaptiveHousingLabel(state.housing, year),
    career: state.career,
    careerTitle: state.careerTitle,
    stanceId: status.stanceId,
    netWorthMan,
    otherDebtMan: state.otherDebtMan,
    health: state.stats.health,
    happiness: state.stats.happiness,
    careerStat: state.stats.career,
    literacyStat: state.stats.literacy,
    investDepth: state.investDepth,
    bioAugmentLevel: state.bioAugmentLevel,
    isHealthyVibrant,
    isStrainedRoom,
    hasPartnerInHome: family.hasPartnerInHome,
    partnerGender: getOppositeGender(avatar.gender),
    partnerHair: derivePartnerHair(
      state.profile.seed,
      avatar.hair,
      getOppositeGender(avatar.gender),
    ),
    hasYoungChild: family.hasYoungChild,
    childAge: family.childAge,
    hasAdultChild: family.hasAdultChild,
    hasLivingParent: family.hasLivingParent,
    hasSavingHabit:
      flags.includes('allowance_ledger') ||
      flags.includes('childhood_shareholder') ||
      flags.includes('pension_disciplined'),
    habitTraces: normalizeHabitTraces(state.habitTraces),
    reaction,
    location,
    eraTier,
    fx,
    camera,
    sceneCutKey,
    contextLabel: options?.contextLabel,
  };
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
