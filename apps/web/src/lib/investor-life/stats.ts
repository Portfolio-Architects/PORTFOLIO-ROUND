import { BIRTH_TIER_META, isBirthTierId } from './birth.js';
import {
  LIFE_AXIS_IDS,
  LIFE_AXIS_LABELS,
  WEALTH_BAND_IDS,
  WEALTH_BAND_LABELS,
} from './era-context.js';
import type { BirthTierId, LifeAxisId, WealthBandId } from './types.js';

export const LIVE_STATS_MIN_COMPLETIONS = 100;

export interface RawOpenSummaryRow {
  birth_tier: string;
  total_runs: number;
  lifespan_age_sum: number;
  retired_60_count: number;
  cyber_longevity_count: number;
}

export interface RawOpenBucketRow {
  dimension: 'wealth_band' | 'life_axis';
  bucket_key: string;
  run_count: number;
}

export interface OpenBucketShareStat<T extends string> {
  key: T;
  label: string;
  sharePct: number;
  count: number;
}

export interface InvestorLifeStatsSnapshot {
  birthTier: BirthTierId;
  birthTierLabel: string;
  mode: 'baseline' | 'live';
  totalCompletions: number;
  minLiveThreshold: number;
  avgLifespanAge: number;
  retired60SharePct: number;
  cyberLongevitySharePct: number;
  wealthBands: Array<OpenBucketShareStat<WealthBandId>>;
  lifeAxes: Array<OpenBucketShareStat<LifeAxisId>>;
}

interface TierBaselineSpec {
  avgLifespanAge: number;
  retired60SharePct: number;
  cyberLongevitySharePct: number;
  wealthBands: Record<WealthBandId, number>;
  lifeAxes: Partial<Record<LifeAxisId, number>>;
}

/**
 * Statistical Monte-Carlo baseline distributions per birth tier (each sums to 100%).
 * Displayed until a birth tier collects >= 100 live anonymous completions.
 */
export const INVESTOR_LIFE_OPEN_BASELINES: Record<BirthTierId, TierBaselineSpec> = {
  top5: {
    avgLifespanAge: 85.9,
    retired60SharePct: 14,
    cyberLongevitySharePct: 16,
    wealthBands: {
      debt: 15,
      under_1eok: 1,
      '1_to_3eok': 7,
      '3_to_6eok': 14,
      '6_to_10eok': 19,
      over_10eok: 44,
    },
    lifeAxes: {
      compound_investor: 28,
      minimal_freedom: 18,
      family_warmth: 14,
      home_roots: 12,
      bio_longevity: 11,
      career_craft: 6,
      crisis_survivor: 5,
      late_care_giver: 3,
      entrepreneur_builder: 2,
      ordinary_steady: 1,
    },
  },
  upper: {
    avgLifespanAge: 82.9,
    retired60SharePct: 20,
    cyberLongevitySharePct: 17,
    wealthBands: {
      debt: 19,
      under_1eok: 4,
      '1_to_3eok': 12,
      '3_to_6eok': 20,
      '6_to_10eok': 23,
      over_10eok: 22,
    },
    lifeAxes: {
      compound_investor: 24,
      minimal_freedom: 22,
      home_roots: 15,
      bio_longevity: 13,
      family_warmth: 9,
      career_craft: 5,
      crisis_survivor: 4,
      late_care_giver: 4,
      ordinary_steady: 2,
      entrepreneur_builder: 2,
    },
  },
  middle: {
    avgLifespanAge: 82.7,
    retired60SharePct: 19,
    cyberLongevitySharePct: 15,
    wealthBands: {
      debt: 22,
      under_1eok: 5,
      '1_to_3eok': 16,
      '3_to_6eok': 26,
      '6_to_10eok': 17,
      over_10eok: 14,
    },
    lifeAxes: {
      minimal_freedom: 24,
      compound_investor: 20,
      home_roots: 14,
      family_warmth: 12,
      bio_longevity: 10,
      career_craft: 7,
      crisis_survivor: 4,
      ordinary_steady: 3,
      entrepreneur_builder: 3,
      late_care_giver: 3,
    },
  },
  lower: {
    avgLifespanAge: 82.8,
    retired60SharePct: 23,
    cyberLongevitySharePct: 16,
    wealthBands: {
      debt: 29,
      under_1eok: 7,
      '1_to_3eok': 22,
      '3_to_6eok': 23,
      '6_to_10eok': 11,
      over_10eok: 8,
    },
    lifeAxes: {
      minimal_freedom: 27,
      compound_investor: 13,
      bio_longevity: 13,
      home_roots: 11,
      family_warmth: 10,
      career_craft: 9,
      crisis_survivor: 9,
      ordinary_steady: 3,
      entrepreneur_builder: 3,
      late_care_giver: 2,
    },
  },
  bottom10: {
    avgLifespanAge: 81.7,
    retired60SharePct: 23,
    cyberLongevitySharePct: 14,
    wealthBands: {
      debt: 26,
      under_1eok: 9,
      '1_to_3eok': 27,
      '3_to_6eok': 23,
      '6_to_10eok': 9,
      over_10eok: 6,
    },
    lifeAxes: {
      minimal_freedom: 30,
      crisis_survivor: 13,
      career_craft: 12,
      home_roots: 10,
      compound_investor: 10,
      family_warmth: 9,
      bio_longevity: 8,
      ordinary_steady: 4,
      entrepreneur_builder: 2,
      late_care_giver: 2,
    },
  },
};

function toSafeNonNegativeInt(raw: unknown): number {
  const num =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim()
        ? Number(raw)
        : Number.NaN;
  return Number.isFinite(num) && num > 0 ? Math.min(1_000_000_000, Math.round(num)) : 0;
}

export function buildBaselineInvestorLifeStats(
  birthTier: BirthTierId,
  totalCompletions: number,
): InvestorLifeStatsSnapshot {
  const safeTier: BirthTierId = isBirthTierId(birthTier) ? birthTier : 'middle';
  const spec = INVESTOR_LIFE_OPEN_BASELINES[safeTier];
  const safeCompletions = toSafeNonNegativeInt(totalCompletions);

  const wealthBands: Array<OpenBucketShareStat<WealthBandId>> = WEALTH_BAND_IDS.map((key) => ({
    key,
    label: WEALTH_BAND_LABELS[key],
    sharePct: spec.wealthBands[key] ?? 0,
    count: 0,
  }));

  const lifeAxes: Array<OpenBucketShareStat<LifeAxisId>> = (
    Object.entries(spec.lifeAxes) as Array<[LifeAxisId, number]>
  )
    .filter(([, pct]) => pct > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, sharePct]) => ({
      key,
      label: LIFE_AXIS_LABELS[key],
      sharePct,
      count: 0,
    }));

  return {
    birthTier: safeTier,
    birthTierLabel: BIRTH_TIER_META[safeTier].shortLabel,
    mode: 'baseline',
    totalCompletions: safeCompletions,
    minLiveThreshold: LIVE_STATS_MIN_COMPLETIONS,
    avgLifespanAge: spec.avgLifespanAge,
    retired60SharePct: spec.retired60SharePct,
    cyberLongevitySharePct: spec.cyberLongevitySharePct,
    wealthBands,
    lifeAxes,
  };
}

export function buildInvestorLifeStatsSnapshot(
  birthTier: BirthTierId,
  summary: RawOpenSummaryRow | null,
  bucketRows: readonly RawOpenBucketRow[],
): InvestorLifeStatsSnapshot {
  const safeTier: BirthTierId = isBirthTierId(birthTier) ? birthTier : 'middle';
  const totalCompletions = toSafeNonNegativeInt(summary?.total_runs);
  if (totalCompletions < LIVE_STATS_MIN_COMPLETIONS) {
    return buildBaselineInvestorLifeStats(safeTier, totalCompletions);
  }

  const ageSum = toSafeNonNegativeInt(summary?.lifespan_age_sum);
  const retired60Count = toSafeNonNegativeInt(summary?.retired_60_count);
  const cyberCount = toSafeNonNegativeInt(summary?.cyber_longevity_count);

  const wealthCounts = new Map<WealthBandId, number>();
  const axisCounts = new Map<LifeAxisId, number>();

  const safeRows: readonly RawOpenBucketRow[] = Array.isArray(bucketRows)
    ? bucketRows.filter((r): r is RawOpenBucketRow => Boolean(r && typeof r === 'object'))
    : [];
  for (const row of safeRows) {
    const cnt = toSafeNonNegativeInt(row.run_count);
    if (cnt === 0) continue;
    if (row.dimension === 'wealth_band' && WEALTH_BAND_IDS.includes(row.bucket_key as WealthBandId)) {
      const k = row.bucket_key as WealthBandId;
      wealthCounts.set(k, (wealthCounts.get(k) ?? 0) + cnt);
    } else if (row.dimension === 'life_axis' && LIFE_AXIS_IDS.includes(row.bucket_key as LifeAxisId)) {
      const k = row.bucket_key as LifeAxisId;
      axisCounts.set(k, (axisCounts.get(k) ?? 0) + cnt);
    }
  }

  const wealthTotal = [...wealthCounts.values()].reduce((a, b) => a + b, 0) || totalCompletions;
  const axisTotal = [...axisCounts.values()].reduce((a, b) => a + b, 0) || totalCompletions;

  const wealthBands: Array<OpenBucketShareStat<WealthBandId>> = WEALTH_BAND_IDS.map((key) => {
    const count = wealthCounts.get(key) ?? 0;
    return {
      key,
      label: WEALTH_BAND_LABELS[key],
      sharePct: count > 0 ? Math.min(100, Math.max(1, Math.round((count / wealthTotal) * 100))) : 0,
      count,
    };
  });

  const lifeAxes: Array<OpenBucketShareStat<LifeAxisId>> = [...axisCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, count]) => ({
      key,
      label: LIFE_AXIS_LABELS[key],
      sharePct: Math.min(100, Math.max(1, Math.round((count / axisTotal) * 100))),
      count,
    }));

  return {
    birthTier: safeTier,
    birthTierLabel: BIRTH_TIER_META[safeTier].shortLabel,
    mode: 'live',
    totalCompletions,
    minLiveThreshold: LIVE_STATS_MIN_COMPLETIONS,
    avgLifespanAge: Math.min(135, Math.max(0, Number((ageSum / totalCompletions).toFixed(1)))),
    retired60SharePct: Math.min(100, Math.round((retired60Count / totalCompletions) * 100)),
    cyberLongevitySharePct: Math.min(100, Math.round((cyberCount / totalCompletions) * 100)),
    wealthBands,
    lifeAxes,
  };
}
