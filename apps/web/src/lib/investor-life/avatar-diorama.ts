import { deriveAgeStageCore, resolveEffectiveAvatar } from './appearance-evolution.js';
import {
  derivePartnerHair,
  deriveSeedAvatar,
  getOppositeGender,
  sanitizeAvatarCustomization,
} from './avatar-catalog.js';
import { extractFamilyPresenceFromState, resolveCountryId } from './diorama-album.js';
import { getAdaptiveHousingLabel, getEraDisplayName } from './era-context.js';
import { normalizeHabitTraces } from './habit-traces.js';
import { deriveLifeStatusProfile, type StanceId } from './status-axes.js';
import type {
  AvatarPortraitSpec,
  DioramaEraWindow,
  DioramaFatigueLevel,
  DioramaOutfitKind,
  DioramaRoomTier,
  DioramaSceneSpec,
  DioramaWeatherKind,
} from './diorama-types.js';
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
  createInitialEvolvedAppearance,
  deriveEvolvedAppearance,
  resolveEffectiveAvatar,
  syncEvolvedAppearanceOnTransition,
  UNIFORM_BABY_FACE,
  UNIFORM_BABY_HAIR,
  type AppearanceTransitionResult,
} from './appearance-evolution.js';
export {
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
export {
  ALBUM_SLOT_LABELS,
  ALBUM_SLOT_ORDER,
  captureDioramaSnapshotFromState,
  COUNTRY_CAPITAL_PROFILES,
  COUNTRY_IDS,
  DEFAULT_COUNTRY_ID,
  getAlbumSlotDisplayLabel,
  getAlbumSlotForStage,
  isCountryId,
  resolveCountryId,
  resolveEpilogueAlbumSnapshots,
  selectShareCardAlbumSnapshots,
  updateLifeSnapshots,
} from './diorama-album.js';
export type {
  AppearanceArchetypeId,
  AvatarCustomization,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
  AvatarPortraitSpec,
  CountryCapitalProfile,
  CountryId,
  DioramaAgeStage,
  DioramaAlbumSlot,
  DioramaCameraPreset,
  DioramaEraWindow,
  DioramaFatigueLevel,
  DioramaFxKind,
  DioramaLifeSnapshot,
  DioramaMoodKind,
  DioramaOutfitKind,
  DioramaRoomTier,
  DioramaSceneSpec,
  DioramaStageEraTier,
  DioramaStageLocation,
  DioramaWeatherKind,
  EvolvedAppearanceState,
  HabitTraceCounts,
  StageHoverPreview,
  StageReactionState,
};

export function isKoreanWarYear(year: number): boolean {
  return year >= 1950 && year <= 1953;
}

export function isHistoricUpheavalYear(year: number, marketRegime?: MarketRegime): boolean {
  if (isKoreanWarYear(year)) return true;
  if (year >= 1975) return false;
  return (
    marketRegime === 'crash' ||
    marketRegime === 'rate_shock' ||
    year === 1904 ||
    year === 1905 ||
    year === 1910 ||
    (year >= 1939 && year <= 1945)
  );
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
  if (params.year < 1956 || (params.year < 1962 && (params.housing === 'parents' || params.housing === 'monthly_rent'))) {
    return 'hanok_floor';
  }
  if (params.housing === 'owner') {
    return params.year >= 1975 && params.netWorthMan >= 100_000 ? 'penthouse_estate' : 'owned_home';
  }
  if (params.year >= 1975 && params.netWorthMan >= 150_000 && params.age >= 25) {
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
  year?: number;
  marketRegime?: MarketRegime;
  atmosphere?: EventAtmosphere;
  isEpilogue?: boolean;
}): DioramaWeatherKind {
  if (params.year !== undefined && isKoreanWarYear(params.year)) {
    return params.atmosphere === 'crisis' || params.marketRegime === 'crash' ? 'storm' : 'wartime';
  }
  if (params.atmosphere === 'crisis' || params.marketRegime === 'crash') return 'storm';
  if (params.isEpilogue || params.age >= 65) return 'sunset';
  if (params.year !== undefined && isHistoricUpheavalYear(params.year, params.marketRegime)) {
    return 'overcast';
  }
  return 'clear';
}

function sanitizePreStockFx(fx: DioramaFxKind, year: number): DioramaFxKind {
  if (year >= 1975) return fx;
  if (fx === 'chart_surge') return 'focus_sparks';
  if (fx === 'chart_crash') return 'storm_flash';
  return fx;
}

function sanitizePreStockReaction(
  reaction: StageReactionState | null,
  year: number,
): StageReactionState | null {
  if (!reaction || year >= 1975) return reaction;
  const pose = reaction.pose === 'chart_check' ? 'desk_work' : reaction.pose;
  const bubbleIcon = reaction.bubbleIcon === 'chart' ? 'sparkle' : reaction.bubbleIcon;
  const lighting = reaction.lighting === 'screen_glow' ? 'cozy_lamp' : reaction.lighting;
  const activity = reaction.activity === 'finance_chart' ? 'study_focus' : reaction.activity;
  const fx = reaction.fx ? sanitizePreStockFx(reaction.fx, year) : reaction.fx;
  if (
    pose === reaction.pose &&
    bubbleIcon === reaction.bubbleIcon &&
    lighting === reaction.lighting &&
    activity === reaction.activity &&
    fx === reaction.fx
  ) {
    return reaction;
  }
  return { ...reaction, activity, pose, bubbleIcon, lighting, fx };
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

function assembleDioramaSceneSpec(p: {
  seed: number;
  countryId?: CountryId;
  avatar: AvatarCustomization;
  age: number;
  year: number;
  ageStage: DioramaAgeStage;
  outfit: DioramaOutfitKind;
  mood: DioramaMoodKind;
  marketRegime: MarketRegime;
  atmosphere?: EventAtmosphere;
  isEpilogue: boolean;
  housing: HousingStatus;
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
  hasBurnout: boolean;
  hasPartnerInHome: boolean;
  hasYoungChild: boolean;
  childAge: number;
  hasAdultChild: boolean;
  hasLivingParent: boolean;
  hasSavingHabit: boolean;
  habitTraces?: Partial<HabitTraceCounts> | null;
  reaction: StageReactionState | null;
  location: DioramaStageLocation;
  fx: DioramaFxKind;
  camera: DioramaCameraPreset;
  sceneCutKey: string;
  contextLabel?: string;
}): DioramaSceneSpec {
  const isStrainedRoom =
    p.health < 42 ||
    p.happiness < 36 ||
    p.hasBurnout ||
    p.otherDebtMan >= 3000 ||
    p.netWorthMan < 0;
  const partnerGender = getOppositeGender(p.avatar.gender);
  return {
    seed: p.seed,
    countryId: resolveCountryId(p.countryId),
    avatar: p.avatar,
    age: p.age,
    year: p.year,
    ageStage: p.ageStage,
    ageStageLabel: AGE_STAGE_LABELS[p.ageStage],
    eraWindow: deriveEraWindow(p.year),
    eraDisplayName: getEraDisplayName(p.year),
    roomTier: deriveRoomTier({
      year: p.year,
      housing: p.housing,
      netWorthMan: p.netWorthMan,
      bioAugmentLevel: p.bioAugmentLevel,
      age: p.age,
    }),
    outfit: p.outfit,
    mood: p.mood,
    fatigue: deriveFatigueLevel({
      health: p.health,
      happiness: p.happiness,
      hasBurnout: p.hasBurnout,
      otherDebtMan: p.otherDebtMan,
      mood: p.mood,
    }),
    weather: deriveWeatherKind({
      age: p.age,
      year: p.year,
      marketRegime: p.marketRegime,
      atmosphere: p.atmosphere,
      isEpilogue: p.isEpilogue,
    }),
    marketRegime: p.marketRegime,
    housing: p.housing,
    housingLabel: getAdaptiveHousingLabel(p.housing, p.year),
    career: p.career,
    careerTitle: p.careerTitle,
    stanceId: p.stanceId,
    netWorthMan: p.netWorthMan,
    otherDebtMan: p.otherDebtMan,
    health: p.health,
    happiness: p.happiness,
    careerStat: p.careerStat,
    literacyStat: p.literacyStat,
    investDepth: p.investDepth,
    bioAugmentLevel: p.bioAugmentLevel,
    isHealthyVibrant: !isStrainedRoom && p.health >= 65 && p.happiness >= 55,
    isStrainedRoom,
    hasPartnerInHome: p.hasPartnerInHome,
    partnerGender,
    partnerHair: derivePartnerHair(p.seed, p.avatar.hair, partnerGender),
    hasYoungChild: p.hasYoungChild,
    childAge: p.childAge,
    hasAdultChild: p.hasAdultChild,
    hasLivingParent: p.hasLivingParent,
    hasSavingHabit: p.hasSavingHabit,
    habitTraces: normalizeHabitTraces(p.habitTraces),
    reaction: p.reaction,
    location: p.location,
    eraTier: deriveStageEraTier(p.year),
    fx: p.fx,
    camera: p.camera,
    sceneCutKey: p.sceneCutKey,
    contextLabel: p.contextLabel,
  };
}

export function deriveDioramaSceneFromSnapshot(params: {
  snapshot: DioramaLifeSnapshot;
  seed: number;
  avatar?: Partial<AvatarCustomization> | null;
  contextLabel?: string;
  isEpilogue?: boolean;
}): DioramaSceneSpec {
  const { snapshot: s, seed, contextLabel, isEpilogue = false } = params;
  const avatar = sanitizeAvatarCustomization(s.avatar ?? params.avatar, deriveSeedAvatar(seed));
  const ageStage = deriveAgeStage(s.age, s.bioAugmentLevel);
  return assembleDioramaSceneSpec({
    seed,
    countryId: s.countryId,
    avatar,
    age: s.age,
    year: s.year,
    ageStage,
    outfit: deriveOutfitKind({ ageStage, career: s.career, year: s.year, bioAugmentLevel: s.bioAugmentLevel }),
    mood: deriveMoodKind({
      happiness: s.happiness,
      health: s.health,
      careerStat: s.careerStat,
      investDepth: s.investDepth,
      marketRegime: s.marketRegime,
    }),
    marketRegime: s.marketRegime,
    isEpilogue,
    housing: s.housing,
    career: s.career,
    careerTitle: s.careerTitle,
    stanceId: s.stanceId ?? 'balanced',
    netWorthMan: s.netWorthMan,
    otherDebtMan: s.otherDebtMan ?? 0,
    health: s.health,
    happiness: s.happiness,
    careerStat: s.careerStat,
    literacyStat: s.literacyStat ?? 50,
    investDepth: s.investDepth,
    bioAugmentLevel: s.bioAugmentLevel,
    hasBurnout: Boolean(s.hasBurnout),
    hasPartnerInHome: s.hasPartnerInHome,
    hasYoungChild: s.hasYoungChild,
    childAge: s.childAge ?? (s.hasYoungChild ? 7 : 0),
    hasAdultChild: s.hasAdultChild,
    hasLivingParent: s.hasLivingParent,
    hasSavingHabit: s.hasSavingHabit,
    habitTraces: s.habitTraces,
    reaction: null,
    location: 'home',
    fx: 'none',
    camera: 'wide',
    sceneCutKey: `snap-${s.slot}-${s.year}-${s.age}`,
    contextLabel,
  });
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
  const ageStage = deriveAgeStage(age, state.bioAugmentLevel);
  const baseOutfit = deriveOutfitKind({
    ageStage,
    career: state.career,
    year,
    bioAugmentLevel: state.bioAugmentLevel,
  });
  const reaction = sanitizePreStockReaction(options?.reaction ?? null, year);
  const baseMood = deriveMoodKind({
    happiness: state.stats.happiness,
    health: state.stats.health,
    careerStat: state.stats.career,
    investDepth: state.investDepth,
    marketRegime: state.currentMarket.regime,
    atmosphere: options?.atmosphere,
    isHub: options?.isHub,
  });
  const flags = state.flags ?? [];
  const family = extractFamilyPresenceFromState(state);
  const location: DioramaStageLocation =
    ageStage === 'baby' || options?.isEpilogue
      ? 'home'
      : (options?.location ?? reaction?.location ?? 'home');
  const rawFx: DioramaFxKind = options?.isEpilogue
    ? 'none'
    : (options?.fx ?? reaction?.fx ?? 'none');
  const camera: DioramaCameraPreset =
    ageStage === 'baby' || options?.isEpilogue
      ? 'wide'
      : (options?.camera ?? reaction?.camera ?? 'wide');
  return assembleDioramaSceneSpec({
    seed: state.profile.seed,
    countryId: state.profile.countryId,
    avatar: resolveEffectiveAvatar(state),
    age,
    year,
    ageStage,
    outfit: ageStage !== 'baby' && reaction?.outfitOverride ? reaction.outfitOverride : baseOutfit,
    mood: reaction?.moodOverride ?? baseMood,
    marketRegime: state.currentMarket.regime,
    atmosphere: options?.atmosphere,
    isEpilogue: options?.isEpilogue ?? state.phase === 'ended',
    housing: state.housing,
    career: state.career,
    careerTitle: state.careerTitle,
    stanceId: deriveLifeStatusProfile(state).stanceId,
    netWorthMan: computeStateNetWorthMan(state),
    otherDebtMan: state.otherDebtMan,
    health: state.stats.health,
    happiness: state.stats.happiness,
    careerStat: state.stats.career,
    literacyStat: state.stats.literacy,
    investDepth: state.investDepth,
    bioAugmentLevel: state.bioAugmentLevel,
    hasBurnout: flags.includes('burnout_warning'),
    hasPartnerInHome: family.hasPartnerInHome,
    hasYoungChild: family.hasYoungChild,
    childAge: family.childAge,
    hasAdultChild: family.hasAdultChild,
    hasLivingParent: family.hasLivingParent,
    hasSavingHabit:
      flags.includes('allowance_ledger') ||
      flags.includes('childhood_shareholder') ||
      flags.includes('pension_disciplined'),
    habitTraces: state.habitTraces,
    reaction,
    location,
    fx: sanitizePreStockFx(rawFx, year),
    camera,
    sceneCutKey:
      options?.sceneCutKey ??
      (reaction?.reactionKey
        ? `${location}:${reaction.reactionKey}`
        : `${location}:${year}:${age}:${options?.isHub ? 'hub' : 'ev'}`),
    contextLabel: options?.contextLabel,
  });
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
