import type { AvatarCustomization, AvatarPortraitSpec } from './avatar-diorama.js';
import { buildCharacterNodes } from './diorama-character-svg.js';
import {
  DIORAMA_CSS_PALETTE,
  SVG_JOIN as J,
  svgCirc as C,
  svgEl as el,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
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

  const [py, pScale] =
    spec.ageStage === 'baby'
      ? [87, 1.24]
      : spec.ageStage === 'child'
        ? [90, 1.14]
        : spec.ageStage === 'teen'
          ? [92, 1.08]
          : [94, 1.02];

  return [
    el('defs', undefined, [
      el('clipPath', { id: clipId }, [el('rect', { x: 1, y: 1, width: 78, height: 78, rx: 2 })]),
    ]),
    G({ clipPath: `url(#${clipId})` }, [
      R(0, 0, 80, 80, bgFill),
      C(40, 48, 30, palette.paperWhite, undefined, undefined, 0.45),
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
          y: py,
          scaleMultiplier: pScale,
          bustOnly: true,
        },
        palette,
      ),
    ]),
    R(0.75, 0.75, 78.5, 78.5, 'none', palette.inkSoft, 1.2, 2, { strokeOpacity: 0.55 }),
  ];
}

/**
 * Start-screen uniform 0-year-old baby preview stage (cozy sunlit baby room).
 */
export function buildMakerStageSvgTree(
  avatar: AvatarCustomization,
  p: DioramaPalette = DIORAMA_CSS_PALETTE,
): SvgNode[] {
  const ink = p.ink;
  const hLine = (y: number, col: string, sw: number, op?: number) => L(-560, y, 780, y, col, sw, false, op);
  return [
    R(-560, -260, 1340, 392, p.wall),
    R(-560, 132, 1340, 300, p.floor),
    // Core bleed rects preserved for unit-test parity
    R(-160, -260, 540, 392, p.wall),
    R(-160, 132, 540, 300, p.floor),
    R(-560, -260, 1340, 274, p.wallAlt, undefined, undefined, undefined, 0.45),
    hLine(14, p.floorLine, 1.1),
    E(110, 14, 12, 3, p.ochre, undefined, undefined, 0.2),
    L(110, -40, 110, 5, ink, 1.3),
    P('M 99 13 L 105 5 L 115 5 L 121 13 Z', p.lamp, ink, 1.2, { ...J, 'data-il-maker-lamp': 'true' }),
    hLine(134.5, p.faceInk, 1.2, 0.13),
    hLine(132, ink, 1.6),
    hLine(147, p.floorLine, 0.9, 0.65),
    hLine(164, p.floorLine, 0.9, 0.5),
    R(56, 24, 108, 50, p.skyClear, ink, 1.45, 2, { 'data-il-maker-window': 'true' }),
    L(110, 24, 110, 74, ink, 1.1, false, 0.55),
    C(144, 38, 6.2, p.ochre, undefined, undefined, 0.88),
    P('M 72 46 C 77 39 89 39 94 46 L 72 46 Z', p.paperWhite, undefined, undefined, 0.82),
    L(44, 22, 176, 22, p.windowFrame, 1.5, true, { 'data-il-maker-curtain-rod': 'true' }),
    R(48, 22, 12, 56, p.wallAlt, ink, 1.1, 1.5, 0.9),
    R(160, 22, 12, 56, p.wallAlt, ink, 1.1, 1.5, 0.9),
    P('M 62 74 L 158 74 L 194 168 L 26 168 Z', p.ochre, undefined, undefined, 0.1),
    E(-112, 144, 16, 4, p.floorLine, undefined, undefined, 0.45),
    R(-124, 118, 24, 26, p.coralSoft, ink, 1.2, 2),
    L(-112, 118, -112, 92, ink, 1.2),
    E(-120, 102, 8.5, 4.5, p.sage, ink, 1.1),
    E(-104, 98, 8.5, 4.5, p.sage, ink, 1.1),
    E(-112, 88, 7, 4.5, p.sageSoft, ink, 1.1),
    R(-46, 38, 48, 34, p.cardSurface, ink, 1.25, 2),
    C(-30, 51, 4.5, p.ochre),
    P('M -42 68 L -24 54 L -12 63 L -2 56 L -2 68 Z', p.sageSoft, ink, 0.9, J),
    E(-32, 147, 24, 7, p.ochreSoft, ink, 1.15),
    P('M -42 143 Q -32 139 -22 143 L -20 148 Q -32 144 -44 148 Z', p.paperWhite, ink, 1),
    L(212, 58, 278, 58, ink, 1.35, true),
    R(220, 42, 7, 16, p.coralSoft, ink, 1.05, 1),
    R(229, 45, 7, 13, p.sageSoft, ink, 1.05, 1),
    C(256, 49, 7.5, p.ochreSoft, ink, 1.1),
    C(256, 49, 2, ink),
    R(218, 92, 54, 48, p.ochreSoft, ink, 1.3, 2),
    L(218, 116, 272, 116, ink, 1.1),
    R(226, 99, 7, 17, p.slateSoft, ink, 1, 1),
    R(235, 102, 7, 14, p.coralSoft, ink, 1, 1),
    R(243, 125, 7, 15, p.coralSoft, ink, 1, 1),
    R(252, 122, 8, 18, p.sageSoft, ink, 1, 1),
    C(334, 76, 24, p.ochre, undefined, undefined, 0.08),
    L(334, 72, 334, 144, ink, 1.4),
    E(334, 144, 14, 3.5, p.wallAlt, ink, 1.15),
    P('M 320 74 L 326 56 L 342 56 L 348 74 Z', p.lamp, ink, 1.25, J),
    E(110, 158, 66, 11, p.rug, p.inkSoft, 1.1, { strokeOpacity: 0.45 }),
    E(110, 158, 56, 8.2, 'none', p.inkSoft, 0.85, { strokeOpacity: 0.28, strokeDasharray: '3 3' }),
    R(22, 132, 14, 14, p.coralSoft, ink, 1.3, 2),
    R(38, 132, 14, 14, p.sageSoft, ink, 1.3, 2),
    R(30, 118, 14, 14, p.ochre, ink, 1.3, 2),
    R(174, 126, 16, 14, p.coralSoft, ink, 1.3, 1.5),
    E(178, 120, 5.5, 3.5, p.sage, ink, 1.15),
    E(186, 118, 5.5, 3.5, p.sage, ink, 1.15),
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
      p,
    ),
  ];
}
