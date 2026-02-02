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

## Railway deploy logs: “Apify actor failed” / 403 / cookies

If Railway logs show several Apify actors failing in sequence, they are usually **three separate issues**:

### 1. `mraxes` – “You must rent a paid Actor…”

**Log:**  
`Apify actor mraxes failed: You must rent a paid Actor in order to run it after its free trial has expired. To rent this Actor, go to https://console.apify.com/actors/s41XL4a8c0YCo0Ihw`

**Meaning:** The **mraxes** actor is paid/rental. Your Apify account has not rented it (or the trial ended).

**Fix:** Rent the actor: open the link above (or Apify Console → mraxes “Youtube Video Download” → **API** → **Rent**). See “How to subscribe to mraxes” above.

---

### 2. `boztek` (or similar) – `HTTP Error 403: Forbidden` / `yt-dlp failed with exit code 1`

**Log:**  
`ERROR: unable to download video data: HTTP Error 403: Forbidden` and `Apify actor boztek failed: yt-dlp failed with exit code 1`

**Meaning:** YouTube is **blocking** the download (403). The actor ran correctly, but when it tried to fetch the video stream, YouTube refused (bot detection, rate limit, or region/proxy). The actor may also log “No supported JavaScript runtime” or “SABR streaming” – those are known yt-dlp/YouTube limitations.

**Fix:**  
- Not something you can fix in your app. Try again later, or use **mraxes** (after renting) which uses residential proxies to reduce 403s.  
- If you control the actor, updating yt-dlp and/or using a JS runtime can help; for third‑party Apify actors you depend on the maintainer.

---

### 3. `frederikhbb` – “YouTube account cookies are no longer valid” / “Sign in to confirm you’re not a bot”

**Log:**  
`WARNING: [youtube] The provided YouTube account cookies are no longer valid. They have likely been rotated...`  
`ERROR: [youtube] FtBzf8VgSUU: Sign in to confirm you're not a bot. Use --cookies-from-browser or --cookies...`

**Meaning:** The **frederikhbb** actor uses YouTube **cookies** for auth. Those cookies are **invalid or rotated**, and YouTube is asking for sign-in (bot check). Your app does not provide cookies; the actor maintainer or Apify config does.

**Fix:**  
- You cannot fix this from your app. The actor (or Apify) would need fresh YouTube cookies.  
- Prefer other actors (e.g. **mraxes** after rental, or **bytepulse**) that don’t rely on your cookies.

---

### Summary

| Actor      | Error / log hint                         | Cause                    | What you can do                          |
|-----------|-------------------------------------------|--------------------------|------------------------------------------|
| **mraxes** | “You must rent a paid Actor…”            | Actor not rented         | Rent mraxes (API → Rent on actor page)   |
| **boztek** (etc.) | `403 Forbidden`, `yt-dlp exit code 1` | YouTube blocking request | Retry later; use mraxes (rented) if available |
| **frederikhbb** | “cookies no longer valid”, “Sign in…”  | Invalid/rotated cookies   | Use another actor; no fix in your code   |

The app tries actors in order (e.g. bytepulse → boztek → mraxes → frederikhbb). When all fail, you see:  
`Apify video download error: ... run failed: status FAILED`.  
Fixing **mraxes** (rent) gives you one more working option; 403 and cookie issues depend on YouTube and the actors, not your deployment.

---

## Related

- **Apify paid actors (rentals):** [help.apify.com – Paid Actors](https://help.apify.com/en/articles/5139819-paid-actors)  
- **mraxes actor:** [apify.com/mraxes/youtube-video-download](https://apify.com/mraxes/youtube-video-download)  
- **App usage:** Video download flow uses `server/apifyVideoDownload.js`; actor order is configurable via `USE_VIDEO_DOWNLOAD_ACTOR` (e.g. `mraxes` first).
