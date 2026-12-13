import {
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
  ) => SvgNode[];
  buildBubble: (icon: DioramaBubbleIcon, p: DioramaPalette) => SvgNode[];
}

const CJ = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const CAP = { strokeLinecap: 'round' } as const;
const J = { strokeLinejoin: 'round' } as const;
const STAND_LEFT = 'M -12 -34 C -18.5 -31 -19.5 -21 -15 -17.5 C -12.5 -16 -10.5 -19 -11 -23';
const STAND_RIGHT = 'M 12 -34 C 18.5 -31 19.5 -21 15 -17.5 C 12.5 -16 10.5 -19 11 -23';

export function buildArmPoseNodes(
  pose: DioramaCharacterPose,
  torsoFill: string,
  torsoStroke: string,
  p: DioramaPalette,
  sw: number,
  greetSide: 'left' | 'right' = 'right',
): SvgNode[] {
  const ink = p.ink;
  const darkInk = p.faceInk;
  const arm = (d: string) => P(d, torsoFill, torsoStroke, sw, CJ);

  switch (pose) {
    case 'desk_work':
      return [
        arm('M -12 -33 C -20 -31 -25 -26 -24 -22 C -22.5 -19 -17 -20 -12 -24'),
        C(-24.5, -22.5, 2.6, p.skin, darkInk, 1.25),
        arm('M 12 -33 C 16 -28 11 -22 3 -21.5 C 0 -21.5 -1 -24.5 3 -26'),
        C(1.5, -22.5, 2.4, p.skin, darkInk, 1.2),
        L(-26, -25.5, -21, -20.5, p.coral, 1.5, true),
      ];
    case 'chart_check':
      return [
        arm('M -12 -33 C -19 -33 -23 -37 -21 -42 C -19.5 -44.5 -15 -42 -12 -36'),
        R(-30, -49, 13.5, 10.5, p.cardSurface, ink, 1.35, 1.8),
        Y('-28,-41 -25,-43.5 -22.5,-42 -18.5,-46.5', p.coral, 1.4, true, true),
        arm('M 12 -34 C 18 -31 19 -22 14.5 -18.5 C 12 -17 10.5 -20 11 -24'),
      ];
    case 'workout_lift':
      return [
        arm('M -12 -33 C -20 -34 -24 -41 -21.5 -47 C -20 -49 -16.5 -47 -16 -43'),
        arm('M 12 -33 C 20 -34 24 -41 21.5 -47 C 20 -49 16.5 -47 16 -43'),
        L(-26.5, -48.5, -15.5, -48.5, ink, 1.9, true),
        R(-28.5, -52.5, 3.4, 8, p.slate, ink, 1.1, 1),
        R(-16.8, -52.5, 3.4, 8, p.slate, ink, 1.1, 1),
        L(15.5, -48.5, 26.5, -48.5, ink, 1.9, true),
        R(13.4, -52.5, 3.4, 8, p.slate, ink, 1.1, 1),
        R(25.1, -52.5, 3.4, 8, p.slate, ink, 1.1, 1),
      ];
    case 'greet':
      if (greetSide === 'left') {
        return [
          arm('M -12 -33 C -18 -34.5 -22 -38.5 -20.6 -43 C -19.4 -45.5 -16.2 -43.5 -15.2 -39.5'),
          C(-20.4, -43.2, 2.6, p.skin, darkInk, 1.25),
          P('M -23.8 -46.2 Q -25.4 -43.4 -24.0 -40.5', 'none', p.coral, 1.2, CAP),
          arm(STAND_RIGHT),
        ];
      }
      return [
        arm(STAND_LEFT),
        arm('M 12 -33 C 18 -34.5 22 -38.5 20.6 -43 C 19.4 -45.5 16.2 -43.5 15.2 -39.5'),
        C(20.4, -43.2, 2.6, p.skin, darkInk, 1.25),
        P('M 23.8 -46.2 Q 25.4 -43.4 24.0 -40.5', 'none', p.coral, 1.2, CAP),
      ];
    case 'rest_mug':
      return [
        arm(STAND_LEFT),
        arm('M 12 -33.5 C 19 -31 21.5 -24 16 -22 C 13 -21 11 -24 12 -27'),
        R(15.2, -30.5, 7.4, 8.2, p.cardSurface, ink, 1.3, 1.5),
        P('M 22.6 -28.8 C 25.4 -28.8 25.4 -24.2 22.6 -24.2', 'none', ink, 1.2),
        P('M 17.4 -32.8 Q 16.4 -35.8 18 -38.2', 'none', p.ochre, 1.15, CAP),
        P('M 20.4 -33.2 Q 21.4 -36.2 19.8 -38.8', 'none', p.ochre, 1.15, CAP),
      ];
    case 'celebrate':
      return [
        arm('M -12 -33.5 C -19 -38 -24 -47 -21.5 -53 C -19.5 -55.5 -16 -52 -15 -46'),
        C(-21.6, -53.8, 2.7, p.skin, darkInk, 1.3),
        arm('M 12 -33.5 C 19 -38 24 -47 21.5 -53 C 19.5 -55.5 16 -52 15 -46'),
        C(21.6, -53.8, 2.7, p.skin, darkInk, 1.3),
        P('M -27 -59 L -25 -55 M -28 -57 L -24 -57', undefined, p.coral, 1.3, CAP),
        P('M 26 -59 L 26 -55 M 24 -57 L 28 -57', undefined, p.ochre, 1.3, CAP),
      ];
    default:
      return [arm(STAND_LEFT), arm(STAND_RIGHT)];
  }
}

export function buildBubbleIconNodes(icon: DioramaBubbleIcon, p: DioramaPalette): SvgNode[] {
  if (icon === 'none') return [];
  const ink = p.ink;
  const symInk = p.faceInk;
  const symbolNodes: SvgNode[] = [];

  switch (icon) {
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
        L(-6, 4.2, 6, 4.2, symInk, 1.1, true, { strokeOpacity: 0.55 }),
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
      G({ 'data-il-bubble-icon': icon }, [
        C(-7.5, 9.8, 2.1, p.paperWhite, ink, 1.15),
        C(0, 0, 10.8, p.paperWhite, ink, 1.35),
        ...symbolNodes,
      ]),
    ]),
  ];
}

export const DYNAMIC_CHARACTER_POSE_HOOKS: CharacterPoseHooks = {
  buildArms: buildArmPoseNodes,
  buildBubble: buildBubbleIconNodes,
};
