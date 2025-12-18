import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { ArrowLeft, Upload, Play, Pause, Download, Volume2, VolumeX, ChevronRight, Sparkles, Eye, Sliders } from 'lucide-react';
import { FileUploadZone } from '../../shared/FileUploadZone';
import { ProgressOverlay } from '../../shared/ProgressOverlay';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePaywall } from '../../../hooks/usePaywall';
import type { StreamerBlurState } from './types';
import {
  INITIAL_STATE,
  BLUR_INTENSITY_MIN,
  BLUR_INTENSITY_MAX,
  BLUR_HEIGHT_MIN,
  BLUR_HEIGHT_MAX,
  GENERATION,
} from './constants';

interface StreamerBlurProps {
  onBack: () => void;
}

export const StreamerBlur = ({ onBack }: StreamerBlurProps) => {
  const { t } = useTranslation();
  const { requireSubscription } = usePaywall();
  const [state, setState] = useState<StreamerBlurState>(INITIAL_STATE);
  const [validationError, setValidationError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const exportedUrl = useMemo(() => (state.exportedBlob ? URL.createObjectURL(state.exportedBlob) : null), [state.exportedBlob]);

  const updateState = useCallback(<K extends keyof StreamerBlurState>(key: K, value: StreamerBlurState[K]) => {
    setState(prev => ({ ...prev, [key]: value }));
    setValidationError(null);
  }, []);

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }
      if (state.uploadedFileUrl) {
        URL.revokeObjectURL(state.uploadedFileUrl);
      }
      if (exportedUrl) {
        URL.revokeObjectURL(exportedUrl);
      }
    };
  }, [state.uploadedFileUrl, exportedUrl]);

  const handleFileSelect = useCallback((file: File) => {
    if (state.uploadedFileUrl) {
      URL.revokeObjectURL(state.uploadedFileUrl);
    }
    const url = URL.createObjectURL(file);
    setState(prev => ({
      ...prev,
      uploadedFile: file,
      uploadedFileUrl: url,
      isGenerated: false,
      exportedBlob: null,
    }));
    setValidationError(null);
  }, [state.uploadedFileUrl]);

  const handleFileRemove = useCallback(() => {
    if (state.uploadedFileUrl) {
      URL.revokeObjectURL(state.uploadedFileUrl);
    }
    setState(prev => ({
      ...prev,
      uploadedFile: null,
      uploadedFileUrl: null,
      isGenerated: false,
      exportedBlob: null,
    }));
    setValidationError(null);
  }, [state.uploadedFileUrl]);

  const handleVideoUrlChange = useCallback((url: string) => {
    setState(prev => ({
      ...prev,
      videoUrl: url,
      uploadedFile: null,
      uploadedFileUrl: null,
      isGenerated: false,
      exportedBlob: null,
    }));
    setValidationError(null);
  }, []);

  const handleVideoLoadedMetadata = useCallback(() => {
    if (videoRef.current) {
      updateState('duration', videoRef.current.duration);
    }
  }, [updateState]);

  const handleTimeUpdate = useCallback(() => {
    if (videoRef.current) {
      updateState('currentTime', videoRef.current.currentTime);
    }
  }, [updateState]);

  const handlePlayPause = useCallback(() => {
    if (!videoRef.current) return;
    if (state.isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    updateState('isPlaying', !state.isPlaying);
  }, [state.isPlaying, updateState]);

  const handleToggleMute = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.muted = !state.isMuted;
      updateState('isMuted', !state.isMuted);
    }
  }, [state.isMuted, updateState]);

  const applyBlurEffect = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return null;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const topBlurHeight = (state.blurTopHeight / 100) * canvas.height;
    const bottomBlurHeight = (state.blurBottomHeight / 100) * canvas.height;
    ctx.filter = `blur(${state.blurIntensity}px)`;
    ctx.globalCompositeOperation = 'source-over';

    if (topBlurHeight > 0) {
      ctx.drawImage(canvas, 0, 0, canvas.width, topBlurHeight, 0, 0, canvas.width, topBlurHeight);
    }
    if (bottomBlurHeight > 0) {
      const bottomY = canvas.height - bottomBlurHeight;
      ctx.drawImage(canvas, 0, bottomY, canvas.width, bottomBlurHeight, 0, bottomY, canvas.width, bottomBlurHeight);
    }

    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-over';

    return new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'video/webm');
    });
  }, [state.blurIntensity, state.blurTopHeight, state.blurBottomHeight]);

  const handleGenerate = useCallback(async () => {
    if (!state.uploadedFile && !state.videoUrl) {
      setValidationError(t('streamerblur.uploadRequired'));
      return;
    }

    if (!requireSubscription('Streamer Blur')) return;

    updateState('isGenerating', true);
    updateState('generationProgress', 0);

    progressIntervalRef.current = setInterval(() => {
      setState(prev => {
        const newProgress = prev.generationProgress + GENERATION.PROGRESS_STEP;
        if (newProgress >= GENERATION.MAX_PROGRESS) {
          if (progressIntervalRef.current) {
            clearInterval(progressIntervalRef.current);
          }
          return { ...prev, generationProgress: GENERATION.MAX_PROGRESS };
        }
        return { ...prev, generationProgress: newProgress };
      });
    }, GENERATION.INTERVAL_MS);

    setTimeout(async () => {
      const blob = await applyBlurEffect();
      if (blob) {
        updateState('exportedBlob', blob);
        updateState('isGenerated', true);
      } else {
        setValidationError(t('streamerblur.generateFailed'));
      }
      updateState('isGenerating', false);
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }
    }, 2000);
  }, [state.uploadedFile, state.videoUrl, applyBlurEffect, updateState, t]);

  const handleDownload = useCallback(() => {
    if (!exportedUrl) return;
    const a = document.createElement('a');
    a.href = exportedUrl;
    a.download = 'streamer-blur-video.webm';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, [exportedUrl]);

  const handleCreateNew = useCallback(() => {
    setState(INITIAL_STATE);
    setValidationError(null);
  }, []);

  const hasVideo = state.uploadedFile || state.videoUrl;

  return (
    <div className="min-h-dvh min-h-screen bg-background text-white">
      {state.isGenerating && (
        <ProgressOverlay
          title={t('streamerblur.generating')}
          progress={state.generationProgress}
        />
      )}

      <header
        className="sticky top-0 z-40 bg-background/95 backdrop-blur-sm border-b border-white/[0.06] px-4 sm:px-6 py-3 sm:py-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              onClick={onBack}
              className="w-10 h-10 sm:w-10 sm:h-10 rounded-full bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 flex items-center justify-center transition-colors touch-target touch-manipulation active:scale-95"
              type="button"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-violet-500 to-fuchsia-600 rounded-lg flex items-center justify-center">
                <Eye className="w-4 h-4 text-white" />
              </div>
              <h1 className="text-lg sm:text-xl font-semibold truncate">{t('home.streamerBlur')}</h1>
            </div>
          </div>
          <button
            className="hidden sm:flex px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-sm font-medium text-white items-center gap-2 transition-colors touch-target"
            type="button"
          >
            {t('streamerblur.viewRecent')}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="p-4 sm:p-6">
        {state.isGenerated && state.exportedBlob ? (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-zinc-900/50 border border-white/[0.06] rounded-2xl p-4 sm:p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-emerald-500/20 rounded-full flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">{t('streamerblur.videoGenerated')}</h2>
                  <p className="text-sm text-zinc-400">{t('streamerblur.videoReady')}</p>
                </div>
              </div>
              <div className="aspect-[9/16] max-w-sm mx-auto bg-black rounded-xl overflow-hidden">
                <video
                  src={exportedUrl ?? undefined}
                  controls
                  className="w-full h-full object-contain"
                />
              </div>
            </div>

            <div
              className="flex items-center justify-center gap-3"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.5rem)' }}
            >
              <button
                onClick={handleDownload}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white rounded-xl font-medium flex items-center gap-2 transition-colors touch-target touch-manipulation active:scale-95"
                type="button"
              >
                <Download className="w-5 h-5" />
                {t('streamerblur.downloadVideo')}
              </button>
              <button
                onClick={handleCreateNew}
                className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 text-white rounded-xl font-medium transition-colors touch-target touch-manipulation active:scale-95"
                type="button"
              >
                {t('streamerblur.createNew')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
            <div className="flex-1 order-2 lg:order-1">
              <div className="max-w-4xl space-y-6">
                {validationError && (
                  <div className="p-3 sm:p-4 bg-red-500/20 border border-red-500/50 rounded-xl text-red-400 text-sm">
                    {validationError}
                  </div>
                )}

                <div className="bg-zinc-900/50 border border-white/[0.06] rounded-2xl p-4 sm:p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 bg-blue-500/20 rounded-lg flex items-center justify-center">
                      <Upload className="w-4 h-4 text-blue-400" />
                    </div>
                    <h2 className="text-lg font-semibold">{t('streamerblur.uploadVideo')}</h2>
                  </div>
                  <FileUploadZone
                    onFileSelect={handleFileSelect}
                    onFileRemove={handleFileRemove}
                    uploadedFile={state.uploadedFile}
                    acceptedType="video"
                    showUrlInput={true}
                    videoUrl={state.videoUrl}
                    onVideoUrlChange={handleVideoUrlChange}
                  />
                </div>

                {hasVideo && (
                  <div className="bg-zinc-900/50 border border-white/[0.06] rounded-2xl p-4 sm:p-6 space-y-6">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 bg-violet-500/20 rounded-lg flex items-center justify-center">
                        <Sliders className="w-4 h-4 text-violet-400" />
                      </div>
                      <h2 className="text-lg font-semibold">{t('streamerblur.blurSettings')}</h2>
                    </div>

                    <div className="space-y-5">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-sm font-medium text-zinc-300">{t('streamerblur.blurIntensity')}</label>
                          <span className="text-sm text-blue-400 font-medium">{state.blurIntensity}px</span>
                        </div>
                        <input
                          type="range"
                          min={BLUR_INTENSITY_MIN}
                          max={BLUR_INTENSITY_MAX}
                          value={state.blurIntensity}
                          onChange={(e) => updateState('blurIntensity', Number(e.target.value))}
                          className="w-full h-2 bg-zinc-700 rounded-full appearance-none cursor-pointer accent-blue-500 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-blue-500 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-sm font-medium text-zinc-300">{t('streamerblur.topBlurHeight')}</label>
                          <span className="text-sm text-violet-400 font-medium">{state.blurTopHeight}%</span>
                        </div>
                        <input
                          type="range"
                          min={BLUR_HEIGHT_MIN}
                          max={BLUR_HEIGHT_MAX}
                          value={state.blurTopHeight}
                          onChange={(e) => updateState('blurTopHeight', Number(e.target.value))}
                          className="w-full h-2 bg-zinc-700 rounded-full appearance-none cursor-pointer accent-violet-500 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-violet-500 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-sm font-medium text-zinc-300">{t('streamerblur.bottomBlurHeight')}</label>
                          <span className="text-sm text-fuchsia-400 font-medium">{state.blurBottomHeight}%</span>
                        </div>
                        <input
                          type="range"
                          min={BLUR_HEIGHT_MIN}
                          max={BLUR_HEIGHT_MAX}
                          value={state.blurBottomHeight}
                          onChange={(e) => updateState('blurBottomHeight', Number(e.target.value))}
                          className="w-full h-2 bg-zinc-700 rounded-full appearance-none cursor-pointer accent-fuchsia-500 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-fuchsia-500 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div
                className="flex items-center justify-center gap-3 mt-6 sm:mt-8 pb-6 lg:pb-0"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.5rem)' }}
              >
                <button
                  onClick={handleGenerate}
                  disabled={!hasVideo || state.isGenerating}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-sm sm:text-base font-medium text-white flex items-center gap-2 transition-colors touch-target touch-manipulation active:scale-95"
                  type="button"
                >
                  <Sparkles className="w-5 h-5 sm:w-4 sm:h-4" />
                  {state.isGenerating ? t('streamerblur.generating') : t('streamerblur.generate')}
                </button>
              </div>
            </div>

            <div className="order-1 lg:order-2 flex justify-center lg:block">
              <div className="w-full max-w-sm lg:w-80">
                <div className="bg-zinc-900/50 border border-white/[0.06] rounded-2xl p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <Eye className="w-4 h-4 text-zinc-400" />
                    <h2 className="text-sm font-medium text-zinc-400">{t('streamerblur.preview')}</h2>
                  </div>

                  {hasVideo ? (
                    <div className="aspect-[9/16] bg-black rounded-xl overflow-hidden relative">
                      <video
                        ref={videoRef}
                        src={state.uploadedFileUrl || state.videoUrl}
                        onLoadedMetadata={handleVideoLoadedMetadata}
                        onTimeUpdate={handleTimeUpdate}
                        className="w-full h-full object-contain"
                      />
                      <canvas ref={canvasRef} className="hidden" />

                      <div
                        className="absolute top-0 left-0 right-0 bg-gradient-to-b from-black/60 to-transparent pointer-events-none"
                        style={{
                          height: `${state.blurTopHeight}%`,
                          backdropFilter: `blur(${state.blurIntensity}px)`,
                        }}
                      />
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none"
                        style={{
                          height: `${state.blurBottomHeight}%`,
                          backdropFilter: `blur(${state.blurIntensity}px)`,
                        }}
                      />

                      <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-3 px-4">
                        <button
                          onClick={handlePlayPause}
                          className="w-12 h-12 bg-white/20 hover:bg-white/30 active:bg-white/40 rounded-full backdrop-blur-sm flex items-center justify-center transition-colors touch-manipulation active:scale-95"
                          type="button"
                        >
                          {state.isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                        </button>
                        <button
                          onClick={handleToggleMute}
                          className="w-10 h-10 bg-white/20 hover:bg-white/30 active:bg-white/40 rounded-full backdrop-blur-sm flex items-center justify-center transition-colors touch-manipulation active:scale-95"
                          type="button"
                        >
                          {state.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="aspect-[9/16] bg-zinc-800/50 rounded-xl flex items-center justify-center border-2 border-dashed border-zinc-700/50">
                      <div className="text-center text-zinc-500 p-4">
                        <Upload className="w-10 h-10 mx-auto mb-3 opacity-40" />
                        <p className="text-sm">{t('streamerblur.uploadToPreview')}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
