import { ENDING_IDS } from './ending-ids.js';
import { INVESTOR_LIFE_ENDINGS } from './endings-definitions.js';
import { buildButterflyReport, buildLifeSimResultWithEnding, estimateSameTierPercentile } from './result-builder.js';
import type {
  EndingDefinition,
  EndingId,
  LifeEndReason,
  LifeSimResult,
  LifeSimState,
} from './types.js';

export { INVESTOR_LIFE_ENDINGS };

export const ENDING_BY_ID: Record<EndingId, EndingDefinition> = Object.fromEntries(
  INVESTOR_LIFE_ENDINGS.map((e) => [e.id, e]),
) as Record<EndingId, EndingDefinition>;

export { ENDING_IDS };

export function isEndingId(value: string | null | undefined): value is EndingId {
  return Boolean(value && Object.prototype.hasOwnProperty.call(ENDING_BY_ID, value));
}

export function evaluateLifeEnding(state: LifeSimState, endReason: LifeEndReason): EndingDefinition {
  const financialAssetsMan = state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
  const homeEquityMan = state.homeValueMan - state.mortgageDebtMan;
  const netWorthMan = financialAssetsMan + homeEquityMan - state.otherDebtMan;
  const stocksMan = state.krStockMan + state.usStockMan;
  const hasFlag = (f: string) => state.flags.includes(f);
  const { birthYear, birthRegion, birthTier } = state.profile;
  const isRegionalStart = birthRegion === 'regional_metro' || birthRegion === 'rural_town';
  const isRegionalNow =
    state.currentRegion === 'regional_metro' || state.currentRegion === 'rural_town';
  const isSeoulNow =
    state.currentRegion === 'seoul_gangnam' || state.currentRegion === 'seoul_other';

  // 1. Critical / Hidden outcomes (13 hidden + health/debt guarded cleanly)
  if (endReason === 'bankruptcy' || hasFlag('bankrupted') || netWorthMan <= -7000) {
    return ENDING_BY_ID.margin_night_bankrupt;
  }
  if (hasFlag('early_fire_accepted') && netWorthMan >= 35000) {
    return ENDING_BY_ID.early_fire_quiet;
  }
  if (
    ((endReason === 'health_passing' || state.stats.health <= 32) && netWorthMan >= 15000)
  ) {
    return ENDING_BY_ID.health_cost_retirement;
  }
  if ((birthTier === 'lower' || birthTier === 'bottom10') && netWorthMan >= 100000) {
    return ENDING_BY_ID.bottom_comeback_compound;
  }
  if (
    state.annualLivingCostMan <= 1740 &&
    !hasFlag('impulse_spender') &&
    financialAssetsMan >= 80000 &&
    netWorthMan >= 100000
  ) {
    return ENDING_BY_ID.quiet_millionaire_minimalist;
  }
  if (hasFlag('arc_startup_success') && netWorthMan >= 60000) {
    return ENDING_BY_ID.arc_startup_exit;
  }
  if (hasFlag('arc_leverage_success') && state.stats.literacy >= 64 && netWorthMan >= 38000) {
    return ENDING_BY_ID.arc_contrarian_cycle_master;
  }
  if (hasFlag('arc_value_success') && netWorthMan >= 52000) {
    return ENDING_BY_ID.arc_conviction_tenbagger;
  }
  if (
    hasFlag('all_weather_builder') &&
    state.crashesSurvived >= 2 &&
    state.cashMan >= 12000 &&
    state.krStockMan >= 8000 &&
    state.usStockMan >= 15000 &&
    netWorthMan >= 55000 &&
    netWorthMan < 100000
  ) {
    return ENDING_BY_ID.multi_cycle_all_weather;
  }
  if (
    hasFlag('global_nomad_track') &&
    state.housing !== 'owner' &&
    !hasFlag('married') &&
    state.usStockMan >= 10000 &&
    netWorthMan >= 18000 &&
    netWorthMan < 100000
  ) {
    return ENDING_BY_ID.solo_global_nomad;
  }
  if (hasFlag('childhood_shareholder') && state.age >= 58 && stocksMan >= 20000 && netWorthMan >= 15000) {
    return ENDING_BY_ID.childhood_shareholder_50y;
  }
  if ((state.career === 'fulltime_trader' || hasFlag('fulltime_trader')) && netWorthMan >= 25000) {
    return ENDING_BY_ID.fulltime_trader_solitude;
  }
  if (state.lowestNetWorthMan <= -2500 && netWorthMan >= 40000) {
    return ENDING_BY_ID.phoenix_debt_comeback;
  }

  // 2. Era & Region Specific Cohort Special Endings that require narrow birth-year windows
  if (
    birthYear >= 1980 &&
    birthYear <= 1998 &&
    hasFlag('yeonkkeul_buyer') &&
    (state.housing === 'owner' || state.homeOwnedYears >= 10) &&
    netWorthMan >= 15000
  ) {
    return ENDING_BY_ID.yeonkkeul_wave_survivor;
  }

  // 3. Multi-Chapter Arc Light Special Endings (5)
  if (
    hasFlag('arc_realestate_success') &&
    ((state.housing === 'owner' && netWorthMan >= 15000) || netWorthMan >= 30000)
  ) {
    return ENDING_BY_ID.arc_reconstruction_jackpot;
  }
  if (hasFlag('arc_global_success') && netWorthMan >= 28000) {
    return ENDING_BY_ID.arc_global_dollar_settler;
  }
  if (hasFlag('arc_corporate_success') && netWorthMan >= 24000) {
    return ENDING_BY_ID.arc_corporate_executive;
  }
  if (hasFlag('arc_family_success') && state.stats.happiness >= 54 && netWorthMan >= 22000) {
    return ENDING_BY_ID.arc_family_shield_balance;
  }
  if (hasFlag('arc_side_success') && netWorthMan >= 24000) {
    return ENDING_BY_ID.arc_solo_business_owner;
  }
  if (hasFlag('arc_dividend_success') && financialAssetsMan >= 20000 && netWorthMan >= 12000) {
    return ENDING_BY_ID.arc_cashflow_architect;
  }
  if (hasFlag('arc_pivot_success') && netWorthMan >= 32000) {
    return ENDING_BY_ID.arc_second_act_master;
  }
  if (hasFlag('rental_landlord') && state.housing === 'owner' && netWorthMan >= 46000 && netWorthMan < 100000) {
    return ENDING_BY_ID.multi_home_rent_landlord;
  }

  // 4. Billion-Won Career, Startup & Stewardship Milestones (never buried by 4~5억 regional endings)
  if ((state.career === 'startup_founder' || hasFlag('startup_founder')) && netWorthMan >= 44000) {
    return ENDING_BY_ID.startup_game_changer;
  }
  if (
    hasFlag('angel_backer') &&
    state.stats.career >= 68 &&
    state.stats.literacy >= 65 &&
    netWorthMan >= 62000 &&
    netWorthMan < 100000
  ) {
    return ENDING_BY_ID.angel_network_patron;
  }
  if ((birthTier === 'top5' || birthTier === 'upper') && netWorthMan >= 100000) {
    return ENDING_BY_ID.high_birth_steward;
  }
  if (netWorthMan >= 100000) {
    return ENDING_BY_ID.ordinary_salary_billion;
  }

  // 5. Remaining Era & Region Special Endings (7)
  if (
    hasFlag('rural_homestead') &&
    state.currentRegion === 'rural_town' &&
    state.stats.health >= 68 &&
    state.stats.happiness >= 70 &&
    netWorthMan >= 28000
  ) {
    return ENDING_BY_ID.rural_return_homesteader;
  }
  if (birthYear <= 1979 && hasFlag('survived_imf') && state.housing === 'owner' && netWorthMan >= 50000) {
    return ENDING_BY_ID.imf_survivor_builder;
  }
  if (
    isRegionalStart &&
    isSeoulNow &&
    ((state.housing === 'owner' && netWorthMan >= 12000) || netWorthMan >= 18000)
  ) {
    return ENDING_BY_ID.regional_to_seoul_roots;
  }
  if (isRegionalStart && isRegionalNow && financialAssetsMan >= 36000 && netWorthMan >= 22000) {
    return ENDING_BY_ID.hometown_compound_freedom;
  }
  if (
    birthRegion === 'seoul_gangnam' &&
    state.stats.happiness >= 66 &&
    state.stats.health >= 60 &&
    netWorthMan >= 0
  ) {
    return ENDING_BY_ID.gangnam_own_pace;
  }
  if (
    birthYear >= 1994 &&
    (hasFlag('childhood_shareholder') || hasFlag('us_stock_believer') || state.usStockMan >= 15000) &&
    state.usStockMan >= 9000 &&
    netWorthMan >= 0
  ) {
    return ENDING_BY_ID.genz_us_ai_builder;
  }
  if (
    birthRegion === 'metro_suburb' &&
    (hasFlag('married') || hasFlag('has_child')) &&
    netWorthMan >= 36000
  ) {
    return ENDING_BY_ID.suburb_commuter_pillar;
  }

  // 4. Multi-Chapter Arc Shadow Endings (7) — distinct narrative closure for arc setbacks
  if (hasFlag('arc_startup_fail') && netWorthMan < 60000) {
    return ENDING_BY_ID.arc_startup_debt_closure;
  }
  if (hasFlag('arc_realestate_fail') && netWorthMan < 55000) {
    return ENDING_BY_ID.arc_jeonse_trap_wipeout;
  }
  if (hasFlag('arc_global_fail') && netWorthMan < 55000) {
    return ENDING_BY_ID.arc_returnee_restart;
  }
  if (hasFlag('arc_corporate_fail') && netWorthMan < 95000) {
    return ENDING_BY_ID.arc_midlife_layoff_pivot;
  }
  if (hasFlag('arc_leverage_fail') && netWorthMan < 70000) {
    return ENDING_BY_ID.arc_fomo_burnout_scar;
  }
  if (hasFlag('arc_family_fail') && netWorthMan < 22000) {
    return ENDING_BY_ID.arc_family_burden_thin_retire;
  }
  if (hasFlag('arc_side_fail') && netWorthMan < 60000) {
    return ENDING_BY_ID.arc_self_employed_squeeze;
  }
  if (hasFlag('arc_dividend_fail') && netWorthMan < 55000) {
    return ENDING_BY_ID.arc_yield_trap_erosion;
  }
  if (hasFlag('arc_pivot_fail') && netWorthMan < 60000) {
    return ENDING_BY_ID.arc_pivot_sunk_cost;
  }
  if (hasFlag('arc_value_fail') && netWorthMan < 75000) {
    return ENDING_BY_ID.arc_value_trap_lesson;
  }

  // 6. General Endings ordered from distinct career/wealth milestones to realistic survival outcomes
  if ((birthTier === 'top5' || birthTier === 'upper') && netWorthMan < 22000) {
    return ENDING_BY_ID.high_birth_slipped;
  }
  if (state.scamsDodged >= 2 && !hasFlag('scam_victim') && state.stats.literacy >= 60 && netWorthMan >= 0) {
    return ENDING_BY_ID.scam_proof_defender;
  }
  if (hasFlag('late_awakening') && netWorthMan >= 12000) {
    return ENDING_BY_ID.late_bloomer_40s;
  }
  if (
    state.housing !== 'owner' &&
    netWorthMan >= 10000 &&
    (stocksMan >= 25000 ||
      (financialAssetsMan > 0 && stocksMan >= 16000 && stocksMan / financialAssetsMan >= 0.7) ||
      (hasFlag('no_home_stock_focus') && stocksMan >= 11000))
  ) {
    return ENDING_BY_ID.stock_focus_renter;
  }
  if (state.crashesSurvived >= 3 && netWorthMan >= 36000) {
    return ENDING_BY_ID.three_crash_survivor;
  }
  if (
    (hasFlag('dividend_builder') || hasFlag('pension_disciplined')) &&
    financialAssetsMan >= 17000 &&
    netWorthMan >= 10000
  ) {
    return ENDING_BY_ID.dividend_pension_retiree;
  }
  if (hasFlag('knowledge_author') && state.stats.literacy >= 50 && netWorthMan >= 7500) {
    return ENDING_BY_ID.knowledge_creator_author;
  }
  if ((state.career === 'freelancer' || hasFlag('freelance_veteran')) && netWorthMan >= 11000) {
    return ENDING_BY_ID.freelance_craft_veteran;
  }
  if (
    netWorthMan >= 0 &&
    (state.stats.career >= 74 || hasFlag('job_hopper')) &&
    (state.annualIncomeMan >= 5500 ||
      (state.age >= 65 && state.stats.career >= 74 && netWorthMan >= 25000))
  ) {
    return ENDING_BY_ID.career_salary_climber;
  }
  if (
    state.housing === 'owner' &&
    state.mortgageDebtMan <= 100 &&
    state.otherDebtMan <= 100 &&
    state.stats.happiness >= 64 &&
    state.stats.health >= 48 &&
    netWorthMan >= 0
  ) {
    return ENDING_BY_ID.debt_free_home_peace;
  }
  if (
    (hasFlag('debt_rebuilder') || state.lowestNetWorthMan <= -500) &&
    state.otherDebtMan <= 300 &&
    netWorthMan >= 15000 &&
    netWorthMan < 35000
  ) {
    return ENDING_BY_ID.debt_recovery_rebuilder;
  }
  if (
    netWorthMan >= 0 &&
    state.stats.happiness >= 84 &&
    state.stats.health >= 70 &&
    (hasFlag('married') || hasFlag('has_child'))
  ) {
    return ENDING_BY_ID.family_and_time_first;
  }
  if (
    state.housing !== 'owner' &&
    netWorthMan >= 0 &&
    netWorthMan < 20500 &&
    state.allocation.cashPct >= 68 &&
    financialAssetsMan > 0 &&
    state.cashMan / financialAssetsMan >= 0.7
  ) {
    return ENDING_BY_ID.inflation_eroded_saver;
  }
  if (netWorthMan >= 8000 && state.allocation.cashPct >= 68) {
    return ENDING_BY_ID.safety_deposit_citizen;
  }
  if (netWorthMan >= 0 && (state.career === 'public_servant' || hasFlag('public_track'))) {
    return ENDING_BY_ID.public_servant_steady;
  }
  if (netWorthMan <= 12000) {
    return ENDING_BY_ID.thin_retirement_working_60s;
  }

  return ENDING_BY_ID.steady_ordinary_life;
}

export { buildButterflyReport, estimateSameTierPercentile };

export function buildLifeSimResult(state: LifeSimState, endReason: LifeEndReason): LifeSimResult {
  const ending = evaluateLifeEnding(state, endReason);
  return buildLifeSimResultWithEnding(state, endReason, ending);
}
