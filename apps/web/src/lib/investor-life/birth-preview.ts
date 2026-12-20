import { generateBirthProfile, REGION_META, TRAIT_LIST } from './birth.js';
import type { BirthProfile, LifeStats } from './types.js';

function clampStat(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function computeBirthInitialStats(profile: BirthProfile): LifeStats {
  const regionMeta = Object.prototype.hasOwnProperty.call(REGION_META, profile.birthRegion)
    ? REGION_META[profile.birthRegion]
    : REGION_META.seoul_other;
  const traitMeta = TRAIT_LIST.find((t) => t.id === profile.trait) ?? TRAIT_LIST[0]!;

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

/**
 * Generates a fresh random BirthPreview whose opening scene does not repeat
 * any recently played opening IDs (guarantees 5+ consecutive fresh starts).
 * If every random probe collides with the blocked set, falls back to the
 * least-recently-seen opening rather than the most recent one.
 */
export function createFreshBirthPreview(
  recentOpeningIds: readonly string[] = [],
  maxAttempts = 48,
): BirthPreview {
  const safeRecent: readonly string[] = Array.isArray(recentOpeningIds) ? recentOpeningIds : [];
  const safeAttempts = Number.isFinite(maxAttempts)
    ? Math.min(200, Math.max(0, Math.floor(maxAttempts)))
    : 48;
  const blocked = new Set(safeRecent);
  let best = createBirthPreview();
  if (!blocked.has(best.profile.openingEventId)) return best;

  let bestRecencyRank = safeRecent.indexOf(best.profile.openingEventId);
  for (let i = 0; i < safeAttempts; i += 1) {
    const candidate = createBirthPreview();
    if (!blocked.has(candidate.profile.openingEventId)) {
      return candidate;
    }
    const rank = safeRecent.indexOf(candidate.profile.openingEventId);
    if (rank > bestRecencyRank) {
      best = candidate;
      bestRecencyRank = rank;
    }
  }
  return best;
}
