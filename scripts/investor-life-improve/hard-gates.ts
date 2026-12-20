import { spawnSync } from 'node:child_process';
import { generateBirthProfile } from '../../apps/web/src/lib/investor-life/birth.js';
import {
  evaluateLifeEnding,
  INVESTOR_LIFE_ENDINGS,
} from '../../apps/web/src/lib/investor-life/endings.js';
import {
  advanceLifeYears,
  BASE_LIFE_EVENTS,
  computeNetWorthMan,
  createInitialLifeState,
  getAvailableHubActions,
  getDefaultTimeStepYears,
  getVisibleChoices,
  performHubAction,
  resolveYearlyChoice,
  startPlayingLife,
  withInvestorLifeRuntimeConfig,
} from '../../apps/web/src/lib/investor-life/engine.js';
import {
  compileDeclarativeEvents,
  DeclarativeLifeEventsArraySchema,
} from '../../apps/web/src/lib/investor-life/generated-events.js';
import {
  auditChoiceContextHonesty,
  auditChoiceLabelErgonomics,
  auditChoicePreviewHonesty,
  auditChoiceTelegraphing,
  auditCumulativeLedgerConsistency,
  auditEndingsWritingCompliance,
  auditEventAgeCopyConsistency,
  auditEventPoolIntegrity,
  auditEventsEraAnachronisms,
  auditEventWritingCompliance,
  auditHubActionsQuality,
  auditHumanCommonSenseDilemma,
  auditOpenEndingConsistency,
  auditOutcomeTextConsistency,
  auditStoryImmersionConsistency,
  auditTurnLedgerAndBeatConsistency,
  ERA_AUDIT_ALL_HISTORICAL_YEARS,
} from '../../apps/web/src/lib/investor-life/quality-rules.js';
import { buildResultBeatIfMajor } from '../../apps/web/src/lib/investor-life/story-immersion.js';
import {
  InvestorLifeTuningSchema,
  type InvestorLifeTuningConfig,
} from '../../apps/web/src/lib/investor-life/tuning.js';
import type {
  EndingId,
  LifeEndReason,
  LifeEventDefinition,
  LifeSimState,
} from '../../apps/web/src/lib/investor-life/types.js';
import { resolveRepoRoot } from './taste.js';

export interface HardGateResult {
  name:
    | 'declarative_schema'
    | 'era_anachronisms'
    | 'writing_compliance'
    | 'preview_honesty'
    | 'narrative_and_ledger'
    | 'endings_and_integrity'
    | 'repo_checks';
  passed: boolean;
  details: string[];
}

export interface HardGateSuiteResult {
  passed: boolean;
  gates: HardGateResult[];
  failureReasons: string[];
}

export interface RunHardGatesOptions {
  rawTuning: unknown;
  rawGeneratedEvents: unknown;
  runShellChecks?: boolean;
  repoRoot?: string;
}

function makeBaseEndedState(overrides: Partial<LifeSimState> = {}): LifeSimState {
  const base = startPlayingLife(createInitialLifeState(7777));
  return {
    ...base,
    phase: 'ended',
    age: 60,
    year: base.profile.birthYear + 60,
    career: 'sme_office',
    housing: 'jeonse',
    stats: { career: 55, literacy: 55, happiness: 55, health: 60 },
    cashMan: 10000,
    krStockMan: 10000,
    usStockMan: 10000,
    highRiskMan: 0,
    homeValueMan: 0,
    mortgageDebtMan: 0,
    otherDebtMan: 0,
    annualIncomeMan: 5500,
    annualLivingCostMan: 3200,
    lowestNetWorthMan: 5000,
    allocation: { cashPct: 25, krStockPct: 25, usStockPct: 45, highRiskPct: 5 },
    flags: [],
    scheduledEvents: [],
    activeArcIds: [],
    crashesSurvived: 1,
    scamsDodged: 0,
    ...overrides,
  };
}

function verifyAll60EndingsReachable(): string[] {
  const errors: string[] = [];
  if (INVESTOR_LIFE_ENDINGS.length !== 60) {
    errors.push(`Expected 60 endings, got ${INVESTOR_LIFE_ENDINGS.length}`);
  }
  const baseProfile = generateBirthProfile(555).profile;
  const midSeoul = { ...baseProfile, birthYear: 1986, birthTier: 'middle' as const, birthRegion: 'seoul_other' as const };
  const cases: Array<{ expected: EndingId; state: LifeSimState; reason: LifeEndReason }> = [
    // Hidden (13)
    { expected: 'early_fire_quiet', reason: 'natural_passing', state: makeBaseEndedState({ age: 78, flags: ['early_fire_accepted'], cashMan: 110000 }) },
    { expected: 'bottom_comeback_compound', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthTier: 'bottom10' }, usStockMan: 110000 }) },
    { expected: 'childhood_shareholder_50y', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['childhood_shareholder'], krStockMan: 22000, usStockMan: 22000 }) },
    { expected: 'margin_night_bankrupt', reason: 'natural_passing', state: makeBaseEndedState({ cashMan: 0, krStockMan: 0, usStockMan: 0, otherDebtMan: 15000 }) },
    { expected: 'fulltime_trader_solitude', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', career: 'fulltime_trader', flags: ['fulltime_trader'], usStockMan: 35000 }) },
    { expected: 'arc_startup_exit', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_startup_success'], cashMan: 40000, usStockMan: 30000 }) },
    { expected: 'arc_contrarian_cycle_master', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_leverage_success'], stats: { career: 55, literacy: 72, happiness: 58, health: 62 }, cashMan: 20000, usStockMan: 25000 }) },
    { expected: 'arc_conviction_tenbagger', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_value_success'], cashMan: 20000, usStockMan: 25000 }) },
    { expected: 'multi_cycle_all_weather', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['all_weather_builder'], crashesSurvived: 2, cashMan: 15000, krStockMan: 15000, usStockMan: 26000 }) },
    { expected: 'angel_network_patron', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['angel_backer'], stats: { career: 68, literacy: 66, happiness: 55, health: 60 }, cashMan: 25000, krStockMan: 15000, usStockMan: 25000 }) },
    { expected: 'solo_global_nomad', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', housing: 'monthly_rent', flags: ['global_nomad_track'], cashMan: 12000, usStockMan: 24000 }) },
    { expected: 'quiet_millionaire_minimalist', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', annualLivingCostMan: 1720, cashMan: 30000, krStockMan: 20000, usStockMan: 55000 }) },
    { expected: 'phoenix_debt_comeback', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', lowestNetWorthMan: -2500, cashMan: 20000, usStockMan: 20000 }) },

    // Special (16)
    { expected: 'imf_survivor_builder', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthYear: 1972 }, currentRegion: 'seoul_other', flags: ['survived_imf'], housing: 'owner', homeValueMan: 50000, cashMan: 15000 }) },
    { expected: 'regional_to_seoul_roots', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthRegion: 'rural_town' }, currentRegion: 'seoul_other', housing: 'owner', homeValueMan: 55000 }) },
    { expected: 'hometown_compound_freedom', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthRegion: 'regional_metro' }, currentRegion: 'regional_metro', usStockMan: 40000, cashMan: 15000 }) },
    { expected: 'gangnam_own_pace', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthRegion: 'seoul_gangnam' }, currentRegion: 'seoul_gangnam', stats: { career: 60, literacy: 60, happiness: 80, health: 75 } }) },
    { expected: 'yeonkkeul_wave_survivor', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthYear: 1991 }, currentRegion: 'seoul_other', flags: ['yeonkkeul_buyer'], housing: 'owner', homeValueMan: 48000 }) },
    { expected: 'genz_us_ai_builder', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthYear: 2000 }, currentRegion: 'seoul_other', flags: ['us_stock_believer'], usStockMan: 32000 }) },
    { expected: 'suburb_commuter_pillar', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthRegion: 'metro_suburb' }, currentRegion: 'metro_suburb', flags: ['married', 'has_child'], cashMan: 25000, usStockMan: 25000 }) },
    { expected: 'arc_reconstruction_jackpot', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_realestate_success'], housing: 'owner', homeValueMan: 55000 }) },
    { expected: 'arc_global_dollar_settler', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_global_success'], usStockMan: 45000 }) },
    { expected: 'arc_corporate_executive', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_corporate_success'], cashMan: 25000, usStockMan: 25000 }) },
    { expected: 'arc_family_shield_balance', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_family_success'], stats: { career: 55, literacy: 55, happiness: 68, health: 65 }, cashMan: 15000, krStockMan: 10000, usStockMan: 10000 }) },
    { expected: 'arc_solo_business_owner', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_side_success'], cashMan: 20000, usStockMan: 20000 }) },
    { expected: 'arc_cashflow_architect', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_dividend_success'], cashMan: 12000, krStockMan: 12000, usStockMan: 16000 }) },
    { expected: 'arc_second_act_master', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_pivot_success'], cashMan: 15000, usStockMan: 15000 }) },
    { expected: 'rural_return_homesteader', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'rural_town', flags: ['rural_homestead'], stats: { career: 55, literacy: 55, happiness: 70, health: 68 } }) },
    { expected: 'multi_home_rent_landlord', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['rental_landlord'], housing: 'owner', homeValueMan: 50000, cashMan: 10000 }) },

    // General (31)
    { expected: 'health_cost_retirement', reason: 'health_passing', state: makeBaseEndedState({ stats: { career: 70, literacy: 60, happiness: 40, health: 0 }, cashMan: 45000 }) },
    { expected: 'startup_game_changer', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', career: 'startup_founder', flags: ['startup_founder'], cashMan: 65000, usStockMan: 15000 }) },
    { expected: 'high_birth_slipped', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthTier: 'top5' }, currentRegion: 'seoul_other', cashMan: 5000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'high_birth_steward', reason: 'retirement_60', state: makeBaseEndedState({ profile: { ...midSeoul, birthTier: 'upper' }, currentRegion: 'seoul_other', cashMan: 40000, krStockMan: 40000, usStockMan: 50000 }) },
    { expected: 'arc_startup_debt_closure', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_startup_fail'], cashMan: 12000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'arc_jeonse_trap_wipeout', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_realestate_fail'], cashMan: 10000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'arc_returnee_restart', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_global_fail'], cashMan: 15000, krStockMan: 5000, usStockMan: 10000 }) },
    { expected: 'arc_midlife_layoff_pivot', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_corporate_fail'], cashMan: 15000, krStockMan: 5000, usStockMan: 10000 }) },
    { expected: 'arc_fomo_burnout_scar', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_leverage_fail'], cashMan: 10000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'arc_family_burden_thin_retire', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_family_fail'], cashMan: 10000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'arc_self_employed_squeeze', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_side_fail'], cashMan: 12000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'arc_yield_trap_erosion', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_dividend_fail'], cashMan: 10000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'arc_pivot_sunk_cost', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_pivot_fail'], cashMan: 12000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'arc_value_trap_lesson', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['arc_value_fail'], cashMan: 10000, krStockMan: 5000, usStockMan: 5000 }) },
    { expected: 'scam_proof_defender', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', scamsDodged: 3, stats: { career: 55, literacy: 80, happiness: 55, health: 65 } }) },
    { expected: 'three_crash_survivor', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', crashesSurvived: 4, cashMan: 26000, krStockMan: 10000, usStockMan: 14000 }) },
    { expected: 'dividend_pension_retiree', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['dividend_builder'], cashMan: 26000, krStockMan: 10000, usStockMan: 14000 }) },
    { expected: 'stock_focus_renter', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', housing: 'monthly_rent', krStockMan: 22000, usStockMan: 24000 }) },
    { expected: 'debt_free_home_peace', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', housing: 'owner', homeValueMan: 45000, mortgageDebtMan: 0, stats: { career: 55, literacy: 55, happiness: 78, health: 65 } }) },
    { expected: 'career_salary_climber', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', stats: { career: 84, literacy: 55, happiness: 55, health: 65 }, annualIncomeMan: 9500 }) },
    { expected: 'freelance_craft_veteran', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', career: 'freelancer', flags: ['freelance_veteran'], cashMan: 10000, krStockMan: 10000, usStockMan: 10000 }) },
    { expected: 'knowledge_creator_author', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['knowledge_author'], stats: { career: 55, literacy: 68, happiness: 55, health: 60 }, cashMan: 10000, krStockMan: 10000, usStockMan: 10000 }) },
    { expected: 'public_servant_steady', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', career: 'public_servant', flags: ['public_track'] }) },
    { expected: 'late_bloomer_40s', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['late_awakening'], cashMan: 18000, usStockMan: 18000 }) },
    { expected: 'family_and_time_first', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['married'], stats: { career: 55, literacy: 55, happiness: 84, health: 70 } }) },
    { expected: 'ordinary_salary_billion', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', housing: 'owner', homeValueMan: 70000, mortgageDebtMan: 5000, cashMan: 20000, krStockMan: 10000, usStockMan: 15000, stats: { career: 55, literacy: 55, happiness: 52, health: 60 } }) },
    { expected: 'inflation_eroded_saver', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', housing: 'jeonse', allocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 }, cashMan: 16000, krStockMan: 2000, usStockMan: 2000 }) },
    { expected: 'safety_deposit_citizen', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', housing: 'jeonse', allocation: { cashPct: 75, krStockPct: 10, usStockPct: 15, highRiskPct: 0 }, cashMan: 26000, krStockMan: 3000, usStockMan: 3000 }) },
    { expected: 'debt_recovery_rebuilder', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', flags: ['debt_rebuilder'], lowestNetWorthMan: -800, otherDebtMan: 0, cashMan: 8000, krStockMan: 6000, usStockMan: 6000 }) },
    { expected: 'thin_retirement_working_60s', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', housing: 'jeonse', cashMan: 4000, krStockMan: 4000, usStockMan: 4000 }) },
    { expected: 'steady_ordinary_life', reason: 'retirement_60', state: makeBaseEndedState({ profile: midSeoul, currentRegion: 'seoul_other', cashMan: 8000, krStockMan: 8000, usStockMan: 8000 }) },
  ];

  const reached = new Set<EndingId>();
  for (const c of cases) {
    const res = evaluateLifeEnding(c.state, c.reason);
    if (res.id !== c.expected) {
      errors.push(`Ending mismatch: expected ${c.expected}, got ${res.id}`);
    }
    reached.add(res.id);
  }
  if (reached.size !== 60) {
    errors.push(`Reached only ${reached.size}/60 endings`);
  }
  return errors;
}

function run200SeedIntegritySimulation(
  tuning: InvestorLifeTuningConfig,
  generatedEvents: readonly LifeEventDefinition[],
): { simErrors: string[]; ledgerErrors: string[] } {
  const errors: string[] = [];
  const ledgerErrors: string[] = [];
  const endedStates: LifeSimState[] = [];
  withInvestorLifeRuntimeConfig({ tuning, generatedEvents }, () => {
    for (let i = 1; i <= 200; i += 1) {
      let state = startPlayingLife(createInitialLifeState(i * 1103515245 + 12345));
      const seen = new Set<string>();
      let turns = 0;

      while (state.phase === 'playing' && turns < 260) {
        const prevState = state;
        let nextState: LifeSimState;

        if (state.currentEvent) {
          const ev = state.currentEvent;
          if (seen.has(ev.id)) {
            errors.push(`Repeated event ${ev.id} in seed ${i} at age ${state.age}`);
            break;
          }
          seen.add(ev.id);
          const choices = getVisibleChoices(ev, state, state.currentMarket);
          if (choices.length < 3) {
            errors.push(`Event ${ev.id} had <3 choices in seed ${i}`);
            break;
          }
          nextState = resolveYearlyChoice(prevState, choices[(i + turns) % choices.length]!.id);
        } else if (state.turnMode === 'hub') {
          const axes = ['career', 'assets', 'relations', 'growth'] as const;
          const axis = axes[(i + turns) % axes.length]!;
          const playable = getAvailableHubActions(state, axis).filter(
            (a) => !a.disabled && !a.alreadyUsed,
          );
          if (state.actionsRemaining > 0 && playable.length > 0 && turns % 2 === 0) {
            nextState = performHubAction(prevState, playable[(i + turns) % playable.length]!.id);
          } else {
            nextState = advanceLifeYears(prevState, getDefaultTimeStepYears(prevState.age));
          }
        } else {
          errors.push(`Null currentEvent outside hub mode in seed ${i}`);
          break;
        }

        if (ledgerErrors.length < 15) {
          const beat = buildResultBeatIfMajor(prevState, nextState);
          const turnLedgerViolations = auditTurnLedgerAndBeatConsistency(prevState, nextState, beat);
          for (const v of turnLedgerViolations) {
            if (ledgerErrors.length < 15) ledgerErrors.push(v.detail);
          }
        }
        state = nextState;
        turns += 1;

        const sum =
          state.allocation.cashPct +
          state.allocation.krStockPct +
          state.allocation.usStockPct +
          state.allocation.highRiskPct;
        if (
          sum !== 100 ||
          state.cashMan < 0 ||
          state.krStockMan < 0 ||
          state.usStockMan < 0 ||
          state.highRiskMan < 0 ||
          !Number.isFinite(computeNetWorthMan(state))
        ) {
          errors.push(`Invariant violation in seed ${i} at age ${state.age}`);
          break;
        }
      }

      if (state.phase !== 'ended' || !state.result) {
        errors.push(`Seed ${i} did not terminate cleanly within 260 turns (age ${state.age})`);
      } else {
        const lastHist = state.netWorthHistory[state.netWorthHistory.length - 1];
        if (!lastHist || lastHist.netWorthMan !== state.result.finalNetWorthMan) {
          errors.push(
            `Terminal netWorthHistory mismatch in seed ${i}: history=${lastHist?.netWorthMan} vs final=${state.result.finalNetWorthMan}`,
          );
        }
        endedStates.push(state);
      }
      if (errors.length >= 10) break;
    }
  });
  const openEndingErrors = auditOpenEndingConsistency(endedStates);
  for (const v of openEndingErrors.slice(0, 10)) {
    errors.push(v.detail);
  }
  const finalLedgerErrors = auditCumulativeLedgerConsistency(endedStates);
  for (const v of finalLedgerErrors.slice(0, 10)) {
    if (ledgerErrors.length < 15) ledgerErrors.push(v.detail);
  }
  return { simErrors: errors, ledgerErrors };
}

function sliceTailUtf16Safe(input: string, maxChars: number): string {
  if (typeof input !== 'string') return '';
  if (!Number.isFinite(maxChars) || maxChars <= 0) return '';
  const limit = Math.floor(maxChars);
  if (input.length <= limit) return input;
  let start = input.length - limit;
  const firstCode = input.charCodeAt(start);
  if (firstCode >= 0xdc00 && firstCode <= 0xdfff) {
    start += 1;
  }
  return input.slice(start);
}

function runCommandChecked(command: string, args: string[], cwd: string): { ok: boolean; error?: string } {
  const isWin = process.platform === 'win32';
  const childEnv: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: '1' };
  delete childEnv.FORCE_COLOR;
  const result = spawnSync(isWin ? 'cmd.exe' : command, isWin ? ['/c', command, ...args] : args, {
    cwd,
    encoding: 'utf-8',
    timeout: 180_000,
    maxBuffer: 20 * 1024 * 1024,
    env: childEnv,
  });
  if (result.status === 0) return { ok: true };
  const errNote = result.error ? `${result.error.message}\n` : '';
  const combined = `${errNote}${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim();
  return {
    ok: false,
    error: `${command} ${args.join(' ')} failed (exit ${result.status ?? 'null'}): ${sliceTailUtf16Safe(combined, 600)}`,
  };
}

export function runRepoShellHardGate(repoRoot = resolveRepoRoot()): HardGateResult {
  const shellDetails: string[] = [];
  const checks: Array<[string, string[]]> = [
    ['npm', ['--workspace', 'apps/web', 'run', 'typecheck']],
    ['npm', ['run', 'lint']],
    ['npm', ['--workspace', 'apps/web', 'run', 'test']],
  ];
  for (const [cmd, args] of checks) {
    const res = runCommandChecked(cmd, args, repoRoot);
    if (!res.ok && res.error) {
      shellDetails.push(res.error);
      break;
    }
  }
  return {
    name: 'repo_checks',
    passed: shellDetails.length === 0,
    details: shellDetails,
  };
}

/**
 * Runs all mandatory hard gates before accepting any declarative or TS improvement patch.
 * Fails fast on schema error, otherwise collects structured failure reasons for LLM retry feedback.
 */
export function runHardGates(options: RunHardGatesOptions): HardGateSuiteResult {
  const gates: HardGateResult[] = [];
  const failureReasons: string[] = [];

  // Gate 1: Declarative Zod schemas & ID reference integrity
  let parsedTuning: InvestorLifeTuningConfig | null = null;
  let compiledGeneratedEvents: LifeEventDefinition[] = [];
  const schemaDetails: string[] = [];

  const tuningRes = InvestorLifeTuningSchema.safeParse(options.rawTuning);
  if (!tuningRes.success) {
    for (const issue of tuningRes.error.issues) {
      schemaDetails.push(`tuning.json ${issue.path.join('.')}: ${issue.message}`);
    }
  } else {
    parsedTuning = tuningRes.data;
  }

  const eventsRes = DeclarativeLifeEventsArraySchema.safeParse(options.rawGeneratedEvents);
  if (!eventsRes.success) {
    for (const issue of eventsRes.error.issues) {
      schemaDetails.push(`generated-events.json ${issue.path.join('.')}: ${issue.message}`);
    }
  } else {
    compiledGeneratedEvents = compileDeclarativeEvents(eventsRes.data);
  }

  const allEvents = [...BASE_LIFE_EVENTS, ...compiledGeneratedEvents];
  const baseIds = new Set(BASE_LIFE_EVENTS.map((e) => e.id));
  for (const gen of compiledGeneratedEvents) {
    if (baseIds.has(gen.id)) {
      schemaDetails.push(`Generated event ID "${gen.id}" collides with a base event`);
    }
  }

  if (parsedTuning) {
    const choiceCatalog = new Map<string, Set<string>>();
    for (const ev of allEvents) {
      choiceCatalog.set(ev.id, new Set(ev.choices.map((c) => c.id)));
    }
    for (const evId of Object.keys(parsedTuning.eventWeightOverrides)) {
      if (!choiceCatalog.has(evId)) {
        schemaDetails.push(`eventWeightOverrides references unknown eventId "${evId}"`);
      }
    }
    for (const key of Object.keys(parsedTuning.choiceStatOverrides)) {
      const parts = key.split(':');
      const evId = parts[0];
      const chId = parts[1];
      if (parts.length !== 2 || !evId || !chId || !choiceCatalog.get(evId)?.has(chId)) {
        schemaDetails.push(`choiceStatOverrides references unknown "${key}"`);
      }
    }
  }

  const poolErrors = auditEventPoolIntegrity(allEvents);
  schemaDetails.push(...poolErrors);

  gates.push({
    name: 'declarative_schema',
    passed: schemaDetails.length === 0,
    details: schemaDetails,
  });
  if (schemaDetails.length > 0) {
    failureReasons.push(...schemaDetails.slice(0, 8));
    return { passed: false, gates, failureReasons };
  }

  // Gate 2: Exhaustive era anachronism audit across ALL historical years (1900~2026) + Hub actions
  const hubViolations = auditHubActionsQuality();
  const eraViolations = [
    ...auditEventsEraAnachronisms(allEvents, ERA_AUDIT_ALL_HISTORICAL_YEARS),
    ...hubViolations.filter((v) => v.kind === 'era_anachronism'),
  ];
  const eraDetails = eraViolations.map((v) => v.detail);
  gates.push({
    name: 'era_anachronisms',
    passed: eraDetails.length === 0,
    details: eraDetails.slice(0, 15),
  });
  if (eraDetails.length > 0) {
    failureReasons.push(...eraDetails.slice(0, 6));
  }

  // Gate 3: AGENTS.md writing compliance + age-copy consistency + anti-telegraphing + mobile label ergonomics across all events, hub actions, and all 60 endings
  const writingViolations = [
    ...auditEventWritingCompliance(allEvents),
    ...auditEventAgeCopyConsistency(allEvents),
    ...auditChoiceTelegraphing(allEvents),
    ...auditChoiceLabelErgonomics(allEvents),
    ...auditEndingsWritingCompliance(INVESTOR_LIFE_ENDINGS),
    ...hubViolations.filter((v) => v.kind !== 'era_anachronism'),
  ];
  const writingDetails = writingViolations.map((v) => v.detail);
  gates.push({
    name: 'writing_compliance',
    passed: writingDetails.length === 0,
    details: writingDetails.slice(0, 15),
  });
  if (writingDetails.length > 0) {
    failureReasons.push(...writingDetails.slice(0, 6));
  }

  // Gate 3.5: Stochastic choice preview honesty, double-entry accounting, state-context honesty & human common-sense dilemma audit
  const previewViolations = [
    ...auditChoicePreviewHonesty(allEvents),
    ...auditChoiceContextHonesty(allEvents),
  ];
  const humanDilemmaDetails = auditHumanCommonSenseDilemma(allEvents).map(
    (h) => `[human_dilemma:${h.kind}] ${h.eventId}:${h.choiceId} - ${h.detail}`,
  );
  const previewDetails = [...previewViolations.map((v) => v.detail), ...humanDilemmaDetails];
  gates.push({
    name: 'preview_honesty',
    passed: previewDetails.length === 0,
    details: previewDetails.slice(0, 15),
  });
  if (previewDetails.length > 0) {
    failureReasons.push(...previewDetails.slice(0, 6));
  }

  // Gate 4: 60 endings reachability + 200-seed simulation integrity + Cycle 10 outcomeText / cumulative-ledger / story-immersion meta-audit
  const endingErrors = verifyAll60EndingsReachable();
  const { simErrors, ledgerErrors } = run200SeedIntegritySimulation(
    parsedTuning!,
    compiledGeneratedEvents,
  );
  const outcomeAndStoryViolations = [
    ...auditOutcomeTextConsistency(allEvents),
    ...auditStoryImmersionConsistency(allEvents),
  ];
  const narrativeLedgerDetails = [
    ...outcomeAndStoryViolations.map((v) => v.detail),
    ...ledgerErrors,
  ];
  gates.push({
    name: 'narrative_and_ledger',
    passed: narrativeLedgerDetails.length === 0,
    details: narrativeLedgerDetails.slice(0, 15),
  });
  if (narrativeLedgerDetails.length > 0) {
    failureReasons.push(...narrativeLedgerDetails.slice(0, 6));
  }

  const integrityDetails = [...endingErrors, ...simErrors];
  gates.push({
    name: 'endings_and_integrity',
    passed: integrityDetails.length === 0,
    details: integrityDetails.slice(0, 10),
  });
  if (integrityDetails.length > 0) {
    failureReasons.push(...integrityDetails.slice(0, 6));
  }

  // Gate 5: Full repository typecheck + lint + test suite (when running against disk files)
  if (options.runShellChecks) {
    const root = options.repoRoot ?? resolveRepoRoot();
    const shellGate = runRepoShellHardGate(root);
    gates.push(shellGate);
    if (shellGate.details.length > 0) {
      failureReasons.push(...shellGate.details);
    }
  }

  return {
    passed: gates.every((g) => g.passed),
    gates,
    failureReasons,
  };
}
