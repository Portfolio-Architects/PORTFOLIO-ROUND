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
  deriveHubAutoAllocationShift,
  getAvailableHubActions,
  getHubActionRole,
  getVisibleChoices,
  performHubAction,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
} from '../src/lib/investor-life/engine.js';
import { resolveHubAction } from '../src/lib/investor-life/hub-actions.js';
import {
  buildCuratedHubDeck,
  buildHubMarketPulseLine,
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
        mustContain: ['career_first_job'],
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
        mustContain: ['assets_repay_debt'],
        mustHighlight: ['assets_repay_debt'],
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
      expect(deck.primaryTiles.length, sc.name).toBe(3);
      expect(deck.primaryTiles.map((t) => t.role), sc.name).toEqual(['attack', 'steady', 'defense']);

      const primaryIds = deck.primaryTiles.map((t) => t.action.id);
      expect(new Set(primaryIds).size, `${sc.name} unique primary ids`).toBe(primaryIds.length);

      for (const tile of deck.primaryTiles) {
        expect(tile.action.disabled, `${sc.name}:${tile.action.id} must not be disabled`).toBeFalsy();
        expect(tile.shortTitle).not.toMatch(DECORATIVE_PUNCTUATION);
        expect(tile.shortSub).not.toMatch(DECORATIVE_PUNCTUATION);
        expect(tile.shortTag).not.toMatch(DECORATIVE_PUNCTUATION);
        expect(tile.riskHint).not.toMatch(DECORATIVE_PUNCTUATION);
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

    // Remaining non-used cards keep their exact slot indices
    for (let idx = 0; idx < initialIds.length; idx += 1) {
      const id = initialIds[idx]!;
      if (id === 'career_first_job') continue;
      expect(reconciled.primaryTiles[idx]?.action.id).toBe(id);
      expect(reconciled.primaryTiles[idx]?.action.alreadyUsed).toBeFalsy();
    }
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

  it('분기 이벤트(결혼 제안)를 열면 turnMode=event로 즉시 전환되고, 결정 후 성인 허브(actionsRemaining=1)로 복귀하며 지방 주택 타일 제목이 12자 이내로 간결하다', () => {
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
      usedActionIdsThisPeriod: [],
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
    expect(afterWeddingChoice.actionsRemaining).toBe(1);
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

  it('Cycle 10 반복 차단·붙박이 해제·구버전 호환·상황형 타일 변주·서사 교차 리듬을 검증한다', () => {
    const adult20 = driveToAdultHub(20260401);

    // 1. Legacy deserialized state without recentHubActionIds / hubPeriodsCompleted works cleanly
    const legacyState: LifeSimState = {
      ...adult20,
      recentHubActionIds: undefined,
      hubPeriodsCompleted: undefined,
    };
    const legacyDeck = buildCuratedHubDeck(legacyState);
    expect(legacyDeck.primaryTiles).toHaveLength(3);

    // 2. Back-to-back repetition blocking: last 1~2 executed hub actions stay out of primary 6 tiles (still in overflow/relations)
    const workerBase: LifeSimState = {
      ...adult20,
      age: 33,
      year: 2016,
      career: 'conglomerate',
      careerTitle: '대기업 과장',
      housing: 'jeonse',
      cashMan: 6_000,
      annualIncomeMan: 6_800,
      otherDebtMan: 1_800,
      stats: { career: 64, literacy: 62, happiness: 64, health: 66 },
      flags: ['married'],
      relationships: adult20.relationships.map((m) => ({
        ...m,
        status: 'active',
        closeness: 72,
        lastInteractedAge: 32,
      })),
    };
    const afterOne = performHubAction(workerBase, 'career_work_hard');
    expect(afterOne.recentHubActionIds).toEqual(['career_work_hard']);
    const nextPeriodAfterOne: LifeSimState = {
      ...afterOne,
      actionsRemaining: 1,
      usedActionIdsThisPeriod: [],
      hubPeriodsCompleted: 1,
    };
    const deckAfterOne = buildCuratedHubDeck(nextPeriodAfterOne);
    expect(deckAfterOne.primaryTiles.map((t) => t.action.id)).not.toContain('career_work_hard');
    expect(deckAfterOne.overflowActions.some((a) => a.id === 'career_work_hard')).toBe(true);

    const afterTwo = performHubAction(nextPeriodAfterOne, 'growth_study_finance');
    expect(afterTwo.recentHubActionIds).toEqual(['growth_study_finance', 'career_work_hard']);
    const nextPeriodAfterTwo: LifeSimState = {
      ...afterTwo,
      actionsRemaining: 1,
      usedActionIdsThisPeriod: [],
      hubPeriodsCompleted: 2,
    };
    const deckAfterTwo = buildCuratedHubDeck(nextPeriodAfterTwo);
    const idsAfterTwo = deckAfterTwo.primaryTiles.map((t) => t.action.id);
    expect(idsAfterTwo).not.toContain('growth_study_finance');
    expect(idsAfterTwo).not.toContain('career_work_hard');

    // 3. Anti-sticky cadence: ignored conditional opportunities (debt repay, home buy, pivot, bio clinic, rest, child plan) never freeze a slot for 4+ straight periods
    const stickyProbes: Array<{ name: string; actionId: string; state: LifeSimState }> = [
      {
        name: '대출 상환 붙박이 해제',
        actionId: 'assets_repay_debt',
        state: { ...workerBase, housing: 'owner', homeValueMan: 42_000, otherDebtMan: 2_200 },
      },
      {
        name: '내 집 마련 붙박이 해제',
        actionId: 'assets_buy_home',
        state: { ...workerBase, housing: 'jeonse', cashMan: 40_000, otherDebtMan: 0 },
      },
      {
        name: '이직 기회 붙박이 해제',
        actionId: 'career_pivot_corporate',
        state: { ...workerBase, career: 'sme_office', flags: [] },
      },
      {
        name: '생체 연장 붙박이 해제',
        actionId: 'growth_bio_clinic',
        state: { ...workerBase, age: 62, year: 2060, career: 'retired', cashMan: 20_000, bioAugmentLevel: 0 },
      },
      {
        name: '휴식 강제 붙박이 해제',
        actionId: 'career_rest',
        state: { ...workerBase, stats: { career: 64, literacy: 62, happiness: 42, health: 44 } },
      },
      {
        name: '자녀 계획 붙박이 해제',
        actionId: 'rel_plan_child',
        state: { ...workerBase, flags: ['married'] },
      },
      {
        name: '52세 이상 저체력 직장인 운동 붙박이 해제',
        actionId: 'growth_exercise_health',
        state: {
          ...workerBase,
          age: 55,
          year: 2037,
          career: 'conglomerate',
          stats: { career: 65, literacy: 60, happiness: 45, health: 45 },
        },
      },
      {
        name: '소원한 아버지 인연 칸 붙박이 해제',
        actionId: 'rel_care_father',
        state: {
          ...workerBase,
          age: 38,
          year: 2021,
          flags: ['married', 'has_child'],
          relationships: workerBase.relationships.map((m) =>
            m.id === 'father'
              ? { ...m, status: 'active', closeness: 42, lastInteractedAge: 0 }
              : { ...m, status: 'active', closeness: 74, lastInteractedAge: 37 },
          ),
        },
      },
    ];
    for (const probe of stickyProbes) {
      let maxRun = 0;
      let curRun = 0;
      let totalSeen = 0;
      for (let p = 0; p < 9; p += 1) {
        const deck = buildCuratedHubDeck({ ...probe.state, hubPeriodsCompleted: p });
        const present = deck.primaryTiles.some((t) => t.action.id === probe.actionId);
        if (present) {
          totalSeen += 1;
          curRun += 1;
          if (curRun > maxRun) maxRun = curRun;
        } else {
          curRun = 0;
        }
      }
      expect(totalSeen, `${probe.name} should still appear periodically`).toBeGreaterThanOrEqual(2);
      expect(totalSeen, `${probe.name} should not lock every turn`).toBeLessThan(9);
      expect(maxRun, `${probe.name} max consecutive run`).toBeLessThanOrEqual(2);
    }

    // 3b. Extreme legacy save edge case (student, 0 cash, high debt, critical health, all relations passed) still builds 6 unique enabled tiles
    const extremeLegacy: LifeSimState = {
      ...adult20,
      career: 'student',
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 5_000,
      annualLivingCostMan: 1_500,
      stats: { career: 10, literacy: 10, happiness: 10, health: 10 },
      recentHubActionIds: undefined,
      hubPeriodsCompleted: undefined,
      relationships: adult20.relationships.map((m) => ({ ...m, status: 'passed' })),
    };
    const extremeDeck = buildCuratedHubDeck(extremeLegacy);
    expect(extremeDeck.primaryTiles).toHaveLength(3);
    expect(new Set(extremeDeck.primaryTiles.map((t) => t.action.id)).size).toBe(3);

    // 4. Situational tile variations across crash / boom / high-rate / high-inflation / era / family + era/age truthfulness
    const viewWork = getAvailableHubActions(workerBase).find((a) => a.id === 'career_work_hard')!;
    const crashWork = decorateHubActionTile(viewWork, {
      ...workerBase,
      currentMarket: { ...workerBase.currentMarket, regime: 'crash' },
    });
    const boomWork = decorateHubActionTile(viewWork, {
      ...workerBase,
      currentMarket: { ...workerBase.currentMarket, regime: 'expansion' },
    });
    const aiWork = decorateHubActionTile(viewWork, {
      ...workerBase,
      year: 2032,
      currentMarket: { ...workerBase.currentMarket, year: 2032, regime: 'sideways' },
    });
    expect(new Set([crashWork.shortTitle, boomWork.shortTitle, aiWork.shortTitle]).size).toBe(3);

    const viewFinance = getAvailableHubActions(workerBase).find((a) => a.id === 'growth_study_finance')!;
    const crashFin = decorateHubActionTile(viewFinance, {
      ...workerBase,
      currentMarket: { ...workerBase.currentMarket, regime: 'crash' },
    });
    const rateFin = decorateHubActionTile(viewFinance, {
      ...workerBase,
      currentMarket: { ...workerBase.currentMarket, regime: 'rate_shock', loanRatePct: 9.5 },
    });
    const boomFin = decorateHubActionTile(viewFinance, {
      ...workerBase,
      currentMarket: { ...workerBase.currentMarket, regime: 'expansion' },
    });
    expect(new Set([crashFin.shortTitle, rateFin.shortTitle, boomFin.shortTitle]).size).toBe(3);

    // Age 28~29 growth_open_arc never mislabels as 30대
    for (const youngAge of [28, 29]) {
      const youngState: LifeSimState = { ...workerBase, age: youngAge, year: 2011 };
      const arcView = getAvailableHubActions(youngState).find((a) => a.id === 'growth_open_arc')!;
      const arcTile = decorateHubActionTile(arcView, youngState);
      expect(arcTile.shortTitle).not.toContain('30대');
    }

    // Pre-1975 crash era never leaks modern stock/smartphone idioms (폭락장, 장세, 소식을 끄고)
    const historicCrash: LifeSimState = {
      ...workerBase,
      age: 34,
      year: 1929,
      career: 'startup_founder',
      currentMarket: { ...workerBase.currentMarket, year: 1929, regime: 'crash' },
    };
    for (const view of getAvailableHubActions(historicCrash)) {
      const tile = decorateHubActionTile(view, historicCrash);
      expect(`${tile.shortTitle} ${tile.shortSub}`, `${view.id} 1929 crash`).not.toMatch(
        /폭락장|장세|소식을 끄고/,
      );
    }

    // 1997 IMF rate shock varies career_side_hustle copy instead of freezing on 1975~2005 static copy
    const imfState: LifeSimState = {
      ...workerBase,
      age: 42,
      year: 1997,
      currentMarket: {
        ...workerBase.currentMarket,
        year: 1997,
        regime: 'rate_shock',
        loanRatePct: 14,
        inflationPct: 7.5,
      },
    };
    const calm1995State: LifeSimState = {
      ...workerBase,
      age: 40,
      year: 1995,
      currentMarket: {
        ...workerBase.currentMarket,
        year: 1995,
        regime: 'sideways',
        loanRatePct: 6,
        inflationPct: 4,
      },
    };
    const sideImf = decorateHubActionTile(
      getAvailableHubActions(imfState).find((a) => a.id === 'career_side_hustle')!,
      imfState,
    );
    const sideCalm = decorateHubActionTile(
      getAvailableHubActions(calm1995State).find((a) => a.id === 'career_side_hustle')!,
      calm1995State,
    );
    expect(sideImf.shortTitle).not.toBe(sideCalm.shortTitle);

    // 5. Hub-led cadence guarantee: after 3 hub cycles without an event, advanceLifeYears pops a crossroad event
    const readyPop: LifeSimState = {
      ...workerBase,
      age: 33,
      year: 2016,
      cyclesSinceLastEvent: 3,
      actionsRemaining: 0,
    };
    const afterPop = advanceLifeYears(readyPop, 2);
    if (afterPop.phase === 'playing') {
      expect(afterPop.turnMode).toBe('event');
      expect(afterPop.currentEvent).not.toBeNull();
    }
  });

  it('3카드 허브 시장 1줄 요약(시대 고증·파산 경고), 역할별 자산 비중 자동 이동 및 레버리지·영끌 행동을 검증한다', () => {
    const adult20 = driveToAdultHub(20260401);

    // 1. Market pulse adapts to historic (<1956, <1975) and modern eras without decorative punctuation
    const pulse1950 = buildHubMarketPulseLine({
      ...adult20,
      year: 1950,
      currentMarket: { ...adult20.currentMarket, year: 1950, regime: 'crash', loanRatePct: 12.5, housingPct: -6 },
    });
    expect(pulse1950.regimeLabel).toBe('경기 침체');
    expect(pulse1950.rateLabel).toBe('이자율');
    expect(pulse1950.housingLabel).toBe('집과 땅');
    expect(pulse1950.dangerWarning).toBeNull();

    const pulseDanger = buildHubMarketPulseLine({
      ...adult20,
      year: 2022,
      cashMan: 0,
      krStockMan: 0,
      usStockMan: 0,
      highRiskMan: 0,
      otherDebtMan: 4000,
      currentMarket: { ...adult20.currentMarket, year: 2022, regime: 'rate_shock', loanRatePct: 6.8, housingPct: -5 },
    });
    expect(pulseDanger.regimeLabel).toBe('금리 쇼크');
    expect(pulseDanger.dangerWarning).toBe('파산 직전 경고');

    // 2. Auto-allocation shift: attack raises risk weight, defense raises cash weight, sum always 100
    const baseAlloc = { cashPct: 30, krStockPct: 25, usStockPct: 35, highRiskPct: 10 };
    const afterAttack = deriveHubAutoAllocationShift(baseAlloc, 'attack', 2022);
    expect(afterAttack.highRiskPct + afterAttack.usStockPct + afterAttack.krStockPct).toBeGreaterThan(
      baseAlloc.highRiskPct + baseAlloc.usStockPct + baseAlloc.krStockPct,
    );
    expect(afterAttack.cashPct + afterAttack.krStockPct + afterAttack.usStockPct + afterAttack.highRiskPct).toBe(100);

    const afterDefense = deriveHubAutoAllocationShift(baseAlloc, 'defense', 2022);
    expect(afterDefense.cashPct).toBeGreaterThan(baseAlloc.cashPct);
    expect(afterDefense.cashPct + afterDefense.krStockPct + afterDefense.usStockPct + afterDefense.highRiskPct).toBe(100);

    // 3. growth_leverage_bet & assets_yeonkkeul_home execute cleanly and update net worth/debt/allocation
    const levState: LifeSimState = {
      ...adult20,
      age: 32,
      year: 2021,
      career: 'conglomerate',
      annualIncomeMan: 6500,
      cashMan: 3000,
      krStockMan: 1000,
      usStockMan: 1000,
      highRiskMan: 0,
      otherDebtMan: 0,
      allocation: baseAlloc,
      actionsRemaining: 1,
    };
    const afterLev = performHubAction(levState, 'growth_leverage_bet');
    expect(afterLev).not.toBe(levState);
    expect(afterLev.allocation.cashPct).toBeLessThan(baseAlloc.cashPct);
    expect(auditTurnLedgerAndBeatConsistency(levState, afterLev, null)).toEqual([]);

    const yeonkkeulState: LifeSimState = {
      ...levState,
      housing: 'jeonse',
      currentRegion: 'regional_metro',
      cashMan: 6000,
      krStockMan: 2000,
      usStockMan: 2000,
    };
    const afterYeonkkeul = performHubAction(yeonkkeulState, 'assets_yeonkkeul_home');
    expect(afterYeonkkeul.housing).toBe('owner');
    expect(afterYeonkkeul.homeValueMan).toBeGreaterThan(0);
    expect(afterYeonkkeul.mortgageDebtMan).toBeGreaterThan(0);
    expect(auditTurnLedgerAndBeatConsistency(yeonkkeulState, afterYeonkkeul, null)).toEqual([]);
  });

  it('허브 카드 상단 중복 금지(shortTag != riskHint), career_work_hard 상태별 riskHint, 1975~1997 대출 승부 시대 정합성 및 역할 단일화를 검증한다', () => {
    const adult20 = driveToAdultHub(20260401);

    // 1. Top-row non-duplication: assets_repay_debt & career_side_hustle never repeat riskHint in shortTag
    const debtWorker: LifeSimState = {
      ...adult20,
      age: 34,
      year: 2017,
      career: 'conglomerate',
      careerTitle: '대기업 대리',
      housing: 'owner',
      homeValueMan: 45_000,
      otherDebtMan: 2_500,
      cashMan: 4_000,
      annualIncomeMan: 7_800,
    };
    const workerViews = getAvailableHubActions(debtWorker);
    for (const view of workerViews) {
      const tile = decorateHubActionTile(view, debtWorker);
      expect(tile.shortTag, `${view.id} shortTag must not equal riskHint`).not.toBe(tile.riskHint);
      if (tile.shortTag) {
        const tagWords = tile.shortTag.match(/[가-힣]{2,}/g) ?? [];
        for (const w of tagWords) {
          expect(tile.riskHint, `${view.id} riskHint/shortTag overlap on "${w}"`).not.toContain(w);
        }
      }
    }

    const repayView = workerViews.find((a) => a.id === 'assets_repay_debt')!;
    const repayTile = decorateHubActionTile(repayView, debtWorker);
    expect(repayTile.riskHint).toBe('부채 감소');
    expect(repayTile.shortTag).toMatch(/^-[\d,.]+(?:만|억)$/);
    expect(repayTile.shortTag).not.toBe(repayTile.riskHint);

    // Edge case: assets_repay_debt without costLabel renders empty shortTag rather than duplicating riskHint
    const repayNoCostTile = decorateHubActionTile(
      { ...repayView, costLabel: undefined },
      debtWorker,
    );
    expect(repayNoCostTile.shortTag).toBe('');
    expect(repayNoCostTile.shortTag).not.toBe(repayNoCostTile.riskHint);

    // Large debt repayment formatted in 억 also keeps compact -N.N억 shortTag
    const largeDebtState: LifeSimState = {
      ...debtWorker,
      cashMan: 40_000,
      otherDebtMan: 25_000,
    };
    const largeRepayView = getAvailableHubActions(largeDebtState).find(
      (a) => a.id === 'assets_repay_debt',
    )!;
    const largeRepayTile = decorateHubActionTile(largeRepayView, largeDebtState);
    expect(largeRepayTile.shortTag).toMatch(/^-[\d.]+억$/);

    const sideView = workerViews.find((a) => a.id === 'career_side_hustle')!;
    const sideTile = decorateHubActionTile(sideView, debtWorker);
    expect(sideTile.riskHint).toBe('현금 보탬');
    expect(sideTile.shortTag).toBe('');

    // 2. career_work_hard riskHint accurately distinguishes student/infant, retired, and active workers
    const workHintCases: Array<{ career: LifeSimState['career']; age: number; expected: string }> = [
      { career: 'student', age: 21, expected: '실력 축적' },
      { career: 'infant', age: 20, expected: '실력 축적' },
      { career: 'retired', age: 65, expected: '노후 활력' },
      { career: 'conglomerate', age: 34, expected: '소득 성장' },
      { career: 'startup_founder', age: 34, expected: '소득 성장' },
      { career: 'public_servant', age: 34, expected: '소득 성장' },
      { career: 'fulltime_trader', age: 34, expected: '소득 성장' },
    ];
    for (const tc of workHintCases) {
      const st: LifeSimState = { ...debtWorker, career: tc.career, age: tc.age };
      const workView = getAvailableHubActions(st).find((a) => a.id === 'career_work_hard')!;
      const workTile = decorateHubActionTile(workView, st);
      expect(workTile.riskHint, `career_work_hard riskHint for ${tc.career}`).toBe(tc.expected);
    }

    // 3. growth_leverage_bet era consistency: <1975 (빚/매집), 1975~1997 (대출 종목 승부, zero '레버리지'), >=1998 ('레버리지')
    const eraChecks: Array<{ year: number; allowLeverageWord: boolean; expectedWinTitle: string; expectedLossTitle: string; expectedMilestone: string }> = [
      {
        year: 1968,
        allowLeverageWord: false,
        expectedWinTitle: '빚내어 매집 대성공',
        expectedLossTitle: '무리한 매집 손실',
        expectedMilestone: '큰 거래 대박',
      },
      {
        year: 1975,
        allowLeverageWord: false,
        expectedWinTitle: '대출 종목 승부 대성공',
        expectedLossTitle: '대출 종목 승부 손실',
        expectedMilestone: '대출 승부 대도약',
      },
      {
        year: 1988,
        allowLeverageWord: false,
        expectedWinTitle: '대출 종목 승부 대성공',
        expectedLossTitle: '대출 종목 승부 손실',
        expectedMilestone: '대출 승부 대도약',
      },
      {
        year: 1997,
        allowLeverageWord: false,
        expectedWinTitle: '대출 종목 승부 대성공',
        expectedLossTitle: '대출 종목 승부 손실',
        expectedMilestone: '대출 승부 대도약',
      },
      {
        year: 1998,
        allowLeverageWord: true,
        expectedWinTitle: '레버리지 승부 대성공',
        expectedLossTitle: '레버리지 역풍 손실',
        expectedMilestone: '레버리지 대도약',
      },
      {
        year: 2021,
        allowLeverageWord: true,
        expectedWinTitle: '레버리지 승부 대성공',
        expectedLossTitle: '레버리지 역풍 손실',
        expectedMilestone: '레버리지 대도약',
      },
    ];
    for (const era of eraChecks) {
      const levBase: LifeSimState = {
        ...debtWorker,
        age: 34,
        year: era.year,
        cashMan: 30_000,
        otherDebtMan: 0,
        annualIncomeMan: 12_000,
        stats: { career: 64, literacy: 64, happiness: 64, health: 68 },
        currentMarket: { ...debtWorker.currentMarket, year: era.year, regime: 'sideways' },
      };
      const levView = getAvailableHubActions(levBase).find((a) => a.id === 'growth_leverage_bet')!;
      const levTile = decorateHubActionTile(levView, levBase);
      let sawWinWithMilestone = false;
      let sawLoss = false;
      for (let rng = 1; rng <= 200 && (!sawWinWithMilestone || !sawLoss); rng += 1) {
        const res = resolveHubAction({ ...levBase, rngState: rng * 997 }, 'growth_leverage_bet');
        expect(res).not.toBeNull();
        const combined = [
          levView.label,
          levTile.shortTitle,
          levTile.shortSub,
          res!.feedTitle,
          res!.effect.milestoneTag ?? '',
          res!.effect.outcomeText ?? '',
        ].join(' ');
        if (!era.allowLeverageWord) {
          expect(combined, `year=${era.year} must not leak 레버리지`).not.toContain('레버리지');
        }
        if (res!.feedTone === 'positive') {
          expect(res!.feedTitle, `year=${era.year} win feedTitle`).toBe(era.expectedWinTitle);
          if (res!.effect.milestoneTag) {
            expect(res!.effect.milestoneTag, `year=${era.year} milestoneTag`).toBe(
              era.expectedMilestone,
            );
            sawWinWithMilestone = true;
          }
        } else {
          expect(res!.feedTitle, `year=${era.year} loss feedTitle`).toBe(era.expectedLossTitle);
          sawLoss = true;
        }
      }
      expect(sawWinWithMilestone, `year=${era.year} should exercise win + milestoneTag`).toBe(true);
      expect(sawLoss, `year=${era.year} should exercise loss`).toBe(true);
    }

    // 4. Unified hub role mapping: decorateHubActionTile matches getHubActionRole for all catalog actions & rel_* fallback
    for (const actionId of [...HUB_ACTION_CATALOG_IDS, 'rel_synthetic_probe']) {
      const axis = actionId.startsWith('career_')
        ? 'career'
        : actionId.startsWith('assets_')
          ? 'assets'
          : actionId.startsWith('rel_')
            ? 'relations'
            : 'growth';
      const tile = decorateHubActionTile(
        { id: actionId, axis, label: actionId, subtitle: '테스트' },
        debtWorker,
      );
      expect(tile.role, `role parity for ${actionId}`).toBe(getHubActionRole(actionId));
    }
  });
});
