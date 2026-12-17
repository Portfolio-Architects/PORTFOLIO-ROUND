import type { DioramaSceneSpec } from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgCO as CO,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSD as SD,
  svgSO as SO,
  svgUrl,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';

function build3dBlock(
  x: number,
  y: number,
  size: number,
  fill: string,
  motif: 'star' | 'circle' | 'tri',
  p: DioramaPalette,
  sw = 1.35,
): SvgNode[] {
  const ink = p.ink;
  const cx = Number((x + size / 2).toFixed(1));
  const cy = Number((y + size / 2).toFixed(1));
  const r = Number((size * 0.22).toFixed(1));
  const motifNode: SvgNode =
    motif === 'circle'
      ? C(cx, cy, r, p.paperWhite, ink, 0.75, 0.72)
      : motif === 'tri'
        ? P(`M ${cx} ${cy - r} L ${cx + r} ${cy + r} L ${cx - r} ${cy + r} Z`, p.paperWhite, ink, 0.75, { ...J, fillOpacity: 0.72 })
        : P(
            `M ${cx} ${cy - r} L ${cx + r * 0.35} ${cy - r * 0.35} L ${cx + r} ${cy} L ${cx + r * 0.35} ${cy + r * 0.35} L ${cx} ${cy + r} L ${cx - r * 0.35} ${cy + r * 0.35} L ${cx - r} ${cy} L ${cx - r * 0.35} ${cy - r * 0.35} Z`,
            p.paperWhite,
            ink,
            0.7,
            { ...J, fillOpacity: 0.78 },
          );
  return [
    R(x, y, size, size, fill, ink, sw, size > 18 ? 3 : 2),
    // Soft top highlight & lower bevel shade for handcrafted wooden depth
    L(x + 2, y + 2, x + size - 2, y + 2, p.paperWhite, 1.1, true, 0.48),
    R(x + 1, y + size - Math.max(3, size * 0.2), size - 2, Math.max(2.5, size * 0.16), p.faceInk, 0.13, 1),
    motifNode,
  ];
}

function buildPlushBear(cx: number, baseY: number, scale: number, p: DioramaPalette): SvgNode {
  const ink = p.ink;
  const darkInk = p.faceInk;
  return G(`translate(${cx}, ${baseY}) scale(${scale})`, [
    E(0, 0.8, 12, 3.2, darkInk, 0.14),
    // Cute sitting legs & tummy
    E(-6.5, -2.5, 4.2, 3.2, p.ochre, ink, 1.2),
    E(6.5, -2.5, 4.2, 3.2, p.ochre, ink, 1.2),
    E(0, -8.5, 8.8, 8.2, p.ochre, ink, 1.3),
    E(0, -7.8, 5.2, 5.0, p.ochreSoft, 0.85),
    // Ears, head & snout
    C(-7.0, -22.2, 3.4, p.ochre, ink, 1.2),
    C(7.0, -22.2, 3.4, p.ochre, ink, 1.2),
    C(-7.0, -22.2, 1.5, p.coralSoft, 0.72),
    C(7.0, -22.2, 1.5, p.coralSoft, 0.72),
    C(0, -18.0, 8.2, p.ochre, ink, 1.35),
    E(0, -16.4, 4.0, 2.9, p.ochreSoft, 0.92),
    C(0, -17.2, 1.1, darkInk),
    C(-3.1, -19.2, 1.0, darkInk),
    C(3.1, -19.2, 1.0, darkInk),
    // Cozy neck ribbon
    P('M -5.4 -11.4 Q 0 -9.4 5.4 -11.4', 'none', p.coral, 1.8, CAP),
  ]);
}

function buildNurseryMobileCluster(
  cx: number,
  topY: number,
  mode: 'hanok' | 'modern' | 'future',
  scale: number,
  p: DioramaPalette,
): SvgNode {
  const ink = p.ink;
  const crossCol = mode === 'future' ? p.sage : p.windowFrame;
  const strings: SvgNode[] = [
    L(0, 0, 0, 12, crossCol, 1.3),
    L(-18, 12, 18, 12, crossCol, 1.8, true),
    L(-15, 12, -15, 25, p.inkSoft, 0.9, 0.75),
    L(0, 12, 0, 31, p.inkSoft, 0.9, 0.75),
    L(15, 12, 15, 23, p.inkSoft, 0.9, 0.75),
  ];
  const charms: SvgNode[] =
    mode === 'hanok'
      ? [
          // Traditional saekdong silk pouch & norigae tassel mobile
          R(-19, 25, 8, 9, p.coralSoft, ink, 1.0, 3),
          L(-15, 34, -15, 41, p.coral, 1.4, true),
          C(0, 34, 4.8, p.ochre, ink, 1.1),
          L(0, 38.8, 0, 46, p.sage, 1.5, true),
          R(11, 23, 8, 9, p.sageSoft, ink, 1.0, 3),
          L(15, 32, 15, 39, p.ochre, 1.4, true),
        ]
      : mode === 'future'
        ? [
            C(-15, 28, 4.2, p.skyBio, p.sage, 1.1, 0.86),
            P('M 0 26 L 1.6 30.2 L 5.8 31.8 L 1.6 33.4 L 0 37.6 L -1.6 33.4 L -5.8 31.8 L -1.6 30.2 Z', p.ochre, p.sage, 0.9, J),
            C(15, 26, 4.0, p.coralSoft, p.sage, 1.1, 0.85),
            E(0, 31.8, 10, 3.2, 'none', p.sage, 0.9, SD('3 3', 0.65)),
          ]
        : [
            // Pastel wooden cloud, golden star & crescent moon
            P('M -21 29 C -19 25 -12 25 -10 29 C -8 29 -8 33 -11 33 L -20 33 Z', p.paperWhite, ink, 1.0, J),
            P('M 0 27 L 1.5 31 L 5.5 32.5 L 1.5 34 L 0 38 L -1.5 34 L -5.5 32.5 L -1.5 31 Z', p.ochre, ink, 0.95, J),
            P('M 16 22 A 4.5 4.5 0 1 0 18.6 29.5 A 3.6 3.6 0 1 1 16 22 Z', p.coralSoft, ink, 0.95, J),
          ];

  return G(`translate(${cx}, ${topY}) scale(${scale})`, [
    G(
      {
        'data-il-amb-sway': 'slow',
        ...(mode === 'future' ? { 'data-il-amb-glow': 'true' } : {}),
      },
      [...strings, ...charms],
    ),
  ]);
}

/**
 * Rich sunlit start-screen nursery props (viewBox 0 0 220 180 + wide desktop bleed).
 * Strictly preserves lamp < curtain rod < window < baby crown spacing.
 */
export function buildMakerNurseryPropsNodes(prefix: string, p: DioramaPalette): SvgNode[] {
  const ink = p.ink;
  const gsh = svgUrl(prefix, 'ground-sh');
  return [
    // Subtle sunlit dust motes floating inside the sunbeam
    G({ 'data-il-amb-mote': 'a' }, [C(86, 98, 1.2, p.paperWhite, 0.72), C(138, 114, 1.0, p.ochre, 0.55)]),
    G({ 'data-il-amb-mote': 'b' }, [C(114, 88, 1.1, p.paperWhite, 0.65), C(74, 126, 0.95, p.ochre, 0.48)]),
    // Delicate hanging cloud-star-moon mobile tucked cleanly on upper-left wall margin (x=19, generous clearance from curtain finial x=43.5)
    buildNurseryMobileCluster(19, 14, 'modern', 0.82, p),
    // Outer left bleed: potted plant, framed landscape, floor pillow (with ground shadows)
    E(-112, 145, 19, 4.8, gsh),
    R(-124, 118, 24, 26, p.coralSoft, ink, 1.2, 2),
    R(-126, 116, 28, 4.5, p.coralSoft, ink, 1.1, 1.5),
    L(-112, 116, -112, 92, ink, 1.2),
    E(-120, 102, 8.5, 4.5, p.sage, ink, 1.1),
    E(-104, 98, 8.5, 4.5, p.sage, ink, 1.1),
    E(-112, 88, 7, 4.5, p.sageSoft, ink, 1.1),
    R(-44, 40, 48, 34, p.faceInk, 0.1, 2),
    R(-46, 38, 48, 34, p.cardSurface, ink, 1.25, 2),
    C(-30, 51, 4.5, p.ochre),
    P('M -42 68 L -24 54 L -12 63 L -2 56 L -2 68 Z', p.sageSoft, ink, 0.9, J),
    R(-46, 38, 48, 34, svgUrl(prefix, 'glass-sheen'), 0.45, 2),
    E(-32, 149, 26, 6.2, gsh),
    E(-32, 147, 24, 7, p.ochreSoft, ink, 1.15),
    P('M -42 143 Q -32 139 -22 143 L -20 148 Q -32 144 -44 148 Z', p.paperWhite, ink, 1),
    // Outer right bleed: floating shelf, clock, low bookcase, warm floor lamp
    L(212, 58, 278, 58, ink, 1.35, true),
    R(220, 42, 7, 16, p.coralSoft, ink, 1.05, 1),
    R(229, 45, 7, 13, p.sageSoft, ink, 1.05, 1),
    C(256, 49, 7.5, p.ochreSoft, ink, 1.1),
    C(256, 49, 1.8, ink),
    E(245, 142, 32, 5.2, gsh),
    R(218, 92, 54, 48, p.ochreSoft, ink, 1.3, 2),
    R(218, 92, 54, 48, svgUrl(prefix, 'char-shade'), 0.6, 2),
    L(218, 116, 272, 116, ink, 1.1),
    R(226, 99, 7, 17, p.slateSoft, ink, 1, 1),
    R(235, 102, 7, 14, p.coralSoft, ink, 1, 1),
    R(243, 125, 7, 15, p.coralSoft, ink, 1, 1),
    R(252, 122, 8, 18, p.sageSoft, ink, 1, 1),
    G({ 'data-il-amb-glow': 'true' }, [C(334, 72, 34, svgUrl(prefix, 'lamp-halo'), 0.72)]),
    E(334, 146, 17, 4.2, gsh),
    L(334, 72, 334, 144, ink, 1.4),
    E(334, 144, 14, 3.5, p.wallAlt, ink, 1.15),
    P('M 320 74 L 326 56 L 342 56 L 348 74 Z', p.lamp, ink, 1.25, J),
    // Primary 220x180 cozy quilted rug with ground shadow & woven stitch trim
    E(110, 160, 72, 12.5, gsh),
    E(110, 158, 66, 11, p.rug, p.inkSoft, 1.1, SO(0.48)),
    E(110, 158, 56, 8.2, 'none', p.inkSoft, 0.85, SD('3 3', 0.3)),
    E(110, 158, 44, 6.2, p.ochreSoft, 0.28),
    // Left 3D wooden stacking blocks + adorable sitting plush bear
    E(37, 147, 22, 4.6, gsh),
    ...build3dBlock(22, 132, 14, p.coralSoft, 'star', p, 1.25),
    ...build3dBlock(38, 132, 14, p.sageSoft, 'circle', p, 1.25),
    ...build3dBlock(30, 118, 14, p.ochre, 'tri', p, 1.25),
    buildPlushBear(64, 149, 0.72, p),
    // Right potted nursery sprout + pastel wooden rattle resting on rug edge
    E(182, 142, 15, 3.8, gsh),
    R(174, 126, 16, 14, p.coralSoft, ink, 1.25, 1.5),
    R(172.5, 124.5, 19, 3.2, p.coralSoft, ink, 1.1, 1.2),
    L(182, 124.5, 182, 114, p.sage, 1.35, true),
    E(177.5, 120, 5.8, 3.6, p.sage, ink, 1.1),
    E(186.5, 118, 5.8, 3.6, p.sage, ink, 1.1),
    E(182, 113.5, 4.6, 3.0, p.sageSoft, ink, 1.0),
    // Little wooden rattle beside baby's right side
    G('translate(154, 152) rotate(-18)', [
      L(-5, 0, 4, 0, p.ochre, 1.6, true),
      C(6.5, 0, 3.0, p.coralSoft, ink, 1.0),
      C(-5.5, 0, 1.8, p.sageSoft, ink, 0.95),
    ]),
  ];
}

/**
 * Playing 0~4 age nursery wall decor (left wall, era-aware).
 */
export function buildPlayingNurseryWallNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const ink = p.ink;
  const isHanok = spec.year < 1956 || spec.roomTier === 'hanok_floor';
  const isFuture = spec.eraTier === 'future' || spec.roomTier === 'bio_sanctuary';
  return [
    G('translate(54, 92)', [
      R(3, 4, 88, 64, p.faceInk, 0.12, 3),
      R(0, 0, 88, 64, isHanok ? p.ochreSoft : p.cardSurface, isHanok ? p.windowFrame : isFuture ? p.sage : ink, 1.8, isFuture ? 8 : 3),
      ...(isHanok
        ? [
            // Traditional Korean bojagi patchwork quilt wall frame
            R(8, 8, 34, 24, p.coralSoft, ink, 1.0, 1, 0.78),
            R(42, 8, 38, 24, p.sageSoft, ink, 1.0, 1, 0.8),
            R(8, 32, 44, 24, p.cardSurface, ink, 1.0, 1, 0.85),
            R(52, 32, 28, 24, p.ochre, ink, 1.0, 1, 0.65),
            C(30, 44, 5.5, p.coral, 0.75),
          ]
        : isFuture
          ? [
              R(7, 7, 74, 50, p.skyBio, p.sage, 1.0, 5, 0.7),
              C(30, 28, 9, p.ochre, 0.85),
              E(30, 28, 16, 4.5, 'none', p.coral, 1.2),
              C(62, 22, 3.2, p.paperWhite, 0.85),
              C(56, 42, 4.5, p.sageSoft, p.sage, 1.0),
            ]
          : [
              // Storybook sun & fluffy pastel cloud picture
              R(6, 6, 76, 52, p.skyClear, p.inkSoft, 0.8, 2, { fillOpacity: 0.42, strokeOpacity: 0.35 }),
              C(26, 24, 9.5, p.ochre, ink, 1.15),
              P('M 38 43 C 43 33 60 33 66 43 C 73 43 73 51 64 51 L 40 51 Z', p.paperWhite, ink, 1.15, J),
              P('M 6 50 Q 28 40 48 49 Q 66 42 82 50 L 82 58 L 6 58 Z', p.sageSoft, 0.75),
            ]),
      ...(defsPrefix && !isHanok
        ? [R(0, 0, 88, 64, svgUrl(defsPrefix, 'glass-sheen'), 0.42, isFuture ? 8 : 3)]
        : []),
    ]),
  ];
}

/**
 * Playing 0~4 age nursery left-zone props: quilted playmat, arched era-themed swaying mobile,
 * 3D wooden stacking blocks, plush companion bear / traditional bedding, and wooden toy.
 */
export function buildPlayingNurseryPropsNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const ink = p.ink;
  const isHanok = spec.year < 1956 || spec.roomTier === 'hanok_floor';
  const isFuture = spec.eraTier === 'future' || spec.roomTier === 'bio_sanctuary';
  const mode = isHanok ? 'hanok' : isFuture ? 'future' : 'modern';
  const gsh = defsPrefix ? svgUrl(defsPrefix, 'ground-sh') : p.faceInk;
  const gshOp = defsPrefix ? undefined : 0.14;

  return [
    G('translate(44, 244)', [
      // Soft floor shadow & quilted nursery playmat
      E(84, 128, 84, 21, gsh, gshOp),
      E(84, 124, 78, 19, isFuture ? p.sageSoft : p.ochreSoft, isFuture ? p.sage : ink, 1.5, 0.86),
      E(84, 124, 64, 13.5, 'none', isFuture ? p.sage : p.inkSoft, 1.0, SD('4 4', 0.45)),
      // Arched wooden / bio play-gym arm holding swaying era-themed nursery mobile
      P(
        'M 14 114 C 14 44 38 14 82 14',
        'none',
        isFuture ? p.sage : p.windowFrame,
        3.2,
        CAP,
      ),
      E(14, 116, 12, 4, isFuture ? p.sageSoft : p.windowFrame, ink, 1.25),
      buildNurseryMobileCluster(82, 14, mode, 1.15, p),
      // 3D wooden stacking blocks with motifs
      ...build3dBlock(22, 92, 24, isFuture ? p.skyBio : p.coralSoft, 'star', p, 1.65),
      ...build3dBlock(50, 92, 24, p.sageSoft, 'circle', p, 1.65),
      ...build3dBlock(36, 68, 24, isFuture ? p.coralSoft : p.ochre, 'tri', p, 1.65),
      // Era-specific companion toy & bedding
      ...(isHanok
        ? [
            // Rolled traditional quilted hanok baby mat (누비 요 & 색동 베개)
            R(86, 102, 58, 22, p.coralSoft, ink, 1.5, 8),
            L(96, 102, 96, 124, p.ochreSoft, 2.2),
            L(106, 102, 106, 124, p.sageSoft, 2.2),
            E(142, 113, 7, 11, p.cardSurface, ink, 1.4),
            E(142, 113, 3.2, 5.2, p.coral, 0.72),
            R(94, 88, 34, 14, p.cardSurface, ink, 1.4, 6),
            L(104, 88, 104, 102, p.ochre, 1.3),
            L(118, 88, 118, 102, p.ochre, 1.3),
          ]
        : [
            // Sitting plush bear & folded soft baby blanket
            buildPlushBear(104, 118, 1.15, p),
            P(
              'M 122 114 Q 134 106 146 114 Q 156 108 164 114 L 160 124 Q 148 118 136 124 Q 126 118 118 124 Z',
              isFuture ? p.skyBio : p.cardSurface,
              isFuture ? p.sage : ink,
              1.45,
              J,
            ),
            // Cute rolling wooden pull-toy on front edge of playmat
            R(68, 118, 20, 10, p.slateSoft, ink, 1.25, 3),
            C(73, 129, 3.4, p.ochre, ink, 1.15),
            C(83, 129, 3.4, p.ochre, ink, 1.15),
            P('M 68 124 Q 60 126 56 123', 'none', p.coral, 1.0, CO(0.8)),
          ]),
    ]),
  ];
}
