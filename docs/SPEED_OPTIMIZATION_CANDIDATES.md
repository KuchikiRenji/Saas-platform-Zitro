# Speed optimization candidates (identification only)

Candidates below are for improving **project execution speed**, **provider response times**, and **backend execution speed**. They are **unrelated to core app behavior** (no feature logic changes). **Do not delete or modify until you decide to implement.**

---

## 1. Frontend / build

### 1.1 Lazy imports load the whole components barrel

**Location:** `src/App.tsx` (lines 172–192)

**Current behavior:** Each route uses `lazy(() => import('./components').then(module => ({ default: module.EditVideo })))`. That dynamic import loads the **entire** `src/components` barrel (layout, pages, features, shared). So opening one feature (e.g. Edit Video) can pull in all feature chunks.

**Candidate change:** Point each lazy route at the specific feature module, e.g.  
`lazy(() => import('./components/features/editor/EditVideo').then(m => ({ default: m.EditVideo })))`, and similarly for CreateStory, VideoRanking, etc. so only the visited feature’s chunk loads.

**Impact:** Smaller per-route JS payload, faster first paint for each view, less parse/compile work.

---

### 1.2 Single large i18n file loaded at startup

**Location:** `src/i18n.ts` (~3,161 lines), imported in `src/App.tsx` (line 3)

**Current behavior:** One module with all locales and keys is parsed and kept in memory as soon as the app boots.

**Candidate change:** Split by locale (e.g. `src/i18n/en.ts`, `src/i18n/vi.ts`) and load the active locale with `i18next`’s backend or dynamic `addResourceBundle` so only one language is loaded initially; load others on language switch.

**Impact:** Faster initial load and TTI; less memory and parse cost at startup.

---

### 1.3 No Vite build chunk strategy

**Location:** `vite.config.ts` – no `build.rollupOptions` or `manualChunks`

**Current behavior:** Vite/Rollup decides chunks; heavy vendors (React, Supabase, Square, i18next, etc.) can end up in one or few large chunks.

**Candidate change:** Add `build.rollupOptions.output.manualChunks` (e.g. `vendor-react`, `vendor-supabase`, `vendor-square`) and optionally `chunkSizeWarningLimit` to get smaller, cacheable vendor chunks and better parallelism.

**Impact:** Better caching, smaller incremental updates, possible faster repeat loads.

---

### 1.4 FFmpeg engine imported statically

**Location:** `src/lib/ffmpegEngine.ts` – top-level `import { FFmpeg } from '@ffmpeg/ffmpeg'; import { fetchFile } from '@ffmpeg/util';`

**Current behavior:** Any component that imports `ffmpegEngine` pulls in `@ffmpeg/*` at bundle time. Those packages are already in `optimizeDeps.exclude` in Vite, so they are not pre-bundled and can be heavy on first use.

**Candidate change:** Keep `ffmpegEngine` API the same but load FFmpeg inside the module via dynamic `import('@ffmpeg/ffmpeg')` / `import('@ffmpeg/util')` only when the engine is first used (e.g. in `load()` or first export). So the editor/export route chunk does not force FFmpeg parse until the user actually uses export.

**Impact:** Lighter initial bundle and faster load for users who never open the editor or export.

---

### 1.5 Services API barrel and edge function URL at module load

**Location:** `src/services/api/index.ts`

**Current behavior:** The barrel imports and re-exports multiple services; it also calls `getEdgeFunctionUrl(...)` at top level to build `API_ENDPOINTS`. Any import from `@/services/api` or `services/api` can pull this barrel and its dependency tree.

**Candidate change:** (a) Have callers import from concrete files (e.g. `scriptService` from `scriptService.ts`) where only one service is needed, to avoid pulling the whole barrel. (b) Build `API_ENDPOINTS` lazily (e.g. getter or first use) if you want to avoid work before any API call.

**Impact:** Smaller trees for feature chunks that only need one or two services; slightly less work at startup if endpoints are built lazily.

---

## 2. Backend / server

### 2.1 All download and FFmpeg handlers loaded at startup

**Location:** `server.js` – top-level imports (lines 10–15)

**Current behavior:** `processRankingVideo`, `processSplitScreenVideo`, Apify downloaders, and `ApifyClient` are required at load. Every cold start (e.g. Railway) pays the cost of loading and parsing these before handling the first request.

**Candidate change:** Use dynamic `import()` for download/FFmpeg handlers inside the route handlers (e.g. when `req.url` matches `/api/download-video` or `/api/export-ranking-video`). Keep the same logic, only load the module when the first request of that type arrives.

**Impact:** Faster server startup and lower memory until those routes are hit; better cold-start behavior for provider/platform.

---

### 2.2 No response compression

**Location:** `server.js` – no `compression` (or similar) middleware

**Current behavior:** JSON and HTML responses are sent uncompressed.

**Candidate change:** Add `compression` middleware (e.g. `import compression from 'compression'; app.use(compression());`) before other routes so JSON/HTML responses are gzip/brotli when the client supports it.

**Impact:** Smaller payloads over the network and faster perceived response times, especially on slow links.

---

### 2.3 Sync filesystem checks on hot path

**Location:** `server.js` – e.g. `existsSync` for yt-dlp path, cookies, file path (lines 27, 40–41, 399, 490, 590, 601, 614–615); `readdirSync` after yt-dlp (58, 634)

**Current behavior:** Synchronous `existsSync`/`readdirSync` block the event loop briefly on each download request.

**Candidate change:** (a) Resolve yt-dlp path once at startup (or on first download) and cache it; avoid repeated `existsSync` in a loop. (b) Where acceptable, use async `fs.promises.readdir` / `fs.promises.access` so the event loop is not blocked.

**Impact:** Slightly better backend responsiveness under load and faster provider response times for download endpoints.

---

### 2.4 Postinstall always copies FFmpeg core

**Location:** `scripts/postinstall.js`

**Current behavior:** On every `npm install`, the script copies `node_modules/@ffmpeg/core/dist` to `public/ffmpeg` with `cpSync(..., { recursive: true })` with no check for “already up to date.”

**Candidate change:** Compare source and destination (e.g. by mtime or a small hash file) and skip `cpSync` when unchanged. Reduces redundant I/O on CI and local installs.

**Impact:** Faster and lighter installs; no effect on runtime execution.

---

## 3. Dev / tooling (optional)

### 3.1 Vite config and dev middleware in one file

**Location:** `vite.config.ts` (~580+ lines) with three large inline plugins (download-video, export-ranking-video, export-split-screen-video)

**Current behavior:** Config is parsed and executed on every dev run; large inline middleware can slow config load and make edits harder.

**Candidate change:** Move each dev middleware into a separate file (e.g. `vite-plugins/dev-download-video.ts`) and `defineConfig` only composes them. Improves maintainability; can slightly speed up config parsing if the middlewares are loaded lazily.

**Impact:** Mainly dev experience and config parse time; no direct impact on production build or app execution.

---

## 4. Summary table

| #   | Area        | Location / topic                    | Goal                          |
|-----|-------------|-------------------------------------|-------------------------------|
| 1.1 | Frontend    | App.tsx lazy → components barrel    | Per-route chunks, faster load |
| 1.2 | Frontend    | i18n.ts single file                 | Lazy locale, faster startup   |
| 1.3 | Build       | vite.config build options          | Vendor chunks, caching        |
| 1.4 | Frontend    | ffmpegEngine static imports        | Defer FFmpeg until use       |
| 1.5 | Frontend    | services/api barrel & API_ENDPOINTS| Smaller trees, lazy URLs     |
| 2.1 | Backend     | server.js top-level imports        | Faster cold start             |
| 2.2 | Backend     | No compression                     | Smaller responses             |
| 2.3 | Backend     | existsSync/readdirSync in routes   | Non-blocking, cached path     |
| 2.4 | Tooling     | postinstall.js copy every time      | Faster installs               |
| 3.1 | Dev         | vite.config inline plugins         | Cleaner config, parse time    |

---

**Next step:** Pick items to implement (e.g. 1.1, 1.2, 2.1, 2.2 first for high impact). No changes have been made to the codebase; this document is for identification only.
