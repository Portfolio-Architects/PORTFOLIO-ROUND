import type {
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

export const COHORT_LIST: readonly CohortMeta[] = [
  {
    id: 'colonial_dawn',
    label: '근대 개항과 일제강점기 세대',
    minYear: 1900,
    maxYear: 1929,
    weight: 0.07,
    summary: '대한제국 말기와 일제강점기, 광복과 6.25 전쟁, 전후 재건까지 근현대 격변을 온몸으로 건넙니다.',
  },
  {
    id: 'war_reconstruct',
    label: '해방과 전쟁 복구 세대',
    minYear: 1930,
    maxYear: 1949,
    weight: 0.09,
    summary: '전쟁 피난과 화폐개혁, 초기 산업화와 경제개발 계획을 거쳐 현대 한국의 기반을 세웁니다.',
  },
  {
    id: 'baby_boom_miracle',
    label: '전후 베이비붐 세대',
    minYear: 1950,
    maxYear: 1964,
    weight: 0.1,
    summary: '고도성장기와 올림픽 호황, 외환위기를 지나 초고령 사회 노후까지 긴 세월을 살아냅니다.',
  },
  {
    id: 'gen_x_industrial',
    label: '산업화 말기 X세대',
    minYear: 1965,
    maxYear: 1974,
    weight: 0.13,
    summary: '3저 호황과 1997년 외환위기를 사회 초년과 30대에 정면으로 통과하고 AI 시대 노후를 맞습니다.',
  },
  {
    id: 'imf_dotcom',
    label: 'IMF 닷컴 세대',
    minYear: 1975,
    maxYear: 1984,
    weight: 0.17,
    summary: '취업 문턱의 외환위기와 닷컴 붕괴, 30대 금융위기, 40대 동학개미 장세를 거쳐 노년을 맞습니다.',
  },
  {
    id: 'millennial_yeonkkeul',
    label: '밀레니얼 영끌 세대',
    minYear: 1985,
    maxYear: 1994,
    weight: 0.19,
    summary: '저금리 시대에 취업해 2020년 코로나 반등과 2021년 영끌, 2022년 금리 쇼크와 AI 전환기를 건넙니다.',
  },
  {
    id: 'gen_z_ai',
    label: 'Z세대 서학개미 AI 세대',
    minYear: 1995,
    maxYear: 2005,
    weight: 0.15,
    summary: '10대부터 글로벌 시장과 AI 산업 변화를 접하며 근미래와 초장수 바이오 시대까지 살아갑니다.',
  },
  {
    id: 'gen_alpha_cyber',
    label: '알파 미래 바이오 세대',
    minYear: 2006,
    maxYear: 2026,
    weight: 0.1,
    summary: 'AI 자동화와 초고령 사회에서 자라나 2056년 이후 인공장기와 노화 지연 시대를 직접 살아갑니다.',
  },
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

export const REGION_META: Record<RegionId, RegionMeta> = {
  seoul_gangnam: {
    id: 'seoul_gangnam',
    label: '서울 강남권',
    shortLabel: '서울 강남',
    weight: 0.04,
    cities: ['서울 강남구', '서울 서초구', '서울 송파구'],
    housingPriceMultiplier: 2.15,
    livingCostMultiplier: 1.28,
    rentAnnualMan: 1680,
    jeonseDepositMan: 52000,
    careerStartBonus: 7,
    literacyStartBonus: 6,
    commuteHealthDelta: 0,
    summary: '교육과 금융 정보 접근성이 가장 높지만 주거 진입 장벽과 소비 비교 압박도 큽니다.',
  },
  seoul_other: {
    id: 'seoul_other',
    label: '서울 강북 및 기타',
    shortLabel: '서울 기타',
    weight: 0.15,
    cities: ['서울 마포구', '서울 노원구', '서울 관악구', '서울 성동구', '서울 강서구'],
    housingPriceMultiplier: 1.42,
    livingCostMultiplier: 1.12,
    rentAnnualMan: 1200,
    jeonseDepositMan: 34000,
    careerStartBonus: 4,
    literacyStartBonus: 3,
    commuteHealthDelta: 0,
    summary: '일자리 접근성과 대중교통이 유리하지만 서울 내 집 마련 문턱을 넘어야 합니다.',
  },
  metro_suburb: {
    id: 'metro_suburb',
    label: '경기 인천 수도권',
    shortLabel: '수도권',
    weight: 0.31,
    cities: ['경기 수원시', '경기 용인시', '경기 성남시', '인천 연수구', '경기 고양시', '경기 화성시'],
    housingPriceMultiplier: 1.0,
    livingCostMultiplier: 1.0,
    rentAnnualMan: 900,
    jeonseDepositMan: 24000,
    careerStartBonus: 2,
    literacyStartBonus: 1,
    commuteHealthDelta: -1,
    summary: '신도시 청약과 현실적인 내 집 마련 기회가 있는 대신 서울 출퇴근 피로가 쌓입니다.',
  },
  regional_metro: {
    id: 'regional_metro',
    label: '5대 광역시',
    shortLabel: '광역시',
    weight: 0.24,
    cities: ['부산 해운대구', '대구 수성구', '대전 유성구', '광주 서구', '울산 남구'],
    housingPriceMultiplier: 0.68,
    livingCostMultiplier: 0.88,
    rentAnnualMan: 660,
    jeonseDepositMan: 15000,
    careerStartBonus: 0,
    literacyStartBonus: 0,
    commuteHealthDelta: 1,
    summary: '주거비 부담이 낮아 복리 저축에 유리하며, 서울 상경과 지역 공기업 잔류 갈림길이 열립니다.',
  },
  rural_town: {
    id: 'rural_town',
    label: '지방 중소도시 및 군',
    shortLabel: '지방 중소도시',
    weight: 0.26,
    cities: ['충남 천안시', '충북 청주시', '전북 전주시', '경남 창원시', '강원 춘천시', '경북 구미시', '전남 순천시'],
    housingPriceMultiplier: 0.48,
    livingCostMultiplier: 0.78,
    rentAnnualMan: 540,
    jeonseDepositMan: 11000,
    careerStartBonus: -3,
    literacyStartBonus: -2,
    commuteHealthDelta: 1,
    summary: '초기 교육 인프라가 아쉽지만 스무 살 상경 도전이나 낮은 주거비 기반 복리 역전이 가능합니다.',
  },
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

export const BIRTH_TIER_META: Record<BirthTierId, BirthTierMeta> = {
  top5: {
    id: 'top5',
    label: '부모 소득 최상위 5%',
    shortLabel: '최상위 5%',
    weight: 0.05,
    initialCashMan: 320,
    age20SupportMan: 30000,
    studentLoanRisk: 0,
    baselineAnnualLivingDelta: 80,
    baselineNetWorth60Man: 80000,
    summary: '넉넉한 교육 지원과 초기 종잣돈으로 출발하지만 높은 소비 기준을 관리해야 합니다.',
  },
  upper: {
    id: 'upper',
    label: '부모 소득 상위 6에서 20%',
    shortLabel: '상위 6~20%',
    weight: 0.15,
    initialCashMan: 160,
    age20SupportMan: 15000,
    studentLoanRisk: 0.1,
    baselineAnnualLivingDelta: 50,
    baselineNetWorth60Man: 54000,
    summary: '학자금 걱정 없이 진로를 준비할 여력이 있으며 안정적인 출발선에 섭니다.',
  },
  middle: {
    id: 'middle',
    label: '부모 소득 중위 21에서 70%',
    shortLabel: '중위 21~70%',
    weight: 0.5,
    initialCashMan: 60,
    age20SupportMan: 4600,
    studentLoanRisk: 0.35,
    baselineAnnualLivingDelta: 0,
    baselineNetWorth60Man: 38000,
    summary: '대한민국 평균 가구에서 출발해 본인의 소득 역량과 투자 습관으로 차이를 만듭니다.',
  },
  lower: {
    id: 'lower',
    label: '부모 소득 하위 71에서 90%',
    shortLabel: '하위 71~90%',
    weight: 0.2,
    initialCashMan: 20,
    age20SupportMan: 800,
    studentLoanRisk: 0.65,
    baselineAnnualLivingDelta: 0,
    baselineNetWorth60Man: 22000,
    summary: '대학 등록금과 생활비를 스스로 해결해야 할 가능성이 높아 초기 현금 관리가 중요합니다.',
  },
  bottom10: {
    id: 'bottom10',
    label: '부모 소득 하위 91에서 100%',
    shortLabel: '하위 10%',
    weight: 0.1,
    initialCashMan: 10,
    age20SupportMan: 0,
    studentLoanRisk: 0.85,
    baselineAnnualLivingDelta: 0,
    baselineNetWorth60Man: 19000,
    summary: '가족 지원 없이 맨손으로 시작하지만 작은 저축 습관과 복리가 가장 극적인 역전을 만듭니다.',
  },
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

export const TRAIT_LIST: readonly TraitMeta[] = [
  {
    id: 'number_sense',
    label: '숫자에 밝은 편',
    summary: '금리와 복리 계산에 감이 빨라 금융감각이 높게 출발합니다.',
    statBonus: { literacy: 9, career: 2 },
  },
  {
    id: 'competitive',
    label: '승부욕이 강함',
    summary: '성취 동력이 강해 소득 역량이 빠르게 오르지만 스트레스를 받기 쉽습니다.',
    statBonus: { career: 9, happiness: -2 },
  },
  {
    id: 'cautious',
    label: '신중하고 꼼꼼함',
    summary: '충동 소비와 사기를 잘 피하며 금융감각과 건강이 안정적입니다.',
    statBonus: { literacy: 6, health: 4 },
  },
  {
    id: 'social',
    label: '사람 만나는 걸 좋아함',
    summary: '주변 인맥과 행복감이 높아 이직 기회와 가족 만족도에 강점이 있습니다.',
    statBonus: { happiness: 9, career: 3 },
  },
  {
    id: 'stamina',
    label: '체력이 좋음',
    summary: '야근과 통근을 잘 버티며 건강 바닥 위기를 덜 겪습니다.',
    statBonus: { health: 11 },
  },
  {
    id: 'curious',
    label: '호기심이 많음',
    summary: '새로운 기술과 투자 수단을 빨리 익혀 시야가 넓습니다.',
    statBonus: { career: 5, literacy: 6 },
  },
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

function hashBirthUint(seed: number, salt: number): number {
  let x = (seed ^ salt) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

const KOREAN_SURNAMES = [
  '김',
  '이',
  '박',
  '최',
  '정',
  '강',
  '조',
  '윤',
  '장',
  '임',
  '한',
  '오',
  '서',
  '신',
  '권',
  '황',
] as const;

/**
 * Era-authentic given names disjoint from story-immersion recurring cast names
 * (friend/partner/child) so player and cast names never collide.
 */
const PLAYER_GIVEN_NAMES = {
  early: ['만수', '순덕', '병철', '옥분', '덕수', '말순', '종수', '복순'],
  mid: ['진수', '혜숙', '상철', '경숙', '동수', '현숙', '기철', '영미'],
  modern: ['지훈', '서영', '재현', '민지', '성훈', '보람', '정우', '다혜'],
  young: ['하준', '지아', '은우', '서아', '건우', '윤서', '도현', '유나'],
} as const;

export function deriveCharacterName(seed: number, birthYear: number): string {
  const pool =
    birthYear < 1950
      ? PLAYER_GIVEN_NAMES.early
      : birthYear < 1975
        ? PLAYER_GIVEN_NAMES.mid
        : birthYear < 1995
          ? PLAYER_GIVEN_NAMES.modern
          : PLAYER_GIVEN_NAMES.young;
  const surname = KOREAN_SURNAMES[hashBirthUint(seed, 0x3b91) % KOREAN_SURNAMES.length]!;
  const given = pool[hashBirthUint(seed, 0x6c47) % pool.length]!;
  return `${surname}${given}`;
}

export function deriveFamilyBackdrop(
  seed: number,
  birthYear: number,
  region: RegionId,
  tier: BirthTierId,
  openingEventId?: OpeningEventId,
): string {
  const isHigh = tier === 'top5' || tier === 'upper';
  const isLow = tier === 'lower' || tier === 'bottom10';
  const isCapital = region === 'seoul_gangnam' || region === 'seoul_other';
  const pick = (items: readonly string[]): string =>
    items[hashBirthUint(seed, 0x71b3) % items.length]!;

  // Align household backdrop when the opening scene implies a specific family setting
  if (openingEventId === 'opening_0_storefront_counter') {
    if (isHigh) {
      return birthYear < 1975
        ? pick([
            '큰 도매 상회와 점포를 일군 부모님 덕분에 동네에서 제법 넉넉한 형편으로 출발합니다.',
            '시내 큰 포목점과 상점을 운영하는 아버지와 살림을 여유 있게 챙기는 어머니 곁에서 태어났습니다.',
          ])
        : pick([
            '도심 큰 약국과 상점을 함께 운영하는 부모님 덕분에 여유 있게 출발하는 집안입니다.',
            '지역에서 손꼽히는 대형 도매 가게를 꾸리는 아버지와 살림을 챙기는 어머니 집안입니다.',
          ]);
    }
    return birthYear < 1975
      ? pick([
          '동네 양품점과 잡화 가게를 함께 꾸리는 부모님 밑에서 손님 맞이 소리를 들으며 출발합니다.',
          '장사 수완이 좋은 아버지와 가게 장부를 꼼꼼히 적는 어머니가 살림을 꾸립니다.',
        ])
      : pick([
          '동네 문구점과 생활 잡화점을 운영하는 부모님 곁에서 부지런한 살림을 보고 출발합니다.',
          '작은 상가 점포를 꾸리는 아버지와 살림과 계산을 함께 챙기는 어머니 집안입니다.',
        ]);
  }

  if (openingEventId === 'opening_0_factory_alley_sound') {
    if (isLow) {
      return isCapital
        ? birthYear >= 1965
          ? '구로 공단 야간 교대를 뛰는 아버지와 동네 미싱 일을 맡는 어머니와 단칸방에서 출발합니다.'
          : '도심 공장 야간 교대를 뛰는 아버지와 동네 바느질 일을 맡는 어머니와 단칸방에서 출발합니다.'
        : '지역 공단 현장 교대근무를 뛰는 아버지와 부업으로 살림을 보태는 어머니 집안입니다.';
    }
    return isCapital
      ? '중소 제조 공장 기사로 성실히 일하는 아버지와 살림을 야무지게 챙기는 어머니 집안입니다.'
      : '지역 조선소와 제철소 현장에서 일하는 아버지와 살림을 챙기는 어머니 집안입니다.';
  }

  if (openingEventId === 'opening_0_dual_income_daycare') {
    if (isHigh) {
      return '병원과 기업에서 맞벌이하는 부모님 덕분에 경제적 기반이 넉넉한 집안입니다.';
    }
    if (isLow) {
      return '물류 현장과 식당 교대근무로 맞벌이하는 부모님 곁에서 조부모님 손길을 받으며 출발합니다.';
    }
    return '평범한 직장인 맞벌이 부모님이 바쁜 출근길 속에서도 살림을 차근차근 꾸리는 집안입니다.';
  }

  if (openingEventId === 'opening_0_tight_rent_room') {
    if (birthYear < 1975) {
      return isCapital
        ? '품삯 일과 바느질로 하루를 잇는 부모님과 좁은 단칸 셋방에서 첫해를 맞습니다.'
        : '날품팔이와 식당 일을 병행하는 부모님과 빠듯한 셋방에서 첫해를 맞습니다.';
    }
    return isCapital
      ? '빠듯한 월세와 생활비를 맞추려 밤낮으로 일하는 부모님과 작은 셋방에서 출발합니다.'
      : '교대근무와 작은 일감을 병행하는 부모님과 좁은 셋방에서 첫해를 맞습니다.';
  }

  if (openingEventId === 'opening_0_apartment_complex_dawn' && isLow) {
    return '신축 단지 인근 소형 임대 아파트에서 맞벌이로 살림을 꾸리는 부모님 곁에서 출발합니다.';
  }

  if (birthYear < 1956) {
    if (isHigh) {
      return isCapital
        ? pick([
            '종로 큰 상점을 운영하는 아버지와 안살림을 단정히 꾸리는 어머니 곁에서 자랍니다.',
            '관청과 상회 일을 두루 맡은 아버지 덕분에 글공부 책이 넉넉한 집안입니다.',
          ])
        : pick([
            '고을 장터 곡물 상회를 꾸리는 아버지와 넉넉한 안채 살림을 돌보는 어머니 밑에서 자랍니다.',
            '너른 논밭과 정미소를 함께 돌보는 집안에서 동네 어른들 인사를 받으며 자랍니다.',
          ]);
    }
    if (isLow) {
      return isCapital
        ? pick([
            '품삯 일로 하루를 잇는 아버지와 삯바느질로 살림을 보태는 어머니와 셋방에서 삽니다.',
            '시장 짐꾼 일과 노점 장사로 온 식구가 힘을 모아 끼니를 이어 가는 집안입니다.',
          ])
        : pick([
            '소작농으로 밭을 일구는 아버지와 산나물을 캐 장날 내다 파는 어머니 곁에서 자랍니다.',
            '장터 대장간 일을 거드는 아버지와 부엌일을 놓지 못하는 어머니 밑에서 일찍 철이 듭니다.',
          ]);
    }
    return isCapital
      ? pick([
          '철도국 서기로 출근하는 아버지와 포목 가게 일을 거드는 어머니가 꾸리는 보통 살림입니다.',
          '동네 양복점에서 재단 일을 맡은 아버지와 알뜰하게 살림을 챙기는 어머니 곁에서 자랍니다.',
        ])
      : pick([
          '자기 밭을 일구며 오일장 거래를 오가는 아버지와 살림을 야무지게 꾸리는 어머니 집안입니다.',
          '읍내 작은 잡화점을 운영하는 부모님 밑에서 손님 맞이 소리를 들으며 자랍니다.',
        ]);
  }

  if (birthYear < 1975) {
    if (isHigh) {
      return isCapital
        ? pick([
            '무역 상사 간부로 일하는 아버지와 교육열이 높은 어머니가 든든히 받쳐 주는 집안입니다.',
            '도심 의원과 약국을 함께 꾸리는 부모님 덕분에 배움 걱정이 적은 환경입니다.',
          ])
        : pick([
            '지역 방직 공장을 운영하는 아버지와 살림을 여유 있게 챙기는 어머니 곁에서 자랍니다.',
            '큰 철물 도매상을 일군 부모님 덕분에 동네에서 제법 넉넉한 형편으로 출발합니다.',
          ]);
    }
    if (isLow) {
      return isCapital
        ? pick([
            '구로 공단 야간 교대를 뛰는 아버지와 동네 미싱 일을 맡는 어머니와 단칸방에서 삽니다.',
            '시장 채소 좌판을 새벽마다 여는 부모님 밑에서 동생들을 챙기며 자랍니다.',
          ])
        : pick([
            '논농사와 겨울철 날품팔이를 병행하는 부모님 곁에서 아껴 쓰는 습관이 몸에 뱁니다.',
            '항구 하역 일과 식당 주방 일을 오가는 부모님 덕분에 일찍부터 살림 사정을 압니다.',
          ]);
    }
    return isCapital
      ? pick([
          '은행 지점에 다니는 아버지와 가계부를 꼼꼼히 적는 어머니가 꾸리는 평범한 집안입니다.',
          '중소 제조 공장 기사로 성실히 일하는 아버지와 동네 구멍가게를 보는 어머니 집안입니다.',
        ])
      : pick([
          '공무원으로 성실히 출근하는 아버지와 동네 양품점을 꾸리는 어머니 밑에서 자랍니다.',
          '지역 조선소와 제철소 현장에서 일하는 아버지와 살림을 챙기는 어머니 집안입니다.',
        ]);
  }

  if (birthYear < 1998) {
    if (isHigh) {
      return isCapital
        ? pick([
            '대기업 임원과 병원 약사로 맞벌이하는 부모님 덕분에 교육과 여유가 넉넉한 집안입니다.',
            '전문직 사무소를 운영하는 아버지와 자산 관리에 밝은 어머니 곁에서 자랍니다.',
          ])
        : pick([
            '지역 중견 제조사를 운영하는 아버지와 가족을 든든히 챙기는 어머니 밑에서 자랍니다.',
            '지역 병원 원장인 아버지와 교육에 신경 쓰는 어머니 덕분에 안정적으로 출발합니다.',
          ]);
    }
    if (isLow) {
      return isCapital
        ? pick([
            '운수 회사 기사로 오래 일하는 아버지와 식당 일을 병행하는 어머니와 반지하 셋방에서 삽니다.',
            '작은 하청 공장 일감이 들쑥날쑥해 늘 빠듯하게 월세와 생활비를 맞추는 집안입니다.',
          ])
        : pick([
            '지방 공장 교대근무와 동네 분식집 일을 번갈아 뛰는 부모님 밑에서 일찍 자립심이 큽니다.',
            '농사 수익과 계절 일자리로 살림을 잇느라 학비와 용돈을 스스로 아껴야 하는 형편입니다.',
          ]);
    }
    return isCapital
      ? pick([
          '상사 사무직으로 출퇴근하는 아버지와 알뜰하게 저축 통장을 굴리는 어머니가 있는 집안입니다.',
          '학교 교사인 어머니와 회사원 아버지가 맞벌이로 평범한 살림을 꾸리는 환경입니다.',
        ])
      : pick([
          '지역 공기업에 다니는 아버지와 동네 문구점을 운영하는 어머니가 함께 살림을 꾸립니다.',
          '중소 공장 관리직 아버지와 바쁘게 살림을 돌보는 어머니 밑에서 무난하게 자랍니다.',
        ]);
  }

  // 1998 ~ 2026
  if (isHigh) {
    return isCapital
      ? pick([
          '금융사와 대형 병원에서 전문직으로 일하는 부모님 밑에서 교육 기회가 넓게 열린 집안입니다.',
          '중견 기업 경영진인 아버지와 부동산과 저축 관리에 밝은 어머니 곁에서 자랍니다.',
        ])
      : pick([
          '지역 대표 전문직 사무소를 꾸리는 부모님 덕분에 경제적 걱정이 적은 환경에서 자랍니다.',
          '산업 단지 부품 회사를 운영하는 아버지와 가족을 세심히 챙기는 어머니 집안입니다.',
        ]);
  }
  if (isLow) {
    return isCapital
      ? pick([
          '물류 현장과 마트 교대근무로 바쁜 부모님 곁에서 스스로 할 일을 챙기며 자랍니다.',
          '작은 동네 음식점 매출이 들쑥날쑥해 늘 빠듯한 월세와 생활비를 걱정하는 집안입니다.',
        ])
      : pick([
          '지역 현장 일과 식당 주방 일을 병행하는 부모님 밑에서 일찍 돈의 무게를 배웁니다.',
          '계절 일감과 소규모 가게로 살림을 이어 가며 온 식구가 서로 의지하는 집안입니다.',
        ]);
  }
  return isCapital
    ? pick([
        '평범한 직장인 맞벌이 부모님과 바쁜 평일 저녁을 함께 보내며 자라는 가정입니다.',
        '공기업 직원 아버지와 초등학교 교사 어머니가 차근차근 살림을 꾸리는 집안입니다.',
      ])
    : pick([
        '지역 연구 단지와 병원에서 맞벌이하는 부모님 곁에서 안정적으로 성장하는 집안입니다.',
        '중견 기업 직원 아버지와 동네 작은 카페를 운영하는 어머니가 함께 살림을 꾸립니다.',
      ]);
}

export const OPENING_EVENT_IDS = [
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
] as const;

export type OpeningEventId = (typeof OPENING_EVENT_IDS)[number];

interface OpeningEligibility {
  id: OpeningEventId;
  minYear: number;
  maxYear: number;
  regions?: readonly RegionId[];
  tiers?: readonly BirthTierId[];
}

const OPENING_ELIGIBILITY_TABLE: readonly OpeningEligibility[] = [
  { id: 'opening_0_hanok_market_morning', minYear: 1900, maxYear: 1955 },
  { id: 'opening_0_war_shelter_bundle', minYear: 1930, maxYear: 1955 },
  { id: 'opening_0_factory_alley_sound', minYear: 1956, maxYear: 1988, tiers: ['middle', 'lower', 'bottom10'] },
  { id: 'opening_0_storefront_counter', minYear: 1956, maxYear: 2005, tiers: ['top5', 'upper', 'middle'] },
  { id: 'opening_0_apartment_complex_dawn', minYear: 1978, maxYear: 2010, regions: ['seoul_gangnam', 'seoul_other', 'metro_suburb', 'regional_metro'] },
  { id: 'opening_0_gangnam_study_room', minYear: 1975, maxYear: 2026, tiers: ['top5', 'upper'] },
  { id: 'opening_0_rural_orchard_breeze', minYear: 1900, maxYear: 2026, regions: ['regional_metro', 'rural_town'] },
  { id: 'opening_0_tight_rent_room', minYear: 1956, maxYear: 2026, tiers: ['lower', 'bottom10'] },
  { id: 'opening_0_dual_income_daycare', minYear: 1988, maxYear: 2026, tiers: ['upper', 'middle', 'lower'] },
  { id: 'opening_0_imf_gold_box', minYear: 1995, maxYear: 2006 },
  { id: 'opening_0_smart_home_tablet', minYear: 2010, maxYear: 2026 },
  { id: 'opening_0_quiet_library_home', minYear: 1956, maxYear: 2026 },
] as const;

export function pickOpeningEventId(
  seed: number,
  birthYear: number,
  region: RegionId,
  tier: BirthTierId,
): OpeningEventId {
  const eligible = OPENING_ELIGIBILITY_TABLE.filter(
    (item) =>
      birthYear >= item.minYear &&
      birthYear <= item.maxYear &&
      (!item.regions || item.regions.includes(region)) &&
      (!item.tiers || item.tiers.includes(tier)),
  );
  const pool = eligible.length > 0 ? eligible : [OPENING_ELIGIBILITY_TABLE[OPENING_ELIGIBILITY_TABLE.length - 1]!];
  return pool[hashBirthUint(seed, 0x51e9) % pool.length]!.id;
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
  const characterName = deriveCharacterName(seed, birthYear);
  const openingEventId = pickOpeningEventId(seed, birthYear, region.id, birthTier);
  const familyBackdrop = deriveFamilyBackdrop(seed, birthYear, region.id, birthTier, openingEventId);

  return {
    profile: {
      seed,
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
