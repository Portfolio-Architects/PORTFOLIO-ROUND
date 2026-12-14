import type { DioramaSceneSpec } from './avatar-diorama.js';
import {
  svgCirc as C,
  svgEl as el,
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
  buildEraSkylineSilhouette,
  buildSkyAtmosphereNodes,
  buildVenueShellNodes,
  resolveEffectiveSky,
} from './diorama-venues-shared.js';

export type WorkVenueLocation = 'school' | 'office' | 'market_floor' | 'contract_office' | 'bio_lab';

const CAP = { strokeLinecap: 'round' } as const;
const J = { strokeLinejoin: 'round' } as const;

function buildClippedWindow(
  rect: { x: number; y: number; w: number; h: number; rx?: number },
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  clipId: string,
  extraInside: SvgNode[] = [],
): SvgNode[] {
  const { isNight } = resolveEffectiveSky(spec, p);
  const rx = rect.rx ?? 3;
  return [
    el('defs', undefined, [
      el('clipPath', { id: clipId }, [el('rect', { x: rect.x, y: rect.y, width: rect.w, height: rect.h, rx })]),
    ]),
    G({ clipPath: `url(#${clipId})` }, [
      ...buildSkyAtmosphereNodes(rect, spec, p),
      ...buildEraSkylineSilhouette(rect, spec.eraTier, isNight, p),
      ...extraInside,
    ]),
    R(rect.x, rect.y, rect.w, rect.h, 'none', p.ink, 2.1, rx),
  ];
}

function buildSchoolVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    wallFill: era === 'future' ? p.wall : p.wall,
    wainscotY: era === 'historic' ? 276 : era === 'modern' ? 298 : undefined,
    wainscotFill: era === 'historic' ? p.ochreSoft : p.wallAlt,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.floorLine,
    floorStyle: era === 'future' ? 'clean' : 'planks',
  });

  // Left side classroom window showing outdoor sky
  nodes.push(
    ...buildClippedWindow({ x: 34, y: 74, w: 126, h: 146, rx: era === 'future' ? 14 : 3 }, spec, p, clipId),
  );
  if (era === 'historic') {
    nodes.push(
      L(97, 74, 97, 220, p.windowFrame, 2.0),
      L(34, 146, 160, 146, p.windowFrame, 1.6),
    );
  } else if (era === 'modern') {
    nodes.push(L(97, 74, 97, 220, ink, 1.5), L(28, 222, 166, 222, ink, 2.2, true));
  } else {
    nodes.push(R(38, 78, 118, 138, 'none', p.sage, 1.2, 11, { strokeOpacity: 0.6 }));
  }

  // Center centerpiece: Chalkboard (historic) / Green board + projector (modern) / Holo lecture wall (future)
  if (era === 'historic') {
    nodes.push(
      L(360, -420, 360, 22, ink, 1.8),
      P('M 336 42 L 348 22 L 372 22 L 384 42 Z', p.lamp, ink, 1.5, J),
      R(194, 72, 332, 154, p.faceInk, p.windowFrame, 5.5, 2),
      L(188, 229, 532, 229, p.windowFrame, 5.0, true),
      R(242, 222, 22, 6, p.ochreSoft, ink, 1.1, 1),
      R(274, 224, 16, 4, p.paperWhite, undefined, undefined, 1),
      // Geometric chalk diagram (zero text!)
      L(226, 178, 314, 178, p.paperWhite, 1.6, true, { strokeOpacity: 0.78 }),
      P('M 234 172 L 268 124 L 306 172 Z', 'none', p.paperWhite, 1.5, { ...J, strokeOpacity: 0.72 }),
      C(412, 148, 34, 'none', p.ochre, 1.6, { strokeDasharray: '5 4', strokeOpacity: 0.8 }),
      L(378, 148, 446, 148, p.paperWhite, 1.2, true, { strokeOpacity: 0.6 }),
      // Hanging school wall clock
      C(616, 114, 24, p.cardSurface, p.windowFrame, 2.2),
      L(616, 114, 616, 98, ink, 1.8, true),
      L(616, 114, 628, 114, p.coral, 1.6, true),
    );
  } else if (era === 'modern') {
    nodes.push(
      R(192, 72, 336, 152, p.sage, ink, 2.4, 3),
      R(198, 78, 324, 140, p.sage, p.paperWhite, 1.0, 2, { strokeOpacity: 0.25 }),
      L(188, 226, 532, 226, p.slateSoft, 4.5, true),
      R(234, 219, 20, 6, p.coralSoft, ink, 1.1, 1),
      // Diagram & graph on green board (zero text)
      L(224, 186, 338, 186, p.paperWhite, 1.5, true, { strokeOpacity: 0.8 }),
      L(224, 186, 224, 112, p.paperWhite, 1.5, true, { strokeOpacity: 0.8 }),
      Y('232,174 260,154 286,162 326,122', p.ochre, 2.2, true, true),
      R(378, 112, 110, 68, 'none', p.paperWhite, 1.4, 2, { strokeOpacity: 0.6 }),
      L(378, 136, 488, 136, p.paperWhite, 1.1, false, { strokeOpacity: 0.45 }),
      L(433, 112, 433, 180, p.paperWhite, 1.1, false, { strokeOpacity: 0.45 }),
      // Ceiling projector & linear light
      L(360, -420, 360, 26, ink, 2.0),
      R(336, 24, 48, 14, p.cardSurface, ink, 1.6, 3),
      C(348, 31, 3.5, p.slate, ink, 1.1),
      // Right wall bulletin/clock
      C(616, 108, 21, p.cardSurface, ink, 1.8),
      L(616, 108, 616, 95, ink, 1.7, true),
      L(616, 108, 626, 112, p.coral, 1.5, true),
    );
  } else {
    nodes.push(
      R(190, 68, 340, 158, p.skyBio, p.sage, 2.0, 16, { fillOpacity: 0.65 }),
      R(202, 80, 316, 134, 'none', p.sage, 1.2, 10, { strokeDasharray: '6 5', strokeOpacity: 0.7 }),
      C(302, 148, 36, 'none', p.sage, 1.8),
      E(302, 148, 36, 14, 'none', p.coral, 1.4),
      Y('374,174 406,144 438,156 486,110', p.coral, 2.4, true, true),
      C(486, 110, 4, p.ochre),
      E(360, 30, 56, 7, p.lamp, p.sage, 1.6, { fillOpacity: 0.72 }),
    );
  }

  // Left teacher lectern/desk & right student desk/lockers (outside x: 208..520)
  nodes.push(
    G('translate(40, 264)', [
      R(0, 54, 132, 11, era === 'future' ? p.sageSoft : p.ochreSoft, ink, 1.8, 2),
      R(12, 65, 10, 60, p.wallAlt, ink, 1.6),
      R(110, 65, 10, 60, p.wallAlt, ink, 1.6),
      R(16, 40, 38, 14, p.slateSoft, ink, 1.4, 1.5),
      R(22, 28, 30, 12, p.coralSoft, ink, 1.4, 1.5),
      C(92, 34, 14, p.skyClear, ink, 1.4),
      P('M 84 32 Q 92 26 100 34 Q 92 40 84 32 Z', p.sageSoft),
      L(92, 48, 92, 54, ink, 1.6),
    ]),
    G('translate(556, 230)', [
      ...(era === 'modern'
        ? [
            R(0, 18, 120, 136, p.slateSoft, ink, 1.8, 2),
            L(40, 18, 40, 154, ink, 1.4),
            L(80, 18, 80, 154, ink, 1.4),
            L(14, 34, 26, 34, ink, 1.4, true),
            L(54, 34, 66, 34, ink, 1.4, true),
            L(94, 34, 106, 34, ink, 1.4, true),
          ]
        : era === 'future'
          ? [
              R(12, 32, 98, 118, p.sageSoft, p.sage, 1.8, 12, { fillOpacity: 0.65 }),
              C(61, 86, 20, p.skyBio, p.sage, 1.5),
              L(32, 122, 90, 122, p.coral, 2.0, true),
            ]
          : [
              R(8, 88, 116, 11, p.ochreSoft, ink, 1.8, 2),
              R(18, 99, 10, 56, p.wallAlt, ink, 1.6),
              R(104, 99, 10, 56, p.wallAlt, ink, 1.6),
              R(28, 74, 44, 14, p.cardSurface, ink, 1.4, 1.5),
              R(78, 66, 22, 22, p.ochre, ink, 1.4, 2, { fillOpacity: 0.65 }),
            ]),
    ]),
  );

  return nodes;
}

function buildOfficeVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    wainscotY: era === 'historic' ? 278 : era === 'modern' ? 314 : undefined,
    wainscotFill: era === 'historic' ? p.ochreSoft : p.wallAlt,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.inkSoft,
    floorStyle: era === 'modern' ? 'tiles' : era === 'future' ? 'clean' : 'planks',
  });

  // Panoramic office window in center backdrop
  const winRect =
    era === 'historic'
      ? { x: 204, y: 66, w: 312, h: 162, rx: 3 }
      : { x: 178, y: 62, w: 364, h: 172, rx: era === 'future' ? 18 : 3 };
  nodes.push(...buildClippedWindow(winRect, spec, p, clipId));

  if (era === 'historic') {
    nodes.push(
      L(308, 66, 308, 228, p.windowFrame, 2.2),
      L(412, 66, 412, 228, p.windowFrame, 2.2),
      L(204, 148, 516, 148, p.windowFrame, 1.6),
      // Ceiling shade & vintage wall clock
      L(360, -420, 360, 22, ink, 1.8),
      P('M 332 42 L 346 22 L 374 22 L 388 42 Z', p.lamp, ink, 1.6, J),
      C(98, 122, 22, p.cardSurface, p.windowFrame, 2.0),
      L(98, 122, 98, 108, ink, 1.7, true),
      L(98, 122, 110, 122, p.coral, 1.6, true),
    );
  } else if (era === 'modern') {
    nodes.push(
      L(269, 62, 269, 234, ink, 1.4, false, { strokeOpacity: 0.55 }),
      L(360, 62, 360, 234, ink, 1.6, false, { strokeOpacity: 0.65 }),
      L(451, 62, 451, 234, ink, 1.4, false, { strokeOpacity: 0.55 }),
      // Linear pendant light bar
      L(296, -420, 296, 26, ink, 1.4),
      L(424, -420, 424, 26, ink, 1.4),
      R(276, 26, 168, 10, p.lamp, ink, 1.5, 4),
      // Left wall scrum/kanban whiteboard
      G('translate(36, 98)', [
        R(0, 0, 114, 72, p.cardSurface, ink, 1.7, 2),
        R(10, 12, 18, 16, p.ochreSoft, ink, 1.0),
        R(34, 12, 18, 16, p.coralSoft, ink, 1.0),
        R(58, 12, 18, 16, p.sageSoft, ink, 1.0),
        Y('12,54 38,44 64,48 98,32', p.coral, 2.0, true, true),
      ]),
    );
  } else {
    nodes.push(
      R(184, 68, 352, 160, 'none', p.sage, 1.3, 14, { strokeOpacity: 0.55 }),
      E(360, 28, 64, 7, p.lamp, p.sage, 1.6, { fillOpacity: 0.72 }),
      // Floating holo project board on left wall
      G('translate(34, 104)', [
        R(0, 0, 114, 68, p.skyBio, p.sage, 1.6, 10, { fillOpacity: 0.6 }),
        Y('14,50 40,34 68,40 98,18', p.coral, 2.2, true, true),
        L(14, 22, 54, 22, p.sage, 2.0, true),
      ]),
    );
  }

  // Left office workstation & right filing cabinet / indoor ficus
  nodes.push(
    G('translate(28, 260)', [
      R(0, 56, 138, 12, era === 'future' ? p.sageSoft : p.ochreSoft, ink, 1.9, 2),
      R(10, 68, 12, 62, p.wallAlt, ink, 1.6),
      R(116, 68, 12, 62, p.wallAlt, ink, 1.6),
      ...(era === 'historic'
        ? [
            R(12, 34, 48, 22, p.ochre, ink, 1.6, 2, { fillOpacity: 0.55 }),
            L(18, 42, 54, 42, ink, 1.2),
            L(18, 48, 54, 48, ink, 1.2),
            P('M 92 56 L 100 24 L 116 18', 'none', ink, 2.0, CAP),
            P('M 104 22 L 122 12 L 130 22 Z', p.sage, ink, 1.5, J),
          ]
        : era === 'modern'
          ? [
              R(12, 14, 56, 36, p.cardSurface, ink, 1.7, 2.5),
              Y('20,40 32,30 46,34 62,22', p.sage, 2.0, true, true),
              R(35, 50, 10, 6, ink),
              R(78, 34, 46, 22, p.slateSoft, ink, 1.5, 2),
              L(86, 42, 116, 42, ink, 1.2, true),
            ]
          : [
              R(14, 14, 70, 36, p.skyBio, p.sage, 1.7, 8, { fillOpacity: 0.72 }),
              P('M 24 36 Q 42 20 58 34 T 76 24', 'none', p.coral, 2.0, CAP),
              C(106, 40, 11, p.lamp, p.sage, 1.4),
            ]),
    ]),
    G('translate(556, 224)', [
      R(0, 26, 68, 134, era === 'future' ? p.sageSoft : p.slateSoft, ink, 1.8, era === 'future' ? 8 : 2),
      L(0, 68, 68, 68, ink, 1.4),
      L(0, 112, 68, 112, ink, 1.4),
      L(24, 46, 44, 46, ink, 1.8, true),
      L(24, 90, 44, 90, ink, 1.8, true),
      L(24, 134, 44, 134, ink, 1.8, true),
      P('M 84 128 L 118 128 L 112 160 L 90 160 Z', p.coralSoft, ink, 1.6, J),
      L(101, 128, 101, 74, ink, 2.0),
      E(88, 96, 13, 8, p.sage, ink, 1.4),
      E(114, 88, 13, 8, p.sage, ink, 1.4),
      E(101, 70, 12, 8, p.sage, ink, 1.4),
    ]),
  );

  return nodes;
}

function buildMarketFloorVenue(spec: DioramaSceneSpec, p: DioramaPalette, _clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const isCrash = spec.weather === 'storm' || spec.reaction?.tone === 'negative';
  const nodes = buildVenueShellNodes(p, {
    wallFill: era === 'modern' ? p.wallAlt : p.wall,
    wainscotY: era === 'historic' ? 276 : undefined,
    wainscotFill: p.ochreSoft,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.slate,
    floorStyle: era === 'historic' ? 'planks' : 'tiles',
  });

  // Dramatic wide market quotation board centerpiece
  if (era === 'historic') {
    nodes.push(
      R(128, 60, 464, 168, p.faceInk, p.windowFrame, 5.0, 3),
      // Quotation board grid cells + colored chalk trend bars (NO text)
      ...[100, 140, 180].map((gy) =>
        L(136, gy, 584, gy, p.ochreSoft, 1.0, false, { strokeOpacity: 0.35 }),
      ),
      ...[220, 312, 404, 496].map((gx) =>
        L(gx, 66, gx, 222, p.ochreSoft, 1.0, false, { strokeOpacity: 0.35 }),
      ),
      Y('148,172 178,154 206,162 248,128 286,136 334,106 382,122 442,88 504,104 564,80', isCrash ? p.coral : p.ochre, 2.6, true, true),
      ...[158, 250, 342, 434, 526].map((bx, i) =>
        R(bx, 188 + (i % 2) * 6, 34, 14, i % 2 === 0 ? p.coral : p.sage, undefined, undefined, 1.5, {
          fillOpacity: 0.85,
        }),
      ),
      // Wooden trading gallery railing
      L(90, 266, 630, 266, p.windowFrame, 4.0, true),
      ...[140, 240, 480, 580].map((rx) => L(rx, 266, rx, 346, p.windowFrame, 3.0)),
    );
  } else if (era === 'modern') {
    nodes.push(
      // Wide LED quotation & chart wall
      R(102, 58, 516, 174, p.faceInk, ink, 2.6, 5),
      R(116, 72, 152, 108, p.slate, undefined, undefined, 2, { fillOpacity: 0.28 }),
      R(284, 72, 152, 108, p.slate, undefined, undefined, 2, { fillOpacity: 0.28 }),
      R(452, 72, 152, 108, p.slate, undefined, undefined, 2, { fillOpacity: 0.28 }),
      // 3 distinct chart screens: candlesticks, trend line, sector bars
      ...[132, 156, 180, 204, 228, 250].map((cx, i) => {
        const up = isCrash ? i % 3 === 0 : i % 3 !== 1;
        const h = 18 + (i % 3) * 14;
        const y = isCrash ? 94 + i * 7 : 138 - i * 8;
        return G('', [
          L(cx, y - 8, cx, y + h + 8, up ? p.sage : p.coral, 1.5, true),
          R(cx - 5, y, 10, h, up ? p.sage : p.coral, undefined, undefined, 1),
        ]);
      }),
      Y(
        isCrash
          ? '296,96 326,114 352,108 386,144 424,162'
          : '296,158 326,142 356,148 390,112 424,90',
        isCrash ? p.coral : p.sage,
        3.0,
        true,
        true,
      ),
      ...[468, 496, 524, 552, 580].map((bx, i) =>
        R(bx, 118 + ((i * 11) % 28), 16, 50 - ((i * 11) % 28), i % 2 === 0 ? p.ochre : p.coral, undefined, undefined, 1.5),
      ),
      // Bottom graphic ticker light bar (colored blocks, zero text)
      R(116, 194, 488, 24, p.slate, undefined, undefined, 2, { fillOpacity: 0.24 }),
      ...[128, 192, 264, 336, 408, 480, 548].map((tx, i) =>
        R(tx, 201, 42, 10, i % 2 === 0 ? p.sage : p.coral, undefined, undefined, 2, { fillOpacity: 0.85 }),
      ),
      // Overhead spotlights
      L(160, 26, 560, 26, ink, 2.2, true),
      C(220, 32, 6, p.ochre, ink, 1.3),
      C(360, 32, 6, p.ochre, ink, 1.3),
      C(500, 32, 6, p.ochre, ink, 1.3),
    );
  } else {
    nodes.push(
      // Future panoramic orbital market holo-arc
      P('M 110 226 C 140 52 580 52 610 226 Z', p.skyBio, p.sage, 2.0, { fillOpacity: 0.45 }),
      P('M 150 224 C 180 86 540 86 570 224', 'none', p.sage, 1.6, { strokeDasharray: '8 6' }),
      Y(
        isCrash
          ? '172,118 242,144 316,134 398,176 476,162 544,196'
          : '172,190 242,166 316,174 398,132 476,142 544,98',
        isCrash ? p.coral : p.sage,
        3.2,
        true,
        true,
      ),
      P('M 172 146 Q 360 88 548 146', 'none', p.ochre, 1.8, { strokeDasharray: '5 5' }),
      E(360, 30, 74, 7, p.lamp, p.sage, 1.5, { fillOpacity: 0.72 }),
    );
  }

  // Left trading desk (era-authentic!) & right ticker pedestal/bell
  nodes.push(
    G('translate(24, 262)', [
      R(0, 56, 142, 12, era === 'historic' ? p.ochreSoft : era === 'future' ? p.sageSoft : p.slateSoft, ink, 1.8, 2),
      R(10, 68, 12, 60, p.wallAlt, ink, 1.6),
      R(120, 68, 12, 60, p.wallAlt, ink, 1.6),
      ...(era === 'historic'
        ? [
            // Era-authentic 1950s-70s glass ticker-tape dome + rotary telephone + ledger books
            P('M 14 56 L 14 28 C 14 14 50 14 50 28 L 50 56 Z', p.skyClear, ink, 1.6, { fillOpacity: 0.65 }),
            C(32, 38, 9, p.ochre, ink, 1.3),
            L(10, 56, 54, 56, p.windowFrame, 3.0, true),
            R(60, 38, 34, 18, p.faceInk, ink, 1.5, 4),
            C(77, 47, 6, p.ochreSoft, ink, 1.0),
            P('M 58 36 Q 77 28 96 36', 'none', p.faceInk, 4.2, CAP),
            R(100, 42, 32, 14, p.cardSurface, ink, 1.4, 1.5),
            R(104, 31, 26, 11, p.coralSoft, ink, 1.3, 1.5),
          ]
        : era === 'future'
          ? [
              R(10, 12, 56, 36, p.skyBio, p.sage, 1.7, 8, { fillOpacity: 0.7 }),
              Y('18,38 30,26 44,32 58,18', isCrash ? p.coral : p.sage, 2.0, true, true),
              R(74, 14, 56, 34, p.skyBio, p.sage, 1.7, 8, { fillOpacity: 0.7 }),
              Y('82,36 96,28 110,32 122,22', p.ochre, 2.0, true, true),
              L(38, 48, 38, 56, p.sage, 2.2),
              L(102, 48, 102, 56, p.sage, 2.2),
            ]
          : [
              R(10, 12, 56, 36, p.cardSurface, ink, 1.7, 2),
              Y('18,38 30,26 44,32 58,18', isCrash ? p.coral : p.sage, 2.0, true, true),
              R(74, 14, 56, 34, p.cardSurface, ink, 1.7, 2),
              Y('82,36 96,28 110,32 122,22', p.ochre, 2.0, true, true),
              R(33, 48, 10, 8, ink),
              R(97, 48, 10, 8, ink),
            ]),
    ]),
    G('translate(566, 256)', [
      R(24, 54, 76, 78, era === 'historic' ? p.ochreSoft : p.slateSoft, ink, 1.8, era === 'future' ? 10 : 2),
      ...(era === 'historic'
        ? [
            P('M 42 54 C 42 26 82 26 82 54 Z', p.ochre, ink, 1.8, J),
            C(62, 24, 5, p.coral, ink, 1.3),
          ]
        : [
            R(34, 18, 56, 36, p.faceInk, ink, 1.6, 3),
            Y('42,44 54,32 68,38 82,24', isCrash ? p.coral : p.sage, 2.0, true, true),
          ]),
    ]),
  );

  return nodes;
}

function buildContractOfficeVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    wainscotY: era === 'future' ? undefined : 284,
    wainscotFill: era === 'historic' ? p.ochreSoft : p.wallAlt,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.inkSoft,
    floorStyle: era === 'future' ? 'clean' : 'planks',
  });

  // Center storefront / consultation window
  nodes.push(
    ...buildClippedWindow({ x: 214, y: 68, w: 292, h: 158, rx: era === 'future' ? 16 : 3 }, spec, p, clipId),
  );
  if (era === 'historic') {
    nodes.push(
      L(360, 68, 360, 226, p.windowFrame, 2.4),
      L(287, 68, 287, 226, p.windowFrame, 1.3),
      L(433, 68, 433, 226, p.windowFrame, 1.3),
      L(214, 147, 506, 147, p.windowFrame, 1.3),
    );
  } else {
    nodes.push(L(360, 68, 360, 226, ink, 1.5, false, { strokeOpacity: 0.55 }));
  }

  // Left wall blueprint / cadastral map & right wall property elevation frame
  nodes.push(
    G('translate(44, 86)', [
      R(0, 0, 122, 84, p.cardSurface, era === 'historic' ? p.windowFrame : ink, 1.8, 3),
      R(10, 10, 102, 64, era === 'future' ? p.skyBio : p.slateSoft, p.slate, 1.1, 1, { fillOpacity: 0.45 }),
      L(10, 40, 112, 40, p.slate, 1.1),
      L(58, 10, 58, 74, p.slate, 1.1),
      C(32, 25, 7, 'none', p.coral, 2.0),
      L(39, 25, 52, 25, p.coral, 2.0, true),
      R(68, 48, 32, 18, p.ochreSoft, ink, 1.1),
    ]),
    G('translate(576, 104)', [
      R(0, 0, 104, 78, p.cardSurface, era === 'historic' ? p.windowFrame : ink, 1.8, 3),
      P('M 20 64 L 20 34 L 52 18 L 84 34 L 84 64 Z', p.ochreSoft, ink, 1.5, J),
      R(43, 44, 18, 20, p.coralSoft, ink, 1.2),
      R(28, 36, 9, 9, p.skyClear, ink, 1.1),
      R(67, 36, 9, 9, p.skyClear, ink, 1.1),
    ]),
  );

  // Left contract signing desk (deed, red seal stamp, keys) & right waiting bench/pedestal
  nodes.push(
    G('translate(28, 266)', [
      R(0, 52, 138, 12, era === 'future' ? p.sageSoft : p.ochreSoft, ink, 1.9, 2),
      R(10, 64, 12, 60, p.wallAlt, ink, 1.6),
      R(116, 64, 12, 60, p.wallAlt, ink, 1.6),
      // Contract folio + coral seal stamp + house key
      R(14, 36, 52, 16, p.cardSurface, ink, 1.5, 1.5),
      L(22, 42, 48, 42, ink, 1.2, true),
      C(56, 45, 4.2, p.coral),
      R(76, 38, 20, 14, p.coralSoft, ink, 1.4, 2),
      C(112, 44, 5, p.ochre, ink, 1.3),
      L(117, 44, 128, 44, ink, 1.6, true),
    ]),
    G('translate(560, 260)', [
      ...(era === 'future'
        ? [
            R(20, 56, 76, 74, p.sageSoft, p.sage, 1.7, 10),
            C(58, 32, 18, p.skyBio, p.sage, 1.6),
            C(58, 32, 7, p.coral, undefined, undefined, { fillOpacity: 0.7 }),
          ]
        : [
            R(6, 74, 114, 16, p.ochreSoft, ink, 1.7, 3),
            R(14, 90, 10, 42, p.wallAlt, ink, 1.5),
            R(102, 90, 10, 42, p.wallAlt, ink, 1.5),
            R(24, 46, 26, 28, p.slateSoft, ink, 1.4, 2),
            R(60, 54, 42, 20, p.cardSurface, ink, 1.4, 2),
          ]),
    ]),
  );

  return nodes;
}

function buildBioLabVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    wallFill: era === 'future' ? p.wall : p.wall,
    accentTrim: era === 'future' ? p.sage : p.slate,
    floorStyle: era === 'historic' ? 'planks' : 'clean',
  });

  if (era === 'future') {
    // Sweeping biosphere dome window with serene low horizon + glowing double helix chamber
    const domeRect = { x: 176, y: 58, w: 368, h: 174 };
    nodes.push(
      el('defs', undefined, [
        el('clipPath', { id: clipId }, [el('rect', { x: 176, y: 58, width: 368, height: 174, rx: 28 })]),
      ]),
      G({ clipPath: `url(#${clipId})` }, [
        ...buildSkyAtmosphereNodes(domeRect, spec, p),
        P('M 176 232 Q 268 188 360 206 Q 452 184 544 232 Z', p.sageSoft, p.sage, 1.2, { fillOpacity: 0.55 }),
        P('M 192 232 C 192 178 272 178 272 232 Z', p.skylineFar, p.sage, 1.2, { fillOpacity: 0.6 }),
        P('M 448 232 C 448 176 528 176 528 232 Z', p.skylineFar, p.sage, 1.2, { fillOpacity: 0.6 }),
      ]),
      R(176, 58, 368, 174, 'none', ink, 2.1, 28),
      R(182, 64, 356, 162, 'none', p.sage, 1.3, 24, { strokeOpacity: 0.6 }),
      // Central translucent DNA helix column with smooth cubic Bezier double strands
      R(322, 82, 76, 148, p.skyBio, p.sage, 1.8, 36, { fillOpacity: 0.72 }),
      L(346, 114, 374, 114, p.ochre, 1.4, true),
      L(344, 136, 376, 136, p.ochre, 1.4, true),
      L(344, 160, 376, 160, p.ochre, 1.4, true),
      L(346, 184, 374, 184, p.ochre, 1.4, true),
      P('M 342 98 C 342 114 378 120 378 136 C 378 152 342 158 342 174 C 342 188 360 198 378 202', 'none', p.sage, 2.4, CAP),
      P('M 378 98 C 378 114 342 120 342 136 C 342 152 378 158 378 174 C 378 188 360 198 342 202', 'none', p.coral, 2.2, CAP),
      E(360, 28, 66, 7, p.lamp, p.sage, 1.6, { fillOpacity: 0.78 }),
    );
  } else {
    nodes.push(
      ...buildClippedWindow({ x: 204, y: 68, w: 312, h: 156, rx: era === 'modern' ? 4 : 2 }, spec, p, clipId),
      L(360, 68, 360, 224, ink, 1.6, false, { strokeOpacity: 0.55 }),
      // Wall molecular diagram panel
      G('translate(46, 94)', [
        R(0, 0, 114, 72, p.cardSurface, ink, 1.7, 3),
        C(34, 36, 14, p.sageSoft, p.sage, 1.5),
        C(76, 28, 11, p.coralSoft, p.coral, 1.5),
        C(74, 52, 8, p.skyClear, p.slate, 1.4),
        L(47, 33, 65, 29, ink, 1.4),
        L(46, 42, 66, 50, ink, 1.4),
      ]),
    );
  }

  // Left lab bench (flasks + era-authentic microscope/terminal) & right bio-cylinder specimen cabinet
  nodes.push(
    G('translate(28, 258)', [
      R(0, 56, 138, 12, p.sageSoft, ink, 1.8, 3),
      R(10, 68, 12, 62, p.wallAlt, ink, 1.6),
      R(116, 68, 12, 62, p.wallAlt, ink, 1.6),
      // Flasks
      P('M 18 56 L 26 30 L 34 30 L 42 56 Z', p.skyBio, ink, 1.5, J),
      P('M 22 44 L 38 44 L 41 55 L 19 55 Z', p.sage, undefined, undefined, { fillOpacity: 0.72 }),
      P('M 48 56 L 54 36 L 60 36 L 66 56 Z', p.coralSoft, ink, 1.4, J),
      ...(era === 'historic'
        ? [
            // Era-authentic brass optical microscope (zero anachronistic LCD monitor!)
            R(84, 50, 34, 6, p.windowFrame, ink, 1.4, 2),
            P('M 106 50 C 118 42 118 24 102 18', 'none', p.ochre, 3.0, CAP),
            L(92, 34, 108, 34, ink, 2.2, true),
            P('M 90 12 L 104 20 L 98 30 L 84 22 Z', p.ochre, ink, 1.4, J),
            C(108, 36, 3.5, p.ochreSoft, ink, 1.1),
          ]
        : [
            R(76, 16, 52, 34, p.cardSurface, p.sage, 1.7, 4),
            P('M 84 36 Q 94 22 104 36 T 120 30', 'none', p.coral, 2.0, CAP),
            R(97, 50, 10, 6, ink),
          ]),
    ]),
    G('translate(556, 224)', [
      P('M 14 162 L 14 56 C 14 18 100 18 100 56 L 100 162 Z', p.skyBio, p.sage, 1.9, {
        fillOpacity: 0.56,
      }),
      L(57, 152, 57, 68, p.sage, 2.6, true),
      E(42, 106, 13, 7, p.sage, ink, 1.3),
      E(72, 92, 13, 7, p.sage, ink, 1.3),
      C(57, 54, 11, p.coralSoft, p.coral, 1.4, { fillOpacity: 0.75 }),
      L(6, 162, 108, 162, ink, 2.4, true),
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
