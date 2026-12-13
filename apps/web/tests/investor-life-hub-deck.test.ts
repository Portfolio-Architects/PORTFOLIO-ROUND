import { describe, expect, it } from 'vitest';
import { computeAdjustedAllocation } from '../src/components/investor-life/investor-life-ui-helpers.js';
import { deriveDioramaSceneFromState } from '../src/lib/investor-life/avatar-diorama.js';
import {
  buildDioramaSvgTree,
  DIORAMA_LIGHT_PALETTE,
  DIORAMA_VIEWBOX,
  serializeSvgTreeToString,
} from '../src/lib/investor-life/diorama-svg-builder.js';
import {
  advanceLifeYears,
  createInitialLifeState,
  getAvailableHubActions,
  getVisibleChoices,
  performHubAction,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
} from '../src/lib/investor-life/engine.js';
import {
  buildCuratedHubDeck,
  decorateHubActionTile,
  reconcileFrozenHubDeck,
} from '../src/lib/investor-life/hub-deck.js';
import {
  auditTurnLedgerAndBeatConsistency,
  DECORATIVE_PUNCTUATION,
  HUB_ACTION_CATALOG_IDS,
} from '../src/lib/investor-life/quality-rules.js';
import {
  accumulateHabitFromHubAction,
  createEmptyHabitTraces,
  deriveStageReactionFromEventChoice,
  deriveStageReactionFromHubAction,
  deriveStageReactionFromPortfolioPreset,
  getHabitTotalCount,
} from '../src/lib/investor-life/stage-reaction.js';
import type { LifeSimState } from '../src/lib/investor-life/types.js';

function driveToAdultHub(seed = 20260401): LifeSimState {
  let state = startPlayingLife(createInitialLifeState(seed));
  for (let guard = 0; guard < 10 && state.phase === 'playing' && state.age < 20; guard += 1) {
    if (!state.currentEvent) break;
    const choices = getVisibleChoices(state.currentEvent, state, state.currentMarket);
    state = resolveYearlyChoice(state, choices[0]!.id);
  }
  return state;
}

describe('성인 허브 6타일 편성기(hub-deck), 시기 고정 스냅샷, 전 행동 스테이지 반응 & 부모님 이별 연대기 보존', () => {
  it('전 연령대(20세 학생, 28세 직장인, 34세 자가·부채, 56세 은퇴 준비, 65세 주택연금, 2060년 바이오)에서 비활성 항목을 제외하고 핵심 열린 기회를 우선 배치한다', () => {
    const adult20 = driveToAdultHub(20260401);
    expect(adult20.age).toBe(20);
    expect(adult20.turnMode).toBe('hub');

    const scenarios: Array<{
      name: string;
      state: LifeSimState;
      mustContain: string[];
      mustHighlight?: string[];
    }> = [
      {
        name: '20세 학생',
        state: adult20,
        mustContain: ['career_first_job', 'assets_move_independent'],
        mustHighlight: ['career_first_job'],
      },
      {
        name: '28세 미혼 직장인(결혼 가능·내 집 마련 가능)',
        state: {
          ...adult20,
          age: 28,
          year: 2011,
          career: 'conglomerate',
          careerTitle: '대기업 대리',
          housing: 'monthly_rent',
          currentRegion: 'rural_town',
          annualIncomeMan: 6200,
          cashMan: 32_000,
          stats: { career: 64, literacy: 60, happiness: 65, health: 70 },
          relationships: adult20.relationships.map((m) =>
            m.id === 'partner'
              ? { ...m, status: 'active', roleLabel: '연인', closeness: 76, lastInteractedAge: 27 }
              : m.id === 'mentor'
                ? { ...m, status: 'active', closeness: 62, lastInteractedAge: 25 }
                : m,
          ),
        },
        mustContain: ['assets_buy_home', 'rel_propose_marriage'],
        mustHighlight: ['assets_buy_home', 'rel_propose_marriage'],
      },
      {
        name: '34세 기혼 자가·고금리 부채·자녀 계획 가능',
        state: {
          ...adult20,
          age: 34,
          year: 2017,
          career: 'tech_it',
          careerTitle: 'IT 시니어',
          housing: 'owner',
          homeValueMan: 45_000,
          otherDebtMan: 2_500,
          cashMan: 4_000,
          annualIncomeMan: 7800,
          flags: ['married'],
          relationships: adult20.relationships.map((m) =>
            m.id === 'partner'
              ? { ...m, status: 'active', roleLabel: '배우자', closeness: 80, lastInteractedAge: 33 }
              : m,
          ),
        },
        mustContain: ['assets_repay_debt', 'rel_plan_child'],
        mustHighlight: ['assets_repay_debt', 'rel_plan_child'],
      },
      {
        name: '65세 은퇴 자가(주택연금 가능)',
        state: {
          ...adult20,
          age: 65,
          year: 2048,
          career: 'retired',
          careerTitle: '은퇴',
          housing: 'owner',
          homeValueMan: 65_000,
          cashMan: 15_000,
          annualIncomeMan: 0,
          annualPensionMan: 1200,
          reverseMortgageActive: false,
        },
        mustContain: ['assets_reverse_mortgage'],
        mustHighlight: ['assets_reverse_mortgage'],
      },
      {
        name: '2060년 바이오 클리닉 가능 시니어',
        state: {
          ...adult20,
          age: 62,
          year: 2060,
          career: 'retired',
          careerTitle: '은퇴',
          housing: 'jeonse',
          cashMan: 12_000,
          bioAugmentLevel: 0,
        },
        mustContain: ['growth_bio_clinic'],
        mustHighlight: ['growth_bio_clinic'],
      },
    ];

    for (const sc of scenarios) {
      const deck = buildCuratedHubDeck(sc.state);
      expect(deck.primaryTiles.length, sc.name).toBeGreaterThanOrEqual(4);
      expect(deck.primaryTiles.length, sc.name).toBeLessThanOrEqual(6);

      const primaryIds = deck.primaryTiles.map((t) => t.action.id);
      expect(new Set(primaryIds).size, `${sc.name} unique primary ids`).toBe(primaryIds.length);

      for (const tile of deck.primaryTiles) {
        expect(tile.action.disabled, `${sc.name}:${tile.action.id} must not be disabled`).toBeFalsy();
        expect(tile.shortTitle).not.toMatch(DECORATIVE_PUNCTUATION);
        expect(tile.shortSub).not.toMatch(DECORATIVE_PUNCTUATION);
        expect(tile.shortTag).not.toMatch(DECORATIVE_PUNCTUATION);
        expect(tile.categoryLabel).not.toMatch(DECORATIVE_PUNCTUATION);
      }

      for (const id of sc.mustContain) {
        expect(primaryIds, `${sc.name} should surface ${id}`).toContain(id);
      }
      for (const id of sc.mustHighlight ?? []) {
        const tile = deck.primaryTiles.find((t) => t.action.id === id);
        expect(tile?.highlighted, `${sc.name} should highlight ${id}`).toBe(true);
      }

      // Overflow actions never duplicate primary tiles or relation actions
      for (const over of deck.overflowActions) {
        expect(over.axis).not.toBe('relations');
        expect(primaryIds).not.toContain(over.id);
      }
    }
  });

  it('시기 고정 스냅샷(reconcileFrozenHubDeck)은 1번째 일회성 행동 실행 뒤에도 6칸 위치를 점프시키지 않고 제자리에 완료 표시한다', () => {
    const adult20 = driveToAdultHub(20260401);
    const initialDeck = buildCuratedHubDeck(adult20);
    const initialIds = initialDeck.primaryTiles.map((t) => t.action.id);
    expect(initialIds).toContain('career_first_job');

    // Execute one-time career_first_job -> disappears from fresh getAvailableHubActions
    const afterJob = performHubAction(adult20, 'career_first_job');
    expect(getAvailableHubActions(afterJob).some((a) => a.id === 'career_first_job')).toBe(false);

    const reconciled = reconcileFrozenHubDeck(initialDeck.primaryTiles, afterJob);
    expect(reconciled.primaryTiles.map((t) => t.action.id)).toEqual(initialIds);
    const jobTile = reconciled.primaryTiles.find((t) => t.action.id === 'career_first_job')!;
    expect(jobTile.action.alreadyUsed).toBe(true);
    expect(jobTile.shortTag).toBe('완료');
    expect(jobTile.highlighted).toBe(false);

    // Remaining non-used tiles keep their exact slot indices
    const indepIdxBefore = initialIds.indexOf('assets_move_independent');
    expect(reconciled.primaryTiles[indepIdxBefore]?.action.id).toBe('assets_move_independent');
    expect(reconciled.primaryTiles[indepIdxBefore]?.action.alreadyUsed).toBeFalsy();
  });

  it('시기별 순환과 소원 인연 가중치로 6종 인연(연인·자녀·친구·멘토·어머니·아버지)과 집중 투자 승부가 고르게 메인 6타일에 등장한다', () => {
    const adult20 = driveToAdultHub(20260401);
    const fullCastBase: LifeSimState = {
      ...adult20,
      career: 'conglomerate',
      careerTitle: '대기업 과장',
      housing: 'jeonse',
      cashMan: 6_000,
      annualIncomeMan: 6_500,
      flags: ['married', 'has_child'],
      relationships: adult20.relationships.map((m) => ({
        ...m,
        status: 'active',
        closeness: 62,
        metAge: m.id === 'child' ? 30 : 20,
        lastInteractedAge: 30,
      })),
    };

    const seenRelations = new Set<string>();
    let sawBoldBet = false;
    let sawStudyFinance = false;

    for (let step = 0; step < 30; step += 1) {
      const probeAge = 32 + step;
      const probeState: LifeSimState = {
        ...fullCastBase,
        age: probeAge,
        year: fullCastBase.profile.birthYear + probeAge,
        relationships: fullCastBase.relationships.map((m, idx) => ({
          ...m,
          // Stagger last interaction ages to simulate realistic play
          lastInteractedAge: probeAge - ((step + idx * 3) % 8),
        })),
      };
      const deck = buildCuratedHubDeck(probeState);
      for (const tile of deck.primaryTiles) {
        if (tile.action.id.startsWith('rel_')) seenRelations.add(tile.action.id);
        if (tile.action.id === 'growth_bold_bet') sawBoldBet = true;
        if (tile.action.id === 'growth_study_finance') sawStudyFinance = true;
      }
    }

    expect(seenRelations).toEqual(
      new Set([
        'rel_date_partner',
        'rel_care_child',
        'rel_hangout_friend',
        'rel_meet_mentor',
        'rel_care_mother',
        'rel_care_father',
      ]),
    );
    expect(sawBoldBet).toBe(true);
    expect(sawStudyFinance).toBe(true);
  });

  it('전체 34종 허브 행동 ID가 습관 버킷 누적, 유효한 스테이지 반응, 금지기호 0건, 깨짐 없는 SVG를 모두 만족한다', () => {
    const adult20 = driveToAdultHub(20260401);

    for (let idx = 0; idx < HUB_ACTION_CATALOG_IDS.length; idx += 1) {
      const actionId = HUB_ACTION_CATALOG_IDS[idx]!;
      const incremented = accumulateHabitFromHubAction(createEmptyHabitTraces(), actionId);
      expect(getHabitTotalCount(incremented), `${actionId} habit increment`).toBe(1);

      const probeNext: LifeSimState = {
        ...adult20,
        age: 35,
        year: 2018,
        turnCount: idx + 1,
        habitTraces: incremented,
      };
      const reaction = deriveStageReactionFromHubAction(adult20, probeNext, actionId, idx + 1);
      expect(reaction.activity, `${actionId} activity`).not.toBe('idle');
      expect(reaction.summaryTitle.length, `${actionId} summaryTitle`).toBeGreaterThan(0);
      expect(reaction.summaryDetail.length, `${actionId} summaryDetail`).toBeGreaterThan(0);
      expect(reaction.summaryTitle).not.toMatch(DECORATIVE_PUNCTUATION);
      expect(reaction.summaryDetail).not.toMatch(DECORATIVE_PUNCTUATION);

      const spec = deriveDioramaSceneFromState(probeNext, { isHub: true, reaction });
      const svg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_LIGHT_PALETTE, `act-${actionId}`),
      });
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');
      expect(svg).not.toContain('<text');
    }

    // Portfolio preset change produces finance_chart reaction cleanly
    const afterPreset = updatePortfolioAllocation(adult20, {
      cashPct: 15,
      krStockPct: 15,
      usStockPct: 65,
      highRiskPct: 5,
    });
    const presetReaction = deriveStageReactionFromPortfolioPreset(adult20, afterPreset, '미국 중심', 99);
    expect(presetReaction.activity).toBe('finance_chart');
    expect(presetReaction.bubbleIcon).toBe('chart');
    expect(presetReaction.summaryTitle).not.toMatch(DECORATIVE_PUNCTUATION);

    // Childhood -> age 20 adulthood transition emits celebrate reaction with 성인기 개막 summary
    let teen = startPlayingLife(createInitialLifeState(20260401));
    let prevBeforeAdult = teen;
    for (let s = 0; s < 5 && teen.age < 20 && teen.currentEvent; s += 1) {
      prevBeforeAdult = teen;
      const c = getVisibleChoices(teen.currentEvent, teen, teen.currentMarket)[0]!;
      teen = resolveYearlyChoice(teen, c.id);
    }
    expect(teen.age).toBe(20);
    expect(getHabitTotalCount(teen.habitTraces)).toBeGreaterThanOrEqual(1);
    const adultArrival = deriveStageReactionFromEventChoice(prevBeforeAdult, teen, 1);
    expect(adultArrival.summaryTitle).toBe('성인기 개막');
    expect(adultArrival.pose).toBe('celebrate');
  });

  it('advanceLifeYears에서 부모님 별세(rel_pass_*)가 발생하면 연대기(chronicle)에도 마일스톤으로 영구 보존되고 장부 정합성을 유지한다', () => {
    const adult20 = driveToAdultHub(20260401);
    let sawParentPassMilestone = false;

    for (let seedOffset = 0; seedOffset < 40 && !sawParentPassMilestone; seedOffset += 1) {
      const seniorProbe: LifeSimState = {
        ...adult20,
        age: 70,
        year: 2053,
        rngState: 9001 + seedOffset * 1337,
        stats: { career: 65, literacy: 65, happiness: 70, health: 88 },
        relationships: adult20.relationships.map((m) =>
          m.id === 'mother' || m.id === 'father'
            ? { ...m, status: 'active', closeness: 76 }
            : m,
        ),
      };
      const next = advanceLifeYears(seniorProbe, 5);
      expect(auditTurnLedgerAndBeatConsistency(seniorProbe, next, null)).toEqual([]);
      const passFeed = next.lifeFeed.find((f) => f.id.startsWith('rel_pass_'));
      if (passFeed) {
        const matchedChronicle = next.chronicle.find((c) => c.eventId === passFeed.id);
        expect(matchedChronicle).toBeDefined();
        expect(matchedChronicle?.isMilestone).toBe(true);
        expect(matchedChronicle?.choiceNetWorthDeltaMan).toBe(0);
        expect(matchedChronicle?.marketCompoundDeltaMan).toBe(0);
        expect(next.chronicle[0]?.eventId).toBe('time_advance');
        sawParentPassMilestone = true;
      }
    }

    expect(sawParentPassMilestone).toBe(true);
  });

  it('2번째 선택이 분기 이벤트(결혼 제안)를 열면 turnMode=event로 즉시 전환되고, 결정 후 성인 허브(actionsRemaining=2)로 복귀하며 지방 주택 타일 제목이 12자 이내로 간결하다', () => {
    const adult20 = driveToAdultHub(20260401);
    const proposeReady: LifeSimState = {
      ...adult20,
      age: 29,
      year: 2012,
      career: 'conglomerate',
      careerTitle: '대기업 대리',
      housing: 'monthly_rent',
      currentRegion: 'rural_town',
      cashMan: 30_000,
      annualIncomeMan: 6_000,
      actionsRemaining: 1,
      usedActionIdsThisPeriod: ['career_work_hard'],
      relationships: adult20.relationships.map((m) =>
        m.id === 'partner'
          ? { ...m, status: 'active', roleLabel: '연인', closeness: 78, lastInteractedAge: 28 }
          : m,
      ),
    };

    const deck = buildCuratedHubDeck(proposeReady);
    const buyHomeTile = deck.primaryTiles.find((t) => t.action.id === 'assets_buy_home');
    expect(buyHomeTile?.shortTitle).toBe('지방 내 집 마련');
    expect(buyHomeTile?.shortTitle.length).toBeLessThanOrEqual(10);

    const afterPropose = performHubAction(proposeReady, 'rel_propose_marriage');
    expect(afterPropose.phase).toBe('playing');
    expect(afterPropose.turnMode).toBe('event');
    expect(afterPropose.currentEvent).not.toBeNull();
    expect(afterPropose.actionsRemaining).toBe(0);

    const eventChoices = getVisibleChoices(
      afterPropose.currentEvent!,
      afterPropose,
      afterPropose.currentMarket,
    );
    const afterWeddingChoice = resolveYearlyChoice(afterPropose, eventChoices[0]!.id);
    expect(afterWeddingChoice.turnMode).toBe('hub');
    expect(afterWeddingChoice.actionsRemaining).toBe(2);
  });

  it('완료된 생체 연장(growth_bio_clinic) 타일이 다음 단계(2단계)로 변질되지 않고 원래 클릭한 단계(1단계)로 완료 유지된다', () => {
    const adult20 = driveToAdultHub(20260401);
    const bioState: LifeSimState = {
      ...adult20,
      age: 66,
      year: 2065,
      cashMan: 40_000,
      bioAugmentLevel: 0,
      actionsRemaining: 2,
      usedActionIdsThisPeriod: [],
    };
    const deckBefore = buildCuratedHubDeck(bioState);
    const bioBefore = deckBefore.primaryTiles.find((t) => t.action.id === 'growth_bio_clinic');
    expect(bioBefore?.shortTitle).toBe('생체 연장 1단계');

    const afterBio = performHubAction(bioState, 'growth_bio_clinic');
    expect(afterBio.bioAugmentLevel).toBe(1);

    const reconciled = reconcileFrozenHubDeck(deckBefore.primaryTiles, afterBio);
    const bioAfter = reconciled.primaryTiles.find((t) => t.action.id === 'growth_bio_clinic');
    expect(bioAfter?.shortTitle).toBe('생체 연장 1단계');
    expect(bioAfter?.shortTag).toBe('완료');
    expect(bioAfter?.highlighted).toBe(false);
    expect(bioAfter?.action.alreadyUsed).toBe(true);
  });

  it('stage-reaction 소득 요약은 1975년 이전과 비근로·창업·프리랜서·은퇴 직군에 연소득을, 현대 직장인에 연봉을 표기한다', () => {
    const adult20 = driveToAdultHub(20260401);
    const historicPrev: LifeSimState = {
      ...adult20,
      age: 26,
      year: 1962,
      career: 'sme_office',
      annualIncomeMan: 2_400,
    };
    const historicNext: LifeSimState = { ...historicPrev, annualIncomeMan: 2_900 };
    const historicRx = deriveStageReactionFromHubAction(
      historicPrev,
      historicNext,
      'career_negotiate_raise',
      1,
    );
    expect(historicRx.summaryDetail).toContain('연소득');
    expect(historicRx.summaryDetail).not.toContain('연봉');

    const founderPrev: LifeSimState = {
      ...adult20,
      age: 34,
      year: 2020,
      career: 'startup_founder',
      annualIncomeMan: 5_000,
    };
    const founderNext: LifeSimState = { ...founderPrev, annualIncomeMan: 6_200 };
    const founderRx = deriveStageReactionFromHubAction(
      founderPrev,
      founderNext,
      'career_negotiate_raise',
      2,
    );
    expect(founderRx.summaryDetail).toContain('연소득');
    expect(founderRx.summaryDetail).not.toContain('연봉');

    const salaryPrev: LifeSimState = {
      ...adult20,
      age: 34,
      year: 2020,
      career: 'conglomerate',
      annualIncomeMan: 6_000,
    };
    const salaryNext: LifeSimState = { ...salaryPrev, annualIncomeMan: 6_800 };
    const salaryRx = deriveStageReactionFromHubAction(
      salaryPrev,
      salaryNext,
      'career_negotiate_raise',
      3,
    );
    expect(salaryRx.summaryDetail).toContain('연봉');
  });

  it('computeAdjustedAllocation은 4개 자산 비중을 [0, 100] 범위와 합계 100으로 유지하고 경계값에서는 null을 반환한다', () => {
    const base = { cashPct: 30, krStockPct: 20, usStockPct: 40, highRiskPct: 10 };
    const up = computeAdjustedAllocation(base, 'usStockPct', 15);
    expect(up).not.toBeNull();
    expect(up!.usStockPct).toBe(55);
    expect(up!.cashPct + up!.krStockPct + up!.usStockPct + up!.highRiskPct).toBe(100);

    const down = computeAdjustedAllocation(base, 'highRiskPct', -10);
    expect(down).not.toBeNull();
    expect(down!.highRiskPct).toBe(0);
    expect(down!.cashPct + down!.krStockPct + down!.usStockPct + down!.highRiskPct).toBe(100);

    expect(computeAdjustedAllocation({ cashPct: 0, krStockPct: 0, usStockPct: 100, highRiskPct: 0 }, 'usStockPct', 10)).toBeNull();
    expect(computeAdjustedAllocation({ cashPct: 0, krStockPct: 0, usStockPct: 100, highRiskPct: 0 }, 'cashPct', -5)).toBeNull();
  });

  it('실행 후 잔액이 임계치 아래로 내려가도 완료된 타일과 더 보기 목록에 잔액 부족 사유나 다음 단계(2단계)가 섞이지 않는다', () => {
    const adult20 = driveToAdultHub(20260401);
    const bioTight: LifeSimState = {
      ...adult20,
      age: 66,
      year: 2065,
      cashMan: 4_000,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      bioAugmentLevel: 0,
      actionsRemaining: 2,
      usedActionIdsThisPeriod: [],
    };
    const deckBefore = buildCuratedHubDeck(bioTight);
    const afterBio = performHubAction(bioTight, 'growth_bio_clinic');
    expect(afterBio.cashMan).toBe(1_600);
    expect(afterBio.bioAugmentLevel).toBe(1);

    const reconciledBio = reconcileFrozenHubDeck(deckBefore.primaryTiles, afterBio);
    const bioTileAfter = reconciledBio.primaryTiles.find((t) => t.action.id === 'growth_bio_clinic');
    expect(bioTileAfter?.shortTitle).toBe('생체 연장 1단계');
    expect(bioTileAfter?.shortTag).toBe('완료');
    expect(bioTileAfter?.action.alreadyUsed).toBe(true);
    expect(bioTileAfter?.action.disabled).toBe(false);
    expect(bioTileAfter?.action.disabledReason).toBeUndefined();

    const bioViewAfter = getAvailableHubActions(afterBio).find((a) => a.id === 'growth_bio_clinic');
    expect(bioViewAfter?.label).toBe('생체 연장 클리닉 1단계 상담받기');
    expect(bioViewAfter?.alreadyUsed).toBe(true);
    expect(bioViewAfter?.disabled).toBe(false);
    expect(bioViewAfter?.disabledReason).toBeUndefined();

    // Pension plan executed right at cash boundary (200 -> 50 < 150) stays completed, not disabled
    const pensionTight: LifeSimState = {
      ...adult20,
      age: 35,
      year: 2018,
      cashMan: 200,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      annualPensionMan: 0,
      actionsRemaining: 2,
      usedActionIdsThisPeriod: [],
    };
    const afterPen = performHubAction(pensionTight, 'assets_pension_plan');
    expect(afterPen.cashMan).toBeLessThan(150);
    const penViewAfter = getAvailableHubActions(afterPen).find((a) => a.id === 'assets_pension_plan');
    expect(penViewAfter?.alreadyUsed).toBe(true);
    expect(penViewAfter?.disabled).toBe(false);
    expect(penViewAfter?.disabledReason).toBeUndefined();
  });

  it('허브 타일과 행동 목록은 1960년 이전 데이트, 1975년 이전 연봉·멘토·커리어·성과급, 1988년 이전 연금 시대착오를 노출하지 않는다', () => {
    const adult20 = driveToAdultHub(20260401);
    const probes: LifeSimState[] = [
      { ...adult20, age: 22, year: 1950, career: 'student' },
      {
        ...adult20,
        age: 34,
        year: 1950,
        career: 'sme_office',
        careerTitle: '상사 대리',
        cashMan: 5_000,
        relationships: adult20.relationships.map((m) => ({
          ...m,
          status: 'active',
          closeness: 76,
        })),
      },
      {
        ...adult20,
        age: 38,
        year: 1972,
        career: 'conglomerate',
        careerTitle: '상사 과장',
        cashMan: 5_000,
        annualPensionMan: 0,
      },
    ];
    for (const st of probes) {
      const views = getAvailableHubActions(st);
      for (const view of views) {
        const tile = decorateHubActionTile(view, st);
        const texts = [view.label, view.subtitle, tile.shortTitle, tile.shortSub, tile.shortTag];
        for (const text of texts) {
          if (st.year < 1960) expect(text, `${st.year}:${view.id}`).not.toMatch(/데이트/);
          if (st.year < 1975) expect(text, `${st.year}:${view.id}`).not.toMatch(/연봉|멘토|커리어|성과급/);
          if (st.year < 1988) expect(text, `${st.year}:${view.id}`).not.toMatch(/연금/);
        }
      }
    }
  });
});
