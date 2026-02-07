import type { ViewType } from '../types';

/** Feature views that require access check (auth + subscription + allowed list). */
export const FEATURE_VIEWS: ViewType[] = [
  'edit-video',
  'create-story',
  'create-image',
  'video-ranking',
  'text-story',
  'story-video',
  'split-screen',
  'auto-clipping',
  'voice-clone',
  'video-transcriber',
  'video-downloader',
  'download-instagram',
  'download-tiktok',
  'download-youtube',
  'quick-subtitles',
  'reddit-video',
  'background-remover',
  'vocal-remover',
  'mp3-converter',
  'video-compressor',
  'audio-balancer',
  'speech-enhancer',
  'veo3-video',
];

/** Only these features are available to authenticated + subscribed users; others show "Coming Soon". */
export const ALLOWED_FEATURE_VIEWS: ViewType[] = [
  'veo3-video',      // AI Video Generator (Veo / Sora)
  'video-ranking',  // Ranking
  'auto-clipping',  // Auto Clipping
];

export function isFeatureView(view: ViewType): boolean {
  return FEATURE_VIEWS.includes(view);
}

export function isAllowedFeatureView(view: ViewType): boolean {
  return ALLOWED_FEATURE_VIEWS.includes(view);
}
