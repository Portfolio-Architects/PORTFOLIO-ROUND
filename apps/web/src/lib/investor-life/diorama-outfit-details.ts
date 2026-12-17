import type { DioramaOutfitKind } from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
  SVG_CAP_JOIN as CJ,
  SVG_JOIN as J,
  svgCirc as C,
  svgCO as CO,
  svgLine as L,
  svgPath as P,
  svgPoly as Y,
  svgRect as R,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';

export interface OutfitDetailParams {
  outfit: DioramaOutfitKind;
  isFemale: boolean;
  bustOnly: boolean;
  bioAugmentLevel: number;
  year?: number;
}

export function buildOutfitDetailNodes(params: OutfitDetailParams, p: DioramaPalette): SvgNode[] {
  const { outfit, isFemale, bustOnly, bioAugmentLevel, year } = params;
  const ink = p.ink;
  const darkInk = p.faceInk;
  const lr = (fn: (s: -1 | 1) => SvgNode | SvgNode[]): SvgNode[] => ([-1, 1] as const).flatMap(fn);
  const sk = (w1: number, w2: number, y1: number, y2: number, fill: string, st = ink, sw = 1.5) =>
    P(`M ${-w1} ${y1} L ${-w2} ${y2} L ${w2} ${y2} L ${w1} ${y1} Z`, fill, st, sw, J);
  const vCol = (w: number, dy: number, tipY: number, fill = p.paperWhite, st = darkInk, sw = 1.25) =>
    P(`M ${-w} -35 Q 0 ${dy} ${w} -35 L 0 ${tipY} Z`, fill, st, sw, J);
  const scoopCol = (w: number, yMid: number | string, fill = p.paperWhite, st = darkInk, sw = 1.2) =>
    P(`M ${-w} -35.0 Q 0 -33.0 ${w} -35.0 Q 0 ${yMid} ${-w} -35.0 Z`, fill, st, sw, J);
  const nodes: SvgNode[] = [];

  switch (outfit) {
    case 'baby_romper':
      if (year !== undefined && year < 1956) {
        nodes.push(
          P('M -6.8 -37.0 L 1.6 -27.2 L 6.8 -37.0', 'none', darkInk, 3.8, CJ),
          P('M -6.8 -37.0 L 1.6 -27.2 L 6.8 -37.0', 'none', p.paperWhite, 2.0, CJ),
          P('M 2.4 -26.8 C 6.2 -24.8 8.0 -21.2 6.8 -17.2', 'none', darkInk, 3.2, CAP),
          P('M 2.4 -26.8 C 6.2 -24.8 8.0 -21.2 6.8 -17.2', 'none', p.coral, 1.85, CAP),
          C(2.4, -26.8, 1.5, p.coral, darkInk, 0.95),
          L(-9.2, -19.2, 9.2, -19.2, darkInk, 0.75, true, 0.2),
          L(-8.6, -13.4, 8.6, -13.4, darkInk, 0.75, true, 0.2),
        );
      } else {
        nodes.push(
          P('M -7.2 -36.2 C -6.4 -29.8 -3.2 -28.4 0 -29.8 C 3.2 -28.4 6.4 -29.8 7.2 -36.2 Q 0 -34.0 -7.2 -36.2 Z', p.paperWhite, darkInk, 1.3, J),
          P('M -4.8 -32.8 Q 0 -30.5 4.8 -32.8', 'none', p.coralSoft, 0.95, CO(0.65)),
          C(0, -24.4, 1.5, p.coral, darkInk, 0.75),
          ...(!bustOnly
            ? [R(-4.6, -21, 9.2, 6.2, p.paperWhite, darkInk, 1, 2.2, 0.6), L(-2.8, -19.2, 2.8, -19.2, p.coralSoft, 0.95, true, 0.7)]
            : []),
        );
      }
      break;
    case 'kid_hanbok':
    case 'trad_coat':
      if (isFemale && !bustOnly) {
        nodes.push(
          sk(12.6, 16.6, -23.5, -7.5, outfit === 'kid_hanbok' ? p.coralSoft : p.sageSoft, ink, 1.6),
          ...lr((s) => L(5.4 * s, -22.5, 7.6 * s, -8.5, darkInk, 0.85, true, 0.18)),
          L(-5.2, -23, -5.8, -15.8, p.ochre, 1.45, true),
          C(-5.2, -22.8, 1.35, p.coral, darkInk, 0.8),
        );
      } else if (!isFemale && !bustOnly) {
        nodes.push(L(-12.2, -19.8, 12.2, -19.8, p.slate, 2, true, 0.72), L(0, -25.2, 0, -12.2, darkInk, 0.95, true, 0.28));
      }
      nodes.push(
        P('M -6 -36.5 L 1.5 -26 L 6.5 -36.5', 'none', darkInk, 3.8, CJ),
        P('M -6 -36.5 L 1.5 -26 L 6.5 -36.5', 'none', p.paperWhite, 2, CJ),
        P('M 2.5 -25 C 6 -23 8 -19 7 -15', 'none', darkInk, 3.1, CAP),
        P('M 2.5 -25 C 6 -23 8 -19 7 -15', 'none', p.coral, 1.8, CAP),
        C(2.4, -25.2, 1.5, p.coral, darkInk, 0.9),
      );
      break;
    case 'kid_casual':
      if (isFemale) {
        nodes.push(
          P('M -4.6 -35 C -7.4 -31.8 -3.4 -29.8 0 -32.4 C 3.4 -29.8 7.4 -31.8 4.6 -35 Q 0 -33.2 -4.6 -35 Z', p.paperWhite, darkInk, 1.2, J),
          C(0, -25.5, 1.35, p.paperWhite, darkInk, 0.7),
          C(0, -19.5, 1.35, p.paperWhite, darkInk, 0.7),
          ...(!bustOnly ? [L(-14, -11.4, 14, -11.4, p.paperWhite, 1.3, true, 0.8)] : []),
        );
      } else {
        nodes.push(
          L(-11.8, -26, 11.8, -26, p.paperWhite, 2.2),
          L(-12.4, -20, 12.4, -20, p.coralSoft, 2),
          P('M -4.8 -35 Q 0 -32.4 4.8 -35', 'none', p.paperWhite, 1.7, CAP),
        );
      }
      if (!bustOnly && year !== undefined && year >= 1965) {
        nodes.push(...lr((s) => P(`M ${7.8 * s} -34.2 Q ${9.2 * s} -27 ${8.4 * s} -19.5`, 'none', p.ochre, 1.65, CAP)));
      }
      break;
    case 'teen_classic':
      if (isFemale) {
        nodes.push(
          P('M -5.4 -35 L -7.8 -29.8 L -4.4 -26.8 L 0 -30.2 L 4.4 -26.8 L 7.8 -29.8 L 5.4 -35 Q 0 -33 -5.4 -35 Z', p.paperWhite, darkInk, 1.2, J),
          P('M -3.8 -29.8 L 0 -27.8 L -3.8 -25.8 Z M 3.8 -29.8 L 0 -27.8 L 3.8 -25.8 Z', p.coral, darkInk, 0.9, J),
          ...(!bustOnly
            ? [L(-12.5, -19.5, 12.5, -19.5, p.paperWhite, 1.1, false, 0.65), ...lr((s) => L(5.6 * s, -19.5, 7.4 * s, -10.5, p.paperWhite, 0.95, false, 0.55))]
            : []),
        );
      } else {
        nodes.push(
          P('M -4.8 -35.2 L -4.8 -32.8 Q 0 -31.8 4.8 -32.8 L 4.8 -35.2', 'none', p.paperWhite, 1.25, CJ),
          L(0, -32.6, 0, -13, p.paperWhite, 1.2),
          ...([-29.5, -24.2, -18.8] as const).map((by) => C(0, by, 1.15, p.ochre, darkInk, 0.6)),
        );
      }
      break;
    case 'teen_blazer':
    case 'office_suit':
      if (!isFemale) {
        nodes.push(
          vCol(4.8, -32.8, -23.8),
          P('M 0 -33.2 L -1.7 -25.8 L 0 -22.2 L 1.7 -25.8 Z', p.coral, darkInk, 1),
          ...lr((s) => P(`M ${5.8 * s} -34.8 L ${8.2 * s} -29 L ${4.2 * s} -25.2`, 'none', p.paperWhite, 0.95, CO(0.32))),
          ...(outfit === 'office_suit' ? [L(5.2, -26.2, 9.2, -26.2, p.paperWhite, 1.4, true, 0.85)] : []),
        );
      } else if (outfit === 'teen_blazer') {
        nodes.push(
          vCol(4.8, -32.8, -24.8),
          P('M -4 -30.2 L 0 -28.2 L -4 -26.2 Z M 4 -30.2 L 0 -28.2 L 4 -26.2 Z', p.coral, darkInk, 0.95, J),
          C(0, -28.2, 1.3, p.coral, darkInk, 0.85),
          ...(!bustOnly
            ? [sk(12.8, 16, -19.5, -10, p.slateSoft), ...lr((s) => L(5.4 * s, -19, 6.8 * s, -10.5, ink, 1, 0.55)), L(-14.6, -13.6, 14.6, -13.6, p.coral, 0.85, false, 0.45)]
            : []),
        );
      } else {
        nodes.push(
          scoopCol(5.4, -25.6, p.paperWhite, darkInk, 1.25),
          C(0, -28.8, 1.65, p.coral, darkInk, 0.9),
          C(-0.5, -29.3, 0.5, p.paperWhite),
          ...lr((s) => P(`M ${6.2 * s} -34.4 L ${8.2 * s} -28.4 L ${4.4 * s} -24.4`, 'none', p.paperWhite, 0.95, CO(0.36))),
          ...(!bustOnly
            ? [L(-12.4, -19.4, 12.4, -19.4, p.ochre, 1.65, true), sk(12.6, 15, -18.8, -9.8, p.slateSoft), L(0, -18, 0, -10.5, darkInk, 0.8, true, 0.22)]
            : []),
        );
      }
      break;
    case 'tech_hoodie':
      if (isFemale) {
        nodes.push(
          P('M -5.2 -35 C -3.6 -31.2 3.6 -31.2 5.2 -35', 'none', p.paperWhite, 1.6, CAP),
          L(0, -32.2, 0, -19.6, p.paperWhite, 1.25, true),
          ...lr((s) => [L(2.4 * s, -32.2, 2.4 * s, -27.2, p.coral, 1.2, true), C(2.4 * s, -26.8, 0.85, p.coral)]),
          R(4.2, -25.2, 4.4, 5.2, p.paperWhite, darkInk, 1, 1),
          ...(!bustOnly ? [sk(12.4, 15.6, -19.2, -9.8, p.slate), ...lr((s) => L(5 * s, -18.6, 6.4 * s, -10.6, p.paperWhite, 0.85, true, 0.32))] : []),
        );
      } else {
        nodes.push(
          P('M -5.4 -35 C -3.8 -31.2 3.8 -31.2 5.4 -35', 'none', p.paperWhite, 1.6, CAP),
          ...lr((s) => [L(2.6 * s, -32.2, 2.6 * s, -26.2, p.paperWhite, 1.3, true), C(2.6 * s, -25.9, 0.85, p.ochre)]),
          R(4.5, -25, 5, 6.5, p.paperWhite, darkInk, 1.1, 1),
          L(5.6, -22.2, 8.4, -22.2, p.coral, 1, true),
          ...(!bustOnly ? [P('M -8.2 -13.2 Q 0 -18.5 8.2 -13.2', 'none', darkInk, 1, CO(0.28))] : []),
        );
      }
      break;
    case 'trader_vest':
      if (isFemale) {
        nodes.push(
          ...lr((s) => P(`M ${5 * s} -34.8 L ${10.2 * s} -32.8 L ${11.6 * s} -19.4 L ${1.6 * s} -19.4 L ${1.6 * s} -26.4 Z`, p.slate, darkInk, 1.15, J)),
          P('M -4.2 -34.2 Q 0 -30.5 4.2 -34.2', 'none', p.coral, 2, CAP),
          P('M 1.4 -32 L 4 -26.2 L 1.2 -26.8 Z', p.coral, darkInk, 0.85, J),
          C(-5.8, -26.2, 1.05, p.ochre),
          ...(!bustOnly
            ? [sk(12.4, 15.2, -19.4, -9.8, p.slateSoft), ...lr((s) => L(4.6 * s, -18.5, 5.4 * s, -10.8, darkInk, 0.8, true, 0.24))]
            : []),
        );
      } else {
        nodes.push(
          vCol(5, -33, -27.2, p.paperWhite, darkInk, 1.3),
          ...(year !== undefined && year < 1975
            ? [L(0, -27.2, 0, -13, ink, 1.2), C(2.5, -22, 1.05, p.ochre), C(2.5, -17, 1.05, p.ochre)]
            : [Y('-6,-21 -2,-23 1,-20 6,-24', p.coral, 1.45, true, true), C(6, -24, 1, p.coral)]),
        );
      }
      break;
    case 'craft_apron':
      if (isFemale) {
        nodes.push(
          P('M -4.6 -35 Q 0 -32.6 4.6 -35', 'none', p.paperWhite, 1.4, CAP),
          ...lr((s) => L(5 * s, -34.4, 5.2 * s, -28.6, darkInk, 1.2)),
          sk(7, bustOnly ? 8.2 : 13.8, -28.6, bustOnly ? -13 : -10, p.paperWhite, darkInk, 1.3),
          L(-8.4, -20.8, 8.4, -20.8, p.sage, 1.85, true),
          C(0, -20.8, 1.5, p.coral, darkInk, 0.8),
          L(-3.8, -16.6, 3.8, -16.6, p.ochre, 1.1, true),
        );
      } else {
        nodes.push(
          R(-7.5, -29, 15, 16, p.sageSoft, ink, 1.35, 2),
          ...lr((s) => L(5.8 * s, -34.4, 5.8 * s, -29, ink, 1.3)),
          L(-4.4, -21, 4.4, -21, ink, 1.1),
          L(2.2, -21, 3.8, -25.2, p.ochre, 1.35, true),
        );
      }
      break;
    case 'senior_cardigan':
      nodes.push(...([-8.8, -6, 6, 8.8] as const).map((kx) => L(kx, -31, kx, -15, darkInk, 0.7, true, 0.16)));
      if (isFemale) {
        nodes.push(
          scoopCol(5.4, '-28.0', p.coralSoft, ink, 1.2),
          ...([-2.2, 0, 2.2] as const).map((px) => C(px, px === 0 ? -30 : -31.2, 0.8, p.paperWhite, darkInk, 0.55)),
          C(0, -24.5, 1.2, p.paperWhite, darkInk, 0.7),
          C(0, -19.5, 1.2, p.paperWhite, darkInk, 0.7),
          ...(!bustOnly ? [sk(13.6, 16.5, -17.5, -7.5, p.sageSoft)] : []),
        );
      } else {
        nodes.push(
          vCol(5, -33, -24.8),
          L(0, -24.8, 0, -12.5, ink, 1.3),
          C(2.6, -21, 1.15, p.ochre, darkInk, 0.65),
          C(2.6, -16, 1.15, p.ochre, darkInk, 0.65),
        );
      }
      break;
    case 'bio_tunic':
      nodes.push(
        P('M -7 -36.5 L 0 -30 L 7 -36.5', 'none', p.sage, 2, CAP),
        ...(isFemale
          ? [
              P('M 0 -30 L -6.8 -20.2 L 10.6 -20.2', 'none', p.sage, 1.45, CJ),
              L(-11.4, -20.2, 11.4, -20.2, p.sage, 2, true),
              C(0, -20.2, 1.85, bioAugmentLevel >= 2 ? p.coral : p.sage, darkInk, 0.75),
              ...(!bustOnly ? [sk(12.2, 15.4, -19.4, -9.8, p.sageSoft, darkInk, 1.35), L(-4.2, -19, -5.8, -10.5, p.paperWhite, 0.9, true, 0.65)] : []),
            ]
          : [
              L(0, -30, 0, -12.2, p.sage, 1.55),
              L(0, -29.5, 0, -13.2, p.paperWhite, 0.7, true, 0.55),
              C(5.5, -24, 3.6, bioAugmentLevel >= 2 ? p.coral : p.sage, 0.22),
              C(5.5, -24, 2.1, bioAugmentLevel >= 2 ? p.coral : p.sage, 0.85),
            ]),
      );
      break;
    case 'athletic_wear':
      nodes.push(
        P('M -5 -35 Q 0 -32.8 5 -35', 'none', p.paperWhite, 1.4, CAP),
        L(0, -33.6, 0, isFemale && !bustOnly ? -19.2 : -12.5, p.paperWhite, 1.75, true),
        P('M -8.6 -30.5 L 8.6 -30.5', undefined, p.paperWhite, 1.5, CAP),
        C(5, -24.5, 1.5, p.paperWhite),
        ...(isFemale && !bustOnly ? [sk(12.2, 15.4, -19.2, -10.2, p.paperWhite, darkInk, 1.4), L(-14.4, -12.4, 14.4, -12.4, p.coral, 1.3, true)] : []),
      );
      break;
    case 'home_lounge':
      nodes.push(
        P(isFemale ? 'M -5.4 -35 Q -2.6 -31.8 0 -33.4 Q 2.6 -31.8 5.4 -35' : 'M -5.2 -35 Q 0 -31.8 5.2 -35', 'none', p.paperWhite, 1.5, CAP),
        L(-11.5, -22, 11.5, -22, p.sage, 2.2),
        ...(isFemale
          ? [C(0, -22, 1.4, p.coral, darkInk, 0.75), ...(!bustOnly ? [L(-13.8, -12.2, 13.8, -12.2, p.coralSoft, 1.9, true), L(-14.4, -10.4, 14.4, -10.4, p.paperWhite, 1.1, true, 0.8)] : [])]
          : [L(-12, -16.5, 12, -16.5, p.coralSoft, 1.8)]),
      );
      break;
    case 'date_smart':
      if (isFemale) {
        nodes.push(
          scoopCol(5.4, -28),
          C(0, -28.2, 1.5, p.ochre, darkInk, 0.85),
          ...(!bustOnly ? [sk(12.6, 16, -19.5, -9.8, p.ochreSoft), L(-12.6, -19.5, 12.6, -19.5, p.coral, 1.4, true)] : []),
        );
      } else {
        nodes.push(
          vCol(5, -32.8, -25.2),
          P('M 4.5 -27.5 L 9.5 -27.5 L 8.5 -25 L 5.5 -25 Z', p.coral, darkInk, 0.85),
          C(0, -20, 1.15, p.ochre, darkInk, 0.65),
        );
      }
      break;
  }

  return nodes;
}
