import type { TranscriptSegment, ViralMoment, ViralMomentFromLLM } from './types';
import { expandClipBoundaries } from './boundaryExpansion';
import { computeAllSegmentSignals } from './segmentSignals';
import { mapIndicesToMoments } from './scoring';

function segmentRangesOverlap(s1: number, e1: number, s2: number, e2: number): boolean {
  return s1 <= e2 && s2 <= e1;
}

const MAX_CLIPS_FINAL = 6;

/**
 * Aggregate window results: sort by score, dedupe by overlap, expand boundaries, map to ViralMoment with blended score.
 */
export function aggregateAndDeduplicate(
  allIndexMoments: ViralMomentFromLLM[],
  segments: TranscriptSegment[],
  duration: number,
  maxClips: number = MAX_CLIPS_FINAL
): ViralMoment[] {
  const maxIdx = segments.length - 1;
  const validated = allIndexMoments
    .map((m) => ({
      ...m,
      start_segment_index: Math.max(0, Math.min(m.start_segment_index, maxIdx)),
      end_segment_index: Math.max(0, Math.min(m.end_segment_index, maxIdx)),
    }))
    .filter((m) => m.end_segment_index >= m.start_segment_index);

  const sorted = [...validated].sort((a, b) => {
    if (b.viral_score !== a.viral_score) return b.viral_score - a.viral_score;
    if (a.start_segment_index !== b.start_segment_index) return a.start_segment_index - b.start_segment_index;
    return a.end_segment_index - b.end_segment_index;
  });

  const addedRanges: { start: number; end: number }[] = [];
  const selected: ViralMomentFromLLM[] = [];
  for (const m of sorted) {
    if (selected.length >= maxClips) break;
    if (!addedRanges.some((r) => segmentRangesOverlap(m.start_segment_index, m.end_segment_index, r.start, r.end))) {
      addedRanges.push({ start: m.start_segment_index, end: m.end_segment_index });
      selected.push(m);
    }
  }

  const expandedRanges: { startIdx: number; endIdx: number }[] = [];
  for (const m of selected) {
    const { startIdx, endIdx } = expandClipBoundaries(segments, m.start_segment_index, m.end_segment_index, {
      maxSetupExpandSeconds: 5,
      maxPayoffExpandSeconds: 7,
      minDurationSeconds: 10,
      maxDurationSeconds: 60,
      reservedRanges: expandedRanges,
    });
    expandedRanges.push({ startIdx, endIdx });
  }

  const expandedSelected: ViralMomentFromLLM[] = selected.map((m, i) => ({
    ...m,
    start_segment_index: expandedRanges[i]!.startIdx,
    end_segment_index: expandedRanges[i]!.endIdx,
  }));

  const segmentSignals = computeAllSegmentSignals(segments);
  return mapIndicesToMoments(expandedSelected, segments, duration, segmentSignals).slice(0, maxClips);
}
