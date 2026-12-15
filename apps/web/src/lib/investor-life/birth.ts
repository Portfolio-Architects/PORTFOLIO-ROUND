import { deriveSeedAvatar } from './avatar-diorama.js';
import { deriveFamilyBackdrop, hashBirthUint } from './birth-backdrop.js';
export { deriveFamilyBackdrop };
import type {
  AvatarGenderId,
  BirthProfile,
  BirthTierId,
  CareerId,
  CohortId,
  HousingStatus,
  LifeStats,
  RegionId,
  TraitId,
} from './types.js';

export interface PrngStep {
  value: number;
  nextState: number;
}

/**
 * Deterministic mulberry32 step returning a float in [0, 1) and the next uint32 state.
 */
export function nextRandom(state: number): PrngStep {
  const next = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: next >>> 0 };
}

export function normalizeSeed(seed?: number): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    const normalized = Math.floor(Math.abs(seed)) >>> 0;
    return normalized === 0 ? 0x9e3779b9 : normalized;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0]! || 0x9e3779b9;
  }
  return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 0x9e3779b9;
}

export interface CohortMeta {
  id: CohortId;
  label: string;
  minYear: number;
  maxYear: number;
  weight: number;
  summary: string;
}

const mkCohort = (
  id: CohortId,
  label: string,
  minYear: number,
  maxYear: number,
  weight: number,
  summary: string,
): CohortMeta => ({ id, label, minYear, maxYear, weight, summary });

export const COHORT_LIST: readonly CohortMeta[] = [
  mkCohort('colonial_dawn', '근대 개항과 일제강점기 세대', 1900, 1929, 0.07, '대한제국 말기와 일제강점기, 광복과 6.25 전쟁, 전후 재건까지 근현대 격변을 온몸으로 건넙니다.'),
  mkCohort('war_reconstruct', '해방과 전쟁 복구 세대', 1930, 1949, 0.09, '전쟁 피난과 화폐개혁, 초기 산업화와 경제개발 계획을 거쳐 현대 한국의 기반을 세웁니다.'),
  mkCohort('baby_boom_miracle', '전후 베이비붐 세대', 1950, 1964, 0.1, '고도성장기와 올림픽 호황, 외환위기를 지나 초고령 사회 노후까지 긴 세월을 살아냅니다.'),
  mkCohort('gen_x_industrial', '산업화 말기 X세대', 1965, 1974, 0.13, '3저 호황과 1997년 외환위기를 사회 초년과 30대에 정면으로 통과하고 AI 시대 노후를 맞습니다.'),
  mkCohort('imf_dotcom', 'IMF 닷컴 세대', 1975, 1984, 0.17, '취업 문턱의 외환위기와 닷컴 붕괴, 30대 금융위기, 40대 동학개미 장세를 거쳐 노년을 맞습니다.'),
  mkCohort('millennial_yeonkkeul', '밀레니얼 영끌 세대', 1985, 1994, 0.19, '저금리 시대에 취업해 2020년 코로나 반등과 2021년 영끌, 2022년 금리 쇼크와 AI 전환기를 건넙니다.'),
  mkCohort('gen_z_ai', 'Z세대 서학개미 AI 세대', 1995, 2005, 0.15, '10대부터 글로벌 시장과 AI 산업 변화를 접하며 근미래와 초장수 바이오 시대까지 살아갑니다.'),
  mkCohort('gen_alpha_cyber', '알파 미래 바이오 세대', 2006, 2026, 0.1, 'AI 자동화와 초고령 사회에서 자라나 2056년 이후 인공장기와 노화 지연 시대를 직접 살아갑니다.'),
] as const;

export interface RegionMeta {
  id: RegionId;
  label: string;
  shortLabel: string;
  weight: number;
  cities: readonly string[];
  housingPriceMultiplier: number;
  livingCostMultiplier: number;
  rentAnnualMan: number;
  jeonseDepositMan: number;
  careerStartBonus: number;
  literacyStartBonus: number;
  commuteHealthDelta: number;
  summary: string;
}

const mkRegion = (
  id: RegionId,
  label: string,
  shortLabel: string,
  weight: number,
  cities: readonly string[],
  housingPriceMultiplier: number,
  livingCostMultiplier: number,
  rentAnnualMan: number,
  jeonseDepositMan: number,
  careerStartBonus: number,
  literacyStartBonus: number,
  commuteHealthDelta: number,
  summary: string,
): RegionMeta => ({
  id,
  label,
  shortLabel,
  weight,
  cities,
  housingPriceMultiplier,
  livingCostMultiplier,
  rentAnnualMan,
  jeonseDepositMan,
  careerStartBonus,
  literacyStartBonus,
  commuteHealthDelta,
  summary,
});

export const REGION_META: Record<RegionId, RegionMeta> = {
  seoul_gangnam: mkRegion('seoul_gangnam', '서울 강남권', '서울 강남', 0.04, ['서울 강남구', '서울 서초구', '서울 송파구'], 2.15, 1.28, 1680, 52000, 7, 6, 0, '교육과 금융 정보 접근성이 가장 높지만 주거 진입 장벽과 소비 비교 압박도 큽니다.'),
  seoul_other: mkRegion('seoul_other', '서울 강북 및 기타', '서울 기타', 0.15, ['서울 마포구', '서울 노원구', '서울 관악구', '서울 성동구', '서울 강서구'], 1.42, 1.12, 1200, 34000, 4, 3, 0, '일자리 접근성과 대중교통이 유리하지만 서울 내 집 마련 문턱을 넘어야 합니다.'),
  metro_suburb: mkRegion('metro_suburb', '경기 인천 수도권', '수도권', 0.31, ['경기 수원시', '경기 용인시', '경기 성남시', '인천 연수구', '경기 고양시', '경기 화성시'], 1.0, 1.0, 900, 24000, 2, 1, -1, '신도시 청약과 현실적인 내 집 마련 기회가 있는 대신 서울 출퇴근 피로가 쌓입니다.'),
  regional_metro: mkRegion('regional_metro', '5대 광역시', '광역시', 0.24, ['부산 해운대구', '대구 수성구', '대전 유성구', '광주 서구', '울산 남구'], 0.68, 0.88, 660, 15000, 0, 0, 1, '주거비 부담이 낮아 복리 저축에 유리하며, 서울 상경과 지역 공기업 잔류 갈림길이 열립니다.'),
  rural_town: mkRegion('rural_town', '지방 중소도시 및 군', '지방 중소도시', 0.26, ['충남 천안시', '충북 청주시', '전북 전주시', '경남 창원시', '강원 춘천시', '경북 구미시', '전남 순천시'], 0.48, 0.78, 540, 11000, -3, -2, 1, '초기 교육 인프라가 아쉽지만 스무 살 상경 도전이나 낮은 주거비 기반 복리 역전이 가능합니다.'),
};

export const REGION_LIST: readonly RegionMeta[] = [
  REGION_META.seoul_gangnam,
  REGION_META.seoul_other,
  REGION_META.metro_suburb,
  REGION_META.regional_metro,
  REGION_META.rural_town,
] as const;

export interface BirthTierMeta {
  id: BirthTierId;
  label: string;
  shortLabel: string;
  weight: number;
  initialCashMan: number;
  age20SupportMan: number;
  studentLoanRisk: number;
  baselineAnnualLivingDelta: number;
  baselineNetWorth60Man: number;
  summary: string;
}

const mkTier = (
  id: BirthTierId,
  label: string,
  shortLabel: string,
  weight: number,
  initialCashMan: number,
  age20SupportMan: number,
  studentLoanRisk: number,
  baselineAnnualLivingDelta: number,
  baselineNetWorth60Man: number,
  summary: string,
): BirthTierMeta => ({
  id,
  label,
  shortLabel,
  weight,
  initialCashMan,
  age20SupportMan,
  studentLoanRisk,
  baselineAnnualLivingDelta,
  baselineNetWorth60Man,
  summary,
});

export const BIRTH_TIER_META: Record<BirthTierId, BirthTierMeta> = {
  top5: mkTier('top5', '부모 소득 최상위 5%', '최상위 5%', 0.05, 320, 30000, 0, 80, 80000, '넉넉한 교육 지원과 초기 종잣돈으로 출발하지만 높은 소비 기준을 관리해야 합니다.'),
  upper: mkTier('upper', '부모 소득 상위 6에서 20%', '상위 6~20%', 0.15, 160, 15000, 0.1, 50, 54000, '학자금 걱정 없이 진로를 준비할 여력이 있으며 안정적인 출발선에 섭니다.'),
  middle: mkTier('middle', '부모 소득 중위 21에서 70%', '중위 21~70%', 0.5, 60, 4600, 0.35, 0, 38000, '대한민국 평균 가구에서 출발해 본인의 소득 역량과 투자 습관으로 차이를 만듭니다.'),
  lower: mkTier('lower', '부모 소득 하위 71에서 90%', '하위 71~90%', 0.2, 20, 800, 0.65, 0, 22000, '대학 등록금과 생활비를 스스로 해결해야 할 가능성이 높아 초기 현금 관리가 중요합니다.'),
  bottom10: mkTier('bottom10', '부모 소득 하위 91에서 100%', '하위 10%', 0.1, 10, 0, 0.85, 0, 19000, '가족 지원 없이 맨손으로 시작하지만 작은 저축 습관과 복리가 가장 극적인 역전을 만듭니다.'),
};

export const BIRTH_TIER_IDS: readonly BirthTierId[] = [
  'top5',
  'upper',
  'middle',
  'lower',
  'bottom10',
] as const;

export function isBirthTierId(value: string | null | undefined): value is BirthTierId {
  return Boolean(value && BIRTH_TIER_IDS.includes(value as BirthTierId));
}

export interface TraitMeta {
  id: TraitId;
  label: string;
  summary: string;
  statBonus: Partial<LifeStats>;
}

const mkTrait = (
  id: TraitId,
  label: string,
  summary: string,
  statBonus: Partial<LifeStats>,
): TraitMeta => ({ id, label, summary, statBonus });

export const TRAIT_LIST: readonly TraitMeta[] = [
  mkTrait('number_sense', '숫자에 밝은 편', '금리와 복리 계산에 감이 빨라 금융감각이 높게 출발합니다.', { literacy: 9, career: 2 }),
  mkTrait('competitive', '승부욕이 강함', '성취 동력이 강해 소득 역량이 빠르게 오르지만 스트레스를 받기 쉽습니다.', { career: 9, happiness: -2 }),
  mkTrait('cautious', '신중하고 꼼꼼함', '충동 소비와 사기를 잘 피하며 금융감각과 건강이 안정적입니다.', { literacy: 6, health: 4 }),
  mkTrait('social', '사람 만나는 걸 좋아함', '주변 인맥과 행복감이 높아 이직 기회와 가족 만족도에 강점이 있습니다.', { happiness: 9, career: 3 }),
  mkTrait('stamina', '체력이 좋음', '야근과 통근을 잘 버티며 건강 바닥 위기를 덜 겪습니다.', { health: 11 }),
  mkTrait('curious', '호기심이 많음', '새로운 기술과 투자 수단을 빨리 익혀 시야가 넓습니다.', { career: 5, literacy: 6 }),
] as const;

export const CAREER_LABELS: Record<CareerId, string> = {
  infant: '어린아이',
  student: '학생',
  conglomerate: '대기업 직장인',
  tech_it: 'IT 개발 기획자',
  sme_office: '중소기업 직장인',
  public_servant: '공무원 공기업',
  professional: '전문직',
  startup_founder: '창업자 사업가',
  fulltime_trader: '전업 투자자',
  freelancer: '프리랜서 자영업',
  retired: '은퇴',
};

export const HOUSING_LABELS: Record<HousingStatus, string> = {
  parents: '부모님 댁',
  monthly_rent: '월세',
  jeonse: '전세',
  owner: '자가 보유',
};

function pickWeighted<T extends { weight: number }>(
  items: readonly T[],
  roll: number,
): T {
  let acc = 0;
  for (const item of items) {
    acc += item.weight;
    if (roll < acc) return item;
  }
  return items[items.length - 1]!;
}

const KOREAN_SURNAMES = '김이박최정강조윤장임한오서신권황';

const PLAYER_GIVEN_NAMES: ReadonlyArray<readonly [readonly string[], readonly string[]]> = [
  ['만수 병철 덕수 종수'.split(' '), '순덕 옥분 말순 복순'.split(' ')],
  ['진수 상철 동수 기철'.split(' '), '혜숙 경숙 현숙 영미'.split(' ')],
  ['지훈 재현 성훈 정우'.split(' '), '서영 민지 보람 다혜'.split(' ')],
  ['하준 은우 건우 도현'.split(' '), '지아 서아 윤서 유나'.split(' ')],
];

export function deriveCharacterName(
  seed: number,
  birthYear: number,
  gender?: AvatarGenderId,
): string {
  const eraIdx = birthYear < 1950 ? 0 : birthYear < 1975 ? 1 : birthYear < 1995 ? 2 : 3;
  const [male, female] = PLAYER_GIVEN_NAMES[eraIdx]!;
  const pool = gender === 'male' ? male : gender === 'female' ? female : [...male, ...female];
  const surname = KOREAN_SURNAMES[hashBirthUint(seed, 0x3b91) % KOREAN_SURNAMES.length]!;
  const given = pool[hashBirthUint(seed, 0x6c47) % pool.length]!;
  return `${surname}${given}`;
}

type OpeningEligibilityTuple = readonly [
  string,
  number,
  number,
  (readonly RegionId[])?,
  (readonly BirthTierId[])?,
];

const OPENING_ELIGIBILITY_TABLE: readonly OpeningEligibilityTuple[] = [
  ['opening_0_hanok_market_morning', 1900, 1955],
  ['opening_0_war_shelter_bundle', 1930, 1955],
  ['opening_0_factory_alley_sound', 1956, 1988, undefined, ['middle', 'lower', 'bottom10']],
  ['opening_0_storefront_counter', 1956, 2005, undefined, ['top5', 'upper', 'middle']],
  ['opening_0_apartment_complex_dawn', 1978, 2010, ['seoul_gangnam', 'seoul_other', 'metro_suburb', 'regional_metro']],
  ['opening_0_gangnam_study_room', 1975, 2026, undefined, ['top5', 'upper']],
  ['opening_0_rural_orchard_breeze', 1900, 2026, ['regional_metro', 'rural_town']],
  ['opening_0_tight_rent_room', 1956, 2026, undefined, ['lower', 'bottom10']],
  ['opening_0_dual_income_daycare', 1988, 2026, undefined, ['upper', 'middle', 'lower']],
  ['opening_0_imf_gold_box', 1995, 2006],
  ['opening_0_smart_home_tablet', 2010, 2026],
  ['opening_0_quiet_library_home', 1956, 2026],
] as const;

export const OPENING_EVENT_IDS = /*#__PURE__*/ (OPENING_ELIGIBILITY_TABLE.map(
  (t) => t[0],
) as unknown as readonly [
  'opening_0_hanok_market_morning',
  'opening_0_war_shelter_bundle',
  'opening_0_factory_alley_sound',
  'opening_0_storefront_counter',
  'opening_0_apartment_complex_dawn',
  'opening_0_gangnam_study_room',
  'opening_0_rural_orchard_breeze',
  'opening_0_tight_rent_room',
  'opening_0_dual_income_daycare',
  'opening_0_imf_gold_box',
  'opening_0_smart_home_tablet',
  'opening_0_quiet_library_home',
]);

export type OpeningEventId = (typeof OPENING_EVENT_IDS)[number];

export function pickOpeningEventId(
  seed: number,
  birthYear: number,
  region: RegionId,
  tier: BirthTierId,
): OpeningEventId {
  const eligible = OPENING_ELIGIBILITY_TABLE.filter(
    ([, minYear, maxYear, regions, tiers]) =>
      birthYear >= minYear &&
      birthYear <= maxYear &&
      (!regions || regions.includes(region)) &&
      (!tiers || tiers.includes(tier)),
  );
  const pool = eligible.length > 0 ? eligible : [OPENING_ELIGIBILITY_TABLE[OPENING_ELIGIBILITY_TABLE.length - 1]!];
  return pool[hashBirthUint(seed, 0x51e9) % pool.length]![0] as OpeningEventId;
}

export function generateBirthProfile(seedInput?: number): {
  profile: BirthProfile;
  nextRngState: number;
} {
  const seed = normalizeSeed(seedInput);
  let rng = seed;

  const r1 = nextRandom(rng);
  rng = r1.nextState;
  const cohort = pickWeighted(COHORT_LIST, r1.value);

  const r2 = nextRandom(rng);
  rng = r2.nextState;
  const yearSpan = cohort.maxYear - cohort.minYear + 1;
  const birthYear = cohort.minYear + Math.min(yearSpan - 1, Math.floor(r2.value * yearSpan));

  const r3 = nextRandom(rng);
  rng = r3.nextState;
  const region = pickWeighted(REGION_LIST, r3.value);

  const r4 = nextRandom(rng);
  rng = r4.nextState;
  const cityIdx = Math.min(region.cities.length - 1, Math.floor(r4.value * region.cities.length));
  const birthCityName = region.cities[cityIdx]!;

  // Exact uniform 1..100 percentile -> income decile 1..10 & exact 5-tier weights (5/15/50/20/10)
  const r5 = nextRandom(rng);
  rng = r5.nextState;
  const exactTopPercentile = Math.max(1, Math.min(100, Math.floor(r5.value * 100) + 1));

  let incomeDecile: number;
  let birthTier: BirthTierId;
  let birthPercentileLabel: string;

  if (exactTopPercentile <= 5) {
    incomeDecile = 10;
    birthTier = 'top5';
    birthPercentileLabel = `소득 상위 ${exactTopPercentile}%`;
  } else if (exactTopPercentile <= 20) {
    incomeDecile = exactTopPercentile <= 10 ? 10 : 9;
    birthTier = 'upper';
    birthPercentileLabel = `소득 상위 ${exactTopPercentile}%`;
  } else if (exactTopPercentile <= 70) {
    // 21..70 maps evenly to deciles 8..4
    incomeDecile = 10 - Math.floor((exactTopPercentile - 1) / 10);
    birthTier = 'middle';
    birthPercentileLabel = `소득 상위 ${exactTopPercentile}%`;
  } else if (exactTopPercentile <= 90) {
    incomeDecile = exactTopPercentile <= 80 ? 3 : 2;
    birthTier = 'lower';
    birthPercentileLabel = `소득 하위 ${101 - exactTopPercentile}%`;
  } else {
    incomeDecile = 1;
    birthTier = 'bottom10';
    birthPercentileLabel = `소득 하위 ${101 - exactTopPercentile}%`;
  }

  const tierMeta = BIRTH_TIER_META[birthTier];

  const r6 = nextRandom(rng);
  rng = r6.nextState;
  const traitIdx = Math.min(TRAIT_LIST.length - 1, Math.floor(r6.value * TRAIT_LIST.length));
  const trait = TRAIT_LIST[traitIdx]!;

  // Combined probability of cohort x region x birth tier
  const combinedProbPct = Number(
    (cohort.weight * region.weight * tierMeta.weight * 100).toFixed(2),
  );

  // Derived deterministically from seed hash so existing 6-roll RNG sequence stays 100% invariant
  const avatar = deriveSeedAvatar(seed);
  const characterName = deriveCharacterName(seed, birthYear, avatar.gender);
  const openingEventId = pickOpeningEventId(seed, birthYear, region.id, birthTier);
  const familyBackdrop = deriveFamilyBackdrop(seed, birthYear, region.id, birthTier, openingEventId);

  return {
    profile: {
      seed,
      countryId: 'kr',
      birthYear,
      cohortId: cohort.id,
      cohortLabel: cohort.label,
      birthRegion: region.id,
      birthRegionLabel: region.label,
      birthCityName,
      incomeDecile,
      birthTier,
      birthTierLabel: tierMeta.label,
      birthPercentileLabel,
      trait: trait.id,
      traitLabel: trait.label,
      traitSummary: trait.summary,
      rarityPct: Math.max(0.01, combinedProbPct),
      characterName,
      familyBackdrop,
      openingEventId,
      avatar,
    },
    nextRngState: rng,
  };
}

/**
 * Formats an amount in 만원 (10,000 KRW) into clean Korean currency text.
 * Example: 12450 -> "1억 2,450만 원", -3500 -> "-3,500만 원", 0 -> "0만 원"
 */
export function formatKrwMan(manValue: number, options?: { compact?: boolean }): string {
  if (!Number.isFinite(manValue)) return '0만 원';
  const rounded = Math.round(manValue);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);

  if (options?.compact) {
    if (abs >= 10000) {
      const eok = abs / 10000;
      const formatted = eok >= 10 ? eok.toFixed(0) : eok.toFixed(1).replace(/\.0$/, '');
      return `${sign}${formatted}억`;
    }
    if (abs === 0) return '0원';
    return `${sign}${abs.toLocaleString('ko-KR')}만`;
  }

  if (abs >= 10000) {
    const eok = Math.floor(abs / 10000);
    const rem = abs % 10000;
    if (rem === 0) {
      return `${sign}${eok.toLocaleString('ko-KR')}억 원`;
    }
    return `${sign}${eok.toLocaleString('ko-KR')}억 ${rem.toLocaleString('ko-KR')}만 원`;
  }
  return `${sign}${abs.toLocaleString('ko-KR')}만 원`;
}
