import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { EpilogueErrorBoundary } from '../src/components/investor-life/EpilogueErrorBoundary.tsx';
import { InvestorLifeArchiveDrawer } from '../src/components/investor-life/InvestorLifeArchiveDrawer.tsx';
import { InvestorLifeAvatarMaker } from '../src/components/investor-life/InvestorLifeAvatarMaker.tsx';
import { InvestorLifeBirthStage } from '../src/components/investor-life/InvestorLifeBirthStage.tsx';
import { InvestorLifeChallengeBanner } from '../src/components/investor-life/InvestorLifeChallengeBanner.tsx';
import { InvestorLifeChallengeComparison } from '../src/components/investor-life/InvestorLifeChallengeComparison.tsx';
import { InvestorLifeChart } from '../src/components/investor-life/InvestorLifeChart.tsx';
import {
  buildNetWorthChartGeometry,
  formatSignedChartDelta,
  stripLeadingAgePrefix,
  transformChartValue,
} from '../src/components/investor-life/investor-life-chart-geometry.js';
import { InvestorLifeDioramaStage } from '../src/components/investor-life/InvestorLifeDioramaSvg.tsx';
import { InvestorLifeDrawer } from '../src/components/investor-life/InvestorLifeDrawer.tsx';
import InvestorLifeEpilogueStage from '../src/components/investor-life/InvestorLifeEpilogueStage.tsx';
import { InvestorLifeEpilogueStats } from '../src/components/investor-life/InvestorLifeEpilogueStats.tsx';
import { InvestorLifeGrowthAlbum } from '../src/components/investor-life/InvestorLifeGrowthAlbum.tsx';
import { InvestorLifeHubPanel } from '../src/components/investor-life/InvestorLifeHubPanel.tsx';
import { InvestorLifeHud } from '../src/components/investor-life/InvestorLifeHud.tsx';
import {
  InvestorLifeChronicleList,
  InvestorLifeCumulativeLedgerPanel,
} from '../src/components/investor-life/InvestorLifeLedgerPanels.tsx';
import InvestorLifePlayingStage from '../src/components/investor-life/InvestorLifePlayingStage.tsx';
import { InvestorLifePortfolioPanel } from '../src/components/investor-life/InvestorLifePortfolioPanel.tsx';
import { resolveSvgNodeReactKey } from '../src/components/investor-life/InvestorLifePortraitSvg.tsx';
import { resolveEpilogueSceneArt } from '../src/lib/investor-life/scene-art.js';
import { resolveRoomCrowdLayout } from '../src/lib/investor-life/diorama-crowd-svg.js';
import { InvestorLifeScenePlate } from '../src/components/investor-life/InvestorLifeScenePlate.tsx';
import {
  buildTurnDeltaBreakdownParts,
  compactBreakdownLabel,
  formatTurnDeltaBreakdown,
} from '../src/components/investor-life/investor-life-ui-helpers.js';
import {
  InvestorLifeResultBeatCard,
  InvestorLifeTurnFeedbackBar,
} from '../src/components/investor-life/InvestorLifeTurnFeedback.tsx';
import {
  buildArchiveRecordFromState,
  migrateLegacyCodexV1,
  readLifeArchive,
} from '../src/lib/investor-life/archive-storage.js';
import {
  AGE_STAGE_LABELS,
  ALBUM_SLOT_LABELS,
  ALBUM_SLOT_ORDER,
  AVATAR_EYE_STYLE_IDS,
  AVATAR_FACE_DETAIL_IDS,
  AVATAR_FACE_DETAIL_OPTIONS,
  AVATAR_GENDER_IDS,
  AVATAR_GENDER_OPTIONS,
  AVATAR_HAIR_IDS,
  AVATAR_HAIR_OPTIONS,
  AVATAR_HAIR_TONE_IDS,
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
  deriveWeatherKind,
  FEMALE_FACE_DETAIL_IDS,
  FEMALE_FACE_DETAIL_OPTIONS,
  FEMALE_HAIR_OPTIONS,
  FEMALE_PREFERRED_HAIR_IDS,
  getAlbumSlotDisplayLabel,
  getFaceDetailOptionsForGender,
  getHairOptionsForGender,
  inferGenderFromHair,
  isCountryId,
  isHistoricUpheavalYear,
  isKoreanWarYear,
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
import { createBirthPreview } from '../src/lib/investor-life/birth-preview.js';
import { buildCharacterNodes as buildLeanCharacterNodes } from '../src/lib/investor-life/diorama-character-svg.js';
import { resolveCountryRoomTheme } from '../src/lib/investor-life/diorama-country-themes.js';
import { buildDioramaFxNodes } from '../src/lib/investor-life/diorama-fx-svg.js';
import {
  deriveHoverPreviewForHubAction,
  deriveStageLocationForEvent,
  deriveStageLocationForHubAction,
  EXTERNAL_STAGE_LOCATION_IDS,
  resolveEventEntryStageParams,
  STAGE_LOCATION_ARIA_LABELS,
  STAGE_LOCATION_IDS,
} from '../src/lib/investor-life/diorama-stage-locations.js';
import { RUNTIME_LIFE_EVENTS } from '../src/lib/investor-life/event-catalog.js';
import {
  buildCharacterNodes,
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
  buildHabitTracePropsNodes,
} from '../src/lib/investor-life/diorama-room-props-svg.js';
import { drawShareCardNetWorthChart } from '../src/lib/investor-life/share-card-chart-canvas.js';
import {
  createEmptyHabitTraces,
  deriveStageReactionFromEventChoice,
  deriveStageReactionFromHubAction,
  deriveStageReactionFromPortfolioPreset,
  getHabitTotalCount,
} from '../src/lib/investor-life/stage-reaction.js';
import type {
  DioramaBubbleIcon,
  DioramaCharacterPose,
  DioramaFxKind,
  DioramaLightingMode,
  DioramaOutfitOverride,
  DioramaStageLocation,
  DioramaVisitorRole,
  StageReactionState,
} from '../src/lib/investor-life/types.js';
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
    expect(AVATAR_HAIR_OPTIONS).toHaveLength(24);
    expect(AVATAR_FACE_DETAIL_OPTIONS).toHaveLength(23);
    expect(MALE_HAIR_OPTIONS).toHaveLength(12);
    expect(FEMALE_HAIR_OPTIONS).toHaveLength(13);
    expect(MALE_FACE_DETAIL_OPTIONS).toHaveLength(14);
    expect(FEMALE_FACE_DETAIL_OPTIONS).toHaveLength(14);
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

    // Maker stage also has generous bleed and collision-free vertical framing (lamp < rod < window < baby crown)
    const makerNodes = buildMakerStageSvgTree(
      { gender: 'male', hair: 'short', faceDetail: 'none' },
      DIORAMA_CSS_PALETTE,
    );
    const makerSvg = serializeSvgTreeToString({
      viewBox: MAKER_STAGE_VIEWBOX,
      width: 220,
      height: 180,
      nodes: makerNodes,
    });
    expect(makerSvg).toContain('x="-160" y="-260" width="540" height="392"');
    expect(makerSvg).toContain('x="-160" y="132" width="540" height="300"');
    const lampNode = makerNodes.find((n) => n.attrs?.['data-il-maker-lamp'] === 'true');
    const rodNode = makerNodes.find((n) => n.attrs?.['data-il-maker-curtain-rod'] === 'true');
    const windowNode = makerNodes.find((n) => n.attrs?.['data-il-maker-window'] === 'true');
    const babyGroup = makerNodes.find(
      (n) => n.tag === 'g' && typeof n.attrs?.transform === 'string' && n.attrs.transform.includes('scale('),
    );
    expect(lampNode && rodNode && windowNode && babyGroup).toBeTruthy();
    const rodY = Number(rodNode!.attrs!.y1);
    const windowBottom = Number(windowNode!.attrs!.y) + Number(windowNode!.attrs!.height);
    const lampYs = String(lampNode!.attrs!.d)
      .match(/[ML]\s*-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)/g)!
      .map((pair) => Number(pair.trim().split(/\s+/).at(-1)));
    const lampBottom = Math.max(...lampYs);
    const transformMatch = String(babyGroup!.attrs!.transform).match(
      /translate\([^,]+,\s*([0-9.]+)\)\s*scale\(([0-9.]+)\)/,
    );
    expect(transformMatch).not.toBeNull();
    const babyPeakY = Number(transformMatch![1]) - 84.3 * Number(transformMatch![2]);
    expect(lampBottom).toBeLessThan(rodY - 4);
    expect(windowBottom).toBeLessThan(babyPeakY - 4);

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
        const preferred = ch.find(
          (c) =>
            c.id === 'continue_calm_pension' ||
            c.id === 'bio_enroll_advanced' ||
            c.id === 'organ_titanium_premium',
        );
        bioState = resolveYearlyChoice(bioState, (preferred ?? ch[0])!.id);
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
    expect(newbornSvg).toContain('scale(1.110)');
    expect(newbornSvg).not.toContain('scale(1.326)');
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

  it('renders all 7 poses, 3 activity outfits, 6 lighting modes, 6 temporary visitors (coexisting with spouse/child), 8 pure-SVG bubble icons & 6 cumulative habit prop tiers', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const adultFamilyState = {
      ...baseState,
      age: 34,
      year: 2017,
      career: 'tech_it' as const,
      housing: 'owner' as const,
      cashMan: 25_000,
      flags: ['married', 'has_child'],
      relationships: [
        {
          id: 'partner' as const,
          name: '지민',
          roleLabel: '배우자',
          closeness: 84,
          metAge: 28,
          status: 'active' as const,
          note: '함께 사는 배우자',
          lastInteractedAge: 34,
        },
        {
          id: 'child' as const,
          name: '하린',
          roleLabel: '자녀',
          closeness: 88,
          metAge: 30,
          status: 'active' as const,
          note: '함께 자라는 자녀',
          lastInteractedAge: 34,
        },
      ],
    };

    const makeReaction = (overrides: Partial<StageReactionState>): StageReactionState => ({
      reactionKey: 'test-key',
      activity: 'celebrate',
      pose: 'stand',
      characterXOffset: 0,
      lighting: 'default',
      visitor: 'none',
      bubbleIcon: 'none',
      summaryTitle: '테스트',
      summaryDetail: '테스트',
      tone: 'positive',
      ...overrides,
    });

    // 1. All 7 poses render distinct, clean SVG
    const poses: readonly DioramaCharacterPose[] = [
      'stand',
      'desk_work',
      'chart_check',
      'workout_lift',
      'greet',
      'rest_mug',
      'celebrate',
    ];
    const poseSvgs = poses.map((pose) => {
      const spec = deriveDioramaSceneFromState(adultFamilyState, {
        reaction: makeReaction({ reactionKey: `pose-${pose}`, pose }),
      });
      return serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_LIGHT_PALETTE, `pose-${pose}`),
      });
    });
    expect(new Set(poseSvgs).size).toBe(poses.length);

    // 2. All 3 activity outfits render distinct SVGs for both genders
    const outfitOverrides: readonly DioramaOutfitOverride[] = [
      'athletic_wear',
      'home_lounge',
      'date_smart',
    ];
    for (const gender of ['male', 'female'] as const) {
      const outfitSvgs = outfitOverrides.map((outfitOverride) => {
        const spec = deriveDioramaSceneFromState(
          {
            ...adultFamilyState,
            profile: {
              ...adultFamilyState.profile,
              avatar: { gender, hair: gender === 'male' ? 'short' : 'bob', faceDetail: 'none' },
            },
          },
          { reaction: makeReaction({ reactionKey: `outfit-${gender}-${outfitOverride}`, outfitOverride }) },
        );
        expect(spec.outfit).toBe(outfitOverride);
        return serializeSvgTreeToString({
          viewBox: DIORAMA_VIEWBOX,
          width: 720,
          height: 480,
          nodes: buildDioramaSvgTree(spec, DIORAMA_LIGHT_PALETTE, `o-${gender}-${outfitOverride}`),
        });
      });
      expect(new Set(outfitSvgs).size).toBe(outfitOverrides.length);
    }

    // 3. All 6 lighting modes generate distinct SVG lighting layers
    const lightings: readonly DioramaLightingMode[] = [
      'night_study',
      'morning_fresh',
      'warm_sunset',
      'screen_glow',
      'cozy_lamp',
      'storm_dim',
    ];
    const lightingSvgs = lightings.map((lighting) => {
      const spec = deriveDioramaSceneFromState(adultFamilyState, {
        reaction: makeReaction({ reactionKey: `light-${lighting}`, lighting }),
      });
      const svg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_LIGHT_PALETTE, `l-${lighting}`),
      });
      expect(svg).toContain(`data-il-lighting-layer="${lighting}"`);
      return svg;
    });
    expect(new Set(lightingSvgs).size).toBe(lightings.length);

    // 4. All 6 visitors render cleanly and coexist safely with cohabiting spouse/child
    const visitors: readonly DioramaVisitorRole[] = [
      'partner_date',
      'friend',
      'mentor',
      'mother',
      'father',
      'adult_child',
    ];
    for (const visitor of visitors) {
      const specWithFamily = deriveDioramaSceneFromState(adultFamilyState, {
        reaction: makeReaction({ reactionKey: `vis-fam-${visitor}`, visitor, pose: 'greet' }),
      });
      const svgFam = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(specWithFamily, DIORAMA_LIGHT_PALETTE, `vf-${visitor}`),
      });
      expect(svgFam).toContain(`data-il-visitor-role="${visitor}"`);
      expect(svgFam).not.toContain('NaN');
      expect(svgFam).not.toContain('undefined');
      expect(svgFam).not.toContain('<text');

      // Also verify solo room visitor rendering (e.g. unmarried partner_date & adult_child)
      const soloSpec = deriveDioramaSceneFromState(
        { ...adultFamilyState, flags: [], relationships: [] },
        { reaction: makeReaction({ reactionKey: `vis-solo-${visitor}`, visitor, pose: 'greet' }) },
      );
      const svgSolo = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(soloSpec, DIORAMA_LIGHT_PALETTE, `vs-${visitor}`),
      });
      expect(svgSolo).toContain(`data-il-visitor-role="${visitor}"`);
      expect(svgSolo).not.toContain('NaN');
    }

    // 5. All 8 bubble icons render pure non-text SVG badges
    const icons: readonly DioramaBubbleIcon[] = [
      'bulb',
      'chart',
      'heart',
      'sweat',
      'tea',
      'sparkle',
      'key',
      'music',
    ];
    const iconSvgs = icons.map((bubbleIcon) => {
      const spec = deriveDioramaSceneFromState(adultFamilyState, {
        reaction: makeReaction({ reactionKey: `icon-${bubbleIcon}`, bubbleIcon }),
      });
      const svg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_LIGHT_PALETTE, `ic-${bubbleIcon}`),
      });
      expect(svg).toContain(`data-il-bubble-icon="${bubbleIcon}"`);
      expect(svg).not.toContain('<text');
      return svg;
    });
    expect(new Set(iconSvgs).size).toBe(icons.length);

    // 6. Cumulative habitTraces props evolve across tiers 0 -> 1 -> 2 -> 3 & persist into snapshots
    const tierCounts = [0, 1, 3, 6] as const;
    const habitSvgs = tierCounts.map((count) => {
      const traces = {
        studyWork: count,
        financeInvest: count,
        fitness: count,
        social: count,
        rest: count,
        home: count,
      };
      const spec = deriveDioramaSceneFromState({
        ...adultFamilyState,
        habitTraces: traces,
      });
      expect(getHabitTotalCount(spec.habitTraces)).toBe(count * 6);
      return serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_LIGHT_PALETTE, `hab-${count}`),
      });
    });
    expect(new Set(habitSvgs).size).toBe(tierCounts.length);

    // Baby stage preserves baby_romper & stand pose even on event micro-reaction
    const babyNext = { ...baseState, age: 2, year: baseState.year + 2, turnCount: 1 };
    const babyReaction = deriveStageReactionFromEventChoice(baseState, babyNext, 1);
    expect(babyReaction.pose).toBe('stand');
    expect(babyReaction.outfitOverride).toBeUndefined();
    const babySpec = deriveDioramaSceneFromState(babyNext, { reaction: babyReaction });
    expect(babySpec.outfit).toBe('baby_romper');
    expect(getHabitTotalCount(createEmptyHabitTraces())).toBe(0);

    // Hub action updates habitTraces and reflects into live snapshots
    const hubStart = {
      ...adultFamilyState,
      turnMode: 'hub' as const,
      currentEvent: null,
      actionsRemaining: 2,
      usedActionIdsThisPeriod: [],
    };
    const afterWorkout = performHubAction(hubStart, 'growth_exercise_health');
    expect(afterWorkout.habitTraces.fitness).toBe(1);
    const workoutReaction = deriveStageReactionFromHubAction(
      hubStart,
      afterWorkout,
      'growth_exercise_health',
      1,
    );
    expect(workoutReaction.outfitOverride).toBe('athletic_wear');
    expect(workoutReaction.pose).toBe('workout_lift');
    expect(afterWorkout.lifeSnapshots?.some((s) => (s.habitTraces?.fitness ?? 0) >= 1)).toBe(true);

    // 7. Dark-mode luminous moon/sun/light cones use p.ochre (not dark-mode muted p.ochreSoft),
    //    crowded cohabiting visitor scenes separate visitor / hero / spouse horizontally,
    //    and senior 76+ suppresses floating cane when pose occupies the right hand.
    const nightReaction = deriveStageReactionFromHubAction(
      hubStart,
      hubStart,
      'career_work_hard',
      101,
    );
    const nightSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(hubStart, { isHub: true, reaction: nightReaction }),
        DIORAMA_CSS_PALETTE,
        'night-css',
      ),
    });
    expect(nightSvg).toContain(`fill="${DIORAMA_CSS_PALETTE.ochre}"`);

    // Tier-3 glowing mood orb (rest) & wall sconce orb (home) stay luminous in dark mode via p.ochre,
    // render outer translucent aura strictly behind an opaque ink-stroked inner orb, and stay absent at tier 2.
    const tier2HabitSpec = deriveDioramaSceneFromState({
      ...adultFamilyState,
      habitTraces: {
        studyWork: 0,
        financeInvest: 0,
        fitness: 0,
        social: 0,
        rest: 5,
        home: 5,
      },
    });
    const tier2Nodes = buildHabitTracePropsNodes(tier2HabitSpec, DIORAMA_CSS_PALETTE);
    const restTier2Group = tier2Nodes.find((n) => n.attrs?.['data-il-habit-prop'] === 'rest-2');
    const homeTier2Group = tier2Nodes.find((n) => n.attrs?.['data-il-habit-prop'] === 'home-2');
    expect(restTier2Group).toBeDefined();
    expect(homeTier2Group).toBeDefined();
    expect(
      (restTier2Group!.children ?? []).filter(
        (ch) => ch.tag === 'circle' && ch.attrs?.cx === 688 && ch.attrs?.cy === 344,
      ),
    ).toHaveLength(0);
    expect(
      (homeTier2Group!.children ?? []).filter(
        (ch) => ch.tag === 'circle' && ch.attrs?.cx === 23 && ch.attrs?.cy === 170,
      ),
    ).toHaveLength(0);

    const luminousHabitSpec = deriveDioramaSceneFromState({
      ...adultFamilyState,
      habitTraces: {
        studyWork: 0,
        financeInvest: 0,
        fitness: 0,
        social: 0,
        rest: 6,
        home: 6,
      },
    });
    for (const palette of [DIORAMA_LIGHT_PALETTE, DIORAMA_CSS_PALETTE]) {
      const habitNodes = buildHabitTracePropsNodes(luminousHabitSpec, palette);
      const restGroup = habitNodes.find((n) => n.attrs?.['data-il-habit-prop'] === 'rest-3');
      const homeGroup = habitNodes.find((n) => n.attrs?.['data-il-habit-prop'] === 'home-3');
      expect(restGroup).toBeDefined();
      expect(homeGroup).toBeDefined();

      const restGlowCircles = (restGroup!.children ?? []).filter(
        (ch) => ch.tag === 'circle' && ch.attrs?.cx === 688 && ch.attrs?.cy === 344,
      );
      expect(restGlowCircles).toHaveLength(2);
      // Paint order matters: outer aura (r=15) MUST precede opaque inner orb (r=10) so aura sits behind ink stroke
      const [restAura, restOrb] = restGlowCircles;
      expect(restAura?.attrs?.r).toBe(15);
      expect(restAura?.attrs?.fill).toBe(palette.ochre);
      expect(restAura?.attrs?.fill).not.toBe(palette.ochreSoft);
      expect(Number(restAura?.attrs?.fillOpacity)).toBeGreaterThan(0);
      expect(Number(restAura?.attrs?.fillOpacity)).toBeLessThan(0.5);
      expect(restOrb?.attrs?.r).toBe(10);
      expect(restOrb?.attrs?.fill).toBe(palette.ochre);
      expect(restOrb?.attrs?.fill).not.toBe(palette.ochreSoft);
      expect(restOrb?.attrs?.fillOpacity).toBeUndefined();
      expect(restOrb?.attrs?.stroke).toBe(palette.ink);

      const homeGlowCircles = (homeGroup!.children ?? []).filter(
        (ch) => ch.tag === 'circle' && ch.attrs?.cx === 23 && ch.attrs?.cy === 170,
      );
      expect(homeGlowCircles).toHaveLength(2);
      const [homeAura, homeOrb] = homeGlowCircles;
      expect(homeAura?.attrs?.r).toBe(12);
      expect(homeAura?.attrs?.fill).toBe(palette.ochre);
      expect(homeAura?.attrs?.fill).not.toBe(palette.ochreSoft);
      expect(Number(homeAura?.attrs?.fillOpacity)).toBeGreaterThan(0);
      expect(Number(homeAura?.attrs?.fillOpacity)).toBeLessThan(0.5);
      expect(homeOrb?.attrs?.r).toBe(8);
      expect(homeOrb?.attrs?.fill).toBe(palette.ochre);
      expect(homeOrb?.attrs?.fill).not.toBe(palette.ochreSoft);
      expect(homeOrb?.attrs?.fillOpacity).toBeUndefined();
      expect(homeOrb?.attrs?.stroke).toBe(palette.ink);
    }

    const luminousFullSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(luminousHabitSpec, DIORAMA_CSS_PALETTE, 'luminous-habit'),
    });
    expect(luminousFullSvg).toContain(
      `<circle cx="688" cy="344" r="15" fill="${DIORAMA_CSS_PALETTE.ochre}" fill-opacity="0.22"/>` +
        `<circle cx="688" cy="344" r="10" fill="${DIORAMA_CSS_PALETTE.ochre}" stroke="${DIORAMA_CSS_PALETTE.ink}" stroke-width="1.35"/>`,
    );
    expect(luminousFullSvg).toContain(
      `<circle cx="23" cy="170" r="12" fill="${DIORAMA_CSS_PALETTE.ochre}" fill-opacity="0.2"/>` +
        `<circle cx="23" cy="170" r="8" fill="${DIORAMA_CSS_PALETTE.ochre}" stroke="${DIORAMA_CSS_PALETTE.ink}" stroke-width="1.3"/>`,
    );

    const crowdedVisitorReaction = deriveStageReactionFromHubAction(
      hubStart,
      hubStart,
      'rel_hangout_friend',
      102,
    );
    const crowdedSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(hubStart, { isHub: true, reaction: crowdedVisitorReaction }),
        DIORAMA_LIGHT_PALETTE,
        'crowded-vis',
      ),
    });
    expect(crowdedSvg).toContain('translate(208, 408)');
    expect(crowdedSvg).toContain('translate(316, 408)');
    expect(crowdedSvg).toContain('translate(426, 408)');
    expect(crowdedSvg).toContain('translate(520, 412)');

    const senior78State = { ...hubStart, age: 78, year: 2061, bioAugmentLevel: 0 };
    const seniorStandSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(senior78State, { isHub: true, reaction: null }),
        DIORAMA_LIGHT_PALETTE,
        'sen-stand',
      ),
    });
    const seniorWorkoutSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(senior78State, { isHub: true, reaction: workoutReaction }),
        DIORAMA_LIGHT_PALETTE,
        'sen-workout',
      ),
    });
    const canePath = 'M 20 -20 C 20 -25 25 -25 25 -20 L 25 -1';
    expect(seniorStandSvg.split(canePath).length - 1).toBe(2); // hero + senior spouse
    expect(seniorWorkoutSvg.split(canePath).length - 1).toBe(1); // spouse only; hero lifting dumbbells drops cane

    // Lighting transitions remount the lighting <g> via distinct React keys so il-lighting-fade replays cleanly
    const nightKey = resolveSvgNodeReactKey(
      { tag: 'g', attrs: { 'data-il-lighting-layer': 'night_study' } },
      'd-12',
    );
    const sunsetKey = resolveSvgNodeReactKey(
      { tag: 'g', attrs: { 'data-il-lighting-layer': 'warm_sunset' } },
      'd-12',
    );
    expect(nightKey).not.toBe(sunsetKey);
    expect(nightKey).toContain('night_study');
    expect(sunsetKey).toContain('warm_sunset');
    expect(
      resolveSvgNodeReactKey({ tag: 'g', attrs: { 'data-il-reaction-key': 'hub-1' } }, 'd-20'),
    ).toBe('d-20-hub-1');

    // Direct buildCharacterNodes exported from diorama-svg-builder defaults to dynamic pose hooks,
    // while lean diorama-character-svg without pose hooks keeps senior cane aligned with rendered stand arms
    const directDynamicSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: [
        buildCharacterNodes(
          {
            avatar: { gender: 'male', hair: 'parted', faceDetail: 'glasses' },
            age: 78,
            ageStage: 'senior',
            outfit: 'senior_cardigan',
            mood: 'joy',
            bioAugmentLevel: 0,
            x: 340,
            y: 408,
            pose: 'celebrate',
            bubbleIcon: 'sparkle',
          },
          DIORAMA_LIGHT_PALETTE,
        ),
      ],
    });
    expect(directDynamicSvg).toContain('data-il-bubble-icon="sparkle"');
    expect(directDynamicSvg).not.toContain(canePath);

    const leanNoHooksSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: [
        buildLeanCharacterNodes(
          {
            avatar: { gender: 'male', hair: 'parted', faceDetail: 'glasses' },
            age: 78,
            ageStage: 'senior',
            outfit: 'senior_cardigan',
            mood: 'joy',
            bioAugmentLevel: 0,
            x: 340,
            y: 408,
            pose: 'celebrate',
            bubbleIcon: 'sparkle',
          },
          DIORAMA_LIGHT_PALETTE,
        ),
      ],
    });
    expect(leanNoHooksSvg).not.toContain('data-il-bubble-icon');
    expect(leanNoHooksSvg).toContain(canePath);
  });

  it('keeps dark-mode lampshades, fixtures, screen_glow, whiteboard, penthouse rest-3 aura spacing, and partner_date hearts collision-free', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const penthouseSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 42,
      year: 2024,
      career: 'startup_founder',
      housing: 'owner',
      cashMan: 150_000,
      habitTraces: { studyWork: 7, financeInvest: 7, fitness: 7, social: 7, rest: 7, home: 7 },
      relationships: [],
    });
    expect(penthouseSpec.roomTier).toBe('penthouse_estate');

    const penthouseCozySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...penthouseSpec,
          reaction: {
            reactionKey: 'pent-cozy',
            activity: 'rest_tea',
            pose: 'rest_mug',
            characterXOffset: 72,
            lighting: 'cozy_lamp',
            visitor: 'none',
            bubbleIcon: 'tea',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'positive',
          },
        },
        DIORAMA_CSS_PALETTE,
        'pent-cozy',
      ),
    });

    // Penthouse chandelier bulbs use luminous p.ochre, lampshades use dedicated p.lamp (not dark muddy p.ochreSoft),
    // cozy_lamp cone starts cleanly at y=32 under the chandelier bar, and whiteboard uses p.cardSurface (not stark p.paperWhite).
    expect(penthouseCozySvg).toContain(`cx="360" cy="31" r="7.5" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
    expect(penthouseCozySvg).toContain(`d="M 2 44 L 12 14 L 32 14 L 42 44 Z" fill="${DIORAMA_CSS_PALETTE.lamp}"`);
    expect(penthouseCozySvg).toContain(`d="M 20 324 L 29 318 L 31 326 Z" fill="${DIORAMA_CSS_PALETTE.lamp}"`);
    expect(penthouseCozySvg).toContain(`d="M 334 32 L 386 32 L 538 438 L 182 438 Z"`);
    expect(penthouseCozySvg).toContain(
      `<g transform="translate(46, 166)"><rect x="0" y="0" width="100" height="52" rx="2" fill="${DIORAMA_CSS_PALETTE.cardSurface}"`,
    );
    // Penthouse terracotta monstera pot (556 + 100 = 656) keeps >= 15px separation from rest-3 aura left edge (688 - 15 = 673)
    expect(penthouseCozySvg).toContain('d="M 58 138 L 100 138 L 93 180 L 65 180 Z"');
    expect(penthouseCozySvg).toContain('cx="688" cy="344" r="15"');

    // Monitor-centered screen_glow uses luminous mid-tone p.sage & p.slate without obscuring wall frames (y <= 218)
    const screenGlowSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...penthouseSpec,
          reaction: {
            reactionKey: 'scr-glow',
            activity: 'finance_chart',
            pose: 'chart_check',
            characterXOffset: -84,
            lighting: 'screen_glow',
            visitor: 'none',
            bubbleIcon: 'chart',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'neutral',
          },
        },
        DIORAMA_CSS_PALETTE,
        'scr-glow',
      ),
    });
    expect(screenGlowSvg).toContain(
      '<g data-il-lighting-layer="screen_glow"><g data-il-amb-glow="true"><ellipse cx="116" cy="286" rx="86" ry="42" fill="url(#scr-glow-screen-halo)" fill-opacity="0.84"/><ellipse cx="122" cy="332" rx="92" ry="34" fill="url(#scr-glow-screen-halo)" fill-opacity="0.64"/></g></g>',
    );
    expect(screenGlowSvg).toContain(
      `<radialGradient id="scr-glow-screen-halo" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${DIORAMA_CSS_PALETTE.sage}" stop-opacity="0.3"/><stop offset="52%" stop-color="${DIORAMA_CSS_PALETTE.slate}" stop-opacity="0.14"/>`,
    );

    // Dark-mode Polaroids, study-3 top book, rest-2 candle, and rest_mug avoid stark p.paperWhite glare,
    // and speech-bubble inner icon strokes use p.faceInk (not pale dark-mode p.ink) for crisp contrast.
    expect(penthouseCozySvg).toContain(
      `<g transform="translate(674, 114) rotate(-5)"><rect x="0" y="0" width="24" height="28" rx="1.5" fill="${DIORAMA_CSS_PALETTE.cardSurface}"`,
    );
    expect(penthouseCozySvg).toContain(
      `<rect x="10" y="350" width="18" height="8" rx="1.2" fill="${DIORAMA_CSS_PALETTE.cardSurface}"`,
    );
    expect(penthouseCozySvg).toContain(
      `<rect x="678" y="404" width="14" height="16" rx="2" fill="${DIORAMA_CSS_PALETTE.cardSurface}"`,
    );
    expect(penthouseCozySvg).toContain(
      `<rect x="15.2" y="-30.5" width="7.4" height="8.2" rx="1.5" fill="${DIORAMA_CSS_PALETTE.cardSurface}"`,
    );
    expect(penthouseCozySvg).toContain(
      `d="M 3.6 0.2 C 6.2 0.2 6.2 3.2 3.4 3.2" fill="none" stroke="${DIORAMA_CSS_PALETTE.faceInk}"`,
    );

    // Verify music & key bubble icons use p.faceInk strokes inside light bubble fill (dark-mode legibility)
    for (const icon of ['music', 'key', 'bulb'] as const) {
      const iconSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          {
            ...penthouseSpec,
            reaction: {
              reactionKey: `icon-${icon}`,
              activity: icon === 'key' ? 'home_milestone' : icon === 'bulb' ? 'study_focus' : 'social_visit',
              pose: 'greet',
              characterXOffset: 0,
              lighting: icon === 'bulb' ? 'night_study' : 'default',
              visitor: 'none',
              bubbleIcon: icon,
              summaryTitle: '',
              summaryDetail: '',
              tone: 'positive',
            },
          },
          DIORAMA_CSS_PALETTE,
          `icon-${icon}`,
        ),
      });
      expect(iconSvg).toContain(`data-il-bubble-icon="${icon}"`);
      expect(iconSvg).toContain(`stroke="${DIORAMA_CSS_PALETTE.faceInk}"`);
      if (icon === 'bulb') {
        expect(iconSvg).toContain('M 42 316 L 194 316 L 234 426 L 16 426 Z');
      }
    }

    // bio_sanctuary dome shifts left to translate(546, 224) for 17px separation from rest-3 aura,
    // and its ceiling ring & desk orb use p.lamp / p.skyBio instead of stark p.paperWhite.
    const bioSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 88,
      year: 2075,
      career: 'retired',
      housing: 'owner',
      cashMan: 120_000,
      bioAugmentLevel: 2,
      habitTraces: { studyWork: 7, financeInvest: 7, fitness: 7, social: 7, rest: 7, home: 7 },
    });
    expect(bioSpec.roomTier).toBe('bio_sanctuary');
    const bioSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(bioSpec, DIORAMA_CSS_PALETTE, 'bio-check'),
    });
    expect(bioSvg).toContain('<g transform="translate(546, 224)">');
    expect(bioSvg).toContain(`cx="360" cy="30" rx="46" ry="7" fill="${DIORAMA_CSS_PALETTE.lamp}"`);
    expect(bioSvg).toContain(`cx="116" cy="38" r="12" fill="${DIORAMA_CSS_PALETTE.skyBio}"`);

    // Strained room floor envelopes use p.cardSurface (no dark-mode glaring white rectangles)
    const strainedSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        { ...penthouseSpec, isStrainedRoom: true },
        DIORAMA_CSS_PALETTE,
        'strained-check',
      ),
    });
    expect(strainedSvg).toContain(
      `<g transform="translate(138, 412)"><rect x="0" y="8" width="32" height="20" rx="1.5" fill="${DIORAMA_CSS_PALETTE.cardSurface}"`,
    );

    // partner_date floating hearts sit on partner's upper-right (470, 268), clear of protagonist's icon bubble
    const dateSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...penthouseSpec,
          hasPartnerInHome: false,
          reaction: {
            reactionKey: 'date-1',
            activity: 'social_date',
            pose: 'greet',
            characterXOffset: -24,
            lighting: 'warm_sunset',
            visitor: 'partner_date',
            bubbleIcon: 'heart',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'positive',
          },
        },
        DIORAMA_CSS_PALETTE,
        'date-1',
      ),
    });
    expect(dateSvg).toContain('translate(474, 268)');
    expect(dateSvg).not.toContain('translate(386, 274)');

    // CSS file defines --il-dio-lamp and --il-reaction-positive in both :root and .dark
    const cssPath = fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url));
    const cssSource = fs.readFileSync(cssPath, 'utf-8');
    const darkIdx = cssSource.indexOf('.dark {');
    expect(darkIdx).toBeGreaterThan(0);
    expect(cssSource.slice(0, darkIdx)).toContain('--il-dio-lamp:');
    expect(cssSource.slice(darkIdx)).toContain('--il-dio-lamp:');
    expect(cssSource.slice(0, darkIdx)).toContain('--il-reaction-positive:');
    expect(cssSource.slice(darkIdx)).toContain('--il-reaction-positive:');
  });

  it('maintains 4-person crowded-room wave arm clearance, symmetric partner_date outer waves, and dark-mode piggy/sun visibility', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const baseSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 35,
        year: 2018,
        housing: 'owner',
        career: 'tech_it',
        flags: ['married', 'has_child'],
      },
      { isHub: true },
    );

    // 1. 4-person crowded room: zero overlap even for worst-case female wide hairs (ponytail +33 / twin_tails ±30.5) & teen child (bob -25 * 0.93)
    const crowdedSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...baseSpec,
          seed: 2,
          avatar: { gender: 'female', hair: 'twin_tails', faceDetail: 'blush' },
          partnerGender: 'female',
          partnerHair: 'ponytail',
          hasPartnerInHome: true,
          hasYoungChild: true,
          childAge: 16,
          reaction: {
            reactionKey: 'crowd-wave',
            activity: 'social_visit',
            pose: 'greet',
            characterXOffset: 32,
            lighting: 'cozy_lamp',
            visitor: 'friend',
            bubbleIcon: 'music',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'positive',
          },
        },
        DIORAMA_CSS_PALETTE,
        'crowd-wave',
      ),
    });
    expect(crowdedSvg).toContain('translate(208, 408) scale(1.600)');
    expect(crowdedSvg).toContain('translate(316, 408) scale(1.700)');
    expect(crowdedSvg).toContain('translate(426, 408) scale(1.620)');
    expect(crowdedSvg).toContain('translate(520, 412) scale(1.451)');
    expect(crowdedSvg).toContain('M 23.8 -46.2 Q 25.4 -43.4 24.0 -40.5');
    // Geometric clearance checks using true worst-case hair/wave/bubble extents across all 18 hairs
    const visitorWaveRight = 208 + 25.4 * 1.6;
    const visitorPonytailRight = 208 + 33 * 1.6;
    const heroTwinTailsLeft = 316 - 30.5 * 1.7;
    const heroWaveRight = 316 + 25.4 * 1.7;
    const heroBubbleRight = 316 + 34.8 * 1.7;
    const partnerTwinTailsLeft = 426 - 30.5 * 1.62;
    const partnerPonytailRight = 426 + 33 * 1.62;
    const teenBobLeft = 520 - 25 * (1.56 * 0.93);
    expect(heroTwinTailsLeft - visitorWaveRight).toBeGreaterThanOrEqual(15);
    expect(heroTwinTailsLeft - visitorPonytailRight).toBeGreaterThan(0);
    expect(partnerTwinTailsLeft - heroWaveRight).toBeGreaterThanOrEqual(17);
    expect(partnerTwinTailsLeft - heroBubbleRight).toBeGreaterThan(0);
    expect(teenBobLeft - partnerPonytailRight).toBeGreaterThan(0);

    // 1b. 3-person midlife family & single-parent visitor/date never stack or overlap characters
    const midlifeFamilySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...baseSpec,
          seed: 2,
          avatar: { gender: 'female', hair: 'ponytail', faceDetail: 'blush' },
          partnerGender: 'female',
          partnerHair: 'ponytail',
          hasPartnerInHome: true,
          hasYoungChild: true,
          childAge: 16,
          reaction: null,
        },
        DIORAMA_CSS_PALETTE,
        'midlife-3p',
      ),
    });
    expect(midlifeFamilySvg).toContain('translate(290, 408) scale(1.900)');
    expect(midlifeFamilySvg).toContain('translate(408, 408) scale(1.780)');
    expect(midlifeFamilySvg).toContain('translate(508, 412) scale(1.507)');
    expect(508 - 25 * (1.62 * 0.93) - (408 + 33 * 1.78)).toBeGreaterThan(0);

    const singleParentDateSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...baseSpec,
          seed: 2,
          hasPartnerInHome: false,
          hasYoungChild: true,
          childAge: 15,
          reaction: {
            reactionKey: 'sp-date',
            activity: 'social_date',
            pose: 'greet',
            characterXOffset: -24,
            lighting: 'warm_sunset',
            visitor: 'partner_date',
            bubbleIcon: 'heart',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'positive',
          },
        },
        DIORAMA_CSS_PALETTE,
        'sp-date',
      ),
    });
    expect(singleParentDateSvg).toContain('translate(408, 408) scale(1.780)');
    expect(singleParentDateSvg).toContain('translate(508, 412) scale(1.507)');

    const singleParentVisitorSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...baseSpec,
          seed: 2,
          hasPartnerInHome: false,
          hasYoungChild: true,
          childAge: 15,
          reaction: {
            reactionKey: 'sp-friend',
            activity: 'social_visit',
            pose: 'greet',
            characterXOffset: 36,
            lighting: 'cozy_lamp',
            visitor: 'friend',
            bubbleIcon: 'music',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'positive',
          },
        },
        DIORAMA_CSS_PALETTE,
        'sp-friend',
      ),
    });
    expect(singleParentVisitorSvg).toContain('translate(224, 408) scale(1.720)');
    expect(singleParentVisitorSvg).toContain('translate(346, 408) scale(1.840)');
    expect(singleParentVisitorSvg).toContain('translate(468, 412) scale(1.507)');

    // 2. Solo partner_date: protagonist greets with outer LEFT hand while partner greets with outer RIGHT hand
    const soloDateSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...baseSpec,
          hasPartnerInHome: false,
          hasYoungChild: false,
          reaction: {
            reactionKey: 'solo-date',
            activity: 'social_date',
            pose: 'greet',
            characterXOffset: -24,
            lighting: 'warm_sunset',
            visitor: 'partner_date',
            bubbleIcon: 'heart',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'positive',
          },
        },
        DIORAMA_CSS_PALETTE,
        'solo-date',
      ),
    });
    expect(soloDateSvg).toContain('M -23.8 -46.2 Q -25.4 -43.4 -24.0 -40.5');
    expect(soloDateSvg).toContain('M 23.8 -46.2 Q 25.4 -43.4 24.0 -40.5');

    // 3. Dark-mode child piggy bank (cardSurface body) uses palette.ink for slot/eye, and suns/top block use palette.ochre
    const childSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...baseSpec,
          age: 11,
          ageStage: 'child',
          hasSavingHabit: false,
          hasPartnerInHome: false,
          hasYoungChild: false,
          stanceId: 'balanced',
          housing: 'parents',
          netWorthMan: 200,
        },
        DIORAMA_CSS_PALETTE,
        'child-dark-vis',
      ),
    });
    expect(childSvg).toContain(`cx="96" cy="43" r="1.6" fill="${DIORAMA_CSS_PALETTE.ink}"`);
    expect(childSvg).toContain(`cx="64" cy="20" r="7" fill="${DIORAMA_CSS_PALETTE.ochre}"`);

    // 4. UI RSI Cycle 2 architectural depth: woven rug inner stitch trim, ambient pendant glow,
    //    dark-mode-safe faceInk baseboard shadow, cloud-clear right-pane glass sheen & hanok layering
    expect(childSvg).toContain('stroke-dasharray="4 4"');
    expect(childSvg).toContain(`cx="360" cy="44" rx="24" ry="6" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
    expect(childSvg).toContain(
      `y1="350" x2="1420" y2="350" stroke="${DIORAMA_CSS_PALETTE.faceInk}"`,
    );
    expect(childSvg).toContain(`x1="374" y1="84" x2="394" y2="104" stroke="${DIORAMA_CSS_PALETTE.paperWhite}"`);

    const hanokSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...baseSpec,
          year: 1901,
          age: 0,
          ageStage: 'baby',
          eraWindow: 'hanok_1900',
          roomTier: 'hanok_floor',
          hasPartnerInHome: false,
          hasYoungChild: false,
          housing: 'parents',
          netWorthMan: 27,
        },
        DIORAMA_CSS_PALETTE,
        'hanok-layer-vis',
      ),
    });
    // Hanok pendant lantern renders AFTER ceiling wooden beam (never sliced by beam) & cabinet has opaque backing
    const hanokBeamIdx = hanokSvg.indexOf('y="24" width="2120" height="18"');
    const hanokLanternIdx = hanokSvg.indexOf('x="344" y="20" width="32" height="26"');
    expect(hanokBeamIdx).toBeGreaterThan(-1);
    expect(hanokLanternIdx).toBeGreaterThan(hanokBeamIdx);
    expect(hanokSvg).toContain(`x="0" y="44" width="122" height="68" rx="2" fill="${DIORAMA_CSS_PALETTE.wallAlt}"`);

    const makerNurserySvg = serializeSvgTreeToString({
      viewBox: MAKER_STAGE_VIEWBOX,
      width: 220,
      height: 180,
      nodes: buildMakerStageSvgTree(
        { gender: 'female', hair: 'short', faceDetail: 'none' },
        DIORAMA_CSS_PALETTE,
      ),
    });
    expect(makerNurserySvg).toContain('stroke-dasharray="3 3"');
    expect(makerNurserySvg).toContain(`cx="110" cy="14" rx="12" ry="3" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
    expect(makerNurserySvg).toContain(
      `y1="134.5" x2="780" y2="134.5" stroke="${DIORAMA_CSS_PALETTE.faceInk}"`,
    );
  });

  it('locks UI RSI Cycle 3 penthouse architecture, night skyline windows, pre-1956 hanok shelf, and CSS budget headroom', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    // 1. Penthouse estate: zero vertical wall molding collisions, refined crown & wainscot rail,
    //    quarter-pane panoramic mullions, curtain clear of floor lamp (x=552 < 558), outer globe halos,
    //    wide secondary cozy_lamp wash, and warm floor-lamp evening cone
    const penthouseBase = deriveDioramaSceneFromState({
      ...baseState,
      age: 52,
      year: 2024,
      housing: 'owner',
      career: 'startup_founder',
      cashMan: 60_000,
      usStockMan: 60_000,
      homeValueMan: 120_000,
      habitTraces: { studyWork: 8, financeInvest: 8, fitness: 7, social: 7, rest: 7, home: 7 },
      relationships: [],
    });
    expect(penthouseBase.roomTier).toBe('penthouse_estate');

    const penthouseCozySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...penthouseBase,
          reaction: {
            reactionKey: 'c3-pent-cozy',
            activity: 'rest_tea',
            pose: 'rest_mug',
            characterXOffset: 0,
            lighting: 'cozy_lamp',
            visitor: 'none',
            bubbleIcon: 'none',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'positive',
          },
        },
        DIORAMA_CSS_PALETTE,
        'c3-pent-cozy',
      ),
    });

    // Colliding vertical rectangles x=32..158 and x=562..688 are gone
    expect(penthouseCozySvg).not.toContain('x="32" y="58" width="126" height="234"');
    expect(penthouseCozySvg).not.toContain('x="562" y="58" width="126" height="234"');
    // Horizontal crown molding + secondary wainscot rail present
    expect(penthouseCozySvg).toContain('x="-700" y="42" width="2120" height="8"');
    expect(penthouseCozySvg).toContain('y1="313" x2="1420" y2="313"');
    // Panoramic window (x=176, w=368): quarter-pane mullions at 268 & 452, rod stops at 554 (< lamp shade x=558)
    expect(penthouseCozySvg).toContain('x1="268" y1="66" x2="268" y2="236"');
    expect(penthouseCozySvg).toContain('x1="452" y1="66" x2="452" y2="236"');
    expect(penthouseCozySvg).toContain('x1="166" y1="58" x2="554" y2="58"');
    // Outer chandelier globe halos + wide secondary chandelier wash + floor lamp evening cone
    expect(penthouseCozySvg).toContain(`cx="320" cy="34" rx="15" ry="4.5" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
    expect(penthouseCozySvg).toContain(`cx="400" cy="34" rx="15" ry="4.5" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
    expect(penthouseCozySvg).toContain('d="M 304 32 L 416 32 L 584 438 L 136 438 Z"');
    expect(penthouseCozySvg).toContain('d="M 6 44 L 38 44 L 52 178 L -8 178 Z"');

    // 2. Night study skyline towers emit warm lit building windows & Namsan Tower coral beacon (Seoul skyline)
    const nightSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...penthouseBase,
          windowRegion: 'seoul',
          reaction: {
            reactionKey: 'c3-night',
            activity: 'study_focus',
            pose: 'stand',
            characterXOffset: 0,
            lighting: 'night_study',
            visitor: 'none',
            bubbleIcon: 'none',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'neutral',
          },
        },
        DIORAMA_CSS_PALETTE,
        'c3-night',
      ),
    });
    expect(nightSvg).toContain(`width="4.5" height="5.5" rx="0.8" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
    expect(nightSvg).toContain(`r="10" fill="${DIORAMA_CSS_PALETTE.coral}" fill-opacity="0.24"`);

    // 3. Pre-1956 solo hanok room uses traditional moon jar & scroll shelf instead of modern LP vinyl disc
    const hanokSoloSpec = deriveDioramaSceneFromState({
      ...baseState,
      year: 1918,
      age: 11,
      housing: 'parents',
      career: 'student',
      cashMan: 80,
      relationships: [],
    });
    const hanokSoloSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(hanokSoloSpec, DIORAMA_CSS_PALETTE, 'c3-hanok-solo'),
    });
    expect(hanokSoloSvg).toContain(`cx="62" cy="14" rx="11" ry="10" fill="${DIORAMA_CSS_PALETTE.cardSurface}"`);
    expect(hanokSoloSvg).not.toContain(`cx="70" cy="13" r="10" fill="${DIORAMA_CSS_PALETTE.faceInk}"`);

    // 4. growth_1975 apartment windows emit warm ochre glow at night instead of dark ochreSoft holes
    const growth75NightSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...penthouseBase,
          year: 1984,
          eraWindow: 'growth_1975',
          roomTier: 'warm_home',
          reaction: {
            reactionKey: 'c3-g75-night',
            activity: 'study_focus',
            pose: 'stand',
            characterXOffset: 0,
            lighting: 'night_study',
            visitor: 'none',
            bubbleIcon: 'none',
            summaryTitle: '',
            summaryDetail: '',
            tone: 'neutral',
          },
        },
        DIORAMA_CSS_PALETTE,
        'c3-g75-night',
      ),
    });
    expect(growth75NightSvg).toContain(
      `width="6" height="7" fill="${DIORAMA_CSS_PALETTE.ochre}" fill-opacity="0.86"`,
    );

    // 5. investor-life.css stays cleanly below the 800-line ceiling with valid ::before/::after zero-flicker lock
    const cssPath = fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url));
    const cssRaw = fs.readFileSync(cssPath, 'utf-8');
    const cssLineCount = cssRaw.split(/\r?\n/).length;
    expect(cssLineCount).toBeLessThanOrEqual(750);
    expect(cssRaw).not.toContain(':is(*, *::before, *::after)');
    expect(cssRaw).toContain("html[data-il-phase][data-theme-switching='true'] *::before");
    expect(cssRaw).toContain("html[data-il-phase][data-theme-switching='true'] *::after");
  });

  it('locks chart negative-debt zero-line/log ticks, deduplicated age milestone labels, and challenge comparison debt/fallback invariants', () => {
    const extractTicks = (html: string) =>
      [...html.matchAll(/text-anchor="end"[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]);

    const pt = (
      age: number,
      year: number,
      netWorthMan: number,
      baselineNetWorthMan: number,
      regime: 'expansion' | 'crash' | 'sideways',
      milestoneLabel?: string,
    ) => ({
      age,
      year,
      netWorthMan,
      baselineNetWorthMan,
      financialAssetsMan: netWorthMan,
      homeEquityMan: 0,
      regime,
      ...(milestoneLabel ? { milestoneLabel } : {}),
    });

    // 1. Linear scale bankruptcy retains 0원 baseline & strips redundant leading age prefix
    const linearDebtHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChart, {
        birthTierShortLabel: '중위',
        history: [
          pt(0, 1985, 50, 50, 'expansion'),
          pt(40, 2025, -25000, 25000, 'crash', '40세 파산'),
          pt(60, 2045, -50000, 40000, 'sideways', '60세 은퇴'),
        ],
      }),
    );
    expect(extractTicks(linearDebtHtml)).toContain('0원');
    expect(extractTicks(linearDebtHtml)).toContain('-5억');
    expect(linearDebtHtml).toContain('stroke="var(--border-strong)"');
    expect(linearDebtHtml).not.toContain('60</span>세</span><span class="break-keep">60세 은퇴');
    expect(linearDebtHtml).toContain('60</span>세</span><span class="break-keep">은퇴</span>');

    // 2. Log scale with debt preserves both negative trough tick and 20억 peak tick
    const logDebtHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChart, {
        birthTierShortLabel: '중위',
        history: [
          pt(0, 1985, 50, 50, 'expansion'),
          pt(30, 2015, -5000, 15000, 'crash'),
          pt(60, 2045, 200000, 45000, 'expansion'),
        ],
      }),
    );
    const logTicks = extractTicks(logDebtHtml);
    expect(logTicks).toContain('-5,000만');
    expect(logTicks).toContain('0원');
    expect(logTicks).toContain('20억');

    // 3. ChallengeComparison standalone fallback portrait, honest debt bars & debt verdict copy
    const { profile, nextRngState } = generateBirthProfile(20260401);
    let ended = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    for (let step = 0; step < 220 && ended.phase === 'playing'; step += 1) {
      if (ended.turnMode === 'hub') ended = advanceLifeYears(ended);
      else if (ended.currentEvent) {
        const ch = getVisibleChoices(ended.currentEvent, ended, ended.currentMarket);
        ended = resolveYearlyChoice(ended, ch[0]!.id);
      }
    }
    const baseResult = ended.result!;
    const debtChallenge = {
      kind: 'investor_life' as const,
      seed: 20260401,
      lifeAxis: 'crisis_survivor' as const,
      wealthBand: 'debt' as const,
      finalAge: 65,
      finalNetWorthMan: -50000,
      topPercentile: 96,
    };

    const bothDebtHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChallengeComparison, {
        challenge: debtChallenge,
        myResult: { ...baseResult, finalNetWorthMan: -20000 },
        birthYear: 1985,
      }),
    );
    expect(bothDebtHtml).toContain('il-challenge-comp-my-portrait');
    expect(bothDebtHtml).toContain('친구보다 순자산 손실이 3억 원 적었습니다.');
    const bothDebtBars = [...bothDebtHtml.matchAll(/width:(\d+)%/g)].map((m) => Number(m[1]));
    expect(bothDebtBars).toEqual([100, 40]);

    const mixedSignHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChallengeComparison, {
        challenge: debtChallenge,
        myResult: { ...baseResult, finalNetWorthMan: 10000 },
        birthYear: 1985,
      }),
    );
    const mixedBars = [...mixedSignHtml.matchAll(/width:(\d+)%/g)].map((m) => Number(m[1]));
    expect(mixedBars[1]).toBe(100);
  });

  it('locks UI RSI Cycle 4 era skylines (market_1945/industrial_1956/bio_2056), debt share-card zero-line, boundary steppers, flush chronicle & pinned result beat', async () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const nightReaction: StageReactionState = {
      reactionKey: 'c4-night',
      activity: 'study_focus',
      pose: 'stand',
      characterXOffset: 0,
      lighting: 'night_study',
      visitor: 'none',
      bubbleIcon: 'none',
      summaryTitle: '',
      summaryDetail: '',
      tone: 'neutral',
    };

    // 1. market_1945: zero duplicate coral sun in day OR night, warm stall lights & lantern glow at night
    for (const isNight of [false, true]) {
      const spec = deriveDioramaSceneFromState(
        { ...baseState, year: 1948, age: 30, housing: 'parents', career: 'sme_office' },
        { reaction: isNight ? nightReaction : null },
      );
      expect(spec.eraWindow).toBe('market_1945');
      const svg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_CSS_PALETTE, `c4-m45-${isNight}`),
      });
      expect(svg).not.toContain(`r="16" fill="${DIORAMA_CSS_PALETTE.coralSoft}"`);
      if (isNight) {
        expect(svg).toContain(`width="4.5" height="5.5" rx="0.8" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
        expect(svg).toContain(`r="3.2" fill="${DIORAMA_CSS_PALETTE.coral}"`);
        // Night stall windows stay strictly clear of the center vertical wooden mullion (x=360)
        const litWinXs = [
          ...svg.matchAll(/<rect x="([0-9.]+)" y="[0-9.]+" width="4\.5" height="5\.5"/g),
        ].map((m) => Number(m[1]));
        expect(litWinXs).toHaveLength(5);
        expect(litWinXs.every((wx) => wx + 4.5 <= 358 || wx >= 362)).toBe(true);
      }
    }

    // 2. industrial_1956: smoke stays strictly left of center mullion (clear of right-pane sheen) & night shift windows illuminate
    const indNightSpec = deriveDioramaSceneFromState(
      { ...baseState, year: 1966, age: 34, housing: 'monthly_rent', career: 'sme_office' },
      { reaction: nightReaction },
    );
    expect(indNightSpec.eraWindow).toBe('industrial_1956');
    const indNightSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(indNightSpec, DIORAMA_CSS_PALETTE, 'c4-ind56-night'),
    });
    expect(indNightSvg).toContain('stroke-opacity="0.38"');
    expect(indNightSvg).toContain(`width="4.5" height="5.5" rx="0.8" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
    // Smoke end-x at sx(0.46) = 214 + 292*0.46 = 348.3 (clean breathing room left of center mullion 360 & sheen 374)
    expect(indNightSvg).toContain('348.3 ');

    // 3. bio_2056: architectural biodomes with ribs/highlights/glow strictly inside dome contours (zero roof protrusion)
    const bioBaseState = {
      ...baseState,
      year: 2082,
      age: 102,
      housing: 'owner' as const,
      career: 'retired' as const,
      bioAugmentLevel: 2,
      cashMan: 90_000,
      homeValueMan: 80_000,
    };
    const bioDaySpec = deriveDioramaSceneFromState(bioBaseState, { reaction: null });
    const bioNightSpec = deriveDioramaSceneFromState(bioBaseState, { reaction: nightReaction });
    expect(bioNightSpec.eraWindow).toBe('bio_2056');
    const bioDaySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(bioDaySpec, DIORAMA_CSS_PALETTE, 'c4-bio56-day'),
    });
    const bioNightSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(bioNightSpec, DIORAMA_CSS_PALETTE, 'c4-bio56-night'),
    });
    expect(bioNightSvg).not.toContain(`r="30" fill="${DIORAMA_CSS_PALETTE.sageSoft}"`);
    expect(bioNightSvg).not.toContain(`r="10" fill="${DIORAMA_CSS_PALETTE.paperWhite}"`);
    expect(bioNightSvg).toContain(`r="7" fill="${DIORAMA_CSS_PALETTE.sage}"`);
    expect(bioNightSvg).toContain(`width="4.5" height="5.5" rx="0.8" fill="${DIORAMA_CSS_PALETTE.ochre}"`);
    // Exact cubic Bezier dome apex checks for panoramic window (y=66, h=170):
    // Left dome apex = 66 + 170*0.625 = 172.25; Center dome apex = 66 + 170*0.505 = 151.85
    const leftRibY1 = Number(bioDaySvg.match(/<line x1="264\.3" y1="([0-9.]+)"/)?.[1] ?? '0');
    expect(leftRibY1).toBeGreaterThan(172.25);
    const centerRibMatches = [...bioDaySvg.matchAll(/Q [0-9.]+ [0-9.]+ 389\.4 ([0-9.]+)/g)].map((m) =>
      Number(m[1]),
    );
    expect(centerRibMatches).toHaveLength(2);
    expect(Math.min(...centerRibMatches)).toBeGreaterThan(151.85);
    const nightGlowCy = Number(bioNightSvg.match(/cx="389\.4" cy="([0-9.]+)" r="7"/)?.[1] ?? '0');
    expect(nightGlowCy - 7).toBeGreaterThan(151.85);

    // 4. Share card PNG canvas guarantees 0원 baseline, crimson debt wash & terminal anchor never overwritten by milestone dot
    let ended = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    for (let step = 0; step < 220 && ended.phase === 'playing'; step += 1) {
      if (ended.turnMode === 'hub') ended = advanceLifeYears(ended);
      else if (ended.currentEvent) {
        const ch = getVisibleChoices(ended.currentEvent, ended, ended.currentMarket);
        ended = resolveYearlyChoice(ended, ch[0]!.id);
      }
    }
    const debtEnded = {
      ...ended,
      netWorthHistory: [
        { age: 0, year: 1983, netWorthMan: 50, baselineNetWorthMan: 50, financialAssetsMan: 50, homeEquityMan: 0, regime: 'expansion' as const },
        { age: 35, year: 2018, netWorthMan: -35000, baselineNetWorthMan: 22000, financialAssetsMan: -35000, homeEquityMan: 0, regime: 'crash' as const, milestoneLabel: '35세 파산' },
        { age: 65, year: 2048, netWorthMan: -12000, baselineNetWorthMan: 40000, financialAssetsMan: -12000, homeEquityMan: 0, regime: 'sideways' as const, milestoneLabel: '65세 은퇴' },
      ],
      result: { ...ended.result!, finalNetWorthMan: -12000 },
    };
    const drawnTexts: string[] = [];
    const fillStylesUsed: string[] = [];
    const chartDotFills: Array<{ r: number; color: string }> = [];
    let lastArcRadius = 0;
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      beginPath: () => {
        lastArcRadius = 0;
      },
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      rect: () => {},
      clip: () => {},
      quadraticCurveTo: () => {},
      arc: (_x: number, _y: number, r: number) => {
        lastArcRadius = r;
      },
      fill: () => {
        if (typeof mockCtx.fillStyle === 'string') {
          fillStylesUsed.push(mockCtx.fillStyle);
          if (lastArcRadius === 3.2 || lastArcRadius === 3.8) {
            chartDotFills.push({ r: lastArcRadius, color: mockCtx.fillStyle });
          }
        }
      },
      stroke: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      fillText: (t: string) => drawnTexts.push(t),
      setLineDash: () => {},
      measureText: (t: string) => ({ width: t.length * 7 }),
      drawImage: () => {},
    };
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => mockCtx,
        toDataURL: () => 'data:image/png;base64,c4debt',
      }),
      fonts: { ready: Promise.resolve() },
    });
    vi.stubGlobal('Image', undefined);
    try {
      const url = await renderInvestorLifeCardPngDataUrl({
        state: debtEnded,
        shareUrl: 'https://roundfolio.net/investor-life',
      });
      expect(url).toBe('data:image/png;base64,c4debt');
      expect(drawnTexts).toContain('0원');
      expect(drawnTexts).toContain('-3.5억');
      // Deficit region below 0원 uses crimson pressure tint (not positive coral)
      expect(fillStylesUsed.some((s) => s.includes('200, 62, 77'))).toBe(true);
      // Interior milestone dot (35세) drawn first (#141413), terminal dot (65세, despite also having milestoneLabel) drawn last in crimson #C83E4D
      expect(chartDotFills).toEqual([
        { r: 3.2, color: '#141413' },
        { r: 3.8, color: '#C83E4D' },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }

    // 5. Hub '부채 감소' green tone beats highlighted coral, preset-only Portfolio panel (no +/- sliders or duplicate housing buttons), uniform chronicle & all-breakpoint scrollable Result Beat
    const repayTileHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeHubPanel, {
        simState: { ...baseState, age: 28, turnMode: 'hub', actionsRemaining: 1 },
        deck: {
          primaryTiles: [
            {
              action: {
                id: 'assets_repay_debt',
                axis: 'assets',
                label: '대출 중도 상환',
                subtitle: '이자 부담 줄이기',
              },
              shortTitle: '대출 중도 상환',
              shortSub: '이자 부담을 줄이고 신용을 높입니다',
              shortTag: '부채 감소',
              category: 'money',
              categoryLabel: '돈',
              role: 'defense',
              roleLabel: '방어',
              riskHint: '파산 방어',
              highlighted: true,
            },
          ],
          overflowActions: [],
          relationActions: [],
        },
        stageReaction: null,
        isAutoAdvancing: false,
        lifeChapterLabel: '사회 초년',
        confirmRestart: false,
        onSetConfirmRestart: () => {},
        onRunAction: () => {},
        onFlushAutoAdvance: () => {},
        onRestart: () => {},
      }),
    );
    expect(repayTileHtml).toContain('text-[var(--semantic-benefit)]">부채 감소</span>');
    expect(repayTileHtml).toContain('data-testid="il-hub-market-strip"');
    expect(repayTileHtml).toContain('data-hub-role="defense"');
    expect(repayTileHtml).toContain('회 선택');
    expect(repayTileHtml).not.toContain('il-hub-skip-advance');
    expect(repayTileHtml).not.toContain('il-hub-more-toggle');
    expect(repayTileHtml).not.toContain('1개 더 선택');

    const portfolioHtml = renderToStaticMarkup(
      React.createElement(InvestorLifePortfolioPanel, {
        simState: {
          ...baseState,
          age: 28,
          housing: 'monthly_rent',
          allocation: { cashPct: 100, krStockPct: 0, usStockPct: 0, highRiskPct: 0 },
        },
        inMobileSheet: true,
        onApplyPreset: () => {},
      }),
    );
    expect(portfolioHtml).toContain('data-testid="il-preset-');
    expect(portfolioHtml).toContain('주거 상태');
    expect(portfolioHtml).not.toContain('data-testid="il-alloc-inc-cashPct"');
    expect(portfolioHtml).not.toContain('data-testid="il-alloc-dec-krStockPct"');
    expect(portfolioHtml).not.toContain('data-testid="il-quick-buy-home"');

    const underwaterOwnerHtml = renderToStaticMarkup(
      React.createElement(InvestorLifePortfolioPanel, {
        simState: {
          ...baseState,
          age: 38,
          housing: 'owner',
          homeValueMan: 30000,
          mortgageDebtMan: 35000,
        },
        inMobileSheet: true,
        onApplyPreset: () => {},
      }),
    );
    expect(underwaterOwnerHtml).toContain('총 부채');
    expect(underwaterOwnerHtml).toContain('text-[var(--semantic-pressure)]">-3억 5,000만 원</dd>');

    const chronicleHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChronicleList, {
        chronicle: [
          {
            age: 20,
            year: 2003,
            eventId: 'ev1',
            eventTitle: '첫 출근',
            choiceLabel: '입사',
            outcomeText: '첫 출근 완료',
            netWorthMan: 10000,
            isMilestone: true,
            milestoneTag: '첫 출근',
            statDeltas: { career: 2, literacy: 0, happiness: 1, health: 0 },
          },
          {
            age: 19,
            year: 2002,
            eventId: 'ev0',
            eventTitle: '준비',
            choiceLabel: '공부',
            outcomeText: '준비 완료',
            netWorthMan: 9000,
            isMilestone: false,
            statDeltas: { career: 1, literacy: 2, happiness: 0, health: 0 },
          },
        ],
      }),
    );
    expect(chronicleHtml.match(/border-l-2 px-2\.5/g)).toHaveLength(2);

    const beatHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeResultBeatCard, {
        beat: {
          age: 35,
          fromAge: 35,
          toAge: 37,
          year: 2018,
          fromYear: 2018,
          toYear: 2020,
          yearsElapsed: 2,
          eventTitle: '위기 분기',
          headlineTag: '위기 분기',
          choiceLabel: '분할 매수',
          outcomeText: '긴 결과 문장입니다.',
          tone: 'positive',
          netWorthDeltaMan: 5000,
          statDeltas: { career: 2, literacy: 4, happiness: 0, health: 0 },
        },
        getStatDisplay: (k) => ({ label: k, shortLabel: k }),
        onDismiss: () => {},
      }),
    );
    expect(beatHtml).toContain('data-il-beat-scroll="true"');
    expect(beatHtml).toContain('data-il-beat-actions="true"');
    expect(beatHtml).toContain('max-h-full');
    expect(beatHtml).not.toContain('lg:overflow-visible');
  });

  it('locks UI RSI Cycle 5 era skylines (hanok_1900/growth_1975/crisis_1997/modern_2010/future_ai_2027), dark night sky, event atmospheres, avatar maker, challenge banner, epilogue stats & odd ledger balance', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const mkReaction = (lighting: DioramaLightingMode, key: string): StageReactionState => ({
      reactionKey: key,
      activity: 'study_focus',
      pose: 'stand',
      characterXOffset: 0,
      lighting,
      visitor: 'none',
      bubbleIcon: 'none',
      summaryTitle: '',
      summaryDetail: '',
      tone: 'neutral',
    });

    // 1. Dedicated dark-safe --il-dio-sky-night token + investor-life.css trimmed comfortably below 700 lines
    const cssPath = fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url));
    const cssRaw = fs.readFileSync(cssPath, 'utf-8');
    expect(cssRaw.split(/\r?\n/).length).toBeLessThanOrEqual(700);
    expect(cssRaw).toContain('--il-dio-sky-night: #324150;');
    expect(cssRaw).toContain('--il-dio-sky-night: #151e28;');
    expect(DIORAMA_CSS_PALETTE.skyNight).toContain('--il-dio-sky-night');

    // 2. hanok_1900: sunset sun sits strictly inside top-right lattice bay (no slice at x=433 or y=122.7), night changhoji windows clear of mullions, cozy_lamp starts flush at y=46
    const hanokSunsetSpec = deriveDioramaSceneFromState(
      { ...baseState, year: 1918, age: 24, housing: 'parents', career: 'sme_office', cashMan: 200 },
      { atmosphere: 'milestone', reaction: mkReaction('warm_sunset', 'c5-h-sun') },
    );
    const hanokSunsetSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(hanokSunsetSpec, DIORAMA_CSS_PALETTE, 'c5-h-sun'),
    });
    const sunsetSunMatch = hanokSunsetSvg.match(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="([0-9.]+)" fill="var\(--il-dio-paper/);
    expect(sunsetSunMatch).not.toBeNull();
    const [sunCx, sunCy, sunR] = [Number(sunsetSunMatch![1]), Number(sunsetSunMatch![2]), Number(sunsetSunMatch![3])];
    expect(sunCx - sunR).toBeGreaterThan(433);
    expect(sunCy + sunR).toBeLessThan(122.7);

    const hanokNightSpec = deriveDioramaSceneFromState(
      { ...baseState, year: 1918, age: 24, housing: 'parents', career: 'sme_office', cashMan: 200 },
      { reaction: mkReaction('night_study', 'c5-h-night') },
    );
    const hanokNightSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(hanokNightSpec, DIORAMA_CSS_PALETTE, 'c5-h-night'),
    });
    expect(hanokNightSvg).toContain(`fill="${DIORAMA_CSS_PALETTE.skyNight}"`);
    const hanokNightWinXs = [
      ...hanokNightSvg.matchAll(/<rect x="([0-9.]+)" y="[0-9.]+" width="4\.5" height="5\.5"/g),
    ].map((m) => Number(m[1]));
    expect(hanokNightWinXs).toHaveLength(4);
    for (const wx of hanokNightWinXs) {
      for (const mullion of [287, 360, 433]) {
        expect(wx + 4.5 <= mullion - 2 || wx >= mullion + 2).toBe(true);
      }
    }
    const hanokCozySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(
          { ...baseState, year: 1918, age: 24, housing: 'parents', career: 'sme_office', cashMan: 200 },
          { reaction: mkReaction('cozy_lamp', 'c5-h-cozy') },
        ),
        DIORAMA_CSS_PALETTE,
        'c5-h-cozy',
      ),
    });
    expect(hanokCozySvg).toContain('d="M 334 46 L 386 46 L 538 438 L 182 438 Z"');
    // hanok_1900 clear cloud sits strictly inside top-left lattice bay (240..282 < 287) & left roof clears y=177.3 horizontal lattice bar
    const hanokClearSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({
          ...baseState,
          year: 1918,
          age: 24,
          housing: 'parents',
          career: 'sme_office',
          cashMan: 200,
          currentMarket: { ...baseState.currentMarket, regime: 'expansion' },
        }),
        DIORAMA_CSS_PALETTE,
        'c5-h-clear',
      ),
    });
    expect(hanokClearSvg).toContain('M 240 108 C 247 97 268 97 275 108 C 282 108 282 118 272 118 L 240 118 Z');
    expect(hanokClearSvg).toContain('Q 298.7 180.3');

    // bio_sanctuary cozy_lamp starts flush at y=37 directly under the green oval lamp (cy=30, ry=7)
    const bioCozySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(
          {
            ...baseState,
            year: 2070,
            age: 98,
            housing: 'owner',
            career: 'retired',
            bioAugmentLevel: 2,
            cashMan: 120_000,
            homeValueMan: 100_000,
          },
          { reaction: mkReaction('cozy_lamp', 'c5-bio-cozy') },
        ),
        DIORAMA_CSS_PALETTE,
        'c5-bio-cozy',
      ),
    });
    expect(bioCozySvg).toContain('d="M 334 37 L 386 37 L 538 438 L 182 438 Z"');

    // crisis_1997 standard window: 63-building spire sits at sx(0.62)=395, clear of glass sheen (x=374..394 & y<=94)
    const c97StdSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({
          ...baseState,
          currentRegion: 'seoul_other',
          year: 1998,
          age: 34,
          housing: 'owner',
          career: 'tech_it',
          cashMan: 8000,
          homeValueMan: 25_000,
        }),
        DIORAMA_CSS_PALETTE,
        'c5-c97-std',
      ),
    });
    expect(c97StdSvg).toContain('x1="395" y1="105.7" x2="395" y2="96.7"');

    // 3. growth_1975: daytime windows use dark-safe paperWhite (zero muddy ochreSoft holes) & night illuminates back blocks
    const g75DaySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({
          ...baseState,
          year: 1984,
          age: 30,
          housing: 'jeonse',
          career: 'conglomerate',
          cashMan: 12000,
        }),
        DIORAMA_CSS_PALETTE,
        'c5-g75-day',
      ),
    });
    expect(g75DaySvg).toContain(`width="6" height="7" fill="${DIORAMA_CSS_PALETTE.paperWhite}" fill-opacity="0.48"`);
    expect(g75DaySvg).not.toContain(`width="6" height="7" fill="${DIORAMA_CSS_PALETTE.ochreSoft}"`);

    // 4. Panoramic crisis_1997, modern_2010 & future_ai_2027: night stars & building lights strictly clear of 0.25/0.50/0.75 mullions (268/360/452) and curtains (198..522), plus full-width panoramic storm rain
    for (const eraCase of [
      { year: 1998, era: 'crisis_1997', minWins: 8 },
      { year: 2018, era: 'modern_2010', minWins: 5 },
      { year: 2038, era: 'future_ai_2027', minWins: 7 },
    ]) {
      const phState = {
        ...baseState,
        year: eraCase.year,
        age: 46,
        housing: 'owner' as const,
        career: 'tech_it' as const,
        cashMan: 110_000,
        homeValueMan: 100_000,
      };
      const nightSpec = deriveDioramaSceneFromState(phState, {
        reaction: mkReaction('night_study', `c5-${eraCase.era}-night`),
      });
      expect(nightSpec.eraWindow).toBe(eraCase.era);
      expect(nightSpec.roomTier).toBe('penthouse_estate');
      const nightSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(nightSpec, DIORAMA_CSS_PALETTE, `c5-${eraCase.era}-night`),
      });
      // Night stars (r between 1.3 and 1.7) clear of quarter/center mullions (268, 360, 452)
      const starCxs = [
        ...nightSvg.matchAll(/<circle cx="([0-9.]+)" cy="(?:88|90|92|106)" r="1\.[3467]"/g),
      ].map((m) => Number(m[1]));
      expect(starCxs).toHaveLength(4);
      for (const sx of starCxs) {
        for (const mullion of [268, 360, 452]) {
          expect(Math.abs(sx - mullion)).toBeGreaterThanOrEqual(8);
        }
      }
      // Building lit windows clear of panoramic mullions & curtains
      const litRects = [
        ...nightSvg.matchAll(/<rect x="([0-9.]+)" y="[0-9.]+" width="(3|4|4\.5)" height="5\.5"/g),
      ].map((m) => ({ x: Number(m[1]), w: Number(m[2]) }));
      expect(litRects.length).toBeGreaterThanOrEqual(eraCase.minWins);
      for (const r of litRects) {
        expect(r.x).toBeGreaterThanOrEqual(200);
        expect(r.x + r.w).toBeLessThanOrEqual(520);
        for (const mullion of [268, 360, 452]) {
          expect(r.x + r.w <= mullion - 2 || r.x >= mullion + 2).toBe(true);
        }
      }

      // Panoramic storm rain reaches across the right quarter (>= 490)
      const stormSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState(phState, {
            atmosphere: 'crisis',
            reaction: mkReaction('storm_dim', `c5-${eraCase.era}-storm`),
          }),
          DIORAMA_CSS_PALETTE,
          `c5-${eraCase.era}-storm`,
        ),
      });
      const rainX1s = [
        ...stormSvg.matchAll(/<line x1="([0-9.]+)" y1="[0-9.]+" x2="[0-9.]+" y2="[0-9.]+" stroke="var\(--il-dio-ink-soft[^"]*" stroke-width="1\.45"/g),
      ].map((m) => Number(m[1]));
      expect(rainX1s).toHaveLength(10);
      expect(Math.max(...rainX1s)).toBeGreaterThanOrEqual(500);
    }

    // 5. Avatar Maker clear button + Challenge Banner deficit pressure tone + Epilogue Stats relative-scaled bars + Odd Ledger Grid balance + Event Atmosphere contrast
    const makerWithNameHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeAvatarMaker, {
        avatar: { gender: 'female', hair: 'short', faceDetail: 'none' },
        customName: '서연',
        mode: 'entry',
        onChangeAvatar: () => {},
        onChangeCustomName: () => {},
      }),
    );
    expect(makerWithNameHtml).toContain('data-testid="il-name-clear-btn"');
    expect(makerWithNameHtml).toContain('h-7 w-7');
    expect(makerWithNameHtml).toContain('data-il-maker-controls="true" class="border-x border-b border-[var(--il-dio-floor-line)]');
    const makerEmptyHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeAvatarMaker, {
        avatar: { gender: 'male', hair: 'short', faceDetail: 'none' },
        customName: '',
        mode: 'entry',
        onChangeAvatar: () => {},
        onChangeCustomName: () => {},
      }),
    );
    expect(makerEmptyHtml).not.toContain('data-testid="il-name-clear-btn"');

    const deficitBannerHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChallengeBanner, {
        challenge: {
          kind: 'investor_life',
          seed: 20260401,
          lifeAxis: 'crisis_survivor',
          wealthBand: 'debt',
          finalAge: 62,
          finalNetWorthMan: -24000,
          topPercentile: 92,
        },
        birthYear: 1983,
        birthCityLabel: '경기 용인시',
        birthTierShortLabel: '상위 6~20%',
      }),
    );
    expect(deficitBannerHtml).toContain('data-testid="il-challenge-target-nw"');
    expect(deficitBannerHtml).toContain('text-[var(--semantic-pressure)]');
    // data-il-challenge-sub MUST only wrap the mobile-only subtitle, never the sm:block target net worth readout
    expect(deficitBannerHtml).toContain(
      'data-il-challenge-sub="true" class="text-[11px] font-medium text-[var(--ink-muted)] sm:hidden"',
    );
    expect(deficitBannerHtml.indexOf('data-testid="il-challenge-target-nw"')).toBeLessThan(
      deficitBannerHtml.indexOf('data-il-challenge-sub="true"'),
    );

    const epilogueStatsHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeEpilogueStats, {
        activeTierStats: {
          birthTier: 'upper',
          birthTierLabel: '상위 6~20%',
          mode: 'baseline',
          minLiveThreshold: 30,
          totalCompletions: 0,
          avgLifespanAge: 82.9,
          retired60SharePct: 20,
          cyberLongevitySharePct: 17,
          wealthBands: [
            { key: 'debt', label: '부채 적자 구간', count: 19, sharePct: 19 },
            { key: 'over_10eok', label: '10억 원 이상', count: 24, sharePct: 24 },
          ],
          lifeAxes: [
            { key: 'compound_investor', label: '장기 복리 투자', count: 24, sharePct: 24 },
            { key: 'entrepreneur_builder', label: '창업과 사업 도전', count: 2, sharePct: 2 },
          ],
        },
        displayedLifeAxes: [
          { key: 'compound_investor', label: '장기 복리 투자', count: 24, sharePct: 24 },
          { key: 'entrepreneur_builder', label: '창업과 사업 도전', count: 2, sharePct: 2 },
        ],
        result: {
          finalAge: 84,
          finalYear: 2067,
          finalNetWorthMan: 150_000,
          peakNetWorthMan: 180_000,
          endReason: 'natural_passing',
          turnCount: 30,
          estimatedTopPercentile: 10,
          peerComparisonLine: '비교 문장',
          butterflyEffects: [],
          keyMilestones: [],
          openEnding: {
            title: '결말',
            subtitle: '부제',
            paragraphs: ['본문'],
            legacyLine: '유산',
            lifespanLabel: '84세 완주',
            wealthBand: 'over_10eok',
            lifeAxis: 'entrepreneur_builder',
            lifeAxisLabel: '창업과 사업 도전',
          },
        } as never,
        recordStatus: 'idle',
        archive: { version: 2, records: [] },
        archiveOpen: false,
        onRecordAnonymousStats: () => {},
        onToggleArchive: () => {},
      }),
    );
    const barPcts = [...epilogueStatsHtml.matchAll(/data-bar-pct="(\d+)"/g)].map((m) => Number(m[1]));
    expect(Math.max(...barPcts)).toBeGreaterThanOrEqual(90);
    expect(epilogueStatsHtml.match(/data-il-stat-mine="true"/g)).toHaveLength(2);
    expect(epilogueStatsHtml).toContain('var(--il-dio-ink-soft)');
    // Uniform border-l-2 baseline alignment across all distribution rows (zero -mx-2 negative bleed)
    expect(epilogueStatsHtml).not.toContain('-mx-2');
    expect(epilogueStatsHtml.match(/border-l-2 pl-2\.5 pr-2/g)).toHaveLength(4);

    // Edge cases: all-0% buckets and single-100% bucket produce valid 0..100 widths with zero NaN
    const edgeStatsHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeEpilogueStats, {
        activeTierStats: {
          birthTier: 'upper',
          birthTierLabel: '상위 6~20%',
          mode: 'live',
          minLiveThreshold: 30,
          totalCompletions: 1,
          avgLifespanAge: 84,
          retired60SharePct: 0,
          cyberLongevitySharePct: 0,
          wealthBands: [
            { key: 'debt', label: '부채 적자 구간', count: 0, sharePct: 0 },
            { key: 'over_10eok', label: '10억 원 이상', count: 1, sharePct: 100 },
          ],
          lifeAxes: [
            { key: 'compound_investor', label: '장기 복리 투자', count: 0, sharePct: 0 },
            { key: 'entrepreneur_builder', label: '창업과 사업 도전', count: 0, sharePct: 0 },
          ],
        },
        displayedLifeAxes: [
          { key: 'compound_investor', label: '장기 복리 투자', count: 0, sharePct: 0 },
          { key: 'entrepreneur_builder', label: '창업과 사업 도전', count: 0, sharePct: 0 },
        ],
        result: {
          finalAge: 84,
          finalYear: 2067,
          finalNetWorthMan: 150_000,
          peakNetWorthMan: 180_000,
          endReason: 'natural_passing',
          turnCount: 30,
          estimatedTopPercentile: 10,
          peerComparisonLine: '비교 문장',
          butterflyEffects: [],
          keyMilestones: [],
          openEnding: {
            title: '결말',
            subtitle: '부제',
            paragraphs: ['본문'],
            legacyLine: '유산',
            lifespanLabel: '84세 완주',
            wealthBand: 'over_10eok',
            lifeAxis: 'entrepreneur_builder',
            lifeAxisLabel: '창업과 사업 도전',
          },
        } as never,
        recordStatus: 'idle',
        archive: { version: 2, records: [] },
        archiveOpen: false,
        onRecordAnonymousStats: () => {},
        onToggleArchive: () => {},
      }),
    );
    expect(edgeStatsHtml).not.toContain('NaN');
    expect(edgeStatsHtml).toContain('data-bar-pct="100"');
    expect(edgeStatsHtml).toContain('data-bar-pct="0"');

    // Odd ledger moneyMetrics (3 items) & odd statMetrics (3 items) apply balanced col-span-2 rows
    const oddLedgerHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeCumulativeLedgerPanel, {
        simState: {
          ...baseState,
          age: 25,
          ledger: {
            ...baseState.ledger,
            choiceCashFlowMan: 1500,
            marketCompoundGainMan: 900,
            choiceIncomeDeltaMan: 400,
            choiceLivingCostDeltaMan: 0,
            choiceStatTotals: { career: 5, literacy: 4, happiness: 3, health: 0 },
          },
        },
        showStatusAxes: false,
      }),
    );
    expect(oddLedgerHtml).toContain('col-span-2 flex items-baseline justify-between gap-3');
    expect(oddLedgerHtml).toContain('col-span-2 border-t border-[var(--border-hairline)] pt-1');

    // Event card atmosphere differentiation (milestone opening vs crisis) with uniform choice bookmark nibs
    const milestonePlayHtml = renderToStaticMarkup(
      React.createElement(InvestorLifePlayingStage, {
        simState: baseState,
        pendingBeat: null,
        stageReaction: null,
        isAutoAdvancing: false,
        onDismissBeat: () => {},
        onChoose: () => {},
        onRunHubAction: () => {},
        onFlushAutoAdvance: () => {},
        onApplyPreset: () => {},
        onRestart: () => {},
      }),
    );
    expect(milestonePlayHtml).toContain('data-il-stage-tone="milestone"');
    expect(milestonePlayHtml).toContain('data-il-atmosphere-rule="milestone"');
    expect(milestonePlayHtml).toContain('data-il-choice-nib="true"');

    const crisisPlayHtml = renderToStaticMarkup(
      React.createElement(InvestorLifePlayingStage, {
        simState: {
          ...baseState,
          currentEvent: baseState.currentEvent
            ? { ...baseState.currentEvent, id: 'market_2008_gfc_crash', isCrisisSubStep: true }
            : null,
        },
        pendingBeat: null,
        stageReaction: null,
        isAutoAdvancing: false,
        onDismissBeat: () => {},
        onChoose: () => {},
        onRunHubAction: () => {},
        onFlushAutoAdvance: () => {},
        onApplyPreset: () => {},
        onRestart: () => {},
      }),
    );
    expect(crisisPlayHtml).toContain('data-il-stage-tone="crisis"');
    expect(crisisPlayHtml).toContain('data-il-atmosphere-rule="crisis"');
  });

  it('locks UI RSI Cycle 6 diorama poses/outfits/props/workspaces, warm scene plate, epilogue monograph spread, birth CSS unclamping & birth chunk isolation', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const mkReaction = (overrides: Partial<StageReactionState> = {}): StageReactionState => ({
      reactionKey: 'c6-r',
      activity: 'study_focus',
      pose: 'stand',
      characterXOffset: 0,
      lighting: 'default',
      visitor: 'none',
      bubbleIcon: 'none',
      summaryTitle: '',
      summaryDetail: '',
      tone: 'neutral',
      ...overrides,
    });

    // 1. desk_work right arm & hand stay strictly outside torso silhouette (x > 13.5), rest_mug adds ochre rim band, workout_lift & celebrate clear ears/aura
    const deskWorkSpec = deriveDioramaSceneFromState(
      { ...baseState, age: 34, year: 2017, career: 'fulltime_trader', housing: 'owner', cashMan: 30_000 },
      { reaction: mkReaction({ pose: 'desk_work', bubbleIcon: 'bulb' }) },
    );
    const deskWorkSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(deskWorkSpec, DIORAMA_CSS_PALETTE, 'c6-desk'),
    });
    expect(deskWorkSvg).toContain('cx="17.8" cy="-20.2" r="2.4"');
    // Triple-monitor mounting arm crossbar (y=45, right stem x=119) connects all 3 trading monitors solidly while clearing strained stress cups (x>=123, y>=48)
    expect(deskWorkSvg).toContain('x1="27" y1="45" x2="119" y2="45"');
    // Adult desk starts at x=40 (4px clear of study-3 lamp shade x<=36) & ends at x=194 (flush with night_study beam, +10px clear of 4P left visitor)
    expect(deskWorkSvg).toContain('<g transform="translate(40, 258)"><rect x="0" y="58" width="154" height="12"');

    // Strained freelancer desk shifts pencil cup (x=100..118) cleanly clear of stress cups (x=123..152)
    const strainedFreelancerSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        {
          ...deriveDioramaSceneFromState({
            ...baseState,
            age: 34,
            year: 2022,
            career: 'freelancer',
            housing: 'jeonse',
            cashMan: 8_000,
          }),
          isStrainedRoom: true,
        },
        DIORAMA_CSS_PALETTE,
        'c6-free-strained',
      ),
    });
    expect(strainedFreelancerSvg).toContain('x="100" y="34" width="18" height="24"');
    expect(strainedFreelancerSvg).toContain('M 123 48 L 125 58 L 134 58 L 136 48 Z');

    // 2. home_lounge stripe 1 uses high-contrast p.sage (not dark-blending p.sageSoft), rest_mug shows ochre rim band, workout_lift & celebrate clear ears & bio aura
    const loungeSpec = deriveDioramaSceneFromState(
      { ...baseState, age: 36, year: 2019, career: 'conglomerate', housing: 'jeonse', cashMan: 10_000 },
      { reaction: mkReaction({ pose: 'rest_mug', outfitOverride: 'home_lounge', bubbleIcon: 'tea' }) },
    );
    const loungeSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(loungeSpec, DIORAMA_CSS_PALETTE, 'c6-lounge'),
    });
    expect(loungeSvg).toContain(`x1="-11.5" y1="-22" x2="11.5" y2="-22" stroke="${DIORAMA_CSS_PALETTE.sage}"`);
    expect(loungeSvg).toContain(`x1="16.6" y1="-27.4" x2="21.2" y2="-27.4" stroke="${DIORAMA_CSS_PALETTE.ochre}"`);

    const workoutSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(
          { ...baseState, age: 36, year: 2019, career: 'tech_it', housing: 'owner', cashMan: 20_000 },
          { reaction: mkReaction({ pose: 'workout_lift', outfitOverride: 'athletic_wear', bubbleIcon: 'sweat' }) },
        ),
        DIORAMA_CSS_PALETTE,
        'c6-workout',
      ),
    });
    expect(workoutSvg).toContain('x="19.2" y="-50.2" width="3" height="7.4"');

    const celebSpec = deriveDioramaSceneFromState(
      { ...baseState, age: 36, year: 2019, career: 'tech_it', housing: 'owner', cashMan: 20_000 },
      { reaction: mkReaction({ pose: 'celebrate', bubbleIcon: 'sparkle' }) },
    );
    const celebSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(celebSpec, DIORAMA_CSS_PALETTE, 'c6-celeb'),
    });
    expect(celebSvg).toContain('cx="25.2" cy="-54.5" r="2.6"');
    expect(celebSvg).toContain('M -24 -64.1 L -24 -60.9 M -25.6 -62.5 L -22.4 -62.5');
    expect(celebSvg).toContain('M 24 -64.1 L 24 -60.9 M 22.4 -62.5 L 25.6 -62.5');

    // 3. bio_longevity bubble lifts strictly outside lv3 outer aura ring (r=34) & partner_date hearts lift outside partner aura
    const bioBubbleSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 104,
        year: 2068,
        career: 'retired',
        housing: 'owner',
        bioAugmentLevel: 3,
        cashMan: 50_000,
        flags: ['married'],
        relationships: [
          {
            id: 'partner',
            name: '지민',
            roleLabel: '배우자',
            closeness: 90,
            metAge: 28,
            status: 'active',
            note: '배우자',
            lastInteractedAge: 104,
          },
        ],
      },
      { reaction: mkReaction({ pose: 'chart_check', visitor: 'partner_date', bubbleIcon: 'chart' }) },
    );
    const bioBubbleSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(bioBubbleSpec, DIORAMA_CSS_PALETTE, 'c6-bio'),
    });
    expect(bioBubbleSvg).toContain('<g transform="translate(2, -13)"><g transform="translate(24, -83)">');
    expect(bioBubbleSvg).toContain('translate(486, 242)');

    // 4. Habit props: grounded home-3 sconce & rest-3 floor pedestal, guest tea tray (social-2), and fitness-3 clearance from 4P sharedTeaCups
    const maxHabitSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 40,
        year: 2023,
        career: 'tech_it',
        housing: 'owner',
        cashMan: 25_000,
        flags: ['married', 'has_child'],
        relationships: [
          {
            id: 'partner',
            name: '지민',
            roleLabel: '배우자',
            closeness: 85,
            metAge: 28,
            status: 'active',
            note: '배우자',
            lastInteractedAge: 40,
          },
          {
            id: 'child',
            name: '하린',
            roleLabel: '자녀',
            closeness: 88,
            metAge: 34,
            status: 'active',
            note: '자녀',
            lastInteractedAge: 40,
          },
        ],
        habitTraces: { studyWork: 10, financeInvest: 10, fitness: 10, social: 10, rest: 10, home: 10 },
      },
      { reaction: mkReaction({ pose: 'greet', visitor: 'friend', bubbleIcon: 'music' }) },
    );
    const maxHabitSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(maxHabitSpec, DIORAMA_CSS_PALETTE, 'c6-hab'),
    });
    expect(maxHabitSvg).toContain('cx="486" cy="444.5" rx="17" ry="3.6"');
    expect(maxHabitSvg).toContain('x="19.5" y="177" width="7" height="4.5"');
    expect(maxHabitSvg).toContain('x="682" y="353" width="12" height="4"');
    expect(maxHabitSvg).toContain('data-il-habit-prop="fitness" transform="translate(142, 424)"');
    expect(maxHabitSvg).toContain('translate(262, 408)');

    // 5. Warm editorial ScenePlate frame + Epilogue monograph spread (hairline colophon, semantic credit & negative milestone NW, >=32px reaction buttons, butterfly subheader)
    const plateHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeScenePlate, {
        art: resolveEpilogueSceneArt(1983, 2068, '경기 용인시 출발'),
        variant: 'epilogue',
      }),
    );
    expect(plateHtml).toContain('border-[var(--il-dio-floor-line)] bg-[var(--il-dio-wall)]');

    const epilogueHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeEpilogueStage, {
        simState: {
          ...baseState,
          phase: 'ended',
          age: 82,
          year: 2065,
          result: {
            ending: {
              id: 'early_fire_quiet',
              category: 'general',
              categoryLabel: '일반 결말',
              title: '결말 제목',
              summary: '요약',
              narrative: '서사',
              unlockHint: '힌트',
            },
            finalAge: 82,
            finalYear: 2065,
            endReason: 'natural_passing',
            investDepth: 65,
            bioAugmentLevel: 0,
            finalNetWorthMan: 45_000,
            peakNetWorthMan: 52_000,
            finalFinancialAssetsMan: 35_000,
            finalHomeEquityMan: 10_000,
            finalDebtMan: 0,
            sameTierBaselineMan: 35_000,
            estimatedTopPercentile: 22,
            turnCount: 64,
            peerComparisonLine: '같은 출발선 평균보다 1억 원 더 쌓았습니다.',
            ledger: baseState.ledger,
            butterflyEffects: [{ habit: '꾸준한 적립', impact: '시간 복리가 자산 기반을 만들었습니다.' }],
            keyMilestones: [
              {
                age: 34,
                year: 2017,
                eventId: 'm1',
                eventTitle: '하락장 손실',
                choiceLabel: '버티기',
                outcomeText: '부채 압박을 견디며 재정비했습니다.',
                netWorthMan: -2500,
                isMilestone: true,
                milestoneTag: '레버리지 충격',
                statDeltas: { career: 0, literacy: 2, happiness: -2, health: -1 },
              },
            ],
            openEnding: {
              signature: 'sig-c6',
              title: '결말 제목',
              subtitle: '결말 부제',
              paragraphs: ['첫 문단입니다.'],
              legacyLine: '남긴 한 줄입니다.',
              lifespanLabel: '향년 82세',
              lifeAxis: 'compound_investor',
              lifeAxisLabel: '장기 복리 투자',
              wealthBand: 'over_10eok',
              tags: [],
              statusSnapshot: {
                relationshipLabel: '가족과 동행',
                creditLabel: '신용 우량',
                stanceLabel: '복리 분산형',
                ties: 78,
                credit: 82,
              },
            },
          },
        },
        shareUrl: 'https://roundfolio.net/investor-life',
        runId: 'run-c6',
        activeTierStats: {
          birthTier: profile.birthTier,
          birthTierLabel: '상위 6~20%',
          mode: 'baseline',
          minLiveThreshold: 30,
          totalCompletions: 100,
          avgLifespanAge: 82.9,
          retired60SharePct: 20,
          cyberLongevitySharePct: 17,
          wealthBands: [
            { key: 'debt', label: '부채 적자', count: 5, sharePct: 5 },
            { key: 'over_10eok', label: '10억 이상', count: 12, sharePct: 12 },
          ],
          lifeAxes: [{ key: 'compound_investor', label: '장기 복리 투자', count: 15, sharePct: 15 }],
        },
        archive: { version: 2, records: [] },
        archiveOpen: false,
        onToggleArchive: () => {},
        onUpdateTierStats: () => {},
        onPlayAgain: () => {},
      }),
    );
    expect(epilogueHtml).toContain('data-il-ending-origin-mobile="true"');
    expect(epilogueHtml).toContain('data-il-ending-credit="true" class="mt-0.5 break-keep text-[12.5px] font-bold text-[var(--semantic-benefit)]"');
    expect(epilogueHtml).toContain('min-h-[32px]');
    expect(epilogueHtml).toContain('선택의 나비효과');
    expect(epilogueHtml).toContain('data-il-butterfly-item="true" class="grid grid-cols-[1.5rem_1fr] items-baseline gap-x-2 py-2.5"');
    expect(epilogueHtml).toContain('data-testid="il-key-milestones"');
    expect(epilogueHtml).toContain('data-il-milestone-row="true" class="grid grid-cols-[3.125rem_1fr] items-baseline gap-x-3 py-2.5"');
    expect(epilogueHtml).toContain('data-il-milestone-nw="true" class="shrink-0 tabular-num text-xs font-semibold text-[var(--semantic-pressure)]"');

    // 6. investor-life.css removes default mobile 2-line birth clamp (only 2-line clamp under simultaneous challenge+inline-editor) & astro.config keeps diorama-character-poses out of birth chunk
    const cssRaw = fs.readFileSync(
      fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url)),
      'utf-8',
    );
    const birthDescClamps = cssRaw.match(/\[data-il-birth-desc\][\s\S]*?\}/g) ?? [];
    expect(birthDescClamps.some((b) => b.includes('-webkit-line-clamp: 1'))).toBe(false);
    expect(birthDescClamps.filter((b) => b.includes('-webkit-line-clamp')).length).toBe(1);
    const astroCfg = fs.readFileSync(
      fileURLToPath(new URL('../astro.config.mjs', import.meta.url)),
      'utf-8',
    );
    const stageSharedIdx = astroCfg.indexOf("return 'investor-life-stage-shared'");
    const posesIdx = astroCfg.indexOf("diorama-character-poses.ts");
    const birthChunkIdx = astroCfg.indexOf("return 'investor-life-birth'");
    expect(posesIdx).toBeGreaterThan(birthChunkIdx);
    expect(posesIdx).toBeLessThan(stageSharedIdx);
  });

  it('locks UI RSI Cycle 7 appearance dark-mode/pose clearance, share-card deficit/3-cut/long-meta layout, album deficit semantics & hub/more-sheet/landscape rules', async () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    // 1. Hair x Pose & Bio Aura clearance: high ponytail clears celebrate sparkle (-64.8 < -64.1) & workout dumbbell, braid drapes left (-18.8), bio lv2 dot sits at (27, -38)
    const renderChar = (opts: Partial<Parameters<typeof buildCharacterNodes>[0]>) =>
      serializeSvgTreeToString({
        viewBox: '-42 -96 84 102',
        width: 84,
        height: 102,
        nodes: [
          buildCharacterNodes(
            {
              avatar: { gender: 'female', hair: 'ponytail', faceDetail: 'none' },
              age: 32,
              ageStage: 'young_adult',
              outfit: 'office_suit',
              mood: 'calm',
              fatigue: 'none',
              bioAugmentLevel: 0,
              x: 0,
              y: 0,
              pose: 'celebrate',
              ...opts,
            },
            DIORAMA_CSS_PALETTE,
          ),
        ],
      });

    const ponyCelebSvg = renderChar({
      avatar: { gender: 'female', hair: 'ponytail', faceDetail: 'none' },
      age: 112,
      ageStage: 'bio_longevity',
      outfit: 'bio_tunic',
      bioAugmentLevel: 3,
      pose: 'celebrate',
    });
    expect(ponyCelebSvg).toContain('M 12 -73 C 19.5 -86.5 32.0 -82.0 31.2 -67.5');
    expect(ponyCelebSvg).toContain('cx="27" cy="-38" r="2.3"');

    const braidSvg = renderChar({
      avatar: { gender: 'female', hair: 'braid', faceDetail: 'none' },
      pose: 'rest_mug',
    });
    expect(braidSvg).toContain('cx="-16.4" cy="-42.8" rx="3.3" ry="3.6"');
    expect(braidSvg).not.toContain('cx="20.5" cy="-47.5"');

    // Eyebrows render strictly BEFORE front hair bangs so eyewear + stressed/focused brows never paint over dandy/comma bangs,
    // and stubble chin wash uses dark-safe faceInk (not light-grey inkSoft)
    const dandyGlassesStressSvg = renderChar({
      avatar: { gender: 'male', hair: 'dandy', faceDetail: 'glasses' },
      mood: 'stressed',
    });
    const browIdx = dandyGlassesStressSvg.indexOf('x1="-10.2" y1="-59.6"');
    const bangIdx = dandyGlassesStressSvg.indexOf('M -20.5 -52.5 C -21.5 -73');
    const lensIdx = dandyGlassesStressSvg.indexOf('cx="-7.4" cy="-54.2" r="5.3"');
    expect(browIdx).toBeGreaterThan(-1);
    expect(bangIdx).toBeGreaterThan(browIdx);
    expect(lensIdx).toBeGreaterThan(bangIdx);

    const stubbleSvg = renderChar({
      avatar: { gender: 'male', hair: 'short', faceDetail: 'stubble' },
      mood: 'calm',
    });
    expect(stubbleSvg).toContain(`fill="${DIORAMA_CSS_PALETTE.faceInk}" fill-opacity="0.14"`);

    const twinTailsSvg = renderChar({
      avatar: { gender: 'female', hair: 'twin_tails', faceDetail: 'none' },
      pose: 'celebrate',
    });
    expect(twinTailsSvg).toContain('M -17.5 -62 C -24 -60.5 -25.2 -45.5 -23.5 -29.0');

    // 2. Face dark-mode contrast & collision clearance: faceInk on thick_brows/mustache/beard, warm lamp on bandaid/baby_romper, gleaming paperWhite+slate sweat flipped left for hairpin, tired eyelashes, female senior cardigan ink neckline
    const thickBrowsSvg = renderChar({
      avatar: { gender: 'male', hair: 'short', faceDetail: 'thick_brows' },
      mood: 'calm',
    });
    expect(thickBrowsSvg).toContain(`stroke="${DIORAMA_CSS_PALETTE.faceInk}" stroke-width="2.5"`);

    const mustacheBeardSvg =
      renderChar({ avatar: { gender: 'male', hair: 'short', faceDetail: 'mustache' }, mood: 'stressed' }) +
      renderChar({ avatar: { gender: 'male', hair: 'short', faceDetail: 'beard' }, mood: 'calm' });
    expect(mustacheBeardSvg).toContain(`M 0 -49.7 C -1.8 -50.7`);
    expect(mustacheBeardSvg).toContain(`stroke="${DIORAMA_CSS_PALETTE.faceInk}" stroke-width="0.95"`);
    expect(mustacheBeardSvg).toContain(`stroke="${DIORAMA_CSS_PALETTE.faceInk}" stroke-width="1.3"`);

    const bandaidSvg = renderChar({
      avatar: { gender: 'male', hair: 'short', faceDetail: 'bandaid' },
    });
    expect(bandaidSvg).toContain(`fill="${DIORAMA_CSS_PALETTE.lamp}"`);
    expect(bandaidSvg).not.toContain(`fill="${DIORAMA_CSS_PALETTE.ochreSoft}"`);

    const babyRomperSvg = renderChar({
      age: 0,
      ageStage: 'baby',
      outfit: 'baby_romper',
      pose: 'stand',
    });
    expect(babyRomperSvg).toContain(`fill="${DIORAMA_CSS_PALETTE.lamp}"`);

    const hairpinStressSvg = renderChar({
      avatar: { gender: 'female', hair: 'ponytail', faceDetail: 'hairpin' },
      mood: 'stressed',
    });
    expect(hairpinStressSvg).toContain('transform="translate(11.6, -66.8) rotate(18)"');
    expect(hairpinStressSvg).toContain(
      `d="M -14.8 -59.4 C -13.2 -56.9 -13.1 -55.2 -14.8 -55.2 C -16.5 -55.2 -16.4 -56.9 -14.8 -59.4 Z" fill="${DIORAMA_CSS_PALETTE.paperWhite}" stroke="${DIORAMA_CSS_PALETTE.slate}"`,
    );

    const tiredLashesSvg = renderChar({
      avatar: { gender: 'female', hair: 'bob', faceDetail: 'eyelashes' },
      mood: 'tired',
    });
    expect(tiredLashesSvg).toContain('M -9.4 -54.0 Q -11.3 -53.8 -12.3 -54.6');

    const seniorCardiganSvg = renderChar({
      avatar: { gender: 'female', hair: 'bun', faceDetail: 'none' },
      age: 74,
      ageStage: 'senior',
      outfit: 'senior_cardigan',
      pose: 'stand',
    });
    expect(seniorCardiganSvg).toContain(`M -5.4 -35.0 Q 0 -33.0 5.4 -35.0 Q 0 -28.0 -5.4 -35.0 Z" fill="${DIORAMA_CSS_PALETTE.coralSoft}" stroke="${DIORAMA_CSS_PALETTE.ink}"`);

    // 3. PNG share card edge cases: moderate deficit (-18500 vs +64000) keeps negative Y-axis tick (-2억), 3-cut strip balances across colW, career/crashes split cleanly
    let ended = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    for (let step = 0; step < 220 && ended.phase === 'playing'; step += 1) {
      if (ended.turnMode === 'hub') ended = advanceLifeYears(ended);
      else if (ended.currentEvent) {
        const ch = getVisibleChoices(ended.currentEvent, ended, ended.currentMarket);
        ended = resolveYearlyChoice(ended, ch[0]!.id);
      }
    }
    const moderateDebtEnded = {
      ...ended,
      age: 32,
      year: 2015,
      careerTitle: '글로벌 매크로 전업 투자자 대표',
      crashesSurvived: 12,
      netWorthHistory: [
        { age: 0, year: 1983, netWorthMan: 80, baselineNetWorthMan: 100, financialAssetsMan: 80, homeEquityMan: 0, regime: 'sideways' as const },
        { age: 20, year: 2003, netWorthMan: 14200, baselineNetWorthMan: 15000, financialAssetsMan: 14200, homeEquityMan: 0, regime: 'expansion' as const },
        { age: 32, year: 2015, netWorthMan: -18500, baselineNetWorthMan: 64000, financialAssetsMan: -18500, homeEquityMan: 0, regime: 'crash' as const },
      ],
      lifeSnapshots: (ended.lifeSnapshots ?? []).filter((s) => s.slot === 'baby' || s.slot === 'teen'),
      result: { ...ended.result!, finalAge: 32, finalYear: 2015, finalNetWorthMan: -18500 },
    };
    const textsWithX: Array<{ text: string; x: number; y: number }> = [];
    const fillRectXs: number[] = [];
    const gridLineYs: number[] = [];
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: (x: number, y: number) => {
        if (x === 130) gridLineYs.push(y);
      },
      lineTo: () => {},
      rect: () => {},
      clip: () => {},
      quadraticCurveTo: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      fillRect: (x: number, y: number, w: number, h: number) => {
        if (y === 294 && w === 60 && h === 60) fillRectXs.push(x);
      },
      strokeRect: () => {},
      fillText: (t: string, x: number, y: number) => textsWithX.push({ text: t, x, y }),
      setLineDash: () => {},
      measureText: (t: string) => ({ width: t.length * 7 }),
      drawImage: () => {},
    };
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => mockCtx,
        toDataURL: () => 'data:image/png;base64,c7edge',
      }),
      fonts: { ready: Promise.resolve() },
    });
    vi.stubGlobal('Image', undefined);
    try {
      await renderInvestorLifeCardPngDataUrl({
        state: moderateDebtEnded,
        shareUrl: 'https://roundfolio.net/investor-life',
      });
      const texts = textsWithX.map((e) => e.text);
      expect(texts).toContain('0원');
      expect(texts).toContain('-2억');
      expect(texts).toContain('글로벌 매크로 전업 투자자 대표');
      expect(texts).toContain('폭락 12회');
      // 3-cut portrait strip centers symmetrically across colX=682..1128 with inset=28 (first at 710, last at 1040)
      expect(fillRectXs).toHaveLength(3);
      expect(fillRectXs[0]).toBe(710);
      expect(fillRectXs[2]).toBeGreaterThanOrEqual(1038);

      // Boundary rounding case (-12600 / +12600 -> -15000 / +15000 ticks) MUST stay strictly within plotY(372)..plotY+plotH(440)
      gridLineYs.length = 0;
      const boundaryEnded = {
        ...moderateDebtEnded,
        netWorthHistory: [
          { age: 0, year: 1983, netWorthMan: 50, baselineNetWorthMan: 100, financialAssetsMan: 50, homeEquityMan: 0, regime: 'sideways' as const },
          { age: 28, year: 2011, netWorthMan: 12600, baselineNetWorthMan: 8000, financialAssetsMan: 12600, homeEquityMan: 0, regime: 'expansion' as const },
          { age: 58, year: 2041, netWorthMan: -12600, baselineNetWorthMan: 12600, financialAssetsMan: -12600, homeEquityMan: 0, regime: 'crash' as const },
        ],
        result: { ...moderateDebtEnded.result!, finalNetWorthMan: -12600, peakNetWorthMan: 12600 },
      };
      await renderInvestorLifeCardPngDataUrl({
        state: boundaryEnded,
        shareUrl: 'https://roundfolio.net/investor-life',
      });
      expect(gridLineYs.length).toBeGreaterThanOrEqual(3);
      for (const gy of gridLineYs) {
        expect(gy).toBeGreaterThanOrEqual(371.9);
        expect(gy).toBeLessThanOrEqual(440.1);
      }
    } finally {
      vi.unstubAllGlobals();
    }

    // 4. Hub restart confirmation keeps footer clean without More Sheet; Album defends empty housingLabel & uses crimson pressure for deficit
    const hubConfirmHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeHubPanel, {
        simState: { ...baseState, age: 24, turnMode: 'hub', turnCount: 4, actionsRemaining: 1 },
        deck: { primaryTiles: [], overflowActions: [], relationActions: [] },
        stageReaction: null,
        isAutoAdvancing: false,
        lifeChapterLabel: '제2장 사회 초년',
        confirmRestart: true,
        onSetConfirmRestart: () => {},
        onRunAction: () => {},
        onFlushAutoAdvance: () => {},
        onRestart: () => {},
      }),
    );
    expect(hubConfirmHtml).toContain('data-testid="il-restart-confirm-group"');
    expect(hubConfirmHtml).not.toContain('data-testid="il-hub-more-toggle"');

    const albumHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeGrowthAlbum, {
        simState: moderateDebtEnded,
      }),
    );
    expect(albumHtml).toContain('data-testid="il-growth-album"');
    expect(albumHtml).not.toContain(' / </div>');

    // 5. Epilogue stats live-mode sparse lifeAxes still surfaces & highlights player's own unrepresented lifeAxis (0% fallback row)
    const sparseLiveEpilogueHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeEpilogueStage, {
        simState: moderateDebtEnded,
        shareUrl: 'https://roundfolio.net/investor-life',
        runId: 'run-c7-sparse',
        activeTierStats: {
          birthTier: profile.birthTier,
          birthTierLabel: '상위 6~20%',
          mode: 'live',
          minLiveThreshold: 30,
          totalCompletions: 100,
          avgLifespanAge: 74.2,
          retired60SharePct: 12,
          cyberLongevitySharePct: 4,
          wealthBands: [{ key: moderateDebtEnded.result.openEnding.wealthBand, label: '구간', count: 10, sharePct: 10 }],
          lifeAxes: [
            {
              key: moderateDebtEnded.result.openEnding.lifeAxis === 'career_craft' ? 'bio_longevity' : 'career_craft',
              label: '다른 축',
              count: 100,
              sharePct: 100,
            },
          ],
        },
        archive: { version: 2, records: [] },
        archiveOpen: false,
        onToggleArchive: () => {},
        onUpdateTierStats: () => {},
        onPlayAgain: () => {},
      }),
    );
    expect(sparseLiveEpilogueHtml).toContain(`내 궤적 ${moderateDebtEnded.result.openEnding.lifeAxisLabel}`);
    expect((sparseLiveEpilogueHtml.match(/data-il-stat-mine="true"/g) ?? []).length).toBe(2);
  });

  it('UI RSI Cycle 8 invariants: deficit/surplus chart clipping & synced Y-ticks, 45-record archive pagination & negative color, WAI-ARIA drawer/sheet/chart/epilogue & 320px compact currency', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const mkPt = (
      age: number,
      year: number,
      netWorthMan: number,
      baselineNetWorthMan: number,
      milestoneLabel?: string,
    ) => ({
      age,
      year,
      netWorthMan,
      baselineNetWorthMan,
      financialAssetsMan: netWorthMan,
      homeEquityMan: 0,
      regime: (netWorthMan < 0 ? 'crash' : 'expansion') as 'crash' | 'expansion',
      ...(milestoneLabel ? { milestoneLabel } : {}),
    });

    // 1. InvestorLifeChart boundary rounding (-7600 / +13800 -> -10000 / +15000) keeps EVERY Y-tick strictly inside [50, 268]
    const boundaryChartHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChart, {
        birthTierShortLabel: '중위 21~70%',
        history: [mkPt(0, 1985, 100, 100), mkPt(25, 2010, -7600, 4000), mkPt(50, 2035, 13800, 12000)],
      }),
    );
    const boundaryYTicks = [...boundaryChartHtml.matchAll(/<text x="52" y="([^"]+)"[^>]*>([^<]+)<\/text>/g)].map(
      (m) => ({ y: Number(m[1]) - 4, label: m[2] }),
    );
    expect(boundaryYTicks.length).toBeGreaterThanOrEqual(3);
    for (const tick of boundaryYTicks) {
      expect(tick.y).toBeGreaterThanOrEqual(49.9);
      expect(tick.y).toBeLessThanOrEqual(268.1);
    }

    // 2. Sharp deficit <-> surplus log-scale reversal renders crimson deficit area/path, -3억 trough tick & aria-describedby
    const reversalChartHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChart, {
        birthTierShortLabel: '중위 21~70%',
        history: [
          mkPt(0, 1985, 200, 200),
          mkPt(24, 2009, -42000, 8000, '24세 레버리지 손실'),
          mkPt(52, 2037, 260000, 36000, '52세 장기 복리'),
          mkPt(82, 2067, -18500, 34000),
        ],
      }),
    );
    expect(reversalChartHtml).toContain('data-testid="il-chart-deficit-area"');
    expect(reversalChartHtml).toContain('data-testid="il-chart-deficit-path"');
    expect(reversalChartHtml).toMatch(/data-testid="il-chart-player-path"[^>]*clip-path="url\(#ilClipPos-/);
    expect(reversalChartHtml).toContain('role="slider"');
    expect(reversalChartHtml).toContain('aria-valuenow="82"');
    expect(reversalChartHtml).toContain('>-3억</text>');
    expect(reversalChartHtml).toContain('aria-describedby="il-chart-readout-');
    // Terminal negative endpoint dot uses semantic-pressure crimson
    expect(reversalChartHtml).toMatch(/r="5" fill="var\(--semantic-pressure\)"/);

    // Deep-deficit run (-18.5억 <-> +3.5억) activates symmetric signed log ticks with intermediate negatives inside [50, 268]
    const deepDeficitHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChart, {
        birthTierShortLabel: '중위 21~70%',
        history: [
          mkPt(0, 1985, 100, 100),
          mkPt(30, 2015, -185000, 12000),
          mkPt(55, 2040, -40000, 20000),
          mkPt(75, 2060, 35000, 32000),
        ],
      }),
    );
    const deepYTicks = [...deepDeficitHtml.matchAll(/<text x="52" y="([^"]+)"[^>]*>([^<]+)<\/text>/g)].map(
      (m) => ({ y: Number(m[1]) - 4, label: m[2] }),
    );
    expect(deepYTicks.some((t) => t.label === '-10억')).toBe(true);
    expect(deepYTicks.some((t) => t.label === '-20억')).toBe(true);
    for (const tick of deepYTicks) {
      expect(tick.y).toBeGreaterThanOrEqual(49.9);
      expect(tick.y).toBeLessThanOrEqual(268.1);
    }

    // Pure positive curve omits deficit overlays cleanly
    const positiveChartHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChart, {
        birthTierShortLabel: '중위 21~70%',
        history: [mkPt(0, 1985, 200, 200), mkPt(40, 2025, 45000, 25000), mkPt(80, 2065, 92000, 40000)],
      }),
    );
    expect(positiveChartHtml).not.toContain('data-testid="il-chart-deficit-area"');
    expect(positiveChartHtml).not.toContain('data-testid="il-chart-deficit-path"');

    // 3. 45-record Archive Drawer renders bounded scroll, initial 20 cards, load-more button & aria-controls; all-negative archive uses semantic-pressure
    const stressRecords = Array.from({ length: 45 }, (_, i) => ({
      id: `c8_${i}`,
      runSignature: `c8_sig_${i}`,
      savedAt: '2026-12-13T00:00:00.000Z',
      seed: 2000 + i,
      countryId: 'kr' as const,
      characterName: i % 2 === 0 ? '김철수' : '이서윤',
      birthYear: i % 2 === 0 ? 1900 : 2024,
      finalYear: i % 2 === 0 ? 1972 : 2152,
      birthCityName: i % 2 === 0 ? '경성' : '서울',
      birthTier: 'middle' as const,
      cohortLabel: '세대',
      finalAge: i % 2 === 0 ? 72 : 128,
      endReason: 'natural_passing' as const,
      lifespanLabel: i % 2 === 0 ? '향년 72세' : '128세 초장수',
      title: `생애 기록 ${i + 1}`,
      subtitle: '부제',
      legacyLine: '남긴 흔적',
      finalNetWorthMan: i % 5 === 0 ? -25000 : (i + 1) * 5000,
      lifeAxis: 'compound_investor' as const,
      lifeAxisLabel: '장기 복리 투자자',
      wealthBand: 'over_10eok' as const,
      turnCount: 40,
      bioAugmentLevel: i % 2 === 0 ? 0 : 2,
    }));
    const archive45Html = renderToStaticMarkup(
      React.createElement(InvestorLifeArchiveDrawer, {
        archive: { version: 2, records: stressRecords },
        open: true,
        onToggle: () => {},
      }),
    );
    expect(archive45Html).toContain('aria-controls=');
    expect(archive45Html).toContain('data-il-archive-scroll=""');
    expect((archive45Html.match(/data-testid="il-archive-item-/g) ?? []).length).toBe(20);
    expect(archive45Html).toContain('data-testid="il-archive-load-more"');
    expect(archive45Html).toContain('25</span>편');

    const allNegArchiveHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeArchiveDrawer, {
        archive: {
          version: 2,
          records: stressRecords.slice(0, 3).map((r) => ({ ...r, finalNetWorthMan: -24500 })),
        },
        open: true,
        onToggle: () => {},
      }),
    );
    expect(allNegArchiveHtml).toContain('text-[var(--semantic-pressure)]">-2억 4,500만 원</strong>');

    // 4. WAI-ARIA 2-tab Drawer tabpanel/controls + chronicle subtab roles
    const drawerChronicleHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeDrawer, {
        activeTab: 'chronicle',
        chronicleSubTab: 'log',
        simState: { ...baseState, age: 24 },
        activeForeshadowing: null,
        eventMemoryLine: null,
        onChangeTab: () => {},
        onChangeChronicleSubTab: () => {},
        onClose: () => {},
        onApplyPreset: () => {},
      }),
    );
    expect(drawerChronicleHtml).toContain('id="il-drawer-dialog"');
    expect(drawerChronicleHtml).toContain('role="dialog" aria-modal="true"');
    expect(drawerChronicleHtml).toContain('aria-controls="il-drawer-panel-chronicle"');
    expect(drawerChronicleHtml).not.toContain('aria-controls="il-drawer-panel-assets"');
    expect(drawerChronicleHtml).not.toContain('il-drawer-tab-relations');
    expect(drawerChronicleHtml).toContain('role="tabpanel"');
    expect(drawerChronicleHtml).toContain('aria-labelledby="il-drawer-tab-chronicle"');
    expect(drawerChronicleHtml).toContain('aria-label="연대기 보기 전환"');
    expect(drawerChronicleHtml).toContain(
      'id="il-chronicle-subtab-log" type="button" role="tab" tabindex="0" aria-selected="true" aria-controls="il-chronicle-subpanel-log" data-testid="il-chronicle-subtab-log"',
    );
    expect(drawerChronicleHtml).toContain(
      'id="il-chronicle-subpanel-log" role="tabpanel" aria-labelledby="il-chronicle-subtab-log"',
    );

    // 5. Challenge Comparison renders mobile compact currency (sm:hidden) for extreme negative amounts to prevent 320px overflow
    let ended = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    for (let step = 0; step < 220 && ended.phase === 'playing'; step += 1) {
      if (ended.turnMode === 'hub') ended = advanceLifeYears(ended);
      else if (ended.currentEvent) {
        const ch = getVisibleChoices(ended.currentEvent, ended, ended.currentMarket);
        ended = resolveYearlyChoice(ended, ch[0]!.id);
      }
    }
    const compHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChallengeComparison, {
        challenge: {
          kind: 'investor_life',
          seed: 20260401,
          countryId: 'kr',
          lifeAxis: 'compound_investor',
          wealthBand: 'debt',
          finalAge: 84,
          finalNetWorthMan: -185000,
          topPercentile: 95,
          endReason: 'natural_passing',
        },
        myResult: { ...ended.result!, finalNetWorthMan: -185000 },
        birthYear: 1983,
        myCharacterName: '임서영',
      }),
    );
    expect(compHtml).toContain('<span class="sm:hidden">-19억</span>');
    expect(compHtml).toContain('<span class="hidden sm:inline">-18억 5,000만 원</span>');
  });

  it('UI RSI Cycle 9 invariants: chart geometry helper, AA contrast tokens & opacity cleanup, error/stats banners, housing focus fallback, and CSS headroom', () => {
    // 1. Pure chart geometry helper handles empty, single-point, deep deficit<->surplus log scale & overlapping milestone capping
    const emptyGeo = buildNetWorthChartGeometry([]);
    expect(emptyGeo.playerPath).toBe('');
    expect(emptyGeo.areaPath).toBe('');
    expect(emptyGeo.peakPoint).toBeNull();
    expect(emptyGeo.endPoint).toBeNull();
    expect(emptyGeo.milestonePins).toEqual([]);

    const mkPt = (
      age: number,
      year: number,
      netWorthMan: number,
      baselineNetWorthMan: number,
      milestoneLabel?: string,
    ) => ({
      age,
      year,
      netWorthMan,
      baselineNetWorthMan,
      financialAssetsMan: netWorthMan,
      homeEquityMan: 0,
      regime: (netWorthMan < 0 ? 'crash' : 'expansion') as 'crash' | 'expansion',
      ...(milestoneLabel ? { milestoneLabel } : {}),
    });

    const singleGeo = buildNetWorthChartGeometry([mkPt(0, 1990, 500, 500)]);
    expect(singleGeo.playerPath).toMatch(/^M /);
    expect(singleGeo.areaPath).toBe('');
    expect(singleGeo.endPoint).not.toBeNull();
    expect(singleGeo.endPoint?.isDeficit).toBe(false);

    const crowdedGeo = buildNetWorthChartGeometry([
      mkPt(0, 1985, 100, 100),
      mkPt(15, 2000, -180000, 5000, '15세 폭락 구간'),
      mkPt(17, 2002, -90000, 7000, '17세 근접 분기'),
      mkPt(35, 2020, 120000, 22000, '35세 반등 시작'),
      mkPt(55, 2040, 340000, 40000, '55세 자산 정점'),
      mkPt(75, 2060, 210000, 52000, '75세 은퇴 안착'),
    ]);
    expect(crowdedGeo.hasDeficit).toBe(true);
    expect(crowdedGeo.milestonePins.length).toBeLessThanOrEqual(4);
    expect(crowdedGeo.milestonePins[0]?.displayLabel).toBe('폭락 구간');
    expect(transformChartValue(-10000, true)).toBeCloseTo(-transformChartValue(10000, true), 6);
    expect(formatSignedChartDelta(25000)).toBe('+2.5억');
    expect(formatSignedChartDelta(-1500)).toBe('-1,500만');
    expect(stripLeadingAgePrefix('32세 내 집 마련', 32)).toBe('내 집 마련');
    for (const tick of crowdedGeo.yTicks) {
      expect(tick.y).toBeGreaterThanOrEqual(49.9);
      expect(tick.y).toBeLessThanOrEqual(268.1);
    }

    // 2. InvestorLifeChart stays well below 800-line threshold & omits low-contrast fillOpacity on negative Y ticks
    const chartSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/components/investor-life/InvestorLifeChart.tsx', import.meta.url)),
      'utf-8',
    );
    expect(chartSrc.split(/\r?\n/).length).toBeLessThan(650);
    expect(chartSrc).toContain('onLostPointerCapture={handlePointerEnd}');
    const negChartHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChart, {
        birthTierShortLabel: '중위 21~70%',
        history: [
          mkPt(0, 1985, 100, 100),
          mkPt(20, 2005, 8000, 6000, '20세 정점'),
          mkPt(30, 2015, -25000, 12000, '30세 부채 충격'),
        ],
      }),
    );
    expect(negChartHtml).not.toContain('fill-opacity="0.85"');
    expect(negChartHtml).toContain('stroke="var(--semantic-watch)"');
    expect(negChartHtml).toContain('stroke="var(--ink-muted)"');
    expect(negChartHtml).toContain('min-h-9');

    // 3. EpilogueStats: omits empty feedback during submitting, uses role="alert" on error, & raises non-mine bar opacity to 0.68
    const baseStatsProps = {
      activeTierStats: {
        birthTier: 'middle' as const,
        birthTierLabel: '중위 21~70%',
        mode: 'baseline' as const,
        minLiveThreshold: 30,
        totalCompletions: 100,
        avgLifespanAge: 81.2,
        retired60SharePct: 24,
        cyberLongevitySharePct: 14,
        wealthBands: [
          { key: 'debt' as const, label: '부채 적자', count: 8, sharePct: 8 },
          { key: 'over_10eok' as const, label: '10억 이상', count: 14, sharePct: 14 },
        ],
        lifeAxes: [{ key: 'compound_investor' as const, label: '장기 복리 투자', count: 16, sharePct: 16 }],
      },
      displayedLifeAxes: [{ key: 'compound_investor' as const, label: '장기 복리 투자', count: 16, sharePct: 16 }],
      result: {
        ending: {
          id: 'steady_ordinary_life' as const,
          category: 'general' as const,
          categoryLabel: '일반 결말',
          title: '결말',
          summary: '요약',
          narrative: '서사',
          unlockHint: '힌트',
        },
        finalAge: 80,
        finalYear: 2065,
        endReason: 'natural_passing' as const,
        investDepth: 55,
        bioAugmentLevel: 0,
        finalNetWorthMan: 120000,
        peakNetWorthMan: 130000,
        finalFinancialAssetsMan: 120000,
        finalHomeEquityMan: 0,
        finalDebtMan: 0,
        sameTierBaselineMan: 38000,
        estimatedTopPercentile: 12,
        turnCount: 55,
        peerComparisonLine: '기준선 이상',
        ledger: startPlayingLife(
          buildLifeStateFromProfile(generateBirthProfile(20260401).profile, 1, 'birth'),
        ).ledger,
        butterflyEffects: [],
        keyMilestones: [],
        openEnding: {
          signature: 'sig-c9',
          title: '결말',
          subtitle: '부제',
          paragraphs: ['문단'],
          legacyLine: '한 줄',
          lifespanLabel: '향년 80세',
          lifeAxis: 'compound_investor' as const,
          lifeAxisLabel: '장기 복리 투자',
          wealthBand: 'over_10eok' as const,
          tags: [],
        },
      },
      archive: { version: 2 as const, records: [] },
      archiveOpen: false,
      onRecordAnonymousStats: () => {},
      onToggleArchive: () => {},
    };
    const submittingStatsHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeEpilogueStats, { ...baseStatsProps, recordStatus: 'submitting' }),
    );
    expect(submittingStatsHtml).not.toContain('data-testid="il-record-stats-feedback"');
    expect(submittingStatsHtml).toContain('background-color:var(--accent-ink)');
    expect(submittingStatsHtml).toContain('background-color:var(--il-dio-ink-soft)');
    expect(submittingStatsHtml).not.toContain('opacity:0.42');
    expect(submittingStatsHtml).not.toContain('opacity:0.68');

    const errorStatsHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeEpilogueStats, { ...baseStatsProps, recordStatus: 'error' }),
    );
    expect(errorStatsHtml).toContain('role="alert"');
    expect(errorStatsHtml).toContain('data-record-status="error"');
    expect(errorStatsHtml).toContain('text-[var(--semantic-pressure)]');

    const dupStatsHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeEpilogueStats, { ...baseStatsProps, recordStatus: 'duplicate' }),
    );
    expect(dupStatsHtml).toContain('role="status"');
    expect(dupStatsHtml).toContain('data-record-status="duplicate"');

    // 4. Birth startError renders crisp hairline alert strip inside actions column; EpilogueErrorBoundary & Portfolio housing heading fallback exist
    const preview = createBirthPreview(20260401);
    const startErrorHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeBirthStage, {
        hasRolled: true,
        birthPreview: preview,
        autoNameHint: preview.profile.characterName,
        avatar: preview.profile.avatar ?? DEFAULT_AVATAR_CUSTOMIZATION,
        customName: '',
        initialChallenge: null,
        startingPlay: false,
        startError: '시뮬레이션 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',
        archive: { version: 2, records: [] },
        archiveOpen: false,
        onChangeAvatar: () => {},
        onChangeCustomName: () => {},
        onToggleArchive: () => {},
        onPrefetchRuntime: () => {},
        onRollBirth: () => {},
        onStartLife: () => {},
      }),
    );
    expect(startErrorHtml).toContain('role="alert" data-testid="il-start-error"');
    expect(startErrorHtml).toContain('bg-[var(--semantic-pressure)]');

    const boundaryInstance = new EpilogueErrorBoundary({
      onRetry: () => {},
      onPlayAgain: () => {},
      children: null,
    });
    boundaryInstance.state = { hasError: true };
    const boundaryHtml = renderToStaticMarkup(boundaryInstance.render() as React.ReactElement);
    expect(boundaryHtml).toContain('role="alert" data-testid="il-epilogue-error"');
    expect(boundaryHtml).toContain('font-editorial-serif');
    expect(boundaryHtml).toContain('min-h-9');

    const { profile: p9, nextRngState: rng9 } = generateBirthProfile(20260401);
    const adultState = {
      ...startPlayingLife(buildLifeStateFromProfile(p9, rng9, 'birth')),
      age: 26,
      year: p9.birthYear + 26,
      turnMode: 'hub' as const,
      actionsRemaining: 2,
    };
    const portfolioHtml = renderToStaticMarkup(
      React.createElement(InvestorLifePortfolioPanel, {
        simState: adultState,
        inMobileSheet: true,
        onApplyPreset: () => {},
      }),
    );
    expect(portfolioHtml).toContain('data-testid="il-preset-');
    expect(portfolioHtml).not.toContain('disabled:opacity-35');
    expect(portfolioHtml).not.toContain('il-alloc-inc-');

    // 5. Contrast-hardened CSS tokens, 320x568 startError wrap, dark watercolor filter, unified guide folio width, and Tailwind non-UI source exclusions
    const cssSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url)),
      'utf-8',
    );
    expect(cssSrc).toContain('--accent-ink: #a84229;');
    expect(cssSrc).toContain('--semantic-pressure: #b93242;');
    expect(cssSrc).toContain('--ink-muted: #645f57;');
    expect(cssSrc).toContain('--ink-muted: #9a938a;');
    expect(cssSrc).toContain("flex-wrap: wrap;");
    expect(cssSrc).toContain("[data-testid='il-start-error']");
    expect(cssSrc).toContain('.dark [data-il-scene-plate] img');
    expect(cssSrc).toContain('[data-il-guide-folio] .editorial-prose');
    expect(cssSrc).toContain('[data-il-guide-folio] .editorial-table-wrap');

    // Ensure no low-contrast opacity washes remain on interactive disabled controls in Hub/Portfolio/Relations
    for (const relPath of [
      '../src/components/investor-life/InvestorLifeHubPanel.tsx',
      '../src/components/investor-life/InvestorLifeRelationsPanel.tsx',
      '../src/components/investor-life/InvestorLifePortfolioPanel.tsx',
    ]) {
      const src = fs.readFileSync(fileURLToPath(new URL(relPath, import.meta.url)), 'utf-8');
      expect(src).not.toMatch(/disabled:opacity-(?:35|45|50)|opacity-60/);
    }

    const globalCssSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/styles/global.css', import.meta.url)),
      'utf-8',
    );
    expect(globalCssSrc).toContain('@import "tailwindcss" source("../");');
    expect(globalCssSrc).toContain('@source not "../lib";');
    expect(globalCssSrc).toContain('@source not "../data";');
  });

  it('Cycle 11 dynamic stage invariants: 10 era-transformed external venues, 10 non-text graphic FX, continuous pose motions, event pre-switch, spoiler-free hub hover, archival home lock & lazy chunk isolation', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    // 1. All 10 external venues x 3 era tiers (historic/modern/future) generate 30 distinct, zero-text, full-bleed SVGs
    expect(EXTERNAL_STAGE_LOCATION_IDS).toHaveLength(10);
    expect(STAGE_LOCATION_IDS).toHaveLength(11);
    for (const loc of STAGE_LOCATION_IDS) {
      expect(STAGE_LOCATION_ARIA_LABELS[loc]).not.toMatch(/[—·:]/);
    }
    const eraSamples = [
      { tier: 'historic' as const, year: 1952, age: 30, bio: 0 },
      { tier: 'modern' as const, year: 2018, age: 35, bio: 0 },
      { tier: 'future' as const, year: 2072, age: 96, bio: 2 },
    ];
    const allVenueSvgs = new Set<string>();
    for (const loc of EXTERNAL_STAGE_LOCATION_IDS) {
      for (const sample of eraSamples) {
        const spec = deriveDioramaSceneFromState(
          {
            ...baseState,
            year: sample.year,
            age: sample.age,
            bioAugmentLevel: sample.bio,
            career: 'tech_it',
            housing: 'owner',
          },
          {
            location: loc,
            reaction: {
              reactionKey: `c11-${loc}-${sample.tier}`,
              activity: 'celebrate',
              pose: 'celebrate',
              characterXOffset: 0,
              lighting: 'morning_fresh',
              visitor: 'none',
              bubbleIcon: 'sparkle',
              summaryTitle: '테스트',
              summaryDetail: '테스트',
              tone: 'positive',
              location: loc,
              fx: 'none',
              camera: 'celebrate_push',
            },
          },
        );
        expect(spec.location).toBe(loc);
        expect(spec.eraTier).toBe(sample.tier);
        const svg = serializeSvgTreeToString({
          viewBox: DIORAMA_VIEWBOX,
          width: 720,
          height: 480,
          nodes: buildDioramaSvgTree(spec, DIORAMA_CSS_PALETTE, `v-${loc}-${sample.tier}`),
        });
        expect(svg).toContain(`data-il-venue-backdrop="${loc}"`);
        expect(svg).toContain(`data-il-venue-era="${sample.tier}"`);
        expect(svg).toContain('data-il-lighting-layer="morning_fresh"');
        expect(svg).toContain('x="-700"');
        expect(svg).not.toContain('<text');
        expect(svg).not.toContain('NaN');
        expect(svg).not.toContain('undefined');
        allVenueSvgs.add(svg);
      }
    }
    expect(allVenueSvgs.size).toBe(30);

    // 2. All 10 graphic FX layers render distinct, zero-text SVGs and produce distinct React remount keys
    const fxKinds: readonly Exclude<DioramaFxKind, 'none'>[] = [
      'chart_surge',
      'chart_crash',
      'confetti_burst',
      'heart_bloom',
      'music_notes',
      'key_gleam',
      'storm_flash',
      'focus_sparks',
      'steam_calm',
      'bio_pulse',
    ];
    const fxSvgs = new Set<string>();
    for (const fx of fxKinds) {
      const nodes = buildDioramaFxNodes(fx, `cut-${fx}-1`, DIORAMA_CSS_PALETTE);
      expect(nodes).toHaveLength(1);
      expect(resolveSvgNodeReactKey(nodes[0]!, 'd-9')).toBe(`d-9-fx-cut-${fx}-1`);
      const svg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes,
      });
      expect(svg).toContain(`data-il-fx-layer="${fx}"`);
      expect(svg).not.toContain('<text');
      expect(svg).not.toContain('NaN');
      fxSvgs.add(svg);
    }
    expect(fxSvgs.size).toBe(10);

    // 3. Continuous SVG pose & body motion hooks wrap arms/steam/body cleanly
    const poseMotionChecks: Array<{ pose: DioramaCharacterPose; expectedMarker: string }> = [
      { pose: 'desk_work', expectedMarker: 'data-il-pose-motion="desk_work"' },
      { pose: 'chart_check', expectedMarker: 'data-il-pose-motion="chart_check"' },
      { pose: 'workout_lift', expectedMarker: 'data-il-pose-motion="workout_lift"' },
      { pose: 'greet', expectedMarker: 'data-il-pose-motion="greet_right"' },
      { pose: 'rest_mug', expectedMarker: 'data-il-pose-motion="mug_steam"' },
      { pose: 'celebrate', expectedMarker: 'data-il-pose-motion="celebrate_arms"' },
    ];
    for (const item of poseMotionChecks) {
      const svg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: [
          buildCharacterNodes(
            {
              avatar: { gender: 'female', hair: 'bob', faceDetail: 'none' },
              age: 32,
              ageStage: 'young_adult',
              outfit: 'office_suit',
              mood: 'joy',
              bioAugmentLevel: 0,
              x: 360,
              y: 408,
              isProtagonist: true,
              pose: item.pose,
            },
            DIORAMA_CSS_PALETTE,
          ),
        ],
      });
      expect(svg).toContain(item.expectedMarker);
      if (item.pose === 'celebrate') {
        expect(svg).toContain('data-il-body-motion="celebrate"');
      }
    }

    // 4. Event location pre-switch maps across all 335 catalog events + 10 external venues + home, and keeps baby stage strictly home
    const eventProbes: Array<{ id: string; category: 'youth' | 'career' | 'market' | 'life'; age: number; expected: DioramaStageLocation }> = [
      { id: 'opening_0_apartment_complex_dawn', category: 'youth', age: 0, expected: 'home' },
      { id: 'youth_13_middle_school_start', category: 'youth', age: 13, expected: 'school' },
      { id: 'youth_12_rural_gap', category: 'youth', age: 13, expected: 'school' },
      { id: 'youth_17_gangnam_burnout', category: 'youth', age: 17, expected: 'school' },
      { id: 'youth_genz_crypto_buzz', category: 'youth', age: 16, expected: 'school' },
      { id: 'youth_14_imf_parents_shock', category: 'youth', age: 14, expected: 'home' },
      { id: 'youth_14_gfc_family_tight', category: 'youth', age: 14, expected: 'home' },
      { id: 'youth_15_family_moving_talk', category: 'youth', age: 15, expected: 'home' },
      { id: 'youth_allowance_inflation', category: 'youth', age: 13, expected: 'cafe_street' },
      { id: 'career_27_salary_negotiation', category: 'career', age: 27, expected: 'office' },
      { id: 'career_33_startup_death_valley', category: 'career', age: 33, expected: 'office' },
      { id: 'career_40_ai_automation_shift', category: 'career', age: 40, expected: 'office' },
      { id: 'career_47_company_stock_grant', category: 'career', age: 47, expected: 'office' },
      { id: 'future_ai_work_shift', category: 'career', age: 35, expected: 'office' },
      { id: 'crisis_future_ai_shock_step2', category: 'career', age: 36, expected: 'office' },
      { id: 'market_era_1997_imf', category: 'market', age: 25, expected: 'market_floor' },
      { id: 'cyber_neural_market', category: 'market', age: 62, expected: 'market_floor' },
      { id: 'life_23_dating_budget', category: 'life', age: 23, expected: 'cafe_street' },
      { id: 'life_34_exercise_habit', category: 'life', age: 34, expected: 'park_gym' },
      { id: 'life_general_season_trip_parents', category: 'life', age: 35, expected: 'park_gym' },
      { id: 'life_40_critical_hospitalization', category: 'life', age: 40, expected: 'clinic' },
      { id: 'life_45_health_insurance_check', category: 'life', age: 45, expected: 'clinic' },
      { id: 'career_36_overseas_expat', category: 'career', age: 36, expected: 'airport' },
      { id: 'life_general_annual_summer_break', category: 'life', age: 32, expected: 'airport' },
      { id: 'market_home_seoul_buy_chance', category: 'market', age: 32, expected: 'contract_office' },
      { id: 'market_era_2021_yeonkkeul', category: 'market', age: 32, expected: 'contract_office' },
      { id: 'market_general_real_estate_auction', category: 'market', age: 35, expected: 'contract_office' },
      { id: 'life_29_marriage_decision', category: 'life', age: 29, expected: 'banquet' },
      { id: 'career_general_network_dinner', category: 'career', age: 34, expected: 'banquet' },
      { id: 'future_humanoid_care', category: 'life', age: 88, expected: 'bio_lab' },
    ];
    for (const probe of eventProbes) {
      expect(
        deriveStageLocationForEvent(
          { id: probe.id, category: probe.category },
          { age: probe.age, year: 2020 },
        ),
      ).toBe(probe.expected);
    }
    expect(
      deriveStageLocationForEvent({ id: 'market_era_1997_imf', category: 'market' }, { age: 2, year: 1997 }),
    ).toBe('home');

    // Audit all 335 catalog events hit all 11 locations cleanly
    const seenCatalogLocations = new Set<DioramaStageLocation>();
    for (const ev of RUNTIME_LIFE_EVENTS) {
      const sampleAge = ev.maxAge !== undefined && ev.maxAge <= 4 ? 0 : Math.max(ev.minAge ?? 25, 5);
      seenCatalogLocations.add(deriveStageLocationForEvent(ev, { age: sampleAge, year: ev.minYear ?? 2020 }));
    }
    for (const loc of STAGE_LOCATION_IDS) {
      expect(seenCatalogLocations.has(loc)).toBe(true);
    }

    // Event-entry reconciliation prevents cross-event reaction corruption on crisis/milestone/non-desk venues
    const positivePriorReaction: StageReactionState = {
      reactionKey: 'ev-opening-1-1',
      activity: 'celebrate',
      pose: 'celebrate',
      characterXOffset: 0,
      lighting: 'morning_fresh',
      visitor: 'none',
      bubbleIcon: 'sparkle',
      summaryTitle: '테스트',
      summaryDetail: '테스트',
      tone: 'positive',
      location: 'home',
      fx: 'confetti_burst',
      camera: 'celebrate_push',
    };
    expect(
      resolveEventEntryStageParams({
        eventLocation: 'market_floor',
        atmosphere: 'crisis',
        stageReaction: positivePriorReaction,
      }),
    ).toEqual({ reaction: null, fx: 'chart_crash', camera: 'crisis_jolt' });
    expect(
      resolveEventEntryStageParams({
        eventLocation: 'clinic',
        atmosphere: 'crisis',
        stageReaction: positivePriorReaction,
      }),
    ).toEqual({ reaction: null, fx: 'storm_flash', camera: 'crisis_jolt' });
    const negativePriorReaction: StageReactionState = {
      ...positivePriorReaction,
      tone: 'negative',
      fx: 'storm_flash',
      camera: 'crisis_jolt',
      lighting: 'storm_dim',
    };
    expect(
      resolveEventEntryStageParams({
        eventLocation: 'banquet',
        atmosphere: 'milestone',
        stageReaction: negativePriorReaction,
      }),
    ).toEqual({ reaction: null, fx: 'none', camera: 'celebrate_push' });
    const deskPriorReaction: StageReactionState = {
      ...positivePriorReaction,
      pose: 'desk_work',
      characterXOffset: -92,
      lighting: 'night_study',
      location: 'school',
      fx: 'focus_sparks',
    };
    const adaptedPark = resolveEventEntryStageParams({
      eventLocation: 'park_gym',
      atmosphere: 'calm',
      stageReaction: deskPriorReaction,
    });
    expect(adaptedPark.reaction?.pose).not.toBe('desk_work');
    expect(adaptedPark.reaction?.characterXOffset).toBe(0);

    // Hub bio_clinic & non-gym health events never lift barbells; external work venues hide home kitchen-apron spouse
    const bioClinicReaction = deriveStageReactionFromHubAction(
      { ...baseState, age: 66, year: 2068, career: 'retired' },
      { ...baseState, age: 66, year: 2068, career: 'retired', turnCount: 2 },
      'growth_bio_clinic',
      3,
    );
    expect(bioClinicReaction.location).toBe('bio_lab');
    expect(bioClinicReaction.pose).not.toBe('workout_lift');
    expect(bioClinicReaction.fx).toBe('bio_pulse');

    const divorceEvent = RUNTIME_LIFE_EVENTS.find((e) => e.id === 'life_40_midlife_divorce_crossroad')!;
    const divorceHealthReaction = deriveStageReactionFromEventChoice(
      { ...baseState, age: 42, year: 2022, currentEvent: divorceEvent },
      {
        ...baseState,
        age: 42,
        year: 2022,
        turnCount: 5,
        stats: { ...baseState.stats, health: baseState.stats.health + 5 },
      },
      4,
    );
    expect(divorceHealthReaction.location).toBe('contract_office');
    expect(divorceHealthReaction.pose).not.toBe('workout_lift');

    // School uses left-window sunlight (not center chalkboard beam) & hides home kitchen-apron spouse; banquet keeps family in date_smart
    const marriedParentState = {
      ...baseState,
      age: 35,
      year: 2018,
      flags: ['married', 'has_child'],
      relationships: [
        {
          id: 'partner' as const,
          roleLabel: '배우자',
          name: '지혜',
          closeness: 80,
          status: 'active' as const,
          metAge: 28,
          note: '',
          lastInteractedAge: 35,
        },
      ],
    };
    const schoolMorningSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(marriedParentState, {
          location: 'school',
          reaction: { ...positivePriorReaction, location: 'school', lighting: 'morning_fresh', fx: 'none' },
        }),
        DIORAMA_CSS_PALETTE,
        'school-left-sun',
      ),
    });
    expect(schoolMorningSvg).toContain('M 38 220 L 156 220 L 296 436 L 60 436 Z');
    expect(schoolMorningSvg).not.toContain('M 192 228 L 528 228');
    expect(schoolMorningSvg).not.toContain('translate(408, 408)');
    expect(schoolMorningSvg).not.toContain('translate(436, 408)');

    const banquetFamilySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(marriedParentState, { location: 'banquet' }),
        DIORAMA_CSS_PALETTE,
        'banquet-family',
      ),
    });
    expect(banquetFamilySvg).toContain('translate(408, 408)');
    expect(banquetFamilySvg).toContain('translate(508, 412)');

    const historicAirportSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1952 }, { location: 'airport' }),
        DIORAMA_CSS_PALETTE,
        'hist-air',
      ),
    });
    expect(historicAirportSvg).not.toContain('cx="26" cy="111" r="4"');

    const historicBioSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1952 }, { location: 'bio_lab' }),
        DIORAMA_CSS_PALETTE,
        'hist-bio',
      ),
    });
    expect(historicBioSvg).toContain('M 106 50 C 118 42 118 24 102 18');

    // Hub hover preview is deterministic & spoiler-free; hub action venue matches hover venue
    const hoverGym = deriveHoverPreviewForHubAction('growth_exercise_health', { career: 'tech_it', year: 2020 });
    expect(hoverGym).toEqual({
      actionId: 'growth_exercise_health',
      location: 'park_gym',
      lighting: 'morning_fresh',
    });
    expect(deriveStageLocationForHubAction('growth_bio_clinic', { career: 'retired', year: 2068 })).toBe('bio_lab');
    expect(deriveStageLocationForHubAction('growth_bio_clinic', { career: 'retired', year: 2020 })).toBe('clinic');

    // 5. Archival album/modal InvestorLifeDioramaStage variants strictly lock to static home base without hover veil
    const extSpec = deriveDioramaSceneFromState(
      { ...baseState, age: 35, year: 2018, career: 'tech_it', housing: 'owner' },
      { location: 'market_floor', fx: 'chart_surge', camera: 'celebrate_push' },
    );
    const albumHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeDioramaStage, {
        spec: extSpec,
        variant: 'album',
        hoverPreview: hoverGym,
      }),
    );
    expect(albumHtml).toContain('data-stage-location="home"');
    expect(albumHtml).toContain('data-stage-fx="none"');
    expect(albumHtml).toContain('data-stage-camera="wide"');
    expect(albumHtml).toContain('data-hover-location="none"');
    expect(albumHtml).not.toContain('data-il-hover-veil');
    expect(albumHtml).not.toContain('data-il-camera-rig');

    const livingHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeDioramaStage, {
        spec: extSpec,
        variant: 'living',
        hoverPreview: hoverGym,
      }),
    );
    expect(livingHtml).toContain('data-stage-location="market_floor"');
    expect(livingHtml).toContain('data-il-camera-rig="celebrate_push"');
    expect(livingHtml).toContain('data-il-hover-veil="morning_fresh"');
    expect(livingHtml).toContain('data-il-hover-cue-icon="park_gym"');

    // 6. CSS 850ms auto-advance bar, reduced-motion camera override specificity, <= 700 lines, and lazy chunk isolation
    const cssSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url)),
      'utf-8',
    );
    expect(cssSrc).toContain('il-auto-advance-fill 850ms linear forwards');
    expect(cssSrc).toContain('.il-stage-rig[data-il-camera-rig]');
    expect(cssSrc.split(/\r?\n/).length).toBeLessThanOrEqual(700);

    const astroConfigSrc = fs.readFileSync(
      fileURLToPath(new URL('../astro.config.mjs', import.meta.url)),
      'utf-8',
    );
    for (const lazyMod of [
      'diorama-stage-locations.ts',
      'diorama-fx-svg.ts',
      'diorama-venues-shared.ts',
      'diorama-venues-work.ts',
      'diorama-venues-life.ts',
    ]) {
      expect(astroConfigSrc).toContain(lazyMod);
    }
  });

  it('Cycle 12 invariants: 1950-1953 Korean War rustic venues & sky/smoke/X-tape, pre-1975 stock-chart hard block, pre-1975 household asset feedback label, 4-regime venues & PlayingStage split', () => {
    // 1. Korean War & pre-1975 upheaval weather detection
    expect(isKoreanWarYear(1949)).toBe(false);
    for (const y of [1950, 1951, 1952, 1953]) expect(isKoreanWarYear(y)).toBe(true);
    expect(isKoreanWarYear(1954)).toBe(false);
    expect(isHistoricUpheavalYear(1952, 'rate_shock')).toBe(true);
    expect(isHistoricUpheavalYear(1943, 'sideways')).toBe(true);
    expect(isHistoricUpheavalYear(1918, 'expansion')).toBe(false);
    expect(isHistoricUpheavalYear(2020, 'crash')).toBe(false);
    expect(deriveWeatherKind({ age: 10, year: 1952, marketRegime: 'rate_shock', atmosphere: 'calm' })).toBe('wartime');
    expect(deriveWeatherKind({ age: 10, year: 1950, marketRegime: 'crash', atmosphere: 'calm' })).toBe('storm');
    expect(deriveWeatherKind({ age: 10, year: 1943, marketRegime: 'sideways', atmosphere: 'calm' })).toBe('overcast');
    expect(deriveWeatherKind({ age: 24, year: 1918, marketRegime: 'expansion', atmosphere: 'calm' })).toBe('clear');

    // 2. Deterministic seed=662 (born 1942) -> doljabi (abacus) -> 1952 age-10 Korean War school screen
    const warBirth = generateBirthProfile(662);
    expect(warBirth.profile.birthYear).toBe(1942);
    const warStart = startPlayingLife(buildLifeStateFromProfile(warBirth.profile, warBirth.nextRngState, 'birth'));
    const openingChoices = getVisibleChoices(warStart.currentEvent!, warStart, warStart.currentMarket);
    const abacusChoice = openingChoices.find((c) => c.id.includes('abacus')) ?? openingChoices[1]!;
    const war1952 = resolveYearlyChoice(warStart, abacusChoice.id);
    expect(war1952.year).toBe(1952);
    expect(war1952.age).toBe(10);
    const warLoc = deriveStageLocationForEvent(war1952.currentEvent, war1952);
    expect(warLoc).toBe('school');
    const doljabiReaction = deriveStageReactionFromEventChoice(warStart, war1952, 1);
    expect(doljabiReaction.pose).not.toBe('chart_check');
    expect(doljabiReaction.bubbleIcon).not.toBe('chart');
    expect(doljabiReaction.lighting).not.toBe('screen_glow');
    expect(doljabiReaction.fx).not.toBe('chart_surge');
    expect(doljabiReaction.fx).not.toBe('chart_crash');

    const war1952Spec = deriveDioramaSceneFromState(war1952, {
      atmosphere: 'calm',
      reaction: doljabiReaction,
      location: warLoc,
    });
    expect(war1952Spec.eraTier).toBe('historic');
    expect(war1952Spec.weather).toBe('wartime');
    const war1952Html = renderToStaticMarkup(
      React.createElement(InvestorLifeDioramaStage, { spec: war1952Spec, variant: 'living' }),
    );
    expect(war1952Html).toContain('data-wartime="true"');
    expect(war1952Html).toContain('data-weather="wartime"');
    expect(war1952Html).toContain('data-stage-location="school"');
    expect(war1952Html).toContain('data-il-venue-wartime="true"');
    expect(war1952Html).toContain('data-il-wartime-tape="true"');
    expect(war1952Html).toContain('data-il-wartime-smoke="true"');
    expect(war1952Html).toContain('data-il-wartime-wear="true"');
    expect(war1952Html).toContain('data-il-historic-stove="true"');
    expect(war1952Html).toContain('data-il-sky-mood="wartime"');
    expect(war1952Html).not.toContain('<text');
    expect(war1952Html).not.toContain('data-il-bubble-icon="chart"');
    expect(war1952Html).not.toContain('data-il-fx-layer="chart_surge"');
    expect(war1952Html).not.toContain('data-il-fx-layer="chart_crash"');
    // Rustic historic school removes modern globe (cx=92,cy=34,r=14) & modern round wall clock (cx=616,cy=108,r=21)
    expect(war1952Html).not.toContain('cx="92" cy="34" r="14"');
    expect(war1952Html).not.toContain('cx="616" cy="108" r="21"');
    // Notice board right edge (542 + 74 = 616) clears stovepipe left edge (556 + 84 = 640) by 24px
    expect(war1952Html).toContain('translate(542, 88)');
    expect(war1952Html).toContain('width="74"');

    // 3. All 10 historic venues across 1920 peacetime vs 1952 wartime produce 20 distinct zero-<text> SVGs
    const modernBirth = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(modernBirth.profile, modernBirth.nextRngState, 'birth'));
    const historicSvgs = new Set<string>();
    const windowedHistoric = new Set<DioramaStageLocation>([
      'school',
      'office',
      'market_floor',
      'contract_office',
      'bio_lab',
      'cafe_street',
      'clinic',
      'airport',
    ]);
    for (const loc of EXTERNAL_STAGE_LOCATION_IDS) {
      const peaceSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1920 }, { location: loc }),
          DIORAMA_CSS_PALETTE,
          `c12-1920-${loc}`,
        ),
      });
      const warSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1952 }, { location: loc }),
          DIORAMA_CSS_PALETTE,
          `c12-1952-${loc}`,
        ),
      });
      expect(peaceSvg).not.toContain('<text');
      expect(warSvg).not.toContain('<text');
      expect(peaceSvg).not.toContain('data-il-wartime-tape');
      expect(peaceSvg).not.toContain('data-il-wartime-smoke');
      expect(warSvg).toContain('data-il-venue-wartime="true"');
      if (windowedHistoric.has(loc)) {
        expect(warSvg, `Expected wartime X-tape on 1952 ${loc}`).toContain('data-il-wartime-tape="true"');
      }
      historicSvgs.add(peaceSvg);
      historicSvgs.add(warSvg);
    }
    expect(historicSvgs.size).toBe(EXTERNAL_STAGE_LOCATION_IDS.length * 2);

    // 4. Hard block of pre-1975 stock chart pad, polyline bubble, screen_glow & chart_surge/chart_crash across all layers
    const state1952Adult = {
      ...baseState,
      age: 28,
      year: 1952,
      career: 'sme_office' as const,
      stats: { ...baseState.stats, literacy: 60 },
      habitTraces: { ...createEmptyHabitTraces(), financeInvest: 8 },
    };
    const preset1952 = deriveStageReactionFromPortfolioPreset(state1952Adult, state1952Adult, '균형', 1);
    expect(preset1952.pose).toBe('desk_work');
    expect(preset1952.bubbleIcon).not.toBe('chart');
    expect(preset1952.lighting).toBe('cozy_lamp');
    expect(preset1952.fx).toBe('focus_sparks');

    const hubStudy1952 = deriveStageReactionFromHubAction(state1952Adult, state1952Adult, 'growth_study_finance', 1);
    expect(hubStudy1952.pose).toBe('desk_work');
    expect(hubStudy1952.bubbleIcon).not.toBe('chart');
    expect(hubStudy1952.fx).toBe('focus_sparks');

    const crisisEntry1952 = resolveEventEntryStageParams({
      eventLocation: 'market_floor',
      atmosphere: 'crisis',
      stageReaction: null,
      year: 1952,
    });
    expect(crisisEntry1952.fx).toBe('storm_flash');
    expect(deriveHoverPreviewForHubAction('growth_study_finance', { career: 'sme_office', year: 1952 }).lighting).toBe('cozy_lamp');

    const forcedPre1975Spec = deriveDioramaSceneFromState(state1952Adult, {
      location: 'school',
      fx: 'chart_surge',
      reaction: {
        reactionKey: 'forced-1952',
        activity: 'finance_chart',
        pose: 'chart_check',
        characterXOffset: -72,
        lighting: 'screen_glow',
        visitor: 'none',
        bubbleIcon: 'chart',
        summaryTitle: '테스트',
        summaryDetail: '테스트',
        tone: 'positive',
        fx: 'chart_crash',
      },
    });
    expect(forcedPre1975Spec.reaction?.pose).toBe('desk_work');
    expect(forcedPre1975Spec.reaction?.bubbleIcon).toBe('sparkle');
    expect(forcedPre1975Spec.reaction?.lighting).toBe('cozy_lamp');
    expect(forcedPre1975Spec.fx).toBe('focus_sparks');

    const directChar1952 = serializeSvgTreeToString({
      viewBox: '-42 -96 84 102',
      width: 84,
      height: 102,
      nodes: [
        buildCharacterNodes(
          {
            avatar: { gender: 'male', hair: 'short', faceDetail: 'none' },
            age: 11,
            year: 1952,
            ageStage: 'child',
            outfit: 'kid_hanbok',
            mood: 'focused',
            bioAugmentLevel: 0,
            pose: 'chart_check',
            bubbleIcon: 'chart',
            x: 0,
            y: 0,
            isProtagonist: true,
          },
          DIORAMA_CSS_PALETTE,
        ),
      ],
    });
    expect(directChar1952).not.toContain('data-il-bubble-icon="chart"');
    expect(directChar1952).toContain('data-il-bubble-icon="sparkle"');

    const fx1952Surge = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaFxNodes('chart_surge', 'k1', DIORAMA_CSS_PALETTE, 1952),
    });
    const fx1952Crash = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaFxNodes('chart_crash', 'k2', DIORAMA_CSS_PALETTE, 1952),
    });
    expect(fx1952Surge).toContain('data-il-fx-layer="focus_sparks"');
    expect(fx1952Crash).toContain('data-il-fx-layer="storm_flash"');

    // Modern 2018 still renders chart_surge / chart_crash normally
    const fx2018Surge = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaFxNodes('chart_surge', 'k3', DIORAMA_CSS_PALETTE, 2018),
    });
    expect(fx2018Surge).toContain('data-il-fx-layer="chart_surge"');

    // Pre-1975 home stance wall & finance-3 habit prop replace modern stock monitors/charts
    const pre1975WallSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildAssetStanceWallNodes({ ...forcedPre1975Spec, stanceId: 'aggressive', netWorthMan: 25_000 }, DIORAMA_CSS_PALETTE),
    });
    expect(pre1975WallSvg).not.toContain('12,48 28,36 42,42 58,22 74,28 92,14');
    const pre1975Fin3Svg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildHabitTracePropsNodes(forcedPre1975Spec, DIORAMA_CSS_PALETTE),
    });
    expect(pre1975Fin3Svg).not.toContain('108,425 113,421 118,423 124,416');

    // 5. Turn feedback pre-1975 / childhood "투자" -> "가계 자산" label (zero decorative punctuation)
    const warTransition = {
      fromYear: 1941,
      toYear: 1952,
      yearsElapsed: 11,
      fromAge: 0,
      toAge: 11,
      eventTitle: '첫 돌잡이',
      choiceLabel: '주판알을 먼저 쥐어 보기',
      outcomeText: '주판알을 쥐었습니다.',
      netWorthDeltaMan: -22,
      choiceNetWorthDeltaMan: 0,
      marketCompoundDeltaMan: -22,
      cashflowDeltaMan: 0,
      incomeDeltaMan: 0,
      livingCostDeltaMan: 0,
      statDeltas: { career: 0, literacy: 6, health: 0, happiness: 0 },
    };
    const warParts = buildTurnDeltaBreakdownParts(warTransition);
    const warMarketPart = warParts.find((p) => p.id === 'market');
    expect(warMarketPart?.label).toBe('1941~1951년 가계 자산');
    expect(warMarketPart?.valueText).toBe('-22만');
    expect(compactBreakdownLabel(warMarketPart!.label)).toBe('41~51년 가계 자산');
    const warFormatted = formatTurnDeltaBreakdown(warTransition) ?? '';
    expect(warFormatted).toContain('1941~1951년 가계 자산 -22만');
    expect(warFormatted).not.toContain('투자');
    expect(warFormatted).not.toMatch(/[·—:]/);

    const feedbackBarHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeTurnFeedbackBar, { transition: warTransition }),
    );
    expect(feedbackBarHtml).toContain('41~51년 가계 자산');
    expect(feedbackBarHtml).not.toContain('투자');

    const modernChildBreakdown = formatTurnDeltaBreakdown({
      ...warTransition,
      fromYear: 2012,
      toYear: 2022,
      yearsElapsed: 10,
      toAge: 10,
    });
    expect(modernChildBreakdown).toContain('가계 자산');
    expect(modernChildBreakdown).not.toContain('투자');

    const modernAdultBreakdown = formatTurnDeltaBreakdown({
      ...warTransition,
      fromYear: 2018,
      toYear: 2023,
      yearsElapsed: 5,
      toAge: 35,
    });
    expect(modernAdultBreakdown).toContain('2018~2022년 투자');

    // 6. 4-regime variations on market_floor & office in historic (1952) & modern (2018)
    for (const loc of ['market_floor', 'office'] as const) {
      for (const yr of [1952, 2018]) {
        const regimeSvgs = new Set<string>();
        for (const regime of ['expansion', 'sideways', 'rate_shock', 'crash'] as const) {
          const expectedTone = regime === 'sideways' ? 'steady' : regime;
          const svg = serializeSvgTreeToString({
            viewBox: DIORAMA_VIEWBOX,
            width: 720,
            height: 480,
            nodes: buildDioramaSvgTree(
              deriveDioramaSceneFromState(
                { ...baseState, age: 34, year: yr, currentMarket: { ...baseState.currentMarket, regime } },
                { location: loc },
              ),
              DIORAMA_CSS_PALETTE,
              `c12-${loc}-${yr}-${regime}`,
            ),
          });
          expect(svg).toContain(`data-il-venue-regime="${expectedTone}"`);
          regimeSvgs.add(svg);
        }
        expect(regimeSvgs.size, `Expected 4 distinct regime SVGs for ${loc} (${yr})`).toBe(4);
      }
    }

    // 7. Cycle 12 structural split: InvestorLifePlayingStage.tsx < 700 lines & delegates to InvestorLifeEventPanel
    const playingStageSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/components/investor-life/InvestorLifePlayingStage.tsx', import.meta.url)),
      'utf-8',
    );
    expect(playingStageSrc.split(/\r?\n/).length).toBeLessThan(700);
    expect(playingStageSrc).toContain('InvestorLifeEventPanel');

    // 8. Deep regression locks: park_gym visible sky (clear/wartime/storm/night), single wartime storm sky-mood,
    //    1950-1953 home X-tape, pre-1975 home startup/trader/vest/hover-glyph/screen_glow guards,
    //    narrow-window sun/cloud clearance, clean SVG <g> (zero transform=""), and ChronicleList childhood label
    const parkClearSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1920 }, { location: 'park_gym' }),
        DIORAMA_CSS_PALETTE,
        'c12-park-clear',
      ),
    });
    expect(parkClearSvg).toContain('cx="668" cy="38" r="13"');
    expect(parkClearSvg).not.toContain('cx="1368"');

    const parkWarSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1952 }, { location: 'park_gym' }),
        DIORAMA_CSS_PALETTE,
        'c12-park-war',
      ),
    });
    expect(parkWarSvg).toContain('data-il-sky-mood="wartime"');
    expect(parkWarSvg).not.toContain('-205.5');
    expect(parkWarSvg).not.toContain('transform=""');

    const parkWarStormSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(
          { ...baseState, age: 30, year: 1950 },
          { location: 'park_gym', atmosphere: 'crisis' },
        ),
        DIORAMA_CSS_PALETTE,
        'c12-park-storm',
      ),
    });
    expect(parkWarStormSvg.match(/data-il-sky-mood="wartime"/g) ?? []).toHaveLength(1);
    expect(parkWarStormSvg).not.toContain('y1="-405"');
    expect(parkWarStormSvg).toContain('y1="15"');

    const parkNightSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(
          { ...baseState, age: 30, year: 1952 },
          {
            location: 'park_gym',
            reaction: {
              reactionKey: 'park-night',
              activity: 'study_focus',
              pose: 'stand',
              characterXOffset: 0,
              lighting: 'night_study',
              visitor: 'none',
              bubbleIcon: 'none',
              summaryTitle: '',
              summaryDetail: '',
              tone: 'neutral',
            },
          },
        ),
        DIORAMA_CSS_PALETTE,
        'c12-park-night',
      ),
    });
    expect(parkNightSvg).toContain('M 672 27 A 11.5');
    expect(parkNightSvg).not.toContain('M 1372 -393');

    // 1950-1953 home scenes (both hanok_floor and owned_home) render wartime X-tape & smoke; 1948 peacetime home does not
    for (const housing of ['parents', 'owner'] as const) {
      const homeWarSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1952, housing }, { location: 'home' }),
          DIORAMA_CSS_PALETTE,
          `c12-home-1952-${housing}`,
        ),
      });
      expect(homeWarSvg, `1952 home (${housing}) must include wartime X-tape`).toContain('data-il-wartime-tape="true"');
      expect(homeWarSvg, `1952 home (${housing}) must include wartime smoke`).toContain('data-il-wartime-smoke="true"');
      expect(homeWarSvg).not.toContain('transform=""');
    }
    const home1948Svg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1948, housing: 'owner' }, { location: 'home' }),
        DIORAMA_CSS_PALETTE,
        'c12-home-1948',
      ),
    });
    expect(home1948Svg).not.toContain('data-il-wartime-tape');
    expect(home1948Svg).not.toContain('data-il-wartime-smoke');

    // Pre-1975 home scenes with startup_founder / fulltime_trader and 1965 trader_vest contain zero stock polyline charts
    for (const career of ['startup_founder', 'fulltime_trader'] as const) {
      const preHomeCareerSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState(
            { ...baseState, age: 32, year: 1965, career, housing: 'owner' },
            { location: 'home' },
          ),
          DIORAMA_CSS_PALETTE,
          `c12-pre1975-home-${career}`,
        ),
      });
      expect(preHomeCareerSvg, `Pre-1975 home (${career}) must not draw stock polyline charts`).not.toContain('<polyline');
    }

    // Direct pre-1975 stage render sanitizes data-* attributes & replaces market_floor hover chart arrow with balance scale
    const rawPre1975StageHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeDioramaStage, {
        spec: {
          ...forcedPre1975Spec,
          fx: 'chart_surge',
          reaction: {
            ...forcedPre1975Spec.reaction!,
            pose: 'chart_check',
            lighting: 'screen_glow',
            bubbleIcon: 'chart',
          },
        },
        variant: 'living',
        hoverPreview: { actionId: 'growth_study_finance', location: 'market_floor', lighting: 'cozy_lamp' },
      }),
    );
    expect(rawPre1975StageHtml).toContain('data-pose="desk_work"');
    expect(rawPre1975StageHtml).toContain('data-lighting="cozy_lamp"');
    expect(rawPre1975StageHtml).toContain('data-stage-fx="focus_sparks"');
    expect(rawPre1975StageHtml).toContain('M 12 5 V 19 M 6 9 H 18');
    expect(rawPre1975StageHtml).not.toContain('M 5 15 L 9.5 11 L 13 13 L 19 6.5');

    // Narrow clerestory window in 1920 market_floor keeps sun strictly right of muntin x=67 & cloud left of x=67
    const mf1920Svg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({ ...baseState, age: 30, year: 1920 }, { location: 'market_floor' }),
        DIORAMA_CSS_PALETTE,
        'c12-mf-1920',
      ),
    });
    expect(mf1920Svg).toContain('cx="88.3" cy="96" r="7.5"');
    expect(mf1920Svg).not.toContain('cx="56" cy="108"');
    expect(mf1920Svg).not.toContain('transform=""');

    // InvestorLifeChronicleList passes toAge so modern childhood entries consistently show "가계 자산" (never "투자")
    const modernChildChronicleHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChronicleList, {
        chronicle: [
          {
            age: 0,
            year: 2012,
            yearsElapsed: 10,
            eventId: 'opening_doljabi',
            eventTitle: '첫 돌잡이',
            choiceLabel: '주판알 쥐기',
            outcomeText: '주판알을 쥐었습니다.',
            netWorthMan: 100,
            netWorthDeltaMan: -22,
            choiceNetWorthDeltaMan: 0,
            marketCompoundDeltaMan: -22,
            cashflowDeltaMan: 0,
            isMilestone: false,
            statDeltas: { career: 0, literacy: 4, happiness: 0, health: 0 },
          },
        ],
      }),
    );
    expect(modernChildChronicleHtml).toContain('가계 자산');
    expect(modernChildChronicleHtml).not.toContain('투자');

    // CSS --f1 isolation lock: [data-il-reaction-key] explicitly resets --f1 so it never inherits .il-stage-rig zoom
    const ilCssSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url)),
      'utf-8',
    );
    expect(ilCssSrc).toMatch(/\[data-il-reaction-key\]\s*\{[^}]*--f1:\s*scale\(1\)/);
  });

  it('Cycle 13 invariants: epilogue independent lazy chunk, <720-line splits, outdoor park_gym nocturnal lighting, multi-era 1965-2072 authenticity & hub-deck prose parity', () => {
    // 1. astro.config.mjs restores independent investor-life-epilogue lazy chunk & keeps EpilogueErrorBoundary in birth shell
    const astroCfg = fs.readFileSync(
      fileURLToPath(new URL('../astro.config.mjs', import.meta.url)),
      'utf-8',
    );
    const epiMatch = astroCfg.match(/InvestorLifeEpilogueStage\.tsx[\s\S]{0,600}return '([^']+)'/);
    expect(epiMatch?.[1]).toBe('investor-life-epilogue');
    const boundaryMatch = astroCfg.match(/EpilogueErrorBoundary\.tsx[\s\S]{0,300}return '([^']+)'/);
    expect(boundaryMatch?.[1]).toBe('investor-life-birth');
    const skyMatch = astroCfg.match(/diorama-sky-lighting\.ts[\s\S]{0,600}return '([^']+)'/);
    expect(skyMatch?.[1]).toBe('investor-life-stage-shared');
    const shareChartMatch = astroCfg.match(/share-card-chart-canvas\.ts[\s\S]{0,120}return '([^']+)'/);
    expect(shareChartMatch?.[1]).toBe('investor-life-share-card');

    // If production dist/_astro exists, verify independent epilogue chunk & zero static import from birth/play-runtime
    const distAstroDir = fileURLToPath(new URL('../dist/_astro', import.meta.url));
    if (fs.existsSync(distAstroDir)) {
      const files = fs.readdirSync(distAstroDir);
      const epiFile = files.find((f) => f.startsWith('investor-life-epilogue.') && f.endsWith('.js'));
      const birthFile = files.find((f) => f.startsWith('investor-life-birth.') && f.endsWith('.js'));
      const playFile = files.find((f) => f.startsWith('play-runtime-entry.') && f.endsWith('.js'));
      expect(epiFile).toBeTruthy();
      if (birthFile && epiFile) {
        const birthSrc = fs.readFileSync(`${distAstroDir}/${birthFile}`, 'utf-8');
        expect(birthSrc).not.toContain(`from"./${epiFile}"`);
      }
      if (playFile && epiFile) {
        const playSrc = fs.readFileSync(`${distAstroDir}/${playFile}`, 'utf-8');
        expect(playSrc).not.toContain(`from"./${epiFile}"`);
      }
    }

    // 2. Preemptive <720-line modularization guards on avatar-diorama, diorama-venues-shared & share-card-canvas
    for (const rel of [
      '../src/lib/investor-life/avatar-diorama.ts',
      '../src/lib/investor-life/diorama-venues-shared.ts',
      '../src/lib/investor-life/share-card-canvas.ts',
    ]) {
      const lineCount = fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8').split(/\r?\n/).length;
      expect(lineCount, `${rel} must remain buffered below 720 lines`).toBeLessThan(720);
    }

    // 3. Outdoor park_gym nighttime (night_study) & cozy_lamp lighting: zero floating indoor ceiling cone
    const birth = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(birth.profile, birth.nextRngState, 'birth'));
    const mkParkSvg = (year: number, lighting: 'night_study' | 'cozy_lamp') =>
      serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState(
            { ...baseState, age: year >= 2056 ? 95 : 30, year, bioAugmentLevel: year >= 2056 ? 3 : 0 },
            {
              location: 'park_gym',
              reaction: {
                reactionKey: `c13-park-${year}-${lighting}`,
                activity: lighting === 'night_study' ? 'study_focus' : 'rest_tea',
                pose: 'stand',
                characterXOffset: 0,
                lighting,
                visitor: 'none',
                bubbleIcon: 'none',
                summaryTitle: '테스트',
                summaryDetail: '테스트',
                tone: 'neutral',
                location: 'park_gym',
              },
            },
          ),
          DIORAMA_CSS_PALETTE,
          `c13-park-${year}-${lighting}`,
        ),
      });

    for (const yr of [1952, 1965, 1997, 2026, 2072]) {
      const nightSvg = mkParkSvg(yr, 'night_study');
      expect(nightSvg, `park_gym ${yr} night_study must not draw indoor ceiling cone`).not.toContain('M 308 42');
      expect(nightSvg, `park_gym ${yr} night_study must emit seamless full-bleed diagonal moonlight`).toContain('M 872 -420 L 956 -420 L 435 600 L 259 600 Z');
      if (yr >= 1975) {
        expect(nightSvg, `park_gym ${yr} night_study must emit arched park streetlamp cone`).toContain('M 148 208 L 172 208 L 238 386 A 78 16 0 0 1 82 386 Z');
        expect(nightSvg, `park_gym ${yr} night_study must emit concentric streetlamp ground pool`).toContain('cx="160" cy="386"');
      } else {
        expect(nightSvg, `historic park_gym ${yr} must not emit modern globe streetlamp cone`).not.toContain('M 148 208');
      }
      const cozySvg = mkParkSvg(yr, 'cozy_lamp');
      expect(cozySvg, `park_gym ${yr} cozy_lamp must not draw floating ceiling cone`).not.toContain('M 302 42');
      expect(cozySvg, `park_gym ${yr} cozy_lamp must not blaze midday streetlamp cone`).not.toContain('M 148 208');
      if (yr === 1952) {
        expect(cozySvg, 'wartime 1952 park_gym cozy_lamp must not cast sunny golden shaft through smoke').not.toContain('M 710 -420');
      } else {
        expect(cozySvg, `non-wartime park_gym ${yr} cozy_lamp must extend full-bleed warm shaft to y=600`).toContain('M 710 -420 L 910 -420 L 447 600 L 200 600 Z');
      }
    }

    // 4. Multi-era 1952-2072 visual authenticity locks across home & venues
    const renderEraLoc = (
      year: number,
      loc: DioramaStageLocation,
      extra?: Partial<typeof baseState>,
    ) =>
      serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState(
            {
              ...baseState,
              age: year >= 2056 ? 110 : 32,
              year,
              bioAugmentLevel: year >= 2056 ? 3 : 0,
              stats: { ...baseState.stats, health: 80, happiness: 76 },
              ...extra,
            },
            { location: loc },
          ),
          DIORAMA_CSS_PALETTE,
          `c13-${year}-${loc}`,
        ),
      });

    // 4a. Pre-1975 home fitness prop uses woven straw mat + wooden jump rope (no modern rolled yoga mat / iron dumbbell)
    const home1952 = renderEraLoc(1952, 'home');
    expect(home1952).toContain('M 56 20 Q 68 8 80 20');
    expect(home1952).not.toContain('x="0" y="8" width="46" height="15" rx="7"');
    const home2026 = renderEraLoc(2026, 'home');
    expect(home2026).toContain('x="0" y="8" width="46" height="15" rx="7"');

    // 4b. 2072 future bio_sanctuary solo shelf replaces retro 1970s vinyl LP disc with bio-glass shelf & hovering orb
    const home2072 = renderEraLoc(2072, 'home', { housing: 'owner', cashMan: 50000 });
    expect(home2072).not.toContain('cx="70" cy="13" r="10"');
    expect(home2072).toContain('cx="72" cy="11" r="10"');

    // 4c. School: 1975/1988/1997 use fluorescent tube light; 2008/2026 use LCD beam projector; dark-safe inner chalkboard slate
    for (const yr of [1975, 1988, 1997]) {
      const sch = renderEraLoc(yr, 'school');
      expect(sch, `school ${yr} must use fluorescent ceiling tube`).toContain('x="304" y="26" width="112" height="8"');
      expect(sch, `school ${yr} must not mount modern LCD projector`).not.toContain('x="336" y="24" width="48" height="14"');
      expect(sch, `school ${yr} chalkboard must keep dark-safe 0.42 slate fill-opacity`).toContain('fill-opacity="0.42"');
    }
    for (const yr of [2008, 2026]) {
      expect(renderEraLoc(yr, 'school')).toContain('x="336" y="24" width="48" height="14"');
    }

    // 4d. Office: 1975 mechanical typewriter, 1988/1997 chunky CRT, 2008/2026 slim LCD
    const off1975 = renderEraLoc(1975, 'office');
    expect(off1975).toContain('x="18" y="24" width="34" height="16"');
    expect(off1975).not.toContain('x="12" y="14" width="56" height="36"');
    const off1997 = renderEraLoc(1997, 'office');
    expect(off1997).toContain('x="16" y="18" width="44" height="24"');
    const off2026 = renderEraLoc(2026, 'office');
    expect(off2026).toContain('x="12" y="14" width="56" height="36"');

    // 4e. Market floor: 1975 vintage desk console + analog right pedestal (zero flat LCD); 1997 beige CRT pedestal; 2072 bio-glass pedestal
    const mf1975 = renderEraLoc(1975, 'market_floor');
    expect(mf1975).toContain('cx="78" cy="46" r="6"');
    expect(mf1975).toContain('M 54 44 Q 62 50 74 46');
    expect(mf1975).not.toContain('x="74" y="14" width="56" height="34"');
    expect(mf1975).not.toContain('x="34" y="18" width="56" height="36"');
    const mf1997 = renderEraLoc(1997, 'market_floor');
    expect(mf1997).toContain('x="34" y="18" width="56" height="36" rx="4" fill="var(--il-dio-wall-alt');
    const mf2072 = renderEraLoc(2072, 'market_floor');
    expect(mf2072).toContain('x="34" y="18" width="56" height="36" rx="8" fill="var(--il-dio-sky-bio');
    expect(renderEraLoc(2026, 'market_floor')).toContain('x="74" y="14" width="56" height="34"');

    // 4f. Airport: 1975/1988 classic hardside top-handle suitcase (no telescoping roller wheels); 1997+ modern roller carry-on
    for (const yr of [1975, 1988]) {
      const air = renderEraLoc(yr, 'airport');
      expect(air, `airport ${yr} must use classic hardside suitcase`).toContain('M 33 50 C 33 38 57 38 57 50');
      expect(air, `airport ${yr} must not draw post-1990 roller wheels`).not.toContain('cx="26" cy="111" r="4"');
    }
    expect(renderEraLoc(1997, 'airport')).toContain('cx="26" cy="111" r="4"');

    // 4g. Bio lab: 1975-2026 modern reagent glassware cabinet; sci-fi bio pod reserved strictly for future (2072)
    for (const yr of [1975, 1988, 1997, 2008, 2026]) {
      const lab = renderEraLoc(yr, 'bio_lab');
      expect(lab, `modern bio_lab ${yr} must use stainless reagent cabinet`).toContain('x="12" y="26" width="94" height="136"');
      expect(lab, `modern bio_lab ${yr} must not render future sci-fi bio pod`).not.toContain('M 14 162 L 14 60 C 14 20');
    }
    expect(renderEraLoc(2072, 'bio_lab')).toContain('M 14 162 L 14 60 C 14 20');

    // 4h. Zero <text> & zero empty transform across all 7 audited eras x 11 locations + CSS landscape cascade lock
    for (const yr of [1965, 1975, 1988, 1997, 2008, 2026, 2072]) {
      for (const loc of ['home', ...EXTERNAL_STAGE_LOCATION_IDS] as const) {
        const svg = renderEraLoc(yr, loc);
        expect(svg, `${yr} ${loc} must contain zero SVG <text>`).not.toContain('<text');
        expect(svg, `${yr} ${loc} must contain zero empty transform`).not.toContain('transform=""');
      }
    }
    const c13Css = fs.readFileSync(fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url)), 'utf-8');
    expect(c13Css).toContain('[data-il-tablet-col] { width: 100%; max-width: 624px; margin: auto; flex: 0 1 auto; }');
    expect(c13Css.indexOf('[data-il-story-flow] { margin-block: 0; }')).toBeGreaterThan(
      c13Css.indexOf('[data-il-tablet-col] { width: 100%;'),
    );
  });

  it('Cycle 14 invariants: <680-line splits, 1975-1987 manual chalk market_floor vs 1988+ computerized, 1900-1949 non-wartime & 1966-1974 industrialization authenticity', () => {
    // 1. Preemptive <680-line modularization & chunk registration locks
    for (const rel of [
      '../src/components/investor-life/InvestorLifeEpilogueStage.tsx',
      '../src/lib/investor-life/diorama-venues-work.ts',
      '../src/lib/investor-life/diorama-venues-finance.ts',
      '../src/lib/investor-life/diorama-venues-life.ts',
    ]) {
      const lineCount = fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8').split(/\r?\n/).length;
      expect(lineCount, `${rel} must remain buffered <= 680 lines`).toBeLessThanOrEqual(680);
    }
    const astroCfg = fs.readFileSync(fileURLToPath(new URL('../astro.config.mjs', import.meta.url)), 'utf-8');
    expect(astroCfg).toContain("clean.endsWith('/src/components/investor-life/InvestorLifeEpilogueReviewGrid.tsx')");
    expect(astroCfg).toContain("clean.endsWith('/src/lib/investor-life/diorama-venues-finance.ts')");

    const birth = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(birth.profile, birth.nextRngState, 'birth'));
    const renderScene = (
      year: number,
      loc: DioramaStageLocation,
      extra?: Partial<typeof baseState>,
    ) =>
      serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState(
            {
              ...baseState,
              age: loc === 'school' ? 12 : 32,
              year,
              career: loc === 'school' ? 'student' : 'sme_office',
              stats: { ...baseState.stats, health: 78, happiness: 72 },
              ...extra,
            },
            { location: loc },
          ),
          DIORAMA_CSS_PALETTE,
          `c14-${year}-${loc}`,
        ),
      });

    // 2. 1975~1987 pre-computerization market_floor uses handwritten chalk/wood board (4 distinct regimes, zero 3-panel LED screen); 1988+ uses electronic board
    for (const yr of [1975, 1980, 1984, 1987]) {
      const regimeSvgs = new Set<string>();
      for (const regime of ['expansion', 'sideways', 'rate_shock', 'crash'] as const) {
        const svg = renderScene(yr, 'market_floor', {
          currentMarket: { ...baseState.currentMarket, year: yr, regime },
        });
        expect(svg, `${yr} ${regime} market_floor must render manual chalkboard`).toContain('data-il-manual-quote-board="true"');
        expect(svg, `${yr} ${regime} market_floor must not render 1988+ 3-panel digital screen`).not.toContain('x="102" y="58" width="516" height="174"');
        expect(svg, `${yr} ${regime} market_floor must keep dark-safe 0.62 chalkboard slate`).toContain('fill-opacity="0.62"');
        regimeSvgs.add(svg);
      }
      expect(regimeSvgs.size, `${yr} manual market_floor must vary across all 4 regimes`).toBe(4);
    }
    for (const yr of [1988, 1997, 2026]) {
      const svg = renderScene(yr, 'market_floor');
      expect(svg, `${yr} market_floor must render computerized 3-panel screen`).toContain('x="102" y="58" width="516" height="174"');
      expect(svg, `${yr} market_floor must not render pre-1988 manual board`).not.toContain('data-il-manual-quote-board');
    }

    // 3. 1900~1949 non-wartime & 1952 wartime historical locks: overcast 1905 no golden sunbeam (including park_gym cozy_lamp), pre-1956 home(owner/rich/jeonse) hanok_floor & zero luxury chandelier/monstera, pre-1975 freelancer no modern architect lamp, dark-safe deed roofs, pre-1927 cafe no radio, 1946 market skyline
    for (const loc of ['home', 'school', 'office'] as const) {
      const svg1905 = renderScene(1905, loc, { housing: 'owner', cashMan: 25000 });
      expect(svg1905, `1905 overcast ${loc} must render overcast mood`).toContain('data-il-sky-mood="overcast"');
      expect(svg1905, `1905 overcast ${loc} must not cast golden ochre sunbeam`).not.toContain('fill="var(--il-dio-ochre, #C89C5C)" fill-opacity="0.06"');
    }
    const park1905Cozy = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState(
          { ...baseState, age: 30, year: 1905, stats: { ...baseState.stats, health: 78, happiness: 72 } },
          {
            location: 'park_gym',
            reaction: {
              reactionKey: 'c14-1905-park-cozy',
              activity: 'rest_tea',
              pose: 'stand',
              characterXOffset: 0,
              lighting: 'cozy_lamp',
              visitor: 'none',
              bubbleIcon: 'none',
              summaryTitle: '테스트',
              summaryDetail: '테스트',
              tone: 'neutral',
              location: 'park_gym',
            },
          },
        ),
        DIORAMA_CSS_PALETTE,
        'c14-1905-park-cozy',
      ),
    });
    expect(park1905Cozy, '1905 overcast park_gym cozy_lamp must not cast sunny shaft').not.toContain('M 710 -420');

    for (const yr of [1905, 1920, 1935, 1946, 1952]) {
      expect(deriveRoomTier({ year: yr, housing: 'owner', netWorthMan: 120_000, bioAugmentLevel: 0, age: 35 })).toBe('hanok_floor');
      expect(deriveRoomTier({ year: yr, housing: 'jeonse', netWorthMan: 5_000, bioAugmentLevel: 0, age: 35 })).toBe('hanok_floor');
      const richOwnerHome = renderScene(yr, 'home', { housing: 'owner', cashMan: 110_000 });
      expect(richOwnerHome, `${yr} rich home(owner) must use traditional hanok lantern`).toContain('x="344" y="20" width="32" height="26"');
      expect(richOwnerHome, `${yr} rich home(owner) must never render penthouse chandelier`).not.toContain('x1="312" y1="22" x2="408" y2="22"');
      expect(richOwnerHome, `${yr} rich home(owner) must never render modern floor lamp + monstera`).not.toContain('translate(556, 206)');
      expect(richOwnerHome, `${yr} rich home(owner) must use dark-safe p.ink hanok deed roof`).toContain('stroke="var(--il-dio-ink, #2C2925)" stroke-width="2.1"');
      expect(richOwnerHome, `${yr} home(owner) must use hanok deed frame, not modern blue apartment floorplan`).not.toContain('x="8" y="8" width="80" height="50" fill="var(--il-dio-slate-soft');
      const freeHome = renderScene(yr, 'home', { housing: 'jeonse', career: 'freelancer' });
      expect(freeHome, `${yr} freelancer home must not render modern articulated desk lamp`).not.toContain('M 18 58 L 24 24 L 42 18');
    }
    const cafe1920 = renderScene(1920, 'cafe_street');
    const cafe1946 = renderScene(1946, 'cafe_street');
    expect(cafe1920, 'pre-1927 cafe_street must show ceramic tea jars, no radio').toContain('cx="24" cy="52"');
    expect(cafe1920, 'pre-1927 cafe_street must not render vacuum-tube radio').not.toContain('x="12" y="42" width="46" height="22"');
    expect(cafe1946, '1946 cafe_street includes vintage wooden tabletop radio').toContain('x="12" y="42" width="46" height="22"');
    expect(renderScene(1946, 'office')).not.toBe(renderScene(1920, 'office'));

    // 1975~1987 manual chalkboard coral flip plaque keeps dark-safe faceInk bar & 1975~1984 rotary phone includes handset
    const mf1978Crash = renderScene(1978, 'market_floor', {
      currentMarket: { ...baseState.currentMarket, year: 1978, regime: 'crash' },
    });
    expect(mf1978Crash, '1978 crash coral flip plaques must use dark-safe faceInk stroke').toContain('stroke="var(--il-dio-face-ink, #26221E)" stroke-width="1.8"');
    expect(mf1978Crash, '1978 market_floor desk rotary phone must include dark-safe handset bar').toContain('x="62" y="30" width="32" height="4.5"');

    // 4. 1966~1974 industrialization transition locks (1968, 1972)
    for (const yr of [1968, 1972]) {
      expect(deriveRoomTier({ year: yr, housing: 'owner', netWorthMan: 120_000, bioAugmentLevel: 0, age: 35 })).toBe('owned_home');
      const home = renderScene(yr, 'home', { housing: 'monthly_rent' });
      const richOwnerHome = renderScene(yr, 'home', { housing: 'owner', cashMan: 110_000 });
      const school = renderScene(yr, 'school');
      const office = renderScene(yr, 'office');
      const market = renderScene(yr, 'market_floor');
      const cafe = renderScene(yr, 'cafe_street');
      const park = renderScene(yr, 'park_gym');
      const clinic = renderScene(yr, 'clinic');
      const airport = renderScene(yr, 'airport');
      const contract = renderScene(yr, 'contract_office');
      const bioLab = renderScene(yr, 'bio_lab');

      // Zero 1910s kerosene oil lamp (rx="2.3" ry="4.2") in electrified 1968/1972 school/office/home & zero modern penthouse/blueprint in pre-1975 owner home
      expect(home, `${yr} electrified home desk must not render kerosene oil lamp`).not.toContain('rx="2.3" ry="4.2"');
      expect(richOwnerHome, `${yr} rich owner home must not render penthouse chandelier or monstera`).not.toContain('translate(556, 206)');
      expect(richOwnerHome, `${yr} owner home must use urban slab house deed, not modern blue apartment floorplan`).not.toContain('x="8" y="8" width="80" height="50" fill="var(--il-dio-slate-soft');
      expect(school, `${yr} school desk must not render kerosene oil lamp`).not.toContain('rx="2.3" ry="4.2"');
      expect(office, `${yr} office desk must not render kerosene oil lamp`).not.toContain('rx="2.3" ry="4.2"');
      // Zero stock polylines pre-1975
      expect(home, `${yr} home must contain zero stock polylines`).not.toContain('<polyline');
      expect(market, `${yr} market_floor must contain zero stock polylines`).not.toContain('<polyline');
      // Industrialization transition signature props
      expect(school, `${yr} school must use hanging fluorescent ceiling tube`).toContain('x="304" y="26" width="112" height="8"');
      expect(clinic, `${yr} clinic must use hanging fluorescent ceiling tube`).toContain('x="304" y="26" width="112" height="8"');
      expect(bioLab, `${yr} bio_lab must use hanging fluorescent ceiling tube`).toContain('x="304" y="26" width="112" height="8"');
      expect(office, `${yr} office must use rotary dial telephone`).toContain('r="5.2"');
      expect(market, `${yr} market_floor must use rotary dial telephone & fluorescent tubes`).toContain('r="5.2"');
      expect(market, `${yr} market_floor must use dual fluorescent tubes`).toContain('x="204" y="26" width="108" height="8"');
      expect(cafe, `${yr} cafe_street must render dabang turntable platter`).toContain('cx="32" cy="49" rx="14" ry="4.2"');
      expect(park, `${yr} park_gym flagpole must clear factory smokestack at x=200`).toContain('x1="200" y1="152" x2="200" y2="272"');
      expect(airport, `${yr} airport must use strapped valise, not 1920s cloth bundle`).toContain('x="86" y="72" width="38" height="38"');
      expect(contract, `${yr} contract_office must use urban slab house plaque & rotary phone`).toContain('r="5.2"');
      expect(contract, `${yr} contract_office must use hanging fluorescent ceiling tube`).toContain('x="304" y="26" width="112" height="8"');

      // Zero <text> & zero empty transform across all 11 locations in 1968 & 1972
      for (const loc of ['home', ...EXTERNAL_STAGE_LOCATION_IDS] as const) {
        const svg = renderScene(yr, loc);
        expect(svg, `${yr} ${loc} must contain zero SVG <text>`).not.toContain('<text');
        expect(svg, `${yr} ${loc} must contain zero empty transform`).not.toContain('transform=""');
      }
    }
  });

  it('Cycle 15 invariants: <650-line splits, 2027-2150 future/bio 11-venue craft, aura/lighting/dome geometry, dark portrait & epilogue/album/share-card parity', () => {
    // 1. Preemptive <650-line modularization locks, chunk registration & clean engineering history
    for (const rel of [
      '../src/lib/investor-life/diorama-svg-builder.ts',
      '../src/lib/investor-life/diorama-room-props-svg.ts',
      '../src/lib/investor-life/diorama-crowd-svg.ts',
      '../src/lib/investor-life/diorama-habit-props-svg.ts',
      '../src/lib/investor-life/diorama-venues-life-future.ts',
    ]) {
      const lineCount = fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8').split(/\r?\n/).length;
      expect(lineCount, `${rel} must remain buffered below 650 lines`).toBeLessThan(650);
    }
    const astroCfg = fs.readFileSync(fileURLToPath(new URL('../astro.config.mjs', import.meta.url)), 'utf-8');
    for (const mod of ['diorama-crowd-svg.ts', 'diorama-habit-props-svg.ts', 'diorama-venues-life-future.ts']) {
      const m = astroCfg.match(new RegExp(`${mod.replace('.', '\\.')}[\\s\\S]{0,1400}?return '([^']+)'`));
      expect(m?.[1], `${mod} must map into investor-life-stage-shared`).toBe('investor-life-stage-shared');
    }
    const historyJson = fs.readFileSync(
      fileURLToPath(new URL('../../../editorial/engineering-reports/history.json', import.meta.url)),
      'utf-8',
    );
    expect(historyJson, 'intermediate 99.78 row must be cleaned from history.json').not.toContain('eng-20261214115349');

    const birth = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(birth.profile, birth.nextRngState, 'birth'));
    const renderFutureScene = (
      year: number,
      location: 'home' | (typeof EXTERNAL_STAGE_LOCATION_IDS)[number],
      opts: {
        age?: number;
        bioAugmentLevel?: number;
        housing?: (typeof baseState)['housing'];
        career?: (typeof baseState)['career'];
        regime?: (typeof baseState)['currentMarket']['regime'];
        lighting?: DioramaLightingMode;
        fx?: 'none' | 'bio_pulse';
      } = {},
    ) => {
      const age = opts.age ?? (year >= 2085 ? 95 : 35);
      const bioAugmentLevel = opts.bioAugmentLevel ?? (year >= 2120 ? 3 : year >= 2085 ? 1 : 0);
      const state: typeof baseState = {
        ...baseState,
        age,
        year,
        housing: opts.housing ?? 'owner',
        career: opts.career ?? 'tech_it',
        bioAugmentLevel,
        cashMan: 25_000,
        currentMarket: { ...baseState.currentMarket, year, regime: opts.regime ?? 'expansion' },
        stats: { ...baseState.stats, health: 86, happiness: 82 },
      };
      const spec = deriveDioramaSceneFromState(state, {
        location,
        ...(opts.lighting || opts.fx
          ? {
              reaction: {
                reactionKey: `c15-${year}-${location}-${opts.lighting ?? 'default'}`,
                activity: 'rest_tea',
                pose: 'stand',
                characterXOffset: 0,
                lighting: opts.lighting ?? 'default',
                visitor: 'none',
                bubbleIcon: 'none',
                summaryTitle: '테스트',
                summaryDetail: '테스트',
                tone: 'neutral',
                location,
                ...(opts.fx && opts.fx !== 'none' ? { fx: opts.fx } : {}),
              },
            }
          : {}),
      });
      return serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_CSS_PALETTE, `c15-${year}-${location}`),
      });
    };

    // 2. All 11 venues distinguish 2032 AI future & 2085 bio-longevity from 2022 modern and separate 2032 AI vs 2085+ Bio
    for (const loc of ['home', ...EXTERNAL_STAGE_LOCATION_IDS] as const) {
      const s2022 = renderFutureScene(2022, loc, { age: 35, bioAugmentLevel: 0 });
      const s2032 = renderFutureScene(2032, loc, { age: 35, bioAugmentLevel: 0 });
      const s2055 = renderFutureScene(2055, loc, { age: 50, bioAugmentLevel: 0 });
      const s2085 = renderFutureScene(2085, loc, { age: 92, bioAugmentLevel: 1 });
      const s2120 = renderFutureScene(2120, loc, { age: 122, bioAugmentLevel: 3 });

      expect(s2032, `${loc} 2032 AI future must evolve visibly beyond 2022 modern`).not.toBe(s2022);
      expect(s2085, `${loc} 2085 bio era must evolve visibly beyond 2022 modern`).not.toBe(s2022);
      expect(s2085, `${loc} 2085 bio era must evolve visibly beyond 2032 AI era`).not.toBe(s2032);
      for (const [label, svg] of [['2032', s2032], ['2055', s2055], ['2085', s2085], ['2120', s2120]] as const) {
        expect(svg, `${label} ${loc} must contain zero SVG <text>`).not.toContain('<text');
        expect(svg, `${label} ${loc} must contain zero empty transform`).not.toContain('transform=""');
      }
    }

    // 3. market_floor future holo-dome curves stay mathematically inside M 104 226 C 118 42 602 42 616 226 Z for all 4 regimes
    const domeYAtX = (targetX: number): number => {
      // Binary search cubic Bezier t for x(t) = (1-t)^3*104 + 3(1-t)^2*t*118 + 3(1-t)*t^2*602 + t^3*616
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 40; i += 1) {
        const mid = (lo + hi) / 2;
        const u = 1 - mid;
        const x = u * u * u * 104 + 3 * u * u * mid * 118 + 3 * u * mid * mid * 602 + mid * mid * mid * 616;
        if (x < targetX) lo = mid;
        else hi = mid;
      }
      const t = (lo + hi) / 2;
      const u = 1 - t;
      return u * u * u * 226 + 3 * u * u * t * 42 + 3 * u * t * t * 42 + t * t * t * 226;
    };
    for (const regime of ['expansion', 'sideways', 'rate_shock', 'crash'] as const) {
      const mfSvg = renderFutureScene(2085, 'market_floor', { regime });
      const polyMatches = Array.from(mfSvg.matchAll(/<polyline[^>]*points="([^"]+)"/g));
      // Find the large dome curve (x spans > 200px)
      const domeCurve = polyMatches.find((m) => {
        const pts = m[1]!.trim().split(/\s+/).map((pair) => pair.split(',').map(Number));
        return pts.length >= 4 && pts[pts.length - 1]![0]! - pts[0]![0]! > 200;
      });
      expect(domeCurve, `market_floor future ${regime} must render holo-dome curve`).toBeDefined();
      for (const pair of domeCurve![1]!.trim().split(/\s+/)) {
        const [px, py] = pair.split(',').map(Number);
        const minDomeY = domeYAtX(px!);
        expect(py!, `market_floor ${regime} point (${px},${py}) must remain strictly inside holo-dome (ceiling ${minDomeY.toFixed(1)})`).toBeGreaterThan(minDomeY + 8);
        expect(py!, `market_floor ${regime} point (${px},${py}) must stay above dome base y=226`).toBeLessThan(222);
      }
    }

    // 4. Outdoor storm rain full-height band, airport flush flank fixtures & downlights (night_study + cozy_lamp), per-venue screen_glow (zero window washout), era-matched non-overlapping cafe twin beams & banquet halo flush y=35
    const parkStorm = renderFutureScene(2085, 'park_gym', { lighting: 'storm_dim', regime: 'crash' });
    const stormLines = Array.from(parkStorm.matchAll(/<line[^>]*y1="([0-9.]+)"[^>]*y2="([0-9.]+)"/g));
    expect(stormLines.some((m) => Number(m[1]) >= 140 && Number(m[2]) > Number(m[1]) + 10), 'outdoor park_gym storm must include lower-sky rain streaks').toBe(true);

    const airportNight = renderFutureScene(2085, 'airport', { lighting: 'night_study' });
    expect(airportNight, 'future airport must render flush left flank ceiling halo').toContain('cx="85" cy="28" rx="28"');
    expect(airportNight, 'future airport must render flush right flank ceiling halo').toContain('cx="635" cy="28" rx="28"');
    expect(airportNight, 'future airport night_study must align left flank beam flush at y=35').toContain('M 60 35 L 110 35');
    expect(airportNight, 'future airport night_study must align right flank beam flush at y=35').toContain('M 610 35 L 660 35');
    expect(airportNight, 'airport night_study must not cast center cone across night runway').not.toContain('M 308 35');

    const airport2022Cozy = renderFutureScene(2022, 'airport', { age: 35, bioAugmentLevel: 0, lighting: 'cozy_lamp' });
    expect(airport2022Cozy, 'modern airport cozy_lamp must use flank downlights at y=42 instead of bare-ceiling center cone').toContain('M 60 42 L 110 42');
    expect(airport2022Cozy, 'modern airport cozy_lamp must never cast center cone from empty ceiling').not.toContain('M 302 42');

    for (const loc of ['office', 'bio_lab', 'contract_office', 'clinic', 'airport', 'cafe_street', 'school'] as const) {
      const glowSvg = renderFutureScene(loc === 'bio_lab' ? 2120 : 2085, loc, { lighting: 'screen_glow' });
      expect(glowSvg, `${loc} screen_glow must never float giant center ellipse over outdoor window`).not.toContain('cx="360" cy="184"');
    }
    expect(renderFutureScene(2032, 'office', { lighting: 'screen_glow' })).toContain('cx="96" cy="286"');
    expect(renderFutureScene(2120, 'bio_lab', { lighting: 'screen_glow' })).toContain('cx="360" cy="156"');

    const cafe1960Cozy = renderFutureScene(1960, 'cafe_street', { age: 35, bioAugmentLevel: 0, lighting: 'cozy_lamp' });
    expect(cafe1960Cozy, '1960 tin-shade cafe cozy_lamp exits flush at y=43 without overlapping x=360').toContain('M 258 43 L 290 43 L 358 438 L 164 438 Z');
    const cafe1968Cozy = renderFutureScene(1968, 'cafe_street', { age: 35, bioAugmentLevel: 0, lighting: 'cozy_lamp' });
    expect(cafe1968Cozy, '1968 dabang globe cafe cozy_lamp exits cleanly at y=53 width=16').toContain('M 266 53 L 282 53 L 358 438 L 164 438 Z');
    const cafe2022Cozy = renderFutureScene(2022, 'cafe_street', { age: 35, bioAugmentLevel: 0, lighting: 'cozy_lamp' });
    expect(cafe2022Cozy, '2022 modern globe cafe cozy_lamp exits cleanly at y=59 width=18').toContain('M 265 59 L 283 59 L 358 438 L 164 438 Z');
    const cafeCozy = renderFutureScene(2085, 'cafe_street', { lighting: 'cozy_lamp' });
    expect(cafeCozy, 'cafe_street future cozy_lamp must drop left non-overlapping beam from halo at y=35').toContain('M 256 35 L 292 35 L 358 438 L 164 438 Z');
    expect(cafeCozy, 'cafe_street future cozy_lamp must drop right non-overlapping beam from halo at y=35').toContain('M 428 35 L 464 35 L 556 438 L 362 438 Z');

    const banquetCozy = renderFutureScene(2120, 'banquet', { lighting: 'cozy_lamp' });
    expect(banquetCozy, 'banquet future cozy_lamp must align flush at y=35 under ceiling halo').toContain('M 302 35 L 418 35');

    // 5. bio_longevity aura strictly clears y=236 panoramic window sill, bio_pulse centers on hero (cy=294), & dark-safe portrait uses cardSurface
    const bio2120Home = renderFutureScene(2120, 'home', { age: 122, bioAugmentLevel: 3 });
    expect(bio2120Home, 'bio_longevity lv3 outer aura must sit at cy=-52.5 r=30.5 (world top 240.7 > 236 sill)').toContain('cy="-52.5" r="30.5"');
    expect(410 + (-52.5 - 30.5) * 2.04).toBeGreaterThan(236);

    const bioPulseSvg = renderFutureScene(2120, 'bio_lab', { lighting: 'night_study', fx: 'bio_pulse' });
    expect(bioPulseSvg, 'bio_pulse FX must center on protagonist cy=294, not window cy=212').toContain('cx="360" cy="294" r="52"');
    expect(bioPulseSvg).not.toContain('cx="360" cy="212" r="54"');

    const bioPortraitSpec = derivePortraitSpec({
      avatar: baseState.profile.avatar ?? DEFAULT_AVATAR_CUSTOMIZATION,
      age: 122,
      year: 2120,
      bioAugmentLevel: 3,
      career: 'tech_it',
    });
    const bioPortraitSvg = serializeSvgTreeToString({
      viewBox: PORTRAIT_VIEWBOX,
      width: 120,
      height: 120,
      nodes: buildPortraitSvgTree(bioPortraitSpec, DIORAMA_CSS_PALETTE, 'c15-dark-portrait'),
    });
    expect(bioPortraitSvg, 'portrait inner spotlight must use dark-safe cardSurface token, not paperWhite').toContain(
      'cx="40" cy="48" r="30" fill="var(--il-dio-card-surface, #FAF9F5)"',
    );
    expect(bioPortraitSvg).not.toContain('cx="40" cy="48" r="30" fill="var(--il-dio-paper');

    // 6. 1979 paper-floor trader home wall chart, 1997 IMF startup_founder CRT desk & 2055 AI penthouse evolution
    const trader1979Home = renderFutureScene(1979, 'home', {
      age: 42,
      bioAugmentLevel: 0,
      housing: 'monthly_rent',
      career: 'fulltime_trader',
    });
    expect(trader1979Home, '1979 paper-floor trader home must hang framed paper quotation ledger').toContain('x="7" y="7" width="90" height="54" rx="1" fill="var(--il-dio-card-surface');
    expect(trader1979Home, '1979 paper-floor trader home must not hang 1985+ dark electronic monitor').not.toContain('x="0" y="0" width="104" height="68" rx="3" fill="var(--il-dio-face-ink');

    const imf1997Home = renderFutureScene(1997, 'home', {
      age: 52,
      bioAugmentLevel: 0,
      housing: 'monthly_rent',
      career: 'startup_founder',
      regime: 'crash',
    });
    expect(imf1997Home, '1997 startup_founder desk must render chunky CRT monitor').toContain('x="10" y="12" width="54" height="38"');
    expect(imf1997Home, '1997 startup_founder desk must render wide CRT pedestal').toContain('x="26" y="50" width="22" height="8"');
    expect(imf1997Home, '1997 startup_founder desk must not render 2020s dual slim monitors').not.toContain('x="6" y="10" width="46" height="32"');

    const aiPenthouse2055Spec = deriveDioramaSceneFromState({
      ...baseState,
      age: 52,
      year: 2055,
      housing: 'owner',
      career: 'tech_it',
      cashMan: 120_000,
      bioAugmentLevel: 0,
    });
    expect(aiPenthouse2055Spec.roomTier).toBe('penthouse_estate');
    const aiPenthouse2055Svg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(aiPenthouse2055Spec, DIORAMA_CSS_PALETTE, 'c15-2055-ph'),
    });
    expect(aiPenthouse2055Svg, '2055 AI penthouse must use dual-ring architectural halo instead of brass chandelier').toContain('cx="360" cy="28" rx="62"');
    expect(aiPenthouse2055Svg, '2055 AI penthouse must use architectural light pillar + hydroponic glass column').toContain('x="11" y="22" width="18" height="158" rx="9"');
    expect(aiPenthouse2055Svg, '2055 AI penthouse must not hang 2022 beige fabric curtains').not.toContain('M 169 58 L 198 58');

    // 7. Growth Album Modal prev/next whitespace span protection & 320px compact header
    const albumSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/components/investor-life/InvestorLifeGrowthAlbum.tsx', import.meta.url)),
      'utf-8',
    );
    expect(albumSrc).toContain('이전<span className="hidden sm:inline"> 시절</span>');
    expect(albumSrc).toMatch(/<span>\s*이전<span className="hidden sm:inline"> 시절<\/span>\s*<\/span>/);
    expect(albumSrc).toMatch(/<span>\s*다음<span className="hidden sm:inline"> 시절<\/span>\s*<\/span>/);
    expect(albumSrc).toContain('whitespace-nowrap font-bold');

    // 8. Low-asset 1952 scaling (2000 floor) & PNG share-card crimson deficit line parity (clipped + unclipped mock fallback)
    const humbleHistory = [
      { age: 0, year: 1906, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
      { age: 30, year: 1936, netWorthMan: 920, baselineNetWorthMan: 800, financialAssetsMan: 920, homeEquityMan: 0, regime: 'expansion' as const },
      { age: 40, year: 1946, netWorthMan: 1850, baselineNetWorthMan: 1200, financialAssetsMan: 1850, homeEquityMan: 0, regime: 'expansion' as const },
      { age: 46, year: 1952, netWorthMan: 420, baselineNetWorthMan: 950, financialAssetsMan: 420, homeEquityMan: 0, regime: 'crash' as const },
    ];
    const humbleGeo = buildNetWorthChartGeometry(humbleHistory);
    expect(Math.max(...humbleGeo.yTicks.map((t) => t.val)), '1952 low-asset chart must scale tightly around 2,000만 instead of 1억').toBeLessThanOrEqual(2500);
    expect(humbleGeo.peakPoint!.y, '1952 peak 1,850만 must rise into upper third of chart plot').toBeLessThan(humbleGeo.padT + humbleGeo.plotH * 0.25);

    const deficitHistory = [
      { age: 0, year: 1945, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
      { age: 38, year: 1983, netWorthMan: 28600, baselineNetWorthMan: 18000, financialAssetsMan: 28600, homeEquityMan: 0, regime: 'expansion' as const },
      { age: 52, year: 1997, netWorthMan: -12800, baselineNetWorthMan: 27800, financialAssetsMan: -12800, homeEquityMan: 0, regime: 'crash' as const },
    ];
    const strokeColors: string[] = [];
    const filledTexts: string[] = [];
    const mockClipCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineJoin: 'miter',
      lineCap: 'butt',
      font: '',
      textAlign: 'left',
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      fill: vi.fn(),
      stroke(this: { strokeStyle: string }) {
        strokeColors.push(String(this.strokeStyle));
      },
      fillText(txt: string) {
        filledTexts.push(txt);
      },
    } as unknown as CanvasRenderingContext2D;

    drawShareCardNetWorthChart(mockClipCtx, {
      x: 0,
      y: 0,
      w: 580,
      h: 170,
      history: deficitHistory,
      finalAge: 52,
      sansFont: 'sans-serif',
      monoFont: 'monospace',
    });
    expect(strokeColors, 'share-card deficit chart must stroke positive curve in coral').toContain('#D96B4F');
    expect(strokeColors, 'share-card deficit chart must stroke below-zero curve in crimson #C83E4D').toContain('#C83E4D');

    filledTexts.length = 0;
    drawShareCardNetWorthChart(mockClipCtx, {
      x: 0,
      y: 0,
      w: 580,
      h: 170,
      history: humbleHistory,
      finalAge: 46,
      sansFont: 'sans-serif',
      monoFont: 'monospace',
    });
    expect(filledTexts, 'share-card 1952 humble chart must label 2,000만 top tick instead of 1억').toContain('2,000만');
    expect(filledTexts).not.toContain('1억');

    // 9. Strictly non-positive deficit (0 -> -9,500만) & single-point negative (-2,500만): zero coral smudge, zero phantom 2,000만 tick
    const allNegHistory = [
      { age: 0, year: 1967, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
      { age: 27, year: 1994, netWorthMan: -4200, baselineNetWorthMan: 0, financialAssetsMan: -4200, homeEquityMan: 0, regime: 'rate_shock' as const },
      { age: 30, year: 1997, netWorthMan: -9500, baselineNetWorthMan: 0, financialAssetsMan: -9500, homeEquityMan: 0, regime: 'crash' as const },
    ];
    const allNegGeo = buildNetWorthChartGeometry(allNegHistory);
    expect(allNegGeo.hasPositive).toBe(false);
    expect(allNegGeo.hasDeficit).toBe(true);
    expect(Math.max(...allNegGeo.yTicks.map((t) => t.val))).toBe(0);
    const allNegChartHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChart, { history: allNegHistory, birthTierShortLabel: '중위' }),
    );
    expect(allNegChartHtml, 'all-negative InvestorLifeChart must render crimson deficit path').toContain('data-testid="il-chart-deficit-path"');
    expect(allNegChartHtml, 'all-negative InvestorLifeChart must omit positive coral path to avoid coral smudge at 0원').not.toContain('data-testid="il-chart-player-path"');

    // Measure strokes strictly during curve drawing (excluding legend swatch) by tracking stroke calls before legend
    strokeColors.length = 0;
    filledTexts.length = 0;
    drawShareCardNetWorthChart(mockClipCtx, {
      x: 0,
      y: 0,
      w: 580,
      h: 170,
      history: allNegHistory,
      finalAge: 30,
      sansFont: 'sans-serif',
      monoFont: 'monospace',
    });
    expect(filledTexts, 'all-negative share-card chart must not show phantom 2,000만 positive tick').not.toContain('2,000만');
    expect(filledTexts).toContain('0원');
    expect(filledTexts).toContain('-1억');
    // Only the legend swatch (near the end) uses #D96B4F — the player curve itself uses #C83E4D once and #D96B4F once (legend)
    expect(strokeColors.filter((c) => c === '#C83E4D')).toHaveLength(1);
    expect(strokeColors.filter((c) => c === '#D96B4F')).toHaveLength(1);

    // Single-point negative history must also stay NaN-free and omit phantom 2,000만 tick
    const singleNegHistory = [
      { age: 0, year: 1950, netWorthMan: -2500, baselineNetWorthMan: 0, financialAssetsMan: -2500, homeEquityMan: 0, regime: 'crash' as const },
    ];
    filledTexts.length = 0;
    drawShareCardNetWorthChart(mockClipCtx, {
      x: 0,
      y: 0,
      w: 580,
      h: 170,
      history: singleNegHistory,
      finalAge: 0,
      sansFont: 'sans-serif',
      monoFont: 'monospace',
    });
    expect(filledTexts).not.toContain('2,000만');
    expect(filledTexts).toContain('0원');
  });

  it('Cycle 16 invariants: <600-line social split, 1988-2026 modern transition 11-venue craft, 4P bio-bubble & banquet clearance, and ultra-high PNG share-card signed pseudo-log parity', () => {
    // 1. Preemptive <600-line split lock & chunk mapping for diorama-venues-social.ts
    for (const rel of [
      '../src/lib/investor-life/diorama-venues-life.ts',
      '../src/lib/investor-life/diorama-venues-social.ts',
    ]) {
      const src = fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8');
      expect(src.split('\n').length, `${rel} must remain buffered below 600 lines`).toBeLessThan(600);
    }
    const astroCfg = fs.readFileSync(fileURLToPath(new URL('../astro.config.mjs', import.meta.url)), 'utf-8');
    const socialMatch = astroCfg.match(/diorama-venues-social\.ts[\s\S]{0,1200}?return '([^']+)'/);
    expect(socialMatch?.[1]).toBe('investor-life-stage-shared');

    // 2. 1992 / 1998 / 2008 / 2022 x all 11 venues: zero <text>, zero empty transform, unified skyline progression & era props
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const allLocations = [
      'home',
      'school',
      'office',
      'market_floor',
      'cafe_street',
      'park_gym',
      'clinic',
      'airport',
      'contract_office',
      'banquet',
      'bio_lab',
    ] as const;

    const renderModern = (
      year: number,
      loc: (typeof allLocations)[number],
      opts: {
        regime?: 'expansion' | 'crash' | 'rate_shock' | 'sideways';
        lighting?: 'default' | 'night_study' | 'cozy_lamp' | 'screen_glow';
        career?: 'tech_it' | 'fulltime_trader' | 'conglomerate';
        housing?: 'monthly_rent' | 'owner';
        cashMan?: number;
      } = {},
    ) => {
      const st = {
        ...baseState,
        age: 38,
        year,
        housing: opts.housing ?? ('owner' as const),
        career: opts.career ?? ('tech_it' as const),
        cashMan: opts.cashMan ?? 18_000,
        currentMarket: { ...baseState.currentMarket, regime: opts.regime ?? 'expansion' },
      };
      const spec = deriveDioramaSceneFromState(st, {
        location: loc,
        reaction: opts.lighting
          ? {
              reactionKey: `c16-${year}-${loc}-${opts.lighting}`,
              activity: 'idle',
              pose: 'stand',
              characterXOffset: 0,
              lighting: opts.lighting,
              visitor: 'none',
              bubbleIcon: 'none',
              summaryTitle: '',
              summaryDetail: '',
              tone: 'neutral',
              location: loc,
            }
          : undefined,
      });
      return serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_CSS_PALETTE, `c16-${year}-${loc}`),
      });
    };

    for (const year of [1992, 1998, 2008, 2022] as const) {
      const regime = year === 1998 || year === 2008 ? 'crash' : 'expansion';
      for (const loc of allLocations) {
        const svg = renderModern(year, loc, { regime });
        expect(svg, `${year} ${loc} must contain zero <text>`).not.toContain('<text');
        expect(svg, `${year} ${loc} must not emit empty transform=""`).not.toContain('transform=""');
      }
    }

    // Windowed external venues must visibly evolve across 1992 (growth_1975) -> 1998/2008 (crisis_1997) -> 2022 (modern_2010)
    for (const loc of ['school', 'office', 'cafe_street', 'park_gym', 'clinic', 'contract_office', 'bio_lab'] as const) {
      const s1992 = renderModern(1992, loc);
      const s1998 = renderModern(1998, loc);
      const s2022 = renderModern(2022, loc);
      expect(s1992, `${loc} 1992 skyline must differ from 1998`).not.toBe(s1998);
      expect(s1998, `${loc} 1998 skyline must differ from 2022`).not.toBe(s2022);
    }

    // 3. Modern transition electronics, ceiling lighting flushness & dark-safe fills
    const home1992 = renderModern(1992, 'home', { career: 'tech_it' });
    expect(home1992, '1992 tech_it dual-CRT desk must include PC통신 dial-up modem box').toContain('x="55" y="51" width="22" height="7"');
    const home1992Office = renderModern(1992, 'home', { career: 'conglomerate' });
    expect(home1992Office, '1992 single-CRT home desk must place PC통신 modem cleanly at x=68 clear of CRT stand').toContain('x="68" y="51" width="22" height="7"');
    const home2022 = renderModern(2022, 'home', { career: 'tech_it' });
    expect(home2022, '2022 home desk must include smartphone dock').toContain('x="122" y="42" width="9" height="15"');
    const home2022Trader = renderModern(2022, 'home', { career: 'fulltime_trader' });
    expect(home2022Trader, '2022 trader desk must keep 3px gap between right monitor (y=10..42) and phone dock (y=45..57)').toContain('x="130" y="45" width="11" height="12"');

    // Office 1992/1998 CRT chart must stay strictly inside inner screen (x in [16..60], y in [18..42]) across all 4 regimes
    for (const regime of ['expansion', 'crash', 'rate_shock', 'sideways'] as const) {
      const off1992 = renderModern(1992, 'office', { regime });
      expect(off1992, `1992 office (${regime}) must render chunky CRT`).toContain('x="10" y="12" width="56" height="38"');
      const polyMatches = [...off1992.matchAll(/<polyline points="([^"]+)"/g)];
      expect(polyMatches.length).toBeGreaterThanOrEqual(2);
      const deskPoly = polyMatches[polyMatches.length - 1]![1]!;
      for (const pair of deskPoly.split(' ')) {
        const [px, py] = pair.split(',').map(Number);
        expect(px!, `office CRT polyline x (${regime})`).toBeGreaterThanOrEqual(16);
        expect(px!, `office CRT polyline x (${regime})`).toBeLessThanOrEqual(60);
        expect(py!, `office CRT polyline y (${regime})`).toBeGreaterThanOrEqual(18);
        expect(py!, `office CRT polyline y (${regime})`).toBeLessThanOrEqual(42);
      }
    }
    const off2022 = renderModern(2022, 'office');
    expect(off2022, '2022 office desk must keep clean air gap around smartphone dock x=71 (monitor 12..68, files 84..124)').toContain('x="71" y="40" width="9" height="15"');
    expect(off2022).toContain('x="12" y="14" width="56" height="36"');
    expect(off2022).toContain('x="84" y="34" width="40" height="22"');

    const mkt2022 = renderModern(2022, 'market_floor');
    expect(mkt2022, '2022 market_floor desk (width=150) must clear right LCD (74..130) from smartphone dock (135..144)').toContain('x="135" y="40" width="9" height="15"');
    expect(mkt2022).toContain('x="74" y="14" width="56" height="34"');

    // Twin-fixture overhead beams in 1966~1987 market_floor & historic banquet (zero bare-ceiling center beam)
    const mkt1979Night = renderModern(1979, 'market_floor', { lighting: 'night_study' });
    expect(mkt1979Night, '1979 market_floor night_study must emit twin beams from flanking tubes (204..312, 408..516)').toContain('M 204 34 L 312 34');
    expect(mkt1979Night).toContain('M 408 34 L 516 34');
    expect(mkt1979Night).not.toContain('M 308 34 L 412 34');
    const banq1952Cozy = renderModern(1952, 'banquet', { lighting: 'cozy_lamp' });
    expect(banq1952Cozy, '1952 historic banquet cozy_lamp must emit twin lantern cones (104..140, 580..616 at y=126)').toContain('M 104 126 L 140 126');
    expect(banq1952Cozy).toContain('M 580 126 L 616 126');
    expect(banq1952Cozy).not.toContain('M 302 42 L 418 42');

    // School: 1992 hanging fluorescent tube vs 2008+ flanking LED panels + ceiling projector + 2012+ tablet
    const sch1992 = renderModern(1992, 'school', { lighting: 'night_study' });
    expect(sch1992, '1992 school must render hanging fluorescent tube').toContain('x="304" y="26" width="112" height="8"');
    expect(sch1992, '1992 school night_study beam must flush to tube bottom y=34').toContain('M 308 34 L 412 34');
    const sch2022 = renderModern(2022, 'school', { lighting: 'night_study' });
    expect(sch2022, '2022 school must render flanking ceiling LED panels').toContain('x="254" y="36" width="56" height="6"');
    expect(sch2022, '2022 school must render flanking ceiling LED panels').toContain('x="410" y="36" width="56" height="6"');
    expect(sch2022, '2022 school night_study must emit twin flanking LED beams at y=42').toContain('M 254 42 L 310 42');
    expect(sch2022, '2022 school desk must include tablet').toContain('x="111" y="37" width="15" height="17"');

    // Clinic, contract_office & bio_lab: modern ceiling light fixtures & flush night_study beams
    for (const loc of ['clinic', 'contract_office', 'bio_lab'] as const) {
      const s1998 = renderModern(1998, loc, { lighting: 'night_study' });
      expect(s1998, `1998 ${loc} must have hanging fluorescent tube`).toContain('x="304" y="26" width="112" height="8"');
      expect(s1998, `1998 ${loc} night_study beam must flush to y=34`).toContain('M 308 34 L 412 34');
      const s2022 = renderModern(2022, loc, { lighting: 'cozy_lamp' });
      expect(s2022, `2022 ${loc} must have flush LED ceiling bar`).toContain('x="304" y="34" width="112" height="8"');
      expect(s2022, `2022 ${loc} cozy_lamp beam must flush to y=42`).toContain('M 302 42 L 418 42');
    }
    expect(renderModern(1992, 'clinic'), '1992 clinic must render chunky beige CRT ECG cabinet').toContain('x="20" y="14" width="90" height="48"');
    expect(renderModern(2022, 'clinic'), '2022 clinic must render slim modern ECG panel').toContain('x="22" y="18" width="86" height="44"');
    expect(renderModern(1992, 'bio_lab'), '1992 bio_lab must render CRT analyzer').toContain('x="74" y="12" width="56" height="38"');
    expect(renderModern(2022, 'cafe_street'), '2022 cafe_street must render table laptop').toContain('x="80" y="27" width="25" height="16"');
    expect(renderModern(2022, 'contract_office'), '2022 contract_office must rest side-table tablet cleanly on table stand').toContain('x="80" y="52" width="26" height="20"');

    // Dark-safe cafe_street awning stripes & banquet cake tier (cardSurface, not paperWhite) + shifted banquet table
    const cafe1992 = renderModern(1992, 'cafe_street');
    expect(cafe1992, 'cafe_street awning must use dark-safe cardSurface stripes').toContain('y="66" width="50.3" height="26" fill="var(--il-dio-card-surface');
    expect(cafe1992).not.toContain('y="66" width="50.3" height="26" fill="var(--il-dio-paper');
    const banquet2022 = renderModern(2022, 'banquet');
    expect(banquet2022, 'banquet left table must shift to translate(20, 276) for 4P hand clearance').toContain('translate(20, 276)');
    expect(banquet2022, 'banquet cake lower tier must use dark-safe cardSurface').toContain('x="34" y="30" width="68" height="22" rx="3" fill="var(--il-dio-card-surface');
    expect(banquet2022).not.toContain('x="34" y="30" width="68" height="22" rx="3" fill="var(--il-dio-paper');

    // 4. 4P bio_longevity thought bubble lowers to translate(2, -5.5) (clearing window sill y=236) while 2P keeps translate(2, -13)
    const bioBaseState = { ...baseState, age: 92, year: 2085, bioAugmentLevel: 3, housing: 'owner' as const, cashMan: 120_000 };
    const mkBioBubbleSvg = (hasPartner: boolean, hasChild: boolean) => {
      const spec = deriveDioramaSceneFromState(bioBaseState, {
        location: 'home',
        reaction: {
          reactionKey: 'c16-bio-4p',
          activity: 'social_visit',
          pose: 'greet',
          characterXOffset: 0,
          lighting: 'default',
          visitor: 'mother',
          bubbleIcon: 'heart',
          summaryTitle: '',
          summaryDetail: '',
          tone: 'positive',
          location: 'home',
        },
      });
      spec.hasPartnerInHome = hasPartner;
      spec.hasYoungChild = hasChild;
      spec.childAge = 8;
      return serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_CSS_PALETTE, `c16-bio-${hasPartner}-${hasChild}`),
      });
    };
    expect(mkBioBubbleSvg(true, true), '4P bio_longevity bubble must use translate(2, -5.5) below window sill').toContain('translate(2, -5.5)');
    expect(mkBioBubbleSvg(false, false), '2P bio_longevity bubble must preserve translate(2, -13) aura lift').toContain('translate(2, -13)');

    // 4b. 4P and 3P left visitor waves inward (right) so waving arm clears park lamp (x<=174), cafe counter (x<=158), banquet table (x<=152), home mug (x<=183), and hero worst-case twin_tails
    for (const [hasPartner, hasChild] of [
      [true, true],
      [true, false],
      [false, true],
    ] as const) {
      const crowdSpec = deriveDioramaSceneFromState(bioBaseState, {
        location: 'home',
        reaction: {
          reactionKey: `c16-crowd-${hasPartner}-${hasChild}`,
          activity: 'social_visit',
          pose: 'celebrate',
          characterXOffset: 0,
          lighting: 'default',
          visitor: 'mentor',
          bubbleIcon: 'heart',
          summaryTitle: '',
          summaryDetail: '',
          tone: 'positive',
          location: 'home',
        },
      });
      crowdSpec.hasPartnerInHome = hasPartner;
      crowdSpec.hasYoungChild = hasChild;
      crowdSpec.childAge = 14;
      const layout = resolveRoomCrowdLayout(crowdSpec);
      const crowdSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(crowdSpec, DIORAMA_CSS_PALETTE, `c16-crowd-${hasPartner}-${hasChild}`),
      });
      // Left visitor must wave inward (+23.8, never leftward -23.8 into park lamp / banquet / desk mug)
      expect(crowdSvg, `visitor must wave right (inward) in partner=${hasPartner} child=${hasChild}`).toContain('M 23.8 -46.2 Q 25.4 -43.4 24.0 -40.5');
      expect(crowdSvg, `visitor must not wave left into furniture in partner=${hasPartner} child=${hasChild}`).not.toContain('M -23.8 -46.2 Q -25.4 -43.4 -24.0 -40.5');
      expect(layout.visitorX - 19.5 * layout.visitorScale, `visitor non-waving left arm clears park_gym lamp x=174`).toBeGreaterThan(174);
      expect(layout.visitorX + 25.4 * layout.visitorScale, `visitor inward waving hand clears hero twin_tails`).toBeLessThan(layout.heroX - 30.5 * layout.heroScale);
    }

    // 5. Ultra-high-net-worth PNG share-card signed pseudo-log parity (>= 15억) + edge cases
    const ultraHistory = [
      { age: 0, year: 1998, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
      { age: 28, year: 2026, netWorthMan: 10000, baselineNetWorthMan: 5000, financialAssetsMan: 10000, homeEquityMan: 0, regime: 'expansion' as const },
      { age: 45, year: 2043, netWorthMan: 100000, baselineNetWorthMan: 40000, financialAssetsMan: 100000, homeEquityMan: 0, regime: 'expansion' as const },
      { age: 122, year: 2120, netWorthMan: 2590000, baselineNetWorthMan: 150000, financialAssetsMan: 2590000, homeEquityMan: 0, regime: 'expansion' as const },
    ];
    const plotMoves: Array<{ x: number; y: number }> = [];
    const tickEntries: Array<{ text: string; y: number; color: string }> = [];
    const ultraStrokeCols: string[] = [];
    const makeSpyCtx = () => {
      const ctx = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineJoin: 'miter',
        lineCap: 'butt',
        font: '',
        textAlign: 'left',
        save: vi.fn(),
        restore: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo(x: number, y: number) {
          expect(Number.isNaN(x)).toBe(false);
          expect(Number.isNaN(y)).toBe(false);
          plotMoves.push({ x, y });
        },
        lineTo(x: number, y: number) {
          expect(Number.isNaN(x)).toBe(false);
          expect(Number.isNaN(y)).toBe(false);
          plotMoves.push({ x, y });
        },
        closePath: vi.fn(),
        arc(x: number, y: number) {
          expect(Number.isNaN(x)).toBe(false);
          expect(Number.isNaN(y)).toBe(false);
        },
        rect: vi.fn(),
        clip: vi.fn(),
        setLineDash: vi.fn(),
        fill: vi.fn(),
        stroke() {
          ultraStrokeCols.push(String(ctx.strokeStyle));
        },
        fillText(txt: string, x: number, y: number) {
          expect(Number.isNaN(x)).toBe(false);
          expect(Number.isNaN(y)).toBe(false);
          if (ctx.textAlign === 'right' && x < 60) {
            tickEntries.push({ text: txt, y, color: String(ctx.fillStyle) });
          }
        },
      };
      return ctx as unknown as CanvasRenderingContext2D;
    };

    drawShareCardNetWorthChart(makeSpyCtx(), {
      x: 0,
      y: 0,
      w: 580,
      h: 170,
      history: ultraHistory,
      finalAge: 122,
      sansFont: 'sans-serif',
      monoFont: 'monospace',
    });
    expect(tickEntries.map((t) => t.text)).toContain('0원');
    expect(tickEntries.map((t) => t.text)).toContain('10억');
    expect(tickEntries.map((t) => t.text)).toContain('250억');
    // Verify non-overlapping Y-tick spacing (>= 15.5px)
    const sortedTickYs = tickEntries.map((t) => t.y).sort((a, b) => a - b);
    for (let i = 1; i < sortedTickYs.length; i += 1) {
      expect(sortedTickYs[i]! - sortedTickYs[i - 1]!).toBeGreaterThanOrEqual(15.5);
    }
    // Early 10억 point (index 2 of player curve) must rise above 40% of plot height (plotY=14, plotH=122 -> y < 14 + 122*0.6 = 87.2)
    const zeroTickY = tickEntries.find((t) => t.text === '0원')!.y - 3.5;
    const tenEokTickY = tickEntries.find((t) => t.text === '10억')!.y - 3.5;
    expect(zeroTickY - tenEokTickY, '10억 must rise >40% of plot height under signed pseudo-log').toBeGreaterThan(122 * 0.4);

    // Mixed ultra-swing (-20억 -> +259억)
    tickEntries.length = 0;
    ultraStrokeCols.length = 0;
    drawShareCardNetWorthChart(makeSpyCtx(), {
      x: 0,
      y: 0,
      w: 580,
      h: 170,
      history: [
        { age: 0, year: 2010, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
        { age: 35, year: 2045, netWorthMan: -200000, baselineNetWorthMan: 50000, financialAssetsMan: -200000, homeEquityMan: 0, regime: 'crash' as const },
        { age: 95, year: 2105, netWorthMan: 2590000, baselineNetWorthMan: 100000, financialAssetsMan: 2590000, homeEquityMan: 0, regime: 'expansion' as const },
      ],
      finalAge: 95,
      sansFont: 'sans-serif',
      monoFont: 'monospace',
    });
    expect(ultraStrokeCols).toContain('#D96B4F');
    expect(ultraStrokeCols).toContain('#C83E4D');
    const neg20Tick = tickEntries.find((t) => t.text === '-20억');
    expect(neg20Tick).toBeDefined();
    expect(neg20Tick?.color).toBe('#C83E4D');

    // All-negative deep debt (0 -> -20억): pure crimson, zero phantom positive ticks
    tickEntries.length = 0;
    ultraStrokeCols.length = 0;
    drawShareCardNetWorthChart(makeSpyCtx(), {
      x: 0,
      y: 0,
      w: 580,
      h: 170,
      history: [
        { age: 0, year: 2010, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
        { age: 65, year: 2075, netWorthMan: -200000, baselineNetWorthMan: 0, financialAssetsMan: -200000, homeEquityMan: 0, regime: 'crash' as const },
      ],
      finalAge: 65,
      sansFont: 'sans-serif',
      monoFont: 'monospace',
    });
    expect(tickEntries.map((t) => t.text)).toContain('0원');
    expect(tickEntries.map((t) => t.text)).toContain('-20억');
    expect(tickEntries.some((t) => !t.text.startsWith('-') && t.text !== '0원')).toBe(false);
    expect(ultraStrokeCols.filter((c) => c === '#C83E4D')).toHaveLength(1);
    expect(ultraStrokeCols.filter((c) => c === '#D96B4F')).toHaveLength(1);

    // Boundary edge cases: small all-negative (-800만) keeps negative ticks, 149,999 vs 150,000 log switchover, -15억 + +1억 baseline, flat 0->0, single-point & empty []
    tickEntries.length = 0;
    const smallNegHist = [
      { age: 20, year: 1990, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
      { age: 40, year: 2010, netWorthMan: -800, baselineNetWorthMan: -200, financialAssetsMan: -800, homeEquityMan: 0, regime: 'crash' as const },
    ];
    drawShareCardNetWorthChart(makeSpyCtx(), {
      x: 0,
      y: 0,
      w: 580,
      h: 170,
      history: smallNegHist,
      finalAge: 40,
      sansFont: 'sans-serif',
      monoFont: 'monospace',
    });
    expect(tickEntries.map((t) => t.text), 'small all-negative -800만 must still render crimson negative scale ticks').toContain('-800만');
    expect(tickEntries.find((t) => t.text === '-800만')?.color).toBe('#C83E4D');
    expect(tickEntries.some((t) => !t.text.startsWith('-') && t.text !== '0원')).toBe(false);
    expect(buildNetWorthChartGeometry(smallNegHist).yTicks.some((t) => t.val < 0)).toBe(true);

    // 149,999 (linear) vs 150,000 (log) boundary + -150,000 with +10,000 baseline + flat 0->0
    for (const [edgeHist, mustContain] of [
      [[
        { age: 20, year: 1990, netWorthMan: 500, baselineNetWorthMan: 500, financialAssetsMan: 500, homeEquityMan: 0, regime: 'sideways' as const },
        { age: 70, year: 2040, netWorthMan: 149999, baselineNetWorthMan: 60000, financialAssetsMan: 149999, homeEquityMan: 0, regime: 'expansion' as const },
      ], '15억'],
      [[
        { age: 20, year: 1990, netWorthMan: 500, baselineNetWorthMan: 500, financialAssetsMan: 500, homeEquityMan: 0, regime: 'sideways' as const },
        { age: 70, year: 2040, netWorthMan: 150000, baselineNetWorthMan: 60000, financialAssetsMan: 150000, homeEquityMan: 0, regime: 'expansion' as const },
      ], '10억'],
      [[
        { age: 20, year: 1990, netWorthMan: 500, baselineNetWorthMan: 1000, financialAssetsMan: 500, homeEquityMan: 0, regime: 'sideways' as const },
        { age: 50, year: 2020, netWorthMan: -150000, baselineNetWorthMan: 10000, financialAssetsMan: -150000, homeEquityMan: 0, regime: 'crash' as const },
      ], '-10억'],
      [[
        { age: 20, year: 2020, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
        { age: 25, year: 2025, netWorthMan: 0, baselineNetWorthMan: 0, financialAssetsMan: 0, homeEquityMan: 0, regime: 'sideways' as const },
      ], '0원'],
    ] as const) {
      tickEntries.length = 0;
      drawShareCardNetWorthChart(makeSpyCtx(), {
        x: 0,
        y: 0,
        w: 580,
        h: 170,
        history: edgeHist,
        finalAge: 70,
        sansFont: 'sans-serif',
        monoFont: 'monospace',
      });
      expect(tickEntries.map((t) => t.text)).toContain(mustContain);
    }

    for (const edgeHist of [
      [{ age: 40, year: 2050, netWorthMan: -200000, baselineNetWorthMan: 0, financialAssetsMan: -200000, homeEquityMan: 0, regime: 'crash' as const }],
      [],
    ]) {
      expect(() =>
        drawShareCardNetWorthChart(makeSpyCtx(), {
          x: 0,
          y: 0,
          w: 580,
          h: 170,
          history: edgeHist,
          finalAge: 40,
          sansFont: 'sans-serif',
          monoFont: 'monospace',
        }),
      ).not.toThrow();
    }
  });

  it('Cycle 17 home-matrix visual audit: hanok pillars clear habit zones, rest-1 plant clears candle flame, bio/teen hearts & era-authentic visitor outfits, eyewear sweat + bandaid dark-circle clearance, dark globe & non-desk night_study cone', () => {
    const birth = generateBirthProfile(20260417);
    const baseState = buildLifeStateFromProfile(birth.profile, birth.nextRngState);
    const maxHabits = {
      studyWork: 10,
      financeInvest: 10,
      fitness: 10,
      social: 10,
      rest: 10,
      home: 10,
    };

    // 1. Hanok pillars flank window (x=178 & x=530, y=42..288) instead of slicing left/right habit-prop zones
    const hanokSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 34,
        year: 1952,
        housing: 'parents',
        habitTraces: maxHabits,
      },
      {
        location: 'home',
        reaction: {
          reactionKey: 'c17-hanok',
          tone: 'positive',
          activity: 'social_visit',
          pose: 'greet',
          visitor: 'friend',
          lighting: 'cozy_lamp',
          characterXOffset: 0,
          bubbleIcon: 'none',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      },
    );
    const hanokSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: hanokSpec, variant: 'living' }));
    expect(hanokSvg).toContain('x="178" y="42" width="12" height="246"');
    expect(hanokSvg).toContain('x="530" y="42" width="12" height="246"');
    expect(hanokSvg).not.toContain('x="18" y="40" width="12" height="310"');
    expect(hanokSvg).not.toContain('x="690" y="40" width="12" height="310"');
    // Pre-1956 temporary visitor wears trad_coat (no modern hoodie/suit anachronism)
    expect((hanokSvg.match(/M -6 -36\.5 L 1\.5 -26 L 6\.5 -36\.5/g) ?? []).length).toBeGreaterThanOrEqual(2);

    // 2. rest-1 potted plant centered cleanly between rest-3 lamp stand/aura (y=357/359) and rest-2 candle flame (y=397); study-3 lamp clears child/teen desk (x=38)
    expect(hanokSvg).toContain('x="676" y="376" width="24" height="15"');
    expect(hanokSvg).toContain('cx="682" cy="370" rx="7.5" ry="4"');
    expect(hanokSvg).toContain('cx="694" cy="368.5" rx="7.5" ry="4"');
    expect(hanokSvg).toContain('x="678" y="404" width="14" height="16"');
    expect(hanokSvg).toContain('cx="688" cy="344"');
    expect(hanokSvg).toContain('M 17 350 L 17 328 L 24 322');
    expect(hanokSvg).toContain('M 20 324 L 29 318 L 31 326 Z');

    // 2b. 1956~1961 hanok_floor (e.g. 1958 parents) retains hanok lattice window muntins & moon-jar shelf (no modern glass glare or vinyl LP)
    const hanok1958Spec = deriveDioramaSceneFromState(
      { ...baseState, age: 30, year: 1958, housing: 'parents', habitTraces: maxHabits },
      { location: 'home' },
    );
    expect(hanok1958Spec.roomTier).toBe('hanok_floor');
    const hanok1958Svg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: hanok1958Spec, variant: 'living' }));
    expect(hanok1958Svg).toContain('x1="287" y1="68" x2="287" y2="232"');
    expect(hanok1958Svg).toContain('cx="62" cy="14" rx="11" ry="10"');
    expect(hanok1958Svg).not.toContain('cx="70" cy="13" r="10"');

    // 2c. 1956~1984 friend visitor wears era-authentic date_smart (never modern tech_hoodie); single-parent partner_date waves leftward toward hero instead of teen child
    const friend1968Spec = deriveDioramaSceneFromState(
      { ...baseState, age: 30, year: 1968, housing: 'monthly_rent', habitTraces: maxHabits },
      {
        location: 'home',
        reaction: {
          reactionKey: 'c17-friend-1968',
          tone: 'positive',
          activity: 'social_visit',
          pose: 'greet',
          visitor: 'friend',
          lighting: 'warm_sunset',
          characterXOffset: 32,
          bubbleIcon: 'music',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      },
    );
    const friend1968Svg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: friend1968Spec, variant: 'living' }));
    expect(friend1968Svg).not.toContain('M -7 -36 C -4 -31 4 -31 7 -36');

    const singleParentDateSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 44,
        year: 2022,
        housing: 'owner',
        cashMan: 40000,
        flags: ['has_child'],
        relationships: baseState.relationships.map((m) =>
          m.id === 'child'
            ? { ...m, closeness: 85, status: 'active' as const, metAge: 29, lastInteractedAge: 44 }
            : m,
        ),
      },
      {
        location: 'home',
        reaction: {
          reactionKey: 'c17-sp-date',
          tone: 'positive',
          activity: 'social_date',
          pose: 'greet',
          visitor: 'partner_date',
          lighting: 'warm_sunset',
          characterXOffset: -24,
          bubbleIcon: 'heart',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      },
    );
    const singleParentDateSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: singleParentDateSpec, variant: 'living' }));
    expect((singleParentDateSvg.match(/data-il-pose-motion="greet_left"/g) ?? []).length).toBe(2);

    // 3. Pre-1956 visitor wears trad_coat (no modern tech_hoodie) & bio_longevity partner_date wears bio_tunic with inner hearts below y=236 sill
    const bioPartnerSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 102,
        year: 2088,
        housing: 'owner',
        bioAugmentLevel: 2,
        cashMan: 160000,
        habitTraces: maxHabits,
      },
      {
        location: 'home',
        reaction: {
          reactionKey: 'c17-bio-date',
          tone: 'positive',
          activity: 'social_visit',
          pose: 'greet',
          visitor: 'partner_date',
          lighting: 'morning_fresh',
          characterXOffset: 0,
          bubbleIcon: 'none',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      },
    );
    const bioPartnerSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: bioPartnerSpec, variant: 'living' }));
    expect(bioPartnerSvg).toContain('transform="translate(486, 242)"');
    expect(bioPartnerSvg).toContain('transform="translate(0, 8) scale(1)"');
    expect(bioPartnerSvg).toContain('transform="translate(14, 1) scale(0.52)"');
    // Bio visitor gets bio_tunic V-collar
    expect((bioPartnerSvg.match(/M -7 -36\.5 L 0 -30 L 7 -36\.5/g) ?? []).length).toBeGreaterThanOrEqual(2);

    // 4. adult_child visitor alongside teen child (childAge=15) raises floating hearts to y=270 (not y=294)
    const teenFamilySpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 52,
        year: 2020,
        housing: 'owner',
        cashMan: 60000,
        flags: ['married', 'has_child'],
        relationships: baseState.relationships.map((m) =>
          m.id === 'partner'
            ? { ...m, closeness: 82, status: 'active' as const, metAge: 28, lastInteractedAge: 52 }
            : m.id === 'child'
              ? { ...m, closeness: 80, status: 'active' as const, metAge: 37, lastInteractedAge: 52 }
              : m,
        ),
      },
      {
        location: 'home',
        reaction: {
          reactionKey: 'c17-teen-adult-child',
          tone: 'positive',
          activity: 'social_visit',
          pose: 'greet',
          visitor: 'adult_child',
          lighting: 'cozy_lamp',
          characterXOffset: 0,
          bubbleIcon: 'none',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      },
    );
    const teenFamilySvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: teenFamilySpec, variant: 'living' }));
    expect(teenFamilySpec.hasYoungChild).toBe(true);
    expect(teenFamilySpec.childAge).toBe(15);
    expect(teenFamilySvg).toContain('transform="translate(498, 270)"');

    // 5. Eyewear lifts sweat drop to y=-62.6..-58.4, bandaid lowers to y=-47.4 below right dark circle, heavy/mild dark circle opacity strengthened
    const eyewearStressedSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 35,
        year: 2022,
        stats: { career: 50, literacy: 50, health: 22, happiness: 28 },
        evolvedAppearance: undefined,
        profile: {
          ...baseState.profile,
          avatar: { gender: 'male', hair: 'short', faceDetail: 'glasses' },
        },
      },
      { location: 'home' },
    );
    const eyewearSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: eyewearStressedSpec, variant: 'living' }));
    expect(eyewearSvg).toContain('M 15.2 -62.6 C 16.8 -60.1 16.9 -58.4 15.2 -58.4');
    expect(eyewearSvg).toContain('stroke-opacity="0.52"');

    const bandaidTiredSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 11,
        year: 2015,
        stats: { career: 20, literacy: 56, health: 28, happiness: 42 },
        evolvedAppearance: undefined,
        profile: {
          ...baseState.profile,
          avatar: { gender: 'male', hair: 'short', faceDetail: 'bandaid' },
        },
      },
      { location: 'home' },
    );
    const bandaidSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: bandaidTiredSpec, variant: 'living' }));
    expect(bandaidSvg).toContain('transform="translate(12.2, -47.4) rotate(-12)"');
    // Child desk globe uses p.sage continent fill for dark-mode contrast
    expect(bandaidSvg).toContain('M 124 34 Q 132 28 140 36 Q 132 42 124 34 Z');
    expect(bandaidSvg).toContain('fill="var(--il-dio-sage, #6E8F7B)" fill-opacity="0.78"');

    // 5b. mustache (y=-50.7..-48.4) and mole (cy=-47.3) clear heavy fatigue dark circles (M +-10 -51.4 Q +-7.2 -50.1 +-4.4 -51.4)
    const mustacheTiredSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 42,
        year: 2022,
        stats: { career: 50, literacy: 50, health: 22, happiness: 28 },
        evolvedAppearance: undefined,
        profile: { ...baseState.profile, avatar: { gender: 'male', hair: 'parted', faceDetail: 'mustache' } },
      },
      { location: 'home' },
    );
    const mustacheTiredSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: mustacheTiredSpec, variant: 'living' }));
    expect(mustacheTiredSvg).toContain('M -10 -51.4 Q -7.2 -50.1 -4.4 -51.4');
    expect(mustacheTiredSvg).toContain('M 0 -49.7 C -1.8 -50.7 -4.6 -50.3 -5.6 -48.8');

    const moleTiredSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 35,
        year: 2022,
        stats: { career: 50, literacy: 50, health: 22, happiness: 42 },
        evolvedAppearance: undefined,
        profile: { ...baseState.profile, avatar: { gender: 'female', hair: 'bob', faceDetail: 'mole' } },
      },
      { location: 'home' },
    );
    const moleTiredSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: moleTiredSpec, variant: 'living' }));
    expect(moleTiredSvg).toContain('cx="10.8" cy="-47.3" r="1.15"');

    // 6. Non-desk rooms (senior / bio_sanctuary) under night_study use overhead cone; non-screen rooms (senior tea-table, 1980 typewriter, teen, freelancer, baby) under screen_glow fall back to overhead cone while bio_sanctuary & modern desktop keep monitor glow; pre-1956 cozy_lamp anchors at y=46
    const seniorNightSpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 74,
        year: 2024,
        career: 'retired',
        housing: 'owner',
        cashMan: 30000,
      },
      {
        location: 'home',
        reaction: {
          reactionKey: 'c17-senior-night',
          tone: 'neutral',
          activity: 'rest_tea',
          pose: 'stand',
          visitor: 'none',
          lighting: 'night_study',
          characterXOffset: 0,
          bubbleIcon: 'none',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      },
    );
    const seniorNightSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: seniorNightSpec, variant: 'living' }));
    expect(seniorNightSvg).not.toContain('M 42 316 L 194 316 L 234 426 L 16 426 Z');
    expect(seniorNightSvg).toContain('M 334 42 L 386 42 L 520 438 L 200 438 Z');

    for (const nonScreenState of [
      { ...baseState, age: 74, year: 2024, career: 'retired' as const, housing: 'owner' as const, cashMan: 30000 },
      { ...baseState, age: 32, year: 1980, career: 'conglomerate' as const, housing: 'jeonse' as const },
      { ...baseState, age: 16, year: 2022, career: 'student' as const, housing: 'parents' as const },
      { ...baseState, age: 36, year: 2022, career: 'freelancer' as const, housing: 'owner' as const },
      { ...baseState, age: 2, year: 2022, career: 'infant' as const, housing: 'parents' as const },
    ]) {
      const nsSpec = deriveDioramaSceneFromState(nonScreenState, {
        location: 'home',
        reaction: {
          reactionKey: 'c17-non-screen',
          tone: 'neutral',
          activity: 'finance_chart',
          pose: 'stand',
          visitor: 'none',
          lighting: 'screen_glow',
          characterXOffset: 0,
          bubbleIcon: 'none',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      });
      const nsSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: nsSpec, variant: 'living' }));
      expect(nsSvg).not.toContain('cx="116" cy="286" rx="86" ry="42"');
      expect(nsSvg).toContain('L 520 438 L 200 438 Z');
    }
    const bioScreenSpec = deriveDioramaSceneFromState(
      { ...baseState, age: 102, year: 2088, career: 'retired', housing: 'owner', bioAugmentLevel: 3, cashMan: 160000 },
      {
        location: 'home',
        reaction: {
          reactionKey: 'c17-bio-screen',
          tone: 'positive',
          activity: 'finance_chart',
          pose: 'stand',
          visitor: 'none',
          lighting: 'screen_glow',
          characterXOffset: 0,
          bubbleIcon: 'none',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      },
    );
    const bioScreenSvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: bioScreenSpec, variant: 'living' }));
    expect(bioScreenSvg).toContain('cx="116" cy="286" rx="86" ry="42"');

    const historicOwnedCozySpec = deriveDioramaSceneFromState(
      {
        ...baseState,
        age: 35,
        year: 1948,
        housing: 'owner',
        cashMan: 20000,
      },
      {
        location: 'home',
        reaction: {
          reactionKey: 'c17-hist-cozy',
          tone: 'positive',
          activity: 'rest_tea',
          pose: 'stand',
          visitor: 'none',
          lighting: 'cozy_lamp',
          characterXOffset: 0,
          bubbleIcon: 'none',
          location: 'home',
          summaryTitle: '테스트',
          summaryDetail: '',
        },
      },
    );
    const historicOwnedCozySvg = renderToStaticMarkup(React.createElement(InvestorLifeDioramaStage, { spec: historicOwnedCozySpec, variant: 'living' }));
    expect(historicOwnedCozySvg).toContain('M 334 46 L 386 46 L 538 438 L 182 438 Z');
  });

  it('Cycle 18 invariants: 80x80 portrait framing & dark-safe older_adult hairStroke, bio dot/wavy_long/eyewear/mustache/thick_brows clearance, and 2x share-card portrait fidelity', async () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    // 1. Calibrated 80x80 portrait framing across baby / child / teen / adult / bio_longevity (zero tight top clipping on tall bun/aura)
    const renderPortrait = (opts: Parameters<typeof derivePortraitSpec>[0]) =>
      serializeSvgTreeToString({
        viewBox: PORTRAIT_VIEWBOX,
        width: 80,
        height: 80,
        nodes: buildPortraitSvgTree(derivePortraitSpec(opts), DIORAMA_CSS_PALETTE, 'c18-port'),
      });

    const babyPort = renderPortrait({ avatar: { gender: 'male', hair: 'short', faceDetail: 'none' }, age: 0, year: 1920 });
    const teenBunPort = renderPortrait({ avatar: { gender: 'female', hair: 'bun', faceDetail: 'none' }, age: 16, year: 1995 });
    const olderBraidPort = renderPortrait({ avatar: { gender: 'female', hair: 'braid', faceDetail: 'pearl_earrings' }, age: 57, year: 2032 });
    const bioWavyPort = renderPortrait({
      avatar: { gender: 'female', hair: 'wavy_long', faceDetail: 'glasses' },
      age: 112,
      year: 2095,
      bioAugmentLevel: 3,
    });

    const bioLongPort = renderPortrait({
      avatar: { gender: 'female', hair: 'long', faceDetail: 'hoop_earrings' },
      age: 112,
      year: 2095,
      bioAugmentLevel: 3,
    });

    expect(babyPort).toContain('transform="translate(40, 92.5) scale(0.962)"');
    expect(teenBunPort).toContain('transform="translate(40, 94.5) scale(0.977)"');
    expect(bioWavyPort).toContain('transform="translate(40, 95.5)"');
    // older_adult (age 50~64) uses dark-safe faceInk hairStroke matching face/beard ink
    expect(olderBraidPort).toContain(`fill="${DIORAMA_CSS_PALETTE.hairMid}" stroke="${DIORAMA_CSS_PALETTE.faceInk}"`);
    // bio_longevity lv1 coral dot clears curly puff & both wavy_long and long clear lv2 sage dot (27, -38)
    expect(bioWavyPort).toContain('cx="-25.2" cy="-68.8" r="2.5"');
    expect(bioWavyPort).toContain('cx="27" cy="-38" r="2.3"');
    expect(bioWavyPort).toContain('C -24.6 -50 -21.8 -42 -24.4 -34 C -26.2 -26');
    expect(bioLongPort).toContain('M -21 -58 C -23.8 -42 -23.2 -22 -17.5 -14');
    // Compact hoop_earrings clears braid top link (-16.4, -42.8)
    expect(bioLongPort).toContain('cx="-20.4" cy="-50.2" r="2.6"');

    // 2. Face micro-collision fixes: thick_brows clears dandy/comma/parted bangs across all moods, horn_glasses lifts sweat drop clear of sharp corner, mustache lowers ALL 5 moods cleanly
    const dandyThickBrowsPort = renderPortrait({
      avatar: { gender: 'male', hair: 'dandy', faceDetail: 'thick_brows' },
      age: 28,
      year: 2015,
      mood: 'calm',
    });
    expect(dandyThickBrowsPort).toContain('y1="-58.1" x2="-4.4" y2="-58.3"');
    const commaThickBrowsStressPort = renderPortrait({
      avatar: { gender: 'male', hair: 'comma', faceDetail: 'thick_brows' },
      age: 28,
      year: 2015,
      mood: 'stressed',
    });
    expect(commaThickBrowsStressPort).toContain('y1="-57.4" x2="-4.4" y2="-58.35"');
    expect(commaThickBrowsStressPort).toContain('C 0.8 -57.6 -1.6 -57.4 -4.2 -60.2');

    const hornStressPort = renderPortrait({
      avatar: { gender: 'male', hair: 'dandy', faceDetail: 'horn_glasses' },
      age: 35,
      year: 2020,
      mood: 'stressed',
      fatigue: 'heavy',
    });
    expect(hornStressPort).toContain('M 16 -64 C 17.6 -61.5 17.7 -59.8 16 -59.8');

    const mustacheStressPort = renderPortrait({
      avatar: { gender: 'male', hair: 'pomade', faceDetail: 'mustache' },
      age: 74,
      year: 2045,
      mood: 'stressed',
    });
    const mustacheJoyPort = renderPortrait({
      avatar: { gender: 'male', hair: 'pomade', faceDetail: 'mustache' },
      age: 57,
      year: 2045,
      mood: 'joy',
    });
    const mustacheCalmPort = renderPortrait({
      avatar: { gender: 'male', hair: 'pomade', faceDetail: 'mustache' },
      age: 57,
      year: 2045,
      mood: 'calm',
    });
    const mustacheTiredPort = renderPortrait({
      avatar: { gender: 'male', hair: 'pomade', faceDetail: 'mustache' },
      age: 74,
      year: 2045,
      mood: 'tired',
    });
    expect(mustacheStressPort).toContain('M 0 -49.7 C -1.8 -50.7 -4.6 -50.3 -5.6 -48.8');
    expect(mustacheStressPort).toContain('M -3.2 -45.4 Q 0 -47.6 3.2 -45.4');
    expect(mustacheJoyPort).toContain('M -3.8 -46.6 Q 0 -43.0 3.8 -46.6');
    expect(mustacheCalmPort).toContain('M -3.2 -46.5 Q 0 -44.0 3.2 -46.5');
    expect(mustacheTiredPort).toContain('x1="-2.8" y1="-46" x2="2.8" y2="-46"');

    // 3. Baby born during crash stays calm/joyful (not stressed by stock crash) across Live Stage, Growth Album & Share Card
    const crashBabyLiveSpec = deriveDioramaSceneFromState({
      ...baseState,
      age: 0,
      year: 1998,
      stats: { ...baseState.stats, health: 80, happiness: 72 },
      currentMarket: { ...baseState.currentMarket, year: 1998, regime: 'crash' },
    });
    expect(crashBabyLiveSpec.mood).toBe('joy');
    expect(crashBabyLiveSpec.weather).toBe('storm');

    const crashBabySpec = deriveDioramaSceneFromSnapshot({
      snapshot: {
        slot: 'baby',
        age: 0,
        year: 1998,
        countryId: 'kr',
        avatar: { gender: 'male', hair: 'short', faceDetail: 'none' },
        career: 'infant',
        careerTitle: '어린아이',
        housing: 'parents',
        region: 'seoul_gangnam',
        netWorthMan: 20,
        otherDebtMan: 0,
        health: 80,
        happiness: 72,
        careerStat: 35,
        literacyStat: 35,
        investDepth: 0,
        bioAugmentLevel: 0,
        marketRegime: 'crash',
        stanceId: 'balanced',
        hasBurnout: false,
        hasPartnerInHome: false,
        hasYoungChild: false,
        childAge: 0,
        hasAdultChild: false,
        hasLivingParent: true,
        hasSavingHabit: false,
        habitTraces: createEmptyHabitTraces(),
      },
      seed: 1998,
    });
    expect(crashBabySpec.mood).toBe('joy');

    // 4. Share card portrait strip uses 2x supersampled SVG (120x120), single border (no extra strokeRect on image hit), and true snapshot mood/fatigue
    const loadedSvgs: string[] = [];
    const strokeRectCalls: Array<[number, number, number, number]> = [];
    class MockSvgImage {
      naturalWidth = 120;
      naturalHeight = 120;
      decoding = 'async';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(val: string) {
        loadedSvgs.push(decodeURIComponent(val.replace(/^data:image\/svg\+xml;charset=utf-8,/, '')));
        queueMicrotask(() => this.onload?.());
      }
      decode() {
        return Promise.resolve();
      }
    }
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      arc: () => {},
      rect: () => {},
      clip: () => {},
      fill: () => {},
      stroke: () => {},
      fillRect: () => {},
      strokeRect: (x: number, y: number, w: number, h: number) => strokeRectCalls.push([x, y, w, h]),
      fillText: () => {},
      setLineDash: () => {},
      measureText: (t: string) => ({ width: t.length * 7 }),
      drawImage: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
    };
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => mockCtx,
      toDataURL: () => 'data:image/png;base64,c18ok=',
    };
    vi.stubGlobal('document', {
      createElement: () => fakeCanvas,
      fonts: { ready: Promise.resolve() },
    });
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    });
    vi.stubGlobal('Image', MockSvgImage);
    try {
      const deficitState = {
        ...baseState,
        phase: 'ended' as const,
        age: 72,
        year: 2042,
        career: 'retired' as const,
        careerTitle: '은퇴 생활인',
        stats: { career: 55, literacy: 60, health: 26, happiness: 28 },
        otherDebtMan: 6000,
        currentMarket: { ...baseState.currentMarket, regime: 'crash' as const },
        lifeSnapshots: [
          {
            slot: 'baby' as const,
            age: 0,
            year: 1970,
            countryId: 'kr' as const,
            avatar: { gender: 'female' as const, hair: 'short' as const, faceDetail: 'none' as const },
            career: 'infant' as const,
            careerTitle: '어린아이',
            housing: 'parents' as const,
            region: 'seoul_gangnam' as const,
            netWorthMan: 20,
            otherDebtMan: 0,
            health: 80,
            happiness: 72,
            careerStat: 35,
            literacyStat: 35,
            investDepth: 0,
            bioAugmentLevel: 0,
            marketRegime: 'crash' as const,
            stanceId: 'balanced' as const,
            hasBurnout: false,
            hasPartnerInHome: false,
            hasYoungChild: false,
            childAge: 0,
            hasAdultChild: false,
            hasLivingParent: true,
            hasSavingHabit: false,
            habitTraces: createEmptyHabitTraces(),
          },
          {
            slot: 'senior' as const,
            age: 72,
            year: 2042,
            countryId: 'kr' as const,
            avatar: { gender: 'female' as const, hair: 'wavy_long' as const, faceDetail: 'horn_glasses' as const },
            career: 'retired' as const,
            careerTitle: '은퇴 생활인',
            housing: 'monthly_rent' as const,
            region: 'seoul_gangnam' as const,
            netWorthMan: -6000,
            otherDebtMan: 6000,
            health: 26,
            happiness: 28,
            careerStat: 55,
            literacyStat: 60,
            investDepth: 45,
            bioAugmentLevel: 0,
            marketRegime: 'crash' as const,
            stanceId: 'balanced' as const,
            hasBurnout: true,
            hasPartnerInHome: false,
            hasYoungChild: false,
            childAge: 0,
            hasAdultChild: false,
            hasLivingParent: false,
            hasSavingHabit: false,
            habitTraces: createEmptyHabitTraces(),
          },
        ],
        netWorthHistory: [
          { age: 0, year: 1970, netWorthMan: 20, baselineNetWorthMan: Number.NaN, regime: 'crash' as const },
          { age: 72, year: 2042, netWorthMan: -6000, baselineNetWorthMan: 15000, regime: 'crash' as const },
        ],
        result: {
          endingId: 'crisis_debt_rebuild' as const,
          finalAge: 72,
          finalYear: 2042,
          finalNetWorthMan: -6000,
          peakNetWorthMan: 4000,
          estimatedTopPercentile: 95,
          endReason: 'natural_passing' as const,
          turnCount: 44,
          bioAugmentLevel: 0,
          butterflyEffects: [],
          openEnding: {
            title: '적자 연대기',
            subtitle: '서브타이틀',
            legacyLine: '기록',
            lifespanLabel: '72세 완주',
            lifeAxis: 'crisis_survivor' as const,
            lifeAxisLabel: '위기 생존자',
            wealthBand: 'debt' as const,
          },
        },
      };
      const out = await renderInvestorLifeCardPngDataUrl({
        state: deficitState as never,
        shareUrl: 'https://roundfolio.net/investor-life',
      });
      expect(out).toBe('data:image/png;base64,c18ok=');
      const portSvgs = loadedSvgs.filter((s) => s.includes('id="png-port-'));
      expect(portSvgs).toHaveLength(2);
      // 2x supersampled 120x120 portrait SVGs
      for (const s of portSvgs) {
        expect(s).toContain('width="120" height="120"');
      }
      // Baby portrait born in crash remains joyful (curved smiling mouth), senior deficit portrait shows stressed/heavy fatigue dark circles
      expect(portSvgs[0]).toContain('M -4.2 -48.2 Q 0 -44.2 4.2 -48.2');
      expect(portSvgs[1]).toContain('M -10 -51.4 Q -7.2 -50.1 -4.4 -51.4');
      // Zero duplicate 60x60 portrait border strokeRect calls when SVG image renders cleanly
      expect(strokeRectCalls.filter(([, , w, h]) => w === 60 && h === 60)).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('Stage 1 diorama overhaul invariants: all-8-age neck continuity geometry gate, <defs> ID isolation, standalone XML gradient serialization, hanok baby baenaet-jeogori, office/cafe_street craft & reduced-motion stop', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    // Helper: parse Y-extents from an SVG path d string (works on M/L/Q/C commands)
    const extractPathYs = (d: string): number[] => {
      const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      const ys: number[] = [];
      for (let i = 1; i < nums.length; i += 2) ys.push(nums[i]!);
      return ys;
    };

    const assertNeckContinuity = (svg: string, expectedStage: string, label: string) => {
      const headMatch = svg.match(/<ellipse cx="0" cy="(-?\d+(?:\.\d+)?)" rx="19\.8" ry="(\d+(?:\.\d+)?)"/);
      expect(headMatch, `${label}: must render head ellipse`).not.toBeNull();
      const headBottom = Number(headMatch![1]) + Number(headMatch![2]); // -55.5 + 18.2 = -37.3
      expect(headBottom).toBeCloseTo(-37.3, 1);

      const neckRe = new RegExp(`<g data-il-char-neck="${expectedStage}"><path d="([^"]+)"`);
      const neckMatch = svg.match(neckRe);
      expect(neckMatch, `${label}: must render neck group for ${expectedStage}`).not.toBeNull();
      const neckYs = extractPathYs(neckMatch![1]!);
      const neckTop = Math.min(...neckYs);
      const neckBottom = Math.max(...neckYs);
      // Neck must penetrate >= 1.5 SVG units behind head chin (-37.3) and reach well below torso collar (-35.1 / -37.2)
      expect(neckTop, `${label}: neck top (${neckTop}) must overlap head bottom (${headBottom}) by >= 1.5`).toBeLessThanOrEqual(headBottom - 1.5);
      const expectedTorsoTop = expectedStage === 'baby' ? -37.2 : -35.1;
      expect(neckBottom, `${label}: neck bottom (${neckBottom}) must overlap torso top (${expectedTorsoTop}) by >= 1.5`).toBeGreaterThanOrEqual(expectedTorsoTop + 1.5);
      // Anatomically true z-order: neck renders strictly BEFORE the torso neckline and head (never pasted on top of the shirt chest)
      const neckIdx = svg.indexOf(`<g data-il-char-neck="${expectedStage}"`);
      const headIdx = svg.indexOf('rx="19.8" ry="18.2"', neckIdx);
      const torsoShadeUseIdx = svg.indexOf('-char-shade)"', neckIdx);
      expect(headIdx, `${label}: head ellipse must appear after neck`).toBeGreaterThan(neckIdx);
      if (torsoShadeUseIdx > -1) {
        expect(torsoShadeUseIdx, `${label}: torso shading must render AFTER neck`).toBeGreaterThan(neckIdx);
        expect(torsoShadeUseIdx, `${label}: torso shading must render BEFORE head`).toBeLessThan(headIdx);
      }
      expect(svg, `${label}: must contain zero NaN/undefined/<text`).not.toMatch(/NaN|undefined|<text/);
    };

    // 1. All 8 age stages + playing baby (pre-1956 hanok vs modern) + start-screen maker + 80x80 portraits
    const stageSamples: Array<{ age: number; year: number; stage: string; bio: number; career: 'infant' | 'student' | 'conglomerate' | 'retired' }> = [
      { age: 1, year: 1924, stage: 'baby', bio: 0, career: 'infant' },
      { age: 2, year: 1995, stage: 'baby', bio: 0, career: 'infant' },
      { age: 8, year: 2002, stage: 'child', bio: 0, career: 'student' },
      { age: 16, year: 2010, stage: 'teen', bio: 0, career: 'student' },
      { age: 27, year: 2021, stage: 'young_adult', bio: 0, career: 'conglomerate' },
      { age: 42, year: 2024, stage: 'midlife', bio: 0, career: 'conglomerate' },
      { age: 57, year: 2032, stage: 'older_adult', bio: 0, career: 'conglomerate' },
      { age: 74, year: 2048, stage: 'senior', bio: 0, career: 'retired' },
      { age: 105, year: 2080, stage: 'bio_longevity', bio: 2, career: 'retired' },
    ];

    for (const sample of stageSamples) {
      const spec = deriveDioramaSceneFromState({
        ...baseState,
        age: sample.age,
        year: sample.year,
        career: sample.career,
        bioAugmentLevel: sample.bio,
      });
      expect(spec.ageStage).toBe(sample.stage);
      const roomSvg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_LIGHT_PALETTE, `neck-${sample.stage}-${sample.year}`),
      });
      assertNeckContinuity(roomSvg, sample.stage, `room:${sample.stage}:${sample.year}`);

      const portSvg = serializeSvgTreeToString({
        viewBox: PORTRAIT_VIEWBOX,
        width: 80,
        height: 80,
        nodes: buildPortraitSvgTree(
          derivePortraitSpec({
            avatar: spec.avatar,
            age: sample.age,
            year: sample.year,
            career: sample.career,
            bioAugmentLevel: sample.bio,
          }),
          DIORAMA_LIGHT_PALETTE,
          `pneck-${sample.stage}-${sample.year}`,
        ),
      });
      assertNeckContinuity(portSvg, sample.stage, `portrait:${sample.stage}:${sample.year}`);
    }

    const makerSvg = serializeSvgTreeToString({
      viewBox: MAKER_STAGE_VIEWBOX,
      width: 220,
      height: 180,
      nodes: buildMakerStageSvgTree({ gender: 'male', hair: 'short', faceDetail: 'none' }, DIORAMA_LIGHT_PALETTE, 's1-maker'),
    });
    assertNeckContinuity(makerSvg, 'baby', 'maker-nursery');
    expect(makerSvg).toContain('data-il-baby-motion="joy"');
    expect(makerSvg).toContain('data-il-baby-motion="joy-r"');
    expect(makerSvg).toContain('data-il-amb-sway="slow"');
    expect(makerSvg).toContain('data-il-amb-sway="curtain"');
    expect(makerSvg).toContain('data-il-amb-sway="curtain-r"');
    expect(makerSvg).toContain('data-il-amb-cloud="slow"');
    expect(makerSvg).toContain('clipPath id="s1-maker-win"');
    expect(makerSvg).toContain('url(#s1-maker-win)');
    expect(makerSvg).toContain('url(#s1-maker-wood-grain)');
    // Floor contact shadow stays anchored outside data-il-diorama-bob so breathing/jumps never lift the shadow
    expect(makerSvg.indexOf('url(#s1-maker-ground-sh)')).toBeLessThan(makerSvg.indexOf('data-il-diorama-bob="true"'));
    const makerBobInner = makerSvg.slice(makerSvg.indexOf('data-il-diorama-bob="true"'));
    expect(makerBobInner).not.toContain('url(#s1-maker-ground-sh)');

    // 2. Pre-1956 hanok baby adds crisp bordered white baenaet-jeogori collar & outlined coral tie, distinct from modern romper & maker baby
    const hanokBabySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({ ...baseState, age: 1, year: 1924, career: 'infant', housing: 'parents' }),
        DIORAMA_LIGHT_PALETTE,
        'hanok-baby',
      ),
    });
    const modernBabySvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({ ...baseState, age: 1, year: 1995, career: 'infant', housing: 'jeonse' }),
        DIORAMA_LIGHT_PALETTE,
        'modern-baby',
      ),
    });
    expect(hanokBabySvg).toContain('M -6.8 -37.0 L 1.6 -27.2 L 6.8 -37.0');
    expect(hanokBabySvg).toContain(`stroke="${DIORAMA_LIGHT_PALETTE.faceInk}" stroke-width="3.8"`);
    expect(hanokBabySvg).toContain(`stroke="${DIORAMA_LIGHT_PALETTE.faceInk}" stroke-width="3.2"`);
    expect(modernBabySvg).toContain('M -7.2 -36.2 C -6.4 -29.8');
    expect(makerSvg).toContain('M -7.2 -36.2 C -6.4 -29.8');

    // Back-hair (e.g., bun, ponytail) shares synchronized data-il-head-idle so it never detaches from the head during idle tilt,
    // and curtains split into left (curtain) & right (curtain-r) groups so neither edge lifts off the rod.
    const seniorBunSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(
        deriveDioramaSceneFromState({
          ...baseState,
          age: 74,
          year: 2024,
          career: 'retired',
          housing: 'owner',
          cashMan: 90_000,
          profile: { ...profile, avatar: { gender: 'female', hair: 'bun', faceDetail: 'glasses' } },
          evolvedAppearance: { stage: 'senior', careerKey: 'retired', hair: 'bun', faceDetail: 'glasses', archetype: 'prosperous_elder' },
        }),
        DIORAMA_LIGHT_PALETTE,
        'synch-bun',
      ),
    });
    expect(seniorBunSvg.match(/data-il-head-idle="hero"/g)?.length).toBe(2);
    expect(seniorBunSvg).toContain('data-il-amb-sway="curtain"');
    expect(seniorBunSvg).toContain('data-il-amb-sway="curtain-r"');
    expect(seniorBunSvg).toContain('url(#synch-bun-wood-grain)');
    // Protagonist ground shadow sits outside bob wrapper
    const senBobTail = seniorBunSvg.slice(seniorBunSvg.indexOf('data-il-diorama-bob="true"'));
    expect(senBobTail).not.toContain('url(#synch-bun-ground-sh)');

    // 3. <defs> ID isolation across simultaneous multi-instance SVGs + url(#...) referential integrity
    const multiSvgs = [
      serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState({ ...baseState, age: 34, year: 2022, career: 'tech_it' }),
          DIORAMA_LIGHT_PALETTE,
          'iso-dio-a',
        ),
      }),
      serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState({ ...baseState, age: 68, year: 2056, career: 'retired', bioAugmentLevel: 1 }),
          DIORAMA_LIGHT_PALETTE,
          'iso-dio-b',
        ),
      }),
      serializeSvgTreeToString({
        viewBox: PORTRAIT_VIEWBOX,
        width: 80,
        height: 80,
        nodes: buildPortraitSvgTree(
          derivePortraitSpec({ avatar: baseState.profile.avatar!, age: 34, year: 2022, career: 'tech_it' }),
          DIORAMA_LIGHT_PALETTE,
          'iso-port-a',
        ),
      }),
      serializeSvgTreeToString({
        viewBox: PORTRAIT_VIEWBOX,
        width: 80,
        height: 80,
        nodes: buildPortraitSvgTree(
          derivePortraitSpec({ avatar: baseState.profile.avatar!, age: 0, year: 1988, career: 'infant' }),
          DIORAMA_LIGHT_PALETTE,
          'iso-port-b',
        ),
      }),
      serializeSvgTreeToString({
        viewBox: MAKER_STAGE_VIEWBOX,
        width: 220,
        height: 180,
        nodes: buildMakerStageSvgTree(baseState.profile.avatar!, DIORAMA_LIGHT_PALETTE, 'iso-maker-a'),
      }),
      serializeSvgTreeToString({
        viewBox: MAKER_STAGE_VIEWBOX,
        width: 220,
        height: 180,
        nodes: buildMakerStageSvgTree(baseState.profile.avatar!, DIORAMA_LIGHT_PALETTE, 'iso-maker-b'),
      }),
    ];
    const allIds = new Set<string>();
    for (const svg of multiSvgs) {
      const localIds = new Set<string>();
      for (const m of svg.matchAll(/\bid="([^"]+)"/g)) {
        const id = m[1]!;
        expect(localIds.has(id), `duplicate ID "${id}" inside single SVG`).toBe(false);
        expect(allIds.has(id), `ID "${id}" collided across sibling SVGs`).toBe(false);
        localIds.add(id);
        allIds.add(id);
      }
      for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) {
        expect(localIds.has(m[1]!), `dangling url(#${m[1]}) reference`).toBe(true);
      }
      // Standalone XML serialization parity for gradients & patterns
      expect(svg).toContain('stop-color="');
      expect(svg).toContain('stop-opacity="');
      expect(svg).not.toContain('stopColor=');
      expect(svg).not.toContain('stopOpacity=');
    }
    expect(multiSvgs[0]).toContain('patternUnits="userSpaceOnUse"');

    // 4. Stage 1 representative external venues (office & cafe_street) across historic/modern/future eras
    for (const loc of ['office', 'cafe_street'] as const) {
      for (const year of [1920, 1948, 1970, 1982, 1998, 2022, 2038, 2075] as const) {
        const vSpec = deriveDioramaSceneFromState(
          { ...baseState, age: 34, year, career: 'conglomerate', bioAugmentLevel: year >= 2075 ? 1 : 0 },
          { location: loc },
        );
        const vSvg = serializeSvgTreeToString({
          viewBox: DIORAMA_VIEWBOX,
          width: 720,
          height: 480,
          nodes: buildDioramaSvgTree(vSpec, DIORAMA_CSS_PALETTE, `s1-${loc}-${year}`),
        });
        expect(vSvg, `${loc} ${year} uses gradient defs`).toContain(`url(#s1-${loc}-${year}-`);
        expect(vSvg, `${loc} ${year} zero NaN/undefined/<text`).not.toMatch(/NaN|undefined|<text/);
        if (loc === 'cafe_street' && year === 2022) {
          // Modern awning fabric must render AFTER window glass-sheen so glass reflection stays on panes, not fabric
          expect(vSvg.indexOf(`url(#s1-${loc}-${year}-glass-sheen)`)).toBeLessThan(vSvg.indexOf('y="66" width="50.3"'));
        }
      }
    }

    // 5. Male vs Female hairstyle & neutral face distinction (baby stays 100% gender-neutral)
    const renderGenderChar = (
      gender: 'male' | 'female',
      hair: (typeof AVATAR_HAIR_IDS)[number],
      ageStage: Parameters<typeof buildCharacterNodes>[0]['ageStage'] = 'young_adult',
      faceDetail: (typeof AVATAR_FACE_DETAIL_IDS)[number] = 'none',
    ) =>
      serializeSvgTreeToString({
        viewBox: '-42 -96 84 102',
        width: 84,
        height: 102,
        nodes: [
          buildCharacterNodes(
            {
              x: 0,
              y: 0,
              age: ageStage === 'baby' ? 1 : 28,
              ageStage,
              outfit: ageStage === 'baby' ? 'baby_romper' : 'tech_hoodie',
              mood: 'calm',
              fatigue: 'none',
              bioAugmentLevel: 0,
              avatar: { gender, hair, faceDetail },
            },
            DIORAMA_CSS_PALETTE,
          ),
        ],
      });

    const curlyMaleSvg = renderGenderChar('male', 'curly');
    const curlyFemaleSvg = renderGenderChar('female', 'curly');
    expect(curlyFemaleSvg).not.toBe(curlyMaleSvg);
    expect(curlyFemaleSvg).toContain('M -21.5 -56 C -25.0 -50');
    expect(curlyMaleSvg).toContain('M -20.8 -57.5 C -23.2 -64');

    const sideLockPattern = /M -2(?:0\.[4568]|1) -5[567](?:\.\d)? (?:C -2[123](?:\.\d)? -(?:4\d|5[01])|L -21\.4 -40\.2)/;
    const femaleLashPattern = /M -4\.[4-7] -5[45]\.[1357] Q -7\.[3-6] -5[67]\.[457]/;
    const femaleBrowPattern = /M -9\.8 -5[78]\.[69] Q -7\.2 -59\.[238] -4\.8 -58\.2/;
    const maleBrowPattern = /x1="-10\.2" y1="-5[89]\.[159]" x2="-4\.6" y2="-58\.[27]"/;
    for (const hair of FEMALE_PREFERRED_HAIR_IDS) {
      const fSvg = renderGenderChar('female', hair);
      expect(fSvg, `female ${hair} emits front cheek/shoulder framing side locks`).toMatch(sideLockPattern);
      expect(fSvg, `female ${hair} emits upper eyelash arch`).toMatch(femaleLashPattern);
      expect(fSvg, `female ${hair} emits delicate arched neutral brow`).toMatch(femaleBrowPattern);
    }
    for (const hair of MALE_PREFERRED_HAIR_IDS) {
      const mSvg = renderGenderChar('male', hair);
      expect(mSvg, `male ${hair} omits female cheek-framing side locks`).not.toMatch(sideLockPattern);
      expect(mSvg, `male ${hair} omits female upper eyelash arch`).not.toMatch(femaleLashPattern);
      expect(mSvg, `male ${hair} emits firmer straight neutral brow`).toMatch(maleBrowPattern);
    }
    expect(renderGenderChar('male', 'short', 'baby')).toBe(renderGenderChar('female', 'long', 'baby'));

    // 5b. Era visual distinction: Classic (warm ochre/wood-grain), Modern (crisp ivory/oak), Future AI (cool slate/future-grid), Future Bio (mint sanctuary/future-grid)
    const renderEraRoom = (year: number, roomTierOverride?: 'hanok_floor' | 'owned_home' | 'penthouse_estate' | 'bio_sanctuary') => {
      const s = deriveDioramaSceneFromState({
        ...baseState,
        age: year >= 2056 ? 105 : 32,
        year,
        housing: year < 1956 ? 'monthly_rent' : 'owner',
        career: year >= 2056 ? 'retired' : 'conglomerate',
        bioAugmentLevel: year >= 2056 ? 2 : 0,
      });
      return serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(roomTierOverride ? { ...s, roomTier: roomTierOverride } : s, DIORAMA_CSS_PALETTE, `era-${year}`),
      });
    };
    const classicSvg = renderEraRoom(1924, 'hanok_floor');
    const modernSvg = renderEraRoom(2022, 'owned_home');
    const futureAiSvg = renderEraRoom(2042, 'penthouse_estate');
    const futureBioSvg = renderEraRoom(2078, 'bio_sanctuary');
    expect(classicSvg).toContain(`id="era-1924-wall-g" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${DIORAMA_CSS_PALETTE.ochreSoft}"`);
    expect(modernSvg).toContain(`id="era-2022-wall-g" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${DIORAMA_CSS_PALETTE.wall}"`);
    expect(futureAiSvg).toContain(`id="era-2042-wall-g" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${DIORAMA_CSS_PALETTE.slateSoft}"`);
    expect(futureBioSvg).toContain(`id="era-2078-wall-g" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${DIORAMA_CSS_PALETTE.skyBio}"`);
    expect(futureAiSvg).toContain('url(#era-2042-future-grid)');
    expect(futureBioSvg).toContain('url(#era-2078-future-grid)');
    expect(classicSvg).toContain('url(#era-1924-wood-grain)');
    expect(classicSvg).not.toContain('url(#era-1924-future-grid)');

    // 6. Modularity (<650 lines), astro chunk mapping, and prefers-reduced-motion stop parity
    for (const rel of [
      '../src/lib/investor-life/diorama-defs-svg.ts',
      '../src/lib/investor-life/diorama-character-outfits.ts',
      '../src/lib/investor-life/diorama-nursery-svg.ts',
      '../src/lib/investor-life/diorama-character-svg.ts',
      '../src/lib/investor-life/diorama-hair-svg.ts',
      '../src/lib/investor-life/diorama-face-svg.ts',
      '../src/lib/investor-life/diorama-portrait-svg.ts',
      '../src/lib/investor-life/diorama-room-props-svg.ts',
      '../src/lib/investor-life/diorama-sky-lighting.ts',
      '../src/lib/investor-life/diorama-venues-shared.ts',
      '../src/lib/investor-life/diorama-venues-work.ts',
      '../src/lib/investor-life/diorama-venues-life.ts',
    ]) {
      const lines = fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8').split(/\r?\n/).length;
      expect(lines, `${rel} must stay below 650 lines`).toBeLessThan(650);
    }
    const astroCfg = fs.readFileSync(fileURLToPath(new URL('../astro.config.mjs', import.meta.url)), 'utf-8');
    for (const mod of ['diorama-defs-svg.ts', 'diorama-character-outfits.ts', 'diorama-nursery-svg.ts']) {
      const m = astroCfg.match(new RegExp(`${mod.replace('.', '\\.')}[\\s\\S]{0,2400}?return '([^']+)'`));
      expect(m?.[1], `${mod} must map into investor-life-birth`).toBe('investor-life-birth');
    }
    const cssSrc = fs.readFileSync(fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url)), 'utf-8');
    const reducedBlock = cssSrc.slice(cssSrc.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const attr of [
      'data-il-head-idle',
      'data-il-eye-blink',
      'data-il-baby-motion',
      'data-il-amb-cloud',
      'data-il-amb-sway',
      'data-il-amb-twinkle',
      'data-il-amb-mote',
      'data-il-amb-glow',
    ]) {
      expect(cssSrc, `CSS must animate [${attr}]`).toContain(`[${attr}]`);
      expect(reducedBlock, `reduced-motion must halt [${attr}]`).toContain(`[${attr}]`);
    }
  });

  it('Stage 2 diorama expansion invariants: remaining 8 external venues 4-era visual identity, <defs> referential integrity, ambient motion, modularity & chunk wiring', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));
    const stage2Venues = [
      'school',
      'market_floor',
      'contract_office',
      'bio_lab',
      'park_gym',
      'clinic',
      'airport',
      'banquet',
    ] as const;
    const eraSamples = [
      { key: 'classic', year: 1948, age: 30, bio: 0, wallStart: DIORAMA_CSS_PALETTE.ochreSoft },
      { key: 'modern', year: 2022, age: 32, bio: 0, wallStart: DIORAMA_CSS_PALETTE.wall },
      { key: 'future_ai', year: 2042, age: 38, bio: 0, wallStart: DIORAMA_CSS_PALETTE.slateSoft },
      { key: 'future_bio', year: 2078, age: 104, bio: 2, wallStart: DIORAMA_CSS_PALETTE.skyBio },
    ] as const;

    const globalIds = new Set<string>();
    for (const loc of stage2Venues) {
      const eraSvgs = new Map<string, string>();
      for (const era of eraSamples) {
        const clipId = `s2-${loc}-${era.key}`;
        const spec = deriveDioramaSceneFromState(
          {
            ...baseState,
            age: loc === 'school' ? 15 : era.age,
            year: era.year,
            career: loc === 'school' ? 'student' : era.bio > 0 ? 'retired' : 'conglomerate',
            bioAugmentLevel: loc === 'school' ? 0 : era.bio,
            currentMarket: { ...baseState.currentMarket, year: era.year, regime: 'expansion' },
          },
          { location: loc },
        );
        const svg = serializeSvgTreeToString({
          viewBox: DIORAMA_VIEWBOX,
          width: 720,
          height: 480,
          nodes: buildDioramaSvgTree(spec, DIORAMA_CSS_PALETTE, clipId),
        });
        eraSvgs.set(era.key, svg);

        // Zero malformed markup or raw text
        expect(svg, `${loc} ${era.key} zero NaN/undefined/<text/empty transform`).not.toMatch(/NaN|undefined|<text|transform=""/);
        // Standalone XML gradient attributes
        expect(svg, `${loc} ${era.key} valid kebab stop-color`).toContain('stop-color="');
        expect(svg, `${loc} ${era.key} valid kebab stop-opacity`).toContain('stop-opacity="');
        // Referential integrity & cross-SVG ID isolation
        const localIds = new Set<string>();
        for (const m of svg.matchAll(/\bid="([^"]+)"/g)) {
          const id = m[1]!;
          expect(localIds.has(id), `${loc} ${era.key} duplicate ID "${id}"`).toBe(false);
          expect(globalIds.has(id), `${loc} ${era.key} sibling ID collision "${id}"`).toBe(false);
          localIds.add(id);
          globalIds.add(id);
        }
        const urlRefs = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]!);
        expect(urlRefs.length, `${loc} ${era.key} must use shared gradient/shadow defs`).toBeGreaterThanOrEqual(4);
        for (const ref of urlRefs) {
          expect(localIds.has(ref), `${loc} ${era.key} dangling url(#${ref})`).toBe(true);
        }
        // 4-era gradient identity & patterns
        expect(svg, `${loc} ${era.key} wall-g era stop`).toContain(
          `id="${clipId}-wall-g" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${era.wallStart}"`,
        );
        expect(svg, `${loc} ${era.key} grounded furniture shadow`).toContain(`url(#${clipId}-ground-sh)`);
        if (era.key === 'classic') {
          expect(svg, `${loc} classic applies wood-grain texture`).toContain(`url(#${clipId}-wood-grain)`);
          expect(svg, `${loc} classic omits future-grid`).not.toContain(`url(#${clipId}-future-grid)`);
        } else if (era.key === 'future_ai' || era.key === 'future_bio') {
          expect(svg, `${loc} ${era.key} applies future-grid`).toContain(`url(#${clipId}-future-grid)`);
        }
        // Every Stage 2 venue carries subtle ambient life motion
        expect(svg, `${loc} ${era.key} emits ambient motion hook`).toMatch(
          /data-il-amb-(?:glow|twinkle|sway|mote|cloud)|data-il-pose-motion="mug_steam"/,
        );
      }
      // All 4 era tones render visually distinct SVG trees
      expect(new Set(eraSvgs.values()).size, `${loc} must produce 4 distinct SVGs across classic/modern/future_ai/future_bio`).toBe(4);
    }

    // Modularity (<650 lines all, <600 lines life/social), astro chunk registration & diorama shared-strings regex
    for (const [rel, maxLines] of [
      ['../src/lib/investor-life/diorama-venues-edu-lab.ts', 650],
      ['../src/lib/investor-life/diorama-venues-work.ts', 650],
      ['../src/lib/investor-life/diorama-venues-finance.ts', 650],
      ['../src/lib/investor-life/diorama-venues-life-future.ts', 650],
      ['../src/lib/investor-life/diorama-venues-shared.ts', 650],
      ['../src/lib/investor-life/diorama-venues-life.ts', 600],
      ['../src/lib/investor-life/diorama-venues-social.ts', 600],
    ] as const) {
      const lineCount = fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8').split(/\r?\n/).length;
      expect(lineCount, `${rel} (${lineCount}L) must stay below ${maxLines} lines`).toBeLessThan(maxLines);
    }
    const astroCfg = fs.readFileSync(fileURLToPath(new URL('../astro.config.mjs', import.meta.url)), 'utf-8');
    const eduLabMatch = astroCfg.match(/diorama-venues-edu-lab\.ts[\s\S]{0,1400}?return '([^']+)'/);
    expect(eduLabMatch?.[1], 'diorama-venues-edu-lab.ts must map into investor-life-stage-shared').toBe('investor-life-stage-shared');
    const compactSrc = fs.readFileSync(
      fileURLToPath(new URL('../../../scripts/investor-life-diorama-compact.mjs', import.meta.url)),
      'utf-8',
    );
    expect(compactSrc, 'diorama-venues-edu-lab.ts must be included in DIORAMA_SHARED_STRINGS_FILE_RE').toContain('venues-edu-lab');

    // Review hardening locks: grounded future desks/consoles, park_gym outdoor sky-g & soft night lamp cone, clinic CRT sheen bounds, banquet AI vs Bio prop craft, and sway pivot physics
    const renderStage2Case = (loc: (typeof stage2Venues)[number], year: number, lighting: 'default' | 'night_study' = 'default') =>
      serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(
          deriveDioramaSceneFromState(
            {
              ...baseState,
              age: loc === 'school' ? 15 : year >= 2056 ? 48 : 34,
              year,
              career: loc === 'school' ? 'student' : 'conglomerate',
              bioAugmentLevel: year >= 2056 ? 1 : 0,
              currentMarket: { ...baseState.currentMarket, year, regime: 'expansion' },
            },
            {
              location: loc,
              reaction:
                lighting === 'default'
                  ? null
                  : {
                      reactionKey: 's2-k',
                      activity: 'study_focus',
                      pose: 'stand',
                      characterXOffset: 0,
                      lighting,
                      visitor: 'none',
                      bubbleIcon: 'none',
                      summaryTitle: '테스트',
                      summaryDetail: '테스트',
                      tone: 'positive',
                    },
            },
          ),
          DIORAMA_CSS_PALETTE,
          `s2h-${loc}-${year}-${lighting}`,
        ),
      });

    // Future desks reach exact floor baseline (~y=387..390) right atop ground-sh shadows
    expect(renderStage2Case('school', 2042)).toContain('L 38 125 Q 36 96 40 65 Z');
    expect(renderStage2Case('bio_lab', 2042)).toContain('L 38 129 Q 36 98 40 67 Z');
    expect(renderStage2Case('market_floor', 2042)).toContain('L 38 127 Q 36 98 40 67 Z');
    expect(renderStage2Case('contract_office', 2042)).toContain('L 38 123 Q 36 94 40 63 Z');
    expect(renderStage2Case('contract_office', 2042)).toContain('cx="618" cy="392" rx="46" ry="8.5" fill="url(#s2h-contract_office-2042-default-ground-sh)"');
    expect(renderStage2Case('clinic', 2042)).toContain('cx="34" cy="147" rx="8" ry="3"');
    // Clinic 1998 CRT glassSheen stays strictly inside inner 76x34 screen rect
    expect(renderStage2Case('clinic', 1998)).toContain('x="27" y="21" width="76" height="34" rx="2" fill="url(#s2h-clinic-1998-default-glass-sheen)"');
    // Park outdoor sky-g anchors at visible y=0, tree/flag use anchored sway pivots, and night_study lamp uses soft beam/halo gradients
    const parkClassic = renderStage2Case('park_gym', 1948);
    expect(parkClassic).toContain('data-il-amb-sway="flag"');
    expect(parkClassic).toContain('data-il-amb-sway="tree"');
    expect(parkClassic).toContain('x="-700" y="0" width="2120" height="296" fill="url(#s2h-park_gym-1948-default-sky-g)"');
    const parkModNight = renderStage2Case('park_gym', 2022, 'night_study');
    expect(parkModNight).toContain('fill="url(#s2h-park_gym-2022-night_study-beam-warm)"');
    expect(parkModNight).toContain('fill="url(#s2h-park_gym-2022-night_study-lamp-halo)"');
    const parkBioNight = renderStage2Case('park_gym', 2078, 'night_study');
    expect(parkBioNight).toContain('fill="url(#s2h-park_gym-2078-night_study-beam-cool)"');
    expect(parkBioNight).toContain('fill="url(#s2h-park_gym-2078-night_study-screen-halo)"');
    expect(parkBioNight).toContain('M 122 95 Q 134 103 146 95 Z');
    // Banquet Future AI vs Future Bio prop craft distinction (crystal prism + diamond arch vs lotus blossom + vines)
    const banquetAi = renderStage2Case('banquet', 2042);
    const banquetBio = renderStage2Case('banquet', 2078);
    expect(banquetAi).toContain('M 70 19 L 84 35 L 70 49 L 56 35 Z');
    expect(banquetBio).toContain('M 58 42 Q 62 24 70 22 Q 78 24 82 42 Z');
    // CSS sway pivots: skewX drape (zero rod lift), bottom-pivoted tree, pole-pivoted flag
    const cssSrc2 = fs.readFileSync(fileURLToPath(new URL('../src/styles/investor-life.css', import.meta.url)), 'utf-8');
    expect(cssSrc2).toContain('@keyframes il-drape');
    expect(cssSrc2).toContain("[data-il-amb-sway='tree']");
    expect(cssSrc2).toContain("[data-il-amb-sway='flag']");
  });

  it('Gender distinction & character diversity invariants: 24 hairs, 23 faces, 4 eye styles x 2 genders, 4 hair tones, 14 non-baby male-vs-female outfits, era evolution & backward compatibility', () => {
    // 1. All 4 eye styles x 2 genders produce strictly distinct SVGs
    const eyeSvgs = AVATAR_GENDER_IDS.flatMap((gender) =>
      AVATAR_EYE_STYLE_IDS.map((eyeStyle) =>
        serializeSvgTreeToString({
          viewBox: PORTRAIT_VIEWBOX,
          width: 80,
          height: 80,
          nodes: buildPortraitSvgTree(
            derivePortraitSpec({
              avatar: { gender, hair: gender === 'male' ? 'short' : 'bob', faceDetail: 'none', eyeStyle },
              age: 28,
              year: 2024,
              career: 'conglomerate',
            }),
            DIORAMA_LIGHT_PALETTE,
            `eye-${gender}-${eyeStyle}`,
          ),
        }),
      ),
    );
    expect(new Set(eyeSvgs).size).toBe(AVATAR_GENDER_IDS.length * AVATAR_EYE_STYLE_IDS.length);

    // 2. All 4 hair tones produce distinct fill colors in both Light and CSS dark palettes (and aging still overrides >=50)
    const toneSvgsLight = AVATAR_HAIR_TONE_IDS.map((hairTone) =>
      serializeSvgTreeToString({
        viewBox: PORTRAIT_VIEWBOX,
        width: 80,
        height: 80,
        nodes: buildPortraitSvgTree(
          derivePortraitSpec({
            avatar: { gender: 'female', hair: 'layered_c', faceDetail: 'none', hairTone },
            age: 28,
            year: 2024,
            career: 'conglomerate',
          }),
          DIORAMA_LIGHT_PALETTE,
          `tone-l-${hairTone}`,
        ),
      }),
    );
    expect(new Set(toneSvgsLight).size).toBe(4);
    expect(toneSvgsLight[0]).toContain(DIORAMA_LIGHT_PALETTE.hairJet);
    expect(toneSvgsLight[1]).toContain(DIORAMA_LIGHT_PALETTE.hairDark);
    expect(toneSvgsLight[2]).toContain(DIORAMA_LIGHT_PALETTE.hairChestnut);
    expect(toneSvgsLight[3]).toContain(DIORAMA_LIGHT_PALETTE.hairAsh);

    const seniorToneSvg = serializeSvgTreeToString({
      viewBox: PORTRAIT_VIEWBOX,
      width: 80,
      height: 80,
      nodes: buildPortraitSvgTree(
        derivePortraitSpec({
          avatar: { gender: 'female', hair: 'low_chignon', faceDetail: 'drop_earrings', hairTone: 'chestnut' },
          age: 74,
          year: 2060,
          career: 'retired',
        }),
        DIORAMA_LIGHT_PALETTE,
        'tone-senior',
      ),
    });
    expect(seniorToneSvg).toContain(DIORAMA_LIGHT_PALETTE.hairSilver);

    // 3. Every non-baby outfit (all 14) renders distinctly for male vs female (full body + portrait), with neck strictly behind torso
    const nonBabyOutfits = [
      'kid_hanbok',
      'kid_casual',
      'teen_classic',
      'teen_blazer',
      'trad_coat',
      'office_suit',
      'tech_hoodie',
      'trader_vest',
      'craft_apron',
      'senior_cardigan',
      'bio_tunic',
      'athletic_wear',
      'home_lounge',
      'date_smart',
    ] as const;
    for (const outfit of nonBabyOutfits) {
      const stage =
        outfit === 'kid_hanbok' || outfit === 'kid_casual'
          ? 'child'
          : outfit === 'teen_classic' || outfit === 'teen_blazer'
            ? 'teen'
            : outfit === 'senior_cardigan'
              ? 'senior'
              : outfit === 'bio_tunic'
                ? 'bio_longevity'
                : 'young_adult';
      const age = stage === 'child' ? 9 : stage === 'teen' ? 16 : stage === 'senior' ? 74 : stage === 'bio_longevity' ? 105 : 28;
      const renderOutfit = (gender: 'male' | 'female') =>
        serializeSvgTreeToString({
          viewBox: '-34 -94 68 102',
          width: 68,
          height: 102,
          nodes: [
            buildCharacterNodes(
              {
                x: 0,
                y: 0,
                age,
                year: outfit === 'trad_coat' || outfit === 'kid_hanbok' ? 1924 : 2024,
                ageStage: stage,
                outfit,
                mood: 'calm',
                fatigue: 'none',
                bioAugmentLevel: outfit === 'bio_tunic' ? 2 : 0,
                defsPrefix: `mf-${outfit}-${gender}`,
                avatar: { gender, hair: 'short', faceDetail: 'none' },
              },
              DIORAMA_CSS_PALETTE,
            ),
          ],
        });
      const mSvg = renderOutfit('male');
      const fSvg = renderOutfit('female');
      expect(mSvg, `${outfit}: male vs female must render distinct SVGs`).not.toBe(fSvg);
      for (const [tag, s] of [['male', mSvg], ['female', fSvg]] as const) {
        expect(s, `${outfit} ${tag}: zero NaN/undefined`).not.toMatch(/NaN|undefined|<text/);
        const nIdx = s.indexOf(`<g data-il-char-neck="${stage}"`);
        const sIdx = s.indexOf('-char-shade)"', nIdx);
        const hIdx = s.indexOf('rx="19.8" ry="18.2"', nIdx);
        expect(nIdx).toBeGreaterThan(-1);
        expect(sIdx).toBeGreaterThan(nIdx);
        expect(sIdx).toBeLessThan(hIdx);
      }
    }

    // 4. Era-aware automatic evolution yields era-authentic classic vs future hairstyles & tones
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const fBase = startPlayingLife(
      buildLifeStateFromProfile(
        { ...profile, avatar: { gender: 'female', hair: 'short', faceDetail: 'none' } },
        nextRngState,
        'birth',
      ),
    );
    const classicCorp = deriveEvolvedAppearance({ ...fBase, age: 30, year: 1935, career: 'conglomerate', stats: { career: 55, literacy: 50, happiness: 60, health: 65 } });
    expect(classicCorp.hair).toBe('low_chignon');
    expect(['jet', 'espresso']).toContain(classicCorp.hairTone);
    expect(AVATAR_EYE_STYLE_IDS).toContain(classicCorp.eyeStyle!);

    const futureTech = deriveEvolvedAppearance({ ...fBase, age: 28, year: 2042, career: 'tech_it', stats: { career: 55, literacy: 65, happiness: 60, health: 65 } });
    expect(['hime_cut', 'layered_c', 'pixie']).toContain(futureTech.hair);
    expect(AVATAR_HAIR_TONE_IDS).toContain(futureTech.hairTone!);

    // 5. Challenge URL accepts new hair/face IDs while preserving optional-field backward compatibility
    const newUrl = buildInvestorLifeChallengeUrl('https://roundfolio.net', {
      kind: 'investor_life',
      seed: 20260401,
      lifeAxis: 'compound_investor',
      wealthBand: 'over_10eok',
      finalAge: 78,
      finalNetWorthMan: 120_000,
      topPercentile: 18,
      endReason: 'natural_passing',
      avatar: { gender: 'female', hair: 'layered_c', faceDetail: 'drop_earrings' },
    });
    const parsedNew = parseInvestorLifeChallenge(new URL(newUrl).searchParams);
    expect(parsedNew?.avatar).toEqual({ gender: 'female', hair: 'layered_c', faceDetail: 'drop_earrings' });

    // 6. 2-tab HUD danger highlight + Bankruptcy epilogue SSR contract
    const { profile: bp, nextRngState: bRng } = generateBirthProfile(20261223);
    const dangerBase = startPlayingLife(buildLifeStateFromProfile(bp, bRng, 'birth'));
    const hudHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeHud, {
        simState: { ...dangerBase, age: 36, year: 2022, otherDebtMan: 4500, cashMan: 0 },
        currentNetWorthMan: -4500,
        housingLabel: '월세',
        activeDrawer: 'none',
        getStatDisplay: (k) => ({ label: k, shortLabel: k }),
        onOpenDrawer: () => {},
      }),
    );
    expect(hudHtml).toContain('data-testid="il-drawer-toggle-assets"');
    expect(hudHtml).toContain('data-testid="il-drawer-toggle-chronicle"');
    expect(hudHtml).not.toContain('data-testid="il-drawer-toggle-relations"');
    expect(hudHtml).toContain('data-il-networth-danger="true"');

    const cliffStart = advanceLifeYears(
      { ...dangerBase, age: 36, year: 2022, turnMode: 'hub', currentEvent: null, cashMan: 0, krStockMan: 0, usStockMan: 0, highRiskMan: 0, otherDebtMan: 6500 },
      1,
    );
    const bankruptEnded = resolveYearlyChoice(cliffStart, 'rehab_declare_bankruptcy');
    expect(bankruptEnded.endReason).toBe('bankruptcy');
    const bankruptEpilogueHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeEpilogueStage, {
        simState: bankruptEnded,
        shareUrl: 'https://roundfolio.net/investor-life',
        runId: 'run-bankrupt-ssr',
        activeTierStats: {
          birthTier: bp.birthTier,
          birthTierLabel: '중산층',
          mode: 'baseline',
          minLiveThreshold: 30,
          totalCompletions: 0,
          avgLifespanAge: 78,
          retired60SharePct: 12,
          cyberLongevitySharePct: 4,
          wealthBands: [],
          lifeAxes: [],
        },
        archive: { version: 2, records: [] },
        archiveOpen: false,
        onToggleArchive: () => {},
        onUpdateTierStats: () => {},
        onPlayAgain: () => {},
      }),
    );
    expect(bankruptEpilogueHtml).toContain('data-end-reason="bankruptcy"');
    expect(bankruptEpilogueHtml).toContain('data-scene-art-id="epilogue-bankruptcy"');
    expect(bankruptEpilogueHtml).not.toContain('data-scene-art-id="scene-epilogue-sunset"');
    expect(bankruptEpilogueHtml).toContain('data-testid="il-bankruptcy-badge"');
    expect(bankruptEpilogueHtml).toContain('파산 결산');
    expect(bankruptEpilogueHtml).toContain('다시 도전해 파산 피하기');

    const bankruptChallengeHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeChallengeComparison, {
        challenge: {
          kind: 'investor_life',
          seed: bp.seed,
          lifeAxis: 'crisis_survivor',
          wealthBand: 'debt',
          finalAge: 36,
          finalNetWorthMan: -6500,
          topPercentile: 96,
          endReason: 'bankruptcy',
        },
        myResult: bankruptEnded.result!,
        birthYear: bp.birthYear,
        myCharacterName: bp.characterName,
      }),
    );
    expect(bankruptChallengeHtml).toContain('세 파산');
    expect(bankruptChallengeHtml).not.toContain('세 완주');
  });

  it('Phase 3 regional window skylines (seoul vs coastal_metro vs provincial) & financialMood (bankruptcy_danger / affluent) cues', () => {
    const { profile, nextRngState } = generateBirthProfile(20260401);
    const baseState = startPlayingLife(buildLifeStateFromProfile(profile, nextRngState, 'birth'));

    const renderRegionYear = (
      currentRegion: 'seoul_gangnam' | 'seoul_other' | 'metro_suburb' | 'regional_metro' | 'rural_town',
      year: number,
    ) => {
      const spec = deriveDioramaSceneFromState({
        ...baseState,
        currentRegion,
        year,
        age: 34,
        housing: 'jeonse',
        career: 'conglomerate',
        cashMan: 15_000,
      });
      const svg = serializeSvgTreeToString({
        viewBox: DIORAMA_VIEWBOX,
        width: 720,
        height: 480,
        nodes: buildDioramaSvgTree(spec, DIORAMA_CSS_PALETTE, `reg-${currentRegion}-${year}`),
      });
      return { spec, svg };
    };

    // 1. Region derivation & 2022 modern skylines differ cleanly across seoul / coastal_metro / provincial
    const seoul2022 = renderRegionYear('seoul_gangnam', 2022);
    const coastal2022 = renderRegionYear('regional_metro', 2022);
    const suburb2022 = renderRegionYear('metro_suburb', 2022);
    const prov2022 = renderRegionYear('rural_town', 2022);

    expect(seoul2022.spec.windowRegion).toBe('seoul');
    expect(coastal2022.spec.windowRegion).toBe('coastal_metro');
    expect(suburb2022.spec.windowRegion).toBe('coastal_metro');
    expect(prov2022.spec.windowRegion).toBe('provincial');

    // Seoul keeps Namsan coral deck (rect width="16" height="8" fill=coral) while non-Seoul omits it
    expect(seoul2022.svg).toContain(`width="16" height="8" rx="1.5" fill="${DIORAMA_CSS_PALETTE.coral}"`);
    expect(coastal2022.svg).not.toContain(`width="16" height="8" rx="1.5" fill="${DIORAMA_CSS_PALETTE.coral}"`);
    expect(prov2022.svg).not.toContain(`width="16" height="8" rx="1.5" fill="${DIORAMA_CSS_PALETTE.coral}"`);
    expect(coastal2022.svg).toContain('data-il-skyline-region="coastal_metro"');
    expect(prov2022.svg).toContain('data-il-skyline-region="provincial"');
    expect(seoul2022.svg).not.toBe(coastal2022.svg);
    expect(coastal2022.svg).not.toBe(prov2022.svg);

    // 1998 crisis era: Seoul keeps 63-building spire while coastal_metro & provincial omit it
    const seoul1998 = renderRegionYear('seoul_other', 1998);
    const coastal1998 = renderRegionYear('regional_metro', 1998);
    const prov1998 = renderRegionYear('rural_town', 1998);
    expect(seoul1998.svg).toContain('x1="395" y1="105.7" x2="395" y2="96.7"');
    expect(coastal1998.svg).not.toContain('x1="395" y1="105.7" x2="395" y2="96.7"');
    expect(prov1998.svg).not.toContain('x1="395" y1="105.7" x2="395" y2="96.7"');

    // 1966 industrial era: provincial shows rolling mountain/village skyline instead of urban smokestack
    const prov1966 = renderRegionYear('rural_town', 1966);
    expect(prov1966.svg).toContain('data-il-skyline-region="provincial"');
    expect(prov1966.svg).not.toContain('NaN');

    // 2. financialMood: bankruptcy_danger renders overdue notices + moving box + deeper 0.11 wash
    //    and suppresses colliding prosperity finance habit props; affluent places sill planter clear of curtains
    const bankruptSpec = deriveDioramaSceneFromState({
      ...baseState,
      currentRegion: 'regional_metro',
      year: 2022,
      age: 35,
      housing: 'monthly_rent',
      career: 'sme_office',
      cashMan: 200,
      otherDebtMan: 5000,
      habitTraces: { studyWork: 3, financeInvest: 6, fitness: 0, social: 1, rest: 1, home: 1 },
      stats: { career: 45, literacy: 45, happiness: 30, health: 40 },
    });
    expect(bankruptSpec.financialMood).toBe('bankruptcy_danger');
    const bankruptSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(bankruptSpec, DIORAMA_CSS_PALETTE, 'p3-bankrupt'),
    });
    expect(bankruptSvg).toContain('data-il-bankruptcy-props="true"');
    expect(bankruptSvg).not.toContain('data-il-habit-prop="finance-');
    expect(bankruptSvg).toContain(`fill="${DIORAMA_CSS_PALETTE.slate}" fill-opacity="0.11"`);
    expect(bankruptSvg).not.toContain('data-il-financial-mood="affluent"');

    // Baby nursery never shows adult foreclosure boxes even on extreme synthetic debt
    const babyBankruptSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree({ ...bankruptSpec, age: 0, ageStage: 'baby' }, DIORAMA_CSS_PALETTE, 'p3-baby-bkr'),
    });
    expect(babyBankruptSvg).not.toContain('data-il-bankruptcy-props="true"');

    // Bankruptcy danger takes precedence over affluent even if roomTier is penthouse_estate
    expect(
      deriveDioramaSceneFromState({
        ...baseState,
        year: 2022,
        age: 45,
        housing: 'owner',
        cashMan: 100,
        homeValueMan: 2000,
        otherDebtMan: 6000,
      }).financialMood,
    ).toBe('bankruptcy_danger');

    const affluentSpec = deriveDioramaSceneFromState({
      ...baseState,
      currentRegion: 'seoul_gangnam',
      year: 2022,
      age: 48,
      housing: 'owner',
      career: 'startup_founder',
      cashMan: 80_000,
      homeValueMan: 80_000,
      otherDebtMan: 0,
      stats: { career: 82, literacy: 80, happiness: 76, health: 74 },
    });
    expect(affluentSpec.financialMood).toBe('affluent');
    expect(affluentSpec.roomTier).toBe('penthouse_estate');
    const affluentSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(affluentSpec, DIORAMA_CSS_PALETTE, 'p3-affluent'),
    });
    expect(affluentSvg).toContain('data-il-financial-mood="affluent"');
    expect(affluentSvg).toContain('<rect x="208" y="226" width="16" height="12"');
    expect(affluentSvg).not.toContain('data-il-bankruptcy-props="true"');

    // Non-panoramic affluent room (warm_home with >=10억 cash) shifts sill planter past the left curtain (x=246 > 236)
    const affluentWarmSpec = deriveDioramaSceneFromState({
      ...baseState,
      currentRegion: 'seoul_other',
      year: 2022,
      age: 48,
      housing: 'jeonse',
      career: 'conglomerate',
      cashMan: 120_000,
      otherDebtMan: 0,
      stats: { career: 82, literacy: 80, happiness: 76, health: 74 },
    });
    expect(affluentWarmSpec.financialMood).toBe('affluent');
    expect(affluentWarmSpec.roomTier).toBe('warm_home');
    const affluentWarmSvg = serializeSvgTreeToString({
      viewBox: DIORAMA_VIEWBOX,
      width: 720,
      height: 480,
      nodes: buildDioramaSvgTree(affluentWarmSpec, DIORAMA_CSS_PALETTE, 'p3-affluent-warm'),
    });
    expect(affluentWarmSvg).toContain('data-il-financial-mood="affluent"');
    expect(affluentWarmSvg).toContain('<rect x="246" y="222" width="16" height="12"');

    // 3. InvestorLifeDioramaStage exposes data-window-region & data-financial-mood on DOM figure
    const stageHtml = renderToStaticMarkup(
      React.createElement(InvestorLifeDioramaStage, {
        spec: bankruptSpec,
        variant: 'living',
      }),
    );
    expect(stageHtml).toContain('data-window-region="coastal_metro"');
    expect(stageHtml).toContain('data-financial-mood="bankruptcy_danger"');

    // 4. astro.config.mjs & compact script register diorama-regional-skyline.ts
    const astroCfg = fs.readFileSync(fileURLToPath(new URL('../astro.config.mjs', import.meta.url)), 'utf-8');
    expect(astroCfg).toContain('diorama-regional-skyline.ts');
    const compactSrc = fs.readFileSync(
      fileURLToPath(new URL('../../../scripts/investor-life-diorama-compact.mjs', import.meta.url)),
      'utf-8',
    );
    expect(compactSrc).toContain('regional-skyline');
  });
});
