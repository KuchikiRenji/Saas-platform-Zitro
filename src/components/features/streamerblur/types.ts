export interface StreamerBlurState {
  videoUrl: string;
  uploadedFile: File | null;
  uploadedFileUrl: string | null;
  blurIntensity: number;
  blurTopHeight: number;
  blurBottomHeight: number;
  isPlaying: boolean;
  isMuted: boolean;
  currentTime: number;
  duration: number;
  isGenerating: boolean;
  generationProgress: number;
  isGenerated: boolean;
  exportedBlob: Blob | null;
}