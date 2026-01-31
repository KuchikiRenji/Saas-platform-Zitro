import { useCallback, useEffect } from 'react';
import { RefObject } from 'react';
import { AutoClippingState } from './useAutoClippingState';
import { GeneratedClip } from './clipHelpers';
import { downloadBlob, generateFilename, drawVideoToCanvas } from '../../../utils/videoExport';

interface UseAutoClippingPreviewProps {
  state: AutoClippingState;
  updateState: (updates: Partial<AutoClippingState>) => void;
  previewVideoRef: RefObject<HTMLVideoElement>;
}

/**
 * Get a supported MediaRecorder mimeType
 */
const getSupportedMimeType = (): string => {
  const types = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  
  for (const type of types) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  
  return 'video/webm'; // Fallback
};

/**
 * Wait for video to be ready for playback
 */
const waitForVideoReady = (video: HTMLVideoElement, timeoutMs = 30000): Promise<void> => {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('Video load timeout'));
    }, timeoutMs);

    const cleanup = () => {
      clearTimeout(timeout);
      video.removeEventListener('canplaythrough', onReady);
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onError);
    };

    const onReady = () => {
      cleanup();
      resolve();
    };

    const onLoaded = () => {
      // If canplaythrough already fired or video is ready
      if (video.readyState >= 3) {
        cleanup();
        resolve();
      }
    };

    const onError = () => {
      cleanup();
      reject(new Error('Video failed to load'));
    };

    // Check if already ready
    if (video.readyState >= 3) {
      clearTimeout(timeout);
      resolve();
      return;
    }

    video.addEventListener('canplaythrough', onReady);
    video.addEventListener('loadeddata', onLoaded);
    video.addEventListener('error', onError);
    video.load();
  });
};

/**
 * Wait for video to seek to target time
 */
const waitForSeek = (video: HTMLVideoElement, targetTime: number, timeoutMs = 10000): Promise<void> => {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      video.removeEventListener('seeked', onSeeked);
      reject(new Error('Seek timeout'));
    }, timeoutMs);

    const onSeeked = () => {
      clearTimeout(timeout);
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };

    // Check if already at target
    if (Math.abs(video.currentTime - targetTime) < 0.1) {
      clearTimeout(timeout);
      resolve();
      return;
    }

    video.addEventListener('seeked', onSeeked);
    video.currentTime = targetTime;
  });
};

export const useAutoClippingPreview = ({
  state,
  updateState,
  previewVideoRef,
}: UseAutoClippingPreviewProps) => {
  
  // Handle preview playback time tracking
  useEffect(() => {
    const video = previewVideoRef.current;
    if (!video || !state.previewClip) return;

    const handleTimeUpdate = () => {
      const clip = state.previewClip;
      if (!clip) return;
      
      updateState({
        currentTime: video.currentTime - clip.startTimeSeconds,
      });
      
      if (video.currentTime >= clip.endTimeSeconds) {
        video.pause();
        video.currentTime = clip.startTimeSeconds;
        updateState({ isPlaying: false });
      }
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    return () => video.removeEventListener('timeupdate', handleTimeUpdate);
  }, [state.previewClip, previewVideoRef, updateState]);

  const handlePreviewClip = useCallback((clip: GeneratedClip) => {
    updateState({
      previewClip: clip,
      currentTime: 0,
      isPlaying: false,
    });
    
    const video = previewVideoRef.current;
    if (video && state.uploadedVideoUrl) {
      video.currentTime = clip.startTimeSeconds;
    }
  }, [state.uploadedVideoUrl, previewVideoRef, updateState]);

  const handlePlayPausePreview = useCallback(() => {
    const video = previewVideoRef.current;
    if (!video || !state.previewClip) return;

    if (state.isPlaying) {
      video.pause();
    } else {
      if (video.currentTime >= state.previewClip.endTimeSeconds) {
        video.currentTime = state.previewClip.startTimeSeconds;
      }
      video.play().catch(err => {
        console.error('Failed to play video:', err);
      });
    }
    updateState({ isPlaying: !state.isPlaying });
  }, [state.isPlaying, state.previewClip, previewVideoRef, updateState]);

  /**
   * Extract a clip from the video using canvas + MediaRecorder
   * This creates a new video file containing only the specified time range
   */
  const extractClip = useCallback(async (clip: GeneratedClip): Promise<Blob | null> => {
    if (!state.uploadedVideoUrl) {
      console.error('No video URL available for extraction');
      return null;
    }

    let video: HTMLVideoElement | null = null;
    let audioCtx: AudioContext | null = null;
    let mediaRecorder: MediaRecorder | null = null;

    try {
      // Create video element for extraction
      video = document.createElement('video');
      video.src = state.uploadedVideoUrl;
      video.muted = false; // Need audio
      video.playsInline = true;
      video.preload = 'auto';

      console.log(`📹 Extracting clip: ${clip.startTimeSeconds}s - ${clip.endTimeSeconds}s`);

      // Wait for video to be ready
      await waitForVideoReady(video);
      console.log('✅ Video loaded for extraction');

      // Create canvas for video frames
      const canvas = document.createElement('canvas');
      
      // Use original video dimensions or default to 1080x1920
      const videoAspect = video.videoWidth / video.videoHeight;
      if (videoAspect > 1) {
        // Landscape video
        canvas.width = Math.min(video.videoWidth, 1920);
        canvas.height = Math.round(canvas.width / videoAspect);
      } else {
        // Portrait or square video
        canvas.height = Math.min(video.videoHeight, 1920);
        canvas.width = Math.round(canvas.height * videoAspect);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Failed to get canvas context');
      }

      // Set up audio capture
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      const source = audioCtx.createMediaElementSource(video);
      source.connect(dest);
      source.connect(audioCtx.destination); // Also play to speakers

      // Create combined stream
      const videoStream = canvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...dest.stream.getAudioTracks()
      ]);

      // Create MediaRecorder with supported format
      const mimeType = getSupportedMimeType();
      console.log(`📼 Using mimeType: ${mimeType}`);
      
      mediaRecorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 8000000
      });

      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      // Seek to start position
      await waitForSeek(video, clip.startTimeSeconds);
      console.log(`✅ Seeked to ${clip.startTimeSeconds}s`);

      // Start recording
      return new Promise<Blob | null>((resolve, reject) => {
        if (!mediaRecorder || !video || !ctx) {
          reject(new Error('Recording components not initialized'));
          return;
        }

        const recordingTimeout = setTimeout(() => {
          console.warn('⚠️ Recording timeout, stopping...');
          if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
        }, (clip.endTimeSeconds - clip.startTimeSeconds + 5) * 1000);

        mediaRecorder.onstop = () => {
          clearTimeout(recordingTimeout);
          console.log(`✅ Recording stopped, ${chunks.length} chunks collected`);
          
          if (chunks.length === 0) {
            resolve(null);
            return;
          }
          
          const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
          console.log(`✅ Clip extracted: ${(blob.size / 1024 / 1024).toFixed(2)} MB`);
          
          // Cleanup
          if (audioCtx) {
            audioCtx.close().catch(() => {});
          }
          if (video) {
            video.pause();
            video.src = '';
          }
          
          resolve(blob);
        };

        mediaRecorder.onerror = (e) => {
          clearTimeout(recordingTimeout);
          console.error('MediaRecorder error:', e);
          reject(new Error('Recording failed'));
        };

        // Start playback and recording
        video.play()
          .then(() => {
            console.log('▶️ Video playback started');
            mediaRecorder!.start(100); // Collect data every 100ms
            
            // Render frames to canvas
            const renderFrame = () => {
              if (!video || !ctx || !mediaRecorder) return;
              
              if (video.currentTime >= clip.endTimeSeconds || video.ended || video.paused) {
                console.log(`⏹️ Stopping at ${video.currentTime}s`);
                if (mediaRecorder.state !== 'inactive') {
                  mediaRecorder.stop();
                }
                video.pause();
                return;
              }
              
              // Draw current frame to canvas
              drawVideoToCanvas(ctx, video, canvas.width, canvas.height);
              requestAnimationFrame(renderFrame);
            };
            
            renderFrame();
          })
          .catch((err) => {
            clearTimeout(recordingTimeout);
            console.error('Failed to play video for extraction:', err);
            reject(err);
          });
      });

    } catch (error) {
      console.error('Clip extraction failed:', error);
      
      // Cleanup on error
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      if (video) {
        video.pause();
        video.src = '';
      }
      
      return null;
    }
  }, [state.uploadedVideoUrl]);

  const handleDownloadSelected = useCallback(async () => {
    if (state.selectedClips.size === 0) {
      console.warn('No clips selected for download');
      return;
    }

    updateState({ isExtracting: true, extractionProgress: 0 });

    const clipsToDownload = state.generatedClips.filter(c => state.selectedClips.has(c.id));
    console.log(`📥 Downloading ${clipsToDownload.length} clips...`);

    let completed = 0;
    let failed = 0;

    for (const clip of clipsToDownload) {
      try {
        console.log(`📹 Extracting clip: ${clip.title}`);
        const blob = await extractClip(clip);
        
        if (blob) {
          const extension = blob.type.includes('mp4') ? 'mp4' : 'webm';
          downloadBlob(blob, generateFilename(`viral_clip_${clip.id}`, extension));
          console.log(`✅ Downloaded: ${clip.title}`);
        } else {
          console.warn(`⚠️ Failed to extract: ${clip.title}`);
          failed++;
        }
      } catch (error) {
        console.error(`❌ Error extracting ${clip.title}:`, error);
        failed++;
      }
      
      completed++;
      updateState({ extractionProgress: (completed / clipsToDownload.length) * 100 });
    }

    updateState({ isExtracting: false });
    
    if (failed > 0) {
      console.warn(`⚠️ ${failed} of ${clipsToDownload.length} clips failed to download`);
    }
  }, [state.selectedClips, state.generatedClips, extractClip, updateState]);

  const handleProgressClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!state.previewClip) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(1, x / rect.width));
    const clipDuration = state.previewClip.endTimeSeconds - state.previewClip.startTimeSeconds;
    const newTime = percentage * clipDuration;

    updateState({ currentTime: newTime });

    const video = previewVideoRef.current;
    if (video) {
      video.currentTime = state.previewClip.startTimeSeconds + newTime;
    }
  }, [state.previewClip, previewVideoRef, updateState]);

  return {
    handlePreviewClip,
    handlePlayPausePreview,
    handleDownloadSelected,
    handleProgressClick,
    extractClip,
  };
};







