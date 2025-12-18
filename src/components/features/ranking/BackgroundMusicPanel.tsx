import { useRef, useState } from 'react';
import { Music, Upload, Volume2, VolumeX, TrendingDown, Waves, Play, Pause, X } from 'lucide-react';
import { BackgroundMusic } from './types';
import { validateAudioFile } from './validation';

interface BackgroundMusicPanelProps {
  music?: BackgroundMusic;
  onChange: (music: BackgroundMusic | undefined) => void;
}

export const BackgroundMusicPanel = ({
  music,
  onChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');

  const currentMusic: BackgroundMusic = music || {
    volume: 50,
    fadeIn: true,
    fadeOut: true,
    ducking: false,
    duckingAmount: 50,
  };

  const updateMusic = (updates: Partial<BackgroundMusic>) => {
    onChange({ ...currentMusic, ...updates });
  };

  const handleFileSelect = async (file: File) => {
    setUploadError(null);

    const validation = await validateAudioFile(file);

    if (!validation.valid) {
      setUploadError(validation.error || 'Invalid audio file');
      return;
    }

    setFileName(file.name);
    updateMusic({ file, url: URL.createObjectURL(file) });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const removeMusic = () => {
    if (currentMusic.url) {
      URL.revokeObjectURL(currentMusic.url);
    }
    setFileName('');
    setIsPlaying(false);
    onChange(undefined);
  };

  return (
    <div className="music-panel">
      <style>{`
        .music-panel {
          background: linear-gradient(135deg, #1a0a2e 0%, #0f051d 100%);
          border: 1px solid rgba(147, 51, 234, 0.2);
          border-radius: 20px;
          overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        }

        .music-header {
          padding: 24px;
          background: linear-gradient(90deg, rgba(147, 51, 234, 0.1) 0%, transparent 100%);
          border-bottom: 1px solid rgba(147, 51, 234, 0.15);
        }

        .music-header-content {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .music-icon-wrapper {
          width: 56px;
          height: 56px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #9333ea 0%, #7c3aed 100%);
          border-radius: 16px;
          box-shadow: 0 8px 24px rgba(147, 51, 234, 0.4);
          position: relative;
        }

        .music-icon-glow {
          position: absolute;
          inset: -4px;
          background: linear-gradient(135deg, #9333ea 0%, #7c3aed 100%);
          border-radius: 18px;
          opacity: 0.3;
          filter: blur(12px);
          animation: pulse 2s ease-in-out infinite;
        }

        @keyframes pulse {
          0%, 100% { opacity: 0.3; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.05); }
        }

        .music-header-text {
          flex: 1;
        }

        .music-title {
          font-size: 18px;
          font-weight: 700;
          color: #ffffff;
          margin-bottom: 4px;
          letter-spacing: -0.3px;
        }

        .music-subtitle {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.5);
          font-weight: 500;
        }

        .music-body {
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 24px;
        }

        .music-upload-zone {
          border: 2px dashed rgba(147, 51, 234, 0.3);
          border-radius: 16px;
          padding: 32px;
          text-align: center;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          background: rgba(147, 51, 234, 0.03);
          cursor: pointer;
        }

        .music-upload-zone.dragging {
          border-color: #9333ea;
          background: rgba(147, 51, 234, 0.1);
          transform: scale(1.02);
        }

        .music-upload-zone:hover {
          border-color: rgba(147, 51, 234, 0.5);
          background: rgba(147, 51, 234, 0.05);
        }

        .music-upload-icon {
          width: 64px;
          height: 64px;
          margin: 0 auto 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, rgba(147, 51, 234, 0.1) 0%, rgba(124, 58, 237, 0.1) 100%);
          border-radius: 50%;
        }

        .music-upload-text {
          font-size: 15px;
          font-weight: 600;
          color: #ffffff;
          margin-bottom: 8px;
        }

        .music-upload-hint {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.4);
        }

        .music-upload-button {
          margin-top: 16px;
          padding: 12px 24px;
          background: linear-gradient(135deg, #9333ea 0%, #7c3aed 100%);
          border: none;
          border-radius: 10px;
          color: #ffffff;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
          box-shadow: 0 4px 16px rgba(147, 51, 234, 0.3);
        }

        .music-upload-button:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 20px rgba(147, 51, 234, 0.4);
        }

        .music-error {
          padding: 12px 16px;
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid rgba(239, 68, 68, 0.3);
          border-radius: 10px;
          color: #f87171;
          font-size: 13px;
          font-weight: 500;
        }

        .music-player {
          padding: 20px;
          background: rgba(0, 0, 0, 0.3);
          border: 1px solid rgba(147, 51, 234, 0.2);
          border-radius: 14px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .music-player-header {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .music-play-button {
          width: 44px;
          height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #9333ea 0%, #7c3aed 100%);
          border: none;
          border-radius: 50%;
          color: #ffffff;
          cursor: pointer;
          transition: all 0.2s ease;
          box-shadow: 0 4px 16px rgba(147, 51, 234, 0.4);
        }

        .music-play-button:hover {
          transform: scale(1.1);
          box-shadow: 0 6px 20px rgba(147, 51, 234, 0.5);
        }

        .music-file-info {
          flex: 1;
          min-width: 0;
        }

        .music-file-name {
          font-size: 14px;
          font-weight: 600;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-bottom: 4px;
        }

        .music-file-status {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.5);
          font-weight: 500;
        }

        .music-remove-button {
          width: 36px;
          height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid rgba(239, 68, 68, 0.3);
          border-radius: 10px;
          color: #f87171;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .music-remove-button:hover {
          background: rgba(239, 68, 68, 0.2);
          border-color: rgba(239, 68, 68, 0.5);
        }

        .music-controls {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .music-control-group {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .music-control-label {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .music-control-name {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.6);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .music-control-value {
          font-size: 14px;
          font-weight: 700;
          color: #9333ea;
          font-family: 'SF Mono', monospace;
        }

        .music-slider {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 8px;
          background: rgba(147, 51, 234, 0.1);
          border-radius: 4px;
          outline: none;
          cursor: pointer;
          position: relative;
        }

        .music-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 24px;
          height: 24px;
          background: linear-gradient(135deg, #9333ea 0%, #7c3aed 100%);
          border: 3px solid #1a0a2e;
          border-radius: 50%;
          cursor: pointer;
          box-shadow: 0 2px 12px rgba(147, 51, 234, 0.6);
          transition: all 0.2s ease;
        }

        .music-slider::-webkit-slider-thumb:hover {
          transform: scale(1.2);
        }

        .music-slider::-moz-range-thumb {
          width: 24px;
          height: 24px;
          background: linear-gradient(135deg, #9333ea 0%, #7c3aed 100%);
          border: 3px solid #1a0a2e;
          border-radius: 50%;
          cursor: pointer;
          box-shadow: 0 2px 12px rgba(147, 51, 234, 0.6);
          transition: all 0.2s ease;
        }

        .music-slider::-moz-range-thumb:hover {
          transform: scale(1.2);
        }

        .music-toggles {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 12px;
        }

        .music-toggle-item {
          padding: 14px 16px;
          background: rgba(147, 51, 234, 0.05);
          border: 1px solid rgba(147, 51, 234, 0.15);
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .music-toggle-item:hover {
          background: rgba(147, 51, 234, 0.08);
          border-color: rgba(147, 51, 234, 0.25);
        }

        .music-toggle-item.active {
          background: rgba(147, 51, 234, 0.15);
          border-color: #9333ea;
        }

        .music-toggle-label {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.7);
        }

        .music-toggle-indicator {
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.2);
          transition: all 0.2s ease;
        }

        .music-toggle-item.active .music-toggle-indicator {
          background: linear-gradient(135deg, #9333ea 0%, #7c3aed 100%);
          box-shadow: 0 0 12px rgba(147, 51, 234, 0.6);
        }
      `}</style>

      <div className="music-header">
        <div className="music-header-content">
          <div className="music-icon-wrapper">
            <div className="music-icon-glow" />
            <Music size={28} color="#ffffff" strokeWidth={2} style={{ position: 'relative', zIndex: 1 }} />
          </div>
          <div className="music-header-text">
            <div className="music-title">Background Music</div>
            <div className="music-subtitle">
              {fileName || 'Add music to enhance your video'}
            </div>
          </div>
        </div>
      </div>

      <div className="music-body">
        {uploadError && (
          <div className="music-error">{uploadError}</div>
        )}

        {!currentMusic.file && !currentMusic.url ? (
          <div
            className={`music-upload-zone ${isDragging ? 'dragging' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="music-upload-icon">
              <Upload size={32} color="#9333ea" strokeWidth={2} />
            </div>
            <div className="music-upload-text">Drop your audio file here</div>
            <div className="music-upload-hint">or click to browse • MP3, WAV, OGG • Max 500MB</div>
            <button className="music-upload-button">
              <Upload size={16} style={{ display: 'inline', marginRight: '8px', verticalAlign: 'middle' }} />
              Choose File
            </button>
          </div>
        ) : (
          <div className="music-player">
            <div className="music-player-header">
              <button className="music-play-button" onClick={togglePlay}>
                {isPlaying ? <Pause size={20} /> : <Play size={20} style={{ marginLeft: '2px' }} />}
              </button>
              <div className="music-file-info">
                <div className="music-file-name">{fileName || 'Background Music'}</div>
                <div className="music-file-status">
                  {isPlaying ? 'Playing...' : 'Ready to play'}
                </div>
              </div>
              <button className="music-remove-button" onClick={removeMusic}>
                <X size={18} />
              </button>
            </div>
          </div>
        )}

        {(currentMusic.file || currentMusic.url) && (
          <div className="music-controls">
            <div className="music-control-group">
              <div className="music-control-label">
                <div className="music-control-name">
                  <Volume2 size={14} />
                  Volume
                </div>
                <div className="music-control-value">{currentMusic.volume}%</div>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={currentMusic.volume}
                onChange={(e) => updateMusic({ volume: Number(e.target.value) })}
                className="music-slider"
              />
            </div>

            {currentMusic.ducking && (
              <div className="music-control-group">
                <div className="music-control-label">
                  <div className="music-control-name">
                    <TrendingDown size={14} />
                    Ducking Amount
                  </div>
                  <div className="music-control-value">{currentMusic.duckingAmount}%</div>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={currentMusic.duckingAmount}
                  onChange={(e) => updateMusic({ duckingAmount: Number(e.target.value) })}
                  className="music-slider"
                />
              </div>
            )}

            <div className="music-toggles">
              <div
                className={`music-toggle-item ${currentMusic.fadeIn ? 'active' : ''}`}
                onClick={() => updateMusic({ fadeIn: !currentMusic.fadeIn })}
              >
                <div className="music-toggle-label">
                  <Waves size={14} />
                  Fade In
                </div>
                <div className="music-toggle-indicator" />
              </div>
              <div
                className={`music-toggle-item ${currentMusic.fadeOut ? 'active' : ''}`}
                onClick={() => updateMusic({ fadeOut: !currentMusic.fadeOut })}
              >
                <div className="music-toggle-label">
                  <Waves size={14} />
                  Fade Out
                </div>
                <div className="music-toggle-indicator" />
              </div>
              <div
                className={`music-toggle-item ${currentMusic.ducking ? 'active' : ''}`}
                onClick={() => updateMusic({ ducking: !currentMusic.ducking })}
              >
                <div className="music-toggle-label">
                  <TrendingDown size={14} />
                  Auto Duck
                </div>
                <div className="music-toggle-indicator" />
              </div>
            </div>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileSelect(file);
        }}
      />

      {currentMusic.url && (
        <audio
          ref={audioRef}
          src={currentMusic.url}
          onEnded={() => setIsPlaying(false)}
        />
      )}
    </div>
  );
};
