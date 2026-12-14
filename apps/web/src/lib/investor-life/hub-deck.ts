import { getAvailableHubActions } from './engine-core.js';
import {
  decorateHubActionTile,
  type CuratedHubTile,
  type HubTileBadgeKind,
} from './hub-deck-decorations.js';
import type { HubActionView, LifeSimState } from './types.js';

export { decorateHubActionTile, type CuratedHubTile, type HubTileBadgeKind };

export interface CuratedHubDeck {
  primaryTiles: CuratedHubTile[];
  overflowActions: HubActionView[];
  relationActions: HubActionView[];
}

function hashDeckSlot(seed: number, age: number, slot: number): number {
  let h = ((seed >>> 0) ^ Math.imul(age + 17, 0x9e3779b1) ^ Math.imul(slot + 1, 0x85ebca6b)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function buildCuratedHubDeck(state: LifeSimState): CuratedHubDeck {
  const allActions = getAvailableHubActions(state);
  const relationActions = allActions.filter((a) => a.axis === 'relations');
  const enabledMap = new Map<string, HubActionView>();
  for (const act of allActions) {
    if (!act.disabled) {
      enabledMap.set(act.id, act);
    }
  }

  const recentIds = Array.isArray(state.recentHubActionIds)
    ? state.recentHubActionIds.slice(0, 2)
    : [];
  const recentSet = new Set<string>(recentIds);
  const period = Math.max(0, Math.floor(state.hubPeriodsCompleted ?? 0));

  const pickedIds = new Set<string>();
  const primaryActions: HubActionView[] = [];
  const seed = state.profile.seed;
  const age = state.age;
  // Monotonic rotation step: tracks hubPeriodsCompleted during normal play, falling back to adult age delta for legacy/synthetic probes
  const cycleStep = period > 0 ? period : Math.max(0, age - 20);

  const take = (id: string | undefined, allowRecent = false): boolean => {
    if (!id || pickedIds.has(id)) return false;
    if (!allowRecent && recentSet.has(id)) return false;
    const found = enabledMap.get(id);
    if (!found) return false;
    pickedIds.add(id);
    primaryActions.push(found);
    return true;
  };

  const takeFirst = (ids: readonly string[]): boolean => {
    for (const id of ids) {
      if (take(id)) return true;
    }
    return false;
  };

  const takeRotated = (ids: readonly string[], slot: number): boolean => {
    const candidates = ids.filter(
      (id) => !pickedIds.has(id) && !recentSet.has(id) && enabledMap.has(id),
    );
    if (candidates.length === 0) return false;
    const idx = (hashDeckSlot(seed, slot, 0) + cycleStep) % candidates.length;
    return take(candidates[idx]);
  };

  // Slot 1: Core Work / Career (periodic promotion, never permanently glued)
  const promoteFirstJob = enabledMap.has('career_first_job') && period % 2 === 0;
  const promoteCorpJump =
    enabledMap.has('career_pivot_corporate') &&
    (state.flags.includes('job_hopper') ? period % 4 === 0 : period % 3 === 0);
  if (!(promoteFirstJob && take('career_first_job'))) {
    if (!(promoteCorpJump && take('career_pivot_corporate'))) {
      if (
        !takeRotated(
          [
            'career_negotiate_raise',
            'career_work_hard',
            'career_pivot_independent',
            'career_retire_now',
          ],
          1,
        )
      ) {
        takeRotated(['career_pivot_corporate', 'career_first_job'], 12);
      }
    }
  }

  // Slot 2: Growth / Side Hustle / Challenge (arc prompt rotates on 3-period cadence)
  const promoteOpenArc = enabledMap.has('growth_open_arc') && period % 3 === 0;
  if (!(promoteOpenArc && take('growth_open_arc'))) {
    if (
      !takeRotated(
        [
          'growth_skill_cert',
          'career_side_hustle',
          'career_work_hard',
          'career_negotiate_raise',
        ],
        2,
      )
    ) {
      take('growth_open_arc');
    }
  }

  // Slot 3: Housing / Debt Milestone (rotates across eligible milestones and yields on cooldown turns)
  const housingOpportunities = [
    'assets_buy_home',
    'assets_repay_debt',
    'assets_move_independent',
    'assets_upgrade_jeonse',
    'assets_reverse_mortgage',
  ].filter((id) => !pickedIds.has(id) && !recentSet.has(id) && enabledMap.has(id));
  const shouldPromoteHousing =
    housingOpportunities.length >= 2
      ? period % 3 !== 2
      : housingOpportunities.length === 1 && period % 3 === 0;
  const promotedHousingId = shouldPromoteHousing
    ? housingOpportunities[period % housingOpportunities.length]
    : undefined;
  if (!take(promotedHousingId)) {
    if (
      !takeRotated(
        [
          'assets_move_seoul',
          'assets_move_rural',
          'assets_trim_budget',
          'assets_sell_home',
          'assets_pension_plan',
          'growth_bold_bet',
          'career_side_hustle',
        ],
        3,
      )
    ) {
      takeRotated(housingOpportunities, 32);
    }
  }

  // Slot 4: Invest / Retirement Capital (true cyclic 4-way cadence across investment & capital tools)
  const slot4Cadence = (cycleStep + (hashDeckSlot(seed, 4, 0) % 4)) % 4;
  const tookSlot4Tier1 =
    (slot4Cadence === 0 && take('growth_bold_bet')) ||
    (slot4Cadence === 1 && state.annualPensionMan < 600 && take('assets_pension_plan')) ||
    (slot4Cadence === 2 && take('growth_study_finance')) ||
    (slot4Cadence === 3 && take('assets_trim_budget'));
  if (!tookSlot4Tier1) {
    takeRotated(
      [
        'growth_study_finance',
        'growth_bold_bet',
        'assets_pension_plan',
        'assets_trim_budget',
        'assets_sell_home',
        'assets_repay_debt',
        'growth_skill_cert',
      ],
      41,
    );
  }

  // Slot 5: Relationships (milestone proposals on 3-period cadence; cyclic rotation prevents any neglected relation from pinning Slot 5)
  const promoteRelMilestone = period % 3 === 0;
  if (!(promoteRelMilestone && takeFirst(['rel_propose_marriage', 'rel_plan_child']))) {
    const relPoolIds = [
      'rel_find_partner',
      'rel_date_partner',
      'rel_care_child',
      'rel_hangout_friend',
      'rel_meet_mentor',
      'rel_care_mother',
      'rel_care_father',
    ].filter((id) => !pickedIds.has(id) && !recentSet.has(id) && enabledMap.has(id));
    if (relPoolIds.length > 0) {
      const idx = (hashDeckSlot(seed, 5, 0) + cycleStep) % relPoolIds.length;
      take(relPoolIds[idx]);
    }
  }

  // Slot 6: Health & Rest (bio clinic & strained vitals rotate cleanly across actually enabled options — never pinning age 52+ workers)
  const promoteBio = state.year >= 2056 && enabledMap.has('growth_bio_clinic') && period % 3 === 0;
  if (!(promoteBio && take('growth_bio_clinic'))) {
    const isStrained = state.stats.health < 55 || state.stats.happiness < 50;
    const preferExercise = state.stats.health < state.stats.happiness - 10;
    const baseSlot6Pool = preferExercise
      ? ['growth_exercise_health', 'career_rest', 'growth_legacy_share']
      : ['career_rest', 'growth_exercise_health', 'growth_legacy_share'];
    const slot6Pool = baseSlot6Pool.filter(
      (id) => !pickedIds.has(id) && !recentSet.has(id) && enabledMap.has(id),
    );
    if (slot6Pool.length > 0) {
      const idx = isStrained
        ? cycleStep % slot6Pool.length
        : (hashDeckSlot(seed, 6, 0) + cycleStep) % slot6Pool.length;
      take(slot6Pool[idx]);
    } else {
      take('growth_bio_clinic');
    }
  }

  // Fill any remaining empty slots up to 6: prefer fresh non-recent actions, only fall back to recent actions if < 6 enabled exist
  if (primaryActions.length < 6) {
    const fallbackOrder = [
      'career_work_hard',
      'growth_study_finance',
      'growth_exercise_health',
      'career_rest',
      'career_side_hustle',
      'growth_skill_cert',
      'rel_find_partner',
      'rel_date_partner',
      'rel_hangout_friend',
      'rel_meet_mentor',
      'rel_care_mother',
      'rel_care_father',
      'rel_care_child',
      'assets_trim_budget',
      'assets_pension_plan',
      'assets_sell_home',
    ];
    const rotStart = (hashDeckSlot(seed, 99, 0) + cycleStep) % fallbackOrder.length;
    for (let i = 0; i < fallbackOrder.length && primaryActions.length < 6; i += 1) {
      take(fallbackOrder[(rotStart + i) % fallbackOrder.length]);
    }
    for (const act of allActions) {
      if (primaryActions.length >= 6) break;
      if (!act.disabled) {
        take(act.id);
      }
    }
    // Last resort when fewer than 6 non-recent actions exist: backfill older recent first, then immediate previous
    for (let i = recentIds.length - 1; i >= 0 && primaryActions.length < 6; i -= 1) {
      take(recentIds[i], true);
    }
  }

  const primaryTiles = primaryActions
    .slice(0, 6)
    .map((act) => decorateHubActionTile(act, state));
  const primaryIdSet = new Set(primaryTiles.map((t) => t.action.id));
  // Overflow actions exclude relation actions because all relations live in the dedicated Relations section of More Sheet
  const overflowActions = allActions.filter(
    (act) => act.axis !== 'relations' && !primaryIdSet.has(act.id),
  );

  return {
    primaryTiles,
    overflowActions,
    relationActions,
  };
}

/**
 * Reconciles a period-frozen 6-tile snapshot after the 1st action (or preset/drawer mutation)
 * so one-time opportunities stay in-place as synthetic "완료" instead of causing the grid to jump.
 */
export function reconcileFrozenHubDeck(
  frozenPrimaryTiles: readonly CuratedHubTile[],
  state: LifeSimState,
): CuratedHubDeck {
  const allActions = getAvailableHubActions(state);
  const relationActions = allActions.filter((a) => a.axis === 'relations');
  const currentById = new Map<string, HubActionView>();
  for (const act of allActions) {
    currentById.set(act.id, act);
  }
  const usedSet = new Set(state.usedActionIdsThisPeriod);

  const primaryTiles: CuratedHubTile[] = frozenPrimaryTiles.map((frozen) => {
    const id = frozen.action.id;
    const fresh = currentById.get(id);
    if (usedSet.has(id)) {
      const mergedAction: HubActionView = fresh
        ? { ...fresh, alreadyUsed: true, disabled: false, disabledReason: undefined }
        : { ...frozen.action, alreadyUsed: true, disabled: false, disabledReason: undefined };
      // Preserve the clicked tile's original shortTitle/shortSub so post-action level/career/cash
      // mutations never relabel a completed tile ("2단계 완료") or show insufficient-funds text.
      return {
        ...frozen,
        action: mergedAction,
        shortTag: '완료',
        highlighted: false,
      };
    }
    if (fresh) {
      const decorated = decorateHubActionTile(fresh, state);
      if (fresh.disabled) {
        return {
          ...decorated,
          shortTag:
            fresh.disabledReason?.includes('현금') || fresh.disabledReason?.includes('자본')
              ? '잔액 부족'
              : '대기',
          highlighted: false,
        };
      }
      return decorated;
    }
    // Disappeared without being clicked directly (e.g., bought home in Assets drawer)
    const staleAction: HubActionView = {
      ...frozen.action,
      disabled: true,
      disabledReason: '조건 변경',
    };
    return {
      ...frozen,
      action: staleAction,
      shortTag: '변경됨',
      highlighted: false,
    };
  });

  const primaryIdSet = new Set(primaryTiles.map((t) => t.action.id));
  const overflowActions = allActions.filter(
    (act) => act.axis !== 'relations' && !primaryIdSet.has(act.id),
  );

  return {
    primaryTiles,
    overflowActions,
    relationActions,
  };
}
