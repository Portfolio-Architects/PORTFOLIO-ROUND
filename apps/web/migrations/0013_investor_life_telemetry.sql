-- 0013_investor_life_telemetry.sql
-- Anonymous 1-time batch behavioral telemetry for /investor-life self-improvement loop.
-- Stores ONLY pre-aggregated event choice counts, 5-year age-bucket funnel counts,
-- ending 1-click reaction counts, and short-lived salted SHA-256 dedup keys (7-day TTL).
-- Never stores KRW amounts, net worth, income, raw IP addresses, or any PII.

CREATE TABLE IF NOT EXISTS investor_life_choice_telemetry (
  event_id TEXT NOT NULL,
  choice_id TEXT NOT NULL,
  pick_count INTEGER NOT NULL DEFAULT 0 CHECK (pick_count >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (event_id, choice_id)
);

CREATE TABLE IF NOT EXISTS investor_life_funnel_telemetry (
  age_bucket TEXT NOT NULL,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('completed', 'abandoned')),
  run_count INTEGER NOT NULL DEFAULT 0 CHECK (run_count >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (age_bucket, outcome_type)
);

CREATE TABLE IF NOT EXISTS investor_life_reaction_telemetry (
  ending_id TEXT NOT NULL,
  reaction_code TEXT NOT NULL CHECK (reaction_code IN ('fun', 'moved', 'predictable')),
  vote_count INTEGER NOT NULL DEFAULT 0 CHECK (vote_count >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (ending_id, reaction_code)
);

CREATE TABLE IF NOT EXISTS investor_life_telemetry_dedup (
  dedup_key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1 CHECK (hit_count >= 1),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_investor_life_telemetry_dedup_created
  ON investor_life_telemetry_dedup(created_at);
