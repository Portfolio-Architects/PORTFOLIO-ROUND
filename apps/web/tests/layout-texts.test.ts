import { describe, expect, it } from 'vitest';
import { isAdEnabled, isFeatureEnabled } from '@second-order/shared';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { loadSiteContext, setNoStoreHeaders, setPublicCacheHeaders } from '../src/lib/db.js';

describe('Layout site_texts loader, sector overrides & cache headers (Task 9)', () => {
  it('loads D1 overrides over defaults and falls back safely when cleared to null', async () => {
    const db = createSeededTestD1();
    try {
      const initial = await loadSiteContext(db);
      expect(initial.texts['nav.tab_home']).toBe('라운드 홈');
      expect(initial.texts['nav.tab_life']).toBe('투자 인생');
      expect(initial.texts['brand.name']).toBe('라운드');
      expect(initial.texts['brand.subtitle']).toBe('시장 흐름부터 절세까지 한곳에서');
      expect(initial.texts['home.donut_watermark']).toBe('라운드 | 시장 흐름부터 절세까지 한곳에서');
      expect(initial.texts['footer.copyright']).toContain('라운드 (Round)');
      expect(isAdEnabled(initial.texts)).toBe(false);
      expect(isFeatureEnabled(initial.texts, 'features.enable_map')).toBe(false);
      expect(isFeatureEnabled(initial.texts, 'features.enable_company_pages')).toBe(true);
      expect(isFeatureEnabled(initial.texts, 'features.enable_columns_tab')).toBe(false);
      expect(initial.sectors).toHaveLength(9);

      await db
        .prepare("UPDATE site_texts SET custom_value = '밸류체인 관점 허브' WHERE key = 'nav.tab_home'")
        .run();
      await db
        .prepare(
          "INSERT INTO site_texts (key, tab_group, label, default_value, custom_value, value_type) VALUES ('nav.tab_life', 'brand', '투자 인생 탭 이름', '투자 인생', '생애 시뮬', 'text') ON CONFLICT(key) DO UPDATE SET custom_value = excluded.custom_value",
        )
        .run();
      await db.prepare("UPDATE site_texts SET custom_value = 'true' WHERE key = 'ads.enabled'").run();
      await db
        .prepare("UPDATE site_texts SET custom_value = 'true' WHERE key = 'features.enable_map'")
        .run();
      await db
        .prepare("UPDATE site_texts SET custom_value = 'G-NBZVEWQKMW' WHERE key = 'seo.ga4_measurement_id'")
        .run();
      await db
        .prepare("UPDATE sectors SET custom_label = 'AI·HBM 반도체' WHERE code = 'semiconductor_ai'")
        .run();

      const updated = await loadSiteContext(db);
      expect(updated.texts['nav.tab_home']).toBe('밸류체인 관점 허브');
      expect(updated.texts['nav.tab_life']).toBe('생애 시뮬');
      expect(updated.texts['seo.ga4_measurement_id']).toBe('G-NBZVEWQKMW');
      expect(isAdEnabled(updated.texts)).toBe(true);
      expect(isFeatureEnabled(updated.texts, 'features.enable_map')).toBe(true);
      expect(updated.sectors.find((s) => s.code === 'semiconductor_ai')?.displayLabel).toBe('AI·HBM 반도체');

      // Reset to defaults via null
      await db
        .prepare(
          "UPDATE site_texts SET custom_value = NULL WHERE key IN ('nav.tab_home', 'nav.tab_life', 'ads.enabled', 'features.enable_map', 'seo.ga4_measurement_id')",
        )
        .run();
      await db
        .prepare("UPDATE sectors SET custom_label = NULL WHERE code = 'semiconductor_ai'")
        .run();

      const restored = await loadSiteContext(db);
      expect(restored.texts['nav.tab_home']).toBe('라운드 홈');
      expect(restored.texts['nav.tab_life']).toBe('투자 인생');
      expect(restored.texts['seo.ga4_measurement_id']).toBe('');
      expect(isAdEnabled(restored.texts)).toBe(false);
      expect(isFeatureEnabled(restored.texts, 'features.enable_map')).toBe(false);
      expect(restored.sectors.find((s) => s.code === 'semiconductor_ai')?.displayLabel).toBe('반도체·AI');
    } finally {
      db.close();
    }
  });

  it('sets consistent public edge cache headers and private no-store headers', () => {
    const pub = new Headers();
    setPublicCacheHeaders(pub, { browserMaxAge: 0, edgeMaxAge: 300 });
    expect(pub.get('Cache-Control')).toContain('max-age=0, must-revalidate');
    expect(pub.get('Cache-Control')).toContain('s-maxage=300');
    expect(pub.get('CDN-Cache-Control')).toContain('max-age=300');

    const priv = new Headers();
    setNoStoreHeaders(priv);
    expect(priv.get('Cache-Control')).toContain('no-store');
    expect(priv.get('CDN-Cache-Control')).toBe('no-store');
  });
});
