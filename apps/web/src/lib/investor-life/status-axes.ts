import { computeStateNetWorthMan } from './era-context.js';
import type { LifeSimState } from './types.js';

export type RelationshipTone = 'strong' | 'steady' | 'thin';
export type CreditTone = 'prime' | 'steady' | 'caution' | 'warning';
export type StanceId = 'saver' | 'balanced' | 'compound' | 'real_estate' | 'aggressive';

export interface LifeStatusProfile {
  /** Whether the character has reached adult age (>= 20) where life status tags apply */
  isAdult: boolean;
  /** Latent relationship & social ties score (0~100) */
  ties: number;
  tiesTone: RelationshipTone;
  /** Era-authentic relationship status label (null when age < 20) */
  relationshipLabel: string | null;
  relationshipSummary: string;
  /** Latent credit & financial reliability score (0~100) */
  credit: number;
  creditTone: CreditTone;
  /** Era-authentic credit standing label (null when age < 20) */
  creditLabel: string | null;
  creditSummary: string;
  /** Mortgage / borrowing rate adjustment in percentage points (-0.35 ~ +0.75) */
  mortgageRateAdjustPct: number;
  /** Latent risk appetite score (0~100) */
  riskAppetite: number;
  stanceId: StanceId;
  /** Era-authentic asset & investment stance label (null when age < 20) */
  stanceLabel: string | null;
  stanceSummary: string;
}

function clampScore(val: number): number {
  if (!Number.isFinite(val)) return 50;
  return Math.max(0, Math.min(100, Math.round(val)));
}

function resolveRelationshipLabel(state: LifeSimState): string | null {
  if (state.age < 20) return null;
  const has = (f: string) => state.flags.includes(f);
  const year = state.year;

  if (has('jolhon_living')) {
    return year >= 2015 ? '졸혼' : '노년 별거';
  }
  if (has('twilight_divorce')) {
    return '황혼 이혼';
  }
  if (has('married')) {
    if (has('has_child')) return has('remarried') ? '재혼 가정' : '기혼 자녀';
    if (has('dink_couple')) return year >= 2000 ? '기혼 딩크' : '부부 둘';
    return has('remarried') ? '재혼' : '기혼';
  }
  if (has('cohabiting_partner')) {
    return year >= 2000 ? '동거' : '사실혼';
  }
  if (has('divorced')) {
    if (has('has_child')) return year >= 1995 ? '한부모' : '홀로 양육';
    return '이혼 후 자립';
  }
  if (has('single_by_choice')) {
    return year >= 1995 ? '비혼' : '독신';
  }
  return '미혼';
}

const TIES_FLAG_DELTAS: readonly (readonly [string, number])[] = [
  ['married', 12],
  ['has_child', 8],
  ['family_care_pillar', 9],
  ['grandchild_supported', 7],
  ['arc_family_success', 10],
  ['angel_backer', 6],
  ['charity_donor', 5],
  ['spouse_conflict_strained', -12],
  ['twilight_divorce', -8],
  ['arc_fam_drained', -6],
];

const CREDIT_FLAG_DELTAS: readonly (readonly [string, number])[] = [
  ['pension_disciplined', 6],
  ['scam_cautious', 5],
  ['debt_rebuilder', 6],
  ['avoided_student_loan', 4],
  ['margin_addicted', -14],
  ['bankruptcy_rehab_done', -14],
  ['arc_startup_insolvent', -14],
  ['bio_maintenance_unpaid', -10],
];

function sumFlagDeltas(flags: readonly string[], pairs: readonly (readonly [string, number])[]): number {
  let acc = 0;
  for (const [f, d] of pairs) {
    if (flags.includes(f)) acc += d;
  }
  return acc;
}

function computeTiesScore(state: LifeSimState): number {
  const has = (f: string) => state.flags.includes(f);
  let score = 48 + sumFlagDeltas(state.flags, TIES_FLAG_DELTAS);

  if (state.profile.trait === 'social') score += 16;
  else if (state.profile.trait === 'cautious') score += 4;
  else if (state.profile.trait === 'competitive') score -= 4;

  // Happiness carries emotional & relational warmth
  score += Math.round((state.stats.happiness - 55) * 0.35);

  if (has('married')) {
    if (has('remarried')) score += 4;
    if (has('dink_couple')) score += 5;
  } else {
    if (has('cohabiting_partner')) score += 7;
    if (has('divorced')) score -= 10;
  }
  if (has('burnout_warning') && state.stats.happiness < 55) score -= 7;

  const familyRipples = state.ledger.activeRipples.filter((r) => r.category === 'family').length;
  score += Math.min(10, familyRipples * 3);

  // Live core relationships closeness (4~6 named people) feeds directly into social ties
  if (state.relationships && state.relationships.length > 0) {
    const activeRel = state.relationships.filter((m) => m.status === 'active');
    if (activeRel.length > 0) {
      const avgCloseness =
        activeRel.reduce((acc, m) => acc + m.closeness, 0) / activeRel.length;
      score += Math.max(-10, Math.min(12, Math.round((avgCloseness - 60) * 0.28)));
    }
  }

  return clampScore(score);
}

function computeCreditScore(state: LifeSimState): number {
  let score = 58 + sumFlagDeltas(state.flags, CREDIT_FLAG_DELTAS);

  if (state.profile.trait === 'cautious') score += 9;
  else if (state.profile.trait === 'number_sense') score += 6;

  // Financial literacy & stability lift reliability
  score += Math.round((state.stats.literacy - 50) * 0.32);

  if (state.homeOwnedYears >= 5) score += Math.min(10, Math.floor(state.homeOwnedYears / 3));
  if (state.scamsDodged > 0) score += Math.min(6, state.scamsDodged * 3);

  // Debt pressure & delinquency drag credit down
  const totalDebtMan = Math.max(0, state.mortgageDebtMan + state.otherDebtMan);
  const incomeBase = Math.max(2400, state.annualIncomeMan, state.annualPensionMan);
  const dti = totalDebtMan / incomeBase;
  if (dti >= 6) score -= 16;
  else if (dti >= 3.5) score -= 9;
  else if (dti >= 2) score -= 4;
  else if (totalDebtMan === 0 && state.age >= 25) score += 6;

  if (state.otherDebtMan >= 8000) score -= 24;
  else if (state.otherDebtMan >= 4000) score -= 15;
  else if (state.otherDebtMan >= 1500) score -= 8;

  if (state.pendingBankruptcyRehab) score -= 34;

  const netWorthMan = computeStateNetWorthMan(state);
  if (netWorthMan < -3000) score -= 15;
  else if (netWorthMan < 0) score -= 7;

  return clampScore(score);
}

const mkCredit = (tone: CreditTone, label: string | null, summary: string, rateAdjustPct: number) => ({
  tone,
  label,
  summary,
  rateAdjustPct,
});

function resolveCreditLabel(credit: number, year: number, isAdult: boolean) {
  if (!isAdult) {
    return mkCredit('steady', null, '성인이 된 뒤 소득과 부채 관리에 따라 신뢰가 쌓입니다.', 0);
  }
  const modern = year >= 1998;
  if (credit >= 76) {
    return mkCredit(
      'prime',
      modern ? '신용 우량' : '신뢰 탄탄',
      modern
        ? '부채 관리가 깔끔해 대출 금리 우대와 대환 협상에 유리합니다.'
        : '거래와 살림 신뢰가 탄탄해 자금 융통 조건이 유리합니다.',
      -0.35,
    );
  }
  if (credit >= 50) {
    return mkCredit('steady', modern ? '신용 보통' : '살림 무난', '소득 대비 부채가 무리 없는 수준에서 유지되고 있습니다.', 0);
  }
  if (credit >= 30) {
    return mkCredit('caution', modern ? '부채 주의' : '빚 부담', '대출 비중이 커져 금리 상승기에 이자 압박이 빨라질 수 있습니다.', 0.35);
  }
  return mkCredit('warning', modern ? '신용 경고' : '채무 위기', '높은 부채와 연체 이력 탓에 추가 대출 금리가 불리해집니다.', 0.75);
}

const mkStance = (riskAppetite: number, stanceId: StanceId, label: string | null, summary: string) => ({
  riskAppetite,
  stanceId,
  label,
  summary: label ? `${summary} 성향입니다.` : summary,
});

function resolveAssetStance(state: LifeSimState) {
  const has = (f: string) => state.flags.includes(f);
  const { cashPct, krStockPct, usStockPct, highRiskPct } = state.allocation;
  const equityPct = krStockPct + usStockPct;
  const stocksMan = state.krStockMan + state.usStockMan;

  let riskAppetite = Math.round(
    highRiskPct * 1.6 + equityPct * 0.62 - cashPct * 0.25 + state.investDepth * 0.22,
  );
  if (state.profile.trait === 'competitive' || state.profile.trait === 'curious') {
    riskAppetite += 6;
  } else if (state.profile.trait === 'cautious') {
    riskAppetite -= 8;
  }
  if (has('margin_addicted')) riskAppetite += 18;
  if (has('scam_cautious')) riskAppetite -= 5;
  riskAppetite = clampScore(riskAppetite);

  if (state.age < 20) {
    return mkStance(riskAppetite, 'balanced', null, '20세 이후 저축과 투자 선택이 쌓이며 자산 성향이 드러납니다.');
  }

  const modern = state.year >= 1975;
  if (highRiskPct >= 20 || has('margin_addicted') || riskAppetite >= 76) {
    return mkStance(riskAppetite, 'aggressive', '공격 투자형', '변동성이 큰 자산과 기회를 적극 노리며 수익 폭을 키우는');
  }
  if (
    state.housing === 'owner' &&
    state.homeValueMan > 0 &&
    (!modern || state.homeValueMan >= Math.max(15000, stocksMan * 1.35))
  ) {
    return mkStance(riskAppetite, 'real_estate', modern ? '부동산 중심형' : '집 중심형', '내 집과 실물 자산에 무게를 두고 생활 기반을 다지는');
  }
  if (cashPct >= 55 && state.investDepth < 32) {
    return mkStance(riskAppetite, 'saver', modern ? '저축 안정형' : '저축 중심형', '현금과 안전 자산 비중을 높게 지키며 원금 손실을 피하는');
  }
  if (modern && equityPct >= 55 && (stocksMan >= 3000 || state.investDepth >= 34)) {
    return mkStance(riskAppetite, 'compound', '복리 분산형', '국내외 자산에 꾸준히 나눠 담으며 장기 복리를 쌓는');
  }
  return mkStance(riskAppetite, 'balanced', modern ? '균형 관리형' : '실물 균형형', '현금 완충과 자산 증식 사이에서 무리 없는 균형을 지키는');
}

/**
 * Pure deterministic derivation of the 3 hidden/status axes (관계 · 신용 · 자산 성향)
 * without adding extra gauge clutter to the 4-stat mobile HUD.
 */
export function deriveLifeStatusProfile(state: LifeSimState): LifeStatusProfile {
  const isAdult = state.age >= 20;
  const ties = computeTiesScore(state);
  const tiesTone: RelationshipTone = ties >= 68 ? 'strong' : ties >= 40 ? 'steady' : 'thin';
  const relationshipLabel = resolveRelationshipLabel(state);
  const relationshipSummary = !isAdult
    ? '성장하며 가족과 주변 관계의 밑바탕이 형성됩니다.'
    : tiesTone === 'strong'
      ? '가족과 주변 인맥의 신뢰가 두터워 이직과 위기 국면에 큰 힘이 됩니다.'
      : tiesTone === 'steady'
        ? '일상적인 가족과 지인 관계를 무난하게 이어 가고 있습니다.'
        : '혼자 감당하는 비중이 커져 정서적 여유와 주변 소통을 챙길 필요가 있습니다.';

  const credit = computeCreditScore(state);
  const creditInfo = resolveCreditLabel(credit, state.year, isAdult);
  const stanceInfo = resolveAssetStance(state);

  return {
    isAdult,
    ties,
    tiesTone,
    relationshipLabel,
    relationshipSummary,
    credit,
    creditTone: creditInfo.tone,
    creditLabel: creditInfo.label,
    creditSummary: creditInfo.summary,
    mortgageRateAdjustPct: creditInfo.rateAdjustPct,
    riskAppetite: stanceInfo.riskAppetite,
    stanceId: stanceInfo.stanceId,
    stanceLabel: stanceInfo.label,
    stanceSummary: stanceInfo.summary,
  };
}
