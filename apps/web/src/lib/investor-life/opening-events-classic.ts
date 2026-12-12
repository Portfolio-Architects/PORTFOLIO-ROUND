import { getAdaptiveCityLabel } from './era-context.js';
import type { LifeEventDefinition } from './types.js';

/**
 * First 6 era- and family-backdrop-driven Age-0 opening scenes (1900~2026 classic, industrial, storefront,
 * apartment complex, and study-room households).
 * Framed strictly as infant / first-birthday (첫돌) parenting priorities and doljabi moments so no choice
 * implies school-age child behavior at age 0.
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
    title: '장날 새벽 안방에서 맞은 첫돌',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 삶이 시작됩니다. ${state.profile.familyBackdrop} 첫돌을 맞은 안방에 식구들이 둘러앉아 돌상을 차리고 첫해의 바람을 모읍니다.`;
    },
    choices: [
      {
        id: 'open_hanok_abacus',
        label: '돌상 위 주판과 엽전에 먼저 손을 뻗기',
        detail: '셈과 살림 감각의 씨앗이 일찍 싹틉니다.',
        effect: {
          cashDeltaMan: 15,
          statsDelta: { literacy: 6, career: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '첫돌 상에서 주판을 쥔 뒤 집안 셈 소리를 들으며 자랐습니다',
          rippleLabel: '첫돌에 주판을 쥐며 셈 감각의 씨앗을 품음',
          outcomeText: '작은 손으로 주판알을 꼭 쥐자 아버지가 장사 감각을 타고났다며 크게 웃었습니다.',
        },
      },
      {
        id: 'open_hanok_brush',
        label: '돌상 위 먹과 붓 쪽으로 몸을 기울이기',
        detail: '글공부와 배움의 바탕을 일찍 다집니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '첫돌에 붓을 잡은 뒤 책과 글자가 늘 곁에 있는 집안에서 자랐습니다',
          rippleLabel: '첫돌 상에서 붓을 잡으며 배움의 바탕을 다짐',
          outcomeText: '붓대를 꼭 쥔 손짓을 보며 어머니가 글공부 길만큼은 꼭 열어 주겠다 다짐했습니다.',
        },
      },
      {
        id: 'open_hanok_yard',
        label: '포대기에 업혀 바깥 햇볕을 자주 쐬기',
        detail: '거친 세월을 버틸 기초 체력을 먼저 기릅니다.',
        effect: {
          statsDelta: { health: 7, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 4, mother: 4 },
          addChildhoodHabit: '첫해부터 바깥 햇볕을 자주 쐬며 튼튼한 체력을 길렀습니다',
          rippleLabel: '어린 시절 튼튼한 기초 체력으로 거친 세월을 준비함',
          outcomeText: '울음소리부터 우렁차고 잔병치레 없이 자라 온 동네 어른들이 장사 체격이라 웃었습니다.',
        },
      },
      {
        id: 'open_hanok_guests',
        label: '안방 식구들 품에서 눈을 맞추며 방긋 웃기',
        detail: '사람들과 금방 어울리는 친화력이 자랍니다.',
        effect: {
          statsDelta: { happiness: 7, career: 2, health: 1 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 7, father: 5 },
          addChildhoodHabit: '첫해부터 식구와 이웃의 품에서 사랑을 받으며 밝은 성품이 자랐습니다',
          rippleLabel: '첫해부터 따뜻한 친화력으로 주변 사랑을 받음',
          outcomeText: '낯선 친척 품에서도 환하게 웃어 보이자 집안 가득 웃음소리가 번졌습니다.',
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
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 첫울음이 울립니다. ${state.profile.familyBackdrop} 뒤숭숭한 시절, 부모님이 갓난아기를 품에 안고 첫해 살림과 돌봄의 기준을 정합니다.`;
    },
    choices: [
      {
        id: 'open_shelter_ledger',
        label: '축의금과 쌈짓돈을 아기 비상 주머니에 모으기',
        detail: '위기 속에서도 살림을 지키는 대비 습관이 싹틉니다.',
        effect: {
          cashDeltaMan: 15,
          statsDelta: { literacy: 6, health: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '어려운 시절 아기 몫 비상 주머니를 챙기는 집안에서 대비 습관을 익혔습니다',
          rippleLabel: '격변기 첫해부터 비상 대비 감각이 일찍 싹틈',
          outcomeText: '어머니가 쌈짓돈을 따로 묶어 두며 아이 몫만큼은 끝까지 지켜 내겠다 마음을 다잡았습니다.',
        },
      },
      {
        id: 'open_shelter_craft',
        label: '돌상에 작은 나무 도구와 연장을 함께 올리기',
        detail: '어디서든 밥벌이할 손기술과 자립의 뜻을 담습니다.',
        effect: {
          statsDelta: { career: 6, health: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '거친 시절에도 손기술을 중히 여기는 집안 분위기 속에서 자랐습니다',
          rippleLabel: '거친 시절 속에서 손기술과 자립의 뜻을 먼저 품음',
          outcomeText: '작은 손으로 나무 도구를 꼭 쥔 모습을 보며 아버지가 밥벌이 걱정은 없겠다며 웃었습니다.',
        },
      },
      {
        id: 'open_shelter_warmth',
        label: '자장가와 식구들 품으로 아기 정서부터 챙기기',
        detail: '고단한 시절을 버티게 하는 가족 유대가 깊어집니다.',
        effect: {
          statsDelta: { happiness: 8, health: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 6 },
          addChildhoodHabit: '어려운 시절에도 가족이 서로 품에 안고 다독이는 집안에서 자랐습니다',
          rippleLabel: '고단한 첫해부터 가족과의 정서 유대를 쌓음',
          outcomeText: '불안한 밤마다 식구들이 돌아가며 자장가를 불러 주자 아기 웃음에 집안이 온기를 되찾았습니다.',
        },
      },
      {
        id: 'open_shelter_grit',
        label: '귀한 미음과 햇볕으로 아기 몸부터 튼튼히 키우기',
        detail: '병치레 없이 버티는 강인한 기초 체력을 얻습니다.',
        effect: {
          statsDelta: { health: 8, career: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 5, mother: 4 },
          addChildhoodHabit: '열악한 시절에도 먹거리와 건강을 우선 챙긴 덕분에 강한 체력을 다졌습니다',
          rippleLabel: '어릴 적부터 거친 환경에 흔들리지 않는 체력을 얻음',
          outcomeText: '귀한 미음을 정성껏 먹여 키운 덕분에 겨울 찬 바람에도 큰 탈 없이 첫해를 넘겼습니다.',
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
      return `${state.profile.birthYear}년 ${city} 골목에서 ${state.profile.characterName}의 이야기가 시작됩니다. ${state.profile.familyBackdrop} 이른 새벽 출근길 소리가 들리는 집에서 부모님이 아기 첫해에 무엇부터 챙겨 줄지 정합니다.`;
    },
    choices: [
      {
        id: 'open_factory_bankbook',
        label: '월급 일부를 떼어 아기 첫 적금 통장 열기',
        detail: '차곡차곡 모으는 저축 습관이 집안 바탕이 됩니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, happiness: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '태어난 해부터 아기 적금 통장을 채우는 집안에서 저축 습관을 익혔습니다',
          rippleLabel: '태어난 해 열린 적금 통장으로 저축 습관이 싹틈',
          outcomeText: '월급날마다 도장이 찍히는 아기 통장이 서랍 한쪽을 채우며 첫 종잣돈이 쌓이기 시작했습니다.',
        },
      },
      {
        id: 'open_factory_study',
        label: '아기 교육비 몫을 따로 떼어 책장부터 마련하기',
        detail: '배움으로 길을 넓히려는 집안의 기대가 바탕이 됩니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 5, mother: 4 },
          addChildhoodHabit: '첫해부터 책과 라디오 소리가 흐르는 집안에서 배움의 바탕을 다졌습니다',
          rippleLabel: '첫해부터 배움과 학업을 우선하는 집안 바탕을 다짐',
          outcomeText: '어른들 신문과 동화책을 조금씩 모아 두며 가족이 아이 배움에 먼저 힘을 실었습니다.',
        },
      },
      {
        id: 'open_factory_alley',
        label: '골목 햇볕 아래 이웃 품에 자주 안겨 키우기',
        detail: '건강한 체력과 동네 인심을 함께 챙깁니다.',
        effect: {
          statsDelta: { health: 6, happiness: 5 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 5, father: 4 },
          addChildhoodHabit: '골목 이웃들의 손길과 바깥바람 속에서 활기찬 체력과 정을 쌓았습니다',
          rippleLabel: '골목의 따뜻한 손길 속에서 체력과 친화력을 얻음',
          outcomeText: '이웃 아주머니들 품을 오가며 햇볕을 쐰 덕분에 동네에서 제일 튼튼하고 밝은 아기가 되었습니다.',
        },
      },
      {
        id: 'open_factory_tools',
        label: '돌상에 작은 공구 모형과 연장 꾸러미 올리기',
        detail: '현장 기술과 성실함의 가치를 일찍 품습니다.',
        effect: {
          statsDelta: { career: 5, health: 4, literacy: 1 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 7 },
          addChildhoodHabit: '첫돌 상에 공구를 올린 아버지 곁에서 기술과 현장의 가치를 배웠습니다',
          rippleLabel: '첫해부터 현장 기술과 성실함의 무게를 품음',
          outcomeText: '돌상 위 공구 모형을 작은 손으로 꼭 쥐자 아버지가 흐뭇하게 웃으며 아기를 안아 올렸습니다.',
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
    title: '가게 안방에서 맞은 첫돌',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 생애가 열립니다. ${state.profile.familyBackdrop} 손님 오가는 문소리가 들리는 가게 안방에서 첫돌을 맞아 부모님이 아기의 첫 바탕을 정합니다.`;
    },
    choices: [
      {
        id: 'open_store_coin',
        label: '가게 매상 일부를 아기 몫 저금통에 따로 모으기',
        detail: '셈과 종잣돈을 아끼는 감각이 일찍 바탕이 됩니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, career: 3 },
          investDepthDelta: 3,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '첫해부터 가게 매상 일부를 따로 모으는 집안에서 돈 감각을 익혔습니다',
          rippleLabel: '가게 안방 첫해부터 종잣돈과 셈 감각의 바탕을 세움',
          outcomeText: '매일 저녁 동전 몇 닢을 아기 저금통에 넣는 습관이 집안의 작은 의식이 되었습니다.',
        },
      },
      {
        id: 'open_store_smile',
        label: '가게에 들른 단골들 품에 안겨 정을 나누기',
        detail: '사람 마음을 얻는 사교성과 밝은 기질이 자랍니다.',
        effect: {
          statsDelta: { happiness: 7, career: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 6, father: 5 },
          addChildhoodHabit: '첫해부터 가게 단골들의 귀여움을 받으며 사람 대하는 여유를 길렀습니다',
          rippleLabel: '첫해부터 사람들 품에서 밝은 친화력이 자리 잡음',
          outcomeText: '단골 손님들이 올 때마다 안아 주며 덕담을 건네자 가게 안방에 웃음이 끊이지 않았습니다.',
        },
      },
      {
        id: 'open_store_books',
        label: '안방 한쪽에 그림책과 교육 자금을 먼저 채우기',
        detail: '분주한 가게 곁에서도 배움의 바탕을 먼저 다집니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '분주한 가게 뒤편에서도 책과 배움을 챙기는 환경에서 집중력을 길렀습니다',
          rippleLabel: '첫해부터 배움과 집중력의 바탕을 먼저 다짐',
          outcomeText: '장사 틈틈이 자장가 대신 동화를 들려주며 부모님이 아이 교육의 밑바탕을 마련했습니다.',
        },
      },
      {
        id: 'open_store_energy',
        label: '장사 틈틈이 바깥바람을 쐬며 몸부터 튼튼히 키우기',
        detail: '활발한 기운과 튼튼한 기초 체력을 먼저 다집니다.',
        effect: {
          statsDelta: { health: 7, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 5, mother: 4 },
          addChildhoodHabit: '첫해부터 바깥 햇볕과 제철 이유식으로 튼튼한 기초 체력을 쌓았습니다',
          rippleLabel: '첫해부터 바깥 돌봄으로 튼튼한 체력과 밝은 에너지를 다짐',
          outcomeText: '오후마다 아기를 안고 동네 바람을 쐰 덕분에 잔병치레 없이 첫해를 보냈습니다.',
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
    title: '새 아파트 거실에서 맞은 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 인생이 시작됩니다. ${state.profile.familyBackdrop} 단지 아침 방송이 들리는 거실에서 부모님이 아기 첫해에 어떤 바탕을 먼저 세울지 정합니다.`;
    },
    choices: [
      {
        id: 'open_apt_saving',
        label: '아기 앞으로 첫 적금과 청약 통장을 열어 두기',
        detail: '주거와 저축 계획의 씨앗을 태어난 해에 심습니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, happiness: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '태어난 해에 열린 통장과 가계부 풍경 속에서 저축 감각을 익혔습니다',
          rippleLabel: '첫해에 열린 아기 통장으로 저축과 주거 감각이 싹틈',
          outcomeText: '축의금을 모아 아기 이름의 첫 통장을 만들며 집안의 장기 계획이 시작되었습니다.',
        },
      },
      {
        id: 'open_apt_blocks',
        label: '거실 한쪽에 유아 교구와 그림책을 넉넉히 두기',
        detail: '호기심과 문제 해결력의 바탕을 일찍 마련합니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '첫해부터 손으로 만지는 교구와 그림책 곁에서 탐구심을 길렀습니다',
          rippleLabel: '첫해에 마련한 교구와 책으로 호기심의 바탕을 다짐',
          outcomeText: '딸랑이와 나무 교구에 눈을 반짝이며 손놀림이 남달라 아버지가 흐뭇하게 웃었습니다.',
        },
      },
      {
        id: 'open_apt_playground',
        label: '유모차를 끌고 매일 단지 산책길을 돌며 키우기',
        detail: '건강한 생활 리듬과 튼튼한 체력을 함께 챙깁니다.',
        effect: {
          statsDelta: { health: 6, happiness: 5 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 5, father: 5 },
          addChildhoodHabit: '첫해부터 매일 단지 산책길에서 바람을 쐬며 튼튼한 체력을 쌓았습니다',
          rippleLabel: '첫해 매일 산책 습관으로 밝은 체력과 리듬을 다짐',
          outcomeText: '오후마다 유모차를 타고 단지 나무 아래를 돌며 또래 엄마들과 어울려 활기차게 자랐습니다.',
        },
      },
      {
        id: 'open_apt_weekend_trip',
        label: '주말마다 아기를 안고 가족 나들이 시간을 늘리기',
        detail: '따뜻한 가족 유대와 정서적 안정감을 채웁니다.',
        effect: {
          statsDelta: { happiness: 7, health: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 7, father: 7 },
          addChildhoodHabit: '첫해부터 주말 가족 나들이 속에서 정서적 여유를 길렀습니다',
          rippleLabel: '주말마다 함께한 가족 시간이 정서적 바탕이 됨',
          outcomeText: '주말마다 부모님 품에 안겨 바깥 풍경을 구경하며 가족 사이가 더욱 가까워졌습니다.',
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
    title: '책장 가득한 거실에서 맞은 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 삶이 출발합니다. ${state.profile.familyBackdrop} 전집과 신문이 놓인 거실에서 부모님이 아기 첫해에 가장 먼저 챙길 방향을 고릅니다.`;
    },
    choices: [
      {
        id: 'open_study_numbers',
        label: '돌 축의금으로 아기 명의 첫 금융 통장 열기',
        detail: '자산 관리의 출발선을 태어난 해에 미리 세웁니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { literacy: 7, career: 2 },
          investDepthDelta: 3,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '첫해에 열린 아기 통장과 신문 곁에서 자연스레 경제 감각을 익혔습니다',
          rippleLabel: '태어난 해 아기 통장으로 자산 감각의 출발선을 세움',
          outcomeText: '부모님이 아기 이름으로 첫 통장을 열어 주며 일찍부터 자산 관리의 씨앗을 심었습니다.',
        },
      },
      {
        id: 'open_study_reading',
        label: '유아 전집과 소리 동화로 일찍 말문을 틔워 주기',
        detail: '어휘력과 배움의 바탕을 첫해부터 마련합니다.',
        effect: {
          statsDelta: { career: 7, literacy: 2 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 7 },
          addChildhoodHabit: '첫해부터 매일 동화 소리가 흐르는 거실에서 배움의 바탕을 쌓았습니다',
          rippleLabel: '첫해부터 책과 이야기 소리로 배움의 바탕을 다짐',
          outcomeText: '잠들기 전마다 동화를 들려주자 눈빛이 또렷해져 가족들이 일찍 교육 계획을 세웠습니다.',
        },
      },
      {
        id: 'open_study_park',
        label: '조기 교육 대신 바깥 햇볕과 낮잠 리듬을 지키기',
        detail: '치열한 환경 속에서도 건강과 자기 속도를 지킵니다.',
        effect: {
          statsDelta: { health: 7, happiness: 5 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 4, father: 6 },
          addChildhoodHabit: '경쟁 분위기 속에서도 첫해부터 건강과 자기 속도를 지키는 환경에서 자랐습니다',
          rippleLabel: '첫해부터 자기 속도와 기초 체력을 우선하는 바탕을 세움',
          outcomeText: '유모차를 타고 공원 바람을 쐬며 규칙적으로 먹고 잔 덕분에 밝고 튼튼하게 자랐습니다.',
        },
      },
      {
        id: 'open_study_music',
        label: '온 식구가 자주 안아 주고 노래로 교감 시간 채우기',
        detail: '관계 감각과 정서적 여유가 풍부해집니다.',
        effect: {
          statsDelta: { happiness: 8, career: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 7, father: 6 },
          addChildhoodHabit: '첫해부터 가족의 노래와 웃음 속에서 정서적 여유를 길렀습니다',
          rippleLabel: '첫해부터 풍요로운 정서와 가족 유대를 쌓음',
          outcomeText: '자장가와 웃음소리가 끊이지 않는 거실 덕분에 집안 분위기가 한결 따뜻해졌습니다.',
        },
      },
    ],
  },
];
