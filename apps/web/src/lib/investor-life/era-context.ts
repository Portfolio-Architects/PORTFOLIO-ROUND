import type {
  EraPhase,
  HousingStatus,
  InvestDepthTier,
  LifeAxisId,
  PortfolioAllocation,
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
  if (year < 1945 && cityName.startsWith('서울')) {
    return `경성 (${cityName})`;
  }
  return cityName;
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
