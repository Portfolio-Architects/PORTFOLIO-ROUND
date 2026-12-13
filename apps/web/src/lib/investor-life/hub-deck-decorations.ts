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
  const { career, year, age } = state;
  const regionShort = REGION_META[state.currentRegion].shortLabel;
  const partner = getRelationshipById(state.relationships, 'partner');
  const friend = getRelationshipById(state.relationships, 'friend');
  const mentor = getRelationshipById(state.relationships, 'mentor');
  const child = getRelationshipById(state.relationships, 'child');
  const isMarried = state.flags.includes('married');
  const canHighlight = !action.disabled && !action.alreadyUsed;

  switch (action.id) {
    case 'career_work_hard':
      if (career === 'student' || career === 'infant') {
        return mk(
          year < 1975 ? '학업 기술 연마' : '전공 공부 몰입',
          '일 실력과 돈 감각을 끌어올립니다',
          'work',
          '공부',
        );
      }
      if (career === 'retired') {
        return mk('자문 소일거리', '경험을 나누고 용돈과 활력을 챙깁니다', 'work', '일');
      }
      if (career === 'startup_founder' || career === 'freelancer') {
        return mk('거래처 영업 확대', '매출과 계약 기회를 늘립니다', 'work', '일');
      }
      return mk(
        '핵심 과제 몰입',
        year < 1975 ? '실력과 일터 인정을 높입니다' : '실력과 성과급 기회를 높입니다',
        'work',
        '일',
      );

    case 'career_first_job':
      return mk(
        year < 1975 ? '첫 일자리 구하기' : '첫 직장 입사',
        year < 1975
          ? '학생을 마치고 첫 소득과 선배를 엽니다'
          : '학생을 마치고 연봉과 멘토를 엽니다',
        'work',
        '일',
        canHighlight,
      );

    case 'career_negotiate_raise':
      return mk(
        career === 'startup_founder' || career === 'freelancer'
          ? '단가 인상 협상'
          : year < 1975
            ? '급여 인상 승진'
            : '연봉 협상 승진',
        '실력 기반 보상과 직급을 끌어올립니다',
        'work',
        '일',
      );

    case 'career_pivot_corporate': {
      const needsProJump = career === 'conglomerate' || career === 'tech_it';
      return mk(
        needsProJump ? '전문직 도약' : year < 1975 ? '큰 자리 이직' : '조건 좋은 이직',
        year < 1975
          ? '경력을 발판 삼아 나은 자리로 옮깁니다'
          : '경력을 발판 삼아 높은 연봉으로 옮깁니다',
        'work',
        '일',
        canHighlight,
      );
    }

    case 'career_pivot_independent':
      return mk(
        career === 'startup_founder'
          ? '사업 확장 유치'
          : career === 'retired'
            ? '현역 복귀 도전'
            : year < 1980
              ? '작은 가게 독립'
              : '프리랜서 독립',
        '월급 밖에서 내 이름으로 소득을 만듭니다',
        'work',
        '일',
        career !== 'startup_founder' && canHighlight,
      );

    case 'career_side_hustle':
      return mk(
        career === 'student' || career === 'infant'
          ? year < 1975
            ? '상점 일손 돕기'
            : '알바 종잣돈'
          : year < 1975
            ? '장터 부업 챙기기'
            : '퇴근 후 부업',
        '당장 쓸 현금 흐름을 보탭니다',
        'money',
        '돈',
      );

    case 'career_rest':
      return mk(
        career === 'student' || career === 'infant' || career === 'retired'
          ? '푹 쉬어 가기'
          : '휴가 재충전',
        '체력과 행복을 회복하고 피로를 텁니다',
        'rest',
        '휴식',
      );

    case 'career_retire_now':
      return mk('은퇴 시작하기', '근로를 정리하고 건강과 시간을 우선합니다', 'rest', '휴식', canHighlight);

    case 'assets_repay_debt':
      return mk('대출 중도 상환', '이자 부담을 줄이고 신용을 높입니다', 'money', '돈', canHighlight);

    case 'assets_sell_home':
      return mk('집 팔고 전세로', '보유 주택을 정리해 현금을 확보합니다', 'money', '집');

    case 'assets_buy_home': {
      const compactRegion = regionShort === '지방 중소도시' ? '지방' : regionShort;
      return mk(`${compactRegion} 내 집 마련`, '내 이름의 집으로 생활 뿌리를 내립니다', 'money', '집', canHighlight);
    }

    case 'assets_move_independent':
      return mk(
        year < 1960 ? '독립 셋방 얻기' : '자취 독립 시작',
        '부모님 댁에서 나와 홀로서기를 시작합니다',
        'money',
        '집',
        canHighlight,
      );

    case 'assets_upgrade_jeonse':
      return mk('전세로 갈아타기', '매달 나가는 월세 부담을 낮춥니다', 'money', '집', canHighlight);

    case 'assets_move_seoul':
      return mk('서울 수도권 상경', '더 넓은 일자리와 소득 기회를 잡습니다', 'money', '집');

    case 'assets_move_rural':
      return mk('지방 정착 이사', '고정비를 줄이고 건강과 여유를 찾습니다', 'rest', '집');

    case 'assets_trim_budget':
      return mk('생활비 구조 절감', '고정 지출을 줄여 저축 여력을 넓힙니다', 'money', '돈');

    case 'assets_reverse_mortgage':
      return mk('주택연금 가입', '집에 살며 매년 노후 현금을 받습니다', 'money', '돈', canHighlight);

    case 'assets_pension_plan':
      return mk(
        year < 1988 ? '노후 저축 분리' : '노후 연금 보강',
        year < 1988
          ? '은퇴 뒤 매년 쓸 장기 저축 기반을 키웁니다'
          : '은퇴 뒤 매년 들어올 연금 기반을 키웁니다',
        'money',
        '돈',
      );

    case 'rel_date_partner': {
      const pName = partner?.name ?? (isMarried ? '배우자' : '연인');
      return mk(
        isMarried ? '배우자와 저녁' : year < 1960 ? '연인과 산책' : '연인과 데이트',
        `${withParticle(pName, 'waGwa')} 친밀도와 행복을 채웁니다`,
        'rel',
        '인연',
      );
    }

    case 'rel_propose_marriage':
      return mk(
        '결혼 제안하기',
        `${withParticle(partner?.name ?? '연인', 'waGwa')} 새 가정을 꾸립니다`,
        'rel',
        '인연',
        canHighlight,
      );

    case 'rel_plan_child':
      return mk('자녀 계획 세우기', '배우자와 새 식구 맞이를 준비합니다', 'rel', '인연', canHighlight);

    case 'rel_find_partner':
      return mk('새 인연 만나기', '마음이 통하는 연인을 만나 관계를 넓힙니다', 'rel', '인연');

    case 'rel_care_child': {
      const cAge = child ? Math.max(0, age - child.metAge) : 0;
      return mk(
        cAge < 18 ? '자녀와 나들이' : '자녀와 식사',
        `${withParticle(child?.name ?? '자녀', 'waGwa')} 따뜻한 대화를 나눕니다`,
        'rel',
        '인연',
      );
    }

    case 'rel_hangout_friend':
      return mk(`단짝 ${friend?.name ?? '친구'} 만남`, '오랜 우정과 일터 소식을 나눕니다', 'rel', '인연');

    case 'rel_meet_mentor':
      return mk(
        `${mentor?.name ?? (year < 1975 ? '선배' : '멘토')} 조언 구하기`,
        year < 1975 ? '선배 신뢰와 일의 방향을 다집니다' : '멘토 신뢰와 커리어 방향을 다집니다',
        'rel',
        '인연',
      );

    case 'rel_care_mother':
      return mk('어머니 안부 식사', '어머니와 식사를 나누며 마음을 챙깁니다', 'rel', '인연');

    case 'rel_care_father':
      return mk('아버지 찾아뵙기', '아버지와 안부를 나누고 조언을 듣습니다', 'rel', '인연');

    case 'growth_exercise_health':
      return mk('운동 체력 관리', '건강을 끌어올리고 노후 위험을 낮춥니다', 'rest', '건강');

    case 'growth_study_finance':
      return mk(
        year < 1975 ? '물가 장부 공부' : '시장 금리 공부',
        '돈 감각과 사기 방어력을 강하게 키웁니다',
        'money',
        '투자',
      );

    case 'growth_skill_cert':
      return mk('자격 기술 연마', '일 실력을 올려 이직 발판을 만듭니다', 'work', '성장');

    case 'growth_bold_bet':
      return mk('집중 투자 승부', '분석한 종목에 과감한 수익을 노립니다', 'money', '투자');

    case 'growth_bio_clinic': {
      const bioStage = action.alreadyUsed
        ? Math.max(1, state.bioAugmentLevel)
        : state.bioAugmentLevel + 1;
      return mk(`생체 연장 ${bioStage}단계`, '건강 수명과 초장수 생존력을 높입니다', 'rest', '건강', canHighlight);
    }

    case 'growth_legacy_share':
      return mk('경험 기록 나눔', '살아온 시행착오를 나누며 보람을 채웁니다', 'rest', '휴식');

    case 'growth_open_arc':
      return mk('새 장기 도전', '현재 경력과 자산에 맞는 큰 기회를 엽니다', 'work', '성장', canHighlight);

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
