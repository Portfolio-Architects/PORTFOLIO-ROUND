import {
  SVG_CAP as CAP,
  SVG_CAP_JOIN as CJ,
  SVG_JOIN as J,
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgPoly as Y,
  svgRect as R,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import type { DioramaBubbleIcon, DioramaCharacterPose } from './types.js';

export interface CharacterPoseHooks {
  buildArms: (
    pose: DioramaCharacterPose,
    torsoFill: string,
    torsoStroke: string,
    p: DioramaPalette,
    sw: number,
    greetSide?: 'left' | 'right',
    year?: number,
  ) => SvgNode[];
  buildBubble: (icon: DioramaBubbleIcon, p: DioramaPalette, year?: number) => SvgNode[];
}

export function buildArmPoseNodes(
  pose: DioramaCharacterPose,
  torsoFill: string,
  torsoStroke: string,
  p: DioramaPalette,
  sw: number,
  greetSide: 'left' | 'right' = 'right',
  year?: number,
): SvgNode[] {
  const ink = p.ink;
  const darkInk = p.faceInk;
  const arm = (d: string) => P(d, torsoFill, torsoStroke, sw, CJ);
  const standArm = (s: -1 | 1) =>
    arm(`M ${11.4 * s} -32.8 C ${17.8 * s} -30.0 ${18.8 * s} -20.8 ${14.5 * s} -17.5 C ${12.2 * s} -16 ${10.4 * s} -19 ${10.8 * s} -23`);
  // Pre-1975 eras never hold a modern stock-chart tablet pad; fall back to ledger/brush desk work
  const effectivePose: DioramaCharacterPose =
    pose === 'chart_check' && year !== undefined && year < 1975 ? 'desk_work' : pose;

  switch (effectivePose) {
    case 'desk_work':
      return [
        G({ 'data-il-pose-motion': 'desk_work' }, [
          arm('M -11.4 -32.8 C -19.6 -30.8 -25 -26 -24 -22 C -22.5 -19 -17 -20 -12 -24'),
          C(-24.5, -22.5, 2.6, p.skin, darkInk, 1.25),
          L(-26, -25.5, -21, -20.5, p.coral, 1.5, true),
          C(-26.3, -25.8, 0.85, p.ochre),
        ]),
        arm('M 11.4 -32.8 C 18.6 -30.8 21 -23.5 17.5 -20 C 15.2 -18.5 12.6 -21 12.8 -24.5'),
        C(17.8, -20.2, 2.4, p.skin, darkInk, 1.2),
      ];
    case 'chart_check':
      return [
        G({ 'data-il-pose-motion': 'chart_check' }, [
          arm('M -11.4 -32.8 C -18.8 -32.8 -23 -37 -21 -42 C -19.5 -44.5 -15 -42 -12 -36'),
          R(-29.2, -48.2, 13.5, 10.5, darkInk, 0.14, 1.8),
          R(-30, -49, 13.5, 10.5, p.cardSurface, ink, 1.35, 1.8),
          Y('-28,-41 -25,-43.5 -22.5,-42 -18.5,-46.5', p.coral, 1.4, true, true),
          C(-18.5, -46.5, 0.9, p.coral),
          C(-21.2, -40.2, 2.1, p.skin, darkInk, 1.1),
        ]),
        standArm(1),
        C(14.8, -18.5, 2.0, p.skin, darkInk, 1.05),
      ];
    case 'workout_lift':
      return [
        G({ 'data-il-pose-motion': 'workout_lift' }, [
          ...([-1, 1] as const).map((s) =>
            arm(`M ${11.4 * s} -32.8 C ${20.6 * s} -33.8 ${26.5 * s} -39.5 ${24.8 * s} -45.5 C ${23.5 * s} -47.5 ${20 * s} -45.5 ${19 * s} -41.5`),
          ),
          ...([-1, 1] as const).flatMap((s) => [
            L(s < 0 ? -30.5 : 20.5, -46.5, s < 0 ? -20.5 : 30.5, -46.5, ink, 1.9, true),
            R(s < 0 ? -32.5 : 19.2, -50.2, 3.0, 7.4, p.slate, ink, 1.1, 1),
            R(s < 0 ? -22.2 : 29.5, -50.2, 3.0, 7.4, p.slate, ink, 1.1, 1),
            C(24.8 * s, -46.2, 2.2, p.skin, darkInk, 1.1),
          ]),
        ]),
      ];
    case 'greet': {
      const s = greetSide === 'left' ? -1 : 1;
      const waveG = G({ 'data-il-pose-motion': `greet_${greetSide}` }, [
        arm(`M ${11.4 * s} -32.8 C ${17.6 * s} -34.2 ${22 * s} -38.5 ${20.6 * s} -43 C ${19.4 * s} -45.5 ${16.2 * s} -43.5 ${15.2 * s} -39.5`),
        C(20.4 * s, -43.2, 2.6, p.skin, darkInk, 1.25),
        P(`M ${(23.8 * s).toFixed(1)} -46.2 Q ${(25.4 * s).toFixed(1)} -43.4 ${(24 * s).toFixed(1)} -40.5`, 'none', p.coral, 1.2, CAP),
      ]);
      return s < 0 ? [waveG, standArm(1)] : [standArm(-1), waveG];
    }
    case 'rest_mug':
      return [
        standArm(-1),
        arm('M 11.4 -32.8 C 18.6 -30.6 21.5 -24 16 -22 C 13 -21 11 -24 12 -27'),
        R(15.2, -30.5, 7.4, 8.2, p.cardSurface, ink, 1.3, 1.5),
        L(16.6, -27.4, 21.2, -27.4, p.ochre, 1.35, true),
        L(16.4, -29.2, 16.4, -23.8, p.paperWhite, 0.85, true, 0.45),
        P('M 22.6 -28.8 C 25.4 -28.8 25.4 -24.2 22.6 -24.2', 'none', ink, 1.2),
        C(14.8, -24.0, 2.0, p.skin, darkInk, 1.05),
        G({ 'data-il-pose-motion': 'mug_steam' }, [
          P('M 17.4 -32.8 Q 16.4 -35.8 18 -38.2', 'none', p.ochre, 1.15, CAP),
          P('M 20.4 -33.2 Q 21.4 -36.2 19.8 -38.8', 'none', p.ochre, 1.15, CAP),
        ]),
      ];
    case 'celebrate':
      return [
        G(
          { 'data-il-pose-motion': 'celebrate_arms' },
          ([-1, 1] as const).flatMap((s) => [
            arm(`M ${11.4 * s} -32.8 C ${19.6 * s} -37.2 ${27.2 * s} -46.5 ${25 * s} -53.5 C ${23.2 * s} -56 ${19.5 * s} -52 ${17.5 * s} -45`),
            C(25.2 * s, -54.5, 2.6, p.skin, darkInk, 1.3),
          ]),
        ),
        G({ 'data-il-pose-motion': 'celebrate_sparkle' }, [
          P('M -24 -64.1 L -24 -60.9 M -25.6 -62.5 L -22.4 -62.5', undefined, p.coral, 1.3, CAP),
          P('M 24 -64.1 L 24 -60.9 M 22.4 -62.5 L 25.6 -62.5', undefined, p.ochre, 1.3, CAP),
        ]),
      ];
    default:
      return [standArm(-1), standArm(1)];
  }
}

export function buildBubbleIconNodes(
  icon: DioramaBubbleIcon,
  p: DioramaPalette,
  year?: number,
): SvgNode[] {
  if (icon === 'none') return [];
  const effectiveIcon: DioramaBubbleIcon =
    icon === 'chart' && year !== undefined && year < 1975 ? 'sparkle' : icon;
  const ink = p.ink;
  const symInk = p.faceInk;
  const symbolNodes: SvgNode[] = [];

  switch (effectiveIcon) {
    case 'bulb':
      symbolNodes.push(
        C(0, -1.6, 4.5, p.ochre, symInk, 1.25),
        R(-2.2, 2.8, 4.4, 2.4, p.slateSoft, symInk, 1.0, 0.7),
        L(0, -8.2, 0, -6.8, p.ochre, 1.25, true),
        L(-6.4, -5.4, -5.2, -4.4, p.ochre, 1.2, true),
        L(6.4, -5.4, 5.2, -4.4, p.ochre, 1.2, true),
      );
      break;
    case 'chart':
      symbolNodes.push(
        L(-6, 4.2, 6, 4.2, symInk, 1.1, true, 0.55),
        Y('-5.5,2.5 -2,-0.8 1,1.2 5.2,-4.2', p.coral, 1.7, true, true),
        C(5.2, -4.2, 1.4, p.coral),
      );
      break;
    case 'heart':
      symbolNodes.push(
        P(
          'M 0 4.8 C -4.6 1.5 -6.2 -1.2 -5.2 -3.4 C -4.4 -5.3 -1.8 -5.4 0 -3.2 C 1.8 -5.4 4.4 -5.3 5.2 -3.4 C 6.2 -1.2 4.6 1.5 0 4.8 Z',
          p.coral,
          symInk,
          1.15,
          J,
        ),
      );
      break;
    case 'sweat':
      symbolNodes.push(
        P(
          'M 0 -5.6 C 3.4 -1.4 4.5 1.2 3.4 3.4 C 2.4 5.2 -2.4 5.2 -3.4 3.4 C -4.5 1.2 -3.4 -1.4 0 -5.6 Z',
          p.skyClear,
          p.slate,
          1.3,
          J,
        ),
        C(-1.1, 1.6, 0.9, p.paperWhite),
      );
      break;
    case 'tea':
      symbolNodes.push(
        P('M -4.8 -0.8 L 3.8 -0.8 L 3 4.2 C 2.6 5.2 -3.6 5.2 -4 4.2 Z', p.sageSoft, symInk, 1.2, J),
        P('M 3.6 0.2 C 6.2 0.2 6.2 3.2 3.4 3.2', 'none', symInk, 1.15),
        P('M -2 -2.6 Q -2.8 -4.8 -1.5 -6.2', 'none', p.ochre, 1.15, CAP),
        P('M 1 -2.6 Q 1.8 -4.8 0.5 -6.2', 'none', p.ochre, 1.15, CAP),
      );
      break;
    case 'sparkle':
      symbolNodes.push(
        P('M 0 -6 L 1.6 -1.6 L 6 0 L 1.6 1.6 L 0 6 L -1.6 1.6 L -6 0 L -1.6 -1.6 Z', p.coral, symInk, 1.0, J),
        C(4.8, -4.4, 1.2, p.ochre),
      );
      break;
    case 'key':
      symbolNodes.push(
        C(-3.2, 0, 2.8, p.ochre, symInk, 1.25),
        L(-0.4, 0, 5.8, 0, symInk, 1.4, true),
        L(3.2, 0, 3.2, 2.8, symInk, 1.3, true),
        L(5.2, 0, 5.2, 2.2, symInk, 1.3, true),
      );
      break;
    case 'music':
      symbolNodes.push(
        E(-2.8, 3.4, 2.2, 1.6, p.coral, symInk, 1.0),
        E(3.2, 2.2, 2.2, 1.6, p.coral, symInk, 1.0),
        P('M -0.8 3.0 L -0.8 -4.6 L 5.2 -5.8 L 5.2 1.8', 'none', symInk, 1.35, CJ),
      );
      break;
  }

  return [
    G('translate(24, -83)', [
      G({ 'data-il-bubble-icon': effectiveIcon }, [
        C(1.2, 1.8, 10.9, p.faceInk, 0.13),
        C(-7.5, 9.8, 2.1, p.paperWhite, ink, 1.15),
        C(0, 0, 10.8, p.paperWhite, ink, 1.35),
        P('M -6.4 -6.6 Q -2.2 -9.4 3.8 -8.2', 'none', p.ochreSoft, 1.1, CAP),
        ...symbolNodes,
      ]),
    ]),
  ];
}

export const DYNAMIC_CHARACTER_POSE_HOOKS: CharacterPoseHooks = {
  buildArms: buildArmPoseNodes,
  buildBubble: buildBubbleIconNodes,
};
