import type {
  AvatarCustomization,
  AvatarEyeStyleId,
  AvatarFaceDetailId,
  AvatarHairId,
  AvatarHairToneId,
  DioramaAgeStage,
  DioramaFatigueLevel,
  DioramaMoodKind,
  DioramaOutfitKind,
} from './avatar-diorama.js';
import { buildOutfitBodyNodes } from './diorama-character-outfits.js';
import type { CharacterPoseHooks } from './diorama-character-poses.js';
import { buildFaceNodes, type EyeBlinkRole } from './diorama-face-svg.js';
import { buildHairBackNodes, buildHairFrontNodes } from './diorama-hair-svg.js';
import {
  SVG_CAP as CAP,
  SVG_JOIN as J,
  svgCirc as C,
  svgCO as CO,
  svgEll as E,
  svgG as G,
  svgPath as P,
  svgSD as SD,
  svgUrl,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import type {
  DioramaActivityKind,
  DioramaBubbleIcon,
  DioramaCharacterPose,
} from './types.js';

const mkSet = (s: string) => new Set(s.split(' '));
const CLASSIC_JET_H = /*#__PURE__*/ mkSet('braid low_chignon slick_back buzz');
const FUTURE_ASH_H = /*#__PURE__*/ mkSet('hime_cut pixie two_block wolf');
const CHESTNUT_H = /*#__PURE__*/ mkSet('wavy_long layered_c curly half_up comma');
const JET_H = /*#__PURE__*/ mkSet('slick_back pomade hime_cut low_chignon buzz');
const ASH_H = /*#__PURE__*/ mkSet('mullet wolf ivy_league');
const SHARP_LOOK = /*#__PURE__*/ mkSet('brow_scar sunglasses slick_back wolf hime_cut mullet');
const CALM_LOOK = /*#__PURE__*/ mkSet('half_rim glasses horn_glasses parted low_chignon bun');
const CHEER_LOOK = /*#__PURE__*/ mkSet('blush freckles bandaid hairband twin_tails ponytail ivy_league');

function resolveDefaultHairTone(hair: AvatarHairId, year: number | undefined): AvatarHairToneId {
  if (year !== undefined && year <= 1974) return CLASSIC_JET_H.has(hair) ? 'jet' : 'espresso';
  if (year !== undefined && year >= 2027 && FUTURE_ASH_H.has(hair)) return 'ash';
  return CHESTNUT_H.has(hair) ? 'chestnut' : JET_H.has(hair) ? 'jet' : ASH_H.has(hair) ? 'ash' : 'espresso';
}

function getHairColor(
  age: number,
  ageStage: DioramaAgeStage,
  p: DioramaPalette,
  hairTone: AvatarHairToneId | undefined,
  hair: AvatarHairId,
  year?: number,
): string {
  if (ageStage === 'bio_longevity') return p.hairBio;
  if (ageStage === 'senior' || age >= 65) return p.hairSilver;
  if (ageStage === 'older_adult' || age >= 50) return p.hairMid;
  if (ageStage === 'baby') return p.hairDark;
  const tone = hairTone ?? resolveDefaultHairTone(hair, year);
  return tone === 'jet' ? p.hairJet : tone === 'chestnut' ? p.hairChestnut : tone === 'ash' ? p.hairAsh : p.hairDark;
}

function resolveDefaultEyeStyle(
  eyeStyle: AvatarEyeStyleId | undefined,
  hair: AvatarHairId,
  faceDetail: AvatarFaceDetailId,
): AvatarEyeStyleId {
  if (eyeStyle) return eyeStyle;
  if (SHARP_LOOK.has(faceDetail) || SHARP_LOOK.has(hair)) return 'sharp';
  if (CALM_LOOK.has(faceDetail) || CALM_LOOK.has(hair)) return 'calm';
  if (CHEER_LOOK.has(faceDetail) || CHEER_LOOK.has(hair)) return 'cheerful';
  return 'gentle';
}

function getCharacterScale(ageStage: DioramaAgeStage): number {
  return ageStage === 'baby' ? 0.74 : ageStage === 'child' ? 0.85 : ageStage === 'teen' ? 0.93 : 1;
}

export interface CharacterBuildOptions {
  avatar: AvatarCustomization;
  age: number;
  year?: number;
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
  defsPrefix?: string;
  blinkRole?: EyeBlinkRole;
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
  const effectiveGender = isUniformBaby ? 'male' : opts.avatar.gender;
  const hairFill = getHairColor(
    opts.age,
    opts.ageStage,
    p,
    opts.avatar.hairTone,
    effectiveHair,
    opts.year,
  );
  const effectiveEyeStyle: AvatarEyeStyleId = isUniformBaby
    ? 'gentle'
    : resolveDefaultEyeStyle(opts.avatar.eyeStyle, effectiveHair, effectiveFace);
  const defsPrefix = opts.defsPrefix;
  const blinkRole: EyeBlinkRole =
    opts.blinkRole ?? (!opts.bustOnly && opts.isProtagonist ? 'hero' : 'none');
  const children: SvgNode[] = [];

  const headIdleRole = opts.isProtagonist ? 'hero' : 'calm';
  const groundShadowNode: SvgNode | null =
    opts.includeGroundShadow && !opts.bustOnly
      ? defsPrefix
        ? E(0, 0.8, 17.5, 4.8, svgUrl(defsPrefix, 'ground-sh'))
        : E(0, 0.5, 15, 4, p.faceInk, 0.14)
      : null;

  if (opts.ageStage === 'bio_longevity') {
    if (defsPrefix) {
      children.push(
        G({ 'data-il-amb-glow': 'true' }, [
          C(0, -52.5, 31, svgUrl(defsPrefix, 'screen-halo'), 0.48),
        ]),
      );
    }
    children.push(C(0, -52.5, 26.5, 'none', p.sage, 1.25, SD('4 4', 0.78)));
    if (opts.bioAugmentLevel >= 1) {
      children.push(
        G({ 'data-il-amb-glow': 'true' }, [
          C(-25.2, -68.8, 4.5, p.coral, 0.2),
          C(-25.2, -68.8, 2.5, p.coral, 0.88),
        ]),
      );
    }
    if (opts.bioAugmentLevel >= 2) {
      children.push(
        G({ 'data-il-amb-glow': 'true' }, [
          C(27, -38, 4.2, p.sage, 0.22),
          C(27, -38, 2.3, p.sage, 0.9),
        ]),
      );
    }
    if (opts.bioAugmentLevel >= 3) {
      children.push(C(0, -52.5, 30.5, 'none', p.coral, 1.05, SD('2 6', 0.62)));
    }
  }

  const hairStroke =
    opts.ageStage === 'bio_longevity' ||
    opts.ageStage === 'senior' ||
    opts.ageStage === 'older_adult' ||
    opts.age >= 50
      ? p.faceInk
      : p.ink;

  if (!isUniformBaby) {
    const hairBackNodes = buildHairBackNodes(effectiveHair, hairFill, hairStroke, p, opts.ageStage, effectiveGender);
    if (hairBackNodes.length > 0) {
      children.push(
        opts.bustOnly ? G('', hairBackNodes) : G({ 'data-il-head-idle': headIdleRole }, hairBackNodes),
      );
    }
  }

  children.push(
    ...buildOutfitBodyNodes(
      effectiveOutfit,
      effectiveGender,
      opts.ageStage,
      opts.bioAugmentLevel,
      p,
      opts.bustOnly,
      opts.pose ?? 'stand',
      poseHooks,
      opts.greetSide ?? 'right',
      opts.year,
      defsPrefix,
      opts.mood,
    ),
  );

  const headNodes: SvgNode[] = [
    C(-19.2, -54.5, 3.3, p.skin, p.faceInk, 1.6),
    C(19.2, -54.5, 3.3, p.skin, p.faceInk, 1.6),
    P('M -19.0 -55.7 Q -17.6 -54.5 -19.0 -53.3', 'none', p.faceInk, 0.9, CO(0.26)),
    P('M 19.0 -55.7 Q 17.6 -54.5 19.0 -53.3', 'none', p.faceInk, 0.9, CO(0.26)),
    E(0, -55.5, 19.8, 18.2, p.skin, p.faceInk, 1.8),
    ...(defsPrefix ? [E(0, -55.5, 18.8, 17.2, svgUrl(defsPrefix, 'skin-g'))] : []),
    ...buildFaceNodes(
      effectiveFace,
      opts.mood,
      opts.ageStage,
      hairFill,
      p,
      opts.fatigue ?? 'none',
      'base',
      blinkRole,
      effectiveGender,
      effectiveEyeStyle,
    ),
  ];

  if (isUniformBaby) {
    headNodes.push(
      P('M -15.5 -65 C -12 -74 12 -74 15.5 -65 C 10 -69 4 -70 0 -68 C -4 -70 -10 -69 -15.5 -65 Z', hairFill, hairStroke, 1.5, J),
      P('M -8.5 -70.6 Q -2 -73.0 5.5 -71.2', 'none', p.paperWhite, 1.1, CO(0.26)),
      P('M -1 -72.8 C -5.2 -80.5 4.8 -82.5 3.2 -73.2', 'none', hairStroke, 1.75, CAP),
    );
  } else {
    headNodes.push(...buildHairFrontNodes(effectiveHair, hairFill, hairStroke, p, opts.ageStage, effectiveGender));
  }

  headNodes.push(
    ...buildFaceNodes(
      effectiveFace,
      opts.mood,
      opts.ageStage,
      hairFill,
      p,
      opts.fatigue ?? 'none',
      'overlay',
      blinkRole,
      effectiveGender,
      effectiveEyeStyle,
    ),
  );

  children.push(
    opts.bustOnly
      ? G('', headNodes)
      : G({ 'data-il-head-idle': headIdleRole }, headNodes),
  );

  const renderedPose: DioramaCharacterPose =
    opts.bustOnly || isUniformBaby || !poseHooks ? 'stand' : (opts.pose ?? 'stand');
  const suppressSeniorCane =
    renderedPose === 'workout_lift' ||
    renderedPose === 'celebrate' ||
    renderedPose === 'rest_mug' ||
    renderedPose === 'greet';
  if (!opts.bustOnly && !suppressSeniorCane && opts.ageStage === 'senior' && opts.age >= 76) {
    children.push(
      E(25, 0.2, 3.2, 1.2, p.faceInk, 0.16),
      P('M 20 -20 C 20 -25 25 -25 25 -20 L 25 -1', 'none', p.ochre, 2.1, CAP),
      P('M 20.6 -21.2 C 21.2 -23.6 24.0 -23.6 24.4 -21.2', 'none', p.paperWhite, 0.75, CO(0.42)),
    );
  }

  if (!opts.bustOnly && opts.bubbleIcon && opts.bubbleIcon !== 'none' && poseHooks) {
    const bubbleNodes = poseHooks.buildBubble(opts.bubbleIcon, p, opts.year);
    // Lift thought bubble strictly outside bio_longevity outer aura ring (r=30.5) & clear 4P window sill (y=236)
    if (opts.ageStage === 'bio_longevity') {
      children.push(G(scale <= 1.75 ? 'translate(2, -5.5)' : 'translate(2, -13)', bubbleNodes));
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
  const bodyGroup = opts.isProtagonist
    ? [
        G(
          bodyMotion
            ? { 'data-il-diorama-bob': 'true', 'data-il-body-motion': bodyMotion }
            : { 'data-il-diorama-bob': 'true' },
          children,
        ),
      ]
    : children;
  const innerGroup = groundShadowNode ? [groundShadowNode, ...bodyGroup] : bodyGroup;
  const wrappedChildren =
    opts.reactionKey && opts.reactionKey !== 'none'
      ? [G({ 'data-il-reaction-key': opts.reactionKey }, innerGroup)]
      : innerGroup;

  return G(transform, wrappedChildren);
}
