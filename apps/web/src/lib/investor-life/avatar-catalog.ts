import { hashBirthUint as hashUint } from './birth-backdrop.js';
import type {
  AvatarCustomization,
  AvatarEyeStyleId,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
  AvatarHairToneId,
} from './types.js';

export interface AvatarOptionMeta<T extends string> {
  id: T;
  label: string;
}

export const AVATAR_GENDER_OPTIONS: readonly AvatarOptionMeta<AvatarGenderId>[] = [
  { id: 'male', label: '남성' },
  { id: 'female', label: '여성' },
] as const;

export const AVATAR_GENDER_IDS: readonly AvatarGenderId[] = ['male', 'female'] as const;

// Compact single-source catalog: "id:label:m|f|b" avoids duplicating 47 IDs across 6 arrays
const parseCatalog = <T extends string>(spec: string) => {
  const all: AvatarOptionMeta<T>[] = [];
  const mIds: T[] = [];
  const fIds: T[] = [];
  const mOpts: AvatarOptionMeta<T>[] = [];
  const fOpts: AvatarOptionMeta<T>[] = [];
  for (const row of spec.split('|')) {
    const [id, label, g] = row.split(':') as [T, string, 'm' | 'f' | 'b'];
    const meta: AvatarOptionMeta<T> = { id, label };
    all.push(meta);
    if (g !== 'f') {
      mIds.push(id);
      mOpts.push(meta);
    }
    if (g !== 'm') {
      fIds.push(id);
      fOpts.push(meta);
    }
  }
  return { all, ids: all.map((o) => o.id), mIds, fIds, mOpts, fOpts };
};

const HAIR_CAT = /*#__PURE__*/ parseCatalog<AvatarHairId>(
  'short:짧은 머리:m|dandy:댄디컷:m|parted:가르마:m|comma:쉼표머리:m|pomade:포마드:m|two_block:투블럭:m|curly:웨이브:b|wolf:울프컷:m|buzz:스포츠컷:m|slick_back:올백:m|ivy_league:아이비리그:m|mullet:세미 울프:m|bob:단발:f|long:긴 생머리:f|wavy_long:긴 웨이브:f|ponytail:포니테일:f|half_up:반묶음:f|bun:올림머리:f|twin_tails:양갈래:f|braid:땋은 머리:f|pixie:숏컷:f|layered_c:C컬 레이어드:f|hime_cut:히메컷:f|low_chignon:쪽머리:f',
);

const FACE_CAT = /*#__PURE__*/ parseCatalog<AvatarFaceDetailId>(
  'none:기본:b|blush:볼터치:f|eyelashes:긴 속눈썹:f|pearl_earrings:진주 귀걸이:f|hoop_earrings:링 귀걸이:f|drop_earrings:드롭 귀걸이:f|lip_tint:코랄 립:f|hairpin:머리핀:f|hairband:머리띠:f|glasses:둥근 안경:b|horn_glasses:뿔테 안경:b|half_rim:반무테 안경:m|sunglasses:선글라스:b|thick_brows:짙은 눈썹:m|stubble:수염자국:m|mustache:콧수염:m|beard:턱수염:m|goatee:염소수염:m|brow_scar:눈썹 흉터:m|ear_stud:이어 스터드:m|freckles:주근깨:b|mole:눈물점:f|bandaid:반창고:m',
);

export const AVATAR_HAIR_OPTIONS = HAIR_CAT.all;
export const AVATAR_HAIR_IDS = HAIR_CAT.ids;
export const MALE_PREFERRED_HAIR_IDS = HAIR_CAT.mIds;
export const FEMALE_PREFERRED_HAIR_IDS = HAIR_CAT.fIds;
export const MALE_HAIR_OPTIONS = HAIR_CAT.mOpts;
export const FEMALE_HAIR_OPTIONS = HAIR_CAT.fOpts;

export const AVATAR_FACE_DETAIL_OPTIONS = FACE_CAT.all;
export const AVATAR_FACE_DETAIL_IDS = FACE_CAT.ids;
export const MALE_FACE_DETAIL_IDS = FACE_CAT.mIds;
export const FEMALE_FACE_DETAIL_IDS = FACE_CAT.fIds;
export const MALE_FACE_DETAIL_OPTIONS = FACE_CAT.mOpts;
export const FEMALE_FACE_DETAIL_OPTIONS = FACE_CAT.fOpts;

export const AVATAR_HAIR_TONE_IDS: readonly AvatarHairToneId[] = ['jet', 'espresso', 'chestnut', 'ash'] as const;
export const AVATAR_EYE_STYLE_IDS: readonly AvatarEyeStyleId[] = ['gentle', 'sharp', 'cheerful', 'calm'] as const;

export const UNIFORM_BABY_HAIR: AvatarHairId = 'short';
export const UNIFORM_BABY_FACE: AvatarFaceDetailId = 'none';

export const DEFAULT_AVATAR_CUSTOMIZATION: Readonly<AvatarCustomization> = {
  gender: 'male',
  hair: UNIFORM_BABY_HAIR,
  faceDetail: UNIFORM_BABY_FACE,
};

const GENDER_SET = new Set<string>(AVATAR_GENDER_IDS);
const HAIR_SET = new Set<string>(AVATAR_HAIR_IDS);
const FACE_SET = new Set<string>(AVATAR_FACE_DETAIL_IDS);
const HAIR_TONE_SET = new Set<string>(AVATAR_HAIR_TONE_IDS);
const EYE_STYLE_SET = new Set<string>(AVATAR_EYE_STYLE_IDS);
const MALE_HAIR_SET = new Set<AvatarHairId>(MALE_PREFERRED_HAIR_IDS);
const FEMALE_HAIR_SET = new Set<AvatarHairId>(FEMALE_PREFERRED_HAIR_IDS);
const MALE_FACE_SET = new Set<AvatarFaceDetailId>(MALE_FACE_DETAIL_IDS);
const FEMALE_FACE_SET = new Set<AvatarFaceDetailId>(FEMALE_FACE_DETAIL_IDS);

export function getHairOptionsForGender(gender: AvatarGenderId): readonly AvatarOptionMeta<AvatarHairId>[] {
  return gender === 'male' ? MALE_HAIR_OPTIONS : FEMALE_HAIR_OPTIONS;
}

export function getFaceDetailOptionsForGender(gender: AvatarGenderId): readonly AvatarOptionMeta<AvatarFaceDetailId>[] {
  return gender === 'male' ? MALE_FACE_DETAIL_OPTIONS : FEMALE_FACE_DETAIL_OPTIONS;
}

export function isAvatarGenderId(value: unknown): value is AvatarGenderId {
  return typeof value === 'string' && GENDER_SET.has(value);
}

export function isAvatarHairId(value: unknown): value is AvatarHairId {
  return typeof value === 'string' && HAIR_SET.has(value);
}

export function isAvatarFaceDetailId(value: unknown): value is AvatarFaceDetailId {
  return typeof value === 'string' && FACE_SET.has(value);
}

export function isAvatarHairToneId(value: unknown): value is AvatarHairToneId {
  return typeof value === 'string' && HAIR_TONE_SET.has(value);
}

export function isAvatarEyeStyleId(value: unknown): value is AvatarEyeStyleId {
  return typeof value === 'string' && EYE_STYLE_SET.has(value);
}

export function inferGenderFromHair(hair: AvatarHairId): AvatarGenderId {
  return MALE_HAIR_SET.has(hair) && !FEMALE_HAIR_SET.has(hair) ? 'male' : 'female';
}

export function getOppositeGender(gender: AvatarGenderId): AvatarGenderId {
  return gender === 'male' ? 'female' : 'male';
}

export function recommendHairForGender(currentHair: AvatarHairId, nextGender: AvatarGenderId): AvatarHairId {
  return nextGender === 'male'
    ? MALE_HAIR_SET.has(currentHair) ? currentHair : 'short'
    : FEMALE_HAIR_SET.has(currentHair) ? currentHair : 'bob';
}

export function recommendFaceDetailForGender(
  currentFaceDetail: AvatarFaceDetailId,
  nextGender: AvatarGenderId,
): AvatarFaceDetailId {
  return (nextGender === 'male' ? MALE_FACE_SET : FEMALE_FACE_SET).has(currentFaceDetail)
    ? currentFaceDetail
    : 'none';
}

export function sanitizeAvatarCustomization(
  input?: Partial<AvatarCustomization> | null,
  fallback: AvatarCustomization = DEFAULT_AVATAR_CUSTOMIZATION,
): AvatarCustomization {
  const safeFallback = fallback ?? DEFAULT_AVATAR_CUSTOMIZATION;
  const fallbackHair: AvatarHairId = isAvatarHairId(safeFallback.hair)
    ? safeFallback.hair
    : DEFAULT_AVATAR_CUSTOMIZATION.hair;
  const fallbackFace: AvatarFaceDetailId = isAvatarFaceDetailId(safeFallback.faceDetail)
    ? safeFallback.faceDetail
    : DEFAULT_AVATAR_CUSTOMIZATION.faceDetail;
  const hasExplicitHair = isAvatarHairId(input?.hair);
  const hair: AvatarHairId = hasExplicitHair ? input!.hair! : fallbackHair;
  const gender: AvatarGenderId = isAvatarGenderId(input?.gender)
    ? input.gender
    : hasExplicitHair
      ? inferGenderFromHair(hair)
      : isAvatarGenderId(safeFallback.gender)
        ? safeFallback.gender
        : inferGenderFromHair(hair);
  const faceDetail: AvatarFaceDetailId = isAvatarFaceDetailId(input?.faceDetail)
    ? input.faceDetail
    : fallbackFace;
  const hairTone = isAvatarHairToneId(input?.hairTone)
    ? input.hairTone
    : isAvatarHairToneId(safeFallback.hairTone)
      ? safeFallback.hairTone
      : undefined;
  const eyeStyle = isAvatarEyeStyleId(input?.eyeStyle)
    ? input.eyeStyle
    : isAvatarEyeStyleId(safeFallback.eyeStyle)
      ? safeFallback.eyeStyle
      : undefined;
  return {
    gender,
    hair,
    faceDetail,
    ...(hairTone ? { hairTone } : {}),
    ...(eyeStyle ? { eyeStyle } : {}),
  };
}

export function hashStringSeed(input: string): number {
  if (typeof input !== 'string') return 0x9e3779b9;
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 0x9e3779b9;
}

export function deriveSeedAvatar(seedInput: number | string): AvatarCustomization {
  const numSeed = typeof seedInput === 'number' ? seedInput >>> 0 : hashStringSeed(seedInput);
  const gender: AvatarGenderId = hashUint(numSeed, 0x31d9) % 2 === 0 ? 'male' : 'female';
  const hairPool = gender === 'male' ? MALE_PREFERRED_HAIR_IDS : FEMALE_PREFERRED_HAIR_IDS;
  const facePool = gender === 'male' ? MALE_FACE_DETAIL_IDS : FEMALE_FACE_DETAIL_IDS;
  return {
    gender,
    hair: hairPool[hashUint(numSeed, 0x4a7d) % hairPool.length]!,
    faceDetail: facePool[hashUint(numSeed, 0x9c23) % facePool.length]!,
  };
}

const CLASSIC_PARTNER_M: readonly AvatarHairId[] = ['parted', 'slick_back', 'dandy', 'short', 'pomade'];
const CLASSIC_PARTNER_F: readonly AvatarHairId[] = ['low_chignon', 'braid', 'bob', 'bun', 'half_up'];

export function derivePartnerHair(
  seed: number,
  playerHair: AvatarHairId,
  partnerGender: AvatarGenderId = 'female',
  year?: number,
): AvatarHairId {
  const pool =
    year !== undefined && year <= 1974
      ? partnerGender === 'male'
        ? CLASSIC_PARTNER_M
        : CLASSIC_PARTNER_F
      : partnerGender === 'male'
        ? MALE_PREFERRED_HAIR_IDS
        : FEMALE_PREFERRED_HAIR_IDS;
  const start = hashUint(seed, 0x2f61) % pool.length;
  for (let i = 0; i < pool.length; i += 1) {
    const candidate = pool[(start + i) % pool.length]!;
    if (candidate !== playerHair) return candidate;
  }
  return pool[0]!;
}

export const MAX_CUSTOM_NAME_LENGTH = 10;

export function sanitizeCustomCharacterName(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  const stripped = Array.from(raw)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return (
        code >= 0x20 &&
        code !== 0x7f &&
        (code < 0x80 || code > 0x9f) &&
        !(ch.length === 1 && code >= 0xd800 && code <= 0xdfff)
      );
    })
    .join('')
    .replace(/[<>&"'`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped ? Array.from(stripped).slice(0, MAX_CUSTOM_NAME_LENGTH).join('') : '';
}
