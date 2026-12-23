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
  svgSO as SO,
  svgSD as SD,
  svgUrl,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import {
  buildFutureCafeLeftNodes,
  buildFutureCafeRightNodes,
  buildFutureClinicLeftNodes,
  buildFutureClinicRightNodes,
  buildFutureClinicWallNodes,
  buildFutureParkEnvironmentNodes,
  buildFutureParkFitnessNodes,
  buildFutureParkLampNodes,
} from './diorama-venues-life-future.js';
import {
  buildClippedWindow,
  buildEraSkylineSilhouette,
  buildFluorescentTubeNodes,
  buildFutureCeilingHalo,
  buildFutureSmartGlassBezel,
  buildGroundShadow,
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
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const charShade = svgUrl(clipId, 'char-shade');
  const glassSheen = svgUrl(clipId, 'glass-sheen');
  const nodes = buildVenueShellNodes(
    spec,
    p,
    p.coralSoft,
    era === 'modern' ? 'tiles' : 'planks',
    280,
    undefined,
    undefined,
    clipId,
  );

  const awningStripes: SvgNode[] =
    era === 'modern'
      ? [
          R(184, 92, 352, 7, p.faceInk, 0.12),
          ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
            R(184 + i * 50.3, 66, 50.3, 26, i % 2 === 0 ? p.coralSoft : p.cardSurface, ink, 1.0, undefined, 0.88),
          ),
        ]
      : [];
  const isBio = spec.year >= 2056;
  const winRect = { x: 184, y: 66, w: 352, h: 168, rx: era === 'historic' ? (isDabang ? 3 : 1) : 20 };
  const pendantPair = (cordY: number, cy: number, r: number, glowY: number, grx: number, gry: number, rim: string) =>
    [274, 446].flatMap((px) => [
      G({ 'data-il-amb-glow': 'true' }, [E(px, glowY + 3, grx + 14, gry + 7, lampHalo, 0.72)]),
      L(px, -420, px, cordY, ink, 1.5),
      R(px - 3.5, cordY - 1, 7, 3.5, p.ochre, rim, 0.9, 1),
      C(px, cy, r, p.lamp, rim, 1.5),
      C(px - r * 0.3, cy - r * 0.25, r * 0.26, p.paperWhite, 0.55),
    ]);
  const historicTeapot = [
    P('M 76 64 L 80 42 L 104 42 L 108 64 Z', p.slateSoft, ink, 1.5, J),
    P('M 84 42 C 84 32 100 32 100 42', 'none', ink, 1.5, CAP),
    P('M 106 49 L 118 42', 'none', ink, 2.0, CAP),
    G({ 'data-il-pose-motion': 'mug_steam' }, [
      P('M 119 39 Q 118 33 121 29', 'none', p.ochre, 1.1, CAP),
      P('M 123 38 Q 125 32 122 27', 'none', p.ochre, 0.95, CAP),
    ]),
  ];
  nodes.push(
    ...buildClippedWindow(winRect, spec, p, clipId),
    ...(awningStripes.length > 0
      ? [
          G({ clipPath: `url(#${clipId})` }, awningStripes),
          R(winRect.x, winRect.y, winRect.w, winRect.h, 'none', ink, 2.1, winRect.rx),
        ]
      : []),
    L(176, 236, 544, 236, era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : ink, 2.2, true),
    ...(era === 'historic'
      ? [
          ...buildHistoricWindowDecor(winRect, spec, p, 4, [[272, 1.5], [360, 2.4], [448, 1.5]], [124, 180], isDabang ? [] : [[274, 34], [446, 34]]),
          ...(isDabang ? pendantPair(34, 44, 9.5, 49, 20, 5.5, p.windowFrame) : []),
          // Classic nostalgic wall frames: vintage LP / calligraphy scroll on left & warm timber shelf on right
          T(38, 96, [
            R(2, 3, 98, 62, p.faceInk, 0.12, 1),
            R(0, 0, 98, 62, p.ochreSoft, p.windowFrame, 2.4, 1),
            R(7, 7, 84, 48, p.cardSurface, p.inkSoft, 1.0, 1),
            ...(isDabang
              ? [
                  C(34, 31, 16, p.faceInk, ink, 1.2),
                  C(34, 31, 5.5, p.coralSoft, ink, 0.9),
                  L(58, 22, 82, 22, p.windowFrame, 1.6, true),
                  L(58, 32, 78, 32, p.inkSoft, 1.2, true),
                  L(58, 41, 74, 41, p.inkSoft, 1.2, true),
                ]
              : [
                  P('M 20 42 Q 36 22 50 38 Q 64 18 78 42', 'none', p.windowFrame, 1.6, CAP),
                  C(72, 20, 4.2, p.coral, 0.8),
                ]),
          ]),
          T(582, 108, [
            R(0, 32, 92, 7, p.windowFrame, ink, 1.2, 1, 0.72),
            E(24, 24, 9, 8, p.windowFrame, ink, 1.2),
            R(48, 16, 12, 16, p.ochreSoft, ink, 1.2, 2),
            R(66, 20, 10, 12, p.coralSoft, ink, 1.2, 2),
          ]),
        ]
      : era === 'future'
        ? [
            buildFutureSmartGlassBezel(winRect, p, 6),
            ...[274, 446].flatMap((px) => [
              G({ 'data-il-amb-glow': 'true' }, [E(px, 34, 38, 13, svgUrl(clipId, 'screen-halo'), 0.68)]),
              ...buildFutureCeilingHalo(px, 20, p),
            ]),
            // Future holographic menu board on left & luminous botanical wall pod on right
            G({ 'data-il-amb-glow': 'true' }, [E(88, 128, 60, 38, svgUrl(clipId, 'screen-halo'), 0.45)]),
            T(36, 98, [
              R(0, 0, 104, 62, p.skyBio, p.sage, 1.5, 10, 0.74),
              L(14, 18, 64, 18, p.sage, 2.0, true),
              L(14, 31, 84, 31, p.coral, 1.6, true),
              L(14, 44, 72, 44, p.sage, 1.4, true),
              C(86, 18, 4.5, p.coralSoft, p.coral, 1.1),
              R(0, 0, 104, 62, glassSheen, 0.35, 10),
            ]),
            T(584, 98, [
              C(42, 32, 30, p.skyBio, p.sage, 1.5, 0.72),
              L(42, 54, 42, 20, p.sage, 1.8, true),
              E(34, 34, 7, 3.5, p.sage, ink, 0.9),
              E(50, 28, 7, 3.5, p.sage, ink, 0.9),
              C(42, 18, 4.2, p.coralSoft, p.coral, 1.0),
            ]),
          ]
        : [
            ...pendantPair(36, 48, 11.5, 53, 22, 6, ink),
            // Modern minimalist cafe chalkboard menu & contemporary line-art wall frame
            T(36, 96, [
              R(2, 3, 102, 64, p.faceInk, 0.12, 2),
              R(0, 0, 102, 64, p.faceInk, ink, 1.8, 3),
              R(5, 5, 92, 54, 'none', p.paperWhite, 0.85, 1.5, SO(0.28)),
              L(14, 18, 56, 18, p.coralSoft, 2.0, true),
              L(14, 30, 82, 30, p.paperWhite, 1.3, true, 0.78),
              L(14, 40, 74, 40, p.paperWhite, 1.3, true, 0.72),
              L(14, 50, 66, 50, p.ochreSoft, 1.3, true, 0.78),
              C(78, 18, 5.5, p.ochreSoft, 0.85),
            ]),
            T(582, 100, [
              R(2, 3, 86, 58, p.faceInk, 0.1, 2),
              R(0, 0, 86, 58, p.cardSurface, ink, 1.5, 2),
              C(34, 30, 12, p.coralSoft, 0.72),
              P('M 28 42 Q 44 16 64 38', 'none', ink, 1.5, CAP),
            ]),
          ]),
    buildGroundShadow(91, 392, 74, 9, p, clipId),
    T(24, 252, [
      ...(era === 'historic'
        ? [
            ...buildWoodBox(0, 64, 134, 74, p, 0.5),
            R(0, 64, 134, 74, charShade, 0.6, 1),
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
                    G({ 'data-il-pose-motion': 'mug_steam' }, [P('M 113 45 Q 112 40 114 36', 'none', p.ochre, 1.05, CAP)]),
                  ]
                : [
                    R(12, 42, 46, 22, p.windowFrame, ink, 1.5, 1),
                    R(18, 47, 20, 12, p.ochreSoft, ink, 1.0, 1, 0.72),
                    G({ 'data-il-amb-glow': 'true' }, [C(47, 53, 5.2, lampHalo, 0.65)]),
                    C(47, 53, 3.2, p.ochre, ink, 1.0),
                    ...historicTeapot,
                  ]),
          ]
        : era === 'future'
          ? buildFutureCafeLeftNodes(isBio, p, clipId)
          : [
              // Modern specialty espresso bar with beveled wood counter, gauges & rising steam
              R(0, 64, 134, 74, p.ochreSoft, ink, 1.8, 3),
              R(0, 64, 134, 74, charShade, 0.65, 3),
              L(4, 67, 130, 67, p.paperWhite, 1.0, true, 0.35),
              L(0, 76, 134, 76, ink, 1.5),
              R(12, 24, 54, 40, p.slateSoft, ink, 1.7, 3),
              R(12, 24, 54, 40, charShade, 0.45, 3),
              R(19, 32, 40, 14, p.cardSurface, ink, 1.2, 1.5),
              C(27, 39, 3.2, p.ochreSoft, ink, 0.9),
              C(38, 39, 3.2, p.ochreSoft, ink, 0.9),
              G({ 'data-il-amb-glow': 'true' }, [C(51, 39, 2.2, p.coral, 0.9)]),
              L(24, 49, 44, 49, ink, 2.0, true),
              R(26, 52, 12, 12, p.cardSurface, ink, 1.2, 1.5),
              R(44, 52, 12, 12, p.coralSoft, ink, 1.2, 1.5),
              G({ 'data-il-pose-motion': 'mug_steam' }, [
                P('M 32 48 Q 31 44 33 41', 'none', p.paperWhite, 1.0, CAP),
                P('M 50 48 Q 51 44 49 41', 'none', p.paperWhite, 1.0, CAP),
              ]),
              // Pastry glass dome cloche & ceramic cups
              R(76, 48, 16, 16, p.cardSurface, ink, 1.3, 2),
              R(96, 48, 16, 16, p.sageSoft, ink, 1.3, 2),
              R(86, 34, 16, 14, p.ochreSoft, ink, 1.3, 2),
              P('M 114 64 C 114 48 132 48 132 64 Z', p.skyClear, ink, 1.15, 0.45),
              P('M 114 64 C 114 48 132 48 132 64 Z', glassSheen, 0.55),
            ]),
    ]),
    buildGroundShadow(630, 393, 44, 8, p, clipId),
    T(566, 276, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(108, 48, 56, p, 10),
            ...(isDabang
              ? [
                  R(22, 36, 14, 12, p.cardSurface, ink, 1.3, 2),
                  E(54, 41, 10, 7, p.ochreSoft, ink, 1.3),
                  R(74, 36, 14, 12, p.coralSoft, ink, 1.3, 2),
                  G({ 'data-il-pose-motion': 'mug_steam' }, [
                    P('M 29 33 Q 28 28 30 25', 'none', p.ochre, 1.0, CAP),
                    P('M 81 33 Q 82 28 80 25', 'none', p.ochre, 1.0, CAP),
                  ]),
                ]
              : [
                  E(48, 38, 13, 10, p.windowFrame, ink, 1.4),
                  P('M 61 36 L 68 31', 'none', ink, 1.5, CAP),
                  R(74, 38, 12, 10, p.ochreSoft, ink, 1.3, 1.5),
                  R(22, 39, 11, 9, p.ochreSoft, ink, 1.3, 1.5),
                  G({ 'data-il-pose-motion': 'mug_steam' }, [P('M 80 35 Q 79 30 81 27', 'none', p.ochre, 1.0, CAP)]),
                ]),
          ]
        : era === 'future'
          ? buildFutureCafeRightNodes(isBio, p, clipId)
          : [
              E(64, 48, 56, 13, p.cardSurface, ink, 1.8),
              E(64, 49, 48, 9, charShade, 0.25),
              R(58, 61, 12, 54, p.wallAlt, ink, 1.6),
              E(64, 115, 28, 6.5, p.wallAlt, ink, 1.5),
              R(56, 28, 16, 20, p.coralSoft, ink, 1.4, 3),
              L(60, 31, 60, 44, p.paperWhite, 0.9, true, 0.42),
              L(64, 28, 64, 12, p.sage, 2.0, true),
              E(59, 20, 4.5, 2.2, p.sage, ink, 0.8),
              C(64, 10, 6, p.coral, ink, 1.1),
              C(64, 10, 2.2, p.ochreSoft),
              C(56, 14, 4.5, p.ochre, ink, 1.0),
              R(26, 36, 12, 11, p.cardSurface, ink, 1.3, 1.5),
              G({ 'data-il-pose-motion': 'mug_steam' }, [
                P('M 32 33 Q 31 28 33 25', 'none', p.ochre, 1.05, CAP),
              ]),
              ...(spec.year >= 2010 ? buildScreenDeviceNodes(80, 27, 25, 16, p, 3, 45, 3, 2.0) : []),
            ]),
    ]),
  );

  return nodes;
}

function buildParkGymVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const isBio = spec.year >= 2056;
  const ink = p.ink;
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const charShade = svgUrl(clipId, 'char-shade');
  const { isNight } = resolveEffectiveSky(spec, p);
  return [
    ...buildSkyAtmosphereNodes(
      { x: 0, y: 0, w: 720, h: 284 },
      spec,
      p,
      { fillRect: { x: -700, y: -420, w: 2120, h: 766 }, defsPrefix: clipId },
    ),
    ...buildEraSkylineSilhouette({ x: 80, y: 80, w: 560, h: 204 }, era, isNight, p, spec.year, spec.windowRegion),
    ...(era === 'future'
      ? buildFutureParkEnvironmentNodes(isBio, p, clipId)
      : [
          ...(era === 'historic' && !isWar
            ? [
                L(200, 152, 200, 272, p.windowFrame, 2.0, true),
                G({ 'data-il-amb-sway': 'flag' }, [
                  P('M 200 156 L 226 164 L 200 174 Z', p.coralSoft, ink, 1.1, J),
                ]),
              ]
            : []),
          // Distant meadow ridge + foreground rolling park hill
          P(
            'M -700 328 L -700 268 Q 220 236 420 264 Q 600 240 1420 270 L 1420 328 Z',
            isWar ? p.skylineFar : p.sageSoft,
            0.52,
          ),
          P(
            'M -700 346 L -700 284 Q 180 250 380 278 Q 560 252 1420 282 L 1420 346 Z',
            isWar ? p.floorLine : p.sageSoft,
            isWar ? p.inkSoft : p.sage,
            1.6,
          ),
          ...(!isWar
            ? [
                P('M 140 278 Q 230 264 328 276', 'none', p.paperWhite, 1.1, { strokeLinecap: 'round', strokeOpacity: 0.34 }),
                P('M 450 272 Q 530 262 612 274', 'none', p.paperWhite, 1.1, { strokeLinecap: 'round', strokeOpacity: 0.3 }),
              ]
            : []),
          R(-700, 346, 2120, 600, era === 'historic' ? svgUrl(clipId, 'floor-g') : p.ochreSoft),
          ...(era === 'historic'
            ? [
                R(-700, 346, 2120, 600, svgUrl(clipId, 'wood-grain'), 0.62),
                L(-700, 386, 1420, 386, p.windowFrame, 1.1, 0.34),
                L(-700, 434, 1420, 434, p.windowFrame, 1.1, 0.28),
              ]
            : [
                R(-700, 346, 2120, 600, charShade, 0.22),
                L(-700, 386, 1420, 386, p.paperWhite, 1.8, SD('14 10', 0.58)),
                L(-700, 436, 1420, 436, p.floorLine, 1.4, 0.6),
              ]),
          L(-700, 350, 1420, 350, p.faceInk, 1.5, 0.14),
          L(-700, 346, 1420, 346, ink, 2.2),
        ]),
    buildGroundShadow(91, era === 'future' ? 377 : 372, 54, 9, p, clipId),
    buildGroundShadow(era === 'future' ? 168 : 160, 370, 20, 5.5, p, clipId),
    T(26, 108, [
      ...(era === 'future'
        ? [
            E(65, 261, isBio ? 30 : 28, 7.5, isBio ? p.skyBio : p.cardSurface, isBio ? p.sage : p.slate, 1.4, isBio ? 0.78 : 0.9),
            E(65, 259, isBio ? 22 : 20, 4.5, isBio ? p.sageSoft : p.slateSoft, isBio ? p.sage : p.slate, 0.9),
          ]
        : []),
      R(54, 128, 22, 134, p.windowFrame, ink, 1.9, 4),
      L(60, 142, 60, 248, p.paperWhite, 1.0, true, 0.22),
      L(69, 152, 69, 250, p.faceInk, 1.0, true, 0.16),
      G({ 'data-il-amb-sway': 'tree' }, [
        C(65, 96, 54, isWar ? p.inkSoft : p.sage, ink, 1.9, isWar ? 0.68 : undefined),
        C(32, 118, 34, isWar ? p.floorLine : p.sageSoft, ink, 1.6),
        C(98, 114, 36, isWar ? p.inkSoft : p.sage, ink, 1.7, isWar ? 0.68 : undefined),
        ...(!isWar
          ? [
              E(52, 76, 22, 11, p.paperWhite, 0.16),
              E(94, 102, 14, 7, p.paperWhite, 0.12),
            ]
          : []),
        ...(era === 'future' && isBio
          ? [
              G({ 'data-il-amb-twinkle': 'a' }, [C(50, 84, 4.2, p.coralSoft, 0.82)]),
              G({ 'data-il-amb-twinkle': 'b' }, [C(82, 98, 3.6, p.skyBio, 0.84)]),
            ]
          : []),
      ]),
      ...(era === 'historic'
        ? [
            R(131, 68, 7, 192, p.windowFrame, ink, 1.5, 1),
            L(112, 86, 156, 86, p.windowFrame, 3.0, true),
            C(118, 82, 2.4, p.paperWhite, ink, 1.0),
            C(150, 82, 2.4, p.paperWhite, ink, 1.0),
            P('M 118 82 Q 86 96 42 84', 'none', p.inkSoft, 1.0, SO(0.55)),
          ]
        : era === 'future'
          ? buildFutureParkLampNodes(isNight, isBio, p, clipId)
          : [
              L(134, 98, 134, 260, ink, 2.6, true),
              L(120, 260, 148, 260, ink, 2.4, true),
              ...(isNight ? [G({ 'data-il-amb-glow': 'true' }, [C(134, 90, 34, lampHalo, 0.8)])] : []),
              C(134, 90, 12, p.lamp, ink, 1.6),
              C(130, 86, 3.0, p.paperWhite, 0.55),
            ]),
    ]),
    buildGroundShadow(625, era === 'future' ? 362 : 366, 74, 10, p, clipId),
    T(544, 186, [
      ...(era === 'future'
        ? buildFutureParkFitnessNodes(isBio, p, clipId)
        : (() => {
            const isH = era === 'historic';
            const postCol = isH ? p.windowFrame : ink;
            const slatFill = isH ? p.windowFrame : p.ochreSoft;
            return [
              L(24, 34, 24, 174, postCol, 3.0, true),
              L(138, 34, 138, 174, postCol, 3.0, true),
              L(20, 42, 142, 42, isH ? p.inkSoft : p.coral, 4.2, true),
              L(28, 40.5, 134, 40.5, p.paperWhite, 0.9, true, 0.32),
              R(32, 122, 98, 14, slatFill, ink, 1.6, 1, isH ? 0.55 : undefined),
              R(32, 122, 98, 14, charShade, 0.35, 1),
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
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const screenHalo = svgUrl(clipId, 'screen-halo');
  const charShade = svgUrl(clipId, 'char-shade');
  const glassSheen = svgUrl(clipId, 'glass-sheen');
  const nodes = buildVenueShellNodes(
    spec,
    p,
    p.sage,
    era === 'historic' ? 'planks' : 'clean',
    272,
    p.sageSoft,
    undefined,
    clipId,
  );

  const winRect = { x: 214, y: 72, w: 292, h: 148, rx: era === 'future' ? 18 : era === 'historic' ? 1 : 4 };
  const isIndustrialClinic = era === 'historic' && spec.year >= 1966;
  const isBio = spec.year >= 2056;
  nodes.push(
    ...buildClippedWindow(winRect, spec, p, clipId),
    L(208, 222, 512, 222, era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : ink, 2.2, true),
    L(212, 225.5, 508, 225.5, p.faceInk, 1.0, true, 0.14),
    ...(era === 'historic'
      ? [
          ...buildHistoricWindowDecor(winRect, spec, p, 2, [360], [146], isIndustrialClinic ? [] : [360]),
          ...(isIndustrialClinic
            ? [
                G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 72, 12, lampHalo, 0.56)]),
                ...buildFluorescentTubeNodes(304, 112, p),
              ]
            : [G({ 'data-il-amb-glow': 'true' }, [E(360, 44, 34, 11, lampHalo, 0.65)])]),
          T(76, 102, [
            R(6, 7, 52, 52, p.faceInk, 0.12, 2),
            R(4, 4, 52, 52, p.ochreSoft, p.windowFrame, 2.2, 2),
            R(4, 4, 52, 52, charShade, 0.25, 2),
            R(25, 14, 10, 32, p.coral, null, 1),
            R(14, 25, 32, 10, p.coral, null, 1),
          ]),
        ]
      : era === 'future'
        ? buildFutureClinicWallNodes(winRect, isBio, p, clipId)
        : [
            G({ 'data-il-amb-glow': 'true' }, [E(360, 40, 82, 13, lampHalo, 0.48)]),
            ...buildModernCeilingLightNodes(spec.year, p),
            L(216, 108, 504, 108, p.paperWhite, 1.1, 0.3),
            L(216, 144, 504, 144, p.paperWhite, 1.1, 0.26),
            T(76, 102, [
              C(32, 33, 26, p.faceInk, 0.11),
              C(30, 30, 26, p.cardSurface, p.sage, 1.8),
              R(25, 16, 10, 28, p.coral, null, 1.5),
              R(16, 25, 28, 10, p.coral, null, 1.5),
            ]),
          ]),
    buildGroundShadow(100, 392, 68, 9, p, clipId),
    T(34, 240, [
      ...(era === 'historic'
        ? [
            ...buildHistoricBottleCabinet(
              10, 16, 118, 134,
              [62, 106],
              [
                [24, 32, 18, 26, p.ochreSoft],
                [52, 36, 18, 22, p.sageSoft],
                [84, 30, 22, 28, p.coralSoft],
              ],
              p,
            ),
            R(10, 16, 118, 134, charShade, 0.45, 1),
            ...([29, 57, 90] as const).map((bx) => L(bx, 36, bx, 52, p.paperWhite, 1.0, true, 0.52)),
          ]
        : era === 'future'
          ? buildFutureClinicLeftNodes(isBio, p, clipId)
          : [
              R(14, 62, 102, 78, p.cardSurface, ink, 1.7, 4),
              R(14, 62, 102, 78, charShade, 0.42, 4),
              L(26, 86, 104, 86, p.floorLine, 1.3),
              L(26, 112, 104, 112, p.floorLine, 1.3),
              C(28, 145, 5, ink),
              C(102, 145, 5, ink),
              G({ 'data-il-amb-glow': 'true' }, [E(65, 38, 52, 26, screenHalo, 0.46)]),
              ...(spec.year < 2005
                ? [R(20, 14, 90, 48, p.wallAlt, ink, 1.75, 4), R(27, 21, 76, 34, p.faceInk, ink, 1.2, 2)]
                : [R(22, 18, 86, 44, p.faceInk, ink, 1.7, 4)]),
              G({ 'data-il-amb-twinkle': 'a' }, [C(96, 27, 2.6, p.coral)]),
              Y('32,42 46,42 54,28 62,49 70,36 78,42 96,42', p.coral, 2.1, true, true),
              spec.year < 2005 ? R(27, 21, 76, 34, glassSheen, 0.25, 2) : R(24, 19, 82, 42, glassSheen, 0.25, 3),
              L(122, 8, 122, 148, ink, 2.0, true),
              L(110, 148, 134, 148, ink, 2.2, true),
              R(114, 22, 16, 26, p.skyClear, ink, 1.3, 4),
              R(116, 34, 12, 12, p.sageSoft, 0.65, 2),
            ]),
    ]),
    buildGroundShadow(612, 389, 68, 9, p, clipId),
    T(546, 224, [
      ...(era === 'future'
        ? buildFutureClinicRightNodes(isBio, p, clipId)
        : era === 'historic'
          ? [
              L(8, 84, 8, 162, ink, 2.4, true),
              L(122, 92, 122, 162, ink, 2.4, true),
              C(8, 82, 3.2, p.ochre, ink, 1.0),
              C(122, 90, 3.2, p.ochre, ink, 1.0),
              R(8, 106, 114, 20, p.ochreSoft, ink, 1.6, 2),
              R(8, 106, 114, 20, charShade, 0.35, 2),
              R(44, 106, 78, 20, p.inkSoft, ink, 1.4, 2, 0.45),
              L(62, 107, 62, 125, p.faceInk, 0.9, 0.2),
              R(12, 94, 28, 12, p.cardSurface, ink, 1.3, 3),
              R(16, 140, 34, 22, p.windowFrame, ink, 1.3, 1, 0.45),
              E(33, 136, 13, 4.5, p.cardSurface, ink, 1.2),
            ]
          : [
              L(96, -182, 96, 0, ink, 1.5),
              L(138, -182, 138, 0, ink, 1.5),
              L(88, 0, 146, 0, ink, 2.4, true),
              G({ 'data-il-amb-sway': 'curtain' }, [
                R(92, 0, 50, 152, p.sageSoft, ink, 1.4, 2, 0.76),
                R(92, 0, 50, 152, charShade, 0.25, 2),
                L(108, 0, 108, 152, p.sage, 1.0, 0.45),
                L(124, 0, 124, 152, p.sage, 1.0, 0.45),
              ]),
              R(4, 106, 124, 22, p.cardSurface, ink, 1.8, 4),
              R(4, 106, 124, 22, charShade, 0.32, 4),
              R(8, 92, 34, 14, p.skyClear, ink, 1.4, 4),
              L(13, 96, 36, 96, p.paperWhite, 0.9, true, 0.45),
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
