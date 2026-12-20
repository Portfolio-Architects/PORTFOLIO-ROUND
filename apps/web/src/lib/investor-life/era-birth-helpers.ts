import type {
  BirthTierId,
  EraPhase,
  InvestDepthTier,
  LifeAxisId,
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
