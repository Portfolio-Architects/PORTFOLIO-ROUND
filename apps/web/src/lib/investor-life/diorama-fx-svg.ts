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
import type { DioramaFxKind } from './types.js';

const CAP = { strokeLinecap: 'round' } as const;
const CJ = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const J = { strokeLinejoin: 'round' } as const;

function star4(cx: number, cy: number, r: number, fill: string, stroke?: string): SvgNode {
  const ir = Number((r * 0.32).toFixed(1));
  return P(
    `M ${cx} ${cy - r} L ${cx + ir} ${cy - ir} L ${cx + r} ${cy} L ${cx + ir} ${cy + ir} L ${cx} ${cy + r} L ${cx - ir} ${cy + ir} L ${cx - r} ${cy} L ${cx - ir} ${cy - ir} Z`,
    fill,
    stroke,
    stroke ? 1.0 : undefined,
    J,
  );
}

function heartPath(cx: number, cy: number, s: number, fill: string, stroke: string): SvgNode {
  return G(`translate(${cx}, ${cy}) scale(${s})`, [
    P(
      'M 0 6 C -6 2 -8 -1.5 -6.8 -4.4 C -5.8 -6.8 -2.3 -7 0 -4.2 C 2.3 -7 5.8 -6.8 6.8 -4.4 C 8 -1.5 6 2 0 6 Z',
      fill,
      stroke,
      1.2,
      J,
    ),
  ]);
}

function noteGlyph(cx: number, cy: number, s: number, fill: string, stroke: string): SvgNode {
  return G(`translate(${cx}, ${cy}) scale(${s})`, [
    E(-3, 5, 3.4, 2.4, fill, stroke, 1.15),
    E(5.5, 3.2, 3.4, 2.4, fill, stroke, 1.15),
    P('M 0.2 4.5 L 0.2 -7.5 L 8.6 -9.5 L 8.6 2.8', 'none', stroke, 1.8, CJ),
  ]);
}

/**
 * Pure graphic-novel & indie-game SVG FX overlay (strictly zero <text> or +number floating).
 * Keyed via data-il-fx-key so every choice/action triggers crisp replays.
 */
export function buildDioramaFxNodes(
  fx: DioramaFxKind,
  sceneCutKey: string,
  p: DioramaPalette,
): SvgNode[] {
  if (fx === 'none') return [];

  const nodes: SvgNode[] = [];
  const ink = p.ink;
  const darkInk = p.faceInk;

  switch (fx) {
    case 'chart_surge':
      nodes.push(
        G({ 'data-il-fx-part': 'draw-line' }, [
          P(
            'M 482 162 L 520 142 L 548 150 L 594 108 L 642 78',
            'none',
            p.sage,
            4.2,
            { ...CJ, pathLength: 100 },
          ),
          P(
            'M 482 162 L 520 142 L 548 150 L 594 108 L 642 78',
            'none',
            p.paperWhite,
            1.4,
            { ...CJ, pathLength: 100, strokeOpacity: 0.7 },
          ),
        ]),
        G({ 'data-il-fx-part': 'pop-delay' }, [
          P('M 628 77 L 645 76 L 639 92', 'none', p.sage, 3.2, CJ),
          star4(652, 68, 8.5, p.ochre, darkInk),
          star4(584, 86, 5.5, p.coral),
          L(656, 86, 668, 90, p.ochre, 2.0, true),
          L(648, 52, 654, 42, p.sage, 2.0, true),
        ]),
      );
      break;

    case 'chart_crash':
      nodes.push(
        G({ 'data-il-fx-part': 'draw-line' }, [
          P(
            'M 482 78 L 522 104 L 552 94 L 596 138 L 644 164',
            'none',
            p.coral,
            4.2,
            { ...CJ, pathLength: 100 },
          ),
        ]),
        G({ 'data-il-fx-part': 'pop-delay' }, [
          P('M 630 166 L 647 166 L 640 150', 'none', p.coral, 3.2, CJ),
          P('M 656 144 L 664 152 L 656 160', 'none', p.coral, 2.0, CJ),
          P('M 618 172 L 626 180 L 634 172', 'none', p.ochre, 1.9, CJ),
          L(586, 152, 578, 162, p.coral, 1.8, true),
        ]),
      );
      break;

    case 'confetti_burst':
      nodes.push(
        G({ 'data-il-fx-part': 'confetti-a' }, [
          R(188, 78, 10, 5, p.coral, darkInk, 1.0, 1, { transform: 'rotate(-24 193 80)' }),
          R(256, 56, 9, 5, p.ochre, darkInk, 1.0, 1, { transform: 'rotate(18 260 58)' }),
          star4(218, 106, 8, p.ochre, darkInk),
          R(498, 66, 10, 5, p.sage, darkInk, 1.0, 1, { transform: 'rotate(-16 503 68)' }),
          star4(548, 94, 9, p.coral, darkInk),
        ]),
        G({ 'data-il-fx-part': 'confetti-b' }, [
          C(298, 72, 3.6, p.coral),
          R(438, 58, 9, 5, p.coralSoft, darkInk, 1.0, 1, { transform: 'rotate(28 442 60)' }),
          star4(360, 62, 7.5, p.ochre, darkInk),
          C(522, 126, 3.5, p.slate),
          R(164, 124, 9, 4.5, p.sage, darkInk, 1.0, 1, { transform: 'rotate(32 168 126)' }),
          P('M 468 106 Q 478 96 486 108', 'none', p.ochre, 2.2, CAP),
          P('M 234 74 Q 244 84 252 72', 'none', p.coral, 2.2, CAP),
        ]),
      );
      break;

    case 'heart_bloom':
      nodes.push(
        G({ 'data-il-fx-part': 'float-a' }, [
          heartPath(194, 152, 1.15, p.coral, darkInk),
          heartPath(534, 144, 1.25, p.coral, darkInk),
          star4(504, 124, 5.5, p.ochre),
        ]),
        G({ 'data-il-fx-part': 'float-b' }, [
          heartPath(224, 124, 0.85, p.coralSoft, darkInk),
          heartPath(558, 174, 0.9, p.coralSoft, darkInk),
          C(176, 134, 2.8, p.ochre),
        ]),
      );
      break;

    case 'music_notes':
      nodes.push(
        G({ 'data-il-fx-part': 'float-a' }, [
          noteGlyph(192, 150, 1.15, p.coral, ink),
          noteGlyph(532, 142, 1.2, p.ochre, ink),
          P('M 556 154 Q 564 146 556 138', 'none', p.coral, 1.8, CAP),
        ]),
        G({ 'data-il-fx-part': 'float-b' }, [
          noteGlyph(226, 122, 0.9, p.sage, ink),
          P('M 168 142 Q 160 134 168 126', 'none', p.ochre, 1.7, CAP),
          star4(506, 170, 5, p.coral),
        ]),
      );
      break;

    case 'key_gleam':
      nodes.push(
        G({ 'data-il-fx-part': 'pop-main' }, [
          G('translate(538, 72) rotate(-20) scale(0.84)', [
            C(-16, 0, 11, p.ochre, darkInk, 2.0),
            C(-16, 0, 4.5, p.paperWhite, darkInk, 1.3),
            L(-5, 0, 26, 0, p.ochre, 4.4, true),
            L(-5, 0, 26, 0, darkInk, 1.6, true),
            L(14, 0, 14, 10, darkInk, 2.2, true),
            L(22, 0, 22, 8, darkInk, 2.2, true),
          ]),
          star4(568, 54, 7.5, p.ochre, darkInk),
          star4(508, 58, 5.5, p.coral),
          L(538, 46, 538, 36, p.ochre, 1.9, true),
          L(572, 74, 582, 70, p.ochre, 1.9, true),
        ]),
      );
      break;

    case 'storm_flash':
      nodes.push(
        R(-700, -420, 2120, 1360, p.paperWhite, undefined, undefined, undefined, {
          fillOpacity: 0.22,
          'data-il-fx-part': 'flash',
        }),
        G({ 'data-il-fx-part': 'pop-main' }, [
          P(
            'M 548 54 L 520 106 L 542 106 L 516 158 L 566 96 L 542 96 Z',
            p.ochre,
            darkInk,
            1.6,
            J,
          ),
        ]),
        G({ 'data-il-fx-part': 'rain' }, [
          L(176, 62, 148, 132, p.slate, 1.7, true, { strokeOpacity: 0.5 }),
          L(242, 48, 214, 118, p.slate, 1.6, true, { strokeOpacity: 0.48 }),
          L(316, 66, 288, 136, p.slate, 1.7, true, { strokeOpacity: 0.44 }),
          L(432, 54, 404, 124, p.slate, 1.8, true, { strokeOpacity: 0.5 }),
          L(594, 62, 566, 132, p.slate, 1.7, true, { strokeOpacity: 0.5 }),
          L(658, 76, 630, 146, p.slate, 1.6, true, { strokeOpacity: 0.45 }),
        ]),
      );
      break;

    case 'focus_sparks':
      nodes.push(
        G({ 'data-il-fx-part': 'pop-main' }, [
          L(162, 166, 206, 184, p.ochre, 2.0, true, { strokeOpacity: 0.62 }),
          L(152, 198, 194, 206, p.slate, 1.8, true, { strokeOpacity: 0.52 }),
          L(558, 166, 514, 184, p.ochre, 2.0, true, { strokeOpacity: 0.62 }),
          L(568, 198, 526, 206, p.slate, 1.8, true, { strokeOpacity: 0.52 }),
          star4(186, 146, 7.5, p.ochre, darkInk),
          star4(534, 146, 7.5, p.coral, darkInk),
          C(218, 132, 3.0, p.sage),
          C(502, 132, 3.0, p.ochre),
        ]),
      );
      break;

    case 'steam_calm':
      nodes.push(
        G({ 'data-il-fx-part': 'float-a' }, [
          P('M 232 138 Q 222 118 234 98 Q 244 82 232 66', 'none', p.ochre, 2.0, {
            ...CAP,
            strokeOpacity: 0.56,
          }),
          P('M 498 134 Q 508 114 496 94 Q 486 78 498 62', 'none', p.ochre, 2.0, {
            ...CAP,
            strokeOpacity: 0.56,
          }),
          C(262, 112, 3.2, p.ochre, undefined, undefined, { fillOpacity: 0.55 }),
          C(468, 104, 3.2, p.sage, undefined, undefined, { fillOpacity: 0.55 }),
        ]),
        G({ 'data-il-fx-part': 'float-b' }, [
          C(212, 92, 2.4, p.coralSoft, undefined, undefined, { fillOpacity: 0.62 }),
          C(522, 86, 2.6, p.ochre, undefined, undefined, { fillOpacity: 0.55 }),
          C(360, 74, 2.8, p.ochre, undefined, undefined, { fillOpacity: 0.5 }),
        ]),
      );
      break;

    case 'bio_pulse':
      nodes.push(
        G({ 'data-il-fx-part': 'pulse-a' }, [
          C(360, 212, 68, 'none', p.sage, 2.0, { strokeDasharray: '8 6', strokeOpacity: 0.65 }),
          C(360, 212, 96, 'none', p.sage, 1.4, { strokeDasharray: '4 8', strokeOpacity: 0.45 }),
        ]),
        G({ 'data-il-fx-part': 'pulse-b' }, [
          C(360, 212, 124, 'none', p.coral, 1.3, { strokeDasharray: '3 10', strokeOpacity: 0.42 }),
          C(264, 184, 3.8, p.sage),
          C(456, 178, 3.8, p.coral),
          star4(520, 96, 7.5, p.sage, darkInk),
        ]),
      );
      break;
  }

  return [G({ 'data-il-fx-layer': fx, 'data-il-fx-key': sceneCutKey }, nodes)];
}
