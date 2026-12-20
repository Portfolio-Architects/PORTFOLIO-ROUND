import {
  classifyWealthBand,
  getAdaptiveBirthTierSummary,
  getAdaptiveCityLabel,
  getAdaptiveRegionSummary,
  getAdaptiveStatLabels,
  getAdaptiveTraitSummary,
  getEraDisplayName,
  getEraPhase,
  LIFE_AXIS_IDS,
  LIFE_AXIS_LABELS,
  WEALTH_BAND_IDS,
  WEALTH_BAND_LABELS,
  type AdaptiveStatLabelItem,
} from './era-birth-helpers.js';
import type {
  HousingStatus,
  InvestDepthTier,
  PortfolioAllocation,
} from './types.js';

export {
  classifyWealthBand,
  getAdaptiveBirthTierSummary,
  getAdaptiveCityLabel,
  getAdaptiveRegionSummary,
  getAdaptiveStatLabels,
  getAdaptiveTraitSummary,
  getEraDisplayName,
  getEraPhase,
  LIFE_AXIS_IDS,
  LIFE_AXIS_LABELS,
  WEALTH_BAND_IDS,
  WEALTH_BAND_LABELS,
  type AdaptiveStatLabelItem,
};

export function hasHangulBatchim(word: string): boolean {
  const trimmed = word.trim();
  if (!trimmed) return false;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
}

export function withParticle(
  word: string,
  kind: 'iGa' | 'eunNeun' | 'eulReul' | 'waGwa' | 'euroRo',
): string {
  const trimmed = word.trim();
  if (!trimmed) return word;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  const jong = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : 0;
  const b = jong !== 0;
  if (kind === 'iGa') return `${word}${b ? '이' : '가'}`;
  if (kind === 'eunNeun') return `${word}${b ? '은' : '는'}`;
  if (kind === 'eulReul') return `${word}${b ? '을' : '를'}`;
  if (kind === 'euroRo') return `${word}${b && jong !== 8 ? '으로' : '로'}`;
  return `${word}${b ? '과' : '와'}`;
}

export function computeStateNetWorthMan(state: {
  cashMan: number;
  krStockMan: number;
  usStockMan: number;
  highRiskMan: number;
  homeValueMan: number;
  mortgageDebtMan: number;
  otherDebtMan: number;
}): number {
  return (
    state.cashMan +
    state.krStockMan +
    state.usStockMan +
    state.highRiskMan +
    (state.homeValueMan - state.mortgageDebtMan) -
    state.otherDebtMan
  );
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

const mkBuckets = (
  cash: string,
  krStock: string,
  usStock: string,
  highRisk: string,
  shortCash: string,
  shortKr: string,
  shortUs: string,
  shortHighRisk: string,
): AdaptiveBucketLabels => ({
  cash,
  krStock,
  usStock,
  highRisk,
  shortCash,
  shortKr,
  shortUs,
  shortHighRisk,
});

export function getAdaptiveBucketLabels(
  year: number,
  depthTier: InvestDepthTier,
): AdaptiveBucketLabels {
  if (year < 1956) return mkBuckets('저축과 화폐', '가게와 장사', '금과 현물', '미곡과 투기', '화폐', '장사', '현물', '투기');
  if (year < 2005) return mkBuckets('예적금', '국내주식', '외화와 금', '변동 큰 투자', '예금', '국내', '외화', '고변동');
  if (year >= 2056) {
    return depthTier === 'everyday'
      ? mkBuckets('안전자산', '국내 투자', '해외 투자', '미래 신산업', '안전', '국내', '해외', '신산업')
      : mkBuckets('안전자산 채권', '국내 기술주', '글로벌 우주 AI', '바이오 프런티어', '안전', '국내', '글로벌', '바이오');
  }
  if (depthTier === 'everyday') return mkBuckets('예금', '국내주식', '해외주식', '변동 큰 투자', '예금', '국내', '해외', '변동');
  if (depthTier === 'practical') return mkBuckets('예적금', '국내주식', '미국주식', '테마 투자', '예금', '국내', '미국', '테마');
  return mkBuckets('예적금 채권', '국내주식', '미국주식', '고위험 테마', '예금', '국내', '미국', '고위험');
}

const HOUSING_LABELS_EARLY: Readonly<Record<HousingStatus, string>> = {
  parents: '부모님 댁',
  monthly_rent: '셋방',
  jeonse: '전세방',
  owner: '내 집과 터',
};

const HOUSING_LABELS_MODERN: Readonly<Record<HousingStatus, string>> = {
  parents: '부모님 댁',
  monthly_rent: '월세',
  jeonse: '전세',
  owner: '자가 보유',
};

export function getAdaptiveHousingLabel(housing: HousingStatus, year: number): string {
  return (year < 1960 ? HOUSING_LABELS_EARLY : HOUSING_LABELS_MODERN)[housing];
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

const mkMarketLabels = (
  krLabel: string,
  krShort: string,
  usLabel: string,
  usShort: string,
  housingLabel: string,
  rateLabel: string,
  rateShort: string,
): AdaptiveMarketLabels => ({
  krLabel,
  krShort,
  usLabel,
  usShort,
  housingLabel,
  rateLabel,
  rateShort,
});

export function getAdaptiveMarketLabels(
  year: number,
  depthTier: InvestDepthTier,
): AdaptiveMarketLabels {
  if (year < 1956) return mkMarketLabels('상업 경기', '상업', '금 현물', '금', '땅과 집', '이자율', '이자');
  if (year < 1983) return mkMarketLabels('국내 증시', '증시', '외화 금', '외화', '집값', '대출금리', '금리');
  if (year >= 2056) return mkMarketLabels('국내 증시', '국내', '글로벌 AI', '글로벌', '주거', '금리', '금리');
  if (depthTier === 'everyday') return mkMarketLabels('국내 주식', '국내', '해외 주식', '해외', '집값', '대출 이자', '이자');
  return mkMarketLabels('코스피', '코스피', '미국주식', '미국', '주택', '대출금리', '금리');
}

export interface AdaptivePreset {
  id: string;
  label: string;
  allocation: PortfolioAllocation;
}

const PRESET_ALLOCS_DEFAULT: readonly (readonly [string, PortfolioAllocation])[] = [
  ['safe', { cashPct: 70, krStockPct: 10, usStockPct: 20, highRiskPct: 0 }],
  ['balanced', { cashPct: 25, krStockPct: 25, usStockPct: 45, highRiskPct: 5 }],
  ['us_focus', { cashPct: 15, krStockPct: 15, usStockPct: 65, highRiskPct: 5 }],
  ['aggressive', { cashPct: 5, krStockPct: 20, usStockPct: 45, highRiskPct: 30 }],
];

const PRESET_ALLOCS_PRE1956: readonly (readonly [string, PortfolioAllocation])[] = [
  PRESET_ALLOCS_DEFAULT[0]!,
  ['balanced', { cashPct: 25, krStockPct: 35, usStockPct: 35, highRiskPct: 5 }],
  PRESET_ALLOCS_DEFAULT[2]!,
  ['aggressive', { cashPct: 5, krStockPct: 25, usStockPct: 40, highRiskPct: 30 }],
];

const mkPresets = (
  labels: readonly [string, string, string, string],
  allocs = PRESET_ALLOCS_DEFAULT,
): readonly AdaptivePreset[] =>
  allocs.map(([id, allocation], i) => ({ id, label: labels[i]!, allocation: { ...allocation } }));

export function getAdaptivePortfolioPresets(
  year: number,
  depthTier: InvestDepthTier,
): readonly AdaptivePreset[] {
  if (year < 1956) return mkPresets(['화폐 보관', '장사 균형', '금 현물 중심', '공격 투기'], PRESET_ALLOCS_PRE1956);
  if (year >= 2056) return mkPresets(['안전자산 위주', '균형 분산', '글로벌 우주 AI', '바이오 프런티어']);
  if (depthTier === 'everyday') return mkPresets(['예금 위주', '골고루 분산', '해외 비중 확대', '공격적 도전']);
  return mkPresets(['예적금 안전', '한미 균형', '미국 중심', '공격 성장']);
}

const NATIVE_DECADE_PREFIX = '서른 마흔 쉰 예순 일흔 여든 아흔'.split(' ');
const YOUNG_AGE_WORDS =
  '여덟 아홉 열 열한 열두 열세 열네 열다섯 열여섯 열일곱 열여덟 열아홉 스무 스물한 스물두'.split(
    ' ',
  );
const ageSubBand = (ones: number): string => (ones <= 3 ? '초반' : ones <= 6 ? '중반' : '후반');

/**
 * Formats an adult age into an exact live Korean decade sub-band
 * (e.g. 38 -> "30대 후반", 42 -> "40대 초반", 55 -> "50대 중반", 83 -> "80대 초반", 102 -> "102세").
 */
export function formatDecadeSubBand(age: number): string {
  if (age < 10 || age >= 100) return `${age}세`;
  return `${Math.floor(age / 10) * 10}대 ${ageSubBand(age % 10)}`;
}

/**
 * Formats an adult age into natural native Korean age-band phrasing
 * (e.g. 72 -> "일흔 초반", 75 -> "일흔 중반", 80 -> "여든", 83 -> "여든 초반", 94 -> "아흔 중반", 100 -> "백 세").
 */
export function formatKoreanNativeAgeBand(age: number): string {
  if (age >= 100) return age === 100 ? '백 세' : `${age}세`;
  const prefix = NATIVE_DECADE_PREFIX[Math.floor(age / 10) - 3];
  if (!prefix) return `${age}세`;
  const ones = age % 10;
  return ones === 0 ? prefix : `${prefix} ${ageSubBand(ones)}`;
}

/**
 * Formats ages 8~22 in exact native Korean ("열한 살", "스물한 살") or compact headline form ("열다섯", "열일곱").
 */
export function formatKoreanYoungAge(age: number, style: 'sal' | 'short' = 'sal'): string {
  const word = YOUNG_AGE_WORDS[age - 8];
  if (style === 'short') {
    return age >= 14 && age <= 19 && word ? (age === 14 ? '열넷' : word) : `${age}세`;
  }
  return word ? `${word} 살` : `${age}세`;
}
