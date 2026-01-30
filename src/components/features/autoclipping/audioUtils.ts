export interface AudioAnalysisResult {
  peaks: number[];
  clips: { start: number; end: number; score: number }[];
}

interface WindowWithWebkitAudioContext extends Window {
  webkitAudioContext?: typeof AudioContext;
}

const getAudioContext = (): AudioContext => {
  const windowWithWebkit = window as WindowWithWebkitAudioContext;
  const AudioContextClass = window.AudioContext || windowWithWebkit.webkitAudioContext;
  if (!AudioContextClass) {
    throw new Error('AudioContext is not supported in this browser');
  }
  return new AudioContextClass();
};

// Configuration constants
const WINDOW_DURATION_SECONDS = 1;
const ENERGY_THRESHOLD_MULTIPLIER = 1.2;
const MIN_HIGH_ENERGY_DURATION_SECONDS = 5;
const CLIP_PADDING_SECONDS = 2;
const MAX_CLIPS_TO_RETURN = 6;
const FALLBACK_CLIP_INTERVAL_SECONDS = 30;
const FALLBACK_CLIP_SCORE = 80;
const MIN_FALLBACK_CLIP_DURATION = 10;

/**
 * Calculate RMS energy values for audio windows
 */
const calculateEnergies = (rawData: Float32Array, sampleRate: number): number[] => {
  const samplesPerWindow = Math.floor(sampleRate * WINDOW_DURATION_SECONDS);
  const energies: number[] = [];
  
  for (let i = 0; i < rawData.length; i += samplesPerWindow) {
    let sum = 0;
    const end = Math.min(i + samplesPerWindow, rawData.length);
    for (let j = i; j < end; j++) {
      sum += rawData[j] * rawData[j];
    }
    const rms = Math.sqrt(sum / (end - i));
    energies.push(rms);
  }
  
  return energies;
};

/**
 * Find potential clip boundaries based on energy levels
 */
const findPotentialClips = (
  energies: number[],
  duration: number,
  threshold: number
): { start: number; end: number; score: number }[] => {
  const potentialClips: { start: number; end: number; score: number }[] = [];
  let currentClipStart = -1;
  let currentClipEnergy = 0;

  for (let i = 0; i < energies.length; i++) {
    if (energies[i] > threshold) {
      if (currentClipStart === -1) {
        currentClipStart = i;
      }
      currentClipEnergy += energies[i];
    } else {
      if (currentClipStart !== -1) {
        const clipDuration = i - currentClipStart;
        if (clipDuration >= MIN_HIGH_ENERGY_DURATION_SECONDS) {
          potentialClips.push({
            start: Math.max(0, currentClipStart - CLIP_PADDING_SECONDS),
            end: Math.min(duration, i + CLIP_PADDING_SECONDS),
            score: currentClipEnergy / clipDuration
          });
        }
        currentClipStart = -1;
        currentClipEnergy = 0;
      }
    }
  }

  // Don't forget the last clip if we ended on high energy
  if (currentClipStart !== -1) {
    const clipDuration = energies.length - currentClipStart;
    if (clipDuration >= MIN_HIGH_ENERGY_DURATION_SECONDS) {
      potentialClips.push({
        start: Math.max(0, currentClipStart - CLIP_PADDING_SECONDS),
        end: Math.min(duration, energies.length + CLIP_PADDING_SECONDS),
        score: currentClipEnergy / clipDuration
      });
    }
  }

  return potentialClips;
};

/**
 * Refine clip boundaries and select top clips
 */
const refineClips = (
  potentialClips: { start: number; end: number; score: number }[],
  duration: number,
  minClipDuration: number,
  maxClipDuration: number
): { start: number; end: number; score: number }[] => {
  return potentialClips
    .map(c => {
      let start = Math.max(0, c.start);
      let end = Math.min(duration, c.end);
      const currDur = end - start;
      
      if (currDur < minClipDuration) {
        end = Math.min(duration, start + minClipDuration);
      } else if (currDur > maxClipDuration) {
        end = start + maxClipDuration;
      }
      
      return { ...c, start, end };
    })
    .filter(c => c.end > c.start) // Remove invalid clips
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CLIPS_TO_RETURN);
};

/**
 * Generate fallback clips when audio analysis doesn't find interesting segments
 */
const generateFallbackClips = (duration: number): { start: number; end: number; score: number }[] => {
  const safeDuration = Math.max(duration, 1);
  const fallbackClips: { start: number; end: number; score: number }[] = [];
  
  // For very short videos, return one clip covering the whole video
  if (safeDuration < FALLBACK_CLIP_INTERVAL_SECONDS) {
    fallbackClips.push({
      start: 0,
      end: safeDuration,
      score: FALLBACK_CLIP_SCORE
    });
    return fallbackClips;
  }
  
  const clipCount = Math.min(Math.ceil(safeDuration / FALLBACK_CLIP_INTERVAL_SECONDS), 5);
  
  for (let i = 0; i < clipCount; i++) {
    const start = i * FALLBACK_CLIP_INTERVAL_SECONDS;
    const end = Math.min((i + 1) * FALLBACK_CLIP_INTERVAL_SECONDS, safeDuration);
    
    // Only add if clip is long enough
    if (end - start >= MIN_FALLBACK_CLIP_DURATION || i === 0) {
      fallbackClips.push({
        start,
        end,
        score: FALLBACK_CLIP_SCORE - i * 5
      });
    }
  }
  
  // Ensure at least one clip
  if (fallbackClips.length === 0) {
    fallbackClips.push({
      start: 0,
      end: safeDuration,
      score: FALLBACK_CLIP_SCORE
    });
  }
  
  return fallbackClips;
};

/**
 * Try to extract audio from a video file using HTML5 video element
 * This is a workaround for when the file is a video, not pure audio
 */
const extractAudioFromVideo = async (file: File): Promise<ArrayBuffer | null> => {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.src = url;
    video.muted = true;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.src = '';
    };

    video.onloadedmetadata = async () => {
      try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        cleanup();
        resolve(arrayBuffer);
      } catch {
        cleanup();
        resolve(null);
      }
    };

    video.onerror = () => {
      cleanup();
      resolve(null);
    };

    // Timeout after 10 seconds
    setTimeout(() => {
      cleanup();
      resolve(null);
    }, 10000);
  });
};

/**
 * Analyze audio/video file to find interesting clips based on energy levels
 * 
 * Note: This function can accept both audio files and video files.
 * For video files, the browser's AudioContext will attempt to decode the audio track.
 * This works for most common formats (MP4, WebM) but may fail for some codecs.
 */
export const analyzeAudioForClips = async (
  file: File,
  duration: number,
  minClipDuration = 15,
  maxClipDuration = 60
): Promise<AudioAnalysisResult> => {
  let audioContext: AudioContext | null = null;
  
  try {
    audioContext = getAudioContext();
    
    // Try to decode the file's audio
    let arrayBuffer: ArrayBuffer;
    
    try {
      arrayBuffer = await file.arrayBuffer();
    } catch (bufferError) {
      console.warn('Failed to read file as ArrayBuffer:', bufferError);
      return { peaks: [], clips: generateFallbackClips(duration) };
    }
    
    let audioBuffer: AudioBuffer;
    
    try {
      // This may fail for some video formats
      audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));
    } catch (decodeError) {
      console.warn('Failed to decode audio directly, trying video extraction:', decodeError);
      
      // Try extracting audio from video
      const videoArrayBuffer = await extractAudioFromVideo(file);
      if (videoArrayBuffer) {
        try {
          audioBuffer = await audioContext.decodeAudioData(videoArrayBuffer.slice(0));
        } catch {
          console.warn('Video audio extraction also failed, using fallback clips');
          return { peaks: [], clips: generateFallbackClips(duration) };
        }
      } else {
        console.warn('Could not extract audio from video, using fallback clips');
        return { peaks: [], clips: generateFallbackClips(duration) };
      }
    }
    
    const rawData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    
    // Validate audio data
    if (rawData.length === 0 || sampleRate <= 0) {
      console.warn('Invalid audio data, using fallback clips');
      return { peaks: [], clips: generateFallbackClips(duration) };
    }
    
    const energies = calculateEnergies(rawData, sampleRate);
    
    if (energies.length === 0) {
      console.warn('No energy data calculated, using fallback clips');
      return { peaks: [], clips: generateFallbackClips(duration) };
    }
    
    const avgEnergy = energies.reduce((a, b) => a + b, 0) / energies.length;
    const threshold = avgEnergy * ENERGY_THRESHOLD_MULTIPLIER;
    
    const potentialClips = findPotentialClips(energies, duration, threshold);
    let finalClips = refineClips(potentialClips, duration, minClipDuration, maxClipDuration);
    
    if (finalClips.length === 0) {
      finalClips = generateFallbackClips(duration);
    }
    
    return { peaks: energies, clips: finalClips };
    
  } catch (error) {
    console.error('Audio analysis error:', error);
    return { peaks: [], clips: generateFallbackClips(duration) };
    
  } finally {
    if (audioContext) {
      try {
        await audioContext.close();
      } catch {
        // Ignore close errors
      }
    }
  }
};