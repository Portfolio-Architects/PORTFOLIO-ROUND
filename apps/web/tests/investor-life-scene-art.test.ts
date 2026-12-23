import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { REGION_LIST } from '../src/lib/investor-life/birth.js';
import { getAdaptiveCityLabel, LIFE_AXIS_IDS } from '../src/lib/investor-life/era-birth-helpers.js';
import {
  ALL_SCENE_ART_IDS,
  getEraArtId,
  resolveBirthPreviewSceneArt,
  resolveBirthSceneArtId,
  resolveEpilogueSceneArt,
  resolveEpilogueSceneArtId,
  resolveHeroSceneArt,
  resolvePlayingSceneArt,
  SCENE_ART_ASSETS,
  type EpilogueArtId,
} from '../src/lib/investor-life/scene-art.js';
import type { LifeAxisId } from '../src/lib/investor-life/types.js';

const WEB_PUBLIC_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public',
);

const SEOUL_ONLY_ART_IDS = new Set([
  'era-1900-colonial',
  'era-1945-liberation',
  'birth-1956-seoul',
  'era-1975-growth',
  'era-1997-crisis-it',
  'era-2010-modern',
  'birth-1975-seoul-gangnam',
  'birth-2010-seoul-gangnam',
  'birth-1997-seoul-other',
]);

describe('investor-life watercolor scene art catalog and resolver', () => {
  it('registers all 48 WebP assets on disk with 960x420 dimensions, size bounds, and clean Korean metadata', async () => {
    expect(ALL_SCENE_ART_IDS).toHaveLength(48);
    const diskFiles = fs
      .readdirSync(path.join(WEB_PUBLIC_DIR, 'images/investor-life'))
      .filter((f) => f.endsWith('.webp'));
    expect(diskFiles).toHaveLength(48);

    for (const id of ALL_SCENE_ART_IDS) {
      const asset = SCENE_ART_ASSETS[id];
      expect(asset.src).toMatch(/^\/images\/investor-life\/[a-z0-9-]+\.webp$/);
      expect(asset.width).toBe(960);
      expect(asset.height).toBe(420);
      expect(asset.alt.length).toBeGreaterThanOrEqual(10);
      expect(asset.captionLabel.length).toBeGreaterThanOrEqual(4);
      // AGENTS.md rule #1: no decorative em-dash, middle dot, colon, or single-quote emphasis inside captions
      expect(asset.captionLabel).not.toMatch(/[—·:']/);

      const diskPath = path.join(WEB_PUBLIC_DIR, asset.src.replace(/^\//, ''));
      expect(fs.existsSync(diskPath), `Missing WebP asset on disk: ${diskPath}`).toBe(true);
      const stat = fs.statSync(diskPath);
      expect(stat.size, `${id} too small`).toBeGreaterThan(15_000);
      expect(stat.size, `${id} too large`).toBeLessThan(150_000);

      const meta = await sharp(diskPath).metadata();
      expect(meta.width, `${id} width`).toBe(960);
      expect(meta.height, `${id} height`).toBe(420);
    }
  });

  it('maps every historical and future Korean era boundary cleanly from 1900 to 2150', () => {
    expect(getEraArtId(1900)).toBe('era-1900-colonial');
    expect(getEraArtId(1944)).toBe('era-1900-colonial');
    expect(getEraArtId(1945)).toBe('era-1945-liberation');
    expect(getEraArtId(1955)).toBe('era-1945-liberation');
    expect(getEraArtId(1956)).toBe('era-1956-industrial');
    expect(getEraArtId(1974)).toBe('era-1956-industrial');
    expect(getEraArtId(1975)).toBe('era-1975-growth');
    expect(getEraArtId(1996)).toBe('era-1975-growth');
    expect(getEraArtId(1997)).toBe('era-1997-crisis-it');
    expect(getEraArtId(2009)).toBe('era-1997-crisis-it');
    expect(getEraArtId(2010)).toBe('era-2010-modern');
    expect(getEraArtId(2026)).toBe('era-2010-modern');
    expect(getEraArtId(2027)).toBe('era-2027-future-ai');
    expect(getEraArtId(2055)).toBe('era-2027-future-ai');
    expect(getEraArtId(2056)).toBe('era-2056-bio-longevity');
    expect(getEraArtId(2150)).toBe('era-2056-bio-longevity');
  });

  it('validates all 26 birth cities x 127 years (3,302 combinations) with zero Seoul leakage and strict landmark opening years', () => {
    const allCityPairs = REGION_LIST.flatMap((region) =>
      region.cities.map((city) => ({ regionId: region.id, city })),
    );
    expect(allCityPairs).toHaveLength(26);

    let checked = 0;
    const usedBirthAssets = new Set<string>();

    for (const { regionId, city } of allCityPairs) {
      const isSeoul = regionId === 'seoul_gangnam' || regionId === 'seoul_other';
      for (let year = 1900; year <= 2026; year += 1) {
        const artId = resolveBirthSceneArtId(year, city, regionId);
        usedBirthAssets.add(artId);
        checked += 1;

        expect(SCENE_ART_ASSETS[artId], `Unknown asset ${artId} for ${year} ${city}`).toBeDefined();

        if (!isSeoul) {
          expect(
            SEOUL_ONLY_ART_IDS.has(artId),
            `Non-Seoul ${year} ${city} (${regionId}) leaked to Seoul asset ${artId}`,
          ).toBe(false);
        } else {
          expect(
            SEOUL_ONLY_ART_IDS.has(artId),
            `Seoul ${year} ${city} (${regionId}) mapped to non-Seoul asset ${artId}`,
          ).toBe(true);
        }

        if (year <= 1974) {
          expect(
            artId.startsWith('birth-1975-') ||
              artId.startsWith('birth-2003-') ||
              artId.startsWith('birth-2010-') ||
              artId === 'era-1975-growth' ||
              artId === 'era-1997-crisis-it' ||
              artId === 'era-2010-modern',
            `Pre-1975 ${year} ${city} used modern anachronistic plate ${artId}`,
          ).toBe(false);
        }

        // Also ensure adaptive pre-1945/pre-1975 city labels never misroute (e.g. 경기 광주군 -> Gwangju)
        const adaptive = getAdaptiveCityLabel(city, year);
        const view = resolveBirthPreviewSceneArt(year, city, regionId, adaptive);
        expect(view.id).toBe(artId);
        expect(view.contextLabel).toBe(adaptive);
        expect(view.yearNum).toBe(year);
      }
    }

    expect(checked).toBe(26 * 127);
    expect(checked).toBe(3302);
    // All 30 birth plates (6 existing era plates + 24 new birth plates) are exercised
    expect(usedBirthAssets.size).toBe(30);

    // Explicit user-reported and landmark opening-year checks
    expect(resolveBirthSceneArtId(1992, '울산 남구', 'regional_metro')).toBe('birth-1975-ulsan-namgu');
    expect(resolveBirthSceneArtId(1972, '경남 창원시', 'rural_town')).toBe('era-1956-industrial');
    expect(resolveBirthSceneArtId(1972, '울산 남구', 'regional_metro')).toBe('birth-1956-coastal-industrial');
    expect(resolveBirthSceneArtId(1972, '대전 유성구', 'regional_metro')).toBe('birth-1956-provincial-town');
    expect(resolveBirthSceneArtId(1972, '서울 강남구', 'seoul_gangnam')).toBe('birth-1956-seoul');
    expect(resolveBirthSceneArtId(1920, '부산 해운대구', 'regional_metro')).toBe('birth-1900-port');
    expect(resolveBirthSceneArtId(1920, '전북 전주시', 'rural_town')).toBe('birth-1900-provincial');
    expect(resolveBirthSceneArtId(1950, '인천 연수구', 'metro_suburb')).toBe('birth-1945-port');
    expect(resolveBirthSceneArtId(1950, '경기 수원시', 'metro_suburb')).toBe('birth-1945-provincial');

    // Busan Gwangan Bridge (opened 2003)
    expect(resolveBirthSceneArtId(2002, '부산 해운대구', 'regional_metro')).toBe('birth-1975-busan-haeundae');
    expect(resolveBirthSceneArtId(2003, '부산 해운대구', 'regional_metro')).toBe('birth-2003-busan-haeundae');

    // Daejeon Expo Hanbit Tower (opened 1993)
    expect(resolveBirthSceneArtId(1992, '대전 유성구', 'regional_metro')).toBe('birth-1975-inland-city');
    expect(resolveBirthSceneArtId(1993, '대전 유성구', 'regional_metro')).toBe('birth-1975-daejeon-yuseong');

    // Incheon Songdo & Gyeonggi Pangyo (opened 2009)
    expect(resolveBirthSceneArtId(2008, '인천 연수구', 'metro_suburb')).toBe('birth-1975-metro-suburb');
    expect(resolveBirthSceneArtId(2009, '인천 연수구', 'metro_suburb')).toBe('birth-2010-incheon-songdo');
    expect(resolveBirthSceneArtId(2008, '경기 성남시', 'metro_suburb')).toBe('birth-1975-metro-suburb');
    expect(resolveBirthSceneArtId(2009, '경기 성남시', 'metro_suburb')).toBe('birth-2010-metro-pangyo');

    // Seoul Gangnam vs Seoul Other across 1975-1996 / 1997-2009 / 2010-2026
    expect(resolveBirthSceneArtId(1985, '서울 강남구', 'seoul_gangnam')).toBe('birth-1975-seoul-gangnam');
    expect(resolveBirthSceneArtId(2000, '서울 서초구', 'seoul_gangnam')).toBe('era-1997-crisis-it');
    expect(resolveBirthSceneArtId(2015, '서울 송파구', 'seoul_gangnam')).toBe('birth-2010-seoul-gangnam');
    expect(resolveBirthSceneArtId(1985, '서울 마포구', 'seoul_other')).toBe('era-1975-growth');
    expect(resolveBirthSceneArtId(2000, '서울 노원구', 'seoul_other')).toBe('birth-1997-seoul-other');
    expect(resolveBirthSceneArtId(2015, '서울 관악구', 'seoul_other')).toBe('era-2010-modern');

    // Adaptive Gyeonggi Gwangju label never maps to Gwangju Seogu
    expect(resolveBirthSceneArtId(1980, '경기 광주권', 'metro_suburb')).toBe('birth-1975-metro-suburb');
    expect(resolveBirthSceneArtId(1980, '광주 서구', 'regional_metro')).toBe('birth-1975-gwangju-seogu');
  });

  it('maps all 11 epilogue types with bankruptcy highest priority and distinct life-axis illustrations', () => {
    const expectedByAxis: Record<LifeAxisId, EpilogueArtId> = {
      compound_investor: 'epilogue-compound-investor',
      home_roots: 'epilogue-home-roots',
      career_craft: 'epilogue-career-craft',
      entrepreneur_builder: 'epilogue-entrepreneur-builder',
      crisis_survivor: 'epilogue-crisis-survivor',
      family_warmth: 'epilogue-family-warmth',
      minimal_freedom: 'epilogue-minimal-freedom',
      late_care_giver: 'epilogue-late-care-giver',
      bio_longevity: 'epilogue-bio-longevity',
      ordinary_steady: 'scene-epilogue-sunset',
    };

    const seenIds = new Set<string>();
    for (const axis of LIFE_AXIS_IDS) {
      // Non-bankruptcy natural passing maps to each axis's unique illustration
      const id = resolveEpilogueSceneArtId('natural_passing', axis);
      expect(id).toBe(expectedByAxis[axis]);
      seenIds.add(id);

      // Bankruptcy ALWAYS overrides any lifeAxis (never shows Hangang sunset bench)
      const bankruptId = resolveEpilogueSceneArtId('bankruptcy', axis);
      expect(bankruptId).toBe('epilogue-bankruptcy');
      expect(bankruptId).not.toBe('scene-epilogue-sunset');
      seenIds.add(bankruptId);

      const view = resolveEpilogueSceneArt({
        birthYear: 1990,
        finalYear: 2070,
        endReason: 'natural_passing',
        lifeAxis: axis,
        contextLabel: '울산 남구 출발',
      });
      expect(view.id).toBe(expectedByAxis[axis]);
      expect(view.yearRange).toEqual([1990, 2070]);
      expect(view.contextLabel).toBe('울산 남구 출발');
    }

    // 10 life axes + 1 bankruptcy = 11 distinct epilogue plates
    expect(seenIds.size).toBe(11);

    // Cyber transcendence overrides ordinary_steady to bio_longevity plate
    expect(resolveEpilogueSceneArtId('cyber_transcendence', 'ordinary_steady')).toBe(
      'epilogue-bio-longevity',
    );
  });

  it('resolves hero panorama, birth preview fallback, and backward-compatible epilogue calls', () => {
    const hero = resolveHeroSceneArt();
    expect(hero.id).toBe('hero-panorama');
    expect(hero.yearRange).toEqual([1900, 2150]);

    const birth1945Suwon = resolveBirthPreviewSceneArt(1945, '경기 수원시');
    expect(birth1945Suwon.id).toBe('birth-1945-provincial');
    expect(birth1945Suwon.yearNum).toBe(1945);
    expect(birth1945Suwon.captionLabel).toBe('해방 격변기');
    expect(birth1945Suwon.contextLabel).toBe('경기 수원시');

    const birth1945Generic = resolveBirthPreviewSceneArt(1945);
    expect(birth1945Generic.id).toBe('era-1945-liberation');

    const epilogue = resolveEpilogueSceneArt(1983, 2067, '서울 강남구');
    expect(epilogue.id).toBe('scene-epilogue-sunset');
    expect(epilogue.yearRange).toEqual([1983, 2067]);
    expect(epilogue.contextLabel).toBe('서울 강남구');
  });

  it('resolves age 0 childhood, crisis, housing, family, retirement, hub, and result beat scenes', () => {
    const opening = resolvePlayingSceneArt({
      year: 1945,
      age: 0,
      mode: 'event',
      eventId: 'opening_0_hanok_market_morning',
      atmosphere: 'milestone',
      contextLabel: '경기 수원시',
    });
    expect(opening.id).toBe('scene-childhood-home');

    const crisis = resolvePlayingSceneArt({
      year: 1997,
      age: 34,
      mode: 'event',
      eventId: 'market_era_1997_imf',
      atmosphere: 'crisis',
    });
    expect(crisis.id).toBe('scene-market-storm');

    const housing = resolvePlayingSceneArt({
      year: 2018,
      age: 35,
      mode: 'event',
      eventId: 'market_home_seoul_buy_chance',
      atmosphere: 'calm',
    });
    expect(housing.id).toBe('scene-housing-keys');

    const family = resolvePlayingSceneArt({
      year: 2012,
      age: 29,
      mode: 'event',
      eventId: 'life_29_marriage_decision',
      atmosphere: 'milestone',
    });
    expect(family.id).toBe('scene-family-table');

    const retire = resolvePlayingSceneArt({
      year: 2043,
      age: 60,
      mode: 'event',
      eventId: 'life_60_retirement_crossroad',
      atmosphere: 'milestone',
    });
    expect(retire.id).toBe('scene-epilogue-sunset');

    const career = resolvePlayingSceneArt({
      year: 1988,
      age: 27,
      mode: 'event',
      eventId: 'career_27_salary_negotiation',
      atmosphere: 'calm',
    });
    expect(career.id).toBe('era-1975-growth');

    expect(
      resolvePlayingSceneArt({ year: 1964, age: 22, mode: 'hub', marketRegime: 'expansion' }).id,
    ).toBe('era-1956-industrial');
    expect(
      resolvePlayingSceneArt({ year: 2060, age: 77, mode: 'hub', marketRegime: 'sideways' }).id,
    ).toBe('era-2056-bio-longevity');
    expect(
      resolvePlayingSceneArt({ year: 2008, age: 25, mode: 'hub', marketRegime: 'crash' }).id,
    ).toBe('scene-market-storm');

    expect(
      resolvePlayingSceneArt({
        year: 2021,
        age: 38,
        mode: 'beat',
        beatTone: 'positive',
        beatHeadlineTag: '내 집 마련',
      }).id,
    ).toBe('scene-housing-keys');
    expect(
      resolvePlayingSceneArt({
        year: 2008,
        age: 41,
        mode: 'beat',
        beatTone: 'negative',
        beatHeadlineTag: '큰 자산 충격',
      }).id,
    ).toBe('scene-market-storm');
  });

  it('prevents pre-1975 skyscraper anachronisms and keeps divorce/housing/family branches accurate across events and beats', () => {
    expect(
      resolvePlayingSceneArt({
        year: 1929,
        age: 28,
        mode: 'event',
        eventId: 'hist_1929_great_depression',
        atmosphere: 'crisis',
      }).id,
    ).toBe('era-1900-colonial');
    expect(
      resolvePlayingSceneArt({
        year: 1950,
        age: 35,
        mode: 'event',
        eventId: 'hist_1950_korean_war_s1',
        atmosphere: 'crisis',
      }).id,
    ).toBe('era-1945-liberation');
    expect(
      resolvePlayingSceneArt({
        year: 1973,
        age: 40,
        mode: 'event',
        eventId: 'hist_1973_oil_shock',
        atmosphere: 'crisis',
      }).id,
    ).toBe('era-1956-industrial');
    expect(
      resolvePlayingSceneArt({
        year: 1950,
        age: 35,
        mode: 'hub',
        marketRegime: 'crash',
      }).id,
    ).toBe('era-1945-liberation');
    expect(
      resolvePlayingSceneArt({
        year: 1951,
        age: 36,
        mode: 'beat',
        beatTone: 'negative',
        beatHeadlineTag: '큰 자산 충격',
      }).id,
    ).toBe('era-1945-liberation');

    expect(
      resolvePlayingSceneArt({
        year: 2068,
        age: 46,
        mode: 'event',
        eventId: 'life_40_midlife_divorce_crossroad',
        atmosphere: 'crisis',
      }).id,
    ).toBe('scene-family-table');
    expect(
      resolvePlayingSceneArt({
        year: 2068,
        age: 46,
        mode: 'beat',
        eventId: 'life_40_midlife_divorce_crossroad',
        beatTone: 'negative',
        beatHeadlineTag: '협의 이혼과 재산 분할',
      }).id,
    ).toBe('scene-family-table');
    expect(
      resolvePlayingSceneArt({
        year: 2084,
        age: 65,
        mode: 'event',
        eventId: 'senior_65_twilight_divorce_jolhon',
        atmosphere: 'crisis',
      }).id,
    ).toBe('scene-family-table');

    expect(
      resolvePlayingSceneArt({
        year: 2019,
        age: 36,
        mode: 'event',
        eventId: 'market_general_real_estate_auction',
        atmosphere: 'calm',
      }).id,
    ).toBe('scene-housing-keys');
    expect(
      resolvePlayingSceneArt({
        year: 2021,
        age: 38,
        mode: 'beat',
        eventId: 'arc_realestate_s3_climax',
        beatTone: 'positive',
        beatHeadlineTag: '재건축 결산',
      }).id,
    ).toBe('scene-housing-keys');
    expect(
      resolvePlayingSceneArt({
        year: 2023,
        age: 35,
        mode: 'beat',
        eventId: 'market_jeonse_reverse_crisis',
        beatTone: 'negative',
        beatHeadlineTag: '역전세 보증금 손실',
      }).id,
    ).toBe('scene-market-storm');

    expect(
      resolvePlayingSceneArt({
        year: 1962,
        age: 34,
        mode: 'event',
        eventId: 'hist_general_children_schooling',
        atmosphere: 'calm',
      }).id,
    ).toBe('scene-family-table');
    expect(
      resolvePlayingSceneArt({
        year: 2020,
        age: 37,
        mode: 'event',
        eventId: 'life_general_season_trip_parents',
        atmosphere: 'calm',
      }).id,
    ).toBe('scene-family-table');

    for (let y = 1900; y <= 2150; y += 5) {
      const birthView = resolveBirthPreviewSceneArt(y);
      expect(birthView.captionLabel).not.toMatch(/[—·:]/);
    }
  });
});
