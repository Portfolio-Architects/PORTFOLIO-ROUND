import type {
  EventChoiceEffect,
  LifeEventChoice,
  LifeEventDefinition,
  LifeSimState,
  YearlyMarketData,
} from './types.js';

export type EventChoiceRiskTone = 'risk' | 'growth' | 'defense' | 'neutral';
export type EventChoiceRiskBucket = 'risky' | 'balanced' | 'safe';

export interface EventChoiceRiskTag {
  bucket: EventChoiceRiskBucket;
  label: string;
  tone: EventChoiceRiskTone;
}

function getPreviewEffect(
  choice: LifeEventChoice,
  state: LifeSimState,
  market: YearlyMarketData,
): EventChoiceEffect {
  return typeof choice.effect === 'function'
    ? choice.effect(state, market, { isPreview: true })
    : choice.effect;
}

/**
 * Derives an honest, spoiler-free risk/direction tag for an event choice strictly from
 * `{ isPreview: true }` (never peeking at stochastic RNG outcomes and never showing numbers).
 * All labels obey AGENTS.md (zero decorative punctuation) and historical era consistency.
 */
export function deriveChoiceRiskTag(
  event: LifeEventDefinition,
  choice: LifeEventChoice,
  state: LifeSimState,
  market: YearlyMarketData = state.currentMarket,
): EventChoiceRiskTag {
  const eff = getPreviewEffect(choice, state, market);
  const year = market.year;
  const preModern = year < 1975;

  if (eff.triggerBankruptcy) {
    return { bucket: 'risky', label: '파산 종결', tone: 'risk' };
  }
  if (event.id === 'crisis_bankruptcy_rehab' && choice.id === 'rehab_austere_double_work') {
    return { bucket: 'risky', label: '파산 주의', tone: 'risk' };
  }
  if (eff.triggerOptionalRetirement60) {
    return { bucket: 'safe', label: '은퇴 정산', tone: 'neutral' };
  }
  if (eff.triggerCyberTranscendence) {
    return { bucket: 'risky', label: '의식 전이', tone: 'growth' };
  }
  if (eff.triggerEarlyFire) {
    return { bucket: 'safe', label: '조기 자립', tone: 'growth' };
  }
  if (eff.triggerPassing) {
    return { bucket: 'risky', label: '위험 감수', tone: 'risk' };
  }

  const debtAdd = eff.debtDeltaMan ?? 0;
  const debtCut = (eff.debtForgiveMan ?? 0) + (debtAdd < 0 ? -debtAdd : 0);
  const highRiskAdd = eff.highRiskDeltaMan ?? 0;
  const equityAdd = (eff.krStockDeltaMan ?? 0) + (eff.usStockDeltaMan ?? 0);
  const cashDelta = eff.cashDeltaMan ?? 0;
  const windfall = eff.windfallCashMan ?? 0;
  const incomeDelta = eff.incomeDeltaMan ?? 0;
  const livingDelta = eff.livingCostDeltaMan ?? 0;
  const healthDelta = eff.statsDelta?.health ?? 0;
  const happinessDelta = eff.statsDelta?.happiness ?? 0;
  const careerDelta = eff.statsDelta?.career ?? 0;
  const literacyDelta = eff.statsDelta?.literacy ?? 0;

  if (event.isMortalityCrisis) {
    if (debtAdd > 0) {
      return { bucket: 'risky', label: '대출 치료', tone: 'risk' };
    }
    if (healthDelta >= 10) {
      return { bucket: 'safe', label: '집중 치료', tone: 'defense' };
    }
    if (healthDelta <= 4) {
      return { bucket: 'risky', label: '위험 감수', tone: 'risk' };
    }
    return { bucket: 'balanced', label: '회복 선택', tone: 'defense' };
  }

  if (choice.id === 'rush_deposit_scam_hit') {
    return { bucket: 'risky', label: '빠른 계약', tone: 'risk' };
  }
  if (choice.id === 'arc_startup_negotiate_ma') {
    return { bucket: 'risky', label: '매각 승부', tone: 'risk' };
  }
  if (choice.id === 'arc_side_quit_early') {
    return { bucket: 'risky', label: '독립 승부', tone: 'risk' };
  }

  if (eff.buyHome?.isYeonkkeul) {
    return {
      bucket: 'risky',
      label: preModern ? '큰 빚 매수' : '고대출 매수',
      tone: 'risk',
    };
  }
  if (debtAdd >= 1500) {
    return { bucket: 'risky', label: '부채 주의', tone: 'risk' };
  }
  if (
    highRiskAdd > 0 ||
    (eff.setAllocation?.highRiskPct ?? 0) >= 20 ||
    eff.setCareer === 'fulltime_trader' ||
    eff.setCareer === 'startup_founder' ||
    eff.addFlags?.includes('margin_addicted')
  ) {
    return {
      bucket: 'risky',
      label: preModern ? '과감한 승부' : '고위험 베팅',
      tone: 'risk',
    };
  }
  if (debtAdd > 0) {
    return { bucket: 'risky', label: '부채 주의', tone: 'risk' };
  }
  if (
    eff.startArcId === 'arc_leverage' ||
    eff.startArcId === 'arc_startup' ||
    eff.startArcId === 'arc_realestate'
  ) {
    return {
      bucket: 'risky',
      label: preModern ? '과감한 도전' : '고위험 도전',
      tone: 'risk',
    };
  }
  if (equityAdd >= 2000) {
    return {
      bucket: 'risky',
      label: preModern ? '과감한 투자' : '공격 투자',
      tone: 'risk',
    };
  }
  if (cashDelta <= -2000 && !eff.buyHome && debtCut === 0 && !(eff.bioAugmentDelta ?? 0)) {
    if (eff.addFlags?.some((f) => f === 'divorced' || f === 'twilight_divorce')) {
      return {
        bucket: 'risky',
        label: year < 1991 ? '살림 정리' : '자산 분할',
        tone: 'risk',
      };
    }
    if (
      (eff.bioMaintenanceDeltaMan ?? 0) > 0 ||
      event.id.startsWith('cyber_') ||
      event.id.includes('bio')
    ) {
      return { bucket: 'balanced', label: '고액 시술', tone: 'growth' };
    }
    if (event.category === 'life') {
      return { bucket: 'risky', label: '큰돈 지출', tone: 'risk' };
    }
    return {
      bucket: 'risky',
      label: preModern ? '큰돈 승부' : '고액 승부',
      tone: 'risk',
    };
  }
  if (
    healthDelta <= -4 ||
    (eff.incomeMultiplier !== undefined &&
      eff.incomeMultiplier < 0.7 &&
      eff.setCareer !== 'retired' &&
      eff.setCareer !== 'freelancer')
  ) {
    return { bucket: 'risky', label: '과감한 도전', tone: 'risk' };
  }

  if (debtCut > 0) {
    return { bucket: 'safe', label: '부채 정리', tone: 'defense' };
  }
  if (eff.sellHome) {
    return { bucket: 'safe', label: '현금 확보', tone: 'defense' };
  }
  if ((eff.setAllocation?.cashPct ?? 0) >= 45 || (eff.incrementScamsDodged ?? 0) > 0) {
    return { bucket: 'safe', label: '현금 방어', tone: 'defense' };
  }
  if (livingDelta <= -100) {
    return { bucket: 'safe', label: '지출 절감', tone: 'defense' };
  }
  if ((eff.pensionDeltaMan ?? 0) > 0 || eff.enableReverseMortgage) {
    return {
      bucket: 'safe',
      label: year < 1988 ? '노후 대비' : '노후 방어',
      tone: 'defense',
    };
  }
  if (eff.setCareer === 'retired' || eff.setCareer === 'public_servant') {
    return { bucket: 'safe', label: '안정 선택', tone: 'defense' };
  }

  if (eff.buyHome) {
    return { bucket: 'balanced', label: '내 집 마련', tone: 'growth' };
  }
  if (
    equityAdd > 0 ||
    (eff.setAllocation &&
      (eff.setAllocation.krStockPct ?? 0) + (eff.setAllocation.usStockPct ?? 0) >= 55)
  ) {
    return {
      bucket: state.age < 20 && equityAdd > 0 ? 'risky' : 'balanced',
      label: preModern ? '실물 저축' : '자산 투자',
      tone: 'growth',
    };
  }
  if (incomeDelta > 0 || (eff.incomeMultiplier ?? 1) > 1 || windfall > 0) {
    return { bucket: 'balanced', label: '소득 기회', tone: 'growth' };
  }
  if (cashDelta > 0) {
    if (happinessDelta >= 5) {
      return { bucket: 'balanced', label: '균형 선택', tone: 'neutral' };
    }
    return {
      bucket: 'safe',
      label: state.age < 20 ? '저축 안정' : '현금 방어',
      tone: 'defense',
    };
  }
  if (eff.bioAugmentDelta && eff.bioAugmentDelta > 0) {
    return { bucket: 'balanced', label: '수명 연장', tone: 'growth' };
  }
  if (happinessDelta >= 4 && careerDelta <= 0 && literacyDelta <= 0 && cashDelta <= 0) {
    return { bucket: 'balanced', label: '여유 경험', tone: 'neutral' };
  }
  if (careerDelta >= 3 || literacyDelta >= 3 || eff.setCareer || eff.startArcId) {
    return { bucket: 'balanced', label: '성장 선택', tone: 'growth' };
  }
  if (healthDelta >= 4 || happinessDelta >= 5) {
    return { bucket: 'safe', label: '안정 회복', tone: 'defense' };
  }
  if (
    eff.relationshipDeltas ||
    eff.addFlags?.some((f) => f === 'married' || f === 'has_child' || f === 'remarried')
  ) {
    return { bucket: 'safe', label: '가족 관계', tone: 'defense' };
  }

  return { bucket: 'balanced', label: '균형 선택', tone: 'neutral' };
}
