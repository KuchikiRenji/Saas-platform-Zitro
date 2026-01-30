# Deploy to Railway

Step-by-step guide to deploy this project to [Railway](https://railway.app) from GitHub without hitting the 100MB file size limit.

---

## Can I upload to GitHub and deploy via Railway?

**Yes.** The project is set up for GitHub + Railway. Use the checklist below and set the required variables on Railway so deployment succeeds.

### Quick checklist before you push

| Item | Status |
|------|--------|
| `Dockerfile` in repo root (yt-dlp + FFmpeg in image) | ✅ Present |
| `railway.json` (build/start/health) | ✅ Present |
| Server uses `process.env.PORT` and listens on `0.0.0.0` | ✅ Yes |
| `GET /health` endpoint | ✅ Yes |
| `multer` in `dependencies` (not only devDependencies) | ✅ Yes |
| `.gitignore` excludes `node_modules`, `dist`, `.env`, `downloads`, `uploads`, `public/venv` | ✅ Yes |
| No single file >100MB in repo | ⚠️ Verify (e.g. `public/ffmpeg` is ~62MB total, OK) |

### Settings you must configure on Railway (not in the repo)

| Setting | Where | Why |
|---------|--------|-----|
| **APIFY_TOKEN** | Service → Variables | Required for YouTube download; otherwise 503 in production. |
| **NODE_ENV** | Service → Variables | Set to `production` so the app runs in production mode. |
| **PORT** | Set by Railway | No action needed; your app already uses `process.env.PORT`. |
| Other env vars (Supabase, etc.) | Service → Variables | Copy from your local `.env`; `.env` is not uploaded to GitHub. |

### What could cause errors during deployment

| Error / symptom | Cause | Fix |
|-----------------|--------|-----|
| **Push rejected: file >100MB** | A file in the repo (or history) is over 100MB. | Remove that file from history, add it to `.gitignore`. See §1. |
| **500 or 503 on YouTube download** | `APIFY_TOKEN` not set on Railway, or invalid. | Set `APIFY_TOKEN` (and `NODE_ENV=production`) in Railway → Variables. See §4. |
| **"yt-dlp is missing"** | Nixpacks doesn’t install yt-dlp. | Repo has a `Dockerfile`; Railway will use it and install yt-dlp. If you removed the Dockerfile, add it back or set `APIFY_TOKEN` for YouTube. See §6. |
| **Build fails (e.g. module not found)** | Missing or wrong dependency. | Ensure `multer` and other runtime deps are in `dependencies` in `package.json`. Run `npm run build` locally first. |
| **App won’t start / crash on start** | Wrong Node version or missing env. | `package.json` has `engines.node": ">=20.0.0"`; Railway/Dockerfile use Node 20. Set `NODE_ENV=production` and required vars. |
| **Health check fails** | `/health` not 200 or too slow. | Server has `GET /health`; ensure no firewall or routing blocks it. |
| **Large repo / slow clone** | `public/venv` or other big dirs committed. | Add `public/venv/` to `.gitignore` and remove from history if already committed. |
| **Inconsistent installs** | `package-lock.json` is in `.gitignore`. | Optional: remove `package-lock.json` from `.gitignore` and commit it for reproducible builds. |

---

## 1. Avoid the 100MB limit (GitHub & Railway)

GitHub rejects any **single file** over 100MB. Railway can also fail if the repo or build artifact is too large.

### Do not commit

- **yt-dlp** (or any local binary) – YouTube is handled by Apify in production.
- **node_modules** – already in `.gitignore`.
- **Large binaries** – keep them out of the repo.

### Already ignored (in `.gitignore`)

- `node_modules/`
- `dist/`
- `downloads/`
- `uploads/`
- `public/venv/`
- `.env` and env files

### If you already pushed a file over 100MB

Git will keep complaining until that file is removed from **history**:

1. **Find the large file:**
   ```bash
   git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize) %(rest)' | awk '/^blob/ {if($3>100*1024*1024) print $3/1024/1024 " MB", $4}'
   ```

2. **Remove it from history** (pick one):
   - **git filter-repo** (recommended):  
     `git filter-repo --path path/to/large-file --invert-paths`  
     Then force-push: `git push origin --force --all`
   - **BFG:**  
     `bfg --delete-files filename`  
     Then `git reflog expire --expire=now --all && git gc --prune=now --aggressive` and force-push.

3. **Add the file (or folder) to `.gitignore`** so it is never committed again.

### Optional: shrink repo size

`public/ffmpeg/` (WASM, ~62MB total) is under 100MB per file. If you want a smaller repo you can:

- Use **Git LFS** for the `.wasm` files, or
- Omit `public/ffmpeg/` from the repo and serve/load FFmpeg WASM from a CDN in production (requires code changes).

For most cases, keeping `public/ffmpeg/` in the repo is fine.

---

## 2. Prepare the repo

1. **Ensure nothing large is tracked:**
   ```bash
   git status
   git add -A
   git status   # confirm no node_modules, downloads, uploads, or binaries
   ```

2. **Build and run locally once:**
   ```bash
   npm install
   npm run build
   npm start
   ```
   Visit `http://localhost:PORT` and `/health`. Stop with Ctrl+C.

3. **Push to GitHub:**
   ```bash
   git add .
   git commit -m "Prepare for Railway deploy"
   git push origin main
   ```
   Use your branch name instead of `main` if different.

---

## 3. Create a Railway project and connect GitHub

1. Go to [railway.app](https://railway.app) and sign in (e.g. with GitHub).
2. **New Project** → **Deploy from GitHub repo**.
3. Choose this repository and (if asked) the branch to deploy.
4. **How Railway builds your app:**
   - If a **`Dockerfile`** exists in the repo root (as in this project), Railway **automatically** uses it. You do **not** go to Settings to "use Dockerfile" — it's automatic. The build runs `docker build` from that Dockerfile (which installs yt-dlp and FFmpeg, then `npm ci` and `npm run build`). The start command is whatever your Dockerfile `CMD` specifies (e.g. `npm start`).
   - If there is **no** Dockerfile, Railway uses **Nixpacks** and `railway.json` (build: `npm run build`, start: `npm start`, health: `GET /health`).

---

## 4. Set environment variables (required — this prevents 500 errors)

**The `.env` file is not uploaded to GitHub** (it is in `.gitignore` for security). So on Railway your app has no access to the variables you use locally. You must set them in Railway.

If you don't set `APIFY_TOKEN` (and optionally `NODE_ENV`) on Railway, YouTube download will fail and the app can return 500 or 503. To prevent that:

1. In Railway, open your **Service** (the deployed app).
2. Go to the **Variables** tab (or **Settings** → **Variables**).
3. Add the same variables you have in your local `.env`, especially:
   - **`APIFY_TOKEN`** — your Apify API token (same value as in `.env`). Required for YouTube download.
   - **`NODE_ENV`** — set to `production`.
   - Any other vars your app reads (e.g. Supabase URLs/keys, `USE_VIDEO_DOWNLOAD_ACTOR`).

Railway injects these at runtime; they are not stored in your repo. You can copy the values from your local `.env` (never commit that file).

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | Yes | Set by Railway automatically; your app uses `process.env.PORT`. |
| `NODE_ENV` | Recommended | `production` |
| `APIFY_TOKEN` | For YouTube | Apify API token. **Set this in Railway Variables** — without it, YouTube download returns 503 in production. |
| `USE_VIDEO_DOWNLOAD_ACTOR` | Optional | Apify Actor ID (default: `bytepulse`). |
| `VITE_APIFY_PROXY_GROUP` | Optional | Apify proxy group (only if your backend uses it). |
| `VITE_APIFY_PROXY_PASSWORD` | Optional | Apify proxy password (only if your backend uses it). |

**Minimal for YouTube in production:**  
Set **`APIFY_TOKEN`** (and **`NODE_ENV`** = `production`) in Railway Variables. Use the same value as in your local `.env`; the `.env` file itself is never uploaded.

---

## 5. Deploy and check

1. After saving variables, Railway will rebuild and redeploy.
2. Open the **Settings** → **Networking** (or **Generate domain**) to get a public URL.
3. Visit:
   - `https://your-app.up.railway.app`
   - `https://your-app.up.railway.app/health`

If `/health` returns 200, the app is running. Test a YouTube URL in the app to confirm Apify is used (no yt-dlp needed on Railway).

---

## 6. Why "yt-dlp is missing" on Railway

**yt-dlp** is a **system binary** (Python tool), not an npm package. Railway (and most cloud platforms) do **not** install it by default, so the app cannot use it there.

- **YouTube:** Use **Apify** instead. Set `APIFY_TOKEN` in Railway variables so the app uses Apify Actors for YouTube; no yt-dlp needed.
- **If Apify fails or you don't set APIFY_TOKEN:** In **production**, the server now returns a clear **503** instead of a generic error: *"Video download is not available in this environment. For YouTube, set APIFY_TOKEN in your deployment (e.g. Railway variables)."*
- **TikTok / Instagram:** Not supported in this cloud deployment (yt-dlp is not installed). To support them on Railway you'd need a custom Dockerfile that installs yt-dlp.

**Fix:** Set `APIFY_TOKEN` for YouTube on Railway so you won't see the yt-dlp missing error for YouTube.

---

## 6b. How to avoid yt-dlp installation or missing errors

You can avoid yt-dlp errors in two ways:

### Option A — Don't use yt-dlp (recommended for cloud)

- **Set `APIFY_TOKEN`** in Railway (and keep it valid).  
  For **YouTube**, the app uses Apify only and never runs yt-dlp, so you never see “yt-dlp missing” for YouTube.
- In **production**, if yt-dlp is not installed, the app already returns a clear **503** message instead of a generic “yt-dlp missing” error, so users see a proper explanation.

**Result:** No yt-dlp installation or path errors for YouTube.

### Option B — Install yt-dlp in the project (Dockerfile in the repo)

**Yes — installing yt-dlp in the project is the right approach.** Put the installation in your project's **Dockerfile** (in the repo). Railway does **not** have a "use Dockerfile" setting; if a `Dockerfile` exists in the **root** of your repo, Railway **automatically** uses it instead of Nixpacks. No extra Railway settings are required.

This project's root already has a `Dockerfile` that installs yt-dlp and FFmpeg. When you push to GitHub and deploy from that repo, Railway will use that Dockerfile and yt-dlp will be available in the container.

#### Step-by-step: Railway + project Dockerfile

1. **Ensure the Dockerfile is in the project root**  
   Path: `Dockerfile` (same folder as `package.json`). This repo already has it, and it includes yt-dlp and FFmpeg.

2. **Push the project to GitHub**  
   Commit and push as usual. Railway will **detect** the `Dockerfile` in the root and use it for the build. You do **not** need to enable "use Dockerfile" in Railway; it's automatic.

3. **Create or connect a Railway project**  
   Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo** → select this repository (and branch, e.g. `main`).

4. **Deploy**  
   Railway runs `docker build` using your root `Dockerfile`, then runs the image. In the build logs you should see that the Dockerfile is being used.

5. **Optional: custom Dockerfile path**  
   If your Dockerfile is **not** in the root (e.g. `docker/Dockerfile`), in Railway add a **variable**: `RAILWAY_DOCKERFILE_PATH` = `docker/Dockerfile` (or your path). For this project, the default root `Dockerfile` is enough.

6. **Environment variables**  
   In Railway: your **Service** → **Variables**. Add at least `APIFY_TOKEN` (for YouTube). `PORT` is set by Railway; your app already uses `process.env.PORT`.

**Summary:** "Using the project Dockerfile" = having a `Dockerfile` in the **project root**. Railway uses it automatically. "Install yt-dlp in the project" = add the yt-dlp install step in that Dockerfile in the repo — which this project already does.

---

*(The manual steps below are only if you did not use the project Dockerfile.)*

1. **If you were adding it by hand:** In your `Dockerfile`, after the base image and before copying the app, add:

   ```dockerfile
   # Install yt-dlp (Python) so video download fallback works
   RUN apk add --no-cache python3 py3-pip && pip3 install --break-system-packages yt-dlp
   ```

   On Alpine 3.19+, `--break-system-packages` is required; on older Alpine you can use `pip3 install yt-dlp`. The binary is usually at `/usr/local/bin/yt-dlp`; the app already checks that path.


**Result:** yt-dlp is present in the image, so you won't get “yt-dlp missing” or path errors when the app falls back to it.

**Summary:** Use **Option A** (set `APIFY_TOKEN`) to avoid errors for YouTube. Use **Option B** only if you need TikTok/Instagram or a local fallback on the server.

---

## 7. How video downloading works on Railway

- **YouTube:** Handled by **Apify** (Actor) when `APIFY_TOKEN` is set. No yt-dlp or proxy install needed on the server.
- **TikTok / Instagram:** If you still use yt-dlp for these, you'd need to install it in the Railway image (e.g. custom Dockerfile or Nixpacks config). For now, the design is YouTube via Apify only on Railway.
- **FFmpeg:** Used for server-side processing (e.g. ranking/split-screen). Nixpacks often includes FFmpeg; if not, add it via a custom Dockerfile or Nixpacks config.

---

## 8. Troubleshooting

| Issue | What to do |
|-------|------------|
| Push rejected: “file over 100MB” | Remove that file from history (see §1) and add it to `.gitignore`. |
| Build fails: “multer” or module not found | Ensure `multer` is in `dependencies` in `package.json` (not only in `devDependencies`). |
| 500 on YouTube / video download | `.env` is not uploaded. Set **APIFY_TOKEN** (and **NODE_ENV** = production) in Railway → Your Service → Variables. See §4. |
| "yt-dlp is missing" or path incorrect | yt-dlp is not installed on Railway. Set `APIFY_TOKEN` so YouTube uses Apify; see §6. |
| 407 / Apify proxy errors | Check `APIFY_TOKEN` and, if used, `VITE_APIFY_PROXY_*` in Railway variables. |
| App not listening on correct port | In `server.js`, use `const port = process.env.PORT || 3000`. |
| Health check fails | Ensure `GET /health` exists in `server.js` and returns 200 quickly. |

---

## Summary

1. **100MB limit:** Don't commit yt-dlp or other large binaries; remove any from history if already pushed.
2. **Repo:** Push only source + `public/ffmpeg` (and other small assets); use existing `.gitignore`.
3. **Railway:** New Project → Deploy from GitHub → set `APIFY_TOKEN` (and optional env vars).
4. **YouTube:** Handled by Apify on the server; no local yt-dlp needed on Railway.
5. **Avoid yt-dlp errors:** Set `APIFY_TOKEN` for YouTube (Option A, §6b); or install yt-dlp in the image (Option B, §6b) if you need TikTok/Instagram or a local fallback.

After that, deployments will run from GitHub without hitting the 100MB limit.
