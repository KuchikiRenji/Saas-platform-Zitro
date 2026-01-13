type FFmpegProgressCallback = (progress: number) => void;
type FFmpegLogCallback = (message: string) => void;

type FFmpegApi = {
  on(event: 'progress', callback: (data: { progress?: number }) => void): void;
  on(event: 'log', callback: (data: { message?: string }) => void): void;
  load: (options: { coreURL: string; wasmURL: string }) => Promise<void>;
  writeFile: (name: string, data: Uint8Array) => Promise<void>;
  exec: (args: string[]) => Promise<void>;
  readFile: (name: string) => Promise<Uint8Array>;
  deleteFile: (name: string) => Promise<void>;
};

type ToBlobUrlFn = (url: string, mimeType: string) => Promise<string>;
type FetchFileFn = (input: Blob | string) => Promise<Uint8Array>;
type FFmpegCtor = new () => FFmpegApi;

const FFMPEG_FFMPEG_ESM_URL = 'https://esm.sh/@ffmpeg/ffmpeg@0.12.15';
const FFMPEG_UTIL_ESM_URL = 'https://esm.sh/@ffmpeg/util@0.12.2';

const dynamicImport = async <T = unknown>(url: string): Promise<T> => {
  const importer = new Function('u', 'return import(u)') as (u: string) => Promise<T>;
  return importer(url);
};

let FFmpegClass: FFmpegCtor | null = null;
let toBlobURL: ToBlobUrlFn | null = null;
let fetchFile: FetchFileFn | null = null;

const loadFFmpegModules = async () => {
  if (FFmpegClass && toBlobURL && fetchFile) return;
  const ffmpegModule = await dynamicImport<{ FFmpeg: FFmpegCtor }>(FFMPEG_FFMPEG_ESM_URL);
  const utilModule = await dynamicImport<{ toBlobURL: ToBlobUrlFn; fetchFile: FetchFileFn }>(FFMPEG_UTIL_ESM_URL);
  FFmpegClass = ffmpegModule.FFmpeg;
  toBlobURL = utilModule.toBlobURL;
  fetchFile = utilModule.fetchFile;
};

export type ExportFormat = 'mp4' | 'webm' | 'gif';
export type ExportQuality = '720p' | '1080p' | '4k';

export interface ExportOptions {
  format: ExportFormat;
  quality: ExportQuality;
  fps: number;
  videoBitrate?: number;
  audioBitrate?: number;
  includeAudio: boolean;
  startTime?: number;
  endTime?: number;
}

export interface FFmpegEngineState {
  isLoaded: boolean;
  isLoading: boolean;
  isProcessing: boolean;
  progress: number;
  error: string | null;
}


interface QualityConfig {
  width: number;
  height: number;
  videoBitrate: number;
}

interface FormatConfig {
  mimeType: string;
  extension: string;
  codec: string;
}

const QUALITY_SETTINGS: Record<ExportQuality, QualityConfig> = {
  '720p': { width: 720, height: 1280, videoBitrate: 5000000 },
  '1080p': { width: 1080, height: 1920, videoBitrate: 10000000 },
  '4k': { width: 2160, height: 3840, videoBitrate: 35000000 },
};

const FORMAT_SETTINGS: Record<ExportFormat, FormatConfig> = {
  mp4: { mimeType: 'video/mp4', extension: 'mp4', codec: 'libx264' },
  webm: { mimeType: 'video/webm', extension: 'webm', codec: 'libvpx-vp9' },
  gif: { mimeType: 'image/gif', extension: 'gif', codec: 'gif' },
};

const FFMPEG_CDN_BASE_URL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
const DEFAULT_AUDIO_BITRATE = 128000;
const GIF_MAX_FPS = 15;
const THUMBNAIL_WIDTH = 320;
const PROGRESS_POLL_INTERVAL_MS = 100;

class FFmpegEngine {
  private ffmpeg: FFmpegApi | null = null;
  private state: FFmpegEngineState = {
    isLoaded: false,
    isLoading: false,
    isProcessing: false,
    progress: 0,
    error: null,
  };
  private stateListeners: Set<(state: FFmpegEngineState) => void> = new Set();
  private logCallback: FFmpegLogCallback | null = null;

  private getInstance(): FFmpegApi {
    if (!this.ffmpeg) {
      throw new Error('FFmpeg not initialized');
    }
    return this.ffmpeg;
  }

  async load(): Promise<boolean> {
    if (this.state.isLoaded) return true;
    if (this.state.isLoading) return false;

    this.updateState({ isLoading: true, error: null });

    try {
      await loadFFmpegModules();
      if (!FFmpegClass || !toBlobURL) {
        this.updateState({ isLoading: false, error: 'FFmpeg modules failed to load' });
        return false;
      }

      this.ffmpeg = new FFmpegClass();

      this.ffmpeg.on('progress', ({ progress }) => {
        if (progress !== undefined) {
          this.updateState({ progress: Math.round(progress * 100) });
        }
      });

      this.ffmpeg.on('log', ({ message }) => {
        if (message && this.logCallback) {
          this.logCallback(message);
        }
      });

      await this.ffmpeg.load({
        coreURL: await toBlobURL(`${FFMPEG_CDN_BASE_URL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${FFMPEG_CDN_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm'),
      });

      this.updateState({ isLoaded: true, isLoading: false });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to load FFmpeg';
      this.updateState({ isLoading: false, error: errorMessage });
      return false;
    }
  }

  async exportVideo(
    inputBlob: Blob,
    options: ExportOptions,
    onProgress?: FFmpegProgressCallback
  ): Promise<Blob | null> {
    await this.ensureLoaded();

    this.updateState({ isProcessing: true, progress: 0, error: null });

    try {
      const instance = this.getInstance();

      const inputFileName = inputBlob.type.includes('webm') ? 'input.webm' : 'input.mp4';
      const outputFileName = `output.${FORMAT_SETTINGS[options.format].extension}`;

      if (!fetchFile) throw new Error('FFmpeg modules not loaded');
      const inputData = await fetchFile(inputBlob);
      await instance.writeFile(inputFileName, inputData);

      const qualitySettings = QUALITY_SETTINGS[options.quality];
      const formatSettings = FORMAT_SETTINGS[options.format];

      const ffmpegArgs = this.buildFFmpegArgs(
        inputFileName,
        outputFileName,
        options,
        qualitySettings,
        formatSettings
      );

      if (onProgress) {
        const progressInterval = setInterval(() => {
          onProgress(this.state.progress);
        }, PROGRESS_POLL_INTERVAL_MS);

        try {
          await instance.exec(ffmpegArgs);
        } finally {
          clearInterval(progressInterval);
        }
      } else {
        await instance.exec(ffmpegArgs);
      }

      const outputData = await instance.readFile(outputFileName);
      const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: formatSettings.mimeType });

      await this.cleanupFiles(instance, [inputFileName, outputFileName]);

      this.updateState({ isProcessing: false, progress: 100 });
      return outputBlob;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Export failed';
      this.updateState({ isProcessing: false, error: errorMessage });
      return null;
    }
  }

  private buildFFmpegArgs(
    inputFileName: string,
    outputFileName: string,
    options: ExportOptions,
    qualitySettings: QualityConfig,
    formatSettings: FormatConfig
  ): string[] {
    const args: string[] = ['-i', inputFileName];

    if (options.startTime !== undefined) {
      args.push('-ss', options.startTime.toString());
    }

    if (options.endTime !== undefined) {
      args.push('-to', options.endTime.toString());
    }

    if (options.format === 'gif') {
      const gifFps = Math.min(options.fps, GIF_MAX_FPS);
      args.push(
        '-vf',
        `fps=${gifFps},scale=${qualitySettings.width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`
      );
    } else {
      args.push('-vf', `scale=${qualitySettings.width}:${qualitySettings.height}`);
      args.push('-r', options.fps.toString());
      args.push('-c:v', formatSettings.codec);
      args.push('-b:v', (options.videoBitrate || qualitySettings.videoBitrate).toString());

      if (options.format === 'mp4') {
        args.push('-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart');
      } else if (options.format === 'webm') {
        args.push('-crf', '30', '-b:v', '0');
      }
    }

    if (options.includeAudio && options.format !== 'gif') {
      args.push('-c:a', options.format === 'webm' ? 'libopus' : 'aac');
      args.push('-b:a', (options.audioBitrate || DEFAULT_AUDIO_BITRATE).toString());
    } else {
      args.push('-an');
    }

    args.push('-y', outputFileName);

    return args;
  }

  async extractAudio(inputBlob: Blob): Promise<Blob | null> {
    await this.ensureLoaded();

    this.updateState({ isProcessing: true, progress: 0, error: null });

    try {
      const instance = this.getInstance();

      const inputFileName = 'input.mp4';
      const outputFileName = 'output.mp3';

      if (!fetchFile) throw new Error('FFmpeg modules not loaded');
      const inputData = await fetchFile(inputBlob);
      await instance.writeFile(inputFileName, inputData);

      await instance.exec([
        '-i', inputFileName,
        '-vn',
        '-acodec', 'libmp3lame',
        '-b:a', '192k',
        '-y', outputFileName,
      ]);

      const outputData = await instance.readFile(outputFileName);
      const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: 'audio/mpeg' });

      await this.cleanupFiles(instance, [inputFileName, outputFileName]);

      this.updateState({ isProcessing: false, progress: 100 });
      return outputBlob;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Audio extraction failed';
      this.updateState({ isProcessing: false, error: errorMessage });
      return null;
    }
  }

  async convertToMp3(inputBlob: Blob, inputExtension: string): Promise<Blob | null> {
    await this.ensureLoaded();

    this.updateState({ isProcessing: true, progress: 0, error: null });

    try {
      const instance = this.getInstance();

      const normalizedExtension = inputExtension.replace('.', '').trim() || 'bin';
      const inputFileName = `input.${normalizedExtension}`;
      const outputFileName = 'output.mp3';

      if (!fetchFile) throw new Error('FFmpeg modules not loaded');
      const inputData = await fetchFile(inputBlob);
      await instance.writeFile(inputFileName, inputData);

      await instance.exec([
        '-i',
        inputFileName,
        '-vn',
        '-acodec',
        'libmp3lame',
        '-b:a',
        '192k',
        '-y',
        outputFileName,
      ]);

      const outputData = await instance.readFile(outputFileName);
      const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: 'audio/mpeg' });

      await this.cleanupFiles(instance, [inputFileName, outputFileName]);

      this.updateState({ isProcessing: false, progress: 100 });
      return outputBlob;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'MP3 conversion failed';
      this.updateState({ isProcessing: false, error: errorMessage });
      return null;
    }
  }

  async normalizeAudio(
    inputBlob: Blob,
    inputExtension: string,
    targetIntegratedLufs: number
  ): Promise<Blob | null> {
    await this.ensureLoaded();

    this.updateState({ isProcessing: true, progress: 0, error: null });

    try {
      const instance = this.getInstance();

      const normalizedExtension = inputExtension.replace('.', '').trim() || 'bin';
      const inputFileName = `input.${normalizedExtension}`;
      const outputFileName = 'output.mp3';

      if (!fetchFile) throw new Error('FFmpeg modules not loaded');
      const inputData = await fetchFile(inputBlob);
      await instance.writeFile(inputFileName, inputData);

      const i = Math.max(-30, Math.min(-8, Math.round(targetIntegratedLufs)));
      const filter = `loudnorm=I=${i}:TP=-1.5:LRA=11`;

      await instance.exec([
        '-i',
        inputFileName,
        '-vn',
        '-af',
        filter,
        '-acodec',
        'libmp3lame',
        '-b:a',
        '192k',
        '-y',
        outputFileName,
      ]);

      const outputData = await instance.readFile(outputFileName);
      const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: 'audio/mpeg' });

      await this.cleanupFiles(instance, [inputFileName, outputFileName]);

      this.updateState({ isProcessing: false, progress: 100 });
      return outputBlob;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Audio balancing failed';
      this.updateState({ isProcessing: false, error: errorMessage });
      return null;
    }
  }

  async enhanceSpeech(
    inputBlob: Blob,
    inputExtension: string,
    strength: number
  ): Promise<Blob | null> {
    await this.ensureLoaded();

    this.updateState({ isProcessing: true, progress: 0, error: null });

    try {
      const instance = this.getInstance();

      const normalizedExtension = inputExtension.replace('.', '').trim() || 'bin';
      const inputFileName = `input.${normalizedExtension}`;
      const outputFileName = 'output.mp3';

      if (!fetchFile) throw new Error('FFmpeg modules not loaded');
      const inputData = await fetchFile(inputBlob);
      await instance.writeFile(inputFileName, inputData);

      const clamped = Math.max(0, Math.min(100, Math.round(strength)));
      const noiseFloor = -20 - Math.round((clamped / 100) * 18);
      const filter = `highpass=f=80,lowpass=f=12000,afftdn=nf=${noiseFloor},dynaudnorm=f=150:g=15`;

      await instance.exec([
        '-i',
        inputFileName,
        '-vn',
        '-af',
        filter,
        '-acodec',
        'libmp3lame',
        '-b:a',
        '192k',
        '-y',
        outputFileName,
      ]);

      const outputData = await instance.readFile(outputFileName);
      const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: 'audio/mpeg' });

      await this.cleanupFiles(instance, [inputFileName, outputFileName]);

      this.updateState({ isProcessing: false, progress: 100 });
      return outputBlob;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Speech enhancement failed';
      this.updateState({ isProcessing: false, error: errorMessage });
      return null;
    }
  }

  async generateThumbnail(inputBlob: Blob, timestamp: number = 0): Promise<Blob | null> {
    await this.ensureLoaded();

    try {
      const instance = this.getInstance();

      const inputFileName = 'input.mp4';
      const outputFileName = 'thumbnail.jpg';

      if (!fetchFile) throw new Error('FFmpeg modules not loaded');
      const inputData = await fetchFile(inputBlob);
      await instance.writeFile(inputFileName, inputData);

      await instance.exec([
        '-i', inputFileName,
        '-ss', timestamp.toString(),
        '-vframes', '1',
        '-vf', `scale=${THUMBNAIL_WIDTH}:-1`,
        '-q:v', '2',
        '-y', outputFileName,
      ]);

      const outputData = await instance.readFile(outputFileName);
      const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: 'image/jpeg' });

      await this.cleanupFiles(instance, [inputFileName, outputFileName]);

      return outputBlob;
    } catch {
      return null;
    }
  }

  async trimVideo(inputBlob: Blob, startTime: number, endTime: number): Promise<Blob | null> {
    return this.exportVideo(inputBlob, {
      format: 'mp4',
      quality: '1080p',
      fps: 30,
      includeAudio: true,
      startTime,
      endTime,
    });
  }

  async changeSpeed(inputBlob: Blob, speed: number): Promise<Blob | null> {
    await this.ensureLoaded();

    this.updateState({ isProcessing: true, progress: 0, error: null });

    try {
      const instance = this.getInstance();

      const inputFileName = 'input.mp4';
      const outputFileName = 'output.mp4';

      if (!fetchFile) throw new Error('FFmpeg modules not loaded');
      const inputData = await fetchFile(inputBlob);
      await instance.writeFile(inputFileName, inputData);

      const videoFilter = `setpts=${1 / speed}*PTS`;
      const audioFilter = `atempo=${speed}`;

      await instance.exec([
        '-i', inputFileName,
        '-filter:v', videoFilter,
        '-filter:a', audioFilter,
        '-c:v', 'libx264',
        '-c:a', 'aac',
        '-y', outputFileName,
      ]);

      const outputData = await instance.readFile(outputFileName);
      const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: 'video/mp4' });

      await this.cleanupFiles(instance, [inputFileName, outputFileName]);

      this.updateState({ isProcessing: false, progress: 100 });
      return outputBlob;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Speed change failed';
      this.updateState({ isProcessing: false, error: errorMessage });
      return null;
    }
  }

  getState(): FFmpegEngineState {
    return { ...this.state };
  }

  subscribe(listener: (state: FFmpegEngineState) => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  setLogCallback(callback: FFmpegLogCallback | null): void {
    this.logCallback = callback;
  }

  isSupported(): boolean {
    return typeof SharedArrayBuffer !== 'undefined' && typeof WebAssembly !== 'undefined';
  }

  async getVideoInfo(inputBlob: Blob): Promise<{
    duration: number;
    width: number;
    height: number;
    fps: number;
  } | null> {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.src = URL.createObjectURL(inputBlob);

      video.onloadedmetadata = () => {
        resolve({
          duration: video.duration,
          width: video.videoWidth,
          height: video.videoHeight,
          fps: 30,
        });
        URL.revokeObjectURL(video.src);
      };

      video.onerror = () => {
        resolve(null);
        URL.revokeObjectURL(video.src);
      };
    });
  }

  async exportSplitScreen(
    mainVideoBlob: Blob,
    backgroundVideoBlob: Blob,
    options: {
      splitVariant: 'vertical' | 'classic';
      splitRatio: number;
      subtitles?: {
        enabled: boolean;
        scriptText: string;
        template: {
          fontFamily: string;
          color: string;
          strokeColor: string;
          strokeWidth: number;
          bgColor: string;
          style: 'normal' | 'italic';
          weight: 'normal' | 'bold' | 'black';
          transform: 'none' | 'uppercase';
        };
        position: 'top' | 'center' | 'bottom' | 'custom';
        customPosition?: { x: number; y: number };
        size: number;
      };
      mainVolume: number;
      backgroundVolume: number;
      durationSeconds: number;
      fps: number;
    },
    onProgress?: FFmpegProgressCallback
  ): Promise<Blob | null> {
    await this.ensureLoaded();
    this.updateState({ isProcessing: true, progress: 0, error: null });

    try {
      const instance = this.getInstance();
      const outputWidth = 1080;
      const outputHeight = 1920;
      const ratio = Math.max(0.1, Math.min(0.9, options.splitRatio));

      // Write input files
      if (!fetchFile) throw new Error('FFmpeg modules not loaded');
      const mainData = await fetchFile(mainVideoBlob);
      const bgData = await fetchFile(backgroundVideoBlob);
      
      await instance.writeFile('main.mp4', mainData);
      await instance.writeFile('bg.mp4', bgData);

      // Helper function to resolve colors
      const resolveColor = (color: string): string => {
        if (color === 'transparent') return '#00000000';
        if (color.startsWith('var(--color-text-primary)')) return '#FFFFFF';
        if (color.startsWith('var(--color-brand-primary)')) return '#3B82F6';
        if (color.startsWith('var(--color-brand-accent)')) return '#F97316';
        if (color.startsWith('var(--color-brand-secondary)')) return '#8B5CF6';
        if (color.includes('color-mix')) {
          // Parse color-mix and return a semi-transparent dark color
          return '#000000B3'; // rgba(0,0,0,0.7) in hex
        }
        return color;
      };

      // Build filter_complex for split screen
      let videoFilter = '';
      
      if (options.splitVariant === 'vertical') {
        // Vertical split: main on left, bg on right
        const splitX = Math.round(outputWidth * ratio);
        videoFilter = `[0:v]scale=${splitX}:${outputHeight}:force_original_aspect_ratio=increase,crop=${splitX}:${outputHeight}[main_scaled];[1:v]scale=${outputWidth - splitX}:${outputHeight}:force_original_aspect_ratio=increase,crop=${outputWidth - splitX}:${outputHeight}[bg_scaled];[main_scaled][bg_scaled]hstack=inputs=2[v]`;
      } else {
        // Horizontal split: main on top, bg on bottom
        const splitY = Math.round(outputHeight * ratio);
        videoFilter = `[0:v]scale=${outputWidth}:${splitY}:force_original_aspect_ratio=increase,crop=${outputWidth}:${splitY}[main_scaled];[1:v]scale=${outputWidth}:${outputHeight - splitY}:force_original_aspect_ratio=increase,crop=${outputWidth}:${outputHeight - splitY}[bg_scaled];[main_scaled][bg_scaled]vstack=inputs=2[v]`;
      }

      // Generate SRT file for subtitles if enabled
      let srtFileName = '';
      if (options.subtitles?.enabled && options.subtitles.template && options.subtitles.scriptText.trim()) {
        const subtitle = options.subtitles;
        const scriptText = subtitle.scriptText.trim();
        const words = scriptText.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
        const TARGET_WORDS_PER_SECOND = 1.2;
        const maxWords = 6;
        
        // Generate SRT content with time-based subtitle segments
        let srtContent = '';
        let subtitleIndex = 1;
        const totalDuration = options.durationSeconds;
        
        for (let time = 0; time < totalDuration; time += 0.5) {
          const wordIndex = Math.floor(time * TARGET_WORDS_PER_SECOND);
          if (wordIndex < words.length) {
            const start = wordIndex;
            const end = Math.min(words.length, start + maxWords);
            const subtitleWords = words.slice(start, end);
            
            if (subtitleWords.length > 0) {
              const startTime = this.formatSRTTime(time);
              const endTime = this.formatSRTTime(Math.min(time + 0.5, totalDuration));
              let text = subtitleWords.join(' ');
              
              // Apply transform
              if (subtitle.template.transform === 'uppercase') {
                text = text.toUpperCase();
              }
              
              srtContent += `${subtitleIndex}\n${startTime} --> ${endTime}\n${text}\n\n`;
              subtitleIndex++;
            }
          }
        }
        
        if (srtContent) {
          srtFileName = 'subtitles.srt';
          const srtData = new TextEncoder().encode(srtContent);
          await instance.writeFile(srtFileName, srtData);
          
          // Calculate subtitle position for SRT alignment
          let alignment = '2'; // bottom center by default
          if (subtitle.position === 'top') {
            alignment = '8'; // top center
          } else if (subtitle.position === 'center') {
            alignment = '5'; // middle center
          }
          
          // Add subtitles filter using subtitles filter (better than drawtext for timing)
          const fontSize = Math.max(36, Math.round(subtitle.size * 2));
          const textColor = subtitle.template.color === 'gradient' || subtitle.template.color === 'split' 
            ? 'FFFFFF' 
            : this.colorToSRTColor(resolveColor(subtitle.template.color));
          const strokeColor = this.colorToSRTColor(resolveColor(subtitle.template.strokeColor));
          const strokeWidth = subtitle.template.strokeWidth * 2;
          
          videoFilter += `;[v]subtitles=${srtFileName}:force_style='FontSize=${fontSize},PrimaryColour=&H${textColor},OutlineColour=&H${strokeColor},Outline=${strokeWidth},Alignment=${alignment}'[vout]`;
        } else {
          videoFilter += `[vout]`;
        }
      } else {
        videoFilter += `[vout]`;
      }

      // Build audio filter
      let audioFilter = '';
      if (options.backgroundVolume > 0) {
        audioFilter = `[0:a]volume=${options.mainVolume}[a0];[1:a]volume=${options.backgroundVolume}[a1];[a0][a1]amix=inputs=2:duration=longest[aout]`;
      } else {
        audioFilter = `[0:a]volume=${options.mainVolume}[aout]`;
      }

      // Combine filters
      const filterComplex = `${videoFilter};${audioFilter}`;

      // Build FFmpeg command
      const args: string[] = [
        '-i', 'main.mp4',
        '-i', 'bg.mp4',
        '-filter_complex', filterComplex,
        '-map', '[vout]',
        '-map', '[aout]',
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '23',
        '-pix_fmt', 'yuv420p',
        '-s', `${outputWidth}x${outputHeight}`,
        '-r', options.fps.toString(),
        '-t', options.durationSeconds.toString(),
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        '-y', 'output.mp4'
      ];

      // Set up progress tracking
      if (onProgress) {
        instance.on('progress', (data: { progress?: number }) => {
          if (data.progress !== undefined) {
            onProgress(data.progress);
          }
        });
      }

      await instance.exec(args);

      const outputData = await instance.readFile('output.mp4');
      const outputBlob = new Blob([outputData.buffer as ArrayBuffer], { type: 'video/mp4' });

      // Cleanup
      const filesToClean = ['main.mp4', 'bg.mp4', 'output.mp4'];
      if (srtFileName) filesToClean.push(srtFileName);
      await this.cleanupFiles(instance, filesToClean);

      this.updateState({ isProcessing: false, progress: 100 });
      return outputBlob;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Split screen export failed';
      this.updateState({ isProcessing: false, error: errorMessage });
      return null;
    }
  }

  private formatSRTTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const milliseconds = Math.floor((seconds % 1) * 1000);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${milliseconds.toString().padStart(3, '0')}`;
  }

  private colorToSRTColor(color: string): string {
    // Convert hex color to SRT format (BGR, not RGB)
    if (color.startsWith('#')) {
      const hex = color.replace('#', '');
      if (hex.length === 6) {
        const r = hex.substring(0, 2);
        const g = hex.substring(2, 4);
        const b = hex.substring(4, 6);
        // SRT uses BGR format
        return `${b}${g}${r}`;
      }
    }
    // Default to white
    return 'FFFFFF';
  }

  private updateState(updates: Partial<FFmpegEngineState>): void {
    this.state = { ...this.state, ...updates };
    this.stateListeners.forEach((listener) => listener(this.state));
  }

  private async ensureLoaded(): Promise<void> {
    if (!this.state.isLoaded || !this.ffmpeg) {
      const loaded = await this.load();
      if (!loaded) {
        throw new Error('FFmpeg not loaded');
      }
    }
  }

  private async cleanupFiles(instance: FFmpegApi, fileNames: string[]): Promise<void> {
    await Promise.all(fileNames.map((name) => instance.deleteFile(name)));
  }
}

export const ffmpegEngine = new FFmpegEngine();

export const useFFmpegEngine = () => ffmpegEngine;
