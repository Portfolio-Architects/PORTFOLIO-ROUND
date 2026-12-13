import { describe, expect, it, vi } from 'vitest';
import {
  buildArchiveRecordFromState,
  migrateLegacyCodexV1,
  readLifeArchive,
} from '../src/lib/investor-life/archive-storage.js';
import {
  AGE_STAGE_LABELS,
  ALBUM_SLOT_LABELS,
  ALBUM_SLOT_ORDER,
  AVATAR_FACE_DETAIL_IDS,
  AVATAR_FACE_DETAIL_OPTIONS,
  AVATAR_GENDER_IDS,
  AVATAR_GENDER_OPTIONS,
  AVATAR_HAIR_IDS,
  AVATAR_HAIR_OPTIONS,
  COUNTRY_CAPITAL_PROFILES,
  COUNTRY_IDS,
  DEFAULT_AVATAR_CUSTOMIZATION,
  DEFAULT_COUNTRY_ID,
  deriveAgeStage,
  deriveDioramaSceneFromSnapshot,
  deriveDioramaSceneFromState,
  deriveEraWindow,
  deriveEvolvedAppearance,
  deriveOutfitKind,
  derivePortraitSpec,
  deriveRoomTier,
  deriveSeedAvatar,
  FEMALE_FACE_DETAIL_IDS,
  FEMALE_FACE_DETAIL_OPTIONS,
  FEMALE_HAIR_OPTIONS,
  FEMALE_PREFERRED_HAIR_IDS,
  getAlbumSlotDisplayLabel,
  getFaceDetailOptionsForGender,
  getHairOptionsForGender,
  inferGenderFromHair,
  isCountryId,
  MALE_FACE_DETAIL_IDS,
  MALE_FACE_DETAIL_OPTIONS,
  MALE_HAIR_OPTIONS,
  MALE_PREFERRED_HAIR_IDS,
  MAX_CUSTOM_NAME_LENGTH,
  recommendFaceDetailForGender,
  recommendHairForGender,
  resolveCountryId,
  resolveEffectiveAvatar,
  resolveEpilogueAlbumSnapshots,
  sanitizeAvatarCustomization,
  sanitizeCustomCharacterName,
  selectShareCardAlbumSnapshots,
  syncEvolvedAppearanceOnTransition,
} from '../src/lib/investor-life/avatar-diorama.js';
import { deriveCharacterName, generateBirthProfile } from '../src/lib/investor-life/birth.js';
import { resolveCountryRoomTheme } from '../src/lib/investor-life/diorama-country-themes.js';
import {
  buildDioramaSvgTree,
  buildMakerStageSvgTree,
  buildPortraitSvgTree,
  DIORAMA_CSS_PALETTE,
  DIORAMA_LIGHT_PALETTE,
  DIORAMA_VIEWBOX,
  MAKER_STAGE_VIEWBOX,
  PORTRAIT_VIEWBOX,
  serializeSvgTreeToString,
} from '../src/lib/investor-life/diorama-svg-builder.js';
import {
  buildAssetStanceWallNodes,
  buildFamilyWallNodes,
} from '../src/lib/investor-life/diorama-room-props-svg.js';
import {
  advanceLifeYears,
  buildLifeStateFromProfile,
  getVisibleChoices,
  performHubAction,
  resolveYearlyChoice,
  startPlayingLife,
} from '../src/lib/investor-life/engine.js';
import { renderInvestorLifeCardPngDataUrl } from '../src/lib/investor-life/share-card-canvas.js';
import { deriveLifeCast } from '../src/lib/investor-life/story-immersion.js';
import { buildInvestorLifeChallengeUrl } from '../src/lib/share/share-codec.js';
import { parseInvestorLifeChallenge } from '../src/lib/share/share-og.js';

describe('Phase 1 living stage, 7-stage automatic evolution, 4-axis room SVG & multi-country seam', () => {
  it('exposes gender-separated hair/face pools, clean Korean editorial labels, uniform baby preview & safe sanitization', () => {
    expect(AVATAR_GENDER_OPTIONS).toHaveLength(2);
    expect(AVATAR_HAIR_OPTIONS).toHaveLength(18);
    expect(AVATAR_FACE_DETAIL_OPTIONS).toHaveLength(17);
    expect(MALE_HAIR_OPTIONS).toHaveLength(9);
    expect(FEMALE_HAIR_OPTIONS).toHaveLength(10);
    expect(MALE_FACE_DETAIL_OPTIONS).toHaveLength(11);
    expect(FEMALE_FACE_DETAIL_OPTIONS).toHaveLength(11);
    expect(getHairOptionsForGender('male')).toEqual(MALE_HAIR_OPTIONS);
    expect(getHairOptionsForGender('female')).toEqual(FEMALE_HAIR_OPTIONS);
    expect(getFaceDetailOptionsForGender('male')).toEqual(MALE_FACE_DETAIL_OPTIONS);
    expect(getFaceDetailOptionsForGender('female')).toEqual(FEMALE_FACE_DETAIL_OPTIONS);
    expect(ALBUM_SLOT_ORDER).toEqual([
      'baby',
      'child',
      'teen',
      'young_adult',
      'midlife',
      'older_adult',
      'senior',
    ]);

    expect(MALE_PREFERRED_HAIR_IDS).toContain('pomade');
    expect(MALE_PREFERRED_HAIR_IDS).not.toContain('bun');
    expect(FEMALE_PREFERRED_HAIR_IDS).toContain('bun');
    expect(FEMALE_PREFERRED_HAIR_IDS).not.toContain('pomade');
    expect(MALE_FACE_DETAIL_IDS).toContain('beard');
    expect(MALE_FACE_DETAIL_IDS).not.toContain('pearl_earrings');
    expect(FEMALE_FACE_DETAIL_IDS).toContain('pearl_earrings');
    expect(FEMALE_FACE_DETAIL_IDS).not.toContain('beard');

    for (const opt of [
      ...AVATAR_GENDER_OPTIONS,
      ...AVATAR_HAIR_OPTIONS,
      ...AVATAR_FACE_DETAIL_OPTIONS,
    ]) {
      expect(opt.label.length).toBeGreaterThanOrEqual(2);
      // AGENTS.md rule #1: zero decorative em-dash, middle dot, or colon
      expect(opt.label).not.toMatch(/[—·:]/);
    }
    for (const label of [...Object.values(AGE_STAGE_LABELS), ...Object.values(ALBUM_SLOT_LABELS)]) {
      expect(label).not.toMatch(/[—·:]/);
    }

    expect(sanitizeAvatarCustomization(null)).toEqual(DEFAULT_AVATAR_CUSTOMIZATION);
    expect(
      sanitizeAvatarCustomization({
        hair: 'invalid' as never,
        faceDetail: 'glasses',
      }),
    ).toEqual({
      gender: DEFAULT_AVATAR_CUSTOMIZATION.gender,
      hair: DEFAULT_AVATAR_CUSTOMIZATION.hair,
      faceDetail: 'glasses',
    });

    // Legacy avatar without gender infers gender cleanly from hairstyle
    expect(sanitizeAvatarCustomization({ hair: 'ponytail', faceDetail: 'blush' })).toEqual({
      gender: 'female',
      hair: 'ponytail',
      faceDetail: 'blush',
    });
    expect(sanitizeAvatarCustomization({ hair: 'parted', faceDetail: 'none' })).toEqual({
      gender: 'male',
      hair: 'parted',
      faceDetail: 'none',
    });
    expect(inferGenderFromHair('short')).toBe('male');
    expect(inferGenderFromHair('pomade')).toBe('male');
    expect(inferGenderFromHair('long')).toBe('female');
    expect(inferGenderFromHair('bun')).toBe('female');

    expect(recommendHairForGender('short', 'female')).toBe('bob');
    expect(recommendHairForGender('pomade', 'female')).toBe('bob');
    expect(recommendHairForGender('long', 'female')).toBe('long');
    expect(recommendHairForGender('long', 'male')).toBe('short');
    expect(recommendHairForGender('bun', 'male')).toBe('short');
    expect(recommendHairForGender('curly', 'male')).toBe('curly');
    expect(recommendHairForGender('curly', 'female')).toBe('curly');

    expect(recommendFaceDetailForGender('glasses', 'female')).toBe('glasses');
    expect(recommendFaceDetailForGender('glasses', 'male')).toBe('glasses');
    expect(recommendFaceDetailForGender('beard', 'female')).toBe('none');
    expect(recommendFaceDetailForGender('pearl_earrings', 'male')).toBe('none');
    expect(recommendFaceDetailForGender('mustache', 'male')).toBe('mustache');
    expect(recommendFaceDetailForGender('hairpin', 'female')).toBe('hairpin');

    // Custom name sanitization & auto-naming fallback
    expect(sanitizeCustomCharacterName('')).toBe('');
    expect(sanitizeCustomCharacterName('   \t\n  ')).toBe('');
    expect(sanitizeCustomCharacterName('  김   민수  ')).toBe('김 민수');
    expect(sanitizeCustomCharacterName('<script>alert(1)</script>민수')).toBe('scriptaler');
    expect(sanitizeCustomCharacterName('가나다라마바사아자차카타파').length).toBe(
      MAX_CUSTOM_NAME_LENGTH,
    );
  });

  it('derives deterministic seed avatars and Phase 2 countryId seam without perturbing the 6-roll birth PRNG sequence', () => {
    const first = generateBirthProfile(20260401);
    const second = generateBirthProfile(20260401);
    expect(first).toEqual(second);
    expect(first.profile.countryId).toBe('kr');
    expect(first.profile.avatar).toEqual(deriveSeedAvatar(20260401));
    expect(AVATAR_GENDER_IDS).toContain(first.profile.avatar!.gender);
    expect(AVATAR_HAIR_IDS).toContain(first.profile.avatar!.hair);
    expect(AVATAR_FACE_DETAIL_IDS).toContain(first.profile.avatar!.faceDetail);

    // Phase 2 multi-country registry seam
    expect(COUNTRY_IDS).toEqual(['kr', 'us', 'jp', 'eu', 'em']);
    expect(DEFAULT_COUNTRY_ID).toBe('kr');
    expect(isCountryId('kr')).toBe(true);
    expect(isCountryId('us')).toBe(true);
    expect(isCountryId('mars')).toBe(false);
    expect(resolveCountryId(undefined)).toBe('kr');
    expect(resolveCountryId('jp')).toBe('jp');
    for (const cid of COUNTRY_IDS) {
      const profileMeta = COUNTRY_CAPITAL_PROFILES[cid];
      expect(profileMeta.id).toBe(cid);
      expect(profileMeta.label.length).toBeGreaterThanOrEqual(2);
      const theme = resolveCountryRoomTheme(cid);
      expect(theme.id).toBe('kr'); // Phase 1 implements 'kr' and falls back cleanly for others
    }

    // Covers both genders, all 18 hair styles & 17 face details while keeping each seed gender-consistent
    const seenGender = new Set<string>();
    const seenHair = new Set<string>();
    const seenFace = new Set<string>();
    for (let i = 1; i <= 500; i += 1) {
      const av = deriveSeedAvatar(i * 2654435761);
      seenGender.add(av.gender);
      seenHair.add(av.hair);
      seenFace.add(av.faceDetail);
      const allowedHairs = av.gender === 'male' ? MALE_PREFERRED_HAIR_IDS : FEMALE_PREFERRED_HAIR_IDS;
      const allowedFaces = av.gender === 'male' ? MALE_FACE_DETAIL_IDS : FEMALE_FACE_DETAIL_IDS;
      expect(allowedHairs).toContain(av.hair);
      expect(allowedFaces).toContain(av.faceDetail);
    }
    expect(seenGender.size).toBe(2);
    expect(seenHair.size).toBe(AVATAR_HAIR_OPTIONS.length);
    expect(seenFace.size).toBe(AVATAR_FACE_DETAIL_OPTIONS.length);

    // Gender-matched era naming & opposite-gender partner cast remain strictly disjoint across all eras
    for (const year of [1935, 1965, 1986, 2012]) {
      for (const gender of AVATAR_GENDER_IDS) {
        for (let seed = 1; seed <= 40; seed += 1) {
          const name = deriveCharacterName(seed * 97, year, gender);
          const cast = deriveLifeCast({
            seed: seed * 97,
            birthYear: year,
            avatar: { gender, hair: gender === 'male' ? 'short' : 'bob', faceDetail: 'blush' },
          });
          const given = name.slice(1);
          expect(given).not.toBe(cast.friend);
          expect(given).not.toBe(cast.partner);
        }
      }
      const maleName = deriveCharacterName(20260401, year, 'male');
      const femaleName = deriveCharacterName(20260401, year, 'female');
      expect(maleName).not.toBe(femaleName);
      expect(maleName[0]).toBe(femaleName[0]);
    }
  });

  it('renders single uniform 0-year-old baby preview while producing distinct SVGs across all 18 hairs, 17 faces, 7+1 age stages, 8 eras & 4-axis rooms', () => {
    // 1. Entry uniform baby stage renders identical baby appearance regardless of gender/hair/faceDetail
    const babyA = serializeSvgTreeToString({
      viewBox: MAKER_STAGE_VIEWBOX,
      width: 220,
      height: 180,
      nodes: buildMakerStageSvgTree(
        { gender: 'male', hair: 'pomade', faceDetail: 'beard' },
        DIORAMA_LIGHT_PALETTE,
      ),
    });
    const babyB = serializeSvgTreeToString({
      viewBox: MAKER_STAGE_VIEWBOX,
      width: 220,
      height: 180,
      nodes: buildMakerStageSvgTree(
        { gender: 'female', hair: 'bun', faceDetail: 'pearl_earrings' },
        DIORAMA_LIGHT_PALETTE,
      ),
    });
    expect(babyA).toBe(babyB);
    expect(babyA.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(babyA.endsWith('</svg>')).toBe(true);
    expect(babyA).not.toContain('NaN');
    expect(babyA).not.toContain('undefined');

    // 2. All 18 hairstyles & 17 face details generate distinct valid SVG markup at adult portrait stage
    const hairSvgs = AVATAR_HAIR_IDS.map((hair) => {
      const spec = derivePortraitSpec({
        avatar: { gender: 'male', hair, faceDetail: 'none' },
        age: 32,
        year: 2024,
        career: 'tech_it',
      });
      return serializeSvgTreeToString({
        viewBox: PORTRAIT_VIEWBOX,
        width: 80,
        height: 80,
        nodes: buildPortraitSvgTree(spec, DIORAMA_LIGHT_PALETTE, `hair-${hair}`),
      });
    });
    expect(new Set(hairSvgs).size).toBe(AVATAR_HAIR_OPTIONS.length);

    const faceSvgs = AVATAR_FACE_DETAIL_IDS.map((faceDetail) => {
      const spec = derivePortraitSpec({
        avatar: { gender: 'male', hair: 'parted', faceDetail },
        age: 32,
        year: 2024,
        career: 'tech_it',
      });
      return serializeSvgTreeToString({
        viewBox: PORTRAIT_VIEWBOX,
        width: 80,
        height: 80,
        nodes: buildPortraitSvgTree(spec, DIORAMA_LIGHT_PALETTE, `face-${faceDetail}`),
      });
    });
    expect(new Set(faceSvgs).size).toBe(AVATAR_FACE_DETAIL_OPTIONS.length);
    for (const svg of [...hairSvgs, ...faceSvgs]) {
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');
    }

    // 3. All 7 life stages + bio_longevity boundaries
    expect(deriveAgeStage(0)).toBe('baby');
    expect(deriveAgeStage(4)).toBe('baby');
    expect(deriveAgeStage(5)).toBe('child');
    expect(deriveAgeStage(12)).toBe('child');
    expect(deriveAgeStage(13)).toBe('teen');
    expect(deriveAgeStage(19)).toBe('teen');
    expect(deriveAgeStage(20)).toBe('young_adult');
    expect(deriveAgeStage(34)).toBe('young_adult');
    expect(deriveAgeStage(35)).toBe('midlife');
    expect(deriveAgeStage(49)).toBe('midlife');
    expect(deriveAgeStage(50)).toBe('older_adult');
    expect(deriveAgeStage(64)).toBe('older_adult');
    expect(deriveAgeStage(65)).toBe('senior');
    expect(deriveAgeStage(99)).toBe('senior');
    expect(deriveAgeStage(100)).toBe('bio_longevity');
    expect(deriveAgeStage(78, 1)).toBe('bio_longevity');

    // 4. All 8 era windows across 1900~2150 generate distinct full-room 720x480 dioramas
    expect(DIORAMA_VIEWBOX).toBe('0 0 720 480');
    const eraSampleYears = [1915, 1948, 1966, 1985, 2001, 2022, 2038, 2075];
    const eraWindows = eraSampleYears.map((y) => deriveEraWindow(y));
    expect(new Set(eraWindows).size).toBe(8);

    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const eraDioramaSvgs = eraSampleYears.map((year) => {
      const spec = deriveDioramaSceneFromState(
        {
          ...baseState,
          year,
          age: year >= 2075 ? 102 : 36,
          career: year >= 2075 ? 'retired' : 'tech_it',
          housing: year >= 2022 ? 'owner' : 'monthly_rent',
          bioAugmentLevel: year >= 2075 ? 2 : 0,
        },
        { contextLabel: '서울' },
      );
      expect(spec.countryId).toBe('kr');
      return serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_LIGHT_PALETTE, `era-${year}`),
      });
    });
    expect(new Set(eraDioramaSvgs).size).toBe(8);
    for (const svg of eraDioramaSvgs) {
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('strokeWidth=');
      expect(svg).toContain('stroke-width=');
    }

    // 5. 4-axis room storytelling produces distinct SVG scenes across career, stance, health/stress & family
    const healthyTechSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 34,
      year: 2017,
      career: 'tech_it',
      housing: 'owner',
      cashMan: 30_000,
      usStockMan: 50_000,
      stats: { career: 82, literacy: 78, happiness: 76, health: 80 },
      flags: ['married', 'has_child'],
      relationships: [
        {
          id: 'partner',
          name: '지민',
          roleLabel: '배우자',
          closeness: 85,
          metAge: 28,
          status: 'active',
          note: '함께 가정을 꾸림',
          lastInteractedAge: 33,
        },
        {
          id: 'child',
          name: '하린',
          roleLabel: '자녀',
          closeness: 90,
          metAge: 30,
          status: 'active',
          note: '밝게 자라는 중',
          lastInteractedAge: 34,
        },
      ],
    });
    const strainedTraderSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 34,
      year: 2017,
      career: 'fulltime_trader',
      housing: 'monthly_rent',
      cashMan: 400,
      highRiskMan: 6_000,
      otherDebtMan: 5_000,
      stats: { career: 58, literacy: 70, happiness: 28, health: 26 },
      flags: ['burnout_warning'],
      relationships: [],
    });
    expect(healthyTechSpec.isHealthyVibrant).toBe(true);
    expect(healthyTechSpec.isStrainedRoom).toBe(false);
    expect(healthyTechSpec.fatigue).toBe('none');
    expect(healthyTechSpec.hasPartnerInHome).toBe(true);
    expect(healthyTechSpec.hasYoungChild).toBe(true);
    expect(healthyTechSpec.childAge).toBe(4);

    expect(strainedTraderSpec.isStrainedRoom).toBe(true);
    expect(strainedTraderSpec.isHealthyVibrant).toBe(false);
    expect(strainedTraderSpec.fatigue).toBe('heavy');

    const healthyRoomSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(healthyTechSpec, DIORAMA_LIGHT_PALETTE, 'room-healthy'),
    });
    const strainedRoomSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(strainedTraderSpec, DIORAMA_LIGHT_PALETTE, 'room-strained'),
    });
    expect(healthyRoomSvg).not.toBe(strainedRoomSvg);
    expect(healthyRoomSvg).not.toContain('NaN');
    expect(strainedRoomSvg).not.toContain('NaN');

    // 6. Room tiers & outfits respond cleanly to housing, net worth & career
    expect(deriveRoomTier({ year: 1930, housing: 'parents', netWorthMan: 50, bioAugmentLevel: 0, age: 5 })).toBe('hanok_floor');
    expect(deriveRoomTier({ year: 2024, housing: 'monthly_rent', netWorthMan: 2000, bioAugmentLevel: 0, age: 26 })).toBe('compact_rent');
    expect(deriveRoomTier({ year: 2024, housing: 'jeonse', netWorthMan: 20000, bioAugmentLevel: 0, age: 32 })).toBe('warm_home');
    expect(deriveRoomTier({ year: 2024, housing: 'owner', netWorthMan: 60000, bioAugmentLevel: 0, age: 40 })).toBe('owned_home');
    expect(deriveRoomTier({ year: 2024, housing: 'owner', netWorthMan: 150000, bioAugmentLevel: 0, age: 52 })).toBe('penthouse_estate');
    expect(deriveRoomTier({ year: 2078, housing: 'owner', netWorthMan: 90000, bioAugmentLevel: 2, age: 98 })).toBe('bio_sanctuary');

    expect(deriveOutfitKind({ ageStage: 'teen', career: 'student', year: 1970, bioAugmentLevel: 0 })).toBe('teen_classic');
    expect(deriveOutfitKind({ ageStage: 'teen', career: 'student', year: 2015, bioAugmentLevel: 0 })).toBe('teen_blazer');
    expect(deriveOutfitKind({ ageStage: 'young_adult', career: 'tech_it', year: 2025, bioAugmentLevel: 0 })).toBe('tech_hoodie');
    expect(deriveOutfitKind({ ageStage: 'bio_longevity', career: 'retired', year: 2090, bioAugmentLevel: 2 })).toBe('bio_tunic');

    // 7. Male vs Female outfits produce distinct SVG markup across life stages
    const genderedChecks: Array<{ age: number; year: number; career: 'student' | 'conglomerate' | 'retired' }> = [
      { age: 8, year: 1948, career: 'student' },
      { age: 8, year: 2015, career: 'student' },
      { age: 16, year: 1972, career: 'student' },
      { age: 16, year: 2015, career: 'student' },
      { age: 30, year: 2022, career: 'conglomerate' },
      { age: 55, year: 2038, career: 'conglomerate' },
      { age: 72, year: 2045, career: 'retired' },
    ];
    for (const check of genderedChecks) {
      const maleSpec = deriveDioramaSceneFromState({
        ...baseState,
        profile: {
          ...baseState.profile,
          avatar: { gender: 'male', hair: 'short', faceDetail: 'blush' },
        },
        evolvedAppearance: {
          stage: deriveAgeStage(check.age),
          careerKey: check.career,
          hair: 'short',
          faceDetail: 'none',
          archetype: 'steady_worker',
        },
        age: check.age,
        year: check.year,
        career: check.career,
      });
      const femaleSpec = deriveDioramaSceneFromState({
        ...baseState,
        profile: {
          ...baseState.profile,
          avatar: { gender: 'female', hair: 'short', faceDetail: 'blush' },
        },
        evolvedAppearance: {
          stage: deriveAgeStage(check.age),
          careerKey: check.career,
          hair: 'short',
          faceDetail: 'none',
          archetype: 'steady_worker',
        },
        age: check.age,
        year: check.year,
        career: check.career,
      });
      expect(maleSpec.partnerGender).toBe('female');
      expect(femaleSpec.partnerGender).toBe('male');
      const maleSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(maleSpec, DIORAMA_LIGHT_PALETTE, `m-${check.age}-${check.year}`),
      });
      const femaleSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(femaleSpec, DIORAMA_LIGHT_PALETTE, `f-${check.age}-${check.year}`),
      });
      expect(maleSvg).not.toBe(femaleSvg);
      expect(femaleSvg).not.toContain('NaN');
    }
  });

  it('branches appearance deterministically at stage & career transitions with zero mid-stage flicker', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const maleProfile = {
      ...profile,
      avatar: { gender: 'male' as const, hair: 'short' as const, faceDetail: 'none' as const },
    };
    const base = startPlayingLife(buildLifeStateFromProfile(maleProfile, nextRngState, 'birth'));

    // Starts as uniform baby
    expect(base.evolvedAppearance?.stage).toBe('baby');
    expect(base.evolvedAppearance?.hair).toBe('short');
    expect(base.evolvedAppearance?.faceDetail).toBe('none');

    // Distinct adult life trajectories evolve into genuinely distinct appearances
    const corporateMidlife = deriveEvolvedAppearance({
      ...base,
      age: 42,
      career: 'conglomerate',
      housing: 'owner',
      cashMan: 45_000,
      stats: { career: 80, literacy: 68, happiness: 65, health: 68 },
    });
    const traderAggressiveMidlife = deriveEvolvedAppearance({
      ...base,
      age: 42,
      career: 'fulltime_trader',
      housing: 'jeonse',
      cashMan: 2_000,
      highRiskMan: 35_000,
      stats: { career: 64, literacy: 75, happiness: 60, health: 62 },
    });
    const strainedMidlife = deriveEvolvedAppearance({
      ...base,
      age: 42,
      career: 'sme_office',
      housing: 'monthly_rent',
      cashMan: 300,
      otherDebtMan: 5_000,
      stats: { career: 45, literacy: 45, happiness: 30, health: 28 },
      flags: ['burnout_warning'],
    });
    expect(corporateMidlife.archetype).toBe('corporate');
    expect(corporateMidlife.hair).toBe('pomade');
    expect(corporateMidlife.faceDetail).toBe('half_rim');

    expect(traderAggressiveMidlife.archetype).toBe('trader_bold');
    expect(traderAggressiveMidlife.faceDetail).toBe('sunglasses');

    expect(strainedMidlife.archetype).toBe('strained_grit');
    expect(strainedMidlife.faceDetail).toBe('stubble');

    // Zero flicker within the same stage & same career even if stats fluctuate dramatically
    const enteredMidlife = syncEvolvedAppearanceOnTransition(
      {
        ...base,
        age: 35,
        career: 'conglomerate',
        stats: { career: 70, literacy: 65, happiness: 66, health: 68 },
      },
      base.evolvedAppearance,
    );
    expect(enteredMidlife.changed).toBe(true);
    expect(enteredMidlife.note).toBeTruthy();
    expect(enteredMidlife.note).not.toMatch(/[—·:]/);

    const sameChapterStatShift = syncEvolvedAppearanceOnTransition(
      {
        ...base,
        age: 41,
        career: 'conglomerate',
        otherDebtMan: 6_000,
        stats: { career: 35, literacy: 35, happiness: 25, health: 25 },
        flags: ['burnout_warning'],
        evolvedAppearance: enteredMidlife.appearance,
      },
      enteredMidlife.appearance,
    );
    expect(sameChapterStatShift.changed).toBe(false);
    expect(sameChapterStatShift.appearance).toEqual(enteredMidlife.appearance);

    // Changing major adult career triggers a clean career-shift evolution
    const careerShift = syncEvolvedAppearanceOnTransition(
      {
        ...base,
        age: 42,
        career: 'tech_it',
        stats: { career: 75, literacy: 72, happiness: 64, health: 66 },
        evolvedAppearance: enteredMidlife.appearance,
      },
      enteredMidlife.appearance,
    );
    expect(careerShift.changed).toBe(true);
    expect(careerShift.appearance.careerKey).toBe('tech_it');
    expect(careerShift.appearance.archetype).toBe('tech_builder');
  });

  it('captures up to 7 real lived stage snapshots with per-stage evolved appearance and preserves final evolved avatar + countryId in archive', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const customProfile = {
      ...profile,
      characterName: '서연',
      avatar: { gender: 'female' as const, hair: 'short' as const, faceDetail: 'none' as const },
    };
    let state = startPlayingLife(buildLifeStateFromProfile(customProfile, nextRngState, 'birth'));
    expect(state.lifeSnapshots?.length).toBe(1);
    expect(state.lifeSnapshots?.[0]?.slot).toBe('baby');
    expect(state.lifeSnapshots?.[0]?.age).toBe(0);
    expect(state.lifeSnapshots?.[0]?.countryId).toBe('kr');

    for (let step = 0; step < 220 && state.phase === 'playing'; step += 1) {
      if (state.turnMode === 'hub') {
        if (state.age === 20 && state.actionsRemaining > 0) {
          state = performHubAction(state, 'career_first_job');
        }
        state = advanceLifeYears(state);
      } else if (state.currentEvent) {
        const choices = getVisibleChoices(state.currentEvent, state, state.currentMarket);
        const keepGoing = choices.find((c) => c.id === 'continue_calm_pension');
        state = resolveYearlyChoice(state, (keepGoing ?? choices[0])!.id);
      }
    }

    expect(state.phase).toBe('ended');
    const album = resolveEpilogueAlbumSnapshots(state);
    expect(album.length).toBeGreaterThanOrEqual(4);
    expect(album.length).toBeLessThanOrEqual(7);
    expect(album[0]!.slot).toBe('baby');
    expect(album[album.length - 1]!.age).toBe(state.result!.finalAge);
    for (let i = 1; i < album.length; i += 1) {
      expect(album[i]!.age).toBeGreaterThan(album[i - 1]!.age);
    }

    // Every album cut renders clean SVG using THAT stage's evolved avatar & gender
    const distinctAvatars = new Set<string>();
    for (const snap of album) {
      expect(snap.countryId).toBe('kr');
      const spec = deriveDioramaSceneFromSnapshot({
        snapshot: snap,
        seed: state.profile.seed,
        avatar: snap.avatar ?? state.profile.avatar,
      });
      expect(spec.avatar.gender).toBe('female');
      distinctAvatars.add(`${spec.avatar.hair}:${spec.avatar.faceDetail}`);
    }
    expect(distinctAvatars.size).toBeGreaterThanOrEqual(2);

    // Chronicle appearance notes obey AGENTS.md rule #1 (zero em-dash, middle dot, colon)
    const appearanceNotes = state.chronicle
      .map((entry) => entry.appearanceNote)
      .filter((n): n is string => Boolean(n));
    expect(appearanceNotes.length).toBeGreaterThanOrEqual(2);
    for (const note of appearanceNotes) {
      expect(note).not.toMatch(/[—·:]/);
    }

    // Share card selector distills up to 7 cuts into <= 4 chronological cuts
    const shareCuts = selectShareCardAlbumSnapshots(album);
    expect(shareCuts.length).toBeGreaterThanOrEqual(Math.min(4, album.length));
    expect(shareCuts.length).toBeLessThanOrEqual(4);
    expect(shareCuts[0]!.slot).toBe('baby');
    expect(shareCuts[shareCuts.length - 1]!.age).toBe(album[album.length - 1]!.age);

    // Archive record persists custom name, countryId, final evolved avatar & final career
    const finalAvatar = resolveEffectiveAvatar(state);
    const rec = buildArchiveRecordFromState(state);
    expect(rec).not.toBeNull();
    expect(rec!.characterName).toBe('서연');
    expect(rec!.countryId).toBe('kr');
    expect(rec!.avatar).toEqual(finalAvatar);
    expect(rec!.finalCareer).toBe(state.career);

    // Legacy v1 codex migration & legacy v2 records without avatar/countryId still load safely
    const migrated = migrateLegacyCodexV1(
      JSON.stringify({
        unlocked: {
          early_fire_quiet: { count: 1, firstUnlockedAt: '2026-12-01T00:00:00Z', bestNetWorthMan: 100000 },
        },
      }),
    );
    expect(migrated).toHaveLength(1);
    expect(migrated[0]!.avatar).toBeUndefined();
    expect(migrated[0]!.countryId).toBeUndefined();

    const memoryStore = new Map<string, string>();
    const storageLike = {
      getItem: (k: string) => memoryStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memoryStore.set(k, v);
      },
    };
    storageLike.setItem(
      'round-investor-life-archive-v2',
      JSON.stringify({ version: 2, records: [migrated[0]!, rec!] }),
    );
    const loaded = readLifeArchive(storageLike);
    expect(loaded.records).toHaveLength(2);
    expect(loaded.records[1]!.avatar).toEqual(finalAvatar);
    expect(loaded.records[1]!.countryId).toBe('kr');
  });

  it('roundtrips optional challenge avatar (ag/ah/af) & countryId (cid) params, stays backward-compatible, and rejects tampered values', () => {
    const url = buildInvestorLifeChallengeUrl('https://roundfolio.net', {
      kind: 'investor_life',
      seed: 20260401,
      lifeAxis: 'compound_investor',
      wealthBand: 'over_10eok',
      finalAge: 84,
      finalNetWorthMan: 185_000,
      topPercentile: 8,
      endReason: 'natural_passing',
      countryId: 'kr',
      avatar: { gender: 'male', hair: 'curly', faceDetail: 'horn_glasses' },
    });
    expect(url).toContain('ag=male');
    expect(url).toContain('ah=curly');
    expect(url).toContain('af=horn_glasses');
    expect(url).toContain('cid=kr');

    const parsed = parseInvestorLifeChallenge(new URL(url).searchParams);
    expect(parsed?.countryId).toBe('kr');
    expect(parsed?.avatar).toEqual({
      gender: 'male',
      hair: 'curly',
      faceDetail: 'horn_glasses',
    });

    // Future countryId values roundtrip cleanly via challenge URL
    const usUrl = buildInvestorLifeChallengeUrl('https://roundfolio.net', {
      kind: 'investor_life',
      seed: 20260401,
      lifeAxis: 'compound_investor',
      wealthBand: 'over_10eok',
      finalAge: 84,
      finalNetWorthMan: 185_000,
      topPercentile: 8,
      countryId: 'us',
      avatar: { gender: 'female', hair: 'bun', faceDetail: 'pearl_earrings' },
    });
    const parsedUs = parseInvestorLifeChallenge(new URL(usUrl).searchParams);
    expect(parsedUs?.countryId).toBe('us');
    expect(parsedUs?.avatar).toEqual({
      gender: 'female',
      hair: 'bun',
      faceDetail: 'pearl_earrings',
    });

    // Legacy challenge URL without ag & cid still parses cleanly
    const legacyParsed = parseInvestorLifeChallenge(
      new URLSearchParams(
        'seed=20260401&la=compound_investor&wb=over_10eok&fa=84&nw=185000&tp=8&ah=curly&af=horn_glasses',
      ),
    );
    expect(legacyParsed?.countryId).toBeUndefined();
    expect(legacyParsed?.avatar).toEqual({
      gender: 'female',
      hair: 'curly',
      faceDetail: 'horn_glasses',
    });

    // Reject invalid/XSS avatar or cid params
    expect(
      parseInvestorLifeChallenge(
        new URLSearchParams(
          'seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10&cid=<script>',
        ),
      ),
    ).toBeNull();
    expect(
      parseInvestorLifeChallenge(
        new URLSearchParams(
          'seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10&cid=mars',
        ),
      ),
    ).toBeNull();
    expect(
      parseInvestorLifeChallenge(
        new URLSearchParams(
          'seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10&ag=alien&ah=short&af=blush',
        ),
      ),
    ).toBeNull();
    expect(
      parseInvestorLifeChallenge(
        new URLSearchParams('seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10&ah=curly'),
      ),
    ).toBeNull();
    expect(
      parseInvestorLifeChallenge(
        new URLSearchParams(
          'seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10&ah=<script>&af=blush',
        ),
      ),
    ).toBeNull();
    expect(
      parseInvestorLifeChallenge(
        new URLSearchParams(
          'seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10&ah=short&af=invalid',
        ),
      ),
    ).toBeNull();
  });

  it('guarantees full-room bleed, dark-safe contrast tokens, honest early-death / bio_longevity album cuts & Canvas 2D share-card fallback', async () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    // 1. Full-room 720x480 horizontal/vertical bleed & dark-safe contrast tokens
    const bioSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        year: 2078,
        age: 105,
        career: 'retired',
        housing: 'owner',
        cashMan: 220_000,
        bioAugmentLevel: 3,
      },
      { contextLabel: '서울' },
    );
    const bioTree = buildDioramaSvgTree(bioSpec, DIORAMA_CSS_PALETTE, 'bleed-win');
    const bioSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: bioTree,
    });
    expect(bioSvg).toContain('x="-700" y="-420" width="2120" height="462"');
    expect(bioSvg).toContain('x="-700" y="346" width="2120" height="600"');
    expect(bioSvg).toContain('var(--il-dio-card-surface');
    expect(bioSvg).toContain('var(--il-dio-face-ink');

    // Maker stage also has generous bleed
    const makerSvg = serializeSvgTreeToString({
      viewBox: MAKER_STAGE_VIEWBOX,
      width: 220,
      height: 180,
      nodes: buildMakerStageSvgTree(
        { gender: 'male', hair: 'short', faceDetail: 'none' },
        DIORAMA_CSS_PALETTE,
      ),
    });
    expect(makerSvg).toContain('x="-160" y="-260" width="540" height="392"');
    expect(makerSvg).toContain('x="-160" y="132" width="540" height="300"');

    // 2. Honest lived album cuts (never fabricates unlived stages; bio_longevity labels final cut as 초장수)
    const earlyDeathAge2 = resolveEpilogueAlbumSnapshots({
      ...baseState,
      phase: 'ended',
      age: 2,
      year: profile.birthYear + 2,
    });
    expect(earlyDeathAge2).toHaveLength(1);
    expect(earlyDeathAge2[0]!.slot).toBe('baby');
    expect(earlyDeathAge2[0]!.age).toBe(2);

    const earlyDeathAge12 = resolveEpilogueAlbumSnapshots({
      ...baseState,
      phase: 'ended',
      age: 12,
      year: profile.birthYear + 12,
    });
    expect(earlyDeathAge12).toHaveLength(2);
    expect(earlyDeathAge12.map((s) => s.slot)).toEqual(['baby', 'child']);

    const retiredAt60 = resolveEpilogueAlbumSnapshots({
      ...baseState,
      phase: 'ended',
      age: 60,
      year: profile.birthYear + 60,
    });
    expect(retiredAt60.some((s) => s.slot === 'senior')).toBe(false);
    expect(retiredAt60[retiredAt60.length - 1]!.slot).toBe('older_adult');

    // Early bio-era augmentation (age 45 in 2056) still captures `older_adult` (50~64) as 장년 and final senior as 초장수
    const earlyBioRun = generateBirthProfile(43);
    let bioState = startPlayingLife(
      buildLifeStateFromProfile(earlyBioRun.profile, earlyBioRun.nextRngState, 'birth'),
    );
    for (let step = 0; step < 220 && bioState.phase === 'playing'; step += 1) {
      if (bioState.turnMode === 'hub') {
        bioState = advanceLifeYears(bioState);
      } else if (bioState.currentEvent) {
        const ch = getVisibleChoices(bioState.currentEvent, bioState, bioState.currentMarket);
        const cont = ch.find((c) => c.id === 'continue_calm_pension');
        bioState = resolveYearlyChoice(bioState, (cont ?? ch[0])!.id);
      }
    }
    const bioAlbum = resolveEpilogueAlbumSnapshots(bioState);
    expect(bioAlbum.map((s) => s.slot)).toEqual([
      'baby',
      'child',
      'teen',
      'young_adult',
      'midlife',
      'older_adult',
      'senior',
    ]);
    expect(getAlbumSlotDisplayLabel(bioAlbum[5]!)).toBe('장년');
    expect(getAlbumSlotDisplayLabel(bioAlbum[6]!)).toBe('초장수');

    const bioLongevityEnd = resolveEpilogueAlbumSnapshots({
      ...baseState,
      phase: 'ended',
      age: 105,
      year: profile.birthYear + 105,
      bioAugmentLevel: 2,
    });
    const lastBioCut = bioLongevityEnd[bioLongevityEnd.length - 1]!;
    expect(lastBioCut.slot).toBe('senior');
    expect(getAlbumSlotDisplayLabel(lastBioCut)).toBe('초장수');

    // 3. Share card PNG falls back cleanly to Canvas 2D diorama + portraits when Image is unavailable
    let endedState = baseState;
    for (let step = 0; step < 220 && endedState.phase === 'playing'; step += 1) {
      if (endedState.turnMode === 'hub') {
        endedState = advanceLifeYears(endedState);
      } else if (endedState.currentEvent) {
        const choices = getVisibleChoices(endedState.currentEvent, endedState, endedState.currentMarket);
        endedState = resolveYearlyChoice(endedState, choices[0]!.id);
      }
    }
    expect(endedState.phase).toBe('ended');

    const drawOps: string[] = [];
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save: () => drawOps.push('save'),
      restore: () => drawOps.push('restore'),
      translate: () => {},
      scale: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      arc: () => drawOps.push('arc'),
      fill: () => drawOps.push('fill'),
      stroke: () => drawOps.push('stroke'),
      fillRect: () => drawOps.push('fillRect'),
      strokeRect: () => drawOps.push('strokeRect'),
      fillText: () => drawOps.push('fillText'),
      setLineDash: () => {},
      measureText: (t: string) => ({ width: t.length * 8 }),
      drawImage: () => drawOps.push('drawImage'),
    };
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => mockCtx,
      toDataURL: () => 'data:image/png;base64,iVBORw0KGgo=',
    };
    vi.stubGlobal('document', {
      createElement: () => fakeCanvas,
      fonts: { ready: Promise.resolve() },
    });
    vi.stubGlobal('Image', undefined);
    try {
      const pngUrl = await renderInvestorLifeCardPngDataUrl({
        state: endedState,
        shareUrl: 'https://roundfolio.net/investor-life',
      });
      expect(pngUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
      expect(fakeCanvas.width).toBe(1200);
      expect(fakeCanvas.height).toBe(630);
      expect(drawOps.filter((op) => op === 'drawImage')).toHaveLength(0);
      expect(drawOps.filter((op) => op === 'arc').length).toBeGreaterThanOrEqual(4);
    } finally {
      vi.unstubAllGlobals();
    }

    // 4. Ceiling pendant cord reaches full top bleed (-420), newborn child (childAge=0) renders as baby, teen child hides toy basket, passed child stays inactive, and legacy album slots remap cleanly
    expect(bioSvg).toContain('y1="-420"');
    const newbornSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 32,
      year: 2015,
      career: 'tech_it',
      flags: ['married', 'has_child'],
      relationships: [
        {
          id: 'partner',
          name: '지혜',
          roleLabel: '배우자',
          closeness: 85,
          metAge: 28,
          status: 'active',
          note: '배우자',
          lastInteractedAge: 32,
        },
        {
          id: 'child',
          name: '하린',
          roleLabel: '자녀',
          closeness: 90,
          metAge: 32,
          status: 'active',
          note: '신생아',
          lastInteractedAge: 32,
        },
      ],
    });
    expect(newbornSpec.childAge).toBe(0);
    const newbornSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(newbornSpec, DIORAMA_LIGHT_PALETTE, 'nb-win'),
    });
    expect(newbornSvg).toContain('scale(1.147)');
    expect(newbornSvg).not.toContain('scale(1.377)');
    expect(newbornSvg).toContain('translate(544, 412)');

    const teenChildSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 47,
      year: 2030,
      career: 'conglomerate',
      flags: ['married', 'has_child'],
      relationships: [
        {
          id: 'child',
          name: '하린',
          roleLabel: '자녀',
          closeness: 85,
          metAge: 32,
          status: 'active',
          note: '청소년',
          lastInteractedAge: 47,
        },
      ],
    });
    expect(teenChildSpec.childAge).toBe(15);
    const teenChildSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(teenChildSpec, DIORAMA_LIGHT_PALETTE, 'tc-win'),
    });
    expect(teenChildSvg).not.toContain('translate(544, 412)');

    const passedChildSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 65,
      year: 2048,
      flags: ['has_child'],
      relationships: [
        {
          id: 'child',
          name: '하린',
          roleLabel: '자녀',
          closeness: 50,
          metAge: 32,
          status: 'passed',
          note: '영면',
          lastInteractedAge: 60,
        },
      ],
    });
    expect(passedChildSpec.hasYoungChild).toBe(false);
    expect(passedChildSpec.hasAdultChild).toBe(false);

    // Legacy pre-Phase 1 snapshot slots ('childhood'/'youth') remap by age instead of being dropped
    const legacyRemapped = resolveEpilogueAlbumSnapshots({
      ...baseState,
      phase: 'ended',
      age: 68,
      year: profile.birthYear + 68,
      lifeSnapshots: [
        {
          slot: 'childhood' as unknown as 'child',
          age: 10,
          year: profile.birthYear + 10,
          career: 'student',
          careerTitle: '학생',
          housing: 'parents',
          region: 'seoul_other',
          netWorthMan: 50,
          health: 80,
          happiness: 70,
          careerStat: 40,
          investDepth: 0,
          bioAugmentLevel: 0,
          marketRegime: 'expansion',
          hasPartnerInHome: false,
          hasYoungChild: false,
          hasAdultChild: false,
          hasLivingParent: true,
          hasSavingHabit: false,
        },
        {
          slot: 'youth' as unknown as 'young_adult',
          age: 26,
          year: profile.birthYear + 26,
          career: 'tech_it',
          careerTitle: 'IT 개발자',
          housing: 'monthly_rent',
          region: 'seoul_other',
          netWorthMan: 3000,
          health: 75,
          happiness: 65,
          careerStat: 65,
          investDepth: 20,
          bioAugmentLevel: 0,
          marketRegime: 'expansion',
          hasPartnerInHome: false,
          hasYoungChild: false,
          hasAdultChild: false,
          hasLivingParent: true,
          hasSavingHabit: false,
        },
      ],
    });
    expect(legacyRemapped.map((s) => `${s.slot}@${s.age}`)).toEqual([
      'baby@0',
      'child@10',
      'young_adult@26',
      'senior@68',
    ]);

    // Korean particles in appearance evolution notes follow batchim rules across all face/hair labels
    for (const gender of AVATAR_GENDER_IDS) {
      for (const seed of [7, 13, 42, 99, 20260401]) {
        const rolled = generateBirthProfile(seed);
        let run = startPlayingLife(
          buildLifeStateFromProfile(
            { ...rolled.profile, avatar: { gender, hair: 'short', faceDetail: 'none' } },
            rolled.nextRngState,
            'birth',
          ),
        );
        for (let step = 0; step < 220 && run.phase === 'playing'; step += 1) {
          if (run.turnMode === 'hub') {
            if (run.age === 20 && run.actionsRemaining > 0) {
              run = performHubAction(run, 'career_first_job');
            }
            run = advanceLifeYears(run);
          } else if (run.currentEvent) {
            const ch = getVisibleChoices(run.currentEvent, run, run.currentMarket);
            run = resolveYearlyChoice(run, ch[step % ch.length]!.id);
          }
        }
        for (const entry of run.chronicle) {
          if (!entry.appearanceNote) continue;
          expect(entry.appearanceNote).not.toMatch(/[—·:]/);
          expect(entry.appearanceNote).not.toMatch(/(선글라스|귀걸이|주근깨|반창고)(과|이\s)/);
          expect(entry.appearanceNote).not.toMatch(/컷로/);
        }
      }
    }
  });

  it('renders matted, non-overlapping family and adult-child wall portraits across light/dark palettes and single-parent seniors', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    const parseBustHorizontalSpan = (d: string): { minX: number; maxX: number } => {
      const m = /^M\s+([\d.]+)\s+[\d.]+\s+C\s+[\d.]+\s+[\d.]+\s+[\d.]+\s+[\d.]+\s+([\d.]+)\s+[\d.]+\s+Z$/.exec(
        d.trim(),
      );
      expect(m).not.toBeNull();
      const x0 = Number(m![1]);
      const x1 = Number(m![2]);
      return { minX: Math.min(x0, x1), maxX: Math.max(x0, x1) };
    };

    const adultChildCases = [
      { age: 58, year: 2041, career: 'conglomerate' as const, bioAugmentLevel: 0, expectedStage: 'older_adult' },
      { age: 72, year: 2055, career: 'retired' as const, bioAugmentLevel: 0, expectedStage: 'senior' },
      { age: 104, year: 2087, career: 'retired' as const, bioAugmentLevel: 2, expectedStage: 'bio_longevity' },
    ];

    for (const c of adultChildCases) {
      const spec = deriveDioramaSceneFromState({
        ...baseState,
        age: c.age,
        year: c.year,
        career: c.career,
        housing: 'owner',
        bioAugmentLevel: c.bioAugmentLevel,
        flags: ['married', 'has_child'],
        relationships: [
          {
            id: 'partner',
            name: '지혜',
            roleLabel: '배우자',
            closeness: 90,
            metAge: 28,
            status: 'active',
            note: '배우자',
            lastInteractedAge: c.age,
          },
          {
            id: 'child',
            name: '하린',
            roleLabel: '자녀',
            closeness: 92,
            metAge: 31,
            status: 'active',
            note: '성인 자녀',
            lastInteractedAge: c.age,
          },
        ],
      });
      expect(spec.ageStage).toBe(c.expectedStage);
      expect(spec.hasAdultChild).toBe(true);

      for (const palette of [DIORAMA_LIGHT_PALETTE, DIORAMA_CSS_PALETTE]) {
        const wallNodes = buildFamilyWallNodes(spec, palette);
        const upperFrame = wallNodes.find((n) => n.attrs?.transform === 'translate(574, 88)');
        const extraFrame = wallNodes.find((n) => n.attrs?.transform === 'translate(590, 162)');
        expect(upperFrame).toBeDefined();
        expect(extraFrame).toBeDefined();

        // Both portraits carry a matte fill + subtle matte aperture stroke so dark mode preserves frame depth
        const upperRects = (upperFrame!.children ?? []).filter((ch) => ch.tag === 'rect');
        expect(upperRects).toHaveLength(2);
        expect(upperRects[1]!.attrs?.fill).toBe(palette.ochreSoft);
        expect(upperRects[1]!.attrs?.stroke).toBe(palette.ochre);

        const children = extraFrame!.children ?? [];
        const rects = children.filter((ch) => ch.tag === 'rect');
        const circles = children.filter((ch) => ch.tag === 'circle');
        const paths = children.filter((ch) => ch.tag === 'path');

        // Outer ochre frame + warm inner matte with visible bevel matching upper family portrait
        expect(rects).toHaveLength(2);
        expect(rects[0]!.attrs?.stroke).toBe(palette.ochre);
        expect(rects[1]!.attrs?.fill).toBe(palette.ochreSoft);
        expect(rects[1]!.attrs?.stroke).toBe(palette.ochre);

        // Two staggered heads + two separate non-overlapping shoulder bust paths (never a single shared curve)
        expect(circles).toHaveLength(2);
        expect(circles[0]!.attrs?.cy).not.toBe(circles[1]!.attrs?.cy);
        expect(paths).toHaveLength(2);
        expect(paths[0]!.attrs?.fill).not.toBe(paths[1]!.attrs?.fill);
        const leftBust = parseBustHorizontalSpan(String(paths[0]!.attrs?.d ?? ''));
        const rightBust = parseBustHorizontalSpan(String(paths[1]!.attrs?.d ?? ''));
        expect(leftBust.maxX).toBeLessThan(rightBust.minX);

        const serialized = serializeSvgTreeToString({
          viewBox: DIORAMA_VIEWBOX,
          width: 720,
          height: 480,
          nodes: buildDioramaSvgTree(spec, palette, `portrait-${c.expectedStage}`),
        });
        expect(serialized).not.toContain('NaN');
        expect(serialized).not.toContain('undefined');
      }
    }

    // Single-parent / widowed / jolhon senior portrait keeps parent and child balanced without overlapping
    const singleParentSeniorSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 72,
      year: 2055,
      career: 'retired',
      housing: 'monthly_rent',
      flags: ['has_child'],
      relationships: [
        {
          id: 'child',
          name: '하린',
          roleLabel: '자녀',
          closeness: 92,
          metAge: 31,
          status: 'active',
          note: '성인 자녀',
          lastInteractedAge: 72,
        },
      ],
    });
    expect(singleParentSeniorSpec.hasPartnerInHome).toBe(false);
    expect(singleParentSeniorSpec.hasAdultChild).toBe(true);
    const singleParentWall = buildFamilyWallNodes(singleParentSeniorSpec, DIORAMA_CSS_PALETTE);
    const singleParentUpper = singleParentWall.find((n) => n.attrs?.transform === 'translate(574, 88)');
    expect(singleParentUpper).toBeDefined();
    const spCircles = (singleParentUpper!.children ?? []).filter((ch) => ch.tag === 'circle');
    const spPaths = (singleParentUpper!.children ?? []).filter((ch) => ch.tag === 'path');
    expect(spCircles).toHaveLength(2);
    expect(spPaths).toHaveLength(2);
    const parentSpan = parseBustHorizontalSpan(String(spPaths[0]!.attrs?.d ?? ''));
    const childSpan = parseBustHorizontalSpan(String(spPaths[1]!.attrs?.d ?? ''));
    expect(parentSpan.maxX).toBeLessThan(childSpan.minX);
    // Centered symmetrically within the 92px frame (center x = 46)
    expect((parentSpan.minX + childSpan.maxX) / 2).toBe(46);
    expect(singleParentWall.find((n) => n.attrs?.transform === 'translate(590, 162)')).toBeDefined();

    // Boundary cases: midlife parents and childless seniors do not render the extra grandchild frame
    const midlifeSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 46,
      year: 2029,
      career: 'conglomerate',
      flags: ['married', 'has_child'],
      relationships: [
        {
          id: 'child',
          name: '하린',
          roleLabel: '자녀',
          closeness: 90,
          metAge: 24,
          status: 'active',
          note: '성인 자녀',
          lastInteractedAge: 46,
        },
      ],
    });
    expect(midlifeSpec.ageStage).toBe('midlife');
    expect(
      buildFamilyWallNodes(midlifeSpec, DIORAMA_LIGHT_PALETTE).find(
        (n) => n.attrs?.transform === 'translate(590, 162)',
      ),
    ).toBeUndefined();

    const childlessSeniorSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 72,
      year: 2055,
      career: 'retired',
      flags: ['married'],
      relationships: [
        {
          id: 'partner',
          name: '지혜',
          roleLabel: '배우자',
          closeness: 90,
          metAge: 28,
          status: 'active',
          note: '배우자',
          lastInteractedAge: 72,
        },
      ],
    });
    expect(childlessSeniorSpec.ageStage).toBe('senior');
    expect(childlessSeniorSpec.hasAdultChild).toBe(false);
    expect(
      buildFamilyWallNodes(childlessSeniorSpec, DIORAMA_LIGHT_PALETTE).find(
        (n) => n.attrs?.transform === 'translate(590, 162)',
      ),
    ).toBeUndefined();
  });

  it('keeps wall market ticker screen and solo shelf vinyl disc dark in dark mode while retaining crisp ink borders', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    const traderSoloSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 31,
      year: 2022,
      career: 'fulltime_trader',
      housing: 'monthly_rent',
      cashMan: 3_000,
      highRiskMan: 0,
      flags: [],
      relationships: [],
    });
    expect(traderSoloSpec.career).toBe('fulltime_trader');
    expect(traderSoloSpec.stanceId).not.toBe('aggressive');
    expect(traderSoloSpec.hasPartnerInHome).toBe(false);
    expect(traderSoloSpec.hasYoungChild).toBe(false);
    expect(traderSoloSpec.hasAdultChild).toBe(false);

    const aggressiveOfficeSoloSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 31,
      year: 2022,
      career: 'sme_office',
      housing: 'monthly_rent',
      cashMan: 1_000,
      highRiskMan: 5_000,
      allocation: { cashPct: 20, krStockPct: 20, usStockPct: 20, highRiskPct: 40 },
      flags: [],
      relationships: [],
    });
    expect(aggressiveOfficeSoloSpec.career).toBe('sme_office');
    expect(aggressiveOfficeSoloSpec.stanceId).toBe('aggressive');

    for (const palette of [DIORAMA_LIGHT_PALETTE, DIORAMA_CSS_PALETTE]) {
      expect(palette.faceInk).not.toBe(palette.ink);

      // Both trader career and aggressive stance render the wall live market ticker screen with dark-stable faceInk fill
      for (const spec of [traderSoloSpec, aggressiveOfficeSoloSpec]) {
        const assetWall = buildAssetStanceWallNodes(spec, palette);
        const tickerGroup = assetWall.find((n) => n.attrs?.transform === 'translate(44, 86)');
        expect(tickerGroup).toBeDefined();
        const tickerRects = (tickerGroup!.children ?? []).filter((ch) => ch.tag === 'rect');
        expect(tickerRects).toHaveLength(2);
        expect(tickerRects[0]!.attrs?.fill).toBe(palette.faceInk);
        expect(tickerRects[0]!.attrs?.fill).not.toBe(palette.ink);
        expect(tickerRects[0]!.attrs?.stroke).toBe(palette.ink);
      }

      // Solo shelf vinyl LP disc keeps dark-stable faceInk fill with crisp ink border and coral center label
      const soloWall = buildFamilyWallNodes(traderSoloSpec, palette);
      const shelfGroup = soloWall.find((n) => n.attrs?.transform === 'translate(572, 118)');
      expect(shelfGroup).toBeDefined();
      const shelfCircles = (shelfGroup!.children ?? []).filter((ch) => ch.tag === 'circle');
      expect(shelfCircles).toHaveLength(2);
      const vinylDisc = shelfCircles.find((ch) => ch.attrs?.r === 10);
      const vinylLabel = shelfCircles.find((ch) => ch.attrs?.r === 3.2);
      expect(vinylDisc).toBeDefined();
      expect(vinylDisc!.attrs?.fill).toBe(palette.faceInk);
      expect(vinylDisc!.attrs?.fill).not.toBe(palette.ink);
      expect(vinylDisc!.attrs?.fillOpacity).toBe(0.78);
      expect(vinylDisc!.attrs?.stroke).toBe(palette.ink);
      expect(vinylLabel?.attrs?.fill).toBe(palette.coral);
    }

    // Full diorama serialization with CSS variables preserves dark-safe face-ink fills and ink borders
    const serialized = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(traderSoloSpec, DIORAMA_CSS_PALETTE, 'dark-props-win'),
    });
    expect(serialized).toContain(
      'x="0" y="0" width="104" height="68" rx="3" fill="var(--il-dio-face-ink, #26221E)" stroke="var(--il-dio-ink, #2C2925)"',
    );
    expect(serialized).toContain(
      'cx="70" cy="13" r="10" fill="var(--il-dio-face-ink, #26221E)" fill-opacity="0.78" stroke="var(--il-dio-ink, #2C2925)"',
    );
    expect(serialized).not.toContain('NaN');
    expect(serialized).not.toContain('undefined');
  });
});
