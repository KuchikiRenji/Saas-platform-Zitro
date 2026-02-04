import type { TranscriptSegment, TranscriptWindow } from './types';

/** Split transcript into overlapping time-based windows. Deterministic order. */
export function createTranscriptWindows(
  segments: TranscriptSegment[],
  windowSeconds = 45,
  overlapSeconds = 15
): TranscriptWindow[] {
  if (!segments?.length) return [];
  const stepSeconds = Math.max(1, windowSeconds - overlapSeconds);
  const duration = Math.max(...segments.map((s) => s.end), 0);
  const windows: TranscriptWindow[] = [];
  let windowStart = 0;
  while (windowStart < duration) {
    const windowEnd = Math.min(windowStart + windowSeconds, duration);
    const segmentIndices: number[] = [];
    const windowSegments: TranscriptSegment[] = [];
    for (const seg of segments) {
      if (seg.start < windowEnd && seg.end > windowStart) {
        segmentIndices.push(seg.index);
        windowSegments.push(seg);
      }
    }
    if (segmentIndices.length > 0) {
      windows.push({ window_start: windowStart, window_end: windowEnd, segment_indices: segmentIndices, segments: windowSegments });
    }
    windowStart += stepSeconds;
    if (windowEnd >= duration) break;
  }
  return windows;
}
