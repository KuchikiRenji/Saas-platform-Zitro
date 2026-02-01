# Apify & mraxes Actor – FAQ

This document answers common questions about using the **mraxes** YouTube download actor on Apify, your **Apify plan**, and your **APIFY_TOKEN**.

---

## 1. Do I need a paid Apify plan to use the mraxes actor for YouTube download?

**Yes.** Two separate things apply:

| What | Description |
|------|-------------|
| **Apify plan** (e.g. Starter $29/month) | Your Apify account subscription. It pays for platform usage (compute units, etc.). You already have this. |
| **mraxes actor** | A **paid actor** with **monthly rental**: **$15/month + usage**. |

For **monthly-rental** actors like mraxes, Apify requires you to be on a **paid Apify plan** (not the Free plan) to continue using them after the free trial. So:

- You need a **paid Apify plan** (e.g. Starter) ✓  
- You also need to **rent the mraxes actor** ($15/month + usage). That is separate from your $29 plan.

---

## 2. Is the mraxes subscription different from APIFY_TOKEN?

**Yes. They are different.**

| | APIFY_TOKEN | mraxes rental |
|--|-------------|----------------|
| **What it is** | Your account’s **API key** (from Apify → API tokens). | A **subscription to the mraxes actor** ($15/month) so your account is allowed to run it. |
| **Where you get it** | One token per account (or create more under API tokens). Same token is used for **all** actors. | You enable it per actor on the actor’s store page (“Rent” / “Try for free”). |
| **Billing** | No direct cost; it only authenticates your requests. | $15/month (+ usage) is deducted from your **prepaid platform usage** (e.g. your $29). |

So: **APIFY_TOKEN** = “who you are” when calling Apify. **mraxes rental** = “you paid to use this specific actor.” There is **no separate “mraxes token”**; you always use the same **APIFY_TOKEN**.

---

## 3. How do I subscribe to mraxes and how do I use it?

### Subscribing (renting) mraxes

1. Go to the actor page in **Apify Console**: **[mraxes/youtube-video-download](https://apify.com/mraxes/youtube-video-download)** (or open it from the Console).
2. On the actor page, in the **top-right** area, open the **API** dropdown.
3. In that dropdown, click **Rent** (shown as **$ Rent**). That is the subscription/rental for this actor.
4. Complete the rental flow. There is usually a **free trial**; after it ends, **$15/month + usage** is deducted from your prepaid usage.
5. Rental **renews automatically** each month. When you no longer need it, cancel the rental (same area / billing) to avoid recurring charges.

**Where exactly:** Actor page → **API** menu (top right) → **Rent**.

### Using it in your app

- **No new token.** Keep using your **APIFY_TOKEN** in the app (e.g. set as `APIFY_TOKEN` in Railway or your env).
- This codebase already calls **mraxes** (`mraxes/youtube-video-download`) in `server/apifyVideoDownload.js`. Once your **account** has rented mraxes, runs with that **APIFY_TOKEN** will be allowed. **No code change is required.**

### Summary

- **Paid Apify plan** = required (you have it).  
- **mraxes** = paid actor; you must **rent** it ($15/month + usage) on its store page.  
- **APIFY_TOKEN** = same token for everything; rental is per actor, not a different token.  
- **How to subscribe:** Apify Store → mraxes/youtube-video-download → “Try for free” / Rent.  
- **How to use:** Same `APIFY_TOKEN`; after renting, your app’s existing mraxes calls will work.

**Note:** The mraxes actor page may show **“Under maintenance”**. Even when rented, the actor can have downtime or issues during maintenance.

---

## Troubleshooting: 404 on `apify-proxy`

If the frontend shows:

`POST https://YOUR_PROJECT.supabase.co/functions/v1/apify-proxy 404 (Not Found)`

**Cause:** The **apify-proxy** Supabase Edge Function exists in the repo (`supabase/functions/apify-proxy/`) but has not been **deployed** to your Supabase project. Edge Functions must be deployed separately; they are not auto-deployed from git.

### Step-by-step fix

1. **Install Supabase CLI** (if you don’t have it):
   - **macOS (Homebrew):** `brew install supabase/tap/supabase`
   - **Windows (Scoop):** `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git` then `scoop install supabase`
   - **npm:** `npm install -g supabase`

2. **Open a terminal** in your project root (the folder that contains `supabase/`).

3. **Log in to Supabase** (if needed):
   ```bash
   supabase login
   ```
   Follow the browser prompt to log in.

4. **Link this repo to your Supabase project** (if not already linked):
   ```bash
   supabase link --project-ref edmmbwiifjmruhzvlgnh
   ```
   Use your actual project ref from the Supabase dashboard URL if different. When prompted, enter your database password if required.

5. **Deploy the apify-proxy function:**
   ```bash
   supabase functions deploy apify-proxy
   ```
   Wait until it reports success.

6. **Set your Apify token** so the function can call Apify:
   ```bash
   supabase secrets set APIFY_TOKEN=your_apify_token_here
   ```
   Replace `your_apify_token_here` with your real Apify API token (from Apify → Settings → API tokens). Don’t share this token.

7. **Test:** Reload your app and trigger the flow that calls the Apify proxy (e.g. video download). The 404 should be gone. If you still see 402, that’s the paywall (subscription required); if you see 500, check Supabase function logs and that `APIFY_TOKEN` is set correctly.

**Summary:** Install CLI → login → link project → `supabase functions deploy apify-proxy` → `supabase secrets set APIFY_TOKEN=...` → test.

---

## Related

- **Apify paid actors (rentals):** [help.apify.com – Paid Actors](https://help.apify.com/en/articles/5139819-paid-actors)  
- **mraxes actor:** [apify.com/mraxes/youtube-video-download](https://apify.com/mraxes/youtube-video-download)  
- **App usage:** Video download flow uses `server/apifyVideoDownload.js`; actor order is configurable via `USE_VIDEO_DOWNLOAD_ACTOR` (e.g. `mraxes` first).
