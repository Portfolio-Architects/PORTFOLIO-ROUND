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
    el('rect', { x: -160, y: -260, width: 540, height: 392, fill: palette.wall }),
    el('rect', { x: -160, y: 132, width: 540, height: 300, fill: palette.floor }),
    el('line', { x1: -160, y1: 132, x2: 380, y2: 132, stroke: ink, strokeWidth: 1.6 }),
    // Sunlit nursery window
    el('rect', { x: 56, y: 18, width: 108, height: 66, rx: 2, fill: palette.skyClear, stroke: ink, strokeWidth: 1.5 }),
    el('line', { x1: 110, y1: 18, x2: 110, y2: 84, stroke: ink, strokeWidth: 1.1, strokeOpacity: 0.55 }),
    el('circle', { cx: 144, cy: 36, r: 7, fill: palette.ochre }),
    el('path', { d: 'M 72 44 C 77 36 90 36 95 44 L 72 44 Z', fill: palette.paperWhite, fillOpacity: 0.8 }),
    // Cozy nursery rug
    el('ellipse', { cx: 110, cy: 154, rx: 66, ry: 12, fill: palette.rug, stroke: palette.inkSoft, strokeWidth: 1.1, strokeOpacity: 0.45 }),
    // Left baby toy blocks
    el('rect', { x: 22, y: 130, width: 14, height: 14, rx: 2, fill: palette.coralSoft, stroke: ink, strokeWidth: 1.3 }),
    el('rect', { x: 38, y: 130, width: 14, height: 14, rx: 2, fill: palette.sageSoft, stroke: ink, strokeWidth: 1.3 }),
    el('rect', { x: 30, y: 116, width: 14, height: 14, rx: 2, fill: palette.ochre, stroke: ink, strokeWidth: 1.3 }),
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
