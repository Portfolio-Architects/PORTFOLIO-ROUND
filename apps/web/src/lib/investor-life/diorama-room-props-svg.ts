import type { DioramaSceneSpec } from './avatar-diorama.js';
import {
  buildPlayingNurseryPropsNodes,
  buildPlayingNurseryWallNodes,
} from './diorama-nursery-svg.js';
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
  svgUrl,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import {
  buildAbacusNode,
  buildBioPodNodes,
  buildCrtMonitorNodes,
  buildHanokDeedFrameNodes,
  buildHydroponicPlanterNodes,
  buildKeroseneLampNode,
  buildPottedPlantNodes,
  buildRotaryPhoneNodes,
  buildScreenDeviceNodes,
  buildSmartphoneDockNodes,
  buildUrbanHouseDeedNodes,
  svgT as T,
} from './diorama-venues-shared.js';
import { getHabitVisualTier, normalizeHabitTraces } from './habit-traces.js';
export { buildHabitTracePropsNodes } from './diorama-habit-props-svg.js';

/**
 * Left wall decor reflecting Asset Tier & Investment Stance (Axis 2).
 */
export function buildAssetStanceWallNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const ink = p.ink;
  const nodes: SvgNode[] = [];
  const sheen = (w: number, h: number, rx = 2): SvgNode[] =>
    defsPrefix ? [R(0, 0, w, h, svgUrl(defsPrefix, 'glass-sheen'), 0.42, rx)] : [];

  if (spec.ageStage === 'baby') {
    return buildPlayingNurseryWallNodes(spec, p, defsPrefix);
  }

  if (spec.stanceId === 'real_estate' || spec.housing === 'owner') {
    nodes.push(
      R(51, 90, 96, 66, p.faceInk, 0.1, 2),
      spec.year < 1966
        ? T(48, 86, buildHanokDeedFrameNodes(96, 66, p))
        : spec.year < 1975
          ? T(48, 86, buildUrbanHouseDeedNodes(96, 66, p))
          : T(48, 86, [
              R(0, 0, 96, 66, p.cardSurface, ink, 1.8, 2),
              R(8, 8, 80, 50, p.slateSoft, p.slate, 1.1, undefined, 0.45),
              L(8, 32, 52, 32, p.slate, 1.1),
              L(52, 8, 52, 58, p.slate, 1.1),
              C(26, 20, 6, 'none', p.coral, 2.0),
              L(32, 20, 46, 20, p.coral, 2.0, true),
              L(40, 20, 40, 26, p.coral, 1.7, true),
              L(44, 20, 44, 24, p.coral, 1.7, true),
              ...sheen(96, 66),
            ]),
    );
  } else if (spec.year >= 1975 && (spec.stanceId === 'aggressive' || spec.career === 'fulltime_trader')) {
    nodes.push(
      R(47, 90, 104, 68, p.faceInk, 0.12, 3),
      spec.year < 1985
        ? // 1975~1984 paper-floor era: framed hand-plotted paper quotation ledger board (no backlit LCD monitor before 1985)
          T(44, 86, [
            R(0, 0, 104, 68, p.ochreSoft, p.windowFrame, 1.9, 2),
            R(7, 7, 90, 54, p.cardSurface, p.inkSoft, 1.0, 1),
            L(14, 24, 90, 24, p.floorLine, 0.9),
            L(14, 38, 90, 38, p.floorLine, 0.9),
            L(14, 52, 90, 52, p.inkSoft, 1.1),
            Y('16,48 32,38 46,42 62,24 76,28 88,16', p.coral, 2.0, true, true),
            C(88, 16, 2.8, p.coral),
          ])
        : T(44, 86, [
            R(0, 0, 104, 68, p.faceInk, ink, 1.8, 3),
            R(5, 5, 94, 58, p.slate, 0.35, 1.5),
            Y('12,48 28,36 42,42 58,22 74,28 92,14', p.coral, 2.3, true, true),
            L(12, 54, 42, 54, p.sage, 2.2, true),
            L(52, 54, 88, 54, p.ochre, 2.2, true),
            ...sheen(104, 68, 3),
          ]),
    );
  } else if (spec.year >= 1975 && (spec.stanceId === 'compound' || spec.netWorthMan >= 15_000)) {
    nodes.push(
      R(51, 90, 96, 66, p.faceInk, 0.1, 2),
      T(48, 86, [
        R(0, 0, 96, 66, p.cardSurface, ink, 1.8, 2),
        L(12, 52, 84, 52, p.inkSoft, 1.2),
        P('M 14 48 Q 42 46 60 32 T 84 14', 'none', p.coral, 2.4, CAP),
        C(84, 14, 3.2, p.coral),
        ...sheen(96, 66),
      ]),
    );
  } else if (spec.stanceId === 'saver') {
    nodes.push(
      C(98, 123, 24.5, p.faceInk, 0.11),
      T(68, 92, [
        C(28, 28, 24, p.cardSurface, ink, 1.9),
        C(28, 28, 19.5, 'none', p.floorLine, 0.9),
        L(28, 28, 28, 14, ink, 1.8, true),
        L(28, 28, 39, 28, p.coral, 1.7, true),
        C(28, 28, 2.2, ink),
      ]),
    );
  } else {
    nodes.push(
      R(55, 94, 88, 62, p.faceInk, 0.1, 2),
      T(52, 90, [
        R(0, 0, 88, 62, p.cardSurface, ink, 1.7, 2),
        C(64, 20, 7, p.ochre),
        P('M 8 52 L 32 28 L 52 44 L 68 32 L 80 52 Z', p.sageSoft, ink, 1.2, J),
        ...sheen(88, 62),
      ]),
    );
  }

  // Tech / Founder whiteboard (only in 1975+ modern/future eras; never in pre-1975 homes)
  if (spec.year >= 1975 && (spec.career === 'tech_it' || spec.career === 'startup_founder')) {
    nodes.push(
      R(49, 170, 100, 52, p.faceInk, 0.1, 2),
      T(46, 166, [
        R(0, 0, 100, 52, p.cardSurface, ink, 1.6, 2),
        R(10, 10, 16, 14, p.ochreSoft, ink, 1.0),
        R(32, 10, 16, 14, p.coralSoft, ink, 1.0),
        R(54, 10, 16, 14, p.sageSoft, ink, 1.0),
        Y('12,40 34,34 56,38 86,28', p.slate, 1.6),
        ...sheen(100, 52),
      ]),
    );
  }

  return nodes;
}

/**
 * Right wall decor reflecting Family / Relationships vs Solo Studio (Axis 4).
 */
export function buildFamilyWallNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const ink = p.ink;
  const nodes: SvgNode[] = [];
  const hasFamilyPhoto = spec.hasPartnerInHome || spec.hasYoungChild || spec.hasAdultChild;

  if (hasFamilyPhoto) {
    const hasChild = spec.hasYoungChild || spec.hasAdultChild;
    const memberCount = 1 + (spec.hasPartnerInHome ? 1 : 0) + (hasChild ? 1 : 0);
    const isSingleParentWithChild = !spec.hasPartnerInHome && hasChild;
    const leftCx = memberCount >= 3 ? 28 : isSingleParentWithChild ? 35 : 34;
    const leftShoulderPath = memberCount >= 3 ? 'M 19 52 C 19 38 37 38 37 52 Z' : isSingleParentWithChild ? 'M 25 52 C 25 38 45 38 45 52 Z' : 'M 24 52 C 24 38 44 38 44 52 Z';
    nodes.push(
      R(577, 92, 92, 64, p.faceInk, 0.1, 2),
      T(574, 88, [
        R(0, 0, 92, 64, p.cardSurface, ink, 1.8, 2),
        R(6, 6, 80, 52, p.ochreSoft, p.ochre, 0.85, undefined, { fillOpacity: 0.5, strokeOpacity: 0.36 }),
        C(leftCx, 26, 7, p.skin, ink, 1.2),
        P(leftShoulderPath, p.slateSoft, ink, 1.2),
        ...(spec.hasPartnerInHome
          ? [
              C(memberCount >= 3 ? 62 : 58, 27, 6.8, p.skin, ink, 1.2),
              P(memberCount >= 3 ? 'M 53 52 C 53 39 71 39 71 52 Z' : 'M 48 52 C 48 39 68 39 68 52 Z', p.coralSoft, ink, 1.2),
            ]
          : []),
        ...(hasChild
          ? isSingleParentWithChild
            ? [C(59, 31, 5.8, p.skin, ink, 1.15), P('M 51 52 C 51 40.5 67 40.5 67 52 Z', p.sageSoft, ink, 1.15)]
            : [C(45, 36, 5.2, p.skin, ink, 1.15), P('M 38 52 C 38 43 52 43 52 52 Z', p.sageSoft, ink, 1.15)]
          : []),
        ...(defsPrefix ? [R(0, 0, 92, 64, svgUrl(defsPrefix, 'glass-sheen'), 0.4, 2)] : []),
      ]),
    );

    if (spec.hasAdultChild && (spec.ageStage === 'older_adult' || spec.ageStage === 'senior' || spec.ageStage === 'bio_longevity')) {
      nodes.push(
        R(593, 166, 60, 42, p.faceInk, 0.1, 2),
        T(590, 162, [
          R(0, 0, 60, 42, p.cardSurface, p.ochre, 1.8, 2),
          R(5, 5, 50, 32, p.ochreSoft, p.ochre, 0.85, undefined, { fillOpacity: 0.5, strokeOpacity: 0.4 }),
          C(21, 17, 4.8, p.skin, ink, 1.15),
          P('M 12 34 C 12 22.5 30 22.5 30 34 Z', p.sageSoft, ink, 1.15),
          C(41, 21, 3.9, p.skin, ink, 1.1),
          P('M 34 34 C 34 25.5 48 25.5 48 34 Z', p.coralSoft, ink, 1.1),
          ...(defsPrefix ? [R(0, 0, 60, 42, svgUrl(defsPrefix, 'glass-sheen'), 0.38, 2)] : []),
        ]),
      );
    }
  } else if (spec.year < 1956 || spec.roomTier === 'hanok_floor') {
    // Era-authentic hanok wooden shelf with traditional porcelain moon jar & rolled calligraphy scrolls
    nodes.push(
      T(572, 118, [
        R(2, 31, 96, 4.5, p.faceInk, 0.12, 1),
        R(0, 24, 96, 7, p.windowFrame, ink, 1.5, 1.5, 0.65),
        R(10, 14, 30, 10, p.ochreSoft, ink, 1.2, 4),
        L(16, 14, 16, 24, p.coral, 1.4),
        L(34, 14, 34, 24, p.coral, 1.4),
        E(62, 14, 11, 10, p.cardSurface, ink, 1.35),
        P('M 55 11 Q 58 7 63 8', 'none', p.paperWhite, 1.2, CAP),
        R(56, 3, 12, 3.5, p.cardSurface, ink, 1.2, 1),
        E(83, 16, 6.5, 8, p.sageSoft, ink, 1.25),
        R(80, 7, 6, 3, p.sageSoft, ink, 1.1, 1),
      ]),
    );
  } else if (spec.roomTier === 'bio_sanctuary' || spec.eraTier === 'future') {
    // Future bio-terrace floating glass shelf with botanical vial & hovering bio-orb (no 1970s vinyl LP)
    nodes.push(
      T(572, 118, [
        R(0, 24, 96, 6, p.sageSoft, p.sage, 1.4, 3),
        R(12, 6, 12, 18, p.skyBio, p.sage, 1.2, 5),
        L(18, 22, 18, 12, p.sage, 1.5, true),
        R(32, 10, 18, 14, p.cardSurface, p.sage, 1.2, 3),
        G({ 'data-il-amb-glow': 'true' }, [
          C(72, 11, 10, p.skyBio, p.sage, 1.4, 0.78),
          C(72, 11, 4, p.coral, 0.8),
        ]),
      ]),
    );
  } else {
    nodes.push(
      T(572, 118, [
        R(2, 31, 96, 4.5, p.faceInk, 0.11, 1),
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
export function buildCareerWorkspaceNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const ink = p.ink;
  const sw = 1.9;
  const gsh = (cx: number, cy: number, rx: number, ry: number): SvgNode =>
    defsPrefix ? E(cx, cy, rx, ry, svgUrl(defsPrefix, 'ground-sh')) : E(cx, cy, rx, ry, p.faceInk, 0.12);

  if (spec.ageStage === 'baby') {
    return buildPlayingNurseryPropsNodes(spec, p, defsPrefix);
  }

  if (spec.ageStage === 'child' || spec.ageStage === 'teen') {
    const piggyFill = spec.hasSavingHabit ? p.coralSoft : p.cardSurface;
    const piggyInk = spec.hasSavingHabit ? p.faceInk : ink;
    return [
      gsh(117, 394, 78, 9),
      T(38, 258, [
        R(0, 58, 158, 12, p.ochreSoft, ink, sw, 2),
        L(4, 61, 154, 61, p.paperWhite, 1.0, true, 0.35),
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
                P('M 124 34 Q 132 28 140 36 Q 132 42 124 34 Z', p.sage, 0.78),
                P('M 124 52 L 140 52 M 132 49 L 132 58', undefined, ink, 1.6, CAP),
              ]
          : []),
      ]),
    ];
  }

  if (spec.ageStage === 'senior' || spec.ageStage === 'bio_longevity' || spec.career === 'retired') {
    if (spec.roomTier === 'bio_sanctuary') {
      return [
        gsh(118, 394, 72, 9),
        T(42, 266, [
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
      gsh(118, 398, 42, 8),
      T(44, 286, [
        E(74, 48, 68, 14, p.ochreSoft, ink, sw),
        R(67, 62, 14, 48, p.wallAlt, ink, 1.7),
        E(74, 110, 32, 7, p.wallAlt, ink, 1.6),
        E(56, 36, 14, 11, p.sageSoft, ink, 1.6),
        P('M 42 36 C 35 32 35 42 42 40', 'none', ink, 1.5),
        P('M 70 34 L 78 28', 'none', ink, 1.7, CAP),
        R(88, 34, 12, 11, p.cardSurface, ink, 1.4, 2),
        R(106, 34, 12, 11, p.coralSoft, ink, 1.4, 2),
        G({ 'data-il-pose-motion': 'mug_steam' }, [
          P('M 94 31 Q 93 26 95 23', 'none', p.ochre, 1.0, CAP),
          P('M 112 31 Q 113 26 111 23', 'none', p.ochre, 1.0, CAP),
        ]),
      ]),
    ];
  }

  const deskBase: SvgNode[] = [
    R(0, 58, 154, 12, spec.eraTier === 'future' ? p.sageSoft : p.ochreSoft, ink, sw, spec.eraTier === 'future' ? 5 : 2),
    L(4, 61, 150, 61, p.paperWhite, 1.0, true, 0.34),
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
  } else if (spec.career === 'freelancer' && spec.eraTier !== 'future') {
    hardware = [
      P('M 18 58 L 24 24 L 42 18', 'none', ink, 2.0, CAP),
      P('M 34 22 L 50 12 L 56 22 Z', p.lamp, ink, 1.6, J),
      R(40, 44, 52, 14, p.cardSurface, ink, 1.5, 1.5),
      R(100, 34, 18, 24, p.sageSoft, ink, 1.5, 2),
      L(105, 20, 107, 34, p.coral, 2.2, true),
      L(112, 22, 111, 34, p.slate, 2.2, true),
    ];
  } else if (spec.year < 1985) {
    // 1975~1984 pre-PC adult desk: mechanical typewriter / quotation ledger & rotary dial phone
    hardware = [
      R(12, 38, 54, 20, p.ochre, ink, 1.6, 2, 0.5),
      L(18, 45, 60, 45, ink, 1.2),
      L(18, 51, 60, 51, ink, 1.2),
      ...(spec.career === 'fulltime_trader'
        ? buildRotaryPhoneNodes(78, 36, p)
        : [R(74, 44, 46, 14, p.cardSurface, ink, 1.5, 1.5)]),
      ...(!spec.isStrainedRoom ? [R(128, 38, 14, 20, p.sageSoft, ink, 1.4, 2)] : []),
    ];
  } else if (spec.year < 2005) {
    // 1985~2004 CRT era (1988~1999 adds classic PC통신 dial-up modem indicator box)
    const pcModem = (mx: number): SvgNode[] =>
      spec.year >= 1988 && spec.year < 2000
        ? [R(mx, 51, 22, 7, p.faceInk, ink, 1.1, 1.5), C(mx + 5, 54.5, 1.1, p.sage), C(mx + 11, 54.5, 1.1, p.ochre), C(mx + 17, 54.5, 1.1, p.coral)]
        : [];
    const mug = !spec.isStrainedRoom ? [R(128, 42, 14, 16, p.coralSoft, ink, 1.4, 2)] : [];
    hardware =
      spec.career === 'fulltime_trader' || spec.career === 'tech_it' || spec.career === 'startup_founder'
        ? [
            ...buildCrtMonitorNodes(10, 12, 54, 38, p, p.cardSurface, '21,37 30,27 40,32 52,22', spec.netWorthMan < 0 ? p.coral : p.sage, 8, 22, 7, 7, 24),
            ...buildCrtMonitorNodes(72, 18, 44, 32, p, p.slateSoft, undefined, undefined, 8, 18, 6, 6, 19, 3, 1.6),
            ...pcModem(55),
            ...mug,
          ]
        : [
            ...buildCrtMonitorNodes(10, 12, 54, 38, p, p.slateSoft, undefined, undefined, 8, 22, 7, 7, 24),
            ...pcModem(68),
            R(95, 42, 28, 16, p.cardSurface, ink, 1.5, 1.5),
            ...mug,
          ];
  } else if (spec.eraTier === 'future') {
    hardware =
      spec.career === 'fulltime_trader'
        ? [
            R(8, 12, 56, 36, p.skyBio, p.sage, 1.65, 8, 0.78),
            Y('16,38 28,26 42,32 56,18', spec.netWorthMan < 0 ? p.coral : p.sage, 2.0),
            R(70, 12, 52, 36, p.skyBio, p.sage, 1.65, 8, 0.78),
            Y('78,24 90,34 102,26 114,36', p.coral, 1.9),
            L(36, 48, 36, 58, p.sage, 2.2),
            L(96, 48, 96, 58, p.sage, 2.2),
          ]
        : [
            R(12, 12, 74, 38, p.skyBio, p.sage, 1.75, 9, 0.8),
            P('M 22 36 Q 36 22 50 32 T 78 22', 'none', spec.netWorthMan < 0 ? p.coral : p.sage, 2.1, CAP),
            L(49, 50, 49, 58, p.sage, 2.2),
            C(106, 42, 11, p.skyBio, p.sage, 1.5, 0.82),
            C(106, 42, 4, p.coral, 0.85),
            ...(!spec.isStrainedRoom ? [R(128, 42, 14, 16, p.sageSoft, p.sage, 1.35, 4)] : []),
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
      ...(spec.year >= 2010 && !spec.isStrainedRoom ? buildScreenDeviceNodes(130, 45, 11, 12, p, 1.5, 57.5, 1, 1.5) : []),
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
      ...(spec.year >= 2010 && !spec.isStrainedRoom
        ? [...buildSmartphoneDockNodes(122, 42, p), R(134, 42, 12, 16, p.coralSoft, ink, 1.4, 2)]
        : !spec.isStrainedRoom
          ? [R(128, 42, 14, 16, p.coralSoft, ink, 1.5, 2)]
          : []),
    ];
  } else {
    hardware = [
      R(14, 16, 62, 36, p.cardSurface, ink, 1.75, 2.5),
      Y('22,42 34,34 46,37 66,24', spec.netWorthMan < 0 ? p.coral : p.sage, 2.0),
      L(8, 55, 82, 55, ink, 2.6, true),
      R(88, 26, 12, 32, p.slateSoft, ink, 1.4),
      R(102, 28, 12, 30, p.ochreSoft, ink, 1.4),
      ...(spec.year >= 2010 && !spec.isStrainedRoom ? buildSmartphoneDockNodes(117, 42, p) : []),
      ...(!spec.isStrainedRoom ? [R(129, 42, 14, 16, p.coralSoft, ink, 1.4, 2)] : []),
    ];
  }

  const stressDeskCups: SvgNode[] = spec.isStrainedRoom
    ? [
        P('M 123 48 L 125 58 L 134 58 L 136 48 Z', p.ochreSoft, ink, 1.3),
        P('M 139 47 L 141 58 L 150 58 L 152 47 Z', p.cardSurface, ink, 1.3),
      ]
    : [];

  return [gsh(117, 394, 78, 9), T(40, 258, [...deskBase, ...hardware, ...stressDeskCups])];
}

/**
 * Right Furniture Zone reflecting Room Tier, Stance, and Health/Stress (Axes 2 & 3).
 */
export function buildRightFurnitureAndWellnessNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const ink = p.ink;
  const sw = 1.9;
  const nodes: SvgNode[] = [];
  const leafFill = spec.isStrainedRoom ? p.ochreSoft : p.sage;
  const gsh = (cx: number, cy: number, rx: number, ry: number): SvgNode =>
    defsPrefix ? E(cx, cy, rx, ry, svgUrl(defsPrefix, 'ground-sh')) : E(cx, cy, rx, ry, p.faceInk, 0.12);

  if (spec.roomTier === 'bio_sanctuary') {
    nodes.push(
      gsh(603, 388, 56, 9),
      T(546, 224, buildBioPodNodes(p, leafFill, p.sageSoft, ink)),
    );
  } else if (spec.roomTier === 'penthouse_estate' || (spec.year >= 1975 && spec.netWorthMan >= 60_000)) {
    // Tall floor lamp + indoor tree (right edge x=656 leaves 17px clearance to rest-3 aura x=673)
    const isWarmEvening =
      spec.reaction?.lighting === 'cozy_lamp' || spec.reaction?.lighting === 'night_study';
    nodes.push(
      gsh(578, 388, 22, 6.5),
      gsh(635, 388, 24, 7),
      spec.eraTier === 'future'
        ? T(556, 206, [
            // 2027~2055 AI-era architectural floor light pillar & hydroponic glass-column tree
            ...(isWarmEvening ? [G({ 'data-il-amb-glow': 'true' }, [E(20, 96, 28, 80, defsPrefix ? svgUrl(defsPrefix, 'lamp-halo') : p.ochre, defsPrefix ? 0.52 : 0.1)])] : []),
            R(11, 22, 18, 158, p.skyBio, p.sage, 1.6, 9, 0.56),
            L(20, 34, 20, 168, p.lamp, 2.8, true, isWarmEvening ? 0.95 : 0.72),
            E(20, 180, 16, 4.5, p.sageSoft, p.sage, 1.3),
            ...buildHydroponicPlanterNodes(54, 60, 46, 180, p, leafFill, 88, 1.7, 0.58, 2),
          ])
        : T(556, 206, [
            ...(isWarmEvening ? [P('M 6 44 L 38 44 L 52 178 L -8 178 Z', defsPrefix ? svgUrl(defsPrefix, 'beam-warm') : p.ochre, defsPrefix ? 0.52 : 0.1)] : []),
            G({ 'data-il-amb-glow': 'true' }, [E(22, 46, 24, 8, defsPrefix ? svgUrl(defsPrefix, 'lamp-halo') : p.ochre, defsPrefix ? (isWarmEvening ? 0.78 : 0.45) : (isWarmEvening ? 0.24 : 0.16))]),
            L(22, 40, 22, 180, ink, 2.4),
            L(4, 180, 40, 180, ink, 2.4, true),
            P('M 2 44 L 12 14 L 32 14 L 42 44 Z', p.lamp, ink, sw, J),
            ...buildPottedPlantNodes(79, 180, p, 42, 42, 64, 15.5, 9.5, leafFill, sw),
          ]),
    );
  } else if (spec.roomTier === 'hanok_floor') {
    nodes.push(
      gsh(605, 386, 66, 9),
      T(544, 272, [
        R(0, 44, 122, 68, p.wallAlt, null, 2),
        R(0, 44, 122, 68, p.ochre, ink, sw, 2, 0.45),
        ...(defsPrefix ? [R(0, 44, 122, 68, svgUrl(defsPrefix, 'char-shade'), 0.65, 2)] : []),
        L(61, 44, 61, 112, ink, 1.6),
        R(48, 70, 26, 12, p.ochre, ink, 1.0, 2, 0.55),
        C(54, 76, 2.8, ink),
        C(68, 76, 2.8, ink),
        R(14, 18, 94, 26, p.coralSoft, ink, 1.7, 6),
        L(22, 24, 100, 24, p.paperWhite, 1.0, true, 0.3),
        R(26, 0, 70, 18, p.sageSoft, ink, 1.6, 5),
      ]),
    );
  } else if (spec.roomTier === 'owned_home' || spec.roomTier === 'warm_home') {
    nodes.push(
      gsh(608, 388, 64, 9),
      spec.eraTier === 'future'
        ? T(550, 232, [
            // 2027+ AI-era architectural console cabinet with micro-hydroponic glass dome & holographic shelf bar
            R(0, 26, 114, 128, p.sageSoft, p.sage, 1.8, 10, 0.72),
            ...(defsPrefix ? [R(0, 26, 114, 128, svgUrl(defsPrefix, 'char-shade'), 0.55, 10)] : []),
            L(10, 68, 104, 68, p.sage, 1.35, true),
            L(10, 110, 104, 110, p.sage, 1.35, true),
            R(16, 38, 42, 24, p.skyBio, p.sage, 1.2, 5, 0.8),
            L(24, 50, 48, 50, p.coral, 1.6, true),
            C(84, 48, 12, p.skyBio, p.sage, 1.3, 0.82),
            C(84, 48, 4, p.ochre),
            ...buildHydroponicPlanterNodes(64, -14, 38, 26, p, leafFill, 4, 1.4, 0.62),
          ])
        : T(550, 232, [
            R(0, 24, 116, 130, p.ochreSoft, ink, sw, 2),
            ...(defsPrefix ? [R(0, 24, 116, 130, svgUrl(defsPrefix, 'char-shade'), 0.6, 2)] : []),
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
      gsh(612, 388, 52, 8),
      T(566, 304, [
        R(0, 26, 92, 56, p.wallAlt, ink, sw, 2),
        ...(defsPrefix ? [R(0, 26, 92, 56, svgUrl(defsPrefix, 'char-shade'), 0.65, 2)] : []),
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
      T(138, 412, [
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
              L(8, 10, 8, 23, p.windowFrame, 1.0, 0.45),
              L(40, 10, 40, 23, p.windowFrame, 1.0, 0.45),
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
      T(544, 412, [
        P('M 4 14 L 54 14 L 48 36 L 10 36 Z', p.ochreSoft, ink, 1.6, J),
        C(20, 10, 7, p.coralSoft, ink, 1.3),
        R(30, 2, 13, 12, p.sageSoft, ink, 1.3, 2),
      ]),
    );
  }

  return nodes;
}
