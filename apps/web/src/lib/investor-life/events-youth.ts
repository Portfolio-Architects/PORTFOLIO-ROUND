import { rollDeterministicOutcome } from './choice-helpers.js';
import type { LifeEventDefinition } from './types.js';

export const YOUTH_EVENTS: readonly LifeEventDefinition[] = [
  {
    id: 'youth_10_new_year_money',
    category: 'youth',
    minAge: 10,
    maxAge: 10,
    priority: 100,
    title: '열 살 설날 세뱃돈 봉투',
    description:
      '명절에 친척들에게 받은 세뱃돈이 제법 두둑하게 모였습니다. 부모님은 이번만큼은 네가 직접 써 보라며 봉투를 맡겼습니다.',
    choices: [
      {
        id: 'buy_first_stock',
        label: '부모님 계좌로 국내 대기업 주식 1주 사기',
        detail: '어린 나이에 주주가 되어 변동성을 처음 겪습니다.',
        effect: (_state, market, ctx) => {
          const isCrashYear =
            ctx?.forceOutcome === 'failure' ||
            (ctx?.forceOutcome !== 'success' && market.kospiPct <= -10);
          if (isCrashYear) {
            return {
              krStockDeltaMan: 25,
              statsDelta: { literacy: 6, career: 2, happiness: -1 },
              addFlags: ['childhood_shareholder'],
              addChildhoodHabit: '열 살 세뱃돈으로 첫 주식 1주를 매수했습니다',
              milestoneTag: '첫 주식 1주',
              outcomeText:
                '세뱃돈으로 대기업 주식 1주를 샀지만 첫해부터 증시가 크게 흔들리며 평가액이 줄어들었습니다.',
            };
          }
          return {
            krStockDeltaMan: 25,
            statsDelta: { literacy: 7, career: 2, happiness: 0 },
            addFlags: ['childhood_shareholder'],
            addChildhoodHabit: '열 살 세뱃돈으로 첫 주식 1주를 매수했습니다',
            milestoneTag: '첫 주식 1주',
            outcomeText:
              '세뱃돈으로 대기업 주식 1주를 샀습니다. 뉴스에 회사 이름이 나올 때마다 눈길이 갑니다.',
          };
        },
      },
      {
        id: 'open_savings_book',
        label: (_state, market) =>
          market.depositRatePct >= 8
            ? `연 ${Math.round(market.depositRatePct)}%대 은행 적금 통장에 넣어 두기`
            : '내 이름 은행 적금 통장에 넣어 종잣돈 모으기',
        detail: '통장 숫자가 늘어나는 재미를 먼저 배웁니다.',
        effect: (_state, market) => ({
          cashDeltaMan: 25,
          statsDelta: { literacy: 5, career: 3, happiness: 3, health: 2 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '열 살부터 세뱃돈을 통장에 모아 저축 습관을 들였습니다',
          outcomeText:
            market.depositRatePct >= 8
              ? '높은 이자가 붙는 본인 이름 적금 통장을 만들며 원금을 불리는 감각을 익혔습니다.'
              : '은행 창구에서 자기 이름 통장을 만들며 저축의 기본을 익혔습니다.',
        }),
      },
      {
        id: 'buy_game_console',
        label: (_state, market) =>
          market.year < 1995
            ? '배우고 싶던 영어 학원과 운동 장비에 쓰기'
            : '배우고 싶던 컴퓨터 학원과 운동 장비에 쓰기',
        detail: '금융자산 대신 어릴 때 실력과 체력에 먼저 투자합니다.',
        effect: (_state, market) => ({
          cashDeltaMan: 0,
          statsDelta: { career: 4, health: 4, happiness: 6, literacy: -1 },
          addChildhoodHabit:
            market.year < 1995
              ? '열 살 세뱃돈을 영어 공부와 운동 장비에 쓰며 실력과 체력을 먼저 키웠습니다'
              : '열 살 세뱃돈을 컴퓨터 공부와 운동 장비에 쓰며 실력과 체력을 먼저 키웠습니다',
          outcomeText:
            market.year < 1995
              ? '세뱃돈으로 영어 공부와 운동 장비를 챙기며 실력과 체력을 함께 키웠습니다.'
              : '세뱃돈으로 컴퓨터 학원과 운동 장비를 챙기며 실력과 체력을 함께 키웠습니다.',
        }),
      },
      {
        id: 'split_half_save_enjoy',
        label: '절반은 저축하고 절반은 가족 선물과 취미에 쓰기',
        detail: '저축 습관과 현재 즐거움 사이 균형을 잡습니다.',
        effect: {
          cashDeltaMan: 12,
          statsDelta: { literacy: 4, happiness: 6, health: 3, career: 1 },
          addChildhoodHabit: '열 살 세뱃돈을 저축과 소비로 절반씩 나누며 예산 감각을 익혔습니다',
          outcomeText: '세뱃돈 절반은 통장에 넣고 나머지는 가족과 나누며 돈 쓰는 균형을 배웠습니다.',
        },
      },
      {
        id: 'split_us_etf_genz',
        label: (_state, market) =>
          market.year < 2019
            ? '부모님과 함께 미국 기업 펀드 계좌 열기'
            : '부모님 계좌로 미국 주식 소수점 매수하기',
        detail: '1995년 이후 출생 세대 전용 선택지입니다.',
        unlockLabel: 'Z세대 해금',
        isSpecial: true,
        condition: (state) => state.profile.birthYear >= 1995,
        effect: (_state, market) => ({
          usStockDeltaMan: 25,
          statsDelta: { literacy: 8, career: 2, happiness: -1 },
          addFlags: ['us_stock_believer'],
          addChildhoodHabit:
            market.year < 2019
              ? '열 살에 미국 주식 펀드 계좌를 열어 글로벌 기업에 눈을 떴습니다'
              : '열 살에 미국 주식 소수점 계좌를 열어 글로벌 기업에 눈을 떴습니다',
          milestoneTag: '10대 미국주식 첫 매수',
          outcomeText:
            market.year < 2019
              ? '자주 쓰는 컴퓨터와 검색 회사의 주주가 되며 해외 시장에 흥미를 붙였습니다.'
              : '자주 쓰는 스마트폰과 검색 회사의 주주가 되며 해외 시장에 흥미를 붙였습니다.',
        }),
      },
    ],
  },
  {
    id: 'youth_11_first_stock_drop',
    category: 'youth',
    minAge: 11,
    maxAge: 12,
    priority: 90,
    title: '열한 살 첫 주가 하락 충격',
    description:
      '작년에 세뱃돈으로 사 둔 주식이 반년 만에 20% 넘게 빠졌습니다. 파란 숫자를 볼 때마다 속이 쓰립니다.',
    condition: (state) => state.flags.includes('childhood_shareholder'),
    choices: [
      {
        id: 'hold_and_check_company',
        label: '회사가 망한 건 아니니 그냥 두기',
        detail: '변동성을 견디는 첫 근육을 기릅니다.',
        effect: {
          statsDelta: { literacy: 8, happiness: 3, health: 2 },
          addChildhoodHabit: '어릴 때 20% 하락을 버텨 보며 파란 계좌에 덜 흔들리게 되었습니다',
          outcomeText: '주가가 내려도 회사 물건이 잘 팔리는 걸 보며 장기 보유 감각을 익혔습니다.',
        },
      },
      {
        id: 'add_allowance',
        label: '모아 둔 용돈으로 1주 더 사기',
        detail: '싸졌을 때 더 담는 경험을 일찍 해 봅니다.',
        effect: {
          cashDeltaMan: -15,
          krStockDeltaMan: 15,
          statsDelta: { literacy: 6, career: 3, happiness: -3, health: -2 },
          addFlags: ['crash_buyer'],
          outcomeText: '용돈을 보태 평균 단가를 낮췄습니다. 하락장이 꼭 나쁜 것만은 아니라는 감이 생겼습니다.',
        },
      },
      {
        id: 'sell_scared',
        label: '손실을 여기서 멈추고 예금 통장으로 옮기기',
        detail: '마음은 편해지지만 주식 공포가 남습니다.',
        effect: {
          cashDeltaMan: 22,
          krStockDeltaMan: -25,
          statsDelta: { happiness: 11, health: 8, career: 2, literacy: 0 },
          addFlags: ['safety_first'],
          removeFlags: ['childhood_shareholder'],
          outcomeText: '손실을 확정 짓고 예금으로 옮겼습니다. 당분간 주식 얘기는 듣기 싫어졌습니다.',
        },
      },
      {
        id: 'study_financial_report',
        label: '회사 제품과 뉴스를 찾아보며 주가 하락 이유 조사하기',
        detail: '주가 변동 뒤에 숨은 실적과 뉴스를 읽는 습관을 들입니다.',
        effect: {
          statsDelta: { literacy: 8, career: 5, happiness: 1 },
          addFlags: ['knowledge_author'],
          outcomeText: '공책에 주가가 내린 이유를 적어 보며 가격과 기업 실적을 구분하기 시작했습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_11_trend_temptation',
    category: 'youth',
    minAge: 11,
    maxAge: 13,
    priority: 55,
    title: '반 친구들 사이 유행하는 비싼 신발',
    description:
      '같은 반 친구들이 너도나도 새로 나온 한정판 운동화를 신고 다닙니다. 한 달 치 용돈을 몇 번 모아야 살 수 있는 가격입니다.',
    choices: [
      {
        id: 'write_allowance_ledger',
        label: '비슷한 기능의 반값 운동화를 사고 남는 돈 모으기',
        detail: '가격 대비 가치를 따지는 습관을 들입니다.',
        effect: {
          statsDelta: { literacy: 6, happiness: 1 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '초등학생 때 용돈기입장을 쓰며 충동 소비를 줄였습니다',
          outcomeText: '남들 눈치보다 내 통장 잔고를 먼저 보는 기준이 자리 잡았습니다.',
        },
      },
      {
        id: 'buy_trend_shoe',
        label: '모아 둔 용돈으로 친구들과 같은 한정판 운동화 신기',
        detail: '친구들과 어울리는 즐거움을 택합니다.',
        effect: {
          cashDeltaMan: -15,
          statsDelta: { happiness: 7, literacy: -2 },
          addFlags: ['impulse_spender'],
          outcomeText: '한 달 동안 기분 좋게 신었지만 다음 유행이 오자 금방 시들해졌습니다.',
        },
      },
      {
        id: 'earn_by_chores',
        label: '집안일 심부름으로 부족한 돈을 직접 벌기',
        detail: '노동과 소비의 교환 비율을 몸으로 체감합니다.',
        effect: {
          cashDeltaMan: 10,
          statsDelta: { career: 4, health: 2, happiness: 3 },
          outcomeText: '직접 땀 흘려 번 돈은 쉽게 쓰기 아깝다는 걸 일찍 깨달았습니다.',
        },
      },
      {
        id: 'group_buy_discount',
        label: '친구들과 공동 구매로 묶음 할인받아 저렴하게 맞추기',
        detail: '사교적 기질일 때 열리는 협상과 관계 균형 선택지입니다.',
        unlockLabel: '사교성 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'social',
        effect: {
          cashDeltaMan: -6,
          statsDelta: { happiness: 6, literacy: 4, career: 2 },
          outcomeText: '친구들과 함께 가격을 흥정해 절반 가까이 아끼면서도 관계를 챙겼습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_12_gangnam_academy',
    category: 'youth',
    minAge: 12,
    maxAge: 13,
    priority: 92,
    title: '강남 학원가 선행 학습 경쟁',
    description:
      '초등 고학년이 되자 주변 친구들이 밤늦게까지 수학 영어 선행 학원을 돌기 시작합니다. 학부모 모임에서도 비교 이야기가 끊이지 않습니다.',
    condition: (state) => state.currentRegion === 'seoul_gangnam',
    choices: [
      {
        id: 'join_intense_academy',
        label: '상위권 선행반에 들어가 정면 승부하기',
        detail: '학습 역량이 크게 오르지만 피로와 압박이 쌓입니다.',
        effect: {
          statsDelta: { career: 11, health: -6, happiness: -5 },
          addFlags: ['gangnam_pressure'],
          addChildhoodHabit: '강남 학원가에서 치열한 경쟁을 버티며 높은 학습 역량을 쌓았습니다',
          outcomeText: '성적은 최상위권에 올랐지만 쉬는 날에도 마음 편히 놀기 어려워졌습니다.',
        },
      },
      {
        id: 'balanced_study_sport',
        label: '핵심 과목만 챙기고 운동 시간 지키기',
        detail: '비교 게임에 휩쓸리지 않고 자기 리듬을 지킵니다.',
        effect: {
          statsDelta: { career: 5, health: 6, happiness: 6 },
          outcomeText: '주변 속도에 쫓기지 않고 체력과 집중력을 함께 챙겼습니다.',
        },
      },
      {
        id: 'read_econ_books',
        label: '학원 대신 도서관에서 경제와 역사 책 읽기',
        detail: '교과서 밖 세상을 일찍 이해합니다.',
        effect: {
          statsDelta: { literacy: 9, happiness: 5, career: 3 },
          outcomeText: '입시 문제집 대신 세상 돌아가는 원리를 읽으며 자기만의 관점을 키웠습니다.',
        },
      },
      {
        id: 'dawn_workout_and_study',
        label: '새벽 운동과 학원 수업을 병행해 체력으로 밀어붙이기',
        detail: '강한 체력 기질일 때 열리는 병행 선택지입니다.',
        unlockLabel: '체력 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'stamina',
        effect: {
          statsDelta: { career: 8, health: 4, happiness: 2 },
          outcomeText: '남들보다 탄탄한 체력 덕분에 학업과 운동을 함께 끌고 갔습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_12_rural_gap',
    category: 'youth',
    minAge: 12,
    maxAge: 14,
    priority: 82,
    title: '지방 학교의 조용한 오후와 정보 격차',
    description: (_state, market) =>
      market.year < 2012
        ? '대도시 친구들은 방학마다 영어 캠프나 경시대회 학원에 간다는데, 우리 동네에는 변변한 전문 학원도 많지 않습니다.'
        : '대도시 친구들은 방학마다 코딩이나 경제 캠프에 간다는데, 우리 동네에는 변변한 전문 학원도 많지 않습니다.',
    condition: (state) =>
      state.currentRegion === 'rural_town' || state.currentRegion === 'regional_metro',
    choices: [
      {
        id: 'self_study_online',
        label: '공공 도서관과 독학 자료로 스스로 파고들기',
        detail: '스스로 길을 찾는 자기주도 역량이 강해집니다.',
        effect: {
          statsDelta: { career: 8, literacy: 6, health: -1 },
          addChildhoodHabit: '학원 대신 도서관 독학으로 스스로 공부하는 힘을 길렀습니다',
          outcomeText: '환경 탓을 하지 않고 직접 찾아 공부하는 습관이 큰 자산이 되었습니다.',
        },
      },
      {
        id: 'enjoy_hometown_nature',
        label: '동네 친구들과 뛰어놀며 체력과 인맥 쌓기',
        detail: '행복감과 건강이 탄탄해집니다.',
        effect: {
          statsDelta: { health: 9, happiness: 9, career: 1 },
          outcomeText: '학업 스트레스가 적은 환경에서 건강한 몸과 든든한 고향 친구들을 얻었습니다.',
        },
      },
      {
        id: 'help_family_store',
        label: '방학마다 집안일과 동네 일손 거들기',
        detail: '돈이 어떻게 돌고 남는지 현장에서 배웁니다.',
        effect: {
          cashDeltaMan: 15,
          statsDelta: { literacy: 5, career: 5, health: 2 },
          outcomeText: '장사 원가와 손님 응대를 가까이서 보며 실물 경제 감각이 트였습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_13_family_finance_wake',
    category: 'youth',
    minAge: 13,
    maxAge: 15,
    priority: 85,
    title: '집안 형편을 처음 실감한 저녁',
    description:
      '거실에서 부모님이 공과금과 대출 이자 이야기를 나누는 소리를 우연히 들었습니다. 남들처럼 당연하게 누릴 수 없는 것들이 있다는 걸 알게 됩니다.',
    condition: (state) =>
      state.profile.birthTier === 'lower' || state.profile.birthTier === 'bottom10',
    choices: [
      {
        id: 'cut_spending_focus_study',
        label: '용돈을 아끼고 장학금을 목표로 공부하기',
        detail: '강한 독립심과 소득 역량의 씨앗을 심습니다.',
        effect: {
          statsDelta: { career: 5, literacy: 4, happiness: -3, health: -2 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '중학생 때 집안 사정을 이해하고 스스로 자립할 목표를 세웠습니다',
          outcomeText: '내 힘으로 일어서겠다는 다짐이 공부와 저축의 원동력이 되었습니다.',
        },
      },
      {
        id: 'learn_money_skills',
        label: '도서관에서 금융과 세금 기초 책부터 읽기',
        detail: '돈의 규칙을 모르면 손해 본다는 걸 일찍 배웁니다.',
        effect: {
          statsDelta: { literacy: 6, career: 2, happiness: 1 },
          addFlags: ['scam_cautious'],
          outcomeText: '이자와 복리 구조를 일찍 이해하며 대출과 사기를 경계하는 눈을 갖게 되었습니다.',
        },
      },
      {
        id: 'hide_feelings_spend',
        label: '또래 모임과 동아리 활동은 그대로 이어 가며 관계 지키기',
        detail: '잠시 자존심은 지키지만 소비 습관이 흔들립니다.',
        effect: {
          cashDeltaMan: -20,
          statsDelta: { happiness: 6, health: 3, literacy: -3 },
          addFlags: ['impulse_spender'],
          outcomeText: '없는 형편을 감추려다 지갑이 늘 비어 있는 패턴이 생겼습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_13_wealthy_allowance',
    category: 'youth',
    minAge: 13,
    maxAge: 15,
    priority: 85,
    title: (_state, market) =>
      market.year < 2005 ? '넉넉한 집안의 두둑한 용돈 통장' : '넉넉한 집안의 두둑한 용돈 카드',
    description: (_state, market) =>
      market.year < 2005
        ? '부모님이 두둑한 용돈 통장을 건네며 필요한 책이나 학용품은 부족함 없이 쓰라고 합니다. 또래보다 훨씬 넉넉한 액수입니다.'
        : '부모님이 체크카드를 건네며 필요한 책이나 학용품은 부족함 없이 쓰라고 합니다. 또래보다 훨씬 넉넉한 한도입니다.',
    condition: (state) =>
      state.profile.birthTier === 'top5' || state.profile.birthTier === 'upper',
    choices: [
      {
        id: 'invest_half_allowance',
        label: '남는 용돈 절반을 매달 적립식 계좌로 옮기기',
        detail: '유리한 출발선을 복리 습관으로 연결합니다.',
        effect: {
          cashDeltaMan: -20,
          usStockDeltaMan: 20,
          statsDelta: { literacy: 8, career: 3 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '넉넉한 용돈을 다 쓰지 않고 절반을 매달 모아 복리를 시작했습니다',
          outcomeText: '출발선이 좋아도 습관이 따라야 지킬 수 있다는 걸 일찍 몸에 익혔습니다.',
        },
      },
      {
        id: 'spend_freely_friends',
        label: '친구들에게 자주 쏘며 넉넉하게 쓰기',
        detail: '인맥과 즐거움은 크지만 생활비 눈높이가 올라갑니다.',
        effect: {
          cashDeltaMan: -30,
          livingCostDeltaMan: 150,
          statsDelta: { happiness: 8, literacy: -5 },
          addFlags: ['impulse_spender'],
          outcomeText: '주변에 사람은 많았지만 돈의 귀함을 체감할 기회는 줄었습니다.',
        },
      },
      {
        id: 'invest_in_tutoring',
        label: (_state, market) =>
          market.year < 1995
            ? '외국어와 수학 경시 과외에 집중 투자하기'
            : '외국어와 프로그래밍 과외에 집중 투자하기',
        detail: '미래 소득 역량을 크게 끌어올립니다.',
        effect: {
          statsDelta: { career: 10, literacy: 4, health: -2 },
          outcomeText: '좋은 교육 자원을 실력으로 바꾸며 또래보다 한발 앞서 나갔습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_13_middle_school_start',
    category: 'youth',
    minAge: 13,
    maxAge: 14,
    priority: 50,
    title: '중학교 입학과 첫 자율 시간',
    description:
      '하교 시간이 빨라진 날 방과 후 시간을 어떻게 쓸지 스스로 정할 수 있게 되었습니다.',
    choices: [
      {
        id: 'coding_math_club',
        label: (_state, market) =>
          market.year < 1998
            ? '수학 과학 탐구 동아리에서 문제 풀기'
            : market.year < 2013
              ? '수학 컴퓨터 동아리에서 문제 풀기'
              : '수학 코딩 동아리에서 문제 풀기',
        detail: '논리력과 소득 역량 기반이 단단해집니다.',
        effect: {
          statsDelta: { career: 7, literacy: 5, health: -1 },
          outcomeText: '문제를 구조화해서 푸는 재미를 붙이며 성적도 함께 올랐습니다.',
        },
      },
      {
        id: 'sports_club',
        label: '축구 농구 동아리에서 매일 땀 흘리기',
        detail: '평생 버틸 체력과 밝은 성격을 얻습니다.',
        effect: {
          statsDelta: { health: 9, happiness: 4, career: -1 },
          outcomeText: '체력이 좋아지니 밤늦게까지 공부해도 쉽게 지치지 않았습니다.',
        },
      },
      {
        id: 'pc_room_daily',
        label: (_state, market) =>
          market.year < 1998
            ? '방과 후 친구들과 만화방과 동네에서 어울려 놀기'
            : '방과 후 친구들과 PC방에서 어울리며 스트레스 풀기',
        detail: '스트레스는 풀리지만 용돈과 시간이 빠르게 녹습니다.',
        effect: {
          cashDeltaMan: -10,
          statsDelta: { happiness: 12, health: -1, career: -2 },
          outcomeText: '친구들과 잊지 못할 추억을 쌓았지만 시험 기간마다 진땀을 뺐습니다.',
        },
      },
      {
        id: 'curious_library_clippings',
        label: '도서관에서 과학 잡지와 신문 스크랩으로 호기심 채우기',
        detail: '호기심 기질일 때 열리는 자기주도 탐구 선택지입니다.',
        unlockLabel: '호기심 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'curious',
        effect: {
          statsDelta: { literacy: 6, career: 5, happiness: 3 },
          outcomeText: '관심 가는 기술과 산업 기사를 모으다 보니 스스로 질문을 던지는 힘이 자랐습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_14_resell_hustle',
    category: 'youth',
    minAge: 14,
    maxAge: 16,
    priority: 72,
    title: (_state, market) =>
      market.year < 2010 ? '헌책방과 벼룩시장 참고서 거래 도전' : '중고거래와 한정판 리셀 도전',
    description: (_state, market) =>
      market.year < 2010
        ? '인기 있는 참고서나 수집품이 동네 헌책방과 학교 장터에서 웃돈을 받고 거래되는 걸 발견했습니다. 시세 차익이 눈에 보입니다.'
        : '인기 있는 참고서나 한정판 굿즈가 중고 장터에서 웃돈을 받고 거래되는 걸 발견했습니다. 시세 차익이 눈에 보입니다.',
    choices: [
      {
        id: 'start_resell_trade',
        label: (_state, market) =>
          market.year < 2010
            ? '시세를 조사해 소액 중고 거래를 해 보기'
            : '시세를 조사해 소액 중고 리셀을 해 보기',
        detail: '수요와 공급, 마진 계산을 몸으로 배웁니다.',
        effect: (_state, market) => ({
          cashDeltaMan: 25,
          statsDelta: { literacy: 6, career: 5, happiness: 1 },
          addFlags: ['resell_hustler'],
          addChildhoodHabit:
            market.year < 2010
              ? '중학생 때 참고서와 물품 중고 거래로 시세 차익 원리를 익혔습니다'
              : '중학생 때 중고거래 리셀로 시세 차익과 거래 원리를 익혔습니다',
          outcomeText: '직접 물건을 사고팔며 가격 결정 원리와 협상 감각을 익혔습니다.',
        }),
      },
      {
        id: 'avoid_scam_study',
        label: '사기 거래 후기를 읽고 안전한 직거래 원칙만 익히기',
        detail: '훗날 투자 사기를 거르는 감각으로 이어집니다.',
        effect: {
          statsDelta: { literacy: 7, health: 2, happiness: 2 },
          addFlags: ['scam_cautious'],
          outcomeText: '선입금 사기 수법을 보며 지나치게 싼 가격에는 이유가 있다는 걸 배웠습니다.',
        },
      },
      {
        id: 'ignore_focus_school',
        label: '잡일 대신 학교 시험 준비에 집중하기',
        detail: '내신과 진학 기반을 안정적으로 다집니다.',
        effect: {
          statsDelta: { career: 8, health: 3 },
          outcomeText: '장사 대신 본업인 학업에 집중해 상위권 성적을 유지했습니다.',
        },
      },
      {
        id: 'bulk_flip_number_sense',
        label: '거래량 데이터를 정리해 인기 품목만 골라 거래하기',
        detail: '숫자에 밝은 기질이나 높은 금융감각 전용 선택지입니다.',
        unlockLabel: '숫자 감각 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'number_sense' || state.stats.literacy >= 52,
        effect: (_state, market) => ({
          cashDeltaMan: 45,
          statsDelta: { literacy: 9, career: 6, health: -3, happiness: -2 },
          addFlags: ['resell_hustler', 'scam_cautious'],
          addChildhoodHabit: '10대 시절 시세 데이터를 기록해 중고거래로 첫 종잣돈을 벌었습니다',
          outcomeText:
            market.year < 1998
              ? '공책에 거래가를 꼼꼼히 기록하며 10대 나이에 첫 종잣돈을 직접 벌었습니다.'
              : '엑셀에 거래가를 기록하며 10대 나이에 첫 종잣돈을 직접 벌었습니다.',
        }),
      },
    ],
  },
  {
    id: 'youth_14_imf_parents_shock',
    category: 'youth',
    minAge: 10,
    maxAge: 19,
    priority: 95,
    title: '외환위기 한파가 집 안으로 들어온 겨울',
    description:
      '텔레비전마다 금 모으기 운동과 대기업 부도 소식이 쏟아집니다. 동네 상가에도 임대 문의가 붙고 집 안 분위기가 무겁습니다.',
    condition: (_state, market) => market.year >= 1997 && market.year <= 1999,
    choices: [
      {
        id: 'save_every_won',
        label: '용돈을 줄이고 비상금의 중요성을 마음에 새기기',
        detail: '위기 때 현금이 얼마나 귀한지 일찍 체감합니다.',
        effect: {
          statsDelta: { literacy: 10, happiness: -2 },
          addFlags: ['scam_cautious', 'allowance_ledger'],
          addChildhoodHabit: '청소년기에 외환위기를 겪으며 비상금과 부채 관리의 무서움을 배웠습니다',
          outcomeText: '빚이 얼마나 빠르게 가정을 흔드는지 눈으로 보고 신중한 투자관을 갖게 되었습니다.',
        },
      },
      {
        id: 'study_harder_stability',
        label: '흔들리지 않는 전문 역량을 키우기로 결심하기',
        detail: '소득 역량에 대한 의지가 강해집니다.',
        effect: {
          statsDelta: { career: 10, health: -2 },
          outcomeText: '회사 간판보다 내 실력이 안전망이라는 생각으로 책상 앞에 앉았습니다.',
        },
      },
      {
        id: 'support_family_mood',
        label: '가족 곁을 지키며 밝은 분위기 만들기',
        detail: '어려운 시기를 가족 유대로 버텨냅니다.',
        effect: {
          statsDelta: { happiness: 8, health: 4 },
          outcomeText: '힘든 해였지만 가족과 더 단단해지며 회복 탄력성을 얻었습니다.',
        },
      },
      {
        id: 'help_part_time_errands',
        label: '동네 심부름과 절약 가계부로 집안 생활비 보태기',
        detail: '위기 때 지출을 줄이고 현금을 만드는 감각을 몸으로 익힙니다.',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 6, career: 6, happiness: 2, health: -2 },
          addFlags: ['debt_rebuilder'],
          outcomeText: '작은 돈이라도 직접 아끼고 보태며 위기를 넘기는 생활력을 길렀습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_14_gfc_family_tight',
    category: 'youth',
    minAge: 10,
    maxAge: 19,
    priority: 94,
    title: '금융위기 뉴스와 펀드 반토막 이야기',
    description:
      '2008년 가을, 어른들이 모이면 적립식 펀드와 환율 급등 이야기로 한숨을 쉽니다. 뉴스 화면에 연일 파란 화살표가 뜹니다.',
    condition: (_state, market) => market.year >= 2008 && market.year <= 2009,
    choices: [
      {
        id: 'ask_why_crash_happens',
        label: '금융위기가 왜 생겼는지 신문 스크랩하기',
        detail: '거시경제와 환율 흐름에 눈이 트입니다.',
        effect: {
          statsDelta: { literacy: 10, career: 4 },
          addChildhoodHabit: '금융위기 뉴스를 스크랩하며 환율과 경기 순환을 익혔습니다',
          outcomeText: '달러 환율이 오르면 해외 자산이 방어된다는 사실을 어릴 때 알게 되었습니다.',
        },
      },
      {
        id: 'fear_stock_market',
        label: '원금이 줄지 않는 은행 예적금 구조부터 배우기',
        detail: '안전 지향 성향이 강해집니다.',
        effect: {
          statsDelta: { happiness: 2, literacy: -1 },
          addFlags: ['safety_first'],
          outcomeText: '원금을 잃지 않는 게 최고라는 생각이 깊이 자리 잡았습니다.',
        },
      },
      {
        id: 'focus_on_grades',
        label: '경제 뉴스는 접고 학교 공부에 몰두하기',
        detail: '진학 준비를 차분히 이어갑니다.',
        effect: {
          statsDelta: { career: 6, health: 1 },
          outcomeText: '바깥 소음에 흔들리지 않고 당장 맡은 학업을 챙겼습니다.',
        },
      },
      {
        id: 'compare_fx_and_gold',
        label: '달러와 금 시세가 같이 오르는 이유를 정리해 보기',
        detail: '위기 때 서로 반대로 움직이는 자산 조합의 원리를 일찍 배웁니다.',
        effect: {
          statsDelta: { literacy: 8, career: 3, happiness: 2 },
          addFlags: ['all_weather_builder'],
          outcomeText: '주식이 빠질 때 환율과 금이 방패가 된다는 자산 분산 원리에 눈을 떴습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_14_covid_online_class',
    category: 'youth',
    minAge: 10,
    maxAge: 19,
    priority: 94,
    title: '비대면 수업과 전국을 덮친 동학개미 열풍',
    description:
      '학교 대신 집에서 원격 수업을 듣는 날이 늘어났습니다. 유튜브와 커뮤니티마다 주식과 코인 수익 인증이 넘쳐납니다.',
    condition: (_state, market) => market.year >= 2020 && market.year <= 2021,
    choices: [
      {
        id: 'study_index_etf',
        label: '시장 지수 ETF와 복리 수익 구조 공부하기',
        detail: '소음과 기본기를 구분하는 눈이 생깁니다.',
        effect: (state) => {
          const move = Math.min(state.cashMan, 15);
          return {
            cashDeltaMan: -move,
            usStockDeltaMan: move,
            statsDelta: { literacy: 10, career: 3 },
            addFlags: ['us_stock_believer', 'scam_cautious'],
            addChildhoodHabit: '코로나 유동성 장세에서 단타 대신 지수 투자의 원리를 익혔습니다',
            outcomeText: '급등 테마주 대신 미국 지수 적립식의 구조를 이해하고 소액을 옮겨 담았습니다.',
          };
        },
      },
      {
        id: 'build_digital_skill',
        label: '집에 있는 시간에 코딩과 영상 편집 익히기',
        detail: '미래 소득 역량이 빠르게 올라갑니다.',
        effect: {
          statsDelta: { career: 10, health: -2, happiness: 2 },
          outcomeText: '비대면 기간을 기술 습득 시간으로 쓰며 남다른 포트폴리오를 만들었습니다.',
        },
      },
      {
        id: 'scroll_shorts_all_day',
        label: '남는 시간에 집에서 운동하고 밀린 수면 보충하기',
        detail: '편안하게 쉬며 체력과 스트레스를 챙기지만 공부 집중력이 느슨해집니다.',
        effect: {
          statsDelta: { happiness: 11, health: 4, career: -2, literacy: -1 },
          outcomeText: '비대면 기간 동안 푹 쉬며 체력을 끌어올렸지만 공부 리듬은 다소 느슨해졌습니다.',
        },
      },
      {
        id: 'start_small_blog_notes',
        label: '공부한 경제와 기술 내용을 블로그와 노트로 정리하기',
        detail: '기록하는 습관이 훗날 콘텐츠와 분석 역량으로 이어집니다.',
        effect: {
          statsDelta: { literacy: 7, career: 7, happiness: 2 },
          addFlags: ['knowledge_author'],
          outcomeText: '배운 내용을 자기 말로 정리해 올리며 읽고 쓰는 실력이 빠르게 늘었습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_15_high_school_track',
    category: 'youth',
    minAge: 15,
    maxAge: 15,
    priority: 98,
    title: '열다섯 고등학교 진로 갈림길',
    description:
      '중학교 졸업을 앞두고 어떤 고등학교로 진학할지 원서를 써야 합니다. 이 선택이 20대 초 출발 속도를 바꿉니다.',
    choices: [
      {
        id: 'general_high_school',
        label: '일반 인문계 고등학교에서 균형 있게 준비하기',
        detail: '무난하게 대학 진학과 다양한 진로를 열어 둡니다.',
        effect: {
          statsDelta: { career: 5, happiness: 4, health: 2 },
          outcomeText: '가까운 인문계고에 진학해 성적과 일상의 균형을 맞추기로 했습니다.',
        },
      },
      {
        id: 'special_purpose_high',
        label: (_state, market) =>
          market.year < 2010
            ? '과학고 외국어고 등 특수목적고에 도전해 경쟁하기'
            : '특목고 자사고에 도전해 상위권 경쟁하기',
        detail: '소득 역량 잠재력이 크게 열리지만 건강 소모가 큽니다.',
        effect: (_state, market) => ({
          statsDelta: { career: 11, literacy: 4, health: -6, happiness: -3 },
          addChildhoodHabit:
            market.year < 2010
              ? '특수목적고에서 높은 목표를 향해 치열하게 준비했습니다'
              : '특목 자사고에서 높은 목표를 향해 치열하게 준비했습니다',
          milestoneTag: market.year < 2010 ? '특수목적고 진학' : '특목 자사고 진학',
          outcomeText: '치열한 면학 분위기 속에서 높은 목표 의식과 인맥을 얻었습니다.',
        }),
      },
      {
        id: 'vocational_high',
        label: (_state, market) =>
          market.year < 2010
            ? '실업계 고등학교로 진학해 실무 기술 익히기'
            : '특성화고 마이스터고로 진학해 실무 기술 익히기',
        detail: '대학 학자금 부담 없이 이른 나이에 소득을 시작할 수 있습니다.',
        effect: (_state, market) => ({
          statsDelta: { career: 7, literacy: 5, health: 3 },
          addFlags: ['vocational_early_start'],
          addChildhoodHabit:
            market.year < 2010
              ? '실업계고에서 현장 기술을 익혀 또래보다 일찍 소득을 준비했습니다'
              : '특성화고에서 현장 기술을 익혀 또래보다 일찍 소득을 준비했습니다',
          milestoneTag: '실무 기술 트랙 선택',
          outcomeText: '자격증과 실무 기술을 먼저 쌓으며 남보다 빠른 경제 자립을 준비했습니다.',
        }),
      },
      {
        id: 'arts_sports_creative_track',
        label: '디자인 방송 체육 등 예체능 실기 진로에 도전하기',
        detail: '입시 줄 세우기 대신 개성과 전문 실기로 독립 진로를 엽니다.',
        effect: {
          statsDelta: { happiness: 9, health: 6, career: 4, literacy: 1 },
          addFlags: ['freelance_veteran'],
          outcomeText: '남들과 다른 실기 분야에 뛰어들어 개성 있는 경력의 첫걸음을 뗐습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_16_econ_club',
    category: 'youth',
    minAge: 15,
    maxAge: 17,
    priority: 74,
    title: '고등학교 동아리 박람회',
    description:
      '신입생 동아리 모집 포스터가 복도에 가득합니다. 어떤 동아리에 들어가느냐에 따라 10대 후반의 관심사가 달라집니다.',
    choices: [
      {
        id: 'join_econ_club',
        label: '경제 금융 동아리 가입하기',
        detail: '재무제표와 금리를 배우며 사기 간파 역량이 해금됩니다.',
        effect: {
          statsDelta: { literacy: 12, career: 4 },
          addFlags: ['econ_club', 'scam_cautious'],
          addChildhoodHabit: '고등학교 경제 동아리에서 재무제표와 금리 흐름을 배웠습니다',
          milestoneTag: '경제 동아리 활동',
          outcomeText: '매주 신문을 읽고 기업 실적을 토론하며 금융 문해력이 부쩍 자랐습니다.',
        },
      },
      {
        id: 'join_stem_club',
        label: '공학 소프트웨어 동아리 가입하기',
        detail: '이공계와 기술 커리어 역량을 크게 키웁니다.',
        effect: {
          statsDelta: { career: 10, literacy: 3 },
          outcomeText: '프로젝트를 직접 만들어 보며 문제 해결 실력을 키웠습니다.',
        },
      },
      {
        id: 'join_band_sports',
        label: '밴드나 체육 동아리에서 청춘 즐기기',
        detail: '지치지 않는 체력과 평생 친구를 얻습니다.',
        effect: {
          statsDelta: { happiness: 10, health: 7 },
          outcomeText: '입시 스트레스를 건강한 취미로 풀며 고교 시절을 즐겁게 보냈습니다.',
        },
      },
      {
        id: 'found_investment_study',
        label: '직접 청소년 투자 스터디 만들기',
        detail: '어릴 때 주식을 사 본 경험이 있을 때 열리는 선택지입니다.',
        unlockLabel: '열 살 주주 해금',
        isSpecial: true,
        condition: (state) => state.flags.includes('childhood_shareholder'),
        effect: {
          statsDelta: { literacy: 12, career: 5, health: -3, happiness: 1 },
          addFlags: ['econ_club', 'scam_cautious'],
          addChildhoodHabit: '어릴 적 주식 경험을 살려 고교 투자 스터디를 직접 이끌었습니다',
          outcomeText: '실제 보유 경험을 친구들과 나누며 경제 동아리 부장까지 맡았습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_16_suburb_commute',
    category: 'youth',
    minAge: 15,
    maxAge: 17,
    priority: 76,
    title: '수도권 광역버스 통학길',
    description:
      '아침마다 만원 버스와 지하철을 갈아타며 왕복 두 시간 가까이 통학합니다. 이동 시간을 어떻게 보내느냐가 쌓이기 시작합니다.',
    condition: (state) => state.currentRegion === 'metro_suburb',
    choices: [
      {
        id: 'listen_audio_econ',
        label: (_state, market) =>
          market.year < 2000
            ? '이동 중에 라디오 경제 방송과 영어 단어장 챙겨 보기'
            : market.year < 2011
              ? '이동 중에 MP3 영어 회화와 경제 뉴스 듣기'
              : '이동 중에 경제 팟캐스트와 영어 단어 듣기',
        detail: '통학 시간을 실력으로 바꿉니다.',
        effect: {
          statsDelta: { literacy: 6, career: 5, health: -2 },
          outcomeText: '매일 버려질 뻔한 통학 시간이 공부와 시사 상식을 채우는 시간이 되었습니다.',
        },
      },
      {
        id: 'sleep_on_bus',
        label: '버스에서 부족한 잠을 보충하며 체력 지키기',
        detail: '건강을 방어합니다.',
        effect: {
          statsDelta: { health: 8, happiness: 5, career: 1 },
          outcomeText: '무리하지 않고 체력을 아끼며 긴 통학 생활을 버텨냈습니다.',
        },
      },
      {
        id: 'hang_out_station',
        label: '하교길 역전 상권에서 간식 사 먹으며 스트레스 풀기',
        detail: '소소한 즐거움이 크지만 잔돈이 자주 새어 나갑니다.',
        effect: {
          cashDeltaMan: -15,
          statsDelta: { happiness: 10, health: 2, literacy: -2 },
          outcomeText: '매일 사 먹는 작은 간식비가 한 달이면 꽤 큰돈이 된다는 걸 나중에 알았습니다.',
        },
      },
      {
        id: 'walk_one_stop_stamina',
        label: '한 정거장 먼저 내려 걸어가며 체력과 사색 시간 챙기기',
        detail: '강한 체력 기질일 때 열리는 통학 루틴 선택지입니다.',
        unlockLabel: '체력 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'stamina',
        effect: {
          statsDelta: { health: 7, happiness: 4, literacy: 3 },
          outcomeText: '매일 20분씩 걷는 습관이 체력과 하루 생각을 정리하는 여유로 이어졌습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_17_mock_investing',
    category: 'youth',
    minAge: 16,
    maxAge: 17,
    priority: 70,
    title: '전국 청소년 모의투자 대회',
    description:
      '학교 게시판에 가상 자금 1억 원으로 석 달간 수익률을 겨루는 청소년 모의투자 대회 공고가 붙었습니다.',
    choices: [
      {
        id: 'diversified_portfolio',
        label: '대형주와 시장 지수 분산 전략으로 운용하기',
        detail: '수익률 1등은 아니어도 손실 관리 원칙을 배웁니다.',
        effect: {
          statsDelta: { literacy: 9, career: 2 },
          addFlags: ['scam_cautious'],
          outcomeText: '큰 변동 없이 꾸준한 수익을 내며 분산 투자의 안정감을 체감했습니다.',
        },
      },
      {
        id: 'all_in_theme_stock',
        label: (_state, market) =>
          market.year < 1999
            ? '단기 수익률 1등을 노려 소형 성장주에 집중하기'
            : '단기 수익률 1등을 노려 변동성 큰 테마주에 집중하기',
        detail: '운이 좋으면 상금을 타지만 투기 습관이 생길 수 있습니다.',
        effect: (state, _market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'youth_17_mock_investing',
            choiceId: 'all_in_theme_stock',
            successProb: 0.35,
            ctx,
            preview: {
              statsDelta: { literacy: -2, happiness: 5 },
              addFlags: ['margin_addicted'],
            },
            success: {
              cashDeltaMan: 25,
              statsDelta: { literacy: -2, happiness: 6 },
              addFlags: ['margin_addicted'],
              outcomeText: '운 좋게 상금을 탔지만 단타의 짜릿함 때문에 투기 습관이 싹트기 시작했습니다.',
            },
            failure: {
              statsDelta: { literacy: 2, happiness: -3 },
              addFlags: ['margin_addicted'],
              outcomeText: '가상 계좌가 반토막 나며 몰빵 투자의 위험을 실감했습니다.',
            },
          }),
      },
      {
        id: 'skip_mock_focus_exam',
        label: (_state, market) =>
          market.year < 1993
            ? '대회 대신 내신과 학력고사 과목에 집중하기'
            : '대회 대신 내신과 수능 과목에 집중하기',
        detail: '본업 역량을 착실히 끌어올립니다.',
        effect: {
          statsDelta: { career: 7, health: -1 },
          outcomeText: '모의투자보다 당장 성적을 올리는 편이 현실적이라 판단했습니다.',
        },
      },
      {
        id: 'econ_club_team_award',
        label: '경제 동아리 팀으로 기업 분석 보고서까지 제출하기',
        detail: '경제 동아리 활동 이력이 있을 때 해금됩니다.',
        unlockLabel: '경제 동아리 해금',
        isSpecial: true,
        condition: (state) => state.flags.includes('econ_club'),
        effect: {
          cashDeltaMan: 20,
          statsDelta: { literacy: 9, career: 5, health: -5, happiness: 0 },
          outcomeText: '실적 분석 보고서로 우수상과 장학금을 받으며 진로 자신감이 커졌습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_17_part_time_work',
    category: 'youth',
    minAge: 17,
    maxAge: 18,
    priority: 75,
    title: '열일곱 첫 주말 아르바이트 제안',
    description: (_state, market) =>
      market.year < 2000
        ? '동네 서점과 제과점에서 주말 단기 아르바이트를 구합니다. 처음으로 내 손에 급여가 들어올 기회입니다.'
        : '동네 편의점과 카페에서 주말 단기 아르바이트를 구합니다. 처음으로 내 통장에 시급이 찍힐 기회입니다.',
    choices: [
      {
        id: 'work_and_save',
        label: '주말 알바를 하고 급여 대부분을 저축하기',
        detail: '노동의 가치와 현금 흐름을 일찍 깨닫습니다.',
        effect: {
          cashDeltaMan: 75,
          statsDelta: { literacy: 6, career: 4, health: -4 },
          addFlags: ['teen_part_time'],
          addChildhoodHabit: '고등학생 때 주말 아르바이트로 첫 노동 소득을 모아 봤습니다',
          outcomeText: '서서 일하며 번 시급이 얼마나 소중한지 체감하고 소비가 한결 신중해졌습니다.',
        },
      },
      {
        id: 'work_and_buy_laptop',
        label: (_state, market) =>
          market.year < 2000
            ? '알바비로 참고서와 자격증 학원비 결제하기'
            : market.year < 2006
              ? '알바비로 컴퓨터와 자격증 교재 장만하기'
              : '알바비로 노트북과 자격증 강의 결제하기',
        detail: '자기 계발에 재투자합니다.',
        effect: {
          statsDelta: { career: 9, literacy: 4, health: -3 },
          addFlags: ['teen_part_time'],
          outcomeText: '직접 번 돈으로 공부 도구를 장만하며 주도적으로 진로를 준비했습니다.',
        },
      },
      {
        id: 'decline_protect_study',
        label: '체력과 시험 준비를 위해 아르바이트 미루기',
        detail: '학업과 건강을 지킵니다.',
        effect: {
          statsDelta: { career: 5, health: 4 },
          outcomeText: '당장 시급보다 입시와 건강을 지키는 쪽을 택했습니다.',
        },
      },
      {
        id: 'social_raise_hourly_pay',
        label: '단골 손님 응대로 실력을 인정받아 시급 인상 협상하기',
        detail: '사교성 기질일 때 열리는 실전 협상 선택지입니다.',
        unlockLabel: '사교성 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'social',
        effect: {
          cashDeltaMan: 65,
          statsDelta: { career: 6, happiness: 5, health: -2 },
          addFlags: ['teen_part_time'],
          outcomeText: '밝은 응대로 단골을 늘린 덕분에 사장님이 먼저 시급을 올려 주셨습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_17_gangnam_burnout',
    category: 'youth',
    minAge: 17,
    maxAge: 18,
    priority: 88,
    title: '강남 고교 내신 경쟁과 새벽 두 시',
    description:
      '모의고사는 잘 나오는데 학교 내신 등급 따기가 하늘의 별 따기입니다. 수면 부족으로 두통이 잦아졌습니다.',
    condition: (state) => state.currentRegion === 'seoul_gangnam',
    choices: [
      {
        id: 'push_through_csat',
        label: (_state, market) =>
          market.year < 1993
            ? '잠을 줄여 대입 학력고사까지 끝까지 밀어붙이기'
            : '잠을 줄여 정시 수능까지 끝까지 밀어붙이기',
        detail: '최상위 대학 진학 가능성이 올라가지만 건강을 크게 씁니다.',
        effect: {
          statsDelta: { career: 14, health: -6, happiness: -2 },
          addFlags: ['gangnam_pressure', 'top_university'],
          outcomeText: '성적은 지켜냈지만 만성 피로가 몸에 남았습니다.',
        },
      },
      {
        id: 'sleep_seven_hours',
        label: '수면 7시간을 지키며 효율 중심으로 공부하기',
        detail: '건강과 멘탈을 지키며 완주합니다.',
        effect: {
          statsDelta: { career: 4, health: 8, happiness: 7 },
          outcomeText: '비교에 흔들리지 않고 내 페이스를 지키니 오히려 집중력이 살아났습니다.',
        },
      },
      {
        id: 'consider_global_path',
        label: '해외 대학이나 실무 진로로 시야 넓히기',
        detail: '다른 선택지를 탐색합니다.',
        effect: {
          statsDelta: { career: 5, literacy: 8, happiness: 4 },
          outcomeText: '한 줄 세우기 경쟁 밖에도 길이 많다는 걸 알게 되었습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_18_college_or_work',
    category: 'youth',
    minAge: 18,
    maxAge: 18,
    priority: 99,
    title: '열여덟 입시와 진로의 갈림길',
    description:
      '성적표와 진로 상담표가 책상 위에 놓였습니다. 어디서 어떻게 20대를 시작할지 결정할 해입니다.',
    choices: [
      {
        id: 'aim_top_univ',
        label: '상위권 대학 진학에 집중하기',
        detail: '20대 대기업 전문직 커리어 문을 넓힙니다.',
        effect: (state) =>
          state.stats.career >= 58
            ? {
                statsDelta: { career: 10, happiness: 5, health: -3 },
                addFlags: ['top_university'],
                milestoneTag: '상위권 대학 합격',
                outcomeText: '꾸준히 쌓아 온 실력 덕분에 목표하던 상위권 대학에 합격했습니다.',
              }
            : {
                statsDelta: { career: 5, happiness: 1, health: -3 },
                outcomeText: '치열한 경쟁 끝에 중위권 대학에 진학해 새로운 출발을 준비합니다.',
              },
      },
      {
        id: 'regional_national_univ',
        label: '등록금 부담이 적은 국공립 대학 선택하기',
        detail: '학자금 빚 없이 실속 있게 대학을 다닙니다.',
        effect: {
          statsDelta: { career: 5, literacy: 5, happiness: 4 },
          outcomeText: '낮은 등록금 덕분에 빚 걱정 없이 전공과 자격증에 집중할 여유를 얻었습니다.',
        },
      },
      {
        id: 'early_career_entry',
        label: '대학 대신 현장 취업이나 기술 창업 준비하기',
        detail: '또래보다 4년 먼저 현금흐름을 시작합니다.',
        effect: {
          cashDeltaMan: 70,
          statsDelta: { career: 6, literacy: 5, happiness: 2 },
          addFlags: ['vocational_early_start'],
          milestoneTag: '조기 사회 진출 준비',
          outcomeText: '등록금 대신 실전 경력을 택하며 빠른 종잣돈 형성을 노립니다.',
        },
      },
      {
        id: 'gap_year_retake_exam',
        label: (_state, market) =>
          market.year < 1993
            ? '재수를 택해 1년 더 대입 학력고사 성적 끌어올리기'
            : '재수를 택해 1년 더 상위권 진학에 재도전하기',
        detail: '비용과 체력은 들지만 입시 결과를 한 단계 끌어올립니다.',
        effect: {
          cashDeltaMan: -150,
          statsDelta: { career: 11, literacy: 3, health: -4, happiness: -2 },
          addFlags: ['top_university'],
          milestoneTag: '재수 끝 상위권 진학',
          outcomeText: '1년을 더 쏟아부은 끝에 원하는 학과에 들어가며 끈기와 집중력을 증명했습니다.',
        },
      },
      {
        id: 'seoul_univ_migration',
        label: '지방을 떠나 서울권 대학으로 상경하기',
        detail: '지방 광역시 출신 전용 상경 분기입니다. 주거비가 오르지만 기회가 넓어집니다.',
        unlockLabel: '지방 상경 분기',
        isSpecial: true,
        condition: (state) =>
          state.currentRegion === 'rural_town' || state.currentRegion === 'regional_metro',
        effect: {
          setRegion: 'seoul_other',
          setHousing: 'monthly_rent',
          cashDeltaMan: -250,
          statsDelta: { career: 10, happiness: 3, health: -3 },
          addFlags: ['moved_to_seoul', 'moved_to_seoul_youth'],
          milestoneTag: '스무 살 앞둔 서울 상경',
          outcomeText: '고향을 떠나 서울 자취방에서 새 삶을 시작합니다. 월세는 무겁지만 기회가 가깝습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_19_first_account_loan',
    category: 'youth',
    minAge: 19,
    maxAge: 19,
    priority: 99,
    title: '열아홉 성인 계좌와 대학 등록금 결정',
    description:
      '스무 살을 코앞에 두고 내 이름으로 금융 계좌를 열 수 있게 되었습니다. 등록금과 생활비 구조도 함께 정해야 합니다.',
    choices: [
      {
        id: 'open_isa_etf_early',
        label: '비상금 통장과 주식 계좌를 분리해 자동이체 걸기',
        detail: '평생 써먹을 현금흐름 구조를 성인 첫해에 만듭니다.',
        effect: (state) => {
          const needsLoan =
            state.profile.birthTier === 'lower' || state.profile.birthTier === 'bottom10';
          const move = Math.min(state.cashMan, 40);
          return {
            cashDeltaMan: -move,
            usStockDeltaMan: move,
            debtDeltaMan: needsLoan ? 900 : 0,
            statsDelta: { literacy: 9, career: 3 },
            addFlags: needsLoan
              ? ['allowance_ledger', 'student_loan']
              : ['allowance_ledger', 'pension_disciplined'],
            addChildhoodHabit: '열아홉에 생활비와 투자 계좌를 분리하는 자동이체를 세팅했습니다',
            outcomeText: needsLoan
              ? '학자금 대출을 최소화하면서 소액이라도 매달 모으는 통장 구조를 만들었습니다.'
              : '성인이 되자마자 지출과 투자 계좌를 분리해 탄탄한 출발선을 만들었습니다.',
          };
        },
      },
      {
        id: 'work_avoid_student_loan',
        label: '아르바이트와 장학금으로 학자금 대출 피하기',
        detail: '체력은 들지만 빚 없는 스무 살을 맞습니다.',
        effect: {
          cashDeltaMan: 110,
          statsDelta: { career: 8, health: -3, literacy: 6 },
          addFlags: ['teen_part_time', 'avoided_student_loan'],
          outcomeText: '방학마다 쉴 틈 없이 일해 빚 없이 20대를 시작할 발판을 마련했습니다.',
        },
      },
      {
        id: 'credit_card_enjoy_20',
        label: (_state, market) =>
          market.year < 2002
            ? '할부로 대학 생활 장비와 첫 여행 경비 먼저 쓰기'
            : '할부로 노트북과 스무 살 첫 여행 경비 먼저 쓰기',
        detail: '스무 살 기분은 최고지만 할부금이 따라옵니다.',
        effect: {
          cashDeltaMan: -60,
          debtDeltaMan: 450,
          statsDelta: { happiness: 10, literacy: -5 },
          addFlags: ['impulse_spender'],
          outcomeText: '성인이 된 해방감을 마음껏 누렸지만 다음 달 카드 명세서가 무겁습니다.',
        },
      },
      {
        id: 'keep_cash_liquidity_buffer',
        label: '투자보다 비상금 예금 통장을 먼저 채워 변동성 대비하기',
        detail: '주식보다 현금 안전판부터 쌓아 20대 초반 충격을 막습니다.',
        effect: {
          cashDeltaMan: 60,
          statsDelta: { health: 4, happiness: 5, literacy: 4 },
          addFlags: ['safety_first', 'allowance_ledger'],
          outcomeText: '스무 살 첫 계좌를 비상금 통장으로 채우며 심리적 여유를 먼저 확보했습니다.',
        },
      },
      {
        id: 'family_seed_invest_top',
        label: '부모님 성인 지원금을 장기 분산 계좌에 묻어두기',
        detail: '부모 소득 상위 20% 출신 전용 선택지입니다.',
        unlockLabel: '상위 분위 지원금',
        isSpecial: true,
        condition: (state) =>
          state.profile.birthTier === 'top5' || state.profile.birthTier === 'upper',
        effect: (state) => {
          const move = Math.min(state.cashMan, 40);
          return {
            cashDeltaMan: -move,
            usStockDeltaMan: move,
            setAllocation: { cashPct: 15, krStockPct: 25, usStockPct: 55, highRiskPct: 5 },
            statsDelta: { literacy: 10, career: 4, happiness: 6 },
            addFlags: ['us_stock_believer', 'allowance_ledger'],
            outcomeText: '스무 살 성인 지원금을 소비하지 않고 한미 분산 계좌에 배정할 계획을 세웠습니다.',
          };
        },
      },
    ],
  },
  // Additional conditional & general youth events so ages 10-19 never run dry even across special branches
  {
    id: 'youth_book_reading_habit',
    category: 'youth',
    minAge: 11,
    maxAge: 16,
    priority: 45,
    title: '방학 도서관 서가에서 집어 든 책',
    description:
      '무더운 여름 방학, 에어컨이 시원한 동네 도서관에서 한 권을 골라 읽기로 했습니다.',
    choices: [
      {
        id: 'read_biography_investor',
        label: '기업가와 장기 투자자 전기 읽기',
        detail: '복리와 인내의 기준이 머릿속에 그려집니다.',
        effect: {
          statsDelta: { literacy: 7, career: 3 },
          addChildhoodHabit: '방학마다 도서관에서 기업과 투자 이야기를 읽으며 시야를 넓혔습니다',
          outcomeText: '부자가 된 사람들이 돈을 대하는 태도를 어릴 때부터 알게 되었습니다.',
        },
      },
      {
        id: 'read_science_tech',
        label: '반도체와 우주 기술 교양서 읽기',
        detail: '산업 흐름을 이해하는 감각이 커집니다.',
        effect: {
          statsDelta: { career: 7, literacy: 3 },
          outcomeText: '기술 변화가 어떻게 새로운 일자리를 만드는지 흥미가 생겼습니다.',
        },
      },
      {
        id: 'read_comics_novel',
        label: '장편 소설과 인문 에세이로 여유와 시야 채우기',
        detail: '충분히 쉬면서 상상력과 행복을 채웁니다.',
        effect: {
          statsDelta: { happiness: 8, health: 3 },
          outcomeText: '방학을 푹 쉬고 나니 새 학기를 시작할 에너지가 가득 찼습니다.',
        },
      },
      {
        id: 'read_financial_crises_history',
        label: '역사 속 금융 위기와 대공황 사례집을 집중해 읽기',
        detail: '신중함 기질일 때 열리는 리스크 감각 선택지입니다.',
        unlockLabel: '신중함 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'cautious',
        effect: {
          statsDelta: { literacy: 7, health: 2, happiness: 2 },
          addFlags: ['scam_cautious'],
          outcomeText: '버블이 어떻게 커지고 꺼지는지 역사책으로 미리 보며 과열을 경계하는 눈이 생겼습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_friend_borrow_money',
    category: 'youth',
    minAge: 13,
    maxAge: 17,
    priority: 44,
    title: '친한 친구의 용돈 빌려달라는 부탁',
    description:
      '평소 가깝게 지내던 친구가 게임 아이템을 사고 싶다며 모아 둔 용돈 절반을 잠깐만 빌려달라고 합니다.',
    choices: [
      {
        id: 'refuse_politely',
        label: '친구 사이 돈거래는 어렵다고 거절하기',
        detail: '지인 간 금전 원칙을 일찍 세웁니다.',
        effect: {
          statsDelta: { literacy: 6, happiness: -1 },
          addFlags: ['scam_cautious'],
          outcomeText: '잠깐 어색했지만 우정과 돈은 섞지 않는다는 원칙을 배웠습니다.',
        },
      },
      {
        id: 'lend_small_amount',
        label: '안 받아도 괜찮을 만큼만 소액 건네기',
        detail: '관계를 지키면서 위험도 제한합니다.',
        effect: {
          cashDeltaMan: -10,
          statsDelta: { happiness: 6, literacy: 4 },
          outcomeText: '감당할 수 있는 선만 돕는 기준을 몸으로 익혔습니다.',
        },
      },
      {
        id: 'lend_all_savings',
        label: '상환 날짜를 약속받고 모아 둔 용돈을 빌려주기',
        detail: '믿음으로 깊은 우정을 얻거나 비싼 수업료를 냅니다.',
        effect: (state, _market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'youth_friend_borrow_money',
            choiceId: 'lend_all_savings',
            successProb: 0.35,
            ctx,
            preview: {
              cashDeltaMan: -30,
              statsDelta: { happiness: 6, career: 1 },
            },
            success: {
              cashDeltaMan: 0,
              statsDelta: { happiness: 10, career: 3, literacy: 2 },
              outcomeText: '친구가 약속한 날 전액을 갚으며 평생 믿고 의지할 인연이 되었습니다.',
            },
            failure: {
              cashDeltaMan: -35,
              statsDelta: { literacy: 5, happiness: -5 },
              addFlags: ['scam_cautious'],
              outcomeText: '끝내 절반도 돌려받지 못했습니다. 비싼 수업료 덕분에 성인이 된 뒤 신중해졌습니다.',
            },
          }),
      },
    ],
  },
  {
    id: 'youth_school_festival_booth',
    category: 'youth',
    minAge: 14,
    maxAge: 17,
    priority: 42,
    title: '학교 축제 먹거리 부스 운영',
    description:
      '반 친구들과 축제 때 와플과 음료 부스를 열기로 했습니다. 재료비 예산과 가격을 정할 사람이 필요합니다.',
    choices: [
      {
        id: 'be_treasurer',
        label: '총무를 맡아 원가와 마진 계산하기',
        detail: '실전 손익계산서를 처음 경험합니다.',
        effect: {
          cashDeltaMan: 15,
          statsDelta: { literacy: 8, career: 5, happiness: 3 },
          outcomeText: '재료비를 정확히 계산해 반에서 가장 많은 수익을 남겼습니다.',
        },
      },
      {
        id: 'be_marketer',
        label: '앞에서 손님을 끌어오는 홍보 담당 맡기',
        detail: '소통 능력과 인맥이 자랍니다.',
        effect: {
          cashDeltaMan: 10,
          statsDelta: { happiness: 8, career: 4 },
          outcomeText: '사람 마음을 움직이는 화법과 추진력을 배웠습니다.',
        },
      },
      {
        id: 'enjoy_festival',
        label: '운영 부담을 내려놓고 친구들과 축제 즐기기',
        detail: '체력을 아끼며 축제를 즐깁니다.',
        effect: {
          cashDeltaMan: -10,
          statsDelta: { happiness: 7, health: 3 },
          outcomeText: '부담 없이 하루를 신나게 즐기며 학업 스트레스를 털었습니다.',
        },
      },
      {
        id: 'aim_top_sales_record',
        label: '판매 목표를 세워 전교 1등 매출 기록에 도전하기',
        detail: '승부욕 기질일 때 열리는 목표 돌파 선택지입니다.',
        unlockLabel: '승부욕 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'competitive',
        effect: {
          cashDeltaMan: 20,
          statsDelta: { career: 7, happiness: 5, health: -2 },
          outcomeText: '시간대별 가격 조정과 동선 개선으로 학교 축제 최고 매출을 기록했습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_english_coding_camp',
    category: 'youth',
    minAge: 14,
    maxAge: 17,
    priority: 40,
    title: '겨울방학 실무 특강 신청',
    description:
      '겨울방학 동안 학교와 지자체에서 무료로 여는 외국어와 데이터 기초 특강 공지가 올라왔습니다.',
    choices: [
      {
        id: 'take_data_class',
        label: (_state, market) =>
          market.year < 1995
            ? '주산 부기와 기초 컴퓨터 특강 듣기'
            : market.year < 2015
              ? '엑셀과 컴퓨터 활용 능력 특강 듣기'
              : '엑셀과 파이썬 기초 특강 듣기',
        detail: '직장인이 된 뒤 바로 쓰이는 실무 무기입니다.',
        effect: {
          statsDelta: { career: 8, literacy: 4, health: -1 },
          outcomeText: '데이터를 다루는 기초를 익히며 진로 선택지가 넓어졌습니다.',
        },
      },
      {
        id: 'take_english_class',
        label: '영어 원서 읽기와 회화 특강 듣기',
        detail: '해외 자료와 미국 기업 공시를 읽는 발판이 됩니다.',
        effect: {
          statsDelta: { career: 6, literacy: 6 },
          outcomeText: '영문 기사에 대한 두려움이 줄어들며 해외 시장 소식이 친숙해졌습니다.',
        },
      },
      {
        id: 'rest_winter_break',
        label: '방학만큼은 푹 쉬며 운동과 가족 시간 갖기',
        detail: '건강과 행복을 넉넉히 채웁니다.',
        effect: {
          statsDelta: { health: 8, happiness: 7 },
          outcomeText: '충분한 휴식 덕분에 새 학기 컨디션이 눈에 띄게 좋아졌습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_allowance_inflation',
    category: 'youth',
    minAge: 12,
    maxAge: 16,
    priority: 38,
    title: '분식집 떡볶이 가격이 또 올랐다',
    description:
      '자주 가던 학교 앞 분식집 가격이 1년 새 30% 가까이 올랐습니다. 똑같은 용돈으로 살 수 있는 양이 확 줄었습니다.',
    choices: [
      {
        id: 'learn_inflation_concept',
        label: '물가가 오르면 현금 가치가 준다는 걸 정리해 보기',
        detail: '인플레이션과 자산 보유의 이유를 일찍 이해합니다.',
        effect: {
          statsDelta: { literacy: 8, career: 2 },
          outcomeText: '저금통에 돈을 그냥 두기만 하면 구매력이 줄어든다는 사실을 깨달았습니다.',
        },
      },
      {
        id: 'negotiate_allowance',
        label: '물가 상승 근거를 적어 부모님과 용돈 협상하기',
        detail: '숫자로 설득하는 연봉 협상의 예행연습입니다.',
        effect: {
          cashDeltaMan: 10,
          statsDelta: { career: 6, literacy: 4, happiness: 3 },
          outcomeText: '근거를 갖춰 제안하자 부모님도 웃으며 용돈을 조금 올려 주셨습니다.',
        },
      },
      {
        id: 'cut_snacks_save',
        label: '군것질을 줄이고 집밥 위주로 아끼기',
        detail: '건강과 저축을 동시에 챙깁니다.',
        effect: {
          statsDelta: { health: 5, literacy: 4 },
          outcomeText: '불필요한 군것질을 줄이니 몸도 가벼워지고 지갑도 두둑해졌습니다.',
        },
      },
      {
        id: 'compare_snack_unit_prices',
        label: '동네 분식집 3곳 가격표를 비교해 가성비 지도를 만들기',
        detail: '숫자 감각 기질일 때 열리는 가격 분석 선택지입니다.',
        unlockLabel: '숫자 감각 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'number_sense',
        effect: {
          statsDelta: { literacy: 7, career: 4, happiness: 3 },
          outcomeText: '같은 메뉴라도 중량과 단가가 다르다는 걸 표로 정리하며 비교 소비 감각을 키웠습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_part_time_dispute',
    category: 'youth',
    minAge: 17,
    maxAge: 22,
    priority: 74,
    title: (_state, market) =>
      market.year < 2005 ? '아르바이트 급여 정산과 근무 약속' : '아르바이트 주휴수당과 근로계약서',
    description: (_state, market) =>
      market.year < 2005
        ? '주말에 일하던 가게에서 처음 약속한 시급보다 적게 주려 합니다. 어떻게 대응할지 고민됩니다.'
        : '주말에 일하던 가게에서 근로계약서를 쓰지 않고 최저시급보다 적게 주려 합니다. 어떻게 대응할지 고민됩니다.',
    condition: (state) =>
      state.flags.includes('teen_part_time') && (state.age <= 19 || state.career === 'student'),
    choices: [
      {
        id: 'demand_contract_lawfully',
        label: (_state, market) =>
          market.year < 2005
            ? '근로 기준을 확인해 약속한 급여를 정당하게 요구하기'
            : '근로기준법을 확인해 정당하게 계약서와 수당 요구하기',
        detail: '자기 권리와 계약서를 읽는 힘을 기릅니다.',
        effect: {
          cashDeltaMan: 40,
          statsDelta: { career: 5, literacy: 7, happiness: -1, health: -2 },
          addFlags: ['scam_cautious'],
          outcomeText: '정확한 근거로 요구해 밀린 수당을 받았습니다. 계약서 읽는 습관이 생겼습니다.',
        },
      },
      {
        id: 'quit_find_better_place',
        label: (_state, market) =>
          market.year < 2005
            ? '일을 정리하고 체계가 잡힌 큰 매장으로 옮기기'
            : '일을 정리하고 큰 프랜차이즈 매장으로 옮기기',
        detail: '감정 소모를 줄이고 더 나은 환경을 택합니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { health: 6, happiness: 7, career: 5 },
          outcomeText: '체계가 잡힌 곳으로 옮겨 훨씬 쾌적하게 일했습니다.',
        },
      },
      {
        id: 'stay_quiet_endure',
        label: '학기 말까지 약속한 기간을 채우고 경력 남기기',
        detail: '마음에 아쉬움은 남지만 일정을 끊지 않고 급여와 추천을 챙깁니다.',
        effect: {
          cashDeltaMan: 50,
          statsDelta: { career: 7, health: 1, happiness: -2 },
          outcomeText: '아쉬움이 남았지만 학기 말까지 맡은 일을 끝마치며 현장 경험을 채웠습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_genz_crypto_buzz',
    category: 'youth',
    minAge: 15,
    maxAge: 19,
    priority: 66,
    title: '교실 뒤편의 코인과 밈주식 열풍',
    description:
      '쉬는 시간마다 친구들이 스마트폰 차트를 보며 하루 만에 30% 올랐다는 이야기를 주고받습니다.',
    condition: (state, market) => state.profile.birthYear >= 1995 && market.year >= 2017,
    choices: [
      {
        id: 'study_risk_first',
        label: '급등 차트 뒤의 변동성과 세금부터 찾아보기',
        detail: 'FOMO에 휩쓸리지 않는 기준을 세웁니다.',
        effect: {
          statsDelta: { literacy: 10, health: 4, happiness: 3 },
          addFlags: ['scam_cautious'],
          outcomeText: '큰 수익 인증 뒤에는 더 많은 손실 계좌가 숨어 있다는 걸 깨달았습니다.',
        },
      },
      {
        id: 'small_test_high_risk',
        label: '잃어도 괜찮은 용돈 20만 원만 시험 삼아 넣어 보기',
        detail: '소액으로 변동성을 직접 체감합니다.',
        effect: (state) => {
          const put = Math.min(state.cashMan, 20);
          return {
            cashDeltaMan: -put,
            highRiskDeltaMan: put,
            statsDelta: { literacy: 6, happiness: 6, career: 3 },
            outcomeText: '하루에도 몇 번씩 출렁이는 차트를 보며 비중 조절의 중요성을 배웠습니다.',
          };
        },
      },
      {
        id: 'focus_us_tech_leaders',
        label: '테마 코인 대신 실적이 있는 글로벌 빅테크 공부하기',
        detail: '장기 성장 자산에 눈을 돌립니다.',
        effect: (state) => {
          const put = Math.min(state.cashMan, 20);
          return {
            cashDeltaMan: -put,
            usStockDeltaMan: put,
            statsDelta: { literacy: 6, career: 4, happiness: -1 },
            addFlags: ['us_stock_believer'],
            outcomeText: '유행보다 실적과 현금흐름이 쌓이는 기업을 보는 눈이 생겼습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'youth_12_allowance_chore_system',
    category: 'youth',
    minAge: 11,
    maxAge: 14,
    priority: 36,
    title: '처음 세워 본 저축 목표',
    description:
      '연초에 올해 안에 통장 잔고를 두 배로 불려 보자고 마음먹었습니다. 어떻게 실천할지 정해야 합니다.',
    choices: [
      {
        id: 'save_first_spend_later',
        label: '용돈을 받자마자 절반부터 먼저 떼어 두기',
        detail: '선저축 후소비 습관의 출발점입니다.',
        effect: {
          statsDelta: { literacy: 7, happiness: 2 },
          addFlags: ['allowance_ledger'],
          addChildhoodHabit: '용돈을 받자마자 먼저 떼어 두는 선저축 습관을 들였습니다',
          outcomeText: '남는 돈을 모으는 게 아니라 모으고 남은 돈을 쓰는 습관이 자리 잡았습니다.',
        },
      },
      {
        id: 'split_three_jars',
        label: '저축 소비 나눔 세 통으로 나누어 관리하기',
        detail: '균형 잡힌 돈 감각과 만족감을 얻습니다.',
        effect: {
          statsDelta: { literacy: 5, happiness: 6 },
          outcomeText: '돈을 모으는 재미와 쓰는 보람을 함께 느꼈습니다.',
        },
      },
      {
        id: 'forget_plan_in_week',
        label: '정해진 비율 없이 필요할 때마다 자유롭게 쓰기',
        detail: '마음은 편하지만 저축은 제자리입니다.',
        effect: {
          statsDelta: { happiness: 4, literacy: -1 },
          outcomeText: '엄격한 규칙 대신 자유롭게 쓰다 보니 통장 잔고는 제자리에 머물렀습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_15_family_moving_talk',
    category: 'youth',
    minAge: 13,
    maxAge: 16,
    priority: 35,
    title: '부모님의 전세 재계약 고민',
    description:
      '집주인이 전세금을 올려 달라고 연락이 와서 집 안 분위기가 분주합니다. 어른들이 부동산 이야기를 나누는 걸 처음으로 진지하게 듣습니다.',
    choices: [
      {
        id: 'listen_real_estate_basics',
        label: '전세와 월세, 주택담보대출 차이를 물어보기',
        detail: '주거비 구조를 일찍 이해합니다.',
        effect: {
          statsDelta: { literacy: 8, career: 2 },
          outcomeText: '주거 형태에 따라 매달 나가는 고정비가 크게 달라진다는 걸 처음 알았습니다.',
        },
      },
      {
        id: 'help_pack_calmly',
        label: '이사 준비를 도우며 가족을 응원하기',
        detail: '가족 유대와 건강을 챙깁니다.',
        effect: {
          statsDelta: { happiness: 6, health: 3 },
          outcomeText: '가족과 함께 집을 정리하며 어떤 상황에서도 중심을 잡는 법을 배웠습니다.',
        },
      },
      {
        id: 'resolve_own_home',
        label: '어른이 되면 꼭 안정적인 주거를 만들겠다고 다짐하기',
        detail: '소득과 저축 목표가 또렷해집니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3 },
          outcomeText: '내 공간을 지키려면 탄탄한 소득과 자산이 필요하다는 걸 마음속에 새겼습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_16_study_abroad_offer',
    category: 'youth',
    minAge: 15,
    maxAge: 18,
    priority: 74,
    title: '방학 해외 어학연수 기회',
    description:
      '친척이나 학교 프로그램을 통해 한 달간 해외 어학연수를 다녀올 기회가 생겼습니다. 비용이 적지 않습니다.',
    condition: (state) =>
      state.profile.birthTier === 'top5' || state.profile.birthTier === 'upper',
    choices: [
      {
        id: 'go_study_abroad',
        label: '해외 어학연수에 참여해 글로벌 감각 키우기',
        detail: '시야와 외국어 역량이 크게 확장됩니다.',
        effect: {
          cashDeltaMan: -80,
          statsDelta: { career: 9, literacy: 5, happiness: 6 },
          outcomeText: '현지에서 다양한 문화를 겪으며 글로벌 기업과 해외 투자에 시야가 열렸습니다.',
        },
      },
      {
        id: 'keep_money_invest',
        label: (_state, market) =>
          market.year < 2005
            ? '연수 비용을 아껴 내 첫 국내 주식 종잣돈으로 부탁하기'
            : '연수 비용을 아껴 내 첫 해외 주식 종잣돈으로 부탁하기',
        detail: '일찍부터 자본을 쌓습니다.',
        effect: (_state, market) => ({
          usStockDeltaMan: market.year < 2005 ? 0 : 60,
          krStockDeltaMan: market.year < 2005 ? 60 : 0,
          statsDelta: { literacy: 9, career: 2 },
          addFlags: market.year < 2005 ? ['childhood_shareholder'] : ['us_stock_believer'],
          outcomeText:
            market.year < 2005
              ? '연수 대신 국내 주식 계좌를 선택해 10대에 첫 종잣돈을 굴리기 시작했습니다.'
              : '여행 대신 미국 주식 계좌를 선택해 10대에 첫 종잣돈을 굴리기 시작했습니다.',
        }),
      },
      {
        id: 'domestic_camp_balance',
        label: '국내 영어 캠프만 참여하고 나머지 시간은 쉬기',
        detail: '비용과 휴식의 균형을 잡습니다.',
        effect: {
          statsDelta: { career: 4, health: 5, happiness: 5 },
          outcomeText: '무리한 지출 없이 실속 있게 방학을 보냈습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_18_rural_vs_seoul_choice',
    category: 'youth',
    minAge: 17,
    maxAge: 19,
    priority: 86,
    title: '고향 잔류와 서울 상경 사이의 고민',
    description:
      '주변 친구들 절반은 서울로 올라갈 준비를 하고, 나머지 절반은 지역 거점 대학과 공기업 취업을 준비합니다.',
    condition: (state) =>
      (state.currentRegion === 'rural_town' || state.currentRegion === 'regional_metro') &&
      !state.flags.includes('moved_to_seoul'),
    choices: [
      {
        id: 'stay_hometown_compound',
        label: '고향에 남아 낮은 주거비로 일찍 종잣돈 모으기',
        detail: '월세 부담 없이 높은 저축률을 확보하는 전략입니다.',
        effect: {
          statsDelta: { happiness: 6, health: 5, literacy: 4 },
          addFlags: ['stayed_hometown'],
          milestoneTag: '고향 정착 복리 전략',
          outcomeText: '주거비를 아껴 투자금을 키우는 쪽을 택했습니다. 마음의 여유도 훨씬 큽니다.',
        },
      },
      {
        id: 'move_metro_suburb',
        label: '경기 인천 수도권으로 올라가 통근과 비용 절충하기',
        detail: '수도권 일자리 접근성과 주거비 사이 균형을 잡습니다.',
        effect: {
          setRegion: 'metro_suburb',
          setHousing: 'monthly_rent',
          cashDeltaMan: -150,
          statsDelta: { career: 8, literacy: 4, happiness: 2, health: -1 },
          outcomeText: '서울보다 월세가 덜한 수도권에 터를 잡고 일자리 기회를 노립니다.',
        },
      },
      {
        id: 'bold_seoul_move',
        label: '월세를 감수하고 서울로 곧장 상경하기',
        detail: '가장 치열하지만 소득 성장 천장이 높습니다.',
        effect: {
          setRegion: 'seoul_other',
          setHousing: 'monthly_rent',
          cashDeltaMan: -250,
          statsDelta: { career: 10, happiness: 2, health: -3 },
          addFlags: ['moved_to_seoul'],
          milestoneTag: '서울 상경 도전',
          outcomeText: '좁은 자취방이지만 더 큰 무대에 서기로 결심하고 서울로 올라왔습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_19_first_salary_taste',
    category: 'youth',
    minAge: 17,
    maxAge: 21,
    priority: 72,
    title: '생애 첫 월급 명세서',
    description:
      '방학 인턴이나 단기 근무를 마치고 처음으로 세금과 보험료가 빠진 실수령 월급 명세서를 받았습니다.',
    choices: [
      {
        id: 'study_tax_deductions',
        label: (_state, market) =>
          market.year < 1988
            ? '의료보험과 소득세 공제 항목을 하나씩 찾아보기'
            : '국민연금과 소득세 항목을 하나씩 찾아보기',
        detail: '세후 소득과 절세 개념을 일찍 익힙니다.',
        effect: {
          cashDeltaMan: 70,
          statsDelta: { literacy: 8, career: 3 },
          outcomeText: '명목 연봉보다 세후 실수령액과 세액공제가 중요하다는 걸 알게 되었습니다.',
        },
      },
      {
        id: 'buy_parents_gift',
        label: '부모님 선물을 사고 나머지는 투자 계좌에 넣기',
        detail: '보람과 저축을 함께 챙깁니다.',
        effect: {
          windfallCashMan: 55,
          cashDeltaMan: -30,
          krStockDeltaMan: 30,
          statsDelta: { happiness: 8, literacy: 4 },
          outcomeText: '처음 번 돈으로 선물을 드린 날의 뿌듯함이 오래 남았습니다.',
        },
      },
      {
        id: 'celebrate_full_spend',
        label: '첫 월급으로 가족 외식과 갖고 싶던 물건 사기',
        detail: '즐겁지만 잔고는 다시 0원이 됩니다.',
        effect: {
          statsDelta: { happiness: 9, literacy: -2 },
          outcomeText: '신나게 축하했지만 다음 달을 위해선 자동이체가 필수라는 걸 깨달았습니다.',
        },
      },
      {
        id: 'lock_half_emergency_deposit',
        label: '첫 월급 절반을 비상금 정기예금으로 묶어 두기',
        detail: '신중함 기질이나 용돈 관리 이력이 있을 때 열리는 방어 선택지입니다.',
        unlockLabel: '선저축 해금',
        isSpecial: true,
        condition: (state) =>
          state.profile.trait === 'cautious' || state.flags.includes('allowance_ledger'),
        effect: {
          cashDeltaMan: 65,
          statsDelta: { literacy: 6, health: 3, happiness: 3 },
          addFlags: ['allowance_ledger'],
          outcomeText: '첫 월급부터 비상금 통장을 따로 잠가 두며 흔들리지 않는 저축 기반을 짰습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_10_19_fallback_mentor',
    category: 'youth',
    minAge: 10,
    maxAge: 19,
    priority: 34,
    title: '어른 한 분의 진심 어린 조언',
    description:
      '명절이나 학교 행사에서 오랜 사회 경험을 가진 어른이 너만의 시간과 돈을 어떻게 쓸지 진지하게 물었습니다.',
    choices: [
      {
        id: 'ask_about_compounding',
        label: '장기 저축과 복리 습관 이야기를 귀담아듣기',
        detail: '금융감각이 탄탄해집니다.',
        effect: {
          statsDelta: { literacy: 7, happiness: 2 },
          outcomeText: '작은 돈이라도 일찍 굴리는 사람이 시간을 이긴다는 조언을 새겼습니다.',
        },
      },
      {
        id: 'ask_about_career',
        label: '평생 써먹을 직업 역량을 어떻게 키울지 묻기',
        detail: '소득 역량이 올라갑니다.',
        effect: {
          statsDelta: { career: 7, literacy: 2 },
          outcomeText: '시대와 상관없이 대체하기 어려운 실력을 기르는 방향을 잡았습니다.',
        },
      },
      {
        id: 'ask_about_happy_life',
        label: '돈보다 건강과 인간관계를 지키는 법 묻기',
        detail: '행복과 건강이 올라갑니다.',
        effect: {
          statsDelta: { happiness: 6, health: 6 },
          outcomeText: '오래 버티는 사람이 웃으려면 체력과 마음이 먼저라는 말을 기억했습니다.',
        },
      },
    ],
  },
  {
    id: 'youth_10_19_fallback_hobby',
    category: 'youth',
    minAge: 10,
    maxAge: 19,
    priority: 34,
    title: '방과 후 작은 습관 하나 만들기',
    description:
      '올해는 매일 30분씩 꾸준히 해 볼 습관을 하나 고르려 합니다.',
    choices: [
      {
        id: 'habit_news_clipping',
        label: '하루 한 편 경제 기사 요약하기',
        detail: '금융감각이 꾸준히 쌓입니다.',
        effect: {
          statsDelta: { literacy: 7, career: 3 },
          outcomeText: '금리 환율 물가 같은 단어가 낯설지 않게 되었습니다.',
        },
      },
      {
        id: 'habit_running',
        label: '매일 동네 공원 달리기',
        detail: '기초 체력이 올라갑니다.',
        effect: {
          statsDelta: { health: 8, happiness: 4 },
          outcomeText: '꾸준한 운동 습관이 학업 집중력까지 끌어올렸습니다.',
        },
      },
      {
        id: 'habit_math_english',
        label: '매일 수학 영어 문제 10개 풀기',
        detail: '학업과 커리어 기초가 단단해집니다.',
        effect: {
          statsDelta: { career: 7, health: -1 },
          outcomeText: '작은 반복이 쌓여 학년 말 성적표에 뚜렷한 변화를 만들었습니다.',
        },
      },
    ],
  },
];
