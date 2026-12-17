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
  buildClippedWindow,
  buildCrtMonitorNodes,
  buildDeskBase,
  buildFluorescentTubeNodes,
  buildFutureCeilingHalo,
  buildFutureSmartGlassBezel,
  buildGroundShadow,
  buildHanokDeedFrameNodes,
  buildHistoricWindowDecor,
  buildModernCeilingLightNodes,
  buildMonitorUnit,
  buildRotaryPhoneNodes,
  buildRusticWoodDesk,
  buildScreenDeviceNodes,
  buildSmartphoneDockNodes,
  buildUrbanHouseDeedNodes,
  buildVenueShellNodes,
  buildWoodBox,
  resolveVenueMarketTone,
  scalePolylinePoints,
  svgT as T,
  type VenueMarketTone,
} from './diorama-venues-shared.js';

export function pickTone<T>(tone: VenueMarketTone, map: Record<VenueMarketTone, T>): T {
  return map[tone];
}

export function regimePalette(
  tone: VenueMarketTone,
  p: DioramaPalette,
): { main: string; sub: string; deskPts: string; deskAltPts: string; pedPts: string } {
  return pickTone(tone, {
    crash: { main: p.coral, sub: p.coralSoft, deskPts: '18,18 30,28 44,24 58,40', deskAltPts: '82,20 96,30 110,27 122,40', pedPts: '42,24 54,34 68,30 82,46' },
    rate_shock: { main: p.ochre, sub: p.coral, deskPts: '18,38 28,38 34,29 46,29 50,20 58,20', deskAltPts: '82,36 94,36 100,28 112,28 122,22', pedPts: '42,44 52,44 58,34 70,34 74,24 82,24' },
    expansion: { main: p.sage, sub: p.ochre, deskPts: '18,40 30,30 44,33 58,16', deskAltPts: '82,38 96,28 110,30 122,18', pedPts: '42,46 54,34 68,36 82,22' },
    steady: { main: p.sage, sub: p.ochre, deskPts: '18,34 32,28 44,32 58,24', deskAltPts: '82,34 96,28 110,32 122,26', pedPts: '42,40 54,34 68,36 82,28' },
  });
}

/** 1975~1987 pre-computerization KRX trading floor handwritten chalk & wooden stock quotation board. */
function buildPre1988ManualMarketBoard(tone: VenueMarketTone, p: DioramaPalette, clipId: string): SvgNode[] {
  const [dirs, barLevels, headerCol] = pickTone(tone, {
    expansion: [[1, 1, 1, 0, 1], [38, 46, 52, 34, 56], p.sage],
    steady: [[1, 0, -1, 1, 0], [32, 28, 26, 34, 30], p.ochre],
    rate_shock: [[0, 0, -1, 0, -1], [24, 34, 42, 48, 54], p.ochre],
    crash: [[-1, -1, -1, 0, -1], [50, 40, 32, 26, 18], p.coral],
  });
  const colXs = [120, 222, 324, 426, 528] as const;
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  return [
    G({ 'data-il-manual-quote-board': 'true' }, [
      G({ 'data-il-amb-glow': 'true' }, [
        E(258, 34, 68, 12, lampHalo, 0.54),
        E(462, 34, 68, 12, lampHalo, 0.54),
      ]),
      ...buildFluorescentTubeNodes(204, 108, p),
      ...buildFluorescentTubeNodes(408, 108, p),
      R(108, 62, 512, 174, p.faceInk, 0.14, 2),
      R(104, 58, 512, 174, p.sage, p.windowFrame, 5.2, 2),
      R(109, 63, 502, 164, p.faceInk, p.paperWhite, 1.0, 1, { fillOpacity: 0.62, strokeOpacity: 0.28 }),
      E(270, 146, 92, 28, p.paperWhite, 0.05),
      E(468, 150, 82, 24, p.paperWhite, 0.045),
      R(109, 63, 502, 22, p.windowFrame, 0.34),
      L(109, 85, 611, 85, p.ochreSoft, 1.3, 0.62),
      ...[122, 158, 194].map((ry) => L(112, ry, 608, ry, p.paperWhite, 0.9, 0.24)),
      ...[206, 308, 410, 512].map((vx) => L(vx, 63, vx, 227, p.windowFrame, 2.2)),
      L(98, 234, 622, 234, p.windowFrame, 5.2, true),
      L(102, 237.5, 618, 237.5, p.faceInk, 1.2, true, 0.18),
      R(146, 226, 24, 7, p.ochreSoft, p.ink, 1.1, 1),
      R(180, 229, 14, 3.5, p.paperWhite),
      R(200, 229, 12, 3.5, p.coralSoft),
      ...colXs.flatMap((cx, i) => {
        const dir = dirs[i]!;
        const yMark = 186 - barLevels[i]!;
        const markCol = dir > 0 ? p.sage : dir < 0 ? p.coral : p.ochre;
        const plaqueCol = dir > 0 ? p.sageSoft : dir < 0 ? p.coralSoft : p.ochreSoft;
        const dirGlyph =
          dir > 0
            ? P(`M ${cx + 52} ${yMark + 4} L ${cx + 58} ${yMark - 6} L ${cx + 64} ${yMark + 4} Z`, markCol, p.paperWhite, 0.85, J)
            : dir < 0
              ? P(`M ${cx + 52} ${yMark - 5} L ${cx + 64} ${yMark - 5} L ${cx + 58} ${yMark + 5} Z`, markCol, p.paperWhite, 0.7, J)
              : L(cx + 52, yMark, cx + 64, yMark, markCol, 2.4, true);
        return [
          L(cx + 8, 74, cx + 48, 74, headerCol, 2.2, true, 0.92),
          L(cx + 6, yMark, cx + 42, yMark, p.paperWhite, 2.0, true, 0.9),
          L(cx + 6, yMark + 11, cx + 34, yMark + 11, p.paperWhite, 1.4, true, 0.58),
          ...(tone === 'crash' ? [L(cx + 6, 104, cx + 44, 108, p.coralSoft, 1.3, true, 0.68)] : []),
          dirGlyph,
          R(cx + 8, 202, 58, 19, p.faceInk, 0.18, 1.5),
          R(cx + 6, 200, 58, 19, plaqueCol, p.windowFrame, 1.3, 1.5, 0.9),
          L(cx + 15, 209.5, cx + 54, 209.5, dir < 0 ? p.faceInk : p.ink, 1.8, true, 0.88),
        ];
      }),
    ]),
  ];
}

export function buildMarketFloorVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isIndustrialTransition = era === 'historic' && spec.year >= 1966;
  const isPreComputerFloor = era === 'modern' && spec.year < 1988;
  const isBioEpoch = spec.year >= 2056;
  const ink = p.ink;
  const tone = resolveVenueMarketTone(spec);
  const reg = regimePalette(tone, p);
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const screenHalo = svgUrl(clipId, 'screen-halo');
  const charShade = svgUrl(clipId, 'char-shade');
  const glassSheen = svgUrl(clipId, 'glass-sheen');
  const nodes = buildVenueShellNodes(
    spec,
    p,
    p.slate,
    era === 'historic' ? 'planks' : era === 'future' ? 'clean' : 'tiles',
    undefined,
    undefined,
    undefined,
    clipId,
  );

  if (era === 'historic') {
    const clerestory = { x: 26, y: 70, w: 82, h: 102, rx: 1 };
    const [tallyHeights, tagCols] = pickTone(tone, {
      crash: [[52, 42, 30, 24, 16], [p.coral, p.ochre, p.coral, p.coral, p.coral]],
      rate_shock: [[18, 26, 36, 46, 56], [p.ochre, p.ochre, p.ochre, p.coral, p.coral]],
      expansion: [[22, 32, 40, 50, 62], [p.sage, p.ochre, p.sage, p.ochre, p.sage]],
      steady: [[34, 28, 36, 30, 34], [p.ochreSoft, p.sage, p.ochreSoft, p.sage, p.ochreSoft]],
    });
    nodes.push(
      ...buildClippedWindow(clerestory, spec, p, clipId),
      ...buildHistoricWindowDecor(clerestory, spec, p, 2, [[67, 1.8]], [121], isIndustrialTransition ? [] : [236, 484]),
      L(22, 174, 112, 174, p.windowFrame, 2.8, true),
      ...(isIndustrialTransition
        ? [
            G({ 'data-il-amb-glow': 'true' }, [
              E(258, 34, 68, 12, lampHalo, 0.56),
              E(462, 34, 68, 12, lampHalo, 0.56),
            ]),
            ...buildFluorescentTubeNodes(204, 108, p),
            ...buildFluorescentTubeNodes(408, 108, p),
          ]
        : [
            G({ 'data-il-amb-glow': 'true' }, [
              E(236, 44, 34, 11, lampHalo, 0.65),
              E(484, 44, 34, 11, lampHalo, 0.65),
            ]),
          ]),
      // Wooden quotation chalkboard with drop shadow, chalk dust & hanging wooden price plaques (zero digital polyline)
      R(132, 64, 464, 168, p.faceInk, 0.14, 2),
      R(128, 60, 464, 168, p.faceInk, p.windowFrame, 5.2, 2),
      E(282, 134, 86, 24, p.paperWhite, 0.055),
      E(458, 140, 74, 22, p.paperWhite, 0.045),
      ...[100, 140, 180].map((gy) => L(136, gy, 584, gy, p.ochreSoft, 1.0, 0.32)),
      ...[220, 312, 404, 496].map((gx) => L(gx, 66, gx, 222, p.ochreSoft, 1.0, 0.35)),
      L(122, 231, 598, 231, p.windowFrame, 4.8, true),
      R(154, 224, 20, 6, p.ochreSoft, ink, 1.0, 1),
      R(182, 226, 12, 3.5, p.paperWhite),
      ...([158, 250, 342, 434, 526] as const).flatMap((bx, i) => {
        const y = 172 - tallyHeights[i]!;
        return [
          L(bx + 6, y, bx + 28, y, p.paperWhite, 1.8, true, 0.78),
          L(bx + 10, y + 10, bx + 24, y + 10, p.paperWhite, 1.2, true, 0.45),
          R(bx + 2, 190, 34, 22, p.faceInk, 0.22, 1.5),
          R(bx, 188, 34, 22, tagCols[i]!, p.windowFrame, 1.2, 1.5, 0.88),
          C(bx + 17, 193, 1.5, p.faceInk),
        ];
      }),
      L(90, 270, 630, 270, p.faceInk, 1.5, true, 0.16),
      L(90, 266, 630, 266, p.windowFrame, 4.4, true),
      L(94, 264.5, 626, 264.5, p.paperWhite, 0.9, true, 0.2),
      ...[140, 240, 480, 580].map((rx) => L(rx, 266, rx, 346, p.windowFrame, 3.2)),
    );
  } else if (isPreComputerFloor) {
    nodes.push(...buildPre1988ManualMarketBoard(tone, p, clipId));
  } else if (era === 'modern') {
    const [centerLine, endY, barHeights, barCols, tickCols, lampCol, candleYs, upMask] = pickTone(tone, {
      crash: ['296,92 326,114 352,108 386,144 424,164', 164, [44, 34, 24, 30, 18], [p.ochre, p.coral, p.coral, p.coral, p.coral], [p.coral, p.coral, p.coral, p.ochre, p.coral, p.coral, p.coral], p.coral, [90, 98, 106, 114, 122, 130], 0b001001],
      rate_shock: ['296,158 326,158 334,136 364,136 372,114 402,114 410,94 424,94', 94, [18, 26, 36, 46, 56], [p.ochre, p.ochre, p.ochre, p.coral, p.coral], [p.ochre, p.coral, p.ochre, p.coral, p.ochre, p.coral, p.ochre], p.ochre, [130, 116, 130, 116, 116, 102], 0b101010],
      expansion: ['296,162 326,142 356,146 390,108 424,86', 86, [26, 36, 42, 52, 62], [p.sage, p.ochre, p.sage, p.ochre, p.sage], [p.sage, p.sage, p.sage, p.sage, p.sage, p.ochre, p.sage], p.sage, [142, 133, 124, 115, 106, 97], 0b111011],
      steady: ['296,138 328,128 358,136 392,122 424,126', 126, [42, 34, 24, 38, 30], [p.ochre, p.coral, p.ochre, p.coral, p.ochre], [p.sage, p.coral, p.sage, p.coral, p.sage, p.coral, p.sage], p.ochre, [124, 114, 104, 124, 114, 104], 0b101101],
    });
    nodes.push(
      G({ 'data-il-amb-glow': 'true' }, [
        E(360, 148, 286, 102, tone === 'crash' || tone === 'rate_shock' ? lampHalo : screenHalo, 0.36),
      ]),
      R(106, 62, 516, 174, p.faceInk, 0.14, 5),
      R(102, 58, 516, 174, p.faceInk, ink, 2.6, 5),
      ...[116, 284, 452].flatMap((sx) => [
        R(sx, 72, 152, 108, p.slate, 0.28, 2),
        L(sx + 6, 108, sx + 146, 108, p.paperWhite, 0.7, 0.14),
        L(sx + 6, 144, sx + 146, 144, p.paperWhite, 0.7, 0.14),
      ]),
      ...[132, 156, 180, 204, 228, 250].map((cx, i) => {
        const up = Boolean(upMask & (1 << i));
        const h = 18 + (i % 3) * 12;
        const y = candleYs[i]!;
        const col = tone === 'rate_shock' && !up ? p.ochre : up ? p.sage : p.coral;
        return G('', [L(cx, y - 7, cx, y + h + 7, col, 1.5, true), R(cx - 5, y, 10, h, col, null, 1)]);
      }),
      Y(centerLine, reg.main, 3.0, true, true),
      G({ 'data-il-amb-twinkle': 'a' }, [C(424, endY, 4.2, reg.main)]),
      ...[468, 496, 524, 552, 580].map((bx, i) => R(bx, 170 - barHeights[i]!, 16, barHeights[i]!, barCols[i]!, null, 1.5)),
      R(116, 194, 488, 24, p.slate, 0.24, 2),
      ...[128, 192, 264, 336, 408, 480, 548].map((tx, i) =>
        i % 3 === 0
          ? G({ 'data-il-amb-twinkle': i === 0 ? 'a' : 'b' }, [R(tx, 201, 42, 10, tickCols[i]!, 0.9, 2)])
          : R(tx, 201, 42, 10, tickCols[i]!, 0.88, 2),
      ),
      R(102, 58, 516, 174, glassSheen, 0.22, 5),
      G({ 'data-il-amb-glow': 'true' }, [
        ...[220, 360, 500].map((lx) => E(lx, 36, 36, 11, lampHalo, 0.52)),
      ]),
      L(160, 26, 560, 26, ink, 2.2, true),
      ...[220, 360, 500].map((lx) => C(lx, 32, 6, lampCol, ink, 1.3)),
    );
  } else {
    // All 4 holographic market curves stay mathematically strictly inside dome M 104 226 C 118 42 602 42 616 226 Z
    const [holoLine, holoEndX, holoEndY] = pickTone(tone, {
      crash: ['196,154 256,166 320,158 392,188 458,178 518,204', 518, 204],
      rate_shock: ['188,200 248,200 268,178 344,178 366,154 440,154 462,138 506,138', 506, 138],
      expansion: ['188,202 252,174 318,180 392,140 458,148 504,132', 504, 132],
      steady: ['188,176 264,164 344,172 428,154 516,160', 516, 160],
    });
    const futAccent = tone === 'crash' ? p.coral : isBioEpoch ? p.sage : p.slate;
    const domeStroke = tone === 'crash' ? p.coral : p.sage;
    nodes.push(
      G({ 'data-il-amb-glow': 'true' }, [
        E(360, 34, 92, 16, screenHalo, 0.68),
        E(360, 158, 240, 86, screenHalo, 0.48),
      ]),
      P('M 104 226 C 118 42 602 42 616 226 Z', isBioEpoch ? p.skyBio : p.slateSoft, domeStroke, 2.0, 0.6),
      P('M 146 224 C 166 86 554 86 574 224', 'none', reg.main, 1.5, SD('8 6', 0.75)),
      L(156, 206, 564, 206, domeStroke, 0.9, 0.36),
      L(184, 170, 536, 170, domeStroke, 0.9, 0.28),
      ...(isBioEpoch
        ? [
            P('M 206 146 Q 360 98 514 146', 'none', p.sage, 1.5, SD('4 5', 0.62)),
            G({ 'data-il-amb-mote': 'a' }, [C(232, 136, 2.0, p.coralSoft, 0.7), C(488, 134, 2.0, p.paperWhite, 0.65)]),
            // Bio-epoch flanking eco-capital equilibrium rings
            T(30, 108, [
              C(30, 34, 26, p.skyBio, p.sage, 1.5, 0.74),
              C(30, 34, 15, 'none', reg.main, 1.4, SD('5 3')),
              C(30, 34, 4.5, p.coralSoft, p.coral, 1.0),
            ]),
            T(630, 108, [
              C(30, 34, 26, p.skyBio, p.sage, 1.5, 0.74),
              L(30, 48, 30, 22, p.sage, 1.7, true),
              E(23, 35, 6, 3, p.sage, ink, 0.8),
              E(37, 29, 6, 3, p.sage, ink, 0.8),
            ]),
          ]
        : [
            // AI-epoch flanking algorithmic orderbook telemetry slats
            T(24, 104, [
              R(0, 0, 62, 72, p.slateSoft, p.sage, 1.5, 8, 0.72),
              ...[16, 30, 44, 58].map((ly, i) => L(10, ly, i % 2 === 0 ? 50 : 38, ly, i === 0 ? reg.main : p.sage, 2.0, true)),
              R(0, 0, 62, 72, glassSheen, 0.34, 8),
            ]),
            T(634, 104, [
              R(0, 0, 62, 72, p.slateSoft, p.slate, 1.5, 8, 0.72),
              ...[16, 30, 44, 58].map((ly, i) => L(12, ly, i % 2 === 0 ? 44 : 52, ly, i === 2 ? reg.main : p.coral, 1.8, true)),
              R(0, 0, 62, 72, glassSheen, 0.34, 8),
            ]),
          ]),
      Y(holoLine, reg.main, 3.1, true, true),
      G({ 'data-il-amb-twinkle': 'a' }, [C(holoEndX, holoEndY, 4.6, reg.main)]),
      P('M 192 152 Q 360 108 528 152', 'none', reg.sub, 1.6, SD('5 5', 0.72)),
      P('M 104 226 C 118 42 602 42 616 226 Z', glassSheen, 0.28),
      R(102, 225, 516, 7, p.cardSurface, domeStroke, 1.4, 3.5),
      ...buildFutureCeilingHalo(360, 74, p, futAccent),
    );
  }

  const isEarlyModern = era === 'modern' && spec.year < 1985;
  const isCrtEra = era === 'modern' && spec.year >= 1985 && spec.year < 2005;
  const isFut = era === 'future';
  const mFill = isFut ? p.skyBio : p.cardSurface;
  const mStroke = isFut ? (tone === 'crash' ? p.coral : p.sage) : ink;
  const mRx = isFut ? 8 : 2;
  const mOp = isFut ? 0.74 : undefined;
  nodes.push(
    buildGroundShadow(96, 392, 78, 9, p, clipId),
    T(24, 262, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(142, 56, 60, p),
            L(4, 59, 138, 59, p.paperWhite, 0.9, true, 0.25),
            ...(isIndustrialTransition
              ? [
                  // 1966~1974 Myeongdong bill/brokerage desk: black rotary telephone + abacus + quotation ledgers (zero stock charts)
                  ...buildRotaryPhoneNodes(14, 34, p),
                ]
              : [
                  // Pre-1966 brass balance scale (양팔 저울)
                  L(28, 56, 28, 24, p.ochre, 2.2, true),
                  L(16, 56, 40, 56, p.windowFrame, 2.6, true),
                  L(12, tone === 'crash' ? 30 : 24, 44, tone === 'crash' ? 22 : 28, p.ochre, 1.8, true),
                  C(28, 24, 2.2, p.paperWhite, 0.65),
                  P(tone === 'crash' ? 'M 6 39 Q 12 45 18 39 Z' : 'M 6 34 Q 12 40 18 34 Z', p.ochreSoft, ink, 1.1, J),
                  P(tone === 'crash' ? 'M 38 32 Q 44 38 50 32 Z' : 'M 38 37 Q 44 43 50 37 Z', p.ochreSoft, ink, 1.1, J),
                ]),
            buildAbacusNode(54, 38, 38, 18, p),
            R(98, 42, 34, 14, p.ochreSoft, ink, 1.4, 1),
            L(102, 49, 128, 49, p.windowFrame, 1.0, 0.6),
            R(102, 31, 28, 11, tone === 'crash' ? p.coral : p.coralSoft, ink, 1.3, 1),
            ...(tone === 'crash' || tone === 'rate_shock'
              ? [R(105, 21, 22, 10, tone === 'crash' ? p.coralSoft : p.ochre, ink, 1.2, 1)]
              : []),
          ]
        : [
            ...(isFut
              ? [
                  R(0, 56, 142, 11, p.cardSurface, p.sage, 1.6, 6),
                  R(4, 67, 134, 3, isBioEpoch ? p.sage : p.slate, 0.42, 1.5),
                  P('M 22 67 Q 30 98 24 127 L 38 127 Q 36 98 40 67 Z', isBioEpoch ? p.sageSoft : p.slateSoft, p.sage, 1.4),
                  P('M 100 67 Q 104 98 102 127 L 116 127 Q 110 98 118 67 Z', isBioEpoch ? p.sageSoft : p.slateSoft, p.sage, 1.4),
                ]
              : [
                  ...buildDeskBase(era === 'modern' && spec.year >= 2010 ? 150 : 142, 56, 60, p.slateSoft, p),
                  L(4, 59, era === 'modern' && spec.year >= 2010 ? 146 : 138, 59, p.paperWhite, 0.95, true, 0.35),
                ]),
            ...(isEarlyModern
              ? [
                  // 1975~1984 trading desk: order ledger, rotary phone & analog ticker box (no slim flat monitors)
                  R(10, 38, 46, 18, p.ochreSoft, ink, 1.5, 1.5),
                  L(16, 47, 50, 47, ink, 1.1),
                  R(62, 30, 32, 4.5, p.faceInk, ink, 1.1, 2),
                  R(64, 34, 28, 22, p.faceInk, ink, 1.5, 3),
                  C(78, 46, 6, p.ochreSoft, ink, 1.1),
                  R(98, 24, 36, 32, p.wallAlt, ink, 1.6, 2),
                  R(98, 24, 36, 32, charShade, 0.42, 2),
                  R(103, 29, 26, 18, p.faceInk, ink, 1.1, 1),
                ]
              : isCrtEra
                ? [
                    G({ 'data-il-amb-glow': 'true' }, [E(70, 30, 62, 22, screenHalo, 0.42)]),
                    ...buildCrtMonitorNodes(10, 12, 56, 36, p, p.faceInk, scalePolylinePoints(reg.deskPts, 18, 16, 58, 40, 19, 20, 57, 36), reg.main, 8, 20, 5, 4, 25, 4),
                    ...buildCrtMonitorNodes(74, 14, 56, 34, p, p.faceInk, scalePolylinePoints(reg.deskAltPts, 82, 18, 122, 40, 83, 21, 121, 37), reg.sub, 8, 20, 5, 4, 23, 4),
                  ]
                : [
                    G({ 'data-il-amb-glow': 'true' }, [E(70, 30, 64, 24, screenHalo, isFut ? 0.54 : 0.4)]),
                    ...buildMonitorUnit(10, 12, 56, 36, reg.deskPts, reg.main, p, mFill, mStroke, mRx, mOp, 8, isFut),
                    R(10, 12, 56, 36, glassSheen, 0.34, mRx),
                    ...buildMonitorUnit(74, 14, 56, 34, reg.deskAltPts, reg.sub, p, mFill, isFut ? p.sage : ink, mRx, mOp, 8, isFut),
                    R(74, 14, 56, 34, glassSheen, 0.34, mRx),
                    ...(era === 'modern' && spec.year >= 2010 ? buildSmartphoneDockNodes(135, 40, p) : []),
                  ]),
          ]),
    ]),
    buildGroundShadow(628, 390, 48, 8, p, clipId),
    T(566, 256, [
      ...(era === 'historic'
        ? [
            ...buildWoodBox(24, 54, 76, 78, p, 0.5),
            R(24, 54, 76, 78, charShade, 0.55, 1),
            P('M 42 54 C 42 26 82 26 82 54 Z', p.ochre, ink, 1.8, J),
            P('M 48 48 Q 52 34 62 32', 'none', p.paperWhite, 1.2, { strokeLinecap: 'round', strokeOpacity: 0.55 }),
            C(62, 24, 5, tone === 'crash' ? p.coral : p.ochre, ink, 1.3),
            ...(tone === 'expansion'
              ? [L(44, 18, 36, 12, p.ochre, 1.8, true), L(80, 18, 88, 12, p.ochre, 1.8, true)]
              : []),
          ]
        : [
            R(24, 54, 76, 78, era === 'future' ? (isBioEpoch ? p.sageSoft : p.slateSoft) : p.slateSoft, era === 'future' ? p.sage : ink, 1.8, era === 'future' ? 10 : 2),
            R(24, 54, 76, 78, charShade, 0.45, era === 'future' ? 10 : 2),
            ...(isEarlyModern
              ? [
                  // 1975~1984 analog paper-tape quotation ticker stand (zero flat-panel monitor)
                  R(38, 22, 48, 32, p.wallAlt, ink, 1.7, 3),
                  R(44, 28, 36, 12, p.cardSurface, ink, 1.2, 1.5),
                  L(48, 34, 76, 34, reg.main, 1.8, true),
                  P('M 54 44 Q 62 50 74 46', 'none', p.ochre, 2.2, CAP),
                ]
              : isCrtEra
                ? [
                    G({ 'data-il-amb-glow': 'true' }, [E(62, 36, 34, 22, screenHalo, 0.42)]),
                    ...buildCrtMonitorNodes(34, 18, 56, 36, p, p.faceInk, reg.pedPts, reg.main, 0, 22, 5, 4, 26, 4),
                  ]
                : [
                    G({ 'data-il-amb-glow': 'true' }, [E(62, 36, 36, 24, screenHalo, isFut ? 0.54 : 0.4)]),
                    ...buildMonitorUnit(34, 18, 56, 36, reg.pedPts, reg.main, p, isFut ? p.skyBio : p.faceInk, mStroke, mRx, mOp),
                    R(34, 18, 56, 36, glassSheen, 0.34, mRx),
                  ]),
          ]),
    ]),
  );

  return nodes;
}

export function buildContractOfficeVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const isIndustrialTransition = era === 'historic' && spec.year >= 1966;
  const isBioEpoch = spec.year >= 2056;
  const ink = p.ink;
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const screenHalo = svgUrl(clipId, 'screen-halo');
  const charShade = svgUrl(clipId, 'char-shade');
  const glassSheen = svgUrl(clipId, 'glass-sheen');
  const nodes = buildVenueShellNodes(
    spec,
    p,
    p.inkSoft,
    era === 'future' ? 'clean' : 'planks',
    284,
    undefined,
    undefined,
    clipId,
  );

  const winRect = { x: 214, y: 68, w: 292, h: 158, rx: era === 'future' ? 16 : era === 'historic' ? 1 : 3 };
  const [bpFill, bpStroke, bpSw, bpRx, bpOp, bpInFill, bpInStroke, bpInRx, bpInOp] =
    era === 'historic'
      ? [p.ochreSoft, p.windowFrame, 2.2, 1, undefined, p.cardSurface, p.inkSoft, 1, 0.8]
      : era === 'future'
        ? [isBioEpoch ? p.skyBio : p.slateSoft, p.sage, 1.8, 10, 0.68, p.cardSurface, p.sage, 6, 0.45]
        : [p.cardSurface, ink, 1.8, 3, undefined, p.slateSoft, p.slate, 1, 0.45];
  nodes.push(
    ...buildClippedWindow(winRect, spec, p, clipId),
    L(208, 228, 512, 228, era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : ink, 2.2, true),
    L(212, 231.5, 508, 231.5, p.faceInk, 1.0, true, 0.14),
    ...(era === 'historic'
      ? [
          ...buildHistoricWindowDecor(
            winRect,
            spec,
            p,
            2,
            [[360, 2.4], [287, 1.3], [433, 1.3]],
            [147],
            isIndustrialTransition ? [] : [360],
          ),
          ...(isIndustrialTransition
            ? [
                G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 72, 12, lampHalo, 0.56)]),
                ...buildFluorescentTubeNodes(304, 112, p),
              ]
            : [G({ 'data-il-amb-glow': 'true' }, [E(360, 44, 34, 11, lampHalo, 0.65)])]),
        ]
      : era === 'future'
        ? [
            buildFutureSmartGlassBezel(winRect, p, 5),
            P('M 226 88 L 226 78 L 238 78 M 494 88 L 494 78 L 482 78', 'none', isBioEpoch ? p.sage : p.slate, 1.3, CAP),
            G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 76, 16, screenHalo, 0.66)]),
            ...buildFutureCeilingHalo(360, 56, p, isBioEpoch ? p.sage : p.slate),
          ]
        : [
            G({ 'data-il-amb-glow': 'true' }, [E(360, 40, 82, 13, lampHalo, 0.48)]),
            ...buildModernCeilingLightNodes(spec.year, p),
            L(360, 68, 360, 226, ink, 1.5, 0.55),
          ]),
    // Left wall blueprint / cadastral map / holographic floorplan
    ...(era === 'future' ? [G({ 'data-il-amb-glow': 'true' }, [E(105, 128, 72, 48, screenHalo, 0.45)])] : []),
    T(44, 86, [
      ...(era !== 'future' ? [R(2, 3, 122, 84, p.faceInk, 0.11, bpRx)] : []),
      R(0, 0, 122, 84, bpFill, bpStroke, bpSw, bpRx, bpOp),
      R(10, 10, 102, 64, bpInFill, bpInStroke, 1.1, bpInRx, bpInOp),
      ...(era === 'historic' ? [R(10, 10, 102, 64, charShade, 0.25, 1)] : []),
      L(10, 40, 112, 40, bpInStroke, 1.1),
      L(58, 10, 58, 74, bpInStroke, 1.1),
      C(32, 25, 7, 'none', p.coral, 2.0),
      L(39, 25, 52, 25, p.coral, 2.0, true),
      R(68, 48, 32, 18, era === 'future' ? p.sageSoft : p.ochreSoft, era === 'future' ? p.sage : ink, 1.1, era === 'future' ? 4 : undefined),
      ...(era !== 'historic' ? [R(0, 0, 122, 84, glassSheen, 0.34, bpRx)] : []),
    ]),
    // Right wall residence deed / property showcase / holographic residence deed
    ...(era === 'future' ? [G({ 'data-il-amb-glow': 'true' }, [E(628, 143, 62, 46, screenHalo, 0.45)])] : []),
    T(576, 104, [
      ...(era !== 'future'
        ? [
            P('M 36 0 L 52 -10 L 68 0', 'none', p.inkSoft, 1.1, { strokeLinecap: 'round', strokeOpacity: 0.5 }),
            C(52, -10, 2, p.ochre, ink, 0.8),
            R(2, 3, 104, 78, p.faceInk, 0.11, era === 'historic' ? 1.5 : 3),
          ]
        : []),
      ...(era === 'historic' && !isIndustrialTransition
        ? buildHanokDeedFrameNodes(104, 78, p)
        : isIndustrialTransition
          ? buildUrbanHouseDeedNodes(104, 78, p)
          : era === 'future'
            ? [
                // 2027+ holographic residence deed panel (curved AI tower 2027~2055 / bio-dome sanctuary 2056+)
                R(0, 0, 104, 78, isBioEpoch ? p.skyBio : p.slateSoft, p.sage, 1.7, 10, 0.72),
                ...(isBioEpoch
                  ? [
                      P('M 20 62 C 20 26 84 26 84 62 Z', p.sageSoft, p.sage, 1.5),
                      L(52, 34, 52, 62, p.sage, 1.1, 0.6),
                      C(52, 50, 5, p.coralSoft, p.coral, 1.1),
                    ]
                  : [
                      P('M 28 62 L 28 32 Q 44 20 60 32 L 60 62 Z', p.sageSoft, p.sage, 1.4),
                      P('M 54 62 L 54 38 Q 68 28 82 38 L 82 62 Z', p.cardSurface, p.sage, 1.3),
                      L(36, 44, 52, 44, p.coral, 1.5, true),
                    ]),
                G({ 'data-il-amb-twinkle': 'a' }, [C(86, 18, 4.2, p.coral)]),
                R(0, 0, 104, 78, glassSheen, 0.36, 10),
              ]
            : [
                R(0, 0, 104, 78, p.cardSurface, ink, 1.8, 3),
                P('M 20 64 L 20 34 L 52 18 L 84 34 L 84 64 Z', p.ochreSoft, ink, 1.5, J),
                R(43, 44, 18, 20, p.coralSoft, ink, 1.2),
                R(28, 36, 9, 9, p.skyClear, ink, 1.1),
                R(67, 36, 9, 9, p.skyClear, ink, 1.1),
                R(0, 0, 104, 78, glassSheen, 0.3, 3),
              ]),
    ]),
    buildGroundShadow(97, 392, 76, 9, p, clipId),
    T(28, 266, [
      ...(era === 'historic'
        ? [
            ...buildRusticWoodDesk(138, 52, 60, p),
            L(4, 55, 134, 55, p.paperWhite, 0.9, true, 0.25),
            R(12, 38, 48, 14, p.ochreSoft, ink, 1.4, 1),
            L(18, 44, 44, 44, ink, 1.1, true),
            C(50, 45, 3.8, p.coral),
            R(64, 42, 14, 10, p.faceInk, ink, 1.2, 1),
            L(67, 45, 75, 45, p.coral, 1.2, true, 0.7),
            buildAbacusNode(84, 35, 38, 17, p),
          ]
        : era === 'future'
          ? [
              // 2027+ cantilevered smart-contract desk, glass tablet & luminous key token
              R(0, 52, 138, 11, p.cardSurface, p.sage, 1.6, 6),
              R(4, 63, 130, 3, isBioEpoch ? p.sage : p.slate, 0.42, 1.5),
              P('M 22 63 Q 30 94 24 123 L 38 123 Q 36 94 40 63 Z', isBioEpoch ? p.sageSoft : p.slateSoft, p.sage, 1.4),
              P('M 96 63 Q 100 94 98 123 L 112 123 Q 106 94 114 63 Z', isBioEpoch ? p.sageSoft : p.slateSoft, p.sage, 1.4),
              G({ 'data-il-amb-glow': 'true' }, [E(43, 42, 36, 16, screenHalo, 0.48)]),
              R(14, 34, 58, 18, p.skyBio, p.sage, 1.5, 5, 0.84),
              L(22, 42, 50, 42, p.sage, 1.5, true),
              C(60, 43, 4.2, p.coral),
              R(14, 34, 58, 18, glassSheen, 0.36, 5),
              R(82, 36, 42, 16, p.cardSurface, p.sage, 1.4, 5),
              G({ 'data-il-amb-twinkle': 'b' }, [C(96, 44, 4.5, p.ochre, p.sage, 1.2)]),
              L(101, 44, 114, 44, p.coral, 1.7, true),
            ]
          : [
              ...buildDeskBase(138, 52, 60, p.ochreSoft, p),
              R(0, 52, 138, 12, charShade, 0.32, 2),
              L(4, 55, 134, 55, p.paperWhite, 0.95, true, 0.35),
              R(14, 36, 52, 16, p.cardSurface, ink, 1.5, 1.5),
              L(22, 42, 48, 42, ink, 1.2, true),
              C(56, 45, 4.2, p.coral),
              R(76, 38, 20, 14, p.coralSoft, ink, 1.4, 2),
              C(86, 45, 4.2, p.coral, 0.72),
              C(112, 44, 5, p.ochre, ink, 1.3),
              L(117, 44, 128, 44, ink, 1.6, true),
              L(124, 44, 124, 48, ink, 1.3, true),
              G({ 'data-il-amb-twinkle': 'a' }, [C(110, 41, 1.8, p.paperWhite, 0.85)]),
            ]),
    ]),
    buildGroundShadow(era === 'future' ? 618 : 620, 392, era === 'future' ? 46 : 62, 8.5, p, clipId),
    T(560, 260, [
      ...(era === 'future'
        ? [
            R(20, 56, 76, 74, isBioEpoch ? p.sageSoft : p.slateSoft, p.sage, 1.7, 12),
            R(20, 56, 76, 74, charShade, 0.4, 12),
            P('M 34 56 L 26 24 L 90 24 L 82 56 Z', p.skyBio, 0.22),
            G({ 'data-il-amb-glow': 'true' }, [
              C(58, 32, 26, screenHalo, 0.56),
              C(58, 32, 18, p.skyBio, p.sage, 1.6, 0.78),
              ...(isBioEpoch
                ? [
                    L(58, 44, 58, 22, p.sage, 1.8, true),
                    E(52, 34, 5.5, 2.8, p.sage, ink, 0.8),
                    C(58, 21, 4.5, p.coralSoft, p.coral, 1.0),
                  ]
                : [
                    E(58, 32, 24, 6.5, 'none', p.coral, 1.25, SO(0.8)),
                    C(58, 32, 7, p.coral, 0.75),
                  ]),
            ]),
          ]
        : era === 'historic'
          ? [
              ...buildRusticWoodDesk(114, 74, 44, p, 12),
              L(4, 77, 110, 77, p.paperWhite, 0.9, true, 0.24),
              R(16, 54, 42, 20, p.ochreSoft, ink, 1.4, 1),
              L(20, 64, 54, 64, ink, 1.1),
              ...(isIndustrialTransition
                ? buildRotaryPhoneNodes(72, 52, p)
                : [
                    E(84, 64, 12, 9, p.windowFrame, ink, 1.3),
                    P('M 96 62 L 103 58', 'none', ink, 1.4, CAP),
                    G({ 'data-il-pose-motion': 'mug_steam' }, [
                      P('M 103 55 Q 102 50 104 47', 'none', p.ochre, 1.0, CAP),
                    ]),
                  ]),
            ]
          : [
              R(6, 74, 114, 16, p.ochreSoft, ink, 1.7, 3),
              R(6, 74, 114, 16, charShade, 0.35, 3),
              L(10, 77, 116, 77, p.paperWhite, 0.95, true, 0.35),
              R(14, 90, 10, 42, p.wallAlt, ink, 1.5),
              R(102, 90, 10, 42, p.wallAlt, ink, 1.5),
              ...(spec.year >= 2010
                ? [
                    R(16, 46, 24, 28, p.slateSoft, ink, 1.4, 2),
                    L(22, 54, 34, 54, p.paperWhite, 1.0, true, 0.5),
                    R(45, 58, 30, 16, p.cardSurface, ink, 1.4, 2),
                    ...buildScreenDeviceNodes(80, 52, 26, 20, p, 2.5, 73, 2, 1.8),
                  ]
                : [
                    R(24, 46, 26, 28, p.slateSoft, ink, 1.4, 2),
                    R(60, 54, 42, 20, p.cardSurface, ink, 1.4, 2),
                  ]),
            ]),
    ]),
  );

  return nodes;
}
