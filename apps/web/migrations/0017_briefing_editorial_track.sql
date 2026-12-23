-- ============================================================================
-- Migration 0017: Briefing editorial_track separation
-- Separates Round's editorial content into three explicit tracks without
-- changing any existing /briefings/<slug> URL or breaking SEO/AdSense indexing:
--   - 'perspective': 라운드의 시선 (top magazine essay slot on /research)
--   - 'industry':    산업·기업 추적 노트 (4-sector research archive on /research)
--   - 'tools_faq':   계산기 FAQ (absorbed into /tools & calculator pages)
-- ============================================================================

ALTER TABLE briefings
  ADD COLUMN editorial_track TEXT NOT NULL DEFAULT 'industry'
  CHECK (editorial_track IN ('perspective', 'industry', 'tools_faq'));

CREATE INDEX IF NOT EXISTS idx_briefings_status_track_published
  ON briefings(status, editorial_track, is_pinned DESC, published_at DESC);

UPDATE briefings
SET editorial_track = 'tools_faq'
WHERE sector_code = 'other';
