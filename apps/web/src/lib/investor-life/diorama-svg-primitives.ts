export type SvgTagName =
  | 'defs'
  | 'clipPath'
  | 'linearGradient'
  | 'radialGradient'
  | 'stop'
  | 'pattern'
  | 'g'
  | 'path'
  | 'circle'
  | 'ellipse'
  | 'rect'
  | 'line'
  | 'polyline';

export type SvgAttrs = Record<string, string | number | undefined>;

export interface SvgNode {
  tag: SvgTagName;
  attrs?: SvgAttrs;
  children?: SvgNode[];
}

export interface DioramaPalette {
  ink: string;
  faceInk: string;
  inkSoft: string;
  wall: string;
  wallAlt: string;
  floor: string;
  floorLine: string;
  rug: string;
  skyClear: string;
  skySunset: string;
  skyStorm: string;
  skyBio: string;
  skyNight: string;
  skylineFar: string;
  skylineNear: string;
  skin: string;
  hairDark: string;
  hairJet: string;
  hairChestnut: string;
  hairAsh: string;
  hairMid: string;
  hairSilver: string;
  hairBio: string;
  coral: string;
  coralSoft: string;
  sage: string;
  sageSoft: string;
  slate: string;
  slateSoft: string;
  ochre: string;
  ochreSoft: string;
  lamp: string;
  paperWhite: string;
  cardSurface: string;
  windowFrame: string;
}

export const DIORAMA_LIGHT_PALETTE: Readonly<DioramaPalette> = {
  ink: '#2C2925',
  faceInk: '#26221E',
  inkSoft: '#6E685F',
  wall: '#F5F1E7',
  wallAlt: '#EAE3D3',
  floor: '#E5DCC8',
  floorLine: '#D4C8B0',
  rug: '#EFE8D8',
  skyClear: '#DCE6EC',
  skySunset: '#F2DCCB',
  skyStorm: '#CBD2D8',
  skyBio: '#D6EAE5',
  skyNight: '#324150',
  skylineFar: '#B5C0C7',
  skylineNear: '#94A0A9',
  skin: '#FCECE1',
  hairDark: '#3A322C',
  hairJet: '#282523',
  hairChestnut: '#634331',
  hairAsh: '#554E49',
  hairMid: '#766F67',
  hairSilver: '#CCC6BC',
  hairBio: '#E4E1DA',
  coral: '#D96B4F',
  coralSoft: '#EEB09E',
  sage: '#6E8F7B',
  sageSoft: '#CFE0D4',
  slate: '#5E748B',
  slateSoft: '#CFD9E3',
  ochre: '#C89C5C',
  ochreSoft: '#EFE1C4',
  lamp: '#EFE1C4',
  paperWhite: '#FAF9F5',
  cardSurface: '#FAF9F5',
  windowFrame: '#8D775C',
};

const PALETTE_VAR_OVERRIDE: Partial<Record<keyof DioramaPalette, string>> = {
  paperWhite: 'paper',
};

export const DIORAMA_CSS_PALETTE: Readonly<DioramaPalette> = Object.fromEntries(
  (Object.entries(DIORAMA_LIGHT_PALETTE) as Array<[keyof DioramaPalette, string]>).map(
    ([key, fallback]) => {
      const cssName =
        PALETTE_VAR_OVERRIDE[key] ??
        key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
      return [key, `var(--il-dio-${cssName}, ${fallback})`];
    },
  ),
) as unknown as Readonly<DioramaPalette>;

export const SVG_CAP: Readonly<SvgAttrs> = { strokeLinecap: 'round' };
export const SVG_JOIN: Readonly<SvgAttrs> = { strokeLinejoin: 'round' };
export const SVG_CAP_JOIN: Readonly<SvgAttrs> = { strokeLinecap: 'round', strokeLinejoin: 'round' };
export const svgSO = (strokeOpacity: number): SvgAttrs => ({ strokeOpacity });
export const svgCO = (strokeOpacity: number): SvgAttrs => ({ strokeLinecap: 'round', strokeOpacity });
export const svgSD = (strokeDasharray: string, strokeOpacity?: number): SvgAttrs =>
  strokeOpacity !== undefined ? { strokeDasharray, strokeOpacity } : { strokeDasharray };

export function svgEl(tag: SvgTagName, attrs?: SvgAttrs, children?: SvgNode[]): SvgNode {
  return children && children.length > 0 ? { tag, attrs, children } : { tag, attrs };
}

function mergeSvgAttrs(
  attrs: SvgAttrs,
  stroke?: string | number | null | SvgAttrs,
  strokeWidth?: number,
  extra?: number | SvgAttrs,
): SvgAttrs {
  const hasStroke = typeof stroke === 'string';
  const resolvedExtra = hasStroke || stroke === null ? extra : stroke !== undefined ? stroke : extra;
  const isNum = typeof resolvedExtra === 'number';
  if (isNum) {
    attrs.fillOpacity = resolvedExtra;
  } else if (resolvedExtra?.fillOpacity !== undefined) {
    attrs.fillOpacity = resolvedExtra.fillOpacity;
  }
  if (hasStroke) {
    attrs.stroke = stroke;
    if (strokeWidth !== undefined) attrs.strokeWidth = strokeWidth;
  }
  if (resolvedExtra && !isNum) {
    for (const [k, v] of Object.entries(resolvedExtra)) {
      if (k !== 'fillOpacity') attrs[k] = v;
    }
  }
  return attrs;
}

export function svgRect(
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string | 0,
  stroke?: string | number | null | SvgAttrs,
  strokeWidth?: number,
  rx?: number,
  extra?: number | SvgAttrs,
): SvgNode {
  const attrs: SvgAttrs = { x, y, width, height };
  const resolvedRx = typeof stroke !== 'string' && stroke !== undefined ? strokeWidth : rx;
  if (resolvedRx !== undefined) attrs.rx = resolvedRx;
  attrs.fill = fill === 0 ? 'none' : fill;
  return { tag: 'rect', attrs: mergeSvgAttrs(attrs, stroke, strokeWidth, extra) };
}

export function svgCirc(
  cx: number,
  cy: number,
  r: number,
  fill: string | 0,
  stroke?: string | number | SvgAttrs,
  strokeWidth?: number,
  extra?: number | SvgAttrs,
): SvgNode {
  return {
    tag: 'circle',
    attrs: mergeSvgAttrs({ cx, cy, r, fill: fill === 0 ? 'none' : fill }, stroke, strokeWidth, extra),
  };
}

export function svgEll(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string | 0,
  stroke?: string | number | SvgAttrs,
  strokeWidth?: number,
  extra?: number | SvgAttrs,
): SvgNode {
  return {
    tag: 'ellipse',
    attrs: mergeSvgAttrs(
      { cx, cy, rx, ry, fill: fill === 0 ? 'none' : fill },
      stroke,
      strokeWidth,
      extra,
    ),
  };
}

export function svgLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stroke: string,
  strokeWidth?: number,
  round?: boolean | number | SvgAttrs,
  extra?: number | SvgAttrs,
): SvgNode {
  const attrs: SvgAttrs = { x1, y1, x2, y2, stroke };
  if (strokeWidth !== undefined) attrs.strokeWidth = strokeWidth;
  if (round === true) attrs.strokeLinecap = 'round';
  const resolvedExtra = typeof round === 'boolean' || round === undefined ? extra : round;
  if (typeof resolvedExtra === 'number') attrs.strokeOpacity = resolvedExtra;
  else if (resolvedExtra) Object.assign(attrs, resolvedExtra);
  return { tag: 'line', attrs };
}

export function svgPath(
  d: string,
  fill?: string | 0,
  stroke?: string | number | SvgAttrs,
  strokeWidth?: number,
  extra?: number | SvgAttrs,
): SvgNode {
  const attrs: SvgAttrs = { d };
  if (fill !== undefined) attrs.fill = fill === 0 ? 'none' : fill;
  return { tag: 'path', attrs: mergeSvgAttrs(attrs, stroke, strokeWidth, extra) };
}

export function svgPoly(
  points: string,
  stroke: string,
  strokeWidth: number,
  round = true,
  join = false,
): SvgNode {
  const attrs: SvgAttrs = { points, fill: 'none', stroke, strokeWidth };
  if (round) attrs.strokeLinecap = 'round';
  if (join) attrs.strokeLinejoin = 'round';
  return { tag: 'polyline', attrs };
}

export function svgG(transformOrAttrs: string | SvgAttrs, children: SvgNode[]): SvgNode {
  const attrs =
    typeof transformOrAttrs === 'string'
      ? transformOrAttrs
        ? { transform: transformOrAttrs }
        : undefined
      : transformOrAttrs;
  return { tag: 'g', attrs, children };
}

export const svgGlow = (children: SvgNode[]): SvgNode =>
  svgG({ 'data-il-amb-glow': 'true' }, children);

export const svgTwinkle = (speed: string, children: SvgNode[]): SvgNode =>
  svgG({ 'data-il-amb-twinkle': speed }, children);

const SVG_DATA_GROUP_KEYS = [
  'data-il-pose-motion',
  'data-il-fx-part',
  'data-il-amb-mote',
  'data-il-amb-sway',
  'data-il-habit-prop',
] as const;

export const svgDataG = (
  keyIdx: 0 | 1 | 2 | 3 | 4,
  val: string,
  children: SvgNode[],
  extra?: SvgAttrs,
): SvgNode =>
  svgG(
    extra
      ? { [SVG_DATA_GROUP_KEYS[keyIdx]]: val, ...extra }
      : { [SVG_DATA_GROUP_KEYS[keyIdx]]: val },
    children,
  );

export type SvgGradStop = readonly [offset: string, color: string, opacity?: number];

export function svgStop(offset: string, stopColor: string, stopOpacity?: number): SvgNode {
  const attrs: SvgAttrs = { offset, stopColor };
  if (stopOpacity !== undefined) attrs.stopOpacity = stopOpacity;
  return { tag: 'stop', attrs };
}

export function svgLinGrad(
  id: string,
  x1: string,
  y1: string,
  x2: string,
  y2: string,
  stops: readonly SvgGradStop[],
  extra?: SvgAttrs,
): SvgNode {
  return {
    tag: 'linearGradient',
    attrs: { id, x1, y1, x2, y2, ...extra },
    children: stops.map(([offset, color, opacity]) => svgStop(offset, color, opacity)),
  };
}

export function svgRadGrad(
  id: string,
  cx: string,
  cy: string,
  r: string,
  stops: readonly SvgGradStop[],
  extra?: SvgAttrs,
): SvgNode {
  return {
    tag: 'radialGradient',
    attrs: { id, cx, cy, r, ...extra },
    children: stops.map(([offset, color, opacity]) => svgStop(offset, color, opacity)),
  };
}

export const svgUrl = (prefix: string, name: string): string => `url(#${prefix}-${name})`;

const SVG_ATTR_KEBAB_MAP: Readonly<Record<string, string>> = {
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity',
  stopColor: 'stop-color',
  stopOpacity: 'stop-opacity',
  clipPath: 'clip-path',
};

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function serializeSvgNode(node: SvgNode): string {
  const attrs = node.attrs
    ? Object.entries(node.attrs)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => ` ${SVG_ATTR_KEBAB_MAP[k] ?? k}="${escapeXmlAttr(String(v))}"`)
        .join('')
    : '';
  if (!node.children || node.children.length === 0) {
    return `<${node.tag}${attrs}/>`;
  }
  const inner = node.children.map(serializeSvgNode).join('');
  return `<${node.tag}${attrs}>${inner}</${node.tag}>`;
}

export function serializeSvgTreeToString(options: {
  viewBox: string;
  width: number;
  height: number;
  nodes: readonly SvgNode[];
  preserveAspectRatio?: string;
}): string {
  const inner = options.nodes.map(serializeSvgNode).join('');
  const aspect = options.preserveAspectRatio ?? 'xMidYMid meet';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escapeXmlAttr(options.viewBox)}" width="${options.width}" height="${options.height}" preserveAspectRatio="${escapeXmlAttr(aspect)}">${inner}</svg>`;
}
