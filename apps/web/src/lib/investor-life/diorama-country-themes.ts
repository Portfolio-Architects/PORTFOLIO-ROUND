import { isKoreanWarYear, type CountryId, type DioramaSceneSpec } from './avatar-diorama.js';
import {
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSO as SO,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import {
  buildKrEraSkylineNodes,
  buildWartimeWindowTapeNodes,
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
  const band = (y: number, h: number, fill: string, op?: number) => R(-700, y, 2120, h, fill, op);
  const rule = (y: number, col: string, sw: number, op?: number) => L(-700, y, 1420, y, col, sw, op);
  if (spec.roomTier === 'hanok_floor') {
    return [
      band(24, 18, p.windowFrame, 0.25),
      rule(42, p.windowFrame, 2.0, 0.7),
      band(288, 58, p.wallAlt),
      rule(288, p.windowFrame, 1.8, 0.65),
      R(178, 42, 12, 246, p.windowFrame, 0.22),
      R(530, 42, 12, 246, p.windowFrame, 0.22),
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
      P('M 22 346 C 22 108 148 76 148 346', p.sageSoft, 0.34),
      P('M 572 346 C 572 108 698 76 698 346', p.sageSoft, 0.34),
      rule(332, p.sage, 1.3, 0.45),
    ];
  }
  if (spec.eraTier === 'future') {
    return [band(324, 22, p.wallAlt), rule(324, p.sage, 1.2, 0.48)];
  }
  return [band(330, 16, p.wallAlt), rule(330, p.floorLine, 1.1)];
}

function buildKrSkylineNodes(
  spec: DioramaSceneSpec,
  rect: WindowRect,
  p: DioramaPalette,
): SvgNode[] {
  return buildKrEraSkylineNodes(
    spec.eraWindow,
    rect,
    spec.reaction?.lighting === 'night_study',
    p,
    spec.year,
  );
}

function buildKrWindowFrameNodes(
  spec: DioramaSceneSpec,
  rect: WindowRect,
  p: DioramaPalette,
): SvgNode[] {
  const { x, y, w, h, rx } = rect;
  const nodes: SvgNode[] = [R(x, y, w, h, 'none', p.ink, 2.2, rx)];

  if (spec.eraWindow === 'hanok_1900' || spec.eraWindow === 'market_1945' || spec.roomTier === 'hanok_floor') {
    nodes.push(
      ...(isKoreanWarYear(spec.year) ? buildWartimeWindowTapeNodes(rect, spec, p, 2) : []),
      L(x + w / 2, y, x + w / 2, y + h, p.windowFrame, 2.4),
      L(x + w / 4, y, x + w / 4, y + h, p.windowFrame, 1.35, 0.7),
      L(x + (w * 3) / 4, y, x + (w * 3) / 4, y + h, p.windowFrame, 1.35, 0.7),
      L(x, y + h / 3, x + w, y + h / 3, p.windowFrame, 1.35, 0.7),
      L(x, y + (h * 2) / 3, x + w, y + (h * 2) / 3, p.windowFrame, 1.35, 0.7),
      L(x - 10, y + h + 3, x + w + 10, y + h + 3, p.windowFrame, 2.6, true),
    );
  } else if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(R(x + 4, y + 4, w - 8, h - 8, 'none', p.sage, 1.2, Math.max(4, rx - 3), SO(0.6)));
  } else if (spec.eraTier === 'future') {
    nodes.push(
      R(x + 4, y + 4, w - 8, h - 8, 'none', p.sage, 1.25, Math.max(4, rx - 3), SO(0.6)),
      L(x + w / 2, y + 4, x + w / 2, y + h - 4, p.sage, 1.2, 0.45),
      ...(spec.roomTier === 'penthouse_estate'
        ? [
            L(x + w * 0.25, y + 4, x + w * 0.25, y + h - 4, p.sage, 1.0, 0.34),
            L(x + w * 0.75, y + 4, x + w * 0.75, y + h - 4, p.sage, 1.0, 0.34),
          ]
        : []),
      L(x - 6, y + h + 3, x + w + 6, y + h + 3, p.sage, 2.0, true, 0.72),
    );
  } else {
    nodes.push(
      L(x + w / 2 + 14, y + 16, x + w / 2 + 34, y + 36, p.paperWhite, 1.5, true, 0.24),
      L(x + w / 2 + 24, y + 12, x + w / 2 + 38, y + 26, p.paperWhite, 1.0, true, 0.18),
      L(x + w / 2, y, x + w / 2, y + h, p.ink, 1.6, 0.65),
      ...(spec.roomTier === 'penthouse_estate'
        ? [
            L(x + w * 0.25, y, x + w * 0.25, y + h, p.ink, 1.15, 0.34),
            L(x + w * 0.75, y, x + w * 0.75, y + h, p.ink, 1.15, 0.34),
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
              L(x + 4, y - 4, x + 2, y + h + 12, p.inkSoft, 0.85, 0.35),
              L(x + w - 4, y - 4, x + w - 2, y + h + 12, p.inkSoft, 0.85, 0.35),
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
