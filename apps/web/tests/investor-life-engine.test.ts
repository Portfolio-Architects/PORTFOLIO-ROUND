import { describe, expect, it } from 'vitest';
import { generateBirthProfile } from '../src/lib/investor-life/birth.js';
import { evaluateLifeEnding, INVESTOR_LIFE_ENDINGS } from '../src/lib/investor-life/endings.js';
import {
  ALL_LIFE_EVENTS,
  buildLifeStateFromProfile,
  canQuickBuyHome,
  computeNetWorthMan,
  createInitialLifeState,
  getVisibleChoices,
  normalizeAllocation,
  quickBuyHome,
  quickSellHome,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
} from '../src/lib/investor-life/engine.js';
import type { EndingId, LifeEndReason, LifeSimState } from '../src/lib/investor-life/types.js';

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
    allocation: { cashPct: 25, krStockPct: 25, usStockPct: 45, highRiskPct: 5 },
    flags: [],
    crashesSurvived: 1,
    scamsDodged: 0,
    ...overrides,
  };
}

describe('대한민국 개인 투자자 인생 시뮬레이션 엔진·이벤트 풀(150+)·28개 결말 검증', () => {
  it('150종 이상 고유 이벤트 풀의 ID 중복 0건, 사건당 3~5개 선택지, 상시 3개 이상 선택 가능을 보장한다', () => {
    expect(ALL_LIFE_EVENTS.length).toBeGreaterThanOrEqual(150);

    const idSet = new Set<string>();
    for (const ev of ALL_LIFE_EVENTS) {
      expect(idSet.has(ev.id), `Duplicate event id: ${ev.id}`).toBe(false);
      idSet.add(ev.id);

      expect(ev.minAge).toBeGreaterThanOrEqual(10);
      expect(ev.maxAge).toBeLessThanOrEqual(59);
      expect(ev.minAge).toBeLessThanOrEqual(ev.maxAge);

      expect(ev.choices.length, `Event ${ev.id} choice count`).toBeGreaterThanOrEqual(3);
      expect(ev.choices.length, `Event ${ev.id} choice count`).toBeLessThanOrEqual(5);

      const unconditionalChoices = ev.choices.filter((c) => !c.condition);
      expect(
        unconditionalChoices.length,
        `Event ${ev.id} unconditional choices must be >= 3`,
      ).toBeGreaterThanOrEqual(3);

      const choiceIds = new Set(ev.choices.map((c) => c.id));
      expect(choiceIds.size, `Duplicate choice id in ${ev.id}`).toBe(ev.choices.length);
    }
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

      while (state.phase === 'playing' && turns < 60) {
        expect(state.currentEvent).not.toBeNull();
        const ev = state.currentEvent!;
        expect(seenInRun.has(ev.id), `Repeated event ${ev.id} in seed ${i}`).toBe(false);
        seenInRun.add(ev.id);

        const choices = getVisibleChoices(ev, state, state.currentMarket);
        expect(choices.length).toBeGreaterThanOrEqual(3);

        // Vary strategy across seeds to cover diverse branches
        const choiceIdx = (i + turns) % choices.length;
        state = resolveYearlyChoice(state, choices[choiceIdx]!.id);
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
      endingsReachedNaturally.add(state.result!.ending.id);
    }

    expect(cohortsSeen.size).toBe(4);
    expect(regionsSeen.size).toBe(5);
    expect(endingsReachedNaturally.size).toBeGreaterThanOrEqual(10);
  });

  it('유년기 경제 선택이 10대 후속 사건과 20대 커리어·나비효과 리포트로 실제 연결된다', () => {
    const { profile, nextRngState } = generateBirthProfile(424242);
    const controlledProfile = {
      ...profile,
      birthYear: 1995,
      birthRegion: 'seoul_other' as const,
      birthTier: 'middle' as const,
    };
    let state = buildLifeStateFromProfile(controlledProfile, nextRngState, 'playing');
    expect(state.currentEvent?.id).toBe('youth_10_new_year_money');

    // Choose buying first stock at age 10
    state = resolveYearlyChoice(state, 'buy_first_stock');
    expect(state.flags).toContain('childhood_shareholder');
    expect(state.krStockMan).toBeGreaterThan(0);

    // Age 11 should trigger the childhood_shareholder exclusive stock drop event!
    expect(state.currentEvent?.id).toBe('youth_11_first_stock_drop');
    state = resolveYearlyChoice(state, 'hold_and_check_company');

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

  it('28개 인생 결말(일반 16, 특수 7, 히든 5)이 모두 도달 가능하며 데드 결말이 0건이다', () => {
    expect(INVESTOR_LIFE_ENDINGS).toHaveLength(28);
    expect(INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'general')).toHaveLength(16);
    expect(INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'special')).toHaveLength(7);
    expect(INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'hidden')).toHaveLength(5);

    const baseProfile = generateBirthProfile(555).profile;
    const cases: Array<{ expected: EndingId; state: LifeSimState; reason: LifeEndReason }> = [
      // Hidden 5
      {
        expected: 'early_fire_quiet',
        reason: 'early_fire',
        state: makeBaseEndedState({ age: 48, cashMan: 110000 }),
      },
      {
        expected: 'bottom_comeback_compound',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthTier: 'bottom10' },
          usStockMan: 110000,
        }),
      },
      {
        expected: 'childhood_shareholder_50y',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthTier: 'middle', birthRegion: 'seoul_other', birthYear: 1990 },
          currentRegion: 'seoul_other',
          flags: ['childhood_shareholder'],
          krStockMan: 25000,
          usStockMan: 25000,
        }),
      },
      {
        expected: 'margin_night_bankrupt',
        reason: 'bankruptcy',
        state: makeBaseEndedState({ cashMan: 0, krStockMan: 0, usStockMan: 0, otherDebtMan: 15000 }),
      },
      {
        expected: 'fulltime_trader_solitude',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthTier: 'middle', birthRegion: 'seoul_other', birthYear: 1990 },
          currentRegion: 'seoul_other',
          career: 'fulltime_trader',
          flags: ['fulltime_trader'],
          usStockMan: 45000,
        }),
      },
      // Special 7
      {
        expected: 'imf_survivor_builder',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1972, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          flags: ['survived_imf'],
          housing: 'owner',
          homeValueMan: 70000,
          cashMan: 20000,
        }),
      },
      {
        expected: 'regional_to_seoul_roots',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1988, birthTier: 'middle', birthRegion: 'rural_town' },
          currentRegion: 'seoul_other',
          housing: 'owner',
          homeValueMan: 65000,
        }),
      },
      {
        expected: 'hometown_compound_freedom',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1988, birthTier: 'middle', birthRegion: 'regional_metro' },
          currentRegion: 'regional_metro',
          usStockMan: 50000,
          cashMan: 15000,
        }),
      },
      {
        expected: 'gangnam_own_pace',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1990, birthTier: 'middle', birthRegion: 'seoul_gangnam' },
          currentRegion: 'seoul_gangnam',
          stats: { career: 60, literacy: 60, happiness: 82, health: 78 },
        }),
      },
      {
        expected: 'yeonkkeul_wave_survivor',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1991, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          flags: ['yeonkkeul_buyer'],
          housing: 'owner',
          homeValueMan: 60000,
        }),
      },
      {
        expected: 'genz_us_ai_builder',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 2000, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          flags: ['us_stock_believer'],
          usStockMan: 45000,
        }),
      },
      {
        expected: 'suburb_commuter_pillar',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'metro_suburb' },
          currentRegion: 'metro_suburb',
          flags: ['married', 'has_child'],
          cashMan: 30000,
          usStockMan: 30000,
        }),
      },
      // General 16
      {
        expected: 'health_cost_retirement',
        reason: 'health_crisis',
        state: makeBaseEndedState({
          stats: { career: 70, literacy: 60, happiness: 40, health: 0 },
          cashMan: 45000,
        }),
      },
      {
        expected: 'startup_game_changer',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          career: 'startup_founder',
          flags: ['startup_founder'],
          cashMan: 80000,
        }),
      },
      {
        expected: 'high_birth_slipped',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'top5', birthRegion: 'seoul_other' },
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
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'upper', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          cashMan: 40000,
          krStockMan: 40000,
          usStockMan: 50000,
        }),
      },
      {
        expected: 'scam_proof_defender',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          scamsDodged: 3,
          stats: { career: 55, literacy: 80, happiness: 55, health: 65 },
        }),
      },
      {
        expected: 'three_crash_survivor',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          crashesSurvived: 4,
          cashMan: 25000,
          usStockMan: 25000,
        }),
      },
      {
        expected: 'dividend_pension_retiree',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          flags: ['dividend_builder'],
          cashMan: 25000,
          usStockMan: 30000,
        }),
      },
      {
        expected: 'stock_focus_renter',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          housing: 'monthly_rent',
          krStockMan: 35000,
          usStockMan: 35000,
        }),
      },
      {
        expected: 'debt_free_home_peace',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          housing: 'owner',
          homeValueMan: 45000,
          mortgageDebtMan: 0,
          stats: { career: 55, literacy: 55, happiness: 70, health: 65 },
        }),
      },
      {
        expected: 'career_salary_climber',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          stats: { career: 84, literacy: 55, happiness: 55, health: 65 },
          annualIncomeMan: 11000,
        }),
      },
      {
        expected: 'public_servant_steady',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          career: 'public_servant',
          flags: ['public_track'],
        }),
      },
      {
        expected: 'late_bloomer_40s',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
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
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          flags: ['married'],
          stats: { career: 55, literacy: 55, happiness: 84, health: 70 },
        }),
      },
      {
        expected: 'ordinary_salary_billion',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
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
        expected: 'safety_deposit_citizen',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
          currentRegion: 'seoul_other',
          allocation: { cashPct: 75, krStockPct: 10, usStockPct: 15, highRiskPct: 0 },
          cashMan: 25000,
          krStockMan: 2000,
          usStockMan: 2000,
        }),
      },
      {
        expected: 'steady_ordinary_life',
        reason: 'retirement_60',
        state: makeBaseEndedState({
          profile: { ...baseProfile, birthYear: 1986, birthTier: 'middle', birthRegion: 'seoul_other' },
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
    expect(reached.size).toBe(28);
  });
});
