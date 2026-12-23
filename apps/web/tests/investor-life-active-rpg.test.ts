import { describe, expect, it } from 'vitest';
import {
  MAX_RECENT_OPENINGS,
  readRecentOpeningIds,
  RECENT_OPENINGS_STORAGE_KEY,
  writeRecentOpeningIds,
} from '../src/lib/investor-life/archive-storage.js';
import {
  generateBirthProfile,
  OPENING_EVENT_IDS,
} from '../src/lib/investor-life/birth.js';
import { createFreshBirthPreview } from '../src/lib/investor-life/birth-preview.js';
import {
  ACTIONS_PER_PERIOD,
  advanceLifeYears,
  ALL_LIFE_EVENTS,
  buildLifeStateFromProfile,
  canQuickBuyHome,
  canTriggerHubEvent,
  computeNetWorthMan,
  createInitialLifeState,
  deriveChoiceRiskTag,
  getAdultEventTimeStepYears,
  getAllowedTimeSteps,
  getAvailableHubActions,
  getDefaultTimeStepYears,
  getVisibleChoices,
  HUB_PENSION_CAP_MAN,
  performHubAction,
  quickBuyHome,
  quickSellHome,
  resolveChoiceEffect,
  resolveEventDescription,
  resolveYearlyChoice,
  startPlayingLife,
} from '../src/lib/investor-life/engine.js';
import { buildCuratedHubDeck } from '../src/lib/investor-life/hub-deck.js';
import { resolveHubAction } from '../src/lib/investor-life/hub-actions.js';
import { resolveMarketYear } from '../src/lib/investor-life/market-timeline.js';
import { composeOpenLifeEnding } from '../src/lib/investor-life/open-ending.js';
import {
  auditChoiceLabelErgonomics,
  auditChoiceTelegraphing,
  auditCumulativeLedgerConsistency,
  auditEventAgeCopyConsistency,
  auditEventPoolIntegrity,
  auditEventsEraAnachronisms,
  auditEventWritingCompliance,
  auditHubActionsQuality,
  auditOpenEndingConsistency,
  auditTurnLedgerAndBeatConsistency,
  DECORATIVE_PUNCTUATION,
  detectKoreanParticleRoMismatch,
  detectNamedEntityParticleMismatch,
  detectOutcomeContextMismatch,
  ERA_ANACHRONISM_RULES,
  FORBIDDEN_AI_PHRASES,
  HUB_ACTION_CATALOG_IDS,
} from '../src/lib/investor-life/quality-rules.js';
import {
  getActiveRelationships,
  getRelationCloseness,
  settleRelationshipsOneYear,
} from '../src/lib/investor-life/relationships.js';
import { deriveLifeStatusProfile } from '../src/lib/investor-life/status-axes.js';
import { buildResultBeatIfMajor, deriveLifeCast } from '../src/lib/investor-life/story-immersion.js';
import type { LifeSimState } from '../src/lib/investor-life/types.js';

function driveActiveRpgToAdultHub(stateInput: LifeSimState): {
  state: LifeSimState;
  scenes: number;
} {
  let state = stateInput;
  let scenes = 0;
  while (state.phase === 'playing' && state.age < 20 && state.currentEvent && scenes < 10) {
    const choices = getVisibleChoices(state.currentEvent, state, state.currentMarket);
    state = resolveYearlyChoice(state, choices[scenes % choices.length]!.id);
    scenes += 1;
  }
  return { state, scenes };
}

describe('능동 인생 육성 RPG (12종 오프닝, 3장면 유년기, 4~6명 관계망, 4축 허브, 가변 호흡)', () => {
  it('고정 돌잡이 사건이 제거되고 12종 오프닝 풀·시드 불변 정체성·연속 5판 비중복 오프닝을 보장한다', () => {
    expect(ALL_LIFE_EVENTS.some((ev) => ev.id === 'youth_0_birth_cradle')).toBe(false);
    for (const id of OPENING_EVENT_IDS) {
      const ev = ALL_LIFE_EVENTS.find((e) => e.id === id);
      expect(ev, `Missing opening event ${id}`).toBeDefined();
      expect(ev!.choices.length).toBe(4);
    }

    // Existing challenge/E2E seeds preserve exact birthYear & deterministic identity
    const s2026 = generateBirthProfile(20260401).profile;
    const s7 = generateBirthProfile(7).profile;
    const s4 = generateBirthProfile(4).profile;
    expect(s2026.birthYear).toBe(1983);
    expect(s7.birthYear).toBe(1901);
    expect(s4.birthYear).toBe(2012);

    // 100 random seeds hit >= 8 distinct opening scenes and zero name collisions with cast
    const openingsSeen = new Set<string>();
    for (let i = 1; i <= 100; i += 1) {
      const { profile } = generateBirthProfile(i * 2654435761 + 17);
      openingsSeen.add(profile.openingEventId);
      expect(profile.characterName.length).toBeGreaterThanOrEqual(2);
      expect(profile.familyBackdrop.length).toBeGreaterThan(10);
      expect(profile.familyBackdrop).not.toMatch(DECORATIVE_PUNCTUATION);
      for (const bad of FORBIDDEN_AI_PHRASES) {
        expect(profile.familyBackdrop).not.toContain(bad);
      }
      for (const rule of ERA_ANACHRONISM_RULES) {
        if (profile.birthYear < rule.minYear) {
          expect(
            profile.familyBackdrop,
            `birthYear=${profile.birthYear} backdrop="${profile.familyBackdrop}"`,
          ).not.toMatch(rule.term);
        }
      }
      if (profile.openingEventId === 'opening_0_storefront_counter') {
        expect(profile.familyBackdrop).toMatch(/상회|점포|포목점|상점|약국|문구점|잡화점|가게|장사/);
      } else if (profile.openingEventId === 'opening_0_factory_alley_sound') {
        expect(profile.familyBackdrop).toMatch(/공단|공장|조선소|제철소/);
      } else if (profile.openingEventId === 'opening_0_dual_income_daycare') {
        expect(profile.familyBackdrop).toContain('맞벌이');
      } else if (profile.openingEventId === 'opening_0_tight_rent_room') {
        expect(profile.familyBackdrop).toContain('셋방');
      }
      const cast = deriveLifeCast(profile);
      const given = profile.characterName.slice(1);
      expect(given).not.toBe(cast.friend);
      expect(given).not.toBe(cast.partner);
    }
    expect(openingsSeen.size).toBeGreaterThanOrEqual(8);

    // Consecutive 8 fresh starts never repeat opening scenes (well beyond 5-run freshness bar)
    const recent: string[] = [];
    for (let k = 0; k < 8; k += 1) {
      const preview = createFreshBirthPreview(recent);
      expect(recent).not.toContain(preview.profile.openingEventId);
      recent.unshift(preview.profile.openingEventId);
    }

    const openingEvents = ALL_LIFE_EVENTS.filter((e) => e.id.startsWith('opening_0_'));
    expect(auditEventPoolIntegrity(openingEvents)).toEqual([]);
    expect(auditEventsEraAnachronisms(openingEvents)).toEqual([]);
    expect(auditEventWritingCompliance(openingEvents)).toEqual([]);
    expect(auditEventAgeCopyConsistency(openingEvents)).toEqual([]);
    expect(auditChoiceLabelErgonomics(openingEvents)).toEqual([]);
    expect(auditChoiceTelegraphing(openingEvents)).toEqual([]);
  });

  it('0세 출생 후 정확히 3번의 유년 핵심 장면을 거쳐 20세 성인 활동 허브로 진입한다', () => {
    let reachedAdultCount = 0;
    for (let i = 1; i <= 40; i += 1) {
      const init = startPlayingLife(createInitialLifeState(i * 7919 + 42));
      expect(init.age).toBe(0);
      expect(init.turnMode).toBe('childhood_scene');
      expect(init.currentEvent?.id).toBe(init.profile.openingEventId);
      expect(getActiveRelationships(init.relationships).map((m) => m.id)).toEqual([
        'mother',
        'father',
      ]);

      const { state: adult, scenes } = driveActiveRpgToAdultHub(init);
      if (adult.phase === 'ended') continue; // rare pre-1955 childhood mortality
      reachedAdultCount += 1;
      expect(scenes).toBe(3);
      expect(adult.age).toBe(20);
      expect(adult.turnMode).toBe('hub');
      expect(adult.currentEvent).toBeNull();
      expect(adult.actionsRemaining).toBe(ACTIONS_PER_PERIOD);
      expect(getRelationCloseness(adult.relationships, 'friend')).toBeGreaterThan(0);
    }
    expect(reachedAdultCount).toBeGreaterThanOrEqual(35);
  });

  it('4축 성인 허브 행동이 시대착오·금지어 0건, 행동력 제한, 관계 연동 및 복식부기 항등식을 만족한다', () => {
    expect(auditHubActionsQuality()).toEqual([]);

    const init = startPlayingLife(createInitialLifeState(20260401));
    const { state: adult } = driveActiveRpgToAdultHub(init);
    expect(adult.turnMode).toBe('hub');
    expect(adult.actionsRemaining).toBe(1);
    expect(ACTIONS_PER_PERIOD).toBe(1);

    // Every axis provides playable actions at age 20
    for (const axis of ['career', 'assets', 'relations', 'growth'] as const) {
      expect(getAvailableHubActions(adult, axis).length).toBeGreaterThanOrEqual(2);
    }

    // Core action: get first job -> activates mentor + updates career + ledger conservation + records recentHubActionIds
    const afterJob = performHubAction(adult, 'career_first_job');
    expect(afterJob.actionsRemaining).toBe(0);
    expect(afterJob.recentHubActionIds).toEqual(['career_first_job']);
    expect(afterJob.career).not.toBe('student');
    expect(afterJob.annualIncomeMan).toBeGreaterThan(0);
    expect(getRelationCloseness(afterJob.relationships, 'mentor')).toBeGreaterThan(0);
    expect(auditTurnLedgerAndBeatConsistency(adult, afterJob, null)).toEqual([]);

    // Same action and 2nd action in the same period are blocked cleanly until time advances
    expect(performHubAction(afterJob, 'career_first_job')).toBe(afterJob);
    expect(performHubAction(afterJob, 'growth_exercise_health')).toBe(afterJob);

    // On a fresh period, meeting a new partner activates partner + raises ties + keeps recent history (max 2)
    const freshForPartner: LifeSimState = {
      ...afterJob,
      actionsRemaining: ACTIONS_PER_PERIOD,
      usedActionIdsThisPeriod: [],
    };
    const tiesBefore = deriveLifeStatusProfile(freshForPartner).ties;
    const afterPartner = performHubAction(freshForPartner, 'rel_find_partner');
    expect(afterPartner.actionsRemaining).toBe(0);
    expect(afterPartner.recentHubActionIds).toEqual(['rel_find_partner', 'career_first_job']);
    expect(getRelationCloseness(afterPartner.relationships, 'partner')).toBeGreaterThan(0);
    expect(deriveLifeStatusProfile(afterPartner).ties).toBeGreaterThanOrEqual(tiesBefore);
    expect(auditTurnLedgerAndBeatConsistency(freshForPartner, afterPartner, null)).toEqual([]);

    // Compressed time pacing: 20~59 default +2y ([1, 2]), 60~69 default +5y, 70+ default +7y ([5, 7])
    expect(getDefaultTimeStepYears(25)).toBe(2);
    expect(getAllowedTimeSteps(25)).toEqual([1, 2]);
    expect(getDefaultTimeStepYears(55)).toBe(2);
    expect(getDefaultTimeStepYears(65)).toBe(5);
    expect(getDefaultTimeStepYears(80)).toBe(7);
    expect(getAllowedTimeSteps(65)).toEqual([5, 7]);
    expect(getAdultEventTimeStepYears(35)).toBe(1);
    expect(getAdultEventTimeStepYears(65)).toBe(5);
    expect(getAdultEventTimeStepYears(80)).toBe(7);

    // Advance default 2 years -> settles market/cashflow/relationships cleanly & increments hubPeriodsCompleted
    const afterAdvance = advanceLifeYears(afterPartner, 2);
    expect(afterAdvance.age).toBeGreaterThanOrEqual(afterPartner.age + 1);
    expect(afterAdvance.age).toBeLessThanOrEqual(afterPartner.age + 2);
    expect(afterAdvance.hubPeriodsCompleted).toBe((afterPartner.hubPeriodsCompleted ?? 0) + 1);
    expect(auditTurnLedgerAndBeatConsistency(afterPartner, afterAdvance, null)).toEqual([]);
  });

  it('중요 해(1997 IMF 외환위기·60세 은퇴 갈림길)에서는 가변 시간 넘기기가 해당 연도에 정확히 자동 정지한다', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const base = buildLifeStateFromProfile(
      { ...profile, birthYear: 1967, birthTier: 'middle', birthRegion: 'seoul_other' },
      nextRngState,
      'playing',
    );
    const preImf: LifeSimState = {
      ...base,
      turnMode: 'hub',
      currentEvent: null,
      actionsRemaining: ACTIONS_PER_PERIOD,
      age: 29,
      year: 1996,
      career: 'conglomerate',
      careerTitle: '대기업 대리',
      annualIncomeMan: 5200,
      cashMan: 4000,
      krStockMan: 2000,
      seenEventIds: [...base.seenEventIds, 'life_29_marriage_decision'],
    };

    // Request +2 years from 1996 (age 29) -> must auto-stop at 1997 (age 30) for IMF crisis!
    const stoppedImf = advanceLifeYears(preImf, 2);
    expect(stoppedImf.year).toBe(1997);
    expect(stoppedImf.age).toBe(30);
    expect(stoppedImf.turnMode).toBe('event');
    expect(stoppedImf.currentEvent).not.toBeNull();

    // Request +5 years from age 58 -> must auto-stop at age 60 for retirement crossroad!
    const pre60: LifeSimState = {
      ...preImf,
      age: 58,
      year: 2025,
      stats: { career: 65, literacy: 65, happiness: 65, health: 80 },
    };
    const stopped60 = advanceLifeYears(pre60, 5);
    expect(stopped60.age).toBeLessThanOrEqual(60);
    if (stopped60.age === 60 && stopped60.phase === 'playing') {
      expect(stopped60.turnMode).toBe('event');
      expect(stopped60.currentEvent?.id).toBe('life_60_retirement_crossroad');
    }
  });

  it('100개 다양한 시드 능동 RPG 풀 완주에서 중복 사건 0건, NaN 0건, 장부·열린결말 정합성 100%를 보장한다', () => {
    const endedStates: LifeSimState[] = [];
    for (let i = 1; i <= 100; i += 1) {
      let state = startPlayingLife(createInitialLifeState(i * 1103515245 + 12345));
      const seenEvents = new Set<string>();
      let guard = 0;

      while (state.phase === 'playing' && guard < 260) {
        const prev = state;
        if (state.currentEvent) {
          const ev = state.currentEvent;
          expect(seenEvents.has(ev.id), `Duplicate event ${ev.id} in seed ${i}`).toBe(false);
          seenEvents.add(ev.id);
          const choices = getVisibleChoices(ev, state, state.currentMarket);
          expect(choices.length).toBeGreaterThanOrEqual(3);
          state = resolveYearlyChoice(state, choices[(i + guard) % choices.length]!.id);
        } else {
          expect(state.turnMode).toBe('hub');
          // Run 1~2 hub actions before advancing time
          const axes = ['career', 'assets', 'relations', 'growth'] as const;
          const axis = axes[(i + guard) % axes.length]!;
          const playable = getAvailableHubActions(state, axis).filter(
            (a) => !a.disabled && !a.alreadyUsed,
          );
          if (state.actionsRemaining > 0 && playable.length > 0 && guard % 2 === 0) {
            state = performHubAction(state, playable[guard % playable.length]!.id);
          } else {
            state = advanceLifeYears(state, getDefaultTimeStepYears(state.age));
          }
        }

        const beat = buildResultBeatIfMajor(prev, state);
        expect(auditTurnLedgerAndBeatConsistency(prev, state, beat)).toEqual([]);

        const allocSum =
          state.allocation.cashPct +
          state.allocation.krStockPct +
          state.allocation.usStockPct +
          state.allocation.highRiskPct;
        expect(allocSum).toBe(100);
        expect(state.cashMan).toBeGreaterThanOrEqual(0);
        expect(state.krStockMan).toBeGreaterThanOrEqual(0);
        expect(state.usStockMan).toBeGreaterThanOrEqual(0);
        expect(state.highRiskMan).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(computeNetWorthMan(state))).toBe(true);
        guard += 1;
      }

      expect(state.phase).toBe('ended');
      expect(state.result).not.toBeNull();
      const lastPoint = state.netWorthHistory[state.netWorthHistory.length - 1]!;
      expect(lastPoint.netWorthMan).toBe(state.result!.finalNetWorthMan);
      endedStates.push(state);
    }

    expect(auditOpenEndingConsistency(endedStates)).toEqual([]);
    expect(auditCumulativeLedgerConsistency(endedStates)).toEqual([]);
  }, 20_000);

  it('적대적 엣지 케이스(이혼 후 새 인연·결혼 제안·아크 개시·은퇴 현금 매수·연금 상한·0현금 상환·이주 주택 매도·유년 사망 위기·결과 비트 CTA·별세 부모 가드)를 전부 통과한다', () => {
    const init = startPlayingLife(createInitialLifeState(20260401));
    const { state: adult } = driveActiveRpgToAdultHub(init);

    // 1. Divorced player meeting a new partner stays active with a fresh name and can remarry
    const oldPartnerName = adult.relationships.find((m) => m.id === 'partner')!.name;
    const divorcedState: LifeSimState = {
      ...adult,
      age: 42,
      year: adult.profile.birthYear + 42,
      career: 'conglomerate',
      annualIncomeMan: 6500,
      cashMan: 3000,
      flags: ['divorced'],
      relationships: adult.relationships.map((m) =>
        m.id === 'partner'
          ? { ...m, status: 'estranged', roleLabel: '전 배우자', closeness: 20 }
          : m,
      ),
    };
    const afterNewPartner = performHubAction(divorcedState, 'rel_find_partner');
    const newPartner = afterNewPartner.relationships.find((m) => m.id === 'partner')!;
    expect(newPartner.status).toBe('active');
    expect(newPartner.roleLabel).toBe('연인');
    expect(newPartner.name).not.toBe(oldPartnerName);
    const afterAdvanceDiv = advanceLifeYears(
      { ...afterNewPartner, actionsRemaining: 0 },
      1,
    );
    const partnerPostAdv = afterAdvanceDiv.relationships.find((m) => m.id === 'partner')!;
    expect(partnerPostAdv.status).toBe('active');

    // Divorced player proposing marriage after raising closeness actually remarries (never silent no-op)
    const readyRemarry: LifeSimState = {
      ...afterNewPartner,
      actionsRemaining: ACTIONS_PER_PERIOD,
      usedActionIdsThisPeriod: [],
      relationships: afterNewPartner.relationships.map((m) =>
        m.id === 'partner' ? { ...m, closeness: 76 } : m,
      ),
    };
    const afterRemarry = performHubAction(readyRemarry, 'rel_propose_marriage');
    expect(afterRemarry.flags).toContain('married');
    expect(afterRemarry.flags).toContain('remarried');
    expect(afterRemarry.relationships.find((m) => m.id === 'partner')?.roleLabel).toBe('배우자');

    // 2. rel_propose_marriage across all 7 seed % 7 residues at age 28 NEVER silently fails
    for (let rem = 0; rem < 7; rem += 1) {
      const probe: LifeSimState = {
        ...adult,
        profile: { ...adult.profile, seed: 7000 + rem },
        age: 28,
        year: 2011,
        career: 'conglomerate',
        annualIncomeMan: 5000,
        cashMan: 2000,
        flags: [],
        relationships: adult.relationships.map((m) =>
          m.id === 'partner' ? { ...m, status: 'active', roleLabel: '연인', closeness: 75 } : m,
        ),
      };
      const next = performHubAction(probe, 'rel_propose_marriage');
      const openedEvent = next.turnMode === 'event' && next.currentEvent?.id === 'life_29_marriage_decision';
      const marriedDirectly = next.flags.includes('married');
      expect(openedEvent || marriedDirectly, `Silent marriage proposal failure for seed%7=${rem}`).toBe(true);
    }

    // 3. growth_open_arc triggers real arc_pivot_s1_crossroad (not missing arc_pivot_s1_signal) and respects eligibility
    const pivotProbe: LifeSimState = {
      ...adult,
      age: 38,
      year: 2021,
      career: 'conglomerate',
      annualIncomeMan: 7000,
      stats: { career: 65, literacy: 65, happiness: 60, health: 65 },
      seenEventIds: [
        ...adult.seenEventIds,
        'arc_corporate_s1_faction',
        'arc_side_s1_seed',
        'arc_realestate_s1_entry',
        'arc_leverage_s1_temptation',
        'arc_val_s1_discovery',
        'arc_global_s1_offer',
        'arc_div_s1_blueprint',
      ],
    };
    expect(canTriggerHubEvent(pivotProbe, 'arc_pivot_s1_crossroad')).toBe(true);
    const afterPivotArc = performHubAction(pivotProbe, 'growth_open_arc');
    expect(afterPivotArc.turnMode).toBe('event');
    expect(afterPivotArc.currentEvent?.id).toBe('arc_pivot_s1_crossroad');

    // 4. Retired cash-only senior buying home via Hub buys 100% cash (0 mortgage)
    const retiredBuyer: LifeSimState = {
      ...adult,
      age: 65,
      year: 2024,
      career: 'retired',
      careerTitle: '은퇴',
      housing: 'jeonse',
      currentRegion: 'rural_town',
      cashMan: 65000,
      annualIncomeMan: 0,
      annualPensionMan: 1200,
      otherDebtMan: 0,
    };
    const afterRetiredBuy = performHubAction(retiredBuyer, 'assets_buy_home');
    expect(afterRetiredBuy.housing).toBe('owner');
    expect(afterRetiredBuy.mortgageDebtMan).toBe(0);
    expect(afterRetiredBuy.homeValueMan).toBeGreaterThan(0);

    // 5. assets_pension_plan blocks 0-cash free farming & caps at HUB_PENSION_CAP_MAN
    const brokePension = getAvailableHubActions({ ...adult, age: 40, year: 2023, cashMan: 50 }, 'assets')
      .find((a) => a.id === 'assets_pension_plan');
    expect(brokePension?.disabled).toBe(true);
    const cappedPension = getAvailableHubActions(
      { ...adult, age: 40, year: 2023, cashMan: 5000, annualPensionMan: HUB_PENSION_CAP_MAN },
      'assets',
    ).find((a) => a.id === 'assets_pension_plan');
    expect(cappedPension?.disabled).toBe(true);

    // 6. assets_repay_debt with cashMan=0 and usStockMan=6000 repays from investments honestly
    const stockDebtState: LifeSimState = {
      ...adult,
      age: 32,
      year: 2015,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 6000,
      highRiskMan: 0,
      otherDebtMan: 3000,
    };
    const repayView = getAvailableHubActions(stockDebtState, 'assets').find(
      (a) => a.id === 'assets_repay_debt',
    )!;
    expect(repayView.disabled).toBeFalsy();
    expect(repayView.subtitle).toContain('보유 자산');
    const afterStockRepay = performHubAction(stockDebtState, 'assets_repay_debt');
    expect(afterStockRepay.otherDebtMan).toBeLessThan(stockDebtState.otherDebtMan - 1000);
    expect(afterStockRepay.usStockMan).toBeLessThan(6000);

    // 7. assets_move_rural sells owned home cleanly and leaves parents' house to monthly_rent
    const gangnamOwner: LifeSimState = {
      ...adult,
      age: 48,
      year: 2031,
      currentRegion: 'seoul_gangnam',
      housing: 'owner',
      homeValueMan: 90000,
      mortgageDebtMan: 20000,
      cashMan: 2000,
    };
    const afterRuralMove = performHubAction(gangnamOwner, 'assets_move_rural');
    expect(afterRuralMove.currentRegion).toBe('rural_town');
    expect(afterRuralMove.housing).toBe('jeonse');
    expect(afterRuralMove.homeValueMan).toBe(0);
    expect(afterRuralMove.mortgageDebtMan).toBe(0);
    expect(afterRuralMove.cashMan).toBeGreaterThan(60000);

    const seoulParentsMover: LifeSimState = {
      ...adult,
      age: 46,
      year: 2029,
      currentRegion: 'seoul_other',
      housing: 'parents',
    };
    const afterParentsRural = performHubAction(seoulParentsMover, 'assets_move_rural');
    expect(afterParentsRural.housing).toBe('monthly_rent');

    // 8. Result Beat distinguishes returning to Hub (isSameYearChain=false) vs real same-year crisis chain
    const retire60Ev = ALL_LIFE_EVENTS.find((e) => e.id === 'life_60_retirement_crossroad')!;
    const at60: LifeSimState = {
      ...adult,
      age: 60,
      year: 2043,
      turnMode: 'event',
      currentEvent: retire60Ev,
    };
    const afterContinue60 = resolveYearlyChoice(at60, 'continue_calm_pension');
    const beat60 = buildResultBeatIfMajor(at60, afterContinue60);
    expect(beat60).not.toBeNull();
    expect(beat60!.isSameYearChain).toBe(false);

    // 9. Surviving a childhood mortality crisis preserves childhoodScenesDone (does not skip Scene 2)
    const childCrisisEv = ALL_LIFE_EVENTS.find((e) => e.isMortalityCrisis && e.minAge <= 10)!;
    const childCrisisState: LifeSimState = {
      ...init,
      age: 5,
      year: init.profile.birthYear + 5,
      turnMode: 'event',
      childhoodScenesDone: 1,
      currentEvent: childCrisisEv,
    };
    const survivableChoice =
      getVisibleChoices(childCrisisEv, childCrisisState, childCrisisState.currentMarket).find(
        (c) => {
          const eff = typeof c.effect === 'function' ? c.effect(childCrisisState, childCrisisState.currentMarket, { forceOutcome: 'success' }) : c.effect;
          return !eff.triggerPassing;
        },
      ) ?? getVisibleChoices(childCrisisEv, childCrisisState, childCrisisState.currentMarket)[0]!;
    const afterChildCrisis = resolveYearlyChoice(childCrisisState, survivableChoice.id);
    if (afterChildCrisis.phase === 'playing') {
      expect(afterChildCrisis.childhoodScenesDone).toBe(1);
      expect(afterChildCrisis.age).toBeLessThanOrEqual(12);
    }

    // 10. Parent events do not trigger once both parents have passed away
    const noParentsState: LifeSimState = {
      ...adult,
      age: 50,
      year: 2033,
      relationships: adult.relationships.map((m) =>
        m.id === 'mother' || m.id === 'father' ? { ...m, status: 'passed' } : m,
      ),
    };
    const inheritEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_49_inheritance_talk')!;
    const hospitalEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_34_parents_hospital_bill')!;
    expect(inheritEv.condition?.(noParentsState, noParentsState.currentMarket)).toBe(false);
    expect(hospitalEv.condition?.(noParentsState, noParentsState.currentMarket)).toBe(false);
  });

  it('받침 유무 인물명·직함 한국어 조사 교정과 감사기 적발을 보장한다', () => {
    // Negative assertions: audit detectors must catch every known particle bug
    expect(detectNamedEntityParticleMismatch('지혜 씨과 즐거운 시간을 보냈습니다.', ['지혜 씨'])).not.toBeNull();
    expect(detectNamedEntityParticleMismatch('단짝 지연와 만남', ['지연'])).not.toBeNull();
    expect(detectNamedEntityParticleMismatch('윤 팀장와 일터 고민을 나누며', ['윤 팀장'])).not.toBeNull();
    expect(detectNamedEntityParticleMismatch('자녀 서현를 맞이하며', ['서현'])).not.toBeNull();
    expect(detectNamedEntityParticleMismatch('자녀 서현와 주말 나들이하며 대화하기', ['서현'])).not.toBeNull();
    expect(detectKoreanParticleRoMismatch('월급 울타리를 벗어나 독립 가게 사장로 내 이름의 일을 시작했습니다.')).not.toBeNull();

    // Positive assertions: valid particles pass cleanly
    expect(detectNamedEntityParticleMismatch('지혜 씨와 즐거운 시간을 보냈습니다.', ['지혜 씨'])).toBeNull();
    expect(detectNamedEntityParticleMismatch('단짝 지연과 만남', ['지연'])).toBeNull();
    expect(detectNamedEntityParticleMismatch('윤 팀장과 일터 고민을 나누며', ['윤 팀장'])).toBeNull();
    expect(detectNamedEntityParticleMismatch('자녀 서현을 맞이하며', ['서현'])).toBeNull();
    expect(detectNamedEntityParticleMismatch('자녀 서현과 주말 나들이하며 대화하기', ['서현'])).toBeNull();
    expect(detectKoreanParticleRoMismatch('월급 울타리를 벗어나 독립 가게 사장으로 내 이름의 일을 시작했습니다.')).toBeNull();

    // Runtime verification on batchim & non-batchim hub states (including pre-1980 independent pivot)
    const init = startPlayingLife(createInitialLifeState(20260401));
    const { state: adult } = driveActiveRpgToAdultHub(init);
    const batchimState: LifeSimState = {
      ...adult,
      age: 34,
      year: 1972,
      career: 'conglomerate',
      careerTitle: '상사 과장',
      cashMan: 8000,
      flags: ['married'],
      relationships: adult.relationships.map((m) => ({
        ...m,
        status: 'active',
        closeness: 82,
        metAge: m.id === 'child' ? 30 : m.metAge,
        roleLabel: m.id === 'partner' ? '배우자' : m.roleLabel,
        name:
          m.id === 'friend'
            ? '지연'
            : m.id === 'mentor'
              ? '윤 팀장'
              : m.id === 'partner'
                ? '지혜 씨'
                : m.id === 'child'
                  ? '서현'
                  : m.name,
      })),
    };

    const views = getAvailableHubActions(batchimState);
    const careChildView = views.find((v) => v.id === 'rel_care_child')!;
    expect(careChildView.label).toBe('자녀 서현과 주말 나들이하며 대화하기');
    const datePartnerView = views.find((v) => v.id === 'rel_date_partner')!;
    expect(datePartnerView.label).toBe('지혜 씨와 저녁 식사하며 속마음 나누기');

    const friendRes = resolveHubAction(batchimState, 'rel_hangout_friend')!;
    expect(friendRes.feedTitle).toBe('단짝 지연과 만남');
    expect(friendRes.effect.outcomeText).toContain('단짝 지연과');

    const mentorRes = resolveHubAction(batchimState, 'rel_meet_mentor')!;
    expect(mentorRes.effect.outcomeText).toContain('윤 팀장과');

    const planChildRes = resolveHubAction(batchimState, 'rel_plan_child')!;
    expect(planChildRes.effect.rippleLabel).toContain('자녀 서현을');

    const careChildRes = resolveHubAction(batchimState, 'rel_care_child')!;
    expect(careChildRes.feedTitle).toBe('자녀 서현과 시간');
    expect(careChildRes.effect.outcomeText).toContain('자녀 서현과');

    const pivotPre1980 = resolveHubAction(batchimState, 'career_pivot_independent')!;
    expect(pivotPre1980.effect.outcomeText).toContain('독립 가게 사장으로');

    // Unmarried partner with no-batchim '지혜 씨'
    const unmarriedState: LifeSimState = {
      ...batchimState,
      age: 28,
      year: 2012,
      flags: [],
      relationships: batchimState.relationships.map((m) =>
        m.id === 'partner' ? { ...m, roleLabel: '연인', name: '지혜 씨', closeness: 78 } : m,
      ),
    };
    const dateUnmarried = resolveHubAction(unmarriedState, 'rel_date_partner')!;
    expect(dateUnmarried.effect.outcomeText).toContain('지혜 씨와');
    expect(dateUnmarried.effect.outcomeText).not.toContain('지혜 씨과');

    const proposeUnmarried = resolveHubAction(unmarriedState, 'rel_propose_marriage', () => true)!;
    expect(proposeUnmarried.effect.outcomeText).toContain('지혜 씨와');
    expect(proposeUnmarried.effect.outcomeText).not.toContain('지혜 씨과');

    // events-life.ts dynamic partner descriptions agree with both batchim & non-batchim live partner names
    const marriageEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_29_marriage_decision')!;
    const divorceEv = ALL_LIFE_EVENTS.find((e) => e.id === 'life_40_midlife_divorce_crossroad')!;
    const batchimPartnerState: LifeSimState = {
      ...batchimState,
      age: 38,
      year: 2021,
      relationships: batchimState.relationships.map((m) =>
        m.id === 'partner' ? { ...m, status: 'active', name: '수현' } : m,
      ),
    };
    const marriageDescBatchim = resolveEventDescription(
      marriageEv,
      batchimPartnerState,
      batchimPartnerState.currentMarket,
    );
    expect(marriageDescBatchim).toContain('수현과');
    expect(detectNamedEntityParticleMismatch(marriageDescBatchim, ['수현'])).toBeNull();
    const divorceDescBatchim = resolveEventDescription(
      divorceEv,
      batchimPartnerState,
      batchimPartnerState.currentMarket,
    );
    expect(divorceDescBatchim).toContain('수현과');
    expect(detectNamedEntityParticleMismatch(divorceDescBatchim, ['수현'])).toBeNull();

    // Parent passing feed headline uses correct particle ('어머니와', '아버지와')
    let sawParentPassFeed = false;
    for (let probeSeed = 1; probeSeed <= 200; probeSeed += 1) {
      const settled = settleRelationshipsOneYear({
        relationships: batchimState.relationships,
        age: 68,
        year: 2040,
        flags: batchimState.flags,
        rngState: probeSeed * 997,
      });
      for (const entry of settled.feedEntries) {
        expect(detectNamedEntityParticleMismatch(entry.title, ['어머니', '아버지'])).toBeNull();
        expect(detectNamedEntityParticleMismatch(entry.text, ['어머니', '아버지'])).toBeNull();
        if (entry.title.includes('이별')) {
          sawParentPassFeed = true;
        }
      }
      if (sawParentPassFeed) break;
    }
    expect(sawParentPassFeed).toBe(true);
  });

  it('유년기 2·3장면이 다양한 연령과 사건으로 분산되고, 최근 오프닝 기록이 localStorage·폴백 계층에서 영속 유지된다', () => {
    const scene2Ages = new Set<number>();
    const scene2Events = new Set<string>();
    const scene3Ages = new Set<number>();
    const scene3Events = new Set<string>();
    let sawFirstStockDropSequel = false;

    for (let i = 1; i <= 60; i += 1) {
      let st = startPlayingLife(createInitialLifeState(i * 2654435761 + 91));
      // Scene 1 (age 0)
      const c1 = getVisibleChoices(st.currentEvent!, st, st.currentMarket)[0]!;
      st = resolveYearlyChoice(st, c1.id);
      if (st.phase !== 'playing' || !st.currentEvent || st.turnMode !== 'childhood_scene') continue;

      // Scene 2
      scene2Ages.add(st.age);
      scene2Events.add(st.currentEvent.id);
      const c2 =
        st.currentEvent.id === 'youth_10_new_year_money'
          ? 'buy_first_stock'
          : getVisibleChoices(st.currentEvent, st, st.currentMarket)[i % 3]!.id;
      st = resolveYearlyChoice(st, c2);
      if (st.phase !== 'playing' || !st.currentEvent || st.turnMode !== 'childhood_scene') continue;

      // Scene 3
      scene3Ages.add(st.age);
      scene3Events.add(st.currentEvent.id);
      if (st.currentEvent.id === 'youth_11_first_stock_drop') {
        sawFirstStockDropSequel = true;
      }
      const c3 = getVisibleChoices(st.currentEvent, st, st.currentMarket)[0]!.id;
      st = resolveYearlyChoice(st, c3);
      if (st.phase === 'playing') {
        expect(st.age).toBe(20);
        expect(st.turnMode).toBe('hub');
      }
    }

    expect(scene2Ages.size).toBeGreaterThanOrEqual(7);
    expect(scene2Events.size).toBeGreaterThanOrEqual(10);
    expect(scene3Ages.size).toBeGreaterThanOrEqual(5);
    expect(scene3Events.size).toBeGreaterThanOrEqual(10);
    expect(sawFirstStockDropSequel).toBe(true);

    // Recent openings storage: localStorage primary -> sessionStorage fallback -> memory fallback
    const makeMapStorage = () => {
      const store = new Map<string, string>();
      return {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      };
    };
    const throwingStorage = {
      getItem: () => {
        throw new Error('storage blocked');
      },
      setItem: () => {
        throw new Error('storage blocked');
      },
    };

    const primaryLocal = makeMapStorage();
    const emptySession = makeMapStorage();
    const memA: string[] = [];
    const sampleIds = Array.from({ length: 12 }, (_, idx) => `opening_0_sample_${idx}`);
    writeRecentOpeningIds(sampleIds, {
      primary: primaryLocal,
      fallback: emptySession,
      memoryFallback: memA,
    });
    expect(primaryLocal.getItem(RECENT_OPENINGS_STORAGE_KEY)).not.toBeNull();
    expect(emptySession.getItem(RECENT_OPENINGS_STORAGE_KEY)).toBeNull();
    const readFromLocal = readRecentOpeningIds({
      primary: primaryLocal,
      fallback: emptySession,
      memoryFallback: [],
    });
    expect(readFromLocal).toHaveLength(MAX_RECENT_OPENINGS);
    expect(readFromLocal[0]).toBe('opening_0_sample_0');

    // Primary throws -> seamlessly writes & reads via sessionStorage fallback
    const fallbackSession = makeMapStorage();
    const memB: string[] = [];
    writeRecentOpeningIds(['opening_0_a', 'opening_0_b'], {
      primary: throwingStorage,
      fallback: fallbackSession,
      memoryFallback: memB,
    });
    expect(
      readRecentOpeningIds({
        primary: throwingStorage,
        fallback: fallbackSession,
        memoryFallback: [],
      }),
    ).toEqual(['opening_0_a', 'opening_0_b']);

    // Both storages throw -> seamlessly survives in memory fallback
    const memC: string[] = [];
    writeRecentOpeningIds(['opening_0_mem_1', 'opening_0_mem_2'], {
      primary: throwingStorage,
      fallback: throwingStorage,
      memoryFallback: memC,
    });
    expect(
      readRecentOpeningIds({
        primary: throwingStorage,
        fallback: throwingStorage,
        memoryFallback: memC,
      }),
    ).toEqual(['opening_0_mem_1', 'opening_0_mem_2']);

    // Primary throws on setItem AFTER prior write -> clears stale primary so read returns fresh fallback
    const staleMap = new Map<string, string>([
      [RECENT_OPENINGS_STORAGE_KEY, JSON.stringify(['opening_0_stale'])],
    ]);
    const quotaPrimary = {
      getItem: (k: string) => staleMap.get(k) ?? null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: (k: string) => {
        staleMap.delete(k);
      },
    };
    const freshFallback = makeMapStorage();
    writeRecentOpeningIds(['opening_0_fresh_1', 'opening_0_fresh_2'], {
      primary: quotaPrimary,
      fallback: freshFallback,
      memoryFallback: [],
    });
    expect(
      readRecentOpeningIds({
        primary: quotaPrimary,
        fallback: freshFallback,
        memoryFallback: [],
      }),
    ).toEqual(['opening_0_fresh_1', 'opening_0_fresh_2']);

    // Legacy sessionStorage entries migrate opportunistically into empty localStorage primary on read
    const emptyLocalPrimary = makeMapStorage();
    const legacySession = makeMapStorage();
    legacySession.setItem(
      RECENT_OPENINGS_STORAGE_KEY,
      JSON.stringify(['opening_0_legacy_a', 'opening_0_legacy_b']),
    );
    expect(
      readRecentOpeningIds({
        primary: emptyLocalPrimary,
        fallback: legacySession,
        memoryFallback: [],
      }),
    ).toEqual(['opening_0_legacy_a', 'opening_0_legacy_b']);
    expect(emptyLocalPrimary.getItem(RECENT_OPENINGS_STORAGE_KEY)).toBe(
      JSON.stringify(['opening_0_legacy_a', 'opening_0_legacy_b']),
    );
  });

  it('사이드바 빠른 주택 매매(quickBuyHome/quickSellHome)가 생애 피드·연대기·순자산 차트·복식부기 장부를 완벽히 동기화한다', () => {
    const init = startPlayingLife(createInitialLifeState(20260401));
    const { state: adult } = driveActiveRpgToAdultHub(init);
    const richAdult: LifeSimState = {
      ...adult,
      age: 34,
      year: 2017,
      career: 'conglomerate',
      annualIncomeMan: 9500,
      cashMan: 45000,
      krStockMan: 10000,
      usStockMan: 10000,
      highRiskMan: 0,
      housing: 'jeonse',
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      lastStatDeltas: { career: 4, literacy: -2, happiness: 3, health: 1 },
    };

    expect(canQuickBuyHome(richAdult).canBuy).toBe(true);
    const bought = quickBuyHome(richAdult);
    expect(bought.housing).toBe('owner');
    expect(bought.actionsRemaining).toBe(richAdult.actionsRemaining);
    expect(bought.turnCount).toBe(richAdult.turnCount);
    expect(bought.lastStatDeltas).toEqual({ career: 0, literacy: 0, happiness: 0, health: 0 });
    expect(bought.lifeFeed[0]?.title).toBe('내 집 마련');
    expect(bought.lifeFeed[0]?.text).toBe(bought.lastFeedback);
    expect(bought.chronicle[0]?.eventId).toBe('quick_buy_home');
    expect(bought.chronicle[0]?.isMilestone).toBe(true);
    const boughtLastPt = bought.netWorthHistory[bought.netWorthHistory.length - 1]!;
    expect(boughtLastPt.age).toBe(bought.age);
    expect(boughtLastPt.homeEquityMan).toBe(bought.homeValueMan - bought.mortgageDebtMan);
    expect(boughtLastPt.netWorthMan).toBe(computeNetWorthMan(bought));
    expect(auditTurnLedgerAndBeatConsistency(richAdult, bought, null)).toEqual([]);

    const sold = quickSellHome(bought);
    expect(sold.housing).toBe('jeonse');
    expect(sold.homeValueMan).toBe(0);
    expect(sold.mortgageDebtMan).toBe(0);
    expect(sold.actionsRemaining).toBe(bought.actionsRemaining);
    expect(sold.turnCount).toBe(bought.turnCount);
    expect(sold.lastStatDeltas).toEqual({ career: 0, literacy: 0, happiness: 0, health: 0 });
    expect(sold.lifeFeed[0]?.title).toBe('주택 매도');
    expect(sold.lifeFeed[0]?.text).toBe(sold.lastFeedback);
    expect(sold.chronicle[0]?.eventId).toBe('quick_sell_home');
    expect(sold.chronicle[0]?.choiceNetWorthDeltaMan).toBeLessThan(0);
    const soldLastPt = sold.netWorthHistory[sold.netWorthHistory.length - 1]!;
    expect(soldLastPt.age).toBe(sold.age);
    expect(soldLastPt.homeEquityMan).toBe(0);
    expect(soldLastPt.netWorthMan).toBe(computeNetWorthMan(sold));
    expect(auditTurnLedgerAndBeatConsistency(bought, sold, null)).toEqual([]);

    // Same-age repeat buy -> sell -> buy keeps chronicle, feed, ledger, and single current-age chart point consistent
    const rebought = quickBuyHome(sold);
    expect(rebought.housing).toBe('owner');
    expect(rebought.chronicle[0]?.eventId).toBe('quick_buy_home');
    expect(rebought.lifeFeed[0]?.id).not.toBe(bought.lifeFeed[0]?.id);
    expect(
      rebought.netWorthHistory.filter((pt) => pt.age === rebought.age).length,
    ).toBe(1);
    expect(auditTurnLedgerAndBeatConsistency(sold, rebought, null)).toEqual([]);
    expect(auditCumulativeLedgerConsistency([rebought])).toEqual([]);

    // Debt-free home sale must NEVER falsely claim a loan was paid off (both quickSellHome & Hub assets_sell_home)
    const debtFreeOwner: LifeSimState = {
      ...richAdult,
      housing: 'owner',
      homeValueMan: 40000,
      mortgageDebtMan: 0,
      otherDebtMan: 0,
      cashMan: 5000,
    };
    const soldDebtFree = quickSellHome(debtFreeOwner);
    expect(soldDebtFree.lastFeedback).not.toContain('대출');
    expect(
      detectOutcomeContextMismatch(
        soldDebtFree.lastFeedback!,
        { sellHome: true, setHousing: 'jeonse' },
        debtFreeOwner,
      ),
    ).toBeNull();
    const hubDebtFreeRes = resolveHubAction(debtFreeOwner, 'assets_sell_home')!;
    expect(hubDebtFreeRes.effect.outcomeText).not.toContain('대출');
    expect(
      detectOutcomeContextMismatch(hubDebtFreeRes.effect.outcomeText!, hubDebtFreeRes.effect, debtFreeOwner),
    ).toBeNull();

    // Underwater home sale (sale proceeds < mortgage) must truthfully report shortfall debt and negative tone
    const underwaterOwner: LifeSimState = {
      ...richAdult,
      housing: 'owner',
      homeValueMan: 20000,
      mortgageDebtMan: 25000,
      otherDebtMan: 0,
      cashMan: 500,
    };
    const soldUnderwater = quickSellHome(underwaterOwner);
    expect(soldUnderwater.cashMan).toBe(500);
    expect(soldUnderwater.otherDebtMan).toBe(5600);
    expect(soldUnderwater.lifeFeed[0]?.tone).toBe('negative');
    expect(soldUnderwater.lastFeedback).toContain('차액');
    expect(soldUnderwater.lastFeedback).not.toContain('현금으로 전환');
    expect(
      detectOutcomeContextMismatch(
        soldUnderwater.lastFeedback!,
        { sellHome: true, setHousing: 'jeonse' },
        underwaterOwner,
      ),
    ).toBeNull();
    const hubUnderwaterRes = resolveHubAction(underwaterOwner, 'assets_sell_home')!;
    expect(hubUnderwaterRes.feedTone).toBe('negative');
    expect(hubUnderwaterRes.effect.outcomeText).toContain('차액');
    expect(hubUnderwaterRes.effect.outcomeText).not.toContain('유동 자금을');
    expect(
      detectOutcomeContextMismatch(
        hubUnderwaterRes.effect.outcomeText!,
        hubUnderwaterRes.effect,
        underwaterOwner,
      ),
    ).toBeNull();
  });

  it('Cycle 12 메타 감사(36종 허브 도달성·무현금 바이오 복식부기·깡통 이사 정직성)를 보장한다', () => {
    expect(HUB_ACTION_CATALOG_IDS.length).toBe(36);
    expect(auditHubActionsQuality()).toEqual([]);

    const base = startPlayingLife(createInitialLifeState(20261212));
    const bioZeroCash: LifeSimState = {
      ...base,
      turnMode: 'hub',
      actionsRemaining: ACTIONS_PER_PERIOD,
      age: 62,
      year: 2070,
      career: 'retired',
      careerTitle: '은퇴',
      housing: 'jeonse',
      currentRegion: 'seoul_other',
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 5000,
      highRiskMan: 0,
      otherDebtMan: 0,
      annualIncomeMan: 0,
      annualPensionMan: 1200,
    };
    const afterBio = performHubAction(bioZeroCash, 'growth_bio_clinic');
    expect(afterBio.bioAugmentLevel).toBe(bioZeroCash.bioAugmentLevel + 1);
    expect(afterBio.otherDebtMan).toBe(0);
    expect(afterBio.cashMan).toBeGreaterThanOrEqual(0);
    expect(afterBio.usStockMan).toBeLessThan(5000);

    const underwaterRuralMover: LifeSimState = {
      ...base,
      turnMode: 'hub',
      actionsRemaining: ACTIONS_PER_PERIOD,
      age: 48,
      year: 2032,
      career: 'sme_office',
      careerTitle: '중견기업 차장',
      housing: 'owner',
      currentRegion: 'seoul_other',
      homeValueMan: 20000,
      mortgageDebtMan: 25000,
      otherDebtMan: 0,
      cashMan: 600,
    };
    const ruralRes = resolveHubAction(underwaterRuralMover, 'assets_move_rural')!;
    expect(ruralRes.effect.outcomeText).toContain('차액');
    expect(ruralRes.effect.outcomeText).toContain('부채');
    expect(ruralRes.effect.outcomeText).not.toContain('유동 자금을 확보');

    const underwaterSeoulMover: LifeSimState = {
      ...underwaterRuralMover,
      age: 34,
      currentRegion: 'regional_metro',
    };
    const seoulRes = resolveHubAction(underwaterSeoulMover, 'assets_move_seoul')!;
    expect(seoulRes.effect.outcomeText).toContain('차액');
    expect(seoulRes.effect.outcomeText).toContain('부채');
  });

  it('자산 증식 vs 파산 개편: 1회 벼랑 끝 승부 후 재추락 파산 엔딩, 최대 3지선다+리스크 태그, 3페르소나 100시드 템포·파산·10억 게이트를 검증한다', () => {
    // 1. 1-time cliff survival (-5,000만) -> declare bankruptcy ends immediately; surviving once then re-breaching triggers immediate bankruptcy
    const base = startPlayingLife(createInitialLifeState(20261223));
    const dangerHub: LifeSimState = {
      ...base,
      turnMode: 'hub',
      currentEvent: null,
      actionsRemaining: ACTIONS_PER_PERIOD,
      age: 34,
      year: 2020,
      career: 'sme_office',
      careerTitle: '중견기업 대리',
      housing: 'monthly_rent',
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      homeValueMan: 0,
      mortgageDebtMan: 0,
      otherDebtMan: 6000,
      annualIncomeMan: 3400,
      annualLivingCostMan: 3400,
      stats: { career: 55, literacy: 55, happiness: 55, health: 75 },
    };
    const cliffState = advanceLifeYears(dangerHub, 1);
    expect(cliffState.phase).toBe('playing');
    expect(cliffState.currentEvent?.id).toBe('crisis_bankruptcy_rehab');
    const cliffChoices = getVisibleChoices(cliffState.currentEvent!, cliffState, cliffState.currentMarket);
    expect(cliffChoices).toHaveLength(3);
    for (const ch of cliffChoices) {
      const tag = deriveChoiceRiskTag(cliffState.currentEvent!, ch, cliffState, cliffState.currentMarket);
      expect(tag.label.length).toBeGreaterThan(0);
      expect(tag.label).not.toMatch(DECORATIVE_PUNCTUATION);
      expect(tag.label).not.toMatch(/\d/);
    }

    // Choosing declare bankruptcy ends immediately with endReason='bankruptcy'
    const declared = resolveYearlyChoice(cliffState, 'rehab_declare_bankruptcy');
    expect(declared.phase).toBe('ended');
    expect(declared.endReason).toBe('bankruptcy');
    expect(declared.result?.endReason).toBe('bankruptcy');
    expect(declared.result?.ending.id).toBe('margin_night_bankrupt');
    expect(declared.result?.openEnding.lifeAxis).toBe('crisis_survivor');
    expect(auditOpenEndingConsistency([declared])).toEqual([]);

    // Surviving cliff once returns to Hub, and re-breaching -5,000만 triggers real bankruptcy with no 2nd rehab
    const survived = resolveYearlyChoice(cliffState, 'rehab_court_restructure');
    expect(survived.phase).toBe('playing');
    expect(survived.turnMode).toBe('hub');
    expect(computeNetWorthMan(survived)).toBeGreaterThan(-5000);
    const reBreached = advanceLifeYears({ ...survived, cashMan: 0, otherDebtMan: 7000 }, 1);
    expect(reBreached.phase).toBe('ended');
    expect(reBreached.endReason).toBe('bankruptcy');
    expect(reBreached.result?.ending.id).toBe('margin_night_bankrupt');
    expect(reBreached.result?.openEnding.title).not.toContain('버텨 내며');

    // Underwater home & huge debt cliff survival must lift net worth above -5,000만 so next Hub click never instant-kills
    const underwaterCliff = advanceLifeYears(
      {
        ...dangerHub,
        housing: 'owner',
        homeValueMan: 32000,
        mortgageDebtMan: 38000,
        otherDebtMan: 0,
      },
      1,
    );
    expect(underwaterCliff.currentEvent?.id).toBe('crisis_bankruptcy_rehab');
    const afterUnderwaterCourt = resolveYearlyChoice(underwaterCliff, 'rehab_court_restructure');
    expect(afterUnderwaterCourt.phase).toBe('playing');
    expect(computeNetWorthMan(afterUnderwaterCourt)).toBeGreaterThan(-5000);
    const nextHubAfterUnderwater = performHubAction(afterUnderwaterCourt, 'career_work_hard');
    expect(nextHubAfterUnderwater.phase).toBe('playing');

    const hugeDebtCliff = advanceLifeYears({ ...dangerHub, otherDebtMan: 22000 }, 1);
    const afterHugeCourt = resolveYearlyChoice(hugeDebtCliff, 'rehab_court_restructure');
    expect(computeNetWorthMan(afterHugeCourt)).toBeGreaterThan(-5000);
    expect(performHubAction(afterHugeCourt, 'career_work_hard').phase).toBe('playing');

    let verifiedWonGambleSurvival = false;
    for (let s = 1; s <= 30; s += 1) {
      const b = startPlayingLife(createInitialLifeState(s * 1337));
      const cl = advanceLifeYears(
        {
          ...b,
          turnMode: 'hub',
          currentEvent: null,
          actionsRemaining: ACTIONS_PER_PERIOD,
          age: 35,
          year: 2022,
          career: 'sme_office',
          housing: 'monthly_rent',
          cashMan: 0,
          krStockMan: 0,
          usStockMan: 0,
          highRiskMan: 0,
          homeValueMan: 0,
          mortgageDebtMan: 0,
          otherDebtMan: 12000,
          annualIncomeMan: 4500,
          annualLivingCostMan: 3000,
          stats: { career: 80, literacy: 80, happiness: 60, health: 80 },
        },
        1,
      );
      if (cl.currentEvent?.id !== 'crisis_bankruptcy_rehab') continue;
      const g = resolveYearlyChoice(cl, 'rehab_austere_double_work');
      if (g.phase === 'playing') {
        expect(computeNetWorthMan(g)).toBeGreaterThan(-5000);
        expect(performHubAction(g, 'career_work_hard').phase).toBe('playing');
        verifiedWonGambleSurvival = true;
        break;
      }
    }
    expect(verifiedWonGambleSurvival).toBe(true);

    // Risk tag honesty across ALL events: zero '공격 투자' on non-equity expenses, no safe green tag on jeonse scam or fatal mortality choices
    for (const ev of ALL_LIFE_EVENTS) {
      const yr = Math.max(ev.minYear ?? 1965, Math.min(ev.maxYear ?? 2024, 2022));
      const ag = Math.max(ev.minAge, Math.min(ev.maxAge, 35));
      const mk = resolveMarketYear(yr, 'sideways', 42).market;
      const probeSt: LifeSimState = {
        ...dangerHub,
        age: ag,
        year: yr,
        career: ag < 20 ? 'student' : 'conglomerate',
        cashMan: 8000,
        krStockMan: 3000,
        usStockMan: 3000,
        highRiskMan: 500,
        homeValueMan: 35000,
        mortgageDebtMan: 15000,
        otherDebtMan: 3000,
        housing: 'owner',
        currentMarket: mk,
      };
      for (const ch of ev.choices) {
        const tag = deriveChoiceRiskTag(ev, ch, probeSt, mk);
        const eff = resolveChoiceEffect(ev.id, ch, probeSt, mk, { isPreview: true });
        expect(tag.label).not.toMatch(DECORATIVE_PUNCTUATION);
        expect(tag.label).not.toMatch(/\d/);
        if ((tag.label === '공격 투자' || tag.label === '과감한 투자') && !eff.startArcId) {
          expect(
            (eff.krStockDeltaMan ?? 0) + (eff.usStockDeltaMan ?? 0) + (eff.highRiskDeltaMan ?? 0),
            `${ev.id}:${ch.id}`,
          ).toBeGreaterThan(0);
        }
        if (ch.id === 'rush_deposit_scam_hit') {
          expect(tag.bucket).toBe('risky');
        }
        if (ev.isMortalityCrisis) {
          expect(['성장 선택', '지출 절감', '여유 경험']).not.toContain(tag.label);
        }
      }
    }

    // Bankruptcy narrative must never contradict itself with everyday-non-investor boilerplate or '버텨 내며'
    const bankruptEnding = composeOpenLifeEnding(
      {
        ...dangerHub,
        flags: ['bankruptcy_rehab_done', 'bankrupted'],
        investDepth: 10,
      },
      'bankruptcy',
    );
    expect(bankruptEnding.title).not.toContain('버텨 내며');
    expect(bankruptEnding.paragraphs[1]).not.toContain('복잡한 시세판보다');

    // 2. Strict spec 100-seed x 3-persona pacing (WITH ResultBeat clicks), hub share, bankruptcy/10억 & zero skipped crises/arcs
    const runBatch = (mode: 'balanced' | 'attack' | 'defense', count: number) => {
      const totalClicksArr: number[] = [];
      let totalBeats = 0;
      let totalHub = 0;
      let totalEv = 0;
      let bankruptCount = 0;
      let earlyBankruptCount = 0;
      let billionCount = 0;
      let seniorTurns = 0;
      let seniorRuns = 0;
      let maxChoices = 0;
      let badDecks = 0;
      let skippedEligibleCrisis = 0;
      let skippedArcs = 0;

      for (let i = 1; i <= count; i += 1) {
        let s = startPlayingLife(createInitialLifeState(i * 9973 + 41));
        let clicks = 0;
        let beats = 0;
        let sSenior = 0;
        while (s.phase === 'playing' && clicks < 120) {
          if (s.age >= 60) sSenior += 1;
          const prev = s;
          if (s.turnMode === 'hub') {
            const deck = buildCuratedHubDeck(s);
            if (deck.primaryTiles.length !== 3 || deck.primaryTiles.some((t) => t.action.disabled)) {
              badDecks += 1;
            }
            const roleIdx = mode === 'attack' ? 0 : mode === 'defense' ? 2 : clicks % 3;
            const picked = deck.primaryTiles[roleIdx] ?? deck.primaryTiles[0]!;
            const afterAct = performHubAction(s, picked.action.id);
            clicks += 1;
            totalHub += 1;
            s =
              afterAct.phase === 'playing' && afterAct.turnMode === 'hub'
                ? advanceLifeYears(afterAct, getDefaultTimeStepYears(afterAct.age))
                : afterAct;
          } else if (s.currentEvent) {
            const prevAge = s.age;
            const prevYear = s.year;
            const prevScheduled = s.scheduledEvents.map((x) => ({ ...x }));
            const choices = getVisibleChoices(s.currentEvent, s, s.currentMarket);
            if (choices.length > maxChoices) maxChoices = choices.length;
            const tagged = choices.map((c) => ({
              c,
              tag: deriveChoiceRiskTag(s.currentEvent!, c, s, s.currentMarket),
            }));
            let chosen = tagged[clicks % tagged.length]!.c;
            if (mode === 'attack') {
              chosen = (tagged.find((x) => x.tag.tone === 'risk') ?? tagged.find((x) => x.tag.tone === 'growth') ?? tagged[0])!.c;
            } else if (mode === 'defense') {
              chosen = (tagged.find((x) => x.tag.tone === 'defense') ?? tagged.find((x) => x.tag.tone === 'neutral') ?? tagged[0])!.c;
            }
            const next = resolveYearlyChoice(s, chosen.id);
            clicks += 1;
            if (prev.age >= 20) totalEv += 1;
            if (buildResultBeatIfMajor(prev, next)) beats += 1;
            if (prevAge >= 20 && next.phase === 'playing' && next.age > prevAge + 1) {
              for (const sch of prevScheduled) {
                if (
                  !next.seenEventIds.includes(sch.eventId) &&
                  sch.targetAge < next.age &&
                  sch.maxAge < next.age
                ) {
                  skippedArcs += 1;
                }
              }
              for (const cy of [1997, 2008, 2020]) {
                const ageAtCy = prevAge + (cy - prevYear);
                if (prevYear < cy && next.year > cy && ageAtCy >= 20 && ageAtCy <= 59) {
                  skippedEligibleCrisis += 1;
                }
              }
            }
            s = next;
          } else {
            break;
          }
        }
        totalBeats += beats;
        totalClicksArr.push(clicks + beats);
        if (s.endReason === 'bankruptcy') {
          bankruptCount += 1;
          if (s.age < 60) earlyBankruptCount += 1;
        }
        if ((s.result?.finalNetWorthMan ?? 0) >= 100_000) billionCount += 1;
        if (sSenior > 0) {
          seniorTurns += sSenior;
          seniorRuns += 1;
        }
      }
      totalClicksArr.sort((a, b) => a - b);
      const avgTotalClicks = totalClicksArr.reduce((a, b) => a + b, 0) / totalClicksArr.length;
      const p90TotalClicks = totalClicksArr[Math.floor(totalClicksArr.length * 0.9)]!;
      return {
        avgTotalClicks,
        p90TotalClicks,
        avgBeats: totalBeats / count,
        hubRatio: (totalHub / Math.max(1, totalHub + totalEv)) * 100,
        bankruptPct: (bankruptCount / count) * 100,
        earlyBankruptPct: (earlyBankruptCount / count) * 100,
        billionPct: (billionCount / count) * 100,
        avgSeniorTurns: seniorRuns > 0 ? seniorTurns / seniorRuns : 0,
        maxChoices,
        badDecks,
        skippedEligibleCrisis,
        skippedArcs,
      };
    };

    const balanced = runBatch('balanced', 100);
    expect(balanced.avgTotalClicks).toBeGreaterThanOrEqual(32);
    expect(balanced.avgTotalClicks).toBeLessThanOrEqual(38);
    expect(balanced.p90TotalClicks).toBeLessThanOrEqual(45);
    expect(balanced.avgBeats).toBeLessThanOrEqual(3.5);
    expect(balanced.hubRatio).toBeGreaterThanOrEqual(60);
    expect(balanced.hubRatio).toBeLessThanOrEqual(70);
    expect(balanced.maxChoices).toBeLessThanOrEqual(3);
    expect(balanced.badDecks).toBe(0);
    expect(balanced.skippedEligibleCrisis).toBe(0);
    expect(balanced.skippedArcs).toBe(0);

    const attack = runBatch('attack', 100);
    expect(attack.bankruptPct).toBeGreaterThanOrEqual(15);
    expect(attack.billionPct).toBeGreaterThanOrEqual(15);
    expect(attack.maxChoices).toBeLessThanOrEqual(3);
    expect(attack.badDecks).toBe(0);
    expect(attack.skippedEligibleCrisis).toBe(0);
    expect(attack.skippedArcs).toBe(0);

    const defense = runBatch('defense', 100);
    expect(defense.earlyBankruptPct).toBeLessThanOrEqual(5);
    expect(defense.avgSeniorTurns).toBeLessThanOrEqual(5);
    expect(defense.maxChoices).toBeLessThanOrEqual(3);
    expect(defense.badDecks).toBe(0);
    expect(defense.skippedEligibleCrisis).toBe(0);
    expect(defense.skippedArcs).toBe(0);
  });
});
