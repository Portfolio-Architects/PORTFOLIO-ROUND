import { REGION_META } from './birth.js';
import { getRelationshipById } from './relationships.js';
import { withParticle } from './story-immersion.js';
import type { HubActionView, LifeSimState } from './types.js';

export type HubTileBadgeKind = 'work' | 'money' | 'rel' | 'rest';

export interface CuratedHubTile {
  action: HubActionView;
  shortTitle: string;
  shortSub: string;
  shortTag: string;
  category: HubTileBadgeKind;
  categoryLabel: string;
  highlighted: boolean;
}

function compactTagFromCost(action: HubActionView, highlighted: boolean): string {
  if (action.alreadyUsed) return '완료';
  if (action.disabled) return '대기';
  if (action.id === 'assets_repay_debt') return '부채 감소';
  if (action.id === 'growth_bio_clinic') return action.costLabel ?? '-2,400만';
  if (highlighted) return '열림';
  const raw = action.costLabel?.trim();
  if (raw) {
    if (raw.startsWith('-')) return raw;
    if (raw.includes('소자본')) return '소자본';
    if (raw.includes('보증금') || raw.includes('이사')) return '소액';
    if (
      raw.includes('무비용') ||
      raw.includes('맨몸') ||
      raw.includes('독학') ||
      raw.includes('모임') ||
      raw.includes('만남') ||
      raw.includes('산책') ||
      raw.includes('안부') ||
      raw.includes('시간')
    ) {
      return '무비용';
    }
    return raw.slice(0, 6);
  }
  return action.id === 'career_side_hustle' ? '현금 +' : '';
}

interface TileDecorationMeta {
  shortTitle: string;
  shortSub: string;
  category: HubTileBadgeKind;
  categoryLabel: string;
  highlighted: boolean;
}

const mk = (
  shortTitle: string,
  shortSub: string,
  category: HubTileBadgeKind,
  categoryLabel: string,
  highlighted = false,
): TileDecorationMeta => ({ shortTitle, shortSub, category, categoryLabel, highlighted });

function getTileDecorationMeta(action: HubActionView, state: LifeSimState): TileDecorationMeta {
  const { career, year, age, currentMarket } = state;
  const { regime, inflationPct, loanRatePct, housingPct } = currentMarket;
  const isCrash = regime === 'crash';
  const isBoom = regime === 'expansion';
  const isRateShock = regime === 'rate_shock' || loanRatePct >= 8;
  const isHighInflation = inflationPct >= 5.5;
  const regionShort = REGION_META[state.currentRegion].shortLabel;
  const partner = getRelationshipById(state.relationships, 'partner');
  const friend = getRelationshipById(state.relationships, 'friend');
  const mentor = getRelationshipById(state.relationships, 'mentor');
  const child = getRelationshipById(state.relationships, 'child');
  const isMarried = state.flags.includes('married');
  const hasChild = state.flags.includes('has_child');
  const isDivorced = state.flags.includes('divorced');
  const canHighlight = !action.disabled && !action.alreadyUsed;

  switch (action.id) {
    case 'career_work_hard':
      if (career === 'student' || career === 'infant') {
        if (year < 1975) {
          return mk('학업 기술 연마', '사회에 나갈 실력과 눈을 다집니다', 'work', '공부');
        }
        if (year >= 2027) {
          return mk('AI 전공 실무 몰입', '새 시대 핵심 기술과 판단력을 키웁니다', 'work', '공부');
        }
        if (isCrash) {
          return mk('취업난 전공 몰입', '채용 한파 속 실력과 돈 감각을 다집니다', 'work', '공부');
        }
        return mk('전공 공부 몰입', '일 실력과 돈 감각을 끌어올립니다', 'work', '공부');
      }
      if (career === 'retired') {
        if (age >= 75) {
          return mk('노년 경험 나누기', '평생 쌓은 지혜로 활력과 용돈을 챙깁니다', 'work', '일');
        }
        return mk(
          year >= 2027 ? '고문 자문 일거리' : '자문 소일거리',
          '경험을 나누고 용돈과 활력을 챙깁니다',
          'work',
          '일',
        );
      }
      if (career === 'startup_founder' || career === 'freelancer') {
        if (isCrash) {
          return mk('불황 거래처 방어', '어려운 경기에서 기존 고객과 매출을 지킵니다', 'work', '일');
        }
        if (isBoom) {
          return mk('호황 영업 확장', '커지는 수요에 맞춰 거래와 계약을 늘립니다', 'work', '일');
        }
        return mk('거래처 영업 확대', '매출과 계약 기회를 넓힙니다', 'work', '일');
      }
      if (career === 'public_servant') {
        return mk(
          age >= 40 ? '핵심 행정 과제' : '실무 업무 몰입',
          '맡은 현안을 깔끔히 풀어 일터 신뢰를 쌓습니다',
          'work',
          '일',
        );
      }
      if (career === 'fulltime_trader') {
        return mk(
          isCrash ? '급락장 매매 점검' : '종목 분석 집중',
          isCrash
            ? '흔들리는 장세를 밤새 복기하며 기준을 세웁니다'
            : '거래 기록을 뜯어보며 판단력을 다집니다',
          'work',
          '일',
        );
      }
      if (year < 1975) {
        return mk(
          isCrash ? '불황 일터 지키기' : '현장 업무 몰입',
          '실력과 일터 인정을 차곡차곡 높입니다',
          'work',
          '일',
        );
      }
      if (isCrash) {
        return mk('불황 실적 지키기', '구조조정 바람 속 내 자리와 실적을 굳힙니다', 'work', '일');
      }
      if (isBoom) {
        return mk('호황 과제 몰입', '실적이 커지는 시기에 성과급 기회를 잡습니다', 'work', '일');
      }
      if (year >= 2027) {
        return mk('자동화 핵심 실무', 'AI 전환기 핵심 과제를 맡아 실력을 올립니다', 'work', '일');
      }
      if (age >= 45) {
        return mk('중견 핵심 과제', '팀을 이끄는 굵직한 성과로 입지를 다집니다', 'work', '일');
      }
      return mk('핵심 과제 몰입', '실력과 성과급 기회를 높입니다', 'work', '일');

    case 'career_first_job':
      return mk(
        year < 1975 ? '첫 일자리 구하기' : isCrash ? '어려운 첫 입사' : '첫 직장 입사',
        year < 1975
          ? '학생을 마치고 첫 소득과 선배를 엽니다'
          : isCrash
            ? '찬바람 속 사회 첫발과 연봉을 엽니다'
            : '학생을 마치고 연봉과 멘토를 엽니다',
        'work',
        '일',
        canHighlight,
      );

    case 'career_negotiate_raise': {
      if (career === 'startup_founder' || career === 'freelancer') {
        if (isHighInflation) {
          return mk('물가 반영 단가', '오른 비용에 맞춰 거래 단가를 다시 맞춥니다', 'work', '일');
        }
        if (isBoom) {
          return mk('호황 단가 협상', '수요가 넘칠 때 내 일의 값을 끌어올립니다', 'work', '일');
        }
        return mk('단가 인상 협상', '실력 기반 거래 단가와 수익성을 높입니다', 'work', '일');
      }
      if (year < 1975) {
        return mk(
          isHighInflation ? '물가 보전 급여' : '급여 인상 승진',
          '실력을 인정받아 직책과 급여를 높입니다',
          'work',
          '일',
        );
      }
      if (isHighInflation) {
        return mk('물가 보전 협상', '치솟는 물가에 맞춰 연봉 조정을 요구합니다', 'work', '일');
      }
      if (isBoom) {
        return mk('호황 승진 협상', '회사 실적이 좋을 때 몸값을 끌어올립니다', 'work', '일');
      }
      if (isCrash) {
        return mk('불황 처우 타진', '어려운 업황 속 실적을 근거로 협상합니다', 'work', '일');
      }
      if (age >= 45) {
        return mk(
          career === 'conglomerate' ? '임원 승진 도전' : '책임 직급 협상',
          '오랜 경력을 걸고 상위 보직과 보상을 노립니다',
          'work',
          '일',
        );
      }
      return mk('연봉 협상 승진', '실력 기반 보상과 직급을 끌어올립니다', 'work', '일');
    }

    case 'career_pivot_corporate': {
      const needsProJump = career === 'conglomerate' || career === 'tech_it';
      if (needsProJump) {
        return mk(
          age >= 40 ? '핵심 전문 보직' : '전문직 도약',
          '쌓아 온 실력으로 전문 직군에 올라섭니다',
          'work',
          '일',
          canHighlight,
        );
      }
      if (year < 1975) {
        return mk('큰 자리 이직', '경력을 발판 삼아 나은 자리로 옮깁니다', 'work', '일', canHighlight);
      }
      if (isBoom) {
        return mk('호황 스카우트', '인재 수요가 넘칠 때 좋은 조건으로 옮깁니다', 'work', '일', canHighlight);
      }
      if (age >= 40) {
        return mk('경력직 도약 이직', '쌓인 경력을 발판 삼아 더 큰 자리로 옮깁니다', 'work', '일', canHighlight);
      }
      return mk('조건 좋은 이직', '경력을 발판 삼아 높은 연봉으로 옮깁니다', 'work', '일', canHighlight);
    }

    case 'career_pivot_independent':
      if (career === 'startup_founder') {
        return mk(
          isCrash ? '불황 사업 방어' : '사업 확장 유치',
          isCrash
            ? '불황을 버틸 운영 자금과 거래선을 지킵니다'
            : '신규 거래선과 투자로 사업 기반을 넓힙니다',
          'work',
          '일',
        );
      }
      if (career === 'retired') {
        return mk('현역 복귀 도전', '은퇴 뒤 경험을 살려 다시 근로 소득을 엽니다', 'work', '일', canHighlight);
      }
      if (year < 1980) {
        return mk('작은 가게 독립', '월급 밖에서 내 이름으로 가게를 엽니다', 'work', '일', canHighlight);
      }
      return mk(
        age >= 45 ? '중년 내 일 독립' : '프리랜서 독립',
        '월급 밖에서 내 이름으로 소득을 만듭니다',
        'work',
        '일',
        canHighlight,
      );

    case 'career_side_hustle':
      if (career === 'student' || career === 'infant') {
        if (year < 1975) {
          return mk('상점 일손 돕기', '당장 쓸 현금과 현장 감각을 챙깁니다', 'money', '돈');
        }
        if (year < 1990) {
          return mk(
            isHighInflation ? '물가 보탬 아르바이트' : '아르바이트 종잣돈',
            '당장 쓸 현금 흐름을 부지런히 보탭니다',
            'money',
            '돈',
          );
        }
        return mk(
          isHighInflation ? '생활비 알바 챙김' : '알바 종잣돈',
          '당장 쓸 현금 흐름을 부지런히 보탭니다',
          'money',
          '돈',
        );
      }
      if (year < 1975) {
        return mk(
          isHighInflation ? '물가 보탬 장터 부업' : '장터 부업 챙기기',
          isHighInflation
            ? '치솟는 물가에 맞서 주말 일손으로 현금을 보탭니다'
            : '주말 일손을 보태 당장 쓸 현금을 모읍니다',
          'money',
          '돈',
        );
      }
      if (isHighInflation || isRateShock) {
        return mk('물가 방어 부업', '오르는 생활비에 맞서 부수입을 보탭니다', 'money', '돈');
      }
      if (isCrash) {
        return mk('불황 생활비 부업', '흔들리는 경기 속 비상 현금을 보탭니다', 'money', '돈');
      }
      if (year < 2006) {
        return mk(
          age < 38 ? '주말 부업 손보태기' : '주말 부업 챙기기',
          '주말 시간을 쪼개 당장 쓸 현금을 모읍니다',
          'money',
          '돈',
        );
      }
      if (year >= 2027) {
        return mk('AI 지식 부업', '퇴근 뒤 새 기술 일감으로 현금을 보탭니다', 'money', '돈');
      }
      return mk('퇴근 후 부업', '당장 쓸 현금 흐름을 보탭니다', 'money', '돈');

    case 'career_rest':
      if (state.stats.health < 52) {
        return mk('지친 몸 회복 휴식', '바닥난 체력부터 서둘러 끌어올립니다', 'rest', '휴식');
      }
      if (isCrash) {
        return year < 1975
          ? mk('어려운 시절 숨 고르기', '뒤숭숭한 바깥일을 잠시 내려놓고 마음을 추스릅니다', 'rest', '휴식')
          : mk('폭락장 마음 추스름', '뒤숭숭한 시황을 잠시 잊고 일상을 다스립니다', 'rest', '휴식');
      }
      if (career === 'retired') {
        return mk('여유로운 취미 휴식', '서두르지 않고 몸과 마음의 평온을 지킵니다', 'rest', '휴식');
      }
      if (career === 'student' || career === 'infant') {
        return mk('푹 쉬어 가기', '체력과 기분을 회복하고 피로를 텁니다', 'rest', '휴식');
      }
      if (isMarried && hasChild) {
        return mk('가족과 숨 고르기', '가족과 느긋이 쉬며 마음의 여유를 찾습니다', 'rest', '휴식');
      }
      return mk('휴가 재충전', '체력과 행복을 회복하고 피로를 텁니다', 'rest', '휴식');

    case 'career_retire_now':
      return mk(
        age >= 60 ? '정년 은퇴 시작' : '조기 은퇴 시작',
        age >= 60
          ? '긴 현역을 정리하고 건강과 노후 시간을 우선합니다'
          : '근로를 일찍 내려놓고 건강과 자유 시간을 우선합니다',
        'rest',
        '휴식',
        canHighlight,
      );

    case 'assets_repay_debt':
      if (isRateShock) {
        return mk('고금리 빚 급상환', '치솟는 이자 부담부터 서둘러 끊어 냅니다', 'money', '돈', canHighlight);
      }
      if (state.otherDebtMan > 0 && state.mortgageDebtMan === 0) {
        return mk('대출 원금 갚기', '이자 큰 빚부터 줄여 가계 숨통을 틉니다', 'money', '돈', canHighlight);
      }
      if (state.mortgageDebtMan > 0) {
        return mk('집 대출 먼저 갚기', '주택 대출 원금을 줄여 고정 이자를 덜어 냅니다', 'money', '돈', canHighlight);
      }
      return mk('대출 중도 상환', '이자 부담을 줄이고 가계 여력을 높입니다', 'money', '돈', canHighlight);

    case 'assets_sell_home':
      if (housingPct >= 8 || isBoom) {
        return mk(
          year < 1975 ? '오른 집 팔아 현금' : '고점 집 팔고 현금',
          '오른 집값을 현금으로 바꾸고 전세로 옮깁니다',
          'money',
          '집',
        );
      }
      if (age >= 60) {
        return mk('집 줄여 노후 현금', '보유 주택을 정리해 노후 여유 자금을 챙깁니다', 'money', '집');
      }
      return mk('집 팔고 전세로', '보유 주택을 정리해 현금을 확보합니다', 'money', '집');

    case 'assets_buy_home': {
      const compactRegion = regionShort === '지방 중소도시' ? '지방' : regionShort;
      const homeSub =
        housingPct <= -3 || isCrash
          ? '집값이 식은 틈을 타 내 집 뿌리를 내립니다'
          : isRateShock
            ? '금리가 높지만 감당할 선에서 내 집을 잡습니다'
            : hasChild
              ? '아이와 오래 지낼 안정된 집을 마련합니다'
              : age >= 55
                ? '노후까지 마음 편히 살 내 집을 마련합니다'
                : '내 이름의 집으로 생활 뿌리를 내립니다';
      return mk(`${compactRegion} 내 집 마련`, homeSub, 'money', '집', canHighlight);
    }

    case 'assets_move_independent':
      return mk(
        year < 1960 ? '독립 셋방 얻기' : age >= 28 ? '늦깎이 독립 시작' : '자취 독립 시작',
        '부모님 댁에서 나와 내 힘으로 살림을 시작합니다',
        'money',
        '집',
        canHighlight,
      );

    case 'assets_upgrade_jeonse':
      return mk(
        isHighInflation ? '월세 탈출 전세' : '전세로 갈아타기',
        isHighInflation
          ? '오르는 월세를 끊고 전세로 주거비를 낮춥니다'
          : '매달 나가는 월세 부담을 한결 낮춥니다',
        'money',
        '집',
        canHighlight,
      );

    case 'assets_move_seoul':
      return mk(
        age < 28 ? '청년 서울 상경' : '서울 수도권 상경',
        '더 넓은 일자리와 소득 기회를 찾아 옮깁니다',
        'money',
        '집',
      );

    case 'assets_move_rural':
      return mk(
        age >= 60 || career === 'retired' ? '은퇴 소도시 귀촌' : '지방 정착 이사',
        age >= 60 || career === 'retired'
          ? '생활비를 크게 낮추고 한적한 노후를 꾸립니다'
          : '고정비를 줄이고 건강과 여유를 찾습니다',
        'rest',
        '집',
      );

    case 'assets_trim_budget':
      if (isHighInflation) {
        return mk('고물가 가계부 점검', '치솟는 생활비 속 새는 고정비를 잡아냅니다', 'money', '돈');
      }
      if (isRateShock) {
        return mk('고금리 지출 조이기', '이자 부담이 커진 시기 지출 구조를 줄입니다', 'money', '돈');
      }
      if (hasChild) {
        return mk('가계 고정비 정비', '가족 지출을 손봐 해마다 남는 돈을 늘립니다', 'money', '돈');
      }
      return mk('생활비 구조 절감', '고정 지출을 줄여 저축 여력을 넓힙니다', 'money', '돈');

    case 'assets_reverse_mortgage':
      return mk(
        age >= 72 ? '노후 주택연금 개시' : '주택연금 가입',
        '집에 살며 매년 안정된 노후 현금을 받습니다',
        'money',
        '돈',
        canHighlight,
      );

    case 'assets_pension_plan':
      if (year < 1988) {
        return mk(
          age >= 50 ? '은퇴 앞둔 저축' : '노후 저축 분리',
          '은퇴 뒤 매년 쓸 장기 저축 기반을 키웁니다',
          'money',
          '돈',
        );
      }
      if (age >= 50) {
        return mk('은퇴 앞둔 연금 채움', '다가올 은퇴 뒤 현금흐름을 막판 보강합니다', 'money', '돈');
      }
      if (isRateShock) {
        return mk('고금리 연금 적립', '금리가 높을 때 노후 연금 기반을 두텁게 쌓습니다', 'money', '돈');
      }
      return mk('노후 연금 보강', '은퇴 뒤 매년 들어올 연금 기반을 키웁니다', 'money', '돈');

    case 'rel_date_partner': {
      const pName = partner?.name ?? (isMarried ? '배우자' : '연인');
      if (isMarried) {
        if (state.flags.includes('spouse_conflict_strained')) {
          return mk(
            '배우자와 화해 저녁',
            `${withParticle(pName, 'waGwa')} 서운함을 풀고 마음을 맞춥니다`,
            'rel',
            '인연',
          );
        }
        return mk(
          age >= 55 ? '부부 오붓한 산책' : '배우자와 저녁',
          `${withParticle(pName, 'waGwa')} 친밀도와 행복을 채웁니다`,
          'rel',
          '인연',
        );
      }
      return mk(
        year < 1960 ? '연인과 산책' : (partner?.closeness ?? 0) >= 65 ? '깊어지는 연인 시간' : '연인과 데이트',
        `${withParticle(pName, 'waGwa')} 친밀도와 행복을 채웁니다`,
        'rel',
        '인연',
      );
    }

    case 'rel_propose_marriage':
      return mk(
        isDivorced ? '새 가정 다시 꾸리기' : '결혼 제안하기',
        `${withParticle(partner?.name ?? '연인', 'waGwa')} 새 가정을 꾸립니다`,
        'rel',
        '인연',
        canHighlight,
      );

    case 'rel_plan_child':
      return mk(
        age >= 36 ? '늦둥이 자녀 계획' : '자녀 계획 세우기',
        '배우자와 새 식구 맞이를 준비합니다',
        'rel',
        '인연',
        canHighlight,
      );

    case 'rel_find_partner':
      return mk(
        isDivorced
          ? '새 인연 다시 만나기'
          : year < 1985
            ? '지인 소개 인연 찾기'
            : age >= 35
              ? '진지한 인연 만나기'
              : '새 인연 만나기',
        '마음이 통하는 연인을 만나 관계를 넓힙니다',
        'rel',
        '인연',
      );

    case 'rel_care_child': {
      const cAge = child ? Math.max(0, age - child.metAge) : 0;
      const cName = child?.name ?? '자녀';
      return mk(
        cAge < 8
          ? '어린 자녀 돌보기'
          : cAge < 18
            ? '자녀와 주말 나들이'
            : cAge < 30
              ? '다 큰 자녀와 식사'
              : '장성한 자녀 안부',
        `${withParticle(cName, 'waGwa')} 따뜻한 대화를 나눕니다`,
        'rel',
        '인연',
      );
    }

    case 'rel_hangout_friend': {
      const fName = friend?.name ?? '친구';
      if (isCrash) {
        return mk(
          '단짝과 속풀이 만남',
          year < 1975
            ? `${withParticle(fName, 'waGwa')} 고단한 시절 시름을 덜어 냅니다`
            : `${withParticle(fName, 'waGwa')} 힘든 장세 시름을 덜어 냅니다`,
          'rel',
          '인연',
        );
      }
      if (age >= 55) {
        return mk('오랜 벗과 차 한잔', `세월을 함께한 ${withParticle(fName, 'waGwa')} 안부를 나눕니다`, 'rel', '인연');
      }
      return mk(`단짝 ${fName} 만남`, '오랜 우정과 일터 소식을 나눕니다', 'rel', '인연');
    }

    case 'rel_meet_mentor': {
      const mName = mentor?.name ?? (year < 1975 ? '선배' : '멘토');
      if (year < 1975) {
        return mk(`${mName} 조언 구하기`, '선배 신뢰와 일의 방향을 다집니다', 'rel', '인연');
      }
      if (isCrash || isRateShock) {
        return mk(`${mName} 위기 조언`, '흔들리는 시기 멘토의 경험에서 길을 찾습니다', 'rel', '인연');
      }
      return mk(`${mName} 조언 구하기`, '멘토 신뢰와 커리어 방향을 다집니다', 'rel', '인연');
    }

    case 'rel_care_mother':
      return mk(
        age >= 48 ? '연로한 어머니 돌봄' : '어머니 안부 식사',
        age >= 48
          ? '세월이 깊어진 어머니 곁을 정성껏 챙깁니다'
          : '어머니와 식사를 나누며 마음을 챙깁니다',
        'rel',
        '인연',
      );

    case 'rel_care_father':
      return mk(
        age >= 48 ? '연로한 아버지 문안' : '아버지 찾아뵙기',
        age >= 48
          ? '아버지 건강을 살피며 따뜻한 대화를 나눕니다'
          : '아버지와 안부를 나누고 조언을 듣습니다',
        'rel',
        '인연',
      );

    case 'growth_exercise_health':
      if (state.stats.health < 52) {
        return mk('떨어진 체력 회복', '더 지치기 전에 몸 상태를 서둘러 되돌립니다', 'rest', '건강');
      }
      if (age >= 60) {
        return mk('노년 근력 산책', '체력을 지켜 노후 의료비와 건강 위험을 낮춥니다', 'rest', '건강');
      }
      if (year < 1980) {
        return mk('매일 산책 체력 관리', '꾸준히 몸을 움직여 건강한 기반을 다집니다', 'rest', '건강');
      }
      return mk('운동 체력 관리', '건강을 끌어올리고 노후 위험을 낮춥니다', 'rest', '건강');

    case 'growth_study_finance':
      if (year < 1975) {
        return mk(
          isHighInflation ? '고물가 장부 공부' : '물가 장부 공부',
          '돈 감각과 사기 방어력을 강하게 키웁니다',
          'money',
          '투자',
        );
      }
      if (isCrash) {
        return mk('폭락장 공포 공부', '급락 이유를 뜯어보며 흔들리지 않을 눈을 키웁니다', 'money', '투자');
      }
      if (isRateShock) {
        return mk('고금리 자산 공부', '금리가 치솟는 시기 돈이 흐르는 방향을 읽습니다', 'money', '투자');
      }
      if (isHighInflation) {
        return mk('고물가 자산 방어', '물가에 통장이 깎이지 않을 기준을 익힙니다', 'money', '투자');
      }
      if (isBoom) {
        return mk('과열장 실적 점검', '들뜬 장세에서 거품과 실적을 가려내는 눈을 닦습니다', 'money', '투자');
      }
      if (year >= 2027) {
        return mk('AI 시대 자산 공부', '새 산업과 자금 흐름을 차분히 뜯어봅니다', 'money', '투자');
      }
      return mk('시장 금리 공부', '돈 감각과 사기 방어력을 강하게 키웁니다', 'money', '투자');

    case 'growth_skill_cert':
      if (year < 1985) {
        return mk('주산 실무 기술', '실무 자격을 쌓아 더 나은 자리 발판을 만듭니다', 'work', '성장');
      }
      if (year >= 2027) {
        return mk('AI 신기술 연마', '자동화 시대에도 통할 핵심 실무 기술을 익힙니다', 'work', '성장');
      }
      if (age >= 45) {
        return mk('제2 경력 기술 준비', '중년 이후에도 통할 새 실무 역량을 쌓습니다', 'work', '성장');
      }
      return mk('자격 기술 연마', '일 실력을 올려 이직 발판을 만듭니다', 'work', '성장');

    case 'growth_bold_bet':
      if (year < 1975) {
        return mk('장터 물량 승부', '눈여겨본 거래에 과감한 수익을 노립니다', 'money', '투자');
      }
      if (isCrash) {
        return mk('폭락장 저가 승부', '모두 겁먹은 바닥에서 역발상 수익을 노립니다', 'money', '투자');
      }
      if (isBoom) {
        return mk('상승장 주도주 승부', '달리는 장세에 분석한 종목으로 크게 노립니다', 'money', '투자');
      }
      if (isRateShock) {
        return mk('고금리 틈새 승부', '금리 충격 속 싼 종목을 골라 승부를 겁니다', 'money', '투자');
      }
      return mk('집중 투자 승부', '분석한 종목에 과감한 수익을 노립니다', 'money', '투자');

    case 'growth_bio_clinic': {
      const bioStage = action.alreadyUsed
        ? Math.max(1, state.bioAugmentLevel)
        : state.bioAugmentLevel + 1;
      const bioSub =
        bioStage === 1
          ? '첫 재생 시술로 건강한 100세 기반을 엽니다'
          : bioStage === 2
            ? '장기 노화를 늦춰 초장수 생존력을 끌어올립니다'
            : '최종 시술로 한계 수명을 한 번 더 넓힙니다';
      return mk(`생체 연장 ${bioStage}단계`, bioSub, 'rest', '건강', canHighlight);
    }

    case 'growth_legacy_share':
      return mk(
        age >= 70 ? '평생 회고록 나눔' : '경험 기록 나눔',
        age >= 70
          ? '긴 세월 겪은 이야기를 다음 세대에 남깁니다'
          : '살아온 시행착오를 나누며 보람을 채웁니다',
        'rest',
        '휴식',
      );

    case 'growth_open_arc':
      return mk(
        age < 30
          ? '청년 대형 도전'
          : age < 38
            ? '30대 대형 도전'
            : age >= 40
              ? '인생 2막 큰 도전'
              : '새 장기 도전',
        '현재 경력과 자산에 맞는 큰 기회를 엽니다',
        'work',
        '성장',
        canHighlight,
      );

    default:
      return mk(
        action.label.slice(0, 12),
        action.subtitle,
        action.axis === 'career'
          ? 'work'
          : action.axis === 'assets'
            ? 'money'
            : action.axis === 'relations'
              ? 'rel'
              : 'rest',
        action.axis === 'career'
          ? '일'
          : action.axis === 'assets'
            ? '돈'
            : action.axis === 'relations'
              ? '인연'
              : '성장',
      );
  }
}

export function decorateHubActionTile(
  action: HubActionView,
  state: LifeSimState,
): CuratedHubTile {
  const meta = getTileDecorationMeta(action, state);
  const highlighted = meta.highlighted && !action.disabled && !action.alreadyUsed;
  return {
    action,
    shortTitle: meta.shortTitle,
    shortSub: meta.shortSub,
    shortTag: compactTagFromCost(action, highlighted),
    category: meta.category,
    categoryLabel: meta.categoryLabel,
    highlighted,
  };
}
