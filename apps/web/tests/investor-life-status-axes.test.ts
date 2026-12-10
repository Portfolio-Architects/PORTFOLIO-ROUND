import { describe, expect, it } from 'vitest';
import {
  ALL_LIFE_EVENTS,
  createInitialLifeState,
  getVisibleChoices,
  quickBuyHome,
  startPlayingLife,
} from '../src/lib/investor-life/engine.js';
import { composeOpenLifeEnding } from '../src/lib/investor-life/open-ending.js';
import {
  DECORATIVE_PUNCTUATION,
  ERA_ANACHRONISM_RULES,
  FORBIDDEN_AI_PHRASES,
} from '../src/lib/investor-life/quality-rules.js';
import { deriveLifeStatusProfile } from '../src/lib/investor-life/status-axes.js';
import type { LifeSimState } from '../src/lib/investor-life/types.js';

function makeAdultState(overrides: Partial<LifeSimState> = {}): LifeSimState {
  const base = startPlayingLife(createInitialLifeState(42));
  return {
    ...base,
    age: 34,
    year: 2024,
    career: 'conglomerate',
    careerTitle: '대기업 직장인',
    annualIncomeMan: 7500,
    cashMan: 35000,
    krStockMan: 12000,
    usStockMan: 18000,
    highRiskMan: 0,
    mortgageDebtMan: 0,
    otherDebtMan: 0,
    allocation: { cashPct: 25, krStockPct: 30, usStockPct: 45, highRiskPct: 0 },
    investDepth: 45,
    ...overrides,
  };
}

describe('방향 A 숨은/상태 3축 (관계 · 신용 · 자산 성향) 검증', () => {
  it('20세 미만에서는 성인 상태 라벨(관계·신용·자산 성향)을 노출하지 않는다', () => {
    const child = startPlayingLife(createInitialLifeState(7));
    const profile = deriveLifeStatusProfile(child);
    expect(profile.isAdult).toBe(false);
    expect(profile.relationshipLabel).toBeNull();
    expect(profile.creditLabel).toBeNull();
    expect(profile.stanceLabel).toBeNull();
    expect(profile.mortgageRateAdjustPct).toBe(0);
  });

  it('1920~2060년 전 시대와 모든 가족·신용·성향 조합에서 시대착오 및 금지 문구가 0건이다', () => {
    const years = [1920, 1960, 1974, 1984, 1994, 1997, 1999, 2014, 2025, 2060];
    const flagCombos: string[][] = [
      [],
      ['married', 'has_child'],
      ['married', 'dink_couple'],
      ['married', 'jolhon_living'],
      ['twilight_divorce'],
      ['divorced', 'has_child'],
      ['cohabiting_partner'],
      ['single_by_choice'],
      ['margin_addicted', 'bankruptcy_rehab_done'],
    ];

    for (const year of years) {
      for (const flags of flagCombos) {
        const state = makeAdultState({
          year,
          flags,
          otherDebtMan: flags.includes('margin_addicted') ? 9000 : 0,
          pendingBankruptcyRehab: flags.includes('bankruptcy_rehab_done'),
        });
        const profile = deriveLifeStatusProfile(state);
        expect(profile.isAdult).toBe(true);
        const texts = [
          profile.relationshipLabel ?? '',
          profile.relationshipSummary,
          profile.creditLabel ?? '',
          profile.creditSummary,
          profile.stanceLabel ?? '',
          profile.stanceSummary,
        ];
        for (const text of texts) {
          expect(text).not.toMatch(DECORATIVE_PUNCTUATION);
          for (const bad of FORBIDDEN_AI_PHRASES) {
            expect(text).not.toContain(bad);
          }
          for (const rule of ERA_ANACHRONISM_RULES) {
            if (year < rule.minYear) {
              expect(text, `year=${year} text="${text}"`).not.toMatch(rule.term);
            }
          }
        }
      }
    }
  });

  it('신용 우량 상태에서는 주택 매입 금리가 -0.35%p 우대되고, 부채 경고에서는 가산된다', () => {
    const prime = makeAdultState({
      profile: { ...makeAdultState().profile, trait: 'cautious' },
      stats: { career: 65, literacy: 78, happiness: 70, health: 75 },
      flags: ['pension_disciplined', 'scam_cautious'],
      cashMan: 65000,
      annualIncomeMan: 11000,
    });
    const primeStatus = deriveLifeStatusProfile(prime);
    expect(primeStatus.creditTone).toBe('prime');
    expect(primeStatus.mortgageRateAdjustPct).toBe(-0.35);

    const boughtPrime = quickBuyHome(prime);
    expect(boughtPrime.housing).toBe('owner');
    expect(boughtPrime.mortgageRatePct).toBeLessThan(prime.currentMarket.loanRatePct);

    const warned = makeAdultState({
      stats: { career: 45, literacy: 30, happiness: 45, health: 60 },
      otherDebtMan: 9500,
      flags: ['margin_addicted', 'bankruptcy_rehab_done'],
    });
    const warnedStatus = deriveLifeStatusProfile(warned);
    expect(warnedStatus.creditTone).toBe('warning');
    expect(warnedStatus.mortgageRateAdjustPct).toBe(0.75);
  });

  it('관계 축(ties >= 68)과 신용 축(credit >= 76)이 실제 이벤트 조건부 선택지를 해금한다', () => {
    const highTies = makeAdultState({
      profile: { ...makeAdultState().profile, trait: 'social' },
      stats: { career: 55, literacy: 50, happiness: 76, health: 44 },
      flags: ['married', 'has_child'],
    });
    expect(deriveLifeStatusProfile(highTies).ties).toBeGreaterThanOrEqual(68);

    const salaryEv = ALL_LIFE_EVENTS.find((e) => e.id === 'career_27_salary_negotiation')!;
    const salaryIds = getVisibleChoices(salaryEv, highTies).map((c) => c.id);
    expect(salaryIds).toContain('network_referral_offer');

    const burnoutEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_36_burnout_health_warning')!;
    const burnoutIds = getVisibleChoices(burnoutEv, highTies).map((c) => c.id);
    expect(burnoutIds).toContain('family_network_recovery');

    const primeCreditLowLit = makeAdultState({
      profile: { ...makeAdultState().profile, trait: 'cautious' },
      stats: { career: 60, literacy: 55, happiness: 65, health: 70 },
      housing: 'owner',
      homeValueMan: 45000,
      homeOwnedYears: 12,
      mortgageDebtMan: 8000,
      flags: ['pension_disciplined', 'scam_cautious', 'debt_rebuilder'],
      scamsDodged: 2,
    });
    expect(deriveLifeStatusProfile(primeCreditLowLit).credit).toBeGreaterThanOrEqual(76);
    const rateShockEv = ALL_LIFE_EVENTS.find((e) => e.id === 'market_home_mortgage_shock')!;
    const rateShockIds = getVisibleChoices(rateShockEv, primeCreditLowLit).map((c) => c.id);
    expect(rateShockIds).toContain('shop_lowest_refinance_rate');
  });

  it('성인 완주 열린 엔딩에 3축 statusSnapshot과 서사가 함께 반영된다', () => {
    const endState = makeAdultState({
      age: 78,
      year: 2054,
      profile: { ...makeAdultState().profile, trait: 'cautious' },
      stats: { career: 70, literacy: 82, happiness: 76, health: 68 },
      flags: ['married', 'has_child', 'pension_disciplined', 'scam_cautious'],
    });
    const ending = composeOpenLifeEnding(endState, 'natural_passing');
    expect(ending.statusSnapshot).toBeDefined();
    expect(ending.statusSnapshot?.relationshipLabel).toBe('기혼 자녀');
    expect(ending.statusSnapshot?.creditLabel).toBe('신용 우량');
    expect(ending.statusSnapshot?.stanceLabel).toBe('복리 분산형');
    expect(ending.paragraphs.join(' ')).toContain('신용 우량');
  });
});
