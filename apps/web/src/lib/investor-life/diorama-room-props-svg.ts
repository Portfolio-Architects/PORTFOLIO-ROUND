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
import {
  buildAbacusNode,
  buildBioPodNodes,
  buildHanokDeedFrameNodes,
  buildKeroseneLampNode,
  buildPottedPlantNodes,
  buildUrbanHouseDeedNodes,
} from './diorama-venues-shared.js';
import { getHabitVisualTier, normalizeHabitTraces } from './habit-traces.js';

/**
 * Left wall decor reflecting Asset Tier & Investment Stance (Axis 2).
 */
export function buildAssetStanceWallNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const ink = p.ink;
  const nodes: SvgNode[] = [];

  if (spec.ageStage === 'baby') {
    return [
      G('translate(54, 92)', [
        R(0, 0, 88, 64, p.cardSurface, ink, 1.8, 3),
        C(28, 26, 10, p.ochre, ink, 1.2),
        P('M 40 44 C 45 34 62 34 68 44 C 75 44 75 52 66 52 L 42 52 Z', p.skyClear, ink, 1.2),
      ]),
    ];
  }

  if (spec.stanceId === 'real_estate' || spec.housing === 'owner') {
    nodes.push(
      spec.year < 1966
        ? G('translate(48, 86)', buildHanokDeedFrameNodes(96, 66, p))
        : spec.year < 1975
          ? G('translate(48, 86)', buildUrbanHouseDeedNodes(96, 66, p))
          : G('translate(48, 86)', [
              R(0, 0, 96, 66, p.cardSurface, ink, 1.8, 2),
              R(8, 8, 80, 50, p.slateSoft, p.slate, 1.1, undefined, 0.45),
              L(8, 32, 52, 32, p.slate, 1.1),
              L(52, 8, 52, 58, p.slate, 1.1),
              C(26, 20, 6, 'none', p.coral, 2.0),
              L(32, 20, 46, 20, p.coral, 2.0, true),
              L(40, 20, 40, 26, p.coral, 1.7, true),
              L(44, 20, 44, 24, p.coral, 1.7, true),
            ]),
    );
  } else if (spec.year >= 1975 && (spec.stanceId === 'aggressive' || spec.career === 'fulltime_trader')) {
    nodes.push(
      G('translate(44, 86)', [
        R(0, 0, 104, 68, p.faceInk, ink, 1.8, 3),
        R(5, 5, 94, 58, p.slate, undefined, undefined, 1.5, 0.35),
        Y('12,48 28,36 42,42 58,22 74,28 92,14', p.coral, 2.3, true, true),
        L(12, 54, 42, 54, p.sage, 2.2, true),
        L(52, 54, 88, 54, p.ochre, 2.2, true),
      ]),
    );
  } else if (spec.year >= 1975 && (spec.stanceId === 'compound' || spec.netWorthMan >= 15_000)) {
    nodes.push(
      G('translate(48, 86)', [
        R(0, 0, 96, 66, p.cardSurface, ink, 1.8, 2),
        L(12, 52, 84, 52, p.inkSoft, 1.2),
        P('M 14 48 Q 42 46 60 32 T 84 14', 'none', p.coral, 2.4, CAP),
        C(84, 14, 3.2, p.coral),
      ]),
    );
  } else if (spec.stanceId === 'saver') {
    nodes.push(
      G('translate(68, 92)', [
        C(28, 28, 24, p.cardSurface, ink, 1.9),
        L(28, 28, 28, 14, ink, 1.8, true),
        L(28, 28, 39, 28, p.coral, 1.7, true),
        C(28, 28, 2.2, ink),
      ]),
    );
  } else {
    nodes.push(
      G('translate(52, 90)', [
        R(0, 0, 88, 62, p.cardSurface, ink, 1.7, 2),
        C(64, 20, 7, p.ochre),
        P('M 8 52 L 32 28 L 52 44 L 68 32 L 80 52 Z', p.sageSoft, ink, 1.2, J),
      ]),
    );
  }

  // Tech / Founder whiteboard (only in 1975+ modern/future eras; never in pre-1975 homes)
  if (spec.year >= 1975 && (spec.career === 'tech_it' || spec.career === 'startup_founder')) {
    nodes.push(
      G('translate(46, 166)', [
        R(0, 0, 100, 52, p.cardSurface, ink, 1.6, 2),
        R(10, 10, 16, 14, p.ochreSoft, ink, 1.0),
        R(32, 10, 16, 14, p.coralSoft, ink, 1.0),
        R(54, 10, 16, 14, p.sageSoft, ink, 1.0),
        Y('12,40 34,34 56,38 86,28', p.slate, 1.6),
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
      G('translate(574, 88)', [
        R(0, 0, 92, 64, p.cardSurface, ink, 1.8, 2),
        R(6, 6, 80, 52, p.ochreSoft, p.ochre, 0.85, undefined, {
          fillOpacity: 0.5,
          strokeOpacity: 0.36,
        }),
        C(leftCx, 26, 7, p.skin, ink, 1.2),
        P(leftShoulderPath, p.slateSoft, ink, 1.2),
        ...(spec.hasPartnerInHome
          ? [
              C(memberCount >= 3 ? 62 : 58, 27, 6.8, p.skin, ink, 1.2),
              P(
                memberCount >= 3
                  ? 'M 53 52 C 53 39 71 39 71 52 Z'
                  : 'M 48 52 C 48 39 68 39 68 52 Z',
                p.coralSoft,
                ink,
                1.2,
              ),
            ]
          : []),
        ...(hasChild
          ? isSingleParentWithChild
            ? [
                C(59, 31, 5.8, p.skin, ink, 1.15),
                P('M 51 52 C 51 40.5 67 40.5 67 52 Z', p.sageSoft, ink, 1.15),
              ]
            : [
                C(45, 36, 5.2, p.skin, ink, 1.15),
                P('M 38 52 C 38 43 52 43 52 52 Z', p.sageSoft, ink, 1.15),
              ]
          : []),
      ]),
    );

    if (
      spec.hasAdultChild &&
      (spec.ageStage === 'older_adult' ||
        spec.ageStage === 'senior' ||
        spec.ageStage === 'bio_longevity')
    ) {
      nodes.push(
        G('translate(590, 162)', [
          R(0, 0, 60, 42, p.cardSurface, p.ochre, 1.8, 2),
          R(5, 5, 50, 32, p.ochreSoft, p.ochre, 0.85, undefined, {
            fillOpacity: 0.5,
            strokeOpacity: 0.4,
          }),
          C(21, 17, 4.8, p.skin, ink, 1.15),
          P('M 12 34 C 12 22.5 30 22.5 30 34 Z', p.sageSoft, ink, 1.15),
          C(41, 21, 3.9, p.skin, ink, 1.1),
          P('M 34 34 C 34 25.5 48 25.5 48 34 Z', p.coralSoft, ink, 1.1),
        ]),
      );
    }
  } else if (spec.year < 1956) {
    // Era-authentic hanok wooden shelf with traditional porcelain moon jar & rolled calligraphy scrolls
    nodes.push(
      G('translate(572, 118)', [
        R(0, 24, 96, 7, p.windowFrame, ink, 1.5, 1.5, 0.65),
        R(10, 14, 30, 10, p.ochreSoft, ink, 1.2, 4),
        L(16, 14, 16, 24, p.coral, 1.4),
        L(34, 14, 34, 24, p.coral, 1.4),
        E(62, 14, 11, 10, p.cardSurface, ink, 1.35),
        R(56, 3, 12, 3.5, p.cardSurface, ink, 1.2, 1),
        E(83, 16, 6.5, 8, p.sageSoft, ink, 1.25),
        R(80, 7, 6, 3, p.sageSoft, ink, 1.1, 1),
      ]),
    );
  } else if (spec.roomTier === 'bio_sanctuary' || spec.eraTier === 'future') {
    // Future bio-terrace floating glass shelf with botanical vial & hovering bio-orb (no 1970s vinyl LP)
    nodes.push(
      G('translate(572, 118)', [
        R(0, 24, 96, 6, p.sageSoft, p.sage, 1.4, 3),
        R(12, 6, 12, 18, p.skyBio, p.sage, 1.2, 5),
        L(18, 22, 18, 12, p.sage, 1.5, true),
        R(32, 10, 18, 14, p.cardSurface, p.sage, 1.2, 3),
        C(72, 11, 10, p.skyBio, p.sage, 1.4, 0.78),
        C(72, 11, 4, p.coral, undefined, undefined, 0.8),
      ]),
    );
  } else {
    nodes.push(
      G('translate(572, 118)', [
        R(0, 24, 96, 7, p.ochreSoft, ink, 1.6, 1.5),
        R(10, 4, 10, 20, p.slateSoft, ink, 1.2),
        R(22, 7, 9, 17, p.coralSoft, ink, 1.2),
        R(33, 2, 10, 22, p.sageSoft, ink, 1.2),
        C(70, 13, 10, p.faceInk, ink, 1.2, 0.78),
        C(70, 13, 3.2, p.coral),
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

  if (spec.ageStage === 'baby') {
    return [
      G('translate(48, 306)', [
        E(76, 62, 74, 18, p.ochreSoft, ink, 1.4, 0.72),
        R(18, 30, 26, 26, p.coralSoft, ink, sw, 3),
        R(48, 30, 26, 26, p.sageSoft, ink, sw, 3),
        R(33, 4, 26, 26, p.ochre, ink, sw, 3),
        P(
          'M 86 52 Q 102 44 116 52 Q 130 44 146 52 L 142 62 Q 130 55 116 62 Q 102 55 90 62 Z',
          p.cardSurface,
          ink,
          1.6,
        ),
      ]),
    ];
  }

  if (spec.ageStage === 'child' || spec.ageStage === 'teen') {
    const piggyFill = spec.hasSavingHabit ? p.coralSoft : p.cardSurface;
    const piggyInk = spec.hasSavingHabit ? p.faceInk : ink;
    return [
      G('translate(38, 258)', [
        R(0, 58, 158, 12, p.ochreSoft, ink, sw, 2),
        R(12, 70, 10, 64, p.wallAlt, ink, 1.7),
        R(136, 70, 10, 64, p.wallAlt, ink, 1.7),
        R(14, 44, 42, 14, p.slateSoft, ink, 1.5, 1.5),
        R(18, 32, 36, 12, p.sageSoft, ink, 1.5, 1.5),
        E(88, 46, 18, 12.5, piggyFill, ink, 1.6),
        C(104, 46, 4, piggyFill, ink, 1.4),
        L(83, 36.5, 93, 36.5, piggyInk, 1.8, true),
        C(96, 43, 1.6, piggyInk),
        ...(spec.literacyStat >= 48 || spec.careerStat >= 52
          ? spec.year < 1965
            ? [
                buildAbacusNode(110, 41, 32, 16, p),
                buildKeroseneLampNode(146, 58, p),
              ]
            : [
                C(132, 36, 13, p.skyClear, ink, 1.5),
                P('M 124 34 Q 132 28 140 36 Q 132 42 124 34 Z', p.sageSoft),
                P('M 124 52 L 140 52 M 132 49 L 132 58', undefined, ink, 1.6, CAP),
              ]
          : []),
      ]),
    ];
  }

  if (spec.ageStage === 'senior' || spec.ageStage === 'bio_longevity' || spec.career === 'retired') {
    if (spec.roomTier === 'bio_sanctuary') {
      return [
        G('translate(42, 266)', [
          R(8, 54, 140, 11, p.sageSoft, ink, sw, 5),
          L(30, 65, 30, 126, ink, 2.0),
          L(126, 65, 126, 126, ink, 2.0),
          R(26, 12, 68, 38, p.skyBio, p.sage, 1.8, 6, 0.85),
          P('M 36 32 Q 48 18 60 32 T 84 26', 'none', p.coral, 2.0, CAP),
          C(116, 38, 12, p.skyBio, p.sage, 1.5),
        ]),
      ];
    }
    return [
      G('translate(44, 286)', [
        E(74, 48, 68, 14, p.ochreSoft, ink, sw),
        R(67, 62, 14, 48, p.wallAlt, ink, 1.7),
        E(74, 110, 32, 7, p.wallAlt, ink, 1.6),
        E(56, 36, 14, 11, p.sageSoft, ink, 1.6),
        P('M 42 36 C 35 32 35 42 42 40', 'none', ink, 1.5),
        P('M 70 34 L 78 28', 'none', ink, 1.7, CAP),
        R(88, 34, 12, 11, p.cardSurface, ink, 1.4, 2),
        R(106, 34, 12, 11, p.coralSoft, ink, 1.4, 2),
      ]),
    ];
  }

  const deskBase: SvgNode[] = [
    R(0, 58, 154, 12, p.ochreSoft, ink, sw, 2),
    R(10, 70, 12, 64, p.wallAlt, ink, 1.7),
    R(132, 70, 12, 64, p.wallAlt, ink, 1.7),
  ];

  let hardware: SvgNode[];
  if (spec.year < 1975) {
    // Pre-1975 adult workspace: bound paper ledgers & wooden abacus (kerosene lamp strictly pre-1965; electrified dome lamp 1965~1974)
    hardware = [
      R(10, 42, 46, 16, p.ochreSoft, ink, 1.5, 1.5),
      L(16, 50, 50, 50, ink, 1.1),
      R(14, 31, 38, 11, p.cardSurface, ink, 1.3, 1.2),
      buildAbacusNode(62, 41, 38, 17, p),
      ...(!spec.isStrainedRoom
        ? spec.year < 1965
          ? [buildKeroseneLampNode(122, 58, p)]
          : [
              // 1965~1974 classic electrified metal dome desk lamp (no kerosene 호롱불 in electrified homes)
              L(112, 58, 132, 58, ink, 2.2, true),
              P('M 122 58 L 122 36 L 114 31', 'none', ink, 1.8, CAP),
              P('M 106 36 C 106 27 122 27 122 36 Z', p.lamp, ink, 1.4, J),
            ]
        : []),
    ];
  } else if (spec.career === 'fulltime_trader') {
    hardware = [
      L(27, 42, 27, 45, ink, 2.0, true),
      L(119, 42, 119, 45, ink, 2.0, true),
      L(27, 45, 119, 45, ink, 2.0, true),
      R(6, 10, 42, 32, p.cardSurface, ink, 1.7, 2),
      Y('12,34 22,24 31,30 42,16', p.sage, 1.9),
      R(52, 4, 48, 38, p.cardSurface, ink, 1.8, 2),
      Y('59,34 69,20 80,26 94,12', spec.netWorthMan < 0 ? p.coral : p.sage, 2.1),
      R(104, 10, 42, 32, p.cardSurface, ink, 1.7, 2),
      Y('110,20 121,30 131,22 140,34', p.coral, 1.9),
      R(69, 42, 14, 16, ink),
    ];
  } else if (spec.career === 'tech_it' || spec.career === 'startup_founder') {
    hardware = [
      R(10, 12, 54, 38, p.cardSurface, ink, 1.75, 2.5),
      L(18, 24, 46, 24, p.sage, 2.0, true),
      L(18, 32, 56, 32, p.slate, 2.0, true),
      L(18, 40, 40, 40, p.coral, 2.0, true),
      R(70, 14, 50, 36, p.skyBio, ink, 1.75, 2.5, 0.72),
      Y('78,40 88,28 99,34 113,22', p.coral, 1.9),
      R(32, 50, 10, 8, ink),
      R(90, 50, 10, 8, ink),
      ...(!spec.isStrainedRoom ? [R(128, 42, 14, 16, p.coralSoft, ink, 1.5, 2)] : []),
    ];
  } else if (spec.career === 'freelancer') {
    hardware = [
      P('M 18 58 L 24 24 L 42 18', 'none', ink, 2.0, CAP),
      P('M 34 22 L 50 12 L 56 22 Z', p.lamp, ink, 1.6, J),
      R(40, 44, 52, 14, p.cardSurface, ink, 1.5, 1.5),
      R(100, 34, 18, 24, p.sageSoft, ink, 1.5, 2),
      L(105, 20, 107, 34, p.coral, 2.2, true),
      L(112, 22, 111, 34, p.slate, 2.2, true),
    ];
  } else if (spec.year < 1985) {
    hardware = [
      R(12, 38, 54, 20, p.ochre, ink, 1.6, 2, 0.5),
      L(18, 45, 60, 45, ink, 1.2),
      L(18, 51, 60, 51, ink, 1.2),
      R(74, 44, 46, 14, p.cardSurface, ink, 1.5, 1.5),
      ...(!spec.isStrainedRoom ? [R(128, 38, 14, 20, p.sageSoft, ink, 1.4, 2)] : []),
    ];
  } else if (spec.year < 2005) {
    hardware = [
      R(16, 12, 54, 38, p.wallAlt, ink, 1.75, 3),
      R(23, 19, 40, 24, p.slateSoft, ink, 1.3, 1.5),
      R(32, 50, 22, 8, ink),
      R(80, 42, 38, 16, p.cardSurface, ink, 1.5, 1.5),
      ...(!spec.isStrainedRoom ? [R(128, 42, 14, 16, p.coralSoft, ink, 1.4, 2)] : []),
    ];
  } else {
    hardware = [
      R(14, 16, 62, 36, p.cardSurface, ink, 1.75, 2.5),
      Y('22,42 34,34 46,37 66,24', spec.netWorthMan < 0 ? p.coral : p.sage, 2.0),
      L(8, 55, 82, 55, ink, 2.6, true),
      R(90, 26, 12, 32, p.slateSoft, ink, 1.4),
      R(104, 28, 12, 30, p.ochreSoft, ink, 1.4),
      ...(!spec.isStrainedRoom ? [R(128, 42, 14, 16, p.coralSoft, ink, 1.4, 2)] : []),
    ];
  }

  const stressDeskCups: SvgNode[] = spec.isStrainedRoom
    ? [
        P('M 123 48 L 125 58 L 134 58 L 136 48 Z', p.ochreSoft, ink, 1.3),
        P('M 139 47 L 141 58 L 150 58 L 152 47 Z', p.cardSurface, ink, 1.3),
      ]
    : [];

  return [G('translate(40, 258)', [...deskBase, ...hardware, ...stressDeskCups])];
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
      G('translate(546, 224)', buildBioPodNodes(p, { leafFill, domeFill: p.sageSoft, domeStroke: ink })),
    );
  } else if (spec.roomTier === 'penthouse_estate' || (spec.year >= 1975 && spec.netWorthMan >= 60_000)) {
    // Tall brass floor lamp + large indoor monstera tree (pot right edge x=656 leaves 17px clearance to rest-3 aura x=673)
    const isWarmEvening =
      spec.reaction?.lighting === 'cozy_lamp' || spec.reaction?.lighting === 'night_study';
    nodes.push(
      G('translate(556, 206)', [
        ...(isWarmEvening ? [P('M 6 44 L 38 44 L 52 178 L -8 178 Z', p.ochre, undefined, undefined, 0.1)] : []),
        E(22, 46, 19, 5, p.ochre, undefined, undefined, isWarmEvening ? 0.24 : 0.16),
        L(22, 40, 22, 180, ink, 2.4),
        L(4, 180, 40, 180, ink, 2.4, true),
        P('M 2 44 L 12 14 L 32 14 L 42 44 Z', p.lamp, ink, sw, J),
        ...buildPottedPlantNodes(79, 180, p, { potW: 42, potH: 42, stemH: 64, leafRx: 15.5, leafRy: 9.5, leafFill, potSw: sw }),
      ]),
    );
  } else if (spec.roomTier === 'hanok_floor') {
    nodes.push(
      G('translate(544, 272)', [
        R(0, 44, 122, 68, p.wallAlt, undefined, undefined, 2),
        R(0, 44, 122, 68, p.ochre, ink, sw, 2, 0.45),
        L(61, 44, 61, 112, ink, 1.6),
        C(52, 76, 3.2, ink),
        C(70, 76, 3.2, ink),
        R(14, 18, 94, 26, p.coralSoft, ink, 1.7, 6),
        R(26, 0, 70, 18, p.sageSoft, ink, 1.6, 5),
      ]),
    );
  } else if (spec.roomTier === 'owned_home' || spec.roomTier === 'warm_home') {
    nodes.push(
      G('translate(550, 232)', [
        R(0, 24, 116, 130, p.ochreSoft, ink, sw, 2),
        L(0, 64, 116, 64, ink, 1.6),
        L(0, 106, 116, 106, ink, 1.6),
        R(10, 34, 12, 30, p.slateSoft, ink, 1.3),
        R(24, 38, 12, 26, p.coralSoft, ink, 1.3),
        R(38, 32, 14, 32, p.sageSoft, ink, 1.3),
        ...(spec.stanceId === 'saver'
          ? [R(64, 74, 38, 30, p.slate, ink, 1.5, 2), C(83, 89, 6, p.ochreSoft, ink, 1.2)]
          : [
              R(62, 74, 12, 32, p.ochre, ink, 1.3, undefined, 0.65),
              R(76, 78, 12, 28, p.slateSoft, ink, 1.3),
            ]),
        R(74, 4, 24, 20, p.coralSoft, ink, 1.5, 2),
        E(78, -5, 10, 6, leafFill, ink, 1.3),
        E(94, -7, 10, 6, leafFill, ink, 1.3),
      ]),
    );
  } else {
    nodes.push(
      G('translate(566, 304)', [
        R(0, 26, 92, 56, p.wallAlt, ink, sw, 2),
        L(0, 54, 92, 54, ink, 1.4),
        L(34, 40, 58, 40, ink, 1.8, true),
        L(34, 68, 58, 68, ink, 1.8, true),
        R(34, 4, 24, 22, p.coralSoft, ink, 1.5, 2),
        P('M 46 4 L 46 -12', undefined, leafFill, 2.2, CAP),
        E(38, -11, 8, 4.5, leafFill, ink, 1.25),
        E(54, -13, 8, 4.5, leafFill, ink, 1.25),
      ]),
    );
  }

  const traces = normalizeHabitTraces(spec.habitTraces);
  const fitnessTier = getHabitVisualTier(traces.fitness);
  if (spec.isStrainedRoom) {
    nodes.push(
      G('translate(138, 412)', [
        R(0, 8, 32, 20, p.cardSurface, ink, 1.4, 1.5, { transform: 'rotate(-8 16 18)' }),
        R(28, 14, 34, 21, p.coralSoft, ink, 1.5, 1.5, { transform: 'rotate(5 45 24)' }),
        Y('28,15 45,25 62,15', ink, 1.2, false),
        R(66, 20, 28, 18, p.cardSurface, ink, 1.3, 1.5, { transform: 'rotate(-12 80 29)' }),
      ]),
    );
  } else if ((spec.isHealthyVibrant || fitnessTier >= 1) && spec.ageStage !== 'baby') {
    const showDumbbell = spec.isHealthyVibrant || fitnessTier >= 2;
    nodes.push(
      G(
        { 'data-il-habit-prop': 'fitness', transform: 'translate(142, 424)' },
        spec.year < 1975
          ? [
              // Pre-1975 woven straw mat (돗자리) & wooden jump rope (no modern gym yoga mat / iron dumbbells)
              R(0, 10, 48, 13, p.ochreSoft, p.windowFrame, 1.4, 2),
              L(8, 10, 8, 23, p.windowFrame, 1.0, false, 0.45),
              L(40, 10, 40, 23, p.windowFrame, 1.0, false, 0.45),
              ...(showDumbbell
                ? [
                    P('M 56 20 Q 68 8 80 20', 'none', p.windowFrame, 1.5, CAP),
                    R(52, 17, 5, 8, p.ochre, ink, 1.1, 1),
                    R(79, 17, 5, 8, p.ochre, ink, 1.1, 1),
                  ]
                : []),
            ]
          : [
              R(0, 8, 46, 15, p.sageSoft, ink, 1.5, 7),
              E(42, 15.5, 4.5, 7.5, p.sage, ink, 1.4),
              ...(showDumbbell
                ? [
                    L(54, 20, 70, 20, ink, 2.6, true),
                    R(50, 14, 5.5, 12, p.slate, ink, 1.3, 1.5),
                    R(68.5, 14, 5.5, 12, p.slate, ink, 1.3, 1.5),
                  ]
                : []),
              ...(fitnessTier >= 3
                ? [
                    P('M 81 14 C 81 9 89 9 89 14', 'none', ink, 1.6),
                    C(85, 20, 6.2, p.coral, ink, 1.35),
                    R(95, 10, 7, 16, p.skyClear, ink, 1.25, 2),
                    R(96.5, 7, 4, 3, p.slate, ink, 1.0, 0.8),
                  ]
                : []),
            ],
      ),
    );
  }

  if (spec.hasYoungChild && spec.childAge <= 10 && spec.ageStage !== 'baby') {
    nodes.push(
      G('translate(544, 412)', [
        P('M 4 14 L 54 14 L 48 36 L 10 36 Z', p.ochreSoft, ink, 1.6, J),
        C(20, 10, 7, p.coralSoft, ink, 1.3),
        R(30, 2, 13, 12, p.sageSoft, ink, 1.3, 2),
      ]),
    );
  }

  return nodes;
}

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
        P('M 19 350 L 19 328 L 28 322', 'none', p.ochre, 1.8, CAP),
        P('M 24 324 L 34 318 L 36 326 Z', p.lamp, ink, 1.3, J),
      );
    }
    nodes.push(G({ 'data-il-habit-prop': `study-${studyTier}` }, bookNodes));
  }

  const finTier = getHabitVisualTier(traces.financeInvest);
  if (finTier >= 1) {
    const finNodes: SvgNode[] = [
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
        R(3, 3, 18, 16, fill, undefined, undefined, undefined, fillOpacity),
        C(12, 1.5, 1.8, pin),
      ]);
    const socialNodes: SvgNode[] = [
      pinup('translate(674, 114) rotate(-5)', p.coralSoft, 0.65, p.coral),
    ];
    if (socialTier >= 2) {
      socialNodes.push(
        pinup('translate(678, 150) rotate(6)', p.sageSoft, 0.78, p.ochre),
        E(486, 444.5, 17, 3.6, p.ochreSoft, ink, 1.15),
        R(474, 434, 10, 10, p.coralSoft, ink, 1.25, 1.8),
        R(488, 434, 10, 10, p.sageSoft, ink, 1.25, 1.8),
        P('M 479 432 Q 478 429 480 427', 'none', p.ochre, 1.0, CAP),
        P('M 493 432 Q 494 429 492 427', 'none', p.ochre, 1.0, CAP),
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
      R(676, 374, 24, 22, p.sageSoft, ink, 1.4, 2),
      E(682, 367, 8, 4.5, p.sage, ink, 1.2),
      E(694, 365, 8, 4.5, p.sage, ink, 1.2),
    ];
    if (restTier >= 2) {
      restNodes.push(
        R(678, 404, 14, 16, p.cardSurface, ink, 1.25, 2),
        P('M 685 397 C 687.5 400 687.5 403 685 403 C 682.5 403 682.5 400 685 397 Z', p.coral),
      );
    }
    if (restTier >= 3) {
      restNodes.push(
        R(682, 353, 12, 4, p.windowFrame, ink, 1.1, 1.5),
        L(679, 357, 697, 357, ink, 1.4, true),
        C(688, 344, 15, p.ochre, undefined, undefined, 0.22),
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
        C(23, 170, 12, p.ochre, undefined, undefined, 0.2),
        C(23, 170, 8, p.ochre, ink, 1.3),
      );
    }
    nodes.push(G({ 'data-il-habit-prop': `home-${homeTier}` }, homeNodes));
  }

  return nodes;
}
