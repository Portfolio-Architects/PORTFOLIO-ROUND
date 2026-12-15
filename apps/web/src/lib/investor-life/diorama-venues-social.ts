import { isKoreanWarYear, type DioramaSceneSpec } from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSD as SD,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import {
  buildFutureAirportFrameNodes,
  buildFutureAirportLuggageNodes,
  buildFutureAirportSkyNodes,
  buildFutureBanquetBackdropNodes,
  buildFutureBanquetPropsNodes,
} from './diorama-venues-life-future.js';
import {
  buildChandelierNodes,
  buildClippedWindow,
  buildFutureCurvedBench,
  buildFutureHoloOrb,
  buildHistoricWindowDecor,
  buildHistoricWoodClockNode,
  buildRusticWoodDesk,
  buildVenueShellNodes,
  buildWartimeSmokeNodes,
  buildWoodBox,
  resolveEffectiveSky,
  svgT as T,
} from './diorama-venues-shared.js';

export function buildAirportVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const isBio = spec.year >= 2056;
  const ink = p.ink;
  const { isNight } = resolveEffectiveSky(spec, p);
  const nodes = buildVenueShellNodes(spec, p, p.slate, era === 'historic' ? 'planks' : 'tiles');

  const winRect = { x: 132, y: 60, w: 456, h: 170, rx: era === 'future' ? 24 : era === 'historic' ? 2 : 4 };
  const terminalSkyInside: SvgNode[] =
    era === 'historic'
      ? [
          ...(isWar ? buildWartimeSmokeNodes(winRect, isNight, p) : []),
          P('M 132 230 Q 256 172 360 194 Q 478 168 588 230 Z', p.skylineFar, 0.56),
          P('M 140 226 C 170 84 550 84 580 226', 'none', p.windowFrame, 2.4),
          L(250, 118, 250, 226, p.windowFrame, 1.4),
          L(470, 118, 470, 226, p.windowFrame, 1.4),
          ...(spec.year >= 1966
            ? [
                P('M 270 166 Q 350 138 430 116', 'none', p.paperWhite, 1.4, SD('5 4', 0.72)),
                P('M 424 118 L 444 111 L 434 122 Z', p.paperWhite, ink, 1.1, J),
              ]
            : []),
        ]
      : era === 'future'
        ? buildFutureAirportSkyNodes(isBio, p)
        : [
            R(164, 190, 92, 40, p.skylineFar, p.inkSoft, 1.1),
            R(292, 166, 18, 64, p.skylineNear, p.inkSoft, 1.2),
            P('M 284 166 L 288 152 L 314 152 L 318 166 Z', p.skylineNear, p.inkSoft, 1.2, J),
            R(498, 194, 72, 36, p.skylineFar, p.inkSoft, 1.1),
            L(132, 214, 588, 214, p.inkSoft, 2.2),
            L(152, 222, 568, 222, p.paperWhite, 1.2, SD('12 10', 0.6)),
            P('M 224 186 Q 356 144 476 108', 'none', p.paperWhite, 1.7, SD('6 5', 0.78)),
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
          ...[60, 610].map((lx) => R(lx, 36, 50, 6, p.lamp, p.windowFrame, 1.3, 1.5)),
          ...buildHistoricWoodClockNode(76, 114, p),
        ]
      : era === 'future'
        ? buildFutureAirportFrameNodes(winRect, p)
        : [
            ...[60, 610].map((lx) => R(lx, 36, 50, 6, p.lamp, ink, 1.3, 2)),
            L(246, 60, 232, 230, ink, 1.4, 0.42),
            L(360, 60, 360, 230, ink, 1.5, 0.46),
            L(474, 60, 488, 230, ink, 1.4, 0.42),
            R(32, 74, 88, 72, p.faceInk, ink, 1.8, 3),
            ...[88, 104, 120, 134].map((ry, i) =>
              G('', [
                R(40, ry, 44, 7, p.ochre, 0.85, 1),
                R(90, ry, 22, 7, i % 2 === 0 ? p.sage : p.coral, 0.9, 1),
              ]),
            ),
          ]),
    T(40, 286, [
      ...(era === 'historic'
        ? [
            R(10, 54, 68, 56, p.windowFrame, ink, 1.8, 3),
            L(26, 54, 26, 110, p.ochre, 2.6),
            L(62, 54, 62, 110, p.ochre, 2.6),
            P('M 34 54 C 34 42 54 42 54 54', 'none', ink, 2.4, CAP),
            R(38, 76, 12, 8, p.ochre, ink, 1.2, 1.5),
            ...(spec.year >= 1966
              ? [
                  R(86, 72, 38, 38, p.ochreSoft, ink, 1.6, 3),
                  L(98, 64, 112, 64, ink, 2.0, true),
                  L(96, 72, 96, 110, p.windowFrame, 1.4),
                  L(114, 72, 114, 110, p.windowFrame, 1.4),
                ]
              : [
                  E(104, 92, 22, 18, p.ochreSoft, ink, 1.6),
                  P('M 94 78 L 104 68 L 114 78', 'none', ink, 1.6, CAP),
                  L(88, 92, 120, 92, p.windowFrame, 1.3),
                ]),
          ]
        : era === 'future'
          ? buildFutureAirportLuggageNodes(isBio, p)
          : spec.year < 1990
            ? [
                R(12, 50, 66, 58, p.coralSoft, ink, 1.8, 4),
                P('M 33 50 C 33 38 57 38 57 50', 'none', ink, 2.4, CAP),
                L(28, 50, 28, 108, ink, 1.3, 0.55),
                L(62, 50, 62, 108, ink, 1.3, 0.55),
                R(40, 74, 10, 7, p.ochre, ink, 1.2, 1),
                R(84, 68, 40, 40, p.ochreSoft, ink, 1.6, 3),
                L(96, 60, 112, 60, ink, 2.1, true),
              ]
            : [
                R(16, 36, 52, 72, p.coralSoft, ink, 1.8, 6),
                L(32, 16, 32, 36, ink, 2.2, true),
                L(52, 16, 52, 36, ink, 2.2, true),
                L(30, 16, 54, 16, ink, 2.6, true),
                L(28, 48, 28, 96, ink, 1.1, 0.45),
                L(56, 48, 56, 96, ink, 1.1, 0.45),
                C(26, 111, 4, ink),
                C(58, 111, 4, ink),
                R(76, 62, 46, 46, p.ochreSoft, ink, 1.7, 4),
                L(90, 54, 108, 54, ink, 2.2, true),
              ]),
    ]),
    T(558, 266, [
      ...(era === 'historic'
        ? [
            R(8, 46, 116, 18, p.windowFrame, ink, 1.6, 1, 0.5),
            R(8, 70, 116, 14, p.windowFrame, ink, 1.7, 1, 0.6),
            L(22, 46, 22, 122, ink, 2.4, true),
            L(110, 46, 110, 122, ink, 2.4, true),
            R(44, 54, 42, 16, p.ochreSoft, ink, 1.4, 2),
            L(65, 54, 65, 70, p.windowFrame, 1.5),
          ]
        : era === 'future'
          ? [
              ...buildFutureCurvedBench(8, 70, 116, 14, 122, p),
              ...buildFutureHoloOrb(66, 32, 21, p, isBio, 66),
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

export function buildBanquetVenue(spec: DioramaSceneSpec, p: DioramaPalette, _clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isBio = spec.year >= 2056;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(spec, p, p.ochre, era === 'historic' ? 'planks' : 'clean', 298, p.ochreSoft);

  if (era === 'historic') {
    nodes.push(
      R(168, 88, 384, 186, p.ochreSoft, p.windowFrame, 2.4, 2),
      ...[244, 322, 398, 476].map((px) => L(px, 88, px, 274, p.windowFrame, 1.5)),
      C(360, 134, 18, p.coral, 0.78),
      P('M 176 268 L 244 188 L 310 232 L 372 172 L 444 226 L 512 184 L 544 268 Z', p.sageSoft, p.sage, 1.5, J),
      ...[122, 598].flatMap((lx) => [
        L(lx, -420, lx, 76, p.windowFrame, 1.8),
        R(lx - 18, 76, 36, 26, p.coral, ink, 1.5, 4),
        R(lx - 18, 102, 36, 24, p.slate, ink, 1.5, 4),
        E(lx, 102, 34, 22, p.ochre, 0.16),
      ]),
    );
  } else if (era === 'future') {
    nodes.push(...buildFutureBanquetBackdropNodes(isBio, p));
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
      P('M 216 346 L 216 174 C 216 74 504 74 504 174 L 504 346', 'none', p.ochre, 4.2, CAP),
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
      ...buildChandelierNodes(360, 64, 52, p, false, 32, 34, 7, 8.5),
    );
  }

  const [futureBanquetLeft, futureBanquetRight] = era === 'future' ? buildFutureBanquetPropsNodes(isBio, p) : [[], []];
  // Left banquet table shifts to translate(20, 276) (right edge x<=152) for >=15px clearance from 4P left visitor wave (x=167.4)
  nodes.push(
    T(20, 276, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(124, 52, 54, p, 12),
            R(24, 34, 44, 18, p.ochreSoft, ink, 1.4, 2),
            L(24, 43, 68, 43, p.coral, 1.5),
            E(92, 38, 10, 14, p.cardSurface, ink, 1.4),
            R(88, 20, 8, 8, p.cardSurface, ink, 1.2, 1),
          ]
        : era === 'future'
          ? futureBanquetLeft
          : [
              R(8, 52, 120, 66, p.cardSurface, ink, 1.8, 3),
              R(8, 52, 120, 16, p.coralSoft, ink, 1.5, 2),
              R(34, 30, 68, 22, p.cardSurface, ink, 1.5, 3),
              R(46, 12, 44, 18, p.ochreSoft, ink, 1.5, 3),
              C(68, 6, 4.5, p.coral, ink, 1.1),
            ]),
    ]),
    T(566, 256, [
      ...(era === 'historic'
        ? [
            ...buildWoodBox(28, 60, 54, 76, p, 0.52, 1.7),
            E(55, 42, 18, 18, p.cardSurface, ink, 1.5),
            R(47, 22, 16, 6, p.cardSurface, ink, 1.3, 1),
            P('M 55 22 L 46 8 M 55 22 L 66 10', 'none', p.sage, 2.2, CAP),
            C(44, 8, 6, p.sage, ink, 1.1),
            C(66, 10, 5.5, p.sage, ink, 1.1),
          ]
        : era === 'future'
          ? futureBanquetRight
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
