import { scriptService } from './scriptService';
import {
  type ViralMoment,
  type TranscriptSegment,
  type TranscriptWindow,
  type ViralMomentFromLLM,
  createTranscriptWindows,
  aggregateAndDeduplicate,
} from '../../lib/viralDetection';

/** Max characters per window prompt to stay under token limits (~4 chars/token) */
const MAX_CHARS_PER_WINDOW_PROMPT = 8000;
const MAX_SEGMENT_TEXT_LENGTH = 500;

/** Re-export for backwards compatibility */
export type { ViralMoment, TranscriptSegment, TranscriptWindow, ExpandClipBoundariesOptions } from '../../lib/viralDetection';
export { createTranscriptWindows, computeSegmentSignals, expandClipBoundaries } from '../../lib/viralDetection';

/**
 * Parse index-based viral moments from LLM response (moments array with segment indices).
 */
function parseIndexBasedMoments(responseScript: string): ViralMomentFromLLM[] {
  if (!responseScript || typeof responseScript !== 'string' || responseScript.trim() === '') {
    return [];
  }

  const trimmed = responseScript.trim();

  const extractArray = (): ViralMomentFromLLM[] | null => {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.moments)) {
        return parsed.moments;
      }
    } catch {
      // try regex extraction
    }
    const match = trimmed.match(/\{\s*"moments"\s*:\s*\[[\s\S]*\]\s*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (Array.isArray(parsed.moments)) return parsed.moments;
      } catch {
        // ignore
      }
    }
    const arrayMatch = trimmed.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try {
        const arr = JSON.parse(arrayMatch[0]);
        if (Array.isArray(arr)) return arr;
      } catch {
        // ignore
      }
    }
    return null;
  };

  const raw = extractArray();
  if (!raw || !Array.isArray(raw)) return [];

  return raw
    .filter((m): m is Record<string, unknown> => m !== null && typeof m === 'object')
    .map((m) => ({
      start_segment_index: Number(m.start_segment_index),
      end_segment_index: Number(m.end_segment_index),
      title: String(m.title ?? 'Viral Moment'),
      reason: String(m.reason ?? 'Engaging content'),
      viral_score: Number(m.viral_score ?? 80),
      requires_setup: Boolean(m.requires_setup),
    }));
}

const MAX_CLIPS_FINAL = 6;

/** Build prompt text for one window, truncated to stay under token limit. */
function buildWindowPrompt(
  window: TranscriptWindow,
  duration: number
): string {
  let text = window.segments
    .map((s) => {
      const t = (s.text || '').trim().slice(0, MAX_SEGMENT_TEXT_LENGTH);
      return `[${s.index}] (${s.start.toFixed(1)}s - ${s.end.toFixed(1)}s) ${t}`;
    })
    .join('\n');

  if (text.length > MAX_CHARS_PER_WINDOW_PROMPT) {
    text = text.slice(0, MAX_CHARS_PER_WINDOW_PROMPT) + '\n...[truncated]';
  }

  const minIdx = Math.min(...window.segment_indices);
  const maxIdx = Math.max(...window.segment_indices);
  return `You are a viral short-form video editor. Your task is to pick the best clip candidates from this transcript window for TikTok, Reels, or YouTube Shorts.

TRANSCRIPT (each line is [segment_index] (start_seconds - end_seconds) text). Use only the segment INDEX in brackets—do not invent or guess timestamps.
${text}

Total video duration: ${duration} seconds. Valid segment indices in this window: ${minIdx} to ${maxIdx}.

Select up to 3 moments that have strong viral potential. Prefer segments that work as standalone short clips. Avoid purely informational or explanatory content unless it has a clear payoff.

Viral criteria (prioritize these):
- Emotional spike (reaction, shock, joy, anger, tension)
- Surprise or revelation (twist, “wait for it”, unexpected answer)
- Strong opinion or controversial statement
- Humor or storytelling payoff (punchline, climax, resolution)
- Audience engagement potential (debate, shareability, “you won’t believe”)

For each moment you must:
- Use only segment indices from the transcript (start_segment_index, end_segment_index). Do not hallucinate timestamps or indices that are not in the list above.
- Set requires_setup: true if the clip needs prior context to make sense; false if it stands alone.
- Give a short title and one-sentence reason.
- Score viral_score 0–100 (higher = more viral).

Return strict JSON only, no markdown or extra text:
{
  "moments": [
    {
      "start_segment_index": 0,
      "end_segment_index": 0,
      "title": "Short title",
      "reason": "Why this moment is viral-worthy",
      "viral_score": 85,
      "requires_setup": false
    }
  ]
}
Rules: start_segment_index and end_segment_index must be integers between ${minIdx} and ${maxIdx}; end_segment_index >= start_segment_index. Up to 3 moments. Output only valid JSON.`;
}

/**
 * Parse timestamp-based viral moments (legacy / no segments).
 */
function parseViralMoments(responseScript: string, duration: number): ViralMoment[] {
  if (!responseScript || typeof responseScript !== 'string' || responseScript.trim() === '') {
    return [];
  }

  const trimmed = responseScript.trim();

  const findMomentsArray = (): unknown[] | null => {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (parsed?.moments) return parsed.moments;
      if (parsed?.clips) return parsed.clips;
      if (parsed?.segments) return parsed.segments;
      if (parsed?.data) return parsed.data;
    } catch {
      // continue
    }
    const arrayMatch = trimmed.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try {
        const arr = JSON.parse(arrayMatch[0]);
        if (Array.isArray(arr)) return arr;
      } catch {
        // ignore
      }
    }
    const objectMatch = trimmed.match(/\{[\s\S]*"moments"[\s\S]*\}/);
    if (objectMatch) {
      try {
        const parsed = JSON.parse(objectMatch[0]);
        if (Array.isArray(parsed.moments)) return parsed.moments;
      } catch {
        // ignore
      }
    }
    return null;
  };

  const raw = findMomentsArray();
  if (!raw || !Array.isArray(raw)) return [];

  return raw
    .filter((m): m is Record<string, unknown> => m !== null && typeof m === 'object')
    .map((m, i) => ({
      start: Math.max(0, Number(m.start) ?? 0),
      end: Math.min(duration, Math.max(Number(m.start) ?? 0 + 10, Number(m.end) ?? 15)),
      title: String(m.title ?? `Viral Moment #${i + 1}`),
      reason: String(m.reason ?? 'Engaging content'),
      score: Math.min(100, Math.max(0, Number(m.score) ?? 80)),
    }))
    .filter((m) => m.end > m.start && m.end - m.start >= 3)
    .slice(0, 6);
}

export const clipReasoningService = {
  async findViralMoments(
    transcript: string,
    duration: number,
    segments?: TranscriptSegment[]
  ): Promise<ViralMoment[]> {
    if (!transcript || transcript.trim().length < 10) {
      console.warn('Transcript too short for viral moment analysis');
      return [];
    }

    const safeDuration = Math.max(duration, 10);
    const hasSegments = Array.isArray(segments) && segments.length > 0;

    if (hasSegments) {
      try {
        const windows = createTranscriptWindows(segments, 45, 15);
        const allIndexMoments: ViralMomentFromLLM[] = [];

        for (let i = 0; i < windows.length; i++) {
          const window = windows[i];
          const prompt = buildWindowPrompt(window, safeDuration);

          const result = await scriptService.generateScript({
            prompt,
            type: 'custom',
            tone: 'professional',
          });

          const windowMoments = parseIndexBasedMoments(result.script ?? '');
          for (const m of windowMoments) {
            allIndexMoments.push(m);
          }
        }

        const moments = aggregateAndDeduplicate(
          allIndexMoments,
          segments,
          safeDuration,
          MAX_CLIPS_FINAL
        );

        if (moments.length === 0) {
          console.warn('No valid moments from windowed index-based response');
        } else {
          console.log(`✅ Extracted ${moments.length} viral moments (${windows.length} windows)`);
        }
        return moments;
      } catch (error) {
        console.error('Viral moment analysis error:', error);
        return [];
      }
    }

    // Backwards compatibility: no segments — use timestamp-based prompt and parsing
    const prompt = `Analyze this video transcript and identify up to 6 most viral or engaging segments.
For each segment, provide start time, end time, a catchy title, and why it's engaging.

Transcript:
${transcript.slice(0, 4000)}

Total Duration: ${safeDuration} seconds

IMPORTANT: Return a JSON object with a "moments" array:
{
  "moments": [
    { "start": 10.5, "end": 25.0, "title": "Catchy Title", "reason": "Why engaging...", "score": 95 }
  ]
}

Rules:
- Times must be between 0 and ${safeDuration}
- Each clip should be 10-60 seconds
- Score from 0-100 (higher = more viral)`;

    try {
      console.log('🧠 Requesting viral moments (timestamp-based fallback)...');
      const result = await scriptService.generateScript({
        prompt,
        type: 'custom',
        tone: 'professional',
      });

      const moments = parseViralMoments(result.script ?? '', safeDuration);
      if (moments.length === 0) {
        console.warn('No valid moments extracted from AI response');
      }
      return moments;
    } catch (error) {
      console.error('Viral moment analysis error:', error);
      return [];
    }
  },
};
