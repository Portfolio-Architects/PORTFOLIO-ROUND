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
  svgSO as SO,
  svgSD as SD,
  svgUrl,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import {
  buildBioLabVenue,
  buildSchoolVenue,
} from './diorama-venues-edu-lab.js';
import {
  buildContractOfficeVenue,
  buildMarketFloorVenue,
  pickTone,
  regimePalette,
} from './diorama-venues-finance.js';
import {
  buildAbacusNode,
  buildClippedWindow,
  buildCrtMonitorNodes,
  buildDeskBase,
  buildFluorescentTubeNodes,
  buildFutureCeilingHalo,
  buildFutureSmartGlassBezel,
  buildGroundShadow,
  buildHistoricWindowDecor,
  buildHistoricWoodClockNode,
  buildHydroponicPlanterNodes,
  buildKeroseneLampNode,
  buildModernCeilingLightNodes,
  buildMonitorUnit,
  buildPottedPlantNodes,
  buildRotaryPhoneNodes,
  buildRusticWoodDesk,
  buildSmartphoneDockNodes,
  buildVenueShellNodes,
  buildWoodBox,
  resolveVenueMarketTone,
  scalePolylinePoints,
  svgT as T,
} from './diorama-venues-shared.js';

export type WorkVenueLocation = 'school' | 'office' | 'market_floor' | 'contract_office' | 'bio_lab';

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
  const nodes = buildVenueShellNodes(
    spec,
    p,
    p.inkSoft,
    era === 'modern' ? 'tiles' : era === 'future' ? 'clean' : 'planks',
    314,
    undefined,
    undefined,
    clipId,
  );
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const screenHalo = svgUrl(clipId, 'screen-halo');
  const charShade = svgUrl(clipId, 'char-shade');
  const glassSheen = svgUrl(clipId, 'glass-sheen');

  const winRect =
    era === 'historic'
      ? { x: 204, y: 66, w: 312, h: 162, rx: 1 }
      : { x: 178, y: 62, w: 364, h: 172, rx: era === 'future' ? 18 : 3 };
  nodes.push(...buildClippedWindow(winRect, spec, p, clipId));

  if (era === 'historic') {
    nodes.push(
      ...buildHistoricWindowDecor(winRect, spec, p, 3, [308, 412], [148], isIndustrialTransition ? [] : [360]),
      L(196, 230, 524, 230, p.windowFrame, 2.8, true),
      L(200, 234, 520, 234, p.faceInk, 1.1, true, 0.16),
      ...(isIndustrialTransition
        ? [
            G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 86, 13, lampHalo, 0.55)]),
            ...buildFluorescentTubeNodes(288, 144, p),
          ]
        : [G({ 'data-il-amb-glow': 'true' }, [E(360, 44, 34, 11, lampHalo, 0.65)])]),
      R(84, 102, 34, 58, p.faceInk, 0.12, 1),
      ...buildHistoricWoodClockNode(98, 126, p),
      // Framed wooden paper ledger & regime tally notice (no modern colorful bar chart)
      R(559, 98, 108, 68, p.faceInk, 0.12, 1),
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
      L(172, 236, 548, 236, ink, 2.2, true),
      L(176, 239.5, 544, 239.5, p.faceInk, 1.0, true, 0.15),
      G({ 'data-il-amb-glow': 'true' }, [E(360, 42, 102, 14, lampHalo, 0.48)]),
      ...buildModernCeilingLightNodes(spec.year, p, 276, 168, 10),
      R(39, 102, 114, 72, p.faceInk, 0.11, 2),
      T(36, 98, [
        R(0, 0, 114, 72, p.cardSurface, ink, 1.7, 2),
        L(4, 74, 110, 74, p.slateSoft, 3.0, true),
        R(18, 70, 12, 3.2, p.coral, ink, 0.7, 0.8),
        R(34, 70, 10, 3.2, p.sage, ink, 0.7, 0.8),
        ...stickyColors.map((col, i) => R(10 + i * 24, 12, 18, 16, col, ink, 1.0)),
        Y(boardTrendPts, reg.main, 2.2, true, true),
        ...(tone !== 'steady' ? [C(98, endDotY, 3.2, reg.main)] : []),
        R(0, 0, 114, 72, glassSheen, 0.32, 2),
      ]),
    );
  } else {
    const futAccent = tone === 'crash' ? p.coral : p.sage;
    nodes.push(
      buildFutureSmartGlassBezel(winRect, p, 6),
      // Futuristic HUD telemetry corner brackets inside smart-glass panorama
      P('M 192 86 L 192 76 L 204 76 M 528 86 L 528 76 L 516 76 M 192 210 L 192 220 L 204 220 M 528 210 L 528 220 L 516 220', 'none', futAccent, 1.4, CAP),
      G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 88, 17, screenHalo, 0.7)]),
      ...buildFutureCeilingHalo(360, 64, p, futAccent),
      G({ 'data-il-amb-glow': 'true' }, [E(91, 138, 72, 44, screenHalo, 0.52)]),
      T(34, 104, [
        R(0, 0, 114, 68, p.skyBio, futAccent, 1.6, 10, 0.72),
        R(6, 6, 102, 56, 'none', futAccent, 0.9, 6, SD('5 4', 0.45)),
        Y(boardTrendPts, reg.main, 2.3, true, true),
        L(14, 20, 54, 20, futAccent, 2.0, true),
        C(98, endDotY, 3.4, reg.main),
        R(0, 0, 114, 68, glassSheen, 0.38, 10),
      ]),
    );
  }

  nodes.push(
    buildGroundShadow(97, 392, 76, 9, p, clipId),
    T(28, 260, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(138, 56, 62, p),
            L(4, 59, 134, 59, p.paperWhite, 0.9, true, 0.25),
            R(10, 38, 42, 18, tone === 'crash' ? p.coralSoft : p.ochreSoft, ink, 1.4, 1),
            L(16, 46, 46, 46, ink, 1.1),
            ...(tone === 'crash' || tone === 'rate_shock'
              ? [R(14, 26, 36, 12, tone === 'crash' ? p.coral : p.ochre, ink, 1.3, 1)]
              : []),
            buildAbacusNode(58, 38, 38, 18, p),
            ...(isIndustrialTransition
              ? buildRotaryPhoneNodes(102, 34, p)
              : [G({ 'data-il-amb-glow': 'true' }, [C(116, 39, 18, lampHalo, 0.6)]), buildKeroseneLampNode(116, 56, p)]),
          ]
        : era === 'modern'
          ? [
              ...buildDeskBase(138, 56, 62, p.ochreSoft, p),
              L(4, 59, 134, 59, p.paperWhite, 1.0, true, 0.35),
              ...(spec.year < 1985
                ? [
                    // 1975~1984 office: mechanical typewriter & paper sheet (no slim LCD monitor)
                    R(18, 24, 34, 16, p.cardSurface, ink, 1.2, 1),
                    L(23, 30, 47, 30, p.inkSoft, 0.9, true, 0.5),
                    R(10, 38, 50, 18, p.slateSoft, ink, 1.6, 2),
                    L(16, 46, 54, 46, ink, 1.2),
                    L(16, 51, 54, 51, ink, 1.2),
                  ]
                : spec.year < 2005
                  ? [
                      G({ 'data-il-amb-glow': 'true' }, [E(38, 30, 36, 24, screenHalo, 0.42)]),
                      ...buildCrtMonitorNodes(10, 12, 56, 38, p, p.cardSurface, scalePolylinePoints(reg.deskPts, 18, 16, 58, 40, 20, 22, 55, 37), reg.main, 6, 22, 6, 6, 24),
                    ]
                  : [
                      G({ 'data-il-amb-glow': 'true' }, [E(40, 31, 38, 24, screenHalo, 0.46)]),
                      ...buildMonitorUnit(12, 14, 56, 36, reg.deskPts, reg.main, p, p.cardSurface, ink, 2.5, undefined, 6),
                      R(12, 14, 56, 36, glassSheen, 0.36, 2.5),
                      ...(spec.year >= 2010 ? buildSmartphoneDockNodes(71, 40, p) : []),
                    ]),
              R(84, 34, 40, 22, p.slateSoft, ink, 1.5, 2),
              L(91, 42, 117, 42, ink, 1.2, true),
              ...(tone === 'crash'
                ? [
                    R(87, 24, 34, 10, p.coralSoft, ink, 1.2, 1.5),
                    R(126, 44, 10, 12, p.cardSurface, ink, 1.2, 1.5),
                    G({ 'data-il-pose-motion': 'mug_steam' }, [
                      P('M 131 41 Q 129 36 132 33', 'none', p.coral, 1.2, CAP),
                    ]),
                  ]
                : tone === 'rate_shock'
                  ? [R(87, 22, 34, 12, p.ochreSoft, ink, 1.2, 1.5)]
                  : tone === 'expansion'
                    ? [
                        C(129, 44, 6, p.ochre, ink, 1.2),
                        L(129, 50, 129, 56, ink, 1.5),
                      ]
                    : [
                        R(126, 44, 10, 12, p.coralSoft, ink, 1.2, 1.5),
                        G({ 'data-il-pose-motion': 'mug_steam' }, [
                          P('M 131 41 Q 130 37 132 34', 'none', p.ochre, 1.0, CAP),
                        ]),
                      ]),
            ]
          : [
              // Sleek cantilevered futuristic floating glass workstation + holographic projection cone
              R(0, 56, 138, 11, p.cardSurface, p.sage, 1.6, 6),
              R(4, 67, 130, 3, p.sage, 0.42, 1.5),
              P('M 24 67 Q 32 98 26 129 L 40 129 Q 38 98 42 67 Z', p.sageSoft, p.sage, 1.4),
              P('M 96 67 Q 100 98 98 129 L 112 129 Q 106 98 114 67 Z', p.sageSoft, p.sage, 1.4),
              L(18, 129, 120, 129, p.sage, 1.5, true, 0.65),
              G({ 'data-il-amb-glow': 'true' }, [E(49, 32, 48, 28, screenHalo, 0.58)]),
              P('M 42 56 L 20 14 L 78 14 L 56 56 Z', p.skyBio, 0.28),
              ...buildMonitorUnit(14, 14, 70, 36, reg.deskPts, reg.main, p, p.skyBio, tone === 'crash' ? p.coral : p.sage, 8, 0.76),
              R(14, 14, 70, 36, glassSheen, 0.38, 8),
              G({ 'data-il-amb-glow': 'true' }, [
                C(106, 40, 18, screenHalo, 0.5),
                C(106, 40, 11, tone === 'crash' ? p.coralSoft : tone === 'rate_shock' ? p.ochre : p.skyBio, reg.main, 1.6),
                E(106, 40, 16, 4.5, 'none', p.sage, 1.15, SO(0.75)),
              ]),
            ]),
    ]),
    buildGroundShadow(592, 386, 42, 7.5, p, clipId),
    buildGroundShadow(657, 386, 24, 6.5, p, clipId),
    T(556, 224, [
      ...(era === 'historic'
        ? [
            ...buildWoodBox(0, 26, 72, 134, p, 0.46),
            R(0, 26, 72, 134, charShade, 0.65, 1),
            ...([68, 112] as const).map((dy) => L(0, dy, 72, dy, ink, 1.4)),
            ...([46, 90, 134] as const).map((hy) => C(36, hy, 4, p.ochre, ink, 1.2)),
            P('M 88 160 L 84 128 C 84 116 116 116 116 128 L 112 160 Z', p.windowFrame, ink, 1.6, { ...J, fillOpacity: 0.65 }),
            L(86, 124, 114, 124, ink, 1.5),
          ]
        : era === 'future'
          ? [
              // Sleek futuristic AI data monolith & translucent hydroponic bio planter (no 1990s metal drawer cabinet)
              R(2, 26, 64, 134, p.cardSurface, p.sage, 1.7, 14),
              R(2, 26, 64, 134, charShade, 0.35, 14),
              R(14, 42, 40, 82, p.skyBio, p.sage, 1.3, 9, 0.78),
              ...[58, 74, 90, 106].map((ly, idx) =>
                L(22, ly, idx % 2 === 0 ? 46 : 38, ly, idx === 0 ? reg.main : p.sage, 2.0, true, 0.85),
              ),
              G({ 'data-il-amb-glow': 'true' }, [C(34, 138, 4.5, reg.main, 0.88)]),
              R(14, 42, 40, 82, glassSheen, 0.36, 9),
              ...buildHydroponicPlanterNodes(
                80,
                72,
                42,
                160,
                p,
                p.sage,
                96,
                1.6,
                0.58,
                spec.year >= 2056 ? 1 : 2,
              ),
            ]
          : [
              R(0, 26, 68, 134, p.slateSoft, ink, 1.8, 2),
              R(0, 26, 68, 134, charShade, 0.6, 2),
              ...[68, 112].map((dy) => L(0, dy, 68, dy, ink, 1.4)),
              ...[46, 90, 134].map((hy) => L(24, hy, 44, hy, ink, 1.8, true)),
              ...[36, 80, 124].map((ly) => R(24, ly, 20, 6, p.cardSurface, ink, 0.85, 1, 0.78)),
              ...buildPottedPlantNodes(101, 160, p),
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
