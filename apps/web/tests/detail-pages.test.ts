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

  it('links standalone published follow-up briefings bi-directionally with parent briefings and hides draft follow-ups', async () => {
    const db = createSeededTestD1();
    try {
      const parentSlug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
      const parentBefore = await fetchPublishedBriefingBySlug(db, parentSlug);
      expect(parentBefore).not.toBeNull();
      expect(parentBefore?.followupBriefings).toEqual([]);

      // Insert a published standalone follow-up briefing and a draft follow-up briefing
      await db
        .prepare(`
          INSERT INTO briefings (
            id, slug, status, title, sector_code, signal_type, market_scope,
            source_name, source_url, source_fact_summary,
            surface_news, hidden_mechanism, second_order_impact, counter_scenario,
            non_obvious_score, summary, body_markdown, thesis_status, published_at,
            parent_briefing_id
          ) VALUES
            (
              'brf-followup-pub-01', 'dell-followup-check', 'published',
              '델 후속 점검, 메모리 가격 강세 지속', 'semiconductor_ai', 'contrarian', 'US_KR',
              'SEC', 'https://example.com/followup-1', '후속 팩트 요약',
              '표면 뉴스', '이면 구조', '2차 영향', '반대 시나리오',
              4, '1차 분석 이후 메모리 단가 흐름을 점검한다.',
              '## 후속 점검\n\n핵심 수치는 유지됐다.', 'playing_out', '2026-12-12T03:00:00Z',
              ?
            ),
            (
              'brf-followup-draft-02', 'dell-followup-draft', 'draft',
              '비공개 초안 후속 노트', 'semiconductor_ai', 'contrarian', 'US_KR',
              'SEC', 'https://example.com/followup-2', '초안',
              '표면', '이면', '영향', '반대',
              4, '초안 요약', '본문', 'watching', NULL,
              ?
            )
        `)
        .bind(parentBefore!.id, parentBefore!.id)
        .run();

      const parentAfter = await fetchPublishedBriefingBySlug(db, parentSlug);
      expect(parentAfter?.followupBriefings).toHaveLength(1);
      expect(parentAfter?.followupBriefings[0]?.slug).toBe('dell-followup-check');
      expect(parentAfter?.latestFollowupDate).toBe('2026-12-12');
      // Linked follow-up must not duplicate in same-sector relatedBriefings
      expect(parentAfter?.relatedBriefings.some((r) => r.slug === 'dell-followup-check')).toBe(
        false,
      );

      const child = await fetchPublishedBriefingBySlug(db, 'dell-followup-check');
      expect(child).not.toBeNull();
      expect(child?.parentBriefing?.slug).toBe(parentSlug);
      expect(child?.parentBriefing?.title).toBe(parentBefore!.title);
      expect(child?.relatedBriefings.some((r) => r.slug === parentSlug)).toBe(false);
    } finally {
      db.close();
    }
  });
});
