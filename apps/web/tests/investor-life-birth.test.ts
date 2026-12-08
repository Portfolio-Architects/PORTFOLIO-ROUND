import { describe, expect, it } from 'vitest';
import {
  BIRTH_TIER_IDS,
  COHORT_LIST,
  formatKrwMan,
  generateBirthProfile,
  REGION_LIST,
  TRAIT_LIST,
} from '../src/lib/investor-life/birth.js';
import {
  FUTURE_MAX_YEAR,
  getAllHistoricalYears,
  getRegionalHomePriceMan,
  HISTORICAL_END_YEAR,
  HISTORICAL_START_YEAR,
  resolveMarketYear,
} from '../src/lib/investor-life/market-timeline.js';
import { resolveInvestorLifeHospitality } from '../src/lib/investor-life/red-day-hospitality.js';

describe('출생 통계 분포(10,000회 몬테카를로), 52년 역사 시장 테이블 및 급락일 환대 검증', () => {
  it('10,000회 출생 시뮬레이션이 세대·지역·소득 분위·기질 목표 확률 분포를 만족하고 시드 재현성을 보장한다', () => {
    const first = generateBirthProfile(20261206);
    const second = generateBirthProfile(20261206);
    expect(first).toEqual(second);

    const trials = 10_000;
    const cohortCounts: Record<string, number> = {};
    const regionCounts: Record<string, number> = {};
    const tierCounts: Record<string, number> = {};
    const decileCounts: Record<number, number> = {};
    const traitCounts: Record<string, number> = {};

    for (let i = 1; i <= trials; i += 1) {
      const { profile } = generateBirthProfile(i * 2654435761);
      expect(profile.birthYear).toBeGreaterThanOrEqual(1900);
      expect(profile.birthYear).toBeLessThanOrEqual(2026);
      expect(profile.incomeDecile).toBeGreaterThanOrEqual(1);
      expect(profile.incomeDecile).toBeLessThanOrEqual(10);
      expect(profile.rarityPct).toBeGreaterThan(0);

      cohortCounts[profile.cohortId] = (cohortCounts[profile.cohortId] ?? 0) + 1;
      regionCounts[profile.birthRegion] = (regionCounts[profile.birthRegion] ?? 0) + 1;
      tierCounts[profile.birthTier] = (tierCounts[profile.birthTier] ?? 0) + 1;
      decileCounts[profile.incomeDecile] = (decileCounts[profile.incomeDecile] ?? 0) + 1;
      traitCounts[profile.trait] = (traitCounts[profile.trait] ?? 0) + 1;
    }

    for (const c of COHORT_LIST) {
      const observed = (cohortCounts[c.id] ?? 0) / trials;
      expect(Math.abs(observed - c.weight), `cohort ${c.id}`).toBeLessThan(0.02);
    }

    for (const r of REGION_LIST) {
      const observed = (regionCounts[r.id] ?? 0) / trials;
      expect(Math.abs(observed - r.weight), `region ${r.id}`).toBeLessThan(0.02);
    }

    const expectedTierWeights: Record<(typeof BIRTH_TIER_IDS)[number], number> = {
      top5: 0.05,
      upper: 0.15,
      middle: 0.5,
      lower: 0.2,
      bottom10: 0.1,
    };
    for (const t of BIRTH_TIER_IDS) {
      const observed = (tierCounts[t] ?? 0) / trials;
      expect(Math.abs(observed - expectedTierWeights[t]), `tier ${t}`).toBeLessThan(0.02);
    }

    for (let dec = 1; dec <= 10; dec += 1) {
      const observed = (decileCounts[dec] ?? 0) / trials;
      expect(Math.abs(observed - 0.1), `decile ${dec}`).toBeLessThan(0.02);
    }

    for (const tr of TRAIT_LIST) {
      const observed = (traitCounts[tr.id] ?? 0) / trials;
      expect(Math.abs(observed - 1 / TRAIT_LIST.length), `trait ${tr.id}`).toBeLessThan(0.02);
    }
  });

  it('1900~2026년 127년 역사 시장 데이터와 2027~2160년 미래 생성기가 결측·NaN 없이 동작한다', () => {
    const historical = getAllHistoricalYears();
    expect(historical).toHaveLength(HISTORICAL_END_YEAR - HISTORICAL_START_YEAR + 1);
    expect(historical).toHaveLength(127);

    for (const row of historical) {
      expect(row.isHistorical).toBe(true);
      expect(Number.isFinite(row.kospiPct)).toBe(true);
      expect(Number.isFinite(row.usStockKrwPct)).toBe(true);
      expect(Number.isFinite(row.highRiskPct)).toBe(true);
      expect(Number.isFinite(row.housingPct)).toBe(true);
      expect(Number.isFinite(row.depositRatePct)).toBe(true);
      expect(Number.isFinite(row.loanRatePct)).toBe(true);
      expect(Number.isFinite(row.inflationPct)).toBe(true);
    }

    let rng = 987654321;
    let prevRegime = historical[historical.length - 1]!.regime;
    const futureRegimes = new Set<string>();
    for (let year = HISTORICAL_END_YEAR + 1; year <= FUTURE_MAX_YEAR; year += 1) {
      const step = resolveMarketYear(year, prevRegime, rng);
      rng = step.nextRngState;
      prevRegime = step.market.regime;
      futureRegimes.add(step.market.regime);
      expect(step.market.isHistorical).toBe(false);
      expect(step.market.year).toBe(year);
      expect(Number.isFinite(step.market.kospiPct)).toBe(true);
      expect(Number.isFinite(step.market.loanRatePct)).toBe(true);
    }
    expect(futureRegimes.size).toBeGreaterThanOrEqual(3);

    // Regional home price ordering: Gangnam > Seoul Other > Metro Suburb > Regional Metro > Rural Town
    const yr = 2025;
    expect(getRegionalHomePriceMan('seoul_gangnam', yr)).toBeGreaterThan(
      getRegionalHomePriceMan('seoul_other', yr),
    );
    expect(getRegionalHomePriceMan('seoul_other', yr)).toBeGreaterThan(
      getRegionalHomePriceMan('metro_suburb', yr),
    );
    expect(getRegionalHomePriceMan('metro_suburb', yr)).toBeGreaterThan(
      getRegionalHomePriceMan('regional_metro', yr),
    );
    expect(getRegionalHomePriceMan('regional_metro', yr)).toBeGreaterThan(
      getRegionalHomePriceMan('rural_town', yr),
    );
  });

  it('원화 포맷터(formatKrwMan)와 홈 급락일 환대 문구가 경계값을 정확히 처리한다', () => {
    expect(formatKrwMan(0)).toBe('0만 원');
    expect(formatKrwMan(3500)).toBe('3,500만 원');
    expect(formatKrwMan(10000)).toBe('1억 원');
    expect(formatKrwMan(12450)).toBe('1억 2,450만 원');
    expect(formatKrwMan(-15000)).toBe('-1억 5,000만 원');
    expect(formatKrwMan(15500, { compact: true })).toBe('1.6억');
    expect(formatKrwMan(Number.NaN)).toBe('0만 원');

    const calm = resolveInvestorLifeHospitality({
      items: [
        {
          id: 'nasdaq',
          label: '나스닥',
          value: 18000,
          change: -216,
          changePct: -1.2,
          valueDisplay: '18,000',
          changeDisplay: '-1.2%',
          direction: 'down',
          asOf: '2026-12-06',
          source: 'yahoo',
        },
      ],
      fetchedAt: '2026-12-06T00:00:00Z',
      stale: false,
    });
    expect(calm.isRedDay).toBe(false);
    expect(calm.title).toBe('투자 인생 시뮬레이션');
    expect(calm.ctaLabel).toBe('태어나보기');

    const redDay = resolveInvestorLifeHospitality({
      items: [
        {
          id: 'sp500',
          label: 'S&P 500',
          value: 5800,
          change: -121.8,
          changePct: -2.1,
          valueDisplay: '5,800',
          changeDisplay: '-2.1%',
          direction: 'down',
          asOf: '2026-12-06',
          source: 'yahoo',
        },
        {
          id: 'nasdaq',
          label: '나스닥',
          value: 17500,
          change: -595,
          changePct: -3.4,
          valueDisplay: '17,500',
          changeDisplay: '-3.4%',
          direction: 'down',
          asOf: '2026-12-06',
          source: 'yahoo',
        },
      ],
      fetchedAt: '2026-12-06T00:00:00Z',
      stale: false,
    });
    expect(redDay.isRedDay).toBe(true);
    expect(redDay.triggeredIndexId).toBe('nasdaq');
    expect(redDay.title).toBe('장이 크게 내린 날 투자 인생 시뮬레이션 살아보기');
    expect(redDay.description).toContain('-3.4%');
    expect(redDay.ctaLabel).toBe('한 평생 살아보기');
  });
});
