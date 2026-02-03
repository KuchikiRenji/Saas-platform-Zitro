/**
 * YouTube download architecture:
 *   User/Client → HTTP POST /api/download-video { url or urls: [url] }
 *   → Railway App → Apify API (with Token) → Start Actor Run (RESIDENTIAL proxy in production)
 *   → Apify: Fetch Video → Download (proxy-rotated) → Store in Dataset / Key-Value
 *   → Railway Polls Run → Get Output (title + downloadURL) from Dataset or Key-Value → Return to User
 */
import { ApifyClient } from 'apify-client';
import { createWriteStream, writeFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const THENETAJI_ACTOR_ID = 'thenetaji/youtube-video-downloader';
const EPCTEX_ACTOR_ID = 'epctex/youtube-video-downloader';

function isYouTubeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const u = url.toLowerCase();
  return u.includes('youtube.com') || u.includes('youtu.be');
}

function isDirectMediaUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const u = url.toLowerCase();
  return !/youtube\.com\/watch|youtu\.be\//.test(u);
}

/** Pick best direct download URL from actor dataset item. thenetaji actor returns videoInfo.formats[].url and videoInfo.adaptiveFormats[].url. */
function getDownloadUrlFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const flatCandidates = [
    item.mergedDownloadUrl,
    item.merged_download_url,
    item.downloadUrl,
    item.download_url,
    item.downloadLink,
    item.videoUrl,
    item.video_url,
    item.directUrl,
    item.direct_url,
    item.url,
  ].filter(Boolean);
  for (const u of flatCandidates) {
    if (isDirectMediaUrl(u)) return u;
  }
  const vi = item.videoInfo;
  if (vi && typeof vi === 'object') {
    const formats = vi.formats;
    if (Array.isArray(formats)) {
      for (const f of formats) {
        if (f && f.url && isDirectMediaUrl(f.url)) return f.url;
      }
    }
    const adaptive = vi.adaptiveFormats;
    if (Array.isArray(adaptive)) {
      for (const f of adaptive) {
        if (f && f.url && isDirectMediaUrl(f.url)) return f.url;
      }
    }
  }
  return null;
}

/** Parse YouTube API ISO 8601 duration (e.g. PT5S, PT3M11S, PT1H2M3S) to seconds. */
function parseIso8601Duration(str) {
  if (typeof str !== 'string' || !str.startsWith('PT')) return null;
  const match = str.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return null;
  const [, h, m, s] = match;
  const hours = parseInt(h || '0', 10);
  const minutes = parseInt(m || '0', 10);
  const seconds = parseInt(s || '0', 10);
  const total = hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total >= 0 && total <= 86400 ? total : null;
}

/** Extract exact playback duration in seconds from actor dataset item. yt-dlp (numeric) or YouTube API (ISO 8601 string). */
function getPlaybackDurationFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const raw =
    item.videoInfo?.duration ??
    item.videoInfo?.lengthSeconds ??
    item.videoDetails?.lengthSeconds ??
    item.videoDetails?.duration ??
    item.duration ??
    item.lengthSeconds ??
    item.length_seconds;
  if (raw == null) return null;
  if (typeof raw === 'string' && raw.startsWith('PT')) {
    const sec = parseIso8601Duration(raw);
    if (sec != null) return sec;
  }
  const sec = Number(raw);
  if (!Number.isFinite(sec) || sec < 0 || sec > 86400) return null;
  return sec;
}

/** Extract YouTube video ID from URL for logging. */
function getVideoIdFromUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const u = new URL(url);
    const v = u.searchParams.get('v');
    if (v) return v;
    const path = u.pathname.replace(/^\/+/, '');
    if (u.hostname.includes('youtu.be') && path) return path.split('/')[0].split('?')[0];
  } catch (_) {}
  return '';
}

/**
 * YouTube download via Apify only (orchestrator pattern).
 * Railway: validate input, start actor run, poll until done, fetch dataset items, return download URL + metadata.
 * Apify: runs yt-dlp + proxy + fingerprinting; Railway never touches YouTube.
 * @param {string} videoUrl - YouTube URL
 * @param {string} token - APIFY_TOKEN
 * @param {{ proxyGroups?: string[], quality?: string }} [options] - proxyGroups: ['DATACENTER'] or ['RESIDENTIAL']; quality: 'best'
 * @returns {Promise<{ downloadUrl: string, metadata: object, runId: string, datasetId: string }>}
 */
export async function downloadYouTubeViaApifyOnly(videoUrl, token, options = {}) {
  if (!isYouTubeUrl(videoUrl)) {
    throw new Error('YouTube download is only supported for YouTube URLs');
  }
  if (!token?.trim()) {
    throw new Error('APIFY_TOKEN is required for YouTube');
  }
  const trimmedUrl = videoUrl.trim();
  const idForLog = getVideoIdFromUrl(trimmedUrl) || '(none)';
  console.log(`[download-video] Step 2 — Apify called with: url="${trimmedUrl}" videoId=${idForLog}`);
  // Railway (production): RESIDENTIAL. Local: env YOUTUBE_PROXY_GROUPS or RESIDENTIAL (many accounts don't have DATACENTER).
  const isProduction = process.env.NODE_ENV === 'production';
  const fromEnv = process.env.YOUTUBE_PROXY_GROUPS
    ? process.env.YOUTUBE_PROXY_GROUPS.split(',').map((g) => g.trim()).filter(Boolean)
    : [];
  const proxyGroups = isProduction
    ? ['RESIDENTIAL']
    : (fromEnv.length ? fromEnv : ['RESIDENTIAL']);
  const quality = options.quality ?? 'best';

  const client = new ApifyClient({ token });
  // Actor expects "urls"; thenetaji/youtube-video-downloader supports quality + proxy (RESIDENTIAL in production).
  const input = {
    urls: [{ url: trimmedUrl }],
    quality,
    proxy: {
      useApifyProxy: true,
      apifyProxyGroups: proxyGroups,
    },
  };

  const run = await client.actor(THENETAJI_ACTOR_ID).call(input);

  if (run.status !== 'SUCCEEDED') {
    throw new Error(`YouTube (Apify) run failed: status ${run.status}. URL may be invalid or blocked. Try RESIDENTIAL proxy.`);
  }

  const datasetId = run.defaultDatasetId;
  let items = [];
  if (datasetId) {
    for (let attempt = 1; attempt <= 5; attempt++) {
      const { items: list } = await client.dataset(datasetId).listItems();
      items = list || [];
      if (items.length > 0) break;
      if (attempt < 5) await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }

  let downloadUrl = null;
  let title = undefined;
  let durationSeconds = null;
  let metadata = null;

  const first = items?.[0];
  if (first?.error) {
    throw new Error(first.error.message || first.error || 'YouTube actor returned an error');
  }
  if (items?.length && first) {
    downloadUrl = getDownloadUrlFromItem(first);
    durationSeconds = getPlaybackDurationFromItem(first);
    title = first.title ?? first.videoInfo?.title ?? first.videoTitle ?? first.name;
    metadata = first;
  }

  if (!downloadUrl) {
    const kvOut = await getOutputFromKeyValueStore(client, run);
    if (kvOut) {
      downloadUrl = kvOut.downloadUrl;
      title = title ?? kvOut.title;
      durationSeconds = durationSeconds ?? kvOut.duration;
      metadata = metadata ?? kvOut;
    }
  }

  if (!downloadUrl) {
    throw new Error('YouTube actor did not return a download URL (dataset or key-value store).');
  }

  const videoId = getVideoIdFromUrl(trimmedUrl) || metadata?.videoInfo?.id || metadata?.id || '';
  const idLabel = videoId ? ` (id: ${videoId})` : '';
  if (durationSeconds != null) {
    const m = Math.floor(durationSeconds / 60);
    const s = Math.round(durationSeconds % 60);
    const mmss = m > 0 ? `${m}m ${s}s` : `${s}s`;
    console.log(`📐 VIDEO duration: ${durationSeconds}s (${mmss})${idLabel}`);
  }
  if (title) console.log(`📐 VIDEO title: ${title}`);

  return {
    downloadUrl,
    title: title ?? undefined,
    duration: durationSeconds ?? undefined,
    metadata: metadata ?? {},
    runId: run.id,
    datasetId: datasetId || '',
  };
}

/**
 * YouTube download via Apify epctex/youtube-video-downloader only.
 * Same interface as downloadYouTubeViaApifyOnly: returns { downloadUrl, title?, duration?, metadata, runId, datasetId }.
 * Uses startUrls + quality; RESIDENTIAL proxy in production.
 * @param {string} videoUrl - YouTube URL
 * @param {string} token - APIFY_TOKEN
 * @param {{ proxyGroups?: string[], quality?: string }} [options] - quality: 'best' | '720' | '1080' etc.
 * @returns {Promise<{ downloadUrl: string, title?: string, duration?: number, metadata: object, runId: string, datasetId: string }>}
 */
export async function downloadYouTubeViaEpctex(videoUrl, token, options = {}) {
  if (!isYouTubeUrl(videoUrl)) {
    throw new Error('YouTube download is only supported for YouTube URLs');
  }
  if (!token?.trim()) {
    throw new Error('APIFY_TOKEN is required for YouTube');
  }
  const trimmedUrl = videoUrl.trim();
  const idForLog = getVideoIdFromUrl(trimmedUrl) || '(none)';
  console.log(`[download-video] Epctex called with: url="${trimmedUrl}" videoId=${idForLog}`);

  const isProduction = process.env.NODE_ENV === 'production';
  const fromEnv = process.env.YOUTUBE_PROXY_GROUPS
    ? process.env.YOUTUBE_PROXY_GROUPS.split(',').map((g) => g.trim()).filter(Boolean)
    : [];
  const proxyGroups = isProduction
    ? ['RESIDENTIAL']
    : (fromEnv.length ? fromEnv : ['RESIDENTIAL']);
  const qualityOpt = options.quality ?? 'best';
  const qualityNum = { best: '720', '1080': '1080', '720': '720', '480': '480', '360': '360' }[qualityOpt] || '720';

  const client = new ApifyClient({ token });
  const input = {
    startUrls: [trimmedUrl],
    quality: qualityNum,
    proxy: {
      useApifyProxy: true,
      apifyProxyGroups: proxyGroups,
    },
  };

  const run = await client.actor(EPCTEX_ACTOR_ID).call(input);

  if (run.status !== 'SUCCEEDED') {
    throw new Error(
      `YouTube (Epctex) run failed: status ${run.status}. Check run: https://console.apify.com/actors/runs/${run.id}`
    );
  }

  const datasetId = run.defaultDatasetId;
  let items = [];
  if (datasetId) {
    for (let attempt = 1; attempt <= 5; attempt++) {
      const { items: list } = await client.dataset(datasetId).listItems();
      items = list || [];
      if (items.length > 0) break;
      if (attempt < 5) await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }

  let downloadUrl = null;
  let title = undefined;
  let durationSeconds = null;
  let metadata = null;

  const first = items?.[0];
  if (first?.error) {
    throw new Error(first.error.message || first.error || 'Epctex actor returned an error');
  }
  if (items?.length && first) {
    downloadUrl = getDownloadUrlFromItem(first);
    durationSeconds = getPlaybackDurationFromItem(first);
    title = first.title ?? first.videoInfo?.title ?? first.videoTitle ?? first.name;
    metadata = first;
  }

  if (!downloadUrl) {
    const kvOut = await getOutputFromKeyValueStore(client, run);
    if (kvOut) {
      downloadUrl = kvOut.downloadUrl;
      title = title ?? kvOut.title;
      durationSeconds = durationSeconds ?? kvOut.duration;
      metadata = metadata ?? kvOut;
    }
  }

  if (!downloadUrl) {
    throw new Error('Epctex actor did not return a download URL (dataset or key-value store).');
  }

  const videoId = getVideoIdFromUrl(trimmedUrl) || metadata?.videoInfo?.id || metadata?.id || '';
  const idLabel = videoId ? ` (id: ${videoId})` : '';
  if (durationSeconds != null) {
    const m = Math.floor(durationSeconds / 60);
    const s = Math.round(durationSeconds % 60);
    const mmss = m > 0 ? `${m}m ${s}s` : `${s}s`;
    console.log(`📐 VIDEO duration: ${durationSeconds}s (${mmss})${idLabel}`);
  }
  if (title) console.log(`📐 VIDEO title: ${title}`);

  return {
    downloadUrl,
    title: title ?? undefined,
    duration: durationSeconds ?? undefined,
    metadata: metadata ?? {},
    runId: run.id,
    datasetId: datasetId || '',
  };
}

/**
 * Get output (title + downloadURL) from run's default key-value store.
 * Actors may store result in Key-Value with keys like OUTPUT, 0, or by URL.
 * @param {ApifyClient} client
 * @param {object} run - Actor run with defaultKeyValueStoreId
 * @returns {Promise<{ downloadUrl: string, title?: string, duration?: number } | null>}
 */
async function getOutputFromKeyValueStore(client, run) {
  const storeId = run.defaultKeyValueStoreId;
  if (!storeId) return null;
  try {
    const store = client.keyValueStore(storeId);
    const keys = ['OUTPUT', '0', 'result', 'output', 'default'];
    for (const key of keys) {
      const record = await store.getRecord(key);
      if (!record || typeof record !== 'object') continue;
      const url =
        record.downloadUrl ??
        record.download_url ??
        record.downloadLink ??
        record.videoUrl ??
        record.video_url ??
        record.url;
      if (url && isDirectMediaUrl(url)) {
        const title =
          record.title ?? record.videoTitle ?? record.videoInfo?.title ?? record.name;
        const duration =
          record.duration ??
          record.durationSeconds ??
          record.videoInfo?.duration ??
          record.lengthSeconds;
        return {
          downloadUrl: url,
          title: typeof title === 'string' ? title : undefined,
          duration: typeof duration === 'number' && Number.isFinite(duration) ? duration : undefined,
        };
      }
    }
    const list = await store.getKeys();
    for (const key of (list?.items ?? []).slice(0, 20)) {
      if (keys.includes(key)) continue;
      const record = await store.getRecord(key);
      if (!record || typeof record !== 'object') continue;
      const url =
        record.downloadUrl ?? record.download_url ?? record.downloadLink ?? record.videoUrl ?? record.video_url ?? record.url;
      if (url && isDirectMediaUrl(url)) {
        const title = record.title ?? record.videoTitle ?? record.videoInfo?.title ?? record.name;
        const duration = record.duration ?? record.durationSeconds ?? record.videoInfo?.duration ?? record.lengthSeconds;
        return {
          downloadUrl: url,
          title: typeof title === 'string' ? title : undefined,
          duration: typeof duration === 'number' && Number.isFinite(duration) ? duration : undefined,
        };
      }
    }
  } catch (e) {
    console.warn('[download-video] Key-Value store fallback failed:', e?.message || e);
  }
  return null;
}

function getDownloadUrl(item) {
  const url =
    item.download_url ||
    item.downloadUrl ||
    item.downloadLink ||
    item.directUrl ||
    item.direct_url ||
    item.videoUrl ||
    item.video_url ||
    item.url ||
    null;
  return url && isDirectMediaUrl(url) ? url : null;
}

function getActorInput(actorKey, trimmedUrl, quality = '720') {
  const qualityNum = { best: '720', '1080': '1080', '720': '720', '480': '480', '360': '360' }[quality] || '720';
  switch (actorKey) {
    case 'thenetaji':
      return { actorId: THENETAJI_ACTOR_ID, input: { startUrls: [{ url: trimmedUrl }], location: 'US' } };
    case 'epctex':
      return { actorId: 'epctex/youtube-video-downloader', input: { startUrls: [{ url: trimmedUrl }], quality: qualityNum } };
    case 'mraxes': {
      const qualityMap = {
        best: 'best',
        '1080': 'bestvideo[height<=1080]+bestaudio/best[height<=1080]',
        '720': 'bestvideo[height<=720]+bestaudio/best[height<=720]',
        '480': 'bestvideo[height<=480]+bestaudio/best[height<=480]',
        '360': 'bestvideo[height<=360]+bestaudio/best[height<=360]',
      };
      return { actorId: 'mraxes/youtube-video-download', input: { videoUrls: [trimmedUrl], quality: qualityMap[quality] || 'best', proxyType: 'NONE' } };
    }
    case 'boztek':
      return { actorId: 'boztek-ltd/youtube-downloader', input: { startUrls: [trimmedUrl], downloadType: 'video', quality: qualityNum + 'p' } };
    case 'bytepulse':
      return { actorId: 'bytepulselabs/youtube-video-downloader', input: { urls: [{ url: trimmedUrl }], quality: qualityNum } };
    case 'frederikhbb': {
      const formatMap = {
        best: 'bestvideo+bestaudio/best',
        '1080': 'bestvideo[height<=1080]+bestaudio/best[height<=1080]',
        '720': 'bestvideo[height<=720]+bestaudio/best[height<=720]',
        '480': 'bestvideo[height<=480]+bestaudio/best[height<=480]',
        '360': 'bestvideo[height<=360]+bestaudio/best[height<=360]',
      };
      return { actorId: 'frederikhbb/youtube-downloader', input: { video_url: trimmedUrl, format_selector: formatMap[quality] || 'bestvideo+bestaudio/best' } };
    }
    default:
      return { actorId: 'bytepulselabs/youtube-video-downloader', input: { urls: [{ url: trimmedUrl }], quality: qualityNum } };
  }
}

// thenetaji first (free, pay-per-result); then bytepulse, boztek, mraxes, frederikhbb (mraxes may require rent).
const FALLBACK_ACTOR_KEYS = ['thenetaji', 'bytepulse', 'boztek', 'mraxes', 'frederikhbb'];

/**
 * Try to get video from run's default key-value store (e.g. boztek uploads MP4 to KV store).
 * Returns { fileName } if a binary record is found and saved, else null.
 */
async function tryKeyValueStore(client, run, safeId, downloadsDir) {
  const storeId = run.defaultKeyValueStoreId;
  if (!storeId) return null;

  const kv = client.keyValueStore(storeId);
  const listResult = await kv.listKeys();
  const keyList = listResult?.items ?? [];
  if (keyList.length === 0) return null;

  for (const item of keyList) {
    const key = typeof item === 'string' ? item : item?.key;
    if (!key) continue;
    const record = await kv.getRecord(key);
    if (!record) continue;
    const value = record?.value;
    if (value instanceof Buffer && value.length > 0) {
      const fileName = `${safeId}.mp4`;
      const localPath = `${downloadsDir}/${fileName}`;
      writeFileSync(localPath, value);
      return { fileName };
    }
    if (typeof value === 'string' && value.startsWith('http') && isDirectMediaUrl(value)) {
      const fileName = `${safeId}.mp4`;
      const localPath = `${downloadsDir}/${fileName}`;
      const res = await fetch(value, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) continue;
      const body = res.body;
      if (!body) continue;
      const nodeStream = Readable.fromWeb(body);
      const writer = createWriteStream(localPath);
      await pipeline(nodeStream, writer);
      return { fileName };
    }
  }
  return null;
}

async function tryOneActor(client, actorKey, videoUrl, safeId, downloadsDir) {
  const trimmedUrl = videoUrl.trim();
  const { actorId, input } = getActorInput(actorKey, trimmedUrl, '720');

  const run = await client.actor(actorId).call(input);

  if (run.status !== 'SUCCEEDED') {
    throw new Error(`Apify Actor ${actorId} run failed: status ${run.status}. Check run: https://console.apify.com/actors/runs/${run.id}`);
  }

  const defaultDatasetId = run.defaultDatasetId;

  // 1) Try dataset (bytepulse, epctex write direct MP4 URLs here)
  if (defaultDatasetId) {
    let list = [];
    for (let attempt = 1; attempt <= 5; attempt++) {
      const { items } = await client.dataset(defaultDatasetId).listItems();
      list = items || [];
      if (list.length > 0) break;
      if (attempt < 5) await new Promise((r) => setTimeout(r, 2000 * attempt));
    }

    if (list.length > 0) {
      const first = list[0];
      if (first?.error) {
        throw new Error(first.error.message || first.error || 'Actor item error');
      }
      const downloadUrl = getDownloadUrl(first);
      if (downloadUrl) {
        const fileName = `${safeId}.mp4`;
        const localPath = `${downloadsDir}/${fileName}`;
        const res = await fetch(downloadUrl, { signal: AbortSignal.timeout(120_000) });
        if (!res.ok) throw new Error(`Failed to download video from CDN: HTTP ${res.status}`);
        const body = res.body;
        if (!body) throw new Error('Empty response body from CDN');
        const nodeStream = Readable.fromWeb(body);
        const writer = createWriteStream(localPath);
        await pipeline(nodeStream, writer);
        return { fileName };
      }
    }
  }

  // 2) Fallback: key-value store (boztek uploads MP4 binary here)
  const kvResult = await tryKeyValueStore(client, run, safeId, downloadsDir);
  if (kvResult) return kvResult;

  return null;
}

/**
 * Download a YouTube video via Apify public Actor; save to downloadsDir as {safeId}.mp4.
 * Tries the chosen actor first, then fallback actors (boztek, epctex) if the first returns no items.
 * @param {string} videoUrl - YouTube URL
 * @param {string} safeId - Unique id for filename
 * @param {string} downloadsDir - Absolute path to downloads directory
 * @param {string} token - APIFY_TOKEN
 * @param {string} [actorChoice] - USE_VIDEO_DOWNLOAD_ACTOR: 1 | thenetaji | bytepulse | boztek | epctex | mraxes | frederikhbb
 * @returns {Promise<{ fileName: string }>}
 */
export async function downloadViaApifyVideoActor(videoUrl, safeId, downloadsDir, token, actorChoice = '') {
  if (!isYouTubeUrl(videoUrl)) {
    throw new Error('Apify video download is only supported for YouTube URLs');
  }

  const choice = (actorChoice || '1').trim().toLowerCase();
  const primaryKey = choice === '1' ? 'thenetaji' : choice;
  const client = new ApifyClient({ token });

  const actorsToTry = [primaryKey, ...FALLBACK_ACTOR_KEYS.filter((k) => k !== primaryKey)];
  let lastError = null;

  for (const actorKey of actorsToTry) {
    try {
      const result = await tryOneActor(client, actorKey, videoUrl, safeId, downloadsDir);
      if (result) return result;
    } catch (err) {
      lastError = err;
      console.warn(`Apify actor ${actorKey} failed:`, err?.message || err);
    }
  }

  throw lastError || new Error(`All Apify actors (${actorsToTry.join(', ')}) returned no items. Falling back to local yt-dlp if available.`);
}
