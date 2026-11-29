-- 0001_initial.sql
-- Second-Order Stock Radar (Cloudflare D1 / SQLite)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS sectors (
  code TEXT PRIMARY KEY,
  default_label TEXT NOT NULL,
  custom_label TEXT,
  color_hex TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('listed_stock', 'contextual_entity')),
  market TEXT NOT NULL CHECK (market IN ('US', 'KR', 'GLOBAL')),
  ticker TEXT,
  tv_symbol TEXT,
  name_ko TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  aliases_json TEXT NOT NULL DEFAULT '[]',
  sector_code TEXT NOT NULL DEFAULT 'other' REFERENCES sectors(code),
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (
    (entity_type = 'listed_stock' AND market IN ('US', 'KR') AND ticker IS NOT NULL AND tv_symbol IS NOT NULL)
    OR
    (entity_type = 'contextual_entity' AND market = 'GLOBAL' AND ticker IS NULL AND tv_symbol IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_market_ticker
  ON companies(market, ticker)
  WHERE ticker IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_companies_entity_type ON companies(entity_type);
CREATE INDEX IF NOT EXISTS idx_companies_sector_code ON companies(sector_code);

-- Copyright guard: raw_items NEVER stores full article body text.
-- Transient article body extraction exists strictly in process memory during Stage 2/3.
CREATE TABLE IF NOT EXISTS raw_items (
  id TEXT PRIMARY KEY,
  url_hash TEXT NOT NULL UNIQUE,
  source_type TEXT NOT NULL,
  source_name TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  snippet TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL,
  filter_status TEXT NOT NULL DEFAULT 'collected' CHECK (filter_status IN ('collected', 'filtered_out', 'passed', 'drafted')),
  trigger_pattern TEXT NOT NULL DEFAULT 'none',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_raw_items_published ON raw_items(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_raw_items_filter_status ON raw_items(filter_status);

CREATE TABLE IF NOT EXISTS briefings (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  title TEXT NOT NULL,
  sector_code TEXT NOT NULL REFERENCES sectors(code),
  signal_type TEXT NOT NULL CHECK (signal_type IN ('contrarian', 'bottleneck', 'capex_order', 'regulation_policy')),
  market_scope TEXT NOT NULL CHECK (market_scope IN ('US', 'KR', 'US_KR')),
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_published_at TEXT NOT NULL DEFAULT '',
  source_fact_summary TEXT NOT NULL,
  surface_news TEXT NOT NULL,
  hidden_mechanism TEXT NOT NULL,
  second_order_impact TEXT NOT NULL,
  counter_scenario TEXT NOT NULL,
  non_obvious_score INTEGER NOT NULL CHECK (non_obvious_score BETWEEN 1 AND 5),
  editor_note TEXT NOT NULL DEFAULT '',
  is_pinned INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT 'ai' CHECK (created_by IN ('ai', 'editor')),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_briefings_status_pub ON briefings(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_briefings_sector ON briefings(sector_code, status);
CREATE INDEX IF NOT EXISTS idx_briefings_market ON briefings(market_scope, status);

CREATE TABLE IF NOT EXISTS issue_nodes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  sector_code TEXT NOT NULL REFERENCES sectors(code),
  summary TEXT NOT NULL DEFAULT '',
  is_manual INTEGER NOT NULL DEFAULT 0,
  hidden_by_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_issue_nodes_sector ON issue_nodes(sector_code, hidden_by_admin);

CREATE TABLE IF NOT EXISTS issue_company_edges (
  id TEXT PRIMARY KEY,
  issue_id TEXT NOT NULL REFERENCES issue_nodes(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  briefing_id TEXT REFERENCES briefings(id) ON DELETE SET NULL,
  impact_direction TEXT NOT NULL CHECK (impact_direction IN ('benefit', 'pressure', 'watch')),
  rationale TEXT NOT NULL,
  is_manual INTEGER NOT NULL DEFAULT 0,
  manual_override INTEGER NOT NULL DEFAULT 0,
  hidden_by_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_edges_issue ON issue_company_edges(issue_id);
CREATE INDEX IF NOT EXISTS idx_edges_company ON issue_company_edges(company_id);
CREATE INDEX IF NOT EXISTS idx_edges_briefing ON issue_company_edges(briefing_id);

CREATE TABLE IF NOT EXISTS columns (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body_markdown TEXT NOT NULL,
  cover_image_url TEXT NOT NULL DEFAULT '',
  sector_code TEXT NOT NULL REFERENCES sectors(code),
  is_pinned INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_columns_status_pub ON columns(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_columns_sector ON columns(sector_code, status);

CREATE TABLE IF NOT EXISTS column_companies (
  column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  PRIMARY KEY (column_id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_column_companies_company ON column_companies(company_id);

CREATE TABLE IF NOT EXISTS site_texts (
  key TEXT PRIMARY KEY,
  tab_group TEXT NOT NULL,
  label TEXT NOT NULL,
  default_value TEXT NOT NULL,
  custom_value TEXT,
  value_type TEXT NOT NULL CHECK (value_type IN ('text', 'textarea', 'boolean', 'html_slot')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL UNIQUE,
  public_url TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
