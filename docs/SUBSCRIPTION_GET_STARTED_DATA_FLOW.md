# Subscription "Get Started" – Data Flow Analysis

This document describes what data is sent where when a user clicks **Get Started** on the subscription/pricing page, and how the Square pay page is opened directly.

---

## 1. What the subscription page sends (frontend → backend)

When the user clicks **Get Started**, the frontend calls the edge function with:

| Data        | Source                | Sent to                    | Purpose |
|------------|------------------------|----------------------------|--------|
| `plan_id`  | Selected plan's UUID   | Edge function (body)      | Which plan to subscribe to (`subscription_plans.id`) |
| `interval` | Toggle state          | Edge function (body)       | `'monthly'` or `'annual'` |
| `Authorization: Bearer <token>` | Supabase session | Edge function (header) | Authenticate user |

**Code:** `Pricing.tsx` → `invokeEdgeFunction('square-create-subscription-checkout', { plan_id: planId, interval: isAnnual ? 'annual' : 'monthly' })` with session token in headers.

---

## 2. What is sent to the user’s Gmail (backend → send-email → Gmail)

The edge function invokes **send-email** (to the user’s email). The email is **informational + backup link**; it does not contain payment form data.

| Data in the email        | Source                          | Purpose |
|--------------------------|----------------------------------|--------|
| **To**                   | `user.email` (Supabase Auth)     | Recipient |
| **Subject**              | `Pricing Information - {plan.name} Plan` | Subject line |
| **Plan name**            | `plan.name` from DB              | e.g. "Pro", "Premium" |
| **Price**                | `plan.price_monthly` (as CA$ / month or year) | Display price |
| **Annual price** (if annual) | Computed from plan             | e.g. "CA$X/year (Save 50%!)" |
| **Plan features**        | `plan.features` from DB          | aiVideos, exportMinutes, voiceMinutes, aiImages |
| **Payment link**        | `checkoutUrl` (Square invoice `public_url` or fallback `/pricing?success=true`) | "Open Invoice / Complete Payment" button |
| **Support / sign-off**   | Static text                      | support@zitro.ai, Zitro AI Team |

No payment details (card, billing address) are in the email. The only “action” data is the **link** to the same Square invoice page the user can be redirected to in-app.

---

## 3. What is sent to Square (backend → Square API)

The edge function talks to Square **server-side**; the browser never sends data directly to Square. Flow:

### 3.1 Customer (if new)

- **Endpoint:** `POST /v2/customers`
- **Payload:** `idempotency_key`, `given_name`, `email_address` (from Supabase user/profile)
- **Result:** `customer_id` stored and reused

### 3.2 Subscription

- **Endpoint:** `POST /v2/subscriptions`
- **Payload:**
  - `idempotency_key`
  - `location_id` (env)
  - `customer_id`
  - `plan_variation_id` (from `subscription_plans.square_plan_id_monthly` or `square_plan_id_annual`)

Square creates the subscription and the **first invoice** (amount and line items come from the plan variation in Square).

### 3.3 Invoice and payment page URL

- **Endpoints:** `GET /v2/invoices/{id}`, optionally `POST /v2/invoices/{id}/publish`
- **Result:** Invoice with `public_url` – this is the **Square-hosted pay page** for that invoice.

So **all data that Square needs** (customer, plan, amount, invoice) is sent **from your backend to Square’s API**. The “Square pay page” is just that invoice’s URL; it does not receive a separate POST from your subscription page.

---

## 4. What the “Square pay page” receives (conceptually)

- The **Square pay page** is a URL (e.g. `https://...squareup.com/...`). When the user opens it:
  - The **browser** only does a **GET** to that URL.
  - **Square’s servers** already have the invoice (created by your backend via API). They render the payment form (amount, customer, etc.) from that invoice.
- So: **no extra “data” is sent from your subscription page to the Square pay page.** The subscription page only sends the **user** to that URL (redirect). The data is already on Square’s side from step 3.

---

## 5. How “send data directly to Square pay page from subscription page” is implemented

You cannot POST form data from the subscription page directly to Square’s pay page; Square’s flow is:

1. **Backend** creates subscription + invoice via API (customer, plan, amount, etc.) → **data is on Square**.
2. **Backend** returns the invoice’s **public_url** to the frontend.
3. **Frontend** redirects the user to that URL → **user lands on Square pay page**; Square loads the invoice by ID and shows the payment form.

So “sending data directly to the Square pay page” in your app means:

- **Data path:** Subscription page sends `plan_id` + `interval` (and auth) to **your** backend → backend sends **all** required data to **Square’s API** → backend returns the **invoice URL** → subscription page sends the **user** to that URL.
- **Implementation:** Ensure the subscription page **always redirects** to the returned Square URL when present, so the user reaches the Square pay page **directly** from the subscription page, without needing to open Gmail.

Current implementation already does this:

1. **Pricing.tsx**  
   - On Get Started: call `square-create-subscription-checkout` with `plan_id` and `interval`.  
   - If the response `url` is a Square URL (`squareup.com`, `squareupsandbox.com`, `square.com`): set `window.location.href = url` so the **Square pay page opens immediately**.

2. **square-create-subscription-checkout**  
   - Creates subscription and invoice in Square, publishes invoice if needed, gets `public_url`.  
   - Returns `{ url: checkoutUrl }` where `checkoutUrl` is the Square invoice URL when available.  
   - Sends the **same** URL in the email as a backup.

So: **data goes to Square via your backend; the user is sent to the Square pay page directly from the subscription page by redirecting to the returned URL.**

---

## 6. End-to-end flow (summary)

```
[User clicks Get Started]
        │
        ▼
[Frontend]  plan_id, interval + Auth header  ──►  [Edge function]
        │                                              │
        │                                    ┌─────────┴─────────┐
        │                                    ▼                   ▼
        │                            [Square API]           [send-email]
        │                            subscription,              │
        │                            invoice,                  ▼
        │                            public_url           [User Gmail]
        │                                    │            (summary + same link)
        │                                    │
        │         ◄──────────────────────────┘
        │         { url: invoice public_url }
        ▼
[Frontend]  window.location.href = url  ──►  [Square pay page opens in browser]
```

- **To Gmail:** Only the summary email (plan name, price, features, link). No card or billing data.
- **To Square (API):** Customer, subscription, plan variation; Square creates the invoice.
- **To Square pay page:** Nothing extra; user is redirected to the invoice URL so the page loads with the invoice already created.

---

## 7. Why the Square page might not open (troubleshooting)

- **Backend returns fallback URL**  
  The edge function returns your app’s `/pricing?success=true` when:
  - Square doesn’t add `invoice_ids` to the subscription in time (subscription invoices can be delayed).
  - The invoice exists but `public_url` isn’t set yet (Square adds it after publish, sometimes with a delay).

- **What we do about it**
  - **Edge function:** More retries with longer waits: 2s, 3.5s, 5.5s, 8s for `invoice_ids`; after publishing the invoice, we poll for `public_url` at 2s, 3.5s, 5s, 7s. The response includes `redirect_ready: true` only when we got a real Square invoice URL.
  - **Frontend:** We redirect when `redirect_ready` is true or when the URL looks like Square or any external origin. If we only get the fallback URL, we show: “Subscription created. The payment page could not be opened yet. Please try ‘Get Started’ again in a moment, or use the payment link in your email.”
  - **User:** Click “Get Started” again (same plan) to get a new response; by then the invoice may have `public_url`. Or use the link in the email.

- **Checking in the browser**
  - Open DevTools → Console. After clicking “Get Started” you should see `🔗 Checkout response:` with `hasUrl`, `redirect_ready`, and `urlPreview`. If `redirect_ready` is false and `urlPreview` is your site’s `/pricing?success=true`, the backend didn’t get a Square URL in time; retry or use the email link.

## 8. Optional: open Square in a new tab

If you want the subscription page to stay open and open Square in a **new tab**:

```ts
if (isSquarePayUrl && checkoutUrl) {
  window.open(checkoutUrl, '_blank', 'noopener,noreferrer');
  setSuccessMessage('Payment page opened in a new tab.');
  return;
}
```

Data flow is unchanged; only the redirect target (same tab vs new tab) changes.
