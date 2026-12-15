import { UNIFORM_BABY_FACE, UNIFORM_BABY_HAIR } from './appearance-evolution.js';
import { hashBirthUint as hashUint } from './birth-backdrop.js';
import type {
  AvatarCustomization,
  AvatarFaceDetailId,
  AvatarGenderId,
  AvatarHairId,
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

export const AVATAR_HAIR_OPTIONS: readonly AvatarOptionMeta<AvatarHairId>[] = [
  { id: 'short', label: '짧은 머리' },
  { id: 'dandy', label: '댄디컷' },
  { id: 'parted', label: '가르마' },
  { id: 'comma', label: '쉼표머리' },
  { id: 'pomade', label: '포마드' },
  { id: 'two_block', label: '투블럭' },
  { id: 'curly', label: '웨이브' },
  { id: 'wolf', label: '울프컷' },
  { id: 'buzz', label: '스포츠컷' },
  { id: 'bob', label: '단발' },
  { id: 'long', label: '긴 생머리' },
  { id: 'wavy_long', label: '긴 웨이브' },
  { id: 'ponytail', label: '포니테일' },
  { id: 'half_up', label: '반묶음' },
  { id: 'bun', label: '올림머리' },
  { id: 'twin_tails', label: '양갈래' },
  { id: 'braid', label: '땋은 머리' },
  { id: 'pixie', label: '숏컷' },
] as const;

export const MALE_PREFERRED_HAIR_IDS: readonly AvatarHairId[] = [
  'short',
  'dandy',
  'parted',
  'comma',
  'pomade',
  'two_block',
  'curly',
  'wolf',
  'buzz',
] as const;

export const FEMALE_PREFERRED_HAIR_IDS: readonly AvatarHairId[] = [
  'bob',
  'long',
  'wavy_long',
  'curly',
  'ponytail',
  'half_up',
  'bun',
  'twin_tails',
  'braid',
  'pixie',
] as const;

export const AVATAR_FACE_DETAIL_OPTIONS: readonly AvatarOptionMeta<AvatarFaceDetailId>[] = [
  { id: 'none', label: '기본' },
  { id: 'blush', label: '볼터치' },
  { id: 'eyelashes', label: '긴 속눈썹' },
  { id: 'pearl_earrings', label: '진주 귀걸이' },
  { id: 'hoop_earrings', label: '링 귀걸이' },
  { id: 'hairpin', label: '머리핀' },
  { id: 'glasses', label: '둥근 안경' },
  { id: 'horn_glasses', label: '뿔테 안경' },
  { id: 'half_rim', label: '반무테 안경' },
  { id: 'sunglasses', label: '선글라스' },
  { id: 'thick_brows', label: '짙은 눈썹' },
  { id: 'stubble', label: '수염자국' },
  { id: 'mustache', label: '콧수염' },
  { id: 'beard', label: '턱수염' },
  { id: 'freckles', label: '주근깨' },
  { id: 'mole', label: '눈물점' },
  { id: 'bandaid', label: '반창고' },
] as const;

export const MALE_FACE_DETAIL_IDS: readonly AvatarFaceDetailId[] = [
  'none',
  'glasses',
  'horn_glasses',
  'half_rim',
  'sunglasses',
  'thick_brows',
  'stubble',
  'mustache',
  'beard',
  'freckles',
  'bandaid',
] as const;

export const FEMALE_FACE_DETAIL_IDS: readonly AvatarFaceDetailId[] = [
  'none',
  'blush',
  'eyelashes',
  'pearl_earrings',
  'hoop_earrings',
  'hairpin',
  'mole',
  'freckles',
  'glasses',
  'horn_glasses',
  'sunglasses',
] as const;

const HAIR_META_BY_ID: Readonly<Record<AvatarHairId, AvatarOptionMeta<AvatarHairId>>> =
  /*#__PURE__*/ (() =>
    Object.fromEntries(AVATAR_HAIR_OPTIONS.map((o) => [o.id, o])) as Record<
      AvatarHairId,
      AvatarOptionMeta<AvatarHairId>
    >)();

const FACE_META_BY_ID: Readonly<Record<AvatarFaceDetailId, AvatarOptionMeta<AvatarFaceDetailId>>> =
  /*#__PURE__*/ (() =>
    Object.fromEntries(AVATAR_FACE_DETAIL_OPTIONS.map((o) => [o.id, o])) as Record<
      AvatarFaceDetailId,
      AvatarOptionMeta<AvatarFaceDetailId>
    >)();

export const MALE_HAIR_OPTIONS: readonly AvatarOptionMeta<AvatarHairId>[] = /*#__PURE__*/ (() =>
  MALE_PREFERRED_HAIR_IDS.map((id) => HAIR_META_BY_ID[id]))();

export const FEMALE_HAIR_OPTIONS: readonly AvatarOptionMeta<AvatarHairId>[] = /*#__PURE__*/ (() =>
  FEMALE_PREFERRED_HAIR_IDS.map((id) => HAIR_META_BY_ID[id]))();

export const MALE_FACE_DETAIL_OPTIONS: readonly AvatarOptionMeta<AvatarFaceDetailId>[] =
  /*#__PURE__*/ (() => MALE_FACE_DETAIL_IDS.map((id) => FACE_META_BY_ID[id]))();

export const FEMALE_FACE_DETAIL_OPTIONS: readonly AvatarOptionMeta<AvatarFaceDetailId>[] =
  /*#__PURE__*/ (() => FEMALE_FACE_DETAIL_IDS.map((id) => FACE_META_BY_ID[id]))();

export const AVATAR_HAIR_IDS: readonly AvatarHairId[] =
  'short dandy parted comma pomade two_block curly wolf buzz bob long wavy_long ponytail half_up bun twin_tails braid pixie'.split(
    ' ',
  ) as AvatarHairId[];
export const AVATAR_FACE_DETAIL_IDS: readonly AvatarFaceDetailId[] =
  'none blush eyelashes pearl_earrings hoop_earrings hairpin glasses horn_glasses half_rim sunglasses thick_brows stubble mustache beard freckles mole bandaid'.split(
    ' ',
  ) as AvatarFaceDetailId[];

export const DEFAULT_AVATAR_CUSTOMIZATION: Readonly<AvatarCustomization> = {
  gender: 'male',
  hair: UNIFORM_BABY_HAIR,
  faceDetail: UNIFORM_BABY_FACE,
};

const GENDER_SET = new Set<string>(AVATAR_GENDER_IDS);
const HAIR_SET = new Set<string>(AVATAR_HAIR_IDS);
const FACE_SET = new Set<string>(AVATAR_FACE_DETAIL_IDS);
const MALE_HAIR_SET = new Set<AvatarHairId>(MALE_PREFERRED_HAIR_IDS);
const FEMALE_HAIR_SET = new Set<AvatarHairId>(FEMALE_PREFERRED_HAIR_IDS);
const MALE_FACE_SET = new Set<AvatarFaceDetailId>(MALE_FACE_DETAIL_IDS);
const FEMALE_FACE_SET = new Set<AvatarFaceDetailId>(FEMALE_FACE_DETAIL_IDS);

export function getHairOptionsForGender(
  gender: AvatarGenderId,
): readonly AvatarOptionMeta<AvatarHairId>[] {
  return gender === 'male' ? MALE_HAIR_OPTIONS : FEMALE_HAIR_OPTIONS;
}

export function getFaceDetailOptionsForGender(
  gender: AvatarGenderId,
): readonly AvatarOptionMeta<AvatarFaceDetailId>[] {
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

export function inferGenderFromHair(hair: AvatarHairId): AvatarGenderId {
  return MALE_HAIR_SET.has(hair) && !FEMALE_HAIR_SET.has(hair) ? 'male' : 'female';
}

export function getOppositeGender(gender: AvatarGenderId): AvatarGenderId {
  return gender === 'male' ? 'female' : 'male';
}

export function recommendHairForGender(
  currentHair: AvatarHairId,
  nextGender: AvatarGenderId,
): AvatarHairId {
  if (nextGender === 'male') {
    return MALE_HAIR_SET.has(currentHair) ? currentHair : 'short';
  }
  return FEMALE_HAIR_SET.has(currentHair) ? currentHair : 'bob';
}

export function recommendFaceDetailForGender(
  currentFaceDetail: AvatarFaceDetailId,
  nextGender: AvatarGenderId,
): AvatarFaceDetailId {
  if (nextGender === 'male') {
    return MALE_FACE_SET.has(currentFaceDetail) ? currentFaceDetail : 'none';
  }
  return FEMALE_FACE_SET.has(currentFaceDetail) ? currentFaceDetail : 'none';
}

export function sanitizeAvatarCustomization(
  input?: Partial<AvatarCustomization> | null,
  fallback: AvatarCustomization = DEFAULT_AVATAR_CUSTOMIZATION,
): AvatarCustomization {
  const hasExplicitHair = isAvatarHairId(input?.hair);
  const hair: AvatarHairId = hasExplicitHair ? input!.hair! : fallback.hair;
  const gender: AvatarGenderId = isAvatarGenderId(input?.gender)
    ? input.gender
    : hasExplicitHair
      ? inferGenderFromHair(hair)
      : isAvatarGenderId(fallback.gender)
        ? fallback.gender
        : inferGenderFromHair(hair);
  const faceDetail: AvatarFaceDetailId = isAvatarFaceDetailId(input?.faceDetail)
    ? input.faceDetail
    : fallback.faceDetail;
  return { gender, hair, faceDetail };
}

export function hashStringSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 0x9e3779b9;
}

/**
 * Deterministic avatar derived from seed/string hash without touching the main PRNG sequence.
 */
export function deriveSeedAvatar(seedInput: number | string): AvatarCustomization {
  const numSeed = typeof seedInput === 'number' ? seedInput >>> 0 : hashStringSeed(seedInput);
  const gender: AvatarGenderId = hashUint(numSeed, 0x31d9) % 2 === 0 ? 'male' : 'female';
  const hairPool = gender === 'male' ? MALE_PREFERRED_HAIR_IDS : FEMALE_PREFERRED_HAIR_IDS;
  const facePool = gender === 'male' ? MALE_FACE_DETAIL_IDS : FEMALE_FACE_DETAIL_IDS;
  const hair = hairPool[hashUint(numSeed, 0x4a7d) % hairPool.length]!;
  const faceDetail = facePool[hashUint(numSeed, 0x9c23) % facePool.length]!;
  return { gender, hair, faceDetail };
}

export function derivePartnerHair(
  seed: number,
  playerHair: AvatarHairId,
  partnerGender: AvatarGenderId = 'female',
): AvatarHairId {
  const pool = partnerGender === 'male' ? MALE_PREFERRED_HAIR_IDS : FEMALE_PREFERRED_HAIR_IDS;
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
  const withoutControls = Array.from(raw)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join('');
  const stripped = withoutControls
    .replace(/[<>&"'`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped) return '';
  return Array.from(stripped).slice(0, MAX_CUSTOM_NAME_LENGTH).join('');
}
