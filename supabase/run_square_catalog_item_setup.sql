-- Run in Supabase Dashboard → SQL Editor
-- Column was already added by migration 20260128000000.
--
-- OPTION A (easiest): From project root, run:
--   SQUARE_ACCESS_TOKEN=your_token node scripts/list-square-catalog-items.mjs
-- Then copy the printed SQL here and run it in Supabase.
--
-- OPTION B: Replace placeholders below with IDs from Square Dashboard → Items → open item → ID in URL.

UPDATE subscription_plans
SET square_catalog_item_id = 'REPLACE_WITH_BEGINNER_ITEM_ID'
WHERE name ILIKE '%beginner%' OR name ILIKE '%free%';

UPDATE subscription_plans
SET square_catalog_item_id = 'REPLACE_WITH_PRO_ITEM_ID'
WHERE name ILIKE '%pro%';

UPDATE subscription_plans
SET square_catalog_item_id = 'REPLACE_WITH_PREMIUM_ITEM_ID'
WHERE name ILIKE '%premium%';

-- Verify:
-- SELECT name, square_catalog_item_id FROM subscription_plans WHERE is_active = true;
