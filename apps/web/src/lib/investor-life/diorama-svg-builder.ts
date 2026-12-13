import type {
  AvatarCustomization,
  AvatarPortraitSpec,
  DioramaAgeStage,
  DioramaOutfitKind,
  DioramaSceneSpec,
} from './avatar-diorama.js';
import { buildCharacterNodes, type CharacterBuildOptions } from './diorama-character-svg.js';
import {
  COUNTRY_ROOM_THEMES,
  KR_ROOM_THEME,
  resolveCountryRoomTheme,
  type CountryRoomTheme,
  type WindowRect,
} from './diorama-country-themes.js';
import {
  buildAssetStanceWallNodes,
  buildCareerWorkspaceNodes,
  buildFamilyWallNodes,
  buildRightFurnitureAndWellnessNodes,
} from './diorama-room-props-svg.js';
import {
  DIORAMA_CSS_PALETTE,
  DIORAMA_LIGHT_PALETTE,
  serializeSvgTreeToString,
  svgEl as el,
  type DioramaPalette,
  type SvgNode,
  type SvgTagName,
} from './diorama-svg-primitives.js';

export {
  buildCharacterNodes,
  COUNTRY_ROOM_THEMES,
  DIORAMA_CSS_PALETTE,
  DIORAMA_LIGHT_PALETTE,
  KR_ROOM_THEME,
  resolveCountryRoomTheme,
  serializeSvgTreeToString,
  type CharacterBuildOptions,
  type CountryRoomTheme,
  type DioramaPalette,
  type SvgNode,
  type SvgTagName,
  type WindowRect,
};

export const DIORAMA_VIEWBOX = '0 0 720 480';
export const PORTRAIT_VIEWBOX = '0 0 80 80';
export const MAKER_STAGE_VIEWBOX = '0 0 220 180';

function buildCeilingAndLampNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const ink = p.ink;
  const nodes: SvgNode[] = [
    el('rect', { x: -700, y: -420, width: 2120, height: 462, fill: p.wallAlt, fillOpacity: 0.55 }),
    el('line', { x1: -700, y1: 42, x2: 1420, y2: 42, stroke: p.floorLine, strokeWidth: 1.4 }),
  ];

  if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(
      el('line', { x1: 360, y1: -420, x2: 360, y2: 24, stroke: p.sage, strokeWidth: 1.8 }),
      el('ellipse', { cx: 360, cy: 30, rx: 46, ry: 7, fill: p.paperWhite, fillOpacity: 0.72, stroke: p.sage, strokeWidth: 1.8 }),
    );
  } else if (spec.roomTier === 'penthouse_estate') {
    nodes.push(
      el('line', { x1: 360, y1: -420, x2: 360, y2: 22, stroke: ink, strokeWidth: 2.0 }),
      el('line', { x1: 312, y1: 22, x2: 408, y2: 22, stroke: p.ochre, strokeWidth: 2.2, strokeLinecap: 'round' }),
      el('circle', { cx: 320, cy: 30, r: 6.5, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.4 }),
      el('circle', { cx: 360, cy: 31, r: 7.5, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.4 }),
      el('circle', { cx: 400, cy: 30, r: 6.5, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.4 }),
    );
  } else if (spec.roomTier === 'hanok_floor') {
    nodes.push(
      el('line', { x1: 360, y1: -420, x2: 360, y2: 20, stroke: p.windowFrame, strokeWidth: 2.0 }),
      el('rect', { x: 344, y: 20, width: 32, height: 26, rx: 4, fill: p.ochreSoft, stroke: p.windowFrame, strokeWidth: 1.8 }),
      el('line', { x1: 360, y1: 20, x2: 360, y2: 46, stroke: p.windowFrame, strokeWidth: 1.1 }),
    );
  } else {
    nodes.push(
      el('line', { x1: 360, y1: -420, x2: 360, y2: 22, stroke: ink, strokeWidth: 1.8 }),
      el('path', { d: 'M 336 42 L 348 22 L 372 22 L 384 42 Z', fill: p.ochreSoft, stroke: ink, strokeWidth: 1.6, strokeLinejoin: 'round' }),
    );
  }

  return nodes;
}

function buildEraWindowNodes(
  spec: DioramaSceneSpec,
  theme: CountryRoomTheme,
  p: DioramaPalette,
  clipId: string,
): SvgNode[] {
  const isPanoramic = spec.roomTier === 'penthouse_estate' || spec.roomTier === 'bio_sanctuary';
  const rect: WindowRect = isPanoramic
    ? { x: 176, y: 66, w: 368, h: 170, rx: spec.roomTier === 'bio_sanctuary' ? 20 : 3 }
    : { x: 214, y: 68, w: 292, h: 164, rx: 3 };

  const skyFill =
    spec.weather === 'storm'
      ? p.skyStorm
      : spec.weather === 'sunset'
        ? p.skySunset
        : spec.eraWindow === 'bio_2056'
          ? p.skyBio
          : p.skyClear;

  const insideChildren: SvgNode[] = [
    el('rect', { x: rect.x, y: rect.y, width: rect.w, height: rect.h, fill: skyFill }),
  ];

  if (spec.weather === 'sunset') {
    insideChildren.push(
      el('rect', { x: rect.x, y: rect.y + rect.h - 56, width: rect.w, height: 56, fill: p.coralSoft, fillOpacity: 0.42 }),
      el('circle', { cx: rect.x + rect.w - 58, cy: rect.y + 44, r: 16, fill: p.paperWhite, fillOpacity: 0.74 }),
    );
  } else if (spec.weather === 'clear') {
    insideChildren.push(
      el('circle', { cx: rect.x + rect.w - 52, cy: rect.y + 38, r: 13, fill: p.ochreSoft, fillOpacity: 0.85 }),
      el('path', {
        d: `M ${rect.x + 36} ${rect.y + 40} C ${rect.x + 44} ${rect.y + 28} ${rect.x + 68} ${rect.y + 28} ${rect.x + 76} ${rect.y + 40} C ${rect.x + 84} ${rect.y + 40} ${rect.x + 84} ${rect.y + 50} ${rect.x + 72} ${rect.y + 50} L ${rect.x + 36} ${rect.y + 50} Z`,
        fill: p.paperWhite,
        fillOpacity: 0.75,
      }),
    );
  }

  insideChildren.push(...theme.buildSkylineNodes(spec, rect, p));

  if (spec.weather === 'storm') {
    for (let i = 0; i < 9; i += 1) {
      const rx1 = rect.x + 26 + i * 34;
      insideChildren.push(
        el('line', {
          x1: rx1,
          y1: rect.y + 18 + (i % 2) * 18,
          x2: rx1 - 14,
          y2: rect.y + 58 + (i % 2) * 18,
          stroke: p.inkSoft,
          strokeWidth: 1.5,
          strokeOpacity: 0.55,
          strokeLinecap: 'round',
        }),
      );
    }
  }

  const nodes: SvgNode[] = [
    el('defs', undefined, [
      el('clipPath', { id: clipId }, [
        el('rect', { x: rect.x, y: rect.y, width: rect.w, height: rect.h, rx: rect.rx }),
      ]),
    ]),
    el('g', { clipPath: `url(#${clipId})` }, insideChildren),
    ...theme.buildWindowFrameNodes(spec, rect, p),
  ];

  // Soft diagonal sunlight casting across room wall & rug on clear/sunset days
  if (spec.weather !== 'storm' && !spec.isStrainedRoom) {
    nodes.push(
      el('path', {
        d: `M ${rect.x + 24} ${rect.y + rect.h} L ${rect.x + rect.w - 16} ${rect.y + rect.h} L ${rect.x + rect.w + 42} 430 L ${rect.x - 16} 430 Z`,
        fill: spec.weather === 'sunset' ? p.coralSoft : p.ochreSoft,
        fillOpacity: spec.isHealthyVibrant ? 0.14 : 0.08,
      }),
    );
  }

  return nodes;
}

function buildRoomShellNodes(
  spec: DioramaSceneSpec,
  theme: CountryRoomTheme,
  p: DioramaPalette,
): SvgNode[] {
  const rugRx =
    spec.roomTier === 'penthouse_estate' || spec.roomTier === 'owned_home' ? 216 : 168;
  const nodes: SvgNode[] = [
    // Main wall with wide bleed
    el('rect', { x: -700, y: 42, width: 2120, height: 304, fill: p.wall }),
    ...buildCeilingAndLampNodes(spec, p),
    ...theme.buildWallFinishNodes(spec, p),
    // Floor with generous bleed below
    el('rect', { x: -700, y: 346, width: 2120, height: 600, fill: p.floor }),
    el('line', { x1: -700, y1: 346, x2: 1420, y2: 346, stroke: p.ink, strokeWidth: 2.2 }),
    el('line', { x1: -700, y1: 378, x2: 1420, y2: 378, stroke: p.floorLine, strokeWidth: 1.2, strokeOpacity: 0.72 }),
    el('line', { x1: -700, y1: 412, x2: 1420, y2: 412, stroke: p.floorLine, strokeWidth: 1.2, strokeOpacity: 0.62 }),
    el('line', { x1: -700, y1: 448, x2: 1420, y2: 448, stroke: p.floorLine, strokeWidth: 1.2, strokeOpacity: 0.5 }),
    // Center living room rug
    el('ellipse', {
      cx: 360,
      cy: 408,
      rx: rugRx,
      ry: 32,
      fill: spec.roomTier === 'bio_sanctuary' ? p.sageSoft : p.rug,
      stroke: p.inkSoft,
      strokeWidth: 1.5,
      strokeOpacity: 0.52,
    }),
  ];

  return nodes;
}

function buildCompanionsNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const nodes: SvgNode[] = [];

  if (spec.hasPartnerInHome) {
    const partnerStage: DioramaAgeStage =
      spec.ageStage === 'bio_longevity'
        ? 'bio_longevity'
        : spec.ageStage === 'senior'
          ? 'senior'
          : spec.ageStage === 'older_adult'
            ? 'older_adult'
            : spec.ageStage === 'midlife'
              ? 'midlife'
              : 'young_adult';
    const partnerOutfit: DioramaOutfitKind =
      partnerStage === 'bio_longevity'
        ? 'bio_tunic'
        : partnerStage === 'senior'
          ? 'senior_cardigan'
          : spec.year < 1956
            ? 'trad_coat'
            : 'craft_apron';
    nodes.push(
      buildCharacterNodes(
        {
          avatar: { gender: spec.partnerGender, hair: spec.partnerHair, faceDetail: 'blush' },
          age: spec.age,
          ageStage: partnerStage,
          outfit: partnerOutfit,
          mood: spec.mood === 'stressed' ? 'calm' : 'joy',
          bioAugmentLevel: Math.min(1, spec.bioAugmentLevel),
          x: 428,
          y: 408,
          scaleMultiplier: 1.88,
          includeGroundShadow: true,
        },
        p,
      ),
    );
  }

  if (spec.hasYoungChild) {
    const childX = spec.hasPartnerInHome ? 500 : 440;
    const childGender = spec.seed % 2 === 0 ? 'female' : 'male';
    const cAge = Math.max(0, spec.childAge);
    const childStage: DioramaAgeStage = cAge <= 4 ? 'baby' : cAge <= 12 ? 'child' : 'teen';
    const childOutfit: DioramaOutfitKind =
      childStage === 'baby'
        ? 'baby_romper'
        : childStage === 'teen'
          ? spec.year < 1983
            ? 'teen_classic'
            : 'teen_blazer'
          : spec.year < 1956
            ? 'kid_hanbok'
            : 'kid_casual';
    const childScale = childStage === 'baby' ? 1.55 : childStage === 'child' ? 1.62 : 1.72;
    nodes.push(
      buildCharacterNodes(
        {
          avatar: {
            gender: childGender,
            hair: childGender === 'female' ? 'bob' : 'short',
            faceDetail: 'blush',
          },
          age: cAge,
          ageStage: childStage,
          outfit: childOutfit,
          mood: 'joy',
          bioAugmentLevel: 0,
          x: childX,
          y: 412,
          scaleMultiplier: childScale,
          includeGroundShadow: true,
        },
        p,
      ),
    );
  }

  return nodes;
}

export function buildDioramaSvgTree(
  spec: DioramaSceneSpec,
  palette: DioramaPalette = DIORAMA_CSS_PALETTE,
  clipId = 'il-dio-win-clip',
): SvgNode[] {
  const theme = resolveCountryRoomTheme(spec.countryId);
  const heroX = spec.hasPartnerInHome ? 322 : spec.hasYoungChild ? 334 : 360;

  const nodes: SvgNode[] = [
    ...buildRoomShellNodes(spec, theme, palette),
    ...buildEraWindowNodes(spec, theme, palette, clipId),
    ...buildAssetStanceWallNodes(spec, palette),
    ...buildFamilyWallNodes(spec, palette),
    ...buildCareerWorkspaceNodes(spec, palette),
    ...buildRightFurnitureAndWellnessNodes(spec, palette),
    ...buildCompanionsNodes(spec, palette),
    buildCharacterNodes(
      {
        avatar: spec.avatar,
        age: spec.age,
        ageStage: spec.ageStage,
        outfit: spec.outfit,
        mood: spec.mood,
        fatigue: spec.fatigue,
        bioAugmentLevel: spec.bioAugmentLevel,
        x: heroX,
        y: 408,
        scaleMultiplier: 2.02,
        includeGroundShadow: true,
        isProtagonist: true,
      },
      palette,
    ),
  ];

  // Subtle cool dim atmosphere wash when strained / burned out / deep debt
  if (spec.isStrainedRoom) {
    nodes.push(
      el('rect', {
        x: -700,
        y: -420,
        width: 2120,
        height: 1360,
        fill: palette.slate,
        fillOpacity: 0.06,
      }),
    );
  }

  return nodes;
}

export function buildPortraitSvgTree(
  spec: AvatarPortraitSpec,
  palette: DioramaPalette = DIORAMA_CSS_PALETTE,
  clipId = 'il-port-clip',
): SvgNode[] {
  const bgFill =
    spec.ageStage === 'bio_longevity'
      ? palette.skyBio
      : spec.ageStage === 'senior' || spec.ageStage === 'older_adult'
        ? palette.skySunset
        : spec.eraWindow === 'hanok_1900' || spec.eraWindow === 'market_1945'
          ? palette.ochreSoft
          : palette.wallAlt;

  const portraitFraming =
    spec.ageStage === 'baby'
      ? { y: 87, scaleMultiplier: 1.24 }
      : spec.ageStage === 'child'
        ? { y: 90, scaleMultiplier: 1.14 }
        : spec.ageStage === 'teen'
          ? { y: 92, scaleMultiplier: 1.08 }
          : { y: 94, scaleMultiplier: 1.02 };

  return [
    el('defs', undefined, [
      el('clipPath', { id: clipId }, [el('rect', { x: 1, y: 1, width: 78, height: 78, rx: 2 })]),
    ]),
    el('g', { clipPath: `url(#${clipId})` }, [
      el('rect', { x: 0, y: 0, width: 80, height: 80, fill: bgFill }),
      el('circle', { cx: 40, cy: 48, r: 30, fill: palette.paperWhite, fillOpacity: 0.45 }),
      buildCharacterNodes(
        {
          avatar: spec.avatar,
          age: spec.age,
          ageStage: spec.ageStage,
          outfit: spec.outfit,
          mood: spec.mood,
          fatigue: spec.fatigue,
          bioAugmentLevel: spec.bioAugmentLevel,
          x: 40,
          y: portraitFraming.y,
          scaleMultiplier: portraitFraming.scaleMultiplier,
          bustOnly: true,
        },
        palette,
      ),
    ]),
    el('rect', {
      x: 0.75,
      y: 0.75,
      width: 78.5,
      height: 78.5,
      rx: 2,
      fill: 'none',
      stroke: palette.inkSoft,
      strokeWidth: 1.2,
      strokeOpacity: 0.55,
    }),
  ];
}

/**
 * Start-screen uniform 0-year-old baby preview stage (cozy sunlit baby room).
 */
export function buildMakerStageSvgTree(
  avatar: AvatarCustomization,
  palette: DioramaPalette = DIORAMA_CSS_PALETTE,
): SvgNode[] {
  const ink = palette.ink;
  return [
    el('rect', { x: -160, y: -260, width: 540, height: 392, fill: palette.wall }),
    el('rect', { x: -160, y: 132, width: 540, height: 300, fill: palette.floor }),
    el('line', { x1: -160, y1: 132, x2: 380, y2: 132, stroke: ink, strokeWidth: 1.6 }),
    // Sunlit nursery window
    el('rect', { x: 56, y: 18, width: 108, height: 66, rx: 2, fill: palette.skyClear, stroke: ink, strokeWidth: 1.5 }),
    el('line', { x1: 110, y1: 18, x2: 110, y2: 84, stroke: ink, strokeWidth: 1.1, strokeOpacity: 0.55 }),
    el('circle', { cx: 144, cy: 36, r: 7, fill: palette.ochreSoft }),
    el('path', { d: 'M 72 44 C 77 36 90 36 95 44 L 72 44 Z', fill: palette.paperWhite, fillOpacity: 0.8 }),
    // Cozy nursery rug
    el('ellipse', { cx: 110, cy: 154, rx: 66, ry: 12, fill: palette.rug, stroke: palette.inkSoft, strokeWidth: 1.1, strokeOpacity: 0.45 }),
    // Left baby toy blocks
    el('rect', { x: 22, y: 130, width: 14, height: 14, rx: 2, fill: palette.coralSoft, stroke: ink, strokeWidth: 1.3 }),
    el('rect', { x: 38, y: 130, width: 14, height: 14, rx: 2, fill: palette.sageSoft, stroke: ink, strokeWidth: 1.3 }),
    el('rect', { x: 30, y: 116, width: 14, height: 14, rx: 2, fill: palette.ochreSoft, stroke: ink, strokeWidth: 1.3 }),
    // Right potted sprout
    el('rect', { x: 174, y: 124, width: 16, height: 14, rx: 1.5, fill: palette.coralSoft, stroke: ink, strokeWidth: 1.3 }),
    el('ellipse', { cx: 178, cy: 118, rx: 5.5, ry: 3.5, fill: palette.sage, stroke: ink, strokeWidth: 1.15 }),
    el('ellipse', { cx: 186, cy: 116, rx: 5.5, ry: 3.5, fill: palette.sage, stroke: ink, strokeWidth: 1.15 }),
    // Uniform 0-year-old baby character
    buildCharacterNodes(
      {
        avatar,
        age: 0,
        ageStage: 'baby',
        outfit: 'baby_romper',
        mood: 'joy',
        bioAugmentLevel: 0,
        x: 110,
        y: 154,
        scaleMultiplier: 1.32,
        includeGroundShadow: true,
        isProtagonist: true,
      },
      palette,
    ),
  ];
}
