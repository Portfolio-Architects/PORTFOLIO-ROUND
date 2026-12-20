import { formatKrwMan } from './birth.js';
import { getAdaptiveStatLabels, getInvestDepthTier } from './era-context.js';
import type {
  CumulativeImpactLedger,
  CumulativeRipple,
  EventCategory,
  LifeSimState,
  LifeStats,
  TurnTransitionSummary,
} from './types.js';

export function createEmptyLedger(): CumulativeImpactLedger {
  return {
    choiceCashFlowMan: 0,
    choiceIncomeDeltaMan: 0,
    choiceLivingCostDeltaMan: 0,
    marketCompoundGainMan: 0,
    choiceStatTotals: { career: 0, literacy: 0, happiness: 0, health: 0 },
    activeRipples: [],
  };
}

export function cleanMan(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val);
  return Object.is(r, -0) ? 0 : r;
}

const cleanInt = cleanMan;

export function inferRippleCategory(
  eventCategory: EventCategory,
  age: number,
  label: string,
): CumulativeRipple['category'] {
  if (age < 20) return 'habit';
  if (/인공|바이오|전쟁|피난|외환위기|IMF|금융위기|코로나|화폐/.test(label)) return 'era';
  if (
    /결혼|혼례|비혼|딩크|출산|육아|자녀|이혼|재혼|졸혼|별거|동거|한부모|부부|반려자|동반|가정|가족|부모|손주|간병|유산/.test(
      label,
    )
  ) {
    return 'family';
  }
  if (/건강|운동|수술|입원|요양|회복/.test(label)) return 'health';
  if (eventCategory === 'career') return 'career';
  if (eventCategory === 'market') return 'finance';
  return 'era';
}

export function recordLedgerStep(params: {
  prevLedger: CumulativeImpactLedger;
  age: number;
  year: number;
  eventCategory: EventCategory;
  choiceNetWorthDeltaMan: number;
  marketCompoundDeltaMan: number;
  incomeDeltaMan: number;
  livingCostDeltaMan: number;
  statDeltas: LifeStats;
  rippleLabel?: string;
}): CumulativeImpactLedger {
  const {
    prevLedger,
    age,
    year,
    eventCategory,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan,
    incomeDeltaMan,
    livingCostDeltaMan,
    statDeltas,
    rippleLabel,
  } = params;

  let activeRipples = prevLedger.activeRipples;
  if (rippleLabel && rippleLabel.trim().length > 0) {
    const cleanLabel = rippleLabel.trim();
    const deduped = activeRipples.filter((r) => r.label !== cleanLabel);
    const nextRipple: CumulativeRipple = {
      age,
      year,
      label: cleanLabel,
      category: inferRippleCategory(eventCategory, age, cleanLabel),
    };
    activeRipples = [nextRipple, ...deduped].slice(0, 12);
  }

  return {
    choiceCashFlowMan: cleanInt(prevLedger.choiceCashFlowMan + choiceNetWorthDeltaMan),
    choiceIncomeDeltaMan: cleanInt(prevLedger.choiceIncomeDeltaMan + incomeDeltaMan),
    choiceLivingCostDeltaMan: cleanInt(prevLedger.choiceLivingCostDeltaMan + livingCostDeltaMan),
    marketCompoundGainMan: cleanInt(prevLedger.marketCompoundGainMan + marketCompoundDeltaMan),
    choiceStatTotals: {
      career: cleanInt(prevLedger.choiceStatTotals.career + statDeltas.career),
      literacy: cleanInt(prevLedger.choiceStatTotals.literacy + statDeltas.literacy),
      happiness: cleanInt(prevLedger.choiceStatTotals.happiness + statDeltas.happiness),
      health: cleanInt(prevLedger.choiceStatTotals.health + statDeltas.health),
    },
    activeRipples,
  };
}

export function buildTurnTransitionSummary(params: {
  fromAge: number;
  toAge: number;
  fromYear: number;
  toYear: number;
  yearsElapsed: number;
  choiceLabel: string;
  outcomeText: string;
  netWorthDeltaMan: number;
  choiceNetWorthDeltaMan?: number;
  marketCompoundDeltaMan?: number;
  cashflowDeltaMan?: number;
  incomeDeltaMan: number;
  livingCostDeltaMan: number;
  statDeltas: LifeStats;
  isSameYearChain?: boolean;
  isRetired?: boolean;
  hasPension?: boolean;
}): TurnTransitionSummary {
  let skippedNote: string | undefined;
  if (params.isSameYearChain) {
    skippedNote = '같은 해 이어지는 핵심 갈림길로 바로 연결되었습니다';
  } else if (params.yearsElapsed > 1) {
    const quietYears = params.yearsElapsed - 1;
    skippedNote =
      params.fromAge >= 60
        ? params.hasPension && params.fromYear >= 1988
          ? `${quietYears}년을 지나며 연금과 노후 생활비를 정산했습니다`
          : `${quietYears}년을 지나며 노후 생활비와 보유 자산을 정산했습니다`
        : params.isRetired
          ? `${quietYears}년을 지나며 보유 자산 수익과 생활비를 정산했습니다`
          : params.fromAge < 20
            ? `${params.yearsElapsed}년이 흐르며 성장했습니다`
            : `${quietYears}년을 지나며 저축과 복리를 자동 정산했습니다`;
  }

  const netWorthDeltaMan = cleanInt(params.netWorthDeltaMan);
  const choiceNetWorthDeltaMan = cleanInt(params.choiceNetWorthDeltaMan ?? netWorthDeltaMan);
  const marketCompoundDeltaMan = cleanInt(params.marketCompoundDeltaMan ?? 0);
  const cashflowDeltaMan =
    params.cashflowDeltaMan !== undefined
      ? cleanInt(params.cashflowDeltaMan)
      : cleanInt(netWorthDeltaMan - choiceNetWorthDeltaMan - marketCompoundDeltaMan);

  return {
    fromAge: params.fromAge,
    toAge: params.toAge,
    fromYear: params.fromYear,
    toYear: params.toYear,
    yearsElapsed: params.yearsElapsed,
    choiceLabel: params.choiceLabel,
    outcomeText: params.outcomeText,
    netWorthDeltaMan,
    choiceNetWorthDeltaMan,
    marketCompoundDeltaMan,
    cashflowDeltaMan,
    incomeDeltaMan: cleanInt(params.incomeDeltaMan),
    livingCostDeltaMan: cleanInt(params.livingCostDeltaMan),
    statDeltas: params.statDeltas,
    ...(skippedNote ? { skippedNote } : {}),
  };
}

export type CumulativeImpactTone = 'benefit' | 'pressure' | 'neutral';

export interface CumulativeMoneyMetric {
  id: 'choice_cash' | 'compound' | 'income' | 'living_cost';
  label: string;
  value: string;
  tone: CumulativeImpactTone;
}

export interface CumulativeStatMetric {
  key: keyof LifeStats;
  label: string;
  value: string;
  tone: CumulativeImpactTone;
}

export interface CumulativeImpactModel {
  moneyMetrics: CumulativeMoneyMetric[];
  statMetrics: CumulativeStatMetric[];
  highlights: string[];
}

function formatSignedCompactMan(val: number): string {
  const rounded = cleanInt(val);
  if (rounded === 0) return '0원';
  return `${rounded > 0 ? '+' : ''}${formatKrwMan(rounded, { compact: true })}`;
}

function formatSignedStat(val: number): string {
  const rounded = cleanInt(val);
  if (rounded === 0) return '0';
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

export function buildCumulativeImpactModel(
  state: Pick<
    LifeSimState,
    'ledger' | 'investDepth' | 'crashesSurvived' | 'scamsDodged'
  >,
): CumulativeImpactModel {
  const { ledger } = state;
  const moneyMetrics: CumulativeMoneyMetric[] = [];

  const choiceCash = cleanInt(ledger.choiceCashFlowMan);
  if (choiceCash !== 0) {
    moneyMetrics.push({
      id: 'choice_cash',
      label: '선택 손익',
      value: formatSignedCompactMan(choiceCash),
      tone: choiceCash > 0 ? 'benefit' : 'pressure',
    });
  }

  const compoundGain = cleanInt(ledger.marketCompoundGainMan);
  if (compoundGain !== 0) {
    moneyMetrics.push({
      id: 'compound',
      label: '시간 복리',
      value: formatSignedCompactMan(compoundGain),
      tone: compoundGain > 0 ? 'benefit' : 'pressure',
    });
  }

  const incomeDelta = cleanInt(ledger.choiceIncomeDeltaMan);
  if (incomeDelta !== 0) {
    moneyMetrics.push({
      id: 'income',
      label: '연 소득',
      value: formatSignedCompactMan(incomeDelta),
      tone: incomeDelta > 0 ? 'benefit' : 'pressure',
    });
  }

  const livingCostDelta = cleanInt(ledger.choiceLivingCostDeltaMan);
  if (livingCostDelta !== 0) {
    moneyMetrics.push({
      id: 'living_cost',
      label: '연 생활비',
      value: formatSignedCompactMan(livingCostDelta),
      tone: livingCostDelta > 0 ? 'pressure' : 'benefit',
    });
  }

  const statLabels = getAdaptiveStatLabels(getInvestDepthTier(state.investDepth));
  const statMetrics: CumulativeStatMetric[] = [];
  for (const item of statLabels) {
    const delta = cleanInt(ledger.choiceStatTotals[item.key]);
    if (delta !== 0) {
      statMetrics.push({
        key: item.key,
        label: item.label,
        value: formatSignedStat(delta),
        tone: delta > 0 ? 'benefit' : 'pressure',
      });
    }
  }

  const highlights: string[] = [];
  if (state.crashesSurvived > 0) {
    highlights.push(`위기 통과 ${state.crashesSurvived}회`);
  }
  if (state.scamsDodged > 0) {
    highlights.push(`유혹 차단 ${state.scamsDodged}회`);
  }

  return { moneyMetrics, statMetrics, highlights };
}
