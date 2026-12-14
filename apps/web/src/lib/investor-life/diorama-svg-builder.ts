import {
  isKoreanWarYear,
  type DioramaAgeStage,
  type DioramaOutfitKind,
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
  buildHeartNode,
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
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgEl as el,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  type DioramaPalette,
  type SvgNode,
  type SvgTagName,
} from './diorama-svg-primitives.js';
import type { DioramaVisitorRole } from './types.js';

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

function resolveAdultStage(ageStage: DioramaAgeStage): DioramaAgeStage {
  return ageStage === 'bio_longevity' ||
    ageStage === 'senior' ||
    ageStage === 'older_adult' ||
    ageStage === 'midlife'
    ? ageStage
    : 'young_adult';
}

const hLine = (y: number, col: string, sw: number, op?: number) =>
  L(-700, y, 1420, y, col, sw, false, op);
const fullWash = (fill: string, op: number) =>
  R(-700, -420, 2120, 1360, fill, undefined, undefined, undefined, op);

function buildCeilingShellNodes(p: DioramaPalette): SvgNode[] {
  return [
    R(-700, -420, 2120, 462, p.wallAlt, undefined, undefined, undefined, 0.55),
    hLine(36, p.floorLine, 0.9, 0.42),
    hLine(42, p.floorLine, 1.4),
  ];
}

function buildCeilingLampNodes(spec: DioramaSceneSpec, p: DioramaPalette): SvgNode[] {
  const ink = p.ink;
  if (spec.roomTier === 'bio_sanctuary') {
    return [
      E(360, 32, 54, 11, p.sage, undefined, undefined, 0.14),
      L(360, -420, 360, 24, p.sage, 1.8),
      E(360, 30, 46, 7, p.lamp, p.sage, 1.8, 0.72),
    ];
  }
  if (spec.roomTier === 'penthouse_estate') {
    return buildChandelierNodes(360, 48, 40, p, { multiGlow: true });
  }
  if (
    spec.roomTier === 'hanok_floor' ||
    (spec.year < 1956 && (spec.roomTier === 'owned_home' || spec.roomTier === 'warm_home'))
  ) {
    return [
      E(360, 47, 26, 7, p.ochre, undefined, undefined, 0.2),
      L(360, -420, 360, 20, p.windowFrame, 2.0),
      R(344, 20, 32, 26, p.lamp, p.windowFrame, 1.8, 4),
      L(360, 20, 360, 46, p.windowFrame, 1.1),
    ];
  }
  return [
    E(360, 44, 24, 6, p.ochre, undefined, undefined, 0.22),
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
    ? { x: 176, y: 66, w: 368, h: 170, rx: spec.roomTier === 'bio_sanctuary' ? 20 : 3 }
    : { x: 214, y: 68, w: 292, h: 164, rx: 3 };

  const { lighting, isStorm, isSunset, isWartime, isOvercast } = resolveEffectiveSky(spec, p);
  const insideChildren: SvgNode[] = [
    ...buildSkyAtmosphereNodes(rect, spec, p, {
      bioSky: spec.eraWindow === 'bio_2056',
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
  if (lighting === 'night_study') {
    lightingNodes.push(
      fullWash(p.slate, 0.11),
      E(114, 298, 96, 52, p.ochre, undefined, undefined, 0.17),
      P('M 42 316 L 194 316 L 234 426 L 16 426 Z', p.ochre, undefined, undefined, 0.2),
      E(116, 334, 86, 26, p.ochre, undefined, undefined, 0.14),
    );
  } else if (lighting === 'cozy_lamp') {
    const coneTopY =
      spec.roomTier === 'penthouse_estate'
        ? 32
        : spec.roomTier === 'bio_sanctuary'
          ? 37
          : spec.roomTier === 'hanok_floor'
            ? 46
            : 42;
    if (spec.roomTier === 'penthouse_estate') {
      lightingNodes.push(P(`M 304 ${coneTopY} L 416 ${coneTopY} L 584 438 L 136 438 Z`, p.ochre, undefined, undefined, 0.08));
    }
    lightingNodes.push(P(`M 334 ${coneTopY} L 386 ${coneTopY} L 538 438 L 182 438 Z`, p.ochre, undefined, undefined, 0.17));
  } else if (lighting === 'screen_glow') {
    // Anchor luminous screen halo around desk monitors (y=244..366), clear of wall frame & whiteboard
    lightingNodes.push(
      E(116, 286, 86, 42, p.sage, undefined, undefined, 0.2),
      E(122, 332, 92, 34, p.slate, undefined, undefined, 0.16),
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
        undefined,
        undefined,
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
        undefined,
        undefined,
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
      { strokeOpacity: 0.52 },
    ),
    E(
      360,
      408,
      rugRx - 16,
      25,
      'none',
      p.inkSoft,
      1.05,
      { strokeOpacity: 0.28, strokeDasharray: '4 4' },
    ),
  ];
}

interface RoomCrowdLayout {
  visitorX: number;
  visitorScale: number;
  visitorElderScale: number;
  heroX: number;
  heroScale: number;
  heroGreetSide: 'left' | 'right';
  partnerX: number;
  partnerScale: number;
  childX: number;
  childScales: readonly [number, number, number];
  teaCupsX: number;
  heartsX: number;
}

const DEFAULT_CROWD_LAYOUT: RoomCrowdLayout = {
  visitorX: 236,
  visitorScale: 1.86,
  visitorElderScale: 1.84,
  heroX: 360,
  heroScale: 2.02,
  heroGreetSide: 'right',
  partnerX: 436,
  partnerScale: 1.86,
  childX: 446,
  childScales: [1.54, 1.6, 1.68],
  teaCupsX: 370,
  heartsX: 474,
};

function resolveRoomCrowdLayout(spec: DioramaSceneSpec): RoomCrowdLayout {
  const active = spec.reaction && spec.ageStage !== 'baby' ? spec.reaction : null;
  const hasLeft = Boolean(active) && usesLeftTemporaryVisitorSlot(active!.visitor, spec);
  const isDate = !spec.hasPartnerInHome && active?.visitor === 'partner_date';
  const hasPartner = spec.hasPartnerInHome || isDate;
  const rawX = active ? 344 + active.characterXOffset : 344;
  const clamp = (lo: number, hi: number) => Math.max(lo, Math.min(hi, rawX));

  if (hasLeft && spec.hasPartnerInHome && spec.hasYoungChild) {
    return { ...DEFAULT_CROWD_LAYOUT, visitorX: 208, visitorScale: 1.6, visitorElderScale: 1.58, heroX: 316, heroScale: 1.7, partnerX: 426, partnerScale: 1.62, childX: 520, childScales: [1.44, 1.5, 1.56], teaCupsX: 262, heartsX: 462 };
  }
  if (hasLeft && spec.hasPartnerInHome) {
    return { ...DEFAULT_CROWD_LAYOUT, visitorX: 220, visitorScale: 1.72, visitorElderScale: 1.7, heroX: 342, heroScale: 1.84, partnerX: 466, partnerScale: 1.76, teaCupsX: 281, heartsX: 500 };
  }
  if (hasLeft && spec.hasYoungChild) {
    return { ...DEFAULT_CROWD_LAYOUT, visitorX: 224, visitorScale: 1.72, visitorElderScale: 1.7, heroX: 346, heroScale: 1.84, childX: 468, childScales: [1.5, 1.56, 1.62], teaCupsX: 285, heartsX: 458 };
  }
  if (hasLeft) {
    return { ...DEFAULT_CROWD_LAYOUT, heroX: clamp(372, 420), heroScale: 2.0, teaCupsX: 306 };
  }
  if (hasPartner && spec.hasYoungChild) {
    return { ...DEFAULT_CROWD_LAYOUT, heroX: active ? clamp(224, 292) : 290, heroScale: 1.9, heroGreetSide: 'left', partnerX: 408, partnerScale: 1.78, childX: 508, childScales: [1.5, 1.56, 1.62], teaCupsX: 350, heartsX: 446 };
  }
  if (hasPartner) {
    return { ...DEFAULT_CROWD_LAYOUT, heroX: !active ? 304 : isDate ? clamp(292, 310) : clamp(224, 310), heroScale: 1.98, heroGreetSide: 'left' };
  }
  return {
    ...DEFAULT_CROWD_LAYOUT,
    heroX: spec.hasYoungChild ? (active ? clamp(224, 332) : 326) : active ? clamp(224, 468) : 360,
    heroScale: spec.hasYoungChild ? 2.0 : 2.02,
    heartsX: 436,
  };
}

function buildCompanionsNodes(
  spec: DioramaSceneSpec,
  layout: RoomCrowdLayout,
  p: DioramaPalette,
): SvgNode[] {
  const nodes: SvgNode[] = [];

  if (spec.hasPartnerInHome) {
    const partnerStage = resolveAdultStage(spec.ageStage);
    const partnerOutfit: DioramaOutfitKind =
      partnerStage === 'bio_longevity'
        ? 'bio_tunic'
        : partnerStage === 'senior'
          ? 'senior_cardigan'
          : spec.year < 1956
            ? 'trad_coat'
            : spec.location === 'park_gym'
              ? 'athletic_wear'
              : spec.location === 'banquet' || spec.location === 'cafe_street'
                ? 'date_smart'
                : 'craft_apron';
    nodes.push(
      buildCharacterNodes(
        {
          avatar: { gender: spec.partnerGender, hair: spec.partnerHair, faceDetail: 'blush' },
          age: spec.age,
          ageStage: partnerStage,
          outfit: partnerOutfit,
          mood: spec.mood === 'stressed' ? 'calm' : 'joy',
          bioAugmentLevel: Math.min(1, spec.bioAugmentLevel),
          x: layout.partnerX,
          y: 408,
          scaleMultiplier: layout.partnerScale,
          includeGroundShadow: true,
        },
        p,
        DYNAMIC_CHARACTER_POSE_HOOKS,
      ),
    );
  }

  if (spec.hasYoungChild) {
    const childGender = spec.seed % 2 === 0 ? 'female' : 'male';
    const cAge = Math.max(0, spec.childAge);
    const childStage: DioramaAgeStage = cAge <= 4 ? 'baby' : cAge <= 12 ? 'child' : 'teen';
    const childOutfit: DioramaOutfitKind =
      childStage === 'baby'
        ? 'baby_romper'
        : childStage === 'teen'
          ? spec.year < 1983
            ? 'teen_classic'
            : 'teen_blazer'
          : spec.year < 1956
            ? 'kid_hanbok'
            : 'kid_casual';
    const childScale =
      childStage === 'baby'
        ? layout.childScales[0]
        : childStage === 'child'
          ? layout.childScales[1]
          : layout.childScales[2];
    nodes.push(
      buildCharacterNodes(
        {
          avatar: {
            gender: childGender,
            hair: childGender === 'female' ? 'bob' : 'short',
            faceDetail: 'blush',
          },
          age: cAge,
          ageStage: childStage,
          outfit: childOutfit,
          mood: 'joy',
          bioAugmentLevel: 0,
          x: layout.childX,
          y: 412,
          scaleMultiplier: childScale,
          includeGroundShadow: true,
        },
        p,
      ),
    );
  }

  return nodes;
}

function buildSharedTeaCupsNode(cx: number, y: number, p: DioramaPalette): SvgNode {
  const ink = p.ink;
  return G(`translate(${cx}, ${y})`, [
    E(0, 10, 22, 6, p.ochreSoft, ink, 1.35),
    R(-13, -1, 10, 10, p.cardSurface, ink, 1.25, 1.6),
    R(3, -1, 10, 10, p.coralSoft, ink, 1.25, 1.6),
    P('M -8 -3 Q -9 -7 -7 -10', 'none', p.ochre, 1.1, CAP),
    P('M 8 -3 Q 9 -7 7 -10', 'none', p.ochre, 1.1, CAP),
  ]);
}

function buildFloatingHeartsNode(cx: number, cy: number, p: DioramaPalette): SvgNode {
  return G(`translate(${cx}, ${cy})`, [
    buildHeartNode(0, 0, 1, p.coral, p.ink, 1.15),
    buildHeartNode(14, -12, 0.52, p.coralSoft, p.ink, 1.7),
  ]);
}

function usesLeftTemporaryVisitorSlot(
  visitor: DioramaVisitorRole,
  spec: DioramaSceneSpec,
): boolean {
  if (visitor === 'friend' || visitor === 'mentor' || visitor === 'mother' || visitor === 'father') {
    return true;
  }
  return visitor === 'adult_child' && !spec.hasYoungChild;
}

function buildTemporaryVisitorNodes(
  spec: DioramaSceneSpec,
  layout: RoomCrowdLayout,
  p: DioramaPalette,
): SvgNode[] {
  const reaction = spec.reaction;
  if (!reaction || reaction.visitor === 'none' || spec.ageStage === 'baby') return [];
  const visitor = reaction.visitor;
  const nodes: SvgNode[] = [];

  if (visitor === 'partner_date') {
    const heartsX = spec.ageStage === 'bio_longevity' ? layout.heartsX + 12 : layout.heartsX;
    const heartsY = spec.ageStage === 'bio_longevity' ? 242 : 268;
    if (spec.hasPartnerInHome) {
      nodes.push(
        buildSharedTeaCupsNode(layout.teaCupsX, 408, p),
        buildFloatingHeartsNode(heartsX, heartsY, p),
      );
    } else {
      nodes.push(
        buildSharedTeaCupsNode(layout.teaCupsX, 408, p),
        buildCharacterNodes(
          {
            avatar: { gender: spec.partnerGender, hair: spec.partnerHair, faceDetail: 'blush' },
            age: spec.age,
            ageStage: resolveAdultStage(spec.ageStage),
            outfit: 'date_smart',
            mood: 'joy',
            pose: 'greet',
            bioAugmentLevel: Math.min(1, spec.bioAugmentLevel),
            x: layout.partnerX,
            y: 408,
            scaleMultiplier: layout.partnerScale,
            includeGroundShadow: true,
          },
          p,
          DYNAMIC_CHARACTER_POSE_HOOKS,
        ),
        buildFloatingHeartsNode(heartsX, heartsY, p),
      );
    }
  } else if (visitor === 'adult_child' && spec.hasYoungChild) {
    nodes.push(buildFloatingHeartsNode(layout.childX - 10, 294, p));
  } else if (usesLeftTemporaryVisitorSlot(visitor, spec)) {
    const baseOpts = {
      pose: 'greet' as const,
      greetSide: (spec.hasPartnerInHome || spec.hasYoungChild ? 'left' : 'right') as 'left' | 'right',
      bioAugmentLevel: 0,
      x: layout.visitorX,
      y: 408,
      scaleMultiplier: layout.visitorScale,
      includeGroundShadow: true,
    };
    let visitorOpts: CharacterBuildOptions;

    if (visitor === 'friend') {
      const sameGender = spec.avatar.gender;
      visitorOpts = {
        ...baseOpts,
        avatar: {
          gender: sameGender,
          hair: sameGender === 'female' ? 'ponytail' : 'curly',
          faceDetail: 'blush',
        },
        age: spec.age,
        ageStage: spec.ageStage === 'bio_longevity' ? 'senior' : spec.ageStage,
        outfit: 'tech_hoodie',
        mood: 'joy',
      };
    } else if (visitor === 'mentor') {
      const mentorAge = Math.min(72, spec.age + 11);
      visitorOpts = {
        ...baseOpts,
        avatar: {
          gender: spec.seed % 2 === 0 ? 'male' : 'female',
          hair: spec.seed % 2 === 0 ? 'parted' : 'bob',
          faceDetail: 'half_rim',
        },
        age: mentorAge,
        ageStage: mentorAge >= 65 ? 'senior' : mentorAge >= 50 ? 'older_adult' : 'midlife',
        outfit: 'office_suit',
        mood: 'focused',
      };
    } else if (visitor === 'mother') {
      const motherAge = Math.min(86, spec.age + 27);
      visitorOpts = {
        ...baseOpts,
        scaleMultiplier: layout.visitorElderScale,
        avatar: { gender: 'female', hair: 'bun', faceDetail: 'blush' },
        age: motherAge,
        ageStage: motherAge >= 65 ? 'senior' : 'older_adult',
        outfit: 'senior_cardigan',
        mood: 'joy',
      };
    } else if (visitor === 'father') {
      const fatherAge = Math.min(88, spec.age + 29);
      visitorOpts = {
        ...baseOpts,
        avatar: { gender: 'male', hair: 'parted', faceDetail: 'glasses' },
        age: fatherAge,
        ageStage: fatherAge >= 65 ? 'senior' : 'older_adult',
        outfit: 'senior_cardigan',
        mood: 'joy',
      };
    } else {
      const childGender = spec.seed % 2 === 0 ? 'female' : 'male';
      visitorOpts = {
        ...baseOpts,
        scaleMultiplier: layout.visitorElderScale,
        avatar: {
          gender: childGender,
          hair: childGender === 'female' ? 'half_up' : 'dandy',
          faceDetail: 'blush',
        },
        age: Math.max(22, spec.childAge || 25),
        ageStage: 'young_adult',
        outfit: 'date_smart',
        mood: 'joy',
      };
    }

    nodes.push(
      buildCharacterNodes(visitorOpts, p, DYNAMIC_CHARACTER_POSE_HOOKS),
      buildSharedTeaCupsNode(layout.teaCupsX, 408, p),
    );
  }

  if (nodes.length === 0) return [];
  return [
    G(
      {
        'data-il-visitor-role': visitor,
        'data-il-reaction-key': reaction.reactionKey,
      },
      nodes,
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
