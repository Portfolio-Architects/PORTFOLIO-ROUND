import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSO as SO,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import type { DioramaEraWindow, DioramaWindowRegion } from './diorama-types.js';

interface SkylineRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const r1 = (v: number): number => Number(v.toFixed(1));

function mkScaler(rect: SkylineRect) {
  return {
    sx: (r: number) => r1(rect.x + rect.w * r),
    sy: (r: number) => r1(rect.y + rect.h * r),
  };
}

function buildLitWindows(
  pts: readonly (readonly [number, number] | readonly [number, number, number])[],
  isNight: boolean,
  sx: (r: number) => number,
  sy: (r: number) => number,
  p: DioramaPalette,
): SvgNode[] {
  if (!isNight) return [];
  return pts.map(([rx, ry, op], idx) =>
    idx % 3 === 0
      ? G({ 'data-il-amb-twinkle': 'c' }, [R(sx(rx), sy(ry), 4.5, 5.5, p.ochre, op ?? 0.82, 0.8)])
      : R(sx(rx), sy(ry), 4.5, 5.5, p.ochre, op ?? 0.82, 0.8),
  );
}

function buildCoastalMetroSkyline(
  eraWindow: DioramaEraWindow,
  rect: SkylineRect,
  isNight: boolean,
  p: DioramaPalette,
): SvgNode[] | null {
  const ink = p.inkSoft;
  const { x, y, w, h } = rect;
  const by = y + h;
  const { sx, sy } = mkScaler(rect);

  if (eraWindow === 'growth_1975') {
    const aptWinFill = isNight ? p.ochre : p.paperWhite;
    const aptWinOp = isNight ? 0.86 : 0.48;
    const [aw, ah] = w < 180 ? [4, 5] : [6, 7];
    return [
      G({ 'data-il-skyline-region': 'coastal_metro' }, [
        P(`M ${x} ${by} Q ${sx(0.22)} ${sy(0.56)} ${sx(0.46)} ${sy(0.72)} Q ${sx(0.72)} ${sy(0.54)} ${x + w} ${sy(0.78)} L ${x + w} ${by} Z`, p.skylineFar, 0.56),
        R(sx(0.09), sy(0.48), w * 0.14, h * 0.38, p.skylineNear, ink, 1.25),
        R(sx(0.29), sy(0.54), w * 0.15, h * 0.32, p.skylineFar, ink, 1.25),
        R(sx(0.54), sy(0.46), w * 0.16, h * 0.4, p.skylineNear, ink, 1.25),
        // Harbor gantry crane silhouette on right waterfront
        L(sx(0.84), sy(0.84), sx(0.84), sy(0.5), ink, 1.6),
        L(sx(0.89), sy(0.84), sx(0.89), sy(0.54), ink, 1.3),
        L(sx(0.78), sy(0.52), sx(0.94), sy(0.46), ink, 1.6, true),
        L(sx(0.84), sy(0.5), sx(0.92), sy(0.64), ink, 0.9, 0.65),
        // Bay water band & coastal shoreline
        R(x, sy(0.84), w, h * 0.16, p.slateSoft, 0.72),
        L(x, sy(0.84), x + w, sy(0.84), ink, 1.4),
        L(sx(0.18), sy(0.91), sx(0.38), sy(0.91), p.paperWhite, 1.0, true, 0.36),
        L(sx(0.62), sy(0.93), sx(0.82), sy(0.93), p.paperWhite, 1.0, true, 0.32),
        ...[0.56, 0.68].flatMap((ry) =>
          [0.12, 0.18, 0.57, 0.63].map((rx) => R(sx(rx), sy(ry), aw, ah, aptWinFill, aptWinOp)),
        ),
        ...buildLitWindows([[0.32, 0.62, 0.78], [0.38, 0.72, 0.74]], isNight, sx, sy, p),
      ]),
    ];
  }

  if (eraWindow === 'crisis_1997') {
    return [
      G({ 'data-il-skyline-region': 'coastal_metro' }, [
        P(`M ${x} ${by} Q ${sx(0.24)} ${sy(0.58)} ${sx(0.52)} ${sy(0.74)} Q ${sx(0.78)} ${sy(0.54)} ${x + w} ${sy(0.76)} L ${x + w} ${by} Z`, p.skylineFar, 0.54),
        // Left harbor crane + mid-rise waterfront complexes
        L(sx(0.12), sy(0.84), sx(0.12), sy(0.5), ink, 1.5),
        L(sx(0.08), sy(0.52), sx(0.22), sy(0.47), ink, 1.5, true),
        R(sx(0.09), sy(0.58), w * 0.13, h * 0.28, p.skylineNear, ink, 1.25),
        R(sx(0.28), sy(0.48), w * 0.18, h * 0.38, p.skylineFar, ink, 1.25),
        R(sx(0.54), sy(0.44), w * 0.17, h * 0.42, p.skylineNear, ink, 1.3),
        R(sx(0.77), sy(0.52), w * 0.14, h * 0.34, p.skylineFar, ink, 1.25),
        // Coastal arch bridge across bay
        L(x, sy(0.82), x + w, sy(0.82), ink, 1.6),
        P(`M ${sx(0.26)} ${sy(0.82)} Q ${sx(0.39)} ${sy(0.67)} ${sx(0.52)} ${sy(0.82)} Q ${sx(0.65)} ${sy(0.67)} ${sx(0.78)} ${sy(0.82)}`, 'none', ink, 1.45, CAP),
        R(x, sy(0.84), w, h * 0.16, p.slateSoft, 0.68),
        ...buildLitWindows(
          [
            [0.11, 0.66, 0.78],
            [0.16, 0.74, 0.76],
            [0.3, 0.56],
            [0.36, 0.66],
            [0.42, 0.58],
            [0.56, 0.54],
            [0.62, 0.64],
            [0.79, 0.6],
            [0.84, 0.7],
          ],
          isNight,
          sx,
          sy,
          p,
        ),
      ]),
    ];
  }

  if (eraWindow === 'modern_2010') {
    return [
      G({ 'data-il-skyline-region': 'coastal_metro' }, [
        P(`M ${x} ${by} Q ${sx(0.22)} ${sy(0.62)} ${sx(0.48)} ${sy(0.76)} Q ${sx(0.74)} ${sy(0.56)} ${x + w} ${sy(0.72)} L ${x + w} ${by} Z`, p.skylineFar, 0.5),
        // Twin-pylon coastal suspension bridge (Gwangan / Incheon style, zero Namsan/Lotte spire)
        L(sx(0.21), sy(0.82), sx(0.21), sy(0.46), ink, 2.0),
        L(sx(0.41), sy(0.82), sx(0.41), sy(0.46), ink, 2.0),
        L(sx(0.19), sy(0.56), sx(0.23), sy(0.56), ink, 1.2),
        L(sx(0.39), sy(0.56), sx(0.43), sy(0.56), ink, 1.2),
        P(`M ${sx(0.08)} ${sy(0.78)} Q ${sx(0.15)} ${sy(0.72)} ${sx(0.21)} ${sy(0.48)} Q ${sx(0.31)} ${sy(0.76)} ${sx(0.41)} ${sy(0.48)} Q ${sx(0.47)} ${sy(0.72)} ${sx(0.53)} ${sy(0.78)}`, 'none', ink, 1.35, CAP),
        L(sx(0.06), sy(0.78), sx(0.54), sy(0.78), ink, 1.7),
        // Coastal waterfront high-rise apartments on right
        R(sx(0.55), sy(0.42), w * 0.1, h * 0.42, p.skylineNear, ink, 1.3),
        L(sx(0.58), sy(0.44), sx(0.58), sy(0.84), p.paperWhite, 0.85, 0.34),
        R(sx(0.66), sy(0.36), w * 0.08, h * 0.48, p.skylineFar, ink, 1.3),
        R(sx(0.77), sy(0.44), w * 0.13, h * 0.4, p.skylineNear, ink, 1.3),
        L(sx(0.82), sy(0.46), sx(0.82), sy(0.84), p.paperWhite, 0.85, 0.32),
        // Sea horizon & reflections
        R(x, sy(0.82), w, h * 0.18, p.slateSoft, 0.7),
        L(x, sy(0.82), x + w, sy(0.82), ink, 1.35),
        L(sx(0.18), sy(0.9), sx(0.44), sy(0.9), p.paperWhite, 1.0, true, 0.36),
        ...(isNight
          ? [
              G({ 'data-il-amb-twinkle': 'a' }, [
                C(sx(0.21), sy(0.46), 1.6, p.coral, 0.9),
                C(sx(0.41), sy(0.46), 1.6, p.coral, 0.9),
              ]),
            ]
          : []),
        ...buildLitWindows(
          [
            [0.57, 0.52],
            [0.57, 0.66],
            [0.67, 0.48],
            [0.67, 0.62],
            [0.79, 0.54],
            [0.84, 0.64],
            [0.79, 0.72, 0.74],
            [0.84, 0.52, 0.76],
          ],
          isNight,
          sx,
          sy,
          p,
        ),
      ]),
    ];
  }

  return null;
}

function buildProvincialSkyline(
  eraWindow: DioramaEraWindow,
  rect: SkylineRect,
  isNight: boolean,
  p: DioramaPalette,
): SvgNode[] | null {
  if (
    eraWindow !== 'industrial_1956' &&
    eraWindow !== 'growth_1975' &&
    eraWindow !== 'crisis_1997' &&
    eraWindow !== 'modern_2010'
  ) {
    return null;
  }

  const ink = p.inkSoft;
  const { x, y, w, h } = rect;
  const by = y + h;
  const { sx, sy } = mkScaler(rect);
  const isModernTown = eraWindow === 'crisis_1997' || eraWindow === 'modern_2010';

  const treeCluster = (cx: number, cy: number, rx: number): SvgNode[] => [
    L(sx(cx), sy(cy), sx(cx), sy(0.86), p.windowFrame, 1.4),
    E(sx(cx), sy(cy - 0.04), rx, rx * 0.65, p.sage, ink, 1.0, 0.82),
  ];

  return [
    G({ 'data-il-skyline-region': 'provincial' }, [
      // Layered provincial mountain ridges
      P(`M ${x} ${by} Q ${sx(0.2)} ${sy(0.42)} ${sx(0.42)} ${sy(0.64)} Q ${sx(0.66)} ${sy(0.36)} ${sx(0.88)} ${sy(0.6)} L ${x + w} ${sy(0.52)} L ${x + w} ${by} Z`, p.skylineFar, 0.58),
      P(`M ${x} ${by} Q ${sx(0.28)} ${sy(0.58)} ${sx(0.54)} ${sy(0.72)} Q ${sx(0.78)} ${sy(0.54)} ${x + w} ${sy(0.7)} L ${x + w} ${by} Z`, p.skylineNear, 0.42),
      // Low provincial tiled roofs & modest town houses (zero Seoul skyscrapers or towers)
      P(`M ${sx(0.1)} ${sy(0.86)} L ${sx(0.1)} ${sy(0.74)} Q ${sx(0.18)} ${sy(0.67)} ${sx(0.26)} ${sy(0.74)} L ${sx(0.26)} ${sy(0.86)} Z`, p.windowFrame, ink, 1.25, { ...J, fillOpacity: 0.65 }),
      ...(isModernTown
        ? [
            R(sx(0.3), sy(0.64), w * 0.13, h * 0.22, p.skylineNear, ink, 1.2),
            R(sx(0.56), sy(0.62), w * 0.14, h * 0.24, p.skylineFar, ink, 1.2),
            P(`M ${sx(0.76)} ${sy(0.86)} L ${sx(0.76)} ${sy(0.74)} L ${sx(0.84)} ${sy(0.68)} L ${sx(0.92)} ${sy(0.74)} L ${sx(0.92)} ${sy(0.86)} Z`, p.skylineNear, ink, 1.2, J),
          ]
        : [
            P(`M ${sx(0.31)} ${sy(0.86)} L ${sx(0.31)} ${sy(0.73)} L ${sx(0.4)} ${sy(0.67)} L ${sx(0.49)} ${sy(0.73)} L ${sx(0.49)} ${sy(0.86)} Z`, p.skylineNear, ink, 1.2, J),
            P(`M ${sx(0.56)} ${sy(0.86)} L ${sx(0.56)} ${sy(0.75)} Q ${sx(0.65)} ${sy(0.68)} ${sx(0.74)} ${sy(0.75)} L ${sx(0.74)} ${sy(0.86)} Z`, p.windowFrame, ink, 1.25, { ...J, fillOpacity: 0.62 }),
            R(sx(0.78), sy(0.74), w * 0.13, h * 0.12, p.skylineFar, ink, 1.2),
          ]),
      // Riverside trees & calm river bank
      ...treeCluster(0.06, 0.78, w < 180 ? 7 : 10),
      ...treeCluster(0.52, 0.8, w < 180 ? 6 : 9),
      ...treeCluster(0.94, 0.79, w < 180 ? 7 : 10),
      R(x, sy(0.86), w, h * 0.14, p.sageSoft, 0.56),
      L(x, sy(0.86), x + w, sy(0.86), p.sage, 1.4, SO(0.75)),
      L(sx(0.22), sy(0.93), sx(0.46), sy(0.93), p.paperWhite, 1.0, true, 0.36),
      ...buildLitWindows(
        isModernTown
          ? [
              [0.14, 0.77],
              [0.33, 0.71],
              [0.38, 0.77],
              [0.59, 0.7],
              [0.64, 0.77],
              [0.82, 0.77],
            ]
          : [
              [0.14, 0.78],
              [0.36, 0.77],
              [0.42, 0.78],
              [0.62, 0.79],
              [0.82, 0.79],
            ],
        isNight,
        sx,
        sy,
        p,
      ),
    ]),
  ];
}

export function buildRegionalSkylineNodes(
  eraWindow: DioramaEraWindow,
  rect: SkylineRect,
  isNight: boolean,
  p: DioramaPalette,
  windowRegion: DioramaWindowRegion,
): SvgNode[] | null {
  if (windowRegion === 'coastal_metro') {
    return buildCoastalMetroSkyline(eraWindow, rect, isNight, p);
  }
  if (windowRegion === 'provincial') {
    return buildProvincialSkyline(eraWindow, rect, isNight, p);
  }
  return null;
}
