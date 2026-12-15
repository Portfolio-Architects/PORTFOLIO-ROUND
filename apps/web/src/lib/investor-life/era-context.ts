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

const PRE1945_CITY_MAP: Readonly<Record<string, string>> = {
  '경기 성남시': '경기 광주군',
  '경기 고양시': '경기 고양군',
  '경기 화성시': '경기 화성군',
  '인천 연수구': '인천항',
  '부산 해운대구': '부산 동래',
  '대구 수성구': '대구부',
  '대전 유성구': '대전 읍내',
  '광주 서구': '광주 읍내',
  '울산 남구': '울산 읍내',
};

const isGangnam3 = (c: string) =>
  c === '서울 강남구' || c === '서울 서초구' || c === '서울 송파구';

export function getAdaptiveCityLabel(cityName: string, year: number): string {
  if (year < 1945) {
    if (isGangnam3(cityName)) return '경성 한강 남쪽';
    if (cityName.startsWith('서울')) return '경성 (서울)';
    return PRE1945_CITY_MAP[cityName] ?? cityName.replace(/시$/, '읍');
  }
  if (year < 1975) {
    if (isGangnam3(cityName)) return '서울 영동권';
    if (cityName === '경기 성남시') return '경기 광주권';
  }
  return cityName;
}

const EARLY_REGION_SUMMARIES: Readonly<Record<RegionId, string>> = {
  seoul_gangnam:
    '서울 도심 인근의 너른 들판과 나루터가 가까운 터로, 시대가 열리면 큰 변화가 밀려올 자리입니다.',
  seoul_other:
    '상점과 학교, 일감이 가장 먼저 모이는 수도 한복판이지만 집값과 생활비 부담도 만만치 않습니다.',
  metro_suburb:
    '수도권 철도와 장터를 오가기 좋은 근교 생활권으로, 도심 일자리와 시골 인심이 함께 맞물립니다.',
  regional_metro:
    '항구와 철도, 지역 상권이 살아 있는 큰 고장으로, 고향에 뿌리내릴지 서울로 올라갈지 갈림길이 열립니다.',
  rural_town:
    '논밭과 장날 풍경이 익숙한 고향 마을에서 출발해 성인이 되면 상경이나 지역 정착을 고르게 됩니다.',
};

export function getAdaptiveRegionSummary(regionId: RegionId, year: number, modernSummary: string): string {
  return year >= 1965 ? modernSummary : EARLY_REGION_SUMMARIES[regionId];
}

const EARLY_BIRTH_TIER_SUMMARIES: Readonly<Record<BirthTierId, string>> = {
  top5: '집안의 토대와 배움 여력이 넉넉하게 열려 있지만 격변기에는 가진 터전을 지켜내는 눈이 필요합니다.',
  upper: '굶주림 걱정 없이 글공부와 기술을 익힐 여유가 있으며 비교적 든든한 바탕 위에서 출발합니다.',
  middle: '보통 살림의 가정에서 출발해 본인의 손재주와 성실함, 시대를 읽는 선택으로 앞날을 열어 갑니다.',
  lower: '어릴 때부터 집안일을 거들고 스스로 밥벌이를 챙겨야 할 가능성이 높아 알뜰한 살림 감각이 중요합니다.',
  bottom10: '맨손으로 거친 세월을 건너야 하지만 작은 저축 습관과 버티는 힘이 가장 큰 반전을 만들어 냅니다.',
};

export function getAdaptiveBirthTierSummary(
  tierId: BirthTierId,
  year: number,
  modernSummary: string,
): string {
  return year >= 1965 ? modernSummary : EARLY_BIRTH_TIER_SUMMARIES[tierId];
}

const EARLY_TRAIT_SUMMARIES: Readonly<Record<TraitId, string>> = {
  number_sense: '셈이 빠르고 값의 차이를 잘 가려내어 장사와 살림 꾸리는 감각이 일찍 틉니다.',
  competitive: '승부욕과 끈기가 강해 일 실력이 빠르게 늘지만 무리하다 지치지 않도록 돌봐야 합니다.',
  cautious: '돌다리도 두드려 보는 성격 덕분에 허튼 지출과 사기를 잘 피해 갑니다.',
  social: '사람들과 금방 어울려 동네 인심과 일터 인연이 두텁게 쌓입니다.',
  stamina: '타고난 체력이 튼튼해 고된 일과 거친 세월을 꿋꿋이 버텨 냅니다.',
  curious: '새 문물과 세상 돌아가는 일에 눈이 밝아 변화가 올 때 길을 빨리 찾습니다.',
};

export function getAdaptiveTraitSummary(traitId: TraitId, year: number, modernSummary: string): string {
  if (year >= 1965) {
    return traitId === 'number_sense'
      ? '계산과 돈 흐름에 감이 빨라 어릴 때부터 돈 감각이 높게 출발합니다.'
      : modernSummary;
  }
  return EARLY_TRAIT_SUMMARIES[traitId];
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

export const LIFE_AXIS_IDS: readonly LifeAxisId[] = /*#__PURE__*/ Object.keys(
  LIFE_AXIS_LABELS,
) as LifeAxisId[];

export const WEALTH_BAND_LABELS: Record<WealthBandId, string> = {
  debt: '부채 적자 구간',
  under_1eok: '1억 원 미만',
  '1_to_3eok': '1억~3억 원',
  '3_to_6eok': '3억~6억 원',
  '6_to_10eok': '6억~10억 원',
  over_10eok: '10억 원 이상',
};

export const WEALTH_BAND_IDS: readonly WealthBandId[] = /*#__PURE__*/ Object.keys(
  WEALTH_BAND_LABELS,
) as WealthBandId[];

export function classifyWealthBand(netWorthMan: number): WealthBandId {
  if (netWorthMan < 0) return 'debt';
  if (netWorthMan < 10000) return 'under_1eok';
  if (netWorthMan < 30000) return '1_to_3eok';
  if (netWorthMan < 60000) return '3_to_6eok';
  if (netWorthMan < 100000) return '6_to_10eok';
  return 'over_10eok';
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
