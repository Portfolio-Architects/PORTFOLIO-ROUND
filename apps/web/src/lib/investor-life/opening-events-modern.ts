import { getAdaptiveCityLabel } from './era-context.js';
import type { LifeEventDefinition } from './types.js';

/**
 * Remaining 6 era- and family-backdrop-driven Age-0 opening scenes (rural orchard, tight-rent room,
 * dual-income daycare, IMF gold box, smart-home tablet, and quiet library households).
 */
export const OPENING_MODERN_EVENTS: readonly LifeEventDefinition[] = [
  {
    id: 'opening_0_rural_orchard_breeze',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1900,
    maxYear: 2026,
    priority: 100,
    depthAffinity: 'everyday',
    title: '고향 바람과 친척들 웃음 속 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 첫해가 열립니다. ${state.profile.familyBackdrop} 탁 트인 고향 하늘 아래 친척과 이웃이 모여 새 생명을 반깁니다.`;
    },
    choices: [
      {
        id: 'open_rural_nature',
        label: '마당과 들판 바람을 쐬며 튼튼하게 자라기',
        detail: '도시에서 쉽게 얻기 힘든 강인한 체력을 쌓습니다.',
        effect: {
          statsDelta: { health: 8, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 5, mother: 5 },
          addChildhoodHabit: '고향 들판과 맑은 공기 속에서 튼튼한 기초 체력을 길렀습니다',
          rippleLabel: '고향 자연 속에서 평생 갈 튼튼한 체력을 다짐',
          outcomeText: '넓은 마당에서 뛰놀며 자라 어른들이 건강 하나는 걱정 없겠다며 웃었습니다.',
        },
      },
      {
        id: 'open_rural_market',
        label: '동네 장터와 농산물 거래 풍경 구경하기',
        detail: '실물 가치와 가격 감각을 몸으로 익힙니다.',
        effect: {
          cashDeltaMan: 15,
          statsDelta: { literacy: 6, career: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '고향 장터와 살림 현장에서 물건 값의 흐름을 일찍 보았습니다',
          rippleLabel: '고향 장터 풍경 속에서 실물 경제 감각이 일찍 싹틈',
          outcomeText: '계절마다 달라지는 장터 시세를 구경하며 어른들 이야기에 귀를 쫑긋 세웠습니다.',
        },
      },
      {
        id: 'open_rural_books',
        label: '큰 세상 이야기가 담긴 책과 지도 펼쳐 보기',
        detail: '고향 너머 더 넓은 무대를 꿈꾸는 동력이 자랍니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '어릴 적부터 지도와 책을 보며 더 넓은 세상을 꿈꾸었습니다',
          rippleLabel: '고향에서 넓은 세상을 향한 배움의 의지가 싹틈',
          outcomeText: '큰 도시와 바깥 세상 이야기에 눈을 반짝이며 일찍부터 큰 꿈을 품었습니다.',
        },
      },
      {
        id: 'open_rural_family',
        label: '이웃 어른들과 친척들 품에서 정 나누기',
        detail: '고향의 따뜻한 유대와 정서적 안정이 깊어집니다.',
        effect: {
          statsDelta: { happiness: 8, health: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 6 },
          addChildhoodHabit: '친척과 이웃의 따뜻한 정 속에서 사람 믿는 여유를 길렀습니다',
          rippleLabel: '고향과 가족의 정이 평생의 정서적 뿌리가 됨',
          outcomeText: '명절마다 웃음이 넘치는 집안에서 사랑을 듬뿍 받으며 자랐습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_tight_rent_room',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1956,
    maxYear: 2026,
    priority: 100,
    depthAffinity: 'everyday',
    title: '작은 방 형광등 아래서 시작된 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 생애가 시작됩니다. ${state.profile.familyBackdrop} 방은 좁지만 부모님은 아이 앞에서만큼은 웃음을 잃지 않으려 애씁니다.`;
    },
    choices: [
      {
        id: 'open_tight_jar',
        label: '동전을 모으는 작은 저금통을 소중히 쥐기',
        detail: '작은 돈의 무게를 아는 단단한 절약 습관이 싹틉니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 7, career: 2 },
          investDepthDelta: 3,
          relationshipDeltas: { mother: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '어려운 살림 속 동전 저금통을 보며 일찍 돈의 무게를 알았습니다',
          rippleLabel: '빠듯한 살림 속에서 절약과 종잣돈 감각이 일찍 자리 잡음',
          outcomeText: '동전 하나도 허투루 버리지 않는 습관이 어릴 때부터 자연스럽게 자리 잡았습니다.',
        },
      },
      {
        id: 'open_tight_resolve',
        label: '도서관에서 빌려 온 책을 끝까지 물고 늘어지기',
        detail: '스스로 길을 뚫겠다는 성취 동력이 일찍 자랍니다.',
        effect: {
          statsDelta: { career: 7, literacy: 2 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '빌려 온 책을 놓지 않으며 스스로 돌파할 실력을 키웠습니다',
          rippleLabel: '어린 시절부터 배움으로 출발선을 넘겠다는 의지가 자람',
          outcomeText: '헌 책도 보물처럼 아끼며 읽는 모습에 부모님이 눈시울을 붉히며 응원했습니다.',
        },
      },
      {
        id: 'open_tight_hug',
        label: '고단한 퇴근길 부모님 품에 안겨 웃어 주기',
        detail: '형편보다 단단한 가족 결속과 행복을 쌓습니다.',
        effect: {
          statsDelta: { happiness: 8, health: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 9, father: 8 },
          addChildhoodHabit: '고단한 날에도 가족이 서로를 다독이며 버티는 법을 배웠습니다',
          rippleLabel: '어려운 형편 속에서도 가족 결속을 가장 먼저 지켜 냄',
          outcomeText: '좁은 방에 웃음소리가 번지자 부모님이 고단함을 잊고 다시 힘을 냈습니다.',
        },
      },
      {
        id: 'open_tight_stamina',
        label: '잔병치레 없이 밥 한 그릇씩 뚝딱 비우기',
        detail: '병원비 걱정 없는 튼튼한 몸으로 출발합니다.',
        effect: {
          statsDelta: { health: 8, happiness: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 6, father: 5 },
          addChildhoodHabit: '잘 먹고 잘 뛰놀며 스스로 버티는 건강한 몸을 먼저 만들었습니다',
          rippleLabel: '튼튼한 건강으로 어려운 시절을 버틸 바탕을 세움',
          outcomeText: '무엇이든 잘 먹고 씩씩하게 자라 주니 그 자체로 집안의 큰 복이 되었습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_dual_income_daycare',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1988,
    maxYear: 2026,
    priority: 100,
    depthAffinity: 'everyday',
    title: '바쁜 맞벌이 아침 속에서 열린 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 이야기가 시작됩니다. ${state.profile.familyBackdrop} 이른 아침 출근 준비와 조부모님 손길이 교차하는 바쁜 일상 속에서 첫해를 맞습니다.`;
    },
    choices: [
      {
        id: 'open_dual_independent',
        label: '혼자 장난감을 정리하며 일찍 자립심 보이기',
        detail: '스스로 문제를 해결하는 실무 감각이 일찍 자랍니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 5, mother: 5 },
          addChildhoodHabit: '맞벌이 가정에서 일찍 제 몫을 챙기는 자립심을 길렀습니다',
          rippleLabel: '어릴 적부터 스스로 할 일을 챙기는 자립심이 자람',
          outcomeText: '자기 물건을 스스로 챙기는 모습에 바쁜 부모님이 한결 마음을 놓았습니다.',
        },
      },
      {
        id: 'open_dual_friends',
        label: '어린이집 또래들과 어울리며 금세 분위기 익히기',
        detail: '사회성과 밝은 정서를 일찍 다집니다.',
        effect: {
          statsDelta: { happiness: 7, health: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '어릴 때부터 또래 무리에 자연스럽게 녹아드는 친화력을 익혔습니다',
          rippleLabel: '어린 시절부터 사회성과 밝은 기운이 돋보임',
          outcomeText: '낯가림 없이 친구들과 어울리며 어디서든 잘 적응하는 아이로 자랐습니다.',
        },
      },
      {
        id: 'open_dual_grandma_jar',
        label: '조부모님이 쥐여 준 용돈을 아기 통장에 모으기',
        detail: '어린 시절 종잣돈과 저축 습관이 일찍 시작됩니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { literacy: 6, happiness: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6, father: 4 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '조부모님 용돈을 아기 통장에 모아 두며 저축 감각을 키웠습니다',
          rippleLabel: '어릴 때 연 아기 통장으로 저축의 씨앗을 심음',
          outcomeText: '명절과 생일마다 들어온 돈이 차곡차곡 쌓이며 든든한 출발선이 마련되었습니다.',
        },
      },
      {
        id: 'open_dual_evening_walk',
        label: '퇴근한 부모님과 저녁 산책하며 몸 풀기',
        detail: '건강한 생활 리듬과 깊은 가족 정을 함께 챙깁니다.',
        effect: {
          statsDelta: { health: 6, happiness: 6 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 8 },
          addChildhoodHabit: '바쁜 평일에도 저녁 산책으로 가족과 체력을 함께 챙겼습니다',
          rippleLabel: '저녁 산책 습관으로 건강과 가족 유대를 함께 다짐',
          outcomeText: '짧더라도 매일 저녁 함께 걷는 시간이 온 가족에게 가장 소중한 휴식이 되었습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_imf_gold_box',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1995,
    maxYear: 2006,
    priority: 100,
    depthAffinity: 'everyday',
    title: '뉴스 속보와 금반지 상자 곁의 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 첫해가 열립니다. ${state.profile.familyBackdrop} 거실 텔레비전 경제 뉴스가 시끄럽던 시절, 가족이 미래를 대비하며 아이를 품에 안습니다.`;
    },
    choices: [
      {
        id: 'open_imf_gold_keep',
        label: '서랍 속 돌반지 대신 장기 저축 통장을 먼저 열기',
        detail: '금리와 복리의 위력을 일찍 체감하는 바탕이 됩니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { literacy: 7, career: 2 },
          investDepthDelta: 3,
          relationshipDeltas: { father: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '격변기 경제 뉴스 속에서 일찍부터 저축과 분산 감각을 배웠습니다',
          rippleLabel: '격변의 시절에 열린 저축 통장이 자산 감각의 출발이 됨',
          outcomeText: '고금리 시절 부모님이 열어 준 아기 통장이 훗날 첫 종잣돈의 밑거름이 되었습니다.',
        },
      },
      {
        id: 'open_imf_skill',
        label: '컴퓨터 키보드와 장난감 기계를 호기심 어린 눈으로 누르기',
        detail: '새 시대 기술에 대한 감각이 일찍 열립니다.',
        effect: {
          statsDelta: { career: 7, literacy: 2 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 5, mother: 4 },
          addChildhoodHabit: '어릴 적부터 새 기계와 기술에 거리낌 없이 다가갔습니다',
          rippleLabel: '새 시대 기술과 변화에 빠르게 적응하는 감각이 싹틈',
          outcomeText: '반짝이는 화면과 버튼에 금세 반응하며 새 시대를 살아갈 호기심을 드러냈습니다.',
        },
      },
      {
        id: 'open_imf_solidarity',
        label: '불안한 뉴스 속에서도 식구들 웃음을 끌어내기',
        detail: '위기에도 흔들리지 않는 가족 결속과 정서를 쌓습니다.',
        effect: {
          statsDelta: { happiness: 8, health: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 7 },
          addChildhoodHabit: '어려운 경제 분위기 속에서도 가족과 서로 기대는 힘을 길렀습니다',
          rippleLabel: '불안한 시절에 쌓은 가족 결속이 평생의 힘이 됨',
          outcomeText: '뉴스를 끄고 아이 웃음소리에 귀 기울이며 집안에 다시 온기가 돌았습니다.',
        },
      },
      {
        id: 'open_imf_outdoor',
        label: '근처 공원과 운동장을 누비며 체력부터 다지기',
        detail: '긴 마라톤 같은 인생을 버틸 체력을 먼저 얻습니다.',
        effect: {
          statsDelta: { health: 8, happiness: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 5, father: 5 },
          addChildhoodHabit: '어릴 때부터 야외 활동으로 흔들리지 않는 기초 체력을 길렀습니다',
          rippleLabel: '어린 시절 야외 활동으로 튼튼한 체력을 확보함',
          outcomeText: '해 질 녘까지 공원에서 뛰어놀며 밝고 건강한 기질로 자라났습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_smart_home_tablet',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 2010,
    maxYear: 2026,
    priority: 100,
    depthAffinity: 'everyday',
    title: '화면 불빛과 알림 소리 속에서 연 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 생애가 시작됩니다. ${state.profile.familyBackdrop} 거실에 스마트폰과 디지털 기기가 일상인 시대에 첫 발걸음을 뗍니다.`;
    },
    choices: [
      {
        id: 'open_smart_account',
        label: '부모님이 아기 명의로 장기 투자 계좌를 열어 주기',
        detail: '어린 나이부터 시간과 복리의 힘을 곁에 둡니다.',
        effect: {
          usStockDeltaMan: 25,
          statsDelta: { literacy: 7, career: 2 },
          investDepthDelta: 4,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '태어나자마자 열린 장기 계좌 덕분에 복리 개념을 자연스레 접했습니다',
          rippleLabel: '첫해에 열린 장기 계좌가 글로벌 자산 감각의 씨앗이 됨',
          outcomeText: '명절 용돈이 모일 때마다 장기 계좌에 쌓이는 풍경이 자연스러운 일상이 되었습니다.',
        },
      },
      {
        id: 'open_smart_curiosity',
        label: '소리 나는 그림책과 과학 교구로 호기심 키우기',
        detail: '새로운 기술과 학습을 즐기는 힘이 자랍니다.',
        effect: {
          statsDelta: { career: 7, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '어릴 때부터 과학 교구와 책으로 스스로 탐구하는 재미를 알았습니다',
          rippleLabel: '어린 시절 탐구 놀이가 미래 기술 적응력의 바탕이 됨',
          outcomeText: '왜 움직이는지 한참을 들여다보는 모습에 부모님이 탐구심이 남다르다 감탄했습니다.',
        },
      },
      {
        id: 'open_smart_unplug',
        label: '화면을 끄고 공원과 숲 체험으로 몸을 움직이기',
        detail: '디지털 시대에도 흔들리지 않는 체력과 여유를 얻습니다.',
        effect: {
          statsDelta: { health: 8, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 6, father: 6 },
          addChildhoodHabit: '화면 대신 바깥 놀이로 체력과 집중력을 먼저 다졌습니다',
          rippleLabel: '디지털 시대에도 몸을 움직이는 건강한 습관을 세움',
          outcomeText: '흙을 만지고 뛰어노는 주말 덕분에 밝고 튼튼한 기질로 성장했습니다.',
        },
      },
      {
        id: 'open_smart_family_album',
        label: '가족과 함께 웃고 대화하는 저녁 시간 채우기',
        detail: '사람과의 깊은 유대와 정서적 안정감이 자랍니다.',
        effect: {
          statsDelta: { happiness: 8, career: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 8 },
          addChildhoodHabit: '저녁마다 가족과 눈을 맞추며 대화하는 따뜻한 습관이 자리 잡았습니다',
          rippleLabel: '따뜻한 가정 대화가 평생의 정서적 안전망이 됨',
          outcomeText: '하루 끝마다 서로 얼굴을 보며 웃는 시간이 집안의 가장 큰 힘으로 남았습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_quiet_library_home',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1956,
    maxYear: 2026,
    priority: 100,
    depthAffinity: 'everyday',
    title: '신문 넘기는 소리와 조용한 안방의 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 이야기가 출발합니다. ${state.profile.familyBackdrop} 차분한 집안 분위기 속에서 가족의 생활 습관을 자연스레 닮아 갑니다.`;
    },
    choices: [
      {
        id: 'open_quiet_ledger',
        label: '영수증과 가계부를 정리하는 손길을 가까이 보기',
        detail: '꼼꼼한 지출 감각과 저축 기준이 일찍 자리 잡습니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, health: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '조용히 가계부를 적는 집안 분위기에서 절제된 돈 감각을 배웠습니다',
          rippleLabel: '어린 시절 가계부 정리 풍경 속에서 지출 기준이 싹틈',
          outcomeText: '필요한 것과 나중에 살 것을 구분하는 습관이 자연스럽게 스며들었습니다.',
        },
      },
      {
        id: 'open_quiet_puzzle',
        label: '규칙이 있는 퍼즐과 그림 카드를 끝까지 맞추기',
        detail: '논리력과 전문 역량의 싹이 자랍니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '퍼즐과 규칙 놀이를 즐기며 차근차근 문제를 푸는 힘을 길렀습니다',
          rippleLabel: '어릴 적 퍼즐 놀이로 논리력과 끈기가 자람',
          outcomeText: '한 번 잡은 퍼즐은 끝을 보고야 마는 성격에 어른들이 혀를 내둘렀습니다.',
        },
      },
      {
        id: 'open_quiet_walk',
        label: '이른 아침 동네 산책길을 따라 바깥 바람 쐬기',
        detail: '규칙적인 생활 리듬과 건강한 체력을 쌓습니다.',
        effect: {
          statsDelta: { health: 7, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 5, mother: 5 },
          addChildhoodHabit: '아침 산책으로 규칙적인 생활 리듬과 체력을 다졌습니다',
          rippleLabel: '어린 시절 아침 산책으로 건강한 생활 리듬을 세움',
          outcomeText: '규칙적인 산책과 낮잠 덕분에 유난히 건강하고 편안한 첫해를 보냈습니다.',
        },
      },
      {
        id: 'open_quiet_story',
        label: '가족이 들려주는 옛이야기에 귀 기울이며 웃기',
        detail: '풍부한 공감력과 가족 유대가 깊어집니다.',
        effect: {
          statsDelta: { happiness: 8, career: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 6 },
          addChildhoodHabit: '가족의 이야기를 들으며 공감력과 표현력을 함께 키웠습니다',
          rippleLabel: '이야기가 흐르는 집안에서 깊은 공감력이 자람',
          outcomeText: '가족 목소리에 맞춰 웃고 옹알이하며 집안의 보물로 사랑받았습니다.',
        },
      },
    ],
  },
];
