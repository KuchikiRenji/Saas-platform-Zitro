# Step-by-Step: Find and Fix “Invoice Screen Does Not Display”

This guide helps you find why the invoice/payment screen does not show when the user clicks **Get Started** (even though the edge function correctly sends plan values $24.99, $49.99, $89.99).

---

## Clarify: What “Invoice Screen” Means

The app currently has **two** possible “invoice” behaviors:

| What | Where it is | When it shows |
|------|-------------|----------------|
| **A) Square payment page** | External (Square) — opens in a **new browser tab** | When the app receives a Square URL from the edge function and calls `window.open(url, '_blank')`. |
| **B) In-app invoice/review screen** | Inside the app (e.g. order summary + “Continue to payment”) | **Not implemented.** The app has no screen that shows “Invoice: Pro Plan CA$49.99” and a button to continue. |

So “invoice screen does not display” usually means either:

- The **Square** payment tab never opens (A fails), or  
- You expect an **in-app** summary screen (B), which does not exist yet.

The steps below help you find which case you have and fix it.

---

## Step 1: Confirm the Edge Function Response (Browser)

1. Open the app and go to the **Pricing** page.
2. Open **Developer Tools** (F12 or right‑click → Inspect) → **Console** tab.
3. Click **Get Started** on any plan (e.g. Pro CA$49.99).
4. In the console, look for logs in this order:

**A) Request**

- `🔵 Calling edge function: square-create-subscription-checkout`  
  → Confirms the front-end called the function.

**B) Response**

- `🟢 Edge function response: { status: 200, ok: true }`  
  → Confirms the function returned HTTP 200.

**C) Checkout URL**

- `🔗 Checkout response: { hasUrl: ..., redirect_ready: ..., urlPreview: ... }`  
  → This tells you what the app received.

**What to note:**

- `hasUrl`: `true` or `false`
- `redirect_ready`: `true` or `false`
- `urlPreview`: first part of the URL (e.g. `https://squareup.com/...` or `https://yoursite.com/pricing?success=true`)

**How to interpret:**

- If `hasUrl === true` and `urlPreview` contains `squareup.com` or `squareupsandbox.com`  
  → The app **should** open the Square invoice in a new tab. If the tab does not appear, go to **Step 2** (popup blocker).
- If `hasUrl === true` but `urlPreview` is your site + `/pricing?success=true`  
  → The function returned the **fallback** URL (Square invoice not ready in time). Then the app **does not** open any external invoice; it only shows the “use the link in your email” message. Go to **Step 3** (backend timing).
- If `hasUrl === false` or you see `❌ Edge function error response`  
  → There is an error from the function or the response shape is wrong. Go to **Step 4** (backend/response).

---

## Step 2: Check Popup Blocker (Square Tab Never Opens)

If Step 1 shows a Square URL but no new tab appears:

1. Check the browser’s **address bar** for a “popup blocked” icon.
2. In Chrome: **Settings → Privacy and security → Site settings → Pop-ups and redirects**  
   - Ensure your app’s origin is **Allowed** (or “Not set” so default allows).
3. Try again: click **Get Started** once and wait; do not double‑click.
4. Optional: Right‑click **Get Started** → “Open link in new tab” is **not** used here; the app uses `window.open`. So the only fix is allowing popups for your site.

**If you prefer not to rely on a new tab:**  
You can change the app to use **same-tab redirect**: `window.location.href = checkoutUrl` instead of `window.open(checkoutUrl, '_blank')`. Then the “invoice screen” is the Square page in the same tab (see **Resolution options** below).

---

## Step 3: Backend Returns Fallback URL (Invoice Not Ready)

If Step 1 shows `urlPreview` like `https://yourapp.com/pricing?success=true`:

- The edge function created the subscription but did **not** get the Square invoice `public_url` in time, so it returned the fallback URL.
- The front-end correctly **does not** treat this as “open Square”; it only shows the message about email link / retry.

**Check backend logs:**

1. **Supabase Dashboard** → **Edge Functions** → **square-create-subscription-checkout** → **Logs**.
2. After clicking Get Started, look for:
   - `✅ Got invoice ID` and `✅ Invoice URL (redirect user to Square pay page)`  
     → Then the function **did** get a Square URL; if the front-end still got fallback, the response might be wrong (Step 4).
   - `⚠️ Invoice has no public_url after retries` or `⏳ No invoice_id yet`  
     → Square was slow; the function fell back to `/pricing?success=true`.

**Fix (backend):**  
The function already uses shorter polling delays. If this still happens often:

- Increase number of retries or delays in the edge function when waiting for `invoice_id` and `public_url`, or  
- Return the Square URL as soon as it’s available and let the user wait on the Square page for the invoice to load.

**Fix (front-end):**  
If you occasionally get the fallback URL but still have a Square link in the **email** the function sends, the user can use that link. Optionally, you can show an in-app “invoice” view when you get the fallback: show plan name, amount (e.g. CA$49.99), and a “Open payment page” button that uses the link from the email or a later API call (see **Resolution options**).

---

## Step 4: Edge Function Error or Wrong Response Shape

If Step 1 shows `hasUrl: false` or an error in the console:

**A) 4xx/5xx or error message in console**

- Read the message after `❌ Edge function error response` (and any `payload` or `issues`).
- In **Supabase** → **Edge Functions** → **square-create-subscription-checkout** → **Logs**, find the same request and the server-side error (e.g. plan not found, Square API error, missing env).

**B) Response shape**

- The front-end expects the function to return JSON like:  
  `{ url: string, redirect_ready?: boolean, subscription_id?: string }`.
- In the edge function, ensure the success response is exactly:
  ```ts
  return new Response(JSON.stringify({
    url: checkoutUrl,
    redirect_ready: redirectReady,
    subscription_id: subscription?.id,
  }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 });
  ```
- In the browser, after clicking Get Started, log the full response (temporarily):
  ```ts
  console.log('Full result:', result);
  ```
  Confirm `result.url` is the string you expect (Square or fallback) and that it’s not nested under `result.data.url` unless the client is written to use that.

**Fix:**  
Correct the edge function response so it returns `url` (and optionally `redirect_ready`, `subscription_id`) at the top level, and fix any backend errors (env, plan IDs, Square config) shown in the logs.

---

## Step 5: Confirm Plan and Amount (Edge Function Sends $24.99, $49.99, $89.99)

You said you already confirmed the function sends the right values. Quick checks:

1. **Database**  
   In Supabase → **Table Editor** → `subscription_plans`:  
   - Rows should have `price_monthly` = 2499, 4999, 8999 (cents) for Beginner, Pro, Premium.
2. **Edge function**  
   In the function, the **email** and any internal logging use `plan.price_monthly` from the DB; the **invoice amount** the user sees on the **Square** page comes from Square’s plan variation (currency and amount in Square), not from your DB. So:
   - “Edge function sends $24.99, $49.99, $89.99” = correct for email and your records.
   - “Invoice screen” (Square) shows the same only if the **Square** plan variations are set to those amounts in **CAD**.

If the Square invoice shows a different amount or USD, fix the plan/variation in the **Square Dashboard** (and optionally the DB’s `square_plan_id_*` if you create new variations).

---

## Step 6: Optional — Show an In-App “Invoice” Before Payment

If by “invoice screen on the front-end” you mean an **in-app** screen that shows plan and amount before opening Square:

1. **Add a step between “Get Started” and the edge function call:**
   - On **Get Started**, open a modal or new view: “Invoice” / “Order summary” with:
     - Plan name (e.g. Pro Plan),
     - Amount (e.g. CA$49.99/month or CA$599.88/year),
     - Billing interval,
     - Button: “Continue to payment”.
2. **On “Continue to payment”:**
   - Call the same edge function (`square-create-subscription-checkout`) with `plan_id` and `interval`.
   - Use the returned `url` as now: either `window.open(url, '_blank')` or `window.location.href = url`.

This does not change how Square works; it only adds an explicit in-app “invoice” step so the user sees the amount (e.g. $24.99, $49.99, $89.99) before the Square screen.

---

## Resolution Options (Quick Reference)

| Problem | What to do |
|--------|------------|
| Square tab never opens | Allow popups for your site; or switch to same-tab redirect: `window.location.href = checkoutUrl`. |
| Backend returns fallback URL every time | Improve polling in edge function; check Square plan/variation and location; confirm Square returns `public_url`. |
| Edge function error | Fix env (SQUARE_*, SUPABASE_*), plan IDs, and response shape; check Supabase function logs. |
| User expects in-app invoice | Add an in-app “Order summary” step (plan + amount) before calling the edge function and opening Square. |
| Square invoice shows wrong amount/currency | Set the correct amount and CAD in Square Dashboard for the plan variation; no code change needed for display. |

---

## Checklist Summary

- [ ] **Step 1:** Reproduce and capture `🔗 Checkout response` in the browser console (hasUrl, redirect_ready, urlPreview).
- [ ] **Step 2:** If URL is Square but no tab: allow popups or use same-tab redirect.
- [ ] **Step 3:** If URL is fallback: check edge function logs; improve polling or show in-app message with email link.
- [ ] **Step 4:** If no URL or error: fix edge function response and backend errors; verify response shape.
- [ ] **Step 5:** Confirm DB and Square plan/variation so amounts (e.g. $24.99, $49.99, $89.99) and currency (CAD) match.
- [ ] **Step 6 (optional):** Add in-app “Invoice” / “Order summary” screen before calling the function and opening Square.

Using this flow you can pinpoint whether the issue is popup, fallback URL, backend error, or missing in-app screen, and apply the right fix.
