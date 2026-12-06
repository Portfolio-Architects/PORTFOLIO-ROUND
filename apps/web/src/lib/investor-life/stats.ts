import { BIRTH_TIER_META } from './birth.js';
import { ENDING_BY_ID } from './endings.js';
import type { BirthTierId, EndingCategory, EndingId } from './types.js';

export const LIVE_STATS_MIN_COMPLETIONS = 100;

export interface RawInvestorLifeBucketRow {
  ending_id: string;
  submission_count: number;
}

export interface EndingShareStat {
  endingId: EndingId;
  title: string;
  category: EndingCategory;
  categoryLabel: string;
  sharePct: number;
  count: number;
}

export interface InvestorLifeStatsSnapshot {
  birthTier: BirthTierId;
  birthTierLabel: string;
  mode: 'baseline' | 'live';
  totalCompletions: number;
  minLiveThreshold: number;
  topEndings: EndingShareStat[];
}

/**
 * Statistical Monte-Carlo baseline distributions per birth tier (each sums to 100%).
 * Displayed until a birth tier collects >= 100 live anonymous completions.
 */
export const INVESTOR_LIFE_BASELINE_DISTRIBUTIONS: Record<
  BirthTierId,
  Partial<Record<EndingId, number>>
> = {
  top5: {
    high_birth_steward: 26,
    early_fire_quiet: 14,
    gangnam_own_pace: 12,
    dividend_pension_retiree: 11,
    high_birth_slipped: 10,
    ordinary_salary_billion: 9,
    debt_free_home_peace: 8,
    startup_game_changer: 6,
    steady_ordinary_life: 4,
  },
  upper: {
    high_birth_steward: 20,
    ordinary_salary_billion: 15,
    dividend_pension_retiree: 13,
    debt_free_home_peace: 12,
    career_salary_climber: 10,
    early_fire_quiet: 9,
    high_birth_slipped: 8,
    family_and_time_first: 7,
    steady_ordinary_life: 6,
  },
  middle: {
    steady_ordinary_life: 18,
    debt_free_home_peace: 14,
    ordinary_salary_billion: 12,
    dividend_pension_retiree: 11,
    suburb_commuter_pillar: 10,
    three_crash_survivor: 9,
    family_and_time_first: 8,
    safety_deposit_citizen: 7,
    yeonkkeul_wave_survivor: 6,
    late_bloomer_40s: 5,
  },
  lower: {
    steady_ordinary_life: 20,
    hometown_compound_freedom: 13,
    regional_to_seoul_roots: 12,
    debt_free_home_peace: 11,
    late_bloomer_40s: 10,
    bottom_comeback_compound: 9,
    public_servant_steady: 9,
    safety_deposit_citizen: 8,
    dividend_pension_retiree: 8,
  },
  bottom10: {
    steady_ordinary_life: 22,
    hometown_compound_freedom: 14,
    regional_to_seoul_roots: 13,
    late_bloomer_40s: 12,
    safety_deposit_citizen: 10,
    public_servant_steady: 9,
    bottom_comeback_compound: 8,
    debt_free_home_peace: 7,
    margin_night_bankrupt: 5,
  },
};

export function buildBaselineInvestorLifeStats(
  birthTier: BirthTierId,
  totalCompletions: number,
): InvestorLifeStatsSnapshot {
  const weights = INVESTOR_LIFE_BASELINE_DISTRIBUTIONS[birthTier];
  const entries = (Object.entries(weights) as Array<[EndingId, number]>)
    .filter(([, pct]) => pct > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([endingId, sharePct]) => {
      const def = ENDING_BY_ID[endingId];
      return {
        endingId,
        title: def.title,
        category: def.category,
        categoryLabel: def.categoryLabel,
        sharePct,
        count: 0,
      };
    });

  return {
    birthTier,
    birthTierLabel: BIRTH_TIER_META[birthTier].shortLabel,
    mode: 'baseline',
    totalCompletions,
    minLiveThreshold: LIVE_STATS_MIN_COMPLETIONS,
    topEndings: entries,
  };
}

export function buildInvestorLifeStatsSnapshot(
  birthTier: BirthTierId,
  rows: readonly RawInvestorLifeBucketRow[],
): InvestorLifeStatsSnapshot {
  const countMap = new Map<EndingId, number>();
  let totalCompletions = 0;

  for (const row of rows) {
    const id = row.ending_id as EndingId;
    if (!(id in ENDING_BY_ID)) continue;
    const cnt = Math.max(0, Math.round(Number(row.submission_count) || 0));
    if (cnt === 0) continue;
    countMap.set(id, (countMap.get(id) ?? 0) + cnt);
    totalCompletions += cnt;
  }

  if (totalCompletions < LIVE_STATS_MIN_COMPLETIONS) {
    return buildBaselineInvestorLifeStats(birthTier, totalCompletions);
  }

  const sorted = [...countMap.entries()].sort((a, b) => b[1] - a[1]);
  const topEndings: EndingShareStat[] = sorted.map(([endingId, count]) => {
    const def = ENDING_BY_ID[endingId];
    return {
      endingId,
      title: def.title,
      category: def.category,
      categoryLabel: def.categoryLabel,
      sharePct: Math.max(1, Math.round((count / totalCompletions) * 100)),
      count,
    };
  });

  return {
    birthTier,
    birthTierLabel: BIRTH_TIER_META[birthTier].shortLabel,
    mode: 'live',
    totalCompletions,
    minLiveThreshold: LIVE_STATS_MIN_COMPLETIONS,
    topEndings,
  };
}
