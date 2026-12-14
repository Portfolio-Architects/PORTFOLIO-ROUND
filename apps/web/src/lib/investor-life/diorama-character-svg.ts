import type {
  AvatarCustomization,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
  DioramaAgeStage,
  DioramaFatigueLevel,
  DioramaMoodKind,
  DioramaOutfitKind,
} from './avatar-diorama.js';
import type { CharacterPoseHooks } from './diorama-character-poses.js';
import { buildFaceNodes } from './diorama-face-svg.js';
import { buildHairBackNodes, buildHairFrontNodes } from './diorama-hair-svg.js';
import {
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
import type {
  DioramaActivityKind,
  DioramaBubbleIcon,
  DioramaCharacterPose,
} from './types.js';

const CAP = { strokeLinecap: 'round' } as const;
const J = { strokeLinejoin: 'round' } as const;
const CJ = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function getHairColor(age: number, ageStage: DioramaAgeStage, p: DioramaPalette): string {
  if (ageStage === 'bio_longevity') return p.hairBio;
  if (ageStage === 'senior' || age >= 65) return p.hairSilver;
  if (ageStage === 'older_adult' || age >= 50) return p.hairMid;
  return p.hairDark;
}

function getCharacterScale(ageStage: DioramaAgeStage): number {
  return ageStage === 'baby' ? 0.74 : ageStage === 'child' ? 0.85 : ageStage === 'teen' ? 0.93 : 1;
}

function hasSkirtSilhouette(outfit: DioramaOutfitKind, gender: AvatarGenderId): boolean {
  return (
    gender === 'female' &&
    (outfit === 'kid_hanbok' ||
      outfit === 'trad_coat' ||
      outfit === 'kid_casual' ||
      outfit === 'teen_classic' ||
      outfit === 'teen_blazer' ||
      outfit === 'office_suit' ||
      outfit === 'senior_cardigan' ||
      outfit === 'date_smart')
  );
}

function buildOutfitBodyNodes(
  outfit: DioramaOutfitKind,
  gender: AvatarGenderId,
  ageStage: DioramaAgeStage,
  bioAugmentLevel: number,
  p: DioramaPalette,
  bustOnly = false,
  pose: DioramaCharacterPose = 'stand',
  poseHooks?: CharacterPoseHooks,
  greetSide: 'left' | 'right' = 'right',
): SvgNode[] {
  const ink = p.ink;
  const darkInk = p.faceInk;
  const sw = 1.75;
  const isFemale = gender === 'female';
  const usesSkirt = hasSkirtSilhouette(outfit, gender);
  const nodes: SvgNode[] = [];

  if (!bustOnly) {
    if (ageStage === 'baby') {
      nodes.push(
        E(-7.5, -4.5, 4.8, 3.4, p.lamp, darkInk, 1.55),
        E(7.5, -4.5, 4.8, 3.4, p.lamp, darkInk, 1.55),
      );
    } else if (usesSkirt) {
      const legFill = outfit === 'teen_classic' || outfit === 'office_suit' ? p.slateSoft : p.skin;
      const legStroke = legFill === p.skin ? darkInk : ink;
      nodes.push(
        P('M -7.6 -12.5 L -7.6 -3.5 C -7.6 -1.2 -4.2 -1.2 -4.2 -3.5 L -4.2 -12.5 Z', legFill, legStroke, 1.45, J),
        P('M 4.2 -12.5 L 4.2 -3.5 C 4.2 -1.2 7.6 -1.2 7.6 -3.5 L 7.6 -12.5 Z', legFill, legStroke, 1.45, J),
        E(-6.1, -1.8, 4.0, 2.0, darkInk),
        E(6.1, -1.8, 4.0, 2.0, darkInk),
      );
    } else {
      const pantsColor =
        outfit === 'office_suit' || outfit === 'teen_classic' || outfit === 'athletic_wear'
          ? p.slate
          : outfit === 'bio_tunic' || outfit === 'home_lounge'
            ? p.sageSoft
            : outfit === 'senior_cardigan'
              ? p.ochreSoft
              : p.inkSoft;
      nodes.push(
        P('M -8.5 -14 L -8.5 -3.5 C -8.5 -1 -4.5 -1 -4.5 -3.5 L -4.5 -14 Z', pantsColor, ink, 1.55, J),
        P('M 4.5 -14 L 4.5 -3.5 C 4.5 -1 8.5 -1 8.5 -3.5 L 8.5 -14 Z', pantsColor, ink, 1.55, J),
        E(-6.8, -1.8, 4.2, 2.1, darkInk),
        E(6.8, -1.8, 4.2, 2.1, darkInk),
      );
    }
  }

  let torsoFill = p.paperWhite;
  if (outfit === 'baby_romper') {
    torsoFill = p.lamp;
  } else if (
    outfit === 'trad_coat' ||
    outfit === 'craft_apron' ||
    outfit === 'senior_cardigan' ||
    outfit === 'home_lounge'
  ) {
    torsoFill = p.ochreSoft;
  } else if (outfit === 'kid_hanbok') torsoFill = isFemale ? p.ochreSoft : p.sageSoft;
  else if (outfit === 'kid_casual') torsoFill = p.coralSoft;
  else if (outfit === 'teen_classic') torsoFill = p.inkSoft;
  else if (outfit === 'teen_blazer' || outfit === 'office_suit') torsoFill = p.slate;
  else if (outfit === 'tech_hoodie') torsoFill = p.sage;
  else if (outfit === 'trader_vest') torsoFill = p.slateSoft;
  else if (outfit === 'athletic_wear') torsoFill = isFemale ? p.coralSoft : p.sage;
  else if (outfit === 'date_smart') torsoFill = isFemale ? p.coralSoft : p.slate;

  const torsoStroke = outfit === 'bio_tunic' || outfit === 'baby_romper' ? darkInk : ink;
  const torsoPath =
    ageStage === 'baby'
      ? 'M -11 -35 C -15 -26 -16 -12 -10 -7 L 10 -7 C 16 -12 15 -26 11 -35 Z'
      : usesSkirt && !bustOnly
        ? outfit === 'kid_hanbok' || outfit === 'trad_coat' || outfit === 'senior_cardigan'
          ? 'M -11 -36.5 C -13.5 -29 -15.5 -16 -16.5 -7.5 L 16.5 -7.5 C 15.5 -16 13.5 -29 11 -36.5 Z'
          : 'M -11 -36.5 C -13.5 -29 -14.8 -18 -16 -10 L 16 -10 C 14.8 -18 13.5 -29 11 -36.5 Z'
        : 'M -11.5 -36.5 C -14.5 -28 -15.5 -16 -13.5 -12 L 13.5 -12 C 15.5 -16 14.5 -28 11.5 -36.5 Z';

  const effectivePose: DioramaCharacterPose = bustOnly || ageStage === 'baby' ? 'stand' : pose;
  const armNodes =
    effectivePose !== 'stand' && poseHooks
      ? poseHooks.buildArms(effectivePose, torsoFill, torsoStroke, p, sw, greetSide)
      : [
          P('M -12 -34 C -18.5 -31 -19.5 -21 -15 -17.5 C -12.5 -16 -10.5 -19 -11 -23', torsoFill, torsoStroke, sw, CJ),
          P('M 12 -34 C 18.5 -31 19.5 -21 15 -17.5 C 12.5 -16 10.5 -19 11 -23', torsoFill, torsoStroke, sw, CJ),
        ];

  nodes.push(...armNodes, P(torsoPath, torsoFill, torsoStroke, sw, J));

  switch (outfit) {
    case 'baby_romper':
      nodes.push(
        P('M -7.5 -35.5 Q 0 -27 7.5 -35.5', p.paperWhite, darkInk, 1.4),
        C(0, -22, 1.5, p.coral),
      );
      break;
    case 'kid_hanbok':
    case 'trad_coat':
      if (isFemale && !bustOnly) {
        nodes.push(
          P(
            'M -13.2 -23.5 L -16.5 -7.5 L 16.5 -7.5 L 13.2 -23.5 Z',
            outfit === 'kid_hanbok' ? p.coralSoft : p.sageSoft,
            ink,
            1.6,
            J,
          ),
        );
      }
      nodes.push(
        P('M -6 -36.5 L 1.5 -26 L 6.5 -36.5', 'none', p.paperWhite, 2.4, CAP),
        P('M -6 -36.5 L 1.5 -26 L 6.5 -36.5', 'none', darkInk, 1.35, CAP),
        P('M 2.5 -25 C 6 -23 8 -19 7 -15', 'none', p.coral, 1.8, CAP),
      );
      break;
    case 'kid_casual':
      if (isFemale) {
        nodes.push(
          P('M -8 -36 Q -4 -30.5 0 -33.2 Q 4 -30.5 8 -36 Z', p.paperWhite, darkInk, 1.25, J),
          C(0, -25.5, 1.35, p.paperWhite),
          C(0, -19.5, 1.35, p.paperWhite),
        );
      } else {
        nodes.push(
          L(-12.5, -26, 12.5, -26, p.paperWhite, 2.2),
          L(-13.2, -20, 13.2, -20, p.paperWhite, 2.2),
          P('M -6 -36.5 Q 0 -32 6 -36.5', p.paperWhite, darkInk, 1.3),
        );
      }
      break;
    case 'teen_classic':
      if (isFemale) {
        nodes.push(
          P('M -9.2 -36.2 L -5.2 -26.8 L 0 -30 L 5.2 -26.8 L 9.2 -36.2 Z', p.paperWhite, darkInk, 1.25, J),
          P('M -3.8 -29.8 L 0 -27.8 L -3.8 -25.8 Z M 3.8 -29.8 L 0 -27.8 L 3.8 -25.8 Z', p.coral, darkInk, 0.9, J),
          ...(!bustOnly
            ? [
                L(-13.5, -19.5, 13.5, -19.5, p.paperWhite, 1.1, false, { strokeOpacity: 0.65 }),
                L(-6, -19.5, -7.5, -10.5, p.paperWhite, 0.95, false, { strokeOpacity: 0.55 }),
                L(6, -19.5, 7.5, -10.5, p.paperWhite, 0.95, false, { strokeOpacity: 0.55 }),
              ]
            : []),
        );
      } else {
        nodes.push(
          L(0, -35, 0, -13, p.paperWhite, 1.2),
          C(0, -31, 1.1, p.ochre),
          C(0, -25, 1.1, p.ochre),
          C(0, -19, 1.1, p.ochre),
        );
      }
      break;
    case 'teen_blazer':
      if (isFemale) {
        nodes.push(
          P('M -5.8 -36.5 L 0 -25 L 5.8 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          P('M -4.2 -30.5 L 0 -28.4 L -4.2 -26.3 Z M 4.2 -30.5 L 0 -28.4 L 4.2 -26.3 Z', p.coral, darkInk, 0.95, J),
          C(0, -28.4, 1.35, p.coral, darkInk, 0.85),
          ...(!bustOnly
            ? [
                P('M -13.6 -19.5 L -16 -10 L 16 -10 L 13.6 -19.5 Z', p.slateSoft, ink, 1.5, J),
                L(-5.5, -19, -6.8, -10.5, ink, 1.0, false, { strokeOpacity: 0.55 }),
                L(5.5, -19, 6.8, -10.5, ink, 1.0, false, { strokeOpacity: 0.55 }),
              ]
            : []),
        );
      } else {
        nodes.push(
          P('M -5.5 -36.5 L 0 -24 L 5.5 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          P('M 0 -35 L -1.6 -26 L 0 -22.5 L 1.6 -26 Z', p.coral, darkInk, 1.0),
        );
      }
      break;
    case 'office_suit':
      if (isFemale) {
        nodes.push(
          P('M -6.8 -36.5 Q 0 -26.5 6.8 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          C(0, -29.2, 1.65, p.coral, darkInk, 0.9),
          ...(!bustOnly
            ? [
                L(-13.5, -19, 13.5, -19, ink, 1.25),
                P('M -13.5 -19 L -15.6 -10 L 15.6 -10 L 13.5 -19 Z', p.slateSoft, ink, 1.5, J),
              ]
            : []),
        );
      } else {
        nodes.push(
          P('M -5.5 -36.5 L 0 -24 L 5.5 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          P('M 0 -35 L -1.6 -26 L 0 -22.5 L 1.6 -26 Z', p.coral, darkInk, 1.0),
        );
      }
      break;
    case 'tech_hoodie':
      nodes.push(
        P('M -7 -36 C -4 -31 4 -31 7 -36', 'none', p.paperWhite, 1.6, CAP),
        L(-2.8, -32.5, -2.8, -26.5, p.paperWhite, 1.3, true),
        L(2.8, -32.5, 2.8, -26.5, p.paperWhite, 1.3, true),
        R(4.5, -25, 5, 6.5, p.paperWhite, darkInk, 1.1, 1),
      );
      break;
    case 'trader_vest':
      nodes.push(
        P('M -6 -36.5 L 0 -27.5 L 6 -36.5', p.paperWhite, darkInk, 1.35, J),
        Y('-6,-21 -2,-23 1,-20 6,-24', p.coral, 1.4, true, true),
      );
      break;
    case 'craft_apron':
      nodes.push(
        R(-7.5, -29, 15, 16, p.sageSoft, ink, 1.35, 2),
        L(-6, -35.5, -6, -29, ink, 1.3),
        L(6, -35.5, 6, -29, ink, 1.3),
        L(-4, -21, 4, -21, ink, 1.1),
      );
      break;
    case 'senior_cardigan':
      if (isFemale) {
        nodes.push(
          P('M -6.8 -36 Q 0 -28.5 6.8 -36', p.coralSoft, ink, 1.25, J),
          C(0, -24.5, 1.15, p.paperWhite, darkInk, 0.7),
          C(0, -19.5, 1.15, p.paperWhite, darkInk, 0.7),
          ...(!bustOnly ? [P('M -14.2 -17.5 L -16.5 -7.5 L 16.5 -7.5 L 14.2 -17.5 Z', p.sageSoft, ink, 1.5, J)] : []),
        );
      } else {
        nodes.push(
          P('M -5 -36.5 L 0 -25 L 5 -36.5 Z', p.paperWhite, darkInk, 1.3),
          L(0, -25, 0, -12.5, ink, 1.3),
          C(2.6, -21, 1.1, p.ochre),
          C(2.6, -16, 1.1, p.ochre),
        );
      }
      break;
    case 'bio_tunic':
      nodes.push(
        P('M -7 -36.5 L 0 -30 L 7 -36.5', 'none', p.sage, 2.0, CAP),
        L(0, -30, 0, -13, p.sage, 1.5),
        C(5.5, -24, 2.2, bioAugmentLevel >= 2 ? p.coral : p.sage, undefined, undefined, { fillOpacity: 0.75 }),
      );
      break;
    case 'athletic_wear':
      nodes.push(
        L(0, -36, 0, -12.5, p.paperWhite, 1.8, true),
        P('M -9 -31 L 9 -31', undefined, p.paperWhite, 1.6, CAP),
        C(5.2, -24.5, 1.6, p.paperWhite),
      );
      break;
    case 'home_lounge':
      nodes.push(
        P('M -7 -36 Q 0 -30.5 7 -36', p.paperWhite, darkInk, 1.25),
        L(-11.5, -22, 11.5, -22, p.sage, 2.2),
        L(-12, -16.5, 12, -16.5, p.coralSoft, 1.8),
      );
      break;
    case 'date_smart':
      if (isFemale) {
        nodes.push(
          P('M -7 -36 Q 0 -29 7 -36 Z', p.paperWhite, darkInk, 1.25, J),
          C(0, -28.5, 1.5, p.ochre, darkInk, 0.85),
          ...(!bustOnly ? [P('M -13.6 -19.5 L -16 -10 L 16 -10 L 13.6 -19.5 Z', p.ochreSoft, ink, 1.5, J)] : []),
        );
      } else {
        nodes.push(
          P('M -5.8 -36.5 L 0 -25.5 L 5.8 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          P('M 4.5 -27.5 L 9.5 -27.5 L 8.5 -25 L 5.5 -25 Z', p.coral, darkInk, 0.85),
          C(0, -20, 1.1, p.ochre),
        );
      }
      break;
  }

  return nodes;
}

export interface CharacterBuildOptions {
  avatar: AvatarCustomization;
  age: number;
  ageStage: DioramaAgeStage;
  outfit: DioramaOutfitKind;
  mood: DioramaMoodKind;
  fatigue?: DioramaFatigueLevel;
  bioAugmentLevel: number;
  x: number;
  y: number;
  scaleMultiplier?: number;
  bustOnly?: boolean;
  includeGroundShadow?: boolean;
  isProtagonist?: boolean;
  pose?: DioramaCharacterPose;
  activity?: DioramaActivityKind;
  greetSide?: 'left' | 'right';
  bubbleIcon?: DioramaBubbleIcon;
  reactionKey?: string;
}

export function buildCharacterNodes(
  opts: CharacterBuildOptions,
  p: DioramaPalette,
  poseHooks?: CharacterPoseHooks,
): SvgNode {
  const isUniformBaby = opts.ageStage === 'baby';
  const effectiveHair: AvatarHairId = isUniformBaby ? 'short' : opts.avatar.hair;
  const effectiveFace: AvatarFaceDetailId = isUniformBaby ? 'none' : opts.avatar.faceDetail;
  const effectiveOutfit: DioramaOutfitKind = isUniformBaby ? 'baby_romper' : opts.outfit;
  const scale = getCharacterScale(opts.ageStage) * (opts.scaleMultiplier ?? 1);
  const hairFill = getHairColor(opts.age, opts.ageStage, p);
  const children: SvgNode[] = [];

  if (opts.includeGroundShadow && !opts.bustOnly) {
    children.push(E(0, 0.5, 15, 4, p.ink, undefined, undefined, { fillOpacity: 0.11 }));
  }

  if (opts.ageStage === 'bio_longevity') {
    children.push(
      C(0, -56, 29, 'none', p.sage, 1.25, { strokeDasharray: '4 4', strokeOpacity: 0.75 }),
    );
    if (opts.bioAugmentLevel >= 1) {
      children.push(C(-24, -72, 2.6, p.coral, undefined, undefined, { fillOpacity: 0.85 }));
    }
    if (opts.bioAugmentLevel >= 2) {
      children.push(C(27, -38, 2.3, p.sage, undefined, undefined, { fillOpacity: 0.9 }));
    }
    if (opts.bioAugmentLevel >= 3) {
      children.push(
        C(0, -56, 34, 'none', p.coral, 1.0, { strokeDasharray: '2 6', strokeOpacity: 0.55 }),
      );
    }
  }

  const hairStroke =
    opts.ageStage === 'bio_longevity' || opts.ageStage === 'senior' || opts.age >= 65
      ? p.faceInk
      : p.ink;

  if (!isUniformBaby) {
    children.push(...buildHairBackNodes(effectiveHair, hairFill, hairStroke, p, opts.ageStage));
  }
  children.push(
    ...buildOutfitBodyNodes(
      effectiveOutfit,
      isUniformBaby ? 'male' : opts.avatar.gender,
      opts.ageStage,
      opts.bioAugmentLevel,
      p,
      opts.bustOnly,
      opts.pose ?? 'stand',
      poseHooks,
      opts.greetSide ?? 'right',
    ),
    C(-19.2, -54.5, 3.3, p.skin, p.faceInk, 1.6),
    C(19.2, -54.5, 3.3, p.skin, p.faceInk, 1.6),
    E(0, -55.5, 19.8, 18.2, p.skin, p.faceInk, 1.8),
  );
  children.push(
    ...buildFaceNodes(
      effectiveFace,
      opts.mood,
      opts.ageStage,
      hairFill,
      p,
      opts.fatigue ?? 'none',
      'base',
    ),
  );
  if (isUniformBaby) {
    children.push(
      P('M -15.5 -65 C -12 -74 12 -74 15.5 -65 C 10 -69 4 -70 0 -68 C -4 -70 -10 -69 -15.5 -65 Z', hairFill, hairStroke, 1.5, J),
      P('M -1 -72.8 C -5.2 -80.5 4.8 -82.5 3.2 -73.2', 'none', hairStroke, 1.75, CAP),
    );
  } else {
    children.push(...buildHairFrontNodes(effectiveHair, hairFill, hairStroke, p, opts.ageStage));
  }
  children.push(
    ...buildFaceNodes(
      effectiveFace,
      opts.mood,
      opts.ageStage,
      hairFill,
      p,
      opts.fatigue ?? 'none',
      'overlay',
    ),
  );

  const renderedPose: DioramaCharacterPose =
    opts.bustOnly || isUniformBaby || !poseHooks ? 'stand' : (opts.pose ?? 'stand');
  const suppressSeniorCane =
    renderedPose === 'workout_lift' ||
    renderedPose === 'celebrate' ||
    renderedPose === 'rest_mug' ||
    renderedPose === 'greet';
  if (!opts.bustOnly && !suppressSeniorCane && opts.ageStage === 'senior' && opts.age >= 76) {
    children.push(P('M 20 -20 C 20 -25 25 -25 25 -20 L 25 -1', 'none', p.ochre, 2.1, CAP));
  }

  if (!opts.bustOnly && opts.bubbleIcon && opts.bubbleIcon !== 'none' && poseHooks) {
    const bubbleNodes = poseHooks.buildBubble(opts.bubbleIcon, p);
    // Lift thought bubble strictly outside bio_longevity outer aura ring (r=34) & 4P neighbor aura
    if (opts.ageStage === 'bio_longevity') {
      children.push(G('translate(2, -13)', bubbleNodes));
    } else {
      children.push(...bubbleNodes);
    }
  }

  const transform =
    scale === 1
      ? `translate(${opts.x}, ${opts.y})`
      : `translate(${opts.x}, ${opts.y}) scale(${scale.toFixed(3)})`;
  const bodyMotion =
    opts.isProtagonist && !isUniformBaby
      ? renderedPose === 'celebrate'
        ? 'celebrate'
        : opts.activity === 'crisis_brace'
          ? 'crisis_brace'
          : undefined
      : undefined;
  const innerGroup = opts.isProtagonist
    ? [
        G(
          bodyMotion
            ? { 'data-il-diorama-bob': 'true', 'data-il-body-motion': bodyMotion }
            : { 'data-il-diorama-bob': 'true' },
          children,
        ),
      ]
    : children;
  const wrappedChildren =
    opts.reactionKey && opts.reactionKey !== 'none'
      ? [G({ 'data-il-reaction-key': opts.reactionKey }, innerGroup)]
      : innerGroup;

  return G(transform, wrappedChildren);
}
