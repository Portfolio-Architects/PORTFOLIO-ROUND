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
import { buildFaceNodes } from './diorama-face-svg.js';
import { buildHairBackNodes, buildHairFrontNodes } from './diorama-hair-svg.js';
import { svgEl as el, type DioramaPalette, type SvgNode } from './diorama-svg-primitives.js';

function getHairColor(age: number, ageStage: DioramaAgeStage, p: DioramaPalette): string {
  if (ageStage === 'bio_longevity') return p.hairBio;
  if (ageStage === 'senior' || age >= 65) return p.hairSilver;
  if (ageStage === 'older_adult' || age >= 50) return p.hairMid;
  return p.hairDark;
}

function getCharacterScale(ageStage: DioramaAgeStage): number {
  switch (ageStage) {
    case 'baby':
      return 0.74;
    case 'child':
      return 0.85;
    case 'teen':
      return 0.93;
    case 'young_adult':
    case 'midlife':
    case 'older_adult':
    case 'senior':
    case 'bio_longevity':
      return 1;
  }
}

function isLightHairStage(age: number, ageStage: DioramaAgeStage): boolean {
  return ageStage === 'bio_longevity' || ageStage === 'senior' || age >= 65;
}

function hasSkirtSilhouette(outfit: DioramaOutfitKind, gender: AvatarGenderId): boolean {
  if (gender !== 'female') return false;
  return (
    outfit === 'kid_hanbok' ||
    outfit === 'trad_coat' ||
    outfit === 'kid_casual' ||
    outfit === 'teen_classic' ||
    outfit === 'teen_blazer' ||
    outfit === 'office_suit' ||
    outfit === 'senior_cardigan'
  );
}

function buildOutfitBodyNodes(
  outfit: DioramaOutfitKind,
  gender: AvatarGenderId,
  ageStage: DioramaAgeStage,
  bioAugmentLevel: number,
  p: DioramaPalette,
  bustOnly = false,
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
        el('ellipse', { cx: -7.5, cy: -4.5, rx: 4.8, ry: 3.4, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.55 }),
        el('ellipse', { cx: 7.5, cy: -4.5, rx: 4.8, ry: 3.4, fill: p.ochreSoft, stroke: ink, strokeWidth: 1.55 }),
      );
    } else if (usesSkirt) {
      const legFill = outfit === 'teen_classic' || outfit === 'office_suit' ? p.slateSoft : p.skin;
      const legStroke = legFill === p.skin ? darkInk : ink;
      nodes.push(
        el('path', { d: 'M -7.6 -12.5 L -7.6 -3.5 C -7.6 -1.2 -4.2 -1.2 -4.2 -3.5 L -4.2 -12.5 Z', fill: legFill, stroke: legStroke, strokeWidth: 1.45, strokeLinejoin: 'round' }),
        el('path', { d: 'M 4.2 -12.5 L 4.2 -3.5 C 4.2 -1.2 7.6 -1.2 7.6 -3.5 L 7.6 -12.5 Z', fill: legFill, stroke: legStroke, strokeWidth: 1.45, strokeLinejoin: 'round' }),
        el('ellipse', { cx: -6.1, cy: -1.8, rx: 4.0, ry: 2.0, fill: darkInk }),
        el('ellipse', { cx: 6.1, cy: -1.8, rx: 4.0, ry: 2.0, fill: darkInk }),
      );
    } else {
      const pantsColor =
        outfit === 'office_suit' || outfit === 'teen_classic'
          ? p.slate
          : outfit === 'bio_tunic'
            ? p.sageSoft
            : outfit === 'senior_cardigan'
              ? p.ochreSoft
              : p.inkSoft;
      nodes.push(
        el('path', { d: 'M -8.5 -14 L -8.5 -3.5 C -8.5 -1 -4.5 -1 -4.5 -3.5 L -4.5 -14 Z', fill: pantsColor, stroke: ink, strokeWidth: 1.55, strokeLinejoin: 'round' }),
        el('path', { d: 'M 4.5 -14 L 4.5 -3.5 C 4.5 -1 8.5 -1 8.5 -3.5 L 8.5 -14 Z', fill: pantsColor, stroke: ink, strokeWidth: 1.55, strokeLinejoin: 'round' }),
        el('ellipse', { cx: -6.8, cy: -1.8, rx: 4.2, ry: 2.1, fill: darkInk }),
        el('ellipse', { cx: 6.8, cy: -1.8, rx: 4.2, ry: 2.1, fill: darkInk }),
      );
    }
  }

  let torsoFill = p.paperWhite;
  if (outfit === 'baby_romper' || outfit === 'trad_coat' || outfit === 'craft_apron' || outfit === 'senior_cardigan') {
    torsoFill = p.ochreSoft;
  } else if (outfit === 'kid_hanbok') torsoFill = isFemale ? p.ochreSoft : p.sageSoft;
  else if (outfit === 'kid_casual') torsoFill = p.coralSoft;
  else if (outfit === 'teen_classic') torsoFill = p.inkSoft;
  else if (outfit === 'teen_blazer' || outfit === 'office_suit') torsoFill = p.slate;
  else if (outfit === 'tech_hoodie') torsoFill = p.sage;
  else if (outfit === 'trader_vest') torsoFill = p.slateSoft;

  const torsoStroke = outfit === 'bio_tunic' ? darkInk : ink;
  const torsoPath =
    ageStage === 'baby'
      ? 'M -11 -35 C -15 -26 -16 -12 -10 -7 L 10 -7 C 16 -12 15 -26 11 -35 Z'
      : usesSkirt && !bustOnly
        ? outfit === 'kid_hanbok' || outfit === 'trad_coat' || outfit === 'senior_cardigan'
          ? 'M -11 -36.5 C -13.5 -29 -15.5 -16 -16.5 -7.5 L 16.5 -7.5 C 15.5 -16 13.5 -29 11 -36.5 Z'
          : 'M -11 -36.5 C -13.5 -29 -14.8 -18 -16 -10 L 16 -10 C 14.8 -18 13.5 -29 11 -36.5 Z'
        : 'M -11.5 -36.5 C -14.5 -28 -15.5 -16 -13.5 -12 L 13.5 -12 C 15.5 -16 14.5 -28 11.5 -36.5 Z';

  nodes.push(
    el('path', {
      d: 'M -12 -34 C -18.5 -31 -19.5 -21 -15 -17.5 C -12.5 -16 -10.5 -19 -11 -23',
      fill: torsoFill,
      stroke: torsoStroke,
      strokeWidth: sw,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
    el('path', {
      d: 'M 12 -34 C 18.5 -31 19.5 -21 15 -17.5 C 12.5 -16 10.5 -19 11 -23',
      fill: torsoFill,
      stroke: torsoStroke,
      strokeWidth: sw,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
    el('path', {
      d: torsoPath,
      fill: torsoFill,
      stroke: torsoStroke,
      strokeWidth: sw,
      strokeLinejoin: 'round',
    }),
  );

  switch (outfit) {
    case 'baby_romper':
      nodes.push(
        el('path', { d: 'M -7.5 -35.5 Q 0 -27 7.5 -35.5', fill: p.paperWhite, stroke: darkInk, strokeWidth: 1.4 }),
        el('circle', { cx: 0, cy: -22, r: 1.5, fill: p.coral }),
      );
      break;
    case 'kid_hanbok':
    case 'trad_coat':
      if (isFemale && !bustOnly) {
        const chimaFill = outfit === 'kid_hanbok' ? p.coralSoft : p.sageSoft;
        nodes.push(
          el('path', {
            d: 'M -13.2 -23.5 L -16.5 -7.5 L 16.5 -7.5 L 13.2 -23.5 Z',
            fill: chimaFill,
            stroke: ink,
            strokeWidth: 1.6,
            strokeLinejoin: 'round',
          }),
        );
      }
      nodes.push(
        el('path', { d: 'M -6 -36.5 L 1.5 -26 L 6.5 -36.5', fill: 'none', stroke: p.paperWhite, strokeWidth: 2.4, strokeLinecap: 'round' }),
        el('path', { d: 'M -6 -36.5 L 1.5 -26 L 6.5 -36.5', fill: 'none', stroke: darkInk, strokeWidth: 1.35, strokeLinecap: 'round' }),
        el('path', { d: 'M 2.5 -25 C 6 -23 8 -19 7 -15', fill: 'none', stroke: p.coral, strokeWidth: 1.8, strokeLinecap: 'round' }),
      );
      break;
    case 'kid_casual':
      if (isFemale) {
        nodes.push(
          el('path', {
            d: 'M -8 -36 Q -4 -30.5 0 -33.2 Q 4 -30.5 8 -36 Z',
            fill: p.paperWhite,
            stroke: darkInk,
            strokeWidth: 1.25,
            strokeLinejoin: 'round',
          }),
          el('circle', { cx: 0, cy: -25.5, r: 1.35, fill: p.paperWhite }),
          el('circle', { cx: 0, cy: -19.5, r: 1.35, fill: p.paperWhite }),
        );
      } else {
        nodes.push(
          el('line', { x1: -12.5, y1: -26, x2: 12.5, y2: -26, stroke: p.paperWhite, strokeWidth: 2.2 }),
          el('line', { x1: -13.2, y1: -20, x2: 13.2, y2: -20, stroke: p.paperWhite, strokeWidth: 2.2 }),
          el('path', { d: 'M -6 -36.5 Q 0 -32 6 -36.5', fill: p.paperWhite, stroke: darkInk, strokeWidth: 1.3 }),
        );
      }
      break;
    case 'teen_classic':
      if (isFemale) {
        nodes.push(
          el('path', {
            d: 'M -9.2 -36.2 L -5.2 -26.8 L 0 -30 L 5.2 -26.8 L 9.2 -36.2 Z',
            fill: p.paperWhite,
            stroke: darkInk,
            strokeWidth: 1.25,
            strokeLinejoin: 'round',
          }),
          el('path', {
            d: 'M -3.8 -29.8 L 0 -27.8 L -3.8 -25.8 Z M 3.8 -29.8 L 0 -27.8 L 3.8 -25.8 Z',
            fill: p.coral,
            stroke: darkInk,
            strokeWidth: 0.9,
            strokeLinejoin: 'round',
          }),
          ...(!bustOnly
            ? [
                el('line', { x1: -13.5, y1: -19.5, x2: 13.5, y2: -19.5, stroke: p.paperWhite, strokeWidth: 1.1, strokeOpacity: 0.65 }),
                el('line', { x1: -6, y1: -19.5, x2: -7.5, y2: -10.5, stroke: p.paperWhite, strokeWidth: 0.95, strokeOpacity: 0.55 }),
                el('line', { x1: 6, y1: -19.5, x2: 7.5, y2: -10.5, stroke: p.paperWhite, strokeWidth: 0.95, strokeOpacity: 0.55 }),
              ]
            : []),
        );
      } else {
        nodes.push(
          el('line', { x1: 0, y1: -35, x2: 0, y2: -13, stroke: p.paperWhite, strokeWidth: 1.2 }),
          el('circle', { cx: 0, cy: -31, r: 1.1, fill: p.ochre }),
          el('circle', { cx: 0, cy: -25, r: 1.1, fill: p.ochre }),
          el('circle', { cx: 0, cy: -19, r: 1.1, fill: p.ochre }),
        );
      }
      break;
    case 'teen_blazer':
      if (isFemale) {
        nodes.push(
          el('path', { d: 'M -5.8 -36.5 L 0 -25 L 5.8 -36.5 Z', fill: p.paperWhite, stroke: darkInk, strokeWidth: 1.3, strokeLinejoin: 'round' }),
          el('path', {
            d: 'M -4.2 -30.5 L 0 -28.4 L -4.2 -26.3 Z M 4.2 -30.5 L 0 -28.4 L 4.2 -26.3 Z',
            fill: p.coral,
            stroke: darkInk,
            strokeWidth: 0.95,
            strokeLinejoin: 'round',
          }),
          el('circle', { cx: 0, cy: -28.4, r: 1.35, fill: p.coral, stroke: darkInk, strokeWidth: 0.85 }),
          ...(!bustOnly
            ? [
                el('path', {
                  d: 'M -13.6 -19.5 L -16 -10 L 16 -10 L 13.6 -19.5 Z',
                  fill: p.slateSoft,
                  stroke: ink,
                  strokeWidth: 1.5,
                  strokeLinejoin: 'round',
                }),
                el('line', { x1: -5.5, y1: -19, x2: -6.8, y2: -10.5, stroke: ink, strokeWidth: 1.0, strokeOpacity: 0.55 }),
                el('line', { x1: 5.5, y1: -19, x2: 6.8, y2: -10.5, stroke: ink, strokeWidth: 1.0, strokeOpacity: 0.55 }),
              ]
            : []),
        );
      } else {
        nodes.push(
          el('path', { d: 'M -5.5 -36.5 L 0 -24 L 5.5 -36.5 Z', fill: p.paperWhite, stroke: darkInk, strokeWidth: 1.3, strokeLinejoin: 'round' }),
          el('path', { d: 'M 0 -35 L -1.6 -26 L 0 -22.5 L 1.6 -26 Z', fill: p.coral, stroke: darkInk, strokeWidth: 1.0 }),
        );
      }
      break;
    case 'office_suit':
      if (isFemale) {
        nodes.push(
          el('path', {
            d: 'M -6.8 -36.5 Q 0 -26.5 6.8 -36.5 Z',
            fill: p.paperWhite,
            stroke: darkInk,
            strokeWidth: 1.3,
            strokeLinejoin: 'round',
          }),
          el('circle', { cx: 0, cy: -29.2, r: 1.65, fill: p.coral, stroke: darkInk, strokeWidth: 0.9 }),
          ...(!bustOnly
            ? [
                el('line', { x1: -13.5, y1: -19, x2: 13.5, y2: -19, stroke: ink, strokeWidth: 1.25 }),
                el('path', {
                  d: 'M -13.5 -19 L -15.6 -10 L 15.6 -10 L 13.5 -19 Z',
                  fill: p.slateSoft,
                  stroke: ink,
                  strokeWidth: 1.5,
                  strokeLinejoin: 'round',
                }),
              ]
            : []),
        );
      } else {
        nodes.push(
          el('path', { d: 'M -5.5 -36.5 L 0 -24 L 5.5 -36.5 Z', fill: p.paperWhite, stroke: darkInk, strokeWidth: 1.3, strokeLinejoin: 'round' }),
          el('path', { d: 'M 0 -35 L -1.6 -26 L 0 -22.5 L 1.6 -26 Z', fill: p.coral, stroke: darkInk, strokeWidth: 1.0 }),
        );
      }
      break;
    case 'tech_hoodie':
      nodes.push(
        el('path', { d: 'M -7 -36 C -4 -31 4 -31 7 -36', fill: 'none', stroke: p.paperWhite, strokeWidth: 1.6, strokeLinecap: 'round' }),
        el('line', { x1: -2.8, y1: -32.5, x2: -2.8, y2: -26.5, stroke: p.paperWhite, strokeWidth: 1.3, strokeLinecap: 'round' }),
        el('line', { x1: 2.8, y1: -32.5, x2: 2.8, y2: -26.5, stroke: p.paperWhite, strokeWidth: 1.3, strokeLinecap: 'round' }),
        el('rect', { x: 4.5, y: -25, width: 5, height: 6.5, rx: 1, fill: p.paperWhite, stroke: darkInk, strokeWidth: 1.1 }),
      );
      break;
    case 'trader_vest':
      nodes.push(
        el('path', { d: 'M -6 -36.5 L 0 -27.5 L 6 -36.5', fill: p.paperWhite, stroke: darkInk, strokeWidth: 1.35, strokeLinejoin: 'round' }),
        el('polyline', { points: '-6,-21 -2,-23 1,-20 6,-24', fill: 'none', stroke: p.coral, strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      );
      break;
    case 'craft_apron':
      nodes.push(
        el('rect', { x: -7.5, y: -29, width: 15, height: 16, rx: 2, fill: p.sageSoft, stroke: ink, strokeWidth: 1.35 }),
        el('line', { x1: -6, y1: -35.5, x2: -6, y2: -29, stroke: ink, strokeWidth: 1.3 }),
        el('line', { x1: 6, y1: -35.5, x2: 6, y2: -29, stroke: ink, strokeWidth: 1.3 }),
        el('line', { x1: -4, y1: -21, x2: 4, y2: -21, stroke: ink, strokeWidth: 1.1 }),
      );
      break;
    case 'senior_cardigan':
      if (isFemale) {
        nodes.push(
          el('path', { d: 'M -6.8 -36 Q 0 -28.5 6.8 -36', fill: p.coralSoft, stroke: darkInk, strokeWidth: 1.25, strokeLinejoin: 'round' }),
          el('circle', { cx: 0, cy: -24.5, r: 1.15, fill: p.paperWhite, stroke: darkInk, strokeWidth: 0.7 }),
          el('circle', { cx: 0, cy: -19.5, r: 1.15, fill: p.paperWhite, stroke: darkInk, strokeWidth: 0.7 }),
          ...(!bustOnly
            ? [
                el('path', {
                  d: 'M -14.2 -17.5 L -16.5 -7.5 L 16.5 -7.5 L 14.2 -17.5 Z',
                  fill: p.sageSoft,
                  stroke: ink,
                  strokeWidth: 1.5,
                  strokeLinejoin: 'round',
                }),
              ]
            : []),
        );
      } else {
        nodes.push(
          el('path', { d: 'M -5 -36.5 L 0 -25 L 5 -36.5 Z', fill: p.paperWhite, stroke: darkInk, strokeWidth: 1.3 }),
          el('line', { x1: 0, y1: -25, x2: 0, y2: -12.5, stroke: ink, strokeWidth: 1.3 }),
          el('circle', { cx: 2.6, cy: -21, r: 1.1, fill: p.ochre }),
          el('circle', { cx: 2.6, cy: -16, r: 1.1, fill: p.ochre }),
        );
      }
      break;
    case 'bio_tunic':
      nodes.push(
        el('path', { d: 'M -7 -36.5 L 0 -30 L 7 -36.5', fill: 'none', stroke: p.sage, strokeWidth: 2.0, strokeLinecap: 'round' }),
        el('line', { x1: 0, y1: -30, x2: 0, y2: -13, stroke: p.sage, strokeWidth: 1.5 }),
        el('circle', { cx: 5.5, cy: -24, r: 2.2, fill: bioAugmentLevel >= 2 ? p.coral : p.sage, fillOpacity: 0.75 }),
      );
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
}

export function buildCharacterNodes(
  opts: CharacterBuildOptions,
  p: DioramaPalette,
): SvgNode {
  const isUniformBaby = opts.ageStage === 'baby';
  const effectiveHair: AvatarHairId = isUniformBaby ? 'short' : opts.avatar.hair;
  const effectiveFace: AvatarFaceDetailId = isUniformBaby ? 'none' : opts.avatar.faceDetail;
  const effectiveOutfit: DioramaOutfitKind = isUniformBaby ? 'baby_romper' : opts.outfit;
  const scale = getCharacterScale(opts.ageStage) * (opts.scaleMultiplier ?? 1);
  const hairFill = getHairColor(opts.age, opts.ageStage, p);
  const children: SvgNode[] = [];

  if (opts.includeGroundShadow && !opts.bustOnly) {
    children.push(el('ellipse', { cx: 0, cy: 0.5, rx: 15, ry: 4, fill: p.ink, fillOpacity: 0.11 }));
  }

  if (opts.ageStage === 'bio_longevity') {
    children.push(
      el('circle', { cx: 0, cy: -56, r: 29, fill: 'none', stroke: p.sage, strokeWidth: 1.25, strokeDasharray: '4 4', strokeOpacity: 0.75 }),
    );
    if (opts.bioAugmentLevel >= 1) {
      children.push(el('circle', { cx: -24, cy: -72, r: 2.6, fill: p.coral, fillOpacity: 0.85 }));
    }
    if (opts.bioAugmentLevel >= 2) {
      children.push(el('circle', { cx: 26, cy: -66, r: 2.3, fill: p.sage, fillOpacity: 0.9 }));
    }
    if (opts.bioAugmentLevel >= 3) {
      children.push(
        el('circle', { cx: 0, cy: -56, r: 34, fill: 'none', stroke: p.coral, strokeWidth: 1.0, strokeDasharray: '2 6', strokeOpacity: 0.55 }),
      );
    }
  }

  const hairStroke = isLightHairStage(opts.age, opts.ageStage) ? p.faceInk : p.ink;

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
    ),
  );
  children.push(
    el('circle', { cx: -19.2, cy: -54.5, r: 3.3, fill: p.skin, stroke: p.faceInk, strokeWidth: 1.6 }),
    el('circle', { cx: 19.2, cy: -54.5, r: 3.3, fill: p.skin, stroke: p.faceInk, strokeWidth: 1.6 }),
    el('ellipse', { cx: 0, cy: -55.5, rx: 19.8, ry: 18.2, fill: p.skin, stroke: p.faceInk, strokeWidth: 1.8 }),
  );
  if (isUniformBaby) {
    // Single adorable uniform baby tuft & soft infant fringe
    children.push(
      el('path', {
        d: 'M -15.5 -65 C -12 -74 12 -74 15.5 -65 C 10 -69 4 -70 0 -68 C -4 -70 -10 -69 -15.5 -65 Z',
        fill: hairFill,
        stroke: hairStroke,
        strokeWidth: 1.5,
        strokeLinejoin: 'round',
      }),
      el('path', {
        d: 'M -1 -72.8 C -5.2 -80.5 4.8 -82.5 3.2 -73.2',
        fill: 'none',
        stroke: hairStroke,
        strokeWidth: 1.75,
        strokeLinecap: 'round',
      }),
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
      hairStroke,
      p,
      opts.fatigue ?? 'none',
    ),
  );

  if (!opts.bustOnly && opts.ageStage === 'senior' && opts.age >= 76) {
    children.push(
      el('path', { d: 'M 20 -20 C 20 -25 25 -25 25 -20 L 25 -1', fill: 'none', stroke: p.ochre, strokeWidth: 2.1, strokeLinecap: 'round' }),
    );
  }

  const transform =
    scale === 1
      ? `translate(${opts.x}, ${opts.y})`
      : `translate(${opts.x}, ${opts.y}) scale(${scale.toFixed(3)})`;
  const wrappedChildren = opts.isProtagonist
    ? [el('g', { 'data-il-diorama-bob': 'true' }, children)]
    : children;

  return el('g', { transform }, wrappedChildren);
}
