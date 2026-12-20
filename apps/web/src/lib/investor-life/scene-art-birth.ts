import { getEraDisplayName } from './era-birth-helpers.js';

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

export function resolveBirthPreviewSceneArt(year: number, cityLabel?: string): SceneArtView {
  const eraId = getEraArtId(year);
  return buildViewFromAsset(ERA_ART_ASSETS[eraId], {
    yearNum: year,
    captionLabel: getEraDisplayName(year),
    contextLabel: cityLabel,
  });
}
