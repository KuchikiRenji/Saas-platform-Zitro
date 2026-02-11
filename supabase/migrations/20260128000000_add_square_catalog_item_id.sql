-- Optional: Square catalog object ID of the item for this plan (required for RELATIVE pricing order template)
ALTER TABLE subscription_plans
ADD COLUMN IF NOT EXISTS square_catalog_item_id TEXT;

COMMENT ON COLUMN subscription_plans.square_catalog_item_id IS 'Square catalog object ID of the plan item (e.g. Beginner). Required when plan variation uses RELATIVE pricing so we can create an order template.';
