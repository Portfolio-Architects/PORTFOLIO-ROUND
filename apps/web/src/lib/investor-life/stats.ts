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
    high_birth_steward: 16,
    early_fire_quiet: 15,
    quiet_millionaire_minimalist: 13,
    arc_reconstruction_jackpot: 9,
    margin_night_bankrupt: 9,
    arc_solo_business_owner: 9,
    arc_contrarian_cycle_master: 8,
    high_birth_slipped: 8,
    safety_deposit_citizen: 7,
    arc_fomo_burnout_scar: 6,
  },
  upper: {
    high_birth_slipped: 17,
    margin_night_bankrupt: 13,
    arc_contrarian_cycle_master: 13,
    high_birth_steward: 9,
    debt_free_home_peace: 9,
    imf_survivor_builder: 9,
    arc_solo_business_owner: 8,
    arc_global_dollar_settler: 8,
    quiet_millionaire_minimalist: 7,
    childhood_shareholder_50y: 7,
  },
  middle: {
    margin_night_bankrupt: 17,
    arc_jeonse_trap_wipeout: 13,
    arc_contrarian_cycle_master: 12,
    family_and_time_first: 10,
    arc_solo_business_owner: 9,
    debt_free_home_peace: 8,
    arc_fomo_burnout_scar: 8,
    arc_global_dollar_settler: 8,
    inflation_eroded_saver: 8,
    safety_deposit_citizen: 7,
  },
  lower: {
    margin_night_bankrupt: 25,
    arc_jeonse_trap_wipeout: 14,
    inflation_eroded_saver: 13,
    phoenix_debt_comeback: 12,
    arc_fomo_burnout_scar: 8,
    family_and_time_first: 7,
    safety_deposit_citizen: 6,
    arc_family_burden_thin_retire: 5,
    steady_ordinary_life: 5,
    arc_solo_business_owner: 5,
  },
  bottom10: {
    margin_night_bankrupt: 26,
    inflation_eroded_saver: 16,
    arc_jeonse_trap_wipeout: 12,
    phoenix_debt_comeback: 11,
    family_and_time_first: 10,
    public_servant_steady: 6,
    arc_startup_debt_closure: 5,
    steady_ordinary_life: 5,
    arc_returnee_restart: 5,
    arc_fomo_burnout_scar: 4,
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
