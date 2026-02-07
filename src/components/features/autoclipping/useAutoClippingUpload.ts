import { useCallback } from 'react';
import { RefObject } from 'react';
import { AutoClippingState } from './useAutoClippingState';
import { usePaywall } from '../../../hooks/usePaywall';
import { TIMING } from '../../../constants/timing';
import { transcriptionService } from '../../../services/api/transcriptionService';
import { clipReasoningService } from '../../../services/api/clipReasoningService';
import { ffmpegEngine } from '../../../lib/ffmpegEngine';
import { refineBoundariesWithSilence } from '../../../lib/silenceBoundaries';
import {
  generateClipsFromAudio,
  generateFallbackClipsForFile,
  GeneratedClip,
  clipQualityValidator,
} from './clipHelpers';

/**
 * Get video duration from a File object
 * Creates a temporary video element to read metadata
 */
const getVideoDuration = (file: File, timeoutMs = 15000): Promise<number> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    
    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.src = '';
    };

    const timeout = setTimeout(() => {
      cleanup();
      // If timeout, return a default duration
      resolve(TIMING.DEFAULT_VIDEO_DURATION_SECONDS);
    }, timeoutMs);

    video.onloadedmetadata = () => {
      clearTimeout(timeout);
      const duration = video.duration;
      cleanup();
      
      if (duration && isFinite(duration) && duration > 0) {
        resolve(duration);
      } else {
        resolve(TIMING.DEFAULT_VIDEO_DURATION_SECONDS);
      }
    };

    video.onerror = () => {
      clearTimeout(timeout);
      cleanup();
      resolve(TIMING.DEFAULT_VIDEO_DURATION_SECONDS);
    };

    video.preload = 'metadata';
    video.src = url;
  });
};

/**
 * Download video from YouTube, TikTok, or Instagram URL using the server-side endpoint.
 * Returns a File object that can be used like a local upload.
 */
const downloadVideoFromUrl = async (
  url: string,
  onProgress?: (message: string) => void
): Promise<File> => {
  onProgress?.('Connecting to server...');
  
  const authHeaders = await import('../../../lib/apiAuth').then((m) => m.getAuthHeaders());
  const response = await fetch('/api/download-video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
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
  const { requireFeatureAccess } = usePaywall();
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
    const hasSubscription = requireFeatureAccess('auto-clipping', 'Auto Clipping');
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
        updateState({ analysisProgress: 15 });
        
        // 0. Get video duration first (use helper to ensure we get a valid duration)
        console.log('📏 Getting video duration...');
        let duration = videoRef.current?.duration;
        if (!duration || !isFinite(duration) || duration <= 0) {
          duration = await getVideoDuration(videoFile);
        }
        console.log(`✅ Video duration: ${duration}s`);
        
        updateState({ analysisProgress: 20 });
        
        // 1. Extract Audio using FFmpeg.wasm
        console.log('🎵 Loading FFmpeg...');
        await ffmpegEngine.load();
        updateState({ analysisProgress: 30 });
        
        console.log('🎵 Extracting audio...');
        const audioBlob = await ffmpegEngine.extractAudio(videoFile);
        if (!audioBlob) {
          console.warn('⚠️ Audio extraction failed, using fallback clips');
          clips = generateFallbackClipsForFile(duration);
          updateState({ analysisProgress: 100 });
          setTimeout(() => {
            updateState({
              isAnalyzing: false,
              activeTab: 'clips',
              generatedClips: clips,
            });
            onAnalysisComplete(clips);
          }, TIMING.DELAY_MS.MEDIUM);
          return;
        }
        
        updateState({ analysisProgress: 45 });
        const audioFile = new File([audioBlob], 'audio.mp3', { type: 'audio/mpeg' });
        console.log(`✅ Audio extracted: ${(audioFile.size / 1024 / 1024).toFixed(2)} MB`);
        
        // 2. Transcribe using Whisper
        console.log('🎤 Transcribing audio...');
        const transcription = await transcriptionService.transcribe(audioFile);
        updateState({ analysisProgress: 70 });
        console.log(`✅ Transcription complete: ${transcription.text.length} characters`);
        
        // 3. Find Viral Moments using LLM (structured segments with index for accurate boundaries)
        console.log('🧠 Finding viral moments...');
        const segments = transcription.segments?.map((s, i) => ({
          index: i,
          start: s.start,
          end: s.end,
          text: s.text || '',
        }));
        const viralMoments = await clipReasoningService.findViralMoments(
          transcription.text,
          duration,
          segments
        );
        updateState({ analysisProgress: 90 });
        console.log(`✅ Found ${viralMoments.length} viral moments`);
        
        clips = viralMoments.map((m, i) => ({
          id: `clip_${i}_${Date.now()}`,
          title: m.title,
          startTimeSeconds: Math.max(0, m.start),
          endTimeSeconds: Math.min(duration, m.end),
          duration: `${Math.floor(Math.max(1, m.end - m.start))}s`,
          score: Math.min(100, Math.max(0, m.score)),
          thumbnail: '',
          reason: m.reason,
          rawLLMBoundaries:
            m.startSegmentIndex != null && m.endSegmentIndex != null
              ? { startIdx: m.startSegmentIndex, endIdx: m.endSegmentIndex }
              : undefined,
        }));

        // Refine boundaries with silence detection (snap to nearest silence ±500ms, max 1s extension)
        try {
          const arrayBuffer = await audioFile.arrayBuffer();
          const audioCtx = new AudioContext();
          const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
          await audioCtx.close();
          clips = clips.map((c) => {
            const { startTime, endTime } = refineBoundariesWithSilence(
              audioBuffer,
              c.startTimeSeconds,
              c.endTimeSeconds,
              { searchWindowMs: 500, maxExtensionSeconds: 1 }
            );
            const durSec = Math.max(0.1, endTime - startTime);
            return {
              ...c,
              startTimeSeconds: startTime,
              endTimeSeconds: endTime,
              duration: `${Math.floor(durSec)}s`,
              refinedBoundaries: { startTime, endTime },
            };
          });
        } catch (e) {
          console.warn('Silence boundary refinement skipped:', e);
          clips = clips.map((c) => ({
            ...c,
            refinedBoundaries: { startTime: c.startTimeSeconds, endTime: c.endTimeSeconds },
          }));
        }

        // Filter out invalid clips (time range)
        clips = clips.filter(c => 
          c.endTimeSeconds > c.startTimeSeconds && 
          c.startTimeSeconds >= 0 && 
          c.endTimeSeconds <= duration
        );

        // Quality filter: reject mid-sentence, fragments, too few segments, mostly filler
        const segmentsForValidation = transcription.segments?.map((s) => ({
          start: s.start,
          end: s.end,
          text: s.text ?? '',
        })) ?? [];
        clips = clips.filter((c) => clipQualityValidator(c, segmentsForValidation));

        if (clips.length === 0) {
          console.log('⚠️ No valid clips from LLM (or all failed quality check), using fallback');
          clips = generateFallbackClipsForFile(duration);
        }
      }

      updateState({ analysisProgress: 100 });
      const transcriptForCaptions = transcription.segments?.map((s) => ({
        start: s.start,
        end: s.end,
        text: s.text ?? '',
      })) ?? [];
      if (transcriptForCaptions.length > 0) {
        console.log('\n%c📜 CLIPPING VIDEO TRANSCRIPT (full)', 'font-weight:bold; font-size:12px;');
        console.log('---');
        transcriptForCaptions.forEach((s) => {
          console.log(`[${s.start.toFixed(1)}s - ${s.end.toFixed(1)}s] ${s.text}`);
        });
        console.log('---');
        clips.forEach((clip, i) => {
          const inRange = transcriptForCaptions.filter(
            (seg) => seg.start < clip.endTimeSeconds && seg.end > clip.startTimeSeconds
          );
          const text = inRange.map((seg) => seg.text).join(' ').trim() || '(no transcript in range)';
          console.log(`\n%c📌 CLIP #${i + 1} "${clip.title}" (${clip.startTimeSeconds.toFixed(1)}s - ${clip.endTimeSeconds.toFixed(1)}s)`, 'color:#0ea5e9;');
          console.log(`   Text: ${text}`);
        });
        console.log('');
      }
      setTimeout(() => {
        updateState({
          isAnalyzing: false,
          activeTab: 'clips',
          generatedClips: clips,
          transcriptSegments: transcriptForCaptions,
        });
        onAnalysisComplete(clips);
      }, TIMING.DELAY_MS.MEDIUM);
    } catch (error) {
      console.error('❌ Advanced clipping failed:', error);
      
      // Use the local videoFile variable, not state (avoids stale closure)
      // If we downloaded a file earlier in this function, use that
      const fileToUse = videoFile || state.uploadedFile;
      
      if (fileToUse) {
        try {
          // Get video duration
          let duration = videoRef.current?.duration;
          if (!duration || !isFinite(duration) || duration <= 0) {
            duration = await getVideoDuration(fileToUse);
          }
          
          console.log('🔄 Trying basic audio analysis...');
          const basicClips = await generateClipsFromAudio(fileToUse, duration);
          
          if (basicClips.length > 0) {
            console.log(`✅ Audio analysis succeeded: ${basicClips.length} clips`);
            updateState({
              isAnalyzing: false,
              activeTab: 'clips',
              generatedClips: basicClips,
            });
            onAnalysisComplete(basicClips);
          } else {
            throw new Error('No clips from audio analysis');
          }
        } catch (audioError) {
          console.error('❌ Audio analysis also failed:', audioError);
          
          // Final fallback: generate clips based on duration
          let duration = videoRef.current?.duration;
          if (!duration || !isFinite(duration) || duration <= 0) {
            try {
              duration = await getVideoDuration(fileToUse);
            } catch {
              duration = TIMING.DEFAULT_VIDEO_DURATION_SECONDS;
            }
          }
          
          console.log(`🔄 Using fallback clips for ${duration}s video`);
          const fallbackClips = generateFallbackClipsForFile(duration);
          updateState({
            isAnalyzing: false,
            activeTab: 'clips',
            generatedClips: fallbackClips,
          });
          onAnalysisComplete(fallbackClips);
        }
      } else {
        updateState({
          isAnalyzing: false,
          analysisProgress: 0,
          downloadError: error instanceof Error ? error.message : 'Analysis failed. Please try again.',
        });
      }
    }
  }, [state.uploadedFile, state.videoLink, updateState, videoRef, onAnalysisComplete, requireFeatureAccess]);

  return {
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleFileSelect,
    handleVideoLoaded,
    performAnalysis,
  };
};
