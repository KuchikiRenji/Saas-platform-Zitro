# Square subscription – current status and what to do

## What the app expects (Supabase `subscription_plans`)

| Column | Purpose | Required for |
|--------|---------|--------------|
| `square_plan_id_monthly` | Square **variation** ID for monthly billing | All plans |
| `square_plan_id_annual` | Square **variation** ID for annual billing | Plans with annual option |
| `square_catalog_item_id` | Square **item variation** (catalog) ID for this tier | Only when the Square plan uses **RELATIVE** pricing (Orders API requires variation ID in line_items) |

Your Square plans (Beginner, Pro, Premium) were created with “Assign items” in the Dashboard, so the API treats them as **RELATIVE**. The “Get Started” flow therefore needs `square_catalog_item_id` set for each tier.

---

## What is currently set (check in Supabase)

**1. Run this in Supabase Dashboard → SQL Editor** to see what you have:

```sql
SELECT
  name,
  square_plan_id_monthly,
  square_plan_id_annual,
  square_catalog_item_id,
  CASE
    WHEN square_plan_id_monthly IS NULL THEN '❌ missing'
    WHEN square_catalog_item_id IS NULL THEN '⚠️ need catalog item ID (RELATIVE)'
    ELSE '✅'
  END AS status
FROM subscription_plans
WHERE is_active = true
ORDER BY price_monthly;
```

**2. Interpret the result**

- **`square_plan_id_monthly` / `square_plan_id_annual`**  
  Should be filled with the **variation IDs** from Square (from the script or debug function). If they’re empty, “Get Started” will fail with a missing-plan error.

- **`square_catalog_item_id`**  
  If your Square plan variation uses RELATIVE pricing (typical when created via Dashboard “Assign items”), this **must** be set. If it’s NULL, you’ll see:  
  *“Phases with RELATIVE pricing type must have phases on the subscription”* or the error about adding the plan’s Square catalog item ID.

---

## What you should do

### If `square_catalog_item_id` is NULL for any active plan

1. **Get the three item IDs from Square** (one command):

   ```bash
   SQUARE_ACCESS_TOKEN=your_token SQUARE_API_URL=https://connect.squareup.com node scripts/list-square-catalog-items.mjs
   ```

   (Sandbox: `SQUARE_API_URL=https://connect.squareupsandbox.com` and sandbox token.)

2. **Copy the SQL** the script prints (the `UPDATE subscription_plans SET square_catalog_item_id = '...'` lines).

3. **Run that SQL** in Supabase Dashboard → SQL Editor.

4. **Re-run the status query above** and confirm `square_catalog_item_id` is set and status shows ✅.

5. **Test:** Pricing page → “Get Started” for a plan → Square payment page should open without the RELATIVE/phases error.

### If variation IDs are missing

- Run `scripts/list-square-plan-variations.mjs` (with `SQUARE_ACCESS_TOKEN` and `SQUARE_API_URL`), then run the SQL it prints to set `square_plan_id_monthly` and `square_plan_id_annual`.  
- See **Step 4** in `docs/SQUARE_SETUP_FROM_SCRATCH.md`.

### Already done in this project

- Migration added `square_catalog_item_id` to `subscription_plans` (and was pushed).
- Edge function `square-create-subscription-checkout` is deployed and builds order templates when the variation has RELATIVE pricing (using `square_catalog_item_id`).

---

## One-page checklist

| Step | Action | Where |
|------|--------|--------|
| 1 | Run the **status query** above | Supabase → SQL Editor |
| 2 | If any row has `square_catalog_item_id` NULL | Run `list-square-catalog-items.mjs`, then run the printed SQL in Supabase |
| 3 | Test “Get Started” on Pricing | Your app |
