import type { TranscriptSegment, SegmentSignals, ViralMoment, ViralMomentFromLLM } from './types';

const LLM_WEIGHT = 0.6;
const EMOTIONAL_WEIGHT = 0.2;
const PACE_WEIGHT = 0.2;

/** Blend LLM score with behavioral signals; normalized 0-100. */
export function blendClipScore(llmScore: number, avgEmotional: number, avgSpeechPace: number): number {
  const raw =
    LLM_WEIGHT * Math.min(100, Math.max(0, llmScore)) +
    EMOTIONAL_WEIGHT * Math.min(100, Math.max(0, avgEmotional)) +
    PACE_WEIGHT * Math.min(100, Math.max(0, avgSpeechPace));
  return Math.min(100, Math.max(0, Math.round(raw)));
}

/** Map index-based LLM moments to ViralMoment with timestamps; optional signal blending. */
export function mapIndicesToMoments(
  indexMoments: ViralMomentFromLLM[],
  segments: TranscriptSegment[],
  duration: number,
  segmentSignals?: SegmentSignals[]
): ViralMoment[] {
  const maxIdx = segments.length - 1;
  const hasSignals = Array.isArray(segmentSignals) && segmentSignals.length === segments.length;
  return indexMoments
    .map((m) => {
      const startIdx = Math.max(0, Math.min(m.start_segment_index, maxIdx));
      const endIdx = Math.max(0, Math.min(m.end_segment_index, maxIdx));
      if (endIdx < startIdx) return null;
      const startTime = segments[startIdx].start;
      const endTime = segments[endIdx].end;
      if (endTime <= startTime) return null;
      let score: number;
      if (hasSignals) {
        let sumEmotional = 0, sumPace = 0, count = 0;
        for (let i = startIdx; i <= endIdx; i++) {
          sumEmotional += segmentSignals![i]!.emotionalKeywordScore;
          sumPace += segmentSignals![i]!.speechPaceChange;
          count++;
        }
        const n = count || 1;
        score = blendClipScore(m.viral_score, sumEmotional / n, sumPace / n);
      } else {
        score = Math.min(100, Math.max(0, m.viral_score));
      }
      return {
        start: Math.max(0, Math.min(startTime, duration)),
        end: Math.max(0, Math.min(endTime, duration)),
        title: m.title,
        reason: m.reason,
        score,
        startSegmentIndex: startIdx,
        endSegmentIndex: endIdx,
      };
    })
    .filter((m): m is ViralMoment => m !== null)
    .filter((m) => m.end > m.start && m.end - m.start >= 3)
    .slice(0, 6);
}
