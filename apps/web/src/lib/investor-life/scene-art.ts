import { getEraDisplayName } from './era-birth-helpers.js';
import {
  BIRTH_PLATE_ASSETS,
  BIRTH_SCENE_ART_ASSETS,
  buildViewFromAsset,
  ERA_ART_ASSETS,
  getEraArtId,
  mkSceneArt as mkArt,
  resolveBirthPreviewSceneArt,
  resolveBirthSceneArtId,
  type BirthPlateArtId,
  type BirthSceneArtId,
  type EpilogueArtId,
  type EpiloguePlateArtId,
  type EraArtId,
  type MilestoneArtId,
  type SceneArtAsset,
  type SceneArtId,
  type SceneArtView,
} from './scene-art-birth.js';
import type { EventAtmosphere } from './story-immersion.js';
import type { EventCategory, LifeAxisId, LifeEndReason, MarketRegime } from './types.js';

export {
  BIRTH_PLATE_ASSETS,
  BIRTH_SCENE_ART_ASSETS,
  getEraArtId,
  resolveBirthPreviewSceneArt,
  resolveBirthSceneArtId,
  type BirthPlateArtId,
  type BirthSceneArtId,
  type EpilogueArtId,
  type EpiloguePlateArtId,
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

export const EPILOGUE_PLATE_ASSETS: Readonly<Record<EpiloguePlateArtId, SceneArtAsset>> = /*#__PURE__*/ (() => ({
  'epilogue-bankruptcy': mkArt('epilogue-bankruptcy', '비 그친 차가운 저녁 젖은 도로와 버스 정류장, 짐 상자가 놓인 회색빛 거리 수채 삽화', '잠시 숨을 고르는 비 온 뒤 저녁', 54),
  'epilogue-compound-investor': mkArt('epilogue-compound-investor', '통유리 서재와 테라스 너머 황금빛 강변 도시 노을, 찻잔과 노트가 놓인 수채 삽화', '시간이 쌓아 올린 노을 창가', 50),
  'epilogue-home-roots': mkArt('epilogue-home-roots', '오후 햇살이 드는 마당 딸린 집과 오랜 세월 가꾼 화분, 정원 테라스 수채 삽화', '오래 뿌리내린 마당과 햇살', 52),
  'epilogue-career-craft': mkArt('epilogue-career-craft', '햇살 드는 서재와 작업실 책상 위 서적과 도면, 창밖 도심이 보이는 수채 삽화', '평생 다듬어 온 일의 자리', 50),
  'epilogue-entrepreneur-builder': mkArt('epilogue-entrepreneur-builder', '저녁노을 속 활기찬 거리와 건물을 내려다보는 옥상 테라스 수채 삽화', '스스로 일궈 낸 거리의 저녁', 50),
  'epilogue-crisis-survivor': mkArt('epilogue-crisis-survivor', '먹구름이 물러가고 빛줄기가 비추는 바닷가 방파제와 등대 수채 삽화', '폭풍이 지나간 방파제와 등대', 48),
  'epilogue-family-warmth': mkArt('epilogue-family-warmth', '따뜻한 저녁 조명이 번지는 넓은 거실과 식탁에 둘러앉은 가족 수채 삽화', '웃음이 모이는 저녁 식탁', 52),
  'epilogue-minimal-freedom': mkArt('epilogue-minimal-freedom', '한적한 바닷가와 산골 길, 자전거 한 대와 툇마루가 놓인 고요한 풍경 수채 삽화', '짐을 내려놓은 가벼운 길', 52),
  'epilogue-late-care-giver': mkArt('epilogue-late-care-giver', '꽃잎과 낙엽이 흩날리는 동네 공원 산책로를 나란히 걷는 가족 수채 삽화', '곁을 지키며 함께 걸은 산책길', 52),
  'epilogue-bio-longevity': mkArt('epilogue-bio-longevity', '새벽빛이 스미는 미래 공중 바이오 정원 산책로와 투명 유리 돔 수채 삽화', '새로운 세기의 바이오 정원', 48),
}))();

export const SCENE_ART_ASSETS: Readonly<Record<SceneArtId, SceneArtAsset>> = /*#__PURE__*/ (() => ({
  'hero-panorama': mkArt('hero-panorama', '한옥 마을에서 산업화 공장, 현대 한강, 미래 도시로 이어지는 한국 250년 수채 파노라마', '한국의 시간 위에서 펼쳐지는 한 평생'),
  ...ERA_ART_ASSETS,
  ...BIRTH_PLATE_ASSETS,
  'scene-childhood-home': mkArt('scene-childhood-home', '아침 햇살이 드는 한국 집 안방과 포개 놓은 이불, 작은 상이 놓인 따뜻한 실내 수채 삽화', '삶이 시작되는 집 안방', 55),
  'scene-market-storm': mkArt('scene-market-storm', '먹구름과 빗줄기 아래 흔들리는 금융가 스카이라인과 강물 수채 삽화', '거센 파도가 밀려오는 시기', 48),
  'scene-housing-keys': mkArt('scene-housing-keys', '오후 햇빛이 드는 새 집 거실 창가와 나무 벤치 위 열쇠, 작은 화분 수채 삽화', '머물 집을 고르는 갈림길', 56),
  'scene-family-table': mkArt('scene-family-table', '저녁 노을이 스미는 나무 식탁에 둘러앉아 식사를 나누는 가족 수채 삽화', '식탁에 마주 앉은 가족의 시간', 52),
  'scene-epilogue-sunset': EPILOGUE_SUNSET_ASSET,
  ...EPILOGUE_PLATE_ASSETS,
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

const LIFE_AXIS_EPILOGUE_MAP: Readonly<Record<LifeAxisId, EpilogueArtId>> = {
  compound_investor: 'epilogue-compound-investor',
  home_roots: 'epilogue-home-roots',
  career_craft: 'epilogue-career-craft',
  entrepreneur_builder: 'epilogue-entrepreneur-builder',
  crisis_survivor: 'epilogue-crisis-survivor',
  family_warmth: 'epilogue-family-warmth',
  minimal_freedom: 'epilogue-minimal-freedom',
  late_care_giver: 'epilogue-late-care-giver',
  bio_longevity: 'epilogue-bio-longevity',
  ordinary_steady: 'scene-epilogue-sunset',
};

export function resolveEpilogueSceneArtId(
  endReason?: LifeEndReason | null,
  lifeAxis?: LifeAxisId | null,
): EpilogueArtId {
  if (endReason === 'bankruptcy') return 'epilogue-bankruptcy';
  if (endReason === 'cyber_transcendence') return 'epilogue-bio-longevity';
  if (lifeAxis && LIFE_AXIS_EPILOGUE_MAP[lifeAxis]) {
    return LIFE_AXIS_EPILOGUE_MAP[lifeAxis];
  }
  return 'scene-epilogue-sunset';
}

export interface EpilogueSceneArtInput {
  birthYear: number;
  finalYear: number;
  endReason?: LifeEndReason | null;
  lifeAxis?: LifeAxisId | null;
  contextLabel?: string;
}

export function resolveEpilogueSceneArt(input: EpilogueSceneArtInput): SceneArtView;
export function resolveEpilogueSceneArt(
  birthYear: number,
  finalYear: number,
  contextLabel?: string,
): SceneArtView;
export function resolveEpilogueSceneArt(
  inputOrBirthYear: EpilogueSceneArtInput | number,
  finalYearArg?: number,
  contextLabelArg?: string,
): SceneArtView {
  const params: EpilogueSceneArtInput =
    typeof inputOrBirthYear === 'number'
      ? {
          birthYear: inputOrBirthYear,
          finalYear: finalYearArg ?? inputOrBirthYear,
          contextLabel: contextLabelArg,
        }
      : inputOrBirthYear;
  const artId = resolveEpilogueSceneArtId(params.endReason, params.lifeAxis);
  return buildView(artId, {
    yearRange: [params.birthYear, params.finalYear],
    contextLabel: params.contextLabel,
  });
}
