import { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Minimize2, Move, Hash, Award, Star, Trophy, Crown } from 'lucide-react';
import { RankingConfig, RichTextFormat, VideoSource } from './types';
import {
  applyEasing,
  getTransitionProgress,
  isInTransition,
  getFadeOpacity,
  getSlideTransform,
  getWipeClipPath,
  getZoomScale,
  getBlurAmount,
} from './transitionUtils';
import { useIsMobile } from '../../../hooks/useIsMobile';

/**
 * Convert our timing function to CSS-compatible timing function
 * CSS doesn't support 'bounce' directly, so we use a cubic-bezier approximation
 */
function getCSSTimingFunction(timingFunction: string): string {
  switch (timingFunction) {
    case 'linear':
      return 'linear';
    case 'ease-in':
      return 'ease-in';
    case 'ease-out':
      return 'ease-out';
    case 'ease-in-out':
      return 'ease-in-out';
    case 'bounce':
      // Bounce effect approximated with cubic-bezier
      // This is a rough approximation - the actual bounce is handled by JS calculations
      return 'cubic-bezier(0.68, -0.55, 0.265, 1.55)';
    default:
      return 'ease-in-out';
  }
}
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
  onVideoPositionChange?: (videoId: string, x: number, y: number) => void;
}
// Ranking Graphic Display Component for Preview
function RankingGraphicDisplay({ rank, graphic }: { rank: number; graphic: RankingConfig['rankingGraphic'] }) {
  if (!graphic) return null;

  const RANKING_STYLE_COLORS: Record<string, string> = {
    number: '#3b82f6',
    badge: '#8b5cf6',
    medal: '#f59e0b',
    trophy: '#10b981',
    custom: '#ec4899',
  };

  const RANKING_ICONS: Record<string, typeof Hash> = {
    number: Hash,
    badge: Award,
    medal: Star,
    trophy: Trophy,
    custom: Crown,
  };

  const color = RANKING_STYLE_COLORS[graphic.style] || '#3b82f6';
  const Icon = RANKING_ICONS[graphic.style] || Hash;
  
  // Position to match export (rankingGraphicsUtils.getRankingPosition): same corners and center.
  const getPositionStyle = (): React.CSSProperties => {
    const sizePercent = (graphic.size / 1080) * 100;
    const paddingPercent = Math.max(sizePercent * 0.2, 1.5); // ~same ratio as export, min 1.5%
    switch (graphic.position) {
      case 'top-left':
        return { top: `${paddingPercent}%`, left: `${paddingPercent}%` };
      case 'top-right':
        return { top: `${paddingPercent}%`, right: `${paddingPercent}%` };
      case 'bottom-left':
        return { bottom: `${paddingPercent}%`, left: `${paddingPercent}%` };
      case 'bottom-right':
        return { bottom: `${paddingPercent}%`, right: `${paddingPercent}%` };
      case 'center':
        return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
      default:
        return { top: `${paddingPercent}%`, left: `${paddingPercent}%` };
    }
  };

  const sizePx = graphic.size * (window.innerWidth / 1080); // Scale based on viewport
  const isAnimated = graphic.animation;

  return (
    <div
      className="absolute z-30 flex items-center justify-center pointer-events-none"
      style={{
        width: `${sizePx}px`,
        height: `${sizePx}px`,
        ...getPositionStyle(),
        animation: isAnimated ? 'pulse 2s ease-in-out infinite' : undefined,
      }}
    >
      <div
        className="rounded-full flex items-center justify-center text-white font-bold shadow-lg"
        style={{
          width: '100%',
          height: '100%',
          background: `linear-gradient(135deg, ${color} 0%, ${adjustColorBrightness(color, -20)} 100%)`,
          boxShadow: `0 4px 16px ${color}80`,
        }}
      >
        {graphic.style === 'number' ? (
          <span style={{ fontSize: `${sizePx * 0.6}px` }}>{rank}</span>
        ) : (
          <Icon size={sizePx * 0.5} style={{ marginRight: graphic.style === 'badge' ? '0' : '0' }} />
        )}
      </div>
      {graphic.style !== 'number' && (
        <span
          className="absolute text-white font-bold"
          style={{
            fontSize: `${sizePx * 0.4}px`,
            textShadow: '0 2px 4px rgba(0,0,0,0.5)',
          }}
        >
          {rank}
        </span>
      )}
    </div>
  );
}

function adjustColorBrightness(color: string, percent: number): string {
  const num = parseInt(color.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + percent));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + percent));
  const b = Math.min(255, Math.max(0, (num & 0x0000FF) + percent));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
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
  onVideoPositionChange,
}: RankingPreviewProps) => {
  const isMobile = useIsMobile();
  const [isMuted, setIsMuted] = useState(true);
  const [isDraggingTitle, setIsDraggingTitle] = useState(false);
  const [localTitlePos, setLocalTitlePos] = useState(titlePosition);
  const [isDraggingSubtitle, setIsDraggingSubtitle] = useState(false);
  const [subtitlePos, setSubtitlePos] = useState({ x: 50, y: 85 });
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);
  const [localVideoPos, setLocalVideoPos] = useState({ x: 50, y: 85 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  const backgroundMusicRef = useRef<HTMLAudioElement | null>(null);
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});
  const fileUrlsRef = useRef<Record<string, string>>({});
  const videosWithSrc = useMemo(() => {
    return config.videos.filter((v: VideoSource) => v.link || v.file);
  }, [config.videos]);
  
  // Video time ranges: playback order is last number → first (N down to 1), so numbers stay 1..N but play N first
  const videoTimeRanges = useMemo(() => {
    const DEFAULT_CLIP_SECONDS = 5;
    const clips = videosWithSrc.map((video: VideoSource, index: number) => {
      const dur = video.duration ?? 30;
      const trimS = video.trimStart ?? 0;
      const trimE = video.trimEnd ?? dur;
      const clipDuration =
        video.trimEnd != null || video.trimStart != null
          ? Math.max(0.1, (trimE - trimS))
          : (video.clipDuration ?? DEFAULT_CLIP_SECONDS);
      return { videoIndex: index, clipDuration };
    });
    let accumulatedTime = 0;
    return [...clips].reverse().map(({ videoIndex, clipDuration }) => {
      const range = {
        start: accumulatedTime,
        end: accumulatedTime + clipDuration,
        videoIndex,
        clipDuration,
      };
      accumulatedTime += clipDuration;
      return range;
    });
  }, [videosWithSrc]);
  
  const currentVideoIndex = useMemo(() => {
    if (videoTimeRanges.length === 0) return -1;
    const currentRange = videoTimeRanges.find(
      (range: { start: number; end: number; videoIndex: number; clipDuration: number }) => currentTime >= range.start && currentTime < range.end
    );
    if (currentRange) return currentRange.videoIndex;
    // At or past end of timeline: keep last video (index 0) so frame and list don't reset to "home"
    const lastRange = videoTimeRanges[videoTimeRanges.length - 1];
    return lastRange ? lastRange.videoIndex : -1;
  }, [currentTime, videoTimeRanges]);
  
  // Calculate transition state
  const transitionState = useMemo(() => {
    if (videoTimeRanges.length === 0 || config.transitionSettings.type === 'none') {
      return { inTransition: false, fromIndex: -1, toIndex: -1, fromVideoIndex: -1, toVideoIndex: -1, progress: 0 };
    }
    
    const transitionDuration = config.transitionSettings.duration;
    
    for (let i = 0; i < videoTimeRanges.length - 1; i++) {
      const range = videoTimeRanges[i];
      const videoEndTime = range.end;
      
      if (isInTransition(currentTime, videoEndTime, transitionDuration)) {
        const rawProgress = getTransitionProgress(currentTime, videoEndTime, transitionDuration);
        const easedProgress = applyEasing(rawProgress, config.transitionSettings.timingFunction);
        const fromRange = videoTimeRanges[i];
        const toRange = videoTimeRanges[i + 1];
        return {
          inTransition: true,
          fromIndex: i,
          toIndex: i + 1,
          fromVideoIndex: fromRange.videoIndex,
          toVideoIndex: toRange.videoIndex,
          progress: easedProgress,
        };
      }
    }
    
    return { inTransition: false, fromIndex: -1, toIndex: -1, fromVideoIndex: -1, toVideoIndex: -1, progress: 0 };
  }, [currentTime, videoTimeRanges, config.transitionSettings]);
  
  // Sync localTitlePos with titlePosition prop when it changes externally
  useEffect(() => {
    setLocalTitlePos(titlePosition);
  }, [titlePosition]);

  const currentVideo = currentVideoIndex >= 0 ? videosWithSrc[currentVideoIndex] : undefined;
  const videoStripDraggable = !!(currentVideo as VideoSource | undefined)?.enableVideoDrag;
  const defaultVideoPos = { x: 50, y: 85 };

  // Sync localVideoPos with current video's videoDragPosition when it changes
  useEffect(() => {
    const v = currentVideo as VideoSource | undefined;
    if (v?.videoDragPosition) setLocalVideoPos(v.videoDragPosition);
    else if (videoStripDraggable) setLocalVideoPos(defaultVideoPos);
  }, [currentVideoIndex, config.videos, videoStripDraggable]);

  // Handle background music playback
  useEffect(() => {
    if (!config.backgroundMusic?.url) {
      // Clean up if music is removed
      if (backgroundMusicRef.current) {
        backgroundMusicRef.current.pause();
        backgroundMusicRef.current = null;
      }
      return;
    }

    // Create or update audio element for background music
    if (!backgroundMusicRef.current) {
      const audio = document.createElement('audio');
      audio.loop = true;
      audio.preload = 'auto';
      backgroundMusicRef.current = audio;
    }

    const audio = backgroundMusicRef.current;
    audio.src = config.backgroundMusic.url;
    
    // Set volume (0-1 range, config.backgroundMusic.volume is 0-100)
    audio.volume = (config.backgroundMusic.volume || 50) / 100;

    // Handle play/pause sync with video
    // Background music should play when video is playing, regardless of video mute state
    if (isPlaying) {
      audio.play().catch((err) => {
        console.warn('Background music play failed:', err);
      });
    } else {
      audio.pause();
    }

    return () => {
      // Cleanup on unmount
      if (backgroundMusicRef.current) {
        backgroundMusicRef.current.pause();
        backgroundMusicRef.current.src = '';
      }
    };
  }, [config.backgroundMusic, isPlaying]);

  // Handle background music volume and fade effects
  useEffect(() => {
    if (!backgroundMusicRef.current || !config.backgroundMusic) return;

    const audio = backgroundMusicRef.current;
    const musicConfig = config.backgroundMusic;
    const baseVolume = (musicConfig.volume || 50) / 100;

    // Calculate current volume with fade in/out
    let currentVolume = baseVolume;

    if (musicConfig.fadeIn && currentTime < 2) {
      // Fade in over first 2 seconds
      currentVolume = baseVolume * Math.min(currentTime / 2, 1);
    }

    if (musicConfig.fadeOut && duration > 0 && currentTime > duration - 2) {
      // Fade out over last 2 seconds
      const fadeOutStart = duration - 2;
      const fadeOutProgress = (currentTime - fadeOutStart) / 2;
      currentVolume = baseVolume * (1 - Math.min(fadeOutProgress, 1));
    }

    // Apply ducking if enabled (lower volume when videos have audio)
    if (musicConfig.ducking) {
      const duckAmount = (musicConfig.duckingAmount || 50) / 100;
      // For now, we'll apply ducking - in a real implementation, you'd detect video audio
      currentVolume = currentVolume * (1 - duckAmount * 0.5);
    }

    // Sync audio playback time with video timeline (loop the music)
    if (isPlaying && audio.duration > 0) {
      const targetTime = currentTime % audio.duration;
      if (Math.abs(audio.currentTime - targetTime) > 0.5) {
        audio.currentTime = targetTime;
      }
    }

    audio.volume = Math.max(0, Math.min(1, currentVolume));
  }, [config.backgroundMusic, currentTime, duration, isPlaying]);
  useEffect(() => {
    if (currentVideoIndex < 0) return;
    const currentRange = videoTimeRanges.find((r) => r.videoIndex === currentVideoIndex);
    if (!currentRange) return;
    
    videoRefs.current.forEach((video, id) => {
      const videoIndex = videosWithSrc.findIndex((v: VideoSource) => v.id === id);
      
      // Skip if video not found in videosWithSrc
      if (videoIndex === -1) {
        video.pause();
        return;
      }
      
      const videoSource = videosWithSrc[videoIndex];
      
      // Safety check: ensure videoSource exists
      if (!videoSource) {
        video.pause();
        return;
      }
      
      if (videoIndex === currentVideoIndex) {
        // Calculate the time within this video clip
        const timeInClip = currentTime - currentRange.start;
        const trimStart = videoSource.trimStart || 0;
        const targetTime = trimStart + timeInClip;
        
        // Seek to correct position if needed
        if (Math.abs(video.currentTime - targetTime) > 0.2) {
          video.currentTime = Math.min(targetTime, video.duration || Infinity);
        }
        
        if (isPlaying && video.paused) {
          video.play().catch(() => {
            // Autoplay might fail, ignore
          });
        } else if (!isPlaying && !video.paused) {
          video.pause();
        }
        video.muted = isMuted;
        // Apply per-video clip volume
        if (!isMuted) {
          video.volume = Math.min(1, Math.max(0, (videoSource.volume ?? 100) / 100));
        }
      } else {
        video.pause();
        // Reset to trim start or 0
        video.currentTime = videoSource.trimStart || 0;
      }
    });
  }, [isPlaying, currentVideoIndex, currentTime, isMuted, videosWithSrc, videoTimeRanges]);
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
  const handleFullscreen = useCallback(async () => {
    if (!containerRef.current) return;
    
    try {
      if (!document.fullscreenElement) {
        // Enter fullscreen
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        // Exit fullscreen
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch (error) {
      console.error('Fullscreen error:', error);
      // Fallback: try to exit if we're already in fullscreen
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
          setIsFullscreen(false);
        } catch (e) {
          console.error('Failed to exit fullscreen:', e);
        }
      }
    }
  }, []);
  
  // Listen for fullscreen changes
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);
    
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, []);
  // Helper: compute clamped position from client coords
  const calcTitlePos = useCallback((clientX: number, clientY: number) => {
    if (!containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.max(5, Math.min(95, x)),
      y: Math.max(2, Math.min(95, y)),
    };
  }, []);

  const handleTitleDragStart = useCallback((e: React.MouseEvent) => {
    if (!config.enableTitleDrag) return;
    e.preventDefault();
    setIsDraggingTitle(true);
  }, [config.enableTitleDrag]);

  const handleTitleTouchStart = useCallback((e: React.TouchEvent) => {
    if (!config.enableTitleDrag) return;
    e.preventDefault();
    setIsDraggingTitle(true);
  }, [config.enableTitleDrag]);

  const handleTitleDrag = useCallback((e: React.MouseEvent) => {
    if (!isDraggingTitle) return;
    const pos = calcTitlePos(e.clientX, e.clientY);
    if (pos) setLocalTitlePos(pos);
  }, [isDraggingTitle, calcTitlePos]);

  const handleTitleDragEnd = useCallback(() => {
    if (isDraggingTitle) {
      setIsDraggingTitle(false);
      onTitlePositionChange?.(localTitlePos.x, localTitlePos.y);
    }
  }, [isDraggingTitle, localTitlePos, onTitlePositionChange]);

  // Global mouse + touch listeners for drag (works even when pointer leaves the container)
  useEffect(() => {
    if (!isDraggingTitle) return;

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      const pos = calcTitlePos(e.clientX, e.clientY);
      if (pos) setLocalTitlePos(pos);
    };
    const handleTouchMove = (e: TouchEvent) => {
      // Prevent background / page scrolling while dragging
      e.preventDefault();
      const touch = e.touches[0];
      if (!touch) return;
      const pos = calcTitlePos(touch.clientX, touch.clientY);
      if (pos) setLocalTitlePos(pos);
    };
    const handleEnd = () => {
      setIsDraggingTitle(false);
      onTitlePositionChange?.(localTitlePos.x, localTitlePos.y);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: false });
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleEnd);
    window.addEventListener('touchcancel', handleEnd);

    // Prevent body scroll on iOS while dragging
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleEnd);
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    };
  }, [isDraggingTitle, localTitlePos, onTitlePositionChange, calcTitlePos]);

  // ── Video strip drag handlers (when enableVideoDrag is on for current video) ──
  const handleVideoStripDragStart = useCallback((e: React.MouseEvent) => {
    if (!videoStripDraggable || !currentVideo) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingVideo(true);
  }, [videoStripDraggable, currentVideo]);

  const handleVideoStripTouchStart = useCallback((e: React.TouchEvent) => {
    if (!videoStripDraggable || !currentVideo) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingVideo(true);
  }, [videoStripDraggable, currentVideo]);

  const handleVideoStripDrag = useCallback((e: React.MouseEvent) => {
    if (!isDraggingVideo) return;
    const pos = calcTitlePos(e.clientX, e.clientY);
    if (pos) setLocalVideoPos(pos);
  }, [isDraggingVideo, calcTitlePos]);

  const handleVideoStripDragEnd = useCallback(() => {
    if (isDraggingVideo && currentVideo && onVideoPositionChange) {
      setIsDraggingVideo(false);
      onVideoPositionChange(currentVideo.id, localVideoPos.x, localVideoPos.y);
    } else if (isDraggingVideo) {
      setIsDraggingVideo(false);
    }
  }, [isDraggingVideo, currentVideo, localVideoPos, onVideoPositionChange]);

  useEffect(() => {
    if (!isDraggingVideo) return;

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      const pos = calcTitlePos(e.clientX, e.clientY);
      if (pos) setLocalVideoPos(pos);
    };
    const handleTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const touch = e.touches[0];
      if (!touch) return;
      const pos = calcTitlePos(touch.clientX, touch.clientY);
      if (pos) setLocalVideoPos(pos);
    };
    const handleEnd = () => {
      if (currentVideo && onVideoPositionChange) {
        onVideoPositionChange(currentVideo.id, localVideoPos.x, localVideoPos.y);
      }
      setIsDraggingVideo(false);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: false });
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleEnd);
    window.addEventListener('touchcancel', handleEnd);
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleEnd);
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    };
  }, [isDraggingVideo, localVideoPos, currentVideo, onVideoPositionChange, calcTitlePos]);

  // ── Subtitle drag handlers ──
  const handleSubtitleDragStart = useCallback((e: React.MouseEvent) => {
    if (!config.subtitleSettings?.enableDrag) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingSubtitle(true);
  }, [config.subtitleSettings?.enableDrag]);

  const handleSubtitleTouchStart = useCallback((e: React.TouchEvent) => {
    if (!config.subtitleSettings?.enableDrag) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingSubtitle(true);
  }, [config.subtitleSettings?.enableDrag]);

  useEffect(() => {
    if (!isDraggingSubtitle) return;

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      const pos = calcTitlePos(e.clientX, e.clientY);
      if (pos) setSubtitlePos(pos);
    };
    const handleTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const touch = e.touches[0];
      if (!touch) return;
      const pos = calcTitlePos(touch.clientX, touch.clientY);
      if (pos) setSubtitlePos(pos);
    };
    const handleEnd = () => {
      setIsDraggingSubtitle(false);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: false });
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleEnd);
    window.addEventListener('touchcancel', handleEnd);
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleEnd);
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    };
  }, [isDraggingSubtitle, calcTitlePos]);

  // Create blob URLs for file uploads
  useEffect(() => {
    const urls: Record<string, string> = {};
    const newUrlSet = new Set<string>();

    config.videos.forEach((video: VideoSource) => {
      if (video.file) {
        try {
          const newUrl = URL.createObjectURL(video.file);
          urls[video.id] = newUrl;
          newUrlSet.add(newUrl);
        } catch (error) {
          console.error('Failed to create blob URL for video:', video.id, error);
        }
      }
    });

    const previousUrls = fileUrlsRef.current;
    fileUrlsRef.current = urls;
    setFileUrls(urls);

    // Revoke OLD URLs only after React has re-rendered with new URLs.
    // This prevents ERR_FILE_NOT_FOUND when video elements still reference old blob URLs.
    const toRevoke = Object.values(previousUrls).filter(
      (u) => u.startsWith('blob:') && !newUrlSet.has(u)
    );
    if (toRevoke.length > 0) {
      const id = setTimeout(() => {
        toRevoke.forEach((url) => {
          try {
            URL.revokeObjectURL(url);
          } catch {
            // Ignore
          }
        });
      }, 100);
      return () => clearTimeout(id);
    }
  }, [config.videos]);

  // Revoke all blob URLs on unmount only
  useEffect(() => {
    return () => {
      Object.values(fileUrlsRef.current).forEach((url) => {
        if (url?.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(url);
          } catch {
            // Ignore
          }
        }
      });
      fileUrlsRef.current = {};
    };
  }, []);
  const getVideoSrc = (video: VideoSource): string | undefined => {
    if (video.file) {
      const url = fileUrls[video.id];
      // Ensure blob URL is still valid
      if (url && url.startsWith('blob:')) {
        return url;
      }
      // If no URL yet, return undefined (will be set by useEffect)
      return undefined;
    }
    return video.link;
  };
  return (
    <>
    {/* CSS keyframes for per-video text animations */}
    <style>{`
      @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes fadeOut { from { opacity: 1; } to { opacity: 0; } }
      @keyframes fadeInRight { from { opacity: 0; transform: translateX(30px); } to { opacity: 1; transform: translateX(0); } }
      @keyframes fadeInLeft { from { opacity: 0; transform: translateX(-30px); } to { opacity: 1; transform: translateX(0); } }
      @keyframes fadeInUp { from { opacity: 0; transform: translateY(30px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes fadeInDown { from { opacity: 0; transform: translateY(-30px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
      @keyframes slideDown { from { transform: translateY(-100%); } to { transform: translateY(0); } }
      @keyframes slideInLeft { from { transform: translateX(-100%); } to { transform: translateX(0); } }
      @keyframes slideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
      @keyframes zoomIn { from { opacity: 0; transform: scale(0.5); } to { opacity: 1; transform: scale(1); } }
      @keyframes zoomOut { from { opacity: 0; transform: scale(1.5); } to { opacity: 1; transform: scale(1); } }
      @keyframes bounce { 0% { transform: translateY(-20px); opacity: 0; } 50% { transform: translateY(8px); } 100% { transform: translateY(0); opacity: 1; } }
      @keyframes pop { 0% { transform: scale(0); opacity: 0; } 70% { transform: scale(1.15); } 100% { transform: scale(1); opacity: 1; } }
    `}</style>
    <div className={`h-full flex flex-col bg-surface-darkest ${isMobile ? '' : 'pt-2 px-2'}`}>
      <div className={`flex-1 flex items-center justify-center min-h-0 ${isMobile ? '' : ''}`}>
        {videosWithSrc.length === 0 ? (
          <div className="w-full h-full min-h-0 flex items-center justify-center p-2">
            <div className="w-full h-full max-h-full aspect-[9/16] rounded-lg bg-zinc-900/20 border-2 border-dashed border-zinc-600 flex items-center justify-center">
              <span className="text-zinc-500 text-sm">Add videos to preview</span>
            </div>
          </div>
        ) : (
        <div 
          ref={containerRef}
          className={`w-full overflow-hidden relative ${isFullscreen ? '!w-screen !h-screen !max-h-screen !rounded-none' : ''} ${isMobile ? 'rounded-none' : 'rounded-lg aspect-[9/16]'}`}
          style={{ 
            backgroundColor: config.background, 
            maxHeight: isFullscreen ? '100vh' : (isMobile ? '100%' : 'calc(100% - 80px)'),
            height: isMobile && !isFullscreen ? '100%' : undefined,
            position: 'relative',
            ...(isFullscreen ? { width: '100vw', height: '100vh', aspectRatio: 'auto' } : {})
          }}
          onMouseMove={handleTitleDrag}
          onMouseUp={handleTitleDragEnd}
          onMouseLeave={handleTitleDragEnd}
        >
          {/* Draggable title: only when no per-video overlay (no videos) so we don't duplicate; when videos exist, title is shown inside the overlay above the ranking */}
          {config.title && !(currentVideoIndex >= 0 && videosWithSrc.length > 0) && (
            <div
              className={`absolute px-2 z-10 ${config.enableTitleDrag ? 'cursor-move' : ''} ${isDraggingTitle ? 'select-none' : ''}`}
              style={{
                left: `${localTitlePos.x}%`,
                top: `${localTitlePos.y}%`,
                transform: 'translate(-50%, -50%)',
                fontFamily: textFormat.fontFamily,
                fontSize: `${config.titleFontSize ?? 32}px`,
                fontWeight: textFormat.bold ? 'bold' : 'normal',
                fontStyle: textFormat.italic ? 'italic' : 'normal',
                color: textFormat.color,
                textAlign: textFormat.alignment,
                whiteSpace: 'pre-wrap',
                lineHeight: 1.3,
                WebkitTextStroke: config.titleStroke > 0
                  ? `${config.titleStroke}px ${config.titleStrokeColor}`
                  : undefined,
                paintOrder: config.titleStroke > 0 ? 'stroke fill' : undefined,
                touchAction: config.enableTitleDrag ? 'none' : undefined,
              }}
              onMouseDown={handleTitleDragStart}
              onTouchStart={handleTitleTouchStart}
            >
              {config.enableTitleDrag && (
                <Move size={12} className="absolute -top-4 left-1/2 -translate-x-1/2 text-white/50" />
              )}
              {config.title}
            </div>
          )}
          <div 
            className={`bg-zinc-900/80 overflow-hidden z-0 ${videoStripDraggable ? 'cursor-move' : ''} ${isDraggingVideo ? 'select-none' : ''}`}
            style={
              videoStripDraggable
                ? {
                    position: 'absolute',
                    left: `${localVideoPos.x}%`,
                    top: `${localVideoPos.y}%`,
                    transform: 'translate(-50%, -50%)',
                    width: '100%',
                    height: `${config.videoHeight}%`,
                  }
                : {
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: `${config.videoHeight}%`,
                  }
            }
            onMouseDown={handleVideoStripDragStart}
            onTouchStart={handleVideoStripTouchStart}
            onMouseMove={handleVideoStripDrag}
            onMouseUp={handleVideoStripDragEnd}
            onMouseLeave={handleVideoStripDragEnd}
          >
              {videosWithSrc.map((video: VideoSource, index: number) => {
                const src = getVideoSrc(video);
                if (!src) {
                  // If file is still loading, show placeholder
                  if (video.file) {
                    return (
                      <div
                        key={video.id}
                        className="absolute inset-0 flex items-center justify-center bg-zinc-800/30"
                      >
                        <div className="text-zinc-500 text-sm">Loading video...</div>
                      </div>
                    );
                  }
                  return null;
                }
                
                // Check if this is a link (not a file) - these can't be displayed directly
                const isLink = video.link && !video.file;
                if (isLink) {
                  // Show placeholder for link videos since they can't be displayed directly
                  return (
                    <div
                      key={video.id}
                      className="absolute inset-0 flex items-center justify-center bg-zinc-800/50"
                      style={{
                        opacity: currentVideoIndex === index ? 1 : 0,
                        zIndex: currentVideoIndex === index ? 10 : 0,
                        transition: 'opacity 0.3s ease',
                      }}
                    >
                      <div className="text-center p-6">
                        <div className="w-16 h-16 rounded-full bg-blue-500/20 flex items-center justify-center mx-auto mb-4">
                          <Play size={32} className="text-blue-400" />
                        </div>
                        <p className="text-white font-medium mb-2">Video Link Added</p>
                        <p className="text-zinc-400 text-xs mb-3 max-w-xs">
                          {video.link?.includes('tiktok.com') && 'TikTok'}
                          {video.link?.includes('instagram.com') && 'Instagram'}
                          {video.link?.includes('youtube.com') || video.link?.includes('youtu.be') ? 'YouTube' : ''}
                        </p>
                        <p className="text-zinc-500 text-xs">
                          Download and upload as file to preview
                        </p>
                      </div>
                    </div>
                  );
                }
                
                // Determine opacity and transforms based on transition
                let opacity = 0;
                let transform = '';
                let clipPath = '';
                let filter = '';
                let zIndex = index;
                
                if (transitionState.inTransition) {
                  const { fromVideoIndex, toVideoIndex, progress } = transitionState;
                  
                  if (index === fromVideoIndex || index === toVideoIndex) {
                    const isFrom = index === fromVideoIndex;
                    
                    switch (config.transitionSettings.type) {
                      case 'fade':
                        opacity = getFadeOpacity(progress, isFrom);
                        break;
                      case 'wipe-left':
                      case 'wipe-right':
                      case 'wipe-up':
                      case 'wipe-down': {
                        const direction = config.transitionSettings.type.split('-')[1] as 'left' | 'right' | 'up' | 'down';
                        opacity = isFrom ? 1 : 1;
                        clipPath = getWipeClipPath(progress, direction, 100, 100, isFrom);
                        zIndex = isFrom ? 1 : 2;
                        break;
                      }
                      case 'slide-left':
                      case 'slide-right': {
                        const direction = config.transitionSettings.type.split('-')[1] as 'left' | 'right';
                        const { translateX, translateY } = getSlideTransform(progress, direction, isFrom);
                        opacity = 1;
                        transform = `translate(${translateX}%, ${translateY}%)`;
                        zIndex = isFrom ? 1 : 2;
                        break;
                      }
                      case 'zoom-in':
                      case 'zoom-out': {
                        const type = config.transitionSettings.type.split('-')[1] as 'in' | 'out';
                        const scale = getZoomScale(progress, type, isFrom);
                        opacity = 1;
                        transform = `scale(${scale})`;
                        zIndex = isFrom ? 1 : 2;
                        break;
                      }
                      case 'blur': {
                        const blur = getBlurAmount(progress, isFrom);
                        opacity = 1;
                        filter = `blur(${blur}px)`;
                        zIndex = isFrom ? 1 : 2;
                        break;
                      }
                      case 'glitch': {
                        const jitter = Math.sin(progress * Math.PI * 10) * (1 - progress) * 2;
                        opacity = 1 - progress * 0.3;
                        transform = `translateX(${jitter}px)`;
                        zIndex = isFrom ? 1 : 2;
                        break;
                      }
                      case 'rotate': {
                        const angle = progress * 360;
                        opacity = 1;
                        transform = `rotate(${isFrom ? -angle : angle}deg)`;
                        zIndex = isFrom ? 1 : 2;
                        break;
                      }
                      case 'cube': {
                        const scale = 1 - Math.sin(progress * Math.PI) * 0.3;
                        opacity = Math.sin(progress * Math.PI);
                        transform = `scaleX(${scale})`;
                        zIndex = isFrom ? 1 : 2;
                        break;
                      }
                      case 'none':
                      default:
                        opacity = index === currentVideoIndex ? 1 : 0;
                        break;
                    }
                  }
                } else {
                  // Normal playback - no transition
                  opacity = index === currentVideoIndex ? 1 : 0;
                }
                
                // Get CSS-compatible timing function
                const cssTimingFunction = getCSSTimingFunction(config.transitionSettings.timingFunction);
                
                const isExternalUrl = src && (src.startsWith('http://') || src.startsWith('https://'));
                
                // ── Per-video appearance filters ──
                const app = video.appearance;
                const videoFilters = [
                  filter,
                  app?.brightness != null && app.brightness !== 100 ? `brightness(${app.brightness / 100})` : '',
                  app?.contrast != null && app.contrast !== 100 ? `contrast(${app.contrast / 100})` : '',
                  app?.saturation != null && app.saturation !== 100 ? `saturate(${app.saturation / 100})` : '',
                ].filter(Boolean).join(' ') || undefined;

                const videoOpacity = (app?.opacity != null ? app.opacity / 100 : 1) * opacity;

                // ── Per-video crop ──
                const cv = video.cropEnabled && video.cropValues ? video.cropValues : null;
                const cropClip = cv ? `inset(${cv.top}% ${cv.right}% ${cv.bottom}% ${cv.left}%)` : '';
                const combinedClipPath = [clipPath, cropClip].filter(Boolean).join(' ') || undefined;

                const isCurrentVid = index === currentVideoIndex;
                // Ensure current video's layer sits above ranking graphic (z-30)
                const layerZ = isCurrentVid ? 35 : zIndex;

                return (
                  <div
                    key={video.id}
                    className="absolute inset-0"
                    style={{
                      zIndex: layerZ,
                      opacity: opacity > 0 ? 1 : 0,
                      pointerEvents: videoStripDraggable ? 'none' : 'auto',
                    }}
                  >
                    {/* Video element */}
                    <video
                      ref={(el) => {
                        if (el) videoRefs.current.set(video.id, el);
                      }}
                      src={src}
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{
                        opacity: videoOpacity,
                        transform,
                        clipPath: combinedClipPath,
                        filter: videoFilters,
                        transition: transitionState.inTransition 
                          ? `opacity ${config.transitionSettings.duration}s ${cssTimingFunction}, transform ${config.transitionSettings.duration}s ${cssTimingFunction}, filter ${config.transitionSettings.duration}s ${cssTimingFunction}`
                          : 'opacity 0.3s ease-in-out',
                      }}
                      loop
                      muted={isMuted}
                      playsInline
                      crossOrigin={isExternalUrl ? "anonymous" : undefined}
                      preload="metadata"
                      onLoadedMetadata={(e) => {
                        // Apply per-video volume
                        const el = e.currentTarget;
                        el.volume = Math.min(1, (video.volume ?? 100) / 100);
                      }}
                      onError={(e) => {
                        console.warn('Video failed to load:', src, e);
                        if (e.currentTarget) {
                          e.currentTarget.style.display = 'none';
                        }
                      }}
                    />

                    {/* Per-video border */}
                    {isCurrentVid && app?.borderColor && (
                      <div
                        className="absolute inset-0 pointer-events-none z-10"
                        style={{
                          border: `${app.borderWidth || 2}px solid ${app.borderColor}`,
                        }}
                      />
                    )}
                  </div>
                );
              })}
          </div>

          {/* Ranking overlay: all numbers always visible (top to bottom); title only when that video is playing */}
              {videosWithSrc.length > 0 && (() => {
                const defaultNumApp = { font: 'Archivo Black', bold: true, color: '#ffffff', strokeWidth: 1, strokeColor: '#000000', fontSize: 28 };
                const numApp = (videosWithSrc[0] as VideoSource).numberAppearance || defaultNumApp;
                return (
                  <div
                    className="absolute top-0 left-0 right-0 pointer-events-none z-50 flex flex-col items-start"
                    style={{ background: 'transparent', padding: 0 }}
                  >
                    {config.title && (
                      <div
                        className="w-full flex justify-center pt-4 pb-1 px-3"
                        style={{
                          background: 'transparent',
                        }}
                      >
                        <div
                          style={{
                            fontFamily: textFormat.fontFamily,
                            fontSize: `${config.titleFontSize ?? 32}px`,
                            fontWeight: textFormat.bold ? 'bold' : 'normal',
                            fontStyle: textFormat.italic ? 'italic' : 'normal',
                            color: textFormat.color,
                            textAlign: 'center',
                            whiteSpace: 'pre-wrap',
                            lineHeight: 1.3,
                            WebkitTextStroke: config.titleStroke > 0 ? `${config.titleStroke}px ${config.titleStrokeColor}` : undefined,
                            paintOrder: config.titleStroke > 0 ? 'stroke fill' : undefined,
                            textShadow: '0 1px 3px rgba(0,0,0,0.8), 0 2px 6px rgba(0,0,0,0.5)',
                          }}
                        >
                          {config.title}
                        </div>
                      </div>
                    )}
                    {/* Numbers 1..N always visible; title shown when that video plays and remains after it finishes */}
                    <div className="flex flex-col gap-1 pl-3 pr-3 pt-0.5" style={{ background: 'transparent' }}>
                      {videosWithSrc.map((video: VideoSource, index: number) => {
                        const rank = index + 1;
                        const tov = video.titleOverlay;
                        const isCurrent = currentVideoIndex === index;
                        const rangeForVideo = videoTimeRanges.find((r) => r.videoIndex === index);
                        const hasPlayed = rangeForVideo ? currentTime >= rangeForVideo.end : false;
                        // Only show title when playing that video or after it has finished (not before first play)
                        const showTitle = ((isCurrent && isPlaying) || hasPlayed) && tov?.text;
                        const textAnimType = video.textAnimation || 'none';
                        const textAnimDuration = video.textAnimationDuration ?? 1.0;
                        const textAnimDelay = video.textAnimationDelay ?? 0.0;
                        const animStyle: React.CSSProperties = isCurrent && textAnimType !== 'none' ? {
                          animationDuration: `${textAnimDuration}s`,
                          animationDelay: `${textAnimDelay}s`,
                          animationFillMode: 'both',
                          animationTimingFunction: 'ease-out',
                          animationName: (() => {
                            const nameMap: Record<string, string> = {
                              'fade': 'fadeIn', 'fade-out': 'fadeOut', 'fade-in-right': 'fadeInRight',
                              'fade-in-left': 'fadeInLeft', 'fade-in-up': 'fadeInUp', 'fade-in-down': 'fadeInDown',
                              'slide-up': 'slideUp', 'slide-down': 'slideDown', 'slide-left': 'slideInLeft',
                              'slide-right': 'slideInRight', 'zoom-in': 'zoomIn', 'zoom-out': 'zoomOut',
                              'bounce': 'bounce', 'pop': 'pop', 'typewriter': 'fadeIn',
                            };
                            return nameMap[textAnimType] || 'fadeIn';
                          })(),
                        } : {};
                        const sizePx = (tov?.fontSize ?? (video.numberAppearance as { fontSize?: number } | undefined)?.fontSize ?? 28) * 0.5;
                        return (
                          <div
                            key={video.id}
                            className="flex items-center gap-2 min-h-[1.5em]"
                            style={{ background: 'transparent', ...animStyle }}
                          >
                            <span
                              style={{
                                fontFamily: numApp.font,
                                fontWeight: numApp.bold ? 'bold' : 'normal',
                                fontSize: `${sizePx}px`,
                                color: numApp.color,
                                WebkitTextStroke: numApp.strokeWidth > 0 ? `${numApp.strokeWidth}px ${numApp.strokeColor}` : undefined,
                                paintOrder: numApp.strokeWidth > 0 ? 'stroke fill' : undefined,
                                lineHeight: 1,
                                textShadow: '0 1px 3px rgba(0,0,0,0.8), 0 2px 6px rgba(0,0,0,0.5)',
                                flexShrink: 0,
                              }}
                            >
                              {rank}.
                            </span>
                            {showTitle ? (
                              <span
                                className="min-w-0"
                                style={{
                                  fontFamily: tov!.fontFamily || 'Arial',
                                  fontWeight: tov!.bold ? 'bold' : 'normal',
                                  fontSize: `${sizePx}px`,
                                  color: tov!.color,
                                  WebkitTextStroke: tov!.strokeWidth && tov!.strokeWidth > 0 ? `${tov!.strokeWidth}px ${tov!.strokeColor || '#000000'}` : undefined,
                                  paintOrder: tov!.strokeWidth && tov!.strokeWidth > 0 ? 'stroke fill' : undefined,
                                  whiteSpace: 'pre-wrap',
                                  lineHeight: 1.3,
                                  textShadow: '0 1px 3px rgba(0,0,0,0.8), 0 2px 4px rgba(0,0,0,0.5)',
                                }}
                              >
                                {tov!.text}
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {config.captionsEnabled && videosWithSrc.length > 0 && currentVideoIndex >= 0 && (() => {
                const sub = config.subtitleSettings;
                const isDragMode = sub?.enableDrag;
                const subtitleStyle: React.CSSProperties = {
                  fontFamily: sub?.font || 'Arial',
                  fontSize: `${(sub?.fontSize || 14) * 0.5}px`,
                  fontWeight: sub?.fontBold ? 'bold' : 'normal',
                  color: sub?.color || '#ffffff',
                  backgroundColor: sub?.bgColor && sub.bgColor !== 'transparent' ? sub.bgColor + 'b3' : 'rgba(0,0,0,0.7)',
                  WebkitTextStroke: sub?.strokeSize && sub.strokeSize > 0
                    ? `${sub.strokeSize}px ${sub.strokeColor || '#000000'}`
                    : undefined,
                  paintOrder: sub?.strokeSize && sub.strokeSize > 0 ? 'stroke fill' : undefined,
                };

                if (isDragMode) {
                  return (
                    <div
                      className={`absolute z-10 px-3 py-1 rounded ${isDraggingSubtitle ? 'select-none' : ''} cursor-move`}
                      style={{
                        left: `${subtitlePos.x}%`,
                        top: `${subtitlePos.y}%`,
                        transform: 'translate(-50%, -50%)',
                        touchAction: 'none',
                        ...subtitleStyle,
                      }}
                      onMouseDown={handleSubtitleDragStart}
                      onTouchStart={handleSubtitleTouchStart}
                    >
                      Video {currentVideoIndex + 1} of {videosWithSrc.length}
                    </div>
                  );
                }

                const posMap: Record<string, string> = { top: 'top-4', center: 'top-1/2 -translate-y-1/2', bottom: 'bottom-4' };
                const posClass = sub?.position ? posMap[sub.position] || 'bottom-4' : 'bottom-4';
                return (
                  <div className={`absolute ${posClass} left-0 right-0 text-center px-4 z-10`}>
                    <span
                      className="inline-block px-3 py-1 rounded"
                      style={subtitleStyle}
                    >
                      Video {currentVideoIndex + 1} of {videosWithSrc.length}
                    </span>
                  </div>
                );
              })()}
            
            {/* Render ranking graphics */}
            {config.rankingGraphic && currentVideoIndex >= 0 && (
              <RankingGraphicDisplay
                rank={currentVideoIndex + 1}
                graphic={config.rankingGraphic}
              />
            )}
            
            {/* Video controller: same for all videos, separate from drag-and-drop; always on top */}
            {isFullscreen && (
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 via-black/60 to-transparent p-4 z-[100]">
                <div className="flex items-center justify-center gap-4">
                  <button
                    onClick={onPlayPause}
                    className="w-12 h-12 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors backdrop-blur-sm"
                    type="button"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause size={24} /> : <Play size={24} />}
                  </button>
                  <button
                    onClick={() => setIsMuted(!isMuted)}
                    className="w-12 h-12 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors backdrop-blur-sm"
                    type="button"
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
                  </button>
                  <button 
                    onClick={handleFullscreen}
                    className="w-12 h-12 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors backdrop-blur-sm" 
                    type="button"
                    aria-label="Exit fullscreen"
                  >
                    <Minimize2 size={24} />
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-center">
                  <span className="text-white text-sm font-medium">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>
                <div
                  className="mt-3 h-1.5 bg-white/20 rounded-full cursor-pointer"
                  onClick={handleProgressClick}
                >
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all"
                    style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
                  />
                </div>
              </div>
            )}

            {/* ── Mobile: overlay controls at bottom of video (always above video/overlay) ── */}
            {isMobile && !isFullscreen && (
              <div className="absolute bottom-0 left-0 right-0 z-[100] bg-black/50 backdrop-blur-sm">
                <div className="flex items-center gap-3 px-3 py-2">
                  <button type="button" onClick={onPlayPause} className="text-white active:text-blue-400 transition-colors">
                    {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                  </button>
                  <span className="text-xs text-white/80 tabular-nums">{formatTime(currentTime)}</span>
                  <button type="button" onClick={() => setIsMuted(!isMuted)} className="text-white active:text-blue-400 transition-colors">
                    {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  </button>
                  <button type="button" onClick={handleFullscreen} className="text-white active:text-blue-400 transition-colors">
                    <Maximize2 size={18} />
                  </button>
                  <span className="text-xs text-white/60 tabular-nums ml-auto">{formatTime(duration)}</span>
                </div>
                <div
                  className="h-1 bg-white/20 cursor-pointer"
                  onClick={handleProgressClick}
                >
                  <div
                    className="h-full bg-blue-500 transition-[width] duration-100"
                    style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
                  />
                </div>
              </div>
            )}
        </div>
        )}
      </div>
      {/* ── Desktop: controls below video ── */}
      {!isMobile && (
        <div className="mt-2 space-y-1.5">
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
            <button 
              onClick={handleFullscreen}
              className="w-8 h-8 flex items-center justify-center text-white hover:text-blue-400 transition-colors" 
              type="button"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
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
      )}
    </div>
    </>
  );
};