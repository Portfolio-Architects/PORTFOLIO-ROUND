import type {
  AvatarEyeStyleId,
  AvatarFaceDetailId,
  AvatarGenderId,
  DioramaAgeStage,
  DioramaFatigueLevel,
  DioramaMoodKind,
} from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgCO as CO,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';

export type FaceLayerPass = 'all' | 'base' | 'overlay';
export type EyeBlinkRole = 'none' | 'hero' | 'companion' | 'visitor';

export function buildFaceNodes(
  faceDetail: AvatarFaceDetailId,
  mood: DioramaMoodKind,
  ageStage: DioramaAgeStage,
  hairFill: string,
  p: DioramaPalette,
  fatigue: DioramaFatigueLevel = 'none',
  layer: FaceLayerPass = 'all',
  blinkRole: EyeBlinkRole = 'none',
  gender: AvatarGenderId = 'male',
  eyeStyle: AvatarEyeStyleId = 'gentle',
): SvgNode[] {
  const nodes: SvgNode[] = [];
  const ink = p.faceInk;
  const includeBase = layer !== 'overlay';
  const includeOverlay = layer !== 'base';
  const lr = (fn: (s: -1 | 1) => SvgNode | SvgNode[]): SvgNode[] =>
    ([-1, 1] as const).flatMap((s) => fn(s));
  const hasEyewear =
    faceDetail === 'glasses' ||
    faceDetail === 'horn_glasses' ||
    faceDetail === 'half_rim' ||
    faceDetail === 'sunglasses';
  const buildSweatDrop = () => {
    const [cx, a, b, c, d, topY, midY, botY] =
      faceDetail === 'hairpin'
        ? [-14.8, -13.2, -13.1, -16.5, -16.4, -59.4, -56.9, -55.2]
        : faceDetail === 'glasses'
          ? [15.2, 16.8, 16.9, 13.5, 13.6, -62.6, -60.1, -58.4]
          : hasEyewear
            ? [16.0, 17.6, 17.7, 14.3, 14.4, -64.0, -61.5, -59.8]
            : [14.8, 16.4, 16.5, 13.1, 13.2, -59.4, -56.9, -55.2];
    return G('', [
      P(
        `M ${cx} ${topY} C ${a} ${midY} ${b} ${botY} ${cx} ${botY} C ${c} ${botY} ${d} ${midY} ${cx} ${topY} Z`,
        p.paperWhite,
        p.slate,
        1.15,
      ),
      C(Number((cx - 0.5).toFixed(1)), Number((botY - 1.3).toFixed(1)), 0.55, p.paperWhite, 0.85),
    ]);
  };

  if (includeBase) {
    if (faceDetail === 'blush' || ageStage === 'baby') {
      const op = faceDetail === 'blush' ? 0.62 : 0.46;
      nodes.push(
        ...lr((s) => [
          E(11.8 * s, -49.6, 4.9, 2.7, p.coralSoft, Number((op * 0.42).toFixed(2))),
          E(11.8 * s, -49.8, 3.4, 1.9, p.coralSoft, op),
        ]),
      );
    } else if (
      faceDetail === 'mole' ||
      faceDetail === 'eyelashes' ||
      faceDetail === 'pearl_earrings' ||
      faceDetail === 'drop_earrings' ||
      faceDetail === 'lip_tint'
    ) {
      const op = faceDetail === 'eyelashes' || faceDetail === 'lip_tint' ? 0.36 : faceDetail === 'mole' ? 0.34 : 0.28;
      nodes.push(
        ...lr((s) => [
          E(11.8 * s, -49.6, 4.2, 2.2, p.coralSoft, Number((op * 0.42).toFixed(2))),
          E(11.8 * s, -49.8, 2.9, 1.6, p.coralSoft, op),
        ]),
      );
    } else if (mood !== 'stressed' && mood !== 'tired') {
      nodes.push(...lr((s) => E(11.8 * s, -49.6, 3.6, 1.8, p.coralSoft, gender === 'female' ? 0.23 : 0.14)));
    }

    if (ageStage !== 'baby' && (fatigue === 'mild' || fatigue === 'heavy')) {
      const sw = fatigue === 'heavy' ? 1.55 : 1.15;
      const ex = CO(fatigue === 'heavy' ? 0.52 : 0.34);
      nodes.push(...lr((s) => P(`M ${10.0 * s} -51.4 Q ${7.2 * s} -50.1 ${4.4 * s} -51.4`, 'none', p.slate, sw, ex)));
    }

    const isFemaleNonBaby = ageStage !== 'baby' && gender === 'female';
    const isMaleNonBaby = ageStage !== 'baby' && gender === 'male';
    const browDy = hasEyewear ? -1.4 : 0;
    const drawGenderBrows = (stressed = false, focused = false) => {
      if (faceDetail === 'thick_brows') return;
      if (stressed) {
        nodes.push(...lr((s) => L(10.2 * s, -58.2 + browDy, 5.2 * s, -59.6 + browDy, ink, isFemaleNonBaby ? 1.1 : 1.45, true)));
      } else if (focused) {
        nodes.push(...lr((s) => L(9.8 * s, -58.8 + browDy, 4.9 * s, -58.8 + browDy, ink, isFemaleNonBaby ? 1.0 : 1.5, true)));
      } else if (isFemaleNonBaby) {
        const peak = eyeStyle === 'cheerful' ? -59.8 : eyeStyle === 'sharp' ? -59.2 : -59.3;
        const outer = eyeStyle === 'sharp' ? -58.6 : -57.9;
        nodes.push(...lr((s) => P(`M ${9.8 * s} ${outer + browDy} Q ${7.2 * s} ${peak + browDy} ${4.8 * s} ${-58.2 + browDy}`, 'none', ink, 0.95, CO(0.54))));
      } else if (isMaleNonBaby) {
        const yIn = eyeStyle === 'sharp' ? -58.2 : -58.7;
        const yOut = eyeStyle === 'sharp' ? -59.1 : eyeStyle === 'cheerful' ? -58.9 : -58.5;
        nodes.push(...lr((s) => L(10.2 * s, yOut + browDy, 4.6 * s, yIn + browDy, ink, 1.55, true, 0.78)));
      }
    };

    if (mood === 'joy') {
      const arcPeak = eyeStyle === 'cheerful' ? -57.4 : -56.9;
      nodes.push(
        ...lr((s) => P(`M ${9.8 * s} -53.5 Q ${7.2 * s} ${arcPeak} ${4.6 * s} -53.5`, 'none', ink, isFemaleNonBaby ? 1.7 : 1.85, CAP)),
        ...lr((s) => P(`M ${10.4 * s} -51.8 Q ${9.2 * s} -51.0 ${8.0 * s} -51.6`, 'none', p.coral, 0.9, CO(0.32))),
      );
      if (isFemaleNonBaby && faceDetail !== 'eyelashes' && faceDetail !== 'sunglasses') {
        nodes.push(
          ...lr((s) => P(`M ${9.5 * s} -53.8 Q ${11.0 * s} -54.8 ${11.8 * s} -56.1`, 'none', ink, 1.25, CAP)),
        );
      }
      drawGenderBrows();
    } else if (mood === 'tired') {
      nodes.push(
        ...lr((s) => P(`M ${9.7 * s} -55.1 Q ${7.2 * s} -54.4 ${4.7 * s} -55.0`, 'none', ink, 0.95, CO(0.22))),
        ...lr((s) => L(9.5 * s, -54, 4.8 * s, -53.5, ink, 1.8, true)),
      );
      if (isFemaleNonBaby && faceDetail !== 'eyelashes' && faceDetail !== 'sunglasses') {
        nodes.push(...lr((s) => P(`M ${9.4 * s} -54.0 Q ${10.7 * s} -54.2 ${11.4 * s} -54.9`, 'none', ink, 1.05, CAP)));
      }
    } else {
      const eyeNodes: SvgNode[] = [];
      if (ageStage === 'baby') {
        eyeNodes.push(...lr((s) => C(7.2 * s, -54.2, 2.4, ink)));
      } else if (isFemaleNonBaby) {
        const showBaseLash = faceDetail !== 'sunglasses' && faceDetail !== 'eyelashes';
        if (eyeStyle === 'sharp') {
          eyeNodes.push(...lr((s) => E(7.2 * s, -54.2, 2.45, 2.0, ink)));
          if (showBaseLash) {
            eyeNodes.push(...lr((s) => P(`M ${4.4 * s} -54.7 Q ${7.6 * s} -56.7 ${11.6 * s} -56.7`, 'none', ink, 1.35, CAP)));
          }
        } else if (eyeStyle === 'cheerful') {
          eyeNodes.push(...lr((s) => C(7.2 * s, -54.3, 2.48, ink)));
          if (showBaseLash) {
            eyeNodes.push(
              ...lr((s) => P(`M ${4.7 * s} -55.3 Q ${7.4 * s} -57.5 ${10.9 * s} -56.6`, 'none', ink, 1.2, CAP)),
              ...lr((s) => P(`M ${5.4 * s} -51.7 Q ${7.2 * s} -52.2 ${9.0 * s} -51.7`, 'none', p.coral, 0.75, CO(0.26))),
            );
          }
        } else if (eyeStyle === 'calm') {
          eyeNodes.push(...lr((s) => E(7.2 * s, -53.8, 2.25, 1.95, ink)));
          if (showBaseLash) {
            eyeNodes.push(...lr((s) => P(`M ${4.5 * s} -55.5 Q ${7.3 * s} -56.7 ${10.5 * s} -55.4`, 'none', ink, 1.25, CAP)));
          }
        } else {
          // Female gentle: bright slightly tall oval eyes with graceful upper lash arch
          eyeNodes.push(...lr((s) => E(7.2 * s, -54.2, 2.25, 2.45, ink)));
          if (showBaseLash) {
            eyeNodes.push(...lr((s) => P(`M ${4.7 * s} -55.1 Q ${7.5 * s} -57.4 ${11.1 * s} -56.4`, 'none', ink, 1.25, CAP)));
          }
        }
      } else {
        // Male non-baby eyes: distinct geometric impression without feminine lash wings
        if (eyeStyle === 'sharp') {
          eyeNodes.push(
            ...lr((s) => E(7.2 * s, -54.0, 2.25, 1.72, ink)),
            ...lr((s) => L(4.6 * s, -55.6, 10.0 * s, -55.9, ink, 1.4, true)),
          );
        } else if (eyeStyle === 'cheerful') {
          eyeNodes.push(...lr((s) => C(7.2 * s, -54.3, 2.22, ink)));
        } else if (eyeStyle === 'calm') {
          eyeNodes.push(
            ...lr((s) => E(7.2 * s, -53.8, 2.15, 1.65, ink)),
            ...lr((s) => L(4.7 * s, -55.3, 9.7 * s, -55.3, ink, 1.3, true)),
          );
        } else {
          eyeNodes.push(...lr((s) => C(7.2 * s, -54.2, 2.1, ink)));
        }
      }

      if (fatigue === 'none') {
        const hiR = ageStage === 'baby' ? 0.78 : isFemaleNonBaby ? (eyeStyle === 'cheerful' ? 0.92 : 0.8) : eyeStyle === 'cheerful' ? 0.74 : 0.62;
        const hiY = eyeStyle === 'calm' && ageStage !== 'baby' ? -54.3 : -54.9;
        eyeNodes.push(C(-6.5, hiY, hiR, p.paperWhite), C(7.9, hiY, hiR, p.paperWhite));
        if (ageStage === 'baby' || isFemaleNonBaby || eyeStyle === 'cheerful') {
          eyeNodes.push(
            C(-7.8, -53.3, isFemaleNonBaby ? 0.42 : 0.36, p.paperWhite, 0.78),
            C(6.6, -53.3, isFemaleNonBaby ? 0.42 : 0.36, p.paperWhite, 0.78),
          );
        }
      } else if (fatigue === 'mild') {
        eyeNodes.push(C(-6.5, -54.9, 0.5, p.paperWhite, 0.7), C(7.9, -54.9, 0.5, p.paperWhite, 0.7));
      }
      nodes.push(blinkRole !== 'none' ? G({ 'data-il-eye-blink': blinkRole }, eyeNodes) : G('', eyeNodes));
      drawGenderBrows(mood === 'stressed', mood === 'focused');
    }

    if (ageStage !== 'baby' && faceDetail !== 'mustache') {
      nodes.push(P('M -0.8 -51.2 Q 0 -50.3 0.9 -51.1', 'none', ink, 0.9, CO(0.2)));
    }

    if (ageStage === 'older_adult') {
      const ex = CO(0.34);
      nodes.push(...lr((s) => P(`M ${13.2 * s} -53.6 Q ${12.3 * s} -53.1 ${13.2 * s} -52.6`, 'none', ink, 0.9, ex)));
    } else if (ageStage === 'senior') {
      const ex1 = CO(0.58);
      const ex2 = CO(0.28);
      nodes.push(
        ...lr((s) => P(`M ${13.5 * s} -53.8 Q ${12.3 * s} -53 ${13.5 * s} -52.2`, 'none', ink, 1.05, ex1)),
        ...lr((s) => P(`M ${7.6 * s} -46.4 Q ${6.8 * s} -44.6 ${5.8 * s} -44.2`, 'none', ink, 0.85, ex2)),
      );
    }

    const hasMustache = faceDetail === 'mustache';
    const mw = isFemaleNonBaby ? 3.0 : 3.5;
    if (faceDetail === 'lip_tint' && ageStage !== 'baby') {
      const ly = mood === 'stressed' ? -47.0 : mood === 'tired' ? -46.8 : -45.9;
      nodes.push(
        E(0, ly, 2.45, 1.0, p.coral, 0.78),
        C(-0.8, Number((ly - 0.2).toFixed(1)), 0.38, p.paperWhite, 0.72),
      );
    } else if (isFemaleNonBaby && (mood === 'calm' || mood === 'joy' || mood === 'focused')) {
      nodes.push(E(0, mood === 'joy' ? -45.7 : -46.1, 1.9, 0.72, p.coralSoft, 0.42));
    }
    if (mood === 'stressed') {
      nodes.push(
        P(
          hasMustache ? 'M -3.2 -45.4 Q 0 -47.6 3.2 -45.4' : `M ${-mw} -46.8 Q 0 -49 ${mw} -46.8`,
          'none',
          ink,
          1.65,
          CAP,
        ),
      );
    } else if (mood === 'tired') {
      const my = hasMustache ? -46 : -47.2;
      nodes.push(L(-2.8, my, 2.8, my, ink, 1.6, true));
    } else if (mood === 'joy') {
      const jw = isFemaleNonBaby ? 3.8 : 4.2;
      nodes.push(
        P(
          hasMustache ? 'M -3.8 -46.6 Q 0 -43.0 3.8 -46.6' : `M ${-jw} -48.2 Q 0 -44.2 ${jw} -48.2`,
          'none',
          ink,
          1.7,
          CAP,
        ),
      );
    } else {
      nodes.push(
        P(
          hasMustache ? 'M -3.2 -46.5 Q 0 -44.0 3.2 -46.5' : `M ${-mw} -48 Q 0 -45.3 ${mw} -48`,
          'none',
          ink,
          1.65,
          CAP,
        ),
      );
    }
    if (
      isMaleNonBaby &&
      ageStage !== 'child' &&
      ageStage !== 'teen' &&
      faceDetail !== 'beard' &&
      faceDetail !== 'stubble' &&
      faceDetail !== 'goatee'
    ) {
      nodes.push(P('M -2.2 -40.3 Q 0 -39.6 2.2 -40.3', 'none', ink, 0.85, CO(0.18)));
    }

    switch (faceDetail) {
      case 'thick_brows': {
        const yOut = mood === 'stressed' ? -57.4 : -58.1;
        const yIn = mood === 'stressed' ? -58.35 : -58.3;
        nodes.push(...lr((s) => L(10.8 * s, yOut, 4.4 * s, yIn, ink, 2.5, true)));
        break;
      }
      case 'stubble': {
        nodes.push(
          P('M -12.8 -45.2 Q 0 -36.8 12.8 -45.2 Q 0 -41.2 -12.8 -45.2 Z', ink, 0.14),
          ...([-7.5, -42.6, -4.2, -41.0, -1.2, -40.2, 1.8, -40.3, 4.8, -41.2, 7.6, -42.7] as const)
            .reduce<SvgNode[]>((acc, val, idx, arr) => {
              if (idx % 2 === 0) acc.push(C(val, arr[idx + 1]!, 0.65, ink, 0.55));
              return acc;
            }, []),
        );
        break;
      }
      case 'mustache':
        nodes.push(
          P(
            'M 0 -49.7 C -1.8 -50.7 -4.6 -50.3 -5.6 -48.8 C -3.6 -48.4 -1.8 -48.7 0 -49.2 C 1.8 -48.7 3.6 -48.4 5.6 -48.8 C 4.6 -50.3 1.8 -50.7 0 -49.7 Z',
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
      case 'goatee':
        nodes.push(
          L(-1.2, -43.7, 1.2, -43.7, ink, 1.3, true),
          P(
            'M -4.2 -42.4 C -4.0 -38.4 -2.2 -37.2 0 -37.2 C 2.2 -37.2 4.0 -38.4 4.2 -42.4 Q 0 -41.0 -4.2 -42.4 Z',
            hairFill,
            ink,
            1.15,
            J,
          ),
        );
        break;
      case 'brow_scar':
        nodes.push(
          L(6.2, -59.6, 8.1, -56.4, p.coralSoft, 1.45, true),
          L(6.4, -59.5, 7.9, -56.5, ink, 0.65, true, 0.45),
        );
        break;
      case 'eyelashes': {
        const [a, b, sw1, sw2] =
          mood === 'tired'
            ? [[9.4, '-54.0', 11.3, '-53.8', 12.3, '-54.6'], [9.2, '-53.2', 10.9, '-52.4', 11.7, '-52.0'], 1.25, 1.1] as const
            : mood === 'joy'
              ? [[9.6, '-54.0', 11.6, '-55.4', 12.4, '-57.0'], [9.8, '-53.2', 11.6, '-53.6', 12.4, '-54.5'], 1.3, 1.15] as const
              : [[9.0, '-55.2', 11.2, '-56.4', 12.2, '-57.8'], [9.2, '-54.0', 11.1, '-54.4', 12.0, '-55.1'], 1.3, 1.15] as const;
        nodes.push(
          ...lr((s) => [
            P(`M ${a[0] * s} ${a[1]} Q ${a[2] * s} ${a[3]} ${a[4] * s} ${a[5]}`, 'none', ink, sw1, CAP),
            P(`M ${b[0] * s} ${b[1]} Q ${b[2] * s} ${b[3]} ${b[4] * s} ${b[5]}`, 'none', ink, sw2, CAP),
          ]),
        );
        break;
      }
      case 'bandaid':
        nodes.push(
          G('translate(12.2, -47.4) rotate(-12)', [
            R(-4.4, -1.8, 8.8, 3.6, p.lamp, ink, 1.0, 1.4),
            R(-1.6, -1.5, 3.2, 3.0, p.paperWhite, ink, 0.7),
            ...lr((s) => C(2.9 * s, 0, 0.45, ink)),
          ]),
        );
        break;
      case 'freckles':
        nodes.push(
          ...lr((s) => [
            C(12.8 * s, -50.2, 0.9, p.ochre),
            C(10.5 * s, -49.2, 0.85, p.ochre),
            C(13.4 * s, -48.4, 0.85, p.ochre),
          ]),
        );
        break;
      case 'mole':
        nodes.push(C(10.8, -47.3, 1.15, ink));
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
          ...lr((s) => C(7.4 * s, -54.2, 5.3, p.paperWhite, ink, 1.35, 0.18)),
          ...([-10.6, 4.2] as const).map((gx) => L(gx, -56.8, gx + 1.5, -55.3, p.paperWhite, 0.95, true, 0.45)),
          L(-2.1, -54.2, 2.1, -54.2, ink, 1.35),
          ...lr((s) => L(12.7 * s, -54.6, 17.8 * s, -55.4, ink, 1.2)),
        );
        break;
      case 'horn_glasses':
        nodes.push(
          ...([-13.2, 2.0] as const).map((lx) => R(lx, -58.8, 11.2, 8.6, p.paperWhite, ink, 2.0, 2.6, 0.16)),
          ...([-11.4, 3.8] as const).map((gx) => L(gx, -57.2, gx + 1.7, -55.5, p.paperWhite, 1.0, true, 0.44)),
          L(-2.0, -55.2, 2.0, -55.2, ink, 2.0),
          ...lr((s) => L(13.2 * s, -56.0, 18.2 * s, -56.4, ink, 1.6)),
        );
        break;
      case 'half_rim':
        nodes.push(
          ...([-13.0, 2.2] as const).map((lx) =>
            R(lx, -57.6, 10.8, 7.4, p.paperWhite, ink, 0.85, 2.0, { fillOpacity: 0.14, strokeOpacity: 0.32 }),
          ),
          ...([-11.2, 4.0] as const).map((gx) => L(gx, -56.4, gx + 1.6, -54.8, p.paperWhite, 0.95, true, 0.42)),
          ...lr((s) => P(`M ${13.2 * s} -56.4 Q ${7.6 * s} -59.0 ${2.0 * s} -56.4`, 'none', ink, 2.15, CAP)),
          L(-2.0, -56.2, 2.0, -56.2, ink, 1.55),
          ...lr((s) => L(13.2 * s, -56.4, 18.2 * s, -56.6, ink, 1.35)),
        );
        break;
      case 'sunglasses': {
        const sg = { fillOpacity: 0.9, strokeLinejoin: 'round' } as const;
        nodes.push(
          ...lr((s) => P(`M ${13.4 * s} -57.8 L ${2.2 * s} -57.8 L ${2.5 * s} -52.6 C ${2.8 * s} -50.2 ${12.6 * s} -50.2 ${13.1 * s} -52.6 Z`, ink, ink, 1.5, sg)),
          L(-2.2, -56.2, 2.2, -56.2, ink, 1.85),
          ...lr((s) => L(13.4 * s, -56.6, 18.4 * s, -56.8, ink, 1.55)),
          ...([-10.8, 4.8] as const).map((gx) => L(gx, -56.1, gx + 2.6, -53.2, p.paperWhite, 1.25, true, 0.65)),
        );
        break;
      }
      case 'pearl_earrings':
        nodes.push(...lr((s) => [C(19.4 * s, -50.6, 2.35, p.paperWhite, ink, 1.2), C(19.4 * s - 0.6, -51.2, 0.65, p.coralSoft)]));
        break;
      case 'hoop_earrings':
        nodes.push(...lr((s) => [C(20.4 * s, -50.2, 2.6, 'none', p.ochre, 1.75), C(19.4 * s, -52.5, 0.9, ink)]));
        break;
      case 'drop_earrings':
        nodes.push(
          ...lr((s) => [
            L(19.6 * s, -51.8, 19.6 * s, -49.0, p.ochre, 1.25, true),
            E(19.6 * s, -47.2, 1.75, 2.4, p.paperWhite, ink, 1.1),
            C(19.1 * s, -47.9, 0.55, p.coralSoft),
          ]),
        );
        break;
      case 'ear_stud':
        nodes.push(
          C(-19.5, -52.2, 1.55, p.paperWhite, ink, 1.05),
          C(-19.9, -52.6, 0.48, p.ochre),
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
      case 'hairband':
        nodes.push(
          P('M -18.2 -61.8 C -15.4 -76.2 15.4 -76.2 18.2 -61.8', 'none', ink, 3.6, CAP),
          P('M -18.2 -61.8 C -15.4 -76.2 15.4 -76.2 18.2 -61.8', 'none', p.coral, 2.1, CAP),
          C(12.2, -69.6, 2.1, p.coralSoft, ink, 1.0),
        );
        break;
      default:
        break;
    }
  }

  return nodes;
}
