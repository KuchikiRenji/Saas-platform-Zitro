-- Populate subscription_plans.features with reasonable limits per tier.
-- Used by Pricing and Landing to show aiVideos, exportMinutes, voiceMinutes, aiImages.
-- Starter: entry-level limits (export in minutes).
-- Pro: higher limits (export in hours in UI).
-- Premium: highest limits.

-- Beginner / Starter: 50 AI videos, 40 export min, 30 voice min, 100 AI images
UPDATE subscription_plans
SET features = jsonb_build_object(
  'aiVideos', 50,
  'exportMinutes', 40,
  'voiceMinutes', 30,
  'aiImages', 100
)
WHERE is_active = true
  AND (name ILIKE '%beginner%' OR name ILIKE '%starter%' OR name ILIKE '%free%');

-- Pro: 150 AI videos, 120 export (hours in UI), 120 voice min, 300 AI images
UPDATE subscription_plans
SET features = jsonb_build_object(
  'aiVideos', 150,
  'exportMinutes', 120,
  'voiceMinutes', 120,
  'aiImages', 300
)
WHERE is_active = true
  AND (name ILIKE '%pro%' OR name = 'Pro');

-- Premium: 250 AI videos, 180 export (hours in UI), 180 voice min, 500 AI images
UPDATE subscription_plans
SET features = jsonb_build_object(
  'aiVideos', 250,
  'exportMinutes', 180,
  'voiceMinutes', 180,
  'aiImages', 500
)
WHERE is_active = true
  AND (name ILIKE '%premium%' OR name = 'Premium');

-- Verify
SELECT name, price_monthly, features
FROM subscription_plans
WHERE is_active = true
ORDER BY price_monthly;
