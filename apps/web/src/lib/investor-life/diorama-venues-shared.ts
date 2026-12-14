import type { DioramaSceneSpec } from './avatar-diorama.js';
import {
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import type { DioramaLightingMode, DioramaStageEraTier, DioramaStageLocation } from './types.js';

export interface VenueShellOptions {
  wallFill?: string;
  ceilingFill?: string;
  floorFill?: string;
  floorLineFill?: string;
  wainscotY?: number;
  wainscotFill?: string;
  accentTrim?: string;
  floorStyle?: 'planks' | 'tiles' | 'track' | 'clean';
}

export function resolveEffectiveSky(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
): { lighting: DioramaLightingMode; skyFill: string; isNight: boolean; isStorm: boolean; isSunset: boolean } {
  const lighting: DioramaLightingMode = spec.reaction?.lighting ?? 'default';
  const isNight = lighting === 'night_study';
  const effectiveWeather =
    lighting === 'storm_dim'
      ? 'storm'
      : lighting === 'warm_sunset'
        ? 'sunset'
        : lighting === 'morning_fresh'
          ? 'clear'
          : spec.weather;
  const isStorm = !isNight && effectiveWeather === 'storm';
  const isSunset = !isNight && !isStorm && effectiveWeather === 'sunset';
  const skyFill = isNight
    ? p.skyNight
    : isStorm
      ? p.skyStorm
      : isSunset
        ? p.skySunset
        : spec.eraTier === 'future'
          ? p.skyBio
          : p.skyClear;
  return { lighting, skyFill, isNight, isStorm, isSunset };
}

export function buildSkyAtmosphereNodes(
  rect: { x: number; y: number; w: number; h: number },
  spec: DioramaSceneSpec,
  p: DioramaPalette,
): SvgNode[] {
  const { lighting, skyFill, isNight, isStorm, isSunset } = resolveEffectiveSky(spec, p);
  const { x, y, w, h } = rect;
  const nodes: SvgNode[] = [R(x, y, w, h, skyFill)];

  if (isNight) {
    nodes.push(
      P(
        `M ${x + w - 44} ${y + 24} A 11 11 0 1 0 ${x + w - 38} ${y + 42} A 10 10 0 1 1 ${x + w - 44} ${y + 24} Z`,
        p.ochre,
        undefined,
        undefined,
        { fillOpacity: 0.92 },
      ),
      C(x + w * 0.16, y + 24, 1.6, p.paperWhite, undefined, undefined, { fillOpacity: 0.85 }),
      C(x + w * 0.34, y + 36, 1.4, p.paperWhite, undefined, undefined, { fillOpacity: 0.8 }),
      C(x + w * 0.58, y + 20, 1.5, p.ochre, undefined, undefined, { fillOpacity: 0.9 }),
      C(x + w * 0.72, y + 32, 1.3, p.paperWhite, undefined, undefined, { fillOpacity: 0.78 }),
    );
  } else if (isSunset) {
    nodes.push(
      R(x, y + h - Math.min(64, h * 0.4), w, Math.min(64, h * 0.4), p.coralSoft, undefined, undefined, undefined, {
        fillOpacity: 0.42,
      }),
      C(x + w - 52, y + 34, 13, p.paperWhite, undefined, undefined, { fillOpacity: 0.82 }),
    );
  } else if (!isStorm) {
    nodes.push(
      C(
        x + w - 52,
        y + 34,
        lighting === 'morning_fresh' ? 14 : 12,
        p.ochre,
        undefined,
        undefined,
        { fillOpacity: lighting === 'morning_fresh' ? 0.9 : 0.78 },
      ),
      P(
        `M ${x + 28} ${y + 38} C ${x + 35} ${y + 28} ${x + 54} ${y + 28} ${x + 61} ${y + 38} C ${x + 68} ${y + 38} ${x + 68} ${y + 48} ${x + 58} ${y + 48} L ${x + 28} ${y + 48} Z`,
        p.paperWhite,
        undefined,
        undefined,
        { fillOpacity: 0.74 },
      ),
    );
  }

  if (isStorm) {
    const count = 8;
    for (let i = 0; i < count; i += 1) {
      const rx = Number((x + 24 + ((w - 48) * i) / (count - 1)).toFixed(1));
      const dy = (i % 3) * 12;
      nodes.push(
        L(rx, y + 14 + dy, Number((rx - 10).toFixed(1)), y + 48 + dy, p.inkSoft, 1.4, true, {
          strokeOpacity: 0.52,
        }),
      );
    }
  }
  return nodes;
}

export function buildEraSkylineSilhouette(
  rect: { x: number; y: number; w: number; h: number },
  eraTier: DioramaStageEraTier,
  isNight: boolean,
  p: DioramaPalette,
): SvgNode[] {
  const { x, y, w, h } = rect;
  const by = y + h;
  const sx = (r: number) => Number((x + w * r).toFixed(1));
  const sy = (r: number) => Number((y + h * r).toFixed(1));
  const ink = p.inkSoft;

  if (eraTier === 'historic') {
    return [
      P(`M ${x} ${by} Q ${sx(0.28)} ${sy(0.54)} ${sx(0.55)} ${sy(0.74)} Q ${sx(0.8)} ${sy(0.5)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, { fillOpacity: 0.58 }),
      P(`M ${sx(0.08)} ${by} L ${sx(0.12)} ${sy(0.76)} Q ${sx(0.28)} ${sy(0.66)} ${sx(0.44)} ${sy(0.76)} L ${sx(0.48)} ${by} Z`, p.skylineNear, ink, 1.3),
      P(`M ${sx(0.54)} ${by} L ${sx(0.58)} ${sy(0.78)} Q ${sx(0.74)} ${sy(0.68)} ${sx(0.9)} ${sy(0.78)} L ${sx(0.94)} ${by} Z`, p.skylineNear, ink, 1.3),
      ...(isNight
        ? [
            R(sx(0.22), sy(0.84), 5, 6, p.ochre, undefined, undefined, 0.8, { fillOpacity: 0.85 }),
            R(sx(0.72), sy(0.85), 5, 6, p.ochre, undefined, undefined, 0.8, { fillOpacity: 0.85 }),
          ]
        : []),
    ];
  }

  if (eraTier === 'future') {
    return [
      P(`M ${sx(0.08)} ${by} C ${sx(0.08)} ${sy(0.42)} ${sx(0.3)} ${sy(0.42)} ${sx(0.3)} ${by} Z`, p.skylineFar, p.sage, 1.2, { fillOpacity: 0.72 }),
      P(`M ${sx(0.36)} ${by} L ${sx(0.36)} ${sy(0.34)} Q ${sx(0.46)} ${sy(0.2)} ${sx(0.56)} ${sy(0.34)} L ${sx(0.56)} ${by} Z`, p.skylineNear, ink, 1.3),
      L(sx(0.56), sy(0.64), sx(0.75), sy(0.64), p.sage, 3.0),
      P(`M ${sx(0.68)} ${by} C ${sx(0.68)} ${sy(0.44)} ${sx(0.92)} ${sy(0.44)} ${sx(0.92)} ${by} Z`, p.sageSoft, p.sage, 1.3, { fillOpacity: 0.78 }),
      P(`M ${x} ${sy(0.82)} Q ${sx(0.5)} ${sy(0.68)} ${x + w} ${sy(0.8)}`, 'none', p.coral, 1.6, { strokeDasharray: '7 5' }),
      ...(isNight
        ? [
            R(sx(0.43), sy(0.46), 4.5, 5.5, p.ochre, undefined, undefined, 0.7, { fillOpacity: 0.85 }),
            C(sx(0.8), sy(0.68), 6, p.sage, undefined, undefined, { fillOpacity: 0.45 }),
          ]
        : []),
    ];
  }

  return [
    R(sx(0.08), sy(0.52), w * 0.14, h * 0.48, p.skylineFar, ink, 1.2),
    R(sx(0.24), sy(0.36), w * 0.16, h * 0.64, p.skylineNear, ink, 1.25),
    R(sx(0.44), sy(0.46), w * 0.14, h * 0.54, p.skylineFar, ink, 1.2),
    R(sx(0.62), sy(0.3), w * 0.15, h * 0.7, p.skylineNear, ink, 1.25),
    R(sx(0.8), sy(0.5), w * 0.14, h * 0.5, p.skylineFar, ink, 1.2),
    ...(isNight
      ? [
          R(sx(0.28), sy(0.48), 5, 6, p.ochre, undefined, undefined, 0.8, { fillOpacity: 0.86 }),
          R(sx(0.34), sy(0.62), 5, 6, p.ochre, undefined, undefined, 0.8, { fillOpacity: 0.82 }),
          R(sx(0.66), sy(0.42), 5, 6, p.ochre, undefined, undefined, 0.8, { fillOpacity: 0.86 }),
          R(sx(0.71), sy(0.58), 5, 6, p.ochre, undefined, undefined, 0.8, { fillOpacity: 0.8 }),
        ]
      : []),
  ];
}

export function buildVenueShellNodes(p: DioramaPalette, opts: VenueShellOptions = {}): SvgNode[] {
  const wallFill = opts.wallFill ?? p.wall;
  const ceilingFill = opts.ceilingFill ?? p.wallAlt;
  const floorFill = opts.floorFill ?? p.floor;
  const floorLineFill = opts.floorLineFill ?? p.floorLine;
  const nodes: SvgNode[] = [
    R(-700, 42, 2120, 304, wallFill),
    R(-700, -420, 2120, 462, ceilingFill, undefined, undefined, undefined, { fillOpacity: 0.6 }),
    L(-700, 42, 1420, 42, opts.accentTrim ?? floorLineFill, 1.6),
  ];

  if (opts.wainscotY !== undefined) {
    nodes.push(
      R(-700, opts.wainscotY, 2120, 346 - opts.wainscotY, opts.wainscotFill ?? p.wallAlt),
      L(-700, opts.wainscotY, 1420, opts.wainscotY, opts.accentTrim ?? p.inkSoft, 1.4, false, {
        strokeOpacity: 0.55,
      }),
    );
  }

  nodes.push(
    R(-700, 346, 2120, 600, floorFill),
    L(-700, 350, 1420, 350, p.faceInk, 1.6, false, { strokeOpacity: 0.14 }),
    L(-700, 346, 1420, 346, p.ink, 2.2),
  );

  const style = opts.floorStyle ?? 'planks';
  if (style === 'planks') {
    nodes.push(
      L(-700, 380, 1420, 380, floorLineFill, 1.2, false, { strokeOpacity: 0.68 }),
      L(-700, 416, 1420, 416, floorLineFill, 1.2, false, { strokeOpacity: 0.58 }),
      L(-700, 452, 1420, 452, floorLineFill, 1.2, false, { strokeOpacity: 0.46 }),
    );
  } else if (style === 'tiles') {
    nodes.push(
      L(-700, 384, 1420, 384, floorLineFill, 1.1, false, { strokeOpacity: 0.55 }),
      L(-700, 426, 1420, 426, floorLineFill, 1.1, false, { strokeOpacity: 0.5 }),
      ...[80, 180, 280, 380, 480, 580, 680].map((tx) =>
        L(tx, 346, tx - 36, 480, floorLineFill, 1.0, false, { strokeOpacity: 0.4 }),
      ),
    );
  } else if (style === 'track') {
    nodes.push(
      L(-700, 382, 1420, 382, p.paperWhite, 1.6, false, { strokeOpacity: 0.45, strokeDasharray: '12 10' }),
      L(-700, 434, 1420, 434, floorLineFill, 1.3, false, { strokeOpacity: 0.55 }),
    );
  } else {
    nodes.push(
      L(-700, 396, 1420, 396, floorLineFill, 1.0, false, { strokeOpacity: 0.36 }),
      L(-700, 444, 1420, 444, floorLineFill, 1.0, false, { strokeOpacity: 0.28 }),
    );
  }

  return nodes;
}

export function buildVenueLightingLayer(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  location: DioramaStageLocation = 'office',
): SvgNode[] {
  const lighting: DioramaLightingMode = spec.reaction?.lighting ?? 'default';
  const hasCenterWindow =
    location !== 'market_floor' &&
    location !== 'banquet' &&
    location !== 'park_gym' &&
    location !== 'school';
  const nodes: SvgNode[] = [];

  if (lighting === 'night_study') {
    nodes.push(
      R(-700, -420, 2120, 1360, p.slate, undefined, undefined, undefined, { fillOpacity: 0.12 }),
      P('M 308 42 L 412 42 L 540 438 L 180 438 Z', p.ochre, undefined, undefined, {
        fillOpacity: 0.14,
      }),
    );
  } else if (lighting === 'screen_glow') {
    nodes.push(
      E(360, 174, 186, 84, p.sage, undefined, undefined, { fillOpacity: 0.12 }),
      E(108, 286, 78, 34, p.sage, undefined, undefined, { fillOpacity: 0.11 }),
    );
  } else if (lighting === 'cozy_lamp') {
    nodes.push(
      P('M 302 42 L 418 42 L 552 440 L 168 440 Z', p.ochre, undefined, undefined, {
        fillOpacity: 0.16,
      }),
    );
  } else if (lighting === 'storm_dim') {
    nodes.push(
      R(-700, -420, 2120, 1360, p.slate, undefined, undefined, undefined, { fillOpacity: 0.13 }),
    );
  } else if (lighting === 'warm_sunset') {
    if (hasCenterWindow) {
      nodes.push(
        P('M 184 234 L 536 234 L 596 440 L 124 440 Z', p.coralSoft, undefined, undefined, {
          fillOpacity: 0.16,
        }),
      );
    } else if (location === 'school') {
      nodes.push(
        P('M 38 220 L 156 220 L 296 438 L 60 438 Z', p.coralSoft, undefined, undefined, {
          fillOpacity: 0.16,
        }),
      );
    } else if (location === 'banquet') {
      nodes.push(
        P('M 296 36 L 424 36 L 548 438 L 172 438 Z', p.ochre, undefined, undefined, {
          fillOpacity: 0.14,
        }),
      );
    } else {
      nodes.push(
        R(-700, -420, 2120, 1360, p.coralSoft, undefined, undefined, undefined, {
          fillOpacity: 0.08,
        }),
      );
    }
  } else if (lighting === 'morning_fresh') {
    if (hasCenterWindow) {
      nodes.push(
        P('M 192 228 L 528 228 L 584 436 L 136 436 Z', p.ochre, undefined, undefined, {
          fillOpacity: 0.12,
        }),
      );
    } else if (location === 'school') {
      nodes.push(
        P('M 38 220 L 156 220 L 296 436 L 60 436 Z', p.ochre, undefined, undefined, {
          fillOpacity: 0.12,
        }),
      );
    } else if (location === 'park_gym') {
      nodes.push(
        P('M 710 -420 L 910 -420 L 520 440 L 280 440 Z', p.ochre, undefined, undefined, {
          fillOpacity: 0.08,
        }),
      );
    } else {
      nodes.push(
        P('M 296 36 L 424 36 L 536 436 L 184 436 Z', p.ochre, undefined, undefined, {
          fillOpacity: 0.09,
        }),
      );
    }
  } else if (!spec.isStrainedRoom) {
    if (hasCenterWindow) {
      nodes.push(
        P('M 210 230 L 510 230 L 560 432 L 160 432 Z', p.ochre, undefined, undefined, {
          fillOpacity: 0.06,
        }),
      );
    } else if (location === 'school') {
      nodes.push(
        P('M 38 220 L 156 220 L 296 432 L 60 432 Z', p.ochre, undefined, undefined, {
          fillOpacity: 0.06,
        }),
      );
    } else if (location === 'market_floor' || location === 'banquet') {
      nodes.push(
        P('M 296 36 L 424 36 L 524 432 L 196 432 Z', p.ochre, undefined, undefined, {
          fillOpacity: 0.06,
        }),
      );
    }
  }

  if (nodes.length === 0) return [];
  return [G({ 'data-il-lighting-layer': lighting }, nodes)];
}
