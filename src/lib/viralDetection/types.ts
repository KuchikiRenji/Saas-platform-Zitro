/** Structured transcript segment with index for LLM selection */
export interface TranscriptSegment {
  index: number;
  start: number;
  end: number;
  text: string;
}

/** Overlapping context window for chunked LLM processing */
export interface TranscriptWindow {
  window_start: number;
  window_end: number;
  segment_indices: number[];
  segments: TranscriptSegment[];
}

/** Behavioral signals per segment (0-100) */
export interface SegmentSignals {
  speechPaceChange: number;
  emphasisScore: number;
  emotionalKeywordScore: number;
}

/** Viral moment output: time range + metadata */
export interface ViralMoment {
  start: number;
  end: number;
  title: string;
  reason: string;
  score: number;
  startSegmentIndex?: number;
  endSegmentIndex?: number;
}

/** LLM response: segment indices */
export interface ViralMomentFromLLM {
  start_segment_index: number;
  end_segment_index: number;
  title: string;
  reason: string;
  viral_score: number;
  requires_setup: boolean;
}

/** Options for boundary expansion */
export interface ExpandClipBoundariesOptions {
  maxSetupExpandSeconds?: number;
  maxPayoffExpandSeconds?: number;
  minDurationSeconds?: number;
  maxDurationSeconds?: number;
  reservedRanges?: { startIdx: number; endIdx: number }[];
}
