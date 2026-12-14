import type { DioramaSceneSpec } from './avatar-diorama.js';
import { buildWartimeWindowTapeNodes } from './diorama-sky-lighting.js';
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

export {
  buildClippedWindow,
  buildEraSkylineSilhouette,
  buildOvercastCloudsNodes,
  buildSkyAtmosphereNodes,
  buildStormRainNodes,
  buildVenueLightingLayer,
  buildWartimeSmokeNodes,
  buildWartimeWindowTapeNodes,
  mkRectScaler,
  resolveEffectiveSky,
  resolveVenueMarketTone,
  type SvgRectBox,
  type VenueMarketTone,
} from './diorama-sky-lighting.js';

export interface VenueShellOptions {
  wallFill?: string;
  ceilingFill?: string;
  floorFill?: string;
  floorLineFill?: string;
  wainscotY?: number;
  wainscotFill?: string;
  accentTrim?: string;
  floorStyle?: 'planks' | 'tiles' | 'track' | 'clean';
  historicRustic?: boolean;
  wartime?: boolean;
}

/** Two-layer weathered dark timber box (opaque floor base + semi-opaque timber tint). */
export function buildWoodBox(
  x: number,
  y: number,
  w: number,
  h: number,
  p: DioramaPalette,
  op = 0.48,
  sw = 1.8,
): SvgNode[] {
  return [
    R(x, y, w, h, p.floor, undefined, undefined, 1),
    R(x, y, w, h, p.windowFrame, p.ink, sw, 1, op),
  ];
}

/** Hanging vintage fluorescent ceiling tube fixture (형광등, 1966~1999). */
export function buildFluorescentTubeNodes(
  x: number,
  w: number,
  p: DioramaPalette,
  h = 8,
  rx = 3,
): SvgNode[] {
  const inset = Math.min(20, Math.round(w * 0.14));
  return [
    L(x + inset, -420, x + inset, 26, p.ink, 1.3),
    L(x + w - inset, -420, x + w - inset, 26, p.ink, 1.3),
    R(x, 26, w, h, p.lamp, p.ink, 1.4, rx),
  ];
}

/** Classic black rotary dial desk telephone (다이얼 전화기, 1966~1984, dark-safe handset outline). */
export function buildRotaryPhoneNodes(x: number, y: number, p: DioramaPalette): SvgNode[] {
  return [
    R(x, y + 6, 26, 16, p.faceInk, p.ink, 1.4, 3),
    R(x - 2, y + 2, 30, 4.5, p.faceInk, p.ink, 1.1, 2),
    C(x + 13, y + 14, 5.2, p.ochreSoft, p.ink, 1.0),
  ];
}

/** Framed traditional Korean hanok house/land deed scroll (집문서) with red seal (pre-1966). */
export function buildHanokDeedFrameNodes(w: number, h: number, p: DioramaPalette): SvgNode[] {
  const mx = Math.round(w / 2);
  return [
    R(0, 0, w, h, p.ochreSoft, p.windowFrame, 2.1, 1.5),
    R(8, 8, w - 16, h - 16, p.cardSurface, p.inkSoft, 1.0, 1),
    P(`M 18 ${Math.round(h * 0.53)} Q ${mx} ${Math.round(h * 0.25)} ${w - 18} ${Math.round(h * 0.53)}`, 'none', p.ink, 2.1, CAP),
    P(`M 25 ${Math.round(h * 0.53)} L 25 ${h - 17} L ${w - 25} ${h - 17} L ${w - 25} ${Math.round(h * 0.53)}`, 'none', p.windowFrame, 1.45),
    L(Math.round(w * 0.41), Math.round(h * 0.53), Math.round(w * 0.41), h - 17, p.windowFrame, 1.05),
    L(Math.round(w * 0.59), Math.round(h * 0.53), Math.round(w * 0.59), h - 17, p.windowFrame, 1.05),
    C(w - 24, 20, 4.2, p.coral),
  ];
}

/** Framed 1966~1974 Korean urban brick/slab house (양옥/단독주택) property deed plaque (dark-safe ink roof). */
export function buildUrbanHouseDeedNodes(w: number, h: number, p: DioramaPalette): SvgNode[] {
  const sx = (r: number) => Number((w * r).toFixed(1));
  const sy = (r: number) => Number((h * r).toFixed(1));
  const houseTop = sy(0.44);
  const houseH = sy(0.36);
  const winW = sx(0.1);
  const winH = sy(0.12);
  return [
    R(0, 0, w, h, p.ochreSoft, p.windowFrame, 2.1, 1),
    R(8, 8, w - 16, h - 16, p.cardSurface, p.inkSoft, 1.0, 1),
    R(sx(0.21), houseTop, sx(0.58), houseH, p.ochreSoft, p.ink, 1.4, 1),
    L(sx(0.17), houseTop, sx(0.83), houseTop, p.ink, 2.3, true),
    R(sx(0.43), sy(0.56), sx(0.14), sy(0.24), p.windowFrame, p.ink, 1.1),
    R(sx(0.27), sy(0.54), winW, winH, p.skyClear, p.ink, 1.0),
    R(sx(0.62), sy(0.54), winW, winH, p.skyClear, p.ink, 1.0),
    C(w - 24, 20, 4, p.coral),
  ];
}

/** Humble bare hanging bulb with weathered tin reflector shade (1900~1974). */
export function buildBareTinLampNodes(cx: number, p: DioramaPalette, cordBottomY = 28): SvgNode[] {
  return [
    E(cx, cordBottomY + 14, 20, 5.5, p.ochre, undefined, undefined, 0.16),
    L(cx, -420, cx, cordBottomY, p.ink, 1.35),
    P(
      `M ${cx - 17} ${cordBottomY + 9} L ${cx - 6} ${cordBottomY} L ${cx + 6} ${cordBottomY} L ${cx + 17} ${cordBottomY + 9} Z`,
      p.inkSoft,
      p.ink,
      1.4,
      J,
    ),
    C(cx, cordBottomY + 12, 4.4, p.lamp, p.ink, 1.2),
  ];
}

/** Weathered dark rough-hewn timber desk for historic scenes. */
export function buildRusticWoodDesk(
  w: number,
  topY: number,
  legH: number,
  p: DioramaPalette,
  topH = 11,
): SvgNode[] {
  const legW = 9;
  const inset = 11;
  return [
    ...buildWoodBox(0, topY, w, topH, p, 0.52, 1.8),
    ...buildWoodBox(inset, topY + topH, legW, legH, p, 0.42, 1.5),
    ...buildWoodBox(w - inset - legW, topY + topH, legW, legH, p, 0.42, 1.5),
    L(inset + legW, topY + topH + legH * 0.56, w - inset - legW, topY + topH + legH * 0.56, p.windowFrame, 2.2),
  ];
}

/** Wooden Korean abacus (주판) prop for historic desks. */
export function buildAbacusNode(x: number, y: number, w: number, h: number, p: DioramaPalette): SvgNode {
  const barY = Number((y + h * 0.36).toFixed(1));
  return G('', [
    R(x, y, w, h, p.ochreSoft, p.windowFrame, 1.8, 1.5),
    L(x + 2, barY, x + w - 2, barY, p.windowFrame, 1.6),
    ...[0.22, 0.42, 0.62, 0.8].flatMap((r, i) => {
      const rx = Number((x + w * r).toFixed(1));
      return [
        L(rx, y + 2, rx, y + h - 2, p.inkSoft, 0.9),
        C(rx, y + h * (i % 2 === 0 ? 0.2 : 0.24), 1.8, p.windowFrame, p.ink, 0.7),
        C(rx, y + h * (i % 2 === 0 ? 0.64 : 0.76), 1.8, p.coral, p.ink, 0.7),
      ];
    }),
  ]);
}

/** Humble kerosene lamp (호롱불 / 남포등) for historic study & wartime scenes. */
export function buildKeroseneLampNode(cx: number, baseY: number, p: DioramaPalette): SvgNode {
  return G('', [
    C(cx, baseY - 19, 13, p.ochre, undefined, undefined, 0.2),
    P(
      `M ${cx - 8} ${baseY} L ${cx - 6} ${baseY - 9} L ${cx + 6} ${baseY - 9} L ${cx + 8} ${baseY} Z`,
      p.windowFrame,
      p.ink,
      1.35,
      J,
    ),
    P(
      `M ${cx - 4.5} ${baseY - 9} C ${cx - 7.5} ${baseY - 16} ${cx - 5.5} ${baseY - 25} ${cx - 3.5} ${baseY - 29} L ${cx + 3.5} ${baseY - 29} C ${cx + 5.5} ${baseY - 25} ${cx + 7.5} ${baseY - 16} ${cx + 4.5} ${baseY - 9} Z`,
      p.paperWhite,
      p.ink,
      1.2,
      0.56,
    ),
    E(cx, baseY - 18, 2.3, 4.2, p.ochre, p.coral, 0.9),
  ]);
}

/** Vintage rectangular wooden wall pendulum clock (괘종시계). */
export function buildHistoricWoodClockNode(cx: number, cy: number, p: DioramaPalette): SvgNode[] {
  return [
    ...buildWoodBox(cx - 17, cy - 28, 34, 58, p, 0.55, 1.8),
    C(cx, cy - 10, 11, p.cardSurface, p.ink, 1.4),
    L(cx, cy - 10, cx, cy - 17, p.ink, 1.4, true),
    L(cx, cy - 10, cx + 6, cy - 8, p.ink, 1.2, true),
    R(cx - 9, cy + 5, 18, 19, p.faceInk, p.ink, 1.1, 1, 0.55),
    L(cx, cy + 7, cx, cy + 18, p.ochre, 1.2),
    C(cx, cy + 19, 3.4, p.ochre, p.ink, 0.9),
  ];
}

export function buildWallClock(
  cx: number,
  cy: number,
  r: number,
  p: DioramaPalette,
  frameStroke: string,
): SvgNode[] {
  return [
    C(cx, cy, r, p.cardSurface, frameStroke, 2.0),
    L(cx, cy, cx, cy - Math.round(r * 0.65), p.ink, 1.7, true),
    L(cx, cy, cx + Math.round(r * 0.52), cy + (r < 22 ? 4 : 0), p.coral, 1.5, true),
  ];
}

export function buildDeskBase(
  w: number,
  topY: number,
  legH: number,
  topFill: string,
  p: DioramaPalette,
  topH = 12,
): SvgNode[] {
  const legW = w <= 134 ? 10 : 12;
  const inset = w <= 134 ? 12 : 10;
  return [
    R(0, topY, w, topH, topFill, p.ink, 1.8, 2),
    R(inset, topY + topH, legW, legH, p.wallAlt, p.ink, 1.6),
    R(w - inset - legW, topY + topH, legW, legH, p.wallAlt, p.ink, 1.6),
  ];
}

export function buildMonitorUnit(
  x: number,
  y: number,
  w: number,
  h: number,
  points: string,
  lineColor: string,
  p: DioramaPalette,
  opts: { fill?: string; stroke?: string; rx?: number; fillOpacity?: number; standH?: number; futureStand?: boolean } = {},
): SvgNode[] {
  const nodes: SvgNode[] = [
    R(x, y, w, h, opts.fill ?? p.cardSurface, opts.stroke ?? p.ink, 1.7, opts.rx ?? 2.5, opts.fillOpacity),
    Y(points, lineColor, 2.0, true, true),
  ];
  if (opts.standH) {
    const cx = x + w / 2;
    nodes.push(
      opts.futureStand
        ? L(cx, y + h, cx, y + h + opts.standH, p.sage, 2.2)
        : R(cx - 5, y + h, 10, opts.standH, p.ink),
    );
  }
  return nodes;
}

/** Shared terracotta pot & 3-leaf indoor tree (office & penthouse_estate). */
export function buildPottedPlantNodes(
  cx: number,
  baseY: number,
  p: DioramaPalette,
  opts: { potW?: number; potH?: number; stemH?: number; leafRx?: number; leafRy?: number; leafFill?: string; potSw?: number } = {},
): SvgNode[] {
  const ink = p.ink;
  const hw = (opts.potW ?? 34) / 2;
  const bhw = Math.round(hw * 0.66);
  const potTopY = baseY - (opts.potH ?? 32);
  const stemTopY = potTopY - (opts.stemH ?? 54);
  const rx = opts.leafRx ?? 13;
  const ry = opts.leafRy ?? 8;
  const leaf = opts.leafFill ?? p.sage;
  return [
    P(`M ${cx - hw} ${potTopY} L ${cx + hw} ${potTopY} L ${cx + bhw} ${baseY} L ${cx - bhw} ${baseY} Z`, p.coralSoft, ink, opts.potSw ?? 1.6, J),
    L(cx, potTopY, cx, stemTopY, ink, 2.0),
    E(cx - rx, potTopY - Math.round((opts.stemH ?? 54) * 0.58), rx, ry, leaf, ink, 1.45),
    E(cx + rx, potTopY - Math.round((opts.stemH ?? 54) * 0.72), rx, ry, leaf, ink, 1.45),
    E(cx, stemTopY - 4, rx - 0.5, ry, leaf, ink, 1.45),
  ];
}

/** Shared 3-bulb brass chandelier (penthouse_estate & banquet). */
export function buildChandelierNodes(
  cx: number,
  barHalfW: number,
  sideOff: number,
  p: DioramaPalette,
  opts: { sideY?: number; midY?: number; sideR?: number; midR?: number; multiGlow?: boolean } = {},
): SvgNode[] {
  const ink = p.ink;
  const sy = opts.sideY ?? 30;
  const my = opts.midY ?? 31;
  const sr = opts.sideR ?? 6.5;
  const mr = opts.midR ?? 7.5;
  const glows: SvgNode[] = opts.multiGlow
    ? [
        E(cx, 33, 52, 9, p.ochre, undefined, undefined, 0.16),
        E(cx - sideOff, 34, 15, 4.5, p.ochre, undefined, undefined, 0.14),
        E(cx + sideOff, 34, 15, 4.5, p.ochre, undefined, undefined, 0.14),
      ]
    : [E(cx, 38, 76, 12, p.ochre, undefined, undefined, 0.18)];
  return [
    ...glows,
    L(cx, -420, cx, 22, ink, 2.0),
    L(cx - barHalfW, 22, cx + barHalfW, 22, p.ochre, 2.3, true),
    C(cx - sideOff, sy, sr, p.ochre, ink, 1.35),
    C(cx, my, mr, p.ochre, ink, 1.35),
    C(cx + sideOff, sy, sr, p.ochre, ink, 1.35),
  ];
}

/** Shared bioluminescent botanical pod (bio_sanctuary & bio_lab). */
export function buildBioPodNodes(
  p: DioramaPalette,
  opts: { leafFill?: string; domeStroke?: string; showBlossom?: boolean; domeFill?: string } = {},
): SvgNode[] {
  const ink = p.ink;
  const leaf = opts.leafFill ?? p.sage;
  return [
    P('M 14 162 L 14 60 C 14 20 100 20 100 60 L 100 162 Z', opts.domeFill ?? p.skyBio, opts.domeStroke ?? p.sage, 1.9, 0.56),
    L(57, 154, 57, 70, p.sage, 2.6, true),
    E(42, 104, 13.5, 7.2, leaf, ink, 1.35),
    E(72, 90, 13.5, 7.2, leaf, ink, 1.35),
    opts.showBlossom
      ? C(57, 54, 11, p.coralSoft, p.coral, 1.4, 0.75)
      : E(57, 66, 12, 7, leaf, ink, 1.4),
    L(6, 162, 108, 162, ink, 2.4, true),
  ];
}

/** Cast-iron wood/briquette stove with vertical stovepipe (x=84..94 -> world 640..650, clear of notice board) & firewood crate. */
export function buildHistoricStoveNodes(p: DioramaPalette): SvgNode {
  const ink = p.ink;
  return G({ 'data-il-historic-stove': 'true' }, [
    R(84, -650, 10, 732, p.inkSoft, ink, 1.3),
    L(81, 82, 97, 82, ink, 2.2, true),
    R(64, 82, 48, 60, p.faceInk, ink, 1.8, 3),
    L(64, 100, 112, 100, p.inkSoft, 1.2),
    L(64, 128, 112, 128, p.inkSoft, 1.2),
    L(72, 142, 69, 154, ink, 2.4, true),
    L(104, 142, 107, 154, ink, 2.4, true),
    R(76, 107, 24, 14, p.coral, p.ochre, 1.3, 1.5, 0.85),
    ...[82, 88, 94].map((gx) => L(gx, 107, gx, 121, p.faceInk, 1.3)),
    R(67, 70, 14, 12, p.slateSoft, ink, 1.2, 2),
    P('M 70 70 C 70 64 78 64 78 70', 'none', ink, 1.2, CAP),
    ...buildWoodBox(10, 122, 44, 32, p, 0.48, 1.5),
    ...[20, 31, 42].map((lx) => C(lx, 118, 5, p.ochreSoft, ink, 1.2)),
    ...[26, 37].map((lx) => C(lx, 111, 4.5, p.ochreSoft, ink, 1.1)),
  ]);
}

export function buildSparkleStar(
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke?: string,
): SvgNode {
  const ir = Number((r * 0.32).toFixed(1));
  return P(
    `M ${cx} ${cy - r} L ${cx + ir} ${cy - ir} L ${cx + r} ${cy} L ${cx + ir} ${cy + ir} L ${cx} ${cy + r} L ${cx - ir} ${cy + ir} L ${cx - r} ${cy} L ${cx - ir} ${cy - ir} Z`,
    fill,
    stroke,
    stroke ? 1.0 : undefined,
    J,
  );
}

export function buildHeartNode(
  cx: number,
  cy: number,
  s: number,
  fill: string,
  stroke: string,
  strokeWidth = 1.2,
): SvgNode {
  return G(`translate(${cx}, ${cy}) scale(${s})`, [
    P(
      'M 0 6 C -6 2 -8 -1.5 -6.8 -4.4 C -5.8 -6.8 -2.3 -7 0 -4.2 C 2.3 -7 5.8 -6.8 6.8 -4.4 C 8 -1.5 6 2 0 6 Z',
      fill,
      stroke,
      strokeWidth,
      J,
    ),
  ]);
}

/** Historic window muntin grid + 1950~1953 X-tape + optional ceiling tin lamps. */
export function buildHistoricWindowDecor(
  rect: { x: number; y: number; w: number; h: number },
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  tapeCols: number,
  vMuntins: readonly (number | readonly [number, number])[],
  hMuntins: readonly number[],
  lamps: readonly (number | readonly [number, number])[] = [],
): SvgNode[] {
  const { x, y, w, h } = rect;
  return [
    ...buildWartimeWindowTapeNodes(rect, spec, p, tapeCols),
    ...vMuntins.map((entry) => {
      const [vx, sw] = typeof entry === 'number' ? [entry, 2.2] : entry;
      return L(vx, y, vx, y + h, p.windowFrame, sw);
    }),
    ...hMuntins.map((hy) => L(x, hy, x + w, hy, p.windowFrame, 1.5)),
    ...lamps.flatMap((entry) => {
      const [lx, cy] = typeof entry === 'number' ? [entry, 28] : entry;
      return buildBareTinLampNodes(lx, p, cy);
    }),
  ];
}

/** Shared weathered wooden shelf cabinet with stocked bottles/jars (clinic & bio_lab historic). */
export function buildHistoricBottleCabinet(
  x: number,
  y: number,
  w: number,
  h: number,
  shelvesY: readonly number[],
  bottles: readonly (readonly [number, number, number, number, string])[],
  p: DioramaPalette,
): SvgNode[] {
  return [
    ...buildWoodBox(x, y, w, h, p, 0.46),
    ...shelvesY.map((sy) => L(x, sy, x + w, sy, p.ink, 1.45)),
    ...bottles.map(([bx, by, bw, bh, fill]) => R(bx, by, bw, bh, fill, p.ink, 1.3, 2)),
  ];
}

export function buildVenueShellNodes(p: DioramaPalette, opts: VenueShellOptions = {}): SvgNode[] {
  const rustic = Boolean(opts.historicRustic);
  const floorLineFill = opts.floorLineFill ?? (rustic ? p.windowFrame : p.floorLine);
  const hLine = (y: number, col: string, sw: number, op?: number, extra?: Record<string, string | number>) =>
    L(-700, y, 1420, y, col, sw, false, extra ? (op !== undefined ? { strokeOpacity: op, ...extra } : extra) : op);
  const nodes: SvgNode[] = [
    R(-700, 42, 2120, 304, opts.wallFill ?? (rustic ? p.wallAlt : p.wall)),
    R(-700, -420, 2120, 462, opts.ceilingFill ?? p.wallAlt, undefined, undefined, undefined, 0.6),
    hLine(42, opts.accentTrim ?? floorLineFill, rustic ? 2.2 : 1.6),
  ];

  if (rustic) {
    nodes.push(
      R(-700, 30, 2120, 14, p.windowFrame, undefined, undefined, undefined, 0.32),
      ...[118, 246, 474, 602].map((bx) => L(bx, 44, bx, 278, p.windowFrame, 0.9, false, 0.16)),
      R(8, 44, 14, 302, p.windowFrame, undefined, undefined, undefined, 0.3),
      R(698, 44, 14, 302, p.windowFrame, undefined, undefined, undefined, 0.3),
      R(-700, 278, 2120, 68, p.floor),
      R(-700, 278, 2120, 68, p.windowFrame, undefined, undefined, undefined, 0.24),
      hLine(278, p.windowFrame, 2.2),
      ...[296, 314, 332].map((py) => hLine(py, p.windowFrame, 1.0, 0.34)),
    );
    if (opts.wartime) {
      nodes.push(
        G({ 'data-il-wartime-wear': 'true' }, [
          P('M 164 252 Q 178 242 194 247 Q 204 244 212 253 Q 198 260 180 257 Q 168 259 164 252 Z', p.windowFrame, undefined, undefined, 0.16),
          P('M 174 249 L 188 254 L 198 251', 'none', p.inkSoft, 0.9, { ...CAP, strokeOpacity: 0.42 }),
          P('M 538 236 L 544 252 L 539 266', 'none', p.inkSoft, 1.1, { ...CAP, strokeOpacity: 0.44 }),
          P('M 544 252 L 552 258', 'none', p.inkSoft, 0.9, { ...CAP, strokeOpacity: 0.36 }),
        ]),
      );
    }
  } else if (opts.wainscotY !== undefined) {
    nodes.push(
      R(-700, opts.wainscotY, 2120, 346 - opts.wainscotY, opts.wainscotFill ?? p.wallAlt),
      hLine(opts.wainscotY, opts.accentTrim ?? p.inkSoft, 1.4, 0.55),
    );
  }

  nodes.push(
    R(-700, 346, 2120, 600, opts.floorFill ?? p.floor),
    hLine(350, p.faceInk, 1.6, 0.14),
    hLine(346, p.ink, 2.2),
  );

  const style = opts.floorStyle ?? 'planks';
  if (style === 'planks') {
    const plankOp = rustic ? 0.44 : 0.68;
    nodes.push(
      ...[380, 416, 452].map((fy, i) => hLine(fy, floorLineFill, 1.2, plankOp - i * 0.08)),
      ...(rustic
        ? ([[140, 346, 380], [420, 380, 416], [260, 416, 452], [560, 346, 380]] as const).map(([jx, y1, y2]) =>
            L(jx, y1, jx - 8, y2, p.windowFrame, 1.0, false, 0.28),
          )
        : []),
    );
  } else if (style === 'tiles') {
    nodes.push(
      hLine(384, floorLineFill, 1.1, 0.55),
      hLine(426, floorLineFill, 1.1, 0.5),
      ...[80, 180, 280, 380, 480, 580, 680].map((tx) => L(tx, 346, tx - 36, 480, floorLineFill, 1.0, false, 0.4)),
    );
  } else if (style === 'track') {
    nodes.push(
      hLine(382, p.paperWhite, 1.6, 0.45, { strokeDasharray: '12 10' }),
      hLine(434, floorLineFill, 1.3, 0.55),
    );
  } else {
    nodes.push(hLine(396, floorLineFill, 1.0, 0.36), hLine(444, floorLineFill, 1.0, 0.28));
  }

  return nodes;
}
