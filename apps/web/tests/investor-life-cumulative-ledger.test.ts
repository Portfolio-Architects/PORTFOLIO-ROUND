import { describe, expect, it } from 'vitest';
import {
  buildCumulativeImpactModel,
  buildTurnTransitionSummary,
  createEmptyLedger,
} from '../src/lib/investor-life/cumulative-ledger.js';
import {
  auditCumulativeLedgerConsistency,
  auditTurnLedgerAndBeatConsistency,
  DECORATIVE_PUNCTUATION,
  FORBIDDEN_AI_PHRASES,
} from '../src/lib/investor-life/quality-rules.js';
import {
  advanceLifeYears,
  createInitialLifeState,
  getActiveLifeEvents,
  getAvailableHubActions,
  getDefaultTimeStepYears,
  getVisibleChoices,
  performHubAction,
  resolveYearlyChoice,
  startPlayingLife,
} from '../src/lib/investor-life/engine.js';
import { buildResultBeatIfMajor } from '../src/lib/investor-life/story-immersion.js';
import type { LifeSimState } from '../src/lib/investor-life/types.js';

describe('buildCumulativeImpactModel (선택 누적 영향 패널 간결화)', () => {
  it('초반 1턴처럼 변동 없는 0 항목은 숨기고 변동된 항목만 반환한다', () => {
    const model = buildCumulativeImpactModel({
      ledger: {
        ...createEmptyLedger(),
        marketCompoundGainMan: 2,
        choiceStatTotals: { career: 4, literacy: 1, happiness: 0, health: 0 },
      },
      investDepth: 10,
      crashesSurvived: 0,
      scamsDodged: 0,
    });

    expect(model.moneyMetrics).toEqual([
      { id: 'compound', label: '시간 복리', value: '+2만', tone: 'benefit' },
    ]);
    expect(model.statMetrics).toEqual([
      { key: 'career', label: '일 실력', value: '+4', tone: 'benefit' },
      { key: 'literacy', label: '돈 감각', value: '+1', tone: 'benefit' },
    ]);
    expect(model.highlights).toEqual([]);
  });

  it('성인 누적 상태에서는 손익·소득·생활비의 방향성과 심화 지표 라벨을 정확히 구분한다', () => {
    const model = buildCumulativeImpactModel({
      ledger: {
        choiceCashFlowMan: -3200,
        marketCompoundGainMan: 24500,
        choiceIncomeDeltaMan: 1800,
        choiceLivingCostDeltaMan: 600,
        choiceStatTotals: { career: 16, literacy: 22, happiness: -3, health: 5 },
        activeRipples: [],
      },
      investDepth: 65,
      crashesSurvived: 2,
      scamsDodged: 1,
    });

    expect(model.moneyMetrics).toEqual([
      { id: 'choice_cash', label: '선택 손익', value: '-3,200만', tone: 'pressure' },
      { id: 'compound', label: '시간 복리', value: '+2.5억', tone: 'benefit' },
      { id: 'income', label: '연 소득', value: '+1,800만', tone: 'benefit' },
      { id: 'living_cost', label: '연 생활비', value: '+600만', tone: 'pressure' },
    ]);
    expect(model.statMetrics).toEqual([
      { key: 'career', label: '소득역량', value: '+16', tone: 'benefit' },
      { key: 'literacy', label: '금융감각', value: '+22', tone: 'benefit' },
      { key: 'happiness', label: '행복', value: '-3', tone: 'pressure' },
      { key: 'health', label: '건강', value: '+5', tone: 'benefit' },
    ]);
    expect(model.highlights).toEqual(['위기 통과 2회', '유혹 차단 1회']);

    for (const text of [
      ...model.moneyMetrics.flatMap((m) => [m.label, m.value]),
      ...model.statMetrics.flatMap((s) => [s.label, s.value]),
      ...model.highlights,
    ]) {
      expect(text).not.toMatch(DECORATIVE_PUNCTUATION);
      expect(text).not.toContain('/');
      for (const bad of FORBIDDEN_AI_PHRASES) {
        expect(text).not.toContain(bad);
      }
    }
  });

  it('연 생활비가 줄어든 경우에는 긍정(benefit) 톤으로 표시한다', () => {
    const model = buildCumulativeImpactModel({
      ledger: {
        ...createEmptyLedger(),
        choiceLivingCostDeltaMan: -300,
      },
      investDepth: 20,
      crashesSurvived: 0,
      scamsDodged: 0,
    });

    expect(model.moneyMetrics).toEqual([
      { id: 'living_cost', label: '연 생활비', value: '-300만', tone: 'benefit' },
    ]);
  });

  it('스킵 요약(skippedNote)이 연령·연금·시대(1988 국민연금 이전) 조건을 지키고 전 턴 누적 장부 감사를 통과한다', () => {
    const emptyStats = { career: 0, literacy: 0, happiness: 0, health: 0 };

    // Pre-60 early retirement must NOT claim '연금과 노후 생활비'
    const earlyFireSkip = buildTurnTransitionSummary({
      fromAge: 48,
      toAge: 52,
      fromYear: 2020,
      toYear: 2024,
      yearsElapsed: 4,
      choiceLabel: '조기 은퇴',
      outcomeText: '근로 소득을 멈췄습니다.',
      netWorthDeltaMan: 1000,
      incomeDeltaMan: 0,
      livingCostDeltaMan: 0,
      statDeltas: emptyStats,
      isRetired: true,
      hasPension: false,
    });
    expect(earlyFireSkip.skippedNote).toContain('보유 자산 수익과 생활비');
    expect(earlyFireSkip.skippedNote).not.toContain('연금');

    // Pre-1988 senior (no National Pension yet) must NOT claim '연금'
    const pre1988SeniorSkip = buildTurnTransitionSummary({
      fromAge: 62,
      toAge: 65,
      fromYear: 1965,
      toYear: 1968,
      yearsElapsed: 3,
      choiceLabel: '은퇴 생활',
      outcomeText: '가족과 지냅니다.',
      netWorthDeltaMan: 100,
      incomeDeltaMan: 0,
      livingCostDeltaMan: 0,
      statDeltas: emptyStats,
      isRetired: true,
      hasPension: true,
    });
    expect(pre1988SeniorSkip.skippedNote).not.toContain('연금');

    // Post-1988 senior with pension mentions '연금과 노후 생활비'
    const modernSeniorSkip = buildTurnTransitionSummary({
      fromAge: 64,
      toAge: 67,
      fromYear: 2024,
      toYear: 2027,
      yearsElapsed: 3,
      choiceLabel: '은퇴 관리',
      outcomeText: '안정적으로 지냅니다.',
      netWorthDeltaMan: 500,
      incomeDeltaMan: 0,
      livingCostDeltaMan: 0,
      statDeltas: emptyStats,
      isRetired: true,
      hasPension: true,
    });
    expect(modernSeniorSkip.skippedNote).toContain('연금과 노후 생활비');

    // End-to-end 20-seed turn-by-turn & final cumulative ledger audit across the Active RPG loop
    const ended = [];
    for (let s = 1; s <= 20; s += 1) {
      let state = startPlayingLife(createInitialLifeState(s * 7919 + 31));
      let guard = 0;
      while (state.phase === 'playing' && guard < 180) {
        const prev = state;
        let next: LifeSimState;
        if (state.currentEvent) {
          const choices = getVisibleChoices(state.currentEvent, state, state.currentMarket);
          next = resolveYearlyChoice(prev, choices[(s + guard) % choices.length]!.id);
        } else if (state.turnMode === 'hub') {
          const playable = getAvailableHubActions(state).filter((a) => !a.disabled && !a.alreadyUsed);
          if (state.actionsRemaining > 0 && playable.length > 0 && guard % 2 === 0) {
            next = performHubAction(prev, playable[(s + guard) % playable.length]!.id);
          } else {
            next = advanceLifeYears(prev, getDefaultTimeStepYears(prev.age));
          }
        } else {
          break;
        }
        const beat = buildResultBeatIfMajor(prev, next);
        expect(auditTurnLedgerAndBeatConsistency(prev, next, beat)).toEqual([]);
        state = next;
        guard += 1;
      }
      if (state.phase === 'ended') ended.push(state);
    }
    expect(ended.length).toBe(20);
    expect(auditCumulativeLedgerConsistency(ended)).toEqual([]);

    // Early-retirement turn (career changes to retired at age < 60, followed by multi-year advance) must NOT claim active saving
    const earlyFireEv = getActiveLifeEvents().find((e) => e.id === 'market_fire_10eok_offer')!;
    const preFire = startPlayingLife(createInitialLifeState(20261211));
    const readyFire: LifeSimState = {
      ...preFire,
      age: 46,
      year: preFire.profile.birthYear + 46,
      career: 'conglomerate',
      cashMan: 60000,
      usStockMan: 60000,
      annualIncomeMan: 8000,
      currentEvent: earlyFireEv,
    };
    const postFire = resolveYearlyChoice(readyFire, 'accept_early_fire');
    expect(postFire.career).toBe('retired');
    expect(
      auditTurnLedgerAndBeatConsistency(readyFire, postFire, buildResultBeatIfMajor(readyFire, postFire)),
    ).toEqual([]);
    const postFireAdvanced = advanceLifeYears(postFire, 2);
    if (postFireAdvanced.lastTransition?.skippedNote) {
      expect(postFireAdvanced.lastTransition.skippedNote).not.toContain('저축과 복리를');
      expect(postFireAdvanced.lastTransition.skippedNote).toContain('보유 자산 수익과 생활비');
    }
    expect(
      auditTurnLedgerAndBeatConsistency(
        postFire,
        postFireAdvanced,
        buildResultBeatIfMajor(postFire, postFireAdvanced),
      ),
    ).toEqual([]);
  });
});
