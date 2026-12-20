import { isKoreanWarYear, type DioramaSceneSpec } from './avatar-diorama.js';
import {
  buildEraFloorOverlayNodes,
  buildEraShellDecorNodes,
  resolveEraVisualTone,
} from './diorama-room-defs-svg.js';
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
  svgSO as SO,
  svgCO as CO,
  svgSD as SD,
  svgUrl,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';

export {
  buildClippedWindow,
  buildEraSkylineSilhouette,
  buildKrEraSkylineNodes,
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

/** Positioned group shorthand for translate(x, y) venue props (local to stage-shared chunk). */
export const svgT = (x: number, y: number, children: SvgNode[]): SvgNode => G(`translate(${x}, ${y})`, children);

/** Soft radial ground shadow for furniture & props. */
export const buildGroundShadow = (cx: number, cy: number, rx: number, ry: number, p: DioramaPalette, defsPrefix?: string): SvgNode =>
  defsPrefix ? E(cx, cy, rx, ry, svgUrl(defsPrefix, 'ground-sh')) : E(cx, cy, rx, ry, p.faceInk, 0.13);

/** Two-layer weathered dark timber box (opaque floor base + semi-opaque timber tint). */
export function buildWoodBox(x: number, y: number, w: number, h: number, p: DioramaPalette, op = 0.48, sw = 1.8): SvgNode[] {
  return [R(x, y, w, h, p.floor, null, 1), R(x, y, w, h, p.windowFrame, p.ink, sw, 1, op)];
}

/** Hanging vintage fluorescent ceiling tube fixture (형광등, 1966~2004). */
export function buildFluorescentTubeNodes(x: number, w: number, p: DioramaPalette, h = 8, rx = 3): SvgNode[] {
  const inset = Math.min(20, Math.round(w * 0.14));
  return [L(x + inset, -420, x + inset, 26, p.ink, 1.3), L(x + w - inset, -420, x + w - inset, 26, p.ink, 1.3), R(x, 26, w, h, p.lamp, p.ink, 1.4, rx)];
}

/** Modern ceiling light fixture: hanging fluorescent tube (1975~2004) or flush LED ceiling bar (2005~2026). */
export function buildModernCeilingLightNodes(year: number, p: DioramaPalette, x = 304, w = 112, tubeH = 8): SvgNode[] {
  return year < 2005 ? buildFluorescentTubeNodes(x, w, p, tubeH, tubeH >= 10 ? 4 : 3) : [R(x, 34, w, 8, p.lamp, p.ink, 1.3, 3)];
}

/** Chunky beige CRT desktop/analyzer monitor (1985~2004) with recessed glass screen & optional wide CRT pedestal. */
export function buildCrtMonitorNodes(
  x: number,
  y: number,
  w: number,
  h: number,
  p: DioramaPalette,
  screenFill = p.cardSurface,
  content?: string | SvgNode[],
  lineColor?: string,
  standH = 0,
  standW = 22,
  padX = 6,
  padY = 6,
  screenH?: number,
  rx = 3,
  sw = 1.75,
): SvgNode[] {
  const sh = screenH ?? h - padY * 2 - 2;
  const nodes: SvgNode[] = [
    R(x, y, w, h, p.wallAlt, p.ink, sw, rx),
    R(x + padX, y + padY, w - padX * 2, sh, screenFill, p.ink, 1.2, 1.5),
  ];
  if (Array.isArray(content)) nodes.push(...content);
  else if (content && lineColor) nodes.push(Y(content, lineColor, 1.8, true, true));
  if (standH) nodes.push(R(Math.round(x + (w - standW) / 2), y + h, standW, standH, p.ink));
  return nodes;
}

/** Compact screen device (smartphone dock, tablet, or laptop) with dark bezel & skyClear screen. */
export function buildScreenDeviceNodes(
  x: number, y: number, w: number, h: number, p: DioramaPalette,
  inset = 1.5, baseY?: number, basePad = 1, baseW = 1.5,
): SvgNode[] {
  const nodes: SvgNode[] = [
    R(x, y, w, h, p.faceInk, p.ink, 1.2, 2),
    R(x + inset, y + inset, w - inset * 2, h - inset * 2 - (baseY ? 0 : 1), p.skyClear, 0.85, 1),
  ];
  if (baseY !== undefined) nodes.push(L(x - basePad, baseY, x + w + basePad, baseY, p.ink, baseW, true));
  return nodes;
}

/** Compact smartphone on desk stand (2010~2026 mobile investing & work era). */
export function buildSmartphoneDockNodes(x: number, y: number, p: DioramaPalette): SvgNode[] {
  return buildScreenDeviceNodes(x, y, 9, 15, p, 1.5, y + 15.5, 1, 1.5);
}

/** Linearly maps polyline points from [x0..x1]x[y0..y1] into [nx0..nx1]x[ny0..ny1] (keeps CRT charts inside inner bezel). */
export function scalePolylinePoints(
  pts: string, x0: number, y0: number, x1: number, y1: number, nx0: number, ny0: number, nx1: number, ny1: number,
): string {
  const kx = (nx1 - nx0) / (x1 - x0);
  const ky = (ny1 - ny0) / (y1 - y0);
  return pts
    .split(' ')
    .map((pair) => {
      const [px, py] = pair.split(',').map(Number);
      return `${Number((nx0 + (px! - x0) * kx).toFixed(1))},${Number((ny0 + (py! - y0) * ky).toFixed(1))}`;
    })
    .join(' ');
}

/** Arched translucent hydroponic glass-column planter (penthouse, owned_home, & office 2056+). */
export function buildHydroponicPlanterNodes(
  x: number,
  topY: number,
  w: number,
  baseY: number,
  p: DioramaPalette,
  leafFill = p.sage,
  archY?: number,
  sw = 1.6,
  op = 0.58,
  crown: 0 | 1 | 2 = 0,
): SvgNode[] {
  const cx = x + w / 2;
  const h = baseY - topY;
  const ay = archY ?? Math.round(topY + h * 0.28);
  const rx = Math.max(7, Math.round(w * 0.21));
  const ry = Math.max(4, Math.round(rx * 0.56));
  const stemTop = Math.round(topY + h * 0.25);
  return [
    P(`M ${x} ${baseY} L ${x} ${ay} C ${x} ${topY} ${x + w} ${topY} ${x + w} ${ay} L ${x + w} ${baseY} Z`, p.skyBio, p.sage, sw, op),
    L(cx, baseY - 4, cx, stemTop, p.sage, w >= 42 ? 2.2 : 1.8, true),
    E(cx - rx, Math.round(baseY - h * 0.39), rx, ry, leafFill, p.ink, 1.2),
    E(cx + rx, Math.round(baseY - h * 0.52), rx, ry, leafFill, p.ink, 1.2),
    ...(crown === 1 ? [C(cx, stemTop - 6, 6, p.coralSoft, p.coral, 1.1)] : crown === 2 ? [E(cx, stemTop - 2, rx - 1, ry, leafFill, p.ink, 1.25)] : []),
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
    E(cx, cordBottomY + 14, 20, 5.5, p.ochre, 0.16),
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
export function buildRusticWoodDesk(w: number, topY: number, legH: number, p: DioramaPalette, topH = 11): SvgNode[] {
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
    C(cx, baseY - 19, 13, p.ochre, 0.2),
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
  fill = p.cardSurface,
  stroke = p.ink,
  rx = 2.5,
  fillOpacity?: number,
  standH?: number,
  futureStand?: boolean,
): SvgNode[] {
  const nodes: SvgNode[] = [
    R(x, y, w, h, fill, stroke, 1.7, rx, fillOpacity),
    Y(points, lineColor, 2.0, true, true),
  ];
  if (standH) {
    const cx = x + w / 2;
    nodes.push(
      futureStand
        ? L(cx, y + h, cx, y + h + standH, p.sage, 2.2)
        : R(cx - 5, y + h, 10, standH, p.ink),
    );
  }
  return nodes;
}

/** Shared terracotta pot & 3-leaf indoor tree (office & penthouse_estate). */
export function buildPottedPlantNodes(
  cx: number,
  baseY: number,
  p: DioramaPalette,
  potW = 34,
  potH = 32,
  stemH = 54,
  leafRx = 13,
  leafRy = 8,
  leafFill = p.sage,
  potSw = 1.6,
): SvgNode[] {
  const ink = p.ink;
  const hw = potW / 2;
  const bhw = Math.round(hw * 0.66);
  const potTopY = baseY - potH;
  const stemTopY = potTopY - stemH;
  return [
    P(`M ${cx - hw} ${potTopY} L ${cx + hw} ${potTopY} L ${cx + bhw} ${baseY} L ${cx - bhw} ${baseY} Z`, p.coralSoft, ink, potSw, J),
    L(cx - hw + 3, potTopY + 3, cx + hw - 3, potTopY + 3, p.paperWhite, 1.1, true, 0.4),
    L(cx, potTopY, cx, stemTopY, ink, 2.0),
    E(cx - leafRx, potTopY - Math.round(stemH * 0.58), leafRx, leafRy, leafFill, ink, 1.45),
    E(cx + leafRx, potTopY - Math.round(stemH * 0.72), leafRx, leafRy, leafFill, ink, 1.45),
    E(cx, stemTopY - 4, leafRx - 0.5, leafRy, leafFill, ink, 1.45),
    L(cx - leafRx - 4, potTopY - Math.round(stemH * 0.58), cx - 4, potTopY - Math.round(stemH * 0.58), p.paperWhite, 0.85, true, 0.34),
    L(cx + 4, potTopY - Math.round(stemH * 0.72), cx + leafRx + 4, potTopY - Math.round(stemH * 0.72), p.paperWhite, 0.85, true, 0.34),
  ];
}

/** Shared 3-bulb brass chandelier (penthouse_estate & banquet). */
export function buildChandelierNodes(
  cx: number,
  barHalfW: number,
  sideOff: number,
  p: DioramaPalette,
  multiGlow = false,
  sideY = 30,
  midY = 31,
  sideR = 6.5,
  midR = 7.5,
): SvgNode[] {
  const ink = p.ink;
  const glows: SvgNode[] = multiGlow
    ? [
        E(cx, 33, 52, 9, p.ochre, 0.16),
        E(cx - sideOff, 34, 15, 4.5, p.ochre, 0.14),
        E(cx + sideOff, 34, 15, 4.5, p.ochre, 0.14),
      ]
    : [E(cx, 38, 76, 12, p.ochre, 0.18)];
  return [
    ...glows,
    L(cx, -420, cx, 22, ink, 2.0),
    L(cx - barHalfW, 22, cx + barHalfW, 22, p.ochre, 2.3, true),
    C(cx - sideOff, sideY, sideR, p.ochre, ink, 1.35),
    C(cx, midY, midR, p.ochre, ink, 1.35),
    C(cx + sideOff, sideY, sideR, p.ochre, ink, 1.35),
  ];
}

/** Sleek floating future ceiling halo fixture (2027+, bottom flush at y=35). */
export function buildFutureCeilingHalo(cx: number, rx: number, p: DioramaPalette, stroke = p.sage): SvgNode[] {
  return [E(cx, 30, rx + 8, 10, stroke, 0.14), L(cx, -420, cx, 21, stroke, 1.5, 0.72), E(cx, 28, rx, 7, p.lamp, stroke, 1.6, 0.76)];
}

/** Inner translucent smart-glass bezel for rounded future windows (2027+). */
export function buildFutureSmartGlassBezel(rect: { x: number; y: number; w: number; h: number; rx?: number }, p: DioramaPalette, inset = 5): SvgNode {
  return R(rect.x + inset, rect.y + inset, rect.w - inset * 2, rect.h - inset * 2, 'none', p.sage, 1.25, Math.max(4, (rect.rx ?? 16) - inset + 1), SO(0.58));
}

/** Sleek translucent arched glass dome (cafe bio-brew/terrarium, banquet holo centerpiece). */
export function buildFutureGlassDome(x: number, topY: number, w: number, baseY: number, p: DioramaPalette, inner: SvgNode[], opacity = 0.62): SvgNode[] {
  const archY = Math.round(topY + w * 0.4);
  return [P(`M ${x} ${baseY} L ${x} ${archY} C ${x} ${topY} ${x + w} ${topY} ${x + w} ${archY} L ${x + w} ${baseY} Z`, p.skyBio, p.sage, 1.5, opacity), ...inner];
}

/** Hovering holographic orbital sphere with optional projection pad (airport, banquet). */
export function buildFutureHoloOrb(cx: number, cy: number, r: number, p: DioramaPalette, isBio: boolean, padY?: number): SvgNode[] {
  return [
    C(cx, cy, r, p.skyBio, p.sage, 1.5, 0.64),
    E(cx, cy, Math.round(r * 1.35), Math.round(r * 0.38), 'none', isBio ? p.coral : p.sage, 1.3, SD('5 3')),
    C(cx, cy, Math.max(3.5, Math.round(r * 0.22)), isBio ? p.coralSoft : p.coral),
    ...(padY !== undefined ? [E(cx, padY, Math.round(r * 0.85), 4, p.sageSoft, p.sage, 1.2)] : []),
  ];
}

/** Sculpted curved futuristic bench/table top with flared legs (park_gym, airport, banquet). */
export function buildFutureCurvedBench(x: number, y: number, w: number, h: number, footY: number, p: DioramaPalette): SvgNode[] {
  const lx = x + 16;
  const rx = x + w - 16;
  const midY = Math.round((y + h + footY) / 2);
  return [
    R(x, y, w, h, p.cardSurface, p.sage, 1.7, Math.round(h / 2)),
    P(`M ${lx} ${y + h} Q ${lx + 6} ${midY} ${lx - 2} ${footY} M ${rx} ${y + h} Q ${rx - 6} ${midY} ${rx + 2} ${footY}`, 'none', p.sage, 2.3, CAP),
  ];
}

/** Shared bioluminescent botanical pod (bio_sanctuary & bio_lab). */
export function buildBioPodNodes(
  p: DioramaPalette,
  leafFill = p.sage,
  domeFill = p.skyBio,
  domeStroke = p.sage,
  showBlossom = false,
): SvgNode[] {
  const ink = p.ink;
  return [
    P('M 14 162 L 14 60 C 14 20 100 20 100 60 L 100 162 Z', domeFill, domeStroke, 1.9, 0.56),
    L(57, 154, 57, 70, p.sage, 2.6, true),
    E(42, 104, 13.5, 7.2, leafFill, ink, 1.35),
    E(72, 90, 13.5, 7.2, leafFill, ink, 1.35),
    showBlossom
      ? C(57, 54, 11, p.coralSoft, p.coral, 1.4, 0.75)
      : E(57, 66, 12, 7, leafFill, ink, 1.4),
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

/** Shared shelf cabinet with stocked bottles/jars (historic wood box when fill omitted; modern rect when fill set). */
export function buildHistoricBottleCabinet(
  x: number,
  y: number,
  w: number,
  h: number,
  shelvesY: readonly number[],
  bottles: readonly (readonly [number, number, number, number, string])[],
  p: DioramaPalette,
  modernFill?: string,
): SvgNode[] {
  const sw = modernFill ? 1.2 : 1.3;
  return [
    ...(modernFill ? [R(x, y, w, h, modernFill, p.ink, 1.7, 3)] : buildWoodBox(x, y, w, h, p, 0.46)),
    ...shelvesY.map((sy) => L(x, sy, x + w, sy, p.ink, 1.4)),
    ...bottles.map(([bx, by, bw, bh, fill]) => R(bx, by, bw, bh, fill, p.ink, sw, 2)),
  ];
}

export function buildVenueShellNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  modernAccent: string,
  floorStyle: 'planks' | 'tiles' | 'clean' = 'planks',
  modernWainscotY?: number,
  wainscotFill?: string,
  modernWallFill?: string,
  defsPrefix?: string,
): SvgNode[] {
  const era = spec.eraTier;
  const eraTone = resolveEraVisualTone(spec);
  const rustic = era === 'historic';
  const isFuture = era === 'future';
  const accentTrim = rustic ? p.windowFrame : isFuture ? p.sage : modernAccent;
  const floorLineFill = rustic ? p.windowFrame : isFuture ? p.sage : p.floorLine;
  const hLine = (y: number, col: string, sw: number, op?: number) => L(-700, y, 1420, y, col, sw, op);
  const wallFill =
    (era === 'modern' ? modernWallFill : undefined) ??
    (defsPrefix ? svgUrl(defsPrefix, 'wall-g') : rustic ? p.wallAlt : p.wall);
  const nodes: SvgNode[] = [
    R(-700, 42, 2120, 304, wallFill),
    R(-700, -420, 2120, 462, isFuture ? (eraTone === 'future_bio' ? p.skyBio : p.slateSoft) : p.wallAlt, 0.65),
    hLine(42, accentTrim, rustic ? 2.4 : 1.6),
    ...buildEraShellDecorNodes(eraTone, p, defsPrefix, { isVenue: true }),
    ...(defsPrefix ? [R(-700, 42, 2120, 304, svgUrl(defsPrefix, 'wall-vig'))] : []),
  ];

  if (rustic && isKoreanWarYear(spec.year)) {
    nodes.push(
      G({ 'data-il-wartime-wear': 'true' }, [
        P('M 164 252 Q 178 242 194 247 Q 204 244 212 253 Q 198 260 180 257 Q 168 259 164 252 Z', p.windowFrame, 0.16),
        P('M 174 249 L 188 254 L 198 251', 'none', p.inkSoft, 0.9, CO(0.42)),
        P('M 538 236 L 544 252 L 539 266', 'none', p.inkSoft, 1.1, CO(0.44)),
        P('M 544 252 L 552 258', 'none', p.inkSoft, 0.9, CO(0.36)),
      ]),
    );
  } else if (era === 'modern' && modernWainscotY !== undefined) {
    nodes.push(
      R(-700, modernWainscotY, 2120, 346 - modernWainscotY, wainscotFill ?? p.wallAlt),
      hLine(modernWainscotY, accentTrim, 1.4, 0.55),
    );
  }

  nodes.push(
    R(-700, 346, 2120, 600, defsPrefix ? svgUrl(defsPrefix, 'floor-g') : p.floor),
    ...buildEraFloorOverlayNodes(eraTone, p, defsPrefix),
    ...(defsPrefix && !rustic && !isFuture && floorStyle === 'planks'
      ? [R(-700, 346, 2120, 600, svgUrl(defsPrefix, 'wood-grain'), 0.62)]
      : []),
    hLine(350, p.faceInk, 1.6, 0.14),
    hLine(346, isFuture ? p.sage : p.ink, 2.2),
  );

  if (floorStyle === 'planks' && !isFuture) {
    const plankOp = rustic ? 0.54 : 0.68;
    nodes.push(
      ...[380, 416, 452].map((fy, i) => hLine(fy, floorLineFill, 1.2, plankOp - i * 0.08)),
      ...(rustic
        ? ([[140, 346, 380], [420, 380, 416], [260, 416, 452], [560, 346, 380]] as const).map(([jx, y1, y2]) =>
            L(jx, y1, jx - 8, y2, p.windowFrame, 1.1, 0.36),
          )
        : []),
    );
  } else if (floorStyle === 'tiles' && !isFuture) {
    nodes.push(
      hLine(384, floorLineFill, 1.1, 0.55),
      hLine(426, floorLineFill, 1.1, 0.5),
      ...[80, 180, 280, 380, 480, 580, 680].map((tx) => L(tx, 346, tx - 36, 480, floorLineFill, 1.0, 0.4)),
    );
  } else if (!isFuture) {
    nodes.push(hLine(396, floorLineFill, 1.0, 0.36), hLine(444, floorLineFill, 1.0, 0.28));
  }

  return nodes;
}
