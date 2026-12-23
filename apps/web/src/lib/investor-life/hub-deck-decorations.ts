import { REGION_META } from './birth.js';
import { getHubActionRole } from './hub-actions-shared.js';
import { getRelationshipById } from './relationships.js';
import { withParticle } from './story-immersion.js';
import type { HubActionView, HubCardRole, LifeSimState } from './types.js';

export type HubTileBadgeKind = 'work' | 'money' | 'rel' | 'rest';

export interface CuratedHubTile {
  action: HubActionView;
  role: HubCardRole;
  roleLabel: string;
  riskHint: string;
  shortTitle: string;
  shortSub: string;
  shortTag: string;
  category: HubTileBadgeKind;
  categoryLabel: string;
  highlighted: boolean;
}

export const HUB_ROLE_LABELS: Readonly<Record<HubCardRole, string>> = {
  attack: '공격',
  steady: '축적',
  defense: '방어',
};

function resolveHubRiskHint(action: HubActionView, role: HubCardRole, state: LifeSimState): string {
  switch (action.id) {
    case 'growth_leverage_bet':
    case 'assets_yeonkkeul_home':
      return '파산 주의';
    case 'growth_bold_bet':
      return '고위험 고수익';
    case 'growth_open_arc':
      return '큰 갈림길';
    case 'career_pivot_independent':
      return '독립 승부';
    case 'career_side_hustle':
      return '현금 보탬';
    case 'assets_repay_debt':
      return '부채 감소';
    case 'assets_sell_home':
      return '현금 확보';
    case 'assets_trim_budget':
    case 'assets_move_rural':
      return '지출 절감';
    case 'career_rest':
    case 'growth_exercise_health':
      return '체력 회복';
    case 'career_retire_now':
    case 'growth_legacy_share':
      return '노후 여유';
    case 'rel_propose_marriage':
    case 'rel_plan_child':
      return '가족 전환';
    case 'career_first_job':
    case 'career_negotiate_raise':
    case 'career_pivot_corporate':
      return '소득 성장';
    case 'career_work_hard':
      if (state.career === 'student' || state.career === 'infant') return '실력 축적';
      if (state.career === 'retired') return '노후 활력';
      return '소득 성장';
    case 'assets_buy_home':
    case 'assets_upgrade_jeonse':
    case 'assets_move_independent':
    case 'assets_move_seoul':
      return '주거 기반';
    case 'assets_reverse_mortgage':
    case 'assets_pension_plan':
      return state.year < 1988 ? '노후 대비' : '노후 현금';
    case 'growth_study_finance':
    case 'growth_skill_cert':
      return '실력 축적';
    case 'growth_bio_clinic':
      return '수명 연장';
    default:
      if (action.axis === 'relations') return '인연 회복';
      if (role === 'attack') return '고위험 고수익';
      if (role === 'defense') return '현금 방어';
      return '꾸준한 축적';
  }
}

const FREE_COST_WORDS = ['무비용', '맨몸', '독학', '모임', '만남', '산책', '안부', '시간'] as const;

function compactTagFromCost(action: HubActionView, highlighted: boolean): string {
  if (action.alreadyUsed) return '완료';
  if (action.disabled) return '대기';
  if (action.id === 'assets_repay_debt') {
    const repayAmt = action.costLabel?.trim().replace(/^부채\s*/, '');
    return repayAmt && repayAmt.startsWith('-') ? repayAmt : '';
  }
  if (action.id === 'growth_bio_clinic') return action.costLabel ?? '-2,400만';
  if (highlighted) return '열림';
  const raw = action.costLabel?.trim();
  if (!raw) return '';
  if (raw.startsWith('-')) return raw;
  if (raw.includes('소자본')) return '소자본';
  if (raw.includes('보증금') || raw.includes('이사')) return '소액';
  if (FREE_COST_WORDS.some((w) => raw.includes(w))) return '무비용';
  return raw.slice(0, 6);
}

const ACTION_CAT: Readonly<Record<string, readonly [HubTileBadgeKind, string]>> = Object.fromEntries(
  (
    [
      [['work', '일'], 'career_work_hard career_first_job career_negotiate_raise career_pivot_corporate career_pivot_independent'],
      [['money', '돈'], 'career_side_hustle assets_repay_debt assets_trim_budget assets_reverse_mortgage assets_pension_plan'],
      [['rest', '휴식'], 'career_rest career_retire_now growth_legacy_share'],
      [['money', '집'], 'assets_sell_home assets_buy_home assets_yeonkkeul_home assets_move_independent assets_upgrade_jeonse assets_move_seoul'],
      [['rest', '집'], 'assets_move_rural'],
      [['rel', '인연'], 'rel_date_partner rel_propose_marriage rel_plan_child rel_find_partner rel_care_child rel_hangout_friend rel_meet_mentor rel_care_mother rel_care_father'],
      [['rest', '건강'], 'growth_exercise_health growth_bio_clinic'],
      [['money', '투자'], 'growth_study_finance growth_bold_bet growth_leverage_bet'],
      [['work', '성장'], 'growth_skill_cert growth_open_arc'],
    ] as const
  ).flatMap(([cat, ids]) => ids.split(' ').map((id) => [id, cat] as const)),
);

const DEFAULT_AXIS_CAT: Readonly<Record<HubActionView['axis'], readonly [HubTileBadgeKind, string]>> = {
  career: ['work', '일'],
  assets: ['money', '돈'],
  relations: ['rel', '인연'],
  growth: ['rest', '성장'],
};

type TileCopy = readonly [string, string, boolean?];

function resolveTileCopy(action: HubActionView, state: LifeSimState): TileCopy {
  const { career, year, age, currentMarket } = state;
  const { regime, inflationPct, loanRatePct, housingPct } = currentMarket;
  const isCrash = regime === 'crash';
  const isBoom = regime === 'expansion';
  const isRateShock = regime === 'rate_shock' || loanRatePct >= 8;
  const isHighInflation = inflationPct >= 5.5;
  const isStudent = career === 'student' || career === 'infant';
  const isBiz = career === 'startup_founder' || career === 'freelancer';
  const regionShort = REGION_META[state.currentRegion].shortLabel;
  const rel = (id: 'partner' | 'friend' | 'mentor' | 'child') => getRelationshipById(state.relationships, id);
  const hasFlag = (f: string) => state.flags.includes(f);
  const isMarried = hasFlag('married');
  const hasChild = hasFlag('has_child');
  const isDivorced = hasFlag('divorced');

  switch (action.id) {
    case 'career_work_hard':
      if (isStudent) {
        if (year < 1975) return ['학업 기술 연마', '사회에 나갈 실력과 눈을 다집니다'];
        if (year >= 2027) return ['AI 전공 실무 몰입', '새 시대 핵심 기술과 판단력을 키웁니다'];
        return isCrash
          ? ['취업난 전공 몰입', '채용 한파 속 실력과 돈 감각을 다집니다']
          : ['전공 공부 몰입', '일 실력과 돈 감각을 끌어올립니다'];
      }
      if (career === 'retired') {
        return age >= 75
          ? ['노년 경험 나누기', '평생 쌓은 지혜로 활력과 용돈을 챙깁니다']
          : [year >= 2027 ? '고문 자문 일거리' : '자문 소일거리', '경험을 나누고 용돈과 활력을 챙깁니다'];
      }
      if (isBiz) {
        if (isCrash) return ['불황 거래처 방어', '어려운 경기에서 기존 고객과 매출을 지킵니다'];
        return isBoom
          ? ['호황 영업 확장', '커지는 수요에 맞춰 거래와 계약을 늘립니다']
          : ['거래처 영업 확대', '매출과 계약 기회를 넓힙니다'];
      }
      if (career === 'public_servant') {
        return [age >= 40 ? '핵심 행정 과제' : '실무 업무 몰입', '맡은 현안을 깔끔히 풀어 일터 신뢰를 쌓습니다'];
      }
      if (career === 'fulltime_trader') {
        return isCrash
          ? ['급락장 매매 점검', '흔들리는 장세를 밤새 복기하며 기준을 세웁니다']
          : ['종목 분석 집중', '거래 기록을 뜯어보며 판단력을 다집니다'];
      }
      if (year < 1975) return [isCrash ? '불황 일터 지키기' : '현장 업무 몰입', '실력과 일터 인정을 차곡차곡 높입니다'];
      if (isCrash) return ['불황 실적 지키기', '구조조정 바람 속 내 자리와 실적을 굳힙니다'];
      if (isBoom) return ['호황 과제 몰입', '실적이 커지는 시기에 성과급 기회를 잡습니다'];
      if (year >= 2027) return ['자동화 핵심 실무', 'AI 전환기 핵심 과제를 맡아 실력을 올립니다'];
      return age >= 45
        ? ['중견 핵심 과제', '팀을 이끄는 굵직한 성과로 입지를 다집니다']
        : ['핵심 과제 몰입', '실력과 성과급 기회를 높입니다'];

    case 'career_first_job':
      return [
        year < 1975 ? '첫 일자리 구하기' : isCrash ? '어려운 첫 입사' : '첫 직장 입사',
        year < 1975
          ? '학생을 마치고 첫 소득과 선배를 엽니다'
          : isCrash
            ? '찬바람 속 사회 첫발과 연봉을 엽니다'
            : '학생을 마치고 연봉과 멘토를 엽니다',
        true,
      ];

    case 'career_negotiate_raise':
      if (isBiz) {
        if (isHighInflation) return ['물가 반영 단가', '오른 비용에 맞춰 거래 단가를 다시 맞춥니다'];
        return isBoom
          ? ['호황 단가 협상', '수요가 넘칠 때 내 일의 값을 끌어올립니다']
          : ['단가 인상 협상', '실력 기반 거래 단가와 수익성을 높입니다'];
      }
      if (year < 1975) return [isHighInflation ? '물가 보전 급여' : '급여 인상 승진', '실력을 인정받아 직책과 급여를 높입니다'];
      if (isHighInflation) return ['물가 보전 협상', '치솟는 물가에 맞춰 연봉 조정을 요구합니다'];
      if (isBoom) return ['호황 승진 협상', '회사 실적이 좋을 때 몸값을 끌어올립니다'];
      if (isCrash) return ['불황 처우 타진', '어려운 업황 속 실적을 근거로 협상합니다'];
      if (age >= 45) return [career === 'conglomerate' ? '임원 승진 도전' : '책임 직급 협상', '오랜 경력을 걸고 상위 보직과 보상을 노립니다'];
      return ['연봉 협상 승진', '실력 기반 보상과 직급을 끌어올립니다'];

    case 'career_pivot_corporate':
      if (career === 'conglomerate' || career === 'tech_it') {
        return [age >= 40 ? '핵심 전문 보직' : '전문직 도약', '쌓아 온 실력으로 전문 직군에 올라섭니다', true];
      }
      if (year < 1975) return ['큰 자리 이직', '경력을 발판 삼아 나은 자리로 옮깁니다', true];
      if (isBoom) return ['호황 스카우트', '인재 수요가 넘칠 때 좋은 조건으로 옮깁니다', true];
      return age >= 40
        ? ['경력직 도약 이직', '쌓인 경력을 발판 삼아 더 큰 자리로 옮깁니다', true]
        : ['조건 좋은 이직', '경력을 발판 삼아 높은 연봉으로 옮깁니다', true];

    case 'career_pivot_independent':
      if (career === 'startup_founder') {
        return isCrash
          ? ['불황 사업 방어', '불황을 버틸 운영 자금과 거래선을 지킵니다']
          : ['사업 확장 유치', '신규 거래선과 투자로 사업 기반을 넓힙니다'];
      }
      if (career === 'retired') return ['현역 복귀 도전', '은퇴 뒤 경험을 살려 다시 근로 소득을 엽니다', true];
      return year < 1980
        ? ['작은 가게 독립', '월급 밖에서 내 이름으로 가게를 엽니다', true]
        : [age >= 45 ? '중년 내 일 독립' : '프리랜서 독립', '월급 밖에서 내 이름으로 소득을 만듭니다', true];

    case 'career_side_hustle':
      if (isStudent) {
        if (year < 1975) return ['상점 일손 돕기', '당장 쓸 현금과 현장 감각을 챙깁니다'];
        return [
          year < 1990
            ? isHighInflation ? '물가 보탬 아르바이트' : '아르바이트 종잣돈'
            : isHighInflation ? '생활비 알바 챙김' : '알바 종잣돈',
          '당장 쓸 현금 흐름을 부지런히 보탭니다',
        ];
      }
      if (year < 1975) {
        return isHighInflation
          ? ['물가 보탬 장터 부업', '치솟는 물가에 맞서 주말 일손으로 현금을 보탭니다']
          : ['장터 부업 챙기기', '주말 일손을 보태 당장 쓸 현금을 모읍니다'];
      }
      if (isHighInflation || isRateShock) return ['물가 방어 부업', '오르는 생활비에 맞서 부수입을 보탭니다'];
      if (isCrash) return ['불황 생활비 부업', '흔들리는 경기 속 비상 현금을 보탭니다'];
      if (year < 2006) return [age < 38 ? '주말 부업 손보태기' : '주말 부업 챙기기', '주말 시간을 쪼개 당장 쓸 현금을 모읍니다'];
      return year >= 2027
        ? ['AI 지식 부업', '퇴근 뒤 새 기술 일감으로 현금을 보탭니다']
        : ['퇴근 후 부업', '당장 쓸 현금 흐름을 보탭니다'];

    case 'career_rest':
      if (state.stats.health < 52) return ['지친 몸 회복 휴식', '바닥난 체력부터 서둘러 끌어올립니다'];
      if (isCrash) {
        return year < 1975
          ? ['어려운 시절 숨 고르기', '뒤숭숭한 바깥일을 잠시 내려놓고 마음을 추스릅니다']
          : ['폭락장 마음 추스름', '뒤숭숭한 시황을 잠시 잊고 일상을 다스립니다'];
      }
      if (career === 'retired') return ['여유로운 취미 휴식', '서두르지 않고 몸과 마음의 평온을 지킵니다'];
      if (isStudent) return ['푹 쉬어 가기', '체력과 기분을 회복하고 피로를 텁니다'];
      return isMarried && hasChild
        ? ['가족과 숨 고르기', '가족과 느긋이 쉬며 마음의 여유를 찾습니다']
        : ['휴가 재충전', '체력과 행복을 회복하고 피로를 텁니다'];

    case 'career_retire_now':
      return age >= 60
        ? ['정년 은퇴 시작', '긴 현역을 정리하고 건강과 노후 시간을 우선합니다', true]
        : ['조기 은퇴 시작', '근로를 일찍 내려놓고 건강과 자유 시간을 우선합니다', true];

    case 'assets_repay_debt':
      if (isRateShock) return ['고금리 빚 급상환', '치솟는 이자 부담부터 서둘러 끊어 냅니다', true];
      if (state.otherDebtMan > 0 && state.mortgageDebtMan === 0) return ['대출 원금 갚기', '이자 큰 빚부터 줄여 가계 숨통을 틉니다', true];
      if (state.mortgageDebtMan > 0) return ['집 대출 먼저 갚기', '주택 대출 원금을 줄여 고정 이자를 덜어 냅니다', true];
      return ['대출 중도 상환', '이자 부담을 줄이고 가계 여력을 높입니다', true];

    case 'assets_sell_home':
      if (housingPct >= 8 || isBoom) return [year < 1975 ? '오른 집 팔아 현금' : '고점 집 팔고 현금', '오른 집값을 현금으로 바꾸고 전세로 옮깁니다'];
      return age >= 60
        ? ['집 줄여 노후 현금', '보유 주택을 정리해 노후 여유 자금을 챙깁니다']
        : ['집 팔고 전세로', '보유 주택을 정리해 현금을 확보합니다'];

    case 'assets_buy_home':
      return [
        `${regionShort === '지방 중소도시' ? '지방' : regionShort} 내 집 마련`,
        housingPct <= -3 || isCrash
          ? '집값이 식은 틈을 타 내 집 뿌리를 내립니다'
          : isRateShock
            ? '금리가 높지만 감당할 선에서 내 집을 잡습니다'
            : hasChild
              ? '아이와 오래 지낼 안정된 집을 마련합니다'
              : age >= 55
                ? '노후까지 마음 편히 살 내 집을 마련합니다'
                : '내 이름의 집으로 생활 뿌리를 내립니다',
        true,
      ];

    case 'assets_yeonkkeul_home':
      return [
        year < 1975 ? '무리한 내 집 마련' : year < 2019 ? '최대 대출 집 매수' : '영끌 내 집 매수',
        isRateShock
          ? '높은 금리에도 최대 대출로 집값 반등을 노립니다'
          : '자기자본이 부족해도 최대 대출로 집값 상승을 노립니다',
        true,
      ];

    case 'assets_move_independent':
      return [year < 1960 ? '독립 셋방 얻기' : age >= 28 ? '늦깎이 독립 시작' : '자취 독립 시작', '부모님 댁에서 나와 내 힘으로 살림을 시작합니다', true];

    case 'assets_upgrade_jeonse':
      return isHighInflation
        ? ['월세 탈출 전세', '오르는 월세를 끊고 전세로 주거비를 낮춥니다', true]
        : ['전세로 갈아타기', '매달 나가는 월세 부담을 한결 낮춥니다', true];

    case 'assets_move_seoul':
      return [age < 28 ? '청년 서울 상경' : '서울 수도권 상경', '더 넓은 일자리와 소득 기회를 찾아 옮깁니다'];

    case 'assets_move_rural':
      return age >= 60 || career === 'retired'
        ? ['은퇴 소도시 귀촌', '생활비를 크게 낮추고 한적한 노후를 꾸립니다']
        : ['지방 정착 이사', '고정비를 줄이고 건강과 여유를 찾습니다'];

    case 'assets_trim_budget':
      if (isHighInflation) return ['고물가 가계부 점검', '치솟는 생활비 속 새는 고정비를 잡아냅니다'];
      if (isRateShock) return ['고금리 지출 조이기', '이자 부담이 커진 시기 지출 구조를 줄입니다'];
      return hasChild
        ? ['가계 고정비 정비', '가족 지출을 손봐 해마다 남는 돈을 늘립니다']
        : ['생활비 구조 절감', '고정 지출을 줄여 저축 여력을 넓힙니다'];

    case 'assets_reverse_mortgage':
      return [age >= 72 ? '노후 주택연금 개시' : '주택연금 가입', '집에 살며 매년 안정된 노후 현금을 받습니다', true];

    case 'assets_pension_plan':
      if (year < 1988) return [age >= 50 ? '은퇴 앞둔 저축' : '노후 저축 분리', '은퇴 뒤 매년 쓸 장기 저축 기반을 키웁니다'];
      if (age >= 50) return ['은퇴 앞둔 연금 채움', '다가올 은퇴 뒤 현금흐름을 막판 보강합니다'];
      return isRateShock
        ? ['고금리 연금 적립', '금리가 높을 때 노후 연금 기반을 두텁게 쌓습니다']
        : ['노후 연금 보강', '은퇴 뒤 매년 들어올 연금 기반을 키웁니다'];

    case 'rel_date_partner': {
      const partner = rel('partner');
      const pName = partner?.name ?? (isMarried ? '배우자' : '연인');
      if (isMarried && hasFlag('spouse_conflict_strained')) {
        return ['배우자와 화해 저녁', `${withParticle(pName, 'waGwa')} 서운함을 풀고 마음을 맞춥니다`];
      }
      return [
        isMarried
          ? age >= 55 ? '부부 오붓한 산책' : '배우자와 저녁'
          : year < 1960 ? '연인과 산책' : (partner?.closeness ?? 0) >= 65 ? '깊어지는 연인 시간' : '연인과 데이트',
        `${withParticle(pName, 'waGwa')} 친밀도와 행복을 채웁니다`,
      ];
    }

    case 'rel_propose_marriage':
      return [isDivorced ? '새 가정 다시 꾸리기' : '결혼 제안하기', `${withParticle(rel('partner')?.name ?? '연인', 'waGwa')} 새 가정을 꾸립니다`, true];

    case 'rel_plan_child':
      return [age >= 36 ? '늦둥이 자녀 계획' : '자녀 계획 세우기', '배우자와 새 식구 맞이를 준비합니다', true];

    case 'rel_find_partner':
      return [
        isDivorced ? '새 인연 다시 만나기' : year < 1985 ? '지인 소개 인연 찾기' : age >= 35 ? '진지한 인연 만나기' : '새 인연 만나기',
        '마음이 통하는 연인을 만나 관계를 넓힙니다',
      ];

    case 'rel_care_child': {
      const child = rel('child');
      const cAge = child ? Math.max(0, age - child.metAge) : 0;
      return [
        cAge < 8 ? '어린 자녀 돌보기' : cAge < 18 ? '자녀와 주말 나들이' : cAge < 30 ? '다 큰 자녀와 식사' : '장성한 자녀 안부',
        `${withParticle(child?.name ?? '자녀', 'waGwa')} 따뜻한 대화를 나눕니다`,
      ];
    }

    case 'rel_hangout_friend': {
      const fName = rel('friend')?.name ?? '친구';
      if (isCrash) {
        return ['단짝과 속풀이 만남', `${withParticle(fName, 'waGwa')} ${year < 1975 ? '고단한 시절' : '힘든 장세'} 시름을 덜어 냅니다`];
      }
      return age >= 55
        ? ['오랜 벗과 차 한잔', `세월을 함께한 ${withParticle(fName, 'waGwa')} 안부를 나눕니다`]
        : [`단짝 ${fName} 만남`, '오랜 우정과 일터 소식을 나눕니다'];
    }

    case 'rel_meet_mentor': {
      const mName = rel('mentor')?.name ?? (year < 1975 ? '선배' : '멘토');
      if (year < 1975) return [`${mName} 조언 구하기`, '선배 신뢰와 일의 방향을 다집니다'];
      return isCrash || isRateShock
        ? [`${mName} 위기 조언`, '흔들리는 시기 멘토의 경험에서 길을 찾습니다']
        : [`${mName} 조언 구하기`, '멘토 신뢰와 커리어 방향을 다집니다'];
    }

    case 'rel_care_mother':
      return age >= 48
        ? ['연로한 어머니 돌봄', '세월이 깊어진 어머니 곁을 정성껏 챙깁니다']
        : ['어머니 안부 식사', '어머니와 식사를 나누며 마음을 챙깁니다'];

    case 'rel_care_father':
      return age >= 48
        ? ['연로한 아버지 문안', '아버지 건강을 살피며 따뜻한 대화를 나눕니다']
        : ['아버지 찾아뵙기', '아버지와 안부를 나누고 조언을 듣습니다'];

    case 'growth_exercise_health':
      if (state.stats.health < 52) return ['떨어진 체력 회복', '더 지치기 전에 몸 상태를 서둘러 되돌립니다'];
      if (age >= 60) return ['노년 근력 산책', '체력을 지켜 노후 의료비와 건강 위험을 낮춥니다'];
      return year < 1980
        ? ['매일 산책 체력 관리', '꾸준히 몸을 움직여 건강한 기반을 다집니다']
        : ['운동 체력 관리', '건강을 끌어올리고 노후 위험을 낮춥니다'];

    case 'growth_study_finance':
      if (year < 1975) return [isHighInflation ? '고물가 장부 공부' : '물가 장부 공부', '돈 감각과 사기 방어력을 강하게 키웁니다'];
      if (isCrash) return ['폭락장 공포 공부', '급락 이유를 뜯어보며 흔들리지 않을 눈을 키웁니다'];
      if (isRateShock) return ['고금리 자산 공부', '금리가 치솟는 시기 돈이 흐르는 방향을 읽습니다'];
      if (isHighInflation) return ['고물가 자산 방어', '물가에 통장이 깎이지 않을 기준을 익힙니다'];
      if (isBoom) return ['과열장 실적 점검', '들뜬 장세에서 거품과 실적을 가려내는 눈을 닦습니다'];
      return year >= 2027
        ? ['AI 시대 자산 공부', '새 산업과 자금 흐름을 차분히 뜯어봅니다']
        : ['시장 금리 공부', '돈 감각과 사기 방어력을 강하게 키웁니다'];

    case 'growth_skill_cert':
      if (year < 1985) return ['주산 실무 기술', '실무 자격을 쌓아 더 나은 자리 발판을 만듭니다'];
      if (year >= 2027) return ['AI 신기술 연마', '자동화 시대에도 통할 핵심 실무 기술을 익힙니다'];
      return age >= 45
        ? ['제2 경력 기술 준비', '중년 이후에도 통할 새 실무 역량을 쌓습니다']
        : ['자격 기술 연마', '일 실력을 올려 이직 발판을 만듭니다'];

    case 'growth_bold_bet':
      if (year < 1975) return ['장터 물량 승부', '눈여겨본 거래에 과감한 수익을 노립니다'];
      if (isCrash) return ['폭락장 저가 승부', '모두 겁먹은 바닥에서 역발상 수익을 노립니다'];
      if (isBoom) return ['상승장 주도주 승부', '달리는 장세에 분석한 종목으로 크게 노립니다'];
      return isRateShock
        ? ['고금리 틈새 승부', '금리 충격 속 싼 종목을 골라 승부를 겁니다']
        : ['집중 투자 승부', '분석한 종목에 과감한 수익을 노립니다'];

    case 'growth_leverage_bet':
      if (year < 1975) return ['빚내어 물량 매집', '큰 빚을 얹어 한 번에 큰 수익을 노립니다'];
      if (year < 1998) return ['대출 종목 승부', '대출을 얹어 큰 수익을 노리지만 빗나가면 빚이 늡니다'];
      if (isCrash) return ['폭락장 레버리지', '바닥 반등을 노리지만 실패 시 파산 위험이 큽니다'];
      if (isBoom) return ['상승장 레버리지', '신용을 얹어 자산 체급을 단숨에 끌어올립니다'];
      return ['신용 레버리지 승부', '맞추면 대도약, 빗나가면 파산 위험이 커집니다'];

    case 'growth_bio_clinic': {
      const bioStage = action.alreadyUsed ? Math.max(1, state.bioAugmentLevel) : state.bioAugmentLevel + 1;
      return [
        `생체 연장 ${bioStage}단계`,
        bioStage === 1
          ? '첫 재생 시술로 건강한 100세 기반을 엽니다'
          : bioStage === 2
            ? '장기 노화를 늦춰 초장수 생존력을 끌어올립니다'
            : '최종 시술로 한계 수명을 한 번 더 넓힙니다',
        true,
      ];
    }

    case 'growth_legacy_share':
      return age >= 70
        ? ['평생 회고록 나눔', '긴 세월 겪은 이야기를 다음 세대에 남깁니다']
        : ['경험 기록 나눔', '살아온 시행착오를 나누며 보람을 채웁니다'];

    case 'growth_open_arc':
      return [
        age < 30 ? '청년 대형 도전' : age < 38 ? '30대 대형 도전' : age >= 40 ? '인생 2막 큰 도전' : '새 장기 도전',
        '현재 경력과 자산에 맞는 큰 기회를 엽니다',
        true,
      ];

    default:
      return [action.label.slice(0, 12), action.subtitle];
  }
}

export function decorateHubActionTile(
  action: HubActionView,
  state: LifeSimState,
  roleOverride?: HubCardRole,
): CuratedHubTile {
  const [shortTitle, shortSub, wantsHighlight] = resolveTileCopy(action, state);
  const [category, baseCatLabel] = ACTION_CAT[action.id] ?? DEFAULT_AXIS_CAT[action.axis];
  const categoryLabel =
    action.id === 'career_work_hard' && (state.career === 'student' || state.career === 'infant')
      ? '공부'
      : baseCatLabel;
  const role: HubCardRole = roleOverride ?? getHubActionRole(action.id);
  const highlighted = Boolean(wantsHighlight) && !action.disabled && !action.alreadyUsed;
  return {
    action,
    role,
    roleLabel: HUB_ROLE_LABELS[role],
    riskHint: resolveHubRiskHint(action, role, state),
    shortTitle,
    shortSub,
    shortTag: compactTagFromCost(action, highlighted),
    category,
    categoryLabel,
    highlighted,
  };
}
