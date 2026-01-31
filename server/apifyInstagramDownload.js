/**
 * Download Instagram video (reel/post) via Apify instagram-scraper actor.
 * Uses APIFY_TOKEN from environment (e.g. RAILWAY env); do not hardcode.
 * Saves to the project's downloads directory.
 */
import { ApifyClient } from 'apify-client';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const ACTOR_ID = 'apify/instagram-scraper';
const WAIT_FOR_FINISH_SECS = 60;
const DOWNLOAD_TIMEOUT_MS = 120_000;

function isInstagramUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const u = url.toLowerCase();
  return u.includes('instagram.com');
}

/**
 * Run Apify instagram-scraper and download the first post's video to downloadsDir.
 * @param {string} videoUrl - Instagram post/reel URL
 * @param {string} safeId - Unique id for filename (e.g. base64 slug)
 * @param {string} downloadsDir - Absolute path to project downloads directory
 * @param {string} token - APIFY_TOKEN (from process.env.APIFY_TOKEN / RAILWAY)
 * @returns {Promise<{ fileName: string }>}
 */
export async function downloadViaApifyInstagram(videoUrl, safeId, downloadsDir, token) {
  if (!isInstagramUrl(videoUrl)) {
    throw new Error('Apify Instagram download is only supported for Instagram URLs');
  }
  if (!token || !token.trim()) {
    throw new Error('APIFY_TOKEN is required for Instagram download (set in Railway Variables or .env)');
  }

  const trimmedUrl = videoUrl.trim();
  const client = new ApifyClient({ token });

  const input = {
    directUrls: [trimmedUrl],
    resultsType: 'posts',
    resultsLimit: 1,
    scrapeVideo: true,
    downloadVideos: false,
    proxy: { useApifyProxy: true },
  };

  const run = await client.actor(ACTOR_ID).call(input, {
    waitSecs: WAIT_FOR_FINISH_SECS,
  });

  if (run.status !== 'SUCCEEDED') {
    throw new Error(
      `Apify Instagram run failed: status ${run.status}. Check run: https://console.apify.com/actors/runs/${run.id}`
    );
  }

  const defaultDatasetId = run.defaultDatasetId;
  if (!defaultDatasetId) {
    throw new Error('Instagram scraper run produced no dataset');
  }

  const { items } = await client.dataset(defaultDatasetId).listItems();
  const first = items?.[0];
  if (!first) {
    throw new Error('Instagram scraper returned no posts');
  }

  const videoUrlFromApi =
    first.videoUrl ?? first.video_url ?? first.displayUrl ?? first.display_url ?? null;
  if (!videoUrlFromApi || typeof videoUrlFromApi !== 'string') {
    throw new Error('Instagram post has no video URL (may be image-only or private)');
  }

  const fileName = `${safeId}.mp4`;
  const localPath = `${downloadsDir}/${fileName}`;

  const res = await fetch(videoUrlFromApi, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok) {
    throw new Error(`Failed to download Instagram video from CDN: HTTP ${res.status}`);
  }
  const body = res.body;
  if (!body) {
    throw new Error('Empty response body when downloading Instagram video');
  }

  const nodeStream = Readable.fromWeb(body);
  const writer = createWriteStream(localPath);
  await pipeline(nodeStream, writer);

  return { fileName };
}
