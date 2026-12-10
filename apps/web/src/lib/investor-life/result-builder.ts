import { BIRTH_TIER_META, formatKrwMan } from './birth.js';
import { composeOpenLifeEnding } from './open-ending.js';
import type {
  BirthTierId,
  ButterflyImpact,
  EndingDefinition,
  LifeEndReason,
  LifeSimResult,
  LifeSimState,
} from './types.js';

export function estimateSameTierPercentile(birthTier: BirthTierId, netWorthMan: number): number {
  const baseline = BIRTH_TIER_META[birthTier].baselineNetWorth60Man;
  if (netWorthMan <= 0) return 96;
  const ratio = netWorthMan / Math.max(10000, baseline);
  // Smooth log-logistic percentile mapping: ratio=1.0 -> ~50%, ratio=2.0 -> ~15%, ratio=3.0 -> ~5%, ratio=0.4 -> ~84%
  const raw = 100 / (1 + Math.pow(Math.max(0.05, ratio), 2.15));
  return Math.max(1, Math.min(99, Math.round(raw)));
}

export function buildButterflyReport(state: LifeSimState): ButterflyImpact[] {
  const childhoodImpacts: ButterflyImpact[] = [];
  const arcImpacts: ButterflyImpact[] = [];
  const hasFlag = (f: string) => state.flags.includes(f);
  const { birthYear } = state.profile;

  if (hasFlag('childhood_shareholder')) {
    childhoodImpacts.push({
      habit: '열 살 세뱃돈 주식 첫 매수',
      impact: '어린 나이에 주가 변동을 직접 겪어 하락장에서도 덜 흔들리는 장기 보유 감각으로 이어졌습니다.',
    });
  }
  if (hasFlag('econ_club')) {
    childhoodImpacts.push({
      habit: '고등학교 경제 금융 동아리 활동',
      impact:
        birthYear < 1982 || state.year < 2011
          ? '재무제표와 금리를 읽는 눈이 일찍 열려 성인기 고수익 사기와 비상장 함정을 걸러내는 밑거름이 되었습니다.'
          : '재무제표와 금리를 읽는 눈이 일찍 열려 성인기 리딩방과 비상장 사기를 걸러내는 밑거름이 되었습니다.',
    });
  }
  if (hasFlag('resell_hustler')) {
    childhoodImpacts.push({
      habit:
        birthYear < 1990 || state.year < 2008
          ? '10대 물건 거래와 시세 감각 경험'
          : '10대 중고거래 리셀 경험',
      impact:
        birthYear < 1990 || state.year < 2008
          ? '가격과 마진을 계산하는 실전 감각이 쌓여 20~30대 유통 부업과 협상 역량으로 연결되었습니다.'
          : '가격과 마진을 계산하는 실전 감각이 쌓여 20~30대 커머스 부업과 협상 역량으로 연결되었습니다.',
    });
  }
  if (hasFlag('allowance_ledger')) {
    childhoodImpacts.push({
      habit: '어린 시절 선저축과 용돈 관리',
      impact: '월급이 들어오면 먼저 저축하고 남은 돈으로 생활하는 습관이 평생의 저축률을 지켜 주었습니다.',
    });
  }
  if (hasFlag('vocational_early_start')) {
    childhoodImpacts.push({
      habit:
        birthYear < 1995 || state.year < 2010
          ? '실업계고 실무 기술 트랙 선택'
          : '특성화고 실무 기술 트랙 선택',
      impact: '학자금 빚 없이 또래보다 4년 먼저 월급을 받기 시작해 초기 복리 구간을 앞당겼습니다.',
    });
  }
  if (hasFlag('top_university')) {
    childhoodImpacts.push({
      habit: '10대 후반 꾸준한 학습 역량 축적',
      impact: '20대 첫 직장 선택에서 대기업과 고소득 전문직 트랙의 문이 넓게 열렸습니다.',
    });
  }
  if (hasFlag('teen_part_time')) {
    childhoodImpacts.push({
      habit: '청소년기 주말 아르바이트 경험',
      impact: '노동 시간과 시급의 가치를 체감해 불필요한 할부와 충동 소비를 줄이는 기준이 생겼습니다.',
    });
  }
  if (hasFlag('impulse_spender')) {
    childhoodImpacts.push({
      habit: '어린 시절의 즉흥 소비 습관',
      impact: '당장의 행복감은 높았지만 성인이 된 뒤 생활비 눈높이를 낮추는 데 적지 않은 노력이 필요했습니다.',
    });
  }

  // Multi-chapter arc turning points (prioritized alongside childhood habits so completed arcs are never truncated)
  if (hasFlag('arc_startup_success') || hasFlag('arc_startup_fail')) {
    arcImpacts.push({
      habit: '공동창업과 자금난 분기',
      impact: hasFlag('arc_startup_success')
        ? '초기 자금난을 현금흐름 통제로 버텨낸 판단이 지분 매각과 큰 자산 도약으로 이어졌습니다.'
        : '매출 하락기에 보증과 비용을 줄이지 못해 폐업 정리 뒤 오랜 상환기를 지나야 했습니다.',
    });
  }
  if (hasFlag('arc_realestate_success') || hasFlag('arc_realestate_fail')) {
    arcImpacts.push({
      habit: '재건축과 분담금 분기',
      impact: hasFlag('arc_realestate_success')
        ? '금리 급등기와 분담금 고지서를 현금 여력으로 견뎌내며 새 아파트 입주까지 완주했습니다.'
        : '역전세와 분담금 압박이 겹친 해에 급매 손실을 겪으며 부동산 레버리지의 무게를 체감했습니다.',
    });
  }
  if (hasFlag('arc_global_success') || hasFlag('arc_global_fail')) {
    arcImpacts.push({
      habit: '해외 커리어와 외화 정착 분기',
      impact: hasFlag('arc_global_success')
        ? '비자와 현지 물가 고비를 넘겨 달러 급여와 해외 자산으로 국경 밖 복리 구조를 세웠습니다.'
        : '해외 경력을 접고 귀국하는 과정에서 비용과 공백을 겪었지만 국내에서 다시 기반을 다졌습니다.',
    });
  }
  if (hasFlag('arc_corporate_success') || hasFlag('arc_corporate_fail')) {
    arcImpacts.push({
      habit: '사내 라인과 조직 개편 분기',
      impact: hasFlag('arc_corporate_success')
        ? '조직 개편의 파도를 실적으로 넘기며 임원 승진과 보상 패키지까지 도달했습니다.'
        : '마흔의 희망퇴직 이후 줄어든 현금흐름에 맞춰 지출과 생계를 새로 짜야 했습니다.',
    });
  }
  if (hasFlag('arc_leverage_success') || hasFlag('arc_leverage_fail')) {
    arcImpacts.push({
      habit: '집중 투자와 레버리지 유혹 분기',
      impact: hasFlag('arc_leverage_success')
        ? '과열기의 추격 매수를 끊어내고 현금 비중과 역발상 분할 매수 원칙을 끝까지 지켰습니다.'
        : '남의 수익률을 쫓아 레버리지와 물타기에 발을 들였다가 복리의 시간을 크게 잃었습니다.',
    });
  }
  if (hasFlag('arc_family_success') || hasFlag('arc_family_fail')) {
    arcImpacts.push({
      habit: '가족 돌봄과 보증 갈림길',
      impact: hasFlag('arc_family_success')
        ? '무리한 보증을 거절하고 가족 간 돌봄 비용을 투명하게 나눠 노후와 가족을 함께 지켰습니다.'
        : '가족 지원에 본인 은퇴 자금을 먼저 쓰느라 예순을 앞둔 노후 준비가 얇아졌습니다.',
    });
  }
  if (hasFlag('arc_side_success') || hasFlag('arc_side_fail')) {
    arcImpacts.push({
      habit: '부업 검증과 1인 사업 독립 분기',
      impact: hasFlag('arc_side_success')
        ? '퇴근 뒤 검증한 고객 기반을 안고 독립해 월급 밖에서 꾸준한 현금흐름을 세웠습니다.'
        : '고정비와 임대료 부담을 안고 확장했다가 사업 정리 비용을 감당해야 했습니다.',
    });
  }
  if (hasFlag('arc_dividend_success') || hasFlag('arc_dividend_fail')) {
    arcImpacts.push({
      habit: '배당 현금흐름 파이프라인 설계 분기',
      impact: hasFlag('arc_dividend_success')
        ? '분배율 함정을 피하고 배당 성장과 절세 계좌를 쌓아 두 번째 월급 구조를 완성했습니다.'
        : '높은 분배율에 끌려 들어간 상품의 원금 하락으로 배당 전략의 한계를 체감했습니다.',
    });
  }
  if (hasFlag('arc_pivot_success') || hasFlag('arc_pivot_fail')) {
    arcImpacts.push({
      habit: '마흔의 전문 자격과 제2 커리어 전환 분기',
      impact: hasFlag('arc_pivot_success')
        ? '수험과 전환의 고비를 끝까지 넘겨 마흔 이후에도 오래 일할 전문 기반을 세웠습니다.'
        : '자격 전환 과정에서 소득 공백을 겪은 뒤 현실적인 생계 구조로 재정비했습니다.',
    });
  }
  if (hasFlag('arc_value_success') || hasFlag('arc_value_fail')) {
    arcImpacts.push({
      habit: '개별 저평가 기업 집중 발굴 분기',
      impact: hasFlag('arc_value_success')
        ? '실적과 사업 구조를 믿고 반토막 하락 구간을 버텨내며 큰 장기 수익을 거뒀습니다.'
        : '저평가로 보였던 기업이 장기 부진에 빠지면서 분산 투자 기준을 다시 세웠습니다.',
    });
  }

  const familyImpacts: ButterflyImpact[] = [];
  if (hasFlag('twilight_divorce')) {
    familyImpacts.push({
      habit: state.year >= 1991 ? '노년기 황혼 이혼과 자산 분할' : '노년기 황혼 이혼과 살림 정리',
      impact: '은퇴 이후 자산과 노후 살림을 나누며 남은 생애를 홀로 다시 설계하는 큰 변곡점이 되었습니다.',
    });
  } else if (hasFlag('jolhon_living')) {
    familyImpacts.push({
      habit: state.year >= 2015 ? '은퇴 이후 졸혼과 별거 선택' : '은퇴 이후 노년 별거 선택',
      impact: '자산을 쪼개지 않고 각자의 공간을 확보해 노년의 정서와 가계를 함께 지켰습니다.',
    });
  } else if (hasFlag('remarried')) {
    familyImpacts.push({
      habit: '이혼 이후 재혼과 가계 재편',
      impact: '중년의 살림 분할 충격을 딛고 새 동반자와 가계를 다시 세우며 현금흐름을 회복했습니다.',
    });
  } else if (hasFlag('divorced')) {
    familyImpacts.push({
      habit: state.year >= 1991 ? '중년 이혼과 재산 분할' : '중년 이혼과 살림 정리',
      impact: hasFlag('has_child')
        ? state.year >= 1995
          ? '공동 자산 분할과 양육 부담을 안고 한부모로 생활비와 자산을 다시 일으켜야 했습니다.'
          : '살림 정리와 양육 부담을 안고 홀로 아이를 키우며 가계를 다시 일으켜야 했습니다.'
        : state.year >= 1995
          ? '공동 자산 분할 뒤 1인 가계 구조에 맞춰 지출과 자산 전략을 전면 재정비했습니다.'
          : '살림 정리 뒤 홀로 사는 구조에 맞춰 지출과 저축 계획을 전면 재정비했습니다.',
    });
  } else if (hasFlag('dink_couple') && hasFlag('married') && !hasFlag('has_child')) {
    familyImpacts.push({
      habit: state.year >= 2000 ? '자녀 없는 딩크 가계 선택' : '자녀 없는 부부 중심 가계 선택',
      impact: '양육비 대신 맞벌이 저축 여력을 장기 자산에 집중해 자산 곡선의 기울기를 끌어올렸습니다.',
    });
  } else if (hasFlag('cohabiting_partner') && !hasFlag('married')) {
    familyImpacts.push({
      habit: state.year >= 2000 ? '동거 공동체와 생활비 분담 선택' : '가까운 인연과의 공동 살림 선택',
      impact: '법적 혼인 대신 생활 공간과 지출을 나누며 정서적 안정과 낮은 고정비를 함께 지켰습니다.',
    });
  } else if (hasFlag('single_by_choice') && !hasFlag('married')) {
    familyImpacts.push({
      habit: state.year >= 1995 ? '비혼 1인 가구 자립 선택' : '홀로서기 자립 선택',
      impact: '낮은 고정비와 높은 기동력을 유지하며 혼자 힘으로 주거와 노후 기반을 쌓았습니다.',
    });
  }

  const familySlots = familyImpacts.length > 0 ? 1 : 0;
  const maxArcSlots = Math.min(arcImpacts.length, Math.max(1, 3 - familySlots));
  const maxChildhoodSlots = Math.max(1, 4 - maxArcSlots - familySlots);
  const combined = [
    ...childhoodImpacts.slice(0, maxChildhoodSlots),
    ...arcImpacts.slice(0, maxArcSlots),
    ...familyImpacts.slice(0, familySlots),
  ].slice(0, 4);
  const impacts = combined;

  if (impacts.length === 0) {
    impacts.push({
      habit: '10대 시절의 균형 잡힌 일상과 휴식',
      impact: '과도한 경쟁에 지치지 않고 기초 체력과 평온한 성격을 지켜 50년 장기전을 완주하는 밑거름이 되었습니다.',
    });
  }

  return impacts;
}

export function buildLifeSimResultWithEnding(
  state: LifeSimState,
  endReason: LifeEndReason,
  ending: EndingDefinition,
): LifeSimResult {
  const openEnding = composeOpenLifeEnding(state, endReason);
  const finalFinancialAssetsMan =
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
  const finalHomeEquityMan = state.homeValueMan - state.mortgageDebtMan;
  const finalDebtMan = state.mortgageDebtMan + state.otherDebtMan;
  const finalNetWorthMan = finalFinancialAssetsMan + finalHomeEquityMan - state.otherDebtMan;
  const peakNetWorthMan = state.netWorthHistory.reduce(
    (max, pt) => Math.max(max, pt.netWorthMan),
    finalNetWorthMan,
  );
  const sameTierBaselineMan = BIRTH_TIER_META[state.profile.birthTier].baselineNetWorth60Man;
  const estimatedTopPercentile = estimateSameTierPercentile(
    state.profile.birthTier,
    finalNetWorthMan,
  );

  const diffMan = finalNetWorthMan - sameTierBaselineMan;
  const peerComparisonLine =
    diffMan >= 0
      ? `같은 출발선(${BIRTH_TIER_META[state.profile.birthTier].shortLabel}) 평균 대비 ${formatKrwMan(diffMan)} 더 쌓아 상위 ${estimatedTopPercentile}% 구간에 도달했습니다.`
      : `같은 출발선(${BIRTH_TIER_META[state.profile.birthTier].shortLabel}) 평균보다 ${formatKrwMan(Math.abs(diffMan))} 낮은 상위 ${estimatedTopPercentile}% 구간으로 마무리했습니다.`;

  const keyMilestones = state.chronicle.filter((c) => c.isMilestone).slice(0, 8);

  return {
    ending,
    openEnding,
    endReason,
    finalAge: state.age,
    finalYear: state.year,
    turnCount: state.turnCount,
    investDepth: state.investDepth,
    bioAugmentLevel: state.bioAugmentLevel,
    finalNetWorthMan,
    peakNetWorthMan,
    finalFinancialAssetsMan,
    finalHomeEquityMan,
    finalDebtMan,
    sameTierBaselineMan,
    estimatedTopPercentile,
    peerComparisonLine,
    butterflyEffects: buildButterflyReport(state),
    keyMilestones,
    ledger: state.ledger,
  };
}

/**
 * Browser-safe result builder that composes the full v2 Open Ending, butterfly report,
 * milestones, and peer percentile without bundling the unused v1 60-ending prose table.
 */
export function buildClientLifeSimResult(
  state: LifeSimState,
  endReason: LifeEndReason,
): LifeSimResult {
  const openEnding = composeOpenLifeEnding(state, endReason);
  const clientEndingStub: EndingDefinition = {
    id: 'steady_ordinary_life',
    category: 'general',
    categoryLabel: openEnding.lifeAxisLabel,
    title: openEnding.title,
    summary: openEnding.subtitle,
    narrative: openEnding.paragraphs.join(' '),
    unlockHint: '',
  };
  return buildLifeSimResultWithEnding(state, endReason, clientEndingStub);
}
