import type {
  LifeAxisId,
  LifeEndReason,
  LifeSimState,
} from './types.js';

export function classifyLifeAxis(
  state: LifeSimState,
  endReason: LifeEndReason,
  netWorthMan: number,
): LifeAxisId {
  if (endReason === 'bankruptcy') {
    return 'crisis_survivor';
  }
  if (endReason === 'cyber_transcendence') {
    return 'bio_longevity';
  }

  const hasFlag = (f: string) => state.flags.includes(f);
  const stocksMan = state.krStockMan + state.usStockMan;

  const ruralMinimalPts =
    hasFlag('rural_homestead') &&
    (state.currentRegion === 'rural_town' || state.housing !== 'owner')
      ? 32
      : 0;
  const nomadMinimalPts =
    hasFlag('global_nomad_track') && state.housing !== 'owner' ? 32 : 0;
  const minimalLifestyleFlagPts = Math.max(ruralMinimalPts, nomadMinimalPts);

  const scores: Array<{ axis: LifeAxisId; score: number }> = [
    {
      axis: 'bio_longevity',
      score:
        (state.bioAugmentLevel >= 2 && state.age >= 100
          ? 78
          : state.bioAugmentLevel >= 1 && state.age >= 100
            ? 66
            : state.bioAugmentLevel >= 2 && state.age >= 88
              ? 56
              : 0),
    },
    {
      axis: 'crisis_survivor',
      score:
        (hasFlag('bankruptcy_rehab_done') ? 66 : 0) +
        (hasFlag('survived_korean_war') ? 54 : 0) +
        (hasFlag('health_collapsed') ? 34 : 0) +
        (state.lowestNetWorthMan <= -2500 && netWorthMan >= 10000 ? 48 : 0) +
        (state.crashesSurvived >= 6 ? 26 : 0),
    },
    {
      axis: 'entrepreneur_builder',
      score:
        (state.career === 'startup_founder' || hasFlag('startup_founder') || hasFlag('arc_startup_active')
          ? 44
          : 0) +
        (hasFlag('arc_startup_success') ? 26 : 0) +
        (hasFlag('arc_side_success') ? 46 : hasFlag('arc_side_active') ? 34 : 0) +
        Math.min(
          30,
          (hasFlag('freelance_veteran') ? 16 : 0) +
            (hasFlag('rental_landlord') ? 16 : 0) +
            (hasFlag('side_hustler') ? 10 : 0),
        ),
    },
    {
      axis: 'compound_investor',
      score:
        (state.investDepth >= 64 ? 22 : state.investDepth >= 48 ? 13 : 0) +
        (stocksMan >= 46000 ? 28 : stocksMan >= 24000 ? 16 : 0) +
        (hasFlag('early_fire_accepted') ? 28 : 0) +
        (hasFlag('childhood_shareholder') ? 12 : 0) +
        (hasFlag('arc_value_success') ||
        hasFlag('arc_leverage_success') ||
        hasFlag('arc_dividend_success')
          ? 20
          : 0),
    },
    {
      axis: 'home_roots',
      score:
        (state.housing === 'owner' ? 23 : 0) +
        (state.housing === 'owner'
          ? state.homeOwnedYears >= 20
            ? 26
            : state.homeOwnedYears >= 11
              ? 16
              : 0
          : state.homeOwnedYears >= 20
            ? 15
            : 0) +
        (state.housing === 'owner' && state.homeValueMan >= 48000 && state.homeValueMan >= stocksMan
          ? 15
          : 0) +
        (hasFlag('arc_realestate_success') ? 22 : 0),
    },
    {
      axis: 'career_craft',
      score:
        (state.stats.career >= 78 ? 30 : state.stats.career >= 68 ? 16 : 0) +
        (state.career === 'professional' ||
        state.career === 'public_servant' ||
        state.career === 'freelancer'
          ? 18
          : 0) +
        (hasFlag('arc_corporate_success') || hasFlag('arc_pivot_success') ? 26 : 0) +
        (hasFlag('job_hopper') ? 10 : 0) +
        (hasFlag('public_track') ? 12 : 0),
    },
    {
      axis: 'family_warmth',
      score:
        (hasFlag('married') ? 15 : 0) +
        (hasFlag('has_child') ? 14 : 0) +
        (hasFlag('remarried') && hasFlag('married') ? 4 : 0) +
        (state.stats.happiness >= 90 ? 15 : state.stats.happiness >= 78 ? 8 : 0) +
        (state.investDepth < 32 ? 6 : 0) -
        (hasFlag('twilight_divorce') || (hasFlag('divorced') && !hasFlag('married')) ? 14 : 0),
    },
    {
      axis: 'late_care_giver',
      score:
        (hasFlag('arc_family_success') ? 62 : hasFlag('arc_family_active') ? 54 : 0) +
        (hasFlag('family_care_pillar') ? 47 : 0) +
        (hasFlag('grandchild_supported') ? 36 : 0) +
        (hasFlag('charity_donor') && state.age >= 65 ? 20 : 0),
    },
    {
      axis: 'minimal_freedom',
      score:
        (state.annualLivingCostMan <= 2300 ? 26 : state.annualLivingCostMan <= 2600 ? 15 : 0) +
        minimalLifestyleFlagPts +
        ((state.housing !== 'owner' || state.annualLivingCostMan <= 2500) &&
        ((hasFlag('single_by_choice') && !hasFlag('married')) ||
          (hasFlag('dink_couple') && !hasFlag('has_child')) ||
          hasFlag('cohabiting_partner') ||
          hasFlag('jolhon_living'))
          ? 14
          : 0) +
        (state.allocation.cashPct >= 55 && state.investDepth < 46 ? 16 : 0),
    },
    {
      axis: 'ordinary_steady',
      score:
        45 +
        (state.stats.happiness >= 55 &&
        state.stats.health >= 50 &&
        netWorthMan >= 0 &&
        netWorthMan < 70000
          ? 4
          : 0),
    },
  ];

  scores.sort((a, b) => b.score - a.score);
  return scores[0]?.axis ?? 'ordinary_steady';
}

export function getShortCityName(cityName: string, birthYear: number): string {
  if (birthYear < 1945 && cityName.startsWith('서울')) return '경성';
  const parts = cityName.split(' ');
  if (parts.length >= 2) {
    const first = parts[0]!;
    const second = parts[1]!;
    if (first === '서울') return second.replace(/구$/, '');
    if (['경기', '충남', '충북', '전북', '전남', '경북', '경남', '강원'].includes(first)) {
      return second.replace(/[시군구]$/, '');
    }
    return first;
  }
  return cityName;
}

export function resolveEndingFamilyKey(flags: readonly string[]): string {
  const hasFlag = (f: string) => flags.includes(f);
  if (hasFlag('twilight_divorce')) return 'twilight_divorce';
  if (hasFlag('jolhon_living')) return 'jolhon';
  if (hasFlag('remarried')) return 'remarried';
  if (hasFlag('divorced')) return 'divorced';
  if (hasFlag('dink_couple') && hasFlag('married')) return 'dink';
  if (hasFlag('cohabiting_partner') && !hasFlag('married')) return 'cohabit';
  if (hasFlag('single_by_choice') && !hasFlag('married')) return 'single';
  if (hasFlag('married') && hasFlag('has_child')) return 'married_child';
  if (hasFlag('married')) return 'married';
  return 'solo';
}

export function hashEndingSignature(raw: string): string {
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}
