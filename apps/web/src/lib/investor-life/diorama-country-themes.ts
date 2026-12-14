import { isKoreanWarYear, type CountryId, type DioramaSceneSpec } from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import {
  buildWartimeSmokeNodes,
  buildWartimeWindowTapeNodes,
  mkRectScaler,
} from './diorama-venues-shared.js';

export interface WindowRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
}

export interface CountryRoomTheme {
  id: CountryId;
  label: string;
  buildWallFinishNodes: (spec: DioramaSceneSpec, p: DioramaPalette) => SvgNode[];
  buildSkylineNodes: (spec: DioramaSceneSpec, rect: WindowRect, p: DioramaPalette) => SvgNode[];
  buildWindowFrameNodes: (spec: DioramaSceneSpec, rect: WindowRect, p: DioramaPalette) => SvgNode[];
}

function buildKrWallFinishNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const band = (y: number, h: number, fill: string, op?: number) =>
    R(-700, y, 2120, h, fill, undefined, undefined, undefined, op);
  const rule = (y: number, col: string, sw: number, op?: number) =>
    L(-700, y, 1420, y, col, sw, false, op);
  if (spec.roomTier === 'hanok_floor') {
    return [
      band(24, 18, p.windowFrame, 0.25),
      rule(42, p.windowFrame, 2.0, 0.7),
      band(288, 58, p.wallAlt),
      rule(288, p.windowFrame, 1.8, 0.65),
      R(18, 42, 12, 304, p.windowFrame, undefined, undefined, undefined, 0.22),
      R(690, 42, 12, 304, p.windowFrame, undefined, undefined, undefined, 0.22),
    ];
  }
  if (spec.roomTier === 'penthouse_estate') {
    return [
      band(42, 8, p.wallAlt, 0.6),
      rule(50, p.floorLine, 1.0, 0.58),
      band(306, 40, p.wallAlt),
      rule(306, p.inkSoft, 1.3, 0.48),
      rule(313, p.floorLine, 1.0, 0.45),
    ];
  }
  if (spec.roomTier === 'owned_home') {
    return [band(320, 26, p.wallAlt), rule(320, p.inkSoft, 1.2, 0.4)];
  }
  if (spec.roomTier === 'bio_sanctuary') {
    return [
      P('M 22 346 C 22 108 148 76 148 346', p.sageSoft, undefined, undefined, 0.34),
      P('M 572 346 C 572 108 698 76 698 346', p.sageSoft, undefined, undefined, 0.34),
      rule(332, p.sage, 1.3, 0.45),
    ];
  }
  return [band(330, 16, p.wallAlt), rule(330, p.floorLine, 1.1)];
}

function buildKrSkylineNodes(
  spec: DioramaSceneSpec,
  rect: WindowRect,
  p: DioramaPalette,
): SvgNode[] {
  const ink = p.inkSoft;
  const { x, y, w, h } = rect;
  const by = y + h;
  const { sx, sy } = mkRectScaler(rect);
  const isNight = spec.reaction?.lighting === 'night_study';
  const litWin = (rx: number, ry: number, op = 0.82) => R(sx(rx), sy(ry), 4.5, 5.5, p.ochre, undefined, undefined, 0.8, op);
  const litList = (pts: readonly (readonly [number, number] | readonly [number, number, number])[]) =>
    isNight ? pts.map(([rx, ry, op]) => litWin(rx, ry, op)) : [];

  switch (spec.eraWindow) {
    case 'hanok_1900':
      return [
        P(`M ${x} ${by} Q ${sx(0.24)} ${sy(0.52)} ${sx(0.5)} ${sy(0.72)} Q ${sx(0.76)} ${sy(0.48)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, 0.62),
        P(`M ${sx(0.08)} ${by} L ${sx(0.12)} ${sy(0.77)} Q ${sx(0.29)} ${sy(0.695)} ${sx(0.46)} ${sy(0.77)} L ${sx(0.49)} ${by} Z`, p.skylineNear, ink, 1.4, J),
        P(`M ${sx(0.1)} ${sy(0.775)} Q ${sx(0.29)} ${sy(0.685)} ${sx(0.48)} ${sy(0.775)}`, 'none', ink, 1.6, CAP),
        P(`M ${sx(0.53)} ${by} L ${sx(0.57)} ${sy(0.79)} Q ${sx(0.74)} ${sy(0.7)} ${sx(0.91)} ${sy(0.79)} L ${sx(0.95)} ${by} Z`, p.skylineNear, ink, 1.3, J),
        P(`M ${sx(0.55)} ${sy(0.795)} Q ${sx(0.74)} ${sy(0.685)} ${sx(0.93)} ${sy(0.795)}`, 'none', ink, 1.5, CAP),
        ...litList([[0.17, 0.85, 0.84], [0.32, 0.83, 0.8], [0.62, 0.86, 0.82], [0.81, 0.85, 0.78]]),
      ];
    case 'market_1945':
      return [
        ...(isKoreanWarYear(spec.year) ? buildWartimeSmokeNodes(rect, isNight, p) : []),
        P(`M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.66)} ${sy(0.76)} Q ${sx(0.84)} ${sy(0.6)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, 0.56),
        P(`M ${sx(0.1)} ${by} L ${sx(0.1)} ${sy(0.75)} L ${sx(0.38)} ${sy(0.68)} L ${sx(0.38)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.43)} ${by} L ${sx(0.43)} ${sy(0.78)} L ${sx(0.7)} ${sy(0.72)} L ${sx(0.7)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.74)} ${by} L ${sx(0.74)} ${sy(0.8)} L ${sx(0.93)} ${sy(0.75)} L ${sx(0.93)} ${by} Z`, p.skylineFar, ink, 1.2),
        ...litList([[0.16, 0.84, 0.82], [0.27, 0.82, 0.78], [0.525, 0.85, 0.84], [0.615, 0.83, 0.78], [0.81, 0.86, 0.74]]),
        ...(isNight ? [C(sx(0.405), sy(0.83), 3.2, p.coral, undefined, undefined, 0.72)] : []),
      ];
    case 'industrial_1956':
      return [
        P(`M ${x} ${by} Q ${sx(0.44)} ${sy(0.62)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, 0.5),
        R(sx(0.14), sy(0.64), w * 0.24, h * 0.36, p.skylineNear, ink, 1.3),
        R(sx(0.31), sy(0.34), 11, h * 0.32, p.skylineNear, ink, 1.3),
        P(
          `M ${sx(0.33)} ${sy(0.32)} C ${sx(0.35)} ${sy(0.24)} ${sx(0.38)} ${sy(0.24)} ${sx(0.41)} ${sy(0.18)} C ${sx(0.43)} ${sy(0.14)} ${sx(0.445)} ${sy(0.15)} ${sx(0.46)} ${sy(0.11)}`,
          'none',
          p.paperWhite,
          3.0,
          { ...CAP, strokeOpacity: isNight ? 0.38 : 0.74 },
        ),
        R(sx(0.48), sy(0.6), w * 0.18, h * 0.4, p.skylineNear, ink, 1.3),
        R(sx(0.71), sy(0.72), w * 0.22, h * 0.28, p.skylineFar, ink, 1.2),
        ...litList([[0.17, 0.74], [0.23, 0.74], [0.17, 0.86], [0.23, 0.86], [0.52, 0.7], [0.58, 0.7], [0.52, 0.84], [0.76, 0.82], [0.83, 0.82]]),
      ];
    case 'growth_1975': {
      const aptWinFill = isNight ? p.ochre : p.paperWhite;
      const aptWinOp = isNight ? 0.86 : 0.48;
      return [
        R(sx(0.12), sy(0.42), w * 0.17, h * 0.58, p.skylineNear, ink, 1.3),
        R(sx(0.33), sy(0.5), w * 0.16, h * 0.5, p.skylineFar, ink, 1.3),
        R(sx(0.54), sy(0.36), w * 0.16, h * 0.64, p.skylineNear, ink, 1.3),
        R(sx(0.74), sy(0.52), w * 0.16, h * 0.48, p.skylineFar, ink, 1.3),
        L(x, sy(0.88), x + w, sy(0.88), ink, 1.6),
        ...[0.54, 0.68].flatMap((ry) => [0.15, 0.22, 0.57, 0.64].map((rx) => R(sx(rx), sy(ry), 6, 7, aptWinFill, undefined, undefined, undefined, aptWinOp))),
        ...litList([[0.37, 0.62, 0.74], [0.42, 0.74, 0.7], [0.79, 0.64, 0.74], [0.84, 0.74, 0.7]]),
      ];
    }
    case 'crisis_1997':
      return [
        R(sx(0.08), sy(0.56), w * 0.12, h * 0.44, p.skylineFar, ink, 1.2),
        R(sx(0.18), sy(0.42), w * 0.13, h * 0.58, p.skylineNear, ink, 1.3),
        R(sx(0.34), sy(0.28), w * 0.14, h * 0.72, p.skylineFar, ink, 1.3),
        L(sx(0.62), sy(0.23), sx(0.62), sy(0.175), ink, 1.2, true),
        P(`M ${sx(0.55)} ${by} L ${sx(0.55)} ${sy(0.35)} L ${sx(0.62)} ${sy(0.23)} L ${sx(0.69)} ${sy(0.35)} L ${sx(0.69)} ${by} Z`, p.skylineNear, ink, 1.35),
        R(sx(0.71), sy(0.48), w * 0.13, h * 0.52, p.skylineFar, ink, 1.3),
        R(sx(0.85), sy(0.6), w * 0.11, h * 0.4, p.skylineNear, ink, 1.2),
        ...litList([[0.12, 0.7, 0.72], [0.205, 0.54], [0.275, 0.66], [0.375, 0.42], [0.42, 0.58], [0.585, 0.44], [0.635, 0.62], [0.785, 0.62], [0.88, 0.72, 0.72]]),
      ];
    case 'modern_2010':
      return [
        P(`M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.62)} ${by} Z`, p.skylineFar, undefined, undefined, 0.52),
        L(sx(0.31), sy(0.76), sx(0.31), sy(0.3), ink, 2.2, true),
        ...(isNight ? [C(sx(0.31), sy(0.48), 10, p.coral, undefined, undefined, 0.24)] : []),
        R(sx(0.31) - 8, sy(0.44), 16, 8, p.coral, ink, 1.2, 1.5),
        R(sx(0.52), sy(0.44), w * 0.12, h * 0.56, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.68)} ${by} L ${sx(0.72)} ${sy(0.2)} L ${sx(0.76)} ${by} Z`, p.skylineNear, ink, 1.3),
        R(sx(0.79), sy(0.5), w * 0.12, h * 0.5, p.skylineFar, ink, 1.3),
        R(sx(0.91), sy(0.62), w * 0.08, h * 0.38, p.skylineNear, ink, 1.2),
        ...(isNight
          ? [
              C(sx(0.72), sy(0.2), 1.6, p.coral, undefined, undefined, 0.9),
              R(Number((sx(0.72) - 1.5).toFixed(1)), sy(0.54), 3, 5.5, p.ochre, undefined, undefined, 0.6, 0.78),
              R(Number((sx(0.72) - 2).toFixed(1)), sy(0.72), 4, 5.5, p.ochre, undefined, undefined, 0.7, 0.82),
            ]
          : []),
        ...litList([[0.555, 0.56], [0.595, 0.7], [0.82, 0.62], [0.86, 0.74], [0.82, 0.82, 0.72]]),
      ];
    case 'future_ai_2027':
      return [
        P(`M ${sx(0.11)} ${by} L ${sx(0.11)} ${sy(0.48)} Q ${sx(0.17)} ${sy(0.39)} ${sx(0.23)} ${sy(0.48)} L ${sx(0.23)} ${by} Z`, p.skylineFar, ink, 1.25),
        P(`M ${sx(0.29)} ${by} L ${sx(0.29)} ${sy(0.4)} Q ${sx(0.365)} ${sy(0.29)} ${sx(0.44)} ${sy(0.4)} L ${sx(0.44)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.54)} ${by} L ${sx(0.54)} ${sy(0.3)} Q ${sx(0.615)} ${sy(0.18)} ${sx(0.69)} ${sy(0.3)} L ${sx(0.69)} ${by} Z`, p.skylineFar, ink, 1.3),
        L(sx(0.44), sy(0.52), sx(0.54), sy(0.52), p.sage, isNight ? 4.2 : 3.8),
        ...(isNight ? [L(sx(0.44), sy(0.545), sx(0.54), sy(0.545), p.ochre, 1.1, false, 0.55)] : []),
        P(`M ${sx(0.77)} ${by} L ${sx(0.77)} ${sy(0.46)} Q ${sx(0.835)} ${sy(0.36)} ${sx(0.9)} ${sy(0.46)} L ${sx(0.9)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${x} ${sy(0.84)} Q ${sx(0.5)} ${sy(0.68)} ${x + w} ${sy(0.82)}`, 'none', p.coral, 2.0, { strokeDasharray: '8 5' }),
        ...litList([[0.155, 0.58, 0.76], [0.34, 0.48], [0.385, 0.62], [0.59, 0.38], [0.635, 0.54], [0.815, 0.56], [0.855, 0.68]]),
      ];
    case 'bio_2056':
      return [
        P(`M ${x} ${by} Q ${sx(0.3)} ${sy(0.64)} ${sx(0.6)} ${sy(0.84)} Q ${sx(0.8)} ${sy(0.64)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, 0.42),
        P(`M ${sx(0.12)} ${by} C ${sx(0.12)} ${sy(0.5)} ${sx(0.36)} ${sy(0.5)} ${sx(0.36)} ${by} Z`, p.skylineFar, ink, 1.3, 0.78),
        L(sx(0.24), sy(0.635), sx(0.24), by, p.sage, 1.0, false, 0.42),
        P(`M ${sx(0.34)} ${sy(0.76)} Q ${sx(0.41)} ${sy(0.68)} ${sx(0.48)} ${sy(0.74)}`, 'none', p.sage, 2.2, { ...CAP, strokeOpacity: 0.72 }),
        P(`M ${sx(0.46)} ${by} C ${sx(0.46)} ${sy(0.34)} ${sx(0.7)} ${sy(0.34)} ${sx(0.7)} ${by} Z`, p.sageSoft, p.sage, 1.5),
        P(`M ${sx(0.525)} ${by} Q ${sx(0.535)} ${sy(0.62)} ${sx(0.58)} ${sy(0.515)}`, 'none', p.sage, 1.05, { strokeOpacity: 0.48 }),
        P(`M ${sx(0.635)} ${by} Q ${sx(0.625)} ${sy(0.62)} ${sx(0.58)} ${sy(0.515)}`, 'none', p.sage, 1.05, { strokeOpacity: 0.48 }),
        P(`M ${sx(0.74)} ${by} C ${sx(0.74)} ${sy(0.52)} ${sx(0.92)} ${sy(0.52)} ${sx(0.92)} ${by} Z`, p.skylineNear, ink, 1.3, 0.74),
        ...(isNight
          ? [C(sx(0.58), sy(0.64), 7, p.sage, undefined, undefined, 0.42)]
          : [P(`M ${sx(0.52)} ${sy(0.62)} Q ${sx(0.58)} ${sy(0.52)} ${sx(0.64)} ${sy(0.62)}`, 'none', p.paperWhite, 1.4, { ...CAP, strokeOpacity: 0.45 })]),
        ...litList([[0.19, 0.78, 0.78], [0.26, 0.84, 0.74], [0.53, 0.71, 0.84], [0.6, 0.81, 0.8], [0.79, 0.77, 0.78], [0.84, 0.85, 0.72]]),
      ];
  }
}

function buildKrWindowFrameNodes(
  spec: DioramaSceneSpec,
  rect: WindowRect,
  p: DioramaPalette,
): SvgNode[] {
  const { x, y, w, h, rx } = rect;
  const nodes: SvgNode[] = [R(x, y, w, h, 'none', p.ink, 2.2, rx)];

  if (spec.eraWindow === 'hanok_1900' || spec.eraWindow === 'market_1945') {
    nodes.push(
      ...(isKoreanWarYear(spec.year) ? buildWartimeWindowTapeNodes(rect, spec, p, 2) : []),
      L(x + w / 2, y, x + w / 2, y + h, p.windowFrame, 2.4),
      L(x + w / 4, y, x + w / 4, y + h, p.windowFrame, 1.35, false, 0.7),
      L(x + (w * 3) / 4, y, x + (w * 3) / 4, y + h, p.windowFrame, 1.35, false, 0.7),
      L(x, y + h / 3, x + w, y + h / 3, p.windowFrame, 1.35, false, 0.7),
      L(x, y + (h * 2) / 3, x + w, y + (h * 2) / 3, p.windowFrame, 1.35, false, 0.7),
      L(x - 10, y + h + 3, x + w + 10, y + h + 3, p.windowFrame, 2.6, true),
    );
  } else if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(R(x + 4, y + 4, w - 8, h - 8, 'none', p.sage, 1.2, Math.max(4, rx - 3), { strokeOpacity: 0.6 }));
  } else {
    nodes.push(
      L(x + w / 2 + 14, y + 16, x + w / 2 + 34, y + 36, p.paperWhite, 1.5, true, 0.24),
      L(x + w / 2 + 24, y + 12, x + w / 2 + 38, y + 26, p.paperWhite, 1.0, true, 0.18),
      L(x + w / 2, y, x + w / 2, y + h, p.ink, 1.6, false, 0.65),
      ...(spec.roomTier === 'penthouse_estate'
        ? [
            L(x + w * 0.25, y, x + w * 0.25, y + h, p.ink, 1.15, false, 0.34),
            L(x + w * 0.75, y, x + w * 0.75, y + h, p.ink, 1.15, false, 0.34),
          ]
        : []),
      L(x - 10, y + h + 3, x + w + 10, y + h + 3, p.ink, 2.4, true),
      L(x - 6, y + h + 6.5, x + w + 6, y + h + 6.5, p.inkSoft, 1.0, true, 0.36),
    );
    if (spec.roomTier === 'warm_home' || spec.roomTier === 'owned_home' || spec.roomTier === 'penthouse_estate') {
      const isPenthouse = spec.roomTier === 'penthouse_estate';
      const curtainFill = isPenthouse ? p.ochreSoft : p.wallAlt;
      const rodOut = isPenthouse ? 10 : 18;
      const drapeOut = isPenthouse ? 8 : 14;
      const drapeTopOut = isPenthouse ? 7 : 12;
      nodes.push(
        L(x - rodOut, y - 8, x + w + rodOut, y - 8, p.inkSoft, 1.8, true),
        P(`M ${x - drapeTopOut} ${y - 6} L ${x + 22} ${y - 6} C ${x + 14} ${y + h * 0.45} ${x + 10} ${y + h * 0.75} ${x + 16} ${y + h + 14} L ${x - drapeOut} ${y + h + 14} Z`, curtainFill, p.inkSoft, 1.2, 0.88),
        P(`M ${x + w + drapeTopOut} ${y - 6} L ${x + w - 22} ${y - 6} C ${x + w - 14} ${y + h * 0.45} ${x + w - 10} ${y + h * 0.75} ${x + w - 16} ${y + h + 14} L ${x + w + drapeOut} ${y + h + 14} Z`, curtainFill, p.inkSoft, 1.2, 0.88),
        ...(isPenthouse
          ? [
              L(x + 4, y - 4, x + 2, y + h + 12, p.inkSoft, 0.85, false, 0.35),
              L(x + w - 4, y - 4, x + w - 2, y + h + 12, p.inkSoft, 0.85, false, 0.35),
            ]
          : []),
      );
    }
  }
  return nodes;
}

export const KR_ROOM_THEME: CountryRoomTheme = {
  id: 'kr',
  label: '대한민국',
  buildWallFinishNodes: buildKrWallFinishNodes,
  buildSkylineNodes: buildKrSkylineNodes,
  buildWindowFrameNodes: buildKrWindowFrameNodes,
};

export const COUNTRY_ROOM_THEMES: Partial<Record<CountryId, CountryRoomTheme>> = {
  kr: KR_ROOM_THEME,
};

export function resolveCountryRoomTheme(countryId?: CountryId | null): CountryRoomTheme {
  if (countryId && COUNTRY_ROOM_THEMES[countryId]) {
    return COUNTRY_ROOM_THEMES[countryId]!;
  }
  return KR_ROOM_THEME;
}
