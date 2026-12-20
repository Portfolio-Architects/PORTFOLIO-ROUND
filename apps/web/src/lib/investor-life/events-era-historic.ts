import { computeCalibratedSuccessProb, rollDeterministicOutcome, zeroCashOr } from './choice-helpers.js';
import { formatKoreanYoungAge } from './era-context.js';
import type { LifeEventDefinition } from './types.js';

/**
 * Historic era events covering 1900 ~ 1974 (late Korean Empire, colonial era,
 * 1945 Liberation, 1950~1953 Korean War 3-step chain, 1953 currency reform,
 * 1956 first stock exchange, 1962 5-year plan, and 1965~1974 early industrialization).
 * Strictly isolated by maxYear <= 1974 so modern terms never leak backward.
 */
export const HISTORIC_ERA_EVENTS: readonly LifeEventDefinition[] = [
  // =========================================================================
  // Historic Youth (Ages 10 ~ 19, year <= 1974)
  // =========================================================================
  {
    id: 'hist_youth_10_school_or_work',
    category: 'youth',
    minAge: 10,
    maxAge: 13,
    minYear: 1900,
    maxYear: 1974,
    priority: 92,
    depthAffinity: 'everyday',
    title: (state, market) =>
      market.year < 1945
        ? `${formatKoreanYoungAge(state.age)} 글공부와 집안 일손`
        : `${formatKoreanYoungAge(state.age)} 학교와 동네 심부름`,
    description: (_state, market) =>
      market.year < 1945
        ? '집안 형편이 넉넉하지 않아 아침마다 책보를 챙길지 밭과 가게 일손을 거들지 고민이 깊어집니다.'
        : '방과 후마다 읍내 가게 심부름을 도울지, 운동장에서 뛰어놀지, 글과 셈을 더 익힐지 정할 시기입니다.',
    choices: [
      {
        id: 'focus_reading_math',
        label: '밤에 호롱불 아래서 글과 주산 셈을 더 익히기',
        detail: '배움의 기반을 닦지만 쉬는 시간이 줄어듭니다.',
        effect: {
          statsDelta: { career: 6, literacy: 6, health: -2 },
          investDepthDelta: 2,
          addChildhoodHabit: '어릴 때부터 글과 셈을 손에서 놓지 않았습니다',
          rippleLabel: '어린 시절 글과 셈 공부로 기반을 닦음',
          outcomeText: '글과 셈에 눈이 뜨여 어른들 장부도 곧잘 거들게 되었습니다.',
        },
      },
      {
        id: 'help_family_livelihood',
        label: '집안 농사와 가게 심부름을 맡아 살림 보태기',
        detail: '세상 물정을 일찍 익히고 소액을 모읍니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { career: 5, literacy: 4, health: 2, happiness: 1 },
          investDepthDelta: 1,
          addFlags: ['teen_part_time'],
          rippleLabel: '어릴 적부터 집안 생계를 함께 거듦',
          outcomeText: '물건 값 흥정과 땀 흘려 버는 감각을 또래보다 일찍 몸에 익혔습니다.',
        },
      },
      {
        id: 'play_village_friends',
        label: '동네 친구들과 산과 들에서 뛰어놀며 체력 기르기',
        detail: '건강과 밝은 성격을 단단하게 다집니다.',
        effect: {
          statsDelta: { health: 9, happiness: 8, career: 1 },
          investDepthDelta: -1,
          outcomeText: '해 질 녘까지 뛰어놀며 거친 세월을 버틸 튼튼한 몸을 만들었습니다.',
        },
      },
      {
        id: 'save_small_coins',
        label: '심부름 삯으로 받은 잔돈을 항아리에 차곡차곡 모으기',
        detail: '작은 돈도 함부로 쓰지 않는 습관을 기릅니다.',
        effect: {
          cashDeltaMan: 30,
          statsDelta: { literacy: 5, happiness: 3, health: 2 },
          investDepthDelta: 3,
          addFlags: ['allowance_ledger'],
          outcomeText: '조금씩 모은 잔돈이 쌓이는 걸 보며 저축의 감각을 처음 알았습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_youth_13_market_errand',
    category: 'youth',
    minAge: 12,
    maxAge: 16,
    minYear: 1900,
    maxYear: 1974,
    priority: 72,
    depthAffinity: 'everyday',
    title: '오일장 장터에서 배운 시세와 흥정',
    description:
      '닷새마다 서는 큰 장날에 어른을 따라나섰습니다. 곡물과 옷감 값이 계절마다 크게 오르내리는 모습이 눈에 들어옵니다.',
    choices: [
      {
        id: 'watch_price_ledger',
        label: '상인 옆에서 쌀과 옷감 시세가 움직이는 흐름 지켜보기',
        detail: '물가와 거래 원리를 일찍 배웁니다.',
        effect: {
          statsDelta: { literacy: 8, career: 3, happiness: 1 },
          investDepthDelta: 5,
          addFlags: ['scam_cautious'],
          rippleLabel: '장터에서 시세와 물가 감각을 익힘',
          outcomeText: '흉년과 풍년에 따라 곡물 값이 어떻게 달라지는지 눈으로 익혔습니다.',
        },
      },
      {
        id: 'sell_homemade_goods',
        label: '집에서 만든 짚신이나 먹거리를 직접 팔아 보기',
        detail: '손님 응대와 장사 수완을 체감합니다.',
        effect: {
          cashDeltaMan: 35,
          statsDelta: { career: 6, literacy: 4, happiness: 3 },
          investDepthDelta: 3,
          addFlags: ['resell_hustler'],
          outcomeText: '목소리를 높여 손님을 부르고 잔돈을 셈하며 장사의 재미를 알았습니다.',
        },
      },
      {
        id: 'enjoy_market_snacks',
        label: '국밥과 엿을 사 먹으며 장터 구경에 하루를 쓰기',
        detail: '어린 날의 따뜻한 기억을 채웁니다.',
        effect: {
          cashDeltaMan: -10,
          statsDelta: { happiness: 10, health: 4 },
          investDepthDelta: -1,
          outcomeText: '시끌벅적한 장터에서 따뜻한 국밥을 먹으며 행복한 하루를 보냈습니다.',
        },
      },
      {
        id: 'carry_heavy_bundles',
        label: '짐꾼 심부름으로 품삯을 받고 체력을 단련하기',
        detail: '고된 일 대신 두둑한 삯과 체력을 챙깁니다.',
        effect: {
          cashDeltaMan: 50,
          statsDelta: { health: 9, career: 5, happiness: 2 },
          investDepthDelta: 0,
          outcomeText: '어깨가 뻐근했지만 제 힘으로 삯을 벌어 오며 자신감이 붙었습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_youth_15_apprentice_or_study',
    category: 'youth',
    minAge: 14,
    maxAge: 17,
    minYear: 1900,
    maxYear: 1974,
    priority: 94,
    depthAffinity: 'everyday',
    title: (state) => `${formatKoreanYoungAge(state.age, 'short')} 기술 도제와 진학의 갈림길`,
    description:
      '어린 티를 벗고 평생 먹고살 길을 정할 나이입니다. 상급학교로 진학할지, 기술을 배울지, 큰 도시로 나갈지 결정해야 합니다.',
    choices: [
      {
        id: 'enter_higher_school',
        label: '읍내나 큰 도시의 상급학교에 진학해 공부 이어 가기',
        detail: '배움을 넓히지만 학비와 체력 부담이 따릅니다.',
        effect: {
          cashDeltaMan: -40,
          statsDelta: { career: 9, literacy: 6, health: -2 },
          investDepthDelta: 2,
          addFlags: ['top_university'],
          milestoneTag: '상급학교 진학',
          outcomeText: '어려운 형편 속에서도 학업을 이어 가며 넓은 세상으로 나갈 준비를 했습니다.',
        },
      },
      {
        id: 'learn_craft_trade',
        label: '철공 목수 재단 같은 손기술 도제로 들어가기',
        detail: '시대가 흔들려도 굶지 않는 평생 기술을 익힙니다.',
        effect: {
          cashDeltaMan: 60,
          statsDelta: { career: 8, health: 6, happiness: 4, literacy: 4 },
          investDepthDelta: 1,
          addFlags: ['vocational_early_start'],
          milestoneTag: '현장 기술 입문',
          rippleLabel: '어릴 때 익힌 손기술이 평생 생계를 지탱함',
          outcomeText: '스승 밑에서 허드렛일부터 시작해 손에 익은 기술 하나를 차곡차곡 쥐었습니다.',
        },
      },
      {
        id: 'stay_family_land',
        label: '고향 집안일을 물려받아 가족 곁을 지키기',
        detail: '안정된 정서와 가족 유대를 지킵니다.',
        effect: {
          statsDelta: { happiness: 8, health: 5, career: 2 },
          investDepthDelta: -1,
          addFlags: ['stayed_hometown'],
          outcomeText: '멀리 떠나지 않고 가족과 이웃 곁에서 차분히 자리를 잡기로 했습니다.',
        },
      },
      {
        id: 'move_big_city_clerk',
        label: (_state, market) =>
          market.year < 1945 ? '경성 상점 점원으로 올라가 세상 익히기' : '서울 상점과 공장 견습으로 상경하기',
        detail: '낯선 도시에서 기회를 찾습니다.',
        effect: {
          setRegion: 'seoul_other',
          setHousing: 'monthly_rent',
          cashDeltaMan: 50,
          statsDelta: { career: 9, literacy: 7, health: -1, happiness: 3 },
          investDepthDelta: 3,
          addFlags: ['moved_to_seoul', 'moved_to_seoul_youth'],
          milestoneTag: '십대 상경 도전',
          outcomeText: '보따리 하나 챙겨 큰 도시로 올라와 낯선 골목에서 새 생활을 시작했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_youth_18_coming_of_age',
    category: 'youth',
    minAge: 18,
    maxAge: 19,
    minYear: 1900,
    maxYear: 1974,
    priority: 95,
    depthAffinity: 'everyday',
    title: '스무 살 앞둔 첫 밥벌이와 살림 출발',
    description:
      '이제 어른 몫을 해내야 할 나이입니다. 어떤 일터에서 첫 벌이를 시작하고 앞으로 살림을 어떻게 꾸릴지 정합니다.',
    choices: [
      {
        id: 'start_office_clerk',
        label: '은행 상회 관청 서기 일자리에 지원하기',
        detail: '안정적인 급여와 장부 감각을 얻습니다.',
        effect: {
          setCareer: 'public_servant',
          setCareerTitle: '서기 사무직',
          incomeDeltaMan: 2800,
          statsDelta: { literacy: 6, career: 5, health: 2 },
          investDepthDelta: 4,
          addFlags: ['public_track'],
          milestoneTag: '첫 사무직 입문',
          outcomeText: '매일 장부를 정리하고 도장을 찍으며 규칙적인 월급 생활을 시작했습니다.',
        },
      },
      {
        id: 'start_merchant_shop',
        label: '시장과 골목에서 작은 장사 밑천 굴려 보기',
        detail: '수입 변동은 크지만 수완을 키웁니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '시장 상인',
          incomeDeltaMan: 2600,
          cashDeltaMan: 150,
          statsDelta: { literacy: 5, career: 7, happiness: 3 },
          investDepthDelta: 5,
          milestoneTag: '장사 첫걸음',
          outcomeText: '새벽 도매시장을 오가며 내 힘으로 손님을 모으는 첫 장사를 열었습니다.',
        },
      },
      {
        id: 'start_factory_craft',
        label: '공장이나 기술 현장에 들어가 숙련공으로 출발하기',
        detail: '몸은 고되지만 꾸준히 벌이를 모읍니다.',
        effect: {
          setCareer: 'sme_office',
          setCareerTitle: '현장 기술공',
          incomeDeltaMan: 2700,
          statsDelta: { career: 6, health: 4, happiness: 2 },
          investDepthDelta: 0,
          milestoneTag: '현장 일터 출발',
          outcomeText: '기계와 연장을 다루며 정직하게 일당과 월급을 모으는 삶을 열었습니다.',
        },
      },
      {
        id: 'keep_studying_college',
        label: '전문학교나 대학 진학으로 더 큰 진로 노리기',
        detail: '당장 수입은 늦지만 전문 역량이 커집니다.',
        effect: {
          setCareer: 'student',
          setCareerTitle: '전문 학생',
          cashDeltaMan: -120,
          statsDelta: { career: 10, literacy: 6, happiness: 3 },
          investDepthDelta: 3,
          addFlags: ['top_university'],
          outcomeText: '당장 월급보다 더 깊은 공부를 택해 앞날의 선택지를 넓히기로 했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1965_youth_radio_books',
    category: 'youth',
    minAge: 11,
    maxAge: 15,
    minYear: 1955,
    maxYear: 1974,
    priority: 74,
    depthAffinity: 'everyday',
    title: '방과 후 라디오 방송과 동네 서점 골목',
    description:
      '학교를 마치고 돌아오는 길에 동네 서점과 문방구, 만화방이 나란히 보입니다. 주머니 속 작은 잔돈과 저녁 시간을 어떻게 쓸지 고릅니다.',
    choices: [
      {
        id: 'hist_radio_econ_news',
        label: '저녁마다 라디오 시사 방송과 신문 물가 기사 따라 읽기',
        detail: '세상 돌아가는 흐름과 셈 감각이 일찍 트입니다.',
        effect: {
          statsDelta: { literacy: 8, career: 4, happiness: 2 },
          investDepthDelta: 4,
          rippleLabel: '청소년기에 라디오와 신문으로 세상 물가를 익힘',
          outcomeText: '수출 소식과 쌀값 변동을 귀동냥하며 어른들 대화가 조금씩 이해되기 시작했습니다.',
        },
      },
      {
        id: 'hist_bookstore_study',
        label: '헌책방에서 영어 단어장과 참고서를 구해 시험 준비하기',
        detail: '상급학교 진학과 공부 실력을 다집니다.',
        effect: {
          cashDeltaMan: -10,
          statsDelta: { career: 8, literacy: 4, health: -1 },
          investDepthDelta: 1,
          outcomeText: '손때 묻은 참고서를 여러 번 펼쳐 보며 반에서 손꼽히는 성적을 유지했습니다.',
        },
      },
      {
        id: 'hist_comic_shop_friends',
        label: '만화방과 골목에서 친구들과 어울려 뛰고 웃기',
        detail: '체력과 밝은 교우 관계를 채웁니다.',
        effect: {
          cashDeltaMan: -5,
          statsDelta: { happiness: 10, health: 7 },
          investDepthDelta: -1,
          outcomeText: '동네 골목을 누비고 만화책을 돌려 보며 잊지 못할 학창 시절을 보냈습니다.',
        },
      },
      {
        id: 'hist_deliver_paper_save',
        label: '새벽 신문 돌리기와 동네 심부름으로 용돈을 모아 통장에 넣기',
        detail: '몸은 고되지만 저축 습관과 자립심이 커집니다.',
        effect: {
          cashDeltaMan: 35,
          statsDelta: { literacy: 5, career: 5, health: 2, happiness: 1 },
          investDepthDelta: 2,
          addFlags: ['teen_part_time', 'allowance_ledger'],
          outcomeText: '찬 새벽 공기를 가르며 번 첫 삯을 저금통장에 찍어 보며 뿌듯함을 느꼈습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1968_youth_industrial_dream',
    category: 'youth',
    minAge: 15,
    maxAge: 19,
    minYear: 1965,
    maxYear: 1974,
    priority: 78,
    depthAffinity: 'everyday',
    title: '산업화 초기 야간 상업학교와 공단 견습 갈림길',
    description:
      '수출 공장과 은행, 대도시 상권이 빠르게 커지고 있습니다. 앞으로 어떤 배움과 일터를 발판 삼을지 정해야 합니다.',
    choices: [
      {
        id: 'ind_commercial_bookkeeping',
        label: '상업학교와 주산 부기 자격으로 은행과 회사 회계 노리기',
        detail: '숫자와 장부 실무로 안정된 일자리를 준비합니다.',
        effect: {
          statsDelta: { literacy: 9, career: 6, health: -1 },
          investDepthDelta: 4,
          addFlags: ['allowance_ledger'],
          outcomeText: '주판알을 튕기며 부기 자격을 따내 은행과 상사 취업 문을 열었습니다.',
        },
      },
      {
        id: 'ind_factory_apprentice',
        label: '수출 공단과 기계 정비 현장에 들어가 일찍 급여 모으기',
        detail: '현장 기술과 종잣돈을 또래보다 먼저 쌓습니다.',
        effect: {
          cashDeltaMan: 160,
          statsDelta: { career: 9, literacy: 4, health: 4, happiness: 1 },
          investDepthDelta: 1,
          addFlags: ['vocational_early_start'],
          milestoneTag: '산업화 현장 입문',
          outcomeText: '기계 소리가 끊이지 않는 공단에서 밤낮으로 기술을 익혀 첫 목돈을 모았습니다.',
        },
      },
      {
        id: 'ind_night_highschool_college',
        label: '낮에는 일하고 밤에는 공부해 대학 진학의 꿈 이어 가기',
        detail: '체력은 빠듯하지만 더 큰 진로 사다리를 놓습니다.',
        effect: {
          cashDeltaMan: 25,
          statsDelta: { career: 10, literacy: 4, health: -3, happiness: 2 },
          investDepthDelta: 2,
          addFlags: ['top_university'],
          outcomeText: '졸린 눈을 비비며 야간 수업을 버텨 낸 끝에 대학 문턱을 밟았습니다.',
        },
      },
      {
        id: 'ind_family_shop_balance',
        label: '고향과 가족 곁에서 가게 일을 거들며 체력과 일상 지키기',
        detail: '무리한 상경 대신 안정된 생활 기반을 다집니다.',
        effect: {
          cashDeltaMan: 30,
          statsDelta: { happiness: 8, health: 6, career: 2 },
          investDepthDelta: -1,
          addFlags: ['stayed_hometown'],
          outcomeText: '가족과 밥상을 나누며 고향 상권에서 차분히 내 몫을 익혀 나갔습니다.',
        },
      },
    ],
  },

  // =========================================================================
  // Late Korean Empire & Colonial Era (1900 ~ 1944)
  // =========================================================================
  {
    id: 'hist_1905_currency_turmoil',
    category: 'market',
    minAge: 10,
    maxAge: 45,
    minYear: 1900,
    maxYear: 1924,
    priority: 92,
    depthAffinity: 'practical',
    title: '백동화 정리와 장터 화폐 혼란',
    description:
      '구화폐 교환 기준이 갑자기 바뀌며 상점마다 현금을 받지 않으려 합니다. 손에 쥔 돈의 가치가 하루아침에 흔들립니다.',
    choices: [
      {
        id: 'convert_to_gold_grain',
        label: '현금 일부를 금반지와 쌀 같은 현물로 바꾸어 두기',
        detail: '화폐 가치 하락을 실물로 막아 봅니다.',
        effect: (state) => {
          const shift = Math.min(state.cashMan, 600);
          return {
            cashDeltaMan: -shift,
            usStockDeltaMan: shift,
            statsDelta: { literacy: 9, happiness: 3, health: 1 },
            investDepthDelta: 5,
            rippleLabel: '화폐 혼란기에 금과 현물로 재산을 지킴',
            outcomeText: '종이돈 대신 손에 잡히는 금과 곡물로 바꿔 두며 혼란기를 버텨냈습니다.',
          };
        },
      },
      {
        id: 'wait_bank_exchange',
        label: '관청과 은행 교환 창구에서 정식 화폐로 바꾸기',
        detail: '손실은 있어도 법적 분쟁을 피합니다.',
        effect: {
          cashDeltaMan: -80,
          statsDelta: { health: 8, happiness: 8, literacy: 3 },
          investDepthDelta: 1,
          outcomeText: '긴 줄 끝에 일부 손해를 보았지만 안전한 신화폐로 정리해 마음을 놓았습니다.',
        },
      },
      {
        id: 'lend_to_merchants',
        label: '급전이 필요한 상인들에게 단기 자금을 빌려주고 이자 받기',
        detail: '높은 이자를 노리지만 떼일 위험도 큽니다.',
        effect: (state, _market, ctx) => {
          const stake = Math.min(state.cashMan, 500);
          return rollDeterministicOutcome({
            state,
            eventId: 'hist_1905_currency_turmoil',
            choiceId: 'lend_to_merchants',
            successProb: 0.62,
            ctx,
            preview: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              statsDelta: { literacy: 7, career: 6, happiness: 2 },
              investDepthDelta: 6,
            },
            success: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              windfallCashMan: Math.round(stake * 0.55),
              statsDelta: { literacy: 8, career: 6, happiness: 4 },
              investDepthDelta: 6,
              outcomeText:
                stake > 0
                  ? '급전을 갚아 온 상인들 덕분에 제법 두둑한 이자를 손에 쥐었습니다.'
                  : '내어 줄 여유 현금이 없어 장터 소문만 지켜보았습니다.',
            },
            failure: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: Math.round(stake * 0.45),
              statsDelta: { literacy: 6, career: 3, happiness: -3 },
              investDepthDelta: 4,
              outcomeText: zeroCashOr(
                stake,
                '도산한 가게가 생겨 원금 상당 부분을 돌려받지 못했습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'focus_daily_labor',
        label: '돈 굴리기 대신 본업 일감을 늘려 생계에 집중하기',
        detail: '시세 변동을 피하고 몸으로 버팁니다.',
        effect: {
          incomeDeltaMan: 340,
          statsDelta: { career: 9, health: 1, happiness: 2 },
          investDepthDelta: -1,
          outcomeText: '화폐 소동에 휘둘리지 않고 매일의 품삯과 일감을 지키며 넘겼습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1910_land_survey',
    category: 'life',
    minAge: 10,
    maxAge: 45,
    minYear: 1910,
    maxYear: 1928,
    priority: 90,
    depthAffinity: 'everyday',
    title: '토지조사사업과 땅문서 신고 기한',
    description:
      '정해진 기한 안에 서류를 내야 집터와 논밭 소유권을 인정받는다는 방이 붙었습니다. 복잡한 절차 탓에 동네가 술렁입니다.',
    choices: [
      {
        id: 'file_land_papers_promptly',
        label: '면사무소와 대서소를 찾아가 서류를 끝까지 챙겨 제출하기',
        detail: '수수료와 발품이 들지만 터전을 지킵니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 140),
          statsDelta: { literacy: 8, career: 5, happiness: 4, health: 2 },
          investDepthDelta: 2,
          addFlags: ['scam_cautious'],
          rippleLabel: '토지 서류를 끝까지 챙겨 문서 관리 습관을 들임',
          outcomeText: '며칠을 쫓아다닌 끝에 서류를 마쳐 집안의 작은 터전을 온전히 지켜냈습니다.',
        }),
      },
      {
        id: 'pool_village_joint_claim',
        label: '이웃들과 힘을 모아 공동으로 서류를 정리하고 비용 나누기',
        detail: '마을 유대와 비용 절감을 함께 얻습니다.',
        effect: {
          statsDelta: { happiness: 8, health: 5, literacy: 3 },
          investDepthDelta: 1,
          outcomeText: '이웃끼리 글 아는 사람을 중심으로 서류를 도우며 어려운 고비를 넘겼습니다.',
        },
      },
      {
        id: 'buy_neighbor_land_cheap',
        label: '급하게 팔려는 이웃 땅이나 집터를 모아 둔 돈으로 매입하기',
        detail: '큰 자산이 될 수 있지만 현금이 묶입니다.',
        effect: (state) => {
          const cost = Math.min(state.cashMan, 1200);
          return cost >= 400
            ? {
                cashDeltaMan: -cost,
                krStockDeltaMan: cost,
                incomeDeltaMan: 320,
                statsDelta: { literacy: 9, career: 7, happiness: 3 },
                investDepthDelta: 6,
                milestoneTag: '근대 땅터 매입',
                outcomeText: '모아 둔 밑천으로 작은 터전을 사들여 장기 기반을 마련했습니다.',
              }
            : {
                windfallCashMan: 180,
                statsDelta: { literacy: 8, career: 5, happiness: 4 },
                investDepthDelta: 2,
                outcomeText: '밑천이 넉넉하지 않아 매입은 접고 가족 생계비부터 지켰습니다.',
              };
        },
      },
      {
        id: 'leave_farming_for_city',
        label: '땅에 매이지 않고 읍내나 도시에서 기술로 밥벌이 찾기',
        detail: '농촌을 떠나 도시 임금 생활로 옮깁니다.',
        effect: {
          incomeDeltaMan: 420,
          statsDelta: { career: 8, health: 1, happiness: 4 },
          investDepthDelta: 0,
          outcomeText: '소작과 서류 다툼에서 벗어나 도시 상권에서 새로운 일자리를 구했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1919_march_first',
    category: 'life',
    minAge: 12,
    maxAge: 75,
    minYear: 1919,
    maxYear: 1924,
    priority: 95,
    depthAffinity: 'everyday',
    title: '만세 소리가 울린 봄과 닫힌 상점 문',
    description:
      '장터와 종로 거리마다 만세 함성이 퍼지고 상점들이 문을 닫았습니다. 거리로 나설지, 다친 이웃을 도울지, 가족을 지킬지 마음이 무겁습니다.',
    choices: [
      {
        id: 'close_shop_join_crowd',
        label: (state) =>
          state.age < 19
            ? '책가방을 내려놓고 이웃들과 거리로 나가 뜻을 보태기'
            : '일터를 접고 이웃들과 함께 거리로 나가 뜻을 보태기',
        detail: '생계 손실과 위험을 감수하지만 자긍심이 남습니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, state.age < 19 ? 40 : 140),
          statsDelta: { happiness: 11, career: 4, literacy: 3, health: -2 },
          investDepthDelta: 0,
          milestoneTag: '1919년 봄의 기억',
          rippleLabel: '격변의 봄에 이웃과 뜻을 함께함',
          outcomeText:
            state.age < 19
              ? '어린 나이에도 거리로 나가 이웃과 마음을 모은 기억이 평생 자긍심으로 남았습니다.'
              : '며칠 장사를 쉬고 위험도 감수했지만 평생 잊지 못할 자긍심이 가슴에 남았습니다.',
        }),
      },
      {
        id: 'shelter_wounded_neighbors',
        label: '집과 가게 뒤편에서 다친 이웃들을 조용히 돌보고 숨겨 주기',
        detail: '위험 속에서도 사람들을 살려 냅니다.',
        effect: {
          statsDelta: { happiness: 9, health: 2, literacy: 2 },
          investDepthDelta: 0,
          outcomeText: '조용히 약과 밥을 나누어 주며 동네 사람들과 깊은 신뢰를 쌓았습니다.',
        },
      },
      {
        id: 'protect_family_livelihood',
        label: (state) =>
          state.age < 19
            ? '집으로 돌아와 가족과 살림을 조용히 지키기'
            : '어린 가족을 지키기 위해 조용히 집안과 생계를 챙기기',
        detail: '가족의 안전과 생계를 최우선에 둡니다.',
        effect: {
          cashDeltaMan: 160,
          statsDelta: { health: 6, happiness: 5, career: 4, literacy: 2 },
          investDepthDelta: 1,
          outcomeText: '흉흉한 분위기 속에서 가족이 다치지 않도록 문단속과 양식을 먼저 지켰습니다.',
        },
      },
      {
        id: 'support_local_goods_movement',
        label: '국산품과 우리 상점을 이용하는 생활 운동에 동참하기',
        detail: '일상 소비와 자립 의식을 함께 세웁니다.',
        effect: {
          statsDelta: { literacy: 5, career: 4, happiness: 5 },
          investDepthDelta: 2,
          outcomeText: '우리 손으로 만든 물건을 아껴 쓰며 자립 경제를 고민하기 시작했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1920_gyeongseong_trade',
    category: 'career',
    minAge: 20,
    maxAge: 62,
    minYear: 1915,
    maxYear: 1936,
    priority: 76,
    depthAffinity: 'practical',
    title: '경성과 개항장 상권의 새로운 장사 기회',
    description:
      '철도역을 중심으로 포목과 잡화, 인쇄소 일감이 빠르게 늘고 있습니다. 지금 자리에서 버틸지, 상권에 뛰어들지 갈림길입니다.',
    choices: [
      {
        id: 'open_small_drygoods_shop',
        label: '모아 둔 밑천으로 작은 포목과 잡화 가게를 열기',
        detail: '장사가 자리 잡으면 소득이 크게 늡니다.',
        effect: (state, _market, ctx) => {
          const capital = Math.min(state.cashMan, 900);
          return rollDeterministicOutcome({
            state,
            eventId: 'hist_1920_gyeongseong_trade',
            choiceId: 'open_small_drygoods_shop',
            successProb: 0.56,
            ctx,
            preview: {
              cashDeltaMan: -capital,
              krStockDeltaMan: capital,
              incomeDeltaMan: 400,
              statsDelta: { career: 9, literacy: 5, happiness: 3 },
              investDepthDelta: 5,
            },
            success: {
              cashDeltaMan: -capital,
              krStockDeltaMan: capital,
              incomeDeltaMan: 650,
              statsDelta: { career: 9, literacy: 6, happiness: 5 },
              investDepthDelta: 5,
              setCareer: 'startup_founder',
              setCareerTitle: '상점 주인',
              milestoneTag: '도심 상점 개업',
              outcomeText: '목 좋은 골목에 연 가게에 단골이 늘며 살림이 한층 넉넉해졌습니다.',
            },
            failure: {
              cashDeltaMan: -capital,
              krStockDeltaMan: Math.round(capital * 0.45),
              statsDelta: { career: 4, literacy: 4, happiness: -4 },
              investDepthDelta: 3,
              outcomeText: '외상값이 밀리고 임대료가 무거워 기대만큼 수익을 남기지 못했습니다.',
            },
          });
        },
      },
      {
        id: 'join_modern_printing_company',
        label: '신문사나 인쇄소, 철도국 같은 월급 일자리에 들어가기',
        detail: '안정적인 급여와 최신 문물을 익힙니다.',
        effect: {
          setCareer: 'sme_office',
          setCareerTitle: '근대 직장인',
          incomeDeltaMan: 440,
          statsDelta: { career: 8, literacy: 5, health: 4, happiness: 2 },
          investDepthDelta: 2,
          outcomeText: '규칙적인 급여를 받으며 새로운 기술과 소식을 빠르게 접했습니다.',
        },
      },
      {
        id: 'save_deposit_steady',
        label: '큰 모험 대신 저축과 금을 조금씩 모아 집터 노리기',
        detail: '흔들리지 않는 안전 기반을 쌓습니다.',
        effect: {
          statsDelta: { literacy: 4, health: 8, happiness: 8 },
          investDepthDelta: 2,
          addFlags: ['safety_first'],
          outcomeText: '무리한 확장을 피하고 매달 남는 돈을 차곡차곡 쌓아 두었습니다.',
        },
      },
      {
        id: 'partner_wholesale_grain',
        label: '동업자와 함께 지방 곡물을 도심으로 잇는 중개 거래하기',
        detail: '유통 감각을 키우지만 시세 변동을 탑니다.',
        effect: (state) => {
          const move = Math.min(state.cashMan, 600);
          return {
            cashDeltaMan: -move,
            krStockDeltaMan: move,
            statsDelta: { literacy: 9, career: 5, happiness: 1, health: -1 },
            investDepthDelta: 6,
            outcomeText: '철도 운임과 시세 차이를 계산하며 유통의 원리를 몸으로 익혔습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'hist_1929_great_depression',
    category: 'market',
    minAge: 18,
    maxAge: 70,
    minYear: 1929,
    maxYear: 1934,
    priority: 95,
    depthAffinity: 'practical',
    title: '세계 대공황과 반토막 난 쌀값',
    description:
      '바다 건너에서 시작된 불황이 조선 장터까지 덮쳤습니다. 쌀값과 공산품 가격이 곤두박질치며 빚진 집들이 줄줄이 무너집니다.',
    choices: [
      {
        id: 'cut_debt_tighten_belt',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '지출을 줄이고 빚부터 갚으며 긴 겨울 버티기'
            : '지출을 바짝 줄이고 현금과 곡식을 아끼며 버티기',
        detail: '고단하지만 파탄을 막고 신용을 지킵니다.',
        effect: (state) => {
          const repay = Math.min(state.cashMan, state.otherDebtMan + state.mortgageDebtMan, 800);
          return {
            cashDeltaMan: -repay,
            debtDeltaMan: -repay,
            livingCostDeltaMan: -150,
            statsDelta: { literacy: 7, health: -2, happiness: 1 },
            investDepthDelta: 3,
            rippleLabel: '대공황 불황을 절약과 부채 정리로 버텨 냄',
            outcomeText:
              repay > 0
                ? '허리띠를 졸라매고 빚을 덜어내며 불황의 바닥을 무사히 건넜습니다.'
                : '허리띠를 졸라매고 생활비를 줄이며 불황의 바닥을 무사히 건넜습니다.',
          };
        },
      },
      {
        id: 'buy_cheap_land_grain',
        label: '헐값에 나온 논밭이나 상점 지분을 현금으로 사 두기',
        detail: '현금 여력이 있다면 회복기에 큰 도약이 됩니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 900);
          return buy >= 350
            ? {
                cashDeltaMan: -buy,
                krStockDeltaMan: buy,
                statsDelta: { literacy: 8, career: 3, happiness: 1 },
                investDepthDelta: 7,
                addFlags: ['crash_buyer'],
                milestoneTag: '대공황 저점 매입',
                outcomeText: '모두가 내놓던 시기에 현금으로 알짜 터전을 사 두어 회복기를 앞당겼습니다.',
              }
            : {
                statsDelta: { literacy: 4, health: 2 },
                investDepthDelta: 2,
                outcomeText: '현금 여력이 얇아 매입은 포기하고 생계비 방어에 집중했습니다.',
              };
        },
      },
      {
        id: 'hold_gold_safe',
        label: '불안한 거래를 멈추고 금과 현금만 쥐고 관망하기',
        detail: '원금과 마음의 평온을 지킵니다.',
        effect: {
          setAllocation: { cashPct: 55, krStockPct: 10, usStockPct: 35, highRiskPct: 0 },
          statsDelta: { health: 6, happiness: 5, literacy: 4 },
          investDepthDelta: 0,
          outcomeText: '위험한 외상 거래를 끊고 금과 현금 중심으로 조용히 불황을 넘겼습니다.',
        },
      },
      {
        id: 'help_neighbors_barter',
        label: '현금 대신 품앗이와 물물교환으로 동네 살림 이어 가기',
        detail: '돈이 마른 시절에도 사람과 식탁을 지킵니다.',
        effect: {
          statsDelta: { happiness: 7, health: 3, career: 2 },
          investDepthDelta: -1,
          outcomeText: '돈이 돌지 않던 해에 이웃과 곡식과 일손을 나누며 따뜻한 정을 쌓았습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1937_wartime_ration',
    category: 'life',
    minAge: 18,
    maxAge: 78,
    minYear: 1937,
    maxYear: 1944,
    priority: 94,
    depthAffinity: 'everyday',
    title: '전시 배급표와 공출이 시작된 겨울',
    description:
      '쌀과 광목이 배급제로 묶이고 놋그릇까지 공출하라는 통지가 내려옵니다. 돈이 있어도 살 물건이 귀해졌습니다.',
    choices: [
      {
        id: 'secure_food_and_health',
        label: '현금 일부를 식량과 땔감, 가족 약재 비축에 먼저 쓰기',
        detail: '당장 생존과 가족 건강을 지킵니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 350),
          statsDelta: { health: 8, happiness: 5, literacy: 2 },
          investDepthDelta: 0,
          rippleLabel: '전시 배급 시기에 가족 식량과 건강을 지켜 냄',
          outcomeText: '종이돈보다 식량과 땔감을 먼저 챙겨 가족 모두가 굶지 않고 겨울을 났습니다.',
        }),
      },
      {
        id: 'keep_gold_hidden_reserve',
        label: '작은 금붙이와 귀중품을 비상용으로 따로 보관하기',
        detail: '화폐 붕괴에 대비한 최후의 안전판입니다.',
        effect: (state) => {
          const move = Math.min(state.cashMan, 500);
          return {
            cashDeltaMan: -move,
            usStockDeltaMan: move,
            statsDelta: { literacy: 6, health: 1 },
            investDepthDelta: 4,
            outcomeText: '부피가 작고 어디서든 통하는 금붙이를 비상금으로 숨겨 두었습니다.',
          };
        },
      },
      {
        id: 'work_essential_craft',
        label: '철도나 병원, 기술 현장 일자리를 지켜 동원을 피하기',
        detail: '필수 기술 인력으로 가족 곁에 남습니다.',
        effect: {
          incomeDeltaMan: 260,
          statsDelta: { career: 7, health: -3, happiness: 3 },
          investDepthDelta: 0,
          outcomeText: '손에 익은 기술 덕분에 멀리 끌려가지 않고 가족 곁에서 생계를 이어 갔습니다.',
        },
      },
      {
        id: 'relocate_quiet_countryside',
        label: '도심 공습과 통제를 피해 친척 있는 시골로 거처를 옮기기',
        detail: '소득은 줄지만 식량과 안전을 확보합니다.',
        effect: {
          setRegion: 'rural_town',
          incomeMultiplier: 0.88,
          statsDelta: { health: 9, happiness: 6 },
          investDepthDelta: -1,
          outcomeText: '시골 텃밭에 감자와 보리를 심으며 전시의 거친 파도를 조용히 피했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_colonial_craft_guild',
    category: 'career',
    minAge: 22,
    maxAge: 58,
    minYear: 1900,
    maxYear: 1944,
    priority: 52,
    depthAffinity: 'everyday',
    title: '손기술 공방 독립과 월급 일자리 갈림길',
    description:
      '몇 해 일하며 익힌 기술이 제법 손에 붙었습니다. 가게 한 칸을 빌려 독립할지, 큰 작업장에서 자리를 굳힐지 선택합니다.',
    choices: [
      {
        id: 'open_craft_workshop',
        label: '작은 공방을 열어 내 이름으로 주문받기',
        detail: '단골이 붙으면 자유와 수입이 함께 커집니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '독립 기술 장인',
          incomeDeltaMan: 480,
          statsDelta: { career: 8, happiness: 5, health: -2 },
          investDepthDelta: 1,
          addFlags: ['freelance_veteran'],
          outcomeText: '솜씨 좋다는 입소문이 동네에 퍼지며 나만의 단골 손님이 생겼습니다.',
        },
      },
      {
        id: 'become_foreman_steady',
        label: '큰 작업장의 반장으로 남아 안정된 월급 받기',
        detail: '부침 없이 꾸준히 가계를 꾸립니다.',
        effect: {
          incomeDeltaMan: 380,
          statsDelta: { career: 6, health: 7, happiness: 6, literacy: 3 },
          investDepthDelta: 0,
          outcomeText: '후배들을 가르치며 안정적인 급여로 가족 살림을 받쳤습니다.',
        },
      },
      {
        id: 'learn_bookkeeping_side',
        label: '저녁마다 야학에서 부기와 상업 계산을 더 익히기',
        detail: '체력은 들지만 더 큰 일의 문을 엽니다.',
        effect: {
          statsDelta: { literacy: 8, career: 5, health: -3 },
          investDepthDelta: 5,
          outcomeText: '낮에는 일하고 밤에는 장부 계산을 익히며 눈높이를 한 단계 높였습니다.',
        },
      },
      {
        id: 'spend_time_with_family',
        label: '무리한 확장 대신 가족과 저녁 식탁을 지키기',
        detail: '행복과 건강이 깊어집니다.',
        effect: {
          statsDelta: { happiness: 9, health: 6 },
          investDepthDelta: -1,
          outcomeText: '큰돈은 아니어도 매일 가족과 웃으며 하루를 마치는 일상을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_colonial_family_farm',
    category: 'life',
    minAge: 20,
    maxAge: 62,
    minYear: 1900,
    maxYear: 1944,
    priority: 48,
    depthAffinity: 'everyday',
    title: '흉년과 소작료 부담이 겹친 가을',
    description:
      '긴 장마 끝에 추수량이 예년보다 크게 줄었습니다. 집안 어른들과 함께 올겨울을 어떻게 넘길지 머리를 맞댑니다.',
    choices: [
      {
        id: 'negotiate_rent_defer',
        label: '지주와 만나 내년 풍작 때 나누어 갚기로 사정을 설명하기',
        detail: '당장 빚을 줄이고 식량을 지킵니다.',
        effect: {
          statsDelta: { career: 4, literacy: 4, happiness: 3 },
          investDepthDelta: 1,
          outcomeText: '정중하지만 또렷하게 사정을 설명해 당장 내야 할 몫을 절반 미뤘습니다.',
        },
      },
      {
        id: 'winter_straw_craft_side',
        label: '겨울 내내 가마니와 짚신 부업으로 부족한 돈 메우기',
        detail: '고되지만 빚 없이 겨울을 넘깁니다.',
        effect: {
          cashDeltaMan: 260,
          statsDelta: { health: -1, career: 6, literacy: 4, happiness: 2 },
          investDepthDelta: 0,
          outcomeText: '손이 트도록 부업을 이어 가며 봄까지 빚 한 푼 지지 않고 버텨냈습니다.',
        },
      },
      {
        id: 'borrow_high_interest_rice',
        label: '급한 대로 곡식과 생활비를 빌려 가족부터 먹이기',
        detail: '당장 굶주림은 막지만 이자 부담이 남습니다.',
        effect: {
          debtDeltaMan: 450,
          statsDelta: { health: 6, happiness: 4, literacy: -2 },
          investDepthDelta: 0,
          outcomeText: '가족 건강을 먼저 지켰지만 다음 해 갚아야 할 장리쌀 빚이 어깨에 남았습니다.',
        },
      },
      {
        id: 'move_coastal_port_work',
        label: '부산 인천 같은 항구 도시 하역과 상점 일자리로 옮기기',
        detail: '새로운 일터에서 현금 벌이를 시작합니다.',
        effect: {
          setRegion: 'regional_metro',
          incomeDeltaMan: 340,
          statsDelta: { career: 6, health: -2, happiness: 2 },
          investDepthDelta: 1,
          outcomeText: '항구 도시의 활기찬 일터에서 현금 벌이를 시작하며 가계에 숨통이 트였습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_colonial_gold_stash',
    category: 'market',
    minAge: 24,
    maxAge: 68,
    minYear: 1915,
    maxYear: 1944,
    priority: 50,
    depthAffinity: 'practical',
    title: '종이돈 대신 금반지와 땅을 권하는 어른들',
    description:
      '물가가 흔들릴 때마다 동네 어른들은 종이돈만 믿지 말고 금이나 땅에 나누어 두라고 조언합니다.',
    choices: [
      {
        id: 'buy_gold_rings_steady',
        label: '여유 현금 일부를 금붙이와 은화로 나누어 보관하기',
        detail: '격변기 구매력을 지켜 주는 방패가 됩니다.',
        effect: (state) => {
          const amt = Math.min(state.cashMan, 550);
          return {
            cashDeltaMan: -amt,
            usStockDeltaMan: amt,
            statsDelta: { literacy: 9, happiness: 4, health: 2 },
            investDepthDelta: 4,
            outcomeText: '조금씩 사 모은 금반지가 세월이 흐를수록 든든한 비상 자산이 되었습니다.',
          };
        },
      },
      {
        id: 'save_postal_deposit',
        label: '우편저금과 은행 통장에 안전하게 저축해 두기',
        detail: '보관 걱정은 없지만 물가 변동에 약합니다.',
        effect: {
          statsDelta: { health: 7, happiness: 6, literacy: 4 },
          investDepthDelta: 0,
          addFlags: ['safety_first'],
          outcomeText: '도둑 맞을 걱정 없는 통장에 넣어 두고 마음을 편히 가졌습니다.',
        },
      },
      {
        id: 'invest_local_mill',
        label: '동네 정미소나 양조장 공동 지분에 소액 보태기',
        detail: '지역 실물 사업 수익을 나눠 갖습니다.',
        effect: (state) => {
          const amt = Math.min(state.cashMan, 650);
          return {
            cashDeltaMan: -amt,
            krStockDeltaMan: amt,
            statsDelta: { literacy: 5, career: 6 },
            investDepthDelta: 6,
            outcomeText: '매일 쌀을 찧는 정미소 지분에서 해마다 소소한 배당이 돌아왔습니다.',
          };
        },
      },
      {
        id: 'spend_kids_education',
        label: '재산 불리기보다 집안 식구들 배움과 건강에 쓰기',
        detail: '사람에게 투자하는 선택입니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 300),
          statsDelta: { happiness: 9, health: 5, career: 3 },
          investDepthDelta: -1,
          outcomeText: '금붙이보다 가족의 배움과 건강을 먼저 챙기며 마음이 풍족해졌습니다.',
        }),
      },
    ],
  },

  // =========================================================================
  // Liberation, 6.25 War 3-Step Chain & Post-War Recovery (1945 ~ 1964)
  // =========================================================================
  {
    id: 'hist_1945_liberation_property',
    category: 'market',
    minAge: 18,
    maxAge: 75,
    minYear: 1945,
    maxYear: 1949,
    priority: 96,
    depthAffinity: 'practical',
    title: '1945년 광복과 치솟는 물가, 비어 있는 점포들',
    description:
      '감격스러운 광복을 맞았지만 화폐가 쏟아지며 물가가 무섭게 오릅니다. 일본인이 남기고 간 집과 점포 관리권이 곳곳에서 논의됩니다.',
    choices: [
      {
        id: 'secure_shop_lease',
        label: '적법한 절차를 밟아 비어 있는 작은 점포 관리권 신청하기',
        detail: '새 나라에서 내 일터를 잡을 기회입니다.',
        effect: (state) => {
          const cost = Math.min(state.cashMan, 800);
          return {
            cashDeltaMan: -cost,
            krStockDeltaMan: cost,
            incomeDeltaMan: 500,
            statsDelta: { career: 8, literacy: 5, happiness: 4 },
            investDepthDelta: 4,
            milestoneTag: '해방 직후 점포 확보',
            rippleLabel: '광복 직후 새 일터와 상권을 일굼',
            outcomeText: '혼란 속에서도 정식 절차를 밟아 작은 가게를 맡아 새 출발을 열었습니다.',
          };
        },
      },
      {
        id: 'hold_real_goods_against_inflation',
        label: '치솟는 물가를 보고 현금을 금과 생필품으로 바꾸기',
        detail: '초인플레이션에서 구매력을 방어합니다.',
        effect: (state) => {
          const move = Math.min(state.cashMan, 650);
          return {
            cashDeltaMan: -move,
            usStockDeltaMan: move,
            statsDelta: { literacy: 8, happiness: 2 },
            investDepthDelta: 6,
            outcomeText: '하루가 다르게 뛰는 물가 속에서 현물과 금으로 살림의 가치를 지켰습니다.',
          };
        },
      },
      {
        id: 'join_public_rebuilding',
        label: '새 학교와 행정 기관, 철도 복구 일에 뛰어들기',
        detail: '안정된 공직 기반과 보람을 얻습니다.',
        effect: {
          setCareer: 'public_servant',
          setCareerTitle: '해방기 공직자',
          incomeDeltaMan: 380,
          statsDelta: { career: 6, happiness: 7, health: 2 },
          investDepthDelta: 0,
          addFlags: ['public_track'],
          outcomeText: '새 나라의 행정과 학교를 세우는 일에 보람을 느끼며 자리를 잡았습니다.',
        },
      },
      {
        id: 'return_hometown_reunite',
        label: '흩어졌던 가족들과 고향에 모여 평온하게 살림 꾸리기',
        detail: '혼란기 속에서 가족의 안전을 먼저 챙깁니다.',
        effect: {
          statsDelta: { happiness: 10, health: 6 },
          investDepthDelta: -1,
          outcomeText: '오랜만에 한자리에 모인 가족들과 웃으며 새 시대의 첫해를 맞았습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1948_land_reform',
    category: 'life',
    minAge: 20,
    maxAge: 75,
    minYear: 1948,
    maxYear: 1949,
    priority: 86,
    depthAffinity: 'everyday',
    title: '농지개혁 논의와 내 땅의 꿈',
    description:
      '농사짓는 사람이 자기 땅을 갖게 된다는 농지개혁 소식이 전국에 퍼졌습니다. 앞으로 농촌에 뿌리내릴지 도시로 갈지 갈림길입니다.',
    choices: [
      {
        id: 'claim_own_farmland',
        label: '분배 농지를 신청해 내 이름의 터전을 일구기',
        detail: '고되지만 내 땅과 집을 세우는 출발점입니다.',
        effect: {
          buyHome: { priceMultiplier: 0.45, ltvRatio: 0.25 },
          statsDelta: { happiness: 8, health: 4, career: 3 },
          investDepthDelta: 1,
          addFlags: ['bought_home'],
          milestoneTag: '농지개혁 터전 마련',
          outcomeText: '평생 남의 땅만 부치던 설움을 털고 처음으로 내 이름의 터전을 얻었습니다.',
        },
      },
      {
        id: 'trade_land_bond_for_business',
        label: '지주 증권이나 자금을 도심 상공업 밑천으로 돌리기',
        detail: '농업에서 상공업으로 체질을 바꿉니다.',
        effect: (state) => {
          const shift = Math.min(state.cashMan, 700);
          return {
            cashDeltaMan: -shift,
            krStockDeltaMan: shift,
            statsDelta: { literacy: 7, career: 6 },
            investDepthDelta: 6,
            outcomeText: '앞으로는 공장과 상업의 시대가 온다고 보고 도심 사업에 밑천을 옮겼습니다.',
          };
        },
      },
      {
        id: 'educate_children_first',
        label: '땅보다 자식과 동생 공부시키는 데 먼저 힘쓰기',
        detail: '다음 세대의 역량을 키웁니다.',
        effect: {
          statsDelta: { happiness: 7, career: 4, health: 2 },
          investDepthDelta: 0,
          outcomeText: '배워야 산다는 믿음으로 집안 식구들 학비부터 빠짐없이 챙겼습니다.',
        },
      },
      {
        id: 'keep_cash_flexible',
        label: '세상이 아직 어수선하니 언제든 움직일 수 있게 현금 쥐기',
        detail: '유동성을 지켜 다가올 위기에 대비합니다.',
        effect: {
          windfallCashMan: 260,
          statsDelta: { literacy: 8, health: 5, happiness: 5, career: 3 },
          investDepthDelta: 3,
          outcomeText: '큰돈을 한곳에 묶지 않고 비상용 자금을 손에 쥔 채 정세를 살폈습니다.',
        },
      },
    ],
  },
  // --- 1950 Korean War 3-Step Multi-Stage Chain (delayYears = 0) ---
  {
    id: 'hist_1950_korean_war_s1',
    category: 'life',
    minAge: 14,
    maxAge: 85,
    minYear: 1950,
    maxYear: 1951,
    priority: 100,
    depthAffinity: 'everyday',
    title: '1950년 6월 새벽 포성과 피난 길 1단계',
    description:
      '북쪽에서 포성이 울리고 라디오 방송이 끊겼습니다. 짐을 꾸려 남쪽으로 내려갈지, 가족과 무엇을 챙겨 나설지 지금 당장 정해야 합니다.',
    choices: [
      {
        id: 'war_pack_gold_food_south',
        label: '금붙이와 비상 식량만 챙겨 가족과 즉시 남쪽으로 떠나기',
        detail: '세간은 잃지만 가족 생명과 비상 자산을 지킵니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 280),
          statsDelta: { health: 2, literacy: 8, happiness: 3 },
          addFlags: ['survived_korean_war', 'war_refugee_south'],
          chainNextEventId: 'hist_1950_korean_war_s2',
          milestoneTag: '6.25 남행 피난',
          rippleLabel: '6.25 피난 길에서 가족과 비상금을 챙겨 내려옴',
          outcomeText: '짐을 최소화하고 가족 손을 놓지 않은 채 남행 기차와 국도에 몸을 실었습니다.',
        }),
      },
      {
        id: 'war_help_elderly_slow_evac',
        label: '거동이 불편한 어르신과 이웃까지 챙겨 천천히 피난하기',
        detail: '체력 소모가 크지만 가족과 이웃을 끝까지 지킵니다.',
        effect: {
          statsDelta: { health: -3, happiness: 9, career: 2 },
          addFlags: ['survived_korean_war', 'family_care_pillar'],
          chainNextEventId: 'hist_1950_korean_war_s2',
          outcomeText: '발걸음은 더뎠지만 끝내 가족 누구 하나 잃지 않고 남쪽 피난지에 닿았습니다.',
        },
      },
      {
        id: 'war_stay_hide_hometown',
        label: '먼 길 대신 고향 뒷산과 친척 집에서 전선이 지나가길 버티기',
        detail: '집터와 비축 곡식을 지키지만 극심한 긴장과 굶주림을 견딥니다.',
        effect: {
          windfallCashMan: 260,
          livingCostDeltaMan: -120,
          statsDelta: { health: -3, literacy: 6, career: 5, happiness: 2 },
          addFlags: ['survived_korean_war'],
          chainNextEventId: 'hist_1950_korean_war_s2',
          outcomeText: '밤낮으로 숨죽이며 버틴 끝에 고향 땅의 양식과 터전을 지켜 내고 다음 국면을 맞았습니다.',
        },
      },
      {
        id: 'war_volunteer_logistics',
        label: '군 보급이나 구호 수송 일에 나서 가족 식량 배급 확보하기',
        detail: '위험은 크지만 가족 생계와 보급을 챙깁니다.',
        effect: {
          cashDeltaMan: 260,
          statsDelta: { career: 9, literacy: 2, health: -4, happiness: 2 },
          addFlags: ['survived_korean_war'],
          chainNextEventId: 'hist_1950_korean_war_s2',
          outcomeText: '위험한 수송길을 오가며 가족이 굶지 않을 식량을 구해 왔습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1950_korean_war_s2',
    category: 'life',
    minAge: 14,
    maxAge: 85,
    minYear: 1950,
    maxYear: 1953,
    isCrisisSubStep: true,
    priority: 100,
    depthAffinity: 'everyday',
    title: '피난지 판자촌과 국제시장의 생계 2단계',
    description:
      '부산과 대구 피난지에는 전국에서 몰려든 사람들로 발 디딜 틈이 없습니다. 당장 내일 밥벌이를 어떻게 이어 갈지 결정합니다.',
    choices: [
      {
        id: 'war_market_stall_hustle',
        label: '국제시장과 부두 근처에서 구호 물품과 먹거리 노점 열기',
        detail: '밑천 없이도 현금 흐름을 만듭니다.',
        effect: {
          cashDeltaMan: 260,
          statsDelta: { career: 6, literacy: 5, health: -2 },
          investDepthDelta: 2,
          chainNextEventId: 'hist_1950_korean_war_s3',
          outcomeText: '국수와 잡화를 팔며 피난지 한복판에서 꺾이지 않는 생활력을 증명했습니다.',
        },
      },
      {
        id: 'war_port_labor_steady',
        label: '부두 하역과 미군 부대 인근 일감으로 매일 품삯 벌기',
        detail: '고되지만 매일 식량을 사 올 현금을 쥡니다.',
        effect: {
          cashDeltaMan: 380,
          statsDelta: { health: -1, career: 7, happiness: 3 },
          investDepthDelta: 0,
          chainNextEventId: 'hist_1950_korean_war_s3',
          outcomeText: '새벽부터 부두에서 땀 흘리며 판자촌 가족의 저녁상을 지켜냈습니다.',
        },
      },
      {
        id: 'war_teach_children_tent',
        label: '천막 학교에서 아이들을 가르치며 배움의 끈을 잇기',
        detail: '돈은 적어도 지역 사회의 존경과 보람을 얻습니다.',
        effect: {
          statsDelta: { happiness: 7, career: 3, health: 1 },
          investDepthDelta: 0,
          chainNextEventId: 'hist_1950_korean_war_s3',
          outcomeText: '포화 속에서도 칠판을 세우고 아이들을 가르치며 내일을 준비했습니다.',
        },
      },
      {
        id: 'war_barter_gold_currency',
        label: '지켜 온 금붙이와 달러를 시세에 맞춰 식량과 밑천으로 바꾸기',
        detail: '위기 때 실물 자산의 힘을 실감합니다.',
        effect: {
          cashDeltaMan: 320,
          statsDelta: { literacy: 7, happiness: 2 },
          investDepthDelta: 4,
          chainNextEventId: 'hist_1950_korean_war_s3',
          outcomeText: '피난길에 챙긴 작은 금붙이가 가족을 살리고 재기 밑천이 되었습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1950_korean_war_s3',
    category: 'life',
    minAge: 14,
    maxAge: 85,
    minYear: 1950,
    maxYear: 1953,
    isCrisisSubStep: true,
    priority: 100,
    depthAffinity: 'everyday',
    title: '휴전 소식과 폐허 위의 재건 첫걸음 3단계',
    description:
      '마침내 포성이 멎었습니다. 잿더미가 된 고향과 서울로 돌아갈지, 피난지에 정착할지 전후 새 삶을 결정합니다.',
    choices: [
      {
        id: 'war_return_seoul_rebuild',
        label: '폐허가 된 서울로 돌아가 빈 터와 상권을 다시 세우기',
        detail: '힘겹지만 전후 복구의 중심에 섭니다.',
        effect: {
          setRegion: 'seoul_other',
          incomeDeltaMan: 350,
          statsDelta: { career: 8, literacy: 4, health: -2, happiness: 4 },
          investDepthDelta: 2,
          milestoneTag: '전후 서울 재건',
          rippleLabel: '전쟁 뒤 폐허에서 다시 터전을 세움',
          outcomeText: '벽돌을 한 장씩 쌓듯 무너진 도시에서 가족의 새 출발을 열었습니다.',
        },
      },
      {
        id: 'war_settle_busan_daegu',
        label: '기반을 닦아 둔 부산 대구 피난지에 그대로 뿌리내리기',
        detail: '이미 일군 손님과 거처를 유지합니다.',
        effect: {
          setRegion: 'regional_metro',
          incomeDeltaMan: 300,
          statsDelta: { happiness: 7, health: 4, career: 4 },
          investDepthDelta: 1,
          outcomeText: '피난 시절 맺은 인연과 장사 터전을 지켜 남부 대도시에 정착했습니다.',
        },
      },
      {
        id: 'war_return_hometown_farm',
        label: '고향으로 돌아가 무너진 집과 논밭을 가족과 함께 고치기',
        detail: '소박하지만 마음 편한 터전을 되찾습니다.',
        effect: {
          setRegion: 'rural_town',
          statsDelta: { health: 7, happiness: 8, career: 2 },
          investDepthDelta: 0,
          outcomeText: '오랜만에 마신 고향 우물물과 함께 무너진 담장을 다시 세웠습니다.',
        },
      },
      {
        id: 'war_pool_capital_reconstruction',
        label: '동업자들과 힘을 모아 제분 목재 같은 복구 물자 사업 시작하기',
        detail: '복구 수요를 잡아 큰 도약을 노립니다.',
        effect: (state) => {
          const cap = Math.min(state.cashMan, 700);
          return {
            cashDeltaMan: -cap,
            krStockDeltaMan: cap,
            incomeDeltaMan: 450,
            statsDelta: { career: 7, literacy: 6, health: -2 },
            investDepthDelta: 5,
            outcomeText: '전국 곳곳에 집과 다리를 다시 짓는 복구 수요 속에서 사업 기반을 잡았습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'hist_1953_currency_reform',
    category: 'market',
    minAge: 18,
    maxAge: 80,
    minYear: 1953,
    maxYear: 1955,
    priority: 92,
    depthAffinity: 'practical',
    title: '1953년 긴급 화폐개혁과 예금 동결 충격',
    description:
      '백 원을 일 환으로 바꾸는 긴급 통화 조치가 전격 발표되었습니다. 은행 예금 일부가 묶이고 시장 물가가 크게 출렁입니다.',
    choices: [
      {
        id: 'reform_exchange_calm',
        label: '규정에 맞춰 보유 현금을 신권으로 바꾸고 지출을 줄이기',
        detail: '충격은 있지만 생활 기반을 지킵니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 100),
          livingCostDeltaMan: -180,
          statsDelta: { literacy: 8, health: 6, happiness: 6 },
          investDepthDelta: 1,
          outcomeText: '잠시 현금이 묶여 빠듯했지만 지출을 줄이며 통화 개혁 충격을 넘겼습니다.',
        }),
      },
      {
        id: 'reform_rebalance_real_assets',
        label: '화폐 불안 교훈을 삼아 금과 실물 비중을 체계적으로 늘리기',
        detail: '앞으로의 물가 급등에 대비합니다.',
        effect: (state) => {
          const move = Math.min(state.cashMan, 600);
          return {
            cashDeltaMan: -move,
            usStockDeltaMan: move,
            statsDelta: { literacy: 10, career: 4, happiness: 2 },
            investDepthDelta: 5,
            rippleLabel: '화폐개혁 충격 이후 실물 분산 원칙을 세움',
            outcomeText: '종이돈 한 가지에만 기대면 안 된다는 교훈을 몸으로 새겼습니다.',
          };
        },
      },
      {
        id: 'reform_buy_home_early',
        label: '현금이 녹기 전에 무리하지 않는 선에서 집 한 칸 마련하기',
        detail: '주거 안정과 실물 방어를 함께 챙깁니다.',
        effect: (state) => {
          const liquid = state.cashMan + state.krStockMan + state.usStockMan;
          return state.housing !== 'owner' && liquid >= 4500
            ? {
                buyHome: { priceMultiplier: 0.72, ltvRatio: 0.35 },
                statsDelta: { happiness: 9, literacy: 6, health: 4 },
                investDepthDelta: 3,
                addFlags: ['bought_home'],
                milestoneTag: '전후 내 집 마련',
                outcomeText: '현금 가치가 흔들리던 시기에 작은 집 한 칸을 사 두어 큰 안정을 얻었습니다.',
              }
            : {
                statsDelta: { literacy: 6, career: 5, happiness: 5, health: 3 },
                investDepthDelta: 1,
                outcomeText: '집 살 밑천이 모자라 전세방 보증금을 지키는 쪽으로 방향을 잡았습니다.',
              };
        },
      },
      {
        id: 'reform_join_neighbors_gye',
        label: '믿을 만한 이웃들과 소액 계를 만들어 목돈을 다시 모으기',
        detail: '은행 밖 생활 금융으로 숨통을 틔웁니다.',
        effect: {
          cashDeltaMan: 260,
          statsDelta: { happiness: 8, health: 4, career: 4, literacy: 3 },
          investDepthDelta: 0,
          outcomeText: '이웃들과 서로 의지하며 작은 목돈을 다시 모아 나갔습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1956_first_stock_exchange',
    category: 'market',
    minAge: 18,
    maxAge: 75,
    minYear: 1956,
    maxYear: 1961,
    priority: 90,
    depthAffinity: 'practical',
    title: '1956년 명동 대한증권거래소 첫 개장',
    description:
      '서울 명동에 우리나라 첫 증권거래소가 문을 열었습니다. 국채와 은행, 방직 회사 주식을 사고판다는 소식에 호기심이 일기도 합니다.',
    choices: [
      {
        id: 'try_small_first_stock',
        label: '소액으로 국채와 국내 기업 주식을 처음 사 보기',
        detail: '한국 자본시장 1세대 경험을 쌓습니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 500);
          return {
            cashDeltaMan: -buy,
            krStockDeltaMan: buy,
            statsDelta: { literacy: 9, career: 3 },
            investDepthDelta: 9,
            milestoneTag: '1956 증권거래소 첫 투자',
            rippleLabel: '대한증권거래소 초창기부터 시장을 지켜봄',
            outcomeText: '명동 거래소 시세판을 구경하며 기업 지분과 국채의 흐름을 처음 배웠습니다.',
          };
        },
      },
      {
        id: 'stick_to_bank_deposit',
        label: '아직 낯선 증권 대신 은행 정기예금으로 원금 지키기',
        detail: '초기 증권 파동 위험을 피합니다.',
        effect: {
          statsDelta: { health: 4, happiness: 5, literacy: 2 },
          investDepthDelta: -1,
          addFlags: ['safety_first'],
          outcomeText: '잘 모르는 거래소 대신 이자가 꼬박꼬박 붙는 은행 통장을 지켰습니다.',
        },
      },
      {
        id: 'study_company_fundamentals',
        label: '당장 사지 않고 신문 시세표와 기업 소식부터 읽어 보기',
        detail: '돈을 잃지 않고 시장 감각만 키웁니다.',
        effect: {
          statsDelta: { literacy: 7, career: 4, happiness: 2 },
          investDepthDelta: 5,
          outcomeText: '국채와 은행주 가격이 왜 오르내리는지 신문을 보며 눈을 트기 시작했습니다.',
        },
      },
      {
        id: 'invest_own_shop_instead',
        label: '종이 증권보다 내 가게와 기술 장비에 먼저 보태기',
        detail: '눈에 보이는 본업 수익을 키웁니다.',
        effect: {
          incomeDeltaMan: 320,
          statsDelta: { career: 7, happiness: 4 },
          investDepthDelta: 0,
          outcomeText: '남의 회사보다 내 일터 설비를 늘려 매달 들어오는 수입을 키웠습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1958_postwar_factory',
    category: 'career',
    minAge: 20,
    maxAge: 58,
    minYear: 1954,
    maxYear: 1964,
    priority: 72,
    depthAffinity: 'everyday',
    title: '전후 방직 제분 공장과 도시 일자리 확대',
    description:
      '영등포와 부산, 대구 곳곳에 큰 방직 공장과 제분 공장이 돌아가기 시작했습니다. 안정된 월급과 기술 승진 기회가 열립니다.',
    choices: [
      {
        id: 'enter_manufacturing_staff',
        label: '신설 제조 회사 사무나 생산 관리직으로 들어가기',
        detail: '성장하는 산업화 초기의 주역이 됩니다.',
        effect: {
          setCareer: 'sme_office',
          setCareerTitle: '제조 회사 사원',
          incomeDeltaMan: 460,
          statsDelta: { career: 8, literacy: 3, health: -2 },
          investDepthDelta: 1,
          outcomeText: '매일 굴뚝 연기가 피어오르는 공장에서 밤낮없이 일하며 경력을 쌓았습니다.',
        },
      },
      {
        id: 'supply_parts_business',
        label: '공장에 원료나 부품을 납품하는 작은 상회를 차리기',
        detail: '사업 감각이 열리면 큰 수입이 따릅니다.',
        effect: {
          setCareer: 'startup_founder',
          setCareerTitle: '납품 상회 대표',
          incomeDeltaMan: 620,
          statsDelta: { career: 7, literacy: 6, health: -3 },
          investDepthDelta: 4,
          addFlags: ['startup_founder'],
          outcomeText: '공장 납품 거래처를 하나둘 늘려 가며 어엿한 사장님 소리를 듣게 되었습니다.',
        },
      },
      {
        id: 'stay_public_teacher',
        label: '학교 교사나 관청 공무원 길로 안정적인 삶 지키기',
        detail: '화려하지 않아도 흔들리지 않는 기반을 얻습니다.',
        effect: {
          setCareer: 'public_servant',
          setCareerTitle: '공직자 교원',
          incomeDeltaMan: 320,
          statsDelta: { happiness: 7, health: 5, career: 3 },
          investDepthDelta: 0,
          addFlags: ['public_track'],
          outcomeText: '시끌벅적한 장사판 대신 정해진 일과와 안정된 봉급을 지켰습니다.',
        },
      },
      {
        id: 'focus_family_health_pace',
        label: '야근 많은 공장 대신 건강과 가족 저녁을 지키는 일 고르기',
        detail: '체력과 가정의 평화를 지킵니다.',
        effect: {
          incomeDeltaMan: 180,
          statsDelta: { health: 8, happiness: 8 },
          investDepthDelta: -1,
          outcomeText: '몸을 축내지 않는 선에서 일하며 가족과 보내는 저녁을 지켜냈습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1962_five_year_plan',
    category: 'market',
    minAge: 18,
    maxAge: 75,
    minYear: 1962,
    maxYear: 1964,
    priority: 94,
    depthAffinity: 'practical',
    title: '1962년 경제개발 5개년 계획과 2차 화폐개혁',
    description:
      '환에서 원으로 화폐가 다시 바뀌고 증권 파동이 지나간 뒤, 나라 전체가 수출과 경제개발 5개년 계획으로 방향을 틀었습니다.',
    choices: [
      {
        id: 'join_export_industry',
        label: '수출 제조업과 무역 일터로 옮겨 성장 흐름에 올라타기',
        detail: '앞으로 10년 소득 성장의 발판이 됩니다.',
        effect: {
          setCareer: 'conglomerate',
          setCareerTitle: '수출 무역 직원',
          incomeDeltaMan: 560,
          statsDelta: { career: 8, literacy: 3, health: -2 },
          investDepthDelta: 3,
          milestoneTag: '수출 산업화 합류',
          rippleLabel: '경제개발 계획 초기 수출 일터에 합류함',
          outcomeText: '수출 주문이 쏟아지는 현장에서 바쁘게 뛰며 월급도 빠르게 올랐습니다.',
        },
      },
      {
        id: 'save_high_rate_deposit',
        label: '증권 파동을 교훈 삼아 안전한 은행 저축 비중 높이기',
        detail: '높아지는 금리 속에서 원금을 지킵니다.',
        effect: {
          setAllocation: { cashPct: 65, krStockPct: 15, usStockPct: 20, highRiskPct: 0 },
          statsDelta: { literacy: 8, health: 6, happiness: 6 },
          investDepthDelta: 1,
          outcomeText: '투기 광풍에 휩쓸리지 않고 은행 적금으로 차근차근 목돈을 불렸습니다.',
        },
      },
      {
        id: 'buy_urban_edge_land',
        label: '서울과 대도시 외곽에 새로 열리는 택지나 집터 알아보기',
        detail: '도시화 흐름 속에서 주거 기반을 마련합니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 900);
          return buy >= 400
            ? {
                cashDeltaMan: -buy,
                krStockDeltaMan: buy,
                statsDelta: { literacy: 9, happiness: 5, career: 2 },
                investDepthDelta: 5,
                outcomeText: '도시가 커지는 방향을 살펴 외곽 터전에 미리 자금을 묻어 두었습니다.',
              }
            : {
                statsDelta: { literacy: 4, happiness: 3 },
                investDepthDelta: 2,
                outcomeText: '자금이 부족해 당장 매입은 미루고 저축부터 늘리기로 했습니다.',
              };
        },
      },
      {
        id: 'keep_everyday_calm',
        label: '나라 정책 변화보다 당장 내 가족과 일상 살림 챙기기',
        detail: '평온한 생활 리듬을 지킵니다.',
        effect: {
          statsDelta: { happiness: 8, health: 5 },
          investDepthDelta: -1,
          outcomeText: '시끌벅적한 뉴스 대신 가족 건강과 집안 살림을 차분히 돌보았습니다.',
        },
      },
    ],
  },

  // =========================================================================
  // 1965 ~ 1974 Early Industrialization Bridge Events
  // =========================================================================
  {
    id: 'hist_1965_high_deposit_rate',
    category: 'market',
    minAge: 20,
    maxAge: 75,
    minYear: 1965,
    maxYear: 1969,
    priority: 88,
    depthAffinity: 'practical',
    title: '연 20%대 정기예금과 사채 시장 갈림길',
    description:
      '은행 예금 이자가 연 20% 넘게 오르며 장롱 속 돈과 사채 자금이 은행 창구로 몰려듭니다. 목돈을 어디에 둘지 결정합니다.',
    choices: [
      {
        id: 'move_to_high_rate_bank',
        label: '여유 돈을 연 20%대 은행 정기예금에 묶어 불리기',
        detail: '안전하게 높은 이자를 챙깁니다.',
        effect: {
          setAllocation: { cashPct: 65, krStockPct: 15, usStockPct: 20, highRiskPct: 0 },
          statsDelta: { literacy: 7, happiness: 5, health: 3 },
          investDepthDelta: 3,
          milestoneTag: '고금리 저축 시대',
          outcomeText: '사채 위험을 피하고 은행 창구에서 두둑한 예금 이자를 받아 냈습니다.',
        },
      },
      {
        id: 'private_loan_high_yield',
        label: '더 높은 이자를 주는 지인 사채 놀이에 소액 넣어 보기',
        detail: '이자는 크지만 떼일 위험이 도사립니다.',
        effect: (state, _market, ctx) => {
          const stake = Math.min(state.cashMan, 800);
          return rollDeterministicOutcome({
            state,
            eventId: 'hist_1965_high_deposit_rate',
            choiceId: 'private_loan_high_yield',
            successProb: 0.52,
            ctx,
            preview: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              statsDelta: { literacy: 7, career: 5, happiness: 2 },
              investDepthDelta: 6,
            },
            success: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              windfallCashMan: Math.round(stake * 0.55),
              statsDelta: { literacy: 8, career: 5, happiness: 5 },
              investDepthDelta: 6,
              outcomeText:
                stake > 0
                  ? '제때 원금과 높은 이자를 돌려받아 목돈이 부쩍 늘었습니다.'
                  : '내어 줄 돈이 없어 남들 얘기만 듣고 지나갔습니다.',
            },
            failure: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: Math.round(stake * 0.4),
              statsDelta: { literacy: 6, career: 3, happiness: -4 },
              investDepthDelta: 4,
              outcomeText: zeroCashOr(
                stake,
                '빌려 간 가게가 부도를 내며 원금 대부분을 날리는 쓴맛을 봤습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'buy_industrial_company_stock',
        label: '수출 공장과 건설 회사 주식을 조금씩 사 모으기',
        detail: '산업화 성장 과실을 지분으로 나눕니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 700);
          return {
            cashDeltaMan: -buy,
            krStockDeltaMan: buy,
            statsDelta: { literacy: 8, career: 3 },
            investDepthDelta: 7,
            outcomeText: zeroCashOr(
              buy,
              '공장이 늘어나는 모습을 보며 국내 기업 지분에 조금씩 돈을 실었습니다.',
            ),
          };
        },
      },
      {
        id: 'buy_family_home_deposit',
        label: '이자보다 가족 살 집 마련 계약금으로 모으기',
        detail: '안정적인 내 집 목표를 세웁니다.',
        effect: {
          statsDelta: { happiness: 7, health: 4, literacy: 4 },
          investDepthDelta: 1,
          outcomeText: '높은 이자 유혹 대신 가족이 발 뻗고 잘 집 마련을 최우선에 두었습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1970_gyeongbu_highway',
    category: 'career',
    minAge: 20,
    maxAge: 75,
    minYear: 1968,
    maxYear: 1974,
    priority: 92,
    depthAffinity: 'practical',
    title: '1970년 경부고속도로 개통과 전국 일일 생활권',
    description:
      '서울과 부산을 잇는 고속도로가 뚫리며 물류와 공장, 한강 이남 영동과 지방 공단 풍경이 하루가 다르게 변하고 있습니다.',
    choices: [
      {
        id: 'work_heavy_industry_boom',
        label: '건설 조선 전자 같은 성장 대기업과 공단 일터로 도전하기',
        detail: '야근은 많지만 소득과 경력이 크게 뜁니다.',
        effect: {
          setCareer: 'conglomerate',
          setCareerTitle: '산업화 기업 직원',
          incomeDeltaMan: 680,
          statsDelta: { career: 10, health: -4, happiness: 2 },
          investDepthDelta: 2,
          milestoneTag: '고도성장 산업 합류',
          outcomeText: '밤낮없이 돌아가는 산업 현장에서 일하며 가계 수입이 한 단계 올라섰습니다.',
        },
      },
      {
        id: 'invest_gangnam_south_land',
        label: '한강 남쪽 새 개발지와 고속도로 인근 주거지 알아보기',
        detail: '선구안이 적중하면 큰 자산이 됩니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 1000);
          return buy >= 400
            ? {
                cashDeltaMan: -buy,
                krStockDeltaMan: buy,
                statsDelta: { literacy: 8, happiness: 4 },
                investDepthDelta: 6,
                milestoneTag: '한강 이남 개발 초기 투자',
                outcomeText: '배밭이던 한강 남쪽에 다리와 도로가 놓이는 걸 보고 일찍 발을 디뎠습니다.',
              }
            : {
                statsDelta: { literacy: 5, career: 3 },
                investDepthDelta: 3,
                outcomeText: '종잣돈이 모자라 매입은 못 했지만 도시가 커지는 방향을 눈여겨보았습니다.',
              };
        },
      },
      {
        id: 'start_transport_trade',
        label: '고속도로 물류를 활용한 운송이나 도매 장사 시작하기',
        detail: '새로운 유통망에서 기회를 잡습니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '물류 도매업자',
          incomeDeltaMan: 520,
          statsDelta: { career: 7, literacy: 4, health: -2 },
          investDepthDelta: 3,
          outcomeText: '서울과 지방을 하루 만에 오가며 물건을 실어 나르는 일로 자리를 잡았습니다.',
        },
      },
      {
        id: 'keep_steady_hometown_life',
        label: '빠르게 변하는 속도 대신 지금 일터와 가족 일상 지키기',
        detail: '건강과 평온한 일상을 지킵니다.',
        effect: {
          statsDelta: { health: 7, happiness: 8 },
          investDepthDelta: -1,
          outcomeText: '남들 속도에 쫓기지 않고 가족과 함께 주말을 보내며 건강을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_1973_oil_shock',
    category: 'market',
    minAge: 20,
    maxAge: 78,
    minYear: 1973,
    maxYear: 1974,
    priority: 95,
    depthAffinity: 'practical',
    title: '1973년 1차 오일쇼크와 치솟는 기름값',
    description:
      '국제 유가가 네 배 가까이 뛰면서 연탄과 전기, 버스 요금과 장바구니 물가가 한꺼번에 20% 넘게 치솟았습니다.',
    choices: [
      {
        id: 'oil_cut_living_costs',
        label: '난방과 생활비를 바짝 아끼며 현금 비상금 지키기',
        detail: '물가 파고를 절약으로 버텨 냅니다.',
        effect: {
          windfallCashMan: 180,
          livingCostDeltaMan: -240,
          statsDelta: { literacy: 8, career: 4, health: 2, happiness: 4 },
          investDepthDelta: 2,
          outcomeText: '전기불을 아끼고 장바구니를 줄여 치솟은 물가 충격을 버텨냈습니다.',
        },
      },
      {
        id: 'oil_middle_east_opportunity',
        label: '중동 건설과 수출 현장에 지원해 높은 수당 벌기',
        detail: '가족과 떨어져 고생하지만 큰 목돈을 모읍니다.',
        effect: {
          windfallCashMan: 1200,
          incomeDeltaMan: 450,
          statsDelta: { career: 8, health: -5, happiness: -2 },
          investDepthDelta: 1,
          milestoneTag: '오일쇼크 해외 현장 도전',
          rippleLabel: '오일쇼크 때 고된 현장 수당으로 집안 목돈을 마련함',
          outcomeText: '뜨거운 현장에서 땀 흘려 보낸 송금이 가족 살림의 든든한 종잣돈이 되었습니다.',
        },
      },
      {
        id: 'oil_buy_dip_stocks',
        label: '충격으로 떨어진 국내 대형 제조와 수출 회사 주식 사 모으기',
        detail: '공포 구간에 분산 매수합니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 800);
          return {
            cashDeltaMan: -buy,
            krStockDeltaMan: buy,
            statsDelta: { literacy: 8, happiness: 1 },
            investDepthDelta: 7,
            addFlags: buy > 0 ? ['crash_buyer'] : [],
            outcomeText: zeroCashOr(
              buy,
              '기름값 충격으로 얼어붙은 시장에서 조용히 수출 기업 지분을 담았습니다.',
            ),
          };
        },
      },
      {
        id: 'oil_protect_family_health',
        label: '무리한 일 대신 가족 건강과 따뜻한 밥상부터 지키기',
        detail: '체력과 가정의 온기를 우선합니다.',
        effect: {
          statsDelta: { health: 7, happiness: 7 },
          investDepthDelta: -1,
          outcomeText: '세상이 어수선할수록 몸이 상하지 않게 챙기며 차분히 겨울을 보냈습니다.',
        },
      },
    ],
  },

  // =========================================================================
  // General Historic Everyday Events (1900 ~ 1974, Ages 20 ~ 78)
  // =========================================================================
  {
    id: 'hist_general_gye_club',
    category: 'life',
    minAge: 20,
    maxAge: 70,
    minYear: 1900,
    maxYear: 1974,
    priority: 48,
    depthAffinity: 'everyday',
    title: '동네 이웃들과 꾸리는 목돈 계모임',
    description:
      '가까운 이웃과 시장 사람들이 매달 돈을 모아 차례대로 목돈을 타는 계모임에 함께하자고 권합니다.',
    choices: [
      {
        id: 'join_small_safe_gye',
        label: '부담 없는 소액 계에만 들어 이웃 정과 저축 함께 챙기기',
        detail: '위험을 줄이면서 목돈을 모읍니다.',
        effect: {
          windfallCashMan: 260,
          statsDelta: { happiness: 6, health: 3, literacy: 5 },
          investDepthDelta: 1,
          outcomeText: '서로 얼굴을 잘 아는 이웃들과 소액 계를 무사히 마쳐 알뜰히 목돈을 탔습니다.',
        },
      },
      {
        id: 'join_large_early_number',
        label: '앞 번호를 받아 목돈을 먼저 타 살림과 장사에 쓰기',
        detail: '자금 회전은 빠르지만 계가 깨질 위험이 있습니다.',
        effect: (state, _market, ctx) => {
          const stake = Math.min(state.cashMan, 600);
          return rollDeterministicOutcome({
            state,
            eventId: 'hist_general_gye_club',
            choiceId: 'join_large_early_number',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.56,
              state,
              tiesWeight: 0.5,
              literacyWeight: 0.5,
            }),
            ctx,
            preview: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              statsDelta: { happiness: 4, career: 4, literacy: 3 },
              investDepthDelta: 3,
            },
            success: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              windfallCashMan: Math.round(stake * 0.45),
              statsDelta: { happiness: 6, career: 4, literacy: 4 },
              investDepthDelta: 3,
              outcomeText:
                stake > 0
                  ? '제때 곗돈을 타서 급한 살림과 가게 밑천에 요긴하게 썼습니다.'
                  : '낼 계돈 여유가 없어 구경만 하고 지나갔습니다.',
            },
            failure: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: Math.round(stake * 0.2),
              statsDelta: { happiness: -6, literacy: 5 },
              investDepthDelta: 2,
              outcomeText: zeroCashOr(
                stake,
                '계주가 도망치며 동네가 발칵 뒤집혔고 소중한 돈을 크게 잃었습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'decline_use_bank',
        label: '이웃 간 돈거래는 피하고 은행 적금만 따로 넣기',
        detail: '관계 갈등과 계 파탄 위험을 막습니다.',
        effect: {
          statsDelta: { literacy: 6, health: 3, happiness: 1 },
          investDepthDelta: 2,
          addFlags: ['scam_cautious'],
          outcomeText: '아쉬운 소리를 들었지만 은행 통장으로 원금을 안전하게 지켰습니다.',
        },
      },
      {
        id: 'host_tea_keep_friendship',
        label: '돈 모임 대신 차와 음식을 나누는 친목 모임만 함께하기',
        detail: '돈 걱정 없이 좋은 이웃 관계를 유지합니다.',
        effect: {
          statsDelta: { happiness: 11, health: 7 },
          investDepthDelta: -1,
          outcomeText: '돈은 섞지 않고 마음만 나누며 오래가는 동네 친구들을 얻었습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_general_village_clinic',
    category: 'life',
    minAge: 20,
    maxAge: 78,
    minYear: 1900,
    maxYear: 1974,
    priority: 46,
    depthAffinity: 'everyday',
    title: '고된 일 끝에 찾아온 깊은 몸살과 의원 방문',
    description:
      '며칠째 열이 내리지 않고 기운이 뚝 떨어졌습니다. 일손을 멈추고 제대로 치료받을지, 참고 일터로 나갈지 갈림길입니다.',
    choices: [
      {
        id: 'rest_and_visit_doctor',
        label: '약값을 아끼지 말고 의원 진찰을 받으며 푹 쉬기',
        detail: '당장 돈은 들지만 건강을 온전히 되찾습니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 280),
          statsDelta: { health: 11, happiness: 5 },
          investDepthDelta: 0,
          outcomeText: '며칠 푹 쉬고 약을 챙겨 먹으니 몸이 한결 가벼워졌습니다.',
        }),
      },
      {
        id: 'home_remedy_short_rest',
        label: '집에서 따뜻한 죽을 끓여 먹으며 이틀만 쉬고 돌아가기',
        detail: '비용을 아끼며 적당히 추스릅니다.',
        effect: {
          statsDelta: { health: 6, happiness: 5, career: 4, literacy: 2 },
          investDepthDelta: 0,
          outcomeText: '가족이 끓여 준 죽을 먹고 기운을 차려 다시 일터로 나갔습니다.',
        },
      },
      {
        id: 'push_through_for_pay',
        label: '밀린 일감을 놓칠 수 없어 참고 일터에 나가기',
        detail: '당장 수입은 지키지만 체력이 크게 깎입니다.',
        effect: {
          cashDeltaMan: 360,
          statsDelta: { career: 8, literacy: 3, health: -4, happiness: -1 },
          investDepthDelta: 0,
          outcomeText: '일을 마쳐 품삯은 챙겼지만 한동안 잔기침이 오래 따라다녔습니다.',
        },
      },
      {
        id: 'change_daily_rhythm',
        label: '이번 일을 계기로 새벽 산책과 규칙적인 식사 습관 들이기',
        detail: '앞으로의 건강을 지키는 습관을 만듭니다.',
        effect: {
          statsDelta: { health: 8, happiness: 6, literacy: 2, career: -1 },
          investDepthDelta: -1,
          rippleLabel: '아픈 뒤부터 규칙적인 식사와 산책을 지킴',
          outcomeText: '건강을 잃으면 다 잃는다는 생각에 매일 아침 몸을 풀기 시작했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_general_family_wedding',
    category: 'life',
    minAge: 21,
    maxAge: 42,
    minYear: 1900,
    maxYear: 1974,
    priority: 92,
    depthAffinity: 'everyday',
    condition: (state) =>
      !state.flags.includes('married') &&
      !state.flags.includes('single_by_choice') &&
      !state.flags.includes('divorced') &&
      state.age >= 21 + (Math.abs(state.profile.seed) % 6),
    title: '중매와 연애, 평생을 함께할 반려자와의 혼사',
    description:
      '집안 어른들과 이웃의 소개로 마음 맞는 인연을 만났습니다. 혼례를 올리고 가정을 꾸릴지, 지금의 자유와 일에 집중할지 정합니다.',
    choices: [
      {
        id: 'simple_warm_wedding',
        label: '소박하게 혼례를 올리고 맞벌이로 함께 살림 꾸리기',
        detail: '행복과 든든한 동반자를 얻습니다.',
        effect: (state, market) => ({
          cashDeltaMan: -Math.min(state.cashMan, 450),
          incomeDeltaMan: 460,
          livingCostDeltaMan: 220,
          statsDelta: { happiness: 13, health: 4, career: 3, literacy: 4 },
          investDepthDelta: 0,
          addFlags: ['married'],
          scheduleEvent: {
            eventId:
              market.year <= 1971 ? 'hist_family_childbirth_choice' : 'life_32_childbirth_choice',
            arcId: 'family_cycle',
            delayYears: 3,
            windowYears: 7,
          },
          milestoneTag: '가정 꾸리기',
          rippleLabel: '반려자와 함께 소박한 가정을 세움',
          outcomeText: '화려하지는 않아도 웃음이 끊이지 않는 따뜻한 가정을 꾸렸습니다.',
        }),
      },
      {
        id: 'grand_family_feast',
        label: '동네 잔치를 크게 열어 양가 어른들 체면을 세워 드리기',
        detail: '지출은 크지만 양가 유대와 기쁨이 큽니다.',
        effect: (state, market) => ({
          cashDeltaMan: -Math.min(state.cashMan, 900),
          incomeDeltaMan: 400,
          livingCostDeltaMan: 260,
          statsDelta: { happiness: 15, health: 2, career: 4, literacy: -1 },
          investDepthDelta: -1,
          addFlags: ['married'],
          scheduleEvent: {
            eventId:
              market.year <= 1971 ? 'hist_family_childbirth_choice' : 'life_32_childbirth_choice',
            arcId: 'family_cycle',
            delayYears: 3,
            windowYears: 7,
          },
          milestoneTag: '성대한 혼례',
          rippleLabel: '온 동네 축복 속에 혼례를 올리고 가정을 세움',
          outcomeText: '모아 둔 돈이 제법 들었지만 온 동네 축복 속에 잊지 못할 혼례를 올렸습니다.',
        }),
      },
      {
        id: 'delay_build_foundation',
        label: '집 한 칸과 일터 기반을 조금 더 다진 뒤 생각하기',
        detail: '경제 기반을 먼저 세웁니다.',
        effect: {
          incomeDeltaMan: 320,
          statsDelta: { career: 6, literacy: 6, happiness: 2 },
          investDepthDelta: 2,
          rippleLabel: '혼사를 미루고 살림 밑천을 먼저 모음',
          outcomeText: '당장 혼사보다 살림 밑천을 먼저 충분히 모아 두기로 했습니다.',
        },
      },
      {
        id: 'stay_independent_path',
        label: '혼자만의 자유와 일에 집중하며 홀로 살아가기',
        detail: '지출 부담이 낮고 이동이 자유롭습니다.',
        effect: {
          livingCostDeltaMan: -100,
          statsDelta: { career: 6, literacy: 5, health: 5, happiness: 5 },
          investDepthDelta: 1,
          addFlags: ['single_by_choice'],
          milestoneTag: '홀로서기 선택',
          rippleLabel: '혼인 대신 홀로 책임지는 자립 일상을 택함',
          outcomeText: '누구에게도 얽매이지 않고 스스로 책임지는 단단한 일상을 택했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_family_childbirth_choice',
    category: 'life',
    minAge: 23,
    maxAge: 44,
    minYear: 1900,
    maxYear: 1974,
    priority: 92,
    depthAffinity: 'everyday',
    condition: (state) =>
      state.flags.includes('married') &&
      !state.flags.includes('has_child') &&
      !state.flags.includes('dink_couple'),
    title: '혼인 뒤 새 식구 맞이할 준비와 살림 고민',
    description: (_state, market) =>
      market.year < 1955
        ? '혼례를 올린 뒤 양가 어른들이 슬슬 아이 소식을 기다립니다. 빠듯한 세월 속에 새 식구를 맞을지, 둘이서 살림 기반을 먼저 세울지 의논합니다.'
        : '혼인 후 몇 해가 지나며 아이를 낳아 기를지 부부가 진지하게 이야기합니다. 양육 부담과 집안의 기대 사이에서 앞으로의 살림을 정합니다.',
    choices: [
      {
        id: 'hist_have_child_warm',
        label: '아이를 낳아 기르며 가계와 일손을 새로 맞추기',
        detail: '양육비는 늘지만 가정의 기쁨과 삶의 원동력이 커집니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 220),
          livingCostDeltaMan: 260,
          statsDelta: { career: 3, happiness: 14, health: -1, literacy: 3 },
          investDepthDelta: 0,
          addFlags: ['has_child'],
          milestoneTag: '새 식구 출산',
          rippleLabel: '아이를 맞이하며 가정의 책임을 안음',
          outcomeText: '어려운 시절이지만 아이 웃음소리가 집안에 퍼지며 일할 힘이 새로 솟았습니다.',
        }),
      },
      {
        id: 'hist_have_child_hometown',
        label: '친정과 본가 가까운 곳에서 가족 도움을 받으며 아이 키우기',
        detail: '생활비와 체력 부담을 줄이며 온 가족이 함께 아이를 키웁니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 120),
          livingCostDeltaMan: 150,
          statsDelta: { happiness: 11, health: 5, career: 1, literacy: 2 },
          investDepthDelta: 0,
          addFlags: ['has_child'],
          milestoneTag: '온 가족 육아 시작',
          rippleLabel: '가족과 이웃의 도움으로 아이를 길러 냄',
          outcomeText: '집안 어른들과 이웃의 도움을 나누며 빠듯한 살림 속에서도 아이를 건강히 키웠습니다.',
        }),
      },
      {
        id: 'hist_couple_focus_livelihood',
        label: '아이 없이 부부 둘이서 장사와 일터 기반부터 차근차근 다지기',
        detail: '둘만의 소득과 저축 여력을 온전히 살림 확장에 모읍니다.',
        effect: {
          incomeDeltaMan: 340,
          livingCostDeltaMan: -100,
          statsDelta: { career: 6, literacy: 7, happiness: 6, health: 4 },
          investDepthDelta: 2,
          addFlags: ['dink_couple'],
          milestoneTag: '부부 중심 살림 선택',
          rippleLabel: '자녀 없이 부부 둘의 살림과 저축에 집중함',
          outcomeText: '주변의 시선보다 두 사람의 살림과 생계 기반을 먼저 세우며 여유로운 가계를 꾸렸습니다.',
        },
      },
      {
        id: 'hist_delay_save_home',
        label: '셋방을 벗어나 집 한 칸 마련할 때까지 출산 계획을 미루기',
        detail: '지출을 아끼고 주거 안정을 먼저 챙깁니다.',
        effect: {
          livingCostDeltaMan: -240,
          statsDelta: { career: 4, literacy: 10, health: 6, happiness: 4 },
          investDepthDelta: 1,
          rippleLabel: '주거 안정을 먼저 챙기며 출산을 미룸',
          outcomeText: '당장 부담을 늘리기보다 내 집 터전을 먼저 다지며 다음 기회를 기다리기로 했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_general_winter_fuel',
    category: 'life',
    minAge: 20,
    maxAge: 78,
    minYear: 1900,
    maxYear: 1974,
    priority: 44,
    depthAffinity: 'everyday',
    title: '혹한기 김장과 땔감 연탄 미리 들이기',
    description:
      '가을바람이 차가워지며 겨우내 쓸 김장 배추와 땔감, 연탄 값이 들썩입니다. 미리 사 둘지 그때그때 쓸지 살림을 꾸립니다.',
    choices: [
      {
        id: 'stock_up_autumn_early',
        label: '값이 오르기 전에 가을 초입에 넉넉히 들여 두기',
        detail: '목돈은 먼저 나가지만 한겨울 생활비를 아낍니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 180),
          livingCostDeltaMan: -60,
          statsDelta: { literacy: 6, health: 5, happiness: 3 },
          investDepthDelta: 1,
          outcomeText: '부지런히 준비해 둔 덕분에 한겨울 추위에도 따뜻하고 알뜰하게 보냈습니다.',
        }),
      },
      {
        id: 'buy_small_as_needed',
        label: '현금을 아껴 두었다가 필요할 때마다 조금씩 사 쓰기',
        detail: '수중 현금을 유지하며 유연하게 씁니다.',
        effect: {
          livingCostDeltaMan: -80,
          statsDelta: { happiness: 6, health: 4, career: 4, literacy: 3 },
          investDepthDelta: 0,
          outcomeText: '한꺼번에 큰돈을 쓰지 않고 형편에 맞춰 그때그때 장을 보았습니다.',
        },
      },
      {
        id: 'share_kimjang_neighbors',
        label: '이웃들과 함께 김장을 담그고 땔감도 공동으로 구하기',
        detail: '비용을 줄이면서 따뜻한 인심을 나눕니다.',
        effect: {
          statsDelta: { happiness: 8, health: 4, literacy: 1 },
          investDepthDelta: 0,
          outcomeText: '마당에 둘러앉아 김치를 담그고 수육을 나누며 정겨운 가을을 보냈습니다.',
        },
      },
      {
        id: 'use_extra_time_for_work',
        label: '살림 준비는 간소하게 줄이고 밀린 일감으로 수입 늘리기',
        detail: '소득을 늘려 겨울 비용을 충당합니다.',
        effect: {
          cashDeltaMan: 260,
          statsDelta: { career: 7, literacy: 2, health: -1 },
          investDepthDelta: 1,
          outcomeText: '바쁜 가을 철 일감을 더 맡아 넉넉하게 겨울 생활비를 마련했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_general_house_repair',
    category: 'life',
    minAge: 24,
    maxAge: 78,
    minYear: 1900,
    maxYear: 1974,
    priority: 42,
    depthAffinity: 'everyday',
    title: '장마철 새는 지붕과 담장 손보기',
    description:
      '여름 장맛비에 처마와 지붕에서 물이 샙니다. 목수를 불러 크게 고칠지, 직접 손볼지, 거처를 옮길지 정해야 합니다.',
    choices: [
      {
        id: 'hire_carpenter_solid',
        label: '목수를 불러 지붕과 기둥을 튼튼하게 손보기',
        detail: '수리비는 들지만 오랫동안 안심하고 삽니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 320),
          statsDelta: { health: 7, happiness: 6, literacy: 2 },
          investDepthDelta: 0,
          outcomeText: '비를 새지 않게 말끔히 고치고 나니 큰 비가 와도 발 뻗고 잤습니다.',
        }),
      },
      {
        id: 'fix_it_yourself_neighbors',
        label: '이웃 손을 빌려 직접 기와와 흙담을 손보기',
        detail: '돈을 아끼고 손재주가 늡니다.',
        effect: {
          statsDelta: { career: 6, happiness: 7, health: 1, literacy: 2 },
          investDepthDelta: 0,
          outcomeText: '온몸에 흙이 묻었지만 비용을 크게 아끼고 이웃과 막걸리 한 잔을 나눴습니다.',
        },
      },
      {
        id: 'move_better_neighborhood',
        label: '이번 기회에 물 빠짐 좋은 새 동네로 이사 알아보기',
        detail: '이사 비용은 들지만 주거 환경이 나아집니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 400),
          statsDelta: { happiness: 7, health: 6, literacy: 3 },
          investDepthDelta: 1,
          outcomeText: '볕 잘 드는 새 골목으로 옮겨 가족들 얼굴이 한결 밝아졌습니다.',
        }),
      },
      {
        id: 'patch_temporarily_save',
        label: '당장 새는 곳만 임시로 막고 목돈은 그대로 지키기',
        detail: '저축을 지키지만 불편이 조금 남습니다.',
        effect: {
          windfallCashMan: 160,
          livingCostDeltaMan: -100,
          statsDelta: { literacy: 7, career: 4, happiness: 1, health: 0 },
          investDepthDelta: 2,
          outcomeText: '큰 지출을 미루고 종잣돈을 지켜 다음 기회를 기다리기로 했습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_general_children_schooling',
    category: 'life',
    minAge: 32,
    maxAge: 65,
    minYear: 1900,
    maxYear: 1974,
    priority: 56,
    depthAffinity: 'everyday',
    title: '집안 동생과 아이들의 상급학교 학비 걱정',
    description:
      '공부에 소질을 보이는 어린 식구가 상급학교에 가고 싶어 합니다. 살림이 넉넉하지 않지만 배움의 기회를 열어 줄지 고민됩니다.',
    choices: [
      {
        id: 'fund_full_schooling',
        label: '허리띠를 졸라매더라도 학비와 책값을 끝까지 대 주기',
        detail: '살림은 빠듯해지지만 가족의 미래와 보람이 큽니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 550),
          statsDelta: { happiness: 10, health: -2, career: 1 },
          investDepthDelta: 0,
          addFlags: ['family_care_pillar'],
          rippleLabel: '어려운 살림에도 가족 학비를 끝까지 뒷바라지함',
          outcomeText: '옷 한 벌 새로 못 사 입었지만 졸업장을 받아 온 식구를 보며 눈시울이 뜨거워졌습니다.',
        }),
      },
      {
        id: 'half_support_part_time',
        label: '학비 절반은 돕고 나머지는 스스로 일하며 다니게 하기',
        detail: '가계와 자립심의 균형을 맞춥니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 260),
          statsDelta: { literacy: 6, happiness: 7, career: 4, health: 1 },
          investDepthDelta: 1,
          outcomeText: '함께 힘을 모아 학업을 마쳤고 식구도 스스로 일어서는 힘을 길렀습니다.',
        }),
      },
      {
        id: 'recommend_trade_school',
        label: '빨리 취업할 수 있는 실무 기술학교나 상업학교 권하기',
        detail: '가계 부담을 덜고 빠른 자립을 돕습니다.',
        effect: {
          statsDelta: { literacy: 6, career: 4, happiness: 4 },
          investDepthDelta: 2,
          outcomeText: '실무 기술을 익힌 덕분에 집안 살림에 금세 보탬이 되는 일꾼이 되었습니다.',
        },
      },
      {
        id: 'work_extra_build_fund',
        label: '야간 일감과 부업을 늘려 교육비와 내 노후를 함께 챙기기',
        detail: '고되지만 두 마리 토끼를 잡으려 합니다.',
        effect: {
          incomeDeltaMan: 340,
          statsDelta: { career: 8, health: -2, happiness: 5, literacy: 2 },
          investDepthDelta: 1,
          outcomeText: '밤늦게까지 일손을 놓지 않고 학비와 비상금을 모두 지켜냈습니다.',
        },
      },
    ],
  },
  {
    id: 'hist_general_harvest_feast',
    category: 'life',
    minAge: 20,
    maxAge: 85,
    minYear: 1900,
    maxYear: 1974,
    priority: 36,
    depthAffinity: 'everyday',
    title: '한가위 명절과 고향 식구들의 안부',
    description:
      '보름달이 차오르는 한가위가 다가옵니다. 먼 길 고향에 다녀올지, 밀린 일과 저축을 챙길지 마음이 오갑니다.',
    choices: [
      {
        id: 'visit_hometown_gifts',
        label: '작은 선물을 챙겨 고향 식구들과 송편을 빚으며 쉬기',
        detail: '마음의 온기와 건강을 채웁니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 160),
          statsDelta: { happiness: 10, health: 5 },
          investDepthDelta: -1,
          outcomeText: '오랜만에 고향 마당에 둘러앉아 웃으며 한 해의 피로를 씻어냈습니다.',
        }),
      },
      {
        id: 'send_money_stay_work',
        label: '안부 편지와 용돈만 보내고 명절 대목 일손을 맡기',
        detail: '대목 수입을 챙기며 실속을 다집니다.',
        effect: {
          cashDeltaMan: 240,
          statsDelta: { career: 5, literacy: 3, happiness: -1 },
          investDepthDelta: 1,
          outcomeText: '고향 길은 다음으로 미뤘지만 대목 벌이로 살림에 여유를 더했습니다.',
        },
      },
      {
        id: 'gather_city_neighbors',
        label: '고향 못 가는 이웃들과 모여 소박하게 명절 음식 나누기',
        detail: '적은 비용으로 따뜻한 정을 나눕니다.',
        effect: {
          statsDelta: { happiness: 9, health: 6, career: 3 },
          investDepthDelta: 0,
          outcomeText: '객지 이웃들과 떡과 과일을 나누며 든든한 동네 인연을 다졌습니다.',
        },
      },
      {
        id: 'review_yearly_ledger',
        label: '조용히 집에서 1년 살림 장부와 내년 계획을 정리하기',
        detail: '지출과 저축 기준을 가다듬습니다.',
        effect: {
          statsDelta: { literacy: 6, health: 4, happiness: 3 },
          investDepthDelta: 3,
          outcomeText: '지난 계절 돈이 어디로 나갔는지 적어 보며 내년 살림 계획을 세웠습니다.',
        },
      },
    ],
  },
];
