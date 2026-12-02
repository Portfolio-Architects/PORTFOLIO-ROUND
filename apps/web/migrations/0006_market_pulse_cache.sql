-- 0006_market_pulse_cache.sql
-- Stores latest fetched market pulse snapshot (S&P 500, KOSPI, USD/KRW, US 10Y)
-- so Cloudflare Pages SSR renders immediately without upstream blocking and safely
-- falls back if external quote APIs temporarily rate-limit or fail.

CREATE TABLE IF NOT EXISTS market_pulse_cache (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
