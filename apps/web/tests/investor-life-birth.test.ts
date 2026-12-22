import { describe, expect, it } from 'vitest';
import {
  buildNetWorthChartGeometry,
  computeNetWorthYScale,
  formatSignedChartDelta,
  transformChartValue,
} from '../src/components/investor-life/investor-life-chart-geometry.js';
import {
  ARCHIVE_STORAGE_KEY_V2,
  appendLifeArchiveRecord,
  buildArchiveRecordFromState,
  migrateLegacyCodexV1,
  readLifeArchive,
  writeLifeArchive,
  writeRecentOpeningIds,
} from '../src/lib/investor-life/archive-storage.js';
import {
  DEFAULT_AVATAR_CUSTOMIZATION,
  deriveSeedAvatar,
  sanitizeAvatarCustomization,
  sanitizeCustomCharacterName,
} from '../src/lib/investor-life/avatar-catalog.js';
import {
  computeBirthInitialStats,
  createFreshBirthPreview,
} from '../src/lib/investor-life/birth-preview.js';
import {
  BIRTH_TIER_IDS,
  COHORT_LIST,
  formatKrwMan,
  generateBirthProfile,
  REGION_LIST,
  TRAIT_LIST,
} from '../src/lib/investor-life/birth.js';
import { applyChoiceEffect } from '../src/lib/investor-life/engine-core-effect.js';
import { withdrawAlignedWithAllocation } from '../src/lib/investor-life/engine-core-portfolio.js';
import {
  advanceLifeYears,
  applyScaledStatDelta,
  createInitialLifeState,
  normalizeAllocation,
  quickSellHome,
  startPlayingLife,
} from '../src/lib/investor-life/engine.js';
import { estimateSameTierPercentile, isEndingId } from '../src/lib/investor-life/endings.js';
import {
  FUTURE_MAX_YEAR,
  getAllHistoricalYears,
  getRegionalHomePriceMan,
  HISTORICAL_END_YEAR,
  HISTORICAL_START_YEAR,
  resolveMarketYear,
} from '../src/lib/investor-life/market-timeline.js';
import {
  checkAnnualMortality,
  getBaseKoreanMortalityProb,
  getEraMedicineMultiplier,
  getHealthMortalityMultiplier,
} from '../src/lib/investor-life/mortality.js';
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
    expect(formatKrwMan(Number.NaN, { compact: true })).toBe('0원');
    expect(formatKrwMan(Number.POSITIVE_INFINITY, { compact: true })).toBe('0원');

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
    expect(redDay.title).toBe('투자 인생 시뮬레이션');
    expect(redDay.title).not.toContain('장이 크게 내린 날');
    expect(redDay.description).toBe(calm.description);
    expect(redDay.description).toContain('로그인 없이 3분');
    expect(redDay.ctaLabel).toBe('태어나보기');
  });

  it('엔딩 ID 프로토타입 키 거부 및 NaN·Infinity 입력 경계값 안전성을 보장한다', () => {
    // Prototype properties must never pass isEndingId
    expect(isEndingId('steady_ordinary_life')).toBe(true);
    expect(isEndingId('toString')).toBe(false);
    expect(isEndingId('constructor')).toBe(false);
    expect(isEndingId('__proto__')).toBe(false);
    expect(isEndingId('hasOwnProperty')).toBe(false);
    expect(isEndingId('valueOf')).toBe(false);

    // Non-finite percentile and stat/allocation inputs never poison outputs with NaN
    expect(estimateSameTierPercentile('middle', Number.NaN)).toBe(96);
    expect(estimateSameTierPercentile('middle', Number.POSITIVE_INFINITY)).toBe(96);

    const allocFromNan = normalizeAllocation({
      cashPct: Number.NaN,
      krStockPct: Number.POSITIVE_INFINITY,
      usStockPct: 50,
      highRiskPct: 0,
    });
    expect(
      allocFromNan.cashPct +
        allocFromNan.krStockPct +
        allocFromNan.usStockPct +
        allocFromNan.highRiskPct,
    ).toBe(100);
    expect(Object.values(allocFromNan).every((v) => Number.isFinite(v) && v >= 0)).toBe(true);

    expect(applyScaledStatDelta(55, Number.POSITIVE_INFINITY)).toBe(55);
    expect(applyScaledStatDelta(55, Number.NaN)).toBe(55);

    const adultHub = {
      ...startPlayingLife(createInitialLifeState(20261220)),
      age: 30,
      year: 2020,
      turnMode: 'hub' as const,
      currentEvent: null,
      housing: 'owner' as const,
      homeValueMan: Number.NaN,
    };
    expect(quickSellHome(adultHub)).toBe(adultHub);

    const validAdultHub = { ...adultHub, homeValueMan: 40000 };
    const advanced = advanceLifeYears(validAdultHub, Number.NaN);
    expect(advanced.age).toBeGreaterThan(30);
    expect(advanced.age).toBeLessThanOrEqual(33);
  });

  it('guards buildNetWorthChartGeometry & computeNetWorthYScale against NaN/Infinity points without emitting NaN SVG paths (RSI Cycle 42)', () => {
    expect(transformChartValue(Number.NaN, true)).toBe(0);
    expect(formatSignedChartDelta(Number.NaN)).toBe('0원');
    expect(formatSignedChartDelta(0)).toBe('0원');
    expect(formatSignedChartDelta(-0.2)).toBe('0원');
    expect(formatSignedChartDelta(-500)).toBe('-500만');
    expect(formatSignedChartDelta(500)).toBe('+500만');

    const badHistory = [
      {
        age: 0,
        year: 2000,
        netWorthMan: Number.NaN,
        baselineNetWorthMan: Number.POSITIVE_INFINITY,
        financialAssetsMan: 0,
        homeEquityMan: 0,
        regime: 'sideways' as const,
      },
      {
        age: 40,
        year: 2040,
        netWorthMan: 12000,
        baselineNetWorthMan: Number.NEGATIVE_INFINITY,
        financialAssetsMan: 12000,
        homeEquityMan: 0,
        regime: 'expansion' as const,
      },
    ];
    const geo = buildNetWorthChartGeometry(badHistory);
    expect(geo.playerPath).not.toContain('NaN');
    expect(geo.baselinePath).not.toContain('NaN');
    expect(geo.areaPath).not.toContain('NaN');
    expect(Number.isFinite(geo.zeroY)).toBe(true);
    expect(geo.yTicks.every((t) => Number.isFinite(t.y))).toBe(true);

    const canvasScale = computeNetWorthYScale(badHistory, {
      plotX: 58,
      plotY: 14,
      plotW: 502,
      plotH: 122,
      style: 'canvas',
    });
    expect(canvasScale.gridTicks.length).toBeGreaterThan(0);
    expect(Number.isFinite(canvasScale.toY(Number.NaN))).toBe(true);
  });

  it('hardens water-filling withdrawals, huge allocation overflow, NaN choice effects, legacy archive prototype safety, and NaN mortality (RSI Cycle 64)', () => {
    // 1. Water-filling withdrawAlignedWithAllocation finishes in O(1) even with huge amounts & capped buckets
    const buckets = {
      cashMan: 100,
      krStockMan: 100_000_000,
      usStockMan: 0,
      highRiskMan: 0,
    };
    const t0 = performance.now();
    const withdrawRes = withdrawAlignedWithAllocation(
      buckets,
      90_000_000,
      { cashPct: 0, krStockPct: 999, usStockPct: 0, highRiskPct: 0 },
    );
    expect(performance.now() - t0).toBeLessThan(50);
    expect(withdrawRes.remainingShortfall).toBe(0);
    expect(buckets.cashMan + buckets.krStockMan + buckets.usStockMan + buckets.highRiskMan).toBe(
      10_000_100,
    );

    // 2. normalizeAllocation with extreme finite values (1e308 + 1e308 = Infinity) still sums strictly to 100
    const hugeAlloc = normalizeAllocation({
      cashPct: 1e308,
      krStockPct: 1e308,
      usStockPct: 0,
      highRiskPct: 0,
    });
    expect(
      hugeAlloc.cashPct + hugeAlloc.krStockPct + hugeAlloc.usStockPct + hugeAlloc.highRiskPct,
    ).toBe(100);
    expect(hugeAlloc.cashPct).toBe(50);
    expect(hugeAlloc.krStockPct).toBe(50);

    // 3. applyChoiceEffect ignores NaN incomeMultiplier / scheduleEvent delay / negative scamsDodged
    const baseState = {
      ...startPlayingLife(createInitialLifeState(20261221)),
      age: 30,
      year: 2020,
      annualIncomeMan: 6000,
      scamsDodged: 2,
    };
    const { nextState: afterBadEffect } = applyChoiceEffect(
      baseState,
      {
        incomeMultiplier: Number.NaN,
        incrementScamsDodged: -5,
        scheduleEvent: {
          eventId: 'arc_startup_s2_crunch',
          arcId: 'arc_startup',
          delayYears: Number.NaN,
          windowYears: Number.NaN,
        },
      },
      'career',
    );
    expect(afterBadEffect.annualIncomeMan).toBe(6000);
    expect(afterBadEffect.scamsDodged).toBe(2);
    expect(afterBadEffect.scheduledEvents[0]?.targetAge).toBe(31);
    expect(afterBadEffect.scheduledEvents[0]?.maxAge).toBe(34);

    // 4. migrateLegacyCodexV1 never injects Object.prototype methods as title; readLifeArchive drops malformed records
    const migrated = migrateLegacyCodexV1(
      JSON.stringify({ unlocked: { toString: { count: 2, bestNetWorthMan: 5000 } } }),
    );
    expect(migrated).toHaveLength(1);
    expect(typeof migrated[0]?.title).toBe('string');
    expect(migrated[0]?.title).toBe('toString');

    const malformedStore = {
      getItem(key: string) {
        if (key !== ARCHIVE_STORAGE_KEY_V2) return null;
        return JSON.stringify({
          version: 2,
          records: [
            {
              id: 'corrupt-1',
              runSignature: 'sig-1',
              title: 'Missing strings',
              birthYear: 1990,
              finalYear: 2050,
              finalAge: 60,
              finalNetWorthMan: 10000,
              birthTier: 'middle',
            },
          ],
        });
      },
      setItem() {},
    };
    expect(readLifeArchive(malformedStore).records).toHaveLength(0);

    // 5. checkAnnualMortality handles NaN age/year/health safely without NaN-triggered instant death
    const mortNan = checkAnnualMortality(
      { age: Number.NaN, stats: { career: 50, literacy: 50, happiness: 50, health: Number.NaN }, bioAugmentLevel: 0, flags: [] },
      Number.NaN,
      12345,
      false,
    );
    expect(mortNan.outcome).toBe('alive');
    expect(Number.isFinite(mortNan.annualProb)).toBe(true);

    // 6. RSI Cycle 112: NaN mortality helpers, invalid birth/market/avatar/archive inputs, and lone-surrogate character names
    expect(getBaseKoreanMortalityProb(Number.NaN)).toBe(0);
    expect(getEraMedicineMultiplier(Number.NaN)).toBe(1.04);
    expect(getHealthMortalityMultiplier(Number.NaN)).toBe(1.0);
    expect(
      checkAnnualMortality(
        { age: 30, stats: null as unknown as never, bioAugmentLevel: 0, flags: null as unknown as string[] },
        2026,
        12345,
        false,
      ).outcome,
    ).toBe('alive');

    const badProfile = {
      ...generateBirthProfile(42).profile,
      birthRegion: 'toString' as unknown as 'seoul_other',
      trait: 'unknown_trait' as unknown as (typeof TRAIT_LIST)[number]['id'],
    };
    const statsFromBad = computeBirthInitialStats(badProfile);
    expect(Object.values(statsFromBad).every((v) => Number.isFinite(v))).toBe(true);
    expect(createFreshBirthPreview(null as unknown as string[], Number.POSITIVE_INFINITY).profile).toBeTruthy();

    expect(deriveSeedAvatar(null as unknown as string).hair).toBeTruthy();
    expect(sanitizeCustomCharacterName('민수\u0085\uD800테스트\uDC00')).toBe('민수테스트');
    expect(
      sanitizeAvatarCustomization(null, { gender: 'bad', hair: 'bad', faceDetail: 'bad' } as unknown as never),
    ).toEqual(DEFAULT_AVATAR_CUSTOMIZATION);

    expect(buildArchiveRecordFromState(null as unknown as never)).toBeNull();
    expect(migrateLegacyCodexV1('{"unlocked":[]}')).toEqual([]);
    expect(
      appendLifeArchiveRecord(
        { version: 2, records: null as unknown as [] },
        null as unknown as never,
        null,
      ).added,
    ).toBe(false);
    expect(() => writeLifeArchive({ version: 2, records: null as unknown as [] }, null)).not.toThrow();
    expect(() => writeRecentOpeningIds(null as unknown as string[], { primary: null, fallback: null })).not.toThrow();

    expect(
      resolveMarketYear(2040, 'toString' as unknown as 'sideways', 42).market.year,
    ).toBe(2040);
    expect(getRegionalHomePriceMan('toString' as unknown as 'seoul_other', 2025)).toBe(
      getRegionalHomePriceMan('seoul_other', 2025),
    );
  });
});
