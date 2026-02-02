/**
 * YouTube: thenetaji/youtube-video-downloader-advanced → stream URLs / format info → yt-dlp → final local video.
 * getYouTubeStreamInfoFromApify runs the actor and returns direct stream URLs when available; server passes them to yt-dlp.
 */
import { ApifyClient } from 'apify-client';
import { createWriteStream, writeFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const THENETAJI_ACTOR_ID = 'thenetaji/youtube-video-downloader-advanced';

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

/** Pick best direct stream URL from actor item: prefer merged, then video, then any direct URL. */
function getStreamUrlFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const candidates = [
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
  for (const u of candidates) {
    if (isDirectMediaUrl(u)) return u;
  }
  return null;
}

/**
 * Run thenetaji/youtube-video-downloader-advanced and return stream URLs / format info for yt-dlp.
 * Flow: Apify actor → stream URLs / metadata → caller passes to yt-dlp → final local video.
 * @param {string} videoUrl - YouTube URL
 * @param {string} token - APIFY_TOKEN
 * @returns {Promise<{ directStreamUrl: string | null, metadata: object, pageUrl: string }>}
 */
export async function getYouTubeStreamInfoFromApify(videoUrl, token) {
  if (!isYouTubeUrl(videoUrl)) {
    throw new Error('YouTube stream info is only supported for YouTube URLs');
  }
  if (!token?.trim()) {
    throw new Error('APIFY_TOKEN is required for YouTube');
  }
  const trimmedUrl = videoUrl.trim();
  const client = new ApifyClient({ token });
  const input = { startUrls: [{ url: trimmedUrl }], location: 'US' };
  const run = await client.actor(THENETAJI_ACTOR_ID).call(input);
  if (run.status !== 'SUCCEEDED') {
    throw new Error(`YouTube (Apify) failed: run status ${run.status}. URL may be invalid or unavailable.`);
  }
  const defaultDatasetId = run.defaultDatasetId;
  let list = [];
  if (defaultDatasetId) {
    for (let attempt = 1; attempt <= 5; attempt++) {
      const { items } = await client.dataset(defaultDatasetId).listItems();
      list = items || [];
      if (list.length > 0) break;
      if (attempt < 5) await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  const first = list?.[0];
  if (first?.error) {
    throw new Error(first.error.message || first.error || 'YouTube actor returned an error');
  }
  if (!list || list.length === 0) {
    throw new Error('YouTube actor returned no items; URL may be invalid or unavailable.');
  }
  const directStreamUrl = getStreamUrlFromItem(first);
  return { directStreamUrl, metadata: first || {}, pageUrl: trimmedUrl };
}

/**
 * Validate a YouTube URL via Apify (thenetaji) only. Kept for compatibility; prefer getYouTubeStreamInfoFromApify for the full flow.
 * @param {string} videoUrl - YouTube URL
 * @param {string} token - APIFY_TOKEN
 * @returns {Promise<{ valid: true }>}
 */
export async function validateYouTubeViaApify(videoUrl, token) {
  await getYouTubeStreamInfoFromApify(videoUrl, token);
  return { valid: true };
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
