import {
  ACCOUNT_STRATEGY_LABELS,
  type AccountStrategyCode,
  type SalaryBracket,
} from './tax-saving-accounts.js';
import {
  US_STOCK_STRATEGY_LABELS,
  type UsStockProfileBand,
  type UsStockStrategyCode,
} from './us-stock-tax.js';

export const TOOL_IDS = ['us-stock-tax', 'tax-saving-accounts'] as const;
export type ToolId = (typeof TOOL_IDS)[number];

export const LIVE_RANKING_MIN_TOTAL = 100;
export const LIVE_BAND_MIN_SAMPLES = 30;

export const ALLOWED_BANDS_BY_TOOL: Record<ToolId, readonly string[]> = {
  'us-stock-tax': ['gain_under_10m', 'gain_10m_50m', 'gain_over_50m'] satisfies UsStockProfileBand[],
  'tax-saving-accounts': ['under_50m', 'band_50m_55m', 'over_55m'] satisfies SalaryBracket[],
};

export const ALLOWED_STRATEGIES_BY_TOOL: Record<ToolId, readonly string[]> = {
  'us-stock-tax': [
    'none',
    'tlh_only',
    'split_only',
    'tlh_split',
    'spouse_gift_combo',
  ] satisfies UsStockStrategyCode[],
  'tax-saving-accounts': [
    'direct_only',
    'isa_only',
    'pension_only',
    'combo_optimal',
  ] satisfies AccountStrategyCode[],
};

export function getStrategyLabel(toolId: ToolId, strategyCode: string): string {
  if (toolId === 'us-stock-tax') {
    return US_STOCK_STRATEGY_LABELS[strategyCode as UsStockStrategyCode] ?? strategyCode;
  }
  return ACCOUNT_STRATEGY_LABELS[strategyCode as AccountStrategyCode] ?? strategyCode;
}

export interface ToolRankingSubmission {
  toolId: ToolId;
  profileBand: string;
  strategyCode: string;
  efficiencyBucket: number;
  sessionId: string;
}

export interface BucketCount {
  bucket: number;
  count: number;
}

export interface StrategyShareEntry {
  strategyCode: string;
  label: string;
  sharePct: number;
  count: number;
}

export interface ToolRankingSnapshot {
  toolId: ToolId;
  requestedBand: string;
  effectiveBand: string;
  mode: 'baseline' | 'live';
  totalToolSubmissions: number;
  effectiveSampleCount: number;
  bandFallbackToAll: boolean;
  liveThreshold: number;
  strategies: StrategyShareEntry[];
  efficiencyBuckets: BucketCount[];
}

interface BaselineProfile {
  strategies: Record<string, number>;
  buckets: Record<number, number>;
}

/**
 * Korean tax-law scenario baselines displayed while cumulative live submissions < 100.
 * Clearly labeled as '세법 시나리오 기준선' (never disguised as live crowdsourced stats).
 */
export const BASELINE_DISTRIBUTIONS: Record<ToolId, Record<string, BaselineProfile>> = {
  'us-stock-tax': {
    gain_under_10m: {
      strategies: {
        tlh_split: 38,
        split_only: 29,
        tlh_only: 21,
        none: 9,
        spouse_gift_combo: 3,
      },
      buckets: {
        0: 9,
        20: 7,
        40: 14,
        60: 18,
        80: 22,
        100: 30,
      },
    },
    gain_10m_50m: {
      strategies: {
        tlh_split: 42,
        tlh_only: 24,
        spouse_gift_combo: 17,
        split_only: 12,
        none: 5,
      },
      buckets: {
        0: 5,
        10: 5,
        20: 9,
        30: 12,
        50: 17,
        70: 19,
        90: 18,
        100: 15,
      },
    },
    gain_over_50m: {
      strategies: {
        spouse_gift_combo: 44,
        tlh_split: 28,
        tlh_only: 15,
        split_only: 8,
        none: 5,
      },
      buckets: {
        0: 5,
        10: 8,
        20: 11,
        40: 14,
        60: 16,
        80: 21,
        100: 25,
      },
    },
  },
  'tax-saving-accounts': {
    under_50m: {
      strategies: {
        combo_optimal: 48,
        isa_only: 26,
        pension_only: 19,
        direct_only: 7,
      },
      buckets: {
        0: 7,
        30: 11,
        50: 15,
        70: 22,
        90: 24,
        100: 21,
      },
    },
    band_50m_55m: {
      strategies: {
        combo_optimal: 46,
        pension_only: 25,
        isa_only: 21,
        direct_only: 8,
      },
      buckets: {
        0: 8,
        30: 12,
        50: 16,
        70: 21,
        90: 23,
        100: 20,
      },
    },
    over_55m: {
      strategies: {
        combo_optimal: 43,
        isa_only: 27,
        pension_only: 18,
        direct_only: 12,
      },
      buckets: {
        0: 12,
        30: 14,
        50: 18,
        70: 21,
        90: 20,
        100: 15,
      },
    },
  },
};

export interface RawRankingBucketRow {
  profile_band: string;
  strategy_code: string;
  efficiency_bucket: number;
  submission_count: number;
}

/**
 * Computes "상위 N%" rank (1..99, lower is better) from a bucket histogram.
 * Monotonically improves (decreases or stays equal) as efficiencyBucket rises.
 */
export function computeTopPercentile(
  efficiencyBucket: number,
  buckets: readonly BucketCount[],
): number {
  const total = buckets.reduce((acc, item) => acc + Math.max(0, item.count), 0);
  if (total <= 0) return 50;

  let strictlyBetter = 0;
  let tied = 0;
  for (const item of buckets) {
    const c = Math.max(0, item.count);
    if (item.bucket > efficiencyBucket) {
      strictlyBetter += c;
    } else if (item.bucket === efficiencyBucket) {
      tied += c;
    }
  }

  const rawTopPct = ((strictlyBetter + tied * 0.5) / total) * 100;
  return Math.min(99, Math.max(1, Math.round(rawTopPct)));
}

export function buildBaselineRankingSnapshot(
  toolId: ToolId,
  requestedBand: string,
  totalToolSubmissions = 0,
): ToolRankingSnapshot {
  const allowedBands = ALLOWED_BANDS_BY_TOOL[toolId];
  const validBand = allowedBands.includes(requestedBand) ? requestedBand : allowedBands[0]!;
  const baseline = BASELINE_DISTRIBUTIONS[toolId][validBand]!;

  const strategyTotal = Object.values(baseline.strategies).reduce((acc, v) => acc + v, 0) || 1;
  const strategies: StrategyShareEntry[] = Object.entries(baseline.strategies)
    .map(([strategyCode, weight]) => ({
      strategyCode,
      label: getStrategyLabel(toolId, strategyCode),
      sharePct: Math.round((weight / strategyTotal) * 100),
      count: weight,
    }))
    .sort((a, b) => b.sharePct - a.sharePct);

  const efficiencyBuckets: BucketCount[] = Object.entries(baseline.buckets)
    .map(([bucket, count]) => ({ bucket: Number(bucket), count }))
    .sort((a, b) => a.bucket - b.bucket);

  return {
    toolId,
    requestedBand: validBand,
    effectiveBand: validBand,
    mode: 'baseline',
    totalToolSubmissions,
    effectiveSampleCount: totalToolSubmissions,
    bandFallbackToAll: false,
    liveThreshold: LIVE_RANKING_MIN_TOTAL,
    strategies,
    efficiencyBuckets,
  };
}

export function buildToolRankingSnapshot(
  toolId: ToolId,
  requestedBand: string,
  rows: readonly RawRankingBucketRow[],
): ToolRankingSnapshot {
  const allowedBands = ALLOWED_BANDS_BY_TOOL[toolId];
  const validBand = allowedBands.includes(requestedBand) ? requestedBand : allowedBands[0]!;

  const totalToolSubmissions = rows.reduce((acc, row) => acc + Math.max(0, row.submission_count), 0);

  if (totalToolSubmissions < LIVE_RANKING_MIN_TOTAL) {
    return buildBaselineRankingSnapshot(toolId, validBand, totalToolSubmissions);
  }

  const bandRows = rows.filter((r) => r.profile_band === validBand);
  const bandTotal = bandRows.reduce((acc, r) => acc + Math.max(0, r.submission_count), 0);
  const bandFallbackToAll = bandTotal < LIVE_BAND_MIN_SAMPLES;
  const activeRows = bandFallbackToAll ? rows : bandRows;
  const effectiveSampleCount = bandFallbackToAll ? totalToolSubmissions : bandTotal;

  const strategyCounts = new Map<string, number>();
  const bucketCounts = new Map<number, number>();
  for (const row of activeRows) {
    const cnt = Math.max(0, row.submission_count);
    if (cnt <= 0) continue;
    strategyCounts.set(row.strategy_code, (strategyCounts.get(row.strategy_code) ?? 0) + cnt);
    bucketCounts.set(row.efficiency_bucket, (bucketCounts.get(row.efficiency_bucket) ?? 0) + cnt);
  }

  const allowedStrategies = ALLOWED_STRATEGIES_BY_TOOL[toolId];
  const strategies: StrategyShareEntry[] = allowedStrategies
    .map((strategyCode) => {
      const count = strategyCounts.get(strategyCode) ?? 0;
      return {
        strategyCode,
        label: getStrategyLabel(toolId, strategyCode),
        sharePct: effectiveSampleCount > 0 ? Math.round((count / effectiveSampleCount) * 100) : 0,
        count,
      };
    })
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  const efficiencyBuckets: BucketCount[] = Array.from(bucketCounts.entries())
    .map(([bucket, count]) => ({ bucket, count }))
    .sort((a, b) => a.bucket - b.bucket);

  return {
    toolId,
    requestedBand: validBand,
    effectiveBand: bandFallbackToAll ? 'all' : validBand,
    mode: 'live',
    totalToolSubmissions,
    effectiveSampleCount,
    bandFallbackToAll,
    liveThreshold: LIVE_RANKING_MIN_TOTAL,
    strategies,
    efficiencyBuckets,
  };
}
