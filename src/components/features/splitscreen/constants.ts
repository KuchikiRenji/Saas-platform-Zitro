import type { TabType, SubtitleTemplate, BackgroundVideo, SplitScreenState } from './types';
export { GENERATION } from '../../../constants/generation';
export const FONT_SIZE_MIN = 12;
export const FONT_SIZE_MAX = 48;
export const STROKE_SIZE_MIN = 0;
export const STROKE_SIZE_MAX = 10;
export const TABS: { id: TabType; label: string; icon: string }[] = [
  { id: 'upload', label: 'Upload Video', icon: '🎬' },
  { id: 'background', label: 'Background Video', icon: '🎬' },
  { id: 'subtitle', label: 'Subtitle', icon: '💬' },
];
export const SUBTITLE_TEMPLATES: SubtitleTemplate[] = [
  { id: 'none', name: 'None', fontFamily: 'var(--type-family-display)', color: 'var(--color-text-primary)', strokeColor: 'transparent', strokeWidth: 0, bgColor: 'transparent', style: 'normal', weight: 'normal', transform: 'none' },
  { id: 'operator', name: 'Operator', fontFamily: 'var(--type-family-display)', color: 'var(--color-text-primary)', strokeColor: 'color-mix(in srgb, var(--color-background-primary) 85%, transparent)', strokeWidth: 2, bgColor: 'transparent', style: 'normal', weight: 'black', transform: 'uppercase' },
  { id: 'brand-primary', name: 'Primary', fontFamily: 'var(--type-family-display)', color: 'var(--color-brand-primary)', strokeColor: 'color-mix(in srgb, var(--color-background-primary) 85%, transparent)', strokeWidth: 2, bgColor: 'transparent', style: 'normal', weight: 'black', transform: 'uppercase' },
  { id: 'brand-accent', name: 'Accent', fontFamily: 'var(--type-family-display)', color: 'var(--color-brand-accent)', strokeColor: 'color-mix(in srgb, var(--color-background-primary) 85%, transparent)', strokeWidth: 2, bgColor: 'transparent', style: 'normal', weight: 'black', transform: 'uppercase' },
  { id: 'brand-secondary', name: 'Secondary', fontFamily: 'var(--type-family-display)', color: 'var(--color-brand-secondary)', strokeColor: 'color-mix(in srgb, var(--color-background-primary) 85%, transparent)', strokeWidth: 2, bgColor: 'transparent', style: 'normal', weight: 'black', transform: 'uppercase' },
  { id: 'highlight', name: 'Highlight', fontFamily: 'var(--type-family-display)', color: 'var(--color-background-primary)', strokeColor: 'transparent', strokeWidth: 0, bgColor: 'var(--color-brand-accent)', style: 'normal', weight: 'black', transform: 'uppercase' },
  { id: 'mono', name: 'Mono', fontFamily: 'var(--type-family-mono)', color: 'var(--color-text-primary)', strokeColor: 'transparent', strokeWidth: 0, bgColor: 'color-mix(in srgb, var(--color-background-secondary) 75%, transparent)', style: 'normal', weight: 'bold', transform: 'none' },
  { id: 'gradient', name: 'Gradient', fontFamily: 'var(--type-family-display)', color: 'gradient', strokeColor: 'transparent', strokeWidth: 0, bgColor: 'transparent', style: 'normal', weight: 'black', transform: 'uppercase' },
  { id: 'split', name: 'Split', fontFamily: 'var(--type-family-display)', color: 'split', strokeColor: 'transparent', strokeWidth: 0, bgColor: 'transparent', style: 'normal', weight: 'black', transform: 'uppercase' },
];
export const BACKGROUND_VIDEOS: BackgroundVideo[] = [
  { id: 'minecraft-parkour', src: 'https://videos.pexels.com/video-files/5928014/5928014-uhd_1080_1920_30fps.mp4', thumbnail: 'https://images.pexels.com/photos/5928014/pexels-photo-5928014.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=500', duration: '10:55' },
  { id: 'gta-stunts', src: 'https://videos.pexels.com/video-files/4678261/4678261-hd_1080_1920_30fps.mp4', thumbnail: 'https://images.pexels.com/photos/4678261/pexels-photo-4678261.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=500', duration: '08:20' },
  { id: 'subway-surfers', src: 'https://player.vimeo.com/external/517090025.sd.mp4?s=6e0c6a5a0f5a7a7a7a7a7a7a7a7a7a7a7a7a7a7a&profile_id=165', thumbnail: '/split-screen.webp', duration: '05:00' },
  { id: 'satisfying-soap', src: 'https://videos.pexels.com/video-files/8063953/8063953-hd_1080_1920_30fps.mp4', thumbnail: 'https://images.pexels.com/photos/8063953/pexels-photo-8063953.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=500', duration: '03:00' },
  { id: 'aesthetic-rain', src: 'https://videos.pexels.com/video-files/4133023/4133023-hd_1080_1920_30fps.mp4', thumbnail: 'https://images.pexels.com/photos/4133023/pexels-photo-4133023.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=500', duration: '20:00' },
  { id: 'minimal-desk', src: 'https://videos.pexels.com/video-files/14402560/14402560-uhd_1080_1920_30fps.mp4', thumbnail: 'https://images.pexels.com/photos/14402560/pexels-photo-14402560.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=500', duration: '10:00' },
  { id: 'ocean-drone', src: 'https://videos.pexels.com/video-files/2025634/2025634-hd_1080_1920_30fps.mp4', thumbnail: 'https://images.pexels.com/photos/2025634/pexels-photo-2025634.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=500', duration: '09:00' },
  { id: 'city-night', src: 'https://videos.pexels.com/video-files/4678261/4678261-hd_1080_1920_30fps.mp4', thumbnail: 'https://images.pexels.com/photos/4678261/pexels-photo-4678261.jpeg?auto=compress&cs=tinysrgb&dpr=1&w=500', duration: '15:00' },
];
export const FONT_OPTIONS = ['var(--type-family-display)', 'var(--type-family-mono)'];
export const INITIAL_STATE: SplitScreenState = {
  currentTab: 'upload',
  splitVariant: 'classic',
  scriptPrompt: '',
  generatedScript: '',
  videoUrl: '',
  uploadedFile: null,
  uploadedFileUrl: null,
  mainVideoPlacement: 'top',
  selectedBackground: '',
  backgroundSource: 'library',
  customBackgroundFile: null,
  customBackgroundUrl: null,
  customBackgroundPlacement: 'bottom',
  subtitlesEnabled: true,
  selectedSubtitleTemplate: 'operator',
  subtitlePosition: 'center',
  subtitleCustomPosition: { x: 50, y: 50 },
  subtitleFont: 'var(--type-family-display)',
  subtitleColor: 'var(--color-text-primary)',
  subtitleSize: 28,
  strokeSize: 0,
  strokeColor: 'color-mix(in srgb, var(--color-background-primary) 85%, transparent)',
  subtitleBgColor: 'transparent',
  enableSubtitleDrag: false,
  isPlaying: false,
  isMuted: false,
  currentTime: 0,
  duration: 15,
  mainVolume: 1,
  backgroundVolume: 0.1,
  splitRatio: 0.5,
  isGenerating: false,
  generationProgress: 0,
  isGenerated: false,
};