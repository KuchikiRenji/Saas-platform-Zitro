# Deploy to Railway via GitHub — Step by Step

Follow these steps in order to deploy this project from GitHub to Railway.

---

## Step 1: Prepare your code on GitHub

1. **Push your project to GitHub** (if not already):
   - Create a repo on [github.com](https://github.com) (e.g. `Sass-platform`).
   - In your project folder:
     ```bash
     git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
     git branch -M main
     git push -u origin main
     ```
2. **Ensure no file is over 100MB** (GitHub rejects it):
   - Do not commit `node_modules/`, `downloads/`, `uploads/`, `.env`, or `public/venv/` (they should be in `.gitignore`).
   - If you ever pushed a file >100MB, remove it from history (see `RAILWAY_DEPLOY.md` §1).

---

## Step 2: Sign in to Railway and create a project

1. Go to **[railway.app](https://railway.app)**.
2. Click **Login** and sign in with **GitHub**.
3. Click **New Project**.
4. Choose **Deploy from GitHub repo**.
5. If asked, authorize Railway to access your GitHub account.
6. Select the **repository** you pushed in Step 1 (e.g. `Sass-platform`).
7. Select the **branch** to deploy (e.g. `main`).
8. Railway will create a project and start the first build automatically.

---

## Step 3: Let Railway build and deploy

1. **Build method:**  
   - If your repo has a **Dockerfile** in the root (this project does), Railway uses it automatically.  
   - Otherwise it uses Nixpacks and `railway.json`.

2. **Wait for the build** to finish (Build tab or Deployments).  
   - If it fails, check the build logs (e.g. missing dependency, Node version).

3. **First deploy** will run after the build succeeds.  
   - Start command: from Dockerfile `CMD` (e.g. `node server.js`) or from `railway.json` (`npm start`).

---

## Step 4: Add a public URL

1. In Railway, open your **Service** (the app that was created).
2. Go to **Settings** → **Networking** (or **Generate domain**).
3. Click **Generate domain** (or use an existing one).  
   You’ll get a URL like `https://your-app-name.up.railway.app`.

---

## Step 5: Set environment variables (required)

Your local `.env` is **not** uploaded to GitHub, so you must set variables in Railway.

1. In your **Service**, open the **Variables** tab.
2. Add at least:

   | Variable     | Value           | Notes                          |
   |-------------|-----------------|--------------------------------|
   | `NODE_ENV`  | `production`    | So the app runs in prod mode.  |
   | `APIFY_TOKEN` | (your token)  | Required for YouTube download.  |

3. Add any other vars your app needs (e.g. Supabase URL/key, Square, etc.) — same names and values as in your local `.env`.  
   **Do not** commit `.env`; only set them in Railway.

4. **PORT** is set by Railway automatically; your app already uses `process.env.PORT`.

5. **Video download on Railway** — set these to avoid TikTok/YouTube errors:
   | Variable | Value | Notes |
   |----------|-------|--------|
   | `TIKTOK_USE_IMPERSONATE` | Leave **unset** or `false` | Railway’s image has no curl-impersonate; unset so TikTok uses yt-dlp without `--impersonate chrome`. |
   | `YOUTUBE_PROXY_GROUPS` | `RESIDENTIAL` (optional) | Use Apify residential proxy for the YouTube actor (billed $8/GB). Helps if CDN returns 403. |
   | `PROXY_URL` | Leave **unset** or use `http://user:pass@host:port` | If set without credentials, yt-dlp fallback gets 407. Unset to try without proxy, or add credentials. |

6. Save. Railway will redeploy with the new variables.

---

## Step 6: Verify deployment

1. Open your app URL: `https://your-app-name.up.railway.app`.
2. Open the health endpoint: `https://your-app-name.up.railway.app/health`.  
   You should see `OK` or a 200 response.
3. Test the app (e.g. log in, try a YouTube video download if you use that feature).

---

## Step 7: Later updates (redeploy from GitHub)

1. Commit and push to the same branch you deployed (e.g. `main`):
   ```bash
   git add .
   git commit -m "Your message"
   git push origin main
   ```
2. Railway will **automatically** build and deploy again.  
   No need to redeploy by hand unless you change build settings or variables.

---

## Quick checklist

- [ ] Repo is on GitHub and no single file >100MB.
- [ ] Railway project created and connected to that repo (and branch).
- [ ] Build succeeded (Dockerfile or Nixpacks).
- [ ] Public domain generated for the service.
- [ ] Variables set: at least `NODE_ENV=production` and `APIFY_TOKEN` (if you use YouTube download).
- [ ] `/health` returns 200 and the app loads in the browser.

For more detail (100MB limit, yt-dlp, Apify, troubleshooting), see **RAILWAY_DEPLOY.md**.
