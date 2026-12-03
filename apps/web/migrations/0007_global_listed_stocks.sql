-- 0007_global_listed_stocks.sql
-- Expand companies CHECK constraint to support verified 3rd-country listed stocks
-- (market = 'GLOBAL' with non-null ticker & tv_symbol, e.g. TSE:6981 Murata Manufacturing),
-- while reserving contextual_entity strictly for genuinely unlisted entities.
-- Explicitly snapshots & restores child join tables so ON DELETE CASCADE during DROP TABLE
-- never drops rows in Cloudflare D1 or local SQLite.

PRAGMA defer_foreign_keys = ON;

-- 1. Snapshot and clear child join tables referencing companies(id)
CREATE TABLE _bak_briefing_companies AS SELECT * FROM briefing_companies;
CREATE TABLE _bak_issue_company_edges AS SELECT * FROM issue_company_edges;
CREATE TABLE _bak_column_companies AS SELECT * FROM column_companies;

DELETE FROM briefing_companies;
DELETE FROM issue_company_edges;
DELETE FROM column_companies;

-- 2. Rebuild companies table with expanded listed_stock CHECK constraint (US, KR, GLOBAL)
CREATE TABLE companies_new (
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
    (entity_type = 'listed_stock' AND market IN ('US', 'KR', 'GLOBAL') AND ticker IS NOT NULL AND tv_symbol IS NOT NULL)
    OR
    (entity_type = 'contextual_entity' AND market = 'GLOBAL' AND ticker IS NULL AND tv_symbol IS NULL)
  )
);

INSERT INTO companies_new (
  id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active, updated_at
)
SELECT
  id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active, updated_at
FROM companies;

DROP TABLE companies;
ALTER TABLE companies_new RENAME TO companies;

-- 3. Recreate indexes (plus unique tv_symbol index for global exchange symbols)
CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_market_ticker
  ON companies(market, ticker)
  WHERE ticker IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_tv_symbol
  ON companies(tv_symbol)
  WHERE tv_symbol IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_companies_entity_type ON companies(entity_type);
CREATE INDEX IF NOT EXISTS idx_companies_sector_code ON companies(sector_code);

-- 4. Restore child join rows and remove temporary snapshots
INSERT INTO briefing_companies SELECT * FROM _bak_briefing_companies;
INSERT INTO issue_company_edges SELECT * FROM _bak_issue_company_edges;
INSERT INTO column_companies SELECT * FROM _bak_column_companies;

DROP TABLE _bak_briefing_companies;
DROP TABLE _bak_issue_company_edges;
DROP TABLE _bak_column_companies;

-- 5. Promote verified 3rd-country listed companies to listed_stock (preserving IDs & FKs)
UPDATE companies
SET entity_type = 'listed_stock',
    market = 'GLOBAL',
    ticker = '6981',
    tv_symbol = 'TSE:6981',
    aliases_json = '["무라타","무라타제작소","Murata"]',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE id = 'ctx-murata';

UPDATE companies
SET entity_type = 'listed_stock',
    market = 'GLOBAL',
    ticker = '8035',
    tv_symbol = 'TSE:8035',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE id = 'ctx-tel';

UPDATE companies
SET entity_type = 'listed_stock',
    market = 'GLOBAL',
    ticker = '300750',
    tv_symbol = 'SZSE:300750',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE id = 'ctx-catl';

UPDATE companies
SET entity_type = 'listed_stock',
    market = 'GLOBAL',
    ticker = '1211',
    tv_symbol = 'HKEX:1211',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE id = 'ctx-byd';

UPDATE companies
SET entity_type = 'listed_stock',
    market = 'GLOBAL',
    ticker = 'AIR',
    tv_symbol = 'EURONEXT:AIR',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE id = 'ctx-airbus';

UPDATE companies
SET entity_type = 'listed_stock',
    market = 'GLOBAL',
    ticker = '2222',
    tv_symbol = 'TADAWUL:2222',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE id = 'ctx-aramco';

-- 6. Ensure baseline global listed stocks and genuine unlisted contextual entities exist on fresh DBs
INSERT OR IGNORE INTO companies (
  id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code
) VALUES
  ('ctx-murata', 'listed_stock', 'GLOBAL', '6981', 'TSE:6981', '무라타 제작소', 'Murata Manufacturing', '["무라타","무라타제작소","Murata"]', 'materials_industrial'),
  ('global-twse-2327', 'listed_stock', 'GLOBAL', '2327', 'TWSE:2327', '야게오', 'Yageo Corporation', '["야게오","Yageo"]', 'materials_industrial'),
  ('ctx-anthropic', 'contextual_entity', 'GLOBAL', NULL, NULL, 'Anthropic', 'Anthropic', '["앤스로픽","앤트로픽","Claude"]', 'semiconductor_ai'),
  ('ctx-huawei', 'contextual_entity', 'GLOBAL', NULL, NULL, '화웨이', 'Huawei', '["Huawei Technologies","하이실리콘"]', 'semiconductor_ai');
