import React from 'react';
import {
  EXPRESSION_LEVELS,
  FREE_TIER_TTS_MODELS,
  type FreeTierTtsModel,
  NARRATION_STYLES,
  PLAYBACK_SPEED_PRESETS,
  type TTSExpressionLevel,
  type TTSStyleKey,
  type TTSVoiceName,
  VOICE_PERSONAS,
  formatAudioClock,
} from '../utils/ttsVoices.ts';

export type TtsPlaybackState = 'idle' | 'loading' | 'playing' | 'paused';
export type TtsScopeMode = 'full' | 'segment';

export interface TtsAudioPlayerProps {
  playbackState: TtsPlaybackState;
  statusMessage: string;
  errorMessage?: string | null;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  speechRate: number;
  ttsModel: FreeTierTtsModel;
  voiceName: TTSVoiceName;
  styleKey: TTSStyleKey;
  expressionLevel: TTSExpressionLevel;
  scopeMode?: TtsScopeMode;
  onScopeModeChange?: (mode: TtsScopeMode) => void;
  sentenceCount: number;
  activeSentenceIndex: number;
  cachedBlobBytes?: number;
  hasLocalCachedAudio?: boolean;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onReplay: () => void;
  onPrevSentence: () => void;
  onNextSentence: () => void;
  onSeek: (targetSeconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onRateChange: (rate: number) => void;
  onModelChange: (model: FreeTierTtsModel) => void;
  onVoiceChange: (voice: TTSVoiceName) => void;
  onStyleChange: (style: TTSStyleKey) => void;
  onExpressionChange: (expr: TTSExpressionLevel) => void;
  onRefreshCache?: () => void;
  onRetry?: () => void;
  disableSeekAndVolume?: boolean;
}

export default function TtsAudioPlayer({
  playbackState,
  statusMessage,
  errorMessage,
  currentTimeSec,
  durationSec,
  volume,
  speechRate,
  ttsModel,
  voiceName,
  styleKey,
  expressionLevel,
  scopeMode,
  onScopeModeChange,
  sentenceCount,
  activeSentenceIndex,
  cachedBlobBytes = 0,
  hasLocalCachedAudio = false,
  onPlay,
  onPause,
  onResume,
  onStop,
  onReplay,
  onPrevSentence,
  onNextSentence,
  onSeek,
  onVolumeChange,
  onRateChange,
  onModelChange,
  onVoiceChange,
  onStyleChange,
  onExpressionChange,
  onRefreshCache,
  onRetry,
  disableSeekAndVolume = false,
}: TtsAudioPlayerProps) {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const clampedTime = Math.max(0, Math.min(currentTimeSec, safeDuration || currentTimeSec));

  return (
    <div
      data-testid="pro-tts-player"
      className="p-4 rounded-xl bg-slate-900 text-white space-y-3 border border-slate-800 shadow-md"
    >
      {/* Row 1: Voice, Model, Style, Expression Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
            Model Gemini Neural (Free)
          </label>
          <select
            aria-label="Pilih Model Free Tier TTS"
            value={ttsModel}
            onChange={(e) => onModelChange(e.target.value as FreeTierTtsModel)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium outline-none"
          >
            {FREE_TIER_TTS_MODELS.map((m) => (
              <option key={m} value={m}>
                {m === 'gemini-3.8-flash-lite-tts'
                  ? 'gemini-3.8-flash-lite-tts (Utama)'
                  : 'gemini-3.8-flash-tts (Ekspresif)'}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
            Suara Penutur (Perempuan / Laki-laki)
          </label>
          <select
            aria-label="Pilih Karakter Suara Penutur"
            value={voiceName}
            onChange={(e) => onVoiceChange(e.target.value as TTSVoiceName)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium outline-none"
          >
            {VOICE_PERSONAS.map((v) => (
              <option key={v.voiceName} value={v.voiceName}>
                {v.displayName.replace('Perempuan — ', 'P · ').replace('Laki-laki — ', 'L · ')}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
            Gaya Mengajar
          </label>
          <select
            aria-label="Pilih Gaya Mengajar TTS"
            value={styleKey}
            onChange={(e) => onStyleChange(e.target.value as TTSStyleKey)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium outline-none"
          >
            {NARRATION_STYLES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label.replace(' & Hangat (Default Natural)', ' (Default)')}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
            Ekspresi Suara
          </label>
          <select
            aria-label="Pilih Tingkat Ekspresi Suara"
            value={expressionLevel}
            onChange={(e) => onExpressionChange(e.target.value as TTSExpressionLevel)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium outline-none"
          >
            {EXPRESSION_LEVELS.map((ex) => (
              <option key={ex.key} value={ex.key}>
                {ex.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Row 2: All 7 Transport Buttons + Speed + Scope */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="tts-btn-play"
            onClick={onPlay}
            disabled={playbackState === 'loading' || sentenceCount === 0}
            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <i
              className={`fa-solid ${playbackState === 'loading' ? 'fa-spinner fa-spin' : 'fa-play'}`}
              aria-hidden="true"
            ></i>
            {playbackState === 'loading' ? 'Memuat...' : 'Play'}
          </button>

          <button
            type="button"
            data-testid="tts-btn-pause"
            onClick={onPause}
            disabled={playbackState !== 'playing'}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <i className="fa-solid fa-pause" aria-hidden="true"></i>
            Pause
          </button>

          <button
            type="button"
            data-testid="tts-btn-resume"
            onClick={onResume}
            disabled={playbackState !== 'paused'}
            className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <i className="fa-solid fa-forward-step" aria-hidden="true"></i>
            Resume
          </button>

          <button
            type="button"
            data-testid="tts-btn-stop"
            onClick={onStop}
            disabled={playbackState === 'idle'}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-xs font-semibold border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <i className="fa-solid fa-stop" aria-hidden="true"></i>
            Stop
          </button>

          <button
            type="button"
            data-testid="tts-btn-replay"
            onClick={onReplay}
            disabled={playbackState === 'loading' || sentenceCount === 0}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-emerald-300 text-xs font-semibold border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <i className="fa-solid fa-rotate-left" aria-hidden="true"></i>
            Replay
          </button>

          <button
            type="button"
            data-testid="tts-btn-prev"
            onClick={onPrevSentence}
            disabled={playbackState === 'loading' || sentenceCount <= 1 || activeSentenceIndex <= 0}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <i className="fa-solid fa-backward-step" aria-hidden="true"></i>
            Previous
          </button>

          <button
            type="button"
            data-testid="tts-btn-next"
            onClick={onNextSentence}
            disabled={
              playbackState === 'loading' ||
              sentenceCount <= 1 ||
              activeSentenceIndex >= sentenceCount - 1
            }
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            Next
            <i className="fa-solid fa-forward-step" aria-hidden="true"></i>
          </button>

          {onRefreshCache && (
            <button
              type="button"
              onClick={onRefreshCache}
              disabled={playbackState === 'loading'}
              title="Buat ulang audio baru dari Gemini Free Tier"
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sky-300 text-xs font-semibold border border-slate-700 cursor-pointer"
            >
              Perbarui Cache
            </button>
          )}
        </div>

        {/* Speed Presets: 0.75x, 1.0x, 1.25x, 1.5x */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400 font-medium">Kecepatan:</span>
          <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
            {PLAYBACK_SPEED_PRESETS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => onRateChange(rate)}
                className={`px-2 py-1 rounded text-xs font-semibold cursor-pointer ${
                  speechRate === rate ? 'bg-emerald-500 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Seekable Progress Bar + Time + Volume + Optional Scope Switcher */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-1 border-t border-slate-800">
        <div className="md:col-span-7 flex items-center gap-2.5">
          <span
            data-testid="tts-time-display"
            className="text-[11px] font-mono text-emerald-300 shrink-0 min-w-[82px]"
          >
            {formatAudioClock(clampedTime)} / {formatAudioClock(safeDuration)}
          </span>
          <input
            type="range"
            aria-label="Progress Audio Narasi"
            data-testid="tts-progress-slider"
            min={0}
            max={safeDuration > 0 ? safeDuration : 100}
            step={0.1}
            value={safeDuration > 0 ? clampedTime : 0}
            disabled={disableSeekAndVolume || safeDuration <= 0}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="w-full accent-emerald-400 cursor-pointer disabled:opacity-40"
          />
        </div>

        <div className="md:col-span-5 flex flex-wrap items-center justify-between md:justify-end gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={volume > 0 ? 'Bisukan Audio' : 'Aktifkan Suara Audio'}
              onClick={() => onVolumeChange(volume > 0 ? 0 : 1)}
              disabled={disableSeekAndVolume}
              className="text-slate-300 hover:text-white text-xs cursor-pointer disabled:opacity-40"
            >
              <i
                className={`fa-solid ${
                  volume === 0 ? 'fa-volume-xmark text-red-400' : volume < 0.5 ? 'fa-volume-low' : 'fa-volume-high'
                }`}
                aria-hidden="true"
              ></i>
            </button>
            <input
              type="range"
              aria-label="Volume Suara Narasi"
              data-testid="tts-volume-slider"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              disabled={disableSeekAndVolume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="w-20 accent-sky-400 cursor-pointer disabled:opacity-40"
            />
            <span className="text-[11px] font-mono text-slate-300 w-8 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>

          {scopeMode && onScopeModeChange && (
            <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => onScopeModeChange('full')}
                className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                  scopeMode === 'full' ? 'bg-indigo-500 text-white' : 'text-slate-400'
                }`}
              >
                Seluruh Materi
              </button>
              <button
                type="button"
                onClick={() => onScopeModeChange('segment')}
                className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                  scopeMode === 'segment' ? 'bg-indigo-500 text-white' : 'text-slate-400'
                }`}
              >
                Per Konsep
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Status Bar + IndexedDB Cache Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <span data-testid="tts-status-text">{statusMessage}</span>
        <div className="flex flex-wrap items-center gap-2">
          {sentenceCount > 0 && activeSentenceIndex >= 0 && (
            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-200 font-semibold">
              Bagian {activeSentenceIndex + 1} / {sentenceCount}
            </span>
          )}
          {hasLocalCachedAudio && (
            <span className="px-2 py-0.5 rounded bg-emerald-900/70 border border-emerald-600 text-emerald-200 font-semibold">
              IndexedDB Blob ({Math.max(1, Math.round(cachedBlobBytes / 1024))} KB)
            </span>
          )}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-red-950/80 border border-red-700 text-red-100 text-xs flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            <strong>Hard Free Mode — Proses TTS Dihentikan:</strong> {errorMessage}
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-2.5 py-1 rounded bg-indigo-500 hover:bg-indigo-600 text-white font-semibold cursor-pointer"
            >
              Coba Lagi
            </button>
          )}
        </div>
      )}
    </div>
  );
}
