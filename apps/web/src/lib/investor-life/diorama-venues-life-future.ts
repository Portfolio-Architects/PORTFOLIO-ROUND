import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgPoly as Y,
  svgRect as R,
  svgSO as SO,
  svgSD as SD,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import {
  buildFutureCeilingHalo,
  buildFutureCurvedBench,
  buildFutureGlassDome,
  buildFutureHoloOrb,
  buildFutureSmartGlassBezel,
  svgT as T,
  type SvgRectBox,
} from './diorama-venues-shared.js';

export function buildFutureCafeLeftNodes(isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    R(0, 64, 134, 74, p.cardSurface, p.sage, 1.7, 10),
    R(0, 64, 134, 12, p.sageSoft, p.sage, 1.3, 6),
    ...buildFutureGlassDome(14, 14, 50, 64, p, [
      R(24, 34, 30, 14, p.cardSurface, p.sage, 1.1, 4),
      C(39, 55, 4.5, isBio ? p.sage : p.coral),
    ]),
    R(78, 30, 44, 26, p.skyBio, p.sage, 1.4, 5, 0.68),
    L(86, 40, 114, 40, p.sage, 1.4),
    L(86, 48, 106, 48, p.coral, 1.4),
    L(100, 56, 100, 64, p.sage, 2.0),
  ];
}

export function buildFutureCafeRightNodes(isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    E(64, 50, 56, 12, p.cardSurface, p.sage, 1.7),
    P('M 52 62 Q 64 88 54 114 L 74 114 Q 64 88 76 62 Z', p.sageSoft, p.sage, 1.4),
    E(64, 114, 26, 5.5, p.cardSurface, p.sage, 1.4),
    ...buildFutureGlassDome(48, 14, 32, 48, p, [
      L(64, 46, 64, 26, p.sage, 1.8, true),
      E(58, 34, 5.5, 3, p.sage, p.ink, 0.9),
      isBio ? C(64, 24, 5, p.coralSoft, p.coral, 1.1) : E(70, 31, 5.5, 3, p.sage, p.ink, 0.9),
    ]),
    R(24, 38, 12, 10, p.cardSurface, p.sage, 1.3, 4),
  ];
}

export function buildFutureParkLampNodes(isNight: boolean, p: DioramaPalette): SvgNode[] {
  // Lamp head locked at local (134, 90) = world (160, 198) so night_study cone connects flush
  return [
    P('M 142 256 C 142 164 144 112 134 96', 'none', p.sage, 2.8, CAP),
    R(132, 254, 20, 6, p.cardSurface, p.sage, 1.4, 3),
    E(134, 90, 16, 6.5, p.lamp, p.sage, 1.6),
    ...(isNight ? [C(134, 90, 26, p.sage, 0.24)] : []),
  ];
}

export function buildFutureParkFitnessNodes(isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    P('M 24 174 L 24 58 C 24 28 138 28 138 58 L 138 174', 'none', p.sage, 3.2, CAP),
    L(34, 62, 128, 62, isBio ? p.coralSoft : p.skyBio, 2.2, true),
    ...buildFutureCurvedBench(32, 126, 98, 12, 174, p),
    R(62, 114, 38, 8, p.skyBio, p.sage, 1.3, 4, 0.8),
    C(81, 118, 2.5, p.coral),
  ];
}

export function buildFutureClinicWallNodes(winRect: SvgRectBox, isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    ...buildFutureCeilingHalo(360, 52, p),
    buildFutureSmartGlassBezel(winRect, p, 4),
    T(76, 102, [
      C(30, 30, 26, p.skyBio, p.sage, 1.8, 0.62),
      C(30, 30, 19, p.cardSurface, p.sage, 1.2),
      R(25.5, 18, 9, 24, isBio ? p.sage : p.coral, null, 2),
      R(18, 25.5, 24, 9, isBio ? p.sage : p.coral, null, 2),
    ]),
  ];
}

export function buildFutureClinicLeftNodes(isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    R(16, 74, 96, 66, p.cardSurface, p.sage, 1.7, 12),
    R(28, 86, 72, 12, p.sageSoft, p.sage, 1.1, 4),
    L(64, 58, 64, 74, p.sage, 2.4),
    R(14, 14, 100, 44, p.skyBio, p.sage, 1.6, 8, 0.66),
    Y('24,38 40,38 48,22 56,46 66,30 74,38 104,38', p.sage, 2.2, true, true),
    C(102, 22, 3, p.coral),
    R(118, 42, 12, 98, p.skyBio, p.sage, 1.4, 6, 0.7),
    R(121, 56, 6, 36, isBio ? p.sage : p.coralSoft, 0.85, 3),
  ];
}

export function buildFutureAirportSkyNodes(isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    P('M 132 230 Q 246 196 360 206 Q 478 190 588 230 Z', p.skylineFar, p.sage, 1.1, 0.48),
    P('M 176 230 C 176 188 242 188 242 230 Z', p.sageSoft, p.sage, 1.2),
    ...(isBio ? [P('M 498 230 C 498 184 568 184 568 230 Z', p.skyBio, p.sage, 1.2, 0.78)] : []),
    L(132, 214, 588, 214, p.sage, 1.6),
    P('M 218 202 Q 340 150 474 112', 'none', p.coral, 2.1, SD('7 5')),
    P('M 454 114 L 496 100 L 468 128 Z', p.paperWhite, p.ink, 1.4, J),
  ];
}

export function buildFutureAirportFrameNodes(winRect: SvgRectBox, p: DioramaPalette): SvgNode[] {
  return [
    ...buildFutureCeilingHalo(85, 28, p),
    ...buildFutureCeilingHalo(635, 28, p),
    buildFutureSmartGlassBezel(winRect, p, 5),
    P('M 250 60 Q 232 145 246 230', 'none', p.sage, 1.4, SO(0.55)),
    P('M 470 60 Q 488 145 474 230', 'none', p.sage, 1.4, SO(0.55)),
    R(30, 74, 90, 70, p.skyBio, p.sage, 1.6, 8, 0.72),
    ...[88, 104, 120, 134].map((ry, i) =>
      G('', [
        R(38, ry, 44, 6, p.sage, 0.88, 2),
        R(88, ry, 24, 6, i % 2 === 0 ? p.coral : p.ochre, 0.9, 2),
      ]),
    ),
  ];
}

export function buildFutureAirportLuggageNodes(isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    R(14, 44, 54, 62, p.cardSurface, p.sage, 1.8, 16),
    R(24, 56, 34, 16, p.skyBio, p.sage, 1.2, 6, 0.75),
    C(41, 64, 3, isBio ? p.sage : p.coral),
    E(26, 108, 6, 3.5, p.sage, p.ink, 1.1),
    E(56, 108, 6, 3.5, p.sage, p.ink, 1.1),
    R(76, 66, 44, 42, p.sageSoft, p.sage, 1.6, 12),
    L(88, 66, 108, 66, p.coral, 2.2, true),
  ];
}

export function buildFutureBanquetBackdropNodes(isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    ...[44, 636].flatMap((lx) => [
      R(lx, 54, 40, 292, p.skyBio, p.sage, 1.4, 16, 0.44),
      L(lx + 20, 76, lx + 20, 324, p.sage, 2.0, true, 0.68),
    ]),
    P('M 216 346 L 216 174 C 216 74 504 74 504 174 L 504 346', 'none', p.sage, 3.4, CAP),
    P('M 230 346 L 230 178 C 230 92 490 92 490 178 L 490 346', 'none', isBio ? p.coralSoft : p.ochre, 1.6, SD('8 6', 0.78)),
    ...[230, 282, 360, 438, 490].map((bx, i) =>
      C(bx, [142, 108, 94, 108, 142][i]!, i === 2 ? 9.5 : 7.5, i % 2 === 0 ? p.skyBio : p.coralSoft, p.sage, 1.3, 0.85),
    ),
    ...buildFutureCeilingHalo(360, 68, p),
    E(360, 31, 42, 4.5, 'none', isBio ? p.coralSoft : p.ochre, 1.3, SO(0.78)),
  ];
}

export function buildFutureBanquetPropsNodes(isBio: boolean, p: DioramaPalette): [SvgNode[], SvgNode[]] {
  return [
    [
      ...buildFutureCurvedBench(8, 56, 124, 14, 118, p),
      ...buildFutureGlassDome(42, 12, 56, 56, p, [
        C(70, 34, 10, isBio ? p.coralSoft : p.ochre, p.sage, 1.3),
        E(70, 34, 20, 5.5, 'none', p.coral, 1.2, SO(0.78)),
      ]),
    ],
    [
      R(32, 54, 46, 82, p.cardSurface, p.sage, 1.6, 12),
      R(44, 68, 22, 52, p.skyBio, p.sage, 1.1, 8, 0.52),
      ...buildFutureHoloOrb(55, 26, 17, p, isBio),
      C(48, 24, 5.5, p.coralSoft, p.coral, 1.0),
      C(62, 22, 5.5, p.sage, p.ink, 1.0),
    ],
  ];
}
