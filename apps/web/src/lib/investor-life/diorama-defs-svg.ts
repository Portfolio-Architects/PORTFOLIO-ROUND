import {
  svgEl as el,
  svgLine as L,
  svgLinGrad as LG,
  svgRadGrad as RG,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';

export function buildCharacterSharedGradNodes(prefix: string, p: DioramaPalette): SvgNode[] {
  return [
    RG(`${prefix}-skin-g`, '36%', '30%', '72%', [
      ['0%', p.paperWhite, 0.22],
      ['48%', p.skin, 0],
      ['82%', p.coralSoft, 0.18],
      ['100%', p.faceInk, 0.11],
    ]),
    LG(`${prefix}-char-shade`, '0%', '0%', '0%', '100%', [
      ['0%', p.paperWhite, 0.16],
      ['42%', p.paperWhite, 0],
      ['76%', p.faceInk, 0.05],
      ['100%', p.faceInk, 0.18],
    ]),
    RG(`${prefix}-ground-sh`, '50%', '50%', '50%', [
      ['0%', p.faceInk, 0.22],
      ['62%', p.faceInk, 0.1],
      ['100%', p.faceInk, 0],
    ]),
    LG(`${prefix}-glass-sheen`, '0%', '0%', '100%', '100%', [
      ['0%', p.paperWhite, 0.25],
      ['26%', p.paperWhite, 0.05],
      ['48%', p.paperWhite, 0.18],
      ['66%', p.paperWhite, 0],
      ['100%', p.paperWhite, 0.07],
    ]),
  ];
}

export function buildPortraitSharedDefs(prefix: string, p: DioramaPalette): SvgNode {
  return el('defs', undefined, [
    el('clipPath', { id: prefix }, [el('rect', { x: 1, y: 1, width: 78, height: 78, rx: 2 })]),
    RG(`${prefix}-port-glow`, '50%', '56%', '58%', [
      ['0%', p.cardSurface, 0.64],
      ['68%', p.cardSurface, 0.22],
      ['100%', p.faceInk, 0.08],
    ]),
    ...buildCharacterSharedGradNodes(prefix, p),
  ]);
}

export function buildSharedLampAndWoodDefs(prefix: string, p: DioramaPalette): SvgNode[] {
  return [
    RG(`${prefix}-lamp-halo`, '50%', '50%', '50%', [
      ['0%', p.ochre, 0.4],
      ['48%', p.ochre, 0.17],
      ['100%', p.ochre, 0],
    ]),
    el(
      'pattern',
      { id: `${prefix}-wood-grain`, width: 24, height: 8, patternUnits: 'userSpaceOnUse' },
      [
        L(0, 2.5, 24, 2.5, p.faceInk, 0.65, 0.08),
        L(0, 6.2, 24, 6.2, p.paperWhite, 0.5, 0.07),
      ],
    ),
  ];
}

export function buildMakerStageDefs(prefix: string, p: DioramaPalette): SvgNode {
  return el('defs', undefined, [
    el('clipPath', { id: `${prefix}-win` }, [el('rect', { x: 56, y: 24, width: 108, height: 50, rx: 2 })]),
    ...buildCharacterSharedGradNodes(prefix, p),
    LG(`${prefix}-wall-g`, '0%', '0%', '0%', '100%', [
      ['0%', p.wall, 1],
      ['68%', p.wall, 1],
      ['100%', p.wallAlt, 1],
    ]),
    RG(`${prefix}-wall-vig`, '50%', '46%', '68%', [
      ['0%', p.faceInk, 0],
      ['68%', p.faceInk, 0.02],
      ['100%', p.faceInk, 0.1],
    ]),
    LG(`${prefix}-floor-g`, '0%', '0%', '0%', '100%', [
      ['0%', p.floor, 1],
      ['56%', p.floor, 1],
      ['100%', p.floorLine, 1],
    ]),
    LG(`${prefix}-sky-g`, '0%', '0%', '0%', '100%', [
      ['0%', p.slate, 0.16],
      ['52%', p.skyClear, 0],
      ['100%', p.paperWhite, 0.26],
    ]),
    LG(`${prefix}-beam-warm`, '0%', '0%', '0%', '100%', [
      ['0%', p.ochre, 0.22],
      ['56%', p.ochre, 0.09],
      ['100%', p.ochre, 0],
    ]),
    ...buildSharedLampAndWoodDefs(prefix, p),
  ]);
}
