import { RefObject } from 'react';
import { CheckCircle, Play, Pause, Download, Plus } from 'lucide-react';
import { useTranslation } from '../../../hooks/useTranslation';
interface GeneratedViewProps {
  activeTab: 'upload' | 'record' | 'text-to-speech';
  recordingTime: number;
  isPlaying: boolean;
  generatedAudioUrl: string | null;
  audioRef: RefObject<HTMLAudioElement>;
  formatRecordingTime: (seconds: number) => string;
  onPlayPause: () => void;
  onDownload: () => void;
  onReset: () => void;
  onAudioEnded: () => void;
}
const DEFAULT_PREVIEW_DURATION_SECONDS = 15;
export const GeneratedView = ({
  activeTab,
  recordingTime,
  isPlaying,
  generatedAudioUrl,
  audioRef,
  formatRecordingTime,
  onPlayPause,
  onDownload,
  onReset,
  onAudioEnded,
}) => {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center">
      <div className="text-center max-w-md">
        <div className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-6">
          <CheckCircle size={48} className="text-green-500" />
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">
          {activeTab === 'text-to-speech' ? 'Voix générée' : 'Voix clonée'}
        </h2>
        <p className="text-zinc-400 mb-6">{t('voiceClone.ready')}</p>
        <div className="bg-zinc-900 rounded-xl p-6 mb-6">
          <div className="flex items-center gap-4">
            <button
              onClick={onPlayPause}
              className="w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-500 flex items-center justify-center transition-colors"
              type="button"
            >
              {isPlaying ? <Pause size={24} /> : <Play size={24} className="ml-1" />}
            </button>
            <div className="flex-1">
              <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div className={`h-full bg-blue-500 transition-all ${isPlaying ? 'w-2/3' : 'w-0'}`} />
              </div>
              <div className="flex justify-between mt-2 text-xs text-zinc-500">
                <span>0:00</span>
                <span>
                  {formatRecordingTime(
                    activeTab === 'record' && recordingTime > 0
                      ? recordingTime
                      : DEFAULT_PREVIEW_DURATION_SECONDS,
                  )}
                </span>
              </div>
            </div>
          </div>
              {generatedAudioUrl && (
            <audio
              ref={audioRef}
              src={generatedAudioUrl}
              onEnded={onAudioEnded}
              className="hidden"
            />
          )}
        </div>
        <div className="flex gap-3 justify-center">
          {activeTab !== 'text-to-speech' && (
            <button
              onClick={onDownload}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-500 rounded-lg text-white font-semibold transition-colors flex items-center gap-2"
              type="button"
            >
              <Download size={18} />
              {t('common.download')}
            </button>
          )}
          <button
            onClick={onReset}
            className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-white font-semibold transition-colors flex items-center gap-2"
            type="button"
          >
            <Plus size={18} />
            {t('action.createNew')}
          </button>
        </div>
      </div>
    </div>
  );
};