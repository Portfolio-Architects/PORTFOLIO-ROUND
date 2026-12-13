import { formatKrwMan, REGION_META } from './birth.js';
import {
  canAffordHomeHub,
  computeDebtRepayPlan,
  computeLiquidMan,
  computePensionPlanSpec,
  type HubEventEligibilityFn,
} from './hub-actions-shared.js';
import { getRelationCloseness, getRelationshipById } from './relationships.js';
import { withParticle } from './story-immersion.js';
import type { HubActionView, HubAxisId, LifeSimState } from './types.js';

function getCareerAxisActions(
  state: LifeSimState,
  canTriggerEvent?: HubEventEligibilityFn,
): HubActionView[] {
  const used = new Set(state.usedActionIdsThisPeriod);
  const { career, age, year } = state;
  const actions: HubActionView[] = [];

  if (career === 'student' || career === 'infant') {
    actions.push({
      id: 'career_work_hard',
      axis: 'career',
      label: year < 1975 ? '학업과 기술 익히기에 매달리기' : '전공 공부와 취업 준비 집중하기',
      subtitle: '일 실력과 돈 감각을 끌어올리고 체력을 조금 씁니다',
      alreadyUsed: used.has('career_work_hard'),
    });
    actions.push({
      id: 'career_first_job',
      axis: 'career',
      label: year < 1975 ? '첫 일자리 구해 사회에 나가기' : '첫 직장 공채와 입사 도전하기',
      subtitle:
        year < 1975
          ? '학생을 마치고 첫 소득과 일터 선배 인연을 엽니다'
          : '학생을 마치고 연봉과 직장 멘토 인연을 엽니다',
      alreadyUsed: used.has('career_first_job'),
    });
    actions.push({
      id: 'career_side_hustle',
      axis: 'career',
      label: year < 1975 ? '방과 후 상점 일손 거들기' : '아르바이트로 종잣돈 모으기',
      subtitle: '당장 쓸 현금과 현장 감각을 함께 챙깁니다',
      alreadyUsed: used.has('career_side_hustle'),
    });
    actions.push({
      id: 'career_rest',
      axis: 'career',
      label: '숨 고르며 푹 쉬어 가기',
      subtitle: '건강과 행복을 회복하고 피로를 털어 냅니다',
      costLabel: '무비용 휴식',
      alreadyUsed: used.has('career_rest'),
    });
    return actions;
  }

  if (career === 'retired') {
    actions.push({
      id: 'career_work_hard',
      axis: 'career',
      label: '경험을 살린 자문과 소일거리 하기',
      subtitle: '적당한 일거리로 용돈과 활력을 챙깁니다',
      alreadyUsed: used.has('career_work_hard'),
    });
    if (age < 74) {
      actions.push({
        id: 'career_pivot_independent',
        axis: 'career',
        label: year < 1980 ? '작은 가게로 다시 일 시작하기' : '1인 자문 일로 현역 복귀하기',
        subtitle: '은퇴 생활을 잠시 접고 근로 소득을 다시 엽니다',
        costLabel: state.cashMan >= 600 ? '-450만' : '소자본 복귀',
        alreadyUsed: used.has('career_pivot_independent'),
      });
    }
    actions.push({
      id: 'career_rest',
      axis: 'career',
      label: '여유로운 휴식과 취미 시간 보내기',
      subtitle: '건강과 마음의 평온을 지킵니다',
      costLabel: '무비용 휴식',
      alreadyUsed: used.has('career_rest'),
    });
    return actions;
  }

  // Active working adult
  actions.push({
    id: 'career_work_hard',
    axis: 'career',
    label:
      career === 'startup_founder' || career === 'freelancer'
        ? '거래처 영업과 매출 확대에 매달리기'
        : '핵심 프로젝트에 몰입해 성과 내기',
    subtitle:
      year < 1975
        ? '일 실력과 상여금 기회를 얻고 체력이 조금 빠집니다'
        : '일 실력과 성과급 기회를 얻고 체력이 조금 빠집니다',
    alreadyUsed: used.has('career_work_hard'),
  });

  const mentorCloseness = getRelationCloseness(state.relationships, 'mentor');
  actions.push({
    id: 'career_negotiate_raise',
    axis: 'career',
    label:
      career === 'startup_founder' || career === 'freelancer'
        ? '단가 인상과 사업 수익성 끌어올리기'
        : year < 1975
          ? '급여 인상과 승진 기회 두드리기'
          : '연봉 협상과 승진 기회 두드리기',
    subtitle:
      mentorCloseness >= 70
        ? year < 1975
          ? '일터 선배의 신뢰가 뒷받침되어 성공 확률이 높아졌습니다'
          : '멘토의 신뢰가 뒷받침되어 성공 확률이 높아졌습니다'
        : '현재 일 실력과 시장 분위기를 바탕으로 보상을 높입니다',
    alreadyUsed: used.has('career_negotiate_raise'),
  });

  if (age < 60) {
    if (career !== 'professional') {
      const needsProJump = career === 'conglomerate' || career === 'tech_it';
      const corpEligible = needsProJump
        ? state.stats.career >= 78 && state.stats.literacy >= 64
        : state.stats.career >= 46;
      const corpUsed = used.has('career_pivot_corporate');
      actions.push({
        id: 'career_pivot_corporate',
        axis: 'career',
        label: needsProJump
          ? '전문직 자격과 핵심 보직으로 체급 올리기'
          : year < 1975
            ? '더 큰 상사나 관청 자리로 옮기기'
            : '조건 좋은 회사나 전문 직군으로 이직하기',
        subtitle:
          corpUsed || corpEligible
            ? year < 1975
              ? '경력을 발판 삼아 더 나은 처우의 자리로 옮깁니다'
              : '경력을 발판 삼아 더 높은 연봉 직군으로 옮깁니다'
            : needsProJump
              ? '일 실력 78과 돈 감각 64 이상이 되면 전문직 문이 열립니다'
              : '일 실력 46 이상이 되면 이직 문이 열립니다',
        disabled: !corpUsed && !corpEligible,
        disabledReason:
          corpUsed || corpEligible
            ? undefined
            : needsProJump
              ? '일 실력 78, 돈 감각 64 이상 필요'
              : '일 실력 46 이상 필요',
        alreadyUsed: corpUsed,
      });
    }

    const willIgniteStartup =
      career !== 'startup_founder' &&
      career !== 'freelancer' &&
      year >= 1975 &&
      age >= 26 &&
      age <= 36 &&
      state.stats.career >= 52 &&
      state.cashMan >= 1200 &&
      state.activeArcIds.length < 2 &&
      !state.activeArcIds.includes('arc_startup') &&
      !state.seenEventIds.includes('arc_startup_s1_founding') &&
      (canTriggerEvent ? canTriggerEvent('arc_startup_s1_founding') : false);

    if (career !== 'freelancer') {
      const indepEligible =
        career === 'startup_founder' || willIgniteStartup || (age >= 24 && state.stats.career >= 48);
      const indepUsed = used.has('career_pivot_independent');
      actions.push({
        id: 'career_pivot_independent',
        axis: 'career',
        label:
          career === 'startup_founder'
            ? '사업체 안정화와 신규 투자 유치하기'
            : year < 1980
              ? '내 이름으로 작은 가게 독립 준비하기'
              : '내 사업이나 프리랜서 독립 도전하기',
        subtitle:
          career === 'startup_founder'
            ? '운영 자금을 확보하고 사업 기반을 차근차근 다집니다'
            : indepUsed || indepEligible
              ? '월급 밖에서 내 이름으로 소득을 만드는 길로 전환합니다'
              : '24세 이상이며 일 실력 48을 쌓으면 독립 길이 열립니다',
        costLabel:
          !indepEligible || career === 'startup_founder' || willIgniteStartup
            ? undefined
            : state.cashMan >= 600
              ? '-450만'
              : '소자본 독립',
        disabled: !indepUsed && !indepEligible,
        disabledReason: indepUsed || indepEligible ? undefined : '24세 이상, 일 실력 48 이상 필요',
        alreadyUsed: indepUsed,
      });
    }
  }

  actions.push({
    id: 'career_side_hustle',
    axis: 'career',
    label:
      year < 1975
        ? '주말 장터 일손과 부업 챙기기'
        : year < 2006
          ? '주말 과외와 부업으로 부수입 모으기'
          : '퇴근 후 부업과 지식 수익 만들기',
    subtitle: '현금 흐름을 보태는 대신 피로가 조금 쌓입니다',
    alreadyUsed: used.has('career_side_hustle'),
  });

  if (age >= 52) {
    actions.push({
      id: 'career_retire_now',
      axis: 'career',
      label: '일터를 정리하고 은퇴 생활 시작하기',
      subtitle: '근로 소득은 멈추고 건강과 남은 시간을 우선합니다',
      alreadyUsed: used.has('career_retire_now'),
    });
  } else {
    actions.push({
      id: 'career_rest',
      axis: 'career',
      label: '일에서 손 떼고 휴가 다녀오기',
      subtitle: '체력과 행복을 크게 회복하고 번아웃을 예방합니다',
      costLabel: state.cashMan >= 220 ? '-180만' : '무비용 휴식',
      alreadyUsed: used.has('career_rest'),
    });
  }

  return actions;
}

function getAssetsAxisActions(state: LifeSimState): HubActionView[] {
  const used = new Set(state.usedActionIdsThisPeriod);
  const actions: HubActionView[] = [];
  const debtPlan = computeDebtRepayPlan(state);
  const { totalDebt, liquid } = debtPlan;
  const homeCheck = canAffordHomeHub(state);

  if (totalDebt > 0) {
    const repayUsed = used.has('assets_repay_debt');
    actions.push({
      id: 'assets_repay_debt',
      axis: 'assets',
      label: '고금리 대출부터 중도 상환하기',
      subtitle: repayUsed
        ? '이자 부담을 줄이고 신용을 높였습니다'
        : debtPlan.canRepay
          ? `${debtPlan.usesInvestments ? '보유 자산을 정리해' : '현금으로'} 약 ${formatKrwMan(debtPlan.repayAmt, { compact: true })} 빚을 갚고 신용을 높입니다`
          : '상환할 현금이나 유동 자산이 아직 부족합니다',
      costLabel:
        !repayUsed && debtPlan.canRepay
          ? `부채 -${formatKrwMan(debtPlan.repayAmt, { compact: true })}`
          : undefined,
      disabled: !repayUsed && !debtPlan.canRepay,
      disabledReason:
        repayUsed || debtPlan.canRepay
          ? undefined
          : '현금 200만 원 또는 유동 자산 500만 원 이상 필요',
      alreadyUsed: repayUsed,
    });
  }

  if (state.housing === 'owner') {
    actions.push({
      id: 'assets_sell_home',
      axis: 'assets',
      label: '보유 주택 매도 후 전세로 전환하기',
      subtitle: `시세 ${formatKrwMan(state.homeValueMan, { compact: true })} 주택을 정리해 현금을 확보합니다`,
      alreadyUsed: used.has('assets_sell_home'),
    });
  } else {
    actions.push({
      id: 'assets_buy_home',
      axis: 'assets',
      label: `${REGION_META[state.currentRegion].shortLabel} 내 집 마련하기`,
      subtitle: homeCheck.canBuy
        ? `평균 시세 ${formatKrwMan(homeCheck.priceMan, { compact: true })}, 자기자본 ${formatKrwMan(homeCheck.requiredDownMan, { compact: true })}`
        : `필요 자기자본 ${formatKrwMan(homeCheck.requiredDownMan, { compact: true })} 또는 소득 한도 부족`,
      disabled: !homeCheck.canBuy,
      disabledReason: homeCheck.canBuy ? undefined : '자기자본 또는 대출 여력 부족',
      alreadyUsed: used.has('assets_buy_home'),
    });
  }

  if (state.housing === 'parents') {
    actions.push({
      id: 'assets_move_independent',
      axis: 'assets',
      label: state.year < 1960 ? '부모님 댁에서 나와 셋방 얻기' : '부모님 댁에서 독립해 자취 시작하기',
      subtitle: '주거비는 늘지만 자립심과 일상의 자유가 커집니다',
      costLabel: state.cashMan >= 300 ? '-220만' : '최소 보증금',
      alreadyUsed: used.has('assets_move_independent'),
    });
  } else if (state.housing === 'monthly_rent' && liquid >= 4500) {
    actions.push({
      id: 'assets_upgrade_jeonse',
      axis: 'assets',
      label: '월세에서 전세로 갈아타기',
      subtitle: '매년 빠져나가는 주거비 부담을 한결 낮춥니다',
      alreadyUsed: used.has('assets_upgrade_jeonse'),
    });
  }

  if (
    (state.currentRegion === 'rural_town' || state.currentRegion === 'regional_metro') &&
    state.age >= 20 &&
    state.age <= 42
  ) {
    actions.push({
      id: 'assets_move_seoul',
      axis: 'assets',
      label: '서울 수도권으로 상경해 기회 넓히기',
      subtitle:
        state.housing === 'owner'
          ? '보유 집을 정리해 전세로 옮기며 서울 수도권에서 일자리 기회를 넓힙니다'
          : '생활비는 오르지만 일자리와 소득 상승 폭이 커집니다',
      costLabel: state.cashMan >= 450 ? '-350만' : '소액 이사',
      alreadyUsed: used.has('assets_move_seoul'),
    });
  } else if (state.currentRegion !== 'rural_town' && state.age >= 45) {
    actions.push({
      id: 'assets_move_rural',
      axis: 'assets',
      label: '지방 중소도시로 내려가 생활비 낮추기',
      subtitle:
        state.housing === 'owner'
          ? '보유 집을 정리해 전세로 옮기며 지방에서 고정비를 크게 낮춥니다'
          : '고정비를 크게 줄이고 건강과 여유를 되찾습니다',
      alreadyUsed: used.has('assets_move_rural'),
    });
  }

  if (state.annualLivingCostMan > 1850) {
    actions.push({
      id: 'assets_trim_budget',
      axis: 'assets',
      label: '고정 지출과 생활비 구조 다듬기',
      subtitle: '매년 쓰는 생활비를 줄여 저축 여력을 넓힙니다',
      alreadyUsed: used.has('assets_trim_budget'),
    });
  }

  if (state.age >= 60 && state.housing === 'owner' && !state.reverseMortgageActive && state.year >= 2007) {
    actions.push({
      id: 'assets_reverse_mortgage',
      axis: 'assets',
      label: '주택연금 가입해 노후 생활비 확보하기',
      subtitle: '집에 계속 살면서 매년 안정적인 노후 현금을 받습니다',
      alreadyUsed: used.has('assets_reverse_mortgage'),
    });
  } else if (state.age >= 30 && state.age < 65) {
    const pensionSpec = computePensionPlanSpec(state);
    const pensionUsed = used.has('assets_pension_plan');
    const prePensionEra = state.year < 1988;
    actions.push({
      id: 'assets_pension_plan',
      axis: 'assets',
      label: prePensionEra ? '노후 대비 장기 저축 따로 떼어 두기' : '노후 연금과 배당 현금흐름 점검하기',
      subtitle:
        pensionUsed || pensionSpec.canPlan
          ? prePensionEra
            ? '은퇴 뒤 매년 쓸 장기 저축 기반을 미리 키웁니다'
            : '은퇴 뒤 매년 들어올 연금 기반을 미리 키웁니다'
          : pensionSpec.capped
            ? prePensionEra
              ? '노후 대비 장기 저축 기반을 충분히 쌓아 두었습니다'
              : '노후 연금과 장기 저축 기반을 충분히 쌓아 두었습니다'
            : '적립할 현금이 아직 부족합니다',
      costLabel: !pensionUsed && pensionSpec.canPlan ? `-${pensionSpec.costMan}만` : undefined,
      disabled: !pensionUsed && !pensionSpec.canPlan,
      disabledReason:
        pensionUsed || pensionSpec.canPlan
          ? undefined
          : pensionSpec.capped
            ? prePensionEra
              ? '노후 저축 기반 충분히 확보됨'
              : '연금 기반 충분히 확보됨'
            : '현금 150만 원 이상 필요',
      alreadyUsed: pensionUsed,
    });
  }

  return actions;
}

function getRelationsAxisActions(
  state: LifeSimState,
  canTriggerEvent?: HubEventEligibilityFn,
): HubActionView[] {
  const used = new Set(state.usedActionIdsThisPeriod);
  const actions: HubActionView[] = [];
  const has = (f: string) => state.flags.includes(f);

  const mother = getRelationshipById(state.relationships, 'mother');
  const father = getRelationshipById(state.relationships, 'father');
  const friend = getRelationshipById(state.relationships, 'friend');
  const mentor = getRelationshipById(state.relationships, 'mentor');
  const partner = getRelationshipById(state.relationships, 'partner');
  const child = getRelationshipById(state.relationships, 'child');

  if (partner && partner.status === 'active') {
    actions.push({
      id: 'rel_date_partner',
      axis: 'relations',
      targetRelationId: 'partner',
      label: has('married')
        ? `${withParticle(partner.name, 'waGwa')} 저녁 식사하며 속마음 나누기`
        : state.year < 1960
          ? `${withParticle(partner.name, 'waGwa')} 오붓한 산책 시간 보내기`
          : `${withParticle(partner.name, 'waGwa')} 오붓한 데이트 시간 보내기`,
      subtitle: '친밀도와 행복을 높이고 가계 갈등을 풀어 냅니다',
      costLabel: state.cashMan >= 180 ? '-100만' : '소박한 만남',
      alreadyUsed: used.has('rel_date_partner'),
    });

    if (!has('married') && !has('twilight_divorce') && state.age >= 23) {
      const ready = partner.closeness >= 68;
      const proposeUsed = used.has('rel_propose_marriage');
      const weddingEvId =
        state.year >= 1975 ? 'life_29_marriage_decision' : 'hist_general_family_wedding';
      const willOpenWeddingEvent = canTriggerEvent ? canTriggerEvent(weddingEvId) : false;
      const directCostLabel =
        state.cashMan >= 1100 ? '-850만' : state.cashMan >= 400 ? '-250만' : '소박한 혼인';
      actions.push({
        id: 'rel_propose_marriage',
        axis: 'relations',
        targetRelationId: 'partner',
        label: `${partner.name}에게 결혼과 살림 합치기 제안하기`,
        subtitle:
          proposeUsed || ready
            ? '결혼 갈림길을 열고 맞벌이 살림을 함께 꾸립니다'
            : '친밀도 68 이상 쌓이면 결혼 이야기를 꺼낼 수 있습니다',
        costLabel: !proposeUsed && ready && !willOpenWeddingEvent ? directCostLabel : undefined,
        disabled: !proposeUsed && !ready,
        disabledReason: proposeUsed || ready ? undefined : '친밀도 68 이상 필요',
        alreadyUsed: proposeUsed,
      });
    }

    if (has('married') && !has('has_child') && state.age >= 24 && state.age <= 44) {
      const ready = partner.closeness >= 64;
      const childPlanUsed = used.has('rel_plan_child');
      actions.push({
        id: 'rel_plan_child',
        axis: 'relations',
        targetRelationId: 'partner',
        label: '배우자와 자녀 계획 세우고 새 식구 맞이하기',
        subtitle:
          childPlanUsed || ready
            ? '양육비는 늘지만 새 식구와 깊은 가족 유대가 열립니다'
            : '배우자 친밀도 64 이상일 때 상의할 수 있습니다',
        costLabel:
          !childPlanUsed && ready ? (state.cashMan >= 450 ? '-280만' : '출산 준비') : undefined,
        disabled: !childPlanUsed && !ready,
        disabledReason: childPlanUsed || ready ? undefined : '친밀도 64 이상 필요',
        alreadyUsed: childPlanUsed,
      });
    }
  } else if (state.age >= 20 && !has('married')) {
    actions.push({
      id: 'rel_find_partner',
      axis: 'relations',
      targetRelationId: 'partner',
      label: state.year < 1985 ? '주변 소개로 새로운 인연 만나 보기' : '모임과 지인 소개로 새 인연 만나기',
      subtitle: '마음이 통하는 연인을 만나 관계망을 넓힙니다',
      costLabel: state.cashMan >= 150 ? '-90만' : '가벼운 모임',
      alreadyUsed: used.has('rel_find_partner'),
    });
  }

  if (child && child.status === 'active') {
    const childAge = Math.max(0, state.age - child.metAge);
    actions.push({
      id: 'rel_care_child',
      axis: 'relations',
      targetRelationId: 'child',
      label:
        childAge < 18
          ? `자녀 ${withParticle(child.name, 'waGwa')} 주말 나들이하며 대화하기`
          : `자녀 ${child.name}의 앞날을 응원하며 식사하기`,
      subtitle: '자녀와의 신뢰와 가정의 행복을 깊게 채웁니다',
      costLabel: state.cashMan >= 150 ? '-90만' : '함께 보내는 시간',
      alreadyUsed: used.has('rel_care_child'),
    });
  }

  if (friend && friend.status === 'active') {
    actions.push({
      id: 'rel_hangout_friend',
      axis: 'relations',
      targetRelationId: 'friend',
      label: `단짝 ${friend.name} 만나 오랜만에 근황 나누기`,
      subtitle: '우정과 행복을 채우고 뜻밖의 일자리나 사업 소식을 듣습니다',
      costLabel: state.cashMan >= 120 ? '-60만' : '동네 산책',
      alreadyUsed: used.has('rel_hangout_friend'),
    });
  }

  if (mentor && mentor.status === 'active') {
    actions.push({
      id: 'rel_meet_mentor',
      axis: 'relations',
      targetRelationId: 'mentor',
      label: `${mentor.name}에게 차 한 잔 대접하며 조언 구하기`,
      subtitle:
        state.year < 1975
          ? '선배 신뢰와 일 실력이 오르고 승진 협상에 힘이 실립니다'
          : '멘토 신뢰와 일 실력이 오르고 승진 협상에 힘이 실립니다',
      costLabel: state.cashMan >= 100 ? '-50만' : '안부 인사',
      alreadyUsed: used.has('rel_meet_mentor'),
    });
  }

  if (mother && mother.status === 'active') {
    actions.push({
      id: 'rel_care_mother',
      axis: 'relations',
      targetRelationId: 'mother',
      label: '어머니께 안부 전화 드리고 식사 챙기기',
      subtitle: '가족 유대와 마음의 안정을 함께 지킵니다',
      costLabel: state.cashMan >= 130 ? '-70만' : '따뜻한 안부',
      alreadyUsed: used.has('rel_care_mother'),
    });
  }

  if (father && father.status === 'active') {
    actions.push({
      id: 'rel_care_father',
      axis: 'relations',
      targetRelationId: 'father',
      label: '아버지 찾아뵙고 안부와 살림 이야기 나누기',
      subtitle: '아버지와의 친밀도와 삶의 조언을 얻습니다',
      costLabel: state.cashMan >= 130 ? '-70만' : '따뜻한 안부',
      alreadyUsed: used.has('rel_care_father'),
    });
  }

  return actions;
}

function getGrowthAxisActions(state: LifeSimState): HubActionView[] {
  const used = new Set(state.usedActionIdsThisPeriod);
  const actions: HubActionView[] = [];
  const { age, year } = state;

  actions.push({
    id: 'growth_exercise_health',
    axis: 'growth',
    label: year < 1980 ? '매일 산책과 몸 관리로 체력 다지기' : '운동 루틴과 건강 관리 꾸준히 챙기기',
    subtitle: '건강 수치를 크게 끌어올리고 노년 의료 위험을 낮춥니다',
    costLabel: state.cashMan >= 140 ? '-70만' : '맨몸 운동',
    alreadyUsed: used.has('growth_exercise_health'),
  });

  actions.push({
    id: 'growth_study_finance',
    axis: 'growth',
    label: year < 1975 ? '상업 장부와 물가 흐름 공부하기' : '기업 실적과 금리 흐름 깊게 공부하기',
    subtitle: '돈 감각과 투자 깊이가 올라가고 사기 방어력이 강해집니다',
    costLabel: state.cashMan >= 110 ? '-50만' : '도서관 독학',
    alreadyUsed: used.has('growth_study_finance'),
  });

  if (age < 66) {
    actions.push({
      id: 'growth_skill_cert',
      axis: 'growth',
      label:
        year < 1985
          ? '주산과 실무 기술 자격증 준비하기'
          : year < 2016
            ? '외국어와 전문 자격증에 도전하기'
            : '새 기술과 전문 자격증 익히기',
      subtitle: '일 실력을 크게 올려 이직과 승진 발판을 만듭니다',
      costLabel: state.cashMan >= 280 ? '-220만' : state.cashMan >= 90 ? '-70만' : '독학 준비',
      alreadyUsed: used.has('growth_skill_cert'),
    });
  }

  const canBet = state.cashMan >= 1200;
  const betUsed = used.has('growth_bold_bet');
  actions.push({
    id: 'growth_bold_bet',
    axis: 'growth',
    label: year < 1975 ? '눈여겨본 장터 물량에 과감히 투자하기' : '직접 분석한 종목에 집중 투자 승부 걸기',
    subtitle:
      betUsed || canBet
        ? '돈 감각과 장세에 따라 큰 수익 또는 손실이 갈립니다'
        : '여유 현금 1,200만 원 이상일 때 승부를 걸 수 있습니다',
    disabled: !betUsed && !canBet,
    disabledReason: betUsed || canBet ? undefined : '현금 1,200만 원 이상 필요',
    alreadyUsed: betUsed,
  });

  if (year >= 2056 && age >= 55 && state.bioAugmentLevel < 3) {
    const canBio = computeLiquidMan(state) >= 3500;
    const bioUsed = used.has('growth_bio_clinic');
    const bioStage = bioUsed ? Math.max(1, state.bioAugmentLevel) : state.bioAugmentLevel + 1;
    actions.push({
      id: 'growth_bio_clinic',
      axis: 'growth',
      label: `생체 연장 클리닉 ${bioStage}단계 상담받기`,
      subtitle:
        bioUsed || canBio
          ? '유지비가 늘지만 건강 수명과 100세 이상 생존력이 커집니다'
          : '시술 자금 3,500만 원 이상이 필요합니다',
      costLabel: bioUsed ? undefined : '-2,400만',
      disabled: !bioUsed && !canBio,
      disabledReason: bioUsed || canBio ? undefined : '유동 자산 3,500만 원 이상 필요',
      alreadyUsed: bioUsed,
    });
  } else if (age >= 50) {
    actions.push({
      id: 'growth_legacy_share',
      axis: 'growth',
      label: '살아온 경험 정리해 기록과 나눔 실천하기',
      subtitle: '행복과 보람을 채우고 인생 기록의 깊이를 더합니다',
      alreadyUsed: used.has('growth_legacy_share'),
    });
  } else if (state.activeArcIds.length < 2 && year >= 1975 && age >= 28 && age <= 46) {
    actions.push({
      id: 'growth_open_arc',
      axis: 'growth',
      label: '새로운 장기 도전 기회 찾아보기',
      subtitle: '현재 경력과 자산에 맞는 큰 도전 흐름을 직접 엽니다',
      alreadyUsed: used.has('growth_open_arc'),
    });
  }

  return actions;
}

export function getAvailableHubActions(
  state: LifeSimState,
  axis?: HubAxisId,
  canTriggerEvent?: HubEventEligibilityFn,
): HubActionView[] {
  if (state.age < 20) return [];
  if (axis === 'career') return getCareerAxisActions(state, canTriggerEvent);
  if (axis === 'assets') return getAssetsAxisActions(state);
  if (axis === 'relations') return getRelationsAxisActions(state, canTriggerEvent);
  if (axis === 'growth') return getGrowthAxisActions(state);
  return [
    ...getCareerAxisActions(state, canTriggerEvent),
    ...getAssetsAxisActions(state),
    ...getRelationsAxisActions(state, canTriggerEvent),
    ...getGrowthAxisActions(state),
  ];
}
