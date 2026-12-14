import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FREE_TIER_TTS_MODELS,
  type FreeTierTtsModel,
  TTS_DEFAULT_MODEL,
  TTS_PROMPT_VERSION,
  TTSEngineMode,
  type TTSExpressionLevel,
  TTSLanguage,
  TTSStyleKey,
  TTSVoiceName,
  TtsUsageMonitorSnapshot,
  VOICE_PERSONAS,
  buildTtsCacheKey,
  computeSentenceTimeRanges,
  detectTextLanguage,
  findActiveSentenceIndex,
  getPersonaBrowserPitch,
  normalizeBcp47Lang,
  parseTtsApiResponse,
  pickBestBrowserVoice,
  splitBilingualSegments,
  splitNarrationSentences,
} from '../utils/ttsVoices.ts';
import {
  StoredAudioClip,
  cleanupExpiredAudioClips,
  deletePersistentAudioClip,
  getPersistentAudioClip,
  listPersistentAudioClips,
  savePersistentAudioClip,
} from '../utils/ttsAudioCache.ts';
import {
  type TtsDiagnosticSnapshot,
  concatenateWavBytes,
  inspectAudioBlobForBrowser,
  splitTextIntoTtsChunks,
} from '../utils/ttsAudioUtils.ts';
import TtsDiagnosticsPanel from './TtsDiagnosticsPanel.tsx';
import TtsAudioPlayer from './TtsAudioPlayer.tsx';

type DemoPresetMode = 'id' | 'en' | 'custom';
type PlaybackState = 'idle' | 'loading' | 'playing' | 'paused';
type StudioStatusLabel =
  | 'Standby'
  | 'Menghubungi Gemini AI'
  | 'Menggunakan Cache – Tidak menggunakan kuota Gemini'
  | 'Sedang Membaca'
  | 'Dijeda'
  | 'Batas penggunaan harian aplikasi tercapai'
  | 'Kuota Gemini Free Tier sedang habis. Silakan coba kembali setelah kuota tersedia';

const INDONESIA_DEMO_SENTENCES = [
  'Selamat datang di Media Pembelajaran Interaktif EduZone!',
  'Hari ini kita akan menjelajahi bagaimana ekosistem bekerja menjaga keseimbangan alam.',
  'Tumbuhan hijau berperan sebagai produsen yang mengolah cahaya matahari menjadi energi makanan melalui fotosintesis.',
  'Hewan herbivora seperti kelinci memakan tumbuhan, lalu hewan karnivora menjaga populasi tetap seimbang.',
  'Dengan memahami rantai makanan, kita belajar mengapa setiap makhluk hidup di bumi saling membutuhkan.',
];

const CAMBRIDGE_DEMO_SENTENCES = [
  'Welcome to EduZone Interactive Learning Media for Cambridge Science!',
  'Today, let us explore how green plants capture sunlight to produce energy through photosynthesis.',
  'Inside every leaf, tiny chloroplasts transform water and carbon dioxide into glucose and fresh oxygen.',
  'Every living organism in a food web plays a vital role in keeping our planet balanced and thriving.',
];

const DEFAULT_CUSTOM_TEXT =
  'Tahukah kamu mengapa langit tampak biru di siang hari? Cahaya matahari terdiri dari berbagai warna pelangi, dan warna biru tersebar paling luas saat bertemu partikel udara di atmosfer bumi.';

interface FetchNeuralResult {
  blobUrl: string;
  source: 'browser_cache' | 'server_cache' | 'gemini_api';
  monitor?: TtsUsageMonitorSnapshot;
  diagnostics?: TtsDiagnosticSnapshot;
}

class StudioTtsHttpError extends Error {
  statusCode: number;
  errorCode?: string;
  diagnostics?: TtsDiagnosticSnapshot;

  constructor(
    message: string,
    statusCode: number,
    errorCode?: string,
    diagnostics?: TtsDiagnosticSnapshot,
  ) {
    super(message);
    this.name = 'StudioTtsHttpError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.diagnostics = diagnostics;
  }
}

function formatDateTimeId(ts: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export interface LiveTTSDemoProps {
  authToken?: string | null;
  onUnauthorized?: () => void;
}

export default function LiveTTSDemo({
  authToken,
  onUnauthorized,
}: LiveTTSDemoProps = {}) {
  const [engineMode, setEngineMode] = useState<TTSEngineMode>('studio_ai');
  const [ttsModel, setTtsModel] = useState<FreeTierTtsModel>(TTS_DEFAULT_MODEL);
  const [presetMode, setPresetMode] = useState<DemoPresetMode>('id');
  const [customText, setCustomText] = useState<string>(DEFAULT_CUSTOM_TEXT);
  const [customLanguageMode, setCustomLanguageMode] = useState<'auto' | TTSLanguage>('auto');
  const [voiceName, setVoiceName] = useState<TTSVoiceName>('Kore');
  const [styleKey, setStyleKey] = useState<TTSStyleKey>('studio_narrator');
  const [expressionLevel, setExpressionLevel] = useState<TTSExpressionLevel>('natural');
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [volume, setVolume] = useState<number>(1.0);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(0);
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);

  const [playbackState, setPlaybackState] = useState<PlaybackState>('idle');
  const [studioStatus, setStudioStatus] = useState<StudioStatusLabel>('Standby');
  const [activeSentence, setActiveSentence] = useState<number>(-1);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Mode Studio AI (Gemini Neural Free Tier) aktif. Klik Play untuk mendengar suara Guru Gemini.',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastAttemptedIndex, setLastAttemptedIndex] = useState<number>(0);

  // Quota & Cache Monitoring
  const [browserCacheHits, setBrowserCacheHits] = useState<number>(0);
  const [serverMonitor, setServerMonitor] = useState<TtsUsageMonitorSnapshot | null>(null);
  const [serverHasApiKey, setServerHasApiKey] = useState<boolean | null>(null);
  const [ttsDiagnostics, setTtsDiagnostics] = useState<TtsDiagnosticSnapshot | null>(null);
  const [browserDecodeNote, setBrowserDecodeNote] = useState<string | null>(null);

  // Audio Library (IndexedDB)
  const [audioLibrary, setAudioLibrary] = useState<StoredAudioClip[]>([]);
  const [playingLibraryKey, setPlayingLibraryKey] = useState<string | null>(null);
  const [libraryNotice, setLibraryNotice] = useState<string | null>(null);
  const [browserVoiceNotice, setBrowserVoiceNotice] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const browserStartGuardRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const browserSpeakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightRequestsRef = useRef<Map<string, Promise<FetchNeuralResult>>>(new Map());
  const loadedPassageKeyRef = useRef<string | null>(null);
  const playbackSessionRef = useRef<number>(0);
  const speechRateRef = useRef<number>(speechRate);
  const volumeRef = useRef<number>(volume);
  speechRateRef.current = speechRate;
  volumeRef.current = volume;

  const language: TTSLanguage = useMemo(() => {
    if (presetMode === 'en') return 'en-GB';
    if (presetMode === 'id') return 'id-ID';
    if (customLanguageMode !== 'auto') return customLanguageMode;
    return detectTextLanguage(customText, 'id-ID');
  }, [presetMode, customLanguageMode, customText]);
  const isPublicPassage = presetMode !== 'custom';

  const sentences = useMemo(() => {
    if (presetMode === 'id') return INDONESIA_DEMO_SENTENCES;
    if (presetMode === 'en') return CAMBRIDGE_DEMO_SENTENCES;
    return splitNarrationSentences(customText);
  }, [presetMode, customText]);

  const sentenceRanges = useMemo(
    () => computeSentenceTimeRanges(sentences),
    [sentences],
  );

  const selectedPersona = useMemo(
    () => VOICE_PERSONAS.find((v) => v.voiceName === voiceName) || VOICE_PERSONAS[0],
    [voiceName],
  );

  const matchedBrowserVoice = useMemo(
    () => pickBestBrowserVoice(browserVoices, language, voiceName),
    [browserVoices, language, voiceName],
  );

  const matchedEnglishVoice = useMemo(
    () => pickBestBrowserVoice(browserVoices, 'en-GB', voiceName),
    [browserVoices, voiceName],
  );

  const refreshAudioLibrary = async () => {
    const clips = await listPersistentAudioClips();
    setAudioLibrary(clips);
  };

  useEffect(() => {
    let active = true;

    fetch('/api/health', {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { monitor?: TtsUsageMonitorSnapshot; hasApiKey?: boolean } | null) => {
        if (!active || !data) return;
        if (data.monitor) setServerMonitor(data.monitor);
        if (typeof data.hasApiKey === 'boolean') setServerHasApiKey(data.hasApiKey);
      })
      .catch(() => {});

    void refreshAudioLibrary();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      const loadVoices = () => {
        const list = synth.getVoices();
        if (list.length > 0) {
          setBrowserVoices(list);
        }
      };
      loadVoices();
      synth.addEventListener?.('voiceschanged', loadVoices);
      return () => {
        active = false;
        synth.removeEventListener?.('voiceschanged', loadVoices);
      };
    }

    return () => {
      active = false;
    };
  }, [authToken]);

  const getAudioElement = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    return audioRef.current;
  };

  const getCanonicalCacheKey = (
    targetVoice: TTSVoiceName,
    targetStyle: TTSStyleKey,
    targetLang: TTSLanguage,
    fullText: string,
    targetModel: FreeTierTtsModel = ttsModel,
    targetExpression: TTSExpressionLevel = expressionLevel,
  ) =>
    buildTtsCacheKey({
      text: fullText,
      model: targetModel,
      language: targetLang,
      voiceName: targetVoice,
      styleKey: targetStyle,
      expressionLevel: targetExpression,
      promptVersion: TTS_PROMPT_VERSION,
    });

  const clearBrowserGuard = () => {
    if (browserStartGuardRef.current) {
      clearTimeout(browserStartGuardRef.current);
      browserStartGuardRef.current = null;
    }
    if (browserSpeakTimerRef.current) {
      clearTimeout(browserSpeakTimerRef.current);
      browserSpeakTimerRef.current = null;
    }
  };

  const stopPlayback = (
    customStatus?: string,
    nextBadge: StudioStatusLabel = 'Standby',
  ) => {
    playbackSessionRef.current += 1;
    clearBrowserGuard();
    activeUtteranceRef.current = null;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.ontimeupdate = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setCurrentTimeSec(0);
    setPlaybackState('idle');
    setPlayingLibraryKey(null);
    setStudioStatus(nextBadge);
    setActiveSentence(-1);
    if (customStatus) {
      setStatusMessage(customStatus);
    } else {
      setStatusMessage('Audio dihentikan.');
    }
  };

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      playbackSessionRef.current += 1;
      clearBrowserGuard();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (audioRef.current) {
        audioRef.current.ontimeupdate = null;
        audioRef.current.onloadedmetadata = null;
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current = null;
      }
      loadedPassageKeyRef.current = null;
      for (const url of cache.values()) {
        if (url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      }
      cache.clear();
    };
  }, []);

  const speakBrowserSentence = (
    index: number,
    list: string[],
    targetVoice: TTSVoiceName,
    targetLang: TTSLanguage,
  ) => {
    if (list.length === 0) {
      setErrorMessage('Tulis minimal satu kalimat terlebih dahulu untuk dibacakan.');
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setErrorMessage(
        'Browser ini tidak mendukung Web Speech API. Gunakan Chrome/Edge terbaru atau tetap gunakan Mode Studio AI.',
      );
      stopPlayback('Browser tidak mendukung suara lokal.');
      return;
    }
    if (index >= list.length) {
      stopPlayback('Selesai membacakan seluruh materi (Mode Gratis Tanpa Batas).');
      return;
    }

    const sessionId = ++playbackSessionRef.current;
    clearBrowserGuard();
    const synth = window.speechSynthesis;
    synth.cancel();

    const availableVoices = synth.getVoices();
    if (availableVoices.length > 0 && browserVoices.length === 0) {
      setBrowserVoices(availableVoices);
    }
    const voicesPool = availableVoices.length > 0 ? availableVoices : browserVoices;

    const sentenceText = list[index];
    const shouldSplitBilingual =
      presetMode !== 'en' && !(presetMode === 'custom' && customLanguageMode !== 'auto');
    const segments = shouldSplitBilingual
      ? splitBilingualSegments(sentenceText, targetLang)
      : [{ text: sentenceText, lang: targetLang }];

    setErrorMessage(null);
    setBrowserVoiceNotice(null);
    setPlayingLibraryKey(null);
    setActiveSentence(index);
    setPlaybackState('playing');
    setStudioStatus('Sedang Membaca');

    const speakSegment = (segIdx: number) => {
      if (playbackSessionRef.current !== sessionId) return;
      if (segIdx >= segments.length) {
        speakBrowserSentence(index + 1, list, targetVoice, targetLang);
        return;
      }

      const segment = segments[segIdx];
      const chosenVoice = pickBestBrowserVoice(voicesPool, segment.lang, targetVoice);
      if (voicesPool.length > 0 && !chosenVoice && segment.lang !== 'id-ID') {
        setBrowserVoiceNotice(
          `Perangkat/browser Anda belum memiliki suara lokal untuk bahasa ${segment.lang}, sehingga kata bahasa asing dibacakan oleh suara bawaan perangkat. Pasang paket suara ${segment.lang} di setelan TTS perangkat atau gunakan Mode Studio AI.`,
        );
      }

      const utterance = new SpeechSynthesisUtterance(segment.text);
      utterance.lang = normalizeBcp47Lang(chosenVoice?.lang, segment.lang);
      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }
      utterance.rate = speechRateRef.current;
      utterance.pitch = getPersonaBrowserPitch(targetVoice);
      activeUtteranceRef.current = utterance;

      let started = false;
      const voiceLabel =
        chosenVoice?.name ||
        (segment.lang === 'en-GB' ? 'English (Browser)' : `Suara Browser (${segment.lang})`);
      const bilingualSuffix = segments.length > 1 ? ' • Otomatis Multi-Bahasa' : '';
      setStatusMessage(
        `Membacakan kalimat ${index + 1} dari ${list.length} (${voiceLabel}${bilingualSuffix} — Gratis Tanpa Batas)`,
      );

      utterance.onstart = () => {
        started = true;
        clearBrowserGuard();
      };

      utterance.onend = () => {
        clearBrowserGuard();
        activeUtteranceRef.current = null;
        if (playbackSessionRef.current !== sessionId) return;
        browserSpeakTimerRef.current = setTimeout(() => {
          speakSegment(segIdx + 1);
        }, 30);
      };

      utterance.onerror = (event) => {
        clearBrowserGuard();
        activeUtteranceRef.current = null;
        if (playbackSessionRef.current !== sessionId) return;
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        setErrorMessage(
          `Suara browser gagal diputar (${event.error}). Pastikan perangkat memiliki suara ${segment.lang} atau gunakan Mode Studio AI.`,
        );
        stopPlayback('Gagal memutar suara browser.');
      };

      if (voicesPool.length === 0) {
        browserStartGuardRef.current = setTimeout(() => {
          if (playbackSessionRef.current !== sessionId || started) return;
          setErrorMessage(
            'Browser/perangkat ini belum memiliki paket suara lokal terpasang. Jalankan di Chrome/Edge perangkat Anda atau gunakan Mode Studio AI.',
          );
          stopPlayback('Suara lokal browser tidak tersedia di perangkat ini.');
        }, 1800);
      }

      synth.speak(utterance);
    };

    // Short delay after synth.cancel() prevents Android Chrome from dropping the new voice/utterance
    browserSpeakTimerRef.current = setTimeout(() => {
      speakSegment(0);
    }, 40);
  };

  const fetchNeuralAudio = async (
    text: string,
    targetVoice: TTSVoiceName,
    targetStyle: TTSStyleKey,
    targetLang: TTSLanguage,
    isPublicContent: boolean,
    forceRefresh: boolean,
    signal?: AbortSignal,
  ): Promise<FetchNeuralResult> => {
    const cacheKey = getCanonicalCacheKey(targetVoice, targetStyle, targetLang, text);

    if (forceRefresh) {
      const oldUrl = audioCacheRef.current.get(cacheKey);
      if (oldUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(oldUrl);
      }
      audioCacheRef.current.delete(cacheKey);
      loadedPassageKeyRef.current = null;
      await deletePersistentAudioClip(cacheKey);
      await refreshAudioLibrary();
    } else {
      const memoryCached = audioCacheRef.current.get(cacheKey);
      if (memoryCached) {
        setBrowserCacheHits((c) => c + 1);
        return { blobUrl: memoryCached, source: 'browser_cache' };
      }

      const persistentCached = await getPersistentAudioClip(cacheKey);
      if (persistentCached) {
        const check = await inspectAudioBlobForBrowser(persistentCached.audioBlob);
        if (check.valid) {
          const blobUrl = URL.createObjectURL(persistentCached.audioBlob);
          audioCacheRef.current.set(cacheKey, blobUrl);
          setBrowserCacheHits((c) => c + 1);
          const diag: TtsDiagnosticSnapshot = {
            backendOk: true,
            hasValidApiKey: serverHasApiKey ?? true,
            activeModel: persistentCached.metadata?.model || ttsModel,
            quotaState: serverMonitor?.googleQuotaState ?? 'unknown',
            httpStatus: 200,
            errorCode: null,
            requestDurationMs: 0,
            conversionStatus: 'native_wav',
            sourceMimeType: persistentCached.mimeType,
            outputMimeType: persistentCached.mimeType,
            sampleRate: check.sampleRate ?? 24000,
            channels: check.channels ?? 1,
            bitsPerSample: 16,
            durationSec: check.durationSec ?? null,
            byteLength: check.byteLength,
            playbackStatus: 'ready',
            source: 'browser_cache',
            timestamp: Date.now(),
          };
          setTtsDiagnostics(diag);
          setBrowserDecodeNote('Cache IndexedDB terverifikasi header RIFF/WAVE valid.');
          return { blobUrl, source: 'browser_cache', diagnostics: diag };
        }
        await deletePersistentAudioClip(cacheKey);
      }

      const pending = inFlightRequestsRef.current.get(cacheKey);
      if (pending) {
        return pending;
      }
    }

    setStudioStatus('Menghubungi Gemini AI');
    setStatusMessage('Menghubungi Gemini AI');

    const networkPromise = (async (): Promise<FetchNeuralResult> => {
      const textChunks = splitTextIntoTtsChunks(text, 1800);
      const chunksToFetch = textChunks.length > 0 ? textChunks : [text.slice(0, 1800)];

      const fetchChunk = async (
        chunkText: string,
        chunkIdx: number,
        totalChunks: number,
      ): Promise<{
        wavBytes: Uint8Array;
        mimeType: string;
        usedModel: string;
        wasCached: boolean;
        wasDeduplicated: boolean;
        headerMonitor?: TtsUsageMonitorSnapshot;
        headerDiag?: TtsDiagnosticSnapshot;
      }> => {
        if (totalChunks > 1) {
          setStudioStatus('Menghubungi Gemini AI');
          setStatusMessage(
            `Menghubungi Gemini AI (${ttsModel}) — bagian ${chunkIdx + 1}/${totalChunks}...`,
          );
        }

        const response = await fetch('/api/tts', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          signal,
          body: JSON.stringify({
            text: chunkText,
            voiceName: targetVoice,
            styleKey: targetStyle,
            expressionLevel,
            language: targetLang,
            model: ttsModel,
            isPublicContent,
            forceRefresh,
            responseFormat: 'binary',
          }),
        });

        if (response.status === 401) {
          onUnauthorized?.();
        }

        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        const rawMonitorHeader = response.headers.get('x-eduzone-monitor');
        const rawDiagHeader = response.headers.get('x-eduzone-tts-diag');
        let headerMonitor: TtsUsageMonitorSnapshot | undefined;
        let headerDiag: TtsDiagnosticSnapshot | undefined;
        if (rawMonitorHeader) {
          try {
            headerMonitor = JSON.parse(rawMonitorHeader) as TtsUsageMonitorSnapshot;
            setServerMonitor(headerMonitor);
          } catch {
            // Ignore malformed header
          }
        }
        if (rawDiagHeader) {
          try {
            headerDiag = JSON.parse(rawDiagHeader) as TtsDiagnosticSnapshot;
            setTtsDiagnostics(headerDiag);
          } catch {
            // Ignore malformed header
          }
        }

        if (response.ok && contentType.startsWith('audio/')) {
          const audioBlob = await response.blob();
          const blobCheck = await inspectAudioBlobForBrowser(audioBlob);
          if (!blobCheck.valid) {
            setBrowserDecodeNote(blobCheck.reason || 'Audio WAV tidak valid.');
            throw new StudioTtsHttpError(
              blobCheck.reason || 'File audio dari server tidak valid untuk diputar.',
              502,
              'INVALID_AUDIO_STREAM',
              headerDiag
                ? {
                    ...headerDiag,
                    playbackStatus: 'decode_error',
                    errorCode: 'INVALID_AUDIO_STREAM',
                  }
                : undefined,
            );
          }

          return {
            wavBytes: new Uint8Array(await audioBlob.arrayBuffer()),
            mimeType: audioBlob.type || contentType,
            usedModel: response.headers.get('x-eduzone-model') || ttsModel,
            wasCached: response.headers.get('x-eduzone-cached') === 'true',
            wasDeduplicated:
              response.headers.get('x-eduzone-deduplicated') === 'true',
            headerMonitor,
            headerDiag,
          };
        }

        const rawText = await response.text();
        const parsed = parseTtsApiResponse(response.status, response.ok, rawText);

        if (parsed.monitor) {
          setServerMonitor(parsed.monitor);
        }
        if (parsed.diagnostics) {
          setTtsDiagnostics(parsed.diagnostics);
        }

        if (!parsed.ok || !parsed.audioBase64) {
          throw new StudioTtsHttpError(
            parsed.error || 'Gagal menghasilkan audio suara natural dari server.',
            parsed.statusCode,
            parsed.errorCode,
            parsed.diagnostics,
          );
        }

        const binStr = atob(parsed.audioBase64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }

        return {
          wavBytes: bytes,
          mimeType: parsed.mimeType || 'audio/wav',
          usedModel: parsed.model || ttsModel,
          wasCached: Boolean(parsed.cached),
          wasDeduplicated: Boolean(parsed.deduplicated),
          headerMonitor: parsed.monitor,
          headerDiag: parsed.diagnostics,
        };
      };

      const chunkResults: Array<Awaited<ReturnType<typeof fetchChunk>>> = [];
      for (let i = 0; i < chunksToFetch.length; i++) {
        chunkResults.push(await fetchChunk(chunksToFetch[i], i, chunksToFetch.length));
      }

      const combinedWavBytes =
        chunkResults.length === 1
          ? chunkResults[0].wavBytes
          : concatenateWavBytes(chunkResults.map((item) => item.wavBytes));
      const finalMimeType = chunkResults[0]?.mimeType || 'audio/wav';
      const audioBlob = new Blob([new Uint8Array(combinedWavBytes)], {
        type: finalMimeType,
      });
      const blobCheck = await inspectAudioBlobForBrowser(audioBlob);
      if (!blobCheck.valid) {
        setBrowserDecodeNote(blobCheck.reason || 'Audio WAV tidak valid.');
        throw new StudioTtsHttpError(
          blobCheck.reason || 'File audio dari server tidak valid untuk diputar.',
          502,
          'INVALID_AUDIO_STREAM',
        );
      }

      const lastResult = chunkResults[chunkResults.length - 1];
      const usedModel = lastResult?.usedModel || ttsModel;
      const allCached = chunkResults.every((c) => c.wasCached || c.wasDeduplicated);

      await savePersistentAudioClip(cacheKey, audioBlob, finalMimeType, {
        text,
        voiceName: targetVoice,
        styleKey: targetStyle,
        language: targetLang,
        model: usedModel,
        isPublicContent,
      });
      await refreshAudioLibrary();

      const blobUrl = URL.createObjectURL(audioBlob);
      audioCacheRef.current.set(cacheKey, blobUrl);

      const resolvedDiag: TtsDiagnosticSnapshot = lastResult?.headerDiag
        ? {
            ...lastResult.headerDiag,
            sampleRate: lastResult.headerDiag.sampleRate ?? blobCheck.sampleRate ?? 24000,
            channels: lastResult.headerDiag.channels ?? blobCheck.channels ?? 1,
            durationSec: blobCheck.durationSec ?? lastResult.headerDiag.durationSec ?? null,
            byteLength: blobCheck.byteLength,
            playbackStatus: 'ready',
          }
        : {
            backendOk: true,
            hasValidApiKey: serverHasApiKey ?? true,
            activeModel: usedModel,
            quotaState: lastResult?.headerMonitor?.googleQuotaState ?? 'available',
            httpStatus: 200,
            errorCode: null,
            requestDurationMs: 0,
            conversionStatus: 'native_wav',
            sourceMimeType: finalMimeType,
            outputMimeType: finalMimeType,
            sampleRate: blobCheck.sampleRate ?? 24000,
            channels: blobCheck.channels ?? 1,
            bitsPerSample: 16,
            durationSec: blobCheck.durationSec ?? null,
            byteLength: blobCheck.byteLength,
            playbackStatus: 'ready',
            source: allCached ? 'server_cache' : 'gemini_api',
            timestamp: Date.now(),
          };
      setTtsDiagnostics(resolvedDiag);
      setBrowserDecodeNote(
        `Header WAV valid (${resolvedDiag.sampleRate || 24000} Hz, ${resolvedDiag.channels || 1} kanal${
          chunkResults.length > 1 ? `, gabungan ${chunkResults.length} segmen utuh` : ''
        }).`,
      );

      return {
        blobUrl,
        source: allCached ? 'server_cache' : 'gemini_api',
        monitor: lastResult?.headerMonitor,
        diagnostics: resolvedDiag,
      };
    })();

    if (!forceRefresh) {
      inFlightRequestsRef.current.set(cacheKey, networkPromise);
    }

    try {
      return await networkPromise;
    } finally {
      inFlightRequestsRef.current.delete(cacheKey);
    }
  };

  const playStudioPassageFromSentence = async (
    startIndex: number,
    list: string[],
    targetVoice: TTSVoiceName,
    targetStyle: TTSStyleKey,
    targetLang: TTSLanguage,
    isPublicContent: boolean,
    forceRefresh = false,
  ) => {
    if (list.length === 0) {
      setErrorMessage('Tulis minimal satu kalimat terlebih dahulu untuk dibacakan.');
      return;
    }

    if (playbackState === 'loading' && !forceRefresh) {
      return;
    }

    const clampedStart = Math.max(0, Math.min(startIndex, list.length - 1));
    setLastAttemptedIndex(clampedStart);
    const fullText = list.join(' ');
    const ranges = computeSentenceTimeRanges(list);
    const targetCacheKey = getCanonicalCacheKey(
      targetVoice,
      targetStyle,
      targetLang,
      fullText,
    );
    const personaName =
      VOICE_PERSONAS.find((v) => v.voiceName === targetVoice)?.displayName ||
      targetVoice;

    const sessionId = ++playbackSessionRef.current;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    const audio = getAudioElement();
    audio.ontimeupdate = null;
    audio.onloadedmetadata = null;
    audio.onended = null;
    audio.onerror = null;

    const bindPlaybackHandlers = (usedCache: boolean) => {
      let lastReportedSentence = clampedStart;
      audio.ontimeupdate = () => {
        if (playbackSessionRef.current !== sessionId) return;
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
        setDurationSec(audio.duration);
        setCurrentTimeSec(audio.currentTime);
        const progress = audio.currentTime / audio.duration;
        const nextIdx = findActiveSentenceIndex(ranges, progress);
        if (nextIdx >= 0 && nextIdx !== lastReportedSentence) {
          lastReportedSentence = nextIdx;
          setActiveSentence(nextIdx);
          if (usedCache) {
            setStatusMessage(
              `Menggunakan Cache – Tidak menggunakan kuota Gemini (kalimat ${nextIdx + 1}/${list.length})`,
            );
          } else {
            setStatusMessage(
              `Sedang membacakan kalimat ${nextIdx + 1} dari ${list.length} (${personaName})`,
            );
          }
        }
      };

      audio.onended = () => {
        if (playbackSessionRef.current !== sessionId) return;
        stopPlayback('Selesai membacakan seluruh materi.', 'Standby');
      };

      audio.onerror = () => {
        if (playbackSessionRef.current !== sessionId) return;
        setErrorMessage('Audio gagal diputar oleh browser.');
        stopPlayback('Gagal memutar audio.', 'Standby');
      };
    };

    const seekToStartSentence = () => {
      if (
        Number.isFinite(audio.duration) &&
        audio.duration > 0 &&
        ranges[clampedStart]
      ) {
        const targetT = ranges[clampedStart].startRatio * audio.duration;
        audio.currentTime = targetT;
        setCurrentTimeSec(targetT);
      } else if (clampedStart === 0) {
        audio.currentTime = 0;
        setCurrentTimeSec(0);
      }
    };

    setErrorMessage(null);
    setPlayingLibraryKey(null);
    setActiveSentence(clampedStart);

    // Fast path: audio for this exact passage already loaded in player
    if (
      !forceRefresh &&
      loadedPassageKeyRef.current === targetCacheKey &&
      audio.src &&
      audio.readyState >= 1
    ) {
      audio.pause();
      audio.playbackRate = speechRateRef.current;
      audio.volume = volumeRef.current;
      audio.preservesPitch = true;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationSec(audio.duration);
      }
      seekToStartSentence();
      bindPlaybackHandlers(true);
      setBrowserCacheHits((c) => c + 1);
      setPlaybackState('playing');
      setStudioStatus('Menggunakan Cache – Tidak menggunakan kuota Gemini');
      setStatusMessage(
        `Menggunakan Cache – Tidak menggunakan kuota Gemini (kalimat ${clampedStart + 1}/${list.length})`,
      );
      try {
        await audio.play();
      } catch (err) {
        if (playbackSessionRef.current !== sessionId) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Gagal memutar audio narasi.',
        );
        stopPlayback('Gagal memutar audio.', 'Standby');
      }
      return;
    }

    audio.pause();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setPlaybackState('loading');
    setStudioStatus('Menghubungi Gemini AI');
    setStatusMessage('Memeriksa cache browser & server...');

    try {
      const result = await fetchNeuralAudio(
        fullText,
        targetVoice,
        targetStyle,
        targetLang,
        isPublicContent,
        forceRefresh,
        controller.signal,
      );

      if (playbackSessionRef.current !== sessionId) return;

      loadedPassageKeyRef.current = targetCacheKey;
      audio.src = result.blobUrl;
      audio.playbackRate = speechRateRef.current;
      audio.volume = volumeRef.current;
      audio.preservesPitch = true;

      audio.onloadedmetadata = () => {
        if (playbackSessionRef.current !== sessionId) return;
        const dur = Number.isFinite(audio.duration) ? audio.duration : null;
        if (dur !== null) {
          setDurationSec(dur);
        }
        setTtsDiagnostics((prev) =>
          prev
            ? {
                ...prev,
                durationSec: prev.durationSec ?? dur,
                playbackStatus: 'decoded_ok',
              }
            : prev,
        );
        setBrowserDecodeNote(
          dur
            ? `Decode HTMLAudioElement sukses (${dur.toFixed(1)} detik).`
            : 'Decode HTMLAudioElement sukses.',
        );
        if (clampedStart > 0) {
          seekToStartSentence();
        }
      };

      if (audio.readyState >= 1) {
        if (Number.isFinite(audio.duration)) setDurationSec(audio.duration);
        if (clampedStart > 0) seekToStartSentence();
      }

      const usedCache =
        result.source === 'browser_cache' || result.source === 'server_cache';
      bindPlaybackHandlers(usedCache);
      setPlaybackState('playing');
      setTtsDiagnostics((prev) =>
        prev ? { ...prev, playbackStatus: 'playing' } : prev,
      );

      if (usedCache) {
        setStudioStatus('Menggunakan Cache – Tidak menggunakan kuota Gemini');
        setStatusMessage(
          `Menggunakan Cache – Tidak menggunakan kuota Gemini (kalimat ${clampedStart + 1}/${list.length})`,
        );
      } else {
        setStudioStatus('Menghubungi Gemini AI');
        setStatusMessage(
          `Berhasil dari Gemini AI — membacakan kalimat ${clampedStart + 1} dari ${list.length} (${personaName})`,
        );
      }

      await audio.play();
    } catch (err) {
      if (playbackSessionRef.current !== sessionId) return;
      if (err instanceof Error && err.name === 'AbortError') return;

      const errorCode = err instanceof StudioTtsHttpError ? err.errorCode : undefined;
      const statusCode = err instanceof StudioTtsHttpError ? err.statusCode : 0;
      const isAppDailyLimit = errorCode === 'APP_DAILY_LIMIT_REACHED';
      const isGoogleQuotaExhausted =
        errorCode === 'QUOTA_EXCEEDED' ||
        (statusCode === 429 && !isAppDailyLimit);

      if (err instanceof StudioTtsHttpError && err.diagnostics) {
        setTtsDiagnostics(err.diagnostics);
      } else {
        setTtsDiagnostics((prev) => ({
          backendOk: statusCode > 0 && statusCode !== 404,
          hasValidApiKey:
            statusCode === 401 ||
            statusCode === 403 ||
            errorCode === 'MISSING_API_KEY' ||
            errorCode === 'API_KEY_INVALID'
              ? false
              : serverHasApiKey ?? prev?.hasValidApiKey ?? false,
          activeModel: ttsModel,
          quotaState: isGoogleQuotaExhausted
            ? 'exhausted'
            : serverMonitor?.googleQuotaState ?? 'unknown',
          httpStatus: statusCode || 0,
          errorCode: errorCode || (statusCode === 0 ? 'PLAYBACK_OR_NETWORK_ERROR' : null),
          requestDurationMs: prev?.requestDurationMs ?? 0,
          conversionStatus: 'error',
          sourceMimeType: null,
          outputMimeType: null,
          sampleRate: null,
          channels: null,
          bitsPerSample: null,
          durationSec: null,
          byteLength: null,
          playbackStatus: statusCode === 0 ? 'decode_error' : 'api_error',
          source: 'error',
          timestamp: Date.now(),
        }));
      }

      const nextBadge: StudioStatusLabel = isAppDailyLimit
        ? 'Batas penggunaan harian aplikasi tercapai'
        : isGoogleQuotaExhausted
          ? 'Kuota Gemini Free Tier sedang habis. Silakan coba kembali setelah kuota tersedia'
          : 'Standby';

      const msg =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat memproses suara natural AI.';

      setErrorMessage(msg);
      stopPlayback(
        isAppDailyLimit
          ? 'Batas penggunaan harian aplikasi tercapai'
          : isGoogleQuotaExhausted
            ? 'Kuota Gemini Free Tier sedang habis. Silakan coba kembali setelah kuota tersedia'
            : 'Gagal memuat suara AI.',
        nextBadge,
      );
    }
  };

  const handlePlayLibraryClip = async (clip: StoredAudioClip) => {
    const sessionId = ++playbackSessionRef.current;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    let blobUrl = audioCacheRef.current.get(clip.key);
    if (!blobUrl) {
      blobUrl = URL.createObjectURL(clip.audioBlob);
      audioCacheRef.current.set(clip.key, blobUrl);
    }

    const audio = getAudioElement();
    audio.ontimeupdate = null;
    audio.onloadedmetadata = null;
    audio.onended = () => {
      if (playbackSessionRef.current !== sessionId) return;
      stopPlayback('Selesai memutar dari Pustaka Audio.', 'Standby');
    };
    audio.onerror = () => {
      if (playbackSessionRef.current !== sessionId) return;
      setErrorMessage('Gagal memutar audio tersimpan.');
      stopPlayback('Gagal memutar audio tersimpan.', 'Standby');
    };

    loadedPassageKeyRef.current = clip.key;
    audio.src = blobUrl;
    audio.playbackRate = speechRateRef.current;
    audio.preservesPitch = true;

    setErrorMessage(null);
    setActiveSentence(-1);
    setPlayingLibraryKey(clip.key);
    setBrowserCacheHits((c) => c + 1);
    setPlaybackState('playing');
    setStudioStatus('Menggunakan Cache – Tidak menggunakan kuota Gemini');
    setStatusMessage('Menggunakan Cache – Tidak menggunakan kuota Gemini');

    try {
      await audio.play();
    } catch (err) {
      if (playbackSessionRef.current !== sessionId) return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memutar audio dari pustaka.',
      );
      stopPlayback('Gagal memutar audio.', 'Standby');
    }
  };

  const handleDeleteLibraryClip = async (key: string) => {
    if (playingLibraryKey === key || loadedPassageKeyRef.current === key) {
      loadedPassageKeyRef.current = null;
      stopPlayback('Audio dihapus dari Pustaka Audio.', 'Standby');
    }
    const existingUrl = audioCacheRef.current.get(key);
    if (existingUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(existingUrl);
    }
    audioCacheRef.current.delete(key);
    await deletePersistentAudioClip(key);
    await refreshAudioLibrary();
    setLibraryNotice('Audio berhasil dihapus dari cache lokal.');
  };

  const handleCleanupExpiredLibrary = async () => {
    const removed = await cleanupExpiredAudioClips();
    await refreshAudioLibrary();
    setLibraryNotice(
      removed > 0
        ? `Berhasil membersihkan ${removed} audio kedaluwarsa.`
        : 'Semua audio di Pustaka masih aktif (belum ada yang kedaluwarsa).',
    );
  };

  const playFromSentence = (
    idx: number,
    targetEngine: TTSEngineMode = engineMode,
    targetVoice: TTSVoiceName = voiceName,
    targetStyle: TTSStyleKey = styleKey,
    targetLang: TTSLanguage = language,
    forceRefresh = false,
  ) => {
    if (targetEngine === 'free_browser') {
      speakBrowserSentence(idx, sentences, targetVoice, targetLang);
    } else {
      void playStudioPassageFromSentence(
        idx,
        sentences,
        targetVoice,
        targetStyle,
        targetLang,
        isPublicPassage,
        forceRefresh,
      );
    }
  };

  const handlePlayFromStartOrActive = async () => {
    if (playbackState === 'paused') {
      await handleResume();
      return;
    }
    const startIdx =
      activeSentence >= 0 && activeSentence < sentences.length ? activeSentence : 0;
    playFromSentence(startIdx, engineMode, voiceName, styleKey, language, false);
  };

  const handleResume = async () => {
    if (sentences.length === 0) {
      setErrorMessage('Tulis minimal satu kalimat terlebih dahulu untuk dibacakan.');
      return;
    }
    const currentIdx =
      activeSentence >= 0 && activeSentence < sentences.length ? activeSentence : 0;

    if (engineMode === 'free_browser') {
      if (
        playbackState === 'paused' &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window
      ) {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
          setPlaybackState('playing');
          setStudioStatus('Sedang Membaca');
          setStatusMessage(
            `Melanjutkan kalimat ${currentIdx + 1} dari ${sentences.length} (Gratis Tanpa Batas)`,
          );
          return;
        }
      }
      speakBrowserSentence(currentIdx, sentences, voiceName, language);
      return;
    }

    if (playbackState === 'paused' && audioRef.current && audioRef.current.src) {
      const audio = audioRef.current;
      try {
        audio.playbackRate = speechRateRef.current;
        audio.volume = volumeRef.current;
        audio.preservesPitch = true;
        setPlaybackState('playing');
        setStudioStatus('Sedang Membaca');
        setStatusMessage(
          `Melanjutkan kalimat ${currentIdx + 1} dari ${sentences.length} (${selectedPersona.displayName})`,
        );
        await audio.play();
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Gagal melanjutkan pemutaran audio.',
        );
        stopPlayback();
      }
      return;
    }

    await playStudioPassageFromSentence(
      currentIdx,
      sentences,
      voiceName,
      styleKey,
      language,
      isPublicPassage,
      false,
    );
  };

  const handlePause = () => {
    if (playbackState !== 'playing') return;
    if (engineMode === 'free_browser') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.pause();
      }
      setPlaybackState('paused');
      setStudioStatus('Dijeda');
      setStatusMessage('Audio narasi dijeda.');
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      setPlaybackState('paused');
      setStudioStatus('Dijeda');
      setStatusMessage('Audio narasi dijeda.');
    }
  };

  const handleSeek = (targetSeconds: number) => {
    if (
      engineMode !== 'studio_ai' ||
      !audioRef.current ||
      !Number.isFinite(audioRef.current.duration) ||
      audioRef.current.duration <= 0
    ) {
      return;
    }
    const clamped = Math.max(0, Math.min(targetSeconds, audioRef.current.duration));
    audioRef.current.currentTime = clamped;
    setCurrentTimeSec(clamped);
    const idx = findActiveSentenceIndex(
      sentenceRanges,
      clamped / audioRef.current.duration,
    );
    if (idx >= 0) setActiveSentence(idx);
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    volumeRef.current = clamped;
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  };

  const handlePrevSentence = () => {
    const prevIdx = Math.max(0, (activeSentence > 0 ? activeSentence : 1) - 1);
    playFromSentence(prevIdx);
  };

  const handleNextSentence = () => {
    const base = activeSentence >= 0 ? activeSentence : 0;
    const nextIdx = Math.min(Math.max(0, sentences.length - 1), base + 1);
    playFromSentence(nextIdx);
  };

  const handleRateChange = (newRate: number) => {
    setSpeechRate(newRate);
    speechRateRef.current = newRate;
    if (engineMode === 'free_browser') {
      if (playbackState === 'playing') {
        const idx = activeSentence >= 0 ? activeSentence : 0;
        speakBrowserSentence(idx, sentences, voiceName, language);
      }
      return;
    }
    if (audioRef.current) {
      audioRef.current.playbackRate = newRate;
      audioRef.current.preservesPitch = true;
    }
  };

  const handleEngineSwitch = (nextEngine: TTSEngineMode) => {
    if (nextEngine === engineMode) return;
    stopPlayback(
      nextEngine === 'free_browser'
        ? 'Mode Gratis Tanpa Batas aktif. Siap membaca tanpa batas kuota.'
        : 'Mode Studio AI (Gemini Neural) aktif.',
      'Standby',
    );
    setErrorMessage(null);
    setBrowserVoiceNotice(null);
    setEngineMode(nextEngine);
  };

  const handleModeChange = (mode: DemoPresetMode) => {
    loadedPassageKeyRef.current = null;
    stopPlayback('Mode teks diubah. Siap memutar audio.', 'Standby');
    setErrorMessage(null);
    setBrowserVoiceNotice(null);
    setPresetMode(mode);
  };

  const handleVoiceChange = (nextVoice: TTSVoiceName) => {
    loadedPassageKeyRef.current = null;
    setVoiceName(nextVoice);
    if (playbackState === 'playing' || playbackState === 'loading') {
      const idx = activeSentence >= 0 ? activeSentence : 0;
      playFromSentence(idx, engineMode, nextVoice, styleKey, language);
    }
  };

  const handleStyleChange = (nextStyle: TTSStyleKey) => {
    loadedPassageKeyRef.current = null;
    setStyleKey(nextStyle);
    if (
      engineMode === 'studio_ai' &&
      (playbackState === 'playing' || playbackState === 'loading')
    ) {
      const idx = activeSentence >= 0 ? activeSentence : 0;
      playFromSentence(idx, engineMode, voiceName, nextStyle, language);
    }
  };

  const handleExpressionChange = (nextExpr: TTSExpressionLevel) => {
    loadedPassageKeyRef.current = null;
    if (playbackState !== 'idle') stopPlayback();
    setExpressionLevel(nextExpr);
  };

  const handleRefreshCache = () => {
    const idx = activeSentence >= 0 && activeSentence < sentences.length ? activeSentence : 0;
    playFromSentence(idx, 'studio_ai', voiceName, styleKey, language, true);
  };

  const dailyLimit = serverMonitor?.dailyRequestLimit ?? 100;
  const geminiCallsToday = serverMonitor?.geminiApiCalls ?? 0;
  const remainingDaily =
    serverMonitor?.remainingDailyRequests ?? Math.max(0, dailyLimit - geminiCallsToday);
  const totalCacheHits = browserCacheHits + (serverMonitor?.serverCacheHits || 0);

  const freeTierStatusLabel = (() => {
    if (geminiCallsToday >= dailyLimit) {
      return `Free Tier (Batas Internal ${dailyLimit}/${dailyLimit} Tercapai)`;
    }
    if (serverMonitor?.googleQuotaState === 'exhausted') {
      return serverMonitor.googleResetHintSeconds
        ? `Free Tier (Kuota Google Habis • Reset ~${serverMonitor.googleResetHintSeconds} dtk)`
        : 'Free Tier (Kuota Google Habis)';
    }
    if (serverMonitor?.googleQuotaState === 'available') {
      return 'Free Tier (Terkonfirmasi Aktif)';
    }
    return 'Free Tier (Status Google: Belum Dikonfirmasi)';
  })();

  const badgeToneClass =
    studioStatus === 'Batas penggunaan harian aplikasi tercapai' ||
    studioStatus ===
      'Kuota Gemini Free Tier sedang habis. Silakan coba kembali setelah kuota tersedia'
      ? 'bg-red-100 text-red-800'
      : studioStatus === 'Menghubungi Gemini AI'
        ? 'bg-amber-100 text-amber-800'
        : studioStatus === 'Menggunakan Cache – Tidak menggunakan kuota Gemini'
          ? 'bg-sky-100 text-sky-800'
          : 'bg-emerald-100 text-emerald-800';

  const shortBadgeText =
    studioStatus === 'Menggunakan Cache – Tidak menggunakan kuota Gemini'
      ? 'Menggunakan Cache'
      : studioStatus === 'Batas penggunaan harian aplikasi tercapai'
        ? 'Batas Harian Tercapai'
        : studioStatus ===
            'Kuota Gemini Free Tier sedang habis. Silakan coba kembali setelah kuota tersedia'
          ? 'Kuota Google Habis'
          : studioStatus;

  return (
    <div className="glass-panel rounded-2xl shadow-xl p-6 flex flex-col border-t-4 border-t-emerald-500 min-h-[500px]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b border-gray-200 pb-3">
        <div>
          <h2 className="text-lg md:text-xl font-bold text-gray-800 flex items-center gap-2">
            <i className="fa-solid fa-microphone-lines text-emerald-600" aria-hidden="true"></i>
            Pemutar Narasi Audio EduZone
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {engineMode === 'studio_ai'
              ? `Studio AI (${ttsModel}) — Free Tier Resmi maks ${dailyLimit}/hari + Smart Cache.`
              : 'Mode Gratis Tanpa Batas — memakai suara natural browser (0 kuota API).'}
          </p>
        </div>

        <span
          title={studioStatus}
          className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 ${badgeToneClass}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              badgeToneClass.includes('red')
                ? 'bg-red-500'
                : badgeToneClass.includes('amber')
                  ? 'bg-amber-500 animate-pulse'
                  : badgeToneClass.includes('sky')
                    ? 'bg-sky-500'
                    : playbackState === 'playing'
                      ? 'bg-emerald-500 animate-ping'
                      : 'bg-gray-400'
            }`}
          ></span>
          {shortBadgeText}
        </span>
      </div>

      {/* Audio Engine Mode Selector */}
      <div className="mb-4">
        <span className="block text-xs font-semibold text-gray-700 mb-1.5">
          Mode Mesin Suara:
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleEngineSwitch('studio_ai')}
            className={`px-3 py-2 rounded-xl text-left text-xs transition-all cursor-pointer border ${
              engineMode === 'studio_ai'
                ? 'bg-indigo-50 border-indigo-500 text-indigo-950 shadow-xs'
                : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <div className="font-bold flex items-center justify-between">
              <span>Studio AI (Gemini Neural)</span>
              {engineMode === 'studio_ai' && (
                <i className="fa-solid fa-circle-check text-indigo-600" aria-hidden="true"></i>
              )}
            </div>
            <div className="text-[11px] opacity-80 mt-0.5">
              Smart Cache + Pengaman Kuota Free Tier ({remainingDaily}/{dailyLimit} tersisa)
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleEngineSwitch('free_browser')}
            className={`px-3 py-2 rounded-xl text-left text-xs transition-all cursor-pointer border ${
              engineMode === 'free_browser'
                ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-xs'
                : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <div className="font-bold flex items-center justify-between">
              <span>Gratis Tanpa Batas</span>
              {engineMode === 'free_browser' && (
                <i className="fa-solid fa-circle-check text-emerald-600" aria-hidden="true"></i>
              )}
            </div>
            <div className="text-[11px] opacity-80 mt-0.5 truncate">
              {matchedBrowserVoice
                ? presetMode === 'custom' &&
                  customLanguageMode === 'auto' &&
                  language === 'id-ID' &&
                  matchedEnglishVoice
                  ? `Suara: ${matchedBrowserVoice.name} • EN: ${matchedEnglishVoice.name}`
                  : `Suara: ${matchedBrowserVoice.name}`
                : language === 'en-GB' && browserVoices.length > 0
                  ? 'Suara English belum tersedia di perangkat'
                  : 'Suara bawaan browser (0 kuota API)'}
            </div>
          </button>
        </div>
      </div>

      {/* Voice/Model/Style/Expression & Pro Transport Player */}

      {/* Material Source Switcher */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button
          type="button"
          onClick={() => handleModeChange('id')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
            presetMode === 'id'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
          }`}
        >
          Materi Indonesia (IPAS)
        </button>
        <button
          type="button"
          onClick={() => handleModeChange('en')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
            presetMode === 'en'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
          }`}
        >
          Cambridge Science (English)
        </button>
        <button
          type="button"
          onClick={() => handleModeChange('custom')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
            presetMode === 'custom'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
          }`}
        >
          Tulis Teks Sendiri
        </button>
      </div>

      {presetMode === 'custom' && (
        <div className="mb-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="tts-custom-input"
              className="block text-xs font-semibold text-gray-700"
            >
              Masukkan Naskah Materi (Cache Privat):
            </label>
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              <span className="text-gray-500 mr-1">Bahasa:</span>
              {(
                [
                  { id: 'auto', label: 'Otomatis (ID/EN)' },
                  { id: 'id-ID', label: 'Indonesia' },
                  { id: 'en-GB', label: 'English' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    loadedPassageKeyRef.current = null;
                    if (playbackState !== 'idle') stopPlayback();
                    setCustomLanguageMode(opt.id);
                  }}
                  className={`px-2 py-0.5 rounded-md font-semibold border cursor-pointer transition-colors ${
                    customLanguageMode === opt.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            id="tts-custom-input"
            rows={3}
            value={customText}
            onChange={(e) => {
              loadedPassageKeyRef.current = null;
              if (playbackState !== 'idle') stopPlayback();
              setCustomText(e.target.value);
            }}
            placeholder="Ketik atau tempel paragraf materi bahasa Indonesia atau English di sini..."
            className="w-full p-3 rounded-xl border border-gray-300 bg-white text-gray-800 text-xs md:text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none resize-none"
          />
          {customLanguageMode === 'auto' && (
            <p className="text-[11px] text-gray-500">
              Deteksi otomatis: <strong className="text-gray-700">{language === 'en-GB' ? 'English (en-GB)' : 'Bahasa Indonesia (id-ID)'}</strong> — kata berbahasa Inggris di dalam teks Indonesia otomatis dibaca dengan aksen Inggris pada Mode Gratis.
            </p>
          )}
        </div>
      )}

      {/* Pro Audio Controls Player */}
      <div className="mb-4">
        <TtsAudioPlayer
          playbackState={playbackState}
          statusMessage={statusMessage}
          currentTimeSec={currentTimeSec}
          durationSec={durationSec}
          volume={volume}
          speechRate={speechRate}
          ttsModel={ttsModel}
          voiceName={voiceName}
          styleKey={styleKey}
          expressionLevel={expressionLevel}
          sentenceCount={sentences.length}
          activeSentenceIndex={activeSentence}
          onPlay={() => void handlePlayFromStartOrActive()}
          onPause={handlePause}
          onResume={() => void handleResume()}
          onStop={() => stopPlayback()}
          onReplay={() => playFromSentence(0)}
          onPrevSentence={handlePrevSentence}
          onNextSentence={handleNextSentence}
          onSeek={handleSeek}
          onVolumeChange={handleVolumeChange}
          onRateChange={handleRateChange}
          onModelChange={(m) => {
            loadedPassageKeyRef.current = null;
            if (playbackState !== 'idle') stopPlayback();
            setTtsModel(m);
          }}
          onVoiceChange={handleVoiceChange}
          onStyleChange={handleStyleChange}
          onExpressionChange={handleExpressionChange}
          onRefreshCache={engineMode === 'studio_ai' ? handleRefreshCache : undefined}
          disableSeekAndVolume={engineMode === 'free_browser'}
        />
      </div>

      {/* Quota Management Strip (D) */}
      {engineMode === 'studio_ai' && (
        <div className="mb-3 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <span className="text-slate-400 block">Gemini Hari Ini</span>
              <strong className="text-slate-800">
                {geminiCallsToday} / {dailyLimit}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Sisa Batas Internal</span>
              <strong className="text-emerald-700">{remainingDaily} tersisa</strong>
            </div>
            <div>
              <span className="text-slate-400 block">Cache Hit</span>
              <strong className="text-sky-700">{totalCacheHits}x hit</strong>
            </div>
            <div>
              <span className="text-slate-400 block">Audio Library</span>
              <strong className="text-indigo-700">{audioLibrary.length} tersimpan</strong>
            </div>
          </div>
          <div className="pt-1 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-slate-700">{freeTierStatusLabel}</span>
            <span className="text-slate-400">Model: {ttsModel}</span>
          </div>
        </div>
      )}

      {engineMode === 'studio_ai' && (
        <div className="mb-3">
          <TtsDiagnosticsPanel
            diagnostics={ttsDiagnostics}
            serverHasApiKey={serverHasApiKey}
            activeModel={ttsModel}
            monitor={serverMonitor}
            browserDecodeNote={browserDecodeNote}
          />
        </div>
      )}

      {/* Error Alert with Retry */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex flex-col gap-2"
        >
          <div className="flex items-start justify-between gap-2">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-red-500 hover:text-red-700 font-bold cursor-pointer shrink-0"
              aria-label="Tutup pesan error audio"
            >
              ✕
            </button>
          </div>
          {engineMode === 'studio_ai' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  playFromSentence(
                    lastAttemptedIndex,
                    'studio_ai',
                    voiceName,
                    styleKey,
                    language,
                    false,
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs cursor-pointer transition-colors flex items-center gap-1.5"
              >
                <i className="fa-solid fa-rotate-right" aria-hidden="true"></i> Coba Lagi
              </button>
              <button
                type="button"
                onClick={() => handleEngineSwitch('free_browser')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 font-semibold text-xs cursor-pointer transition-colors"
              >
                Alternatif: Mode Gratis Tanpa Batas
              </button>
            </div>
          )}
        </div>
      )}

      {/* Missing Foreign Voice Pack Warning */}
      {engineMode === 'free_browser' && browserVoiceNotice && (
        <div
          role="status"
          className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start justify-between gap-2"
        >
          <span>{browserVoiceNotice}</span>
          <button
            type="button"
            onClick={() => setBrowserVoiceNotice(null)}
            className="text-amber-600 hover:text-amber-800 font-bold cursor-pointer shrink-0"
            aria-label="Tutup peringatan suara browser"
          >
            ✕
          </button>
        </div>
      )}

      {/* Status Message */}
      <div className="text-xs text-gray-600 mb-3 flex items-center gap-1.5 italic font-medium">
        {(playbackState === 'playing' || playbackState === 'loading') && (
          <i
            className="fa-solid fa-circle-notch fa-spin text-emerald-500"
            aria-hidden="true"
          ></i>
        )}
        <span>Status Audio: {statusMessage}</span>
      </div>

      {/* Interactive Sentence List with Live Highlighting */}
      <div className="flex-grow p-4 bg-white border border-gray-200 rounded-xl space-y-2.5 shadow-inner mb-4">
        {sentences.length === 0 ? (
          <p className="text-xs text-gray-400 italic">
            Belum ada kalimat untuk dibacakan. Masukkan teks pada kolom di atas.
          </p>
        ) : (
          sentences.map((sentence, idx) => {
            const isActive = activeSentence === idx;
            return (
              <button
                key={`${idx}-${sentence.slice(0, 16)}`}
                type="button"
                onClick={() => playFromSentence(idx)}
                className={`w-full text-left transition-all p-2.5 rounded-lg leading-relaxed cursor-pointer block ${
                  idx === 0 && presetMode !== 'custom'
                    ? 'text-sm md:text-base font-bold'
                    : 'text-xs md:text-sm'
                } ${
                  isActive
                    ? 'bg-amber-200/90 text-indigo-950 font-semibold shadow-sm ring-2 ring-amber-400'
                    : 'text-gray-700 hover:bg-emerald-50/70'
                }`}
              >
                {sentence}
              </button>
            );
          })
        )}
      </div>

      {/* C. Audio Library (Pustaka Audio Tersimpan di IndexedDB) */}
      <section
        aria-label="Audio Library Tersimpan"
        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div>
            <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <i className="fa-solid fa-folder-music text-indigo-600" aria-hidden="true"></i>
              Pustaka Audio Tersimpan ({audioLibrary.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Putar ulang narasi yang sudah tersimpan di cache browser tanpa memanggil Gemini API.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCleanupExpiredLibrary}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer transition-colors"
          >
            Bersihkan Kedaluwarsa
          </button>
        </div>

        {libraryNotice && (
          <p className="text-[11px] text-indigo-700 mb-2 font-medium">{libraryNotice}</p>
        )}

        {audioLibrary.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-2">
            Belum ada narasi audio tersimpan. Audio Studio AI yang berhasil dibuat akan otomatis tersimpan di sini selama 7 hari.
          </p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {audioLibrary.map((clip) => {
              const personaLabel =
                VOICE_PERSONAS.find((v) => v.voiceName === clip.metadata?.voiceName)
                  ?.displayName ||
                clip.metadata?.voiceName ||
                'Studio AI';
              const textSnippet = clip.metadata?.text || 'Narasi Audio Tersimpan';
              const isPublicClip = clip.metadata?.isPublicContent !== false;
              const isCurrentlyPlaying = playingLibraryKey === clip.key;

              return (
                <div
                  key={clip.key}
                  className={`p-2.5 rounded-lg border bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    isCurrentlyPlaying ? 'border-sky-400 ring-1 ring-sky-300' : 'border-slate-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {textSnippet}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                      <span>{personaLabel}</span>
                      <span>•</span>
                      <span>{clip.metadata?.language || 'id-ID'}</span>
                      <span>•</span>
                      <span>Dibuat: {formatDateTimeId(clip.savedAt)}</span>
                      <span>•</span>
                      <span>{Math.max(1, Math.round(clip.sizeBytes / 1024))} KB Blob</span>
                      <span>•</span>
                      <span
                        className={
                          isPublicClip ? 'text-sky-700 font-medium' : 'text-amber-700 font-medium'
                        }
                      >
                        {isPublicClip
                          ? 'Cache Aktif (Publik)'
                          : 'Cache Aktif (Privat Browser)'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePlayLibraryClip(clip)}
                      className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      Putar Ulang
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLibraryClip(clip.key)}
                      aria-label={`Hapus audio ${textSnippet.slice(0, 24)}`}
                      className="px-2.5 py-1 rounded-md bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="mt-3 text-xs text-gray-500 text-center">
        <span>
          Klik <strong>Putar Narasi</strong> atau klik kalimat mana saja (
          {engineMode === 'free_browser'
            ? 'Gratis Tanpa Batas — Suara Browser'
            : selectedPersona.displayName}
          ).
        </span>
      </div>
    </div>
  );
}
