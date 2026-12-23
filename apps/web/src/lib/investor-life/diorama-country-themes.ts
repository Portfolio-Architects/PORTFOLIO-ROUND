import { isKoreanWarYear, type CountryId, type DioramaSceneSpec } from './avatar-diorama.js';
import { buildEraShellDecorNodes, resolveEraVisualTone } from './diorama-room-defs-svg.js';
import {
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSO as SO,
  svgUrl,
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
  buildWallFinishNodes: (spec: DioramaSceneSpec, p: DioramaPalette, defsPrefix?: string) => SvgNode[];
  buildSkylineNodes: (spec: DioramaSceneSpec, rect: WindowRect, p: DioramaPalette) => SvgNode[];
  buildWindowFrameNodes: (spec: DioramaSceneSpec, rect: WindowRect, p: DioramaPalette, defsPrefix?: string) => SvgNode[];
}

function buildKrWallFinishNodes(spec: DioramaSceneSpec, p: DioramaPalette, defsPrefix?: string): SvgNode[] {
  const band = (y: number, h: number, fill: string, op?: number) => R(-700, y, 2120, h, fill, op);
  const rule = (y: number, col: string, sw: number, op?: number) => L(-700, y, 1420, y, col, sw, op);
  const eraTone = resolveEraVisualTone(spec);
  if (spec.roomTier === 'hanok_floor') {
    return [
      // Heavy exposed dark-walnut ceiling crossbeam (대들보) + carved wood dado
      band(24, 18, p.windowFrame, 0.5),
      ...(defsPrefix ? [R(-700, 24, 2120, 18, svgUrl(defsPrefix, 'wood-grain'), 0.85)] : []),
      rule(44, p.faceInk, 2.4, 0.2),
      rule(42, p.windowFrame, 2.4, 0.85),
      band(288, 58, p.wallAlt),
      band(288, 58, p.windowFrame, 0.36),
      ...(defsPrefix ? [R(-700, 288, 2120, 58, svgUrl(defsPrefix, 'wood-grain'), 0.72)] : []),
      ...Array.from({ length: 24 }, (_, i) => L(22 + i * 29, 290, 22 + i * 29, 345, p.faceInk, 0.9, 0.16)),
      rule(290.5, p.faceInk, 1.5, 0.18),
      rule(288, p.windowFrame, 2.4, 0.85),
      // Two bold hanok timber pillars (clearing outer x<=36 / x>=674 habit prop zones) with bracket capitals
      ...[178, 530].flatMap((px) => [
        R(px, 42, 12, 246, p.windowFrame, 0.48),
        ...(defsPrefix ? [R(px, 42, 12, 246, svgUrl(defsPrefix, 'wood-grain'), 0.82)] : []),
        R(px - 4, 42, 20, 7, p.windowFrame, 0.54),
        L(px + 2.5, 44, px + 2.5, 286, p.paperWhite, 0.85, 0.2),
        L(px + 10, 44, px + 10, 286, p.faceInk, 1.1, 0.22),
      ]),
    ];
  }
  if (spec.roomTier === 'bio_sanctuary') {
    return [
      ...buildEraShellDecorNodes('future_bio', p, defsPrefix),
      // Backlit biophilic botanical arches & subtle living leaf wisps inside the glass niches
      P('M 54 278 Q 76 232 62 186', 'none', p.sage, 1.4, SO(0.42)),
      E(52, 228, 7, 3.4, p.sage, 0.28),
      E(74, 206, 7, 3.4, p.sage, 0.28),
      P('M 666 278 Q 644 232 658 186', 'none', p.sage, 1.4, SO(0.42)),
      E(668, 228, 7, 3.4, p.sage, 0.28),
      E(646, 206, 7, 3.4, p.sage, 0.28),
      ...(defsPrefix
        ? [
            G({ 'data-il-amb-glow': 'true' }, [
              C(86, 206, 42, svgUrl(defsPrefix, 'screen-halo'), 0.38),
              C(634, 206, 42, svgUrl(defsPrefix, 'screen-halo'), 0.38),
            ]),
          ]
        : []),
      rule(332, p.sage, 1.4, 0.58),
    ];
  }
  if (eraTone === 'future_ai' || eraTone === 'future_bio') {
    return [
      ...buildEraShellDecorNodes(eraTone, p, defsPrefix),
      band(324, 22, eraTone === 'future_bio' ? p.sageSoft : p.slateSoft, 0.65),
      rule(324, p.sage, 1.35, 0.62),
      rule(325.5, p.paperWhite, 0.9, 0.3),
    ];
  }
  if (eraTone === 'classic') {
    // Pre-1975 non-hanok rooms (e.g., 1956~1974 industrial era): warm wood beam + wainscot
    return [
      band(30, 12, p.windowFrame, 0.34),
      rule(42, p.windowFrame, 1.9, 0.72),
      band(298, 48, p.windowFrame, 0.28),
      ...Array.from({ length: 24 }, (_, i) => L(24 + i * 29, 300, 24 + i * 29, 345, p.faceInk, 0.8, 0.13)),
      rule(298, p.windowFrame, 1.8, 0.68),
    ];
  }
  if (spec.roomTier === 'penthouse_estate') {
    return [
      band(42, 8, p.wallAlt, 0.65),
      rule(50, p.floorLine, 1.0, 0.58),
      rule(51.5, p.faceInk, 1.1, 0.1),
      band(306, 40, p.wallAlt),
      rule(306, p.inkSoft, 1.3, 0.48),
      rule(307.5, p.paperWhite, 0.9, 0.35),
      rule(313, p.floorLine, 1.0, 0.45),
      // Subtle architectural wainscot panel recesses
      R(32, 316, 126, 22, 'none', p.inkSoft, 0.85, 1.5, SO(0.24)),
      R(562, 316, 126, 22, 'none', p.inkSoft, 0.85, 1.5, SO(0.24)),
    ];
  }
  if (spec.roomTier === 'owned_home') {
    return [
      band(320, 26, p.wallAlt),
      rule(320, p.inkSoft, 1.2, 0.42),
      rule(321.5, p.paperWhite, 0.85, 0.32),
      rule(328, p.floorLine, 0.9, 0.38),
    ];
  }
  if (spec.roomTier === 'warm_home') {
    return [
      band(322, 24, p.wallAlt),
      rule(322, p.inkSoft, 1.1, 0.36),
      rule(323.5, p.paperWhite, 0.8, 0.28),
    ];
  }
  // compact_rent: humble baseboard trim with faint wallpaper vertical stripe whisper
  return [
    ...[96, 168, 552, 624].map((sx) => L(sx, 44, sx, 330, p.floorLine, 0.75, 0.2)),
    band(330, 16, p.wallAlt),
    rule(330, p.floorLine, 1.1),
  ];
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
    spec.windowRegion,
  );
}

function buildKrWindowFrameNodes(
  spec: DioramaSceneSpec,
  rect: WindowRect,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const { x, y, w, h, rx } = rect;
  const nodes: SvgNode[] = [
    // Subtle outer frame recessed wall shadow
    R(x - 1, y - 1, w + 2, h + 3, 'none', p.faceInk, 2.2, rx, SO(0.1)),
    R(x, y, w, h, 'none', p.ink, 2.2, rx),
  ];

  if (spec.eraWindow === 'hanok_1900' || spec.eraWindow === 'market_1945' || spec.roomTier === 'hanok_floor') {
    nodes.push(
      // Warm translucent changhoji paper sheen & bold dark-timber lattice frame
      R(x + 1, y + 1, w - 2, h - 2, p.ochreSoft, 0.2, rx),
      R(x, y, w, h, 'none', p.windowFrame, 3.6, rx),
      ...(isKoreanWarYear(spec.year) ? buildWartimeWindowTapeNodes(rect, spec, p, 2) : []),
      L(x + w / 2, y, x + w / 2, y + h, p.windowFrame, 2.8),
      L(x + w / 4, y, x + w / 4, y + h, p.windowFrame, 1.5, 0.78),
      L(x + (w * 3) / 4, y, x + (w * 3) / 4, y + h, p.windowFrame, 1.5, 0.78),
      L(x, y + h / 3, x + w, y + h / 3, p.windowFrame, 1.5, 0.78),
      L(x, y + (h * 2) / 3, x + w, y + (h * 2) / 3, p.windowFrame, 1.5, 0.78),
      L(x - 12, y + h + 3.5, x + w + 12, y + h + 3.5, p.windowFrame, 3.2, true),
      L(x - 8, y + h + 7, x + w + 8, y + h + 7, p.faceInk, 1.2, true, 0.2),
    );
  } else if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(
      ...(defsPrefix ? [R(x + 2, y + 2, w - 4, h - 4, svgUrl(defsPrefix, 'glass-sheen'), 0.45, Math.max(4, rx - 2))] : []),
      R(x, y, w, h, 'none', p.sage, 2.6, rx),
      R(x + 5, y + 5, w - 10, h - 10, 'none', p.sage, 1.25, Math.max(4, rx - 4), SO(0.68)),
      L(x + 14, y + h + 4, x + w - 14, y + h + 4, p.sage, 2.2, true, 0.65),
    );
  } else if (spec.eraTier === 'future') {
    nodes.push(
      ...(defsPrefix ? [R(x + 2, y + 2, w - 4, h - 4, svgUrl(defsPrefix, 'glass-sheen'), 0.48, Math.max(4, rx - 2))] : []),
      R(x, y, w, h, 'none', p.slate, 2.4, rx),
      R(x + 4, y + 4, w - 8, h - 8, 'none', p.sage, 1.3, Math.max(4, rx - 3), SO(0.72)),
      L(x + w / 2, y + 4, x + w / 2, y + h - 4, p.sage, 1.2, 0.45),
      ...(spec.roomTier === 'penthouse_estate'
        ? [
            L(x + w * 0.25, y + 4, x + w * 0.25, y + h - 4, p.sage, 1.0, 0.34),
            L(x + w * 0.75, y + 4, x + w * 0.75, y + h - 4, p.sage, 1.0, 0.34),
          ]
        : []),
      L(x - 6, y + h + 3.5, x + w + 6, y + h + 3.5, p.sage, 2.2, true, 0.8),
    );
  } else {
    nodes.push(
      ...(defsPrefix ? [R(x + 1, y + 1, w - 2, h - 2, svgUrl(defsPrefix, 'glass-sheen'), 0.48, rx)] : []),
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
        C(x - rodOut, y - 8, 2.4, p.ochre, p.inkSoft, 0.9),
        C(x + w + rodOut, y - 8, 2.4, p.ochre, p.inkSoft, 0.9),
        G({ 'data-il-amb-sway': 'curtain' }, [
          P(`M ${x - drapeTopOut} ${y - 6} L ${x + 22} ${y - 6} C ${x + 14} ${y + h * 0.45} ${x + 10} ${y + h * 0.75} ${x + 16} ${y + h + 14} L ${x - drapeOut} ${y + h + 14} Z`, curtainFill, p.inkSoft, 1.2, 0.9),
          L(x - 2, y - 4, x - 3, y + h + 12, p.faceInk, 0.9, 0.14),
          L(x + 9, y - 4, x + 6, y + h + 12, p.paperWhite, 0.85, 0.32),
          ...(isPenthouse ? [L(x + 4, y - 4, x + 2, y + h + 12, p.inkSoft, 0.85, 0.35)] : []),
        ]),
        G({ 'data-il-amb-sway': 'curtain-r' }, [
          P(`M ${x + w + drapeTopOut} ${y - 6} L ${x + w - 22} ${y - 6} C ${x + w - 14} ${y + h * 0.45} ${x + w - 10} ${y + h * 0.75} ${x + w - 16} ${y + h + 14} L ${x + w + drapeOut} ${y + h + 14} Z`, curtainFill, p.inkSoft, 1.2, 0.9),
          L(x + w + 2, y - 4, x + w + 3, y + h + 12, p.faceInk, 0.9, 0.14),
          L(x + w - 9, y - 4, x + w - 6, y + h + 12, p.paperWhite, 0.85, 0.32),
          ...(isPenthouse ? [L(x + w - 4, y - 4, x + w - 2, y + h + 12, p.inkSoft, 0.85, 0.35)] : []),
        ]),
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
