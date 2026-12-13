import type { CountryId, DioramaSceneSpec } from './avatar-diorama.js';
import {
  svgCirc as C,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';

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

const J = { strokeLinejoin: 'round' } as const;

function buildKrWallFinishNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  if (spec.roomTier === 'hanok_floor') {
    return [
      R(-700, 24, 2120, 18, p.windowFrame, undefined, undefined, undefined, { fillOpacity: 0.25 }),
      L(-700, 42, 1420, 42, p.windowFrame, 2.0, false, { strokeOpacity: 0.7 }),
      R(-700, 288, 2120, 58, p.wallAlt),
      L(-700, 288, 1420, 288, p.windowFrame, 1.8, false, { strokeOpacity: 0.65 }),
      R(18, 42, 12, 304, p.windowFrame, undefined, undefined, undefined, { fillOpacity: 0.22 }),
      R(690, 42, 12, 304, p.windowFrame, undefined, undefined, undefined, { fillOpacity: 0.22 }),
    ];
  }
  if (spec.roomTier === 'penthouse_estate') {
    return [
      R(-700, 306, 2120, 40, p.wallAlt),
      L(-700, 306, 1420, 306, p.inkSoft, 1.3, false, { strokeOpacity: 0.45 }),
      R(32, 58, 126, 234, 'none', p.floorLine, 1.1, undefined, { strokeOpacity: 0.5 }),
      R(562, 58, 126, 234, 'none', p.floorLine, 1.1, undefined, { strokeOpacity: 0.5 }),
    ];
  }
  if (spec.roomTier === 'owned_home') {
    return [
      R(-700, 320, 2120, 26, p.wallAlt),
      L(-700, 320, 1420, 320, p.inkSoft, 1.2, false, { strokeOpacity: 0.4 }),
    ];
  }
  if (spec.roomTier === 'bio_sanctuary') {
    return [
      P('M 22 346 C 22 108 148 76 148 346', p.sageSoft, undefined, undefined, { fillOpacity: 0.34 }),
      P('M 572 346 C 572 108 698 76 698 346', p.sageSoft, undefined, undefined, { fillOpacity: 0.34 }),
      L(-700, 332, 1420, 332, p.sage, 1.3, false, { strokeOpacity: 0.45 }),
    ];
  }
  return [
    R(-700, 330, 2120, 16, p.wallAlt),
    L(-700, 330, 1420, 330, p.floorLine, 1.1),
  ];
}

function buildKrSkylineNodes(
  spec: DioramaSceneSpec,
  rect: WindowRect,
  p: DioramaPalette,
): SvgNode[] {
  const ink = p.inkSoft;
  const { x, y, w, h } = rect;
  const by = y + h;
  const sx = (ratio: number) => Number((x + w * ratio).toFixed(1));
  const sy = (ratio: number) => Number((y + h * ratio).toFixed(1));

  switch (spec.eraWindow) {
    case 'hanok_1900':
      return [
        P(`M ${x} ${by} Q ${sx(0.24)} ${sy(0.52)} ${sx(0.5)} ${sy(0.72)} Q ${sx(0.76)} ${sy(0.48)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, { fillOpacity: 0.62 }),
        P(`M ${sx(0.08)} ${by} L ${sx(0.15)} ${sy(0.74)} Q ${sx(0.32)} ${sy(0.68)} ${sx(0.49)} ${sy(0.74)} L ${sx(0.56)} ${by} Z`, p.skylineNear, ink, 1.4, J),
        P(`M ${sx(0.52)} ${by} L ${sx(0.59)} ${sy(0.78)} Q ${sx(0.75)} ${sy(0.72)} ${sx(0.91)} ${sy(0.78)} L ${sx(0.96)} ${by} Z`, p.skylineNear, ink, 1.3, J),
      ];
    case 'market_1945':
      return [
        C(sx(0.74), sy(0.34), 16, p.coralSoft, undefined, undefined, { fillOpacity: 0.65 }),
        P(`M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.66)} ${sy(0.76)} Q ${sx(0.84)} ${sy(0.6)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, { fillOpacity: 0.56 }),
        P(`M ${sx(0.1)} ${by} L ${sx(0.1)} ${sy(0.75)} L ${sx(0.38)} ${sy(0.68)} L ${sx(0.38)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.43)} ${by} L ${sx(0.43)} ${sy(0.78)} L ${sx(0.7)} ${sy(0.72)} L ${sx(0.7)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.74)} ${by} L ${sx(0.74)} ${sy(0.8)} L ${sx(0.93)} ${sy(0.75)} L ${sx(0.93)} ${by} Z`, p.skylineFar, ink, 1.2),
      ];
    case 'industrial_1956':
      return [
        P(`M ${x} ${by} Q ${sx(0.44)} ${sy(0.62)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, { fillOpacity: 0.5 }),
        R(sx(0.14), sy(0.64), w * 0.24, h * 0.36, p.skylineNear, ink, 1.3),
        R(sx(0.31), sy(0.34), 11, h * 0.32, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.33)} ${sy(0.32)} C ${sx(0.36)} ${sy(0.22)} ${sx(0.43)} ${sy(0.25)} ${sx(0.48)} ${sy(0.18)} C ${sx(0.53)} ${sy(0.14)} ${sx(0.58)} ${sy(0.16)} ${sx(0.62)} ${sy(0.12)}`, 'none', p.paperWhite, 3.2, { strokeLinecap: 'round', strokeOpacity: 0.78 }),
        R(sx(0.48), sy(0.6), w * 0.18, h * 0.4, p.skylineNear, ink, 1.3),
        R(sx(0.71), sy(0.72), w * 0.22, h * 0.28, p.skylineFar, ink, 1.2),
      ];
    case 'growth_1975':
      return [
        R(sx(0.12), sy(0.42), w * 0.17, h * 0.58, p.skylineNear, ink, 1.3),
        R(sx(0.33), sy(0.5), w * 0.16, h * 0.5, p.skylineFar, ink, 1.3),
        R(sx(0.54), sy(0.36), w * 0.16, h * 0.64, p.skylineNear, ink, 1.3),
        R(sx(0.74), sy(0.52), w * 0.16, h * 0.48, p.skylineFar, ink, 1.3),
        L(x, sy(0.88), x + w, sy(0.88), ink, 1.6),
        ...[0.15, 0.22, 0.57, 0.64].map((rx) => R(sx(rx), sy(0.54), 6, 7, p.ochreSoft)),
        ...[0.15, 0.22, 0.57, 0.64].map((rx) => R(sx(rx), sy(0.68), 6, 7, p.ochreSoft)),
      ];
    case 'crisis_1997':
      return [
        R(sx(0.08), sy(0.56), w * 0.12, h * 0.44, p.skylineFar, ink, 1.2),
        R(sx(0.18), sy(0.42), w * 0.13, h * 0.58, p.skylineNear, ink, 1.3),
        R(sx(0.34), sy(0.28), w * 0.14, h * 0.72, p.skylineFar, ink, 1.3),
        P(`M ${sx(0.52)} ${by} L ${sx(0.52)} ${sy(0.34)} L ${sx(0.59)} ${sy(0.2)} L ${sx(0.66)} ${sy(0.34)} L ${sx(0.66)} ${by} Z`, p.skylineNear, ink, 1.35),
        R(sx(0.7), sy(0.48), w * 0.14, h * 0.52, p.skylineFar, ink, 1.3),
        R(sx(0.85), sy(0.6), w * 0.11, h * 0.4, p.skylineNear, ink, 1.2),
      ];
    case 'modern_2010':
      return [
        P(`M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.62)} ${by} Z`, p.skylineFar, undefined, undefined, { fillOpacity: 0.52 }),
        L(sx(0.31), sy(0.76), sx(0.31), sy(0.3), ink, 2.2, true),
        R(sx(0.31) - 8, sy(0.44), 16, 8, p.coral, ink, 1.2, 1.5),
        R(sx(0.52), sy(0.44), w * 0.12, h * 0.56, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.68)} ${by} L ${sx(0.72)} ${sy(0.2)} L ${sx(0.76)} ${by} Z`, p.skylineNear, ink, 1.3),
        R(sx(0.79), sy(0.5), w * 0.12, h * 0.5, p.skylineFar, ink, 1.3),
        R(sx(0.91), sy(0.62), w * 0.08, h * 0.38, p.skylineNear, ink, 1.2),
      ];
    case 'future_ai_2027':
      return [
        P(`M ${sx(0.14)} ${by} L ${sx(0.14)} ${sy(0.38)} Q ${sx(0.22)} ${sy(0.26)} ${sx(0.3)} ${sy(0.38)} L ${sx(0.3)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.48)} ${by} L ${sx(0.48)} ${sy(0.28)} Q ${sx(0.56)} ${sy(0.16)} ${sx(0.64)} ${sy(0.28)} L ${sx(0.64)} ${by} Z`, p.skylineFar, ink, 1.3),
        L(sx(0.3), sy(0.52), sx(0.48), sy(0.52), p.sage, 4.0),
        P(`M ${x} ${sy(0.84)} Q ${sx(0.5)} ${sy(0.66)} ${x + w} ${sy(0.82)}`, 'none', p.coral, 2.0, { strokeDasharray: '8 5' }),
        P(`M ${sx(0.73)} ${by} L ${sx(0.73)} ${sy(0.44)} Q ${sx(0.81)} ${sy(0.34)} ${sx(0.89)} ${sy(0.44)} L ${sx(0.89)} ${by} Z`, p.skylineNear, ink, 1.3),
      ];
    case 'bio_2056':
      return [
        P(`M ${x} ${by} Q ${sx(0.3)} ${sy(0.64)} ${sx(0.6)} ${sy(0.84)} Q ${sx(0.8)} ${sy(0.64)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, { fillOpacity: 0.42 }),
        C(sx(0.32), sy(0.54), 30, p.sageSoft, p.sage, 1.4),
        P(`M ${sx(0.14)} ${by} C ${sx(0.14)} ${sy(0.56)} ${sx(0.34)} ${sy(0.46)} ${sx(0.34)} ${by} Z`, p.skylineFar, ink, 1.3, { fillOpacity: 0.72 }),
        P(`M ${sx(0.48)} ${by} C ${sx(0.48)} ${sy(0.42)} ${sx(0.7)} ${sy(0.34)} ${sx(0.7)} ${by} Z`, p.sageSoft, p.sage, 1.5),
        C(sx(0.59), sy(0.6), 10, p.paperWhite, undefined, undefined, { fillOpacity: 0.68 }),
        P(`M ${sx(0.74)} ${by} C ${sx(0.74)} ${sy(0.56)} ${sx(0.92)} ${sy(0.52)} ${sx(0.92)} ${by} Z`, p.skylineNear, ink, 1.3, { fillOpacity: 0.64 }),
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
    const latticeOp = { strokeOpacity: 0.7 } as const;
    nodes.push(
      L(x + w / 2, y, x + w / 2, y + h, p.windowFrame, 2.4),
      L(x + w / 4, y, x + w / 4, y + h, p.windowFrame, 1.35, false, latticeOp),
      L(x + (w * 3) / 4, y, x + (w * 3) / 4, y + h, p.windowFrame, 1.35, false, latticeOp),
      L(x, y + h / 3, x + w, y + h / 3, p.windowFrame, 1.35, false, latticeOp),
      L(x, y + (h * 2) / 3, x + w, y + (h * 2) / 3, p.windowFrame, 1.35, false, latticeOp),
      L(x - 10, y + h + 3, x + w + 10, y + h + 3, p.windowFrame, 2.6, true),
    );
  } else if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(
      R(x + 4, y + 4, w - 8, h - 8, 'none', p.sage, 1.2, Math.max(4, rx - 3), {
        strokeOpacity: 0.6,
      }),
    );
  } else {
    nodes.push(
      L(x + w / 2, y, x + w / 2, y + h, p.ink, 1.6, false, { strokeOpacity: 0.65 }),
      L(x - 10, y + h + 3, x + w + 10, y + h + 3, p.ink, 2.4, true),
    );
    if (
      spec.roomTier === 'warm_home' ||
      spec.roomTier === 'owned_home' ||
      spec.roomTier === 'penthouse_estate'
    ) {
      const curtainFill = spec.roomTier === 'penthouse_estate' ? p.ochreSoft : p.wallAlt;
      const op = { fillOpacity: 0.88 } as const;
      nodes.push(
        L(x - 18, y - 8, x + w + 18, y - 8, p.inkSoft, 1.8, true),
        P(`M ${x - 12} ${y - 6} L ${x + 22} ${y - 6} C ${x + 14} ${y + h * 0.45} ${x + 10} ${y + h * 0.75} ${x + 16} ${y + h + 14} L ${x - 14} ${y + h + 14} Z`, curtainFill, p.inkSoft, 1.2, op),
        P(`M ${x + w + 12} ${y - 6} L ${x + w - 22} ${y - 6} C ${x + w - 14} ${y + h * 0.45} ${x + w - 10} ${y + h * 0.75} ${x + w - 16} ${y + h + 14} L ${x + w + 14} ${y + h + 14} Z`, curtainFill, p.inkSoft, 1.2, op),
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
