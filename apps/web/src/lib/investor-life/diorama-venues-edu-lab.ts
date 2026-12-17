import type { DioramaSceneSpec } from './avatar-diorama.js';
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
  buildAbacusNode,
  buildBioPodNodes,
  buildClippedWindow,
  buildCrtMonitorNodes,
  buildDeskBase,
  buildFluorescentTubeNodes,
  buildFutureCeilingHalo,
  buildFutureSmartGlassBezel,
  buildGroundShadow,
  buildHistoricBottleCabinet,
  buildHistoricStoveNodes,
  buildHistoricWindowDecor,
  buildHydroponicPlanterNodes,
  buildKeroseneLampNode,
  buildModernCeilingLightNodes,
  buildRusticWoodDesk,
  buildScreenDeviceNodes,
  buildVenueShellNodes,
  buildWallClock,
  svgT as T,
} from './diorama-venues-shared.js';

export function buildSchoolVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isIndustrialTransition = era === 'historic' && spec.year >= 1966;
  const isBioFuture = spec.year >= 2056;
  const ink = p.ink;
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const screenHalo = svgUrl(clipId, 'screen-halo');
  const charShade = svgUrl(clipId, 'char-shade');
  const glassSheen = svgUrl(clipId, 'glass-sheen');
  const nodes = buildVenueShellNodes(
    spec,
    p,
    p.floorLine,
    era === 'future' ? 'clean' : 'planks',
    298,
    undefined,
    undefined,
    clipId,
  );

  const winRect = { x: 34, y: 74, w: 126, h: 146, rx: era === 'future' ? 14 : era === 'historic' ? 1 : 3 };
  nodes.push(...buildClippedWindow(winRect, spec, p, clipId));
  if (era === 'historic') {
    nodes.push(
      ...buildHistoricWindowDecor(
        winRect,
        spec,
        p,
        2,
        [97],
        [124, 174],
        isIndustrialTransition ? [] : [360],
      ),
      ...(isIndustrialTransition
        ? [
            G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 72, 12, lampHalo, 0.56)]),
            ...buildFluorescentTubeNodes(304, 112, p),
          ]
        : [G({ 'data-il-amb-glow': 'true' }, [E(360, 44, 34, 11, lampHalo, 0.65)])]),
      L(28, 222, 166, 222, p.windowFrame, 3.2, true),
      L(31, 225.5, 163, 225.5, p.faceInk, 1.0, true, 0.16),
      // Weathered wooden chalkboard with drop shadow, chalk dust smudge & tally marks
      R(200, 78, 328, 152, p.faceInk, 0.14, 1),
      R(196, 74, 328, 152, p.faceInk, p.windowFrame, 5.5, 1),
      E(308, 148, 76, 26, p.paperWhite, 0.06),
      E(432, 144, 58, 20, p.paperWhite, 0.05),
      L(190, 229, 530, 229, p.windowFrame, 5.2, true),
      L(194, 232.5, 526, 232.5, p.faceInk, 1.2, true, 0.18),
      R(242, 222, 22, 6, p.windowFrame, ink, 1.1, 1),
      R(274, 224, 14, 4, p.paperWhite, null, 1),
      R(293, 224, 10, 4, p.ochreSoft, null, 1),
      ...([108, 132, 156] as const).map((cy, i) => L(226, cy, 322 - i * 18, cy, p.paperWhite, 1.5, true, 0.68)),
      ...([380, 390, 400, 410] as const).map((tx) => L(tx, 114, tx, 142, p.paperWhite, 1.6, true, 0.72)),
      L(375, 136, 416, 120, p.ochre, 1.7, true, 0.8),
      ...([436, 446, 456] as const).map((tx) => L(tx, 114, tx, 142, p.paperWhite, 1.6, true, 0.68)),
      L(376, 176, 466, 176, p.paperWhite, 1.3, true, 0.5),
      // Rustic wooden notice slat board on right wall (x=542..616, 24px clear of stovepipe at x=640)
      T(542, 88, [
        R(2, 3, 74, 54, p.faceInk, 0.12, 1),
        R(0, 0, 74, 54, p.floor, p.windowFrame, 2.2, 1),
        R(8, 8, 58, 38, p.ochreSoft, p.inkSoft, 1.0, 1, 0.78),
        R(8, 8, 58, 38, charShade, 0.28, 1),
        C(13, 12, 1.8, p.coral),
        C(61, 12, 1.8, p.coral),
        L(16, 20, 56, 20, p.inkSoft, 1.4, true),
        L(16, 29, 50, 29, p.inkSoft, 1.1, true),
        L(16, 38, 42, 38, p.inkSoft, 1.1, true),
      ]),
    );
  } else if (era === 'modern') {
    nodes.push(
      L(97, 74, 97, 220, ink, 1.5),
      L(28, 222, 166, 222, ink, 2.2, true),
      L(31, 225, 163, 225, p.faceInk, 1.0, true, 0.14),
      R(196, 76, 336, 152, p.faceInk, 0.11, 3),
      R(192, 72, 336, 152, p.sage, ink, 2.4, 3),
      R(198, 78, 324, 140, p.faceInk, p.paperWhite, 1.0, 2, { fillOpacity: 0.42, strokeOpacity: 0.3 }),
      E(296, 152, 68, 24, p.paperWhite, 0.05),
      L(188, 226, 532, 226, p.slateSoft, 4.5, true),
      L(192, 224.5, 528, 224.5, p.paperWhite, 0.9, true, 0.35),
      R(234, 219, 20, 6, p.coralSoft, ink, 1.1, 1),
      R(260, 221, 12, 3.5, p.paperWhite, null, 1),
      L(224, 186, 338, 186, p.paperWhite, 1.5, true, 0.88),
      L(224, 186, 224, 112, p.paperWhite, 1.5, true, 0.88),
      Y('232,174 260,154 286,162 326,122', p.ochre, 2.2, true, true),
      C(326, 122, 2.8, p.ochre),
      R(378, 112, 110, 68, 'none', p.paperWhite, 1.4, 2, SO(0.72)),
      L(378, 136, 488, 136, p.paperWhite, 1.1, 0.58),
      L(433, 112, 433, 180, p.paperWhite, 1.1, 0.58),
      ...(spec.year < 2000
        ? [
            G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 72, 12, lampHalo, 0.52)]),
            ...buildFluorescentTubeNodes(304, 112, p),
          ]
        : [
            G({ 'data-il-amb-glow': 'true' }, [
              E(282, 42, 42, 10, lampHalo, 0.48),
              E(438, 42, 42, 10, lampHalo, 0.48),
            ]),
            R(254, 36, 56, 6, p.lamp, ink, 1.2, 2),
            R(410, 36, 56, 6, p.lamp, ink, 1.2, 2),
            L(360, -420, 360, 26, ink, 2.0),
            R(336, 24, 48, 14, p.cardSurface, ink, 1.6, 3),
            R(336, 24, 48, 14, charShade, 0.35, 3),
            C(348, 31, 3.5, p.slate, ink, 1.1),
            C(347, 30, 1.1, p.paperWhite, 0.72),
          ]),
      C(618, 111, 21, p.faceInk, 0.11),
      ...buildWallClock(616, 108, 21, p, ink),
      P('M 604 97 Q 614 91 625 95', 'none', p.paperWhite, 1.2, { strokeLinecap: 'round', strokeOpacity: 0.45 }),
    );
  } else {
    const futAccent = isBioFuture ? p.sage : p.slate;
    nodes.push(
      buildFutureSmartGlassBezel(winRect, p, 4),
      P('M 42 90 L 42 82 L 52 82 M 152 204 L 152 212 L 142 212', 'none', futAccent, 1.2, CAP),
      G({ 'data-il-amb-glow': 'true' }, [
        E(360, 34, 78, 16, screenHalo, 0.68),
        E(360, 148, 190, 88, screenHalo, 0.44),
      ]),
      R(190, 68, 340, 158, isBioFuture ? p.skyBio : p.slateSoft, p.sage, 2.0, 16, 0.68),
      R(202, 80, 316, 134, 'none', futAccent, 1.2, 10, SD('6 5', 0.65)),
      ...(isBioFuture
        ? [
            // 2056+ bio-age classroom holo-board: botanical cell lattice, DNA strand & longevity curve
            C(292, 146, 32, 'none', p.sage, 1.8),
            C(292, 146, 22, 'none', p.coralSoft, 1.1, SD('4 4', 0.72)),
            P('M 276 122 C 276 138 308 142 308 158 C 308 168 292 174 276 174', 'none', p.coral, 1.8, CAP),
            P('M 308 122 C 308 138 276 142 276 158 C 276 168 292 174 308 174', 'none', p.sage, 1.8, CAP),
            E(292, 106, 7, 3.5, p.sage, ink, 0.8),
            C(292, 100, 3.2, p.coralSoft, p.coral, 0.9),
          ]
        : [
            // 2027~2055 AI classroom holo-board: neural wireframe sphere & algorithmic telemetry bars
            C(302, 148, 36, 'none', p.sage, 1.8),
            E(302, 148, 36, 14, 'none', p.coral, 1.4),
            E(302, 148, 14, 36, 'none', p.slate, 1.2, SO(0.7)),
            G({ 'data-il-amb-twinkle': 'a' }, [
              C(276, 134, 2.6, p.ochre),
              C(328, 160, 2.6, p.coral),
              C(302, 118, 2.4, p.sage),
            ]),
            ...[218, 232, 246].map((bx, i) => R(bx, 90, 9, 5, i === 0 ? p.coral : p.sage, 0.75, 1.5)),
          ]),
      Y('374,174 406,144 438,156 486,110', p.coral, 2.4, true, true),
      G({ 'data-il-amb-twinkle': 'b' }, [C(486, 110, 4.2, p.ochre)]),
      R(190, 68, 340, 158, glassSheen, 0.36, 16),
      ...buildFutureCeilingHalo(360, 56, p, futAccent),
      // Right wall compact holo schedule / botanical growth ring
      T(580, 96, [
        G({ 'data-il-amb-glow': 'true' }, [C(34, 34, 34, screenHalo, 0.42)]),
        C(34, 34, 24, isBioFuture ? p.skyBio : p.slateSoft, p.sage, 1.5, 0.72),
        ...(isBioFuture
          ? [
              L(34, 48, 34, 22, p.sage, 1.8, true),
              E(27, 35, 6, 3, p.sage, ink, 0.8),
              E(41, 30, 6, 3, p.sage, ink, 0.8),
              C(34, 19, 3.6, p.coralSoft, p.coral, 0.9),
            ]
          : [
              C(34, 34, 15, 'none', p.coral, 1.3, SD('6 4')),
              L(34, 34, 34, 22, p.sage, 1.8, true),
              L(34, 34, 44, 37, p.coral, 1.5, true),
            ]),
      ]),
    );
  }

  nodes.push(
    buildGroundShadow(106, 392, 74, 9, p, clipId),
    T(40, 264, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(132, 54, 60, p, 11),
            L(4, 57, 128, 57, p.paperWhite, 0.9, true, 0.25),
            R(12, 42, 38, 12, p.ochreSoft, ink, 1.3, 1),
            L(16, 48, 46, 48, p.windowFrame, 1.0, 0.65),
            R(16, 32, 32, 10, p.cardSurface, ink, 1.2, 1),
            L(20, 37, 44, 37, p.coral, 1.1, true, 0.7),
            buildAbacusNode(56, 38, 36, 16, p),
            ...(isIndustrialTransition
              ? [
                  // 1966~1974 school desk wooden pencil case & ink bottle (no 1910s kerosene oil lamp)
                  R(98, 47, 24, 7, p.coralSoft, ink, 1.2, 1),
                  L(102, 50.5, 118, 50.5, p.paperWhite, 0.8, true, 0.4),
                  R(103, 39, 10, 8, p.slateSoft, ink, 1.1, 1.5),
                  R(105, 36, 6, 3, ink),
                ]
              : [
                  G({ 'data-il-amb-glow': 'true' }, [C(110, 37, 18, lampHalo, 0.6)]),
                  buildKeroseneLampNode(110, 54, p),
                ]),
          ]
        : era === 'future'
          ? [
              // 2027+ cantilevered futuristic classroom desk, holo slate & floating orbital globe
              R(0, 54, 132, 11, p.cardSurface, p.sage, 1.6, 6),
              R(4, 65, 124, 3, isBioFuture ? p.sage : p.slate, 0.42, 1.5),
              P('M 22 65 Q 30 96 24 125 L 38 125 Q 36 96 40 65 Z', isBioFuture ? p.sageSoft : p.slateSoft, p.sage, 1.4),
              P('M 92 65 Q 96 96 94 125 L 108 125 Q 102 96 110 65 Z', isBioFuture ? p.sageSoft : p.slateSoft, p.sage, 1.4),
              L(18, 125, 114, 125, p.sage, 1.4, true, 0.6),
              G({ 'data-il-amb-glow': 'true' }, [E(40, 38, 36, 22, screenHalo, 0.5)]),
              P('M 30 54 L 16 24 L 64 24 L 50 54 Z', p.skyBio, 0.22),
              R(14, 24, 52, 28, p.skyBio, p.sage, 1.5, 6, 0.8),
              L(22, 34, 48, 34, p.coral, 1.7, true),
              L(22, 42, 56, 42, p.sage, 1.5, true),
              R(14, 24, 52, 28, glassSheen, 0.38, 6),
              L(40, 52, 40, 54, p.sage, 2.0),
              G({ 'data-il-amb-glow': 'true' }, [
                C(96, 34, 19, screenHalo, 0.52),
                C(96, 34, 13, p.skyBio, p.sage, 1.4, 0.84),
                E(96, 34, 17, 5, 'none', p.coral, 1.2),
                C(96, 34, 3.2, isBioFuture ? p.coralSoft : p.ochre),
              ]),
              L(86, 53, 106, 53, p.sage, 2.0, true),
            ]
          : [
              ...buildDeskBase(132, 54, 60, p.ochreSoft, p, 11),
              L(4, 57, 128, 57, p.paperWhite, 0.95, true, 0.35),
              R(16, 40, 38, 14, p.slateSoft, ink, 1.4, 1.5),
              L(22, 47, 48, 47, p.paperWhite, 1.0, true, 0.45),
              R(22, 28, 30, 12, p.coralSoft, ink, 1.4, 1.5),
              L(27, 34, 46, 34, p.paperWhite, 0.9, true, 0.45),
              C(92, 34, 14, p.skyClear, ink, 1.4),
              P('M 84 32 Q 92 26 100 34 Q 92 40 84 32 Z', p.sageSoft),
              P('M 92 20 A 14 14 0 0 1 92 48', 'none', p.inkSoft, 0.95, SO(0.5)),
              C(87, 27, 2.2, p.paperWhite, 0.65),
              L(92, 48, 92, 54, ink, 1.6),
              L(84, 54, 100, 54, ink, 1.8, true),
              ...(spec.year >= 2012 ? buildScreenDeviceNodes(111, 37, 15, 17, p, 2.5) : []),
            ]),
    ]),
    buildGroundShadow(616, 388, 66, 9, p, clipId),
    T(556, 230, [
      ...(era === 'modern'
        ? [
            R(0, 18, 120, 136, p.slateSoft, ink, 1.8, 2),
            R(0, 18, 120, 136, charShade, 0.52, 2),
            ...[40, 80].map((lx) => L(lx, 18, lx, 154, ink, 1.4)),
            ...[14, 54, 94].flatMap((hx) => [
              L(hx, 34, hx + 12, 34, ink, 1.4, true),
              L(hx, 40, hx + 12, 40, ink, 1.0, true, 0.55),
              R(hx - 2, 54, 16, 7, p.cardSurface, ink, 0.85, 1, 0.82),
              C(hx + 16, 86, 2.2, ink),
            ]),
            // Small textbook stack & succulent pot atop locker
            R(12, 8, 32, 10, p.ochreSoft, ink, 1.2, 1),
            R(16, 1, 24, 7, p.coralSoft, ink, 1.1, 1),
            R(84, 4, 18, 14, p.coralSoft, ink, 1.2, 2),
            E(93, 1, 10, 5, p.sage, ink, 1.1),
          ]
        : era === 'future'
          ? isBioFuture
            ? [
                R(4, 34, 66, 120, p.cardSurface, p.sage, 1.7, 14),
                R(4, 34, 66, 120, charShade, 0.35, 14),
                G({ 'data-il-amb-glow': 'true' }, [C(37, 82, 24, screenHalo, 0.52)]),
                C(37, 82, 17, p.skyBio, p.sage, 1.5),
                C(37, 82, 6, p.coralSoft, p.coral, 1.1),
                L(18, 118, 56, 118, p.coral, 2.0, true),
                R(4, 34, 66, 120, glassSheen, 0.25, 14),
                ...buildHydroponicPlanterNodes(76, 66, 40, 154, p, p.sage, 90, 1.5, 0.6, 1),
              ]
            : [
                R(12, 30, 98, 124, p.cardSurface, p.sage, 1.8, 14),
                R(12, 30, 98, 124, charShade, 0.38, 14),
                R(22, 42, 78, 92, p.slateSoft, p.sage, 1.2, 9, 0.55),
                G({ 'data-il-amb-glow': 'true' }, [C(61, 86, 28, screenHalo, 0.54)]),
                C(61, 86, 20, p.skyBio, p.sage, 1.5),
                E(61, 86, 26, 7, 'none', p.coral, 1.2, SD('4 3')),
                L(32, 122, 90, 122, p.coral, 2.0, true),
                R(22, 42, 78, 92, glassSheen, 0.34, 9),
              ]
          : [
              buildHistoricStoveNodes(p),
              G({ 'data-il-amb-glow': 'true' }, [E(88, 114, 24, 12, lampHalo, 0.72)]),
              G({ 'data-il-pose-motion': 'mug_steam' }, [
                P('M 74 66 Q 73 61 75 58', 'none', p.paperWhite, 1.0, CAP),
              ]),
            ]),
    ]),
  );

  return nodes;
}

export function buildBioLabVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isBioEpoch = spec.year >= 2056;
  const ink = p.ink;
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const screenHalo = svgUrl(clipId, 'screen-halo');
  const charShade = svgUrl(clipId, 'char-shade');
  const glassSheen = svgUrl(clipId, 'glass-sheen');
  const nodes = buildVenueShellNodes(
    spec,
    p,
    p.slate,
    era === 'historic' ? 'planks' : 'clean',
    undefined,
    undefined,
    undefined,
    clipId,
  );

  if (era === 'future') {
    const bioWin = { x: 176, y: 58, w: 368, h: 174, rx: 28 };
    const futAccent = isBioEpoch ? p.sage : p.slate;
    nodes.push(
      ...buildClippedWindow(
        bioWin,
        spec,
        p,
        clipId,
        isBioEpoch
          ? [
              P('M 176 232 Q 268 188 360 206 Q 452 184 544 232 Z', p.sageSoft, p.sage, 1.2, 0.55),
              P('M 192 232 C 192 178 272 178 272 232 Z', p.skylineFar, p.sage, 1.2, 0.62),
              P('M 448 232 C 448 176 528 176 528 232 Z', p.skylineFar, p.sage, 1.2, 0.62),
            ]
          : [],
        !isBioEpoch,
      ),
      buildFutureSmartGlassBezel(bioWin, p, 6),
      P('M 194 82 L 194 72 L 206 72 M 526 82 L 526 72 L 514 72', 'none', futAccent, 1.3, CAP),
      // Luminous centerpiece DNA cryo-cylinder with top/bottom metallic caps & floating bubbles
      G({ 'data-il-amb-glow': 'true' }, [
        E(360, 34, 88, 17, screenHalo, 0.68),
        E(360, 156, 62, 86, screenHalo, 0.66),
      ]),
      R(326, 75, 68, 9, p.cardSurface, futAccent, 1.5, 4),
      R(322, 82, 76, 148, p.skyBio, p.sage, 1.8, 36, 0.8),
      ...[114, 136, 160, 184].map((ry) => L(345, ry, 375, ry, p.ochre, 1.4, true)),
      P('M 342 98 C 342 114 378 120 378 136 C 378 152 342 158 342 174 C 342 188 360 198 378 202', 'none', p.sage, 2.4, CAP),
      P('M 378 98 C 378 114 342 120 342 136 C 342 152 378 158 378 174 C 378 188 360 198 342 202', 'none', p.coral, 2.2, CAP),
      G({ 'data-il-amb-mote': 'a' }, [C(338, 132, 2.2, p.paperWhite, 0.7), C(380, 168, 1.8, p.ochre, 0.65)]),
      G({ 'data-il-amb-mote': 'b' }, [C(374, 112, 1.8, p.paperWhite, 0.65), C(344, 192, 2.0, p.coralSoft, 0.65)]),
      R(322, 82, 76, 148, glassSheen, 0.36, 36),
      R(324, 224, 72, 9, p.cardSurface, futAccent, 1.5, 4),
      ...(isBioEpoch
        ? [
            // Bio-epoch flanking cellular spore monitors on left & right walls
            T(44, 96, [
              G({ 'data-il-amb-glow': 'true' }, [C(52, 36, 40, screenHalo, 0.44)]),
              R(0, 0, 104, 72, p.skyBio, p.sage, 1.6, 14, 0.72),
              C(34, 36, 14, p.sageSoft, p.sage, 1.4),
              C(70, 36, 12, p.coralSoft, p.coral, 1.3),
              L(48, 36, 58, 36, p.sage, 1.5),
              R(0, 0, 104, 72, glassSheen, 0.34, 14),
            ]),
            T(572, 96, [
              C(46, 36, 30, p.skyBio, p.sage, 1.5, 0.72),
              C(46, 36, 18, 'none', p.coralSoft, 1.2, SD('4 4')),
              E(46, 36, 7, 12, p.sageSoft, p.sage, 1.1),
            ]),
          ]
        : [
            // AI-epoch flanking holographic telemetry matrices on left & right walls
            T(44, 96, [
              G({ 'data-il-amb-glow': 'true' }, [E(52, 36, 58, 40, screenHalo, 0.45)]),
              R(0, 0, 104, 72, p.slateSoft, p.sage, 1.6, 10, 0.72),
              ...[18, 32, 46, 58].map((ly, i) => L(14, ly, i % 2 === 0 ? 78 : 60, ly, i === 1 ? p.coral : p.sage, 2.0, true)),
              G({ 'data-il-amb-twinkle': 'a' }, [C(86, 18, 3.2, p.ochre)]),
              R(0, 0, 104, 72, glassSheen, 0.34, 10),
            ]),
            T(572, 96, [
              R(0, 0, 104, 72, p.slateSoft, p.slate, 1.5, 10, 0.68),
              Y('14,52 34,36 54,44 74,22 90,28', p.sage, 2.0, true, true),
              G({ 'data-il-amb-twinkle': 'b' }, [C(90, 28, 3.2, p.coral)]),
              R(0, 0, 104, 72, glassSheen, 0.32, 10),
            ]),
          ]),
      ...buildFutureCeilingHalo(360, 66, p, futAccent),
    );
  } else {
    const winRect = { x: 204, y: 68, w: 312, h: 156, rx: era === 'modern' ? 4 : 1 };
    const isIndustrialLab = era === 'historic' && spec.year >= 1966;
    nodes.push(
      ...buildClippedWindow(winRect, spec, p, clipId),
      L(198, 226, 522, 226, era === 'historic' ? p.windowFrame : ink, 2.4, true),
      L(202, 229.5, 518, 229.5, p.faceInk, 1.0, true, 0.15),
      ...(era === 'historic'
        ? [
            ...buildHistoricWindowDecor(winRect, spec, p, 2, [360], [146], isIndustrialLab ? [] : [360]),
            ...(isIndustrialLab
              ? [
                  G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 72, 12, lampHalo, 0.56)]),
                  ...buildFluorescentTubeNodes(304, 112, p),
                ]
              : [G({ 'data-il-amb-glow': 'true' }, [E(360, 44, 34, 11, lampHalo, 0.65)])]),
          ]
        : [
            G({ 'data-il-amb-glow': 'true' }, [E(360, 40, 80, 13, lampHalo, 0.48)]),
            ...buildModernCeilingLightNodes(spec.year, p),
            L(360, 68, 360, 224, ink, 1.6, 0.55),
            // Cleanroom stainless ventilation louvre & status dot on right wall
            T(566, 98, [
              R(2, 3, 94, 42, p.faceInk, 0.09, 2),
              R(0, 0, 94, 42, p.cardSurface, ink, 1.5, 2),
              ...[12, 21, 30].map((ly) => L(12, ly, 68, ly, p.slate, 1.3, true, 0.65)),
              G({ 'data-il-amb-twinkle': 'a' }, [C(80, 21, 3.2, p.sage)]),
            ]),
          ]),
      T(46, 94, [
        R(2, 3, 114, 72, p.faceInk, 0.11, era === 'historic' ? 1 : 3),
        R(0, 0, 114, 72, era === 'historic' ? p.ochreSoft : p.cardSurface, era === 'historic' ? p.windowFrame : ink, 1.7, era === 'historic' ? 1 : 3),
        R(0, 0, 114, 72, charShade, 0.25, era === 'historic' ? 1 : 3),
        C(34, 36, 14, p.sageSoft, p.sage, 1.5),
        C(76, 28, 11, p.coralSoft, p.coral, 1.5),
        C(74, 52, 8, era === 'historic' ? p.ochreSoft : p.skyClear, p.slate, 1.4),
        L(47, 33, 65, 29, ink, 1.4),
        L(46, 42, 66, 50, ink, 1.4),
        ...(era === 'historic'
          ? [C(98, 16, 3.8, p.coral, 0.85)]
          : [R(0, 0, 114, 72, glassSheen, 0.3, 3)]),
      ]),
    );
  }

  nodes.push(
    buildGroundShadow(97, 390, 76, 9, p, clipId),
    T(28, 258, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(138, 56, 62, p),
            L(4, 59, 134, 59, p.paperWhite, 0.9, true, 0.24),
          ]
        : era === 'future'
          ? [
              R(0, 56, 138, 11, p.cardSurface, p.sage, 1.6, 6),
              R(4, 67, 130, 3, isBioEpoch ? p.sage : p.slate, 0.42, 1.5),
              P('M 22 67 Q 30 98 24 129 L 38 129 Q 36 98 40 67 Z', isBioEpoch ? p.sageSoft : p.slateSoft, p.sage, 1.4),
              P('M 98 67 Q 102 98 100 129 L 114 129 Q 108 98 116 67 Z', isBioEpoch ? p.sageSoft : p.slateSoft, p.sage, 1.4),
              L(18, 129, 120, 129, p.sage, 1.4, true, 0.62),
            ]
          : [
              ...buildDeskBase(138, 56, 62, p.sageSoft, p),
              R(0, 56, 138, 12, charShade, 0.35, 2),
              L(4, 59, 134, 59, p.paperWhite, 0.95, true, 0.35),
            ]),
      // Erlenmeyer glass flasks with liquid meniscus & white specular highlights
      P('M 18 56 L 26 30 L 34 30 L 42 56 Z', p.skyBio, ink, 1.5, J),
      P('M 22 44 L 38 44 L 41 55 L 19 55 Z', p.sage, 0.75),
      L(24, 44, 36, 44, p.paperWhite, 1.0, true, 0.62),
      L(28, 34, 24, 49, p.paperWhite, 1.1, true, 0.55),
      P('M 48 56 L 54 36 L 60 36 L 66 56 Z', p.coralSoft, ink, 1.4, J),
      L(55, 40, 52, 51, p.paperWhite, 0.95, true, 0.5),
      ...(era === 'future'
        ? [G({ 'data-il-pose-motion': 'mug_steam' }, [P('M 30 27 Q 29 22 31 18', 'none', p.sage, 1.05, CAP)])]
        : []),
      ...(era === 'historic' || spec.year < 1985
        ? [
            R(84, 50, 34, 6, era === 'historic' ? p.windowFrame : p.slate, ink, 1.4, 2),
            P('M 106 50 C 118 42 118 24 102 18', 'none', era === 'historic' ? p.ochre : p.slate, 3.0, CAP),
            L(92, 34, 108, 34, ink, 2.2, true),
            L(94, 32, 104, 32, p.paperWhite, 0.9, true, 0.55),
            P('M 90 12 L 104 20 L 98 30 L 84 22 Z', era === 'historic' ? p.ochre : p.slateSoft, ink, 1.4, J),
            C(108, 36, 3.5, p.ochreSoft, ink, 1.1),
          ]
        : spec.year < 2005
          ? [
              G({ 'data-il-amb-glow': 'true' }, [E(102, 30, 36, 22, screenHalo, 0.44)]),
              ...buildCrtMonitorNodes(74, 12, 56, 38, p, p.faceInk, [P('M 83 32 Q 92 21 102 32 T 120 27', 'none', p.sage, 1.9, CAP)], undefined, 6, 20, 5, 5, 24),
            ]
          : [
              G({ 'data-il-amb-glow': 'true' }, [E(102, 33, 38, 24, screenHalo, 0.54)]),
              R(76, 16, 52, 34, era === 'future' ? p.skyBio : p.cardSurface, p.sage, 1.7, era === 'future' ? 8 : 4, era === 'future' ? 0.78 : undefined),
              P('M 84 36 Q 94 22 104 36 T 120 30', 'none', p.coral, 2.0, CAP),
              G({ 'data-il-amb-twinkle': 'a' }, [C(120, 23, 2.2, p.sage)]),
              R(76, 16, 52, 34, glassSheen, 0.36, era === 'future' ? 8 : 4),
              ...(era === 'future' ? [L(102, 50, 102, 56, p.sage, 2.2)] : [R(97, 50, 10, 6, ink)]),
            ]),
    ]),
    buildGroundShadow(614, 388, 56, 9, p, clipId),
    T(556, 224, [
      ...(era === 'future'
        ? [
            G({ 'data-il-amb-glow': 'true' }, [E(57, 102, 46, 56, screenHalo, 0.56)]),
            ...buildBioPodNodes(p, p.sage, p.skyBio, p.sage, isBioEpoch),
            P('M 16 162 L 16 60 C 16 24 98 24 98 60 L 98 162 Z', glassSheen, 0.34),
            ...(isBioEpoch
              ? [G({ 'data-il-amb-mote': 'a' }, [C(38, 66, 2.2, p.coralSoft, 0.8), C(76, 74, 2.0, p.paperWhite, 0.72)])]
              : [E(57, 66, 22, 6, 'none', p.coral, 1.2, SD('4 3'))]),
          ]
        : [
            ...buildHistoricBottleCabinet(
              12, 26, 94, 136,
              [72, 118],
              era === 'historic'
                ? [
                    [24, 46, 16, 26, p.ochreSoft],
                    [50, 42, 18, 30, p.sageSoft],
                    [78, 50, 16, 22, p.coralSoft],
                    [26, 92, 22, 26, p.cardSurface],
                    [60, 88, 28, 30, p.ochreSoft],
                  ]
                : [
                    [24, 44, 14, 28, p.skyClear],
                    [46, 40, 16, 32, p.sageSoft],
                    [72, 48, 18, 24, p.coralSoft],
                    [26, 90, 26, 28, p.cardSurface],
                    [62, 86, 28, 32, p.skyBio],
                  ],
              p,
              era === 'historic' ? undefined : p.slateSoft,
            ),
            R(12, 26, 94, 136, charShade, 0.45, era === 'historic' ? 1 : 3),
            ...(era === 'modern' ? [R(12, 26, 94, 136, glassSheen, 0.28, 3)] : []),
            ...([28, 54, 82] as const).map((bx) => L(bx, 48, bx, 64, p.paperWhite, 1.0, true, 0.52)),
          ]),
    ]),
  );

  return nodes;
}
