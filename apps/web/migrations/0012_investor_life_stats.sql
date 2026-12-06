-- 0012_investor_life_stats.sql
-- Anonymous pre-aggregated ending buckets by birth tier and daily hashed dedup guard for /investor-life.
-- Never stores user net worth, income, raw IP addresses, or any PII.

CREATE TABLE IF NOT EXISTS investor_life_ending_buckets (
  birth_tier TEXT NOT NULL,
  ending_id TEXT NOT NULL,
  submission_count INTEGER NOT NULL DEFAULT 0 CHECK (submission_count >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (birth_tier, ending_id)
);

CREATE INDEX IF NOT EXISTS idx_investor_life_ending_buckets_tier
  ON investor_life_ending_buckets(birth_tier);

CREATE TABLE IF NOT EXISTS investor_life_submission_dedup (
  dedup_key TEXT PRIMARY KEY,
  birth_tier TEXT NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1 CHECK (hit_count >= 1),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_investor_life_submission_dedup_created
  ON investor_life_submission_dedup(created_at);
