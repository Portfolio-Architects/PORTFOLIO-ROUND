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
  svgSD as SD,
  svgSO as SO,
  svgUrl,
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

export function buildFutureCafeLeftNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  return [
    R(0, 64, 134, 74, p.cardSurface, p.sage, 1.7, 10),
    ...(defsPrefix ? [R(0, 64, 134, 74, svgUrl(defsPrefix, 'char-shade'), 0.45, 10)] : []),
    R(0, 64, 134, 12, p.sageSoft, p.sage, 1.3, 6),
    ...buildFutureGlassDome(14, 14, 50, 64, p, [
      R(24, 34, 30, 14, p.cardSurface, p.sage, 1.1, 4),
      G({ 'data-il-amb-glow': 'true' }, [C(39, 55, 4.5, isBio ? p.sage : p.coral)]),
      ...(defsPrefix ? [P('M 16 64 L 16 34 C 16 16 62 16 62 34 L 62 64 Z', svgUrl(defsPrefix, 'glass-sheen'), 0.45)] : []),
    ]),
    G({ 'data-il-pose-motion': 'mug_steam' }, [
      P('M 39 12 Q 37 7 40 3', 'none', p.sage, 1.05, CAP),
    ]),
    ...(defsPrefix ? [G({ 'data-il-amb-glow': 'true' }, [E(100, 43, 28, 18, svgUrl(defsPrefix, 'screen-halo'), 0.45)])] : []),
    R(78, 30, 44, 26, p.skyBio, p.sage, 1.4, 5, 0.68),
    L(86, 40, 114, 40, p.sage, 1.4),
    L(86, 48, 106, 48, p.coral, 1.4),
    L(100, 56, 100, 64, p.sage, 2.0),
  ];
}

export function buildFutureCafeRightNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  return [
    E(64, 50, 56, 12, p.cardSurface, p.sage, 1.7),
    P('M 52 62 Q 64 88 54 114 L 74 114 Q 64 88 76 62 Z', p.sageSoft, p.sage, 1.4),
    E(64, 114, 26, 5.5, p.cardSurface, p.sage, 1.4),
    ...buildFutureGlassDome(48, 14, 32, 48, p, [
      L(64, 46, 64, 26, p.sage, 1.8, true),
      E(58, 34, 5.5, 3, p.sage, p.ink, 0.9),
      isBio ? C(64, 24, 5, p.coralSoft, p.coral, 1.1) : E(70, 31, 5.5, 3, p.sage, p.ink, 0.9),
      ...(defsPrefix ? [P('M 50 48 L 50 28 C 50 16 78 16 78 28 L 78 48 Z', svgUrl(defsPrefix, 'glass-sheen'), 0.42)] : []),
    ]),
    R(24, 38, 12, 10, p.cardSurface, p.sage, 1.3, 4),
    G({ 'data-il-pose-motion': 'mug_steam' }, [
      P('M 30 35 Q 29 30 31 27', 'none', p.sage, 1.0, CAP),
    ]),
  ];
}

/** Future AI (cool geodesic cyber-promenade) vs Future Bio (emerald sanctuary sky-garden) outdoor canopy & ground. */
export function buildFutureParkEnvironmentNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const ribCol = isBio ? p.sage : p.slate;
  const gridUrl = defsPrefix ? svgUrl(defsPrefix, 'future-grid') : undefined;
  const floorUrl = defsPrefix ? svgUrl(defsPrefix, 'floor-g') : isBio ? p.sageSoft : p.slateSoft;
  return [
    // Sweeping geodesic park canopy arch
    P('M 80 284 C 150 42 570 42 640 284', 'none', ribCol, 1.9, SD('10 6', 0.7)),
    P('M 140 284 C 195 92 525 92 580 284', 'none', ribCol, 1.2, SO(0.4)),
    ...(isBio
      ? [
          E(360, 94, 92, 10, p.skyBio, p.sage, 1.15, 0.44),
          G({ 'data-il-amb-mote': 'a' }, [C(256, 174, 2.2, p.coralSoft, 0.68), C(468, 162, 2.0, p.paperWhite, 0.62)]),
          G({ 'data-il-amb-mote': 'b' }, [C(392, 134, 1.8, p.ochre, 0.58), C(312, 212, 2.0, p.skyBio, 0.66)]),
        ]
      : [
          // 2027~2055 AI elevated sky-rail & sleek hovering transit pod behind park hills
          P('M -40 162 Q 360 132 760 164', 'none', p.slate, 1.5, SO(0.45)),
          G({ 'data-il-amb-cloud': 'fast' }, [R(416, 139, 26, 7, p.cardSurface, p.coral, 1.1, 3.5)]),
        ]),
    // Far parallax ridge + foreground terraced park hill
    P(
      'M -700 326 L -700 264 Q 210 232 420 262 Q 610 238 1420 268 L 1420 326 Z',
      isBio ? p.skyBio : p.slateSoft,
      ribCol,
      1.1,
      0.56,
    ),
    P(
      'M -700 346 L -700 284 Q 180 250 380 278 Q 560 252 1420 282 L 1420 346 Z',
      isBio ? p.sageSoft : p.slateSoft,
      ribCol,
      1.6,
    ),
    ...(isBio
      ? [
          C(258, 294, 3.2, p.coralSoft, p.coral, 0.8),
          C(318, 304, 2.8, p.ochreSoft, p.ochre, 0.8),
          C(448, 298, 3.2, p.coralSoft, p.coral, 0.8),
          C(496, 308, 2.6, p.paperWhite, p.sage, 0.8),
        ]
      : [L(-700, 314, 1420, 314, p.sage, 1.0, 0.25)]),
    // Smart illuminated jogging promenade floor
    R(-700, 346, 2120, 600, floorUrl),
    ...(gridUrl ? [R(-700, 346, 2120, 600, gridUrl, isBio ? 0.28 : 0.44)] : []),
    L(-700, 346, 1420, 346, p.sage, 2.2),
    L(-700, 386, 1420, 386, isBio ? p.sage : p.coral, 1.8, SD('14 10', 0.72)),
    L(-700, 436, 1420, 436, ribCol, 1.3, 0.5),
    ...(isBio
      ? [E(360, 408, 128, 18, p.skyBio, p.sage, 1.0, 0.36)]
      : [
          ...[160, 290, 430, 560].map((fx) =>
            L(fx, 346, fx < 360 ? fx - 44 : fx + 44, 480, p.slate, 1.0, 0.24),
          ),
        ]),
  ];
}

export function buildFutureParkLampNodes(
  isNight: boolean,
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  // Lamp head locked at local (134, 90) = world (160, 198) so night_study cone connects flush
  const accent = isBio ? p.sage : p.slate;
  return [
    P('M 142 256 C 142 164 144 112 134 96', 'none', accent, 2.8, CAP),
    P('M 140 242 C 140 170 142 124 135 104', 'none', p.paperWhite, 0.9, { strokeLinecap: 'round', strokeOpacity: 0.36 }),
    R(132, 254, 20, 6, p.cardSurface, p.sage, 1.4, 3),
    ...(defsPrefix && isNight
      ? [G({ 'data-il-amb-glow': 'true' }, [C(134, 90, 34, svgUrl(defsPrefix, 'screen-halo'), 0.78)])]
      : isNight
        ? [C(134, 90, 26, p.sage, 0.24)]
        : []),
    P('M 122 95 Q 134 103 146 95 Z', p.skyBio, p.sage, 1.0, 0.72),
    E(134, 90, 16, 6.5, p.lamp, p.sage, 1.6),
    ...(isBio ? [C(134, 83, 3.2, p.coralSoft, p.coral, 0.9)] : []),
  ];
}

export function buildFutureParkFitnessNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const shade = defsPrefix ? svgUrl(defsPrefix, 'char-shade') : undefined;
  const screenHalo = defsPrefix ? svgUrl(defsPrefix, 'screen-halo') : undefined;
  return [
    ...(screenHalo ? [G({ 'data-il-amb-glow': 'true' }, [E(81, 62, 54, 14, screenHalo, 0.45)])] : []),
    P('M 24 174 L 24 58 C 24 28 138 28 138 58 L 138 174', 'none', isBio ? p.sage : p.slate, 3.2, CAP),
    L(34, 62, 128, 62, isBio ? p.coralSoft : p.skyBio, 2.4, true),
    ...(isBio
      ? [
          // Organic vine accents along biophilic fitness arch
          E(20, 96, 6, 3, p.sage, p.ink, 0.8),
          E(28, 76, 5.5, 2.8, p.sage, p.ink, 0.8),
          C(138, 78, 3.8, p.coralSoft, p.coral, 0.9),
        ]
      : [
          // AI holographic rep-telemetry capsule at top of arch
          R(64, 32, 34, 12, p.slateSoft, p.sage, 1.2, 6, 0.82),
          G({ 'data-il-amb-twinkle': 'a' }, [L(72, 38, 90, 38, p.coral, 1.8, true)]),
        ]),
    ...buildFutureCurvedBench(32, 126, 98, 12, 174, p),
    ...(shade ? [R(32, 126, 98, 12, shade, 0.3, 6)] : []),
    R(62, 114, 38, 8, p.skyBio, p.sage, 1.3, 4, 0.82),
    G({ 'data-il-amb-twinkle': 'b' }, [C(81, 118, 2.6, isBio ? p.sage : p.coral)]),
  ];
}

export function buildFutureClinicWallNodes(
  winRect: SvgRectBox,
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const accent = isBio ? p.sage : p.slate;
  const screenHalo = defsPrefix ? svgUrl(defsPrefix, 'screen-halo') : undefined;
  return [
    ...(screenHalo ? [G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 72, 15, screenHalo, 0.65)])] : []),
    ...buildFutureCeilingHalo(360, 52, p, accent),
    buildFutureSmartGlassBezel(winRect, p, 4),
    P('M 226 90 L 226 80 L 238 80 M 494 90 L 494 80 L 482 80', 'none', accent, 1.25, CAP),
    T(76, 102, [
      ...(screenHalo ? [G({ 'data-il-amb-glow': 'true' }, [C(30, 30, 34, screenHalo, 0.5)])] : []),
      C(30, 30, 26, isBio ? p.skyBio : p.slateSoft, p.sage, 1.8, 0.7),
      C(30, 30, 19, p.cardSurface, p.sage, 1.2),
      R(25.5, 18, 9, 24, isBio ? p.sage : p.coral, null, 2),
      R(18, 25.5, 24, 9, isBio ? p.sage : p.coral, null, 2),
      ...(isBio ? [C(30, 30, 3.2, p.coralSoft)] : []),
    ]),
  ];
}

export function buildFutureClinicLeftNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const shade = defsPrefix ? svgUrl(defsPrefix, 'char-shade') : undefined;
  const screenHalo = defsPrefix ? svgUrl(defsPrefix, 'screen-halo') : undefined;
  const glassSheen = defsPrefix ? svgUrl(defsPrefix, 'glass-sheen') : undefined;
  return [
    R(16, 74, 96, 70, p.cardSurface, p.sage, 1.7, 12),
    ...(shade ? [R(16, 74, 96, 70, shade, 0.35, 12)] : []),
    E(34, 147, 8, 3, p.sage, p.ink, 1.0),
    E(94, 147, 8, 3, p.sage, p.ink, 1.0),
    R(28, 86, 72, 12, isBio ? p.sageSoft : p.slateSoft, p.sage, 1.1, 4),
    L(64, 58, 64, 74, p.sage, 2.4),
    ...(screenHalo ? [G({ 'data-il-amb-glow': 'true' }, [E(64, 36, 56, 28, screenHalo, 0.56)])] : []),
    R(14, 14, 100, 44, isBio ? p.skyBio : p.slateSoft, p.sage, 1.6, 8, 0.74),
    Y('24,38 40,38 48,22 56,46 66,30 74,38 104,38', p.sage, 2.2, true, true),
    G({ 'data-il-amb-twinkle': 'a' }, [C(102, 22, 3.2, p.coral)]),
    ...(glassSheen ? [R(14, 14, 100, 44, glassSheen, 0.36, 8)] : []),
    // Vertical nutrient / nanobot infusion column
    R(118, 42, 12, 106, p.skyBio, p.sage, 1.4, 6, 0.72),
    L(112, 148, 136, 148, p.sage, 2.0, true),
    R(121, 56, 6, 36, isBio ? p.sage : p.coralSoft, 0.85, 3),
    ...(isBio ? [G({ 'data-il-amb-mote': 'a' }, [C(124, 74, 1.5, p.paperWhite, 0.8)])] : []),
  ];
}

export function buildFutureClinicRightNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const screenHalo = defsPrefix ? svgUrl(defsPrefix, 'screen-halo') : undefined;
  const glassSheen = defsPrefix ? svgUrl(defsPrefix, 'glass-sheen') : undefined;
  return [
    ...(screenHalo ? [G({ 'data-il-amb-glow': 'true' }, [E(66, 92, 54, 64, screenHalo, 0.54)])] : []),
    P('M 14 162 L 14 54 C 14 16 118 16 118 54 L 118 162 Z', isBio ? p.skyBio : p.slateSoft, p.sage, 2.0, 0.56),
    R(28, 112, 76, 18, p.cardSurface, p.sage, 1.5, 6),
    G({ 'data-il-amb-glow': 'true' }, [
      C(66, 68, 22, 'none', p.sage, 1.6, SD('5 4')),
      ...(isBio
        ? [
            E(66, 68, 32, 10, 'none', p.coralSoft, 1.35, SO(0.85)),
            C(66, 68, 8, p.sage, 0.36),
          ]
        : [
            L(30, 68, 102, 68, p.coral, 1.6, true, 0.78),
            C(66, 68, 5, p.coralSoft, p.coral, 1.1),
          ]),
    ]),
    ...(isBio ? [G({ 'data-il-amb-mote': 'b' }, [C(42, 54, 2.0, p.coralSoft, 0.76), C(88, 84, 1.8, p.paperWhite, 0.7)])] : []),
    ...(glassSheen ? [P('M 16 162 L 16 54 C 16 20 116 20 116 54 L 116 162 Z', glassSheen, 0.34)] : []),
    L(8, 162, 124, 162, p.sage, 2.2, true),
  ];
}

export function buildFutureAirportSkyNodes(isBio: boolean, p: DioramaPalette): SvgNode[] {
  return [
    ...(isBio
      ? [P('M 140 94 Q 360 44 580 96', 'none', p.sage, 1.25, SO(0.45))]
      : [P('M 150 98 Q 360 60 570 100', 'none', p.slate, 1.15, SD('5 6', 0.45))]),
    P('M 132 230 Q 246 196 360 206 Q 478 190 588 230 Z', p.skylineFar, p.sage, 1.1, 0.48),
    ...(isBio
      ? [
          P('M 176 230 C 176 184 246 184 246 230 Z', p.sageSoft, p.sage, 1.3),
          P('M 494 230 C 494 180 568 180 568 230 Z', p.skyBio, p.sage, 1.3, 0.82),
          L(531, 194, 531, 230, p.sage, 1.0, 0.5),
        ]
      : [
          P('M 176 230 C 176 188 242 188 242 230 Z', p.slateSoft, p.sage, 1.2),
          P('M 294 230 L 302 152 L 314 152 L 322 230 Z', p.slateSoft, p.sage, 1.3),
          R(290, 146, 36, 9, p.skyBio, p.sage, 1.2, 4),
        ]),
    L(132, 214, 588, 214, p.sage, 1.6),
    G({ 'data-il-amb-twinkle': 'a' }, [
      C(196, 214, 2.2, p.coral),
      C(360, 214, 2.2, p.ochre),
      C(524, 214, 2.2, p.coral),
    ]),
    P('M 218 202 Q 340 150 474 112', 'none', p.coral, 2.1, SD('7 5')),
    ...(isBio
      ? [P('M 450 116 Q 474 96 498 102 Q 478 118 466 130 Z', p.paperWhite, p.sage, 1.35, J)]
      : [P('M 454 114 L 496 100 L 468 128 Z', p.paperWhite, p.ink, 1.4, J)]),
  ];
}

export function buildFutureAirportFrameNodes(
  winRect: SvgRectBox,
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const accent = isBio ? p.sage : p.slate;
  const screenHalo = defsPrefix ? svgUrl(defsPrefix, 'screen-halo') : undefined;
  const glassSheen = defsPrefix ? svgUrl(defsPrefix, 'glass-sheen') : undefined;
  return [
    ...(screenHalo
      ? [
          G({ 'data-il-amb-glow': 'true' }, [
            E(85, 32, 42, 12, screenHalo, 0.64),
            E(635, 32, 42, 12, screenHalo, 0.64),
            E(75, 109, 54, 42, screenHalo, 0.44),
          ]),
        ]
      : []),
    ...buildFutureCeilingHalo(85, 28, p, accent),
    ...buildFutureCeilingHalo(635, 28, p, accent),
    buildFutureSmartGlassBezel(winRect, p, 5),
    P('M 250 60 Q 232 145 246 230', 'none', accent, 1.4, SO(0.55)),
    P('M 470 60 Q 488 145 474 230', 'none', accent, 1.4, SO(0.55)),
    R(30, 74, 90, 70, isBio ? p.skyBio : p.slateSoft, p.sage, 1.6, 8, 0.74),
    ...[88, 104, 120, 134].map((ry, i) =>
      G('', [
        R(38, ry, 44, 6, p.sage, 0.88, 2),
        i % 2 === 0
          ? G({ 'data-il-amb-twinkle': i === 0 ? 'a' : 'b' }, [R(88, ry, 24, 6, p.coral, 0.9, 2)])
          : R(88, ry, 24, 6, p.ochre, 0.9, 2),
      ]),
    ),
    ...(glassSheen ? [R(30, 74, 90, 70, glassSheen, 0.34, 8)] : []),
    // Right upper wall compact holographic gate indicator
    T(604, 78, [
      R(0, 0, 84, 52, isBio ? p.skyBio : p.slateSoft, p.sage, 1.5, 8, 0.72),
      C(26, 26, 13, 'none', isBio ? p.sage : p.coral, 1.4, SD('5 3')),
      L(46, 20, 72, 20, p.sage, 1.8, true),
      L(46, 32, 66, 32, p.coral, 1.5, true),
      ...(glassSheen ? [R(0, 0, 84, 52, glassSheen, 0.32, 8)] : []),
    ]),
  ];
}

export function buildFutureAirportLuggageNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const shade = defsPrefix ? svgUrl(defsPrefix, 'char-shade') : undefined;
  const glassSheen = defsPrefix ? svgUrl(defsPrefix, 'glass-sheen') : undefined;
  return [
    R(14, 44, 54, 62, p.cardSurface, p.sage, 1.8, 16),
    ...(shade ? [R(14, 44, 54, 62, shade, 0.35, 16)] : []),
    R(24, 56, 34, 16, isBio ? p.skyBio : p.slateSoft, p.sage, 1.2, 6, 0.78),
    G({ 'data-il-amb-glow': 'true' }, [C(41, 64, 3.2, isBio ? p.sage : p.coral)]),
    ...(glassSheen ? [R(24, 56, 34, 16, glassSheen, 0.38, 6)] : []),
    E(26, 108, 6, 3.5, p.sage, p.ink, 1.1),
    E(56, 108, 6, 3.5, p.sage, p.ink, 1.1),
    R(76, 66, 44, 42, isBio ? p.sageSoft : p.slateSoft, p.sage, 1.6, 12),
    ...(shade ? [R(76, 66, 44, 42, shade, 0.32, 12)] : []),
    L(88, 66, 108, 66, p.coral, 2.2, true),
  ];
}

export function buildFutureBanquetBackdropNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const accent = isBio ? p.sage : p.slate;
  const screenHalo = defsPrefix ? svgUrl(defsPrefix, 'screen-halo') : undefined;
  const glassSheen = defsPrefix ? svgUrl(defsPrefix, 'glass-sheen') : undefined;
  return [
    ...(screenHalo
      ? [
          G({ 'data-il-amb-glow': 'true' }, [
            E(360, 34, 88, 16, screenHalo, 0.68),
            E(64, 200, 36, 130, screenHalo, 0.38),
            E(656, 200, 36, 130, screenHalo, 0.38),
          ]),
        ]
      : []),
    ...[44, 636].flatMap((lx) => [
      R(lx, 54, 40, 292, isBio ? p.skyBio : p.slateSoft, p.sage, 1.4, 16, 0.52),
      L(lx + 20, 76, lx + 20, 324, p.sage, 2.0, true, 0.68),
      ...(glassSheen ? [R(lx, 54, 40, 292, glassSheen, 0.24, 16)] : []),
      ...(isBio
        ? [
            P(`M ${lx + 20} 324 Q ${lx + 6} 252 ${lx + 20} 196 Q ${lx + 34} 140 ${lx + 20} 82`, 'none', p.sage, 1.6, CAP),
            E(lx + 11, 152, 7, 3.4, p.sage, p.ink, 0.75),
            E(lx + 29, 214, 7, 3.4, p.sage, p.ink, 0.75),
            C(lx + 20, 96, 4.2, p.coralSoft, p.coral, 0.9),
          ]
        : [
            L(lx + 8, 118, lx + 32, 118, p.coral, 1.5, true, 0.78),
            L(lx + 8, 174, lx + 32, 174, p.slate, 1.4, true, 0.7),
            L(lx + 8, 232, lx + 32, 232, p.ochre, 1.5, true, 0.78),
            P(`M ${lx + 20} 138 L ${lx + 27} 146 L ${lx + 20} 154 L ${lx + 13} 146 Z`, p.skyBio, p.sage, 1.1, J),
          ]),
    ]),
    P('M 216 346 L 216 174 C 216 74 504 74 504 174 L 504 346', 'none', p.sage, 3.4, CAP),
    P('M 230 346 L 230 178 C 230 92 490 92 490 178 L 490 346', 'none', isBio ? p.coralSoft : p.ochre, 1.6, SD('8 6', 0.78)),
    ...[230, 282, 360, 438, 490].map((bx, i) => {
      const by = [142, 108, 94, 108, 142][i]!;
      const r = i === 2 ? 9.5 : 7.5;
      return G({ 'data-il-amb-twinkle': i % 2 === 0 ? 'a' : 'b' }, isBio
        ? [
            E(bx - 7, by + 3, 6, 3, p.sageSoft, p.sage, 0.9),
            E(bx + 7, by + 3, 6, 3, p.sageSoft, p.sage, 0.9),
            C(bx, by, r, i % 2 === 0 ? p.coralSoft : p.skyBio, p.sage, 1.3, 0.9),
            C(bx, by, 3, p.ochre),
          ]
        : [
            P(`M ${bx} ${by - r} L ${bx + r} ${by} L ${bx} ${by + r} L ${bx - r} ${by} Z`, i % 2 === 0 ? p.skyBio : p.slateSoft, i === 2 ? p.coral : p.sage, 1.35, J),
            C(bx, by, 2.6, p.ochre),
          ]);
    }),
    ...(isBio
      ? [G({ 'data-il-amb-mote': 'a' }, [C(272, 180, 2.2, p.coralSoft, 0.7), C(448, 174, 2.0, p.ochre, 0.65)])]
      : []),
    ...buildFutureCeilingHalo(360, 68, p, accent),
    E(360, 31, 42, 4.5, 'none', isBio ? p.coralSoft : p.ochre, 1.3, SO(0.78)),
  ];
}

export function buildFutureBanquetPropsNodes(
  isBio: boolean,
  p: DioramaPalette,
  defsPrefix?: string,
): [SvgNode[], SvgNode[]] {
  const shade = defsPrefix ? svgUrl(defsPrefix, 'char-shade') : undefined;
  const screenHalo = defsPrefix ? svgUrl(defsPrefix, 'screen-halo') : undefined;
  const glassSheen = defsPrefix ? svgUrl(defsPrefix, 'glass-sheen') : undefined;
  return [
    [
      ...buildFutureCurvedBench(8, 56, 124, 14, 118, p),
      ...(shade ? [R(8, 56, 124, 14, shade, 0.3, 7)] : []),
      ...(screenHalo ? [G({ 'data-il-amb-glow': 'true' }, [C(70, 34, 28, screenHalo, 0.54)])] : []),
      ...buildFutureGlassDome(42, 12, 56, 56, p, [
        ...(isBio
          ? [
              // Bioluminescent lotus blossom centerpiece
              E(59, 44, 9, 4.2, p.sageSoft, p.sage, 1.0),
              E(81, 44, 9, 4.2, p.sageSoft, p.sage, 1.0),
              P('M 58 42 Q 62 24 70 22 Q 78 24 82 42 Z', p.coralSoft, p.coral, 1.2, J),
              P('M 52 44 Q 58 32 68 38 Z M 88 44 Q 82 32 72 38 Z', p.paperWhite, p.coral, 1.0, 0.78),
              C(70, 34, 3.6, p.ochre),
            ]
          : [
              // Geometric holographic crystal prism centerpiece
              P('M 70 19 L 84 35 L 70 49 L 56 35 Z', p.slateSoft, p.sage, 1.35, J),
              L(70, 19, 70, 49, p.coral, 1.1, 0.75),
              E(70, 35, 20, 5.5, 'none', p.coral, 1.2, SO(0.78)),
            ]),
        ...(glassSheen ? [P('M 44 56 L 44 34 C 44 16 96 16 96 34 L 96 56 Z', glassSheen, 0.38)] : []),
      ]),
    ],
    [
      R(32, 54, 46, 82, p.cardSurface, p.sage, 1.6, 12),
      ...(shade ? [R(32, 54, 46, 82, shade, 0.38, 12)] : []),
      R(44, 68, 22, 52, isBio ? p.skyBio : p.slateSoft, p.sage, 1.1, 8, 0.6),
      ...(screenHalo ? [G({ 'data-il-amb-glow': 'true' }, [C(55, 26, 26, screenHalo, 0.58)])] : []),
      ...buildFutureHoloOrb(55, 26, 17, p, isBio),
      G({ 'data-il-amb-twinkle': 'a' }, [C(48, 24, 5.5, p.coralSoft, p.coral, 1.0)]),
      G({ 'data-il-amb-twinkle': 'b' }, [C(62, 22, 5.5, p.sage, p.ink, 1.0)]),
    ],
  ];
}
