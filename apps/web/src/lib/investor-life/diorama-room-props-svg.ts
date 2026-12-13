import type { DioramaSceneSpec } from './avatar-diorama.js';
import { svgEl as el, type DioramaPalette, type SvgNode } from './diorama-svg-primitives.js';

/**
 * Left wall decor reflecting Asset Tier & Investment Stance (Axis 2).
 */
export function buildAssetStanceWallNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const ink = p.ink;
  const nodes: SvgNode[] = [];

  if (spec.ageStage === 'baby') {
    // Cozy nursery mobile / warm pastel clouds framed on left wall
    nodes.push(
      el('g', { transform: 'translate(54, 92)' }, [
        el('rect', { x: 0, y: 0, width: 88, height: 64, rx: 3, fill: p.cardSurface, stroke: ink, strokeWidth: 1.8 }),
        el('circle', { cx: 28, cy: 26, r: 10, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.2 }),
        el('path', { d: 'M 40 44 C 45 34 62 34 68 44 C 75 44 75 52 66 52 L 42 52 Z', fill: p.skyClear, stroke: ink, strokeWidth: 1.2 }),
      ]),
    );
    return nodes;
  }

  if (spec.stanceId === 'real_estate' || spec.housing === 'owner') {
    // Framed House Key + Architectural Floorplan Blueprint
    nodes.push(
      el('g', { transform: 'translate(48, 86)' }, [
        el('rect', { x: 0, y: 0, width: 96, height: 66, rx: 2, fill: p.cardSurface, stroke: ink, strokeWidth: 1.8 }),
        el('rect', { x: 8, y: 8, width: 80, height: 50, fill: p.slateSoft, fillOpacity: 0.45, stroke: p.slate, strokeWidth: 1.1 }),
        // Architectural floorplan lines
        el('line', { x1: 8, y1: 32, x2: 52, y2: 32, stroke: p.slate, strokeWidth: 1.1 }),
        el('line', { x1: 52, y1: 8, x2: 52, y2: 58, stroke: p.slate, strokeWidth: 1.1 }),
        // Coral house key badge
        el('circle', { cx: 26, cy: 20, r: 6, fill: 'none', stroke: p.coral, strokeWidth: 2.0 }),
        el('line', { x1: 32, y1: 20, x2: 46, y2: 20, stroke: p.coral, strokeWidth: 2.0, strokeLinecap: 'round' }),
        el('line', { x1: 40, y1: 20, x2: 40, y2: 26, stroke: p.coral, strokeWidth: 1.7, strokeLinecap: 'round' }),
        el('line', { x1: 44, y1: 20, x2: 44, y2: 24, stroke: p.coral, strokeWidth: 1.7, strokeLinecap: 'round' }),
      ]),
    );
  } else if (spec.stanceId === 'aggressive' || spec.career === 'fulltime_trader') {
    // Wall live market ticker screen
    nodes.push(
      el('g', { transform: 'translate(44, 86)' }, [
        el('rect', { x: 0, y: 0, width: 104, height: 68, rx: 3, fill: p.faceInk, stroke: ink, strokeWidth: 1.8 }),
        el('rect', { x: 5, y: 5, width: 94, height: 58, rx: 1.5, fill: p.slate, fillOpacity: 0.35 }),
        el('polyline', {
          points: '12,48 28,36 42,42 58,22 74,28 92,14',
          fill: 'none',
          stroke: p.coral,
          strokeWidth: 2.3,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        el('line', { x1: 12, y1: 54, x2: 42, y2: 54, stroke: p.sage, strokeWidth: 2.2, strokeLinecap: 'round' }),
        el('line', { x1: 52, y1: 54, x2: 88, y2: 54, stroke: p.ochre, strokeWidth: 2.2, strokeLinecap: 'round' }),
      ]),
    );
  } else if (spec.stanceId === 'compound' || spec.netWorthMan >= 15_000) {
    // Compound growth chart artwork in wooden frame
    nodes.push(
      el('g', { transform: 'translate(48, 86)' }, [
        el('rect', { x: 0, y: 0, width: 96, height: 66, rx: 2, fill: p.cardSurface, stroke: ink, strokeWidth: 1.8 }),
        el('line', { x1: 12, y1: 52, x2: 84, y2: 52, stroke: p.inkSoft, strokeWidth: 1.2 }),
        el('path', {
          d: 'M 14 48 Q 42 46 60 32 T 84 14',
          fill: 'none',
          stroke: p.coral,
          strokeWidth: 2.4,
          strokeLinecap: 'round',
        }),
        el('circle', { cx: 84, cy: 14, r: 3.2, fill: p.coral }),
      ]),
    );
  } else if (spec.stanceId === 'saver') {
    // Minimalist round wall clock + tidy framed certificate
    nodes.push(
      el('g', { transform: 'translate(68, 92)' }, [
        el('circle', { cx: 28, cy: 28, r: 24, fill: p.cardSurface, stroke: ink, strokeWidth: 1.9 }),
        el('line', { x1: 28, y1: 28, x2: 28, y2: 14, stroke: ink, strokeWidth: 1.8, strokeLinecap: 'round' }),
        el('line', { x1: 28, y1: 28, x2: 39, y2: 28, stroke: p.coral, strokeWidth: 1.7, strokeLinecap: 'round' }),
        el('circle', { cx: 28, cy: 28, r: 2.2, fill: ink }),
      ]),
    );
  } else {
    // Calm warm editorial framed mountain/sun print
    nodes.push(
      el('g', { transform: 'translate(52, 90)' }, [
        el('rect', { x: 0, y: 0, width: 88, height: 62, rx: 2, fill: p.cardSurface, stroke: ink, strokeWidth: 1.7 }),
        el('circle', { cx: 64, cy: 20, r: 7, fill: p.ochreSoft }),
        el('path', { d: 'M 8 52 L 32 28 L 52 44 L 68 32 L 80 52 Z', fill: p.sageSoft, stroke: ink, strokeWidth: 1.2, strokeLinejoin: 'round' }),
      ]),
    );
  }

  // Tech / Founder whiteboard directly under or beside left wall frame
  if (spec.career === 'tech_it' || spec.career === 'startup_founder') {
    nodes.push(
      el('g', { transform: 'translate(46, 166)' }, [
        el('rect', { x: 0, y: 0, width: 100, height: 52, rx: 2, fill: p.paperWhite, stroke: ink, strokeWidth: 1.6 }),
        el('rect', { x: 10, y: 10, width: 16, height: 14, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.0 }),
        el('rect', { x: 32, y: 10, width: 16, height: 14, fill: p.coralSoft, stroke: ink, strokeWidth: 1.0 }),
        el('rect', { x: 54, y: 10, width: 16, height: 14, fill: p.sageSoft, stroke: ink, strokeWidth: 1.0 }),
        el('polyline', { points: '12,40 34,34 56,38 86,28', fill: 'none', stroke: p.slate, strokeWidth: 1.6, strokeLinecap: 'round' }),
      ]),
    );
  }

  return nodes;
}

/**
 * Right wall decor reflecting Family / Relationships vs Solo Studio (Axis 4).
 */
export function buildFamilyWallNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const ink = p.ink;
  const nodes: SvgNode[] = [];
  const hasFamilyPhoto = spec.hasPartnerInHome || spec.hasYoungChild || spec.hasAdultChild;

  if (hasFamilyPhoto) {
    const hasChild = spec.hasYoungChild || spec.hasAdultChild;
    const memberCount = 1 + (spec.hasPartnerInHome ? 1 : 0) + (hasChild ? 1 : 0);
    const isSingleParentWithChild = !spec.hasPartnerInHome && hasChild;
    const leftCx = memberCount >= 3 ? 28 : isSingleParentWithChild ? 35 : 34;
    const leftShoulderPath =
      memberCount >= 3
        ? 'M 19 52 C 19 38 37 38 37 52 Z'
        : isSingleParentWithChild
          ? 'M 25 52 C 25 38 45 38 45 52 Z'
          : 'M 24 52 C 24 38 44 38 44 52 Z';
    nodes.push(
      el('g', { transform: 'translate(574, 88)' }, [
        el('rect', { x: 0, y: 0, width: 92, height: 64, rx: 2, fill: p.cardSurface, stroke: ink, strokeWidth: 1.8 }),
        el('rect', {
          x: 6,
          y: 6,
          width: 80,
          height: 52,
          fill: p.ochreSoft,
          fillOpacity: 0.5,
          stroke: p.ochre,
          strokeOpacity: 0.36,
          strokeWidth: 0.85,
        }),
        // Left figure
        el('circle', { cx: leftCx, cy: 26, r: 7, fill: p.skin, stroke: ink, strokeWidth: 1.2 }),
        el('path', {
          d: leftShoulderPath,
          fill: p.slateSoft,
          stroke: ink,
          strokeWidth: 1.2,
        }),
        // Partner figure
        ...(spec.hasPartnerInHome
          ? [
              el('circle', { cx: memberCount >= 3 ? 62 : 58, cy: 27, r: 6.8, fill: p.skin, stroke: ink, strokeWidth: 1.2 }),
              el('path', {
                d: memberCount >= 3 ? 'M 53 52 C 53 39 71 39 71 52 Z' : 'M 48 52 C 48 39 68 39 68 52 Z',
                fill: p.coralSoft,
                stroke: ink,
                strokeWidth: 1.2,
              }),
            ]
          : []),
        // Child figure (center in 3-member family, balanced right side in single-parent portrait)
        ...(hasChild
          ? isSingleParentWithChild
            ? [
                el('circle', { cx: 59, cy: 31, r: 5.8, fill: p.skin, stroke: ink, strokeWidth: 1.15 }),
                el('path', { d: 'M 51 52 C 51 40.5 67 40.5 67 52 Z', fill: p.sageSoft, stroke: ink, strokeWidth: 1.15 }),
              ]
            : [
                el('circle', { cx: 45, cy: 36, r: 5.2, fill: p.skin, stroke: ink, strokeWidth: 1.15 }),
                el('path', { d: 'M 38 52 C 38 43 52 43 52 52 Z', fill: p.sageSoft, stroke: ink, strokeWidth: 1.15 }),
              ]
          : []),
      ]),
    );

    // Extra grandchild / adult family frame for older_adult & senior parents
    if (spec.hasAdultChild && (spec.ageStage === 'older_adult' || spec.ageStage === 'senior' || spec.ageStage === 'bio_longevity')) {
      nodes.push(
        el('g', { transform: 'translate(590, 162)' }, [
          el('rect', { x: 0, y: 0, width: 60, height: 42, rx: 2, fill: p.cardSurface, stroke: p.ochre, strokeWidth: 1.8 }),
          el('rect', {
            x: 5,
            y: 5,
            width: 50,
            height: 32,
            fill: p.ochreSoft,
            fillOpacity: 0.5,
            stroke: p.ochre,
            strokeOpacity: 0.4,
            strokeWidth: 0.85,
          }),
          // Adult child figure (left)
          el('circle', { cx: 21, cy: 17, r: 4.8, fill: p.skin, stroke: ink, strokeWidth: 1.15 }),
          el('path', { d: 'M 12 34 C 12 22.5 30 22.5 30 34 Z', fill: p.sageSoft, stroke: ink, strokeWidth: 1.15 }),
          // Grandchild figure (right)
          el('circle', { cx: 41, cy: 21, r: 3.9, fill: p.skin, stroke: ink, strokeWidth: 1.1 }),
          el('path', { d: 'M 34 34 C 34 25.5 48 25.5 48 34 Z', fill: p.coralSoft, stroke: ink, strokeWidth: 1.1 }),
        ]),
      );
    }
  } else {
    // Solo / Youth wall shelf with books, vinyl/trophy or small plant
    nodes.push(
      el('g', { transform: 'translate(572, 118)' }, [
        el('rect', { x: 0, y: 24, width: 96, height: 7, rx: 1.5, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.6 }),
        el('rect', { x: 10, y: 4, width: 10, height: 20, fill: p.slateSoft, stroke: ink, strokeWidth: 1.2 }),
        el('rect', { x: 22, y: 7, width: 9, height: 17, fill: p.coralSoft, stroke: ink, strokeWidth: 1.2 }),
        el('rect', { x: 33, y: 2, width: 10, height: 22, fill: p.sageSoft, stroke: ink, strokeWidth: 1.2 }),
        el('circle', { cx: 70, cy: 13, r: 10, fill: p.faceInk, fillOpacity: 0.78, stroke: ink, strokeWidth: 1.2 }),
        el('circle', { cx: 70, cy: 13, r: 3.2, fill: p.coral }),
      ]),
    );
  }

  return nodes;
}

/**
 * Left Furniture & Workspace Zone reflecting Career & Age Stage (Axis 1).
 */
export function buildCareerWorkspaceNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const ink = p.ink;
  const sw = 1.9;
  const nodes: SvgNode[] = [];

  if (spec.ageStage === 'baby') {
    // Nursery toy blocks, plush bear & open picture book
    nodes.push(
      el('g', { transform: 'translate(48, 306)' }, [
        el('ellipse', { cx: 76, cy: 62, rx: 74, ry: 18, fill: p.ochreSoft, fillOpacity: 0.72, stroke: ink, strokeWidth: 1.4 }),
        el('rect', { x: 18, y: 30, width: 26, height: 26, rx: 3, fill: p.coralSoft, stroke: ink, strokeWidth: sw }),
        el('rect', { x: 48, y: 30, width: 26, height: 26, rx: 3, fill: p.sageSoft, stroke: ink, strokeWidth: sw }),
        el('rect', { x: 33, y: 4, width: 26, height: 26, rx: 3, fill: p.ochreSoft, stroke: ink, strokeWidth: sw }),
        // Open picture book
        el('path', { d: 'M 86 52 Q 102 44 116 52 Q 130 44 146 52 L 142 62 Q 130 55 116 62 Q 102 55 90 62 Z', fill: p.cardSurface, stroke: ink, strokeWidth: 1.6 }),
      ]),
    );
    return nodes;
  }

  if (spec.ageStage === 'child' || spec.ageStage === 'teen') {
    // Study desk + books + piggy bank + globe/trophy
    nodes.push(
      el('g', { transform: 'translate(38, 258)' }, [
        el('rect', { x: 0, y: 58, width: 158, height: 12, rx: 2, fill: p.ochreSoft, stroke: ink, strokeWidth: sw }),
        el('rect', { x: 12, y: 70, width: 10, height: 64, fill: p.wallAlt, stroke: ink, strokeWidth: 1.7 }),
        el('rect', { x: 136, y: 70, width: 10, height: 64, fill: p.wallAlt, stroke: ink, strokeWidth: 1.7 }),
        // Stacked study books
        el('rect', { x: 14, y: 44, width: 42, height: 14, rx: 1.5, fill: p.slateSoft, stroke: ink, strokeWidth: 1.5 }),
        el('rect', { x: 18, y: 32, width: 36, height: 12, rx: 1.5, fill: p.sageSoft, stroke: ink, strokeWidth: 1.5 }),
        // Piggy bank (coral glow if saving habit)
        el('ellipse', { cx: 88, cy: 46, rx: 18, ry: 12.5, fill: spec.hasSavingHabit ? p.coralSoft : p.cardSurface, stroke: ink, strokeWidth: 1.6 }),
        el('circle', { cx: 104, cy: 46, r: 4, fill: spec.hasSavingHabit ? p.coralSoft : p.cardSurface, stroke: ink, strokeWidth: 1.4 }),
        el('line', { x1: 83, y1: 36.5, x2: 93, y2: 36.5, stroke: p.faceInk, strokeWidth: 1.8, strokeLinecap: 'round' }),
        el('circle', { cx: 96, cy: 43, r: 1.6, fill: p.faceInk }),
        // Globe or trophy when literacy/career is strong
        ...(spec.literacyStat >= 48 || spec.careerStat >= 52
          ? [
              el('circle', { cx: 132, cy: 36, r: 13, fill: p.skyClear, stroke: ink, strokeWidth: 1.5 }),
              el('path', { d: 'M 124 34 Q 132 28 140 36 Q 132 42 124 34 Z', fill: p.sageSoft }),
              el('path', { d: 'M 124 52 L 140 52 M 132 49 L 132 58', stroke: ink, strokeWidth: 1.6, strokeLinecap: 'round' }),
            ]
          : []),
      ]),
    );
    return nodes;
  }

  if (spec.ageStage === 'senior' || spec.ageStage === 'bio_longevity' || spec.career === 'retired') {
    // Cozy round tea table + teapot + books (or bio console in bio_sanctuary)
    if (spec.roomTier === 'bio_sanctuary') {
      nodes.push(
        el('g', { transform: 'translate(42, 266)' }, [
          el('rect', { x: 8, y: 54, width: 140, height: 11, rx: 5, fill: p.sageSoft, stroke: ink, strokeWidth: sw }),
          el('line', { x1: 30, y1: 65, x2: 30, y2: 126, stroke: ink, strokeWidth: 2.0 }),
          el('line', { x1: 126, y1: 65, x2: 126, y2: 126, stroke: ink, strokeWidth: 2.0 }),
          el('rect', { x: 26, y: 12, width: 68, height: 38, rx: 6, fill: p.skyBio, fillOpacity: 0.85, stroke: p.sage, strokeWidth: 1.8 }),
          el('path', { d: 'M 36 32 Q 48 18 60 32 T 84 26', fill: 'none', stroke: p.coral, strokeWidth: 2.0, strokeLinecap: 'round' }),
          el('circle', { cx: 116, cy: 38, r: 12, fill: p.paperWhite, stroke: p.sage, strokeWidth: 1.5 }),
        ]),
      );
    } else {
      nodes.push(
        el('g', { transform: 'translate(44, 286)' }, [
          el('ellipse', { cx: 74, cy: 48, rx: 68, ry: 14, fill: p.ochreSoft, stroke: ink, strokeWidth: sw }),
          el('rect', { x: 67, y: 62, width: 14, height: 48, fill: p.wallAlt, stroke: ink, strokeWidth: 1.7 }),
          el('ellipse', { cx: 74, cy: 110, rx: 32, ry: 7, fill: p.wallAlt, stroke: ink, strokeWidth: 1.6 }),
          // Ceramic teapot & cups
          el('ellipse', { cx: 56, cy: 36, rx: 14, ry: 11, fill: p.sageSoft, stroke: ink, strokeWidth: 1.6 }),
          el('path', { d: 'M 42 36 C 35 32 35 42 42 40', fill: 'none', stroke: ink, strokeWidth: 1.5 }),
          el('path', { d: 'M 70 34 L 78 28', fill: 'none', stroke: ink, strokeWidth: 1.7, strokeLinecap: 'round' }),
          el('rect', { x: 88, y: 34, width: 12, height: 11, rx: 2, fill: p.cardSurface, stroke: ink, strokeWidth: 1.4 }),
          el('rect', { x: 106, y: 34, width: 12, height: 11, rx: 2, fill: p.coralSoft, stroke: ink, strokeWidth: 1.4 }),
        ]),
      );
    }
    return nodes;
  }

  // Working adult desks specialized by career & era
  const deskTopY = 58;
  const deskBase: SvgNode[] = [
    el('rect', { x: 0, y: deskTopY, width: 170, height: 12, rx: 2, fill: p.ochreSoft, stroke: ink, strokeWidth: sw }),
    el('rect', { x: 10, y: deskTopY + 12, width: 12, height: 64, fill: p.wallAlt, stroke: ink, strokeWidth: 1.7 }),
    el('rect', { x: 148, y: deskTopY + 12, width: 12, height: 64, fill: p.wallAlt, stroke: ink, strokeWidth: 1.7 }),
  ];

  let hardware: SvgNode[];
  if (spec.career === 'fulltime_trader') {
    // Triple chart monitor trading desk (elevated slightly so desk surface stays uncluttered)
    hardware = [
      el('rect', { x: 10, y: 10, width: 44, height: 32, rx: 2, fill: p.cardSurface, stroke: ink, strokeWidth: 1.7 }),
      el('polyline', { points: '16,34 26,24 36,30 48,16', fill: 'none', stroke: p.sage, strokeWidth: 1.9, strokeLinecap: 'round' }),
      el('rect', { x: 58, y: 4, width: 52, height: 38, rx: 2, fill: p.cardSurface, stroke: ink, strokeWidth: 1.8 }),
      el('polyline', { points: '65,34 76,20 88,26 102,12', fill: 'none', stroke: spec.netWorthMan < 0 ? p.coral : p.sage, strokeWidth: 2.1, strokeLinecap: 'round' }),
      el('rect', { x: 114, y: 10, width: 44, height: 32, rx: 2, fill: p.cardSurface, stroke: ink, strokeWidth: 1.7 }),
      el('polyline', { points: '120,20 132,30 142,22 152,34', fill: 'none', stroke: p.coral, strokeWidth: 1.9, strokeLinecap: 'round' }),
      el('rect', { x: 76, y: 42, width: 16, height: 16, fill: ink }),
    ];
  } else if (spec.career === 'tech_it' || spec.career === 'startup_founder') {
    // Dual studio monitors + coffee mug (replaced by takeaway cups when strained)
    hardware = [
      el('rect', { x: 16, y: 12, width: 58, height: 38, rx: 2.5, fill: p.cardSurface, stroke: ink, strokeWidth: 1.75 }),
      el('line', { x1: 24, y1: 24, x2: 52, y2: 24, stroke: p.sage, strokeWidth: 2.0, strokeLinecap: 'round' }),
      el('line', { x1: 24, y1: 32, x2: 64, y2: 32, stroke: p.slate, strokeWidth: 2.0, strokeLinecap: 'round' }),
      el('line', { x1: 24, y1: 40, x2: 46, y2: 40, stroke: p.coral, strokeWidth: 2.0, strokeLinecap: 'round' }),
      el('rect', { x: 80, y: 14, width: 52, height: 36, rx: 2.5, fill: p.skyBio, fillOpacity: 0.72, stroke: ink, strokeWidth: 1.75 }),
      el('polyline', { points: '88,40 98,28 110,34 124,22', fill: 'none', stroke: p.coral, strokeWidth: 1.9, strokeLinecap: 'round' }),
      el('rect', { x: 40, y: 50, width: 10, height: 8, fill: ink }),
      el('rect', { x: 101, y: 50, width: 10, height: 8, fill: ink }),
      ...(!spec.isStrainedRoom
        ? [el('rect', { x: 142, y: 42, width: 14, height: 16, rx: 2, fill: p.coralSoft, stroke: ink, strokeWidth: 1.5 })]
        : []),
    ];
  } else if (spec.career === 'freelancer') {
    // Craft / creator workbench with lamp, sketchbook & tool jar
    hardware = [
      el('path', { d: 'M 22 58 L 28 24 L 46 18', fill: 'none', stroke: ink, strokeWidth: 2.0, strokeLinecap: 'round' }),
      el('path', { d: 'M 38 22 L 54 12 L 60 22 Z', fill: p.ochreSoft, stroke: ink, strokeWidth: 1.6, strokeLinejoin: 'round' }),
      el('rect', { x: 52, y: 44, width: 54, height: 14, rx: 1.5, fill: p.paperWhite, stroke: ink, strokeWidth: 1.5 }),
      el('rect', { x: 118, y: 34, width: 18, height: 24, rx: 2, fill: p.sageSoft, stroke: ink, strokeWidth: 1.5 }),
      el('line', { x1: 123, y1: 20, x2: 125, y2: 34, stroke: p.coral, strokeWidth: 2.2, strokeLinecap: 'round' }),
      el('line', { x1: 130, y1: 22, x2: 129, y2: 34, stroke: p.slate, strokeWidth: 2.2, strokeLinecap: 'round' }),
    ];
  } else if (spec.year < 1985) {
    // Historic abacus, ledger book & desk lamp
    hardware = [
      el('rect', { x: 16, y: 38, width: 54, height: 20, rx: 2, fill: p.ochre, fillOpacity: 0.5, stroke: ink, strokeWidth: 1.6 }),
      el('line', { x1: 22, y1: 45, x2: 64, y2: 45, stroke: ink, strokeWidth: 1.2 }),
      el('line', { x1: 22, y1: 51, x2: 64, y2: 51, stroke: ink, strokeWidth: 1.2 }),
      el('rect', { x: 82, y: 44, width: 46, height: 14, rx: 1.5, fill: p.cardSurface, stroke: ink, strokeWidth: 1.5 }),
      ...(!spec.isStrainedRoom
        ? [el('rect', { x: 138, y: 38, width: 14, height: 20, rx: 2, fill: p.sageSoft, stroke: ink, strokeWidth: 1.4 })]
        : []),
    ];
  } else if (spec.year < 2005) {
    // Classic CRT PC + document stack
    hardware = [
      el('rect', { x: 22, y: 12, width: 54, height: 38, rx: 3, fill: p.wallAlt, stroke: ink, strokeWidth: 1.75 }),
      el('rect', { x: 29, y: 19, width: 40, height: 24, rx: 1.5, fill: p.slateSoft, stroke: ink, strokeWidth: 1.3 }),
      el('rect', { x: 38, y: 50, width: 22, height: 8, fill: ink }),
      el('rect', { x: 90, y: 42, width: 38, height: 16, rx: 1.5, fill: p.cardSurface, stroke: ink, strokeWidth: 1.5 }),
      ...(!spec.isStrainedRoom
        ? [el('rect', { x: 140, y: 42, width: 14, height: 16, rx: 2, fill: p.coralSoft, stroke: ink, strokeWidth: 1.4 })]
        : []),
    ];
  } else {
    // Office / Professional desk with laptop, filing binders & mug (replaced by takeaway cups when strained)
    hardware = [
      el('rect', { x: 20, y: 16, width: 64, height: 36, rx: 2.5, fill: p.cardSurface, stroke: ink, strokeWidth: 1.75 }),
      el('polyline', {
        points: '28,42 40,34 52,37 74,24',
        fill: 'none',
        stroke: spec.netWorthMan < 0 ? p.coral : p.sage,
        strokeWidth: 2.0,
        strokeLinecap: 'round',
      }),
      el('line', { x1: 14, y1: 55, x2: 90, y2: 55, stroke: ink, strokeWidth: 2.6, strokeLinecap: 'round' }),
      // Neat upright binders on right side of desk
      el('rect', { x: 100, y: 26, width: 12, height: 32, fill: p.slateSoft, stroke: ink, strokeWidth: 1.4 }),
      el('rect', { x: 114, y: 28, width: 12, height: 30, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.4 }),
      ...(!spec.isStrainedRoom
        ? [el('rect', { x: 140, y: 42, width: 14, height: 16, rx: 2, fill: p.coralSoft, stroke: ink, strokeWidth: 1.4 })]
        : []),
    ];
  }

  // Stacked takeaway coffee cups on open right desk edge when strained/burned out (Axis 3 live reaction)
  const stressDeskCups: SvgNode[] = spec.isStrainedRoom
    ? [
        el('path', { d: 'M 134 45 L 136 58 L 146 58 L 148 45 Z', fill: p.ochreSoft, stroke: ink, strokeWidth: 1.3 }),
        el('path', { d: 'M 150 43 L 152 58 L 162 58 L 164 43 Z', fill: p.paperWhite, stroke: ink, strokeWidth: 1.3 }),
      ]
    : [];

  nodes.push(
    el('g', { transform: 'translate(34, 258)' }, [...deskBase, ...hardware, ...stressDeskCups]),
  );

  return nodes;
}

/**
 * Right Furniture Zone reflecting Room Tier, Stance, and Health/Stress (Axes 2 & 3).
 */
export function buildRightFurnitureAndWellnessNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
): SvgNode[] {
  const ink = p.ink;
  const sw = 1.9;
  const nodes: SvgNode[] = [];
  const leafFill = spec.isStrainedRoom ? p.ochreSoft : p.sage;

  if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(
      el('g', { transform: 'translate(556, 224)' }, [
        el('path', { d: 'M 12 162 L 12 68 C 12 24 102 24 102 68 L 102 162 Z', fill: p.sageSoft, fillOpacity: 0.56, stroke: ink, strokeWidth: sw }),
        el('path', { d: 'M 57 156 L 57 74', stroke: p.sage, strokeWidth: 2.8, strokeLinecap: 'round' }),
        el('ellipse', { cx: 42, cy: 102, rx: 14, ry: 7.5, fill: leafFill, stroke: ink, strokeWidth: 1.4 }),
        el('ellipse', { cx: 72, cy: 88, rx: 14, ry: 7.5, fill: leafFill, stroke: ink, strokeWidth: 1.4 }),
        el('ellipse', { cx: 57, cy: 66, rx: 12, ry: 7, fill: leafFill, stroke: ink, strokeWidth: 1.4 }),
        el('line', { x1: 4, y1: 162, x2: 110, y2: 162, stroke: ink, strokeWidth: 2.4, strokeLinecap: 'round' }),
      ]),
    );
  } else if (spec.roomTier === 'penthouse_estate' || spec.netWorthMan >= 60_000) {
    // Tall brass floor lamp + large indoor monstera tree (clear of panoramic curtain right edge)
    nodes.push(
      el('g', { transform: 'translate(556, 206)' }, [
        el('line', { x1: 30, y1: 40, x2: 30, y2: 180, stroke: ink, strokeWidth: 2.4 }),
        el('line', { x1: 12, y1: 180, x2: 48, y2: 180, stroke: ink, strokeWidth: 2.4, strokeLinecap: 'round' }),
        el('path', { d: 'M 8 44 L 18 14 L 42 14 L 52 44 Z', fill: p.ochreSoft, stroke: ink, strokeWidth: sw, strokeLinejoin: 'round' }),
        // Large indoor plant pot
        el('path', { d: 'M 72 138 L 116 138 L 108 180 L 80 180 Z', fill: p.coralSoft, stroke: ink, strokeWidth: sw, strokeLinejoin: 'round' }),
        el('line', { x1: 94, y1: 138, x2: 94, y2: 74, stroke: ink, strokeWidth: 2.2 }),
        el('ellipse', { cx: 78, cy: 104, rx: 16, ry: 9.5, fill: leafFill, stroke: ink, strokeWidth: 1.5 }),
        el('ellipse', { cx: 110, cy: 94, rx: 16, ry: 9.5, fill: leafFill, stroke: ink, strokeWidth: 1.5 }),
        el('ellipse', { cx: 94, cy: 68, rx: 15, ry: 9.5, fill: leafFill, stroke: ink, strokeWidth: 1.5 }),
      ]),
    );
  } else if (spec.roomTier === 'hanok_floor') {
    // Traditional wooden cabinet 반닫이 + folded quilts
    nodes.push(
      el('g', { transform: 'translate(544, 272)' }, [
        el('rect', { x: 0, y: 44, width: 122, height: 68, rx: 2, fill: p.ochre, fillOpacity: 0.45, stroke: ink, strokeWidth: sw }),
        el('line', { x1: 61, y1: 44, x2: 61, y2: 112, stroke: ink, strokeWidth: 1.6 }),
        el('circle', { cx: 52, cy: 76, r: 3.2, fill: ink }),
        el('circle', { cx: 70, cy: 76, r: 3.2, fill: ink }),
        el('rect', { x: 14, y: 18, width: 94, height: 26, rx: 6, fill: p.coralSoft, stroke: ink, strokeWidth: 1.7 }),
        el('rect', { x: 26, y: 0, width: 70, height: 18, rx: 5, fill: p.sageSoft, stroke: ink, strokeWidth: 1.6 }),
      ]),
    );
  } else if (spec.roomTier === 'owned_home' || spec.roomTier === 'warm_home') {
    // Tall bookshelf + books + top plant (and mini safebox when saver stance)
    nodes.push(
      el('g', { transform: 'translate(550, 232)' }, [
        el('rect', { x: 0, y: 24, width: 116, height: 130, rx: 2, fill: p.ochreSoft, stroke: ink, strokeWidth: sw }),
        el('line', { x1: 0, y1: 64, x2: 116, y2: 64, stroke: ink, strokeWidth: 1.6 }),
        el('line', { x1: 0, y1: 106, x2: 116, y2: 106, stroke: ink, strokeWidth: 1.6 }),
        // Row 1 books
        el('rect', { x: 10, y: 34, width: 12, height: 30, fill: p.slateSoft, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: 24, y: 38, width: 12, height: 26, fill: p.coralSoft, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: 38, y: 32, width: 14, height: 32, fill: p.sageSoft, stroke: ink, strokeWidth: 1.3 }),
        // Row 2 books or saver safebox
        ...(spec.stanceId === 'saver'
          ? [
              el('rect', { x: 64, y: 74, width: 38, height: 30, rx: 2, fill: p.slate, stroke: ink, strokeWidth: 1.5 }),
              el('circle', { cx: 83, cy: 89, r: 6, fill: p.paperWhite, stroke: ink, strokeWidth: 1.2 }),
            ]
          : [
              el('rect', { x: 62, y: 74, width: 12, height: 32, fill: p.ochre, fillOpacity: 0.65, stroke: ink, strokeWidth: 1.3 }),
              el('rect', { x: 76, y: 78, width: 12, height: 28, fill: p.slateSoft, stroke: ink, strokeWidth: 1.3 }),
            ]),
        // Potted plant on top of bookshelf
        el('rect', { x: 74, y: 4, width: 24, height: 20, rx: 2, fill: p.coralSoft, stroke: ink, strokeWidth: 1.5 }),
        el('ellipse', { cx: 78, cy: -5, rx: 10, ry: 6, fill: leafFill, stroke: ink, strokeWidth: 1.3 }),
        el('ellipse', { cx: 94, cy: -7, rx: 10, ry: 6, fill: leafFill, stroke: ink, strokeWidth: 1.3 }),
      ]),
    );
  } else {
    // compact_rent: modest low drawer + small sprout pot
    nodes.push(
      el('g', { transform: 'translate(566, 304)' }, [
        el('rect', { x: 0, y: 26, width: 92, height: 56, rx: 2, fill: p.wallAlt, stroke: ink, strokeWidth: sw }),
        el('line', { x1: 0, y1: 54, x2: 92, y2: 54, stroke: ink, strokeWidth: 1.4 }),
        el('line', { x1: 34, y1: 40, x2: 58, y2: 40, stroke: ink, strokeWidth: 1.8, strokeLinecap: 'round' }),
        el('line', { x1: 34, y1: 68, x2: 58, y2: 68, stroke: ink, strokeWidth: 1.8, strokeLinecap: 'round' }),
        el('rect', { x: 34, y: 4, width: 24, height: 22, rx: 2, fill: p.coralSoft, stroke: ink, strokeWidth: 1.5 }),
        el('path', { d: 'M 46 4 L 46 -12', stroke: leafFill, strokeWidth: 2.2, strokeLinecap: 'round' }),
        el('ellipse', { cx: 38, cy: -11, rx: 8, ry: 4.5, fill: leafFill, stroke: ink, strokeWidth: 1.25 }),
        el('ellipse', { cx: 54, cy: -13, rx: 8, ry: 4.5, fill: leafFill, stroke: ink, strokeWidth: 1.25 }),
      ]),
    );
  }

  // Axis 3: Health & Stress foreground floor cues (live every turn)
  if (spec.isStrainedRoom) {
    // Scattered papers & coral overdue bills on floor + dim mood wash
    nodes.push(
      el('g', { transform: 'translate(138, 412)' }, [
        el('rect', { x: 0, y: 8, width: 32, height: 20, rx: 1.5, fill: p.paperWhite, stroke: ink, strokeWidth: 1.4, transform: 'rotate(-8 16 18)' }),
        el('rect', { x: 28, y: 14, width: 34, height: 21, rx: 1.5, fill: p.coralSoft, stroke: ink, strokeWidth: 1.5, transform: 'rotate(5 45 24)' }),
        el('polyline', { points: '28,15 45,25 62,15', fill: 'none', stroke: ink, strokeWidth: 1.2 }),
        el('rect', { x: 66, y: 20, width: 28, height: 18, rx: 1.5, fill: p.paperWhite, stroke: ink, strokeWidth: 1.3, transform: 'rotate(-12 80 29)' }),
      ]),
    );
  } else if (spec.isHealthyVibrant && spec.ageStage !== 'baby') {
    // Rolled yoga mat & dumbbell for thriving health/wellness
    nodes.push(
      el('g', { transform: 'translate(148, 422)' }, [
        el('rect', { x: 0, y: 8, width: 52, height: 15, rx: 7, fill: p.sageSoft, stroke: ink, strokeWidth: 1.5 }),
        el('ellipse', { cx: 48, cy: 15.5, rx: 5, ry: 7.5, fill: p.sage, stroke: ink, strokeWidth: 1.4 }),
        // Small dumbbell beside mat
        el('line', { x1: 62, y1: 20, x2: 80, y2: 20, stroke: ink, strokeWidth: 2.6, strokeLinecap: 'round' }),
        el('rect', { x: 58, y: 14, width: 6, height: 12, rx: 1.5, fill: p.slate, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: 78, y: 14, width: 6, height: 12, rx: 1.5, fill: p.slate, stroke: ink, strokeWidth: 1.3 }),
      ]),
    );
  }

  // Axis 4: Child toy basket on floor only while child is young (0~10yo, not high school teens)
  if (spec.hasYoungChild && spec.childAge <= 10 && spec.ageStage !== 'baby') {
    nodes.push(
      el('g', { transform: 'translate(544, 412)' }, [
        el('path', { d: 'M 4 14 L 54 14 L 48 36 L 10 36 Z', fill: p.ochreSoft, stroke: ink, strokeWidth: 1.6, strokeLinejoin: 'round' }),
        el('circle', { cx: 20, cy: 10, r: 7, fill: p.coralSoft, stroke: ink, strokeWidth: 1.3 }),
        el('rect', { x: 30, y: 2, width: 13, height: 12, rx: 2, fill: p.sageSoft, stroke: ink, strokeWidth: 1.3 }),
      ]),
    );
  }

  return nodes;
}
