import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  appendLifeArchiveRecord,
  ARCHIVE_STORAGE_KEY_V2,
  buildArchiveRecordFromState,
  LEGACY_CODEX_STORAGE_KEY_V1,
  readLifeArchive,
} from '../src/lib/investor-life/archive-storage.js';
import {
  BIRTH_TIER_IDS,
  generateBirthProfile,
  REGION_LIST,
} from '../src/lib/investor-life/birth.js';
import { inferRippleCategory } from '../src/lib/investor-life/cumulative-ledger.js';
import {
  buildButterflyReport,
  buildLifeSimResult,
  evaluateLifeEnding,
  INVESTOR_LIFE_ENDINGS,
} from '../src/lib/investor-life/endings.js';
import { classifyLifeAxis, composeOpenLifeEnding } from '../src/lib/investor-life/open-ending.js';
import {
  advanceLifeYears,
  ALL_LIFE_EVENTS,
  applyScaledStatDelta,
  buildLifeStateFromProfile,
  canQuickBuyHome,
  computeNetWorthMan,
  createInitialLifeState,
  getAvailableHubActions,
  getDefaultTimeStepYears,
  getVisibleChoices,
  normalizeAllocation,
  performHubAction,
  quickBuyHome,
  quickSellHome,
  resolveChoiceEffect,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
  withInvestorLifeRuntimeConfig,
} from '../src/lib/investor-life/engine.js';
import { resolveMarketYear } from '../src/lib/investor-life/market-timeline.js';
import {
  formatDecadeSubBand,
  formatKoreanNativeAgeBand,
  formatKoreanYoungAge,
} from '../src/lib/investor-life/era-context.js';
import {
  getBioAugmentMortalityMultiplier,
  getEraMedicineMultiplier,
} from '../src/lib/investor-life/mortality.js';
import {
  computeCalibratedSuccessProb,
  resolveContextualInvestEffect,
  resolveDebtRepayEffect,
  rollDeterministicOutcome,
} from '../src/lib/investor-life/choice-helpers.js';
import { ARC_EVENTS } from '../src/lib/investor-life/events-arcs.js';
import {
  AUDIT_ALL_FLAGS,
  auditChoiceContextHonesty,
  auditChoiceLabelErgonomics,
  auditChoicePreviewHonesty,
  auditChoiceTelegraphing,
  auditEndingsWritingCompliance,
  auditEventAgeCopyConsistency,
  auditEventsEraAnachronisms,
  auditEventWritingCompliance,
  auditHumanCommonSenseDilemma,
  auditOpenEndingConsistency,
  auditOutcomeTextConsistency,
  auditStoryImmersionConsistency,
  detectChoiceContextMismatch,
  detectKoreanParticleRoMismatch,
  ERA_AUDIT_ALL_HISTORICAL_YEARS,
  PRE_2000_FORBIDDEN,
  PRE_2010_FORBIDDEN,
} from '../src/lib/investor-life/quality-rules.js';
import { DEFAULT_INVESTOR_LIFE_TUNING } from '../src/lib/investor-life/tuning.js';
import type {
  EndingId,
  LifeEndReason,
  LifeEventDefinition,
  LifeSimState,
} from '../src/lib/investor-life/types.js';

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

describe('대한민국 개인 투자자 인생 시뮬레이션 엔진·이벤트 풀(230+)·10개 연작 아크·60개 결말 검증', () => {
  it('300종 이상 고유 이벤트 풀의 ID 중복 0건, 0~132세 유효 연령, 사건당 3~5개 선택지, 상시 3개 이상 선택 가능 및 4지선다 확장을 보장한다', () => {
    expect(ALL_LIFE_EVENTS.length).toBeGreaterThanOrEqual(300);

    let unconditional4ChoiceCount = 0;
    let conditionalChoiceCount = 0;
    const idSet = new Set<string>();
    for (const ev of ALL_LIFE_EVENTS) {
      expect(idSet.has(ev.id), `Duplicate event id: ${ev.id}`).toBe(false);
      idSet.add(ev.id);

      expect(ev.minAge).toBeGreaterThanOrEqual(0);
      expect(ev.maxAge).toBeLessThanOrEqual(132);
      expect(ev.minAge).toBeLessThanOrEqual(ev.maxAge);

      expect(ev.choices.length, `Event ${ev.id} choice count`).toBeGreaterThanOrEqual(3);
      expect(ev.choices.length, `Event ${ev.id} choice count`).toBeLessThanOrEqual(5);

      const unconditionalChoices = ev.choices.filter((c) => !c.condition);
      const conditionalChoices = ev.choices.filter((c) => Boolean(c.condition));
      if (unconditionalChoices.length >= 4) unconditional4ChoiceCount += 1;
      conditionalChoiceCount += conditionalChoices.length;
      expect(
        unconditionalChoices.length,
        `Event ${ev.id} unconditional choices must be >= 3`,
      ).toBeGreaterThanOrEqual(3);

      const choiceIds = new Set(ev.choices.map((c) => c.id));
      expect(choiceIds.size, `Duplicate choice id in ${ev.id}`).toBe(ev.choices.length);
    }

    expect(unconditional4ChoiceCount).toBeGreaterThanOrEqual(45);
    expect(conditionalChoiceCount).toBeGreaterThanOrEqual(50);
  });

  it('200개 다양한 출생 시드 완주에서 중복 사건 0건, NaN/Infinity 0건, 배분 합계 100% 불변식을 만족한다', () => {
    const cohortsSeen = new Set<string>();
    const regionsSeen = new Set<string>();
    const endingsReachedNaturally = new Set<EndingId>();

    for (let i = 1; i <= 200; i += 1) {
      let state = startPlayingLife(createInitialLifeState(i * 1103515245 + 12345));
      cohortsSeen.add(state.profile.cohortId);
      regionsSeen.add(state.profile.birthRegion);

      const seenInRun = new Set<string>();
      let turns = 0;

      while (state.phase === 'playing' && turns < 260) {
        if (state.currentEvent) {
          const ev = state.currentEvent;
          expect(seenInRun.has(ev.id), `Repeated event ${ev.id} in seed ${i} at age ${state.age}`).toBe(false);
          seenInRun.add(ev.id);

          const choices = getVisibleChoices(ev, state, state.currentMarket);
          expect(choices.length).toBeGreaterThanOrEqual(3);

          // Vary strategy across seeds to cover diverse branches
          const choiceIdx = (i + turns) % choices.length;
          state = resolveYearlyChoice(state, choices[choiceIdx]!.id);
        } else {
          expect(state.turnMode).toBe('hub');
          const playable = getAvailableHubActions(state).filter((a) => !a.disabled && !a.alreadyUsed);
          if (state.actionsRemaining > 0 && playable.length > 0 && turns % 2 === 0) {
            state = performHubAction(state, playable[(i + turns) % playable.length]!.id);
          } else {
            state = advanceLifeYears(state, getDefaultTimeStepYears(state.age));
          }
        }
        turns += 1;

        const allocSum =
          state.allocation.cashPct +
          state.allocation.krStockPct +
          state.allocation.usStockPct +
          state.allocation.highRiskPct;
        expect(allocSum).toBe(100);
        expect(state.cashMan).toBeGreaterThanOrEqual(0);
        expect(state.krStockMan).toBeGreaterThanOrEqual(0);
        expect(state.usStockMan).toBeGreaterThanOrEqual(0);
        expect(state.highRiskMan).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(computeNetWorthMan(state))).toBe(true);
      }

      expect(state.phase).toBe('ended');
      expect(state.result).not.toBeNull();
      expect(state.netWorthHistory.length).toBeGreaterThanOrEqual(2);
      const lastPoint = state.netWorthHistory[state.netWorthHistory.length - 1]!;
      expect(lastPoint.netWorthMan).toBe(state.result!.finalNetWorthMan);
      expect(auditOpenEndingConsistency([state])).toEqual([]);
      endingsReachedNaturally.add(state.result!.ending.id);
    }

    expect(cohortsSeen.size).toBe(8);
    expect(regionsSeen.size).toBe(5);
    expect(endingsReachedNaturally.size).toBeGreaterThanOrEqual(10);
  }, 20_000);

  it('0세 출생부터 유년기 경제 선택이 10대 후속 사건과 20대 커리어·나비효과 리포트로 실제 연결된다', () => {
    const { profile, nextRngState } = generateBirthProfile(424242);
    const controlledProfile = {
      ...profile,
      birthYear: 1995,
      birthRegion: 'seoul_other' as const,
      birthTier: 'middle' as const,
    };
    let state = buildLifeStateFromProfile(controlledProfile, nextRngState, 'playing');
    expect(state.age).toBe(0);
    // Era-safety automatically picks a 1995-valid opening scene (never fixed doljabi or pre-1974 hanok opening)
    expect(state.currentEvent?.id.startsWith('opening_0_')).toBe(true);
    expect(state.currentEvent?.id).not.toBe('youth_0_birth_cradle');

    // Advance opening scene -> lands on age 10 formative scene
    let guard = 0;
    while (state.phase === 'playing' && state.age < 10 && guard < 10 && state.currentEvent) {
      const ch = getVisibleChoices(state.currentEvent, state, state.currentMarket)[0]!;
      state = resolveYearlyChoice(state, ch.id);
      guard += 1;
    }
    expect(state.age).toBe(10);
    expect(state.currentEvent?.id).toBe('youth_10_new_year_money');

    // Choose buying first stock at age 10 -> sets childhood_shareholder & advances to teen scene
    state = resolveYearlyChoice(state, 'buy_first_stock');
    expect(state.flags).toContain('childhood_shareholder');
    expect(state.krStockMan).toBeGreaterThan(0);
    expect(state.age).toBeGreaterThanOrEqual(17);
    expect(state.currentEvent).not.toBeNull();
    const teenChoices = getVisibleChoices(state.currentEvent!, state, state.currentMarket);
    state = resolveYearlyChoice(state, teenChoices[0]!.id);
    expect(state.age).toBe(20);
    expect(state.turnMode).toBe('hub');
    expect(state.flags).toContain('childhood_shareholder');

    // Verify quick portfolio rebalance and home buy/sell accounting at age 20+
    const adultBase: LifeSimState = {
      ...state,
      age: 30,
      year: 2025,
      cashMan: 35000,
      krStockMan: 10000,
      usStockMan: 15000,
      highRiskMan: 0,
      housing: 'jeonse',
    };
    const beforeLiquid =
      adultBase.cashMan + adultBase.krStockMan + adultBase.usStockMan + adultBase.highRiskMan;
    const rebalanced = updatePortfolioAllocation(adultBase, {
      cashPct: 10,
      krStockPct: 20,
      usStockPct: 65,
      highRiskPct: 5,
    });
    const afterLiquid =
      rebalanced.cashMan + rebalanced.krStockMan + rebalanced.usStockMan + rebalanced.highRiskMan;
    expect(afterLiquid).toBe(beforeLiquid);
    expect(rebalanced.allocation).toEqual({
      cashPct: 10,
      krStockPct: 20,
      usStockPct: 65,
      highRiskPct: 5,
    });

    const buyInfo = canQuickBuyHome(rebalanced);
    expect(buyInfo.canBuy).toBe(true);
    const bought = quickBuyHome(rebalanced);
    expect(bought.housing).toBe('owner');
    expect(bought.homeValueMan).toBe(buyInfo.priceMan);
    expect(bought.mortgageDebtMan).toBeGreaterThan(0);

    const sold = quickSellHome(bought);
    expect(sold.housing).toBe('jeonse');
    expect(sold.homeValueMan).toBe(0);
    expect(sold.mortgageDebtMan).toBe(0);

    // Allocation normalizer edge cases
    const zeroNorm = normalizeAllocation({ cashPct: 0, krStockPct: 0, usStockPct: 0, highRiskPct: 0 });
    expect(zeroNorm.cashPct + zeroNorm.krStockPct + zeroNorm.usStockPct + zeroNorm.highRiskPct).toBe(100);
  });

  it('출생 지역에 따라 강남·지방 전용 사건과 상경 분기가 실제로 다르게 출현한다', () => {
    const { profile, nextRngState } = generateBirthProfile(1001);
    const gangnamState = buildLifeStateFromProfile(
      { ...profile, birthYear: 1992, birthRegion: 'seoul_gangnam', birthTier: 'upper' },
      nextRngState,
      'playing',
    );
    const ruralState = buildLifeStateFromProfile(
      { ...profile, birthYear: 1992, birthRegion: 'rural_town', birthTier: 'middle' },
      nextRngState,
      'playing',
    );

    const runToAge20 = (init: LifeSimState) => {
      let cur = init;
      const ids: string[] = [];
      while (cur.phase === 'playing' && cur.age < 20 && cur.currentEvent) {
        ids.push(cur.currentEvent.id);
        const choices = getVisibleChoices(cur.currentEvent, cur, cur.currentMarket);
        cur = resolveYearlyChoice(cur, choices[0]!.id);
      }
      return ids;
    };

    const gangnamIds = runToAge20(gangnamState);
    const ruralIds = runToAge20(ruralState);

    expect(gangnamIds.some((id) => id.includes('gangnam'))).toBe(true);
    expect(ruralIds.some((id) => id.includes('rural'))).toBe(true);
    expect(gangnamIds).not.toEqual(ruralIds);
  });

  it('60개 인생 결말(일반 31, 특수 16, 히든 13)이 모두 도달 가능하며 데드 결말이 0건이다', () => {
    expect(INVESTOR_LIFE_ENDINGS).toHaveLength(60);
    expect(INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'general')).toHaveLength(31);
    expect(INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'special')).toHaveLength(16);
    expect(INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'hidden')).toHaveLength(13);

    const baseProfile = generateBirthProfile(555).profile;
    const midSeoul = {
      ...baseProfile,
      birthYear: 1986,
      birthTier: 'middle' as const,
      birthRegion: 'seoul_other' as const,
    };
    const cases: Array<{ expected: EndingId; state: LifeSimState; reason: LifeEndReason }> = [
      // Hidden 13
      {
        expected: 'early_fire_quiet',
        reason: 'natural_passing',
        state: makeBaseEndedState({ age: 78, flags: ['early_fire_accepted'], cashMan: 110000 }),
      },
      {
        expected: 'bottom_comeback_compound',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthTier: 'bottom10' },
          usStockMan: 110000,
        }),
      },
      {
        expected: 'childhood_shareholder_50y',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['childhood_shareholder'],
          krStockMan: 22000,
          usStockMan: 22000,
        }),
      },
      {
        expected: 'margin_night_bankrupt',
        reason: 'natural_passing',
        state: makeBaseEndedState({ cashMan: 0, krStockMan: 0, usStockMan: 0, otherDebtMan: 15000 }),
      },
      {
        expected: 'fulltime_trader_solitude',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          career: 'fulltime_trader',
          flags: ['fulltime_trader'],
          usStockMan: 35000,
        }),
      },
      {
        expected: 'arc_startup_exit',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_startup_success'],
          cashMan: 40000,
          usStockMan: 30000,
        }),
      },
      {
        expected: 'arc_contrarian_cycle_master',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_leverage_success'],
          stats: { career: 55, literacy: 72, happiness: 58, health: 62 },
          cashMan: 20000,
          usStockMan: 25000,
        }),
      },
      {
        expected: 'arc_conviction_tenbagger',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_value_success'],
          cashMan: 20000,
          usStockMan: 25000,
        }),
      },
      {
        expected: 'multi_cycle_all_weather',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['all_weather_builder'],
          crashesSurvived: 2,
          cashMan: 15000,
          krStockMan: 15000,
          usStockMan: 26000,
        }),
      },
      {
        expected: 'angel_network_patron',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['angel_backer'],
          stats: { career: 68, literacy: 66, happiness: 55, health: 60 },
          cashMan: 25000,
          krStockMan: 15000,
          usStockMan: 25000,
        }),
      },
      {
        expected: 'solo_global_nomad',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          housing: 'monthly_rent',
          flags: ['global_nomad_track'],
          cashMan: 12000,
          usStockMan: 24000,
        }),
      },
      {
        expected: 'quiet_millionaire_minimalist',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          annualLivingCostMan: 1720,
          cashMan: 30000,
          krStockMan: 20000,
          usStockMan: 55000,
        }),
      },
      {
        expected: 'phoenix_debt_comeback',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          lowestNetWorthMan: -2500,
          cashMan: 20000,
          usStockMan: 20000,
        }),
      },
      // Special 12
      {
        expected: 'imf_survivor_builder',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthYear: 1972 },
          currentRegion: 'seoul_other',
          flags: ['survived_imf'],
          housing: 'owner',
          homeValueMan: 50000,
          cashMan: 15000,
        }),
      },
      {
        expected: 'regional_to_seoul_roots',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthRegion: 'rural_town' },
          currentRegion: 'seoul_other',
          housing: 'owner',
          homeValueMan: 55000,
        }),
      },
      {
        expected: 'hometown_compound_freedom',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthRegion: 'regional_metro' },
          currentRegion: 'regional_metro',
          usStockMan: 40000,
          cashMan: 15000,
        }),
      },
      {
        expected: 'gangnam_own_pace',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthRegion: 'seoul_gangnam' },
          currentRegion: 'seoul_gangnam',
          stats: { career: 60, literacy: 60, happiness: 82, health: 78 },
        }),
      },
      {
        expected: 'yeonkkeul_wave_survivor',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthYear: 1991 },
          currentRegion: 'seoul_other',
          flags: ['yeonkkeul_buyer'],
          housing: 'owner',
          homeValueMan: 42000,
        }),
      },
      {
        expected: 'genz_us_ai_builder',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthYear: 2000 },
          currentRegion: 'seoul_other',
          flags: ['us_stock_believer'],
          usStockMan: 32000,
        }),
      },
      {
        expected: 'suburb_commuter_pillar',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthRegion: 'metro_suburb' },
          currentRegion: 'metro_suburb',
          flags: ['married', 'has_child'],
          cashMan: 25000,
          usStockMan: 25000,
        }),
      },
      {
        expected: 'arc_reconstruction_jackpot',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_realestate_success'],
          housing: 'owner',
          homeValueMan: 55000,
        }),
      },
      {
        expected: 'arc_global_dollar_settler',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_global_success'],
          usStockMan: 45000,
        }),
      },
      {
        expected: 'arc_corporate_executive',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_corporate_success'],
          cashMan: 25000,
          usStockMan: 25000,
        }),
      },
      {
        expected: 'arc_family_shield_balance',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_family_success'],
          stats: { career: 55, literacy: 55, happiness: 68, health: 65 },
          cashMan: 15000,
          krStockMan: 10000,
          usStockMan: 10000,
        }),
      },
      {
        expected: 'arc_solo_business_owner',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_side_success'],
          cashMan: 20000,
          usStockMan: 20000,
        }),
      },
      {
        expected: 'arc_cashflow_architect',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_dividend_success'],
          cashMan: 12000,
          krStockMan: 12000,
          usStockMan: 16000,
        }),
      },
      {
        expected: 'arc_second_act_master',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_pivot_success'],
          cashMan: 15000,
          usStockMan: 15000,
        }),
      },
      {
        expected: 'rural_return_homesteader',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'rural_town',
          flags: ['rural_homestead'],
          stats: { career: 55, literacy: 55, happiness: 70, health: 68 },
        }),
      },
      {
        expected: 'multi_home_rent_landlord',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['rental_landlord'],
          housing: 'owner',
          homeValueMan: 50000,
          cashMan: 10000,
        }),
      },
      // General 31
      {
        expected: 'health_cost_retirement',
        reason: 'health_passing',
        state: makeBaseEndedState({
          stats: { career: 70, literacy: 60, happiness: 40, health: 0 },
          cashMan: 45000,
        }),
      },
      {
        expected: 'startup_game_changer',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          career: 'startup_founder',
          flags: ['startup_founder'],
          cashMan: 65000,
          usStockMan: 15000,
        }),
      },
      {
        expected: 'high_birth_slipped',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthTier: 'top5' },
          currentRegion: 'seoul_other',
          cashMan: 5000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'high_birth_steward',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...midSeoul, birthTier: 'upper' },
          currentRegion: 'seoul_other',
          cashMan: 40000,
          krStockMan: 40000,
          usStockMan: 50000,
        }),
      },
      {
        expected: 'arc_startup_debt_closure',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_startup_fail'],
          cashMan: 12000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'arc_jeonse_trap_wipeout',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_realestate_fail'],
          cashMan: 10000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'arc_returnee_restart',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_global_fail'],
          cashMan: 15000,
          krStockMan: 5000,
          usStockMan: 10000,
        }),
      },
      {
        expected: 'arc_midlife_layoff_pivot',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_corporate_fail'],
          cashMan: 15000,
          krStockMan: 5000,
          usStockMan: 10000,
        }),
      },
      {
        expected: 'arc_fomo_burnout_scar',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_leverage_fail'],
          cashMan: 10000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'arc_family_burden_thin_retire',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_family_fail'],
          cashMan: 10000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'arc_self_employed_squeeze',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_side_fail'],
          cashMan: 12000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'arc_yield_trap_erosion',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_dividend_fail'],
          cashMan: 10000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'arc_pivot_sunk_cost',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_pivot_fail'],
          cashMan: 12000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'arc_value_trap_lesson',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['arc_value_fail'],
          cashMan: 10000,
          krStockMan: 5000,
          usStockMan: 5000,
        }),
      },
      {
        expected: 'scam_proof_defender',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          scamsDodged: 3,
          stats: { career: 55, literacy: 80, happiness: 55, health: 65 },
        }),
      },
      {
        expected: 'three_crash_survivor',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          crashesSurvived: 4,
          cashMan: 26000,
          krStockMan: 10000,
          usStockMan: 14000,
        }),
      },
      {
        expected: 'dividend_pension_retiree',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['dividend_builder'],
          cashMan: 26000,
          krStockMan: 10000,
          usStockMan: 14000,
        }),
      },
      {
        expected: 'stock_focus_renter',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          housing: 'monthly_rent',
          krStockMan: 22000,
          usStockMan: 24000,
        }),
      },
      {
        expected: 'debt_free_home_peace',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          housing: 'owner',
          homeValueMan: 45000,
          mortgageDebtMan: 0,
          stats: { career: 55, literacy: 55, happiness: 78, health: 65 },
        }),
      },
      {
        expected: 'career_salary_climber',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          stats: { career: 84, literacy: 55, happiness: 55, health: 65 },
          annualIncomeMan: 9500,
        }),
      },
      {
        expected: 'freelance_craft_veteran',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          career: 'freelancer',
          flags: ['freelance_veteran'],
          cashMan: 10000,
          krStockMan: 10000,
          usStockMan: 10000,
        }),
      },
      {
        expected: 'knowledge_creator_author',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['knowledge_author'],
          stats: { career: 55, literacy: 68, happiness: 55, health: 60 },
          cashMan: 10000,
          krStockMan: 10000,
          usStockMan: 10000,
        }),
      },
      {
        expected: 'public_servant_steady',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          career: 'public_servant',
          flags: ['public_track'],
        }),
      },
      {
        expected: 'late_bloomer_40s',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['late_awakening'],
          cashMan: 20000,
          usStockMan: 20000,
        }),
      },
      {
        expected: 'family_and_time_first',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['married'],
          stats: { career: 55, literacy: 55, happiness: 84, health: 70 },
        }),
      },
      {
        expected: 'ordinary_salary_billion',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          housing: 'owner',
          homeValueMan: 70000,
          mortgageDebtMan: 5000,
          cashMan: 20000,
          krStockMan: 10000,
          usStockMan: 15000,
          stats: { career: 55, literacy: 55, happiness: 52, health: 60 },
        }),
      },
      {
        expected: 'inflation_eroded_saver',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          housing: 'jeonse',
          allocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
          cashMan: 16000,
          krStockMan: 2000,
          usStockMan: 2000,
        }),
      },
      {
        expected: 'safety_deposit_citizen',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          housing: 'jeonse',
          allocation: { cashPct: 75, krStockPct: 10, usStockPct: 15, highRiskPct: 0 },
          cashMan: 26000,
          krStockMan: 3000,
          usStockMan: 3000,
        }),
      },
      {
        expected: 'debt_recovery_rebuilder',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          flags: ['debt_rebuilder'],
          lowestNetWorthMan: -800,
          otherDebtMan: 0,
          cashMan: 8000,
          krStockMan: 6000,
          usStockMan: 6000,
        }),
      },
      {
        expected: 'thin_retirement_working_60s',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          housing: 'jeonse',
          cashMan: 4000,
          krStockMan: 4000,
          usStockMan: 4000,
        }),
      },
      {
        expected: 'steady_ordinary_life',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: midSeoul,
          currentRegion: 'seoul_other',
          cashMan: 8000,
          krStockMan: 8000,
          usStockMan: 8000,
        }),
      },
    ];

    const reached = new Set<EndingId>();
    for (const c of cases) {
      const result = evaluateLifeEnding(c.state, c.reason);
      expect(result.id, `Expected ending ${c.expected}`).toBe(c.expected);
      reached.add(result.id);
    }
    expect(reached.size).toBe(60);
  });

  it('10개 멀티챕터 연작 아크가 Stage 1 -> Stage 2 -> Stage 3/4로 예약·분기되고 판당 최대 2개 아크로 제한된다', () => {
    expect(ARC_EVENTS).toHaveLength(35);
    const stage1Events = ARC_EVENTS.filter((e) => !e.isScheduledOnly);
    const followUpEvents = ARC_EVENTS.filter((e) => e.isScheduledOnly);
    expect(stage1Events).toHaveLength(10);
    expect(followUpEvents).toHaveLength(25);

    const { profile, nextRngState } = generateBirthProfile(70707);
    const base = buildLifeStateFromProfile(
      { ...profile, birthYear: 1990, birthRegion: 'seoul_other', birthTier: 'middle' },
      nextRngState,
      'playing',
    );
    const startupS1 = ARC_EVENTS.find((e) => e.id === 'arc_startup_s1_founding')!;
    const market2018 = resolveMarketYear(2018, 'expansion', 123).market;
    let state: LifeSimState = {
      ...base,
      age: 28,
      year: 2018,
      career: 'tech_it',
      annualIncomeMan: 5500,
      cashMan: 6000,
      currentMarket: market2018,
      currentEvent: startupS1,
    };

    // Stage 1 enters arc_startup and schedules Stage 2 three years later
    state = resolveYearlyChoice(state, 'arc_startup_cofound_lean');
    expect(state.activeArcIds).toContain('arc_startup');
    expect(state.flags).toContain('arc_startup_active');
    expect(state.scheduledEvents.some((s) => s.eventId === 'arc_startup_s2_crunch' && s.targetAge === 31)).toBe(
      true,
    );

    // Advance through Hub & scheduled years until Stage 2 -> Stage 3 -> Stage 4 fire via scheduler
    const triggeredArcStages: string[] = [];
    for (let step = 0; step < 30 && state.phase === 'playing'; step += 1) {
      if (state.currentEvent) {
        const ev = state.currentEvent;
        if (ev.id.startsWith('arc_startup_s')) {
          triggeredArcStages.push(ev.id);
        }
        const choices = getVisibleChoices(ev, state, state.currentMarket);
        state = resolveYearlyChoice(state, choices[0]!.id);
      } else {
        state = advanceLifeYears(state, 2);
      }
    }

    expect(triggeredArcStages).toContain('arc_startup_s2_crunch');
    expect(triggeredArcStages).toContain('arc_startup_s3_inflection');
    expect(triggeredArcStages).toContain('arc_startup_s4_settlement');
    expect(
      state.flags.includes('arc_startup_success') || state.flags.includes('arc_startup_fail'),
    ).toBe(true);

    // Once activeArcIds.length >= 2, no 3rd Stage 1 arc can be entered
    const cappedState: LifeSimState = {
      ...base,
      age: 34,
      year: 2024,
      career: 'conglomerate',
      activeArcIds: ['arc_startup', 'arc_global'],
    };
    for (const s1 of stage1Events) {
      expect(s1.condition?.(cappedState, cappedState.currentMarket)).toBe(false);
    }

    // Verify new arc_value_conviction schedules Stage 2 -> Stage 3 and resolves cleanly
    const valueS1 = ARC_EVENTS.find((e) => e.id === 'arc_val_s1_discovery')!;
    let valueState: LifeSimState = {
      ...base,
      age: 31,
      year: 2021,
      career: 'conglomerate',
      annualIncomeMan: 6000,
      cashMan: 6500,
      krStockMan: 2500,
      usStockMan: 2500,
      currentMarket: resolveMarketYear(2021, 'expansion', 321).market,
      currentEvent: valueS1,
    };
    valueState = resolveYearlyChoice(valueState, 'arc_val_deep_bet');
    expect(valueState.activeArcIds).toContain('arc_value_conviction');
    expect(valueState.flags).toContain('arc_value_active');
    const triggeredValueStages: string[] = [];
    for (let step = 0; step < 26 && valueState.phase === 'playing'; step += 1) {
      if (valueState.currentEvent) {
        const ev = valueState.currentEvent;
        if (ev.id.startsWith('arc_val_s')) {
          triggeredValueStages.push(ev.id);
        }
        const choices = getVisibleChoices(ev, valueState, valueState.currentMarket);
        valueState = resolveYearlyChoice(valueState, choices[0]!.id);
      } else {
        valueState = advanceLifeYears(valueState, 2);
      }
    }
    expect(triggeredValueStages).toContain('arc_val_s2_drawdown');
    expect(triggeredValueStages).toContain('arc_val_s3_verdict');
    expect(
      valueState.flags.includes('arc_value_success') ||
        valueState.flags.includes('arc_value_fail'),
    ).toBe(true);
  });

  it('고위험 확률 선택지는 시드 결정성과 isPreview 봇 투시 차단을 보장하고, 공짜 주식·부채 탕감을 원천 차단한다', () => {
    const base = startPlayingLife(createInitialLifeState(202607));
    const outcomes = new Set<string>();

    for (let seed = 1; seed <= 80; seed += 1) {
      const s = { ...base, age: 32, profile: { ...base.profile, seed } };
      const params = {
        state: s,
        eventId: 'test_gamble',
        choiceId: 'bold_bet',
        successProb: 0.45,
        preview: { debtDeltaMan: 1000, outcomeText: 'preview_neutral' },
        success: { windfallCashMan: 5000, outcomeText: 'win_branch' },
        failure: { cashDeltaMan: -3000, outcomeText: 'lose_branch' },
      };

      // Deterministic repeatability
      const first = rollDeterministicOutcome(params);
      const second = rollDeterministicOutcome(params);
      expect(first).toEqual(second);
      outcomes.add(first.outcomeText ?? '');

      // Preview must NEVER leak win/lose outcome
      const preview = rollDeterministicOutcome({ ...params, ctx: { isPreview: true } });
      expect(preview).toEqual(params.preview);

      // Force outcomes for dual-branch quality audits
      expect(rollDeterministicOutcome({ ...params, ctx: { forceOutcome: 'success' } })).toEqual(
        params.success,
      );
      expect(rollDeterministicOutcome({ ...params, ctx: { forceOutcome: 'failure' } })).toEqual(
        params.failure,
      );
    }
    expect(outcomes.has('win_branch')).toBe(true);
    expect(outcomes.has('lose_branch')).toBe(true);

    // Contextual invest strictly shifts from cashMan (zero free equity creation)
    const thinCashState: LifeSimState = {
      ...base,
      age: 30,
      year: 2024,
      cashMan: 250,
      usStockMan: 1000,
      otherDebtMan: 0,
    };
    const thinEff = resolveContextualInvestEffect({
      state: thinCashState,
      market: thinCashState.currentMarket,
      targetBucket: 'usStockMan',
      amountMan: 1500,
      minBufferMan: 600,
      successText: '정상 매수',
    });
    expect((thinEff.usStockDeltaMan ?? 0) + (thinEff.cashDeltaMan ?? 0)).toBeLessThanOrEqual(0);
    expect(thinEff.usStockDeltaMan ?? 0).toBeLessThanOrEqual(thinCashState.cashMan);

    // Contextual debt repay never erases debt beyond available cash (zero free debt printing)
    const lowCashDebtState: LifeSimState = {
      ...base,
      age: 32,
      cashMan: 200,
      otherDebtMan: 5000,
    };
    const repayEff = resolveDebtRepayEffect({
      state: lowCashDebtState,
      market: lowCashDebtState.currentMarket,
      maxRepayMan: 3000,
      successText: '상환 완료',
    });
    expect(Math.abs(repayEff.debtDeltaMan ?? 0)).toBeLessThanOrEqual(lowCashDebtState.cashMan);
    expect(repayEff.cashDeltaMan ?? 0).toBe(repayEff.debtDeltaMan ?? 0);

    // Engine-level double-entry guard: adult equity addition without explicit cash/debt outflow transfers strictly from cashMan
    const synthEvent = {
      id: 'test_double_entry_equity',
      category: 'market' as const,
      minAge: 20,
      maxAge: 59,
      title: '복식부기 검증',
      description: '현금 한도 내 자산 이동만 허용합니다.',
      choices: [
        {
          id: 'c1',
          label: '주식 편입',
          detail: '현금에서 주식 이동',
          effect: { krStockDeltaMan: 2000 },
        },
        {
          id: 'c2',
          label: '부채 상환',
          detail: '현금에서 부채 상환',
          effect: { debtDeltaMan: -2000 },
        },
        {
          id: 'c3',
          label: '유지',
          detail: '유지',
          effect: {},
        },
      ],
    };
    const neutralMarket = {
      ...base.currentMarket,
      kospiPct: 3.72,
      usStockKrwPct: 4.18,
      highRiskPct: 5.3,
      depositRatePct: 2.36,
      inflationPct: 2.0,
      loanRatePct: 4.0,
    };
    const adultLowCash: LifeSimState = {
      ...base,
      age: 28,
      year: 2024,
      currentRegion: 'seoul_other',
      career: 'sme_office',
      housing: 'parents',
      annualIncomeMan: 2000,
      annualLivingCostMan: 2500,
      allocation: { cashPct: 100, krStockPct: 0, usStockPct: 0, highRiskPct: 0 },
      cashMan: 400,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 3000,
      currentMarket: neutralMarket,
      currentEvent: synthEvent,
    };
    const afterEquity = resolveYearlyChoice(adultLowCash, 'c1');
    // Only up to 400 cash could move into krStock (not 2000 minted out of thin air)
    expect(afterEquity.krStockMan).toBeLessThanOrEqual(400);

    const afterRepay = resolveYearlyChoice(adultLowCash, 'c2');
    // Could repay at most 400 from cashMan (debt cannot drop by 2000 for free)
    expect(afterRepay.otherDebtMan).toBeGreaterThanOrEqual(2600);

    // Dual-branch writing & endings compliance across all 222+ events and 46 endings
    expect(auditEventWritingCompliance(ALL_LIFE_EVENTS)).toEqual([]);
    expect(auditEndingsWritingCompliance(INVESTOR_LIFE_ENDINGS)).toEqual([]);
  });

  it('19세 학자금 회피 일관성, 이자 선차감, 51세 조기 FIRE, 리밸런싱 후 공짜주식 차단, 저현금 아크 플래그 및 아크 나비효과 보존을 보장한다', () => {
    const { profile, nextRngState } = generateBirthProfile(123456);
    const b10Profile = {
      ...profile,
      birthYear: 1995,
      birthTier: 'bottom10' as const,
      birthRegion: 'seoul_other' as const,
    };
    const b10Base = buildLifeStateFromProfile(b10Profile, nextRngState, 'playing');

    // 1. Choosing work_avoid_student_loan at age 19 must NOT slap automatic student loan debt
    const loanEv = ALL_LIFE_EVENTS.find((e) => e.id === 'youth_19_first_account_loan')!;
    const age19State: LifeSimState = {
      ...b10Base,
      age: 19,
      year: 2014,
      cashMan: 100,
      otherDebtMan: 0,
      currentEvent: loanEv,
    };
    const afterAvoidLoan = resolveYearlyChoice(age19State, 'work_avoid_student_loan');
    expect(afterAvoidLoan.flags).toContain('avoided_student_loan');
    expect(afterAvoidLoan.otherDebtMan).toBe(0);

    // 2. Mandatory otherInterest must be deducted BEFORE discretionary lifestyle / filial spending
    const neutralMkt = {
      ...b10Base.currentMarket,
      kospiPct: 2.0,
      usStockKrwPct: 2.0,
      highRiskPct: 2.0,
      depositRatePct: 2.5,
      loanRatePct: 8.0,
      inflationPct: 2.0,
    };
    const quietEvent = ALL_LIFE_EVENTS.find((e) => e.id === 'life_general_sleep_routine')!;
    const indebtedPublicServant: LifeSimState = {
      ...b10Base,
      age: 26,
      year: 2021,
      career: 'public_servant',
      housing: 'parents',
      annualIncomeMan: 3450,
      annualLivingCostMan: 2500,
      cashMan: 0,
      otherDebtMan: 4600,
      currentMarket: neutralMkt,
      currentEvent: quietEvent,
    };
    const afterOneYear = resolveYearlyChoice(indebtedPublicServant, quietEvent.choices[0]!.id);
    // Debt must NOT grow when income (3450) exceeds living (2380) + interest (~391)
    expect(afterOneYear.otherDebtMan).toBeLessThanOrEqual(indebtedPublicServant.otherDebtMan);

    // 3. Early FIRE at age 51 now continues playing as retired instead of terminating immediately
    const fireEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_fire_10eok_offer')!;
    expect(fireEv.maxAge).toBe(51);
    const fireState: LifeSimState = {
      ...b10Base,
      age: 51,
      year: 2046,
      cashMan: 40000,
      usStockMan: 70000,
      stats: { career: 70, literacy: 75, happiness: 70, health: 70 },
      currentEvent: fireEv,
    };
    const afterFire = resolveYearlyChoice(fireState, 'accept_early_fire');
    expect(afterFire.phase).toBe('playing');
    expect(afterFire.career).toBe('retired');
    expect(afterFire.annualIncomeMan).toBe(0);
    expect(afterFire.flags).toContain('early_fire_accepted');
    expect(evaluateLifeEnding(afterFire, 'natural_passing').id).toBe('early_fire_quiet');

    // 4. arc_lev_cut_loss returns partial cash proceeds instead of burning 100% of trimmed highRisk
    const levS2 = ARC_EVENTS.find((e) => e.id === 'arc_leverage_s2_whipsaw')!;
    const cutLoss = levS2.choices.find((c) => c.id === 'arc_lev_cut_loss')!;
    const cutEff = resolveChoiceEffect(levS2.id, cutLoss, { ...b10Base, highRiskMan: 5000 }, neutralMkt);
    expect(cutEff.highRiskDeltaMan).toBe(-2750);
    expect(cutEff.cashDeltaMan).toBeGreaterThan(1500);

    // 5. market_single_stock_crash:check_moat_shift_etf cannot mint free US stock if krStockMan was rebalanced to 0
    const singleCrash = ALL_LIFE_EVENTS.find((e) => e.id === 'market_single_stock_crash')!;
    const shiftChoice = singleCrash.choices.find((c) => c.id === 'check_moat_shift_etf')!;
    const zeroKrEff = resolveChoiceEffect(singleCrash.id, shiftChoice, { ...b10Base, krStockMan: 0 }, neutralMkt);
    expect(zeroKrEff.krStockDeltaMan).toBe(0);
    expect(zeroKrEff.usStockDeltaMan).toBe(0);

    // 6. Low-cash arc_global_frugal_fx preserves arc_global_visa_ok flag
    const globalS2 = ARC_EVENTS.find((e) => e.id === 'arc_global_s2_visa')!;
    const frugalFx = globalS2.choices.find((c) => c.id === 'arc_global_frugal_fx')!;
    const lowCashGlobal = resolveChoiceEffect(
      globalS2.id,
      frugalFx,
      { ...b10Base, cashMan: 100, stats: { career: 60, literacy: 60, happiness: 60, health: 60 } },
      neutralMkt,
    );
    expect(lowCashGlobal.addFlags).toContain('arc_global_visa_ok');

    // 7. buildButterflyReport preserves completed multi-chapter arc turning points even with 5+ childhood habits
    const crowdedButterfly = buildButterflyReport({
      ...b10Base,
      flags: [
        'childhood_shareholder',
        'econ_club',
        'resell_hustler',
        'allowance_ledger',
        'top_university',
        'arc_startup_success',
      ],
    });
    expect(crowdedButterfly).toHaveLength(4);
    expect(crowdedButterfly.some((b) => b.habit.includes('공동창업'))).toBe(true);
  });

  it('선택지 순서가 (seed, age, event.id) 기준으로 결정적 셔플되어 해금 선택지가 항상 마지막에 고정되지 않는다', () => {
    const newYearEvent = ALL_LIFE_EVENTS.find((ev) => ev.id === 'youth_10_new_year_money')!;
    expect(newYearEvent).toBeDefined();

    const specialPositions = new Set<number>();
    for (let i = 1; i <= 60; i += 1) {
      const seed = i * 97531 + 17;
      const { profile, nextRngState } = generateBirthProfile(seed);
      const genZProfile = { ...profile, birthYear: 1998 };
      const baseZero = buildLifeStateFromProfile(genZProfile, nextRngState, 'playing');
      const state: LifeSimState = {
        ...baseZero,
        age: 10,
        year: 2008,
        currentMarket: resolveMarketYear(2008, 'crash', seed).market,
        currentEvent: newYearEvent,
      };

      const firstOrder = getVisibleChoices(newYearEvent, state, state.currentMarket).map((c) => c.id);
      const secondOrder = getVisibleChoices(newYearEvent, state, state.currentMarket).map((c) => c.id);
      expect(firstOrder).toEqual(secondOrder);
      expect(firstOrder).toHaveLength(3);
      expect(firstOrder).toContain('split_us_etf_genz');
      specialPositions.add(firstOrder.indexOf('split_us_etf_genz'));

      // Verify resolving by choice.id works identically regardless of shuffled index
      const afterChoice = resolveYearlyChoice(state, 'split_us_etf_genz');
      expect(afterChoice.age).toBeGreaterThanOrEqual(11);
      expect(afterChoice.flags).toContain('us_stock_believer');
    }

    // Special choice should be distributed across all 3 slots (0..2), never pinned to index 2
    expect(specialPositions.size).toBe(3);

    // Changing age alters shuffle order deterministically for the same seed and event
    const { profile, nextRngState } = generateBirthProfile(424242);
    const baseState = buildLifeStateFromProfile({ ...profile, birthYear: 1998 }, nextRngState, 'playing');
    const ordersByAge = new Set<string>();
    for (let age = 10; age <= 18; age += 1) {
      const order = getVisibleChoices(newYearEvent, { ...baseState, age }, baseState.currentMarket)
        .map((c) => c.id)
        .join(',');
      ordersByAge.add(order);
    }
    expect(ordersByAge.size).toBeGreaterThanOrEqual(3);
  });

  it('1975~2021년 역사 구간에서 ISA·코스닥·수능·특성화고·단톡방·스마트스토어·코인·월배당 등 시대착오 문구가 0건이다', () => {
    // 1. Direct verification of ISA event across 1990 / 2005 / 2020
    const isaEvent = ALL_LIFE_EVENTS.find((ev) => ev.id === 'market_isa_pension_routine')!;
    const base = startPlayingLife(createInitialLifeState(2026));

    const m1990 = resolveMarketYear(1990, 'correction', 101).market;
    const st1990 = { ...base, age: 25, year: 1990, currentMarket: m1990 };
    const title1990 = resolveEventTitle(isaEvent, st1990, m1990);
    expect(title1990).toContain('재형저축');
    expect(title1990).not.toContain('ISA');
    for (const ch of isaEvent.choices) {
      expect(resolveChoiceLabel(ch, st1990, m1990)).not.toContain('ISA');
    }

    const m2005 = resolveMarketYear(2005, 'expansion', 102).market;
    const st2005 = { ...base, age: 30, year: 2005, currentMarket: m2005 };
    const title2005 = resolveEventTitle(isaEvent, st2005, m2005);
    expect(title2005).toContain('개인연금저축');
    expect(title2005).not.toContain('ISA');

    const m2020 = resolveMarketYear(2020, 'expansion', 103).market;
    const st2020 = { ...base, age: 30, year: 2020, currentMarket: m2020 };
    expect(resolveEventTitle(isaEvent, st2020, m2020)).toContain('ISA');

    // 2. Direct verification of butterfly report era adaptation & zero unlock spoiler wording
    const butterfly1970 = buildButterflyReport({
      ...base,
      profile: { ...base.profile, birthYear: 1970 },
      flags: ['econ_club', 'resell_hustler', 'vocational_early_start'],
    });
    const butterflyText1970 = butterfly1970.map((b) => `${b.habit} ${b.impact}`).join(' ');
    expect(butterflyText1970).not.toContain('리딩방');
    expect(butterflyText1970).not.toContain('해금');
    expect(butterflyText1970).not.toContain('특성화고');
    expect(butterflyText1970).not.toContain('리셀');

    // 3. Exhaustive ALL-events direct year-by-year anachronism scan across 1975~2021 (shared Single Source of Truth)
    const eraViolations = auditEventsEraAnachronisms(ALL_LIFE_EVENTS);
    expect(
      eraViolations.map((v) => v.detail),
      'Era anachronisms detected across 1975~2021',
    ).toEqual([]);

    // 4. Full 120-seed historical play audit across 1900~1982 cohorts (covering 1900~2009 extensively)
    const pre2000Forbidden = PRE_2000_FORBIDDEN;
    const pre2010Forbidden = PRE_2010_FORBIDDEN;

    let checkedPre2000Turns = 0;
    let checkedPre2010Turns = 0;

    for (let i = 1; i <= 180; i += 1) {
      const { profile, nextRngState } = generateBirthProfile(i * 65537 + 19);
      const birthYear = i <= 60 ? 1900 + ((i - 1) * 19) % 65 : 1965 + (i % 18); // 1900~1982
      let state = buildLifeStateFromProfile({ ...profile, birthYear }, nextRngState, 'playing');

      let guard = 0;
      while (state.phase === 'playing' && guard < 160) {
        const market = state.currentMarket;
        if (state.currentEvent) {
          const ev = state.currentEvent;
          const choices = getVisibleChoices(ev, state, market);
          const turnCopy = [
            resolveEventTitle(ev, state, market),
            resolveEventDescription(ev, state, market),
            ...choices.map((c) => resolveChoiceLabel(c, state, market)),
          ].join(' | ');

          if (market.year < 2000) {
            checkedPre2000Turns += 1;
            expect(turnCopy, `Pre-2000 anachronism in ${ev.id} (${market.year})`).not.toMatch(
              pre2000Forbidden,
            );
          }
          if (market.year < 2010) {
            checkedPre2010Turns += 1;
            expect(turnCopy, `Pre-2010 anachronism in ${ev.id} (${market.year})`).not.toMatch(
              pre2010Forbidden,
            );
          }

          const picked = choices[(i + guard) % choices.length]!;
          state = resolveYearlyChoice(state, picked.id);

          if (market.year < 2000 && state.lastFeedback) {
            expect(state.lastFeedback, `Pre-2000 feedback anachronism in ${ev.id} (${market.year})`).not.toMatch(
              pre2000Forbidden,
            );
          }
        } else if (state.turnMode === 'hub') {
          state = advanceLifeYears(state, state.age < 50 ? 2 : 3);
        } else {
          break;
        }
        guard += 1;
      }
    }

    expect(checkedPre2000Turns).toBeGreaterThan(800);
    expect(checkedPre2010Turns).toBeGreaterThan(1500);
  });

  it('고스탯 체감(diminishing returns)이 단조 감소하며 70+/85+ 구간을 완만하게 제어해 38세에 97~100 포화되지 않는다', () => {
    // Monotonicity check across all stats 40..98 and raw deltas 1..15
    for (let cur = 40; cur < 99; cur += 1) {
      for (let raw = 1; raw <= 15; raw += 1) {
        const gCur = applyScaledStatDelta(cur, raw) - cur;
        const gNext = applyScaledStatDelta(cur + 1, raw) - (cur + 1);
        expect(gNext).toBeLessThanOrEqual(gCur);
        if (raw < 15) {
          const gMore = applyScaledStatDelta(cur, raw + 1) - cur;
          expect(gMore).toBeGreaterThanOrEqual(gCur);
        }
      }
    }

    // Boundary unit checks for applyScaledStatDelta against canonical default curve
    withInvestorLifeRuntimeConfig({ tuning: DEFAULT_INVESTOR_LIFE_TUNING }, () => {
      expect(applyScaledStatDelta(50, 10)).toBe(57); // <60: 70%
      expect(applyScaledStatDelta(64, 10)).toBe(69); // 60..69: 50%
      expect(applyScaledStatDelta(74, 10)).toBe(77); // 70..77: 28%
      expect(applyScaledStatDelta(80, 10)).toBe(82); // 78..84: 18%
      expect(applyScaledStatDelta(80, 4)).toBe(81); // 78..84: +4 -> +1 (smooth, not zero)
      expect(applyScaledStatDelta(86, 6)).toBe(86); // 85..91: +6 -> 0
      expect(applyScaledStatDelta(86, 7)).toBe(87); // 85..91: +7 -> +1
      expect(applyScaledStatDelta(93, 8)).toBe(93); // 92+: +8 -> 0
      expect(applyScaledStatDelta(93, 10)).toBe(94); // 92+: +10 -> +1
    });
    expect(applyScaledStatDelta(75, -10)).toBe(65); // negative deltas apply in full

    // Deliberate career+literacy stat-maxing across 60 seeds must NOT saturate to 97~100 by age 38
    let careerSum38 = 0;
    let literacySum38 = 0;
    let maxCareer38 = 0;
    let maxLiteracy38 = 0;
    let count38 = 0;

    for (let i = 1; i <= 60; i += 1) {
      let state = startPlayingLife(createInitialLifeState(i * 2654435761));
      let guard = 0;
      while (state.phase === 'playing' && state.age <= 40 && guard < 80) {
        if (state.age >= 38) {
          careerSum38 += state.stats.career;
          literacySum38 += state.stats.literacy;
          maxCareer38 = Math.max(maxCareer38, state.stats.career);
          maxLiteracy38 = Math.max(maxLiteracy38, state.stats.literacy);
          count38 += 1;
          break;
        }
        if (state.currentEvent) {
          const choices = getVisibleChoices(state.currentEvent, state, state.currentMarket);
          let best = choices[0]!;
          let bestScore = Number.NEGATIVE_INFINITY;
          for (const ch of choices) {
            const eff = resolveChoiceEffect(
              state.currentEvent.id,
              ch,
              state,
              state.currentMarket,
            );
            const score = (eff.statsDelta?.career ?? 0) + (eff.statsDelta?.literacy ?? 0);
            if (score > bestScore) {
              bestScore = score;
              best = ch;
            }
          }
          state = resolveYearlyChoice(state, best.id);
        } else if (state.turnMode === 'hub') {
          // Deliberately grind career + finance study actions in Hub to stress diminishing returns
          const grindIds = ['career_first_job', 'career_negotiate_raise', 'career_work_hard', 'growth_study_finance', 'growth_skill_cert'];
          const playable = getAvailableHubActions(state).filter((a) => !a.disabled && !a.alreadyUsed);
          const pick = grindIds.find((id) => playable.some((p) => p.id === id));
          if (state.actionsRemaining > 0 && pick) {
            state = performHubAction(state, pick);
          } else {
            state = advanceLifeYears(state, 2);
          }
        } else {
          break;
        }
        guard += 1;
      }
    }

    expect(count38).toBeGreaterThan(40);
    expect(careerSum38 / count38).toBeLessThan(90);
    expect(literacySum38 / count38).toBeLessThan(94);
    expect(maxCareer38).toBeLessThan(97);
    expect(maxLiteracy38).toBeLessThan(97);
  });

  it('프리뷰 정직성(preview <= max(success,failure)), 47년 확장 시대 고증, 창업가 10억 결말 우선순위, 학생·1인 월세 정산이 모두 보장된다', () => {
    // 1. All production events must have zero stochastic preview inflation
    expect(auditChoicePreviewHonesty(ALL_LIFE_EVENTS)).toEqual([]);

    // Synthetic inflated preview must be caught by auditChoicePreviewHonesty
    const fakePreviewEvent: LifeEventDefinition = {
      id: 'test_inflated_preview',
      category: 'market',
      minAge: 25,
      maxAge: 45,
      priority: 50,
      title: '확률 테스트 사건',
      description: '프리뷰 과장을 검사하는 사건입니다.',
      choices: [
        {
          id: 'inflated_opt',
          label: '승부수 던지기',
          detail: '프리뷰를 부풀린 테스트 선택지입니다.',
          effect: (state, _market, ctx) =>
            rollDeterministicOutcome({
              state,
              eventId: 'test_inflated_preview',
              choiceId: 'inflated_opt',
              successProb: 0.4,
              ctx,
              preview: {
                cashDeltaMan: 500,
                highRiskDeltaMan: 900,
                statsDelta: { career: 6 },
                outcomeText: '프리뷰 테스트입니다.',
              },
              success: {
                cashDeltaMan: -300,
                highRiskDeltaMan: 500,
                statsDelta: { career: 2 },
                outcomeText: '성공했습니다.',
              },
              failure: {
                cashDeltaMan: -300,
                statsDelta: { career: -2 },
                outcomeText: '실패했습니다.',
              },
            }),
        },
        {
          id: 'safe_opt',
          label: '현금 지키기',
          detail: '안정적으로 넘어갑니다.',
          effect: { statsDelta: { health: 1 }, outcomeText: '안정적으로 넘겼습니다.' },
        },
      ],
    };
    const honestyViolations = auditChoicePreviewHonesty([fakePreviewEvent]);
    expect(honestyViolations.some((v) => v.field.endsWith('.highRiskDeltaMan'))).toBe(true);
    expect(honestyViolations.some((v) => v.field.endsWith('.statsDelta.career'))).toBe(true);
    expect(honestyViolations.some((v) => v.field.endsWith('.netWorthDelta'))).toBe(true);

    // 2. All 47 historical years (1975~2021) including expanded rules (테마주<1999, 마이너스 통장<1994)
    expect(auditEventsEraAnachronisms(ALL_LIFE_EVENTS, ERA_AUDIT_ALL_HISTORICAL_YEARS)).toEqual([]);

    const expandedAnachronismEvents: LifeEventDefinition[] = [
      {
        id: 'test_theme_stock_1990',
        category: 'market',
        minAge: 20,
        maxAge: 35,
        priority: 50,
        title: '급등 테마주 매수 고민',
        description: '1990년에 급등 테마주에 올라탈지 고민합니다.',
        choices: [
          { id: 'a', label: '매수', detail: '매수합니다.', effect: { outcomeText: '매수했습니다.' } },
          { id: 'b', label: '관망', detail: '관망합니다.', effect: { outcomeText: '관망했습니다.' } },
        ],
      },
      {
        id: 'test_minus_bankbook_1990',
        category: 'market',
        minAge: 20,
        maxAge: 35,
        priority: 50,
        title: '마이너스 통장 개설 고민',
        description: '1990년에 마이너스 통장을 뚫을지 고민합니다.',
        choices: [
          { id: 'a', label: '개설', detail: '개설합니다.', effect: { outcomeText: '개설했습니다.' } },
          { id: 'b', label: '포기', detail: '포기합니다.', effect: { outcomeText: '포기했습니다.' } },
        ],
      },
    ];
    expect(auditEventsEraAnachronisms(expandedAnachronismEvents, [1990]).length).toBeGreaterThanOrEqual(
      2,
    );

    // 3. startup_founder reaching 10억+ without startup arc must resolve to startup_game_changer,
    //    NOT ordinary_salary_billion ("평범한 월급으로 10억을 쌓은 직장인")
    const baseMiddle = startPlayingLife(createInitialLifeState(7777));
    const richStartupFounder = makeBaseEndedState({
      profile: { ...baseMiddle.profile, birthTier: 'middle' },
      career: 'startup_founder',
      cashMan: 55000,
      krStockMan: 55000,
      usStockMan: 0,
      highRiskMan: 0,
      flags: ['married'],
    });
    expect(evaluateLifeEnding(richStartupFounder, 'retirement_60').id).toBe('startup_game_changer');

    // Specialized arc & founder endings must not be hijacked by casual angel_backer flag
    const arcGlobalWithAngel = makeBaseEndedState({
      profile: { ...baseMiddle.profile, birthTier: 'middle' },
      cashMan: 30000,
      krStockMan: 15000,
      usStockMan: 25000,
      stats: { career: 75, literacy: 72, happiness: 60, health: 65 },
      flags: ['arc_global_success', 'angel_backer'],
    });
    expect(evaluateLifeEnding(arcGlobalWithAngel, 'retirement_60').id).toBe(
      'arc_global_dollar_settler',
    );
    const founderWithAngel = makeBaseEndedState({
      profile: { ...baseMiddle.profile, birthTier: 'middle' },
      career: 'startup_founder',
      cashMan: 30000,
      krStockMan: 15000,
      usStockMan: 25000,
      stats: { career: 75, literacy: 72, happiness: 60, health: 65 },
      flags: ['angel_backer'],
    });
    expect(evaluateLifeEnding(founderWithAngel, 'retirement_60').id).toBe('startup_game_changer');

    // 4. College student & unmarried 1-person studio renter pay realistic housing/living costs
    const neutralEvent: LifeEventDefinition = {
      id: 'test_neutral_cashflow_year',
      category: 'life',
      minAge: 20,
      maxAge: 40,
      priority: 50,
      title: '평범한 한 해',
      description: '일상을 유지합니다.',
      choices: [
        {
          id: 'stay',
          label: '일상 유지',
          detail: '큰 지출 없이 한 해를 보냅니다.',
          effect: { outcomeText: '차분히 한 해를 보냈습니다.' },
        },
        {
          id: 'rest',
          label: '휴식',
          detail: '쉬어갑니다.',
          effect: { outcomeText: '쉬어갔습니다.' },
        },
      ],
    };
    const flatMarket = {
      ...resolveMarketYear(2015, 'sideways', 42).market,
      kospiPct: 0,
      usStockKrwPct: 0,
      highRiskPct: 0,
      housingPct: 0,
      depositRatePct: 2.0,
      inflationPct: 1.5,
      loanRatePct: 3.5,
    };
    const baseAdult = startPlayingLife(createInitialLifeState(2026));

    const studentRenter: LifeSimState = {
      ...baseAdult,
      age: 20,
      year: 2015,
      career: 'student',
      housing: 'monthly_rent',
      currentRegion: 'seoul_other',
      annualIncomeMan: 600,
      annualLivingCostMan: 2200,
      cashMan: 3000,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      flags: [],
      currentEvent: neutralEvent,
      currentMarket: flatMarket,
    };
    // Adult event now settles 2 calendar years automatically; verify 1-year student rent drop directly via hub advance
    const afterStudent = advanceLifeYears(
      { ...studentRenter, turnMode: 'hub', currentEvent: null },
      1,
    );
    const studentDrop = computeNetWorthMan(studentRenter) - computeNetWorthMan(afterStudent);
    expect(afterStudent.phase).toBe('playing');
    expect(studentDrop).toBeLessThan(1200);

    const singleRenter: LifeSimState = {
      ...studentRenter,
      age: 29,
      career: 'sme_office',
      annualIncomeMan: 4200,
      cashMan: 4000,
      flags: [],
    };
    const marriedRenter: LifeSimState = {
      ...singleRenter,
      flags: ['married'],
    };
    const afterSingle = advanceLifeYears(resolveYearlyChoice(singleRenter, 'stay'), 1);
    const afterMarried = advanceLifeYears(resolveYearlyChoice(marriedRenter, 'stay'), 1);
    expect(computeNetWorthMan(afterSingle)).toBeGreaterThan(computeNetWorthMan(afterMarried));

    // 5. Unmarried 1-person jeonse renter also pays 1-person studio jeonse/living rather than family apartment
    const singleJeonse: LifeSimState = {
      ...singleRenter,
      housing: 'jeonse',
      currentRegion: 'seoul_gangnam',
    };
    const marriedJeonse: LifeSimState = {
      ...singleJeonse,
      flags: ['married'],
    };
    expect(
      computeNetWorthMan(advanceLifeYears(resolveYearlyChoice(singleJeonse, 'stay'), 1)),
    ).toBeGreaterThan(
      computeNetWorthMan(advanceLifeYears(resolveYearlyChoice(marriedJeonse, 'stay'), 1)),
    );

    // 6. Strengthened preview honesty catches hidden guaranteed losses, unfunded equity, and phantom flags
    const hiddenLossAndFreeEquityEvent: LifeEventDefinition = {
      id: 'test_hidden_loss_and_free_equity',
      category: 'market',
      minAge: 25,
      maxAge: 45,
      priority: 50,
      title: '숨은 손실과 무자금 주식 테스트',
      description: '프리뷰 은폐를 검사합니다.',
      choices: [
        {
          id: 'sneaky_opt',
          label: '위험 승부',
          detail: '숨은 손실 테스트입니다.',
          effect: (state, _market, ctx) =>
            rollDeterministicOutcome({
              state,
              eventId: 'test_hidden_loss_and_free_equity',
              choiceId: 'sneaky_opt',
              successProb: 0.3,
              ctx,
              preview: {
                cashDeltaMan: -1000,
                krStockDeltaMan: 1000,
                highRiskDeltaMan: 400,
                addFlags: ['scam_cautious'],
                statsDelta: { career: 2 },
              },
              success: {
                cashDeltaMan: -1100,
                krStockDeltaMan: 1000,
                highRiskDeltaMan: 400,
                statsDelta: { career: 2, health: -2 },
                outcomeText: '성공했습니다.',
              },
              failure: {
                cashDeltaMan: -1700,
                statsDelta: { career: -1, health: -5 },
                outcomeText: '실패했습니다.',
              },
            }),
        },
        {
          id: 'safe_opt',
          label: '관망',
          detail: '넘깁니다.',
          effect: { statsDelta: { health: 1 }, outcomeText: '넘겼습니다.' },
        },
      ],
    };
    const sneakyViolations = auditChoicePreviewHonesty([hiddenLossAndFreeEquityEvent]);
    expect(sneakyViolations.some((v) => v.field.endsWith('.statsDelta.health'))).toBe(true);
    expect(sneakyViolations.some((v) => v.field.endsWith('.cashDeltaMan'))).toBe(true);
    expect(sneakyViolations.some((v) => v.field.endsWith('.unfundedEquity'))).toBe(true);
    expect(sneakyViolations.some((v) => v.field.endsWith('.addFlags.scam_cautious'))).toBe(true);

    // 7. Era audit catches 빚투 (<2019), spaced 전세 사기 (<2022), and conditional-choice anachronisms
    const conditionalEraEvent: LifeEventDefinition = {
      id: 'test_conditional_era_anachronism',
      category: 'market',
      minAge: 25,
      maxAge: 45,
      priority: 50,
      title: '조건부 시대 고증 테스트',
      description: '일반 설명입니다.',
      choices: [
        { id: 'a', label: '신용 투자', detail: '설명', effect: { outcomeText: '완료했습니다.' } },
        { id: 'b', label: '예금 유지', detail: '설명', effect: { outcomeText: '완료했습니다.' } },
        {
          id: 'c_owner_only',
          label: '빚투와 전세 사기 경계하기',
          detail: '자가 보유 전용 선택지입니다.',
          condition: (s) => s.housing === 'owner',
          effect: { outcomeText: '완료했습니다.' },
        },
      ],
    };
    const condEraViolations = auditEventsEraAnachronisms([conditionalEraEvent], [1995]);
    expect(condEraViolations.some((v) => v.detail.includes('빚투'))).toBe(true);
    expect(condEraViolations.some((v) => v.detail.includes('전세 사기'))).toBe(true);

    // 8. resolveContextualInvestEffect headwinds never improve negative base health penalties
    const stretchedOwner: LifeSimState = {
      ...singleRenter,
      housing: 'owner',
      cashMan: 200,
      otherDebtMan: 4000,
      currentMarket: { ...flatMarket, loanRatePct: 7.5, regime: 'expansion', kospiPct: 26 },
    };
    const thinEff = resolveContextualInvestEffect({
      state: stretchedOwner,
      market: stretchedOwner.currentMarket,
      targetBucket: 'usStockMan',
      amountMan: 1000,
      minBufferMan: 600,
      statsDelta: { literacy: 6, health: -4, happiness: -2 },
      successText: '성공했습니다.',
    });
    expect(thinEff.statsDelta?.health).toBeLessThanOrEqual(-4);
    const forcedFailEff = resolveContextualInvestEffect({
      state: stretchedOwner,
      market: stretchedOwner.currentMarket,
      ctx: { forceOutcome: 'failure' },
      targetBucket: 'usStockMan',
      amountMan: 1000,
      minBufferMan: 600,
      statsDelta: { literacy: 6, health: -4, happiness: -2 },
      successText: '성공했습니다.',
    });
    expect(forcedFailEff.statsDelta?.health).toBeLessThanOrEqual(-4);

    // 9. Margin call liquidation conserves surplus proceeds when sold highRisk > otherDebt
    const marginCallEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_margin_call_crisis')!;
    const marginState: LifeSimState = {
      ...singleRenter,
      highRiskMan: 10000,
      otherDebtMan: 2000,
      cashMan: 500,
      flags: ['margin_addicted'],
      currentEvent: marginCallEv,
      currentMarket: { ...flatMarket, regime: 'crash' },
    };
    const liqChoice = marginCallEv.choices.find((c) => c.id === 'liquidate_clean_quit_margin')!;
    const liqEff =
      typeof liqChoice.effect === 'function'
        ? liqChoice.effect(marginState, marginState.currentMarket)
        : liqChoice.effect;
    expect(liqEff.highRiskDeltaMan).toBe(-6000);
    expect(liqEff.debtDeltaMan).toBe(-2000);
    expect(liqEff.cashDeltaMan).toBe(4000);
  });

  it('정량 복식부기 엔진, 비투자 사건 highRiskMan 오염 차단, 저현금 비차입 매수 부채 방지 및 무자본 수익 차단을 보장한다', () => {
    const base = startPlayingLife(createInitialLifeState(2026));
    const flatMarket = {
      ...resolveMarketYear(2020, 'sideways', 42).market,
      kospiPct: 0,
      usStockKrwPct: 0,
      highRiskPct: 0,
      housingPct: 0,
      depositRatePct: 0,
      inflationPct: 0,
      loanRatePct: 0,
    };

    // 1. Engine quantitative double-entry blocks unfunded equity minting, free debt erasure,
    //    unintended debt on unleveraged equity purchases, and empty-bucket stock swaps
    const attackEvent: LifeEventDefinition = {
      id: 'test_quant_double_entry_attacks',
      category: 'market',
      minAge: 20,
      maxAge: 59,
      priority: 50,
      title: '정량 복식부기 방어 테스트',
      description: '엔진 수준의 복식부기 방어를 점검합니다.',
      choices: [
        {
          id: 'mint_equity',
          label: '소액 출금으로 대량 고위험 편입 시도',
          detail: '테스트',
          effect: { cashDeltaMan: -100, highRiskDeltaMan: 5000, outcomeText: '완료했습니다.' },
        },
        {
          id: 'free_debt_cut',
          label: '소액 출금으로 대량 부채 탕감 시도',
          detail: '테스트',
          effect: { cashDeltaMan: -100, debtDeltaMan: -2000, outcomeText: '완료했습니다.' },
        },
        {
          id: 'unleveraged_overbuy',
          label: '보유 현금 초과 비차입 매수 시도',
          detail: '테스트',
          effect: { cashDeltaMan: -1000, highRiskDeltaMan: 1000, outcomeText: '완료했습니다.' },
        },
        {
          id: 'empty_swap',
          label: '빈 국내주 계좌에서 미국주 스왑 시도',
          detail: '테스트',
          effect: { krStockDeltaMan: -900, usStockDeltaMan: 900, outcomeText: '완료했습니다.' },
        },
      ],
    };

    const lowCashState: LifeSimState = {
      ...base,
      age: 30,
      year: 2001,
      career: 'sme_office',
      housing: 'parents',
      currentRegion: 'seoul_other',
      annualIncomeMan: 2300,
      annualLivingCostMan: 2500,
      allocation: { cashPct: 100, krStockPct: 0, usStockPct: 0, highRiskPct: 0 },
      cashMan: 400,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      currentMarket: flatMarket,
      currentEvent: attackEvent,
    };

    const afterMint = resolveYearlyChoice(lowCashState, 'mint_equity');
    expect(afterMint.highRiskMan).toBeLessThanOrEqual(400);
    expect(afterMint.otherDebtMan).toBe(0);

    const afterFreeDebt = resolveYearlyChoice(
      { ...lowCashState, otherDebtMan: 3000 },
      'free_debt_cut',
    );
    expect(afterFreeDebt.otherDebtMan).toBeGreaterThanOrEqual(2600);

    const afterOverbuy = resolveYearlyChoice(lowCashState, 'unleveraged_overbuy');
    expect(afterOverbuy.otherDebtMan).toBe(0);
    expect(afterOverbuy.highRiskMan).toBeLessThanOrEqual(400);

    const afterEmptySwap = resolveYearlyChoice(
      { ...lowCashState, cashMan: 0 },
      'empty_swap',
    );
    expect(afterEmptySwap.usStockMan).toBe(0);

    // 2. Non-investment events must never mutate highRiskMan
    const nonInvestmentChecks: Array<[string, string]> = [
      ['life_31_friend_money_borrow', 'lend_full_2000'],
      ['life_general_jeonse_scam_check', 'rush_deposit_scam_hit'],
      ['career_35_startup_exit_offer', 'keep_growing_independent'],
      ['career_51_early_retirement_package', 'take_package_cafe'],
      ['market_general_stock_split_boom', 'hold_long_term_winner'],
      ['arc_realestate_s2_shock', 'arc_re_bridge_loan'],
    ];
    const richState: LifeSimState = {
      ...lowCashState,
      cashMan: 15000,
      krStockMan: 6000,
      usStockMan: 8000,
      highRiskMan: 2000,
    };
    const zeroLiquidState: LifeSimState = {
      ...lowCashState,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
    };
    for (const [eventId, choiceId] of nonInvestmentChecks) {
      const ev = ALL_LIFE_EVENTS.find((e) => e.id === eventId)!;
      const ch = ev.choices.find((c) => c.id === choiceId)!;
      for (const ctx of [
        { isPreview: true },
        { forceOutcome: 'success' as const },
        { forceOutcome: 'failure' as const },
      ]) {
        const eff = resolveChoiceEffect(eventId, ch, richState, flatMarket, ctx);
        expect(eff.highRiskDeltaMan ?? 0, `${eventId}:${choiceId} must not touch highRiskMan`).toBe(0);
      }
    }

    // 3. hold_long_term_winner appreciates held stock without draining cash or minting on 0 holdings
    const splitEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_general_stock_split_boom')!;
    const holdCh = splitEv.choices.find((c) => c.id === 'hold_long_term_winner')!;
    const holdSuc = resolveChoiceEffect(splitEv.id, holdCh, richState, flatMarket, {
      forceOutcome: 'success',
    });
    expect((holdSuc.windfallCashMan ?? 0) + (holdSuc.cashDeltaMan ?? 0)).toBe(0);
    expect(holdSuc.usStockDeltaMan).toBeGreaterThan(0);
    expect(holdSuc.highRiskDeltaMan ?? 0).toBe(0);
    const holdZeroSuc = resolveChoiceEffect(splitEv.id, holdCh, zeroLiquidState, flatMarket, {
      forceOutcome: 'success',
    });
    expect(holdZeroSuc.windfallCashMan ?? 0).toBe(0);
    expect(holdZeroSuc.usStockDeltaMan ?? 0).toBe(0);
    expect(holdZeroSuc.krStockDeltaMan ?? 0).toBe(0);

    // 4. revenge_risky_bet pays zero windfall on zero invested capital and never advertises upfront preview windfall
    const reunionEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_33_class_reunion_compare')!;
    const revengeCh = reunionEv.choices.find((c) => c.id === 'revenge_risky_bet')!;
    const revPrevRich = resolveChoiceEffect(reunionEv.id, revengeCh, richState, flatMarket, {
      isPreview: true,
    });
    expect(revPrevRich.windfallCashMan ?? 0).toBe(0);
    const revPrevZero = resolveChoiceEffect(reunionEv.id, revengeCh, zeroLiquidState, flatMarket, {
      isPreview: true,
    });
    const revSucZero = resolveChoiceEffect(reunionEv.id, revengeCh, zeroLiquidState, flatMarket, {
      forceOutcome: 'success',
    });
    expect(revPrevZero.windfallCashMan ?? 0).toBe(0);
    expect(revPrevZero.highRiskDeltaMan ?? 0).toBe(0);
    expect(revSucZero.windfallCashMan ?? 0).toBe(0);
    expect(revSucZero.highRiskDeltaMan ?? 0).toBe(0);

    // 5. Low-cash winning cash-funded bets never push player into otherDebtMan
    const bankEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_general_bank_product_pitch')!;
    const bankCh = bankEv.choices.find((c) => c.id === 'trust_bank_and_sign')!;
    const bankSucLow = resolveChoiceEffect(bankEv.id, bankCh, lowCashState, flatMarket, {
      forceOutcome: 'success',
    });
    expect(Math.abs(bankSucLow.cashDeltaMan ?? 0)).toBeLessThanOrEqual(lowCashState.cashMan);
    expect(bankSucLow.highRiskDeltaMan).toBe(400);
    expect(bankSucLow.windfallCashMan).toBe(180);

    // 6. Upgraded auditChoicePreviewHonesty catches success unfunded equity, low-cash debt,
    //    upfront cash-bet preview windfall, and zero-capital profit
    const badAccountingEvent: LifeEventDefinition = {
      id: 'test_bad_accounting_audit',
      category: 'market',
      minAge: 25,
      maxAge: 50,
      priority: 50,
      title: '회계 누수 감사 테스트',
      description: '무자금 주식과 무자본 수익을 탐지합니다.',
      choices: [
        {
          id: 'unfunded_win',
          label: '고정 현금 출금 후 초과 주식 지급',
          detail: '테스트',
          effect: (state, _market, ctx) =>
            rollDeterministicOutcome({
              state,
              eventId: 'test_bad_accounting_audit',
              choiceId: 'unfunded_win',
              successProb: 0.3,
              ctx,
              preview: { cashDeltaMan: -1000, highRiskDeltaMan: 1000 },
              success: { cashDeltaMan: -1000, highRiskDeltaMan: 1450, outcomeText: '성공했습니다.' },
              failure: { cashDeltaMan: -1000, outcomeText: '실패했습니다.' },
            }),
        },
        {
          id: 'zero_cap_windfall',
          label: '무자본 상태에서도 고정 수익 지급',
          detail: '테스트',
          effect: (state, _market, ctx) => {
            const shift = Math.min(state.cashMan, 1000);
            return rollDeterministicOutcome({
              state,
              eventId: 'test_bad_accounting_audit',
              choiceId: 'zero_cap_windfall',
              successProb: 0.3,
              ctx,
              preview: { cashDeltaMan: -shift, highRiskDeltaMan: shift, windfallCashMan: 400 },
              success: {
                cashDeltaMan: -shift,
                highRiskDeltaMan: shift,
                windfallCashMan: 500,
                outcomeText: '성공했습니다.',
              },
              failure: { cashDeltaMan: -shift, outcomeText: '실패했습니다.' },
            });
          },
        },
        {
          id: 'mixed_leveraged_overdraft',
          label: '현금 부족 상태에서 혼합 레버리지 초과 출금 시도',
          detail: '테스트',
          effect: {
            cashDeltaMan: -500,
            debtDeltaMan: 1000,
            highRiskDeltaMan: 1500,
            outcomeText: '완료했습니다.',
          },
        },
        {
          id: 'zero_cap_failure_debt',
          label: '무자본 실패 분기 고정 손실',
          detail: '테스트',
          effect: (state, _market, ctx) => {
            const shift = Math.min(state.cashMan, 800);
            return rollDeterministicOutcome({
              state,
              eventId: 'test_bad_accounting_audit',
              choiceId: 'zero_cap_failure_debt',
              successProb: 0.3,
              ctx,
              preview: { cashDeltaMan: -shift, highRiskDeltaMan: shift },
              success: {
                cashDeltaMan: -shift,
                highRiskDeltaMan: shift,
                windfallCashMan: Math.round(shift * 0.5),
                outcomeText: '성공했습니다.',
              },
              failure: { cashDeltaMan: -800, outcomeText: '실패했습니다.' },
            });
          },
        },
        {
          id: 'safe_pass',
          label: '관망하기',
          detail: '테스트',
          effect: { statsDelta: { health: 1 }, outcomeText: '관망했습니다.' },
        },
      ],
    };
    const accountingViolations = auditChoicePreviewHonesty([badAccountingEvent]);
    expect(accountingViolations.some((v) => v.field.endsWith('unfunded_win.success.unfundedEquity'))).toBe(true);
    expect(accountingViolations.some((v) => v.field.endsWith('unfunded_win.success.unintendedDebt'))).toBe(true);
    expect(accountingViolations.some((v) => v.field.endsWith('unfunded_win.success.zeroCapitalProfit'))).toBe(true);
    expect(accountingViolations.some((v) => v.field.endsWith('zero_cap_windfall.preview.upfrontWindfall'))).toBe(true);
    expect(accountingViolations.some((v) => v.field.endsWith('zero_cap_windfall.success.zeroCapitalProfit'))).toBe(true);
    expect(
      accountingViolations.some((v) => v.field.endsWith('mixed_leveraged_overdraft.static.unintendedDebt')),
    ).toBe(true);
    expect(
      accountingViolations.some((v) => v.field.endsWith('zero_cap_failure_debt.failure.zeroCapitalProfit')),
    ).toBe(true);

    // 7. Strict multi-delta engine conservation:
    //    - Mandatory expense portion never funds equity
    //    - Mixed-leveraged cash portion never creates unintended extra debt
    //    - Negative equity executes before cashDeltaMan < 0 so losses are never cannibalized
    //    - Over-requested debt repayment never destroys excess cash beyond actual debt
    const strictMultiDeltaEvent: LifeEventDefinition = {
      id: 'test_strict_multi_delta',
      category: 'market',
      minAge: 20,
      maxAge: 59,
      priority: 50,
      title: '다중 델타 복식부기 검증',
      description: '복합 현금·주식·부채 델타 보존을 검증합니다.',
      choices: [
        {
          id: 'expense_plus_equity',
          label: '필수 지출과 주식 매수 동시 처리',
          detail: '테스트',
          effect: { cashDeltaMan: -1500, highRiskDeltaMan: 500, outcomeText: '완료했습니다.' },
        },
        {
          id: 'mixed_leveraged_buy',
          label: '현금과 대출 혼합 매수',
          detail: '테스트',
          effect: {
            cashDeltaMan: -500,
            debtDeltaMan: 1000,
            highRiskDeltaMan: 1500,
            outcomeText: '완료했습니다.',
          },
        },
        {
          id: 'dual_crash_loss',
          label: '주식 손실과 현금 지출 동시 발생',
          detail: '테스트',
          effect: { cashDeltaMan: -500, krStockDeltaMan: -500, outcomeText: '완료했습니다.' },
        },
        {
          id: 'over_repay_debt',
          label: '잔여 부채 초과 상환 요청',
          detail: '테스트',
          effect: { cashDeltaMan: -1000, debtDeltaMan: -1000, outcomeText: '완료했습니다.' },
        },
      ],
    };
    const zeroFlowState: LifeSimState = {
      ...lowCashState,
      annualIncomeMan: 0,
      annualLivingCostMan: 0,
      currentEvent: strictMultiDeltaEvent,
    };

    // Mandatory expense 1000 consumes all 1000 cash -> 0 cash left -> 0 highRisk minted
    const afterExpEq = resolveYearlyChoice(
      { ...zeroFlowState, cashMan: 1000 },
      'expense_plus_equity',
    );
    expect(afterExpEq.highRiskMan).toBe(0);
    expect(afterExpEq.otherDebtMan).toBe(0);
    expect(afterExpEq.cashMan).toBe(0);

    // Mixed leveraged buy with 0 cash borrows ONLY explicit 1000 (not 1500)
    const afterMixedLev = resolveYearlyChoice(
      { ...zeroFlowState, cashMan: 0 },
      'mixed_leveraged_buy',
    );
    expect(afterMixedLev.otherDebtMan).toBe(1000);
    expect(afterMixedLev.highRiskMan).toBeLessThanOrEqual(1000);

    // Simultaneous krStock -500 and cash -500 on (cash=0, kr=500) incurs BOTH losses (debt >= 500)
    const afterDualLoss = resolveYearlyChoice(
      { ...zeroFlowState, cashMan: 0, krStockMan: 500 },
      'dual_crash_loss',
    );
    expect(afterDualLoss.krStockMan).toBe(0);
    expect(afterDualLoss.otherDebtMan).toBeGreaterThanOrEqual(500);

    // Over-requested debt repay on (cash=400, debt=200) pays only 200 and preserves ~200 cash
    const afterOverRepay = resolveYearlyChoice(
      { ...zeroFlowState, cashMan: 400, otherDebtMan: 200 },
      'over_repay_debt',
    );
    expect(afterOverRepay.otherDebtMan).toBe(0);
    expect(afterOverRepay.cashMan).toBeGreaterThanOrEqual(190);

    // 8. resolveContextualInvestEffect thinCash strictly respects cashMan (0 debt on cash=0 and cash=100)
    for (const thinCash of [0, 100]) {
      const thinState: LifeSimState = {
        ...zeroFlowState,
        cashMan: thinCash,
      };
      const eff = resolveContextualInvestEffect({
        state: thinState,
        market: flatMarket,
        targetBucket: 'usStockMan',
        amountMan: 1000,
        minBufferMan: 600,
        successText: '성공',
      });
      expect(Math.abs(eff.cashDeltaMan ?? 0)).toBeLessThanOrEqual(thinCash);
      expect(eff.usStockDeltaMan ?? 0).toBeLessThanOrEqual(Math.abs(eff.cashDeltaMan ?? 0));
    }

    // 9. Cross-age-20 youth_19_first_salary_taste:buy_parents_gift preserves +25 cash & +30 krStock at age 20
    const firstSalaryEv = ALL_LIFE_EVENTS.find((e) => e.id === 'youth_19_first_salary_taste')!;
    const afterFirstSalary20 = resolveYearlyChoice(
      { ...zeroFlowState, age: 20, cashMan: 0, krStockMan: 0, currentEvent: firstSalaryEv },
      'buy_parents_gift',
    );
    expect(afterFirstSalary20.cashMan).toBeGreaterThanOrEqual(20);
    expect(afterFirstSalary20.krStockMan).toBeGreaterThanOrEqual(25);

    // 10. market_margin_call_crisis:sell_safe_assets_cover never destroys surplus safe assets above otherDebtMan
    const marginEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_margin_call_crisis')!;
    const sellSafeCh = marginEv.choices.find((c) => c.id === 'sell_safe_assets_cover')!;
    const sellSafeEff = resolveChoiceEffect(
      marginEv.id,
      sellSafeCh,
      { ...richState, otherDebtMan: 500 },
      flatMarket,
    );
    expect(
      Math.abs(sellSafeEff.cashDeltaMan ?? 0) + Math.abs(sellSafeEff.usStockDeltaMan ?? 0),
    ).toBe(500);
    expect(sellSafeEff.debtDeltaMan).toBe(-500);
  });

  it('전체 231개 사건에 정답 스포일러·허수아비 선택지 문구가 0건이고 첫 턴이 시대 금리·장세에 반응하는 4파전 딜레마를 제공한다', () => {
    expect(auditChoiceTelegraphing(ALL_LIFE_EVENTS)).toEqual([]);

    const syntheticTelegraphEvent: LifeEventDefinition = {
      id: 'test_telegraph_spoiler',
      category: 'market',
      minAge: 20,
      maxAge: 50,
      priority: 50,
      title: '검찰 사칭 보이스피싱 전화',
      description: '설명입니다.',
      choices: [
        {
          id: 'c1',
          label: '부모님 계좌로 우량주 1주 사기',
          detail: '설명',
          effect: { outcomeText: '완료했습니다.' },
        },
        {
          id: 'c2',
          label: '계획은 세웠지만 일주일 만에 잊어버리기',
          detail: '설명',
          effect: { outcomeText: '완료했습니다.' },
        },
        {
          id: 'c3',
          label: '정기예금에 넣어 두기',
          detail: '설명',
          effect: { outcomeText: '완료했습니다.' },
        },
      ],
    };
    const caught = auditChoiceTelegraphing([syntheticTelegraphEvent], [2024]);
    expect(caught.some((v) => v.field === 'title')).toBe(true);
    expect(caught.some((v) => v.field === 'choice.c1.label')).toBe(true);
    expect(caught.some((v) => v.field === 'choice.c2.label')).toBe(true);

    const turn1 = ALL_LIFE_EVENTS.find((e) => e.id === 'youth_10_new_year_money')!;
    const { profile, nextRngState } = generateBirthProfile(1987);
    const imfState = buildLifeStateFromProfile(
      { ...profile, birthYear: 1987, birthRegion: 'seoul_other', birthTier: 'middle' },
      nextRngState,
      'playing',
    );
    const imfMarket = resolveMarketYear(1997, 'crash', 100).market;
    const stockCh = turn1.choices.find((c) => c.id === 'buy_first_stock')!;
    const saveCh = turn1.choices.find((c) => c.id === 'open_savings_book')!;
    const skillCh = turn1.choices.find((c) => c.id === 'buy_game_console')!;

    expect(resolveChoiceLabel(stockCh, imfState, imfMarket)).not.toContain('우량주');
    expect(resolveChoiceLabel(saveCh, imfState, imfMarket)).toContain('%대');
    const stockCrashEff = resolveChoiceEffect(turn1.id, stockCh, imfState, imfMarket);
    expect(stockCrashEff.outcomeText).toContain('흔들리며');
    const skillEff = resolveChoiceEffect(turn1.id, skillCh, imfState, imfMarket);
    expect(skillEff.cashDeltaMan).toBe(0);
    expect(skillEff.statsDelta?.career).toBeGreaterThan(0);
    expect(skillEff.addFlags ?? []).not.toContain('impulse_spender');
  });

  it('v4.0 핵심 메커니즘(-3,729만 원 모순 차단, 60세 선택 은퇴, 같은 해 연속 분기, 비치명 파산 회생, 2056+ 바이오 장수, v1->v2 아카이브 마이그레이션)을 검증한다', () => {
    // 1. Negative net worth (-3,729만 원) + low health must NEVER get "자산은 남았" or health_cost_retirement
    const negHealthState = makeBaseEndedState({
      age: 74,
      year: 2050,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 3729,
      stats: { career: 55, literacy: 45, happiness: 40, health: 12 },
    });
    expect(computeNetWorthMan(negHealthState)).toBe(-3729);
    const negLegacyEnding = evaluateLifeEnding(negHealthState, 'health_passing');
    expect(negLegacyEnding.id).not.toBe('health_cost_retirement');
    const negOpenEnding = composeOpenLifeEnding(negHealthState, 'health_passing');
    expect(negOpenEnding.wealthBand).toBe('debt');
    const negResult = buildLifeSimResult(negHealthState, 'health_passing');
    expect(
      auditOpenEndingConsistency([{ ...negHealthState, result: negResult }]),
    ).toEqual([]);

    // 2. Age-60 crossroad: settle_retire_60 ends at 60 vs continue_calm_pension continues past 60
    const crossroadEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_60_retirement_crossroad')!;
    const base60: LifeSimState = {
      ...startPlayingLife(createInitialLifeState(9001)),
      age: 60,
      year: 2035,
      career: 'conglomerate',
      annualIncomeMan: 7200,
      cashMan: 25000,
      usStockMan: 25000,
      currentEvent: crossroadEv,
    };
    const retiredAt60 = resolveYearlyChoice(base60, 'settle_retire_60');
    expect(retiredAt60.phase).toBe('ended');
    expect(retiredAt60.endReason).toBe('retirement_60');
    expect(retiredAt60.result?.finalAge).toBe(60);

    const continuedPast60Hub = resolveYearlyChoice(base60, 'continue_calm_pension');
    expect(continuedPast60Hub.phase).toBe('playing');
    expect(continuedPast60Hub.turnMode).toBe('hub');
    expect(continuedPast60Hub.career).toBe('retired');
    expect(continuedPast60Hub.annualIncomeMan).toBe(0);
    expect(continuedPast60Hub.annualPensionMan).toBeGreaterThan(0);
    const continuedPast60 = advanceLifeYears(continuedPast60Hub, 3);
    expect(continuedPast60.age).toBeGreaterThan(60);

    // 3. Same-year multi-step inflection chain (1950 6.25 war s1 -> s2 -> s3 at SAME age/year)
    const warS1 = ALL_LIFE_EVENTS.find((e) => e.id === 'hist_1950_korean_war_s1')!;
    const warBase: LifeSimState = {
      ...startPlayingLife(createInitialLifeState(1925)),
      age: 25,
      year: 1950,
      currentMarket: resolveMarketYear(1950, 'crash', 1950).market,
      currentEvent: warS1,
    };
    const afterWarS1 = resolveYearlyChoice(warBase, warS1.choices[0]!.id);
    expect(afterWarS1.phase).toBe('playing');
    expect(afterWarS1.age).toBe(25);
    expect(afterWarS1.year).toBe(1950);
    expect(afterWarS1.currentEvent?.id).toBe('hist_1950_korean_war_s2');
    expect(afterWarS1.lastTransition?.yearsElapsed).toBe(0);

    const afterWarS2 = resolveYearlyChoice(afterWarS1, afterWarS1.currentEvent!.choices[0]!.id);
    expect(afterWarS2.age).toBe(25);
    expect(afterWarS2.currentEvent?.id).toBe('hist_1950_korean_war_s3');

    const afterWarS3 = resolveYearlyChoice(afterWarS2, afterWarS2.currentEvent!.choices[0]!.id);
    expect(afterWarS3.turnMode).toBe('hub');
    const afterWarAdvanced = advanceLifeYears(afterWarS3, 2);
    expect(afterWarAdvanced.age).toBeGreaterThan(25);

    // 4. 1-time bankruptcy cliff triggers crisis_bankruptcy_rehab; surviving once then re-breaching triggers real bankruptcy ending
    const quietAdultEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_35_health_checkup') ??
      ALL_LIFE_EVENTS.find((e) => e.minAge <= 35 && e.maxAge >= 35 && !e.isScheduledOnly && !e.isCrisisSubStep)!;
    const bankruptProbe: LifeSimState = {
      ...startPlayingLife(createInitialLifeState(3030)),
      age: 35,
      year: 2020,
      career: 'sme_office',
      annualIncomeMan: 3200,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 14000,
      stats: { career: 50, literacy: 50, happiness: 50, health: 75 },
      currentEvent: quietAdultEv,
    };
    const afterDebtHub = resolveYearlyChoice(bankruptProbe, getVisibleChoices(quietAdultEv, bankruptProbe, bankruptProbe.currentMarket)[0]!.id);
    const afterDebtYear =
      afterDebtHub.currentEvent?.id === 'crisis_bankruptcy_rehab'
        ? afterDebtHub
        : advanceLifeYears(afterDebtHub, 1);
    expect(afterDebtYear.phase).toBe('playing');
    expect(afterDebtYear.currentEvent?.id).toBe('crisis_bankruptcy_rehab');
    const debtBeforeRehab = afterDebtYear.otherDebtMan;
    const afterCourtRehab = resolveYearlyChoice(afterDebtYear, 'rehab_court_restructure');
    expect(afterCourtRehab.phase).toBe('playing');
    expect(afterCourtRehab.otherDebtMan).toBeLessThan(debtBeforeRehab);
    const secondBreach = advanceLifeYears({ ...afterCourtRehab, cashMan: 0, otherDebtMan: 7000 }, 1);
    expect(secondBreach.phase).toBe('ended');
    expect(secondBreach.endReason).toBe('bankruptcy');

    // 5. Far-future 2056+ bio augmentation + transcendence culmination
    const transcendEv = ALL_LIFE_EVENTS.find((e) => e.id === 'cyber_115_transcendence')!;
    const cyberState: LifeSimState = {
      ...startPlayingLife(createInitialLifeState(2020)),
      age: 118,
      year: 2138,
      bioAugmentLevel: 3,
      bioMaintenanceCostMan: 4500,
      cashMan: 80000,
      currentMarket: resolveMarketYear(2138, 'expansion', 2138).market,
      currentEvent: transcendEv,
    };
    const afterTranscend = resolveYearlyChoice(cyberState, 'transcend_digital_mind');
    expect(afterTranscend.phase).toBe('ended');
    expect(afterTranscend.endReason).toBe('cyber_transcendence');
    expect(afterTranscend.result?.openEnding.lifeAxis).toBe('bio_longevity');
    expect(auditOpenEndingConsistency([afterTranscend])).toEqual([]);

    // 6. Infinite local archive v1 -> v2 safe migration & deduplication
    const memStore = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStore.set(k, v);
      },
    };
    mockStorage.setItem(
      LEGACY_CODEX_STORAGE_KEY_V1,
      JSON.stringify({
        unlocked: {
          ordinary_salary_billion: {
            count: 2,
            firstUnlockedAt: '2026-12-01T00:00:00.000Z',
            bestNetWorthMan: 125000,
          },
        },
      }),
    );
    const migrated = readLifeArchive(mockStorage);
    expect(migrated.version).toBe(2);
    expect(migrated.records).toHaveLength(1);
    expect(migrated.records[0]?.migratedFromV1).toBe(true);
    expect(migrated.records[0]?.finalNetWorthMan).toBe(125000);
    // Original v1 key stays intact and v2 key is written
    expect(mockStorage.getItem(LEGACY_CODEX_STORAGE_KEY_V1)).not.toBeNull();
    expect(mockStorage.getItem(ARCHIVE_STORAGE_KEY_V2)).not.toBeNull();

    const newRecord = buildArchiveRecordFromState(afterTranscend)!;
    expect(newRecord).not.toBeNull();
    const added1 = appendLifeArchiveRecord(migrated, newRecord, mockStorage);
    expect(added1.added).toBe(true);
    expect(added1.archive.records).toHaveLength(2);
    const addedDup = appendLifeArchiveRecord(added1.archive, newRecord, mockStorage);
    expect(addedDup.added).toBe(false);
    expect(addedDup.archive.records).toHaveLength(2);
  });

  it('1955~1964 출생 코호트 10대(1965~1974년) 이벤트 풀 다양성, 3~5세 유년기 분기, 시대별 의료·바이오 수명 계수를 보장한다', () => {
    // 1. Calendar years 1965~1974 must have >= 10 unique non-scheduled youth (10~19) events
    for (let yr = 1965; yr <= 1974; yr += 1) {
      const eligible = ALL_LIFE_EVENTS.filter(
        (ev) =>
          !ev.isScheduledOnly &&
          !ev.isCrisisSubStep &&
          !ev.isMortalityCrisis &&
          ev.maxAge >= 10 &&
          ev.minAge <= 19 &&
          (ev.minYear === undefined || yr >= ev.minYear) &&
          (ev.maxYear === undefined || yr <= ev.maxYear),
      );
      expect(eligible.length, `Thin youth event pool in ${yr}`).toBeGreaterThanOrEqual(10);
    }

    // 2. 1955~1964 birth cohorts across all 5 tiers x 5 regions complete ages 10~19 with >= 7 non-duplicate turns and never skip age 19
    for (let birthYear = 1955; birthYear <= 1964; birthYear += 1) {
      for (const birthTier of BIRTH_TIER_IDS) {
        for (const regionMeta of REGION_LIST) {
          const { profile, nextRngState } = generateBirthProfile(
            birthYear * 97 + BIRTH_TIER_IDS.indexOf(birthTier) * 17 + REGION_LIST.indexOf(regionMeta) * 31 + 13,
          );
          let state = buildLifeStateFromProfile(
            { ...profile, birthYear, birthRegion: regionMeta.id, birthTier },
            nextRngState,
            'playing',
          );
          const seen = new Set<string>();
          const youthAges: number[] = [];
          let guard = 0;
          while (state.phase === 'playing' && state.age < 20 && guard < 40 && state.currentEvent) {
            const ev = state.currentEvent;
            expect(
              seen.has(ev.id),
              `Duplicate youth event ${ev.id} for ${birthYear}/${birthTier}/${regionMeta.id}`,
            ).toBe(false);
            seen.add(ev.id);
            if (state.age >= 10 && state.age <= 19) youthAges.push(state.age);
            const choices = getVisibleChoices(ev, state, state.currentMarket);
            expect(choices.length).toBeGreaterThanOrEqual(3);
            state = resolveYearlyChoice(state, choices[guard % choices.length]!.id);
            guard += 1;
          }
          expect(
            seen.size,
            `Childhood must complete 3 distinct formative scenes for ${birthYear}/${birthTier}/${regionMeta.id}`,
          ).toBe(3);
          expect(
            youthAges.length,
            `Too few youth turns for ${birthYear}/${birthTier}/${regionMeta.id}`,
          ).toBe(2);
          expect(state.age).toBe(20);
          expect(state.turnMode).toBe('hub');
        }
      }
    }

    // 3. Age 3~5 early childhood offers >= 2 distinct universal events and stays era-accurate pre-1927 (no radio before 1927)
    const age3Events = ALL_LIFE_EVENTS.filter(
      (ev) => !ev.isScheduledOnly && !ev.isCrisisSubStep && ev.minAge <= 3 && ev.maxAge >= 3,
    );
    expect(age3Events.length).toBeGreaterThanOrEqual(2);
    const probeBase = startPlayingLife(createInitialLifeState(2026));
    const pictureBookEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'youth_4_picture_book_evening')!;
    const market1910 = resolveMarketYear(1910, 'sideways', 1).market;
    expect(resolveEventDescription(pictureBookEv, probeBase, market1910)).not.toContain('라디오');

    const firstSalaryEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'youth_19_first_salary_taste')!;
    const market1970 = resolveMarketYear(1970, 'expansion', 1).market;
    expect(resolveEventDescription(firstSalaryEv, probeBase, market1970)).not.toContain('인턴');
    const taxChoice = firstSalaryEv.choices.find((c) => c.id === 'study_tax_deductions')!;
    expect(resolveChoiceLabel(taxChoice, probeBase, market1970)).not.toContain('의료보험');
    const spendChoice = firstSalaryEv.choices.find((c) => c.id === 'celebrate_full_spend')!;
    expect(
      resolveChoiceEffect(firstSalaryEv.id, spendChoice, probeBase, market1970).outcomeText,
    ).not.toContain('자동이체');

    // 4. All emitted addFlags/removeFlags must exist in AUDIT_ALL_FLAGS (prevents typo/orphan flags like arc_value_trap)
    const knownFlags = new Set<string>(AUDIT_ALL_FLAGS);
    const market2024 = resolveMarketYear(2024, 'expansion', 1).market;
    for (const ev of ALL_LIFE_EVENTS) {
      for (const ch of ev.choices) {
        const effects =
          typeof ch.effect === 'function'
            ? [
                ch.effect(probeBase, market2024, { forceOutcome: 'success' }),
                ch.effect(probeBase, market2024, { forceOutcome: 'failure' }),
                ch.effect(probeBase, market2024, { isPreview: true }),
              ]
            : [ch.effect];
        for (const eff of effects) {
          for (const flag of [...(eff.addFlags ?? []), ...(eff.removeFlags ?? [])]) {
            expect(knownFlags.has(flag), `Undeclared flag "${flag}" in ${ev.id}:${ch.id}`).toBe(true);
          }
        }
      }
    }

    // 5. Mortality crisis death branches must not grant positive literacy/happiness upon passing away
    const acuteIllness = ALL_LIFE_EVENTS.find((ev) => ev.id === 'mortality_crisis_acute_illness')!;
    for (const ch of acuteIllness.choices) {
      if (typeof ch.effect === 'function') {
        const failEff = ch.effect(probeBase, market2024, { forceOutcome: 'failure' });
        if (failEff.triggerPassing) {
          expect(failEff.statsDelta?.literacy ?? 0, `Positive literacy on death in ${ch.id}`).toBeLessThanOrEqual(0);
          expect(failEff.statsDelta?.happiness ?? 0, `Positive happiness on death in ${ch.id}`).toBeLessThanOrEqual(0);
        }
      }
    }

    // 6. Era medicine mortality multiplier decreases across eras and unpaid bio maintenance degrades toward baseline without exceeding natural mortality
    expect(getEraMedicineMultiplier(1955)).toBeGreaterThan(getEraMedicineMultiplier(1985));
    expect(getEraMedicineMultiplier(1985)).toBeGreaterThan(getEraMedicineMultiplier(2020));
    expect(getEraMedicineMultiplier(2020)).toBeGreaterThan(getEraMedicineMultiplier(2040));
    expect(getEraMedicineMultiplier(2040)).toBeGreaterThan(getEraMedicineMultiplier(2085));
    expect(getBioAugmentMortalityMultiplier(1, 70, true)).toBeLessThanOrEqual(0.95);
    expect(getBioAugmentMortalityMultiplier(2, 70, false)).toBeLessThan(
      getBioAugmentMortalityMultiplier(1, 70, false),
    );
  });

  it('노후 저자산 적자 방지, 바이오 유지비 상한, 주택담보 LTV 상한, 은퇴 후 커리어 결말과 생애축 분류 정합성을 보장한다', () => {
    const quietZeroCostEvent: LifeEventDefinition = {
      id: 'test_quiet_senior_year',
      category: 'life',
      minAge: 60,
      maxAge: 130,
      priority: 50,
      title: '조용한 노후 일상 점검',
      description: '올해는 큰 지출 없이 생활 리듬과 건강만 차분히 살핍니다.',
      choices: [
        {
          id: 'calm_routine',
          label: '동네 산책과 가계부 정리로 차분히 보내기',
          detail: '추가 비용 없이 평온하게 보냅니다.',
          effect: {
            statsDelta: { health: 1, happiness: 1 },
            outcomeText: '무리 없는 일상을 지키며 한 해를 보냈습니다.',
          },
        },
        {
          id: 'community_tea',
          label: '이웃들과 차를 나누며 소식을 나누기',
          detail: '관계를 유지합니다.',
          effect: {
            statsDelta: { happiness: 2 },
            outcomeText: '이웃들과 안부를 나누며 마음을 챙겼습니다.',
          },
        },
        {
          id: 'library_reading',
          label: '도서관에서 책을 읽으며 시간을 보내기',
          detail: '조용히 독서합니다.',
          effect: {
            statsDelta: { literacy: 2 },
            outcomeText: '도서관에서 조용히 책을 읽으며 한 해를 넘겼습니다.',
          },
        },
      ],
    };

    // 1. Low-asset retired senior (age 85) with 0 financial assets must NOT accumulate unsecured otherDebtMan
    const baseSeed = startPlayingLife(createInitialLifeState(4242));
    const lowAssetSenior: LifeSimState = {
      ...baseSeed,
      age: 85,
      year: 2045,
      career: 'retired',
      careerTitle: '은퇴자',
      housing: 'monthly_rent',
      annualIncomeMan: 0,
      annualPensionMan: 1200,
      annualLivingCostMan: 2600,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      stats: { career: 50, literacy: 50, happiness: 65, health: 75 },
      currentMarket: resolveMarketYear(2045, 'sideways', 2045).market,
      currentEvent: quietZeroCostEvent,
    };
    const afterLowAssetSenior = resolveYearlyChoice(lowAssetSenior, 'calm_routine');
    expect(afterLowAssetSenior.otherDebtMan).toBe(0);

    // 2. Bio-augmented senior (age 96) with 0 cash triggers bio_maintenance_unpaid and caps maintenance cost without unsecured debt,
    //    and does NOT clear bio_maintenance_unpaid on subsequent years after maintenance drops to <= 180 or 0 (prevents free immortality).
    const unpaidBioSenior: LifeSimState = {
      ...lowAssetSenior,
      age: 96,
      year: 2096,
      bioAugmentLevel: 2,
      bioMaintenanceCostMan: 3200,
      currentMarket: resolveMarketYear(2096, 'sideways', 2096).market,
    };
    const afterUnpaidBio = advanceLifeYears(resolveYearlyChoice(unpaidBioSenior, 'calm_routine'), 1);
    expect(afterUnpaidBio.otherDebtMan).toBe(0);
    expect(afterUnpaidBio.flags).toContain('bio_maintenance_unpaid');
    expect(afterUnpaidBio.bioMaintenanceCostMan).toBeLessThanOrEqual(180);

    // Next year even with surplus pension, bio_maintenance_unpaid MUST persist when bioMaintenanceCostMan <= 180 or 0
    const afterUnpaidBioYr2 = advanceLifeYears(
      resolveYearlyChoice(
        {
          ...afterUnpaidBio,
          phase: 'playing',
          result: null,
          annualPensionMan: 2600,
          bioMaintenanceCostMan: 0,
          stats: { ...afterUnpaidBio.stats, health: 80 },
          currentEvent: quietZeroCostEvent,
        },
        'calm_routine',
      ),
      1,
    );
    expect(afterUnpaidBioYr2.flags).toContain('bio_maintenance_unpaid');

    // 3. Senior homeowner equity tap stops at 85% LTV and reverse mortgage stays non-recourse even in a housing crash
    const seniorHomeowner: LifeSimState = {
      ...lowAssetSenior,
      age: 82,
      year: 2042,
      housing: 'owner',
      homeValueMan: 40000,
      homeOwnedYears: 22,
      mortgageDebtMan: 36400,
      annualPensionMan: 900,
      currentMarket: resolveMarketYear(2042, 'sideways', 2042).market,
    };
    const afterHomeTap = resolveYearlyChoice(seniorHomeowner, 'calm_routine');
    expect(afterHomeTap.otherDebtMan).toBe(0);
    expect(afterHomeTap.mortgageDebtMan).toBeLessThanOrEqual(afterHomeTap.homeValueMan);

    const reverseMortgageCrashSenior: LifeSimState = {
      ...seniorHomeowner,
      reverseMortgageActive: true,
      homeValueMan: 35000,
      mortgageDebtMan: 34500,
      currentMarket: {
        ...resolveMarketYear(2042, 'crash', 2042).market,
        regime: 'crash',
        housingPct: -18,
      },
    };
    const afterReverseCrash = resolveYearlyChoice(reverseMortgageCrashSenior, 'calm_routine');
    expect(afterReverseCrash.otherDebtMan).toBe(0);
    expect(afterReverseCrash.mortgageDebtMan).toBeLessThanOrEqual(afterReverseCrash.homeValueMan);

    // 3b. Broke senior encountering future_climate_housing:clim_move_cooler_region does NOT incur unsecured debt
    const climateEvent = ALL_LIFE_EVENTS.find((ev) => ev.id === 'future_climate_housing')!;
    expect(climateEvent).toBeDefined();
    const afterClimateMove = resolveYearlyChoice(
      {
        ...lowAssetSenior,
        age: 70,
        year: 2040,
        cashMan: 0,
        otherDebtMan: 0,
        currentEvent: climateEvent,
        currentMarket: resolveMarketYear(2040, 'sideways', 2040).market,
      },
      'clim_move_cooler_region',
    );
    expect(afterClimateMove.otherDebtMan).toBe(0);

    // 4. career_salary_climber ending stays reachable after automatic retirement at age 65+ (annualIncomeMan === 0)
    const retiredCareerClimber = makeBaseEndedState({
      age: 78,
      year: 2058,
      career: 'retired',
      annualIncomeMan: 0,
      annualPensionMan: 3200,
      stats: { career: 80, literacy: 55, happiness: 55, health: 65 },
      cashMan: 15000,
      krStockMan: 10000,
      usStockMan: 10000,
    });
    expect(evaluateLifeEnding(retiredCareerClimber, 'natural_passing').id).toBe(
      'career_salary_climber',
    );

    // 5. classifyLifeAxis does not give minimal_freedom double-flag bonus to a Seoul homeowner
    const seoulOwnerWithFlags = makeBaseEndedState({
      age: 80,
      currentRegion: 'seoul_other',
      housing: 'owner',
      homeOwnedYears: 22,
      homeValueMan: 50000,
      mortgageDebtMan: 0,
      annualLivingCostMan: 2600,
      flags: ['rural_homestead', 'global_nomad_track'],
      cashMan: 12000,
      krStockMan: 5000,
      usStockMan: 5000,
    });
    expect(classifyLifeAxis(seoulOwnerWithFlags, 'natural_passing', 72000)).toBe('home_roots');

    // 6. Expanded v4.0 quality audits pass with 0 violations on active event pool
    expect(auditChoicePreviewHonesty(ALL_LIFE_EVENTS)).toEqual([]);
    expect(auditChoiceTelegraphing(ALL_LIFE_EVENTS)).toEqual([]);
    expect(auditEventWritingCompliance(ALL_LIFE_EVENTS)).toEqual([]);
  });

  it('6단계 가족·자산 사이클(결혼·비혼, 출산·딩크, 중년 비혼, 중년 이혼·재산분할, 재혼·재건, 황혼 이혼·졸혼)의 회계 정합성·시대 고증·열린 결말 일치성을 보장한다', () => {
    const base = startPlayingLife(createInitialLifeState(2026));

    // 1. Stage 1A & 1B: Marriage vs single_by_choice + childbirth scheduling & historic separation
    const modernMar = ALL_LIFE_EVENTS.find((ev) => ev.id === 'life_29_marriage_decision')!;
    const histMar = ALL_LIFE_EVENTS.find((ev) => ev.id === 'hist_general_family_wedding')!;
    expect(modernMar.priority).toBeGreaterThanOrEqual(92);
    expect(histMar.priority).toBeGreaterThanOrEqual(92);

    const marState: LifeSimState = {
      ...base,
      age: 31,
      year: 2018,
      cashMan: 6000,
      annualIncomeMan: 4800,
      annualLivingCostMan: 2600,
      currentMarket: resolveMarketYear(2018, 'sideways', 2018).market,
      currentEvent: modernMar,
    };
    const afterSingle = resolveYearlyChoice(marState, 'stay_single_freedom');
    expect(afterSingle.flags).toContain('single_by_choice');
    expect(afterSingle.flags).not.toContain('married');

    const afterMarried = resolveYearlyChoice(marState, 'marry_practical_dual_income');
    expect(afterMarried.flags).toContain('married');
    expect(afterMarried.flags).not.toContain('has_child');
    expect(
      afterMarried.scheduledEvents.some((s) => s.eventId === 'life_32_childbirth_choice') ||
        afterMarried.currentEvent?.id === 'life_32_childbirth_choice',
    ).toBe(true);

    // Historic wedding must NOT auto-grant has_child; it schedules historic childbirth pre-1972
    const histMarState: LifeSimState = {
      ...base,
      age: 24,
      year: 1962,
      cashMan: 1200,
      annualIncomeMan: 2600,
      currentMarket: resolveMarketYear(1962, 'sideways', 1962).market,
      currentEvent: histMar,
    };
    const afterHistMar = resolveYearlyChoice(histMarState, 'simple_warm_wedding');
    expect(afterHistMar.flags).toContain('married');
    expect(afterHistMar.flags).not.toContain('has_child');
    expect(
      afterHistMar.scheduledEvents.some((s) => s.eventId === 'hist_family_childbirth_choice') ||
        afterHistMar.currentEvent?.id === 'hist_family_childbirth_choice',
    ).toBe(true);

    // 2. Stage 2A & 2B: Childbirth vs DINK era accuracy (no '딩크' pre-2000) & zero-cash dink_couple flag preservation
    const modernChild = ALL_LIFE_EVENTS.find((ev) => ev.id === 'life_32_childbirth_choice')!;
    const histChild = ALL_LIFE_EVENTS.find((ev) => ev.id === 'hist_family_childbirth_choice')!;
    const dinkChoice = modernChild.choices.find((c) => c.id === 'dink_focus_freedom')!;
    const mkt1995 = resolveMarketYear(1995, 'sideways', 1995).market;
    const mkt2010 = resolveMarketYear(2010, 'sideways', 2010).market;
    expect(resolveChoiceLabel(dinkChoice, marState, mkt1995)).not.toContain('딩크');
    expect(resolveChoiceLabel(dinkChoice, marState, mkt2010)).toContain('딩크');

    const zeroCashDinkProbe: LifeSimState = {
      ...marState,
      age: 34,
      year: 2010,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      flags: ['married'],
      currentMarket: mkt2010,
      currentEvent: modernChild,
    };
    const afterZeroCashDink = resolveYearlyChoice(zeroCashDinkProbe, 'dink_focus_freedom');
    expect(afterZeroCashDink.flags).toContain('dink_couple');
    expect(afterZeroCashDink.flags).not.toContain('has_child');
    expect(afterZeroCashDink.cashMan).toBeGreaterThanOrEqual(0);

    const histChildState: LifeSimState = {
      ...histMarState,
      age: 27,
      year: 1965,
      flags: ['married'],
      currentMarket: resolveMarketYear(1965, 'expansion', 1965).market,
      currentEvent: histChild,
    };
    const afterHistChild = resolveYearlyChoice(histChildState, 'hist_have_child_warm');
    expect(afterHistChild.flags).toContain('has_child');

    // 3. Stage 3: Midlife single crossroad era check (no '개인연금' pre-1994) & flag transition
    const midSingleEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'life_40_single_midlife_crossroad')!;
    const soloFortressChoice = midSingleEv.choices.find((c) => c.id === 'solo_home_pension_fortress')!;
    const mkt1985 = resolveMarketYear(1985, 'sideways', 1985).market;
    expect(resolveChoiceLabel(soloFortressChoice, marState, mkt1985)).not.toContain('개인연금');
    expect(resolveChoiceLabel(soloFortressChoice, marState, mkt2010)).toContain('개인연금');

    const midSingleState: LifeSimState = {
      ...marState,
      age: 42,
      year: 2010,
      flags: ['single_by_choice'],
      currentMarket: mkt2010,
      currentEvent: midSingleEv,
    };
    const afterLateMar = resolveYearlyChoice(midSingleState, 'late_marriage_partner');
    expect(afterLateMar.flags).toContain('married');
    expect(afterLateMar.flags).not.toContain('single_by_choice');

    // 4. Stage 4: Midlife divorce asset division (homeowner + zero-liquid edge cases + contested litigation)
    const divorceEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'life_40_midlife_divorce_crossroad')!;
    const ownerMarriedState: LifeSimState = {
      ...marState,
      age: 43,
      year: 2020,
      housing: 'owner',
      homeValueMan: 60000,
      mortgageDebtMan: 20000,
      cashMan: 10000,
      krStockMan: 10000,
      usStockMan: 10000,
      highRiskMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 7000,
      annualLivingCostMan: 3200,
      flags: ['married', 'dink_couple'],
      currentMarket: resolveMarketYear(2020, 'sideways', 2020).market,
      currentEvent: divorceEv,
    };
    const nwBeforeDivorce = computeNetWorthMan(ownerMarriedState);
    const afterAmicableDiv = resolveYearlyChoice(ownerMarriedState, 'divorce_amicable_split');
    expect(afterAmicableDiv.flags).toContain('divorced');
    expect(afterAmicableDiv.flags).not.toContain('married');
    expect(afterAmicableDiv.flags).not.toContain('dink_couple');
    expect(afterAmicableDiv.housing).toBe('monthly_rent');
    expect(afterAmicableDiv.homeValueMan).toBe(0);
    expect(afterAmicableDiv.mortgageDebtMan).toBe(0);
    expect(afterAmicableDiv.cashMan).toBeGreaterThanOrEqual(0);
    expect(afterAmicableDiv.krStockMan).toBeGreaterThanOrEqual(0);
    expect(afterAmicableDiv.usStockMan).toBeGreaterThanOrEqual(0);
    expect(computeNetWorthMan(afterAmicableDiv)).toBeLessThan(nwBeforeDivorce * 0.8);
    expect(afterAmicableDiv.annualIncomeMan).toBeLessThan(ownerMarriedState.annualIncomeMan);
    expect(afterAmicableDiv.annualLivingCostMan).toBeLessThan(ownerMarriedState.annualLivingCostMan);
    expect(
      afterAmicableDiv.scheduledEvents.some((s) => s.eventId === 'life_46_remarriage_rebuild_crossroad'),
    ).toBe(true);

    // Divorce with child raises living cost (single-parent / child support burden)
    const parentDivState: LifeSimState = {
      ...ownerMarriedState,
      flags: ['married', 'has_child'],
    };
    const afterParentDiv = resolveYearlyChoice(parentDivState, 'divorce_amicable_split');
    expect(afterParentDiv.annualLivingCostMan).toBeGreaterThan(parentDivState.annualLivingCostMan);

    // Zero-liquid renter divorce must not produce negative cash or phantom debt overflow
    const zeroLiquidDivState: LifeSimState = {
      ...ownerMarriedState,
      housing: 'monthly_rent',
      homeValueMan: 0,
      mortgageDebtMan: 0,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 4500,
    };
    const afterZeroDiv = resolveYearlyChoice(zeroLiquidDivState, 'divorce_amicable_split');
    expect(afterZeroDiv.cashMan).toBeGreaterThanOrEqual(0);
    expect(afterZeroDiv.flags).toContain('divorced');

    // Contested litigation: success keeps strictly more wealth than failure
    const contestedChoice = divorceEv.choices.find((c) => c.id === 'divorce_contested_litigation')!;
    const sucLit = resolveChoiceEffect(divorceEv.id, contestedChoice, ownerMarriedState, ownerMarriedState.currentMarket, {
      forceOutcome: 'success',
    });
    const failLit = resolveChoiceEffect(divorceEv.id, contestedChoice, ownerMarriedState, ownerMarriedState.currentMarket, {
      forceOutcome: 'failure',
    });
    expect(sucLit.cashDeltaMan ?? 0).toBeGreaterThan(failLit.cashDeltaMan ?? 0);

    // 5. Stage 5: Post-divorce remarriage vs solo rebuild
    const remarEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'life_46_remarriage_rebuild_crossroad')!;
    expect(remarEv.isScheduledOnly).toBe(true);
    const remarState: LifeSimState = {
      ...ownerMarriedState,
      age: 48,
      year: 2025,
      flags: ['divorced'],
      currentMarket: resolveMarketYear(2025, 'sideways', 2025).market,
      currentEvent: remarEv,
    };
    const afterRemarry = resolveYearlyChoice(remarState, 'remarry_separate_assets');
    expect(afterRemarry.flags).toContain('married');
    expect(afterRemarry.flags).toContain('remarried');

    // 6. Stage 6: Twilight divorce & jolhon era accuracy (no 분할연금 pre-1999, no 졸혼 pre-2015) & pension/home split
    const twilightEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'senior_65_twilight_divorce_jolhon')!;
    const twDivChoice = twilightEv.choices.find((c) => c.id === 'twilight_divorce_split')!;
    const twJolChoice = twilightEv.choices.find((c) => c.id === 'twilight_jolhon_separate')!;
    const mkt1998 = resolveMarketYear(1998, 'sideways', 1998).market;
    const mkt1999 = resolveMarketYear(1999, 'sideways', 1999).market;
    const mkt2014 = resolveMarketYear(2014, 'sideways', 2014).market;
    const mkt2015 = resolveMarketYear(2015, 'sideways', 2015).market;

    expect(resolveEventDescription(twilightEv, ownerMarriedState, mkt1998)).not.toContain('분할연금');
    expect(resolveChoiceLabel(twDivChoice, ownerMarriedState, mkt1998)).not.toContain('분할연금');
    expect(resolveChoiceLabel(twDivChoice, ownerMarriedState, mkt1999)).toContain('분할연금');
    expect(resolveEventTitle(twilightEv, ownerMarriedState, mkt2014)).not.toContain('졸혼');
    expect(resolveChoiceLabel(twJolChoice, ownerMarriedState, mkt2014)).not.toContain('졸혼');
    expect(resolveEventTitle(twilightEv, ownerMarriedState, mkt2015)).toContain('졸혼');
    expect(resolveChoiceLabel(twJolChoice, ownerMarriedState, mkt2015)).toContain('졸혼');

    const seniorMarriedState: LifeSimState = {
      ...ownerMarriedState,
      age: 66,
      year: 2020,
      career: 'retired',
      annualIncomeMan: 0,
      annualPensionMan: 1600,
      flags: ['married', 'has_child'],
      currentMarket: resolveMarketYear(2020, 'sideways', 2020).market,
      currentEvent: twilightEv,
    };
    const afterTwDiv = resolveYearlyChoice(seniorMarriedState, 'twilight_divorce_split');
    expect(afterTwDiv.flags).toContain('twilight_divorce');
    expect(afterTwDiv.flags).toContain('divorced');
    expect(afterTwDiv.flags).not.toContain('married');
    expect(afterTwDiv.annualPensionMan).toBeLessThan(seniorMarriedState.annualPensionMan);
    expect(afterTwDiv.otherDebtMan).toBe(0);

    const afterJolhon = resolveYearlyChoice(seniorMarriedState, 'twilight_jolhon_separate');
    expect(afterJolhon.flags).toContain('married');
    expect(afterJolhon.flags).toContain('jolhon_living');
    expect(afterJolhon.housing).toBe('owner');

    // 7. Open-ending truthfulness, cumulative ledger category, and non-parent senior event copy
    const familyProfiles: Array<{ label: string; flags: string[]; age: number; year: number }> = [
      { label: 'single', flags: ['single_by_choice'], age: 82, year: 2042 },
      { label: 'dink', flags: ['married', 'dink_couple'], age: 84, year: 2044 },
      { label: 'divorced_solo', flags: ['divorced'], age: 79, year: 2039 },
      { label: 'divorced_parent', flags: ['divorced', 'has_child'], age: 81, year: 2041 },
      { label: 'remarried', flags: ['divorced', 'married', 'remarried'], age: 85, year: 2045 },
      { label: 'twilight_div', flags: ['divorced', 'twilight_divorce', 'has_child'], age: 83, year: 2043 },
      { label: 'jolhon', flags: ['married', 'jolhon_living'], age: 86, year: 2046 },
      { label: 'cohabit', flags: ['single_by_choice', 'cohabiting_partner'], age: 80, year: 2040 },
    ];
    const endedProbes = familyProfiles.map((fp) => {
      const s = makeBaseEndedState({
        age: fp.age,
        year: fp.year,
        flags: fp.flags,
        stats: { career: 62, literacy: 64, happiness: 78, health: 68 },
      });
      const res = buildLifeSimResult(s, 'natural_passing');
      return { ...s, result: res };
    });
    expect(auditOpenEndingConsistency(endedProbes)).toEqual([]);

    // Non-parents must never get child-legacy prose
    const dinkEnded = endedProbes[1]!.result!.openEnding;
    expect(dinkEnded.legacyLine).not.toContain('자녀와 가족의 다음 출발선');
    expect(dinkEnded.paragraphs[1]).toContain('딩크');

    // Ledger family category inference covers all new family-cycle ripples
    for (const label of [
      '비혼을 택해 1인 가구 고정비와 자유를 유지함',
      '자녀 없이 딩크 가계로 저축 여력을 높임',
      '협의 이혼으로 자산을 분할하고 1인 가계로 독립함',
      '이혼을 딛고 재혼해 새 가계를 꾸림',
      '자산은 함께 지키며 졸혼으로 독립된 노후를 보냄',
    ]) {
      expect(inferRippleCategory('life', 40, label)).toBe('family');
    }

    // Non-parent seniors see adapted non-parent wording on senior_72_grandchild_gift
    const giftEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'senior_72_grandchild_gift')!;
    const soloSenior = makeBaseEndedState({ age: 74, year: 2035, flags: ['single_by_choice'] });
    expect(resolveEventTitle(giftEv, soloSenior, mkt2015)).not.toContain('자녀');
    expect(resolveEventDescription(giftEv, soloSenior, mkt2015)).not.toContain('자녀');
  });

  it('역모기지 매도 해제, 깡통 주담대 이혼 정산, 복합 가족 플래그(재혼+황혼이혼·비혼+동거·1995 이전 시대어) 및 비자녀 초장수 정합성을 보장한다', () => {
    const base = startPlayingLife(createInitialLifeState(2026));
    const mkt2030 = resolveMarketYear(2030, 'sideways', 2030).market;
    const mkt2022 = resolveMarketYear(2022, 'crash', 2022).market;
    const mkt1975 = resolveMarketYear(1975, 'sideways', 1975).market;
    const mkt2075 = resolveMarketYear(2075, 'expansion', 2075).market;

    // 1. Reverse mortgage active must clear to false upon twilight divorce sellHome AND quickSellHome
    const twilightEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'senior_65_twilight_divorce_jolhon')!;
    const revMortOwner: LifeSimState = {
      ...base,
      age: 68,
      year: 2030,
      career: 'retired',
      housing: 'owner',
      homeValueMan: 50000,
      mortgageDebtMan: 10000,
      reverseMortgageActive: true,
      cashMan: 5000,
      krStockMan: 2000,
      usStockMan: 2000,
      highRiskMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 2000,
      flags: ['married', 'has_child'],
      currentMarket: mkt2030,
      currentEvent: twilightEv,
    };
    const afterTwRev = resolveYearlyChoice(revMortOwner, 'twilight_divorce_split');
    expect(afterTwRev.housing).toBe('monthly_rent');
    expect(afterTwRev.homeValueMan).toBe(0);
    expect(afterTwRev.reverseMortgageActive).toBe(false);

    const afterQuickRev = quickSellHome(revMortOwner);
    expect(afterQuickRev.housing).toBe('jeonse');
    expect(afterQuickRev.homeValueMan).toBe(0);
    expect(afterQuickRev.reverseMortgageActive).toBe(false);

    // 2. Underwater mortgage (homeValue < mortgageDebt) + zero cash on Stage 4 & Stage 6 divorce => 0 positive split
    const divorceEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'life_40_midlife_divorce_crossroad')!;
    const underwaterMarried: LifeSimState = {
      ...base,
      age: 42,
      year: 2022,
      housing: 'owner',
      homeValueMan: 20000,
      mortgageDebtMan: 28000,
      cashMan: 0,
      krStockMan: 1000,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 6000,
      flags: ['married', 'has_child'],
      currentMarket: mkt2022,
      currentEvent: divorceEv,
    };
    const amicableEff = resolveChoiceEffect(
      divorceEv.id,
      divorceEv.choices.find((c) => c.id === 'divorce_amicable_split')!,
      underwaterMarried,
      mkt2022,
    );
    expect(amicableEff.cashDeltaMan).toBe(0);
    const afterUnderwaterDiv = resolveYearlyChoice(underwaterMarried, 'divorce_amicable_split');
    expect(afterUnderwaterDiv.cashMan).toBeGreaterThanOrEqual(0);
    expect(afterUnderwaterDiv.homeValueMan).toBe(0);
    expect(afterUnderwaterDiv.mortgageDebtMan).toBe(0);

    const twUnderEff = resolveChoiceEffect(
      twilightEv.id,
      twilightEv.choices.find((c) => c.id === 'twilight_divorce_split')!,
      { ...underwaterMarried, age: 66, year: 2030, currentMarket: mkt2030 },
      mkt2030,
    );
    expect(twUnderEff.cashDeltaMan).toBe(0);

    // 3. Compound flag truthfulness (remarried+twilight_divorce, single+cohabiting, remarried legacy, pre-1995 era wording)
    const compoundProfiles = [
      {
        birthYear: 1960,
        age: 78,
        year: 2038,
        flags: ['has_child', 'divorced', 'remarried', 'twilight_divorce'],
        happiness: 85,
      },
      {
        birthYear: 1980,
        age: 78,
        year: 2058,
        flags: ['single_by_choice', 'cohabiting_partner'],
        happiness: 78,
      },
      {
        birthYear: 1970,
        age: 80,
        year: 2050,
        flags: ['married', 'divorced', 'remarried'],
        happiness: 76,
      },
      {
        birthYear: 1905,
        age: 70,
        year: 1975,
        flags: ['single_by_choice'],
        happiness: 72,
      },
      {
        birthYear: 1905,
        age: 70,
        year: 1975,
        flags: ['divorced', 'has_child'],
        happiness: 72,
      },
    ];
    const endedCompounds = compoundProfiles.map((cp) => {
      const s = makeBaseEndedState({
        profile: { ...base.profile, birthYear: cp.birthYear },
        age: cp.age,
        year: cp.year,
        flags: cp.flags,
        cashMan: 35000,
        krStockMan: 0,
        usStockMan: 0,
        highRiskMan: 0,
        homeValueMan: 0,
        mortgageDebtMan: 0,
        otherDebtMan: 0,
        stats: { career: 58, literacy: 58, happiness: cp.happiness, health: 68 },
      });
      return { ...s, result: buildLifeSimResult(s, 'natural_passing') };
    });
    expect(auditOpenEndingConsistency(endedCompounds)).toEqual([]);

    // Cohabiting + single_by_choice butterfly report reflects cohabitation, not solo 1-person household
    const cohabitBf = buildButterflyReport(endedCompounds[1]!);
    expect(cohabitBf.some((b) => b.habit.includes('동거'))).toBe(true);
    expect(cohabitBf.some((b) => b.habit.includes('1인 가구'))).toBe(false);

    // Pre-1995 butterfly reports avoid modern 비혼 / 한부모 / 재산 분할 terms
    const histSingleBf = buildButterflyReport(endedCompounds[3]!);
    expect(histSingleBf.some((b) => /비혼|1인 가구/.test(b.habit + b.impact))).toBe(false);
    const histDivBf = buildButterflyReport(endedCompounds[4]!);
    expect(histDivBf.some((b) => /한부모|재산 분할/.test(b.habit + b.impact))).toBe(false);

    // 4. Non-parent seniors on senior_72_grandchild_gift, cyber_generation_gap, cyber_115_transcendence
    const soloOld: LifeSimState = {
      ...base,
      age: 92,
      year: 2075,
      bioAugmentLevel: 2,
      cashMan: 10000,
      flags: ['single_by_choice'],
      currentMarket: mkt2075,
    };
    const giftEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'senior_72_grandchild_gift')!;
    const giftEff = resolveChoiceEffect(
      giftEv.id,
      giftEv.choices.find((c) => c.id === 'gift_generous_support')!,
      soloOld,
      mkt2075,
    );
    expect(giftEff.addFlags ?? []).not.toContain('grandchild_supported');

    const genGapEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'cyber_generation_gap')!;
    expect(resolveEventTitle(genGapEv, soloOld, mkt2075)).not.toContain('증손주');
    expect(resolveEventDescription(genGapEv, soloOld, mkt2075)).not.toContain('4대');
    const genSeedEff = resolveChoiceEffect(
      genGapEv.id,
      genGapEv.choices.find((c) => c.id === 'gen_early_seed_share')!,
      soloOld,
      mkt2075,
    );
    expect(genSeedEff.addFlags ?? []).not.toContain('grandchild_supported');

    const transEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'cyber_115_transcendence')!;
    const transEff = resolveChoiceEffect(
      transEv.id,
      transEv.choices.find((c) => c.id === 'transcend_give_all_and_close')!,
      { ...soloOld, age: 118 },
      mkt2075,
    );
    expect(transEff.addFlags ?? []).not.toContain('grandchild_supported');

    // 5. Era audit checks Stage 5 remarriage event (previously skipped) & pre-1991/1995 rules
    const remarryEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'life_46_remarriage_rebuild_crossroad')!;
    expect(
      resolveEventDescription(
        remarryEv,
        { ...base, age: 45, year: 1975, flags: ['divorced', 'has_child'], currentMarket: mkt1975 },
        mkt1975,
      ),
    ).not.toContain('한부모');
    expect(auditEventsEraAnachronisms([divorceEv, remarryEv, twilightEv])).toEqual([]);
  });

  it('Cycle 6 정합성: pension_disciplined 60세 연금 보너스 작동, 적자 결말 모순 0건, 무부채 자가·은퇴 서사 일치, 데드 플래그 참조 0건을 보장한다', () => {
    const base = startPlayingLife(createInitialLifeState(2026));
    const mkt2025 = resolveMarketYear(2025, 'sideways', 2025).market;
    const crossroadEv = ALL_LIFE_EVENTS.find((ev) => ev.id === 'life_60_retirement_crossroad')!;

    // 1. pension_disciplined flag grants +200만/yr habit bonus when senior pension initializes at age 60
    const age60Base: LifeSimState = {
      ...base,
      profile: { ...base.profile, birthTier: 'middle' },
      age: 60,
      year: 2025,
      career: 'sme_office',
      housing: 'jeonse',
      annualPensionMan: 0,
      cashMan: 15000,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 0,
      flags: ['age19_settled'],
      currentMarket: mkt2025,
      currentEvent: crossroadEv,
    };
    const withoutFlag = resolveYearlyChoice(age60Base, 'continue_calm_pension');
    const withFlag = resolveYearlyChoice(
      { ...age60Base, flags: ['age19_settled', 'pension_disciplined'] },
      'continue_calm_pension',
    );
    expect(withFlag.annualPensionMan - withoutFlag.annualPensionMan).toBe(200);

    // Pre-60 small private pension add-on must NOT cancel base national pension at age 60
    const withPre60Addon = resolveYearlyChoice(
      { ...age60Base, annualPensionMan: 260 },
      'continue_active_work',
    );
    expect(withPre60Addon.annualPensionMan).toBeGreaterThanOrEqual(1100);

    // 2. Negative net worth never triggers positive/principal-safe endings; otherDebtMan blocks debt_free_home_peace
    const negSafety = makeBaseEndedState({
      age: 82,
      year: 2050,
      career: 'retired',
      housing: 'monthly_rent',
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      otherDebtMan: 3200,
      allocation: { cashPct: 75, krStockPct: 10, usStockPct: 15, highRiskPct: 0 },
      stats: { career: 55, literacy: 55, happiness: 86, health: 74 },
      flags: ['married', 'has_child', 'safety_first'],
    });
    const negSafetyRes = buildLifeSimResult(negSafety, 'natural_passing');
    expect(negSafetyRes.ending.id).not.toBe('safety_deposit_citizen');
    expect(negSafetyRes.ending.id).not.toBe('inflation_eroded_saver');
    expect(negSafetyRes.ending.id).not.toBe('family_and_time_first');
    expect(auditOpenEndingConsistency([{ ...negSafety, result: negSafetyRes }])).toEqual([]);

    const ownerWithOtherDebt = makeBaseEndedState({
      age: 76,
      year: 2048,
      career: 'retired',
      careerTitle: '은퇴자',
      housing: 'owner',
      homeValueMan: 50000,
      homeOwnedYears: 24,
      mortgageDebtMan: 0,
      otherDebtMan: 4000,
      cashMan: 5000,
      krStockMan: 0,
      usStockMan: 0,
      stats: { career: 55, literacy: 55, happiness: 82, health: 70 },
      flags: ['bought_home'],
    });
    const ownerDebtRes = buildLifeSimResult(ownerWithOtherDebt, 'natural_passing');
    expect(ownerDebtRes.ending.id).not.toBe('debt_free_home_peace');
    expect(ownerDebtRes.openEnding.title).not.toContain('빚 없는 내 집을 세워');
    expect(ownerDebtRes.openEnding.paragraphs.join(' ')).not.toContain('은퇴자의 자리를 지키며');
    expect(
      auditOpenEndingConsistency([{ ...ownerWithOtherDebt, result: ownerDebtRes }]),
    ).toEqual([]);

    // 3. Family butterfly impact is preserved even when both childhood and arc impacts exist
    const richTrajectory = makeBaseEndedState({
      age: 74,
      year: 2046,
      flags: [
        'childhood_shareholder',
        'econ_club',
        'allowance_ledger',
        'arc_startup_success',
        'arc_global_success',
        'twilight_divorce',
      ],
    });
    const richBf = buildButterflyReport(richTrajectory);
    expect(richBf.some((b) => b.habit.includes('황혼 이혼'))).toBe(true);

    // 4. Static flag reference integrity: every flag checked in engine/endings/open-ending/events must be written somewhere
    const libDir = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../src/lib/investor-life',
    );
    const tsFiles = fs
      .readdirSync(libDir)
      .filter((f) => f.endsWith('.ts') && f !== 'quality-rules.ts');
    const written = new Set<string>(['bankrupted']); // legacy synthetic ending flag
    const read = new Set<string>();
    for (const file of tsFiles) {
      const src = fs.readFileSync(path.join(libDir, file), 'utf-8');
      for (const m of src.matchAll(/(?:addFlags\s*:\s*[^\n]+|nextFlags\.push\([^\n]+|flagSet\.add\([^\n]+)/g)) {
        for (const s of m[0].matchAll(/'([a-z0-9_]+)'/g)) {
          written.add(s[1]!);
        }
      }
      // Also capture multi-line addFlags arrays/ternaries
      for (const m of src.matchAll(/addFlags\s*:[\s\S]{0,220}?(?:,|\n\s*[a-zA-Z]+:|\})/g)) {
        for (const s of m[0].matchAll(/'([a-z0-9_]+)'/g)) {
          written.add(s[1]!);
        }
      }
      for (const m of src.matchAll(
        /(?:flags\.includes|hasFlag|nextFlags\.includes|nextFlags\.indexOf)\(\s*'([a-z0-9_]+)'/g,
      )) {
        read.add(m[1]!);
      }
    }
    const deadReadFlags = [...read].filter((fl) => !written.has(fl));
    expect(deadReadFlags, `Unwritten read-only flags detected: ${deadReadFlags.join(', ')}`).toEqual(
      [],
    );
  });

  it('Cycle 7 노후 주담대 무상 탕감 차단, 유휴 현금 고금리 부채 상환, highRiskPct=0 보존 및 사기 소액 테스트 정합성을 검증한다', () => {
    const base = startPlayingLife(createInitialLifeState(777));
    const neutralEvent = ALL_LIFE_EVENTS.find((e) => e.id === 'senior_76_caregiver_plan')!;

    // 1. Cash-zero underwater senior homeowner must NOT receive free mortgage principal forgiveness
    const underwaterSenior: LifeSimState = {
      ...base,
      age: 72,
      year: 2044,
      career: 'retired',
      careerTitle: '은퇴자',
      housing: 'owner',
      homeValueMan: 30000,
      mortgageDebtMan: 27000, // 90% LTV (above 85% equity-tap cap)
      reverseMortgageActive: false,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 800,
      annualLivingCostMan: 2400,
      flags: ['senior_pension_initialized'],
      currentEvent: neutralEvent,
    };
    const underwaterAfter = resolveYearlyChoice(underwaterSenior, 'care_home_helper_service');
    expect(underwaterAfter.mortgageDebtMan).toBeGreaterThanOrEqual(27000);

    // 2. Senior with idle cash > 1,500만 and otherDebtMan > 0 retires expensive unsecured debt while keeping 1,500만 buffer
    const seniorCashDebt: LifeSimState = {
      ...base,
      age: 68,
      year: 2040,
      career: 'retired',
      careerTitle: '은퇴자',
      housing: 'jeonse',
      cashMan: 5000,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 2000,
      annualIncomeMan: 0,
      annualPensionMan: 1400,
      annualLivingCostMan: 1600,
      allocation: { cashPct: 70, krStockPct: 15, usStockPct: 15, highRiskPct: 0 },
      flags: ['senior_pension_initialized'],
      currentEvent: neutralEvent,
    };
    const afterDebtPay = advanceLifeYears(
      resolveYearlyChoice(seniorCashDebt, 'care_home_helper_service'),
      1,
    );
    expect(afterDebtPay.otherDebtMan).toBe(0);
    expect(afterDebtPay.cashMan).toBeGreaterThanOrEqual(1500);
    expect(afterDebtPay.highRiskMan).toBe(0);

    // 3. Senior surplus allocation with highRiskPct === 0 never leaks rounding remainder into highRiskMan
    const seniorSurplusNoHr: LifeSimState = {
      ...base,
      age: 66,
      year: 2038,
      career: 'retired',
      careerTitle: '은퇴자',
      housing: 'owner',
      homeValueMan: 40000,
      mortgageDebtMan: 0,
      cashMan: 2000,
      krStockMan: 1000,
      usStockMan: 1000,
      highRiskMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 2600,
      annualLivingCostMan: 1200,
      allocation: { cashPct: 50, krStockPct: 25, usStockPct: 25, highRiskPct: 0 },
      flags: ['senior_pension_initialized'],
      currentEvent: neutralEvent,
    };
    const afterSurplus = advanceLifeYears(
      resolveYearlyChoice(seniorSurplusNoHr, 'care_home_helper_service'),
      1,
    );
    expect(afterSurplus.highRiskMan).toBe(0);

    // 4. senior_74_scam_call_defense:senior_scam_test_small never converts cash into permanent highRiskMan
    const scamEv = ALL_LIFE_EVENTS.find((e) => e.id === 'senior_74_scam_call_defense')!;
    const testChoice = scamEv.choices.find((c) => c.id === 'senior_scam_test_small')!;
    expect(typeof testChoice.effect).toBe('function');
    if (typeof testChoice.effect === 'function') {
      const mkt = resolveMarketYear(2038, 'expansion', 777).market;
      for (const ctx of [
        { isPreview: true } as const,
        { forceOutcome: 'success' as const },
        { forceOutcome: 'failure' as const },
      ]) {
        const eff = testChoice.effect(seniorCashDebt, mkt, ctx);
        expect(eff.highRiskDeltaMan ?? 0).toBe(0);
      }
    }
  });

  it('Cycle 8 선택지 알고리즘 정직성(현금 0원 맥락 투자, 상태·시황 연동 확률, 동적 라벨 모순 0건, 36자 가독성)을 검증한다', () => {
    const base = startPlayingLife(createInitialLifeState(808));
    const expansionMarket = resolveMarketYear(2024, 'expansion', 808).market;
    const crashMarket = resolveMarketYear(2022, 'crash', 808).market;

    // 1. Zero-cash contextual invest returns truthful deferral without burning cash or claiming partial fill
    const zeroCashState: LifeSimState = {
      ...base,
      age: 34,
      year: 2024,
      career: 'sme_office',
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 0,
      mortgageDebtMan: 0,
    };
    const zeroCashEff = resolveContextualInvestEffect({
      state: zeroCashState,
      market: expansionMarket,
      targetBucket: 'usStockMan',
      amountMan: 600,
      minBufferMan: 500,
      statsDelta: { literacy: 6 },
      successText: '여유 현금을 미국 지수에 넣었습니다.',
    });
    expect(zeroCashEff.cashDeltaMan ?? 0).toBe(0);
    expect(zeroCashEff.usStockDeltaMan ?? 0).toBe(0);
    expect(zeroCashEff.outcomeText).not.toContain('일부만');

    // 2. Thin-cash (100만) contextual invest never burns cash into 0 equity
    const thinCashEff = resolveContextualInvestEffect({
      state: { ...zeroCashState, cashMan: 100 },
      market: expansionMarket,
      targetBucket: 'usStockMan',
      amountMan: 600,
      minBufferMan: 500,
      statsDelta: { literacy: 6 },
      successText: '여유 현금을 미국 지수에 넣었습니다.',
    });
    expect(thinCashEff.usStockDeltaMan ?? 0).toBeGreaterThanOrEqual(50);
    expect(Math.abs(thinCashEff.cashDeltaMan ?? 0)).toBeLessThanOrEqual(100);

    // 3. computeCalibratedSuccessProb respects bounds and responds to stats, status axes, and regime
    const lowLitState: LifeSimState = {
      ...zeroCashState,
      stats: { career: 35, literacy: 25, happiness: 40, health: 40 },
      otherDebtMan: 6000,
    };
    const highLitState: LifeSimState = {
      ...zeroCashState,
      cashMan: 12000,
      stats: { career: 85, literacy: 88, happiness: 82, health: 80 },
      flags: ['married', 'has_child', 'pension_disciplined', 'scam_cautious'],
    };
    const lowProb = computeCalibratedSuccessProb({
      baseProb: 0.45,
      state: lowLitState,
      market: crashMarket,
      literacyWeight: 1,
      tiesWeight: 0.6,
      creditWeight: 0.6,
      regimeBonus: { expansion: 0.1, crash: -0.1 },
      minProb: 0.15,
      maxProb: 0.85,
    });
    const highProb = computeCalibratedSuccessProb({
      baseProb: 0.45,
      state: highLitState,
      market: expansionMarket,
      literacyWeight: 1,
      tiesWeight: 0.6,
      creditWeight: 0.6,
      regimeBonus: { expansion: 0.1, crash: -0.1 },
      minProb: 0.15,
      maxProb: 0.85,
    });
    expect(lowProb).toBeGreaterThanOrEqual(0.15);
    expect(highProb).toBeLessThanOrEqual(0.85);
    expect(highProb).toBeGreaterThan(lowProb);

    // 4. resolveDebtRepayEffect grants prime-credit bonus and truthful no-debt text
    const lowRateMarket = { ...expansionMarket, loanRatePct: 4.0 };
    const primeDebtEff = resolveDebtRepayEffect({
      state: { ...highLitState, otherDebtMan: 1200 },
      market: lowRateMarket,
      maxRepayMan: 1200,
      statsDelta: { literacy: 5 },
      successText: '대출 원금을 줄였습니다.',
    });
    expect(primeDebtEff.debtDeltaMan).toBe(-1200);
    expect(primeDebtEff.statsDelta?.literacy).toBe(6);

    const noDebtEff = resolveDebtRepayEffect({
      state: highLitState,
      market: lowRateMarket,
      maxRepayMan: 1500,
      statsDelta: { literacy: 5 },
      successText: '대출 원금을 줄였습니다.',
    });
    expect(noDebtEff.debtDeltaMan ?? 0).toBe(0);
    expect(noDebtEff.outcomeText).toContain('대출이 없어');

    // 5. Full catalog passes state-context honesty and mobile label ergonomics (<= 36 chars) with 0 violations
    expect(auditChoiceContextHonesty(ALL_LIFE_EVENTS)).toEqual([]);
    expect(auditChoiceLabelErgonomics(ALL_LIFE_EVENTS, 36)).toEqual([]);

    // 6. Synthetic contradictions & bloated labels are caught accurately
    expect(detectChoiceContextMismatch('고금리 대출 원금부터 전액 상환하기', zeroCashState)).not.toBeNull();
    expect(detectChoiceContextMismatch('보유 주식 일부를 매도해 현금화하기', zeroCashState)).not.toBeNull();
    const ownerState: LifeSimState = {
      ...zeroCashState,
      housing: 'owner',
      homeValueMan: 40000,
    };
    expect(detectChoiceContextMismatch('내 이름으로 첫 집 마련 계약금 넣기', ownerState)).not.toBeNull();
    expect(
      detectChoiceContextMismatch('승진과 야근을 버텨 연봉 협상 노리기', {
        ...zeroCashState,
        career: 'retired',
      }),
    ).not.toBeNull();
    expect(
      auditChoiceLabelErgonomics(
        [
          {
            ...ALL_LIFE_EVENTS[0]!,
            id: 'synthetic_bloat_event',
            choices: [
              {
                id: 'too_long_choice',
                label: '이 선택지 라벨은 모바일 한 화면 가독성 기준인 서른여섯 글자를 훨씬 초과하는 긴 문구입니다',
                detail: '설명',
                effect: { outcomeText: '결과' },
              },
            ],
          },
        ],
        36,
      ).length,
    ).toBeGreaterThan(0);
  });

  it('Cycle 9 인간 상식 딜레마 감사(일방 지배·함정·만장일치 0건)와 확장 정답 예고 문구 차단을 검증한다', () => {
    // 1. Full catalog passes human common-sense dilemma audit and expanded telegraphing audit with 0 issues
    expect(auditHumanCommonSenseDilemma(ALL_LIFE_EVENTS)).toEqual([]);
    expect(auditChoiceTelegraphing(ALL_LIFE_EVENTS)).toEqual([]);

    // 2. Synthetic strict Pareto dominance is flagged
    const paretoEv: LifeEventDefinition = {
      id: 'synth_pareto',
      category: 'life',
      minAge: 30,
      maxAge: 45,
      title: '합성 일방 지배 테스트',
      description: '설명입니다.',
      choices: [
        {
          id: 'strict_winner',
          label: '모든 조건이 더 나은 선택지',
          detail: '설명',
          effect: {
            cashDeltaMan: 0,
            statsDelta: { career: 6, literacy: 6, happiness: 6, health: 6 },
            outcomeText: '결과',
          },
        },
        {
          id: 'strict_loser',
          label: '모든 조건이 밀리는 선택지',
          detail: '설명',
          effect: {
            cashDeltaMan: -300,
            statsDelta: { career: 2, literacy: 2, happiness: 2, health: 2 },
            outcomeText: '결과',
          },
        },
      ],
    };
    const paretoIssues = auditHumanCommonSenseDilemma([paretoEv]);
    expect(paretoIssues.some((i) => i.kind === 'pareto_dominated' && i.choiceId === 'strict_loser')).toBe(
      true,
    );

    // 3. Synthetic unviable cartoon trap (trails best by >= 22 pts across all 3 adult lenses) is flagged
    const trapEv: LifeEventDefinition = {
      id: 'synth_trap',
      category: 'market',
      minAge: 30,
      maxAge: 45,
      title: '합성 함정 테스트',
      description: '설명입니다.',
      choices: [
        {
          id: 'solid_a',
          label: '장기 수익과 커리어 중심 선택',
          detail: '설명',
          effect: {
            statsDelta: { career: 8, literacy: 7, happiness: 2, health: 2 },
            outcomeText: '결과',
          },
        },
        {
          id: 'solid_b',
          label: '건강과 가족 여유 중심 선택',
          detail: '설명',
          effect: {
            statsDelta: { career: 2, literacy: 2, happiness: 9, health: 8 },
            outcomeText: '결과',
          },
        },
        {
          id: 'cartoon_trap',
          label: '약간의 현금을 챙기지만 크게 망가지는 선택',
          detail: '설명',
          effect: {
            windfallCashMan: 100,
            statsDelta: { career: -2, literacy: -2, happiness: -2, health: -2 },
            outcomeText: '결과',
          },
        },
      ],
    };
    const trapIssues = auditHumanCommonSenseDilemma([trapEv]);
    expect(trapIssues.some((i) => i.kind === 'unviable_trap' && i.choiceId === 'cartoon_trap')).toBe(
      true,
    );

    // 4. Synthetic unanimous winner (wins by >= 8.5 pts across all 3 adult lenses) is flagged
    const unanimousEv: LifeEventDefinition = {
      id: 'synth_unanimous',
      category: 'career',
      minAge: 30,
      maxAge: 45,
      title: '합성 만장일치 정답 테스트',
      description: '설명입니다.',
      choices: [
        {
          id: 'obvious_best',
          label: '세 관점 모두 압도하는 선택지',
          detail: '설명',
          effect: {
            cashDeltaMan: -100,
            statsDelta: { career: 10, literacy: 10, happiness: 10, health: 10 },
            outcomeText: '결과',
          },
        },
        {
          id: 'weak_alt',
          label: '현금만 살짝 아끼는 대안',
          detail: '설명',
          effect: {
            cashDeltaMan: 0,
            statsDelta: { career: 3, literacy: 3, happiness: 3, health: 3 },
            outcomeText: '결과',
          },
        },
      ],
    };
    const unanimousIssues = auditHumanCommonSenseDilemma([unanimousEv]);
    expect(
      unanimousIssues.some((i) => i.kind === 'unanimous_winner' && i.choiceId === 'obvious_best'),
    ).toBe(true);

    // 5. Expanded telegraphing rules catch scam confessions, seasonal filler titles, and textbook hint labels
    const telegraphViolations = auditChoiceTelegraphing([
      {
        id: 'synth_telegraph',
        category: 'life',
        minAge: 30,
        maxAge: 45,
        title: '노년층을 노린 투자 전화와 봄바람과 함께 찾아온 점검',
        description: '설명입니다.',
        choices: [
          {
            id: 'bad_label_1',
            label: '원금 손실이 싫으니 예금만 유지하기',
            detail: '설명',
            effect: { outcomeText: '결과' },
          },
          {
            id: 'bad_label_2',
            label: '치료는 다음 달로 미루고 버티기',
            detail: '설명',
            effect: { outcomeText: '결과' },
          },
        ],
      },
    ]);
    expect(telegraphViolations.length).toBeGreaterThanOrEqual(4);
  });

  it('모든 이벤트의 제목·설명·선택지·결과·직함 문구가 실제 발동 가능 나이(minAge..maxAge 및 예약 구간)와 모순되지 않는다', () => {
    // 1. Live event pool must have zero age-copy mismatches across every reachable age
    const poolViolations = auditEventAgeCopyConsistency(ALL_LIFE_EVENTS);
    expect(
      poolViolations,
      poolViolations.map((v) => v.detail).join('\n'),
    ).toEqual([]);

    // 2. Regression check for the reported 83세 "일흔 중반" bug & persistent age-hardcoded careerTitle
    expect(formatKoreanNativeAgeBand(72)).toBe('일흔 초반');
    expect(formatKoreanNativeAgeBand(75)).toBe('일흔 중반');
    expect(formatKoreanNativeAgeBand(80)).toBe('여든');
    expect(formatKoreanNativeAgeBand(83)).toBe('여든 초반');
    expect(formatKoreanNativeAgeBand(94)).toBe('아흔 중반');
    expect(formatKoreanNativeAgeBand(100)).toBe('백 세');
    expect(formatDecadeSubBand(38)).toBe('30대 후반');
    expect(formatDecadeSubBand(55)).toBe('50대 중반');
    expect(formatKoreanYoungAge(12)).toBe('열두 살');
    expect(formatKoreanYoungAge(17, 'short')).toBe('열일곱');

    const caregiverEv = ALL_LIFE_EVENTS.find((e) => e.id === 'senior_76_caregiver_plan')!;
    const base = startPlayingLife(createInitialLifeState(2026));
    const m2064 = resolveMarketYear(2064, 'expansion', 2064).market;
    const titleAt83 = resolveEventTitle(caregiverEv, { ...base, age: 83, year: 2064, currentMarket: m2064 }, m2064);
    expect(titleAt83).toBe('여든 초반, 거동과 노후 돌봄 거처 결정');

    const mockInvestEv = ALL_LIFE_EVENTS.find((e) => e.id === 'youth_17_mock_investing')!;
    expect(mockInvestEv.condition?.({ ...base, age: 18 }, base.currentMarket)).toBe(true);
    expect(mockInvestEv.condition?.({ ...base, age: 19 }, base.currentMarket)).toBe(false);

    // 3. Synthetic age-copy mismatch is caught reliably by the audit
    const syntheticViolations = auditEventAgeCopyConsistency([
      {
        id: 'synth_age_mismatch',
        category: 'life',
        minAge: 72,
        maxAge: 94,
        title: '일흔 중반, 거동과 노후 돌봄 거처 결정',
        description: '설명입니다.',
        choices: [
          {
            id: 'c1',
            label: '선택 1',
            detail: '설명',
            effect: { setCareerTitle: '50대 컨설턴트', outcomeText: '결과' },
          },
          {
            id: 'c2',
            label: '선택 2',
            detail: '설명',
            effect: { outcomeText: '결과' },
          },
          {
            id: 'c3',
            label: '선택 3',
            detail: '설명',
            effect: { outcomeText: '결과' },
          },
        ],
      },
    ]);
    expect(syntheticViolations.some((v) => v.field === 'title')).toBe(true);
    expect(syntheticViolations.some((v) => v.field.includes('setCareerTitle'))).toBe(true);
  });

  it('자산 배분 선택지 실리밸런싱, 목표비중 기반 적자 인출, 미래 복리 양(+)의 실질 수익률 및 턴 순자산 분해 항등식을 보장한다', () => {
    const base = startPlayingLife(createInitialLifeState(2064));
    const flatMarket = {
      ...resolveMarketYear(2064, 'sideways', 2064).market,
      kospiPct: 0.95,
      usStockKrwPct: 1.3,
      highRiskPct: 2.0,
      housingPct: 0.25,
      depositRatePct: 0,
      inflationPct: 0,
      loanRatePct: 2.5,
    };

    // 1. Choosing a setAllocation card actually rebalances existing liquid buckets (zero net-worth creation)
    const simplifyEv = ALL_LIFE_EVENTS.find((e) => e.id === 'senior_78_simplify_assets')!;
    const retireeBefore: LifeSimState = {
      ...base,
      age: 78,
      year: 2060,
      career: 'retired',
      careerTitle: '은퇴 생활인',
      housing: 'parents',
      cashMan: 1000,
      krStockMan: 1000,
      usStockMan: 12000,
      highRiskMan: 6000,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 2200,
      annualLivingCostMan: 1800,
      allocation: { cashPct: 10, krStockPct: 10, usStockPct: 60, highRiskPct: 20 },
      flags: ['senior_pension_initialized'],
      currentMarket: flatMarket,
      currentEvent: simplifyEv,
    };
    const afterSimplify = resolveYearlyChoice(retireeBefore, 'simp_consolidate_safe');
    expect(afterSimplify.allocation).toEqual({
      cashPct: 60,
      krStockPct: 15,
      usStockPct: 25,
      highRiskPct: 0,
    });
    expect(afterSimplify.highRiskMan).toBe(0);
    expect(afterSimplify.cashMan).toBeGreaterThanOrEqual(9000);
    expect(afterSimplify.lastTransition?.choiceNetWorthDeltaMan).toBe(0);

    // 2. Multi-year senior deficit trims overweight risk assets first rather than draining cash to 0%
    const neutralSeniorEv = ALL_LIFE_EVENTS.find((e) => e.id === 'senior_76_caregiver_plan')!;
    const overweightRetiree: LifeSimState = {
      ...retireeBefore,
      age: 76,
      year: 2058,
      cashMan: 3000,
      krStockMan: 1000,
      usStockMan: 14000,
      highRiskMan: 2000,
      annualPensionMan: 800,
      annualLivingCostMan: 2400,
      allocation: { cashPct: 50, krStockPct: 20, usStockPct: 30, highRiskPct: 0 },
      currentEvent: neutralSeniorEv,
    };
    const afterDrawdown = advanceLifeYears(
      resolveYearlyChoice(overweightRetiree, 'care_home_helper_service'),
      1,
    );
    expect(afterDrawdown.cashMan).toBeGreaterThan(2000);
    expect(afterDrawdown.highRiskMan).toBeLessThan(2000);
    expect(afterDrawdown.usStockMan).toBeLessThan(14000);

    // 3. Exact accounting identity across every turn (event, hub action, time advance) of 30 full runs
    for (let s = 1; s <= 30; s += 1) {
      let cur = startPlayingLife(createInitialLifeState(s * 9973 + 11));
      let guard = 0;
      while (cur.phase === 'playing' && guard < 260) {
        if (cur.currentEvent) {
          const choices = getVisibleChoices(cur.currentEvent, cur, cur.currentMarket);
          const ch = choices[(s + guard) % choices.length]!;
          cur = resolveYearlyChoice(cur, ch.id);
        } else if (cur.turnMode === 'hub') {
          const playable = getAvailableHubActions(cur).filter((a) => !a.disabled && !a.alreadyUsed);
          if (cur.actionsRemaining > 0 && playable.length > 0 && guard % 2 === 0) {
            cur = performHubAction(cur, playable[(s + guard) % playable.length]!.id);
          } else {
            cur = advanceLifeYears(cur, getDefaultTimeStepYears(cur.age));
          }
        } else {
          break;
        }
        const tr = cur.lastTransition!;
        expect(tr.choiceNetWorthDeltaMan).toBeDefined();
        expect(tr.marketCompoundDeltaMan).toBeDefined();
        expect(tr.cashflowDeltaMan).toBeDefined();
        expect(
          tr.choiceNetWorthDeltaMan! + tr.marketCompoundDeltaMan! + tr.cashflowDeltaMan!,
        ).toBe(tr.netWorthDeltaMan);
        guard += 1;
      }
      expect(cur.phase).toBe('ended');
    }

    // 4. Future 2027-2086 real geometric compounding is positive for equities and ordered US > KR > Cash
    const cashRates: number[] = [];
    const krRates: number[] = [];
    const usRates: number[] = [];
    const hrRates: number[] = [];
    for (let s = 1; s <= 25; s += 1) {
      let rng = s * 7919 + 17;
      let prevRegime: 'expansion' | 'sideways' | 'correction' | 'crash' | 'rate_shock' = 'expansion';
      for (let y = 2027; y <= 2086; y += 1) {
        const res = resolveMarketYear(y, prevRegime, rng);
        rng = res.nextRngState;
        prevRegime = res.market.regime;
        const m = res.market;
        const inf = Math.min(13.5, Math.max(0.5, m.inflationPct));
        cashRates.push(Math.min(3.8, Math.max(-3.8, m.depositRatePct * 0.846 - inf)));
        krRates.push(Math.min(58, Math.max(-55, m.kospiPct - inf - 0.95)));
        usRates.push(Math.min(48, Math.max(-45, m.usStockKrwPct - inf - 1.3)));
        hrRates.push(Math.min(85, Math.max(-75, m.highRiskPct - inf - 2.0)));
      }
    }
    const geoPct = (rates: number[]) =>
      (Math.exp(rates.reduce((sum, r) => sum + Math.log(Math.max(0.05, 1 + r / 100)), 0) / rates.length) - 1) * 100;
    const cashGeo = geoPct(cashRates);
    const krGeo = geoPct(krRates);
    const usGeo = geoPct(usRates);
    const hrGeo = geoPct(hrRates);
    expect(krGeo).toBeGreaterThan(cashGeo);
    expect(usGeo).toBeGreaterThan(krGeo);
    expect(hrGeo).toBeGreaterThan(cashGeo);

    // 5. Aligned choice labels & effects: tuition invest 1800, 30% partial profit trim, year-end bonus seed
    const richAdult: LifeSimState = {
      ...base,
      age: 45,
      year: 2024,
      cashMan: 6000,
      krStockMan: 4000,
      usStockMan: 6000,
      highRiskMan: 0,
      flags: ['married', 'has_child'],
    };
    const mbaEv = ALL_LIFE_EVENTS.find((e) => e.id === 'career_45_mba_or_cert')!;
    const tuitionEff = resolveChoiceEffect(
      mbaEv.id,
      mbaEv.choices.find((c) => c.id === 'invest_tuition_instead')!,
      richAdult,
      flatMarket,
    );
    expect(tuitionEff.usStockDeltaMan).toBe(1800);
    expect(tuitionEff.cashDeltaMan).toBe(-1800);

    const splitEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_general_stock_split_boom')!;
    const trimEff = resolveChoiceEffect(
      splitEv.id,
      splitEv.choices.find((c) => c.id === 'trim_30_lock_profit')!,
      richAdult,
      flatMarket,
    );
    expect(trimEff.krStockDeltaMan).toBe(-1200);
    expect(trimEff.usStockDeltaMan).toBe(-1800);
    expect(trimEff.cashDeltaMan).toBe(3000);
    expect(trimEff.windfallCashMan).toBeGreaterThan(0);

    const reflectEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_general_annual_reflection')!;
    const saveEff = resolveChoiceEffect(
      reflectEv.id,
      reflectEv.choices.find((c) => c.id === 'focus_savings_next_year')!,
      richAdult,
      flatMarket,
    );
    expect(saveEff.windfallCashMan).toBeGreaterThan(0);
    expect(saveEff.usStockDeltaMan).toBe(saveEff.windfallCashMan);
  });

  it('Cycle 10 메타 감사기(결과 문구·서사 몰입)가 전 324종 사건에서 위반 0건을 유지하고 결함 주입을 즉시 적발한다', () => {
    expect(auditOutcomeTextConsistency(ALL_LIFE_EVENTS)).toEqual([]);
    expect(auditStoryImmersionConsistency(ALL_LIFE_EVENTS)).toEqual([]);

    // Negative injection 1: asymmetric zero-liquid failure outcomeText must be caught
    const syntheticAsymmetricEvent: LifeEventDefinition = {
      id: 'test_asymmetric_zero_cash',
      category: 'market',
      minAge: 25,
      maxAge: 50,
      priority: 40,
      title: '임시 투자 테스트',
      description: '테스트 사건 설명입니다.',
      choices: [
        {
          id: 'bad_bet',
          label: '소액 투자하기',
          detail: '테스트',
          effect: (state, _market, ctx) => {
            const stake = Math.min(state.cashMan, 500);
            return rollDeterministicOutcome({
              state,
              eventId: 'test_asymmetric_zero_cash',
              choiceId: 'bad_bet',
              successProb: 0.5,
              ctx,
              preview: { cashDeltaMan: -stake, highRiskDeltaMan: stake, statsDelta: { literacy: 2 } },
              success: {
                cashDeltaMan: -stake,
                highRiskDeltaMan: stake,
                windfallCashMan: stake,
                statsDelta: { literacy: 2 },
                outcomeText: stake > 0 ? '수익을 냈습니다.' : '여유 현금이 없어 관망했습니다.',
              },
              failure: {
                cashDeltaMan: -stake,
                statsDelta: { literacy: 1 },
                outcomeText: '원금 상당 부분을 잃었습니다.',
              },
            });
          },
        },
        {
          id: 'opt2',
          label: '그냥 지켜보기',
          detail: '테스트',
          effect: { statsDelta: { health: 1 }, outcomeText: '지켜봤습니다.' },
        },
        {
          id: 'opt3',
          label: '저축 유지하기',
          detail: '테스트',
          effect: { statsDelta: { happiness: 1 }, outcomeText: '저축했습니다.' },
        },
      ],
    };
    const asymmetricFindings = auditOutcomeTextConsistency([syntheticAsymmetricEvent]);
    expect(
      asymmetricFindings.some((v) => v.field.includes('asymmetric_zero_liquid_failure')),
    ).toBe(true);

    // Negative injection 2: zero-debt payoff outcomeText must be caught
    const syntheticZeroDebtEvent: LifeEventDefinition = {
      id: 'test_zero_debt_outcome',
      category: 'market',
      minAge: 30,
      maxAge: 55,
      priority: 40,
      title: '부채 정리 테스트',
      description: '테스트 사건 설명입니다.',
      choices: [
        {
          id: 'bad_repay',
          label: '자산 정리하기',
          detail: '테스트',
          effect: {
            statsDelta: { happiness: 4 },
            outcomeText: '은퇴 전날 빚을 정리하고 나니 어깨가 가볍습니다.',
          },
        },
        {
          id: 'opt2',
          label: '지켜보기',
          detail: '테스트',
          effect: { statsDelta: { health: 1 }, outcomeText: '지켜봤습니다.' },
        },
        {
          id: 'opt3',
          label: '유지하기',
          detail: '테스트',
          effect: { statsDelta: { literacy: 1 }, outcomeText: '유지했습니다.' },
        },
      ],
    };
    const zeroDebtFindings = auditOutcomeTextConsistency([syntheticZeroDebtEvent]);
    expect(zeroDebtFindings.some((v) => v.field.includes('zero_debt_repay_outcome'))).toBe(true);

    // Negative injection 3: Korean particle 으로/로 mismatch detector (including postpositions & valid road/compound nouns)
    expect(detectKoreanParticleRoMismatch('대기업 과장로 달려온 세월입니다.')).not.toBeNull();
    expect(detectKoreanParticleRoMismatch('대기업 과장로는 버티기 어렵습니다.')).not.toBeNull();
    expect(detectKoreanParticleRoMismatch('직장인로서 결정했습니다.')).not.toBeNull();
    expect(detectKoreanParticleRoMismatch('투자자으로서 버텼습니다.')).not.toBeNull();
    expect(detectKoreanParticleRoMismatch('길으로 나섰습니다.')).not.toBeNull();
    expect(detectKoreanParticleRoMismatch('대기업 과장으로 달려온 세월입니다.')).toBeNull();
    expect(detectKoreanParticleRoMismatch('독립 프리랜서로 달려온 세월입니다.')).toBeNull();
    expect(detectKoreanParticleRoMismatch('테헤란로와 중앙로 비상통행로를 지나왔습니다.')).toBeNull();

    // Negative injection 4: zero-cash free pension deferral & zero-cash direct stock buy must be caught
    const syntheticFreePensionEvent: LifeEventDefinition = {
      id: 'test_zero_cash_free_pension',
      category: 'market',
      minAge: 35,
      maxAge: 55,
      priority: 40,
      title: '연금 투자 테스트',
      description: '테스트 사건 설명입니다.',
      choices: [
        {
          id: 'bad_pension',
          label: '연금 투자하기',
          detail: '테스트',
          effect: {
            pensionDeltaMan: 120,
            statsDelta: { literacy: 2 },
            outcomeText: '당장 움직일 현금이 부족해 투자를 미루고 비상금부터 챙겼습니다.',
          },
        },
        {
          id: 'bad_direct_buy',
          label: '주식 담기',
          detail: '테스트',
          effect: {
            statsDelta: { literacy: 2 },
            outcomeText: '공포가 극에 달한 장세에서 수출 기업 지분을 담았습니다.',
          },
        },
        {
          id: 'opt3',
          label: '유지하기',
          detail: '테스트',
          effect: { statsDelta: { health: 1 }, outcomeText: '유지했습니다.' },
        },
      ],
    };
    const freePensionFindings = auditOutcomeTextConsistency([syntheticFreePensionEvent]);
    expect(freePensionFindings.some((v) => v.field.includes('zero_cash_free_pension_outcome'))).toBe(
      true,
    );
    expect(freePensionFindings.some((v) => v.field.includes('zero_cash_false_invest_outcome'))).toBe(
      true,
    );

    // Negative injection 5: debt>0 with cash=0 (actualRepay=0) must never claim partial repayment
    const baseState = startPlayingLife(createInitialLifeState(2026));
    const flatMkt = resolveMarketYear(2022, 'sideways', 422).market;
    const zeroCashDebtState: LifeSimState = {
      ...baseState,
      age: 35,
      year: 2022,
      cashMan: 0,
      otherDebtMan: 5000,
      mortgageDebtMan: 0,
      currentMarket: flatMkt,
    };
    const zeroCashRepay = resolveDebtRepayEffect({
      state: zeroCashDebtState,
      market: flatMkt,
      maxRepayMan: 1500,
      successText: '원금을 줄였습니다.',
      lowCashText: '여유 현금이 얇아 원금은 조금만 줄이고 생활비를 조였습니다.',
    });
    expect(zeroCashRepay.debtDeltaMan ?? 0).toBe(0);
    expect(zeroCashRepay.outcomeText).toContain('줄이지 못하고');
    expect(zeroCashRepay.outcomeText).not.toMatch(/소액만\s*상환|조금만\s*줄이/);

    // Tiny cash (<50) under forceOutcome=failure must not deduct cash while outputting zero-cash deferral
    const tinyCashFail = resolveContextualInvestEffect({
      state: { ...zeroCashDebtState, cashMan: 30, otherDebtMan: 0 },
      market: flatMkt,
      ctx: { forceOutcome: 'failure' },
      targetBucket: 'krStockMan',
      amountMan: 500,
      successText: '주식을 담았습니다.',
    });
    expect(tinyCashFail.cashDeltaMan ?? 0).toBe(0);
    expect(tinyCashFail.krStockDeltaMan ?? 0).toBe(0);
    expect(tinyCashFail.outcomeText).toContain('투자를 미루고');

    const syntheticZeroRepayLieEvent: LifeEventDefinition = {
      id: 'test_zero_repay_lie',
      category: 'market',
      minAge: 30,
      maxAge: 55,
      priority: 40,
      title: '무현금 상환 테스트',
      description: '테스트 사건 설명입니다.',
      choices: [
        {
          id: 'bad_partial_repay_lie',
          label: '대출 줄이기',
          detail: '테스트',
          effect: {
            livingCostDeltaMan: -80,
            statsDelta: { happiness: -2 },
            outcomeText: '당장 꺼낼 현금이 부족해 소액만 상환하고 생활비를 줄여 다음 상환을 준비했습니다.',
          },
        },
        {
          id: 'opt2',
          label: '지켜보기',
          detail: '테스트',
          effect: { statsDelta: { health: 1 }, outcomeText: '지켜봤습니다.' },
        },
        {
          id: 'opt3',
          label: '유지하기',
          detail: '테스트',
          effect: { statsDelta: { literacy: 1 }, outcomeText: '유지했습니다.' },
        },
      ],
    };
    const zeroRepayFindings = auditOutcomeTextConsistency([syntheticZeroRepayLieEvent]);
    expect(zeroRepayFindings.some((v) => v.field.includes('zero_repay_debt_outcome'))).toBe(true);
  });
});
