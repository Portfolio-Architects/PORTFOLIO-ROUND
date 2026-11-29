-- 0003_editorial_design_defaults.sql
-- Syncs restrained 8-sector editorial palette and Korean ad label default on existing D1 databases.

UPDATE sectors SET color_hex = '#2B5CE6' WHERE code = 'semiconductor_ai';
UPDATE sectors SET color_hex = '#C87D18' WHERE code = 'power_energy';
UPDATE sectors SET color_hex = '#1E8A7A' WHERE code = 'bio_health';
UPDATE sectors SET color_hex = '#475569' WHERE code = 'defense_shipbuilding';
UPDATE sectors SET color_hex = '#2A8C58' WHERE code = 'mobility_battery';
UPDATE sectors SET color_hex = '#C95248' WHERE code = 'consumer_platform';
UPDATE sectors SET color_hex = '#6B58B8' WHERE code = 'materials_industrial';
UPDATE sectors SET color_hex = '#8A94A6' WHERE code = 'other';

UPDATE site_texts
SET default_value = '광고'
WHERE key = 'ads.label' AND default_value = 'SPONSORED';
