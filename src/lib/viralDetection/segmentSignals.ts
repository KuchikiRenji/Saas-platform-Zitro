import type { TranscriptSegment, SegmentSignals } from './types';

const EMPHASIS_KEYWORDS = ['really', 'very', 'so', 'actually', 'literally', 'just', 'absolutely', 'definitely', 'totally', 'honestly', 'basically', 'seriously'];
const EMOTIONAL_KEYWORDS = ['wow', 'omg', 'amazing', 'incredible', 'insane', 'crazy', 'love', 'hate', 'best', 'worst', 'never', 'always', 'shocked', 'surprised', 'unbelievable', 'awesome', 'perfect', 'terrible', 'holy', 'damn', 'yes', 'no', 'wait', 'oh', 'whoa', 'jeez', 'gosh', 'react', 'reaction'];

function wordCount(text: string): number {
  return (text || '').trim().split(/\s+/).filter(Boolean).length;
}

export function computeSegmentSignals(segment: TranscriptSegment, previousSegment: TranscriptSegment | null): SegmentSignals {
  const text = (segment.text || '').trim();
  const durationSec = Math.max(0.01, segment.end - segment.start);
  const words = wordCount(text);
  let speechPaceChange = 50;
  if (previousSegment) {
    const prevDuration = Math.max(0.01, previousSegment.end - previousSegment.start);
    const prevWords = wordCount(previousSegment.text || '');
    const ratio = prevWords / prevDuration > 0 ? (words / durationSec) / (prevWords / prevDuration) : 1;
    speechPaceChange = Math.min(100, Math.max(0, 50 + (ratio - 1) * 50));
  }
  const exclamations = (text.match(/!/g) || []).length;
  const capsWords = text.split(/\s+/).filter((w) => w.length > 1 && w === w.toUpperCase()).length;
  const lower = text.toLowerCase();
  const emphasisHits = EMPHASIS_KEYWORDS.filter((k) => lower.includes(k)).length;
  const emphasisScore = Math.min(100, Math.min(10, exclamations * 3 + capsWords * 2 + emphasisHits) * 10);
  const emotionalHits = EMOTIONAL_KEYWORDS.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi').test(text)).length;
  const emotionalKeywordScore = Math.min(100, emotionalHits * 15);
  return { speechPaceChange, emphasisScore, emotionalKeywordScore };
}

export function computeAllSegmentSignals(segments: TranscriptSegment[]): SegmentSignals[] {
  return segments.map((seg, i) => computeSegmentSignals(seg, i > 0 ? segments[i - 1]! : null));
}
