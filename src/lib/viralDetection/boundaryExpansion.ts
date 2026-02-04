import type { TranscriptSegment, ExpandClipBoundariesOptions } from './types';

const SENTENCE_END = /[.!?]\s*$/;
const TOPIC_SHIFT_STARTERS = /\b(so|anyway|now|but|well|okay|ok)\s+/i;
const LAUGHTER_OR_REACTION = /\b(ha|haha|hehe|lol|lmao|omg|oh\s+my|wow|oh\s+wow|😂|🤣|😅)\b|\.\.\.$/i;

function segmentDuration(seg: TranscriptSegment): number {
  return Math.max(0, seg.end - seg.start);
}

function endsWithSentenceBoundary(seg: TranscriptSegment): boolean {
  return SENTENCE_END.test((seg.text || '').trim());
}

function hasTopicShift(seg: TranscriptSegment): boolean {
  const t = (seg.text || '').trim();
  return TOPIC_SHIFT_STARTERS.test(t) || endsWithSentenceBoundary(seg);
}

function hasLaughterOrReaction(seg: TranscriptSegment): boolean {
  return LAUGHTER_OR_REACTION.test((seg.text || '').trim());
}

/**
 * Expand clip boundaries: setup (backwards) and payoff (forward) with
 * sentence/topic/reaction stops; clamp duration 10–60s and respect reserved ranges.
 */
export function expandClipBoundaries(
  segments: TranscriptSegment[],
  startIdx: number,
  endIdx: number,
  options: ExpandClipBoundariesOptions = {}
): { startIdx: number; endIdx: number } {
  const {
    maxSetupExpandSeconds = 5,
    maxPayoffExpandSeconds = 7,
    minDurationSeconds = 10,
    maxDurationSeconds = 60,
    reservedRanges = [],
  } = options;

  const n = segments.length;
  if (n === 0) return { startIdx: 0, endIdx: 0 };
  startIdx = Math.max(0, Math.min(startIdx, n - 1));
  endIdx = Math.max(0, Math.min(endIdx, n - 1));
  if (endIdx < startIdx) endIdx = startIdx;

  const minStartFromReserved = reservedRanges
    .filter((r) => r.endIdx < startIdx)
    .reduce((max, r) => Math.max(max, r.endIdx + 1), 0);
  const maxEndFromReserved = reservedRanges
    .filter((r) => r.startIdx > endIdx)
    .reduce((min, r) => (min === undefined ? r.startIdx - 1 : Math.min(min, r.startIdx - 1)), undefined as number | undefined);
  const maxEndCap = maxEndFromReserved !== undefined ? Math.min(n - 1, maxEndFromReserved) : n - 1;

  let newStart = startIdx;
  let setupSeconds = 0;
  for (let i = startIdx - 1; i >= 0 && i >= minStartFromReserved; i--) {
    if (setupSeconds >= maxSetupExpandSeconds) break;
    const seg = segments[i]!;
    if (endsWithSentenceBoundary(seg) || hasTopicShift(seg)) break;
    const d = segmentDuration(seg);
    if (setupSeconds + d > maxSetupExpandSeconds) break;
    newStart = i;
    setupSeconds += d;
  }

  let newEnd = endIdx;
  let payoffSeconds = 0;
  for (let i = endIdx + 1; i <= maxEndCap; i++) {
    if (payoffSeconds >= maxPayoffExpandSeconds) break;
    const seg = segments[i]!;
    if (endsWithSentenceBoundary(seg) || hasLaughterOrReaction(seg)) {
      newEnd = i;
      payoffSeconds += segmentDuration(seg);
      break;
    }
    const d = segmentDuration(seg);
    if (payoffSeconds + d > maxPayoffExpandSeconds) break;
    newEnd = i;
    payoffSeconds += d;
  }

  let startTime = segments[newStart]!.start;
  let endTime = segments[newEnd]!.end;
  let duration = endTime - startTime;

  if (duration < minDurationSeconds) {
    const need = minDurationSeconds - duration;
    if (newEnd < n - 1) {
      const extra = Math.min(need, segments[newEnd + 1]!.end - endTime);
      if (extra > 0) {
        newEnd = newEnd + 1;
        endTime = segments[newEnd]!.end;
        duration = endTime - startTime;
      }
    }
    if (duration < minDurationSeconds && newStart > 0) {
      const extra = Math.min(minDurationSeconds - duration, startTime - segments[newStart - 1]!.start);
      if (extra > 0) {
        newStart = newStart - 1;
        duration = segments[newEnd]!.end - segments[newStart]!.start;
      }
    }
  }

  if (duration > maxDurationSeconds) {
    while (duration > maxDurationSeconds && newStart < newEnd) {
      newStart++;
      duration = segments[newEnd]!.end - segments[newStart]!.start;
    }
    while (duration > maxDurationSeconds && newEnd > newStart) {
      newEnd--;
      duration = segments[newEnd]!.end - segments[newStart]!.start;
    }
  }

  return { startIdx: newStart, endIdx: newEnd };
}
