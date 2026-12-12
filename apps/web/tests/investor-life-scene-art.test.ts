import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALL_SCENE_ART_IDS,
  getEraArtId,
  resolveBirthPreviewSceneArt,
  resolveEpilogueSceneArt,
  resolveHeroSceneArt,
  resolvePlayingSceneArt,
  SCENE_ART_ASSETS,
} from '../src/lib/investor-life/scene-art.js';

const WEB_PUBLIC_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public',
);

describe('investor-life watercolor scene art catalog and resolver', () => {
  it('registers all 14 WebP assets on disk with lightweight size bounds and accessible metadata', () => {
    expect(ALL_SCENE_ART_IDS).toHaveLength(14);
    for (const id of ALL_SCENE_ART_IDS) {
      const asset = SCENE_ART_ASSETS[id];
      expect(asset.src).toMatch(/^\/images\/investor-life\/[a-z0-9-]+\.webp$/);
      expect(asset.width).toBe(960);
      expect(asset.height).toBe(420);
      expect(asset.alt.length).toBeGreaterThanOrEqual(10);
      expect(asset.captionLabel.length).toBeGreaterThanOrEqual(4);
      // AGENTS.md rule #1: no decorative em-dash, middle dot, or colon inside captions
      expect(asset.captionLabel).not.toMatch(/[—·:]/);

      const diskPath = path.join(WEB_PUBLIC_DIR, asset.src.replace(/^\//, ''));
      expect(fs.existsSync(diskPath), `Missing WebP asset on disk: ${diskPath}`).toBe(true);
      const stat = fs.statSync(diskPath);
      expect(stat.size).toBeGreaterThan(10_000);
      expect(stat.size).toBeLessThan(150_000);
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

  it('resolves hero panorama, birth preview era, and epilogue sunset plates', () => {
    const hero = resolveHeroSceneArt();
    expect(hero.id).toBe('hero-panorama');
    expect(hero.yearRange).toEqual([1900, 2150]);

    const birth1945 = resolveBirthPreviewSceneArt(1945, '경기 수원시');
    expect(birth1945.id).toBe('era-1945-liberation');
    expect(birth1945.yearNum).toBe(1945);
    expect(birth1945.captionLabel).toBe('해방 격변기');
    expect(birth1945.contextLabel).toBe('경기 수원시');

    const epilogue = resolveEpilogueSceneArt(1983, 2067, '서울 강남구');
    expect(epilogue.id).toBe('scene-epilogue-sunset');
    expect(epilogue.yearRange).toEqual([1983, 2067]);
    expect(epilogue.contextLabel).toBe('서울 강남구');
  });

  it('resolves age 0 childhood, crisis, housing, family, retirement, hub, and result beat scenes', () => {
    // 0세 opening -> childhood home even if opening is in 1945 or 1997
    const opening = resolvePlayingSceneArt({
      year: 1945,
      age: 0,
      mode: 'event',
      eventId: 'opening_0_hanok_market_morning',
      atmosphere: 'milestone',
      contextLabel: '경기 수원시',
    });
    expect(opening.id).toBe('scene-childhood-home');

    // Crisis atmosphere -> market storm
    const crisis = resolvePlayingSceneArt({
      year: 1997,
      age: 34,
      mode: 'event',
      eventId: 'market_era_1997_imf',
      atmosphere: 'crisis',
    });
    expect(crisis.id).toBe('scene-market-storm');

    // Housing milestone -> housing keys
    const housing = resolvePlayingSceneArt({
      year: 2018,
      age: 35,
      mode: 'event',
      eventId: 'market_home_seoul_buy_chance',
      atmosphere: 'calm',
    });
    expect(housing.id).toBe('scene-housing-keys');

    // Family / marriage milestone -> family table
    const family = resolvePlayingSceneArt({
      year: 2012,
      age: 29,
      mode: 'event',
      eventId: 'life_29_marriage_decision',
      atmosphere: 'milestone',
    });
    expect(family.id).toBe('scene-family-table');

    // Age 60 retirement crossroad -> epilogue sunset
    const retire = resolvePlayingSceneArt({
      year: 2043,
      age: 60,
      mode: 'event',
      eventId: 'life_60_retirement_crossroad',
      atmosphere: 'milestone',
    });
    expect(retire.id).toBe('scene-epilogue-sunset');

    // Regular adult career event -> falls back to exact era panorama
    const career = resolvePlayingSceneArt({
      year: 1988,
      age: 27,
      mode: 'event',
      eventId: 'career_27_salary_negotiation',
      atmosphere: 'calm',
    });
    expect(career.id).toBe('era-1975-growth');

    // Adult Hub tracks era across decades & shifts to storm on crash regime
    expect(
      resolvePlayingSceneArt({ year: 1964, age: 22, mode: 'hub', marketRegime: 'expansion' }).id,
    ).toBe('era-1956-industrial');
    expect(
      resolvePlayingSceneArt({ year: 2060, age: 77, mode: 'hub', marketRegime: 'sideways' }).id,
    ).toBe('era-2056-bio-longevity');
    expect(
      resolvePlayingSceneArt({ year: 2008, age: 25, mode: 'hub', marketRegime: 'crash' }).id,
    ).toBe('scene-market-storm');

    // Major Result Beats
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
    // Pre-1975 crises (1929 Great Depression, 1950 Korean War, 1973 Oil Shock) keep historically accurate era plates instead of modern Yeouido skyscrapers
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

    // Family / divorce crises keep family-table atmosphere instead of stock-market skyscrapers in both event & negative beat modes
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

    // Underscore real_estate & housing beats map to housing-keys (positive/neutral) vs market-storm (negative mortgage/jeonse shock in >=1975)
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

    // Children schooling & parents trip map to family-table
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

    // Every year caption 1900..2150 avoids AGENTS.md banned decorative symbols
    for (let y = 1900; y <= 2150; y += 5) {
      const birthView = resolveBirthPreviewSceneArt(y);
      expect(birthView.captionLabel).not.toMatch(/[—·:]/);
    }
  });
});
