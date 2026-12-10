import type {
  BirthTierId,
  EraPhase,
  HousingStatus,
  InvestDepthTier,
  LifeAxisId,
  PortfolioAllocation,
  RegionId,
  TraitId,
  WealthBandId,
} from './types.js';

export function getEraPhase(year: number): EraPhase {
  if (year < 1945) return 'pre_market_colonial';
  if (year <= 1955) return 'liberation_war';
  if (year <= 1974) return 'industrial_early';
  if (year <= 2026) return 'modern_korea';
  if (year <= 2055) return 'near_future_ai';
  return 'far_future_bio';
}

export function getEraDisplayName(year: number): string {
  const phase = getEraPhase(year);
  switch (phase) {
    case 'pre_market_colonial':
      return year < 1910 ? '대한제국 말기' : '일제강점기';
    case 'liberation_war':
      return year < 1950 ? '해방 격변기' : year <= 1953 ? '전쟁 피난기' : '전후 복구기';
    case 'industrial_early':
      return year < 1965 ? '전후 재건기' : '초기 산업화';
    case 'modern_korea':
      return year < 1997 ? '고도성장기' : year < 2010 ? '외환위기 이후' : '현대 한국';
    case 'near_future_ai':
      return '근미래 AI 시대';
    case 'far_future_bio':
      return '초장수 바이오 시대';
  }
}

export function getInvestDepthTier(investDepth: number): InvestDepthTier {
  if (investDepth < 25) return 'everyday';
  if (investDepth < 55) return 'practical';
  return 'deep';
}

export interface AdaptiveBucketLabels {
  cash: string;
  krStock: string;
  usStock: string;
  highRisk: string;
  shortCash: string;
  shortKr: string;
  shortUs: string;
  shortHighRisk: string;
}

export function getAdaptiveBucketLabels(
  year: number,
  depthTier: InvestDepthTier,
): AdaptiveBucketLabels {
  if (year < 1956) {
    return {
      cash: '저축과 화폐',
      krStock: '가게와 장사',
      usStock: '금과 현물',
      highRisk: '미곡과 투기',
      shortCash: '화폐',
      shortKr: '장사',
      shortUs: '현물',
      shortHighRisk: '투기',
    };
  }
  if (year < 2005) {
    return {
      cash: '예적금',
      krStock: '국내주식',
      usStock: '외화와 금',
      highRisk: '변동 큰 투자',
      shortCash: '예금',
      shortKr: '국내',
      shortUs: '외화',
      shortHighRisk: '고변동',
    };
  }
  if (year >= 2056) {
    if (depthTier === 'everyday') {
      return {
        cash: '안전자산',
        krStock: '국내 투자',
        usStock: '해외 투자',
        highRisk: '미래 신산업',
        shortCash: '안전',
        shortKr: '국내',
        shortUs: '해외',
        shortHighRisk: '신산업',
      };
    }
    return {
      cash: '안전자산 채권',
      krStock: '국내 기술주',
      usStock: '글로벌 우주 AI',
      highRisk: '바이오 프런티어',
      shortCash: '안전',
      shortKr: '국내',
      shortUs: '글로벌',
      shortHighRisk: '바이오',
    };
  }
  if (depthTier === 'everyday') {
    return {
      cash: '예금',
      krStock: '국내주식',
      usStock: '해외주식',
      highRisk: '변동 큰 투자',
      shortCash: '예금',
      shortKr: '국내',
      shortUs: '해외',
      shortHighRisk: '변동',
    };
  }
  if (depthTier === 'practical') {
    return {
      cash: '예적금',
      krStock: '국내주식',
      usStock: '미국주식',
      highRisk: '테마 투자',
      shortCash: '예금',
      shortKr: '국내',
      shortUs: '미국',
      shortHighRisk: '테마',
    };
  }
  return {
    cash: '예적금 채권',
    krStock: '국내주식',
    usStock: '미국주식',
    highRisk: '고위험 테마',
    shortCash: '예금',
    shortKr: '국내',
    shortUs: '미국',
    shortHighRisk: '고위험',
  };
}

export interface AdaptiveStatLabelItem {
  key: 'career' | 'literacy' | 'happiness' | 'health';
  label: string;
  shortLabel: string;
}

export function getAdaptiveStatLabels(depthTier: InvestDepthTier): readonly AdaptiveStatLabelItem[] {
  if (depthTier === 'deep') {
    return [
      { key: 'career', label: '소득역량', shortLabel: '소득' },
      { key: 'literacy', label: '금융감각', shortLabel: '금융' },
      { key: 'happiness', label: '행복', shortLabel: '행복' },
      { key: 'health', label: '건강', shortLabel: '건강' },
    ];
  }
  return [
    { key: 'career', label: '일 실력', shortLabel: '일' },
    { key: 'literacy', label: '돈 감각', shortLabel: '돈' },
    { key: 'happiness', label: '행복', shortLabel: '행복' },
    { key: 'health', label: '건강', shortLabel: '건강' },
  ];
}

export function getAdaptiveHousingLabel(housing: HousingStatus, year: number): string {
  if (year < 1960) {
    switch (housing) {
      case 'parents':
        return '부모님 댁';
      case 'monthly_rent':
        return '셋방';
      case 'jeonse':
        return '전세방';
      case 'owner':
        return '내 집과 터';
    }
  }
  switch (housing) {
    case 'parents':
      return '부모님 댁';
    case 'monthly_rent':
      return '월세';
    case 'jeonse':
      return '전세';
    case 'owner':
      return '자가 보유';
  }
}

export function getAdaptiveCityLabel(cityName: string, year: number): string {
  if (year < 1945) {
    if (cityName === '서울 강남구' || cityName === '서울 서초구' || cityName === '서울 송파구') {
      return '경성 한강 남쪽';
    }
    if (cityName.startsWith('서울')) return '경성 (서울)';
    if (cityName === '경기 성남시') return '경기 광주군';
    if (cityName === '경기 고양시') return '경기 고양군';
    if (cityName === '경기 화성시') return '경기 화성군';
    if (cityName === '인천 연수구') return '인천항';
    if (cityName === '부산 해운대구') return '부산 동래';
    if (cityName === '대구 수성구') return '대구부';
    if (cityName === '대전 유성구') return '대전 읍내';
    if (cityName === '광주 서구') return '광주 읍내';
    if (cityName === '울산 남구') return '울산 읍내';
    return cityName.replace(/시$/, '읍');
  }
  if (year < 1975) {
    if (cityName === '서울 강남구' || cityName === '서울 서초구' || cityName === '서울 송파구') {
      return '서울 영동권';
    }
    if (cityName === '경기 성남시') return '경기 광주권';
  }
  return cityName;
}

export function getAdaptiveRegionSummary(regionId: RegionId, year: number, modernSummary: string): string {
  if (year >= 1965) return modernSummary;
  switch (regionId) {
    case 'seoul_gangnam':
      return '서울 도심 인근의 너른 들판과 나루터가 가까운 터로, 시대가 열리면 큰 변화가 밀려올 자리입니다.';
    case 'seoul_other':
      return '상점과 학교, 일감이 가장 먼저 모이는 수도 한복판이지만 집값과 생활비 부담도 만만치 않습니다.';
    case 'metro_suburb':
      return '수도권 철도와 장터를 오가기 좋은 근교 생활권으로, 도심 일자리와 시골 인심이 함께 맞물립니다.';
    case 'regional_metro':
      return '항구와 철도, 지역 상권이 살아 있는 큰 고장으로, 고향에 뿌리내릴지 서울로 올라갈지 갈림길이 열립니다.';
    case 'rural_town':
      return '논밭과 장날 풍경이 익숙한 고향 마을에서 출발해 성인이 되면 상경이나 지역 정착을 고르게 됩니다.';
  }
}

export function getAdaptiveBirthTierSummary(
  tierId: BirthTierId,
  year: number,
  modernSummary: string,
): string {
  if (year >= 1965) return modernSummary;
  switch (tierId) {
    case 'top5':
      return '집안의 토대와 배움 여력이 넉넉하게 열려 있지만 격변기에는 가진 터전을 지켜내는 눈이 필요합니다.';
    case 'upper':
      return '굶주림 걱정 없이 글공부와 기술을 익힐 여유가 있으며 비교적 든든한 바탕 위에서 출발합니다.';
    case 'middle':
      return '보통 살림의 가정에서 출발해 본인의 손재주와 성실함, 시대를 읽는 선택으로 앞날을 열어 갑니다.';
    case 'lower':
      return '어릴 때부터 집안일을 거들고 스스로 밥벌이를 챙겨야 할 가능성이 높아 알뜰한 살림 감각이 중요합니다.';
    case 'bottom10':
      return '맨손으로 거친 세월을 건너야 하지만 작은 저축 습관과 버티는 힘이 가장 큰 반전을 만들어 냅니다.';
  }
}

export function getAdaptiveTraitSummary(traitId: TraitId, year: number, modernSummary: string): string {
  if (year >= 1965 && traitId !== 'number_sense') return modernSummary;
  switch (traitId) {
    case 'number_sense':
      return year < 1965
        ? '셈이 빠르고 값의 차이를 잘 가려내어 장사와 살림 꾸리는 감각이 일찍 틉니다.'
        : '계산과 돈 흐름에 감이 빨라 어릴 때부터 돈 감각이 높게 출발합니다.';
    case 'competitive':
      return '승부욕과 끈기가 강해 일 실력이 빠르게 늘지만 무리하다 지치지 않도록 돌봐야 합니다.';
    case 'cautious':
      return '돌다리도 두드려 보는 성격 덕분에 허튼 지출과 사기를 잘 피해 갑니다.';
    case 'social':
      return '사람들과 금방 어울려 동네 인심과 일터 인연이 두텁게 쌓입니다.';
    case 'stamina':
      return '타고난 체력이 튼튼해 고된 일과 거친 세월을 꿋꿋이 버텨 냅니다.';
    case 'curious':
      return '새 문물과 세상 돌아가는 일에 눈이 밝아 변화가 올 때 길을 빨리 찾습니다.';
  }
}

export interface AdaptiveMarketLabels {
  krLabel: string;
  krShort: string;
  usLabel: string;
  usShort: string;
  housingLabel: string;
  rateLabel: string;
  rateShort: string;
}

export function getAdaptiveMarketLabels(
  year: number,
  depthTier: InvestDepthTier,
): AdaptiveMarketLabels {
  if (year < 1956) {
    return {
      krLabel: '상업 경기',
      krShort: '상업',
      usLabel: '금 현물',
      usShort: '금',
      housingLabel: '땅과 집',
      rateLabel: '이자율',
      rateShort: '이자',
    };
  }
  if (year < 1983) {
    return {
      krLabel: '국내 증시',
      krShort: '증시',
      usLabel: '외화 금',
      usShort: '외화',
      housingLabel: '집값',
      rateLabel: '대출금리',
      rateShort: '금리',
    };
  }
  if (year >= 2056) {
    return {
      krLabel: '국내 증시',
      krShort: '국내',
      usLabel: '글로벌 AI',
      usShort: '글로벌',
      housingLabel: '주거',
      rateLabel: '금리',
      rateShort: '금리',
    };
  }
  if (depthTier === 'everyday') {
    return {
      krLabel: '국내 주식',
      krShort: '국내',
      usLabel: '해외 주식',
      usShort: '해외',
      housingLabel: '집값',
      rateLabel: '대출 이자',
      rateShort: '이자',
    };
  }
  return {
    krLabel: '코스피',
    krShort: '코스피',
    usLabel: '미국주식',
    usShort: '미국',
    housingLabel: '주택',
    rateLabel: '대출금리',
    rateShort: '금리',
  };
}

export interface AdaptivePreset {
  id: string;
  label: string;
  allocation: PortfolioAllocation;
}

export function getAdaptivePortfolioPresets(
  year: number,
  depthTier: InvestDepthTier,
): readonly AdaptivePreset[] {
  if (year < 1956) {
    return [
      {
        id: 'safe',
        label: '화폐 보관',
        allocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
      },
      {
        id: 'balanced',
        label: '장사 균형',
        allocation: { cashPct: 25, krStockPct: 35, usStockPct: 35, highRiskPct: 5 },
      },
      {
        id: 'us_focus',
        label: '금 현물 중심',
        allocation: { cashPct: 15, krStockPct: 15, usStockPct: 65, highRiskPct: 5 },
      },
      {
        id: 'aggressive',
        label: '공격 투기',
        allocation: { cashPct: 5, krStockPct: 25, usStockPct: 40, highRiskPct: 30 },
      },
    ];
  }
  if (year >= 2056) {
    return [
      {
        id: 'safe',
        label: '안전자산 위주',
        allocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
      },
      {
        id: 'balanced',
        label: '균형 분산',
        allocation: { cashPct: 25, krStockPct: 25, usStockPct: 45, highRiskPct: 5 },
      },
      {
        id: 'us_focus',
        label: '글로벌 우주 AI',
        allocation: { cashPct: 15, krStockPct: 15, usStockPct: 65, highRiskPct: 5 },
      },
      {
        id: 'aggressive',
        label: '바이오 프런티어',
        allocation: { cashPct: 5, krStockPct: 20, usStockPct: 45, highRiskPct: 30 },
      },
    ];
  }
  if (depthTier === 'everyday') {
    return [
      {
        id: 'safe',
        label: '예금 위주',
        allocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
      },
      {
        id: 'balanced',
        label: '골고루 분산',
        allocation: { cashPct: 25, krStockPct: 25, usStockPct: 45, highRiskPct: 5 },
      },
      {
        id: 'us_focus',
        label: '해외 비중 확대',
        allocation: { cashPct: 15, krStockPct: 15, usStockPct: 65, highRiskPct: 5 },
      },
      {
        id: 'aggressive',
        label: '공격적 도전',
        allocation: { cashPct: 5, krStockPct: 20, usStockPct: 45, highRiskPct: 30 },
      },
    ];
  }
  return [
    {
      id: 'safe',
      label: '예적금 안전',
      allocation: { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 },
    },
    {
      id: 'balanced',
      label: '한미 균형',
      allocation: { cashPct: 25, krStockPct: 25, usStockPct: 45, highRiskPct: 5 },
    },
    {
      id: 'us_focus',
      label: '미국 중심',
      allocation: { cashPct: 15, krStockPct: 15, usStockPct: 65, highRiskPct: 5 },
    },
    {
      id: 'aggressive',
      label: '공격 성장',
      allocation: { cashPct: 5, krStockPct: 20, usStockPct: 45, highRiskPct: 30 },
    },
  ];
}

export const LIFE_AXIS_IDS: readonly LifeAxisId[] = [
  'ordinary_steady',
  'family_warmth',
  'home_roots',
  'career_craft',
  'compound_investor',
  'entrepreneur_builder',
  'crisis_survivor',
  'minimal_freedom',
  'late_care_giver',
  'bio_longevity',
] as const;

export const LIFE_AXIS_LABELS: Record<LifeAxisId, string> = {
  ordinary_steady: '평범한 일상 완주',
  family_warmth: '가족과 시간 중심',
  home_roots: '내 집과 정착 중심',
  career_craft: '일과 실력 중심',
  compound_investor: '장기 복리 투자',
  entrepreneur_builder: '창업과 사업 도전',
  crisis_survivor: '격변과 재기 돌파',
  minimal_freedom: '소박한 자립과 여유',
  late_care_giver: '돌봄과 책임의 삶',
  bio_longevity: '초장수 바이오 시대',
};

export const WEALTH_BAND_IDS: readonly WealthBandId[] = [
  'debt',
  'under_1eok',
  '1_to_3eok',
  '3_to_6eok',
  '6_to_10eok',
  'over_10eok',
] as const;

export const WEALTH_BAND_LABELS: Record<WealthBandId, string> = {
  debt: '부채 적자 구간',
  under_1eok: '1억 원 미만',
  '1_to_3eok': '1억~3억 원',
  '3_to_6eok': '3억~6억 원',
  '6_to_10eok': '6억~10억 원',
  over_10eok: '10억 원 이상',
};

export function classifyWealthBand(netWorthMan: number): WealthBandId {
  if (netWorthMan < 0) return 'debt';
  if (netWorthMan < 10000) return 'under_1eok';
  if (netWorthMan < 30000) return '1_to_3eok';
  if (netWorthMan < 60000) return '3_to_6eok';
  if (netWorthMan < 100000) return '6_to_10eok';
  return 'over_10eok';
}

const KOREAN_NATIVE_DECADE_PREFIX: Readonly<Record<number, string>> = {
  30: '서른',
  40: '마흔',
  50: '쉰',
  60: '예순',
  70: '일흔',
  80: '여든',
  90: '아흔',
};

const KOREAN_YOUNG_AGE_WITH_SAL: Readonly<Record<number, string>> = {
  8: '여덟 살',
  9: '아홉 살',
  10: '열 살',
  11: '열한 살',
  12: '열두 살',
  13: '열세 살',
  14: '열네 살',
  15: '열다섯 살',
  16: '열여섯 살',
  17: '열일곱 살',
  18: '열여덟 살',
  19: '열아홉 살',
  20: '스무 살',
  21: '스물한 살',
  22: '스물두 살',
};

const KOREAN_YOUNG_AGE_SHORT: Readonly<Record<number, string>> = {
  14: '열넷',
  15: '열다섯',
  16: '열여섯',
  17: '열일곱',
  18: '열여덟',
  19: '열아홉',
};

/**
 * Formats an adult age into an exact live Korean decade sub-band
 * (e.g. 38 -> "30대 후반", 42 -> "40대 초반", 55 -> "50대 중반", 83 -> "80대 초반", 102 -> "102세").
 */
export function formatDecadeSubBand(age: number): string {
  if (age < 10 || age >= 100) return `${age}세`;
  const decade = Math.floor(age / 10) * 10;
  const ones = age % 10;
  const sub = ones <= 3 ? '초반' : ones <= 6 ? '중반' : '후반';
  return `${decade}대 ${sub}`;
}

/**
 * Formats an adult age into natural native Korean age-band phrasing
 * (e.g. 72 -> "일흔 초반", 75 -> "일흔 중반", 80 -> "여든", 83 -> "여든 초반", 94 -> "아흔 중반", 100 -> "백 세").
 */
export function formatKoreanNativeAgeBand(age: number): string {
  if (age >= 100) return age === 100 ? '백 세' : `${age}세`;
  const decade = Math.floor(age / 10) * 10;
  const prefix = KOREAN_NATIVE_DECADE_PREFIX[decade];
  if (!prefix) return `${age}세`;
  const ones = age % 10;
  if (ones === 0) return prefix;
  if (ones <= 3) return `${prefix} 초반`;
  if (ones <= 6) return `${prefix} 중반`;
  return `${prefix} 후반`;
}

/**
 * Formats ages 8~22 in exact native Korean ("열한 살", "스물한 살") or compact headline form ("열다섯", "열일곱").
 */
export function formatKoreanYoungAge(age: number, style: 'sal' | 'short' = 'sal'): string {
  if (style === 'short') {
    return KOREAN_YOUNG_AGE_SHORT[age] ?? `${age}세`;
  }
  return KOREAN_YOUNG_AGE_WITH_SAL[age] ?? `${age}세`;
}
