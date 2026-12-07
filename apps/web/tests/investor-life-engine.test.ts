import { describe, expect, it } from 'vitest';
import { CAREER_LABELS, generateBirthProfile, REGION_LIST } from '../src/lib/investor-life/birth.js';
import {
  buildButterflyReport,
  evaluateLifeEnding,
  INVESTOR_LIFE_ENDINGS,
} from '../src/lib/investor-life/endings.js';
import {
  ALL_LIFE_EVENTS,
  applyScaledStatDelta,
  buildLifeStateFromProfile,
  canQuickBuyHome,
  computeNetWorthMan,
  createInitialLifeState,
  getVisibleChoices,
  normalizeAllocation,
  quickBuyHome,
  quickSellHome,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
} from '../src/lib/investor-life/engine.js';
import { resolveMarketYear } from '../src/lib/investor-life/market-timeline.js';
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

  it('선택지 순서가 (seed, age, event.id) 기준으로 결정적 셔플되어 해금 선택지가 항상 마지막에 고정되지 않는다', () => {
    const newYearEvent = ALL_LIFE_EVENTS.find((ev) => ev.id === 'youth_10_new_year_money')!;
    expect(newYearEvent).toBeDefined();

    const specialPositions = new Set<number>();
    for (let i = 1; i <= 60; i += 1) {
      const seed = i * 97531 + 17;
      const { profile, nextRngState } = generateBirthProfile(seed);
      const genZProfile = { ...profile, birthYear: 1998 };
      const state = buildLifeStateFromProfile(genZProfile, nextRngState, 'playing');

      const firstOrder = getVisibleChoices(newYearEvent, state, state.currentMarket).map((c) => c.id);
      const secondOrder = getVisibleChoices(newYearEvent, state, state.currentMarket).map((c) => c.id);
      expect(firstOrder).toEqual(secondOrder);
      expect(firstOrder).toHaveLength(4);
      expect(firstOrder).toContain('split_us_etf_genz');
      specialPositions.add(firstOrder.indexOf('split_us_etf_genz'));

      // Verify resolving by choice.id works identically regardless of shuffled index
      const afterChoice = resolveYearlyChoice(state, 'split_us_etf_genz');
      expect(afterChoice.age).toBe(11);
      expect(afterChoice.flags).toContain('us_stock_believer');
    }

    // Special choice should be distributed across all 4 slots (0, 1, 2, 3), never pinned to index 3
    expect(specialPositions.size).toBe(4);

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
    expect(ordersByAge.size).toBeGreaterThanOrEqual(4);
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

    // 3. Exhaustive ALL-196-events direct year-by-year anachronism scan across 1975~2021
    const eraRules: Array<{ term: RegExp; minYear: number }> = [
      { term: /ISA/, minYear: 2016 },
      { term: /IRP/, minYear: 2012 },
      { term: /퇴직연금|DC형|DB형/, minYear: 2005 },
      { term: /연금저축|개인연금/, minYear: 1994 },
      { term: /코스닥/, minYear: 1996 },
      { term: /ETF/, minYear: 2002 },
      { term: /월배당/, minYear: 2022 },
      { term: /소수점/, minYear: 2020 },
      { term: /TDF/, minYear: 2016 },
      { term: /ELS/, minYear: 2003 },
      { term: /KRX\s*금/, minYear: 2014 },
      { term: /코인|가상자산|암호화폐|비트코인|알트코인/, minYear: 2017 },
      { term: /단톡방|카톡|리딩방|메신저/, minYear: 2011 },
      { term: /스마트폰|모바일\s*앱|주식\s*앱|가계부\s*앱|원격\s*제어\s*앱|앱/, minYear: 2010 },
      { term: /유튜브|쇼츠|팟캐스트/, minYear: 2010 },
      { term: /스마트스토어|배달\s*수수료|주말\s*배달|배달비/, minYear: 2015 },
      { term: /블로그|전자책|온라인/, minYear: 2003 },
      { term: /PC방/, minYear: 1998 },
      { term: /파이썬|코딩/, minYear: 2012 },
      { term: /생성형|챗GPT/, minYear: 2020 },
      { term: /영끌|동학개미|서학개미/, minYear: 2019 },
      { term: /파이어족|FIRE/, minYear: 2019 },
      { term: /보이스피싱/, minYear: 2006 },
      { term: /밀프렙|워라밸|구독료/, minYear: 2015 },
      { term: /체크카드/, minYear: 2002 },
      { term: /보증보험/, minYear: 2013 },
      { term: /버팀목/, minYear: 2015 },
      { term: /노란우산|주택연금/, minYear: 2007 },
      { term: /기초연금/, minYear: 2014 },
      { term: /균등/, minYear: 2021 },
      { term: /실손/, minYear: 2005 },
      { term: /판교/, minYear: 2010 },
      { term: /혁신도시/, minYear: 2013 },
      { term: /스타트업|데스밸리/, minYear: 2010 },
      { term: /스톡옵션|벤처/, minYear: 1997 },
      { term: /리셀|중고거래/, minYear: 2008 },
      { term: /특성화고|마이스터고|자사고/, minYear: 2010 },
      { term: /수능/, minYear: 1993 },
      { term: /국민연금/, minYear: 1988 },
      { term: /연말정산\s*간소화/, minYear: 2006 },
      { term: /인덱스\s*펀드/, minYear: 2000 },
      { term: /빅테크/, minYear: 2017 },
      { term: /깡통전세/, minYear: 2013 },
      { term: /\bIT\b/, minYear: 1998 },
      { term: /달러\s*예금|미국\s*국채/, minYear: 1998 },
      { term: /해외\s*주식|해외주식/, minYear: 2005 },
    ];
    const allFlags = [
      'childhood_shareholder',
      'econ_club',
      'resell_hustler',
      'allowance_ledger',
      'vocational_early_start',
      'top_university',
      'teen_part_time',
      'impulse_spender',
      'married',
      'has_child',
      'bought_home',
      'startup_founder',
      'fulltime_trader',
      'survived_imf',
      'yeonkkeul_buyer',
      'us_stock_believer',
      'scam_cautious',
      'dividend_builder',
      'pension_disciplined',
      'job_hopper',
      'public_track',
      'late_awakening',
      'side_hustler',
    ];
    const careers = Object.keys(CAREER_LABELS) as Array<keyof typeof CAREER_LABELS>;
    const housings = ['parents', 'monthly_rent', 'jeonse', 'owner'] as const;
    const regions = REGION_LIST.map((r) => r.id);
    const regimes = ['expansion', 'sideways', 'correction', 'crash', 'rate_shock'] as const;
    const sampleYears = [1975, 1980, 1985, 1987, 1990, 1992, 1995, 1996, 1999, 2003, 2005, 2009, 2012, 2014, 2015, 2018, 2021];

    for (const ev of ALL_LIFE_EVENTS) {
      for (const yr of sampleYears) {
        if (yr < 1965 + ev.minAge || yr > 2005 + ev.maxAge) continue;
        const market = resolveMarketYear(yr, 'sideways', 100 + yr).market;
        const age = Math.min(ev.maxAge, Math.max(ev.minAge, yr - 1965));
        const birthYear = yr - age;
        if (birthYear < 1965 || birthYear > 2005) continue;

        let matchState: LifeSimState | null = null;
        if (!ev.condition) {
          matchState = {
            ...base,
            profile: { ...base.profile, birthYear },
            age,
            year: yr,
            currentMarket: market,
            flags: allFlags,
            stats: { career: 85, literacy: 85, happiness: 85, health: 85 },
            cashMan: 50000,
            krStockMan: 20000,
            usStockMan: 20000,
            highRiskMan: 5000,
            annualIncomeMan: 8000,
          };
        } else {
          outer: for (const career of careers) {
            for (const housing of housings) {
              for (const region of regions) {
                for (const regime of regimes) {
                  const m = { ...market, regime };
                  const st: LifeSimState = {
                    ...base,
                    profile: { ...base.profile, birthYear, birthRegion: region },
                    age,
                    year: yr,
                    currentRegion: region,
                    career,
                    housing,
                    currentMarket: m,
                    flags: allFlags,
                    stats: { career: 85, literacy: 85, happiness: 85, health: 85 },
                    cashMan: 50000,
                    krStockMan: 20000,
                    usStockMan: 1000,
                    highRiskMan: 5000,
                    homeValueMan: housing === 'owner' ? 60000 : 0,
                    mortgageDebtMan: housing === 'owner' ? 30000 : 0,
                    otherDebtMan: 5000,
                    annualIncomeMan: 8000,
                  };
                  if (ev.condition(st, m)) {
                    matchState = st;
                    break outer;
                  }
                }
              }
            }
          }
        }
        if (!matchState) continue;

        const mkt = matchState.currentMarket;
        const copyParts = [
          resolveEventTitle(ev, matchState, mkt),
          resolveEventDescription(ev, matchState, mkt),
        ];
        for (const ch of ev.choices) {
          if (ch.condition && !ch.condition(matchState, mkt)) continue;
          copyParts.push(resolveChoiceLabel(ch, matchState, mkt));
          const eff = typeof ch.effect === 'function' ? ch.effect(matchState, mkt) : ch.effect;
          if (eff.outcomeText) copyParts.push(eff.outcomeText);
          if (eff.milestoneTag) copyParts.push(eff.milestoneTag);
          if (eff.setCareerTitle) copyParts.push(eff.setCareerTitle);
        }
        const combined = copyParts.join(' | ');
        for (const rule of eraRules) {
          if (yr < rule.minYear) {
            expect(combined, `Anachronism in ${ev.id} at ${yr} (< ${rule.minYear})`).not.toMatch(
              rule.term,
            );
          }
        }
      }
    }

    // 4. Full 80-seed historical play audit across 1965~1982 cohorts (covering 1975~2009 extensively)
    const pre2000Forbidden =
      /ISA|IRP|ETF|TDF|코인|가상자산|단톡방|메신저|스마트폰|앱|유튜브|쇼츠|배달|스마트스토어|온라인|전자책|블로그|팟캐스트|파이썬|코딩|영끌|보이스피싱|리딩방|밀프렙|구독|생성형|서학개미|동학개미|체크카드|보증보험|버팀목|노란우산|KRX|실손|워라밸|파이어족|리셀|판교|혁신도시|주택연금|기초연금|DC형|ELS|소수점|스타트업|균등|특성화고|마이스터고|자사고|연말정산\s*간소화|인덱스\s*펀드/;
    const pre2010Forbidden =
      /ISA|IRP|TDF|코인|가상자산|단톡방|메신저|스마트폰|앱|유튜브|쇼츠|스마트스토어|전자책|팟캐스트|파이썬|코딩|영끌|리딩방|밀프렙|구독|생성형|서학개미|동학개미|보증보험|버팀목|KRX|워라밸|파이어족|리셀|판교|혁신도시|소수점|스타트업|균등|특성화고|마이스터고|자사고|월배당|빅테크/;

    let checkedPre2000Turns = 0;
    let checkedPre2010Turns = 0;

    for (let i = 1; i <= 80; i += 1) {
      const { profile, nextRngState } = generateBirthProfile(i * 65537 + 19);
      const birthYear = 1965 + (i % 18); // 1965~1982
      let state = buildLifeStateFromProfile({ ...profile, birthYear }, nextRngState, 'playing');

      let guard = 0;
      while (state.phase === 'playing' && guard < 60 && state.currentEvent) {
        const ev = state.currentEvent;
        const market = state.currentMarket;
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
        guard += 1;
      }
    }

    expect(checkedPre2000Turns).toBeGreaterThan(800);
    expect(checkedPre2010Turns).toBeGreaterThan(1800);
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

    // Boundary unit checks for applyScaledStatDelta
    expect(applyScaledStatDelta(50, 10)).toBe(57); // <60: 70%
    expect(applyScaledStatDelta(64, 10)).toBe(69); // 60..69: 50%
    expect(applyScaledStatDelta(74, 10)).toBe(77); // 70..77: 28%
    expect(applyScaledStatDelta(80, 10)).toBe(82); // 78..84: 18%
    expect(applyScaledStatDelta(80, 4)).toBe(81); // 78..84: +4 -> +1 (smooth, not zero)
    expect(applyScaledStatDelta(86, 6)).toBe(86); // 85..91: +6 -> 0
    expect(applyScaledStatDelta(86, 7)).toBe(87); // 85..91: +7 -> +1
    expect(applyScaledStatDelta(93, 8)).toBe(93); // 92+: +8 -> 0
    expect(applyScaledStatDelta(93, 10)).toBe(94); // 92+: +10 -> +1
    expect(applyScaledStatDelta(75, -10)).toBe(65); // negative deltas apply in full

    // Deliberate career+literacy stat-maxing across 60 seeds must NOT saturate to 97~100 by age 38
    let careerSum38 = 0;
    let literacySum38 = 0;
    let maxCareer38 = 0;
    let maxLiteracy38 = 0;
    let count38 = 0;

    for (let i = 1; i <= 60; i += 1) {
      let state = startPlayingLife(createInitialLifeState(i * 2654435761));
      while (state.phase === 'playing' && state.age <= 38 && state.currentEvent) {
        if (state.age === 38) {
          careerSum38 += state.stats.career;
          literacySum38 += state.stats.literacy;
          maxCareer38 = Math.max(maxCareer38, state.stats.career);
          maxLiteracy38 = Math.max(maxLiteracy38, state.stats.literacy);
          count38 += 1;
          break;
        }
        const choices = getVisibleChoices(state.currentEvent, state, state.currentMarket);
        let best = choices[0]!;
        let bestScore = Number.NEGATIVE_INFINITY;
        for (const ch of choices) {
          const eff = typeof ch.effect === 'function' ? ch.effect(state, state.currentMarket) : ch.effect;
          const score = (eff.statsDelta?.career ?? 0) + (eff.statsDelta?.literacy ?? 0);
          if (score > bestScore) {
            bestScore = score;
            best = ch;
          }
        }
        state = resolveYearlyChoice(state, best.id);
      }
    }

    expect(count38).toBeGreaterThan(40);
    expect(careerSum38 / count38).toBeLessThan(90);
    expect(literacySum38 / count38).toBeLessThan(94);
    expect(maxCareer38).toBeLessThan(97);
    expect(maxLiteracy38).toBeLessThan(97);
  });
});
