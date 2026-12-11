import { nextRandom } from '../../apps/web/src/lib/investor-life/birth.js';
import {
  advanceLifeYears,
  canQuickBuyHome,
  getAvailableHubActions,
  getDefaultTimeStepYears,
  performHubAction,
  PORTFOLIO_PRESETS,
  quickBuyHome,
  quickSellHome,
  resolveChoiceEffect,
  updatePortfolioAllocation,
} from '../../apps/web/src/lib/investor-life/engine.js';
import type {
  EventChoiceEffect,
  LifeEventChoice,
  LifeSimState,
  PortfolioAllocation,
} from '../../apps/web/src/lib/investor-life/types.js';

export const PERSONA_IDS = [
  'random_explorer',
  'income_climber',
  'literacy_compounder',
  'risk_gambler',
  'safety_family',
  'everyday_life',
  'adaptive_human',
] as const;

export type PersonaId = (typeof PERSONA_IDS)[number];

export interface StrategyPersona {
  id: PersonaId;
  label: string;
  isStrategic: boolean;
  decidePreTurnActions(
    state: LifeSimState,
    rngState: number,
  ): { state: LifeSimState; rngState: number };
  pickChoice(
    state: LifeSimState,
    eventId: string,
    choices: readonly LifeEventChoice[],
    rngState: number,
  ): { choice: LifeEventChoice; rngState: number };
}

function getPresetById(id: string): PortfolioAllocation {
  const found = PORTFOLIO_PRESETS.find((p) => p.id === id);
  return found ? found.allocation : PORTFOLIO_PRESETS[1]!.allocation;
}

function allocationsEqual(a: PortfolioAllocation, b: PortfolioAllocation): boolean {
  return (
    a.cashPct === b.cashPct &&
    a.krStockPct === b.krStockPct &&
    a.usStockPct === b.usStockPct &&
    a.highRiskPct === b.highRiskPct
  );
}

function applyPresetIfDifferent(state: LifeSimState, presetId: string): LifeSimState {
  const target = getPresetById(presetId);
  if (allocationsEqual(state.allocation, target)) return state;
  return updatePortfolioAllocation(state, target);
}

function scoreWithNoise(
  choices: readonly LifeEventChoice[],
  scorer: (choice: LifeEventChoice) => number,
  rngState: number,
  noiseAmplitude: number,
): { choice: LifeEventChoice; rngState: number } {
  let rng = rngState;
  let bestChoice = choices[0]!;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const ch of choices) {
    const step = nextRandom(rng);
    rng = step.nextState;
    const noise = (step.value - 0.5) * 2 * noiseAmplitude;
    const total = scorer(ch) + noise;
    if (total > bestScore) {
      bestScore = total;
      bestChoice = ch;
    }
  }
  return { choice: bestChoice, rngState: rng };
}

function evaluateBaseWealthDelta(eff: EventChoiceEffect): number {
  const netAssets =
    (eff.windfallCashMan ?? 0) +
    (eff.cashDeltaMan ?? 0) +
    (eff.krStockDeltaMan ?? 0) +
    (eff.usStockDeltaMan ?? 0) +
    (eff.highRiskDeltaMan ?? 0) -
    (eff.debtDeltaMan ?? 0);
  return netAssets / 500;
}

export const STRATEGY_PERSONAS: readonly StrategyPersona[] = [
  {
    id: 'random_explorer',
    label: '무작위 탐색자',
    isStrategic: false,
    decidePreTurnActions(state, rngState) {
      if (state.age < 20) return { state, rngState };
      let cur = state;
      let rng = rngState;
      const r1 = nextRandom(rng);
      rng = r1.nextState;
      if (r1.value < 0.14) {
        const r2 = nextRandom(rng);
        rng = r2.nextState;
        const preset = PORTFOLIO_PRESETS[Math.floor(r2.value * PORTFOLIO_PRESETS.length)]!;
        cur = applyPresetIfDifferent(cur, preset.id);
      }
      const r3 = nextRandom(rng);
      rng = r3.nextState;
      if (cur.housing !== 'owner' && r3.value < 0.08 && canQuickBuyHome(cur).canBuy) {
        cur = quickBuyHome(cur);
      } else if (cur.housing === 'owner' && r3.value > 0.97) {
        cur = quickSellHome(cur);
      }
      return { state: cur, rngState: rng };
    },
    pickChoice(_state, _eventId, choices, rngState) {
      const step = nextRandom(rngState);
      const idx = Math.min(choices.length - 1, Math.floor(step.value * choices.length));
      return { choice: choices[idx]!, rngState: step.nextState };
    },
  },
  {
    id: 'income_climber',
    label: '커리어 소득 추격자',
    isStrategic: true,
    decidePreTurnActions(state, rngState) {
      if (state.age < 20) return { state, rngState };
      let cur = applyPresetIfDifferent(
        state,
        state.stats.literacy >= 65 ? 'us_focus' : 'balanced',
      );
      if (cur.age >= 30 && cur.housing !== 'owner') {
        const info = canQuickBuyHome(cur);
        if (info.canBuy && info.liquidAssetsMan >= info.requiredDownMan * 1.3) {
          cur = quickBuyHome(cur);
        }
      }
      return { state: cur, rngState };
    },
    pickChoice(state, eventId, choices, rngState) {
      return scoreWithNoise(
        choices,
        (ch) => {
          const eff = resolveChoiceEffect(eventId, ch, state, state.currentMarket, {
            isPreview: true,
          });
          let score = 0;
          score += (eff.statsDelta?.career ?? 0) * 3.2;
          score += (eff.statsDelta?.literacy ?? 0) * 1.1;
          score += (eff.statsDelta?.happiness ?? 0) * 0.4;
          score += (eff.statsDelta?.health ?? 0) * (state.stats.health < 38 ? 2.8 : 0.6);
          score += (eff.incomeDeltaMan ?? 0) / 140;
          if (eff.incomeMultiplier !== undefined) score += (eff.incomeMultiplier - 1) * 45;
          if (eff.bioAugmentDelta && eff.bioAugmentDelta > 0) score += 7;
          if (eff.triggerOptionalRetirement60) score -= 4;
          score += evaluateBaseWealthDelta(eff) * 0.7;
          if (
            eff.addFlags?.some((f) =>
              [
                'top_university',
                'job_hopper',
                'side_hustler',
                'arc_corporate_active',
                'arc_global_active',
                'arc_side_active',
                'arc_corp_line',
                'arc_corp_merit',
                'arc_global_visa_ok',
                'arc_side_lean',
                'arc_side_profitable',
              ].includes(f),
            )
          ) {
            score += 6;
          }
          if (eff.setCareer === 'conglomerate' || eff.setCareer === 'tech_it' || eff.setCareer === 'professional') {
            score += 9;
          }
          if (eff.triggerEarlyFire) score -= 5;
          return score;
        },
        rngState,
        3.5,
      );
    },
  },
  {
    id: 'literacy_compounder',
    label: '복리 장기 투자자',
    isStrategic: true,
    decidePreTurnActions(state, rngState) {
      if (state.age < 20) return { state, rngState };
      let cur = applyPresetIfDifferent(state, state.age >= 52 ? 'balanced' : 'us_focus');
      if (
        cur.age >= 33 &&
        cur.housing !== 'owner' &&
        cur.currentRegion !== 'seoul_gangnam'
      ) {
        const info = canQuickBuyHome(cur);
        if (info.canBuy && info.liquidAssetsMan >= info.requiredDownMan * 1.6) {
          cur = quickBuyHome(cur);
        }
      }
      return { state: cur, rngState };
    },
    pickChoice(state, eventId, choices, rngState) {
      return scoreWithNoise(
        choices,
        (ch) => {
          const eff = resolveChoiceEffect(eventId, ch, state, state.currentMarket, {
            isPreview: true,
          });
          let score = 0;
          score += (eff.statsDelta?.literacy ?? 0) * 3.4;
          score += (eff.statsDelta?.career ?? 0) * 1.0;
          score += (eff.statsDelta?.health ?? 0) * (state.stats.health < 40 ? 2.4 : 0.7);
          score += (eff.statsDelta?.happiness ?? 0) * 0.6;
          score += ((eff.usStockDeltaMan ?? 0) + (eff.krStockDeltaMan ?? 0)) / 220;
          score -= Math.max(0, eff.debtDeltaMan ?? 0) / 250;
          score -= Math.max(0, eff.livingCostDeltaMan ?? 0) / 120;
          if ((eff.livingCostDeltaMan ?? 0) < 0) score += 3;
          if (eff.incrementScamsDodged) score += 10;
          if (
            eff.addFlags?.some((f) =>
              [
                'childhood_shareholder',
                'econ_club',
                'allowance_ledger',
                'us_stock_believer',
                'dividend_builder',
                'pension_disciplined',
                'crash_buyer',
                'arc_lev_contrarian',
                'arc_lev_contrarian_hit',
                'arc_leverage_success',
                'arc_fam_structured',
                'arc_side_lean',
                'arc_global_active',
              ].includes(f),
            )
          ) {
            score += 8;
          }
          if (eff.triggerEarlyFire) score += 12;
          if (eff.bioAugmentDelta && eff.bioAugmentDelta > 0) score += 9;
          if (eff.triggerCyberTranscendence) score += 10;
          if (eff.triggerOptionalRetirement60) score -= 5;
          return score;
        },
        rngState,
        3.5,
      );
    },
  },
  {
    id: 'risk_gambler',
    label: '공격 레버리지 승부사',
    isStrategic: true,
    decidePreTurnActions(state, rngState) {
      if (state.age < 20) return { state, rngState };
      let cur = applyPresetIfDifferent(state, 'aggressive');
      if (cur.housing === 'owner' && cur.otherDebtMan > 8000) {
        cur = quickSellHome(cur);
      }
      return { state: cur, rngState };
    },
    pickChoice(state, eventId, choices, rngState) {
      return scoreWithNoise(
        choices,
        (ch) => {
          const eff = resolveChoiceEffect(eventId, ch, state, state.currentMarket, {
            isPreview: true,
          });
          let score = 0;
          score += (eff.highRiskDeltaMan ?? 0) / 120;
          score += ((eff.krStockDeltaMan ?? 0) + (eff.usStockDeltaMan ?? 0)) / 300;
          score += (eff.debtDeltaMan ?? 0) > 0 ? 4.5 : 0;
          if (eff.buyHome?.isYeonkkeul) score += 12;
          if (eff.setCareer === 'startup_founder' || eff.setCareer === 'fulltime_trader') {
            score += 13;
          }
          if (
            eff.addFlags?.some((f) =>
              [
                'startup_founder',
                'fulltime_trader',
                'yeonkkeul_buyer',
                'margin_addicted',
                'arc_startup_active',
                'arc_startup_bold',
                'arc_realestate_active',
                'arc_re_gap',
                'arc_leverage_active',
                'arc_lev_concentrated',
                'arc_side_shop',
              ].includes(f),
            )
          ) {
            score += 9;
          }
          score += (eff.statsDelta?.career ?? 0) * 0.9;
          score += (eff.statsDelta?.happiness ?? 0) * 0.7;
          score += (eff.statsDelta?.health ?? 0) * (state.stats.health < 25 ? 2.0 : 0.2);
          if (eff.bioAugmentDelta && eff.bioAugmentDelta > 0) score += 8;
          if (eff.triggerCyberTranscendence) score += 12;
          if (eff.triggerOptionalRetirement60) score -= 6;
          return score;
        },
        rngState,
        4.5,
      );
    },
  },
  {
    id: 'safety_family',
    label: '안정 가족 중심형',
    isStrategic: true,
    decidePreTurnActions(state, rngState) {
      if (state.age < 20) return { state, rngState };
      let cur = applyPresetIfDifferent(state, state.age >= 35 ? 'safe' : 'balanced');
      if (cur.housing !== 'owner' && cur.age >= 28) {
        const info = canQuickBuyHome(cur);
        if (info.canBuy && info.liquidAssetsMan >= info.requiredDownMan * 1.1) {
          cur = quickBuyHome(cur);
        }
      }
      return { state: cur, rngState };
    },
    pickChoice(state, eventId, choices, rngState) {
      return scoreWithNoise(
        choices,
        (ch) => {
          const eff = resolveChoiceEffect(eventId, ch, state, state.currentMarket, {
            isPreview: true,
          });
          let score = 0;
          score += (eff.statsDelta?.happiness ?? 0) * 3.0;
          score += (eff.statsDelta?.health ?? 0) * 2.6;
          score += (eff.statsDelta?.literacy ?? 0) * 0.7;
          score += ((eff.cashDeltaMan ?? 0) + (eff.windfallCashMan ?? 0)) / 280;
          score -= Math.max(0, eff.debtDeltaMan ?? 0) / 160;
          score -= Math.max(0, eff.highRiskDeltaMan ?? 0) / 140;
          if ((eff.debtDeltaMan ?? 0) < 0) score += 6;
          if (eff.setCareer === 'public_servant') score += 11;
          if (
            eff.addFlags?.some((f) =>
              [
                'married',
                'has_child',
                'safety_first',
                'public_track',
                'scam_cautious',
                'arc_family_active',
                'arc_fam_structured',
                'arc_fam_overburdened',
              ].includes(f),
            )
          ) {
            score += 8;
          }
          if (eff.buyHome && !eff.buyHome.isYeonkkeul) score += 7;
          if (eff.triggerOptionalRetirement60) score += 2.5;
          return score;
        },
        rngState,
        3.5,
      );
    },
  },
  {
    id: 'everyday_life',
    label: '일상 생활 중심형',
    isStrategic: true,
    decidePreTurnActions(state, rngState) {
      if (state.age < 20) return { state, rngState };
      let cur = applyPresetIfDifferent(state, 'safe');
      if (cur.housing !== 'owner' && cur.age >= 32) {
        const info = canQuickBuyHome(cur);
        if (info.canBuy && info.liquidAssetsMan >= info.requiredDownMan * 1.2) {
          cur = quickBuyHome(cur);
        }
      }
      return { state: cur, rngState };
    },
    pickChoice(state, eventId, choices, rngState) {
      return scoreWithNoise(
        choices,
        (ch) => {
          const eff = resolveChoiceEffect(eventId, ch, state, state.currentMarket, {
            isPreview: true,
          });
          let score = 0;
          score += (eff.statsDelta?.happiness ?? 0) * 2.4;
          score += (eff.statsDelta?.health ?? 0) * 2.2;
          score += (eff.statsDelta?.career ?? 0) * 1.1;
          score += (eff.statsDelta?.literacy ?? 0) * 0.4;
          score += ((eff.cashDeltaMan ?? 0) + (eff.windfallCashMan ?? 0)) / 360;
          // Actively avoids deep investing jargon / stock bets so investDepth stays in everyday tier
          score -= Math.max(0, eff.investDepthDelta ?? 0) * 2.4;
          score -= Math.max(0, (eff.krStockDeltaMan ?? 0) + (eff.usStockDeltaMan ?? 0)) / 220;
          score -= Math.max(0, eff.highRiskDeltaMan ?? 0) / 110;
          score -= Math.max(0, eff.debtDeltaMan ?? 0) / 140;
          if ((eff.debtDeltaMan ?? 0) < 0 || (eff.debtForgiveMan ?? 0) > 0) score += 6;
          if (eff.pensionDeltaMan && eff.pensionDeltaMan > 0) score += 5;
          if (eff.triggerOptionalRetirement60) score += 2.0;
          if (eff.setCareer === 'fulltime_trader' || eff.setCareer === 'startup_founder') {
            score -= 10;
          }
          return score;
        },
        rngState,
        4.5,
      );
    },
  },
  {
    id: 'adaptive_human',
    label: '균형 적응형 플레이어',
    isStrategic: true,
    decidePreTurnActions(state, rngState) {
      if (state.age < 20) return { state, rngState };
      let cur = state;
      const regime = cur.currentMarket.regime;
      if (regime === 'rate_shock' && cur.mortgageDebtMan + cur.otherDebtMan > 25000) {
        cur = applyPresetIfDifferent(cur, 'safe');
      } else if (regime === 'crash' && cur.cashMan > 6000) {
        cur = applyPresetIfDifferent(cur, 'us_focus');
      } else if (cur.age >= 50) {
        cur = applyPresetIfDifferent(cur, 'balanced');
      } else {
        cur = applyPresetIfDifferent(
          cur,
          cur.stats.literacy >= 60 ? 'us_focus' : 'balanced',
        );
      }

      if (cur.housing !== 'owner' && cur.age >= 31) {
        const info = canQuickBuyHome(cur);
        const wantsHome =
          cur.flags.includes('married') || cur.flags.includes('has_child') || cur.age >= 36;
        if (wantsHome && info.canBuy && info.liquidAssetsMan >= info.requiredDownMan * 1.25) {
          cur = quickBuyHome(cur);
        }
      } else if (cur.housing === 'owner' && cur.otherDebtMan > 7500) {
        cur = quickSellHome(cur);
      }
      return { state: cur, rngState };
    },
    pickChoice(state, eventId, choices, rngState) {
      return scoreWithNoise(
        choices,
        (ch) => {
          const eff = resolveChoiceEffect(eventId, ch, state, state.currentMarket, {
            isPreview: true,
          });
          const healthWeight = state.stats.health < 45 ? 3.2 : 1.2;
          const happyWeight = state.stats.happiness < 45 ? 2.5 : 1.1;
          const debtPenalty = state.otherDebtMan > 2000 ? 1 / 150 : 1 / 400;
          let score = 0;
          score += (eff.statsDelta?.career ?? 0) * (state.age < 38 ? 1.8 : 0.9);
          score += (eff.statsDelta?.literacy ?? 0) * 1.7;
          score += (eff.statsDelta?.happiness ?? 0) * happyWeight;
          score += (eff.statsDelta?.health ?? 0) * healthWeight;
          score += evaluateBaseWealthDelta(eff) * 1.2;
          score += (eff.incomeDeltaMan ?? 0) / 220;
          if (eff.incomeMultiplier !== undefined) score += (eff.incomeMultiplier - 1) * 30;
          score -= Math.max(0, eff.debtDeltaMan ?? 0) * debtPenalty;
          if (eff.incrementScamsDodged) score += 7;
          if (eff.startArcId) score += 3.5;
          if (eff.bioAugmentDelta && eff.bioAugmentDelta > 0 && state.cashMan >= 6000) score += 6;
          if (eff.triggerOptionalRetirement60) score -= 2;
          return score;
        },
        rngState,
        5.0,
      );
    },
  },
];

export const PERSONA_BY_ID: Record<PersonaId, StrategyPersona> = Object.fromEntries(
  STRATEGY_PERSONAS.map((p) => [p.id, p]),
) as Record<PersonaId, StrategyPersona>;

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
    'growth_bold_bet',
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
 * Executes 1~2 persona-aligned actions in the adult 4-axis Hub and then advances time
 * unless an action immediately triggers a crossroad event card or ends the run.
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

  const rCount = nextRandom(rng);
  rng = rCount.nextState;
  const maxActionsThisPeriod =
    persona.id === 'random_explorer'
      ? Math.floor(rCount.value * 3) // 0, 1, or 2
      : rCount.value < 0.72
        ? 2
        : 1;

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
            (act.id === 'growth_study_finance' || act.id === 'growth_bold_bet')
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
        scored.sort((x, y) => y.score - x.score);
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

  // If still in Hub mode after executing actions, advance time by age-appropriate pace
  if (state.phase === 'playing' && state.turnMode === 'hub') {
    const rStep = nextRandom(rng);
    rng = rStep.nextState;
    const stepYears =
      state.age < 50
        ? rStep.value < 0.25
          ? 1
          : 2
        : rStep.value < 0.7
          ? getDefaultTimeStepYears(state.age)
          : 5;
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
