import {
  AGE_STAGE_LABELS,
  deriveAgeStage,
  deriveEraWindow,
  deriveOutfitKind,
  derivePortraitSpec,
  UNIFORM_BABY_FACE,
  UNIFORM_BABY_HAIR,
} from './avatar-birth-core.js';
import { resolveEffectiveAvatar } from './appearance-evolution.js';
import {
  derivePartnerHair,
  deriveSeedAvatar,
  getOppositeGender,
  sanitizeAvatarCustomization,
} from './avatar-catalog.js';
import { extractFamilyPresenceFromState } from './diorama-album.js';
import { resolveCountryId } from './diorama-country.js';
import { computeStateNetWorthMan, getAdaptiveHousingLabel, getEraDisplayName } from './era-context.js';
import { normalizeHabitTraces } from './habit-traces.js';
import { deriveLifeStatusProfile, type StanceId } from './status-axes.js';
import type {
  AvatarPortraitSpec,
  DioramaEraWindow,
  DioramaFatigueLevel,
  DioramaFinancialMood,
  DioramaOutfitKind,
  DioramaRoomTier,
  DioramaSceneSpec,
  DioramaWeatherKind,
  DioramaWindowRegion,
} from './diorama-types.js';
import type { EventAtmosphere } from './story-immersion.js';
import type {
  AppearanceArchetypeId,
  AvatarCustomization,
  AvatarEyeStyleId,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
  AvatarHairToneId,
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
  LifeSimState,
  MarketRegime,
  RegionId,
  StageHoverPreview,
  StageReactionState,
} from './types.js';

export {
  AGE_STAGE_LABELS,
  deriveAgeStage,
  deriveEraWindow,
  deriveOutfitKind,
  derivePortraitSpec,
  UNIFORM_BABY_FACE,
  UNIFORM_BABY_HAIR,
};
export {
  createInitialEvolvedAppearance,
  deriveEvolvedAppearance,
  resolveEffectiveAvatar,
  syncEvolvedAppearanceOnTransition,
  type AppearanceTransitionResult,
} from './appearance-evolution.js';
export {
  AVATAR_EYE_STYLE_IDS,
  AVATAR_FACE_DETAIL_IDS,
  AVATAR_FACE_DETAIL_OPTIONS,
  AVATAR_GENDER_IDS,
  AVATAR_GENDER_OPTIONS,
  AVATAR_HAIR_IDS,
  AVATAR_HAIR_OPTIONS,
  AVATAR_HAIR_TONE_IDS,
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
  isAvatarEyeStyleId,
  isAvatarFaceDetailId,
  isAvatarGenderId,
  isAvatarHairId,
  isAvatarHairToneId,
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
  AvatarEyeStyleId,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
  AvatarHairToneId,
  AvatarPortraitSpec,
  CountryCapitalProfile,
  CountryId,
  DioramaAgeStage,
  DioramaAlbumSlot,
  DioramaCameraPreset,
  DioramaEraWindow,
  DioramaFatigueLevel,
  DioramaFinancialMood,
  DioramaFxKind,
  DioramaLifeSnapshot,
  DioramaMoodKind,
  DioramaOutfitKind,
  DioramaRoomTier,
  DioramaSceneSpec,
  DioramaStageEraTier,
  DioramaStageLocation,
  DioramaWeatherKind,
  DioramaWindowRegion,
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

export function deriveStageEraTier(year: number): DioramaStageEraTier {
  if (year <= 1974) return 'historic';
  if (year <= 2026) return 'modern';
  return 'future';
}

export function deriveWindowRegion(region?: RegionId | null): DioramaWindowRegion {
  if (region === 'seoul_gangnam' || region === 'seoul_other') return 'seoul';
  if (region === 'rural_town') return 'provincial';
  if (region === 'regional_metro' || region === 'metro_suburb') return 'coastal_metro';
  return 'seoul';
}

export function deriveFinancialMood(params: {
  netWorthMan: number;
  otherDebtMan: number;
  roomTier: DioramaRoomTier;
  isStrainedRoom: boolean;
}): DioramaFinancialMood {
  if (
    params.netWorthMan <= -2500 ||
    (params.otherDebtMan >= 4500 && params.netWorthMan < 1000)
  ) {
    return 'bankruptcy_danger';
  }
  if (params.isStrainedRoom) {
    return 'strained';
  }
  if (params.roomTier === 'penthouse_estate' || params.netWorthMan >= 100_000) {
    return 'affluent';
  }
  return 'steady';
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
  region?: RegionId;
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
  const { atmosphere, isEpilogue, hasBurnout, region, ...rest } = p;
  const isStrainedRoom =
    p.health < 42 ||
    p.happiness < 36 ||
    hasBurnout ||
    p.otherDebtMan >= 3000 ||
    p.netWorthMan < 0;
  const roomTier = deriveRoomTier({
    year: p.year,
    housing: p.housing,
    netWorthMan: p.netWorthMan,
    bioAugmentLevel: p.bioAugmentLevel,
    age: p.age,
  });
  const partnerGender = getOppositeGender(p.avatar.gender);
  return {
    ...rest,
    countryId: resolveCountryId(p.countryId),
    ageStageLabel: AGE_STAGE_LABELS[p.ageStage],
    eraWindow: deriveEraWindow(p.year),
    eraDisplayName: getEraDisplayName(p.year),
    roomTier,
    fatigue: deriveFatigueLevel({
      health: p.health,
      happiness: p.happiness,
      hasBurnout,
      otherDebtMan: p.otherDebtMan,
      mood: p.mood,
    }),
    weather: deriveWeatherKind({
      age: p.age,
      year: p.year,
      marketRegime: p.marketRegime,
      atmosphere,
      isEpilogue,
    }),
    housingLabel: getAdaptiveHousingLabel(p.housing, p.year),
    isHealthyVibrant: !isStrainedRoom && p.health >= 65 && p.happiness >= 55,
    isStrainedRoom,
    windowRegion: deriveWindowRegion(region),
    financialMood: deriveFinancialMood({
      netWorthMan: p.netWorthMan,
      otherDebtMan: p.otherDebtMan,
      roomTier,
      isStrainedRoom,
    }),
    partnerGender,
    partnerHair: derivePartnerHair(p.seed, p.avatar.hair, partnerGender, p.year),
    habitTraces: normalizeHabitTraces(p.habitTraces),
    eraTier: deriveStageEraTier(p.year),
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
      marketRegime: ageStage === 'baby' ? undefined : s.marketRegime,
    }),
    marketRegime: s.marketRegime,
    isEpilogue,
    housing: s.housing,
    region: s.region,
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
    marketRegime: ageStage === 'baby' ? undefined : state.currentMarket.regime,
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
    region: state.currentRegion,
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
    ...family,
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
