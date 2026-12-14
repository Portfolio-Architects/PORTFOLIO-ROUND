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
  buildContractOfficeVenue,
  buildMarketFloorVenue,
  pickTone,
  regimePalette,
} from './diorama-venues-finance.js';
import {
  buildAbacusNode,
  buildBioPodNodes,
  buildClippedWindow,
  buildDeskBase,
  buildFluorescentTubeNodes,
  buildHistoricBottleCabinet,
  buildHistoricStoveNodes,
  buildHistoricWindowDecor,
  buildHistoricWoodClockNode,
  buildKeroseneLampNode,
  buildMonitorUnit,
  buildPottedPlantNodes,
  buildRotaryPhoneNodes,
  buildRusticWoodDesk,
  buildVenueShellNodes,
  buildWallClock,
  buildWoodBox,
  resolveVenueMarketTone,
} from './diorama-venues-shared.js';

export type WorkVenueLocation = 'school' | 'office' | 'market_floor' | 'contract_office' | 'bio_lab';

function buildSchoolVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const isIndustrialTransition = era === 'historic' && spec.year >= 1966;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    historicRustic: era === 'historic',
    wartime: isWar,
    wainscotY: era === 'modern' ? 298 : undefined,
    wainscotFill: p.wallAlt,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.floorLine,
    floorStyle: era === 'future' ? 'clean' : 'planks',
  });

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
      R(274, 224, 14, 4, p.paperWhite, undefined, undefined, 1),
      ...([108, 132, 156] as const).map((cy, i) => L(226, cy, 322 - i * 18, cy, p.paperWhite, 1.5, true, 0.68)),
      ...([380, 390, 400, 410] as const).map((tx) => L(tx, 114, tx, 142, p.paperWhite, 1.6, true, 0.72)),
      L(375, 136, 416, 120, p.ochre, 1.7, true, 0.8),
      ...([436, 446, 456] as const).map((tx) => L(tx, 114, tx, 142, p.paperWhite, 1.6, true, 0.68)),
      L(376, 176, 466, 176, p.paperWhite, 1.3, true, 0.5),
      // Rustic wooden notice slat board on right wall (x=542..616, 24px clear of stovepipe at x=640)
      G('translate(542, 88)', [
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
      R(378, 112, 110, 68, 'none', p.paperWhite, 1.4, 2, { strokeOpacity: 0.72 }),
      L(378, 136, 488, 136, p.paperWhite, 1.1, false, 0.58),
      L(433, 112, 433, 180, p.paperWhite, 1.1, false, 0.58),
      ...(spec.year < 2000
        ? buildFluorescentTubeNodes(304, 112, p)
        : [
            L(360, -420, 360, 26, ink, 2.0),
            R(336, 24, 48, 14, p.cardSurface, ink, 1.6, 3),
            C(348, 31, 3.5, p.slate, ink, 1.1),
          ]),
      ...buildWallClock(616, 108, 21, p, ink),
    );
  } else {
    nodes.push(
      R(38, 78, 118, 138, 'none', p.sage, 1.2, 11, { strokeOpacity: 0.6 }),
      R(190, 68, 340, 158, p.skyBio, p.sage, 2.0, 16, 0.65),
      R(202, 80, 316, 134, 'none', p.sage, 1.2, 10, { strokeDasharray: '6 5', strokeOpacity: 0.7 }),
      C(302, 148, 36, 'none', p.sage, 1.8),
      E(302, 148, 36, 14, 'none', p.coral, 1.4),
      Y('374,174 406,144 438,156 486,110', p.coral, 2.4, true, true),
      C(486, 110, 4, p.ochre),
      E(360, 30, 56, 7, p.lamp, p.sage, 1.6, 0.72),
    );
  }

  nodes.push(
    G('translate(40, 264)', [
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
        : [
            ...buildDeskBase(132, 54, 60, era === 'future' ? p.sageSoft : p.ochreSoft, p, 11),
            R(16, 40, 38, 14, p.slateSoft, ink, 1.4, 1.5),
            R(22, 28, 30, 12, p.coralSoft, ink, 1.4, 1.5),
            C(92, 34, 14, p.skyClear, ink, 1.4),
            P('M 84 32 Q 92 26 100 34 Q 92 40 84 32 Z', p.sageSoft),
            L(92, 48, 92, 54, ink, 1.6),
          ]),
    ]),
    G('translate(556, 230)', [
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
  const isWar = isKoreanWarYear(spec.year);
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
  const nodes = buildVenueShellNodes(p, {
    historicRustic: era === 'historic',
    wartime: isWar,
    wainscotY: era === 'modern' ? 314 : undefined,
    wainscotFill: p.wallAlt,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.inkSoft,
    floorStyle: era === 'modern' ? 'tiles' : era === 'future' ? 'clean' : 'planks',
  });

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
      G('translate(556, 94)', [
        R(0, 0, 108, 68, p.ochreSoft, p.windowFrame, 2.4, 1),
        R(8, 8, 92, 52, p.cardSurface, p.inkSoft, 1.0, 1),
        L(46, 8, 46, 60, p.inkSoft, 0.8, false, 0.45),
        ...([24, 38, 52] as const).flatMap((ly, rowIdx) => [
          L(14, ly, 94, ly, p.inkSoft, 0.75, false, 0.38),
          L(16, ly - 7, 38 - rowIdx * 3, ly - 7, p.inkSoft, 1.3, true, 0.65),
          ...Array.from({ length: tallyCounts[rowIdx]! }, (_, ti) =>
            L(54 + ti * 6, ly - 11, 54 + ti * 6, ly - 3, sealCol, 1.4, true, 0.85),
          ),
        ]),
        C(91, 18, 3.8, sealCol, undefined, undefined, 0.85),
      ]),
    );
  } else if (era === 'modern') {
    nodes.push(
      ...[269, 360, 451].map((mx) => L(mx, 62, mx, 234, ink, mx === 360 ? 1.6 : 1.4, false, mx === 360 ? 0.65 : 0.55)),
      ...buildFluorescentTubeNodes(276, 168, p, 10, 4),
      G('translate(36, 98)', [
        R(0, 0, 114, 72, p.cardSurface, ink, 1.7, 2),
        ...stickyColors.map((col, i) => R(10 + i * 24, 12, 18, 16, col, ink, 1.0)),
        Y(boardTrendPts, reg.main, 2.2, true, true),
        ...(tone !== 'steady' ? [C(98, endDotY, 3.2, reg.main)] : []),
      ]),
    );
  } else {
    const futAccent = tone === 'crash' ? p.coral : p.sage;
    nodes.push(
      R(184, 68, 352, 160, 'none', p.sage, 1.3, 14, { strokeOpacity: 0.55 }),
      E(360, 28, 64, 7, p.lamp, p.sage, 1.6, 0.72),
      G('translate(34, 104)', [
        R(0, 0, 114, 68, p.skyBio, futAccent, 1.6, 10, 0.6),
        Y(boardTrendPts, reg.main, 2.3, true, true),
        L(14, 20, 54, 20, futAccent, 2.0, true),
        C(98, endDotY, 3.4, reg.main),
      ]),
    );
  }

  nodes.push(
    G('translate(28, 260)', [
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
                  ? [
                      // 1985~2004 office: chunky beige CRT desktop computer
                      R(10, 12, 56, 38, p.wallAlt, ink, 1.75, 3),
                      R(16, 18, 44, 24, p.cardSurface, ink, 1.2, 1.5),
                      Y(reg.deskPts, reg.main, 1.8, true, true),
                      R(27, 50, 22, 6, ink),
                    ]
                  : buildMonitorUnit(12, 14, 56, 36, reg.deskPts, reg.main, p, { standH: 6 })),
              R(78, 34, 46, 22, p.slateSoft, ink, 1.5, 2),
              L(86, 42, 116, 42, ink, 1.2, true),
              ...(tone === 'crash'
                ? [
                    R(82, 24, 38, 10, p.coralSoft, ink, 1.2, 1.5),
                    R(126, 44, 10, 12, p.cardSurface, ink, 1.2, 1.5),
                    P('M 131 41 Q 129 36 132 33', 'none', p.coral, 1.2, CAP),
                  ]
                : tone === 'rate_shock'
                  ? [R(82, 22, 38, 12, p.ochreSoft, ink, 1.2, 1.5)]
                  : tone === 'expansion'
                    ? [
                        C(129, 44, 6, p.ochre, ink, 1.2),
                        L(129, 50, 129, 56, ink, 1.5),
                      ]
                    : []),
            ]
          : [
              ...buildDeskBase(138, 56, 62, p.sageSoft, p),
              ...buildMonitorUnit(14, 14, 70, 36, reg.deskPts, reg.main, p, {
                fill: p.skyBio,
                stroke: tone === 'crash' ? p.coral : p.sage,
                rx: 8,
                fillOpacity: 0.72,
              }),
              C(106, 40, 11, tone === 'crash' ? p.coralSoft : tone === 'rate_shock' ? p.ochre : p.lamp, reg.main, 1.6),
            ]),
    ]),
    G('translate(556, 224)', [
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
            ...buildPottedPlantNodes(101, 160, p),
          ]),
    ]),
  );

  return nodes;
}

function buildBioLabVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isWar = isKoreanWarYear(spec.year);
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    historicRustic: era === 'historic',
    wartime: isWar,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.slate,
    floorStyle: era === 'historic' ? 'planks' : 'clean',
  });

  if (era === 'future') {
    nodes.push(
      ...buildClippedWindow(
        { x: 176, y: 58, w: 368, h: 174, rx: 28 },
        spec,
        p,
        clipId,
        [
          P('M 176 232 Q 268 188 360 206 Q 452 184 544 232 Z', p.sageSoft, p.sage, 1.2, 0.55),
          P('M 192 232 C 192 178 272 178 272 232 Z', p.skylineFar, p.sage, 1.2, 0.6),
          P('M 448 232 C 448 176 528 176 528 232 Z', p.skylineFar, p.sage, 1.2, 0.6),
        ],
        false,
      ),
      R(182, 64, 356, 162, 'none', p.sage, 1.3, 24, { strokeOpacity: 0.6 }),
      R(322, 82, 76, 148, p.skyBio, p.sage, 1.8, 36, 0.72),
      ...[114, 136, 160, 184].map((ry) => L(345, ry, 375, ry, p.ochre, 1.4, true)),
      P('M 342 98 C 342 114 378 120 378 136 C 378 152 342 158 342 174 C 342 188 360 198 378 202', 'none', p.sage, 2.4, CAP),
      P('M 378 98 C 378 114 342 120 342 136 C 342 152 378 158 378 174 C 378 188 360 198 342 202', 'none', p.coral, 2.2, CAP),
      E(360, 28, 66, 7, p.lamp, p.sage, 1.6, 0.78),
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
        : [L(360, 68, 360, 224, ink, 1.6, false, 0.55)]),
      G('translate(46, 94)', [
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
    G('translate(28, 258)', [
      ...(era === 'historic' ? buildRusticWoodDesk(138, 56, 62, p) : buildDeskBase(138, 56, 62, p.sageSoft, p)),
      P('M 18 56 L 26 30 L 34 30 L 42 56 Z', p.skyBio, ink, 1.5, J),
      P('M 22 44 L 38 44 L 41 55 L 19 55 Z', p.sage, undefined, undefined, 0.72),
      P('M 48 56 L 54 36 L 60 36 L 66 56 Z', p.coralSoft, ink, 1.4, J),
      ...(era === 'historic' || spec.year < 1985
        ? [
            R(84, 50, 34, 6, era === 'historic' ? p.windowFrame : p.slate, ink, 1.4, 2),
            P('M 106 50 C 118 42 118 24 102 18', 'none', era === 'historic' ? p.ochre : p.slate, 3.0, CAP),
            L(92, 34, 108, 34, ink, 2.2, true),
            P('M 90 12 L 104 20 L 98 30 L 84 22 Z', era === 'historic' ? p.ochre : p.slateSoft, ink, 1.4, J),
            C(108, 36, 3.5, p.ochreSoft, ink, 1.1),
          ]
        : [
            R(76, 16, 52, 34, p.cardSurface, p.sage, 1.7, 4),
            P('M 84 36 Q 94 22 104 36 T 120 30', 'none', p.coral, 2.0, CAP),
            R(97, 50, 10, 6, ink),
          ]),
    ]),
    G('translate(556, 224)', [
      ...(era === 'historic'
        ? buildHistoricBottleCabinet(
            12, 26, 94, 136,
            [72, 118],
            [
              [24, 46, 16, 26, p.ochreSoft],
              [50, 42, 18, 30, p.sageSoft],
              [78, 50, 16, 22, p.coralSoft],
              [26, 92, 22, 26, p.cardSurface],
              [60, 88, 28, 30, p.ochreSoft],
            ],
            p,
          )
        : era === 'future'
          ? buildBioPodNodes(p, { showBlossom: true })
          : [
              // 1975~2026 modern lab reagent & glassware cabinet (sci-fi bio pod reserved for future era)
              R(12, 26, 94, 136, p.slateSoft, ink, 1.7, 3),
              L(12, 72, 106, 72, ink, 1.4),
              L(12, 118, 106, 118, ink, 1.4),
              R(24, 44, 14, 28, p.skyClear, ink, 1.2, 2),
              R(46, 40, 16, 32, p.sageSoft, ink, 1.2, 2),
              R(72, 48, 18, 24, p.coralSoft, ink, 1.2, 2),
              R(26, 90, 26, 28, p.cardSurface, ink, 1.2, 2),
              R(62, 86, 28, 32, p.skyBio, ink, 1.2, 2),
            ]),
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
