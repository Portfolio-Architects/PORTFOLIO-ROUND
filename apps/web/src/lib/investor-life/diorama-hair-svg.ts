import type { AvatarHairId, DioramaAgeStage } from './avatar-diorama.js';
import { svgEl as el, type DioramaPalette, type SvgNode } from './diorama-svg-primitives.js';

export function buildHairBackNodes(
  hair: AvatarHairId,
  hairFill: string,
  stroke: string,
  p: DioramaPalette,
  ageStage: DioramaAgeStage,
): SvgNode[] {
  const sw = 1.75;
  switch (hair) {
    case 'dandy':
      return [
        el('path', {
          d: 'M -20.5 -58 C -22.5 -51 -21.5 -45.5 -17.5 -44 L 17.5 -44 C 21.5 -45.5 22.5 -51 20.5 -58 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      ];
    case 'wolf':
      return [
        el('path', {
          d:
            ageStage === 'baby'
              ? 'M -18.5 -55 C -19.5 -49 -19.5 -43 -22 -38.5 C -18.5 -38.5 -16 -37 -13 -39.5 L 13 -39.5 C 16 -37 18.5 -38.5 22 -38.5 C 19.5 -43 19.5 -49 18.5 -55 Z'
              : 'M -18.5 -55 C -19.5 -48 -19.5 -41 -23.5 -34.5 C -19 -34.5 -16.5 -33 -14.5 -36.5 L -11 -33.5 L -7 -36.5 L 7 -36.5 L 11 -33.5 L 14.5 -36.5 C 16.5 -33 19 -34.5 23.5 -34.5 C 19.5 -41 19.5 -48 18.5 -55 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      ];
    case 'long':
      return [
        el('path', {
          d:
            ageStage === 'baby'
              ? 'M -20 -58 C -24 -44 -22 -30 -16 -24 L 16 -24 C 22 -30 24 -44 20 -58 C 16 -76 -16 -76 -20 -58 Z'
              : 'M -21 -58 C -26 -42 -25 -22 -18 -14 L 18 -14 C 25 -22 26 -42 21 -58 C 16 -77 -16 -77 -21 -58 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      ];
    case 'wavy_long':
      return [
        el('path', {
          d:
            ageStage === 'baby'
              ? 'M -20.5 -58 C -25.5 -51 -22 -44 -25.5 -37 C -27 -30 -22.5 -25 -17 -22 C -11 -24 -6 -22 0 -23 C 6 -22 11 -24 17 -22 C 22.5 -25 27 -30 25.5 -37 C 22 -44 25.5 -51 20.5 -58 C 16 -76 -16 -76 -20.5 -58 Z'
              : 'M -21 -58 C -27 -50 -23 -42 -27 -34 C -29 -26 -24 -18 -18 -12.5 C -12 -15.5 -6 -12.5 0 -13.5 C 6 -12.5 12 -15.5 18 -12.5 C 24 -18 29 -26 27 -34 C 23 -42 27 -50 21 -58 C 16 -77 -16 -77 -21 -58 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      ];
    case 'bob':
      return [
        el('path', {
          d: 'M -22 -57 C -25 -46 -22 -35 -14 -34 L 14 -34 C 22 -35 25 -46 22 -57 C 18 -77 -18 -77 -22 -57 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      ];
    case 'curly':
      return [
        el('path', {
          d: 'M -22 -56 C -27 -51 -26 -41 -20 -38 C -21 -32 -14 -29 -9 -32 L 9 -32 C 14 -29 21 -32 20 -38 C 26 -41 27 -51 22 -56 C 24 -67 16 -78 4 -76 C -3 -81 -15 -78 -19 -69 C -24 -66 -25 -60 -22 -56 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      ];
    case 'ponytail':
      return [
        el('path', {
          d: 'M 14 -69 C 26 -74 33 -60 28 -44 C 25 -37 19 -36 17 -41 C 19 -50 18 -58 12 -64 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('circle', { cx: 16.5, cy: -67.5, r: 3.1, fill: p.coral, stroke, strokeWidth: 1.4 }),
      ];
    case 'half_up':
      return [
        el('path', {
          d:
            ageStage === 'baby'
              ? 'M -20 -57 C -23.5 -44 -22.5 -30 -16 -24 L 16 -24 C 22.5 -30 23.5 -44 20 -57 C 16 -75 -16 -75 -20 -57 Z'
              : 'M -20.5 -57 C -24.5 -43 -24 -25 -17 -15.5 L 17 -15.5 C 24 -25 24.5 -43 20.5 -57 C 16 -76 -16 -76 -20.5 -57 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M -1.5 -79.2 C -9.5 -86.5 -14.5 -78.2 -3.2 -75.8 Z',
          fill: p.coral,
          stroke,
          strokeWidth: 1.4,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M 1.5 -79.2 C 9.5 -86.5 14.5 -78.2 3.2 -75.8 Z',
          fill: p.coral,
          stroke,
          strokeWidth: 1.4,
          strokeLinejoin: 'round',
        }),
        el('circle', { cx: 0, cy: -78.8, r: 2.5, fill: p.coral, stroke, strokeWidth: 1.3 }),
      ];
    case 'bun':
      return [
        el('ellipse', {
          cx: 0,
          cy: -79.2,
          rx: 9.8,
          ry: 7.4,
          fill: hairFill,
          stroke,
          strokeWidth: sw,
        }),
        el('path', {
          d: 'M -8.6 -74.2 Q 0 -70.8 8.6 -74.2',
          fill: 'none',
          stroke: p.coral,
          strokeWidth: 2.8,
          strokeLinecap: 'round',
        }),
      ];
    case 'twin_tails':
      return [
        el('path', {
          d:
            ageStage === 'baby'
              ? 'M -18 -62 C -26.5 -61 -29 -48 -24.5 -36 C -21 -33.5 -18 -37 -19 -43 C -19.5 -49 -18.5 -55 -15 -58 Z'
              : 'M -18 -62 C -28 -61 -30.5 -46 -25.5 -30.5 C -21.5 -27.5 -18 -31.5 -19 -38.5 C -19.5 -46.5 -18.5 -54 -15 -58 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d:
            ageStage === 'baby'
              ? 'M 18 -62 C 26.5 -61 29 -48 24.5 -36 C 21 -33.5 18 -37 19 -43 C 19.5 -49 18.5 -55 15 -58 Z'
              : 'M 18 -62 C 28 -61 30.5 -46 25.5 -30.5 C 21.5 -27.5 18 -31.5 19 -38.5 C 19.5 -46.5 18.5 -54 15 -58 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('circle', { cx: -19.6, cy: -61.5, r: 2.75, fill: p.coral, stroke, strokeWidth: 1.3 }),
        el('circle', { cx: 19.6, cy: -61.5, r: 2.75, fill: p.coral, stroke, strokeWidth: 1.3 }),
      ];
    case 'braid': {
      const links =
        ageStage === 'baby'
          ? [
              { cx: 20.5, cy: -47, rx: 4.1, ry: 4.5 },
              { cx: 21.8, cy: -39.5, rx: 3.7, ry: 4.2 },
              { cx: 22.8, cy: -32.5, rx: 3.3, ry: 3.8 },
            ]
          : [
              { cx: 20.5, cy: -47.5, rx: 4.3, ry: 4.7 },
              { cx: 21.8, cy: -39.5, rx: 4.0, ry: 4.5 },
              { cx: 22.8, cy: -31.5, rx: 3.6, ry: 4.1 },
              { cx: 23.6, cy: -24.2, rx: 3.1, ry: 3.6 },
            ];
      const tipY = ageStage === 'baby' ? -27.5 : -19.5;
      return [
        el('path', {
          d: 'M -20.5 -57 C -22.5 -48 -20 -40 -14 -39 L 14 -39 C 20 -40 22.5 -48 20.5 -57 C 16 -76 -16 -76 -20.5 -57 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        ...links.map((lk) =>
          el('ellipse', {
            cx: lk.cx,
            cy: lk.cy,
            rx: lk.rx,
            ry: lk.ry,
            fill: hairFill,
            stroke,
            strokeWidth: 1.55,
          }),
        ),
        el('path', {
          d: `M 21.2 ${tipY} L 23.6 ${tipY + 6.5} L 26.2 ${tipY} Z`,
          fill: hairFill,
          stroke,
          strokeWidth: 1.35,
          strokeLinejoin: 'round',
        }),
        el('rect', {
          x: 20.3,
          y: tipY - 1.8,
          width: 6.4,
          height: 2.8,
          rx: 1.2,
          fill: p.coral,
          stroke,
          strokeWidth: 1.1,
        }),
      ];
    }
    case 'pixie':
      return [
        el('path', {
          d: 'M -20 -56 C -21.2 -49.5 -19 -44 -14 -43.2 L 14 -43.2 C 19 -44 21.2 -49.5 20 -56 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      ];
    case 'short':
    case 'parted':
    case 'comma':
    case 'pomade':
    case 'two_block':
    case 'buzz':
      return [];
  }
}

export function buildHairFrontNodes(
  hair: AvatarHairId,
  hairFill: string,
  stroke: string,
  p: DioramaPalette,
  ageStage: DioramaAgeStage,
): SvgNode[] {
  const sw = 1.75;
  const nodes: SvgNode[] = [];

  switch (hair) {
    case 'short':
      nodes.push(
        el('path', {
          d: 'M -20.5 -57 C -21 -74 -11 -78 0 -78 C 11 -78 21 -74 20.5 -57 C 16 -62 10 -65 5 -61 C 2 -65 -3 -65 -6 -60 C -11 -64 -16 -62 -20.5 -57 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'dandy':
      nodes.push(
        el('path', {
          d: 'M -20.5 -52.5 C -21.5 -73 -11 -78.5 0 -78.5 C 11 -78.5 21.5 -73 20.5 -52.5 C 18.2 -57.5 15.5 -60.5 11.5 -60.5 L -11.5 -60.5 C -15.5 -60.5 -18.2 -57.5 -20.5 -52.5 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('line', {
          x1: -6.5,
          y1: -64.5,
          x2: -7,
          y2: -60.5,
          stroke,
          strokeOpacity: 0.45,
          strokeWidth: 1.15,
          strokeLinecap: 'round',
        }),
        el('line', {
          x1: 6.5,
          y1: -64.5,
          x2: 7,
          y2: -60.5,
          stroke,
          strokeOpacity: 0.45,
          strokeWidth: 1.15,
          strokeLinecap: 'round',
        }),
      );
      break;
    case 'parted':
      nodes.push(
        el('path', {
          d: 'M -20.5 -56 C -21.5 -74 -10 -79 2 -78 C 13 -77 21.5 -72 20.5 -55 C 16 -60 11 -64 5 -66 C 2 -60 -6 -57 -13 -59 C -16 -59 -18.5 -58 -20.5 -56 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M 4 -76 C 5 -71 5 -68 5 -66',
          fill: 'none',
          stroke,
          strokeWidth: 1.35,
          strokeLinecap: 'round',
        }),
      );
      break;
    case 'comma':
      nodes.push(
        el('path', {
          d: 'M -20.5 -55.5 C -21.5 -73.5 -11 -79.2 1.5 -78.8 C 13 -78.2 21.5 -72 20.5 -56 C 17 -62.5 12.5 -66.8 6.5 -67.8 C 2.5 -66.2 -1 -63.2 0.2 -58.8 C 1.2 -56.4 -2.2 -55.8 -6.5 -58.2 C -11 -60.5 -16.5 -59.2 -20.5 -55.5 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M 6.2 -76.5 C 7 -72 6.8 -69.5 6.5 -67.8',
          fill: 'none',
          stroke,
          strokeWidth: 1.35,
          strokeLinecap: 'round',
        }),
      );
      break;
    case 'pomade':
      nodes.push(
        el('path', {
          d: 'M -19.8 -58.5 C -21 -68.5 -18 -79.5 -6.5 -82.2 C 5.5 -84.2 18.2 -78 20.5 -64.5 C 21 -60.5 20.4 -57.5 19.5 -56.5 C 17 -62.5 12 -67.2 3 -68 C -6 -68.8 -14 -66.8 -18.6 -61.2 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M -9 -76 C -1 -78 7.5 -76 13 -71',
          fill: 'none',
          stroke: p.paperWhite,
          strokeOpacity: 0.35,
          strokeWidth: 1.35,
          strokeLinecap: 'round',
        }),
      );
      break;
    case 'two_block':
      nodes.push(
        el('path', {
          d: 'M -19.6 -63 L -19.8 -56.5 C -18.4 -57.5 -17.2 -59 -16.8 -62 Z',
          fill: hairFill,
          fillOpacity: 0.45,
          stroke,
          strokeOpacity: 0.6,
          strokeWidth: 1.1,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M 19.6 -63 L 19.8 -56.5 C 18.4 -57.5 17.2 -59 16.8 -62 Z',
          fill: hairFill,
          fillOpacity: 0.45,
          stroke,
          strokeOpacity: 0.6,
          strokeWidth: 1.1,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M -21.6 -62.5 C -22 -75 -11 -79.5 0 -79.5 C 11 -79.5 22 -75 21.6 -62.5 C 17 -64 12 -61.5 7 -63.5 C 2 -60.5 -3 -60.5 -7 -63.5 C -12 -61.5 -17 -64 -21.6 -62.5 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'wolf':
      nodes.push(
        el('path', {
          d: 'M -21 -51 C -22 -73 -11 -79 0 -79 C 11 -79 22 -73 21 -51 C 17.5 -57.5 14.5 -63 9.5 -60 C 6 -65 2 -60 -1 -64 C -5 -59.5 -9 -64 -13 -60 C -16 -62.5 -18.5 -56.5 -21 -51 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'buzz':
      nodes.push(
        el('path', {
          d: 'M -19.2 -59 C -19.5 -71 -11 -75.5 0 -75.5 C 11 -75.5 19.5 -71 19.2 -59 C 16.5 -62 14 -65.5 11 -65.5 L -11 -65.5 C -14 -65.5 -16.5 -62 -19.2 -59 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'bob':
      nodes.push(
        el('path', {
          d: 'M -21 -56 C -21 -74 -11 -78 0 -78 C 11 -78 21 -74 21 -56 C 17 -62 11 -63 0 -63 C -11 -63 -17 -62 -21 -56 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'long':
      nodes.push(
        el('path', {
          d: 'M -21 -55 C -21 -74 -11 -78 0 -78 C 11 -78 21 -74 21 -55 C 17 -61 11 -64 4 -65 C 0 -60 -4 -60 -8 -64 C -14 -63 -18 -60 -21 -55 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'wavy_long':
      nodes.push(
        el('path', {
          d: 'M -21 -53.5 C -21.5 -74 -11 -78.5 0 -78.5 C 11 -78.5 21.5 -74 21 -53.5 C 17 -58.5 12 -62.5 3.5 -65 C 0.8 -62 -0.8 -62 -3.5 -65 C -12 -62.5 -17 -58.5 -21 -53.5 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'curly':
      nodes.push(
        el('path', {
          d: 'M -20.5 -56 C -22 -66 -16 -74 -9 -74 C -5 -80 5 -80 9 -74 C 16 -74 22 -66 20.5 -56 C 16 -61 11 -63 7 -60 C 3 -64 -3 -64 -7 -60 C -11 -63 -16 -61 -20.5 -56 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'ponytail':
      nodes.push(
        el('path', {
          d: 'M -20.5 -57 C -21 -74 -11 -78 0 -78 C 11 -78 21 -74 20.5 -57 C 16 -63 9 -66 1 -65 C -6 -66 -15 -63 -20.5 -57 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'half_up':
      nodes.push(
        el('path', {
          d: 'M -20.5 -55.5 C -21 -74 -11 -78 0 -78 C 11 -78 21 -74 20.5 -55.5 C 16.5 -61.5 11 -64 4 -63.5 C 1 -61 -1 -61 -4 -63.5 C -11 -64 -16.5 -61.5 -20.5 -55.5 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'bun':
      nodes.push(
        el('path', {
          d: 'M -20.2 -57 C -20.8 -73.5 -10.8 -77.5 0 -77.5 C 10.8 -77.5 20.8 -73.5 20.2 -57 C 16 -63 9.5 -66 0 -65 C -9.5 -66 -16 -63 -20.2 -57 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'twin_tails':
      nodes.push(
        el('path', {
          d: 'M -20.5 -56 C -21 -74 -11 -78 0 -78 C 11 -78 21 -74 20.5 -56 C 16 -62 10 -63 0 -63 C -10 -63 -16 -62 -20.5 -56 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'braid':
      nodes.push(
        el('path', {
          d: 'M -20.5 -56 C -21 -74 -11 -78 0 -78 C 11 -78 21 -74 20.5 -56 C 16 -61 10 -64 3 -64.5 C -3 -61.2 -10 -61 -16 -59 C -18 -58.5 -19.5 -57.5 -20.5 -56 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'pixie':
      nodes.push(
        el('path', {
          d: 'M -20.5 -54.5 C -21.5 -73 -11 -78 0 -78 C 11 -78 21.5 -73 20.5 -57 C 17 -62 13 -65 7 -65.5 C 2 -60.8 -6 -59.5 -14 -60.2 C -17 -60 -19 -57.5 -20.5 -54.5 Z',
          fill: hairFill,
          stroke,
          strokeWidth: sw,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M -19.5 -54.5 C -20.5 -49.5 -18.5 -45.5 -15.5 -44.5',
          fill: 'none',
          stroke,
          strokeWidth: 1.5,
          strokeLinecap: 'round',
        }),
      );
      break;
  }

  if (ageStage === 'baby' && hair !== 'bun' && hair !== 'half_up') {
    nodes.push(
      el('path', {
        d: 'M -1 -78 C -4 -84 4 -85 3 -78',
        fill: 'none',
        stroke,
        strokeWidth: 1.5,
        strokeLinecap: 'round',
      }),
    );
  }
  return nodes;
}
