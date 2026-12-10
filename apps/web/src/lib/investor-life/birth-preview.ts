import { generateBirthProfile, REGION_META, TRAIT_LIST } from './birth.js';
import type { BirthProfile, LifeStats } from './types.js';

function clampStat(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function computeBirthInitialStats(profile: BirthProfile): LifeStats {
  const regionMeta = REGION_META[profile.birthRegion];
  const traitMeta = TRAIT_LIST.find((t) => t.id === profile.trait)!;

  return {
    career: clampStat(
      34 +
        regionMeta.careerStartBonus +
        (profile.birthTier === 'top5'
          ? 10
          : profile.birthTier === 'upper'
            ? 5
            : profile.birthTier === 'middle'
              ? 0
              : profile.birthTier === 'lower'
                ? -6
                : -11) +
        (traitMeta.statBonus.career ?? 0),
    ),
    literacy: clampStat(
      32 +
        regionMeta.literacyStartBonus +
        (profile.birthTier === 'top5'
          ? 9
          : profile.birthTier === 'upper'
            ? 4
            : profile.birthTier === 'middle'
              ? 0
              : profile.birthTier === 'lower'
                ? -5
                : -9) +
        (traitMeta.statBonus.literacy ?? 0),
    ),
    happiness: clampStat(60 + (traitMeta.statBonus.happiness ?? 0)),
    health: clampStat(78 + (traitMeta.statBonus.health ?? 0)),
  };
}

export interface BirthPreview {
  profile: BirthProfile;
  nextRngState: number;
  stats: LifeStats;
}

export function createBirthPreview(seed?: number): BirthPreview {
  const { profile, nextRngState } = generateBirthProfile(seed);
  return {
    profile,
    nextRngState,
    stats: computeBirthInitialStats(profile),
  };
}
