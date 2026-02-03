/**
 * TikTok video download via Apify epctex/tiktok-video-downloader.
 * Calls the actor with startUrls + proxy, then fetches the video from the returned downloadUrl
 * and saves it to downloadsDir. No other download logic is modified.
 */
import { ApifyClient } from 'apify-client';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const EPCTEX_TIKTOK_ACTOR_ID = 'epctex/tiktok-video-downloader';

function isTiktokUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return url.toLowerCase().includes('tiktok.com');
}

/** Extract download URL from epctex TikTok dataset item. Item has downloadUrl, sourceUrl, title, cover. */
function getDownloadUrlFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const u = item.downloadUrl ?? item.download_url ?? item.videoUrl ?? item.video_url ?? item.url;
  return u && typeof u === 'string' && u.startsWith('http') ? u : null;
}

/**
 * Download a TikTok video via Apify epctex/tiktok-video-downloader; save to downloadsDir as {safeId}.mp4.
 * @param {string} urlStr - TikTok video URL
 * @param {string} safeId - Unique id for filename
 * @param {string} downloadsDir - Absolute path to downloads directory
 * @param {string} token - APIFY_TOKEN
 * @returns {Promise<{ fileName: string }>}
 */
export async function downloadTikTokViaEpctex(urlStr, safeId, downloadsDir, token) {
  if (!isTiktokUrl(urlStr)) {
    throw new Error('TikTok download is only supported for TikTok URLs');
  }
  if (!token?.trim()) {
    throw new Error('APIFY_TOKEN is required for TikTok Apify download');
  }
  const trimmedUrl = urlStr.trim();
  console.log('[download-video] TikTok Epctex: url="' + trimmedUrl + '"');

  const isProduction = process.env.NODE_ENV === 'production';
  const fromEnv = process.env.TIKTOK_PROXY_GROUPS
    ? process.env.TIKTOK_PROXY_GROUPS.split(',').map((g) => g.trim()).filter(Boolean)
    : [];
  const proxyGroups = isProduction ? ['RESIDENTIAL'] : (fromEnv.length ? fromEnv : ['RESIDENTIAL']);

  const client = new ApifyClient({ token });
  const input = {
    startUrls: [trimmedUrl],
    proxy: {
      useApifyProxy: true,
      apifyProxyGroups: proxyGroups,
    },
  };

  const run = await client.actor(EPCTEX_TIKTOK_ACTOR_ID).call(input);

  if (run.status !== 'SUCCEEDED') {
    throw new Error(
      `TikTok (Epctex) run failed: status ${run.status}. Check run: https://console.apify.com/actors/runs/${run.id}`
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
    throw new Error(first.error.message || first.error || 'Epctex TikTok actor returned an error');
  }
  if (items?.length && first) {
    downloadUrl = getDownloadUrlFromItem(first);
  }

  if (!downloadUrl) {
    const storeId = run.defaultKeyValueStoreId;
    if (storeId) {
      const store = client.keyValueStore(storeId);
      for (const key of ['OUTPUT', '0', 'result', 'output']) {
        const record = await store.getRecord(key);
        if (record && typeof record === 'object') {
          const u = record.downloadUrl ?? record.download_url ?? record.videoUrl ?? record.url;
          if (u && typeof u === 'string' && u.startsWith('http')) {
            downloadUrl = u;
            break;
          }
        }
      }
    }
  }

  if (!downloadUrl) {
    throw new Error('TikTok Epctex actor did not return a download URL (dataset or key-value store).');
  }

  const fileName = `${safeId}.mp4`;
  const localPath = `${downloadsDir}/${fileName}`;
  const fetchOpts = { signal: AbortSignal.timeout(120_000) };
  if (token && (downloadUrl.includes('api.apify.com') || downloadUrl.includes('storage.apify.com') || downloadUrl.includes('apify.com/v2/'))) {
    fetchOpts.headers = { Authorization: `Bearer ${token}` };
  }
  const res = await fetch(downloadUrl, fetchOpts);
  if (!res.ok && res.status === 403 && token && !fetchOpts.headers?.Authorization) {
    const retry = await fetch(downloadUrl, { ...fetchOpts, headers: { Authorization: `Bearer ${token}` } });
    if (retry.ok) {
      const body = retry.body;
      if (body) await pipeline(Readable.fromWeb(body), createWriteStream(localPath));
      return { fileName };
    }
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch TikTok video from CDN: HTTP ${res.status}`);
  }
  const body = res.body;
  if (!body) throw new Error('Empty response from TikTok download URL');
  await pipeline(Readable.fromWeb(body), createWriteStream(localPath));
  return { fileName };
}
