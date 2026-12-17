import type { AvatarGenderId, AvatarHairId, DioramaAgeStage } from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgEll as E,
  svgLine as L,
  svgPath as P,
  svgCO as CO,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';

const SW = 1.75;

const HAIR_FRONT_PATH: Readonly<Record<AvatarHairId, string>> = {
  // Male 11 exclusive styles: crisp crown, exposed ears, distinct temple tapers & angular bangs
  short: 'M -19.6 -57.2 C -20.4 -67.5 -16.8 -76 -8.5 -78 L -4.5 -81.2 L 1.2 -78.6 L 7.6 -80.8 C 16.5 -77 20.4 -68 19.6 -57.2 L 18.0 -55.2 L 16.2 -59.5 C 12.2 -63.2 8.2 -65.5 4.8 -60.8 C 1.8 -66.0 -3.2 -65.8 -6.2 -60.5 C -10.2 -64.8 -14.2 -63 -16.2 -59.5 L -18.0 -55.2 Z',
  dandy: 'M -20.5 -52.5 C -21.5 -73 -11 -78.5 0 -78.5 C 11 -78.5 21.5 -73 20.5 -52.5 L 18.2 -53.2 L 17.2 -58.4 C 15.2 -60.6 12.6 -61.2 9.4 -60.8 L 4.2 -62.2 L 1.5 -60.2 L -10.8 -60.8 C -13.6 -60.8 -15.6 -60 -17.2 -58.4 L -18.2 -53.2 Z',
  parted: 'M -20.0 -56.2 C -21.4 -73.2 -11 -79.5 1.8 -78.6 C 13 -77.5 21.2 -71.5 20.0 -55.8 L 18.2 -54.0 L 16.6 -59.2 C 13.5 -63.2 9.8 -66.5 5.2 -68.2 C 2.2 -60.8 -5.8 -57.4 -13.2 -59.6 C -15.6 -60.0 -17.0 -59.0 -18.2 -54.2 Z',
  comma: 'M -20.5 -55.5 C -21.5 -73.5 -11 -79.2 1.5 -78.8 C 13 -78.2 21.5 -72 20.5 -56 L 18.4 -53.5 L 16.8 -59.5 C 14.2 -64 11 -67 6.5 -67.8 C 2.5 -66.2 -0.8 -63.2 0.2 -59.2 C 0.8 -57.6 -1.6 -57.4 -4.2 -60.2 C -9.2 -62 -15 -61.5 -17.2 -58.2 L -18.5 -53.5 Z',
  pomade: 'M -19.6 -57.5 C -21 -68 -17.8 -80.5 -6 -83.2 C 6.2 -85.2 18.5 -78.5 20.4 -64.5 C 20.8 -60 20.2 -56.5 19.2 -55 L 17.6 -58.5 C 15.2 -64.2 10.6 -68.2 2.5 -69 C -6.2 -69.8 -14 -67.2 -18.2 -60.5 Z',
  two_block: 'M -21.6 -63.0 C -22.2 -75.0 -11.5 -80.2 0 -80.2 C 11.5 -80.2 22.2 -75.0 21.6 -63.0 L 18.8 -61.2 C 15.2 -64.2 11.2 -61.5 6.8 -64.2 C 2.0 -60.2 -3.2 -60.4 -7.2 -64.0 C -11.4 -61.4 -15.4 -64.0 -18.8 -61.2 Z',
  wolf: 'M -20.2 -55.5 C -21.2 -67.5 -17.2 -76 -9 -78 L -5 -80.8 L 0.5 -78.6 L 6.5 -80.4 C 15.8 -77 21.2 -68 20.2 -55.5 L 18.2 -53 L 16.5 -58.5 C 14 -62 11.5 -63.8 8.5 -60 C 5 -64.8 1.5 -59.8 -1.5 -64.2 C -5.5 -59.5 -9.5 -64 -13 -60 C -15.5 -62.5 -17.2 -58.5 -18.2 -53 Z',
  buzz: 'M -19.0 -59.5 C -19.2 -70.5 -11 -74.8 0 -74.8 C 11 -74.8 19.2 -70.5 19.0 -59.5 L 17.4 -60.8 C 15.5 -64.2 13.5 -66.2 10.5 -66.2 L -10.5 -66.2 C -13.5 -66.2 -15.5 -64.2 -17.4 -60.8 Z',
  slick_back: 'M -19.0 -58.8 C -20.2 -69.5 -16.6 -79.2 -4.2 -81.8 C 7.5 -83.2 18.2 -77.2 19.4 -63.2 L 18.2 -58.0 L 16.6 -62.2 C 13.8 -67.8 8.0 -71.0 0 -70.8 C -8.0 -71.0 -13.8 -67.8 -16.6 -62.2 L -18.2 -58.0 Z',
  ivy_league: 'M -18.8 -60.8 C -19.4 -71.8 -13.5 -77.6 -4.4 -78.8 L -1.2 -82.8 L 3.8 -79.4 L 8.2 -81.8 C 15.8 -77.5 19.6 -70.8 18.8 -60.8 L 16.8 -62.0 C 14.2 -66.6 10.0 -67.6 4.8 -66.2 L 1.2 -68.8 L -3.2 -66.0 C -9.6 -67.2 -14.2 -66.4 -16.8 -62.0 Z',
  mullet: 'M -20.0 -56.0 C -21.0 -68.0 -16.5 -76.5 -7.5 -78.6 L -2.0 -80.8 L 5.5 -79.2 C 15.5 -76.5 21.0 -68.0 20.0 -56.0 L 18.0 -54.0 L 16.2 -59.6 C 12.2 -63.4 7.5 -62.0 3.5 -65.4 C -1.0 -61.2 -6.0 -64.6 -10.5 -61.6 C -14.2 -63.6 -16.2 -59.6 -18.0 -54.0 Z',
  // Shared style (male/female diverged cleanly in buildHairBackNodes & buildHairFrontNodes)
  curly: 'M -20.5 -56 C -22 -66 -16 -74 -9 -74 C -5 -80 5 -80 9 -74 C 16 -74 22 -66 20.5 -56 C 16 -61 11 -63 7 -60 C 3 -64 -3 -64 -7 -60 C -11 -63 -16 -61 -20.5 -56 Z',
  // Female 12 exclusive styles: soft rounded crown + feminine parting & cheek/shoulder framing
  bob: 'M -21.4 -55 C -21.8 -74 -11.2 -78.6 0 -78.6 C 11.2 -78.6 21.8 -74 21.4 -55 C 17.2 -61.5 11.5 -63.5 2.5 -63.2 C 0.5 -61.2 -0.5 -61.2 -2.5 -63.2 C -11.5 -63.5 -17.2 -61.5 -21.4 -55 Z',
  long: 'M -21.4 -54 C -21.8 -74 -11.2 -78.6 0 -78.6 C 11.2 -78.6 21.8 -74 21.4 -54 C 17.4 -60.8 11.5 -64.2 3.2 -65.5 C 0.6 -60.8 -0.6 -60.8 -3.2 -65.5 C -11.5 -64.2 -17.4 -60.8 -21.4 -54 Z',
  wavy_long: 'M -21.4 -53 C -22 -74 -11.2 -78.8 0 -78.8 C 11.2 -78.8 22 -74 21.4 -53 C 17.2 -58.8 11.8 -63 3.5 -65.5 C 0.8 -62 -0.8 -62 -3.5 -65.5 C -11.8 -63 -17.2 -58.8 -21.4 -53 Z',
  ponytail: 'M -20.8 -55.5 C -21.4 -74 -11 -78.4 0 -78.4 C 11 -78.4 21.4 -74 20.8 -55.5 C 16.5 -62.2 10.2 -65.2 2.2 -64.8 C -0.4 -62.5 -1.6 -62.5 -4.2 -64.8 C -11.2 -65.2 -16.5 -62.2 -20.8 -55.5 Z',
  half_up: 'M -21.2 -54.5 C -21.6 -74 -11.2 -78.6 0 -78.6 C 11.2 -78.6 21.6 -74 21.2 -54.5 C 16.8 -61.2 11 -64.2 3.6 -64.2 C 0.8 -61.2 -0.8 -61.2 -3.6 -64.2 C -11 -64.2 -16.8 -61.2 -21.2 -54.5 Z',
  bun: 'M -20.6 -55.5 C -21.2 -73.8 -11 -78 0 -78 C 11 -78 21.2 -73.8 20.6 -55.5 C 16.2 -62.4 9.8 -65.5 2 -65.2 C 0 -63 -0 -63 -2 -65.2 C -9.8 -65.5 -16.2 -62.4 -20.6 -55.5 Z',
  twin_tails: 'M -21.0 -55 C -21.4 -74 -11 -78.4 0 -78.4 C 11 -78.4 21.4 -74 21.0 -55 C 16.8 -61.8 10.8 -63.4 0 -63.2 C -10.8 -63.4 -16.8 -61.8 -21.0 -55 Z',
  braid: 'M -21.0 -55 C -21.4 -74 -11 -78.4 0 -78.4 C 11 -78.4 21.4 -74 21.0 -55 C 16.8 -61.2 10.6 -64.4 3.2 -64.8 C -2.8 -61.2 -10 -61 -16 -59 C -18.2 -58.4 -19.8 -57.2 -21.0 -55 Z',
  pixie: 'M -21.0 -53.5 C -21.8 -73.5 -11 -78.4 0 -78.4 C 11 -78.4 21.8 -73.5 20.8 -55.5 C 17.2 -61.5 13 -65 6.8 -65.8 C 1.8 -60.5 -6.2 -59.2 -14.2 -60.2 C -17.2 -60 -19.2 -57 -21.0 -53.5 Z',
  layered_c: 'M -21.2 -54.8 C -21.8 -74 -11.2 -78.6 0 -78.6 C 11.2 -78.6 21.8 -74 21.2 -54.8 C 17.6 -60.5 12.8 -63.4 7.4 -64.0 C 4.2 -61.0 1.6 -62.6 0 -64.8 C -1.6 -62.6 -4.2 -61.0 -7.4 -64.0 C -12.8 -63.4 -17.6 -60.5 -21.2 -54.8 Z',
  hime_cut: 'M -21.4 -54.5 C -21.8 -74 -11.2 -78.6 0 -78.6 C 11.2 -78.6 21.8 -74 21.4 -54.5 L 18.2 -54.5 L 16.8 -61.8 L -16.8 -61.8 L -18.2 -54.5 Z',
  low_chignon: 'M -20.8 -55.2 C -21.4 -73.8 -11 -78.2 0 -78.2 C 11 -78.2 21.4 -73.8 20.8 -55.2 C 16.8 -61.8 10.4 -64.8 1.6 -65.4 C 0 -63.6 0 -63.6 -1.6 -65.4 C -10.4 -64.8 -16.8 -61.8 -20.8 -55.2 Z',
};

function buildRibbonBow(cx: number, cy: number, scale: number, p: DioramaPalette, stroke: string): SvgNode[] {
  const s = scale;
  const r = (n: number) => Number((n * s).toFixed(1));
  return [
    ...([-1, 1] as const).map((dir) =>
      P(
        `M ${(cx + r(1.2) * dir).toFixed(1)} ${(cy - r(0.5)).toFixed(1)} C ${(cx + r(7.5) * dir).toFixed(1)} ${(cy - r(5.5)).toFixed(1)} ${(cx + r(9.5) * dir).toFixed(1)} ${(cy + r(3.5)).toFixed(1)} ${(cx + r(1.4) * dir).toFixed(1)} ${(cy + r(1.5)).toFixed(1)} Z`,
        p.coral,
        stroke,
        1.25,
        J,
      ),
    ),
    C(cx, cy, Number((2.2 * s).toFixed(1)), p.coralSoft, stroke, 1.15),
  ];
}

export function buildHairBackNodes(
  hair: AvatarHairId,
  hairFill: string,
  stroke: string,
  p: DioramaPalette,
  ageStage: DioramaAgeStage,
  gender: AvatarGenderId = 'male',
): SvgNode[] {
  const isBaby = ageStage === 'baby';
  const hp = (d: string) => P(d, hairFill, stroke, SW, J);
  const backShade = (yBot: number, w = 15) =>
    E(0, yBot, w, 6.2, p.faceInk, 0.16);
  switch (hair) {
    case 'dandy':
      return [
        hp('M -19.2 -58 C -20.5 -52 -19.5 -47 -16 -45.5 L 16 -45.5 C 19.5 -47 20.5 -52 19.2 -58 Z'),
        backShade(-47, 13),
      ];
    case 'wolf':
      return [
        hp(
          isBaby
            ? 'M -15.4 -54 C -15.8 -48 -15.6 -43 -17.2 -39.2 L -13.6 -40.2 L -10.8 -37.8 L -7.4 -39.8 L 7.4 -39.8 L 10.8 -37.8 L 13.6 -40.2 L 17.2 -39.2 C 15.6 -43 15.8 -48 15.4 -54 Z'
            : 'M -14.8 -52 C -15.2 -47 -15.0 -41.5 -17.0 -36.2 L -13.4 -37.8 L -10.8 -34.6 L -7.2 -37.0 L -3.6 -35.4 L 0 -37.0 L 3.6 -35.4 L 7.2 -37.0 L 10.8 -34.6 L 13.4 -37.8 L 17.0 -36.2 C 15.0 -41.5 15.2 -47 14.8 -52 Z',
        ),
        backShade(isBaby ? -40.5 : -38, 12),
      ];
    case 'long':
      return [
        hp(
          isBaby
            ? 'M -20 -58 C -24 -44 -22 -30 -16 -24 L 16 -24 C 22 -30 24 -44 20 -58 C 16 -76 -16 -76 -20 -58 Z'
            : 'M -21 -58 C -23.8 -42 -23.2 -22 -17.5 -14 L 17.5 -14 C 23.2 -22 23.8 -42 21 -58 C 16 -77 -16 -77 -21 -58 Z',
        ),
        ...(!isBaby
          ? [
              P('M -19.8 -36 C -21.2 -27 -20.5 -19 -17.8 -14.8', 'none', p.paperWhite, 1.0, CO(0.18)),
              P('M 19.8 -36 C 21.2 -27 20.5 -19 17.8 -14.8', 'none', p.paperWhite, 1.0, CO(0.18)),
            ]
          : []),
        E(0, isBaby ? -30 : -24, 17, isBaby ? 8 : 11, p.faceInk, 0.16),
      ];
    case 'wavy_long':
      return [
        hp(
          isBaby
            ? 'M -20.5 -58 C -25.5 -51 -22 -44 -25.5 -37 C -27 -30 -22.5 -25 -17 -22 C -11 -24 -6 -22 0 -23 C 6 -22 11 -24 17 -22 C 22.5 -25 27 -30 25.5 -37 C 22 -44 25.5 -51 20.5 -58 C 16 -76 -16 -76 -20.5 -58 Z'
            : 'M -21 -58 C -24.6 -50 -21.8 -42 -24.4 -34 C -26.2 -26 -22.8 -18 -17.6 -12.5 C -12 -15.5 -6 -12.5 0 -13.5 C 6 -12.5 12 -15.5 17.6 -12.5 C 22.8 -18 26.2 -26 24.4 -34 C 21.8 -42 24.6 -50 21 -58 C 16 -77 -16 -77 -21 -58 Z',
        ),
        ...(!isBaby
          ? [
              P('M -21.5 -34 Q -19.5 -27 -21.2 -20', 'none', p.paperWhite, 1.0, CO(0.2)),
              P('M 21.5 -34 Q 19.5 -27 21.2 -20', 'none', p.paperWhite, 1.0, CO(0.2)),
            ]
          : []),
        E(0, isBaby ? -29 : -23, 18, isBaby ? 7.5 : 10.5, p.faceInk, 0.16),
      ];
    case 'bob':
      return [
        hp('M -22 -57 C -25.2 -46 -24.6 -33 -16.8 -30.5 L 16.8 -30.5 C 24.6 -33 25.2 -46 22 -57 C 18 -77 -18 -77 -22 -57 Z'),
        backShade(-35, 17),
      ];
    case 'curly':
      if (gender === 'female') {
        return [
          hp('M -21.5 -56 C -25.0 -50 -24.8 -39 -22.2 -33.5 C -23.4 -28 -17.5 -26.5 -12.5 -29.2 C -8.5 -27 -4 -28.5 0 -27.8 C 4 -28.5 8.5 -27 12.5 -29.2 C 17.5 -26.5 23.4 -28 22.2 -33.5 C 24.8 -39 25.0 -50 21.5 -56 C 23.2 -67 15.5 -78 4 -76 C -3 -81 -15 -78 -18.5 -69 C -23.2 -66 -24 -60 -21.5 -56 Z'),
          backShade(-34, 17),
        ];
      }
      // Male curly perm: compact fluffy crown curls above exposed ears, clean short nape
      return [
        hp('M -20.8 -57.5 C -23.2 -64 -20.5 -74.5 -12.5 -75.5 C -6.5 -81.5 6.5 -81.5 12.5 -75.5 C 20.5 -74.5 23.2 -64 20.8 -57.5 C 19.5 -51.5 16.5 -48.5 12 -48.5 L -12 -48.5 C -16.5 -48.5 -19.5 -51.5 -20.8 -57.5 Z'),
      ];
    case 'ponytail':
      return [
        // Single cohesive sweeping high ponytail: clears celebrate sparkle (x>25.6 at y=-62.5), workout dumbbell (y<-50.2), and 4P crowd (x<=32)
        hp('M 12 -73 C 19.5 -86.5 32.0 -82.0 31.2 -67.5 C 30.8 -62.2 28.8 -57.2 26.2 -54.8 C 26.2 -60.5 26.8 -65.5 23.2 -70.2 C 20.2 -73.0 16.2 -72.8 12 -69.5 Z'),
        P('M 18.2 -79.4 Q 26.2 -80.5 29.0 -71.5', 'none', p.paperWhite, 1.25, CO(0.28)),
        P('M 23.5 -76.5 Q 28.2 -71.5 27.6 -61.5', 'none', stroke, 0.95, CO(0.26)),
      ];
    case 'half_up':
      return [
        hp(
          isBaby
            ? 'M -20 -57 C -23.5 -44 -22.5 -30 -16 -24 L 16 -24 C 22.5 -30 23.5 -44 20 -57 C 16 -75 -16 -75 -20 -57 Z'
            : 'M -20.5 -57 C -24.5 -43 -24 -25 -17 -15.5 L 17 -15.5 C 24 -25 24.5 -43 20.5 -57 C 16 -76 -16 -76 -20.5 -57 Z',
        ),
        E(0, isBaby ? -30 : -24, 17, isBaby ? 7.5 : 10, p.faceInk, 0.16),
        ...([-1, 1] as const).map((s) => P(`M ${1.5 * s} -79.2 C ${10.5 * s} -87.5 ${15.8 * s} -78.0 ${3.4 * s} -75.5 Z`, p.coral, stroke, 1.4, J)),
        ...([-1, 1] as const).map((s) => P(`M ${2.2 * s} -77.2 L ${7.8 * s} -71.5`, 'none', p.coral, 2.0, CAP)),
        C(0, -78.8, 2.7, p.coralSoft, stroke, 1.3),
      ];
    case 'bun':
      return [
        E(0, -79.8, 10.8, 8.0, hairFill, stroke, SW),
        P('M -5.8 -83.4 Q 0 -86.0 5.8 -83.2', 'none', p.paperWhite, 1.25, CO(0.28)),
        P('M -5.5 -78.8 Q 0 -81.2 5.5 -78.8', 'none', stroke, 1.0, CO(0.32)),
        P('M -9.2 -74.2 Q 0 -70.6 9.2 -74.2', 'none', p.coral, 3.0, CAP),
        ...buildRibbonBow(7.8, -74.8, 0.56, p, stroke),
      ];
    case 'twin_tails':
      return [
        ...([-1, 1] as const).map((s) =>
          hp(
            isBaby
              ? `M ${17.5 * s} -62 C ${23.2 * s} -60.5 ${24.6 * s} -48 ${22.4 * s} -36.5 C ${19.6 * s} -34.2 ${17.4 * s} -37.8 ${18.4 * s} -43.5 C ${19 * s} -49.5 ${18.2 * s} -55.2 ${15 * s} -58.5 Z`
              : `M ${17.5 * s} -62 C ${24.0 * s} -60.5 ${25.2 * s} -45.5 ${23.5 * s} -29.0 C ${20.2 * s} -26.5 ${17.2 * s} -30.5 ${18.2 * s} -38.5 C ${19.0 * s} -46.5 ${18.2 * s} -54.5 ${15 * s} -58.5 Z`,
          ),
        ),
      ];
    case 'braid': {
      const links: ReadonlyArray<[number, number, number, number]> = isBaby
        ? [
            [-16.4, -42.8, 3.2, 3.5],
            [-16.8, -36.6, 2.9, 3.3],
            [-17.1, -30.8, 2.6, 3.0],
          ]
        : [
            [-16.4, -42.8, 3.3, 3.6],
            [-16.8, -36.4, 3.2, 3.5],
            [-17.2, -30.0, 3.0, 3.3],
            [-17.5, -24.0, 2.7, 3.0],
          ];
      const tipY = isBaby ? -27.0 : -20.2;
      return [
        hp('M -20.2 -57 C -21.8 -48.5 -19.2 -41 -13.5 -40.5 L 13.5 -40.5 C 19.2 -41 21.8 -48.5 20.2 -57 C 16 -76 -16 -76 -20.2 -57 Z'),
        ...links.map(([cx, cy, rx, ry]) => E(cx, cy, rx, ry, hairFill, stroke, 1.55)),
        ...links.map(([cx, cy]) => L(cx - 1.4, cy - 0.8, cx + 1.4, cy + 0.8, p.paperWhite, 0.8, true, 0.22)),
        P(`M -20.0 ${tipY} L -17.5 ${tipY + 5.8} L -15.0 ${tipY} Z`, hairFill, stroke, 1.35, J),
        ...buildRibbonBow(-17.5, tipY - 0.6, 0.54, p, stroke),
      ];
    }
    case 'mullet':
      return [
        hp(
          isBaby
            ? 'M -13.4 -51 C -13.6 -45 -13.8 -40 -15.8 -36.2 L -12.2 -37.4 L -9.6 -34.8 L -6.0 -36.8 L 6.0 -36.8 L 9.6 -34.8 L 12.2 -37.4 L 15.8 -36.2 C 13.8 -40 13.6 -45 13.4 -51 Z'
            : 'M -13.0 -50 C -13.2 -44 -13.8 -38 -16.4 -32.6 L -12.4 -34.6 L -9.6 -31.2 L -6.2 -33.8 L -2.8 -31.6 L 0 -33.6 L 2.8 -31.6 L 6.2 -33.8 L 9.6 -31.2 L 12.4 -34.6 L 16.4 -32.6 C 13.8 -38 13.2 -44 13.0 -50 Z',
        ),
        backShade(isBaby ? -38 : -35.5, 11.5),
      ];
    case 'layered_c':
      return [
        hp(
          isBaby
            ? 'M -21 -57 C -24.2 -46 -24.5 -34 -18.5 -29.2 L 18.5 -29.2 C 24.5 -34 24.2 -46 21 -57 C 17.5 -76 -17.5 -76 -21 -57 Z'
            : 'M -21.5 -57 C -24.8 -45.5 -25.8 -31.5 -19.4 -24.8 C -15.0 -22.5 -10.4 -24.8 -7.4 -27.5 L 7.4 -27.5 C 10.4 -24.8 15.0 -22.5 19.4 -24.8 C 25.8 -31.5 24.8 -45.5 21.5 -57 C 17.5 -77 -17.5 -77 -21.5 -57 Z',
        ),
        backShade(isBaby ? -33 : -31, 17),
      ];
    case 'hime_cut':
      return [
        hp(
          isBaby
            ? 'M -20.5 -58 C -23.5 -44 -22.5 -29 -17 -23 L 17 -23 C 22.5 -29 23.5 -44 20.5 -58 C 16 -76 -16 -76 -20.5 -58 Z'
            : 'M -21.0 -58 C -23.6 -42 -23.4 -21 -18.0 -13.5 L 18.0 -13.5 C 23.4 -21 23.6 -42 21.0 -58 C 16 -77 -16 -77 -21.0 -58 Z',
        ),
        E(0, isBaby ? -29 : -23.5, 17, isBaby ? 7.5 : 10.5, p.faceInk, 0.16),
      ];
    case 'low_chignon':
      return [
        hp('M -20.0 -57 C -21.5 -49 -19.2 -42 -14.2 -40.8 L 14.2 -40.8 C 19.2 -42 21.5 -49 20.0 -57 C 16 -76 -16 -76 -20.0 -57 Z'),
        E(0, -40.2, 13.8, 7.6, hairFill, stroke, SW),
        L(-18.0, -40.2, 18.0, -40.2, p.ochre, 2.2, true),
        C(18.8, -40.2, 2.55, p.coral, stroke, 1.1),
        C(-18.2, -40.2, 1.65, p.ochre, stroke, 0.9),
      ];
    case 'pixie':
      return [
        hp('M -20.4 -56 C -22.0 -48.5 -20.0 -41.5 -14.5 -40.5 L 14.5 -40.5 C 20.0 -41.5 22.0 -48.5 20.4 -56 Z'),
        backShade(-43, 14),
      ];
    default:
      return [];
  }
}

export function buildHairFrontNodes(
  hair: AvatarHairId,
  hairFill: string,
  stroke: string,
  p: DioramaPalette,
  ageStage: DioramaAgeStage,
  gender: AvatarGenderId = 'male',
): SvgNode[] {
  const nodes: SvgNode[] = [];
  const isBaby = ageStage === 'baby';
  const sideLock = (d: string) => P(d, hairFill, stroke, 1.55, J);

  if (hair === 'two_block' || hair === 'ivy_league') {
    const sideAttr = { fillOpacity: hair === 'ivy_league' ? 0.28 : 0.34, strokeOpacity: 0.52, strokeLinejoin: 'round' } as const;
    nodes.push(
      ...([-1, 1] as const).map((s) =>
        P(`M ${19.6 * s} -63 L ${19.8 * s} -55.2 C ${18.2 * s} -56.4 ${17.0 * s} -58.5 ${16.6 * s} -62 Z`, hairFill, stroke, 1.1, sideAttr),
      ),
    );
  }

  // Front cheek-framing & shoulder-draping side locks make female hairstyles immediately readable at any zoom
  if (!isBaby) {
    if (hair === 'bob') {
      nodes.push(
        ...([-1, 1] as const).map((s) =>
          sideLock(`M ${20.8 * s} -57.5 C ${23.2 * s} -48 ${22.4 * s} -38.5 ${16.8 * s} -34.2 C ${16.4 * s} -38.5 ${17.5 * s} -45.5 ${17.4 * s} -54.5 Z`),
        ),
      );
    } else if (hair === 'layered_c') {
      nodes.push(
        ...([-1, 1] as const).map((s) =>
          sideLock(`M ${20.8 * s} -56.8 C ${23.8 * s} -46.5 ${23.2 * s} -33.5 ${15.6 * s} -27.8 C ${15.4 * s} -31.8 ${18.4 * s} -36.5 ${17.6 * s} -44.2 C ${17.4 * s} -48.5 ${17.6 * s} -52.5 ${17.6 * s} -54.2 Z`),
        ),
      );
    } else if (hair === 'hime_cut') {
      nodes.push(
        ...([-1, 1] as const).map((s) =>
          sideLock(`M ${21.0 * s} -56.2 L ${21.4 * s} -40.2 L ${16.4 * s} -40.2 L ${17.2 * s} -54.8 Z`),
        ),
      );
    } else if (hair === 'long') {
      nodes.push(
        ...([-1, 1] as const).map((s) =>
          sideLock(`M ${20.8 * s} -56.5 C ${23.0 * s} -44 ${22.5 * s} -30 ${19.2 * s} -20.5 C ${17.0 * s} -26.5 ${17.4 * s} -39 ${17.5 * s} -53.5 Z`),
        ),
      );
    } else if (hair === 'wavy_long') {
      nodes.push(
        ...([-1, 1] as const).map((s) =>
          sideLock(`M ${20.8 * s} -56 C ${23.4 * s} -47 ${20.4 * s} -39 ${22.6 * s} -31 C ${23.6 * s} -25 ${20.8 * s} -20 ${18.0 * s} -19 C ${18.6 * s} -24.5 ${16.8 * s} -32.5 ${18.2 * s} -40 C ${16.6 * s} -45.5 ${17.5 * s} -50.5 ${17.5 * s} -53.5 Z`),
        ),
      );
    } else if (hair === 'half_up') {
      nodes.push(
        ...([-1, 1] as const).map((s) =>
          sideLock(`M ${20.6 * s} -56.5 C ${22.5 * s} -46 ${21.5 * s} -35 ${18.2 * s} -27.5 C ${16.8 * s} -33.5 ${17.5 * s} -44 ${17.6 * s} -53.5 Z`),
        ),
      );
    } else if (hair === 'curly' && gender === 'female') {
      nodes.push(
        ...([-1, 1] as const).map((s) =>
          sideLock(`M ${20.5 * s} -57 C ${23.6 * s} -51.5 ${21.4 * s} -45.5 ${23.0 * s} -40 C ${22.5 * s} -34.5 ${18.4 * s} -33 ${16.6 * s} -35.8 C ${18.0 * s} -40.5 ${16.8 * s} -46.5 ${17.6 * s} -54 Z`),
        ),
      );
    } else if (hair === 'ponytail' || hair === 'bun' || hair === 'twin_tails' || hair === 'low_chignon') {
      nodes.push(
        ...([-1, 1] as const).map((s) =>
          sideLock(`M ${20.4 * s} -57 C ${21.2 * s} -50.5 ${20.2 * s} -44.5 ${17.2 * s} -41.5 C ${17.6 * s} -46 ${18.0 * s} -50.5 ${17.8 * s} -55 Z`),
        ),
      );
    } else if (hair === 'braid') {
      nodes.push(
        sideLock('M -20.5 -57 C -21.8 -50.5 -20.5 -44 -17.5 -41.5 C -17.8 -46 -18.0 -50.5 -17.6 -55 Z'),
        sideLock('M 20.5 -57 C 21.8 -49.5 20.6 -41.5 17.4 -37.2 C 17.6 -42.5 18.0 -49 17.6 -54.8 Z'),
      );
    } else if (hair === 'pixie') {
      nodes.push(
        sideLock('M -20.6 -55.5 C -22.2 -48.5 -20.2 -42.2 -16.8 -40.8 C -17.4 -45.5 -17.6 -50 -17.4 -54.5 Z'),
        sideLock('M 20.4 -56.5 C 21.6 -50.5 20.2 -45 17.2 -42.8 C 17.6 -47 17.8 -51 17.6 -55 Z'),
      );
    }
  }

  nodes.push(P(HAIR_FRONT_PATH[hair], hairFill, stroke, SW, J));

  // Soft hand-drawn crown sheen across all 18 hairstyles for rounded volume
  if (hair === 'pomade' || hair === 'slick_back') {
    nodes.push(
      P('M -9 -76.5 C -1 -78.8 7.5 -76.5 13 -71', 'none', p.paperWhite, 1.45, CO(0.36)),
      P('M -12.5 -70.8 Q -5 -73.8 3 -72.5', 'none', p.paperWhite, 1.0, CO(0.22)),
    );
    if (hair === 'slick_back') {
      nodes.push(
        P('M -7.5 -73.8 Q 0 -76.4 7.5 -73.8', 'none', stroke, 1.0, CO(0.35)),
        P('M -11.0 -69.2 Q 0 -73.4 11.0 -69.2', 'none', stroke, 0.9, CO(0.28)),
      );
    }
  } else if (hair === 'buzz') {
    nodes.push(P('M -10 -69.5 Q -2 -72.8 6 -71.0', 'none', p.paperWhite, 1.2, CO(0.22)));
  } else if (hair === 'curly') {
    nodes.push(
      P('M -12 -70.5 Q -7 -74.2 -2 -72.5', 'none', p.paperWhite, 1.25, CO(0.24)),
      P('M 3 -74.2 Q 8 -75.0 12 -71.0', 'none', p.paperWhite, 1.1, CO(0.2)),
    );
  } else {
    nodes.push(
      P('M -12.2 -71.2 Q -4.2 -75.8 5.2 -73.8', 'none', p.paperWhite, 1.35, CO(0.26)),
      P('M 8.6 -72.4 Q 11.8 -70.8 13.8 -68.4', 'none', p.paperWhite, 1.05, CO(0.2)),
    );
  }

  if (hair === 'dandy') {
    nodes.push(...([-1, 1] as const).map((s) => L(6.5 * s, -64.5, 7 * s, -60.5, stroke, 1.15, true, 0.45)));
  } else if (hair === 'parted') {
    nodes.push(P('M 4.2 -76.2 C 5.0 -71.5 5.2 -69.0 5.2 -67.5', 'none', stroke, 1.35, CAP));
  } else if (hair === 'comma') {
    nodes.push(P('M 6.2 -76.5 C 7 -72 6.8 -69.5 6.5 -67.8', 'none', stroke, 1.35, CAP));
  } else if (hair === 'pixie') {
    // Refined left-temple barrette accent keeps female short cut clearly distinct from male short/dandy
    nodes.push(
      P('M -19.5 -54.5 C -20.5 -49.5 -18.5 -45.5 -15.5 -44.5', 'none', stroke, 1.5, CAP),
      P('M -15.8 -65.2 L -9.6 -63.4', 'none', p.coral, 2.4, CAP),
      C(-14.8, -64.9, 1.1, p.paperWhite),
    );
  } else if (hair === 'ponytail') {
    nodes.push(...buildRibbonBow(15.2, -73.6, 0.85, p, stroke));
  } else if (hair === 'twin_tails') {
    nodes.push(...([-1, 1] as const).flatMap((s) => buildRibbonBow(19.2 * s, -61.2, 0.56, p, stroke)));
  } else if (hair === 'long' || hair === 'wavy_long' || hair === 'half_up' || hair === 'low_chignon' || hair === 'layered_c') {
    // Subtle center-part hairline cue
    nodes.push(P('M 0 -75.2 L 0 -66.5', 'none', stroke, 1.05, CO(0.45)));
  }

  if (ageStage === 'baby' && hair !== 'bun' && hair !== 'half_up') {
    nodes.push(P('M -1 -78 C -4 -84 4 -85 3 -78', 'none', stroke, 1.5, CAP));
  }
  return nodes;
}

