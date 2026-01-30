import { scriptService } from './scriptService';

export interface ViralMoment {
  start: number;
  end: number;
  title: string;
  reason: string;
  score: number;
}

/**
 * Parse viral moments from various AI response formats
 */
function parseViralMoments(responseScript: string, duration: number): ViralMoment[] {
  if (!responseScript || typeof responseScript !== 'string' || responseScript.trim() === '') {
    console.warn('Empty or invalid response script');
    return [];
  }

  const trimmed = responseScript.trim();
  console.log('Parsing viral moments from:', trimmed.slice(0, 300));

  // Try parsing as-is first (might be direct JSON array or object)
  try {
    const parsed = JSON.parse(trimmed);
    
    // If it's an array, validate and return
    if (Array.isArray(parsed)) {
      return validateMoments(parsed, duration);
    }
    
    // If it's an object, look for moments/clips array inside
    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.moments)) return validateMoments(parsed.moments, duration);
      if (Array.isArray(parsed.clips)) return validateMoments(parsed.clips, duration);
      if (Array.isArray(parsed.segments)) return validateMoments(parsed.segments, duration);
      if (Array.isArray(parsed.data)) return validateMoments(parsed.data, duration);
    }
  } catch {
    // Not valid JSON, try extraction
  }

  // Try to extract JSON array from response text
  const arrayMatch = trimmed.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    try {
      const parsed = JSON.parse(arrayMatch[0]);
      if (Array.isArray(parsed)) {
        return validateMoments(parsed, duration);
      }
    } catch {
      // Continue
    }
  }

  // Try to extract JSON object with moments
  const objectMatch = trimmed.match(/\{[\s\S]*"moments"[\s\S]*\}/);
  if (objectMatch) {
    try {
      const parsed = JSON.parse(objectMatch[0]);
      if (parsed.moments && Array.isArray(parsed.moments)) {
        return validateMoments(parsed.moments, duration);
      }
    } catch {
      // Continue
    }
  }

  console.warn('Could not parse viral moments from response');
  return [];
}

/**
 * Validate and sanitize moments array
 */
function validateMoments(moments: unknown[], duration: number): ViralMoment[] {
  if (!Array.isArray(moments)) return [];

  return moments
    .filter((m): m is Record<string, unknown> => m !== null && typeof m === 'object')
    .map((m, i) => ({
      start: Math.max(0, Number(m.start) || 0),
      end: Math.min(duration, Math.max(Number(m.start) || 0 + 10, Number(m.end) || 15)),
      title: String(m.title || `Viral Moment #${i + 1}`),
      reason: String(m.reason || 'Engaging content'),
      score: Math.min(100, Math.max(0, Number(m.score) || 80)),
    }))
    .filter((m) => m.end > m.start && m.end - m.start >= 3) // At least 3 seconds
    .slice(0, 6); // Max 6 clips
}

export const clipReasoningService = {
  async findViralMoments(transcript: string, duration: number): Promise<ViralMoment[]> {
    // Ensure valid inputs
    if (!transcript || transcript.trim().length < 10) {
      console.warn('Transcript too short for viral moment analysis');
      return [];
    }

    const safeDuration = Math.max(duration, 10);

    // Build prompt that explicitly requests the format we want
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
      console.log('🧠 Requesting viral moments analysis...');
      const result = await scriptService.generateScript({
        prompt,
        type: 'custom',
        tone: 'professional',
      });

      console.log('📝 Raw script response:', result.script?.slice(0, 500));

      // Parse using robust parser
      const moments = parseViralMoments(result.script, safeDuration);

      if (moments.length === 0) {
        console.warn('No valid moments extracted from AI response');
      } else {
        console.log(`✅ Extracted ${moments.length} viral moments`);
      }

      return moments;
    } catch (error) {
      console.error('Viral moment analysis error:', error);
      // Return empty array instead of throwing - let caller handle fallback
      return [];
    }
  },
};

