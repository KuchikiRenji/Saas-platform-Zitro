/**
 * Refine clip boundaries using RMS-based silence detection.
 * Snaps start to nearest silence before speech and end to nearest silence after speech.
 * Optimized for browser: works on a bounded slice of the buffer.
 */

const DEFAULT_SEARCH_WINDOW_MS = 500;
const DEFAULT_MAX_EXTENSION_SECONDS = 1;
const DEFAULT_SILENCE_THRESHOLD = 0.015;
const RMS_WINDOW_MS = 20;

export interface RefineBoundariesOptions {
  /** Search ± this many ms around start/end (default 500) */
  searchWindowMs?: number;
  /** Do not extend beyond original segment by more than this (default 1) */
  maxExtensionSeconds?: number;
  /** RMS below this = silence (default 0.015) */
  silenceThreshold?: number;
}

/**
 * Compute RMS of a Float32Array slice.
 */
function rms(samples: Float32Array, start: number, length: number): number {
  if (length <= 0) return 0;
  let sum = 0;
  const end = Math.min(start + length, samples.length);
  for (let i = start; i < end; i++) {
    const s = samples[i]!;
    sum += s * s;
  }
  return Math.sqrt(sum / (end - start));
}

/**
 * Refine start/end timestamps to silence boundaries.
 * - Start: snap backward to nearest silence before speech (±500ms, max 1s extension).
 * - End: snap forward to nearest silence after speech (±500ms, max 1s extension).
 * Returns adjusted { startTime, endTime }.
 */
export function refineBoundariesWithSilence(
  audioBuffer: AudioBuffer,
  startTime: number,
  endTime: number,
  options: RefineBoundariesOptions = {}
): { startTime: number; endTime: number } {
  const {
    searchWindowMs = DEFAULT_SEARCH_WINDOW_MS,
    maxExtensionSeconds = DEFAULT_MAX_EXTENSION_SECONDS,
    silenceThreshold = DEFAULT_SILENCE_THRESHOLD,
  } = options;

  const sr = audioBuffer.sampleRate;
  const duration = audioBuffer.duration;
  const channel = audioBuffer.getChannelData(0);
  if (!channel || channel.length === 0) return { startTime, endTime };

  const searchSec = searchWindowMs / 1000;
  const windowSamples = Math.max(1, Math.floor((RMS_WINDOW_MS / 1000) * sr));
  const maxStartDelta = Math.min(searchSec, maxExtensionSeconds);
  const maxEndDelta = Math.min(searchSec, maxExtensionSeconds);

  const timeToSample = (t: number) => Math.max(0, Math.min(Math.floor(t * sr), channel.length - 1));

  // Search backward from startTime: last (closest to start) window where RMS < threshold
  const startSearchBegin = Math.max(0, startTime - maxStartDelta);
  let newStart = startTime;
  let t = startTime;
  const startStep = RMS_WINDOW_MS / 1000;
  while (t >= startSearchBegin) {
    const idx = timeToSample(t);
    const r = rms(channel, idx, windowSamples);
    if (r < silenceThreshold) {
      newStart = t;
      break;
    }
    t -= startStep;
  }
  if (t < startSearchBegin) {
    const idx = timeToSample(startSearchBegin);
    if (rms(channel, idx, windowSamples) < silenceThreshold) {
      newStart = startSearchBegin;
    }
  }
  newStart = Math.max(0, Math.min(newStart, startTime));
  newStart = Math.max(startTime - maxExtensionSeconds, newStart);

  // Search forward from endTime: first window where RMS < threshold
  const endSearchEnd = Math.min(duration, endTime + maxEndDelta);
  let newEnd = endTime;
  t = endTime;
  while (t <= endSearchEnd) {
    const idx = timeToSample(t);
    const r = rms(channel, idx, windowSamples);
    if (r < silenceThreshold) {
      newEnd = t;
      break;
    }
    t += startStep;
  }
  if (t > endSearchEnd) {
    const idx = timeToSample(endSearchEnd);
    if (rms(channel, idx, windowSamples) < silenceThreshold) {
      newEnd = endSearchEnd;
    }
  }
  newEnd = Math.min(duration, Math.max(newEnd, endTime));
  newEnd = Math.min(endTime + maxExtensionSeconds, newEnd);

  if (newEnd <= newStart) {
    return { startTime, endTime };
  }
  return { startTime: newStart, endTime: newEnd };
}
