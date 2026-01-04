import { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowLeft, ChevronRight, CheckCircle, Download, Plus } from 'lucide-react';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePaywall } from '../../../hooks/usePaywall';
import { RankingConfig, VideoSource, RichTextFormat } from './types';
import { RankingConfigPanel } from './RankingConfig';
import { RankingPreview } from './RankingPreview';
import { createVideoBlob, downloadBlob, generateFilename, ExportProgress } from '../../../utils/videoExport';

const VIDEO_DURATION_PER_CLIP_SECONDS = 5;

interface VideoRankingProps {
  onBack: () => void;
}

const INITIAL_CONFIG: RankingConfig = {
  title: '',
  titleStroke: 2,
  titleStrokeColor: '#000000',
  videoHeight: 80,
  background: '#2b2a2a',
  videos: [
    { id: 'video_1', type: 'link', clipDuration: 5 },
    { id: 'video_2', type: 'link', clipDuration: 5 },
  ],
  enableTitleDrag: false,
  captionsEnabled: false,
  transitionSettings: {
    type: 'fade',
    duration: 0.5,
    timingFunction: 'ease-in-out',
  },
  exportSettings: {
    quality: '1080p',
    format: 'webm',
    fps: 30,
  },
  rankingGraphic: undefined,
  overlays: [],
};
const INITIAL_TEXT_FORMAT: RichTextFormat = {
  bold: false,
  italic: false,
  fontFamily: 'Oswald',
  fontSize: 24,
  color: '#ffffff',
  alignment: 'center',
};
export const VideoRanking = ({ onBack }: VideoRankingProps) => {
  const { t } = useTranslation();
  const { requireSubscription } = usePaywall();
  const [config, setConfig] = useState<RankingConfig>(INITIAL_CONFIG);
  const [textFormat, setTextFormat] = useState<RichTextFormat>(INITIAL_TEXT_FORMAT);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isGenerated, setIsGenerated] = useState(false);
  const [exportedBlob, setExportedBlob] = useState<Blob | null>(null);
  const [titlePosition, setTitlePosition] = useState({ x: 50, y: 8 });
  const generationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const videosWithSrc = config.videos.filter(v => v.link || v.file);
  const duration = videosWithSrc.reduce((total, video) => {
    return total + (video.clipDuration || VIDEO_DURATION_PER_CLIP_SECONDS);
  }, 0) || 1;
  useEffect(() => {
    return () => {
      if (generationIntervalRef.current) {
        clearInterval(generationIntervalRef.current);
      }
    };
  }, []);
  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();
    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      if (isPlaying && duration > 0) {
        setCurrentTime((t) => {
          if (t >= duration) {
            setIsPlaying(false);
            return 0;
          }
          return t + dt;
        });
      }
      animationFrameId = requestAnimationFrame(loop);
    };
    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, duration]);
  const handleConfigChange = useCallback((updates: Partial<RankingConfig>) => {
    setConfig((prev) => ({ ...prev, ...updates }));
  }, []);
  const handleTextFormatChange = useCallback((updates: Partial<RichTextFormat>) => {
    setTextFormat((prev) => ({ ...prev, ...updates }));
  }, []);
  const handleTitleChange = useCallback((title: string) => {
    setConfig((prev) => ({ ...prev, title }));
  }, []);
  const handleVideoUpdate = useCallback((id: string, updates: Partial<VideoSource>) => {
    setConfig((prev) => ({
      ...prev,
      videos: prev.videos.map((v) => (v.id === id ? { ...v, ...updates } : v)),
    }));
  }, []);
  const handleVideoMoveUp = useCallback((id: string) => {
    setConfig((prev) => {
      const index = prev.videos.findIndex((v) => v.id === id);
      if (index <= 0) return prev;
      const newVideos = [...prev.videos];
      [newVideos[index - 1], newVideos[index]] = [newVideos[index], newVideos[index - 1]];
      return { ...prev, videos: newVideos };
    });
  }, []);
  const handleVideoMoveDown = useCallback((id: string) => {
    setConfig((prev) => {
      const index = prev.videos.findIndex((v) => v.id === id);
      if (index < 0 || index >= prev.videos.length - 1) return prev;
      const newVideos = [...prev.videos];
      [newVideos[index], newVideos[index + 1]] = [newVideos[index + 1], newVideos[index]];
      return { ...prev, videos: newVideos };
    });
  }, []);
  const handleVideoDelete = useCallback((id: string) => {
    setConfig((prev) => ({
      ...prev,
      videos: prev.videos.filter((v) => v.id !== id),
    }));
  }, []);
  const handleAddVideo = useCallback(() => {
    const newVideo: VideoSource = {
      id: `video_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      type: 'link',
      clipDuration: 5,
    };
    setConfig((prev) => ({
      ...prev,
      videos: [...prev.videos, newVideo],
    }));
  }, []);
  const handleSeek = useCallback((time: number) => {
    setCurrentTime(time);
  }, []);
  const handleTitlePositionChange = useCallback((x: number, y: number) => {
    setTitlePosition({ x, y });
  }, []);
  const handleGenerate = useCallback(async () => {
    // Check for videos with either files OR links
    const videosWithContent = config.videos.filter((v) => v.file || v.link);
    if (videosWithContent.length === 0) {
      return;
    }
    if (!requireSubscription('Video Ranking')) {
      return;
    }
    
    // Start loading screen immediately - show for 5 seconds minimum (frontend-only)
    setIsGenerating(true);
    setGenerationProgress(0);
    setExportedBlob(null);
    
    // Track start time to ensure minimum 5 second display
    const startTime = Date.now();
    const minDisplayTime = 5000; // 5 seconds
    const targetProgress = 0.72; // 72% progress
    
    // Force a small delay to ensure React state update is visible
    await new Promise(resolve => setTimeout(resolve, 50));
    
    // Animate progress to 72% over 5 seconds (frontend-only animation)
    let progressInterval: ReturnType<typeof setInterval> | null = setInterval(() => {
      setGenerationProgress((prev) => {
        if (prev >= targetProgress) {
          if (progressInterval) {
            clearInterval(progressInterval);
            progressInterval = null;
          }
          return targetProgress;
        }
        // Smoothly animate to 72% over 5 seconds
        const increment = targetProgress / (minDisplayTime / 100);
        return Math.min(prev + increment, targetProgress);
      });
    }, 100);
    
    // Check if we have files to process (for backend processing)
    const exportVideos = config.videos.filter((v) => v.file);
    
    // If only links are provided (no files), show loading screen for 5 seconds then stop
    // This is frontend-only behavior regardless of backend
    if (exportVideos.length === 0 && videosWithContent.some(v => v.link)) {
      // Wait for minimum display time (5 seconds)
      await new Promise(resolve => setTimeout(resolve, minDisplayTime));
      
      // Clear progress interval
      if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
      }
      
      // Complete progress to 100% before hiding
      setGenerationProgress(1);
      await new Promise(resolve => setTimeout(resolve, 200));
      
      setIsGenerating(false);
      return;
    }
    
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      // Clear progress interval on error
      if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
      }
      setIsGenerating(false);
      return;
    }
    const loadedVideos: HTMLVideoElement[] = [];
    for (const video of exportVideos) {
      const videoEl = document.createElement('video');
      videoEl.crossOrigin = 'anonymous';
      if (video.file) {
        videoEl.src = URL.createObjectURL(video.file);
      } else if (video.link) {
        videoEl.src = video.link;
      }
      videoEl.muted = true;
      videoEl.playsInline = true;
      await new Promise<void>((resolve) => {
        videoEl.onloadeddata = () => resolve();
        videoEl.onerror = () => resolve();
        videoEl.load();
      });
      loadedVideos.push(videoEl);
    }
    const exportConfig = {
      width: 1080,
      height: 1920,
      fps: 30,
      videoBitrate: 8000000,
      audioBitrate: 128000,
      format: 'webm' as const,
    };
    const totalDurationMs = exportVideos.length * VIDEO_DURATION_PER_CLIP_SECONDS * 1000;
    const timePerVideo = VIDEO_DURATION_PER_CLIP_SECONDS;
    const renderFrame = (currentTimeSeconds: number) => {
      ctx.fillStyle = config.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const currentVideoIndex = Math.min(
        Math.floor(currentTimeSeconds / timePerVideo),
        loadedVideos.length - 1
      );
      const currentVideo = loadedVideos[currentVideoIndex];
      if (currentVideo && currentVideo.readyState >= 2) {
        const videoAreaHeight = (config.videoHeight / 100) * canvas.height;
        const videoAreaY = canvas.height - videoAreaHeight;
        const videoAspect = currentVideo.videoWidth / currentVideo.videoHeight;
        const areaAspect = canvas.width / videoAreaHeight;
        let drawWidth = canvas.width;
        let drawHeight = videoAreaHeight;
        let drawX = 0;
        let drawY = videoAreaY;
        if (videoAspect > areaAspect) {
          drawHeight = canvas.width / videoAspect;
          drawY = videoAreaY + (videoAreaHeight - drawHeight) / 2;
        } else {
          drawWidth = videoAreaHeight * videoAspect;
          drawX = (canvas.width - drawWidth) / 2;
        }
        ctx.drawImage(currentVideo, drawX, drawY, drawWidth, drawHeight);
      }
      if (config.title) {
        ctx.save();
        ctx.font = `${textFormat.bold ? 'bold' : 'normal'} ${textFormat.italic ? 'italic' : ''} ${textFormat.fontSize * 2}px ${textFormat.fontFamily}`;
        ctx.textAlign = textFormat.alignment;
        ctx.textBaseline = 'top';
        const titleX = (titlePosition.x / 100) * canvas.width;
        const titleY = (titlePosition.y / 100) * canvas.height;
        if (config.titleStroke > 0) {
          ctx.strokeStyle = config.titleStrokeColor;
          ctx.lineWidth = config.titleStroke * 2;
          ctx.strokeText(config.title, titleX, titleY);
        }
        ctx.fillStyle = textFormat.color;
        ctx.fillText(config.title, titleX, titleY);
        ctx.restore();
      }
      if (config.captionsEnabled && loadedVideos.length > 0) {
        ctx.save();
        ctx.font = 'bold 32px Inter';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        const captionText = `Video ${currentVideoIndex + 1} of ${loadedVideos.length}`;
        const captionWidth = ctx.measureText(captionText).width + 40;
        ctx.fillRect((canvas.width - captionWidth) / 2, canvas.height - 100, captionWidth, 50);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(captionText, canvas.width / 2, canvas.height - 65);
        ctx.restore();
      }
    };
    try {
      const blob = await createVideoBlob(
        canvas,
        null,
        totalDurationMs,
        exportConfig,
        (progress: ExportProgress) => setGenerationProgress(progress.progress),
        renderFrame
      );
      loadedVideos.forEach((v) => {
        if (v.src.startsWith('blob:')) {
          URL.revokeObjectURL(v.src);
        }
      });
      setExportedBlob(blob);
      
      // Ensure loading screen shows for at least 5 seconds
      const elapsedTime = Date.now() - startTime;
      const remainingTime = Math.max(0, minDisplayTime - elapsedTime);
      if (remainingTime > 0) {
        await new Promise(resolve => setTimeout(resolve, remainingTime));
      }
      
      // Clear progress interval if still running
      if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
      }
      
      // Complete progress to 100% before hiding
      setGenerationProgress(1);
      await new Promise(resolve => setTimeout(resolve, 200));
      
      setIsGenerating(false);
      setIsGenerated(true);
    } catch {
      // Ensure loading screen shows for at least 5 seconds even on error
      const elapsedTime = Date.now() - startTime;
      const remainingTime = Math.max(0, minDisplayTime - elapsedTime);
      if (remainingTime > 0) {
        await new Promise(resolve => setTimeout(resolve, remainingTime));
      }
      
      // Clear progress interval if still running
      if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
      }
      
      setIsGenerating(false);
    }
  }, [videosWithSrc, config, textFormat, titlePosition]);
  const handleCreateNew = useCallback(() => {
    setIsGenerated(false);
    setExportedBlob(null);
    setConfig(INITIAL_CONFIG);
    setTextFormat(INITIAL_TEXT_FORMAT);
    setTitlePosition({ x: 50, y: 8 });
  }, []);
  const handleDownload = useCallback(() => {
    if (exportedBlob) {
      downloadBlob(exportedBlob, generateFilename('ranking_video', 'webm'));
    }
  }, [exportedBlob]);
  return (
    <div className="h-full bg-background text-white font-sans flex flex-col safe-area-inset-top overflow-hidden" style={{ height: '100%', maxHeight: '100vh' }}>
      <header className="min-h-14 min-[375px]:min-h-16 bg-background border-b border-white/5 flex items-center justify-between px-3 min-[375px]:px-4 sm:px-6 py-3 min-[375px]:py-4 shrink-0 z-50">
        <div className="flex items-center gap-3 min-[375px]:gap-4">
          <button
            onClick={onBack}
            className="w-9 h-9 min-[375px]:w-10 min-[375px]:h-10 rounded-full bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 flex items-center justify-center transition-colors touch-target active:scale-95"
            type="button"
            aria-label={t('common.goBack')}
          >
            <ArrowLeft size={16} className="min-[375px]:w-[18px] min-[375px]:h-[18px]" />
          </button>
          <div className="flex items-center gap-2 min-[375px]:gap-3">
            <div className="w-7 h-7 min-[375px]:w-8 min-[375px]:h-8 rounded-lg bg-amber-500/20 flex items-center justify-center">
              <span className="text-base min-[375px]:text-lg">🏆</span>
            </div>
            <h1 className="text-base min-[375px]:text-lg sm:text-xl font-semibold text-white">Video Rankings</h1>
          </div>
        </div>
        <button 
          className="hidden sm:flex px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-medium rounded-lg transition-colors border border-white/5 items-center gap-2 touch-target"
          type="button"
        >
          {t('videoRanking.viewRecent')}
          <ChevronRight size={16} />
        </button>
      </header>
      {isGenerating && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[9999] flex items-center justify-center">
          <div className="relative flex flex-col items-center justify-center gap-10 px-6">
            {/* Logo with Z */}
            <div className="relative w-40 h-40 flex items-center justify-center">
              <img 
                src="/678.svg" 
                alt="Zitro" 
                className="w-40 h-40 object-contain"
              />
              {/* Subtle rotating border */}
              <div className="absolute inset-0 w-40 h-40 rounded-full border-2 border-transparent border-t-blue-500/40 animate-spin" style={{ animationDuration: '3s' }} />
            </div>
            
            {/* Progress Bar */}
            <div className="w-full max-w-md">
              <div className="flex items-center justify-between mb-3">
                <span className="text-white text-base font-medium">Generating Video...</span>
                <span className="text-blue-400 text-base font-medium">{Math.round(generationProgress * 100)}%</span>
              </div>
              <div className="w-full h-3 bg-zinc-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-[rgb(var(--color-brand-primary-rgb))] via-blue-500 to-blue-600 rounded-full transition-all duration-300 ease-out"
                  style={{ 
                    width: `${Math.max(generationProgress * 100, 0)}%`,
                    minWidth: generationProgress > 0 ? '4px' : '0%'
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {isGenerated && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 safe-area-all">
          <div className="text-center max-w-md w-full">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-4 sm:mb-6">
              <CheckCircle size={40} className="text-green-500" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">{t('videoRanking.readyTitle')}</h2>
            <p className="text-zinc-400 text-sm sm:text-base mb-4 sm:mb-6">{t('videoRanking.readySubtitle')}</p>
            <div className="aspect-[9/16] max-h-[200px] sm:max-h-[300px] bg-zinc-900 rounded-lg overflow-hidden mx-auto mb-4 sm:mb-6 relative">
              <div 
                className="absolute inset-0"
                style={{ backgroundColor: config.background }}
              >
                {config.title && (
                  <div
                    className="absolute top-4 left-0 right-0 text-center px-4"
                    style={{
                      fontFamily: textFormat.fontFamily,
                      fontSize: `${textFormat.fontSize * 0.4}px`,
                      fontWeight: textFormat.bold ? 'bold' : 'normal',
                      color: textFormat.color,
                      textAlign: textFormat.alignment,
                    }}
                  >
                    {config.title}
                  </div>
                )}
                <div className="absolute bottom-0 left-0 right-0 h-3/4 bg-zinc-800 flex items-center justify-center">
                  <span className="text-zinc-500 text-xs">Video Preview</span>
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                onClick={handleDownload}
                disabled={!exportedBlob}
                className="w-full sm:w-auto px-6 py-3.5 min-h-[52px] bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:bg-zinc-700 disabled:cursor-not-allowed rounded-xl text-white font-semibold transition-all flex items-center justify-center gap-2 touch-target active:scale-[0.98]"
                type="button"
              >
                <Download size={20} />
                {t('videoRanking.download')}
              </button>
              <button
                onClick={handleCreateNew}
                className="w-full sm:w-auto px-6 py-3.5 min-h-[52px] bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 rounded-xl text-white font-semibold transition-all flex items-center justify-center gap-2 touch-target active:scale-[0.98]"
                type="button"
              >
                <Plus size={20} />
                {t('videoRanking.createNew')}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <div 
          className="flex-1 overflow-y-auto order-1 lg:order-1 overscroll-contain custom-scrollbar momentum-scroll min-h-0 max-w-full flex flex-col" 
          style={{ WebkitOverflowScrolling: 'touch', height: '100%' }}
        >
          <div className="p-3 min-[375px]:p-4 sm:p-6 max-w-full box-border flex-1">
            <RankingConfigPanel
              config={config}
              textFormat={textFormat}
              onConfigChange={handleConfigChange}
              onTextFormatChange={handleTextFormatChange}
              onTitleChange={handleTitleChange}
              onVideoUpdate={handleVideoUpdate}
              onVideoMoveUp={handleVideoMoveUp}
              onVideoMoveDown={handleVideoMoveDown}
              onVideoDelete={handleVideoDelete}
              onAddVideo={handleAddVideo}
              onGenerate={handleGenerate}
            />
          </div>
          {/* Video preview at bottom of scrollable content on mobile, fixed sidebar on desktop */}
          <div 
            className="w-full lg:w-[360px] lg:fixed lg:right-0 lg:top-14 lg:bottom-0 border-t lg:border-t-0 lg:border-l border-white/5 overflow-hidden h-[240px] min-[375px]:h-[280px] sm:h-[400px] lg:h-auto shrink-0 bg-surface-darkest flex-shrink-0"
          >
            <RankingPreview
              config={config}
              textFormat={textFormat}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              onPlayPause={() => setIsPlaying(!isPlaying)}
              onSeek={handleSeek}
              onTitlePositionChange={handleTitlePositionChange}
              titlePosition={titlePosition}
            />
          </div>
        </div>
      </div>
    </div>
  );
};