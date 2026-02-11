-- For RELATIVE pricing: use this item variation in the order template when interval = annual (so invoice shows annual amount).
ALTER TABLE subscription_plans
ADD COLUMN IF NOT EXISTS square_catalog_item_id_annual TEXT;

COMMENT ON COLUMN subscription_plans.square_catalog_item_id_annual IS 'Square catalog item VARIATION ID for annual (e.g. Pro Annual). Used in order template when interval=annual so invoice shows annual price.';
