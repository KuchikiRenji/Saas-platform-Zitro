# Square Setup From Scratch (This Project)

This guide walks you through connecting Square to this app from zero: account, plans, credentials, database, and webhooks. The app expects **subscription plans in CAD** at **CA$24.99**, **CA$49.99**, and **CA$89.99** (monthly) with optional annual plans.

---

## Overview

| Step | Where | What |
|------|--------|------|
| 1 | Square Developer / Dashboard | Account, app, get credentials and Location ID |
| 2 | Square Dashboard | Create 6 subscription plans (monthly + annual), **enable at your location** |
| 3 | Supabase | Set Edge Function secrets (token, location, API URL, webhook signing key) |
| 4 | Supabase (SQL) | Map plan variation IDs to your `subscription_plans` table |
| 5 | Square Developer | Configure webhook URL for subscription/payment events |
| 6 | App | Test “Get Started” and payment flow |

---

## 1. Square account and credentials

### 1.1 Choose environment

- **Production (live payments):** https://squareup.com/dashboard and https://developer.squareup.com (production app).
- **Sandbox (testing):** https://developer.squareup.com → your app → **Open Sandbox** (sandbox dashboard). Use sandbox credentials and sandbox location.

Use one environment consistently for token, location, and API URL below.

### 1.2 Create or open a Square application

1. Go to **https://developer.squareup.com** and sign in.
2. **Applications** → **Create application** (or open an existing one).
3. Note the **Application ID** (optional; used for OAuth). For server-side API you mainly need **Access Token**.

### 1.3 Get Access Token and Location ID

**Production:**

1. In Developer Dashboard: **Credentials** (or **Production** tab).
2. **Access Token** → **Show** → copy and store securely (e.g. `SQUARE_ACCESS_TOKEN`).
3. **Locations**: either use the default location or create one. Copy the **Location ID** (e.g. `LAJGH28109AYA`). This is `SQUARE_LOCATION_ID`.

**Sandbox:**

1. In the app, open **Sandbox** (or **Test** credentials).
2. Copy **Sandbox Access Token** → `SQUARE_ACCESS_TOKEN`.
3. Open **Sandbox** dashboard (link from Developer Dashboard) → **Locations** → copy the sandbox **Location ID** → `SQUARE_LOCATION_ID`.

### 1.4 API base URL (no path)

- **Production:** `https://connect.squareup.com`
- **Sandbox:** `https://connect.squareupsandbox.com`

Store as `SQUARE_API_URL` (this project uses it as the base; it appends paths like `/v2/subscriptions` itself).

---

## 2. Create subscription plans in Square

Plans must exist in Square, use **static/fixed pricing** in **CAD**, and be **enabled at the location** you use in the app (`SQUARE_LOCATION_ID`). The app expects three tiers: Beginner, Pro, Premium; each can have monthly and annual.

### 2.1 Open Subscriptions in Dashboard

1. Go to **Square Dashboard** (production or sandbox, matching step 1).
2. Navigate to **Subscriptions** (or **More** → **Subscriptions** / **Subscription plans**).
3. Open **Plans** (or **Manage plans**).

### 2.2 Create 6 plans (match your app’s pricing)

**Critical:** Use **fixed/static pricing** for each plan (a set amount like CA$24.99), not "Varies by item" (RELATIVE). If the plan uses RELATIVE pricing, the API returns "Phases with RELATIVE pricing type must have phases on the subscription" and checkout fails. When adding a frequency option, set a **fixed price** for that option.

Create the following. For each plan, after saving, **copy the Variation ID** (from the debug function or API; the plan edit URL shows the plan ID, not the variation ID). You will need these 6 IDs for the database in Step 4.

| Plan name (in Square) | Billing | Amount (CAD) | Use in app |
|----------------------|----------|--------------|------------|
| Beginner Monthly     | Every month | **CA$24.99**  | Beginner – monthly |
| Beginner Annual      | Every year  | **CA$299.88** (e.g. 50% off 24.99×12) | Beginner – annual |
| Pro Monthly          | Every month | **CA$49.99**  | Pro – monthly |
| Pro Annual           | Every year  | **CA$599.88** | Pro – annual |
| Premium Monthly      | Every month | **CA$89.99**  | Premium – monthly |
| Premium Annual       | Every year  | **CA$1079.88** | Premium – annual |

- **Pricing type:** Choose **Fixed** / **Static** (not “Varies by item” if that would make the plan not enabled or not usable for API subscriptions at your location).
- **Currency:** **CAD**.
- **Location:** Ensure the plan is **available / enabled at the location** whose ID you use as `SQUARE_LOCATION_ID`. If Square shows “Enable at location” or “Available at”, add that location and enable it.

### 2.3 Get the 6 variation IDs

The Dashboard plan URL shows the **plan** ID, not the **variation** ID. The API needs variation IDs. Two ways to get them:

**Option A – Script (recommended)**  
From the project root, with your **Square Access Token** (from Developer Dashboard → Credentials; use Production or Sandbox to match your app):

```bash
SQUARE_ACCESS_TOKEN="EAAA_your_real_access_token" \
SQUARE_API_URL="https://connect.squareup.com" \
node scripts/list-square-plan-variations.mjs
```

(Sandbox: use `SQUARE_API_URL="https://connect.squareupsandbox.com"` and your Sandbox access token.)  
The script prints the 6 **variation_id** values and ready-to-run SQL for Supabase.

**Option B – Debug Edge Function**  
Deploy and invoke `debug-square-subscription` (see Step 4 in this doc). In the response, use `tests.list_plan_variations.variation_ids_for_db`; each entry’s **variation_id** is what you put in the database.

List them like:

- Beginner Monthly: `XXXXXXXX`
- Beginner Annual: `XXXXXXXX`
- Pro Monthly: `XXXXXXXX`
- Pro Annual: `XXXXXXXX`
- Premium Monthly: `XXXXXXXX`
- Premium Annual: `XXXXXXXX`

You will paste these into the SQL in Step 4.

---

## 3. Supabase: Edge Function secrets

The project’s Square edge functions read these environment variables. Set them in **Supabase** so the functions see them.

1. **Supabase Dashboard** → your project → **Edge Functions** (or **Project Settings** → **Edge Functions**).
2. **Secrets** (or **Environment variables** for Edge Functions).
3. Add (replace with your real values):

| Secret name | Value | Example |
|-------------|--------|---------|
| `SQUARE_ACCESS_TOKEN` | Access token from Step 1.3 | `EAAA...` |
| `SQUARE_LOCATION_ID` | Location ID from Step 1.3 | `LAJGH28109AYA` |
| `SQUARE_API_URL` | Base URL from Step 1.4 (no path) | `https://connect.squareup.com` or `https://connect.squareupsandbox.com` |
| `SQUARE_SIGNATURE_KEY` | Webhook signing key (Step 5) | From Square Developer → Webhooks |

Also ensure `SITE_URL` (and any email/send-email config) is set if you use the subscription checkout email.

Redeploy or restart the Edge Functions after changing secrets so they pick up the new values.

---

## 4. Database: link Square plans to your app

The app loads plans from Supabase table `subscription_plans` and uses columns `square_plan_id_monthly` and `square_plan_id_annual` to call Square. You must store the 6 variation IDs from Step 2 there.

1. **Supabase Dashboard** → **SQL Editor**.
2. Run the following, **replacing every placeholder** with the real variation IDs from Step 2:

```sql
-- Beginner: monthly + annual
UPDATE subscription_plans
SET
  square_plan_id_monthly = 'YOUR_BEGINNER_MONTHLY_VARIATION_ID',
  square_plan_id_annual  = 'YOUR_BEGINNER_ANNUAL_VARIATION_ID',
  price_annual          = 29988   -- CA$299.88 in cents (optional, for display)
WHERE name ILIKE '%beginner%' OR name ILIKE '%free%';

-- Pro: monthly + annual
UPDATE subscription_plans
SET
  square_plan_id_monthly = 'YOUR_PRO_MONTHLY_VARIATION_ID',
  square_plan_id_annual  = 'YOUR_PRO_ANNUAL_VARIATION_ID',
  price_annual          = 59988   -- CA$599.88
WHERE name ILIKE '%pro%';

-- Premium: monthly + annual
UPDATE subscription_plans
SET
  square_plan_id_monthly = 'YOUR_PREMIUM_MONTHLY_VARIATION_ID',
  square_plan_id_annual  = 'YOUR_PREMIUM_ANNUAL_VARIATION_ID',
  price_annual          = 107988  -- CA$1079.88
WHERE name ILIKE '%premium%';
```

3. **Optional – RELATIVE pricing:** If your Square plans were created with "Varies by item" (RELATIVE), the app builds order templates and needs the **item variation** ID (not the item ID). Run `node scripts/list-square-catalog-items.mjs` with `SQUARE_ACCESS_TOKEN` and `SQUARE_API_URL`; it prints SQL that sets `square_catalog_item_id` to the correct **variation** ID for each tier. Run that SQL in Supabase. (The Orders API requires a CatalogItemVariation ID in line items.)

4. Verify:

```sql
SELECT name, price_monthly, price_annual,
       square_plan_id_monthly, square_plan_id_annual, square_catalog_item_id
FROM subscription_plans
WHERE is_active = true
ORDER BY price_monthly;
```

You should see one row per tier (Beginner, Pro, Premium) with non-null `square_plan_id_monthly` and `square_plan_id_annual`.

---

## 5. Webhook (subscription and payment events)

So the app stays in sync when a user pays or a subscription changes, Square must send events to your Supabase Edge Function.

### 5.1 Webhook URL

Your handler in this project is the **square-webhook** Edge Function. The URL format is:

```text
https://<SUPABASE_PROJECT_REF>.supabase.co/functions/v1/square-webhook
```

Replace `<SUPABASE_PROJECT_REF>` with your project reference (from Supabase Dashboard → Project Settings → General).

### 5.2 Subscribe in Square

1. **Developer Square** → your application → **Webhooks** (or **Sandbox** → **Webhooks** for sandbox).
2. **Add subscription** (or **Create webhook**).
3. **Notification URL:** paste the URL above.
4. **Events:** subscribe to at least:
   - `subscription.created`
   - `subscription.updated`
   - `subscription.deleted`
   - `payment.updated` (for one-time payments / credit packs if you use them)
   - Optionally `invoice.payment_made` if you add handling for it later.
5. Save. Square will show a **Signing key** (or “Signature key”). Copy it.
6. In **Supabase** → Edge Function secrets, set **`SQUARE_SIGNATURE_KEY`** to that value (Step 3). Redeploy the `square-webhook` function.

---

## 6. Test the flow

1. **App** → Pricing page, logged in as a test user.
2. Click **Get Started** on **Beginner** (or Pro / Premium).
3. Expected:
   - Edge function runs without “plan not enabled” error.
   - A new tab (or same tab, depending on your front-end) opens the **Square** payment/invoice page with the correct amount (e.g. CA$24.99 for Beginner monthly).
4. Complete a test payment in Square (use sandbox test card if sandbox).
5. In **Supabase** → **Table Editor** → `user_subscriptions`: row for that user should have `status` updated (e.g. to `active`) after Square sends `subscription.updated`.

If you see **“Plan '…' is not enabled”** again, the plan variation ID in the error is the one that’s still not enabled for your **location** in the same Square environment (production vs sandbox) you’re calling from.

---

## Quick checklist

- [ ] Square: access token and location ID (production or sandbox).
- [ ] Square: 6 subscription plans created in **CAD**, **fixed pricing**, **enabled at that location**; 6 variation IDs copied.
- [ ] Supabase: `SQUARE_ACCESS_TOKEN`, `SQUARE_LOCATION_ID`, `SQUARE_API_URL`, `SQUARE_SIGNATURE_KEY` set for Edge Functions.
- [ ] Supabase: `subscription_plans` updated with the 6 variation IDs (Step 4 SQL).
- [ ] Square: webhook subscription pointing to `.../functions/v1/square-webhook` with subscription + payment events; signing key in `SQUARE_SIGNATURE_KEY`.
- [ ] Test: “Get Started” opens Square invoice and payment works; `user_subscriptions` updates after payment.

---

## References

- Square Subscriptions API: https://developer.squareup.com/docs/subscriptions-api
- Square Webhooks: https://developer.squareup.com/docs/webhooks
- This project’s edge functions: `supabase/functions/square-create-subscription-checkout`, `supabase/functions/square-webhook`, `supabase/functions/square-create-payment`.
