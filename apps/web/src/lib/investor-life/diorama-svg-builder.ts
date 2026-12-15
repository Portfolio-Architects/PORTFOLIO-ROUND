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
  svgEl as el,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgSO as SO,
  svgSD as SD,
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

function buildCeilingShellNodes(p: DioramaPalette): SvgNode[] {
  return [
    R(-700, -420, 2120, 462, p.wallAlt, 0.55),
    hLine(36, p.floorLine, 0.9, 0.42),
    hLine(42, p.floorLine, 1.4),
  ];
}

function buildCeilingLampNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const ink = p.ink;
  if (spec.roomTier === 'bio_sanctuary') {
    return [
      E(360, 32, 54, 11, p.sage, 0.14),
      L(360, -420, 360, 24, p.sage, 1.8),
      E(360, 30, 46, 7, p.lamp, p.sage, 1.8, 0.72),
    ];
  }
  if (spec.roomTier === 'penthouse_estate') {
    if (spec.eraTier === 'future') {
      return [
        ...buildFutureCeilingHalo(360, 62, p),
        E(360, 31, 36, 4.2, 'none', p.ochre, 1.25, SO(0.72)),
      ];
    }
    return buildChandelierNodes(360, 48, 40, p, true);
  }
  if (spec.eraTier === 'future') {
    return [
      E(360, 34, 48, 8, p.sage, 0.14),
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
      E(360, 47, 26, 7, p.ochre, 0.2),
      L(360, -420, 360, 20, p.windowFrame, 2.0),
      R(344, 20, 32, 26, p.lamp, p.windowFrame, 1.8, 4),
      L(360, 20, 360, 46, p.windowFrame, 1.1),
    ];
  }
  return [
    E(360, 44, 24, 6, p.ochre, 0.22),
    L(360, -420, 360, 22, ink, 1.8),
    P('M 336 42 L 348 22 L 372 22 L 384 42 Z', p.lamp, ink, 1.6, J),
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
    ...theme.buildWindowFrameNodes(spec, rect, p),
  ];

  // Dynamic room lighting beams & atmospheric light shifts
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
            E(114, 298, 96, 52, p.ochre, 0.17),
            P('M 42 316 L 194 316 L 234 426 L 16 426 Z', p.ochre, 0.2),
            E(116, 334, 86, 26, p.ochre, 0.14),
          ]
        : [P(`M 334 ${coneTopY} L 386 ${coneTopY} L 520 438 L 200 438 Z`, p.ochre, 0.14)]),
    );
  } else if (lighting === 'cozy_lamp') {
    if (spec.roomTier === 'penthouse_estate') {
      lightingNodes.push(P(`M 304 ${coneTopY} L 416 ${coneTopY} L 584 438 L 136 438 Z`, p.ochre, 0.08));
    }
    lightingNodes.push(P(`M 334 ${coneTopY} L 386 ${coneTopY} L 538 438 L 182 438 Z`, p.ochre, 0.17));
  } else if (lighting === 'screen_glow') {
    lightingNodes.push(
      ...(hasHomeScreen
        ? [E(116, 286, 86, 42, p.sage, 0.2), E(122, 332, 92, 34, p.slate, 0.16)]
        : [P(`M 334 ${coneTopY} L 386 ${coneTopY} L 520 438 L 200 438 Z`, p.ochre, 0.14)]),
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
        p.skylineFar,
        0.07,
      ),
    );
  } else if (!isStorm && !spec.isStrainedRoom) {
    const beamOpacity =
      lighting === 'warm_sunset'
        ? 0.19
        : lighting === 'morning_fresh'
          ? 0.14
          : spec.isHealthyVibrant
            ? 0.1
            : 0.06;
    lightingNodes.push(
      P(
        `M ${rect.x + 24} ${rect.y + rect.h} L ${rect.x + rect.w - 16} ${rect.y + rect.h} L ${rect.x + rect.w + 42} 430 L ${rect.x - 16} 430 Z`,
        isSunset ? p.coralSoft : p.ochre,
        beamOpacity,
      ),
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
): SvgNode[] {
  const rugRx =
    spec.roomTier === 'penthouse_estate' || spec.roomTier === 'owned_home' ? 216 : 168;
  return [
    R(-700, 42, 2120, 304, p.wall),
    ...buildCeilingShellNodes(p),
    ...theme.buildWallFinishNodes(spec, p),
    ...buildCeilingLampNodes(spec, p),
    R(-700, 346, 2120, 600, p.floor),
    hLine(350, p.faceInk, 1.6, 0.14),
    hLine(346, p.ink, 2.2),
    hLine(378, p.floorLine, 1.2, 0.72),
    hLine(412, p.floorLine, 1.2, 0.62),
    hLine(448, p.floorLine, 1.2, 0.5),
    E(
      360,
      408,
      rugRx,
      32,
      spec.roomTier === 'bio_sanctuary' ? p.sageSoft : p.rug,
      p.inkSoft,
      1.5,
      SO(0.52),
    ),
    E(
      360,
      408,
      rugRx - 16,
      25,
      'none',
      p.inkSoft,
      1.05,
      SD('4 4', 0.28),
    ),
  ];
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
          ...buildVenueLightingLayer(spec, palette, location),
        ]
      : [
          ...buildRoomShellNodes(spec, theme, palette),
          ...buildEraWindowNodes(spec, theme, palette, clipId),
          ...buildAssetStanceWallNodes(spec, palette),
          ...buildFamilyWallNodes(spec, palette),
          ...buildCareerWorkspaceNodes(spec, palette),
          ...buildRightFurnitureAndWellnessNodes(spec, palette),
          ...buildHabitTracePropsNodes(spec, palette),
        ];

  const nodes: SvgNode[] = [
    ...backdropNodes,
    ...buildCompanionsNodes(crowdSpec, layout, palette),
    ...buildTemporaryVisitorNodes(crowdSpec, layout, palette),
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
      },
      palette,
      DYNAMIC_CHARACTER_POSE_HOOKS,
    ),
    ...buildDioramaFxNodes(spec.fx ?? 'none', spec.sceneCutKey ?? 'idle', palette, spec.year),
  ];

  if (spec.isStrainedRoom && location === 'home') {
    nodes.push(fullWash(palette.slate, 0.06));
  }

  return nodes;
}
