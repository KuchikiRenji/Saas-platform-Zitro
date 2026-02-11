# Why the invoice can show monthly price when Annual is selected

When you select **Annual** on the Pricing page and click **Get Started**, the Square invoice should show the **annual** amount (e.g. CA$299.88 for Pro). If it shows the **monthly** amount (e.g. CA$24.99), the cause is in one of three places below.

---

## End-to-end flow

1. **Frontend (Pricing.tsx)**  
   - User toggles to **Annual** → `isAnnual === true`.  
   - User clicks **Get Started** → `proceedWithSubscription(planId)` runs with current `isAnnual`.  
   - Request body: `{ plan_id, interval: isAnnual ? 'annual' : 'monthly' }` → so `interval: 'annual'` when Annual is selected.

2. **Edge function (square-create-subscription-checkout)**  
   - Reads `interval` from the request body.  
   - Chooses variation ID:  
     - `interval === 'annual'` → `plan.square_plan_id_annual`  
     - else → `plan.square_plan_id_monthly`  
   - Creates the Square subscription with that **variation ID** (and order template if RELATIVE).

3. **Square**  
   - Creates the subscription and first invoice from the **plan variation** you sent.  
   - The **amount and cadence** on the invoice come from how that variation is defined in the Square catalog (Dashboard or API), not from your app.

So: **correct interval** → **correct variation ID** → **correct invoice** only if the variation in Square is configured as annual.

---

## 1. Frontend: wrong interval sent

**Check:** In the browser console, when you click Get Started with **Annual** selected, you should see:

```text
📤 Sending checkout request: { plan_id: '...', interval: 'annual', isAnnual: true }
```

If you see `interval: 'monthly'` or `isAnnual: false` while the toggle is on Annual, the UI state and the request are out of sync (e.g. stale closure or wrong dependency array). The code uses `isAnnual` in the `proceedWithSubscription` dependency array so the callback should have the latest toggle state.

---

## 2. Database: annual and monthly use the same variation

**Check:** In Supabase, run:

```sql
SELECT name,
       square_plan_id_monthly,
       square_plan_id_annual,
       (square_plan_id_monthly = square_plan_id_annual) AS same_id
FROM subscription_plans
WHERE is_active = true;
```

If `same_id` is true for a plan, then for that plan both “Monthly” and “Annual” send the **same** Square variation ID. Square will then create the same subscription (e.g. monthly) and the invoice will show the monthly price.

**Fix:** Re-fetch variation IDs and set the correct annual ID:

1. Run `node scripts/list-square-plan-variations.mjs` (with `SQUARE_ACCESS_TOKEN` and `SQUARE_API_URL`).
2. In the printed table, find the row for **"Pro Annual"** (or the plan with Annual frequency and your discount). Copy its **variation_id**.
3. In Supabase: `UPDATE subscription_plans SET square_plan_id_annual = 'THAT_VARIATION_ID' WHERE name ILIKE '%pro%';`
4. Repeat for Beginner/Premium if needed, then test Get Started with Annual selected.

---

## 3. Square: annual variation configured as monthly

**Check:** In Square Dashboard → **Subscriptions** → open the plan → check the **Annual** frequency option (or the variation you use for annual):

- **Cadence** should be “every 12 months” (or “yearly”), not “every 1 month”.
- **Price** should be the **annual** amount (e.g. CA$299.88), not the monthly (e.g. CA$24.99).

If the “annual” variation is set to monthly cadence or monthly price, the first invoice will show that monthly amount even though your app sent the annual variation ID.

**Fix:** Edit the plan in Square so the annual frequency has the correct cadence and total annual price (or per-period price if you use one charge per year).

---

## Summary

| If you see… | Then check… |
|-------------|-------------|
| Console: `interval: 'monthly'` with Annual selected | Frontend: toggle state / `isAnnual` and request body. |
| DB: `square_plan_id_annual` = `square_plan_id_monthly` | Database: set `square_plan_id_annual` to the real annual variation ID. |
| Console: `interval: 'annual'` and DB has different IDs | Square: annual variation’s cadence and price (must be annual, not monthly). |

Edge function logs (Supabase → Edge Functions → square-create-subscription-checkout → Logs) show the received `interval` and which variation ID was used, so you can confirm the backend is sending the annual ID when you chose Annual.
