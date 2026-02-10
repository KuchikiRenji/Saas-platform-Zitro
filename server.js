import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync, mkdirSync, readdirSync, writeFileSync, unlinkSync, createWriteStream } from 'node:fs';
import { spawn } from 'node:child_process';
import { platform } from 'node:os';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import multer from 'multer';
import { processRankingVideo } from './server/ffmpeg/rankingProcessor.js';
import { processSplitScreenVideo } from './server/ffmpeg/splitScreenProcessor.js';
import { downloadYouTubeViaEpctex, downloadYouTubeViaApifyOnly, downloadViaApifyVideoActor } from './server/apifyVideoDownload.js';
import { downloadViaApifyInstagram } from './server/apifyInstagramDownload.js';
import { downloadTikTokViaEpctex } from './server/apifyTikTokDownload.js';
import { ApifyClient } from 'apify-client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// --- Inlined TikTok downloaders (no separate server/*.js dependency for Railway) ---
function resolveYtDlpPath(projectRoot) {
  const venvWin = join(projectRoot, 'public', 'venv', 'Scripts', 'yt-dlp.exe');
  const venvUnix = join(projectRoot, 'public', 'venv', 'bin', 'yt-dlp');
  const candidates = [venvWin, venvUnix, '/usr/bin/yt-dlp', '/usr/local/bin/yt-dlp', 'yt-dlp'];
  for (const p of candidates) {
    if (p === 'yt-dlp') return p;
    if (existsSync(p)) return p;
  }
  return 'yt-dlp';
}

async function downloadTikTokViaYtDlpOnly(urlStr, safeId, downloadsDir, projectRoot) {
  const ytDlpPath = resolveYtDlpPath(projectRoot || __dirname);
  const outputTemplate = join(downloadsDir, `${safeId}.%(ext)s`);
  const runOne = (format) =>
    new Promise((resolve, reject) => {
      const args = ['-f', format, '--merge-output-format', 'mp4', '-o', outputTemplate, urlStr.trim()];
      const cookiesPath = join(projectRoot || __dirname, 'cookies.txt');
      const ytCookiesPath = join(projectRoot || __dirname, 'youtube_cookies.txt');
      if (existsSync(cookiesPath)) args.push('--cookies', cookiesPath);
      else if (existsSync(ytCookiesPath)) args.push('--cookies', ytCookiesPath);
      const proxyUrl = process.env.PROXY_URL?.replace(/\s+/g, '').trim()?.replace(/^["']|["']$/g, '');
      if (proxyUrl) args.push('--proxy', proxyUrl);
      const useImpersonate = /^(true|1|yes)$/i.test(String(process.env.TIKTOK_USE_IMPERSONATE ?? '').trim());
      if (useImpersonate) args.push('--impersonate', 'chrome');
      const child = spawn(ytDlpPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let stderr = '';
      child.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });
      child.on('error', reject);
      child.on('close', (code) => resolve({ code: code ?? -1, stderr }));
    });
  const attempts = ['bv*+ba/b', 'best[height<=1080]'];
  let lastStderr = '';
  for (const format of attempts) {
    const { code, stderr } = await runOne(format);
    lastStderr = stderr || '';
    if (code === 0) {
      const files = readdirSync(downloadsDir);
      const prefix = `${safeId}.`;
      const found = files.find((name) => name.startsWith(prefix) && name.toLowerCase().endsWith('.mp4'));
      if (found) return { fileName: found };
    }
  }
  throw new Error(lastStderr?.slice(0, 400) || 'TikTok download via yt-dlp failed');
}

function getClockworksDownloadUrlFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const candidates = [item.videoUrl, item.video_url, item.downloadUrl, item.download_url, item.downloadLink, item.directUrl, item.url].filter(Boolean);
  for (const u of candidates) {
    if (typeof u === 'string' && u.startsWith('http')) return u;
  }
  const mediaUrls = item.mediaUrls;
  if (Array.isArray(mediaUrls) && mediaUrls.length > 0) {
    const first = mediaUrls[0];
    const link = typeof first === 'string' ? first : first?.downloadLink ?? first?.url;
    if (link && typeof link === 'string' && link.startsWith('http')) return link;
  }
  return null;
}

async function downloadTikTokViaClockworks(urlStr, safeId, downloadsDir, token) {
  if (!urlStr || typeof urlStr !== 'string' || !urlStr.toLowerCase().includes('tiktok.com')) {
    throw new Error('TikTok download is only supported for TikTok URLs');
  }
  if (!token?.trim()) throw new Error('APIFY_TOKEN is required for TikTok Clockworks download');
  const trimmedUrl = urlStr.trim();
  console.log('[download-video] TikTok Clockworks: url="' + trimmedUrl + '"');
  const client = new ApifyClient({ token });
  const input = { postURLs: [trimmedUrl], shouldDownloadVideos: true, resultsPerPage: 1, scrapeRelatedVideos: false };
  const run = await client.actor('clockworks/tiktok-scraper').call(input);
  if (run.status !== 'SUCCEEDED') {
    throw new Error(`TikTok (Clockworks) run failed: status ${run.status}`);
  }
  let downloadUrl = null;
  const datasetId = run.defaultDatasetId;
  if (datasetId) {
    for (let attempt = 1; attempt <= 5; attempt++) {
      const { items: list } = await client.dataset(datasetId).listItems();
      const items = list || [];
      if (items.length > 0) {
        const first = items[0];
        if (first?.error) throw new Error(first.error.message || first.error || 'Clockworks returned an error');
        downloadUrl = getClockworksDownloadUrlFromItem(first);
        if (downloadUrl) break;
      }
      if (attempt < 5) await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  if (!downloadUrl && run.defaultKeyValueStoreId) {
    const store = client.keyValueStore(run.defaultKeyValueStoreId);
    const listResult = await store.listKeys();
    const keys = listResult?.items ?? [];
    for (const k of keys) {
      const key = typeof k === 'string' ? k : k?.key;
      if (!key) continue;
      const record = await store.getRecord(key);
      const value = record?.value;
      if (value instanceof Buffer && value.length > 0) {
        const fileName = `${safeId}.mp4`;
        writeFileSync(join(downloadsDir, fileName), value);
        return { fileName };
      }
      if (typeof value === 'string' && value.startsWith('http')) { downloadUrl = value; break; }
      if (typeof value === 'object' && value !== null) {
        const u = value.downloadUrl ?? value.download_url ?? value.videoUrl ?? value.url;
        if (u && typeof u === 'string' && u.startsWith('http')) { downloadUrl = u; break; }
      }
    }
  }
  if (!downloadUrl) throw new Error('Clockworks TikTok actor did not return a download URL.');
  const fileName = `${safeId}.mp4`;
  const localPath = join(downloadsDir, fileName);
  const fetchOpts = { signal: AbortSignal.timeout(120_000) };
  if (token && (downloadUrl.includes('api.apify.com') || downloadUrl.includes('storage.apify.com') || downloadUrl.includes('apify.com/v2/'))) {
    fetchOpts.headers = { Authorization: `Bearer ${token}` };
  }
  const res = await fetch(downloadUrl, fetchOpts);
  if (!res.ok && res.status === 403 && token && !fetchOpts.headers?.Authorization) {
    const retry = await fetch(downloadUrl, { ...fetchOpts, headers: { Authorization: `Bearer ${token}` } });
    if (retry.ok && retry.body) {
      await pipeline(Readable.fromWeb(retry.body), createWriteStream(localPath));
      return { fileName };
    }
  }
  if (!res.ok) throw new Error(`Failed to fetch TikTok video: HTTP ${res.status}`);
  if (!res.body) throw new Error('Empty response from TikTok download URL');
  await pipeline(Readable.fromWeb(res.body), createWriteStream(localPath));
  return { fileName };
}

// Enhanced font path helper with bold/italic support
const getFontPath = (family = 'Arial', bold = false, italic = false) => {
  const os = platform();

  // Map font family to actual font files
  const fontMap = {
    'Arial': {
      regular: os === 'win32' ? 'C:/Windows/Fonts/arial.ttf' :
               os === 'darwin' ? '/System/Library/Fonts/Helvetica.ttc' :
               '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
      bold: os === 'win32' ? 'C:/Windows/Fonts/arialbd.ttf' :
            os === 'darwin' ? '/System/Library/Fonts/Helvetica.ttc' :
            '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
      italic: os === 'win32' ? 'C:/Windows/Fonts/ariali.ttf' :
              os === 'darwin' ? '/System/Library/Fonts/Helvetica.ttc' :
              '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf',
      boldItalic: os === 'win32' ? 'C:/Windows/Fonts/arialbi.ttf' :
                  os === 'darwin' ? '/System/Library/Fonts/Helvetica.ttc' :
                  '/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf'
    },
    'Inter': {
      regular: os === 'win32' ? 'C:/Windows/Fonts/Inter-Regular.ttf' :
               os === 'darwin' ? '/System/Library/Fonts/Supplemental/Inter-Regular.otf' :
               '/usr/share/fonts/truetype/inter/Inter-Regular.ttf',
      bold: os === 'win32' ? 'C:/Windows/Fonts/Inter-Bold.ttf' :
            os === 'darwin' ? '/System/Library/Fonts/Supplemental/Inter-Bold.otf' :
            '/usr/share/fonts/truetype/inter/Inter-Bold.ttf'
    },
    'Oswald': {
      regular: os === 'win32' ? 'C:/Windows/Fonts/Oswald-Regular.ttf' :
               os === 'darwin' ? '/System/Library/Fonts/Supplemental/Oswald-Regular.ttf' :
               '/usr/share/fonts/truetype/oswald/Oswald-Regular.ttf',
      bold: os === 'win32' ? 'C:/Windows/Fonts/Oswald-Bold.ttf' :
            os === 'darwin' ? '/System/Library/Fonts/Supplemental/Oswald-Bold.ttf' :
            '/usr/share/fonts/truetype/oswald/Oswald-Bold.ttf'
    }
  };

  const fontPaths = fontMap[family] || fontMap['Arial'];

  if (bold && italic) {
    return fontPaths.boldItalic || fontPaths.bold || fontPaths.regular;
  } else if (bold) {
    return fontPaths.bold || fontPaths.regular;
  } else if (italic) {
    return fontPaths.italic || fontPaths.regular;
  }

  return fontPaths.regular;
};

// Helper to escape FFmpeg text strings
const escapeFFmpegText = (text) => {
  if (!text) return '';
  // FFmpeg uses : as separator, need to escape it
  return text.replace(/'/g, "\\'")
             .replace(/:/g, "\\:")
             .replace(/\[/g, "\\[")
             .replace(/\]/g, "\\]")
             .replace(/,/g, "\\,")
             .replace(/;/g, "\\;");
};

// Convert hex color to FFmpeg format with proper alpha support
const hexToFFmpegColor = (hex, alpha = 1) => {
  // Remove # if present
  hex = hex.replace('#', '');

  // Convert to BGR format (FFmpeg uses BGR not RGB)
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);
  const a = Math.round(alpha * 255);

  // Format as 0xRRGGBBAA for FFmpeg
  const bgr = ((b << 16) | (g << 8) | r).toString(16).padStart(6, '0');
  const alphaHex = a.toString(16).padStart(2, '0');

  return `0x${bgr}${alphaHex}`;
};

// Calculate accurate positions matching frontend preview
const calculateTitlePosition = (titlePosition, titleStyle, outputWidth, outputHeight) => {
  // Frontend uses percentage-based positioning with translate(-50%, 0) for centering
  const x = (titlePosition.x / 100) * outputWidth;
  const y = (titlePosition.y / 100) * outputHeight;

  // Frontend scales font by 0.6 for preview, we need to match this ratio
  const fontSize = Math.round((titleStyle.fontSize || 24) * (outputWidth / 1080) * 0.6);

  // FFmpeg drawtext positioning to match CSS translate(-50%, 0)
  // We need to center the text horizontally
  const xExpression = `(${x}-text_w/2)`;

  return {
    x: xExpression,
    y: Math.round(y),
    fontSize
  };
};

// Calculate ranking graphic position matching frontend constraints
const calculateRankingPosition = (position, size, outputWidth, outputHeight) => {
  const scaledSize = Math.round(size * (outputWidth / 1080));
  const padding = Math.round(scaledSize * 0.2);

  // Frontend constrains to top 30% of container
  const maxTopPercent = 0.3;
  const constrainedHeight = outputHeight * maxTopPercent;

  let x, y;

  switch (position) {
    case 'top-left':
      x = padding;
      y = padding;
      break;
    case 'top-right':
      x = outputWidth - scaledSize - padding;
      y = padding;
      break;
    case 'bottom-left':
      // Frontend remaps bottom positions to top area
      x = padding;
      y = Math.min(padding + scaledSize * 0.5, constrainedHeight - scaledSize);
      break;
    case 'bottom-right':
      // Frontend remaps bottom positions to top area
      x = outputWidth - scaledSize - padding;
      y = Math.min(padding + scaledSize * 0.5, constrainedHeight - scaledSize);
      break;
    case 'center':
      x = Math.round((outputWidth - scaledSize) / 2);
      y = Math.round(constrainedHeight / 2 - scaledSize / 2);
      break;
    default:
      x = padding;
      y = padding;
  }

  return { x, y, size: scaledSize };
};

// Build transition filters for xfade
const buildTransitionFilter = (transitionSettings, videoCount, clipDurations) => {
  if (!transitionSettings || transitionSettings.type === 'none' || videoCount < 2) {
    return null;
  }

  const { type, duration } = transitionSettings;
  const transitionDuration = Math.min(duration || 0.5, 2); // Cap at 2 seconds

  // Map frontend transition types to FFmpeg xfade transitions
  const transitionMap = {
    'fade': 'fade',
    'wipe-left': 'wipeleft',
    'wipe-right': 'wiperight',
    'wipe-up': 'wipeup',
    'wipe-down': 'wipedown',
    'slide-left': 'slideleft',
    'slide-right': 'slideright',
    // These need custom implementation
    'zoom-in': 'fade', // Fallback to fade for now
    'zoom-out': 'fade', // Fallback to fade for now
    'blur': 'fade', // Fallback to fade for now
    'glitch': 'fade', // Fallback to fade for now
    'rotate': 'fade', // Fallback to fade for now
    'cube': 'fade' // Fallback to fade for now
  };

  const ffmpegTransition = transitionMap[type] || 'fade';

  return {
    type: ffmpegTransition,
    duration: transitionDuration
  };
};

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
// Reject invalid percent-encoded paths to avoid URIError (e.g. /%c0) crashing the server
app.use((req, res, next) => {
  const pathPart = (req.url || '').split('?')[0];
  try {
    decodeURIComponent(pathPart);
  } catch (e) {
    if (e instanceof URIError) {
      return res.status(400).setHeader('Content-Type', 'text/plain').send('Bad Request: invalid path encoding');
    }
    throw e;
  }
  next();
});
// COOP/COEP so SharedArrayBuffer is available (FFmpeg.wasm / Video Clipping)
app.use((_req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  next();
});
// Allow larger payloads for ranking/split-screen export (multipart handled by multer; JSON/urlencoded for other routes).
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const downloadsDir = join(__dirname, 'downloads');
if (!existsSync(downloadsDir)) {
  mkdirSync(downloadsDir, { recursive: true });
}

const uploadsDir = join(__dirname, 'uploads');
if (!existsSync(uploadsDir)) {
  mkdirSync(uploadsDir, { recursive: true });
}

const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 100 * 1024 * 1024 }
});

app.get('/health', (_req, res) => {
  res.status(200).send('OK');
});

// Require Authorization: Bearer <token> for feature APIs (client sends session from getAuthHeaders).
function requireAuth(req, res, next) {
  const auth = req.headers?.authorization;
  const token = typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
  }
  req.authToken = token;
  next();
}

// Serve downloaded videos
app.use('/downloads', express.static(downloadsDir));

/** True if URL is Apify key-value store or dataset storage (requires Authorization: Bearer token). */
function isApifyStorageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const u = url.toLowerCase();
  return u.includes('api.apify.com') || u.includes('storage.apify.com') || u.includes('apify.com/v2/');
}

/** Get video duration in seconds from a local file using ffprobe. Returns null on failure. */
function getVideoDurationFromFile(filePath) {
  if (!filePath || !existsSync(filePath)) return null;
  return new Promise((resolve) => {
    const proc = spawn('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    proc.stdout?.on('data', (chunk) => { out += chunk; });
    proc.on('error', () => resolve(null));
    proc.on('close', (code) => {
      if (code !== 0) return resolve(null);
      const num = parseFloat(out?.trim());
      resolve(Number.isFinite(num) && num >= 0 ? num : null);
    });
  });
}

// Download remote video. Architecture: POST { url or urls: [url] } → Apify (RESIDENTIAL on Railway) → Poll run → Dataset/Key-Value → Return { url, title?, duration? }.
app.post('/api/download-video', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const urlOrFirst = body.url ?? (Array.isArray(body.urls) ? body.urls[0] : undefined);

    if (typeof urlOrFirst !== 'string' || !urlOrFirst.trim()) {
      return res.status(400).json({ error: 'Missing or invalid URL. Send { url: "..." } or { urls: ["..."] }.' });
    }

    const urlStr = urlOrFirst.trim();
    const videoIdFromUrl = urlStr.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/)?.[1] ?? '';
    console.log(`[download-video] Step 1 — POST body received: url="${urlStr}" videoId=${videoIdFromUrl || '(none)'}`);

    const allowedHosts = ['tiktok.com', 'instagram.com', 'youtube.com', 'youtu.be'];
    const lowerUrl = urlStr.toLowerCase();
    const isAllowed = allowedHosts.some((host) => lowerUrl.includes(host));
    if (!isAllowed) {
      return res.status(400).json({ error: 'Unsupported video host' });
    }

    const safeId = Buffer.from(`${Date.now()}-${Math.random()}`)
      .toString('base64')
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 16);

    const apifyToken = process.env.APIFY_TOKEN?.trim();
    const isYouTube = lowerUrl.includes('youtube.com') || lowerUrl.includes('youtu.be');
    const isInstagram = lowerUrl.includes('instagram.com');
    const isTikTok = lowerUrl.includes('tiktok.com');
    let youtubeApifyFetchFailed = false;

    // TikTok: when TIKTOK_USE_APIFY=true, try clockworks/tiktok-scraper first, then epctex, then yt-dlp. Otherwise yt-dlp only.
    const useTikTokApify = apifyToken && /^(true|1|yes)$/i.test(String(process.env.TIKTOK_USE_APIFY ?? '').trim());
    if (isTikTok) {
      const addDuration = async (fileName) => {
        const payload = { url: `/downloads/${fileName}` };
        const durationSec = await getVideoDurationFromFile(join(downloadsDir, fileName));
        if (durationSec != null && Number.isFinite(durationSec)) payload.duration = durationSec;
        return res.status(200).json(payload);
      };
      if (useTikTokApify) {
        try {
          const result = await downloadTikTokViaClockworks(urlStr, safeId, downloadsDir, apifyToken);
          return await addDuration(result.fileName);
        } catch (err) {
          console.warn('TikTok (Apify Clockworks) failed, trying Epctex:', err?.message || err);
        }
        try {
          const result = await downloadTikTokViaEpctex(urlStr, safeId, downloadsDir, apifyToken);
          return await addDuration(result.fileName);
        } catch (err) {
          console.warn('TikTok (Apify Epctex) failed, falling back to yt-dlp:', err?.message || err);
        }
      }
      try {
        const result = await downloadTikTokViaYtDlpOnly(urlStr, safeId, downloadsDir, __dirname);
        return await addDuration(result.fileName);
      } catch (err) {
        console.error('TikTok (yt-dlp) failed:', err?.message || err);
        return res.status(500).json({
          error: err?.message || 'TikTok download failed',
          code: 'TIKTOK_YTDLP_FAILED',
        });
      }
    }

    // yt-dlp availability (used for YouTube Apify 403 fallback)
    const venvYtDlpEarly = platform() === 'win32'
      ? join(__dirname, 'public', 'venv', 'Scripts', 'yt-dlp.exe')
      : join(__dirname, 'public', 'venv', 'bin', 'yt-dlp');
    const ytDlpPathsEarly = [venvYtDlpEarly, '/usr/bin/yt-dlp', '/usr/local/bin/yt-dlp'];
    const ytDlpAvailableEarly = ytDlpPathsEarly.some((p) => existsSync(p));

    // In production, YouTube requires APIFY_TOKEN (set in Railway Variables; .env is not uploaded).
    if (process.env.NODE_ENV === 'production' && isYouTube && !apifyToken) {
      return res.status(503).json({
        error: 'YouTube download is not configured. Set APIFY_TOKEN in Railway (Your Service → Variables). The .env file is not uploaded to GitHub.',
        code: 'APIFY_TOKEN_NOT_SET',
      });
    }

    // YouTube: Apify first (skip in dev when YOUTUBE_SKIP_APIFY_IN_DEV=true to use local yt-dlp only).
    const skipApifyForYouTubeInDev = process.env.NODE_ENV !== 'production' && /^(true|1|yes)$/i.test(String(process.env.YOUTUBE_SKIP_APIFY_IN_DEV ?? '').trim());
    if (skipApifyForYouTubeInDev && isYouTube) {
      console.log('📥 YouTube: YOUTUBE_SKIP_APIFY_IN_DEV=true, using local yt-dlp only.');
    }
    if (apifyToken && isYouTube && !skipApifyForYouTubeInDev) {
      let result = null;
      try {
        console.log('[download-video] Step 2 — Sending to Apify: url="' + urlStr + '"');
        console.log('📥 YouTube: starting Apify actor (thenetaji/youtube-video-downloader)...');
        result = await downloadYouTubeViaApifyOnly(urlStr, apifyToken);
      } catch (err) {
        if (ytDlpAvailableEarly) {
          console.warn('YouTube (Apify) failed, falling back to yt-dlp:', err?.message || err);
          youtubeApifyFetchFailed = true;
        } else {
          console.error('YouTube (Apify) failed:', err?.message || err);
          return res.status(500).json({
            error: err?.message || 'YouTube download failed',
            code: 'YOUTUBE_APIFY_FAILED',
          });
        }
      }
      if (result) {
        try {
          const fileName = `${safeId}.mp4`;
          const localPath = join(downloadsDir, fileName);
          const fetchOpts = { signal: AbortSignal.timeout(120_000) };
          if (apifyToken && isApifyStorageUrl(result.downloadUrl)) {
            fetchOpts.headers = { Authorization: `Bearer ${apifyToken}` };
          }
          let fileRes = await fetch(result.downloadUrl, fetchOpts);
          if (!fileRes.ok && fileRes.status === 403 && apifyToken && !fetchOpts.headers?.Authorization) {
            fileRes = await fetch(result.downloadUrl, { ...fetchOpts, headers: { Authorization: `Bearer ${apifyToken}` } });
          }
          if (!fileRes.ok) {
            throw new Error(`Failed to fetch video from Apify CDN: HTTP ${fileRes.status}`);
          }
          const body = fileRes.body;
          if (!body) throw new Error('Empty response from Apify download URL');
          await pipeline(Readable.fromWeb(body), createWriteStream(localPath));
          console.log('✅ YouTube: Apify run succeeded; file saved, returning local URL.');
          const payload = { url: `/downloads/${fileName}` };
          if (result.title != null && typeof result.title === 'string') payload.title = result.title;
          if (result.duration != null && Number.isFinite(result.duration)) payload.duration = result.duration;
          return res.status(200).json(payload);
        } catch (err) {
          if (ytDlpAvailableEarly) {
            console.warn('YouTube (Apify fetch) failed, falling back to yt-dlp:', err?.message || err);
            youtubeApifyFetchFailed = true;
          } else {
            console.error('YouTube (Apify fetch) failed:', err?.message || err);
            return res.status(500).json({
              error: err?.message || 'YouTube download failed',
              code: 'YOUTUBE_APIFY_FAILED',
            });
          }
        }
      }
      /* If result was null or fetch failed, youtubeApifyFetchFailed may be set; fall through to yt-dlp. */
    }

    if (!youtubeApifyFetchFailed && apifyToken && isInstagram) {
      console.log('📥 Downloading Instagram via Apify instagram-scraper:', urlStr);
      try {
        const { fileName } = await downloadViaApifyInstagram(urlStr, safeId, downloadsDir, apifyToken);
        const payload = { url: `/downloads/${fileName}` };
        const durationSec = await getVideoDurationFromFile(join(downloadsDir, fileName));
        if (durationSec != null && Number.isFinite(durationSec)) payload.duration = durationSec;
        return res.status(200).json(payload);
      } catch (err) {
        console.error('Apify Instagram download error:', err);
        // In production, don't fall back to yt-dlp for Instagram - it requires login cookies
        if (process.env.NODE_ENV === 'production') {
          const errorMsg = err?.message || 'Apify download failed';
          return res.status(500).json({
            error: 'Instagram download failed. ' + errorMsg,
            details: 'Instagram requires authentication. The video may be private or Instagram is blocking the request.',
            code: 'APIFY_INSTAGRAM_FAILED',
          });
        }
        console.log('Falling back to local yt-dlp for Instagram (development only)...');
      }
    }

    // Local yt-dlp: check project public/venv first, then system paths.
    const venvYtDlp = platform() === 'win32'
      ? join(__dirname, 'public', 'venv', 'Scripts', 'yt-dlp.exe')
      : join(__dirname, 'public', 'venv', 'bin', 'yt-dlp');
    const ytDlpPaths = [venvYtDlp, '/usr/bin/yt-dlp', '/usr/local/bin/yt-dlp'];
    const ytDlpAvailable = ytDlpPaths.some((p) => existsSync(p));
    if (process.env.NODE_ENV === 'production' && !ytDlpAvailable) {
      return res.status(503).json({
        error: 'Video download is not available in this environment. TikTok/Instagram require yt-dlp.',
        code: 'YT_DLP_NOT_INSTALLED',
      });
    }

    const outputTemplate = join(downloadsDir, `${safeId}.%(ext)s`);
    let ytDlpPath = 'yt-dlp';
    for (const p of ytDlpPaths) {
      if (existsSync(p)) {
        ytDlpPath = p;
        break;
      }
    }

    // Local yt-dlp: TikTok, Instagram fallback only. YouTube is handled by Apify only (no yt-dlp on Railway).
    const runYtDlp = (format, extractorArgs = null, opts = {}) =>
      new Promise((resolve, reject) => {
        const { skipProxy = false } = opts;
        const args = ['-f', format, '--merge-output-format', 'mp4', '-o', outputTemplate, urlStr];
        const cookiesPath = join(__dirname, 'cookies.txt');
        const ytCookiesPath = join(__dirname, 'youtube_cookies.txt');
        if (existsSync(cookiesPath)) args.push('--cookies', cookiesPath);
        else if (existsSync(ytCookiesPath)) args.push('--cookies', ytCookiesPath);
        if (!skipProxy) {
          let proxyUrl = process.env.PROXY_URL?.replace(/\s+/g, '').trim();
          if (proxyUrl) {
            proxyUrl = proxyUrl.replace(/^["']|["']$/g, '');
            if (proxyUrl) args.push('--proxy', proxyUrl);
          }
        }
        const useTikTokImpersonate = /^(true|1|yes)$/i.test(String(process.env.TIKTOK_USE_IMPERSONATE ?? '').trim());
        if (isTikTok && useTikTokImpersonate) args.push('--impersonate', 'chrome');
        const child = spawn(ytDlpPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
        let stderr = '';
        child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
        child.on('error', reject);
        child.on('close', (code) => resolve({ code: code ?? -1, stderr }));
      });

    const findOutputFile = () => {
      try {
        const files = readdirSync(downloadsDir);
        const prefix = `${safeId}.`;
        const candidates = files.filter(
          (name) => name.startsWith(prefix) && name.toLowerCase().endsWith('.mp4')
        );
        return candidates.length > 0 ? candidates[0] : null;
      } catch (e) {
        console.error('Error reading downloads directory:', e);
        return null;
      }
    };

    const hasProxy = !!(process.env.PROXY_URL?.replace(/\s+/g, '').trim().replace(/^["']|["']$/g, ''));
    const skipProxyForYouTubeFallback = youtubeApifyFetchFailed && isYouTube;
    if (skipProxyForYouTubeFallback) {
      console.log('🔍 yt-dlp path:', ytDlpPath, '| URL:', urlStr, '| Proxy: no (YouTube Apify fallback)');
    } else {
      console.log('🔍 yt-dlp path:', ytDlpPath, '| URL:', urlStr, '| Proxy:', hasProxy ? 'yes' : 'no');
    }

    const ytDlpAttempts = [['bv*+ba/b', null], ['best[height<=1080]', null]];

    let lastStderr = '';
    for (let i = 0; i < ytDlpAttempts.length; i++) {
      const [format, extractorArgs] = ytDlpAttempts[i];
      const opts = skipProxyForYouTubeFallback ? { skipProxy: true } : {};
      let result;
      try {
        result = await runYtDlp(format, extractorArgs, opts);
      } catch (err) {
        console.error('yt-dlp spawn error:', err);
        const error = /** @type {any} */ (err);
        if (error?.code === 'ENOENT') {
          return res.status(500).json({ error: 'yt-dlp is not installed or not found in PATH on the server.' });
        }
        return res.status(500).json({ error: 'Failed to start video download' });
      }
      lastStderr = result.stderr || '';
      if (result.code === 0) break;
      const is407ProxyAuth = hasProxy && /407|Proxy Authentication Required/i.test(lastStderr);
      if (is407ProxyAuth) {
        console.warn('yt-dlp failed with 407 Proxy Authentication Required. Retrying without proxy.');
        try {
          result = await runYtDlp(format, extractorArgs, { skipProxy: true });
          lastStderr = result.stderr || '';
          if (result.code === 0) break;
        } catch (_) {
          lastStderr = result?.stderr || lastStderr;
        }
      }
      if (result.code === 0) break;
      if (i < ytDlpAttempts.length - 1) {
        console.warn(`❌ yt-dlp attempt ${i + 1} failed, trying next...`, lastStderr?.slice(0, 200));
      } else {
        const details = lastStderr || 'No error output from yt-dlp';
        const isInstagram = lowerUrl.includes('instagram.com');
        const needsLogin = /login required|rate-limit|cookies|authentication/i.test(details);
        const is407Proxy = /407|Proxy Authentication Required/i.test(details);
        let friendlyError = 'Video download failed';
        if (isInstagram && needsLogin) {
          friendlyError = 'Instagram requires login. Add cookies.txt (from a logged-in Instagram session) to the project root, or upload the video file manually.';
        } else if (is407Proxy && hasProxy) {
          friendlyError = 'Proxy requires authentication. Set PROXY_URL with credentials (e.g. http://user:pass@host:port) or unset PROXY_URL to try without proxy.';
        }
        return res.status(500).json({
          error: friendlyError,
          details,
        });
      }
    }

    const finalFileName = findOutputFile();
    if (!finalFileName) {
      console.error('yt-dlp finished but MP4 not found for id:', safeId);
      return res.status(500).json({
        error: 'Video file not created. Make sure FFmpeg is installed and in your PATH. See WINDOWS_SETUP.md for details.',
      });
    }

    const payload = { url: `/downloads/${finalFileName}` };
    const durationSec = await getVideoDurationFromFile(join(downloadsDir, finalFileName));
    if (durationSec != null && Number.isFinite(durationSec)) payload.duration = durationSec;
    return res.status(200).json(payload);
  } catch (error) {
    console.error('Download endpoint error:', error);
    return res.status(500).json({ error: 'Unexpected server error' });
  }
});

// Enhanced modular ranking video export
app.post('/api/export-ranking-video', requireAuth, upload.fields([
  { name: 'videos', maxCount: 10 },
  { name: 'backgroundMusic', maxCount: 1 }
]), async (req, res) => {
  try {
    const result = await processRankingVideo(req, res, { downloadsDir });

    // If processRankingVideo didn't send response, send it now
    if (!res.headersSent) {
      res.status(200).json(result);
    }
  } catch (error) {
    console.error('Export error:', error);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Video export failed',
        message: error.message
      });
    }
  }
});

// Keep the old implementation as backup (remove after testing)
app.post('/api/export-ranking-video-old', upload.fields([
  { name: 'videos', maxCount: 10 },
  { name: 'backgroundMusic', maxCount: 1 }
]), async (req, res) => {
  const uploadedFiles = [];

  try {
    console.log('📦 Enhanced ranking video export request received');

    const { config } = req.body;
    if (!config) {
      return res.status(400).json({ error: 'Missing config parameter' });
    }

    const parsedConfig = JSON.parse(config);
    const {
      clipDurations,
      trimStarts,
      title,
      titlePosition,
      titleStyle,
      background,
      videoHeight,
      fps = 30,
      quality = '1080p',
      transitionSettings,
      backgroundMusic,
      rankingGraphic,
      overlays,
      captions
    } = parsedConfig;

    const files = req.files?.videos || [];
    const musicFile = req.files?.backgroundMusic?.[0];

    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No video files uploaded' });
    }

    console.log(`📹 Processing ${files.length} videos with quality: ${quality}`);
    if (musicFile) {
      console.log('🎵 Background music file uploaded');
    }

    // Output settings based on quality
    let outputWidth, outputHeight, crf, preset, bitrate;

    switch (quality) {
      case '720p':
        outputWidth = 720;
        outputHeight = 1280;
        crf = '23';
        preset = 'fast';
        bitrate = '3M';
        break;
      case '4k':
        outputWidth = 2160;
        outputHeight = 3840;
        crf = '15';
        preset = 'slow';
        bitrate = '20M';
        break;
      default: // 1080p
        outputWidth = 1080;
        outputHeight = 1920;
        crf = '18';
        preset = 'medium';
        bitrate = '8M';
    }

    console.log(`📐 Export dimensions: ${outputWidth}x${outputHeight}`);

    // Calculate video area (where videos are shown)
    const videoAreaHeight = Math.round((videoHeight / 100) * outputHeight);
    const videoAreaY = outputHeight - videoAreaHeight;

    // Prepare output path
    const outputId = Buffer.from(`${Date.now()}-${Math.random()}`)
      .toString('base64')
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 16);
    const outputPath = join(downloadsDir, `ranking_${outputId}.mp4`);

    // Build FFmpeg command
    const inputs = [];
    const filterComplex = [];

    // Add video inputs
    for (let i = 0; i < files.length; i++) {
      inputs.push('-i', files[i].path);
      uploadedFiles.push(files[i].path);
    }

    // Add background music if provided
    let musicIndex = -1;
    if (musicFile) {
      musicIndex = files.length;
      inputs.push('-i', musicFile.path);
      uploadedFiles.push(musicFile.path);
    }

    // Build filter complex chain
    let currentVideoStream = '';
    let videoStreams = [];

    // Step 1: Process each video (trim, scale, position)
    for (let i = 0; i < files.length; i++) {
      const trimStart = trimStarts?.[i] || 0;
      const duration = clipDurations?.[i] || 5;

      // Trim and reset PTS
      filterComplex.push(
        `[${i}:v]trim=start=${trimStart}:duration=${duration},setpts=PTS-STARTPTS,` +
        `scale=${outputWidth}:${videoAreaHeight}:force_original_aspect_ratio=decrease:flags=lanczos,` +
        `pad=${outputWidth}:${videoAreaHeight}:(ow-iw)/2:(oh-ih)/2:color=${background}[v${i}scaled]`
      );

      // Create full frame with video positioned at bottom
      filterComplex.push(
        `color=c=${background}:s=${outputWidth}x${outputHeight}:d=${duration}[bg${i}]`,
        `[bg${i}][v${i}scaled]overlay=0:${videoAreaY}[v${i}full]`
      );

      videoStreams.push(`[v${i}full]`);
    }

    // Step 2: Apply transitions or concatenate
    const transition = buildTransitionFilter(transitionSettings, files.length, clipDurations);

    if (transition && files.length > 1) {
      console.log(`🎬 Applying ${transition.type} transitions (${transition.duration}s)`);

      // Use xfade for transitions between clips
      let currentStream = videoStreams[0];

      for (let i = 1; i < videoStreams.length; i++) {
        const prevDuration = clipDurations?.[i - 1] || 5;
        const offset = prevDuration - transition.duration;

        filterComplex.push(
          `${currentStream}${videoStreams[i]}xfade=transition=${transition.type}:` +
          `duration=${transition.duration}:offset=${offset}[xfade${i}]`
        );

        currentStream = `[xfade${i}]`;
      }

      currentVideoStream = currentStream;
    } else {
      // Simple concatenation without transitions
      filterComplex.push(
        `${videoStreams.join('')}concat=n=${files.length}:v=1:a=0[concatenated]`
      );
      currentVideoStream = '[concatenated]';
    }

    // Step 3: Add title with accurate positioning
    if (title && titleStyle) {
      const titlePos = calculateTitlePosition(titlePosition, titleStyle, outputWidth, outputHeight);
      const textColor = hexToFFmpegColor(titleStyle.color);
      const strokeColor = hexToFFmpegColor(titleStyle.strokeColor || '#000000');
      const strokeWidth = Math.round((titleStyle.strokeWidth || 2) * (outputWidth / 1080));
      const fontPath = getFontPath(titleStyle.fontFamily, titleStyle.bold, titleStyle.italic);

      console.log(`📝 Title: fontSize=${titlePos.fontSize}, x=${titlePos.x}, y=${titlePos.y}`);

      // Build drawtext filter with all styling
      const drawtextFilter =
        `drawtext=text='${escapeFFmpegText(title)}':` +
        `fontfile='${fontPath}':` +
        `fontsize=${titlePos.fontSize}:` +
        `fontcolor=${textColor}:` +
        `x=${titlePos.x}:` +
        `y=${titlePos.y}:` +
        `borderw=${strokeWidth}:` +
        `bordercolor=${strokeColor}`;

      filterComplex.push(
        `${currentVideoStream}${drawtextFilter}[withTitle]`
      );

      currentVideoStream = '[withTitle]';
    }

    // Step 4: Add ranking graphics with accurate positioning
    if (rankingGraphic && rankingGraphic.style) {
      console.log('🎨 Adding ranking graphics:', rankingGraphic);

      const RANKING_COLORS = {
        number: '#3b82f6',
        badge: '#8b5cf6',
        medal: '#f59e0b',
        trophy: '#10b981',
        custom: '#ec4899'
      };

      const color = RANKING_COLORS[rankingGraphic.style] || '#3b82f6';
      const { x, y, size } = calculateRankingPosition(
        rankingGraphic.position,
        rankingGraphic.size || 80,
        outputWidth,
        outputHeight
      );

      // Build ranking graphics for each video clip
      let accumulatedTime = 0;
      const rankingFilters = [];

      for (let i = 0; i < files.length; i++) {
        const clipDuration = clipDurations?.[i] || 5;
        const startTime = accumulatedTime;
        const endTime = accumulatedTime + clipDuration;
        const rank = i + 1;

        // Draw background box
        const boxColor = hexToFFmpegColor(color);
        rankingFilters.push(
          `drawbox=x=${x}:y=${y}:w=${size}:h=${size}:` +
          `color=${boxColor}:t=fill:` +
          `enable='between(t,${startTime},${endTime})'`
        );

        // Draw rank number
        const fontSize = Math.round(size * 0.5);
        const textX = x + Math.round(size / 2);
        const textY = y + Math.round(size / 2);

        rankingFilters.push(
          `drawtext=text='${rank}':` +
          `fontfile='${getFontPath('Arial', true, false)}':` +
          `fontsize=${fontSize}:` +
          `fontcolor=0xFFFFFF:` +
          `x=${textX - fontSize / 4}:` +
          `y=${textY - fontSize / 2}:` +
          `enable='between(t,${startTime},${endTime})'`
        );

        accumulatedTime += clipDuration;
      }

      // Apply all ranking filters
      if (rankingFilters.length > 0) {
        const rankingFilter = rankingFilters.join(',');
        filterComplex.push(
          `${currentVideoStream}${rankingFilter}[withRanking]`
        );
        currentVideoStream = '[withRanking]';
      }
    }

    // Step 5: Handle audio (background music mixing)
    let audioStream = '';

    if (musicFile && backgroundMusic) {
      console.log('🎵 Processing background music');

      const musicVolume = (backgroundMusic.volume || 50) / 100;
      const totalDuration = clipDurations.reduce((sum, d) => sum + (d || 5), 0);

      // Build audio filter chain
      const audioFilters = [];

      // Adjust music volume
      audioFilters.push(`[${musicIndex}:a]volume=${musicVolume}`);

      // Apply fade in if enabled
      if (backgroundMusic.fadeIn) {
        audioFilters[audioFilters.length - 1] += ',afade=t=in:st=0:d=2';
      }

      // Apply fade out if enabled
      if (backgroundMusic.fadeOut) {
        audioFilters[audioFilters.length - 1] += `,afade=t=out:st=${totalDuration - 2}:d=2`;
      }

      audioFilters[audioFilters.length - 1] += ',aloop=loop=-1:size=2e+09[music]';

      // For now, just use music as the audio track
      // TODO: Mix with video audio if needed
      audioStream = '[music]';

      // Add audio filters to filterComplex
      filterComplex.push(...audioFilters);
    }

    // Final output stream
    filterComplex.push(
      `${currentVideoStream}format=yuv420p[outv]`
    );

    // Build complete filter complex string
    const filterComplexStr = filterComplex.join(';');

    // Build FFmpeg command arguments
    const ffmpegArgs = [
      ...inputs,
      '-filter_complex', filterComplexStr,
      '-map', '[outv]'
    ];

    // Add audio mapping if we have audio
    if (audioStream) {
      ffmpegArgs.push('-map', audioStream);
      ffmpegArgs.push('-c:a', 'aac', '-b:a', '192k');
    }

    // Video encoding settings
    ffmpegArgs.push(
      '-c:v', 'libx264',
      '-preset', preset,
      '-crf', crf,
      '-b:v', bitrate,
      '-maxrate', bitrate,
      '-bufsize', `${parseInt(bitrate) * 2}M`,
      '-r', fps.toString(),
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', // Optimize for streaming
      '-y',
      outputPath
    );

    console.log('🎬 Starting FFmpeg with enhanced accuracy...');

    // Execute FFmpeg
    const ffmpegProcess = spawn('ffmpeg', ffmpegArgs, {
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stderr = '';
    let lastProgress = 0;

    ffmpegProcess.stderr.on('data', (chunk) => {
      stderr += chunk.toString();

      // Parse progress
      const progressMatch = stderr.match(/time=(\d+):(\d+):(\d+\.\d+)/);
      if (progressMatch) {
        const hours = parseInt(progressMatch[1]);
        const minutes = parseInt(progressMatch[2]);
        const seconds = parseFloat(progressMatch[3]);
        const currentTime = hours * 3600 + minutes * 60 + seconds;
        const totalDuration = clipDurations.reduce((sum, d) => sum + (d || 5), 0);
        const progress = Math.min(100, Math.round((currentTime / totalDuration) * 100));

        if (progress > lastProgress) {
          console.log(`⏳ Progress: ${progress}%`);
          lastProgress = progress;
        }
      }
    });

    ffmpegProcess.on('error', (err) => {
      console.error('❌ FFmpeg spawn error:', err);

      // Cleanup
      uploadedFiles.forEach(f => {
        try { unlinkSync(f); } catch (e) {}
      });

      return res.status(500).json({
        error: 'FFmpeg processing failed to start',
        details: err.message
      });
    });

    ffmpegProcess.on('close', (code) => {
      // Cleanup uploaded files
      uploadedFiles.forEach(f => {
        try { unlinkSync(f); } catch (e) {}
      });

      if (code !== 0) {
        console.error('❌ FFmpeg exited with code', code);
        console.error('FFmpeg stderr:', stderr.slice(-2000)); // Last 2000 chars

        return res.status(500).json({
          error: 'Video processing failed',
          details: stderr.slice(-1000)
        });
      }

      console.log('✅ Video exported successfully with enhanced accuracy:', outputPath);

      // Return the download URL
      const fileUrl = `/downloads/ranking_${outputId}.mp4`;
      return res.status(200).json({
        url: fileUrl
      });
    });

  } catch (error) {
    console.error('❌ Export endpoint error:', error);

    // Cleanup on error
    uploadedFiles.forEach(f => {
      try { unlinkSync(f); } catch (e) {}
    });

    return res.status(500).json({
      error: 'Unexpected server error',
      message: error.message
    });
  }
});

// Enhanced modular split screen video export
app.post('/api/export-split-screen-video', requireAuth, upload.fields([{ name: 'mainVideo', maxCount: 1 }, { name: 'backgroundVideo', maxCount: 1 }]), async (req, res) => {
  try {
    const result = await processSplitScreenVideo(req, res, { downloadsDir });

    // If processSplitScreenVideo didn't send response, send it now
    if (!res.headersSent) {
      res.status(200).json(result);
    }
  } catch (error) {
    console.error('Split screen export error:', error);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Split screen video export failed',
        message: error.message
      });
    }
  }
});

// Keep the old implementation as backup (remove after testing)
app.post('/api/export-split-screen-video-old', upload.fields([{ name: 'mainVideo', maxCount: 1 }, { name: 'backgroundVideo', maxCount: 1 }]), async (req, res) => {
  const uploadedFiles = [];

  try {
    console.log('📦 Received split-screen video export request');

    const { config } = req.body;
    if (!config) {
      return res.status(400).json({ error: 'Missing config parameter' });
    }

    const parsedConfig = JSON.parse(config);
    console.log('📋 Received config on server:', JSON.stringify(parsedConfig, null, 2));

    const {
      splitVariant,
      splitRatio,
      subtitles,
      mainVolume,
      backgroundVolume,
      durationSeconds,
      fps
    } = parsedConfig;

    if (subtitles) {
      console.log('📝 Subtitle config:', JSON.stringify(subtitles, null, 2));
    }

    const mainVideoFile = req.files?.mainVideo?.[0];
    const backgroundVideoFile = req.files?.backgroundVideo?.[0];

    if (!mainVideoFile || !backgroundVideoFile) {
      return res.status(400).json({ error: 'Both main and background videos are required' });
    }

    uploadedFiles.push(mainVideoFile.path, backgroundVideoFile.path);

    console.log('📹 Processing split-screen video');

    const outputId = Buffer.from(`${Date.now()}-${Math.random()}`)
      .toString('base64')
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 16);
    const outputPath = join(downloadsDir, `splitscreen_${outputId}.mp4`);

    const outputWidth = 1080;
    const outputHeight = 1920;
    console.log('📐 Using fixed portrait dimensions:', outputWidth, 'x', outputHeight);

    const ratio = Math.max(0.1, Math.min(0.9, splitRatio));

    let videoFilter = '';

    if (splitVariant === 'vertical') {
      const splitX = Math.round(outputWidth * ratio);
      videoFilter = `[0:v]scale=${splitX}:${outputHeight}:force_original_aspect_ratio=increase:flags=lanczos,crop=${splitX}:${outputHeight},unsharp=5:5:1.0:5:5:0.0[main_scaled];[1:v]scale=${outputWidth - splitX}:${outputHeight}:force_original_aspect_ratio=increase:flags=lanczos,crop=${outputWidth - splitX}:${outputHeight},unsharp=5:5:1.0:5:5:0.0[bg_scaled];[main_scaled][bg_scaled]hstack=inputs=2[v]`;
    } else {
      const splitY = Math.round(outputHeight * ratio);
      videoFilter = `[0:v]scale=${outputWidth}:${splitY}:force_original_aspect_ratio=increase:flags=lanczos,crop=${outputWidth}:${splitY},unsharp=5:5:1.0:5:5:0.0[main_scaled];[1:v]scale=${outputWidth}:${outputHeight - splitY}:force_original_aspect_ratio=increase:flags=lanczos,crop=${outputWidth}:${outputHeight - splitY},unsharp=5:5:1.0:5:5:0.0[bg_scaled];[main_scaled][bg_scaled]vstack=inputs=2[v]`;
    }

    if (subtitles?.enabled && subtitles.scriptText?.trim()) {
      const scriptText = subtitles.scriptText.trim();
      const words = scriptText.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
      const TARGET_WORDS_PER_SECOND = 1.2;
      const maxWords = 3;

      console.log('📍 Subtitle position received:', subtitles.position);
      console.log('📍 Subtitle custom position:', subtitles.customPosition);
      console.log('📝 Subtitle template:', subtitles.template);

      const resolveColor = (color) => {
        if (!color || color === 'transparent') return null;
        if (color.startsWith('var(--color-text-primary)')) return 'white';
        if (color.startsWith('var(--color-background-primary)')) return 'white';
        if (color.startsWith('var(--color-brand-primary)')) return '0x3B82F6';
        if (color.startsWith('var(--color-brand-accent)')) return '0xF97316';
        if (color.startsWith('var(--color-brand-secondary)')) return '0x8B5CF6';
        if (color.includes('color-mix')) return '0x000000@0.7';
        if (color.startsWith('#')) return '0x' + color.slice(1);
        return color;
      };

      const textColor = resolveColor(subtitles.template.color) || 'white';
      const bgColor = resolveColor(subtitles.template.bgColor);
      const strokeColor = resolveColor(subtitles.template.strokeColor);
      const strokeWidth = subtitles.template.strokeWidth || 0;
      const fontSize = Math.round(subtitles.size * 2.3);

      console.log('📏 Font size calculation:');
      console.log('  - Input size:', subtitles.size);
      console.log('  - Calculated fontSize:', fontSize);
      console.log('  - Font family:', subtitles.template.fontFamily);
      console.log('  - Font weight:', subtitles.template.weight);
      console.log('  - Text color:', textColor);
      console.log('  - BG color:', bgColor);
      console.log('  - Stroke:', strokeWidth, strokeColor);
      console.log('  - Transform:', subtitles.template.transform);

      let x = outputWidth / 2;
      let y = outputHeight / 2;

      if (subtitles.position === 'top') {
        y = fontSize + 40;
      } else if (subtitles.position === 'bottom') {
        y = outputHeight - fontSize - 100;
      } else if (subtitles.position === 'center') {
        y = outputHeight / 2;
      } else if (subtitles.position === 'custom' && subtitles.customPosition) {
        x = Math.round((subtitles.customPosition.x / 100) * outputWidth);
        y = Math.round((subtitles.customPosition.y / 100) * outputHeight);
      }

      const totalDuration = durationSeconds;
      let drawtextFilter = '';

      for (let time = 0; time < totalDuration; time += 0.5) {
        const wordIndex = Math.floor(time * TARGET_WORDS_PER_SECOND);
        if (wordIndex < words.length) {
          const start = wordIndex;
          const end = Math.min(words.length, start + maxWords);
          const subtitleWords = words.slice(start, end);

          if (subtitleWords.length > 0) {
            let text = subtitleWords.join(' ');
            if (subtitles.template?.transform === 'uppercase') {
              text = text.toUpperCase();
            }
            text = text.replace(/'/g, "'\\\\\\''");

            const startTime = time;
            const endTime = Math.min(time + 0.5, totalDuration);

            // Map font family and weight to actual font file
            const fontFile = getFontPath(subtitles.template.weight);

            let drawtextOptions = [
              `text='${text}'`,
              `fontfile=${fontFile}`,
              `fontsize=${fontSize}`,
              `fontcolor=${textColor}`,
              `x=(w-text_w)/2`,
              `y=${y}`,
              `enable='between(t,${startTime},${endTime})'`
            ];

            if (bgColor) {
              drawtextOptions.push(`box=1`);
              drawtextOptions.push(`boxcolor=${bgColor}`);
              drawtextOptions.push(`boxborderw=10`);
            }

            if (strokeWidth > 0 && strokeColor) {
              drawtextOptions.push(`borderw=${strokeWidth}`);
              drawtextOptions.push(`bordercolor=${strokeColor}`);
            }

            drawtextFilter += `drawtext=${drawtextOptions.join(':')},`;
          }
        }
      }

      if (drawtextFilter) {
        drawtextFilter = drawtextFilter.slice(0, -1);
        videoFilter = `${videoFilter};[v]${drawtextFilter}[vout]`;
      } else {
        videoFilter += `[vout]`;
      }
    } else {
      videoFilter += `[vout]`;
    }

    console.log('🎬 Starting FFmpeg processing...');

    const ffmpegArgs = [
      '-i', mainVideoFile.path,
      '-i', backgroundVideoFile.path,
      '-filter_complex', videoFilter,
      '-map', '[vout]'
    ];

    if (backgroundVolume > 0) {
      ffmpegArgs.push(
        '-filter_complex:a', `[0:a?]volume=${mainVolume}[a0];[1:a?]volume=${backgroundVolume}[a1];[a0][a1]amix=inputs=2:duration=longest[aout]`,
        '-map', '[aout]'
      );
    } else {
      ffmpegArgs.push(
        '-map', '0:a?'
      );
      if (mainVolume !== 1) {
        ffmpegArgs.push('-af', `volume=${mainVolume}`);
      }
    }

    ffmpegArgs.push(
      '-c:v', 'libx264',
      '-preset', 'slow',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-s', `${outputWidth}x${outputHeight}`,
      '-r', fps.toString(),
      '-t', durationSeconds.toString(),
      '-c:a', 'aac',
      '-b:a', '256k',
      '-movflags', '+faststart',
      '-y',
      outputPath
    );

    console.log('📝 FFmpeg command:', 'ffmpeg', ffmpegArgs.join(' '));

    const ffmpegProcess = spawn('ffmpeg', ffmpegArgs, { stdio: ['ignore', 'pipe', 'pipe'] });

    let stderr = '';
    ffmpegProcess.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const progressMatch = stderr.match(/time=(\d+):(\d+):(\d+\.\d+)/);
      if (progressMatch) {
        console.log(`⏳ Progress: ${progressMatch[0]}`);
      }
    });

    ffmpegProcess.on('error', (err) => {
      console.error('❌ FFmpeg spawn error:', err);
      uploadedFiles.forEach(f => {
        try { unlinkSync(f); } catch (e) {}
      });
      return res.status(500).json({ error: 'FFmpeg processing failed to start' });
    });

    ffmpegProcess.on('close', (code) => {
      uploadedFiles.forEach(f => {
        try { unlinkSync(f); } catch (e) {}
      });

      if (code !== 0) {
        console.error('❌ FFmpeg exited with code', code);
        console.error('FFmpeg stderr:', stderr);
        return res.status(500).json({ error: 'Video processing failed', details: stderr });
      }

      console.log('✅ Video exported successfully:', outputPath);

      const fileUrl = `/downloads/splitscreen_${outputId}.mp4`;
      return res.status(200).json({ url: fileUrl });
    });

  } catch (error) {
    console.error('❌ Export endpoint error:', error);
    uploadedFiles.forEach(f => {
      try { unlinkSync(f); } catch (e) {}
    });
    return res.status(500).json({ error: 'Unexpected server error', message: error.message });
  }
});

// FFmpeg.wasm: serve at root path too so requests to /ffmpeg-core.js get JS (not index.html from catch-all)
const distFfmpeg = join(__dirname, 'dist', 'ffmpeg', 'esm');
app.get('/ffmpeg-core.js', (_req, res) => {
  res.type('application/javascript');
  res.sendFile(join(distFfmpeg, 'ffmpeg-core.js'), { maxAge: '1d' }, (err) => {
    if (err) res.status(404).end();
  });
});
app.get('/ffmpeg-core.wasm', (_req, res) => {
  res.type('application/wasm');
  res.sendFile(join(distFfmpeg, 'ffmpeg-core.wasm'), { maxAge: '1d' }, (err) => {
    if (err) res.status(404).end();
  });
});

// Serve built app; ensure /ffmpeg/* has correct MIME
app.use(express.static(join(__dirname, 'dist'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
    if (filePath.endsWith('.js') && filePath.includes('ffmpeg')) res.setHeader('Content-Type', 'application/javascript');
  },
}));

app.get('*', (_req, res) => {
  res.sendFile(join(__dirname, 'dist', 'index.html'));
});

// Catch URIError from path decoding (e.g. "Failed to decode param '/%c0'") and return 400
app.use((err, _req, res, next) => {
  if (err instanceof URIError || (err && err.message && String(err.message).includes('Failed to decode param'))) {
    return res.status(400).setHeader('Content-Type', 'text/plain').send('Bad Request: invalid path encoding');
  }
  next(err);
});

const server = app.listen(PORT, '0.0.0.0');

server.keepAliveTimeout = 120000;
server.headersTimeout = 120000;

function shutdown(signal) {
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 10000);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
