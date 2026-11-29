import { describe, expect, it } from 'vitest';
import { isAdEnabled, isFeatureEnabled } from '@second-order/shared';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { loadSiteContext, setNoStoreHeaders, setPublicCacheHeaders } from '../src/lib/db.js';
import { updateSiteTextsAndSectors } from '../src/lib/admin-service.js';

describe('Layout site_texts loader, sector overrides & cache headers (Task 9)', () => {
  it('loads D1 overrides over defaults and falls back safely when cleared to null', async () => {
    const db = createSeededTestD1();
    try {
      const initial = await loadSiteContext(db);
      expect(initial.texts['nav.tab_home']).toBe('오늘의 관점');
      expect(initial.texts['brand.name']).toBe('이차레이더');
      expect(isAdEnabled(initial.texts)).toBe(false);
      expect(isFeatureEnabled(initial.texts, 'features.enable_map')).toBe(false);
      expect(isFeatureEnabled(initial.texts, 'features.enable_company_pages')).toBe(false);
      expect(isFeatureEnabled(initial.texts, 'features.enable_columns_tab')).toBe(false);
      expect(initial.sectors).toHaveLength(9);

      await updateSiteTextsAndSectors(db, {
        texts: {
          'nav.tab_home': '밸류체인 관점 허브',
          'ads.enabled': 'true',
          'features.enable_map': 'true',
        },
        sectors: {
          semiconductor_ai: 'AI·HBM 반도체',
        },
      });

      const updated = await loadSiteContext(db);
      expect(updated.texts['nav.tab_home']).toBe('밸류체인 관점 허브');
      expect(isAdEnabled(updated.texts)).toBe(true);
      expect(isFeatureEnabled(updated.texts, 'features.enable_map')).toBe(true);
      expect(updated.sectors.find((s) => s.code === 'semiconductor_ai')?.displayLabel).toBe('AI·HBM 반도체');

      // Reset to defaults via null
      await updateSiteTextsAndSectors(db, {
        texts: { 'nav.tab_home': null, 'ads.enabled': null, 'features.enable_map': null },
        sectors: { semiconductor_ai: null },
      });
      const restored = await loadSiteContext(db);
      expect(restored.texts['nav.tab_home']).toBe('오늘의 관점');
      expect(isAdEnabled(restored.texts)).toBe(false);
      expect(isFeatureEnabled(restored.texts, 'features.enable_map')).toBe(false);
      expect(restored.sectors.find((s) => s.code === 'semiconductor_ai')?.displayLabel).toBe('반도체·AI');
    } finally {
      db.close();
    }
  });

  it('sets consistent public edge cache headers and admin no-store headers', () => {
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
