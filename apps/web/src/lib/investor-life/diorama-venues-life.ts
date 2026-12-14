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

export type LifeVenueLocation = 'cafe_street' | 'park_gym' | 'clinic' | 'airport' | 'banquet';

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
  const rx = rect.rx ?? 4;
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

function buildCafeStreetVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    wainscotY: era === 'future' ? undefined : 280,
    wainscotFill: era === 'historic' ? p.ochreSoft : p.wallAlt,
    accentTrim: era === 'historic' ? p.windowFrame : era === 'future' ? p.sage : p.coralSoft,
    floorStyle: era === 'modern' ? 'tiles' : 'planks',
  });

  // Large arched cafe storefront window with striped awning
  const winRect = { x: 184, y: 66, w: 352, h: 168, rx: era === 'historic' ? 6 : 20 };
  const awningStripes: SvgNode[] =
    era === 'modern'
      ? [0, 1, 2, 3, 4, 5, 6].map((i) =>
          R(
            184 + i * 50.3,
            66,
            50.3,
            26,
            i % 2 === 0 ? p.coralSoft : p.paperWhite,
            ink,
            1.0,
            undefined,
            { fillOpacity: 0.86 },
          ),
        )
      : [];
  nodes.push(...buildClippedWindow(winRect, spec, p, clipId, awningStripes));

  if (era === 'historic') {
    nodes.push(
      L(360, 66, 360, 234, p.windowFrame, 2.4),
      L(272, 66, 272, 234, p.windowFrame, 1.3),
      L(448, 66, 448, 234, p.windowFrame, 1.3),
    );
  } else if (era === 'future') {
    nodes.push(R(190, 72, 340, 156, 'none', p.sage, 1.2, 16, { strokeOpacity: 0.6 }));
  }

  // Warm twin globe pendant lights hanging cleanly below ceiling trim
  nodes.push(
    L(274, -420, 274, 36, ink, 1.6),
    C(274, 48, 11.5, p.lamp, ink, 1.5),
    E(274, 53, 22, 6, p.ochre, undefined, undefined, { fillOpacity: 0.2 }),
    L(446, -420, 446, 36, ink, 1.6),
    C(446, 48, 11.5, p.lamp, ink, 1.5),
    E(446, 53, 22, 6, p.ochre, undefined, undefined, { fillOpacity: 0.2 }),
  );

  // Left espresso/tea bar & right bistro table with flower vase
  nodes.push(
    G('translate(24, 252)', [
      R(0, 64, 134, 74, era === 'future' ? p.sageSoft : p.ochreSoft, ink, 1.8, 3),
      L(0, 76, 134, 76, ink, 1.5),
      ...(era === 'historic'
        ? [
            // Vintage LP player / tea kettle
            R(12, 42, 46, 22, p.windowFrame, ink, 1.5, 2),
            E(35, 40, 17, 4.5, p.faceInk, ink, 1.2),
            C(90, 48, 15, p.coralSoft, ink, 1.5),
            P('M 104 44 L 116 38', 'none', ink, 2.0, CAP),
          ]
        : [
            // Espresso bar machine & stacked cups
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
      E(64, 48, 56, 13, p.cardSurface, ink, 1.8),
      R(58, 61, 12, 54, p.wallAlt, ink, 1.6),
      E(64, 115, 28, 6.5, p.wallAlt, ink, 1.5),
      R(56, 28, 16, 20, p.coralSoft, ink, 1.4, 3),
      L(64, 28, 64, 12, p.sage, 2.0, true),
      C(64, 10, 6, p.coral, ink, 1.1),
      C(56, 14, 4.5, p.ochre, ink, 1.0),
      R(26, 36, 12, 11, p.cardSurface, ink, 1.3, 1.5),
    ]),
  );

  return nodes;
}

function buildParkGymVenue(spec: DioramaSceneSpec, p: DioramaPalette, _clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const { isNight } = resolveEffectiveSky(spec, p);
  const nodes: SvgNode[] = [];

  // Full-bleed outdoor open sky (edge-to-edge for wide viewports!)
  nodes.push(
    ...buildSkyAtmosphereNodes({ x: -700, y: -420, w: 2120, h: 766 }, spec, p),
    ...buildEraSkylineSilhouette({ x: 80, y: 80, w: 560, h: 204 }, era, isNight, p),
    ...(era === 'future'
      ? [
          P('M 80 284 C 150 42 570 42 640 284', 'none', p.sage, 1.8, { strokeDasharray: '10 6', strokeOpacity: 0.65 }),
          P('M 140 284 C 195 92 525 92 580 284', 'none', p.sage, 1.1, { strokeOpacity: 0.35 }),
        ]
      : era === 'historic'
        ? [
            L(234, 152, 234, 272, p.windowFrame, 2.0, true),
            P('M 234 156 L 262 164 L 234 174 Z', p.coralSoft, ink, 1.1, J),
          ]
        : []),
  );

  // Rolling park lawn ridge behind the running track
  nodes.push(
    P('M -700 346 L -700 284 Q 180 250 380 278 Q 560 252 1420 282 L 1420 346 Z', p.sageSoft, p.sage, 1.6),
    // Ground track path (full bleed!)
    R(-700, 346, 2120, 600, era === 'future' ? p.floor : p.ochreSoft),
    L(-700, 346, 1420, 346, ink, 2.2),
    L(-700, 386, 1420, 386, p.paperWhite, 1.8, false, { strokeOpacity: 0.55, strokeDasharray: '14 10' }),
    L(-700, 436, 1420, 436, p.floorLine, 1.4, false, { strokeOpacity: 0.6 }),
  );

  // Left lush park tree + classic streetlamp
  nodes.push(
    G('translate(26, 108)', [
      R(54, 128, 22, 134, p.windowFrame, ink, 1.9, 4),
      C(65, 96, 54, p.sage, ink, 1.9),
      C(32, 118, 34, p.sageSoft, ink, 1.6),
      C(98, 114, 36, p.sage, ink, 1.7),
      // Streetlamp beside tree
      L(134, 98, 134, 260, ink, 2.6, true),
      L(120, 260, 148, 260, ink, 2.4, true),
      C(134, 90, 12, p.lamp, ink, 1.6),
      ...(isNight ? [C(134, 90, 26, p.ochre, undefined, undefined, { fillOpacity: 0.22 })] : []),
    ]),
  );

  // Right park bench + pull-up bar / gym dumbbell rack (era-transformed)
  nodes.push(
    G('translate(544, 186)', [
      // Pull-up bar / bio arch
      L(24, 34, 24, 174, ink, 3.0, true),
      L(138, 34, 138, 174, ink, 3.0, true),
      L(20, 42, 142, 42, era === 'future' ? p.sage : p.coral, 4.2, true),
      // Park bench or gym rack below
      R(32, 122, 98, 14, p.ochreSoft, ink, 1.6, 2),
      R(32, 142, 98, 10, p.ochreSoft, ink, 1.6, 2),
      L(42, 152, 42, 178, ink, 2.2),
      L(120, 152, 120, 178, ink, 2.2),
      // Kettlebell / dumbbell silhouette on mat
      L(62, 114, 98, 114, ink, 2.4, true),
      R(56, 108, 7, 12, p.slate, ink, 1.2, 1.5),
      R(97, 108, 7, 12, p.slate, ink, 1.2, 1.5),
    ]),
  );

  return nodes;
}

function buildClinicVenue(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    wainscotY: era === 'future' ? undefined : 272,
    wainscotFill: p.sageSoft,
    accentTrim: p.sage,
    floorStyle: 'clean',
  });

  // Center frosted daylight clinic window + cross/vitals emblem
  nodes.push(
    ...buildClippedWindow({ x: 214, y: 72, w: 292, h: 148, rx: era === 'future' ? 18 : 4 }, spec, p, clipId),
    // Subtle blinds lines
    L(214, 108, 506, 108, p.paperWhite, 1.1, false, { strokeOpacity: 0.42 }),
    L(214, 144, 506, 144, p.paperWhite, 1.1, false, { strokeOpacity: 0.36 }),
    // Medical cross emblem plaque on left upper wall
    G('translate(76, 102)', [
      C(30, 30, 26, p.cardSurface, p.sage, 1.8),
      R(25, 16, 10, 28, p.coral, undefined, undefined, 1.5),
      R(16, 25, 28, 10, p.coral, undefined, undefined, 1.5),
    ]),
  );

  // Left medical equipment (apothecary cabinet / ECG monitor + IV stand / bio vitals console)
  nodes.push(
    G('translate(34, 240)', [
      ...(era === 'historic'
        ? [
            R(10, 16, 118, 134, p.ochreSoft, ink, 1.8, 2),
            L(10, 62, 128, 62, ink, 1.4),
            L(10, 106, 128, 106, ink, 1.4),
            R(24, 32, 18, 26, p.cardSurface, ink, 1.3, 2),
            R(52, 36, 18, 22, p.sageSoft, ink, 1.3, 2),
            R(84, 30, 22, 28, p.coralSoft, ink, 1.3, 2),
          ]
        : [
            // ECG monitor on wheeled cart + IV pole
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
  );

  // Right clinic exam bed / privacy curtain / future bio-regeneration pod
  nodes.push(
    G('translate(546, 224)', [
      ...(era === 'future'
        ? [
            P('M 14 162 L 14 54 C 14 16 118 16 118 54 L 118 162 Z', p.skyBio, p.sage, 2.0, {
              fillOpacity: 0.52,
            }),
            R(28, 112, 76, 18, p.cardSurface, p.sage, 1.5, 6),
            C(66, 68, 22, 'none', p.sage, 1.6, { strokeDasharray: '5 4' }),
          ]
        : [
            // Ceiling-mounted privacy curtain track + examination bed
            L(96, -182, 96, 0, ink, 1.5),
            L(138, -182, 138, 0, ink, 1.5),
            L(88, 0, 146, 0, ink, 2.4, true),
            R(92, 0, 50, 152, p.sageSoft, ink, 1.4, 2, { fillOpacity: 0.72 }),
            L(108, 0, 108, 152, p.sage, 1.0, false, { strokeOpacity: 0.45 }),
            L(124, 0, 124, 152, p.sage, 1.0, false, { strokeOpacity: 0.45 }),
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
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    accentTrim: era === 'future' ? p.sage : p.slate,
    floorStyle: 'tiles',
  });

  // Low panoramic airport/station horizon so runway, control tower & ascending aircraft shine clearly
  const winRect = { x: 132, y: 60, w: 456, h: 170 };
  const rx = era === 'future' ? 24 : 4;
  const terminalSkyInside: SvgNode[] =
    era === 'historic'
      ? [
          P('M 132 230 Q 256 172 360 194 Q 478 168 588 230 Z', p.skylineFar, undefined, undefined, { fillOpacity: 0.56 }),
          P('M 140 226 C 170 84 550 84 580 226', 'none', p.windowFrame, 2.4),
          L(250, 118, 250, 226, p.windowFrame, 1.3),
          L(470, 118, 470, 226, p.windowFrame, 1.3),
        ]
      : era === 'future'
        ? [
            P('M 132 230 Q 246 196 360 206 Q 478 190 588 230 Z', p.skylineFar, p.sage, 1.1, { fillOpacity: 0.48 }),
            P('M 176 230 C 176 188 242 188 242 230 Z', p.sageSoft, p.sage, 1.2),
            L(132, 214, 588, 214, p.sage, 1.6),
            P('M 218 202 Q 340 150 474 112', 'none', p.coral, 2.1, { strokeDasharray: '7 5' }),
            P('M 454 114 L 496 100 L 468 128 Z', p.paperWhite, ink, 1.4, J),
          ]
        : [
            // Low distant terminal + control tower + crisp runway + ascending jetliner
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
    el('defs', undefined, [
      el('clipPath', { id: clipId }, [el('rect', { x: winRect.x, y: winRect.y, width: winRect.w, height: winRect.h, rx })]),
    ]),
    G({ clipPath: `url(#${clipId})` }, [
      ...buildSkyAtmosphereNodes(winRect, spec, p),
      ...terminalSkyInside,
    ]),
    R(winRect.x, winRect.y, winRect.w, winRect.h, 'none', ink, 2.1, rx),
    // Diagonal architectural glass mullions
    L(246, 60, 232, 230, ink, 1.4, false, { strokeOpacity: 0.42 }),
    L(360, 60, 360, 230, ink, 1.5, false, { strokeOpacity: 0.46 }),
    L(474, 60, 488, 230, ink, 1.4, false, { strokeOpacity: 0.42 }),
  );

  // Overhead departure board (colored graphic status rows, zero text!) or suspended station clock
  if (era === 'historic') {
    nodes.push(
      L(360, 42, 360, 74, p.windowFrame, 2.2),
      C(360, 93, 19, p.cardSurface, p.windowFrame, 2.2),
      L(360, 93, 360, 81, ink, 1.8, true),
      L(360, 93, 370, 93, p.coral, 1.6, true),
    );
  } else {
    nodes.push(
      R(32, 74, 88, 72, p.faceInk, ink, 1.8, 3),
      ...[88, 104, 120, 134].map((ry, i) =>
        G('', [
          R(40, ry, 44, 7, p.ochre, undefined, undefined, 1, { fillOpacity: 0.85 }),
          R(90, ry, 22, 7, i % 2 === 0 ? p.sage : p.coral, undefined, undefined, 1, { fillOpacity: 0.9 }),
        ]),
      ),
    );
  }

  // Left luggage (era-authentic vintage leather trunk vs modern rolling suitcase) & right gate bench + globe
  nodes.push(
    G('translate(40, 286)', [
      ...(era === 'historic'
        ? [
            // Era-authentic 1950s leather trunk & brass-clasped satchel (zero rolling casters!)
            R(10, 54, 68, 56, p.windowFrame, ink, 1.8, 4),
            L(26, 54, 26, 110, p.ochre, 2.8),
            L(62, 54, 62, 110, p.ochre, 2.8),
            P('M 34 54 C 34 42 54 42 54 54', 'none', ink, 2.4, CAP),
            R(38, 76, 12, 8, p.ochre, ink, 1.2, 1.5),
            R(84, 72, 42, 38, p.ochreSoft, ink, 1.7, 4),
            P('M 96 72 C 96 62 114 62 114 72', 'none', ink, 2.2, CAP),
            L(84, 86, 126, 86, p.windowFrame, 1.6),
          ]
        : [
            R(16, 36, 52, 72, p.coralSoft, ink, 1.8, 6),
            L(32, 16, 32, 36, ink, 2.2, true),
            L(52, 16, 52, 36, ink, 2.2, true),
            L(30, 16, 54, 16, ink, 2.6, true),
            L(28, 48, 28, 96, ink, 1.1, false, { strokeOpacity: 0.45 }),
            L(56, 48, 56, 96, ink, 1.1, false, { strokeOpacity: 0.45 }),
            C(26, 111, 4, ink),
            C(58, 111, 4, ink),
            R(76, 62, 46, 46, p.ochreSoft, ink, 1.7, 4),
            L(90, 54, 108, 54, ink, 2.2, true),
          ]),
    ]),
    G('translate(558, 266)', [
      R(8, 68, 116, 16, p.slateSoft, ink, 1.7, 3),
      L(24, 84, 24, 122, ink, 2.2),
      L(108, 84, 108, 122, ink, 2.2),
      C(66, 30, 22, p.skyClear, ink, 1.7),
      E(66, 30, 10, 22, 'none', p.sage, 1.2),
      L(44, 30, 88, 30, p.sage, 1.2),
      L(66, 52, 66, 68, ink, 2.0),
    ]),
  );

  return nodes;
}

function buildBanquetVenue(spec: DioramaSceneSpec, p: DioramaPalette, _clipId: string): SvgNode[] {
  const era = spec.eraTier;
  const ink = p.ink;
  const nodes = buildVenueShellNodes(p, {
    wallFill: p.wall,
    wainscotY: era === 'future' ? undefined : 298,
    wainscotFill: p.ochreSoft,
    accentTrim: p.ochre,
    floorStyle: era === 'historic' ? 'planks' : 'clean',
  });

  if (era === 'historic') {
    // Traditional folding screen (병풍) + twin red/blue cheongsachorong lanterns
    nodes.push(
      R(168, 88, 384, 186, p.ochreSoft, p.windowFrame, 2.4, 2),
      ...[244, 322, 398, 476].map((px) => L(px, 88, px, 274, p.windowFrame, 1.5)),
      // Stylized sunrise & mountains on folding screen
      C(360, 134, 18, p.coral, undefined, undefined, { fillOpacity: 0.85 }),
      P('M 176 268 L 244 188 L 310 232 L 372 172 L 444 226 L 512 184 L 544 268 Z', p.sageSoft, p.sage, 1.5, J),
      // Twin traditional lanterns (청사초롱)
      L(122, -420, 122, 76, p.windowFrame, 1.8),
      R(104, 76, 36, 26, p.coral, ink, 1.5, 4),
      R(104, 102, 36, 24, p.slate, ink, 1.5, 4),
      E(122, 102, 34, 22, p.ochre, undefined, undefined, { fillOpacity: 0.16 }),
      L(598, -420, 598, 76, p.windowFrame, 1.8),
      R(580, 76, 36, 26, p.coral, ink, 1.5, 4),
      R(580, 102, 36, 24, p.slate, ink, 1.5, 4),
      E(598, 102, 34, 22, p.ochre, undefined, undefined, { fillOpacity: 0.16 }),
    );
  } else {
    // Grand floral arch + festive chandelier + framed perimeter drapes
    nodes.push(
      // Framed stage drapes mounted on brass curtain rods (clean even on 1920px ultrawide)
      P('M 20 46 L 116 46 C 92 150 86 240 100 346 L 20 346 Z', p.wallAlt, p.inkSoft, 1.3, { fillOpacity: 0.86 }),
      L(14, 46, 122, 46, p.ochre, 3.0, true),
      C(14, 46, 3.8, p.ochre, ink, 1.1),
      C(122, 46, 3.8, p.ochre, ink, 1.1),
      P('M 700 46 L 604 46 C 628 150 634 240 620 346 L 700 346 Z', p.wallAlt, p.inkSoft, 1.3, { fillOpacity: 0.86 }),
      L(598, 46, 706, 46, p.ochre, 3.0, true),
      C(598, 46, 3.8, p.ochre, ink, 1.1),
      C(706, 46, 3.8, p.ochre, ink, 1.1),
      // Floral celebration arch (blooms & leaves anchored cleanly ON the Bezier curve!)
      P(
        'M 216 346 L 216 174 C 216 74 504 74 504 174 L 504 346',
        'none',
        era === 'future' ? p.sage : p.ochre,
        4.2,
        CAP,
      ),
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
      // Grand chandelier
      L(360, -420, 360, 22, ink, 2.0),
      L(296, 22, 424, 22, p.ochre, 2.4, true),
      C(308, 32, 7, p.ochre, ink, 1.3),
      C(360, 34, 8.5, p.ochre, ink, 1.3),
      C(412, 32, 7, p.ochre, ink, 1.3),
      E(360, 38, 76, 12, p.ochre, undefined, undefined, { fillOpacity: 0.18 }),
    );
  }

  // Left celebration cake/feast table & right floral pedestal
  nodes.push(
    G('translate(34, 276)', [
      R(8, 52, 124, 66, p.cardSurface, ink, 1.8, 3),
      R(8, 52, 124, 16, p.coralSoft, ink, 1.5, 2),
      // Tiered cake or ceremonial feast
      R(36, 30, 68, 22, p.paperWhite, ink, 1.5, 3),
      R(48, 12, 44, 18, p.ochreSoft, ink, 1.5, 3),
      C(70, 6, 4.5, p.coral, ink, 1.1),
    ]),
    G('translate(566, 256)', [
      R(28, 52, 54, 84, p.cardSurface, ink, 1.7, 3),
      P('M 34 52 L 76 52 L 68 24 L 42 24 Z', p.ochreSoft, ink, 1.5, J),
      C(44, 16, 11, p.coralSoft, ink, 1.2),
      C(66, 16, 11, p.coral, ink, 1.2),
      C(55, 6, 11, p.sage, ink, 1.2),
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
