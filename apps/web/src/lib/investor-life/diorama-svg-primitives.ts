export type SvgTagName =
  | 'defs'
  | 'clipPath'
  | 'g'
  | 'path'
  | 'circle'
  | 'ellipse'
  | 'rect'
  | 'line'
  | 'polyline';

export interface SvgNode {
  tag: SvgTagName;
  attrs?: Record<string, string | number | undefined>;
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
  skylineFar: string;
  skylineNear: string;
  skin: string;
  hairDark: string;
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
  skylineFar: '#B5C0C7',
  skylineNear: '#94A0A9',
  skin: '#FCECE1',
  hairDark: '#3A322C',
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
  paperWhite: '#FAF9F5',
  cardSurface: '#FAF9F5',
  windowFrame: '#8D775C',
};

export const DIORAMA_CSS_PALETTE: Readonly<DioramaPalette> = {
  ink: 'var(--il-dio-ink, #2C2925)',
  faceInk: 'var(--il-dio-face-ink, #26221E)',
  inkSoft: 'var(--il-dio-ink-soft, #6E685F)',
  wall: 'var(--il-dio-wall, #F5F1E7)',
  wallAlt: 'var(--il-dio-wall-alt, #EAE3D3)',
  floor: 'var(--il-dio-floor, #E5DCC8)',
  floorLine: 'var(--il-dio-floor-line, #D4C8B0)',
  rug: 'var(--il-dio-rug, #EFE8D8)',
  skyClear: 'var(--il-dio-sky-clear, #DCE6EC)',
  skySunset: 'var(--il-dio-sky-sunset, #F2DCCB)',
  skyStorm: 'var(--il-dio-sky-storm, #CBD2D8)',
  skyBio: 'var(--il-dio-sky-bio, #D6EAE5)',
  skylineFar: 'var(--il-dio-skyline-far, #B5C0C7)',
  skylineNear: 'var(--il-dio-skyline-near, #94A0A9)',
  skin: 'var(--il-dio-skin, #FCECE1)',
  hairDark: 'var(--il-dio-hair-dark, #3A322C)',
  hairMid: 'var(--il-dio-hair-mid, #766F67)',
  hairSilver: 'var(--il-dio-hair-silver, #CCC6BC)',
  hairBio: 'var(--il-dio-hair-bio, #E4E1DA)',
  coral: 'var(--il-dio-coral, #D96B4F)',
  coralSoft: 'var(--il-dio-coral-soft, #EEB09E)',
  sage: 'var(--il-dio-sage, #6E8F7B)',
  sageSoft: 'var(--il-dio-sage-soft, #CFE0D4)',
  slate: 'var(--il-dio-slate, #5E748B)',
  slateSoft: 'var(--il-dio-slate-soft, #CFD9E3)',
  ochre: 'var(--il-dio-ochre, #C89C5C)',
  ochreSoft: 'var(--il-dio-ochre-soft, #EFE1C4)',
  paperWhite: 'var(--il-dio-paper, #FAF9F5)',
  cardSurface: 'var(--il-dio-card-surface, #FAF9F5)',
  windowFrame: 'var(--il-dio-window-frame, #8D775C)',
};

export function svgEl(
  tag: SvgTagName,
  attrs?: Record<string, string | number | undefined>,
  children?: SvgNode[],
): SvgNode {
  return children && children.length > 0 ? { tag, attrs, children } : { tag, attrs };
}

const SVG_ATTR_KEBAB_MAP: Readonly<Record<string, string>> = {
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity',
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
