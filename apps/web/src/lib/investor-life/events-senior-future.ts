import { computeCalibratedSuccessProb, rollDeterministicOutcome, zeroCashOr } from './choice-helpers.js';
import { formatKoreanNativeAgeBand } from './era-context.js';
import { deriveLifeCast, withParticle } from './story-immersion.js';
import type { LifeEventDefinition } from './types.js';

/**
 * Senior lifecycle events (ages 60 ~ 130) + Near-Future AI/Super-Aged (2027 ~ 2055)
 * + Far-Future Biotech & Mechanical Organ Longevity (2056 ~ 2160+).
 */
export const SENIOR_FUTURE_EVENTS: readonly LifeEventDefinition[] = [
  // =========================================================================
  // Senior Lifecycle Events (18)
  // =========================================================================
  {
    id: 'life_60_retirement_crossroad',
    category: 'life',
    minAge: 60,
    maxAge: 60,
    priority: 100,
    depthAffinity: 'everyday',
    title: '예순의 갈림길, 은퇴 정산과 두 번째 삶',
    description:
      '어느덧 예순 살에 닿았습니다. 지금 이 자리에서 은퇴 정산으로 한 평생 기록을 마무리할 수도 있고, 노년과 새로운 시대를 끝까지 살아 볼 수도 있습니다.',
    choices: [
      {
        id: 'settle_retire_60',
        label: '예순에 은퇴 정산을 마치고 여기서 인생 기록 닫기',
        detail: '지금까지의 순자산과 선택 궤적으로 생애 기록 리포트를 즉시 확인합니다.',
        effect: {
          triggerOptionalRetirement60: true,
          statsDelta: { happiness: 6, health: 4 },
          milestoneTag: '60세 은퇴 정산',
          outcomeText: '예순의 문턱에서 지나온 세월을 정리하고 담담하게 은퇴 정산을 마쳤습니다.',
        },
      },
      {
        id: 'continue_active_work',
        label: '현역 일을 이어 가며 예순 이후 두 번째 삶 살아 보기',
        detail: '소득을 이어 가며 노년과 다가올 시대를 직접 건넙니다.',
        effect: (state) => ({
          incomeMultiplier: state.annualIncomeMan > 0 ? 0.78 : 1,
          incomeDeltaMan: state.annualIncomeMan === 0 ? 2400 : 0,
          statsDelta: { career: 4, health: -2, happiness: 4 },
          investDepthDelta: 1,
          milestoneTag: '60대 현역 연장',
          rippleLabel: '예순에도 현역 일을 놓지 않고 2막을 열어 감',
          outcomeText: '아직 손과 머리가 생생하다며 정년 너머의 일터를 스스로 이어 가기로 했습니다.',
        }),
      },
      {
        id: 'continue_calm_pension',
        label: '일을 내려놓고 연금과 자산으로 노후를 끝까지 살아 보기',
        detail: '은퇴 국면으로 전환해 노년기의 자유와 인출을 직접 겪습니다.',
        effect: (_state, market) => ({
          setCareer: 'retired',
          setCareerTitle: '은퇴 생활인',
          incomeMultiplier: 0,
          pensionDeltaMan: market.year >= 1988 ? 1440 : 600,
          statsDelta: { happiness: 9, health: 7 },
          investDepthDelta: 0,
          milestoneTag: '60세 은퇴 후 노후 시작',
          rippleLabel: '예순에 일을 내려놓고 자유로운 노후를 시작함',
          outcomeText: '출근 알람을 끄고 모아 둔 자산과 연금으로 여유로운 노년의 첫 페이지를 열었습니다.',
        }),
      },
      {
        id: 'continue_family_legacy',
        label: '일을 절반으로 줄이고 가족과 함께 노년의 시간 채우기',
        detail: '소일거리 소득과 가족의 온기를 함께 챙깁니다.',
        effect: (_state, market) => ({
          setCareer: 'freelancer',
          setCareerTitle: '반퇴 자문가',
          incomeMultiplier: 0.45,
          pensionDeltaMan: market.year >= 1988 ? 960 : 360,
          statsDelta: { happiness: 10, health: 5 },
          investDepthDelta: 0,
          addFlags: ['family_care_pillar'],
          milestoneTag: '60세 반퇴와 가족 시간',
          outcomeText: '하루 반나절만 일하고 나머지는 가족과 보내며 느긋한 60대를 열었습니다.',
        }),
      },
    ],
  },
  {
    id: 'senior_62_national_pension',
    category: 'market',
    minAge: 61,
    maxAge: 66,
    minYear: 1988,
    priority: 84,
    depthAffinity: 'practical',
    title: '국민연금 수령 시기와 노후 현금흐름 결정',
    description:
      '공단에서 연금 수령 안내문이 도착했습니다. 일찍 당겨 받을지, 제때 받을지, 몇 년 미뤄 월 수령액을 늘릴지 정해야 합니다.',
    choices: [
      {
        id: 'pension_early_receive',
        label: '수령액이 조금 줄더라도 지금부터 바로 매달 연금 받기',
        detail: '초기 노후 현금흐름과 여유를 먼저 확보합니다.',
        effect: {
          pensionDeltaMan: 960,
          statsDelta: { happiness: 6, health: 2 },
          investDepthDelta: 0,
          outcomeText: '당장 매달 통장에 찍히는 연금 덕분에 은퇴 초반 생활이 한결 넉넉해졌습니다.',
        },
      },
      {
        id: 'pension_standard_schedule',
        label: '정해진 정상 개시 시기에 맞춰 무난하게 받기',
        detail: '가장 균형 잡힌 노후 수령 방식입니다.',
        effect: {
          pensionDeltaMan: 1320,
          statsDelta: { literacy: 4, happiness: 5, health: 4 },
          investDepthDelta: 0,
          outcomeText: '무리하게 앞당기거나 미루지 않고 정해진 시점에 맞춰 안정적으로 수령을 시작했습니다.',
        },
      },
      {
        id: 'pension_delay_for_longevity',
        label: '수령을 미뤄 장수 시대에 대비한 연금 월액을 늘리기',
        detail: '오래 살수록 유리하지만 초기 몇 년은 모아 둔 돈으로 버팁니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 700),
          pensionDeltaMan: 1860,
          statsDelta: { literacy: 8, health: 4, career: 3 },
          investDepthDelta: 2,
          rippleLabel: '장수 시대를 대비해 연금 수령액을 높여 둠',
          outcomeText: '여든 이후를 내다보고 연금을 미뤄 평생 들어올 든든한 바닥 수입을 키웠습니다.',
        }),
      },
      {
        id: 'pension_pair_with_dividend',
        label: '정상 연금에 배당 자산 비중을 보태 생활비 파이프 보강하기',
        detail: '연금과 금융소득을 함께 굴립니다.',
        effect: {
          pensionDeltaMan: 1200,
          setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 45, highRiskPct: 0 },
          statsDelta: { literacy: 7, happiness: 3, career: 2 },
          investDepthDelta: 4,
          addFlags: ['dividend_builder'],
          outcomeText: '연금과 분기 배당이 번갈아 들어오는 구조를 짜며 노후 불안을 덜었습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_63_second_job',
    category: 'career',
    minAge: 61,
    maxAge: 70,
    priority: 72,
    depthAffinity: 'everyday',
    title: (state) =>
      state.age < 70 ? '60대 재취업과 동네 소일거리 제안' : '70대 소일거리와 현장 자문 제안',
    description:
      '오랜 경력을 알고 찾아온 지인이 일주일에 사흘만 나와 일을 봐 달라고 합니다. 체력과 수입, 여유 사이에서 고민됩니다.',
    choices: [
      {
        id: 'senior_part_time_advisor',
        label: '주 3일 자문과 현장 일감으로 용돈과 활력 함께 얻기',
        detail: '적당한 수입과 사회적 소속감을 지킵니다.',
        effect: {
          cashDeltaMan: 950,
          statsDelta: { career: 6, happiness: 7, health: 4, literacy: 3 },
          investDepthDelta: 0,
          outcomeText: '아침에 나갈 곳이 있다는 사실만으로 하루에 생기가 돌고 용돈도 넉넉해졌습니다.',
        },
      },
      {
        id: 'senior_full_return_work',
        label: '건강이 허락할 때 풀타임으로 일해 노후 자금 더 채우기',
        detail: '수입은 크지만 체력 소모가 빨라집니다.',
        effect: {
          cashDeltaMan: 1850,
          statsDelta: { career: 9, literacy: 4, health: -3, happiness: 2 },
          investDepthDelta: 1,
          outcomeText: '현역 못지않게 바쁘게 뛰며 통장을 두둑하게 채웠지만 무릎과 허리가 뻐근합니다.',
        },
      },
      {
        id: 'senior_volunteer_mentoring',
        label: '돈 대신 지역 도서관이나 청년 후배 멘토링 봉사에 참여하기',
        detail: '보람과 행복한 인간관계를 얻습니다.',
        effect: {
          statsDelta: { happiness: 10, health: 6, literacy: 3 },
          investDepthDelta: -1,
          outcomeText: '평생 쌓은 경험을 후배들에게 나누어 주며 돈으로 살 수 없는 뿌듯함을 느꼈습니다.',
        },
      },
      {
        id: 'senior_decline_travel_rest',
        label: '일 제안은 정중히 사양하고 가보고 싶던 여행길 떠나기',
        detail: '비용은 쓰지만 체력 있을 때 추억을 남깁니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1000),
          statsDelta: { happiness: 11, health: 7 },
          investDepthDelta: -1,
          outcomeText: '다리 힘 남아 있을 때 다녀오자는 생각으로 오래 품었던 여행을 떠났습니다.',
        }),
      },
    ],
  },
  {
    id: 'senior_64_sequence_risk',
    category: 'market',
    minAge: 61,
    maxAge: 75,
    minYear: 1985,
    priority: 76,
    depthAffinity: 'practical',
    title: '은퇴 초반 찾아온 증시 급락과 생활비 인출',
    description:
      '일을 줄인 지 얼마 안 되어 금융시장이 크게 흔들립니다. 생활비를 빼 써야 하는 시점에 평가액이 줄어들어 판단이 필요합니다.',
    choices: [
      {
        id: 'seq_use_cash_wait',
        label: (state) =>
          state.krStockMan + state.usStockMan + state.highRiskMan > 0
            ? '주식 매도를 멈추고 비상금 예금으로 올해 생활비 버티기'
            : '정기예금 만기를 쪼개 올해 생활비부터 안전하게 확보하기',
        detail: '바닥 매도를 피해 회복장을 기다립니다.',
        effect: {
          statsDelta: { literacy: 7, happiness: 4, health: 3 },
          investDepthDelta: 2,
          chainNextEventId: 'crisis_senior_crash_step2',
          outcomeText: '미리 모아 둔 현금 통장에서 생활비를 꺼내 쓰며 급락 구간을 침착히 버텼습니다.',
        },
      },
      {
        id: 'seq_sell_stocks_safety',
        label: '변동성이 부담스러워 위험자산 비중을 줄이고 예금으로 옮기기',
        detail: '수익 기회는 줄지만 마음 편한 노후를 택합니다.',
        effect: {
          setAllocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
          statsDelta: { health: 5, happiness: 4, literacy: 0 },
          investDepthDelta: -1,
          outcomeText: '노후에는 지키는 게 먼저라며 계좌를 예금 중심으로 가볍게 정리했습니다.',
        },
      },
      {
        id: 'seq_rebalance_into_dip',
        label: '남은 여유 현금 일부로 떨어진 지수를 분할 매수하기',
        detail: '반등하면 노후 자산이 크게 늘지만 변동성을 견뎌야 합니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 1000);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 9, career: 2, health: -1 },
            investDepthDelta: 6,
            chainNextEventId: 'crisis_senior_crash_step2',
            outcomeText: zeroCashOr(
              buy,
              '은퇴 이후에도 하락장은 기회라며 여유 자금 일부를 분할해 담았습니다.',
            ),
          };
        },
      },
      {
        id: 'seq_tighten_senior_budget',
        label: '계좌는 건드리지 않고 한 해 생활비를 검소하게 줄여 맞추기',
        detail: '자산 인출을 막고 지출 탄력을 키웁니다.',
        effect: {
          livingCostDeltaMan: -220,
          statsDelta: { literacy: 5, health: 4, happiness: 4, career: 2 },
          investDepthDelta: 0,
          outcomeText: '외식과 큰 쇼핑을 줄여 계좌에서 돈을 빼지 않고 한 해를 넘겼습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_65_twilight_divorce_jolhon',
    category: 'life',
    minAge: 58,
    maxAge: 78,
    minYear: 1900,
    priority: 88,
    depthAffinity: 'everyday',
    condition: (state) => {
      if (!state.flags.includes('married')) return false;
      if (state.flags.includes('twilight_divorce') || state.flags.includes('jolhon_living')) {
        return false;
      }
      const hash = (Math.imul((state.profile.seed + 23) ^ 0x45d9f3b, 2654435761) >>> 0) % 100;
      const stressed =
        state.stats.happiness <= 62 ||
        state.flags.includes('spouse_conflict_strained') ||
        state.flags.includes('burnout_warning');
      const threshold = stressed ? 62 : 40;
      if (hash >= threshold) return false;
      const triggerAge = 59 + (Math.abs(state.profile.seed) % 12);
      return state.age >= triggerAge;
    },
    title: (_state, market) =>
      market.year < 2015
        ? '은퇴 무렵 황혼 이혼과 노년 별거 고민'
        : '은퇴 이후 황혼 이혼과 졸혼의 갈림길',
    description: (_state, market) =>
      market.year < 1999
        ? '은퇴 뒤 부부가 함께 보내는 시간이 길어지며 묵은 갈등이 커졌습니다. 황혼 이혼, 노년 별거, 역할 재합의 사이에서 정합니다.'
        : market.year < 2015
          ? '은퇴 무렵 묵어 온 부부 갈등이 수면 위로 올라왔습니다. 황혼 이혼과 분할연금, 노년 별거, 새 규칙 합의 중 고릅니다.'
          : '은퇴 뒤 하루 종일 마주하며 가치관 차이가 깊어졌습니다. 황혼 이혼과 분할연금, 졸혼, 노년 역할 재합의 사이에서 정합니다.',
    choices: [
      {
        id: 'twilight_divorce_split',
        label: (_state, market) =>
          market.year < 1999
            ? '황혼 이혼을 택해 집과 저축을 나누고 각자 노후 살기'
            : '황혼 이혼을 택해 집과 예금, 분할연금을 나누고 홀로 서기',
        detail: '순자산 약 36%를 나누고 노후 살림을 정리하지만 남은 세월을 내 방식대로 설계합니다.',
        effect: (state, market) => {
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const rawNetHomeSale =
            state.housing === 'owner' && state.homeValueMan > 0
              ? Math.round(state.homeValueMan * 0.97) - state.mortgageDebtMan
              : 0;
          const estate = Math.max(0, liquid + rawNetHomeSale);
          const splitAmt = Math.round(estate * 0.36);
          const pensionCut =
            market.year >= 1999 && state.annualPensionMan >= 800
              ? -Math.round(state.annualPensionMan * 0.22)
              : 0;
          return {
            sellHome: state.housing === 'owner',
            setHousing: state.housing === 'owner' ? 'monthly_rent' : state.housing,
            cashDeltaMan: splitAmt > 0 ? -splitAmt : 0,
            pensionDeltaMan: pensionCut,
            livingCostDeltaMan: -340,
            statsDelta: { literacy: 11, career: 5, happiness: 5, health: 3 },
            investDepthDelta: 1,
            removeFlags: ['married', 'dink_couple', 'spouse_conflict_strained'],
            addFlags: ['divorced', 'twilight_divorce'],
            milestoneTag: '황혼 이혼과 자산 분할',
            rippleLabel:
              market.year >= 1999
                ? '황혼 이혼으로 자산과 분할연금을 정리하고 홀로 노후를 열음'
                : '황혼 이혼으로 살림을 나누고 각자 노후를 시작함',
            outcomeText:
              market.year >= 1999
                ? '평생 쌓은 자산과 분할연금을 정리해 나누고 남은 세월은 홀로 가볍게 꾸려 가기로 했습니다.'
                : '오랜 세월 쌓인 살림을 정리해 나누어 주고 남은 노후를 홀로 담담히 열어 갔습니다.',
          };
        },
      },
      {
        id: 'twilight_jolhon_separate',
        label: (_state, market) =>
          market.year < 2015
            ? '혼인과 자산은 유지하되 따로 거처를 두고 각자 노년 생활하기'
            : '법적 혼인과 자산은 지킨 채 졸혼으로 따로 거처를 두고 살기',
        detail: '자산 분할을 피하면서 각자의 공간과 숨통을 확보합니다.',
        effect: (state, market) => ({
          cashDeltaMan: -Math.min(state.cashMan, market.year < 1975 ? 250 : 850),
          livingCostDeltaMan: market.year < 1975 ? 120 : 240,
          statsDelta: { happiness: 10, health: 8, literacy: 4, career: 4 },
          investDepthDelta: 0,
          addFlags: ['jolhon_living'],
          removeFlags: ['spouse_conflict_strained'],
          milestoneTag: market.year < 2015 ? '황혼 별거 선택' : '노년 졸혼 선택',
          rippleLabel:
            market.year < 2015
              ? '자산을 나누지 않고 노년 별거로 각자의 여유를 지킴'
              : '자산은 함께 지키며 졸혼으로 독립된 노후를 보냄',
          outcomeText:
            '집과 노후 자산은 함께 지키되 두 개의 공간에서 가끔 안부를 나누니 오히려 사이가 편안해졌습니다.',
        }),
      },
      {
        id: 'twilight_role_renegotiate',
        label: '가사와 생활비, 개인 시간 규칙을 새로 합의해 함께 노후 맞추기',
        detail: '불필요한 지출을 줄이고 노년 부부 생활의 새 기준을 세웁니다.',
        effect: {
          livingCostDeltaMan: -220,
          statsDelta: { happiness: 9, health: 7, literacy: 6, career: 4 },
          investDepthDelta: 0,
          removeFlags: ['spouse_conflict_strained'],
          milestoneTag: '노년 부부 역할 재합의',
          rippleLabel: '은퇴 뒤 가사와 개인 시간 규칙을 새로 맞춰 부부 관계를 회복함',
          outcomeText: '식사와 집안일, 각자의 외출 시간을 또렷하게 나누어 합의하자 집안 공기가 한결 부드러워졌습니다.',
        },
      },
      {
        id: 'twilight_joint_hobby_travel',
        label: '부부 공동 취미와 작은 여행 일정을 잡아 일상의 숨통 함께 트기',
        detail: '여가 비용을 넉넉히 쓰며 정서적 거리를 다시 좁힙니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1050),
          livingCostDeltaMan: 120,
          statsDelta: { happiness: 12, health: 4, career: 7 },
          investDepthDelta: -1,
          removeFlags: ['spouse_conflict_strained'],
          rippleLabel: '은퇴 뒤 새로운 공동 일상으로 부부의 거리를 좁힘',
          outcomeText: '오랜만에 두 사람만의 새 일과와 소소한 여행을 시작하며 묵은 감정이 차츰 누그러졌습니다.',
        }),
      },
    ],
  },
  {
    id: 'senior_66_housing_downsize',
    category: 'life',
    minAge: 63,
    maxAge: 79,
    priority: 78,
    depthAffinity: 'everyday',
    title: '넓은 집 유지비와 노후 거처 선택',
    description: (state) =>
      state.flags.includes('has_child')
        ? '아이들이 떠나고 집은 넓어졌지만 난방비와 관리비, 계단 오르내리기가 갈수록 부담입니다. 집을 어떻게 활용할지 결정합니다.'
        : '세월이 흘러 넓은 집의 난방비와 관리비, 계단 오르내리기가 갈수록 부담입니다. 집을 어떻게 활용할지 결정합니다.',
    choices: [
      {
        id: 'housing_reverse_mortgage',
        label: (_state, market) =>
          market.year >= 2007
            ? '살던 집에 그대로 살며 주택연금으로 매달 생활비 받기'
            : '살던 집 방 한 칸 세를 놓아 매달 생활비 보태기',
        detail: '익숙한 동네를 떠나지 않고 노후 현금흐름을 만듭니다.',
        effect: (state, market) => ({
          enableReverseMortgage: state.housing === 'owner',
          pensionDeltaMan: state.housing === 'owner' ? 900 : 400,
          statsDelta: { happiness: 7, health: 5, literacy: 5 },
          investDepthDelta: 1,
          rippleLabel:
            market.year >= 2007
              ? '주택연금으로 내 집에서 평생 현금흐름을 받음'
              : '집 공간을 활용해 안정적인 노후 임대 수입을 만듦',
          outcomeText:
            market.year >= 2007
              ? '정든 동네 이웃 곁을 떠나지 않으면서 매달 꼬박꼬박 생활비가 들어오게 만들었습니다.'
              : '남는 방에 세입자를 들여 익숙한 집에서 매달 생활비 보탬을 얻었습니다.',
        }),
      },
      {
        id: 'housing_downsize_smaller',
        label: '병원 가까운 작은 집으로 줄여 옮기고 차액을 노후 자금으로 쓰기',
        detail: '관리비를 줄이고 현금 여력을 크게 늘립니다.',
        effect: (state) => ({
          sellHome: state.housing === 'owner',
          livingCostDeltaMan: -240,
          statsDelta: { health: 5, literacy: 7, happiness: 4 },
          investDepthDelta: 2,
          milestoneTag: '노후 주거 다운사이징',
          outcomeText: '넓은 집을 정리하고 아담한 보금자리로 옮기며 넉넉한 노후 현금을 손에 쥐었습니다.',
        }),
      },
      {
        id: 'housing_keep_for_children',
        label: (state) =>
          state.flags.includes('has_child')
            ? '관리비가 들더라도 명절마다 가족이 모일 지금 집 지키기'
            : '관리비가 들더라도 오래 정든 동네와 지금 집 그대로 지키기',
        detail: '익숙한 보금자리를 지키는 대신 유지비를 감당합니다.',
        effect: (state) => ({
          livingCostDeltaMan: 120,
          statsDelta: { happiness: 10, health: 3 },
          investDepthDelta: 0,
          outcomeText: state.flags.includes('has_child')
            ? '손주들이 뛰어놀 마당과 거실을 지키며 명절마다 집안이 웃음으로 채워졌습니다.'
            : '익숙한 거실과 동네 이웃 곁을 지키며 정든 집에서 편안히 노년을 이어 갔습니다.',
        }),
      },
      {
        id: 'housing_move_quiet_town',
        label: '공기 맑은 소도시나 전원 마을로 옮겨 여유롭게 살기',
        detail: '이사 비용을 치르지만 생활비가 낮아지고 건강이 좋아집니다.',
        effect: (state) => ({
          setRegion: 'rural_town',
          cashDeltaMan: -Math.min(state.cashMan, 270),
          livingCostDeltaMan: -200,
          statsDelta: { health: 9, happiness: 7, literacy: 1 },
          investDepthDelta: -1,
          addFlags: ['rural_homestead'],
          outcomeText: '이사 비용을 치르고 복잡한 도심을 벗어나 텃밭을 가꾸며 느긋한 노후를 열었습니다.',
        }),
      },
    ],
  },
  {
    id: 'senior_68_hobby_community',
    category: 'life',
    minAge: 62,
    maxAge: 84,
    priority: 52,
    depthAffinity: 'everyday',
    title: '황혼의 취미와 동네 벗 만들기',
    description:
      '하루 시간이 길어지면서 집에만 있으면 몸도 마음도 쉬이 처집니다. 노년의 하루를 채워 줄 일과를 고릅니다.',
    choices: [
      {
        id: 'hobby_daily_walking_group',
        label: '동네 공원 걷기와 등산 모임에 매일 나가기',
        detail: '비용 없이 건강과 밝은 친구들을 얻습니다.',
        effect: {
          statsDelta: { health: 11, happiness: 7 },
          investDepthDelta: -1,
          rippleLabel: '노년기 매일 걷기 모임으로 건강을 지켜 냄',
          outcomeText: '매일 아침 공원에서 인사를 나누는 벗들이 생기며 병원 갈 일이 확 줄었습니다.',
        },
      },
      {
        id: 'hobby_learn_music_art',
        label: '젊을 때 못 해 본 악기나 그림, 서예 교실 등록하기',
        detail: '소소한 수강료로 큰 즐거움을 찾습니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 220),
          statsDelta: { happiness: 13, health: 5 },
          investDepthDelta: -1,
          outcomeText: '서툴지만 붓을 잡고 악기를 익히는 시간마다 다시 스무 살처럼 설렜습니다.',
        }),
      },
      {
        id: 'hobby_reading_econ_club',
        label: '도서관 독서 모임과 시사 경제 공부 이어 가기',
        detail: '두뇌 건강과 판단력을 날카롭게 유지합니다.',
        effect: {
          statsDelta: { literacy: 8, happiness: 6, health: 4, career: 2 },
          investDepthDelta: 3,
          outcomeText: '세상 돌아가는 흐름을 꾸준히 읽으며 노년에도 흐트러지지 않는 안목을 지켰습니다.',
        },
      },
      {
        id: 'hobby_cook_for_family',
        label: '직접 장을 보고 가족과 이웃에게 따뜻한 집밥 나누기',
        detail: '소박한 일상에서 큰 보람을 느낍니다.',
        effect: {
          livingCostDeltaMan: -180,
          statsDelta: { happiness: 9, health: 7, literacy: 3 },
          investDepthDelta: -1,
          outcomeText: '정성껏 끓인 국과 반찬을 나누며 생활비도 아끼고 집안에 늘 온기가 머물렀습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_70_major_surgery',
    category: 'life',
    minAge: 68,
    maxAge: 86,
    priority: 76,
    depthAffinity: 'everyday',
    title: (state) => `${formatKoreanNativeAgeBand(state.age)}, 찾아온 큰 수술과 간병비 걱정`,
    description:
      '관절과 혈관 검진에서 수술이 필요하다는 소견이 나왔습니다. 치료 수준과 간병 방식을 어떻게 정할지 가족과 의논합니다.',
    choices: [
      {
        id: 'surg_top_hospital_care',
        label: '모아 둔 노후 자금을 써서라도 전문 수술과 간병 서비스 받기',
        detail: '목돈이 나가지만 건강 회복 폭이 가장 큽니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1800),
          statsDelta: { health: 15, happiness: 5 },
          investDepthDelta: 0,
          milestoneTag: '노년기 수술 회복',
          outcomeText: '아끼려고 모은 돈이 아니라 이럴 때 쓰려고 모은 돈이라며 제대로 치료받아 일어섰습니다.',
        }),
      },
      {
        id: 'surg_standard_insured',
        label: (_state, market) =>
          market.year < 1977
            ? '종합병원 표준 치료를 받고 재활 운동에 힘쓰기'
            : market.year < 2000
              ? '의료보험 적용 표준 치료를 받고 재활 운동에 힘쓰기'
              : '건강보험 적용 표준 치료를 받고 재활 운동에 힘쓰기',
        detail: '비용 부담을 줄이면서 꾸준히 회복합니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 600),
          statsDelta: { health: 11, literacy: 4, happiness: 4 },
          investDepthDelta: 0,
          outcomeText: '표준 치료 뒤 매일 재활 걷기를 빼먹지 않아 무사히 기력을 되찾았습니다.',
        }),
      },
      {
        id: 'surg_family_nursing',
        label: '입원 기간을 줄이고 가족들의 보살핌 속에서 집에서 회복하기',
        detail: '병원비는 줄지만 가족 돌봄 부담이 생깁니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 250),
          statsDelta: { health: 8, happiness: 10 },
          investDepthDelta: 0,
          outcomeText: '가족들이 번갈아 곁을 지켜 준 덕분에 따뜻한 집에서 천천히 기운을 차렸습니다.',
        }),
      },
      {
        id: 'surg_delay_medication',
        label: '수술 대신 약물과 물리치료로 관리하며 노후 자금 지키기',
        detail: '큰 수술 부담을 피하고 일상과 자산을 보존합니다.',
        effect: {
          livingCostDeltaMan: -220,
          statsDelta: { health: 4, literacy: 8, happiness: 5 },
          investDepthDelta: 1,
          outcomeText: '전신 마취 부담을 피하고 꾸준한 통원 관리와 운동으로 노후 자금과 일상을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_72_grandchild_gift',
    category: 'life',
    minAge: 66,
    maxAge: 88,
    priority: 64,
    depthAffinity: 'everyday',
    title: (state) =>
      state.flags.includes('has_child')
        ? '자녀의 주택 자금과 손주 학비 부탁'
        : '조카와 집안 후배의 독립 자금 부탁',
    description: (state) =>
      state.flags.includes('has_child')
        ? '자녀가 집 계약금과 손주 교육비가 빠듯하다며 조심스레 도움을 청합니다. 내 노후 자금과 가족 지원 사이에서 마음을 정합니다.'
        : '가깝게 지내 온 조카가 집 계약금과 학비가 빠듯하다며 조심스레 도움을 청합니다. 내 노후 자금과 집안 지원 사이에서 마음을 정합니다.',
    choices: [
      {
        id: 'gift_generous_support',
        label: (state) =>
          state.flags.includes('has_child')
            ? '내 씀씀이를 줄이더라도 자녀와 손주 출발선을 힘껏 돕기'
            : '내 씀씀이를 줄이더라도 조카의 새 출발선을 힘껏 돕기',
        detail: '자산은 줄지만 가족의 기쁨과 유대가 커집니다.',
        effect: (state) => {
          const gift = Math.min(state.cashMan, 3200);
          const hasChild = state.flags.includes('has_child');
          return {
            cashDeltaMan: -gift,
            statsDelta: { happiness: 11, health: 0 },
            investDepthDelta: 0,
            addFlags: hasChild ? ['grandchild_supported'] : ['family_care_pillar'],
            ...(gift > 0
              ? {
                  rippleLabel: hasChild
                    ? '노후 자금 일부를 자녀와 손주 출발선에 보탬'
                    : '노후 자금 일부를 조카와 집안 후배의 출발선에 보탬',
                }
              : {}),
            outcomeText:
              gift > 0
                ? hasChild
                  ? '자녀가 환하게 웃는 모습을 보며 평생 모아 온 보람을 깊이 느꼈습니다.'
                  : '조카가 환하게 웃는 모습을 보며 평생 모아 온 보람을 깊이 느꼈습니다.'
                : hasChild
                  ? '여유 현금이 부족해 큰돈은 못 건넸지만 진심 어린 응원으로 자녀와 마음을 나누었습니다.'
                  : '여유 현금이 부족해 큰돈은 못 건넸지만 진심 어린 응원으로 조카와 마음을 나누었습니다.',
          };
        },
      },
      {
        id: 'gift_moderate_cap',
        label: '내 노후 생활비를 지키는 한도 안에서 정해진 금액만 증여하기',
        detail: '도움과 자립의 선을 균형 있게 지킵니다.',
        effect: (state) => {
          const gift = Math.min(state.cashMan, 1200);
          return {
            cashDeltaMan: -gift,
            statsDelta: { happiness: 8, literacy: 5, health: 4 },
            investDepthDelta: 0,
            addFlags: state.flags.includes('has_child')
              ? ['grandchild_supported']
              : ['family_care_pillar'],
            outcomeText:
              gift > 0
                ? '감당할 수 있는 선을 솔직히 이야기하고 지원해 서로 마음이 편해졌습니다.'
                : '지금 현금 형편을 솔직히 이야기하고 마음만 전하자 서로 부담이 덜어졌습니다.',
          };
        },
      },
      {
        id: 'gift_stock_account_seed',
        label: (state) =>
          state.flags.includes('has_child')
            ? '현금 대신 손주 이름으로 장기 적립 계좌를 열어 씨앗만 심어 주기'
            : '현금 대신 조카 이름으로 장기 적립 계좌를 열어 씨앗만 심어 주기',
        detail: '큰돈을 쓰지 않고 복리 습관을 물려줍니다.',
        effect: (state) => {
          const seed = Math.min(state.cashMan, 500);
          const hasChild = state.flags.includes('has_child');
          return {
            cashDeltaMan: -seed,
            statsDelta: { literacy: 9, happiness: 6 },
            investDepthDelta: 4,
            outcomeText:
              seed > 0
                ? hasChild
                  ? '물고기 대신 낚시법을 물려주고 싶다며 손주 첫 계좌에 종잣돈을 넣어 주었습니다.'
                  : '물고기 대신 낚시법을 물려주고 싶다며 조카 첫 계좌에 종잣돈을 넣어 주었습니다.'
                : hasChild
                  ? '당장 넣어 줄 여유 현금은 없었지만 손주에게 오래 모으는 저축 습관 이야기를 들려주었습니다.'
                  : '당장 넣어 줄 여유 현금은 없었지만 조카에게 오래 모으는 저축 습관 이야기를 들려주었습니다.',
          };
        },
      },
      {
        id: 'gift_keep_own_care_fund',
        label: '나중에 간병 부담을 안 끼치는 게 돕는 길이라며 노후 자금 지키기',
        detail: '당장 서운할 수 있지만 끝까지 독립된 노후를 지킵니다.',
        effect: {
          statsDelta: { literacy: 6, health: 8, happiness: 3 },
          investDepthDelta: 0,
          outcomeText: '끝까지 내 힘으로 살며 주변에 짐이 되지 않겠다고 다짐하며 자금을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_74_scam_call_defense',
    category: 'market',
    minAge: 65,
    maxAge: 92,
    priority: 60,
    depthAffinity: 'everyday',
    title: '은퇴 동기 모임에서 나온 연 8%대 지역 상가 조합 지분 제안',
    description: (state) => {
      const cast = deriveLifeCast(state.profile);
      return `오랜 은퇴 모임에서 옛 단짝 ${withParticle(cast.friendCall, 'iGa')} 임대가 거의 확정된 지역 상가 조합 지분을 연 8%대 배당 조건으로 함께 들어가자고 권합니다.`;
    },
    choices: [
      {
        id: 'senior_scam_verify_family',
        label: '수익률보다 원금이 우선이라 보고 은행 예금과 국채만 유지하기',
        detail: '배당 기회는 접지만 노후 원금을 확실하게 지켜 냅니다.',
        effect: {
          incrementScamsDodged: 1,
          statsDelta: { literacy: 5, happiness: 2, health: 4 },
          investDepthDelta: 1,
          addFlags: ['scam_cautious'],
          outcomeText: '서류보다 구두 약속이 앞서는 점이 걸려 거절한 뒤 은행 예금과 국채를 지켰습니다.',
        },
      },
      {
        id: 'senior_scam_test_small',
        label: '오랜 동기가 직접 참여한다니 1년 만기 소액 지분으로 들어가 보기',
        detail: '임대가 순조로우면 배당을 받지만 미분양 시 원금 손실 위험이 있습니다.',
        effect: (state, _market, ctx) => {
          const stake = Math.min(state.cashMan, 1000);
          return rollDeterministicOutcome({
            state,
            eventId: 'senior_74_scam_call_defense',
            choiceId: 'senior_scam_test_small',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.3,
              state,
              literacyWeight: 0.7,
              minProb: 0.16,
              maxProb: 0.48,
            }),
            ctx,
            preview: {
              cashDeltaMan: 0,
              windfallCashMan: Math.round(stake * 0.35),
              statsDelta: { career: 4, literacy: 2, happiness: 6 },
              investDepthDelta: 2,
            },
            success: {
              cashDeltaMan: 0,
              windfallCashMan: Math.round(stake * 0.45),
              statsDelta: { career: 4, literacy: 3, happiness: 6 },
              outcomeText:
                stake > 0
                  ? '초기 임대 수익을 일부 챙긴 뒤 공실 징후를 보고 만기 전에 원금을 회수했습니다.'
                  : '여유 현금이 없어 발을 들이지 않고 지나갔습니다.',
            },
            failure: {
              cashDeltaMan: -Math.round(stake * 0.85),
              statsDelta: { literacy: 3, happiness: -5 },
              addFlags: stake > 0 ? ['scam_victim'] : [],
              outcomeText: zeroCashOr(
                stake,
                '시행사 자금난과 공실이 겹치며 노후 비상금 일부를 허무하게 잃었습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'senior_scam_report_police',
        label: '등기부와 시행사 재무를 직접 떼어 보고 이상 정황을 모임에 알리기',
        detail: '품이 들고 어색해질 수 있지만 모임 동기들의 자산까지 점검합니다.',
        effect: {
          incrementScamsDodged: 1,
          statsDelta: { happiness: 6, career: 3, literacy: 2, health: 1 },
          investDepthDelta: 1,
          outcomeText: '등기부와 분양 계약서를 직접 대조해 과장된 조건임을 밝혀 동기들의 목돈까지 지켜냈습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_76_caregiver_plan',
    category: 'life',
    minAge: 72,
    maxAge: 94,
    priority: 68,
    depthAffinity: 'everyday',
    title: (state) => `${formatKoreanNativeAgeBand(state.age)}, 거동과 노후 돌봄 거처 결정`,
    description:
      '혼자 장을 보고 집안일을 챙기기가 예전 같지 않습니다. 앞으로의 돌봄과 생활 방식을 어떻게 꾸릴지 정합니다.',
    choices: [
      {
        id: 'care_silver_community',
        label: '식사와 건강 관리가 함께 되는 노년 공동 주거로 옮기기',
        detail: '비용은 들지만 외로움과 건강 불안을 크게 덜어 줍니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1650),
          livingCostDeltaMan: 230,
          statsDelta: { health: 11, happiness: 9 },
          investDepthDelta: 0,
          outcomeText: '따뜻한 식사와 또래 이웃들이 있는 보금자리에서 한결 편안한 매일을 보냅니다.',
        }),
      },
      {
        id: 'care_home_helper_service',
        label: '정든 내 집을 지키며 방문 돌봄과 가사 도우미 이용하기',
        detail: '익숙한 공간을 유지하며 부담을 나눕니다.',
        effect: {
          livingCostDeltaMan: 140,
          statsDelta: { health: 9, happiness: 7, literacy: 2 },
          investDepthDelta: 0,
          outcomeText: '익숙한 창밖 풍경을 보면서 필요한 도움만 받아 자립적인 노후를 이어 갑니다.',
        },
      },
      {
        id: 'care_live_near_children',
        label: (state) =>
          state.flags.includes('has_child')
            ? '자녀 집 가까운 동네로 이사해 자주 왕래하며 지내기'
            : '가까운 친척이나 오랜 벗 근처로 이사해 자주 왕래하며 지내기',
        detail: '가까운 인연 곁에서 정서적 안도감을 얻습니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 600),
          statsDelta: { happiness: 12, health: 6 },
          investDepthDelta: 0,
          outcomeText: state.flags.includes('has_child')
            ? '주말마다 손주 손을 잡고 동네를 걸으며 외롭지 않은 노년을 보냅니다.'
            : '가까운 친척과 오랜 벗들과 수시로 안부를 나누며 외롭지 않은 노년을 보냅니다.',
        }),
      },
      {
        id: 'care_keep_self_reliant',
        label: '근력 운동과 단출한 식단으로 스스로 몸을 챙기며 버티기',
        detail: '비용을 아끼며 스스로의 자립심을 지킵니다.',
        effect: {
          livingCostDeltaMan: -180,
          statsDelta: { health: 9, literacy: 3, happiness: 5 },
          investDepthDelta: 0,
          outcomeText: '내 두 발로 장을 보고 밥을 짓는 일상을 지키며 꼿꼿한 기개를 이어 갔습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_78_simplify_assets',
    category: 'market',
    minAge: 72,
    maxAge: 96,
    priority: 58,
    depthAffinity: 'practical',
    title: (state) => `${formatKoreanNativeAgeBand(state.age)}, 흩어진 통장과 자산 정리하기`,
    description:
      '평생 쓰던 은행 통장과 증권 계좌, 서류가 여러 곳에 흩어져 있습니다. 지금 한 번 깔끔하게 모아 둘지 고민합니다.',
    choices: [
      {
        id: 'simp_consolidate_safe',
        label: '복잡한 계좌를 정리하고 단순한 안전자산과 배당 위주로 묶기',
        detail: '관리 실수를 줄이고 가족도 이해하기 쉽게 만듭니다.',
        effect: {
          setAllocation: { cashPct: 60, krStockPct: 15, usStockPct: 25, highRiskPct: 0 },
          statsDelta: { literacy: 7, happiness: 7, health: 5 },
          investDepthDelta: 1,
          outcomeText: '통장 두 개로 깔끔하게 정리해 두니 머리가 가벼워지고 가족도 안심했습니다.',
        },
      },
      {
        id: 'simp_keep_growth_for_heirs',
        label: '남은 자산은 오래 굴릴 글로벌 주식 비중을 그대로 유지하기',
        detail: '초장수나 상속을 내다보며 복리를 이어 갑니다.',
        effect: {
          setAllocation: { cashPct: 25, krStockPct: 20, usStockPct: 55, highRiskPct: 0 },
          statsDelta: { literacy: 9, career: 3, happiness: 4 },
          investDepthDelta: 5,
          outcomeText: '앞으로도 살아갈 세월이 남아 있다며 글로벌 지수 중심 구성을 유지했습니다.',
        },
      },
      {
        id: 'simp_create_asset_notebook',
        label: '가족이 찾기 쉽게 모든 계좌와 비밀번호 목록을 노트에 정리하기',
        detail: '갑작스러운 상황에서도 가족이 헤매지 않게 배려합니다.',
        effect: {
          statsDelta: { happiness: 8, literacy: 4, health: 2, career: 2 },
          investDepthDelta: 0,
          outcomeText: '한 권의 수첩에 모든 재산과 연락처를 정성껏 적어 두며 마음이 놓였습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_80_estate_will',
    category: 'life',
    minAge: 77,
    maxAge: 100,
    priority: 74,
    depthAffinity: 'everyday',
    title: (state) => `${formatKoreanNativeAgeBand(state.age)}, 유언장과 마지막 유산 정리`,
    description: (state) =>
      `지나온 ${state.age}년의 세월을 돌아보며 남길 것과 정리할 것을 차분히 적어 내려갑니다. 어떤 뜻을 유언장에 담을까요.`,
    choices: [
      {
        id: 'will_equal_family_share',
        label: '분쟁이 없도록 가족에게 공평하고 투명한 배분 원칙 남기기',
        detail: '떠난 뒤에도 가족의 화목을 지킵니다.',
        effect: (state) => ({
          statsDelta: { happiness: 9, literacy: 6, health: 4 },
          investDepthDelta: 0,
          milestoneTag: `${state.age}세 유언 정리`,
          outcomeText: '서운함이 남지 않도록 뜻을 또렷이 적어 두며 평온한 마음을 얻었습니다.',
        }),
      },
      {
        id: 'will_spend_on_life_now',
        label: '다 남기기보다 살아 있는 동안 가족 여행과 맛있는 식사에 쓰기',
        detail: '돈보다 함께 웃는 기억을 유산으로 남깁니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1200),
          statsDelta: { happiness: 12, health: 5 },
          investDepthDelta: -1,
          outcomeText: '온 가족을 불러 모아 함께 식사하고 사진을 찍으며 가장 따뜻한 유산을 남겼습니다.',
        }),
      },
      {
        id: 'will_scholarship_trust',
        label: '남은 자산 일부를 형편이 어려운 학생 장학금으로 지정하기',
        detail: '사회를 향한 따뜻한 마무리를 준비합니다.',
        effect: {
          statsDelta: { happiness: 12, literacy: 5, health: 2 },
          investDepthDelta: 0,
          addFlags: ['charity_donor'],
          rippleLabel: '유산 일부를 다음 세대 장학금으로 남기기로 함',
          outcomeText: '내 이름이 작은 디딤돌이 되어 누군가의 출발선을 도와주길 바라며 서명했습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_82_charity_legacy',
    category: 'life',
    minAge: 75,
    maxAge: 108,
    priority: 50,
    depthAffinity: 'everyday',
    title: '모교와 동네 도서관에 건네는 작은 나눔',
    description:
      '어린 시절 책을 읽던 도서관과 동네 복지관에서 후원 소식을 전해 왔습니다. 여력이 되는 만큼 마음을 보탤지 고민합니다.',
    choices: [
      {
        id: 'charity_donate_meaningful',
        label: '여유 자금 일부를 장학과 도서 기금으로 기부하기',
        detail: '자산은 줄지만 깊은 보람과 행복이 채워집니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1000),
          statsDelta: { happiness: 12, health: 3 },
          investDepthDelta: 0,
          addFlags: ['charity_donor'],
          outcomeText: '어린 아이들이 새 책을 넘기는 모습을 떠올리며 기쁜 마음으로 기금을 보냈습니다.',
        }),
      },
      {
        id: 'charity_donate_books_time',
        label: '돈 대신 평생 모은 책과 이야기 보따리를 직접 기증하기',
        detail: '지갑 부담 없이 따뜻한 흔적을 남깁니다.',
        effect: {
          statsDelta: { happiness: 9, health: 4, literacy: 3 },
          investDepthDelta: 0,
          outcomeText: '손때 묻은 책들을 도서관 서가에 꽂아 두고 뿌듯한 발걸음으로 돌아왔습니다.',
        },
      },
      {
        id: 'charity_keep_medical_reserve',
        label: '예상치 못한 병원비에 대비해 내 비상금부터 지켜 두기',
        detail: '장수 위험에 대비한 신중한 판단입니다.',
        effect: {
          statsDelta: { literacy: 7, health: 6, happiness: 3 },
          investDepthDelta: 1,
          outcomeText: '앞으로 몇 년을 더 살지 모르니 의료 비상금을 먼저 지키는 쪽을 택했습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_85_longevity_budget',
    category: 'market',
    minAge: 80,
    maxAge: 118,
    priority: 62,
    depthAffinity: 'everyday',
    title: '예상보다 길어진 세월과 생활비 조절',
    description: (state) =>
      `어느덧 ${state.age}세에 닿고 보니 젊을 때 계산했던 것보다 세월이 훨씬 길게 이어집니다. 남은 자산과 생활비 속도를 다시 맞춥니다.`,
    choices: [
      {
        id: 'long_simplify_budget',
        label: '꼭 필요한 식사와 건강 관리만 남기고 소비를 가볍게 줄이기',
        detail: '자산 수명을 늘리며 담백하게 살아갑니다.',
        effect: {
          livingCostDeltaMan: -240,
          statsDelta: { literacy: 8, health: 6, happiness: 5 },
          investDepthDelta: 1,
          outcomeText: '군더더기를 덜어 내고 단출하게 사니 통장도 마음도 한결 여유로워졌습니다.',
        },
      },
      {
        id: 'long_use_public_welfare',
        label: '지자체 노인 복지 혜택과 공공 돌봄 지원을 꼼꼼히 챙기기',
        detail: '제도를 활용해 생활비 부담을 덜어 냅니다.',
        effect: {
          pensionDeltaMan: 420,
          statsDelta: { literacy: 7, health: 6, happiness: 5 },
          investDepthDelta: 0,
          outcomeText: '놓치고 있던 공공 지원과 의료 혜택을 신청해 매달 생활비에 큰 보탬을 얻었습니다.',
        },
      },
      {
        id: 'long_enjoy_without_regret',
        label: '남겨 둘 걱정보다 오늘 먹고 싶은 음식과 편안함에 아끼지 않기',
        detail: '오늘의 행복을 최우선으로 누립니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 750),
          statsDelta: { happiness: 10, health: 4 },
          investDepthDelta: -1,
          outcomeText: '오늘이 가장 젊은 날이라며 따뜻한 차와 제철 음식을 기분 좋게 즐겼습니다.',
        }),
      },
    ],
  },
  {
    id: 'senior_88_memory_book',
    category: 'life',
    minAge: 80,
    maxAge: 120,
    priority: 52,
    depthAffinity: 'everyday',
    title: '가족에게 남기는 평생의 사진첩과 자서전',
    description:
      '서랍 속 빛바랜 사진과 일기장을 꺼내 들었습니다. 내가 살아온 시대의 이야기를 후손들에게 어떻게 남겨 줄까요.',
    choices: [
      {
        id: 'mem_write_life_memoir',
        label: '어린 시절부터 겪은 시대와 선택의 기록을 작은 책자로 묶기',
        detail: '후손들에게 살아 있는 역사책을 선물합니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 200),
          statsDelta: { happiness: 11, literacy: 6 },
          investDepthDelta: 0,
          addFlags: ['knowledge_author'],
          outcomeText: '한 장 한 장 써 내려가며 내가 걸어온 모든 시절이 헛되지 않았음을 깨달았습니다.',
        }),
      },
      {
        id: 'mem_tell_stories_in_person',
        label: '가족을 집으로 불러 저녁을 나누며 옛이야기를 들려주기',
        detail: '목소리와 웃음으로 기억을 전합니다.',
        effect: {
          statsDelta: { happiness: 10, health: 4 },
          investDepthDelta: 0,
          outcomeText: '옛날 이야기를 들으며 깔깔 웃는 가족들 얼굴이 가장 큰 선물이 되었습니다.',
        },
      },
      {
        id: 'mem_quiet_diary_keep',
        label: '거창한 책 대신 일기장 마지막 장에 감사 인사만 조용히 적기',
        detail: '담백하게 마음을 정리합니다.',
        effect: {
          statsDelta: { happiness: 8, health: 8, literacy: 2 },
          investDepthDelta: 0,
          outcomeText: '고마웠던 이름들을 조용히 적어 내려가며 깊은 평안을 느꼈습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_92_quiet_autumn',
    category: 'life',
    minAge: 86,
    maxAge: 128,
    priority: 48,
    depthAffinity: 'everyday',
    title: (state) => `${formatKoreanNativeAgeBand(state.age)}, 햇볕 드는 창가의 고요한 가을`,
    description:
      '세상이 몇 번이나 바뀌는 동안 수많은 계절을 건너왔습니다. 맑은 가을 햇볕 아래 오늘 하루를 어떻게 보낼까요.',
    choices: [
      {
        id: 'autumn_walk_sunlight',
        label: '천천히 동네 산책길을 걸으며 가을 바람 쐬기',
        detail: '건강과 맑은 기분을 지킵니다.',
        effect: {
          statsDelta: { health: 9, happiness: 8 },
          investDepthDelta: 0,
          outcomeText: '느린 걸음이지만 햇볕을 쬐며 걷는 하루가 더없이 소중하게 느껴졌습니다.',
        },
      },
      {
        id: 'autumn_call_family',
        label: '멀리 사는 가족과 오래된 인연들에게 안부 전화 돌리기',
        detail: '따뜻한 목소리로 마음을 채웁니다.',
        effect: {
          statsDelta: { happiness: 11, health: 4 },
          investDepthDelta: 0,
          outcomeText: '반가운 목소리를 들으며 세월이 흘러도 남는 건 사람뿐임을 느꼈습니다.',
        },
      },
      {
        id: 'autumn_read_news_tea',
        label: '따뜻한 차를 마시며 바뀌어 가는 세상 소식 천천히 읽기',
        detail: '호기심을 잃지 않고 하루를 보냅니다.',
        effect: {
          statsDelta: { literacy: 5, happiness: 7, health: 4 },
          investDepthDelta: 1,
          outcomeText: '여전히 새로운 세상이 신기하고 재미있어 웃으며 신문과 소식을 넘겼습니다.',
        },
      },
    ],
  },
  {
    id: 'senior_general_seasonal_health',
    category: 'life',
    minAge: 61,
    maxAge: 130,
    priority: 34,
    depthAffinity: 'everyday',
    title: '환절기 건강 검진과 몸 돌보기',
    description:
      '계절이 바뀔 때마다 기온 차가 몸에 바로 느껴집니다. 다가올 계절을 건강하게 나기 위해 생활을 점검합니다.',
    choices: [
      {
        id: 'shealth_checkup_prevent',
        label: '정기 종합 검진과 예방 접종을 빠짐없이 챙기기',
        detail: '병을 미리 막아 건강 수명을 지킵니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 180),
          statsDelta: { health: 12, literacy: 4, happiness: 4 },
          investDepthDelta: 0,
          outcomeText: '미리 살펴 둔 덕분에 큰 탈 없이 환절기를 가볍게 넘겼습니다.',
        }),
      },
      {
        id: 'shealth_home_stretch',
        label: '매일 아침 스트레칭과 따뜻한 제철 밥상으로 체력 챙기기',
        detail: '돈을 아끼며 꾸준한 습관을 이어 갑니다.',
        effect: {
          livingCostDeltaMan: -100,
          statsDelta: { health: 10, happiness: 7 },
          investDepthDelta: 0,
          outcomeText: '하루도 거르지 않은 아침 스트레칭이 노년의 가장 든든한 보약이 되었습니다.',
        },
      },
      {
        id: 'shealth_hot_spring_rest',
        label: '가까운 온천이나 숲속 휴양지에서 며칠 푹 쉬다 오기',
        detail: '피로를 풀고 기분을 환기합니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 450),
          statsDelta: { health: 7, happiness: 9 },
          investDepthDelta: -1,
          outcomeText: '따뜻한 물에 몸을 녹이고 돌아오니 묵은 피로가 말끔히 풀렸습니다.',
        }),
      },
    ],
  },
  {
    id: 'senior_general_old_friend',
    category: 'life',
    minAge: 61,
    maxAge: 130,
    priority: 32,
    depthAffinity: 'everyday',
    title: '수십 년 만에 다시 만난 오랜 벗',
    description:
      '젊은 시절 함께 고생하던 옛 친구에게서 반가운 연락이 왔습니다. 찻집에 마주 앉아 지나온 세월을 떠올립니다.',
    choices: [
      {
        id: 'friend_treat_warm_meal',
        label: '오랜만에 내가 먼저 따뜻한 식사를 대접하며 수다 떨기',
        detail: '소소한 비용으로 큰 기쁨을 나눕니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 150),
          statsDelta: { happiness: 11, health: 4 },
          investDepthDelta: 0,
          outcomeText: '주름진 얼굴을 마주 보고 웃다 보니 잠시 스무 살 시절로 돌아간 기분이 들었습니다.',
        }),
      },
      {
        id: 'friend_walk_together',
        label: '옛 동네 골목을 함께 걸으며 건강 안부를 챙기기',
        detail: '추억과 건강을 함께 챙깁니다.',
        effect: {
          statsDelta: { health: 7, happiness: 9 },
          investDepthDelta: 0,
          outcomeText: '바뀐 거리를 걸으며 다음 달에도 꼭 다시 만나자고 새끼손가락을 걸었습니다.',
        },
      },
      {
        id: 'friend_share_life_wisdom',
        label: '서로의 노후 살림과 자산 관리 요령을 솔직하게 나누기',
        detail: '실생활에 쓸모 있는 정보를 주고받습니다.',
        effect: {
          statsDelta: { literacy: 5, happiness: 7, health: 3 },
          investDepthDelta: 2,
          outcomeText: '병원과 연금, 세금 이야기를 나누며 서로에게 든든한 조언자가 되어 주었습니다.',
        },
      },
    ],
  },

  // =========================================================================
  // Near-Future AI & Super-Aged Era (2027 ~ 2055, 6 events)
  // =========================================================================
  {
    id: 'future_ai_work_shift',
    category: 'career',
    minAge: 22,
    maxAge: 58,
    minYear: 2027,
    maxYear: 2055,
    priority: 92,
    depthAffinity: 'practical',
    title: 'AI 에이전트 도입과 사무실 일자리 재편',
    description:
      '회사에 업무 자동화 AI가 전면 도입되며 기존 직무의 절반이 통폐합될 예정입니다. 앞으로 어떻게 대응할지 첫 결정을 내립니다.',
    choices: [
      {
        id: 'fut_ai_retrain_fast',
        label: '퇴근 후 AI 워크플로 설계와 현장 적용 기술을 집중해 익히기',
        detail: '체력은 쓰지만 자동화 시대의 핵심 인력으로 남습니다.',
        effect: {
          statsDelta: { career: 8, literacy: 4, health: -3 },
          investDepthDelta: 2,
          chainNextEventId: 'crisis_future_ai_shock_step2',
          outcomeText: '기계를 두려워하기보다 직접 부리는 법을 익히며 변화의 한가운데로 들어갔습니다.',
        },
      },
      {
        id: 'fut_ai_focus_people_craft',
        label: '고객 신뢰와 현장 협업이 필요한 대면 직무로 영역 넓히기',
        detail: '관계 역량을 키워 대체 불가능한 자리를 만듭니다.',
        effect: {
          statsDelta: { career: 5, happiness: 6, health: 2 },
          investDepthDelta: 0,
          chainNextEventId: 'crisis_future_ai_shock_step2',
          outcomeText: '화면 너머 코드보다 사람 마음을 읽는 실무가 더 귀해질 것이라 믿고 방향을 틀었습니다.',
        },
      },
      {
        id: 'fut_ai_invest_infra_hedge',
        label: '일자리 불안에 대비해 AI 전력과 글로벌 기술주에 분산 투자하기',
        detail: '노동 소득 위험을 자본 소득으로 분산합니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 900);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 8, career: 2 },
            investDepthDelta: 8,
            chainNextEventId: 'crisis_future_ai_shock_step2',
            outcomeText: zeroCashOr(
              buy,
              'AI가 월급을 위협한다면 AI 기업의 주주가 되겠다며 글로벌 기술주 비중을 늘렸습니다.',
            ),
          };
        },
      },
      {
        id: 'fut_ai_keep_steady_pace',
        label: '무리한 경쟁 대신 건강과 일상의 균형을 지키며 변화 지켜보기',
        detail: '소진을 피하고 차분히 다음 수를 봅니다.',
        effect: {
          statsDelta: { health: 6, happiness: 6 },
          investDepthDelta: -1,
          outcomeText: '기술 유행에 쫓기다 지치지 않으려 내 일과 건강의 속도를 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'future_humanoid_care',
    category: 'life',
    minAge: 35,
    maxAge: 100,
    minYear: 2030,
    maxYear: 2070,
    priority: 64,
    depthAffinity: 'everyday',
    title: '가정용 가사 간병 휴머노이드 로봇 출시',
    description:
      '청소와 식사 준비, 어르신 낙상 감지까지 돕는 가정용 휴머노이드 로봇이 보급되기 시작했습니다. 구독료가 만만치 않습니다.',
    choices: [
      {
        id: 'robo_subscribe_comfort',
        label: '로봇을 들여 집안일과 건강 관리를 맡기고 시간을 사기',
        detail: '고정비는 늘지만 체력과 일상의 여유가 크게 늘어납니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 850),
          livingCostDeltaMan: 240,
          statsDelta: { health: 10, happiness: 9, career: 2 },
          investDepthDelta: 0,
          rippleLabel: '가사 간병 로봇을 들여 체력과 여가 시간을 늘림',
          outcomeText: '무거운 장바구니와 집안일을 로봇이 덜어 주며 하루에 두 시간의 여유가 생겼습니다.',
        }),
      },
      {
        id: 'robo_buy_maker_shares',
        label: '로봇은 나중에 사고 대신 로봇 부품과 AI 기업 주식을 매수하기',
        detail: '소비 대신 투자로 기술 보급의 과실을 노립니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 800);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 8, career: 4 },
            investDepthDelta: 6,
            outcomeText: zeroCashOr(
              buy,
              '집집마다 로봇이 들어오는 풍경을 보고 관련 공급망 기업에 먼저 투자했습니다.',
            ),
          };
        },
      },
      {
        id: 'robo_do_it_yourself',
        label: '직접 몸을 움직이는 게 건강에 좋다며 당분간 로봇 없이 살기',
        detail: '비용을 아끼고 스스로 움직이는 활력을 지킵니다.',
        effect: {
          livingCostDeltaMan: -140,
          statsDelta: { health: 9, happiness: 8, literacy: 4 },
          investDepthDelta: 0,
          outcomeText: '직접 밥을 짓고 청소하며 몸을 움직이는 게 최고의 운동이라며 구독료를 아꼈습니다.',
        },
      },
    ],
  },
  {
    id: 'future_super_aged_pension',
    category: 'market',
    minAge: 38,
    maxAge: 78,
    minYear: 2032,
    maxYear: 2065,
    priority: 70,
    depthAffinity: 'practical',
    title: '초고령사회 연금 개편과 세금 부담 변화',
    description:
      '노인 인구가 전체의 3분의 1을 넘어가며 보험료 인상과 연금 수령 연령 조정안이 통과되었습니다. 개인 노후 계획을 다시 세워야 합니다.',
    choices: [
      {
        id: 'aged_boost_personal_savings',
        label: '공적 연금 의존도를 낮추고 개인 저축과 투자 비중을 늘리기',
        detail: '당장 소비는 줄지만 긴 노후의 안전망이 단단해집니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 800);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            livingCostDeltaMan: -140,
            statsDelta: { literacy: 9, health: 2, happiness: 2 },
            investDepthDelta: 5,
            outcomeText: '제도 변화에 흔들리지 않도록 개인 노후 계좌를 스스로 보강했습니다.',
          };
        },
      },
      {
        id: 'aged_plan_longer_career',
        label: (state) =>
          state.age < 60
            ? '예순 이후에도 일할 수 있는 전문 자격과 건강 체력 다지기'
            : '나이 들어서도 이어 갈 소일거리와 건강 체력 다지기',
        detail: '오래 일할 수 있는 실력과 몸이 최고의 연금이 됩니다.',
        effect: {
          statsDelta: { career: 6, health: 5, happiness: 2 },
          investDepthDelta: 0,
          outcomeText: '정년 숫자가 아니라 내 건강과 실력이 은퇴 시점을 정한다며 체력을 키웠습니다.',
        },
      },
      {
        id: 'aged_keep_cash_safety',
        label: '세금 변화에 맞춰 지출을 점검하고 안전 예금 비중 지키기',
        detail: '복잡한 투자 대신 현금 여력을 확보합니다.',
        effect: {
          statsDelta: { health: 5, happiness: 6, literacy: 4 },
          investDepthDelta: 1,
          outcomeText: '늘어날 세금과 보험료에 맞춰 가계 예산을 담백하게 다시 맞췄습니다.',
        },
      },
    ],
  },
  {
    id: 'future_space_energy_invest',
    category: 'market',
    minAge: 25,
    maxAge: 85,
    minYear: 2030,
    maxYear: 2065,
    minInvestDepth: 25,
    priority: 62,
    depthAffinity: 'deep',
    title: '차세대 핵융합 전력과 궤도 물류 산업 투자',
    description:
      '초대형 데이터센터 전력망과 저궤도 위성 산업이 본격 상용화되며 글로벌 자본이 몰리고 있습니다. 포트폴리오에 담을지 고민합니다.',
    choices: [
      {
        id: 'space_split_global_etf',
        label: '개별 기업 대신 글로벌 전력과 우주 인프라 지수로 분산 매수하기',
        detail: '기술 실패 위험을 낮추면서 장기 성장에 참여합니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 1000);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 7, career: 1 },
            investDepthDelta: 7,
            outcomeText: zeroCashOr(
              buy,
              '한 기업에 걸지 않고 전력망과 위성 생태계 전반에 고르게 자금을 나누었습니다.',
            ),
          };
        },
      },
      {
        id: 'space_concentrated_venture',
        label: '핵심 로켓과 소형 원전 선두 기업에 과감하게 비중 싣기',
        detail: '성공하면 큰 수익이지만 임상과 발사 실패 위험이 큽니다.',
        effect: (state, _market, ctx) => {
          const stake = Math.min(state.cashMan, 1100);
          return rollDeterministicOutcome({
            state,
            eventId: 'future_space_energy_invest',
            choiceId: 'space_concentrated_venture',
            successProb: 0.48,
            ctx,
            preview: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              statsDelta: { literacy: 6, career: 4, happiness: 2 },
              investDepthDelta: 8,
            },
            success: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              windfallCashMan: Math.round(stake * 0.65),
              statsDelta: { literacy: 7, career: 4, happiness: 5 },
              investDepthDelta: 8,
              milestoneTag: '우주 에너지 투자 결실',
              outcomeText:
                stake > 0
                  ? '상용화 발사에 성공하며 기업 가치가 크게 뛰어 묵직한 차익을 거뒀습니다.'
                  : '투입할 현금이 없어 뉴스만 지켜보며 시야를 넓혔습니다.',
            },
            failure: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: Math.round(stake * 0.4),
              statsDelta: { literacy: 5, happiness: -4 },
              investDepthDelta: 5,
              outcomeText: zeroCashOr(
                stake,
                '일정 지연과 증자 소식에 주가가 크게 밀리며 신산업 투자의 쓴맛을 봤습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'space_stick_to_cashflow',
        label: '신산업 과열은 지켜보고 실적 확실한 기존 자산 유지하기',
        detail: '높은 변동성을 피해 안정적인 현금흐름을 지킵니다.',
        effect: {
          statsDelta: { literacy: 5, health: 4, happiness: 4 },
          investDepthDelta: 2,
          outcomeText: '화려한 미래 이야기보다 현금이 들어오는 기존 포트폴리오를 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'future_climate_housing',
    category: 'life',
    minAge: 25,
    maxAge: 75,
    minYear: 2028,
    maxYear: 2060,
    priority: 54,
    depthAffinity: 'everyday',
    title: '극한 폭염과 냉방비 급등, 주거 환경 점검',
    description:
      '여름 폭염이 석 달 넘게 이어지며 전기료와 침수 보험료가 크게 올랐습니다. 집 단열을 고칠지, 시원한 지역으로 옮길지 고민합니다.',
    choices: [
      {
        id: 'clim_upgrade_insulation',
        label: '단열 창호와 태양광 설비를 설치해 장기 냉난방비 줄이기',
        detail: '초기 비용은 들지만 매년 고정비를 아낍니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 450),
          livingCostDeltaMan: -160,
          statsDelta: { health: 8, literacy: 5, happiness: 5 },
          investDepthDelta: 1,
          outcomeText: '집 단열을 손보고 나니 폭염에도 쾌적하게 지내고 전기료 부담도 줄었습니다.',
        }),
      },
      {
        id: 'clim_move_cooler_region',
        label: '쾌적한 강원이나 해안 중견 도시로 원격 근무 이주 알아보기',
        detail: '주거비와 여름 피로를 함께 낮춥니다.',
        effect: (state) => ({
          setRegion: 'rural_town',
          cashDeltaMan: -Math.min(state.cashMan, 280),
          livingCostDeltaMan: -160,
          statsDelta: { health: 8, happiness: 7, career: -1 },
          investDepthDelta: 0,
          outcomeText: '열섬 현상을 벗어나 시원한 바람이 부는 도시에서 쾌적한 일상을 찾았습니다.',
        }),
      },
      {
        id: 'clim_keep_current_home',
        label: '이사 비용 대신 에어컨과 건강 관리에 적당히 쓰며 버티기',
        detail: '기존 생활권을 유지합니다.',
        effect: {
          livingCostDeltaMan: 40,
          statsDelta: { career: 5, happiness: 6, health: 5 },
          investDepthDelta: 0,
          outcomeText: '익숙한 직장과 생활권을 지키며 여름철 냉방비만 예산에 넉넉히 반영했습니다.',
        },
      },
    ],
  },
  {
    id: 'future_digital_health_sub',
    category: 'life',
    minAge: 30,
    maxAge: 95,
    minYear: 2028,
    maxYear: 2070,
    priority: 56,
    depthAffinity: 'everyday',
    title: '유전자 맞춤 예방 의학과 실시간 건강 패치',
    description:
      '혈관과 세포 노화 지표를 매일 분석해 식단과 약을 맞춰 주는 맞춤형 예방 의학 서비스가 대중화되었습니다.',
    choices: [
      {
        id: 'dhealth_join_premium',
        label: '맞춤 예방 의학 프로그램에 가입해 건강 수명 챙기기',
        detail: '비용은 들지만 중병 위험을 크게 낮춥니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 550),
          livingCostDeltaMan: 180,
          statsDelta: { health: 11, happiness: 5, career: 2 },
          investDepthDelta: 0,
          rippleLabel: '유전자 맞춤 예방 의학으로 건강한 몸을 관리함',
          outcomeText: '작은 이상 신호를 미리 잡아내며 또래보다 훨씬 건강한 체력을 유지하게 되었습니다.',
        }),
      },
      {
        id: 'dhealth_basic_public',
        label: '국가 기본 검진과 직접 챙기는 운동 식단으로 충분하다 보기',
        detail: '구독료를 아끼고 기본기에 집중합니다.',
        effect: {
          livingCostDeltaMan: -200,
          statsDelta: { health: 8, happiness: 7, literacy: 5 },
          investDepthDelta: 0,
          outcomeText: '비싼 기기보다 규칙적인 수면과 걷기가 최고라며 알차게 몸을 돌보았습니다.',
        },
      },
      {
        id: 'dhealth_invest_bio_sector',
        label: '예방 의학 확산을 보고 헬스케어 기업에 장기 분산 투자하기',
        detail: '고령화 수혜 산업에 자본을 싣습니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 700);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 11, career: 5, health: 2, happiness: 3 },
            investDepthDelta: 6,
            outcomeText: zeroCashOr(
              buy,
              '누구나 오래 건강하게 살고 싶어 한다는 흐름을 보고 바이오 헬스케어에 투자했습니다.',
            ),
          };
        },
      },
    ],
  },

  // =========================================================================
  // Far-Future Biotech & Cyberpunk Mechanical Organs (2056 ~ 2160+, 8 events)
  // Extends lifespan to 110 ~ 130+ with rising maintenance costs & finite closure
  // =========================================================================
  {
    id: 'cyber_2056_longevity_clinic',
    category: 'life',
    minAge: 42,
    maxAge: 102,
    minYear: 2056,
    maxYear: 2160,
    priority: 94,
    depthAffinity: 'everyday',
    title: '2056년 이후, 노화 지연 바이오 클리닉 첫 도입',
    description:
      '노화된 세포를 되돌리고 기대수명을 100세 너머로 늘려 주는 바이오 클리닉이 상용화되었습니다. 매년 유지비가 들지만 새로운 시간이 열립니다.',
    choices: [
      {
        id: 'bio_enroll_advanced',
        label: '세포 재생 노화 지연 시술을 받아 수명 연장에 도전하기',
        detail: '초기 비용과 연 유지비가 들지만 기대수명이 크게 늘어납니다.',
        condition: (state) => state.cashMan + state.krStockMan + state.usStockMan >= 3000,
        effect: {
          cashDeltaMan: -2400,
          bioAugmentDelta: 1,
          bioMaintenanceDeltaMan: 420,
          statsDelta: { health: 17, happiness: 5 },
          investDepthDelta: 1,
          addFlags: ['bio_augmented'],
          milestoneTag: '바이오 노화 지연 시술',
          rippleLabel: '바이오 클리닉 시술로 100세 너머의 시간을 열어 냄',
          outcomeText: '세포 재생 시술 뒤 쇠약하던 관절과 혈관이 되살아나며 전혀 다른 시간표가 열렸습니다.',
        },
      },
      {
        id: 'bio_public_voucher',
        label: '공공 건강보험이 지원하는 기본 노화 관리만 받기',
        detail: '낮은 비용으로 부담 없이 수명과 건강을 보강합니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 800),
          bioAugmentDelta: 1,
          bioMaintenanceDeltaMan: 180,
          statsDelta: { health: 12, happiness: 5, literacy: 4 },
          investDepthDelta: 1,
          addFlags: ['bio_augmented'],
          milestoneTag: '공공 바이오 수명 관리',
          outcomeText: '무리하지 않는 비용으로 보급형 바이오 관리를 시작하며 노후 건강을 끌어올렸습니다.',
        }),
      },
      {
        id: 'bio_accept_natural_span',
        label: '인위적인 연장 대신 자연스러운 세월의 흐름을 받아들이기',
        detail: '유지비 없이 남은 자산과 일상을 가족과 나눕니다.',
        effect: {
          livingCostDeltaMan: -140,
          statsDelta: { happiness: 12, health: 5, literacy: 4 },
          investDepthDelta: -1,
          outcomeText: '주어진 시간을 억지로 늘리기보다 하루하루를 온전히 살겠다며 미소 지었습니다.',
        },
      },
      {
        id: 'bio_invest_longevity_funds',
        label: '시술은 미루고 노화 치료 바이오 기업 지분에 먼저 투자하기',
        detail: '초장수 경제의 성장 과실을 자산으로 모읍니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 1200);
          return {
            cashDeltaMan: -buy,
            highRiskDeltaMan: buy,
            statsDelta: { literacy: 11, career: 5, happiness: 4 },
            investDepthDelta: 7,
            outcomeText: '수명 연장 시장이 거대해질 것을 보고 먼저 자산을 불려 다음 시술을 준비했습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'cyber_organ_replacement',
    category: 'life',
    minAge: 55,
    maxAge: 116,
    minYear: 2058,
    maxYear: 2160,
    priority: 92,
    depthAffinity: 'everyday',
    title: '인공 심장과 바이오 기계 장기 교체 수술',
    description:
      '노쇠한 심장과 신장을 티타늄 바이오 인공장기로 교체할 수 있는 시대가 왔습니다. 110~130세 초장수가 열리지만 해마다 점검과 교체 비용이 따릅니다.',
    choices: [
      {
        id: 'organ_titanium_premium',
        label: '최상급 티타늄 바이오 인공 심장 이식으로 120세 시대 도전하기',
        detail: '큰 비용과 연 유지비가 들지만 건강과 수명이 극적으로 연장됩니다.',
        condition: (state) => state.cashMan + state.krStockMan + state.usStockMan >= 5000,
        effect: {
          cashDeltaMan: -4200,
          bioAugmentDelta: 1,
          bioMaintenanceDeltaMan: 780,
          statsDelta: { health: 17, career: 5, happiness: 3, literacy: 1 },
          investDepthDelta: 1,
          addFlags: ['bio_augmented', 'cyber_organ_implanted'],
          chainNextEventId: 'crisis_bio_rejection_step2',
          milestoneTag: '인공 심장 이식 수술',
          rippleLabel: '인공 심장 이식으로 110~130세 초장수 궤도에 들어섬',
          outcomeText: '가슴 안에서 규칙적인 인공 심장 박동이 울리기 시작했습니다. 새로운 반세기가 눈앞에 놓입니다.',
        },
      },
      {
        id: 'organ_standard_public',
        label: '공공 보험 보급형 바이오 장기 모델로 교체하기',
        detail: '적정한 유지비로 110세 안팎의 건강한 노년을 엽니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1600),
          bioAugmentDelta: 1,
          bioMaintenanceDeltaMan: 260,
          statsDelta: { health: 12, happiness: 4, literacy: 5 },
          investDepthDelta: 1,
          addFlags: ['bio_augmented', 'cyber_organ_implanted'],
          chainNextEventId: 'crisis_bio_rejection_step2',
          milestoneTag: '보급형 바이오 장기 교체',
          outcomeText: '부담 가능한 보급형 인공장기를 이식받아 노후 자금을 지키면서도 활력을 되찾았습니다.',
        }),
      },
      {
        id: 'organ_partial_tissue_repair',
        label: '기계 교체 대신 기존 장기의 부분 세포 재생 치료만 받기',
        detail: '유지비 부담을 낮추며 완만히 건강을 보강합니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 700),
          statsDelta: { health: 12, happiness: 10, literacy: 4 },
          investDepthDelta: 0,
          outcomeText: '기계 부품은 아직 낯설다며 내 몸의 세포를 다독이는 온화한 치료를 택했습니다.',
        }),
      },
      {
        id: 'organ_decline_keep_legacy',
        label: '기계 장기를 거절하고 자연 수명을 받아들이며 유산 지키기',
        detail: '가족에게 남길 자산과 자연스러운 생의 마무리를 지킵니다.',
        effect: {
          statsDelta: { happiness: 14, health: 6, literacy: 5, career: 2 },
          investDepthDelta: 0,
          outcomeText: '기계에 의지해 세월을 붙잡기보다 자연의 섭리 안에서 담담히 살아가기로 했습니다.',
        },
      },
    ],
  },
  {
    id: 'cyber_maintenance_squeeze',
    category: 'market',
    minAge: 74,
    maxAge: 126,
    minYear: 2062,
    maxYear: 2160,
    priority: 82,
    depthAffinity: 'practical',
    condition: (state) => state.bioAugmentLevel >= 1,
    title: '인공장기 정기 부품 교체와 불어나는 유지비',
    description:
      '수명을 늘려 준 바이오 장기의 10년 주기 부품 교체 시기가 돌아왔습니다. 자산이 줄어드는 속도와 더 살고 싶은 마음 사이에서 저울질합니다.',
    choices: [
      {
        id: 'maint_upgrade_nextgen',
        label: '자산 일부를 헐어 최신 차세대 부품으로 업그레이드하기',
        detail: '120~130세 구간까지 안정적으로 수명을 더 늘립니다.',
        condition: (state) => state.cashMan + state.krStockMan + state.usStockMan >= 4000,
        effect: (state) => ({
          cashDeltaMan: -3200,
          bioAugmentDelta: 1,
          bioMaintenanceDeltaMan: 450,
          statsDelta: { health: 16, happiness: 4 },
          investDepthDelta: 1,
          removeFlags: ['bio_maintenance_unpaid'],
          milestoneTag: '인공장기 2차 업그레이드',
          outcomeText:
            state.age >= 100
              ? '새 부품으로 교체하고 나니 백 세를 넘긴 나이에도 또렷한 활력이 돌아왔습니다.'
              : `새 부품으로 교체하고 나니 ${state.age}세의 나이에도 또렷한 활력이 돌아왔습니다.`,
        }),
      },
      {
        id: 'maint_downgrade_economy',
        label: '고급 관리 대신 저비용 절전형 유지 모드로 낮추기',
        detail: '유지비를 크게 줄여 노후 파산을 막습니다.',
        effect: (state) => ({
          bioMaintenanceDeltaMan:
            state.bioMaintenanceCostMan > 120
              ? -Math.min(380, state.bioMaintenanceCostMan - 120)
              : 0,
          livingCostDeltaMan: -180,
          statsDelta: { health: 9, literacy: 8, happiness: 8 },
          investDepthDelta: 2,
          removeFlags: ['bio_maintenance_unpaid'],
          outcomeText: '과도한 유지비를 낮춰 자산이 마르지 않게 지키면서 안정적으로 몸을 관리했습니다.',
        }),
      },
      {
        id: 'maint_rebalance_income',
        label: '남은 금융자산을 배당과 연금형으로 바꿔 유지비 재원 마련하기',
        detail: '자산이 스스로 유지비를 내도록 구조를 짭니다.',
        effect: {
          setAllocation: { cashPct: 30, krStockPct: 20, usStockPct: 50, highRiskPct: 0 },
          pensionDeltaMan: 620,
          statsDelta: { literacy: 10, health: 8, happiness: 5 },
          investDepthDelta: 5,
          outcomeText: '매달 들어오는 현금흐름이 바이오 유지비를 충당하도록 포트폴리오를 다시 짰습니다.',
        },
      },
      {
        id: 'maint_pause_extension',
        label: '더 이상의 기계 연장은 멈추고 남은 자산을 가족과 나누기',
        detail: '유지비를 줄이고 자연스러운 마무리를 준비합니다.',
        effect: {
          bioMaintenanceDeltaMan: -500,
          statsDelta: { happiness: 15, literacy: 5, health: 1 },
          investDepthDelta: 0,
          addFlags: ['bio_maintenance_unpaid'],
          outcomeText: '충분히 오래 살았다며 기계 부품 대신 가족과 보낼 마지막 시간에 마음을 쏟았습니다.',
        },
      },
    ],
  },
  {
    id: 'cyber_memory_backup',
    category: 'life',
    minAge: 68,
    maxAge: 124,
    minYear: 2064,
    maxYear: 2160,
    priority: 66,
    depthAffinity: 'everyday',
    title: (state) =>
      state.age >= 95
        ? '신경 기억 보조 칩과 한 세기의 기억 보존'
        : '신경 기억 보조 칩과 평생의 기억 보존',
    description: (state) =>
      state.age >= 95
        ? '백 세 가까이 살다 보니 오래전 가족의 얼굴과 목소리가 흐려지기 시작합니다. 기억을 보존해 주는 신경 보조 칩 이식을 제안받았습니다.'
        : `긴 세월을 건너 ${state.age}세에 닿다 보니 오래전 가족의 얼굴과 목소리가 흐려지기 시작합니다. 기억을 보존해 주는 신경 보조 칩 이식을 제안받았습니다.`,
    choices: [
      {
        id: 'memchip_implant',
        label: '기억 보조 칩을 시술받아 평생의 추억을 선명하게 지키기',
        detail: '인지 건강과 기록 보존에 집중합니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 2200),
          bioMaintenanceDeltaMan: 240,
          statsDelta: { health: 6, happiness: 5, literacy: 6, career: 3 },
          investDepthDelta: 2,
          rippleLabel:
            state.age >= 95
              ? '신경 기억 보조 칩으로 한 세기의 추억을 지켜 냄'
              : '신경 기억 보조 칩으로 평생의 추억을 지켜 냄',
          outcomeText: '잊혀 가던 어린 시절 골목 풍경과 가족의 웃음소리가 다시 선명하게 떠올랐습니다.',
        }),
      },
      {
        id: 'memchip_archive_holo',
        label: '몸에 심는 대신 외부 기록 장치에 목소리와 이야기만 백업하기',
        detail: '부담 없는 비용으로 다음 세대에 기억을 남깁니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 350),
          statsDelta: { happiness: 10, health: 6, career: 3 },
          investDepthDelta: 0,
          outcomeText: state.flags.includes('has_child')
            ? '내 목소리와 사진, 삶의 이야기를 기록 장치에 담아 증손주들에게 선물했습니다.'
            : '내 목소리와 사진, 삶의 이야기를 기록 장치에 담아 다음 세대와 벗들에게 남겼습니다.',
        }),
      },
      {
        id: 'memchip_accept_forgetting',
        label: '흐려지는 기억마저 인간의 일부라며 자연스럽게 두기',
        detail: '비용 없이 마음의 평안을 지킵니다.',
        effect: {
          statsDelta: { happiness: 11, health: 7, literacy: 3 },
          investDepthDelta: 0,
          outcomeText: '아픈 기억은 흐려지고 따뜻한 감정만 남는 것도 축복이라며 담담히 웃었습니다.',
        },
      },
    ],
  },
  {
    id: 'cyber_century_second_career',
    category: 'career',
    minAge: 72,
    maxAge: 114,
    minYear: 2060,
    maxYear: 2160,
    priority: 64,
    depthAffinity: 'practical',
    condition: (state) => state.bioAugmentLevel >= 1,
    title: '백 세 시대의 새로운 일과 원격 자문',
    description: (state) =>
      `바이오 시술로 건강을 되찾고 나니 ${state.age}세에도 일할 기력이 충분합니다. ${state.age >= 100 ? '한 세기를 건넌' : '긴 세월을 건넌'} 통찰을 필요로 하는 자리가 들어왔습니다.`,
    choices: [
      {
        id: 'cent_take_advisory',
        label: '오랜 경험과 역사 감각을 살려 원격 자문역 맡기',
        detail: '바이오 유지비를 보태고 활력을 유지합니다.',
        effect: (state) => ({
          cashDeltaMan: 1600,
          statsDelta: { career: 5, happiness: 7, health: 2 },
          investDepthDelta: 2,
          outcomeText:
            state.age >= 100
              ? '한 세기 넘는 경제사를 몸으로 겪은 조언이 젊은 세대에게 큰 울림을 주었습니다.'
              : '수십 년의 경제사를 몸으로 겪은 조언이 젊은 세대에게 큰 울림을 주었습니다.',
        }),
      },
      {
        id: 'cent_teach_history',
        label: (state) =>
          state.age >= 100
            ? '젊은 세대에게 지난 100년의 생활사와 경제사를 들려주기'
            : '젊은 세대에게 평생 겪은 생활사와 경제사를 들려주기',
        detail: '돈보다 세대를 잇는 보람을 얻습니다.',
        effect: {
          statsDelta: { happiness: 11, health: 5, literacy: 3 },
          investDepthDelta: 0,
          outcomeText: '책에만 있던 시대를 직접 살아 본 산증인으로 강단에 서며 벅찬 하루를 보냈습니다.',
        },
      },
      {
        id: 'cent_full_leisure',
        label: '일은 이제 충분하다며 남은 세월은 여행과 휴식에 쓰기',
        detail: '건강과 여유를 마음껏 누립니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 600),
          statsDelta: { happiness: 12, health: 7 },
          investDepthDelta: -1,
          outcomeText: '길어진 수명은 더 일하라고 주어진 게 아니라 더 사랑하라고 주어진 것이라며 쉬어 갔습니다.',
        }),
      },
    ],
  },
  {
    id: 'cyber_generation_gap',
    category: 'life',
    minAge: 84,
    maxAge: 126,
    minYear: 2065,
    maxYear: 2160,
    priority: 56,
    depthAffinity: 'everyday',
    title: (state) =>
      state.flags.includes('has_child')
        ? '증손주 세대와 마주한 초장수 가족의 고민'
        : '초장수 시대 젊은 세대와 마주한 나눔의 고민',
    description: (state) =>
      state.flags.includes('has_child')
        ? '4대가 한 식탁에 둘러앉는 시대가 되었습니다. 오래 사는 어른의 유지비와 젊은 세대의 출발선 지원 사이에서 솔직한 대화가 오갑니다.'
        : state.age >= 95
          ? '백 살 가까이 살아가며 여러 세대 아래 청년들과 교류하는 시대가 되었습니다. 내 노후 유지비와 다음 세대 지원 사이에서 마음을 정합니다.'
          : `${state.age}세까지 살아가며 여러 세대 아래 청년들과 교류하는 시대가 되었습니다. 내 노후 유지비와 다음 세대 지원 사이에서 마음을 정합니다.`,
    choices: [
      {
        id: 'gen_early_seed_share',
        label: (state) =>
          state.flags.includes('has_child')
            ? '내 생전에 자산 일부를 미리 나누어 증손주 출발선을 돕기'
            : '내 생전에 자산 일부를 미리 나누어 청년 장학과 출발선을 돕기',
        detail: '자산은 줄지만 세대 간 온기가 깊어집니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1400),
          statsDelta: { happiness: 14, health: 5 },
          investDepthDelta: 0,
          addFlags: state.flags.includes('has_child')
            ? ['grandchild_supported']
            : ['family_care_pillar'],
          outcomeText: '떠난 뒤 물려주기보다 지금 눈앞에서 웃는 모습을 보겠다며 기꺼이 나누었습니다.',
        }),
      },
      {
        id: 'gen_stay_independent_proud',
        label: '끝까지 내 생활비와 유지비를 스스로 책임지는 독립 노후 지키기',
        detail: '주변에 부담을 주지 않는 단단한 기준을 세웁니다.',
        effect: (state) => ({
          livingCostDeltaMan: -120,
          statsDelta: { literacy: 9, health: 6, happiness: 5 },
          investDepthDelta: 2,
          outcomeText:
            state.age >= 100
              ? state.flags.includes('has_child')
                ? '백 살이 넘어도 자식에게 손 벌리지 않는 꼿꼿한 어른으로 존경받았습니다.'
                : '백 살이 넘어도 남에게 손 벌리지 않는 꼿꼿한 어른으로 존경받았습니다.'
              : state.flags.includes('has_child')
                ? '나이가 들어도 자식에게 손 벌리지 않는 꼿꼿한 어른으로 존경받았습니다.'
                : '나이가 들어도 남에게 손 벌리지 않는 꼿꼿한 어른으로 존경받았습니다.',
        }),
      },
      {
        id: 'gen_learn_new_culture',
        label: (state) =>
          state.flags.includes('has_child')
            ? '증손주에게 새 시대 문화를 배우며 세대 벽 허물기'
            : '젊은 세대에게 새 시대 문화를 배우며 세대 벽 허물기',
        detail: '마음이 젊어지고 세대 유대가 깊어집니다.',
        effect: {
          statsDelta: { happiness: 12, health: 6, literacy: 2 },
          investDepthDelta: 0,
          outcomeText: '새로운 도구와 놀이를 호기심 어린 눈으로 배우며 가장 인기 많은 어른이 되었습니다.',
        },
      },
    ],
  },
  {
    id: 'cyber_neural_market',
    category: 'market',
    minAge: 32,
    maxAge: 120,
    minYear: 2060,
    maxYear: 2160,
    minInvestDepth: 30,
    priority: 58,
    depthAffinity: 'deep',
    title: '자율 AI 자산 운용과 초장기 바이오 지수',
    description:
      '초장수 시대에 맞춰 50년 단위 복리를 자동 운용하는 자율 AI 신탁 계좌가 대중화되었습니다. 직접 운용할지 맡길지 결정합니다.',
    choices: [
      {
        id: 'neural_hybrid_oversight',
        label: '핵심 분산만 AI에 맡기고 큰 비중 결정은 내가 직접 쥐기',
        detail: '효율과 자기 원칙의 균형을 맞춥니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 1000);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 7, career: 3, health: 1 },
            investDepthDelta: 5,
            outcomeText: '자동화 도구의 편리함은 빌리되 위험 한도만큼은 내 손으로 직접 지켰습니다.',
          };
        },
      },
      {
        id: 'neural_frontier_bio_bet',
        label: '궤도 에너지와 장수 바이오 혁신 지수에 적극적으로 자금 싣기',
        detail: '큰 수익을 노리지만 높은 변동성을 감수합니다.',
        effect: (state, _market, ctx) => {
          const stake = Math.min(state.cashMan, 1200);
          return rollDeterministicOutcome({
            state,
            eventId: 'cyber_neural_market',
            choiceId: 'neural_frontier_bio_bet',
            successProb: 0.5,
            ctx,
            preview: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              statsDelta: { literacy: 5, career: 4, happiness: 3 },
              investDepthDelta: 8,
            },
            success: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: stake,
              windfallCashMan: Math.round(stake * 0.6),
              statsDelta: { literacy: 7, career: 4, happiness: 5 },
              investDepthDelta: 8,
              outcomeText:
                stake > 0
                  ? '차세대 바이오 상용화가 성공하며 노후 자금에 묵직한 여유가 더해졌습니다.'
                  : '투입할 현금이 없어 관망하며 다음 기회를 기다렸습니다.',
            },
            failure: {
              cashDeltaMan: -stake,
              highRiskDeltaMan: Math.round(stake * 0.4),
              statsDelta: { literacy: 5, happiness: -4 },
              investDepthDelta: 5,
              outcomeText: zeroCashOr(
                stake,
                '신기술 규제 강화로 급락을 맞아 분산의 중요성을 다시 확인했습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'neural_human_simple_bond',
        label: '복잡한 자율 알고리즘 대신 단순한 채권과 안전자산 유지하기',
        detail: '이해할 수 있는 자산만 들고 편안히 지냅니다.',
        effect: {
          setAllocation: { cashPct: 50, krStockPct: 15, usStockPct: 35, highRiskPct: 0 },
          statsDelta: { health: 8, happiness: 8, literacy: 4 },
          investDepthDelta: 1,
          outcomeText: '시대가 아무리 바뀌어도 내가 이해하는 자산만 쥔다는 기준을 끝까지 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'cyber_115_transcendence',
    category: 'life',
    minAge: 112,
    maxAge: 131,
    minYear: 2065,
    maxYear: 2160,
    priority: 99,
    depthAffinity: 'everyday',
    condition: (state) => state.bioAugmentLevel >= 2,
    title: (state) => `${state.age}세, 유한한 생의 마지막 갈림길`,
    description: (state) =>
      `${state.age}년의 긴 세월을 건너온 끝에, 육신과 기계 장치 모두 마지막 한계선에 닿았습니다. 이 긴 여행을 어떻게 매듭지을까요.`,
    choices: [
      {
        id: 'transcend_digital_mind',
        label: '평생의 기억과 의식을 디지털 아카이브로 전이하며 여정 마감하기',
        detail: '드문 초장수 전이 결말로 한 평생 기록을 완성합니다.',
        effect: (state) => ({
          triggerCyberTranscendence: true,
          cashDeltaMan: -Math.min(state.cashMan, 1600),
          statsDelta: { happiness: 6, literacy: 6 },
          milestoneTag: '의식 디지털 전이',
          outcomeText: '백 년 넘는 기억과 감정을 빛의 기록으로 옮긴 뒤 고요히 육신의 눈을 감았습니다.',
        }),
      },
      {
        id: 'transcend_one_last_decade',
        label: '마지막 인공장기 보수로 몇 해 더 이 세상의 바람을 느껴 보기',
        detail: '130세 상한까지 남은 시간을 끝까지 걸어 봅니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 1400),
          bioAugmentDelta: 1,
          statsDelta: { career: 4, health: 8, happiness: 4, literacy: 4 },
          milestoneTag: '120세 너머의 도전',
          outcomeText: '아직 보고 싶은 봄꽃이 남아 있다며 마지막 보수를 마치고 천천히 일어섰습니다.',
        }),
      },
      {
        id: 'transcend_peaceful_rest',
        label: (state) =>
          state.flags.includes('married') || state.flags.includes('has_child')
            ? '유지 장치를 멈추고 가족 손을 잡은 채 편안한 안식 맞기'
            : '유지 장치를 멈추고 가까운 이들 곁에서 편안한 안식 맞기',
        detail: '자연스럽고 따뜻한 작별로 한 평생을 닫습니다.',
        effect: (state) => ({
          triggerPassing: 'natural_passing',
          statsDelta: { happiness: 14, health: 8, career: 4, literacy: 4 },
          addFlags: ['family_care_pillar'],
          milestoneTag: '초장수 평온한 안식',
          outcomeText:
            state.flags.includes('married') || state.flags.includes('has_child')
              ? '긴 세월 고마웠다는 인사를 가족들에게 남기고 미소 지으며 평온히 잠들었습니다.'
              : '긴 세월 고마웠다는 인사를 가까운 이들에게 남기고 미소 지으며 평온히 잠들었습니다.',
        }),
      },
      {
        id: 'transcend_give_all_and_close',
        label: '남긴 자산과 기록을 다음 세대에 모두 환원하고 담담히 마감하기',
        detail: '나눔의 유산을 남기며 여정을 닫습니다.',
        effect: (state) => ({
          triggerPassing: 'natural_passing',
          cashDeltaMan: -Math.min(state.cashMan, 500),
          addFlags: state.flags.includes('has_child')
            ? ['charity_donor', 'grandchild_supported']
            : ['charity_donor', 'family_care_pillar'],
          statsDelta: { happiness: 13, literacy: 12, career: 5, health: 4 },
          milestoneTag: '전 재산 나눔 마무리',
          outcomeText: '빈손으로 와서 가득 채웠던 세월을 다음 세대에 돌려주고 가볍게 떠났습니다.',
        }),
      },
    ],
  },
];
