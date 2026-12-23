import {
  isKoreanWarYear,
  type DioramaSceneSpec,
} from './avatar-diorama.js';
import { DYNAMIC_CHARACTER_POSE_HOOKS } from './diorama-character-poses.js';
import {
  buildCharacterNodes as buildBaseCharacterNodes,
  type CharacterBuildOptions,
} from './diorama-character-svg.js';
import {
  COUNTRY_ROOM_THEMES,
  KR_ROOM_THEME,
  resolveCountryRoomTheme,
  type CountryRoomTheme,
  type WindowRect,
} from './diorama-country-themes.js';
import {
  buildCompanionsNodes,
  buildTemporaryVisitorNodes,
  resolveRoomCrowdLayout,
} from './diorama-crowd-svg.js';
import {
  buildDioramaSharedDefs,
  buildEraFloorOverlayNodes,
  resolveEraVisualTone,
} from './diorama-room-defs-svg.js';
import {
  buildMakerStageSvgTree,
  buildPortraitSvgTree,
  MAKER_STAGE_VIEWBOX,
  PORTRAIT_VIEWBOX,
} from './diorama-portrait-svg.js';
import { buildDioramaFxNodes } from './diorama-fx-svg.js';
import {
  buildAssetStanceWallNodes,
  buildCareerWorkspaceNodes,
  buildFamilyWallNodes,
  buildHabitTracePropsNodes,
  buildRightFurnitureAndWellnessNodes,
} from './diorama-room-props-svg.js';
import { buildLifeVenueNodes } from './diorama-venues-life.js';
import {
  buildChandelierNodes,
  buildFutureCeilingHalo,
  buildSkyAtmosphereNodes,
  buildStormRainNodes,
  buildVenueLightingLayer,
  resolveEffectiveSky,
  resolveVenueMarketTone,
} from './diorama-venues-shared.js';
import { buildWorkVenueNodes } from './diorama-venues-work.js';
import {
  DIORAMA_CSS_PALETTE,
  DIORAMA_LIGHT_PALETTE,
  serializeSvgTreeToString,
  SVG_JOIN as J,
  svgCirc as C,
  svgEl as el,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSO as SO,
  svgSD as SD,
  svgUrl,
  type DioramaPalette,
  type SvgNode,
  type SvgTagName,
} from './diorama-svg-primitives.js';

export function buildCharacterNodes(
  opts: CharacterBuildOptions,
  p: DioramaPalette,
  poseHooks = DYNAMIC_CHARACTER_POSE_HOOKS,
): SvgNode {
  return buildBaseCharacterNodes(opts, p, poseHooks);
}

export {
  buildMakerStageSvgTree,
  buildPortraitSvgTree,
  COUNTRY_ROOM_THEMES,
  DIORAMA_CSS_PALETTE,
  DIORAMA_LIGHT_PALETTE,
  KR_ROOM_THEME,
  MAKER_STAGE_VIEWBOX,
  PORTRAIT_VIEWBOX,
  resolveCountryRoomTheme,
  serializeSvgTreeToString,
  type CharacterBuildOptions,
  type CountryRoomTheme,
  type DioramaPalette,
  type SvgNode,
  type SvgTagName,
  type WindowRect,
};

export const DIORAMA_VIEWBOX = '0 0 720 480';

const hLine = (y: number, col: string, sw: number, op?: number) =>
  L(-700, y, 1420, y, col, sw, op);
const fullWash = (fill: string, op: number) =>
  R(-700, -420, 2120, 1360, fill, op);

function buildCeilingShellNodes(
  eraTone: ReturnType<typeof resolveEraVisualTone>,
  p: DioramaPalette,
): SvgNode[] {
  const ceilFill =
    eraTone === 'future_bio'
      ? p.skyBio
      : eraTone === 'future_ai'
        ? p.slateSoft
        : p.wallAlt;
  const trimCol =
    eraTone === 'future_bio' || eraTone === 'future_ai'
      ? p.sage
      : eraTone === 'classic'
        ? p.windowFrame
        : p.floorLine;
  return [
    R(-700, -420, 2120, 462, ceilFill, eraTone === 'modern' ? 0.55 : 0.72),
    hLine(36, trimCol, 0.9, 0.42),
    hLine(42, trimCol, 1.4),
  ];
}

function buildCeilingLampNodes(spec: DioramaSceneSpec, p: DioramaPalette, clipId: string): SvgNode[] {
  const ink = p.ink;
  const warmHalo = svgUrl(clipId, 'lamp-halo');
  const coolHalo = svgUrl(clipId, 'screen-halo');
  const dim = spec.financialMood === 'bankruptcy_danger' ? 0.52 : 1;
  if (spec.roomTier === 'bio_sanctuary') {
    return [
      G({ 'data-il-amb-glow': 'true' }, [E(360, 32, 68, 18, coolHalo, Number((0.72 * dim).toFixed(2)))]),
      L(360, -420, 360, 24, p.sage, 1.8),
      E(360, 30, 46, 7, p.lamp, p.sage, 1.8, 0.72),
    ];
  }
  if (spec.roomTier === 'penthouse_estate') {
    if (spec.eraTier === 'future') {
      return [
        G({ 'data-il-amb-glow': 'true' }, [E(360, 32, 78, 16, coolHalo, Number((0.65 * dim).toFixed(2)))]),
        ...buildFutureCeilingHalo(360, 62, p),
        E(360, 31, 36, 4.2, 'none', p.ochre, 1.25, SO(0.72)),
      ];
    }
    return [
      G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 72, 16, warmHalo, Number((0.72 * dim).toFixed(2)))]),
      ...buildChandelierNodes(360, 48, 40, p, true),
    ];
  }
  if (spec.eraTier === 'future') {
    return [
      G({ 'data-il-amb-glow': 'true' }, [E(360, 34, 62, 14, coolHalo, Number((0.65 * dim).toFixed(2)))]),
      L(332, -420, 332, 24, p.sage, 1.4, 0.7),
      L(388, -420, 388, 24, p.sage, 1.4, 0.7),
      R(318, 24, 84, 8, p.lamp, p.sage, 1.5, 4, 0.8),
    ];
  }
  if (
    spec.roomTier === 'hanok_floor' ||
    (spec.year < 1956 && (spec.roomTier === 'owned_home' || spec.roomTier === 'warm_home'))
  ) {
    return [
      G({ 'data-il-amb-glow': 'true' }, [E(360, 44, 42, 14, warmHalo, Number((0.8 * dim).toFixed(2)))]),
      L(360, -420, 360, 20, p.windowFrame, 2.0),
      R(344, 20, 32, 26, p.lamp, p.windowFrame, 1.8, 4),
      L(360, 20, 360, 46, p.windowFrame, 1.1),
      L(346, 33, 374, 33, p.windowFrame, 0.9, 0.55),
    ];
  }
  return [
    G({ 'data-il-amb-glow': 'true' }, [
      E(360, 44, 42, 13, warmHalo, Number((0.78 * dim).toFixed(2))),
      E(360, 44, 24, 6, p.ochre, Number((0.14 * dim).toFixed(2))),
    ]),
    L(360, -420, 360, 22, ink, 1.8),
    P('M 336 42 L 348 22 L 372 22 L 384 42 Z', p.lamp, ink, 1.6, J),
    L(349, 25, 371, 25, p.paperWhite, 0.9, true, 0.45),
  ];
}

function buildEraWindowNodes(
  spec: DioramaSceneSpec,
  theme: CountryRoomTheme,
  p: DioramaPalette,
  clipId: string,
): SvgNode[] {
  const isPanoramic = spec.roomTier === 'penthouse_estate' || spec.roomTier === 'bio_sanctuary';
  const rect: WindowRect = isPanoramic
    ? { x: 176, y: 66, w: 368, h: 170, rx: spec.roomTier === 'bio_sanctuary' ? 20 : spec.eraTier === 'future' ? 14 : 3 }
    : { x: 214, y: 68, w: 292, h: 164, rx: spec.eraTier === 'future' ? 12 : 3 };

  const { lighting, isStorm, isSunset, isWartime, isOvercast } = resolveEffectiveSky(spec, p);
  const insideChildren: SvgNode[] = [
    ...buildSkyAtmosphereNodes(rect, spec, p, {
      bioSky: spec.eraWindow === 'bio_2056' || spec.eraTier === 'future',
      includeRain: false,
      defsPrefix: clipId,
    }),
    ...theme.buildSkylineNodes(spec, rect, p),
    ...(isStorm ? buildStormRainNodes(rect, isPanoramic ? 10 : 8, p) : []),
  ];

  const nodes: SvgNode[] = [
    el('defs', undefined, [
      el('clipPath', { id: clipId }, [
        el('rect', { x: rect.x, y: rect.y, width: rect.w, height: rect.h, rx: rect.rx }),
      ]),
    ]),
    G({ clipPath: `url(#${clipId})` }, insideChildren),
    ...theme.buildWindowFrameNodes(spec, rect, p, clipId),
  ];

  // Dynamic room lighting beams & atmospheric light shifts (soft gradient shafts + sunlit dust motes)
  const beamWarm = svgUrl(clipId, 'beam-warm');
  const beamSunset = svgUrl(clipId, 'beam-sunset');
  const beamCool = svgUrl(clipId, 'beam-cool');
  const lampHalo = svgUrl(clipId, 'lamp-halo');
  const screenHalo = svgUrl(clipId, 'screen-halo');
  const motes: SvgNode[] = [
    G({ 'data-il-amb-mote': 'a' }, [C(302, 294, 1.8, p.paperWhite, 0.56), C(414, 336, 1.5, p.ochre, 0.44)]),
    G({ 'data-il-amb-mote': 'b' }, [C(382, 272, 1.5, p.paperWhite, 0.48), C(328, 358, 1.4, p.ochre, 0.4)]),
  ];
  const lightingNodes: SvgNode[] = [];
  const coneTopY =
    spec.roomTier === 'penthouse_estate'
      ? spec.eraTier === 'future'
        ? 35
        : 32
      : spec.roomTier === 'bio_sanctuary'
        ? 37
        : spec.eraTier === 'future'
          ? 32
          : spec.roomTier === 'hanok_floor' ||
              (spec.year < 1956 && (spec.roomTier === 'owned_home' || spec.roomTier === 'warm_home'))
            ? 46
            : 42;
  const hasStudyDesk =
    spec.ageStage !== 'baby' &&
    spec.ageStage !== 'senior' &&
    spec.ageStage !== 'bio_longevity' &&
    spec.career !== 'retired';
  const hasHomeScreen =
    spec.roomTier === 'bio_sanctuary' ||
    (hasStudyDesk &&
      spec.ageStage !== 'child' &&
      spec.ageStage !== 'teen' &&
      spec.year >= 1985 &&
      !(spec.career === 'freelancer' && spec.eraTier !== 'future'));
  if (lighting === 'night_study') {
    lightingNodes.push(
      fullWash(p.slate, 0.11),
      ...(hasStudyDesk
        ? [
            E(114, 298, 102, 56, lampHalo, 0.65),
            P('M 42 316 L 194 316 L 234 426 L 16 426 Z', beamWarm, 0.82),
            E(116, 334, 90, 28, lampHalo, 0.52),
          ]
        : [P(`M 334 ${coneTopY} L 386 ${coneTopY} L 520 438 L 200 438 Z`, beamWarm, 0.62)]),
    );
  } else if (lighting === 'cozy_lamp') {
    if (spec.roomTier === 'penthouse_estate') {
      lightingNodes.push(P(`M 304 ${coneTopY} L 416 ${coneTopY} L 584 438 L 136 438 Z`, beamWarm, 0.38));
    }
    lightingNodes.push(
      P(`M 334 ${coneTopY} L 386 ${coneTopY} L 538 438 L 182 438 Z`, beamWarm, 0.74),
      ...motes,
    );
  } else if (lighting === 'screen_glow') {
    lightingNodes.push(
      ...(hasHomeScreen
        ? [
            G({ 'data-il-amb-glow': 'true' }, [
              E(116, 286, 86, 42, screenHalo, 0.84),
              E(122, 332, 92, 34, screenHalo, 0.64),
            ]),
          ]
        : [P(`M 334 ${coneTopY} L 386 ${coneTopY} L 520 438 L 200 438 Z`, beamWarm, 0.6)]),
    );
  } else if (lighting === 'storm_dim') {
    lightingNodes.push(fullWash(p.slate, 0.1));
  } else if (isWartime && (lighting === 'default' || lighting === 'morning_fresh' || lighting === 'warm_sunset')) {
    lightingNodes.push(fullWash(p.slate, 0.08));
  } else if (isOvercast && lighting === 'default') {
    lightingNodes.push(
      fullWash(p.slate, 0.05),
      P(
        `M ${rect.x + 24} ${rect.y + rect.h} L ${rect.x + rect.w - 16} ${rect.y + rect.h} L ${rect.x + rect.w + 42} 430 L ${rect.x - 16} 430 Z`,
        beamCool,
        0.42,
      ),
    );
  } else if (!isStorm && !spec.isStrainedRoom) {
    const eraTone = resolveEraVisualTone(spec);
    const beamOpacity =
      lighting === 'warm_sunset'
        ? 0.72
        : lighting === 'morning_fresh'
          ? 0.58
          : spec.isHealthyVibrant
            ? 0.44
            : 0.34;
    const clearBeam =
      eraTone === 'future_bio' || eraTone === 'future_ai' ? beamCool : beamWarm;
    lightingNodes.push(
      P(
        `M ${rect.x + 24} ${rect.y + rect.h} L ${rect.x + rect.w - 16} ${rect.y + rect.h} L ${rect.x + rect.w + 42} 430 L ${rect.x - 16} 430 Z`,
        isSunset ? beamSunset : clearBeam,
        beamOpacity,
      ),
      ...motes,
    );
  }

  if (lightingNodes.length > 0) {
    nodes.push(G({ 'data-il-lighting-layer': lighting }, lightingNodes));
  }

  return nodes;
}

function buildRoomShellNodes(
  spec: DioramaSceneSpec,
  theme: CountryRoomTheme,
  p: DioramaPalette,
  clipId: string,
): SvgNode[] {
  const eraTone = resolveEraVisualTone(spec);
  const isFuture = eraTone === 'future_ai' || eraTone === 'future_bio';
  const isHanok = spec.roomTier === 'hanok_floor';
  const rugRx =
    spec.roomTier === 'penthouse_estate' || spec.roomTier === 'owned_home' ? 216 : 168;
  const rugNodes: SvgNode[] = isFuture
    ? [
        // Futuristic glowing biophilic/holo floor sanctuary pad (no traditional tasseled rug)
        E(360, 411, rugRx + 14, 36, svgUrl(clipId, 'screen-halo'), 0.42),
        E(360, 408, rugRx, 32, eraTone === 'future_bio' ? p.skyBio : p.slateSoft, p.sage, 1.6, 0.76),
        E(360, 408, rugRx - 14, 24, 'none', p.sage, 1.15, SO(0.55)),
        E(360, 408, rugRx - 34, 17, 'none', p.paperWhite, 0.9, SO(0.32)),
      ]
    : isHanok
      ? [
          // Traditional hanok woven reed mat (꽃돗자리) with warm ochre/coral trim
          E(360, 412, rugRx + 10, 35, svgUrl(clipId, 'ground-sh')),
          E(360, 408, rugRx, 32, p.ochreSoft, p.windowFrame, 1.7),
          E(360, 408, rugRx - 9, 27, 'none', p.coral, 1.6, SO(0.56)),
          E(360, 408, rugRx - 20, 21, 'none', p.windowFrame, 0.95, SD('5 4', 0.36)),
        ]
      : [
          E(360, 412, rugRx + 10, 35, svgUrl(clipId, 'ground-sh')),
          E(360, 408, rugRx, 32, p.rug, p.inkSoft, 1.5, SO(0.52)),
          E(360, 408, rugRx - 16, 25, 'none', p.inkSoft, 1.05, SD('4 4', 0.28)),
          ...([-1, 1] as const).flatMap((s) =>
            [-7, 0, 7].map((dy) =>
              L(360 + (rugRx - 1) * s, 408 + dy, 360 + (rugRx + 6) * s, 408 + dy, p.inkSoft, 0.9, true, 0.34),
            ),
          ),
        ];
  return [
    R(-700, 42, 2120, 304, svgUrl(clipId, 'wall-g')),
    ...buildCeilingShellNodes(eraTone, p),
    ...theme.buildWallFinishNodes(spec, p, clipId),
    R(-700, 42, 2120, 304, svgUrl(clipId, 'wall-vig')),
    ...buildCeilingLampNodes(spec, p, clipId),
    R(-700, 346, 2120, 600, svgUrl(clipId, 'floor-g')),
    ...buildEraFloorOverlayNodes(eraTone, p, clipId),
    ...(eraTone === 'modern' ? [R(-700, 346, 2120, 600, svgUrl(clipId, 'wood-grain'), 0.65)] : []),
    hLine(350, p.faceInk, 1.6, 0.14),
    hLine(346, isFuture ? p.sage : isHanok ? p.windowFrame : p.ink, 2.2),
    ...(!isFuture
      ? [
          hLine(378, isHanok ? p.windowFrame : p.floorLine, 1.2, isHanok ? 0.52 : 0.72),
          hLine(412, isHanok ? p.windowFrame : p.floorLine, 1.2, isHanok ? 0.44 : 0.62),
          hLine(448, isHanok ? p.windowFrame : p.floorLine, 1.2, isHanok ? 0.36 : 0.5),
          ...([110, 236, 484, 610] as const).map((fx) =>
            L(fx, 346, fx < 360 ? fx - 44 : fx + 44, 480, isHanok ? p.windowFrame : p.floorLine, 1.0, isHanok ? 0.36 : 0.34),
          ),
        ]
      : []),
    ...rugNodes,
  ];
}

function buildFinancialMoodHomeNodes(
  spec: DioramaSceneSpec,
  p: DioramaPalette,
  clipId: string,
): SvgNode[] {
  if (spec.ageStage === 'baby') return [];
  const ink = p.ink;
  if (spec.financialMood === 'bankruptcy_danger') {
    return [
      G({ 'data-il-bankruptcy-props': 'true' }, [
        E(63, 426, 31, 5.5, svgUrl(clipId, 'ground-sh')),
        // Packed cardboard moving box cleanly between study books (x<=30) and strained notices (x>=138)
        R(38, 386, 50, 38, p.ochreSoft, ink, 1.65, 1.5),
        L(38, 396, 88, 396, ink, 1.3),
        R(57, 386, 12, 16, p.ochre, ink, 1.0, 0.5, 0.7),
        L(46, 409, 62, 409, p.inkSoft, 1.1, true, 0.65),
        // Red-stamped overdue notice envelopes beside the box
        R(92, 406, 25, 16, p.cardSurface, ink, 1.35, 1, { transform: 'rotate(-7 104 414)' }),
        P('M 92 406 L 104.5 414.5 L 117 406', 'none', p.inkSoft, 1.0, { transform: 'rotate(-7 104 414)' }),
        C(110, 416, 2.7, p.coral),
        R(106, 412, 24, 15, p.coralSoft, ink, 1.35, 1, { transform: 'rotate(6 118 419)' }),
        C(122, 421, 2.5, p.coral),
      ]),
    ];
  }
  if (spec.financialMood === 'affluent') {
    const isPanoramic = spec.roomTier === 'penthouse_estate' || spec.roomTier === 'bio_sanctuary';
    const px = isPanoramic ? 208 : 246;
    const sillY = isPanoramic ? 238 : 234;
    const potTop = sillY - 12;
    return [
      G({ 'data-il-financial-mood': 'affluent' }, [
        E(360, 408, 148, 20, p.ochre, 0.08),
        // Brass-rimmed window-sill accent planter inside inner-left sill past curtain drape
        R(px, potTop, 16, 12, p.ochreSoft, p.ochre, 1.3, 1.5),
        L(px + 8, potTop, px + 8, potTop - 10, p.sage, 1.5, true),
        E(px + 4, potTop - 7, 5, 3, p.sage, ink, 0.9),
        E(px + 12, potTop - 8, 5, 3, p.sage, ink, 0.9),
        L(px - 4, sillY, px + 20, sillY, p.ochre, 1.3, true, 0.68),
      ]),
    ];
  }
  return [];
}

export function buildDioramaSvgTree(
  spec: DioramaSceneSpec,
  palette: DioramaPalette = DIORAMA_CSS_PALETTE,
  clipId = 'il-dio-win-clip',
): SvgNode[] {
  const theme = resolveCountryRoomTheme(spec.countryId);
  const location = spec.location ?? 'home';
  const reaction = spec.reaction;
  const keepHomeFamily =
    location === 'home' ||
    location === 'banquet' ||
    location === 'cafe_street' ||
    location === 'park_gym';
  const crowdSpec: DioramaSceneSpec = keepHomeFamily
    ? spec
    : {
        ...spec,
        hasPartnerInHome: false,
        hasYoungChild: false,
      };
  const layout = resolveRoomCrowdLayout(crowdSpec);
  const backdropNodes: SvgNode[] =
    location !== 'home'
      ? [
          G(
            {
              'data-il-venue-backdrop': location,
              'data-il-venue-era': spec.eraTier,
              ...(isKoreanWarYear(spec.year) ? { 'data-il-venue-wartime': 'true' } : {}),
              ...(location === 'market_floor' || location === 'office'
                ? { 'data-il-venue-regime': resolveVenueMarketTone(spec) }
                : {}),
            },
            location === 'school' ||
              location === 'office' ||
              location === 'market_floor' ||
              location === 'contract_office' ||
              location === 'bio_lab'
              ? buildWorkVenueNodes(location, spec, palette, clipId)
              : buildLifeVenueNodes(location, spec, palette, clipId),
          ),
          ...buildVenueLightingLayer(spec, palette, location, clipId),
        ]
      : [
          ...buildRoomShellNodes(spec, theme, palette, clipId),
          ...buildEraWindowNodes(spec, theme, palette, clipId),
          ...buildAssetStanceWallNodes(spec, palette, clipId),
          ...buildFamilyWallNodes(spec, palette, clipId),
          ...buildCareerWorkspaceNodes(spec, palette, clipId),
          ...buildRightFurnitureAndWellnessNodes(spec, palette, clipId),
          ...buildHabitTracePropsNodes(spec, palette),
          ...buildFinancialMoodHomeNodes(spec, palette, clipId),
        ];

  const nodes: SvgNode[] = [
    buildDioramaSharedDefs(clipId, spec, palette),
    ...backdropNodes,
    ...buildCompanionsNodes(crowdSpec, layout, palette, clipId),
    ...buildTemporaryVisitorNodes(crowdSpec, layout, palette, clipId),
    buildCharacterNodes(
      {
        avatar: spec.avatar,
        age: spec.age,
        year: spec.year,
        ageStage: spec.ageStage,
        outfit: spec.outfit,
        mood: spec.mood,
        fatigue: spec.fatigue,
        bioAugmentLevel: spec.bioAugmentLevel,
        x: layout.heroX,
        y: 408,
        scaleMultiplier: layout.heroScale,
        includeGroundShadow: true,
        isProtagonist: true,
        pose: reaction?.pose ?? 'stand',
        activity: reaction?.activity,
        greetSide: layout.heroGreetSide,
        bubbleIcon: reaction?.bubbleIcon ?? 'none',
        reactionKey: reaction?.reactionKey,
        defsPrefix: clipId,
        blinkRole: 'hero',
      },
      palette,
      DYNAMIC_CHARACTER_POSE_HOOKS,
    ),
    ...buildDioramaFxNodes(spec.fx ?? 'none', spec.sceneCutKey ?? 'idle', palette, spec.year, clipId),
  ];

  if (location === 'home' && spec.financialMood === 'bankruptcy_danger') {
    nodes.push(fullWash(palette.slate, 0.11));
  } else if (spec.isStrainedRoom && location === 'home') {
    nodes.push(fullWash(palette.slate, 0.06));
  }

  return nodes;
}
