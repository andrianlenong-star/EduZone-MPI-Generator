import React, { useState } from 'react';
import type { TtsDiagnosticSnapshot } from '../utils/ttsAudioUtils.ts';
import type { TtsUsageMonitorSnapshot } from '../utils/ttsVoices.ts';

export interface TtsDiagnosticsPanelProps {
  diagnostics: TtsDiagnosticSnapshot | null;
  serverHasApiKey?: boolean | null;
  activeModel: string;
  monitor?: TtsUsageMonitorSnapshot | null;
  browserDecodeNote?: string | null;
  darkSurface?: boolean;
}

function formatConversionLabel(status: TtsDiagnosticSnapshot['conversionStatus']): string {
  switch (status) {
    case 'native_wav':
      return 'Native RIFF/WAVE';
    case 'pcm_to_wav':
      return 'PCM → WAV (Header 44-byte)';
    case 'passthrough':
      return 'Passthrough Biner';
    case 'error':
      return 'Gagal / Tidak Ada Audio';
  }
}

function formatSourceLabel(source: TtsDiagnosticSnapshot['source']): string {
  switch (source) {
    case 'gemini_api':
      return 'Gemini API (Free Tier)';
    case 'server_cache':
      return 'Cache Server';
    case 'browser_cache':
      return 'Cache IndexedDB Browser';
    case 'deduplicated':
      return 'Deduplikasi In-Flight';
    case 'error':
      return 'Error / Diblokir Aman';
  }
}

function formatPlaybackLabel(status: TtsDiagnosticSnapshot['playbackStatus']): string {
  switch (status) {
    case 'idle':
      return 'Siap (Idle)';
    case 'ready':
      return 'Audio Valid & Siap';
    case 'playing':
      return 'Sedang Memutar';
    case 'decoded_ok':
      return 'Decode Browser Valid';
    case 'decode_error':
      return 'Error Decode Browser';
    case 'api_error':
      return 'Error API / Kuota';
  }
}

function formatQuotaLabel(
  quotaState: TtsDiagnosticSnapshot['quotaState'] | undefined,
): string {
  if (quotaState === 'available') return 'Tersedia (Free Tier)';
  if (quotaState === 'exhausted') return 'Kuota Habis (429)';
  return 'Belum Diuji / Unknown';
}

export default function TtsDiagnosticsPanel({
  diagnostics,
  serverHasApiKey,
  activeModel,
  monitor,
  browserDecodeNote,
  darkSurface = false,
}: TtsDiagnosticsPanelProps) {
  const [expanded, setExpanded] = useState(false);

  const effectiveHasKey =
    diagnostics !== null ? diagnostics.hasValidApiKey : Boolean(serverHasApiKey);
  const effectiveQuotaState =
    diagnostics?.quotaState ?? monitor?.googleQuotaState ?? 'unknown';
  const effectiveModel = diagnostics?.activeModel || activeModel;

  const wrapperCls = darkSurface
    ? 'rounded-lg border border-slate-700 bg-slate-950/80 text-slate-200 text-[11px]'
    : 'rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-[11px]';

  const cellCls = darkSurface
    ? 'p-2 rounded bg-slate-900 border border-slate-800'
    : 'p-2 rounded-lg bg-white border border-slate-200';

  const mutedCls = darkSurface ? 'text-slate-400' : 'text-slate-500';
  const strongCls = darkSurface ? 'text-slate-100' : 'text-slate-900';

  return (
    <div className={wrapperCls} data-testid="tts-diagnostics-panel">
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`font-bold flex items-center gap-1.5 ${strongCls}`}>
            <i className="fa-solid fa-stethoscope text-emerald-500" aria-hidden="true"></i>
            Diagnostik TTS Pemilik
          </span>
          <span
            className={`px-2 py-0.5 rounded font-semibold ${
              effectiveHasKey
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-red-500/15 text-red-600 border border-red-500/30'
            }`}
          >
            API Key: {effectiveHasKey ? 'Valid (Server)' : 'Belum Valid'}
          </span>
          {diagnostics && (
            <span className={mutedCls}>
              HTTP {diagnostics.httpStatus}
              {diagnostics.errorCode ? ` (${diagnostics.errorCode})` : ''} •{' '}
              {formatPlaybackLabel(diagnostics.playbackStatus)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          data-testid="toggle-tts-diagnostics"
          className={`font-semibold underline cursor-pointer ${
            darkSurface ? 'text-sky-300' : 'text-indigo-700'
          }`}
        >
          {expanded ? 'Tutup Diagnostik TTS' : 'Buka Diagnostik TTS'}
        </button>
      </div>

      {expanded && (
        <div className="px-3 pb-3 pt-1 border-t border-slate-700/20 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Status Backend</span>
              <strong className={strongCls}>
                {diagnostics
                  ? diagnostics.backendOk
                    ? 'Aktif (/api/tts)'
                    : 'Tidak Terjangkau'
                  : serverHasApiKey !== null && serverHasApiKey !== undefined
                    ? 'Aktif (/api/health)'
                    : 'Menunggu Uji'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Validitas API Key</span>
              <strong
                className={
                  effectiveHasKey ? 'text-emerald-600' : 'text-red-600'
                }
              >
                {effectiveHasKey
                  ? 'Valid (Tersimpan Aman di Server)'
                  : 'Tidak Valid / Kosong'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Model TTS Aktif</span>
              <strong className={`font-mono ${strongCls}`}>{effectiveModel}</strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Status Kuota Free Tier</span>
              <strong className={strongCls}>
                {formatQuotaLabel(effectiveQuotaState)}
                {monitor
                  ? ` (${monitor.remainingDailyRequests}/${monitor.dailyRequestLimit})`
                  : ''}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Status HTTP &amp; Kode</span>
              <strong className={strongCls}>
                {diagnostics
                  ? `HTTP ${diagnostics.httpStatus}${diagnostics.errorCode ? ` • ${diagnostics.errorCode}` : ''}`
                  : 'Belum ada request'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Waktu Respons</span>
              <strong className={strongCls}>
                {diagnostics ? `${diagnostics.requestDurationMs} ms` : '-'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Konversi Audio</span>
              <strong className={strongCls}>
                {diagnostics
                  ? formatConversionLabel(diagnostics.conversionStatus)
                  : '-'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Sample Rate / Kanal</span>
              <strong className={strongCls}>
                {diagnostics?.sampleRate
                  ? `${diagnostics.sampleRate} Hz • ${diagnostics.channels || 1}ch (${diagnostics.bitsPerSample || 16}-bit)`
                  : '-'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Durasi &amp; Ukuran</span>
              <strong className={strongCls}>
                {diagnostics?.byteLength
                  ? `${diagnostics.durationSec ? `${diagnostics.durationSec.toFixed(1)} dtk • ` : ''}${Math.max(1, Math.round(diagnostics.byteLength / 1024))} KB`
                  : '-'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Decode &amp; Playback</span>
              <strong className={strongCls}>
                {diagnostics
                  ? formatPlaybackLabel(diagnostics.playbackStatus)
                  : 'Idle'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Sumber Audio</span>
              <strong className={strongCls}>
                {diagnostics ? formatSourceLabel(diagnostics.source) : '-'}
              </strong>
            </div>

            <div className={cellCls}>
              <span className={`block ${mutedCls}`}>Format MIME</span>
              <strong className={`font-mono ${strongCls}`}>
                {diagnostics?.outputMimeType || diagnostics?.sourceMimeType || 'audio/wav'}
              </strong>
            </div>
          </div>

          {browserDecodeNote && (
            <p className={mutedCls}>
              <strong>Catatan Decode Browser:</strong> {browserDecodeNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
