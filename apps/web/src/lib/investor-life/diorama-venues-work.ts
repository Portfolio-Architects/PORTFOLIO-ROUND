import type { DioramaSceneSpec } from './avatar-diorama.js';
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
  buildContractOfficeVenue,
  buildMarketFloorVenue,
  pickTone,
  regimePalette,
} from './diorama-venues-finance.js';
import {
  buildAbacusNode,
  buildBioPodNodes,
  buildClippedWindow,
  buildCrtMonitorNodes,
  buildDeskBase,
  buildFluorescentTubeNodes,
  buildFutureCeilingHalo,
  buildFutureSmartGlassBezel,
  buildHistoricBottleCabinet,
  buildHistoricStoveNodes,
  buildHistoricWindowDecor,
  buildHistoricWoodClockNode,
  buildHydroponicPlanterNodes,
  buildKeroseneLampNode,
  buildModernCeilingLightNodes,
  buildMonitorUnit,
  buildPottedPlantNodes,
  buildRotaryPhoneNodes,
  buildRusticWoodDesk,
  buildScreenDeviceNodes,
  buildSmartphoneDockNodes,
  buildVenueShellNodes,
  buildWallClock,
  buildWoodBox,
  resolveVenueMarketTone,
  scalePolylinePoints,
  svgT as T,
} from './diorama-venues-shared.js';

export type WorkVenueLocation = 'school' | 'office' | 'market_floor' | 'contract_office' | 'bio_lab';

function buildSchoolVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isIndustrialTransition = era === 'historic' && spec.year >= 1966;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(spec, p, p.floorLine, era === 'future' ? 'clean' : 'planks', 298);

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
      ...(isIndustrialTransition ? buildFluorescentTubeNodes(304, 112, p) : []),
      L(28, 222, 166, 222, p.windowFrame, 3.2, true),
      // Weathered wooden chalkboard with chalk tally marks & writing lines
      R(196, 74, 328, 152, p.faceInk, p.windowFrame, 5.5, 1),
      L(190, 229, 530, 229, p.windowFrame, 5.2, true),
      R(242, 222, 22, 6, p.windowFrame, ink, 1.1, 1),
      R(274, 224, 14, 4, p.paperWhite, null, 1),
      ...([108, 132, 156] as const).map((cy, i) => L(226, cy, 322 - i * 18, cy, p.paperWhite, 1.5, true, 0.68)),
      ...([380, 390, 400, 410] as const).map((tx) => L(tx, 114, tx, 142, p.paperWhite, 1.6, true, 0.72)),
      L(375, 136, 416, 120, p.ochre, 1.7, true, 0.8),
      ...([436, 446, 456] as const).map((tx) => L(tx, 114, tx, 142, p.paperWhite, 1.6, true, 0.68)),
      L(376, 176, 466, 176, p.paperWhite, 1.3, true, 0.5),
      // Rustic wooden notice slat board on right wall (x=542..616, 24px clear of stovepipe at x=640)
      T(542, 88, [
        R(0, 0, 74, 54, p.floor, p.windowFrame, 2.2, 1),
        R(8, 8, 58, 38, p.ochreSoft, p.inkSoft, 1.0, 1, 0.78),
        L(16, 20, 56, 20, p.inkSoft, 1.4, true),
        L(16, 29, 50, 29, p.inkSoft, 1.1, true),
        L(16, 38, 42, 38, p.inkSoft, 1.1, true),
      ]),
    );
  } else if (era === 'modern') {
    nodes.push(
      L(97, 74, 97, 220, ink, 1.5),
      L(28, 222, 166, 222, ink, 2.2, true),
      R(192, 72, 336, 152, p.sage, ink, 2.4, 3),
      R(198, 78, 324, 140, p.faceInk, p.paperWhite, 1.0, 2, { fillOpacity: 0.42, strokeOpacity: 0.3 }),
      L(188, 226, 532, 226, p.slateSoft, 4.5, true),
      R(234, 219, 20, 6, p.coralSoft, ink, 1.1, 1),
      L(224, 186, 338, 186, p.paperWhite, 1.5, true, 0.88),
      L(224, 186, 224, 112, p.paperWhite, 1.5, true, 0.88),
      Y('232,174 260,154 286,162 326,122', p.ochre, 2.2, true, true),
      R(378, 112, 110, 68, 'none', p.paperWhite, 1.4, 2, SO(0.72)),
      L(378, 136, 488, 136, p.paperWhite, 1.1, 0.58),
      L(433, 112, 433, 180, p.paperWhite, 1.1, 0.58),
      ...(spec.year < 2000
        ? buildFluorescentTubeNodes(304, 112, p)
        : [
            R(254, 36, 56, 6, p.lamp, ink, 1.2, 2),
            R(410, 36, 56, 6, p.lamp, ink, 1.2, 2),
            L(360, -420, 360, 26, ink, 2.0),
            R(336, 24, 48, 14, p.cardSurface, ink, 1.6, 3),
            C(348, 31, 3.5, p.slate, ink, 1.1),
          ]),
      ...buildWallClock(616, 108, 21, p, ink),
    );
  } else {
    const isBioFuture = spec.year >= 2056;
    nodes.push(
      buildFutureSmartGlassBezel(winRect, p, 4),
      R(190, 68, 340, 158, p.skyBio, p.sage, 2.0, 16, 0.65),
      R(202, 80, 316, 134, 'none', p.sage, 1.2, 10, SD('6 5', 0.7)),
      ...(isBioFuture
        ? [
            // 2056+ bio-age classroom holo-board: botanical cell lattice + ascending longevity curve
            C(292, 146, 32, 'none', p.sage, 1.8),
            P('M 276 122 C 276 138 308 142 308 158 C 308 168 292 174 276 174', 'none', p.coral, 1.8, CAP),
            P('M 308 122 C 308 138 276 142 276 158 C 276 168 292 174 308 174', 'none', p.sage, 1.8, CAP),
          ]
        : [
            C(302, 148, 36, 'none', p.sage, 1.8),
            E(302, 148, 36, 14, 'none', p.coral, 1.4),
          ]),
      Y('374,174 406,144 438,156 486,110', p.coral, 2.4, true, true),
      C(486, 110, 4, p.ochre),
      ...buildFutureCeilingHalo(360, 56, p),
    );
  }

  nodes.push(
    T(40, 264, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(132, 54, 60, p, 11),
            R(12, 42, 38, 12, p.ochreSoft, ink, 1.3, 1),
            R(16, 32, 32, 10, p.cardSurface, ink, 1.2, 1),
            buildAbacusNode(56, 38, 36, 16, p),
            ...(isIndustrialTransition
              ? [
                  // 1966~1974 school desk wooden pencil case & ink bottle (no 1910s kerosene oil lamp)
                  R(98, 47, 24, 7, p.coralSoft, ink, 1.2, 1),
                  R(103, 39, 10, 8, p.slateSoft, ink, 1.1, 1.5),
                  R(105, 36, 6, 3, ink),
                ]
              : [buildKeroseneLampNode(110, 54, p)]),
          ]
        : era === 'future'
          ? [
              // 2027+ future classroom desk: angled holographic slate & floating orbital holo-globe
              ...buildDeskBase(132, 54, 60, p.sageSoft, p, 11),
              R(14, 24, 52, 28, p.skyBio, p.sage, 1.5, 6, 0.8),
              L(22, 34, 48, 34, p.coral, 1.7, true),
              L(22, 42, 56, 42, p.sage, 1.5, true),
              L(40, 52, 40, 54, p.sage, 2.0),
              C(96, 34, 13, p.skyBio, p.sage, 1.4, 0.82),
              E(96, 34, 17, 5, 'none', p.coral, 1.2),
              L(86, 53, 106, 53, p.sage, 2.0, true),
            ]
          : [
              ...buildDeskBase(132, 54, 60, p.ochreSoft, p, 11),
              R(16, 40, 38, 14, p.slateSoft, ink, 1.4, 1.5),
              R(22, 28, 30, 12, p.coralSoft, ink, 1.4, 1.5),
              C(92, 34, 14, p.skyClear, ink, 1.4),
              P('M 84 32 Q 92 26 100 34 Q 92 40 84 32 Z', p.sageSoft),
              L(92, 48, 92, 54, ink, 1.6),
              ...(spec.year >= 2012 ? buildScreenDeviceNodes(111, 37, 15, 17, p, 2.5) : []),
            ]),
    ]),
    T(556, 230, [
      ...(era === 'modern'
        ? [
            R(0, 18, 120, 136, p.slateSoft, ink, 1.8, 2),
            ...[40, 80].map((lx) => L(lx, 18, lx, 154, ink, 1.4)),
            ...[14, 54, 94].map((hx) => L(hx, 34, hx + 12, 34, ink, 1.4, true)),
          ]
        : era === 'future'
          ? [
              R(12, 32, 98, 118, p.sageSoft, p.sage, 1.8, 12, 0.65),
              C(61, 86, 20, p.skyBio, p.sage, 1.5),
              L(32, 122, 90, 122, p.coral, 2.0, true),
            ]
          : [buildHistoricStoveNodes(p)]),
    ]),
  );

  return nodes;
}

function buildOfficeVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isIndustrialTransition = era === 'historic' && spec.year >= 1966;
  const ink = p.ink;
  const tone = resolveVenueMarketTone(spec);
  const reg = regimePalette(tone, p);
  const [boardTrendPts, endDotY, stickyColors, sealCol, tallyCounts] = pickTone(tone, {
    crash: ['12,34 40,42 66,38 98,58', 58, [p.coralSoft, p.coral, p.ochreSoft], p.coral, [2, 1, 1]],
    rate_shock: ['12,56 36,56 44,44 68,44 76,34 98,34', 34, [p.ochre, p.ochreSoft, p.coralSoft], p.ochre, [3, 4, 2]],
    expansion: ['12,56 38,44 64,46 98,26', 26, [p.sageSoft, p.ochreSoft, p.sage], p.sage, [5, 4, 3]],
    steady: ['12,50 38,44 64,46 98,38', 34, [p.ochreSoft, p.coralSoft, p.sageSoft], p.inkSoft, [3, 3, 2]],
  });
  const nodes = buildVenueShellNodes(spec, p, p.inkSoft, era === 'modern' ? 'tiles' : era === 'future' ? 'clean' : 'planks', 314);

  const winRect =
    era === 'historic'
      ? { x: 204, y: 66, w: 312, h: 162, rx: 1 }
      : { x: 178, y: 62, w: 364, h: 172, rx: era === 'future' ? 18 : 3 };
  nodes.push(...buildClippedWindow(winRect, spec, p, clipId));

  if (era === 'historic') {
    nodes.push(
      ...buildHistoricWindowDecor(winRect, spec, p, 3, [308, 412], [148], isIndustrialTransition ? [] : [360]),
      ...(isIndustrialTransition ? buildFluorescentTubeNodes(288, 144, p) : []),
      ...buildHistoricWoodClockNode(98, 126, p),
      // Framed wooden paper ledger & regime tally notice (no modern colorful bar chart)
      T(556, 94, [
        R(0, 0, 108, 68, p.ochreSoft, p.windowFrame, 2.4, 1),
        R(8, 8, 92, 52, p.cardSurface, p.inkSoft, 1.0, 1),
        L(46, 8, 46, 60, p.inkSoft, 0.8, 0.45),
        ...([24, 38, 52] as const).flatMap((ly, rowIdx) => [
          L(14, ly, 94, ly, p.inkSoft, 0.75, 0.38),
          L(16, ly - 7, 38 - rowIdx * 3, ly - 7, p.inkSoft, 1.3, true, 0.65),
          ...Array.from({ length: tallyCounts[rowIdx]! }, (_, ti) =>
            L(54 + ti * 6, ly - 11, 54 + ti * 6, ly - 3, sealCol, 1.4, true, 0.85),
          ),
        ]),
        C(91, 18, 3.8, sealCol, 0.85),
      ]),
    );
  } else if (era === 'modern') {
    nodes.push(
      ...[269, 360, 451].map((mx) => L(mx, 62, mx, 234, ink, mx === 360 ? 1.6 : 1.4, mx === 360 ? 0.65 : 0.55)),
      ...buildModernCeilingLightNodes(spec.year, p, 276, 168, 10),
      T(36, 98, [
        R(0, 0, 114, 72, p.cardSurface, ink, 1.7, 2),
        ...stickyColors.map((col, i) => R(10 + i * 24, 12, 18, 16, col, ink, 1.0)),
        Y(boardTrendPts, reg.main, 2.2, true, true),
        ...(tone !== 'steady' ? [C(98, endDotY, 3.2, reg.main)] : []),
      ]),
    );
  } else {
    const futAccent = tone === 'crash' ? p.coral : p.sage;
    nodes.push(
      buildFutureSmartGlassBezel(winRect, p, 6),
      ...buildFutureCeilingHalo(360, 64, p, futAccent),
      T(34, 104, [
        R(0, 0, 114, 68, p.skyBio, futAccent, 1.6, 10, 0.68),
        Y(boardTrendPts, reg.main, 2.3, true, true),
        L(14, 20, 54, 20, futAccent, 2.0, true),
        C(98, endDotY, 3.4, reg.main),
      ]),
    );
  }

  nodes.push(
    T(28, 260, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(138, 56, 62, p),
            R(10, 38, 42, 18, tone === 'crash' ? p.coralSoft : p.ochreSoft, ink, 1.4, 1),
            L(16, 46, 46, 46, ink, 1.1),
            ...(tone === 'crash' || tone === 'rate_shock'
              ? [R(14, 26, 36, 12, tone === 'crash' ? p.coral : p.ochre, ink, 1.3, 1)]
              : []),
            buildAbacusNode(58, 38, 38, 18, p),
            ...(isIndustrialTransition
              ? buildRotaryPhoneNodes(102, 34, p)
              : [buildKeroseneLampNode(116, 56, p)]),
          ]
        : era === 'modern'
          ? [
              ...buildDeskBase(138, 56, 62, p.ochreSoft, p),
              ...(spec.year < 1985
                ? [
                    // 1975~1984 office: mechanical typewriter & paper sheet (no slim LCD monitor)
                    R(18, 24, 34, 16, p.cardSurface, ink, 1.2, 1),
                    R(10, 38, 50, 18, p.slateSoft, ink, 1.6, 2),
                    L(16, 46, 54, 46, ink, 1.2),
                    L(16, 51, 54, 51, ink, 1.2),
                  ]
                : spec.year < 2005
                  ? buildCrtMonitorNodes(10, 12, 56, 38, p, p.cardSurface, scalePolylinePoints(reg.deskPts, 18, 16, 58, 40, 20, 22, 55, 37), reg.main, 6, 22, 6, 6, 24)
                  : [
                      ...buildMonitorUnit(12, 14, 56, 36, reg.deskPts, reg.main, p, p.cardSurface, ink, 2.5, undefined, 6),
                      ...(spec.year >= 2010 ? buildSmartphoneDockNodes(71, 40, p) : []),
                    ]),
              R(84, 34, 40, 22, p.slateSoft, ink, 1.5, 2),
              L(91, 42, 117, 42, ink, 1.2, true),
              ...(tone === 'crash'
                ? [
                    R(87, 24, 34, 10, p.coralSoft, ink, 1.2, 1.5),
                    R(126, 44, 10, 12, p.cardSurface, ink, 1.2, 1.5),
                    P('M 131 41 Q 129 36 132 33', 'none', p.coral, 1.2, CAP),
                  ]
                : tone === 'rate_shock'
                  ? [R(87, 22, 34, 12, p.ochreSoft, ink, 1.2, 1.5)]
                  : tone === 'expansion'
                    ? [
                        C(129, 44, 6, p.ochre, ink, 1.2),
                        L(129, 50, 129, 56, ink, 1.5),
                      ]
                    : []),
            ]
          : [
              ...buildDeskBase(138, 56, 62, p.sageSoft, p),
              ...buildMonitorUnit(14, 14, 70, 36, reg.deskPts, reg.main, p, p.skyBio, tone === 'crash' ? p.coral : p.sage, 8, 0.72),
              C(106, 40, 11, tone === 'crash' ? p.coralSoft : tone === 'rate_shock' ? p.ochre : p.lamp, reg.main, 1.6),
            ]),
    ]),
    T(556, 224, [
      ...(era === 'historic'
        ? [
            ...buildWoodBox(0, 26, 72, 134, p, 0.46),
            ...([68, 112] as const).map((dy) => L(0, dy, 72, dy, ink, 1.4)),
            ...([46, 90, 134] as const).map((hy) => C(36, hy, 4, p.ochre, ink, 1.2)),
            P('M 88 160 L 84 128 C 84 116 116 116 116 128 L 112 160 Z', p.windowFrame, ink, 1.6, { ...J, fillOpacity: 0.65 }),
            L(86, 124, 114, 124, ink, 1.5),
          ]
        : [
            R(0, 26, 68, 134, era === 'future' ? p.sageSoft : p.slateSoft, ink, 1.8, era === 'future' ? 8 : 2),
            ...[68, 112].map((dy) => L(0, dy, 68, dy, ink, 1.4)),
            ...[46, 90, 134].map((hy) => L(24, hy, 44, hy, ink, 1.8, true)),
            ...(era === 'future' && spec.year >= 2056
              ? buildHydroponicPlanterNodes(80, 72, 42, 160, p, p.sage, 96, 1.6, 0.58, 1)
              : buildPottedPlantNodes(101, 160, p)),
          ]),
    ]),
  );

  return nodes;
}

function buildBioLabVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(spec, p, p.slate, era === 'historic' ? 'planks' : 'clean');

  if (era === 'future') {
    const bioWin = { x: 176, y: 58, w: 368, h: 174, rx: 28 };
    const isBioEpoch = spec.year >= 2056;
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
      R(322, 82, 76, 148, p.skyBio, p.sage, 1.8, 36, 0.78),
      ...[114, 136, 160, 184].map((ry) => L(345, ry, 375, ry, p.ochre, 1.4, true)),
      P('M 342 98 C 342 114 378 120 378 136 C 378 152 342 158 342 174 C 342 188 360 198 378 202', 'none', p.sage, 2.4, CAP),
      P('M 378 98 C 378 114 342 120 342 136 C 342 152 378 158 378 174 C 378 188 360 198 342 202', 'none', p.coral, 2.2, CAP),
      ...buildFutureCeilingHalo(360, 66, p),
    );
  } else {
    const winRect = { x: 204, y: 68, w: 312, h: 156, rx: era === 'modern' ? 4 : 1 };
    const isIndustrialLab = era === 'historic' && spec.year >= 1966;
    nodes.push(
      ...buildClippedWindow(winRect, spec, p, clipId),
      ...(era === 'historic'
        ? [
            ...buildHistoricWindowDecor(winRect, spec, p, 2, [360], [146], isIndustrialLab ? [] : [360]),
            ...(isIndustrialLab ? buildFluorescentTubeNodes(304, 112, p) : []),
          ]
        : [
            ...buildModernCeilingLightNodes(spec.year, p),
            L(360, 68, 360, 224, ink, 1.6, 0.55),
          ]),
      T(46, 94, [
        R(0, 0, 114, 72, era === 'historic' ? p.ochreSoft : p.cardSurface, era === 'historic' ? p.windowFrame : ink, 1.7, era === 'historic' ? 1 : 3),
        C(34, 36, 14, p.sageSoft, p.sage, 1.5),
        C(76, 28, 11, p.coralSoft, p.coral, 1.5),
        C(74, 52, 8, era === 'historic' ? p.ochreSoft : p.skyClear, p.slate, 1.4),
        L(47, 33, 65, 29, ink, 1.4),
        L(46, 42, 66, 50, ink, 1.4),
      ]),
    );
  }

  nodes.push(
    T(28, 258, [
      ...(era === 'historic' ? buildRusticWoodDesk(138, 56, 62, p) : buildDeskBase(138, 56, 62, p.sageSoft, p)),
      P('M 18 56 L 26 30 L 34 30 L 42 56 Z', p.skyBio, ink, 1.5, J),
      P('M 22 44 L 38 44 L 41 55 L 19 55 Z', p.sage, 0.72),
      P('M 48 56 L 54 36 L 60 36 L 66 56 Z', p.coralSoft, ink, 1.4, J),
      ...(era === 'historic' || spec.year < 1985
        ? [
            R(84, 50, 34, 6, era === 'historic' ? p.windowFrame : p.slate, ink, 1.4, 2),
            P('M 106 50 C 118 42 118 24 102 18', 'none', era === 'historic' ? p.ochre : p.slate, 3.0, CAP),
            L(92, 34, 108, 34, ink, 2.2, true),
            P('M 90 12 L 104 20 L 98 30 L 84 22 Z', era === 'historic' ? p.ochre : p.slateSoft, ink, 1.4, J),
            C(108, 36, 3.5, p.ochreSoft, ink, 1.1),
          ]
        : spec.year < 2005
          ? buildCrtMonitorNodes(74, 12, 56, 38, p, p.faceInk, [P('M 83 32 Q 92 21 102 32 T 120 27', 'none', p.sage, 1.9, CAP)], undefined, 6, 20, 5, 5, 24)
          : [
              R(76, 16, 52, 34, p.cardSurface, p.sage, 1.7, 4),
              P('M 84 36 Q 94 22 104 36 T 120 30', 'none', p.coral, 2.0, CAP),
              R(97, 50, 10, 6, ink),
            ]),
    ]),
    T(556, 224, [
      ...(era === 'future'
        ? buildBioPodNodes(p, p.sage, p.skyBio, p.sage, true)
        : buildHistoricBottleCabinet(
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
          )),
    ]),
  );

  return nodes;
}

export function buildWorkVenueNodes(
  location: WorkVenueLocation,
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  clipId: string,
): SvgNode[] {
  switch (location) {
    case 'school':
      return buildSchoolVenue(spec, p, clipId);
    case 'office':
      return buildOfficeVenue(spec, p, clipId);
    case 'market_floor':
      return buildMarketFloorVenue(spec, p, clipId);
    case 'contract_office':
      return buildContractOfficeVenue(spec, p, clipId);
    case 'bio_lab':
      return buildBioLabVenue(spec, p, clipId);
  }
}
