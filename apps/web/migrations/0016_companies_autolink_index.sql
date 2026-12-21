-- 0016_companies_autolink_index.sql
-- Add two narrow partial covering indexes for article auto-linking so fetchLinkableCompanies
-- reads only the ~66 curated KR/GLOBAL and Korean-named US stocks instead of full-scanning
-- all ~7,700 bulk US SEC EDGAR rows on every /briefings/[slug] or /columns/[slug] request.

CREATE INDEX IF NOT EXISTS idx_companies_autolink_non_us
  ON companies(entity_type, is_active, market, id, ticker, tv_symbol, name_ko, name_en, aliases_json)
  WHERE entity_type = 'listed_stock'
    AND is_active = 1
    AND market IN ('KR', 'GLOBAL')
    AND ticker IS NOT NULL
    AND tv_symbol IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_companies_autolink_us_ko
  ON companies(entity_type, is_active, market, id, ticker, tv_symbol, name_ko, name_en, aliases_json)
  WHERE entity_type = 'listed_stock'
    AND is_active = 1
    AND market = 'US'
    AND name_ko != name_en
    AND ticker IS NOT NULL
    AND tv_symbol IS NOT NULL;
