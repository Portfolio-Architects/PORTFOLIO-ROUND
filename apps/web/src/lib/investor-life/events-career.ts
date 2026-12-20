import {
  computeCalibratedSuccessProb,
  resolveContextualInvestEffect,
  resolveDebtRepayEffect,
  rollDeterministicOutcome,
  zeroCashOr,
} from './choice-helpers.js';
import {
  formatDecadeSubBand,
  formatKoreanNativeAgeBand,
  formatKoreanYoungAge,
} from './era-context.js';
import { deriveLifeStatusProfile } from './status-axes.js';
import { deriveLifeCast, withParticle } from './story-immersion.js';
import type { LifeEventDefinition } from './types.js';

export const CAREER_EVENTS: readonly LifeEventDefinition[] = [
  {
    id: 'career_20_early_vocational_job',
    category: 'career',
    minAge: 20,
    maxAge: 21,
    priority: 96,
    title: (state) => `${formatKoreanYoungAge(state.age)} 첫 현장 취업 제안`,
    description: (_state, market) =>
      market.year < 2010
        ? '실업계고에서 익힌 실무 기술 덕분에 또래들이 대학에 다닐 때 정직원 채용 제안을 받았습니다.'
        : '특성화고에서 익힌 실무 기술 덕분에 또래들이 대학에 다닐 때 정직원 채용 제안을 받았습니다.',
    condition: (state) =>
      state.career === 'student' && state.flags.includes('vocational_early_start'),
    choices: [
      {
        id: 'take_early_job_sme',
        label: (_state, market) =>
          market.year < 1998
            ? '중견 제조 전자 현장직으로 바로 입사하기'
            : '중견 제조 IT 현장직으로 바로 입사하기',
        detail: '이른 나이에 월급과 저축이 시작됩니다.',
        effect: (state) => ({
          setCareer: 'sme_office',
          setCareerTitle: '실무 기술직 사원',
          incomeDeltaMan: 3100,
          windfallCashMan: 600,
          statsDelta: { career: 6, literacy: 7, health: 1, happiness: 2 },
          milestoneTag: `${formatKoreanYoungAge(state.age)} 조기 취업`,
          outcomeText: '남들보다 4년 먼저 월급을 받으며 종잣돈을 모으기 시작했습니다.',
        }),
      },
      {
        id: 'work_and_night_uni',
        label: '입사 후 야간 대학에서 학위까지 병행하기',
        detail: '체력은 들지만 경력과 학위를 모두 챙깁니다.',
        effect: {
          setCareer: 'tech_it',
          setCareerTitle: '주경야독 엔지니어',
          cashDeltaMan: -200,
          incomeDeltaMan: 3000,
          statsDelta: { career: 12, literacy: 6, health: -3, happiness: -1 },
          milestoneTag: '취업과 야간대학 병행',
          outcomeText: '낮에는 일하고 밤에는 공부하며 빠른 승진 기반을 만들었습니다.',
        },
      },
      {
        id: 'prepare_public_corp',
        label: '고졸 채용 전형으로 공기업 시험에 도전하기',
        detail: '안정적인 연금과 균형 잡힌 근무 환경을 노립니다.',
        effect: {
          setCareer: 'public_servant',
          setCareerTitle: '공기업 신입사원',
          incomeDeltaMan: 2950,
          statsDelta: { career: 6, literacy: 5, happiness: 6, health: 5 },
          addFlags: ['public_track'],
          milestoneTag: '공기업 입사',
          outcomeText: '안정적인 공기업에 합격해 이른 나이부터 탄탄한 커리어를 열었습니다.',
        },
      },
    ],
  },
  {
    id: 'career_21_campus_or_intern',
    category: 'career',
    minAge: 20,
    maxAge: 22,
    priority: 72,
    title: (state) => `${formatKoreanYoungAge(state.age)} 대학 방학의 선택`,
    description:
      '동기들이 토익 학원, 인턴십, 장기 배낭여행으로 갈라집니다. 취업을 앞둔 방학을 어떻게 쓸지 정해야 합니다.',
    condition: (state) => state.career === 'student',
    choices: [
      {
        id: 'paid_internship',
        label: '유급 인턴으로 실무 경력과 급여 챙기기',
        detail: '첫 직장 초봉과 합격률이 올라갑니다.',
        effect: {
          windfallCashMan: 260,
          statsDelta: { career: 11, literacy: 5, happiness: 2, health: 0 },
          outcomeText: '현업 프로젝트를 경험하며 이력서에 쓸 강력한 한 줄을 얻었습니다.',
        },
      },
      {
        id: 'prepare_license_exam',
        label: '공무원이나 전문직 자격증 1차 공부 시작하기',
        detail: '안정형 혹은 고소득 전문직 루트를 엽니다.',
        effect: {
          cashDeltaMan: -100,
          statsDelta: { career: 9, literacy: 10, health: 0, happiness: 1 },
          outcomeText: '도서관에 자리를 잡고 장기전 자격 시험 준비에 들어갔습니다.',
        },
      },
      {
        id: 'working_holiday_travel',
        label: '해외 워킹홀리데이로 낯선 도시에서 시야와 자립심 기르기',
        detail: '행복감과 자립심이 자라지만 초기 항공료와 적응 부담이 듭니다.',
        effect: {
          cashDeltaMan: -150,
          statsDelta: { happiness: 8, health: 3, career: 1 },
          outcomeText: '낯선 나라에서 직접 생활비를 벌며 세상 보는 눈이 훨씬 넓어졌습니다.',
        },
      },
      {
        id: 'student_startup_club',
        label: (_state, market) =>
          market.year < 2010
            ? '창업 동아리에서 소규모 수익 프로젝트 직접 돌려 보기'
            : '창업 동아리에서 학생 스타트업 프로젝트 직접 돌려 보기',
        detail: '실제 고객과 매출을 만드는 사업 감각을 일찍 익힙니다.',
        effect: {
          windfallCashMan: 160,
          statsDelta: { career: 9, literacy: 6, happiness: 5, health: -2 },
          addFlags: ['side_hustler'],
          outcomeText: '동료들과 작은 서비스를 직접 팔아 보며 수익 구조와 영업 감각을 몸으로 배웠습니다.',
        },
      },
    ],
  },
  {
    id: 'career_23_first_job_branch',
    category: 'career',
    minAge: 22,
    maxAge: 25,
    priority: 99,
    title: '첫 직장 입사와 커리어 출발선',
    description:
      '수많은 이력서와 면접 끝에 사회 초년생으로 첫발을 내딛습니다. 그동안 쌓아 온 역량과 기질에 따라 열리는 문이 다릅니다.',
    condition: (state) => state.career === 'student',
    choices: [
      {
        id: 'join_sme_office',
        label: '중소 중견기업에 입사해 빠르게 실무 익히기',
        detail: '어느 상황에서나 열려 있는 현실적인 첫 출발입니다.',
        effect: (state) => ({
          setCareer: 'sme_office',
          setCareerTitle: '중견기업 사원',
          incomeDeltaMan: 3350 + Math.round(state.stats.career * 11),
          setHousing: state.housing === 'parents' ? 'parents' : 'monthly_rent',
          statsDelta: { career: 7, literacy: 8, happiness: 5 },
          milestoneTag: '첫 직장 입사',
          outcomeText: '중견기업에서 다양한 업무를 직접 맡으며 사회생활의 기본기를 다졌습니다.',
        }),
      },
      {
        id: 'join_public_servant',
        label: '공무원 공기업 합격해 안정적인 연금 트랙 타기',
        detail: '초봉은 소박하지만 고용 안정과 퇴직 후 연금이 강점입니다.',
        effect: {
          setCareer: 'public_servant',
          setCareerTitle: '공무원 공기업 직원',
          incomeDeltaMan: 3400,
          statsDelta: { career: 5, health: 6, happiness: 5 },
          addFlags: ['public_track'],
          milestoneTag: '공직 입문',
          outcomeText: '안정적인 급여와 퇴근 후 시간을 확보하며 장기 투자와 일상을 설계합니다.',
        },
      },
      {
        id: 'join_tech_it',
        label: (_state, market) =>
          market.year < 1998
            ? '전자 통신 소프트웨어 직군으로 합류하기'
            : 'IT 개발 기획 직군으로 합류하기',
        detail: '연봉 상승폭과 이직 기회가 크지만 변화 속도가 빠릅니다.',
        effect: (state, market) => ({
          setCareer: 'tech_it',
          setCareerTitle: market.year < 1998 ? '전자 소프트웨어 사원' : 'IT 개발 기획자',
          incomeDeltaMan: 3800 + Math.round(state.stats.career * 14),
          statsDelta: { career: 11, literacy: 5, health: -2 },
          milestoneTag: market.year < 1998 ? '전자 통신 커리어 시작' : 'IT 커리어 시작',
          outcomeText:
            market.year < 1998
              ? '빠르게 성장하는 전자 정보통신 업계에 합류해 높은 성장 기회를 얻었습니다.'
              : '빠르게 성장하는 IT 업계에 합류해 높은 초봉과 스톡옵션 기회를 얻었습니다.',
        }),
      },
      {
        id: 'join_conglomerate_high',
        label: '국내 대기업 공채 최종 합격 입사하기',
        detail: '유년기부터 쌓은 소득 역량 58 이상 또는 상위권 대학 해금 선택지입니다.',
        unlockLabel: '소득역량 해금',
        isSpecial: true,
        condition: (state) => state.stats.career >= 58 || state.flags.includes('top_university'),
        effect: (state) => ({
          setCareer: 'conglomerate',
          setCareerTitle: '대기업 공채 사원',
          incomeDeltaMan: 4220 + Math.round(state.stats.career * 14),
          statsDelta: { career: 11, literacy: 3, happiness: 5, health: -4 },
          milestoneTag: '대기업 공채 입사',
          outcomeText: '치열한 경쟁률을 뚫고 대기업에 입사해 탄탄한 초봉과 복지를 확보했습니다.',
        }),
      },
      {
        id: 'join_professional_high',
        label: '전문직 자격 합격 후 수습 커리어 시작하기',
        detail: '소득 역량 54 이상과 금융감각 48 이상 충족 시 해금됩니다.',
        unlockLabel: '전문직 해금',
        isSpecial: true,
        condition: (state) => state.stats.career >= 54 && state.stats.literacy >= 48,
        effect: {
          setCareer: 'professional',
          setCareerTitle: '전문직 수습',
          incomeDeltaMan: 5100,
          statsDelta: { career: 12, literacy: 6, health: -7, happiness: -1 },
          milestoneTag: '전문직 커리어 진입',
          outcomeText: '긴 수험 기간을 통과해 높은 전문성과 소득 천장을 가진 길에 올랐습니다.',
        },
      },
    ],
  },
  {
    id: 'career_24_regional_vs_seoul_job',
    category: 'career',
    minAge: 24,
    maxAge: 29,
    priority: 86,
    title: '서울 본사 이직 제안과 고향 잔류 사이',
    description:
      '서울 소재 회사에서 연봉을 25% 올려 주겠다며 이직을 제안했습니다. 올라가면 월세가 크게 늘고, 남으면 생활비가 적습니다.',
    condition: (state) =>
      state.career !== 'student' &&
      (state.currentRegion === 'regional_metro' || state.currentRegion === 'rural_town'),
    choices: [
      {
        id: 'move_to_seoul_career',
        label: '연봉과 커리어 천장을 보고 서울로 상경하기',
        detail: '거주지가 서울로 바뀌며 소득 성장 속도가 빨라집니다.',
        effect: {
          setRegion: 'seoul_other',
          setHousing: 'monthly_rent',
          incomeMultiplier: 1.24,
          cashDeltaMan: -400,
          statsDelta: { career: 10, health: -3, happiness: 2 },
          addFlags: ['moved_to_seoul'],
          removeFlags: ['stayed_hometown'],
          milestoneTag: '경력직 서울 상경',
          outcomeText: '짐을 싸서 서울로 올라왔습니다. 주거비는 무겁지만 연봉과 기회 폭이 달라졌습니다.',
        },
      },
      {
        id: 'stay_hometown_high_savings',
        label: '고향에 남아 아낀 주거비를 전부 투자하기',
        detail: '낮은 생활비와 복리로 승부하는 전략입니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 500,
            statsDelta: { happiness: 7, health: 5, literacy: 4 },
            addFlags: ['stayed_hometown'],
            successText: '서울 월세로 나갈 돈을 아껴 여유 현금을 장기 주식 계좌로 옮겼습니다.',
          }),
          incomeDeltaMan: 200,
        }),
      },
      {
        id: 'negotiate_remote_hybrid',
        label: '현재 회사에 이직 오퍼를 보여 주고 연봉 인상 협상하기',
        detail: '이주 비용 없이 연봉만 올립니다.',
        effect: {
          incomeMultiplier: 1.12,
          statsDelta: { career: 7, happiness: 5, health: 2, literacy: 1 },
          addFlags: ['stayed_hometown'],
          outcomeText: '외부 제안을 지렛대로 삼아 고향에 남으면서도 연봉을 끌어올렸습니다.',
        },
      },
      {
        id: 'remote_global_freelance',
        label: (_state, market) =>
          market.year < 2005
            ? '회사를 나와 지역 기반 독립 번역과 외주 전문가로 시작하기'
            : '지방에 거주하며 서울과 해외 원격 외주 프리랜서로 전환하기',
        detail: '낮은 주거비와 독립적인 일 방식을 함께 노립니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '독립 원격 프리랜서',
          incomeDeltaMan: 220,
          statsDelta: { happiness: 7, health: 4, career: 5 },
          addFlags: ['freelance_veteran', 'global_nomad_track'],
          milestoneTag: '지역 기반 독립 프리랜서 전환',
          outcomeText: '출퇴근에 묶이지 않고 지방에서 외주 프로젝트를 수주하며 자유로운 일터를 열었습니다.',
        },
      },
    ],
  },
  {
    id: 'career_25_first_bonus',
    category: 'career',
    minAge: 24,
    maxAge: 28,
    priority: 65,
    title: '첫 성과급이 통장에 찍힌 날',
    description:
      '입사 후 처음으로 세후 수백만 원의 성과급이 들어왔습니다. 동기들은 명품 지갑이나 해외여행 이야기를 꺼냅니다.',
    condition: (state) => state.career !== 'student',
    choices: [
      {
        id: 'bonus_invest_80',
        label: '80%는 주식 계좌에 넣고 20%만 나를 위해 쓰기',
        detail: '보상과 복리의 균형을 잡습니다.',
        effect: {
          windfallCashMan: 340,
          usStockDeltaMan: 200,
          krStockDeltaMan: 100,
          statsDelta: { literacy: 11, happiness: 4 },
          outcomeText: '작은 선물을 즐기면서도 성과급 대부분을 복리 엔진에 태웠습니다.',
        },
      },
      {
        id: 'bonus_pay_debt',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '학자금이나 신용대출 원금부터 갚기'
            : '성과급 전액을 비상금 통장에 묶어 두기',
        detail: '부채 이자 부담을 빠르게 줄입니다.',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 400,
            windfallCashMan: 340,
            statsDelta: { literacy: 6, health: 3, happiness: 4 },
            successText: '성과급으로 가장 비싼 이자부터 줄여 매달 남는 현금을 키웠습니다.',
            noDebtText: '갚을 대출이 없어 성과급을 그대로 비상금 통장에 쌓아 두었습니다.',
          }),
      },
      {
        id: 'bonus_luxury_trip',
        label: '해외여행과 갖고 싶던 물건에 성과급 쓰기',
        detail: '행복은 크게 오르지만 종잣돈은 제자리입니다.',
        effect: {
          cashDeltaMan: -100,
          statsDelta: { happiness: 10, literacy: -3 },
          outcomeText: '아낌없이 즐겼지만 연말에 동기들과 자산 차이가 벌어지기 시작했습니다.',
        },
      },
      {
        id: 'bonus_self_invest_cert',
        label: '성과급을 직무 교육과 어학에 투자해 연봉 올리기',
        detail: '당장 금융자산 대신 미래 근로소득 성장에 투자합니다.',
        effect: {
          windfallCashMan: 340,
          cashDeltaMan: -240,
          incomeDeltaMan: 150,
          statsDelta: { career: 7, literacy: 3, happiness: 1 },
          outcomeText: '성과급으로 전문 교육과 어학 실력을 끌어올리며 이듬해 연봉 협상에서 주도권을 잡았습니다.',
        },
      },
    ],
  },
  {
    id: 'career_27_salary_negotiation',
    category: 'career',
    minAge: 26,
    maxAge: 32,
    priority: 72,
    title: '연봉 협상 테이블 앞의 10분',
    description:
      '올해 맡은 프로젝트 성과가 좋았습니다. 회사에서 제시한 인상률은 물가 상승률 수준입니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.career !== 'public_servant' &&
      state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'present_metrics',
        label: '매출 기여도와 성과 지표를 정리해 추가 인상 요구하기',
        detail: '근거 있는 협상으로 연봉 계단을 올립니다.',
        effect: (state) => ({
          incomeMultiplier: state.stats.career >= 60 ? 1.12 : 1.07,
          statsDelta: { career: 7, literacy: 4, happiness: 2 },
          outcomeText: '구체적인 숫자로 설득해 기본 제시안보다 훨씬 높은 인상률을 받아냈습니다.',
        }),
      },
      {
        id: 'accept_quietly',
        label: '분위기를 생각해 제시안에 서명하고 퇴근 후 개인 투자에 집중하기',
        detail: '갈등 없이 체력과 개인 공부 시간을 지킵니다.',
        effect: {
          incomeMultiplier: 1.02,
          statsDelta: { happiness: 6, health: 6, literacy: 5 },
          outcomeText: '불필요한 갈등을 피하고 아낀 에너지로 저녁 시간과 투자 공부를 챙겼습니다.',
        },
      },
      {
        id: 'prepare_job_hop',
        label: '제시안은 받고 곧바로 이직 포트폴리오 정리하기',
        detail: '더 큰 연봉 점프를 준비합니다.',
        effect: {
          incomeMultiplier: 1.07,
          statsDelta: { career: 9, literacy: 2, happiness: 1, health: -1 },
          addFlags: ['job_hopper'],
          outcomeText: '내 시장 가치를 직접 확인해 보기 위해 이력서를 최신화했습니다.',
        },
      },
      {
        id: 'competitive_double_digit_ask',
        label: '동종 업계 연봉 데이터를 근거로 두 자릿수 인상에 승부 걸기',
        detail: '승부욕 기질이거나 소득 역량 64 이상일 때 열리는 공격적 연봉 협상 선택지입니다.',
        unlockLabel: '승부욕 협상',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'competitive' || state.stats.career >= 64,
        effect: (state, _market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_27_salary_negotiation',
            choiceId: 'competitive_double_digit_ask',
            successProb: 0.56 + (state.stats.career >= 62 ? 0.14 : 0),
            ctx,
            preview: {
              incomeMultiplier: 1.18,
              statsDelta: { career: 9, happiness: 5 },
            },
            success: {
              incomeMultiplier: 1.24,
              windfallCashMan: 500,
              statsDelta: { career: 11, happiness: 7 },
              outcomeText: '객관적인 시장 연봉표로 끝까지 밀어붙여 두 자릿수 인상과 특별 성과급까지 관철했습니다.',
            },
            failure: {
              incomeMultiplier: 1.05,
              statsDelta: { career: 5, happiness: -2, literacy: 3 },
              outcomeText: '요구한 인상 폭은 꺾였지만 협상 테이블에서 존재감을 확실히 각인시켰습니다.',
            },
          }),
      },
      {
        id: 'network_referral_offer',
        label: '평소 신뢰를 쌓은 업계 지인 추천을 받아 새 자리 조건 타진하기',
        detail: '관계 축이 탄탄할 때 열리는 지인 추천 선택지입니다.',
        unlockLabel: '인맥 추천',
        isSpecial: true,
        condition: (state) => deriveLifeStatusProfile(state).ties >= 62,
        effect: {
          incomeMultiplier: 1.15,
          windfallCashMan: 260,
          statsDelta: { career: 8, happiness: 5, health: 1 },
          addFlags: ['job_hopper'],
          rippleLabel: '쌓아 둔 지인 추천으로 연봉과 팀 분위기를 함께 끌어올림',
          milestoneTag: '인맥 추천 이직',
          outcomeText:
            '평소 신뢰를 쌓아 둔 지인의 추천으로 면접을 치러 적응 부담을 줄이면서 연봉을 올렸습니다.',
        },
      },
    ],
  },
  {
    id: 'career_28_side_hustle',
    category: 'career',
    minAge: 25,
    maxAge: 38,
    priority: 66,
    title: '퇴근 후 월급 외 파이프라인 실험',
    description: (_state, market) =>
      market.year < 2010
        ? '주변에서 퇴근 후 과외나 번역, 야간 학원 강의, 주말 현장 부업으로 월 50만 원에서 200만 원씩 부수입을 만든다는 이야기가 들립니다.'
        : market.year < 2016
          ? '주변에서 블로그와 오픈마켓 판매, 실무 강의, 주말 아르바이트로 월 50만 원에서 200만 원씩 부수입을 만든다는 이야기가 들립니다.'
          : '주변에서 블로그, 전자책, 스마트스토어, 주말 배달 등으로 월 50만 원에서 200만 원씩 부수입을 만든다는 이야기가 들립니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'build_knowledge_side',
        label: (_state, market) =>
          market.year < 2010
            ? '퇴근 후 과외와 번역, 실무 강의 부업 시작하기'
            : '내 업무 지식을 정리해 글과 강의 부업 시작하기',
        detail: '체력은 쓰지만 본업과 시너지가 나는 부수입이 생깁니다.',
        effect: (state, market, ctx) => {
          const ready =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.stats.career >= 52 && state.stats.health >= 45);
          return ready
            ? {
                incomeDeltaMan: 500,
                statsDelta: { career: 8, literacy: 5, health: -4 },
                addFlags: ['side_hustler'],
                outcomeText:
                  market.year < 2010
                    ? '퇴근 후 두 시간씩 쌓은 강의와 번역이 매달 꾸준한 부수입을 만들기 시작했습니다.'
                    : '퇴근 후 두 시간씩 쌓은 콘텐츠가 매달 꾸준한 부수입을 만들기 시작했습니다.',
              }
            : {
                incomeDeltaMan: 150,
                statsDelta: { career: 2, health: -7, happiness: -3 },
                addFlags: ['side_hustler'],
                outcomeText: '체력과 전문성이 충분치 않은 상태로 투잡을 시작해 피로만 크게 쌓였습니다.',
              };
        },
      },
      {
        id: 'weekend_delivery_cash',
        label: '주말 단기 부업으로 빠르게 종잣돈 보태기',
        detail: '즉시 현금이 쌓이지만 체력 소모가 큽니다.',
        effect: {
          windfallCashMan: 1000,
          statsDelta: { career: 7, literacy: 4, health: -2, happiness: 3 },
          addFlags: ['side_hustler'],
          outcomeText: '땀 흘려 번 현금으로 비상금을 보탰지만 휴식 부족으로 피로가 묵직합니다.',
        },
      },
      {
        id: 'focus_main_job_rest',
        label: '부업 대신 본업 역량과 수면 시간 지키기',
        detail: '장기전 체력과 본업 집중력을 지킵니다.',
        effect: {
          incomeDeltaMan: 120,
          statsDelta: { career: 2, health: 5, happiness: 4 },
          outcomeText: '본업 연봉 상승과 건강이 가장 확실한 파이프라인이라 판단했습니다.',
        },
      },
      {
        id: 'write_paid_research_book',
        label: '업계 분석 칼럼 기고와 책 집필로 지식 자산 쌓기',
        detail: '당장 수입은 작지만 장기적인 강연과 저술 기반을 엽니다.',
        effect: {
          incomeDeltaMan: 220,
          statsDelta: { literacy: 7, career: 4, health: -3 },
          addFlags: ['knowledge_author', 'side_hustler'],
          outcomeText: '실무에서 겪은 산업 구조를 글로 정리하자 기고와 특강 요청이 하나둘 들어오기 시작했습니다.',
        },
      },
      {
        id: 'resell_commerce_pro',
        label: (_state, market) =>
          market.year < 2010
            ? '거래 경험을 살려 도소매 위탁 부업 운영하기'
            : '거래 경험을 살려 온라인 커머스 부업 운영하기',
        detail: '유년기 거래 경험 또는 호기심 기질에 금융감각 50 이상일 때 해금됩니다.',
        unlockLabel: '거래 경험 해금',
        isSpecial: true,
        condition: (state) =>
          state.flags.includes('resell_hustler') ||
          (state.profile.trait === 'curious' && state.stats.literacy >= 50),
        effect: (_state, market) => ({
          incomeDeltaMan: 800,
          windfallCashMan: 440,
          statsDelta: { career: 10, literacy: 8, health: -2 },
          addFlags: ['side_hustler'],
          outcomeText:
            market.year < 2010
              ? '어릴 때 익힌 시세 감각과 거래 노하우가 살아나 탄탄한 부수입이 열렸습니다.'
              : '어릴 때 익힌 시세 감각과 소싱 노하우가 살아나 탄탄한 부수입이 열렸습니다.',
        }),
      },
    ],
  },
  {
    id: 'career_29_headhunter_scout',
    category: 'career',
    minAge: 27,
    maxAge: 42,
    priority: 76,
    title: '헤드헌터의 연봉 30% 인상 스카우트',
    description: (_state, market) =>
      market.year < 2000
        ? '업계 경쟁사나 급성장 중인 신설 기업에서 핵심 포지션으로 와 달라며 파격적인 연봉을 제안했습니다.'
        : market.year < 2012
          ? '업계 경쟁사나 성장 중인 벤처기업에서 핵심 포지션으로 와 달라며 파격적인 연봉을 제안했습니다.'
          : '업계 경쟁사나 성장 중인 스타트업에서 핵심 포지션으로 와 달라며 파격적인 연봉을 제안했습니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'accept_big_jump',
        label: '과감히 이직해 연봉 체급을 한 단계 올리기',
        detail: '초기 적응 피로는 크지만 연봉 곡선이 가팔라집니다.',
        effect: (state, market, ctx) => {
          const smoothJump =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' &&
              state.stats.career >= 50 &&
              market.regime !== 'crash');
          return smoothJump
            ? {
                incomeMultiplier: 1.25,
                windfallCashMan: 420,
                statsDelta: { career: 12, literacy: 4, health: -2, happiness: 4 },
                addFlags: ['job_hopper'],
                milestoneTag: '연봉 점프 이직',
                outcomeText: '익숙한 곳을 떠난 결단이 연봉과 경력 가치를 크게 끌어올렸습니다.',
              }
            : {
                incomeMultiplier: 1.12,
                statsDelta: { career: 7, health: -4, happiness: -1 },
                addFlags: ['job_hopper'],
                outcomeText: '역량이 덜 채워졌거나 업황이 얼어붙은 시기에 옮겨 적응과 실적 압박이 컸습니다.',
              };
        },
      },
      {
        id: 'take_startup_stock_option',
        label: (_state, market) =>
          market.year < 1998
            ? '현금 연봉은 조금 낮추고 신설 회사 지분 참여 조건 받기'
            : '현금 연봉은 조금 낮추고 스톡옵션 비중을 크게 받기',
        detail: '높은 리스크를 감수하고 큰 보상을 노립니다.',
        effect: (state, market, ctx) => {
          const title =
            market.year < 1998
              ? '신설 기업 핵심 멤버'
              : market.year < 2012
                ? '벤처기업 핵심 멤버'
                : '스타트업 핵심 멤버';
          const prob =
            0.38 +
            (state.stats.career >= 65 ? 0.14 : 0) +
            (market.regime === 'expansion' ? 0.12 : market.regime === 'crash' ? -0.14 : 0);
          return rollDeterministicOutcome({
            state,
            eventId: 'career_29_headhunter_scout',
            choiceId: 'take_startup_stock_option',
            successProb: prob,
            ctx,
            preview: {
              setCareer: 'tech_it',
              setCareerTitle: title,
              incomeMultiplier: 1.11,
              windfallCashMan: 2400,
              cashDeltaMan: -2400,
              highRiskDeltaMan: 2400,
              statsDelta: { career: 10, literacy: 6, health: -3, happiness: 3 },
              addFlags: ['job_hopper'],
            },
            success: {
              setCareer: 'tech_it',
              setCareerTitle: title,
              incomeMultiplier: 1.15,
              windfallCashMan: 3000,
              cashDeltaMan: -3000,
              highRiskDeltaMan: 3000,
              statsDelta: { career: 10, literacy: 6, health: -3, happiness: 4 },
              addFlags: ['job_hopper'],
              outcomeText: '합류한 회사가 빠르게 성장하며 확보한 지분 가치가 크게 뛰었습니다.',
            },
            failure: {
              setCareer: 'tech_it',
              setCareerTitle: title,
              incomeMultiplier: 0.94,
              statsDelta: { career: 5, literacy: 2, health: -6, happiness: -4 },
              addFlags: ['job_hopper'],
              outcomeText: '상장 일정이 밀리며 현금 연봉만 깎이고 지분은 종이 조각에 가까워졌습니다.',
            },
          });
        },
      },
      {
        id: 'stay_stable_company',
        label: (_state, market) =>
          market.year < 2015
            ? '현재 회사의 안정성과 저녁 있는 삶을 지키며 남기'
            : '현재 회사의 안정성과 워라밸을 지키며 남기',
        detail: '건강과 가족 시간을 지킵니다.',
        effect: {
          incomeMultiplier: 1.05,
          statsDelta: { health: 5, happiness: 6 },
          outcomeText: '당장 연봉 숫자보다 오래 다닐 수 있는 환경과 평온함을 택했습니다.',
        },
      },
      {
        id: 'counter_offer_with_equity',
        label: '스카우트 제안을 발판 삼아 현 직장에서 연봉과 직책 올리기',
        detail: '이직 적응 비용 없이 현재 자리에서 보상을 끌어올립니다.',
        effect: {
          incomeMultiplier: 1.13,
          statsDelta: { career: 7, literacy: 7, happiness: 5, health: 2 },
          outcomeText: '외부 시장 가치를 근거로 협상해 이직하지 않고도 연봉과 역할을 한 단계 높였습니다.',
        },
      },
      {
        id: 'executive_fast_track',
        label: '대기업 핵심 부서 팀장급 조건으로 역제안하기',
        detail: '소득 역량 70 이상일 때 해금되는 상위 협상 카드입니다.',
        unlockLabel: '소득역량 70 해금',
        isSpecial: true,
        condition: (state) => state.stats.career >= 70,
        effect: {
          setCareer: 'conglomerate',
          setCareerTitle: '대기업 핵심 리드',
          incomeMultiplier: 1.32,
          windfallCashMan: 700,
          statsDelta: { career: 14, literacy: 2, happiness: 4, health: -5 },
          addFlags: ['job_hopper'],
          milestoneTag: '핵심 리드 스카우트',
          outcomeText: '사이닝 보너스와 연봉 인상으로 커리어 정점에 성큼 다가섰지만 책임도 무거워졌습니다.',
        },
      },
    ],
  },
  {
    id: 'career_30_esop_shares',
    category: 'career',
    minAge: 26,
    maxAge: 44,
    priority: 64,
    title: '회사 우리사주 청약 안내',
    description:
      '다니는 회사가 유상증자나 상장을 앞두고 직원들에게 시세보다 할인된 가격으로 우리사주를 배정합니다. 1년 보호예수가 걸립니다.',
    condition: (state) =>
      state.career === 'conglomerate' ||
      state.career === 'tech_it' ||
      state.career === 'sme_office',
    choices: [
      {
        id: 'esop_within_cash',
        label: '대출 없이 여유 현금 범위 내에서만 청약하기',
        detail: '집중 위험을 통제하면서 할인 혜택을 챙깁니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 700,
            minBufferMan: 500,
            chaseRisk: false,
            statsDelta: { literacy: 10, career: 4, happiness: 4, health: 2 },
            successText: '무리한 대출 없이 여유 현금으로만 적정 물량을 받아 안전마진을 확보했습니다.',
          }),
      },
      {
        id: 'esop_full_loan',
        label: '우리사주 대출을 최대로 끌어 풀청약하기',
        detail: '오르면 대박이지만 회사가 흔들리면 월급과 자산이 함께 타격받습니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_30_esop_shares',
            choiceId: 'esop_full_loan',
            successProb: market.regime === 'expansion' ? 0.56 : 0.25,
            ctx,
            preview: {
              krStockDeltaMan: 1800,
              debtDeltaMan: 1800,
              statsDelta: { career: 8, happiness: 4, literacy: -1 },
            },
            success: {
              windfallCashMan: 800,
              krStockDeltaMan: 2600,
              debtDeltaMan: 1800,
              statsDelta: { career: 8, happiness: 6, literacy: -1 },
              outcomeText: '상승장과 맞물려 큰 평가이익을 거뒀지만 대출 상환 부담이 남았습니다.',
            },
            failure: {
              krStockDeltaMan: 1000,
              debtDeltaMan: 2100,
              statsDelta: { happiness: -7, literacy: 4 },
              outcomeText: '보호예수 기간에 주가가 빠져 월급과 계좌가 동시에 압박을 받았습니다.',
            },
          }),
      },
      {
        id: 'esop_skip_diversify',
        label: '월급과 자산이 한 회사에 묶이는 걸 피해 건너뛰기',
        detail: '인적 자본과 금융 자본을 철저히 분산합니다.',
        effect: {
          statsDelta: { literacy: 4, health: 7, happiness: 6 },
          outcomeText: '직장과 투자 자산을 분리하는 리스크 관리 원칙을 지켰습니다.',
        },
      },
      {
        id: 'esop_valuation_slice',
        label: '회사 재무제표와 보호예수 물량을 분석해 적정 비중만 청약하기',
        detail: '숫자 감각 기질이나 금융감각 74 이상일 때 열리는 정량 분석 선택지입니다.',
        unlockLabel: '재무 분석 해금',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'number_sense' || state.stats.literacy >= 74,
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'krStockMan',
            amountMan: 1000,
            minBufferMan: 500,
            statsDelta: { literacy: 12, career: 7, happiness: 4, health: 2 },
            successText: '공모가 대비 실적과 오버행 물량을 계산해 적정 비중만 청약하고 리스크를 통제했습니다.',
          }),
      },
    ],
  },
  {
    id: 'career_31_overtime_crunch',
    category: 'career',
    minAge: 26,
    maxAge: 42,
    priority: 58,
    title: '석 달째 이어지는 야근과 대형 프로젝트',
    description:
      '회사의 사활이 걸린 프로젝트에 핵심 인력으로 투입되었습니다. 끝내면 보상이 크지만 밤 11시 퇴근이 일상이 되었습니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'lead_project_finish',
        label: '끝까지 완수해 특별 성과급과 승진 점수 따내기',
        detail: '소득과 경력이 뛰지만 건강이 크게 줄어듭니다.',
        effect: {
          windfallCashMan: 480,
          incomeDeltaMan: 250,
          statsDelta: { career: 11, health: -7, happiness: -2 },
          outcomeText: '프로젝트를 성공적으로 마쳐 보너스를 받았지만 몸살로 며칠을 앓았습니다.',
        },
      },
      {
        id: 'set_boundary_delegate',
        label: '업무 범위를 조율해 야근을 주 2회로 제한하기',
        detail: '성과와 체력을 균형 있게 관리합니다.',
        effect: {
          windfallCashMan: 120,
          incomeDeltaMan: 150,
          statsDelta: { career: 5, health: 2, happiness: 3 },
          outcomeText: '우선순위를 명확히 정리해 무너지지 않고 프로젝트를 마무리했습니다.',
        },
      },
      {
        id: 'step_back_health',
        label: '건강을 이유로 지원 인력으로 물러나기',
        detail: '승진은 늦어져도 몸을 지킵니다.',
        effect: {
          statsDelta: { health: 7, happiness: 4, career: -3 },
          outcomeText: '돈보다 몸이 먼저라는 기준을 지키며 일상 리듬을 회복했습니다.',
        },
      },
      {
        id: 'stamina_pace_finish',
        label: '체력 관리 루틴을 병행하며 핵심 마감을 끝까지 책임지기',
        detail: '강한 체력 기질일 때 열리는 완주 선택지입니다.',
        unlockLabel: '체력 완주',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'stamina',
        effect: {
          windfallCashMan: 600,
          statsDelta: { career: 8, health: 2, happiness: 1 },
          outcomeText: '운동과 수면 리듬을 지키며 프로젝트까지 끝마쳐 체력과 평가를 함께 챙겼습니다.',
        },
      },
    ],
  },
  {
    id: 'career_32_startup_temptation',
    category: 'career',
    minAge: 28,
    maxAge: 45,
    priority: 74,
    title: '퇴사와 내 사업 창업의 갈림길',
    description:
      '몇 년간 시장의 빈틈을 지켜보며 사업 아이템을 구체화했습니다. 동료 두 명이 함께 창업해 보자며 손을 내밉니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.career !== 'startup_founder' &&
      state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'launch_startup',
        label: '종잣돈 일부를 출자해 대표로 창업하기',
        detail: '높은 리스크지만 성공하면 자산 천장이 완전히 열립니다.',
        effect: (_state, market) => ({
          setCareer: 'startup_founder',
          setCareerTitle:
            market.year < 1997
              ? '중소기업 창업자'
              : market.year < 2012
                ? '벤처 사업 창업자'
                : '스타트업 창업자',
          cashDeltaMan: -2500,
          incomeDeltaMan: -600,
          statsDelta: { career: 12, health: -6, happiness: 4 },
          addFlags: ['startup_founder'],
          milestoneTag: '창업 도전',
          outcomeText: '사직서를 내고 내 이름의 법인을 세웠습니다. 모든 책임과 보상이 내 몫입니다.',
        }),
      },
      {
        id: 'angel_invest_keep_job',
        label: '퇴사하지 않고 소액 엔젤 투자자로만 참여하기',
        detail: '안정적인 월급을 지키면서 업사이드에 발을 담급니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 1000);
          const winGain = Math.round(invest * 1.2);
          return rollDeterministicOutcome({
            state,
            eventId: 'career_32_startup_temptation',
            choiceId: 'angel_invest_keep_job',
            successProb: 0.35 + (state.stats.literacy >= 65 ? 0.12 : 0),
            ctx,
            preview: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { literacy: 6, career: 3, happiness: 3 },
            },
            success: {
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { literacy: 7, career: 4, happiness: 5 },
              addFlags: ['angel_backer'],
              outcomeText:
                invest > 0
                  ? '동료들의 사업이 초기 안착에 성공하며 소액 지분 가치가 두 배 이상 뛰었습니다.'
                  : '당장 출자할 여윳돈이 없어 조언만 건네며 간접 경험을 쌓았습니다.',
            },
            failure: {
              cashDeltaMan: -invest,
              statsDelta: { literacy: 4, career: 3, happiness: -2 },
              outcomeText: zeroCashOr(
                invest,
                '초기 사업이 궤도에 오르지 못해 출자금 대부분을 수업료로 남겼습니다.',
              ),
            },
          });
        },
      },
      {
        id: 'decline_stay_employee',
        label: '창업 리스크를 감당하기보다 직장인 복리 길 지키기',
        detail: '예측 가능한 저축과 투자를 이어갑니다.',
        effect: {
          incomeDeltaMan: 250,
          statsDelta: { health: 4, happiness: 4, literacy: 3 },
          outcomeText: '사업보다 본업과 주식 분산 투자가 내 성향에 맞다는 걸 확인했습니다.',
        },
      },
      {
        id: 'solo_freelance_breakout',
        label: '창업 대신 1인 프리랜서로 독립해 자율성 확보하기',
        detail: '초기 자본 출자 없이 개인 기술로 독립 현금흐름을 만듭니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '독립 컨설턴트',
          cashDeltaMan: -400,
          incomeDeltaMan: 150,
          statsDelta: { career: 6, happiness: 6, health: 3 },
          addFlags: ['freelance_veteran'],
          milestoneTag: '1인 독립 프리랜서 전환',
          outcomeText: '동업과 고정비 부담을 피하고 개인 전문성을 앞세워 1인 독립 일터를 열었습니다.',
        },
      },
    ],
  },
  {
    id: 'career_33_startup_death_valley',
    category: 'career',
    minAge: 30,
    maxAge: 52,
    priority: 92,
    title: (_state, market) =>
      market.year < 2010 ? '창업 3년 차 자금 고갈 위기' : '창업 3년 차 자금 고갈 데스밸리',
    description:
      '초기 고객은 늘고 있지만 개발비와 인건비가 매달 빠르게 빠져나갑니다. 석 달 뒤면 법인 통장이 바닥날 위기입니다.',
    condition: (state) => state.career === 'startup_founder',
    choices: [
      {
        id: 'pivot_lean_profitable',
        label: (_state, market) =>
          market.year < 2010
            ? '고정비를 절반으로 줄이고 수익 사업 중심으로 전환하기'
            : '고정비를 절반으로 줄이고 수익 모델로 피벗하기',
        detail: '고통스럽지만 흑자 전환의 발판을 만듭니다.',
        effect: {
          incomeDeltaMan: 1200,
          statsDelta: { career: 8, literacy: 8, health: -5, happiness: 1 },
          milestoneTag: '사업 흑자 전환',
          outcomeText: '군살을 덜어내고 유료 고객에 집중해 겨우 흑자 전환의 발판을 마련했습니다.',
        },
      },
      {
        id: 'raise_external_funding',
        label: (_state, market) =>
          market.year < 1997
            ? '외부 투자자와 전략적 제휴 자금 유치로 확장하기'
            : '벤처캐피탈 투자 유치로 공격적 확장하기',
        detail: '성공하면 큰 보상을 얻지만 실패 압박도 큽니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_33_startup_death_valley',
            choiceId: 'raise_external_funding',
            successProb:
              (state.stats.career >= 70 ? 0.56 : 0.3) +
              (market.regime === 'expansion' ? 0.1 : market.regime === 'crash' ? -0.14 : 0),
            ctx,
            preview: {
              incomeDeltaMan: 1400,
              debtDeltaMan: 2000,
              highRiskDeltaMan: 2000,
              statsDelta: { career: 10, happiness: 2, health: -4 },
            },
            success: {
              incomeDeltaMan: 2600,
              windfallCashMan: 2200,
              highRiskDeltaMan: 3200,
              debtDeltaMan: 1400,
              statsDelta: { career: 12, happiness: 6, health: -4 },
              milestoneTag: market.year < 2010 ? '외부 투자 유치 성공' : '시리즈 투자 유치 성공',
              outcomeText: '탄탄한 지표로 기관 투자를 유치하며 회사 가치가 한 단계 뛰었습니다.',
            },
            failure: {
              debtDeltaMan: 3200,
              cashDeltaMan: -900,
              statsDelta: { health: -6, happiness: -5 },
              outcomeText: '투자가 지연돼 운영자금 대출로 버티며 험난한 겨울을 보냈습니다.',
            },
          }),
      },
      {
        id: 'close_cleanly_rehire',
        label: '개인 보증 빚이 커지기 전에 사업을 접고 경력직 복귀하기',
        detail: '실패를 자산 삼아 다시 월급 루트로 돌아옵니다.',
        effect: (_state, market) => ({
          setCareer: 'tech_it',
          setCareerTitle: market.year < 1998 ? '창업 경험 중견 매니저' : '창업 경험 IT 매니저',
          incomeDeltaMan: 1400,
          statsDelta: { health: 8, happiness: 7, career: 4, literacy: 4 },
          outcomeText: '연대보증 빚을 남기지 않고 접었습니다. 창업 경험 덕에 안정적으로 복귀했습니다.',
        }),
      },
    ],
  },
  {
    id: 'career_35_startup_exit_offer',
    category: 'career',
    minAge: 34,
    maxAge: 56,
    priority: 90,
    title: '대기업의 사업 인수합병 제안',
    description:
      '수년간 키워 온 사업에 관심을 보인 중견 대기업이 지분 인수를 제안했습니다. 평생 모을 돈을 한 번에 손에 쥘 기회입니다.',
    condition: (state) => state.career === 'startup_founder',
    choices: [
      {
        id: 'sell_company_exit',
        label: '지분 매각으로 큰 현금을 확보하고 경영에서 물러나기',
        detail: '거액의 현금을 손에 쥐며 인생의 판을 바꿉니다.',
        effect: {
          windfallCashMan: 14500,
          incomeMultiplier: 0.7,
          statsDelta: { happiness: 12, health: 11, literacy: 6, career: -2 },
          milestoneTag: '사업 매각 엑시트',
          outcomeText: '오랜 고생이 결실을 맺었습니다. 매각 대금을 분산 자산으로 옮겨 여유를 얻었습니다.',
        },
      },
      {
        id: 'keep_growing_independent',
        label: '인수 제안을 거절하고 배당 나오는 알짜 회사로 키우기',
        detail: '매년 높은 사업 소득이 꾸준히 들어옵니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_35_startup_exit_offer',
            choiceId: 'keep_growing_independent',
            successProb: market.regime === 'crash' ? 0.35 : 0.6,
            ctx,
            preview: {
              incomeDeltaMan: 2400,
              statsDelta: { career: 12, health: -5, happiness: 2 },
            },
            success: {
              incomeDeltaMan: 2400,
              windfallCashMan: 3200,
              statsDelta: { career: 12, health: -5, happiness: 4 },
              outcomeText: '회사를 팔지 않고 현금흐름이 탄탄한 강소기업으로 키워 매년 두둑한 배당을 받습니다.',
            },
            failure: {
              incomeMultiplier: 0.85,
              debtDeltaMan: 2500,
              statsDelta: { career: 4, health: -7, happiness: -5 },
              outcomeText: '경쟁사가 치고 올라오며 인수 기회를 놓친 뒤 실적 방어에 진땀을 뺐습니다.',
            },
          }),
      },
      {
        id: 'partial_sell_stay_ceo',
        label: '지분 절반만 매각해 안전자산을 먼저 확보하기',
        detail: '현금 확보와 성장 기회를 모두 챙깁니다.',
        effect: {
          windfallCashMan: 8500,
          incomeDeltaMan: 450,
          statsDelta: { literacy: 9, career: 5, health: -2, happiness: 4 },
          milestoneTag: '부분 엑시트 성공',
          outcomeText: '생활 안전망을 완전히 확보한 상태에서 마음 편히 회사를 더 키웁니다.',
        },
      },
    ],
  },
  {
    id: 'career_35_layoff_crisis',
    category: 'career',
    minAge: 28,
    maxAge: 52,
    priority: 74,
    title: '경기 침체와 회사 구조조정 통보',
    description:
      '업황이 급격히 얼어붙으며 회사에서 희망퇴직과 인력 감축을 발표했습니다. 옆자리 선배도 짐을 싸기 시작했습니다.',
    condition: (state, market) =>
      (market.regime === 'crash' || market.regime === 'correction' || market.year === 1998 || market.year === 2008) &&
      state.career !== 'student' &&
      state.career !== 'public_servant' &&
      state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'survive_core_role',
        label: '핵심 수익 부서로 자원해 끝까지 버텨내기',
        detail: '스트레스는 크지만 월급 파이프라인을 지킵니다.',
        effect: {
          incomeDeltaMan: 350,
          statsDelta: { career: 10, literacy: 3, health: -6, happiness: -4 },
          outcomeText: '어려운 부서를 도맡아 구조조정 한파를 버텨냈습니다. 사내 신뢰가 두터워졌습니다.',
        },
      },
      {
        id: 'take_severance_retrain',
        label: '위로금을 받고 6개월 재정비 후 새 직장 찾기',
        detail: '목돈과 휴식을 얻지만 일시적 소득 공백이 생깁니다.',
        effect: {
          windfallCashMan: 2400,
          incomeMultiplier: 0.9,
          statsDelta: { literacy: 7, health: 4, happiness: 2, career: 2 },
          outcomeText: '위로금으로 생활비를 버티며 직무를 다듬어 무사히 재취업에 성공했습니다.',
        },
      },
      {
        id: 'pivot_freelance',
        label: '이 기회에 독립 프리랜서로 전환하기',
        detail: '자유도는 높지만 소득 변동성이 커집니다.',
        effect: (state, _market, ctx) => {
          const strong =
            ctx?.forceOutcome === 'success' ||
            (ctx?.forceOutcome !== 'failure' && state.stats.career >= 58);
          return strong
            ? {
                setCareer: 'freelancer',
                setCareerTitle: '독립 프리랜서',
                windfallCashMan: 1600,
                incomeMultiplier: 0.96,
                statsDelta: { happiness: 7, career: 6, health: 2 },
                outcomeText: '회사에 기대지 않고 내 이름으로 거래처를 뚫는 독립 생활을 시작했습니다.',
              }
            : {
                setCareer: 'freelancer',
                setCareerTitle: '독립 프리랜서',
                windfallCashMan: 1400,
                incomeMultiplier: 0.78,
                statsDelta: { happiness: 1, health: 1, career: 2 },
                outcomeText: '거래처 확보가 쉽지 않아 위로금을 아껴 쓰며 버티는 첫해를 보냈습니다.',
              };
        },
      },
      {
        id: 'negotiate_regional_transfer',
        label: '퇴직 대신 지방 계열사나 지사로 옮겨 고용과 생활비 지키기',
        detail: '연고지를 옮기는 대신 안정적인 고용과 낮은 고정비를 확보합니다.',
        effect: {
          setRegion: 'regional_metro',
          livingCostDeltaMan: -220,
          statsDelta: { health: 8, happiness: 7, career: 1 },
          addFlags: ['rural_homestead'],
          outcomeText: '구조조정 파도를 피해 지방 지사로 옮기면서 고용과 생활 여유를 함께 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'career_36_manager_vs_wlb',
    category: 'career',
    minAge: 34,
    maxAge: 44,
    priority: 72,
    title: (_state, market) =>
      market.year < 2015 ? '팀장 승진 제안과 일상 균형 갈림길' : '팀장 승진 제안과 워라밸 갈림길',
    description:
      '경영진에서 조직을 이끌 팀장 자리를 제안했습니다. 연봉과 권한이 크게 늘지만 주말에도 연락이 끊이지 않을 자리입니다.',
    condition: (state) =>
      state.career === 'conglomerate' ||
      state.career === 'tech_it' ||
      state.career === 'sme_office',
    choices: [
      {
        id: 'accept_manager',
        label: '팀장 직책을 수락해 연봉과 커리어 정점 노리기',
        detail: '소득이 크게 오르지만 건강과 가족 시간 부담이 생깁니다.',
        effect: {
          incomeMultiplier: 1.26,
          statsDelta: { career: 13, literacy: 3, health: -4, happiness: -1 },
          milestoneTag: '팀장 승진',
          outcomeText: '리더 직책을 맡아 연봉이 뛰었고 더 넓은 경영 시야를 갖게 되었습니다.',
        },
      },
      {
        id: 'stay_ic_expert',
        label: '관리자 대신 실무 전문가 트랙을 고집하기',
        detail: '적당한 소득과 건강한 저녁 시간을 지킵니다.',
        effect: {
          incomeMultiplier: 1.02,
          statsDelta: { career: 2, health: 8, happiness: 7 },
          outcomeText: '사내 정치 대신 실무 전문성과 가족과의 저녁을 지켜냈습니다.',
        },
      },
      {
        id: 'lead_small_project_tf',
        label: '정규 팀장 대신 단기 프로젝트 리더만 맡아 감각 익히기',
        detail: '부담을 줄이면서 관리 경험을 먼저 쌓습니다.',
        effect: {
          incomeMultiplier: 1.12,
          statsDelta: { career: 6, literacy: 6, health: 2, happiness: 2 },
          outcomeText: '부담이 적은 프로젝트 리더부터 차근차근 경험하며 다음 단계를 준비했습니다.',
        },
      },
      {
        id: 'accept_and_automate',
        label: '팀장을 맡되 업무 체계를 정비해 야근 줄이기',
        detail: '소득 역량 68 이상 시 해금되는 균형 해법입니다.',
        unlockLabel: '리더십 해금',
        isSpecial: true,
        condition: (state) => state.stats.career >= 68,
        effect: {
          incomeMultiplier: 1.16,
          statsDelta: { career: 8, literacy: 4, happiness: 4, health: 2 },
          milestoneTag: '팀장 승진',
          outcomeText: '불필요한 보고를 없애 팀 성과와 내 컨디션을 모두 잡아냈습니다.',
        },
      },
    ],
  },
  {
    id: 'career_37_fulltime_trader_call',
    category: 'career',
    minAge: 30,
    maxAge: 50,
    priority: 78,
    title: '전업 투자자 독립과 직장 유지의 갈림길',
    description:
      '최근 몇 년간 투자 수익이 연봉에 맞먹을 만큼 커졌습니다. 매일 회사 눈치를 보느니 차라리 전업 투자자로 독립해 볼까 고민이 깊어집니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.career !== 'fulltime_trader' &&
      state.krStockMan + state.usStockMan + state.highRiskMan + state.cashMan >= 22000 &&
      state.stats.literacy >= 58,
    choices: [
      {
        id: 'go_fulltime_trader',
        label: '사표를 내고 전업 투자자로 승부 걸기',
        detail: '월급은 0원이 되지만 시간 자유와 전업 투자자 전용 루트가 열립니다.',
        effect: (state) => {
          const shift = Math.min(state.cashMan, 1200);
          return {
            setCareer: 'fulltime_trader',
            setCareerTitle: '전업 투자자',
            incomeDeltaMan: -state.annualIncomeMan + 1000,
            cashDeltaMan: -shift,
            highRiskDeltaMan: shift,
            statsDelta: { literacy: 8, happiness: 4, health: -4 },
            addFlags: ['fulltime_trader'],
            milestoneTag: '전업 투자자 독립',
            outcomeText: '월급이라는 안전벨트를 풀고 오롯이 시장과 마주하는 전업 투자자의 길에 올랐습니다.',
          };
        },
      },
      {
        id: 'keep_job_cashflow_king',
        label: '월급이라는 현금흐름 방패를 끝까지 유지하기',
        detail: '하락장에서도 버틸 수 있는 가장 강한 무기를 지킵니다.',
        effect: {
          statsDelta: { career: 7, literacy: 5, happiness: 1, health: -1 },
          outcomeText: '매달 들어오는 월급이 하락장 멘탈의 핵심이라는 사실을 다시 확인했습니다.',
        },
      },
      {
        id: 'semi_retire_freelance',
        label: '주 3일 컨설팅 프리랜서로 줄여 투자 시간 늘리기',
        detail: '최소 생활비는 벌면서 리서치 시간을 확보합니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '반은퇴 프리랜서',
          incomeMultiplier: 0.72,
          statsDelta: { happiness: 11, health: 9, literacy: 6, career: -2 },
          outcomeText: '생활비만큼만 일하고 남은 시간에 기업 분석을 하며 균형 잡힌 삶을 열었습니다.',
        },
      },
      {
        id: 'write_market_research_side',
        label: '직장은 유지하고 투자 분석 글과 강의를 병행해 두 번째 수입 열기',
        detail: '전업의 불안 없이 리서치 역량을 지식 수익으로 확장합니다.',
        effect: {
          incomeDeltaMan: 480,
          statsDelta: { literacy: 8, career: 4, happiness: 4 },
          addFlags: ['knowledge_author'],
          outcomeText: '월급 안전망 위에서 기업 분석 글과 강의를 이어 가며 수익과 안목을 함께 키웠습니다.',
        },
      },
    ],
  },
  {
    id: 'career_38_fulltime_trader_slump',
    category: 'career',
    minAge: 32,
    maxAge: 56,
    priority: 92,
    title: '전업 투자자 첫 부진과 고독한 오후',
    description:
      '월급이 끊긴 상태에서 계좌가 6개월째 제자리걸음입니다. 생활비를 계좌에서 빼 쓸 때마다 원금이 줄어드는 압박이 큽니다.',
    condition: (state) => state.career === 'fulltime_trader',
    choices: [
      {
        id: 'build_dividend_buffer',
        label: '생활비 2년 치 현금과 배당 버퍼를 먼저 분리하기',
        detail: '심리적 안정을 되찾고 원칙을 지킵니다.',
        effect: {
          setAllocation: { cashPct: 30, krStockPct: 20, usStockPct: 45, highRiskPct: 5 },
          statsDelta: { literacy: 6, career: 5, happiness: 10, health: 5 },
          addFlags: ['dividend_builder'],
          outcomeText: '생활비 버퍼를 따로 떼어 놓자 시장 소음에서 벗어나 냉정함을 되찾았습니다.',
        },
      },
      {
        id: 'write_research_newsletter',
        label: '리서치 글과 유료 강의로 안정적인 부수입 만들기',
        detail: '전업 투자자 정체성을 유지하며 현금흐름을 보강합니다.',
        effect: {
          incomeDeltaMan: 1600,
          statsDelta: { career: 9, literacy: 6, happiness: 7, health: -1 },
          addFlags: ['knowledge_author'],
          outcomeText: '공부한 내용을 기록해 수익화하니 계좌를 헐어 쓰지 않아도 되게 되었습니다.',
        },
      },
      {
        id: 'double_down_leverage',
        label: '확신 종목에 신용 한도를 보태 빠르게 반등 승부 걸기',
        detail: '반등에 성공하면 부진을 한 번에 털지만 빗나가면 빚이 무거워집니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_38_fulltime_trader_slump',
            choiceId: 'double_down_leverage',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.36,
              state,
              market,
              literacyWeight: 0.7,
              regimeBonus: { expansion: 0.1, crash: -0.1 },
              minProb: 0.22,
              maxProb: 0.56,
            }),
            ctx,
            preview: {
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 25, highRiskPct: 55 },
              debtDeltaMan: 1000,
              highRiskDeltaMan: 1000,
              statsDelta: { career: 2, happiness: 2, health: -3 },
            },
            success: {
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 25, highRiskPct: 55 },
              windfallCashMan: 4400,
              highRiskDeltaMan: 1400,
              debtDeltaMan: 1000,
              statsDelta: { career: 7, happiness: 9, literacy: 4, health: -2 },
              addFlags: ['margin_addicted'],
              outcomeText: '집중 베팅이 반등 장세와 맞물리며 부진을 단숨에 털어냈지만 긴장감은 여전합니다.',
            },
            failure: {
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 25, highRiskPct: 55 },
              debtDeltaMan: 2200,
              statsDelta: { health: -5, happiness: -4 },
              addFlags: ['margin_addicted'],
              outcomeText: '조급한 마음에 빚까지 더해 승부를 걸었다가 밤잠만 얕아졌습니다.',
            },
          }),
      },
    ],
  },
  {
    id: 'career_36_overseas_expat',
    category: 'career',
    minAge: 32,
    maxAge: 46,
    priority: 72,
    title: '해외 주재원 3년 파견 제안',
    description:
      '회사 해외 법인에서 3년 파견 인력을 찾습니다. 체류 수당과 주거 지원이 나오고 세후 저축 여력이 크게 늘어납니다.',
    condition: (state) =>
      state.career === 'conglomerate' || state.career === 'tech_it',
    choices: [
      {
        id: 'accept_expat',
        label: '해외 주재원으로 나가 목돈과 글로벌 경력 쌓기',
        detail: '저축액과 달러 자산이 빠르게 불어납니다.',
        effect: {
          windfallCashMan: 650,
          usStockDeltaMan: 650,
          incomeMultiplier: 1.1,
          statsDelta: { career: 9, literacy: 6, health: -4, happiness: 0 },
          addFlags: ['us_stock_believer'],
          milestoneTag: '해외 주재원 파견',
          outcomeText: '주거 지원을 받으며 달러로 저축한 파견 기간이 자산 도약의 발판이 되었습니다.',
        },
      },
      {
        id: 'decline_for_family',
        label: '가족 생활 기반과 국내 부동산 관리를 위해 고사하기',
        detail: '안정적인 일상을 유지합니다.',
        effect: {
          livingCostDeltaMan: -120,
          statsDelta: { happiness: 11, health: 9, literacy: 4 },
          outcomeText: '낯선 환경의 부담 대신 가족과 익숙한 생활권을 지켰습니다.',
        },
      },
      {
        id: 'short_business_trip',
        label: '장기 파견 대신 분기별 단기 출장 담당만 맡기',
        detail: '경력 점수와 일상 균형을 모두 챙깁니다.',
        effect: {
          windfallCashMan: 320,
          incomeDeltaMan: 360,
          statsDelta: { career: 7, literacy: 8, happiness: 5, health: 2 },
          outcomeText: '생활 기반을 유지하면서도 글로벌 업무 경험을 쌓았습니다.',
        },
      },
      {
        id: 'curious_expat_pioneer',
        label: '현지 거래처 개척까지 자원해 글로벌 경력 발판으로 삼기',
        detail: '호기심 기질이거나 소득 역량 70 이상일 때 열리는 해외 개척 선택지입니다.',
        unlockLabel: '호기심 개척',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'curious' || state.stats.career >= 70,
        effect: {
          windfallCashMan: 550,
          incomeDeltaMan: 390,
          statsDelta: { career: 10, literacy: 5, happiness: 3, health: -3 },
          addFlags: ['global_nomad_track'],
          outcomeText: '낯선 해외 시장에서 신규 거래처를 직접 뚫으며 국경 없는 경력 기반을 세웠습니다.',
        },
      },
    ],
  },
  {
    id: 'career_38_public_servant_routine',
    category: 'career',
    minAge: 32,
    maxAge: 52,
    priority: 70,
    title: '공직 생활 중반의 보직 순환과 승진',
    description:
      '동기들 중 일부는 민간 기업 높은 연봉을 부러워하며 퇴사를 고민합니다. 나는 공직의 장점을 어떻게 살릴지 선택할 시점입니다.',
    condition: (state) => state.career === 'public_servant',
    choices: [
      {
        id: 'public_plus_long_invest',
        label: '안정적인 급여를 믿고 주식 적립식 비중을 높이기',
        detail: '공무원 연금이 채권 역할을 해 주니 자산은 성장형으로 굴립니다.',
        effect: {
          setAllocation: { cashPct: 15, krStockPct: 25, usStockPct: 55, highRiskPct: 5 },
          incomeDeltaMan: 280,
          statsDelta: { literacy: 9, career: 3, happiness: 5, health: 2 },
          addFlags: ['pension_disciplined', 'us_stock_believer'],
          outcomeText: '연금이 든든한 안전자산이라는 걸 깨닫고 여유 자금을 꾸준히 주식에 쌓았습니다.',
        },
      },
      {
        id: 'aim_promotion_office',
        label: '핵심 기획 부서에 지원해 승진 가도를 밟기',
        detail: '직급과 급여가 올라가지만 야근이 늘어납니다.',
        effect: {
          incomeMultiplier: 1.18,
          statsDelta: { career: 12, literacy: 4, happiness: 6, health: -1 },
          outcomeText: '바쁜 부서에서 실적을 쌓아 동기들보다 한발 먼저 승진했습니다.',
        },
      },
      {
        id: 'choose_wlb_post',
        label: '정시 퇴근 부서를 택해 가족과 건강 챙기기',
        detail: '행복과 건강이 최상으로 유지됩니다.',
        effect: {
          statsDelta: { health: 5, happiness: 5, literacy: 1 },
          outcomeText: '퇴근 후 저녁이 있는 삶을 누리며 소박하지만 단단한 일상을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'career_39_professional_open_office',
    category: 'career',
    minAge: 32,
    maxAge: 48,
    priority: 82,
    title: '전문직 독립 개업과 파트너 제안',
    description:
      '수년간 경험을 쌓아 이제 내 이름을 걸고 사무실을 열거나 대형 법인 파트너로 올라설 갈림길에 섰습니다.',
    condition: (state) => state.career === 'professional',
    choices: [
      {
        id: 'open_own_practice',
        label: '대출을 일부 활용해 내 사무실 독립 개업하기',
        detail: '초기 비용이 들지만 성공 시 소득이 크게 뜁니다.',
        effect: {
          cashDeltaMan: -2000,
          debtDeltaMan: 2000,
          incomeMultiplier: 1.32,
          statsDelta: { career: 7, health: -5, happiness: 3 },
          milestoneTag: '전문직 독립 개업',
          outcomeText: '초기 개업 비용은 무거웠지만 빠르게 고객이 붙으며 소득이 크게 늘었습니다.',
        },
      },
      {
        id: 'become_firm_partner',
        label: '대형 법인 파트너로 남아 안정적 고소득 받기',
        detail: '개업 리스크 없이 탄탄한 보상을 챙깁니다.',
        effect: {
          incomeMultiplier: 1.15,
          statsDelta: { career: 6, literacy: 4, happiness: 3, health: -2 },
          outcomeText: '조직의 브랜드를 활용해 안정적으로 높은 소득을 쌓아 갑니다.',
        },
      },
      {
        id: 'work_part_time_expert',
        label: '근무 시간을 줄이고 투자와 가족에 시간 쓰기',
        detail: '소득은 줄어들지만 삶의 만족도와 건강이 높아집니다.',
        effect: {
          incomeMultiplier: 0.94,
          livingCostDeltaMan: -180,
          statsDelta: { health: 9, happiness: 9, literacy: 7, career: 4 },
          outcomeText: '소득을 양보한 대신 건강과 가족 시간, 투자 공부 여유를 되찾았습니다.',
        },
      },
    ],
  },
  {
    id: 'career_40_ai_automation_shift',
    category: 'career',
    minAge: 26,
    maxAge: 55,
    priority: 74,
    title: 'AI 자동화가 내 직무에 들어온 해',
    description:
      '생성형 AI와 자동화 도구가 회사 실무에 본격 도입되었습니다. 반복 업무 인력을 줄인다는 소문이 돌기 시작합니다.',
    condition: (state, market) =>
      market.year >= 2024 && state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'master_ai_workflow',
        label: 'AI 도구를 가장 먼저 익혀 팀 생산성 2배로 올리기',
        detail: '야간 학습 피로는 크지만 연봉과 조직 내 입지가 올라갑니다.',
        effect: {
          incomeMultiplier: 1.13,
          statsDelta: { career: 10, literacy: 5, health: -2, happiness: -1 },
          milestoneTag: 'AI 실무 전환 주도',
          outcomeText: '도구를 두려워하는 대신 앞장서 활용해 팀에서 대체 불가능한 사람이 되었습니다.',
        },
      },
      {
        id: 'invest_in_ai_leaders',
        label: '노동 소득 불안을 글로벌 기술주 투자로 헤지하기',
        detail: '기술 혁신의 과실을 주주로 함께 나눕니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 1100,
            minBufferMan: 600,
            chaseRisk: true,
            statsDelta: { literacy: 10, career: 3, happiness: 3 },
            addFlags: ['us_stock_believer'],
            successText: '내 일자리를 위협할 기술이라면 차라리 여유 현금으로 그 기업 주주가 되기로 했습니다.',
          }),
      },
      {
        id: 'stick_to_old_way',
        label: '자동화 대신 대면 신뢰와 현장 완성도로 전문성 굳히기',
        detail: '도구 경쟁에서 한 발 물러나 체력과 대면 관계에 집중합니다.',
        effect: {
          incomeMultiplier: 1.0,
          statsDelta: { health: 8, happiness: 7, career: 1 },
          outcomeText: '자동화 경쟁 대신 사람과 부딪히는 현장 신뢰를 쌓으며 나만의 자리를 지켰습니다.',
        },
      },
      {
        id: 'teach_ai_internal_workshop',
        label: '자동화 도구를 활용한 사내 교육 강사로 나서 영향력 넓히기',
        detail: '호기심 기질이나 소득역량 64 이상일 때 열리는 지식 확산 선택지입니다.',
        unlockLabel: '사내 교육 강사',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'curious' || state.stats.career >= 64,
        effect: {
          incomeDeltaMan: 340,
          statsDelta: { career: 8, literacy: 6, happiness: 4 },
          addFlags: ['knowledge_author'],
          outcomeText: '새 도구를 가장 먼저 정리해 사내 강의를 열면서 핵심 인력으로 자리 잡았습니다.',
        },
      },
    ],
  },
  {
    id: 'career_42_late_awakening_pivot',
    category: 'career',
    minAge: 40,
    maxAge: 48,
    priority: 78,
    title: (state) => `${formatKoreanNativeAgeBand(state.age)}, 멈춰 선 연봉과 뒤늦은 각성`,
    description: (state) =>
      `${state.age === 40 ? '마흔에 들어서' : '마흔을 넘기고'} 통장과 노후 자금을 계산해 보니 이대로는 은퇴가 빠듯합니다. 지금이라도 소득과 자산 구조를 바꿔야 할지 결단할 때입니다.`,
    condition: (state) => state.career !== 'student' && !state.flags.includes('late_awakening'),
    choices: [
      {
        id: 'late_retrain_and_invest',
        label: '야간 자격증과 체계적인 자산 배분 공부를 새로 시작하기',
        detail: '40대 대기만성 루트가 열립니다.',
        effect: {
          incomeDeltaMan: 800,
          statsDelta: { career: 7, literacy: 9, health: -4 },
          addFlags: ['late_awakening', 'pension_disciplined'],
          milestoneTag: '40대 재무 각성',
          outcomeText: '늦었다고 포기하지 않고 지출 구조와 투자 원칙을 처음부터 다시 세웠습니다.',
        },
      },
      {
        id: 'cut_living_cost_hard',
        label: '생활 고정비를 30% 줄여 저축률을 끌어올리기',
        detail: '가장 확실한 세후 수익을 만듭니다.',
        effect: (_state, market) => ({
          livingCostDeltaMan: -460,
          statsDelta: { literacy: 10, happiness: 2, health: 3 },
          addFlags: ['late_awakening'],
          outcomeText:
            market.year < 2015
              ? '불필요한 회비와 외식, 차 유지비를 정리하자 매년 수백만 원이 새로 남기 시작했습니다.'
              : '구독과 외식, 차 유지비를 정리하자 매년 수백만 원이 새로 남기 시작했습니다.',
        }),
      },
      {
        id: 'keep_current_pace',
        label: '무리한 변화 대신 지금의 평온한 일상을 지키기',
        detail: '건강과 행복을 우선합니다.',
        effect: {
          statsDelta: { happiness: 8, health: 7 },
          outcomeText: '숫자에 쫓기기보다 지금 누리는 일상의 만족을 소중히 여기기로 했습니다.',
        },
      },
      {
        id: 'debt_first_reboot_plan',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '상환표를 짜고 부업 소득을 빚 정리에 쏟기'
            : '고정 지출을 다듬고 부업 소득을 종잣돈에 모으기',
        detail: '부채 이자를 최우선으로 끊어내며 중반 가계를 재정비합니다.',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 1600,
            windfallCashMan: 650,
            statsDelta: { literacy: 9, career: 7, health: -1, happiness: 3 },
            addFlags: ['late_awakening', 'debt_rebuilder'],
            successText: '부업 수입과 비상금을 모아 비싼 대출부터 털어내며 흑자 가계의 발판을 만들었습니다.',
            noDebtText: '갚을 빚이 없어 부업으로 모은 현금을 그대로 비상금과 투자 기반으로 쌓았습니다.',
          }),
      },
    ],
  },
  {
    id: 'career_45_mba_or_cert',
    category: 'career',
    minAge: 30,
    maxAge: 45,
    priority: 52,
    title: '야간 대학원 및 전문 자격 과정 고민',
    description:
      '커리어 정체를 뚫기 위해 2년 과정의 야간 대학원이나 고급 자격 과정에 등록할지 고민됩니다. 학비가 만만치 않습니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'enroll_graduate',
        label: '학비를 투자해 야간 대학원에서 인맥과 전문성 쌓기',
        detail: '단기 현금은 줄지만 중장기 연봉 천장이 높아집니다.',
        effect: {
          cashDeltaMan: -1200,
          incomeMultiplier: 1.16,
          statsDelta: { career: 13, literacy: 2, health: -3, happiness: 2 },
          outcomeText: '퇴근 후 수업을 듣느라 고됐지만 업계 인맥과 높은 연봉 기회를 얻었습니다.',
        },
      },
      {
        id: 'self_cert_low_cost',
        label: (_state, market) =>
          market.year < 2005
            ? '저렴한 야간 실무 자격증만 알짜로 취득하기'
            : '저렴한 온라인 실무 자격증만 알짜로 취득하기',
        detail: '가성비 좋게 이력을 보강합니다.',
        effect: {
          cashDeltaMan: -180,
          incomeDeltaMan: 420,
          statsDelta: { career: 6, literacy: 4, happiness: 5, health: 4 },
          outcomeText: '큰돈을 들이지 않고도 실무에 바로 쓰이는 자격을 갖췄습니다.',
        },
      },
      {
        id: 'invest_tuition_instead',
        label: (state, market) => {
          const prefix = state.cashMan >= 1800 ? '학비 1800만 원을 그냥' : '학비로 나갈 여유 자금을';
          return market.year < 2000
            ? `${prefix} 대형주 분산 계좌에 묻어두기`
            : market.year < 2008
              ? `${prefix} 글로벌 인덱스 펀드에 묻어두기`
              : `${prefix} 글로벌 지수 ETF에 묻어두기`;
        },
        detail: '교육비 대신 자본 복리와 일상 체력을 택합니다.',
        effect: (state, market, ctx) => {
          const investCap = Math.min(1800, Math.max(400, state.cashMan));
          return resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: investCap,
            minBufferMan: 300,
            statsDelta: { literacy: 9, health: 3, happiness: 2 },
            successText: '학위 간판보다 현금을 분산 계좌에 일찍 넣는 쪽이 확실하다고 판단했습니다.',
          });
        },
      },
      {
        id: 'social_exec_network_mba',
        label: '동문 네트워크가 탄탄한 주말 경영 과정으로 인맥 자산 넓히기',
        detail: '사교성 기질이거나 높은 대인 만족도일 때 열리는 네트워크 투자 선택지입니다.',
        unlockLabel: '사교성 네트워크',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'social' || state.stats.happiness >= 76,
        effect: (state) => ({
          cashDeltaMan: -Math.min(state.cashMan, 800),
          incomeDeltaMan: 450,
          statsDelta: { career: 8, literacy: 3, happiness: 7, health: -1 },
          addFlags: ['angel_backer'],
          outcomeText: '주말 경영 과정에서 다양한 업계 대표와 임원을 만나 사업과 투자 시야가 넓어졌습니다.',
        }),
      },
    ],
  },
  {
    id: 'career_48_executive_gate',
    category: 'career',
    minAge: 46,
    maxAge: 53,
    priority: 74,
    title: '임원 승진 후보 심사',
    description:
      '오랜 회사 생활 끝에 임원 승진 후보 명단에 올랐습니다. 달면 연봉이 두 배 가까이 뛰지만 계약직 신분으로 매년 실적 평가를 받습니다.',
    condition: (state) =>
      (state.career === 'conglomerate' || state.career === 'tech_it') && state.stats.career >= 62,
    choices: [
      {
        id: 'accept_executive',
        label: '임원 승진을 받아들여 마지막 고소득 구간 달리기',
        detail: '단기간에 은퇴 자금을 크게 불리지만 건강 소모가 큽니다.',
        effect: {
          setCareerTitle: '기업 임원',
          incomeMultiplier: 1.24,
          windfallCashMan: 1400,
          statsDelta: { career: 11, health: -5, happiness: 2 },
          milestoneTag: '기업 임원 승진',
          outcomeText: '별을 달고 높은 보상을 받았습니다. 짧은 임기 동안 은퇴 자금을 집중 축적합니다.',
        },
      },
      {
        id: 'stay_regular_staff',
        label: '계약직 임원 대신 정년 보장되는 부장급으로 길게 다니기',
        detail: '가늘고 길게 60세까지 안정적으로 완주합니다.',
        effect: {
          incomeMultiplier: 1.07,
          statsDelta: { health: 6, happiness: 6, literacy: 7 },
          outcomeText: '화려한 직함보다 정년까지 흔들리지 않는 현금흐름과 건강을 선택했습니다.',
        },
      },
      {
        id: 'negotiate_advisor_role',
        label: '전문위원 직군으로 전환해 스트레스를 줄이기',
        detail: '적당한 소득과 건강한 중후반을 지킵니다.',
        effect: {
          incomeMultiplier: 0.96,
          statsDelta: { health: 8, happiness: 8, literacy: 3 },
          outcomeText: '실적 압박에서 한 발 물러나 후배를 도우며 은퇴를 차분히 준비합니다.',
        },
      },
      {
        id: 'competitive_core_division_bid',
        label: '신규 핵심 사업부 본부장 자리까지 함께 요구하며 승진 수락하기',
        detail: '승부욕 기질일 때 열리는 최고 보상 승부 선택지입니다.',
        unlockLabel: '승부욕 승진',
        isSpecial: true,
        condition: (state) => state.profile.trait === 'competitive',
        effect: {
          incomeMultiplier: 1.32,
          windfallCashMan: 1850,
          statsDelta: { career: 15, health: -6, happiness: 3 },
          outcomeText: '가장 어려운 핵심 사업부를 직접 맡아 높은 성과급과 임원 연봉을 끌어냈습니다.',
        },
      },
    ],
  },
  {
    id: 'career_51_early_retirement_package',
    category: 'career',
    minAge: 49,
    maxAge: 56,
    priority: 80,
    title: (state) =>
      state.age < 50 ? '40대 후반 명예퇴직 위로금 제안' : '50대 명예퇴직 위로금 제안',
    description:
      '회사에서 근속 연수에 따라 수억 원 가까운 명예퇴직 위로금을 내걸었습니다. 남을지, 목돈을 쥐고 제2의 일을 찾을지 결정해야 합니다.',
    condition: (state) =>
      state.career === 'conglomerate' ||
      state.career === 'tech_it' ||
      state.career === 'sme_office',
    choices: [
      {
        id: 'take_package_irp',
        label: (_state, market) =>
          market.year < 2012
            ? '명예퇴직을 수락하고 위로금을 정기예금과 배당주로 운용하기'
            : '명예퇴직을 수락하고 위로금을 IRP와 배당 계좌로 운용하기',
        detail: '퇴직소득세 감면과 현금흐름을 확보하며 가벼운 일로 옮깁니다.',
        effect: {
          setCareer: 'freelancer',
          setCareerTitle: '독립 경력 컨설턴트',
          windfallCashMan: 3600,
          usStockDeltaMan: 1200,
          incomeMultiplier: 0.58,
          statsDelta: { health: 6, happiness: 5, literacy: 6, career: -4 },
          addFlags: ['pension_disciplined', 'dividend_builder'],
          milestoneTag: '명예퇴직과 2막 시작',
          outcomeText: '위로금을 성급히 창업에 쓰지 않고 연금과 배당 자산에 나눠 담아 안정을 잡았습니다.',
        },
      },
      {
        id: 'stay_until_60',
        label: '거절하고 정년 60세까지 끝까지 회사에 남기',
        detail: '고정 급여와 직장 복지 방패를 끝까지 유지합니다.',
        effect: {
          incomeMultiplier: 1.04,
          statsDelta: { career: 8, health: 2, happiness: 4, literacy: 2 },
          outcomeText: '자리가 조금 불편해져도 정년까지 들어오는 고정 급여가 가장 든든했습니다.',
        },
      },
      {
        id: 'take_package_cafe',
        label: (_state, market) =>
          market.year < 1985
            ? '퇴직금으로 동네 분식점이나 개인 점포 창업하기'
            : '퇴직금으로 동네 카페나 치킨 프랜차이즈 창업하기',
        detail: '경쟁이 치열해 자칫 퇴직금을 크게 까먹을 위험이 큽니다.',
        effect: (state, _market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_51_early_retirement_package',
            choiceId: 'take_package_cafe',
            successProb: state.stats.literacy >= 68 ? 0.45 : 0.24,
            ctx,
            preview: {
              setCareer: 'freelancer',
              setCareerTitle: '자영업 사장님',
              windfallCashMan: 1400,
              debtDeltaMan: 600,
              incomeMultiplier: 0.96,
              statsDelta: { career: 10, literacy: 4, health: -2, happiness: 6 },
            },
            success: {
              setCareer: 'freelancer',
              setCareerTitle: '자영업 사장님',
              windfallCashMan: 2800,
              incomeMultiplier: 1.02,
              statsDelta: { career: 10, literacy: 4, health: -2, happiness: 7 },
              outcomeText: '상권과 임대료를 철저히 따져 소규모 매장을 열었고 초기 비용을 뺀 뒤에도 무난히 수익을 냈습니다.',
            },
            failure: {
              setCareer: 'freelancer',
              setCareerTitle: '자영업 사장님',
              cashDeltaMan: -2800,
              debtDeltaMan: 1000,
              incomeMultiplier: 0.65,
              statsDelta: { career: 3, health: -5, happiness: -4, literacy: 4 },
              outcomeText: '인테리어와 권리금 부담이 생각보다 커 퇴직금 상당 부분을 날리고 말았습니다.',
            },
          }),
      },
      {
        id: 'take_package_rural_reset',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '명예퇴직금으로 빚을 정리하고 소도시로 내려가기'
            : '명예퇴직금을 쥐고 생활비 적은 소도시로 내려가기',
        detail: '고정비를 크게 낮추고 건강한 지방 노후를 일찍 시작합니다.',
        effect: (state) => ({
          setCareer: 'freelancer',
          setCareerTitle: '소도시 귀촌 생활인',
          setRegion: 'rural_town',
          windfallCashMan: 3200,
          incomeMultiplier: 0.52,
          livingCostDeltaMan: -340,
          statsDelta: { health: 8, happiness: 8, literacy: 3, career: -5 },
          addFlags: ['rural_homestead'],
          milestoneTag: state.age < 50 ? '40대 후반 소도시 귀촌' : '50대 소도시 귀촌 전환',
          outcomeText: '명예퇴직금으로 숨통을 트고 생활비 부담이 적은 소도시에서 여유로운 새 일상을 열었습니다.',
        }),
      },
    ],
  },
  {
    id: 'career_54_second_act_consulting',
    category: 'career',
    minAge: 52,
    maxAge: 58,
    priority: 64,
    title: (state) => `${formatDecadeSubBand(state.age)} 경력 살린 자문과 강의`,
    description:
      '수십 년간 쌓은 현장 경험을 들려 달라는 업계 자문과 대학 특강 의뢰가 들어옵니다.',
    condition: (state) => state.career !== 'student',
    choices: [
      {
        id: 'accept_advisory',
        label: '주 2회 자문과 특강으로 은퇴 후 일거리 만들기',
        detail: '소소한 소득과 사회적 활력을 동시에 얻습니다.',
        effect: {
          incomeDeltaMan: 1050,
          statsDelta: { happiness: 9, career: 7, health: 3 },
          outcomeText: '은퇴 뒤에도 나를 찾는 곳이 있다는 사실이 큰 자부심이 되었습니다.',
        },
      },
      {
        id: 'mentor_juniors_free',
        label: '후배 멘토링과 봉사에 시간을 나누기',
        detail: '마음의 평온과 행복감이 크게 높아집니다.',
        effect: {
          statsDelta: { happiness: 12, health: 7 },
          outcomeText: '경험을 나누며 돈으로 살 수 없는 보람을 느꼈습니다.',
        },
      },
      {
        id: 'focus_retirement_portfolio',
        label: '외부 활동 대신 은퇴 자산 인출 계획 다듬기',
        detail: '금융감각과 노후 안정성이 높아집니다.',
        effect: {
          livingCostDeltaMan: -180,
          pensionDeltaMan: 140,
          statsDelta: { literacy: 13, health: 6, happiness: 5 },
          addFlags: ['pension_disciplined'],
          outcomeText: '노후 연금과 저축 수령 순서를 정리해 세금 누수를 막았습니다.',
        },
      },
      {
        id: 'publish_industry_book_series',
        label: '현장 노하우를 책과 정기 강연 시리즈로 묶어 출간하기',
        detail: '저술 이력이나 금융감각 64 이상일 때 열리는 지식 자산화 선택지입니다.',
        unlockLabel: '지식 저술 해금',
        isSpecial: true,
        condition: (state) =>
          state.flags.includes('knowledge_author') || state.stats.literacy >= 64,
        effect: {
          windfallCashMan: 800,
          incomeDeltaMan: 450,
          statsDelta: { literacy: 7, career: 6, happiness: 5, health: 0 },
          addFlags: ['knowledge_author'],
          outcomeText: '수십 년 실무 기록을 책과 정기 강연으로 묶어 은퇴 뒤에도 찾는 이름을 남겼습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_skill_upgrade',
    category: 'career',
    minAge: 25,
    maxAge: 55,
    priority: 30,
    title: '업계 새 표준 기술과 자격 갱신',
    description:
      '일하는 분야에 새로운 규정과 기술 도구가 도입되어 주말 시간을 내어 배워야 할지 고민됩니다.',
    condition: (state) => state.career !== 'student',
    choices: [
      {
        id: 'learn_new_standard',
        label: '주말 두 달을 투자해 새 실무 역량 익히기',
        detail: '연봉 협상력과 커리어 수명이 늘어납니다.',
        effect: {
          incomeDeltaMan: 450,
          statsDelta: { career: 8, literacy: 2, health: -2 },
          outcomeText: '새 도구를 능숙하게 다루게 되면서 회사 내 입지가 한층 단단해졌습니다.',
        },
      },
      {
        id: 'share_study_group',
        label: '동료들과 스터디를 만들어 함께 공부하기',
        detail: '실력과 인맥을 함께 얻습니다.',
        effect: {
          incomeDeltaMan: 300,
          statsDelta: { career: 6, happiness: 6, literacy: 2 },
          outcomeText: '함께 공부한 동료들이 훗날 좋은 이직 정보와 조언을 나누는 인맥이 되었습니다.',
        },
      },
      {
        id: 'rest_weekends',
        label: '주말만큼은 일 생각을 접고 체력 충전하기',
        detail: '건강과 행복을 지킵니다.',
        effect: {
          statsDelta: { health: 5, happiness: 5 },
          outcomeText: '완전히 쉬고 나니 월요일 출근길 발걸음이 한결 가벼워졌습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_boss_conflict',
    category: 'career',
    minAge: 24,
    maxAge: 50,
    priority: 32,
    title: '상사와의 업무 방식 충돌',
    description:
      '새로 온 부서장과 일하는 방식이 맞지 않아 회의 때마다 스트레스가 쌓입니다.',
    condition: (state) =>
      state.career !== 'student' &&
      state.career !== 'startup_founder' &&
      state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'request_team_transfer',
        label: '사내 공모로 다른 성장 부서로 이동하기',
        detail: '스트레스를 끊고 새 경력을 쌓습니다.',
        effect: {
          statsDelta: { happiness: 6, career: 4, health: 3 },
          outcomeText: '부서를 옮기자 숨통이 트였고 새로운 업무 환경에서 안정을 찾았습니다.',
        },
      },
      {
        id: 'focus_data_proof',
        label: '감정을 빼고 문서와 숫자로만 소통하기',
        detail: '프로다운 평판을 얻습니다.',
        effect: {
          incomeDeltaMan: 320,
          statsDelta: { career: 8, literacy: 4, health: -2 },
          outcomeText: '객관적인 결과물로 말하자 불필요한 간섭이 눈에 띄게 줄었습니다.',
        },
      },
      {
        id: 'use_stress_for_exit',
        label: '이 스트레스를 종잣돈 저축 동력으로 삼기',
        detail: '경제적 자유를 향한 의지가 강해집니다.',
        effect: {
          livingCostDeltaMan: -180,
          statsDelta: { literacy: 8, happiness: -1, health: -1 },
          outcomeText: '언제든 떠날 수 있는 자산이 최고의 방패라는 생각으로 소비를 줄였습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_patent_award',
    category: 'career',
    minAge: 28,
    maxAge: 54,
    priority: 42,
    title: '사내 아이디어 공모와 업무 개선 포상',
    description:
      '오래된 비효율 업무를 개선할 아이디어가 떠올랐습니다. 제안서를 써서 사내 공모에 낼지 고민됩니다.',
    condition: (state) => state.career !== 'student',
    choices: [
      {
        id: 'submit_proposal',
        label: '데이터를 붙여 정식 개선안 제출하기',
        detail: '포상금과 사내 평판이 올라갑니다.',
        effect: {
          windfallCashMan: 260,
          incomeDeltaMan: 220,
          statsDelta: { career: 8, happiness: 5 },
          outcomeText: '개선안이 채택되어 포상금을 받았고 연말 고과에도 크게 반영되었습니다.',
        },
      },
      {
        id: 'use_for_personal_efficiency',
        label: '내 업무 자동화에만 조용히 써서 퇴근 시간 앞당기기',
        detail: '남는 시간에 투자 공부와 휴식을 챙깁니다.',
        effect: {
          statsDelta: { literacy: 5, health: 5, happiness: 4 },
          outcomeText: '업무 시간을 아껴 건강 관리와 투자 리서치에 투자했습니다.',
        },
      },
      {
        id: 'coauthor_with_junior',
        label: '후배와 공동 제안해 팀 성과로 나누기',
        detail: '신뢰와 인맥이 탄탄해집니다.',
        effect: {
          windfallCashMan: 140,
          statsDelta: { happiness: 8, career: 5, health: 2 },
          outcomeText: '공을 나누는 리더십으로 동료들의 두터운 신뢰를 얻었습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_industry_boom',
    category: 'career',
    minAge: 26,
    maxAge: 55,
    priority: 35,
    title: '소속 업종 호황과 특별 인센티브',
    description:
      '경기가 살아나면서 회사 실적이 크게 뛰었습니다. 예년보다 두둑한 특별 격려금이 지급됩니다.',
    condition: (state, market) =>
      market.regime === 'expansion' &&
      state.career !== 'student' &&
      state.career !== 'public_servant',
    choices: [
      {
        id: 'invest_incentive_global',
        label: '특별 격려금 전액을 해외 대형주와 지수에 넣기',
        detail: '호황기 소득을 장기 자본으로 전환합니다.',
        effect: {
          windfallCashMan: 500,
          usStockDeltaMan: 500,
          statsDelta: { literacy: 10, career: 3, happiness: 1 },
          addFlags: ['us_stock_believer'],
          outcomeText: '월급이 잘 나올 때 자산을 쌓아 두어야 불황을 버틴다는 원칙을 지켰습니다.',
        },
      },
      {
        id: 'paydown_mortgage_or_debt',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '대출 원금 일부를 중도 상환하기'
            : '격려금 전액을 비상 예금에 묶어 두기',
        detail: '이자 부담을 낮춰 가계 구조를 탄탄하게 만듭니다.',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 650,
            windfallCashMan: 550,
            statsDelta: { literacy: 5, career: 6, happiness: 3, health: 2 },
            successText: '호황기 격려금으로 빚을 줄여 두어 향후 금리 변동기에도 버틸 여력을 만들었습니다.',
            noDebtText: '갚을 대출이 없어 특별 격려금을 비상금 통장에 고스란히 넣어 두었습니다.',
          }),
      },
      {
        id: 'family_upgrade_gift',
        label: '절반은 저축하고 절반은 가족 선물과 여행에 쓰기',
        detail: '행복과 저축의 균형을 맞춥니다.',
        effect: {
          windfallCashMan: 320,
          statsDelta: { happiness: 11, health: 7 },
          outcomeText: '가족과 기쁨을 나누면서도 절반은 안전하게 계좌에 쌓았습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_wage_freeze',
    category: 'career',
    minAge: 27,
    maxAge: 54,
    priority: 34,
    title: '물가는 오르는데 연봉은 동결된 해',
    description:
      '회사 사정이 빠듯해져 올해 전 직원 연봉이 동결되었습니다. 실질 소득이 줄어드는 느낌입니다.',
    condition: (state, market) =>
      (market.regime === 'sideways' || market.regime === 'rate_shock' || market.regime === 'correction') &&
      state.career !== 'student' &&
      state.career !== 'fulltime_trader' &&
      state.career !== 'retired',
    choices: [
      {
        id: 'tighten_budget_keep_dca',
        label: '생활비를 줄여 월 적립 투자액만은 끝까지 유지하기',
        detail: '불황기에도 적립을 멈추지 않습니다.',
        effect: {
          livingCostDeltaMan: -240,
          statsDelta: { literacy: 9, happiness: 1, health: 1 },
          outcomeText: '허리띠를 졸라매더라도 매달 투자 자동이체만은 끄지 않았습니다.',
        },
      },
      {
        id: 'hunt_external_offer',
        label: '업황이 좋은 타 업종으로 이직 기회 탐색하기',
        detail: '소득 정체를 정면 돌파합니다.',
        effect: {
          incomeMultiplier: 1.13,
          statsDelta: { career: 9, health: -2, happiness: 1 },
          addFlags: ['job_hopper'],
          outcomeText: '더 성장하는 산업으로 자리를 옮겨 연봉 정체 구간을 돌파했습니다.',
        },
      },
      {
        id: 'use_quiet_year_rest',
        label: '일 욕심을 조금 내려놓고 건강과 가족에 집중하기',
        detail: '체력과 마음의 여유를 회복합니다.',
        effect: {
          statsDelta: { health: 6, happiness: 6 },
          outcomeText: '조급해하지 않고 쉬어 가는 해로 삼으며 다음 기회를 준비했습니다.',
        },
      },
    ],
  },
  {
    id: 'career_57_pre_retirement_bridge',
    category: 'career',
    minAge: 56,
    maxAge: 58,
    priority: 72,
    title: '은퇴를 앞둔 임금피크제 진입',
    description:
      '정년을 몇 년 앞두고 임금피크제가 적용되어 연봉이 단계적으로 줄어듭니다. 은퇴 후 현금흐름 예행연습을 할 때입니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'practice_retirement_budget',
        label: '줄어든 급여에 맞춰 미리 은퇴 생활비로 살아보기',
        detail: '은퇴 충격을 크게 줄입니다.',
        effect: {
          livingCostDeltaMan: -320,
          statsDelta: { literacy: 6, happiness: 6, health: 5 },
          addFlags: ['pension_disciplined'],
          outcomeText: '미리 단출한 생활비에 적응하니 은퇴가 두렵지 않게 되었습니다.',
        },
      },
      {
        id: 'max_pension_tax_credit',
        label: (_state, market) =>
          market.year < 1994
            ? '남은 근로소득 기간에 장기 저축과 노후 자금을 꽉 채우기'
            : market.year < 2012
              ? '남은 근로소득 기간에 개인연금 저축 한도를 꽉 채우기'
              : '남은 근로소득 기간에 연금저축과 IRP 한도를 꽉 채우기',
        detail: '세액공제와 노후 연금을 마지막까지 끌어올립니다.',
        effect: (state, market, ctx) => ({
          ...resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 700,
            minBufferMan: 450,
            statsDelta: { literacy: 10, career: 4, happiness: 3 },
            addFlags: ['pension_disciplined'],
            successText: '마지막 절세 혜택을 빠짐없이 챙겨 은퇴 계좌를 알차게 채웠습니다.',
          }),
          windfallCashMan: 220,
        }),
      },
      {
        id: 'take_light_hobby_cert',
        label: '퇴직 후 즐길 취미와 소일거리 자격증 따기',
        detail: '건강하고 활기찬 60대를 준비합니다.',
        effect: {
          cashDeltaMan: -200,
          statsDelta: { happiness: 9, health: 6 },
          outcomeText: '은퇴 후 매일 아침 일어날 이유를 미리 만들어 두었습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_network_dinner',
    category: 'career',
    minAge: 26,
    maxAge: 56,
    priority: 22,
    title: '업계 선후배 교류 모임 초대',
    description:
      '다른 회사에서 일하는 업계 동료들이 분기별 정보 교류 모임에 초대했습니다.',
    condition: (state) => state.career !== 'student',
    choices: [
      {
        id: 'attend_active_network',
        label: '적극 참여해 업계 연봉과 사업 흐름 파악하기',
        detail: '커리어 정보력과 인맥이 늘어납니다.',
        effect: {
          cashDeltaMan: -80,
          incomeDeltaMan: 250,
          statsDelta: { career: 6, happiness: 5 },
          outcomeText: '우물 안 개구리에서 벗어나 내 경력의 적정 가치를 알게 되었습니다.',
        },
      },
      {
        id: 'host_invest_study',
        label: '모임 안에서 기업 분석 독서 모임 제안하기',
        detail: '금융감각과 좋은 동료들을 함께 얻습니다.',
        effect: {
          statsDelta: { literacy: 7, happiness: 5 },
          outcomeText: '단타 정보 대신 기업 분석을 나누는 든든한 공부 모임이 생겼습니다.',
        },
      },
      {
        id: 'skip_save_energy',
        label: '퇴근 후 체력을 아껴 집에서 운동하고 쉬기',
        detail: '건강을 챙깁니다.',
        effect: {
          statsDelta: { health: 6, happiness: 3 },
          outcomeText: '억지 모임을 줄이고 나만의 저녁 루틴을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_freelance_boom',
    category: 'career',
    minAge: 28,
    maxAge: 57,
    priority: 66,
    title: '프리랜서 대형 고객사 장기 계약 제안',
    description:
      '작업 실력을 인정받아 큰 고객사에서 1년 단위 장기 계약을 제안했습니다. 수익은 확실하지만 혼자 감당하기엔 물량이 큽니다.',
    condition: (state) => state.career === 'freelancer',
    choices: [
      {
        id: 'hire_partner_scale',
        label: '신뢰할 동료와 협업해 단가와 물량을 함께 키우기',
        detail: '소득이 한 단계 점프합니다.',
        effect: {
          cashDeltaMan: -500,
          incomeMultiplier: 1.18,
          statsDelta: { career: 6, literacy: 9, happiness: 2, health: -2 },
          outcomeText: '혼자 일하는 한계를 넘어 협업 체계를 만들며 수익이 크게 늘었습니다.',
        },
      },
      {
        id: 'handle_alone_sprint',
        label: '외주비를 아껴 순수익을 최대화하도록 직접 처리하기',
        detail: '목돈은 쥐지만 건강을 많이 씁니다.',
        effect: {
          windfallCashMan: 2200,
          incomeMultiplier: 1.12,
          statsDelta: { health: -4, career: 12, happiness: 0 },
          outcomeText: '통장은 두둑해졌지만 허리와 눈 피로가 크게 쌓였습니다.',
        },
      },
      {
        id: 'negotiate_smaller_scope',
        label: '핵심 구간만 맡는 대신 시간당 단가를 높여 계약하기',
        detail: '여유 시간과 수익성을 모두 챙깁니다.',
        effect: {
          incomeMultiplier: 1.06,
          statsDelta: { health: 9, happiness: 9, literacy: 3, career: 1 },
          outcomeText: '덜 일하고 더 효율적으로 버는 프리랜서 운영 방식을 터득했습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_career_break',
    category: 'career',
    minAge: 31,
    maxAge: 49,
    priority: 38,
    title: '6개월 무급 안식휴가 기회',
    description:
      '오래 일한 직원에게 주어지는 6개월 안식휴가를 쓸 수 있게 되었습니다. 월급은 멈추지만 삶을 돌아볼 귀한 시간입니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'take_sabbatical_recharge',
        label: '비상금으로 6개월 쉬며 건강과 가족 시간 채우기',
        detail: '건강과 행복이 크게 회복됩니다.',
        effect: {
          cashDeltaMan: -1600,
          statsDelta: { health: 10, happiness: 9, career: -2 },
          outcomeText: '번아웃 직전에서 숨을 고르며 남은 20년을 뛸 체력을 되찾았습니다.',
        },
      },
      {
        id: 'sabbatical_study_invest',
        label: '두 달만 쉬면서 투자 전략과 노후 설계 완성하기',
        detail: '금융감각과 휴식을 함께 챙깁니다.',
        effect: {
          cashDeltaMan: -550,
          statsDelta: { literacy: 9, health: 5, happiness: 5 },
          outcomeText: '차분히 계좌와 인생 목표를 점검하며 흔들리지 않는 기준을 세웠습니다.',
        },
      },
      {
        id: 'skip_sabbatical_earn',
        label: '휴가 대신 계속 근무하며 저축 속도 유지하기',
        detail: '현금흐름을 끊기지 않게 지킵니다.',
        effect: {
          windfallCashMan: 650,
          incomeDeltaMan: 420,
          statsDelta: { career: 10, literacy: 3, happiness: 1, health: -2 },
          outcomeText: '복리 가속 구간을 놓치지 않기 위해 묵묵히 자리를 지키며 성과급을 챙겼습니다.',
        },
      },
    ],
  },
  {
    id: 'career_23_student_loan_repay',
    category: 'career',
    minAge: 23,
    maxAge: 29,
    priority: 76,
    title: '첫 월급과 학자금 대출 상환 개시',
    description:
      '취업 후 학자금 대출 상환 통지서가 날아왔습니다. 저금리 대출을 천천히 갚을지, 한 번에 털어낼지 정해야 합니다.',
    condition: (state) => state.career !== 'student' && state.flags.includes('student_loan') && state.otherDebtMan > 0,
    choices: [
      {
        id: 'repay_fast_clean',
        label: '초반 2년 동안 보너스를 몰아 빚부터 끝내기',
        detail: '부채 없는 가벼운 출발선을 만듭니다.',
        effect: (state) => {
          const pay = Math.min(state.cashMan, state.otherDebtMan, 1000);
          const cleared = state.otherDebtMan - pay <= 100;
          return {
            cashDeltaMan: -pay,
            debtDeltaMan: -pay,
            livingCostDeltaMan: pay > 0 ? -60 : 0,
            statsDelta: { happiness: 7, health: 4, literacy: 2 },
            removeFlags: cleared ? ['student_loan'] : [],
            outcomeText:
              pay === 0
                ? '당장 여윳돈이 부족해 목돈 상환은 미뤘지만 보너스가 생길 때마다 갚아 나갈 계획을 세웠습니다.'
                : cleared
                  ? '학자금 빚을 빠르게 정리하자 매달 저축하는 속도가 확 붙었습니다.'
                  : '보너스를 모아 학자금 원금 일부를 먼저 덜어내자 매달 이자 부담이 한결 가벼워졌습니다.',
          };
        },
      },
      {
        id: 'min_repay_invest_spread',
        label: '저금리 학자금은 최소 상환하고 여유 자금은 지수 투자하기',
        detail: '금리 차이를 활용하는 전략입니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 500,
            minBufferMan: 50,
            statsDelta: { literacy: 12, career: 5, happiness: 2 },
            addFlags: ['us_stock_believer'],
            successText: '대출 금리보다 기대수익이 높은 장기 분산 자산에 먼저 씨앗을 뿌렸습니다.',
          }),
      },
      {
        id: 'standard_schedule',
        label: '자동이체로 정해진 일정대로 천천히 갚기',
        detail: '일상 여유와 커리어 집중 시간을 지킵니다.',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 350,
            statsDelta: { career: 8, happiness: 5, health: 4 },
            successText: '무리하지 않고 월급에서 조금씩 떼어 내며 안정적으로 갚아 나갑니다.',
          }),
      },
      {
        id: 'structured_debt_payoff_account',
        label: '생활비 절반을 고정 상환 계좌로 분리해 빚 청산 속도 높이기',
        detail: '신중함 기질이나 아르바이트 경험이 있을 때 열리는 상환 가속 선택지입니다.',
        unlockLabel: '상환 가속 해금',
        isSpecial: true,
        condition: (state) =>
          state.flags.includes('teen_part_time') || state.profile.trait === 'cautious',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 1200,
            statsDelta: { literacy: 8, career: 5, happiness: 4, health: 3 },
            addFlags: ['debt_rebuilder', 'allowance_ledger'],
            successText: '급여에서 상환 자금을 먼저 분리해 예상보다 2년 빠르게 학자금 빚을 덜어냈습니다.',
            noDebtText: '남은 학자금 빚이 없어 상환 예정 자금을 비상금과 적립 계좌로 돌렸습니다.',
          }),
      },
    ],
  },
  {
    id: 'career_26_company_closure_sme',
    category: 'career',
    minAge: 25,
    maxAge: 42,
    priority: 60,
    title: '거래처 부도와 중소기업 위기',
    description:
      '다니던 회사의 핵심 거래처가 부도를 내며 급여가 밀릴 조짐이 보입니다. 빠르게 움직여야 할 순간입니다.',
    condition: (state) => state.career === 'sme_office',
    choices: [
      {
        id: 'move_larger_company',
        label: '미련 없이 이직을 준비해 더 탄탄한 회사로 옮기기',
        detail: '위기를 계기로 연봉과 회사 안정성을 높입니다.',
        effect: (_state, market) => ({
          setCareer: 'tech_it',
          setCareerTitle: market.year < 1998 ? '중견 기업 경력직' : '중견 IT 경력직',
          incomeMultiplier: 1.14,
          statsDelta: { career: 8, literacy: 5, happiness: 3, health: -1 },
          addFlags: ['job_hopper'],
          outcomeText: '빠르게 결단해 탄탄한 회사로 이직하며 오히려 커리어가 한 단계 올라섰습니다.',
        }),
      },
      {
        id: 'stay_save_company',
        label: '대표와 함께 새 거래처를 뚫어 위기를 돌파하기',
        detail: '성공하면 핵심 임원 후보로 인정받지만 실패하면 급여가 줄어듭니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_26_company_closure_sme',
            choiceId: 'stay_save_company',
            successProb:
              0.42 +
              (state.stats.career >= 60 ? 0.14 : 0) +
              (market.regime === 'crash' ? -0.15 : 0),
            ctx,
            preview: {
              windfallCashMan: 1000,
              cashDeltaMan: -1000,
              highRiskDeltaMan: 1000,
              incomeMultiplier: 1.15,
              statsDelta: { career: 10, literacy: 4, happiness: 2, health: -3 },
            },
            success: {
              windfallCashMan: 1200,
              cashDeltaMan: -1200,
              highRiskDeltaMan: 1200,
              incomeMultiplier: 1.2,
              statsDelta: { career: 11, literacy: 5, happiness: 3, health: -3 },
              outcomeText: '밤낮으로 뛰어 신규 계약을 따내며 회사 지분 성과급과 함께 핵심 인물로 자리 잡았습니다.',
            },
            failure: {
              incomeMultiplier: 0.86,
              statsDelta: { career: 3, health: -6, happiness: -5 },
              outcomeText: '끝내 거래처를 채우지 못해 회사가 축소되며 급여가 깎이고 말았습니다.',
            },
          }),
      },
      {
        id: 'switch_public_prep',
        label: '비상금으로 1년 준비해 공기업 경력직으로 전환하기',
        detail: '고용 안정을 최우선으로 바꿉니다.',
        effect: {
          setCareer: 'public_servant',
          setCareerTitle: '공기업 경력직',
          cashDeltaMan: -350,
          incomeMultiplier: 0.96,
          statsDelta: { health: 9, happiness: 9, literacy: 3 },
          addFlags: ['public_track'],
          outcomeText: '불안한 민간 기업을 떠나 안정적인 공기업으로 자리를 옮겼습니다.',
        },
      },
    ],
  },
  {
    id: 'career_33_stock_option_vest',
    category: 'career',
    minAge: 30,
    maxAge: 48,
    priority: 64,
    title: '스톡옵션 행사와 세금 결정',
    description:
      '몇 년 전 받아 둔 회사 스톡옵션 행사 기간이 열렸습니다. 한꺼번에 행사하면 높은 소득세 구간에 걸립니다.',
    condition: (state, market) =>
      market.year >= 2000 && (state.career === 'tech_it' || state.career === 'conglomerate'),
    choices: [
      {
        id: 'split_exercise_tax',
        label: '세금 구간을 계산해 2년에 걸쳐 분할 행사하기',
        detail: '세금을 크게 아끼고 분산 자산으로 옮깁니다.',
        effect: {
          windfallCashMan: 1600,
          usStockDeltaMan: 900,
          statsDelta: { literacy: 8, career: 3, happiness: 3 },
          outcomeText: '세무 기준을 꼼꼼히 따져 분할 행사한 덕분에 세금을 아끼고 분산 자산으로 옮겼습니다.',
        },
      },
      {
        id: 'hold_for_bigger_upside',
        label: '회사가 더 클 거라 믿고 전부 그대로 보유하기',
        detail: '시장 상황에 따라 큰 이익이나 아쉬움이 갈립니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_33_stock_option_vest',
            choiceId: 'hold_for_bigger_upside',
            successProb: market.regime === 'expansion' ? 0.62 : 0.34,
            ctx,
            preview: {
              windfallCashMan: 1800,
              cashDeltaMan: -1800,
              highRiskDeltaMan: 1800,
              statsDelta: { career: 8, happiness: 5, literacy: 2 },
            },
            success: {
              windfallCashMan: 3600,
              cashDeltaMan: -3600,
              highRiskDeltaMan: 1800,
              krStockDeltaMan: 1800,
              statsDelta: { career: 8, happiness: 7, literacy: 2 },
              outcomeText: '상승장과 회사 실적 호조가 겹치며 행사 평가액이 크게 불어났습니다.',
            },
            failure: {
              windfallCashMan: 500,
              cashDeltaMan: -500,
              krStockDeltaMan: 500,
              statsDelta: { career: 4, literacy: 4, happiness: -3 },
              outcomeText: '주가가 조정을 받으며 분할 매도의 중요성을 몸으로 배웠습니다.',
            },
          }),
      },
      {
        id: 'exercise_pay_mortgage',
        label: (state) =>
          state.otherDebtMan + state.mortgageDebtMan > 0
            ? '행사 수익으로 가계 대출부터 정리하기'
            : '행사 수익을 비상 예금으로 따로 굳히기',
        detail: '마음의 짐과 이자 비용을 단숨에 낮춥니다.',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 1800,
            windfallCashMan: 1600,
            statsDelta: { happiness: 9, health: 7, literacy: 4 },
            successText: '스톡옵션 행사 수익으로 빚을 크게 줄여 매달 가계 현금흐름이 여유로워졌습니다.',
            noDebtText: '갚을 빚이 없어 행사 수익을 비상금 통장에 그대로 쌓아 두었습니다.',
          }),
      },
    ],
  },
  {
    id: 'career_44_midlife_career_review',
    category: 'career',
    minAge: 42,
    maxAge: 52,
    priority: 30,
    title: (state) => `${formatKoreanNativeAgeBand(state.age)}, 커리어 중간 점검`,
    description:
      '입사 동기들이 하나둘 다른 길로 흩어집니다. 남은 직장 생활 10년을 어떤 전략으로 보낼지 정리할 시점입니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'retired',
    choices: [
      {
        id: 'deepen_niche_specialty',
        label: '아무나 대체 못 할 틈새 전문성을 더 파고들기',
        detail: '50대에도 몸값이 유지되는 무기를 만듭니다.',
        effect: {
          incomeMultiplier: 1.11,
          statsDelta: { career: 9, literacy: 4, happiness: 1 },
          outcomeText: '연차가 쌓일수록 오히려 가치가 높아지는 전문 영역을 구축했습니다.',
        },
      },
      {
        id: 'build_asset_second_salary',
        label: '근로소득 의존도를 줄이고 배당 현금흐름 키우기',
        detail: '제2의 월급 구조를 본격화합니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 700,
            minBufferMan: 600,
            statsDelta: { literacy: 9, happiness: 4 },
            addFlags: ['dividend_builder'],
            successText: '여유 현금을 배당 자산으로 옮겨 월급 외 현금흐름의 기반을 다졌습니다.',
          }),
      },
      {
        id: 'prioritize_health_stamina',
        label: '무리한 승진 욕심을 내려놓고 체력 관리에 집중하기',
        detail: '건강한 50대 완주를 준비합니다.',
        effect: {
          statsDelta: { health: 7, happiness: 6 },
          outcomeText: '끝까지 일하고 은퇴를 즐기려면 건강이 1순위라는 걸 실천했습니다.',
        },
      },
    ],
  },
  {
    id: 'career_29_startup_cofounder_conflict',
    category: 'career',
    minAge: 29,
    maxAge: 54,
    priority: 78,
    title: '공동창업자와의 경영 방향 갈등',
    description:
      '회사가 커지면서 수익 분배와 확장 속도를 두고 공동창업자와 의견이 크게 엇갈립니다.',
    condition: (state) => state.career === 'startup_founder',
    choices: [
      {
        id: 'buyout_partner_clean',
        label: '주주간 계약에 따라 지분을 정리하고 단독 경영하기',
        detail: '단기 자금은 나가지만 의사결정이 빨라집니다.',
        effect: {
          cashDeltaMan: -2000,
          incomeDeltaMan: 2200,
          statsDelta: { career: 10, literacy: 3, happiness: 3, health: -2 },
          outcomeText: '갈등을 길게 끌지 않고 깔끔히 정리해 회사 성장에 다시 집중했습니다.',
        },
      },
      {
        id: 'bring_external_coo',
        label: '전문 경영인을 영입해 역할을 투명하게 나누기',
        detail: '조직이 체계화되며 건강과 수익이 안정됩니다.',
        effect: {
          cashDeltaMan: -600,
          incomeDeltaMan: 1400,
          statsDelta: { health: 5, happiness: 4, career: 6 },
          outcomeText: '역할을 명확히 나누자 불필요한 마찰이 사라지고 실적이 안정되었습니다.',
        },
      },
      {
        id: 'compromise_steady',
        label: '무리한 확장 대신 안정적 현금 창출에 합의하기',
        detail: '리스크를 낮추고 꾸준히 이익을 나눕니다.',
        effect: {
          windfallCashMan: 900,
          statsDelta: { literacy: 9, happiness: 6, health: 5 },
          outcomeText: '욕심을 한 발 줄이고 흑자 경영 원칙에 합의하며 오래 가는 회사를 만들었습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_year_end_tax',
    category: 'career',
    minAge: 24,
    maxAge: 58,
    priority: 26,
    title: '13월의 월급 연말정산 시즌',
    description: (_state, market) =>
      market.year < 2006
        ? '연말정산 영수증과 공제 서류를 챙길 시기입니다. 항목을 꼼꼼히 챙기느냐에 따라 환급액이 크게 달라집니다.'
        : '연말정산 간소화 자료가 열렸습니다. 공제 항목을 꼼꼼히 챙기느냐에 따라 환급액이 크게 달라집니다.',
    condition: (state) => state.career !== 'student',
    choices: [
      {
        id: 'optimize_tax_reinvest',
        label: '연금 세액공제와 부양가족 공제를 꼼꼼히 챙겨 환급금 투자하기',
        detail: '세후 수익률을 확실히 끌어올립니다.',
        effect: {
          windfallCashMan: 120,
          usStockDeltaMan: 120,
          statsDelta: { literacy: 7, happiness: 3 },
          addFlags: ['pension_disciplined'],
          outcomeText: '연말정산 환급금을 받자마자 계좌에 넣어 복리 눈덩이에 보탰습니다.',
        },
      },
      {
        id: 'pay_extra_tax_learn',
        label: '서류 정리 시간 대신 본업 프로젝트에 집중하고 기본 신고로 끝내기',
        detail: '세금은 조금 더 내지만 업무 성과와 휴식을 챙깁니다.',
        effect: {
          cashDeltaMan: -150,
          incomeDeltaMan: 320,
          statsDelta: { career: 7, health: 4, literacy: 1 },
          outcomeText: '공제 서류에 매달리는 대신 본업 마감을 깔끔히 끝내고 다음 해 절세 계획을 메모했습니다.',
        },
      },
      {
        id: 'refund_family_dinner',
        label: '환급금으로 가족과 근사한 식사하고 나머지 저축하기',
        detail: '만족감과 저축을 함께 챙깁니다.',
        effect: {
          windfallCashMan: 60,
          statsDelta: { happiness: 7, health: 2 },
          outcomeText: '작은 환급금으로 가족과 식사를 나누며 한 해의 피로를 풀었습니다.',
        },
      },
    ],
  },
  {
    id: 'career_general_freelance_tax_vat',
    category: 'career',
    minAge: 27,
    maxAge: 57,
    priority: 52,
    title: '5월 종합소득세 신고의 달',
    description:
      '사업과 부업 소득이 늘면서 5월 종합소득세 고지서가 예상보다 크게 나왔습니다.',
    condition: (state) =>
      state.career === 'freelancer' ||
      state.career === 'startup_founder' ||
      state.flags.includes('side_hustler'),
    choices: [
      {
        id: 'hire_tax_accountant',
        label: (_state, market) =>
          market.year < 2008
            ? '세무사와 경비 처리를 체계화하고 소득공제 저축 챙기기'
            : '세무사와 경비 처리를 체계화하고 노란우산 공제 가입하기',
        detail: '합법적 절세로 매년 세후 소득을 지킵니다.',
        effect: {
          cashDeltaMan: -400,
          incomeDeltaMan: 460,
          statsDelta: { literacy: 6, career: 9, happiness: 1 },
          outcomeText: '세금 통장을 따로 분리하고 절세 제도를 활용해 현금흐름이 안정되었습니다.',
        },
      },
      {
        id: 'set_aside_tax_reserve',
        label: '앞으로 수입의 25%는 세금 통장에 자동 분리하기',
        detail: '세금 쇼크를 원천 차단합니다.',
        effect: {
          cashDeltaMan: -340,
          statsDelta: { literacy: 8, happiness: 5, health: 4 },
          outcomeText: '매달 세금을 미리 떼어 두니 5월에도 당황하지 않게 되었습니다.',
        },
      },
      {
        id: 'pay_with_emergency_fund',
        label: '비상금을 털어 급하게 세금을 납부하기',
        detail: '유동성이 잠시 빠듯해집니다.',
        effect: {
          cashDeltaMan: -280,
          statsDelta: { career: 3, health: 8, happiness: 9, literacy: 2 },
          outcomeText: '매출이 곧 내 돈이 아니라는 사실을 뼈저리게 배웠습니다.',
        },
      },
    ],
  },
  {
    id: 'career_31_mentor_ceo_talk',
    category: 'career',
    minAge: 29,
    maxAge: 53,
    priority: 40,
    title: '퇴임하는 부서장 선배가 건넨 핵심 자리 승계와 조언',
    description: (state) => {
      const cast = deriveLifeCast(state.profile);
      return `30년 근속을 마치고 떠나는 ${withParticle(cast.mentor, 'iGa')} 본인이 맡던 핵심 거래처 자리를 권하며, 끝까지 남는 건 돈과 실력 그리고 가족 시간이라 말합니다.`;
    },
    condition: (state) => state.career !== 'student' && state.career !== 'retired',
    choices: [
      {
        id: 'adopt_steady_saving',
        label: '직함 욕심은 덜고 연봉 인상분 70%를 자산 축적에 돌리기',
        detail: '소비 인플레이션을 막아 저축률을 끌어올립니다.',
        effect: {
          livingCostDeltaMan: -250,
          statsDelta: { literacy: 8, career: 2 },
          outcomeText: '소득이 늘어도 생활비를 천천히 올리니 저축률이 눈에 띄게 뛰었습니다.',
        },
      },
      {
        id: 'adopt_career_craft',
        label: '선배가 맡던 핵심 거래처와 까다로운 업무를 직접 이어받기',
        detail: '업무 강도는 높지만 대체 불가능한 실력과 소득이 쌓입니다.',
        effect: {
          incomeDeltaMan: 350,
          statsDelta: { career: 8 },
          outcomeText: '회사 명함이 없어져도 통할 실력을 쌓는 쪽으로 일하는 방식을 바꿨습니다.',
        },
      },
      {
        id: 'adopt_health_family',
        label: '선배가 후회한 가족 시간을 떠올리며 야근 보직은 정중히 사양하기',
        detail: '승진 속도는 늦추지만 건강과 가족 시간을 지킵니다.',
        effect: {
          statsDelta: { health: 7, happiness: 8 },
          outcomeText: '선배의 조언대로 주말마다 가족과 산책하는 시간을 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'career_46_regional_public_transfer',
    category: 'career',
    minAge: 34,
    maxAge: 52,
    priority: 74,
    title: (_state, market) =>
      market.year < 2013 ? '지방 지역 본부 발령과 사택 지원' : '지방 혁신도시 본사 이전과 발령',
    description: (_state, market) =>
      market.year < 2013
        ? '근무지나 관계사가 지방 산업 거점으로 확장하면서 사택 지원과 높은 이주 수당을 제시했습니다.'
        : '근무지나 관계사가 지방 혁신도시로 이전하면서 사택 지원과 높은 이주 수당을 제시했습니다.',
    condition: (state) =>
      (state.career === 'public_servant' ||
        state.career === 'conglomerate' ||
        state.career === 'tech_it') &&
      (state.currentRegion === 'seoul_gangnam' ||
        state.currentRegion === 'seoul_other' ||
        state.currentRegion === 'metro_suburb'),
    choices: [
      {
        id: 'move_regional_save_big',
        label: '지방으로 내려가 낮은 주거비로 자산을 빠르게 모으기',
        detail: '거주지가 지방으로 이동하며 저축 여력이 커집니다.',
        effect: {
          setRegion: 'regional_metro',
          windfallCashMan: 450,
          livingCostDeltaMan: -120,
          statsDelta: { health: 6, happiness: 4, literacy: 3 },
          outcomeText: '출퇴근 시간이 15분으로 줄고 생활비도 크게 내려가 저축 속도가 빨라졌습니다.',
        },
      },
      {
        id: 'stay_capital_commute',
        label: '수도권 가족 기반을 지키며 주말 통근으로 버티기',
        detail: '이동 피로는 쌓이지만 가족 생활권과 수도권 인맥을 지킵니다.',
        effect: {
          cashDeltaMan: -200,
          statsDelta: { health: 0, happiness: 10, literacy: 5 },
          outcomeText: '이동 피로는 컸지만 가족의 학교와 수도권 생활권을 그대로 지켜냈습니다.',
        },
      },
      {
        id: 'transfer_seoul_branch',
        label: '서울 잔류 부서로 보직을 바꿔 기회를 이어가기',
        detail: '커리어 접근성을 지킵니다.',
        effect: {
          incomeDeltaMan: 560,
          statsDelta: { career: 11, literacy: 5, health: 1, happiness: 4 },
          outcomeText: '서울 지사 핵심 보직으로 이동해 생활 기반과 경력을 모두 지켰습니다.',
        },
      },
    ],
  },
  {
    id: 'career_25_certification_bonus',
    category: 'career',
    minAge: 23,
    maxAge: 36,
    priority: 28,
    title: '사내 직무 자격증 수당 제도',
    description:
      '회사에서 관련 전문 자격증을 취득하면 매달 자격 수당과 승진 가점을 주는 제도를 새로 만들었습니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'get_cert_fast',
        label: '석 달 집중 공부해 자격증과 매달 수당 챙기기',
        detail: '고정 소득과 역량이 함께 올라갑니다.',
        effect: {
          incomeDeltaMan: 260,
          statsDelta: { career: 7, health: -2 },
          outcomeText: '퇴근 후 꾸준히 공부해 합격했고 매달 고정 수당이 붙기 시작했습니다.',
        },
      },
      {
        id: 'get_finance_cert',
        label: '직무 대신 자산관리 금융 자격 공부에 시간 쓰기',
        detail: '투자 감각이 크게 올라갑니다.',
        effect: {
          statsDelta: { literacy: 9, career: 2 },
          outcomeText: '채권과 세금, 자산 배분 이론을 체계적으로 정리하는 계기가 되었습니다.',
        },
      },
      {
        id: 'skip_enjoy_youth',
        label: '시험 공부 대신 운동과 취미로 활력 찾기',
        detail: '건강과 행복을 챙깁니다.',
        effect: {
          statsDelta: { health: 6, happiness: 6 },
          outcomeText: '퇴근 후 여유를 지키며 번아웃 없이 직장 생활을 이어갔습니다.',
        },
      },
    ],
  },
  {
    id: 'career_35_fulltime_trader_bull',
    category: 'career',
    minAge: 31,
    maxAge: 57,
    priority: 88,
    title: '전업 투자자 대세 상승장의 유혹',
    description:
      '보유 종목들이 연일 신고가를 쓰며 1년 만에 수억 원의 평가이익이 쌓였습니다. 주변에서 지인 자금을 맡아 달라는 부탁까지 옵니다.',
    condition: (state, market) =>
      state.career === 'fulltime_trader' &&
      (market.regime === 'expansion' || market.kospiPct >= 10 || market.usStockKrwPct >= 12),
    choices: [
      {
        id: 'refuse_others_lock_gains',
        label: '남의 돈은 절대 안 받고 내 이익 일부를 현금화하기',
        detail: '전업 투자자의 생존 원칙을 지킵니다.',
        effect: {
          setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 40, highRiskPct: 5 },
          statsDelta: { literacy: 8, happiness: 7, health: 4 },
          addFlags: ['scam_cautious'],
          outcomeText: '상승장일수록 자만을 경계하며 수익 일부를 현금 안전마진으로 옮겨 두었습니다.',
        },
      },
      {
        id: 'rebalance_global_index',
        label: '급등 개별주 차익을 미국 지수와 배당주로 옮기기',
        detail: '변동성을 낮추고 영구 자산을 굳힙니다.',
        effect: {
          setAllocation: { cashPct: 20, krStockPct: 15, usStockPct: 60, highRiskPct: 5 },
          statsDelta: { literacy: 10, health: 4, happiness: 6, career: 1 },
          addFlags: ['dividend_builder', 'us_stock_believer'],
          outcomeText: '힘들게 번 수익을 지키기 위해 지수와 배당 중심으로 포트폴리오를 다졌습니다.',
        },
      },
      {
        id: 'press_winner_aggressive',
        label: '기세가 좋을 때 고위험 비중을 유지해 더 크게 불리기',
        detail: '큰 수익을 노리지만 하락장 위험도 커집니다.',
        effect: (state, _market, ctx) => {
          const availableLiquid = state.cashMan + state.krStockMan + state.usStockMan;
          const invest = Math.min(availableLiquid, 450);
          const winBase = Math.min(state.highRiskMan + invest, 3200);
          const winGain = Math.round(winBase * 0.9);
          return rollDeterministicOutcome({
            state,
            eventId: 'career_35_fulltime_trader_bull',
            choiceId: 'press_winner_aggressive',
            successProb: computeCalibratedSuccessProb({
              baseProb: 0.48,
              state,
              literacyWeight: 0.6,
              minProb: 0.3,
              maxProb: 0.66,
            }),
            ctx,
            preview: {
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 30, highRiskPct: 50 },
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              statsDelta: { career: 1, happiness: 2, health: -3 },
            },
            success: {
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 30, highRiskPct: 50 },
              cashDeltaMan: -invest,
              highRiskDeltaMan: invest,
              windfallCashMan: winGain,
              statsDelta: { career: 5, happiness: 9, health: -2 },
              outcomeText:
                winBase > 0
                  ? '추세가 이어지며 추가 수익을 거뒀지만 심장 뛰는 긴장감이 커졌습니다.'
                  : '추가 투입할 자금이 부족해 비중 목표만 높인 채 상승장을 지켜봤습니다.',
            },
            failure: {
              setAllocation: { cashPct: 5, krStockPct: 15, usStockPct: 30, highRiskPct: 50 },
              highRiskDeltaMan: -Math.min(state.highRiskMan, 1800),
              statsDelta: { happiness: -5, health: -5, literacy: 3 },
              outcomeText: zeroCashOr(
                winBase,
                '고점 추격 직후 차익 매물이 쏟아지며 수익 상당 부분을 반납했습니다.',
              ),
            },
          });
        },
      },
    ],
  },
  {
    id: 'career_50_sme_succession',
    category: 'career',
    minAge: 45,
    maxAge: 57,
    priority: 62,
    title: '중견기업 임원 영입과 지분 참여 제안',
    description:
      '오래 일한 업계의 탄탄한 중견기업 대표가 경영을 함께 맡아 달라며 스톡그랜트와 임원 자리를 제안했습니다.',
    condition: (state) => state.career === 'sme_office' && state.stats.career >= 55,
    choices: [
      {
        id: 'accept_sme_exec',
        label: '임원 자리를 수락해 마지막 10년 소득을 끌어올리기',
        detail: '중소기업 트랙에서도 든든한 은퇴 자금을 만듭니다.',
        effect: {
          setCareerTitle: '중견기업 임원',
          incomeMultiplier: 1.26,
          windfallCashMan: 1500,
          statsDelta: { career: 13, happiness: 6, health: -2 },
          milestoneTag: '중견기업 임원 선임',
          outcomeText: '꾸준히 현장을 지킨 실력을 인정받아 든든한 보상과 권한을 얻었습니다.',
        },
      },
      {
        id: 'stay_senior_manager',
        label: '책임 부담이 적은 수석 매니저로 편안히 일하기',
        detail: '건강과 안정성을 지킵니다.',
        effect: {
          incomeMultiplier: 1.04,
          statsDelta: { health: 7, happiness: 7, literacy: 2 },
          outcomeText: '무리한 책임보다 건강하게 정년까지 완주하는 길을 택했습니다.',
        },
      },
      {
        id: 'negotiate_profit_share',
        label: '직함 대신 성과 연동 인센티브 계약으로 바꾸기',
        detail: '실속 있는 보상을 챙깁니다.',
        effect: {
          incomeMultiplier: 1.12,
          windfallCashMan: 550,
          statsDelta: { literacy: 8, career: 5, happiness: 3 },
          outcomeText: '명분보다 실리를 챙기는 조건으로 합의해 만족스러운 보상을 받았습니다.',
        },
      },
    ],
  },
  {
    id: 'career_28_english_global_team',
    category: 'career',
    minAge: 25,
    maxAge: 44,
    priority: 25,
    title: '글로벌 협업 프로젝트 TF 모집',
    description:
      '미국 유럽 파트너사와 영어로 소통하는 신규 프로젝트 팀원을 모집합니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'join_global_tf',
        label: '서툰 영어라도 부딪혀 글로벌 TF에 합류하기',
        detail: '외국계 이직과 고연봉 기회가 열립니다.',
        effect: {
          incomeMultiplier: 1.09,
          statsDelta: { career: 9, literacy: 2, health: -4, happiness: -1 },
          outcomeText: '시차 회의는 피곤했지만 글로벌 실무 감각이 몸값을 크게 높여 주었습니다.',
        },
      },
      {
        id: 'support_domestic',
        label: '국내 핵심 고객 관리에 집중해 안정 실적 내기',
        detail: '스트레스 없이 꾸준한 평가를 받습니다.',
        effect: {
          incomeDeltaMan: 320,
          statsDelta: { career: 4, happiness: 7, health: 5 },
          outcomeText: '익숙한 영역에서 실수 없이 성과를 내며 신뢰를 쌓았습니다.',
        },
      },
      {
        id: 'study_global_market',
        label: 'TF 자료를 참고해 해외 경쟁사 기업 분석에 활용하기',
        detail: '투자 안목이 넓어집니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: market.year < 2005 ? 'krStockMan' : 'usStockMan',
            amountMan: 400,
            minBufferMan: 400,
            statsDelta: { literacy: 10, career: 4, happiness: 3 },
            addFlags: market.year < 2005 ? [] : ['us_stock_believer'],
            successText:
              market.year < 2005
                ? '현업에서 본 글로벌 기업 경쟁력을 바탕으로 국내 수출 대형주에 분산 투자했습니다.'
                : '현업에서 본 글로벌 기업 경쟁력을 바탕으로 해외 우량주에 분산 투자했습니다.',
          }),
      },
    ],
  },
  {
    id: 'career_34_public_study_leave',
    category: 'career',
    minAge: 30,
    maxAge: 48,
    priority: 52,
    title: '공직 자기개발 휴직과 연수 기회',
    description:
      '재직 기간이 쌓여 1년 자기개발 휴직이나 정책 연수 과정에 지원할 자격이 생겼습니다.',
    condition: (state) => state.career === 'public_servant',
    choices: [
      {
        id: 'take_policy_training',
        label: '유급 정책 연수에 지원해 시야와 인맥 넓히기',
        detail: '급여를 유지하면서 재충전합니다.',
        effect: {
          statsDelta: { career: 3, health: 6, happiness: 6 },
          outcomeText: '업무에서 잠시 벗어나 정책과 경제를 넓게 공부하며 에너지를 채웠습니다.',
        },
      },
      {
        id: 'focus_work_save_bonus',
        label: '연수 대신 현업에 남아 성과급과 저축 이어가기',
        detail: '자산 축적 속도를 유지합니다.',
        effect: {
          windfallCashMan: 850,
          incomeDeltaMan: 340,
          statsDelta: { career: 10, literacy: 2, happiness: 6, health: 3 },
          outcomeText: '묵묵히 자리를 지키며 성과급을 챙기고 매달 적립식 계좌를 이어 갔습니다.',
        },
      },
      {
        id: 'study_financial_planning',
        label: '야간 시간에 재무설계와 연금 세제 깊게 공부하기',
        detail: '노후 현금흐름 설계 능력이 올라갑니다.',
        effect: {
          livingCostDeltaMan: -150,
          pensionDeltaMan: 160,
          statsDelta: { literacy: 10, career: 2, happiness: 5, health: 4 },
          addFlags: ['pension_disciplined'],
          outcomeText: '공무원 연금과 개인 투자 자산을 조합하는 최적의 구조를 완성했습니다.',
        },
      },
    ],
  },
  {
    id: 'career_58_final_handover',
    category: 'career',
    minAge: 58,
    maxAge: 59,
    priority: 75,
    title: '은퇴를 한두 해 앞둔 마지막 인수인계',
    description:
      '수십 년 일터에서 후배들에게 업무를 넘겨주며 마무리할 시간이 다가왔습니다. 퇴직금 수령 방식과 은퇴 직전 자산 점검이 남아 있습니다.',
    condition: (state) => state.career !== 'student',
    choices: [
      {
        id: 'retire_irp_annuity',
        label: (_state, market) =>
          market.year < 2012
            ? '퇴직금을 연금 수령으로 돌리고 안전 비중 높이기'
            : '퇴직금을 IRP 연금 수령으로 돌리고 안전 비중 높이기',
        detail: '퇴직소득세 감면과 변동성 방어를 챙깁니다.',
        effect: {
          windfallCashMan: 2200,
          setAllocation: { cashPct: 35, krStockPct: 20, usStockPct: 40, highRiskPct: 5 },
          statsDelta: { literacy: 8, happiness: 7, health: 4 },
          addFlags: ['pension_disciplined'],
          milestoneTag: '은퇴 연금 설계 완료',
          outcomeText: '퇴직금을 안전하게 연금화하고 변동성을 줄여 든든한 은퇴 준비를 마쳤습니다.',
        },
      },
      {
        id: 'keep_equity_dividend_growth',
        label: '인플레이션 방어를 위해 배당과 미국 지수 비중 유지하기',
        detail: '100세 시대에 맞춘 성장형 은퇴 포트폴리오를 유지합니다.',
        effect: {
          windfallCashMan: 2200,
          usStockDeltaMan: 2200,
          setAllocation: { cashPct: 20, krStockPct: 20, usStockPct: 55, highRiskPct: 5 },
          statsDelta: { literacy: 7, happiness: 5 },
          addFlags: ['dividend_builder'],
          outcomeText: '은퇴 후에도 자산이 물가를 이기도록 배당과 글로벌 지수 엔진을 남겨 두었습니다.',
        },
      },
      {
        id: 'cash_safe_all_finish',
        label: '마음 편히 쉬기 위해 대부분을 예적금 안전자산으로 옮기기',
        detail: '수익률 욕심을 내려놓고 원금 보존을 택합니다.',
        effect: {
          windfallCashMan: 2000,
          setAllocation: { cashPct: 75, krStockPct: 10, usStockPct: 15, highRiskPct: 0 },
          statsDelta: { happiness: 8, health: 6 },
          addFlags: ['safety_first'],
          outcomeText: '더 이상 시세판을 보지 않기로 하고 편안한 예적금 중심으로 정리했습니다.',
        },
      },
    ],
  },
  {
    id: 'career_30_coworker_startup_offer',
    category: 'career',
    minAge: 26,
    maxAge: 38,
    priority: 29,
    title: '전 직장 선배의 초기 팀 합류 요청',
    description:
      '일 잘하던 전 직장 선배가 투자를 받아 작은 회사를 세웠다며 초기 멤버로 함께하자고 연락했습니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'startup_founder' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'join_early_team',
        label: '연봉은 비슷하지만 지분 조건을 받고 합류하기',
        detail: '성공 시 큰 보상, 실패하면 연봉 정체 위험이 따릅니다.',
        effect: (state, market, ctx) =>
          rollDeterministicOutcome({
            state,
            eventId: 'career_30_coworker_startup_offer',
            choiceId: 'join_early_team',
            successProb: market.regime === 'expansion' ? 0.5 : 0.34,
            ctx,
            preview: {
              setCareer: 'tech_it',
              setCareerTitle: '초기 팀 리드',
              windfallCashMan: 800,
              cashDeltaMan: -800,
              highRiskDeltaMan: 800,
              statsDelta: { career: 8, health: -4 },
            },
            success: {
              setCareer: 'tech_it',
              setCareerTitle: '초기 팀 리드',
              windfallCashMan: 1600,
              cashDeltaMan: -1600,
              highRiskDeltaMan: 1600,
              statsDelta: { career: 9, health: -4, happiness: 5 },
              outcomeText: '작은 조직이 빠르게 성장하며 받은 지분 가치가 쏠쏠한 자산으로 돌아왔습니다.',
            },
            failure: {
              setCareer: 'tech_it',
              setCareerTitle: '초기 팀 리드',
              incomeMultiplier: 0.92,
              statsDelta: { career: 6, health: -5, happiness: -3 },
              outcomeText: '야근 끝에 사업이 정체되어 지분은 남지 않았지만 실무 역량은 크게 자랐습니다.',
            },
          }),
      },
      {
        id: 'stay_and_support',
        label: '합류는 정중히 거절하고 든든한 응원군으로 남기',
        detail: '현재 커리어와 인맥을 모두 지킵니다.',
        effect: {
          statsDelta: { happiness: 5, health: 3 },
          outcomeText: '무리한 이동을 피하면서도 좋은 인연을 이어갔습니다.',
        },
      },
      {
        id: 'weekend_advisor_fee',
        label: '주말 자문 역할만 맡아 소정의 자문료 받기',
        detail: '리스크 없이 추가 소득을 얻습니다.',
        effect: {
          windfallCashMan: 260,
          statsDelta: { career: 5, literacy: 3, health: -3 },
          outcomeText: '본업을 지키면서 소중한 자문 경험과 추가 수입을 챙겼습니다.',
        },
      },
    ],
  },
  {
    id: 'career_41_professional_burnout',
    category: 'career',
    minAge: 32,
    maxAge: 56,
    priority: 86,
    title: '전문직 수임 폭주와 체력 한계',
    description:
      '입소문이 나면서 사건과 고객 의뢰가 감당하기 어려울 만큼 몰려옵니다. 소득은 최고지만 주말이 사라졌습니다.',
    condition: (state) => state.career === 'professional',
    choices: [
      {
        id: 'hire_associate_scale',
        label: '후배 전문 인력을 채용해 사무실 규모 키우기',
        detail: '고정비는 늘지만 건강과 소득을 동시에 지킵니다.',
        effect: {
          cashDeltaMan: -1500,
          incomeMultiplier: 1.15,
          statsDelta: { health: 4, career: 9, literacy: 4, happiness: 3 },
          outcomeText: '혼자 다 하려던 욕심을 내려놓고 팀을 꾸리니 수익과 여유가 함께 늘었습니다.',
        },
      },
      {
        id: 'raise_fee_cut_volume',
        label: '수임료를 30% 올리고 핵심 사건만 선별 수임하기',
        detail: '적게 일하고 비슷하게 버는 프로 전략입니다.',
        effect: {
          incomeMultiplier: 1.06,
          statsDelta: { health: 8, happiness: 8, literacy: 5, career: 7 },
          outcomeText: '단가를 높이고 일의 밀도를 조절해 건강한 전문직 라이프를 만들었습니다.',
        },
      },
      {
        id: 'work_all_max_cash',
        label: '물 들어올 때 노 젓자며 전부 받아 처리하기',
        detail: '현금은 크게 쌓이지만 건강이 급격히 상합니다.',
        effect: {
          windfallCashMan: 3200,
          incomeMultiplier: 1.11,
          statsDelta: { career: 10, literacy: 3, health: -6, happiness: -2 },
          outcomeText: '1년 만에 큰돈을 모았지만 병원 신세를 지며 건강의 값을 치렀습니다.',
        },
      },
    ],
  },
  {
    id: 'career_24_first_mentor_budget',
    category: 'career',
    minAge: 22,
    maxAge: 28,
    priority: 30,
    title: '첫 급여 배분, 공격적 저축률과 20대 경험 투자 사이',
    description: (_state, market) =>
      market.year < 1980
        ? '첫 월급을 받기 시작하자 통장 잔고와 쓰고 싶은 곳 사이에서 기준을 세울 시점이 왔습니다. 초기에 얼마나 묶어 둘지 정합니다.'
        : '첫 월급이 매달 들어오기 시작하자 종잣돈을 빨리 모을지, 20대 경험과 자기계발에 먼저 쓸지 기준을 세울 시점이 왔습니다.',
    condition: (state) => state.career !== 'student',
    choices: [
      {
        id: 'save_60_percent_routine',
        label: '고정비만 남기고 급여 60%를 자동이체로 묶어 종잣돈 앞당기기',
        detail: '20대 여유는 빠듯해지지만 종잣돈이 빠르게 쌓입니다.',
        effect: {
          livingCostDeltaMan: -250,
          statsDelta: { literacy: 8, happiness: 2 },
          addFlags: ['allowance_ledger'],
          outcomeText: '월급날 돈이 알아서 계좌로 흩어지게 만들자 저축이 습관이 되었습니다.',
        },
      },
      {
        id: 'track_expense_app',
        label: '저축 40%를 유지하며 어학과 직무 교육 예산을 따로 배정하기',
        detail: '저축과 자기계발 사이에서 균형을 잡습니다.',
        effect: (_state, market) => ({
          livingCostDeltaMan: -150,
          statsDelta: { literacy: 6, health: 2 },
          outcomeText:
            market.year < 2016
              ? '저축 선을 지키면서도 직무와 어학에 투자해 생활과 성장의 균형을 맞췄습니다.'
              : '저축 선을 지키면서도 직무와 어학에 투자해 생활과 성장의 균형을 맞췄습니다.',
        }),
      },
      {
        id: 'live_yolo_20s',
        label: '초반 2년은 저축을 줄이고 해외 경험과 인맥 활동에 과감히 쓰기',
        detail: '초기 종잣돈은 늦어지지만 넓은 시야와 만족감을 얻습니다.',
        effect: {
          livingCostDeltaMan: 200,
          statsDelta: { happiness: 9, literacy: -3 },
          addFlags: ['impulse_spender'],
          outcomeText: '풍성한 추억을 쌓았지만 30대에 종잣돈이 부족해 조금 조급해졌습니다.',
        },
      },
    ],
  },
  {
    id: 'career_38_freelance_dry_spell',
    category: 'career',
    minAge: 30,
    maxAge: 55,
    priority: 64,
    title: '프리랜서 비수기 3개월 무수입',
    description:
      '프로젝트 두 건이 연달아 미뤄지면서 석 달째 세금계산서를 발행하지 못했습니다. 불안감이 밀려옵니다.',
    condition: (state) => state.career === 'freelancer',
    choices: [
      {
        id: 'use_emergency_buffer',
        label: '미리 모아 둔 6개월 비상금으로 버티며 새 영업 뛰기',
        detail: '흔들리지 않고 더 좋은 거래처를 뚫습니다.',
        effect: {
          cashDeltaMan: -800,
          incomeDeltaMan: 600,
          statsDelta: { career: 6, literacy: 5, happiness: 2 },
          outcomeText: '비상금 덕분에 헐값 계약을 거절하고 단가 높은 신규 고객을 확보했습니다.',
        },
      },
      {
        id: 'build_digital_product',
        label: (_state, market) =>
          market.year < 2010
            ? '빈 시간에 전문 교재 집필과 외부 특강을 준비하기'
            : '빈 시간에 템플릿과 온라인 강의를 만들어 두기',
        detail: '비수기에도 수익이 들어오는 구조를 만듭니다.',
        effect: {
          incomeDeltaMan: 700,
          statsDelta: { career: 7, literacy: 5 },
          addFlags: ['side_hustler'],
          outcomeText: '쉬는 시간에 만든 상품이 꾸준한 고정 수익원이 되어 주었습니다.',
        },
      },
      {
        id: 'return_to_company',
        label: '변동성이 부담스러워 정규직 직장으로 복귀하기',
        detail: '안정적인 월급을 다시 확보합니다.',
        effect: {
          setCareer: 'sme_office',
          setCareerTitle: '경력직 과장 차장',
          incomeMultiplier: 1.05,
          statsDelta: { health: 4, happiness: 4 },
          outcomeText: '정기적인 월급의 소중함을 깨닫고 안정적인 조직으로 돌아왔습니다.',
        },
      },
    ],
  },
  {
    id: 'career_47_company_stock_grant',
    category: 'career',
    minAge: 36,
    maxAge: 55,
    priority: 30,
    title: '장기 근속 공로금과 휴가',
    description:
      '한 직장에서 오래 버틴 공로로 장기 근속 포상금과 유급 휴가 2주를 받았습니다.',
    condition: (state) =>
      state.career === 'conglomerate' ||
      state.career === 'sme_office' ||
      state.career === 'public_servant',
    choices: [
      {
        id: 'reward_invest_and_rest',
        label: '포상금은 계좌에 넣고 휴가는 가족과 푹 쉬기',
        detail: '자산과 건강, 행복을 모두 챙깁니다.',
        effect: {
          windfallCashMan: 380,
          cashDeltaMan: -380,
          usStockDeltaMan: 380,
          statsDelta: { literacy: 9, career: 3, health: 5, happiness: 5 },
          outcomeText: '오래 버틴 보상을 자산과 쉼으로 알차게 채웠습니다.',
        },
      },
      {
        id: 'reward_debt_cut',
        label: '포상금 전액으로 대출 원금 줄이기',
        detail: '부채를 꾸준히 덜어냅니다.',
        effect: (state, market, ctx) =>
          resolveDebtRepayEffect({
            state,
            market,
            ctx,
            maxRepayMan: 400,
            windfallCashMan: 360,
            statsDelta: { literacy: 5, career: 7, happiness: 6, health: 4 },
            successText: '근속 포상금으로 빚을 줄여 노후가 한층 가벼워졌습니다.',
            noDebtText: '갚을 대출이 없어 근속 포상금을 비상금으로 쌓아 두었습니다.',
          }),
      },
      {
        id: 'reward_luxury_trip',
        label: '포상금으로 가족 해외여행 다녀오기',
        detail: '평생 기억할 가족 추억을 남깁니다.',
        effect: {
          cashDeltaMan: -420,
          statsDelta: { happiness: 10, health: 5 },
          outcomeText: '오랜만에 일 걱정을 완전히 내려놓고 가족과 웃으며 보냈습니다.',
        },
      },
    ],
  },
  {
    id: 'career_33_headhunt_regional_corp',
    category: 'career',
    minAge: 27,
    maxAge: 42,
    priority: 52,
    title: '지역 거점 대기업 공장 연구소 채용',
    description:
      '지방 광역시나 산업단지 소재 대형 제조사에서 높은 연봉과 사택을 조건으로 경력직을 모집합니다.',
    condition: (state) =>
      state.career !== 'student' &&
      (state.currentRegion === 'regional_metro' || state.currentRegion === 'rural_town'),
    choices: [
      {
        id: 'join_regional_giant',
        label: '사택 지원받고 연봉 높은 지역 거점 대기업 입사하기',
        detail: '교대와 현장 부담은 따르지만 주거비 절감과 연봉 상승 폭이 큽니다.',
        effect: {
          setCareer: 'conglomerate',
          setCareerTitle: '지역 거점 대기업 연구원',
          incomeMultiplier: 1.25,
          livingCostDeltaMan: -280,
          statsDelta: { career: 9, literacy: 3, happiness: 5, health: 2 },
          addFlags: ['stayed_hometown'],
          milestoneTag: '지역 거점 대기업 합류',
          outcomeText: '서울 못지않은 연봉에 주거비까지 아끼며 빠른 속도로 자산을 불립니다.',
        },
      },
      {
        id: 'stay_current_flexible',
        label: '교대나 현장 부담을 피해 현재 직장 유지하기',
        detail: '일상 자유도를 지킵니다.',
        effect: {
          statsDelta: { health: 5, happiness: 5, literacy: 1 },
          outcomeText: '익숙한 환경에서 무리하지 않고 꾸준히 생활을 이어갑니다.',
        },
      },
      {
        id: 'prepare_seoul_tech',
        label: (_state, market) =>
          market.year < 1998
            ? '오히려 서울 본사 성장 기업 이직을 준비해 무대 옮기기'
            : '오히려 서울 IT 기업 이직을 준비해 무대 옮기기',
        detail: '서울 상경 루트로 전환합니다.',
        effect: (_state, market) => ({
          setRegion: 'seoul_other',
          setHousing: 'monthly_rent',
          setCareer: 'tech_it',
          setCareerTitle: market.year < 1998 ? '서울 본사 경력직' : '서울 IT 경력직',
          incomeMultiplier: 1.18,
          cashDeltaMan: -250,
          statsDelta: { career: 10, literacy: 10, happiness: 0, health: -3 },
          addFlags: ['moved_to_seoul'],
          removeFlags: ['stayed_hometown'],
          milestoneTag: market.year < 1998 ? '서울 이직 상경' : '서울 IT 이직 상경',
          outcomeText:
            market.year < 1998
              ? '더 큰 성장 시장을 찾아 서울 본사 성장 기업으로 무대를 옮겼습니다.'
              : '더 큰 성장 시장을 찾아 서울 IT 업계로 무대를 옮겼습니다.',
        }),
      },
    ],
  },
  {
    id: 'career_27_gangnam_peer_pressure_job',
    category: 'career',
    minAge: 25,
    maxAge: 36,
    priority: 62,
    title: '강남 동창들의 연봉과 자산 자랑',
    description: (_state, market) =>
      market.year < 1997
        ? '강남 학창 시절 친구들과 모이니 전문직, 대기업, 사업 성공 이야기가 오갑니다. 묘한 조급함이 밀려옵니다.'
        : market.year < 2012
          ? '강남 학창 시절 친구들과 모이니 전문직, 외국계, 벤처 성공 이야기가 오갑니다. 묘한 조급함이 밀려옵니다.'
          : '강남 학창 시절 친구들과 모이니 전문직, 외국계, 스타트업 성공 이야기가 오갑니다. 묘한 조급함이 밀려옵니다.',
    condition: (state) => state.profile.birthRegion === 'seoul_gangnam',
    choices: [
      {
        id: 'detach_compare_own_pace',
        label: '비교에서 한 발 떨어져 내 만족과 건강 기준 세우기',
        detail: '강남 출신 전용 자기 삶 결말에 가까워집니다.',
        effect: {
          statsDelta: { happiness: 10, health: 7, literacy: 3 },
          removeFlags: ['gangnam_pressure'],
          outcomeText: '남의 기준에 내 인생을 맞추지 않기로 결심하자 비로소 숨이 트였습니다.',
        },
      },
      {
        id: 'use_network_career',
        label: '부러워하기보다 동창 인맥에서 좋은 커리어 정보 얻기',
        detail: '소득 역량이 올라갑니다.',
        effect: {
          incomeDeltaMan: 500,
          statsDelta: { career: 8, literacy: 6, happiness: 0 },
          outcomeText: '비교 대신 협업할 동료를 찾자 자연스럽게 좋은 기회가 들어왔습니다.',
        },
      },
      {
        id: 'overspend_keep_up',
        label: '수입차와 사교 모임에 투자해 동창 네트워크 넓히기',
        detail: '즉각적인 만족과 사교 접점은 생기지만 고정 지출이 크게 늡니다.',
        effect: {
          cashDeltaMan: -1400,
          livingCostDeltaMan: 300,
          statsDelta: { happiness: 11, career: 6, literacy: -3 },
          addFlags: ['impulse_spender'],
          outcomeText: '화려한 모임 속에서 만족감과 접점은 얻었지만 계좌는 빠르게 가벼워졌습니다.',
        },
      },
    ],
  },
  {
    id: 'career_35_suburb_commute_career',
    category: 'career',
    minAge: 27,
    maxAge: 46,
    priority: 62,
    title: '수도권 왕복 세 시간 출퇴근의 무게',
    description:
      '경기도 집에서 서울 직장까지 매일 왕복 세 시간을 길 위에서 보냅니다. 퇴근하면 씻고 쓰러지기 바쁩니다.',
    condition: (state) => state.currentRegion === 'metro_suburb' && state.career !== 'student',
    choices: [
      {
        id: 'optimize_commute_dca',
        label: '이동 중 리서치하고 자동 적립식으로 자산부터 쌓기',
        detail: '수도권 통근 가장 루트의 중심이 됩니다.',
        effect: (state, market, ctx) =>
          resolveContextualInvestEffect({
            state,
            market,
            ctx,
            targetBucket: 'usStockMan',
            amountMan: 650,
            minBufferMan: 600,
            statsDelta: { literacy: 11, career: 4, happiness: 3 },
            successText: '긴 출퇴근을 버티며 여유 현금을 꾸준히 글로벌 적립 계좌로 옮겼습니다.',
          }),
      },
      {
        id: 'find_pangyo_local_job',
        label: (_state, market) =>
          market.year < 2011
            ? '집 근처 분당이나 수원 등 수도권 거점 회사로 이직하기'
            : '집 근처 판교나 수도권 거점 회사로 이직하기',
        detail: '통근 시간을 줄여 건강과 행복을 되찾습니다.',
        effect: {
          incomeMultiplier: 1.02,
          statsDelta: { health: 7, happiness: 7, career: 1 },
          outcomeText: '출퇴근이 40분으로 줄어들자 저녁 운동과 가족 대화가 되살아났습니다.',
        },
      },
      {
        id: 'move_closer_seoul_rent',
        label: '월세를 더 내더라도 서울 직장 근처로 이사하기',
        detail: '체력은 회복되지만 주거비 부담이 커집니다.',
        effect: {
          setRegion: 'seoul_other',
          livingCostDeltaMan: 260,
          incomeMultiplier: 1.11,
          statsDelta: { health: 4, happiness: 3, career: 10 },
          outcomeText: '시간을 돈으로 사며 몸을 챙겼고 늘어난 에너지로 업무 성과를 높였습니다.',
        },
      },
    ],
  },
  {
    id: 'career_49_contract_renewal',
    category: 'career',
    minAge: 45,
    maxAge: 56,
    priority: 26,
    title: (state) => (state.age < 50 ? '50대 앞둔 처우 재협상' : '50대 연차 처우 재협상'),
    description:
      '연차가 높아지면서 회사에서 연봉 인상 폭을 줄이려 합니다. 그동안의 기여를 어떻게 증명할지 고민됩니다.',
    condition: (state) => state.career !== 'student' && state.career !== 'fulltime_trader',
    choices: [
      {
        id: 'prove_mentoring_value',
        label: '핵심 매출과 후배 육성 성과를 묶어 처우 방어하기',
        detail: '연봉을 안정적으로 지킵니다.',
        effect: {
          incomeMultiplier: 1.06,
          statsDelta: { career: 8, happiness: 2, health: -2 },
          outcomeText: '조직 안정에 기여하는 가치를 인정받아 탄탄하게 처우를 지켰습니다.',
        },
      },
      {
        id: 'trade_pay_for_days',
        label: '연봉 동결 대신 주 4일 유연 근무를 얻어내기',
        detail: '건강과 은퇴 준비 시간을 확보합니다.',
        effect: {
          livingCostDeltaMan: -100,
          statsDelta: { health: 9, happiness: 8, literacy: 3 },
          outcomeText: '남은 시간으로 건강을 챙기고 은퇴 이후 수익원을 차분히 준비했습니다.',
        },
      },
      {
        id: 'accept_quiet_focus_assets',
        label: '회사 욕심을 내려놓고 자산 운용에 더 집중하기',
        detail: '금융감각이 깊어집니다.',
        effect: {
          windfallCashMan: 300,
          statsDelta: { literacy: 11, happiness: 4, health: 3 },
          outcomeText: '이제 월급보다 자산 수익이 더 커지는 구간에 들어섰음을 실감했습니다.',
        },
      },
    ],
  },
];
