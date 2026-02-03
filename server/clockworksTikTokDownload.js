/**
 * TikTok video download via Apify clockworks/tiktok-scraper.
 * Uses postURLs + shouldDownloadVideos; reads result from dataset or key-value store.
 * Does not modify any other download logic.
 */
import { ApifyClient } from 'apify-client';
import { createWriteStream, writeFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const CLOCKWORKS_ACTOR_ID = 'clockworks/tiktok-scraper';

function isTiktokUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return url.toLowerCase().includes('tiktok.com');
}

/** Extract video download URL from Clockworks dataset item. May have videoUrl, downloadUrl, or mediaUrls[]. */
function getDownloadUrlFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const candidates = [
    item.videoUrl,
    item.video_url,
    item.downloadUrl,
    item.download_url,
    item.downloadLink,
    item.directUrl,
    item.url,
  ].filter(Boolean);
  for (const u of candidates) {
    if (typeof u === 'string' && u.startsWith('http')) return u;
  }
  const mediaUrls = item.mediaUrls;
  if (Array.isArray(mediaUrls) && mediaUrls.length > 0) {
    const first = mediaUrls[0];
    const link = typeof first === 'string' ? first : first?.downloadLink ?? first?.url ?? first?.tiktokLink;
    if (link && typeof link === 'string' && link.startsWith('http')) return link;
  }
  const videoMeta = item.videoMeta;
  if (videoMeta && typeof videoMeta === 'object') {
    const sub = videoMeta.subtitleLinks;
    if (Array.isArray(sub) && sub.length > 0) {
      const d = sub[0]?.downloadLink ?? sub[0]?.tiktokLink;
      if (d && typeof d === 'string' && (d.includes('video') || d.includes('mp4'))) return d;
    }
  }
  return null;
}

/**
 * Download a TikTok video via Apify clockworks/tiktok-scraper; save to downloadsDir as {safeId}.mp4.
 * @param {string} urlStr - TikTok video URL
 * @param {string} safeId - Unique id for filename
 * @param {string} downloadsDir - Absolute path to downloads directory
 * @param {string} token - APIFY_TOKEN
 * @returns {Promise<{ fileName: string }>}
 */
export async function downloadTikTokViaClockworks(urlStr, safeId, downloadsDir, token) {
  if (!isTiktokUrl(urlStr)) {
    throw new Error('TikTok download is only supported for TikTok URLs');
  }
  if (!token?.trim()) {
    throw new Error('APIFY_TOKEN is required for TikTok Clockworks download');
  }
  const trimmedUrl = urlStr.trim();
  console.log('[download-video] TikTok Clockworks: url="' + trimmedUrl + '"');

  const client = new ApifyClient({ token });
  const input = {
    postURLs: [trimmedUrl],
    shouldDownloadVideos: true,
    resultsPerPage: 1,
    scrapeRelatedVideos: false,
  };

  const run = await client.actor(CLOCKWORKS_ACTOR_ID).call(input);

  if (run.status !== 'SUCCEEDED') {
    throw new Error(
      `TikTok (Clockworks) run failed: status ${run.status}. Check run: https://console.apify.com/actors/runs/${run.id}`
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
  const first = items?.[0];
  if (first?.error) {
    throw new Error(first.error.message || first.error || 'Clockworks TikTok actor returned an error');
  }
  if (items?.length && first) {
    downloadUrl = getDownloadUrlFromItem(first);
  }

  if (!downloadUrl) {
    const storeId = run.defaultKeyValueStoreId;
    if (storeId) {
      const store = client.keyValueStore(storeId);
      const listResult = await store.listKeys();
      const keys = listResult?.items ?? [];
      for (const k of keys) {
        const key = typeof k === 'string' ? k : k?.key;
        if (!key) continue;
        const record = await store.getRecord(key);
        if (!record) continue;
        const value = record?.value;
        if (value instanceof Buffer && value.length > 0) {
          const fileName = `${safeId}.mp4`;
          const localPath = `${downloadsDir}/${fileName}`;
          writeFileSync(localPath, value);
          return { fileName };
        }
        if (typeof value === 'string' && value.startsWith('http')) {
          downloadUrl = value;
          break;
        }
        if (typeof value === 'object' && value !== null) {
          const u = value.downloadUrl ?? value.download_url ?? value.videoUrl ?? value.url;
          if (u && typeof u === 'string' && u.startsWith('http')) {
            downloadUrl = u;
            break;
          }
        }
      }
    }
  }

  if (downloadUrl) {
    const fileName = `${safeId}.mp4`;
    const localPath = `${downloadsDir}/${fileName}`;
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
    const body = res.body;
    if (!body) throw new Error('Empty response from TikTok download URL');
    await pipeline(Readable.fromWeb(body), createWriteStream(localPath));
    return { fileName };
  }

  throw new Error('Clockworks TikTok actor did not return a download URL or video (dataset or key-value store).');
}
