import { computeNetWorthMan, getAvailableHubActions } from './engine-core.js';
import {
  decorateHubActionTile,
  HUB_ROLE_LABELS,
  type CuratedHubTile,
  type HubTileBadgeKind,
} from './hub-deck-decorations.js';
import type { HubActionView, HubCardRole, LifeSimState } from './types.js';

export {
  decorateHubActionTile,
  HUB_ROLE_LABELS,
  type CuratedHubTile,
  type HubTileBadgeKind,
};

export interface HubMarketPulse {
  regimeLabel: string;
  tone: 'benefit' | 'pressure' | 'neutral';
  rateLabel: string;
  rateValue: string;
  housingLabel: string;
  housingValue: string;
  detail: string;
  dangerWarning: string | null;
}

export interface CuratedHubDeck {
  primaryTiles: CuratedHubTile[];
  overflowActions: HubActionView[];
  relationActions: HubActionView[];
}

export function buildHubMarketPulseLine(state: LifeSimState): HubMarketPulse {
  const { year, currentMarket } = state;
  const preModern = year < 1975;
  let regimeLabel: string;
  let tone: HubMarketPulse['tone'];
  switch (currentMarket.regime) {
    case 'crash':
      regimeLabel = preModern ? '경기 침체' : '폭락장';
      tone = 'pressure';
      break;
    case 'rate_shock':
      regimeLabel = preModern ? '고금리 압박' : '금리 쇼크';
      tone = 'pressure';
      break;
    case 'expansion':
      regimeLabel = preModern ? '경기 활황' : '호황장';
      tone = 'benefit';
      break;
    case 'correction':
      regimeLabel = preModern ? '숨 고르기' : '조정장';
      tone = 'neutral';
      break;
    default:
      regimeLabel = preModern ? '잔잔한 경기' : '보합장';
      tone = 'neutral';
      break;
  }

  const rateLabel = year < 1956 ? '이자율' : '금리';
  const rateValue = `${currentMarket.loanRatePct.toFixed(1)}%`;
  const housingLabel = year < 1956 ? '집과 땅' : '집값';
  const roundedHousing = Math.round(currentMarket.housingPct);
  const housingValue = `${roundedHousing > 0 ? '+' : ''}${roundedHousing}%`;
  const netWorthMan = computeNetWorthMan(state);
  const dangerWarning =
    netWorthMan <= -3500
      ? '파산 직전 경고'
      : netWorthMan <= -1500
        ? '파산 위험선 근접'
        : null;

  return {
    regimeLabel,
    tone,
    rateLabel,
    rateValue,
    housingLabel,
    housingValue,
    detail: `${rateLabel} ${rateValue} / ${housingLabel} ${housingValue}`,
    dangerWarning,
  };
}

function hashDeckSlot(seed: number, age: number, slot: number): number {
  let h = ((seed >>> 0) ^ Math.imul(age + 17, 0x9e3779b1) ^ Math.imul(slot + 1, 0x85ebca6b)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

const ROLE_SLOTS: readonly HubCardRole[] = ['attack', 'steady', 'defense'] as const;

const REL_ACTION_TO_MEMBER_ID: Readonly<Record<string, string>> = {
  rel_date_partner: 'partner',
  rel_care_child: 'child',
  rel_hangout_friend: 'friend',
  rel_meet_mentor: 'mentor',
  rel_care_mother: 'mother',
  rel_care_father: 'father',
};

/**
 * Curates an intentional 3-card risk-reward Hub deck:
 * - Slot 0 (`attack`): High-risk wealth/leverage/betting or bold pivot
 * - Slot 1 (`steady`): Income growth, housing/bio milestones, finance/skill compounding
 * - Slot 2 (`defense`): Debt payoff, cash preservation, health/rest, family/relationships
 */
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
  const seed = state.profile.seed;
  const age = state.age;
  const cycleStep = period > 0 ? period : Math.max(0, age - 20);
  const netWorthMan = computeNetWorthMan(state);
  const totalDebtMan = state.otherDebtMan + state.mortgageDebtMan;

  const pickedIds = new Set<string>();
  const pickedEntries: Array<{ action: HubActionView; role: HubCardRole }> = [];

  const take = (id: string | undefined, role: HubCardRole, allowRecent = false): boolean => {
    if (!id || pickedIds.has(id)) return false;
    if (!allowRecent && recentSet.has(id)) return false;
    const found = enabledMap.get(id);
    if (!found) return false;
    pickedIds.add(id);
    pickedEntries.push({ action: found, role });
    return true;
  };

  const takeRotated = (
    ids: readonly string[],
    role: HubCardRole,
    slot: number,
    allowRecent = false,
  ): boolean => {
    const candidates = ids.filter(
      (id) => !pickedIds.has(id) && (allowRecent || !recentSet.has(id)) && enabledMap.has(id),
    );
    if (candidates.length === 0) return false;
    const idx = (hashDeckSlot(seed, slot, 0) + cycleStep) % candidates.length;
    return take(candidates[idx], role, allowRecent);
  };

  // =========================================================================
  // Slot 1 (index 0): ATTACK — Leverage, Yeonkkeul, Concentrated Bet, Bold Pivot
  // =========================================================================
  const attackPriorityPool = [
    'growth_leverage_bet',
    'assets_yeonkkeul_home',
    'growth_bold_bet',
    'growth_open_arc',
    'career_pivot_independent',
    'career_side_hustle',
  ] as const;
  const promoteYeonkkeul =
    enabledMap.has('assets_yeonkkeul_home') && cycleStep % 2 === 1;
  const promoteLeverage =
    enabledMap.has('growth_leverage_bet') &&
    (cycleStep % 3 === 0 || (!enabledMap.has('growth_bold_bet') && cycleStep % 2 === 0));
  const promoteBoldBet =
    enabledMap.has('growth_bold_bet') && cycleStep % 3 === 1;

  const pickedAttack =
    (promoteYeonkkeul && take('assets_yeonkkeul_home', 'attack')) ||
    (promoteLeverage && take('growth_leverage_bet', 'attack')) ||
    (promoteBoldBet && take('growth_bold_bet', 'attack')) ||
    takeRotated(attackPriorityPool, 'attack', 10) ||
    takeRotated(attackPriorityPool, 'attack', 11, true);

  if (!pickedAttack) {
    takeRotated(['career_negotiate_raise', 'career_work_hard', 'growth_study_finance'], 'attack', 12, true);
  }

  // =========================================================================
  // Slot 2 (index 1): STEADY — Income, Housing/Bio Milestones, Compounding Skills
  // =========================================================================
  const steadyMilestones = [
    'career_first_job',
    'growth_bio_clinic',
    'assets_buy_home',
    'assets_reverse_mortgage',
    'career_pivot_corporate',
    'assets_upgrade_jeonse',
    'assets_move_independent',
  ] as const;
  const steadyCorePool = [
    'career_work_hard',
    'career_negotiate_raise',
    'growth_study_finance',
    'growth_skill_cert',
    'assets_pension_plan',
    'assets_move_seoul',
  ] as const;

  const availableMilestones = steadyMilestones.filter(
    (id) =>
      !pickedIds.has(id) &&
      !recentSet.has(id) &&
      enabledMap.has(id) &&
      !(id === 'assets_buy_home' && period > 0 && cycleStep % 3 !== 0) &&
      !(id === 'growth_bio_clinic' && cycleStep % 3 === 2),
  );
  const promoteBioClinic =
    enabledMap.has('growth_bio_clinic') &&
    !recentSet.has('growth_bio_clinic') &&
    cycleStep % 3 !== 2;
  const promoteFirstJob = enabledMap.has('career_first_job');
  const promoteBuyHome =
    enabledMap.has('assets_buy_home') &&
    !recentSet.has('assets_buy_home') &&
    (period === 0 || cycleStep % 3 === 0);
  const promoteSteadyMilestone =
    availableMilestones.length > 0 &&
    (period === 0 || promoteFirstJob || promoteBioClinic || cycleStep % 2 === 0);

  const pickedSteady =
    (promoteBioClinic && take('growth_bio_clinic', 'steady')) ||
    (promoteFirstJob && take('career_first_job', 'steady')) ||
    (promoteBuyHome && take('assets_buy_home', 'steady')) ||
    (promoteSteadyMilestone && takeRotated(availableMilestones, 'steady', 20)) ||
    takeRotated(steadyCorePool, 'steady', 21) ||
    takeRotated(steadyMilestones, 'steady', 22, true) ||
    takeRotated(steadyCorePool, 'steady', 23, true);

  if (!pickedSteady) {
    takeRotated(['career_side_hustle', 'assets_trim_budget', 'growth_legacy_share'], 'steady', 24, true);
  }

  // =========================================================================
  // Slot 3 (index 2): DEFENSE — Debt Payoff, Home Cash-Out, Health, Relationships
  // =========================================================================
  const severeBankruptcyDanger = netWorthMan <= -1500;
  const moderateDebtPressure =
    !severeBankruptcyDanger &&
    (state.otherDebtMan >= 2000 ||
      (totalDebtMan >= 10000 &&
        (state.currentMarket.regime === 'rate_shock' || state.currentMarket.loanRatePct >= 7.5)));
  const debtDanger =
    severeBankruptcyDanger || (moderateDebtPressure && (period === 0 || cycleStep % 3 !== 2));
  const isVitalLow = state.stats.health < 48 || state.stats.happiness < 42;
  const vitalStrained = isVitalLow && cycleStep % 3 !== 2;
  const defenseEmergencyDebt = ['assets_repay_debt', 'assets_sell_home', 'assets_trim_budget'] as const;
  const defenseHealthPool = ['growth_exercise_health', 'career_rest'] as const;
  const defenseRelMilestones = ['rel_propose_marriage', 'rel_plan_child'] as const;
  const defenseFinancePool = [
    'assets_repay_debt',
    'assets_trim_budget',
    'assets_sell_home',
    'assets_move_rural',
    'career_retire_now',
    'growth_legacy_share',
  ] as const;
  const defenseRelPool = [
    'rel_find_partner',
    'rel_date_partner',
    'rel_care_child',
    'rel_meet_mentor',
    'rel_hangout_friend',
    'rel_care_mother',
    'rel_care_father',
  ] as const;

  // Active relationship candidates: 1-by-1 rotation + estranged reminder (gap >= 8 years)
  const relCandidates = defenseRelPool.filter(
    (id) => !pickedIds.has(id) && !recentSet.has(id) && enabledMap.has(id),
  );
  const takeRotatedRelation = (): boolean => {
    if (relCandidates.length === 0) return false;
    const relTurnIdx = Math.floor(cycleStep / 3);
    const idx = (hashDeckSlot(seed, 39, 0) + relTurnIdx) % relCandidates.length;
    return take(relCandidates[idx], 'defense');
  };
  const takeEstrangedRelation = (): boolean => {
    if (relCandidates.length === 0) return false;
    let bestId: string | undefined;
    let bestGap = 7;
    for (const id of relCandidates) {
      const memberId = REL_ACTION_TO_MEMBER_ID[id];
      const member = memberId ? state.relationships.find((m) => m.id === memberId) : undefined;
      if (!member) continue;
      const lastAge = member.lastInteractedAge ?? member.metAge;
      const gap = Math.max(0, age - lastAge);
      if (gap > bestGap) {
        bestGap = gap;
        bestId = id;
      }
    }
    return bestId ? take(bestId, 'defense') : false;
  };

  const pickedDefense =
    (debtDanger &&
      (take('assets_repay_debt', 'defense') ||
        (netWorthMan <= -1500 && take('assets_sell_home', 'defense')) ||
        take('assets_trim_budget', 'defense') ||
        take('assets_repay_debt', 'defense', true))) ||
    (vitalStrained &&
      (takeRotated(defenseHealthPool, 'defense', 30) ||
        takeRotated(defenseHealthPool, 'defense', 31, true))) ||
    ((period === 0 || cycleStep % 3 === 0) && takeRotated(defenseRelMilestones, 'defense', 32)) ||
    (cycleStep % 3 === 0 && takeRotated(defenseFinancePool, 'defense', 33)) ||
    (cycleStep % 3 === 1 && takeRotatedRelation()) ||
    (cycleStep % 3 === 2 &&
      (takeEstrangedRelation() ||
        (isVitalLow
          ? takeRotatedRelation() || takeRotated(defenseFinancePool, 'defense', 34)
          : takeRotated(defenseHealthPool, 'defense', 34) || takeRotatedRelation()))) ||
    takeRotatedRelation() ||
    takeRotated([...defenseFinancePool, ...defenseHealthPool, ...defenseRelPool], 'defense', 35) ||
    takeRotated(
      [...defenseEmergencyDebt, ...defenseHealthPool, ...defenseRelMilestones, ...defenseRelPool],
      'defense',
      36,
      true,
    );

  if (!pickedDefense) {
    takeRotated(
      ['career_rest', 'growth_exercise_health', 'assets_trim_budget', 'growth_legacy_share'],
      'defense',
      37,
      true,
    );
  }

  // Safety backfill to guarantee exactly 3 distinct enabled cards across all edge states
  if (pickedEntries.length < 3) {
    for (const act of allActions) {
      if (pickedEntries.length >= 3) break;
      if (!act.disabled) {
        const nextRole = ROLE_SLOTS[pickedEntries.length] ?? 'defense';
        take(act.id, nextRole, false);
      }
    }
    for (const act of allActions) {
      if (pickedEntries.length >= 3) break;
      if (!act.disabled) {
        const nextRole = ROLE_SLOTS[pickedEntries.length] ?? 'defense';
        take(act.id, nextRole, true);
      }
    }
  }

  const primaryTiles = pickedEntries
    .slice(0, 3)
    .map(({ action, role }) => decorateHubActionTile(action, state, role));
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

/**
 * Reconciles a period-frozen 3-card snapshot after an action (or preset drawer mutation)
 * so the chosen card stays in-place as synthetic "완료" instead of jumping during auto-advance.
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
      return {
        ...frozen,
        action: mergedAction,
        shortTag: '완료',
        highlighted: false,
      };
    }
    if (fresh) {
      const decorated = decorateHubActionTile(fresh, state, frozen.role);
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
