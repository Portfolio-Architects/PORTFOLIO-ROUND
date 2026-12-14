import { isKoreanWarYear, type DioramaSceneSpec } from './avatar-diorama.js';
import {
  svgCirc as C,
  svgEl as el,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import type { DioramaLightingMode, DioramaStageEraTier, DioramaStageLocation } from './types.js';

export type VenueMarketTone = 'expansion' | 'crash' | 'rate_shock' | 'steady';

export interface SvgRectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function mkRectScaler(rect: SvgRectBox): {
  sx: (r: number) => number;
  sy: (r: number) => number;
} {
  return {
    sx: (r: number) => Number((rect.x + rect.w * r).toFixed(1)),
    sy: (r: number) => Number((rect.y + rect.h * r).toFixed(1)),
  };
}

export function resolveVenueMarketTone(spec: DioramaSceneSpec): VenueMarketTone {
  if (spec.marketRegime === 'crash' || spec.weather === 'storm' || spec.reaction?.tone === 'negative') {
    return 'crash';
  }
  if (spec.marketRegime === 'rate_shock') return 'rate_shock';
  if (spec.marketRegime === 'expansion') return 'expansion';
  return 'steady';
}

export function resolveEffectiveSky(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  bioSky?: boolean,
): {
  lighting: DioramaLightingMode;
  skyFill: string;
  isNight: boolean;
  isStorm: boolean;
  isSunset: boolean;
  isWartime: boolean;
  isOvercast: boolean;
} {
  const rawLighting: DioramaLightingMode = spec.reaction?.lighting ?? 'default';
  const lighting: DioramaLightingMode =
    spec.year < 1975 && rawLighting === 'screen_glow' ? 'cozy_lamp' : rawLighting;
  const isNight = lighting === 'night_study';
  const isWartime = isKoreanWarYear(spec.year) || spec.weather === 'wartime';
  const effectiveWeather =
    lighting === 'storm_dim'
      ? 'storm'
      : lighting === 'warm_sunset'
        ? isWartime
          ? 'wartime'
          : 'sunset'
        : lighting === 'morning_fresh'
          ? isWartime
            ? 'wartime'
            : 'clear'
          : spec.weather;
  const isStorm = !isNight && effectiveWeather === 'storm';
  const isOvercast = !isNight && !isStorm && (isWartime || effectiveWeather === 'overcast');
  const isSunset = !isNight && !isStorm && !isOvercast && effectiveWeather === 'sunset';
  const skyFill = isNight
    ? p.skyNight
    : isStorm || isOvercast
      ? p.skyStorm
      : isSunset
        ? p.skySunset
        : (bioSky ?? spec.eraTier === 'future')
          ? p.skyBio
          : p.skyClear;
  return { lighting, skyFill, isNight, isStorm, isSunset, isWartime, isOvercast };
}

export function buildWartimeSmokeNodes(
  rect: SvgRectBox,
  isNight: boolean,
  p: DioramaPalette,
): SvgNode[] {
  const { sx, sy } = mkRectScaler(rect);
  const k = rect.w > 240 ? 1 : 0.72;
  const baseOp = isNight ? 0.34 : 0.42;
  const puffOp = isNight ? 0.28 : 0.34;
  const plume = (bx: number, by: number, tx: number, ty: number, rBase: number): SvgNode[] => [
    P(
      `M ${sx(bx - 0.025)} ${sy(by)} C ${sx(bx - 0.03)} ${sy(by - 0.2)} ${sx(tx - 0.05)} ${sy(ty + 0.14)} ${sx(tx)} ${sy(ty)} C ${sx(tx + 0.05)} ${sy(ty + 0.08)} ${sx(bx + 0.05)} ${sy(by - 0.16)} ${sx(bx + 0.025)} ${sy(by)} Z`,
      p.inkSoft,
      undefined,
      undefined,
      baseOp,
    ),
    E(sx(tx - 0.015), sy(ty + 0.11), rBase * k, rBase * 0.62 * k, p.inkSoft, undefined, undefined, puffOp),
    E(sx(tx + 0.025), sy(ty + 0.02), rBase * 1.25 * k, rBase * 0.72 * k, p.skylineFar, undefined, undefined, puffOp + 0.14),
    E(sx(tx + 0.065), sy(ty - 0.04), rBase * 0.95 * k, rBase * 0.52 * k, p.inkSoft, undefined, undefined, puffOp * 0.78),
  ];
  return [
    G({ 'data-il-wartime-smoke': 'true' }, [
      ...plume(0.27, 0.78, 0.34, 0.24, 15),
      ...plume(0.75, 0.8, 0.8, 0.34, 12),
    ]),
  ];
}

export function buildOvercastCloudsNodes(
  rect: SvgRectBox,
  isWartime: boolean,
  p: DioramaPalette,
  bleed?: { x: number; w: number },
): SvgNode {
  const { sx, sy } = mkRectScaler(rect);
  return G({ 'data-il-sky-mood': isWartime ? 'wartime' : 'overcast' }, [
    R(bleed?.x ?? rect.x, sy(0.54), bleed?.w ?? rect.w, rect.h * 0.46, p.inkSoft, undefined, undefined, undefined, isWartime ? 0.16 : 0.1),
    P(
      `M ${sx(0.06)} ${sy(0.28)} Q ${sx(0.24)} ${sy(0.14)} ${sx(0.44)} ${sy(0.25)} Q ${sx(0.56)} ${sy(0.18)} ${sx(0.7)} ${sy(0.28)} L ${sx(0.7)} ${sy(0.36)} L ${sx(0.06)} ${sy(0.36)} Z`,
      p.skylineFar,
      undefined,
      undefined,
      isWartime ? 0.7 : 0.58,
    ),
    P(
      `M ${sx(0.34)} ${sy(0.42)} Q ${sx(0.58)} ${sy(0.28)} ${sx(0.94)} ${sy(0.4)} L ${sx(0.94)} ${sy(0.49)} L ${sx(0.34)} ${sy(0.49)} Z`,
      p.inkSoft,
      undefined,
      undefined,
      isWartime ? 0.24 : 0.16,
    ),
  ]);
}

export function buildStormRainNodes(
  rect: SvgRectBox,
  count: number,
  p: DioramaPalette,
): SvgNode[] {
  const nodes: SvgNode[] = [];
  const startX = rect.w < 120 ? rect.x + 12 : rect.x + 28;
  const span = rect.w < 120 ? Math.max(16, rect.w - 24) : rect.w - 48;
  for (let i = 0; i < count; i += 1) {
    const rx = Number((startX + (span * i) / (count - 1)).toFixed(1));
    const dy = (i % 3) * 13;
    nodes.push(L(rx, rect.y + 15 + dy, Number((rx - 11).toFixed(1)), rect.y + 51 + dy, p.inkSoft, 1.45, true, 0.54));
  }
  return nodes;
}

export function buildSkyAtmosphereNodes(
  rect: SvgRectBox,
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  opts: { bioSky?: boolean; includeRain?: boolean; fillRect?: SvgRectBox } = {},
): SvgNode[] {
  const { lighting, skyFill, isNight, isStorm, isSunset, isWartime, isOvercast } = resolveEffectiveSky(
    spec,
    p,
    opts.bioSky,
  );
  const { x, y, w, h } = rect;
  const bg = opts.fillRect ?? rect;
  const isNarrow = w < 160;
  const { sx } = mkRectScaler(rect);
  const nodes: SvgNode[] = [R(bg.x, bg.y, bg.w, bg.h, skyFill)];

  if (isNight) {
    const [mx, my, mr, dx, dy, ir] = isNarrow
      ? [sx(0.74), y + 18, 7.5, 3.9, 12.4, 6.9]
      : [x + w - 48, y + 27, 11.5, 6, 19, 10.6];
    const stars = isNarrow
      ? ([[0.2, 20, 1.4, p.paperWhite, 0.86], [0.36, 34, 1.3, p.ochre, 0.88]] as const)
      : ([[0.14, 26, 1.7, p.paperWhite, 0.88], [0.36, 40, 1.4, p.paperWhite, 0.82], [0.43, 22, 1.3, p.paperWhite, 0.78], [0.67, 24, 1.6, p.ochre, 0.92]] as const);
    nodes.push(
      P(`M ${mx} ${my} A ${mr} ${mr} 0 1 0 ${Number((mx + dx).toFixed(1))} ${Number((my + dy).toFixed(1))} A ${ir} ${ir} 0 1 1 ${mx} ${my} Z`, p.ochre, undefined, undefined, 0.95),
      ...stars.map(([rx, syOff, r, col, op]) => C(sx(rx), y + syOff, r, col, undefined, undefined, op)),
    );
  } else if (isWartime || isOvercast) {
    nodes.push(buildOvercastCloudsNodes(rect, isWartime, p, opts.fillRect));
  } else if (isSunset) {
    const bandH = Math.min(56, h * 0.4);
    nodes.push(
      R(bg.x, y + h - bandH, bg.w, bandH, p.coralSoft, undefined, undefined, undefined, opts.fillRect ? 0.24 : 0.45),
      C(isNarrow ? sx(0.76) : x + w - 48, isNarrow ? y + 26 : y + 36, isNarrow ? (w < 100 ? 7.5 : 10) : 13.5, p.paperWhite, undefined, undefined, 0.82),
    );
  } else if (!isStorm) {
    const [cx, cy, r] = isNarrow
      ? [sx(0.76), y + 26, w < 100 ? 7.5 : 10]
      : [x + w - 52, y + 38, lighting === 'morning_fresh' ? 15 : 13];
    const [clx, cly, c1, c2, c3, c4, ch, ct] = !isNarrow
      ? [x + 26, y + 40, 7, 28, 35, 42, 10, 11]
      : w < 100
        ? [x + 8, y + 34, 4, 16, 20, 24, 6, 7]
        : [x + 10, y + 30, 6, 24, 30, 36, 8, 9];
    nodes.push(
      C(cx, cy, r, p.ochre, undefined, undefined, lighting === 'morning_fresh' ? 0.92 : 0.82),
      P(`M ${clx} ${cly} C ${clx + c1} ${cly - ct} ${clx + c2} ${cly - ct} ${clx + c3} ${cly} C ${clx + c4} ${cly} ${clx + c4} ${cly + ch} ${clx + c3 - 3} ${cly + ch} L ${clx} ${cly + ch} Z`, p.paperWhite, undefined, undefined, 0.78),
    );
  }

  if (isStorm && opts.includeRain !== false) {
    nodes.push(...buildStormRainNodes(rect, isNarrow ? 4 : 8, p));
  }
  return nodes;
}

export function buildEraSkylineSilhouette(
  rect: SvgRectBox,
  eraTier: DioramaStageEraTier,
  isNight: boolean,
  p: DioramaPalette,
  year?: number,
): SvgNode[] {
  const { x, y, w, h } = rect;
  const by = y + h;
  const { sx, sy } = mkRectScaler(rect);
  const ink = p.inkSoft;
  const lit = (pts: readonly [number, number, number][]) =>
    isNight ? pts.map(([rx, ry, op]) => R(sx(rx), sy(ry), 5, 6, p.ochre, undefined, undefined, 0.8, op)) : [];

  if (eraTier === 'historic') {
    const wartimeSmoke = year !== undefined && isKoreanWarYear(year) ? buildWartimeSmokeNodes(rect, isNight, p) : [];
    if (year !== undefined && year >= 1956) {
      // 1956~1974 industrialization skyline: factory blocks, tall smokestack & concrete mid-rise
      return [
        P(`M ${x} ${by} Q ${sx(0.42)} ${sy(0.62)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, 0.5),
        R(sx(0.12), sy(0.66), w * 0.24, h * 0.34, p.skylineNear, ink, 1.3),
        R(sx(0.3), sy(0.38), Math.max(7, Number((w * 0.036).toFixed(1))), h * 0.28, p.skylineNear, ink, 1.25),
        P(
          `M ${sx(0.32)} ${sy(0.36)} C ${sx(0.35)} ${sy(0.28)} ${sx(0.39)} ${sy(0.28)} ${sx(0.43)} ${sy(0.21)}`,
          'none',
          p.paperWhite,
          2.6,
          { strokeLinecap: 'round', strokeOpacity: isNight ? 0.36 : 0.7 },
        ),
        R(sx(0.46), sy(0.62), w * 0.19, h * 0.38, p.skylineNear, ink, 1.3),
        R(sx(0.7), sy(0.72), w * 0.22, h * 0.28, p.skylineFar, ink, 1.2),
        ...lit([[0.18, 0.78, 0.84], [0.53, 0.74, 0.84], [0.78, 0.84, 0.8]]),
      ];
    }
    if (year !== undefined && year >= 1945) {
      // 1945~1955 post-liberation / wartime low market blocks
      return [
        ...wartimeSmoke,
        P(`M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.66)} ${sy(0.76)} Q ${sx(0.84)} ${sy(0.6)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, 0.56),
        P(`M ${sx(0.1)} ${by} L ${sx(0.1)} ${sy(0.76)} L ${sx(0.38)} ${sy(0.7)} L ${sx(0.38)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.44)} ${by} L ${sx(0.44)} ${sy(0.78)} L ${sx(0.7)} ${sy(0.73)} L ${sx(0.7)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.75)} ${by} L ${sx(0.75)} ${sy(0.8)} L ${sx(0.93)} ${sy(0.75)} L ${sx(0.93)} ${by} Z`, p.skylineFar, ink, 1.2),
        ...lit([[0.22, 0.84, 0.84], [0.56, 0.85, 0.82]]),
      ];
    }
    return [
      ...wartimeSmoke,
      P(`M ${x} ${by} Q ${sx(0.28)} ${sy(0.54)} ${sx(0.55)} ${sy(0.74)} Q ${sx(0.8)} ${sy(0.5)} ${x + w} ${by} Z`, p.skylineFar, undefined, undefined, 0.58),
      P(`M ${sx(0.08)} ${by} L ${sx(0.12)} ${sy(0.76)} Q ${sx(0.28)} ${sy(0.66)} ${sx(0.44)} ${sy(0.76)} L ${sx(0.48)} ${by} Z`, p.skylineNear, ink, 1.3),
      P(`M ${sx(0.54)} ${by} L ${sx(0.58)} ${sy(0.78)} Q ${sx(0.74)} ${sy(0.68)} ${sx(0.9)} ${sy(0.78)} L ${sx(0.94)} ${by} Z`, p.skylineNear, ink, 1.3),
      ...lit([[0.22, 0.84, 0.85], [0.72, 0.85, 0.85]]),
    ];
  }

  if (eraTier === 'future') {
    return [
      P(`M ${sx(0.08)} ${by} C ${sx(0.08)} ${sy(0.42)} ${sx(0.3)} ${sy(0.42)} ${sx(0.3)} ${by} Z`, p.skylineFar, p.sage, 1.2, 0.72),
      P(`M ${sx(0.36)} ${by} L ${sx(0.36)} ${sy(0.34)} Q ${sx(0.46)} ${sy(0.2)} ${sx(0.56)} ${sy(0.34)} L ${sx(0.56)} ${by} Z`, p.skylineNear, ink, 1.3),
      L(sx(0.56), sy(0.64), sx(0.75), sy(0.64), p.sage, 3.0),
      P(`M ${sx(0.68)} ${by} C ${sx(0.68)} ${sy(0.44)} ${sx(0.92)} ${sy(0.44)} ${sx(0.92)} ${by} Z`, p.sageSoft, p.sage, 1.3, 0.78),
      P(`M ${x} ${sy(0.82)} Q ${sx(0.5)} ${sy(0.68)} ${x + w} ${sy(0.8)}`, 'none', p.coral, 1.6, { strokeDasharray: '7 5' }),
      ...(isNight
        ? [
            R(sx(0.43), sy(0.46), 4.5, 5.5, p.ochre, undefined, undefined, 0.7, 0.85),
            C(sx(0.8), sy(0.68), 6, p.sage, undefined, undefined, 0.45),
          ]
        : []),
    ];
  }

  return [
    ...(
      [
        [0.08, 0.52, 0.14, 0.48, p.skylineFar, 1.2],
        [0.24, 0.36, 0.16, 0.64, p.skylineNear, 1.25],
        [0.44, 0.46, 0.14, 0.54, p.skylineFar, 1.2],
        [0.62, 0.3, 0.15, 0.7, p.skylineNear, 1.25],
        [0.8, 0.5, 0.14, 0.5, p.skylineFar, 1.2],
      ] as const
    ).map(([rx, ry, rw, rh, col, sw]) => R(sx(rx), sy(ry), w * rw, h * rh, col, ink, sw)),
    ...lit([[0.28, 0.48, 0.86], [0.34, 0.62, 0.82], [0.66, 0.42, 0.86], [0.71, 0.58, 0.8]]),
  ];
}

export function buildClippedWindow(
  rect: SvgRectBox & { rx?: number },
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  clipId: string,
  extraInside: SvgNode[] = [],
  includeSkyline = true,
): SvgNode[] {
  const { isNight } = resolveEffectiveSky(spec, p);
  const rx = rect.rx ?? 3;
  return [
    el('defs', undefined, [
      el('clipPath', { id: clipId }, [el('rect', { x: rect.x, y: rect.y, width: rect.w, height: rect.h, rx })]),
    ]),
    G({ clipPath: `url(#${clipId})` }, [
      ...buildSkyAtmosphereNodes(rect, spec, p),
      ...(includeSkyline ? buildEraSkylineSilhouette(rect, spec.eraTier, isNight, p, spec.year) : []),
      ...extraInside,
    ]),
    R(rect.x, rect.y, rect.w, rect.h, 'none', spec.eraTier === 'historic' ? p.windowFrame : p.ink, spec.eraTier === 'historic' ? 2.6 : 2.1, rx),
  ];
}

/** 1950~1953 Korean War blast-protection paper X-tape strips across glass window panes. */
export function buildWartimeWindowTapeNodes(
  rect: SvgRectBox,
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  cols = 2,
): SvgNode[] {
  if (!isKoreanWarYear(spec.year)) return [];
  const { x, y, w, h } = rect;
  const paneW = w / cols;
  const padX = Math.min(12, paneW * 0.16);
  const padY = Math.min(14, h * 0.13);
  const strips: SvgNode[] = [];
  for (let i = 0; i < cols; i += 1) {
    const px = x + i * paneW;
    const x1 = Number((px + padX).toFixed(1));
    const x2 = Number((px + paneW - padX).toFixed(1));
    const y1 = Number((y + padY).toFixed(1));
    const y2 = Number((y + h - padY).toFixed(1));
    strips.push(
      L(x1, y1, x2, y2, p.inkSoft, 2.7, false, 0.34),
      L(x2, y1, x1, y2, p.inkSoft, 2.7, false, 0.34),
      L(x1, y1, x2, y2, p.ochreSoft, 1.7, false, 0.84),
      L(x2, y1, x1, y2, p.ochreSoft, 1.7, false, 0.84),
    );
  }
  return [G({ 'data-il-wartime-tape': 'true' }, strips)];
}

export function buildVenueLightingLayer(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  location: DioramaStageLocation = 'office',
): SvgNode[] {
  const { lighting, isStorm, isWartime, isOvercast } = resolveEffectiveSky(spec, p);
  const isOutdoor = location === 'park_gym';
  const hasCenterWindow =
    !isOutdoor && location !== 'market_floor' && location !== 'banquet' && location !== 'school';
  const beam = (x1: number, x2: number, y1: number, x3: number, x4: number, y2: number, fill: string, op: number) =>
    P(`M ${x1} ${y1} L ${x2} ${y1} L ${x3} ${y2} L ${x4} ${y2} Z`, fill, undefined, undefined, op);
  const wash = (fill: string, op: number) => R(-700, -420, 2120, 1360, fill, undefined, undefined, undefined, op);
  const windowBeam = (fill: string, op: number) =>
    location === 'school'
      ? beam(38, 156, 220, 296, 60, 436, fill, op)
      : beam(202, 518, 234, 574, 146, 434, fill, op);
  const outdoorLampNodes = (op: number): SvgNode[] =>
    spec.eraTier === 'historic'
      ? []
      : [
          P(`M 148 208 L 172 208 L 238 386 A 78 16 0 0 1 82 386 Z`, p.ochre, undefined, undefined, op),
          E(160, 386, 62, 11, p.ochre, undefined, undefined, op * 0.45),
        ];
  const nodes: SvgNode[] = [];

  if (lighting === 'night_study') {
    if (isOutdoor) {
      // Outdoor park/field: seamless nocturnal moonlight shaft + modern/future streetlamp cone from world (160, 198), never a floating indoor ceiling cone
      nodes.push(
        wash(p.slate, 0.14),
        beam(872, 956, -420, 435, 259, 600, p.paperWhite, 0.055),
        ...outdoorLampNodes(0.15),
      );
    } else {
      nodes.push(wash(p.slate, 0.12), beam(308, 412, 42, 540, 180, 438, p.ochre, 0.14));
    }
  } else if (lighting === 'screen_glow') {
    const [e1, e2] = isOutdoor
      ? ([[360, 368, 140, 38, 0.08], [360, 270, 96, 48, 0.07]] as const)
      : location === 'market_floor'
        ? ([[104, 294, 72, 30, 0.11], [360, 356, 168, 46, 0.08]] as const)
        : ([[360, 184, 174, 74, 0.1], [108, 286, 78, 34, 0.11]] as const);
    nodes.push(
      E(e1[0], e1[1], e1[2], e1[3], p.sage, undefined, undefined, e1[4]),
      E(e2[0], e2[1], e2[2], e2[3], p.sage, undefined, undefined, e2[4]),
    );
  } else if (lighting === 'cozy_lamp') {
    if (isWartime) nodes.push(wash(p.slate, 0.08));
    if (isOutdoor) {
      // Outdoor park under cozy_lamp: warm golden-hour ambient glow (no midday streetlamp cone; no sunny shaft under wartime/overcast skies)
      nodes.push(
        wash(p.ochre, isWartime || isOvercast ? 0.04 : 0.07),
        ...(isWartime || isOvercast ? [] : [beam(710, 910, -420, 447, 200, 600, p.ochre, 0.065)]),
      );
    } else {
      const hasIndustrialTube =
        spec.year >= 1966 &&
        (location === 'school' ||
          location === 'office' ||
          location === 'clinic' ||
          location === 'bio_lab' ||
          location === 'contract_office');
      const singleTinShade =
        spec.eraTier === 'historic' &&
        !hasIndustrialTube &&
        location !== 'cafe_street' &&
        location !== 'market_floor' &&
        location !== 'banquet';
      nodes.push(
        singleTinShade
          ? beam(343, 377, 38, 520, 200, 440, p.ochre, 0.15)
          : beam(302, 418, 42, 552, 168, 440, p.ochre, 0.16),
      );
    }
  } else if (lighting === 'storm_dim' || (lighting === 'default' && isStorm)) {
    nodes.push(wash(p.slate, lighting === 'storm_dim' ? 0.13 : 0.11));
  } else if (isWartime && (lighting === 'default' || lighting === 'morning_fresh' || lighting === 'warm_sunset')) {
    nodes.push(
      wash(p.slate, 0.08),
      hasCenterWindow || location === 'school' ? windowBeam(p.skylineFar, 0.07) : wash(p.inkSoft, 0.04),
    );
  } else if (lighting === 'warm_sunset') {
    nodes.push(
      hasCenterWindow || location === 'school'
        ? windowBeam(p.coralSoft, 0.16)
        : location === 'banquet'
          ? beam(296, 424, 36, 548, 172, 438, p.ochre, 0.14)
          : wash(p.coralSoft, 0.08),
    );
  } else if (lighting === 'morning_fresh') {
    nodes.push(
      hasCenterWindow || location === 'school'
        ? windowBeam(p.ochre, 0.12)
        : isOutdoor
          ? beam(710, 910, -420, 447, 200, 600, p.ochre, 0.065)
          : beam(296, 424, 36, 536, 184, 436, p.ochre, 0.09),
    );
  } else if (isOvercast && lighting === 'default') {
    // Non-wartime overcast upheaval skies (e.g. 1905, 1910, 1939~1945): cool diffuse haze, never a golden sunbeam
    nodes.push(
      wash(p.slate, 0.05),
      ...(hasCenterWindow || location === 'school' ? [windowBeam(p.skylineFar, 0.06)] : []),
    );
  } else if (!spec.isStrainedRoom) {
    if (hasCenterWindow || location === 'school') nodes.push(windowBeam(p.ochre, 0.06));
    else if (location === 'market_floor' || location === 'banquet') nodes.push(beam(296, 424, 36, 524, 196, 432, p.ochre, 0.06));
  }

  return nodes.length > 0 ? [G({ 'data-il-lighting-layer': lighting }, nodes)] : [];
}
