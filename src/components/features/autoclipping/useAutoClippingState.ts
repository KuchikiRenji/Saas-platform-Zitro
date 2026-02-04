import { useState, useRef, useEffect, useCallback } from 'react';
import { GeneratedClip } from './clipHelpers';

export type TabType = 'upload' | 'clips';

/** Transcript segment for caption overlay (start/end in seconds) */
export interface TranscriptSegmentCaption {
  start: number;
  end: number;
  text: string;
}

export interface AutoClippingState {
  activeTab: TabType;
  videoLink: string;
  uploadedFile: File | null;
  uploadedVideoUrl: string | null;
  isDragging: boolean;
  isDownloading: boolean;
  downloadError: string | null;
  isAnalyzing: boolean;
  analysisProgress: number;
  generatedClips: GeneratedClip[];
  selectedClips: Set<string>;
  previewClip: GeneratedClip | null;
  isPlaying: boolean;
  isMuted: boolean;
  currentTime: number;
  isExtracting: boolean;
  extractionProgress: number;
  /** Transcript segments for caption overlay during preview */
  transcriptSegments: TranscriptSegmentCaption[];
  /** Preview video dimensions (set on loadedmetadata) so container can match aspect */
  previewVideoAspect: number | null;
}

const INITIAL_STATE: AutoClippingState = {
  activeTab: 'upload',
  videoLink: '',
  uploadedFile: null,
  uploadedVideoUrl: null,
  isDragging: false,
  isDownloading: false,
  downloadError: null,
  isAnalyzing: false,
  analysisProgress: 0,
  generatedClips: [],
  selectedClips: new Set(),
  previewClip: null,
  isPlaying: false,
  isMuted: false,
  currentTime: 0,
  isExtracting: false,
  extractionProgress: 0,
  transcriptSegments: [],
  previewVideoAspect: null,
};

export const useAutoClippingState = () => {
  const [state, setState] = useState<AutoClippingState>(INITIAL_STATE);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  
  // Track the current blob URL to clean up properly
  const blobUrlRef = useRef<string | null>(null);

  // Cleanup blob URL on unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  // Create blob URL when file changes - use functional update to avoid stale closures
  useEffect(() => {
    if (state.uploadedFile) {
      // Revoke old URL before creating new one
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      
      const newUrl = URL.createObjectURL(state.uploadedFile);
      blobUrlRef.current = newUrl;
      
      setState(prev => ({
        ...prev,
        uploadedVideoUrl: newUrl,
      }));
    } else {
      // File was cleared, revoke URL
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      setState(prev => ({
        ...prev,
        uploadedVideoUrl: null,
        previewVideoAspect: null,
      }));
    }
  }, [state.uploadedFile]);

  const updateState = useCallback((updates: Partial<AutoClippingState>) => {
    setState(prev => ({ ...prev, ...updates }));
  }, []);

  return {
    state,
    setState,
    updateState,
    fileInputRef,
    videoRef,
    previewVideoRef,
  };
};







