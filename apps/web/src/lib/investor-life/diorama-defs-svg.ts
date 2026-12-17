import { isKoreanWarYear, type DioramaSceneSpec } from './avatar-diorama.js';
import {
  svgEl as el,
  svgG as G,
  svgLine as L,
  svgLinGrad as LG,
  svgPath as P,
  svgRadGrad as RG,
  svgRect as R,
  svgSO as SO,
  svgUrl,
  type DioramaPalette,
  type SvgGradStop,
  type SvgNode,
} from './diorama-svg-primitives.js';

export type SkyGradientKind = 'clear' | 'sunset' | 'night' | 'storm' | 'bio';
export type EraVisualTone = 'classic' | 'modern' | 'future_ai' | 'future_bio';

export function resolveEraVisualTone(spec: DioramaSceneSpec): EraVisualTone {
  if (spec.roomTier === 'bio_sanctuary' || spec.eraWindow === 'bio_2056' || spec.year >= 2056) {
    return 'future_bio';
  }
  if (spec.eraTier === 'future' || spec.eraWindow === 'future_ai_2027' || spec.year >= 2027) {
    return 'future_ai';
  }
  if (spec.roomTier === 'hanok_floor' || spec.eraTier === 'historic' || spec.year < 1975) {
    return 'classic';
  }
  return 'modern';
}

function resolveSkyGradStops(
  kind: SkyGradientKind,
  eraTone: EraVisualTone,
  p: DioramaPalette,
): readonly SvgGradStop[] {
  switch (kind) {
    case 'night':
      return [
        ['0%', p.faceInk, 0.3],
        ['58%', p.skyNight, 0],
        ['100%', eraTone === 'future_bio' ? p.sage : p.slate, 0.28],
      ];
    case 'sunset':
      return [
        ['0%', p.coralSoft, 0.16],
        ['52%', p.ochreSoft, 0.24],
        ['100%', p.coral, 0.28],
      ];
    case 'storm':
      return [
        ['0%', p.slate, 0.24],
        ['62%', p.skyStorm, 0],
        ['100%', p.wallAlt, 0.16],
      ];
    case 'bio':
      return eraTone === 'future_bio'
        ? [
            ['0%', p.sage, 0.28],
            ['50%', p.skyBio, 0.08],
            ['100%', p.paperWhite, 0.3],
          ]
        : [
            ['0%', p.slate, 0.28],
            ['52%', p.skyBio, 0.12],
            ['100%', p.sageSoft, 0.34],
          ];
    default:
      return eraTone === 'classic'
        ? [
            ['0%', p.ochre, 0.18],
            ['50%', p.skyClear, 0],
            ['100%', p.ochreSoft, 0.42],
          ]
        : [
            ['0%', p.slate, 0.16],
            ['52%', p.skyClear, 0],
            ['100%', p.paperWhite, 0.26],
          ];
  }
}

export function resolveSpecSkyGradientKind(spec: DioramaSceneSpec): SkyGradientKind {
  const rawLighting = spec.reaction?.lighting ?? 'default';
  const lighting = spec.year < 1975 && rawLighting === 'screen_glow' ? 'cozy_lamp' : rawLighting;
  if (lighting === 'night_study') return 'night';
  const isWar = isKoreanWarYear(spec.year) || spec.weather === 'wartime';
  const effWeather =
    lighting === 'storm_dim'
      ? 'storm'
      : lighting === 'warm_sunset'
        ? isWar
          ? 'wartime'
          : 'sunset'
        : lighting === 'morning_fresh'
          ? isWar
            ? 'wartime'
            : 'clear'
          : spec.weather;
  if (effWeather === 'storm' || isWar || effWeather === 'overcast') return 'storm';
  if (effWeather === 'sunset') return 'sunset';
  if (spec.eraWindow === 'bio_2056' || spec.eraTier === 'future') return 'bio';
  return 'clear';
}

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

function resolveWallGradStops(eraTone: EraVisualTone, p: DioramaPalette): readonly SvgGradStop[] {
  if (eraTone === 'classic') {
    return [
      ['0%', p.ochreSoft, 1],
      ['56%', p.wallAlt, 1],
      ['100%', p.ochreSoft, 1],
    ];
  }
  if (eraTone === 'future_bio') {
    return [
      ['0%', p.skyBio, 1],
      ['56%', p.sageSoft, 1],
      ['100%', p.wall, 1],
    ];
  }
  if (eraTone === 'future_ai') {
    return [
      ['0%', p.slateSoft, 1],
      ['52%', p.wall, 1],
      ['100%', p.slateSoft, 1],
    ];
  }
  return [
    ['0%', p.wall, 1],
    ['68%', p.wall, 1],
    ['100%', p.wallAlt, 1],
  ];
}

function resolveFloorGradStops(eraTone: EraVisualTone, p: DioramaPalette): readonly SvgGradStop[] {
  if (eraTone === 'classic') {
    return [
      ['0%', p.ochreSoft, 1],
      ['48%', p.floorLine, 1],
      ['100%', p.floorLine, 1],
    ];
  }
  if (eraTone === 'future_bio') {
    return [
      ['0%', p.sageSoft, 1],
      ['52%', p.skyBio, 1],
      ['100%', p.sageSoft, 1],
    ];
  }
  if (eraTone === 'future_ai') {
    return [
      ['0%', p.wall, 1],
      ['54%', p.slateSoft, 1],
      ['100%', p.slateSoft, 1],
    ];
  }
  return [
    ['0%', p.floor, 1],
    ['56%', p.floor, 1],
    ['100%', p.floorLine, 1],
  ];
}

function buildRoomLightingGradNodes(
  prefix: string,
  skyKind: SkyGradientKind,
  eraTone: EraVisualTone,
  p: DioramaPalette,
): SvgNode[] {
  return [
    LG(`${prefix}-wall-g`, '0%', '0%', '0%', '100%', resolveWallGradStops(eraTone, p)),
    RG(`${prefix}-wall-vig`, '50%', '46%', '68%', [
      ['0%', p.faceInk, 0],
      ['68%', p.faceInk, eraTone === 'classic' ? 0.04 : 0.02],
      ['100%', p.faceInk, eraTone === 'classic' ? 0.16 : 0.1],
    ]),
    LG(`${prefix}-floor-g`, '0%', '0%', '0%', '100%', resolveFloorGradStops(eraTone, p)),
    LG(`${prefix}-sky-g`, '0%', '0%', '0%', '100%', resolveSkyGradStops(skyKind, eraTone, p)),
    LG(`${prefix}-beam-warm`, '0%', '0%', '0%', '100%', [
      ['0%', p.ochre, eraTone === 'classic' ? 0.28 : 0.22],
      ['56%', p.ochre, eraTone === 'classic' ? 0.13 : 0.09],
      ['100%', p.ochre, 0],
    ]),
    LG(`${prefix}-beam-sunset`, '0%', '0%', '0%', '100%', [
      ['0%', p.coralSoft, 0.32],
      ['54%', p.ochre, 0.13],
      ['100%', p.coralSoft, 0],
    ]),
    LG(`${prefix}-beam-cool`, '0%', '0%', '0%', '100%', [
      ['0%', eraTone === 'future_bio' ? p.sage : p.skylineFar, 0.24],
      ['58%', eraTone === 'future_bio' ? p.sage : p.skylineFar, 0.09],
      ['100%', eraTone === 'future_bio' ? p.sage : p.skylineFar, 0],
    ]),
    RG(`${prefix}-lamp-halo`, '50%', '50%', '50%', [
      ['0%', p.ochre, 0.4],
      ['48%', p.ochre, 0.17],
      ['100%', p.ochre, 0],
    ]),
    RG(`${prefix}-screen-halo`, '50%', '50%', '50%', [
      ['0%', p.sage, 0.3],
      ['52%', p.slate, 0.14],
      ['100%', p.sage, 0],
    ]),
    el(
      'pattern',
      { id: `${prefix}-wood-grain`, width: 24, height: 8, patternUnits: 'userSpaceOnUse' },
      [
        L(0, 2.5, 24, 2.5, p.faceInk, 0.65, 0.08),
        L(0, 6.2, 24, 6.2, p.paperWhite, 0.5, 0.07),
      ],
    ),
    el(
      'pattern',
      { id: `${prefix}-future-grid`, width: 40, height: 40, patternUnits: 'userSpaceOnUse' },
      [
        L(0, 0, 40, 0, p.sage, 0.7, 0.13),
        L(0, 0, 0, 40, p.sage, 0.7, 0.13),
      ],
    ),
  ];
}

/** Architectural era shell accents shared by home rooms and external venues. */
export function buildEraShellDecorNodes(
  eraTone: EraVisualTone,
  p: DioramaPalette,
  defsPrefix?: string,
  opts: { isVenue?: boolean } = {},
): SvgNode[] {
  if (eraTone === 'future_bio' || eraTone === 'future_ai') {
    const isBio = eraTone === 'future_bio';
    const ribCol = isBio ? p.sage : p.slate;
    return [
      ...(defsPrefix ? [R(-700, 42, 2120, 304, svgUrl(defsPrefix, 'future-grid'), isBio ? 0.52 : 0.72)] : []),
      // Sweeping overhead futuristic architectural canopy arch + luminous edge
      P('M -40 124 Q 360 12 760 124 L 760 42 L -40 42 Z', isBio ? p.sageSoft : p.slateSoft, 0.34),
      P('M -40 124 Q 360 12 760 124', 'none', ribCol, 1.5, SO(0.45)),
      // Curved luminous side-wall architectural alcoves / ribs
      P('M 14 346 C 14 114 146 80 146 346', isBio ? p.skyBio : p.slateSoft, isBio ? 0.36 : 0.24),
      P('M 574 346 C 574 114 706 80 706 346', isBio ? p.skyBio : p.slateSoft, isBio ? 0.36 : 0.24),
      P('M 22 346 C 22 128 138 96 138 346', 'none', ribCol, 1.15, SO(0.42)),
      P('M 582 346 C 582 128 698 96 698 346', 'none', ribCol, 1.15, SO(0.42)),
      ...(defsPrefix
        ? [
            G({ 'data-il-amb-glow': 'true' }, [
              R(-700, 40.5, 2120, 3.2, ribCol, 0.36),
              R(-700, 342.5, 2120, 3.2, ribCol, 0.42),
            ]),
          ]
        : []),
    ];
  }
  if (eraTone === 'classic' && opts.isVenue) {
    return [
      // Heavy dark-walnut ceiling crossbeam, timber pilasters & carved vertical wood wainscoting
      R(-700, 26, 2120, 18, p.windowFrame, 0.48),
      ...(defsPrefix ? [R(-700, 26, 2120, 18, svgUrl(defsPrefix, 'wood-grain'), 0.8)] : []),
      ...[8, 162, 544, 700].flatMap((px) => [
        R(px, 44, 12, 230, p.windowFrame, 0.38),
        ...(defsPrefix ? [R(px, 44, 12, 230, svgUrl(defsPrefix, 'wood-grain'), 0.72)] : []),
        L(px + 2, 44, px + 2, 274, p.paperWhite, 0.8, 0.18),
      ]),
      R(-700, 274, 2120, 72, p.windowFrame, 0.34),
      ...(defsPrefix ? [R(-700, 274, 2120, 72, svgUrl(defsPrefix, 'wood-grain'), 0.7)] : []),
      ...Array.from({ length: 24 }, (_, i) => L(24 + i * 29, 276, 24 + i * 29, 345, p.faceInk, 0.9, 0.15)),
      L(-700, 274, 1420, 274, p.windowFrame, 2.8),
      L(-700, 277.5, 1420, 277.5, p.faceInk, 1.2, 0.2),
    ];
  }
  return [];
}

/** Era-specific floor glazing & futuristic perspective floor reflection lines. */
export function buildEraFloorOverlayNodes(
  eraTone: EraVisualTone,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  if (eraTone === 'classic') {
    return [
      R(-700, 346, 2120, 600, p.windowFrame, 0.19),
      ...(defsPrefix ? [R(-700, 346, 2120, 600, svgUrl(defsPrefix, 'wood-grain'), 0.92)] : []),
    ];
  }
  if (eraTone === 'future_bio' || eraTone === 'future_ai') {
    const lineCol = eraTone === 'future_bio' ? p.sage : p.slate;
    return [
      ...(defsPrefix ? [R(-700, 346, 2120, 600, svgUrl(defsPrefix, 'future-grid'), 0.38)] : []),
      // Luminous floor guide lines & glossy reflection strip under the panoramic glass
      L(-700, 368, 1420, 368, lineCol, 1.0, 0.26),
      L(-700, 412, 1420, 412, lineCol, 0.95, 0.22),
      ...[140, 250, 470, 580].map((fx) =>
        L(fx, 346, fx < 360 ? fx - 64 : fx + 64, 480, lineCol, 1.0, 0.24),
      ),
      R(188, 354, 344, 14, p.paperWhite, 0.16, 7),
    ];
  }
  return [];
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

export function buildMakerStageDefs(prefix: string, p: DioramaPalette): SvgNode {
  return el('defs', undefined, [
    el('clipPath', { id: `${prefix}-win` }, [el('rect', { x: 56, y: 24, width: 108, height: 50, rx: 2 })]),
    ...buildCharacterSharedGradNodes(prefix, p),
    ...buildRoomLightingGradNodes(prefix, 'clear', 'modern', p),
  ]);
}

export function buildDioramaSharedDefs(
  prefix: string,
  spec: DioramaSceneSpec,
  p: DioramaPalette,
): SvgNode {
  const eraTone = resolveEraVisualTone(spec);
  return el('defs', undefined, [
    ...buildCharacterSharedGradNodes(prefix, p),
    ...buildRoomLightingGradNodes(prefix, resolveSpecSkyGradientKind(spec), eraTone, p),
  ]);
}
