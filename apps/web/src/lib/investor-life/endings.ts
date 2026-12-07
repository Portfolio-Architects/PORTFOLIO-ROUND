import { BIRTH_TIER_META, formatKrwMan } from './birth.js';
import type {
  BirthTierId,
  ButterflyImpact,
  EndingDefinition,
  EndingId,
  LifeEndReason,
  LifeSimResult,
  LifeSimState,
} from './types.js';

export const INVESTOR_LIFE_ENDINGS: readonly EndingDefinition[] = [
  // =========================================================================
  // Hidden Endings (5)
  // =========================================================================
  {
    id: 'early_fire_quiet',
    category: 'hidden',
    categoryLabel: '히든',
    title: '조용히 자유를 산 파이어족',
    summary: '쉰둘이 되기 전에 순자산 10억과 금융자산 6억을 쌓고 스스로 은퇴 시계를 앞당겼습니다.',
    narrative:
      '화려한 소비 대신 높은 저축률과 꾸준한 복리에 집중해 남들보다 일찍 자유를 손에 쥐었습니다. 돈 자체보다 남은 인생의 시간을 먼저 사들인 드문 완주입니다.',
    unlockHint: '52세 이전 순자산 10억과 금융자산 6억 돌파 후 조기 은퇴 수락',
  },
  {
    id: 'bottom_comeback_compound',
    category: 'hidden',
    categoryLabel: '히든',
    title: '하위 20%에서 복리로 운명을 뒤집은 사람',
    summary: '지원 없는 하위 소득 출발선에서 끝내 10억 원대 자산을 일궈 냈습니다.',
    narrative:
      '출발선은 누구보다 뒤쪽이었지만 어린 시절 익힌 습관과 꺾이지 않는 소득 역량, 오랜 복리가 합쳐져 통계의 벽을 넘어섰습니다. 가장 극적인 역전 연대기입니다.',
    unlockHint: '부모 소득 하위 20% 출발 후 순자산 10억 이상 달성',
  },
  {
    id: 'childhood_shareholder_50y',
    category: 'hidden',
    categoryLabel: '히든',
    title: '열 살 세뱃돈 1주로 시작한 50년 주주',
    summary: '열 살 설날에 산 첫 주식의 감각을 예순까지 50년 동안 지켜냈습니다.',
    narrative:
      '어린 날의 작은 호기심이 평생의 자산 철학이 되었습니다. 수차례 폭락장과 유행 속에서도 기업 지분을 오래 품어 복리의 시간을 끝까지 누렸습니다.',
    unlockHint: '10세 세뱃돈 주식 매수 후 60세까지 주식 자산 5억 이상 유지',
  },
  {
    id: 'margin_night_bankrupt',
    category: 'hidden',
    categoryLabel: '히든',
    title: '본전 욕심에 10년을 돌아온 밤',
    summary: '과도한 빚과 레버리지의 무게를 견디지 못하고 순자산이 무너졌습니다.',
    narrative:
      '한 번의 큰 승부로 격차를 좁히려다 시장의 변동성에 계좌와 현금흐름이 동시에 꺾였습니다. 빚이 섞인 투자에서는 한 번의 실수가 수십 년의 시간을 지워 버립니다.',
    unlockHint: '레버리지나 부채 누적으로 순자산 마이너스 1억 이하 도달',
  },
  {
    id: 'fulltime_trader_solitude',
    category: 'hidden',
    categoryLabel: '히든',
    title: '전업 투자자의 고독한 승부',
    summary: '월급이라는 안전벨트를 풀고 오롯이 시장과 마주해 끝까지 살아남았습니다.',
    narrative:
      '매일의 등락을 혼자 견뎌야 하는 고독한 길이었지만 철저한 현금 버퍼와 리스크 통제로 전업의 세계에서 완주했습니다. 아무나 흉내 낼 수 없는 승부입니다.',
    unlockHint: '전업 투자자 전환 후 순자산 3억 5천만 원 이상으로 완주',
  },

  // =========================================================================
  // Era / Region Special Endings (7)
  // =========================================================================
  {
    id: 'imf_survivor_builder',
    category: 'special',
    categoryLabel: '특수',
    title: 'IMF의 폐허를 건너 집과 계좌를 세운 세대',
    summary: '1997년 외환위기의 한파를 뚫고 내 집과 8억 원 이상 자산을 일궜습니다.',
    narrative:
      '은행과 기업이 흔들리던 겨울에 무너지지 않고 부채를 정리하며 버텼습니다. 가장 거센 위기를 몸으로 통과한 경험이 평생의 단단한 기준이 되었습니다.',
    unlockHint: '1979년 이전 출생 후 IMF 위기 통과, 자가 보유 및 순자산 8억 이상',
  },
  {
    id: 'regional_to_seoul_roots',
    category: 'special',
    categoryLabel: '특수',
    title: '지방에서 상경해 서울에 뿌리내린 사람',
    summary: '지방에서 빈손으로 올라와 좁은 자취방을 거쳐 서울에 당당히 자리 잡았습니다.',
    narrative:
      '높은 월세와 낯선 도시의 벽 앞에서 포기하지 않고 소득 역량을 키워 냈습니다. 고향을 떠난 날의 용기가 서울의 등기와 든든한 자산으로 돌아왔습니다.',
    unlockHint: '지방 중소도시나 광역시 출발 후 서울 상경 정착 및 자가 6억 또는 순자산 8억 이상',
  },
  {
    id: 'hometown_compound_freedom',
    category: 'special',
    categoryLabel: '특수',
    title: '고향을 지키며 복리로 자유를 산 사람',
    summary: '수도권 경쟁에 휩쓸리지 않고 낮은 주거비와 글로벌 복리로 7억을 넘겼습니다.',
    narrative:
      '서울 집값에 월급을 쏟아붓는 대신 고향의 여유로운 생활비와 높은 저축률을 무기로 삼았습니다. 어디에 사느냐보다 얼마나 오래 모으느냐가 답이었습니다.',
    unlockHint: '지방 중소도시나 광역시 잔류 및 금융자산 7억 이상 달성',
  },
  {
    id: 'gangnam_own_pace',
    category: 'special',
    categoryLabel: '특수',
    title: '강남의 비교 게임에서 자기 삶을 찾은 사람',
    summary: '치열한 비교의 한가운데서 태어나 끝내 높은 행복과 건강을 지켜냈습니다.',
    narrative:
      '남의 성적과 아파트 평수로 줄 세우는 분위기 속에서 스스로의 속도를 찾아냈습니다. 자산 숫자만큼이나 흔들리지 않는 마음과 건강한 몸을 지킨 값진 완주입니다.',
    unlockHint: '서울 강남권 출생 후 행복 75 이상과 건강 70 이상 유지',
  },
  {
    id: 'yeonkkeul_wave_survivor',
    category: 'special',
    categoryLabel: '특수',
    title: '2021 영끌의 파도를 버텨낸 세대',
    summary: '저금리 끝자락에 집을 사고 이어진 고금리 쇼크를 끝까지 견뎌냈습니다.',
    narrative:
      '이자가 두 배 가까이 뛰며 밤잠을 설치던 시기를 허리띠를 졸라매며 버텨 냈습니다. 흔들리면서도 집을 지켜낸 인내가 은퇴 시점의 든든한 자산으로 남았습니다.',
    unlockHint: '1985~1996년생으로 2021 영끌 매수 후 자가 보유 및 순자산 4억 5천만 원 이상 완주',
  },
  {
    id: 'genz_us_ai_builder',
    category: 'special',
    categoryLabel: '특수',
    title: '10대부터 미국주식과 AI 시대를 자란 세대',
    summary: '일찍부터 글로벌 시장에 눈을 떠 미국주식 중심으로 미래 사이클을 건넜습니다.',
    narrative:
      '국내 울타리를 넘어 세계 기술 기업의 주주로 성장했습니다. 10대 시절 열어 둔 해외 계좌가 수십 년의 기술 혁신을 고스란히 자산으로 옮겨 담았습니다.',
    unlockHint: '1995년 이후 출생 후 미국주식 자산 3억 5천만 원 이상 보유 완주',
  },
  {
    id: 'suburb_commuter_pillar',
    category: 'special',
    categoryLabel: '특수',
    title: '왕복 세 시간 통근길에서 자산을 일군 가장',
    summary: '매일의 긴 출퇴근을 버텨 내며 가족의 울타리와 5억 원대 자산을 세웠습니다.',
    narrative:
      '새벽 광역버스와 만원 전철을 오가면서도 가족의 저녁과 매달의 적립을 놓지 않았습니다. 요란하지 않지만 가장 묵직하고 존경스러운 보통 가장의 연대기입니다.',
    unlockHint: '수도권 출생 후 결혼 또는 자녀 부양과 함께 순자산 5억 이상 완주',
  },

  // =========================================================================
  // General Endings (16)
  // =========================================================================
  {
    id: 'health_cost_retirement',
    category: 'general',
    categoryLabel: '일반',
    title: '자산은 남았지만 건강을 많이 쓴 은퇴',
    summary: '앞만 보고 달리며 돈은 모았지만 정작 즐길 체력을 많이 소진했습니다.',
    narrative:
      '야근과 스트레스, 밤샘 시세 확인을 버티며 계좌를 채웠지만 몸의 경고등을 뒤늦게 봤습니다. 60세 이후의 가장 큰 수익률은 건강에서 나온다는 여운을 남깁니다.',
    unlockHint: '건강 위기 조기 종료 또는 건강 38 이하와 순자산 3억 이상 완주',
  },
  {
    id: 'startup_game_changer',
    category: 'general',
    categoryLabel: '일반',
    title: '창업으로 인생의 판을 바꾼 승부사',
    summary: '월급의 천장을 깨고 스스로 사업을 일으켜 큰 자산을 만들어 냈습니다.',
    narrative:
      '데스밸리와 불확실성을 정면으로 뚫고 자기 이름의 회사를 세웠습니다. 위험을 감수한 대가로 남들과 전혀 다른 자산 곡선을 그려 냈습니다.',
    unlockHint: '창업 도전 후 순자산 8억 5천만 원 이상 달성',
  },
  {
    id: 'high_birth_slipped',
    category: 'general',
    categoryLabel: '일반',
    title: '유리한 출발선에서 방심으로 미끄러진 삶',
    summary: '남들보다 앞선 자리에서 시작했지만 소비 습관과 방심으로 자산을 지키지 못했습니다.',
    narrative:
      '출발선이 아무리 유리해도 금융 감각과 지출 통제가 없으면 자산은 서서히 흘러내립니다. 모으는 것만큼 지키는 훈련이 어렵다는 사실을 몸으로 확인했습니다.',
    unlockHint: '상위 20% 출발선에서 순자산 3억 미만으로 종료',
  },
  {
    id: 'high_birth_steward',
    category: 'general',
    categoryLabel: '일반',
    title: '높은 출발선을 끝까지 지킨 관리자',
    summary: '유리한 환경에 안주하지 않고 절제와 분산으로 10억 원 이상을 지켰습니다.',
    narrative:
      '좋은 출발선을 당연하게 소비하지 않고 스스로 원칙을 세워 자산의 체급을 키워 냈습니다. 지키는 실력이야말로 진짜 자산가의 자격임을 보여 주었습니다.',
    unlockHint: '상위 20% 출발선에서 순자산 10억 이상 달성',
  },
  {
    id: 'scam_proof_defender',
    category: 'general',
    categoryLabel: '일반',
    title: '유혹과 사기를 걸러낸 냉철한 방어자',
    summary: '리딩방과 비상장 사기, 전세 함정을 모두 간파하며 자산을 온전히 지켰습니다.',
    narrative:
      '높은 수익을 약속하는 달콤한 말마다 숫자와 공시로 검증했습니다. 큰돈을 버는 기술보다 치명적인 한 방을 피하는 눈이 평생의 승부를 갈랐습니다.',
    unlockHint: '사기 피해 0건, 사기 유혹 3회 이상 차단, 금융감각 78 이상',
  },
  {
    id: 'three_crash_survivor',
    category: 'general',
    categoryLabel: '일반',
    title: '세 번의 폭락장을 견딘 생존자',
    summary: '시장이 무너지는 공포를 세 차례 이상 통과하고도 계좌를 지켜냈습니다.',
    narrative:
      '모두가 주식을 던지던 날에도 원칙대로 자리를 지키거나 차분히 분할 매수했습니다. 폭락장을 버틸 줄 아는 사람만이 장기 우상향의 열매를 따냅니다.',
    unlockHint: '폭락장 3회 이상 통과 및 순자산 4억 5천만 원 이상 완주',
  },
  {
    id: 'dividend_pension_retiree',
    category: 'general',
    categoryLabel: '일반',
    title: '배당과 연금이 흐르는 현금흐름 은퇴자',
    summary: '연금저축과 배당 자산을 차곡차곡 쌓아 매달 월급 같은 현금흐름을 만들었습니다.',
    narrative:
      '은퇴 후 원금을 깨 쓰는 불안 대신 꼬박꼬박 들어오는 연금과 배당의 안전망을 구축했습니다. 절세계좌를 꾸준히 챙긴 습관이 노후의 여유로 돌아왔습니다.',
    unlockHint: '절세 연금 또는 배당 루틴 구축 및 금융자산 5억 이상',
  },
  {
    id: 'stock_focus_renter',
    category: 'general',
    categoryLabel: '일반',
    title: '집 대신 주식에 집중해 복리를 키운 전략가',
    summary: '부동산 대출에 묶이지 않고 유동성 높은 글로벌 주식에 집중해 큰 자산을 쌓았습니다.',
    narrative:
      '내 집 마련이라는 공식 대신 기업 지분의 복리에 자본을 집중했습니다. 무거운 이자 부담 없이 언제든 원하는 곳에서 살 수 있는 유연한 부를 만들었습니다.',
    unlockHint: '무주택 유지 상태에서 국내외 주식 자산 4억 5천만 원 이상 달성',
  },
  {
    id: 'debt_free_home_peace',
    category: 'general',
    categoryLabel: '일반',
    title: '대출 없는 내 집 한 채와 평온한 노후',
    summary: '근저당 없는 내 집과 편안한 마음으로 60세 은퇴선에 들어섰습니다.',
    narrative:
      '화려한 대박은 없었지만 빚을 깔끔히 털어낸 내 집 한 채가 노후 주거 불안을 완전히 지웠습니다. 밤마다 편안히 잠들 수 있는 가장 단단한 삶입니다.',
    unlockHint: '자가 보유, 주담대 잔액 100만 원 이하, 행복 60 이상 완주',
  },
  {
    id: 'career_salary_climber',
    category: 'general',
    categoryLabel: '일반',
    title: '연봉과 이직으로 정면 돌파한 커리어형',
    summary: '압도적인 본업 실력과 과감한 이직으로 높은 소득 파이프라인을 만들었습니다.',
    narrative:
      '시장 수익률보다 내 몸값을 올리는 데 집중해 매년 두둑한 저축 여력을 만들어 냈습니다. 가장 확실한 첫 번째 자산은 언제나 자신의 실력이었습니다.',
    unlockHint: '소득역량 78 이상 또는 이직 도약과 함께 세후 연봉 7천5백만 원 이상',
  },
  {
    id: 'public_servant_steady',
    category: 'general',
    categoryLabel: '일반',
    title: '연금과 성실함으로 채운 공직자의 삶',
    summary: '흔들리지 않는 고용 안정과 성실한 적립으로 조용히 풍요로운 노후를 열었습니다.',
    narrative:
      '남들의 화려한 성과급에 흔들리지 않고 정해진 급여와 든든한 연금을 중심에 두었습니다. 가늘고 길게 가는 힘이 얼마나 큰지 증명한 완주입니다.',
    unlockHint: '공무원 공기업 커리어로 은퇴 완주',
  },
  {
    id: 'late_bloomer_40s',
    category: 'general',
    categoryLabel: '일반',
    title: '40대에 눈을 떠 노후를 바꾼 대기만성',
    summary: '조금 늦게 출발했지만 마흔 이후 마음을 다잡고 노후 자산을 반전시켰습니다.',
    narrative:
      '20대와 30대의 시행착오를 탓하기보다 마흔에 지출과 투자를 새로 세팅했습니다. 늦었다고 생각한 순간이 평생에서 가장 빠른 날이었음을 보여 주었습니다.',
    unlockHint: '40대 재무 각성 후 순자산 3억 5천만 원 이상 완주',
  },
  {
    id: 'family_and_time_first',
    category: 'general',
    categoryLabel: '일반',
    title: '수익률보다 가족과 시간을 지켜낸 삶',
    summary: '계좌 숫자 경쟁에서 한 발 물러서 사랑하는 사람들과 풍성한 추억을 쌓았습니다.',
    narrative:
      '더 벌 수 있는 기회보다 가족과의 저녁과 주말 여행을 자주 택했습니다. 예순에 돌아본 앨범 속에 돈으로 환산할 수 없는 부가 가득합니다.',
    unlockHint: '결혼 또는 자녀와 함께 행복 74 이상으로 완주',
  },
  {
    id: 'ordinary_salary_billion',
    category: 'general',
    categoryLabel: '일반',
    title: '평범한 월급으로 10억을 쌓은 직장인',
    summary: '대박 종목이나 큰 행운 없이 성실한 월급과 장기 복리로 10억 고지에 올랐습니다.',
    narrative:
      '매달 월급날마다 묵묵히 이어 온 자동이체와 소비 절제가 30년 뒤 거대한 눈덩이가 되었습니다. 누구나 따라 할 수 있지만 아무나 끝까지 해내지 못하는 기록입니다.',
    unlockHint: '순자산 10억 원 이상 달성 후 완주',
  },
  {
    id: 'safety_deposit_citizen',
    category: 'general',
    categoryLabel: '일반',
    title: '예적금으로 조용히 완주한 안전지향 시민',
    summary: '단 한 번도 큰 변동성에 휘둘리지 않고 원금을 지키며 차분히 은퇴했습니다.',
    narrative:
      '높은 수익률 대신 마음의 평안을 선택했습니다. 물가 상승으로 자산 증식 속도는 느렸지만 원금을 잃어 잠 못 드는 밤 없이 평온하게 60세에 닿았습니다.',
    unlockHint: '예적금 비중 60% 이상 유지 상태로 완주',
  },
  {
    id: 'steady_ordinary_life',
    category: 'general',
    categoryLabel: '일반',
    title: '흔들리면서도 끝내 완주한 보통의 삶',
    summary: '기쁜 해와 버거운 해를 고루 건너며 나만의 속도로 예순에 도착했습니다.',
    narrative:
      '완벽한 선택만 하지는 못했고 가끔은 흔들렸지만 포기하지 않고 50년 세월을 걸어냈습니다. 평범해 보이는 하루하루가 모여 가장 현실적인 한 사람의 역사가 되었습니다.',
    unlockHint: '60세 은퇴까지 완주',
  },
];

export const ENDING_BY_ID: Record<EndingId, EndingDefinition> = Object.fromEntries(
  INVESTOR_LIFE_ENDINGS.map((e) => [e.id, e]),
) as Record<EndingId, EndingDefinition>;

export const ENDING_IDS: readonly EndingId[] = INVESTOR_LIFE_ENDINGS.map((e) => e.id);

export function isEndingId(value: string | null | undefined): value is EndingId {
  return Boolean(value && value in ENDING_BY_ID);
}

export function evaluateLifeEnding(state: LifeSimState, endReason: LifeEndReason): EndingDefinition {
  const financialAssetsMan = state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
  const homeEquityMan = state.homeValueMan - state.mortgageDebtMan;
  const netWorthMan = financialAssetsMan + homeEquityMan - state.otherDebtMan;
  const stocksMan = state.krStockMan + state.usStockMan;
  const hasFlag = (f: string) => state.flags.includes(f);
  const { birthYear, birthRegion, birthTier } = state.profile;
  const isRegionalStart = birthRegion === 'regional_metro' || birthRegion === 'rural_town';
  const isRegionalNow =
    state.currentRegion === 'regional_metro' || state.currentRegion === 'rural_town';
  const isSeoulNow =
    state.currentRegion === 'seoul_gangnam' || state.currentRegion === 'seoul_other';

  // 1. Critical / Hidden outcomes first
  if (endReason === 'bankruptcy' || hasFlag('bankrupted') || netWorthMan <= -10000) {
    return ENDING_BY_ID.margin_night_bankrupt;
  }
  if (endReason === 'early_fire' && state.age <= 52) {
    return ENDING_BY_ID.early_fire_quiet;
  }
  if (endReason === 'health_crisis' || (state.stats.health <= 38 && netWorthMan >= 30000)) {
    return ENDING_BY_ID.health_cost_retirement;
  }
  if ((birthTier === 'lower' || birthTier === 'bottom10') && netWorthMan >= 100000) {
    return ENDING_BY_ID.bottom_comeback_compound;
  }
  if (hasFlag('childhood_shareholder') && state.age >= 58 && stocksMan >= 50000) {
    return ENDING_BY_ID.childhood_shareholder_50y;
  }
  if ((state.career === 'fulltime_trader' || hasFlag('fulltime_trader')) && netWorthMan >= 35000) {
    return ENDING_BY_ID.fulltime_trader_solitude;
  }

  // 2. Era & Region Special Endings (7)
  if (birthYear <= 1979 && hasFlag('survived_imf') && state.housing === 'owner' && netWorthMan >= 80000) {
    return ENDING_BY_ID.imf_survivor_builder;
  }
  if (
    isRegionalStart &&
    isSeoulNow &&
    ((state.housing === 'owner' && netWorthMan >= 60000) || netWorthMan >= 80000)
  ) {
    return ENDING_BY_ID.regional_to_seoul_roots;
  }
  if (isRegionalStart && isRegionalNow && financialAssetsMan >= 70000) {
    return ENDING_BY_ID.hometown_compound_freedom;
  }
  if (birthRegion === 'seoul_gangnam' && state.stats.happiness >= 75 && state.stats.health >= 70) {
    return ENDING_BY_ID.gangnam_own_pace;
  }
  if (
    birthYear >= 1985 &&
    birthYear <= 1996 &&
    hasFlag('yeonkkeul_buyer') &&
    state.housing === 'owner' &&
    netWorthMan >= 45000
  ) {
    return ENDING_BY_ID.yeonkkeul_wave_survivor;
  }
  if (
    birthYear >= 1995 &&
    (hasFlag('childhood_shareholder') || hasFlag('us_stock_believer')) &&
    state.usStockMan >= 35000
  ) {
    return ENDING_BY_ID.genz_us_ai_builder;
  }
  if (
    birthRegion === 'metro_suburb' &&
    (hasFlag('married') || hasFlag('has_child')) &&
    netWorthMan >= 50000
  ) {
    return ENDING_BY_ID.suburb_commuter_pillar;
  }

  // 3. General Endings (16) ordered from distinct career/life paths to broader milestones
  if ((state.career === 'startup_founder' || hasFlag('startup_founder')) && netWorthMan >= 85000) {
    return ENDING_BY_ID.startup_game_changer;
  }
  if ((birthTier === 'top5' || birthTier === 'upper') && netWorthMan < 30000) {
    return ENDING_BY_ID.high_birth_slipped;
  }
  if ((birthTier === 'top5' || birthTier === 'upper') && netWorthMan >= 100000) {
    return ENDING_BY_ID.high_birth_steward;
  }
  if (
    state.housing !== 'owner' &&
    (stocksMan >= 45000 || (hasFlag('no_home_stock_focus') && stocksMan >= 32000))
  ) {
    return ENDING_BY_ID.stock_focus_renter;
  }
  if (netWorthMan >= 100000) {
    return ENDING_BY_ID.ordinary_salary_billion;
  }
  if ((state.stats.career >= 78 || hasFlag('job_hopper')) && state.annualIncomeMan >= 7500) {
    return ENDING_BY_ID.career_salary_climber;
  }
  if (hasFlag('late_awakening') && netWorthMan >= 35000) {
    return ENDING_BY_ID.late_bloomer_40s;
  }
  if ((hasFlag('dividend_builder') || hasFlag('pension_disciplined')) && financialAssetsMan >= 50000) {
    return ENDING_BY_ID.dividend_pension_retiree;
  }
  if (state.housing === 'owner' && state.mortgageDebtMan <= 100 && state.stats.happiness >= 60) {
    return ENDING_BY_ID.debt_free_home_peace;
  }
  if (state.stats.happiness >= 74 && (hasFlag('married') || hasFlag('has_child'))) {
    return ENDING_BY_ID.family_and_time_first;
  }
  if (state.crashesSurvived >= 3 && netWorthMan >= 45000) {
    return ENDING_BY_ID.three_crash_survivor;
  }
  if (
    state.allocation.cashPct >= 60 ||
    (financialAssetsMan > 0 && state.cashMan / financialAssetsMan >= 0.65)
  ) {
    return ENDING_BY_ID.safety_deposit_citizen;
  }
  if (state.career === 'public_servant' || hasFlag('public_track')) {
    return ENDING_BY_ID.public_servant_steady;
  }
  if (state.scamsDodged >= 3 && !hasFlag('scam_victim') && state.stats.literacy >= 78) {
    return ENDING_BY_ID.scam_proof_defender;
  }

  return ENDING_BY_ID.steady_ordinary_life;
}

export function estimateSameTierPercentile(birthTier: BirthTierId, netWorthMan: number): number {
  const baseline = BIRTH_TIER_META[birthTier].baselineNetWorth60Man;
  if (netWorthMan <= 0) return 96;
  const ratio = netWorthMan / Math.max(10000, baseline);
  // Smooth log-logistic percentile mapping: ratio=1.0 -> ~50%, ratio=2.0 -> ~15%, ratio=3.0 -> ~5%, ratio=0.4 -> ~84%
  const raw = 100 / (1 + Math.pow(Math.max(0.05, ratio), 2.15));
  return Math.max(1, Math.min(99, Math.round(raw)));
}

export function buildButterflyReport(state: LifeSimState): ButterflyImpact[] {
  const impacts: ButterflyImpact[] = [];
  const hasFlag = (f: string) => state.flags.includes(f);
  const { birthYear } = state.profile;

  if (hasFlag('childhood_shareholder')) {
    impacts.push({
      habit: '열 살 세뱃돈 주식 첫 매수',
      impact: '어린 나이에 주가 변동을 직접 겪어 하락장에서도 덜 흔들리는 장기 보유 감각으로 이어졌습니다.',
    });
  }
  if (hasFlag('econ_club')) {
    impacts.push({
      habit: '고등학교 경제 금융 동아리 활동',
      impact:
        birthYear < 1982
          ? '재무제표와 금리를 읽는 눈이 일찍 열려 성인기 고수익 사기와 비상장 함정을 걸러내는 밑거름이 되었습니다.'
          : '재무제표와 금리를 읽는 눈이 일찍 열려 성인기 리딩방과 비상장 사기를 걸러내는 밑거름이 되었습니다.',
    });
  }
  if (hasFlag('resell_hustler')) {
    impacts.push({
      habit: birthYear < 1990 ? '10대 물건 거래와 시세 감각 경험' : '10대 중고거래 리셀 경험',
      impact:
        birthYear < 1990
          ? '가격과 마진을 계산하는 실전 감각이 쌓여 20~30대 유통 부업과 협상 역량으로 연결되었습니다.'
          : '가격과 마진을 계산하는 실전 감각이 쌓여 20~30대 커머스 부업과 협상 역량으로 연결되었습니다.',
    });
  }
  if (hasFlag('allowance_ledger')) {
    impacts.push({
      habit: '어린 시절 선저축과 용돈 관리',
      impact: '월급이 들어오면 먼저 저축하고 남은 돈으로 생활하는 습관이 평생의 저축률을 지켜 주었습니다.',
    });
  }
  if (hasFlag('vocational_early_start')) {
    impacts.push({
      habit: birthYear < 1995 ? '실업계고 실무 기술 트랙 선택' : '특성화고 실무 기술 트랙 선택',
      impact: '학자금 빚 없이 또래보다 4년 먼저 월급을 받기 시작해 초기 복리 구간을 앞당겼습니다.',
    });
  }
  if (hasFlag('top_university')) {
    impacts.push({
      habit: '10대 후반 꾸준한 학습 역량 축적',
      impact: '20대 첫 직장 선택에서 대기업과 고소득 전문직 트랙의 문이 넓게 열렸습니다.',
    });
  }
  if (hasFlag('teen_part_time')) {
    impacts.push({
      habit: '청소년기 주말 아르바이트 경험',
      impact: '노동 시간과 시급의 가치를 체감해 불필요한 할부와 충동 소비를 줄이는 기준이 생겼습니다.',
    });
  }
  if (hasFlag('impulse_spender')) {
    impacts.push({
      habit: '어린 시절의 즉흥 소비 습관',
      impact: '당장의 행복감은 높았지만 성인이 된 뒤 생활비 눈높이를 낮추는 데 적지 않은 노력이 필요했습니다.',
    });
  }

  if (impacts.length === 0) {
    impacts.push({
      habit: '10대 시절의 균형 잡힌 일상과 휴식',
      impact: '과도한 경쟁에 지치지 않고 기초 체력과 평온한 성격을 지켜 50년 장기전을 완주하는 밑거름이 되었습니다.',
    });
  }

  return impacts.slice(0, 4);
}

export function buildLifeSimResult(state: LifeSimState, endReason: LifeEndReason): LifeSimResult {
  const ending = evaluateLifeEnding(state, endReason);
  const finalFinancialAssetsMan =
    state.cashMan + state.krStockMan + state.usStockMan + state.highRiskMan;
  const finalHomeEquityMan = state.homeValueMan - state.mortgageDebtMan;
  const finalDebtMan = state.mortgageDebtMan + state.otherDebtMan;
  const finalNetWorthMan = finalFinancialAssetsMan + finalHomeEquityMan - state.otherDebtMan;
  const peakNetWorthMan = state.netWorthHistory.reduce(
    (max, pt) => Math.max(max, pt.netWorthMan),
    finalNetWorthMan,
  );
  const sameTierBaselineMan = BIRTH_TIER_META[state.profile.birthTier].baselineNetWorth60Man;
  const estimatedTopPercentile = estimateSameTierPercentile(
    state.profile.birthTier,
    finalNetWorthMan,
  );

  const diffMan = finalNetWorthMan - sameTierBaselineMan;
  const peerComparisonLine =
    diffMan >= 0
      ? `같은 출발선(${BIRTH_TIER_META[state.profile.birthTier].shortLabel}) 평균 대비 ${formatKrwMan(diffMan)} 더 쌓아 상위 ${estimatedTopPercentile}% 구간에 도달했습니다.`
      : `같은 출발선(${BIRTH_TIER_META[state.profile.birthTier].shortLabel}) 평균보다 ${formatKrwMan(Math.abs(diffMan))} 낮은 상위 ${estimatedTopPercentile}% 구간으로 마무리했습니다.`;

  const keyMilestones = state.chronicle.filter((c) => c.isMilestone).slice(0, 8);

  return {
    ending,
    endReason,
    finalAge: state.age,
    finalYear: state.year,
    finalNetWorthMan,
    peakNetWorthMan,
    finalFinancialAssetsMan,
    finalHomeEquityMan,
    finalDebtMan,
    sameTierBaselineMan,
    estimatedTopPercentile,
    peerComparisonLine,
    butterflyEffects: buildButterflyReport(state),
    keyMilestones,
  };
}
