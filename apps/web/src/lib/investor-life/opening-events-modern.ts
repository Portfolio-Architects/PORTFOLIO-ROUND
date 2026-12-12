import { getAdaptiveCityLabel } from './era-context.js';
import type { LifeEventDefinition } from './types.js';

/**
 * Remaining 6 era- and family-backdrop-driven Age-0 opening scenes (rural/regional, tight-rent room,
 * dual-income household, IMF gold box, smart-home, and quiet-home households).
 * Framed strictly as infant / first-birthday (첫돌) parenting priorities and doljabi moments so no choice
 * implies school-age child behavior at age 0.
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
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 첫해가 열립니다. ${state.profile.familyBackdrop} 친척과 이웃이 모여 새 생명을 반기는 집에서 부모님이 아기 첫해의 바탕을 정합니다.`;
    },
    choices: [
      {
        id: 'open_rural_nature',
        label: '맑은 바깥 공기와 제철 이유식으로 체력 키우기',
        detail: '어린 시절부터 강인한 기초 체력을 쌓습니다.',
        effect: {
          statsDelta: { health: 8, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 5, mother: 5 },
          addChildhoodHabit: '고향의 맑은 공기와 제철 먹거리 속에서 튼튼한 기초 체력을 길렀습니다',
          rippleLabel: '고향 바람 속에서 평생 갈 튼튼한 체력을 다짐',
          outcomeText: '햇볕과 맑은 바람을 쐬며 잘 먹고 자라 어른들이 건강 하나는 걱정 없겠다며 웃었습니다.',
        },
      },
      {
        id: 'open_rural_market',
        label: '친척들 돌 축의금을 아기 몫 저금통에 따로 모으기',
        detail: '살림의 무게와 종잣돈 감각의 첫 씨앗을 심습니다.',
        effect: {
          cashDeltaMan: 15,
          statsDelta: { literacy: 6, career: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '첫돌 축의금을 따로 모아 둔 집안에서 물건과 돈의 가치를 일찍 배웠습니다',
          rippleLabel: '첫돌 축의금을 모아 두며 살림과 종잣돈 감각이 싹틈',
          outcomeText: '친척들이 건넨 축의금을 부모님이 한 푼도 쓰지 않고 아기 몫으로 따로 챙겨 두었습니다.',
        },
      },
      {
        id: 'open_rural_books',
        label: '돌상에 책과 붓을 올려 큰 세상 배움을 기원하기',
        detail: '고향 너머 더 넓은 무대를 향한 배움의 씨앗을 심습니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '첫돌 상에서 책과 붓을 쥔 뒤 더 넓은 세상을 향한 기대 속에 자랐습니다',
          rippleLabel: '고향에서 넓은 세상을 향한 배움의 기대를 품음',
          outcomeText: '돌상 위 책에 작은 손을 얹자 가족들이 큰 무대로 나아갈 아이라며 한목소리로 기뻐했습니다.',
        },
      },
      {
        id: 'open_rural_family',
        label: '친척과 이웃 어른들 품에 자주 안겨 정 나누기',
        detail: '고향의 따뜻한 유대와 정서적 안정이 깊어집니다.',
        effect: {
          statsDelta: { happiness: 8, health: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 6 },
          addChildhoodHabit: '첫해부터 친척과 이웃의 품에서 사람 믿는 여유를 길렀습니다',
          rippleLabel: '고향과 가족의 정이 평생의 정서적 뿌리가 됨',
          outcomeText: '명절마다 온 식구가 돌아가며 아기를 안아 주며 사랑을 듬뿍 받으며 자랐습니다.',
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
    title: '작은 방 형광등 아래서 맞은 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 생애가 시작됩니다. ${state.profile.familyBackdrop} 빠듯한 살림이지만 부모님은 갓난아기를 안고 첫해에 꼭 지켜 줄 바탕을 정합니다.`;
    },
    choices: [
      {
        id: 'open_tight_jar',
        label: '잔돈을 아기 저금통에 모아 작은 종잣돈 열기',
        detail: '작은 돈의 무게를 아는 절약 습관의 첫 씨앗을 심습니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 7, career: 2 },
          investDepthDelta: 3,
          relationshipDeltas: { mother: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '빠듯한 살림 속에서도 아기 저금통을 채우며 돈의 무게를 일찍 배웠습니다',
          rippleLabel: '빠듯한 첫해부터 절약과 종잣돈 감각이 자리 잡음',
          outcomeText: '생활비를 아껴 넣은 동전이 조금씩 쌓이며 어려운 형편 속에서도 첫 종잣돈이 열렸습니다.',
        },
      },
      {
        id: 'open_tight_resolve',
        label: '헌 그림책이라도 구해 매일 아기 곁에서 읽어 주기',
        detail: '어려운 출발선에서도 배움의 바탕을 먼저 챙깁니다.',
        effect: {
          statsDelta: { career: 7, literacy: 2 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '헌 그림책으로 채운 첫해 덕분에 배움으로 길을 넓히는 힘을 길렀습니다',
          rippleLabel: '어린 시절부터 배움으로 출발선을 넘겠다는 바탕을 세움',
          outcomeText: '형편이 빠듯해도 매일 밤 헌 그림책을 읽어 주자 아기가 목소리에 귀를 쫑긋 세웠습니다.',
        },
      },
      {
        id: 'open_tight_hug',
        label: '고단한 퇴근길마다 아기를 꼭 안고 웃음 지켜 주기',
        detail: '형편보다 깊은 가족 결속과 정서적 안정감을 쌓습니다.',
        effect: {
          statsDelta: { happiness: 8, health: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 9, father: 8 },
          addChildhoodHabit: '고단한 날에도 가족이 서로 품에 안고 버티는 법을 첫해부터 익혔습니다',
          rippleLabel: '어려운 형편 속에서도 가족 결속을 가장 먼저 지켜 냄',
          outcomeText: '좁은 방에 아기 웃음소리가 번지자 부모님이 고단함을 잊고 다시 버틸 힘을 얻었습니다.',
        },
      },
      {
        id: 'open_tight_stamina',
        label: '다른 지출을 줄여 아기 분유와 이유식부터 챙기기',
        detail: '병원비 걱정 없는 튼튼한 기초 체력으로 출발합니다.',
        effect: {
          statsDelta: { health: 8, happiness: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 6, father: 5 },
          addChildhoodHabit: '어려운 형편에도 먹거리를 우선 챙긴 덕분에 튼튼한 몸을 만들었습니다',
          rippleLabel: '튼튼한 건강으로 어려운 시절을 버틸 바탕을 세움',
          outcomeText: '끼니와 잠자리를 정성껏 챙긴 덕분에 큰 병치레 없이 첫해를 건강하게 넘겼습니다.',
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
    title: '바쁜 맞벌이 아침 속에서 맞은 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 이야기가 시작됩니다. ${state.profile.familyBackdrop} 출근 준비와 조부모님 돌봄이 교차하는 첫해, 부모님이 양육의 우선순위를 정합니다.`;
    },
    choices: [
      {
        id: 'open_dual_independent',
        label: '아기 수면과 수유 시간표를 규칙적으로 잡기',
        detail: '생활 리듬과 자기 관리의 바탕을 일찍 세웁니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 5, mother: 5 },
          addChildhoodHabit: '맞벌이 가정에서 규칙적인 생활 리듬 속에서 자라며 일찍 자립심을 길렀습니다',
          rippleLabel: '첫해부터 규칙적인 생활 리듬과 자립의 바탕을 세움',
          outcomeText: '일정한 시간에 먹고 자는 리듬이 금세 잡혀 바쁜 부모님이 한결 마음을 놓았습니다.',
        },
      },
      {
        id: 'open_dual_friends',
        label: '조부모님과 이웃 품을 오가며 낯가림 덜어 주기',
        detail: '여러 어른과 잘 어울리는 밝은 기질을 일찍 다집니다.',
        effect: {
          statsDelta: { happiness: 7, health: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '첫해부터 여러 가족과 이웃의 손길 속에서 밝은 사회성을 길렀습니다',
          rippleLabel: '첫해부터 낯선 환경에 잘 적응하는 밝은 기질이 돋보임',
          outcomeText: '조부모님과 이웃 품에서도 방긋 웃어 보이며 어디서든 잘 적응하는 기질을 드러냈습니다.',
        },
      },
      {
        id: 'open_dual_grandma_jar',
        label: '조부모님 돌 축의금을 아기 첫 통장에 모아 두기',
        detail: '어린 시절 종잣돈과 저축 습관이 첫해에 시작됩니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { literacy: 6, happiness: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6, father: 4 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '조부모님 축의금을 아기 통장에 모아 둔 덕분에 저축 감각이 일찍 자랐습니다',
          rippleLabel: '첫해에 연 아기 통장으로 저축의 씨앗을 심음',
          outcomeText: '명절과 첫돌마다 들어온 축의금이 아기 통장에 차곡차곡 쌓이며 든든한 출발선이 열렸습니다.',
        },
      },
      {
        id: 'open_dual_evening_walk',
        label: '퇴근 뒤 짧아도 아기를 안고 저녁 바깥바람 쐬기',
        detail: '건강한 생활 리듬과 깊은 가족 정을 함께 챙깁니다.',
        effect: {
          statsDelta: { health: 6, happiness: 6 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 8 },
          addChildhoodHabit: '바쁜 평일에도 저녁마다 부모님 품에 안겨 바람을 쐬며 정을 쌓았습니다',
          rippleLabel: '저녁 돌봄 시간으로 건강과 가족 유대를 함께 다짐',
          outcomeText: '퇴근한 부모님 품에 안겨 저녁 공기를 쐬는 시간이 온 가족에게 가장 소중한 휴식이 되었습니다.',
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
    title: '뉴스 속보와 돌반지 상자 곁의 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 첫해가 열립니다. ${state.profile.familyBackdrop} 거실 텔레비전 경제 뉴스가 시끄럽던 시절, 부모님이 아기 첫돌을 맞아 미래 대비를 정합니다.`;
    },
    choices: [
      {
        id: 'open_imf_gold_keep',
        label: '돌반지 대신 아기 명의 장기 저축 통장 열기',
        detail: '금리와 복리의 위력을 첫해부터 곁에 둡니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { literacy: 7, career: 2 },
          investDepthDelta: 3,
          relationshipDeltas: { father: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '격변기 첫돌에 열린 아기 저축 통장 덕분에 일찍부터 저축 감각을 배웠습니다',
          rippleLabel: '격변의 시절에 열린 아기 통장이 자산 감각의 출발이 됨',
          outcomeText: '돌반지 값을 모아 열어 준 아기 통장이 훗날 첫 종잣돈의 밑거름이 되었습니다.',
        },
      },
      {
        id: 'open_imf_skill',
        label: '돌상에 마우스와 책 모형을 함께 올려 두기',
        detail: '새 시대 기술과 배움에 대한 기대를 담습니다.',
        effect: {
          statsDelta: { career: 7, literacy: 2 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 5, mother: 4 },
          addChildhoodHabit: '첫돌 상에 새 시대 도구와 책을 올린 집안에서 기술 감각을 일찍 키웠습니다',
          rippleLabel: '새 시대 기술과 배움에 빠르게 다가가는 씨앗을 품음',
          outcomeText: '돌상 위 반짝이는 마우스와 책에 손을 뻗자 가족들이 새 시대를 이끌 아이라며 웃었습니다.',
        },
      },
      {
        id: 'open_imf_solidarity',
        label: '텔레비전을 끄고 아기와 웃는 저녁 시간 늘리기',
        detail: '위기에도 흔들리지 않는 가족 결속과 정서를 쌓습니다.',
        effect: {
          statsDelta: { happiness: 8, health: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 7 },
          addChildhoodHabit: '불안한 시절에도 저녁마다 함께 웃어 준 가족 곁에서 정서적 힘을 길렀습니다',
          rippleLabel: '불안한 시절에 쌓은 가족 결속이 평생의 힘이 됨',
          outcomeText: '경제 뉴스를 끄고 아기 옹알이에 귀 기울이며 집안에 다시 온기가 돌았습니다.',
        },
      },
      {
        id: 'open_imf_outdoor',
        label: '유모차를 끌고 매일 공원 햇볕 아래 산책하기',
        detail: '긴 마라톤 같은 인생을 버틸 기초 체력을 먼저 얻습니다.',
        effect: {
          statsDelta: { health: 8, happiness: 3 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 5, father: 5 },
          addChildhoodHabit: '첫해부터 매일 공원 햇볕을 쐬며 흔들리지 않는 기초 체력을 길렀습니다',
          rippleLabel: '첫해 야외 산책으로 튼튼한 기초 체력을 확보함',
          outcomeText: '낮마다 공원 바람을 쐬며 잘 먹고 잔 덕분에 잔병치레 없이 첫해를 보냈습니다.',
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
    title: '알림 소리와 디지털 거실에서 맞은 첫해',
    description: (state) => {
      const city = getAdaptiveCityLabel(state.profile.birthCityName, state.profile.birthYear);
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 생애가 시작됩니다. ${state.profile.familyBackdrop} 거실에 스마트폰과 디지털 기기가 일상인 시대, 부모님이 아기 첫해 양육 기준을 정합니다.`;
    },
    choices: [
      {
        id: 'open_smart_account',
        label: '축의금으로 아기 명의 장기 투자 계좌 열기',
        detail: '어린 나이부터 시간과 복리의 힘을 곁에 둡니다.',
        effect: {
          usStockDeltaMan: 25,
          statsDelta: { literacy: 7, career: 2 },
          investDepthDelta: 4,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '태어난 해에 열린 장기 계좌 덕분에 복리 개념을 자연스레 접했습니다',
          rippleLabel: '첫해에 열린 장기 계좌가 글로벌 자산 감각의 씨앗이 됨',
          outcomeText: '명절과 첫돌 축의금이 장기 계좌에 쌓이는 풍경이 자연스러운 일상이 되었습니다.',
        },
      },
      {
        id: 'open_smart_curiosity',
        label: '초점책과 소리 나는 촉감 교구로 자극 챙기기',
        detail: '호기심과 탐구 감각의 첫 바탕을 열어 줍니다.',
        effect: {
          statsDelta: { career: 7, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { mother: 6 },
          addChildhoodHabit: '첫해부터 촉감 교구와 그림책 자극 속에서 탐구하는 재미를 일찍 알았습니다',
          rippleLabel: '첫해 감각 교구 놀이가 호기심과 탐구력의 바탕이 됨',
          outcomeText: '소리 나는 교구와 초점책을 한참 들여다보는 모습에 부모님이 눈빛이 또렷하다 감탄했습니다.',
        },
      },
      {
        id: 'open_smart_unplug',
        label: '화면을 끄고 유모차 바깥 산책으로 체력 키우기',
        detail: '디지털 시대에도 흔들리지 않는 체력과 여유를 얻습니다.',
        effect: {
          statsDelta: { health: 8, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 6, father: 6 },
          addChildhoodHabit: '첫해부터 화면 대신 바깥바람과 산책 속에서 체력과 리듬을 다졌습니다',
          rippleLabel: '디지털 시대에도 바깥 활동으로 건강한 바탕을 세움',
          outcomeText: '화면 불빛 대신 공원 햇볕 아래서 낮잠을 자며 밝고 튼튼하게 첫해를 보냈습니다.',
        },
      },
      {
        id: 'open_smart_family_album',
        label: '스마트폰을 내려놓고 눈 맞추며 교감 시간 채우기',
        detail: '사람과의 깊은 유대와 정서적 안정감이 자랍니다.',
        effect: {
          statsDelta: { happiness: 8, career: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 8 },
          addChildhoodHabit: '첫해부터 저녁마다 눈을 맞추며 대화하는 따뜻한 집안에서 자랐습니다',
          rippleLabel: '따뜻한 첫해 교감이 평생의 정서적 안전망이 됨',
          outcomeText: '하루 끝마다 서로 눈을 맞추고 옹알이에 답해 주는 시간이 집안의 가장 큰 힘으로 남았습니다.',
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
      return `${state.profile.birthYear}년 ${city}에서 ${state.profile.characterName}의 이야기가 출발합니다. ${state.profile.familyBackdrop} 조용한 집안 분위기 속에서 부모님이 아기 첫해에 어떤 바탕을 먼저 심을지 정합니다.`;
    },
    choices: [
      {
        id: 'open_quiet_ledger',
        label: '아기 지출 장부를 따로 적고 남는 돈을 저축하기',
        detail: '지출 기준과 저축 습관이 집안 바탕이 됩니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, health: 2 },
          investDepthDelta: 2,
          relationshipDeltas: { mother: 6 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '조용히 가계부를 적는 집안 분위기에서 절제된 돈 감각을 배웠습니다',
          rippleLabel: '첫해 가계부와 아기 저축 습관 속에서 지출 기준이 싹틈',
          outcomeText: '아기 몫 저축을 먼저 떼어 두는 부모님 습관이 자연스럽게 집안의 기준으로 자리 잡았습니다.',
        },
      },
      {
        id: 'open_quiet_puzzle',
        label: '돌상에 연필과 책을 올려 배움의 뜻을 담기',
        detail: '집중력과 전문 역량의 싹을 첫해에 심습니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          investDepthDelta: 1,
          relationshipDeltas: { father: 6 },
          addChildhoodHabit: '첫돌 상에 연필과 책을 올린 조용한 집안에서 집중력을 길렀습니다',
          rippleLabel: '첫돌에 연필과 책을 쥐며 집중력과 배움의 바탕을 다짐',
          outcomeText: '돌상 위 연필을 놓지 않고 꼭 쥐고 있자 어른들이 집중력이 남다르다며 고개를 끄덕였습니다.',
        },
      },
      {
        id: 'open_quiet_walk',
        label: '아기를 안고 아침 동네 바람 쐬기',
        detail: '규칙적인 생활 리듬과 건강한 체력을 쌓습니다.',
        effect: {
          statsDelta: { health: 7, happiness: 4 },
          investDepthDelta: 0,
          relationshipDeltas: { father: 5, mother: 5 },
          addChildhoodHabit: '첫해부터 아침 산책길에서 바람을 쐬며 규칙적인 생활 리듬을 다졌습니다',
          rippleLabel: '첫해 아침 바깥 산책으로 건강한 생활 리듬을 세움',
          outcomeText: '규칙적인 아침 산책과 낮잠 덕분에 유난히 건강하고 편안한 첫해를 보냈습니다.',
        },
      },
      {
        id: 'open_quiet_story',
        label: '조용한 밤마다 자장가와 옛이야기 들려주기',
        detail: '풍부한 공감력과 가족 유대가 깊어집니다.',
        effect: {
          statsDelta: { happiness: 8, career: 2 },
          investDepthDelta: 0,
          relationshipDeltas: { mother: 8, father: 6 },
          addChildhoodHabit: '첫해부터 자장가와 옛이야기가 흐르는 집안에서 공감력을 키웠습니다',
          rippleLabel: '이야기가 흐르는 첫해 집안에서 깊은 공감력이 자람',
          outcomeText: '가족 목소리에 맞춰 웃고 옹알이하며 집안의 보물로 사랑받았습니다.',
        },
      },
    ],
  },
];
