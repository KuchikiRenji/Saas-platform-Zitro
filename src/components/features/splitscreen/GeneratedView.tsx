import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { Check, Download, Play, Pause, Volume2, VolumeX, Maximize2, RefreshCw, Loader2, AlertCircle } from 'lucide-react';
import { SubtitleDisplay } from './SubtitlePreview';
import type { SplitVariant, SubtitleCustomPosition, SubtitleTemplate, SubtitlePosition } from './types';
import { useTranslation } from '../../../hooks/useTranslation';
import { downloadBlob } from '../../../utils/videoExport';
import { ffmpegEngine } from '../../../lib/ffmpegEngine';
import { recordCanvasVideoWithVideos, transcodeWebmToMp4 } from '../media-tools/shared/recordCanvasVideo';
interface GeneratedViewProps {
  subtitlesEnabled: boolean;
  mainVideoUrl: string | null;
  backgroundVideoSrc: string | undefined;
  backgroundPoster?: string;
  template: SubtitleTemplate;
  subtitlePosition: SubtitlePosition;
  subtitleCustomPosition: SubtitleCustomPosition;
  subtitleSize: number;
  splitRatio: number;
  splitVariant: SplitVariant;
  scriptText: string;
  mainVolume: number;
  backgroundVolume: number;
  onCreateNew: () => void;
}
export const GeneratedView = ({
  subtitlesEnabled,
  mainVideoUrl,
  backgroundVideoSrc,
  backgroundPoster,
  template,
  subtitlePosition,
  subtitleCustomPosition,
  subtitleSize,
  splitRatio,
  splitVariant,
  scriptText,
  mainVolume,
  backgroundVolume,
  onCreateNew,
}: GeneratedViewProps) => {
  const { t } = useTranslation();
  const mainVideoRef = useRef<HTMLVideoElement>(null);
  const bgVideoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'recording' | 'encoding'>('idle');
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [ffmpegProgress, setFfmpegProgress] = useState(ffmpegEngine.getState().progress);

  useEffect(() => ffmpegEngine.subscribe((s) => setFfmpegProgress(s.progress)), []);

  const exportPercent = useMemo(() => {
    if (exportStatus === 'encoding') return Math.max(0, Math.min(100, Math.round(ffmpegProgress)));
    return Math.max(0, Math.min(100, Math.round(exportProgress)));
  }, [exportProgress, exportStatus, ffmpegProgress]);
  useEffect(() => {
    const mainVideo = mainVideoRef.current;
    const bgVideo = bgVideoRef.current;
    if (isPlaying) {
      mainVideo?.play();
      bgVideo?.play();
    } else {
      mainVideo?.pause();
      bgVideo?.pause();
    }
  }, [isPlaying]);
  useEffect(() => {
    if (mainVideoRef.current) {
      mainVideoRef.current.muted = isMuted;
      mainVideoRef.current.volume = mainVolume;
    }
    if (bgVideoRef.current) {
      bgVideoRef.current.muted = isMuted;
      bgVideoRef.current.volume = backgroundVolume;
    }
  }, [isMuted, mainVolume, backgroundVolume]);
  const handleTimeUpdate = useCallback(() => {
    if (mainVideoRef.current) {
      const time = mainVideoRef.current.currentTime;
      setCurrentTime(time);
      if (bgVideoRef.current && Math.abs(bgVideoRef.current.currentTime - time) > 0.5) {
        bgVideoRef.current.currentTime = time;
      }
    }
  }, []);
  const handleLoadedMetadata = useCallback(() => {
    if (mainVideoRef.current) {
      setDuration(mainVideoRef.current.duration);
    }
  }, []);
  const handleSeek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (mainVideoRef.current && duration > 0) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const percentage = x / rect.width;
      const newTime = percentage * duration;
      mainVideoRef.current.currentTime = newTime;
      if (bgVideoRef.current) {
        bgVideoRef.current.currentTime = newTime;
      }
      setCurrentTime(newTime);
    }
  }, [duration]);
  const handleDownload = async () => {
    setIsDownloading(true);
    const link = document.createElement('a');
    link.href = mainVideoUrl || '';
    link.download = 'split-screen-video.mp4';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setIsDownloading(false);
  };

  const handleExport = useCallback(async () => {
    if (exportStatus !== 'idle') return;
    if (!mainVideoUrl || !backgroundVideoSrc) {
      setExportError(t('splitscreen.exportMissingMedia'));
      return;
    }

    setExportError(null);
    setExportProgress(0);
    setExportStatus('recording');

    const width = 1080;
    const height = 1920;
    const fps = 30;
    const durationSeconds = Math.max(1, duration || 15);
    const ratio = Math.max(0.1, Math.min(0.9, splitRatio));

    const root = getComputedStyle(document.documentElement);
    const resolveVar = (value: string) => {
      const match = value.match(/var\((--[^)]+)\)/);
      if (!match) return value;
      const resolved = root.getPropertyValue(match[1]).trim();
      return resolved || value;
    };
    const resolveColor = (value: string) => {
      const v = value.trim();
      if (!v || v === 'transparent') return 'rgba(0,0,0,0)';
      if (v.includes('color-mix')) return 'rgba(0,0,0,0.55)';
      if (v.startsWith('var(')) return resolveVar(v);
      return v;
    };
    const resolveFont = (value: string) => {
      const v = value.trim();
      if (v.startsWith('var(')) return resolveVar(v);
      return v;
    };

    const getSnippetAtTime = (seconds: number) => {
      const content = scriptText.trim();
      if (!content) return '';
      const words = content.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
      if (words.length === 0) return '';
      const wordsPerSecond = words.length / durationSeconds;
      const index = Math.min(Math.floor(seconds * wordsPerSecond), words.length - 1);
      const start = Math.max(0, index - 3);
      return words.slice(start, start + 8).join(' ');
    };

    const roundedRectPath = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
      const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    };

    const drawCover = (
      ctx: CanvasRenderingContext2D,
      video: HTMLVideoElement,
      dx: number,
      dy: number,
      dw: number,
      dh: number
    ) => {
      const vw = video.videoWidth || 1;
      const vh = video.videoHeight || 1;
      const scale = Math.max(dw / vw, dh / vh);
      const sw = dw / scale;
      const sh = dh / scale;
      const sx = (vw - sw) / 2;
      const sy = (vh - sh) / 2;
      ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
    };

    try {
      const webm = await recordCanvasVideoWithVideos({
        width,
        height,
        fps,
        durationSeconds,
        videos: [
          { id: 'main', url: mainVideoUrl, loop: true, muted: true },
          { id: 'bg', url: backgroundVideoSrc, loop: true, muted: true },
        ],
        audioTracks: [
          { url: mainVideoUrl, volume: isMuted ? 0 : mainVolume, startTimeSeconds: 0, loop: true },
          { url: backgroundVideoSrc, volume: isMuted ? 0 : backgroundVolume, startTimeSeconds: 0, loop: true },
        ],
        onProgress: (p) => setExportProgress(p),
        render: (ctx, elapsed, videos) => {
          ctx.fillStyle = 'black';
          ctx.fillRect(0, 0, width, height);
          const main = videos.main;
          const bg = videos.bg;
          if (splitVariant === 'vertical') {
            const splitX = Math.round(width * ratio);
            drawCover(ctx, main, 0, 0, splitX, height);
            drawCover(ctx, bg, splitX, 0, width - splitX, height);
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            ctx.fillRect(splitX - 1, 0, 2, height);
          } else {
            const splitY = Math.round(height * ratio);
            drawCover(ctx, main, 0, 0, width, splitY);
            drawCover(ctx, bg, 0, splitY, width, height - splitY);
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            ctx.fillRect(0, splitY - 1, width, 2);
          }

          if (!subtitlesEnabled || template.id === 'none') return;
          const text = getSnippetAtTime(elapsed);
          if (!text) return;

          const family = resolveFont(template.fontFamily);
          const fontSize = Math.max(18, Math.round(subtitleSize * 2));
          const weight = template.weight === 'black' ? 900 : template.weight === 'bold' ? 700 : 500;
          const fillValue = template.color === 'gradient' || template.color === 'split' ? '' : resolveColor(template.color);
          const stroke = resolveColor(template.strokeColor);
          const bgColor = resolveColor(template.bgColor);

          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `${template.style === 'italic' ? 'italic ' : ''}${weight} ${fontSize}px ${family}`;

          const x = subtitlePosition === 'custom' ? (subtitleCustomPosition.x / 100) * width : width / 2;
          const y =
            subtitlePosition === 'top'
              ? 220
              : subtitlePosition === 'center'
                ? height / 2
                : subtitlePosition === 'custom'
                  ? (subtitleCustomPosition.y / 100) * height
                  : height - 240;

          const maxW = width - 160;
          const words = text.split(' ');
          const lines: string[] = [];
          let line = '';
          for (const w of words) {
            const next = line ? `${line} ${w}` : w;
            if (ctx.measureText(next).width > maxW && line) {
              lines.push(line);
              line = w;
              continue;
            }
            line = next;
          }
          if (line) lines.push(line);
          const renderLines = lines.slice(0, 2);

          const lineHeight = Math.round(fontSize * 1.15);
          const blockH = renderLines.length * lineHeight;
          const widest = Math.max(...renderLines.map((l) => ctx.measureText(l).width));
          const padX = 44;
          const padY = 26;
          const rectW = Math.min(width - 120, widest + padX * 2);
          const rectH = blockH + padY * 2;

          if (bgColor !== 'rgba(0,0,0,0)') {
            ctx.fillStyle = bgColor;
            roundedRectPath(ctx, x - rectW / 2, y - rectH / 2, rectW, rectH, 26);
            ctx.fill();
          }

          if (template.color === 'gradient' || template.color === 'split') {
            const grad = ctx.createLinearGradient(x - rectW / 2, y, x + rectW / 2, y);
            const a = resolveColor('var(--color-brand-accent)');
            const b = resolveColor('var(--color-brand-secondary)');
            grad.addColorStop(0, a);
            grad.addColorStop(1, b);
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = fillValue || 'white';
          }

          if (template.strokeWidth > 0 && stroke !== 'rgba(0,0,0,0)') {
            ctx.lineWidth = template.strokeWidth * 2;
            ctx.strokeStyle = stroke;
          }

          renderLines.forEach((l, i) => {
            const ly = y - blockH / 2 + i * lineHeight + lineHeight / 2;
            if (template.strokeWidth > 0 && stroke !== 'rgba(0,0,0,0)') ctx.strokeText(l, x, ly);
            ctx.fillText(l, x, ly);
          });

          ctx.restore();
        },
      });

      setExportStatus('encoding');
      await ffmpegEngine.load();
      const mp4 = await transcodeWebmToMp4(webm, '1080p', fps);
      downloadBlob(mp4, `split-screen_${Date.now()}.mp4`);
      setExportStatus('idle');
      setExportProgress(0);
    } catch (e) {
      setExportStatus('idle');
      setExportProgress(0);
      setExportError(e instanceof Error ? e.message : t('splitscreen.exportFailed'));
    }
  }, [
    backgroundVideoSrc,
    duration,
    exportStatus,
    isMuted,
    mainVideoUrl,
    mainVolume,
    scriptText,
    splitRatio,
    splitVariant,
    subtitleCustomPosition.x,
    subtitleCustomPosition.y,
    subtitlePosition,
    subtitleSize,
    subtitlesEnabled,
    t,
    template,
    backgroundVolume,
  ]);
  const formatTime = (time: number): string => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };
  const progressPercentage = duration > 0 ? (currentTime / duration) * 100 : 0;
  return (
    <div className="flex-1 flex flex-col items-center justify-center py-8 sm:py-12 px-4">
      <div className="w-16 sm:w-20 h-16 sm:h-20 rounded-full bg-emerald-500/20 flex items-center justify-center mb-4 sm:mb-6">
        <Check className="w-8 sm:w-10 h-8 sm:h-10 text-emerald-400" />
      </div>
      <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">{t('splitscreen.videoGenerated')}</h2>
      <p className="text-zinc-400 mb-6 sm:mb-8 text-sm sm:text-base">{t('splitscreen.videoReady')}</p>
      <div className="flex flex-col sm:flex-row gap-6 sm:gap-8 items-center sm:items-start w-full max-w-xl sm:max-w-none justify-center">
        <div className="w-full max-w-[280px] aspect-[9/16] bg-black rounded-xl overflow-hidden relative shadow-2xl border border-zinc-800">
          <div 
            className="absolute inset-x-0 top-0 overflow-hidden bg-zinc-900"
            style={{ height: `${splitRatio * 100}%` }}
          >
            {mainVideoUrl ? (
              <video
                ref={mainVideoRef}
                src={mainVideoUrl}
                className="w-full h-full object-cover"
                loop
                muted={isMuted}
                autoPlay
                playsInline
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-zinc-500 text-sm">
                {t('splitscreen.noVideo')}
              </div>
            )}
          </div>
          <div className="absolute inset-x-0 z-20 h-0.5 bg-white/20" style={{ top: `${splitRatio * 100}%` }} />
          <div 
            className="absolute inset-x-0 bottom-0 overflow-hidden"
            style={{ height: `${(1 - splitRatio) * 100}%` }}
          >
            {backgroundVideoSrc ? (
              <video
                ref={bgVideoRef}
                src={backgroundVideoSrc}
                className="w-full h-full object-cover"
                loop
                muted
                autoPlay
                playsInline
                poster={backgroundPoster || undefined}
                onError={() => {
                  if (bgVideoRef.current) {
                    bgVideoRef.current.style.display = 'none';
                  }
                }}
              />
            ) : backgroundPoster ? (
              <img
                src={backgroundPoster}
                alt="Background"
                className="w-full h-full object-cover opacity-90"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className="w-full h-full bg-zinc-800" />
            )}
          </div>
          {subtitlesEnabled && template.id !== 'none' && (
            <SubtitleDisplay
              template={template}
              position={subtitlePosition}
              fontSize={subtitleSize}
            />
          )}
          <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent z-30">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-8 h-8 flex items-center justify-center text-white hover:text-blue-400 transition-colors"
                type="button"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              </button>
              <button
                onClick={() => setIsMuted(!isMuted)}
                className="w-8 h-8 flex items-center justify-center text-white hover:text-blue-400 transition-colors"
                type="button"
              >
                {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <span className="text-white text-xs ml-auto">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
            <div
              className="mt-2 h-1 bg-zinc-700 rounded-full cursor-pointer"
              onClick={handleSeek}
              role="slider"
              aria-valuenow={currentTime}
              aria-valuemin={0}
              aria-valuemax={duration}
              tabIndex={0}
            >
              <div
                className="h-full bg-blue-500 rounded-full transition-all"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-4 w-full sm:w-auto">
          {exportStatus !== 'idle' && (
            <div className="p-3 rounded-xl bg-zinc-800/60 border border-white/10">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>{exportStatus === 'recording' ? t('splitscreen.exportRecording') : t('splitscreen.exportEncoding')}</span>
                <span className="font-mono text-zinc-200">{exportPercent}%</span>
              </div>
              <div className="mt-2 h-2 bg-zinc-700 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 transition-all" style={{ width: `${exportPercent}%` }} />
              </div>
            </div>
          )}
          {exportError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span className="min-w-0">{exportError}</span>
            </div>
          )}
          <button
            onClick={handleExport}
            disabled={exportStatus !== 'idle'}
            className="px-8 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-medium text-white flex items-center justify-center gap-2 transition-colors"
            type="button"
          >
            {exportStatus === 'idle' ? (
              <Download className="w-5 h-5" />
            ) : (
              <Loader2 className="w-5 h-5 animate-spin" />
            )}
            {t('splitscreen.exportMp4')}
          </button>
          <button 
            onClick={handleDownload}
            disabled={isDownloading}
            className="px-8 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-medium text-white flex items-center justify-center gap-2 transition-colors"
            type="button"
          >
            {isDownloading ? (
              <RefreshCw className="w-5 h-5 animate-spin" />
            ) : (
              <Download className="w-5 h-5" />
            )}
            {isDownloading ? t('splitscreen.processing') : t('splitscreen.downloadVideo')}
          </button>
          <button
            onClick={onCreateNew}
            className="px-8 py-3 bg-zinc-800 hover:bg-zinc-700 rounded-lg font-medium text-white transition-colors"
            type="button"
          >
            {t('splitscreen.createNewVideo')}
          </button>
        </div>
      </div>
    </div>
  );
};