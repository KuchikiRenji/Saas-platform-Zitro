import { FileValidationResult } from './types';

const MAX_FILE_SIZE = 500 * 1024 * 1024;
const ALLOWED_VIDEO_FORMATS = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'];
const ALLOWED_AUDIO_FORMATS = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4'];
const MAX_VIDEO_DURATION = 600;
const MIN_RESOLUTION = 720;
const MIN_DURATION = 2;

export interface ValidateVideoFileOptions {
  /** Exact playback duration in seconds from server (e.g. Apify/yt-dlp). When set, used instead of file metadata for duration checks and UI. */
  serverDuration?: number;
}

export const validateVideoFile = async (
  file: File,
  options?: ValidateVideoFileOptions
): Promise<FileValidationResult> => {
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File size exceeds maximum allowed size of ${MAX_FILE_SIZE / (1024 * 1024)}MB`,
    };
  }

  if (!ALLOWED_VIDEO_FORMATS.includes(file.type)) {
    return {
      valid: false,
      error: `Unsupported video format. Allowed formats: ${ALLOWED_VIDEO_FORMATS.join(', ')}`,
    };
  }

  const serverDuration = options?.serverDuration;
  const useServerDuration =
    typeof serverDuration === 'number' &&
    Number.isFinite(serverDuration) &&
    serverDuration >= 0 &&
    serverDuration <= 86400;

  try {
    const metadata = await getVideoMetadata(file);

    // Prefer exact playback time from server when available; otherwise use file metadata.
    const rawSeconds = Number(metadata.duration);
    const isFiniteAndValid =
      Number.isFinite(rawSeconds) && rawSeconds >= 0 && rawSeconds <= 86400;
    const fileDurationSeconds = isFiniteAndValid ? rawSeconds : 0;
    const durationSeconds = useServerDuration ? serverDuration : fileDurationSeconds;

    if (durationSeconds > MAX_VIDEO_DURATION) {
      return {
        valid: false,
        error: `Video duration exceeds maximum allowed duration of ${MAX_VIDEO_DURATION} seconds`,
      };
    }

    const effectiveDuration =
      durationSeconds > 0 ? durationSeconds : MAX_VIDEO_DURATION;
    const metadataWithDuration = { ...metadata, duration: effectiveDuration };

    const warnings: string[] = [];

    if (metadata.width < MIN_RESOLUTION || metadata.height < MIN_RESOLUTION) {
      warnings.push('Video resolution is low. For best quality, use videos with at least 720p resolution.');
    }

    if (durationSeconds > 0 && durationSeconds < MIN_DURATION) {
      warnings.push('Video is very short. Consider using longer clips for better results.');
    }

    if (!useServerDuration && durationSeconds <= 0) {
      warnings.push('Could not detect duration from file. Ensure your clip is under 10 minutes.');
    }

    return {
      valid: true,
      warnings: warnings.length > 0 ? warnings : undefined,
      metadata: metadataWithDuration,
    };
  } catch {
    return {
      valid: false,
      error: 'Failed to read video file. The file may be corrupted or in an unsupported format.',
    };
  }
};

export const validateAudioFile = async (file: File): Promise<FileValidationResult> => {
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File size exceeds maximum allowed size of ${MAX_FILE_SIZE / (1024 * 1024)}MB`,
    };
  }

  if (!ALLOWED_AUDIO_FORMATS.includes(file.type)) {
    return {
      valid: false,
      error: `Unsupported audio format. Allowed formats: ${ALLOWED_AUDIO_FORMATS.join(', ')}`,
    };
  }

  try {
    const metadata = await getAudioMetadata(file);

    return {
      valid: true,
      metadata: {
        duration: metadata.duration,
        width: 0,
        height: 0,
        size: file.size,
        format: file.type,
      },
    };
  } catch {
    return {
      valid: false,
      error: 'Failed to read audio file. The file may be corrupted or in an unsupported format.',
    };
  }
};

interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  size: number;
  format: string;
}

const getVideoMetadata = (file: File): Promise<VideoMetadata> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';

    video.onloadedmetadata = () => {
      URL.revokeObjectURL(video.src);
      resolve({
        duration: video.duration,
        width: video.videoWidth,
        height: video.videoHeight,
        size: file.size,
        format: file.type,
      });
    };

    video.onerror = () => {
      URL.revokeObjectURL(video.src);
      reject(new Error('Failed to load video metadata'));
    };

    video.src = URL.createObjectURL(file);
  });
};

const getAudioMetadata = (file: File): Promise<{ duration: number }> => {
  return new Promise((resolve, reject) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';

    audio.onloadedmetadata = () => {
      URL.revokeObjectURL(audio.src);
      resolve({ duration: audio.duration });
    };

    audio.onerror = () => {
      URL.revokeObjectURL(audio.src);
      reject(new Error('Failed to load audio metadata'));
    };

    audio.src = URL.createObjectURL(file);
  });
};

const SUPPORTED_PLATFORMS = ['tiktok.com', 'instagram.com', 'youtube.com', 'youtu.be'];

export const validateVideoURL = (url: string): { valid: boolean; error?: string } => {
  if (!url || url.trim() === '') {
    return { valid: false, error: 'URL cannot be empty' };
  }

  try {
    const urlObj = new URL(url);

    if (!['http:', 'https:'].includes(urlObj.protocol)) {
      return { valid: false, error: 'Only HTTP and HTTPS URLs are allowed' };
    }

    const hostname = urlObj.hostname.toLowerCase();
    const isSupported = SUPPORTED_PLATFORMS.some((platform) => hostname.includes(platform));

    if (!isSupported) {
      return {
        valid: false,
        error: 'URL must be from TikTok, Instagram, or YouTube',
      };
    }

    return { valid: true };
  } catch {
    return { valid: false, error: 'Invalid URL format' };
  }
};
