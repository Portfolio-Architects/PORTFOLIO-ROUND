import type { EventAtmosphere } from './story-immersion.js';
import type {
  DioramaCameraPreset,
  DioramaFxKind,
  DioramaLightingMode,
  DioramaStageLocation,
  LifeEventDefinition,
  LifeSimState,
  StageHoverPreview,
  StageReactionState,
} from './types.js';

export const EXTERNAL_STAGE_LOCATION_IDS: readonly Exclude<DioramaStageLocation, 'home'>[] = [
  'school',
  'office',
  'market_floor',
  'cafe_street',
  'park_gym',
  'clinic',
  'airport',
  'contract_office',
  'banquet',
  'bio_lab',
] as const;

export const STAGE_LOCATION_IDS: readonly DioramaStageLocation[] = [
  'home',
  ...EXTERNAL_STAGE_LOCATION_IDS,
] as const;

export const STAGE_LOCATION_ARIA_LABELS: Readonly<Record<DioramaStageLocation, string>> = {
  home: '집 안 무대',
  school: '교실 무대',
  office: '사무실 무대',
  market_floor: '증권 객장 무대',
  cafe_street: '카페 거리 무대',
  park_gym: '공원 운동장 무대',
  clinic: '클리닉 무대',
  airport: '출국장 무대',
  contract_office: '계약 상담실 무대',
  banquet: '연회장 무대',
  bio_lab: '바이오 연구실 무대',
};

function matchesAny(id: string, keywords: readonly string[]): boolean {
  for (let i = 0; i < keywords.length; i += 1) {
    if (id.includes(keywords[i]!)) return true;
  }
  return false;
}

const EVENT_LOCATION_OVERRIDES: Readonly<Record<string, DioramaStageLocation>> = {
  youth_9_curiosity_hobby: 'home',
  youth_10_19_fallback_mentor: 'home',
  youth_12_rural_gap: 'school',
  youth_14_imf_parents_shock: 'home',
  youth_14_gfc_family_tight: 'home',
  youth_15_family_moving_talk: 'home',
  youth_17_gangnam_burnout: 'school',
  youth_allowance_inflation: 'cafe_street',
  youth_genz_crypto_buzz: 'school',
  hist_youth_13_market_errand: 'cafe_street',
  hist_1962_five_year_plan: 'market_floor',
  career_33_startup_death_valley: 'office',
  career_40_ai_automation_shift: 'office',
  career_47_company_stock_grant: 'office',
  career_general_network_dinner: 'banquet',
  future_ai_work_shift: 'office',
  crisis_future_ai_shock_step2: 'office',
  cyber_century_second_career: 'office',
  cyber_neural_market: 'market_floor',
  future_space_energy_invest: 'market_floor',
  cyber_generation_gap: 'home',
  life_45_health_insurance_check: 'clinic',
  life_general_dental_appliance: 'clinic',
  life_general_annual_summer_break: 'airport',
  life_general_season_trip_parents: 'park_gym',
  life_general_book_club_network: 'cafe_street',
  life_general_annual_spring_reset: 'banquet',
  senior_72_grandchild_gift: 'home',
};

const HOME_EXACT_KEYWORDS = [
  'opening_',
  'childbirth',
  'home_repair',
  'spouse_money_clash',
  'parents_support',
  'family_quality_time',
  'single_midlife',
  'arc_family_',
  'memory_book',
  'quiet_autumn',
  'longevity_budget',
  'charity_legacy',
  'allowance',
  'new_year_money',
  'family_finance',
  'picture_book',
  'climate_housing',
  'wartime_ration',
  'korean_war',
  'era_hardship',
] as const;

const BIO_LAB_KEYWORDS = [
  'bio',
  'cyber',
  'humanoid',
  'digital_health',
] as const;

const CLINIC_KEYWORDS = [
  'hospital',
  'surgery',
  'burnout',
  'acute_illness',
  'accident',
  'exhaustion',
  'caregiver',
  'medical',
  'clinic',
  'seasonal_health',
  'health_warning',
] as const;

const AIRPORT_KEYWORDS = [
  'global',
  'overseas',
  'expat',
  'visa',
  'travel',
  'abroad',
  'nomad',
] as const;

const BANQUET_KEYWORDS = [
  'marriage',
  'wedding',
  'remarriage',
  'reunion',
  'retirement_crossroad',
  'coming_of_age',
] as const;

const SCHOOL_KEYWORDS = [
  'school',
  'academy',
  'univ',
  'campus',
  'study',
  'exam',
  'mba',
  'cert',
  'econ_club',
  'online_class',
  'tuition',
  'scholarship',
  'radio_books',
  'apprentice_or_study',
  'child_education',
] as const;

const CONTRACT_KEYWORDS = [
  'realestate',
  'real_estate',
  'home_seoul',
  'home_suburb',
  'home_regional',
  'home_gangnam',
  'home_rent',
  'yeonkkeul',
  'property_tax',
  'mortgage',
  'jeonse',
  'rent_hike',
  'housing_downsize',
  'land_survey',
  'land_reform',
  'liberation_property',
  'bankruptcy',
  'rehab',
  'divorce',
  'estate_will',
  'scam',
  'phishing',
  'capital_gains_tax',
  'national_pension',
] as const;

const MARKET_KEYWORDS = [
  'market_',
  'stock',
  'crypto',
  'ipo',
  'margin',
  'dividend',
  'etf',
  'fund',
  'leverage',
  'fomo',
  'boxpi',
  'three_lows',
  'imf',
  'dotcom',
  'gfc',
  'covid',
  'rate_shock',
  'ai_rally',
  'trader',
  'currency',
  'gold',
  'trade',
  'depression',
  'sequence_risk',
  'simplify_assets',
  'high_deposit_rate',
  'mock_investing',
] as const;

const CAFE_KEYWORDS = [
  'dating',
  'friend',
  'mom_cafe',
  'hobby',
  'luxury',
  'snack',
  'neighborhood_',
  'errand',
  'car_choice',
  'resell',
  'part_time',
  'side_hustle',
  'arc_side_',
  'trend_temptation',
  'suburb_commute',
] as const;

const PARK_KEYWORDS = [
  'exercise',
  'playground',
  'stamina',
  'park',
  'fitness',
  'outdoor',
  'rural',
  'hometown',
  'farm',
  'march_first',
] as const;

const OFFICE_KEYWORDS = [
  'career_',
  'startup',
  'corporate',
  'salary',
  'bonus',
  'headhunter',
  'esop',
  'overtime',
  'layoff',
  'manager',
  'public_servant',
  'open_office',
  'executive',
  'factory',
  'guild',
  'five_year_plan',
  'second_job',
  'industrial_dream',
] as const;

export function deriveStageLocationForEvent(
  event: Pick<LifeEventDefinition, 'id' | 'category'> | null | undefined,
  state: Pick<LifeSimState, 'age' | 'year'>,
): DioramaStageLocation {
  if (!event || state.age <= 4) return 'home';
  const id = event.id;
  const override = EVENT_LOCATION_OVERRIDES[id];
  if (override) return override;
  if (matchesAny(id, HOME_EXACT_KEYWORDS)) return 'home';
  if (matchesAny(id, BIO_LAB_KEYWORDS)) return 'bio_lab';
  if (matchesAny(id, CLINIC_KEYWORDS)) return 'clinic';
  if (matchesAny(id, AIRPORT_KEYWORDS)) return 'airport';
  if (matchesAny(id, BANQUET_KEYWORDS)) return 'banquet';
  if (matchesAny(id, SCHOOL_KEYWORDS)) return 'school';
  if (matchesAny(id, CONTRACT_KEYWORDS)) return 'contract_office';
  if (matchesAny(id, MARKET_KEYWORDS)) return 'market_floor';
  if (matchesAny(id, CAFE_KEYWORDS)) return 'cafe_street';
  if (matchesAny(id, PARK_KEYWORDS)) return 'park_gym';
  if (matchesAny(id, OFFICE_KEYWORDS)) return 'office';

  if (event.category === 'market') return 'market_floor';
  if (event.category === 'career') return 'office';
  if (event.category === 'youth') return state.age >= 7 ? 'school' : 'home';
  return 'home';
}

const DESK_EQUIPPED_VENUES: ReadonlySet<DioramaStageLocation> = new Set([
  'home',
  'school',
  'office',
  'market_floor',
  'contract_office',
  'bio_lab',
]);

/**
 * Reconciles the currently displayed narrative event's venue & atmosphere with any
 * prior choice reaction so crisis/milestone entries are never corrupted by stale
 * cross-event reactions and desk poses never float in non-desk external venues.
 */
export function resolveEventEntryStageParams(params: {
  eventLocation: DioramaStageLocation;
  atmosphere: EventAtmosphere;
  stageReaction: StageReactionState | null;
}): {
  reaction: StageReactionState | null;
  fx: DioramaFxKind;
  camera: DioramaCameraPreset;
} {
  const { eventLocation, atmosphere, stageReaction } = params;
  const isFromPriorEvent = Boolean(stageReaction?.reactionKey.startsWith('ev-'));

  if (!stageReaction) {
    if (atmosphere === 'crisis') {
      return {
        reaction: null,
        fx: eventLocation === 'market_floor' ? 'chart_crash' : 'storm_flash',
        camera: 'crisis_jolt',
      };
    }
    if (atmosphere === 'milestone') {
      return { reaction: null, fx: 'none', camera: 'celebrate_push' };
    }
    return { reaction: null, fx: 'none', camera: 'wide' };
  }

  if (isFromPriorEvent) {
    if (atmosphere === 'crisis') {
      return {
        reaction: null,
        fx: eventLocation === 'market_floor' ? 'chart_crash' : 'storm_flash',
        camera: 'crisis_jolt',
      };
    }
    if (atmosphere === 'milestone' && stageReaction.tone === 'negative') {
      return { reaction: null, fx: 'none', camera: 'celebrate_push' };
    }
    if (
      stageReaction.location !== eventLocation &&
      stageReaction.pose === 'desk_work' &&
      !DESK_EQUIPPED_VENUES.has(eventLocation)
    ) {
      const adapted: StageReactionState = {
        ...stageReaction,
        pose: stageReaction.tone === 'negative' ? 'stand' : 'celebrate',
        characterXOffset: 0,
        lighting: stageReaction.tone === 'negative' ? 'storm_dim' : 'morning_fresh',
      };
      return {
        reaction: adapted,
        fx: adapted.fx ?? 'none',
        camera: adapted.camera ?? 'wide',
      };
    }
  }

  return {
    reaction: stageReaction,
    fx: stageReaction.fx ?? 'none',
    camera: stageReaction.camera ?? 'wide',
  };
}

export function deriveStageLocationForHubAction(
  actionId: string,
  state: Pick<LifeSimState, 'career' | 'year'>,
): DioramaStageLocation {
  switch (actionId) {
    case 'career_work_hard':
      if (state.career === 'student' || state.career === 'infant') return 'school';
      if (state.career === 'retired') return 'cafe_street';
      return 'office';
    case 'growth_skill_cert':
      return 'school';
    case 'career_first_job':
    case 'career_negotiate_raise':
    case 'career_pivot_corporate':
    case 'career_pivot_independent':
    case 'growth_open_arc':
      return 'office';
    case 'career_side_hustle':
    case 'growth_study_finance':
    case 'growth_bold_bet':
      return 'market_floor';
    case 'assets_repay_debt':
    case 'assets_pension_plan':
    case 'assets_buy_home':
    case 'assets_sell_home':
    case 'assets_upgrade_jeonse':
    case 'assets_reverse_mortgage':
      return 'contract_office';
    case 'growth_exercise_health':
      return 'park_gym';
    case 'growth_bio_clinic':
      return state.year >= 2027 ? 'bio_lab' : 'clinic';
    case 'rel_find_partner':
    case 'rel_date_partner':
    case 'rel_hangout_friend':
    case 'rel_meet_mentor':
      return 'cafe_street';
    case 'rel_propose_marriage':
      return 'banquet';
    case 'assets_trim_budget':
    case 'assets_move_independent':
    case 'assets_move_seoul':
    case 'assets_move_rural':
    case 'career_rest':
    case 'career_retire_now':
    case 'growth_legacy_share':
    case 'rel_plan_child':
    case 'rel_care_child':
    case 'rel_care_mother':
    case 'rel_care_father':
    default:
      return 'home';
  }
}

/**
 * Spoiler-free atmosphere preview when hovering or focusing an adult hub tile.
 * Strictly ignores outcome/RNG state and only hints lighting temperature & venue mood.
 */
export function deriveHoverPreviewForHubAction(
  actionId: string,
  state: Pick<LifeSimState, 'career' | 'year'>,
): StageHoverPreview {
  const location = deriveStageLocationForHubAction(actionId, state);
  let lighting: DioramaLightingMode;

  switch (actionId) {
    case 'career_work_hard':
      lighting = state.career === 'retired' ? 'warm_sunset' : 'night_study';
      break;
    case 'growth_skill_cert':
      lighting = 'night_study';
      break;
    case 'career_first_job':
    case 'career_negotiate_raise':
    case 'career_pivot_corporate':
    case 'career_pivot_independent':
    case 'growth_open_arc':
    case 'growth_exercise_health':
    case 'assets_buy_home':
    case 'assets_upgrade_jeonse':
    case 'assets_move_independent':
    case 'assets_move_seoul':
      lighting = 'morning_fresh';
      break;
    case 'career_side_hustle':
    case 'growth_study_finance':
    case 'growth_bold_bet':
    case 'assets_repay_debt':
    case 'assets_pension_plan':
    case 'assets_trim_budget':
    case 'growth_bio_clinic':
      lighting = 'screen_glow';
      break;
    case 'rel_find_partner':
    case 'rel_date_partner':
    case 'rel_propose_marriage':
    case 'rel_hangout_friend':
    case 'rel_care_child':
    case 'assets_move_rural':
    case 'assets_sell_home':
    case 'assets_reverse_mortgage':
      lighting = 'warm_sunset';
      break;
    case 'career_rest':
    case 'career_retire_now':
    case 'growth_legacy_share':
    case 'rel_meet_mentor':
    case 'rel_care_mother':
    case 'rel_care_father':
    case 'rel_plan_child':
      lighting = 'cozy_lamp';
      break;
    default:
      lighting = 'morning_fresh';
      break;
  }

  return { actionId, location, lighting };
}
