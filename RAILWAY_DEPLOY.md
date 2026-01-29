# Deploy to Railway

Step-by-step guide to deploy this project to [Railway](https://railway.app) from GitHub without hitting the 100MB file size limit.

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

## 4. Set environment variables

In the Railway project: **Your Service** → **Variables** (or **Settings** → **Variables**). Add:

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | Yes | Set by Railway automatically; your app should use `process.env.PORT`. |
| `NODE_ENV` | Recommended | `production` |
| `APIFY_TOKEN` | For YouTube | Apify API token (YouTube downloads via Apify Actor). |
| `USE_VIDEO_DOWNLOAD_ACTOR` | Optional | Apify Actor ID for video download (default: `bytepulse`). |
| `VITE_APIFY_PROXY_GROUP` | Optional | Apify proxy group (only if frontend needs it). |
| `VITE_APIFY_PROXY_PASSWORD` | Optional | Apify proxy password (only if frontend needs it). |

**Minimal for YouTube in production:**  
`APIFY_TOKEN` + (if your server reads them) any `VITE_*` vars your backend uses.

Your `server.js` should already use `process.env.PORT || 3000` so Railway's `PORT` is used.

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
