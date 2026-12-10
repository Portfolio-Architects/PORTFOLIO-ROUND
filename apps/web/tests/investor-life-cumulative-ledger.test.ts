import { describe, expect, it } from 'vitest';
import {
  buildCumulativeImpactModel,
  createEmptyLedger,
} from '../src/lib/investor-life/cumulative-ledger.js';
import {
  DECORATIVE_PUNCTUATION,
  FORBIDDEN_AI_PHRASES,
} from '../src/lib/investor-life/quality-rules.js';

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
});
