-- 0014_investor_life_open_stats.sql
-- Anonymous pre-aggregated open-ending lifespan, wealth-band, and life-axis stats for /investor-life v4.0.
-- Preserves 0012/0013 tables additively and never stores KRW amounts, income, raw IPs, or any PII.

CREATE TABLE IF NOT EXISTS investor_life_open_summary (
  birth_tier TEXT PRIMARY KEY,
  total_runs INTEGER NOT NULL DEFAULT 0 CHECK (total_runs >= 0),
  lifespan_age_sum INTEGER NOT NULL DEFAULT 0 CHECK (lifespan_age_sum >= 0),
  retired_60_count INTEGER NOT NULL DEFAULT 0 CHECK (retired_60_count >= 0),
  cyber_longevity_count INTEGER NOT NULL DEFAULT 0 CHECK (cyber_longevity_count >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS investor_life_open_buckets (
  birth_tier TEXT NOT NULL,
  dimension TEXT NOT NULL CHECK (dimension IN ('wealth_band', 'life_axis')),
  bucket_key TEXT NOT NULL,
  run_count INTEGER NOT NULL DEFAULT 0 CHECK (run_count >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (birth_tier, dimension, bucket_key)
);

CREATE INDEX IF NOT EXISTS idx_investor_life_open_buckets_tier
  ON investor_life_open_buckets(birth_tier, dimension);
