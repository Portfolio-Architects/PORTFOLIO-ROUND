import { formatKrwMan } from './birth.js';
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

function cleanInt(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const r = Math.round(val);
  return Object.is(r, -0) ? 0 : r;
}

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
  incomeDeltaMan: number;
  livingCostDeltaMan: number;
  statDeltas: LifeStats;
  isSameYearChain?: boolean;
  isRetired?: boolean;
}): TurnTransitionSummary {
  let skippedNote: string | undefined;
  if (params.isSameYearChain) {
    skippedNote = '같은 해 이어지는 핵심 갈림길로 바로 연결되었습니다';
  } else if (params.yearsElapsed > 1) {
    const quietYears = params.yearsElapsed - 1;
    skippedNote = params.isRetired
      ? `평온한 ${quietYears}년을 지나며 연금과 노후 생활비를 정산했습니다`
      : params.fromAge < 20
        ? `${params.yearsElapsed}년이 흐르며 차분히 성장했습니다`
        : `평온한 ${quietYears}년을 지나며 저축과 복리를 자동 정산했습니다`;
  }

  return {
    fromAge: params.fromAge,
    toAge: params.toAge,
    fromYear: params.fromYear,
    toYear: params.toYear,
    yearsElapsed: params.yearsElapsed,
    choiceLabel: params.choiceLabel,
    outcomeText: params.outcomeText,
    netWorthDeltaMan: cleanInt(params.netWorthDeltaMan),
    incomeDeltaMan: cleanInt(params.incomeDeltaMan),
    livingCostDeltaMan: cleanInt(params.livingCostDeltaMan),
    statDeltas: params.statDeltas,
    ...(skippedNote ? { skippedNote } : {}),
  };
}

export interface CumulativeSummaryRow {
  id: 'wealth' | 'cashflow' | 'trajectory' | 'ripples';
  label: string;
  value: string;
  subtext: string;
}

function formatSignedMan(val: number): string {
  const rounded = cleanInt(val);
  if (rounded === 0) return '0만 원';
  return `${rounded > 0 ? '+' : ''}${formatKrwMan(rounded, { compact: true })}`;
}

function formatSignedStat(val: number): string {
  const rounded = cleanInt(val);
  if (rounded === 0) return '0';
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

export function buildCumulativeSummaryRows(
  state: Pick<
    LifeSimState,
    'ledger' | 'annualIncomeMan' | 'annualLivingCostMan' | 'annualPensionMan' | 'bioMaintenanceCostMan' | 'crashesSurvived' | 'scamsDodged'
  >,
): CumulativeSummaryRow[] {
  const { ledger } = state;
  const rippleCount = ledger.activeRipples.length;

  return [
    {
      id: 'wealth',
      label: '선택과 시간의 자산 누적',
      value: `선택 ${formatSignedMan(ledger.choiceCashFlowMan)} / 시간 복리 ${formatSignedMan(ledger.marketCompoundGainMan)}`,
      subtext:
        state.crashesSurvived > 0 || state.scamsDodged > 0
          ? `위기 통과 ${state.crashesSurvived}회 / 유혹 차단 ${state.scamsDodged}회`
          : '매 턴의 선택과 지나온 해의 정산이 합쳐진 궤적입니다',
    },
    {
      id: 'cashflow',
      label: '연 소득과 고정비 변화',
      value: `소득 ${formatSignedMan(ledger.choiceIncomeDeltaMan)} / 생활비 ${formatSignedMan(ledger.choiceLivingCostDeltaMan)}`,
      subtext:
        state.annualPensionMan > 0 || state.bioMaintenanceCostMan > 0
          ? `연금 ${formatKrwMan(state.annualPensionMan, { compact: true })}${state.bioMaintenanceCostMan > 0 ? ` / 바이오 유지비 ${formatKrwMan(state.bioMaintenanceCostMan, { compact: true })}` : ''}`
          : `현재 연 수입 ${formatKrwMan(state.annualIncomeMan, { compact: true })} / 기준 생활비 ${formatKrwMan(state.annualLivingCostMan, { compact: true })}`,
    },
    {
      id: 'trajectory',
      label: '선택으로 쌓은 삶의 지표',
      value: `일 ${formatSignedStat(ledger.choiceStatTotals.career)} / 돈 ${formatSignedStat(ledger.choiceStatTotals.literacy)} / 행복 ${formatSignedStat(ledger.choiceStatTotals.happiness)} / 건강 ${formatSignedStat(ledger.choiceStatTotals.health)}`,
      subtext: '출발 기질 위에 내 결정이 더해 온 누적 변화입니다',
    },
    {
      id: 'ripples',
      label: '이어지는 나비효과',
      value: rippleCount > 0 ? `${rippleCount}건 진행 중` : '첫 분기 기록 대기',
      subtext:
        rippleCount > 0
          ? ledger.activeRipples[0]!.label
          : '큰 결정을 내리면 이곳에 장기 여파가 쌓입니다',
    },
  ];
}
