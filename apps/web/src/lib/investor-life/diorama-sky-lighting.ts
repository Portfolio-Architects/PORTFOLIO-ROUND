import { deriveEraWindow, isKoreanWarYear, type DioramaSceneSpec } from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgEl as el,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSO as SO,
  svgCO as CO,
  svgSD as SD,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import type { DioramaEraWindow } from './diorama-types.js';
import type { DioramaLightingMode, DioramaStageEraTier, DioramaStageLocation } from './types.js';

export type VenueMarketTone = 'expansion' | 'crash' | 'rate_shock' | 'steady';

export interface SvgRectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const r1 = (v: number): number => Number(v.toFixed(1));

export function mkRectScaler(rect: SvgRectBox): {
  sx: (r: number) => number;
  sy: (r: number) => number;
} {
  return {
    sx: (r: number) => r1(rect.x + rect.w * r),
    sy: (r: number) => r1(rect.y + rect.h * r),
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
      baseOp,
    ),
    E(sx(tx - 0.015), sy(ty + 0.11), rBase * k, rBase * 0.62 * k, p.inkSoft, puffOp),
    E(sx(tx + 0.025), sy(ty + 0.02), rBase * 1.25 * k, rBase * 0.72 * k, p.skylineFar, puffOp + 0.14),
    E(sx(tx + 0.065), sy(ty - 0.04), rBase * 0.95 * k, rBase * 0.52 * k, p.inkSoft, puffOp * 0.78),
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
    R(bleed?.x ?? rect.x, sy(0.54), bleed?.w ?? rect.w, rect.h * 0.46, p.inkSoft, isWartime ? 0.16 : 0.1),
    P(
      `M ${sx(0.06)} ${sy(0.28)} Q ${sx(0.24)} ${sy(0.14)} ${sx(0.44)} ${sy(0.25)} Q ${sx(0.56)} ${sy(0.18)} ${sx(0.7)} ${sy(0.28)} L ${sx(0.7)} ${sy(0.36)} L ${sx(0.06)} ${sy(0.36)} Z`,
      p.skylineFar,
      isWartime ? 0.7 : 0.58,
    ),
    P(
      `M ${sx(0.34)} ${sy(0.42)} Q ${sx(0.58)} ${sy(0.28)} ${sx(0.94)} ${sy(0.4)} L ${sx(0.94)} ${sy(0.49)} L ${sx(0.34)} ${sy(0.49)} Z`,
      p.inkSoft,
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
    const rx = r1(startX + (span * i) / (count - 1));
    const dy = (i % 3) * 13;
    nodes.push(L(rx, rect.y + 15 + dy, r1(rx - 11), rect.y + 51 + dy, p.inkSoft, 1.45, true, 0.54));
    if (rect.h >= 220) {
      const rx2 = r1(rx - 22);
      const dy2 = ((i + 1) % 3) * 18;
      nodes.push(L(rx2, rect.y + 114 + dy2, r1(rx2 - 12), rect.y + 154 + dy2, p.inkSoft, 1.35, true, 0.42));
    }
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
      P(`M ${mx} ${my} A ${mr} ${mr} 0 1 0 ${r1(mx + dx)} ${r1(my + dy)} A ${ir} ${ir} 0 1 1 ${mx} ${my} Z`, p.ochre, 0.95),
      ...stars.map(([rx, syOff, r, col, op]) => C(sx(rx), y + syOff, r, col, op)),
    );
  } else if (isWartime || isOvercast) {
    nodes.push(buildOvercastCloudsNodes(rect, isWartime, p, opts.fillRect));
  } else if (isSunset) {
    const bandH = Math.min(56, h * 0.4);
    nodes.push(
      R(bg.x, y + h - bandH, bg.w, bandH, p.coralSoft, opts.fillRect ? 0.24 : 0.45),
      C(isNarrow ? sx(0.76) : x + w - 48, isNarrow ? y + 26 : y + 36, isNarrow ? (w < 100 ? 7.5 : 10) : 13.5, p.paperWhite, 0.82),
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
      C(cx, cy, r, p.ochre, lighting === 'morning_fresh' ? 0.92 : 0.82),
      P(`M ${clx} ${cly} C ${clx + c1} ${cly - ct} ${clx + c2} ${cly - ct} ${clx + c3} ${cly} C ${clx + c4} ${cly} ${clx + c4} ${cly + ch} ${clx + c3 - 3} ${cly + ch} L ${clx} ${cly + ch} Z`, p.paperWhite, 0.78),
    );
  }

  if (isStorm && opts.includeRain !== false) {
    nodes.push(...buildStormRainNodes(rect, isNarrow ? 4 : 8, p));
  }
  return nodes;
}

/** Shared canonical 8-era Korean skyline renderer for both home windows and all windowed external venues. */
export function buildKrEraSkylineNodes(
  eraWindow: DioramaEraWindow,
  rect: SvgRectBox,
  isNight: boolean,
  p: DioramaPalette,
  year?: number,
): SvgNode[] {
  const ink = p.inkSoft;
  const { x, y, w, h } = rect;
  const by = y + h;
  const { sx, sy } = mkRectScaler(rect);
  const litList = (pts: readonly (readonly [number, number] | readonly [number, number, number])[]) =>
    isNight ? pts.map(([rx, ry, op]) => R(sx(rx), sy(ry), 4.5, 5.5, p.ochre, op ?? 0.82, 0.8)) : [];

  switch (eraWindow) {
    case 'hanok_1900':
      return [
        P(`M ${x} ${by} Q ${sx(0.24)} ${sy(0.52)} ${sx(0.5)} ${sy(0.72)} Q ${sx(0.76)} ${sy(0.48)} ${x + w} ${by} Z`, p.skylineFar, 0.62),
        P(`M ${sx(0.08)} ${by} L ${sx(0.12)} ${sy(0.77)} Q ${sx(0.29)} ${sy(0.695)} ${sx(0.46)} ${sy(0.77)} L ${sx(0.49)} ${by} Z`, p.skylineNear, ink, 1.4, J),
        P(`M ${sx(0.1)} ${sy(0.775)} Q ${sx(0.29)} ${sy(0.685)} ${sx(0.48)} ${sy(0.775)}`, 'none', ink, 1.6, CAP),
        P(`M ${sx(0.53)} ${by} L ${sx(0.57)} ${sy(0.79)} Q ${sx(0.74)} ${sy(0.7)} ${sx(0.91)} ${sy(0.79)} L ${sx(0.95)} ${by} Z`, p.skylineNear, ink, 1.3, J),
        P(`M ${sx(0.55)} ${sy(0.795)} Q ${sx(0.74)} ${sy(0.685)} ${sx(0.93)} ${sy(0.795)}`, 'none', ink, 1.5, CAP),
        ...litList([[0.17, 0.85, 0.84], [0.32, 0.83, 0.8], [0.62, 0.86, 0.82], [0.81, 0.85, 0.78]]),
      ];
    case 'market_1945':
      return [
        ...(year !== undefined && isKoreanWarYear(year) ? buildWartimeSmokeNodes(rect, isNight, p) : []),
        P(`M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.66)} ${sy(0.76)} Q ${sx(0.84)} ${sy(0.6)} ${x + w} ${by} Z`, p.skylineFar, 0.56),
        P(`M ${sx(0.1)} ${by} L ${sx(0.1)} ${sy(0.75)} L ${sx(0.38)} ${sy(0.68)} L ${sx(0.38)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.43)} ${by} L ${sx(0.43)} ${sy(0.78)} L ${sx(0.7)} ${sy(0.72)} L ${sx(0.7)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.74)} ${by} L ${sx(0.74)} ${sy(0.8)} L ${sx(0.93)} ${sy(0.75)} L ${sx(0.93)} ${by} Z`, p.skylineFar, ink, 1.2),
        ...litList([[0.16, 0.84, 0.82], [0.27, 0.82, 0.78], [0.525, 0.85, 0.84], [0.615, 0.83, 0.78], [0.81, 0.86, 0.74]]),
        ...(isNight ? [C(sx(0.405), sy(0.83), 3.2, p.coral, 0.72)] : []),
      ];
    case 'industrial_1956':
      return [
        P(`M ${x} ${by} Q ${sx(0.44)} ${sy(0.62)} ${x + w} ${by} Z`, p.skylineFar, 0.5),
        R(sx(0.14), sy(0.64), w * 0.24, h * 0.36, p.skylineNear, ink, 1.3),
        R(sx(0.31), sy(0.34), w < 180 ? 7 : 11, h * 0.32, p.skylineNear, ink, 1.3),
        P(
          `M ${sx(0.33)} ${sy(0.32)} C ${sx(0.35)} ${sy(0.24)} ${sx(0.38)} ${sy(0.24)} ${sx(0.41)} ${sy(0.18)} C ${sx(0.43)} ${sy(0.14)} ${sx(0.445)} ${sy(0.15)} ${sx(0.46)} ${sy(0.11)}`,
          'none',
          p.paperWhite,
          3.0,
          CO(isNight ? 0.38 : 0.74),
        ),
        R(sx(0.48), sy(0.6), w * 0.18, h * 0.4, p.skylineNear, ink, 1.3),
        R(sx(0.71), sy(0.72), w * 0.22, h * 0.28, p.skylineFar, ink, 1.2),
        ...litList([[0.17, 0.74], [0.23, 0.74], [0.17, 0.86], [0.23, 0.86], [0.52, 0.7], [0.58, 0.7], [0.52, 0.84], [0.76, 0.82], [0.83, 0.82]]),
      ];
    case 'growth_1975': {
      const aptWinFill = isNight ? p.ochre : p.paperWhite;
      const aptWinOp = isNight ? 0.86 : 0.48;
      const [aw, ah] = w < 180 ? [4, 5] : [6, 7];
      return [
        R(sx(0.12), sy(0.42), w * 0.17, h * 0.58, p.skylineNear, ink, 1.3),
        R(sx(0.33), sy(0.5), w * 0.16, h * 0.5, p.skylineFar, ink, 1.3),
        R(sx(0.54), sy(0.36), w * 0.16, h * 0.64, p.skylineNear, ink, 1.3),
        R(sx(0.74), sy(0.52), w * 0.16, h * 0.48, p.skylineFar, ink, 1.3),
        L(x, sy(0.88), x + w, sy(0.88), ink, 1.6),
        ...[0.54, 0.68].flatMap((ry) => [0.15, 0.22, 0.57, 0.64].map((rx) => R(sx(rx), sy(ry), aw, ah, aptWinFill, aptWinOp))),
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
    case 'modern_2010': {
      const deckW = w < 180 ? 10 : 16;
      return [
        P(`M ${x} ${by} Q ${sx(0.32)} ${sy(0.58)} ${sx(0.62)} ${by} Z`, p.skylineFar, 0.52),
        L(sx(0.31), sy(0.76), sx(0.31), sy(0.3), ink, 2.2, true),
        ...(isNight ? [C(sx(0.31), sy(0.48), 10, p.coral, 0.24)] : []),
        R(sx(0.31) - deckW / 2, sy(0.44), deckW, 8, p.coral, ink, 1.2, 1.5),
        R(sx(0.52), sy(0.44), w * 0.12, h * 0.56, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.68)} ${by} L ${sx(0.72)} ${sy(0.2)} L ${sx(0.76)} ${by} Z`, p.skylineNear, ink, 1.3),
        R(sx(0.79), sy(0.5), w * 0.12, h * 0.5, p.skylineFar, ink, 1.3),
        R(sx(0.91), sy(0.62), w * 0.08, h * 0.38, p.skylineNear, ink, 1.2),
        ...(isNight
          ? [
              C(sx(0.72), sy(0.2), 1.6, p.coral, 0.9),
              R(r1(sx(0.72) - 1.5), sy(0.54), 3, 5.5, p.ochre, 0.78, 0.6),
              R(r1(sx(0.72) - 2), sy(0.72), 4, 5.5, p.ochre, 0.82, 0.7),
            ]
          : []),
        ...litList([[0.555, 0.56], [0.595, 0.7], [0.82, 0.62], [0.86, 0.74], [0.82, 0.82, 0.72]]),
      ];
    }
    case 'future_ai_2027':
      return [
        P(`M ${sx(0.11)} ${by} L ${sx(0.11)} ${sy(0.48)} Q ${sx(0.17)} ${sy(0.39)} ${sx(0.23)} ${sy(0.48)} L ${sx(0.23)} ${by} Z`, p.skylineFar, ink, 1.25),
        P(`M ${sx(0.29)} ${by} L ${sx(0.29)} ${sy(0.4)} Q ${sx(0.365)} ${sy(0.29)} ${sx(0.44)} ${sy(0.4)} L ${sx(0.44)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${sx(0.54)} ${by} L ${sx(0.54)} ${sy(0.3)} Q ${sx(0.615)} ${sy(0.18)} ${sx(0.69)} ${sy(0.3)} L ${sx(0.69)} ${by} Z`, p.skylineFar, ink, 1.3),
        L(sx(0.44), sy(0.52), sx(0.54), sy(0.52), p.sage, isNight ? 4.2 : 3.8),
        ...(isNight ? [L(sx(0.44), sy(0.545), sx(0.54), sy(0.545), p.ochre, 1.1, 0.55)] : []),
        P(`M ${sx(0.77)} ${by} L ${sx(0.77)} ${sy(0.46)} Q ${sx(0.835)} ${sy(0.36)} ${sx(0.9)} ${sy(0.46)} L ${sx(0.9)} ${by} Z`, p.skylineNear, ink, 1.3),
        P(`M ${x} ${sy(0.84)} Q ${sx(0.5)} ${sy(0.68)} ${x + w} ${sy(0.82)}`, 'none', p.coral, 2.0, SD('8 5')),
        ...litList([[0.155, 0.58, 0.76], [0.34, 0.48], [0.385, 0.62], [0.59, 0.38], [0.635, 0.54], [0.815, 0.56], [0.855, 0.68]]),
      ];
    case 'bio_2056':
      return [
        P(`M ${x} ${by} Q ${sx(0.3)} ${sy(0.64)} ${sx(0.6)} ${sy(0.84)} Q ${sx(0.8)} ${sy(0.64)} ${x + w} ${by} Z`, p.skylineFar, 0.42),
        P(`M ${sx(0.12)} ${by} C ${sx(0.12)} ${sy(0.5)} ${sx(0.36)} ${sy(0.5)} ${sx(0.36)} ${by} Z`, p.skylineFar, ink, 1.3, 0.78),
        L(sx(0.24), sy(0.635), sx(0.24), by, p.sage, 1.0, 0.42),
        P(`M ${sx(0.34)} ${sy(0.76)} Q ${sx(0.41)} ${sy(0.68)} ${sx(0.48)} ${sy(0.74)}`, 'none', p.sage, 2.2, CO(0.72)),
        P(`M ${sx(0.46)} ${by} C ${sx(0.46)} ${sy(0.34)} ${sx(0.7)} ${sy(0.34)} ${sx(0.7)} ${by} Z`, p.sageSoft, p.sage, 1.5),
        P(`M ${sx(0.525)} ${by} Q ${sx(0.535)} ${sy(0.62)} ${sx(0.58)} ${sy(0.515)}`, 'none', p.sage, 1.05, SO(0.48)),
        P(`M ${sx(0.635)} ${by} Q ${sx(0.625)} ${sy(0.62)} ${sx(0.58)} ${sy(0.515)}`, 'none', p.sage, 1.05, SO(0.48)),
        P(`M ${sx(0.74)} ${by} C ${sx(0.74)} ${sy(0.52)} ${sx(0.92)} ${sy(0.52)} ${sx(0.92)} ${by} Z`, p.skylineNear, ink, 1.3, 0.74),
        ...(isNight
          ? [C(sx(0.58), sy(0.64), 7, p.sage, 0.42)]
          : [P(`M ${sx(0.52)} ${sy(0.62)} Q ${sx(0.58)} ${sy(0.52)} ${sx(0.64)} ${sy(0.62)}`, 'none', p.paperWhite, 1.4, CO(0.45))]),
        ...litList([[0.19, 0.78, 0.78], [0.26, 0.84, 0.74], [0.53, 0.71, 0.84], [0.6, 0.81, 0.8], [0.79, 0.77, 0.78], [0.84, 0.85, 0.72]]),
      ];
  }
}

export function buildEraSkylineSilhouette(
  rect: SvgRectBox,
  eraTier: DioramaStageEraTier,
  isNight: boolean,
  p: DioramaPalette,
  year?: number,
): SvgNode[] {
  const eraWindow: DioramaEraWindow =
    year !== undefined
      ? deriveEraWindow(year)
      : eraTier === 'historic'
        ? 'hanok_1900'
        : eraTier === 'future'
          ? 'future_ai_2027'
          : 'modern_2010';
  return buildKrEraSkylineNodes(eraWindow, rect, isNight, p, year);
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
    const x1 = r1(px + padX);
    const x2 = r1(px + paneW - padX);
    const y1 = r1(y + padY);
    const y2 = r1(y + h - padY);
    strips.push(
      L(x1, y1, x2, y2, p.inkSoft, 2.7, 0.34),
      L(x2, y1, x1, y2, p.inkSoft, 2.7, 0.34),
      L(x1, y1, x2, y2, p.ochreSoft, 1.7, 0.84),
      L(x2, y1, x1, y2, p.ochreSoft, 1.7, 0.84),
    );
  }
  return [G({ 'data-il-wartime-tape': 'true' }, strips)];
}

const SCREEN_GLOW_COORDS: Readonly<Record<DioramaStageLocation, readonly [number, number, number, number, number, number, number, number, number, number]>> = {
  home: [116, 286, 86, 42, 0.14, 122, 332, 92, 34, 0.11],
  park_gym: [360, 368, 140, 38, 0.08, 360, 270, 96, 48, 0.07],
  market_floor: [104, 294, 72, 30, 0.11, 360, 356, 168, 46, 0.08],
  office: [96, 286, 78, 36, 0.12, 92, 138, 66, 44, 0.1],
  bio_lab: [98, 288, 76, 36, 0.12, 360, 156, 56, 76, 0.12],
  school: [418, 152, 134, 52, 0.1, 92, 286, 62, 30, 0.11],
  contract_office: [105, 128, 66, 42, 0.1, 96, 294, 70, 32, 0.11],
  clinic: [92, 276, 66, 36, 0.11, 612, 296, 60, 56, 0.1],
  airport: [75, 110, 58, 42, 0.11, 624, 302, 54, 38, 0.1],
  cafe_street: [96, 296, 68, 34, 0.11, 624, 316, 56, 28, 0.09],
  banquet: [104, 314, 62, 34, 0.1, 621, 294, 52, 38, 0.1],
};

export function buildVenueLightingLayer(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  location: DioramaStageLocation = 'office',
): SvgNode[] {
  const { lighting, isStorm, isWartime, isOvercast } = resolveEffectiveSky(spec, p);
  const isOutdoor = location === 'park_gym';
  const hasWindow = !isOutdoor && location !== 'market_floor' && location !== 'banquet';
  const beam = (x1: number, x2: number, y1: number, x3: number, x4: number, y2: number, fill: string, op: number) =>
    P(`M ${x1} ${y1} L ${x2} ${y1} L ${x3} ${y2} L ${x4} ${y2} Z`, fill, op);
  const wash = (fill: string, op: number) => R(-700, -420, 2120, 1360, fill, op);
  const windowBeam = (fill: string, op: number) =>
    location === 'school'
      ? beam(38, 156, 220, 296, 60, 436, fill, op)
      : beam(202, 518, 234, 574, 146, 434, fill, op);
  const outdoorLampNodes = (op: number): SvgNode[] =>
    spec.eraTier === 'historic'
      ? []
      : [
          P('M 148 208 L 172 208 L 238 386 A 78 16 0 0 1 82 386 Z', p.ochre, op),
          E(160, 386, 62, 11, p.ochre, op * 0.45),
        ];
  const nodes: SvgNode[] = [];

  const isModernFlankSchool = spec.eraTier === 'modern' && location === 'school' && spec.year >= 2000;
  const isTwinTubeMarket = location === 'market_floor' && spec.year >= 1966 && spec.year < 1988;
  const isHistoricBanquet = location === 'banquet' && spec.eraTier === 'historic';
  const ceilingTopY =
    spec.eraTier === 'future' && !isOutdoor
      ? 35
      : location === 'office' && spec.eraTier === 'modern' && spec.year < 2005
        ? 36
        : location === 'market_floor' && spec.eraTier === 'modern' && spec.year >= 1988
          ? 38
          : spec.year >= 1966 &&
              ((location === 'school' && spec.year < 2000) ||
                (location === 'office' && spec.year < 1975) ||
                ((location === 'clinic' || location === 'bio_lab' || location === 'contract_office') &&
                  spec.year < 2005))
            ? 34
            : 42;
  const twinBeams = (x1: number, x2: number, y1: number, b1: number, b2: number, op: number): SvgNode[] => [
    beam(x1, x2, y1, b2, b1, 438, p.ochre, op),
    beam(720 - x2, 720 - x1, y1, 720 - b1, 720 - b2, 438, p.ochre, op),
  ];
  const venueTwinBeams = (op: number): SvgNode[] | null => {
    if (location === 'airport') return twinBeams(60, 110, spec.eraTier === 'future' ? 35 : 42, 16, 176, op);
    if (location === 'cafe_street') {
      const [topY, hw] =
        spec.eraTier === 'future' ? [35, 18] : spec.eraTier === 'historic' ? (spec.year >= 1966 ? [53, 8] : [43, 16]) : [59, 9];
      return twinBeams(274 - hw, 274 + hw, topY, 164, 358, op);
    }
    if (isModernFlankSchool) return twinBeams(254, 310, 42, 174, 358, op);
    if (isTwinTubeMarket) return twinBeams(204, 312, 34, 128, 360, op);
    if (isHistoricBanquet) return twinBeams(104, 140, 126, 36, 224, op);
    return null;
  };

  const emitOverhead = (isNightStudy: boolean): SvgNode[] => {
    const out: SvgNode[] = [];
    if (isNightStudy) out.push(wash(p.slate, isOutdoor ? 0.14 : 0.12));
    else if (isWartime) out.push(wash(p.slate, 0.08));
    if (isOutdoor) {
      return isNightStudy
        ? [...out, beam(872, 956, -420, 435, 259, 600, p.paperWhite, 0.055), ...outdoorLampNodes(0.15)]
        : [...out, wash(p.ochre, isWartime || isOvercast ? 0.04 : 0.07), ...(isWartime || isOvercast ? [] : [beam(710, 910, -420, 447, 200, 600, p.ochre, 0.065)])];
    }
    const twins = venueTwinBeams(isNightStudy ? (location === 'airport' ? 0.1 : 0.11) : 0.12);
    if (twins) return [...out, ...twins];
    if (isNightStudy) return [...out, beam(308, 412, ceilingTopY, 540, 180, 438, p.ochre, 0.14)];
    const hasIndustrialTube =
      spec.year >= 1966 &&
      (location === 'school' || location === 'office' || location === 'clinic' || location === 'bio_lab' || location === 'contract_office');
    const singleTinShade =
      spec.eraTier === 'historic' && !hasIndustrialTube && location !== 'market_floor' && location !== 'banquet';
    return [
      ...out,
      singleTinShade
        ? beam(343, 377, 38, 520, 200, 440, p.ochre, 0.15)
        : beam(302, 418, ceilingTopY, 552, 168, 440, p.ochre, 0.16),
    ];
  };

  if (lighting === 'night_study' || lighting === 'cozy_lamp') {
    nodes.push(...emitOverhead(lighting === 'night_study'));
  } else if (lighting === 'screen_glow') {
    const g = SCREEN_GLOW_COORDS[location];
    nodes.push(E(g[0], g[1], g[2], g[3], p.sage, g[4]), E(g[5], g[6], g[7], g[8], p.sage, g[9]));
  } else if (lighting === 'storm_dim' || (lighting === 'default' && isStorm)) {
    nodes.push(wash(p.slate, lighting === 'storm_dim' ? 0.13 : 0.11));
  } else if (isWartime && (lighting === 'default' || lighting === 'morning_fresh' || lighting === 'warm_sunset')) {
    nodes.push(
      wash(p.slate, 0.08),
      hasWindow ? windowBeam(p.skylineFar, 0.07) : wash(p.inkSoft, 0.04),
    );
  } else if (lighting === 'warm_sunset') {
    nodes.push(
      ...(hasWindow
        ? [windowBeam(p.coralSoft, 0.16)]
        : location === 'banquet'
          ? (venueTwinBeams(0.11) ?? [beam(296, 424, ceilingTopY, 548, 172, 438, p.ochre, 0.14)])
          : [wash(p.coralSoft, 0.08)]),
    );
  } else if (lighting === 'morning_fresh') {
    nodes.push(
      ...(hasWindow
        ? [windowBeam(p.ochre, 0.12)]
        : isOutdoor
          ? [beam(710, 910, -420, 447, 200, 600, p.ochre, 0.065)]
          : (venueTwinBeams(0.08) ?? [beam(296, 424, ceilingTopY, 536, 184, 436, p.ochre, 0.09)])),
    );
  } else if (isOvercast && lighting === 'default') {
    nodes.push(
      wash(p.slate, 0.05),
      ...(hasWindow ? [windowBeam(p.skylineFar, 0.06)] : []),
    );
  } else if (!spec.isStrainedRoom) {
    if (hasWindow) nodes.push(windowBeam(p.ochre, 0.06));
    else if (location === 'market_floor' || location === 'banquet') {
      nodes.push(...(venueTwinBeams(0.055) ?? [beam(296, 424, ceilingTopY, 524, 196, 432, p.ochre, 0.06)]));
    }
  }

  return nodes.length > 0 ? [G({ 'data-il-lighting-layer': lighting }, nodes)] : [];
}
