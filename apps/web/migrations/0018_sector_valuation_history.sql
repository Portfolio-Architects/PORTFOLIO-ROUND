-- Migration 0018: Daily sector ETF valuation history (TTM & Forward P/E)
CREATE TABLE IF NOT EXISTS sector_valuation_history (
  as_of_date TEXT NOT NULL,
  ticker TEXT NOT NULL,
  trailing_pe REAL,
  forward_pe REAL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (as_of_date, ticker)
);

CREATE INDEX IF NOT EXISTS idx_sector_val_history_date
  ON sector_valuation_history(as_of_date DESC);
