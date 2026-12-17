import type {
  AvatarGenderId,
  DioramaAgeStage,
  DioramaMoodKind,
  DioramaOutfitKind,
} from './avatar-diorama.js';
import type { CharacterPoseHooks } from './diorama-character-poses.js';
import { buildOutfitDetailNodes } from './diorama-outfit-details.js';
import {
  SVG_CAP_JOIN as CJ,
  SVG_JOIN as J,
  svgCirc as C,
  svgCO as CO,
  svgEll as E,
  svgG as G,
  svgLine as L,
  svgPath as P,
  svgUrl,
  type DioramaPalette,
  type SvgNode,
} from './diorama-svg-primitives.js';
import type { DioramaCharacterPose } from './types.js';

function hasSkirtSilhouette(outfit: DioramaOutfitKind, gender: AvatarGenderId): boolean {
  return gender === 'female' && outfit !== 'baby_romper';
}

export function buildNeckNodes(
  ageStage: DioramaAgeStage,
  p: DioramaPalette,
  gender: AvatarGenderId = 'male',
): SvgNode {
  const darkInk = p.faceInk;
  if (ageStage === 'baby') {
    // Soft plump baby neck tucked behind head chin (-37.3) and baby romper collar (-36.0)
    return G({ 'data-il-char-neck': 'baby' }, [
      P(
        'M -3.8 -40.6 C -4.0 -38.0 -4.4 -35.6 -4.8 -33.2 L 4.8 -33.2 C 4.4 -35.6 4.0 -38.0 3.8 -40.6 Z',
        p.skin,
        darkInk,
        1.25,
        J,
      ),
      P('M -3.9 -37.8 Q 0 -35.6 3.9 -37.8 L 3.9 -40.0 L -3.9 -40.0 Z', darkInk, 0.14),
    ]);
  }
  const topW = ageStage === 'child' ? 2.8 : gender === 'female' ? 2.85 : 3.35;
  const botW = Number((topW + 1.05).toFixed(2));
  const midX = Number((topW + 0.25).toFixed(2));
  const shW = Number((topW + 0.15).toFixed(2));
  return G({ 'data-il-char-neck': ageStage }, [
    P(
      `M ${-topW} -40.8 C ${-topW} -37.8 ${-midX} -35.2 ${-botW} -31.8 L ${botW} -31.8 C ${midX} -35.2 ${topW} -37.8 ${topW} -40.8 Z`,
      p.skin,
      darkInk,
      1.35,
      J,
    ),
    // Soft curved under-chin cast shadow for natural 3D depth without harsh outlines on the chest
    P(`M ${-shW} -38.0 Q 0 -35.0 ${shW} -38.0 L ${shW} -40.2 L ${-shW} -40.2 Z`, darkInk, 0.18),
    P(`M ${Number((-topW * 0.48).toFixed(2))} -34.2 Q 0 -33.4 ${Number((topW * 0.48).toFixed(2))} -34.2`, 'none', p.paperWhite, 0.8, CO(0.28)),
  ]);
}

function buildBabyArmNodes(
  torsoFill: string,
  torsoStroke: string,
  mood: DioramaMoodKind,
  p: DioramaPalette,
  sw: number,
  bustOnly: boolean,
): SvgNode[] {
  const darkInk = p.faceInk;
  if (bustOnly) {
    return ([-1, 1] as const).map((s) =>
      P(
        `M ${11.5 * s} -34.5 C ${17.5 * s} -31.5 ${18.5 * s} -22.5 ${14.5 * s} -19 C ${12.2 * s} -17.5 ${10.5 * s} -20 ${11 * s} -24`,
        torsoFill,
        torsoStroke,
        sw,
        CJ,
      ),
    );
  }
  if (mood === 'joy') {
    return ([-1, 1] as const).map((s) =>
      G({ 'data-il-baby-motion': s < 0 ? 'joy' : 'joy-r' }, [
        P(
          `M ${11.4 * s} -34.0 C ${17.4 * s} -36.8 ${21.4 * s} -34.2 ${20.0 * s} -28.6 C ${18.6 * s} -25.8 ${14.6 * s} -26.2 ${12.2 * s} -29.2`,
          torsoFill,
          torsoStroke,
          sw,
          CJ,
        ),
        C(19.8 * s, -29.2, 2.55, p.skin, darkInk, 1.25),
      ]),
    );
  }
  if (mood === 'stressed' || mood === 'tired') {
    return [
      G(
        { 'data-il-baby-motion': 'crisis' },
        ([-1, 1] as const).flatMap((s) => [
          P(
            `M ${11.2 * s} -34 C ${15.6 * s} -30.5 ${16.2 * s} -23 ${12.8 * s} -19.8 C ${10.8 * s} -18.6 ${9.6 * s} -20.8 ${10.4 * s} -24.5`,
            torsoFill,
            torsoStroke,
            sw,
            CJ,
          ),
          C(12.6 * s, -20.2, 2.35, p.skin, darkInk, 1.2),
        ]),
      ),
    ];
  }
  return [
    P('M -11.4 -34.2 C -17.2 -31.2 -18.0 -22.8 -14.2 -19.6 C -12.0 -18.2 -10.4 -20.6 -10.8 -24.2', torsoFill, torsoStroke, sw, CJ),
    C(-14.2, -19.8, 2.4, p.skin, darkInk, 1.2),
    G({ 'data-il-baby-motion': 'calm' }, [
      P('M 11.4 -34.2 C 17.6 -32.8 20.6 -27.2 18.8 -22.6 C 17.4 -20.4 14.2 -21.8 12.6 -25.6', torsoFill, torsoStroke, sw, CJ),
      C(18.8, -23.0, 2.45, p.skin, darkInk, 1.2),
      // Wooden baby rattle (딸랑이)
      L(19.6, -24.0, 22.8, -29.4, p.ochre, 1.6, true),
      C(23.8, -31.4, 3.1, p.coralSoft, darkInk, 1.15),
      C(22.9, -32.2, 0.9, p.paperWhite, 0.8),
    ]),
  ];
}

function resolveTorsoPath(
  outfit: DioramaOutfitKind,
  ageStage: DioramaAgeStage,
  usesSkirt: boolean,
  bustOnly: boolean,
): string {
  if (ageStage === 'baby') {
    return 'M -11.2 -35.2 Q -8.4 -37.2 -5.2 -37.2 Q 0 -35.8 5.2 -37.2 Q 8.4 -37.2 11.2 -35.2 C 15.8 -27.0 16.8 -13.0 10.8 -7.2 Q 0 -5.4 -10.8 -7.2 C -16.8 -13.0 -15.8 -27.0 -11.2 -35.2 Z';
  }
  // Natural sloped shoulders + curved neckline opening so the neck emerges organically from behind the collar
  const isHighCollar = outfit === 'trad_coat' || outfit === 'kid_hanbok' || outfit === 'bio_tunic';
  const neckTop = (shX: number, shY = -33.2, colX = 4.6, colY = -35.1, dipY = -33.3) => {
    const cx = isHighCollar ? Math.max(colX, 6.4) : colX;
    const cy = isHighCollar ? -36.3 : colY;
    const dy = isHighCollar ? -34.6 : dipY;
    return `M ${-shX} ${shY} Q ${Number((-shX * 0.78).toFixed(1))} ${cy} ${-cx} ${cy} Q 0 ${dy} ${cx} ${cy} Q ${Number((shX * 0.78).toFixed(1))} ${cy} ${shX} ${shY}`;
  };
  if (ageStage === 'child') {
    const top = neckTop(usesSkirt ? 10.2 : 10.7, -33.4, 4.3, -35.2, -33.4);
    if (usesSkirt && !bustOnly) {
      return `${top} C 11.4 -27.0 13.8 -17.0 15.8 -8.2 L -15.8 -8.2 C -13.8 -17.0 -11.4 -27.0 -10.2 -33.4 Z`;
    }
    return `${top} C 13.2 -26.8 13.8 -17.2 12.6 -12.8 L -12.6 -12.8 C -13.8 -17.2 -13.2 -26.8 -10.7 -33.4 Z`;
  }
  if (ageStage === 'teen') {
    const top = neckTop(usesSkirt ? 10.6 : 11.4, -33.3, 4.5, -35.1, -33.3);
    if (usesSkirt && !bustOnly) {
      return `${top} C 11.6 -26.5 13.6 -18.0 15.8 -10.0 L -15.8 -10.0 C -13.6 -18.0 -11.6 -26.5 -10.6 -33.3 Z`;
    }
    return `${top} C 13.8 -26.8 14.4 -17.2 13.0 -13.2 L -13.0 -13.2 C -14.4 -17.2 -13.8 -26.8 -11.4 -33.3 Z`;
  }
  if (ageStage === 'bio_longevity' || outfit === 'bio_tunic') {
    const top = neckTop(usesSkirt ? 10.8 : 11.8, -33.4, 6.8, -36.3, -34.6);
    if (usesSkirt && !bustOnly) {
      return `${top} C 11.8 -26.5 13.4 -17.8 15.4 -9.8 L -15.4 -9.8 C -13.4 -17.8 -11.8 -26.5 -10.8 -33.4 Z`;
    }
    return `${top} C 14.0 -26.8 14.8 -16.4 13.4 -11.5 Q 0 -10.0 -13.4 -11.5 C -14.8 -16.4 -14.0 -26.8 -11.8 -33.4 Z`;
  }
  if (ageStage === 'older_adult' || ageStage === 'senior') {
    if (usesSkirt && !bustOnly) {
      return `${neckTop(11.2, -33.2, 4.7, -35.1, -33.2)} C 12.6 -26.2 15.0 -16.4 16.6 -7.5 L -16.6 -7.5 C -15.0 -16.4 -12.6 -26.2 -11.2 -33.2 Z`;
    }
    return `${neckTop(12.4, -33.0, 4.9, -35.0, -33.2)} C 15.2 -26.0 16.0 -15.4 14.2 -11.6 L -14.2 -11.6 C -16.0 -15.4 -15.2 -26.0 -12.4 -33.0 Z`;
  }
  if (usesSkirt) {
    const top = neckTop(10.8, -33.2, 4.6, -35.1, -33.2);
    if (bustOnly) {
      return `${top} C 12.2 -26.8 13.0 -16.6 12.4 -12.0 L -12.4 -12.0 C -13.0 -16.6 -12.2 -26.8 -10.8 -33.2 Z`;
    }
    return outfit === 'trad_coat'
      ? `${top} C 12.2 -26.4 15.0 -16.2 16.6 -7.5 L -16.6 -7.5 C -15.0 -16.2 -12.2 -26.4 -10.8 -33.2 Z`
      : `${top} C 11.6 -25.8 13.6 -17.8 15.6 -9.8 L -15.6 -9.8 C -13.6 -17.8 -11.6 -25.8 -10.8 -33.2 Z`;
  }
  return `${neckTop(12.0, -33.0, 4.8, -35.0, -33.2)} C 14.8 -26.4 15.6 -16.0 13.8 -12.0 L -13.8 -12.0 C -15.6 -16.0 -14.8 -26.4 -12.0 -33.0 Z`;
}

function resolveTorsoFill(
  outfit: DioramaOutfitKind,
  isFemale: boolean,
  p: DioramaPalette,
): string {
  if (outfit === 'baby_romper') return p.lamp;
  if (outfit === 'trad_coat' || outfit === 'senior_cardigan') return p.ochreSoft;
  if (outfit === 'craft_apron') return isFemale ? p.coralSoft : p.ochreSoft;
  if (outfit === 'home_lounge') return isFemale ? p.ochreSoft : p.slateSoft;
  if (outfit === 'kid_hanbok') return isFemale ? p.ochreSoft : p.sageSoft;
  if (outfit === 'kid_casual') return isFemale ? p.coralSoft : p.slateSoft;
  if (outfit === 'teen_classic') return p.inkSoft;
  if (outfit === 'teen_blazer' || outfit === 'office_suit') return p.slate;
  if (outfit === 'tech_hoodie') return isFemale ? p.sageSoft : p.sage;
  if (outfit === 'trader_vest') return isFemale ? p.paperWhite : p.slateSoft;
  if (outfit === 'athletic_wear') return isFemale ? p.coralSoft : p.sage;
  if (outfit === 'date_smart') return isFemale ? p.coralSoft : p.slate;
  return p.paperWhite;
}

function buildLegAndShoeNodes(
  outfit: DioramaOutfitKind,
  ageStage: DioramaAgeStage,
  usesSkirt: boolean,
  p: DioramaPalette,
): SvgNode[] {
  const ink = p.ink;
  const darkInk = p.faceInk;
  if (ageStage === 'baby') {
    return ([-1, 1] as const).flatMap((s) => [
      E(7.4 * s, -4.4, 4.9, 3.5, p.lamp, darkInk, 1.5),
      L(4.8 * s, -6.2, 9.8 * s, -6.2, p.paperWhite, 1.35, true, 0.8),
      C(8.5 * s, -5.0, 0.9, p.paperWhite, 0.55),
    ]);
  }
  if (usesSkirt) {
    const legFill = outfit === 'teen_classic' || outfit === 'office_suit' ? p.slateSoft : p.skin;
    const legStroke = legFill === p.skin ? darkInk : ink;
    const legTop = ageStage === 'teen' ? -13.2 : -12.5;
    return [
      ...([-1, 1] as const).flatMap((s) => [
        P(
          `M ${7.6 * s} ${legTop} L ${7.6 * s} -3.5 C ${7.6 * s} -1.2 ${4.2 * s} -1.2 ${4.2 * s} -3.5 L ${4.2 * s} ${legTop} Z`,
          legFill,
          legStroke,
          1.45,
          J,
        ),
        ...(ageStage === 'child' || ageStage === 'teen'
          ? [L(4.4 * s, -6.2, 7.4 * s, -6.2, p.paperWhite, 1.6, false, 0.85)]
          : []),
      ]),
      ...([-1, 1] as const).flatMap((s) => [
        E(6.1 * s, -1.8, 4.1, 2.05, darkInk),
        L(4.6 * s, -2.5, 7.6 * s, -2.5, p.paperWhite, 0.75, true, 0.35),
      ]),
    ];
  }
  const pantsColor =
    outfit === 'office_suit' || outfit === 'teen_classic' || outfit === 'athletic_wear'
      ? p.slate
      : outfit === 'bio_tunic' || outfit === 'home_lounge'
        ? p.sageSoft
        : outfit === 'senior_cardigan'
          ? p.ochreSoft
          : p.inkSoft;
  const legTop = ageStage === 'teen' ? -14.8 : -14.0;
  return [
    ...([-1, 1] as const).flatMap((s) => [
      P(
        `M ${8.5 * s} ${legTop} L ${8.5 * s} -3.5 C ${8.5 * s} -1 ${4.5 * s} -1 ${4.5 * s} -3.5 L ${4.5 * s} ${legTop} Z`,
        pantsColor,
        ink,
        1.55,
        J,
      ),
      L(6.5 * s, legTop + 3, 6.5 * s, -4.5, darkInk, 0.75, true, 0.16),
    ]),
    ...([-1, 1] as const).flatMap((s) => [
      E(6.8 * s, -1.8, 4.3, 2.15, darkInk),
      L(5.2 * s, -2.5, 8.2 * s, -2.5, p.paperWhite, 0.75, true, 0.36),
    ]),
  ];
}

export function buildOutfitBodyNodes(
  outfit: DioramaOutfitKind,
  gender: AvatarGenderId,
  ageStage: DioramaAgeStage,
  bioAugmentLevel: number,
  p: DioramaPalette,
  bustOnly = false,
  pose: DioramaCharacterPose = 'stand',
  poseHooks?: CharacterPoseHooks,
  greetSide: 'left' | 'right' = 'right',
  year?: number,
  defsPrefix?: string,
  mood: DioramaMoodKind = 'calm',
): SvgNode[] {
  const ink = p.ink;
  const darkInk = p.faceInk;
  const sw = 1.75;
  const isFemale = gender === 'female';
  const usesSkirt = hasSkirtSilhouette(outfit, gender);
  const nodes: SvgNode[] = [];

  if (!bustOnly) {
    nodes.push(...buildLegAndShoeNodes(outfit, ageStage, usesSkirt, p));
  }

  const torsoFill = resolveTorsoFill(outfit, isFemale, p);
  const torsoStroke = outfit === 'bio_tunic' || outfit === 'baby_romper' || torsoFill === p.paperWhite ? darkInk : ink;
  const torsoPath = resolveTorsoPath(outfit, ageStage, usesSkirt, bustOnly);

  const effectivePose: DioramaCharacterPose = bustOnly || ageStage === 'baby' ? 'stand' : pose;
  const armNodes =
    ageStage === 'baby'
      ? buildBabyArmNodes(torsoFill, torsoStroke, mood, p, sw, bustOnly)
      : effectivePose !== 'stand' && poseHooks
        ? poseHooks.buildArms(effectivePose, torsoFill, torsoStroke, p, sw, greetSide, year)
        : ([-1, 1] as const).flatMap((s) => {
            const shoulderX = ageStage === 'child' ? 10.0 : isFemale ? 10.6 : ageStage === 'senior' ? 12.0 : 11.4;
            const n = (v: number) => Number((v * s).toFixed(1));
            return [
              P(
                `M ${n(shoulderX)} -32.8 C ${n(shoulderX + 6.2)} -30.0 ${n(shoulderX + 7.0)} -20.8 ${n(shoulderX + 2.8)} -17.5 C ${n(shoulderX + 0.5)} -16 ${n(shoulderX - 1.2)} -19 ${n(shoulderX - 0.8)} -23`,
                torsoFill,
                torsoStroke,
                sw,
                CJ,
              ),
              ...(!bustOnly
                ? [C(n(shoulderX + 2.4), -17.2, 2.0, p.skin, darkInk, 1.05)]
                : []),
            ];
          });

  // Anatomically true z-order: slender tapered neck sits BEHIND both the head chin and the torso neckline
  nodes.push(buildNeckNodes(ageStage, p, gender), ...armNodes, P(torsoPath, torsoFill, torsoStroke, sw, J));
  if (defsPrefix) {
    nodes.push(P(torsoPath, svgUrl(defsPrefix, 'char-shade')));
  }
  nodes.push(...buildOutfitDetailNodes({ outfit, isFemale, bustOnly, bioAugmentLevel, year }, p));

  return nodes;
}
