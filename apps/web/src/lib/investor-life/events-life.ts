import {
  computeCalibratedSuccessProb,
  resolveContextualInvestEffect,
  rollDeterministicOutcome,
} from './choice-helpers.js';
import { formatDecadeSubBand, formatKoreanNativeAgeBand } from './era-context.js';
import { hasLivingParent } from './relationships.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import { deriveLifeCast, withParticle } from './story-immersion.js';
import type { LifeEventDefinition } from './types.js';

export const LIFE_EVENTS: readonly LifeEventDefinition[] = [
  {
    id: 'life_23_dating_budget',
    category: 'life',
    minAge: 21,
    maxAge: 29,
    priority: 58,
    title: '20대 연애와 주말 데이트 비용',
    description:
      '마음이 잘 맞는 연인이 생겼습니다. 주말마다 분위기 좋은 식당과 여행을 다니다 보니 카드 명세서가 슬슬 무거워집니다.',
    condition: (state) => !state.flags.includes('married'),
    choices: [
      {
        id: 'shared_date_account',
        label: '커플 데이트 통장을 만들어 정해진 예산 안에서 만나기',
        detail: '사랑과 저축 습관을 함께 지킵니다.',
        effect: {
          livingCostDeltaMan: -60,
          statsDelta: { happiness: 8, literacy: 5 },
          outcomeText: '돈 이야기를 솔직하게 나누니 데이트도 편해지고 생활비 기준이 안정되었습니다.',
        },
      },
      {
        id: 'spend_freely_memories',
        label: '여행과 맛집 데이트에 예산 제한 없이 즐기기',
        detail: '행복감은 크게 오르지만 종잣돈 형성이 늦어집니다.',
        effect: {
          cashDeltaMan: -650,
          livingCostDeltaMan: 120,
          statsDelta: { happiness: 13, literacy: -2 },
          outcomeText: '잊지 못할 추억을 가득 남겼지만 소비 눈높이가 올라 통장 잔고가 더뎌졌습니다.',
        },
      },
      {
        id: 'walk_and_cook_dates',
        label: '공원 산책과 집밥 요리 데이트로 건강하게 만나기',
        detail: '건강과 지갑을 모두 챙깁니다.',
        effect: {
          livingCostDeltaMan: -100,
          statsDelta: { happiness: 7, health: 6 },
          outcomeText: '소박하지만 따뜻한 시간을 보내며 서로의 가치관을 깊이 확인했습니다.',
        },
      },
      {
        id: 'social_couple_group_trip',
        label: '지인 커플들과 공동 여행을 기획해 비용은 나누고 즐거움 키우기',
        detail: '사교성 기질일 때 열리는 관계와 예산 절충 선택지입니다.',
        unlockLabel: '사교성 여행',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'social',
        effect: {
          cashDeltaMan: -100,
          statsDelta: { happiness: 13, health: 5, literacy: 4, career: 2 },
          outcomeText: '숙소와 이동비를 여럿이 나누며 적은 예산으로 풍성한 추억과 인맥을 얻었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_29_marriage_decision',
    category: 'life',
    minAge: 27,
    maxAge: 38,
    minYear: 1975,
    priority: 92,
    title: '결혼과 두 사람의 살림 합치기',
    description: (state) => {
      const cast = deriveLifeCast(state.profile);
      const partnerName =
        state.relationships?.find((m) => m.id === 'partner' && m.status === 'active')?.name ??
        cast.partnerTitle;
      return `오래 만난 ${withParticle(partnerName, 'waGwa')} 평생을 함께할지 진지하게 이야기했습니다. 결혼식 비용과 신혼집 마련, 맞벌이 가계 설계가 눈앞에 놓였습니다.`;
    },
    condition: (state) =>
      !state.flags.includes('married') &&
      !state.flags.includes('single_by_choice') &&
      !state.flags.includes('divorced') &&
      state.age >= 27 + (Math.abs(state.profile.seed) % 7),
    choices: [
      {
        id: 'marry_practical_dual_income',
        label: '예식 비용을 줄이고 맞벌이 시너지로 살림 합치기',
        detail: '가계 소득이 늘고 두 사람의 살림 기반이 단단해집니다.',
        effect: {
          cashDeltaMan: -950,
          incomeDeltaMan: 1650,
          livingCostDeltaMan: 180,
          statsDelta: { career: 3, literacy: 5, happiness: 9, health: 4 },
          addFlags: ['married'],
          scheduleEvent: {
            eventId: 'life_32_childbirth_choice',
            arcId: 'family_cycle',
            delayYears: 3,
            windowYears: 6,
          },
          milestoneTag: '결혼과 맞벌이 시작',
          rippleLabel: '결혼으로 맞벌이 소득과 살림을 합침',
          outcomeText: '화려한 허례허식을 줄이고 두 사람의 소득과 저축 목표를 하나로 합쳤습니다.',
        },
      },
      {
        id: 'marry_grand_ceremony',
        label: (_state, market) =>
          market.year < 1989
            ? '예식장 잔치와 제주 신혼여행으로 결혼식 치르기'
            : '호텔 예식과 해외 신혼여행으로 결혼식 치르기',
        detail: '기억에 남는 출발을 하지만 초기 자금이 크게 빠집니다.',
        effect: {
          cashDeltaMan: -2100,
          incomeDeltaMan: 1650,
          livingCostDeltaMan: 280,
          statsDelta: { career: 5, happiness: 12, health: 2, literacy: -1 },
          addFlags: ['married'],
          scheduleEvent: {
            eventId: 'life_32_childbirth_choice',
            arcId: 'family_cycle',
            delayYears: 3,
            windowYears: 6,
          },
          milestoneTag: '성대한 결혼식',
          rippleLabel: '큰 예식 비용을 쓰고 결혼 생활을 시작함',
          outcomeText: '축복 속에 근사한 출발을 했지만 신혼 초 2년은 저축을 다시 채워야 했습니다.',
        },
      },
      {
        id: 'stay_single_freedom',
        label: (_state, market) =>
          market.year < 1995
            ? '지금은 결혼 대신 혼자만의 자유와 일터 자산 형성에 집중하기'
            : '지금은 비혼 자유와 내 커리어 자산 형성에 집중하기',
        detail: '높은 저축률과 시간 자유를 유지합니다.',
        effect: (_state, market) => ({
          livingCostDeltaMan: -220,
          statsDelta: { career: 7, literacy: 6, happiness: 5, health: 3 },
          addFlags: ['single_by_choice'],
          milestoneTag: market.year < 1995 ? '독신 자립 선택' : '비혼 자립 선택',
          rippleLabel:
            market.year < 1995
              ? '결혼 대신 혼자만의 자유와 낮은 고정비를 유지함'
              : '비혼을 택해 1인 가구 고정비와 자유를 유지함',
          outcomeText: '내 삶의 리듬을 온전히 지키며 가벼운 고정비로 자산을 쌓아 갑니다.',
        }),
      },
      {
        id: 'marry_global_nomad_life',
        label: (_state, market) =>
          market.year < 2005
            ? '결혼 후 매수 대신 전월세와 주식 분산 계좌로 유연하게 살기'
            : '결혼 후 매수 대신 월세와 해외 주식 중심으로 유연하게 살기',
        detail: '부채 없이 맞벌이 현금흐름을 유동 자산에 집중합니다.',
        effect: {
          cashDeltaMan: -650,
          incomeDeltaMan: 1350,
          livingCostDeltaMan: 80,
          statsDelta: { career: 3, literacy: 8, happiness: 8, health: 3 },
          addFlags: ['married'],
          scheduleEvent: {
            eventId: 'life_32_childbirth_choice',
            arcId: 'family_cycle',
            delayYears: 3,
            windowYears: 6,
          },
          milestoneTag: '유동성 중심 맞벌이 출발',
          rippleLabel: '대출 없이 유동 자산 중심의 맞벌이 가계를 꾸림',
          outcomeText: '큰 대출을 안는 대신 가벼운 주거와 금융자산 중심으로 둘만의 자유로운 가계를 짰습니다.',
        },
      },
    ],
  },
  {
    id: 'life_32_childbirth_choice',
    category: 'life',
    minAge: 28,
    maxAge: 45,
    minYear: 1975,
    priority: 92,
    title: '새 가족 출산과 육아의 시작',
    description:
      '부부 사이에 아이를 가질지 깊은 대화를 나눕니다. 육아 비용과 시간은 크지만 삶의 의미가 완전히 달라지는 선택입니다.',
    condition: (state) =>
      state.flags.includes('married') &&
      !state.flags.includes('has_child') &&
      !state.flags.includes('dink_couple'),
    choices: [
      {
        id: 'have_child_plan_budget',
        label: '아이를 맞이하고 육아 예산과 저축 계획을 새로 짜기',
        detail: '생활비는 늘지만 깊은 행복감과 가장의 책임감이 생깁니다.',
        effect: {
          cashDeltaMan: -450,
          livingCostDeltaMan: 260,
          statsDelta: { career: 5, happiness: 12, health: 2, literacy: 5 },
          addFlags: ['has_child'],
          milestoneTag: '자녀 출산',
          rippleLabel: '자녀 출산으로 육아비와 가족 책임이 시작됨',
          outcomeText: '아이를 품에 안은 날, 돈의 숫자를 넘어 지켜야 할 소중한 이유가 생겼습니다.',
        },
      },
      {
        id: 'dink_focus_freedom',
        label: (_state, market) =>
          market.year >= 2000
            ? '딩크 부부로 둘만의 삶에 집중하며 노후 자산을 넉넉히 준비하기'
            : '자녀 없이 부부 둘만의 삶에 집중하며 노후 자산을 넉넉히 준비하기',
        detail: '높은 저축 여력과 여유로운 일상을 지킵니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: market.year < 2005 ? 'krStockMan' : 'usStockMan',
            amountMan: 650,
            minBufferMan: 450,
            statsDelta: { career: 5, happiness: 8, health: 5, literacy: 8 },
            successText: '서로의 시간을 온전히 누리며 남는 현금을 노후 계좌로 옮겨 담았습니다.',
          }),
          livingCostDeltaMan: -240,
          addFlags: ['dink_couple'],
          milestoneTag: market.year >= 2000 ? '딩크 부부 선택' : '부부 중심 가계 선택',
          rippleLabel:
            market.year >= 2000
              ? '자녀 없이 딩크 가계로 저축 여력을 높임'
              : '자녀 없이 부부 둘만의 저축 가계를 꾸림',
        }),
      },
      {
        id: 'prepare_more_first',
        label: '주거와 비상금을 조금 더 쌓은 뒤 다시 상의하기로 미루기',
        detail: '재무적 안정판과 커리어 기반을 먼저 두껍게 만듭니다.',
        effect: {
          windfallCashMan: 260,
          livingCostDeltaMan: -140,
          statsDelta: { career: 7, literacy: 6, happiness: 5, health: 5 },
          rippleLabel: '출산을 미루고 주거와 비상금을 먼저 쌓음',
          outcomeText: '조급해하지 않고 가계 지출을 다듬으며 안전망과 일터 기반을 먼저 키우기로 했습니다.',
        },
      },
      {
        id: 'move_regional_raise_child',
        label: '양육비와 주거비가 낮은 지방 거점 도시로 옮겨 자리 잡기',
        detail: '주거비 부담을 크게 낮추며 가족 중심 환경을 택합니다.',
        effect: {
          setRegion: 'regional_metro',
          cashDeltaMan: -520,
          livingCostDeltaMan: 200,
          statsDelta: { career: 1, happiness: 10, health: 5, literacy: 4 },
          addFlags: ['has_child'],
          milestoneTag: '지방 거점 육아 이주',
          rippleLabel: '육아를 위해 지방 거점 도시로 터전을 옮김',
          outcomeText: '이사 비용과 커리어 공백을 감수하고 지방 도시로 옮겨 아이와 보내는 저녁 시간을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'life_40_single_midlife_crossroad',
    category: 'life',
    minAge: 36,
    maxAge: 52,
    minYear: 1900,
    priority: 90,
    title: (state, market) => {
      const band = formatKoreanNativeAgeBand(state.age);
      return market.year < 1995
        ? `${band}, 홀로 선 살림과 뒤늦은 인연`
        : `${band}, 비혼 자립과 늦은 결혼 갈림길`;
    },
    description: (state, market) => {
      const band = formatKoreanNativeAgeBand(state.age);
      return market.year < 1995
        ? `${band}까지 혼자 꾸려 온 살림이 자리를 잡았습니다. 뒤늦은 인연과 혼인할지, 홀로 거처와 노후를 세울지 정할 때입니다.`
        : `${band}까지 혼자 꾸려 온 1인 가구 일상이 익숙해졌습니다. 늦은 결혼, 혼자 노후 거처와 연금 완성, 동거 공동체 사이에서 고릅니다.`;
    },
    condition: (state) =>
      !state.flags.includes('married') &&
      !state.flags.includes('divorced') &&
      state.age >= 37 + (Math.abs(state.profile.seed) % 6),
    choices: [
      {
        id: 'late_marriage_partner',
        label: '뒤늦게 만난 뜻 맞는 인연과 소박하게 결혼해 살림 합치기',
        detail: '두 사람의 소득과 정서적 온기를 함께 얻습니다.',
        effect: (state, market) => ({
          cashDeltaMan: -Math.min(state.cashMan, market.year < 1975 ? 400 : 900),
          incomeDeltaMan: market.year < 1975 ? 450 : 1250,
          livingCostDeltaMan: market.year < 1975 ? 100 : 200,
          statsDelta: { happiness: 11, health: 5, career: 4, literacy: 4 },
          addFlags: ['married'],
          removeFlags: ['single_by_choice'],
          milestoneTag:
            state.age < 40 ? '30대 늦은 결혼' : state.age < 50 ? '마흔의 늦은 결혼' : '50대 늦은 결혼',
          rippleLabel: `${formatKoreanNativeAgeBand(state.age)}에 만난 인연과 가정을 이룸`,
          outcomeText: '서두르지 않고 기다린 끝에 가치관이 잘 맞는 동반자와 따뜻한 가정을 꾸렸습니다.',
        }),
      },
      {
        id: 'solo_home_pension_fortress',
        label: (_state, market) =>
          market.year < 1994
            ? '혼자 살 집터와 장기 저축을 정리해 홀로 노후 기반 세우기'
            : '혼자 살 거처와 개인연금 납입을 정비해 1인 노후 기반 세우기',
        detail: '홀로 노년을 버틸 거처와 노후 현금흐름 바닥을 다집니다.',
        effect: (_state, market) => ({
          pensionDeltaMan: market.year < 1988 ? 220 : 420,
          livingCostDeltaMan: -180,
          statsDelta: { literacy: 7, health: 4, career: 3, happiness: 4 },
          addFlags: ['single_by_choice', 'pension_disciplined'],
          milestoneTag: market.year < 1995 ? '홀로 노후 기반 완성' : '1인 노후 기반 완성',
          rippleLabel:
            market.year < 1995
              ? '홀로 노후를 버틸 거처와 장기 저축 기반을 세움'
              : '비혼 1인 가구의 주거와 연금 기반을 세움',
          outcomeText: '누구에게 기대지 않아도 흔들리지 않도록 혼자 살 거처와 노후 현금흐름을 차근차근 정리했습니다.',
        }),
      },
      {
        id: 'cohabitation_shared_living',
        label: (_state, market) =>
          market.year < 2000
            ? '형제나 가까운 벗과 생활 공간을 나누며 주거비와 외로움 줄이기'
            : '파트너나 마음 맞는 이웃과 생활비를 나누는 동거 공동체 꾸리기',
        detail: '법적 혼인 없이 정서적 연대와 고정비 절감을 얻습니다.',
        effect: (_state, market) => ({
          livingCostDeltaMan: -300,
          statsDelta: { happiness: 10, health: 6, literacy: 6, career: 4 },
          addFlags: ['cohabiting_partner', 'single_by_choice'],
          milestoneTag: '생활 공동체 선택',
          rippleLabel:
            market.year < 2000
              ? '가까운 인연과 살림을 나누며 주거비와 외로움을 덜음'
              : '동거와 공동체 분담으로 고정비와 외로움을 덜음',
          outcomeText: '생활 공간과 식비를 나누는 든든한 동반 관계를 꾸려 외로움과 지출을 동시에 덜었습니다.',
        }),
      },
      {
        id: 'solo_career_mobility_push',
        label: '부양 부담 없는 자유를 살려 일터 확장과 자산 투자에 집중하기',
        detail: '가벼운 가계 기동력을 본업 성장과 장기 자산 적립에 쏟습니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: market.year < 2005 ? 'krStockMan' : 'usStockMan',
            amountMan: 800,
            minBufferMan: 450,
            statsDelta: { career: 7, literacy: 6, happiness: 3, health: -1 },
            successText: '가벼운 홀로 가계 구조를 활용해 본업 도약과 장기 계좌 적립에 힘을 실었습니다.',
          }),
          incomeDeltaMan: market.year < 1975 ? 260 : 380,
          addFlags: ['single_by_choice', 'global_nomad_track'],
          rippleLabel:
            market.year < 1995
              ? '홀로 선 기동력을 일터와 자산 확장에 투입함'
              : '비혼의 기동력을 일과 투자 확장에 투입함',
        }),
      },
    ],
  },
  {
    id: 'life_40_midlife_divorce_crossroad',
    category: 'life',
    minAge: 34,
    maxAge: 56,
    minYear: 1900,
    priority: 90,
    title: (_state, market) =>
      market.year < 1991
        ? '중년의 부부 갈등과 이혼 살림 정리 기로'
        : '중년의 부부 갈등과 이혼 재산 분할 기로',
    description: (state, market) => {
      const cast = deriveLifeCast(state.profile);
      const partnerName =
        state.relationships?.find((m) => m.id === 'partner' && m.status === 'active')?.name ??
        cast.partnerTitle;
      const partnerWithWaGwa = withParticle(partnerName, 'waGwa');
      if (state.otherDebtMan >= 1500 || state.flags.includes('spouse_conflict_strained')) {
        return `배우자 ${partnerWithWaGwa} 오래 쌓인 가계 빚과 돈 문제 충돌이 임계점에 닿았습니다. 이혼으로 살림을 나눌지, 별거할지, 관계를 봉합할지 결정합니다.`;
      }
      return market.year < 1991
        ? `배우자 ${partnerWithWaGwa} 여러 해를 건너며 생활 방식과 살림 방향의 골이 깊어졌습니다. 혼인을 정리할지, 따로 지낼지, 다시 합을 맞출지 마주 앉았습니다.`
        : `배우자 ${partnerWithWaGwa} 가계 운영과 삶의 속도를 둘러싼 갈등이 깊어졌습니다. 협의 이혼과 재산 분할, 소송, 별거, 관계 재정비 중 고릅니다.`;
    },
    condition: (state) => {
      if (!state.flags.includes('married') || state.flags.includes('divorced')) return false;
      const hash = (Math.imul((state.profile.seed + 7) ^ 0x45d9f3b, 2654435761) >>> 0) % 100;
      const stressed =
        state.otherDebtMan >= 1500 ||
        state.flags.includes('spouse_conflict_strained') ||
        state.flags.includes('burnout_warning') ||
        state.stats.happiness <= 55 ||
        state.stats.health <= 50;
      const threshold = stressed ? 55 : 28;
      if (hash >= threshold) return false;
      const triggerAge = 35 + (Math.abs(state.profile.seed) % 14);
      return state.age >= triggerAge;
    },
    choices: [
      {
        id: 'divorce_amicable_split',
        label: (_state, market) =>
          market.year < 1991
            ? '협의 이혼으로 집과 저축 살림을 나누고 각자 독립하기'
            : '협의 이혼으로 집과 금융자산을 나누고 각자 살림으로 독립하기',
        detail: '순자산 약 38%를 정리하고 맞벌이 소득이 줄지만 만성 갈등을 끝내고 가계 주도권을 되찾습니다.',
        effect: (state, market) => {
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const rawNetHomeSale =
            state.housing === 'owner' && state.homeValueMan > 0
              ? Math.round(state.homeValueMan * 0.97) - state.mortgageDebtMan
              : 0;
          const estate = Math.max(0, liquid + rawNetHomeSale);
          const splitAmt = Math.round(estate * 0.38);
          const hasChild = state.flags.includes('has_child');
          return {
            sellHome: state.housing === 'owner',
            setHousing: state.housing === 'owner' ? 'monthly_rent' : state.housing,
            cashDeltaMan: splitAmt > 0 ? -splitAmt : 0,
            incomeMultiplier: 0.88,
            livingCostDeltaMan: hasChild
              ? market.year < 1975
                ? 60
                : 120
              : market.year < 1975
                ? -160
                : -280,
            statsDelta: { literacy: 8, career: 5, happiness: 5, health: 4 },
            removeFlags: ['married', 'dink_couple', 'spouse_conflict_strained'],
            addFlags: ['divorced'],
            scheduleEvent: {
              eventId: 'life_46_remarriage_rebuild_crossroad',
              arcId: 'family_cycle',
              delayYears: 3,
              windowYears: 7,
            },
            milestoneTag: market.year < 1991 ? '협의 이혼과 살림 정리' : '협의 이혼과 재산 분할',
            rippleLabel: hasChild
              ? market.year < 1995
                ? '협의 이혼으로 살림을 나누고 홀로 아이와 가계를 꾸림'
                : '협의 이혼으로 자산을 나누고 한부모 살림을 새로 꾸림'
              : market.year < 1995
                ? '협의 이혼으로 살림을 정리하고 홀로 독립함'
                : '협의 이혼으로 자산을 분할하고 1인 가계로 독립함',
            outcomeText:
              estate > 0
                ? '협의 끝에 공동 자산과 주거를 정리해 나누어 주고 줄어든 소득에 맞춰 홀로 가계부를 새로 썼습니다.'
                : '크게 나눌 재산은 없었지만 긴 갈등을 정리하고 혼자 책임지는 새 출발선에 섰습니다.',
          };
        },
      },
      {
        id: 'divorce_contested_litigation',
        label: (_state, market) =>
          market.year < 1991
            ? '기여도와 위자료 입증을 걸고 이혼 소송으로 몫을 다투기'
            : '기여도 입증을 걸고 재산 분할 소송으로 몫을 다투기',
        detail: '변호사 비용과 소송 부담을 안고 유리한 분할 비율을 노리지만 패소 시 타격이 큽니다.',
        effect: (state, market, ctx) => {
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const rawNetHomeSale =
            state.housing === 'owner' && state.homeValueMan > 0
              ? Math.round(state.homeValueMan * 0.97) - state.mortgageDebtMan
              : 0;
          const estate = Math.max(0, liquid + rawNetHomeSale);
          const hasChild = state.flags.includes('has_child');
          const legalFeeLow = Math.min(estate, market.year < 1975 ? 90 : 300);
          const legalFeeMid = Math.min(estate, market.year < 1975 ? 140 : 450);
          const legalFeeHigh = Math.min(estate, market.year < 1975 ? 200 : 650);
          const sucOutflow = Math.min(estate, Math.round(estate * 0.28) + legalFeeLow);
          const prevOutflow = Math.min(estate, Math.round(estate * 0.4) + legalFeeMid);
          const failOutflow = Math.min(estate, Math.round(estate * 0.5) + legalFeeHigh);
          const legalLoan = market.year < 1975 ? 150 : 400;
          const livingDelta = hasChild
            ? market.year < 1975
              ? 80
              : 160
            : market.year < 1975
              ? -140
              : -260;
          const sharedBase = {
            sellHome: state.housing === 'owner',
            setHousing: state.housing === 'owner' ? 'monthly_rent' : state.housing,
            debtDeltaMan: legalLoan,
            incomeMultiplier: 0.88,
            livingCostDeltaMan: livingDelta,
            removeFlags: ['married', 'dink_couple', 'spouse_conflict_strained'],
            addFlags: ['divorced'],
            scheduleEvent: {
              eventId: 'life_46_remarriage_rebuild_crossroad',
              arcId: 'family_cycle',
              delayYears: 3,
              windowYears: 7,
            },
          };
          return rollDeterministicOutcome({
            state,
            eventId: 'life_40_midlife_divorce_crossroad',
            choiceId: 'divorce_contested_litigation',
            successProb: 0.48 + (state.stats.literacy >= 65 ? 0.08 : 0),
            ctx,
            preview: {
              ...sharedBase,
              cashDeltaMan: prevOutflow > 0 ? -prevOutflow : 0,
              statsDelta: { career: 7, literacy: 6, happiness: 3, health: -4 },
            },
            success: {
              ...sharedBase,
              cashDeltaMan: sucOutflow > 0 ? -sucOutflow : 0,
              statsDelta: { career: 8, literacy: 7, happiness: 4, health: -3 },
              milestoneTag: '이혼 소송 재산 방어',
              rippleLabel: '치열한 이혼 소송 끝에 자산 기여도를 인정받음',
              outcomeText:
                '긴 법정 다툼에 몸은 지쳤지만 증빙 자료로 기여도를 인정받아 자산 유출을 크게 줄였습니다.',
            },
            failure: {
              ...sharedBase,
              cashDeltaMan: failOutflow > 0 ? -failOutflow : 0,
              statsDelta: { career: 2, literacy: 3, happiness: -7, health: -6 },
              milestoneTag: '이혼 소송 자산 타격',
              rippleLabel: '이혼 소송 패소와 비용으로 큰 자산 타격을 입음',
              outcomeText:
                '소송이 길어지며 수임료와 불리한 분할 판결이 겹쳐 자산 절반 가까이 잃고 깊은 피로가 남았습니다.',
            },
          });
        },
      },
      {
        id: 'divorce_trial_separation',
        label: '이혼 대신 별거와 각자 통장 관리로 냉각기 가지기',
        detail: '자산 분할은 피하지만 두 집 살림 비용이 늘어납니다.',
        effect: (state, market) => ({
          cashDeltaMan: -Math.min(state.cashMan, market.year < 1975 ? 180 : 500),
          livingCostDeltaMan: market.year < 1975 ? 100 : 240,
          statsDelta: { health: 6, career: 5, happiness: 3, literacy: 4 },
          addFlags: ['spouse_conflict_strained'],
          milestoneTag: '부부 별거 냉각기',
          rippleLabel: '이혼 대신 별거와 별도 계좌로 시간을 벌어 냄',
          outcomeText: '집과 자산을 당장 쪼개는 대신 따로 지내며 추가 주거비를 감수하고 감정을 식히기로 했습니다.',
        }),
      },
      {
        id: 'divorce_counseling_rebuild',
        label: (_state, market) =>
          market.year < 1985
            ? '양가 어른과 상의해 가계 약속을 다시 세우고 부부 관계 봉합하기'
            : '부부 상담과 가계부 전면 재정비로 관계를 끝까지 지켜 내기',
        detail: '당장 비용과 일터 양보가 필요하지만 가정과 공동 살림을 지킵니다.',
        effect: (state, market) => ({
          cashDeltaMan: -Math.min(state.cashMan, market.year < 1975 ? 200 : 750),
          incomeMultiplier: 0.96,
          livingCostDeltaMan: market.year < 1975 ? 60 : 140,
          statsDelta: { happiness: 10, health: 4, career: -2, literacy: 3 },
          removeFlags: ['spouse_conflict_strained'],
          milestoneTag: '부부 위기 극복과 재정비',
          rippleLabel: '위기를 넘겨 가계 약속을 새로 세우고 가정을 지킴',
          outcomeText: '야근과 욕심을 조금 내려놓고 솔직하게 가계부를 다시 맞춘 끝에 위기를 건넜습니다.',
        }),
      },
    ],
  },
  {
    id: 'life_46_remarriage_rebuild_crossroad',
    category: 'life',
    minAge: 37,
    maxAge: 62,
    minYear: 1900,
    priority: 90,
    isScheduledOnly: true,
    title: (_state, market) =>
      market.year < 1975
        ? '이혼 뒤 홀로서기와 재혼의 갈림길'
        : '이혼 이후 재혼과 혼자만의 재건 갈림길',
    description: (state, market) =>
      state.flags.includes('has_child')
        ? market.year < 1995
          ? '이혼 뒤 홀로 아이와 살림을 추슬렀습니다. 새 반려자와 재혼할지, 자녀와 둘만의 재건을 이어 갈지 정할 때입니다.'
          : '이혼 뒤 한부모로 가계를 다시 세운 지 몇 해가 흘렀습니다. 재혼, 동거, 자녀와 둘만의 재건 가운데 선택합니다.'
        : market.year < 1990
          ? '이혼 뒤 홀로 살아온 세월이 몇 해 쌓였습니다. 새 인연과 가정을 다시 꾸릴지, 혼자 노후 터전을 세울지 결정합니다.'
          : '이혼 뒤 살림을 추스른 지 몇 해가 지났습니다. 살림을 합치는 재혼, 별산 합의 재혼, 동거, 홀로 재건 중 앞날을 고릅니다.',
    condition: (state) =>
      state.flags.includes('divorced') &&
      !state.flags.includes('married') &&
      !state.flags.includes('remarried') &&
      !state.flags.includes('twilight_divorce'),
    choices: [
      {
        id: 'remarry_combined_household',
        label: '새 반려자와 재혼해 소득과 살림을 다시 합치기',
        detail: '맞벌이 회복과 따뜻한 정서를 얻지만 가계 규모가 다시 커집니다.',
        effect: (state, market) => ({
          cashDeltaMan: -Math.min(state.cashMan, market.year < 1975 ? 260 : 650),
          incomeDeltaMan: market.year < 1975 ? 380 : 1050,
          livingCostDeltaMan: market.year < 1975 ? 80 : 180,
          statsDelta: { happiness: 13, health: 7, career: 1 },
          addFlags: ['married', 'remarried'],
          milestoneTag: '재혼과 새 가정 출발',
          rippleLabel: '이혼을 딛고 재혼해 새 가계를 꾸림',
          outcomeText: '지난 아픔을 교훈 삼아 새 반려자와 소득과 일상을 다시 합치며 안정을 되찾았습니다.',
        }),
      },
      {
        id: 'remarry_separate_assets',
        label: (_state, market) =>
          market.year < 1990
            ? '재혼하되 기존 재산과 장부는 각자 따로 관리하기로 약속하기'
            : '재혼하되 기존 자산은 별산으로 두고 생활비만 공동 분담하기',
        detail: '정서적 동반과 자산 방어의 균형을 맞춥니다.',
        effect: (state, market) => ({
          cashDeltaMan: -Math.min(state.cashMan, market.year < 1975 ? 180 : 450),
          incomeDeltaMan: market.year < 1975 ? 240 : 650,
          livingCostDeltaMan: market.year < 1975 ? 60 : 180,
          statsDelta: { literacy: 12, happiness: 6, health: 2, career: 2 },
          addFlags: ['married', 'remarried'],
          milestoneTag: market.year < 1990 ? '재산 분리 합의 재혼' : '별산 합의 재혼',
          rippleLabel: '재산 분리 합의 아래 안정적인 재혼을 택함',
          outcomeText: '생활비만 투명하게 나누고 기존 자산은 각자 관리하기로 합의해 돈 갈등의 불씨를 줄였습니다.',
        }),
      },
      {
        id: 'solo_rebuild_focus',
        label: (state) =>
          state.flags.includes('has_child')
            ? '재혼 대신 자녀와 둘이서 본업과 자산 재건에 집중하기'
            : '재혼 대신 혼자만의 일과 자산 회복에 집중하기',
        detail: '낮은 고정비와 높은 몰입으로 이혼 손실을 만회합니다.',
        effect: (state, market) => ({
          incomeDeltaMan: market.year < 1975 ? 240 : 480,
          livingCostDeltaMan: -180,
          statsDelta: { career: 12, literacy: 6, health: 2, happiness: 1 },
          milestoneTag: state.flags.includes('has_child')
            ? market.year < 1995
              ? '홀로 양육과 살림 재건'
              : '한부모 자산 재건'
            : '이혼 후 홀로 재건',
          rippleLabel: state.flags.includes('has_child')
            ? market.year < 1995
              ? '홀로 아이를 키우며 일터와 살림을 다시 세움'
              : '한부모로 일과 양육을 버텨 내며 자산을 다시 세움'
            : '이혼 뒤 혼자 힘으로 본업과 자산을 복구함',
          outcomeText: '관계에 에너지를 쏟기보다 내 일터와 저축을 다시 쌓는 데 집중하며 빠르게 기반을 되찾았습니다.',
        }),
      },
      {
        id: 'cohabit_companionship',
        label: (_state, market) =>
          market.year < 2000
            ? '혼인신고 없이 마음 맞는 동반자와 생활비를 나누며 함께 살기'
            : '법적 혼인 대신 사실혼 동거로 동반과 생활비 분담을 택하기',
        detail: '법적 재산 얽힘 없이 고정비 절감과 정서적 위로를 얻습니다.',
        effect: {
          livingCostDeltaMan: -320,
          statsDelta: { happiness: 9, health: 8, literacy: 2 },
          addFlags: ['cohabiting_partner'],
          milestoneTag: '동거 동반자 선택',
          rippleLabel: '혼인신고 없는 동반 관계로 정서와 고정비를 지킴',
          outcomeText: '서류로 묶이지 않으면서도 서로의 일상을 돌보고 생활비를 나누는 편안한 동반자가 되었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_37_child_education_cost',
    category: 'life',
    minAge: 35,
    maxAge: 50,
    priority: 74,
    title: '자녀 사교육비와 노후 자금 사이의 줄다리기',
    description:
      '아이가 초등 고학년 중학생이 되면서 영어 수학 학원비가 매달 150만 원 가까이 나가기 시작했습니다. 주변 학부모들은 더 많은 학원을 보냅니다.',
    condition: (state) => state.flags.includes('has_child'),
    choices: [
      {
        id: 'balanced_edu_keep_pension',
        label: '노후 연금은 지키고 핵심 과목만 지원하기',
        detail: '자녀 교육과 노후 자립의 건강한 균형을 잡습니다.',
        effect: {
          livingCostDeltaMan: 210,
          statsDelta: { career: 7, literacy: 9, happiness: 7, health: 2 },
          outcomeText: '과도한 학원 뺑뺑이 대신 아이가 좋아하는 분야와 내 노후를 함께 지켰습니다.',
        },
      },
      {
        id: 'all_in_edu_academy',
        label: '입시 핵심 3년 동안만 저축을 줄여 상위권 학원가에 집중하기',
        detail: '자녀 교육 만족은 크지만 가계 저축이 크게 깎입니다.',
        effect: {
          livingCostDeltaMan: 450,
          cashDeltaMan: -800,
          statsDelta: { career: 9, happiness: 13, health: -2 },
          outcomeText: '매달 교육비 영수증이 쌓이면서 내 은퇴 준비가 몇 년씩 뒤로 밀렸습니다.',
        },
      },
      {
        id: 'teach_finance_at_home',
        label: '사교육 대신 가족 독서와 경제 습관을 직접 가르치기',
        detail: '비용은 아끼고 가족 유대와 행복이 깊어집니다.',
        effect: {
          livingCostDeltaMan: -80,
          statsDelta: { happiness: 7, health: 3, literacy: 6 },
          outcomeText: '아이와 함께 경제 뉴스를 읽고 용돈을 관리하며 돈보다 귀한 습관을 선물했습니다.',
        },
      },
      {
        id: 'publish_parenting_econ_note',
        label: '가정 경제 교육 경험을 연재 글과 부모 강연으로 풀기',
        detail: '육아 경험을 지식 콘텐츠와 추가 현금흐름으로 연결합니다.',
        effect: {
          incomeDeltaMan: 480,
          livingCostDeltaMan: -60,
          statsDelta: { literacy: 10, happiness: 7, career: 7, health: 1 },
          addFlags: ['knowledge_author'],
          outcomeText: '자녀와 함께 만든 용돈 교육 기록이 입소문을 타며 강연과 책 출간으로 이어졌습니다.',
        },
      },
    ],
  },
  {
    id: 'life_48_child_univ_tuition',
    category: 'life',
    minAge: 46,
    maxAge: 57,
    priority: 72,
    title: '자녀 대학 등록금과 유학 자금 요청',
    description:
      '아이가 대학에 입학하며 등록금과 자취방 보증금, 어학연수 비용으로 제법 큰 목돈이 필요해졌습니다.',
    condition: (state) => state.flags.includes('has_child'),
    choices: [
      {
        id: 'support_tuition_only',
        label: '등록금은 지원하되 생활비 일부는 스스로 알바하며 자립하게 하기',
        detail: '자녀의 경제 감각과 내 은퇴 자금을 모두 지킵니다.',
        effect: {
          cashDeltaMan: -1500,
          statsDelta: { career: 8, happiness: 8, literacy: 6 },
          outcomeText: '합리적인 지원 선을 긋자 아이도 돈의 소중함을 알고 당당히 자립해 나갔습니다.',
        },
      },
      {
        id: 'full_abroad_support',
        label: '해외 유학까지 전액 지원하며 모든 기회를 열어 주기',
        detail: '큰 목돈이 빠져나가지만 부모로서 뿌듯함이 큽니다.',
        effect: {
          cashDeltaMan: -4200,
          statsDelta: { career: 4, happiness: 15, health: -2 },
          outcomeText: '은퇴 자금 상당 부분을 썼지만 넓은 세상으로 나아가는 아이를 보며 웃었습니다.',
        },
      },
      {
        id: 'guide_scholarship_loan',
        label: '국가장학금과 저금리 학자금 제도를 함께 알아보고 부담 나누기',
        detail: '은퇴 자금을 지키면서 합리적으로 지원합니다.',
        effect: {
          cashDeltaMan: -500,
          statsDelta: { career: 6, literacy: 11, happiness: 4, health: 3 },
          outcomeText: '장학 제도를 꼼꼼히 챙긴 덕분에 노후 자금을 크게 깎지 않고 학업을 도왔습니다.',
        },
      },
      {
        id: 'use_prepared_child_fund',
        label: '미리 모아 둔 자녀 교육 적립 계좌에서 꺼내 쓰기',
        detail: '금융감각 65 이상 보유 시 해금되는 계획형 선택지입니다.',
        unlockLabel: '사전 준비 해금',
        isSpecial: true,
        condition: (state) => state.stats.literacy >= 65,
        effect: {
          cashDeltaMan: -900,
          statsDelta: { happiness: 7, literacy: 6, health: 4 },
          outcomeText: '일찍부터 따로 불려 둔 교육 계좌 덕분에 노후 자산을 전혀 훼손하지 않았습니다.',
        },
      },
    ],
  },
  {
    id: 'life_28_first_car_choice',
    category: 'life',
    minAge: 25,
    maxAge: 39,
    minYear: 1982,
    priority: 62,
    title: '출퇴근 왕복 2시간과 주말 이동, 첫 차 선택의 갈림길',
    description:
      '출퇴근 피로가 쌓여 가는 가운데 주변 동료들이 하나둘 차를 뽑습니다. 중고차 현금 매입, 대중교통 유지, 신차 할부 사이에서 계산기를 두드립니다.',
    choices: [
      {
        id: 'buy_reliable_used_cash',
        label: '할부 없이 현금으로 1500만 원대 중고차 사기',
        detail: '이동 편의와 저축률을 균형 있게 챙깁니다.',
        effect: {
          cashDeltaMan: -1400,
          livingCostDeltaMan: 180,
          statsDelta: { career: 3, happiness: 6, health: 2, literacy: 3 },
          outcomeText: '감가상각이 끝난 실속 중고차를 현금으로 사니 매달 할부 스트레스가 없습니다.',
        },
      },
      {
        id: 'public_transit_invest',
        label: '차 유지비 대신 대중교통과 렌터카를 쓰며 차값을 주식에 넣기',
        detail: '10년 뒤 큰 차이를 만드는 절약과 투자 선택입니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 650,
            minBufferMan: 400,
            statsDelta: { literacy: 9, health: 5, happiness: 0 },
            successText: '차 대신 남긴 현금을 주식 계좌로 옮겨 장기 복리 씨앗으로 굴리기 시작했습니다.',
          }),
          livingCostDeltaMan: -100,
        }),
      },
      {
        id: 'buy_new_car_installment',
        label: '안전 옵션과 보증을 보고 저금리 할부로 신형 중형차 뽑기',
        detail: '안전 편의와 이동 만족도는 높지만 매달 고정비가 크게 뜁니다.',
        effect: {
          debtDeltaMan: 3200,
          livingCostDeltaMan: 380,
          statsDelta: { happiness: 13, career: 2, literacy: -3 },
          addFlags: ['impulse_spender'],
          outcomeText: '새 차 냄새는 황홀했지만 매달 빠지는 할부금과 보험료가 만만치 않았습니다.',
        },
      },
      {
        id: 'buy_car_for_side_work',
        label: '중고 SUV를 장만해 주말 출장과 현장 부업에 활용하기',
        detail: '차량 유지비를 새로운 현장 소득으로 상쇄합니다.',
        effect: {
          cashDeltaMan: -1500,
          incomeDeltaMan: 380,
          livingCostDeltaMan: 160,
          statsDelta: { career: 6, happiness: 6, health: 1 },
          addFlags: ['freelance_veteran'],
          outcomeText: '차를 단순 소비재로 두지 않고 주말 외주와 지방 현장 출장에 활용해 수익을 보탰습니다.',
        },
      },
    ],
  },
  {
    id: 'life_34_parents_hospital_bill',
    category: 'life',
    minAge: 30,
    maxAge: 55,
    priority: 72,
    condition: (state) => hasLivingParent(state.relationships),
    title: '부모님 갑작스러운 수술비와 간병',
    description:
      '고향에서 부모님이 크게 다치셔서 수술과 입원이 필요하다는 급한 전화가 왔습니다. 당장 병원비와 돌봄 인력이 필요합니다.',
    choices: [
      {
        id: 'cover_bill_and_care',
        label: '비상금에서 수술비를 지원하고 연차를 내어 곁을 지키기',
        detail: '돈은 나가지만 평생 후회 없는 선택을 합니다.',
        effect: {
          cashDeltaMan: -1500,
          statsDelta: { happiness: 11, health: -2 },
          outcomeText: '미리 모아 둔 비상금 덕분에 돈 걱정보다 부모님 회복에만 집중할 수 있었습니다.',
        },
      },
      {
        id: 'split_with_siblings_insurance',
        label: (_state, market) =>
          market.year < 1977
            ? '병원비 분납을 협의하고 가족과 치료 비용 나누기'
            : market.year < 2005
              ? '가입한 의료보험과 의료비 공제를 챙기고 가족과 비용 나누기'
              : '실손보험 청구를 꼼꼼히 챙기고 가족과 비용을 투명하게 나누기',
        detail: '감정 소모와 재무 충격을 모두 줄입니다.',
        effect: (_state, market) => ({
          cashDeltaMan: -650,
          statsDelta: { literacy: 8, happiness: 5, health: 2 },
          outcomeText:
            market.year < 1977
              ? '형제들과 비용을 투명하게 나누고 분납을 협의해 한 번에 나가는 부담을 줄였습니다.'
              : market.year < 2004
                ? '의료보험 급여 항목을 꼼꼼히 챙기고 가족과 비용을 나눠 부담을 크게 줄였습니다.'
                : '보험 약관과 본인부담상한제를 꼼꼼히 챙겨 실제 부담을 절반 이하로 줄였습니다.',
        }),
      },
      {
        id: 'borrow_for_hospital',
        label: '투자 자산을 건드리지 않고 단기 신용대출로 병원비 먼저 해결하기',
        detail: '계좌 매도는 피하지만 이자 부담이 생깁니다.',
        effect: {
          debtDeltaMan: 1500,
          statsDelta: { career: 5, happiness: 7, health: -2, literacy: 2 },
          outcomeText: '급한 병원비를 먼저 막고 투자 계좌를 지켰지만 다음부터는 현금 비상금을 두기로 했습니다.',
        },
      },
      {
        id: 'stamina_direct_shift_care',
        label: '체력을 살려 교대 간병을 직접 맡아 간병인 비용 부담 줄이기',
        detail: '강한 체력 기질일 때 열리는 직접 돌봄 선택지입니다.',
        unlockLabel: '체력 간병',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'stamina',
        effect: {
          cashDeltaMan: -350,
          statsDelta: { happiness: 9, health: -3, literacy: 4, career: 2 },
          outcomeText: '밤낮으로 교대 간병을 버텨낸 덕분에 가계 출혈을 크게 줄이고 가족의 고마움을 얻었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_36_burnout_health_warning',
    category: 'life',
    minAge: 26,
    maxAge: 57,
    priority: 92,
    title: '건강검진 적신호와 번아웃 경고',
    description:
      '수년간 야근과 스트레스, 계좌 걱정이 쌓인 탓에 건강검진 결과표에 정밀 검사 권고와 혈압 수치가 빨갛게 찍혀 나왔습니다.',
    condition: (state) => state.stats.health <= 48,
    choices: [
      {
        id: 'full_recovery_routine',
        label: '병원 치료와 주 4회 운동 식단 관리를 최우선으로 돌리기',
        detail: '건강 위기를 막고 체력을 크게 회복합니다.',
        effect: {
          cashDeltaMan: -240,
          statsDelta: { health: 17, happiness: 8, career: 1, literacy: 2 },
          addFlags: ['burnout_warning'],
          milestoneTag: '건강 회복 전환점',
          outcomeText: '돈을 아무리 모아도 몸이 무너지면 끝이라는 걸 깨닫고 생활 습관을 완전히 바꿨습니다.',
        },
      },
      {
        id: 'light_exercise_keep_work',
        label: '일은 줄이지 않고 영양제와 주말 걷기만 시작하기',
        detail: '소폭 회복하지만 피로가 완전히 가시진 않습니다.',
        effect: {
          cashDeltaMan: -100,
          statsDelta: { health: 8, career: 5, literacy: 2, happiness: 3 },
          addFlags: ['burnout_warning'],
          outcomeText: '조금씩 숨을 고르려 노력했지만 바쁜 업무 탓에 회복 속도가 더딥니다.',
        },
      },
      {
        id: 'ignore_warning_keep_grinding',
        label: '검진 재검은 미루고 올해 핵심 실적과 성과급 챙기기',
        detail: '소득과 성과는 챙기지만 건강이 위험 구간으로 떨어집니다.',
        effect: {
          windfallCashMan: 450,
          incomeDeltaMan: 280,
          statsDelta: { health: -6, happiness: -2, career: 8, literacy: 1 },
          addFlags: ['burnout_warning'],
          outcomeText: '눈앞의 실적과 보상은 챙겼지만 몸에서 점점 더 센 경고 신호가 울리기 시작합니다.',
        },
      },
      {
        id: 'stamina_morning_reset',
        label: '아침 러닝과 근력 루틴으로 체력을 끌어올리며 업무 속도 조절하기',
        detail: '강한 체력 기질일 때 열리는 회복과 커리어 병행 선택지입니다.',
        unlockLabel: '체력 회복',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'stamina',
        effect: {
          statsDelta: { health: 11, career: 5, happiness: 6 },
          outcomeText: '기초 체력을 빠르게 회복시키면서 업무 효율까지 끌어올려 적신호를 넘겼습니다.',
        },
      },
      {
        id: 'family_network_recovery',
        label: '가족과 지인에게 알리고 업무와 살림을 나누며 쉬어 가기',
        detail: '관계 축이 탄탄할 때 열리는 주변 지지 회복 선택지입니다.',
        unlockLabel: '관계 지지',
        isSpecial: true,
        condition: (state) => deriveLifeStatusProfile(state).ties >= 68,
        effect: {
          cashDeltaMan: -120,
          statsDelta: { health: 14, happiness: 11, career: 2 },
          addFlags: ['burnout_warning'],
          rippleLabel: '가족과 주변의 지지로 번아웃 고비를 함께 넘김',
          milestoneTag: '주변 지지로 건강 회복',
          outcomeText:
            '혼자 버티던 짐을 가족과 지인에게 털어놓고 역할을 나눈 덕분에 몸과 마음이 한결 빠르게 회복되었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_40_critical_hospitalization',
    category: 'life',
    minAge: 32,
    maxAge: 58,
    priority: 96,
    title: '과로로 쓰러진 응급실의 밤',
    description:
      '체력이 바닥난 상태에서 무리하다가 퇴근길에 쓰러져 응급실에 실려 왔습니다. 의사는 당장 일을 멈추고 회복하지 않으면 큰일 난다고 경고합니다.',
    condition: (state) => state.stats.health <= 38,
    choices: [
      {
        id: 'take_medical_leave',
        label: '치료비와 휴직을 감수하고 석 달간 완전히 쉬며 회복하기',
        detail: '건강 파국을 막고 다시 일어섭니다.',
        effect: {
          cashDeltaMan: -1050,
          incomeMultiplier: 0.97,
          statsDelta: { health: 22, happiness: 8, career: -3 },
          chainNextEventId: 'crisis_career_burnout_step2',
          milestoneTag: '과로 입원 후 회복',
          outcomeText: '병원 천장을 바라보며 삶의 우선순위를 완전히 새로 썼습니다. 간신히 몸을 추슬렀습니다.',
        },
      },
      {
        id: 'short_rest_return',
        label: '일주일만 쉬고 곧바로 업무와 투자에 복귀하기',
        detail: '완전한 회복에 실패해 건강이 여전히 위태롭습니다.',
        effect: {
          cashDeltaMan: -450,
          statsDelta: { health: 10, career: 5, literacy: 7, happiness: 1 },
          chainNextEventId: 'crisis_career_burnout_step2',
          outcomeText: '급하게 복귀했지만 예전 같은 체력이 돌아오지 않아 늘 피곤합니다.',
        },
      },
      {
        id: 'force_push_collapse',
        label: '약 처방만 받고 대형 프로젝트 마감을 끝까지 완수하기',
        detail: '큰 보상과 승진 기회를 잡지만 건강이 위험해집니다.',
        effect: {
          windfallCashMan: 2000,
          incomeDeltaMan: 900,
          statsDelta: { career: 14, literacy: 3, health: -10, happiness: 0 },
          addFlags: ['health_collapsed'],
          outcomeText: '프로젝트를 끝내 보상은 챙겼지만 몸이 버티지 못해 장기 요양이 필요한 상태에 이르렀습니다.',
        },
      },
    ],
  },
  {
    id: 'life_31_friend_money_borrow',
    category: 'life',
    minAge: 25,
    maxAge: 52,
    priority: 54,
    title: '오랜 친구의 2000만 원 급전 부탁',
    description: (state) => {
      const cast = deriveLifeCast(state.profile);
      return `어릴 적부터 가장 친했던 단짝 ${withParticle(cast.friendCall, 'iGa')} 사업 자금이 급하다며 석 달만 2000만 원을 빌려달라고 눈시울을 붉힙니다.`;
    },
    choices: [
      {
        id: 'firm_no_protect_friendship',
        label: '가족 원칙상 큰돈 거래는 어렵다고 솔직하게 거절하기',
        detail: '자산을 지키고 최악의 관계 파탄을 피합니다.',
        effect: {
          statsDelta: { literacy: 9, health: 5, happiness: 1 },
          addFlags: ['scam_cautious'],
          outcomeText: '한동안 서먹했지만 나중에 친구 사정이 정리되자 오히려 고맙다고 연락이 왔습니다.',
        },
      },
      {
        id: 'gift_small_200',
        label: '안 돌려받아도 되는 200만 원만 위로금으로 건네기',
        detail: '손실 상한을 정해 놓고 마음을 지킵니다.',
        effect: {
          cashDeltaMan: -200,
          statsDelta: { happiness: 7, health: 3, literacy: 2 },
          outcomeText: '감당 가능한 선에서만 돕는 지혜 덕분에 친구와 마음 상하지 않고 넘어갔습니다.',
        },
      },
      {
        id: 'lend_full_2000',
        label: '석 달 뒤 상환을 약속받고 2000만 원을 빌려주기',
        detail: '돌려받지 못할 가능성이 매우 높습니다.',
        effect: (state, _market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'life_31_friend_money_borrow',
            choiceId: 'lend_full_2000',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.24,
              state,
              tiesWeight: 0.6,
              minProb: 0.14,
              maxProb: 0.45,
            }),
            ctx,
            preview: {
              statsDelta: { happiness: 7, health: 1, career: 3 },
            },
            success: {
              windfallCashMan: 350,
              statsDelta: { happiness: 8, health: 1, career: 3, literacy: 2 },
              outcomeText: '다행히 친구 사업이 풀려 석 달 만에 원금과 감사 사례까지 돌려받으며 깊은 신뢰를 확인했습니다.',
            },
            failure: {
              cashDeltaMan: -2000,
              statsDelta: { happiness: -9, health: -3, literacy: 3 },
              outcomeText: '석 달이 지나고 연락이 뜸해지며 돈과 오래된 친구를 한꺼번에 잃었습니다.',
            },
          }),
      },
      {
        id: 'convert_to_angel_equity',
        label: '사업 계획서를 보고 소액 엔젤 지분 계약으로 참여하기',
        detail: '감정적 대여를 공식 지분 투자 계약으로 바꿔 위험과 보상을 투명하게 나눕니다.',
        effect: (state, _market, ctx) => {
          const invest = Math.min(state.cashMan, 1000);
          const winPayout = Math.round(invest * 2.2);
          return rollDeterministicOutcome({
            state,
            eventId: 'life_31_friend_money_borrow',
            choiceId: 'convert_to_angel_equity',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.38,
              state,
              literacyWeight: 0.8,
              tiesWeight: 0.4,
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              statsDelta: { literacy: 5, career: 6, happiness: 3 },
              addFlags: ['angel_backer'],
            },
            success: {
              cashDeltaMan: -invest,
              windfallCashMan: winPayout,
              statsDelta: { literacy: 7, career: 6, happiness: 6, health: 1 },
              addFlags: ['angel_backer'],
              outcomeText:
                invest > 0
                  ? '정식 투자 계약서를 쓰고 도운 친구 사업이 자리 잡으며 지분 배당과 회수 수익이 돌아왔습니다.'
                  : '여유 현금은 적었지만 사업 계획서를 함께 다듬어 주며 신뢰하는 동업 인연이 되었습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              statsDelta: { literacy: 5, career: 3, happiness: -2 },
              addFlags: ['angel_backer'],
              outcomeText:
                invest > 0
                  ? '사업은 접었지만 계약 조건을 명확히 해 둔 덕에 우정까지 깨지지는 않았습니다.'
                  : '여유 현금이 없어 자금은 넣지 않았고 친구와 편히 지냈습니다.',
            },
          });
        },
      },
    ],
  },
  {
    id: 'life_33_class_reunion_compare',
    category: 'life',
    minAge: 28,
    maxAge: 50,
    priority: 62,
    title: '10년 만의 동창회와 자산 비교의 밤',
    description: (_state, market) =>
      market.year < 1997
        ? '동창회 테이블에서 누군가는 강남 아파트 이야기를, 누군가는 주식 대박 이야기를 꺼냅니다. 집에 돌아오는 길이 왠지 무겁습니다.'
        : market.year < 2017
          ? '동창회 테이블에서 누군가는 강남 아파트 이야기를, 누군가는 코스닥 대박 이야기를 꺼냅니다. 집에 돌아오는 길이 왠지 무겁습니다.'
          : '동창회 테이블에서 누군가는 강남 아파트 이야기를, 누군가는 코인 대박 이야기를 꺼냅니다. 집에 돌아오는 길이 왠지 무겁습니다.',
    choices: [
      {
        id: 'focus_own_scorecard',
        label: '남의 속도 대신 작년보다 나아진 내 삶에만 집중하기',
        detail: '행복감과 투자 평정심이 크게 높아집니다.',
        effect: {
          statsDelta: { happiness: 7, health: 3 },
          outcomeText: '비교는 끝이 없다는 걸 깨닫고 나만의 재무 계획표에만 집중하기로 했습니다.',
        },
      },
      {
        id: 'learn_good_habits',
        label: '자랑은 흘려듣고 성실히 모은 친구의 절세 노하우만 물어보기',
        detail: '건강한 자극을 실력으로 바꿉니다.',
        effect: {
          livingCostDeltaMan: -100,
          statsDelta: { literacy: 9, career: 7, happiness: 3, health: 2 },
          outcomeText: '질투 대신 배울 점을 찾자 동창회가 유익한 정보 교류의 장이 되었습니다.',
        },
      },
      {
        id: 'revenge_risky_bet',
        label: '성장 속도를 높이기 위해 소수 핵심 기술주 집중 비중 늘리기',
        detail: '단기 도약을 노리지만 변동성과 손실 위험이 큽니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const shift = Math.min(availableLiquid, 1250);
          const winGain = Math.round(shift * 0.95);
          return rollDeterministicOutcome({
            state,
            eventId: 'life_33_class_reunion_compare',
            choiceId: 'revenge_risky_bet',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.38,
              state,
              market,
              literacyWeight: 0.7,
              regimeBonus: { expansion: 0.1, crash: -0.08 },
              minProb: 0.22,
              maxProb: 0.58,
            }),
            ctx,
            preview: {
              cashDeltaMan: -shift,
              highRiskDeltaMan: shift,
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 30, highRiskPct: 50 },
              statsDelta: { career: 5, happiness: 6, literacy: 2, health: -1 },
            },
            success: {
              cashDeltaMan: -shift,
              highRiskDeltaMan: shift,
              windfallCashMan: winGain,
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 30, highRiskPct: 50 },
              statsDelta: { career: 5, happiness: 7, literacy: 2, health: -1 },
              outcomeText:
                shift > 0
                  ? '집중한 성장주가 강한 실적 반등과 맞물려 수익을 냈지만 변동성 탓에 신경이 곤두섰습니다.'
                  : '당장 옮길 가용 자금이 없어 목표 비중만 공격적으로 바꾼 채 시장을 지켜봤습니다.',
            },
            failure: {
              cashDeltaMan: -shift,
              highRiskDeltaMan: Math.round(shift * 0.65),
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 30, highRiskPct: 50 },
              statsDelta: { career: 1, happiness: -3, health: -2, literacy: 1 },
              outcomeText:
                shift > 0
                  ? '조급한 마음에 비중을 과하게 늘렸다가 시장이 흔들릴 때마다 속을 태웠습니다.'
                  : '옮길 가용 자금이 없어 목표 비중만 바꾸고 관망했습니다.',
            },
          });
        },
      },
      {
        id: 'social_alumni_angel_club',
        label: '동창들과 사업 협업과 투자 스터디 모임을 새로 꾸리기',
        detail: '사교성 기질이거나 행복 76 이상일 때 열리는 동창 네트워크 확장 선택지입니다.',
        unlockLabel: '동창 협업',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'social' || state.stats.happiness >= 76,
        effect: {
          incomeDeltaMan: 260,
          statsDelta: { happiness: 7, career: 5, literacy: 4 },
          addFlags: ['angel_backer'],
          outcomeText: '비교와 자랑 대신 서로의 업종 정보와 투자 기회를 나누는 실속 모임으로 발전시켰습니다.',
        },
      },
    ],
  },
  {
    id: 'life_35_home_repair_leak',
    category: 'life',
    minAge: 30,
    maxAge: 58,
    priority: 58,
    title: '보유 아파트 누수와 인테리어 목돈 지출',
    description:
      '아랫집 천장에서 물이 샌다는 연락이 왔습니다. 배관 공사와 노후 창호 교체까지 합치면 목돈이 필요합니다.',
    condition: (state) => state.housing === 'owner',
    choices: [
      {
        id: 'fix_properly_insurance',
        label: '일상생활배상책임보험을 활용해 배관 수리 마무리하기',
        detail: '비용을 최소화하며 집 가치를 지킵니다.',
        effect: {
          cashDeltaMan: -280,
          statsDelta: { literacy: 9, happiness: 6, health: 4 },
          outcomeText: '숨어 있던 특약 보험을 찾아내 배상비 대부분을 해결하고 이웃과도 원만히 풀었습니다.',
        },
      },
      {
        id: 'full_remodel_comfort',
        label: '수리하는 김에 주방과 거실까지 올수리해 주거 만족 높이기',
        detail: '지출은 크지만 매일 사는 집의 행복감이 뜁니다.',
        effect: {
          cashDeltaMan: -1650,
          statsDelta: { happiness: 13, health: 2 },
          outcomeText: '환해진 집에서 가족과 보내는 시간이 훨씬 즐거워졌고 집 가치도 올라갔습니다.',
        },
      },
      {
        id: 'minimal_patch_save',
        label: '누수 부위만 최소 비용으로 빠르게 수선하고 본업 일정 지키기',
        detail: '긴 공사 스트레스와 목돈 지출을 줄이며 일상과 업무 리듬을 지킵니다.',
        effect: {
          cashDeltaMan: -60,
          windfallCashMan: 200,
          statsDelta: { career: 7, health: 5, happiness: 6 },
          outcomeText: '긴 공사 대신 꼭 필요한 부분만 빠르게 손봐 일상과 업무 일정을 무리 없이 지켜냈습니다.',
        },
      },
      {
        id: 'renovate_for_rental_value',
        label: '수리하며 임대 경쟁력을 높여 월세 전환 여지 만들기',
        detail: '보유 주택의 향후 임대 수익성과 자산 가치를 함께 끌어올립니다.',
        effect: {
          cashDeltaMan: -850,
          incomeDeltaMan: 620,
          statsDelta: { literacy: 6, career: 8, happiness: 6, health: 3 },
          addFlags: ['rental_landlord'],
          outcomeText: '누수 수리 김에 임차인 선호 구조로 정비해 향후 임대 수익을 낼 발판을 마련했습니다.',
        },
      },
    ],
  },
  {
    id: 'life_30_seoul_rent_hike',
    category: 'life',
    minAge: 22,
    maxAge: 42,
    priority: 64,
    title: '서울 상경 자취방 월세 인상 통보',
    description:
      '계약 갱신 시점이 되자 집주인이 보증금과 월세를 크게 올려 달라고 합니다. 상경 생활의 주거비 무게가 피부에 와닿습니다.',
    condition: (state) =>
      state.flags.includes('moved_to_seoul') && state.housing === 'monthly_rent',
    choices: [
      {
        id: 'move_youth_jeonse',
        label: (_state, market) =>
          market.year < 1998
            ? '은행 융통과 보증금 조정을 활용해 주거비 부담 줄이기'
            : market.year < 2015
              ? '국민주택기금 저금리 전세 대출을 활용해 주거비 부담 줄이기'
              : '청년 버팀목 전세 대출을 활용해 주거비 절반으로 줄이기',
        detail: '정책 금융을 잘 써서 서울 생활의 숨통을 틔웁니다.',
        effect: {
          setHousing: 'jeonse',
          cashDeltaMan: -100,
          livingCostDeltaMan: -280,
          statsDelta: { literacy: 11, happiness: 5, health: 4 },
          addFlags: ['jeonse_tenant'],
          outcomeText: '발품을 팔아 저금리 전세로 옮기자 매달 저축할 돈이 눈에 띄게 늘었습니다.',
        },
      },
      {
        id: 'move_outer_seoul_save',
        label: '통근이 20분 늘어나도 저렴한 외곽 역세권으로 이사하기',
        detail: '월세를 아껴 종잣돈을 지킵니다.',
        effect: {
          cashDeltaMan: -120,
          livingCostDeltaMan: -280,
          statsDelta: { literacy: 5, career: 7, health: -1 },
          outcomeText: '좁더라도 깔끔하고 저렴한 방을 찾아 서울 정착 종잣돈을 차곡차곡 모읍니다.',
        },
      },
      {
        id: 'pay_hike_stay_close',
        label: '출퇴근 체력을 지키기 위해 오른 월세를 감수하고 남기',
        detail: '건강과 시간을 지킵니다.',
        effect: {
          livingCostDeltaMan: 220,
          statsDelta: { career: 4, health: 4, happiness: 2 },
          outcomeText: '돈은 더 나가지만 아낀 출퇴근 시간으로 커리어 역량을 키우는 데 집중했습니다.',
        },
      },
      {
        id: 'move_global_remote_base',
        label: (_state, market) =>
          market.year < 2005
            ? '서울 월세를 끊고 지방 거점 도시로 옮겨 주거비와 여유 챙기기'
            : '서울 월세를 끊고 지방 거점이나 해외 원격 근무 기반 찾기',
        detail: '고정비를 낮추면서 이동 자유도가 높은 삶을 선택합니다.',
        effect: {
          setRegion: 'regional_metro',
          livingCostDeltaMan: -240,
          statsDelta: { happiness: 6, health: 6, literacy: 4 },
          addFlags: ['global_nomad_track'],
          outcomeText: '서울 월세에 묶이는 구조를 깨고 주거비가 가벼운 거점에서 새로운 일 방식을 열었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_32_hometown_return_talk',
    category: 'life',
    minAge: 26,
    maxAge: 46,
    priority: 62,
    title: '고향 잔류의 여유와 서울 친구들의 소식',
    description:
      '명절에 내려온 서울 친구들은 높은 연봉 이야기를 하지만, 빡빡한 주거비와 통근에 지쳐 보입니다. 나는 고향에서의 삶을 돌아봅니다.',
    condition: (state) =>
      state.flags.includes('stayed_hometown') &&
      (state.currentRegion === 'regional_metro' || state.currentRegion === 'rural_town'),
    choices: [
      {
        id: 'double_down_hometown_compound',
        label: (_state, market) =>
          market.year < 2005
            ? '낮은 생활비의 강점을 살려 국내 주식과 저축 적립액 늘리기'
            : '낮은 생활비의 강점을 살려 해외 주식 적립액을 더 늘리기',
        detail: '고향을 지키며 복리로 자유를 사는 루트를 강화합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 600,
            minBufferMan: 400,
            statsDelta: { career: 3, happiness: 6, health: 4, literacy: 10 },
            addFlags: ['us_stock_believer'],
            successText: '저녁이 있는 고향 삶과 글로벌 주식 복리가 만나 남부럽지 않은 자산이 쌓입니다.',
          }),
      },
      {
        id: 'build_local_community',
        label: '지역 모임과 가족 시간을 풍성하게 가꾸며 여유 누리기',
        detail: '행복과 건강이 최상으로 올라갑니다.',
        effect: {
          statsDelta: { happiness: 6, health: 5, career: 1 },
          outcomeText: '돈 숫자 경쟁에서 벗어나 든든한 이웃과 가족 곁에서 깊은 평온을 느꼈습니다.',
        },
      },
      {
        id: 'plan_late_seoul_jump',
        label: '모아 둔 종잣돈을 들고 서울로 이직 도전해 보기',
        detail: '거주지를 서울로 옮겨 새 챕터를 엽니다.',
        effect: {
          setRegion: 'seoul_other',
          incomeMultiplier: 1.24,
          cashDeltaMan: -400,
          statsDelta: { career: 11, literacy: 5, happiness: 3, health: -1 },
          addFlags: ['moved_to_seoul'],
          removeFlags: ['stayed_hometown'],
          milestoneTag: '경력 축적 후 서울 상경',
          outcomeText: '고향에서 모은 든든한 종잣돈을 발판 삼아 당당하게 서울 무대로 올라왔습니다.',
        },
      },
    ],
  },
  {
    id: 'life_35_gangnam_mom_cafe_pressure',
    category: 'life',
    minAge: 30,
    maxAge: 48,
    priority: 64,
    title: '강남 이웃 모임과 소비 기준 압박',
    description:
      '동네 모임에 나가면 해외 캠프, 고급 레스토랑, 신형 수입차 이야기가 자연스럽게 오갑니다. 내 생활비 기준이 슬쩍 흔들립니다.',
    condition: (state) => state.currentRegion === 'seoul_gangnam',
    choices: [
      {
        id: 'choose_own_quiet_standard',
        label: '동네 소비 분위기와 선을 긋고 내 생활 기준 지키기',
        detail: '강남에서 자기 삶을 찾는 특수 결말에 다가갑니다.',
        effect: {
          livingCostDeltaMan: -320,
          statsDelta: { happiness: 6, health: 4, literacy: 9 },
          outcomeText: '남의 시선에서 자유로워지자 강남의 인프라만 알차게 누리는 여유가 생겼습니다.',
        },
      },
      {
        id: 'keep_up_lifestyle',
        label: '주변 수준에 맞춰 소비를 유지하며 네트워크 지키기',
        detail: '체면과 인맥은 유지되지만 저축 여력이 줄어듭니다.',
        effect: {
          cashDeltaMan: -900,
          livingCostDeltaMan: 220,
          incomeMultiplier: 1.08,
          statsDelta: { career: 10, happiness: 4, literacy: -1 },
          outcomeText: '좋은 정보와 업무 인맥을 얻었지만 높은 생활비 때문에 계좌 잔고가 생각보다 안 늘었습니다.',
        },
      },
      {
        id: 'move_quiet_suburb_park',
        label: '숲과 공원이 가까운 수도권 외곽으로 이사해 여유 찾기',
        detail: '주거비를 낮추고 건강과 행복을 얻지만 이사 비용과 출퇴근 부담이 따릅니다.',
        effect: {
          setRegion: 'metro_suburb',
          cashDeltaMan: -450,
          livingCostDeltaMan: -340,
          statsDelta: { health: 7, happiness: 7, career: -2 },
          outcomeText: '치열한 경쟁 동네를 벗어나자 숨통이 트였지만 늘어난 통근 거리와 이사 비용을 감당해야 했습니다.',
        },
      },
      {
        id: 'curious_observe_spending_column',
        label: '동네 소비 흐름을 관찰해 가계 경제 분석 칼럼 주제로 활용하기',
        detail: '호기심 기질이거나 금융감각 56 이상일 때 열리는 관찰자 시점 선택지입니다.',
        unlockLabel: '호기심 관찰',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'curious' || state.stats.literacy >= 56,
        effect: {
          incomeDeltaMan: 380,
          statsDelta: { literacy: 8, happiness: 7, health: 2, career: 4 },
          addFlags: ['knowledge_author'],
          outcomeText: '주변 소비 트렌드를 한 발 떨어져 글로 정리하면서 소비 비교에서 벗어났습니다.',
        },
      },
    ],
  },
  {
    id: 'life_27_overseas_travel_dream',
    category: 'life',
    minAge: 23,
    maxAge: 48,
    priority: 40,
    title: '오래 꿈꿔 온 2주 유럽 미국 자유여행',
    description:
      '긴 연휴와 연차를 붙이면 평생 가 보고 싶었던 장거리 해외여행을 다녀올 수 있습니다. 경비는 500만 원 정도 듭니다.',
    choices: [
      {
        id: 'go_dream_trip_happy',
        label: '체력이 좋을 때 망설이지 말고 떠나 평생 추억 만들기',
        detail: '행복과 건강이 크게 충전됩니다.',
        effect: {
          cashDeltaMan: -650,
          statsDelta: { happiness: 9, health: 3 },
          outcomeText: '낯선 도시를 걸으며 넓어진 시야와 에너지가 이후 몇 년의 원동력이 되었습니다.',
        },
      },
      {
        id: 'domestic_nature_save',
        label: '비용 10분의 1로 제주나 강원도 자연에서 푹 쉬고 차액 투자하기',
        detail: '휴식과 복리를 모두 챙기는 실속 선택입니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 350,
            minBufferMan: 400,
            statsDelta: { happiness: 5, health: 6, literacy: 7 },
            successText: '가까운 바다와 산에서 충분히 쉬고 남긴 현금을 주식 계좌로 옮겼습니다.',
          }),
      },
      {
        id: 'skip_trip_save_all',
        label: '여행은 은퇴 뒤로 미루고 전액 저축하며 자기계발에 집중하기',
        detail: '자산과 커리어는 늘지만 일상의 설렘이 조금 줄어듭니다.',
        effect: {
          livingCostDeltaMan: -160,
          incomeDeltaMan: 320,
          statsDelta: { career: 9, literacy: 5, happiness: 1, health: 2 },
          outcomeText: '소비 지출을 묶고 연휴 동안 역량 쌓기에 집중해 자산 기반을 다졌습니다.',
        },
      },
      {
        id: 'curious_field_research_trip',
        label: '해외 현지 물가와 글로벌 기업 매장을 답사하는 여행 떠나기',
        detail: '호기심 기질일 때 열리는 현장 리서치 여행 선택지입니다.',
        unlockLabel: '현장 답사 여행',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'curious',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 420),
          statsDelta: { happiness: 8, literacy: 7, career: 5 },
          addFlags: ['global_nomad_track'],
          outcomeText: '현지 마트와 매장을 직접 둘러보며 해외 기업을 이해하는 살아 있는 시야를 얻었습니다.',
        }),
      },
    ],
  },
  {
    id: 'life_34_exercise_habit',
    category: 'life',
    minAge: 24,
    maxAge: 56,
    priority: 42,
    title: '퇴근 후 하루 두 시간, 체력 투자와 자기계발 배분',
    description:
      '계단만 올라가도 숨이 차기 시작했지만, 올해는 직무 성과와 자격 준비도 놓치기 어렵습니다. 퇴근 후 두 시간을 어디에 배정할지 정합니다.',
    choices: [
      {
        id: 'daily_run_strength',
        label: (_state, market) =>
          market.year < 1995
            ? '동네 체육관과 달리기에 저녁 시간을 고정 배정해 체력 챙기기'
            : '헬스장과 근력 운동에 월 35만 원과 저녁 시간을 고정 배정하기',
        detail: '비용과 저녁 시간이 들지만 체력과 집중력이 크게 올라갑니다.',
        effect: {
          cashDeltaMan: -220,
          statsDelta: { health: 12, career: 3, happiness: 5 },
          outcomeText: '몸에 근육과 체력이 붙으니 업무 집중력도, 하락장 멘탈도 훨씬 단단해졌습니다.',
        },
      },
      {
        id: 'weekend_hiking_club',
        label: '주말 등산 동호회에 들어가 건강과 좋은 사람들을 얻기',
        detail: '평일은 업무에 쓰고 주말에 체력과 인맥을 함께 챙깁니다.',
        effect: {
          statsDelta: { health: 8, happiness: 8, career: 1 },
          outcomeText: '땀 흘리며 정상에 오르는 상쾌함이 일주일 스트레스를 말끔히 지워 주었습니다.',
        },
      },
      {
        id: 'too_busy_skip_sport',
        label: '핵심 승진 구간이라 보고 퇴근 후 시간을 커리어와 공부에 쏟기',
        detail: '소득과 실무는 챙기지만 체력이 서서히 깎입니다.',
        effect: {
          incomeDeltaMan: 450,
          statsDelta: { health: -3, career: 10, literacy: 8, happiness: 2 },
          outcomeText: '일과 투자 공부에 집중해 성과는 냈지만 어깨와 허리가 자주 뻐근합니다.',
        },
      },
      {
        id: 'competitive_marathon_goal',
        label: '마라톤 완주 목표를 세워 체력과 집중력을 함께 끌어올리기',
        detail: '승부욕 기질일 때 열리는 목표형 건강 관리 선택지입니다.',
        unlockLabel: '승부욕 마라톤',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'competitive',
        effect: {
          statsDelta: { health: 11, career: 8, happiness: 7, literacy: 2 },
          outcomeText: '기록 단축 목표를 세우자 운동이 습관으로 굳어 체력과 업무 집중력이 같이 뛰었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_38_voice_phishing_call',
    category: 'life',
    minAge: 25,
    maxAge: 59,
    priority: 52,
    title: (_state, market) =>
      market.year < 1998
        ? '은행 지점 직원이 걸어 온 긴급 예금 이체 확인 전화'
        : market.year < 2010
          ? '출장 전날 걸려 온 카드사 해외결제 긴급 확인 전화'
          : '출장 전날 카드사 번호로 온 거액 해외결제 승인 문자',
    description: (_state, market) =>
      market.year < 1998
        ? '중요한 외근을 앞둔 아침, 거래 지점 번호로 통장 명의 확인과 긴급 이체 정지 절차를 묻는 전화가 왔습니다.'
        : market.year < 2010
          ? '해외 출장 전날 밤, 카드사 대표번호와 비슷한 번호로 거액 해외결제가 승인됐다며 즉시 본인 확인을 요청하는 전화가 왔습니다.'
          : '해외 출장 전날 밤, 카드사 대표번호로 거액 해외결제가 승인됐다는 문자가 왔습니다. 당장 내일 결제 카드가 막히면 일정이 꼬입니다.',
    choices: [
      {
        id: 'hang_up_verify_official',
        label: '업무를 미루고 직접 은행 창구를 찾아 계좌부터 확인하기',
        detail: '업무 일정이 조금 밀려도 자산을 확실하게 점검합니다.',
        effect: {
          statsDelta: { literacy: 9, career: 3, happiness: 3 },
          addFlags: ['scam_dodged', 'scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText: '일정을 잠시 미루고 지점과 대표번호로 직접 확인한 덕분에 정교한 사칭 시도를 미리 막았습니다.',
        },
      },
      {
        id: 'warn_parents_too',
        label: '공식 번호로 먼저 확인하고 가족 계좌 보안까지 점검하기',
        detail: '금융감각 60 이상 또는 사기 경계 보유 시 해금됩니다.',
        unlockLabel: '가족 방어 해금',
        isSpecial: true,
        condition: (state) => state.stats.literacy >= 60 || state.flags.includes('scam_cautious'),
        effect: (_state, market) => ({
          statsDelta: { literacy: 5, happiness: 8, health: 3 },
          addFlags: ['scam_dodged', 'scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText:
            market.year < 2012
              ? '공식 번호로 사실 여부를 확인한 뒤 부모님과 가족에게도 주의 연락을 돌려 계좌 보안을 챙겼습니다.'
              : '공식 앱으로 해외 결제를 잠그고 가족 단톡방에도 수법을 공유해 온 가족의 계좌 보안을 챙겼습니다.',
        }),
      },
      {
        id: 'panic_transfer_loss',
        label: '내일 일정이 급해 안내된 본인 확인 절차부터 진행하기',
        detail: '일정 차질은 피하려 하지만 사칭 연락일 경우 큰 손실 위험이 따릅니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'life_38_voice_phishing_call',
            choiceId: 'panic_transfer_loss',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.3,
              state,
              literacyWeight: 0.8,
              minProb: 0.18,
              maxProb: 0.48,
            }),
            ctx,
            preview: {
              statsDelta: { career: 8, happiness: 5, literacy: 2 },
            },
            success: {
              statsDelta: { career: 8, literacy: 3, happiness: 5 },
              incrementScamsDodged: 1,
              outcomeText: '통화 도중 이상한 인증 요구를 눈치채고 이체 직전에 멈춰 일정과 자산을 모두 지켰습니다.',
            },
            failure: {
              cashDeltaMan: -1800,
              statsDelta: { happiness: -7, health: -3, literacy: 3 },
              addFlags: ['scam_victim'],
              outcomeText:
                market.year < 2015
                  ? '급한 마음에 현금인출기 안내를 따랐다가 정신을 차렸을 때는 이미 돈이 빠져나간 뒤였습니다.'
                  : '급한 마음에 보안 확인 링크를 눌렀다가 정신을 차렸을 때는 이미 돈이 빠져나간 뒤였습니다.',
            },
          }),
      },
      {
        id: 'ignore_unknown_number',
        label: '스팸으로 보고 무시한 채 내일 출장 준비부터 마무리하기',
        detail: '시간을 아끼고 본업 일정에 집중합니다.',
        effect: {
          statsDelta: { career: 5, health: 4, literacy: 2, happiness: 4 },
          incrementScamsDodged: 1,
          outcomeText: '확인되지 않은 긴급 연락은 무시하고 원래 일정에 집중해 피해를 피했습니다.',
        },
      },
    ],
  },
  {
    id: 'life_36_spouse_money_clash',
    category: 'life',
    minAge: 29,
    maxAge: 50,
    priority: 62,
    title: '부부 간 소비와 투자 성향 충돌',
    description:
      '한 사람은 안전 예적금과 현재 소비를, 다른 한 사람은 공격적인 주식 적립을 원해 가계 운영으로 의견이 부딪혔습니다.',
    condition: (state) => state.flags.includes('married'),
    choices: [
      {
        id: 'agree_joint_and_personal',
        label: '공동 저축 목표를 먼저 정하고 각자 자유 용돈을 존중하기',
        detail: '부부 행복과 장기 저축이 함께 탄탄해집니다.',
        effect: {
          statsDelta: { happiness: 7, health: 3, literacy: 3 },
          outcomeText: '투명한 공동 목표와 적당한 개인 자유를 합의하자 돈 문제로 다툴 일이 사라졌습니다.',
        },
      },
      {
        id: 'show_long_term_plan',
        label: '은퇴 시뮬레이션 숫자를 함께 보며 투자 비중 설득하기',
        detail: '같은 방향을 바라보는 든든한 동반자가 됩니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 400,
            statsDelta: { career: 6, literacy: 11, happiness: 5, health: 2 },
            successText: '감정 대신 20년 뒤 노후 숫자를 함께 그려 보며 현금 일부를 장기 계좌로 옮겼습니다.',
          }),
      },
      {
        id: 'separate_accounts_quietly',
        label: '생활비만 반반 내고 각자 계좌는 서로 묻지 않기로 하기',
        detail: '당장 갈등은 줄지만 공동 자산 시너지가 약해집니다.',
        effect: {
          statsDelta: { career: 8, health: 4, happiness: 4, literacy: 2 },
          addFlags: ['spouse_conflict_strained'],
          outcomeText: '부딪힐 일은 줄었지만 큰 결정을 내릴 때 합을 맞추기가 조금 느려졌습니다.',
        },
      },
      {
        id: 'number_sense_joint_cashflow',
        label: '부부 공동 현금흐름표를 만들어 저축과 소비 비율을 숫자로 합의하기',
        detail: '숫자 감각 기질일 때 열리는 정량 가계 설계 선택지입니다.',
        unlockLabel: '숫자 합의',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'number_sense',
        effect: {
          livingCostDeltaMan: -180,
          statsDelta: { literacy: 11, happiness: 9, health: 4, career: 2 },
          outcomeText: '감정 싸움 대신 투명한 가계부 숫자로 합의해 저축률과 부부 신뢰를 동시에 높였습니다.',
        },
      },
    ],
  },
  {
    id: 'life_42_parents_support_monthly',
    category: 'life',
    minAge: 38,
    maxAge: 57,
    priority: 52,
    title: '은퇴하신 부모님 생활비 지원 고민',
    description: (_state, market) =>
      market.year < 1988
        ? '부모님이 은퇴하신 뒤 모아 두신 노후 자금만으로는 생활이 빠듯해 보입니다. 매달 일정 금액을 보내 드릴지 형제들과 상의합니다.'
        : '부모님이 은퇴하신 뒤 국민연금만으로는 생활이 빠듯해 보입니다. 매달 일정 금액을 보내 드릴지 형제들과 상의합니다.',
    choices: [
      {
        id: 'support_sustainable_amount',
        label: '내 가계가 무너지지 않는 선에서 매달 꾸준히 용돈 드리기',
        detail: '마음의 평온과 가족 사랑을 지킵니다.',
        effect: {
          livingCostDeltaMan: 200,
          statsDelta: { happiness: 6, health: 5 },
          outcomeText: '무리하지 않는 선을 정해 꾸준히 챙겨 드리니 부모님 얼굴이 한결 밝아졌습니다.',
        },
      },
      {
        id: 'help_housing_pension_setup',
        label: (_state, market) =>
          market.year < 2008
            ? '부모님 보유 주택 규모를 줄여 노후 생활비 여유 마련해 드리기'
            : market.year < 2014
              ? '부모님 보유 주택을 활용한 주택연금과 기초노령연금 신청 돕기'
              : '부모님 보유 주택을 활용한 주택연금과 기초연금 신청 돕기',
        detail: '제도를 활용해 가족 모두의 부담을 줄입니다.',
        effect: (_state, market) => ({
          statsDelta: { literacy: 9, happiness: 5, health: 3, career: 4 },
          outcomeText:
            market.year < 2008
              ? '주택 규모를 합리적으로 조정해 드린 덕분에 부모님도 여유롭게 노후 생활비를 쓰십니다.'
              : '주택연금 제도를 알아봐 드린 덕분에 부모님도 당당하게 노후 생활비를 쓰십니다.',
        }),
      },
      {
        id: 'send_big_lump_sum',
        label: '내 저축을 크게 줄여 넉넉하게 생활비 전액을 맡기',
        detail: '효도의 보람은 크지만 노후 자금 축적이 느려집니다.',
        effect: {
          cashDeltaMan: -1000,
          livingCostDeltaMan: 280,
          statsDelta: { happiness: 11, career: 6, health: 0 },
          outcomeText: '자식 도리를 다해 뿌듯하지만 내 은퇴 준비는 더 빠듯해졌습니다.',
        },
      },
    ],
  },
  {
    id: 'life_45_luxury_hobby_temptation',
    category: 'life',
    minAge: 32,
    maxAge: 55,
    priority: 42,
    title: '골프 시계 카메라 취미와 여가 예산',
    description:
      '직장 동료들이 주말마다 필드에 나가고 고급 장비 이야기를 나눕니다. 나도 슬슬 멋진 취미 하나쯤 가져 볼까 싶습니다.',
    choices: [
      {
        id: 'pick_budget_hobby',
        label: '장비 욕심 대신 독서 러닝 자전거 같은 가성비 취미 즐기기',
        detail: '지갑과 건강을 동시에 지킵니다.',
        effect: {
          cashDeltaMan: -100,
          statsDelta: { health: 7, happiness: 5, literacy: 6 },
          outcomeText: '돈이 많이 들지 않아도 몸과 마음이 맑아지는 나만의 취미를 찾았습니다.',
        },
      },
      {
        id: 'enjoy_golf_within_limit',
        label: '연간 취미 예산을 정해 두고 가끔 라운딩과 인맥 즐기기',
        detail: '균형 잡힌 여가와 네트워킹을 얻습니다.',
        effect: {
          cashDeltaMan: -450,
          incomeDeltaMan: 220,
          statsDelta: { happiness: 8, career: 7, health: 4 },
          outcomeText: '예산 안에서 즐기니 죄책감 없이 스트레스를 풀고 좋은 인연도 얻었습니다.',
        },
      },
      {
        id: 'splurge_luxury_collection',
        label: '업계 임원과 거래처가 모이는 골프 사교 모임에 본격 참여하기',
        detail: '큰 현금이 빠져나가지만 높은 만족감과 사교 활력이 생깁니다.',
        effect: {
          cashDeltaMan: -1800,
          statsDelta: { happiness: 14, career: 5, literacy: -2 },
          addFlags: ['impulse_spender'],
          outcomeText: '손목 위의 만족감은 컸지만 투자 계좌로 갔으면 어땠을까 가끔 계산해 봅니다.',
        },
      },
    ],
  },
  {
    id: 'life_44_family_quality_time',
    category: 'life',
    minAge: 34,
    maxAge: 56,
    priority: 52,
    title: '가족 주말 여행과 겹친 월요일 오전 핵심 보고 마감',
    description: (_state, market) =>
      market.year < 2011
        ? '오래전 잡아 둔 가족 주말 여행 일정에 하필 월요일 오전 핵심 보고 마감이 겹쳤습니다. 일과 가족 사이에서 주말 계획을 다시 짭니다.'
        : '오래전 잡아 둔 가족 주말 여행 일정에 월요일 오전 핵심 보고 마감과 해외 실적 발표가 겹쳤습니다. 주말 계획을 다시 짭니다.',
    choices: [
      {
        id: 'disconnect_family_weekend',
        label: (_state, market) =>
          market.year < 2005
            ? '서류 가방을 두고 떠나 가족과 쉬고 월요일 새벽에 마무리하기'
            : '노트북을 두고 떠나 가족과 쉬고 월요일 새벽에 마무리하기',
        detail: '월요일이 빠듯하지만 가족과 온전한 주말을 보냅니다.',
        effect: {
          cashDeltaMan: -360,
          statsDelta: { happiness: 8, health: 5 },
          outcomeText: '돈을 모으는 목적 자체가 바로 이 평범하고 따뜻한 웃음이라는 걸 다시 느꼈습니다.',
        },
      },
      {
        id: 'plan_family_bucket_list',
        label: '일정을 1박으로 줄여 토요일은 쉬고 일요일 저녁에 보고 정리하기',
        detail: '가족 시간과 업무 완성을 절반씩 조율합니다.',
        effect: {
          cashDeltaMan: -70,
          statsDelta: { happiness: 7, literacy: 8, health: 3 },
          outcomeText: '일정을 알차게 나누어 가족과의 약속과 월요일 보고를 모두 무리 없이 챙겼습니다.',
        },
      },
      {
        id: 'check_charts_secretly',
        label: (_state, market) =>
          market.year < 2011
            ? '가족이 잠든 밤 두 시간만 써서 보고서와 시황 정리 끝내기'
            : '가족이 잠든 밤 두 시간만 따로 써서 보고와 시세 점검 끝내기',
        detail: '수면은 줄어들지만 업무 성과와 시장 대응을 놓치지 않습니다.',
        effect: {
          incomeDeltaMan: 400,
          statsDelta: { career: 10, literacy: 6, happiness: 0, health: -1 },
          outcomeText: '일과 시장 흐름은 놓치지 않았지만 가족과 눈을 맞추는 시간이 줄어 미안함이 남았습니다.',
        },
      },
    ],
  },
  {
    id: 'life_49_inheritance_talk',
    category: 'life',
    minAge: 44,
    maxAge: 58,
    priority: 48,
    condition: (state) => hasLivingParent(state.relationships),
    title: '부모님의 작은 유산과 가족 상속 정리',
    description:
      '연로하신 부모님이 미리 재산 정리를 이야기하십니다. 많든 적든 형제들 사이에 오해가 생기지 않게 풀어야 합니다.',
    choices: [
      {
        id: 'fair_transparent_agreement',
        label: '법정 비율을 기준으로 형제들과 원만하게 협의하기',
        detail: '가정 화목과 적정한 자산을 함께 지킵니다.',
        effect: (state) => ({
          windfallCashMan:
            state.profile.birthTier === 'top5'
              ? 8500
              : state.profile.birthTier === 'upper'
                ? 3800
                : state.profile.birthTier === 'middle'
                  ? 1400
                  : 200,
          statsDelta: { happiness: 6, health: 4, career: 3, literacy: 1 },
          outcomeText: '돈보다 가족의 화목을 앞세우며 원만히 정리해 마음의 빚이 남지 않았습니다.',
        }),
      },
      {
        id: 'let_parents_spend_all',
        label: '물려주시지 말고 부모님 노후 건강과 여행에 다 쓰시라고 권하기',
        detail: '돈을 떠나 깊은 행복감과 자부심을 얻습니다.',
        effect: {
          statsDelta: { happiness: 10, health: 5 },
          outcomeText: '내 힘으로 일군 자산에 자부심을 느끼며 부모님이 편안히 누리시길 응원했습니다.',
        },
      },
      {
        id: 'consult_inheritance_tax',
        label: '세무 상담을 받아 상속세와 양도세 부담 줄이기',
        detail: '금융감각을 발휘해 세금 누수를 줄입니다.',
        effect: (state) => {
          const amount =
            state.profile.birthTier === 'top5'
              ? 9500
              : state.profile.birthTier === 'upper'
                ? 4300
                : state.profile.birthTier === 'middle'
                  ? 1600
                  : 400;
          const netAmount = Math.max(0, amount - 250);
          return {
            windfallCashMan: netAmount,
            statsDelta: { literacy: 11, career: 3, happiness: 2 },
            outcomeText: '세금 규정을 미리 점검해 불필요한 분쟁과 세부담을 모두 줄였습니다.',
          };
        },
      },
      {
        id: 'cautious_liquid_equal_split',
        label: '상속 부동산을 현금화해 형제 간 분쟁 없이 나눠 정리하기',
        detail: '신중함 기질일 때 열리는 분쟁 차단 선택지입니다.',
        unlockLabel: '신중함 상속',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'cautious',
        effect: (state) => ({
          windfallCashMan:
            state.profile.birthTier === 'top5'
              ? 8000
              : state.profile.birthTier === 'upper'
                ? 3600
                : state.profile.birthTier === 'middle'
                  ? 1300
                  : 250,
          statsDelta: { happiness: 7, literacy: 6, health: 4, career: 1 },
          outcomeText: '복잡한 공동 지분 대신 현금 정산을 제안해 형제 관계와 세무 처리를 모두 지켰습니다.',
        }),
      },
    ],
  },
  {
    id: 'life_53_rural_move_dream',
    category: 'life',
    minAge: 50,
    maxAge: 58,
    priority: 46,
    title: '50대 소도시 이주와 귀촌 로망',
    description:
      '복잡한 대도시 생활에 피로가 쌓여 공기가 맑고 물가가 저렴한 소도시로 옮겨 살면 어떨지 진지하게 고민해 봅니다.',
    choices: [
      {
        id: 'try_one_month_first',
        label: '덜컥 집을 사지 않고 한 달 살기로 먼저 현실을 체험해 보기',
        detail: '실패 없는 신중한 노후 설계입니다.',
        effect: {
          cashDeltaMan: -120,
          statsDelta: { literacy: 11, health: 6, happiness: 5, career: 2 },
          outcomeText: '병원 접근성과 겨울 난방비까지 직접 겪어 보며 현실적인 노후 기준을 세웠습니다.',
        },
      },
      {
        id: 'move_regional_lower_cost',
        label: '생활비가 저렴한 지방 거점 도시로 옮겨 여유 자금 늘리기',
        detail: '고정비를 줄여 은퇴 자금 수명을 크게 늘립니다.',
        effect: {
          setRegion: 'regional_metro',
          cashDeltaMan: -320,
          livingCostDeltaMan: -380,
          statsDelta: { literacy: 4, health: 7, happiness: 7, career: 1 },
          outcomeText: '병원과 문화 시설이 갖춰진 쾌적한 지방 도시로 옮겨 생활 여유가 크게 늘었습니다.',
        },
      },
      {
        id: 'stay_near_hospitals_city',
        label: '나이가 들수록 대형 병원과 대중교통이 중요하니 도시에 남기',
        detail: '실용적인 노후 인프라와 본업 기반을 지킵니다.',
        effect: {
          statsDelta: { career: 10, literacy: 2, health: 4, happiness: 2 },
          outcomeText: '로망보다 의료 접근성과 익숙한 일터, 이웃을 지키는 쪽이 현명하다고 판단했습니다.',
        },
      },
      {
        id: 'commit_rural_homestead',
        label: '도시를 떠나 소도시 텃밭 주택으로 내려가 자급 노후 꾸리기',
        detail: '정착 비용과 소득 감소를 감수하고 건강과 평온 중심의 귀촌 노후를 확정합니다.',
        effect: {
          setRegion: 'rural_town',
          cashDeltaMan: -850,
          incomeMultiplier: 0.92,
          livingCostDeltaMan: -420,
          statsDelta: { health: 8, happiness: 8, career: -3 },
          addFlags: ['rural_homestead'],
          milestoneTag: '소도시 귀촌 자급 노후 결정',
          outcomeText: '정착 비용과 줄어든 수입을 감수하고 소도시로 완전히 이주하며 맑은 공기와 여유를 손에 넣었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_55_child_wedding_help',
    category: 'life',
    minAge: 52,
    maxAge: 59,
    priority: 62,
    title: '성인이 된 자녀의 결혼 자금 지원',
    description: (state) =>
      state.flags.includes('married')
        ? '어느새 훌쩍 자란 자녀가 결혼 소식을 전해 왔습니다. 신혼집 보탬을 얼마나 해 줄지 부부가 마주 앉았습니다.'
        : '어느새 훌쩍 자란 자녀가 결혼 소식을 전해 왔습니다. 신혼집 보탬을 얼마나 해 줄지 가계부를 펼쳐 들고 고민합니다.',
    condition: (state) => state.flags.includes('has_child'),
    choices: [
      {
        id: 'give_clear_budget_keep_own',
        label: '내 노후 자금을 지키며 정해 둔 예산 한도에서 축하금 주기',
        detail: '축복과 노후 안정 사이 현명한 선을 지킵니다.',
        effect: (state) => {
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const gift = Math.min(2600, Math.max(400, Math.round(liquid * 0.14)));
          return {
            cashDeltaMan: -gift,
            statsDelta: { happiness: 10, literacy: 4, health: 7 },
            outcomeText: '아낌없이 축복하면서도 부모의 경제 자립선을 지켜 양쪽 모두 마음 편히 출발했습니다.',
          };
        },
      },
      {
        id: 'give_generous_home_help',
        label: '신혼집 보증금에 크게 보태 주며 든든히 밀어 주기',
        detail: '자산은 크게 줄지만 부모로서 벅찬 행복을 느낍니다.',
        effect: (state) => {
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const gift = Math.min(6000, Math.max(1800, Math.round(liquid * 0.36)));
          return {
            cashDeltaMan: -gift,
            statsDelta: { happiness: 17, health: 2, career: 1 },
            outcomeText: '큰돈을 보태 주었지만 환하게 웃는 아이를 보며 평생 일한 보람을 느꼈습니다.',
          };
        },
      },
      {
        id: 'teach_self_made_small_gift',
        label: '작은 축하금과 함께 내 투자 원칙 노트를 선물하기',
        detail: '노후 자산을 온전히 지키며 지혜를 전합니다.',
        effect: (state) => {
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const gift = Math.min(800, Math.max(200, Math.round(liquid * 0.05)));
          return {
            cashDeltaMan: -gift,
            statsDelta: { career: 10, happiness: 4, health: 6, literacy: 12 },
            outcomeText: '스스로 일구는 힘과 평생 쌓은 경제 감각을 물려주며 당당히 응원했습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'life_general_dental_appliance',
    category: 'life',
    minAge: 26,
    maxAge: 57,
    priority: 26,
    title: '예상 밖 치과 견적 350만 원과 가전 고장이 겹친 달',
    description:
      '치과 시술 견적과 오래된 냉장고 보일러 고장이 한 달에 겹쳐 나왔습니다. 목돈을 한 번에 쓸지, 지출 순서를 나눌지 정합니다.',
    choices: [
      {
        id: 'fix_health_first',
        label: '비상금을 꺼내 전문의 치료와 새 가전까지 한 번에 해결하기',
        detail: '목돈은 크게 나가지만 건강과 생활 편의를 한 번에 회복합니다.',
        effect: {
          cashDeltaMan: -460,
          statsDelta: { health: 9, happiness: 2 },
          outcomeText: '작은 병을 제때 고치고 가전까지 새로 들이니 생활이 한결 편해졌습니다.',
        },
      },
      {
        id: 'buy_refurb_save',
        label: '치료는 표준 진료로 받고 가전은 중고 제품으로 비용 줄이기',
        detail: '내구성 아쉬움은 있지만 목돈 지출을 절반 가까이 줄입니다.',
        effect: {
          cashDeltaMan: -240,
          livingCostDeltaMan: -100,
          statsDelta: { health: 5, literacy: 7, happiness: 4 },
          outcomeText: '쓸 곳엔 쓰고 아낄 곳엔 아끼는 실속 소비로 지출 충격을 줄였습니다.',
        },
      },
      {
        id: 'delay_dental_save',
        label: '급한 가전부터 고치고 치과 시술은 보너스 시기로 석 달 미루기',
        detail: '당장 현금과 업무 시간을 지키지만 치아 상태가 악화될 위험이 있습니다.',
        effect: {
          cashDeltaMan: -60,
          windfallCashMan: 260,
          statsDelta: { career: 10, literacy: 3, health: -3, happiness: -1 },
          outcomeText: '당장 지출과 시간을 줄였지만 씹을 때마다 신경이 쓰여 삶의 질이 떨어졌습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_inflation_grocery',
    category: 'life',
    minAge: 22,
    maxAge: 58,
    priority: 28,
    title: '외식과 장보기 월 110만 원, 시간과 식비 사이의 선택',
    description:
      '점심값과 장바구니 물가가 올라 한 달 식비가 눈에 띄게 불었습니다. 주말 시간을 써서 식비를 줄일지, 시간을 아껴 본업에 쓸지 고민합니다.',
    choices: [
      {
        id: 'cook_home_meal_prep',
        label: '주말 반나절을 장보기와 밑반찬 준비에 써서 식비 절반 줄이기',
        detail: '주말 휴식은 줄어들지만 생활비가 내려가고 건강이 올라갑니다.',
        effect: {
          livingCostDeltaMan: -240,
          statsDelta: { health: 7, happiness: 3, literacy: 2 },
          outcomeText: '직접 장을 봐서 요리하니 식비가 확 줄고 소화와 컨디션도 좋아졌습니다.',
        },
      },
      {
        id: 'keep_convenience_pay_more',
        label: '요리와 설거지 시간을 아껴 평일 퇴근 뒤 본업과 공부에 쏟기',
        detail: '식비 지출은 늘지만 저녁 시간과 업무 에너지를 지켜냅니다.',
        effect: {
          livingCostDeltaMan: 180,
          incomeDeltaMan: 260,
          statsDelta: { career: 8, happiness: 7, health: -1 },
          outcomeText: '저녁 시간과 업무 집중력은 지켰지만 매달 식비 명세서가 예전보다 한층 무거워졌습니다.',
        },
      },
      {
        id: 'use_card_benefits_budget',
        label: '점심과 저녁을 정기 식단으로 고정해 시간과 예산을 절충하기',
        detail: '직접 요리 부담을 줄이면서 지출 상한선을 맞춥니다.',
        effect: {
          livingCostDeltaMan: -180,
          statsDelta: { literacy: 8, happiness: 5, health: 3, career: 2 },
          outcomeText: '버리는 식재료만 없애도 한 달 식비가 눈에 띄게 가벼워졌습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_pet_adoption',
    category: 'life',
    minAge: 25,
    maxAge: 54,
    priority: 24,
    title: '반려동물 입양 고민',
    description:
      '퇴근 후 텅 빈 집을 반겨 줄 반려견이나 반려묘를 맞이하고 싶어졌습니다. 사료비와 향후 병원비도 함께 고려해야 합니다.',
    choices: [
      {
        id: 'adopt_with_pet_fund',
        label: '반려동물 전용 비상금 통장까지 함께 만들며 책임감 있게 입양하기',
        detail: '행복감이 크게 올라가고 준비된 소비를 합니다.',
        effect: {
          cashDeltaMan: -450,
          livingCostDeltaMan: 220,
          statsDelta: { happiness: 13, health: 4 },
          outcomeText: '매일 저녁 함께 산책하며 지친 마음을 위로받는 든든한 가족이 생겼습니다.',
        },
      },
      {
        id: 'volunteer_shelter_weekend',
        label: '경제적 시간적 부담을 생각해 주말 유기동물 봉사로 마음 채우기',
        detail: '고정비 부담 없이 따뜻한 보람을 느낍니다.',
        effect: {
          statsDelta: { happiness: 9, health: 6, literacy: 4 },
          outcomeText: '주말마다 동물들을 돌보며 큰 위로와 건강한 생활 리듬을 얻었습니다.',
        },
      },
      {
        id: 'pass_keep_light_life',
        label: '출장과 여행 자유를 위해 다음 기회로 미루기',
        detail: '가벼운 고정비를 유지합니다.',
        effect: {
          statsDelta: { career: 6, literacy: 5, happiness: 2 },
          outcomeText: '끝까지 책임질 여건이 더 확실할 때 결정하기로 마음을 정리했습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_book_club_network',
    category: 'life',
    minAge: 24,
    maxAge: 56,
    priority: 22,
    title: '주말 인문 경제 독서 모임 초대',
    description:
      '다양한 직업군의 사람들이 모여 한 달에 두 번 책을 읽고 생각을 나누는 모임에 초대받았습니다.',
    choices: [
      {
        id: 'join_econ_history_club',
        label: '꾸준히 참여해 다양한 업종 시야와 투자 감각 넓히기',
        detail: '금융감각과 행복이 함께 자랍니다.',
        effect: {
          statsDelta: { literacy: 7, career: 7, happiness: 4 },
          outcomeText: '다른 업계 사람들의 현장 이야기를 들으며 시장을 입체적으로 보게 되었습니다.',
        },
      },
      {
        id: 'read_alone_quietly',
        label: '모임 대신 혼자 도서관에서 조용히 책 읽으며 쉬기',
        detail: '에너지를 아끼며 내실을 다집니다.',
        effect: {
          statsDelta: { literacy: 9, health: 6, happiness: 4 },
          outcomeText: '누구 눈치도 보지 않고 차분히 생각을 정리하는 주말이 큰 휴식이 되었습니다.',
        },
      },
      {
        id: 'spend_weekend_family',
        label: '주말에는 온전히 가족과 가까운 지인 챙기기',
        detail: '행복감이 크게 올라갑니다.',
        effect: {
          statsDelta: { happiness: 8, health: 4 },
          outcomeText: '가까운 사람들과 나누는 따뜻한 식사가 가장 큰 힘이 되었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_year_end_donation',
    category: 'life',
    minAge: 28,
    maxAge: 58,
    priority: 36,
    title: '연말 나눔과 작은 기부',
    description:
      '한 해를 마무리하며 지역 아동센터나 장학 재단에 소액을 기부해 볼지 생각해 봅니다. 기부금 세액공제 혜택도 있습니다.',
    choices: [
      {
        id: 'donate_regular_small',
        label: '수입의 작은 비율을 정기 후원하며 세액공제와 보람 챙기기',
        detail: '행복감과 마음의 여유가 깊어집니다.',
        effect: {
          cashDeltaMan: -150,
          statsDelta: { happiness: 9, health: 3, literacy: 2 },
          outcomeText: '내가 가진 걸 조금 나눌 수 있다는 사실만으로도 이미 풍요로운 삶임을 느꼈습니다.',
        },
      },
      {
        id: 'volunteer_talent_time',
        label: '돈 대신 청소년 진로 멘토링 재능 기부에 참여하기',
        detail: '돈을 쓰지 않고도 큰 보람을 얻습니다.',
        effect: {
          statsDelta: { happiness: 9, career: 4, health: 2 },
          outcomeText: '어린 학생들에게 내 시행착오를 나누어 주며 스스로도 초심을 되찾았습니다.',
        },
      },
      {
        id: 'focus_own_savings_first',
        label: '아직 내 목표 달성이 먼저이니 계좌 저축에 집중하기',
        detail: '자산 축적 속도를 유지합니다.',
        effect: {
          windfallCashMan: 140,
          livingCostDeltaMan: -140,
          statsDelta: { literacy: 9, career: 6, health: 4, happiness: 4 },
          outcomeText: '먼저 내 기반을 탄탄하게 세운 뒤 나중에 더 크게 나누기로 마음먹었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_jeonse_scam_check',
    category: 'life',
    minAge: 23,
    maxAge: 45,
    priority: 52,
    title: '역세권 신축 전세, 시세보다 4000만 원 저렴한 조건',
    description:
      '직장에서 가깝고 상태도 좋은 신축 전세 매물이 주변 시세보다 4000만 원 낮게 나왔습니다. 오늘 안에 의사를 정하지 않으면 다음 손님에게 넘어간다고 합니다.',
    condition: (state) => state.housing !== 'owner',
    choices: [
      {
        id: 'check_registry_avoid_trap',
        label: '하루 말미를 요청해 등기부 근저당과 시세부터 따져 보기',
        detail: '좋은 매물을 놓칠 수 있지만 권리 관계를 먼저 확인합니다.',
        effect: {
          statsDelta: { literacy: 10, happiness: 4 },
          addFlags: ['scam_dodged', 'scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText: '등기부와 인근 실거래가를 확인해 선순위 채무가 많은 매물임을 알아채고 보증금을 지켰습니다.',
        },
      },
      {
        id: 'pay_more_safe_apt',
        label: (_state, market) =>
          market.year < 2014
            ? '보증금이 비싸도 근저당 없는 대단지 아파트 전세 고르기'
            : '보증금이 비싸도 보증보험 되는 대단지 아파트 전세 고르기',
        detail: '주거비와 출퇴근 부담은 늘지만 보증금 안전성이 높습니다.',
        effect: {
          cashDeltaMan: -300,
          setHousing: 'jeonse',
          statsDelta: { happiness: 6, health: 3, literacy: 5 },
          addFlags: ['jeonse_tenant'],
          incrementScamsDodged: 1,
          outcomeText: '비용이 조금 더 들더라도 권리 관계가 단순한 대단지 아파트로 계약을 마쳤습니다.',
        },
      },
      {
        id: 'rush_deposit_scam_hit',
        label: '조건이 좋아 오늘 안에 계약금을 걸고 집부터 선점하기',
        detail: '정상 매물이면 주거비를 크게 아끼지만 권리 문제 시 손실이 큽니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'life_general_jeonse_scam_check',
            choiceId: 'rush_deposit_scam_hit',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.3,
              state,
              literacyWeight: 0.6,
              minProb: 0.18,
              maxProb: 0.46,
            }),
            ctx,
            preview: {
              livingCostDeltaMan: -280,
              statsDelta: { happiness: 7, career: 4 },
            },
            success: {
              livingCostDeltaMan: -280,
              setHousing: 'jeonse',
              statsDelta: { happiness: 7, career: 4, literacy: 2 },
              addFlags: ['jeonse_tenant'],
              outcomeText: '다행히 임대인 사정으로 급하게 나온 정상 매물이라 보증금과 통근 시간을 크게 아꼈습니다.',
            },
            failure: {
              cashDeltaMan: -2600,
              statsDelta: { happiness: -11, health: -5, literacy: 4 },
              addFlags: ['scam_victim'],
              milestoneTag: market.year < 2022 ? '전세 보증금 손실' : '전세 사기 피해',
              outcomeText: '집이 경매로 넘어가며 피땀 흘려 모은 보증금 상당 부분을 돌려받지 못했습니다.',
            },
          }),
      },
    ],
  },
  {
    id: 'life_45_health_insurance_check',
    category: 'life',
    minAge: 38,
    maxAge: 56,
    priority: 32,
    title: (state, market) =>
      market.year < 2005
        ? `${formatDecadeSubBand(state.age)}, 고가 정밀검진과 암보험 추가 가입 갈림길`
        : `${formatDecadeSubBand(state.age)}, 정밀검진과 실손 특약 보강 갈림길`,
    description:
      '주변에서 하나둘 큰 병이나 수술 소식이 들려오는 나이가 되었습니다. 고가 정밀검진과 추가 보험에 비용을 쓸지, 현금 비상금으로 대비할지 정합니다.',
    choices: [
      {
        id: 'comprehensive_checkup',
        label: '정밀검진과 고액 보장 특약을 300만 원대로 보강하기',
        detail: '비용은 들지만 조기 발견과 의료비 방어망을 두껍게 만듭니다.',
        effect: {
          cashDeltaMan: -320,
          statsDelta: { health: 9, happiness: 3 },
          outcomeText: '작은 이상 신호를 일찍 발견해 약과 운동으로 가볍게 바로잡았습니다.',
        },
      },
      {
        id: 'medical_reserve_bucket',
        label: '추가 보험료 대신 기본 검진만 받고 차액을 의료 계좌로 굴리기',
        detail: '고정 보험료를 아껴 직접 의료 비상 자산을 쌓습니다.',
        effect: (_state, market) => ({
          livingCostDeltaMan: -140,
          statsDelta: { literacy: 9, health: 5, happiness: 4 },
          outcomeText:
            market.year < 2005
              ? '꼭 필요한 보장만 남기고 고정 보험료를 줄여 의료비 비상금을 대비했습니다.'
              : '꼭 필요한 실손만 남기고 고정 보험료를 줄여 의료비 비상금을 대비했습니다.',
        }),
      },
      {
        id: 'skip_checkup_busy',
        label: '승진 평가가 걸려 있어 정밀검진은 내년 봄으로 넘기고 일 챙기기',
        detail: '당장 성과와 보너스를 챙기지만 건강 점검이 뒤로 밀립니다.',
        effect: {
          windfallCashMan: 320,
          statsDelta: { career: 10, literacy: 3, health: -3, happiness: 0 },
          outcomeText: '바쁜 업무를 먼저 끝냈지만 나이가 들수록 정기 점검이 필수라는 걸 나중에 알았습니다.',
        },
      },
    ],
  },
  {
    id: 'life_51_national_pension_check',
    category: 'life',
    minAge: 48,
    maxAge: 58,
    minYear: 1994,
    priority: 50,
    title: '국민연금 예상 수령액 조회의 날',
    description:
      '국민연금 예상 수령액 조회로 65세 이후 매달 받을 연금액을 처음 확인해 보았습니다. 생각보다 적을 수도, 든든할 수도 있는 숫자입니다.',
    choices: [
      {
        id: 'fill_gap_with_private_pension',
        label: '부족한 월 생활비만큼 개인연금과 배당주로 메우는 계획 세우기',
        detail: '3층 연금 구조를 탄탄하게 완성합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 700,
            minBufferMan: 600,
            pensionDeltaMan: 260,
            statsDelta: { literacy: 11, happiness: 6, health: 3 },
            addFlags: ['pension_disciplined', 'dividend_builder'],
            successText: '막연하던 노후 불안이 구체적인 월 현금흐름 표로 바뀌니 마음이 가벼워졌습니다.',
          }),
      },
      {
        id: 'voluntary_extra_contribution',
        label: '납부 공백 기간을 추납해 국민연금 수령액을 최대한 높이기',
        detail: '물가 연동 종신 연금을 늘립니다.',
        effect: {
          cashDeltaMan: -600,
          pensionDeltaMan: 340,
          statsDelta: { literacy: 5, happiness: 6, health: 2 },
          addFlags: ['pension_disciplined'],
          outcomeText: '평생 물가에 맞춰 오르는 종신 연금의 가치를 알고 빠진 기간을 채웠습니다.',
        },
      },
      {
        id: 'work_longer_plan',
        label: '60세 이후에도 즐겁게 할 수 있는 가벼운 일자리를 미리 준비하기',
        detail: '건강과 현금흐름을 동시에 챙깁니다.',
        effect: {
          incomeDeltaMan: 320,
          statsDelta: { health: 1, happiness: 3, career: 8 },
          outcomeText: '은퇴 뒤에도 월 150만 원만 벌 수 있으면 자산 수명이 두 배로 늘어난다는 걸 알았습니다.',
        },
      },
    ],
  },
  {
    id: 'life_56_retirement_hobby_plan',
    category: 'life',
    minAge: 54,
    maxAge: 59,
    priority: 48,
    title: '은퇴 후 매일 아침을 채울 인생 2막 준비',
    description:
      '명함을 내려놓은 뒤 하루 24시간을 무엇으로 채울지 미리 그려 봅니다. 돈만큼 중요한 질문입니다.',
    choices: [
      {
        id: 'build_active_community',
        label: '운동 동호회와 지역 독서 모임에 미리 자리 잡기',
        detail: '건강과 행복한 노후 관계망을 얻습니다.',
        effect: {
          statsDelta: { health: 9, happiness: 8 },
          outcomeText: '직장 밖에서도 반갑게 인사할 이웃과 친구들이 생겨 은퇴가 기다려집니다.',
        },
      },
      {
        id: 'learn_second_craft',
        label: '목공 바리스타 글쓰기 등 오래 해 보고 싶던 취미 배우기',
        detail: '삶의 활력이 새로 살아납니다.',
        effect: {
          cashDeltaMan: -200,
          statsDelta: { career: 2, happiness: 11, health: 5 },
          outcomeText: '돈벌이와 무관하게 몰입할 수 있는 즐거움을 찾으며 눈빛이 다시 반짝입니다.',
        },
      },
      {
        id: 'organize_family_legacy',
        label: '가족과 자산 목록과 긴급 연락망을 투명하게 정리해 두기',
        detail: '책임감 있는 가장의 마무리입니다.',
        effect: {
          pensionDeltaMan: 160,
          livingCostDeltaMan: -140,
          statsDelta: { literacy: 11, happiness: 8, health: 5 },
          outcomeText: '계좌와 보험, 연금 내역을 한눈에 정리해 새는 비용을 막고 가족 모두의 안심을 만들었습니다.',
        },
      },
      {
        id: 'write_50yr_memoir_book',
        label: '50년 투자와 직장 경험을 책과 강연으로 정리해 남기기',
        detail: '살아온 기록을 책과 강의로 엮어 보람과 부수입을 함께 얻습니다.',
        effect: {
          windfallCashMan: 650,
          statsDelta: { career: 10, literacy: 6, happiness: 6 },
          addFlags: ['knowledge_author'],
          milestoneTag: '50년 투자 경험 저술',
          outcomeText: '직접 겪은 시장과 가계의 기록을 책으로 묶어 내며 은퇴 뒤에도 찾는 사람이 생겼습니다.',
        },
      },
    ],
  },
  {
    id: 'life_59_eve_of_retirement',
    category: 'life',
    minAge: 59,
    maxAge: 59,
    priority: 99,
    title: '쉰아홉, 예순을 앞둔 밤의 회고',
    description:
      '어린 시절부터 달려온 세월이 어느덧 예순을 하루 앞두고 있습니다. 내일 예순의 갈림길에서 은퇴 정산을 할지 두 번째 삶을 이어 갈지 생각에 잠깁니다.',
    choices: [
      {
        id: 'gratitude_family_feast',
        label: '함께 버텨 준 가족과 감사한 사람들에게 따뜻한 저녁 대접하기',
        detail: '행복한 기억으로 50년 여정을 닫습니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 300),
          statsDelta: { happiness: 14, health: 6 },
          milestoneTag: '60세 은퇴 완주',
          outcomeText: '흔들린 날도 많았지만 소중한 사람들과 웃으며 60세를 맞이합니다.',
        }),
      },
      {
        id: 'final_ledger_reflection',
        label: '50년 가계부와 투자 기록을 돌아보며 내 인생 원칙 정리하기',
        detail: '금융감각과 자부심이 가득 채워집니다.',
        effect: {
          statsDelta: { literacy: 8, happiness: 10 },
          milestoneTag: '60세 은퇴 완주',
          outcomeText: '작은 습관 하나하나가 모여 오늘의 나를 만들었음을 조용히 확인합니다.',
        },
      },
      {
        id: 'morning_walk_new_start',
        label: '일찍 일어나 동네 공원을 걸으며 건강한 60대 첫날 준비하기',
        detail: '건강과 평온함으로 새 장을 엽니다.',
        effect: {
          statsDelta: { health: 12, happiness: 10 },
          milestoneTag: '60세 은퇴 완주',
          outcomeText: '은퇴는 끝이 아니라 내 시간을 온전히 되찾는 새 출발임을 느끼며 걸어 나갑니다.',
        },
      },
      {
        id: 'seed_next_gen_angel',
        label: '은퇴 자산 일부를 떼어 후배나 청년 창업가 후원에 보태기',
        detail: '다음 세대의 도전에 자본과 경험을 나누며 50년을 닫습니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 500),
          statsDelta: { happiness: 10, career: 4, literacy: 5 },
          addFlags: ['angel_backer'],
          milestoneTag: '청년 창업가 후원 완주',
          outcomeText: '모아 둔 자산 일부를 후배 세대의 도전에 보태며 묵직한 보람으로 60세를 맞았습니다.',
        }),
      },
    ],
  },
  {
    id: 'life_general_sleep_routine',
    category: 'life',
    minAge: 22,
    maxAge: 57,
    priority: 28,
    title: (_state, market) =>
      market.year < 2011
        ? '늦은 밤 해외 시황 확인과 평일 출근 체력 사이의 충돌'
        : '미국장 개장 시간과 평일 출근 체력 사이의 충돌',
    description: (_state, market) =>
      market.year < 2011
        ? '실적 발표와 해외 증시 뉴스가 몰리는 주간마다 밤늦게까지 시황을 챙기다 출근 컨디션이 무거워졌습니다.'
        : '미국장 개장과 실적 발표가 밤늦게 몰리면서 실시간 대응과 다음 날 출근 체력 사이에서 갈림길에 섰습니다.',
    choices: [
      {
        id: 'phone_out_bedroom',
        label: '개별 매매 타이밍을 포기하고 밤 11시 취침으로 체력부터 지키기',
        detail: '단기 대응은 포기하지만 건강과 본업 컨디션이 눈에 띄게 좋아집니다.',
        effect: {
          statsDelta: { health: 8, happiness: 5, literacy: 1 },
          outcomeText: '실시간 호가창을 끊고 푹 자니 오히려 충동 매매가 사라지고 몸도 가벼워졌습니다.',
        },
      },
      {
        id: 'set_auto_order_only',
        label: '지정가와 자동 적립만 걸어 두고 주말에 한 번만 계좌 점검하기',
        detail: '일상 리듬을 지키며 규칙적인 투자만 이어 갑니다.',
        effect: {
          statsDelta: { literacy: 9, career: 3, health: 6, happiness: 4 },
          outcomeText: '자동화 시스템을 믿고 시세창을 닫자 삶의 여유가 되살아났습니다.',
        },
      },
      {
        id: 'watch_live_market_nightly',
        label: '실적 발표와 금리 결정 주간에는 밤 장을 직접 보며 대응하기',
        detail: '수면은 줄어들지만 급변 구간에서 매매 기회를 직접 노립니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 700);
          const winGain = Math.round(invest * 0.6);
          return rollDeterministicOutcome({
            state,
            eventId: 'life_general_sleep_routine',
            choiceId: 'watch_live_market_nightly',
            successProb: 0.34,
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { career: 6, literacy: 5, health: -4 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { literacy: 6, career: 6, health: -4, happiness: 2 },
              outcomeText:
                invest > 0
                  ? '실적 발표 직후 변동성을 잘 잡아 쏠쏠한 수익을 냈지만 수면 부족이 묵직하게 남았습니다.'
                  : '여유 투자금이 부족해 소액 관망에 그쳤고 수면 부족만 묵직하게 남았습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: Math.round(invest * 0.6),
              statsDelta: { health: -6, happiness: -3, literacy: 2 },
              outcomeText:
                invest > 0
                  ? '피곤한 눈으로 출근하는 날이 늘며 단기 매매 손실과 체력 저하를 함께 겪었습니다.'
                  : '여유 투자금이 없어 관망만 하며 밤잠을 설쳤습니다.',
            },
          });
        },
      },
    ],
  },
  {
    id: 'life_general_minimal_declutter',
    category: 'life',
    minAge: 24,
    maxAge: 58,
    priority: 28,
    title: '넓은 집 이사 욕심과 지금 집에서 저축률 높이기 사이',
    description:
      '집 안 살림이 불어나며 공간이 좁게 느껴집니다. 더 넓은 집으로 옮길 준비를 할지, 짐과 지출을 줄여 지금 집에서 저축률을 높일지 고민합니다.',
    choices: [
      {
        id: 'sell_unused_invest',
        label: '안 쓰는 물건을 정리해 지금 집에서 버티며 주거비 차액 투자하기',
        detail: '공간은 빠듯하지만 현금과 가벼운 소비 습관을 얻습니다.',
        effect: {
          windfallCashMan: 140,
          livingCostDeltaMan: -140,
          statsDelta: { literacy: 9, happiness: 6, health: 3 },
          outcomeText: '물건을 정리하고 나니 정말 필요한 것만 사는 미니멀 소비 감각이 생겼습니다.',
        },
      },
      {
        id: 'donate_clothes_refresh',
        label: '살림을 가볍게 비우고 남은 예산으로 집안 조명과 가구만 손보기',
        detail: '큰 이사 비용 없이 공간 만족도를 끌어올립니다.',
        effect: {
          statsDelta: { happiness: 8, health: 3 },
          outcomeText: '단정해진 집을 보며 이사하지 않고도 일상의 쾌적함을 되찾았습니다.',
        },
      },
      {
        id: 'keep_all_just_in_case',
        label: '아끼는 데 힘 빼기보다 작업 공간이 넉넉한 집으로 옮길 준비하기',
        detail: '주거비 부담은 늘 수 있지만 업무 집중력과 생활 여유를 키웁니다.',
        effect: {
          statsDelta: { career: 5, health: 6, happiness: 3 },
          outcomeText: '주말 오후를 느긋하게 쉬며 다음 주를 뛸 체력을 충전했습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_season_trip_parents',
    category: 'life',
    minAge: 26,
    maxAge: 55,
    priority: 28,
    title: '부모님과 함께하는 가을 단풍 여행',
    description:
      '점점 걸음이 느려지신 부모님과 오랜만에 1박 2일 국내 여행을 다녀올 기회가 생겼습니다.',
    choices: [
      {
        id: 'go_trip_parents_full',
        label: '일정을 비우고 부모님과 좋은 숙소에서 추억 남기기',
        detail: '돈으로 살 수 없는 가족의 행복이 쌓입니다.',
        effect: {
          cashDeltaMan: -380,
          statsDelta: { happiness: 10, health: 4 },
          outcomeText: '사진을 찍으며 환하게 웃으시는 부모님을 보며 이번 해 가장 잘한 지출이라 느꼈습니다.',
        },
      },
      {
        id: 'day_trip_nearby_park',
        label: '가까운 수목원으로 당일치기 나들이 다녀오기',
        detail: '부담 없이 따뜻한 시간을 보냅니다.',
        effect: {
          cashDeltaMan: -50,
          statsDelta: { happiness: 6, health: 6, literacy: 7 },
          outcomeText: '멀리 가지 않아도 함께 밥 먹고 걷는 것만으로 충분한 위로가 되었습니다.',
        },
      },
      {
        id: 'send_allowance_instead',
        label: '바빠서 여행은 못 가고 용돈만 송금해 드리기',
        detail: '시간은 아끼지만 마음에 작은 아쉬움이 남습니다.',
        effect: {
          cashDeltaMan: -100,
          windfallCashMan: 320,
          statsDelta: { career: 9, literacy: 4, happiness: 2, health: 1 },
          outcomeText: '마음은 전했지만 다음에는 꼭 시간을 내어 함께 걸어야겠다고 다짐했습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_suburb_commute_life',
    category: 'life',
    minAge: 28,
    maxAge: 52,
    priority: 42,
    title: '수도권 광역교통 개통과 동네 변화',
    description:
      '거주 중인 수도권 신도시에 새 전철 노선이 개통되며 출퇴근 시간이 줄어들고 동네 분위기가 한층 활기차졌습니다.',
    condition: (state) => state.currentRegion === 'metro_suburb',
    choices: [
      {
        id: 'use_saved_time_family',
        label: '줄어든 통근 시간을 가족 저녁 식사와 운동에 쓰기',
        detail: '건강과 행복이 함께 올라갑니다.',
        effect: {
          statsDelta: { health: 7, happiness: 9 },
          outcomeText: '저녁이 있는 삶이 돌아오며 오랫동안 수도권에서 버틴 보람이 느껴졌습니다.',
        },
      },
      {
        id: 'use_saved_time_invest',
        label: '아낀 하루 한 시간을 기업 분석과 커리어 공부에 투자하기',
        detail: '소득 역량과 금융감각이 올라갑니다.',
        effect: {
          incomeDeltaMan: 300,
          statsDelta: { career: 6, literacy: 6 },
          outcomeText: '새로 생긴 하루 한 시간이 매년 꾸준한 역량 격차로 쌓여 갑니다.',
        },
      },
      {
        id: 'enjoy_local_cafe_slow',
        label: '동네 공원과 도서관을 누비며 느긋하게 일상 즐기기',
        detail: '안정적인 행복을 누립니다.',
        effect: {
          statsDelta: { happiness: 7, health: 9, literacy: 3 },
          outcomeText: '익숙해진 동네에서 소박하지만 단단한 일상을 이어갑니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_annual_reflection',
    category: 'life',
    minAge: 21,
    maxAge: 58,
    priority: 26,
    title: '연말 상여금과 남은 연차 5일, 한 해의 마침표 선택',
    description:
      '연말 정산과 함께 남은 연차 5일, 소정의 상여금이 겹쳤습니다. 수당과 상여를 묶어 시드를 키울지, 직무 평가에 쏟을지, 통으로 쉴지 정합니다.',
    choices: [
      {
        id: 'focus_savings_next_year',
        label: '연차 수당까지 현금으로 받고 상여금 전액을 투자 시드로 묶기',
        detail: '피로는 남지만 고정비를 줄이고 내년 시드를 두껍게 만듭니다.',
        effect: {
          windfallCashMan: 220,
          cashDeltaMan: -220,
          usStockDeltaMan: 220,
          livingCostDeltaMan: -100,
          statsDelta: { literacy: 8, health: 4, happiness: 3 },
          outcomeText: '연말 지출을 절제하고 수당과 상여를 그대로 종잣돈 계좌에 보탰습니다.',
        },
      },
      {
        id: 'focus_career_next_year',
        label: '연말 평가 직전 밀린 과제를 끝내고 핵심 직무 이동부터 타진하기',
        detail: '휴식을 반납하는 대신 내년 연봉과 커리어 발판을 넓힙니다.',
        effect: {
          incomeDeltaMan: 340,
          statsDelta: { career: 8, literacy: 2, happiness: 4, health: 2 },
          outcomeText: '연말 마감 성과를 정리해 제시한 덕분에 내년 평가와 처우 논의에서 우위를 잡았습니다.',
        },
      },
      {
        id: 'focus_health_happiness',
        label: '연차 수당을 포기하고 닷새를 통으로 쉬며 가족과 여행 다녀오기',
        detail: '수당은 포기하지만 건강과 가족 만족을 깊게 채웁니다.',
        effect: {
          statsDelta: { health: 5, happiness: 4 },
          outcomeText: '수당 대신 온전한 휴식을 택해 다음 해를 뛸 체력과 마음의 여유를 채웠습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_annual_spring_reset',
    category: 'life',
    minAge: 21,
    maxAge: 58,
    priority: 26,
    title: '결혼식과 가정의 달 지출이 한꺼번에 몰린 5월',
    description:
      '청첩장과 가족 모임, 업계 경조사가 한 달에 몰리며 예산이 빠듯해졌습니다. 저축 원칙과 관계 비용 사이에서 기준을 잡습니다.',
    choices: [
      {
        id: 'spring_invest_check',
        label: '축의금과 선물 상한선을 정해 두고 매달 자동 적립액만은 지키기',
        detail: '다소 서먹해질 수 있지만 저축률과 가계 예산선을 지켜냅니다.',
        effect: {
          livingCostDeltaMan: -190,
          statsDelta: { literacy: 11, health: 4, happiness: 4 },
          outcomeText: '경조사 지출 한도를 정해 두니 큰 행사철에도 가계 적립 리듬이 무너지지 않았습니다.',
        },
      },
      {
        id: 'spring_health_walk',
        label: '비싼 선물 대신 양가와 지인을 직접 찾아가 식사와 산책 함께하기',
        detail: '주말 시간을 쓰는 대신 비용 부담을 낮추며 관계를 챙깁니다.',
        effect: {
          statsDelta: { health: 5, happiness: 5 },
          outcomeText: '봉투 금액보다 얼굴을 마주하고 함께 걷는 시간이 오히려 따뜻한 기억으로 남았습니다.',
        },
      },
      {
        id: 'spring_skill_read',
        label: '업계 선후배 경조사에 빠짐없이 얼굴을 비추며 평판과 인맥 챙기기',
        detail: '시간과 비용이 들지만 업계 네트워크와 신뢰가 넓어집니다.',
        effect: {
          cashDeltaMan: -140,
          incomeDeltaMan: 220,
          statsDelta: { career: 9, literacy: 4, health: -1, happiness: 3 },
          outcomeText: '바쁜 와중에도 자리를 챙긴 덕분에 뜻밖의 업계 정보와 협업 제안을 얻었습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_annual_autumn_plan',
    category: 'life',
    minAge: 21,
    maxAge: 58,
    priority: 26,
    title: '추석 연휴 앞둔 3분기 실적 마감과 귀성 일정 충돌',
    description:
      '명절 선물과 귀성 지출이 겹친 주간에 하반기 핵심 실적 보고 마감까지 닥쳤습니다. 비용과 성과, 휴식 중 어디에 무게를 둘지 정합니다.',
    choices: [
      {
        id: 'autumn_trim_waste',
        label: '명절 예산을 절반으로 줄이고 연휴에 가계 고정비부터 재정비하기',
        detail: '체면은 조금 내려놓지만 가계 현금흐름이 단단해집니다.',
        effect: {
          livingCostDeltaMan: -240,
          statsDelta: { literacy: 9, health: 5, happiness: 5 },
          outcomeText: '과한 명절 지출을 줄이고 고정비를 손본 덕분에 연말 통장이 한결 든든해졌습니다.',
        },
      },
      {
        id: 'autumn_career_focus',
        label: '연휴 전 이틀을 더 출근해 3분기 보고를 끝내고 성과급 노리기',
        detail: '연휴가 짧아지지만 연말 평가와 소득 역량이 올라갑니다.',
        effect: {
          incomeDeltaMan: 340,
          statsDelta: { career: 9, literacy: 2, happiness: 4, health: 2 },
          outcomeText: '연휴 직전 3분기 성과를 깔끔히 마무리한 덕분에 연말 협상에서 자신감이 생겼습니다.',
        },
      },
      {
        id: 'autumn_rest_picnic',
        label: '업무 연락을 내려놓고 연휴 내내 가족과 쉬며 하반기 체력 채우기',
        detail: '성과 욕심은 잠시 미루고 건강과 가족 시간을 챙깁니다.',
        effect: {
          cashDeltaMan: -140,
          statsDelta: { health: 6, happiness: 6 },
          outcomeText: '지치지 않고 끝까지 가기 위해 연휴만큼은 가족과 온전히 쉬며 체력을 채웠습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_annual_summer_break',
    category: 'life',
    minAge: 21,
    maxAge: 58,
    priority: 26,
    title: '성수기 숙박과 항공 요금 2배 급등, 여름휴가 예산 결정',
    description:
      '8월 휴가철 숙박과 항공 요금이 평소의 두 배 가까이 뛰었습니다. 비싼 값을 치르고 떠날지, 일정을 바꾸거나 자기계발에 쓸지 결정합니다.',
    choices: [
      {
        id: 'summer_rest_recharge',
        label: '성수기 요금을 감수하고 가족과 휴양지로 떠나 확실히 쉬고 오기',
        detail: '비용 부담은 크지만 건강과 가족 만족도가 크게 회복됩니다.',
        effect: {
          cashDeltaMan: -280,
          statsDelta: { health: 6, happiness: 6 },
          outcomeText: '비용은 조금 더 들었지만 온전히 쉰 덕분에 하반기를 버틸 에너지가 채워졌습니다.',
        },
      },
      {
        id: 'summer_staycation_invest',
        label: '성수기를 피해 비수기 연차로 미루고 아낀 휴가비를 계좌에 넣기',
        detail: '당장 여행은 미루지만 아낀 목돈을 장기 복리 계좌로 돌립니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 300,
            minBufferMan: 350,
            statsDelta: { literacy: 10, health: 4, happiness: 5 },
            successText: '성수기 바가지를 피해 일정을 옮기고 남긴 현금을 주식 계좌로 옮겼습니다.',
          }),
      },
      {
        id: 'summer_study_workshop',
        label: '휴가 이틀을 업계 세미나와 실무 과정에 써서 이직 카드 만들기',
        detail: '휴식 일부를 포기하는 대신 소득 역량과 인맥을 넓힙니다.',
        effect: {
          cashDeltaMan: -100,
          incomeDeltaMan: 240,
          statsDelta: { career: 9, literacy: 4, happiness: 3 },
          outcomeText: '현업 전문가들과 생각을 나누며 실무 감각과 연봉 협상 근거를 챙겼습니다.',
        },
      },
    ],
  },
  {
    id: 'life_general_annual_winter_warmth',
    category: 'life',
    minAge: 21,
    maxAge: 58,
    priority: 26,
    title: (_state, market) =>
      market.year < 2000
        ? '연말 결산과 내년 집안 목돈 예산 배분'
        : '연말 절세 한도 마감 D-14, 세액공제 납입과 현금 확보 사이',
    description: (_state, market) =>
      market.year < 2000
        ? '한 해 결산을 앞두고 세금우대 저축 한도를 마저 채울지, 겨울 비상금이나 내년 교육비에 우선 배정할지 정합니다.'
        : '연말 절세 계좌 납입 마감이 보름 앞으로 다가왔습니다. 비상금을 당겨 한도를 채울지, 현금 유동성이나 내년 직무 투자에 쓸지 결정합니다.',
    choices: [
      {
        id: 'winter_rebalance_calm',
        label: (_state, market) =>
          market.year < 2000
            ? '비상금을 일부 당겨서라도 세금우대 저축 한도를 끝까지 채우기'
            : '비상금을 일부 당겨서라도 절세 계좌 연간 한도를 끝까지 채우기',
        detail: '당장 현금은 빠듯해지지만 장기 세제 혜택과 저축 습관이 굳어집니다.',
        effect: {
          livingCostDeltaMan: -150,
          statsDelta: { literacy: 8, health: 4, happiness: 3 },
          outcomeText: '연말 마감 전 한도를 채워 넣고 다음 해 환급금 재투자 기반을 다졌습니다.',
        },
      },
      {
        id: 'winter_health_check',
        label: '추가 납입 대신 겨울 난방비와 병원비 비상금을 남기고 체력 챙기기',
        detail: '세제 혜택 일부는 놓치지만 겨울철 생활 안정과 건강을 지킵니다.',
        effect: {
          statsDelta: { health: 5, happiness: 5 },
          outcomeText: '무리하게 돈을 묶지 않고 비상금과 컨디션을 지켜 건강한 겨울을 보냈습니다.',
        },
      },
      {
        id: 'winter_career_prep',
        label: '내년 핵심 프로젝트와 직무 교육비를 우선 배정해 연봉 상승 노리기',
        detail: '당장 저축보다 소득 체급을 키우는 데 자원을 먼저 씁니다.',
        effect: {
          incomeDeltaMan: 320,
          statsDelta: { career: 8, literacy: 2, happiness: 3 },
          outcomeText: '내년 핵심 직무 역량에 먼저 투자한 덕분에 연봉 협상력이 한층 높아졌습니다.',
        },
      },
    ],
  },
];
