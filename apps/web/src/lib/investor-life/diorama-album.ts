import {
  deriveAgeStageCore,
  resolveGenderFromState,
  UNIFORM_BABY_FACE,
  UNIFORM_BABY_HAIR,
} from './avatar-birth-core.js';
import { resolveEffectiveAvatar } from './appearance-evolution.js';
import {
  COUNTRY_CAPITAL_PROFILES,
  COUNTRY_IDS,
  DEFAULT_COUNTRY_ID,
  isCountryId,
  resolveCountryId,
} from './diorama-country.js';
import { computeStateNetWorthMan } from './era-context.js';
import {
  createEmptyHabitTraces,
  normalizeHabitTraces,
} from './habit-traces.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import type {
  DioramaAgeStage,
  DioramaAlbumSlot,
  DioramaLifeSnapshot,
  LifeSimState,
} from './types.js';

export {
  COUNTRY_CAPITAL_PROFILES,
  COUNTRY_IDS,
  DEFAULT_COUNTRY_ID,
  isCountryId,
  resolveCountryId,
};

export const ALBUM_SLOT_ORDER: readonly DioramaAlbumSlot[] = [
  'baby',
  'child',
  'teen',
  'young_adult',
  'midlife',
  'older_adult',
  'senior',
] as const;

export const ALBUM_SLOT_LABELS: Readonly<Record<DioramaAlbumSlot, string>> = {
  baby: '아기',
  child: '어린이',
  teen: '청소년',
  young_adult: '청년',
  midlife: '중년',
  older_adult: '장년',
  senior: '노년',
};

export function getAlbumSlotForStage(stage: DioramaAgeStage): DioramaAlbumSlot {
  return stage === 'bio_longevity' ? 'senior' : stage;
}

/**
 * Maps chronological age directly to one of the 7 album slots so early bio-era
 * augmentation (e.g. age 45 in 2056) still captures the `older_adult` (50~64) chapter cut.
 */
export function getAlbumSlotForAge(age: number): DioramaAlbumSlot {
  if (age <= 4) return 'baby';
  if (age <= 12) return 'child';
  if (age <= 19) return 'teen';
  if (age <= 34) return 'young_adult';
  if (age <= 49) return 'midlife';
  if (age <= 64) return 'older_adult';
  return 'senior';
}

export function getAlbumSlotDisplayLabel(
  snapshot: Pick<DioramaLifeSnapshot, 'slot' | 'age' | 'bioAugmentLevel'>,
): string {
  if (
    snapshot.slot === 'senior' &&
    deriveAgeStageCore(snapshot.age, snapshot.bioAugmentLevel) === 'bio_longevity'
  ) {
    return '초장수';
  }
  return ALBUM_SLOT_LABELS[snapshot.slot];
}

export function extractFamilyPresenceFromState(state: LifeSimState): {
  hasPartnerInHome: boolean;
  hasYoungChild: boolean;
  childAge: number;
  hasAdultChild: boolean;
  hasLivingParent: boolean;
} {
  const rels = state.relationships ?? [];
  const flags = state.flags ?? [];
  const partner = rels.find((m) => m.id === 'partner');
  const hasPartnerInHome =
    Boolean(
      partner &&
        partner.status === 'active' &&
        (flags.includes('married') ||
          flags.includes('cohabiting_partner') ||
          partner.roleLabel === '배우자' ||
          partner.roleLabel === '동반자'),
    ) && !flags.includes('jolhon_living');

  const child = rels.find((m) => m.id === 'child');
  const childActive = child ? child.status === 'active' : flags.includes('has_child');
  const childAge = child && child.status === 'active' ? Math.max(0, state.age - child.metAge) : 0;
  const hasYoungChild = childActive && childAge < 22;
  const hasAdultChild = childActive && childAge >= 22;

  const hasLivingParent = rels.some(
    (m) => (m.id === 'mother' || m.id === 'father') && m.status === 'active',
  );

  return { hasPartnerInHome, hasYoungChild, childAge, hasAdultChild, hasLivingParent };
}

export function captureDioramaSnapshotFromState(
  state: LifeSimState,
  slot?: DioramaAlbumSlot,
): DioramaLifeSnapshot {
  const resolvedSlot = slot ?? getAlbumSlotForAge(state.age);
  const family = extractFamilyPresenceFromState(state);
  const netWorthMan = computeStateNetWorthMan(state);
  const status = deriveLifeStatusProfile(state);
  const flags = state.flags ?? [];
  const avatar = resolveEffectiveAvatar(state);

  return {
    slot: resolvedSlot,
    age: state.age,
    year: state.year,
    countryId: resolveCountryId(state.profile.countryId),
    avatar,
    career: state.career,
    careerTitle: state.careerTitle,
    housing: state.housing,
    region: state.currentRegion,
    netWorthMan,
    otherDebtMan: state.otherDebtMan,
    health: state.stats.health,
    happiness: state.stats.happiness,
    careerStat: state.stats.career,
    literacyStat: state.stats.literacy,
    investDepth: state.investDepth,
    bioAugmentLevel: state.bioAugmentLevel,
    marketRegime: state.currentMarket.regime,
    stanceId: status.stanceId,
    hasBurnout: flags.includes('burnout_warning'),
    hasPartnerInHome: family.hasPartnerInHome,
    hasYoungChild: family.hasYoungChild,
    childAge: family.childAge,
    hasAdultChild: family.hasAdultChild,
    hasLivingParent: family.hasLivingParent,
    hasSavingHabit:
      flags.includes('allowance_ledger') ||
      flags.includes('childhood_shareholder') ||
      flags.includes('pension_disciplined'),
    habitTraces: normalizeHabitTraces(state.habitTraces),
  };
}

function normalizeSnapshotSlot(snap: Pick<DioramaLifeSnapshot, 'slot' | 'age'>): DioramaAlbumSlot {
  return ALBUM_SLOT_ORDER.includes(snap.slot) ? snap.slot : getAlbumSlotForAge(snap.age);
}

/**
 * Maintains up to 7 lived stage snapshots (`baby` -> `child` -> `teen` -> `young_adult`
 * -> `midlife` -> `older_adult` -> `senior`/`bio_longevity`) deterministically as the player ages.
 * Zero-allocation fast path when no slot needs capturing or updating.
 */
export function updateLifeSnapshots(
  prevSnapshots: readonly DioramaLifeSnapshot[] | undefined,
  state: LifeSimState,
): DioramaLifeSnapshot[] {
  const existing = prevSnapshots ?? [];
  const targetSlot = getAlbumSlotForAge(state.age);
  const existingSlot = existing.find((s) => normalizeSnapshotSlot(s) === targetSlot);

  let shouldCapture = false;
  if (state.phase === 'ended') {
    shouldCapture = true;
  } else if (!existingSlot) {
    shouldCapture = true;
  } else if (targetSlot === 'child') {
    if (
      state.age <= 11 &&
      (existingSlot.age < 7 ||
        (existingSlot.career === 'infant' && state.career !== 'infant') ||
        state.age >= existingSlot.age + 2)
    ) {
      shouldCapture = true;
    }
  } else if (targetSlot === 'teen') {
    if (state.age <= 18 && (existingSlot.age < 15 || state.age >= existingSlot.age + 2)) {
      shouldCapture = true;
    }
  } else if (targetSlot === 'young_adult') {
    const family = extractFamilyPresenceFromState(state);
    if (
      state.age <= 31 &&
      (existingSlot.age < 24 ||
        existingSlot.career !== state.career ||
        (existingSlot.housing !== 'owner' && state.housing === 'owner') ||
        (!existingSlot.hasPartnerInHome && family.hasPartnerInHome) ||
        state.age >= existingSlot.age + 4)
    ) {
      shouldCapture = true;
    }
  } else if (targetSlot === 'midlife') {
    const family = extractFamilyPresenceFromState(state);
    if (
      state.age <= 47 &&
      (existingSlot.age < 40 ||
        (existingSlot.housing !== 'owner' && state.housing === 'owner') ||
        (!existingSlot.hasPartnerInHome && family.hasPartnerInHome) ||
        (!existingSlot.hasYoungChild && family.hasYoungChild) ||
        existingSlot.career !== state.career ||
        state.age >= existingSlot.age + 4)
    ) {
      shouldCapture = true;
    }
  } else if (targetSlot === 'older_adult') {
    if (
      state.age <= 61 &&
      (existingSlot.age < 55 ||
        (existingSlot.housing !== 'owner' && state.housing === 'owner') ||
        existingSlot.career !== state.career ||
        state.age >= existingSlot.age + 4)
    ) {
      shouldCapture = true;
    }
  } else if (targetSlot === 'senior') {
    if (
      state.bioAugmentLevel > existingSlot.bioAugmentLevel ||
      (existingSlot.housing !== 'owner' && state.housing === 'owner') ||
      state.age >= existingSlot.age + 5
    ) {
      shouldCapture = true;
    }
  }

  if (!shouldCapture) {
    return existing as DioramaLifeSnapshot[];
  }

  const nextSnap = captureDioramaSnapshotFromState(state, targetSlot);
  const bySlot = new Map<DioramaAlbumSlot, DioramaLifeSnapshot>();
  for (const snap of existing) {
    const slot = normalizeSnapshotSlot(snap);
    bySlot.set(slot, slot === snap.slot ? snap : { ...snap, slot });
  }
  bySlot.set(targetSlot, nextSnap);

  const ordered: DioramaLifeSnapshot[] = [];
  for (const slot of ALBUM_SLOT_ORDER) {
    const item = bySlot.get(slot);
    if (item) ordered.push(item);
  }
  return ordered;
}

/**
 * Resolves the deduplicated lived growth album cuts (up to 7 stages) for the Epilogue.
 * Never fabricates unlived stages and never duplicates identical ages.
 */
export function resolveEpilogueAlbumSnapshots(state: LifeSimState): DioramaLifeSnapshot[] {
  const finalSlot = getAlbumSlotForAge(state.age);
  const finalSnap = captureDioramaSnapshotFromState(state, finalSlot);

  const bySlot = new Map<DioramaAlbumSlot, DioramaLifeSnapshot>();
  for (const snap of state.lifeSnapshots ?? []) {
    if (snap.age <= finalSnap.age) {
      const slot = normalizeSnapshotSlot(snap);
      bySlot.set(slot, slot === snap.slot ? snap : { ...snap, slot });
    }
  }

  // Always preserve Age-0 baby start if character grew beyond baby stage and slot was missing
  if (finalSlot !== 'baby' && !bySlot.has('baby')) {
    const gender = resolveGenderFromState(state);
    bySlot.set('baby', {
      slot: 'baby',
      age: 0,
      year: state.profile.birthYear,
      countryId: resolveCountryId(state.profile.countryId),
      avatar: { gender, hair: UNIFORM_BABY_HAIR, faceDetail: UNIFORM_BABY_FACE },
      career: 'infant',
      careerTitle: '어린아이',
      housing: 'parents',
      region: state.profile.birthRegion,
      netWorthMan: state.netWorthHistory[0]?.netWorthMan ?? 20,
      otherDebtMan: 0,
      health: 78,
      happiness: 62,
      careerStat: 34,
      literacyStat: 32,
      investDepth: 0,
      bioAugmentLevel: 0,
      marketRegime: state.netWorthHistory[0]?.regime ?? 'sideways',
      stanceId: 'balanced',
      hasBurnout: false,
      hasPartnerInHome: false,
      hasYoungChild: false,
      childAge: 0,
      hasAdultChild: false,
      hasLivingParent: true,
      hasSavingHabit: false,
      habitTraces: createEmptyHabitTraces(),
    });
  }

  // Final lived state overwrites its own stage slot so finalAge/bio_longevity is exact
  bySlot.set(finalSlot, finalSnap);

  const finalSlotIdx = ALBUM_SLOT_ORDER.indexOf(finalSlot);
  const ordered: DioramaLifeSnapshot[] = [];
  for (let i = 0; i <= finalSlotIdx; i += 1) {
    const slot = ALBUM_SLOT_ORDER[i]!;
    const item = bySlot.get(slot);
    if (!item) continue;
    if (i < finalSlotIdx && item.age >= finalSnap.age) continue;
    ordered.push(item);
  }

  // Deduplicate any cuts that ended up at the exact same age
  const deduped: DioramaLifeSnapshot[] = [];
  for (const snap of ordered) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.age === snap.age) {
      deduped[deduped.length - 1] = snap;
    } else {
      deduped.push(snap);
    }
  }
  return deduped;
}

/**
 * Selects up to 4 representative chronological cuts (출발, 성장, 전성, 최종)
 * from the up-to-7 lived album cuts for the compact 1200x630 PNG share card.
 */
export function selectShareCardAlbumSnapshots(
  snapshots: readonly DioramaLifeSnapshot[],
): DioramaLifeSnapshot[] {
  if (snapshots.length <= 4) return [...snapshots];
  const first = snapshots[0]!;
  const last = snapshots[snapshots.length - 1]!;
  const middle = snapshots.slice(1, -1);

  const pickPreferred = (
    pool: readonly DioramaLifeSnapshot[],
    preferredSlots: readonly DioramaAlbumSlot[],
    fallbackIdx: number,
  ): DioramaLifeSnapshot => {
    for (const slot of preferredSlots) {
      const found = pool.find((s) => s.slot === slot);
      if (found) return found;
    }
    return pool[Math.max(0, Math.min(pool.length - 1, fallbackIdx))]!;
  };

  const growthCut = pickPreferred(middle, ['teen', 'child', 'young_adult'], 0);
  const remainingForPrime = middle.filter((s) => s.slot !== growthCut.slot && s.age > growthCut.age);
  const primeCut =
    remainingForPrime.length > 0
      ? pickPreferred(remainingForPrime, ['midlife', 'older_adult', 'young_adult'], remainingForPrime.length - 1)
      : middle[middle.length - 1]!;

  const selected = [first, growthCut, primeCut, last];
  const deduped: DioramaLifeSnapshot[] = [];
  for (const snap of selected) {
    if (!deduped.some((existing) => existing.slot === snap.slot && existing.age === snap.age)) {
      deduped.push(snap);
    }
  }
  return deduped;
}
