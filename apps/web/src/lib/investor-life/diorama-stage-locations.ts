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

function buildLookup<T extends string>(groups: readonly [T, string][]): Record<string, T> {
  const map: Record<string, T> = {};
  for (const [val, keys] of groups) {
    for (const k of keys.split(' ')) map[k] = val;
  }
  return map;
}

const EVENT_LOCATION_OVERRIDES = buildLookup<DioramaStageLocation>([
  ['home', 'youth_9_curiosity_hobby youth_10_19_fallback_mentor youth_14_imf_parents_shock youth_14_gfc_family_tight youth_15_family_moving_talk cyber_generation_gap senior_72_grandchild_gift'],
  ['school', 'youth_12_rural_gap youth_17_gangnam_burnout youth_genz_crypto_buzz'],
  ['cafe_street', 'youth_allowance_inflation hist_youth_13_market_errand life_general_book_club_network'],
  ['market_floor', 'hist_1962_five_year_plan cyber_neural_market future_space_energy_invest'],
  ['office', 'career_33_startup_death_valley career_40_ai_automation_shift career_47_company_stock_grant future_ai_work_shift crisis_future_ai_shock_step2 cyber_century_second_career'],
  ['banquet', 'career_general_network_dinner life_general_annual_spring_reset'],
  ['clinic', 'life_45_health_insurance_check life_general_dental_appliance'],
  ['airport', 'life_general_annual_summer_break'],
  ['park_gym', 'life_general_season_trip_parents'],
]);

const LOCATION_KEYWORD_RULES: readonly [DioramaStageLocation, readonly string[]][] = (
  [
    ['home', 'opening_ childbirth home_repair spouse_money_clash parents_support family_quality_time single_midlife arc_family_ memory_book quiet_autumn longevity_budget charity_legacy allowance new_year_money family_finance picture_book climate_housing wartime_ration korean_war era_hardship'],
    ['bio_lab', 'bio cyber humanoid digital_health'],
    ['clinic', 'hospital surgery burnout acute_illness accident exhaustion caregiver medical clinic seasonal_health health_warning'],
    ['airport', 'global overseas expat visa travel abroad nomad'],
    ['banquet', 'marriage wedding remarriage reunion retirement_crossroad coming_of_age'],
    ['school', 'school academy univ campus study exam mba cert econ_club online_class tuition scholarship radio_books apprentice_or_study child_education'],
    ['contract_office', 'realestate real_estate home_seoul home_suburb home_regional home_gangnam home_rent yeonkkeul property_tax mortgage jeonse rent_hike housing_downsize land_survey land_reform liberation_property bankruptcy rehab divorce estate_will scam phishing capital_gains_tax national_pension'],
    ['market_floor', 'market_ stock crypto ipo margin dividend etf fund leverage fomo boxpi three_lows imf dotcom gfc covid rate_shock ai_rally trader currency gold trade depression sequence_risk simplify_assets high_deposit_rate mock_investing'],
    ['cafe_street', 'dating friend mom_cafe hobby luxury snack neighborhood_ errand car_choice resell part_time side_hustle arc_side_ trend_temptation suburb_commute'],
    ['park_gym', 'exercise playground stamina park fitness outdoor rural hometown farm march_first'],
    ['office', 'career_ startup corporate salary bonus headhunter esop overtime layoff manager public_servant open_office executive factory guild five_year_plan second_job industrial_dream'],
  ] as const
).map(([loc, words]) => [loc, words.split(' ')]);

export function deriveStageLocationForEvent(
  event: Pick<LifeEventDefinition, 'id' | 'category'> | null | undefined,
  state: Pick<LifeSimState, 'age' | 'year'>,
): DioramaStageLocation {
  if (!event || state.age <= 4) return 'home';
  const id = event.id;
  const override = EVENT_LOCATION_OVERRIDES[id];
  if (override) return override;
  for (const [loc, words] of LOCATION_KEYWORD_RULES) {
    if (words.some((w) => id.includes(w))) return loc;
  }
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
  year?: number;
}): {
  reaction: StageReactionState | null;
  fx: DioramaFxKind;
  camera: DioramaCameraPreset;
} {
  const { eventLocation, atmosphere, stageReaction, year } = params;
  const isPreStockEra = year !== undefined && year < 1975;
  const isFromPriorEvent = Boolean(stageReaction?.reactionKey.startsWith('ev-'));
  const crisisEntry = () => ({
    reaction: null,
    fx: (!isPreStockEra && eventLocation === 'market_floor'
      ? 'chart_crash'
      : 'storm_flash') as DioramaFxKind,
    camera: 'crisis_jolt' as DioramaCameraPreset,
  });

  if (!stageReaction) {
    if (atmosphere === 'crisis') return crisisEntry();
    if (atmosphere === 'milestone') return { reaction: null, fx: 'none', camera: 'celebrate_push' };
    return { reaction: null, fx: 'none', camera: 'wide' };
  }

  if (isFromPriorEvent) {
    if (atmosphere === 'crisis') return crisisEntry();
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
      return { reaction: adapted, fx: adapted.fx ?? 'none', camera: adapted.camera ?? 'wide' };
    }
  }

  return {
    reaction: stageReaction,
    fx: stageReaction.fx ?? 'none',
    camera: stageReaction.camera ?? 'wide',
  };
}

const HUB_STATIC_LOCATION = buildLookup<DioramaStageLocation>([
  ['school', 'growth_skill_cert'],
  ['office', 'career_first_job career_negotiate_raise career_pivot_corporate career_pivot_independent growth_open_arc'],
  ['market_floor', 'career_side_hustle growth_study_finance growth_bold_bet growth_leverage_bet'],
  ['contract_office', 'assets_repay_debt assets_pension_plan assets_buy_home assets_yeonkkeul_home assets_sell_home assets_upgrade_jeonse assets_reverse_mortgage'],
  ['park_gym', 'growth_exercise_health'],
  ['cafe_street', 'rel_find_partner rel_date_partner rel_hangout_friend rel_meet_mentor'],
  ['banquet', 'rel_propose_marriage'],
]);

const HUB_STATIC_LIGHTING = buildLookup<DioramaLightingMode>([
  ['night_study', 'growth_skill_cert'],
  ['screen_glow', 'career_side_hustle growth_study_finance growth_bold_bet growth_leverage_bet assets_repay_debt assets_pension_plan assets_trim_budget growth_bio_clinic'],
  ['warm_sunset', 'rel_find_partner rel_date_partner rel_propose_marriage rel_hangout_friend rel_care_child assets_move_rural assets_sell_home assets_reverse_mortgage'],
  ['cozy_lamp', 'career_rest career_retire_now growth_legacy_share rel_meet_mentor rel_care_mother rel_care_father rel_plan_child'],
]);

export function deriveStageLocationForHubAction(
  actionId: string,
  state: Pick<LifeSimState, 'career' | 'year'>,
): DioramaStageLocation {
  if (actionId === 'career_work_hard') {
    if (state.career === 'student' || state.career === 'infant') return 'school';
    return state.career === 'retired' ? 'cafe_street' : 'office';
  }
  if (actionId === 'growth_bio_clinic') {
    return state.year >= 2027 ? 'bio_lab' : 'clinic';
  }
  return HUB_STATIC_LOCATION[actionId] ?? 'home';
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
  const rawLighting: DioramaLightingMode =
    actionId === 'career_work_hard'
      ? state.career === 'retired'
        ? 'warm_sunset'
        : 'night_study'
      : (HUB_STATIC_LIGHTING[actionId] ?? 'morning_fresh');
  const lighting: DioramaLightingMode =
    state.year < 1975 && rawLighting === 'screen_glow' ? 'cozy_lamp' : rawLighting;
  return { actionId, location, lighting };
}
