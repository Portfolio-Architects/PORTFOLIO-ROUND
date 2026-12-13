import type {
  AvatarFaceDetailId,
  DioramaAgeStage,
  DioramaFatigueLevel,
  DioramaMoodKind,
} from './avatar-diorama.js';
import { svgEl as el, type DioramaPalette, type SvgNode } from './diorama-svg-primitives.js';

export function buildFaceNodes(
  faceDetail: AvatarFaceDetailId,
  mood: DioramaMoodKind,
  ageStage: DioramaAgeStage,
  hairFill: string,
  hairStroke: string,
  p: DioramaPalette,
  fatigue: DioramaFatigueLevel = 'none',
): SvgNode[] {
  const nodes: SvgNode[] = [];
  const ink = p.faceInk;

  if (faceDetail === 'blush' || ageStage === 'baby') {
    const op = faceDetail === 'blush' ? 0.72 : 0.52;
    nodes.push(
      el('ellipse', { cx: -11.8, cy: -49.8, rx: 3.7, ry: 2.1, fill: p.coralSoft, fillOpacity: op }),
      el('ellipse', { cx: 11.8, cy: -49.8, rx: 3.7, ry: 2.1, fill: p.coralSoft, fillOpacity: op }),
    );
  } else if (
    faceDetail === 'mole' ||
    faceDetail === 'eyelashes' ||
    faceDetail === 'pearl_earrings'
  ) {
    const op = faceDetail === 'eyelashes' ? 0.38 : faceDetail === 'mole' ? 0.36 : 0.3;
    nodes.push(
      el('ellipse', { cx: -11.8, cy: -49.8, rx: 3.0, ry: 1.7, fill: p.coralSoft, fillOpacity: op }),
      el('ellipse', { cx: 11.8, cy: -49.8, rx: 3.0, ry: 1.7, fill: p.coralSoft, fillOpacity: op }),
    );
  }

  // Real-time under-eye dark circles when fatigued or burned out
  if (ageStage !== 'baby' && (fatigue === 'mild' || fatigue === 'heavy')) {
    const circleOp = fatigue === 'heavy' ? 0.42 : 0.24;
    nodes.push(
      el('path', {
        d: 'M -10.2 -50.8 Q -7.2 -49.2 -4.2 -50.8',
        fill: 'none',
        stroke: p.slate,
        strokeOpacity: circleOp,
        strokeWidth: fatigue === 'heavy' ? 1.55 : 1.15,
        strokeLinecap: 'round',
      }),
      el('path', {
        d: 'M 4.2 -50.8 Q 7.2 -49.2 10.2 -50.8',
        fill: 'none',
        stroke: p.slate,
        strokeOpacity: circleOp,
        strokeWidth: fatigue === 'heavy' ? 1.55 : 1.15,
        strokeLinecap: 'round',
      }),
    );
  }

  if (mood === 'joy') {
    nodes.push(
      el('path', { d: 'M -9.8 -53.5 Q -7.2 -57 -4.6 -53.5', fill: 'none', stroke: ink, strokeWidth: 1.8, strokeLinecap: 'round' }),
      el('path', { d: 'M 4.6 -53.5 Q 7.2 -57 9.8 -53.5', fill: 'none', stroke: ink, strokeWidth: 1.8, strokeLinecap: 'round' }),
    );
  } else if (mood === 'tired') {
    nodes.push(
      el('line', { x1: -9.5, y1: -54, x2: -4.8, y2: -53.5, stroke: ink, strokeWidth: 1.8, strokeLinecap: 'round' }),
      el('line', { x1: 4.8, y1: -53.5, x2: 9.5, y2: -54, stroke: ink, strokeWidth: 1.8, strokeLinecap: 'round' }),
    );
  } else {
    nodes.push(
      el('circle', { cx: -7.2, cy: -54.2, r: 2.15, fill: ink }),
      el('circle', { cx: 7.2, cy: -54.2, r: 2.15, fill: ink }),
    );
    if (fatigue === 'none') {
      nodes.push(
        el('circle', { cx: -6.5, cy: -54.9, r: 0.65, fill: p.paperWhite }),
        el('circle', { cx: 7.9, cy: -54.9, r: 0.65, fill: p.paperWhite }),
      );
    }
    const hasEyewear =
      faceDetail === 'glasses' ||
      faceDetail === 'horn_glasses' ||
      faceDetail === 'half_rim' ||
      faceDetail === 'sunglasses';
    const browDy = hasEyewear ? -2.2 : 0;
    if (mood === 'stressed') {
      if (faceDetail !== 'thick_brows') {
        nodes.push(
          el('line', { x1: -10.2, y1: -58.2 + browDy, x2: -5.2, y2: -59.6 + browDy, stroke: ink, strokeWidth: 1.35, strokeLinecap: 'round' }),
          el('line', { x1: 10.2, y1: -58.2 + browDy, x2: 5.2, y2: -59.6 + browDy, stroke: ink, strokeWidth: 1.35, strokeLinecap: 'round' }),
        );
      }
      nodes.push(
        el('path', {
          d: 'M 15.8 -61 C 17.5 -58.2 17.6 -56.4 15.8 -56.4 C 14 -56.4 14.1 -58.2 15.8 -61 Z',
          fill: p.skyClear,
          stroke: ink,
          strokeWidth: 1.1,
        }),
      );
    } else if (mood === 'focused' && faceDetail !== 'thick_brows') {
      nodes.push(
        el('line', { x1: -9.8, y1: -58.8 + browDy, x2: -5.0, y2: -58.8 + browDy, stroke: ink, strokeWidth: 1.25, strokeLinecap: 'round' }),
        el('line', { x1: 5.0, y1: -58.8 + browDy, x2: 9.8, y2: -58.8 + browDy, stroke: ink, strokeWidth: 1.25, strokeLinecap: 'round' }),
      );
    }
  }

  if (fatigue === 'heavy' && mood !== 'stressed' && ageStage !== 'baby') {
    nodes.push(
      el('path', {
        d: 'M 15.4 -60.5 C 16.9 -58.1 17.0 -56.5 15.4 -56.5 C 13.8 -56.5 13.9 -58.1 15.4 -60.5 Z',
        fill: p.skyClear,
        stroke: ink,
        strokeWidth: 1.0,
      }),
    );
  }

  if (ageStage === 'older_adult') {
    nodes.push(
      el('path', { d: 'M -13.2 -53.6 Q -12.3 -53.1 -13.2 -52.6', fill: 'none', stroke: ink, strokeOpacity: 0.34, strokeWidth: 0.9, strokeLinecap: 'round' }),
      el('path', { d: 'M 13.2 -53.6 Q 12.3 -53.1 13.2 -52.6', fill: 'none', stroke: ink, strokeOpacity: 0.34, strokeWidth: 0.9, strokeLinecap: 'round' }),
    );
  } else if (ageStage === 'senior') {
    nodes.push(
      el('path', { d: 'M -13.5 -53.8 Q -12.3 -53 -13.5 -52.2', fill: 'none', stroke: ink, strokeOpacity: 0.58, strokeWidth: 1.05, strokeLinecap: 'round' }),
      el('path', { d: 'M 13.5 -53.8 Q 12.3 -53 13.5 -52.2', fill: 'none', stroke: ink, strokeOpacity: 0.58, strokeWidth: 1.05, strokeLinecap: 'round' }),
      el('path', { d: 'M -7.6 -46.4 Q -6.8 -44.6 -5.8 -44.2', fill: 'none', stroke: ink, strokeOpacity: 0.28, strokeWidth: 0.85, strokeLinecap: 'round' }),
      el('path', { d: 'M 7.6 -46.4 Q 6.8 -44.6 5.8 -44.2', fill: 'none', stroke: ink, strokeOpacity: 0.28, strokeWidth: 0.85, strokeLinecap: 'round' }),
    );
  }

  if (mood === 'stressed') {
    nodes.push(el('path', { d: 'M -3.2 -46.8 Q 0 -49 3.2 -46.8', fill: 'none', stroke: ink, strokeWidth: 1.65, strokeLinecap: 'round' }));
  } else if (mood === 'tired') {
    nodes.push(el('line', { x1: -2.8, y1: -47.2, x2: 2.8, y2: -47.2, stroke: ink, strokeWidth: 1.6, strokeLinecap: 'round' }));
  } else if (mood === 'joy') {
    nodes.push(el('path', { d: 'M -4.2 -48.2 Q 0 -44.2 4.2 -48.2', fill: 'none', stroke: ink, strokeWidth: 1.7, strokeLinecap: 'round' }));
  } else {
    nodes.push(el('path', { d: 'M -3.4 -48 Q 0 -45.3 3.4 -48', fill: 'none', stroke: ink, strokeWidth: 1.65, strokeLinecap: 'round' }));
  }

  switch (faceDetail) {
    case 'glasses':
      nodes.push(
        el('circle', { cx: -7.4, cy: -54.2, r: 5.3, fill: p.paperWhite, fillOpacity: 0.18, stroke: ink, strokeWidth: 1.35 }),
        el('circle', { cx: 7.4, cy: -54.2, r: 5.3, fill: p.paperWhite, fillOpacity: 0.18, stroke: ink, strokeWidth: 1.35 }),
        el('line', { x1: -2.1, y1: -54.2, x2: 2.1, y2: -54.2, stroke: ink, strokeWidth: 1.35 }),
        el('line', { x1: -12.7, y1: -54.6, x2: -17.8, y2: -55.4, stroke: ink, strokeWidth: 1.2 }),
        el('line', { x1: 12.7, y1: -54.6, x2: 17.8, y2: -55.4, stroke: ink, strokeWidth: 1.2 }),
      );
      break;
    case 'horn_glasses':
      nodes.push(
        el('rect', { x: -13.2, y: -58.8, width: 11.2, height: 8.6, rx: 2.6, fill: p.paperWhite, fillOpacity: 0.16, stroke: ink, strokeWidth: 2.0 }),
        el('rect', { x: 2.0, y: -58.8, width: 11.2, height: 8.6, rx: 2.6, fill: p.paperWhite, fillOpacity: 0.16, stroke: ink, strokeWidth: 2.0 }),
        el('line', { x1: -2.0, y1: -55.2, x2: 2.0, y2: -55.2, stroke: ink, strokeWidth: 2.0 }),
        el('line', { x1: -13.2, y1: -56.0, x2: -18.2, y2: -56.4, stroke: ink, strokeWidth: 1.6 }),
        el('line', { x1: 13.2, y1: -56.0, x2: 18.2, y2: -56.4, stroke: ink, strokeWidth: 1.6 }),
      );
      break;
    case 'half_rim':
      nodes.push(
        el('rect', { x: -13.0, y: -57.6, width: 10.8, height: 7.4, rx: 2.0, fill: p.paperWhite, fillOpacity: 0.14, stroke: ink, strokeOpacity: 0.32, strokeWidth: 0.85 }),
        el('rect', { x: 2.2, y: -57.6, width: 10.8, height: 7.4, rx: 2.0, fill: p.paperWhite, fillOpacity: 0.14, stroke: ink, strokeOpacity: 0.32, strokeWidth: 0.85 }),
        el('path', { d: 'M -13.2 -56.4 Q -7.6 -59.0 -2.0 -56.4', fill: 'none', stroke: ink, strokeWidth: 2.15, strokeLinecap: 'round' }),
        el('path', { d: 'M 2.0 -56.4 Q 7.6 -59.0 13.2 -56.4', fill: 'none', stroke: ink, strokeWidth: 2.15, strokeLinecap: 'round' }),
        el('line', { x1: -2.0, y1: -56.2, x2: 2.0, y2: -56.2, stroke: ink, strokeWidth: 1.55 }),
        el('line', { x1: -13.2, y1: -56.4, x2: -18.2, y2: -56.6, stroke: ink, strokeWidth: 1.35 }),
        el('line', { x1: 13.2, y1: -56.4, x2: 18.2, y2: -56.6, stroke: ink, strokeWidth: 1.35 }),
      );
      break;
    case 'sunglasses':
      nodes.push(
        el('path', {
          d: 'M -13.4 -57.8 L -2.2 -57.8 L -2.5 -52.6 C -2.8 -50.2 -12.6 -50.2 -13.1 -52.6 Z',
          fill: ink,
          fillOpacity: 0.9,
          stroke: ink,
          strokeWidth: 1.5,
          strokeLinejoin: 'round',
        }),
        el('path', {
          d: 'M 2.2 -57.8 L 13.4 -57.8 L 13.1 -52.6 C 12.6 -50.2 2.8 -50.2 2.5 -52.6 Z',
          fill: ink,
          fillOpacity: 0.9,
          stroke: ink,
          strokeWidth: 1.5,
          strokeLinejoin: 'round',
        }),
        el('line', { x1: -2.2, y1: -56.2, x2: 2.2, y2: -56.2, stroke: ink, strokeWidth: 1.85 }),
        el('line', { x1: -13.4, y1: -56.6, x2: -18.4, y2: -56.8, stroke: ink, strokeWidth: 1.55 }),
        el('line', { x1: 13.4, y1: -56.6, x2: 18.4, y2: -56.8, stroke: ink, strokeWidth: 1.55 }),
        el('line', { x1: -10.8, y1: -56.1, x2: -8.2, y2: -53.2, stroke: p.paperWhite, strokeOpacity: 0.65, strokeWidth: 1.25, strokeLinecap: 'round' }),
        el('line', { x1: 4.8, y1: -56.1, x2: 7.4, y2: -53.2, stroke: p.paperWhite, strokeOpacity: 0.65, strokeWidth: 1.25, strokeLinecap: 'round' }),
      );
      break;
    case 'thick_brows': {
      const stressed = mood === 'stressed';
      nodes.push(
        el('line', {
          x1: -10.8,
          y1: stressed ? -58.4 : -59.0,
          x2: -4.4,
          y2: stressed ? -59.8 : -59.2,
          stroke: hairStroke,
          strokeWidth: 2.6,
          strokeLinecap: 'round',
        }),
        el('line', {
          x1: 4.4,
          y1: stressed ? -59.8 : -59.2,
          x2: 10.8,
          y2: stressed ? -58.4 : -59.0,
          stroke: hairStroke,
          strokeWidth: 2.6,
          strokeLinecap: 'round',
        }),
      );
      break;
    }
    case 'stubble':
      nodes.push(
        el('path', {
          d: 'M -12.8 -45.2 Q 0 -36.8 12.8 -45.2 Q 0 -41.2 -12.8 -45.2 Z',
          fill: p.inkSoft,
          fillOpacity: 0.26,
        }),
        el('circle', { cx: -7.5, cy: -42.6, r: 0.65, fill: ink, fillOpacity: 0.55 }),
        el('circle', { cx: -4.2, cy: -41.0, r: 0.65, fill: ink, fillOpacity: 0.55 }),
        el('circle', { cx: -1.2, cy: -40.2, r: 0.65, fill: ink, fillOpacity: 0.55 }),
        el('circle', { cx: 1.8, cy: -40.3, r: 0.65, fill: ink, fillOpacity: 0.55 }),
        el('circle', { cx: 4.8, cy: -41.2, r: 0.65, fill: ink, fillOpacity: 0.55 }),
        el('circle', { cx: 7.6, cy: -42.7, r: 0.65, fill: ink, fillOpacity: 0.55 }),
      );
      break;
    case 'mustache':
      nodes.push(
        el('path', {
          d: 'M 0 -50.6 C -2.2 -52.2 -6.2 -51.6 -7.4 -49.4 C -5.0 -48.8 -2.2 -49.2 0 -49.8 C 2.2 -49.2 5.0 -48.8 7.4 -49.4 C 6.2 -51.6 2.2 -52.2 0 -50.6 Z',
          fill: hairFill,
          stroke: hairStroke,
          strokeWidth: 0.95,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'beard':
      nodes.push(
        el('path', {
          d: 'M -12.0 -44.2 C -11.0 -38.8 -5.4 -36.6 0 -36.6 C 5.4 -36.6 11.0 -38.8 12.0 -44.2 C 8.8 -42.0 4.6 -41.1 0 -41.1 C -4.6 -41.1 -8.8 -42.0 -12.0 -44.2 Z',
          fill: hairFill,
          stroke: hairStroke,
          strokeWidth: 1.3,
          strokeLinejoin: 'round',
        }),
      );
      break;
    case 'eyelashes':
      nodes.push(
        el('path', {
          d: mood === 'joy' ? 'M -9.6 -54.0 Q -11.6 -55.4 -12.4 -57.0' : 'M -9.0 -55.2 Q -11.2 -56.4 -12.2 -57.8',
          fill: 'none',
          stroke: ink,
          strokeWidth: 1.3,
          strokeLinecap: 'round',
        }),
        el('path', {
          d: mood === 'joy' ? 'M -9.8 -53.2 Q -11.6 -53.6 -12.4 -54.5' : 'M -9.2 -54.0 Q -11.1 -54.4 -12.0 -55.1',
          fill: 'none',
          stroke: ink,
          strokeWidth: 1.15,
          strokeLinecap: 'round',
        }),
        el('path', {
          d: mood === 'joy' ? 'M 9.6 -54.0 Q 11.6 -55.4 12.4 -57.0' : 'M 9.0 -55.2 Q 11.2 -56.4 12.2 -57.8',
          fill: 'none',
          stroke: ink,
          strokeWidth: 1.3,
          strokeLinecap: 'round',
        }),
        el('path', {
          d: mood === 'joy' ? 'M 9.8 -53.2 Q 11.6 -53.6 12.4 -54.5' : 'M 9.2 -54.0 Q 11.1 -54.4 12.0 -55.1',
          fill: 'none',
          stroke: ink,
          strokeWidth: 1.15,
          strokeLinecap: 'round',
        }),
      );
      break;
    case 'pearl_earrings':
      nodes.push(
        el('circle', { cx: -19.4, cy: -50.6, r: 2.35, fill: p.paperWhite, stroke: ink, strokeWidth: 1.2 }),
        el('circle', { cx: -20.0, cy: -51.2, r: 0.65, fill: p.coralSoft }),
        el('circle', { cx: 19.4, cy: -50.6, r: 2.35, fill: p.paperWhite, stroke: ink, strokeWidth: 1.2 }),
        el('circle', { cx: 18.8, cy: -51.2, r: 0.65, fill: p.coralSoft }),
      );
      break;
    case 'hoop_earrings':
      nodes.push(
        el('circle', { cx: -19.8, cy: -49.4, r: 3.1, fill: 'none', stroke: p.ochre, strokeWidth: 1.85 }),
        el('circle', { cx: -19.2, cy: -52.2, r: 0.9, fill: ink }),
        el('circle', { cx: 19.8, cy: -49.4, r: 3.1, fill: 'none', stroke: p.ochre, strokeWidth: 1.85 }),
        el('circle', { cx: 19.2, cy: -52.2, r: 0.9, fill: ink }),
      );
      break;
    case 'hairpin':
      nodes.push(
        el('g', { transform: 'translate(11.6, -62.2) rotate(18)' }, [
          el('rect', { x: -4.8, y: -1.7, width: 9.6, height: 3.4, rx: 1.7, fill: p.coral, stroke: ink, strokeWidth: 1.1 }),
          el('circle', { cx: -2.0, cy: 0, r: 0.9, fill: p.paperWhite }),
          el('circle', { cx: 1.3, cy: 0, r: 0.9, fill: p.paperWhite }),
        ]),
      );
      break;
    case 'bandaid':
      nodes.push(
        el('g', { transform: 'translate(12.0, -49.5) rotate(-12)' }, [
          el('rect', { x: -4.4, y: -1.8, width: 8.8, height: 3.6, rx: 1.4, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.0 }),
          el('rect', { x: -1.6, y: -1.5, width: 3.2, height: 3.0, fill: p.paperWhite, stroke: ink, strokeWidth: 0.7 }),
          el('circle', { cx: -2.9, cy: 0, r: 0.45, fill: ink }),
          el('circle', { cx: 2.9, cy: 0, r: 0.45, fill: ink }),
        ]),
      );
      break;
    case 'freckles':
      nodes.push(
        el('circle', { cx: -12.8, cy: -50.2, r: 0.9, fill: p.ochre }),
        el('circle', { cx: -10.5, cy: -49.2, r: 0.85, fill: p.ochre }),
        el('circle', { cx: -13.4, cy: -48.4, r: 0.85, fill: p.ochre }),
        el('circle', { cx: 12.8, cy: -50.2, r: 0.9, fill: p.ochre }),
        el('circle', { cx: 10.5, cy: -49.2, r: 0.85, fill: p.ochre }),
        el('circle', { cx: 13.4, cy: -48.4, r: 0.85, fill: p.ochre }),
      );
      break;
    case 'mole':
      nodes.push(el('circle', { cx: 9.8, cy: -49.6, r: 1.15, fill: ink }));
      break;
    case 'blush':
    case 'none':
      break;
  }

  return nodes;
}
