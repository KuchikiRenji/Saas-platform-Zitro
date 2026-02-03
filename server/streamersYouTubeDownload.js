/**
 * YouTube video download via Apify streamers/youtube-scraper.
 * Same interface as downloadYouTubeViaEpctex: returns { downloadUrl, title?, duration?, metadata, runId, datasetId }.
 * Note: streamers/youtube-scraper is primarily a metadata scraper; it may not return a direct download URL.
 * If no download URL is found, the caller should fall back to epctex/youtube-video-downloader.
 */
import { ApifyClient } from 'apify-client';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const STREAMERS_ACTOR_ID = 'streamers/youtube-scraper';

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

/** Extract download URL from streamers/youtube-scraper dataset item. */
function getDownloadUrlFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const flatCandidates = [
    item.downloadUrl,
    item.download_url,
    item.videoUrl,
    item.video_url,
    item.downloadLink,
    item.directUrl,
    item.mergedDownloadUrl,
  ].filter(Boolean);
  for (const u of flatCandidates) {
    if (typeof u === 'string' && isDirectMediaUrl(u)) return u;
  }
  if (item.url && isDirectMediaUrl(item.url)) return item.url;
  const vi = item.videoInfo;
  if (vi && typeof vi === 'object') {
    const formats = vi.formats ?? vi.adaptiveFormats;
    if (Array.isArray(formats)) {
      for (const f of formats) {
        if (f && f.url && isDirectMediaUrl(f.url)) return f.url;
      }
    }
  }
  return null;
}

/** Parse duration string "00:03:17", "29:54", "1:23:37" or "3:17" to seconds. */
function parseDurationString(str) {
  if (typeof str !== 'string' || !str.trim()) return null;
  const parts = str.trim().split(':').map((p) => parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 1) return parts[0] <= 86400 ? parts[0] : null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function getPlaybackDurationFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const raw =
    item.duration ??
    item.videoInfo?.duration ??
    item.lengthSeconds ??
    item.length_seconds;
  if (raw == null) return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 86400) return raw;
  if (typeof raw === 'string') return parseDurationString(raw);
  return null;
}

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
 * YouTube download via Apify streamers/youtube-scraper.
 * Returns { downloadUrl, title?, duration?, metadata, runId, datasetId }. Throws if no download URL in output.
 * @param {string} videoUrl - YouTube URL
 * @param {string} token - APIFY_TOKEN
 * @param {{ proxyGroups?: string[] }} [options]
 * @returns {Promise<{ downloadUrl: string, title?: string, duration?: number, metadata: object, runId: string, datasetId: string }>}
 */
export async function downloadYouTubeViaStreamers(videoUrl, token, options = {}) {
  if (!isYouTubeUrl(videoUrl)) {
    throw new Error('YouTube download is only supported for YouTube URLs');
  }
  if (!token?.trim()) {
    throw new Error('APIFY_TOKEN is required for YouTube');
  }
  const trimmedUrl = videoUrl.trim();
  const idForLog = getVideoIdFromUrl(trimmedUrl) || '(none)';
  console.log(`[download-video] YouTube Streamers: url="${trimmedUrl}" videoId=${idForLog}`);

  const client = new ApifyClient({ token });
  // streamers/youtube-scraper expects startUrls as array of { url: string }, not raw URL strings.
  const input = {
    startUrls: [{ url: trimmedUrl }],
    maxResults: 1,
  };

  const run = await client.actor(STREAMERS_ACTOR_ID).call(input);

  if (run.status !== 'SUCCEEDED') {
    throw new Error(
      `YouTube (Streamers) run failed: status ${run.status}. Check run: https://console.apify.com/actors/runs/${run.id}`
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
    throw new Error(first.error.message || first.error || 'Streamers YouTube actor returned an error');
  }
  if (items?.length && first) {
    downloadUrl = getDownloadUrlFromItem(first);
    durationSeconds = getPlaybackDurationFromItem(first);
    title = first.title ?? first.videoInfo?.title ?? first.videoTitle ?? first.name;
    metadata = first;
  }

  if (!downloadUrl && run.defaultKeyValueStoreId) {
    const store = client.keyValueStore(run.defaultKeyValueStoreId);
    for (const key of ['OUTPUT', '0', 'result', 'output']) {
      const record = await store.getRecord(key);
      if (record && typeof record === 'object') {
        const u = record.downloadUrl ?? record.download_url ?? record.videoUrl ?? record.url;
        if (u && typeof u === 'string' && isDirectMediaUrl(u)) {
          downloadUrl = u;
          title = title ?? record.title;
          durationSeconds = durationSeconds ?? record.duration;
          metadata = metadata ?? record;
          break;
        }
      }
    }
  }

  if (!downloadUrl) {
    throw new Error('Streamers YouTube actor did not return a download URL (dataset or key-value store).');
  }

  const videoId = getVideoIdFromUrl(trimmedUrl) || metadata?.id || '';
  if (durationSeconds != null) {
    const m = Math.floor(durationSeconds / 60);
    const s = Math.round(durationSeconds % 60);
    console.log(`📐 VIDEO duration: ${durationSeconds}s (${m}m ${s}s)${videoId ? ` id: ${videoId}` : ''}`);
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
