import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import {
  fetchListedCompanyDetail,
  fetchPublishedBriefingBySlug,
} from '../src/lib/queries/details.js';

describe('Briefing & Company detail pages + dual-entity TradingView guard (Task 11)', () => {
  it('returns published briefing with dual entities & hides draft or nonexistent slugs', async () => {
    const db = createSeededTestD1();
    try {
      const dell = await fetchPublishedBriefingBySlug(
        db,
        'dell-ai-server-margin-squeeze-memory-pricing-power',
      );
      expect(dell).not.toBeNull();
      expect(dell?.sourceUrl).toMatch(/^https:\/\//);
      expect(dell?.edges.some((e) => e.tvSymbol === 'NYSE:DELL')).toBe(true);
      expect(dell?.edges.some((e) => e.tvSymbol === 'KRX:005930')).toBe(true);
      expect(dell?.edges.some((e) => e.entityType === 'contextual_entity' && e.tvSymbol === null)).toBe(true);

      // Draft briefing must NOT be accessible publicly (404)
      const draft = await fetchPublishedBriefingBySlug(
        db,
        'ai-rack-tdp-surge-liquid-cooling-supply-chain',
      );
      expect(draft).toBeNull();

      // Missing slug returns null (404)
      expect(await fetchPublishedBriefingBySlug(db, 'does-not-exist')).toBeNull();
    } finally {
      db.close();
    }
  });

  it('loads verified US & KR listed stocks with correct TradingView symbols and blocks contextual/invalid tickers', async () => {
    const db = createSeededTestD1();
    try {
      const samsung = await fetchListedCompanyDetail(db, 'kr', '005930');
      expect(samsung).not.toBeNull();
      expect(samsung?.tvSymbol).toBe('KRX:005930');
      expect(samsung?.briefingTimeline.length).toBeGreaterThanOrEqual(1);
      expect(samsung?.relatedColumns.length).toBeGreaterThanOrEqual(1);

      const micron = await fetchListedCompanyDetail(db, 'us', 'mu');
      expect(micron).not.toBeNull();
      expect(micron?.tvSymbol).toBe('NASDAQ:MU');
      expect(micron?.briefingTimeline.length).toBeGreaterThanOrEqual(1);

      // Verified 3rd-country listed stocks (e.g. Murata TSE:6981) resolve cleanly with mini-profile
      const murata = await fetchListedCompanyDetail(db, 'global', '6981');
      expect(murata).not.toBeNull();
      expect(murata?.tvSymbol).toBe('TSE:6981');
      expect(murata?.nameKo).toBe('무라타 제작소');
      expect(murata?.profile?.oneLiner).toContain('MLCC');
      expect(murata?.profile?.rows.length).toBe(5);
      expect(samsung?.profile).toBeNull();

      // Unlisted / contextual entity MUST NEVER open a stock detail page
      expect(await fetchListedCompanyDetail(db, 'global', 'openai')).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'us', 'OPENAI')).toBeNull();
      expect(await fetchListedCompanyDetail(db, 'us', 'FAKE999')).toBeNull();
    } finally {
      db.close();
    }
  });
});
