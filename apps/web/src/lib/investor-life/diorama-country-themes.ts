import type { CountryId, DioramaSceneSpec } from './avatar-diorama.js';
import { svgEl as el, type DioramaPalette, type SvgNode } from './diorama-svg-primitives.js';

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
  const nodes: SvgNode[] = [];
  if (spec.roomTier === 'hanok_floor') {
    // Traditional exposed wooden ceiling beam & lower hanji wainscot
    nodes.push(
      el('rect', { x: -700, y: 24, width: 2120, height: 18, fill: p.windowFrame, fillOpacity: 0.25 }),
      el('line', { x1: -700, y1: 42, x2: 1420, y2: 42, stroke: p.windowFrame, strokeWidth: 2.0, strokeOpacity: 0.7 }),
      el('rect', { x: -700, y: 288, width: 2120, height: 58, fill: p.wallAlt }),
      el('line', { x1: -700, y1: 288, x2: 1420, y2: 288, stroke: p.windowFrame, strokeWidth: 1.8, strokeOpacity: 0.65 }),
      // Vertical timber pillars
      el('rect', { x: 18, y: 42, width: 12, height: 304, fill: p.windowFrame, fillOpacity: 0.22 }),
      el('rect', { x: 690, y: 42, width: 12, height: 304, fill: p.windowFrame, fillOpacity: 0.22 }),
    );
  } else if (spec.roomTier === 'penthouse_estate') {
    // Refined wainscoting panels & crown trim
    nodes.push(
      el('rect', { x: -700, y: 306, width: 2120, height: 40, fill: p.wallAlt }),
      el('line', { x1: -700, y1: 306, x2: 1420, y2: 306, stroke: p.inkSoft, strokeWidth: 1.3, strokeOpacity: 0.45 }),
      el('rect', { x: 32, y: 58, width: 126, height: 234, fill: 'none', stroke: p.floorLine, strokeWidth: 1.1, strokeOpacity: 0.5 }),
      el('rect', { x: 562, y: 58, width: 126, height: 234, fill: 'none', stroke: p.floorLine, strokeWidth: 1.1, strokeOpacity: 0.5 }),
    );
  } else if (spec.roomTier === 'owned_home') {
    nodes.push(
      el('rect', { x: -700, y: 320, width: 2120, height: 26, fill: p.wallAlt }),
      el('line', { x1: -700, y1: 320, x2: 1420, y2: 320, stroke: p.inkSoft, strokeWidth: 1.2, strokeOpacity: 0.4 }),
    );
  } else if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(
      el('path', { d: 'M 22 346 C 22 108 148 76 148 346', fill: p.sageSoft, fillOpacity: 0.34 }),
      el('path', { d: 'M 572 346 C 572 108 698 76 698 346', fill: p.sageSoft, fillOpacity: 0.34 }),
      el('line', { x1: -700, y1: 332, x2: 1420, y2: 332, stroke: p.sage, strokeWidth: 1.3, strokeOpacity: 0.45 }),
    );
  } else {
    // Subtle baseboard for compact_rent & warm_home
    nodes.push(
      el('rect', { x: -700, y: 330, width: 2120, height: 16, fill: p.wallAlt }),
      el('line', { x1: -700, y1: 330, x2: 1420, y2: 330, stroke: p.floorLine, strokeWidth: 1.1 }),
    );
  }
  return nodes;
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
        el('path', {
          d: `M ${x} ${by} Q ${sx(0.24)} ${sy(0.52)} ${sx(0.5)} ${sy(0.72)} Q ${sx(0.76)} ${sy(0.48)} ${x + w} ${by} Z`,
          fill: p.skylineFar,
          fillOpacity: 0.62,
        }),
        el('path', {
          d: `M ${sx(0.08)} ${by} L ${sx(0.15)} ${sy(0.74)} Q ${sx(0.32)} ${sy(0.68)} ${sx(0.49)} ${sy(0.74)} L ${sx(0.56)} ${by} Z`,
          fill: p.skylineNear,
          stroke: ink,
          strokeWidth: 1.4,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: `M ${sx(0.52)} ${by} L ${sx(0.59)} ${sy(0.78)} Q ${sx(0.75)} ${sy(0.72)} ${sx(0.91)} ${sy(0.78)} L ${sx(0.96)} ${by} Z`,
          fill: p.skylineNear,
          stroke: ink,
          strokeWidth: 1.3,
          strokeLinejoin: 'round',
        }),
      ];
    case 'market_1945':
      return [
        el('circle', { cx: sx(0.74), cy: sy(0.34), r: 16, fill: p.coralSoft, fillOpacity: 0.65 }),
        el('path', {
          d: `M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.66)} ${sy(0.76)} Q ${sx(0.84)} ${sy(0.6)} ${x + w} ${by} Z`,
          fill: p.skylineFar,
          fillOpacity: 0.56,
        }),
        el('path', {
          d: `M ${sx(0.1)} ${by} L ${sx(0.1)} ${sy(0.75)} L ${sx(0.38)} ${sy(0.68)} L ${sx(0.38)} ${by} Z`,
          fill: p.skylineNear,
          stroke: ink,
          strokeWidth: 1.3,
        }),
        el('path', {
          d: `M ${sx(0.43)} ${by} L ${sx(0.43)} ${sy(0.78)} L ${sx(0.7)} ${sy(0.72)} L ${sx(0.7)} ${by} Z`,
          fill: p.skylineNear,
          stroke: ink,
          strokeWidth: 1.3,
        }),
        el('path', {
          d: `M ${sx(0.74)} ${by} L ${sx(0.74)} ${sy(0.8)} L ${sx(0.93)} ${sy(0.75)} L ${sx(0.93)} ${by} Z`,
          fill: p.skylineFar,
          stroke: ink,
          strokeWidth: 1.2,
        }),
      ];
    case 'industrial_1956':
      return [
        el('path', {
          d: `M ${x} ${by} Q ${sx(0.44)} ${sy(0.62)} ${x + w} ${by} Z`,
          fill: p.skylineFar,
          fillOpacity: 0.5,
        }),
        el('rect', { x: sx(0.14), y: sy(0.64), width: w * 0.24, height: h * 0.36, fill: p.skylineNear, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: sx(0.31), y: sy(0.34), width: 11, height: h * 0.32, fill: p.skylineNear, stroke: ink, strokeWidth: 1.3 }),
        el('path', {
          d: `M ${sx(0.33)} ${sy(0.32)} C ${sx(0.36)} ${sy(0.22)} ${sx(0.43)} ${sy(0.25)} ${sx(0.48)} ${sy(0.18)} C ${sx(0.53)} ${sy(0.14)} ${sx(0.58)} ${sy(0.16)} ${sx(0.62)} ${sy(0.12)}`,
          fill: 'none',
          stroke: p.paperWhite,
          strokeWidth: 3.2,
          strokeLinecap: 'round',
          strokeOpacity: 0.78,
        }),
        el('rect', { x: sx(0.48), y: sy(0.6), width: w * 0.18, height: h * 0.4, fill: p.skylineNear, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: sx(0.71), y: sy(0.72), width: w * 0.22, height: h * 0.28, fill: p.skylineFar, stroke: ink, strokeWidth: 1.2 }),
      ];
    case 'growth_1975':
      return [
        el('rect', { x: sx(0.12), y: sy(0.42), width: w * 0.17, height: h * 0.58, fill: p.skylineNear, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: sx(0.33), y: sy(0.5), width: w * 0.16, height: h * 0.5, fill: p.skylineFar, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: sx(0.54), y: sy(0.36), width: w * 0.16, height: h * 0.64, fill: p.skylineNear, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: sx(0.74), y: sy(0.52), width: w * 0.16, height: h * 0.48, fill: p.skylineFar, stroke: ink, strokeWidth: 1.3 }),
        el('line', { x1: x, y1: sy(0.88), x2: x + w, y2: sy(0.88), stroke: ink, strokeWidth: 1.6 }),
        ...[0.15, 0.22, 0.57, 0.64].map((rx) =>
          el('rect', { x: sx(rx), y: sy(0.54), width: 6, height: 7, fill: p.ochreSoft }),
        ),
        ...[0.15, 0.22, 0.57, 0.64].map((rx) =>
          el('rect', { x: sx(rx), y: sy(0.68), width: 6, height: 7, fill: p.ochreSoft }),
        ),
      ];
    case 'crisis_1997':
      return [
        el('rect', { x: sx(0.08), y: sy(0.56), width: w * 0.12, height: h * 0.44, fill: p.skylineFar, stroke: ink, strokeWidth: 1.2 }),
        el('rect', { x: sx(0.18), y: sy(0.42), width: w * 0.13, height: h * 0.58, fill: p.skylineNear, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: sx(0.34), y: sy(0.28), width: w * 0.14, height: h * 0.72, fill: p.skylineFar, stroke: ink, strokeWidth: 1.3 }),
        el('path', {
          d: `M ${sx(0.52)} ${by} L ${sx(0.52)} ${sy(0.34)} L ${sx(0.59)} ${sy(0.2)} L ${sx(0.66)} ${sy(0.34)} L ${sx(0.66)} ${by} Z`,
          fill: p.skylineNear,
          stroke: ink,
          strokeWidth: 1.35,
        }),
        el('rect', { x: sx(0.7), y: sy(0.48), width: w * 0.14, height: h * 0.52, fill: p.skylineFar, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: sx(0.85), y: sy(0.6), width: w * 0.11, height: h * 0.4, fill: p.skylineNear, stroke: ink, strokeWidth: 1.2 }),
      ];
    case 'modern_2010':
      return [
        el('path', {
          d: `M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.62)} ${by} Z`,
          fill: p.skylineFar,
          fillOpacity: 0.52,
        }),
        // Namsan tower silhouette
        el('line', { x1: sx(0.31), y1: sy(0.76), x2: sx(0.31), y2: sy(0.3), stroke: ink, strokeWidth: 2.2, strokeLinecap: 'round' }),
        el('rect', { x: sx(0.31) - 8, y: sy(0.44), width: 16, height: 8, rx: 1.5, fill: p.coral, stroke: ink, strokeWidth: 1.2 }),
        el('rect', { x: sx(0.52), y: sy(0.44), width: w * 0.12, height: h * 0.56, fill: p.skylineNear, stroke: ink, strokeWidth: 1.3 }),
        // Lotte-style tapered landmark tower
        el('path', {
          d: `M ${sx(0.68)} ${by} L ${sx(0.72)} ${sy(0.2)} L ${sx(0.76)} ${by} Z`,
          fill: p.skylineNear,
          stroke: ink,
          strokeWidth: 1.3,
        }),
        el('rect', { x: sx(0.79), y: sy(0.5), width: w * 0.12, height: h * 0.5, fill: p.skylineFar, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: sx(0.91), y: sy(0.62), width: w * 0.08, height: h * 0.38, fill: p.skylineNear, stroke: ink, strokeWidth: 1.2 }),
      ];
    case 'future_ai_2027':
      return [
        el('path', {
          d: `M ${sx(0.14)} ${by} L ${sx(0.14)} ${sy(0.38)} Q ${sx(0.22)} ${sy(0.26)} ${sx(0.3)} ${sy(0.38)} L ${sx(0.3)} ${by} Z`,
          fill: p.skylineNear,
          stroke: ink,
          strokeWidth: 1.3,
        }),
        el('path', {
          d: `M ${sx(0.48)} ${by} L ${sx(0.48)} ${sy(0.28)} Q ${sx(0.56)} ${sy(0.16)} ${sx(0.64)} ${sy(0.28)} L ${sx(0.64)} ${by} Z`,
          fill: p.skylineFar,
          stroke: ink,
          strokeWidth: 1.3,
        }),
        el('line', { x1: sx(0.3), y1: sy(0.52), x2: sx(0.48), y2: sy(0.52), stroke: p.sage, strokeWidth: 4.0 }),
        el('path', {
          d: `M ${x} ${sy(0.84)} Q ${sx(0.5)} ${sy(0.66)} ${x + w} ${sy(0.82)}`,
          fill: 'none',
          stroke: p.coral,
          strokeWidth: 2.0,
          strokeDasharray: '8 5',
        }),
        el('path', {
          d: `M ${sx(0.73)} ${by} L ${sx(0.73)} ${sy(0.44)} Q ${sx(0.81)} ${sy(0.34)} ${sx(0.89)} ${sy(0.44)} L ${sx(0.89)} ${by} Z`,
          fill: p.skylineNear,
          stroke: ink,
          strokeWidth: 1.3,
        }),
      ];
    case 'bio_2056':
      return [
        el('path', {
          d: `M ${x} ${by} Q ${sx(0.3)} ${sy(0.64)} ${sx(0.6)} ${sy(0.84)} Q ${sx(0.8)} ${sy(0.64)} ${x + w} ${by} Z`,
          fill: p.skylineFar,
          fillOpacity: 0.42,
        }),
        el('circle', { cx: sx(0.32), cy: sy(0.54), r: 30, fill: p.sageSoft, stroke: p.sage, strokeWidth: 1.4 }),
        el('path', {
          d: `M ${sx(0.14)} ${by} C ${sx(0.14)} ${sy(0.56)} ${sx(0.34)} ${sy(0.46)} ${sx(0.34)} ${by} Z`,
          fill: p.skylineFar,
          fillOpacity: 0.72,
          stroke: ink,
          strokeWidth: 1.3,
        }),
        el('path', {
          d: `M ${sx(0.48)} ${by} C ${sx(0.48)} ${sy(0.42)} ${sx(0.7)} ${sy(0.34)} ${sx(0.7)} ${by} Z`,
          fill: p.sageSoft,
          stroke: p.sage,
          strokeWidth: 1.5,
        }),
        el('circle', { cx: sx(0.59), cy: sy(0.6), r: 10, fill: p.paperWhite, fillOpacity: 0.68 }),
        el('path', {
          d: `M ${sx(0.74)} ${by} C ${sx(0.74)} ${sy(0.56)} ${sx(0.92)} ${sy(0.52)} ${sx(0.92)} ${by} Z`,
          fill: p.skylineNear,
          fillOpacity: 0.64,
          stroke: ink,
          strokeWidth: 1.3,
        }),
      ];
  }
}

function buildKrWindowFrameNodes(
  spec: DioramaSceneSpec,
  rect: WindowRect,
  p: DioramaPalette,
): SvgNode[] {
  const { x, y, w, h, rx } = rect;
  const nodes: SvgNode[] = [
    el('rect', { x, y, width: w, height: h, rx, fill: 'none', stroke: p.ink, strokeWidth: 2.2 }),
  ];

  if (spec.eraWindow === 'hanok_1900' || spec.eraWindow === 'market_1945') {
    // Traditional Korean hanok lattice 창호지 grid
    nodes.push(
      el('line', { x1: x + w / 2, y1: y, x2: x + w / 2, y2: y + h, stroke: p.windowFrame, strokeWidth: 2.4 }),
      el('line', { x1: x + w / 4, y1: y, x2: x + w / 4, y2: y + h, stroke: p.windowFrame, strokeWidth: 1.35, strokeOpacity: 0.7 }),
      el('line', { x1: x + (w * 3) / 4, y1: y, x2: x + (w * 3) / 4, y2: y + h, stroke: p.windowFrame, strokeWidth: 1.35, strokeOpacity: 0.7 }),
      el('line', { x1: x, y1: y + h / 3, x2: x + w, y2: y + h / 3, stroke: p.windowFrame, strokeWidth: 1.35, strokeOpacity: 0.7 }),
      el('line', { x1: x, y1: y + (h * 2) / 3, x2: x + w, y2: y + (h * 2) / 3, stroke: p.windowFrame, strokeWidth: 1.35, strokeOpacity: 0.7 }),
      el('line', { x1: x - 10, y1: y + h + 3, x2: x + w + 10, y2: y + h + 3, stroke: p.windowFrame, strokeWidth: 2.6, strokeLinecap: 'round' }),
    );
  } else if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(
      el('rect', { x: x + 4, y: y + 4, width: w - 8, height: h - 8, rx: Math.max(4, rx - 3), fill: 'none', stroke: p.sage, strokeWidth: 1.2, strokeOpacity: 0.6 }),
    );
  } else {
    // Modern sash window + subtle curtains for cozy/owned homes
    nodes.push(
      el('line', { x1: x + w / 2, y1: y, x2: x + w / 2, y2: y + h, stroke: p.ink, strokeWidth: 1.6, strokeOpacity: 0.65 }),
      el('line', { x1: x - 10, y1: y + h + 3, x2: x + w + 10, y2: y + h + 3, stroke: p.ink, strokeWidth: 2.4, strokeLinecap: 'round' }),
    );
    if (spec.roomTier === 'warm_home' || spec.roomTier === 'owned_home' || spec.roomTier === 'penthouse_estate') {
      const curtainFill = spec.roomTier === 'penthouse_estate' ? p.ochreSoft : p.wallAlt;
      nodes.push(
        el('line', { x1: x - 18, y1: y - 8, x2: x + w + 18, y2: y - 8, stroke: p.inkSoft, strokeWidth: 1.8, strokeLinecap: 'round' }),
        el('path', {
          d: `M ${x - 12} ${y - 6} L ${x + 22} ${y - 6} C ${x + 14} ${y + h * 0.45} ${x + 10} ${y + h * 0.75} ${x + 16} ${y + h + 14} L ${x - 14} ${y + h + 14} Z`,
          fill: curtainFill,
          fillOpacity: 0.88,
          stroke: p.inkSoft,
          strokeWidth: 1.2,
        }),
        el('path', {
          d: `M ${x + w + 12} ${y - 6} L ${x + w - 22} ${y - 6} C ${x + w - 14} ${y + h * 0.45} ${x + w - 10} ${y + h * 0.75} ${x + w - 16} ${y + h + 14} L ${x + w + 14} ${y + h + 14} Z`,
          fill: curtainFill,
          fillOpacity: 0.88,
          stroke: p.inkSoft,
          strokeWidth: 1.2,
        }),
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

/**
 * Pluggable Phase 2 country architectural room theme registry.
 * Phase 1 provides 'kr' and falls back cleanly for unimplemented country archetypes.
 */
export const COUNTRY_ROOM_THEMES: Partial<Record<CountryId, CountryRoomTheme>> = {
  kr: KR_ROOM_THEME,
};

export function resolveCountryRoomTheme(countryId?: CountryId | null): CountryRoomTheme {
  if (countryId && COUNTRY_ROOM_THEMES[countryId]) {
    return COUNTRY_ROOM_THEMES[countryId]!;
  }
  return KR_ROOM_THEME;
}
