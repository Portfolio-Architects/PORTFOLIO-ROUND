import type { AvatarCustomization, AvatarPortraitSpec } from './avatar-diorama.js';
import { buildCharacterNodes } from './diorama-character-svg.js';
import {
  DIORAMA_CSS_PALETTE,
  svgEl as el,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';

export const PORTRAIT_VIEWBOX = '0 0 80 80';
export const MAKER_STAGE_VIEWBOX = '0 0 220 180';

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
    // Wide panoramic bleed so full-width hero nursery frame never clips on desktop
    el('rect', { x: -560, y: -260, width: 1340, height: 392, fill: palette.wall }),
    el('rect', { x: -560, y: 132, width: 1340, height: 300, fill: palette.floor }),
    // Core bleed rects preserved for unit-test parity
    el('rect', { x: -160, y: -260, width: 540, height: 392, fill: palette.wall }),
    el('rect', { x: -160, y: 132, width: 540, height: 300, fill: palette.floor }),
    // Subtle ceiling molding & pendant nursery lamp (cleanly above molding & curtain rod)
    el('rect', { x: -560, y: -260, width: 1340, height: 274, fill: palette.wallAlt, fillOpacity: 0.45 }),
    el('line', { x1: -560, y1: 14, x2: 780, y2: 14, stroke: palette.floorLine, strokeWidth: 1.1 }),
    el('ellipse', { cx: 110, cy: 14, rx: 12, ry: 3, fill: palette.ochre, fillOpacity: 0.2 }),
    el('line', { x1: 110, y1: -40, x2: 110, y2: 5, stroke: ink, strokeWidth: 1.3 }),
    el('path', {
      'data-il-maker-lamp': 'true',
      d: 'M 99 13 L 105 5 L 115 5 L 121 13 Z',
      fill: palette.lamp,
      stroke: ink,
      strokeWidth: 1.2,
      strokeLinejoin: 'round',
    }),
    // Floor horizon & quiet wood plank lines
    el('line', { x1: -560, y1: 134.5, x2: 780, y2: 134.5, stroke: palette.faceInk, strokeWidth: 1.2, strokeOpacity: 0.13 }),
    el('line', { x1: -560, y1: 132, x2: 780, y2: 132, stroke: ink, strokeWidth: 1.6 }),
    el('line', { x1: -560, y1: 147, x2: 780, y2: 147, stroke: palette.floorLine, strokeWidth: 0.9, strokeOpacity: 0.65 }),
    el('line', { x1: -560, y1: 164, x2: 780, y2: 164, stroke: palette.floorLine, strokeWidth: 0.9, strokeOpacity: 0.5 }),
    // Warm sunlit window with soft curtains & sunbeam (sill at y=74, clear above baby hair curl ~y=81)
    el('rect', {
      'data-il-maker-window': 'true',
      x: 56,
      y: 24,
      width: 108,
      height: 50,
      rx: 2,
      fill: palette.skyClear,
      stroke: ink,
      strokeWidth: 1.45,
    }),
    el('line', { x1: 110, y1: 24, x2: 110, y2: 74, stroke: ink, strokeWidth: 1.1, strokeOpacity: 0.55 }),
    el('circle', { cx: 144, cy: 38, r: 6.2, fill: palette.ochre, fillOpacity: 0.88 }),
    el('path', { d: 'M 72 46 C 77 39 89 39 94 46 L 72 46 Z', fill: palette.paperWhite, fillOpacity: 0.82 }),
    // Curtain rod & airy side drapes (rod at y=22, 9px below lamp bottom y=13)
    el('line', {
      'data-il-maker-curtain-rod': 'true',
      x1: 44,
      y1: 22,
      x2: 176,
      y2: 22,
      stroke: palette.windowFrame,
      strokeWidth: 1.5,
      strokeLinecap: 'round',
    }),
    el('rect', { x: 48, y: 22, width: 12, height: 56, rx: 1.5, fill: palette.wallAlt, stroke: ink, strokeWidth: 1.1, fillOpacity: 0.9 }),
    el('rect', { x: 160, y: 22, width: 12, height: 56, rx: 1.5, fill: palette.wallAlt, stroke: ink, strokeWidth: 1.1, fillOpacity: 0.9 }),
    // Diagonal warm sunlight cast across the floor
    el('path', {
      d: 'M 62 74 L 158 74 L 194 168 L 26 168 Z',
      fill: palette.ochre,
      fillOpacity: 0.1,
    }),
    // Far-left panoramic floor plant (visible on wide desktop stage)
    el('ellipse', { cx: -112, cy: 144, rx: 16, ry: 4, fill: palette.floorLine, fillOpacity: 0.45 }),
    el('rect', { x: -124, y: 118, width: 24, height: 26, rx: 2, fill: palette.coralSoft, stroke: ink, strokeWidth: 1.2 }),
    el('line', { x1: -112, y1: 118, x2: -112, y2: 92, stroke: ink, strokeWidth: 1.2 }),
    el('ellipse', { cx: -120, cy: 102, rx: 8.5, ry: 4.5, fill: palette.sage, stroke: ink, strokeWidth: 1.1 }),
    el('ellipse', { cx: -104, cy: 98, rx: 8.5, ry: 4.5, fill: palette.sage, stroke: ink, strokeWidth: 1.1 }),
    el('ellipse', { cx: -112, cy: 88, rx: 7, ry: 4.5, fill: palette.sageSoft, stroke: ink, strokeWidth: 1.1 }),
    // Left panoramic wall framed sunrise illustration (visible on wider screens)
    el('rect', { x: -46, y: 38, width: 48, height: 34, rx: 2, fill: palette.cardSurface, stroke: ink, strokeWidth: 1.25 }),
    el('circle', { cx: -30, cy: 51, r: 4.5, fill: palette.ochre }),
    el('path', { d: 'M -42 68 L -24 54 L -12 63 L -2 56 L -2 68 Z', fill: palette.sageSoft, stroke: ink, strokeWidth: 0.9, strokeLinejoin: 'round' }),
    // Left small nursery floor cushion & picture book (visible on wider screens)
    el('ellipse', { cx: -32, cy: 147, rx: 24, ry: 7, fill: palette.ochreSoft, stroke: ink, strokeWidth: 1.15 }),
    el('path', { d: 'M -42 143 Q -32 139 -22 143 L -20 148 Q -32 144 -44 148 Z', fill: palette.paperWhite, stroke: ink, strokeWidth: 1 }),
    // Right panoramic wall shelf & low nursery bookcase (visible on wider screens)
    el('line', { x1: 212, y1: 58, x2: 278, y2: 58, stroke: ink, strokeWidth: 1.35, strokeLinecap: 'round' }),
    el('rect', { x: 220, y: 42, width: 7, height: 16, rx: 1, fill: palette.coralSoft, stroke: ink, strokeWidth: 1.05 }),
    el('rect', { x: 229, y: 45, width: 7, height: 13, rx: 1, fill: palette.sageSoft, stroke: ink, strokeWidth: 1.05 }),
    el('circle', { cx: 256, cy: 49, r: 7.5, fill: palette.ochreSoft, stroke: ink, strokeWidth: 1.1 }),
    el('circle', { cx: 256, cy: 49, r: 2, fill: ink }),
    el('rect', { x: 218, y: 92, width: 54, height: 48, rx: 2, fill: palette.ochreSoft, stroke: ink, strokeWidth: 1.3 }),
    el('line', { x1: 218, y1: 116, x2: 272, y2: 116, stroke: ink, strokeWidth: 1.1 }),
    el('rect', { x: 226, y: 99, width: 7, height: 17, rx: 1, fill: palette.slateSoft, stroke: ink, strokeWidth: 1 }),
    el('rect', { x: 235, y: 102, width: 7, height: 14, rx: 1, fill: palette.coralSoft, stroke: ink, strokeWidth: 1 }),
    el('rect', { x: 243, y: 125, width: 7, height: 15, rx: 1, fill: palette.coralSoft, stroke: ink, strokeWidth: 1 }),
    el('rect', { x: 252, y: 122, width: 8, height: 18, rx: 1, fill: palette.sageSoft, stroke: ink, strokeWidth: 1 }),
    // Far-right panoramic warm floor lamp (visible on wide desktop stage)
    el('circle', { cx: 334, cy: 76, r: 24, fill: palette.ochre, fillOpacity: 0.08 }),
    el('line', { x1: 334, y1: 72, x2: 334, y2: 144, stroke: ink, strokeWidth: 1.4 }),
    el('ellipse', { cx: 334, cy: 144, rx: 14, ry: 3.5, fill: palette.wallAlt, stroke: ink, strokeWidth: 1.15 }),
    el('path', {
      d: 'M 320 74 L 326 56 L 342 56 L 348 74 Z',
      fill: palette.lamp,
      stroke: ink,
      strokeWidth: 1.25,
      strokeLinejoin: 'round',
    }),
    // Cozy nursery rug with inner woven stitch ring
    el('ellipse', { cx: 110, cy: 158, rx: 66, ry: 11, fill: palette.rug, stroke: palette.inkSoft, strokeWidth: 1.1, strokeOpacity: 0.45 }),
    el('ellipse', { cx: 110, cy: 158, rx: 56, ry: 8.2, fill: 'none', stroke: palette.inkSoft, strokeWidth: 0.85, strokeOpacity: 0.28, strokeDasharray: '3 3' }),
    // Left baby toy blocks
    el('rect', { x: 22, y: 132, width: 14, height: 14, rx: 2, fill: palette.coralSoft, stroke: ink, strokeWidth: 1.3 }),
    el('rect', { x: 38, y: 132, width: 14, height: 14, rx: 2, fill: palette.sageSoft, stroke: ink, strokeWidth: 1.3 }),
    el('rect', { x: 30, y: 118, width: 14, height: 14, rx: 2, fill: palette.ochre, stroke: ink, strokeWidth: 1.3 }),
    // Right potted sprout
    el('rect', { x: 174, y: 126, width: 16, height: 14, rx: 1.5, fill: palette.coralSoft, stroke: ink, strokeWidth: 1.3 }),
    el('ellipse', { cx: 178, cy: 120, rx: 5.5, ry: 3.5, fill: palette.sage, stroke: ink, strokeWidth: 1.15 }),
    el('ellipse', { cx: 186, cy: 118, rx: 5.5, ry: 3.5, fill: palette.sage, stroke: ink, strokeWidth: 1.15 }),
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
        y: 158,
        scaleMultiplier: 1.24,
        includeGroundShadow: true,
        isProtagonist: true,
      },
      palette,
    ),
  ];
}
