import type { CareerId, HousingStatus, MarketRegime, RegionId } from './types.js';

export type AvatarGenderId = 'male' | 'female';

export type AvatarHairId =
  | 'short'
  | 'dandy'
  | 'parted'
  | 'comma'
  | 'pomade'
  | 'two_block'
  | 'curly'
  | 'wolf'
  | 'buzz'
  | 'bob'
  | 'long'
  | 'wavy_long'
  | 'ponytail'
  | 'half_up'
  | 'bun'
  | 'twin_tails'
  | 'braid'
  | 'pixie';

export type AvatarFaceDetailId =
  | 'none'
  | 'blush'
  | 'eyelashes'
  | 'pearl_earrings'
  | 'hoop_earrings'
  | 'hairpin'
  | 'glasses'
  | 'horn_glasses'
  | 'half_rim'
  | 'sunglasses'
  | 'thick_brows'
  | 'stubble'
  | 'mustache'
  | 'beard'
  | 'freckles'
  | 'mole'
  | 'bandaid';

export interface AvatarCustomization {
  gender: AvatarGenderId;
  hair: AvatarHairId;
  faceDetail: AvatarFaceDetailId;
}

export type CountryId = 'kr' | 'us' | 'jp' | 'eu' | 'em';

export interface CountryCapitalProfile {
  id: CountryId;
  label: string;
  currencyCode: string;
  currencySymbol: string;
  housingSystemTag: string;
  defaultAssetLabels: {
    cash: string;
    domesticEquity: string;
    globalEquity: string;
    highRisk: string;
  };
}

export type DioramaAgeStage =
  | 'baby'
  | 'child'
  | 'teen'
  | 'young_adult'
  | 'midlife'
  | 'older_adult'
  | 'senior'
  | 'bio_longevity';

export type AppearanceArchetypeId =
  | 'infant_start'
  | 'scholar'
  | 'active'
  | 'social'
  | 'driven'
  | 'creative'
  | 'corporate'
  | 'tech_builder'
  | 'trader_bold'
  | 'freelance_calm'
  | 'steady_worker'
  | 'strained_grit'
  | 'prosperous_elder'
  | 'bio_future';

export interface EvolvedAppearanceState {
  stage: DioramaAgeStage;
  careerKey: CareerId;
  hair: AvatarHairId;
  faceDetail: AvatarFaceDetailId;
  archetype: AppearanceArchetypeId;
  summaryNote?: string;
}

export interface HabitTraceCounts {
  studyWork: number;
  financeInvest: number;
  fitness: number;
  social: number;
  rest: number;
  home: number;
}

export type DioramaMoodKind = 'joy' | 'calm' | 'focused' | 'stressed' | 'tired';

export type DioramaActivityKind =
  | 'idle'
  | 'study_focus'
  | 'work_grind'
  | 'finance_chart'
  | 'workout'
  | 'social_date'
  | 'social_visit'
  | 'rest_tea'
  | 'home_milestone'
  | 'celebrate'
  | 'crisis_brace';

export type DioramaCharacterPose =
  | 'stand'
  | 'desk_work'
  | 'chart_check'
  | 'workout_lift'
  | 'greet'
  | 'rest_mug'
  | 'celebrate';

export type DioramaLightingMode =
  | 'default'
  | 'night_study'
  | 'morning_fresh'
  | 'warm_sunset'
  | 'screen_glow'
  | 'cozy_lamp'
  | 'storm_dim';

export type DioramaBubbleIcon =
  | 'none'
  | 'bulb'
  | 'chart'
  | 'heart'
  | 'sweat'
  | 'tea'
  | 'sparkle'
  | 'key'
  | 'music';

export type DioramaVisitorRole =
  | 'none'
  | 'partner_date'
  | 'friend'
  | 'mentor'
  | 'mother'
  | 'father'
  | 'adult_child';

export type DioramaOutfitOverride = 'athletic_wear' | 'home_lounge' | 'date_smart';

export type DioramaStageLocation =
  | 'home'
  | 'school'
  | 'office'
  | 'market_floor'
  | 'cafe_street'
  | 'park_gym'
  | 'clinic'
  | 'airport'
  | 'contract_office'
  | 'banquet'
  | 'bio_lab';

export type DioramaStageEraTier = 'historic' | 'modern' | 'future';

export type DioramaFxKind =
  | 'none'
  | 'chart_surge'
  | 'chart_crash'
  | 'confetti_burst'
  | 'heart_bloom'
  | 'music_notes'
  | 'key_gleam'
  | 'storm_flash'
  | 'focus_sparks'
  | 'steam_calm'
  | 'bio_pulse';

export type DioramaCameraPreset =
  | 'wide'
  | 'focus_hero'
  | 'focus_desk'
  | 'celebrate_push'
  | 'crisis_jolt';

export interface StageHoverPreview {
  actionId: string;
  location: DioramaStageLocation;
  lighting: DioramaLightingMode;
}

export interface StageReactionState {
  reactionKey: string;
  activity: DioramaActivityKind;
  pose: DioramaCharacterPose;
  characterXOffset: number;
  outfitOverride?: DioramaOutfitOverride;
  lighting: DioramaLightingMode;
  visitor: DioramaVisitorRole;
  bubbleIcon: DioramaBubbleIcon;
  moodOverride?: DioramaMoodKind;
  summaryTitle: string;
  summaryDetail: string;
  tone: 'positive' | 'negative' | 'neutral';
  location?: DioramaStageLocation;
  fx?: DioramaFxKind;
  camera?: DioramaCameraPreset;
  triggerSeq?: number;
}

export type DioramaAlbumSlot =
  | 'baby'
  | 'child'
  | 'teen'
  | 'young_adult'
  | 'midlife'
  | 'older_adult'
  | 'senior';

export interface DioramaLifeSnapshot {
  slot: DioramaAlbumSlot;
  age: number;
  year: number;
  countryId?: CountryId;
  avatar?: AvatarCustomization;
  career: CareerId;
  careerTitle: string;
  housing: HousingStatus;
  region: RegionId;
  netWorthMan: number;
  otherDebtMan?: number;
  health: number;
  happiness: number;
  careerStat: number;
  literacyStat?: number;
  investDepth: number;
  bioAugmentLevel: number;
  marketRegime: MarketRegime;
  stanceId?: 'saver' | 'balanced' | 'compound' | 'real_estate' | 'aggressive';
  hasBurnout?: boolean;
  hasPartnerInHome: boolean;
  hasYoungChild: boolean;
  childAge?: number;
  hasAdultChild: boolean;
  hasLivingParent: boolean;
  hasSavingHabit: boolean;
  habitTraces?: HabitTraceCounts;
}
