# COOP/COEP setup (SharedArrayBuffer for Video Clipping)

This document describes how the project enables **SharedArrayBuffer** in the browser so the Video Clipping feature (FFmpeg.wasm) works in production.

---

## Why this is needed

- **SharedArrayBuffer** is only available when the page is **cross-origin isolated**.
- Browsers enable that only when the server sends:
  - **Cross-Origin-Opener-Policy (COOP):** `same-origin`
  - **Cross-Origin-Embedder-Policy (COEP):** `require-corp`
- Without these headers, `window.SharedArrayBuffer` is `undefined` and FFmpeg.wasm fails with “SharedArrayBuffer not available”.

---

## Method (what was configured)

### 1. Production server (Express / Railway)

The **Node server** that serves your app in production (`server.js`) sends COOP/COEP on **every response** via a middleware added near the top of the stack:

- **Cross-Origin-Opener-Policy:** `same-origin`
- **Cross-Origin-Embedder-Policy:** `require-corp`

So the HTML document and all assets (JS, CSS) from your app are served with these headers. After a full reload, the page is cross-origin isolated and SharedArrayBuffer is available.

**Where:** `server.js` — middleware runs before static files and the catch-all that serves `index.html`.

### 2. Dev server (Vite)

The **Vite** dev server is already configured to send the same headers when `enableCoopHeaders` is true in `vite.config.ts`:

- **Cross-Origin-Embedder-Policy:** `require-corp`
- **Cross-Origin-Opener-Policy:** `same-origin`

So in development, a **hard refresh** (Ctrl+Shift+R / Cmd+Shift+R) after the first load is enough for SharedArrayBuffer to be available.

---

## Step-by-step (no code change — verification only)

1. **Production (Railway)**  
   - Deploy with the current `server.js` (middleware already added).  
   - Open your app URL in a **new tab** (or full reload).  
   - In the console run: `console.log(window.SharedArrayBuffer)`.  
   - You should see a function (not `undefined`). Video Clipping should then work.

2. **Development (Vite)**  
   - Run `npm run dev`.  
   - Open the app, then do a **hard refresh** (Ctrl+Shift+R / Cmd+Shift+R).  
   - Same check: `console.log(window.SharedArrayBuffer)` should be defined.

---

## If something breaks after enabling COEP

**COEP: require-corp** means cross-origin resources (scripts, images, iframes) must explicitly allow being loaded. If a third-party resource doesn’t send suitable headers (e.g. `Cross-Origin-Resource-Policy: cross-origin` or CORS), the browser may block it.

- **Same-origin assets** (your JS/CSS from `/dist`, your API) are fine.
- If a **CDN or external script** stops loading, that host may need to send the right CORS/CORP headers; that’s a configuration change on that host, not in this app.
- As a last resort you could remove the COOP/COEP middleware (and lose SharedArrayBuffer / in-browser FFmpeg) until the external resource is fixed.

---

## Summary

| Environment   | How COOP/COEP are applied                          |
|---------------|----------------------------------------------------|
| **Production** | Middleware in `server.js` on every response         |
| **Development**| `vite.config.ts` → `server.headers` (when enabled) |

After deployment or dev refresh, the document and main script are served with COOP/COEP, so the page is cross-origin isolated and SharedArrayBuffer (and Video Clipping) works.
