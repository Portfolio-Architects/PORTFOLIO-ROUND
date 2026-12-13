import { getAvailableHubActions } from './engine-core.js';
import {
  decorateHubActionTile,
  type CuratedHubTile,
  type HubTileBadgeKind,
} from './hub-deck-decorations.js';
import { getRelationshipById } from './relationships.js';
import type { HubActionView, LifeSimState, RelationshipRole } from './types.js';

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

const RELATION_ROLE_INDEX: Readonly<Record<RelationshipRole, number>> = {
  partner: 0,
  child: 1,
  friend: 2,
  mentor: 3,
  mother: 4,
  father: 5,
};

export function buildCuratedHubDeck(state: LifeSimState): CuratedHubDeck {
  const allActions = getAvailableHubActions(state);
  const relationActions = allActions.filter((a) => a.axis === 'relations');
  const enabledMap = new Map<string, HubActionView>();
  for (const act of allActions) {
    if (!act.disabled) {
      enabledMap.set(act.id, act);
    }
  }

  const pickedIds = new Set<string>();
  const primaryActions: HubActionView[] = [];
  const seed = state.profile.seed;
  const age = state.age;

  const take = (id: string | undefined): boolean => {
    if (!id || pickedIds.has(id)) return false;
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
    const candidates = ids.filter((id) => !pickedIds.has(id) && enabledMap.has(id));
    if (candidates.length === 0) return false;
    const idx = hashDeckSlot(seed, age, slot) % candidates.length;
    return take(candidates[idx]);
  };

  // Slot 1: Core Work / Career
  const promoteCorpJump =
    enabledMap.has('career_pivot_corporate') &&
    (!state.flags.includes('job_hopper') || hashDeckSlot(seed, age, 11) % 2 === 0);
  if (!take('career_first_job')) {
    if (!(promoteCorpJump && take('career_pivot_corporate'))) {
      takeRotated(
        [
          'career_negotiate_raise',
          'career_work_hard',
          'career_pivot_independent',
          'career_retire_now',
          'career_pivot_corporate',
        ],
        1,
      );
    }
  }

  // Slot 2: Growth / Side Hustle / Challenge
  if (!take('growth_open_arc')) {
    takeRotated(
      [
        'growth_skill_cert',
        'career_side_hustle',
        'career_work_hard',
        'career_pivot_corporate',
        'career_negotiate_raise',
      ],
      2,
    );
  }

  // Slot 3: Housing / Debt Milestone
  if (
    !takeFirst([
      'assets_buy_home',
      'assets_repay_debt',
      'assets_move_independent',
      'assets_upgrade_jeonse',
      'assets_reverse_mortgage',
    ])
  ) {
    takeRotated(
      [
        'assets_move_seoul',
        'assets_move_rural',
        'assets_trim_budget',
        'assets_sell_home',
        'career_side_hustle',
      ],
      3,
    );
  }

  // Slot 4: Invest / Retirement Capital (balanced 3-way cadence so bold bet, pension, and finance study never starve each other)
  const slot4Cadence = hashDeckSlot(seed, age, 4) % 3;
  const tookSlot4Tier1 =
    (slot4Cadence === 0 && take('growth_bold_bet')) ||
    (slot4Cadence === 1 && state.annualPensionMan < 600 && take('assets_pension_plan')) ||
    (slot4Cadence === 2 && take('growth_study_finance'));
  if (!tookSlot4Tier1) {
    takeRotated(
      [
        'growth_study_finance',
        'growth_bold_bet',
        'assets_pension_plan',
        'assets_trim_budget',
        'assets_sell_home',
        'assets_repay_debt',
      ],
      41,
    );
  }

  // Slot 5: Relationships (Tier 1 milestones -> Tier 2 neglect + deterministic rotation across all 6 visitors)
  if (!takeFirst(['rel_propose_marriage', 'rel_plan_child'])) {
    const relPoolIds = [
      'rel_find_partner',
      'rel_date_partner',
      'rel_care_child',
      'rel_hangout_friend',
      'rel_meet_mentor',
      'rel_care_mother',
      'rel_care_father',
    ];
    let bestRelId: string | undefined;
    let bestScore = -1;
    for (const relId of relPoolIds) {
      if (pickedIds.has(relId)) continue;
      const view = enabledMap.get(relId);
      if (!view) continue;
      let score: number;
      if (relId === 'rel_find_partner') {
        score = 26 + (hashDeckSlot(seed, age, 50) % 34);
      } else {
        const target = view.targetRelationId;
        const member = target ? getRelationshipById(state.relationships, target) : undefined;
        const roleIdx = target ? RELATION_ROLE_INDEX[target] : 6;
        const yearsSince = member
          ? Math.max(0, age - (member.lastInteractedAge ?? member.metAge))
          : 0;
        const closenessGap = member ? Math.max(0, 75 - member.closeness) : 0;
        const rotJitter = hashDeckSlot(seed, age, 51 + roleIdx) % 38;
        score = yearsSince * 4 + closenessGap * 0.6 + rotJitter;
      }
      if (score > bestScore) {
        bestScore = score;
        bestRelId = relId;
      }
    }
    take(bestRelId);
  }

  // Slot 6: Health & Rest
  const promoteBio = state.year >= 2056 && enabledMap.has('growth_bio_clinic');
  if (!(promoteBio && take('growth_bio_clinic'))) {
    const strainedVital = state.stats.health < 55 || state.stats.happiness < 50;
    const tookVital = strainedVital
      ? state.stats.health < state.stats.happiness - 10
        ? takeFirst(['growth_exercise_health', 'career_rest'])
        : takeFirst(['career_rest', 'growth_exercise_health'])
      : false;
    if (!tookVital) {
      takeRotated(
        [
          'growth_exercise_health',
          'career_rest',
          'growth_legacy_share',
          'growth_bio_clinic',
        ],
        6,
      );
    }
  }

  // Fill any remaining empty slots up to 6 using unused enabled actions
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
    for (const id of fallbackOrder) {
      if (primaryActions.length >= 6) break;
      take(id);
    }
    for (const act of allActions) {
      if (primaryActions.length >= 6) break;
      if (!act.disabled) {
        take(act.id);
      }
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
