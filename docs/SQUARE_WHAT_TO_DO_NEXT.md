# What to do next – Square subscription checkout (detailed)

You’re seeing **“Item variation with catalog object ID … not found”** because the database currently stores **Square Item IDs**, but the Orders API needs **Item Variation IDs** when creating the order template for RELATIVE pricing. Follow these steps in order.

---

## 1. Why this is needed

- **Square catalog:** Each product (e.g. “Beginner”) is an **Item**. Each Item has one or more **Item Variations** (e.g. “Default” with price CA$24.99). Variation = the sellable SKU.
- **Your app:** When the user clicks “Get Started”, the Edge Function creates a **DRAFT order** (order template) with a line item, then sends that to Square’s subscription API. Square’s Orders API requires that line item’s `catalog_object_id` to be an **Item Variation** ID, not the parent Item ID.
- **Current state:** `subscription_plans.square_catalog_item_id` was set to the **Item** IDs (e.g. `CJDQOTHNZSWITCYXAAD4AZO5`). We need to replace those with the **Variation** IDs for Beginner, Pro, and Premium.

---

## 2. Get a Square access token (if needed)

You need a valid **Square Access Token** for the same environment your app uses (Production or Sandbox).

1. Go to **https://developer.squareup.com** and sign in.
2. Open your **application** (or create one).
3. **Production:** Open the **Credentials** (or **Production**) tab → under **Access token** click **Show** → copy the token.  
   **Sandbox:** Open the **Sandbox** tab → find **Sandbox access token** → **Show** → copy.
4. Use **Production** token with `SQUARE_API_URL=https://connect.squareup.com` or **Sandbox** token with `SQUARE_API_URL=https://connect.squareupsandbox.com`.

**Security:** Do not paste the token in chat or commit it. Use it only in the terminal for the script or in a local `.env` file (and keep `.env` in `.gitignore`). If you previously shared a token, revoke it in the Square Dashboard and create a new one.

---

## 3. Run the script to get Variation IDs and SQL

The script calls Square’s API, finds the **Item Variation** for Beginner, Pro, and Premium, and prints the exact SQL to run in Supabase.

**From your project root** (where `package.json` and `scripts/` are), in a terminal:

```bash
SQUARE_ACCESS_TOKEN="paste_your_token_here" SQUARE_API_URL="https://connect.squareup.com" node scripts/list-square-catalog-items.mjs
```

- Replace `paste_your_token_here` with your real token (no spaces).
- For **Sandbox**, use your sandbox token and:
  ```bash
  SQUARE_API_URL="https://connect.squareupsandbox.com"
  ```

**What you should see:**

- A section like:
  ```text
  --- Square catalog ITEM_VARIATION IDs ---
  Beginner: XXXXXXXXX
  Pro: YYYYYYYYY
  Premium: ZZZZZZZZZ
  ```
- Then a section:
  ```text
  --- SQL to run in Supabase (copy and run) ---
  UPDATE subscription_plans SET square_catalog_item_id = '...' WHERE name ILIKE '%beginner%' OR name ILIKE '%free%';
  UPDATE subscription_plans SET square_catalog_item_id = '...' WHERE name ILIKE '%pro%';
  UPDATE subscription_plans SET square_catalog_item_id = '...' WHERE name ILIKE '%premium%';
  ```

If you see `(none matched)` for a tier, check in Square Dashboard that the **Item** name contains “beginner”, “pro”, or “premium” (case doesn’t matter) and that the item has at least one **variation**.

---

## 4. Run the SQL in Supabase

1. Open **Supabase Dashboard** → your project → **SQL Editor**.
2. **Copy the three `UPDATE` lines** from the script output (the block under “SQL to run in Supabase”). Do not change the IDs.
3. Paste into a new query and click **Run** (or Ctrl+Enter).
4. You should see something like “Success. 3 rows affected” (or one row per UPDATE). No errors.

This updates `square_catalog_item_id` for the beginner, pro, and premium plans to the **variation** IDs.

---

## 5. Verify in the database

In the same SQL Editor, run:

```sql
SELECT name, square_catalog_item_id
FROM subscription_plans
WHERE is_active = true
ORDER BY price_monthly;
```

- Each row (beginner, pro, premium) should have a **non-null** `square_catalog_item_id`.
- These IDs are now **variation** IDs (they will be different from the previous item IDs like `CJDQOTHNZSWITCYXAAD4AZO5` if the script printed new ones).

---

## 6. Test “Get Started” in the app

1. Open your app’s **Pricing** page (logged in).
2. Click **Get Started** for one plan (e.g. Beginner, monthly).
3. Expected: a new tab or window opens with Square’s payment/invoice page, and you do **not** see “Item variation with catalog object ID … not found” or “Phases with RELATIVE pricing type must have phases on the subscription”.

If you still see an error:

- **Same “Item variation … not found”**  
  The IDs in the DB might still be item IDs. Re-run the script (step 3), confirm it prints **variation** IDs, then run the printed SQL again (step 4) and verify (step 5).
- **Different Square error**  
  Copy the exact message and check:
  - Square Developer Dashboard → Webhooks / credentials and that the right environment (Production vs Sandbox) and location are used.
  - Supabase Edge Function logs for `square-create-subscription-checkout` for the full error from Square.

---

## 7. Optional: use a `.env` file

To avoid pasting the token in the terminal every time:

1. In the **project root**, create or edit `.env`.
2. Add (replace with your values):
   ```env
   SQUARE_ACCESS_TOKEN=your_token_here
   SQUARE_API_URL=https://connect.squareup.com
   ```
3. Ensure `.env` is in `.gitignore` (do not commit it).
4. Run the script without the env vars in the command:
   ```bash
   node scripts/list-square-catalog-items.mjs
   ```
   The script will load `SQUARE_ACCESS_TOKEN` and `SQUARE_API_URL` from `.env` if the `dotenv` package is available.

---

## Summary checklist

| Step | Action |
|------|--------|
| 1 | Understand: we need **variation** IDs in the DB, not item IDs. |
| 2 | Get Square access token (Developer Dashboard → Credentials / Sandbox). |
| 3 | Run `SQUARE_ACCESS_TOKEN=... SQUARE_API_URL=... node scripts/list-square-catalog-items.mjs` and copy the printed SQL. |
| 4 | In Supabase → SQL Editor, run that SQL. |
| 5 | Run the `SELECT name, square_catalog_item_id ...` query and confirm all three plans have non-null IDs. |
| 6 | In the app, click Get Started and confirm Square’s payment page opens without the “Item variation … not found” error. |

After this, no code or deployment changes are required for this fix; only the **values** in `subscription_plans.square_catalog_item_id` need to be the correct variation IDs.
