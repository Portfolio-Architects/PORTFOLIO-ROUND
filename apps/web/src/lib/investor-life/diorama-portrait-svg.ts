import type { AvatarCustomization, AvatarPortraitSpec } from './avatar-diorama.js';
import { buildCharacterNodes } from './diorama-character-svg.js';
import { buildMakerStageDefs, buildPortraitSharedDefs } from './diorama-defs-svg.js';
import { buildMakerNurseryPropsNodes } from './diorama-nursery-svg.js';
import {
  DIORAMA_CSS_PALETTE,
  SVG_JOIN as J,
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSO as SO,
  svgUrl,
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
      ? [92.5, 1.3]
      : spec.ageStage === 'child'
        ? [92.5, 1.14]
        : spec.ageStage === 'teen'
          ? [94.5, 1.05]
          : [95.5, 1];

  return [
    buildPortraitSharedDefs(clipId, palette),
    G({ clipPath: `url(#${clipId})` }, [
      R(0, 0, 80, 80, bgFill),
      R(0, 0, 80, 80, svgUrl(clipId, 'port-glow')),
      C(40, 48, 30, palette.cardSurface, 0.36),
      buildCharacterNodes(
        {
          avatar: spec.avatar,
          age: spec.age,
          year: spec.year,
          ageStage: spec.ageStage,
          outfit: spec.outfit,
          mood: spec.mood,
          fatigue: spec.fatigue,
          bioAugmentLevel: spec.bioAugmentLevel,
          x: 40,
          y: py,
          scaleMultiplier: pScale,
          bustOnly: true,
          defsPrefix: clipId,
        },
        palette,
      ),
    ]),
    R(0.75, 0.75, 78.5, 78.5, 'none', palette.inkSoft, 1.2, 2, SO(0.55)),
  ];
}

/**
 * Start-screen uniform 0-year-old baby preview stage (cozy sunlit baby room).
 */
export function buildMakerStageSvgTree(
  avatar: AvatarCustomization,
  p: DioramaPalette = DIORAMA_CSS_PALETTE,
  prefix = 'il-maker',
): SvgNode[] {
  const ink = p.ink;
  const hLine = (y: number, col: string, sw: number, op?: number) => L(-560, y, 780, y, col, sw, op);
  return [
    buildMakerStageDefs(prefix, p),
    R(-560, -260, 1340, 392, svgUrl(prefix, 'wall-g')),
    R(-560, 132, 1340, 300, svgUrl(prefix, 'floor-g')),
    // Core bleed rects preserved for unit-test parity
    R(-160, -260, 540, 392, svgUrl(prefix, 'wall-g')),
    R(-160, 132, 540, 300, svgUrl(prefix, 'floor-g')),
    R(-560, 132, 1340, 300, svgUrl(prefix, 'wood-grain'), 0.7),
    // Subtle wainscoting chair rail & soft wall vignette
    R(-560, 110, 1340, 22, p.wallAlt, 0.45),
    hLine(110, p.floorLine, 0.9, 0.65),
    R(-560, -260, 1340, 274, p.wallAlt, 0.45),
    R(-560, 14, 1340, 118, svgUrl(prefix, 'wall-vig')),
    hLine(14, p.floorLine, 1.1),
    // Soft glowing nursery pendant lamp (radial halo + warm bulb core)
    G({ 'data-il-amb-glow': 'true' }, [
      E(110, 15, 24, 7, svgUrl(prefix, 'lamp-halo'), 0.82),
      E(110, 14, 12, 3, p.ochre, 0.14),
    ]),
    L(110, -40, 110, 5, ink, 1.3),
    P('M 99 13 L 105 5 L 115 5 L 121 13 Z', p.lamp, ink, 1.2, { ...J, 'data-il-maker-lamp': 'true' }),
    L(105.5, 6.5, 114.5, 6.5, p.paperWhite, 0.85, true, 0.5),
    // Floor horizon shadow & perspective floor plank lines
    hLine(134.5, p.faceInk, 1.2, 0.14),
    hLine(132, ink, 1.6),
    hLine(147, p.floorLine, 0.9, 0.65),
    hLine(164, p.floorLine, 0.9, 0.5),
    L(48, 132, 34, 180, p.floorLine, 0.8, 0.34),
    L(172, 132, 186, 180, p.floorLine, 0.8, 0.34),
    // Sunlit nursery window with clipped sky gradient, glowing sun, drifting cloud & glass sheen
    R(56, 24, 108, 50, p.skyClear, ink, 1.45, 2, { 'data-il-maker-window': 'true' }),
    G({ clipPath: svgUrl(prefix, 'win') }, [
      R(56, 24, 108, 50, svgUrl(prefix, 'sky-g')),
      C(144, 38, 14, svgUrl(prefix, 'lamp-halo'), 0.72),
      C(144, 38, 6.2, p.ochre, 0.9),
      G({ 'data-il-amb-cloud': 'slow' }, [
        P('M 72 46 C 77 39 89 39 94 46 L 72 46 Z', p.paperWhite, 0.86),
        P('M 102 56 C 106 51 114 51 118 56 L 102 56 Z', p.paperWhite, 0.6),
      ]),
      R(56, 24, 108, 50, svgUrl(prefix, 'glass-sheen'), 0.65),
    ]),
    R(56, 24, 108, 50, 'none', ink, 1.45, 2),
    L(110, 24, 110, 74, ink, 1.1, 0.55),
    L(52, 75.5, 168, 75.5, ink, 1.6, true),
    // Curtain rod & independently anchored pleated swaying curtains
    L(44, 22, 176, 22, p.windowFrame, 1.5, true, { 'data-il-maker-curtain-rod': 'true' }),
    C(43.5, 22, 2.0, p.ochre, ink, 0.85),
    C(176.5, 22, 2.0, p.ochre, ink, 0.85),
    G({ 'data-il-amb-sway': 'curtain' }, [
      R(48, 22, 12, 56, p.wallAlt, ink, 1.1, 1.5, 0.92),
      L(52, 24, 52, 76, p.faceInk, 0.7, true, 0.16),
      L(56.5, 24, 56.5, 76, p.paperWhite, 0.7, true, 0.35),
    ]),
    G({ 'data-il-amb-sway': 'curtain-r' }, [
      R(160, 22, 12, 56, p.wallAlt, ink, 1.1, 1.5, 0.92),
      L(164, 24, 164, 76, p.paperWhite, 0.7, true, 0.35),
      L(168.5, 24, 168.5, 76, p.faceInk, 0.7, true, 0.16),
    ]),
    // Soft diagonal gradient sunbeam spilling across floor & rug
    P('M 62 74 L 158 74 L 194 168 L 26 168 Z', svgUrl(prefix, 'beam-warm'), 0.58),
    G({ 'data-il-maker-nursery': 'true' }, buildMakerNurseryPropsNodes(prefix, p)),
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
        defsPrefix: prefix,
        blinkRole: 'hero',
      },
      p,
    ),
  ];
}
