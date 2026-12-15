import { isKoreanWarYear, type DioramaSceneSpec } from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgEll as E,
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
  buildFutureCafeLeftNodes,
  buildFutureCafeRightNodes,
  buildFutureClinicLeftNodes,
  buildFutureClinicWallNodes,
  buildFutureParkFitnessNodes,
  buildFutureParkLampNodes,
} from './diorama-venues-life-future.js';
import {
  buildClippedWindow,
  buildEraSkylineSilhouette,
  buildFluorescentTubeNodes,
  buildFutureCeilingHalo,
  buildFutureSmartGlassBezel,
  buildHistoricBottleCabinet,
  buildHistoricWindowDecor,
  buildModernCeilingLightNodes,
  buildRusticWoodDesk,
  buildScreenDeviceNodes,
  buildSkyAtmosphereNodes,
  buildVenueShellNodes,
  buildWoodBox,
  resolveEffectiveSky,
  svgT as T,
} from './diorama-venues-shared.js';
import { buildAirportVenue, buildBanquetVenue } from './diorama-venues-social.js';

export type LifeVenueLocation = 'cafe_street' | 'park_gym' | 'clinic' | 'airport' | 'banquet';

function buildCafeStreetVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isDabang = era === 'historic' && spec.year >= 1966;
  const isPreRadio = spec.year < 1927;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(spec, p, p.coralSoft, era === 'modern' ? 'tiles' : 'planks', 280);

  const awningStripes: SvgNode[] =
    era === 'modern'
      ? [0, 1, 2, 3, 4, 5, 6].map((i) =>
          R(184 + i * 50.3, 66, 50.3, 26, i % 2 === 0 ? p.coralSoft : p.cardSurface, ink, 1.0, undefined, 0.86),
        )
      : [];
  const isBio = spec.year >= 2056;
  const winRect = { x: 184, y: 66, w: 352, h: 168, rx: era === 'historic' ? (isDabang ? 3 : 1) : 20 };
  const pendantPair = (cordY: number, cy: number, r: number, glowY: number, grx: number, gry: number, rim: string) =>
    [274, 446].flatMap((px) => [
      L(px, -420, px, cordY, ink, 1.5),
      C(px, cy, r, p.lamp, rim, 1.5),
      E(px, glowY, grx, gry, p.ochre, 0.2),
    ]);
  const historicTeapot = [
    P('M 76 64 L 80 42 L 104 42 L 108 64 Z', p.slateSoft, ink, 1.5, J),
    P('M 84 42 C 84 32 100 32 100 42', 'none', ink, 1.5, CAP),
    P('M 106 49 L 118 42', 'none', ink, 2.0, CAP),
  ];
  nodes.push(
    ...buildClippedWindow(winRect, spec, p, clipId, awningStripes),
    ...(era === 'historic'
      ? [
          ...buildHistoricWindowDecor(winRect, spec, p, 4, [[272, 1.5], [360, 2.4], [448, 1.5]], [124, 180], isDabang ? [] : [[274, 34], [446, 34]]),
          ...(isDabang ? pendantPair(34, 44, 9.5, 49, 20, 5.5, p.windowFrame) : []),
        ]
      : era === 'future'
        ? [buildFutureSmartGlassBezel(winRect, p, 6), ...[274, 446].flatMap((px) => buildFutureCeilingHalo(px, 20, p))]
        : pendantPair(36, 48, 11.5, 53, 22, 6, ink)),
    T(24, 252, [
      ...(era === 'historic'
        ? [
            ...buildWoodBox(0, 64, 134, 74, p, 0.5),
            L(0, 76, 134, 76, ink, 1.5),
            ...(isPreRadio
              ? [
                  E(24, 52, 12, 12, p.windowFrame, ink, 1.4),
                  R(19, 38, 10, 4, p.ochreSoft, ink, 1.1, 1),
                  E(48, 54, 10, 10, p.ochreSoft, ink, 1.3),
                  R(44, 42, 8, 4, p.windowFrame, ink, 1.0, 1),
                  ...historicTeapot,
                ]
              : isDabang
                ? [
                    R(10, 32, 16, 18, p.coralSoft, ink, 1.1, 1),
                    C(27, 41, 7.5, p.faceInk, ink, 1.0),
                    R(10, 50, 54, 14, p.windowFrame, ink, 1.4, 2),
                    E(32, 49, 14, 4.2, p.faceInk, ink, 1.2),
                    C(32, 49, 2.2, p.coral),
                    L(52, 45, 44, 49, p.ochre, 1.5, true),
                    C(86, 52, 11, p.cardSurface, ink, 1.4),
                    R(81, 34, 10, 9, p.ochreSoft, ink, 1.2, 2),
                    R(106, 48, 14, 16, p.coralSoft, ink, 1.3, 2),
                  ]
                : [
                    R(12, 42, 46, 22, p.windowFrame, ink, 1.5, 1),
                    R(18, 47, 20, 12, p.ochreSoft, ink, 1.0, 1, 0.72),
                    C(47, 53, 3.2, p.ochre, ink, 1.0),
                    ...historicTeapot,
                  ]),
          ]
        : era === 'future'
          ? buildFutureCafeLeftNodes(isBio, p)
          : [
              R(0, 64, 134, 74, p.ochreSoft, ink, 1.8, 3),
              L(0, 76, 134, 76, ink, 1.5),
              R(12, 24, 54, 40, p.slateSoft, ink, 1.7, 3),
              R(19, 32, 40, 14, p.cardSurface, ink, 1.2, 1.5),
              R(26, 52, 12, 12, p.cardSurface, ink, 1.2, 1.5),
              R(44, 52, 12, 12, p.coralSoft, ink, 1.2, 1.5),
              R(76, 48, 16, 16, p.cardSurface, ink, 1.3, 2),
              R(96, 48, 16, 16, p.sageSoft, ink, 1.3, 2),
              R(86, 34, 16, 14, p.ochreSoft, ink, 1.3, 2),
            ]),
    ]),
    T(566, 276, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(108, 48, 56, p, 10),
            ...(isDabang
              ? [
                  R(22, 36, 14, 12, p.cardSurface, ink, 1.3, 2),
                  E(54, 41, 10, 7, p.ochreSoft, ink, 1.3),
                  R(74, 36, 14, 12, p.coralSoft, ink, 1.3, 2),
                ]
              : [
                  E(48, 38, 13, 10, p.windowFrame, ink, 1.4),
                  P('M 61 36 L 68 31', 'none', ink, 1.5, CAP),
                  R(74, 38, 12, 10, p.ochreSoft, ink, 1.3, 1.5),
                  R(22, 39, 11, 9, p.ochreSoft, ink, 1.3, 1.5),
                ]),
          ]
        : era === 'future'
          ? buildFutureCafeRightNodes(isBio, p)
          : [
              E(64, 48, 56, 13, p.cardSurface, ink, 1.8),
              R(58, 61, 12, 54, p.wallAlt, ink, 1.6),
              E(64, 115, 28, 6.5, p.wallAlt, ink, 1.5),
              R(56, 28, 16, 20, p.coralSoft, ink, 1.4, 3),
              L(64, 28, 64, 12, p.sage, 2.0, true),
              C(64, 10, 6, p.coral, ink, 1.1),
              C(56, 14, 4.5, p.ochre, ink, 1.0),
              R(26, 36, 12, 11, p.cardSurface, ink, 1.3, 1.5),
              ...(spec.year >= 2010 ? buildScreenDeviceNodes(80, 27, 25, 16, p, 3, 45, 3, 2.0) : []),
            ]),
    ]),
  );

  return nodes;
}

function buildParkGymVenue(spec: DioramaSceneSpec, p: DioramaPalette, _clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const isBio = spec.year >= 2056;
  const ink = p.ink;
  const { isNight } = resolveEffectiveSky(spec, p);
  return [
    ...buildSkyAtmosphereNodes(
      { x: 0, y: 0, w: 720, h: 284 },
      spec,
      p,
      { fillRect: { x: -700, y: -420, w: 2120, h: 766 } },
    ),
    ...buildEraSkylineSilhouette({ x: 80, y: 80, w: 560, h: 204 }, era, isNight, p, spec.year),
    ...(era === 'future'
      ? [
          P('M 80 284 C 150 42 570 42 640 284', 'none', p.sage, 1.8, SD('10 6', 0.65)),
          P('M 140 284 C 195 92 525 92 580 284', 'none', p.sage, 1.1, SO(0.35)),
          ...(isBio ? [E(360, 94, 86, 9, p.skyBio, p.sage, 1.0, 0.36)] : []),
        ]
      : era === 'historic' && !isWar
        ? [
            L(200, 152, 200, 272, p.windowFrame, 2.0, true),
            P('M 200 156 L 226 164 L 200 174 Z', p.coralSoft, ink, 1.1, J),
          ]
        : []),
    P(
      'M -700 346 L -700 284 Q 180 250 380 278 Q 560 252 1420 282 L 1420 346 Z',
      isWar ? p.floorLine : p.sageSoft,
      isWar ? p.inkSoft : p.sage,
      1.6,
    ),
    R(-700, 346, 2120, 600, era === 'historic' || era === 'future' ? p.floor : p.ochreSoft),
    L(-700, 346, 1420, 346, ink, 2.2),
    ...(era === 'historic'
      ? [
          L(-700, 386, 1420, 386, p.windowFrame, 1.1, 0.34),
          L(-700, 434, 1420, 434, p.windowFrame, 1.1, 0.28),
        ]
      : [
          L(-700, 386, 1420, 386, era === 'future' ? p.sage : p.paperWhite, 1.8, SD('14 10', era === 'future' ? 0.7 : 0.55)),
          L(-700, 436, 1420, 436, p.floorLine, 1.4, 0.6),
        ]),
    T(26, 108, [
      R(54, 128, 22, 134, p.windowFrame, ink, 1.9, 4),
      C(65, 96, 54, isWar ? p.inkSoft : p.sage, ink, 1.9, isWar ? 0.68 : undefined),
      C(32, 118, 34, isWar ? p.floorLine : p.sageSoft, ink, 1.6),
      C(98, 114, 36, isWar ? p.inkSoft : p.sage, ink, 1.7, isWar ? 0.68 : undefined),
      ...(era === 'future' && isBio
        ? [C(50, 84, 4.2, p.coralSoft, 0.78), C(82, 98, 3.6, p.skyBio, 0.82)]
        : []),
      ...(era === 'historic'
        ? [
            R(131, 68, 7, 192, p.windowFrame, ink, 1.5, 1),
            L(112, 86, 156, 86, p.windowFrame, 3.0, true),
            C(118, 82, 2.4, p.paperWhite, ink, 1.0),
            C(150, 82, 2.4, p.paperWhite, ink, 1.0),
            P('M 118 82 Q 86 96 42 84', 'none', p.inkSoft, 1.0, SO(0.55)),
          ]
        : era === 'future'
          ? buildFutureParkLampNodes(isNight, p)
          : [
              L(134, 98, 134, 260, ink, 2.6, true),
              L(120, 260, 148, 260, ink, 2.4, true),
              C(134, 90, 12, p.lamp, ink, 1.6),
              ...(isNight ? [C(134, 90, 26, p.ochre, 0.22)] : []),
            ]),
    ]),
    T(544, 186, [
      ...(era === 'future'
        ? buildFutureParkFitnessNodes(isBio, p)
        : (() => {
            const isH = era === 'historic';
            const postCol = isH ? p.windowFrame : ink;
            const slatFill = isH ? p.windowFrame : p.ochreSoft;
            return [
              L(24, 34, 24, 174, postCol, 3.0, true),
              L(138, 34, 138, 174, postCol, 3.0, true),
              L(20, 42, 142, 42, isH ? p.inkSoft : p.coral, 4.2, true),
              R(32, 122, 98, 14, slatFill, ink, 1.6, 1, isH ? 0.55 : undefined),
              R(32, 142, 98, 10, slatFill, ink, 1.6, 1, isH ? 0.48 : undefined),
              L(42, 152, 42, 178, ink, 2.2),
              L(120, 152, 120, 178, ink, 2.2),
              ...(isH
                ? [
                    E(80, 114, 16, 8, p.ochreSoft, ink, 1.3),
                    P('M 74 107 L 80 101 L 86 107', 'none', ink, 1.2, CAP),
                  ]
                : [
                    L(62, 114, 98, 114, ink, 2.4, true),
                    R(56, 108, 7, 12, p.slate, ink, 1.2, 1.5),
                    R(97, 108, 7, 12, p.slate, ink, 1.2, 1.5),
                  ]),
            ];
          })()),
    ]),
  ];
}

function buildClinicVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(spec, p, p.sage, era === 'historic' ? 'planks' : 'clean', 272, p.sageSoft);

  const winRect = { x: 214, y: 72, w: 292, h: 148, rx: era === 'future' ? 18 : era === 'historic' ? 1 : 4 };
  const isIndustrialClinic = era === 'historic' && spec.year >= 1966;
  const isBio = spec.year >= 2056;
  nodes.push(
    ...buildClippedWindow(winRect, spec, p, clipId),
    ...(era === 'historic'
      ? [
          ...buildHistoricWindowDecor(winRect, spec, p, 2, [360], [146], isIndustrialClinic ? [] : [360]),
          ...(isIndustrialClinic ? buildFluorescentTubeNodes(304, 112, p) : []),
          T(76, 102, [
            R(4, 4, 52, 52, p.ochreSoft, p.windowFrame, 2.2, 2),
            R(25, 14, 10, 32, p.coral, null, 1),
            R(14, 25, 32, 10, p.coral, null, 1),
          ]),
        ]
      : era === 'future'
        ? buildFutureClinicWallNodes(winRect, isBio, p)
        : [
            ...buildModernCeilingLightNodes(spec.year, p),
            L(216, 108, 504, 108, p.paperWhite, 1.1, 0.3),
            L(216, 144, 504, 144, p.paperWhite, 1.1, 0.26),
            T(76, 102, [
              C(30, 30, 26, p.cardSurface, p.sage, 1.8),
              R(25, 16, 10, 28, p.coral, null, 1.5),
              R(16, 25, 28, 10, p.coral, null, 1.5),
            ]),
          ]),
    T(34, 240, [
      ...(era === 'historic'
        ? buildHistoricBottleCabinet(
            10, 16, 118, 134,
            [62, 106],
            [
              [24, 32, 18, 26, p.ochreSoft],
              [52, 36, 18, 22, p.sageSoft],
              [84, 30, 22, 28, p.coralSoft],
            ],
            p,
          )
        : era === 'future'
          ? buildFutureClinicLeftNodes(isBio, p)
          : [
              R(14, 62, 102, 78, p.cardSurface, ink, 1.7, 4),
              L(26, 86, 104, 86, p.floorLine, 1.3),
              L(26, 112, 104, 112, p.floorLine, 1.3),
              C(28, 145, 5, ink),
              C(102, 145, 5, ink),
              ...(spec.year < 2005
                ? [R(20, 14, 90, 48, p.wallAlt, ink, 1.75, 4), R(27, 21, 76, 34, p.faceInk, ink, 1.2, 2)]
                : [R(22, 18, 86, 44, p.faceInk, ink, 1.7, 4)]),
              C(96, 27, 2.6, p.coral),
              Y('32,42 46,42 54,28 62,49 70,36 78,42 96,42', p.coral, 2.1, true, true),
              L(122, 8, 122, 148, ink, 2.0, true),
              L(110, 148, 134, 148, ink, 2.2, true),
              R(114, 22, 16, 26, p.skyClear, ink, 1.3, 4),
            ]),
    ]),
    T(546, 224, [
      ...(era === 'future'
        ? [
            P('M 14 162 L 14 54 C 14 16 118 16 118 54 L 118 162 Z', p.skyBio, p.sage, 2.0, 0.52),
            R(28, 112, 76, 18, p.cardSurface, p.sage, 1.5, 6),
            C(66, 68, 22, 'none', p.sage, 1.6, SD('5 4')),
            ...(isBio ? [E(66, 68, 32, 10, 'none', p.coralSoft, 1.3, SO(0.85)), C(66, 68, 8, p.sage, 0.34)] : []),
          ]
        : era === 'historic'
          ? [
              L(8, 84, 8, 162, ink, 2.4, true),
              L(122, 92, 122, 162, ink, 2.4, true),
              R(8, 106, 114, 20, p.ochreSoft, ink, 1.6, 2),
              R(44, 106, 78, 20, p.inkSoft, ink, 1.4, 2, 0.45),
              R(12, 94, 28, 12, p.cardSurface, ink, 1.3, 3),
              R(16, 140, 34, 22, p.windowFrame, ink, 1.3, 1, 0.45),
              E(33, 136, 13, 4.5, p.cardSurface, ink, 1.2),
            ]
          : [
              L(96, -182, 96, 0, ink, 1.5),
              L(138, -182, 138, 0, ink, 1.5),
              L(88, 0, 146, 0, ink, 2.4, true),
              R(92, 0, 50, 152, p.sageSoft, ink, 1.4, 2, 0.72),
              L(108, 0, 108, 152, p.sage, 1.0, 0.45),
              L(124, 0, 124, 152, p.sage, 1.0, 0.45),
              R(4, 106, 124, 22, p.cardSurface, ink, 1.8, 4),
              R(8, 92, 34, 14, p.skyClear, ink, 1.4, 4),
              R(12, 128, 10, 34, p.wallAlt, ink, 1.6),
              R(106, 128, 10, 34, p.wallAlt, ink, 1.6),
            ]),
    ]),
  );

  return nodes;
}

export function buildLifeVenueNodes(
  location: LifeVenueLocation,
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  clipId: string,
): SvgNode[] {
  switch (location) {
    case 'cafe_street':
      return buildCafeStreetVenue(spec, p, clipId);
    case 'park_gym':
      return buildParkGymVenue(spec, p, clipId);
    case 'clinic':
      return buildClinicVenue(spec, p, clipId);
    case 'airport':
      return buildAirportVenue(spec, p, clipId);
    case 'banquet':
      return buildBanquetVenue(spec, p, clipId);
  }
}
