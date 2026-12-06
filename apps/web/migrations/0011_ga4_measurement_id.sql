-- 0011_ga4_measurement_id.sql
-- Adds configurable Google Analytics 4 measurement ID to site_texts (disabled when empty).

INSERT OR IGNORE INTO site_texts (key, tab_group, label, default_value, custom_value, value_type) VALUES
  ('seo.ga4_measurement_id', 'about_seo', 'Google Analytics 4 측정 ID', '', NULL, 'text');
