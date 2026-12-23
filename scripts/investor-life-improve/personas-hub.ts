import { nextRandom } from '../../apps/web/src/lib/investor-life/birth.js';
import {
  advanceLifeYears,
  getAvailableHubActions,
  getDefaultTimeStepYears,
  performHubAction,
} from '../../apps/web/src/lib/investor-life/engine.js';
import type { LifeSimState } from '../../apps/web/src/lib/investor-life/types.js';
import type { PersonaId, StrategyPersona } from './personas.js';

const PERSONA_HUB_PREFERENCES: Record<PersonaId, readonly string[]> = {
  random_explorer: [],
  income_climber: [
    'career_first_job',
    'career_negotiate_raise',
    'career_pivot_corporate',
    'career_work_hard',
    'growth_skill_cert',
    'growth_open_arc',
    'rel_meet_mentor',
    'assets_upgrade_jeonse',
    'assets_move_independent',
    'rel_find_partner',
    'rel_propose_marriage',
    'rel_plan_child',
    'career_side_hustle',
    'assets_buy_home',
    'assets_yeonkkeul_home',
    'rel_care_father',
    'growth_bio_clinic',
  ],
  literacy_compounder: [
    'career_first_job',
    'growth_study_finance',
    'assets_repay_debt',
    'assets_trim_budget',
    'growth_open_arc',
    'assets_pension_plan',
    'assets_upgrade_jeonse',
    'career_work_hard',
    'rel_find_partner',
    'rel_propose_marriage',
    'rel_plan_child',
    'assets_buy_home',
    'assets_sell_home',
    'growth_bio_clinic',
    'growth_legacy_share',
  ],
  risk_gambler: [
    'career_first_job',
    'growth_leverage_bet',
    'growth_bold_bet',
    'assets_yeonkkeul_home',
    'growth_open_arc',
    'career_pivot_independent',
    'career_negotiate_raise',
    'career_work_hard',
    'career_side_hustle',
    'assets_move_seoul',
    'assets_move_independent',
    'assets_sell_home',
    'growth_bio_clinic',
    'assets_buy_home',
  ],
  safety_family: [
    'career_first_job',
    'assets_repay_debt',
    'rel_find_partner',
    'rel_propose_marriage',
    'rel_plan_child',
    'assets_buy_home',
    'career_work_hard',
    'assets_upgrade_jeonse',
    'rel_date_partner',
    'rel_care_child',
    'rel_care_mother',
    'rel_care_father',
    'growth_exercise_health',
    'assets_pension_plan',
    'assets_reverse_mortgage',
    'assets_move_rural',
    'career_rest',
  ],
  everyday_life: [
    'career_first_job',
    'assets_repay_debt',
    'career_work_hard',
    'assets_upgrade_jeonse',
    'rel_find_partner',
    'rel_propose_marriage',
    'rel_plan_child',
    'career_rest',
    'growth_exercise_health',
    'rel_hangout_friend',
    'rel_care_mother',
    'rel_care_father',
    'rel_date_partner',
    'assets_trim_budget',
    'assets_move_independent',
    'assets_move_rural',
    'assets_reverse_mortgage',
    'assets_pension_plan',
    'career_retire_now',
  ],
  adaptive_human: [
    'career_first_job',
    'assets_repay_debt',
    'career_negotiate_raise',
    'growth_study_finance',
    'growth_open_arc',
    'assets_upgrade_jeonse',
    'assets_move_independent',
    'rel_find_partner',
    'rel_date_partner',
    'rel_propose_marriage',
    'rel_plan_child',
    'assets_buy_home',
    'assets_yeonkkeul_home',
    'growth_exercise_health',
    'rel_care_child',
    'rel_care_father',
    'rel_meet_mentor',
    'assets_reverse_mortgage',
    'growth_bio_clinic',
    'assets_pension_plan',
  ],
};

/**
 * Executes 1 persona-aligned focused action in the adult 4-axis Hub (matching ACTIONS_PER_PERIOD = 1)
 * and then advances time by getDefaultTimeStepYears(age) unless an action immediately triggers
 * a crossroad event card or ends the run.
 */
export function runPersonaHubPeriod(
  persona: StrategyPersona,
  initialState: LifeSimState,
  initialRngState: number,
  onStep?: (prev: LifeSimState, next: LifeSimState) => void,
): { state: LifeSimState; rngState: number; steps: number } {
  let state = initialState;
  let rng = initialRngState;
  let steps = 0;

  if (state.phase !== 'playing' || state.turnMode !== 'hub' || state.age < 20) {
    return { state, rngState: rng, steps };
  }

  const maxActionsThisPeriod = Math.max(0, state.actionsRemaining);

  for (let a = 0; a < maxActionsThisPeriod; a += 1) {
    if (
      state.phase !== 'playing' ||
      state.turnMode !== 'hub' ||
      state.actionsRemaining <= 0
    ) {
      break;
    }
    const playable = getAvailableHubActions(state).filter(
      (act) => !act.disabled && !act.alreadyUsed,
    );
    if (playable.length === 0) break;

    let chosenId: string | null = null;
    if (persona.id === 'random_explorer') {
      const rPick = nextRandom(rng);
      rng = rPick.nextState;
      chosenId = playable[Math.min(playable.length - 1, Math.floor(rPick.value * playable.length))]!.id;
    } else {
      // Dynamic emergency overrides for adaptive_human / everyday_life / safety_family
      if (state.stats.health < 36) {
        const heal = playable.find(
          (p) => p.id === 'growth_exercise_health' || p.id === 'career_rest',
        );
        if (heal) chosenId = heal.id;
      }
      if (!chosenId && state.otherDebtMan > 2000 && persona.id !== 'risk_gambler') {
        const pay = playable.find((p) => p.id === 'assets_repay_debt');
        if (pay) chosenId = pay.id;
      }
      if (!chosenId) {
        const prefs = PERSONA_HUB_PREFERENCES[persona.id];
        const scored = playable.map((act) => {
          const prefIdx = prefs.indexOf(act.id);
          let baseScore = prefIdx >= 0 ? 24 - prefIdx * 1.6 : 2;
          // Everyday persona avoids deep finance/gambling hub actions
          if (
            persona.id === 'everyday_life' &&
            (act.id === 'growth_study_finance' ||
              act.id === 'growth_bold_bet' ||
              act.id === 'growth_leverage_bet' ||
              act.id === 'assets_yeonkkeul_home')
          ) {
            baseScore -= 20;
          }
          // Avoid premature retirement unless age >= 62; encourage timely senior retirement & cashflow tools
          if (act.id === 'career_retire_now') {
            baseScore += state.age < 62 ? -18 : 12;
          }
          // Situational adult life-stage boosts so housing & senior Hub actions are genuinely exercised
          if (act.id === 'assets_move_independent' && state.age >= 25 && state.cashMan >= 500) {
            baseScore += 8;
          }
          if (act.id === 'assets_upgrade_jeonse') {
            baseScore += 10;
          }
          if (act.id === 'assets_reverse_mortgage' && state.age >= 70 && state.cashMan < 4000) {
            baseScore += 14;
          }
          if (
            act.id === 'assets_sell_home' &&
            state.age >= 66 &&
            (state.cashMan < 1500 || state.mortgageDebtMan > 14000)
          ) {
            baseScore += 12;
          }
          if (
            act.id === 'assets_move_rural' &&
            state.age >= 60 &&
            state.housing !== 'owner' &&
            (persona.id === 'everyday_life' || persona.id === 'safety_family')
          ) {
            baseScore += 7;
          }
          // Spend ages 20~21 in student/early-career transitions before rushing first full-time Hub job
          if (act.id === 'career_first_job' && state.age < 22) {
            baseScore -= 18;
          }
          const rNoise = nextRandom(rng);
          rng = rNoise.nextState;
          return { id: act.id, score: baseScore + (rNoise.value - 0.5) * 9.5 };
        });
        scored.sort((x, y) => y.score - x.score || x.id.localeCompare(y.id));
        chosenId = scored[0]?.id ?? null;
      }
    }

    if (!chosenId) break;
    const prev = state;
    const next = performHubAction(prev, chosenId);
    if (next === prev) break;
    onStep?.(prev, next);
    state = next;
    steps += 1;
  }

  // If still in Hub mode after executing the core action, advance time by the game's default pace (3/4/5y)
  if (state.phase === 'playing' && state.turnMode === 'hub') {
    const stepYears = getDefaultTimeStepYears(state.age);
    const prev = state;
    const next = advanceLifeYears(prev, stepYears);
    if (next !== prev) {
      onStep?.(prev, next);
      state = next;
      steps += 1;
    }
  }

  return { state, rngState: rng, steps };
}
