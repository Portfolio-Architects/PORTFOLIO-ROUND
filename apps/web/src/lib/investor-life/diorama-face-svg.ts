import type {
  AvatarFaceDetailId,
  DioramaAgeStage,
  DioramaFatigueLevel,
  DioramaMoodKind,
} from './avatar-diorama.js';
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

const CAP = { strokeLinecap: 'round' } as const;
const J = { strokeLinejoin: 'round' } as const;

export type FaceLayerPass = 'all' | 'base' | 'overlay';

export function buildFaceNodes(
  faceDetail: AvatarFaceDetailId,
  mood: DioramaMoodKind,
  ageStage: DioramaAgeStage,
  hairFill: string,
  p: DioramaPalette,
  fatigue: DioramaFatigueLevel = 'none',
  layer: FaceLayerPass = 'all',
): SvgNode[] {
  const nodes: SvgNode[] = [];
  const ink = p.faceInk;
  const includeBase = layer !== 'overlay';
  const includeOverlay = layer !== 'base';
  const buildSweatDrop = () =>
    P(
      faceDetail === 'hairpin'
        ? 'M -14.8 -59.4 C -13.2 -56.9 -13.1 -55.2 -14.8 -55.2 C -16.5 -55.2 -16.4 -56.9 -14.8 -59.4 Z'
        : 'M 14.8 -59.4 C 16.4 -56.9 16.5 -55.2 14.8 -55.2 C 13.1 -55.2 13.2 -56.9 14.8 -59.4 Z',
      p.paperWhite,
      p.slate,
      1.15,
    );

  if (includeBase) {
    if (faceDetail === 'blush' || ageStage === 'baby') {
      const op = { fillOpacity: faceDetail === 'blush' ? 0.72 : 0.52 };
      nodes.push(
        E(-11.8, -49.8, 3.7, 2.1, p.coralSoft, undefined, undefined, op),
        E(11.8, -49.8, 3.7, 2.1, p.coralSoft, undefined, undefined, op),
      );
    } else if (faceDetail === 'mole' || faceDetail === 'eyelashes' || faceDetail === 'pearl_earrings') {
      const op = { fillOpacity: faceDetail === 'eyelashes' ? 0.38 : faceDetail === 'mole' ? 0.36 : 0.3 };
      nodes.push(
        E(-11.8, -49.8, 3.0, 1.7, p.coralSoft, undefined, undefined, op),
        E(11.8, -49.8, 3.0, 1.7, p.coralSoft, undefined, undefined, op),
      );
    }

    if (ageStage !== 'baby' && (fatigue === 'mild' || fatigue === 'heavy')) {
      const sw = fatigue === 'heavy' ? 1.55 : 1.15;
      const ex = { strokeOpacity: fatigue === 'heavy' ? 0.42 : 0.24, strokeLinecap: 'round' } as const;
      nodes.push(
        P('M -10.2 -50.8 Q -7.2 -49.2 -4.2 -50.8', 'none', p.slate, sw, ex),
        P('M 4.2 -50.8 Q 7.2 -49.2 10.2 -50.8', 'none', p.slate, sw, ex),
      );
    }

    if (mood === 'joy') {
      nodes.push(
        P('M -9.8 -53.5 Q -7.2 -57 -4.6 -53.5', 'none', ink, 1.8, CAP),
        P('M 4.6 -53.5 Q 7.2 -57 9.8 -53.5', 'none', ink, 1.8, CAP),
      );
    } else if (mood === 'tired') {
      nodes.push(
        L(-9.5, -54, -4.8, -53.5, ink, 1.8, true),
        L(4.8, -53.5, 9.5, -54, ink, 1.8, true),
      );
    } else {
      nodes.push(C(-7.2, -54.2, 2.15, ink), C(7.2, -54.2, 2.15, ink));
      if (fatigue === 'none') {
        nodes.push(C(-6.5, -54.9, 0.65, p.paperWhite), C(7.9, -54.9, 0.65, p.paperWhite));
      }
      const hasEyewear =
        faceDetail === 'glasses' ||
        faceDetail === 'horn_glasses' ||
        faceDetail === 'half_rim' ||
        faceDetail === 'sunglasses';
      const browDy = hasEyewear ? -1.4 : 0;
      if (mood === 'stressed') {
        if (faceDetail !== 'thick_brows') {
          nodes.push(
            L(-10.2, -58.2 + browDy, -5.2, -59.6 + browDy, ink, 1.35, true),
            L(10.2, -58.2 + browDy, 5.2, -59.6 + browDy, ink, 1.35, true),
          );
        }
      } else if (mood === 'focused' && faceDetail !== 'thick_brows') {
        nodes.push(
          L(-9.8, -58.8 + browDy, -5.0, -58.8 + browDy, ink, 1.25, true),
          L(5.0, -58.8 + browDy, 9.8, -58.8 + browDy, ink, 1.25, true),
        );
      }
    }

    if (ageStage === 'older_adult') {
      const ex = { strokeOpacity: 0.34, strokeLinecap: 'round' } as const;
      nodes.push(
        P('M -13.2 -53.6 Q -12.3 -53.1 -13.2 -52.6', 'none', ink, 0.9, ex),
        P('M 13.2 -53.6 Q 12.3 -53.1 13.2 -52.6', 'none', ink, 0.9, ex),
      );
    } else if (ageStage === 'senior') {
      const ex1 = { strokeOpacity: 0.58, strokeLinecap: 'round' } as const;
      const ex2 = { strokeOpacity: 0.28, strokeLinecap: 'round' } as const;
      nodes.push(
        P('M -13.5 -53.8 Q -12.3 -53 -13.5 -52.2', 'none', ink, 1.05, ex1),
        P('M 13.5 -53.8 Q 12.3 -53 13.5 -52.2', 'none', ink, 1.05, ex1),
        P('M -7.6 -46.4 Q -6.8 -44.6 -5.8 -44.2', 'none', ink, 0.85, ex2),
        P('M 7.6 -46.4 Q 6.8 -44.6 5.8 -44.2', 'none', ink, 0.85, ex2),
      );
    }

    if (mood === 'stressed') {
      nodes.push(P('M -3.2 -46.8 Q 0 -49 3.2 -46.8', 'none', ink, 1.65, CAP));
    } else if (mood === 'tired') {
      nodes.push(L(-2.8, -47.2, 2.8, -47.2, ink, 1.6, true));
    } else if (mood === 'joy') {
      nodes.push(P('M -4.2 -48.2 Q 0 -44.2 4.2 -48.2', 'none', ink, 1.7, CAP));
    } else {
      nodes.push(P('M -3.4 -48 Q 0 -45.3 3.4 -48', 'none', ink, 1.65, CAP));
    }

    switch (faceDetail) {
      case 'thick_brows': {
        const yOut = mood === 'stressed' ? -58.4 : -59.0;
        const yIn = mood === 'stressed' ? -59.8 : -59.2;
        nodes.push(
          L(-10.8, yOut, -4.4, yIn, ink, 2.5, true),
          L(4.4, yIn, 10.8, yOut, ink, 2.5, true),
        );
        break;
      }
      case 'stubble': {
        const dotOp = { fillOpacity: 0.55 } as const;
        nodes.push(
          P('M -12.8 -45.2 Q 0 -36.8 12.8 -45.2 Q 0 -41.2 -12.8 -45.2 Z', ink, undefined, undefined, {
            fillOpacity: 0.14,
          }),
          ...([-7.5, -42.6, -4.2, -41.0, -1.2, -40.2, 1.8, -40.3, 4.8, -41.2, 7.6, -42.7] as const)
            .reduce<SvgNode[]>((acc, val, idx, arr) => {
              if (idx % 2 === 0) acc.push(C(val, arr[idx + 1]!, 0.65, ink, undefined, undefined, dotOp));
              return acc;
            }, []),
        );
        break;
      }
      case 'mustache':
        nodes.push(
          P(
            'M 0 -51.3 C -2.2 -52.9 -6.2 -52.3 -7.4 -50.1 C -5.0 -49.5 -2.2 -49.9 0 -50.5 C 2.2 -49.9 5.0 -49.5 7.4 -50.1 C 6.2 -52.3 2.2 -52.9 0 -51.3 Z',
            hairFill,
            ink,
            0.95,
            J,
          ),
        );
        break;
      case 'beard':
        nodes.push(
          P(
            'M -12.0 -44.2 C -11.0 -38.8 -5.4 -36.6 0 -36.6 C 5.4 -36.6 11.0 -38.8 12.0 -44.2 C 8.8 -42.0 4.6 -41.1 0 -41.1 C -4.6 -41.1 -8.8 -42.0 -12.0 -44.2 Z',
            hairFill,
            ink,
            1.3,
            J,
          ),
        );
        break;
      case 'eyelashes': {
        if (mood === 'tired') {
          nodes.push(
            P('M -9.4 -54.0 Q -11.3 -53.8 -12.3 -54.6', 'none', ink, 1.25, CAP),
            P('M -9.2 -53.2 Q -10.9 -52.4 -11.7 -52.0', 'none', ink, 1.1, CAP),
            P('M 9.4 -54.0 Q 11.3 -53.8 12.3 -54.6', 'none', ink, 1.25, CAP),
            P('M 9.2 -53.2 Q 10.9 -52.4 11.7 -52.0', 'none', ink, 1.1, CAP),
          );
        } else {
          const j = mood === 'joy';
          nodes.push(
            P(j ? 'M -9.6 -54.0 Q -11.6 -55.4 -12.4 -57.0' : 'M -9.0 -55.2 Q -11.2 -56.4 -12.2 -57.8', 'none', ink, 1.3, CAP),
            P(j ? 'M -9.8 -53.2 Q -11.6 -53.6 -12.4 -54.5' : 'M -9.2 -54.0 Q -11.1 -54.4 -12.0 -55.1', 'none', ink, 1.15, CAP),
            P(j ? 'M 9.6 -54.0 Q 11.6 -55.4 12.4 -57.0' : 'M 9.0 -55.2 Q 11.2 -56.4 12.2 -57.8', 'none', ink, 1.3, CAP),
            P(j ? 'M 9.8 -53.2 Q 11.6 -53.6 12.4 -54.5' : 'M 9.2 -54.0 Q 11.1 -54.4 12.0 -55.1', 'none', ink, 1.15, CAP),
          );
        }
        break;
      }
      case 'bandaid':
        nodes.push(
          G('translate(12.0, -49.5) rotate(-12)', [
            R(-4.4, -1.8, 8.8, 3.6, p.lamp, ink, 1.0, 1.4),
            R(-1.6, -1.5, 3.2, 3.0, p.paperWhite, ink, 0.7),
            C(-2.9, 0, 0.45, ink),
            C(2.9, 0, 0.45, ink),
          ]),
        );
        break;
      case 'freckles':
        nodes.push(
          C(-12.8, -50.2, 0.9, p.ochre),
          C(-10.5, -49.2, 0.85, p.ochre),
          C(-13.4, -48.4, 0.85, p.ochre),
          C(12.8, -50.2, 0.9, p.ochre),
          C(10.5, -49.2, 0.85, p.ochre),
          C(13.4, -48.4, 0.85, p.ochre),
        );
        break;
      case 'mole':
        nodes.push(C(9.8, -49.6, 1.15, ink));
        break;
      default:
        break;
    }
  }

  if (includeOverlay) {
    if (mood === 'stressed' || (fatigue === 'heavy' && ageStage !== 'baby')) {
      nodes.push(buildSweatDrop());
    }

    switch (faceDetail) {
      case 'glasses':
        nodes.push(
          C(-7.4, -54.2, 5.3, p.paperWhite, ink, 1.35, { fillOpacity: 0.18 }),
          C(7.4, -54.2, 5.3, p.paperWhite, ink, 1.35, { fillOpacity: 0.18 }),
          L(-2.1, -54.2, 2.1, -54.2, ink, 1.35),
          L(-12.7, -54.6, -17.8, -55.4, ink, 1.2),
          L(12.7, -54.6, 17.8, -55.4, ink, 1.2),
        );
        break;
      case 'horn_glasses':
        nodes.push(
          R(-13.2, -58.8, 11.2, 8.6, p.paperWhite, ink, 2.0, 2.6, { fillOpacity: 0.16 }),
          R(2.0, -58.8, 11.2, 8.6, p.paperWhite, ink, 2.0, 2.6, { fillOpacity: 0.16 }),
          L(-2.0, -55.2, 2.0, -55.2, ink, 2.0),
          L(-13.2, -56.0, -18.2, -56.4, ink, 1.6),
          L(13.2, -56.0, 18.2, -56.4, ink, 1.6),
        );
        break;
      case 'half_rim':
        nodes.push(
          R(-13.0, -57.6, 10.8, 7.4, p.paperWhite, ink, 0.85, 2.0, { fillOpacity: 0.14, strokeOpacity: 0.32 }),
          R(2.2, -57.6, 10.8, 7.4, p.paperWhite, ink, 0.85, 2.0, { fillOpacity: 0.14, strokeOpacity: 0.32 }),
          P('M -13.2 -56.4 Q -7.6 -59.0 -2.0 -56.4', 'none', ink, 2.15, CAP),
          P('M 2.0 -56.4 Q 7.6 -59.0 13.2 -56.4', 'none', ink, 2.15, CAP),
          L(-2.0, -56.2, 2.0, -56.2, ink, 1.55),
          L(-13.2, -56.4, -18.2, -56.6, ink, 1.35),
          L(13.2, -56.4, 18.2, -56.6, ink, 1.35),
        );
        break;
      case 'sunglasses': {
        const sg = { fillOpacity: 0.9, strokeLinejoin: 'round' } as const;
        const glare = { strokeOpacity: 0.65 } as const;
        nodes.push(
          P('M -13.4 -57.8 L -2.2 -57.8 L -2.5 -52.6 C -2.8 -50.2 -12.6 -50.2 -13.1 -52.6 Z', ink, ink, 1.5, sg),
          P('M 2.2 -57.8 L 13.4 -57.8 L 13.1 -52.6 C 12.6 -50.2 2.8 -50.2 2.5 -52.6 Z', ink, ink, 1.5, sg),
          L(-2.2, -56.2, 2.2, -56.2, ink, 1.85),
          L(-13.4, -56.6, -18.4, -56.8, ink, 1.55),
          L(13.4, -56.6, 18.4, -56.8, ink, 1.55),
          L(-10.8, -56.1, -8.2, -53.2, p.paperWhite, 1.25, true, glare),
          L(4.8, -56.1, 7.4, -53.2, p.paperWhite, 1.25, true, glare),
        );
        break;
      }
      case 'pearl_earrings':
        nodes.push(
          C(-19.4, -50.6, 2.35, p.paperWhite, ink, 1.2),
          C(-20.0, -51.2, 0.65, p.coralSoft),
          C(19.4, -50.6, 2.35, p.paperWhite, ink, 1.2),
          C(18.8, -51.2, 0.65, p.coralSoft),
        );
        break;
      case 'hoop_earrings':
        nodes.push(
          C(-19.8, -49.4, 3.1, 'none', p.ochre, 1.85),
          C(-19.2, -52.2, 0.9, ink),
          C(19.8, -49.4, 3.1, 'none', p.ochre, 1.85),
          C(19.2, -52.2, 0.9, ink),
        );
        break;
      case 'hairpin':
        nodes.push(
          G('translate(11.6, -66.8) rotate(18)', [
            R(-4.8, -1.7, 9.6, 3.4, p.coral, ink, 1.1, 1.7),
            C(-2.0, 0, 0.9, p.paperWhite),
            C(1.3, 0, 0.9, p.paperWhite),
          ]),
        );
        break;
      default:
        break;
    }
  }

  return nodes;
}
