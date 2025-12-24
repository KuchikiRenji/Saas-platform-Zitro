import { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Move } from 'lucide-react';
import { RankingConfig, RichTextFormat, VideoSource } from './types';
interface RankingPreviewProps {
  config: RankingConfig;
  textFormat: RichTextFormat;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onPlayPause: () => void;
  onSeek: (time: number) => void;
  onTitlePositionChange?: (x: number, y: number) => void;
  titlePosition?: { x: number; y: number };
}
export const RankingPreview = ({
  config,
  textFormat,
  isPlaying,
  currentTime,
  duration,
  onPlayPause,
  onSeek,
  onTitlePositionChange,
  titlePosition = { x: 50, y: 8 },
}) => {
  const [isMuted, setIsMuted] = useState(true);
  const [isDraggingTitle, setIsDraggingTitle] = useState(false);
  const [localTitlePos, setLocalTitlePos] = useState(titlePosition);
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});
  const videosWithSrc = useMemo(() => {
    return config.videos.filter(v => v.link || v.file);
  }, [config.videos]);
  const currentVideoIndex = useMemo(() => {
    if (videosWithSrc.length === 0) return -1;
    const timePerVideo = duration / videosWithSrc.length;
    return Math.min(Math.floor(currentTime / timePerVideo), videosWithSrc.length - 1);
  }, [currentTime, duration, videosWithSrc.length]);
  useEffect(() => {
    videoRefs.current.forEach((video, id) => {
      const videoIndex = videosWithSrc.findIndex(v => v.id === id);
      if (videoIndex === currentVideoIndex) {
        if (isPlaying && video.paused) {
          video.play();
        } else if (!isPlaying && !video.paused) {
          video.pause();
        }
        video.muted = isMuted;
      } else {
        video.pause();
        video.currentTime = 0;
      }
    });
  }, [isPlaying, currentVideoIndex, isMuted, videosWithSrc]);
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };
  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = x / rect.width;
    const newTime = percentage * duration;
    onSeek(Math.max(0, Math.min(duration, newTime)));
  };
  const handleTitleDragStart = useCallback((e: React.MouseEvent) => {
    if (!config.enableTitleDrag) return;
    e.preventDefault();
    setIsDraggingTitle(true);
  }, [config.enableTitleDrag]);
  const handleTitleDrag = useCallback((e: React.MouseEvent) => {
    if (!isDraggingTitle || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const clampedX = Math.max(10, Math.min(90, x));
    const clampedY = Math.max(5, Math.min(40, y));
    setLocalTitlePos({ x: clampedX, y: clampedY });
  }, [isDraggingTitle]);
  const handleTitleDragEnd = useCallback(() => {
    if (isDraggingTitle) {
      setIsDraggingTitle(false);
      onTitlePositionChange?.(localTitlePos.x, localTitlePos.y);
    }
  }, [isDraggingTitle, localTitlePos, onTitlePositionChange]);
  useEffect(() => {
    if (isDraggingTitle) {
      const handleMouseMove = (e: MouseEvent) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        const clampedX = Math.max(10, Math.min(90, x));
        const clampedY = Math.max(5, Math.min(40, y));
        setLocalTitlePos({ x: clampedX, y: clampedY });
      };
      const handleMouseUp = () => {
        setIsDraggingTitle(false);
        onTitlePositionChange?.(localTitlePos.x, localTitlePos.y);
      };
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDraggingTitle, localTitlePos, onTitlePositionChange]);
  useEffect(() => {
    const urls: Record<string, string> = {};
    config.videos.forEach((video) => {
      if (video.file) {
        urls[video.id] = URL.createObjectURL(video.file);
      }
    });
    setFileUrls(urls);
    return () => {
      Object.values(urls).forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [config.videos]);
  const getVideoSrc = (video: VideoSource): string | undefined => {
    if (video.file) {
      return fileUrls[video.id];
    }
    return video.link;
  };
  return (
    <div className="h-full flex flex-col bg-surface-darkest p-2 min-[375px]:p-3 sm:p-4">
      <div className="flex-1 flex items-center justify-center min-h-0">
        {videosWithSrc.length === 0 ? (
          <div className="w-full max-w-md text-center py-8">
            <div className="w-20 h-20 rounded-full bg-zinc-800/50 flex items-center justify-center mx-auto mb-6">
              <Play size={40} className="text-zinc-500" />
            </div>
            <div className="flex items-center justify-center gap-2 mb-8">
              <h3 className="text-xl font-semibold text-white">Ready to create rankings</h3>
              <span className="text-zinc-400 text-base bg-zinc-800/30 px-3 py-1 rounded-full">Add videos to preview</span>
            </div>
            <p className="text-zinc-400 text-base mb-8">Start by adding videos to see your ranking preview</p>
            <div className="w-full max-w-xs aspect-[9/16] rounded-lg bg-zinc-900/20 border-2 border-dashed border-zinc-700 flex items-center justify-center mx-auto">
              <span className="text-zinc-500 text-sm">Preview area</span>
            </div>
          </div>
        ) : (
        <div 
          ref={containerRef}
          className="w-full aspect-[9/16] rounded-lg overflow-hidden relative"
          style={{ backgroundColor: config.background, maxHeight: 'calc(100% - 80px)' }}
          onMouseMove={handleTitleDrag}
          onMouseUp={handleTitleDragEnd}
          onMouseLeave={handleTitleDragEnd}
        >
          {config.title && (
            <div
              className={`absolute px-4 z-10 ${config.enableTitleDrag ? 'cursor-move' : ''} ${isDraggingTitle ? 'select-none' : ''}`}
              style={{
                left: `${localTitlePos.x}%`,
                top: `${localTitlePos.y}%`,
                transform: 'translate(-50%, 0)',
                fontFamily: textFormat.fontFamily,
                fontSize: `${textFormat.fontSize * 0.6}px`,
                fontWeight: textFormat.bold ? 'bold' : 'normal',
                fontStyle: textFormat.italic ? 'italic' : 'normal',
                color: textFormat.color,
                textAlign: textFormat.alignment,
                textShadow: config.titleStroke > 0 
                  ? `${config.titleStroke}px ${config.titleStroke}px 0 ${config.titleStrokeColor}, -${config.titleStroke}px -${config.titleStroke}px 0 ${config.titleStrokeColor}, ${config.titleStroke}px -${config.titleStroke}px 0 ${config.titleStrokeColor}, -${config.titleStroke}px ${config.titleStroke}px 0 ${config.titleStrokeColor}`
                  : 'none',
              }}
              onMouseDown={handleTitleDragStart}
            >
              {config.enableTitleDrag && (
                <Move size={12} className="absolute -top-4 left-1/2 -translate-x-1/2 text-white/50" />
              )}
              {config.title}
            </div>
          )}
          <div 
            className="absolute bottom-0 left-0 right-0 bg-zinc-900/80 overflow-hidden"
            style={{ height: `${config.videoHeight}%` }}
          >
              {videosWithSrc.map((video, index) => {
                const src = getVideoSrc(video);
                if (!src) return null;
                return (
                  <video
                    key={video.id}
                    ref={(el) => {
                      if (el) videoRefs.current.set(video.id, el);
                    }}
                    src={src}
                    className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                      index === currentVideoIndex ? 'opacity-100' : 'opacity-0'
                    }`}
                    loop
                    muted={isMuted}
                    playsInline
                  />
                );
              })}
              {config.captionsEnabled && currentVideoIndex >= 0 && (
              <div className="absolute bottom-4 left-0 right-0 text-center px-4">
                <span className="bg-black/70 text-white text-sm px-3 py-1 rounded">
                  Video {currentVideoIndex + 1} of {videosWithSrc.length}
                </span>
              </div>
            )}
          </div>
        </div>
        )}
      </div>
      <div className="mt-2 min-[375px]:mt-3 sm:mt-4 space-y-1.5 min-[375px]:space-y-2">
        <div className="flex items-center gap-2">
          <button
            onClick={onPlayPause}
            className="w-8 h-8 flex items-center justify-center text-white hover:text-blue-400 transition-colors"
            type="button"
          >
            {isPlaying ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="w-8 h-8 flex items-center justify-center text-white hover:text-blue-400 transition-colors"
            type="button"
          >
            {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <span className="text-xs text-zinc-400 ml-auto">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
          <button className="w-8 h-8 flex items-center justify-center text-white hover:text-blue-400 transition-colors" type="button">
            <Maximize2 size={16} />
          </button>
        </div>
        <div
          className="h-1 bg-zinc-800 rounded-full cursor-pointer"
          onClick={handleProgressClick}
        >
          <div
            className="h-full bg-blue-500 rounded-full transition-all"
            style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
          />
        </div>
      </div>
    </div>
  );
};