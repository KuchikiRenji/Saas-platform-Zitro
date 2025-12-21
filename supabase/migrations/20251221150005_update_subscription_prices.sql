-- Update subscription plan prices to match new pricing structure
-- Prices are stored in cents (INTEGER)
-- Beginner Plan: $24.99 = 2499 cents
-- Pro Plan: $49.99 = 4999 cents
-- Premium Plan: $89.99 = 8999 cents

-- Update Free/Beginner plan to $24.99 (2499 cents)
UPDATE subscription_plans 
SET price_monthly = 2499 
WHERE (name = 'Free' OR name ILIKE '%beginner%')
AND is_active = true;

-- Update Pro plan to $49.99 (4999 cents)
UPDATE subscription_plans 
SET price_monthly = 4999 
WHERE name = 'Pro' 
AND is_active = true;

-- Update Premium plan to $89.99 (8999 cents)
UPDATE subscription_plans 
SET price_monthly = 8999 
WHERE name = 'Premium' 
AND is_active = true;

