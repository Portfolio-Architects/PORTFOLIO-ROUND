import { getEraDisplayName } from './era-birth-helpers.js';
import {
  buildViewFromAsset,
  ERA_ART_ASSETS,
  getEraArtId,
  mkSceneArt as mkArt,
  resolveBirthPreviewSceneArt,
  type EraArtId,
  type MilestoneArtId,
  type SceneArtAsset,
  type SceneArtId,
  type SceneArtView,
} from './scene-art-birth.js';
import type { EventAtmosphere } from './story-immersion.js';
import type { EventCategory, MarketRegime } from './types.js';

export {
  getEraArtId,
  resolveBirthPreviewSceneArt,
  type EraArtId,
  type MilestoneArtId,
  type SceneArtAsset,
  type SceneArtId,
  type SceneArtView,
};

const EPILOGUE_SUNSET_ASSET: SceneArtAsset = /*#__PURE__*/ mkArt(
  'scene-epilogue-sunset',
  '노을빛 한강 산책로 버드나무 아래 벤치와 잔잔한 강물 수채 삽화',
  '지나온 세월을 돌아보는 저녁',
  60,
);

export const SCENE_ART_ASSETS: Readonly<Record<SceneArtId, SceneArtAsset>> = /*#__PURE__*/ (() => ({
  'hero-panorama': mkArt('hero-panorama', '한옥 마을에서 산업화 공장, 현대 한강, 미래 도시로 이어지는 한국 250년 수채 파노라마', '한국의 시간 위에서 펼쳐지는 한 평생'),
  ...ERA_ART_ASSETS,
  'scene-childhood-home': mkArt('scene-childhood-home', '아침 햇살이 드는 한국 집 안방과 포개 놓은 이불, 작은 상이 놓인 따뜻한 실내 수채 삽화', '삶이 시작되는 집 안방', 55),
  'scene-market-storm': mkArt('scene-market-storm', '먹구름과 빗줄기 아래 흔들리는 금융가 스카이라인과 강물 수채 삽화', '거센 파도가 밀려오는 시기', 48),
  'scene-housing-keys': mkArt('scene-housing-keys', '오후 햇빛이 드는 새 집 거실 창가와 나무 벤치 위 열쇠, 작은 화분 수채 삽화', '머물 집을 고르는 갈림길', 56),
  'scene-family-table': mkArt('scene-family-table', '저녁 노을이 스미는 나무 식탁에 둘러앉아 식사를 나누는 가족 수채 삽화', '식탁에 마주 앉은 가족의 시간', 52),
  'scene-epilogue-sunset': EPILOGUE_SUNSET_ASSET,
}))();

export const ALL_SCENE_ART_IDS: readonly SceneArtId[] = /*#__PURE__*/ (() =>
  Object.keys(SCENE_ART_ASSETS) as SceneArtId[])();

const CHILDHOOD_HOME_EVENT_IDS = /*#__PURE__*/ new Set<string>([
  'youth_4_picture_book_evening',
  'youth_10_new_year_money',
]);

const RETIREMENT_EVENT_IDS = /*#__PURE__*/ new Set<string>([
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
