import type { DioramaSceneSpec } from './avatar-diorama.js';
import {
  SVG_CAP as CAP,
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
import { buildAbacusNode } from './diorama-venues-shared.js';
import { getHabitVisualTier, normalizeHabitTraces } from './habit-traces.js';

/**
 * Cumulative life habit props in non-overlapping dedicated zones across the room.
 */
export function buildHabitTracePropsNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  if (spec.ageStage === 'baby') return [];
  const traces = normalizeHabitTraces(spec.habitTraces);
  const ink = p.ink;
  const nodes: SvgNode[] = [];

  const studyTier = getHabitVisualTier(traces.studyWork);
  if (studyTier >= 1) {
    const bookNodes: SvgNode[] = [
      E(18, 391.5, 15, 3.2, p.faceInk, 0.14),
      R(6, 382, 24, 8, p.slateSoft, ink, 1.3, 1.2),
      R(8, 374, 22, 8, p.coralSoft, ink, 1.3, 1.2),
    ];
    if (studyTier >= 2) {
      bookNodes.push(
        R(7, 366, 23, 8, p.sageSoft, ink, 1.3, 1.2),
        R(9, 358, 20, 8, p.ochreSoft, ink, 1.3, 1.2),
      );
    }
    if (studyTier >= 3) {
      bookNodes.push(
        R(10, 350, 18, 8, p.cardSurface, ink, 1.3, 1.2),
        P('M 17 350 L 17 328 L 24 322', 'none', p.ochre, 1.8, CAP),
        P('M 20 324 L 29 318 L 31 326 Z', p.lamp, ink, 1.3, J),
      );
    }
    nodes.push(G({ 'data-il-habit-prop': `study-${studyTier}` }, bookNodes));
  }

  const finTier =
    spec.financialMood === 'bankruptcy_danger'
      ? 0
      : getHabitVisualTier(traces.financeInvest);
  if (finTier >= 1) {
    const finNodes: SvgNode[] = [
      E(62, 447.5, 18, 3.5, p.faceInk, 0.14),
      R(46, 428, 32, 18, p.ochreSoft, ink, 1.4, 2),
      L(54, 433, 70, 433, ink, 1.5, true),
      C(62, 440, 2.2, p.coral),
    ];
    if (finTier >= 2) {
      finNodes.push(
        E(92, 442, 9, 3.6, p.ochre, ink, 1.2),
        E(92, 437, 9, 3.6, p.ochreSoft, ink, 1.2),
        E(92, 432, 9, 3.6, p.ochre, ink, 1.2),
      );
    }
    if (finTier >= 3) {
      finNodes.push(
        ...(spec.year < 1975
          ? [buildAbacusNode(104, 422, 28, 16, p)]
          : [
              L(108, 446, 114, 416, ink, 1.5),
              L(124, 446, 118, 416, ink, 1.5),
              R(104, 412, 24, 18, p.cardSurface, ink, 1.35, 1.5),
              Y('108,425 113,421 118,423 124,416', p.coral, 1.6),
            ]),
      );
    }
    nodes.push(G({ 'data-il-habit-prop': `finance-${finTier}` }, finNodes));
  }

  const socialTier = getHabitVisualTier(traces.social);
  if (socialTier >= 1) {
    const pinup = (tx: string, fill: string, fillOpacity: number, pin: string) =>
      G(tx, [
        R(0, 0, 24, 28, p.cardSurface, ink, 1.25, 1.5),
        R(3, 3, 18, 16, fill, fillOpacity),
        C(12, 1.5, 1.8, pin),
      ]);
    const socialNodes: SvgNode[] = [
      pinup('translate(674, 114) rotate(-5)', p.coralSoft, 0.65, p.coral),
    ];
    if (socialTier >= 2) {
      socialNodes.push(
        pinup('translate(678, 150) rotate(6)', p.sageSoft, 0.78, p.ochre),
        E(486, 446.5, 18, 4.2, p.faceInk, 0.13),
        E(486, 444.5, 17, 3.6, p.ochreSoft, ink, 1.15),
        R(474, 434, 10, 10, p.coralSoft, ink, 1.25, 1.8),
        R(488, 434, 10, 10, p.sageSoft, ink, 1.25, 1.8),
        G({ 'data-il-pose-motion': 'mug_steam' }, [
          P('M 479 432 Q 478 429 480 427', 'none', p.ochre, 1.0, CAP),
          P('M 493 432 Q 494 429 492 427', 'none', p.ochre, 1.0, CAP),
        ]),
      );
    }
    if (socialTier >= 3) {
      socialNodes.push(pinup('translate(674, 186) rotate(-4)', p.ochreSoft, 0.85, p.coral));
    }
    nodes.push(G({ 'data-il-habit-prop': `social-${socialTier}` }, socialNodes));
  }

  const restTier = getHabitVisualTier(traces.rest);
  if (restTier >= 1) {
    const restNodes: SvgNode[] = [
      E(688, 392.5, 14, 3.0, p.faceInk, 0.14),
      R(676, 376, 24, 15, p.sageSoft, ink, 1.4, 2),
      E(682, 370, 7.5, 4, p.sage, ink, 1.2),
      E(694, 368.5, 7.5, 4, p.sage, ink, 1.2),
    ];
    if (restTier >= 2) {
      restNodes.push(
        E(685, 421, 9.5, 2.5, p.faceInk, 0.14),
        R(678, 404, 14, 16, p.cardSurface, ink, 1.25, 2),
        G({ 'data-il-amb-glow': 'true' }, [
          C(685, 400, 5.2, p.ochre, 0.24),
          P('M 685 397 C 687.5 400 687.5 403 685 403 C 682.5 403 682.5 400 685 397 Z', p.coral),
        ]),
      );
    }
    if (restTier >= 3) {
      restNodes.push(
        R(682, 353, 12, 4, p.windowFrame, ink, 1.1, 1.5),
        L(679, 357, 697, 357, ink, 1.4, true),
        C(688, 344, 15, p.ochre, 0.22),
        C(688, 344, 10, p.ochre, ink, 1.35),
      );
    }
    nodes.push(G({ 'data-il-habit-prop': `rest-${restTier}` }, restNodes));
  }

  const homeTier = getHabitVisualTier(traces.home);
  if (homeTier >= 1) {
    const homeNodes: SvgNode[] = [
      R(12, 124, 22, 8, p.ochreSoft, ink, 1.25, 1.5),
      C(23, 138, 3.4, 'none', p.coral, 1.5),
      L(23, 141.4, 23, 149, p.coral, 1.5, true),
    ];
    if (homeTier >= 2) {
      homeNodes.push(
        R(11, 88, 24, 28, p.cardSurface, ink, 1.35, 2),
        E(23, 102, 5.5, 8.5, p.sageSoft, p.sage, 1.2),
      );
    }
    if (homeTier >= 3) {
      homeNodes.push(
        R(19.5, 177, 7, 4.5, p.windowFrame, ink, 1.0, 1),
        L(17.5, 181.5, 28.5, 181.5, ink, 1.25, true),
        C(23, 170, 12, p.ochre, 0.2),
        C(23, 170, 8, p.ochre, ink, 1.3),
      );
    }
    nodes.push(G({ 'data-il-habit-prop': `home-${homeTier}` }, homeNodes));
  }

  return nodes;
}
