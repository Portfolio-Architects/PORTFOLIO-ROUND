import { getAdaptiveCityLabel } from './era-context.js';
import type { LifeEventDefinition } from './types.js';

/**
 * First 6 era- and family-backdrop-driven Age-0 opening scenes (1900~2026 classic, industrial, storefront,
 * apartment complex, and study-room households).
 */
export const OPENING_CLASSIC_EVENTS: readonly LifeEventDefinition[] = [
  {
    id: 'opening_0_hanok_market_morning',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1900,
    maxYear: 1955,
    priority: 100,
    depthAffinity: 'everyday',
    title: '장날 새벽 마당에서 열린 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 삶이 시작됩니다. ${state.profile.familyBackdrop} 장날 아침 마당에 모인 어른들 앞에서 어떤 기질을 먼저 드러낼까요.`;
    },
    choices: [
      {
        id: 'open_hanok_abacus',
        label: '가게 주판알을 만지며 셈 소리에 귀 기울이기',
        detail: '셈과 거래 흐름에 일찍 눈을 뜹니다.',
        effect: {
          cashDeltaMan: 15,
          statsDelta: { literacy: 6, career: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '어릴 때부터 주판알과 장부 소리에 귀를 기울이며 셈 감각을 키웠습니다',
          rippleLabel: '어린 시절 장터 셈 소리에 일찍 눈을 뜸',
          outcomeText: '주판알 튕기는 소리를 따라 웃자 아버지가 장사 감각을 타고났다며 반겼습니다.',
        },
      },
      {
        id: 'open_hanok_brush',
        label: '방구석 서책과 먹 냄새 곁에 오래 머물기',
        detail: '글공부와 집중력의 바탕을 다집니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '어린 시절부터 책과 글자 곁에서 차분히 시간을 보냈습니다',
          rippleLabel: '어릴 적 서책 곁에서 배움의 바탕을 다짐',
          outcomeText: '책장을 넘기는 손짓을 보며 어머니가 배움의 길을 열어 주겠다 다짐했습니다.',
        },
      },
      {
        id: 'open_hanok_yard',
        label: '마당 흙을 밟으며 씩씩하게 기어 다니기',
        detail: '거친 세월을 버틸 체력과 기운을 키웁니다.',
        effect: {
          statsDelta: { health: 7, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 4, mother: 4 },
          addChildhoodHabit: '마당에서 흙을 밟으며 튼튼한 체력을 먼저 길렀습니다',
          rippleLabel: '어릴 적부터 튼튼한 체력으로 거친 세월을 준비함',
          outcomeText: '울음소리부터 우렁차고 기운이 넘쳐 온 동네 어른들이 장사 체격이라 웃었습니다.',
        },
      },
      {
        id: 'open_hanok_guests',
        label: '안마당 손님들 얼굴을 보며 먼저 방긋 웃기',
        detail: '사람들과 금방 어울리는 친화력이 자랍니다.',
        effect: {
          statsDelta: { happiness: 7, career: 2, health: 1 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 7, father: 5 },
          addChildhoodHabit: '낯선 손님에게도 먼저 웃으며 인연을 끌어당기는 성품이 자랐습니다',
          rippleLabel: '어린 시절부터 따뜻한 친화력으로 주변 사랑을 받음',
          outcomeText: '지나가던 이웃들까지 발걸음을 멈추고 안아 주며 집안에 웃음이 번졌습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_war_shelter_bundle',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1930,
    maxYear: 1955,
    priority: 100,
    depthAffinity: 'everyday',
    title: '촛불 아래 보따리 곁에서 맞은 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 첫울음이 울립니다. ${state.profile.familyBackdrop} 뒤숭숭한 시절, 가족이 가장 먼저 챙겨 주고 싶은 바람이 방 안에 맴돕니다.`;
    },
    choices: [
      {
        id: 'open_shelter_ledger',
        label: '쌀독과 비상금을 챙기는 부모님 손길 지켜보기',
        detail: '위기 속에서도 살림을 지키는 감각이 싹틉니다.',
        effect: {
          cashDeltaMan: 15,
          statsDelta: { literacy: 6, health: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '어려운 시절 살림을 아끼는 부모님 모습을 보며 대비 습관을 들였습니다',
          rippleLabel: '격변기 살림 속에서 비상 대비 감각이 일찍 싹틈',
          outcomeText: '어머니가 비상 주머니를 챙길 때마다 말똥한 눈으로 지켜보며 집안의 든든한 힘이 되었습니다.',
        },
      },
      {
        id: 'open_shelter_craft',
        label: '낡은 나무 조각과 도구를 손에 쥐고 뚝딱거리기',
        detail: '어디서든 밥벌이할 손재주와 끈기가 자랍니다.',
        effect: {
          statsDelta: { career: 6, health: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '어릴 때부터 손으로 무언가를 고치고 만드는 끈기를 길렀습니다',
          rippleLabel: '거친 시절 속에서 손재주와 자립심이 일찍 자람',
          outcomeText: '작은 손으로 나무 조각을 맞춰 놀자 아버지가 손기술 하나는 든든하겠다며 고개를 끄덕였습니다.',
        },
      },
      {
        id: 'open_shelter_warmth',
        label: '온 식구 품에 안겨 노래 소리에 맞춰 웃기',
        detail: '고단한 시절을 버티게 하는 가족 유대가 깊어집니다.',
        effect: {
          statsDelta: { happiness: 8, health: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 6 },
          addChildhoodHabit: '어려운 시절에도 가족과 서로 기대며 웃음을 잃지 않았습니다',
          rippleLabel: '고단한 첫해부터 가족과의 단단한 정서 유대를 쌓음',
          outcomeText: '불안한 밤에도 환하게 웃는 얼굴 덕분에 온 식구가 버틸 힘을 얻었습니다.',
        },
      },
      {
        id: 'open_shelter_grit',
        label: '찬 바람 속에서도 씩씩하게 버티며 자라기',
        detail: '병치레 없이 버티는 강인한 기초 체력을 얻습니다.',
        effect: {
          statsDelta: { health: 8, career: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 5, mother: 4 },
          addChildhoodHabit: '열악한 환경 속에서도 씩씩하게 버티는 강한 체력을 다졌습니다',
          rippleLabel: '어릴 적부터 거친 환경에 흔들리지 않는 체력을 얻음',
          outcomeText: '겨울 찬 바람에도 큰 탈 없이 잘 자라며 부모님의 걱정을 덜어 주었습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_factory_alley_sound',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1956,
    maxYear: 1988,
    priority: 100,
    depthAffinity: 'everyday',
    title: '공장 사이렌과 골목 아침으로 열린 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city} 골목에서 ${state.profile.characterName}의 이야기가 시작됩니다. ${state.profile.familyBackdrop} 이른 새벽 출근길 소리가 들리는 집에서 어린 시절 첫 습관이 자리 잡습니다.`;
    },
    choices: [
      {
        id: 'open_factory_bankbook',
        label: '어머니가 서랍에 넣어 두는 적금 통장 구경하기',
        detail: '차곡차곡 모으는 저축 감각을 일찍 익힙니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, happiness: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '서랍 속 적금 통장을 보며 조금씩 모으는 습관을 익혔습니다',
          rippleLabel: '어린 시절 적금 통장을 보며 저축 습관이 싹틈',
          outcomeText: '월급날마다 도장이 찍히는 통장을 보며 돈이 쌓이는 풍경이 자연스러워졌습니다.',
        },
      },
      {
        id: 'open_factory_study',
        label: '라디오 방송과 헌 책 더미를 옆에 두고 놀기',
        detail: '배움으로 길을 넓히려는 호기심이 자랍니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 5, mother: 4 },
          addChildhoodHabit: '라디오 소리와 헌 책을 가까이하며 스스로 배우는 힘을 길렀습니다',
          rippleLabel: '어릴 적부터 배움과 호기심으로 길을 넓힐 씨앗을 심음',
          outcomeText: '어른들 신문과 책장을 만지며 자라는 모습을 보고 가족이 학업에 기대를 걸었습니다.',
        },
      },
      {
        id: 'open_factory_alley',
        label: '골목 아이들 웃음소리를 따라 밖으로 나가기',
        detail: '체력과 동네 인심을 함께 챙깁니다.',
        effect: {
          statsDelta: { health: 6, happiness: 5 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 5, father: 4 },
          addChildhoodHabit: '골목에서 이웃과 어울리며 활기찬 체력과 정을 쌓았습니다',
          rippleLabel: '골목에서 뛰어놀며 튼튼한 체력과 친화력을 얻음',
          outcomeText: '골목 어귀마다 인사를 나누며 자라 동네에서 제일 밝은 아이가 되었습니다.',
        },
      },
      {
        id: 'open_factory_tools',
        label: '아버지 작업 가방 속 부품과 연장 살펴보기',
        detail: '현장 감각과 실무 역량의 씨앗을 얻습니다.',
        effect: {
          statsDelta: { career: 5, health: 4, literacy: 1 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 7 },
          addChildhoodHabit: '아버지 작업 도구를 보며 기술과 현장의 가치를 일찍 배웠습니다',
          rippleLabel: '어린 시절부터 현장 기술과 성실함의 무게를 익힘',
          outcomeText: '기름 냄새 배인 공구를 신기하게 만지자 아버지가 흐뭇하게 머리를 쓰다듬었습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_storefront_counter',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1956,
    maxYear: 2005,
    priority: 100,
    depthAffinity: 'everyday',
    title: '가게 계산대 옆 안방에서 맞은 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 생애가 열립니다. ${state.profile.familyBackdrop} 손님 오가는 문소리와 셈 소리가 어우러진 집안에서 어린 날이 시작됩니다.`;
    },
    choices: [
      {
        id: 'open_store_coin',
        label: '거스름돈 동전 소리와 손님 흥정 지켜보기',
        detail: '시세와 마진에 대한 직관이 일찍 열립니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, career: 3 },
          investDepthDelta: 3,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '가게 계산대 옆에서 동전과 흥정 소리를 들으며 장사 감각을 익혔습니다',
          rippleLabel: '어릴 적 가게 계산대 옆에서 시세와 거래 감각을 익힘',
          outcomeText: '동전 세는 소리에 눈을 반짝이며 어른들 사이에서 장사꾼 감각이라는 말을 들었습니다.',
        },
      },
      {
        id: 'open_store_smile',
        label: '가게에 들른 단골 손님들에게 방긋 손 흔들기',
        detail: '사람 마음을 얻는 사교성과 행복감이 커집니다.',
        effect: {
          statsDelta: { happiness: 7, career: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 6, father: 5 },
          addChildhoodHabit: '단골 손님들과 눈을 맞추며 사람을 대하는 여유를 배웠습니다',
          rippleLabel: '어릴 때부터 손님 응대와 친화력이 자연스럽게 자리 잡음',
          outcomeText: '가게 마스코트처럼 웃어 주자 단골들이 올 때마다 과자와 덕담을 건넸습니다.',
        },
      },
      {
        id: 'open_store_books',
        label: '가게 뒤쪽 조용한 방에서 그림책만 파고들기',
        detail: '분주한 환경 속에서도 흔들리지 않는 집중력을 기릅니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '분주한 가게 뒤편에서도 혼자 책에 몰두하는 집중력을 길렀습니다',
          rippleLabel: '어린 시절부터 흔들리지 않는 자기 집중력을 키움',
          outcomeText: '문소리가 울려도 책에서 눈을 떼지 않아 부모님이 공부 쪽 재능을 눈여겨보았습니다.',
        },
      },
      {
        id: 'open_store_energy',
        label: '점심시간마다 바깥 공터로 나가 마음껏 뛰놀기',
        detail: '활발한 기운과 튼튼한 몸을 먼저 다집니다.',
        effect: {
          statsDelta: { health: 7, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 5, mother: 4 },
          addChildhoodHabit: '바깥 공터에서 실컷 뛰어놀며 튼튼한 기초 체력을 쌓았습니다',
          rippleLabel: '어릴 적부터 튼튼한 체력과 밝은 에너지를 다짐',
          outcomeText: '가게 앞마당을 종횡무진 누비며 잔병치레 없이 튼튼하게 자랐습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_apartment_complex_dawn',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1978,
    maxYear: 2010,
    priority: 100,
    depthAffinity: 'everyday',
    title: '새 단지 아침 방송과 함께 연 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 인생이 시작됩니다. ${state.profile.familyBackdrop} 단지 놀이터와 통근 버스 소리가 들리는 거실에서 첫해 풍경이 펼쳐집니다.`;
    },
    choices: [
      {
        id: 'open_apt_saving',
        label: '부모님이 청약 통장과 가계부를 정리하는 곁에 앉기',
        detail: '주거와 저축 계획의 중요성을 자연스럽게 접합니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, happiness: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '집에서 통장과 가계부를 챙기는 풍경을 보며 저축 감각을 익혔습니다',
          rippleLabel: '어릴 적부터 통장과 주거 계획을 가까이에서 보고 자람',
          outcomeText: '월말마다 숫자를 맞추는 부모님 옆에서 놀며 돈 관리가 일상이 되었습니다.',
        },
      },
      {
        id: 'open_apt_blocks',
        label: '거실 바닥에 조립 블록을 높이 쌓아 올리기',
        detail: '설계 감각과 끈기 있는 문제 해결력이 자랍니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '블록을 쌓고 고치며 끝까지 완성하는 끈기를 길렀습니다',
          rippleLabel: '어린 시절 블록 놀이로 설계 감각과 집중력을 키움',
          outcomeText: '무너져도 다시 쌓아 올리는 모습을 보며 아버지가 공학자 감이라며 웃었습니다.',
        },
      },
      {
        id: 'open_apt_playground',
        label: '단지 놀이터 모래밭에서 또래들과 어울리기',
        detail: '건강한 체력과 친화력을 동시에 챙깁니다.',
        effect: {
          statsDelta: { health: 6, happiness: 5 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 5, father: 5 },
          addChildhoodHabit: '단지 놀이터에서 또래들과 어울리며 체력과 사교성을 쌓았습니다',
          rippleLabel: '어린 시절 놀이터에서 밝은 체력과 사교성을 다짐',
          outcomeText: '매일 오후 놀이터에 나가 또래들과 금세 친해지며 활기차게 자랐습니다.',
        },
      },
      {
        id: 'open_apt_weekend_trip',
        label: '주말마다 가족 나들이를 따라다니며 바깥 구경하기',
        detail: '넓은 시야와 따뜻한 가족 기억을 채웁니다.',
        effect: {
          statsDelta: { happiness: 7, health: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 7, father: 7 },
          addChildhoodHabit: '주말 가족 나들이를 통해 넓은 시야와 정서적 여유를 길렀습니다',
          rippleLabel: '가족과 함께한 주말 기억이 정서적 바탕이 됨',
          outcomeText: '부모님 손을 잡고 동네 밖 세상을 구경하며 가족 사이가 더욱 가까워졌습니다.',
        },
      },
    ],
  },
  {
    id: 'opening_0_gangnam_study_room',
    category: 'youth',
    minAge: 0,
    maxAge: 0,
    minYear: 1975,
    maxYear: 2026,
    priority: 100,
    depthAffinity: 'everyday',
    title: '책장 가득한 거실에서 시작한 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 삶이 출발합니다. ${state.profile.familyBackdrop} 전집과 경제 신문이 놓인 거실에서 가족의 기대 속에 첫해를 보냅니다.`;
    },
    choices: [
      {
        id: 'open_study_numbers',
        label: '경제 신문 표지와 숫자 그림책을 만지작거리기',
        detail: '숫자와 자산 흐름에 대한 호기심이 일찍 열립니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { literacy: 7, career: 2 },
          investDepthDelta: 3,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '거실 신문과 숫자 책을 가까이하며 경제 흐름에 눈을 떴습니다',
          rippleLabel: '어릴 적부터 숫자 감각과 경제 흐름에 일찍 친숙해짐',
          outcomeText: '부모님이 아기 이름으로 첫 통장을 열어 주며 일찍부터 자산 감각을 심어 주었습니다.',
        },
      },
      {
        id: 'open_study_reading',
        label: '세계 동화 전집과 지구본 앞에서 시간 보내기',
        detail: '학습 역량과 넓은 진로 시야가 자랍니다.',
        effect: {
          statsDelta: { career: 7, literacy: 2 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 7 },
          addChildhoodHabit: '전집과 지구본을 벗 삼아 넓은 시야와 학습 역량을 쌓았습니다',
          rippleLabel: '어린 시절부터 책과 세계 지도로 큰 진로 시야를 키움',
          outcomeText: '책장을 넘길 때마다 눈빛이 또렷해져 가족들이 일찍부터 교육 계획을 세웠습니다.',
        },
      },
      {
        id: 'open_study_park',
        label: '교재 대신 공원 잔디밭으로 나가 뛰어놀기',
        detail: '치열한 환경 속에서도 건강과 자기 속도를 지킵니다.',
        effect: {
          statsDelta: { health: 7, happiness: 5 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 4, father: 6 },
          addChildhoodHabit: '경쟁 분위기 속에서도 바깥 활동으로 자기 속도와 체력을 지켰습니다',
          rippleLabel: '어릴 때부터 자기 속도와 체력을 지키는 성향이 자리 잡음',
          outcomeText: '실내보다 바깥 바람을 좋아하는 덕분에 밝고 튼튼한 기질로 자라났습니다.',
        },
      },
      {
        id: 'open_study_music',
        label: '가족 모임에서 노래와 장난으로 분위기 띄우기',
        detail: '관계 감각과 정서적 여유가 풍부해집니다.',
        effect: {
          statsDelta: { happiness: 8, career: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 7, father: 6 },
          addChildhoodHabit: '가족과 친지 모임에서 밝은 에너지로 관계를 잇는 성품을 길렀습니다',
          rippleLabel: '어린 시절부터 풍요로운 정서와 친화력을 쌓음',
          outcomeText: '웃음이 끊이지 않는 거실 덕분에 집안 분위기가 한결 부드러워졌습니다.',
        },
      },
    ],
  },
];
