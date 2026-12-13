import { getEraDisplayName } from './era-context.js';
import type { EventAtmosphere } from './story-immersion.js';
import type { EventCategory, MarketRegime } from './types.js';

export type EraArtId =
  | 'era-1900-colonial'
  | 'era-1945-liberation'
  | 'era-1956-industrial'
  | 'era-1975-growth'
  | 'era-1997-crisis-it'
  | 'era-2010-modern'
  | 'era-2027-future-ai'
  | 'era-2056-bio-longevity';

export type MilestoneArtId =
  | 'hero-panorama'
  | 'scene-childhood-home'
  | 'scene-market-storm'
  | 'scene-housing-keys'
  | 'scene-family-table'
  | 'scene-epilogue-sunset';

export type SceneArtId = EraArtId | MilestoneArtId;

export interface SceneArtAsset {
  id: SceneArtId;
  src: string;
  width: number;
  height: number;
  alt: string;
  captionLabel: string;
  objectPosition: string;
}

export interface SceneArtView {
  id: SceneArtId;
  src: string;
  width: number;
  height: number;
  alt: string;
  /** Numeric year or year range (rendered with mono-num separately from Korean suffixes) */
  yearNum?: number;
  yearRange?: readonly [number, number];
  /** Short Korean editorial label (e.g., era name or scene label) */
  captionLabel: string;
  /** Optional concise right-aligned context (e.g., birth city or current region) */
  contextLabel?: string;
  objectPosition: string;
}

const IMAGE_BASE = '/images/investor-life';

const ERA_ART_ASSETS: Readonly<Record<EraArtId, SceneArtAsset>> = {
  'era-1900-colonial': {
    id: 'era-1900-colonial',
    src: `${IMAGE_BASE}/era-1900-colonial.webp`,
    width: 960,
    height: 420,
    alt: '개화기와 일제강점기 한옥 골목과 장터, 이른 아침 전차가 지나는 거리 수채 삽화',
    captionLabel: '개화기와 격변의 거리',
    objectPosition: '50% 55%',
  },
  'era-1945-liberation': {
    id: 'era-1945-liberation',
    src: `${IMAGE_BASE}/era-1945-liberation.webp`,
    width: 960,
    height: 420,
    alt: '해방 직후 장날 풍경과 목조 상가, 기와지붕이 늘어선 거리 수채 삽화',
    captionLabel: '해방과 전후의 장터',
    objectPosition: '50% 55%',
  },
  'era-1956-industrial': {
    id: 'era-1956-industrial',
    src: `${IMAGE_BASE}/era-1956-industrial.webp`,
    width: 960,
    height: 420,
    alt: '초기 산업화 시대 벽돌 공장 굴뚝과 언덕 동네, 오래된 버스가 달리는 대로 수채 삽화',
    captionLabel: '재건과 산업화의 골목',
    objectPosition: '50% 50%',
  },
  'era-1975-growth': {
    id: 'era-1975-growth',
    src: `${IMAGE_BASE}/era-1975-growth.webp`,
    width: 960,
    height: 420,
    alt: '고도성장기 한강변 아파트 단지와 노을 진 여의도 스카이라인 수채 삽화',
    captionLabel: '고도성장기 한강과 여의도',
    objectPosition: '50% 50%',
  },
  'era-1997-crisis-it': {
    id: 'era-1997-crisis-it',
    src: `${IMAGE_BASE}/era-1997-crisis-it.webp`,
    width: 960,
    height: 420,
    alt: '비 내리는 저녁 여의도와 테헤란로 오피스 거리를 우산을 쓰고 건너는 사람들 수채 삽화',
    captionLabel: '외환위기와 도심의 밤',
    objectPosition: '50% 62%',
  },
  'era-2010-modern': {
    id: 'era-2010-modern',
    src: `${IMAGE_BASE}/era-2010-modern.webp`,
    width: 960,
    height: 420,
    alt: '맑은 오후 한강 공원과 도심 카페, 남산과 서울 스카이라인이 펼쳐진 수채 삽화',
    captionLabel: '오늘의 서울과 한강',
    objectPosition: '50% 50%',
  },
  'era-2027-future-ai': {
    id: 'era-2027-future-ai',
    src: `${IMAGE_BASE}/era-2027-future-ai.webp`,
    width: 960,
    height: 420,
    alt: '녹지 보행교와 자율주행 셔틀이 고요히 오가는 근미래 서울 거리 수채 삽화',
    captionLabel: '근미래 서울의 풍경',
    objectPosition: '50% 50%',
  },
  'era-2056-bio-longevity': {
    id: 'era-2056-bio-longevity',
    src: `${IMAGE_BASE}/era-2056-bio-longevity.webp`,
    width: 960,
    height: 420,
    alt: '햇살 가득한 친환경 바이오 정원 타워와 미래 한강 산책로 수채 삽화',
    captionLabel: '초장수 시대의 한강',
    objectPosition: '50% 55%',
  },
};

const EPILOGUE_SUNSET_ASSET: SceneArtAsset = {
  id: 'scene-epilogue-sunset',
  src: `${IMAGE_BASE}/scene-epilogue-sunset.webp`,
  width: 960,
  height: 420,
  alt: '노을빛 한강 산책로 버드나무 아래 벤치와 잔잔한 강물 수채 삽화',
  captionLabel: '지나온 세월을 돌아보는 저녁',
  objectPosition: '50% 60%',
};

export const SCENE_ART_ASSETS: Readonly<Record<SceneArtId, SceneArtAsset>> = {
  'hero-panorama': {
    id: 'hero-panorama',
    src: `${IMAGE_BASE}/hero-panorama.webp`,
    width: 960,
    height: 420,
    alt: '한옥 마을에서 산업화 공장, 현대 한강, 미래 도시로 이어지는 한국 250년 수채 파노라마',
    captionLabel: '한국의 시간 위에서 펼쳐지는 한 평생',
    objectPosition: '50% 50%',
  },
  ...ERA_ART_ASSETS,
  'scene-childhood-home': {
    id: 'scene-childhood-home',
    src: `${IMAGE_BASE}/scene-childhood-home.webp`,
    width: 960,
    height: 420,
    alt: '아침 햇살이 드는 한국 집 안방과 포개 놓은 이불, 작은 상이 놓인 따뜻한 실내 수채 삽화',
    captionLabel: '삶이 시작되는 집 안방',
    objectPosition: '50% 55%',
  },
  'scene-market-storm': {
    id: 'scene-market-storm',
    src: `${IMAGE_BASE}/scene-market-storm.webp`,
    width: 960,
    height: 420,
    alt: '먹구름과 빗줄기 아래 흔들리는 금융가 스카이라인과 강물 수채 삽화',
    captionLabel: '거센 파도가 밀려오는 시기',
    objectPosition: '50% 48%',
  },
  'scene-housing-keys': {
    id: 'scene-housing-keys',
    src: `${IMAGE_BASE}/scene-housing-keys.webp`,
    width: 960,
    height: 420,
    alt: '오후 햇빛이 드는 새 집 거실 창가와 나무 벤치 위 열쇠, 작은 화분 수채 삽화',
    captionLabel: '머물 집을 고르는 갈림길',
    objectPosition: '50% 56%',
  },
  'scene-family-table': {
    id: 'scene-family-table',
    src: `${IMAGE_BASE}/scene-family-table.webp`,
    width: 960,
    height: 420,
    alt: '저녁 노을이 스미는 나무 식탁에 둘러앉아 식사를 나누는 가족 수채 삽화',
    captionLabel: '식탁에 마주 앉은 가족의 시간',
    objectPosition: '50% 52%',
  },
  'scene-epilogue-sunset': EPILOGUE_SUNSET_ASSET,
};

export const ALL_SCENE_ART_IDS: readonly SceneArtId[] = Object.keys(
  SCENE_ART_ASSETS,
) as SceneArtId[];

const CHILDHOOD_HOME_EVENT_IDS = new Set<string>([
  'youth_4_picture_book_evening',
  'youth_10_new_year_money',
]);

const RETIREMENT_EVENT_IDS = new Set<string>([
  'life_59_eve_of_retirement',
  'life_60_retirement_crossroad',
  'senior_88_memory_book',
  'senior_92_quiet_autumn',
  'cyber_115_transcendence',
]);

const HOUSING_EVENT_PATTERN =
  /(?:home_|housing|real_?estate|yeonkkeul|rent_hike|jeonse|moving_talk|newtown|mortgage|property_tax|house_repair|rural_move)/;

const FAMILY_EVENT_PATTERN =
  /(?:marriage|childbirth|child_|children_|family_|parents_|_parents|spouse_|wedding|divorce|remarriage|dating|grandchild|harvest_feast|class_reunion|old_friend|twilight_divorce|arc_family_|inheritance)/;

const HOUSING_BEAT_TAG_PATTERN = /(?:내 집|주택|주거|부동산|아파트|전세)/;

/** Modern Yeouido financial skyline storm plate fits modern & future eras (1975+), not pre-industrial Korea */
const MODERN_SKYLINE_STORM_MIN_YEAR = 1975;

export function getEraArtId(year: number): EraArtId {
  if (year <= 1944) return 'era-1900-colonial';
  if (year <= 1955) return 'era-1945-liberation';
  if (year <= 1974) return 'era-1956-industrial';
  if (year <= 1996) return 'era-1975-growth';
  if (year <= 2009) return 'era-1997-crisis-it';
  if (year <= 2026) return 'era-2010-modern';
  if (year <= 2055) return 'era-2027-future-ai';
  return 'era-2056-bio-longevity';
}

function buildViewFromAsset(
  asset: SceneArtAsset,
  overrides?: Partial<Pick<SceneArtView, 'yearNum' | 'yearRange' | 'captionLabel' | 'contextLabel'>>,
): SceneArtView {
  return {
    id: asset.id,
    src: asset.src,
    width: asset.width,
    height: asset.height,
    alt: asset.alt,
    captionLabel: overrides?.captionLabel ?? asset.captionLabel,
    yearNum: overrides?.yearNum,
    yearRange: overrides?.yearRange,
    contextLabel: overrides?.contextLabel,
    objectPosition: asset.objectPosition,
  };
}

function buildView(
  id: SceneArtId,
  overrides?: Partial<Pick<SceneArtView, 'yearNum' | 'yearRange' | 'captionLabel' | 'contextLabel'>>,
): SceneArtView {
  return buildViewFromAsset(SCENE_ART_ASSETS[id], overrides);
}

export function resolveHeroSceneArt(): SceneArtView {
  return buildView('hero-panorama', {
    yearRange: [1900, 2150],
  });
}

export function resolveBirthPreviewSceneArt(year: number, cityLabel?: string): SceneArtView {
  const eraId = getEraArtId(year);
  return buildViewFromAsset(ERA_ART_ASSETS[eraId], {
    yearNum: year,
    captionLabel: getEraDisplayName(year),
    contextLabel: cityLabel,
  });
}

export interface PlayingSceneArtInput {
  year: number;
  age: number;
  mode: 'event' | 'hub' | 'beat';
  eventId?: string | null;
  eventCategory?: EventCategory | null;
  atmosphere?: EventAtmosphere;
  marketRegime?: MarketRegime;
  beatTone?: 'positive' | 'negative' | 'neutral';
  beatHeadlineTag?: string | null;
  contextLabel?: string | null;
}

export function resolvePlayingSceneArt(input: PlayingSceneArtInput): SceneArtView {
  const {
    year,
    age,
    mode,
    eventId = null,
    atmosphere = 'calm',
    marketRegime,
    beatTone,
    beatHeadlineTag = null,
    contextLabel = null,
  } = input;

  const eraName = getEraDisplayName(year);
  const safeContext = contextLabel ?? undefined;

  if (mode === 'beat') {
    const isHousingBeat =
      (beatHeadlineTag && HOUSING_BEAT_TAG_PATTERN.test(beatHeadlineTag)) ||
      (eventId && HOUSING_EVENT_PATTERN.test(eventId));
    if (isHousingBeat && (beatTone !== 'negative' || (beatHeadlineTag && /내 집/.test(beatHeadlineTag)))) {
      return buildView('scene-housing-keys', {
        yearNum: year,
        captionLabel: beatHeadlineTag ?? `${eraName} 주거 전환`,
        contextLabel: safeContext,
      });
    }
    if (eventId && RETIREMENT_EVENT_IDS.has(eventId)) {
      return buildView('scene-epilogue-sunset', {
        yearNum: year,
        captionLabel: beatHeadlineTag ?? eraName,
        contextLabel: safeContext,
      });
    }
    if (eventId && FAMILY_EVENT_PATTERN.test(eventId)) {
      return buildView('scene-family-table', {
        yearNum: year,
        captionLabel: beatHeadlineTag ?? eraName,
        contextLabel: safeContext,
      });
    }
    if (beatTone === 'negative') {
      return buildView(
        year >= MODERN_SKYLINE_STORM_MIN_YEAR ? 'scene-market-storm' : getEraArtId(year),
        {
          yearNum: year,
          captionLabel: beatHeadlineTag ?? '거센 전환점',
          contextLabel: safeContext,
        },
      );
    }
    return buildView(getEraArtId(year), {
      yearNum: year,
      captionLabel: beatHeadlineTag ?? eraName,
      contextLabel: safeContext,
    });
  }

  if (mode === 'hub') {
    if (marketRegime === 'crash') {
      return buildView(
        year >= MODERN_SKYLINE_STORM_MIN_YEAR ? 'scene-market-storm' : getEraArtId(year),
        {
          yearNum: year,
          captionLabel: `${eraName} 하락 장세`,
          contextLabel: safeContext,
        },
      );
    }
    return buildView(getEraArtId(year), {
      yearNum: year,
      captionLabel: eraName,
      contextLabel: safeContext,
    });
  }

  // Event / childhood scene mode
  if (
    age === 0 ||
    (eventId && (eventId.startsWith('opening_0_') || CHILDHOOD_HOME_EVENT_IDS.has(eventId)))
  ) {
    return buildView('scene-childhood-home', {
      yearNum: year,
      captionLabel: age === 0 ? `${eraName} 첫 장면` : `${eraName} 유년 시절`,
      contextLabel: safeContext,
    });
  }

  if (eventId && RETIREMENT_EVENT_IDS.has(eventId)) {
    return buildView('scene-epilogue-sunset', {
      yearNum: year,
      captionLabel: eraName,
      contextLabel: safeContext,
    });
  }

  // Family & divorce crossroads keep family-table atmosphere instead of stock-market skyscrapers
  if (eventId && FAMILY_EVENT_PATTERN.test(eventId) && !HOUSING_EVENT_PATTERN.test(eventId)) {
    return buildView('scene-family-table', {
      yearNum: year,
      captionLabel:
        atmosphere === 'crisis' ? `${eraName} 가족의 기로` : `${eraName} 가족과 인연`,
      contextLabel: safeContext,
    });
  }

  if (atmosphere === 'crisis') {
    return buildView(
      year >= MODERN_SKYLINE_STORM_MIN_YEAR ? 'scene-market-storm' : getEraArtId(year),
      {
        yearNum: year,
        captionLabel: `${eraName} 위기 국면`,
        contextLabel: safeContext,
      },
    );
  }

  if (eventId && HOUSING_EVENT_PATTERN.test(eventId)) {
    return buildView('scene-housing-keys', {
      yearNum: year,
      captionLabel: `${eraName} 주거의 갈림길`,
      contextLabel: safeContext,
    });
  }

  if (eventId && FAMILY_EVENT_PATTERN.test(eventId)) {
    return buildView('scene-family-table', {
      yearNum: year,
      captionLabel: `${eraName} 가족과 인연`,
      contextLabel: safeContext,
    });
  }

  return buildView(getEraArtId(year), {
    yearNum: year,
    captionLabel: eraName,
    contextLabel: safeContext,
  });
}

export function resolveEpilogueSceneArt(
  birthYear: number,
  finalYear: number,
  contextLabel?: string,
): SceneArtView {
  return buildViewFromAsset(EPILOGUE_SUNSET_ASSET, {
    yearRange: [birthYear, finalYear],
    contextLabel,
  });
}
