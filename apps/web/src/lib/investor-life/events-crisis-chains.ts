import { rollDeterministicOutcome, zeroCashOr } from './choice-helpers.js';
import type { LifeEventDefinition } from './types.js';

/**
 * Same-year multi-step inflection chains (isCrisisSubStep: true, delayYears = 0),
 * non-fatal bankruptcy rehabilitation branches, and pre-60 mortality survival cards
 * (isMortalityCrisis: true) so players always have agency against fatal pre-60 risks.
 */
export const CRISIS_CHAIN_EVENTS: readonly LifeEventDefinition[] = [
  // =========================================================================
  // Same-Year Multi-Step Inflection Chains (10)
  // =========================================================================
  {
    id: 'crisis_imf_step2',
    category: 'market',
    minAge: 20,
    maxAge: 70,
    minYear: 1997,
    maxYear: 1999,
    isCrisisSubStep: true,
    priority: 100,
    depthAffinity: 'practical',
    title: '외환위기 하반기, 구조조정 통보와 급매 시장',
    description:
      '연초 충격을 겨우 넘겼지만 가을이 되자 직장 구조조정과 아파트 급매, 환율 급등이 동시에 밀려옵니다. 같은 해 두 번째 결정을 내려야 합니다.',
    choices: [
      {
        id: 'imf2_defend_job_cut_cost',
        label: '연봉 동결을 받아들이고 생활비를 줄여 일자리 지키기',
        detail: '소득은 잠시 멈추지만 고정 현금흐름을 지킵니다.',
        effect: {
          livingCostDeltaMan: -240,
          statsDelta: { career: 6, health: 0, happiness: 3, literacy: 1 },
          investDepthDelta: 1,
          addFlags: ['survived_imf'],
          rippleLabel: '외환위기 하반기 구조조정에서 지출 축소로 버팀',
          outcomeText: '상여금 없는 해를 견뎌 내며 직장과 가계 현금흐름을 지켜냈습니다.',
        },
      },
      {
        id: 'imf2_gold_campaign_community',
        label: '금 모으기에 소액 동참하고 가족과 지출 구조 다시 짜기',
        detail: '위기 속 공동체 연대와 절약 습관을 얻습니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 180),
          livingCostDeltaMan: -180,
          statsDelta: { happiness: 6, literacy: 3, health: 1 },
          investDepthDelta: 0,
          addFlags: ['survived_imf'],
          outcomeText: '줄 서서 금반지를 내놓던 겨울을 함께 건너며 가족 결속이 깊어졌습니다.',
        }),
      },
      {
        id: 'imf2_buy_recovery_shares',
        label: '공포가 정점에 달한 연말에 남은 현금 일부로 국내 주식 담기',
        detail: '반등에 올라타면 자산 체급이 바뀝니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 900);
          return {
            cashDeltaMan: -buy,
            krStockDeltaMan: buy,
            statsDelta: { literacy: 8, health: -2 },
            investDepthDelta: 7,
            addFlags: buy > 0 ? ['survived_imf', 'crash_buyer'] : ['survived_imf'],
            milestoneTag: buy > 0 ? 'IMF 연말 분할 매수' : undefined,
            outcomeText: zeroCashOr(
              buy,
              '거리마다 실직 소식이 돌던 연말에 손 떨리며 주식 비중을 늘렸습니다.',
            ),
          };
        },
      },
      {
        id: 'imf2_pivot_small_trade',
        label: '불안한 회사 대신 퇴직금을 준비해 독립 업종 알아보기',
        detail: '새 일터를 개척하지만 초기 부담이 큽니다.',
        effect: {
          incomeDeltaMan: 260,
          statsDelta: { career: 7, literacy: 5, health: -2 },
          investDepthDelta: 3,
          addFlags: ['survived_imf'],
          outcomeText: '평생직장 시대가 끝났음을 체감하고 스스로 먹고살 길을 모색했습니다.',
        },
      },
    ],
  },
  {
    id: 'crisis_gfc_step2',
    category: 'market',
    minAge: 20,
    maxAge: 75,
    minYear: 2008,
    maxYear: 2009,
    isCrisisSubStep: true,
    priority: 100,
    depthAffinity: 'practical',
    title: '금융위기 연말, 환율 1500원과 펀드 해지 고민',
    description:
      '가을 폭락 뒤에도 연말까지 공포가 식지 않습니다. 마이너스 40%가 찍힌 통장을 두고 지금 어떻게 움직일지 결정합니다.',
    choices: [
      {
        id: 'gfc2_keep_monthly_dca',
        label: '평가 손실을 덮어 두고 매달 정해진 금액 그대로 넣기',
        detail: '바닥 구간에서 수량을 모아 회복 탄력을 높입니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 700);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 9, career: 3, health: 3, happiness: 3 },
            investDepthDelta: 6,
            addFlags: ['survived_gfc'],
            rippleLabel: '2008년 연말 공포장에서 적립 매수를 멈추지 않음',
            outcomeText: '뉴스를 끄고 월급날 적립을 이어 간 선택이 이듬해 큰 반등으로 돌아왔습니다.',
          };
        },
      },
      {
        id: 'gfc2_paydown_loan_first',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '치솟는 대출 이자를 줄이려 현금으로 빚부터 갚기'
            : '고금리 예금과 비상 현금으로 가계 방어선 굳히기',
        detail: '이자 압박을 줄이고 밤잠을 지킵니다.',
        effect: (state) => {
          const totalDebt = state.otherDebtMan + state.mortgageDebtMan;
          const repay = Math.min(state.cashMan, totalDebt, 1000);
          return {
            cashDeltaMan: -repay,
            debtDeltaMan: -repay,
            statsDelta: { health: 8, happiness: 6, literacy: 5 },
            investDepthDelta: 1,
            addFlags: ['survived_gfc'],
            outcomeText:
              repay > 0
                ? '불확실한 수익률 대신 확실한 이자 절감을 택해 가계를 지켰습니다.'
                : '빚 없는 강점을 살려 비상 현금과 예금 비중을 굳히며 금융위기를 넘겼습니다.',
          };
        },
      },
      {
        id: 'gfc2_exchange_dollar_profit',
        label: '환율 급등으로 오른 달러 자산을 일부 원화로 바꿔 비상금 채우기',
        detail: '환차익을 챙겨 생활 여유를 확보합니다.',
        effect: {
          setAllocation: { cashPct: 40, krStockPct: 25, usStockPct: 30, highRiskPct: 5 },
          statsDelta: { literacy: 9, career: 4, happiness: 5, health: 2 },
          investDepthDelta: 4,
          addFlags: ['survived_gfc', 'all_weather_builder'],
          outcomeText: '치솟은 환율을 기회 삼아 외화 일부를 원화 현금으로 돌려 숨통을 틔웠습니다.',
        },
      },
      {
        id: 'gfc2_focus_day_job_rest',
        label: '계좌 화면을 닫고 본업 성과와 가족 돌봄에 집중하기',
        detail: '마음 건강과 본업 자리를 지킵니다.',
        effect: {
          statsDelta: { career: 6, happiness: 6, health: 4 },
          investDepthDelta: -1,
          addFlags: ['survived_gfc'],
          outcomeText: '시장 걱정을 내려놓고 일터와 가족에 집중하며 어두운 겨울을 넘겼습니다.',
        },
      },
    ],
  },
  {
    id: 'crisis_covid_step2',
    category: 'market',
    minAge: 20,
    maxAge: 75,
    minYear: 2020,
    maxYear: 2021,
    isCrisisSubStep: true,
    priority: 100,
    depthAffinity: 'practical',
    title: '2020년 하반기, 쏟아진 유동성과 자산 급반등',
    description:
      '봄 폭락이 거짓말처럼 지나가고 하반기에는 주식과 집값이 함께 치솟습니다. 지금이라도 따라 탈지, 호흡을 고를지 갈림길입니다.',
    choices: [
      {
        id: 'covid2_rebalance_calm',
        label: '급등한 주식 비중 일부를 현금으로 덜어 균형 맞추기',
        detail: '다가올 변동성에 대비해 이익을 챙깁니다.',
        effect: {
          setAllocation: { cashPct: 30, krStockPct: 25, usStockPct: 40, highRiskPct: 5 },
          statsDelta: { literacy: 7, health: 4, happiness: 4 },
          investDepthDelta: 5,
          addFlags: ['survived_covid'],
          outcomeText: '과열 분위기를 보며 미리 비중을 다듬어 흔들리지 않을 틀을 세웠습니다.',
        },
      },
      {
        id: 'covid2_add_us_tech',
        label: '비대면 성장 흐름을 보고 미국 기술주 비중을 더 늘리기',
        detail: '상승 탄력을 크게 타지만 변동성도 커집니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 900);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 5, career: 2, happiness: 2 },
            investDepthDelta: 7,
            addFlags: buy > 0 ? ['survived_covid', 'us_stock_believer'] : ['survived_covid'],
            outcomeText: zeroCashOr(
              buy,
              '재택과 온라인 전환이 일상이 되는 걸 보며 글로벌 기술주에 힘을 실었습니다.',
            ),
          };
        },
      },
      {
        id: 'covid2_upgrade_home_space',
        label: '집에 머무는 시간이 길어져 주거 환경과 가족 생활을 먼저 챙기기',
        detail: '일상 만족도와 건강을 높입니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 400),
          statsDelta: { happiness: 9, health: 6 },
          investDepthDelta: -1,
          addFlags: ['survived_covid'],
          outcomeText: '시세판 대신 가족과 머무는 집을 편안하게 꾸미며 긴 봉쇄 기간을 버텼습니다.',
        }),
      },
      {
        id: 'covid2_build_remote_skill',
        label: '원격 근무 흐름에 맞춰 부업과 디지털 직무 역량 키우기',
        detail: '본업 몸값과 추가 수입 기반을 다집니다.',
        effect: {
          incomeDeltaMan: 360,
          statsDelta: { career: 8, health: -2, happiness: 2 },
          investDepthDelta: 1,
          addFlags: ['survived_covid'],
          outcomeText: '출퇴근이 줄어든 시간을 실무 공부에 써서 다음 이직의 발판을 만들었습니다.',
        },
      },
    ],
  },
  {
    id: 'crisis_2022_rate_step2',
    category: 'market',
    minAge: 20,
    maxAge: 75,
    minYear: 2022,
    maxYear: 2023,
    isCrisisSubStep: true,
    priority: 100,
    depthAffinity: 'practical',
    title: '금리 쇼크 연말, 뛰는 이자와 식어 가는 거래',
    description:
      '기준금리가 연달아 오르며 대출 이자 통지서가 매달 무거워집니다. 주식도 집값도 함께 내리는 연말에 가계 전략을 다시 짭니다.',
    choices: [
      {
        id: 'rate2_switch_fixed_repay',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '고정금리 대환과 원금 상환으로 이자 압박 줄이기'
            : '고금리 예금 만기를 나눠 비상 현금 수익 챙기기',
        detail: '현금은 줄지만 가계 숨통을 틔웁니다.',
        effect: (state) => {
          const totalDebt = state.otherDebtMan + state.mortgageDebtMan;
          const repay = Math.min(state.cashMan, totalDebt, 900);
          return {
            cashDeltaMan: -repay,
            debtDeltaMan: -repay,
            statsDelta: { literacy: 7, health: 4, happiness: 3 },
            investDepthDelta: 4,
            addFlags: ['survived_2022'],
            outcomeText:
              repay > 0
                ? '변동금리 불안을 끊고 원금을 줄여 고금리 겨울을 버틸 여력을 만들었습니다.'
                : '대출이 없어 고금리 예금 만기를 쪼개 굴리며 안전한 이자 수익을 챙겼습니다.',
          };
        },
      },
      {
        id: 'rate2_park_high_deposit',
        label: '연 4%대 예금과 채권에 여유 자금을 두고 회복기 기다리기',
        detail: '안정적인 이자 수익과 마음의 평온을 챙깁니다.',
        effect: {
          setAllocation: { cashPct: 50, krStockPct: 15, usStockPct: 30, highRiskPct: 5 },
          statsDelta: { health: 6, happiness: 5, literacy: 4 },
          investDepthDelta: 3,
          addFlags: ['survived_2022'],
          outcomeText: '무리하게 바닥을 맞히려 들지 않고 높아진 예금 금리를 활용하며 숨을 골랐습니다.',
        },
      },
      {
        id: 'rate2_accumulate_us_index',
        label: '하락한 글로벌 지수를 분할 매수하며 다음 사이클 준비하기',
        detail: '단기 고통을 감수하고 수량을 늘립니다.',
        effect: (state) => {
          const buy = Math.min(state.cashMan, 800);
          return {
            cashDeltaMan: -buy,
            usStockDeltaMan: buy,
            statsDelta: { literacy: 7, happiness: -1 },
            investDepthDelta: 7,
            addFlags: buy > 0 ? ['survived_2022', 'crash_buyer'] : ['survived_2022'],
            outcomeText: zeroCashOr(
              buy,
              '금리 공포가 가장 컸던 겨울에 나눠 담은 지수가 훗날 효자가 되었습니다.',
            ),
          };
        },
      },
      {
        id: 'rate2_cut_fixed_spending',
        label: '구독과 외식을 줄여 생활비 구조를 가볍게 다시 세팅하기',
        detail: '일상 지출을 줄여 저축 여력을 지킵니다.',
        effect: {
          livingCostDeltaMan: -220,
          statsDelta: { health: 4, happiness: 4, literacy: 4 },
          investDepthDelta: 0,
          addFlags: ['survived_2022'],
          rippleLabel: '고금리 시기에 고정 생활비 눈높이를 낮춤',
          outcomeText: '매달 새던 고정비를 정리하고 나니 금리가 올라도 생활이 흔들리지 않았습니다.',
        },
      },
    ],
  },
  {
    id: 'crisis_bankruptcy_rehab',
    category: 'life',
    minAge: 20,
    maxAge: 132,
    isCrisisSubStep: true,
    priority: 100,
    depthAffinity: 'everyday',
    title: '감당 못 할 빚과 파산 벼랑 끝 갈림길',
    description:
      '순자산이 마이너스 5천만 원 아래로 내려가며 매달 이자만으로도 버티기 어렵습니다. 이번이 빚을 정리하고 살아남을 마지막 기회입니다.',
    choices: [
      {
        id: 'rehab_court_restructure',
        label: (state) =>
          state.year < 2004
            ? '자산을 정리하고 채무 조정으로 바닥부터 다시 시작하기'
            : '자산을 정리하고 개인회생으로 바닥부터 다시 시작하기',
        detail: '보유 자산을 정리해 채무 대부분을 감면받고 안전 자산 중심으로 다시 출발합니다.',
        effect: (state) => {
          const liquidBefore =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const willSellHome = state.housing === 'owner' && state.homeValueMan > 0;
          const homeNetSale = willSellHome
            ? Math.round(state.homeValueMan * 0.97) - state.mortgageDebtMan
            : 0;
          const postSaleLiquid = liquidBefore + (homeNetSale > 0 ? homeNetSale : 0);
          const postSaleOtherDebt =
            state.otherDebtMan + (homeNetSale < 0 ? Math.abs(homeNetSale) : 0);
          const baseForgive = Math.round(postSaleOtherDebt * 0.75);
          // Ensure guaranteed-survival court restructuring always lifts net worth safely above -5,000만
          const minSafeForgive = Math.max(0, -2000 - (postSaleLiquid - postSaleOtherDebt));
          const forgive = Math.min(postSaleOtherDebt, Math.max(baseForgive, minSafeForgive));
          const hasDebt = forgive > 0;
          return {
            sellHome: state.housing === 'owner',
            debtForgiveMan: forgive,
            livingCostDeltaMan: -340,
            setAllocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
            statsDelta: { health: 4, literacy: 8, career: 1, happiness: -2 },
            investDepthDelta: 1,
            addFlags: ['bankruptcy_rehab_done', 'debt_rebuilder'],
            removeFlags: ['bankrupted'],
            milestoneTag: state.year < 2004 ? '채무 조정 재기' : '개인회생 재기',
            rippleLabel: '벼랑 끝에서 채무를 털어 내고 안전 자산 중심으로 다시 출발함',
            outcomeText: hasDebt
              ? '보유 자산을 처분하고 채무 대부분을 조정받아 파산을 피했습니다. 이제 다시 무너지면 돌아올 길이 없습니다.'
              : '가계 지출을 최저선으로 낮추고 안전 자산 중심으로 살림을 다시 세웠습니다.',
          };
        },
      },
      {
        id: 'rehab_austere_double_work',
        label: '남은 역량과 일감에 올인해 마지막 역전 승부 걸기',
        detail: '성공하면 채무 절반 이상을 덜고 소득이 반등하지만 실패하면 즉시 파산합니다.',
        effect: (state, _market, ctx) => {
          const liquidBefore =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const nwBefore =
            liquidBefore + (state.homeValueMan - state.mortgageDebtMan) - state.otherDebtMan;
          const totalDebt = state.otherDebtMan + state.mortgageDebtMan;
          const baseForgive = Math.round(
            Math.max(state.otherDebtMan, Math.max(0, -nwBefore)) * 0.55,
          );
          // Winning the cliff gamble must lift net worth safely above -5,000만 so next turn does not instant-kill
          const minWinForgive = Math.max(0, -2500 - nwBefore);
          const forgive = Math.min(totalDebt, Math.max(baseForgive, minWinForgive));
          const hasDebt = forgive > 0;
          const successProb = Math.min(
            0.65,
            Math.max(0.42, 0.42 + (state.stats.literacy + state.stats.career - 100) * 0.0025),
          );
          return rollDeterministicOutcome({
            state,
            eventId: 'crisis_bankruptcy_rehab',
            choiceId: 'rehab_austere_double_work',
            successProb,
            ctx,
            preview: {
              debtForgiveMan: 0,
              incomeDeltaMan: 0,
              livingCostDeltaMan: -240,
              statsDelta: { career: 2, health: -6, happiness: -4 },
            },
            success: {
              debtForgiveMan: forgive,
              incomeDeltaMan: 700,
              livingCostDeltaMan: -240,
              statsDelta: { career: 10, literacy: 4, health: -4, happiness: 5 },
              investDepthDelta: 2,
              addFlags: ['bankruptcy_rehab_done', 'debt_rebuilder'],
              removeFlags: ['bankrupted'],
              milestoneTag: '벼랑 끝 역전 생존',
              rippleLabel: '파산 직전 승부에서 버텨 내며 소득과 가계를 되살림',
              outcomeText: hasDebt
                ? '밤낮없이 일감과 협상에 매달려 채무 절반 넘게 덜어 내고 소득 반등의 발판을 만들었습니다.'
                : '밤낮없이 일감과 협상에 매달려 소득 반등의 발판을 만들었습니다.',
            },
            failure: {
              livingCostDeltaMan: -240,
              statsDelta: { career: 2, health: -6, happiness: -4 },
              addFlags: ['bankrupted'],
              triggerBankruptcy: true,
              milestoneTag: '파산 선고',
              outcomeText: '마지막 승부까지 버텨 보았지만 불어난 이자를 감당하지 못하고 끝내 파산에 이르렀습니다.',
            },
          });
        },
      },
      {
        id: 'rehab_declare_bankruptcy',
        label: '더 버티지 않고 파산 선고를 받아들이기',
        detail: '채무 부담을 내려놓고 현재 시점에서 파산 결산으로 마무리합니다.',
        effect: {
          statsDelta: { health: -4, happiness: -6 },
          addFlags: ['bankrupted'],
          triggerBankruptcy: true,
          milestoneTag: '파산 선고',
          outcomeText: '감당할 수 없는 채무 앞에서 파산 선고를 받아들이며 치열했던 투자 기록을 여기서 닫았습니다.',
        },
      },
    ],
  },
  {
    id: 'crisis_bankruptcy_rehab_2',
    category: 'life',
    minAge: 24,
    maxAge: 110,
    isCrisisSubStep: true,
    priority: 100,
    depthAffinity: 'everyday',
    title: '다시 찾아온 채무 위기와 마지막 생활 재정비',
    description:
      '고비를 넘긴 뒤에도 빚이 다시 불어났습니다. 이번에는 소비와 자산 구조를 근본부터 가볍게 바꾸지 않으면 버티기 어렵습니다.',
    choices: [
      {
        id: 'rehab2_public_relief',
        label: '신용회복위원회 채무조정으로 원금 감면과 장기 분할 받기',
        detail: '부채 부담을 크게 덜고 기존 일터를 유지하며 기초 생활에 집중합니다.',
        effect: (state) => ({
          debtForgiveMan: Math.round(state.otherDebtMan * 0.8),
          livingCostDeltaMan: -200,
          statsDelta: { career: 7, literacy: 6, health: 3, happiness: 1 },
          investDepthDelta: 1,
          addFlags: ['debt_rebuilder'],
          outcomeText: '공공 채무조정 제도의 도움을 받아 숨통을 틔우고 소박한 일상을 다시 꾸렸습니다.',
        }),
      },
      {
        id: 'rehab2_downsize_region',
        label: '주거비가 낮은 지방 소도시로 내려가 고정비부터 절반 줄이기',
        detail: '도시를 떠나 새 터전에서 안정감을 되찾습니다.',
        effect: (state) => ({
          setRegion: 'rural_town',
          sellHome: state.housing === 'owner',
          debtForgiveMan: Math.round(state.otherDebtMan * 0.68),
          livingCostDeltaMan: -300,
          statsDelta: { health: 9, happiness: 8 },
          investDepthDelta: 0,
          addFlags: ['debt_rebuilder', 'rural_homestead'],
          outcomeText: '비싼 도시 고정비를 털고 지방 소도시에서 마음 편한 새 출발을 열었습니다.',
        }),
      },
      {
        id: 'rehab2_cash_only_life',
        label: '대출과 투자 계좌를 모두 닫고 현금 생활만 고수하기',
        detail: '다시는 빚에 흔들리지 않는 단단한 기준을 세웁니다.',
        effect: (state) => ({
          debtForgiveMan: Math.round(state.otherDebtMan * 0.72),
          livingCostDeltaMan: -240,
          setAllocation: { cashPct: 80, krStockPct: 10, usStockPct: 10, highRiskPct: 0 },
          statsDelta: { literacy: 8, health: 6, happiness: 5 },
          investDepthDelta: -3,
          addFlags: ['safety_first', 'debt_rebuilder'],
          outcomeText: '수중에 있는 현금 안에서만 사는 습관으로 바꾸며 비로소 밤잠을 되찾았습니다.',
        }),
      },
    ],
  },
  {
    id: 'crisis_career_burnout_step2',
    category: 'career',
    minAge: 28,
    maxAge: 62,
    minYear: 1975,
    isCrisisSubStep: true,
    priority: 98,
    depthAffinity: 'everyday',
    title: '응급실 퇴원 직후, 일터 복귀 방식 결정',
    description:
      '급한 불은 껐지만 의사도 가족도 예전처럼 일하면 다시 쓰러진다고 말립니다. 당장 다음 달부터 어떻게 일할지 정해야 합니다.',
    choices: [
      {
        id: 'burn2_shift_light_role',
        label: '연봉이 조금 줄더라도 야근 없는 부서로 옮기기',
        detail: '소득을 살짝 양보하고 수명과 건강을 지킵니다.',
        effect: {
          incomeMultiplier: 0.97,
          statsDelta: { health: 14, happiness: 10, literacy: 3, career: 4 },
          investDepthDelta: 0,
          rippleLabel: '건강 경고 이후 야근 없는 일터로 속도를 낮춤',
          outcomeText: '저녁이 있는 자리로 옮기고 나니 몸의 경고 신호가 서서히 잦아들었습니다.',
        },
      },
      {
        id: 'burn2_sabbatical_reset',
        label: '비상금으로 석 달 무급 휴직을 쓰고 생활 습관부터 고치기',
        detail: '현금은 쓰지만 체력을 크게 끌어올립니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 400),
          statsDelta: { health: 13, happiness: 7, career: 2, literacy: 9 },
          investDepthDelta: -1,
          outcomeText: '잠시 멈춰 서서 운동과 식단을 되찾으며 남은 수십 년을 버틸 체력을 얻었습니다.',
        }),
      },
      {
        id: 'burn2_manage_with_clinic',
        label: '지금 자리를 유지하되 정기 검진과 약물 관리에 비용 쓰기',
        detail: '커리어를 이어 가면서 건강 위험을 관리합니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 350),
          livingCostDeltaMan: 120,
          statsDelta: { health: 2, career: 7, literacy: 3, happiness: -2 },
          investDepthDelta: 1,
          outcomeText: '병원 검진을 빠뜨리지 않으며 커리어와 건강 사이 줄타기를 이어 갔습니다.',
        }),
      },
    ],
  },
  {
    id: 'crisis_senior_crash_step2',
    category: 'market',
    minAge: 60,
    maxAge: 115,
    minYear: 1985,
    isCrisisSubStep: true,
    priority: 98,
    depthAffinity: 'practical',
    title: '은퇴 폭락장 2단계, 생활비 인출 전략 조정',
    description:
      '자산 평가액이 크게 줄어든 상태에서 매달 생활비를 계속 빼 쓰면 원금이 빠르게 마릅니다. 노후 인출 규칙을 다시 세워야 합니다.',
    choices: [
      {
        id: 's_crash2_cut_withdrawal',
        label: '회복될 때까지 2년간 여행과 큰 지출을 줄여 인출액 낮추기',
        detail: '원금 훼손을 막아 장기 노후 자금을 지킵니다.',
        effect: {
          livingCostDeltaMan: -240,
          statsDelta: { literacy: 7, happiness: -1, health: 2 },
          investDepthDelta: 4,
          rippleLabel: '은퇴 폭락기에 인출액을 줄여 시퀀스 리스크를 막음',
          outcomeText: '주식을 헐값에 팔지 않고 지출을 줄여 버틴 덕분에 계좌가 회복할 시간을 벌었습니다.',
        },
      },
      {
        id: 's_crash2_part_time_bridge',
        label: '소일거리나 자문 일로 생활비 일부를 벌어 자산 인출 멈추기',
        detail: '체력은 쓰지만 계좌를 온전히 지켜 냅니다.',
        effect: {
          cashDeltaMan: 700,
          statsDelta: { career: 4, health: -3, happiness: 3 },
          investDepthDelta: 2,
          outcomeText: '잠시 다시 일터에 나가 생활비를 메우며 폭락장 매도를 피했습니다.',
        },
      },
      {
        id: 's_crash2_cash_buffer_lock',
        label: '남은 자산 중 3년 치 생활비를 안전 예금 통장에 따로 묶기',
        detail: '당장 심리적 안정을 되찾습니다.',
        effect: {
          setAllocation: { cashPct: 55, krStockPct: 15, usStockPct: 30, highRiskPct: 0 },
          statsDelta: { health: 6, happiness: 6, literacy: 4 },
          investDepthDelta: 3,
          outcomeText: '당장 쓸 3년 치 생활비를 따로 떼어 놓으니 시장 등락에도 마음이 편안해졌습니다.',
        },
      },
    ],
  },
  {
    id: 'crisis_bio_rejection_step2',
    category: 'life',
    minAge: 50,
    maxAge: 128,
    minYear: 2056,
    isCrisisSubStep: true,
    priority: 98,
    depthAffinity: 'everyday',
    title: '인공장기 이식 후 1년 차, 거부 반응과 유지비 협상',
    description:
      '새로 이식한 바이오 인공장기가 몸에 적응하는 과정에서 정기 튜닝과 면역 조절 비용이 예상보다 높게 청구되었습니다.',
    choices: [
      {
        id: 'bio2_premium_tuning',
        label: '비용이 들더라도 최신 정밀 튜닝을 받아 안정적으로 적응시키기',
        detail: '큰돈이 들지만 120세 이상 초장수 기반이 탄탄해집니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 2200),
          bioMaintenanceDeltaMan: 250,
          statsDelta: { health: 16, happiness: 5 },
          investDepthDelta: 0,
          removeFlags: ['bio_maintenance_unpaid'],
          rippleLabel: '인공장기 정밀 적응에 성공해 초장수 궤도에 오름',
          outcomeText: '거부 반응이 말끔히 사라지고 50대 시절 못지않은 심폐 활력이 돌아왔습니다.',
        }),
      },
      {
        id: 'bio2_public_insurance_plan',
        label: '공공 바이오 보험 보급형 관리 프로그램으로 전환하기',
        detail: '유지비 부담을 낮추고 안정적으로 관리합니다.',
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 700),
          bioMaintenanceDeltaMan: -150,
          statsDelta: { health: 8, literacy: 4, happiness: 4 },
          investDepthDelta: 1,
          removeFlags: ['bio_maintenance_unpaid'],
          outcomeText: '고급 옵션 대신 공공 보험 관리로 갈아타며 노후 자금과 건강의 균형을 맞췄습니다.',
        }),
      },
      {
        id: 'bio2_minimal_care_accept',
        label: '추가 시술 없이 최소 유지 관리만 받으며 자연 리듬 따르기',
        detail: '자산은 지키지만 장기 수명 연장 폭은 줄어듭니다.',
        effect: {
          bioMaintenanceDeltaMan: -280,
          livingCostDeltaMan: -50,
          statsDelta: { health: 2, happiness: 9 },
          investDepthDelta: 0,
          outcomeText: '기계에 모든 노후 자금을 쏟기보다 편안한 일상을 지키기로 마음을 정했습니다.',
        },
      },
    ],
  },
  {
    id: 'crisis_future_ai_shock_step2',
    category: 'career',
    minAge: 22,
    maxAge: 68,
    minYear: 2027,
    isCrisisSubStep: true,
    priority: 96,
    depthAffinity: 'practical',
    title: 'AI 자동화 2단계, 팀 축소와 새 역할 선택',
    description:
      '시범 도입이 끝나고 회사 전체 업무의 절반이 AI 에이전트로 넘어갔습니다. 남은 자리에서 역할을 바꿀지 독립할지 결정할 때입니다.',
    choices: [
      {
        id: 'ai2_lead_agent_ops',
        label: 'AI 작업 결과를 검수하고 책임지는 운영 리더 역할 맡기',
        detail: '몸값은 오르지만 의사결정 책임과 압박이 커집니다.',
        effect: {
          incomeDeltaMan: 650,
          statsDelta: { career: 9, literacy: 4, health: -3 },
          investDepthDelta: 2,
          rippleLabel: 'AI 자동화 재편에서 검수 리더로 살아남음',
          outcomeText: '단순 작성 업무 대신 AI 결과물을 검증하는 핵심 인력으로 자리를 굳혔습니다.',
        },
      },
      {
        id: 'ai2_human_care_service',
        label: '기계가 대체하기 어려운 대면 상담이나 현장 서비스로 옮기기',
        detail: '소득 변동은 적고 사람 냄새 나는 일상을 지킵니다.',
        effect: {
          incomeDeltaMan: 220,
          statsDelta: { happiness: 8, health: 6, career: 3 },
          investDepthDelta: -1,
          outcomeText: '사람과 직접 눈을 맞추는 일로 옮겨 자동화 파도 밖에서 안정감을 찾았습니다.',
        },
      },
      {
        id: 'ai2_solo_micro_studio',
        label: 'AI 도구를 혼자 다루는 1인 전문 스튜디오로 독립하기',
        detail: '고정비는 낮고 성과에 따라 큰 수익을 노립니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '1인 AI 스튜디오 대표',
          incomeDeltaMan: 520,
          statsDelta: { career: 7, literacy: 5, happiness: 4, health: -2 },
          investDepthDelta: 3,
          addFlags: ['freelance_veteran'],
          outcomeText: '예전에는 다섯 명이 하던 일을 혼자 해내며 가벼운 1인 사업체를 세웠습니다.',
        },
      },
    ],
  },

  // =========================================================================
  // Pre-60 Mortality Survival Branch Cards (4, isMortalityCrisis: true)
  // Triggered instead of unfair silent pre-60 death!
  // =========================================================================
  {
    id: 'mortality_crisis_acute_illness',
    category: 'life',
    minAge: 15,
    maxAge: 59,
    isMortalityCrisis: true,
    priority: 100,
    depthAffinity: 'everyday',
    title: '갑작스러운 급성 질환과 수술실 앞 갈림길',
    description:
      '평소와 다르지 않던 날 극심한 통증으로 병원에 실려 왔습니다. 의사는 당장 큰 수술과 장기 치료가 필요하다고 말합니다.',
    choices: [
      {
        id: 'mort_ill_full_treatment',
        label: '모아 둔 비상금을 모두 써서라도 최고 수준의 수술과 치료 받기',
        detail: '큰 비용이 나가지만 생존 가능성을 최대한 끌어올립니다.',
        effect: (state, _market, ctx) => {
          const cost = Math.min(state.cashMan, 2200);
          const surviveProb = Math.min(0.95, 0.78 + (state.stats.health / 100) * 0.17);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_acute_illness',
            choiceId: 'mort_ill_full_treatment',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -cost,
              statsDelta: { health: 12, happiness: 4, career: 3 },
            },
            success: {
              cashDeltaMan: -cost,
              statsDelta: { health: 18, happiness: 6, career: 3 },
              milestoneTag: '중병 수술 극복',
              rippleLabel: '급성 질환을 집중 치료로 이겨 내고 건강을 다시 챙김',
              outcomeText: '긴 수술과 재활 끝에 고비를 넘겼습니다. 살아 있다는 사실이 가장 큰 다행으로 다가왔습니다.',
            },
            failure: {
              cashDeltaMan: -cost,
              statsDelta: { health: -30 },
              triggerPassing: 'health_passing',
              outcomeText: '끝까지 버텨 보려 애썼지만 병세가 깊어져 사랑하는 이들에게 마지막 인사를 남겼습니다.',
            },
          });
        },
      },
      {
        id: 'mort_ill_debt_surgery',
        label: '치료비가 모자라더라도 대출을 받아 즉시 수술대에 오르기',
        detail: '빚은 생기지만 생명을 먼저 살립니다.',
        effect: (state, _market, ctx) => {
          const surviveProb = Math.min(0.92, 0.74 + (state.stats.health / 100) * 0.16);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_acute_illness',
            choiceId: 'mort_ill_debt_surgery',
            successProb: surviveProb,
            ctx,
            preview: {
              debtDeltaMan: 1200,
              statsDelta: { health: 10, career: 4, happiness: 1 },
            },
            success: {
              debtDeltaMan: 1200,
              statsDelta: { health: 16, career: 4, happiness: 4 },
              milestoneTag: '수술 고비 극복',
              outcomeText: '병원비 빚은 남았지만 목숨을 건져 다시 가족 품으로 돌아왔습니다.',
            },
            failure: {
              debtDeltaMan: 1000,
              statsDelta: { health: -30 },
              triggerPassing: 'health_passing',
              outcomeText: '어렵게 수술대에 올랐으나 회복의 문턱을 넘지 못하고 이른 생을 마감했습니다.',
            },
          });
        },
      },
      {
        id: 'mort_ill_conservative_care',
        label: '수술 대신 약물 치료와 장기 요양으로 버텨 보기',
        detail: '비용은 아끼지만 병세가 악화될 위험이 있습니다.',
        effect: (state, _market, ctx) => {
          const cost = Math.min(state.cashMan, 400);
          const surviveProb = Math.min(0.84, 0.56 + (state.stats.health / 100) * 0.25);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_acute_illness',
            choiceId: 'mort_ill_conservative_care',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -cost,
              statsDelta: { health: 4, literacy: 4, happiness: 2 },
            },
            success: {
              cashDeltaMan: -cost,
              statsDelta: { health: 10, literacy: 5, happiness: 4 },
              outcomeText: '오랜 요양 끝에 다행히 병세가 가라앉아 일상을 되찾았습니다.',
            },
            failure: {
              cashDeltaMan: -cost,
              statsDelta: { health: -30 },
              triggerPassing: 'health_passing',
              outcomeText: '약물로 버티려던 사이 병세가 급격히 나빠져 끝내 일어나지 못했습니다.',
            },
          });
        },
      },
      {
        id: 'mort_ill_stop_work_recover',
        label: '일을 당장 내려놓고 가족 돌봄과 병원 치료에 전념하기',
        detail: '소득은 줄지만 생존과 회복을 최우선으로 둡니다.',
        effect: (state, _market, ctx) => {
          const cost = Math.min(state.cashMan, 1200);
          const surviveProb = Math.min(0.95, 0.8 + (state.stats.health / 100) * 0.14);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_acute_illness',
            choiceId: 'mort_ill_stop_work_recover',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -cost,
              incomeMultiplier: 0.85,
              statsDelta: { health: 14, happiness: 6 },
            },
            success: {
              cashDeltaMan: -cost,
              incomeMultiplier: 0.85,
              statsDelta: { health: 20, happiness: 8 },
              milestoneTag: '휴양 끝 생존 회복',
              outcomeText: '욕심을 내려놓고 온전히 치료에 매달린 덕분에 다시 걸을 힘을 되찾았습니다.',
            },
            failure: {
              cashDeltaMan: -cost,
              statsDelta: { health: -30 },
              triggerPassing: 'health_passing',
              outcomeText: '가족의 지극한 돌봄 속에 마지막 시간을 함께 보내며 조용히 눈을 감았습니다.',
            },
          });
        },
      },
    ],
  },
  {
    id: 'mortality_crisis_accident',
    category: 'life',
    minAge: 15,
    maxAge: 59,
    isMortalityCrisis: true,
    priority: 100,
    depthAffinity: 'everyday',
    title: '예기치 못한 사고와 응급실의 긴 밤',
    description:
      '이동하던 길에 큰 사고를 당해 중환자실에 실려 왔습니다. 빠른 처치와 재활 방식에 따라 앞으로의 삶이 크게 갈립니다.',
    choices: [
      {
        id: 'mort_acc_intensive_rehab',
        label: '비상금과 보험을 총동원해 전문 재활 치료까지 끝까지 받기',
        detail: '비용과 시간은 들지만 후유증을 최소화합니다.',
        effect: (state, _market, ctx) => {
          const cost = Math.min(state.cashMan, 1200);
          const surviveProb = Math.min(0.96, 0.84 + (state.stats.health / 100) * 0.12);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_accident',
            choiceId: 'mort_acc_intensive_rehab',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -cost,
              statsDelta: { health: 14, career: 4, happiness: 3 },
            },
            success: {
              cashDeltaMan: -cost,
              statsDelta: { health: 17, career: 5, happiness: 5 },
              milestoneTag: '큰 사고 극복',
              rippleLabel: '큰 사고를 재활로 이겨 내고 매일을 소중히 여김',
              outcomeText: '고된 재활 훈련을 견뎌 내며 다시 두 발로 일상으로 돌아왔습니다.',
            },
            failure: {
              cashDeltaMan: -cost,
              statsDelta: { health: -35 },
              triggerPassing: 'crisis_passing',
              outcomeText: '의료진이 밤새 애썼지만 큰 부상을 이기지 못하고 끝내 돌아오지 못했습니다.',
            },
          });
        },
      },
      {
        id: 'mort_acc_quick_discharge',
        label: '응급 처치만 마치고 생계를 위해 서둘러 일터로 돌아가기',
        detail: '수입 공백은 줄지만 합병증 위험이 큽니다.',
        effect: (state, _market, ctx) => {
          const surviveProb = Math.min(0.88, 0.68 + (state.stats.health / 100) * 0.2);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_accident',
            choiceId: 'mort_acc_quick_discharge',
            successProb: surviveProb,
            ctx,
            preview: {
              statsDelta: { career: 8, literacy: 5, health: -1, happiness: 0 },
            },
            success: {
              statsDelta: { career: 9, literacy: 5, health: 3, happiness: 1 },
              outcomeText: '통증을 참아 가며 겨우 고비를 넘겨 일터 자리를 지켜냈습니다.',
            },
            failure: {
              statsDelta: { health: -35 },
              triggerPassing: 'crisis_passing',
              outcomeText: '무리하게 움직이다 합병증이 겹치며 짧은 생을 마감하게 되었습니다.',
            },
          });
        },
      },
      {
        id: 'mort_acc_family_care_long',
        label: '당분간 일을 쉬고 가족 곁에서 천천히 몸을 추스르기',
        detail: '자산은 조금 줄지만 회복 가능성이 높습니다.',
        effect: (state, _market, ctx) => {
          const cost = Math.min(state.cashMan, 550);
          const surviveProb = Math.min(0.94, 0.78 + (state.stats.health / 100) * 0.14);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_accident',
            choiceId: 'mort_acc_family_care_long',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -cost,
              statsDelta: { career: -2, health: 7, happiness: 9 },
            },
            success: {
              cashDeltaMan: -cost,
              statsDelta: { career: -2, health: 13, happiness: 11 },
              outcomeText: '가족의 보살핌 덕분에 몸과 마음의 상처를 딛고 다시 일어섰습니다.',
            },
            failure: {
              cashDeltaMan: -cost,
              statsDelta: { health: -35 },
              triggerPassing: 'crisis_passing',
              outcomeText: '갑작스러운 사고의 후유증을 끝내 넘지 못하고 이른 작별을 맞았습니다.',
            },
          });
        },
      },
    ],
  },
  {
    id: 'mortality_crisis_exhaustion',
    category: 'life',
    minAge: 20,
    maxAge: 59,
    isMortalityCrisis: true,
    priority: 100,
    depthAffinity: 'everyday',
    title: '심장을 짓누르는 과로와 마지막 경고등',
    description:
      '수년간 누적된 피로와 스트레스 끝에 가슴 통증으로 쓰러졌습니다. 지금 멈춰 서지 않으면 돌이킬 수 없다는 진단을 받았습니다.',
    choices: [
      {
        id: 'mort_exh_full_stop',
        label: '즉시 입원하고 최소 반년은 일을 내려놓으며 심장 회복하기',
        detail: '경력과 돈보다 목숨을 최우선에 둡니다.',
        effect: (state, _market, ctx) => {
          const cost = Math.min(state.cashMan, 1400);
          const surviveProb = Math.min(0.95, 0.8 + (state.stats.health / 100) * 0.14);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_exhaustion',
            choiceId: 'mort_exh_full_stop',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -cost,
              incomeMultiplier: 0.88,
              statsDelta: { health: 14, happiness: 6 },
            },
            success: {
              cashDeltaMan: -cost,
              incomeMultiplier: 0.88,
              statsDelta: { health: 26, happiness: 9, career: -3 },
              milestoneTag: '과로 위기 극복',
              rippleLabel: '과로 위기 뒤 일의 속도를 낮추고 건강을 회복함',
              outcomeText: '일 욕심을 내려놓고 반년을 쉬고 나니 비로소 숨이 편하게 쉬어졌습니다.',
            },
            failure: {
              cashDeltaMan: -cost,
              statsDelta: { health: -30 },
              triggerPassing: 'health_passing',
              outcomeText: '이미 오래 쌓인 심장 부담을 돌리지 못해 이른 나이에 생을 마감했습니다.',
            },
          });
        },
      },
      {
        id: 'mort_exh_reduce_hours',
        label: '정밀 시술을 받고 근무 시간을 절반으로 줄여 버티기',
        detail: '수입을 일부 유지하면서 회복을 도모합니다.',
        effect: (state, _market, ctx) => {
          const cost = Math.min(state.cashMan, 850);
          const surviveProb = Math.min(0.92, 0.76 + (state.stats.health / 100) * 0.16);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_exhaustion',
            choiceId: 'mort_exh_reduce_hours',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -cost,
              statsDelta: { health: 10, career: 3, happiness: 3 },
            },
            success: {
              cashDeltaMan: -cost,
              statsDelta: { health: 18, career: 4, happiness: 6 },
              outcomeText: '시술을 무사히 마치고 야근을 끊어 내며 위험한 고비를 건넜습니다.',
            },
            failure: {
              cashDeltaMan: -cost,
              statsDelta: { health: -30 },
              triggerPassing: 'health_passing',
              outcomeText: '시술 뒤에도 지친 몸이 회복되지 못해 끝내 눈을 감았습니다.',
            },
          });
        },
      },
      {
        id: 'mort_exh_push_deadline',
        label: '약으로 버티며 맡은 큰 일만 마무리하고 쉬기로 미루기',
        detail: '보상은 크지만 치명적인 위험을 감수합니다.',
        effect: (state, _market, ctx) => {
          const surviveProb = Math.min(0.68, 0.4 + (state.stats.health / 100) * 0.25);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_exhaustion',
            choiceId: 'mort_exh_push_deadline',
            successProb: surviveProb,
            ctx,
            preview: {
              windfallCashMan: 0,
              statsDelta: { career: 8, literacy: 4, health: -4 },
            },
            success: {
              windfallCashMan: 1200,
              statsDelta: { career: 9, literacy: 4, health: 4, happiness: -2 },
              outcomeText: '아슬아슬하게 고비를 넘기고 큰 보상을 챙겼지만 몸에 깊은 피로가 남았습니다.',
            },
            failure: {
              statsDelta: { health: -40 },
              triggerPassing: 'health_passing',
              outcomeText: '미뤄 둔 휴식은 끝내 오지 않았고 책상 앞에서 긴 하루를 멈췄습니다.',
            },
          });
        },
      },
    ],
  },
  {
    id: 'mortality_crisis_era_hardship',
    category: 'life',
    minAge: 8,
    maxAge: 74,
    minYear: 1900,
    maxYear: 1976,
    isMortalityCrisis: true,
    priority: 100,
    depthAffinity: 'everyday',
    title: '역병과 흉년이 겹친 위태로운 겨울 고비',
    description:
      '약도 식량도 귀한 겨울에 고열이 덮쳤습니다. 가진 것을 풀어 의원과 식량을 구할지, 이웃과 버틸지 생사가 갈립니다.',
    choices: [
      {
        id: 'mort_era_spend_all_medicine',
        label: '모아 둔 비상금과 현물을 풀어 약재와 흰쌀부터 구하기',
        detail: '살림은 비지만 살아남을 확률을 크게 높입니다.',
        effect: (state, _market, ctx) => {
          const cost = Math.min(state.cashMan, 700);
          const surviveProb = Math.min(0.92, 0.72 + (state.stats.health / 100) * 0.18);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_era_hardship',
            choiceId: 'mort_era_spend_all_medicine',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -cost,
              statsDelta: { health: 12, happiness: 2 },
            },
            success: {
              cashDeltaMan: -cost,
              statsDelta: { health: 16, happiness: 5 },
              milestoneTag: '겨울 역병 극복',
              outcomeText: '비상금을 아끼지 않고 약을 쓴 덕분에 위태로운 겨울 고비를 살아남았습니다.',
            },
            failure: {
              cashDeltaMan: -cost,
              statsDelta: { health: -35 },
              triggerPassing: 'crisis_passing',
              outcomeText: '귀한 약까지 구해 애썼지만 혹독한 겨울의 병마를 끝내 이기지 못했습니다.',
            },
          });
        },
      },
      {
        id: 'mort_era_neighbors_shelter',
        label: '이웃과 친척 집으로 몸을 옮겨 따뜻한 구들장에서 버티기',
        detail: '사람들의 도움으로 고비를 넘겨 봅니다.',
        effect: (state, _market, ctx) => {
          const giftCost = Math.min(state.cashMan, 150);
          const surviveProb = Math.min(0.88, 0.66 + (state.stats.health / 100) * 0.18);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_era_hardship',
            choiceId: 'mort_era_neighbors_shelter',
            successProb: surviveProb,
            ctx,
            preview: {
              cashDeltaMan: -giftCost,
              statsDelta: { health: 7, happiness: 7 },
            },
            success: {
              cashDeltaMan: -giftCost,
              statsDelta: { health: 13, happiness: 10 },
              outcomeText: '이웃이 끓여 준 미음과 따뜻한 방 덕분에 봄볕을 다시 보게 되었습니다.',
            },
            failure: {
              cashDeltaMan: -giftCost,
              statsDelta: { health: -35 },
              triggerPassing: 'crisis_passing',
              outcomeText: '가족과 이웃의 보살핌 속에 조용히 숨을 거두며 거친 세월을 마감했습니다.',
            },
          });
        },
      },
      {
        id: 'mort_era_endure_alone',
        label: '남에게 폐 끼치지 않고 혼자 방에서 열이 내리길 기다리기',
        detail: '비용은 들지 않지만 위험이 큽니다.',
        effect: (state, _market, ctx) => {
          const surviveProb = Math.min(0.75, 0.48 + (state.stats.health / 100) * 0.24);
          return rollDeterministicOutcome({
            state,
            eventId: 'mortality_crisis_era_hardship',
            choiceId: 'mort_era_endure_alone',
            successProb: surviveProb,
            ctx,
            preview: {
              livingCostDeltaMan: -220,
              statsDelta: { career: 5, literacy: 8, health: 2 },
            },
            success: {
              livingCostDeltaMan: -220,
              statsDelta: { health: 6, literacy: 8, career: 5 },
              outcomeText: '질긴 체력으로 고열을 이겨 내고 약값을 아낀 채 다시 털고 일어섰습니다.',
            },
            failure: {
              statsDelta: { health: -35 },
              triggerPassing: 'crisis_passing',
              outcomeText: '추운 겨울밤 열을 견디지 못하고 끝내 아침을 맞지 못했습니다.',
            },
          });
        },
      },
    ],
  },
];
