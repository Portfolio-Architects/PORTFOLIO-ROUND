-- 0010_tool_ranking_stats.sql
-- Anonymous pre-aggregated strategy buckets and daily hashed dedup guard for /tools calculators.
-- Never stores user investment amounts, holdings, raw IP addresses, or any PII.

CREATE TABLE IF NOT EXISTS tool_strategy_buckets (
  tool_id TEXT NOT NULL,
  profile_band TEXT NOT NULL,
  strategy_code TEXT NOT NULL,
  efficiency_bucket INTEGER NOT NULL CHECK (efficiency_bucket BETWEEN 0 AND 100),
  submission_count INTEGER NOT NULL DEFAULT 0 CHECK (submission_count >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (tool_id, profile_band, strategy_code, efficiency_bucket)
);

CREATE INDEX IF NOT EXISTS idx_tool_strategy_buckets_tool_band
  ON tool_strategy_buckets(tool_id, profile_band);

CREATE TABLE IF NOT EXISTS tool_submission_dedup (
  dedup_key TEXT PRIMARY KEY,
  tool_id TEXT NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1 CHECK (hit_count >= 1),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_tool_submission_dedup_created
  ON tool_submission_dedup(created_at);

INSERT OR IGNORE INTO site_texts (key, tab_group, label, default_value, custom_value, value_type) VALUES
  ('nav.tab_tools', 'brand', '계산기 탭 이름', '계산기', NULL, 'text'),
  ('tools.title', 'tab_tools', '계산기 페이지 제목', '투자 계산기', NULL, 'text'),
  ('tools.description', 'tab_tools', '계산기 페이지 안내문', '해외주식 양도세와 절세계좌 실수령액을 직접 비교해 보세요.', NULL, 'textarea');
