import { analyzeAudioForClips } from './audioUtils';
import { TIMING } from '../../../constants/timing';

/** LLM-selected segment indices (before boundary expansion/refinement) */
export interface RawLLMBoundaries {
  startIdx: number;
  endIdx: number;
}

/** Time-based boundaries in seconds */
export interface TimeBoundaries {
  startTime: number;
  endTime: number;
}

export interface GeneratedClip {
  id: string;
  title: string;
  /** Effective clip range (refined or user-edited); used by UI and export */
  startTimeSeconds: number;
  endTimeSeconds: number;
  duration: string;
  score: number;
  thumbnail: string;
  blob?: Blob;
  reason?: string;
  /** Segment indices from LLM selection (before expansion/refinement) */
  rawLLMBoundaries?: RawLLMBoundaries;
  /** Boundaries after silence/expansion refinement; default for playback */
  refinedBoundaries?: TimeBoundaries;
  /** User-edited boundaries; when set, override refined for playback */
  userEditedBoundaries?: TimeBoundaries;
}

/** Transcript segment from transcription (start/end in seconds) */
export interface TranscriptSegmentForValidation {
  start: number;
  end: number;
  text: string;
}

const SENTENCE_END = /[.!?]\s*$/;
const SENTENCE_START = /^[A-Z0-9"]/;
const MID_SENTENCE_STARTERS = /^\s*(and|but|or|so|because|when|while|if|as|like|that|which|who)\s+/i;
const FILLER_PHRASES = /\b(um|uh|er|ah|like|you know|i mean|so anyway|well actually|kind of|sort of)\b/gi;
const MIN_SEGMENTS = 2;
const MAX_FILLER_RATIO = 0.5;
const MIN_CONTENT_WORDS = 3;

/**
 * Reject clips that start/end mid-sentence, are incomplete fragments,
 * have fewer than 2 segments, or are mostly filler.
 * Returns true if the clip is valid.
 */
export function clipQualityValidator(
  clip: { startTimeSeconds: number; endTimeSeconds: number },
  transcriptSegments: TranscriptSegmentForValidation[]
): boolean {
  if (!Array.isArray(transcriptSegments) || transcriptSegments.length === 0) {
    return true;
  }

  const inRange = transcriptSegments.filter(
    (s) => s.start < clip.endTimeSeconds && s.end > clip.startTimeSeconds
  );
  const sorted = [...inRange].sort((a, b) => a.start - b.start);

  if (sorted.length < MIN_SEGMENTS) {
    return false;
  }

  const first = sorted[0]!.text.trim();
  const last = sorted[sorted.length - 1]!.text.trim();

  if (!first || !last) {
    return false;
  }

  const prevSegments = transcriptSegments
    .filter((s) => s.end <= clip.startTimeSeconds)
    .sort((a, b) => b.end - a.end);
  const prev = prevSegments[0];
  const prevEndsSentence = prev ? SENTENCE_END.test((prev.text || '').trim()) : true;
  const firstStartsSentence = SENTENCE_START.test(first) && !MID_SENTENCE_STARTERS.test(first);
  if (!prevEndsSentence && !firstStartsSentence) {
    return false;
  }

  if (!SENTENCE_END.test(last)) {
    return false;
  }

  const fullText = sorted.map((s) => s.text || '').join(' ').trim();
  const words = fullText.split(/\s+/).filter(Boolean);
  if (words.length < MIN_CONTENT_WORDS) {
    return false;
  }

  const fillerMatches = fullText.match(FILLER_PHRASES) || [];
  const fillerRatio = words.length > 0 ? fillerMatches.length / words.length : 0;
  if (fillerRatio > MAX_FILLER_RATIO) {
    return false;
  }

  return true;
}

// Configuration constants
const PREFERRED_CLIP_DURATION = 15; // Preferred duration for each clip
const MIN_CLIP_DURATION = 5;        // Minimum clip duration
const MAX_FALLBACK_CLIPS = 6;
const MAX_SCORE = 100;
const NORMALIZED_MAX_SCORE = 95;
const BASE_SCORE_FALLBACK = 80;
const BASE_SCORE_LINK = 90;
const LINK_CLIP_COUNT = 4;
const LINK_CLIP_DURATION = 15;

/**
 * Generate a unique clip ID
 */
const generateClipId = (index: number): string => {
  return `clip_${index}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
};

/**
 * Format duration in seconds to a readable string
 */
const formatDuration = (seconds: number): string => {
  const rounded = Math.round(seconds);
  if (rounded < 60) {
    return `${rounded}s`;
  }
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
};

/**
 * Generate clips from audio analysis
 */
export const generateClipsFromAudio = async (
  file: File,
  duration: number
): Promise<GeneratedClip[]> => {
  try {
    const result = await analyzeAudioForClips(file, duration);
    
    if (!result.clips || result.clips.length === 0) {
      console.log('Audio analysis returned no clips, using fallback');
      return generateFallbackClipsForFile(duration);
    }
    
    return result.clips.map((c, i) => ({
      id: generateClipId(i),
      title: `Viral Moment #${i + 1}`,
      startTimeSeconds: c.start,
      endTimeSeconds: c.end,
      duration: formatDuration(c.end - c.start),
      score: Math.min(Math.floor(c.score * MAX_SCORE), NORMALIZED_MAX_SCORE),
      thumbnail: ''
    }));
  } catch (error) {
    console.error('Audio analysis failed:', error);
    return generateFallbackClipsForFile(duration);
  }
};

/**
 * Generate fallback clips when AI/audio analysis fails
 * Works for any video duration, including very short videos
 */
export const generateFallbackClipsForFile = (duration: number): GeneratedClip[] => {
  const clips: GeneratedClip[] = [];
  
  // Ensure we have a valid duration
  const safeDuration = Math.max(duration, 1);
  
  // For very short videos (< MIN_CLIP_DURATION), return the whole video as one clip
  if (safeDuration < MIN_CLIP_DURATION) {
    clips.push({
      id: generateClipId(0),
      title: 'Full Video',
      startTimeSeconds: 0,
      endTimeSeconds: safeDuration,
      duration: formatDuration(safeDuration),
      score: BASE_SCORE_FALLBACK,
      thumbnail: ''
    });
    return clips;
  }
  
  // Calculate optimal clip duration based on video length
  let clipDuration = PREFERRED_CLIP_DURATION;
  
  // For videos shorter than preferred clip duration, use half the video length
  if (safeDuration < PREFERRED_CLIP_DURATION * 2) {
    clipDuration = Math.max(MIN_CLIP_DURATION, safeDuration / 2);
  }
  
  // Calculate number of clips
  const maxPossibleClips = Math.floor(safeDuration / clipDuration);
  const count = Math.min(Math.max(1, maxPossibleClips), MAX_FALLBACK_CLIPS);
  
  for (let i = 0; i < count; i++) {
    const startTime = i * clipDuration;
    const endTime = Math.min((i + 1) * clipDuration, safeDuration);
    
    // Don't add clips that are too short
    if (endTime - startTime < MIN_CLIP_DURATION && i > 0) {
      break;
    }
    
    clips.push({
      id: generateClipId(i),
      title: count === 1 ? 'Suggested Clip' : `Segment #${i + 1}`,
      startTimeSeconds: startTime,
      endTimeSeconds: endTime,
      duration: formatDuration(endTime - startTime),
      score: Math.max(BASE_SCORE_FALLBACK - i * 5, 50),
      thumbnail: ''
    });
  }
  
  // Ensure we always return at least one clip
  if (clips.length === 0) {
    clips.push({
      id: generateClipId(0),
      title: 'Full Video',
      startTimeSeconds: 0,
      endTimeSeconds: safeDuration,
      duration: formatDuration(safeDuration),
      score: BASE_SCORE_FALLBACK,
      thumbnail: ''
    });
  }
  
  return clips;
};

/**
 * Generate placeholder clips for URL-based videos (before download)
 * @deprecated - URLs are now downloaded first, use generateFallbackClipsForFile instead
 */
export const generateClipsFromLink = async (): Promise<GeneratedClip[]> => {
  await new Promise(resolve => setTimeout(resolve, TIMING.DELAY_MS.EXTRA_LONG));
  
  const clips: GeneratedClip[] = [];
  for (let i = 0; i < LINK_CLIP_COUNT; i++) {
    clips.push({
      id: generateClipId(i),
      title: `Viral Link Moment #${i + 1}`,
      startTimeSeconds: i * LINK_CLIP_DURATION,
      endTimeSeconds: (i + 1) * LINK_CLIP_DURATION,
      duration: formatDuration(LINK_CLIP_DURATION),
      score: Math.max(BASE_SCORE_LINK - i * 10, 50),
      thumbnail: ''
    });
  }
  
  return clips;
};







