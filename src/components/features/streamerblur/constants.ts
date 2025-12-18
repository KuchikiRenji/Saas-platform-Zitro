import type { StreamerBlurState } from './types';
export { GENERATION } from '../../../constants/generation';

export const BLUR_INTENSITY_MIN = 0;
export const BLUR_INTENSITY_MAX = 50;
export const BLUR_HEIGHT_MIN = 0;
export const BLUR_HEIGHT_MAX = 50;

export const INITIAL_STATE: StreamerBlurState = {
  videoUrl: '',
  uploadedFile: null,
  uploadedFileUrl: null,
  blurIntensity: 15,
  blurTopHeight: 10,
  blurBottomHeight: 10,
  isPlaying: false,
  isMuted: false,
  currentTime: 0,
  duration: 0,
  isGenerating: false,
  generationProgress: 0,
  isGenerated: false,
  exportedBlob: null,
};

