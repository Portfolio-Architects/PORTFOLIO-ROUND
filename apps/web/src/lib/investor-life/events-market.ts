import {
  computeCalibratedSuccessProb,
  resolveContextualInvestEffect,
  resolveDebtRepayEffect,
  resolveSafeDefenseEffect,
  rollDeterministicOutcome,
  zeroCashOr,
} from './choice-helpers.js';
import { getRegionalHomePriceMan } from './market-timeline-core.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import type { LifeEventDefinition } from './types.js';

export const MARKET_EVENTS: readonly LifeEventDefinition[] = [
  // Historical Korean/Global Era Events (1986 ~ 2026)
  {
    id: 'market_era_1986_three_lows',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 95,
    title: '3저 호황과 코스피 1000 돌파 열기',
    description:
      '수출이 폭증하고 증권사 객장이 사람들로 발 디딜 틈이 없습니다. 주변에서 주식 계좌가 없으면 바보라는 말까지 나옵니다.',
    condition: (_state, market) => market.year >= 1986 && market.year <= 1989,
    choices: [
      {
        id: 'three_lows_split_buy',
        label: '여유 자금 일부만 국내 대형주에 나누어 투자하기',
        detail: '과열기에도 현금을 남기며 호황 과실을 나눕니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 900,
            minBufferMan: 600,
            chaseRisk: true,
            setAllocation: { cashPct: 35, krStockPct: 45, usStockPct: 15, highRiskPct: 5 },
            statsDelta: { literacy: 10, happiness: 5, career: 3 },
            milestoneTag: '3저 호황 증시 참여',
            successText: '객장 열기에 취하지 않고 여유 현금 일부만 우량주에 담아 조정장 여력을 남겼습니다.',
          }),
      },
      {
        id: 'three_lows_save_deposit',
        label: '연 10%대 정기예금으로 확정 이자 챙기기',
        detail: '고금리 예적금의 안정성을 택합니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 75, krStockPct: 15, usStockPct: 10, highRiskPct: 0 },
            statsDelta: { happiness: 7, health: 6, literacy: 3 },
            addFlags: ['safety_first'],
            calmText: '은행 이자만으로도 든든한 시대라 안전자산 중심으로 원금을 지켰습니다.',
          }),
      },
      {
        id: 'three_lows_credit_all_in',
        label: '빚을 내어 증권주와 건설주에 집중 매수하기',
        detail: '단기 수익은 크지만 이후 침체기 위험이 커집니다.',
        effect: (state, _market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'market_era_1986_three_lows',
            choiceId: 'three_lows_credit_all_in',
            successProb: 0.42,
            ctx,
            preview: {
              krStockDeltaMan: 2000,
              debtDeltaMan: 2000,
              statsDelta: { happiness: 2, literacy: -3 },
              addFlags: ['margin_addicted'],
            },
            success: {
              windfallCashMan: 800,
              krStockDeltaMan: 2800,
              debtDeltaMan: 2000,
              statsDelta: { happiness: 5, literacy: -2 },
              addFlags: ['margin_addicted'],
              outcomeText: '상승 탄력을 받아 큰 평가이익이 났지만 고점 대출 부담이 남았습니다.',
            },
            failure: {
              krStockDeltaMan: 1200,
              debtDeltaMan: 2200,
              statsDelta: { happiness: -6, health: -3, literacy: 2 },
              addFlags: ['margin_addicted'],
              outcomeText: '과열 끝자락에 빚을 내 진입했다가 조정장을 맞아 이자 부담만 무거워졌습니다.',
            },
          }),
      },
      {
        id: 'three_lows_real_asset_mix',
        label: '예금 주식 금 실물에 골고루 나누어 물가와 호황을 함께 대비하기',
        detail: '한쪽에 치우치지 않는 사계절 분산 감각을 일찍 익힙니다.',
        effect: {
          cashDeltaMan: -180,
          setAllocation: { cashPct: 35, krStockPct: 35, usStockPct: 25, highRiskPct: 5 },
          statsDelta: { literacy: 5, health: 3, happiness: 3 },
          addFlags: ['all_weather_builder'],
          outcomeText: '주식과 예금, 금 실물에 고루 나누어 담아 호황 뒤의 물가 반등까지 대비했습니다.',
        },
      },
    ],
  },
  {
    id: 'market_era_1997_imf',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 99,
    title: '1997 IMF 외환위기와 금리 16% 충격',
    description:
      '은행과 대기업이 잇따라 흔들리고 코스피가 반토막 났습니다. 원달러 환율이 치솟고 대출 금리가 16%를 넘나듭니다.',
    condition: (_state, market) => market.year >= 1997 && market.year <= 1998,
    choices: [
      {
        id: 'imf_cut_debt_buy_bluechip',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '대출을 먼저 줄이고 수출 대형주를 조금씩 담기'
            : '현금 여력을 모아 수출 대형주를 조금씩 담기',
        detail: 'IMF를 정면 돌파하며 이후 10년의 자산 기반을 세웁니다.',
        effect: (state, market, ctx) => {
          const totalDebt = state.otherDebtMan + state.mortgageDebtMan;
          if (totalDebt > 0 && state.cashMan >= 600 && ctx?.forceOutcome !== 'failure') {
            const repay = Math.min(state.cashMan, totalDebt, 1200);
            const remainCash = state.cashMan - repay;
            const invest = Math.min(remainCash, 800);
            return {
              cashDeltaMan: -(repay + invest),
              debtDeltaMan: -repay,
              krStockDeltaMan: invest,
              statsDelta: { literacy: 11, career: 7, happiness: -2 },
              addFlags: ['survived_imf', 'crash_buyer'],
              chainNextEventId: 'crisis_imf_step2',
              milestoneTag: 'IMF 외환위기 정면 돌파',
              outcomeText: '공포가 절정에 달한 겨울에 현금으로 빚을 줄이고 수출 대장주를 조금씩 담았습니다.',
            };
          }
          return {
            ...resolveContextualInvestEffect({
              state,
              market,
              ctx,
              targetBucket: 'krStockMan',
              amountMan: 1000,
              minBufferMan: 600,
              statsDelta: { literacy: 11, career: 7, happiness: -2 },
              addFlags: ['survived_imf', 'crash_buyer'],
              milestoneTag: 'IMF 외환위기 정면 돌파',
              successText: '공포가 절정에 달한 겨울에 현금 여력으로 수출 대장주를 담아 전환점을 만들었습니다.',
              thinCashText: '고금리 한파 속에 현금 여력이 얇아 소액만 겨우 담고 버티는 데 집중했습니다.',
            }),
            chainNextEventId: 'crisis_imf_step2',
          };
        },
      },
      {
        id: 'imf_high_rate_deposit',
        label: '주식 비중을 줄이고 연 13%대 고금리 예금으로 옮기기',
        detail: '원금을 지키며 위기를 통과합니다.',
        effect: (state, market, ctx) => ({
          ...resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 70, krStockPct: 15, usStockPct: 15, highRiskPct: 0 },
            statsDelta: { literacy: 3, happiness: 6, health: 6 },
            addFlags: ['survived_imf'],
            milestoneTag: 'IMF 위기 생존',
            calmText: '큰 욕심을 버리고 고금리 예금 중심으로 자산을 지키며 폭풍우를 건넜습니다.',
            inflationErosionText: '원금은 안전하게 지켰지만 치솟은 물가와 환율 변동 탓에 체감 여유는 줄었습니다.',
          }),
          chainNextEventId: 'crisis_imf_step2',
        }),
      },
      {
        id: 'imf_distressed_home_buy',
        label: '급매로 쏟아진 아파트를 실거주 목적으로 잡기',
        detail: '1998년 집값 급락기에 내 집을 마련하는 과감한 선택입니다.',
        effect: (state, market) => {
          const homePrice = getRegionalHomePriceMan(state.currentRegion, market.year) * 0.82;
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const canAfford =
            state.age >= 24 &&
            state.career !== 'student' &&
            state.housing !== 'owner' &&
            liquid >= Math.round(homePrice * 0.32) &&
            state.annualIncomeMan >= Math.round(homePrice * 0.045);
          return canAfford
            ? {
                buyHome: { priceMultiplier: 0.82, ltvRatio: 0.45 },
                statsDelta: { literacy: 9, career: 4, happiness: 6, health: -2 },
                addFlags: ['survived_imf', 'bought_home'],
                chainNextEventId: 'crisis_imf_step2',
                milestoneTag: 'IMF 급매 내 집 마련',
                outcomeText: '모두가 집을 팔던 시기에 무리하지 않는 대출로 내 집을 마련했습니다.',
              }
            : {
                statsDelta: { literacy: 7, career: 4, happiness: 2 },
                addFlags: ['survived_imf'],
                chainNextEventId: 'crisis_imf_step2',
                outcomeText: '아직 자금이 부족해 급매 매수는 접고 청약 저축과 현금 방어에 집중했습니다.',
              };
        },
      },
      {
        id: 'imf_dollar_gold_hedge',
        label: '외환 충격을 보고 현금 일부를 외화 자산과 금 실물로 분산하기',
        detail: '원화 약세와 위기 장세에서 살아남는 통화 분산 감각을 세웁니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 800,
            minBufferMan: 500,
            statsDelta: { literacy: 11, career: 3, health: 3, happiness: 4 },
            addFlags: ['survived_imf', 'all_weather_builder'],
            successText: '원화 자산에만 묶여 있던 위험을 체감하고 외화와 실물 자산 방어막을 만들었습니다.',
          }),
          chainNextEventId: 'crisis_imf_step2',
        }),
      },
    ],
  },
  {
    id: 'market_era_2000_dotcom',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 95,
    title: '2000 닷컴 버블 붕괴와 코스닥 폭락',
    description:
      '인터넷이라는 이름만 붙으면 상한가를 치던 종목들이 하루아침에 70% 넘게 추락하고 있습니다.',
    condition: (_state, market) => market.year >= 1999 && market.year <= 2001,
    choices: [
      {
        id: 'dotcom_rebalance_value',
        label: '인터넷주를 정리하고 이익이 나는 대형주로 갈아타기',
        detail: '거품 붕괴의 충격을 최소화합니다.',
        effect: (state) => {
          const hasStocks = state.krStockMan + state.usStockMan + state.highRiskMan > 0;
          return {
            setAllocation: { cashPct: 30, krStockPct: 35, usStockPct: 35, highRiskPct: 0 },
            statsDelta: { literacy: 7, career: 3, health: 2, happiness: 2 },
            addFlags: ['scam_cautious'],
            outcomeText: hasStocks
              ? '매출 없는 꿈의 주식을 정리하고 현금흐름이 찍히는 기업 중심으로 재편했습니다.'
              : '거품 붕괴 장세를 보고 향후 배분 목표를 현금흐름이 찍히는 우량 기업 중심으로 재편했습니다.',
          };
        },
      },
      {
        id: 'dotcom_hold_broad_index',
        label: '개별주 대신 시장 지수 펀드 적립으로 비중 유지하기',
        detail: '시장 전체의 회복을 기다립니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 400,
            statsDelta: { literacy: 9, career: 3, happiness: 2 },
            successText: '요란한 코스닥 대신 여유 현금으로 지수 분산 적립을 이어 가며 폭락을 버텼습니다.',
          }),
      },
      {
        id: 'dotcom_chase_bounce',
        label: '반토막 난 벤처주 반등을 노리고 물타기하기',
        detail: '큰 손실과 뼈아픈 교훈을 얻습니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1000);
          const winGain = Math.round(invest * 0.7);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_era_2000_dotcom',
            choiceId: 'dotcom_chase_bounce',
            successProb: 0.22,
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 2, literacy: 1 },
              addFlags: ['margin_addicted'],
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 4, literacy: -1 },
              addFlags: ['margin_addicted'],
              outcomeText:
                invest > 0
                  ? '기술적 반등 구간에 운 좋게 올라타 단기 손실을 만회했지만 위험한 습관이 남았습니다.'
                  : '추가 투입할 자금이 없어 관망했지만 위험한 추격 습관이 남았습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: Math.round(invest * 0.35),
              statsDelta: { happiness: -7, literacy: 4 },
              addFlags: ['margin_addicted'],
              outcomeText: zeroCashOr(
                invest,
                '떨어지는 칼날을 잡았다가 반토막에서 다시 반토막을 맞는 경험을 했습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'dotcom_bond_gold_defense',
        label: '주식 비중을 줄이고 채권과 정기예금으로 사계절 방어막 짜기',
        detail: '변동성을 낮추면서 자산 배분 균형을 재정비합니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 45, krStockPct: 20, usStockPct: 35, highRiskPct: 0 },
            statsDelta: { literacy: 6, health: 4, happiness: 5 },
            addFlags: ['all_weather_builder'],
            calmText: '버블 붕괴를 계기로 채권과 현금, 주식의 사계절 균형 비중을 정립했습니다.',
          }),
      },
    ],
  },
  {
    id: 'market_era_2005_china_fund',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 90,
    title: '적립식 펀드 열풍과 코스피 2000 돌파',
    description:
      '은행 창구마다 중국 펀드와 국내 주식형 적립식 펀드 가입 줄이 길게 늘어서 있습니다. 코스피가 사상 처음 2000선을 두드립니다.',
    condition: (_state, market) => market.year >= 2005 && market.year <= 2007,
    choices: [
      {
        id: 'china_fund_partial_profit',
        label: '수익이 많이 난 펀드 일부를 현금화해 비중 조절하기',
        detail: '2008년 충격을 앞두고 방어력을 키웁니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 35, krStockPct: 30, usStockPct: 30, highRiskPct: 5 },
            statsDelta: { literacy: 8, happiness: 3 },
            calmText: '모두가 장밋빛 전망을 외칠 때 목표 비중을 지키며 안전 현금 비율을 높였습니다.',
          }),
      },
      {
        id: 'china_fund_keep_dca',
        label: '정해진 금액대로 매달 적립식 투자 비중 유지하기',
        detail: '기계적 리듬을 유지합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 700,
            minBufferMan: 600,
            statsDelta: { literacy: 7, happiness: 4, health: 3 },
            successText: '과열에도 흔들리지 않고 정해진 월 적립 원칙대로 현금을 분할 투입했습니다.',
          }),
      },
      {
        id: 'china_fund_lump_sum_top',
        label: '예금 만기 자금을 수익률 상위 주식 펀드에 집중 투자하기',
        detail: '고점 추격 매수의 위험을 안게 됩니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1800);
          const winGain = Math.round(invest * 0.4);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_era_2005_china_fund',
            choiceId: 'china_fund_lump_sum_top',
            successProb: 0.28,
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 2, literacy: -3 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 5, literacy: -2 },
              outcomeText: zeroCashOr(
                invest,
                '단기 상승장에 올라타 평가금이 불었지만 곧 다가올 큰 변동성에 노출되었습니다.',
              ),
            },
            failure: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: Math.round(invest * 0.65),
              statsDelta: { happiness: -5, literacy: 2 },
              outcomeText: zeroCashOr(
                invest,
                '최근 1년 수익률만 보고 고점에 목돈을 넣었다가 큰 낙폭을 맞았습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'china_fund_rental_officetel',
        label: '증시 과열이 부담스러워 소형 임대 부동산 계약금으로 현금 돌리기',
        detail: '주식 대신 임대 수익이 들어오는 실물 현금흐름을 확보합니다.',
        effect: (state) => {
          const pay = Math.min(state.cashMan, 1400);
          return {
            cashDeltaMan: -pay,
            incomeDeltaMan: pay >= 600 ? 360 : 180,
            statsDelta: { literacy: 5, career: 3, happiness: 5 },
            addFlags: ['rental_landlord'],
            milestoneTag: '수익형 소형 임대 첫 진입',
            outcomeText: '펀드 열풍에서 한 발 물러나 매달 월세가 들어오는 소형 임대 자산에 눈을 돌렸습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'market_era_2008_gfc',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 99,
    title: '2008 글로벌 금융위기와 환율 1500원',
    description:
      '미국 대형 투자은행이 파산하며 코스피가 1000선 아래로 밀렸습니다. 환율은 1500원대까지 치솟고 뉴스마다 자본주의 위기를 외칩니다.',
    condition: (_state, market) => market.year >= 2008 && market.year <= 2009,
    choices: [
      {
        id: 'gfc_buy_us_kr_panic',
        label: '비상금 일부를 꺼내 한미 대표 지수에 나누어 매수하기',
        detail: '금융위기를 자산 점프의 기회로 바꿉니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1200,
            minBufferMan: 500,
            statsDelta: { literacy: 11, career: 2, happiness: 1 },
            addFlags: ['survived_gfc', 'crash_buyer', 'us_stock_believer'],
            milestoneTag: '금융위기 바닥 분할매수',
            successText: '손이 떨렸지만 비상금 여력으로 분할 매수 원칙을 지켜 반등 탄력을 키웠습니다.',
            thinCashText: '현금 여력이 얇아 바닥장에서도 소액만 겨우 옮기고 생활비 방어에 급급했습니다.',
          }),
          chainNextEventId: 'crisis_gfc_step2',
        }),
      },
      {
        id: 'gfc_hold_close_app',
        label: '추가 매수는 멈추고 기존 주식 비중만 그대로 보유하기',
        detail: '하락장에서 가장 흔히 실패하는 투매를 피합니다.',
        effect: {
          statsDelta: { literacy: 4, career: 2, health: 5, happiness: 4 },
          addFlags: ['survived_gfc'],
          chainNextEventId: 'crisis_gfc_step2',
          milestoneTag: '금융위기 투매 방어',
          outcomeText: '계좌를 덮어 두고 본업에 집중해 손실을 확정 짓지 않고 건너왔습니다.',
        },
      },
      {
        id: 'gfc_panic_sell_bottom',
        label: '추가 하락에 대비해 보유 주식 절반을 현금으로 확보하기',
        detail: '당장 잠은 오지만 반등장을 놓칩니다.',
        effect: {
          setAllocation: { cashPct: 75, krStockPct: 10, usStockPct: 15, highRiskPct: 0 },
          statsDelta: { health: 7, happiness: 4, literacy: -2 },
          addFlags: ['survived_gfc', 'safety_first'],
          chainNextEventId: 'crisis_gfc_step2',
          outcomeText: '바닥 부근에서 팔고 나니 밤잠은 편해졌지만 몇 달 뒤 급반등하는 지수를 보며 속이 쓰렸습니다.',
        },
      },
      {
        id: 'gfc_all_weather_rebalance',
        label: '환율 급등에 달러를 덜고 국내 주식과 현금 채권 맞추기',
        detail: '오른 자산을 덜고 내린 자산을 채우는 기계적 리밸런싱을 실천합니다.',
        effect: {
          setAllocation: { cashPct: 30, krStockPct: 30, usStockPct: 35, highRiskPct: 5 },
          statsDelta: { literacy: 8, health: 4, happiness: 4 },
          addFlags: ['survived_gfc', 'all_weather_builder'],
          chainNextEventId: 'crisis_gfc_step2',
          outcomeText: '환율 급등으로 오른 외화 차익을 덜어 국내 주식과 채권 비중을 기계적으로 맞췄습니다.',
        },
      },
    ],
  },
  {
    id: 'market_era_2013_boxpi_us',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 76,
    title: '지루한 박스피와 해외 직구 ETF 발견',
    description:
      '코스피는 몇 년째 2000선 안팎에서 제자리걸음인데 미국 S&P 500과 미국 대형 기술주들은 연일 신고가를 경신합니다.',
    condition: (_state, market) => market.year >= 2012 && market.year <= 2016,
    choices: [
      {
        id: 'shift_to_us_index',
        label: '국내 편중을 줄이고 미국 지수 ETF 비중을 50%로 늘리기',
        detail: '글로벌 분산 투자의 첫 단추를 뀁니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 800,
            minBufferMan: 600,
            setAllocation: { cashPct: 20, krStockPct: 25, usStockPct: 50, highRiskPct: 5 },
            statsDelta: { literacy: 10, career: 3, happiness: 0 },
            addFlags: ['us_stock_believer'],
            milestoneTag: '미국 지수 분산 전환',
            successText: '환전 수수료가 번거로웠지만 여유 현금을 미국 지수로 옮겨 분산 기반을 세웠습니다.',
          }),
      },
      {
        id: 'stick_domestic_dividend',
        label: '환율 변동 없는 국내 고배당 종목 중심으로 모아가기',
        detail: '익숙한 원화 자산으로 차분히 현금흐름을 만듭니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 700,
            minBufferMan: 500,
            setAllocation: { cashPct: 30, krStockPct: 45, usStockPct: 25, highRiskPct: 0 },
            statsDelta: { literacy: 8, happiness: 7, health: 7, career: 1 },
            addFlags: ['dividend_builder'],
            successText: '잘 아는 국내 우량 배당주로 현금을 분산하며 박스권 장세를 차분히 견뎠습니다.',
          }),
      },
      {
        id: 'leave_money_in_bank',
        label: '증시 등락에서 벗어나 확정금리 예적금 비중을 높이기',
        detail: '자산 성장 속도는 느려지지만 마음 편한 원금 안정을 택합니다.',
        effect: {
          setAllocation: { cashPct: 75, krStockPct: 15, usStockPct: 10, highRiskPct: 0 },
          statsDelta: { happiness: 8, health: 10, literacy: -1 },
          addFlags: ['safety_first'],
          outcomeText: '밤잠을 깨지 않는 안전을 택했지만 저금리 시대에 예금 이자만으로는 자산이 잘 불지 않았습니다.',
        },
      },
      {
        id: 'boxpi_global_nomad_portfolio',
        label: '내 집 대신 미국 지수와 외화 비중을 70%까지 늘리기',
        detail: '부동산에 묶이지 않는 글로벌 유동성 전략을 선택합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 900,
            minBufferMan: 600,
            setAllocation: { cashPct: 10, krStockPct: 5, usStockPct: 70, highRiskPct: 15 },
            statsDelta: { literacy: 7, happiness: 9, health: 1, career: 2 },
            addFlags: ['us_stock_believer', 'global_nomad_track'],
            successText: '국내 부동산에 묶이는 대신 달러 지수 자산을 늘리며 언제든 떠날 자유를 확보했습니다.',
          }),
      },
    ],
  },
  {
    id: 'market_era_2017_crypto_boom',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 78,
    title: '2017 첫 코인 열풍과 김치 프리미엄',
    description:
      '사무실 점심시간마다 가상자산 이야기가 쏟아집니다. 몇 달 만에 원금이 다섯 배가 되었다는 동료가 스마트폰을 흔듭니다.',
    condition: (_state, market) => market.year >= 2017 && market.year <= 2018,
    choices: [
      {
        id: 'crypto_cap_5pct',
        label: '전체 자산의 5% 이내로 가상자산 비중 한도 정해 담기',
        detail: 'FOMO를 다스리면서 새 자산군을 관찰합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'highRiskMan',
            amountMan: 400,
            minBufferMan: 400,
            statsDelta: { literacy: 9, career: 4, happiness: 2 },
            successText: '여유 현금 중 소액만 정해 넣어 두니 급등락에도 밤잠을 설치지 않고 시장을 배웠습니다.',
          }),
      },
      {
        id: 'crypto_skip_index',
        label: '가상자산은 제외하고 기존 주식과 본업에 집중하기',
        detail: '원칙을 지킵니다.',
        effect: {
          statsDelta: { literacy: 5, health: 9, happiness: 9 },
          addFlags: ['scam_cautious'],
          outcomeText: '남들 수익 인증에 흔들리지 않고 내 원칙을 지켜 2018년 급락을 피했습니다.',
        },
      },
      {
        id: 'crypto_big_bet',
        label: '단기 대출을 활용해 상승세가 큰 알트코인 비중 늘리기',
        detail: '고위험 급등락의 롤러코스터에 올라탑니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'market_era_2017_crypto_boom',
            choiceId: 'crypto_big_bet',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.34,
              state,
              market,
              literacyWeight: 0.5,
              minProb: 0.22,
              maxProb: 0.5,
            }),
            ctx,
            preview: {
              highRiskDeltaMan: 2500,
              debtDeltaMan: 2500,
              setAllocation: { cashPct: 5, krStockPct: 10, usStockPct: 20, highRiskPct: 65 },
              statsDelta: { health: -3, happiness: 4, career: 1 },
              addFlags: ['margin_addicted'],
            },
            success: {
              windfallCashMan: 2600,
              highRiskDeltaMan: 4600,
              debtDeltaMan: 2400,
              setAllocation: { cashPct: 5, krStockPct: 10, usStockPct: 20, highRiskPct: 65 },
              statsDelta: { health: -3, happiness: 9, career: 2 },
              addFlags: ['margin_addicted'],
              outcomeText: '급등장에 올라타 단기 평가액이 크게 뛰었지만 24시간 차트에서 눈을 떼지 못합니다.',
            },
            failure: {
              highRiskDeltaMan: 1200,
              debtDeltaMan: 2600,
              setAllocation: { cashPct: 5, krStockPct: 10, usStockPct: 20, highRiskPct: 65 },
              statsDelta: { health: -5, happiness: -5, literacy: 2 },
              addFlags: ['margin_addicted'],
              outcomeText: '김치 프리미엄 끝자락에 빚을 내 진입했다가 폭락과 대출 이자를 동시에 맞았습니다.',
            },
          }),
      },
      {
        id: 'crypto_write_analysis',
        label: '매매 대신 블록체인 산업과 규제 흐름을 기고와 강의로 풀기',
        detail: '열풍을 투기가 아닌 산업 공부와 콘텐츠 자산으로 바꿉니다.',
        effect: {
          incomeDeltaMan: 300,
          statsDelta: { literacy: 8, career: 6, happiness: 3 },
          addFlags: ['knowledge_author'],
          outcomeText: '차트 대신 기술 구조와 규제를 정리해 올리자 업계 칼럼과 강연 제안이 이어졌습니다.',
        },
      },
    ],
  },
  {
    id: 'market_era_2020_covid',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 99,
    title: '2020 코로나 급락과 동학개미 운동',
    description:
      '전 세계 봉쇄 조치로 3월 한 달 사이 증시가 30% 넘게 폭락했습니다. 초저금리가 선언되면서 개인 투자자들이 증권사 계좌로 몰려듭니다.',
    condition: (_state, market) => market.year === 2020,
    choices: [
      {
        id: 'covid_steady_buy_both',
        label: '비상금 일부를 투입해 국내 대장주와 미국 빅테크를 나누어 담기',
        detail: '코로나 반등의 핵심 수혜를 안정적으로 누립니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1200,
            minBufferMan: 500,
            statsDelta: { literacy: 10, career: 3, happiness: 1 },
            addFlags: ['survived_covid', 'crash_buyer'],
            milestoneTag: '2020 코로나 저점 매수',
            successText: '공포 속에서 비상금 여력으로 분할 매수해 반등장의 탄력을 온전히 누렸습니다.',
            thinCashText: '비상금이 얇아 급락장에서도 소액만 겨우 매수하고 현금 방어에 머물렀습니다.',
          }),
          chainNextEventId: 'crisis_covid_step2',
        }),
      },
      {
        id: 'covid_hold_allocation',
        label: '기존 자산 배분 비율을 바꾸지 않고 매달 적립 이어가기',
        detail: '규칙을 지킨 평온한 생존입니다.',
        effect: {
          statsDelta: { literacy: 4, career: 2, health: 5, happiness: 4 },
          addFlags: ['survived_covid'],
          chainNextEventId: 'crisis_covid_step2',
          outcomeText: '시장이 가장 시끄러울 때 뉴스를 끄고 월 적립만 유지해 깨끗이 회복했습니다.',
        },
      },
      {
        id: 'covid_buy_inverse_fear',
        label: '추가 하락에 대비해 인버스 하락 헤지 상품에 투자하기',
        detail: '유동성 급반등에 역풍을 맞습니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1000);
          const winGain = Math.round(invest * 0.4);
          return {
            ...rollDeterministicOutcome({
              state,
              eventId: 'market_era_2020_covid',
              choiceId: 'covid_buy_inverse_fear',
              successProb: 0.22,
              ctx,
              preview: {
                cashDeltaMan: -invest,
                highRiskDeltaMan: invest,
                statsDelta: { happiness: 3, literacy: 1 },
                addFlags: ['survived_covid'],
              },
              success: {
                cashDeltaMan: -invest,
                highRiskDeltaMan: invest,
                windfallCashMan: winGain,
                statsDelta: { happiness: 4, literacy: 1 },
                addFlags: ['survived_covid'],
                outcomeText:
                  invest > 0
                    ? '짧은 2차 하락 구간에서 빠르게 청산해 소폭 차익을 남기고 빠져나왔습니다.'
                    : '투입할 여유 자금이 없어 관망했고 급변동 장세를 지켜봤습니다.',
              },
              failure: {
                cashDeltaMan: -invest,
                highRiskDeltaMan: Math.round(invest * 0.35),
                statsDelta: { happiness: -5, literacy: 2 },
                addFlags: ['survived_covid'],
                outcomeText: zeroCashOr(
                  invest,
                  '중앙은행 유동성 반등 속도를 과소평가해 쓰라린 손실을 봤습니다.',
                ),
              },
            }),
            chainNextEventId: 'crisis_covid_step2',
          };
        },
      },
      {
        id: 'covid_all_weather_hedge',
        label: '주식 채권 금 현금을 4분할해 유동성과 물가 함께 대비하기',
        detail: '급락 이후 올 물가 변수까지 고려해 사계절 배분을 완성합니다.',
        effect: {
          setAllocation: { cashPct: 30, krStockPct: 20, usStockPct: 45, highRiskPct: 5 },
          statsDelta: { literacy: 7, health: 4, happiness: 4 },
          addFlags: ['survived_covid', 'all_weather_builder'],
          chainNextEventId: 'crisis_covid_step2',
          outcomeText: '초저금리 유동성과 향후 물가 반등을 동시에 대비하는 사계절 배분을 세웠습니다.',
        },
      },
    ],
  },
  {
    id: 'market_era_2021_yeonkkeul',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 98,
    title: '2021 영끌 내 집 마련과 자산 고점의 갈림길',
    description:
      '주담대 금리가 2% 후반으로 낮고 아파트 호가가 매주 수천만 원씩 뜁니다. 지금 안 사면 영원히 못 산다는 불안이 퍼집니다.',
    condition: (_state, market) => market.year === 2021,
    choices: [
      {
        id: 'yeonkkeul_buy_now',
        label: '저금리 주담대와 신용대출을 최대로 끌어 내 집 매수하기',
        detail: '2021 영끌 세대 전용 서사가 열립니다. 다가올 금리 쇼크를 버텨야 합니다.',
        effect: (state) =>
          state.age >= 24 && state.career !== 'student'
            ? state.housing === 'owner'
              ? {
                  sellHome: true,
                  buyHome: { priceMultiplier: 1.12, ltvRatio: 0.72, isYeonkkeul: true },
                  statsDelta: { happiness: 6, career: 3, health: -3, literacy: 2 },
                  addFlags: ['yeonkkeul_buyer', 'bought_home'],
                  milestoneTag: '2021 영끌 상급지 갈아타기',
                  outcomeText: '기존 집을 팔고 대출 한도를 끝까지 채워 상급지로 갈아탔습니다. 이제 금리 변동을 버텨야 합니다.',
                }
              : {
                  buyHome: { priceMultiplier: 1.08, ltvRatio: 0.72, isYeonkkeul: true },
                  statsDelta: { happiness: 5, career: 3, health: -3, literacy: 2 },
                  addFlags: ['yeonkkeul_buyer', 'bought_home'],
                  milestoneTag: '2021 영끌 내 집 마련',
                  outcomeText: '대출 한도를 끝까지 채워 집을 샀습니다. 이제 금리 변동을 버티는 싸움이 시작됩니다.',
                }
            : {
                cashDeltaMan: -Math.min(state.cashMan, 400),
                highRiskDeltaMan: Math.min(state.cashMan, 400),
                statsDelta: { literacy: 4, career: 4, happiness: 2 },
                outcomeText: '아직 주택 대출 자격이 부족해 보유 현금 일부만 성장 자산으로 옮겨 종잣돈을 준비했습니다.',
              },
      },
      {
        id: 'skip_fomo_us_stocks',
        label: '주택 매수를 미루고 미국 지수와 현금 비중 유지하기',
        detail: '금리 상승기에 유연하게 대응할 체력을 남깁니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 900,
            minBufferMan: 650,
            chaseRisk: true,
            statsDelta: { literacy: 9, happiness: 4, health: 2 },
            addFlags: ['no_home_stock_focus', 'us_stock_believer'],
            successText: '무리한 대출을 피하고 현금 여력을 남긴 채 미국 지수 중심으로 차분히 옮겨 담았습니다.',
          }),
      },
      {
        id: 'buy_affordable_outer',
        label: '대출 비율을 50% 이내로 맞춰 외곽 주택 매수하기',
        detail: '감당 가능한 원리금 선을 지킵니다.',
        effect: (state, market) => {
          const homePrice = getRegionalHomePriceMan(state.currentRegion, market.year) * 0.88;
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const canAfford =
            state.age >= 24 &&
            state.career !== 'student' &&
            state.housing !== 'owner' &&
            liquid >= Math.round(homePrice * 0.38) &&
            state.annualIncomeMan >= Math.round(homePrice * 0.048);
          return canAfford
            ? {
                buyHome: { priceMultiplier: 0.88, ltvRatio: 0.48 },
                statsDelta: { literacy: 7, happiness: 7, health: 3 },
                addFlags: ['bought_home'],
                milestoneTag: '감당 가능한 내 집 마련',
                outcomeText: '금리가 올라도 버틸 수 있는 대출 규모를 계산해 실거주 집을 마련했습니다.',
              }
            : {
                statsDelta: { literacy: 6, happiness: 6, health: 5 },
                outcomeText: '무리한 대출 대신 청약 저축과 현금 비중을 지키며 다음 기회를 기다렸습니다.',
              };
        },
      },
      {
        id: 'yeonkkeul_global_nomad_rent',
        label: '집 매수 대신 월세로 살며 달러 자산과 원격 일에 집중하기',
        detail: '고점 부채 대신 외화 자산과 이동 자유를 택하지만 월세 변동 부담이 따릅니다.',
        effect: {
          livingCostDeltaMan: 160,
          setAllocation: { cashPct: 20, krStockPct: 15, usStockPct: 60, highRiskPct: 5 },
          statsDelta: { literacy: 5, career: 5, happiness: 3, health: -1 },
          addFlags: ['no_home_stock_focus', 'global_nomad_track'],
          outcomeText: '큰 대출에 묶이지 않고 월세와 달러 지수 적립으로 이동의 자유를 지켰지만 임대료 인상 압박은 남아 있습니다.',
        },
      },
    ],
  },
  {
    id: 'market_era_2022_rate_shock',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 99,
    title: '2022 급격한 금리 인상과 자산 동반 하락',
    description:
      '물가가 5%를 넘자 중앙은행이 금리를 빠르게 올렸습니다. 주담대 이자가 두 배 가까이 뛰고 주식과 코인도 함께 내려앉았습니다.',
    condition: (_state, market) => market.year >= 2022 && market.year <= 2023,
    choices: [
      {
        id: 'rate_shock_cut_cost_hold',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '생활비를 줄여 대출 이자를 막고 보유 자산 유지하기'
            : '생활비를 줄여 현금흐름을 방어하고 보유 자산 유지하기',
        detail: '가장 힘든 1년을 버텨 내면 다음 상승장이 기다립니다.',
        effect: (state) => ({
          livingCostDeltaMan: -250,
          statsDelta: { career: 9, literacy: 6, health: -2, happiness: -1 },
          addFlags: ['survived_2022'],
          chainNextEventId: 'crisis_2022_rate_step2',
          milestoneTag: '2022 금리 쇼크 인내',
          outcomeText:
            state.otherDebtMan + state.mortgageDebtMan > 0
              ? '이자 부담과 파란 계좌를 견디며 핵심 자산을 팔지 않고 지켰습니다.'
              : '물가 부담과 파란 계좌를 견디며 핵심 자산을 팔지 않고 지켰습니다.',
        }),
      },
      {
        id: 'rate_shock_move_high_deposit',
        label: '주식과 위험자산 비중을 줄여 연 4%대 예금과 채권으로 옮기기',
        detail: '원금 흔들림을 줄이고 확정 이자 방어막을 세웁니다.',
        effect: (state, market, ctx) => ({
          ...resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 50, krStockPct: 15, usStockPct: 35, highRiskPct: 0 },
            statsDelta: { health: 7, happiness: 7, literacy: 2 },
            addFlags: ['survived_2022'],
            calmText: '고금리 시대에 맞게 위험 비중을 줄이고 예금과 채권으로 안전망을 높였습니다.',
          }),
          chainNextEventId: 'crisis_2022_rate_step2',
        }),
      },
      {
        id: 'rate_shock_dca_nasdaq',
        label: '급락한 미국 기술주와 지수를 매달 기계적으로 더 사기',
        detail: '2023년 이후 AI 반등의 큰 수혜를 얻습니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1000,
            minBufferMan: 500,
            statsDelta: { literacy: 11, career: 2, happiness: 0 },
            addFlags: ['survived_2022', 'crash_buyer', 'us_stock_believer'],
            successText: '주변이 기술주 끝났다며 떠날 때 여유 현금으로 조금씩 더 모아 둔 게 힘이 되었습니다.',
          }),
          chainNextEventId: 'crisis_2022_rate_step2',
        }),
      },
      {
        id: 'rate_shock_debt_reboot',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '비상금과 소비 축소로 변동금리 신용대출 원금부터 털어내기'
            : '비상금과 소비 축소로 고금리 특판 예금 방어막 쌓기',
        detail: '고금리 구간에서 가장 확실한 수익인 이자 절감에 집중합니다.',
        effect: (state, market, ctx) => ({
          ...resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 1800,
            statsDelta: { literacy: 8, health: 6, happiness: 5, career: 3 },
            addFlags: ['survived_2022', 'debt_rebuilder'],
            successText: '금리 급등기에 변동금리 대출부터 털어내며 가계 현금흐름의 구멍을 막았습니다.',
            noDebtText: '갚을 변동금리 대출이 없어 고금리 예금으로 비상금 방어막을 한층 두껍게 쌓았습니다.',
          }),
          chainNextEventId: 'crisis_2022_rate_step2',
        }),
      },
    ],
  },
  {
    id: 'market_era_2024_ai_rally',
    category: 'market',
    minAge: 20,
    maxAge: 59,
    priority: 92,
    title: 'AI 반도체 랠리와 서학개미의 시대',
    description:
      '생성형 AI 인프라 투자가 폭발하며 미국 반도체와 빅테크가 시장을 끌어올립니다. 국내 증시와의 수익률 격차로 고민이 깊어집니다.',
    condition: (_state, market) => market.year >= 2024 && market.year <= 2026,
    choices: [
      {
        id: 'ai_core_etf_isa',
        label: '절세계좌 안에서 미국 대표 지수와 AI 핵심주 함께 담기',
        detail: '세금과 성장성을 동시에 챙깁니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1200,
            minBufferMan: 700,
            chaseRisk: true,
            setAllocation: { cashPct: 20, krStockPct: 15, usStockPct: 60, highRiskPct: 5 },
            statsDelta: { literacy: 9, happiness: 3 },
            addFlags: ['us_stock_believer', 'pension_disciplined'],
            successText: '유행 종목을 쫓기보다 여유 현금을 지수와 핵심 인프라 기업 중심으로 배분했습니다.',
          }),
      },
      {
        id: 'ai_rebalance_overheated',
        label: '급등한 기술주 차익 일부를 배당과 현금으로 리밸런싱하기',
        detail: '고점 변동성에 대비해 이익을 굳힙니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 45, highRiskPct: 0 },
            statsDelta: { literacy: 8, happiness: 5 },
            addFlags: ['dividend_builder'],
            calmText: '오른 자산 비중을 일부 덜어 내고 현금과 배당으로 균형을 맞췄습니다.',
          }),
      },
      {
        id: 'ai_3x_leverage_etf',
        label: '반도체 3배 레버리지 ETF로 수익률 극대화 노리기',
        detail: '높은 수익과 변동성 폭탄을 함께 짊어집니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1400);
          const winGain = Math.round(invest * 1.25);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_era_2024_ai_rally',
            choiceId: 'ai_3x_leverage_etf',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.44,
              state,
              market,
              literacyWeight: 0.5,
              regimeBonus: { expansion: 0.08, crash: -0.1 },
              minProb: 0.25,
              maxProb: 0.62,
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { career: 2, happiness: 4, health: -2 },
              addFlags: ['margin_addicted'],
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { career: 3, happiness: 8, health: -2 },
              addFlags: ['margin_addicted'],
              outcomeText:
                invest > 0
                  ? '강한 랠리에 올라타 큰 평가수익을 냈지만 하루 등락 폭이 커 밤잠이 얕아졌습니다.'
                  : '투입할 가용 자금이 부족해 관망에 그쳤지만 변동성 유혹이 남았습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: Math.round(invest * 0.5),
              statsDelta: { health: -4, happiness: -5, literacy: 2 },
              addFlags: ['margin_addicted'],
              outcomeText: zeroCashOr(
                invest,
                '급등락 변동성 끌림 현상에 깎이며 원금의 절반 가까이를 잃었습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'ai_angel_startup_invest',
        label: '상장주 외에 AI 분야 초기 팀에 소액 엔젤 투자로 참여해 보기',
        detail: '변동성과 실패 위험이 높지만 초기 생태계에 직접 투자합니다.',
        effect: (state, _market, ctx) => {
          const invest = Math.min(state.cashMan, 1200);
          const winGain = Math.round(invest * 2.5);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_era_2024_ai_rally',
            choiceId: 'ai_angel_startup_invest',
            successProb: 0.34 + (state.stats.literacy >= 65 ? 0.1 : 0),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              statsDelta: { literacy: 5, career: 5, happiness: 3 },
              addFlags: ['angel_backer'],
            },
            success: {
              cashDeltaMan: -invest,
              windfallCashMan: winGain,
              statsDelta: { literacy: 7, career: 6, happiness: 7 },
              addFlags: ['angel_backer'],
              milestoneTag: 'AI 초기 팀 엔젤 투자 성공',
              outcomeText:
                invest > 0
                  ? '초기 투자한 AI 소프트웨어 팀이 빠르게 성장하며 큰 구주 매각 수익을 안겼습니다.'
                  : '직접 출자는 작았지만 초기 팀 자문에 참여하며 산업 최전선의 감각을 얻었습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              statsDelta: { literacy: 5, career: 3, happiness: -2 },
              addFlags: ['angel_backer'],
              outcomeText: zeroCashOr(
                invest,
                '기술 경쟁이 치열해지며 초기 팀이 문을 닫아 엔젤 투자금은 수업료로 남았습니다.',
              ),
            },
          });
        },
      },
    ],
  },
  // Regional Real Estate & Housing Events
  {
    id: 'market_home_seoul_buy_chance',
    category: 'market',
    minAge: 28,
    maxAge: 48,
    priority: 78,
    title: '서울 내 집 마련 청약과 급매 갈림길',
    description: (state, market) =>
      `서울 거주지 인근에 실거주하기 좋은 아파트가 시세 약 ${Math.round(getRegionalHomePriceMan(state.currentRegion, market.year) / 10000)}억 원대에 나왔습니다. 대출을 안고 매수할지 결정할 시점입니다.`,
    condition: (state) =>
      state.housing !== 'owner' &&
      state.career !== 'student' &&
      state.otherDebtMan < 6000 &&
      (state.currentRegion === 'seoul_gangnam' || state.currentRegion === 'seoul_other') &&
      state.cashMan + state.krStockMan + state.usStockMan >= 12000,
    choices: [
      {
        id: 'buy_seoul_home_now',
        label: '가용 자산을 모아 서울 내 집 마련 계약서 쓰기',
        detail: '주택 대출 이자가 시작되지만 주거 안정과 실물 자산을 확보합니다.',
        effect: {
          buyHome: { priceMultiplier: 0.96, ltvRatio: 0.6 },
          statsDelta: { happiness: 8, career: 6, health: -2, literacy: 3 },
          addFlags: ['bought_home'],
          milestoneTag: '서울 내 집 마련',
          outcomeText: '드디어 서울에 내 이름 등기가 찍혔습니다. 대출 상환 계획도 치밀하게 세웠습니다.',
        },
      },
      {
        id: 'stay_jeonse_grow_stocks',
        label: (_state, market) =>
          market.year < 1998
            ? '주택 대출 없이 전세로 살며 주식 적립에 집중하기'
            : '주담대를 안지 않고 전세로 살며 주식 적립에 집중하기',
        detail: '무주택 주식 집중 전략가의 길을 걷습니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1200,
            minBufferMan: 800,
            statsDelta: { literacy: 9, happiness: 3 },
            addFlags: ['jeonse_tenant', 'no_home_stock_focus'],
            successText: '수억 원 대출 이자 대신 보유 현금을 글로벌 주식 적립에 집중하기로 했습니다.',
          }),
          setHousing: 'jeonse',
        }),
      },
      {
        id: 'move_suburb_buy_cheaper',
        label: '서울 대신 인접 수도권 신도시로 눈을 낮춰 여유 있게 매수하기',
        detail: '대출 부담을 크게 줄이며 자가를 마련합니다.',
        effect: {
          setRegion: 'metro_suburb',
          buyHome: { priceMultiplier: 0.95, ltvRatio: 0.45 },
          statsDelta: { happiness: 9, health: 4, literacy: 6, career: 1 },
          addFlags: ['bought_home'],
          milestoneTag: '수도권 실거주 매수',
          outcomeText: '무리한 서울 대출 대신 감당 가능한 수도권 신축으로 실속을 챙겼습니다.',
        },
      },
      {
        id: 'buy_small_rental_unit',
        label: (_state, market) =>
          market.year < 1986
            ? '전세를 유지하고 소형 상가로 임대 현금흐름 만들기'
            : '전세를 유지하고 소형 오피스텔로 임대 현금흐름 만들기',
        detail: '자가 대출 대신 월세 수익이 나오는 수익형 부동산에 진입합니다.',
        effect: (state) => {
          const pay = Math.min(state.cashMan, 1600);
          return {
            cashDeltaMan: -pay,
            incomeDeltaMan: pay >= 700 ? 480 : 240,
            statsDelta: { literacy: 8, career: 5, happiness: 4 },
            addFlags: ['rental_landlord'],
            milestoneTag: '수익형 임대 자산 보유',
            outcomeText: '실거주 무리수 대신 매달 월세가 들어오는 소형 수익형 매물로 임대 경험을 시작했습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'market_home_suburb_newtown',
    category: 'market',
    minAge: 27,
    maxAge: 46,
    priority: 80,
    title: '수도권 신도시 특별공급 청약 당첨 기회',
    description:
      '오래 넣어 둔 청약 통장으로 수도권 신도시 신규 분양에 당첨될 가능성이 높은 단지가 나왔습니다.',
    condition: (state) =>
      state.housing !== 'owner' &&
      state.career !== 'student' &&
      state.otherDebtMan < 4000 &&
      state.cashMan + state.krStockMan + state.usStockMan >= 9000 &&
      state.currentRegion === 'metro_suburb',
    choices: [
      {
        id: 'apply_newtown_buy',
        label: '청약 통장을 써서 신도시 새 아파트 분양받기',
        detail: '분양가 상한제 안전마진으로 내 집을 마련합니다.',
        effect: {
          buyHome: { priceMultiplier: 0.88, ltvRatio: 0.55 },
          statsDelta: { happiness: 11, health: 7, literacy: 3, career: 2 },
          addFlags: ['bought_home'],
          milestoneTag: '수도권 신도시 청약 당첨',
          outcomeText: '오래 기다린 청약 통장이 빛을 발했습니다. 합리적인 가격에 새집을 얻었습니다.',
        },
      },
      {
        id: 'pass_for_stock_compound',
        label: '입주까지 묶이는 자금이 아까워 주식 투자 계속하기',
        detail: '유동성과 금융자산 성장을 우선합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1000,
            minBufferMan: 700,
            statsDelta: { literacy: 9, career: 2, happiness: 1 },
            addFlags: ['no_home_stock_focus'],
            successText: '부동산에 목돈을 묶기보다 환금성 좋은 금융자산으로 현금을 옮겨 키웠습니다.',
          }),
      },
      {
        id: 'choose_jeonse_wait',
        label: '자금을 더 모은 뒤 상급지 입성을 노리며 전세 유지하기',
        detail: '다음 기회를 기다리며 시드를 키웁니다.',
        effect: {
          setHousing: 'jeonse',
          livingCostDeltaMan: -200,
          statsDelta: { career: 10, happiness: 4, health: 4, literacy: 2 },
          addFlags: ['jeonse_tenant'],
          outcomeText: '조급하게 청약 통장을 쓰지 않고 더 좋은 입지를 노리며 종잣돈을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'market_home_regional_buy',
    category: 'market',
    minAge: 26,
    maxAge: 48,
    priority: 76,
    title: '지방 신축 아파트 실거주 매수 고민',
    description:
      '거주 중인 지방 도시에 교통과 학군이 좋은 신축 아파트가 수도권의 절반 이하 가격으로 나왔습니다.',
    condition: (state) =>
      state.housing !== 'owner' &&
      state.career !== 'student' &&
      state.otherDebtMan < 4000 &&
      state.cashMan + state.krStockMan + state.usStockMan >= 6000 &&
      (state.currentRegion === 'regional_metro' || state.currentRegion === 'rural_town'),
    choices: [
      {
        id: 'buy_regional_comfortable',
        label: '작은 대출로 쾌적한 실거주 아파트 마련하기',
        detail: '주거비 걱정을 일찍 끝내고 남는 소득을 전부 투자합니다.',
        effect: {
          buyHome: { priceMultiplier: 0.92, ltvRatio: 0.4 },
          livingCostDeltaMan: -80,
          statsDelta: { happiness: 9, health: 5, literacy: 5, career: 1 },
          addFlags: ['bought_home', 'stayed_hometown'],
          milestoneTag: '지방 실거주 내 집 마련',
          outcomeText: '부담 없는 대출로 넓은 집을 마련해 매달 남는 현금을 주식 계좌에 쌓습니다.',
        },
      },
      {
        id: 'rent_low_all_in_us',
        label: '저렴한 월세 전세로 살며 글로벌 주식에 전액 집중하기',
        detail: '고향 잔류 복리 전략의 극대화입니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1200,
            minBufferMan: 700,
            statsDelta: { literacy: 9, happiness: 4 },
            addFlags: ['no_home_stock_focus', 'stayed_hometown', 'us_stock_believer'],
            successText: '지방 집값 상승률보다 미국 기업 복리가 높다고 보고 현금을 금융자산에 집중했습니다.',
          }),
          setHousing: 'jeonse',
        }),
      },
      {
        id: 'save_for_seoul_move',
        label: '집을 사지 않고 서울 상경 자금으로 현금 모아두기',
        detail: '추후 수도권 이동 여지를 남깁니다.',
        effect: {
          statsDelta: { career: 8, literacy: 5, happiness: 3 },
          outcomeText: '자산이 지방에 묶이지 않게 현금 유동성을 확보하며 다음 도약을 준비합니다.',
        },
      },
      {
        id: 'buy_rural_homestead_house',
        label: '광역시 도심 대신 인근 소도시 주택으로 옮겨 주거비 낮추기',
        detail: '낮은 매입가와 여유로운 환경으로 지방 자급 노후 기반을 엽니다.',
        effect: {
          setRegion: 'rural_town',
          buyHome: { priceMultiplier: 0.72, ltvRatio: 0.35 },
          livingCostDeltaMan: -240,
          statsDelta: { health: 10, happiness: 11, literacy: 4 },
          addFlags: ['rural_homestead', 'bought_home'],
          milestoneTag: '소도시 전원주택 정착',
          outcomeText: '복잡한 도심을 벗어나 인근 소도시에 마당 있는 집을 마련하며 삶의 속도를 낮췄습니다.',
        },
      },
    ],
  },
  {
    id: 'market_home_mortgage_shock',
    category: 'market',
    minAge: 29,
    maxAge: 56,
    priority: 82,
    title: (_state, market) =>
      market.year < 1998 ? '주택 대출 변동금리 인상 통지서' : '주담대 변동금리 인상 통지서',
    description: (_state, market) =>
      market.year < 1998
        ? '은행에서 주택자금 대출 변동금리가 1.5%p 넘게 올라간다는 통지서가 도착했습니다. 매달 원리금 부담이 확 무거워집니다.'
        : '은행에서 주택담보대출 변동금리가 1.5%p 넘게 올라간다는 알림 문자가 도착했습니다. 매달 원리금 부담이 확 무거워집니다.',
    condition: (state, market) =>
      state.housing === 'owner' && state.mortgageDebtMan >= 8000 && market.loanRatePct >= 4.5,
    choices: [
      {
        id: 'refinance_fixed_partial_repay',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '여유 현금으로 원금을 일부 갚고 고정금리 갈아타기'
            : '남은 현금 여력을 점검하고 고정 지출 구조 다듬기',
        detail: '금리 불안을 잠재우고 가계 현금흐름을 방어합니다.',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 3000,
            statsDelta: { literacy: 9, happiness: 8, health: 7 },
            successText: '발품을 팔아 저금리 고정 상품으로 대환하고 원금을 줄여 한숨 돌렸습니다.',
            lowCashText: '여유 현금이 얇아 원금은 조금만 줄이고 생활비를 조여 고정금리 전환을 준비했습니다.',
          }),
      },
      {
        id: 'tighten_spending_hold_home',
        label: '생활비를 줄여 가며 이자를 감당하고 집을 지켜내기',
        detail: '고통스럽지만 실거주 자산을 지킵니다.',
        effect: {
          livingCostDeltaMan: -360,
          statsDelta: { career: 11, literacy: 3, happiness: -2, health: -2 },
          outcomeText: '외식과 여행을 줄여 이자를 막아 내며 힘든 고금리 구간을 버텼습니다.',
        },
      },
      {
        id: 'sell_home_reset_debt',
        label: '이자 압박이 버거워 집을 매도하고 전세와 주식으로 전환하기',
        detail: '대출을 한 번에 털어내고 현금흐름을 되찾습니다.',
        effect: {
          sellHome: true,
          statsDelta: { health: 10, happiness: 11, literacy: 1 },
          addFlags: ['home_sold_once', 'jeonse_tenant'],
          milestoneTag: '고금리 주택 매도 정리',
          outcomeText: '무리한 대출을 안고 가기보다 집을 정리해 빚 없는 가벼운 몸으로 돌아왔습니다.',
        },
      },
      {
        id: 'shop_lowest_refinance_rate',
        label: '은행별 대환 금리와 중도상환 수수료를 비교해 최저 금리로 갈아타기',
        detail: '신용 관리나 금융감각이 탄탄할 때 열리는 금리 최적화 선택지입니다.',
        unlockLabel: '금리 최적화',
        isSpecial: true,
        condition: (state) =>
          state.profile.trait === 'number_sense' ||
          state.stats.literacy >= 64 ||
          deriveLifeStatusProfile(state).credit >= 76,
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 1600,
            statsDelta: { literacy: 13, career: 5, happiness: 2, health: 1 },
            addFlags: ['debt_rebuilder'],
            successText: '여러 은행 조건표를 비교해 대환 대출과 일부 상환으로 매달 이자 부담을 낮췄습니다.',
          }),
      },
    ],
  },
  {
    id: 'market_home_mortgage_payoff',
    category: 'market',
    minAge: 36,
    maxAge: 58,
    priority: 74,
    title: '주택담보대출 마지막 상환 갈림길',
    description:
      '꾸준히 갚아 온 주택담보대출 잔액이 이제 손에 잡힐 만큼 줄었습니다. 현금으로 완전히 털어낼지, 저금리 대출을 유지하며 투자할지 고민됩니다.',
    condition: (state) => state.housing === 'owner' && state.mortgageDebtMan > 0 && state.mortgageDebtMan <= 15000 && state.cashMan >= 3000,
    choices: [
      {
        id: 'payoff_mortgage_complete',
        label: (_state, market) =>
          market.year < 1998
            ? '남은 주택 대출을 전액 상환하고 무부채 집 만들기'
            : '남은 주담대를 전액 상환하고 완전한 무부채 집 만들기',
        detail: '대출 없는 내 집 한 채와 평온한 노후 결말의 핵심 조건입니다.',
        effect: (state, market, ctx) => {
          const canClear = state.cashMan >= state.mortgageDebtMan;
          if (canClear && ctx?.forceOutcome !== 'failure') {
            return {
              cashDeltaMan: -state.mortgageDebtMan,
              debtDeltaMan: -state.mortgageDebtMan,
              statsDelta: { happiness: 13, health: 9, literacy: 3 },
              addFlags: ['paid_off_mortgage'],
              milestoneTag: '주택 대출 전액 상환',
              outcomeText: '은행 근저당을 말소한 날 밤, 평생 중 가장 깊고 편안한 잠을 잤습니다.',
            };
          }
          return resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: Math.min(state.cashMan, state.mortgageDebtMan),
            statsDelta: { happiness: 10, health: 8, literacy: 3 },
            successText: '가용 현금을 모두 투입해 주택 대출 잔액을 크게 줄이며 완납을 눈앞에 두었습니다.',
          });
        },
      },
      {
        id: 'keep_low_loan_invest_stock',
        label: '대출은 천천히 갚고 여유 자금은 배당과 지수에 투자하기',
        detail: '자산 수익률을 극대화합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1800,
            minBufferMan: 800,
            statsDelta: { literacy: 12, career: 2, happiness: 2 },
            addFlags: ['dividend_builder'],
            successText: '이자보다 높은 장기 기대수익을 택해 여유 현금을 금융자산으로 옮겼습니다.',
          }),
      },
      {
        id: 'upgrade_home_bigger',
        label: '이 기회에 대출을 다시 일으켜 상급지 아파트로 갈아타기',
        detail: '부동산 레버리지를 한 번 더 활용합니다.',
        effect: {
          sellHome: true,
          buyHome: { priceMultiplier: 1.28, ltvRatio: 0.45 },
          livingCostDeltaMan: 140,
          statsDelta: { happiness: 5, career: 8, literacy: 2, health: -3 },
          milestoneTag: '상급지 아파트 갈아타기',
          outcomeText: '생활 인프라와 학군이 더 좋은 단지로 옮기며 자산 체급을 키웠습니다.',
        },
      },
      {
        id: 'add_small_rental_property',
        label: '상환 여력으로 소형 임대 매물을 더해 월세 흐름 열기',
        detail: '사교성 기질이나 임대 경험이 있을 때 열리는 수익형 확장 선택지입니다.',
        unlockLabel: '임대 확장 해금',
        isSpecial: true,
        condition: (state) =>
          state.profile.trait === 'social' || state.flags.includes('rental_landlord'),
        effect: (state) => {
          const pay = Math.min(state.cashMan, 1200);
          return {
            cashDeltaMan: -pay,
            incomeDeltaMan: pay >= 500 ? 520 : 220,
            statsDelta: { literacy: 7, career: 6, happiness: 6 },
            addFlags: ['rental_landlord'],
            outcomeText: '주택 대출 부담이 줄어든 여력으로 소형 임대 수익원을 붙여 현금흐름을 넓혔습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'market_jeonse_reverse_crisis',
    category: 'market',
    minAge: 26,
    maxAge: 52,
    priority: 82,
    title: '전세 만기 한 달 전, 집주인의 보증금 6개월 유예 요청',
    description:
      '계약 만기가 코앞인데 집주인이 다음 세입자가 안 구해진다며 보증금 반환을 6개월만 늦춰 달라고 사정합니다.',
    condition: (state) => state.housing === 'jeonse',
    choices: [
      {
        id: 'use_hug_legal_action',
        label: (_state, market) =>
          market.year < 2014
            ? '이사 차질을 감수하고 확정일자와 법적 반환 절차 밟기'
            : '이사 차질을 감수하고 보증보험과 임차권 등기 절차 밟기',
        detail: '이사 일정과 소송 피로가 크지만 보증금 회수 순위를 확실히 지킵니다.',
        effect: (_state, market) => ({
          statsDelta: { literacy: 8, happiness: 2, health: -2 },
          addFlags: ['scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText:
            market.year < 2014
              ? '확정일자와 내용증명으로 절차를 밟아 보증금을 한 푼도 잃지 않았습니다.'
              : '미리 가입해 둔 보증보험과 임차권 등기 덕분에 보증금을 한 푼도 잃지 않았습니다.',
        }),
      },
      {
        id: 'extend_lower_rent',
        label: '보증금 일부를 먼저 받고 조건을 낮춰 2년 재계약하기',
        detail: '이사 비용과 분쟁 피로를 줄이며 주거비를 낮춥니다.',
        effect: {
          livingCostDeltaMan: -140,
          statsDelta: { career: 2, happiness: 5, health: 3, literacy: 4 },
          outcomeText: '감정싸움 대신 보증금 조건을 낮춰 주거비 부담을 줄이고 2년을 더 살기로 했습니다.',
        },
      },
      {
        id: 'wait_passively_loss',
        label: '이사 비용과 분쟁을 아끼려 두 달만 더 기다려 보기',
        detail: '새 세입자가 구해지면 편하게 풀리지만 지연 손실 위험이 남습니다.',
        effect: (state, _market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'market_jeonse_reverse_crisis',
            choiceId: 'wait_passively_loss',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.42,
              state,
              tiesWeight: 0.5,
              minProb: 0.2,
              maxProb: 0.56,
            }),
            ctx,
            preview: {
              statsDelta: { happiness: 7, health: 6 },
            },
            success: {
              statsDelta: { happiness: 7, health: 6, literacy: 3 },
              outcomeText: '다행히 두 달 뒤 새 세입자가 구해지며 큰 마찰 없이 보증금을 돌려받았습니다.',
            },
            failure: {
              cashDeltaMan: -1500,
              statsDelta: { happiness: -7, health: -4, literacy: 4 },
              outcomeText: '기다리다 반환이 더 밀리며 지연 손해와 법적 비용을 함께 떠안았습니다.',
            },
          }),
      },
    ],
  },
  // Scam Defense & Behavioral Trap Events
  {
    id: 'market_scam_reading_room',
    category: 'market',
    minAge: 23,
    maxAge: 56,
    priority: 72,
    title: (_state, market) =>
      market.year < 2012
        ? '전직 조사역이 이끄는 유료 기업 탐방 회보 가입 제안'
        : '전직 애널리스트가 운영하는 소수 유료 리서치 멤버십 제안',
    description: (_state, market) =>
      market.year < 2012
        ? '업계 지인이 소개한 소규모 유료 기업 탐방 회보에서 기관 수급과 실적 발표 전 리포트를 먼저 공유해 준다며 회원 가입을 권합니다.'
        : '업계 지인이 소개한 소수 유료 리서치 모임에서 기관 수급과 기업 탐방 노트를 선공개한다며 연 회비 가입을 권합니다.',
    choices: [
      {
        id: 'report_and_block',
        label: '유료 추천에 기대지 않고 거절한 뒤 공시와 실적만 직접 보기',
        detail: '회비와 선행매매 위험을 피하고 직접 분석 습관을 지킵니다.',
        effect: (_state, market) => ({
          statsDelta: { literacy: 6, happiness: 5, health: 3 },
          addFlags: ['scam_dodged', 'scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText:
            market.year < 2012
              ? '외부 추천에 기대지 않고 회보 가입을 정중히 거절한 뒤 공시와 실적을 직접 챙겼습니다.'
              : '외부 추천에 기대지 않고 유료 모임을 거절한 뒤 공시와 실적을 직접 챙겼습니다.',
        }),
      },
      {
        id: 'pay_fee_test',
        label: '한 달 회비를 내고 추천 종목 리포트와 수급 흐름 살피기',
        detail: '유용한 리서치일 수도 있지만 고점 물량을 떠안을 위험도 큽니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1000);
          const winGain = Math.round(invest * 0.6);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_scam_reading_room',
            choiceId: 'pay_fee_test',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.22,
              state,
              literacyWeight: 0.8,
              minProb: 0.14,
              maxProb: 0.42,
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 5, career: 3 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 5, career: 3, literacy: 2 },
              outcomeText:
                invest > 0
                  ? '초반 리포트에서 실적 개선 종목을 걸러 단기 차익을 냈지만 구조적 한계를 보고 발을 뺐습니다.'
                  : '투입할 여윳돈이 없어 리포트만 살펴보다가 구조적 한계를 확인하고 발을 뺐습니다.',
            },
            failure: {
              cashDeltaMan: -Math.min(availableLiquid, 1500),
              statsDelta: { happiness: -7, literacy: 2 },
              addFlags: invest > 0 ? ['scam_victim'] : [],
              outcomeText: zeroCashOr(
                invest,
                market.year < 2012
                  ? '추천 직후 주가가 급락하고 모임이 흐지부지 해산되며 쓰라린 손실을 봤습니다.'
                  : '매수 신호 직후 주가가 급락하고 운영자가 잠적하며 쓰라린 손실을 봤습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'ignore_quietly',
        label: '종목 고를 시간을 아끼고 기존 지수 적립과 본업에 집중하기',
        detail: '개별주 초과수익 기회는 접고 시간과 현금흐름을 지킵니다.',
        effect: {
          statsDelta: { career: 6, health: 5, happiness: 4 },
          incrementScamsDodged: 1,
          outcomeText: '종목 정보전에 시간을 쓰기보다 본업과 기존 분산 적립에 집중했습니다.',
        },
      },
      {
        id: 'econ_literacy_dissect',
        label: '추천 종목의 공시와 거래량을 역추적해 스터디 자료로 검증하기',
        detail: '금융감각 65 이상 또는 경제 동아리 출신 전용 선택지입니다.',
        unlockLabel: '금융감각 간파',
        isSpecial: true,
        condition: (state) => state.stats.literacy >= 65 || state.flags.includes('econ_club'),
        effect: {
          statsDelta: { literacy: 10, health: -2 },
          addFlags: ['scam_dodged', 'scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText: '전환사채 물량과 거래 패턴을 한눈에 간파해 주변 동료의 피해까지 막았습니다.',
        },
      },
    ],
  },
  {
    id: 'market_scam_unlisted_coin',
    category: 'market',
    minAge: 28,
    maxAge: 58,
    priority: 72,
    title: (_state, market) =>
      market.year < 1997
        ? '대학 선배가 재무 담당인 비상장 제조사 구주 배정 제안'
        : market.year < 2017
          ? '대학 선배가 CFO로 있는 비상장 벤처 구주 배정 제안'
          : '대학 선배가 참여한 비상장 벤처와 토큰 구주 배정 제안',
    description: (_state, market) =>
      market.year < 1997
        ? '오래 알고 지낸 대학 선배가 상장을 준비 중인 비상장 회사의 구주 물량이 남았다며 소수 지인에게 배정 의사를 물어옵니다.'
        : market.year < 2017
          ? '오래 알고 지낸 대학 선배가 상장 예비심사를 앞둔 비상장 회사의 구주 물량이 남았다며 소수 지인에게 배정 의사를 물어옵니다.'
          : '오래 알고 지낸 대학 선배가 상장을 앞둔 비상장 벤처와 프로젝트 구주 물량이 남았다며 소수 지인에게 참여 의사를 물어옵니다.',
    choices: [
      {
        id: 'refuse_time_pressure',
        label: '환금성 제약과 기업가치 부담을 들어 배정 제안을 고사하기',
        detail: '상장 차익 기회는 놓치지만 유동성과 원금을 확실히 지킵니다.',
        effect: {
          statsDelta: { literacy: 6, happiness: 6, health: 3 },
          addFlags: ['scam_dodged', 'scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText: '몇 달 뒤 상장 심사 철회 소식이 들려왔습니다. 유동성을 지킨 판단이 자산을 살렸습니다.',
        },
      },
      {
        id: 'invest_small_favor',
        label: '가계에 무리 없는 500만 원만 구주 계약으로 참여하기',
        detail: '관계를 이어 가며 상장 시 차익을 노리지만 락업 손실 위험이 있습니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 500);
          const winGain = Math.round(invest * 0.75);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_scam_unlisted_coin',
            choiceId: 'invest_small_favor',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.24,
              state,
              literacyWeight: 0.6,
              tiesWeight: 0.4,
              minProb: 0.14,
              maxProb: 0.44,
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 8, career: 4 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 8, career: 4, literacy: 2 },
              outcomeText:
                invest > 0
                  ? '장외 구주 거래가 순조롭게 정리되며 소액 차익과 선배 인맥을 함께 챙겼습니다.'
                  : '여윳돈이 없어 마음만 전했지만 선배와 어색해지지 않고 인맥을 지켜냈습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              statsDelta: { happiness: -4, literacy: 3 },
              addFlags: invest > 0 ? ['scam_victim'] : [],
              outcomeText: zeroCashOr(
                invest,
                '상장은 무기한 연기되었고 투자금이 묶이며 선배와도 어색해졌습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'invest_large_greed',
        label: '내부 사정을 아는 선배를 믿고 1600만 원 비중 싣기',
        detail: '상장 성공 시 큰 차익을 얻지만 무산되면 손실이 큽니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1600);
          const winGain = Math.round(invest * 1.15);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_scam_unlisted_coin',
            choiceId: 'invest_large_greed',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.2,
              state,
              literacyWeight: 0.6,
              minProb: 0.12,
              maxProb: 0.38,
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 6, career: 3 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 7, career: 3, literacy: 1 },
              outcomeText:
                invest > 0
                  ? '구주가 상장 직후 성공적으로 회수되며 큰 차익을 남겼지만 높은 변동성을 실감했습니다.'
                  : '당장 송금할 여윳돈이 부족해 큰 변동성을 간신히 피해 갔습니다.',
            },
            failure: {
              cashDeltaMan: -Math.min(availableLiquid, 2800),
              statsDelta: { happiness: -11, health: -5, literacy: 2 },
              addFlags: invest > 0 ? ['scam_victim'] : [],
              ...(invest > 0 ? { milestoneTag: '비상장 구주 투자 손실' } : {}),
              outcomeText: zeroCashOr(
                invest,
                '심사 탈락과 경영진 갈등이 겹치며 수년간 모은 자금 상당 부분을 잃었습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'audit_check_pro_dodge',
        label: '외부 감사보고서와 예탁결제원 등록 내역부터 대조해 보기',
        detail: '금융감각 70 이상 또는 사기 경계 플래그 보유 시 해금됩니다.',
        unlockLabel: '사기 간파 해금',
        isSpecial: true,
        condition: (state) => state.stats.literacy >= 70 || state.flags.includes('scam_cautious'),
        effect: {
          statsDelta: { literacy: 11, career: 1, happiness: 3 },
          addFlags: ['scam_dodged', 'scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText: '감사보고서 주석 몇 줄만 확인해도 과장된 실적임을 밝혀내 선배까지 구해냈습니다.',
        },
      },
    ],
  },
  {
    id: 'market_chatroom_300pct_fomo',
    category: 'market',
    minAge: 22,
    maxAge: 52,
    priority: 64,
    title: (_state, market) =>
      market.year < 2012
        ? '지인 모임에서 화제가 된 신산업 종목 3배 수익 이야기'
        : '동기 단톡방에 올라온 신산업 공급망 종목 3배 수익 인증',
    description: (_state, market) =>
      market.year < 2012
        ? '지인 투자 모임과 경제면마다 특정 신산업 종목의 3배 상승 이야기가 넘쳐납니다. 내 분산 계좌만 제자리처럼 느껴집니다.'
        : '동기 단체 채팅방에 신산업 공급망 종목으로 3배 수익을 냈다는 캡처가 올라옵니다. 내 지수 적립 계좌만 유독 느려 보입니다.',
    choices: [
      {
        id: 'mute_room_stick_plan',
        label: '이미 많이 오른 뒤라 보고 기존 지수 적립 비중만 유지하기',
        detail: '단기 소외감은 남지만 고점 추격 위험을 피합니다.',
        effect: (_state, market) => ({
          statsDelta: { literacy: 6, happiness: 4, health: 3 },
          outcomeText:
            market.year < 1999
              ? '몇 달 뒤 급등 종목이 제자리로 돌아왔을 때 비로소 기존 배분을 지킨 값을 실감했습니다.'
              : '몇 달 뒤 과열 종목이 제자리로 돌아왔을 때 비로소 기존 배분을 지킨 값을 실감했습니다.',
        }),
      },
      {
        id: 'chase_theme_stock',
        label: '정책 수혜가 더 이어진다 보고 선두 종목 일부 분할 진입하기',
        detail: '추세가 이어지면 단기 수익을 내지만 반전 시 손실이 큽니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 900);
          const winGain = Math.round(invest * 0.6);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_chatroom_300pct_fomo',
            choiceId: 'chase_theme_stock',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.24,
              state,
              market,
              literacyWeight: 0.5,
              regimeBonus: { expansion: 0.14, crash: -0.08 },
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 5, career: 2 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 6, career: 2 },
              outcomeText:
                invest > 0
                  ? '추세가 한 분기 더 이어지며 단기 차익을 냈지만 시세창을 수시로 보는 습관이 생겼습니다.'
                  : '투입할 자금이 부족해 관망했지만 시세창을 수시로 보는 습관이 생겼습니다.',
            },
            failure: {
              cashDeltaMan: -Math.min(availableLiquid, 1400),
              statsDelta: { happiness: -7, health: -3, literacy: 3 },
              outcomeText: zeroCashOr(
                invest,
                '진입 직후 수급이 꺾이며 고점 매수의 대가를 톡톡히 치렀습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'study_sector_value_chain',
        label: '선두주 대신 아직 덜 오른 핵심 부품 공급망 기업 찾아보기',
        detail: '직접 실적과 공급망을 조사해 2차 수혜주를 선별합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 500,
            minBufferMan: 500,
            statsDelta: { literacy: 8, career: 2 },
            successText: '소문 뒤의 재무제표를 확인한 뒤 여유 현금으로 공급망 우량주를 담았습니다.',
          }),
      },
    ],
  },
  // Tax, Pension, Dividend & Portfolio Mechanics Events
  {
    id: 'market_isa_pension_routine',
    category: 'market',
    minAge: 24,
    maxAge: 55,
    priority: 74,
    title: (_state, market) =>
      market.year < 1994
        ? '재형저축과 세금우대 종합통장 세팅'
        : market.year < 2016
          ? '개인연금저축과 장기주택마련저축 절세 세팅'
          : 'ISA와 연금저축 절세계좌 세팅',
    description: (_state, market) =>
      market.year < 1994
        ? '일반 예금과 계좌에서 이자소득세가 꼬박꼬박 빠져나가는 걸 확인했습니다. 비과세와 세금우대 통장 구조를 새로 짤 시점입니다.'
        : market.year < 2016
          ? '일반 계좌에서 이자와 배당 세금이 꼬박꼬박 빠져나가는 걸 확인했습니다. 소득공제와 비과세 절세 통장을 새로 짤 시점입니다.'
          : '일반 계좌에서 배당소득세와 양도소득세가 꼬박꼬박 빠져나가는 걸 확인했습니다. 절세계좌 구조를 새로 짤 시점입니다.',
    choices: [
      {
        id: 'build_tax_shield_combo',
        label: (_state, market) =>
          market.year < 1994
            ? '재형저축과 세금우대 저축 한도를 매년 채우는 루틴 만들기'
            : market.year < 2016
              ? '개인연금저축과 장기주택마련저축 한도를 매년 채우기'
              : '연금저축 600만 원과 ISA 한도를 매년 채우는 루틴 만들기',
        detail: '세액공제와 과세이연 복리가 수십 년간 누적됩니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 700,
            minBufferMan: 600,
            statsDelta: { literacy: 10, happiness: 3 },
            addFlags: ['pension_disciplined'],
            milestoneTag: market.year < 2016 ? '세금우대 절세 루틴 구축' : '절세계좌 루틴 구축',
            successText:
              market.year < 1994
                ? '비과세와 세금우대 저축 한도에 맞춰 현금을 옮기며 평생 습관을 세웠습니다.'
                : '절세계좌에 맞춰 현금을 옮기며 매년 세금 환급을 재투자하는 구조를 세웠습니다.',
          }),
      },
      {
        id: 'use_isa_only_flex',
        label: (state, market) =>
          market.year < 1994
            ? '장기 묶임 대신 1년 만기 세금우대 정기예금만 활용하기'
            : market.year < 2016
              ? '노후까지 묶이는 연금 대신 비과세 장기저축만 활용하기'
              : state.age >= 52
                ? '오래 묶이는 연금 대신 3년 만기 ISA만 활용하기'
                : '55세까지 묶이는 연금 대신 3년 만기 ISA만 활용하기',
        detail: '유동성과 비과세 혜택의 균형을 잡습니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 500,
            minBufferMan: 500,
            statsDelta: { literacy: 6, career: 2, happiness: 4, health: 2 },
            successText: '중도 자금 필요에 대비하면서도 비과세 한도만큼 현금을 알뜰하게 옮겼습니다.',
          }),
      },
      {
        id: 'skip_complex_tax',
        label: '자금 묶임을 피해 언제든 꺼낼 수 있는 일반 계좌 유지하기',
        detail: '절세 혜택은 포기하지만 중도 인출 제약 없이 유동성을 지킵니다.',
        effect: {
          statsDelta: { happiness: 6, health: 5, career: 2, literacy: -1 },
          outcomeText: '언제든 바로 꺼내 쓸 수 있는 유동성을 택했지만 자산이 커질수록 세금 차이가 벌어졌습니다.',
        },
      },
    ],
  },
  {
    id: 'market_us_capital_gains_tax',
    category: 'market',
    minAge: 28,
    maxAge: 58,
    priority: 66,
    title: '12월 해외주식 양도소득세 손익통산',
    description:
      '올해 미국주식에서 수익이 크게 났습니다. 연말이 지나기 전에 250만 원 기본공제와 손실 종목 손익통산을 챙길 수 있습니다.',
    condition: (state, market) => market.year >= 2012 && state.usStockMan >= 3000,
    choices: [
      {
        id: 'harvest_tax_loss_gain',
        label: '250만 원 공제와 손실 종목 상계로 양도세 최적화하기',
        detail: '매년 합법적으로 세금을 아껴 복리를 높입니다.',
        effect: {
          windfallCashMan: 65,
          usStockDeltaMan: 65,
          statsDelta: { literacy: 9, career: 2, happiness: 1 },
          addFlags: ['us_stock_believer'],
          outcomeText: '연말 10분 점검으로 양도세 공제를 챙겨 세후 수익률을 끌어올렸습니다.',
        },
      },
      {
        id: 'gift_to_spouse_stepup',
        label: '배우자 증여 공제를 활용해 취득가액을 높이는 전략 쓰기',
        detail: '기혼 상태일 때 해금되는 절세 전략입니다.',
        unlockLabel: '기혼 절세 해금',
        isSpecial: true,
        condition: (state) => state.flags.includes('married'),
        effect: {
          windfallCashMan: 180,
          usStockDeltaMan: 180,
          statsDelta: { literacy: 8, happiness: 8, health: 3, career: 2 },
          outcomeText: '부부가 함께 절세 전략을 실행해 장기 양도세 부담을 줄였습니다.',
        },
      },
      {
        id: 'hold_without_selling',
        label: '매도 없이 그대로 장기 보유해 과세 자체를 미루기',
        detail: '거래 비용 없이 본업과 복리를 이어갑니다.',
        effect: {
          incomeDeltaMan: 80,
          statsDelta: { career: 6, health: 4, happiness: 3, literacy: 1 },
          outcomeText: '팔지 않으면 세금도 없다는 단순한 원칙으로 본업에 집중하며 장기 보유를 이어갔습니다.',
        },
      },
      {
        id: 'sell_all_pay_full_tax',
        label: '세금을 감수하고 올해 수익을 전액 현금화해 마음 편히 정리하기',
        detail: '세금 부담은 크지만 변동성 걱정을 덜고 현금을 확보합니다.',
        effect: (state) => {
          const sell = Math.min(state.usStockMan, 1500);
          const tax = Math.round(sell * 0.08);
          return {
            usStockDeltaMan: -sell,
            cashDeltaMan: Math.max(0, sell - tax),
            setAllocation: { cashPct: 50, krStockPct: 15, usStockPct: 35, highRiskPct: 0 },
            statsDelta: { happiness: 10, health: 8, literacy: 0 },
            outcomeText: '양도세 고지서가 묵직했지만 수익을 현금으로 확정해 당분간 마음 편히 지냈습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'market_dividend_snowball',
    category: 'market',
    minAge: 32,
    maxAge: 58,
    priority: 66,
    title: '배당금이 월세만큼 들어오기 시작한 달',
    description: (_state, market) =>
      market.year < 2012
        ? '꾸준히 모아 둔 우량 배당주와 채권 이자에서 분기마다 적지 않은 현금이 들어옵니다. 이 배당금을 어떻게 쓸지 정할 때입니다.'
        : market.year < 2022
          ? '꾸준히 모아 둔 우량 배당주와 배당 ETF에서 분기마다 적지 않은 현금이 들어옵니다. 이 배당금을 어떻게 쓸지 정할 때입니다.'
          : '꾸준히 모아 둔 우량 배당주와 월배당 ETF에서 분기마다 적지 않은 현금이 들어옵니다. 이 배당금을 어떻게 쓸지 정할 때입니다.',
    condition: (state) => state.krStockMan + state.usStockMan >= 8000,
    choices: [
      {
        id: 'reinvest_all_dividends',
        label: '배당금 100%를 자동 재투자해 스노우볼 가속하기',
        detail: '복리의 가속도가 붙기 시작합니다.',
        effect: (state) => {
          const div = Math.min(480, Math.max(120, Math.round((state.krStockMan + state.usStockMan) * 0.028)));
          return {
            windfallCashMan: div,
            usStockDeltaMan: div,
            statsDelta: { literacy: 9, happiness: 3, health: 1 },
            addFlags: ['dividend_builder'],
            milestoneTag: '배당 재투자 스노우볼',
            outcomeText: '돈이 돈을 낳는 구조를 눈으로 확인하며 배당금을 전액 재투자했습니다.',
          };
        },
      },
      {
        id: 'use_dividend_for_living',
        label: '배당금으로 공과금과 가족 외식비를 해결해 체감 행복 높이기',
        detail: '투자의 보람을 일상에서 누립니다.',
        effect: (state) => {
          const div = Math.min(350, Math.max(100, Math.round((state.krStockMan + state.usStockMan) * 0.02)));
          return {
            windfallCashMan: div,
            statsDelta: { happiness: 10, health: 5, career: 1 },
            addFlags: ['dividend_builder'],
            outcomeText: '주식이 사 주는 저녁 식사 덕분에 가족들도 장기 투자를 적극 응원하게 되었습니다.',
          };
        },
      },
      {
        id: 'use_dividend_buy_high_risk',
        label: '현금흐름이 생긴 김에 배당금을 고위험 성장주에 재투자하기',
        detail: '원금은 지키면서 추가 수익을 노립니다.',
        effect: (state) => {
          const div = Math.min(400, Math.max(120, Math.round((state.krStockMan + state.usStockMan) * 0.025)));
          return {
            windfallCashMan: div,
            highRiskDeltaMan: div,
            statsDelta: { literacy: 5, career: 6, happiness: 2 },
            outcomeText: '원금을 건드리지 않는 범위에서 배당금만 성장 자산에 과감히 도전했습니다.',
          };
        },
      },
      {
        id: 'optimize_dividend_tax_schedule',
        label: '배당락 일정과 세금을 계산해 세후 배당 재투자 비중 최적화하기',
        detail: '숫자 감각 기질일 때 열리는 세후 복리 최적화 선택지입니다.',
        unlockLabel: '숫자 감각 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'number_sense',
        effect: (state) => {
          const div = Math.min(450, Math.max(120, Math.round((state.krStockMan + state.usStockMan) * 0.025)));
          return {
            windfallCashMan: div,
            usStockDeltaMan: div,
            statsDelta: { literacy: 9, career: 4, happiness: 2 },
            addFlags: ['dividend_builder', 'pension_disciplined'],
            outcomeText: '배당소득세 구간과 재투자 시점을 정교하게 맞춰 세후 복리 효율을 끌어올렸습니다.',
          };
        },
      },
    ],
  },
  // Credit / Margin / Liquidation Risk Events
  {
    id: 'market_margin_temptation',
    category: 'market',
    minAge: 24,
    maxAge: 54,
    priority: 58,
    title: '조정장 직후, 증권사 연 6%대 신용융자 한도 안내',
    description: (_state, market) =>
      market.year < 2011
        ? '확신이 드는 종목이 크게 조정받았습니다. 증권사 창구와 안내문에 신용융자와 담보대출로 지금 당장 두 배까지 매수할 수 있다는 조건이 눈에 띕니다.'
        : '확신이 드는 종목이 크게 조정받았습니다. 증권사 앱에 신용융자와 담보대출로 지금 당장 두 배까지 매수할 수 있다는 안내가 뜹니다.',
    choices: [
      {
        id: 'never_touch_margin',
        label: '하락장이 더 길어질 수 있어 현금 계좌 매매만 유지하기',
        detail: '강제 청산 위험을 영원히 제거합니다.',
        effect: {
          statsDelta: { literacy: 6, health: 5, happiness: 3 },
          addFlags: ['scam_cautious'],
          outcomeText: '아무리 좋아 보이는 자리라도 대출 주식은 하지 않는다는 철칙을 지켰습니다.',
        },
      },
      {
        id: 'use_credit_margin',
        label: '저평가 구간이라 보고 단기 신용 한도로 비중 확대하기',
        detail: '고위험 레버리지 경로에 들어섭니다.',
        effect: {
          highRiskDeltaMan: 2600,
          debtDeltaMan: 2600,
          statsDelta: { health: -2, happiness: 4, career: 3, literacy: -1 },
          addFlags: ['margin_addicted'],
          outcomeText: '이자 비용과 반대매매 선을 매일 계산하는 아슬아슬한 줄타기가 시작되었습니다.',
        },
      },
      {
        id: 'rebalance_cash_only',
        label: '대출 대신 예금에서 20%만 옮겨 분할 매수하기',
        detail: '내 돈 안에서만 기회를 잡습니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 600,
            minBufferMan: 450,
            statsDelta: { literacy: 8, career: 3, happiness: 2 },
            successText: '감당할 수 있는 현금으로만 매수해 주가가 흔들려도 흔들리지 않았습니다.',
          }),
      },
    ],
  },
  {
    id: 'market_margin_call_crisis',
    category: 'market',
    minAge: 24,
    maxAge: 58,
    priority: 90,
    title: '오전 8시 증권사 반대매매 담보부족 경고',
    description:
      '신용과 레버리지로 담았던 자산이 급락하며 담보비율이 140% 아래로 떨어졌습니다. 오늘 안에 현금을 넣지 않으면 내일 아침 하한가로 강제 청산됩니다.',
    condition: (state, market) =>
      (market.regime === 'crash' ||
        market.regime === 'correction' ||
        market.regime === 'rate_shock') &&
      ((state.flags.includes('margin_addicted') &&
        (state.otherDebtMan >= 1200 || state.highRiskMan >= 2000)) ||
        (state.otherDebtMan >= 300 && state.highRiskMan >= 400)),
    choices: [
      {
        id: 'liquidate_clean_quit_margin',
        label: '쓰라리지만 지금 즉시 정리하고 레버리지 습관을 끊기',
        detail: '큰 손실은 남지만 파산만은 막고 위험 비중을 0으로 돌립니다.',
        effect: (state, market) => {
          const sold = Math.round(state.highRiskMan * 0.6);
          const repay = Math.min(state.otherDebtMan, sold);
          const leftoverCash = Math.max(0, sold - repay);
          return {
            highRiskDeltaMan: -sold,
            debtDeltaMan: -repay,
            ...(leftoverCash > 0 ? { cashDeltaMan: leftoverCash } : {}),
            setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 45, highRiskPct: 0 },
            statsDelta: { literacy: 10, career: 7, health: 7, happiness: 2 },
            removeFlags: ['margin_addicted'],
            milestoneTag: '레버리지 손절 후 복귀',
            outcomeText:
              market.year < 2019
                ? '큰 상처를 입었지만 최악의 파산은 막았고 다시는 신용 투자를 하지 않기로 맹세했습니다.'
                : '큰 상처를 입었지만 최악의 파산은 막았고 다시는 빚투를 하지 않기로 맹세했습니다.',
          };
        },
      },
      {
        id: 'borrow_more_defend_margin',
        label: '단기 추가 자금을 끌어 담보비율을 막고 반등 기다리기',
        detail: '반등하면 바닥 청산을 피하지만 추가 하락 시 순자산이 마이너스로 추락합니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'market_margin_call_crisis',
            choiceId: 'borrow_more_defend_margin',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.36,
              state,
              market,
              literacyWeight: 0.6,
              regimeBonus: { expansion: 0.14, crash: -0.08 },
              minProb: 0.22,
              maxProb: 0.54,
            }),
            ctx,
            preview: {
              windfallCashMan: 1100,
              debtDeltaMan: 1200,
              statsDelta: { health: -2, happiness: 2, career: 2, literacy: 1 },
            },
            success: {
              windfallCashMan: 5200,
              debtDeltaMan: 1000,
              statsDelta: { health: 0, happiness: 10, career: 8, literacy: 5 },
              outcomeText: '아슬아슬하게 담보를 버텨 낸 직후 급반등이 나와 바닥 강제 청산을 간신히 면했습니다.',
            },
            failure: {
              cashDeltaMan: -1200,
              highRiskDeltaMan: -Math.max(1000, Math.round(state.highRiskMan * 0.45)),
              debtDeltaMan: 1800,
              statsDelta: { health: -4, happiness: -4, literacy: 3 },
              milestoneTag: '반대매매 강제 청산',
              outcomeText: '추가 하락을 견디지 못하고 강제 청산되며 감당하기 어려운 빚만 남았습니다.',
            },
          }),
      },
      {
        id: 'sell_safe_assets_cover',
        label: '보유 예금과 대형 주식을 팔아 담보만 채우고 버티기',
        detail: '우량 자산을 희생해 급한 불을 끕니다.',
        effect: (state) => {
          const targetRepay = Math.min(state.otherDebtMan, 3200);
          const fromCash = Math.min(state.cashMan, Math.min(1800, targetRepay));
          const fromUs = Math.min(state.usStockMan, Math.min(1400, Math.max(0, targetRepay - fromCash)));
          const repay = fromCash + fromUs;
          return {
            cashDeltaMan: -fromCash,
            usStockDeltaMan: -fromUs,
            debtDeltaMan: -repay,
            statsDelta: { health: 3, happiness: 7, literacy: 4, career: 5 },
            removeFlags: ['margin_addicted'],
            outcomeText: '아끼던 우량 자산을 팔아 빚을 갚으며 레버리지의 대가를 실감했습니다.',
          };
        },
      },
    ],
  },
  // Early Retirement (FIRE) Milestone Events
  {
    id: 'market_fire_10eok_offer',
    category: 'market',
    minAge: 38,
    maxAge: 51,
    priority: 90,
    title: '순자산 10억 돌파와 조기 은퇴 갈림길',
    description:
      '52세 전에 순자산 10억과 금융자산 5억을 넘겼습니다. 4% 인출 기준이면 지금 퇴사해도 생활이 가능합니다.',
    condition: (state) => {
      const financial =
        state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
      const netWorth =
        financial + state.homeValueMan - state.mortgageDebtMan - state.otherDebtMan;
      return netWorth >= 100000 && financial >= 50000 && state.stats.literacy >= 56;
    },
    choices: [
      {
        id: 'accept_early_fire',
        label: (_state, market) =>
          market.year < 2019
            ? '지금 조용히 회사를 떠나 일찍 은퇴하고 자산 인출 생활 시작하기'
            : '지금 조용히 회사를 떠나 파이어족으로 자유로운 삶 이어 가기',
        detail: '직장을 떠나 은퇴 상태로 전환해 남은 인생을 계속 살아갑니다.',
        unlockLabel: '조기 FIRE 해금',
        isSpecial: true,
        effect: (_state, market) => ({
          triggerEarlyFire: true,
          setCareer: 'retired',
          setCareerTitle: market.year < 2019 ? '조기 은퇴자' : '조기 은퇴 파이어족',
          incomeMultiplier: 0,
          livingCostDeltaMan: -600,
          addFlags: ['early_fire_accepted'],
          statsDelta: { happiness: 16, health: 12, literacy: 6 },
          rippleLabel: '조기 은퇴를 택해 일찍 직장을 떠나 자산 인출 생활을 시작함',
          milestoneTag: market.year < 2019 ? '조기 은퇴 달성' : '조기 은퇴 FIRE 달성',
          outcomeText: '더 큰 숫자 대신 남은 인생의 시간을 샀습니다. 이제 자산으로 긴 노후를 직접 살아냅니다.',
        }),
      },
      {
        id: 'keep_working_coast_fire',
        label: '퇴사는 미루되 마음의 여유를 갖고 정년까지 복리 키우기',
        detail: '심리적 자유를 얻은 상태로 더 큰 자산을 쌓습니다.',
        effect: {
          incomeMultiplier: 1.06,
          statsDelta: { career: 10, happiness: 3, health: -2, literacy: 4 },
          milestoneTag: '순자산 10억 돌파',
          outcomeText: '언제든 그만둘 수 있다는 사실만으로도 회사 스트레스가 절반 이하로 줄었습니다.',
        },
      },
      {
        id: 'shift_dividend_semi_retire',
        label: '포트폴리오를 배당 중심으로 다듬으며 천천히 은퇴 준비하기',
        detail: '현금흐름 은퇴 기반을 굳힙니다.',
        effect: {
          setAllocation: { cashPct: 25, krStockPct: 20, usStockPct: 50, highRiskPct: 5 },
          statsDelta: { literacy: 9, happiness: 5, health: 3 },
          addFlags: ['dividend_builder'],
          milestoneTag: '배당 은퇴 전환',
          outcomeText: '큰 욕심 대신 자산을 지키고 현금흐름을 키우는 단계로 자연스럽게 넘어갔습니다.',
        },
      },
    ],
  },
  // General & Regime-Driven Market Events (Works for both historical & 2027~2065 future cycles!)
  {
    id: 'market_regime_crash_panic',
    category: 'market',
    minAge: 21,
    maxAge: 58,
    priority: 82,
    title: '시장이 30% 넘게 빠진 공포의 폭락장',
    description:
      '뉴스 속보마다 금융 위기 경고가 울리고 보유 주식 평가액이 몇 달 만에 크게 쪼그라들었습니다. 주변 지인들은 모두 시장을 떠나고 있습니다.',
    condition: (_state, market) => market.regime === 'crash',
    choices: [
      {
        id: 'crash_buy_disciplined',
        label: '비상금 일부로 대표 지수를 나누어 사며 반등 기다리기',
        detail: '폭락장 생존과 장기 복리의 가장 강한 한 수입니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1200,
            minBufferMan: 800,
            statsDelta: { literacy: 10, happiness: -2 },
            addFlags: ['crash_buyer'],
            milestoneTag: '폭락장 역발상 매수',
            successText: '모두가 공포에 팔 때 비상금 여력으로 분할 매수해 회복기 탄력을 키웠습니다.',
            thinCashText: '비상금이 얇아 폭락장에서도 소액만 겨우 매수하고 생활비 방어에 묶였습니다.',
          }),
      },
      {
        id: 'crash_hold_calmly',
        label: (_state, market) =>
          market.year < 2011
            ? '시세판과 경제 뉴스를 덮고 본업에 집중하며 그대로 버티기'
            : '계좌 앱을 지우고 본업에 집중하며 그대로 버티기',
        detail: '투매를 막고 체력과 멘탈을 지킵니다.',
        effect: {
          statsDelta: { literacy: 6, career: 3, health: 2 },
          outcomeText: '시세판 대신 일상에 집중해 바닥에서 파는 실수를 피했습니다.',
        },
      },
      {
        id: 'crash_sell_to_cash',
        label: '추가 하락 리스크를 끊고 주식 비중을 대거 현금화하기',
        detail: '단기 안도감과 숙면은 얻지만 반등 기회를 놓칠 수 있습니다.',
        effect: {
          setAllocation: { cashPct: 75, krStockPct: 10, usStockPct: 15, highRiskPct: 0 },
          statsDelta: { happiness: 6, health: 7, literacy: -2 },
          addFlags: ['safety_first'],
          outcomeText: '현금으로 옮겨 밤잠은 편해졌지만 이후 반등 속도를 따라잡기 쉽지 않았습니다.',
        },
      },
      {
        id: 'crash_all_weather_balance',
        label: '주식 비중을 묶고 채권 금 현금과 4분할 균형 유지하기',
        detail: '신중함 기질이나 올웨더 이력이 있을 때 열리는 사계절 대응 선택지입니다.',
        unlockLabel: '사계절 균형',
        isSpecial: true,
        condition: (state) =>
          state.profile.trait === 'cautious' || state.flags.includes('all_weather_builder'),
        effect: {
          setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 40, highRiskPct: 5 },
          statsDelta: { literacy: 6, health: 5, happiness: 4 },
          addFlags: ['all_weather_builder'],
          outcomeText: '폭락장에서도 극단적인 몰빵이나 투매 없이 사계절 비중으로 낙폭을 방어했습니다.',
        },
      },
    ],
  },
  {
    id: 'market_regime_correction_test',
    category: 'market',
    minAge: 21,
    maxAge: 58,
    priority: 62,
    title: '연이은 하락 조정과 흔들리는 확신',
    description:
      '증시가 고점 대비 15% 넘게 밀리며 수개월째 반등 기미가 없습니다. 지금 들고 있는 전략이 맞는지 의심이 스멀스멀 올라옵니다.',
    condition: (_state, market) => market.regime === 'correction',
    choices: [
      {
        id: 'rebalance_target_weight',
        label: '내린 주식 비중을 목표치까지 채우는 정기 리밸런싱 실행하기',
        detail: '기계적 규칙이 감정을 이깁니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 600,
            minBufferMan: 600,
            statsDelta: { literacy: 8, career: 2, happiness: 0 },
            addFlags: ['us_stock_believer'],
            successText: '감정 대신 리밸런싱 공식대로 여유 현금을 옮기니 조정장이 기회로 보였습니다.',
          }),
      },
      {
        id: 'review_fundamentals',
        label: '보유 자산의 실적과 분산 상태를 점검하고 그대로 유지하기',
        detail: '근거 없는 불안이 줄어듭니다.',
        effect: {
          statsDelta: { literacy: 3, health: 7, happiness: 7 },
          outcomeText: '기초 체력이 튼튼한 자산이라는 걸 확인하고 차분히 기다리기로 했습니다.',
        },
      },
      {
        id: 'switch_high_risk_recover',
        label: '반등 탄력이 큰 중소형 성장주로 일부 교체해 회복 노리기',
        detail: '반등이 빨라질 수 있지만 추가 조정 시 변동성 부담이 커집니다.',
        effect: (state, market, ctx) => {
          const shift = Math.min(state.cashMan, 450);
          const winGain = Math.round(shift * 1.45);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_regime_correction_test',
            choiceId: 'switch_high_risk_recover',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.38,
              state,
              market,
              literacyWeight: 0.7,
              minProb: 0.22,
              maxProb: 0.56,
            }),
            ctx,
            preview: {
              cashDeltaMan: -shift,
              highRiskDeltaMan: shift,
              setAllocation: { cashPct: 10, krStockPct: 20, usStockPct: 25, highRiskPct: 45 },
              statsDelta: { career: 9, happiness: 6, literacy: 2, health: -2 },
            },
            success: {
              cashDeltaMan: -shift,
              highRiskDeltaMan: shift,
              windfallCashMan: winGain,
              setAllocation: { cashPct: 10, krStockPct: 20, usStockPct: 25, highRiskPct: 45 },
              statsDelta: { career: 10, happiness: 6, literacy: 3, health: -2 },
              outcomeText:
                shift > 0
                  ? '낙폭이 컸던 중소형 성장주가 빠르게 반등하며 손실 회복 속도를 앞당겼습니다.'
                  : '추가 투입할 현금이 없어 목표 비중만 공격적으로 조정한 채 반등을 지켜봤습니다.',
            },
            failure: {
              cashDeltaMan: -shift,
              highRiskDeltaMan: Math.round(shift * 0.7),
              setAllocation: { cashPct: 10, krStockPct: 20, usStockPct: 25, highRiskPct: 45 },
              statsDelta: { career: 2, happiness: -4, health: -4, literacy: 1 },
              addFlags: ['margin_addicted'],
              outcomeText: zeroCashOr(
                shift,
                '반등을 기대하고 갈아탄 성장주가 더 크게 출렁이며 계좌 변동성만 커졌습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'review_past_crash_diary',
        label: '과거 하락장 기록을 꺼내 보며 감정 매매 없이 적립 비중만 지키기',
        detail: '열 살 주주 경험이나 신중함 기질일 때 열리는 멘탈 방어 선택지입니다.',
        unlockLabel: '경험 복기',
        isSpecial: true,
        condition: (state) =>
          state.flags.includes('childhood_shareholder') || state.profile.trait === 'cautious',
        effect: {
          statsDelta: { literacy: 11, health: 8, happiness: 7 },
          outcomeText: '예전 하락장에서 적어 둔 기록을 다시 읽으며 흔들리지 않고 적립 속도를 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'market_regime_rate_shock_general',
    category: 'market',
    minAge: 22,
    maxAge: 58,
    priority: 72,
    title: '고금리 특판 예금과 채권의 귀환',
    description:
      '기준금리가 크게 오르면서 은행 정기예금과 국채 금리가 연 4%에서 5%를 넘나듭니다. 위험자산 투자 심리가 얼어붙었습니다.',
    condition: (_state, market) => market.regime === 'rate_shock',
    choices: [
      {
        id: 'lock_high_rate_deposit_bonds',
        label: '현금 비중을 고금리 정기예금과 장기 채권에 나누어 담기',
        detail: '확정 이자와 향후 금리 인하 차익을 동시에 노립니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 40, krStockPct: 15, usStockPct: 40, highRiskPct: 5 },
            statsDelta: { literacy: 2, happiness: 8, health: 8 },
            calmText: '고금리를 방패 삼아 예금과 채권 비중을 높여 계좌 흔들림을 줄였습니다.',
          }),
      },
      {
        id: 'repay_variable_debt_first',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '높아진 이자를 아끼려 기존 대출부터 집중 상환하기'
            : '단기 특판 예금에 여유 자금을 묶어 현금 버퍼 넓히기',
        detail: '확정적인 고수익과 같은 효과를 얻습니다.',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 1500,
            statsDelta: { literacy: 5, career: 9, happiness: 2 },
            successText: '높아진 대출 이자를 현금으로 먼저 줄여 가계 숨통을 틔웠습니다.',
          }),
      },
      {
        id: 'buy_beaten_growth_stocks',
        label: '금리 쇼크로 가격이 내린 성장주를 천천히 나누어 매수하기',
        detail: '금리 인하기 반등을 미리 준비합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 800,
            minBufferMan: 400,
            statsDelta: { literacy: 12, career: 2 },
            addFlags: ['crash_buyer'],
            successText: '남들이 예금으로 몰릴 때 여유 현금으로 할인된 우량 기업 지분을 모았습니다.',
          }),
      },
    ],
  },
  {
    id: 'market_regime_expansion_greed',
    category: 'market',
    minAge: 21,
    maxAge: 58,
    priority: 52,
    title: '대세 상승장과 계좌가 매일 불어나는 시기',
    description:
      '주식과 자산이 연일 오르며 계좌 평가이익이 눈덩이처럼 커집니다. 주변에서 이제 안전한 예금은 손해라는 이야기가 넘칩니다.',
    condition: (_state, market) => market.regime === 'expansion',
    choices: [
      {
        id: 'trim_winners_keep_cash',
        label: '목표 비중을 넘어선 수익 일부를 현금으로 리밸런싱하기',
        detail: '상승장 끝자락의 탐욕을 절제합니다.',
        effect: (state) => {
          const fromUs = Math.min(state.usStockMan, 600);
          const fromKr = Math.min(state.krStockMan, 400);
          const shifted = fromUs + fromKr;
          return shifted > 0
            ? {
                usStockDeltaMan: -fromUs,
                krStockDeltaMan: -fromKr,
                windfallCashMan: shifted,
                statsDelta: { literacy: 4, happiness: 7, health: 7 },
                outcomeText: '모두가 흥분할 때 이익 일부를 현금으로 옮겨 다음 하락장 총알을 챙겼습니다.',
              }
            : {
                setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 40, highRiskPct: 5 },
                statsDelta: { literacy: 4, happiness: 6, health: 6 },
                outcomeText: '과열 분위기를 경계하며 현금 비중 목표치를 미리 높여 두었습니다.',
              };
        },
      },
      {
        id: 'stay_course_compound',
        label: '시장을 예측하지 않고 기존 배분 비율대로 그대로 굴리기',
        detail: '추세의 복리를 끝까지 누립니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 600,
            statsDelta: { literacy: 9, career: 2, happiness: 1 },
            successText: '섣불리 고점을 맞히려 하지 않고 여유 현금만 규칙대로 적립하며 복리에 머물렀습니다.',
          }),
      },
      {
        id: 'go_full_aggressive',
        label: (state) =>
          state.cashMan >= 100
            ? '현금을 모두 털어 고위험 성장 자산 비중을 최대로 높이기'
            : '올해 자동 배분 비중을 고위험 성장 자산 중심으로 높이기',
        detail: '상승 탄력은 크지만 반전 시 충격도 큽니다.',
        effect: (state) => {
          const shift = Math.min(state.cashMan, 1200);
          return {
            cashDeltaMan: -shift,
            highRiskDeltaMan: shift,
            setAllocation: { cashPct: 5, krStockPct: 20, usStockPct: 35, highRiskPct: 40 },
            statsDelta: { career: 6, happiness: 8, health: -2, literacy: 0 },
            outcomeText:
              shift > 0
                ? '화려한 수익률에 자신감이 커져 성장 자산 비중을 크게 늘렸지만 방어막은 얇아졌습니다.'
                : '추가 현금은 부족했지만 올해 자동 배분 목표를 고위험 성장 자산 중심으로 바짝 끌어올렸습니다.',
          };
        },
      },
      {
        id: 'expansion_all_weather_trim',
        label: '상승장 수익 일부를 채권과 현금으로 옮겨 사계절 균형 되돌리기',
        detail: '신중함 기질일 때 열리는 과열기 리밸런싱 선택지입니다.',
        unlockLabel: '신중함 균형',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'cautious',
        effect: {
          setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 40, highRiskPct: 5 },
          statsDelta: { literacy: 9, health: 6, happiness: 5 },
          addFlags: ['all_weather_builder'],
          outcomeText: '장세가 뜨거울수록 오른 주식을 덜어 안전자산 비중을 원래 비율로 맞췄습니다.',
        },
      },
    ],
  },
  {
    id: 'market_regime_sideways_boredom',
    category: 'market',
    minAge: 21,
    maxAge: 58,
    priority: 48,
    title: '2년째 제자리걸음인 지루한 횡보장',
    description:
      '오르지도 내리지도 않는 지루한 시장이 이어집니다. 매달 적립식 투자를 하는 게 의미가 있나 싶은 권태기가 찾아옵니다.',
    condition: (_state, market) => market.regime === 'sideways',
    choices: [
      {
        id: 'keep_auto_dca_boring',
        label: '지루함을 이기고 매달 자동이체로 주식 수량만 늘려 가기',
        detail: '횡보장은 수량을 싸게 모으는 최고의 구간입니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 450,
            minBufferMan: 350,
            statsDelta: { literacy: 7, career: 9, happiness: 1, health: 0 },
            successText: '지루한 시기에 여유 현금으로 모은 주식 수량이 다음 상승장의 바탕이 되었습니다.',
          }),
      },
      {
        id: 'study_dividend_income',
        label: '시세 차익 대신 배당이 꾸준히 느는 종목으로 다듬기',
        detail: '횡보장에서도 현금이 들어오는 즐거움을 얻습니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 400,
            minBufferMan: 350,
            statsDelta: { literacy: 10, career: 1, happiness: 2, health: 1 },
            addFlags: ['dividend_builder'],
            successText: '주가가 멈춰 있어도 배당이 쌓이는 종목으로 현금을 옮기며 지치지 않고 버텼습니다.',
          }),
      },
      {
        id: 'stop_dca_spend_cash',
        label: '적립 금액을 잠시 줄이고 여행과 생활 여유에 먼저 쓰기',
        detail: '당장은 즐겁지만 복리 공백이 생깁니다.',
        effect: {
          cashDeltaMan: -300,
          statsDelta: { happiness: 11, health: 8, literacy: -1 },
          outcomeText: '지루함을 못 참고 적립을 쉬는 사이 중요한 매집 시기를 놓쳤습니다.',
        },
      },
    ],
  },
  {
    id: 'market_ipo_subscription_fever',
    category: 'market',
    minAge: 23,
    maxAge: 55,
    priority: 58,
    title: '대어급 공모주 청약 광풍',
    description: (_state, market) =>
      market.year < 1994
        ? '상장 첫날 두 배 이상 뛴다는 대형 공모주 청약이 열렸습니다. 단기 신용대출까지 끌어 증거금을 넣는 직장인들이 수두룩합니다.'
        : '상장 첫날 두 배 이상 뛴다는 대형 공모주 청약이 열렸습니다. 마이너스 통장까지 끌어 증거금을 넣는 직장인들이 수두룩합니다.',
    choices: [
      {
        id: 'ipo_equal_small_cash',
        label: (_state, market) =>
          market.year < 2021
            ? '대출 없이 여유 현금 범위에서만 공모주 청약하기'
            : '대출 없이 여유 현금으로 균등 배정만 신청하기',
        detail: '리스크 없이 소소한 수익을 챙깁니다.',
        effect: (state, market) => {
          const hasDeposit = state.cashMan >= 250;
          return {
            windfallCashMan: hasDeposit ? 55 : 0,
            statsDelta: { literacy: 5, happiness: hasDeposit ? 3 : 1 },
            outcomeText: !hasDeposit
              ? '청약 증거금으로 쓸 여유 현금이 부족해 눈으로만 지켜보고 넘어갔습니다.'
              : market.year < 2021
                ? '욕심부리지 않고 여유 현금만으로 참여해 소소한 차익을 알뜰히 챙겼습니다.'
                : '욕심부리지 않고 균등 배정만 참여해 소소한 용돈 차익을 알뜰히 챙겼습니다.',
          };
        },
      },
      {
        id: 'ipo_loan_big_bet',
        label: '단기 신용대출을 끌어 비례 배정에 크게 베팅하기',
        detail: '이자 비용과 상장일 급락 리스크를 안습니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'market_ipo_subscription_fever',
            choiceId: 'ipo_loan_big_bet',
            successProb:
              (market.regime === 'expansion' ? 0.52 : 0.28) +
              (state.stats.literacy >= 72 ? 0.08 : 0),
            ctx,
            preview: {
              debtDeltaMan: 1600,
              highRiskDeltaMan: 1600,
              statsDelta: { happiness: 7, literacy: 3, career: 4 },
            },
            success: {
              windfallCashMan: 1600,
              highRiskDeltaMan: 1600,
              statsDelta: { happiness: 8, literacy: 4, career: 5 },
              outcomeText: '상장일 상승으로 대출 이자를 제하고도 제법 짭짤한 차익을 거뒀습니다.',
            },
            failure: {
              cashDeltaMan: -850,
              statsDelta: { happiness: -5, literacy: 4 },
              outcomeText: '공모가 아래로 시초가가 형성되며 대출 이자까지 이중 손실을 봤습니다.',
            },
          }),
      },
      {
        id: 'ipo_skip_focus_core',
        label: '소소한 공모주 대신 본업과 핵심 포트폴리오에 집중하기',
        detail: '에너지 분산 없이 중심을 지킵니다.',
        effect: {
          statsDelta: { career: 6, literacy: 3, health: 2 },
          outcomeText: '청약 일정에 매달리지 않고 본업 집중력을 유지했습니다.',
        },
      },
    ],
  },
  {
    id: 'market_fx_dollar_spike',
    category: 'market',
    minAge: 24,
    maxAge: 58,
    priority: 56,
    title: '원달러 환율 급등과 환헤지 고민',
    description:
      '대외 불안으로 원달러 환율이 단기간에 크게 치솟았습니다. 원화 자산만 들고 있는 게 불안해지는 순간입니다.',
    choices: [
      {
        id: 'keep_unhedged_us_assets',
        label: (_state, market) =>
          market.year < 2005
            ? '수출 대형주와 글로벌 자산 비중을 유지해 자연 방어막 만들기'
            : '환노출 미국 지수 비중을 꾸준히 유지해 자연 방어막 만들기',
        detail: '위기 때 달러가 쿠션 역할을 해 줍니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 600,
            minBufferMan: 600,
            statsDelta: { literacy: 9, happiness: 3 },
            addFlags: ['us_stock_believer'],
            successText: '원화가 약해질 때 달러 자산이 계좌를 방어해 주는 통화 분산 효과를 체감했습니다.',
          }),
      },
      {
        id: 'buy_dollar_deposit',
        label: (_state, market) =>
          market.year < 1998
            ? '안전 현금 일부를 금 실물과 정기예금으로 나누어 두기'
            : '안전 현금 일부를 달러 예금과 미국 국채로 나누어 두기',
        detail: '안정적인 통화 분산을 구축합니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            statsDelta: { literacy: 6, happiness: 3, health: 2 },
            calmText:
              market.year < 1998
                ? '예금과 실물 안전자산에 나누어 두니 환율 뉴스에도 마음이 한결 편해졌습니다.'
                : '원화와 달러에 현금을 나누어 두니 환율 뉴스에도 마음이 한결 편해졌습니다.',
          }),
      },
      {
        id: 'short_term_fx_trade',
        label: '고점 환율에서 단기 환차익을 노리고 환전 매매하기',
        detail: '환율 예측의 어려움을 배웁니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 900);
          const winGain = Math.round(invest * 0.6);
          const failLoss = Math.round(invest * 0.5);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_fx_dollar_spike',
            choiceId: 'short_term_fx_trade',
            successProb: 0.34 + (state.stats.literacy >= 72 ? 0.12 : 0),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { literacy: 6, career: 4, happiness: 4 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { literacy: 6, career: 5, happiness: 5 },
              outcomeText:
                invest > 0
                  ? '환율 급등락 타이밍을 잘 잡아 환전 수수료를 빼고도 쏠쏠한 차익을 남겼습니다.'
                  : '환전할 여윳돈이 부족해 단기 환율 흐름만 관찰했습니다.',
            },
            failure: {
              cashDeltaMan: -failLoss,
              statsDelta: { literacy: 4, happiness: -3 },
              outcomeText: zeroCashOr(
                invest,
                '단기 환율 방향을 맞히려다 수수료와 타이밍 손실만 남겼습니다.',
              ),
            },
          });
        },
      },
    ],
  },
  {
    id: 'market_home_gangnam_upgrade',
    category: 'market',
    minAge: 34,
    maxAge: 54,
    priority: 76,
    title: '강남권 재건축 갈아타기 기회',
    description:
      '오래 모은 자산과 보유 주택을 합치면 서울 핵심 학군지 재건축 단지로 갈아탈 수 있는 계산이 나옵니다.',
    condition: (state) =>
      (state.currentRegion === 'seoul_gangnam' || state.currentRegion === 'seoul_other') &&
      state.cashMan + state.krStockMan + state.usStockMan + Math.max(0, state.homeValueMan - state.mortgageDebtMan) >= 55000,
    choices: [
      {
        id: 'upgrade_gangnam_core',
        label: '금융자산 일부를 보태 핵심 입지 아파트로 갈아타기',
        detail: '부동산 비중이 커지지만 핵심 실물 자산을 확보합니다.',
        effect: {
          setRegion: 'seoul_gangnam',
          sellHome: true,
          buyHome: { priceMultiplier: 1.0, ltvRatio: 0.42 },
          statsDelta: { happiness: 8, career: 5, literacy: 4, health: -2 },
          addFlags: ['bought_home'],
          milestoneTag: '강남권 핵심지 갈아타기',
          outcomeText: '오랜 준비 끝에 서울 핵심 입지에 터를 잡았습니다. 자산 규모가 한층 무거워졌습니다.',
        },
      },
      {
        id: 'keep_liquid_global_stocks',
        label: '한 채에 전 재산을 묶기보다 금융자산 50% 이상 유지하기',
        detail: '균형 잡힌 자산 구조를 지킵니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 800,
            minBufferMan: 800,
            statsDelta: { literacy: 8, happiness: 2 },
            addFlags: ['us_stock_believer'],
            successText: '집 한 채에 노후를 전부 걸지 않고 현금흐름 나오는 주식 비중을 튼튼히 지켰습니다.',
          }),
      },
      {
        id: 'stay_content_no_debt',
        label: '더 큰 집 욕심을 내려놓고 지금 집에서 여유롭게 살기',
        detail: '행복과 건강이 크게 올라갑니다.',
        effect: {
          statsDelta: { happiness: 12, health: 9, literacy: 3 },
          outcomeText: '비교와 욕심을 한 발 비켜서자 빚 없는 여유와 가족의 웃음이 커졌습니다.',
        },
      },
    ],
  },
  {
    id: 'market_pension_default_option',
    category: 'market',
    minAge: 28,
    maxAge: 55,
    priority: 64,
    title: (_state, market) =>
      market.year < 2006
        ? '퇴직 적립금 장기 운용 방식 재선택'
        : '퇴직연금 DC형 운용 비중 재선택',
    description: (_state, market) =>
      market.year < 2006
        ? '오랜만에 퇴직 적립금과 장기 저축 통장을 열어 보니 수년째 낮은 이자 상품에 그대로 묶여 있었습니다.'
        : '오랜만에 퇴직연금 계좌를 열어 보니 수년째 연 2%대 원리금 보장 상품에 그대로 묶여 있었습니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'move_dc_to_tdf_etf',
        label: (_state, market) =>
          market.year < 2000
            ? '장기 적립금 70%를 대형주 분산 수익증권으로 교체하기'
            : market.year < 2006
              ? '장기 적립금 70%를 글로벌 인덱스 펀드와 대형주로 교체하기'
              : market.year < 2016
                ? '퇴직연금 70%를 글로벌 인덱스 펀드와 지수형으로 교체하기'
                : '퇴직연금 70%를 글로벌 지수 ETF와 TDF로 교체하기',
        detail: '잠자던 퇴직금을 강력한 복리 엔진으로 바꿉니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 600,
            minBufferMan: 450,
            statsDelta: { literacy: 10, career: 2, health: -1 },
            addFlags: ['pension_disciplined', 'us_stock_believer'],
            successText: '잠들어 있던 노후 적립금을 성장 자산으로 옮기며 장기 수익 기반을 다졌습니다.',
          }),
      },
      {
        id: 'balanced_dc_50_50',
        label: (_state, market) =>
          market.year < 2000
            ? '예금 50%와 대형 주식형 수익증권 50%로 분산하기'
            : market.year < 2008
              ? '예금 50%와 인덱스 펀드 50%로 절반씩 나누기'
              : '예금 50%와 지수 ETF 50%로 절반씩 나누기',
        detail: '변동성을 줄이면서도 물가를 이깁니다.',
        effect: {
          setAllocation: { cashPct: 35, krStockPct: 15, usStockPct: 45, highRiskPct: 5 },
          pensionDeltaMan: 100,
          statsDelta: { literacy: 5, career: 6, happiness: 3, health: 2 },
          addFlags: ['pension_disciplined'],
          outcomeText: '퇴직금의 성격에 맞춰 안정성과 성장성을 반반으로 설계했습니다.',
        },
      },
      {
        id: 'leave_dc_safe_deposit',
        label: '주택 자금 중도 인출 여지를 두고 확정금리 예금 유지하기',
        detail: '언제든 손실 없이 꺼낼 수 있는 원금 확정 구조를 택합니다.',
        effect: (state, market, ctx) => ({
          ...resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            statsDelta: { happiness: 9, health: 8 },
            addFlags: ['safety_first'],
            calmText: '수익은 작아도 원금이 깨지지 않는 안전판으로 남겨 두었습니다.',
          }),
          pensionDeltaMan: 80,
        }),
      },
    ],
  },
  {
    id: 'market_emergency_cash_crunch',
    category: 'market',
    minAge: 26,
    maxAge: 56,
    priority: 58,
    title: '갑작스러운 목돈 지출과 비상금의 역할',
    description:
      '예상치 못한 자동차 수리비와 가족 경조사비가 한 달에 겹쳐 800만 원이 당장 필요해졌습니다.',
    choices: [
      {
        id: 'pay_from_cash_reserve',
        label: '따로 모아 둔 비상금 통장에서 바로 꺼내 해결하기',
        detail: '주식을 손절하지 않고 위기를 넘깁니다.',
        effect: (state, _market, ctx) => {
          const hasReserve =
            ctx?.forceOutcome === 'success'
              ? true
              : ctx?.forceOutcome === 'failure'
                ? false
                : state.cashMan >= 900;
          return hasReserve
            ? {
                cashDeltaMan: -800,
                statsDelta: { literacy: 5, happiness: 2 },
                outcomeText: '생활비 비상금 덕분에 주식 계좌를 건드리지 않고 급한 목돈을 넘겼습니다.',
              }
            : {
                cashDeltaMan: -800,
                statsDelta: { health: -3, happiness: -5, literacy: 3 },
                outcomeText: '비상금이 얇아 생활비 통장이 바닥났고 부족분은 단기 빚으로 넘어가며 숨통이 좁아졌습니다.',
              };
        },
      },
      {
        id: 'sell_stocks_in_dip',
        label: (state) =>
          state.krStockMan + state.usStockMan + state.highRiskMan > 0
            ? '비상금을 남기고 보유 주식 일부를 매도해 메우기'
            : '비상금을 우선 쓰고 다음 분기 생활비를 줄여 메우기',
        detail: '현금 버퍼를 지키면서 무차입으로 해결합니다.',
        effect: (state, market, ctx) => {
          const fromKr = Math.min(state.krStockMan, 450);
          const fromUs = Math.min(state.usStockMan, Math.max(0, 800 - fromKr));
          const soldStocks = fromKr + fromUs;
          const shortfall = Math.max(0, 800 - soldStocks);
          const goodMarket =
            ctx?.forceOutcome === 'success'
              ? true
              : ctx?.forceOutcome === 'failure'
                ? false
                : market.regime === 'expansion' || market.regime === 'sideways';
          return {
            krStockDeltaMan: -fromKr,
            usStockDeltaMan: -fromUs,
            cashDeltaMan: -shortfall,
            statsDelta: goodMarket
              ? { literacy: 6, happiness: 3, health: 2 }
              : { happiness: -3, literacy: 4, health: 1 },
            outcomeText:
              soldStocks === 0
                ? '보유 주식이 없어 비상금을 먼저 쓰고 다음 분기 생활비를 줄여 빚 없이 메웠습니다.'
                : goodMarket
                  ? '주식 일부를 정리해 빚 없이 지출을 막고 생활 비상금 통장도 지켜냈습니다.'
                  : '하락장에서 주식을 팔아 아쉽지만 비상금 여력과 무차입 원칙은 지켰습니다.',
          };
        },
      },
      {
        id: 'use_credit_line_temp',
        label: (_state, market) =>
          market.year < 1994
            ? '단기 신용대출로 막고 다음 석 달간 아껴 갚기'
            : '마이너스 통장으로 막고 다음 석 달간 아껴 갚기',
        detail: '금리에 따라 단기 이자 부담이 달라집니다.',
        effect: (_state, market, ctx) => {
          const highRate =
            ctx?.forceOutcome === 'failure'
              ? true
              : ctx?.forceOutcome === 'success'
                ? false
                : market.loanRatePct >= 6.5 || market.regime === 'rate_shock';
          return highRate
            ? {
                debtDeltaMan: 920,
                statsDelta: { happiness: -4, health: -2, literacy: 3 },
                outcomeText:
                  market.year < 1994
                    ? '고금리 구간에 단기 신용대출을 써 이자 부담이 생각보다 크게 불어났습니다.'
                    : '고금리 구간에 마이너스 통장을 써 이자 부담이 생각보다 크게 불어났습니다.',
              }
            : {
                debtDeltaMan: 800,
                statsDelta: { literacy: 4, happiness: 2, career: 2 },
                outcomeText:
                  market.year < 1994
                    ? '금리가 낮은 편이라 단기 대출로 급한 불을 끄고 주식 계좌와 비상금을 지켰습니다.'
                    : '금리가 낮은 편이라 마이너스 통장으로 급한 불을 끄고 주식 계좌와 비상금을 지켰습니다.',
              };
        },
      },
    ],
  },
  {
    id: 'market_single_stock_crash',
    category: 'market',
    minAge: 25,
    maxAge: 57,
    priority: 50,
    title: '믿었던 국민 대표주의 실적 쇼크',
    description:
      '오래 들고 있던 국내 대표 개별 종목이 경쟁 격화와 실적 부진으로 1년 새 35% 넘게 하락했습니다.',
    condition: (state) => state.krStockMan >= 1500,
    choices: [
      {
        id: 'check_moat_shift_etf',
        label: (_state, market) =>
          market.year < 2000
            ? '개별 기업 리스크를 인정하고 대형주 여러 종목으로 분산하기'
            : market.year < 2008
              ? '개별 기업 리스크를 인정하고 폭넓은 인덱스 펀드로 분산하기'
              : '개별 기업 리스크를 인정하고 폭넓은 지수 ETF로 분산하기',
        detail: '종목 쏠림 위험을 구조적으로 줄입니다.',
        effect: (state) => {
          const shift = Math.min(state.krStockMan, 900);
          return {
            krStockDeltaMan: shift > 0 ? -shift : 0,
            usStockDeltaMan: shift,
            statsDelta: { literacy: 9, career: 2, happiness: 3, health: 1 },
            outcomeText: '아무리 큰 기업도 시대가 바뀌면 흔들린다는 걸 배우고 지수 분산을 강화했습니다.',
          };
        },
      },
      {
        id: 'hold_cyclical_rebound',
        label: '업황 사이클 저점이라 판단하고 배당 받으며 기다리기',
        detail: '인내심으로 업황 반등을 노립니다.',
        effect: {
          statsDelta: { literacy: 3, happiness: 8, health: 7 },
          addFlags: ['dividend_builder'],
          outcomeText: '소음에 휘둘리지 않고 업황 순환이 돌아오기를 차분히 기다렸습니다.',
        },
      },
      {
        id: 'average_down_heavily',
        label: '실적 저점 통과를 믿고 현금을 투입해 핵심 종목 비중 키우기',
        detail: '반등 시 수익이 크지만 부진이 길어지면 변동성 부담이 높아집니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1200);
          const highRiskPart = Math.round(invest * 0.5);
          const krPart = invest - highRiskPart;
          const winGain = Math.round(invest * 0.55);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_single_stock_crash',
            choiceId: 'average_down_heavily',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.48,
              state,
              market,
              literacyWeight: 0.9,
              regimeBonus: { expansion: 0.08, crash: -0.08 },
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              krStockDeltaMan: krPart,
              highRiskDeltaMan: highRiskPart,
              statsDelta: { literacy: 5, career: 5, happiness: 2, health: -1 },
            },
            success: {
              cashDeltaMan: -invest,
              krStockDeltaMan: krPart,
              highRiskDeltaMan: highRiskPart,
              windfallCashMan: winGain,
              statsDelta: { literacy: 6, career: 6, happiness: 4, health: -1 },
              outcomeText:
                invest > 0
                  ? '바닥 구간에서 모은 물량이 업황 반등과 맞물려 평가손실을 빠르게 만회했습니다.'
                  : '추가 매수할 여윳돈이 부족해 기존 보유 물량으로 반등을 기다렸습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              krStockDeltaMan: Math.round(invest * 0.72),
              statsDelta: { happiness: -3, health: -2, literacy: 5, career: 4 },
              outcomeText:
                invest > 0
                  ? '한 종목 비중이 절반을 넘긴 채 실적 부진이 길어지며 마음고생이 깊어졌습니다.'
                  : '추가 매수할 여윳돈은 없었지만 실적 부진이 길어지며 마음고생이 깊어졌습니다.',
            },
          });
        },
      },
      {
        id: 'curious_competitor_deep_dive',
        label: '경쟁사 실적과 업황 보고서를 직접 비교한 뒤 교체 매수 판단하기',
        detail: '호기심 기질이나 경제 동아리 경험이 있을 때 열리는 산업 비교 분석 선택지입니다.',
        unlockLabel: '호기심 분석',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'curious' || state.flags.includes('econ_club'),
        effect: (state) => {
          const shift = Math.min(state.krStockMan, 900);
          return {
            krStockDeltaMan: shift > 0 ? -shift : 0,
            usStockDeltaMan: shift,
            statsDelta: { literacy: 9, career: 6, happiness: 1 },
            addFlags: ['knowledge_author'],
            outcomeText: '경쟁사 실적과 점유율 변화를 직접 비교한 뒤 종목 교체 기준을 세웠습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'market_property_tax_review',
    category: 'market',
    minAge: 38,
    maxAge: 59,
    priority: 52,
    title: '보유세 고지서와 1주택 절세 점검',
    description:
      '집값이 오르면서 재산세와 보유세 고지서 금액이 예전보다 묵직해졌습니다. 노후 현금흐름을 점검할 시점입니다.',
    condition: (state) => state.housing === 'owner',
    choices: [
      {
        id: 'build_dividend_for_tax',
        label: '보유세와 관리비를 충당할 배당 계좌를 따로 키우기',
        detail: '집을 지키면서 현금흐름 압박을 해소합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 600,
            statsDelta: { literacy: 8, career: 2, happiness: 3 },
            addFlags: ['dividend_builder'],
            successText: '배당금이 세금과 관리비를 충당해 주는 구조를 차근차근 만들었습니다.',
          }),
      },
      {
        id: 'downsize_home_free_cash',
        label: '집 크기를 조금 줄여 차액을 금융자산으로 옮기기',
        detail: '주택 비중을 낮추고 노후 유동성을 확보합니다.',
        effect: {
          sellHome: true,
          buyHome: { priceMultiplier: 0.78, ltvRatio: 0.1 },
          livingCostDeltaMan: -120,
          statsDelta: { literacy: 9, health: 4, happiness: 2 },
          outcomeText: '실용적인 크기로 옮기며 빚을 털고 든든한 금융자산을 추가로 확보했습니다.',
        },
      },
      {
        id: 'pay_from_salary_hold',
        label: '세금을 감수하고 1세대 1주택 장기보유 혜택을 끝까지 지키기',
        detail: '거주 안정성을 최우선합니다.',
        effect: {
          cashDeltaMan: -350,
          statsDelta: { happiness: 8, health: 4, career: 3 },
          outcomeText: '익숙한 동네와 집을 지키며 장기보유 공제 혜택을 차곡차곡 쌓아 갑니다.',
        },
      },
    ],
  },
  {
    id: 'market_55_glidepath_rebalance',
    category: 'market',
    minAge: 53,
    maxAge: 59,
    priority: 70,
    title: '은퇴 5년 전 시퀀스 리스크 방어',
    description:
      '은퇴 직전에 큰 폭락장이 오면 노후 자금이 크게 타격받는다는 글을 읽었습니다. 공격적이던 자산 배분을 조정할지 고민됩니다.',
    choices: [
      {
        id: 'build_three_year_cash_bucket',
        label: '은퇴 후 3년 치 생활비를 안전 예적금으로 따로 떼어 두기',
        detail: '폭락장이 와도 주식을 헐값에 팔지 않는 완벽한 방어막입니다.',
        effect: {
          setAllocation: { cashPct: 30, krStockPct: 20, usStockPct: 45, highRiskPct: 5 },
          statsDelta: { literacy: 8, happiness: 5, health: 2 },
          addFlags: ['pension_disciplined'],
          outcomeText: '현금 버킷을 채워 놓자 어떤 시장이 와도 흔들리지 않을 자신이 생겼습니다.',
        },
      },
      {
        id: 'all_safe_deposit_early',
        label: '마음 편한 게 최고라며 70% 이상 예적금으로 옮기기',
        detail: '원금 안정성을 극대화합니다.',
        effect: {
          setAllocation: { cashPct: 75, krStockPct: 10, usStockPct: 15, highRiskPct: 0 },
          statsDelta: { happiness: 8, health: 7 },
          addFlags: ['safety_first'],
          outcomeText: '변동성에서 완전히 벗어나 편안한 잠자리를 택했습니다.',
        },
      },
      {
        id: 'keep_growth_equity_high',
        label: '수명이 길어졌으니 주식 비중 75%를 끝까지 유지하기',
        detail: '높은 장기 기대수익을 끝까지 추구합니다.',
        effect: {
          setAllocation: { cashPct: 15, krStockPct: 25, usStockPct: 50, highRiskPct: 10 },
          statsDelta: { literacy: 9, career: 4, happiness: 3 },
          outcomeText: '은퇴 후에도 30년 넘게 굴려야 할 돈이라 보고 성장 비중을 유지했습니다.',
        },
      },
      {
        id: 'all_weather_retirement_glide',
        label: '주식 채권 금 현금을 4등분한 사계절 인출 포트폴리오로 전환하기',
        detail: '올웨더 경험이나 금융감각 64 이상일 때 열리는 은퇴 배분 선택지입니다.',
        unlockLabel: '올웨더 은퇴',
        isSpecial: true,
        condition: (state) =>
          state.flags.includes('all_weather_builder') || state.stats.literacy >= 64,
        effect: {
          setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 45, highRiskPct: 0 },
          statsDelta: { literacy: 7, health: 5, happiness: 5 },
          addFlags: ['all_weather_builder'],
          outcomeText: '은퇴 직전 하락장과 인플레이션을 모두 견딜 수 있는 사계절 인출 구조로 갈아탔습니다.',
        },
      },
    ],
  },
  {
    id: 'market_26_first_100m_milestone',
    category: 'market',
    minAge: 24,
    maxAge: 42,
    priority: 74,
    title: '첫 종잣돈 1억 원 돌파의 순간',
    description:
      '통장과 주식 계좌를 모두 합쳐 보니 처음으로 금융자산 1억 원을 넘겼습니다. 이제 복리가 눈에 보이기 시작하는 구간입니다.',
    condition: (state) =>
      state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan >= 10000 &&
      state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan < 35000,
    choices: [
      {
        id: 'celebrate_modest_accelerate',
        label: '별도 소비 없이 글로벌 분산 적립 속도를 그대로 유지하기',
        detail: '1억에서 3억으로 가는 시간을 크게 단축합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 450,
            minBufferMan: 500,
            statsDelta: { career: 5, happiness: 3, literacy: 8 },
            milestoneTag: '첫 금융자산 1억 돌파',
            successText: '첫 1억이 가장 어렵다는 말을 실감하며 여유 현금을 계속 글로벌 지수에 실었습니다.',
          }),
      },
      {
        id: 'buy_dream_car_reward',
        label: '1억 달성 기념으로 출퇴근용 2000만 원대 차량 마련하기',
        detail: '이동 편의와 만족감은 크지만 복리 속도가 잠시 늦춰집니다.',
        effect: {
          cashDeltaMan: -1500,
          livingCostDeltaMan: 120,
          statsDelta: { happiness: 17, health: 6, career: 2, literacy: -1 },
          addFlags: ['impulse_spender'],
          outcomeText: '새 차 핸들을 잡은 기쁨과 출퇴근 여유는 컸지만 유지비와 감가상각 부담도 따라왔습니다.',
        },
      },
      {
        id: 'split_into_home_seed',
        label: (state) =>
          state.housing === 'owner'
            ? '절반은 안전 예금으로 옮겨 주거비와 상환 여력 다지기'
            : '절반은 안전 예금으로 옮겨 내 집 마련 계약금 준비하기',
        detail: '부동산 진입 발판을 안정적으로 마련합니다.',
        effect: {
          setAllocation: { cashPct: 50, krStockPct: 15, usStockPct: 35, highRiskPct: 0 },
          statsDelta: { literacy: 6, happiness: 9, health: 9 },
          milestoneTag: '첫 종잣돈 1억 확보',
          outcomeText: '기회가 왔을 때 바로 움직일 수 있도록 절반을 유동성 높은 현금으로 정리했습니다.',
        },
      },
      {
        id: 'first_100m_all_weather',
        label: '1억을 계기로 주식 채권 금 현금 4분할 올웨더 배분표를 세우기',
        detail: '어느 장세가 와도 흔들리지 않는 사계절 분산 구조를 잡습니다.',
        effect: {
          setAllocation: { cashPct: 30, krStockPct: 20, usStockPct: 45, highRiskPct: 5 },
          statsDelta: { literacy: 10, health: 6, happiness: 5, career: 1 },
          addFlags: ['all_weather_builder'],
          milestoneTag: '1억 올웨더 분산 설계',
          outcomeText: '종잣돈 1억을 기점으로 주식과 채권, 현금, 금 비중을 규칙적으로 관리하기 시작했습니다.',
        },
      },
    ],
  },
  {
    id: 'market_38_5eok_milestone',
    category: 'market',
    minAge: 32,
    maxAge: 56,
    priority: 72,
    title: '순자산 5억 돌파와 자산 배분 재설계',
    description:
      '어느새 순자산이 5억 원을 넘어섰습니다. 이제 하루 2%만 움직여도 한 달 월급 이상이 오르내리는 체급이 되었습니다.',
    condition: (state) => {
      const nw =
        state.cashMan +
        state.krStockMan +
        state.usStockMan +
        state.highRiskMan +
        state.homeValueMan -
        state.mortgageDebtMan -
        state.otherDebtMan;
      return nw >= 50000 && nw < 100000;
    },
    choices: [
      {
        id: 'diversify_four_pillars',
        label: (_state, market) =>
          market.year < 2005
            ? '예금 대형주 글로벌 분산 배당으로 균형 배분 정립하기'
            : '예금 한국주식 미국주식 배당으로 균형 배분 정립하기',
        detail: '커진 덩치를 안정적으로 키우는 자산가의 전략입니다.',
        effect: {
          setAllocation: { cashPct: 20, krStockPct: 25, usStockPct: 50, highRiskPct: 5 },
          statsDelta: { literacy: 9, health: 3, happiness: 4 },
          addFlags: ['all_weather_builder'],
          milestoneTag: '순자산 5억 돌파',
          outcomeText: '월급보다 자산 수익이 더 중요해진 구간에 맞춰 흔들리지 않는 배분을 굳혔습니다.',
        },
      },
      {
        id: 'keep_high_conviction_us',
        label: (_state, market) =>
          market.year < 2005
            ? '국내외 대표 성장주 비중을 70%까지 높여 10억을 앞당기기'
            : market.year < 2017
              ? '미국 대표 지수와 글로벌 기술주 비중을 70%까지 높이기'
              : '미국 지수와 빅테크 비중을 70%까지 높여 10억을 앞당기기',
        detail: '빠른 자산 도약을 노립니다.',
        effect: {
          setAllocation: { cashPct: 10, krStockPct: 15, usStockPct: 70, highRiskPct: 5 },
          statsDelta: { literacy: 9, career: 3, happiness: 3 },
          addFlags: ['us_stock_believer'],
          milestoneTag: '순자산 5억 돌파',
          outcomeText: '성장 엔진의 출력을 유지하며 10억 고지를 향해 속도를 냈습니다.',
        },
      },
      {
        id: 'reduce_risk_enjoy_life',
        label: '리스크를 낮추고 가족과 여유로운 시간을 더 쓰기',
        detail: '행복과 건강을 크게 채웁니다.',
        effect: {
          setAllocation: { cashPct: 40, krStockPct: 20, usStockPct: 40, highRiskPct: 0 },
          statsDelta: { happiness: 12, health: 7 },
          milestoneTag: '순자산 5억 돌파',
          outcomeText: '어느 정도 안전망이 생기니 무리하게 쫓기기보다 일상의 여유가 커졌습니다.',
        },
      },
      {
        id: 'add_rental_income_slice',
        label: '실거주 외에 수익형 임대 비중을 20% 편입해 현금흐름 다각화하기',
        detail: '자가 보유 이력이 있을 때 열리는 임대 자산 확장 선택지입니다.',
        unlockLabel: '임대 다각화',
        isSpecial: true,
        condition: (state) => state.flags.includes('bought_home') || state.housing === 'owner',
        effect: (state) => {
          const pay = Math.min(state.cashMan, 1800);
          return {
            cashDeltaMan: -pay,
            incomeDeltaMan: pay >= 700 ? 520 : 260,
            statsDelta: { literacy: 7, happiness: 6, career: 4 },
            addFlags: ['rental_landlord'],
            milestoneTag: '순자산 5억 임대 현금흐름 확장',
            outcomeText: '자산 5억 구간에서 금융자산과 임대 수익을 나란히 세워 은퇴 현금흐름을 두껍게 했습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'market_general_book_classic',
    category: 'market',
    minAge: 21,
    maxAge: 55,
    priority: 24,
    title: '상반된 두 권의 투자서, 지수 분산파와 집중 분석파',
    description: (_state, market) =>
      market.year < 2000
        ? '주말 서점에서 대형주 분산 투자를 권하는 책과 소수 저평가 기업 집중 투자를 권하는 두 권을 나란히 집어 들었습니다.'
        : '주말 서점에서 저보수 인덱스 분산을 권하는 책과 소수 기업 집중 분석을 권하는 두 권을 나란히 집어 들었습니다.',
    choices: [
      {
        id: 'adopt_low_cost_index',
        label: (_state, market) =>
          market.year < 2000
            ? '시장 평균을 따라가는 대형주 분할 적립으로 시간 아끼기'
            : market.year < 2008
              ? '시장 평균을 따라가는 저보수 인덱스 적립으로 시간 아끼기'
              : '시장 평균을 따라가는 저보수 지수 ETF 적립으로 시간 아끼기',
        detail: '종목 분석 시간을 본업에 돌려주고 수수료를 낮춥니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 300,
            minBufferMan: 450,
            statsDelta: { literacy: 8, career: 2, happiness: 1 },
            addFlags: ['us_stock_believer'],
            successText: '복잡한 차트 대신 단순한 지수 적립으로 바꾸자 수익률도 마음도 편해졌습니다.',
          }),
      },
      {
        id: 'write_investment_diary',
        label: '소수 기업을 깊게 파는 분석 노트를 쓰며 개별주 안목 키우기',
        detail: '시간이 들지만 기업을 읽는 눈과 기준이 쌓입니다.',
        effect: {
          statsDelta: { literacy: 7, career: 5, happiness: 1 },
          addFlags: ['scam_cautious'],
          outcomeText: '내 판단 기록이 쌓이면서 반복하던 실수가 눈에 띄게 줄었습니다.',
        },
      },
      {
        id: 'browse_and_move_on',
        label: '투자 공부보다 체력과 일상이 먼저라 보고 가족과 주말 쉬기',
        detail: '주말 여유와 체력을 먼저 채웁니다.',
        effect: {
          statsDelta: { happiness: 9, health: 8, career: 1 },
          outcomeText: '머리 식히는 주말 오후가 한 주간의 피로를 말끔히 씻어 주었습니다.',
        },
      },
    ],
  },
  {
    id: 'market_general_bank_product_pitch',
    category: 'market',
    minAge: 27,
    maxAge: 58,
    priority: 46,
    title: (_state, market) =>
      market.year < 2003
        ? '주거래 은행의 연 10%대 신탁 상품과 정기예금 비교 제안'
        : '주거래 은행 PB의 연 7%대 지수형 ELS와 특판 예금 제안',
    description: (_state, market) =>
      market.year < 2003
        ? '예금 만기를 갱신하러 은행에 갔더니 담당자가 정기예금보다 제시 수익률이 높은 실적배당 신탁 상품을 비교해 보여 줍니다.'
        : '예금 만기를 갱신하러 은행에 갔더니 담당자가 기초 지수가 절반 아래로 떨어지지 않으면 연 7%를 주는 지수형 ELS를 제안합니다.',
    choices: [
      {
        id: 'refuse_opaque_product',
        label: '손실 조건이 걸려 수익은 낮아도 확정금리 정기예금만 쓰기',
        detail: '이자 기회는 줄어들지만 원금 확정 구조를 지킵니다.',
        effect: {
          statsDelta: { literacy: 7, happiness: 4, health: 2 },
          addFlags: ['scam_dodged', 'scam_cautious'],
          incrementScamsDodged: 1,
          outcomeText: '상방은 막혀 있고 하방은 열린 손익 구조를 따져 본 뒤 확정금리 예금을 유지했습니다.',
        },
      },
      {
        id: 'put_in_plain_etf_deposit',
        label: (_state, market) =>
          market.year < 2000
            ? '판매 수수료를 피해 예금과 대형주로 직접 나누어 굴리기'
            : market.year < 2008
              ? '판매 수수료를 피해 예금과 인덱스 펀드로 직접 나누기'
              : '판매 수수료를 피해 예금과 저보수 지수 ETF로 직접 나누기',
        detail: '직접 관리하는 수고는 들지만 수수료와 중도 해지 제약을 피합니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 400,
            minBufferMan: 500,
            statsDelta: { literacy: 8, career: 1, happiness: 3 },
            successText: '높은 판매 수수료 상품 대신 투명한 직접 운용으로 수익률을 지켰습니다.',
          }),
          incrementScamsDodged: 1,
        }),
      },
      {
        id: 'trust_bank_and_sign',
        label: (_state, market) =>
          market.year < 2003
            ? '제시 수익률과 분산 구조를 보고 창구 신탁 상품에 일부 가입하기'
            : '기초 지수 방어 구간을 보고 연 7%대 상품에 일부 배정받기',
        detail: '평온한 장세면 높은 이자를 받지만 급락장에는 원금 손실 위험이 큽니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1000);
          const winGain = Math.round(invest * 0.45);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_general_bank_product_pitch',
            choiceId: 'trust_bank_and_sign',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.44,
              state,
              market,
              literacyWeight: 0.4,
              regimeBonus: { expansion: 0.14, sideways: 0.1, correction: -0.18, crash: -0.26 },
              minProb: 0.16,
              maxProb: 0.68,
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 5, literacy: 2 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 5, literacy: 2 },
              outcomeText:
                invest > 0
                  ? '기초 자산이 방어 구간을 지켜 조기 상환 고금리 이자를 받았지만 변동성 부담을 실감했습니다.'
                  : '가입할 가용 자금이 부족해 상담만 받고 돌아서며 약관 구조를 익혔습니다.',
            },
            failure: {
              cashDeltaMan: -Math.min(availableLiquid, 1400),
              statsDelta: { happiness: -6, literacy: 4 },
              addFlags: invest > 0 ? ['scam_victim'] : [],
              outcomeText: zeroCashOr(
                invest,
                market.year < 2003
                  ? '편입 자산이 크게 하락하며 원금의 큰 부분을 잃고 나서야 약관을 읽었습니다.'
                  : '기초 지수가 녹인 구간을 건드리며 원금의 큰 부분을 잃고 나서야 약관을 읽었습니다.',
              ),
            },
          });
        },
      },
    ],
  },
  {
    id: 'market_general_auto_rebalance_year',
    category: 'market',
    minAge: 26,
    maxAge: 57,
    priority: 22,
    title: '연초 자산 배분 정기 점검의 날',
    description:
      '새해 첫 주말, 지난 1년간 달라진 예적금 주식 부동산 비중과 대출 잔액을 표로 정리해 보았습니다.',
    choices: [
      {
        id: 'rebalance_global_growth',
        label: '미국 50% 국내 20% 예금 25% 테마 5%로 정렬하기',
        detail: '장기 복리에 최적화된 표준 균형 배분입니다.',
        effect: {
          setAllocation: { cashPct: 25, krStockPct: 20, usStockPct: 50, highRiskPct: 5 },
          statsDelta: { literacy: 6, career: 5, happiness: 2 },
          outcomeText: '흐트러진 비중을 깔끔히 맞추고 올해의 자동이체 금액을 확인했습니다.',
        },
      },
      {
        id: 'rebalance_defensive',
        label: '예적금 55% 주식 45%의 방어적인 배분으로 맞추기',
        detail: '큰 흔들림 없이 안정적으로 굴립니다.',
        effect: {
          setAllocation: { cashPct: 55, krStockPct: 15, usStockPct: 30, highRiskPct: 0 },
          livingCostDeltaMan: -80,
          statsDelta: { literacy: 2, health: 7, happiness: 7 },
          addFlags: ['safety_first'],
          outcomeText: '밤잠을 깨우지 않는 안전한 비중으로 정리하니 일상이 평온합니다.',
        },
      },
      {
        id: 'rebalance_equity_heavy',
        label: '예적금 10% 주식 85% 테마 5%로 복리 출력 높이기',
        detail: '변동성을 감내하며 자산을 빠르게 키웁니다.',
        effect: (state) => {
          const shift = Math.min(state.cashMan, 550);
          const hrPart = Math.round(shift * 0.5);
          const usPart = shift - hrPart;
          return {
            cashDeltaMan: -shift,
            usStockDeltaMan: usPart,
            highRiskDeltaMan: hrPart,
            setAllocation: { cashPct: 10, krStockPct: 25, usStockPct: 60, highRiskPct: 5 },
            statsDelta: { literacy: 7, career: 3, happiness: 1, health: -1 },
            outcomeText:
              shift > 0
                ? '긴 투자 기간을 믿고 여유 현금을 성장 자산으로 옮겨 복리 출력을 높였습니다.'
                : '추가 현금은 부족했지만 올해 자동 배분 목표를 성장 자산 중심으로 높여 잡았습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'market_general_stock_split_boom',
    category: 'market',
    minAge: 25,
    maxAge: 56,
    priority: 26,
    title: '보유 중이던 핵심 기업의 대형 호재 발표',
    description:
      '몇 년 전부터 꾸준히 모아 둔 핵심 기업이 대규모 수주와 실적 서프라이즈를 발표하며 주가가 단숨에 40% 가까이 뛰었습니다.',
    condition: (state) => state.krStockMan + state.usStockMan >= 2500,
    choices: [
      {
        id: 'trim_30_lock_profit',
        label: '30%만 분할 익절해 현금과 지수로 옮기고 나머지는 보유하기',
        detail: '수익 확정과 추가 상승을 모두 잡습니다.',
        effect: (state) => {
          const sellKr = Math.round(state.krStockMan * 0.3);
          const sellUs = Math.round(state.usStockMan * 0.3);
          const soldTotal = sellKr + sellUs;
          const gain = Math.min(320, Math.max(80, Math.round((state.krStockMan + state.usStockMan) * 0.04)));
          return {
            ...(sellKr > 0 ? { krStockDeltaMan: -sellKr } : {}),
            ...(sellUs > 0 ? { usStockDeltaMan: -sellUs } : {}),
            ...(soldTotal > 0 ? { cashDeltaMan: soldTotal } : {}),
            windfallCashMan: gain,
            statsDelta: { literacy: 9, happiness: 3, health: 4 },
            outcomeText: '욕심과 두려움 사이에서 30% 분할 매도 원칙을 지켜 일부 차익을 안전하게 챙겼습니다.',
          };
        },
      },
      {
        id: 'hold_long_term_winner',
        label: '성장 초입이라 판단하고 한 주도 팔지 않고 장기 보유하기',
        detail: '추가 도약과 차익 반납의 갈림길에 섭니다.',
        effect: (state, market, ctx) => {
          const heldStock = state.krStockMan + state.usStockMan;
          const targetBucketField =
            state.usStockMan >= state.krStockMan ? 'usStockDeltaMan' : 'krStockDeltaMan';
          const bucketHolding =
            targetBucketField === 'usStockDeltaMan' ? state.usStockMan : state.krStockMan;
          const upsideGain = Math.min(600, Math.round(heldStock * 0.1));
          const pullbackLoss = Math.min(bucketHolding, Math.min(350, Math.round(heldStock * 0.06)));
          return rollDeterministicOutcome({
            state,
            eventId: 'market_general_stock_split_boom',
            choiceId: 'hold_long_term_winner',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.44,
              state,
              market,
              literacyWeight: 0.8,
              regimeBonus: { expansion: 0.14, crash: -0.1 },
            }),
            ctx,
            preview: {
              statsDelta: { career: 6, literacy: 3, happiness: 2 },
            },
            success: {
              windfallCashMan: upsideGain,
              cashDeltaMan: -upsideGain,
              [targetBucketField]: upsideGain,
              statsDelta: { career: 7, literacy: 4, happiness: 4 },
              outcomeText: '좋은 기업을 일찍 팔지 않고 동행한 끝에 추가 실적 성장까지 누렸습니다.',
            },
            failure: {
              [targetBucketField]: -pullbackLoss,
              statsDelta: { career: 2, literacy: 3, happiness: -3 },
              outcomeText: '단기 호재가 소멸되며 상승분 일부를 반납하고 익절 타이밍의 무게를 배웠습니다.',
            },
          });
        },
      },
      {
        id: 'sell_all_buy_gift',
        label: '전량 매도해 이익을 확정하고 가족 선물 사기',
        detail: '행복감이 크게 올라갑니다.',
        effect: (state) => {
          const fromKr = Math.min(state.krStockMan, 500);
          const fromUs = Math.min(state.usStockMan, Math.max(0, 700 - fromKr));
          return {
            krStockDeltaMan: -fromKr,
            usStockDeltaMan: -fromUs,
            windfallCashMan: fromKr + fromUs + 180,
            statsDelta: { happiness: 10, health: 7 },
            outcomeText: '일부 차익을 현금으로 확정하고 가족과 뜻깊은 저녁을 나눴습니다.',
          };
        },
      },
    ],
  },
  {
    id: 'market_general_gold_commodity',
    category: 'market',
    minAge: 27,
    maxAge: 57,
    priority: 38,
    title: '지정학 불안과 금값 사상 최고치',
    description:
      '전 세계 지정학 갈등이 커지며 금값이 연일 최고치를 경신합니다. 안전자산 비중을 늘릴지 고민됩니다.',
    choices: [
      {
        id: 'add_small_gold_hedge',
        label: (_state, market) =>
          market.year < 2014
            ? '금통장과 실물 골드바로 10% 정도만 안전자산 편입하기'
            : 'KRX 금현물 계좌로 10% 정도만 비과세 헤지 편입하기',
        detail: '세금 혜택과 포트폴리오 방어력을 함께 챙깁니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            statsDelta: { literacy: 5, happiness: 6, health: 5 },
            calmText: '주식과 반대로 움직이는 안전자산을 일부 더해 계좌 흔들림을 줄였습니다.',
          }),
      },
      {
        id: 'stay_productive_equities',
        label: '이자 없는 금 대신 현금을 버는 기업 주식을 계속 모으기',
        detail: '생산적 자산 중심 철학을 유지합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 500,
            statsDelta: { literacy: 9, career: 2, happiness: 1 },
            successText: '장기적으로는 이익을 내는 기업이 인플레이션을 이긴다는 기준을 지켰습니다.',
          }),
      },
      {
        id: 'chase_gold_silver_high',
        label: '불안한 마음에 현금 일부를 원자재와 금에 공격적으로 담기',
        detail: '위기가 길어지면 수익이 나지만 진정되면 고점에 물립니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1000);
          const winGain = Math.round(invest * 0.55);
          const failLoss = Math.round(invest * 0.5);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_general_gold_commodity',
            choiceId: 'chase_gold_silver_high',
            successProb: market.regime === 'crash' || market.inflationPct >= 4.0 ? 0.48 : 0.28,
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 6, career: 5, literacy: 2 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 6, career: 5, literacy: 3 },
              outcomeText:
                invest > 0
                  ? '지정학 불안이 이어지며 원자재 헤지가 쏠쏠한 방어 수익을 안겨 주었습니다.'
                  : '추가 매수할 여윳돈이 부족해 원자재 시세 흐름만 살펴봤습니다.',
            },
            failure: {
              cashDeltaMan: -failLoss,
              statsDelta: { happiness: -2, literacy: 1 },
              outcomeText: zeroCashOr(
                invest,
                '공포가 잠잠해지자 고점에 산 원자재가 오래 제자리걸음을 했습니다.',
              ),
            },
          });
        },
      },
    ],
  },
  {
    id: 'market_general_real_estate_auction',
    category: 'market',
    minAge: 32,
    maxAge: 55,
    priority: 30,
    title: '부동산 경매 스터디와 소액 투자 제안',
    description:
      '지인이 주말마다 법원 경매 임장을 다니자며 함께 공부해 보자고 제안했습니다.',
    choices: [
      {
        id: 'study_auction_basics',
        label: '권리분석과 시세 파악만 공부해 실거주 안목을 키우기',
        detail: '금융과 부동산 감각이 동시에 올라갑니다.',
        effect: {
          cashDeltaMan: -120,
          statsDelta: { literacy: 8, career: 4, health: -1 },
          addFlags: ['scam_cautious'],
          outcomeText: '등기부등본과 권리관계를 스스로 읽게 되며 부동산 사기를 피할 눈이 생겼습니다.',
        },
      },
      {
        id: 'focus_liquid_stocks_only',
        label: '발품과 명도 스트레스를 피해 주식 계좌에 집중하기',
        detail: '시간 효율성과 건강을 지킵니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 450,
            minBufferMan: 500,
            statsDelta: { health: 6, happiness: 6, literacy: 4 },
            successText: '임장 다닐 시간에 본업과 체력을 챙기며 깔끔한 금융자산 투자에 집중했습니다.',
          }),
      },
      {
        id: 'joint_bid_small_commercial',
        label: '지인과 공동 명의로 소형 상가 경매에 참여하기',
        detail: '공실 리스크와 공동 투자 갈등 위험이 있습니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1100);
          const winGain = Math.round(invest * 1.05);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_general_real_estate_auction',
            choiceId: 'joint_bid_small_commercial',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.34,
              state,
              market,
              literacyWeight: 1.0,
              creditWeight: 0.5,
              minProb: 0.2,
              maxProb: 0.64,
            }),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { literacy: 6, career: 5, happiness: 3 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { literacy: 6, career: 6, happiness: 3 },
              outcomeText:
                invest > 0
                  ? '꼼꼼한 권리분석 덕분에 시세보다 싸게 낙찰받아 쏠쏠한 차익을 냈습니다.'
                  : '보증금 여력이 부족해 입찰 대신 경매 현장만 참관하며 안목을 키웠습니다.',
            },
            failure: {
              cashDeltaMan: -Math.min(availableLiquid, 1400),
              statsDelta: { happiness: -5, health: -3, literacy: 4 },
              outcomeText: zeroCashOr(
                invest,
                '임차인이 안 구해져 공실 관리비와 이자만 나가며 공동 투자 교훈을 배웠습니다.',
              ),
            },
          });
        },
      },
    ],
  },
  {
    id: 'market_general_high_birth_complacency',
    category: 'market',
    minAge: 28,
    maxAge: 48,
    priority: 62,
    title: '여유로운 출발선과 생활비 기준의 갈림길',
    description:
      '부모님 지원 덕분에 또래보다 여유 있게 출발했지만, 최근 몇 년간 수익률 점검도 미루고 고급 소비만 늘어나고 있습니다.',
    condition: (state) =>
      state.profile.birthTier === 'top5' || state.profile.birthTier === 'upper',
    choices: [
      {
        id: 'steward_discipline_reset',
        label: '출발선에 기대지 않고 직접 자산 배분과 지출 한도 세우기',
        detail: '높은 출발선을 끝까지 지키는 관리자의 길입니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 700,
            minBufferMan: 800,
            statsDelta: { literacy: 9, career: 3, happiness: 1 },
            successText: '물려받은 여유를 당연하게 여기지 않고 지출 한도와 분산 원칙을 세웠습니다.',
          }),
          livingCostDeltaMan: -300,
        }),
      },
      {
        id: 'chase_private_club_deal',
        label: '동문 네트워크가 소개한 비상장 사모 지분에 참여해 보기',
        detail: '인맥과 높은 수익을 노리지만 원금 손실 위험도 큽니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1600);
          const winGain = Math.round(invest * 1.1);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_general_high_birth_complacency',
            choiceId: 'chase_private_club_deal',
            successProb: 0.26 + (state.stats.literacy >= 76 ? 0.1 : 0),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { career: 7, happiness: 4, literacy: 2 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { career: 9, happiness: 6, literacy: 3 },
              outcomeText:
                invest > 0
                  ? '까다롭게 계약서를 확인한 덕분에 사모 투자에서 예상 밖의 수익을 돌려받았습니다.'
                  : '당장 맡길 가용 현금이 부족해 계약서만 검토하며 구조를 익혔습니다.',
            },
            failure: {
              cashDeltaMan: -Math.min(availableLiquid, 4200),
              livingCostDeltaMan: 350,
              statsDelta: { literacy: -4, happiness: -6 },
              addFlags: invest > 0 ? ['high_birth_slipped', 'scam_victim'] : ['high_birth_slipped'],
              outcomeText: zeroCashOr(
                invest,
                '남의 말만 믿고 검증 없이 맡긴 자금이 반토막 나며 뼈아픈 경고를 받았습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'enjoy_lifestyle_drift',
        label: '주거와 모임 수준을 높여 인맥과 현재 삶의 만족 넓히기',
        detail: '만족감과 네트워크는 넓어지지만 저축 여력이 서서히 줄어듭니다.',
        effect: {
          cashDeltaMan: -950,
          livingCostDeltaMan: 200,
          statsDelta: { happiness: 11, health: 5, career: 2, literacy: -1 },
          addFlags: ['impulse_spender', 'high_birth_slipped'],
          outcomeText: '화려한 일상은 즐거웠지만 자산은 매년 조금씩 뒷걸음질 치기 시작했습니다.',
        },
      },
    ],
  },
  {
    id: 'market_general_bottom_comeback_grit',
    category: 'market',
    minAge: 28,
    maxAge: 50,
    priority: 64,
    title: '흙수저 출발선을 넘어서기 시작한 복리 구간',
    description:
      '지원 하나 없이 맨손으로 시작했지만, 10년 넘게 아끼고 공부하며 모은 계좌가 이제 스스로 한 달 월급만큼 수익을 내기 시작했습니다.',
    condition: (state) =>
      (state.profile.birthTier === 'lower' || state.profile.birthTier === 'bottom10') &&
      state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan >= 16000,
    choices: [
      {
        id: 'keep_compounding_quietly',
        label: '소비 수준을 그대로 유지하며 복리 눈덩이를 끝까지 키우기',
        detail: '하위 20% 대역전 히든 결말을 향한 결정적 발걸음입니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 600,
            minBufferMan: 500,
            statsDelta: { literacy: 10, career: 2, happiness: 2 },
            milestoneTag: '자수성가 복리 가속',
            successText: '출발선이 달라도 꾸준한 저축과 복리는 배신하지 않는다는 걸 몸으로 증명했습니다.',
          }),
      },
      {
        id: 'help_parents_and_balance',
        label: '고생하신 부모님께 용돈을 챙겨 드리고 내 투자도 이어가기',
        detail: '마음의 보람과 자산 성장을 함께 챙깁니다.',
        effect: (state) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const gift = Math.min(availableLiquid, 250);
          const invest = Math.min(Math.max(0, availableLiquid - gift), 400);
          return {
            cashDeltaMan: -(gift + invest),
            usStockDeltaMan: invest,
            statsDelta: { happiness: 12, health: 9, literacy: 2 },
            outcomeText: '부모님께 넉넉히 효도하면서도 남은 여유자금으로 계좌 적립을 이어갔습니다.',
          };
        },
      },
      {
        id: 'buy_first_home_proud',
        label: (state) =>
          state.housing === 'owner'
            ? state.mortgageDebtMan + state.otherDebtMan > 0
              ? '보유 주택 대출을 줄이고 주거 기반 더 다지기'
              : '주거 기반과 비상금 여유를 더 탄탄히 다지기'
            : '남들보다 늦었지만 내 이름으로 첫 집 계약하기',
        detail: '오랜 꿈이던 내 집 마련을 이룹니다.',
        effect: (state, market, ctx) => {
          const homePrice = getRegionalHomePriceMan(state.currentRegion, market.year) * 0.94;
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const canAfford =
            state.housing !== 'owner' &&
            state.career !== 'student' &&
            liquid >= Math.round(homePrice * 0.34) &&
            state.annualIncomeMan >= Math.round(homePrice * 0.045);
          if (canAfford) {
            return {
              buyHome: { priceMultiplier: 0.94, ltvRatio: 0.5 },
              statsDelta: { career: 7, happiness: 5, literacy: 3 },
              addFlags: ['bought_home'],
              milestoneTag: '자수성가 첫 내 집',
              outcomeText: '단칸방에서 시작해 내 힘으로 등기를 쥔 날, 오래 참아 온 감정이 밀려왔습니다.',
            };
          }
          if (state.housing === 'owner') {
            return resolveDebtRepayEffect({
              state,
              market,
              ctx,
              maxRepayMan: 1200,
              statsDelta: { career: 7, happiness: 4, health: 4, literacy: 3 },
              successText: '보유 주택의 대출을 현금으로 줄이며 자수성가 기반을 더 탄탄하게 다졌습니다.',
            });
          }
          return resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            statsDelta: { career: 7, happiness: 4, health: 3, literacy: 3 },
            calmText: '무리한 대출을 피하고 청약 저축과 종잣돈을 더 쌓아 안정적인 내 집 마련 시기를 준비했습니다.',
          });
        },
      },
    ],
  },
  {
    id: 'market_general_bond_yield_curve',
    category: 'market',
    minAge: 30,
    maxAge: 58,
    priority: 24,
    title: '채권 금리와 예금 만기 재예치',
    description:
      '만기가 돌아온 예적금 목돈을 어떻게 굴릴지 결정해야 합니다. 증시 변동성이 신경 쓰이는 해입니다.',
    choices: [
      {
        id: 'ladder_deposits_etf',
        label: (_state, market) =>
          market.year < 2000
            ? '절반은 1년 정기예금, 절반은 대형주 분산 계좌로 나누기'
            : market.year < 2008
              ? '절반은 1년 정기예금, 절반은 글로벌 인덱스 펀드로 나누기'
              : '절반은 1년 정기예금, 절반은 글로벌 지수 ETF로 나누기',
        detail: '안정성과 성장성을 조화롭게 섞습니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 500,
            statsDelta: { career: 7, literacy: 4, happiness: 3 },
            successText: '만기를 쪼개 예치하고 여유 현금을 성장 자산에 섞으니 시장 변동에도 느긋해졌습니다.',
          }),
      },
      {
        id: 'keep_all_safe_deposit',
        label: '마음 편하게 전액 1금융권 정기예금에 재예치하기',
        detail: '안전지향 성향이 유지됩니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
            statsDelta: { happiness: 8, health: 7 },
            addFlags: ['safety_first'],
            calmText: '원금이 줄지 않는다는 확실함 덕분에 마음이 편안했습니다.',
          }),
      },
      {
        id: 'buy_long_bond_etf',
        label: (_state, market) =>
          market.year < 2000
            ? '금리 인하를 기대하며 장기 국공채와 채권 저축에 비중을 싣기'
            : market.year < 2008
              ? '금리 인하를 기대하며 장기 국채와 채권형 펀드에 비중을 싣기'
              : '금리 인하를 기대하며 장기 국채 ETF에 비중을 싣기',
        detail: '금리 수준에 따라 채권 성과가 크게 갈립니다.',
        effect: (_state, market, ctx) => {
          const highYieldEntry =
            ctx?.forceOutcome === 'success'
              ? true
              : ctx?.forceOutcome === 'failure'
                ? false
                : market.loanRatePct >= 5.5 || market.regime === 'rate_shock';
          return highYieldEntry
            ? {
                statsDelta: { literacy: 11, career: 1, happiness: 4 },
                setAllocation: { cashPct: 40, krStockPct: 15, usStockPct: 40, highRiskPct: 5 },
                outcomeText: '고금리 구간에서 장기 채권 비중을 늘려 방어력과 금리 인하 여지를 함께 챙겼습니다.',
              }
            : {
                cashDeltaMan: -180,
                statsDelta: { literacy: 9, career: 1, happiness: -1 },
                outcomeText: '금리가 낮은 구간에 장기 채권을 담았다가 금리 반등으로 평가손실을 겪었습니다.',
              };
        },
      },
    ],
  },
  {
    id: 'market_general_esg_sector_hype',
    category: 'market',
    minAge: 23,
    maxAge: 56,
    priority: 25,
    title: (_state, market) =>
      market.year < 2000
        ? '차세대 신산업 테마 수익증권 출시 러시'
        : market.year < 2008
          ? '차세대 신산업 테마 펀드 출시 러시'
          : '차세대 신산업 테마 ETF 출시 러시',
    description: (_state, market) =>
      market.year < 2000
        ? '투자신탁사와 증권사들이 앞다퉈 유망 신산업 수익증권을 내놓고 대대적으로 광고합니다. 수수료가 일반 우량주 계좌보다 훨씬 비쌉니다.'
        : market.year < 2008
          ? '자산운용사와 증권사들이 앞다퉈 새로운 유망 테마 펀드를 내놓고 대대적으로 광고합니다. 보수가 일반 인덱스 펀드보다 세 배 비쌉니다.'
          : '자산운용사들이 앞다퉈 새로운 혁신 테마 ETF를 내놓고 대대적으로 광고합니다. 보수가 일반 지수 ETF보다 세 배 비쌉니다.',
    choices: [
      {
        id: 'prefer_broad_low_fee',
        label: (_state, market) =>
          market.year < 2000
            ? '신규 유망 상품 대신 보수 낮은 시장 대표 대형주 고르기'
            : market.year < 2008
              ? '신규 테마 펀드 대신 보수 낮은 시장 대표 인덱스 펀드 고르기'
              : '신규 테마 ETF 대신 보수 0.05%대 시장 대표 지수 고르기',
        detail: '장기 수수료 누수를 막는 정석입니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 450,
            minBufferMan: 450,
            statsDelta: { literacy: 10, happiness: 2, health: 3 },
            successText: '유행 테마는 정점에 상품이 나온다는 경험칙을 기억하며 대표 지수를 지켰습니다.',
          }),
      },
      {
        id: 'small_satellite_10pct',
        label: '핵심 지수 90%를 두고 10%만 관심 산업에 담아 보기',
        detail: '핵심 위성 전략으로 재미와 안정을 모두 잡습니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 350,
            minBufferMan: 450,
            statsDelta: { career: 7, happiness: 7, literacy: 2 },
            successText: '핵심 자산을 흔들지 않는 선에서 산업 공부 재미도 함께 챙겼습니다.',
          }),
      },
      {
        id: 'all_in_theme_ad',
        label: (_state, market) =>
          market.year < 2000
            ? '초기 성장 산업에 베팅해 신규 수익증권에 크게 담기'
            : market.year < 2008
              ? '초기 성장 산업에 베팅해 신규 테마 펀드에 크게 담기'
              : '초기 성장 산업에 베팅해 신규 테마 ETF에 크게 담기',
        detail: '고점 상장 리스크를 떠안습니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 800);
          const winGain = Math.round(invest * 0.65);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_general_esg_sector_hype',
            choiceId: 'all_in_theme_ad',
            successProb: market.regime === 'expansion' ? 0.42 : 0.26,
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { happiness: 4, career: 3, literacy: 1 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { happiness: 6, career: 4, literacy: 2 },
              outcomeText:
                invest > 0
                  ? '초기 테마 랠리를 운 좋게 타고 들어가 높은 보수를 상쇄하는 수익을 냈습니다.'
                  : '투입할 여윳돈이 부족해 광고 상품 대신 시장 흐름만 지켜봤습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: Math.round(invest * 0.6),
              statsDelta: { literacy: 2, happiness: -4 },
              outcomeText: zeroCashOr(
                invest,
                '광고가 한창일 때 들어가 몇 년간 높은 보수만 내며 고생했습니다.',
              ),
            },
          });
        },
      },
    ],
  },
  {
    id: 'market_general_cashflow_audit',
    category: 'market',
    minAge: 35,
    maxAge: 58,
    priority: 24,
    title: '매달 나가는 가족 보장성 보험과 대출 조건 재점검',
    description:
      '매달 통장에서 빠져나가는 보험료와 대출 이자, 펀드 보수 내역을 오랜만에 한데 모아 보았습니다. 보장을 줄여 투자 여력을 늘릴지 고민됩니다.',
    choices: [
      {
        id: 'cut_overpriced_insurance',
        label: '만기 환급과 중복 특약을 줄여 고정비를 낮추고 투자로 돌리기',
        detail: '보장 범위는 줄어들지만 매달 남는 현금흐름이 커집니다.',
        effect: {
          livingCostDeltaMan: -240,
          statsDelta: { literacy: 8, happiness: 3, health: 0 },
          outcomeText: '중복 특약과 고보수 상품을 정리하자 매년 남는 저축 여력이 눈에 띄게 늘었습니다.',
        },
      },
      {
        id: 'call_bank_rate_cut',
        label: (state, market) =>
          state.mortgageDebtMan + state.otherDebtMan > 0
            ? market.year < 2003
              ? '보험은 두고 은행 창구에서 대출 금리 조정부터 상담하기'
              : '보험은 두고 금리인하요구권을 신청해 대출 이자 낮추기'
            : market.year < 1998
              ? '보험은 두고 은행 거래 우대 조건과 예금 금리부터 챙기기'
              : '보험은 두고 주거래 우대 조건과 신용 점수를 점검하기',
        detail: '기존 보장을 유지하면서 이자 비용을 줄여 봅니다.',
        effect: (state, market, ctx) => {
          const hasDebt =
            ctx?.forceOutcome === 'success'
              ? true
              : ctx?.forceOutcome === 'failure'
                ? false
                : state.mortgageDebtMan + state.otherDebtMan >= 1500;
          return hasDebt
            ? {
                livingCostDeltaMan: -180,
                statsDelta: { literacy: 5, career: 4, happiness: 3 },
                outcomeText: '신용도와 소득 자료를 제출해 대출 금리를 낮추고 연간 이자 지출을 줄였습니다.',
              }
            : {
                statsDelta: { literacy: 4, career: 3, happiness: 2 },
                outcomeText:
                  market.year < 1998
                    ? '대출 잔액이 적어 금리 인하 대상은 아니었지만 은행 거래 신용을 점검했습니다.'
                    : '대출 잔액이 적어 금리 인하 대상은 아니었지만 신용 점수 관리법을 점검했습니다.',
              };
        },
      },
      {
        id: 'postpone_next_year',
        label: '재가입이 까다로운 건강 보장을 생각해 기존 계약을 그대로 지키기',
        detail: '고정비는 그대로지만 예기치 못한 병원비 방어망을 유지합니다.',
        effect: {
          statsDelta: { happiness: 6, health: 6 },
          outcomeText: '편안한 주말을 보냈지만 매달 조금씩 새는 비용이 계속 남았습니다.',
        },
      },
    ],
  },
  {
    id: 'market_58_last_allocation_check',
    category: 'market',
    minAge: 55,
    maxAge: 59,
    priority: 55,
    title: '60세 은퇴를 앞둔 마지막 포트폴리오 점검',
    description:
      '곧 60세 은퇴 시점이 다가옵니다. 지금까지 쌓아 온 금융자산과 부동산을 어떤 모습으로 마무리할지 결정합니다.',
    choices: [
      {
        id: 'balanced_dividend_finish',
        label: '배당과 연금, 현금을 고르게 맞춰 노후 현금흐름 완성하기',
        detail: '안정적인 은퇴 인출 구조를 완성합니다.',
        effect: {
          pensionDeltaMan: 160,
          setAllocation: { cashPct: 30, krStockPct: 20, usStockPct: 45, highRiskPct: 5 },
          statsDelta: { career: 7, literacy: 5, happiness: 5, health: 4 },
          addFlags: ['dividend_builder', 'pension_disciplined'],
          outcomeText: '매달 들어올 연금과 배당 표를 그려 보니 60세 이후가 든든하게 보입니다.',
        },
      },
      {
        id: 'debt_zero_priority',
        label: (state) =>
          state.mortgageDebtMan + state.otherDebtMan > 0
            ? '남은 자잘한 부채를 모두 털어내고 빚 0원으로 은퇴하기'
            : '현금 비상금과 생활비 방어막을 두껍게 다지며 은퇴하기',
        detail: '가벼운 마음으로 인생 2막에 들어섭니다.',
        effect: (state) => {
          const totalDebt = state.mortgageDebtMan + state.otherDebtMan;
          const pay = Math.min(Math.max(0, state.cashMan), totalDebt);
          const cleared = totalDebt - pay <= 100;
          return {
            cashDeltaMan: -pay,
            debtDeltaMan: -pay,
            statsDelta: { happiness: 10, health: 8, literacy: 2 },
            addFlags: totalDebt > 0 && cleared ? ['paid_off_mortgage'] : [],
            outcomeText:
              totalDebt === 0
                ? '빚 없이 은퇴를 앞두고 비상금과 생활비 방어막을 마지막으로 점검하니 마음이 가볍습니다.'
                : cleared
                  ? '은퇴 전날 빚을 정리하고 나니 어깨 위의 짐이 완전히 내려앉았습니다.'
                  : pay > 0
                    ? '가용 현금을 모아 남은 빚의 상당 부분을 덜어내자 은퇴 후 이자 부담이 한결 가벼워졌습니다.'
                    : '당장 갚을 여윳돈은 부족했지만 은퇴 뒤 남은 부채를 줄여 나갈 상환 계획을 세웠습니다.',
          };
        },
      },
      {
        id: 'stay_us_equity_legacy',
        label: '10대부터 믿어 온 글로벌 주식 비중을 끝까지 지키기',
        detail: '장기 주주의 신념을 60세까지 완주합니다.',
        effect: {
          setAllocation: { cashPct: 15, krStockPct: 20, usStockPct: 60, highRiskPct: 5 },
          statsDelta: { literacy: 11, career: 2, happiness: 2 },
          addFlags: ['us_stock_believer'],
          outcomeText: '평생 함께한 글로벌 우량 기업들과 함께 은퇴의 문을 통과합니다.',
        },
      },
    ],
  },
  {
    id: 'market_general_stock_transfer_40s',
    category: 'market',
    minAge: 40,
    maxAge: 52,
    minYear: 2005,
    priority: 46,
    title: (state, market) => {
      const prefix =
        state.age > 50 ? '쉰 넘어' : state.age === 50 ? '쉰에' : state.age === 40 ? '마흔에' : '마흔 넘겨';
      return market.year < 2012
        ? `${prefix} 처음 열어 본 해외 주식 펀드 계좌`
        : `${prefix} 처음 열어 본 미국주식 계좌`;
    },
    description:
      '그동안 예적금과 국내 계좌만 써 왔는데, 노후 자산을 지키려면 글로벌 분산이 필요하다는 이야기를 듣고 고민에 빠졌습니다.',
    condition: (state) => state.usStockMan < 2000,
    choices: [
      {
        id: 'start_us_dca_40s',
        label: (_state, market) =>
          market.year < 2012
            ? '지금이라도 매달 미국 S&P 500 인덱스 펀드 적립 시작하기'
            : '지금이라도 매달 미국 S&P 500 지수 적립을 시작하기',
        detail: '중년 대기만성 자산 전환의 시작입니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 400,
            minBufferMan: 250,
            statsDelta: { literacy: 10, career: 2, happiness: 3 },
            addFlags: ['late_awakening', 'us_stock_believer'],
            successText: '늦었다고 망설이지 않고 시작한 글로벌 분산이 노후 계좌의 든든한 축이 되었습니다.',
          }),
          setAllocation: { cashPct: 25, krStockPct: 20, usStockPct: 50, highRiskPct: 5 },
        }),
      },
      {
        id: 'focus_kr_dividend_pension',
        label: (_state, market) =>
          market.year < 2012
            ? '해외 대신 국내 배당주와 연금저축에 집중하기'
            : '해외 대신 국내 배당 ETF와 연금저축에 집중하기',
        detail: '익숙한 원화 배당으로 노후를 채웁니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 350,
            minBufferMan: 250,
            pensionDeltaMan: 60,
            statsDelta: { career: 7, literacy: 6, happiness: 4, health: 2 },
            addFlags: ['dividend_builder', 'pension_disciplined'],
            successText: '내가 이해하는 국내 배당과 절세 연금으로 차분히 기반을 다졌습니다.',
          }),
      },
      {
        id: 'stay_deposit_only',
        label: '환율과 증시 등락 대신 확정금리 예적금 중심을 유지하기',
        detail: '성장 속도는 느려도 흔들림 없는 심리적 안정을 택합니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            setAllocation: { cashPct: 75, krStockPct: 15, usStockPct: 10, highRiskPct: 0 },
            statsDelta: { happiness: 5, health: 4, literacy: 1 },
            addFlags: ['safety_first'],
            calmText: '마음이 불안한 투자는 하지 않는다는 원칙으로 예적금을 지켰습니다.',
          }),
      },
    ],
  },
  {
    id: 'market_general_home_rent_vs_buy_30s',
    category: 'market',
    minAge: 28,
    maxAge: 42,
    priority: 44,
    title: '전세 만기와 주거 전략 재정비',
    description:
      '2년 전세 계약 만기가 돌아왔습니다. 보증금을 올려 줄지, 월세로 전환해 투자금을 뺄지, 매수를 노릴지 정해야 합니다.',
    condition: (state) => state.housing !== 'owner',
    choices: [
      {
        id: 'jeonse_stable_2yr',
        label: (_state, market) =>
          market.year < 1998
            ? '전세 보증금을 유지하며 주거비를 아끼고 주식에 적립하기'
            : '저금리 전세 대출을 활용해 주거비를 아끼고 주식에 적립하기',
        detail: '주거비 효율을 극대화합니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 400,
            minBufferMan: 500,
            statsDelta: { career: 6, literacy: 4, happiness: 3, health: 5 },
            addFlags: ['jeonse_tenant'],
            successText: '낮은 주거비 구조를 유지하며 여유 현금을 꾸준히 금융자산으로 옮겼습니다.',
          }),
          livingCostDeltaMan: -180,
          setHousing: 'jeonse',
        }),
      },
      {
        id: 'buy_modest_home',
        label: '이사 걱정을 끝내기 위해 대출을 끼고 소형 주택 매수하기',
        detail: '내 집 한 채의 안정을 얻습니다.',
        effect: (state, market) => {
          const homePrice = getRegionalHomePriceMan(state.currentRegion, market.year) * 0.85;
          const liquid =
            state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
          const canAfford =
            state.career !== 'student' &&
            state.housing !== 'owner' &&
            liquid >= Math.round(homePrice * 0.34) &&
            state.annualIncomeMan >= Math.round(homePrice * 0.048);
          return canAfford
            ? {
                buyHome: { priceMultiplier: 0.85, ltvRatio: 0.5 },
                statsDelta: { happiness: 11, health: 3, career: -1, literacy: 1 },
                addFlags: ['bought_home'],
                milestoneTag: '첫 자가 주택 매수',
                outcomeText: '2년마다 집주인 눈치 보던 삶에서 벗어나 안정적인 보금자리를 얻었습니다.',
              }
            : {
                setHousing: 'jeonse',
                statsDelta: { happiness: 5, health: 3, literacy: 3 },
                addFlags: ['jeonse_tenant'],
                outcomeText: '무리한 대출 대신 안정적인 전세를 유지하며 내 집 마련 종잣돈을 더 모으기로 했습니다.',
              };
        },
      },
      {
        id: 'monthly_rent_free_seed',
        label: '보증금을 빼서 월세로 옮기고 목돈을 투자 계좌로 돌리기',
        detail: '유동성과 공격적 주식 복리를 택합니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 800,
            minBufferMan: 450,
            statsDelta: { literacy: 12, career: 2, happiness: -2, health: -1 },
            addFlags: ['no_home_stock_focus'],
            successText: '주거비 구조를 월세로 바꾸고 여유 현금을 글로벌 주식 시장으로 옮겼습니다.',
          }),
          setHousing: 'monthly_rent',
        }),
      },
    ],
  },
  {
    id: 'market_general_family_business_invest',
    category: 'market',
    minAge: 30,
    maxAge: 54,
    priority: 24,
    title: (_state, market) =>
      market.year < 1985 ? '친척의 개인 점포 동업 제안' : '친척의 프랜차이즈 매장 동업 제안',
    description:
      '가까운 친척이 목 좋은 자리에 가게를 연다며 절반 지분으로 동업 투자하자고 부탁합니다.',
    choices: [
      {
        id: 'refuse_family_joint',
        label: '가족 간 동업은 관계가 상하기 쉬워 정중히 거절하기',
        detail: '자산과 가족 관계를 모두 지킵니다.',
        effect: {
          statsDelta: { literacy: 8, happiness: -1 },
          addFlags: ['scam_cautious'],
          outcomeText: '돈거래 대신 개업 날 화환과 응원으로 마음을 전하며 관계를 지켰습니다.',
        },
      },
      {
        id: 'check_numbers_small_help',
        label: '임대차 계약서와 손익분기점을 같이 봐 주고 소액만 응원하기',
        detail: '실무 감각으로 친척의 리스크까지 줄여 줍니다.',
        effect: {
          cashDeltaMan: -300,
          statsDelta: { literacy: 6, career: 2, happiness: 6 },
          outcomeText: '무리한 권리금을 막아 주어 친척이 고마워했고 관계도 돈독해졌습니다.',
        },
      },
      {
        id: 'invest_half_trust',
        label: '친척 사업에 목돈 지분 투자로 함께 참여하기',
        detail: '가게가 흔들리면 돈과 관계를 함께 잃을 위험이 큽니다.',
        effect: (state, market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1300);
          const winGain = Math.round(invest * 1.05);
          return rollDeterministicOutcome({
            state,
            eventId: 'market_general_family_business_invest',
            choiceId: 'invest_half_trust',
            successProb: 0.3 + (state.stats.literacy >= 72 ? 0.12 : 0),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { career: 5, happiness: 6, literacy: 2 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { career: 6, happiness: 6, literacy: 3 },
              outcomeText:
                invest > 0
                  ? '상권 분석이 맞아떨어져 매장이 자리 잡으며 투자금 외 배당까지 나눠 받았습니다.'
                  : '당장 출자할 현금이 부족해 지분 참여 대신 개업 준비만 거들며 관계를 지켰습니다.',
            },
            failure: {
              cashDeltaMan: -Math.min(availableLiquid, 2800),
              statsDelta: { happiness: -7, health: -3, literacy: 4 },
              outcomeText: zeroCashOr(
                invest,
                market.year < 2015
                  ? '임대료와 인건비 부담으로 적자가 쌓이며 돈도 명절 분위기도 무거워졌습니다.'
                  : '배달 수수료와 인건비 부담으로 적자가 쌓이며 돈도 명절 분위기도 무거워졌습니다.',
              ),
            },
          });
        },
      },
    ],
  },
  {
    id: 'market_general_kr_value_up',
    category: 'market',
    minAge: 28,
    maxAge: 58,
    priority: 25,
    title: '국내 저평가 배당주 재평가 흐름',
    description:
      '자사주 소각과 배당 확대를 발표하는 국내 금융주와 지주사들이 시장의 관심을 받기 시작합니다.',
    choices: [
      {
        id: 'add_kr_dividend_etf',
        label: '주주환원율이 높아지는 국내 배당주에 비중 20% 배정하기',
        detail: '원화 현금흐름과 저평가 매력을 챙깁니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 450,
            minBufferMan: 400,
            statsDelta: { career: 7, literacy: 5, happiness: 3 },
            addFlags: ['dividend_builder'],
            successText: '꾸준히 배당이 늘어나는 국내 우량주에서 든든한 현금흐름이 나오기 시작했습니다.',
          }),
      },
      {
        id: 'keep_global_cap_weight',
        label: '시가총액 비중대로 글로벌 미국 지수 중심 유지하기',
        detail: '세계 시장 평균 수익률을 따릅니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 450,
            statsDelta: { literacy: 11, career: 1, happiness: 1 },
            addFlags: ['us_stock_believer'],
            successText: '특정 국가에 쏠리지 않고 글로벌 기준 비중을 차분히 유지했습니다.',
          }),
      },
      {
        id: 'stay_cash_observe',
        label: '정책 변화가 숫자로 확인될 때까지 현금을 들고 관망하기',
        detail: '신중함을 지킵니다.',
        effect: (state, market, ctx) =>
          resolveSafeDefenseEffect({
            state,
            market,
            ctx,
            statsDelta: { literacy: 1, happiness: 9, health: 8 },
            calmText: '섣불리 움직이지 않고 실적과 배당 공시를 차분히 지켜봤습니다.',
          }),
      },
    ],
  },
  {
    id: 'market_general_estate_gift_plan',
    category: 'market',
    minAge: 46,
    maxAge: 59,
    priority: 44,
    title: '자녀 교육 계좌와 10년 증여 한도 활용',
    description:
      '자녀가 성인이 되었을 때 작은 종잣돈을 쥐여 주기 위해 미성년자 비과세 증여 한도를 활용해 볼지 고민됩니다.',
    condition: (state) => state.flags.includes('has_child') && state.cashMan + state.usStockMan >= 8000,
    choices: [
      {
        id: 'open_child_index_account',
        label: '비과세 증여 한도 활용해 800만 원 자녀 계좌 열기',
        detail: '좋은 금융 습관을 다음 세대에 물려줍니다.',
        effect: {
          cashDeltaMan: -800,
          statsDelta: { happiness: 10, literacy: 6, career: 3 },
          outcomeText: '아이와 함께 기업 이야기를 나누며 돈과 복리를 가르치는 소중한 계기가 되었습니다.',
        },
      },
      {
        id: 'prioritize_own_retirement',
        label: '자녀 증여보다 내 은퇴 자금 확보를 먼저 챙기기',
        detail: '부모의 경제 자립이 자녀에게 최고의 선물입니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 400,
            statsDelta: { literacy: 11, career: 5, happiness: 3, health: 2 },
            successText: '내 노후를 스스로 책임지는 것이 자녀의 미래를 돕는 길이라 정하고 적립을 이어갔습니다.',
          }),
      },
      {
        id: 'buy_education_insurance',
        label: '원금 보장되는 어린이 저축 상품에 매달 소액 넣기',
        detail: '소박하고 안전하게 준비합니다.',
        effect: {
          cashDeltaMan: -350,
          statsDelta: { happiness: 6, health: 6, literacy: 2 },
          outcomeText: '부담 없는 금액으로 꾸준히 아이의 첫 출발 자금을 모아 갑니다.',
        },
      },
    ],
  },
  {
    id: 'market_general_crypto_etf_era',
    category: 'market',
    minAge: 22,
    maxAge: 56,
    priority: 26,
    title: '제도권 디지털 자산과 대체투자 논의',
    description:
      '디지털 자산이 제도권 포트폴리오의 소액 대안으로 거론되며 주변에서도 3%에서 5% 편입을 논의합니다.',
    condition: (_state, market) => market.year >= 2024,
    choices: [
      {
        id: 'tiny_3pct_alt_slice',
        label: '전체 자산의 5% 이내만 규칙적으로 편입하고 리밸런싱하기',
        detail: '위험을 제한하면서 새로운 자산군에 대응합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'highRiskMan',
            amountMan: 350,
            minBufferMan: 550,
            statsDelta: { literacy: 9, career: 4, happiness: 3, health: -1 },
            successText: '감당할 수 있는 작은 비중만 정해 두니 변동성이 오히려 리밸런싱 기회가 되었습니다.',
          }),
      },
      {
        id: 'zero_alt_pure_stocks',
        label: '현금흐름이 없는 자산은 제외하고 주식과 예금만 보유하기',
        detail: '단순하고 명확한 기준을 지킵니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 400,
            minBufferMan: 550,
            statsDelta: { literacy: 5, health: 4, happiness: 4 },
            successText: '내가 이해하고 평가할 수 있는 자산에만 투자하는 원칙을 지켰습니다.',
          }),
      },
      {
        id: 'heavy_30pct_alt_bet',
        label: '기관 자금 유입 초입이라 보고 대체자산 비중을 30%로 늘리기',
        detail: '초과수익 기대와 높은 변동성을 함께 짊어집니다.',
        effect: (state) => {
          const shift = Math.min(state.cashMan, 900);
          return {
            cashDeltaMan: -shift,
            highRiskDeltaMan: shift,
            setAllocation: { cashPct: 10, krStockPct: 15, usStockPct: 40, highRiskPct: 35 },
            statsDelta: { career: 4, health: -2, happiness: 5 },
            outcomeText: '계좌 등락 폭이 커지며 매일 아침 시세를 먼저 확인하게 되었습니다.',
          };
        },
      },
    ],
  },
];
