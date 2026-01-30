import { useCallback } from 'react';
import { RefObject } from 'react';
import { AutoClippingState } from './useAutoClippingState';
import { usePaywall } from '../../../hooks/usePaywall';
import { TIMING } from '../../../constants/timing';
import { transcriptionService } from '../../../services/api/transcriptionService';
import { clipReasoningService } from '../../../services/api/clipReasoningService';
import { ffmpegEngine } from '../../../lib/ffmpegEngine';
import {
  generateClipsFromAudio,
  generateFallbackClipsForFile,
  GeneratedClip,
} from './clipHelpers';

/**
 * Download video from YouTube, TikTok, or Instagram URL using the server-side endpoint.
 * Returns a File object that can be used like a local upload.
 */
const downloadVideoFromUrl = async (
  url: string,
  onProgress?: (message: string) => void
): Promise<File> => {
  onProgress?.('Connecting to server...');
  
  const response = await fetch('/api/download-video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const message = data.error || 'Failed to download video';
    const detail = data.details && typeof data.details === 'string'
      ? data.details.replace(/\s+/g, ' ').slice(0, 200)
      : '';
    throw new Error(detail ? `${message}. ${detail}` : message);
  }

  const data: { url?: string } = await response.json();
  if (!data.url) {
    throw new Error('Download did not return a video URL');
  }

  onProgress?.('Fetching video file...');
  
  // Fetch the video from the returned URL
  const fileResponse = await fetch(data.url);
  if (!fileResponse.ok) {
    throw new Error('Failed to load downloaded video');
  }

  const blob = await fileResponse.blob();
  const fileName = 'video_from_link.mp4';
  return new File([blob], fileName, { type: 'video/mp4' });
};

interface UseAutoClippingUploadProps {
  state: AutoClippingState;
  updateState: (updates: Partial<AutoClippingState>) => void;
  videoRef: RefObject<HTMLVideoElement>;
  onAnalysisComplete: (clips: GeneratedClip[]) => void;
}

export const useAutoClippingUpload = ({
  state,
  updateState,
  videoRef,
  onAnalysisComplete,
}: UseAutoClippingUploadProps) => {
  const { requireSubscription } = usePaywall();
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    updateState({ isDragging: true });
  }, [updateState]);

  const handleDragLeave = useCallback(() => {
    updateState({ isDragging: false });
  }, [updateState]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    updateState({ isDragging: false });
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('video/')) {
      updateState({ uploadedFile: file });
    }
  }, [updateState]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      updateState({ uploadedFile: file });
    }
  }, [updateState]);

  const handleVideoLoaded = useCallback(() => {
  }, []);

  const performAnalysis = useCallback(async () => {
    console.log('🎬 Starting auto-clipping analysis...', {
      hasFile: !!state.uploadedFile,
      hasLink: !!state.videoLink,
      link: state.videoLink || '(none)',
    });

    if (!state.uploadedFile && !state.videoLink) {
      console.log('❌ No file or link provided, aborting');
      return;
    }

    // Check subscription - this will show paywall if needed
    const hasSubscription = requireSubscription('Auto Clipping');
    console.log('🔐 Subscription check result:', hasSubscription);
    if (!hasSubscription) {
      console.log('❌ Subscription required, showing paywall');
      return;
    }
    
    updateState({ isAnalyzing: true, analysisProgress: 5, downloadError: null });
    
    // Declare videoFile outside try block so catch can access it
    let videoFile: File | null = state.uploadedFile;
    
    try {
      let clips: GeneratedClip[] = [];

      // If we have a URL but no file, download the video first
      if (!videoFile && state.videoLink) {
        updateState({ isDownloading: true, analysisProgress: 5 });
        try {
          console.log('📥 Downloading video from URL:', state.videoLink);
          videoFile = await downloadVideoFromUrl(state.videoLink, (msg) => {
            console.log('📥 Download progress:', msg);
          });
          console.log('✅ Video downloaded successfully:', videoFile.name, videoFile.size);
          
          // Update state with the downloaded file so it can be used for preview
          updateState({ 
            uploadedFile: videoFile, 
            isDownloading: false,
            analysisProgress: 15 
          });
          
          // Wait a moment for the video element to load
          await new Promise(resolve => setTimeout(resolve, 500));
        } catch (downloadError) {
          console.error('❌ Video download failed:', downloadError);
          updateState({ 
            isDownloading: false, 
            isAnalyzing: false,
            analysisProgress: 0,
            downloadError: downloadError instanceof Error 
              ? downloadError.message 
              : 'Failed to download video. Please try uploading the file manually.'
          });
          return;
        }
      }

      if (videoFile) {
        // Advanced AI Analysis Flow
        updateState({ analysisProgress: 20 });
        
        // 1. Extract Audio
        await ffmpegEngine.load();
        updateState({ analysisProgress: 30 });
        const audioBlob = await ffmpegEngine.extractAudio(videoFile);
        if (!audioBlob) throw new Error('Failed to extract audio');
        
        updateState({ analysisProgress: 45 });
        const audioFile = new File([audioBlob], 'audio.mp3', { type: 'audio/mpeg' });
        
        // 2. Transcribe
        const transcription = await transcriptionService.transcribe(audioFile);
        updateState({ analysisProgress: 70 });
        
        // 3. Find Viral Moments using LLM
        const duration = videoRef.current?.duration || 0;
        const viralMoments = await clipReasoningService.findViralMoments(transcription.text, duration);
        updateState({ analysisProgress: 90 });
        
        clips = viralMoments.map((m, i) => ({
          id: `clip_${i}_${Date.now()}`,
          title: m.title,
          startTimeSeconds: m.start,
          endTimeSeconds: m.end,
          duration: `${Math.floor(m.end - m.start)}s`,
          score: m.score,
          thumbnail: '',
          reason: m.reason
        }));

        if (clips.length === 0) {
          clips = generateFallbackClipsForFile(duration || TIMING.DEFAULT_VIDEO_DURATION_SECONDS);
        }
      }

      updateState({ analysisProgress: 100 });
      setTimeout(() => {
        updateState({
          isAnalyzing: false,
          activeTab: 'clips',
          generatedClips: clips,
        });
        onAnalysisComplete(clips);
      }, TIMING.DELAY_MS.MEDIUM);
    } catch (error) {
      console.error('Advanced clipping failed, falling back to audio analysis:', error);
      // Fallback to basic audio analysis if advanced fails
      const videoFile = state.uploadedFile;
      if (videoFile) {
        const duration = videoRef.current?.duration || TIMING.DEFAULT_VIDEO_DURATION_SECONDS;
        const basicClips = await generateClipsFromAudio(videoFile, duration);
        updateState({
          isAnalyzing: false,
          activeTab: 'clips',
          generatedClips: basicClips,
        });
        onAnalysisComplete(basicClips);
      } else {
        updateState({
          isAnalyzing: false,
          analysisProgress: 0,
        });
      }
    }
  }, [state.uploadedFile, state.videoLink, updateState, videoRef, onAnalysisComplete, requireSubscription]);

  return {
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleFileSelect,
    handleVideoLoaded,
    performAnalysis,
  };
};
