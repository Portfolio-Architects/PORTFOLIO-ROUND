import type {
  AvatarGenderId,
  DioramaAgeStage,
  DioramaMoodKind,
  DioramaOutfitKind,
} from './avatar-diorama.js';
import type { CharacterPoseHooks } from './diorama-character-poses.js';
import {
  SVG_CAP as CAP,
  SVG_CAP_JOIN as CJ,
  SVG_JOIN as J,
  svgCirc as C,
  svgCO as CO,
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
import type { DioramaCharacterPose } from './types.js';

const SKIRT_OUTFITS = new Set<DioramaOutfitKind>([
  'kid_hanbok',
  'trad_coat',
  'kid_casual',
  'teen_classic',
  'teen_blazer',
  'office_suit',
  'senior_cardigan',
  'date_smart',
]);

function hasSkirtSilhouette(outfit: DioramaOutfitKind, gender: AvatarGenderId): boolean {
  return gender === 'female' && SKIRT_OUTFITS.has(outfit);
}

export function buildNeckNodes(ageStage: DioramaAgeStage, p: DioramaPalette): SvgNode {
  const darkInk = p.faceInk;
  if (ageStage === 'baby') {
    return G({ 'data-il-char-neck': 'baby' }, [
      P('M -5.0 -41.0 L -5.0 -35.6 Q 0 -33.8 5.0 -35.6 L 5.0 -41.0 Z', p.skin, darkInk, 1.35, J),
      P('M -4.6 -37.8 Q 0 -35.2 4.6 -37.8 L 4.6 -39.8 L -4.6 -39.8 Z', darkInk, 0.14),
    ]);
  }
  const halfW = ageStage === 'child' ? 4.1 : 4.4;
  const innerW = Number((halfW - 0.3).toFixed(1));
  const botSideY = ageStage === 'child' ? -34.2 : -34.0;
  const botMidY = ageStage === 'child' ? -32.4 : -32.0;
  return G({ 'data-il-char-neck': ageStage }, [
    P(
      `M ${-halfW} -41.2 L ${-halfW} ${botSideY} Q 0 ${botMidY} ${halfW} ${botSideY} L ${halfW} -41.2 Z`,
      p.skin,
      darkInk,
      1.4,
      J,
    ),
    P(
      `M ${-innerW} -37.8 Q 0 -34.9 ${innerW} -37.8 L ${innerW} -39.8 L ${-innerW} -39.8 Z`,
      darkInk,
      0.16,
    ),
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
    return 'M -11.4 -37.8 C -16.0 -28.8 -17.0 -13.2 -10.8 -7.2 Q 0 -5.4 10.8 -7.2 C 17.0 -13.2 16.0 -28.8 11.4 -37.8 Z';
  }
  if (ageStage === 'child') {
    if (usesSkirt && !bustOnly) {
      return 'M -10.4 -36.5 C -12.6 -29.0 -14.8 -17.0 -15.8 -8.2 L 15.8 -8.2 C 14.8 -17.0 12.6 -29.0 10.4 -36.5 Z';
    }
    return 'M -10.6 -36.5 C -13.2 -28.5 -14.0 -17.5 -12.6 -12.8 L 12.6 -12.8 C 14.0 -17.5 13.2 -28.5 10.6 -36.5 Z';
  }
  if (ageStage === 'teen') {
    if (usesSkirt && !bustOnly) {
      return 'M -10.8 -36.5 C -13.0 -29.0 -14.4 -18.5 -15.8 -10.2 L 15.8 -10.2 C 14.4 -18.5 13.0 -29.0 10.8 -36.5 Z';
    }
    return 'M -11.0 -36.5 C -13.6 -28.5 -14.4 -17.5 -12.8 -13.2 L 12.8 -13.2 C 14.4 -17.5 13.6 -28.5 11.0 -36.5 Z';
  }
  if (ageStage === 'bio_longevity') {
    return 'M -11.4 -36.5 C -14.0 -28.5 -14.6 -16.5 -13.2 -11.5 Q 0 -10.0 13.2 -11.5 C 14.6 -16.5 14.0 -28.5 11.4 -36.5 Z';
  }
  if (ageStage === 'older_adult' || ageStage === 'senior') {
    if (usesSkirt && !bustOnly) {
      return 'M -11.8 -36.5 C -14.4 -28.5 -16.0 -16.5 -16.8 -7.5 L 16.8 -7.5 C 16.0 -16.5 14.4 -28.5 11.8 -36.5 Z';
    }
    return 'M -12.4 -36.5 C -15.4 -27.5 -16.2 -15.5 -14.2 -11.6 L 14.2 -11.6 C 16.2 -15.5 15.4 -27.5 12.4 -36.5 Z';
  }
  if (usesSkirt && !bustOnly) {
    return outfit === 'trad_coat'
      ? 'M -11.2 -36.5 C -13.6 -29 -15.5 -16 -16.5 -7.5 L 16.5 -7.5 C 15.5 -16 13.6 -29 11.2 -36.5 Z'
      : 'M -11.2 -36.5 C -13.5 -29 -14.8 -18 -16.0 -10.0 L 16.0 -10.0 C 14.8 -18 13.5 -29 11.2 -36.5 Z';
  }
  return 'M -11.8 -36.5 C -14.8 -28 -15.6 -16 -13.6 -12.0 L 13.6 -12.0 C 15.6 -16 14.8 -28 11.8 -36.5 Z';
}

function resolveTorsoFill(
  outfit: DioramaOutfitKind,
  isFemale: boolean,
  p: DioramaPalette,
): string {
  if (outfit === 'baby_romper') return p.lamp;
  if (
    outfit === 'trad_coat' ||
    outfit === 'craft_apron' ||
    outfit === 'senior_cardigan' ||
    outfit === 'home_lounge'
  ) {
    return p.ochreSoft;
  }
  if (outfit === 'kid_hanbok') return isFemale ? p.ochreSoft : p.sageSoft;
  if (outfit === 'kid_casual') return p.coralSoft;
  if (outfit === 'teen_classic') return p.inkSoft;
  if (outfit === 'teen_blazer' || outfit === 'office_suit') return p.slate;
  if (outfit === 'tech_hoodie') return p.sage;
  if (outfit === 'trader_vest') return p.slateSoft;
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
  const torsoStroke = outfit === 'bio_tunic' || outfit === 'baby_romper' ? darkInk : ink;
  const torsoPath = resolveTorsoPath(outfit, ageStage, usesSkirt, bustOnly);

  const effectivePose: DioramaCharacterPose = bustOnly || ageStage === 'baby' ? 'stand' : pose;
  const armNodes =
    ageStage === 'baby'
      ? buildBabyArmNodes(torsoFill, torsoStroke, mood, p, sw, bustOnly)
      : effectivePose !== 'stand' && poseHooks
        ? poseHooks.buildArms(effectivePose, torsoFill, torsoStroke, p, sw, greetSide, year)
        : ([-1, 1] as const).flatMap((s) => {
            const shoulderX = ageStage === 'child' ? 10.8 : ageStage === 'senior' ? 12.6 : 12.0;
            return [
              P(
                `M ${shoulderX * s} -34 C ${(shoulderX + 6.4) * s} -31 ${(shoulderX + 7.2) * s} -21 ${(shoulderX + 2.8) * s} -17.5 C ${(shoulderX + 0.5) * s} -16 ${(shoulderX - 1.2) * s} -19 ${(shoulderX - 0.8) * s} -23`,
                torsoFill,
                torsoStroke,
                sw,
                CJ,
              ),
              ...(!bustOnly
                ? [C((shoulderX + 2.4) * s, -17.2, 2.0, p.skin, darkInk, 1.05)]
                : []),
            ];
          });

  nodes.push(...armNodes, P(torsoPath, torsoFill, torsoStroke, sw, J));
  if (defsPrefix) {
    nodes.push(P(torsoPath, svgUrl(defsPrefix, 'char-shade')));
  }
  // Neck sits cleanly on top of torso upper rim and penetrates well behind head chin (-37.3)
  nodes.push(buildNeckNodes(ageStage, p));

  switch (outfit) {
    case 'baby_romper':
      if (year !== undefined && year < 1956) {
        // Pre-1956 hanok gameplay baby: crisp white baenaet-jeogori (배냇저고리) wrap collar & outlined coral tie
        nodes.push(
          P('M -6.8 -37.0 L 1.6 -27.2 L 6.8 -37.0', 'none', darkInk, 3.8, CJ),
          P('M -6.8 -37.0 L 1.6 -27.2 L 6.8 -37.0', 'none', p.paperWhite, 2.0, CJ),
          P('M 2.4 -26.8 C 6.2 -24.8 8.0 -21.2 6.8 -17.2', 'none', darkInk, 3.2, CAP),
          P('M 2.4 -26.8 C 6.2 -24.8 8.0 -21.2 6.8 -17.2', 'none', p.coral, 1.85, CAP),
          C(2.4, -26.8, 1.5, p.coral, darkInk, 0.95),
          L(-9.2, -19.2, 9.2, -19.2, darkInk, 0.75, true, 0.2),
          L(-8.6, -13.4, 8.6, -13.4, darkInk, 0.75, true, 0.2),
        );
      } else {
        // Cozy scalloped baby bib + front pocket & button (uniform on maker start screen & 1956+ play)
        nodes.push(
          P(
            'M -8.4 -36.4 C -7.0 -29.8 -3.4 -28.4 0 -29.8 C 3.4 -28.4 7.0 -29.8 8.4 -36.4 Q 0 -33.0 -8.4 -36.4 Z',
            p.paperWhite,
            darkInk,
            1.3,
            J,
          ),
          P('M -5.8 -33.2 Q 0 -30.2 5.8 -33.2', 'none', p.coralSoft, 0.95, CO(0.65)),
          C(0, -24.4, 1.5, p.coral, darkInk, 0.75),
          ...(!bustOnly
            ? [
                R(-4.6, -21.0, 9.2, 6.2, p.paperWhite, darkInk, 1.0, 2.2, 0.6),
                L(-2.8, -19.2, 2.8, -19.2, p.coralSoft, 0.95, true, 0.7),
              ]
            : []),
        );
      }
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
          ...([-1, 1] as const).map((s) => L(5.8 * s, -22.5, 7.6 * s, -8.5, darkInk, 0.85, true, 0.18)),
        );
      }
      nodes.push(
        P('M -6 -36.5 L 1.5 -26 L 6.5 -36.5', 'none', darkInk, 3.8, CJ),
        P('M -6 -36.5 L 1.5 -26 L 6.5 -36.5', 'none', p.paperWhite, 2.0, CJ),
        P('M 2.5 -25 C 6 -23 8 -19 7 -15', 'none', darkInk, 3.1, CAP),
        P('M 2.5 -25 C 6 -23 8 -19 7 -15', 'none', p.coral, 1.8, CAP),
        C(2.4, -25.2, 1.5, p.coral, darkInk, 0.9),
      );
      break;
    case 'kid_casual':
      if (isFemale) {
        nodes.push(
          P('M -8 -36 Q -4 -30.5 0 -33.2 Q 4 -30.5 8 -36 Z', p.paperWhite, darkInk, 1.25, J),
          C(0, -25.5, 1.35, p.paperWhite, darkInk, 0.7),
          C(0, -19.5, 1.35, p.paperWhite, darkInk, 0.7),
        );
      } else {
        nodes.push(
          L(-11.8, -26, 11.8, -26, p.paperWhite, 2.2),
          L(-12.4, -20, 12.4, -20, p.paperWhite, 2.2),
          P('M -6 -36.5 Q 0 -31.8 6 -36.5', p.paperWhite, darkInk, 1.3),
        );
      }
      if (!bustOnly && year !== undefined && year >= 1965) {
        // Subtle school backpack shoulder straps
        nodes.push(
          ...([-1, 1] as const).map((s) => P(`M ${8.2 * s} -35.8 Q ${9.6 * s} -27.5 ${8.6 * s} -19.5`, 'none', p.ochre, 1.65, CAP)),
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
                L(-13.5, -19.5, 13.5, -19.5, p.paperWhite, 1.1, false, 0.65),
                L(-6, -19.5, -7.5, -10.5, p.paperWhite, 0.95, false, 0.55),
                L(6, -19.5, 7.5, -10.5, p.paperWhite, 0.95, false, 0.55),
              ]
            : []),
        );
      } else {
        nodes.push(
          P('M -5.4 -36.2 L -5.4 -33.2 L 5.4 -33.2 L 5.4 -36.2', 'none', p.paperWhite, 1.25, CJ),
          L(0, -33.5, 0, -13, p.paperWhite, 1.2),
          C(0, -30.5, 1.15, p.ochre, darkInk, 0.6),
          C(0, -24.8, 1.15, p.ochre, darkInk, 0.6),
          C(0, -19.2, 1.15, p.ochre, darkInk, 0.6),
        );
      }
      break;
    case 'teen_blazer':
    case 'office_suit':
      if (!isFemale) {
        nodes.push(
          P('M -5.6 -36.5 L 0 -24 L 5.6 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          P('M 0 -34.2 L -1.7 -26 L 0 -22.2 L 1.7 -26 Z', p.coral, darkInk, 1.0),
          // Crisp blazer lapels & pocket square
          ...([-1, 1] as const).map((s) => P(`M ${6.2 * s} -36.2 L ${8.4 * s} -29.5 L ${4.4 * s} -25.5`, 'none', p.paperWhite, 0.95, CO(0.32))),
          ...(outfit === 'office_suit' ? [L(5.2, -26.2, 9.2, -26.2, p.paperWhite, 1.4, true, 0.85)] : []),
        );
      } else if (outfit === 'teen_blazer') {
        nodes.push(
          P('M -5.8 -36.5 L 0 -25 L 5.8 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          P('M -4.2 -30.5 L 0 -28.4 L -4.2 -26.3 Z M 4.2 -30.5 L 0 -28.4 L 4.2 -26.3 Z', p.coral, darkInk, 0.95, J),
          C(0, -28.4, 1.35, p.coral, darkInk, 0.85),
          ...(!bustOnly
            ? [
                P('M -13.6 -19.5 L -16 -10 L 16 -10 L 13.6 -19.5 Z', p.slateSoft, ink, 1.5, J),
                ...([-1, 1] as const).map((s) => L(5.5 * s, -19, 6.8 * s, -10.5, ink, 1.0, 0.55)),
              ]
            : []),
        );
      } else {
        nodes.push(
          P('M -6.8 -36.5 Q 0 -26.5 6.8 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          C(0, -29.2, 1.65, p.coral, darkInk, 0.9),
          ...([-1, 1] as const).map((s) => P(`M ${7.2 * s} -35.8 L ${8.8 * s} -29.2 L ${5.2 * s} -25.8`, 'none', p.paperWhite, 0.9, CO(0.3))),
          ...(!bustOnly
            ? [
                L(-13.5, -19, 13.5, -19, ink, 1.25),
                P('M -13.5 -19 L -15.6 -10 L 15.6 -10 L 13.5 -19 Z', p.slateSoft, ink, 1.5, J),
              ]
            : []),
        );
      }
      break;
    case 'tech_hoodie':
      nodes.push(
        P('M -7 -36 C -4 -31 4 -31 7 -36', 'none', p.paperWhite, 1.6, CAP),
        L(-2.8, -32.5, -2.8, -26.5, p.paperWhite, 1.3, true),
        L(2.8, -32.5, 2.8, -26.5, p.paperWhite, 1.3, true),
        C(-2.8, -26.2, 0.85, p.ochre),
        C(2.8, -26.2, 0.85, p.ochre),
        R(4.5, -25, 5, 6.5, p.paperWhite, darkInk, 1.1, 1),
        L(5.6, -22.2, 8.4, -22.2, p.coral, 1.0, true),
        ...(!bustOnly ? [P('M -8.2 -13.2 Q 0 -18.5 8.2 -13.2', 'none', darkInk, 1.0, CO(0.28))] : []),
      );
      break;
    case 'trader_vest':
      nodes.push(
        P('M -6 -36.5 L 0 -27.5 L 6 -36.5', p.paperWhite, darkInk, 1.35, J),
        ...(year !== undefined && year < 1975
          ? [L(0, -27.5, 0, -13, ink, 1.2), C(2.5, -22, 1.05, p.ochre), C(2.5, -17, 1.05, p.ochre)]
          : [
              Y('-6,-21 -2,-23 1,-20 6,-24', p.coral, 1.45, true, true),
              C(6, -24, 1.0, p.coral),
            ]),
      );
      break;
    case 'craft_apron':
      nodes.push(
        R(-7.5, -29, 15, 16, p.sageSoft, ink, 1.35, 2),
        L(-6, -35.5, -6, -29, ink, 1.3),
        L(6, -35.5, 6, -29, ink, 1.3),
        L(-4.4, -21, 4.4, -21, ink, 1.1),
        L(2.2, -21, 3.8, -25.2, p.ochre, 1.35, true),
      );
      break;
    case 'senior_cardigan':
      // Cozy knit ribbing texture lines
      nodes.push(...([-9.2, -6.4, 6.4, 9.2] as const).map((kx) => L(kx, -31, kx, -14.5, darkInk, 0.7, true, 0.16)));
      if (isFemale) {
        nodes.push(
          P('M -6.8 -36 Q 0 -28.5 6.8 -36', p.coralSoft, ink, 1.25, J),
          C(0, -24.5, 1.2, p.paperWhite, darkInk, 0.7),
          C(0, -19.5, 1.2, p.paperWhite, darkInk, 0.7),
          ...(!bustOnly ? [P('M -14.2 -17.5 L -16.5 -7.5 L 16.5 -7.5 L 14.2 -17.5 Z', p.sageSoft, ink, 1.5, J)] : []),
        );
      } else {
        nodes.push(
          P('M -5.4 -36.5 L 0 -25 L 5.4 -36.5 Z', p.paperWhite, darkInk, 1.3),
          L(0, -25, 0, -12.5, ink, 1.3),
          C(2.6, -21, 1.15, p.ochre, darkInk, 0.65),
          C(2.6, -16, 1.15, p.ochre, darkInk, 0.65),
        );
      }
      break;
    case 'bio_tunic':
      nodes.push(
        P('M -7 -36.5 L 0 -30 L 7 -36.5', 'none', p.sage, 2.0, CAP),
        L(0, -30, 0, -12.2, p.sage, 1.55),
        L(0, -29.5, 0, -13.2, p.paperWhite, 0.7, true, 0.55),
        C(5.5, -24, 3.6, bioAugmentLevel >= 2 ? p.coral : p.sage, 0.22),
        C(5.5, -24, 2.1, bioAugmentLevel >= 2 ? p.coral : p.sage, 0.85),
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
          C(0, -28.5, 1.55, p.ochre, darkInk, 0.85),
          ...(!bustOnly ? [P('M -13.6 -19.5 L -16 -10 L 16 -10 L 13.6 -19.5 Z', p.ochreSoft, ink, 1.5, J)] : []),
        );
      } else {
        nodes.push(
          P('M -5.8 -36.5 L 0 -25.5 L 5.8 -36.5 Z', p.paperWhite, darkInk, 1.3, J),
          P('M 4.5 -27.5 L 9.5 -27.5 L 8.5 -25 L 5.5 -25 Z', p.coral, darkInk, 0.85),
          C(0, -20, 1.15, p.ochre, darkInk, 0.65),
        );
      }
      break;
  }

  return nodes;
}
