import type {
  AvatarEyeStyleId,
  AvatarFaceDetailId,
  AvatarHairId,
  AvatarHairToneId,
  DioramaAgeStage,
  DioramaOutfitKind,
  DioramaSceneSpec,
} from './avatar-diorama.js';
import { DYNAMIC_CHARACTER_POSE_HOOKS } from './diorama-character-poses.js';
import {
  buildCharacterNodes as buildBaseCharacterNodes,
  type CharacterBuildOptions,
} from './diorama-character-svg.js';
import {
  SVG_CAP as CAP,
  svgCirc as C,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgRect as R,
  svgUrl,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import { buildHeartNode } from './diorama-venues-shared.js';
import type { DioramaVisitorRole } from './types.js';

export interface RoomCrowdLayout {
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

const mkLayout = (
  heroX = 360,
  heroScale = 2.02,
  heroGreetSide: 'left' | 'right' = 'right',
  visitorX = 236,
  visitorScale = 1.86,
  visitorElderScale = 1.84,
  partnerX = 436,
  partnerScale = 1.86,
  childX = 446,
  childScales: readonly [number, number, number] = [1.54, 1.6, 1.68],
  teaCupsX = 370,
  heartsX = 474,
): RoomCrowdLayout => ({
  visitorX,
  visitorScale,
  visitorElderScale,
  heroX,
  heroScale,
  heroGreetSide,
  partnerX,
  partnerScale,
  childX,
  childScales,
  teaCupsX,
  heartsX,
});

function resolveAdultStage(ageStage: DioramaAgeStage): DioramaAgeStage {
  return ageStage === 'bio_longevity' ||
    ageStage === 'senior' ||
    ageStage === 'older_adult' ||
    ageStage === 'midlife'
    ? ageStage
    : 'young_adult';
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

export function resolveRoomCrowdLayout(spec: DioramaSceneSpec): RoomCrowdLayout {
  const active = spec.reaction && spec.ageStage !== 'baby' ? spec.reaction : null;
  const hasLeft = Boolean(active) && usesLeftTemporaryVisitorSlot(active!.visitor, spec);
  const isDate = !spec.hasPartnerInHome && active?.visitor === 'partner_date';
  const hasPartner = spec.hasPartnerInHome || isDate;
  const rawX = active ? 344 + active.characterXOffset : 344;
  const clamp = (lo: number, hi: number) => Math.max(lo, Math.min(hi, rawX));

  if (hasLeft && spec.hasPartnerInHome && spec.hasYoungChild) {
    return mkLayout(316, 1.7, 'right', 208, 1.6, 1.58, 426, 1.62, 520, [1.44, 1.5, 1.56], 262, 462);
  }
  if (hasLeft && spec.hasPartnerInHome) {
    return mkLayout(342, 1.84, 'right', 220, 1.72, 1.7, 466, 1.76, 446, [1.54, 1.6, 1.68], 281, 500);
  }
  if (hasLeft && spec.hasYoungChild) {
    return mkLayout(346, 1.84, 'right', 224, 1.72, 1.7, 436, 1.86, 468, [1.5, 1.56, 1.62], 285, 458);
  }
  if (hasLeft) {
    return mkLayout(clamp(372, 420), 2.0, 'right', 236, 1.86, 1.84, 436, 1.86, 446, [1.54, 1.6, 1.68], 306);
  }
  if (hasPartner && spec.hasYoungChild) {
    return mkLayout(active ? clamp(224, 292) : 290, 1.9, 'left', 236, 1.86, 1.84, 408, 1.78, 508, [1.5, 1.56, 1.62], 350, 446);
  }
  if (hasPartner) {
    return mkLayout(!active ? 304 : isDate ? clamp(292, 310) : clamp(224, 310), 1.98, 'left');
  }
  return mkLayout(
    spec.hasYoungChild ? (active ? clamp(224, 332) : 326) : active ? clamp(224, 468) : 360,
    spec.hasYoungChild ? 2.0 : 2.02,
    'right',
    236,
    1.86,
    1.84,
    436,
    1.86,
    446,
    [1.54, 1.6, 1.68],
    370,
    436,
  );
}

function pickComp<T>(arr: readonly T[], seed: number, offset: number): T {
  return arr[Math.abs(seed + offset) % arr.length]!;
}

function resolveCompTone(seed: number, year: number, offset: number): AvatarHairToneId {
  return year <= 1974
    ? pickComp(['jet', 'espresso'] as const, seed, offset)
    : year >= 2027
      ? pickComp(['ash', 'espresso', 'chestnut', 'jet'] as const, seed, offset)
      : pickComp(['espresso', 'chestnut', 'jet', 'ash'] as const, seed, offset);
}

const COMP_EYES: readonly AvatarEyeStyleId[] = ['gentle', 'cheerful', 'calm', 'sharp'];

export function buildCompanionsNodes(
  spec: DioramaSceneSpec,
  layout: RoomCrowdLayout,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const nodes: SvgNode[] = [];
  const pFace: AvatarFaceDetailId =
    spec.partnerGender === 'female'
      ? pickComp(['blush', 'lip_tint', 'pearl_earrings', 'drop_earrings'] as const, spec.seed, 3)
      : pickComp(['none', 'glasses', 'goatee', 'thick_brows'] as const, spec.seed, 3);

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
      buildBaseCharacterNodes(
        {
          avatar: {
            gender: spec.partnerGender,
            hair: spec.partnerHair,
            faceDetail: pFace,
            hairTone: resolveCompTone(spec.seed, spec.year, 5),
            eyeStyle: pickComp(COMP_EYES, spec.seed, 7),
          },
          age: spec.age,
          year: spec.year,
          ageStage: partnerStage,
          outfit: partnerOutfit,
          mood: spec.mood === 'stressed' ? 'calm' : 'joy',
          bioAugmentLevel: Math.min(1, spec.bioAugmentLevel),
          x: layout.partnerX,
          y: 408,
          scaleMultiplier: layout.partnerScale,
          includeGroundShadow: true,
          defsPrefix,
          blinkRole: 'companion',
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
      buildBaseCharacterNodes(
        {
          avatar: {
            gender: childGender,
            hair:
              childGender === 'female'
                ? pickComp(['bob', 'twin_tails', 'ponytail', 'braid'] as const, spec.seed, 11)
                : pickComp(['short', 'dandy', 'ivy_league', 'curly'] as const, spec.seed, 11),
            faceDetail:
              childGender === 'female'
                ? pickComp(['blush', 'hairband', 'hairpin'] as const, spec.seed, 13)
                : pickComp(['blush', 'freckles', 'bandaid'] as const, spec.seed, 13),
            hairTone: resolveCompTone(spec.seed, spec.year, 17),
            eyeStyle: 'cheerful',
          },
          age: cAge,
          year: spec.year,
          ageStage: childStage,
          outfit: childOutfit,
          mood: 'joy',
          bioAugmentLevel: 0,
          x: layout.childX,
          y: 412,
          scaleMultiplier: childScale,
          includeGroundShadow: true,
          defsPrefix,
          blinkRole: 'companion',
        },
        p,
        DYNAMIC_CHARACTER_POSE_HOOKS,
      ),
    );
  }

  return nodes;
}

function buildSharedTeaCupsNode(
  cx: number,
  y: number,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode {
  const ink = p.ink;
  return G(`translate(${cx}, ${y})`, [
    defsPrefix ? E(0, 12.5, 25, 6.8, svgUrl(defsPrefix, 'ground-sh')) : E(0, 12, 22, 5.5, p.faceInk, 0.14),
    E(0, 10, 22, 6, p.ochreSoft, ink, 1.35),
    R(-13, -1, 10, 10, p.cardSurface, ink, 1.25, 1.6),
    L(-11, 1, -11, 7, p.paperWhite, 0.9, true, 0.45),
    R(3, -1, 10, 10, p.coralSoft, ink, 1.25, 1.6),
    L(5, 1, 5, 7, p.paperWhite, 0.9, true, 0.45),
    G({ 'data-il-pose-motion': 'mug_steam' }, [
      P('M -8 -3 Q -9 -7 -7 -10', 'none', p.ochre, 1.1, CAP),
      P('M 8 -3 Q 9 -7 7 -10', 'none', p.ochre, 1.1, CAP),
    ]),
  ]);
}

function buildFloatingHeartsNode(cx: number, cy: number, p: DioramaPalette): SvgNode {
  const isBioElevated = cy <= 246;
  return G(`translate(${cx}, ${cy})`, [
    buildHeartNode(0, isBioElevated ? 8 : 0, 1, p.coral, p.ink, 1.15),
    C(-2.6, isBioElevated ? 5.6 : -2.4, 1.2, p.paperWhite, 0.55),
    buildHeartNode(14, isBioElevated ? 1 : -12, 0.52, p.coralSoft, p.ink, 1.7),
  ]);
}

export function buildTemporaryVisitorNodes(
  spec: DioramaSceneSpec,
  layout: RoomCrowdLayout,
  p: DioramaPalette,
  defsPrefix?: string,
): SvgNode[] {
  const reaction = spec.reaction;
  if (!reaction || reaction.visitor === 'none' || spec.ageStage === 'baby') return [];
  const visitor = reaction.visitor;
  const nodes: SvgNode[] = [];

  const resolveVisitorOutfit = (modernOutfit: DioramaOutfitKind, bioCapable = true): DioramaOutfitKind =>
    bioCapable && spec.ageStage === 'bio_longevity'
      ? 'bio_tunic'
      : spec.year < 1956
        ? 'trad_coat'
        : modernOutfit;

  if (visitor === 'partner_date') {
    const heartsX = spec.ageStage === 'bio_longevity' ? layout.heartsX + 12 : layout.heartsX;
    const heartsY = spec.ageStage === 'bio_longevity' ? 242 : 268;
    if (spec.hasPartnerInHome) {
      nodes.push(
        buildSharedTeaCupsNode(layout.teaCupsX, 408, p, defsPrefix),
        buildFloatingHeartsNode(heartsX, heartsY, p),
      );
    } else {
      nodes.push(
        buildSharedTeaCupsNode(layout.teaCupsX, 408, p, defsPrefix),
        buildBaseCharacterNodes(
          {
            avatar: {
              gender: spec.partnerGender,
              hair: spec.partnerHair,
              faceDetail:
                spec.partnerGender === 'female'
                  ? pickComp(['lip_tint', 'blush', 'drop_earrings'] as const, spec.seed, 19)
                  : pickComp(['none', 'glasses', 'goatee'] as const, spec.seed, 19),
              hairTone: resolveCompTone(spec.seed, spec.year, 23),
              eyeStyle: pickComp(COMP_EYES, spec.seed, 29),
            },
            age: spec.age,
            year: spec.year,
            ageStage: resolveAdultStage(spec.ageStage),
            outfit: resolveVisitorOutfit('date_smart'),
            mood: 'joy',
            pose: 'greet',
            greetSide: spec.hasYoungChild ? 'left' : 'right',
            bioAugmentLevel: Math.min(1, spec.bioAugmentLevel),
            x: layout.partnerX,
            y: 408,
            scaleMultiplier: layout.partnerScale,
            includeGroundShadow: true,
            defsPrefix,
            blinkRole: 'visitor',
          },
          p,
          DYNAMIC_CHARACTER_POSE_HOOKS,
        ),
        buildFloatingHeartsNode(heartsX, heartsY, p),
      );
    }
  } else if (visitor === 'adult_child' && spec.hasYoungChild) {
    nodes.push(buildFloatingHeartsNode(layout.childX - 10, spec.childAge >= 13 ? 270 : 294, p));
  } else if (usesLeftTemporaryVisitorSlot(visitor, spec)) {
    const baseOpts = {
      pose: 'greet' as const,
      greetSide: 'right' as const,
      bioAugmentLevel: 0,
      year: spec.year,
      x: layout.visitorX,
      y: 408,
      scaleMultiplier: layout.visitorScale,
      includeGroundShadow: true,
      defsPrefix,
      blinkRole: 'visitor' as const,
    };
    let visitorOpts: CharacterBuildOptions;

    if (visitor === 'friend') {
      const sameGender = spec.avatar.gender;
      const friendPool: readonly AvatarHairId[] =
        sameGender === 'female'
          ? spec.year <= 1974
            ? ['bob', 'braid', 'low_chignon']
            : ['layered_c', 'ponytail', 'hime_cut', 'wavy_long']
          : spec.year <= 1974
            ? ['dandy', 'parted', 'short']
            : ['ivy_league', 'curly', 'mullet', 'comma'];
      const friendHair = friendPool.find((h) => h !== spec.avatar.hair) ?? friendPool[0]!;
      const friendModern: DioramaOutfitKind =
        spec.ageStage === 'child'
          ? 'kid_casual'
          : spec.ageStage === 'teen'
            ? spec.year < 1983
              ? 'teen_classic'
              : 'teen_blazer'
            : spec.year < 1985
              ? 'date_smart'
              : 'tech_hoodie';
      visitorOpts = {
        ...baseOpts,
        avatar: {
          gender: sameGender,
          hair: friendHair,
          faceDetail:
            sameGender === 'female'
              ? pickComp(['blush', 'lip_tint', 'hairband'] as const, spec.seed, 31)
              : pickComp(['none', 'ear_stud', 'freckles'] as const, spec.seed, 31),
          hairTone: resolveCompTone(spec.seed, spec.year, 37),
          eyeStyle: 'cheerful',
        },
        age: spec.age,
        ageStage: spec.ageStage === 'bio_longevity' ? 'senior' : spec.ageStage,
        outfit: resolveVisitorOutfit(friendModern),
        mood: 'joy',
      };
    } else if (visitor === 'mentor') {
      const mentorAge = Math.min(72, spec.age + 11);
      const isMaleMentor = spec.seed % 2 === 0;
      visitorOpts = {
        ...baseOpts,
        avatar: {
          gender: isMaleMentor ? 'male' : 'female',
          hair: isMaleMentor
            ? pickComp(['slick_back', 'parted'] as const, spec.seed, 41)
            : spec.year <= 1974
              ? 'low_chignon'
              : pickComp(['layered_c', 'bun', 'bob'] as const, spec.seed, 41),
          faceDetail: isMaleMentor ? 'half_rim' : pickComp(['drop_earrings', 'pearl_earrings'] as const, spec.seed, 43),
          hairTone: resolveCompTone(spec.seed, spec.year, 47),
          eyeStyle: 'calm',
        },
        age: mentorAge,
        ageStage: mentorAge >= 65 ? 'senior' : mentorAge >= 50 ? 'older_adult' : 'midlife',
        outfit: resolveVisitorOutfit('office_suit'),
        mood: 'focused',
      };
    } else if (visitor === 'mother') {
      const motherAge = Math.min(86, spec.age + 27);
      visitorOpts = {
        ...baseOpts,
        scaleMultiplier: layout.visitorElderScale,
        avatar: {
          gender: 'female',
          hair: spec.year <= 1985 ? 'low_chignon' : 'bun',
          faceDetail: 'pearl_earrings',
          hairTone: 'espresso',
          eyeStyle: 'gentle',
        },
        age: motherAge,
        ageStage: motherAge >= 65 ? 'senior' : 'older_adult',
        outfit: resolveVisitorOutfit('senior_cardigan', false),
        mood: 'joy',
      };
    } else if (visitor === 'father') {
      const fatherAge = Math.min(88, spec.age + 29);
      visitorOpts = {
        ...baseOpts,
        avatar: {
          gender: 'male',
          hair: spec.year <= 1985 ? 'slick_back' : 'parted',
          faceDetail: 'glasses',
          hairTone: 'jet',
          eyeStyle: 'calm',
        },
        age: fatherAge,
        ageStage: fatherAge >= 65 ? 'senior' : 'older_adult',
        outfit: resolveVisitorOutfit('senior_cardigan', false),
        mood: 'joy',
      };
    } else {
      const childGender = spec.seed % 2 === 0 ? 'female' : 'male';
      visitorOpts = {
        ...baseOpts,
        scaleMultiplier: layout.visitorElderScale,
        avatar: {
          gender: childGender,
          hair: childGender === 'female' ? 'layered_c' : 'ivy_league',
          faceDetail: childGender === 'female' ? 'lip_tint' : 'none',
          hairTone: resolveCompTone(spec.seed, spec.year, 53),
          eyeStyle: 'cheerful',
        },
        age: Math.max(22, spec.childAge || 25),
        ageStage: 'young_adult',
        outfit: resolveVisitorOutfit('date_smart'),
        mood: 'joy',
      };
    }

    nodes.push(
      buildBaseCharacterNodes(visitorOpts, p, DYNAMIC_CHARACTER_POSE_HOOKS),
      buildSharedTeaCupsNode(layout.teaCupsX, 408, p, defsPrefix),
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
