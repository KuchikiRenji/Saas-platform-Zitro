# Invoice shows monthly amount when Annual is selected

When you select **Annual** and click **Get Started**, the Square invoice should show the **annual** amount (e.g. CA$299.88 for Pro). If it shows the **monthly** amount (e.g. CA$49.99), the cause was in the **Supabase ↔ Square** logic (now fixed) and/or Square plan setup.

---

## Code fix (Supabase edge function)

For plans with **RELATIVE** pricing, the edge function creates an **order template** (draft order) and sends it as `phases` to Square. The invoice amount comes from that order template’s **line item**.

- **Bug:** The order template always used `square_catalog_item_id` (the **monthly** item, e.g. Pro $49.99) for both monthly and annual, so the invoice showed the monthly amount even when Annual was selected.
- **Fix:** The function now uses `square_catalog_item_id_annual` when `interval === 'annual'` for building the order template. So you must set **annual** item variation IDs in the DB (see below).

---

## What to do in the database

1. Migration **20260128100000** adds the column `square_catalog_item_id_annual` (already applied if you ran `supabase db push`).
2. Run the **annual** SQL from `node scripts/list-square-catalog-items.mjs` (see “SQL: square_catalog_item_id_annual”). Example:

```sql
UPDATE subscription_plans SET square_catalog_item_id_annual = 'RWRFZJKJAZ3K2FMQYMSNG2QK' WHERE name ILIKE '%beginner%' OR name ILIKE '%free%';
UPDATE subscription_plans SET square_catalog_item_id_annual = '3MU4VOMMWE7O6DB6PT7BHDND' WHERE name ILIKE '%pro%';
UPDATE subscription_plans SET square_catalog_item_id_annual = 'GTG4OIPUL7JUIIMZVA6AX6PS' WHERE name ILIKE '%premium%';
```

3. Redeploy the edge function: `supabase functions deploy square-create-subscription-checkout`.

---

## What to do in Square (if still wrong)

For each **annual** plan (Beginner Annual, Pro Annual, Premium Annual):

1. In **Square Dashboard** go to **Subscriptions** (or **Plans**).
2. Open the **annual** plan (e.g. **Pro Annual**).
3. In the **Items** section, check which item is assigned:
   - **Wrong:** "Pro" ($49.99/ea) → invoice will show monthly amount.
   - **Correct:** "Pro Annual" ($299.88/ea or your annual price) → invoice will show annual amount.
4. If the wrong item is assigned:
   - Click **Assign items**.
   - **Remove** the monthly item (e.g. "Pro").
   - **Select** the annual item (e.g. "Pro Annual" at the annual price).
   - Save the plan.

Repeat for:

| Plan (in Square) | Assigned item must be   | Price (example) |
|------------------|-------------------------|------------------|
| Beginner Annual  | Beginner Annual         | e.g. $149.94/ea  |
| Pro Annual       | Pro Annual              | e.g. $299.88/ea  |
| Premium Annual   | Premium Annual          | e.g. $539.88/ea  |

If you don’t have separate **items** for annual (e.g. "Pro Annual" at $299.88), create them under **Items** with the annual price, then assign those items to the annual plans.

---

## Quick check

- **Subscriptions** → open **Pro Annual** → **Items** should show **1 item: Pro Annual** (or similar), not **Pro**.
- After fixing, run **Get Started** with **Annual** again; the invoice should show the annual amount.
