import { useRef, useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronUp, ChevronDown, ChevronRight, Trash2, Upload, ArrowRight,
  Play, Pause, Volume2, VolumeX, Maximize2, MoreVertical, Crop, Sparkles, Type, Film,
  Mic, X, ChevronDown as ChevronDownIcon, Loader2, Music, Search, Plus, Square,
} from 'lucide-react';
import { VideoSource, ClipCaption, TransitionType, CaptionAnimation, SoundEffect } from './types';
import { ClipTimingControl } from './ClipTimingControl';
import { CaptionEditor } from './CaptionEditor';
import { validateVideoFile, validateVideoURL } from './validation';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePaywall } from '../../../hooks/usePaywall';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { scriptService } from '../../../services/api/scriptService';
import { ttsService } from '../../../services/api/ttsService';

/* ── Social icons ─────────────────────────────────────────────── */
const TikTokIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
  </svg>
);
const InstagramIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
  </svg>
);
const YouTubeIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);

/* ── Collapsible section ──────────────────────────────────────── */
const CollapsibleSection = ({
  title,
  icon: Icon,
  children,
  defaultOpen = false,
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-white/5 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/5 transition-colors"
      >
        <ChevronRight
          size={14}
          className={`text-zinc-500 transition-transform ${open ? 'rotate-90' : ''}`}
        />
        <Icon size={15} className="text-zinc-400" />
        <span>{title}</span>
      </button>
      {open && <div className="px-3 pb-3 pt-1 space-y-3">{children}</div>}
    </div>
  );
};

/* ── Number font options ──────────────────────────────────────── */
const NUMBER_FONT_OPTIONS = [
  'Arial', 'Arial Black', 'Archivo Black', 'Impact', 'Georgia', 'Times New Roman',
  'Courier New', 'Verdana', 'Trebuchet MS', 'Lilita One', 'Bangers',
  'Permanent Marker', 'Anton', 'Oswald', 'Tahoma', 'Comic Sans MS',
];

/* ── Transition types ─────────────────────────────────────────── */
const TRANSITION_OPTIONS: { id: TransitionType; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'wipe-left', label: 'Wipe Left' },
  { id: 'wipe-right', label: 'Wipe Right' },
  { id: 'wipe-up', label: 'Wipe Up' },
  { id: 'wipe-down', label: 'Wipe Down' },
  { id: 'slide-left', label: 'Slide Left' },
  { id: 'slide-right', label: 'Slide Right' },
  { id: 'zoom-in', label: 'Zoom In' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'blur', label: 'Blur' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'rotate', label: 'Rotate' },
  { id: 'cube', label: 'Cube' },
];

/* ── Transition library for modal ─────────────────────────────── */
const TRANSITION_LIBRARY: { id: string; name: string; type: TransitionType }[] = [
  { id: 'tr-sliding-close-120', name: 'SlidingDoorsClose120', type: 'wipe-left' },
  { id: 'tr-sliding-close-90', name: 'SlidingDoorsClose90', type: 'wipe-right' },
  { id: 'tr-sliding-close-60', name: 'SlidingDoorsClose60', type: 'wipe-up' },
  { id: 'tr-sliding-close', name: 'SlidingDoorsClose', type: 'wipe-down' },
  { id: 'tr-sliding-open-120', name: 'SlidingDoorsOpen120', type: 'slide-left' },
  { id: 'tr-sliding-open-90', name: 'SlidingDoorsOpen90', type: 'slide-right' },
  { id: 'tr-fade-in', name: 'FadeIn', type: 'fade' },
  { id: 'tr-fade-out', name: 'FadeOut', type: 'fade' },
  { id: 'tr-zoom-in', name: 'ZoomIn', type: 'zoom-in' },
  { id: 'tr-zoom-out', name: 'ZoomOut', type: 'zoom-out' },
  { id: 'tr-blur', name: 'BlurTransition', type: 'blur' },
  { id: 'tr-glitch', name: 'GlitchEffect', type: 'glitch' },
  { id: 'tr-rotate', name: 'RotateTransition', type: 'rotate' },
  { id: 'tr-cube', name: 'CubeRotate', type: 'cube' },
  { id: 'tr-wipe-circle', name: 'WipeCircle', type: 'fade' },
  { id: 'tr-cross-dissolve', name: 'CrossDissolve', type: 'fade' },
];

/* ── TransitionsModal ──────────────────────────────────────────── */
interface TransitionsModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (type: TransitionType) => void;
  currentType?: TransitionType;
}
const TransitionsModal = ({ open, onClose, onAdd, currentType }: TransitionsModalProps) => {
  const [searchQuery, setSearchQuery] = useState('');

  if (!open) return null;

  const filtered = TRANSITION_LIBRARY.filter((t) =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className="relative w-[340px] max-h-[80vh] bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-4 pb-1">
          <h3 className="text-lg font-bold text-white">Transitions</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-full bg-zinc-700 hover:bg-zinc-600 text-zinc-300 hover:text-white transition-colors"
          >
            <X size={14} />
          </button>
        </div>
        <p className="px-4 pb-3 text-[11px] text-zinc-500">
          The chosen transition will be applied at the ending of the video.
        </p>

        {/* Search */}
        <div className="px-4 pb-3">
          <div className="relative">
            <input
              type="text"
              placeholder="Search here..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-3 pr-9 bg-zinc-800 border border-zinc-600 rounded-lg text-sm text-white placeholder-zinc-500 outline-none focus:border-blue-500 transition-colors"
            />
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-blue-400" />
          </div>
        </div>

        {/* Transition list */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
          {filtered.length === 0 ? (
            <div className="text-center text-zinc-500 text-sm py-8">No transitions found</div>
          ) : (
            filtered.map((tr) => (
              <div
                key={tr.id}
                className="flex items-center gap-3 p-2.5 bg-zinc-800/60 hover:bg-zinc-800 rounded-lg transition-colors"
              >
                {/* Preview thumbnail placeholder */}
                <div className="w-10 h-10 flex-shrink-0 rounded bg-zinc-700 flex items-center justify-center">
                  <Film size={16} className="text-zinc-400" />
                </div>

                {/* Name */}
                <span className="flex-1 text-sm text-zinc-200 truncate">{tr.name}</span>

                {/* Add button */}
                {currentType === tr.type ? (
                  <span className="text-xs text-green-400 font-medium px-2">Active</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => { onAdd(tr.type); onClose(); }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 rounded-md text-xs font-semibold text-white transition-colors"
                  >
                    Add
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

const TEXT_ANIMATION_OPTIONS: { id: string; label: string }[] = [
  { id: 'none', label: 'none' },
  { id: 'fade', label: 'fadeIn' },
  { id: 'fade-out', label: 'fadeOut' },
  { id: 'slide-up', label: 'slideUp' },
  { id: 'slide-down', label: 'slideDown' },
  { id: 'slide-left', label: 'slideInLeft' },
  { id: 'slide-right', label: 'slideInRight' },
  { id: 'fade-in-right', label: 'fadeInRight' },
  { id: 'fade-in-left', label: 'fadeInLeft' },
  { id: 'fade-in-up', label: 'fadeInUp' },
  { id: 'fade-in-down', label: 'fadeInDown' },
  { id: 'zoom-in', label: 'zoomIn' },
  { id: 'zoom-out', label: 'zoomOut' },
  { id: 'bounce', label: 'bounce' },
  { id: 'typewriter', label: 'typewriter' },
  { id: 'pop', label: 'pop' },
];

/* ── Voiceover constants ──────────────────────────────────────── */
const VOICE_OPTIONS = [
  { id: 'alloy', name: 'Alice' },
  { id: 'nova', name: 'Nova' },
  { id: 'echo', name: 'Echo' },
  { id: 'fable', name: 'Fable' },
  { id: 'onyx', name: 'Onyx' },
  { id: 'shimmer', name: 'Shimmer' },
];
const TONE_OPTIONS = ['Professional', 'Casual', 'Humorous', 'Dramatic', 'Inspirational'] as const;
const SCRIPT_LENGTHS = [
  { label: '45s', seconds: 45 },
  { label: '1m', seconds: 60 },
  { label: '1m 25s', seconds: 85 },
] as const;

/* ── VoiceoverModal ──────────────────────────────────────────── */
interface VoiceoverModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (audioUrl: string, script: string) => void;
}
const VoiceoverModal = ({ open, onClose, onAdd }: VoiceoverModalProps) => {
  const [topic, setTopic] = useState('');
  const [tone, setTone] = useState<string>('Professional');
  const [voice, setVoice] = useState('alloy');
  const [openingHook, setOpeningHook] = useState('');
  const [endingCta, setEndingCta] = useState('');
  const [scriptLength, setScriptLength] = useState(45);
  const [generatedScript, setGeneratedScript] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAddingVoiceover, setIsAddingVoiceover] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoVideo, setLogoVideo] = useState(false);

  if (!open) return null;

  const handleGenerateScript = async () => {
    if (!topic.trim()) { setError('Please enter a topic'); return; }
    setError(null);
    setIsGenerating(true);
    try {
      const prompt = [
        topic,
        openingHook && `Opening hook: ${openingHook}`,
        endingCta && `Ending CTA: ${endingCta}`,
      ].filter(Boolean).join('\n');
      const result = await scriptService.generateScript({
        prompt,
        type: 'custom',
        tone: tone.toLowerCase() as any,
        duration_seconds: scriptLength,
        include_hooks: !!openingHook,
        include_cta: !!endingCta,
      });
      setGeneratedScript(result.script || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate script');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddVoiceover = async () => {
    if (!generatedScript.trim()) { setError('Generate a script first'); return; }
    setError(null);
    setIsAddingVoiceover(true);
    try {
      const result = await ttsService.generateSpeech({
        text: generatedScript,
        voice,
      });
      onAdd(result.audio_url, generatedScript);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate voiceover');
    } finally {
      setIsAddingVoiceover(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-zinc-900 border border-white/10 rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-lg font-bold text-white">
            <span className="block">Generate</span>
            <span className="block">Voiceover</span>
            <span className="block">Script</span>
          </h2>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
              Loop Video
              <div
                onClick={() => setLogoVideo(!logoVideo)}
                className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${logoVideo ? 'bg-blue-600' : 'bg-zinc-700'}`}
              >
                <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${logoVideo ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
              </div>
            </label>
            <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white transition-colors">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="px-5 py-4 space-y-4">
          {/* Topic */}
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Topic</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Enter Your Topic"
              className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Tone */}
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Tone</label>
            <div className="relative">
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none appearance-none cursor-pointer"
              >
                {TONE_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <ChevronDownIcon size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
            </div>
          </div>

          {/* Select Voice */}
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Select Voice</label>
            <div className="relative">
              <select
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
                className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none appearance-none cursor-pointer"
              >
                {VOICE_OPTIONS.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
              <ChevronDownIcon size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
            </div>
          </div>

          {/* Video Opening Hook */}
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Video Opening Hook</label>
            <input
              type="text"
              value={openingHook}
              onChange={(e) => setOpeningHook(e.target.value)}
              placeholder="What if I told you that..."
              className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Video Ending CTA */}
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Video Ending CTA</label>
            <input
              type="text"
              value={endingCta}
              onChange={(e) => setEndingCta(e.target.value)}
              placeholder="Follow, share for more amazing..."
              className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Script Length */}
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Script Length</label>
            <div className="flex gap-2">
              {SCRIPT_LENGTHS.map(sl => (
                <button
                  key={sl.seconds}
                  type="button"
                  onClick={() => setScriptLength(sl.seconds)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                    scriptLength === sl.seconds
                      ? 'bg-purple-600 text-white'
                      : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                  }`}
                >
                  {sl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Generate Script button */}
          <button
            type="button"
            onClick={handleGenerateScript}
            disabled={isGenerating || !topic.trim()}
            className="w-full py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-white font-semibold text-sm transition-all flex items-center justify-center gap-2"
          >
            {isGenerating ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles size={16} />
                Generate Script
              </>
            )}
          </button>

          {/* Generated Script */}
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Generated Script</label>
            <textarea
              value={generatedScript}
              onChange={(e) => setGeneratedScript(e.target.value)}
              placeholder="Generated script will appear here..."
              className="w-full h-28 px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          {/* Error */}
          {error && (
            <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-xs">{error}</div>
          )}

          {/* Add Voiceover button */}
          <button
            type="button"
            onClick={handleAddVoiceover}
            disabled={isAddingVoiceover || !generatedScript.trim()}
            className="w-full py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-white font-semibold text-sm transition-all flex items-center justify-center gap-2"
          >
            {isAddingVoiceover ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Adding Voiceover...
              </>
            ) : (
              <>
                <Mic size={16} />
                Add Voiceover
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ── Sound Effects Library ─────────────────────────────────────── */
const SOUND_EFFECTS_LIBRARY: { id: string; name: string; category: string; duration: number; url: string }[] = [
  { id: 'sfx-woosh-20', name: 'Woosh_Effect_20', category: 'Transition', duration: 1.2, url: '' },
  { id: 'sfx-woosh-19', name: 'Woosh_Effect_19', category: 'Transition', duration: 1.0, url: '' },
  { id: 'sfx-woosh-18', name: 'Woosh_Effect_18', category: 'Transition', duration: 0.8, url: '' },
  { id: 'sfx-woosh-17', name: 'Woosh_Effect_17', category: 'Transition', duration: 1.1, url: '' },
  { id: 'sfx-woosh-16', name: 'Woosh_Effect_16', category: 'Transition', duration: 0.9, url: '' },
  { id: 'sfx-woosh-15', name: 'Woosh_Effect_15', category: 'Transition', duration: 1.3, url: '' },
  { id: 'sfx-woosh-14', name: 'Woosh_Effect_14', category: 'Transition', duration: 0.7, url: '' },
  { id: 'sfx-woosh-13', name: 'Woosh_Effect_13', category: 'Transition', duration: 1.0, url: '' },
  { id: 'sfx-woosh-12', name: 'Woosh_Effect_12', category: 'Transition', duration: 0.8, url: '' },
  { id: 'sfx-woosh-11', name: 'Woosh_Effect_11', category: 'Transition', duration: 1.2, url: '' },
  { id: 'sfx-pop-1', name: 'Pop_Effect_01', category: 'Impact', duration: 0.5, url: '' },
  { id: 'sfx-pop-2', name: 'Pop_Effect_02', category: 'Impact', duration: 0.4, url: '' },
  { id: 'sfx-click-1', name: 'Click_Effect_01', category: 'UI', duration: 0.3, url: '' },
  { id: 'sfx-click-2', name: 'Click_Effect_02', category: 'UI', duration: 0.2, url: '' },
  { id: 'sfx-notify-1', name: 'Notify_Effect_01', category: 'Alert', duration: 1.5, url: '' },
  { id: 'sfx-success-1', name: 'Success_Effect_01', category: 'Alert', duration: 2.0, url: '' },
  { id: 'sfx-impact-1', name: 'Impact_Effect_01', category: 'Impact', duration: 0.8, url: '' },
  { id: 'sfx-impact-2', name: 'Impact_Effect_02', category: 'Impact', duration: 1.0, url: '' },
  { id: 'sfx-rise-1', name: 'Rise_Effect_01', category: 'Transition', duration: 2.0, url: '' },
  { id: 'sfx-fall-1', name: 'Fall_Effect_01', category: 'Transition', duration: 1.5, url: '' },
];

/* ── SoundEffectsModal ──────────────────────────────────────────── */
interface SoundEffectsModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (effect: SoundEffect) => void;
  existingSounds: SoundEffect[];
}
const SoundEffectsModal = ({ open, onClose, onAdd, existingSounds }: SoundEffectsModalProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  if (!open) return null;

  const filteredEffects = SOUND_EFFECTS_LIBRARY.filter((sfx) =>
    sfx.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    sfx.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isAlreadyAdded = (id: string) => existingSounds.some((s) => s.id === id);

  const handlePlay = (sfx: typeof SOUND_EFFECTS_LIBRARY[0]) => {
    if (playingId === sfx.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    // In production, would use actual URL. For now just toggle state.
    setPlayingId(sfx.id);
    // Auto-stop after duration
    setTimeout(() => setPlayingId((curr) => (curr === sfx.id ? null : curr)), sfx.duration * 1000);
  };

  const handleAdd = (sfx: typeof SOUND_EFFECTS_LIBRARY[0]) => {
    onAdd({
      id: sfx.id,
      name: sfx.name,
      url: sfx.url,
      duration: sfx.duration,
      volume: 100,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative w-[340px] max-h-[80vh] bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-4 pb-3">
          <h3 className="text-lg font-bold text-white">Sound Effects</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-full bg-zinc-700 hover:bg-zinc-600 text-zinc-300 hover:text-white transition-colors"
          >
            <X size={14} />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 pb-3">
          <div className="relative">
            <input
              type="text"
              placeholder="Search here..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-3 pr-9 bg-zinc-800 border border-zinc-600 rounded-lg text-sm text-white placeholder-zinc-500 outline-none focus:border-blue-500 transition-colors"
            />
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-blue-400" />
          </div>
        </div>

        {/* Sound list */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
          {filteredEffects.length === 0 ? (
            <div className="text-center text-zinc-500 text-sm py-8">No sound effects found</div>
          ) : (
            filteredEffects.map((sfx) => (
              <div
                key={sfx.id}
                className="flex items-center gap-3 p-2.5 bg-zinc-800/60 hover:bg-zinc-800 rounded-lg transition-colors group"
              >
                {/* Play/Stop button */}
                <button
                  type="button"
                  onClick={() => handlePlay(sfx)}
                  className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-zinc-700 hover:bg-zinc-600 transition-colors"
                >
                  {playingId === sfx.id ? (
                    <Square size={12} className="text-white fill-white" />
                  ) : (
                    <Play size={12} className="text-white fill-white ml-0.5" />
                  )}
                </button>

                {/* Name */}
                <span className="flex-1 text-sm text-zinc-200 truncate">{sfx.name}</span>

                {/* Add button */}
                {isAlreadyAdded(sfx.id) ? (
                  <span className="text-xs text-green-400 font-medium px-2">Added</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleAdd(sfx)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 rounded-md text-xs font-semibold text-white transition-colors"
                  >
                    Add
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ── Props ────────────────────────────────────────────────────── */
interface VideoItemProps {
  video: VideoSource;
  index: number;
  onUpdate: (id: string, updates: Partial<VideoSource>) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onDelete: (id: string) => void;
}

/* ════════════════════════════════════════════════════════════════
   VideoItem
   ════════════════════════════════════════════════════════════════ */
export const VideoItem = ({
  video,
  index,
  onUpdate,
  onMoveUp,
  onMoveDown,
  onDelete,
}: VideoItemProps) => {
  const { t } = useTranslation();
  const { requireFeatureAccess } = usePaywall();
  const isMobile = useIsMobile();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rulerElRef = useRef<HTMLDivElement | null>(null);
  const rulerResizeObserverRef = useRef<ResizeObserver | null>(null);
  /** Element we already scrolled to end; never reset so we don't re-scroll when ref(null) then ref(el) (e.g. Strict Mode / re-renders). */
  const rulerScrolledToEndRef = useRef<HTMLDivElement | null>(null);
  const soundEffectsRef = useRef<SoundEffect[] | undefined>(undefined);
  const [rulerViewportWidth, setRulerViewportWidth] = useState(0);
  const rulerWheelHandler = useCallback((e: WheelEvent) => {
    e.preventDefault();
    const el = e.currentTarget as HTMLDivElement;
    if (el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft += e.deltaY;
  }, []);

  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);
  const [isDownloading, setIsDownloading] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewMuted, setPreviewMuted] = useState(true);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const [showTransitionPicker, setShowTransitionPicker] = useState(false);
  const [showTransitionModal, setShowTransitionModal] = useState(false);
  const [showVoiceoverModal, setShowVoiceoverModal] = useState(false);
  const [showSoundModal, setShowSoundModal] = useState(false);
  const [showTitleOverlayMenu, setShowTitleOverlayMenu] = useState(false);
  const titleOverlayMenuRef = useRef<HTMLDivElement | null>(null);

  const hasMedia = !!video.file;

  // Use the thumbnail URL that was created during file selection as the video src.
  // This avoids creating/revoking blob URLs on every re-render.
  const stableVideoUrl = video.thumbnail || null;

  // Sync preview playing
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (previewPlaying) el.play().catch(() => {});
    else el.pause();
    el.muted = previewMuted;
  }, [previewPlaying, previewMuted]);

  // Close title overlay menu on outside click
  useEffect(() => {
    if (!showTitleOverlayMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (titleOverlayMenuRef.current && !titleOverlayMenuRef.current.contains(e.target as Node)) {
        setShowTitleOverlayMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [showTitleOverlayMenu]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = videoRef.current;
    if (!el || !previewDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    el.currentTime = Math.max(0, Math.min(previewDuration, pct * previewDuration));
  };

  /* ── Link / File handlers (unchanged logic) ─────────────────── */
  const handleLinkChange = (link: string) => {
    setValidationError(null);
    if (!link.trim()) { onUpdate(video.id, { type: 'link', link: '' }); return; }
    const v = validateVideoURL(link);
    if (!v.valid) { setValidationError(v.error || 'Invalid URL'); return; }
    onUpdate(video.id, { type: 'link', link });
  };

  const handleFileSelect = async (file: File, serverDuration?: number) => {
    setValidationError(null);
    setValidationWarnings([]);
    setIsDownloading(false);
    const v = await validateVideoFile(file, serverDuration != null ? { serverDuration } : undefined);
    if (!v.valid) { setValidationError(v.error || 'Invalid video file'); return; }
    if (v.warnings?.length) setValidationWarnings(v.warnings);
    const url = URL.createObjectURL(file);
    onUpdate(video.id, {
      type: 'file', file, thumbnail: url,
      duration: v.metadata?.duration,
      clipDuration: video.clipDuration || 5,
      trimStart: 0,
      trimEnd: v.metadata?.duration,
      numberAppearance: {
        font: 'Archivo Black',
        bold: true,
        color: '#ffffff',
        strokeWidth: 1,
        strokeColor: '#000000',
        fontSize: 28,
      },
      titleOverlay: {
        enabled: false,
        text: '',
        fontSize: 28,
        color: '#ffffff',
        fontFamily: 'Arial',
        bold: false,
        strokeWidth: 2,
        strokeColor: '#000000',
        position: 'bottom',
      },
    } as any);
  };

  const handleProcessLink = async () => {
    const urlToUse = (linkInputRef.current?.value ?? video.link ?? '').trim();
    if (!urlToUse) return;
    if (!requireFeatureAccess('video-ranking', 'Video Ranking')) return;
    const validation = validateVideoURL(urlToUse);
    if (!validation.valid) { setValidationError(validation.error || 'Invalid URL'); return; }
    if (urlToUse !== (video.link ?? '')) onUpdate(video.id, { type: 'link', link: urlToUse });
    try {
      setIsDownloading(true);
      setValidationError(null);
      const DOWNLOAD_API_TIMEOUT_MS = 3 * 60 * 1000;
      const FETCH_VIDEO_TIMEOUT_MS = 2 * 60 * 1000;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), DOWNLOAD_API_TIMEOUT_MS);
      const authHeaders = await import('../../../lib/apiAuth').then((m) => m.getAuthHeaders());
      const response = await fetch('/api/download-video', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ url: urlToUse }), signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const message = data.error || 'Failed to download video';
        const detail = data.details && typeof data.details === 'string' ? data.details.replace(/\s+/g, ' ').slice(0, 200) : '';
        throw new Error(detail ? `${message}. ${detail}` : message);
      }
      const data: { url?: string; duration?: number } = await response.json();
      if (!data.url) throw new Error('Download did not return a video URL');
      const fileController = new AbortController();
      const fileTimeoutId = setTimeout(() => fileController.abort(), FETCH_VIDEO_TIMEOUT_MS);
      const fileResponse = await fetch(data.url, { signal: fileController.signal });
      clearTimeout(fileTimeoutId);
      if (!fileResponse.ok) throw new Error('Failed to load downloaded video');
      const blob = await fileResponse.blob();
      const mp4File = new File([blob], 'video_from_link.mp4', { type: 'video/mp4' });
      const serverDuration = typeof data.duration === 'number' && Number.isFinite(data.duration) ? data.duration : undefined;
      await handleFileSelect(mp4File, serverDuration);
    } catch (error) {
      const isAbort = error instanceof Error && error.name === 'AbortError';
      setValidationError(isAbort ? 'Download took too long. Please try again or upload the file manually.' : error instanceof Error ? error.message : 'Failed to process video link.');
    } finally { setIsDownloading(false); }
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFileSelect(f); };
  const handleTimingChange = (clipDuration: number) => onUpdate(video.id, { clipDuration });
  const handleTrimChange = (trimStart: number, trimEnd: number) => onUpdate(video.id, { trimStart, trimEnd });
  const handleCaptionChange = (caption: ClipCaption) => onUpdate(video.id, { caption });

  /* ════════════════════════════════════════════════════════════════
     Render
     ════════════════════════════════════════════════════════════════ */
  return (
    <div className="space-y-3 p-4 bg-zinc-900/50 rounded-xl border border-white/5">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-white">
          {t('videoRanking.video.number', { number: index + 1 })}
        </span>
        <div className="flex items-center gap-1">
          <button onClick={() => onMoveUp(video.id)} className="w-7 h-7 flex items-center justify-center bg-blue-600 hover:bg-blue-500 rounded transition-colors text-white" title={t('videoRanking.video.moveUp')}><ChevronUp size={16} /></button>
          <button onClick={() => onMoveDown(video.id)} className="w-7 h-7 flex items-center justify-center bg-blue-600 hover:bg-blue-500 rounded transition-colors text-white" title={t('videoRanking.video.moveDown')}><ChevronDown size={16} /></button>
          <button onClick={() => onDelete(video.id)} className="w-7 h-7 flex items-center justify-center bg-red-600/80 hover:bg-red-500 rounded transition-colors text-white" title={t('videoRanking.video.delete')}><Trash2 size={14} /></button>
        </div>
      </div>

      {/* ── Errors (blocking) ────────────────────────────────── */}
      {validationError && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-xs font-medium">{validationError}</div>
      )}

      {/* ── Link input + File upload – hidden once video is loaded ── */}
      {!hasMedia && (
        <>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          <TikTokIcon className="text-white" />
          <InstagramIcon className="text-pink-500" />
          <YouTubeIcon className="text-red-500" />
        </div>
        <input
              ref={linkInputRef}
          type="text"
          value={video.link || ''}
          onChange={(e) => handleLinkChange(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !isDownloading) { e.preventDefault(); handleProcessLink(); } }}
          placeholder={t('videoRanking.video.linkPlaceholder')}
          className="flex-1 px-3 py-2 bg-zinc-800/80 border border-white/5 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
        />
            <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (!isDownloading) handleProcessLink(); }} className="px-3 py-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 rounded-lg transition-colors disabled:opacity-60" disabled={isDownloading || !video.link?.trim()}>
          <ArrowRight size={16} className="text-white" />
        </button>
      </div>

      {video.link && !validationError && isDownloading && (
            <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg flex items-center gap-2 text-xs text-blue-300">
          <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
          <div className="flex-1">
            <p className="font-medium mb-0.5">Downloading and converting video...</p>
                <p className="text-blue-300/80 break-all">This may take a moment.</p>
          </div>
        </div>
      )}

      <div className="relative">
        <div className="flex items-center gap-4 my-2">
          <div className="flex-1 h-px bg-zinc-700" />
          <span className="text-xs text-gray-500">{t('videoRanking.video.or')}</span>
          <div className="flex-1 h-px bg-zinc-700" />
        </div>
        <div
              onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}
              className={`flex items-center gap-4 p-3 rounded-lg transition-colors ${isDragging ? 'border-2 border-blue-500 bg-blue-500/10' : 'bg-transparent'}`}
        >
          <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center flex-shrink-0">
            <Upload size={18} className="text-blue-400" />
          </div>
          <div className="flex-1">
            <p className="text-sm text-white font-medium">{t('videoRanking.video.dragDrop')}</p>
            <p className="text-xs text-gray-500">{t('videoRanking.video.fileInfo')}</p>
          </div>
              <button onClick={() => fileInputRef.current?.click()} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-2">
            <Upload size={14} />
            {t('videoRanking.video.browse')}
          </button>
        </div>
            <input ref={fileInputRef} type="file" accept="video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }} />
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════════
         Editing tools – only shown when a video file is loaded
         ════════════════════════════════════════════════════════════ */}
      {hasMedia && (
        <div className="space-y-3 pt-2 border-t border-white/5 min-w-0">

          {/* ── Video Drag ───────────────────────────────────── */}
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-white">Video Drag</label>
            <div
              onClick={() => onUpdate(video.id, { enableVideoDrag: !(video.enableVideoDrag ?? false) })}
              className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${(video.enableVideoDrag ?? false) ? 'bg-blue-600' : 'bg-zinc-700'}`}
            >
              <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${(video.enableVideoDrag ?? false) ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
            </div>
          </div>

          {/* ── Add Voiceover button ─────────────────────────── */}
          <button
            type="button"
            onClick={() => setShowVoiceoverModal(true)}
            className="flex items-center gap-2 px-3 py-2 bg-purple-600/20 hover:bg-purple-600/30 active:bg-purple-600/40 border border-purple-500/30 rounded-lg transition-colors"
          >
            <Mic size={15} className="text-purple-400" />
            <span className="text-sm font-medium text-purple-300">Add Voiceover</span>
          </button>

          <VoiceoverModal
            open={showVoiceoverModal}
            onClose={() => setShowVoiceoverModal(false)}
            onAdd={(audioUrl, script) => {
              onUpdate(video.id, { voiceoverUrl: audioUrl, voiceoverScript: script } as any);
            }}
          />

          {/* ── Video Preview Player ───────────────────────────── */}
          <div
            className={`rounded-lg overflow-hidden bg-black ${isMobile ? 'mx-auto' : ''}`}
            style={isMobile ? { width: 275 } : undefined}
          >
            <div
              className={`relative ${isMobile ? '' : 'aspect-video'}`}
              style={isMobile ? { width: 275, height: 488.88 } : undefined}
            >
              {stableVideoUrl && (() => {
                const cv = video.cropEnabled && video.cropValues ? video.cropValues : null;
                const clipStyle: React.CSSProperties = cv
                  ? { clipPath: `inset(${cv.top}% ${cv.right}% ${cv.bottom}% ${cv.left}%)` }
                  : {};
                return (
                  <video
                    ref={videoRef}
                    src={stableVideoUrl}
                    className={`absolute inset-0 w-full h-full ${isMobile ? 'object-cover' : 'object-contain'}`}
                    style={clipStyle}
                    playsInline
                    preload="metadata"
                    muted={previewMuted}
                    onLoadedMetadata={() => { if (videoRef.current) setPreviewDuration(videoRef.current.duration || 0); }}
                    onTimeUpdate={() => { if (videoRef.current) setPreviewTime(videoRef.current.currentTime); }}
                    onEnded={() => setPreviewPlaying(false)}
                  />
                );
              })()}
              {/* Warnings overlay (non-blocking) */}
              {validationWarnings.length > 0 && (
                <div className="absolute top-0 left-0 right-0 z-30 px-2 pt-2 pointer-events-none">
                  {validationWarnings.map((w, i) => (
                    <div key={i} className="bg-yellow-500/80 backdrop-blur-sm rounded px-2 py-1 mb-1 text-black text-[10px] font-medium leading-tight">
                      ⚠️ {w}
                    </div>
                  ))}
                </div>
              )}
              {/* Center play overlay (paused state) */}
              {!previewPlaying && (
                <button
                  type="button"
                  onClick={() => setPreviewPlaying(true)}
                  className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/20 transition-colors z-10"
                >
                  <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center shadow-lg">
                    <Play size={22} className="text-white ml-0.5" />
                  </div>
                </button>
              )}

              {/* ── Mobile: overlay controls at bottom of video ── */}
              {isMobile && (
                <div className="absolute bottom-0 left-0 right-0 z-20 bg-black/50 backdrop-blur-sm">
                  {/* Controls row */}
                  <div className="flex items-center gap-3 px-3 py-2">
                    <button type="button" onClick={() => setPreviewPlaying(!previewPlaying)} className="text-white active:text-blue-400 transition-colors">
                      {previewPlaying ? <Pause size={18} /> : <Play size={18} />}
                    </button>
                    <span className="text-xs text-white/80 tabular-nums">{formatTime(previewTime)}</span>
                    <button type="button" onClick={() => setPreviewMuted(!previewMuted)} className="text-white active:text-blue-400 transition-colors">
                      {previewMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                    </button>
                    <button type="button" onClick={() => videoRef.current?.requestFullscreen?.().catch(() => {})} className="text-white active:text-blue-400 transition-colors">
                      <Maximize2 size={18} />
                    </button>
                    <button type="button" className="ml-auto text-white active:text-blue-400 transition-colors">
                      <MoreVertical size={18} />
                    </button>
                  </div>
                  {/* Progress bar / timeline */}
                  <div
                    className="h-1 bg-white/20 cursor-pointer"
                    onClick={handleProgressClick}
                  >
                    <div
                      className="h-full bg-blue-500 transition-[width] duration-100"
                      style={{ width: `${previewDuration > 0 ? (previewTime / previewDuration) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* ── Desktop: controls bar below video ── */}
            {!isMobile && (
              <div className="px-3 py-2 bg-zinc-900 space-y-1.5">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setPreviewPlaying(!previewPlaying)} className="text-white hover:text-blue-400 transition-colors shrink-0">
                    {previewPlaying ? <Pause size={16} /> : <Play size={16} />}
                  </button>
                  <span className="text-xs text-zinc-400 tabular-nums shrink-0">{formatTime(previewTime)}</span>
                  <button type="button" onClick={() => setPreviewMuted(!previewMuted)} className="text-white hover:text-blue-400 transition-colors shrink-0">
                    {previewMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </button>
                  <button type="button" onClick={() => videoRef.current?.requestFullscreen?.().catch(() => {})} className="text-white hover:text-blue-400 transition-colors shrink-0">
                    <Maximize2 size={16} />
                  </button>
                  <span className="text-xs text-zinc-500 tabular-nums ml-auto shrink-0">
                    {formatTime(previewDuration)}
                  </span>
                </div>
                <div
                  className="h-1.5 bg-zinc-700 rounded-full cursor-pointer"
                  onClick={handleProgressClick}
                >
                  <div
                    className="h-full bg-blue-500 rounded-full transition-[width] duration-100"
                    style={{ width: `${previewDuration > 0 ? (previewTime / previewDuration) * 100 : 0}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* ── Crop toggle + crop panel ────────────────────────── */}
          <div className="space-y-2">
            <label className="flex items-center justify-between cursor-pointer">
              <div className="flex items-center gap-2">
                <Crop size={15} className="text-zinc-400" />
                <span className="text-sm text-white font-medium">Crop</span>
              </div>
              <div
                onClick={() => onUpdate(video.id, { cropEnabled: !video.cropEnabled })}
                className={`w-9 h-5 rounded-full transition-colors relative ${video.cropEnabled ? 'bg-blue-600' : 'bg-zinc-700'}`}
              >
                <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${video.cropEnabled ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
              </div>
            </label>

            {video.cropEnabled && (() => {
              const cv = video.cropValues || { top: 0, right: 0, bottom: 0, left: 0 };
              const updateCrop = (key: 'top' | 'right' | 'bottom' | 'left', val: number) =>
                onUpdate(video.id, { cropValues: { ...cv, [key]: Math.max(0, Math.min(50, val)) } });
              return (
                <div className="space-y-3 p-3 bg-zinc-800/60 rounded-lg border border-white/5">
                  {(['top', 'right', 'left', 'bottom'] as const).map((side) => (
                    <div key={side}>
                      <label className="block text-xs text-zinc-400 mb-1.5 capitalize">{side}: {cv[side]}</label>
        <input
                        type="range"
                        min="0"
                        max="50"
                        value={cv[side]}
                        onChange={(e) => updateCrop(side, Number(e.target.value))}
                        className="w-full h-1.5 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                      />
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* ── Start/End time + ruler timeline ─────────────────── */}
          {(() => {
            soundEffectsRef.current = video.soundEffects;
            const dur = video.duration || 30;
            const trimS = video.trimStart || 0;
            const trimE = video.trimEnd ?? dur;
            const rulerRef = { current: null as HTMLDivElement | null };
            const clampTime = (v: number) => Math.round(Math.max(0, Math.min(dur, v)) * 10) / 10;

            const RULER_PAD_LEFT = 17;
            const RULER_PAD_RIGHT = 34;
            const RULER_HEIGHT = 100;
            const RULER_TIME_SCALE_HEIGHT = 48;
            const PX_PER_SEC = (dur < 7 && rulerViewportWidth > 0)
              ? (rulerViewportWidth - RULER_PAD_LEFT - RULER_PAD_RIGHT) / dur
              : 40;
            const timeToPx = (t: number) => RULER_PAD_LEFT + t * PX_PER_SEC;

            const handleRulerDrag = (e: React.MouseEvent | React.TouchEvent, which: 'start' | 'end') => {
              e.preventDefault();
              e.stopPropagation();
              const ruler = rulerRef.current;
              if (!ruler) return;

              const move = (clientX: number) => {
                const rect = ruler.getBoundingClientRect();
                const scrollLeft = ruler.scrollLeft || 0;
                const contentX = clientX - rect.left + scrollLeft - RULER_PAD_LEFT;
                const time = clampTime(contentX / PX_PER_SEC);
                if (which === 'start') {
                  handleTrimChange(Math.min(time, trimE - 0.1), trimE);
                } else {
                  handleTrimChange(trimS, Math.max(time, trimS + 0.1));
                }
              };

              const onMouseMove = (ev: MouseEvent) => move(ev.clientX);
              const onTouchMove = (ev: TouchEvent) => { ev.preventDefault(); if (ev.touches[0]) move(ev.touches[0].clientX); };
              const onEnd = () => {
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', onEnd);
                window.removeEventListener('touchmove', onTouchMove);
                window.removeEventListener('touchend', onEnd);
              };
              window.addEventListener('mousemove', onMouseMove);
              window.addEventListener('mouseup', onEnd);
              window.addEventListener('touchmove', onTouchMove, { passive: false });
              window.addEventListener('touchend', onEnd);
            };

            const handleSfxBlockDrag = (e: React.MouseEvent | React.TouchEvent, sfxId: string, sfxDuration: number, blockStartFallback: number) => {
              e.preventDefault();
              e.stopPropagation();
              const ruler = rulerRef.current;
              if (!ruler) return;
              const list = soundEffectsRef.current || [];
              const effect = list.find((s) => s.id === sfxId);
              const initialStartTime = effect?.startTime ?? blockStartFallback;
              const maxStart = Math.max(trimS, trimE - sfxDuration);
              const clientX0 = 'touches' in e ? e.touches[0].clientX : e.clientX;
              const rect0 = ruler.getBoundingClientRect();
              const scrollLeft0 = ruler.scrollLeft || 0;
              const contentX0 = clientX0 - rect0.left + scrollLeft0 - RULER_PAD_LEFT;
              const timeAtPointer0 = contentX0 / PX_PER_SEC;
              const dragOffsetTime = initialStartTime - timeAtPointer0;
              const videoId = video.id;

              const move = (clientX: number) => {
                const rect = ruler.getBoundingClientRect();
                const scrollLeft = ruler.scrollLeft || 0;
                const contentX = clientX - rect.left + scrollLeft - RULER_PAD_LEFT;
                const timeAtPointer = contentX / PX_PER_SEC;
                let time = Math.round((timeAtPointer + dragOffsetTime) * 10) / 10;
                time = Math.max(trimS, Math.min(maxStart, time));
                const currentList = soundEffectsRef.current || [];
                const newList = currentList.map((s) =>
                  s.id === sfxId ? { ...s, startTime: time } : s
                ) as SoundEffect[];
                soundEffectsRef.current = newList;
                onUpdate(videoId, { soundEffects: newList } as any);
              };

              const onMouseMove = (ev: MouseEvent) => move(ev.clientX);
              const onTouchMove = (ev: TouchEvent) => { ev.preventDefault(); if (ev.touches[0]) move(ev.touches[0].clientX); };
              const onEnd = () => {
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', onEnd);
                window.removeEventListener('touchmove', onTouchMove);
                window.removeEventListener('touchend', onEnd);
              };
              window.addEventListener('mousemove', onMouseMove);
              window.addEventListener('mouseup', onEnd);
              window.addEventListener('touchmove', onTouchMove, { passive: false });
              window.addEventListener('touchend', onEnd);
            };

            const minorStep = dur > 10 ? 1 : 0.5;

            return (
              <div className="space-y-2 min-w-0 overflow-hidden">
                {/* Number inputs */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Start Time (seconds)</label>
                    <input
                      type="number"
                      min="0"
                      max={trimE}
                      step="0.1"
                      value={trimS.toFixed(1)}
                      onChange={(e) => handleTrimChange(clampTime(Number(e.target.value)), trimE)}
                      className="w-full px-3 py-2 bg-zinc-800 border border-white/5 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">End Time (seconds)</label>
                    <input
                      type="number"
                      min={trimS}
                      max={dur}
                      step="0.1"
                      value={trimE.toFixed(1)}
                      onChange={(e) => handleTrimChange(trimS, clampTime(Number(e.target.value)))}
                      className="w-full px-3 py-2 bg-zinc-800 border border-white/5 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500 tabular-nums"
                    />
                  </div>
                </div>

                {/* Ruler timeline: fixed 100px height, fixed px-per-second spacing (snippet-style) */}
                {(() => {
                  const sfxList = video.soundEffects || [];
                  const sfxTimelineColors = ['#3b82f6', '#22c55e', '#f97316', '#a855f7', '#14b8a6', '#eab308', '#ec4899', '#ef4444'];
                  const rulerContentWidth = timeToPx(dur) + RULER_PAD_RIGHT;
                  return (
                <div
                  ref={(el) => {
                    const prev = rulerElRef.current;
                    rulerElRef.current = el;
                    rulerRef.current = el;
                    if (prev && prev !== el) {
                      prev.removeEventListener('wheel', rulerWheelHandler);
                    }
                    if (rulerResizeObserverRef.current) {
                      rulerResizeObserverRef.current.disconnect();
                      rulerResizeObserverRef.current = null;
                    }
                    if (el) {
                      el.addEventListener('wheel', rulerWheelHandler, { passive: false });
                      if (dur < 7) {
                        setRulerViewportWidth(el.clientWidth);
                        const ro = new ResizeObserver(() => setRulerViewportWidth(el!.clientWidth));
                        ro.observe(el);
                        rulerResizeObserverRef.current = ro;
                      }
                      // Scroll to end only for a ruler we haven't scrolled yet; same el after ref(null) won't scroll (fixes Strict Mode + drag re-renders)
                      if (dur > 0 && rulerScrolledToEndRef.current !== el) {
                        rulerScrolledToEndRef.current = el;
                        const endPx = timeToPx(trimE);
                        const needScroll = el.scrollWidth > el.clientWidth && endPx > el.clientWidth - RULER_PAD_RIGHT - 40;
                        if (needScroll) el.scrollLeft = Math.max(0, endPx - el.clientWidth + RULER_PAD_RIGHT + 60);
                      }
                    }
                  }}
                  className="relative select-none overflow-x-scroll overflow-y-hidden rounded-lg border border-zinc-700 bg-zinc-900 w-full max-w-full min-w-0 ruler-timeline-scroll touch-pan-x"
                  style={{
                    height: RULER_HEIGHT,
                    paddingLeft: RULER_PAD_LEFT,
                    paddingRight: RULER_PAD_RIGHT,
                  }}
                >
                  <div className="relative flex-shrink-0" style={{ height: '100%', width: rulerContentWidth }}>
                    {/* Selected range highlight */}
                    <div
                      className="absolute top-0 bottom-0 bg-zinc-700/40"
                      style={{
                        left: timeToPx(trimS),
                        width: (trimE - trimS) * PX_PER_SEC,
                      }}
                    />
                    {/* Sound effect overlay blocks (below time scale so they don't obscure ticks/labels) */}
                    {sfxList.map((sfx, i) => {
                      const blockStart = sfx.startTime ?? (trimS + (i * (trimE - trimS) / sfxList.length));
                      const leftPx = timeToPx(blockStart);
                      const sfxBlockWidthPx = Math.min(sfx.duration * PX_PER_SEC, 80);
                      return (
                        <div
                          key={sfx.id}
                          role="button"
                          tabIndex={0}
                          className="absolute left-0 flex items-center gap-0.5 px-0.5 overflow-hidden z-[1] cursor-grab active:cursor-grabbing touch-none"
                          style={{
                            left: leftPx,
                            top: RULER_TIME_SCALE_HEIGHT,
                            height: RULER_HEIGHT - RULER_TIME_SCALE_HEIGHT,
                            width: sfxBlockWidthPx,
                            backgroundColor: sfxTimelineColors[i % sfxTimelineColors.length],
                            borderRight: '1px solid rgba(0,0,0,0.3)',
                          }}
                          onMouseDown={(e) => { if (e.button === 0) handleSfxBlockDrag(e, sfx.id, sfx.duration, blockStart); }}
                          onTouchStart={(e) => handleSfxBlockDrag(e, sfx.id, sfx.duration, blockStart)}
                        >
                          <span className="text-[7px] font-bold text-white truncate leading-none pointer-events-none">
                            {i + 1}. {sfx.name.replace(/_/g, ' ').split(' ')[0].substring(0, 3)}...
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const updated = sfxList.filter((s) => s.id !== sfx.id);
                              onUpdate(video.id, { soundEffects: updated } as any);
                            }}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="flex-shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
                          >
                            <X size={7} className="text-white" strokeWidth={3} />
                          </button>
                        </div>
                      );
                    })}
                    {/* Tick marks: minor 1px/15px gray, half-second 2px/22px #ccc, integer 2px/30px white + label */}
                    {Array.from({ length: Math.ceil(dur / minorStep) + 1 }, (_, i) => i * minorStep).filter((t) => t <= dur).map((t) => {
                      const left = timeToPx(t);
                      const isInteger = t % 1 === 0;
                      const isHalf = !isInteger && t % 0.5 === 0;
                      const tickHeight = isInteger ? 30 : isHalf ? 22 : 15;
                      const tickWidth = isInteger || isHalf ? 2 : 1;
                      const tickColor = isInteger ? 'rgb(255,255,255)' : isHalf ? 'rgb(204,204,204)' : 'rgb(153,153,153)';
                      return (
                        <div key={t} className="absolute top-0" style={{ left: left - tickWidth / 2 }}>
                          <div style={{ width: tickWidth, height: tickHeight, background: tickColor }} />
                          {isInteger && (
                            <span
                              className="absolute font-bold text-white tabular-nums whitespace-nowrap"
                              style={{ top: 32, left: -8, width: 16, textAlign: 'center', fontSize: 13 }}
                            >
                              {Math.floor(t)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {/* Start handle (green) — snippet: 3px, 120px height, rgb(40,167,69); touch-action: none so handle drag wins over ruler scroll */}
                    <div
                      className="absolute cursor-ew-resize z-[4] rounded-sm"
                      style={{
                        left: timeToPx(trimS) - 1.5,
                        top: 0,
                        width: 3,
                        height: RULER_HEIGHT,
                        backgroundColor: 'rgb(40, 167, 69)',
                        boxShadow: '0 0 3px rgba(0,0,0,0.3)',
                        touchAction: 'none',
                      }}
                      onMouseDown={(e) => handleRulerDrag(e, 'start')}
                      onTouchStart={(e) => handleRulerDrag(e, 'start')}
                    >
                      <div
                        className="absolute rounded px-1.5 py-0.5 text-white text-xs font-semibold tabular-nums whitespace-nowrap"
                        style={{
                          backgroundColor: 'rgb(40, 167, 69)',
                          top: 0,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          cursor: 'ew-resize',
                        }}
                      >
                        Start: {trimS.toFixed(1)}
                      </div>
                    </div>
                    {/* End handle (red) — snippet: 3px, 120px height, rgb(220,53,69); touch-action: none so handle drag wins over ruler scroll */}
                    <div
                      className="absolute cursor-ew-resize z-[4] rounded-sm"
                      style={{
                        left: timeToPx(trimE) - 1.5,
                        top: 0,
                        width: 3,
                        height: RULER_HEIGHT,
                        backgroundColor: 'rgb(220, 53, 69)',
                        boxShadow: '0 0 3px rgba(0,0,0,0.3)',
                        touchAction: 'none',
                      }}
                      onMouseDown={(e) => handleRulerDrag(e, 'end')}
                      onTouchStart={(e) => handleRulerDrag(e, 'end')}
                    >
                      <div
                        className="absolute rounded px-1.5 py-0.5 text-white text-xs font-semibold tabular-nums whitespace-nowrap"
                        style={{
                          backgroundColor: 'rgb(220, 53, 69)',
                          top: 20,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          cursor: 'ew-resize',
                        }}
                      >
                        End: {trimE.toFixed(1)}
                      </div>
                    </div>
                  </div>
                </div>
                );
                })()}
              </div>
            );
          })()}

          {/* ── Clip Timing (hidden, kept for later use) ────────── */}
          {false && (
        <ClipTimingControl
          clipDuration={video.clipDuration || 5}
          trimStart={video.trimStart || 0}
          trimEnd={video.trimEnd}
          videoDuration={video.duration || 30}
          onDurationChange={handleTimingChange}
          onTrimChange={handleTrimChange}
              allowTrim={true}
            />
          )}

          {/* ── Sound Effects Section ──────────────────────────── */}
          {hasMedia && (() => {
            const sfxList = video.soundEffects || [];
            const sfxColors = [
              { bg: '#3b82f6', text: '#fff' },   // blue
              { bg: '#f97316', text: '#fff' },   // orange
              { bg: '#14b8a6', text: '#fff' },   // teal
              { bg: '#eab308', text: '#fff' },   // amber/yellow
              { bg: '#a855f7', text: '#fff' },   // purple
              { bg: '#ec4899', text: '#fff' },   // pink
              { bg: '#22c55e', text: '#fff' },   // green
              { bg: '#ef4444', text: '#fff' },   // red
            ];
            return (
              <div className="space-y-2">
                {/* Sound Effects list */}
                {sfxList.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-zinc-300 mb-2">
                      Sound Effects ({sfxList.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {sfxList.map((sfx, i) => {
                        const color = sfxColors[i % sfxColors.length];
                        return (
                          <span
                            key={sfx.id}
                            className="inline-flex items-center gap-0.5 px-1.5 py-px rounded-full text-[10px] font-semibold cursor-default leading-none"
                            style={{ backgroundColor: color.bg, color: color.text }}
                          >
                            {sfx.name}
                            <button
                              type="button"
                              onClick={() => {
                                const updated = sfxList.filter((s) => s.id !== sfx.id);
                                onUpdate(video.id, { soundEffects: updated } as any);
                              }}
                              className="ml-0.5 opacity-80 hover:opacity-100 transition-opacity"
                            >
                              <X size={11} strokeWidth={3} />
                            </button>
                          </span>
                        );
                      })}
      </div>
                  </div>
                )}

                {/* Add Sound button */}
                <div className="flex justify-end pr-1 pb-1">
                  <button
                    type="button"
                    onClick={() => setShowSoundModal(true)}
                    className="flex items-center gap-1.5 px-4 py-1.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 active:from-indigo-700 active:to-blue-700 rounded-full text-white font-semibold text-xs transition-all shadow-lg shadow-indigo-500/20"
                  >
                    Add Sound
                    <Plus size={12} />
                  </button>
                </div>

                <SoundEffectsModal
                  open={showSoundModal}
                  onClose={() => setShowSoundModal(false)}
                  existingSounds={sfxList}
                  onAdd={(effect) => {
                    const trimS = video.trimStart ?? 0;
                    onUpdate(video.id, { soundEffects: [...sfxList, { ...effect, startTime: trimS }] } as any);
                  }}
                />
              </div>
            );
          })()}

          {/* ── Video Number Appearance ────────────────────────── */}
          <CollapsibleSection title={`Video Number ${index + 1} Appearance`} icon={Sparkles}>
            {(() => {
              const numApp = video.numberAppearance || { font: 'Archivo Black', bold: true, color: '#ffffff', strokeWidth: 1, strokeColor: '#000000', fontSize: 28 };
              const updateNum = (patch: Partial<typeof numApp>) =>
                onUpdate(video.id, { numberAppearance: { ...numApp, ...patch } } as any);
              return (
                <div className="space-y-4">
                  {/* Preview */}
                  <div className="flex justify-center py-3 bg-zinc-900 rounded-lg">
                    <span
                      style={{
                        fontFamily: numApp.font,
                        fontWeight: numApp.bold ? 'bold' : 'normal',
                        fontSize: 48,
                        color: numApp.color,
                        WebkitTextStroke: `${numApp.strokeWidth}px ${numApp.strokeColor}`,
                        paintOrder: 'stroke fill',
                        lineHeight: 1,
                      }}
                    >
                      {index + 1}.
                    </span>
                  </div>

                  {/* Font */}
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Font</label>
                    <div className="flex items-center gap-2">
                      <select
                        value={numApp.font}
                        onChange={(e) => updateNum({ font: e.target.value })}
                        className="flex-1 h-9 px-2 bg-zinc-800 border border-white/10 rounded-lg text-sm text-white outline-none focus:border-blue-500 appearance-none cursor-pointer"
                        style={{ fontFamily: numApp.font }}
                      >
                        {NUMBER_FONT_OPTIONS.map((f) => (
                          <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => updateNum({ bold: !numApp.bold })}
                        className={`w-9 h-9 flex items-center justify-center rounded-lg text-sm font-black transition-colors ${numApp.bold ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400 border border-white/10 hover:bg-zinc-700'}`}
                      >
                        B
                      </button>
                    </div>
                  </div>

                  {/* Font Color */}
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Font Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={numApp.color}
                        onChange={(e) => updateNum({ color: e.target.value })}
                        className="w-8 h-8 bg-transparent border border-white/10 rounded cursor-pointer"
                      />
                      <input
                        type="text"
                        value={numApp.color}
                        onChange={(e) => updateNum({ color: e.target.value })}
                        className="flex-1 h-9 px-3 bg-zinc-800 border border-white/10 rounded-lg text-sm text-white font-mono outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Stroke Width */}
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Stroke Width</label>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min="0"
                        max="20"
                        value={numApp.strokeWidth}
                        onChange={(e) => updateNum({ strokeWidth: Number(e.target.value) })}
                        className="flex-1 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                      />
                      <span className="text-xs text-zinc-300 font-mono w-10 text-right">{numApp.strokeWidth} px</span>
                    </div>
                  </div>

                  {/* Stroke Color */}
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Stroke Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={numApp.strokeColor}
                        onChange={(e) => updateNum({ strokeColor: e.target.value })}
                        className="w-8 h-8 bg-transparent border border-white/10 rounded cursor-pointer"
                      />
                      <input
                        type="text"
                        value={numApp.strokeColor}
                        onChange={(e) => updateNum({ strokeColor: e.target.value })}
                        className="flex-1 h-9 px-3 bg-zinc-800 border border-white/10 rounded-lg text-sm text-white font-mono outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
          </CollapsibleSection>

          {/* ── Video Title ────────────────────────────────────── */}
          <CollapsibleSection title="Video Title" icon={Type}>
            {(() => {
              const tov = video.titleOverlay || { enabled: false, text: '', fontSize: 28, color: '#ffffff', fontFamily: 'Arial', bold: false, strokeWidth: 2, strokeColor: '#000000', position: 'bottom' as const };
              const defaultNumApp = { font: 'Archivo Black', bold: true, color: '#ffffff', strokeWidth: 1, strokeColor: '#000000', fontSize: 28 };
              const numApp = video.numberAppearance || defaultNumApp;
              const updateTov = (patch: Partial<typeof tov>) => {
                const next = { ...tov, ...patch };
                onUpdate(video.id, { titleOverlay: next } as any);
                if ('fontSize' in patch && patch.fontSize != null) {
                  onUpdate(video.id, { numberAppearance: { ...numApp, fontSize: patch.fontSize } } as any);
                }
              };
              const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72];
              return (
                <div className="space-y-3">
                  {/* Toolbar row */}
                  <div className="flex items-center gap-1 bg-zinc-800 rounded-lg p-1 flex-wrap">
                    {/* Emoji placeholder */}
                    <button type="button" className="w-8 h-8 flex items-center justify-center rounded hover:bg-zinc-700 text-base transition-colors">😊</button>

                    {/* Font selector */}
                    <select
                      value={tov.fontFamily || 'Arial'}
                      onChange={(e) => updateTov({ fontFamily: e.target.value })}
                      className="h-8 px-1.5 bg-zinc-700 border-none rounded text-xs text-white outline-none cursor-pointer appearance-none max-w-[80px]"
                      style={{ fontFamily: tov.fontFamily || 'Arial' }}
                    >
                      {NUMBER_FONT_OPTIONS.map((f) => (
                        <option key={f} value={f} style={{ fontFamily: f }}>A<sup>a</sup> {f.length > 10 ? f.substring(0, 10) + '…' : f}</option>
                      ))}
                    </select>

                    {/* Font size */}
                    <select
                      value={tov.fontSize ?? 28}
                      onChange={(e) => updateTov({ fontSize: Number(e.target.value) })}
                      className="h-8 px-1.5 bg-zinc-700 border-none rounded text-xs text-white outline-none cursor-pointer appearance-none w-12"
                      title="Title size"
                    >
                      {FONT_SIZES.map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>

                    {/* Bold */}
                    <button
                      type="button"
                      onClick={() => updateTov({ bold: !tov.bold })}
                      className={`w-8 h-8 flex items-center justify-center rounded text-sm font-black transition-colors ${tov.bold ? 'bg-blue-600 text-white' : 'bg-zinc-700 text-zinc-400 hover:bg-zinc-600'}`}
                    >
                      B
                    </button>

                    {/* More menu: Position + Show title */}
                    <div className="relative ml-auto" ref={titleOverlayMenuRef}>
                      <button
                        type="button"
                        onClick={() => setShowTitleOverlayMenu((v) => !v)}
                        className={`w-8 h-8 flex items-center justify-center rounded transition-colors ${showTitleOverlayMenu ? 'bg-zinc-600 text-white' : 'hover:bg-zinc-700 text-zinc-400'}`}
                        title="More options"
                      >
                        <MoreVertical size={14} />
                      </button>
                      {showTitleOverlayMenu && (
                        <div className="absolute right-0 top-full mt-1 py-1 min-w-[140px] bg-zinc-800 border border-zinc-600 rounded-lg shadow-xl z-50">
                          <div className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-zinc-500">Position</div>
                          {(['top', 'center', 'bottom'] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => { updateTov({ position: pos }); setShowTitleOverlayMenu(false); }}
                              className={`w-full px-3 py-1.5 text-left text-xs capitalize ${tov.position === pos ? 'bg-blue-600/30 text-blue-200' : 'text-zinc-200 hover:bg-zinc-700'}`}
                            >
                              {pos}
                            </button>
                          ))}
                          <div className="border-t border-zinc-700 my-1" />
                          <label className="flex items-center gap-2 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={!!tov.enabled}
                              onChange={(e) => { updateTov({ enabled: e.target.checked }); setShowTitleOverlayMenu(false); }}
                              className="rounded border-zinc-600 bg-zinc-700 text-blue-500 focus:ring-blue-500"
                            />
                            Show title on video
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Text input */}
                  <textarea
                    value={tov.text}
                    onChange={(e) => updateTov({ text: e.target.value })}
                    placeholder="Enter title..."
                    rows={2}
                    className="w-full px-3 py-2 bg-zinc-800 border border-white/5 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 resize-none"
                    style={{
                      fontFamily: tov.fontFamily || 'Arial',
                      fontWeight: tov.bold ? 'bold' : 'normal',
                      fontSize: (tov.fontSize ?? 28),
                    }}
                  />

                  {/* Title Stroke */}
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Title Stroke</label>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min="0"
                        max="20"
                        value={tov.strokeWidth ?? 2}
                        onChange={(e) => updateTov({ strokeWidth: Number(e.target.value) })}
                        className="flex-1 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                      />
                      <span className="text-xs text-zinc-300 font-mono w-10 text-right">{tov.strokeWidth ?? 2}px</span>
                    </div>
                  </div>

                  {/* Stroke Color */}
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={tov.strokeColor || '#000000'}
                      onChange={(e) => updateTov({ strokeColor: e.target.value })}
                      className="w-8 h-8 bg-transparent border border-white/10 rounded cursor-pointer"
                    />
                    <input
                      type="text"
                      value={tov.strokeColor || '#000000'}
                      onChange={(e) => updateTov({ strokeColor: e.target.value })}
                      className="flex-1 h-9 px-3 bg-zinc-800 border border-white/10 rounded-lg text-sm text-white font-mono outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              );
            })()}
          </CollapsibleSection>

          {/* ── Text Animations ─────────────────────────────────── */}
          <CollapsibleSection title="Text Animations" icon={Sparkles}>
            <div className="space-y-3">
              {/* Type */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Type</label>
                <select
                  value={video.textAnimation || 'none'}
                  onChange={(e) => onUpdate(video.id, { textAnimation: e.target.value as any })}
                  className="w-full h-10 px-3 bg-zinc-900 border border-white/10 rounded-lg text-sm text-white outline-none focus:border-blue-500 appearance-none cursor-pointer"
                >
                  {TEXT_ANIMATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* Duration */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Duration, sec</label>
                <input
                  type="number"
                  min="0.1"
                  max="10"
                  step="0.1"
                  value={video.textAnimationDuration ?? 1.0}
                  onChange={(e) => onUpdate(video.id, { textAnimationDuration: Number(e.target.value) } as any)}
                  className="w-full h-10 px-3 bg-zinc-900 border border-white/10 rounded-lg text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              {/* Start Delay */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Start Delay, sec</label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.1"
                  value={video.textAnimationDelay ?? 0.0}
                  onChange={(e) => onUpdate(video.id, { textAnimationDelay: Number(e.target.value) } as any)}
                  className="w-full h-10 px-3 bg-zinc-900 border border-white/10 rounded-lg text-sm text-white outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </CollapsibleSection>

          {/* ── Clip Volume ─────────────────────────────────────── */}
          <div className="p-3 bg-zinc-800/50 rounded-lg space-y-2">
            <div className="flex items-center gap-2">
              <Volume2 size={15} className="text-zinc-400" />
              <span className="text-sm text-white font-medium">Clip Volume: {video.volume ?? 100}%</span>
            </div>
            <input
              type="range"
              min="0" max="200"
              value={video.volume ?? 100}
              onChange={(e) => onUpdate(video.id, { volume: Number(e.target.value) })}
              className="w-full h-1.5 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
          </div>

          {/* ── Transition ──────────────────────────────────────── */}
          <div className="p-3 bg-zinc-800/50 rounded-lg space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Film size={15} className="text-zinc-400" />
                <span className="text-sm text-white font-medium">Transition</span>
              </div>
              <button
                type="button"
                onClick={() => setShowTransitionModal(true)}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                Add Transition
              </button>
            </div>
            <p className="text-xs text-zinc-500 bg-zinc-900 rounded-lg px-3 py-2 text-center">
              {video.transition?.type && video.transition.type !== 'none'
                ? `${TRANSITION_OPTIONS.find((t) => t.id === video.transition!.type)?.label || video.transition.type}`
                : 'No transition selected'}
            </p>
          </div>

          <TransitionsModal
            open={showTransitionModal}
            onClose={() => setShowTransitionModal(false)}
            currentType={video.transition?.type}
            onAdd={(type) => {
              onUpdate(video.id, { transition: { type, duration: video.transition?.duration || 0.5 } });
            }}
          />

          {/* ── Caption Editor (hidden - do not display) ──────────────────────── */}
          {false && (
          <CaptionEditor
            caption={video.caption}
            clipDuration={video.clipDuration || 5}
            onChange={handleCaptionChange}
          />
          )}
        </div>
      )}

      {/* When no video uploaded, do not show clip duration / timing */}
    </div>
  );
};
