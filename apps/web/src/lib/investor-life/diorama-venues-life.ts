import { isKoreanWarYear, type DioramaSceneSpec } from './avatar-diorama.js';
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
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import {
  buildChandelierNodes,
  buildClippedWindow,
  buildEraSkylineSilhouette,
  buildFluorescentTubeNodes,
  buildHistoricBottleCabinet,
  buildHistoricWindowDecor,
  buildHistoricWoodClockNode,
  buildRusticWoodDesk,
  buildSkyAtmosphereNodes,
  buildVenueShellNodes,
  buildWartimeSmokeNodes,
  buildWoodBox,
  resolveEffectiveSky,
} from './diorama-venues-shared.js';

export type LifeVenueLocation = 'cafe_street' | 'park_gym' | 'clinic' | 'airport' | 'banquet';

function buildCafeStreetVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const isDabang = era === 'historic' && spec.year >= 1966;
  const isPreRadio = spec.year < 1927;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    historicRustic: era === 'historic',
    wartime: isWar,
    wainscotY: era === 'modern' ? 280 : undefined,
    wainscotFill: p.wallAlt,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.coralSoft,
    floorStyle: era === 'modern' ? 'tiles' : 'planks',
  });

  const awningStripes: SvgNode[] =
    era === 'modern'
      ? [0, 1, 2, 3, 4, 5, 6].map((i) =>
          R(184 + i * 50.3, 66, 50.3, 26, i % 2 === 0 ? p.coralSoft : p.paperWhite, ink, 1.0, undefined, 0.86),
        )
      : [];
  const winRect = { x: 184, y: 66, w: 352, h: 168, rx: era === 'historic' ? (isDabang ? 3 : 1) : 20 };
  nodes.push(
    ...buildClippedWindow(winRect, spec, p, clipId, awningStripes),
    ...(era === 'historic'
      ? [
          ...buildHistoricWindowDecor(
            winRect,
            spec,
            p,
            4,
            [[272, 1.5], [360, 2.4], [448, 1.5]],
            [124, 180],
            isDabang ? [] : [[274, 34], [446, 34]],
          ),
          ...(isDabang
            ? [274, 446].flatMap((px) => [
                // 1966~1974 Korean music dabang warm glass globe pendant lamps
                L(px, -420, px, 34, ink, 1.5),
                C(px, 44, 9.5, p.lamp, p.windowFrame, 1.5),
                E(px, 49, 20, 5.5, p.ochre, undefined, undefined, 0.2),
              ])
            : []),
        ]
      : [
          ...(era === 'future'
            ? [R(190, 72, 340, 156, 'none', p.sage, 1.2, 16, { strokeOpacity: 0.6 })]
            : []),
          ...[274, 446].flatMap((px) => [
            L(px, -420, px, 36, ink, 1.6),
            C(px, 48, 11.5, p.lamp, ink, 1.5),
            E(px, 53, 22, 6, p.ochre, undefined, undefined, 0.2),
          ]),
        ]),
    G('translate(24, 252)', [
      ...(era === 'historic'
        ? [
            ...buildWoodBox(0, 64, 134, 74, p, 0.5),
            L(0, 76, 134, 76, ink, 1.5),
            ...(isPreRadio
              ? [
                  // Pre-1927 (before JODK radio): traditional glazed ceramic tea jars & brass kettle
                  E(24, 52, 12, 12, p.windowFrame, ink, 1.4),
                  R(19, 38, 10, 4, p.ochreSoft, ink, 1.1, 1),
                  E(48, 54, 10, 10, p.ochreSoft, ink, 1.3),
                  R(44, 42, 8, 4, p.windowFrame, ink, 1.0, 1),
                  P('M 76 64 L 80 42 L 104 42 L 108 64 Z', p.slateSoft, ink, 1.5, J),
                  P('M 84 42 C 84 32 100 32 100 42', 'none', ink, 1.5, CAP),
                  P('M 106 49 L 118 42', 'none', ink, 2.0, CAP),
                ]
              : isDabang
                ? [
                    // 1966~1974 music dabang counter: propped vinyl album jacket, sleek LP turntable & glass coffee siphon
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
                    // 1927~1965 vintage wooden tabletop vacuum-tube radio & tin kettle
                    R(12, 42, 46, 22, p.windowFrame, ink, 1.5, 1),
                    R(18, 47, 20, 12, p.ochreSoft, ink, 1.0, 1, 0.72),
                    C(47, 53, 3.2, p.ochre, ink, 1.0),
                    P('M 76 64 L 80 42 L 104 42 L 108 64 Z', p.slateSoft, ink, 1.5, J),
                    P('M 84 42 C 84 32 100 32 100 42', 'none', ink, 1.5, CAP),
                    P('M 106 49 L 118 42', 'none', ink, 2.0, CAP),
                  ]),
          ]
        : [
            R(0, 64, 134, 74, era === 'future' ? p.sageSoft : p.ochreSoft, ink, 1.8, 3),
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
    G('translate(566, 276)', [
      ...(era === 'historic'
        ? [
            // Rustic wooden teahouse table (1966~1974 dabang uses coffee cups + sugar bowl)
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
        : [
            E(64, 48, 56, 13, p.cardSurface, ink, 1.8),
            R(58, 61, 12, 54, p.wallAlt, ink, 1.6),
            E(64, 115, 28, 6.5, p.wallAlt, ink, 1.5),
            R(56, 28, 16, 20, p.coralSoft, ink, 1.4, 3),
            L(64, 28, 64, 12, p.sage, 2.0, true),
            C(64, 10, 6, p.coral, ink, 1.1),
            C(56, 14, 4.5, p.ochre, ink, 1.0),
            R(26, 36, 12, 11, p.cardSurface, ink, 1.3, 1.5),
          ]),
    ]),
  );

  return nodes;
}

function buildParkGymVenue(spec: DioramaSceneSpec, p: DioramaPalette, _clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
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
          P('M 80 284 C 150 42 570 42 640 284', 'none', p.sage, 1.8, { strokeDasharray: '10 6', strokeOpacity: 0.65 }),
          P('M 140 284 C 195 92 525 92 580 284', 'none', p.sage, 1.1, { strokeOpacity: 0.35 }),
        ]
      : era === 'historic' && !isWar
        ? [
            // Village/schoolyard pennant pole (x=200 stays cleanly left of 1956~1974 factory smokestack at x=248)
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
          // Packed dirt schoolyard / village field (no modern white running track lanes)
          L(-700, 386, 1420, 386, p.windowFrame, 1.1, false, 0.34),
          L(-700, 434, 1420, 434, p.windowFrame, 1.1, false, 0.28),
        ]
      : [
          L(-700, 386, 1420, 386, p.paperWhite, 1.8, false, { strokeOpacity: 0.55, strokeDasharray: '14 10' }),
          L(-700, 436, 1420, 436, p.floorLine, 1.4, false, 0.6),
        ]),
    G('translate(26, 108)', [
      R(54, 128, 22, 134, p.windowFrame, ink, 1.9, 4),
      C(65, 96, 54, isWar ? p.inkSoft : p.sage, ink, 1.9, isWar ? 0.68 : undefined),
      C(32, 118, 34, isWar ? p.floorLine : p.sageSoft, ink, 1.6),
      C(98, 114, 36, isWar ? p.inkSoft : p.sage, ink, 1.7, isWar ? 0.68 : undefined),
      ...(era === 'historic'
        ? [
            // Weathered wooden utility pole with crossarm (no modern globe park lamp)
            R(131, 68, 7, 192, p.windowFrame, ink, 1.5, 1),
            L(112, 86, 156, 86, p.windowFrame, 3.0, true),
            C(118, 82, 2.4, p.paperWhite, ink, 1.0),
            C(150, 82, 2.4, p.paperWhite, ink, 1.0),
            P('M 118 82 Q 86 96 42 84', 'none', p.inkSoft, 1.0, { strokeOpacity: 0.55 }),
          ]
        : [
            L(134, 98, 134, 260, ink, 2.6, true),
            L(120, 260, 148, 260, ink, 2.4, true),
            C(134, 90, 12, p.lamp, ink, 1.6),
            ...(isNight ? [C(134, 90, 26, p.ochre, undefined, undefined, 0.22)] : []),
          ]),
    ]),
    G('translate(544, 186)', [
      L(24, 34, 24, 174, era === 'historic' ? p.windowFrame : ink, 3.0, true),
      L(138, 34, 138, 174, era === 'historic' ? p.windowFrame : ink, 3.0, true),
      L(20, 42, 142, 42, era === 'historic' ? p.inkSoft : era === 'future' ? p.sage : p.coral, 4.2, true),
      R(32, 122, 98, 14, era === 'historic' ? p.windowFrame : p.ochreSoft, ink, 1.6, 1, era === 'historic' ? 0.55 : undefined),
      R(32, 142, 98, 10, era === 'historic' ? p.windowFrame : p.ochreSoft, ink, 1.6, 1, era === 'historic' ? 0.48 : undefined),
      L(42, 152, 42, 178, ink, 2.2),
      L(120, 152, 120, 178, ink, 2.2),
      ...(era === 'historic'
        ? [
            // Simple cloth satchel on wooden bench (no modern iron dumbbells)
            E(80, 114, 16, 8, p.ochreSoft, ink, 1.3),
            P('M 74 107 L 80 101 L 86 107', 'none', ink, 1.2, CAP),
          ]
        : [
            L(62, 114, 98, 114, ink, 2.4, true),
            R(56, 108, 7, 12, p.slate, ink, 1.2, 1.5),
            R(97, 108, 7, 12, p.slate, ink, 1.2, 1.5),
          ]),
    ]),
  ];
}

function buildClinicVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    historicRustic: era === 'historic',
    wartime: isWar,
    wainscotY: era === 'modern' ? 272 : undefined,
    wainscotFill: p.sageSoft,
    accentTrim: era === 'historic' ? p.windowFrame : p.sage,
    floorStyle: era === 'historic' ? 'planks' : 'clean',
  });

  const winRect = { x: 214, y: 72, w: 292, h: 148, rx: era === 'future' ? 18 : era === 'historic' ? 1 : 4 };
  const isIndustrialClinic = era === 'historic' && spec.year >= 1966;
  nodes.push(
    ...buildClippedWindow(winRect, spec, p, clipId),
    ...(era === 'historic'
      ? [
          ...buildHistoricWindowDecor(winRect, spec, p, 2, [360], [146], isIndustrialClinic ? [] : [360]),
          ...(isIndustrialClinic ? buildFluorescentTubeNodes(304, 112, p) : []),
          // Weathered wooden red-cross clinic/aid-station wall plaque
          G('translate(76, 102)', [
            R(4, 4, 52, 52, p.ochreSoft, p.windowFrame, 2.2, 2),
            R(25, 14, 10, 32, p.coral, undefined, undefined, 1),
            R(14, 25, 32, 10, p.coral, undefined, undefined, 1),
          ]),
        ]
      : [
          L(214, 108, 506, 108, p.paperWhite, 1.1, false, 0.42),
          L(214, 144, 506, 144, p.paperWhite, 1.1, false, 0.36),
          G('translate(76, 102)', [
            C(30, 30, 26, p.cardSurface, p.sage, 1.8),
            R(25, 16, 10, 28, p.coral, undefined, undefined, 1.5),
            R(16, 25, 28, 10, p.coral, undefined, undefined, 1.5),
          ]),
        ]),
    G('translate(34, 240)', [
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
        : [
            R(14, 62, 102, 78, p.cardSurface, ink, 1.7, 4),
            L(26, 86, 104, 86, p.floorLine, 1.3),
            L(26, 112, 104, 112, p.floorLine, 1.3),
            C(28, 145, 5, ink),
            C(102, 145, 5, ink),
            R(22, 18, 86, 44, p.faceInk, ink, 1.7, 4),
            C(98, 26, 2.8, era === 'future' ? p.sage : p.coral),
            Y('30,44 46,44 54,28 62,52 70,38 78,44 98,44', era === 'future' ? p.sage : p.coral, 2.2, true, true),
            L(122, 8, 122, 148, ink, 2.0, true),
            L(110, 148, 134, 148, ink, 2.2, true),
            R(114, 22, 16, 26, p.skyClear, ink, 1.3, 4),
          ]),
    ]),
    G('translate(546, 224)', [
      ...(era === 'future'
        ? [
            P('M 14 162 L 14 54 C 14 16 118 16 118 54 L 118 162 Z', p.skyBio, p.sage, 2.0, 0.52),
            R(28, 112, 76, 18, p.cardSurface, p.sage, 1.5, 6),
            C(66, 68, 22, 'none', p.sage, 1.6, { strokeDasharray: '5 4' }),
          ]
        : era === 'historic'
          ? [
              // Simple iron/wood wartime cot with wool blanket & enamel basin on wooden stool (no modern ceiling curtain rail)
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
              L(108, 0, 108, 152, p.sage, 1.0, false, 0.45),
              L(124, 0, 124, 152, p.sage, 1.0, false, 0.45),
              R(4, 106, 124, 22, p.cardSurface, ink, 1.8, 4),
              R(8, 92, 34, 14, p.skyClear, ink, 1.4, 4),
              R(12, 128, 10, 34, p.wallAlt, ink, 1.6),
              R(106, 128, 10, 34, p.wallAlt, ink, 1.6),
            ]),
    ]),
  );

  return nodes;
}

function buildAirportVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const ink = p.ink;
  const { isNight } = resolveEffectiveSky(spec, p);
  const nodes = buildVenueShellNodes(p, {
    historicRustic: era === 'historic',
    wartime: isWar,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.slate,
    floorStyle: era === 'historic' ? 'planks' : 'tiles',
  });

  const winRect = { x: 132, y: 60, w: 456, h: 170, rx: era === 'future' ? 24 : era === 'historic' ? 2 : 4 };
  const terminalSkyInside: SvgNode[] =
    era === 'historic'
      ? [
          ...(isWar ? buildWartimeSmokeNodes(winRect, isNight, p) : []),
          P('M 132 230 Q 256 172 360 194 Q 478 168 588 230 Z', p.skylineFar, undefined, undefined, 0.56),
          P('M 140 226 C 170 84 550 84 580 226', 'none', p.windowFrame, 2.4),
          L(250, 118, 250, 226, p.windowFrame, 1.4),
          L(470, 118, 470, 226, p.windowFrame, 1.4),
          ...(spec.year >= 1966
            ? [
                // 1966~1974 Gimpo international departure contrail & early airliner silhouette
                P('M 270 166 Q 350 138 430 116', 'none', p.paperWhite, 1.4, { strokeDasharray: '5 4', strokeOpacity: 0.72 }),
                P('M 424 118 L 444 111 L 434 122 Z', p.paperWhite, ink, 1.1, J),
              ]
            : []),
        ]
      : era === 'future'
        ? [
            P('M 132 230 Q 246 196 360 206 Q 478 190 588 230 Z', p.skylineFar, p.sage, 1.1, 0.48),
            P('M 176 230 C 176 188 242 188 242 230 Z', p.sageSoft, p.sage, 1.2),
            L(132, 214, 588, 214, p.sage, 1.6),
            P('M 218 202 Q 340 150 474 112', 'none', p.coral, 2.1, { strokeDasharray: '7 5' }),
            P('M 454 114 L 496 100 L 468 128 Z', p.paperWhite, ink, 1.4, J),
          ]
        : [
            R(164, 190, 92, 40, p.skylineFar, p.inkSoft, 1.1),
            R(292, 166, 18, 64, p.skylineNear, p.inkSoft, 1.2),
            P('M 284 166 L 288 152 L 314 152 L 318 166 Z', p.skylineNear, p.inkSoft, 1.2, J),
            R(498, 194, 72, 36, p.skylineFar, p.inkSoft, 1.1),
            L(132, 214, 588, 214, p.inkSoft, 2.2),
            L(152, 222, 568, 222, p.paperWhite, 1.2, false, { strokeDasharray: '12 10', strokeOpacity: 0.6 }),
            P('M 224 186 Q 356 144 476 108', 'none', p.paperWhite, 1.7, { strokeDasharray: '6 5', strokeOpacity: 0.78 }),
            G('translate(466, 108) rotate(-14)', [
              P('M -24 0 L 18 -3.5 L 28 0 L 18 3.5 L -24 0 Z', p.paperWhite, ink, 1.35, J),
              P('M -4 -1 L -13 -15 L 2 -2 Z', p.coralSoft, ink, 1.15, J),
              P('M -19 0 L -25 -10 L -15 -1 Z', p.coral, ink, 1.05, J),
            ]),
          ];

  nodes.push(
    ...buildClippedWindow(winRect, spec, p, clipId, terminalSkyInside, false),
    ...(era === 'historic'
      ? [
          ...buildHistoricWindowDecor(winRect, spec, p, 4, [[246, 1.8], 360, [474, 1.8]], []),
          ...buildHistoricWoodClockNode(76, 114, p),
        ]
      : [
          L(246, 60, 232, 230, ink, 1.4, false, 0.42),
          L(360, 60, 360, 230, ink, 1.5, false, 0.46),
          L(474, 60, 488, 230, ink, 1.4, false, 0.42),
          R(32, 74, 88, 72, p.faceInk, ink, 1.8, 3),
          ...[88, 104, 120, 134].map((ry, i) =>
            G('', [
              R(40, ry, 44, 7, p.ochre, undefined, undefined, 1, 0.85),
              R(90, ry, 22, 7, i % 2 === 0 ? p.sage : p.coral, undefined, undefined, 1, 0.9),
            ]),
          ),
        ]),
    G('translate(40, 286)', [
      ...(era === 'historic'
        ? [
            R(10, 54, 68, 56, p.windowFrame, ink, 1.8, 3),
            L(26, 54, 26, 110, p.ochre, 2.6),
            L(62, 54, 62, 110, p.ochre, 2.6),
            P('M 34 54 C 34 42 54 42 54 54', 'none', ink, 2.4, CAP),
            R(38, 76, 12, 8, p.ochre, ink, 1.2, 1.5),
            ...(spec.year >= 1966
              ? [
                  // 1966~1974 strapped canvas/leather valise beside trunk (no 1920s cloth bundle)
                  R(86, 72, 38, 38, p.ochreSoft, ink, 1.6, 3),
                  L(98, 64, 112, 64, ink, 2.0, true),
                  L(96, 72, 96, 110, p.windowFrame, 1.4),
                  L(114, 72, 114, 110, p.windowFrame, 1.4),
                ]
              : [
                  // Tied cloth bundle (보따리) beside trunk
                  E(104, 92, 22, 18, p.ochreSoft, ink, 1.6),
                  P('M 94 78 L 104 68 L 114 78', 'none', ink, 1.6, CAP),
                  L(88, 92, 120, 92, p.windowFrame, 1.3),
                ]),
          ]
        : spec.year < 1990
          ? [
              // 1975~1989 classic top-handle hardside suitcase & valise (no modern telescoping roller handle/wheels)
              R(12, 50, 66, 58, p.coralSoft, ink, 1.8, 4),
              P('M 33 50 C 33 38 57 38 57 50', 'none', ink, 2.4, CAP),
              L(28, 50, 28, 108, ink, 1.3, false, 0.55),
              L(62, 50, 62, 108, ink, 1.3, false, 0.55),
              R(40, 74, 10, 7, p.ochre, ink, 1.2, 1),
              R(84, 68, 40, 40, p.ochreSoft, ink, 1.6, 3),
              L(96, 60, 112, 60, ink, 2.1, true),
            ]
          : [
              R(16, 36, 52, 72, p.coralSoft, ink, 1.8, 6),
              L(32, 16, 32, 36, ink, 2.2, true),
              L(52, 16, 52, 36, ink, 2.2, true),
              L(30, 16, 54, 16, ink, 2.6, true),
              L(28, 48, 28, 96, ink, 1.1, false, 0.45),
              L(56, 48, 56, 96, ink, 1.1, false, 0.45),
              C(26, 111, 4, ink),
              C(58, 111, 4, ink),
              R(76, 62, 46, 46, p.ochreSoft, ink, 1.7, 4),
              L(90, 54, 108, 54, ink, 2.2, true),
            ]),
    ]),
    G('translate(558, 266)', [
      ...(era === 'historic'
        ? [
            // Slatted wooden station waiting bench with tied parcel (no sleek stand globe)
            R(8, 46, 116, 18, p.windowFrame, ink, 1.6, 1, 0.5),
            R(8, 70, 116, 14, p.windowFrame, ink, 1.7, 1, 0.6),
            L(22, 46, 22, 122, ink, 2.4, true),
            L(110, 46, 110, 122, ink, 2.4, true),
            R(44, 54, 42, 16, p.ochreSoft, ink, 1.4, 2),
            L(65, 54, 65, 70, p.windowFrame, 1.5),
          ]
        : [
            R(8, 68, 116, 16, p.slateSoft, ink, 1.7, 3),
            L(24, 84, 24, 122, ink, 2.2),
            L(108, 84, 108, 122, ink, 2.2),
            C(66, 30, 22, p.skyClear, ink, 1.7),
            E(66, 30, 10, 22, 'none', p.sage, 1.2),
            L(44, 30, 88, 30, p.sage, 1.2),
            L(66, 52, 66, 68, ink, 2.0),
          ]),
    ]),
  );

  return nodes;
}

function buildBanquetVenue(spec: DioramaSceneSpec, p: DioramaPalette, _clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    historicRustic: era === 'historic',
    wartime: isWar,
    wainscotY: era === 'modern' ? 298 : undefined,
    wainscotFill: p.ochreSoft,
    accentTrim: era === 'historic' ? p.windowFrame : p.ochre,
    floorStyle: era === 'historic' ? 'planks' : 'clean',
  });

  if (era === 'historic') {
    nodes.push(
      R(168, 88, 384, 186, p.ochreSoft, p.windowFrame, 2.4, 2),
      ...[244, 322, 398, 476].map((px) => L(px, 88, px, 274, p.windowFrame, 1.5)),
      C(360, 134, 18, p.coral, undefined, undefined, 0.78),
      P('M 176 268 L 244 188 L 310 232 L 372 172 L 444 226 L 512 184 L 544 268 Z', p.sageSoft, p.sage, 1.5, J),
      ...[122, 598].flatMap((lx) => [
        L(lx, -420, lx, 76, p.windowFrame, 1.8),
        R(lx - 18, 76, 36, 26, p.coral, ink, 1.5, 4),
        R(lx - 18, 102, 36, 24, p.slate, ink, 1.5, 4),
        E(lx, 102, 34, 22, p.ochre, undefined, undefined, 0.16),
      ]),
    );
  } else {
    nodes.push(
      ...[
        ['M 20 46 L 116 46 C 92 150 86 240 100 346 L 20 346 Z', 14, 122],
        ['M 700 46 L 604 46 C 628 150 634 240 620 346 L 700 346 Z', 598, 706],
      ].flatMap(([d, x1, x2]) => [
        P(d as string, p.wallAlt, p.inkSoft, 1.3, 0.86),
        L(x1 as number, 46, x2 as number, 46, p.ochre, 3.0, true),
        C(x1 as number, 46, 3.8, p.ochre, ink, 1.1),
        C(x2 as number, 46, 3.8, p.ochre, ink, 1.1),
      ]),
      P('M 216 346 L 216 174 C 216 74 504 74 504 174 L 504 346', 'none', era === 'future' ? p.sage : p.ochre, 4.2, CAP),
      ...[
        [226, 141, p.coralSoft],
        [270, 114, p.coral],
        [334, 100, p.ochre],
        [386, 100, p.coralSoft],
        [450, 114, p.coral],
        [494, 141, p.sage],
      ].map(([fx, fy, col]) =>
        G('', [
          E((fx as number) - 10, (fy as number) + 4, 7, 4, p.sageSoft, ink, 0.9),
          C(fx as number, fy as number, 10.5, col as string, ink, 1.2),
        ]),
      ),
      ...buildChandelierNodes(360, 64, 52, p, { sideY: 32, midY: 34, sideR: 7, midR: 8.5 }),
    );
  }

  nodes.push(
    G('translate(34, 276)', [
      ...(era === 'historic'
        ? [
            // Traditional wooden feast table (교배상/잔치상) with stacked rice cakes & porcelain bottle (no 3-tier Western wedding cake)
            ...buildRusticWoodDesk(124, 52, 54, p, 12),
            R(24, 34, 44, 18, p.ochreSoft, ink, 1.4, 2),
            L(24, 43, 68, 43, p.coral, 1.5),
            E(92, 38, 10, 14, p.cardSurface, ink, 1.4),
            R(88, 20, 8, 8, p.cardSurface, ink, 1.2, 1),
          ]
        : [
            R(8, 52, 124, 66, p.cardSurface, ink, 1.8, 3),
            R(8, 52, 124, 16, p.coralSoft, ink, 1.5, 2),
            R(36, 30, 68, 22, p.paperWhite, ink, 1.5, 3),
            R(48, 12, 44, 18, p.ochreSoft, ink, 1.5, 3),
            C(70, 6, 4.5, p.coral, ink, 1.1),
          ]),
    ]),
    G('translate(566, 256)', [
      ...(era === 'historic'
        ? [
            ...buildWoodBox(28, 60, 54, 76, p, 0.52, 1.7),
            E(55, 42, 18, 18, p.cardSurface, ink, 1.5),
            R(47, 22, 16, 6, p.cardSurface, ink, 1.3, 1),
            P('M 55 22 L 46 8 M 55 22 L 66 10', 'none', p.sage, 2.2, CAP),
            C(44, 8, 6, p.sage, ink, 1.1),
            C(66, 10, 5.5, p.sage, ink, 1.1),
          ]
        : [
            R(28, 52, 54, 84, p.cardSurface, ink, 1.7, 3),
            P('M 34 52 L 76 52 L 68 24 L 42 24 Z', p.ochreSoft, ink, 1.5, J),
            C(44, 16, 11, p.coralSoft, ink, 1.2),
            C(66, 16, 11, p.coral, ink, 1.2),
            C(55, 6, 11, p.sage, ink, 1.2),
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
