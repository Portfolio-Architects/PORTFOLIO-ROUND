import { getEraDisplayName } from './era-birth-helpers.js';
import type { RegionId } from './types.js';

export type EraArtId =
  | 'era-1900-colonial'
  | 'era-1945-liberation'
  | 'era-1956-industrial'
  | 'era-1975-growth'
  | 'era-1997-crisis-it'
  | 'era-2010-modern'
  | 'era-2027-future-ai'
  | 'era-2056-bio-longevity';

export type BirthPlateArtId =
  | 'birth-1900-port'
  | 'birth-1900-provincial'
  | 'birth-1945-port'
  | 'birth-1945-provincial'
  | 'birth-1956-seoul'
  | 'birth-1956-coastal-industrial'
  | 'birth-1956-provincial-town'
  | 'birth-1975-seoul-gangnam'
  | 'birth-2010-seoul-gangnam'
  | 'birth-1997-seoul-other'
  | 'birth-1975-metro-suburb'
  | 'birth-2010-metro-pangyo'
  | 'birth-2010-incheon-songdo'
  | 'birth-1975-busan-haeundae'
  | 'birth-2003-busan-haeundae'
  | 'birth-1975-ulsan-namgu'
  | 'birth-1975-daegu-suseong'
  | 'birth-1975-daejeon-yuseong'
  | 'birth-1975-gwangju-seogu'
  | 'birth-1975-jeonju'
  | 'birth-1975-chuncheon'
  | 'birth-1975-changwon'
  | 'birth-1975-suncheon'
  | 'birth-1975-inland-city';

export type BirthSceneArtId = EraArtId | BirthPlateArtId;

export type EpiloguePlateArtId =
  | 'epilogue-bankruptcy'
  | 'epilogue-compound-investor'
  | 'epilogue-home-roots'
  | 'epilogue-career-craft'
  | 'epilogue-entrepreneur-builder'
  | 'epilogue-crisis-survivor'
  | 'epilogue-family-warmth'
  | 'epilogue-minimal-freedom'
  | 'epilogue-late-care-giver'
  | 'epilogue-bio-longevity';

export type EpilogueArtId = EpiloguePlateArtId | 'scene-epilogue-sunset';

export type MilestoneArtId =
  | 'hero-panorama'
  | 'scene-childhood-home'
  | 'scene-market-storm'
  | 'scene-housing-keys'
  | 'scene-family-table'
  | 'scene-epilogue-sunset';

export type SceneArtId = EraArtId | BirthPlateArtId | EpiloguePlateArtId | MilestoneArtId;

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

export const mkSceneArt = <T extends SceneArtId>(
  id: T,
  alt: string,
  captionLabel: string,
  posY = 50,
): SceneArtAsset => ({
  id,
  src: `${IMAGE_BASE}/${id}.webp`,
  width: 960,
  height: 420,
  alt,
  captionLabel,
  objectPosition: `50% ${posY}%`,
});

export const ERA_ART_ASSETS: Readonly<Record<EraArtId, SceneArtAsset>> = /*#__PURE__*/ (() => ({
  'era-1900-colonial': mkSceneArt('era-1900-colonial', '개화기와 일제강점기 한옥 골목과 장터, 이른 아침 전차가 지나는 거리 수채 삽화', '개화기와 격변의 거리', 55),
  'era-1945-liberation': mkSceneArt('era-1945-liberation', '해방 직후 장날 풍경과 목조 상가, 기와지붕이 늘어선 거리 수채 삽화', '해방과 전후의 장터', 55),
  'era-1956-industrial': mkSceneArt('era-1956-industrial', '초기 산업화 시대 벽돌 공장 굴뚝과 언덕 동네, 오래된 버스가 달리는 대로 수채 삽화', '재건과 산업화의 골목'),
  'era-1975-growth': mkSceneArt('era-1975-growth', '고도성장기 한강변 아파트 단지와 노을 진 여의도 스카이라인 수채 삽화', '고도성장기 한강과 여의도'),
  'era-1997-crisis-it': mkSceneArt('era-1997-crisis-it', '비 내리는 저녁 여의도와 테헤란로 오피스 거리를 우산을 쓰고 건너는 사람들 수채 삽화', '외환위기와 도심의 밤', 62),
  'era-2010-modern': mkSceneArt('era-2010-modern', '맑은 오후 한강 공원과 도심 카페, 남산과 서울 스카이라인이 펼쳐진 수채 삽화', '오늘의 서울과 한강'),
  'era-2027-future-ai': mkSceneArt('era-2027-future-ai', '녹지 보행교와 자율주행 셔틀이 고요히 오가는 근미래 서울 거리 수채 삽화', '근미래 서울의 풍경'),
  'era-2056-bio-longevity': mkSceneArt('era-2056-bio-longevity', '햇살 가득한 친환경 바이오 정원 타워와 미래 한강 산책로 수채 삽화', '초장수 시대의 한강', 55),
}))();

export const BIRTH_PLATE_ASSETS: Readonly<Record<BirthPlateArtId, SceneArtAsset>> = /*#__PURE__*/ (() => ({
  'birth-1900-port': mkSceneArt('birth-1900-port', '개항기 항구 부두의 목조 창고와 배, 언덕 위 기와집이 내려다보이는 항만 수채 삽화', '개항기 항구와 부두 거리', 52),
  'birth-1900-provincial': mkSceneArt('birth-1900-provincial', '돌담과 초가집, 기와집이 이어지는 근대 읍내 장터와 산자락 수채 삽화', '산자락 읍내와 장터 골목', 54),
  'birth-1945-port': mkSceneArt('birth-1945-port', '해방과 전후 항구 도시의 산복도로 집들과 북적이는 부두 장터 수채 삽화', '전후 항구와 산복도로 마을', 54),
  'birth-1945-provincial': mkSceneArt('birth-1945-provincial', '국도변 시외버스 정류장과 목조 상가, 논밭과 산맥이 펼쳐진 지방 읍내 수채 삽화', '전후 지방 국도와 장날 거리', 54),
  'birth-1956-seoul': mkSceneArt('birth-1956-seoul', '남산이 멀리 보이는 청계천과 을지로 재건 상가, 파란 시내버스가 달리는 서울 수채 삽화', '재건기 서울 도심과 남산', 48),
  'birth-1956-coastal-industrial': mkSceneArt('birth-1956-coastal-industrial', '초기 임해 공단의 부두 크레인과 조선소, 공장 굴뚝이 이어진 항만 수채 삽화', '임해 공단과 조선소 부두', 50),
  'birth-1956-provincial-town': mkSceneArt('birth-1956-provincial-town', '이층 양옥과 기와집이 섞인 산업화 초기 지방 역전 시가지 수채 삽화', '산업화 초기 지방 역전 거리', 52),
  'birth-1975-seoul-gangnam': mkSceneArt('birth-1975-seoul-gangnam', '초기 강남 개발기 복도식 대단지 아파트와 넓은 직선 대로 수채 삽화', '초기 강남 아파트와 넓은 대로', 52),
  'birth-2010-seoul-gangnam': mkSceneArt('birth-2010-seoul-gangnam', '현대 테헤란로 유리 빌딩과 가로수길, 도심 숲이 어우러진 강남 수채 삽화', '현대 강남 테헤란로 도심', 48),
  'birth-1997-seoul-other': mkSceneArt('birth-1997-seoul-other', '남산이 바라보이는 강북과 마포 주택가, 고가 전철이 달리는 저녁 풍경 수채 삽화', '남산 아래 강북과 전철 저녁', 42),
  'birth-1975-metro-suburb': mkSceneArt('birth-1975-metro-suburb', '경기 수도권 신도시 아파트 단지와 옛 성곽, 완만한 구릉이 어우러진 수채 삽화', '수도권 신도시와 성곽 풍경', 50),
  'birth-2010-metro-pangyo': mkSceneArt('birth-2010-metro-pangyo', '탄천 수변 산책로와 판교 광교 신도시 유리 오피스, 고층 주거지 수채 삽화', '탄천 수변과 수도권 신도시', 48),
  'birth-2010-incheon-songdo': mkSceneArt('birth-2010-incheon-songdo', '송도 센트럴파크 수로와 고층 빌딩, 서해 바다와 인천대교 원경 수채 삽화', '송도 수로와 서해 바다 풍경', 48),
  'birth-1975-busan-haeundae': mkSceneArt('birth-1975-busan-haeundae', '동백섬 소나무숲과 해운대 백사장, 푸른 남해 바다가 펼쳐진 부산 수채 삽화', '동백섬 소나무와 해운대 바다', 52),
  'birth-2003-busan-haeundae': mkSceneArt('birth-2003-busan-haeundae', '노을빛 해운대 해변과 광안대교, 마린시티 스카이라인이 펼쳐진 부산 수채 삽화', '광안대교와 노을 진 해운대', 48),
  'birth-1975-ulsan-namgu': mkSceneArt('birth-1975-ulsan-namgu', '태화강 십리대숲과 철교 너머 울산 산업단지, 항만 크레인이 보이는 수채 삽화', '태화강 대숲과 울산 산업단지', 50),
  'birth-1975-daegu-suseong': mkSceneArt('birth-1975-daegu-suseong', '수성못 버드나무 호수 산책로 뒤로 팔공산과 분지 아파트가 보이는 대구 수채 삽화', '수성못 호수와 팔공산 분지', 48),
  'birth-1975-daejeon-yuseong': mkSceneArt('birth-1975-daejeon-yuseong', '갑천 강변과 엑스포 한빛탑, 대덕연구단지 녹지 캠퍼스가 펼쳐진 대전 수채 삽화', '갑천 강변과 엑스포 한빛탑', 40),
  'birth-1975-gwangju-seogu': mkSceneArt('birth-1975-gwangju-seogu', '무등산 능선 아래 가로수길과 영산강변 주거지가 펼쳐진 광주 수채 삽화', '무등산 능선과 광주 도심', 46),
  'birth-1975-jeonju': mkSceneArt('birth-1975-jeonju', '기와지붕이 물결처럼 이어진 전주 한옥마을과 풍남문, 완산칠봉 수채 삽화', '전주 한옥마을 기와와 산자락', 50),
  'birth-1975-chuncheon': mkSceneArt('birth-1975-chuncheon', '의암호와 소양강 아침 물안개, 호반 다리와 산맥이 둘러싼 춘천 수채 삽화', '물안개 낀 춘천 의암호와 다리', 48),
  'birth-1975-changwon': mkSceneArt('birth-1975-changwon', '계획도시 창원대로 메타세쿼이아 가로수길과 공단, 비음산 자락 수채 삽화', '창원대로 가로수길과 비음산', 50),
  'birth-1975-suncheon': mkSceneArt('birth-1975-suncheon', '황금빛 순천만 갈대밭과 S자 갯벌 수로, 멀리 남도 소도시가 보이는 수채 삽화', '순천만 갈대밭과 갯벌 수로', 52),
  'birth-1975-inland-city': mkSceneArt('birth-1975-inland-city', '지방 하천 산책로와 역전 상가, 산업단지와 완만한 산줄기가 어우러진 중견도시 수채 삽화', '하천 산책로와 지방 중견도시', 50),
}))();

export const BIRTH_SCENE_ART_ASSETS: Readonly<Record<BirthSceneArtId, SceneArtAsset>> = /*#__PURE__*/ (() => ({
  ...ERA_ART_ASSETS,
  ...BIRTH_PLATE_ASSETS,
}))();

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

function isSeoulGangnamCity(city: string, region?: RegionId | null): boolean {
  if (region === 'seoul_gangnam') return true;
  return (
    city.includes('강남') ||
    city.includes('서초') ||
    city.includes('송파') ||
    city.includes('영동권') ||
    city.includes('한강 남쪽')
  );
}

function isSeoulCity(city: string, region?: RegionId | null): boolean {
  if (region === 'seoul_gangnam' || region === 'seoul_other') return true;
  return city.startsWith('서울') || city.startsWith('경성');
}

function isHistoricPortCity(city: string): boolean {
  return city.includes('부산') || city.includes('인천') || city.includes('울산');
}

function isEarlyInlandIndustrialCity(city: string): boolean {
  return city.includes('창원') || city.includes('구미');
}

export function resolveBirthSceneArtId(
  year: number,
  birthCityName?: string | null,
  birthRegion?: RegionId | null,
): BirthSceneArtId {
  if (year > 2026) return getEraArtId(year);

  const city = (birthCityName ?? '').trim();
  if (!city && !birthRegion) {
    return getEraArtId(year);
  }

  if (year <= 1944) {
    if (isSeoulCity(city, birthRegion)) return 'era-1900-colonial';
    return isHistoricPortCity(city) ? 'birth-1900-port' : 'birth-1900-provincial';
  }

  if (year <= 1955) {
    if (isSeoulCity(city, birthRegion)) return 'era-1945-liberation';
    return isHistoricPortCity(city) ? 'birth-1945-port' : 'birth-1945-provincial';
  }

  if (year <= 1974) {
    if (isSeoulCity(city, birthRegion)) return 'birth-1956-seoul';
    if (isHistoricPortCity(city)) return 'birth-1956-coastal-industrial';
    if (isEarlyInlandIndustrialCity(city)) return 'era-1956-industrial';
    return 'birth-1956-provincial-town';
  }

  // 1975~2026 modern city-landmark and opening-year resolution
  if (isSeoulGangnamCity(city, birthRegion)) {
    if (year <= 1996) return 'birth-1975-seoul-gangnam';
    if (year <= 2009) return 'era-1997-crisis-it';
    return 'birth-2010-seoul-gangnam';
  }
  if (isSeoulCity(city, birthRegion)) {
    if (year <= 1996) return 'era-1975-growth';
    if (year <= 2009) return 'birth-1997-seoul-other';
    return 'era-2010-modern';
  }
  if (city.includes('인천')) {
    return year >= 2009 ? 'birth-2010-incheon-songdo' : 'birth-1975-metro-suburb';
  }
  if (
    birthRegion === 'metro_suburb' ||
    city.startsWith('경기') ||
    city.includes('수원') ||
    city.includes('용인') ||
    city.includes('성남') ||
    city.includes('고양') ||
    city.includes('화성')
  ) {
    return year >= 2009 ? 'birth-2010-metro-pangyo' : 'birth-1975-metro-suburb';
  }
  if (city.includes('부산')) {
    return year >= 2003 ? 'birth-2003-busan-haeundae' : 'birth-1975-busan-haeundae';
  }
  if (city.includes('울산')) return 'birth-1975-ulsan-namgu';
  if (city.includes('대구')) return 'birth-1975-daegu-suseong';
  if (city.includes('대전')) {
    return year >= 1993 ? 'birth-1975-daejeon-yuseong' : 'birth-1975-inland-city';
  }
  if (!city.startsWith('경기') && city.includes('광주')) return 'birth-1975-gwangju-seogu';
  if (city.includes('전주')) return 'birth-1975-jeonju';
  if (city.includes('춘천')) return 'birth-1975-chuncheon';
  if (city.includes('창원')) return 'birth-1975-changwon';
  if (city.includes('순천')) return 'birth-1975-suncheon';

  return 'birth-1975-inland-city';
}

export function buildViewFromAsset(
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

export function resolveBirthPreviewSceneArt(
  year: number,
  rawCityName?: string | null,
  birthRegion?: RegionId | null,
  contextLabel?: string,
): SceneArtView {
  const artId = resolveBirthSceneArtId(year, rawCityName, birthRegion);
  return buildViewFromAsset(BIRTH_SCENE_ART_ASSETS[artId], {
    yearNum: year,
    captionLabel: getEraDisplayName(year),
    contextLabel: contextLabel ?? rawCityName ?? undefined,
  });
}
