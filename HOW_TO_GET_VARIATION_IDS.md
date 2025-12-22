# How to Get Variation IDs from Square Dashboard

## The Problem

Your plans exist, but they don't have **variations** yet. Square requires variations for subscriptions to work.

## Solution: Get Variation IDs from Square Dashboard

### Step 1: Go to Square Dashboard
https://squareup.com/dashboard/subscriptions/plans

### Step 2: For Each Plan

Click on each of your 6 plans:

1. **Beginner Monthly** (Plan ID: GQ3AONOKUH2RC4FGTOIHV4PT)
2. **Beginner Annual** (Plan ID: EIFW2427U5R3U7UI2PURVXMP)
3. **Pro Monthly** (Plan ID: N4PHZPR5BA2JJ4UPDXHJOOK5)
4. **Pro Annual** (Plan ID: RT5CH73VASTTQALZCIIJUP5F)
5. **Premium Monthly** (Plan ID: BZIFCZ4DH7VKFYKMNUFLCKXY)
6. **Premium Annual** (Plan ID: 4AFX4VT3AHJ33C5IKR36GV5B)

### Step 3: Find the Variation ID

When you click on a plan, you should see:

- **Plan Name**
- **Plan ID** (this is what you have now - the long ID)
- **Variations** section (this is what you need!)

In the **Variations** section, you should see:
- Variation name (e.g., "Monthly", "Annual")
- **Variation ID** (this is what you need!)

**COPY THE VARIATION ID** for each plan.

### Step 4: If You Don't See Variations

If your plans don't have variations:

**Option A: Create Variations in Dashboard**
1. Click "Edit" on the plan
2. Look for "Add Variation" or "Create Variation"
3. Create a variation with:
   - Name: "Monthly" or "Annual" (match the billing)
   - Billing cadence: Monthly or Annual
   - Price: The amount (CA$34.99, etc.)
   - **Pricing Type: STATIC** (very important!)
4. Save and copy the Variation ID

**Option B: Variations Are Created Automatically**
Sometimes Square creates variations automatically when you create a plan. Check:
- The plan details page
- The "Variations" tab
- Or look for any ID that's different from the Plan ID

### Step 5: Update Database

Once you have all 6 Variation IDs, run this SQL in Supabase:

```sql
UPDATE subscription_plans 
SET 
  square_plan_id_monthly = 'YOUR_BEGINNER_MONTHLY_VARIATION_ID',
  square_plan_id_annual = 'YOUR_BEGINNER_ANNUAL_VARIATION_ID'
WHERE name ILIKE '%beginner%';

UPDATE subscription_plans 
SET 
  square_plan_id_monthly = 'YOUR_PRO_MONTHLY_VARIATION_ID',
  square_plan_id_annual = 'YOUR_PRO_ANNUAL_VARIATION_ID'
WHERE name ILIKE '%pro%';

UPDATE subscription_plans 
SET 
  square_plan_id_monthly = 'YOUR_PREMIUM_MONTHLY_VARIATION_ID',
  square_plan_id_annual = 'YOUR_PREMIUM_ANNUAL_VARIATION_ID'
WHERE name ILIKE '%premium%';
```

---

## How to Identify Variation IDs

**Plan ID** (what you have):
- Format: `BZIFCZ4DH7VKFYKMNUFLCKXY`
- Type: SUBSCRIPTION_PLAN
- ❌ Won't work for subscriptions

**Variation ID** (what you need):
- Format: Different from Plan ID (e.g., `ABC123DEF456...`)
- Type: SUBSCRIPTION_PLAN_VARIATION
- ✅ This is what works for subscriptions

---

## Quick Test

After updating with Variation IDs, test your subscription again. It should work! ✅

---

## Still Can't Find Variations?

If you absolutely cannot find or create variations in Square Dashboard:

**Switch to Stripe** - I can set it up for you in 30 minutes. Stripe doesn't have this complexity.

