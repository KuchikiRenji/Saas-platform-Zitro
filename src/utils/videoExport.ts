import { DESIGN_TOKENS } from '../constants/designTokens';

export interface ExportConfig {
  width: number;
  height: number;
  fps: number;
  videoBitrate: number;
  audioBitrate: number;
  format: 'webm';
}
export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'encoding' | 'complete';
  progress: number;
  currentFrame: number;
  totalFrames: number;
}
export const EXPORT_PRESETS: Record<string, ExportConfig> = {
  tiktok: { width: 1080, height: 1920, fps: 30, videoBitrate: 8000000, audioBitrate: 128000, format: 'webm' },
  youtube: { width: 1920, height: 1080, fps: 30, videoBitrate: 10000000, audioBitrate: 192000, format: 'webm' },
  instagram: { width: 1080, height: 1080, fps: 30, videoBitrate: 8000000, audioBitrate: 128000, format: 'webm' },
};
export const DEFAULT_EXPORT_CONFIG: ExportConfig = EXPORT_PRESETS.tiktok;
export const WEBM_MIME_TYPE = 'video/webm;codecs=vp9';
export const downloadBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const downloadFileFromUrl = (url: string, filename: string): void => {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
export const generateFilename = (prefix: string, format: string): string => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `${prefix}_${timestamp}.${format}`;
};
export const estimateFileSize = (durationSeconds: number, videoBitrate: number, audioBitrate: number): number => {
  const totalBitrate = videoBitrate + audioBitrate;
  return (totalBitrate * durationSeconds) / 8 / 1024 / 1024;
};
export const isWebMSupported = (): boolean => {
  return MediaRecorder.isTypeSupported(WEBM_MIME_TYPE);
};
export const createMediaRecorder = (
  stream: MediaStream,
  config: ExportConfig,
  onDataAvailable: (chunk: Blob) => void,
  onStop: () => void,
  onError: (error: Error) => void
): MediaRecorder => {
  if (!isWebMSupported()) {
    throw new Error('WebM format not supported in this browser');
  }
  const recorder = new MediaRecorder(stream, {
    mimeType: WEBM_MIME_TYPE,
    videoBitsPerSecond: config.videoBitrate,
    audioBitsPerSecond: config.audioBitrate,
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) {
      onDataAvailable(e.data);
    }
  };
  recorder.onstop = onStop;
  recorder.onerror = () => onError(new Error('MediaRecorder error'));
  return recorder;
};
export const drawVideoToCanvas = (
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvasWidth: number,
  canvasHeight: number
): void => {
  ctx.fillStyle = DESIGN_TOKENS.colors.canvas;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  if (video.readyState < 2) return;
  const videoAspect = video.videoWidth / video.videoHeight;
  const canvasAspect = canvasWidth / canvasHeight;
  let drawWidth = canvasWidth;
  let drawHeight = canvasHeight;
  let drawX = 0;
  let drawY = 0;
  if (videoAspect > canvasAspect) {
    drawHeight = canvasWidth / videoAspect;
    drawY = (canvasHeight - drawHeight) / 2;
  } else {
    drawWidth = canvasHeight * videoAspect;
    drawX = (canvasWidth - drawWidth) / 2;
  }
  ctx.drawImage(video, drawX, drawY, drawWidth, drawHeight);
};
export const drawSubtitleToCanvas = (
  ctx: CanvasRenderingContext2D,
  text: string,
  options: {
    x: number;
    y: number;
    font: string;
    fontSize: number;
    color: string;
    strokeColor: string;
    strokeWidth: number;
  }
): void => {
  ctx.font = `bold ${options.fontSize}px ${options.font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = options.color;
  if (options.strokeWidth > 0) {
    ctx.strokeStyle = options.strokeColor;
    ctx.lineWidth = options.strokeWidth;
    ctx.strokeText(text, options.x, options.y);
  }
  ctx.fillText(text, options.x, options.y);
};
export const createVideoBlob = async (
  canvas: HTMLCanvasElement,
  audioContext: AudioContext | null,
  durationMs: number,
  config: ExportConfig,
  onProgress: (progress: ExportProgress) => void,
  renderFrame: (currentTimeSeconds: number) => void
): Promise<Blob> => {
  if (!isWebMSupported()) {
    throw new Error('WebM format not supported in this browser');
  }
  const stream = canvas.captureStream(config.fps);
  if (audioContext) {
    const destination = audioContext.createMediaStreamDestination();
    const audioTracks = destination.stream.getAudioTracks();
    if (audioTracks.length > 0) {
      stream.addTrack(audioTracks[0]);
    }
  }
  const mediaRecorder = new MediaRecorder(stream, {
    mimeType: WEBM_MIME_TYPE,
    videoBitsPerSecond: config.videoBitrate,
    audioBitsPerSecond: config.audioBitrate,
  });
  const chunks: Blob[] = [];
  const totalFrames = Math.ceil((durationMs / 1000) * config.fps);
  return new Promise((resolve, reject) => {
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunks.push(e.data);
      }
    };
    mediaRecorder.onstop = () => {
      onProgress({ phase: 'encoding', progress: 90, currentFrame: totalFrames, totalFrames });
      const blob = new Blob(chunks, { type: WEBM_MIME_TYPE });
      onProgress({ phase: 'complete', progress: 100, currentFrame: totalFrames, totalFrames });
      resolve(blob);
    };
    mediaRecorder.onerror = () => {
      reject(new Error('MediaRecorder error during recording'));
    };
    onProgress({ phase: 'rendering', progress: 0, currentFrame: 0, totalFrames });
    mediaRecorder.start(100);
    const startTime = performance.now();
    let animationFrameId: number;
    const animate = () => {
      const elapsed = performance.now() - startTime;
      const currentTimeSeconds = elapsed / 1000;
      if (elapsed >= durationMs) {
        mediaRecorder.stop();
        cancelAnimationFrame(animationFrameId);
        return;
      }
      renderFrame(currentTimeSeconds);
      const progress = Math.min((elapsed / durationMs) * 80, 80);
      const currentFrame = Math.floor((elapsed / durationMs) * totalFrames);
      onProgress({ phase: 'rendering', progress, currentFrame, totalFrames });
      animationFrameId = requestAnimationFrame(animate);
    };
    animationFrameId = requestAnimationFrame(animate);
  });
};
export const getExportPreset = (preset: string): ExportConfig => {
  return EXPORT_PRESETS[preset.toLowerCase()] || EXPORT_PRESETS.tiktok;
};