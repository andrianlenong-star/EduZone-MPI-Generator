import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  type PromptInput,
  isCambridgeSelection,
  phaseLabels,
  subjectLabels,
} from '../utils/promptGenerator.ts';
import {
  FREE_TIER_TTS_MODELS,
  type FreeTierTtsModel,
  TTS_DEFAULT_MODEL,
  TTS_PROMPT_VERSION,
  type TTSExpressionLevel,
  type TTSLanguage,
  type TTSStyleKey,
  type TTSVoiceName,
  type TtsUsageMonitorSnapshot,
  buildTtsCacheKey,
  computeSentenceTimeRanges,
  findActiveSentenceIndex,
  parseTtsApiResponse,
  splitNarrationSentences,
} from '../utils/ttsVoices.ts';
import {
  FREE_TIER_TEXT_MODELS,
  type FreeTierAuditReport,
  type FreeTierTextModel,
  buildFreeTierAuditReport,
} from '../utils/freeTierGuard.ts';
import {
  type MpiLessonPackage,
  buildFullLessonNarration,
  buildMpiCacheKey,
  buildMpiStandaloneHtml,
  createOfflineSampleMpiLesson,
} from '../utils/mpiContent.ts';
import {
  type VectorSceneSpec,
  buildDeterministicVectorScene,
} from '../utils/vectorIllustration.ts';
import {
  blobToDataUrl,
  deletePersistentAudioClip,
  getPersistentAudioClip,
  savePersistentAudioClip,
} from '../utils/ttsAudioCache.ts';
import {
  type TtsDiagnosticSnapshot,
  concatenateWavBytes,
  inspectAudioBlobForBrowser,
  splitTextIntoTtsChunks,
} from '../utils/ttsAudioUtils.ts';
import { buildScene3dSpecFromConcept } from '../utils/scene3dSpec.ts';
import VectorIllustrationRenderer from './VectorIllustrationRenderer.tsx';
import TtsDiagnosticsPanel from './TtsDiagnosticsPanel.tsx';
import TtsAudioPlayer, { type TtsScopeMode } from './TtsAudioPlayer.tsx';

const LazyScene3DRenderer = React.lazy(() => import('./Scene3DRenderer.tsx'));

interface MpiMonitorSnapshot {
  model: string;
  geminiApiCalls: number;
  dailyRequestLimit: number;
  remainingDailyRequests: number;
  serverCacheHits: number;
  googleQuotaState: 'unknown' | 'available' | 'exhausted';
  googleResetHintSeconds: number | null;
}

const LOCAL_LESSON_CACHE_KEY = 'eduzone_mpi_lessons_v1';
const LOCAL_VECTOR_CACHE_KEY = 'eduzone_vector_cache_v1';

function readCachedLessonMap(): Record<string, MpiLessonPackage> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_LESSON_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, MpiLessonPackage>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCachedLesson(cacheKey: string, lesson: MpiLessonPackage) {
  if (typeof window === 'undefined') return;
  try {
    const current = readCachedLessonMap();
    const keys = Object.keys(current);
    if (keys.length >= 12 && !current[cacheKey]) {
      delete current[keys[0]];
    }
    current[cacheKey] = lesson;
    window.localStorage.setItem(LOCAL_LESSON_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function readCachedVectorMap(): Record<string, VectorSceneSpec> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_VECTOR_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, VectorSceneSpec>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCachedVector(cacheKey: string, scene: VectorSceneSpec) {
  if (typeof window === 'undefined') return;
  try {
    const current = readCachedVectorMap();
    const keys = Object.keys(current);
    if (keys.length >= 24 && !current[cacheKey]) {
      delete current[keys[0]];
    }
    current[cacheKey] = scene;
    window.localStorage.setItem(LOCAL_VECTOR_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export interface MpiCanvasStudioProps extends PromptInput {
  authToken?: string | null;
  onUnauthorized?: () => void;
}

interface SavedMpiEntry {
  storageKey: string;
  lesson: MpiLessonPackage;
}

function listSavedMpiEntries(): SavedMpiEntry[] {
  const map = readCachedLessonMap();
  const seenTitles = new Set<string>();
  const entries: SavedMpiEntry[] = [];
  for (const [storageKey, item] of Object.entries(map).reverse()) {
    if (!item || item.generatedByModel === 'local-offline-template') continue;
    const dedupeKey = `${item.title}::${item.generatedByModel}`;
    if (seenTitles.has(dedupeKey)) continue;
    seenTitles.add(dedupeKey);
    entries.push({ storageKey, lesson: item });
  }
  return entries;
}

function removeSavedMpiEntry(storageKey: string) {
  if (typeof window === 'undefined') return;
  try {
    const current = readCachedLessonMap();
    delete current[storageKey];
    window.localStorage.setItem(LOCAL_LESSON_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors
  }
}

export default function MpiCanvasStudio(props: MpiCanvasStudioProps) {
  const effectivePhase = props.phase || 'fase_c';
  const effectiveSubject = props.subject || 'ipas';
  const subjectLabel = subjectLabels[effectiveSubject] || 'IPAS / Terpadu';
  const phaseLabel = phaseLabels[effectivePhase] || 'Kurikulum Merdeka SD';
  const language: TTSLanguage = isCambridgeSelection(effectiveSubject, effectivePhase)
    ? 'en-GB'
    : 'id-ID';

  const buildApiHeaders = (withJson = false): Record<string, string> => ({
    'X-Requested-With': 'XMLHttpRequest',
    ...(withJson ? { 'Content-Type': 'application/json' } : {}),
    ...(props.authToken ? { Authorization: `Bearer ${props.authToken}` } : {}),
  });

  const currentCacheKey = useMemo(
    () =>
      buildMpiCacheKey({
        topic: props.topic || 'Siklus Air dan Kelestarian Lingkungan',
        audience: props.audience || 'Siswa SD Kelas 1-6',
        phase: effectivePhase,
        subject: effectiveSubject,
        tone: props.tone,
        objective: props.objective,
      }),
    [
      props.topic,
      props.audience,
      effectivePhase,
      effectiveSubject,
      props.tone,
      props.objective,
    ],
  );

  const [textModel, setTextModel] = useState<FreeTierTextModel>('gemini-4-hydrogen');
  const lessonStorageKey = `${textModel}::${currentCacheKey}`;

  const [lesson, setLesson] = useState<MpiLessonPackage>(() => {
    const map = readCachedLessonMap();
    const cached =
      map[lessonStorageKey] ||
      (textModel === 'gemini-4-hydrogen' ? map[currentCacheKey] : undefined);
    if (cached) return cached;
    return createOfflineSampleMpiLesson({
      topic: props.topic || 'Siklus Air dan Kelestarian Lingkungan',
      subjectLabel,
      phaseLabel,
    });
  });

  const [activeConceptIdx, setActiveConceptIdx] = useState<number>(0);
  const [visualMode, setVisualMode] = useState<'3d' | 'svg'>('3d');
  const [webglFallbackNotice, setWebglFallbackNotice] = useState<string | null>(null);
  const [simValue, setSimValue] = useState<number>(lesson.simulation.initialValue ?? 50);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});

  // Generation & illustration state
  const [isGeneratingMpi, setIsGeneratingMpi] = useState<boolean>(false);
  const [mpiError, setMpiError] = useState<string | null>(null);
  const [mpiStatus, setMpiStatus] = useState<string>(
    'Siap menyusun materi MPI + 3 adegan animasi 3D EduZone + audio Gemini Neural (Free Tier Resmi).',
  );
  const [isRefreshingVector, setIsRefreshingVector] = useState<boolean>(false);
  const [showAuditDetails, setShowAuditDetails] = useState<boolean>(false);

  // Audio playback state (Gemini Neural TTS Free Tier)
  const [ttsModel, setTtsModel] = useState<FreeTierTtsModel>(TTS_DEFAULT_MODEL);
  const [voiceName, setVoiceName] = useState<TTSVoiceName>('Kore');
  const [styleKey, setStyleKey] = useState<TTSStyleKey>('studio_narrator');
  const [expressionLevel, setExpressionLevel] = useState<TTSExpressionLevel>('natural');
  const [scopeMode, setScopeMode] = useState<TtsScopeMode>('full');
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [volume, setVolume] = useState<number>(1.0);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(0);
  const [audioState, setAudioState] = useState<'idle' | 'loading' | 'playing' | 'paused'>(
    'idle',
  );
  const [audioStatus, setAudioStatus] = useState<string>(
    'Klik Play untuk mendengar suara Guru Gemini Neural Free Tier.',
  );
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number>(-1);
  const [hasLocalCachedAudio, setHasLocalCachedAudio] = useState<boolean>(false);
  const [cachedAudioBytes, setCachedAudioBytes] = useState<number>(0);
  const [localCacheHits, setLocalCacheHits] = useState<number>(0);

  // Quota, Diagnostics & Audit snapshots from server
  const [ttsMonitor, setTtsMonitor] = useState<TtsUsageMonitorSnapshot | null>(null);
  const [mpiMonitor, setMpiMonitor] = useState<MpiMonitorSnapshot | null>(null);
  const [serverHasApiKey, setServerHasApiKey] = useState<boolean | null>(null);
  const [ttsDiagnostics, setTtsDiagnostics] = useState<TtsDiagnosticSnapshot | null>(null);
  const [browserDecodeNote, setBrowserDecodeNote] = useState<string | null>(null);
  const [auditReport, setAuditReport] = useState<FreeTierAuditReport>(() =>
    buildFreeTierAuditReport(),
  );
  const [savedLessons, setSavedLessons] = useState<SavedMpiEntry[]>(() =>
    listSavedMpiEntries(),
  );
  const [showSavedLibrary, setShowSavedLibrary] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const svgMarkupMapRef = useRef<Record<string, string>>({});
  const posterMapRef = useRef<Record<string, string>>({});
  const audioBlobUrlRef = useRef<string | null>(null);
  const cachedAudioBlobRef = useRef<Blob | null>(null);
  const cachedAudioKeyRef = useRef<string | null>(null);
  const speechRateRef = useRef<number>(speechRate);
  const volumeRef = useRef<number>(volume);
  const vectorVariantRef = useRef<Record<string, number>>({});
  speechRateRef.current = speechRate;
  volumeRef.current = volume;

  // Sync cached or offline template when form topic or selected textModel changes
  useEffect(() => {
    const map = readCachedLessonMap();
    const cached =
      map[lessonStorageKey] ||
      (textModel === 'gemini-4-hydrogen' ? map[currentCacheKey] : undefined);
    const nextLesson =
      cached ||
      createOfflineSampleMpiLesson({
        topic: props.topic || 'Siklus Air dan Kelestarian Lingkungan',
        subjectLabel,
        phaseLabel,
      });
    setLesson(nextLesson);
    setActiveConceptIdx(0);
    setSimValue(nextLesson.simulation.initialValue ?? 50);
    setSelectedAnswers({});
    setMpiError(null);
    setMpiStatus(
      cached
        ? `Materi MPI (${cached.generatedByModel}) & 3 adegan animasi 3D PixarArt dimuat dari cache lokal (0 panggilan API).`
        : `Menampilkan kerangka lokal siap pakai. Klik "Buat MPI Otomatis (Free Tier)" untuk mengisi materi dengan ${textModel}.`,
    );
  }, [lessonStorageKey, currentCacheKey, textModel, props.topic, subjectLabel, phaseLabel]);

  useEffect(() => {
    let active = true;
    fetch('/api/health', {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(props.authToken ? { Authorization: `Bearer ${props.authToken}` } : {}),
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            monitor?: TtsUsageMonitorSnapshot;
            mpiMonitor?: MpiMonitorSnapshot;
            freeTierAudit?: FreeTierAuditReport;
            hasApiKey?: boolean;
          } | null,
        ) => {
          if (!active || !data) return;
          if (data.monitor) setTtsMonitor(data.monitor);
          if (data.mpiMonitor) setMpiMonitor(data.mpiMonitor);
          if (data.freeTierAudit) setAuditReport(data.freeTierAudit);
          if (typeof data.hasApiKey === 'boolean') setServerHasApiKey(data.hasApiKey);
        },
      )
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [props.authToken]);

  const stopAllAudio = (reason?: string) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.ontimeupdate = null;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setCurrentTimeSec(0);
    setAudioState('idle');
    setActiveSentenceIdx(-1);
    if (reason) setAudioStatus(reason);
  };

  useEffect(() => {
    return () => {
      stopAllAudio();
      if (audioBlobUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(audioBlobUrlRef.current);
      }
      cachedAudioBlobRef.current = null;
    };
  }, []);

  const activeConceptForNarration = lesson.concepts[activeConceptIdx] || lesson.concepts[0];
  const fullNarrationSentences = useMemo(() => {
    const full = buildFullLessonNarration(lesson);
    return splitNarrationSentences(full);
  }, [lesson]);

  const activeNarrationText = useMemo(() => {
    if (scopeMode === 'segment' && activeConceptForNarration) {
      return `${activeConceptForNarration.heading}. ${activeConceptForNarration.narrationText}`.trim();
    }
    return buildFullLessonNarration(lesson);
  }, [scopeMode, activeConceptForNarration, lesson]);

  const narrationSentences = useMemo(
    () => splitNarrationSentences(activeNarrationText),
    [activeNarrationText],
  );

  const sentenceRanges = useMemo(
    () => computeSentenceTimeRanges(narrationSentences),
    [narrationSentences],
  );

  const firstConceptStartIdx = useMemo(() => {
    const titleAndApersepsi = splitNarrationSentences(
      `${lesson.title} ${lesson.apersepsi}`,
    );
    return titleAndApersepsi.length;
  }, [lesson.title, lesson.apersepsi]);

  // Hydrate persisted binary Blob TTS audio from IndexedDB when lesson or TTS options change (survives refresh)
  useEffect(() => {
    let active = true;
    const cacheKey = buildTtsCacheKey({
      text: activeNarrationText,
      model: ttsModel,
      language,
      voiceName,
      styleKey,
      expressionLevel,
      promptVersion: TTS_PROMPT_VERSION,
    });
    cachedAudioBlobRef.current = null;
    cachedAudioKeyRef.current = null;
    setHasLocalCachedAudio(false);
    setCachedAudioBytes(0);
    setCurrentTimeSec(0);
    setDurationSec(0);
    void getPersistentAudioClip(cacheKey).then((clip) => {
      if (!active) return;
      if (clip) {
        cachedAudioBlobRef.current = clip.audioBlob;
        cachedAudioKeyRef.current = cacheKey;
        setHasLocalCachedAudio(true);
        setCachedAudioBytes(clip.sizeBytes);
        const kb = Math.max(1, Math.round(clip.sizeBytes / 1024));
        setAudioStatus(
          `Audio Blob tersimpan (${kb} KB • ${ttsModel}) — siap diputar/putar ulang tanpa kuota API.`,
        );
      } else {
        setAudioStatus(
          'Klik Play untuk mendengar suara Guru Gemini Neural Free Tier.',
        );
      }
    });
    return () => {
      active = false;
    };
  }, [activeNarrationText, ttsModel, voiceName, styleKey, expressionLevel, language]);

  const handleGenerateMpi = async (forceRefresh = false) => {
    if (!props.topic.trim()) {
      setMpiError('Isi Topik Materi di formulir sebelah kiri terlebih dahulu.');
      return;
    }

    if (!forceRefresh) {
      const localMap = readCachedLessonMap();
      const existing =
        localMap[lessonStorageKey] ||
        (textModel === 'gemini-4-hydrogen' ? localMap[currentCacheKey] : undefined);
      if (existing && existing.generatedByModel !== 'local-offline-template') {
        setLesson(existing);
        setActiveConceptIdx(0);
        setSimValue(existing.simulation.initialValue ?? 50);
        setSelectedAnswers({});
        setMpiError(null);
        setLocalCacheHits((c) => c + 1);
        setMpiStatus(
          `Materi MPI (${existing.generatedByModel}) sudah tersimpan di cache lokal — 0 panggilan API baru.`,
        );
        return;
      }
    }

    setIsGeneratingMpi(true);
    setMpiError(null);
    setMpiStatus(
      `Menghubungi Gemini Free Tier (${textModel}) untuk menyusun materi + 3 adegan animasi 3D PixarArt...`,
    );

    try {
      const response = await fetch('/api/mpi', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(true),
        body: JSON.stringify({
          topic: props.topic,
          audience: props.audience || 'Siswa SD Kelas 1-6',
          phase: effectivePhase,
          subject: effectiveSubject,
          objective: props.objective,
          tone: props.tone,
          extra: props.extra,
          model: textModel,
          forceRefresh,
        }),
      });
      if (response.status === 401) {
        props.onUnauthorized?.();
      }
      const data = (await response.json()) as {
        lesson?: MpiLessonPackage;
        cached?: boolean;
        error?: string;
        monitor?: MpiMonitorSnapshot;
        audit?: FreeTierAuditReport;
      };
      if (data.monitor) setMpiMonitor(data.monitor);
      if (data.audit) setAuditReport(data.audit);

      if (!response.ok || !data.lesson) {
        throw new Error(
          data.error || `Gagal membuat MPI (HTTP ${response.status}).`,
        );
      }

      setLesson(data.lesson);
      setActiveConceptIdx(0);
      setSimValue(data.lesson.simulation.initialValue ?? 50);
      setSelectedAnswers({});
      writeCachedLesson(lessonStorageKey, data.lesson);
      if (textModel === 'gemini-4-hydrogen') {
        writeCachedLesson(currentCacheKey, data.lesson);
      }
      setSavedLessons(listSavedMpiEntries());
      stopAllAudio('Materi MPI diperbarui. Klik Putar Narasi MPI.');
      setMpiStatus(
        data.cached
          ? 'Materi MPI & 3 adegan animasi 3D PixarArt dimuat dari cache server (0 panggilan API baru).'
          : `Berhasil! Materi MPI, 3 adegan animasi 3D PixarArt, simulasi, dan kuis dibuat dengan ${textModel} (Free Tier).`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghubungi server MPI gratis.';
      setMpiError(msg);
      setMpiStatus('Pembuatan materi dihentikan aman tanpa biaya.');
    } finally {
      setIsGeneratingMpi(false);
    }
  };

  const handleRefreshConceptVector = async () => {
    const activeConcept = lesson.concepts[activeConceptIdx];
    if (!activeConcept) return;
    setIsRefreshingVector(true);
    setMpiError(null);
    const nextVariant = (vectorVariantRef.current[activeConcept.id] ?? 0) + 1;
    vectorVariantRef.current[activeConcept.id] = nextVariant;
    const vectorKey = `${textModel}::${lesson.subjectLabel.toLowerCase()}::${(
      activeConcept.sceneHint || activeConcept.heading
    ).toLowerCase()}`;

    const cachedVecMap = readCachedVectorMap();
    const cachedScene = cachedVecMap[vectorKey];
    if (
      cachedScene &&
      JSON.stringify(cachedScene) !== JSON.stringify(activeConcept.vectorScene)
    ) {
      const updatedLesson: MpiLessonPackage = {
        ...lesson,
        concepts: lesson.concepts.map((c, idx) =>
          idx === activeConceptIdx ? { ...c, vectorScene: cachedScene } : c,
        ),
      };
      setLesson(updatedLesson);
      writeCachedLesson(lessonStorageKey, updatedLesson);
      setLocalCacheHits((c) => c + 1);
      setMpiStatus(
        `Ilustrasi vektor "${activeConcept.heading}" dimuat dari cache lokal (0 panggilan API).`,
      );
      setIsRefreshingVector(false);
      return;
    }

    if (cachedScene) {
      const localScene = buildDeterministicVectorScene({
        title: activeConcept.heading,
        subtitle: activeConcept.visualFocus,
        topic: `${lesson.title} ${activeConcept.sceneHint}`,
        subject: lesson.subjectLabel,
        variantIndex: nextVariant,
      });
      const updatedLesson: MpiLessonPackage = {
        ...lesson,
        concepts: lesson.concepts.map((c, idx) =>
          idx === activeConceptIdx ? { ...c, vectorScene: localScene } : c,
        ),
      };
      setLesson(updatedLesson);
      writeCachedLesson(lessonStorageKey, updatedLesson);
      setMpiStatus(
        `Variasi ilustrasi lokal "${activeConcept.heading}" (varian #${nextVariant}) dibuat langsung oleh AI Vector Engine (0 kuota API).`,
      );
      setIsRefreshingVector(false);
      return;
    }

    try {
      const response = await fetch('/api/illustration', {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(true),
        body: JSON.stringify({
          concept: activeConcept.sceneHint || activeConcept.heading,
          subject: lesson.subjectLabel,
          audience: props.audience || 'Siswa SD Kelas 1-6',
          model: textModel,
          forceRefresh: false,
        }),
      });
      if (response.status === 401) {
        props.onUnauthorized?.();
      }
      const data = (await response.json()) as {
        vectorScene?: VectorSceneSpec;
        cached?: boolean;
        error?: string;
        monitor?: MpiMonitorSnapshot;
      };
      if (data.monitor) setMpiMonitor(data.monitor);
      if (!response.ok || !data.vectorScene) {
        throw new Error(data.error || 'Gemini API tidak tersedia.');
      }

      writeCachedVector(vectorKey, data.vectorScene);
      const updatedLesson: MpiLessonPackage = {
        ...lesson,
        concepts: lesson.concepts.map((c, idx) =>
          idx === activeConceptIdx ? { ...c, vectorScene: data.vectorScene! } : c,
        ),
      };
      setLesson(updatedLesson);
      writeCachedLesson(lessonStorageKey, updatedLesson);
      setMpiStatus(
        data.cached
          ? `Ilustrasi vektor "${activeConcept.heading}" dimuat dari cache server (0 kuota API).`
          : `Ilustrasi vektor "${activeConcept.heading}" diperbarui (${textModel} + AI Vector Engine) dan disimpan ke cache.`,
      );
    } catch (err) {
      // Hard Free Mode: Ilustrasi lokal tetap berjalan mandiri meskipun Gemini API tidak tersedia
      const localScene = buildDeterministicVectorScene({
        title: activeConcept.heading,
        subtitle: activeConcept.visualFocus,
        topic: `${lesson.title} ${activeConcept.sceneHint}`,
        subject: lesson.subjectLabel,
        variantIndex: nextVariant,
      });
      const updatedLesson: MpiLessonPackage = {
        ...lesson,
        concepts: lesson.concepts.map((c, idx) =>
          idx === activeConceptIdx ? { ...c, vectorScene: localScene } : c,
        ),
      };
      setLesson(updatedLesson);
      writeCachedLesson(lessonStorageKey, updatedLesson);
      const reason =
        err instanceof Error ? err.message : 'Gemini API tidak tersedia';
      setMpiStatus(
        `Ilustrasi lokal "${activeConcept.heading}" diperbarui langsung oleh AI Vector Engine (0 kuota API • Info: ${reason}).`,
      );
    } finally {
      setIsRefreshingVector(false);
    }
  };

  const handlePlayMpiAudio = async (startSentenceIdx?: number, forceRefresh = false) => {
    const targetText = activeNarrationText;
    if (!targetText) return;

    if (
      audioState === 'paused' &&
      startSentenceIdx === undefined &&
      !forceRefresh &&
      audioRef.current?.src
    ) {
      audioRef.current.playbackRate = speechRateRef.current;
      audioRef.current.volume = volumeRef.current;
      audioRef.current.preservesPitch = true;
      setAudioState('playing');
      setAudioStatus(`Melanjutkan narasi (${ttsModel})...`);
      await audioRef.current.play();
      return;
    }

    const effectiveStartIdx = Math.max(
      0,
      Math.min(startSentenceIdx ?? 0, Math.max(0, narrationSentences.length - 1)),
    );

    const cacheKey = buildTtsCacheKey({
      text: targetText,
      model: ttsModel,
      language,
      voiceName,
      styleKey,
      expressionLevel,
      promptVersion: TTS_PROMPT_VERSION,
    });

    // Fast path: reuse already-loaded audio element for same cache key
    if (
      !forceRefresh &&
      cachedAudioKeyRef.current === cacheKey &&
      audioRef.current?.src &&
      audioBlobUrlRef.current
    ) {
      const audio = audioRef.current;
      audio.playbackRate = speechRateRef.current;
      audio.volume = volumeRef.current;
      audio.preservesPitch = true;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      const targetTime =
        dur > 0 && sentenceRanges[effectiveStartIdx]
          ? sentenceRanges[effectiveStartIdx].startRatio * dur
          : 0;
      audio.currentTime = targetTime;
      setCurrentTimeSec(targetTime);
      setActiveSentenceIdx(effectiveStartIdx);
      setAudioError(null);
      setAudioState('playing');
      setAudioStatus(`Memutar ulang dari cache lokal (${ttsModel}) — 0 panggilan API.`);
      await audio.play();
      return;
    }

    stopAllAudio();
    setAudioError(null);
    setAudioState('loading');
    setActiveSentenceIdx(effectiveStartIdx);
    setAudioStatus(`Memeriksa cache audio Blob untuk ${ttsModel}...`);

    try {
      let audioBlob: Blob | null =
        !forceRefresh && cachedAudioKeyRef.current === cacheKey
          ? cachedAudioBlobRef.current
          : null;
      let usedCache = Boolean(audioBlob);

      if (!audioBlob && !forceRefresh) {
        const localCached = await getPersistentAudioClip(cacheKey);
        if (localCached) {
          const blobCheck = await inspectAudioBlobForBrowser(localCached.audioBlob);
          if (blobCheck.valid) {
            audioBlob = localCached.audioBlob;
            usedCache = true;
            setTtsDiagnostics({
              backendOk: true,
              hasValidApiKey: serverHasApiKey ?? true,
              activeModel: localCached.metadata?.model || ttsModel,
              quotaState: ttsMonitor?.googleQuotaState ?? 'unknown',
              httpStatus: 200,
              errorCode: null,
              requestDurationMs: 0,
              conversionStatus: 'native_wav',
              sourceMimeType: localCached.mimeType,
              outputMimeType: localCached.mimeType,
              sampleRate: blobCheck.sampleRate ?? 24000,
              channels: blobCheck.channels ?? 1,
              bitsPerSample: 16,
              durationSec: blobCheck.durationSec ?? null,
              byteLength: blobCheck.byteLength,
              playbackStatus: 'ready',
              source: 'browser_cache',
              timestamp: Date.now(),
            });
            setBrowserDecodeNote('Cache IndexedDB terverifikasi header RIFF/WAVE valid.');
          } else {
            await deletePersistentAudioClip(cacheKey);
          }
        }
      }

      if (usedCache) {
        setLocalCacheHits((c) => c + 1);
      } else {
        const textChunks = splitTextIntoTtsChunks(targetText, 1800);
        const chunksToFetch =
          textChunks.length > 0 ? textChunks : [targetText.slice(0, 1800)];

        const controller = new AbortController();
        abortControllerRef.current = controller;

        const wavParts: Uint8Array[] = [];
        let lastUsedModel: string = ttsModel;
        let allPartsCached = true;
        let lastHeaderDiag: TtsDiagnosticSnapshot | undefined;
        let finalMimeType = 'audio/wav';

        for (let i = 0; i < chunksToFetch.length; i++) {
          setAudioStatus(
            chunksToFetch.length > 1
              ? `Menghubungi Gemini Neural TTS Free Tier (${ttsModel}) — bagian ${i + 1}/${chunksToFetch.length}...`
              : `Menghubungi Gemini Neural TTS Free Tier (${ttsModel})...`,
          );

          const response = await fetch('/api/tts', {
            method: 'POST',
            credentials: 'include',
            headers: buildApiHeaders(true),
            signal: controller.signal,
            body: JSON.stringify({
              text: chunksToFetch[i],
              voiceName,
              styleKey,
              expressionLevel,
              language,
              model: ttsModel,
              isPublicContent: true,
              forceRefresh,
              responseFormat: 'binary',
            }),
          });
          if (response.status === 401) {
            props.onUnauthorized?.();
          }

          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          const rawMonitorHeader = response.headers.get('x-eduzone-monitor');
          const rawDiagHeader = response.headers.get('x-eduzone-tts-diag');
          let headerDiag: TtsDiagnosticSnapshot | undefined;
          if (rawMonitorHeader) {
            try {
              setTtsMonitor(JSON.parse(rawMonitorHeader) as TtsUsageMonitorSnapshot);
            } catch {
              // Ignore malformed header
            }
          }
          if (rawDiagHeader) {
            try {
              headerDiag = JSON.parse(rawDiagHeader) as TtsDiagnosticSnapshot;
              lastHeaderDiag = headerDiag;
              setTtsDiagnostics(headerDiag);
            } catch {
              // Ignore malformed header
            }
          }

          if (response.ok && contentType.startsWith('audio/')) {
            const fetchedBlob = await response.blob();
            const blobCheck = await inspectAudioBlobForBrowser(fetchedBlob);
            if (!blobCheck.valid) {
              setBrowserDecodeNote(blobCheck.reason || 'Format WAV tidak valid.');
              if (headerDiag) {
                setTtsDiagnostics({
                  ...headerDiag,
                  playbackStatus: 'decode_error',
                  errorCode: 'INVALID_AUDIO_STREAM',
                });
              }
              throw new Error(
                blobCheck.reason || 'Server mengembalikan file audio yang tidak valid.',
              );
            }
            lastUsedModel = response.headers.get('x-eduzone-model') || ttsModel;
            const wasServerCached =
              response.headers.get('x-eduzone-cached') === 'true';
            const wasDeduped =
              response.headers.get('x-eduzone-deduplicated') === 'true';
            if (!wasServerCached && !wasDeduped) {
              allPartsCached = false;
            }
            finalMimeType = fetchedBlob.type || contentType;
            wavParts.push(new Uint8Array(await fetchedBlob.arrayBuffer()));
          } else {
            const rawText = await response.text();
            const parsed = parseTtsApiResponse(response.status, response.ok, rawText);
            if (parsed.monitor) setTtsMonitor(parsed.monitor);
            if (parsed.diagnostics) {
              lastHeaderDiag = parsed.diagnostics;
              setTtsDiagnostics(parsed.diagnostics);
            } else {
              setTtsDiagnostics({
                backendOk: response.status > 0 && response.status !== 404,
                hasValidApiKey:
                  response.status === 401 ||
                  response.status === 403 ||
                  parsed.errorCode === 'MISSING_API_KEY' ||
                  parsed.errorCode === 'API_KEY_INVALID'
                    ? false
                    : serverHasApiKey ?? false,
                activeModel: ttsModel,
                quotaState:
                  response.status === 429
                    ? 'exhausted'
                    : parsed.monitor?.googleQuotaState ?? 'unknown',
                httpStatus: response.status,
                errorCode: parsed.errorCode || `HTTP_${response.status}`,
                requestDurationMs: 0,
                conversionStatus: 'error',
                sourceMimeType: null,
                outputMimeType: null,
                sampleRate: null,
                channels: null,
                bitsPerSample: null,
                durationSec: null,
                byteLength: null,
                playbackStatus: 'api_error',
                source: 'error',
                timestamp: Date.now(),
              });
            }

            if (!parsed.ok || !parsed.audioBase64) {
              throw new Error(
                parsed.error || 'Gagal memuat audio Gemini Neural TTS Free Tier.',
              );
            }

            lastUsedModel = parsed.model || ttsModel;
            if (!parsed.cached && !parsed.deduplicated) {
              allPartsCached = false;
            }
            finalMimeType = parsed.mimeType || 'audio/wav';
            const binStr = atob(parsed.audioBase64);
            const bytes = new Uint8Array(binStr.length);
            for (let b = 0; b < binStr.length; b++) {
              bytes[b] = binStr.charCodeAt(b);
            }
            wavParts.push(bytes);
          }
        }

        const stitchedWav =
          wavParts.length === 1 ? wavParts[0] : concatenateWavBytes(wavParts);
        const combinedBlob = new Blob([new Uint8Array(stitchedWav)], {
          type: finalMimeType,
        });
        const blobCheck = await inspectAudioBlobForBrowser(combinedBlob);
        if (!blobCheck.valid) {
          setBrowserDecodeNote(blobCheck.reason || 'Format WAV tidak valid.');
          throw new Error(
            blobCheck.reason || 'Audio gabungan tidak memiliki header WAV valid.',
          );
        }

        usedCache = allPartsCached;
        await savePersistentAudioClip(cacheKey, combinedBlob, finalMimeType, {
          text: targetText,
          voiceName,
          styleKey,
          language,
          model: lastUsedModel,
          isPublicContent: true,
        });
        audioBlob = combinedBlob;

        setTtsDiagnostics(
          lastHeaderDiag
            ? {
                ...lastHeaderDiag,
                sampleRate: lastHeaderDiag.sampleRate ?? blobCheck.sampleRate ?? 24000,
                channels: lastHeaderDiag.channels ?? blobCheck.channels ?? 1,
                durationSec: blobCheck.durationSec ?? lastHeaderDiag.durationSec ?? null,
                byteLength: blobCheck.byteLength,
                playbackStatus: 'ready',
              }
            : {
                backendOk: true,
                hasValidApiKey: serverHasApiKey ?? true,
                activeModel: lastUsedModel,
                quotaState: ttsMonitor?.googleQuotaState ?? 'available',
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
                source: usedCache ? 'server_cache' : 'gemini_api',
                timestamp: Date.now(),
              },
        );
        setBrowserDecodeNote(
          `Header WAV valid (${blobCheck.sampleRate || 24000} Hz, ${blobCheck.channels || 1} kanal${
            wavParts.length > 1 ? `, gabungan ${wavParts.length} segmen utuh` : ''
          }).`,
        );
      }

      if (!audioBlob) {
        throw new Error('Data audio Blob tidak tersedia.');
      }

      cachedAudioBlobRef.current = audioBlob;
      cachedAudioKeyRef.current = cacheKey;
      setHasLocalCachedAudio(true);
      setCachedAudioBytes(audioBlob.size);

      if (audioBlobUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(audioBlobUrlRef.current);
      }
      const blobUrl = URL.createObjectURL(audioBlob);
      audioBlobUrlRef.current = blobUrl;

      if (!audioRef.current) audioRef.current = new Audio();
      const audio = audioRef.current;
      audio.src = blobUrl;
      audio.playbackRate = speechRateRef.current;
      audio.volume = volumeRef.current;
      audio.preservesPitch = true;

      const seekStart = () => {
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
        if (
          effectiveStartIdx > 0 &&
          sentenceRanges[effectiveStartIdx] &&
          dur !== null
        ) {
          const targetT = sentenceRanges[effectiveStartIdx].startRatio * dur;
          audio.currentTime = targetT;
          setCurrentTimeSec(targetT);
        }
      };

      audio.onloadedmetadata = seekStart;
      audio.ontimeupdate = () => {
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
        setDurationSec(audio.duration);
        setCurrentTimeSec(audio.currentTime);
        const idx = findActiveSentenceIndex(
          sentenceRanges,
          audio.currentTime / audio.duration,
        );
        if (idx >= 0) setActiveSentenceIdx(idx);
      };
      audio.onended = () => {
        stopAllAudio('Selesai membacakan materi MPI.');
      };
      audio.onerror = () => {
        setTtsDiagnostics((prev) =>
          prev
            ? { ...prev, playbackStatus: 'decode_error', errorCode: 'AUDIO_ELEMENT_DECODE_ERROR' }
            : prev,
        );
        setBrowserDecodeNote('HTMLAudioElement gagal mendekode file WAV.');
        setAudioError('Browser gagal memutar file audio WAV.');
        stopAllAudio('Gagal memutar audio.');
      };

      setAudioState('playing');
      setTtsDiagnostics((prev) =>
        prev ? { ...prev, playbackStatus: 'playing' } : prev,
      );
      const kb = Math.max(1, Math.round(audioBlob.size / 1024));
      setAudioStatus(
        usedCache
          ? `Menggunakan Cache Blob IndexedDB/Server (${kb} KB • ${ttsModel}) — 0 panggilan API baru.`
          : `Memutar suara Gemini Neural TTS Free Tier (${kb} KB Blob • ${ttsModel}).`,
      );
      await audio.play();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Kuota Gemini Neural TTS habis atau layanan sedang tidak tersedia.';
      setAudioError(msg);
      stopAllAudio('Pemutaran audio dihentikan aman.');
    }
  };

  const handlePauseMpiAudio = () => {
    if (audioState !== 'playing' || !audioRef.current) return;
    audioRef.current.pause();
    setAudioState('paused');
    setAudioStatus('Narasi MPI dijeda.');
  };

  const handleResumeMpiAudio = async () => {
    if (audioState !== 'paused') {
      await handlePlayMpiAudio();
      return;
    }
    if (!audioRef.current?.src) {
      await handlePlayMpiAudio();
      return;
    }
    audioRef.current.playbackRate = speechRateRef.current;
    audioRef.current.volume = volumeRef.current;
    audioRef.current.preservesPitch = true;
    setAudioState('playing');
    setAudioStatus(`Melanjutkan narasi (${ttsModel})...`);
    await audioRef.current.play();
  };

  const handleReplayMpiAudio = async () => {
    await handlePlayMpiAudio(0);
  };

  const handleSeekMpiAudio = (targetSeconds: number) => {
    if (!audioRef.current || !Number.isFinite(audioRef.current.duration) || audioRef.current.duration <= 0) {
      return;
    }
    const clamped = Math.max(0, Math.min(targetSeconds, audioRef.current.duration));
    audioRef.current.currentTime = clamped;
    setCurrentTimeSec(clamped);
    const idx = findActiveSentenceIndex(
      sentenceRanges,
      clamped / audioRef.current.duration,
    );
    if (idx >= 0) setActiveSentenceIdx(idx);
  };

  const handlePrevMpiSentence = () => {
    const prevIdx = Math.max(0, (activeSentenceIdx > 0 ? activeSentenceIdx : 1) - 1);
    void handlePlayMpiAudio(prevIdx);
  };

  const handleNextMpiSentence = () => {
    const base = activeSentenceIdx >= 0 ? activeSentenceIdx : 0;
    const nextIdx = Math.min(Math.max(0, narrationSentences.length - 1), base + 1);
    void handlePlayMpiAudio(nextIdx);
  };

  const handleVolumeMpiChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    volumeRef.current = clamped;
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  };

  const handleRateMpiChange = (nextRate: number) => {
    setSpeechRate(nextRate);
    speechRateRef.current = nextRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
      audioRef.current.preservesPitch = true;
    }
  };

  const [isExportingHtml, setIsExportingHtml] = useState<boolean>(false);

  const handleExportHtml = async () => {
    setIsExportingHtml(true);
    let embeddedDataUrl: string | null = null;
    try {
      let blobToEmbed = cachedAudioBlobRef.current;

      if (!blobToEmbed && activeNarrationText) {
        const exportCacheKey = buildTtsCacheKey({
          text: activeNarrationText,
          model: ttsModel,
          language,
          voiceName,
          styleKey,
          expressionLevel,
          promptVersion: TTS_PROMPT_VERSION,
        });
        const cachedClip = await getPersistentAudioClip(exportCacheKey).catch(() => null);
        if (cachedClip?.audioBlob) {
          blobToEmbed = cachedClip.audioBlob;
          cachedAudioBlobRef.current = cachedClip.audioBlob;
          cachedAudioKeyRef.current = exportCacheKey;
          setHasLocalCachedAudio(true);
          setCachedAudioBytes(cachedClip.sizeBytes);
        } else {
          setMpiStatus(`Menyiapkan narasi Studio AI (${ttsModel}) untuk disematkan ke file HTML...`);
          const exportChunks = splitTextIntoTtsChunks(activeNarrationText, 1800);
          const chunksToFetch = exportChunks.length > 0 ? exportChunks : [activeNarrationText.slice(0, 1800)];
          const exportWavParts: Uint8Array[] = [];
          let exportMime = 'audio/wav';
          for (const chunkText of chunksToFetch) {
            const ttsRes = await fetch('/api/tts', {
              method: 'POST',
              credentials: 'include',
              headers: buildApiHeaders(true),
              body: JSON.stringify({
                text: chunkText,
                voiceName,
                styleKey,
                expressionLevel,
                language,
                model: ttsModel,
                isPublicContent: true,
                forceRefresh: false,
                responseFormat: 'binary',
              }),
            });
            if (!ttsRes.ok || !(ttsRes.headers.get('content-type') || '').toLowerCase().startsWith('audio/')) {
              exportWavParts.length = 0;
              break;
            }
            const partBlob = await ttsRes.blob();
            const partCheck = await inspectAudioBlobForBrowser(partBlob);
            if (!partCheck.valid) {
              exportWavParts.length = 0;
              break;
            }
            exportMime = partBlob.type || 'audio/wav';
            exportWavParts.push(new Uint8Array(await partBlob.arrayBuffer()));
          }
          if (exportWavParts.length > 0) {
            const mergedWav =
              exportWavParts.length === 1
                ? exportWavParts[0]
                : concatenateWavBytes(exportWavParts);
            const fetchedBlob = new Blob([new Uint8Array(mergedWav)], { type: exportMime });
            const check = await inspectAudioBlobForBrowser(fetchedBlob);
            if (check.valid) {
              blobToEmbed = fetchedBlob;
              cachedAudioBlobRef.current = fetchedBlob;
              cachedAudioKeyRef.current = exportCacheKey;
              setHasLocalCachedAudio(true);
              setCachedAudioBytes(fetchedBlob.size);
              await savePersistentAudioClip(
                exportCacheKey,
                fetchedBlob,
                exportMime,
                {
                  text: activeNarrationText,
                  voiceName,
                  styleKey,
                  language,
                  model: ttsModel,
                  isPublicContent: true,
                },
              ).catch(() => {});
            }
          }
        }
      }

      if (blobToEmbed) {
        embeddedDataUrl = await blobToDataUrl(blobToEmbed).catch(() => null);
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const html = buildMpiStandaloneHtml(
        lesson,
        svgMarkupMapRef.current,
        embeddedDataUrl,
        posterMapRef.current,
        origin,
      );
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${lesson.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'eduzone-mpi'}.html`;
      a.click();
      URL.revokeObjectURL(url);
      setMpiStatus(
        embeddedDataUrl
          ? 'File HTML MPI berhasil diunduh lengkap dengan audio Studio AI Gemini Neural & poster 3D PixarArt!'
          : 'File HTML MPI diunduh (Mode Online Bridge Studio AI aktif saat terhubung internet).',
      );
    } finally {
      setIsExportingHtml(false);
    }
  };

  const activeConcept = lesson.concepts[activeConceptIdx] || lesson.concepts[0];
  const activeScene3dSpec = useMemo(() => {
    if (!activeConcept) return null;
    return buildScene3dSpecFromConcept({
      title: activeConcept.heading,
      subtitle: activeConcept.visualFocus,
      sceneHint: activeConcept.sceneHint,
      topic: lesson.title || props.topic || 'Pembelajaran Interaktif',
      subject: lesson.subjectLabel,
      conceptIndex: activeConceptIdx,
      vectorScene: activeConcept.vectorScene,
    });
  }, [activeConcept, activeConceptIdx, lesson.title, lesson.subjectLabel, props.topic]);

  const currentOutcome = useMemo(() => {
    let matched = lesson.simulation.outcomes[0];
    for (const o of lesson.simulation.outcomes) {
      if (simValue >= o.threshold) matched = o;
    }
    return matched;
  }, [lesson.simulation.outcomes, simValue]);

  const quizScore = useMemo(() => {
    let correct = 0;
    for (const q of lesson.quiz) {
      if (selectedAnswers[q.id] === q.correctIndex) correct++;
    }
    return correct;
  }, [lesson.quiz, selectedAnswers]);

  return (
    <div className="glass-panel rounded-2xl shadow-xl p-5 md:p-6 flex flex-col gap-5 border-t-4 border-t-purple-600">
      {/* Top Studio Control Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 pb-4">
        <div>
          <h2 className="text-lg md:text-xl font-bold text-gray-900 flex items-center gap-2">
            <i className="fa-solid fa-wand-magic-sparkles text-purple-600" aria-hidden="true"></i>
            MPI Canvas Langsung (Free Tier Resmi)
          </h2>
          <p className="text-xs text-gray-600 mt-1">
            Materi teks (<code className="font-semibold">{textModel}</code>), audio biner IndexedDB (<code className="font-semibold">{ttsModel}</code>), &amp; <strong>EduZone 3D Animated Engine</strong> (Three.js PBR) — tanpa API berbayar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih Model Teks Free Tier"
            value={textModel}
            onChange={(e) => setTextModel(e.target.value as FreeTierTextModel)}
            className="px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-semibold outline-none"
          >
            {FREE_TIER_TEXT_MODELS.map((m) => (
              <option key={m} value={m}>
                {m === 'gemini-4-hydrogen'
                  ? 'gemini-4-hydrogen (Utama)'
                  : 'gemini-3.5-flash-lite (Alternatif Ringan)'}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => handleGenerateMpi(false)}
            disabled={isGeneratingMpi}
            className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm cursor-pointer flex items-center gap-1.5 transition-colors"
          >
            {isGeneratingMpi ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
                Menyusun MPI...
              </>
            ) : (
              <>
                <i className="fa-solid fa-sparkles" aria-hidden="true"></i>
                Buat MPI Otomatis (Free Tier)
              </>
            )}
          </button>

          {lesson.generatedByModel !== 'local-offline-template' && (
            <button
              type="button"
              onClick={() => handleGenerateMpi(true)}
              disabled={isGeneratingMpi}
              title="Susun ulang materi baru dari Gemini Free Tier (menggunakan 1 kuota pengaman harian)"
              className="px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-800 border border-indigo-200 text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors"
            >
              <i className="fa-solid fa-rotate" aria-hidden="true"></i>
              Buat Ulang
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleExportHtml()}
            disabled={isExportingHtml}
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors"
          >
            <i className={`fa-solid ${isExportingHtml ? 'fa-spinner fa-spin' : 'fa-file-arrow-down'}`} aria-hidden="true"></i>
            {isExportingHtml ? 'Menyiapkan HTML...' : 'Unduh MPI HTML'}
          </button>
        </div>
      </div>

      {/* Cost Security & Free Tier Audit Strip */}
      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
            <span className="flex items-center gap-1.5">
              <i className="fa-solid fa-shield-halved text-emerald-700" aria-hidden="true"></i>
              HARD FREE MODE Terkunci (Tanpa Paid Fallback)
            </span>
            <span
              className="text-emerald-900 font-normal"
              title={auditReport.quotaEstimate.quotaIndicatorMeaning}
            >
              Pengaman App (Materi/Adegan):{' '}
              <strong>
                {mpiMonitor
                  ? `${mpiMonitor.remainingDailyRequests ?? mpiMonitor.dailyRequestLimit ?? 15}/${mpiMonitor.dailyRequestLimit ?? 15}`
                  : '15/15'}
              </strong>{' '}
              tersisa
            </span>
            <span
              className="text-emerald-900 font-normal"
              title={auditReport.quotaEstimate.quotaIndicatorMeaning}
            >
              Pengaman App (TTS):{' '}
              <strong>
                {ttsMonitor
                  ? `${ttsMonitor.remainingDailyRequests ?? ttsMonitor.dailyRequestLimit ?? 100}/${ttsMonitor.dailyRequestLimit ?? 100}`
                  : '100/100'}
              </strong>{' '}
              tersisa
            </span>
            <span className="text-sky-800 font-normal">
              Cache Hit:{' '}
              <strong>
                {localCacheHits +
                  (mpiMonitor?.serverCacheHits || 0) +
                  (ttsMonitor?.serverCacheHits || 0)}
                x
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowAuditDetails((v) => !v)}
            className="text-emerald-800 underline font-semibold cursor-pointer"
          >
            {showAuditDetails ? 'Tutup Audit & Info Kuota' : 'Lihat Audit Model & Arti Kuota'}
          </button>
        </div>

        {(mpiMonitor?.googleQuotaState === 'exhausted' ||
          ttsMonitor?.googleQuotaState === 'exhausted') && (
          <div className="p-2 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-[11px]">
            <strong>Notifikasi Batas Kuota Google:</strong>{' '}
            {mpiMonitor?.googleQuotaState === 'exhausted'
              ? 'Kuota teks Gemini API pada proyek Anda sedang habis sementara (429).'
              : ''}{' '}
            {ttsMonitor?.googleQuotaState === 'exhausted'
              ? 'Kuota Gemini Neural TTS sedang habis sementara (429).'
              : ''}{' '}
            Materi tersimpan, audio IndexedDB, dan EduZone 3D Animated Engine tetap dapat berjalan tanpa biaya.
          </div>
        )}

        {showAuditDetails && (
          <div className="pt-2 border-t border-emerald-200 space-y-2 text-[11px]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {auditReport.models.map((item) => (
                <div
                  key={item.model}
                  className="p-2 rounded-lg bg-white border border-emerald-200"
                >
                  <div className="font-bold text-slate-900">{item.capability}</div>
                  <div className="text-indigo-700 font-mono">{item.model}</div>
                  <div className="text-slate-600 mt-0.5">{item.notes}</div>
                </div>
              ))}
            </div>
            <p className="text-slate-800 bg-white p-2 rounded-lg border border-emerald-200">
              <strong>Arti Indikator ({mpiMonitor ? `${mpiMonitor.remainingDailyRequests}/${mpiMonitor.dailyRequestLimit}` : '15/15'} &amp; {ttsMonitor ? `${ttsMonitor.remainingDailyRequests}/${ttsMonitor.dailyRequestLimit}` : '100/100'}):</strong>{' '}
              {auditReport.quotaEstimate.quotaIndicatorMeaning}{' '}
              {auditReport.quotaEstimate.officialGoogleLimitsNote}
            </p>
            <p className="text-slate-700">
              <strong>Estimasi Efisiensi:</strong> {auditReport.quotaEstimate.typicalFullMpiCalls}{' '}
              {auditReport.quotaEstimate.cacheSavingsNote}
            </p>
            <p className="text-red-800">
              <strong>Model Berbayar Diblokir Otomatis:</strong>{' '}
              {auditReport.blockedModels.slice(0, 5).join(', ')}
            </p>
          </div>
        )}
      </div>

      {/* Offline Saved MPI Library (0 Kuota API) */}
      {savedLessons.length > 0 && (
        <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-indigo-950 flex items-center gap-1.5">
              <i className="fa-solid fa-box-archive text-indigo-600" aria-hidden="true"></i>
              Arsip MPI Tersimpan di Perangkat ({savedLessons.length}) &mdash; Buka Lagi 0 Kuota API
            </span>
            <button
              type="button"
              onClick={() => setShowSavedLibrary((v) => !v)}
              className="text-indigo-700 underline font-semibold cursor-pointer"
            >
              {showSavedLibrary ? 'Tutup Arsip' : 'Pilih MPI Tersimpan'}
            </button>
          </div>
          {showSavedLibrary && (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pt-1">
              {savedLessons.map((entry) => (
                <div
                  key={entry.storageKey}
                  className="p-2 rounded-lg bg-white border border-indigo-100 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-slate-900 truncate">
                      {entry.lesson.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {entry.lesson.subjectLabel} &bull; {entry.lesson.generatedByModel}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setLesson(entry.lesson);
                        setActiveConceptIdx(0);
                        setSimValue(entry.lesson.simulation.initialValue ?? 50);
                        setSelectedAnswers({});
                        setMpiError(null);
                        stopAllAudio('Siap memutar ulang audio Blob tersimpan jika tersedia.');
                        setMpiStatus(
                          `MPI tersimpan "${entry.lesson.title}" dibuka langsung dari perangkat (0 panggilan API).`,
                        );
                      }}
                      className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                    >
                      Buka Tanpa API
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        removeSavedMpiEntry(entry.storageKey);
                        setSavedLessons(listSavedMpiEntries());
                      }}
                      className="px-2 py-1 rounded-md bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MPI Generation Error & Retry */}
      {mpiError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex flex-wrap items-center justify-between gap-2"
        >
          <span>{mpiError}</span>
          <button
            type="button"
            onClick={() => handleGenerateMpi(false)}
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      <p className="text-xs text-slate-600 italic">{mpiStatus}</p>

      {/* Integrated Gemini Neural TTS Professional Player */}
      <div className="space-y-3">
        <TtsAudioPlayer
          playbackState={audioState}
          statusMessage={audioStatus}
          errorMessage={audioError}
          currentTimeSec={currentTimeSec}
          durationSec={durationSec}
          volume={volume}
          speechRate={speechRate}
          ttsModel={ttsModel}
          voiceName={voiceName}
          styleKey={styleKey}
          expressionLevel={expressionLevel}
          scopeMode={scopeMode}
          onScopeModeChange={(nextScope) => {
            stopAllAudio();
            setScopeMode(nextScope);
          }}
          sentenceCount={narrationSentences.length}
          activeSentenceIndex={activeSentenceIdx}
          cachedBlobBytes={cachedAudioBytes}
          hasLocalCachedAudio={hasLocalCachedAudio}
          onPlay={() => void handlePlayMpiAudio(0)}
          onPause={handlePauseMpiAudio}
          onResume={() => void handleResumeMpiAudio()}
          onStop={() => stopAllAudio('Audio dihentikan.')}
          onReplay={() => void handleReplayMpiAudio()}
          onPrevSentence={handlePrevMpiSentence}
          onNextSentence={handleNextMpiSentence}
          onSeek={handleSeekMpiAudio}
          onVolumeChange={handleVolumeMpiChange}
          onRateChange={handleRateMpiChange}
          onModelChange={(m) => {
            stopAllAudio();
            setTtsModel(m);
          }}
          onVoiceChange={(v) => {
            stopAllAudio();
            setVoiceName(v);
          }}
          onStyleChange={(s) => {
            stopAllAudio();
            setStyleKey(s);
          }}
          onExpressionChange={(ex) => {
            stopAllAudio();
            setExpressionLevel(ex);
          }}
          onRefreshCache={() => void handlePlayMpiAudio(0, true)}
          onRetry={() => void handlePlayMpiAudio(0)}
        />

        <TtsDiagnosticsPanel
          diagnostics={ttsDiagnostics}
          serverHasApiKey={serverHasApiKey}
          activeModel={ttsModel}
          monitor={ttsMonitor}
          browserDecodeNote={browserDecodeNote}
        />
      </div>

      {/* Interactive MPI Canvas Lesson Body */}
      <article className="space-y-5">
        {/* Lesson Title & Apersepsi */}
        <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
              {lesson.subjectLabel} • {lesson.phaseLabel}
            </span>
            <span className="text-[11px] text-slate-500 font-mono">
              Sumber: {lesson.generatedByModel}
            </span>
          </div>
          <h3
            onClick={() => {
              if (scopeMode === 'full') void handlePlayMpiAudio(0);
            }}
            className={`text-lg font-extrabold text-indigo-950 p-1.5 rounded-lg cursor-pointer transition-colors ${
              scopeMode === 'full' && activeSentenceIdx === 0 ? 'bg-amber-200 ring-2 ring-amber-400' : ''
            }`}
          >
            {lesson.title}
          </h3>
          <p
            onClick={() => {
              if (scopeMode === 'full') void handlePlayMpiAudio(1);
            }}
            className={`text-sm text-slate-700 leading-relaxed p-1.5 rounded-lg cursor-pointer transition-colors ${
              scopeMode === 'full' && activeSentenceIdx === 1 ? 'bg-amber-200 ring-2 ring-amber-400' : ''
            }`}
          >
            {lesson.apersepsi}
          </p>
        </div>

        {/* Concept Tabs + EduZone 3D Animated Illustration Engine (Default) / SVG Diagram Toggle */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {lesson.concepts.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConceptIdx(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                    activeConceptIdx === idx
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Konsep {idx + 1}: {c.keyTerm}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-300 text-xs">
                <button
                  type="button"
                  data-testid="visual-mode-3d"
                  onClick={() => setVisualMode('3d')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    visualMode === '3d'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Animasi 3D (Default)
                </button>
                <button
                  type="button"
                  data-testid="visual-mode-svg"
                  onClick={() => setVisualMode('svg')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    visualMode === 'svg'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Diagram SVG
                </button>
              </div>

              {visualMode === 'svg' && (
                <button
                  type="button"
                  onClick={handleRefreshConceptVector}
                  disabled={isRefreshingVector}
                  className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
                >
                  <i
                    className={`fa-solid ${isRefreshingVector ? 'fa-spinner fa-spin' : 'fa-paintbrush'}`}
                    aria-hidden="true"
                  ></i>
                  {isRefreshingVector ? 'Memperbarui...' : 'Perbarui Ilustrasi Vektor'}
                </button>
              )}
            </div>
          </div>

          {webglFallbackNotice && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              {webglFallbackNotice}
            </div>
          )}

          {activeConcept && (
            <div className="space-y-3">
              {visualMode === '3d' && activeScene3dSpec ? (
                <Suspense
                  fallback={
                    <div className="h-[320px] rounded-xl border border-slate-200 bg-sky-50 flex flex-col items-center justify-center gap-2 text-xs text-slate-600">
                      <i className="fa-solid fa-cubes fa-spin text-indigo-600 text-lg" aria-hidden="true"></i>
                      <span>Memuat Adegan Animasi 3D EduZone...</span>
                    </div>
                  }
                >
                  <LazyScene3DRenderer
                    spec={activeScene3dSpec}
                    conceptId={activeConcept.id}
                    isSpeaking={audioState === 'playing'}
                    onPosterReady={(cid, dataUrl) => {
                      posterMapRef.current[cid] = dataUrl;
                    }}
                    onWebglUnavailable={() => {
                      setWebglFallbackNotice(
                        'WebGL tidak tersedia di perangkat ini — otomatis beralih ke mode Diagram Vektor SVG.',
                      );
                      setVisualMode('svg');
                    }}
                  />
                </Suspense>
              ) : (
                <VectorIllustrationRenderer
                  scene={activeConcept.vectorScene}
                  onSvgMarkupReady={(markup) => {
                    svgMarkupMapRef.current[activeConcept.id] = markup;
                  }}
                />
              )}

              <div
                onClick={() =>
                  handlePlayMpiAudio(
                    scopeMode === 'segment' ? 0 : firstConceptStartIdx + activeConceptIdx * 2,
                  )
                }
                className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                  (scopeMode === 'segment' && activeSentenceIdx >= 0) ||
                  (scopeMode === 'full' &&
                    activeSentenceIdx >= firstConceptStartIdx + activeConceptIdx * 2 &&
                    activeSentenceIdx <= firstConceptStartIdx + activeConceptIdx * 2 + 1)
                    ? 'bg-amber-100 border-amber-400'
                    : 'bg-white border-slate-200'
                }`}
              >
                <h4 className="font-bold text-slate-900 text-sm mb-1">
                  {activeConcept.heading}
                </h4>
                <p className="text-xs md:text-sm text-slate-700 leading-relaxed">
                  {activeConcept.narrationText}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Pilar 2: Interactive Simulation */}
        <section className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-sky-950 text-sm flex items-center gap-2">
              <i className="fa-solid fa-sliders text-sky-600" aria-hidden="true"></i>
              {lesson.simulation.title}
            </h4>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-sky-100 text-sky-900">
              {simValue} {lesson.simulation.unit}
            </span>
          </div>
          <p className="text-xs text-slate-600">{lesson.simulation.instruction}</p>
          <div>
            <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
              <span>{lesson.simulation.minLabel}</span>
              <span>{lesson.simulation.variableLabel}</span>
              <span>{lesson.simulation.maxLabel}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={simValue}
              aria-label={lesson.simulation.variableLabel}
              onChange={(e) => setSimValue(Number(e.target.value))}
              className="w-full accent-sky-600 cursor-pointer"
            />
          </div>
          {currentOutcome && (
            <div
              className={`p-3 rounded-lg border text-xs ${
                currentOutcome.tone === 'balanced'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : currentOutcome.tone === 'high'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              <strong className="block">{currentOutcome.label}</strong>
              <p className="mt-1">{currentOutcome.effectSummary}</p>
            </div>
          )}
        </section>

        {/* Pilar 3: Interactive Formative Assessment Quiz */}
        <section className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <i className="fa-solid fa-clipboard-check text-indigo-600" aria-hidden="true"></i>
              Asesmen Formatif Terkorelasi ({lesson.quiz.length} Soal)
            </h4>
            <span className="text-xs font-bold text-indigo-700">
              Skor: {quizScore} / {lesson.quiz.length}
            </span>
          </div>

          <div className="space-y-3">
            {lesson.quiz.map((q, qi) => {
              const picked = selectedAnswers[q.id];
              const hasAnswered = typeof picked === 'number';
              const isRight = picked === q.correctIndex;
              return (
                <div
                  key={q.id}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                >
                  <p className="text-xs md:text-sm font-semibold text-slate-900">
                    {qi + 1}. {q.question}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {q.options.map((opt, oi) => {
                      const isChosen = picked === oi;
                      return (
                        <button
                          key={oi}
                          type="button"
                          onClick={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [q.id]: oi }))
                          }
                          className={`text-left px-3 py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                            isChosen
                              ? oi === q.correctIndex
                                ? 'bg-emerald-100 border-emerald-500 text-emerald-950 font-bold'
                                : 'bg-red-100 border-red-400 text-red-950 font-bold'
                              : 'bg-white border-slate-200 hover:bg-indigo-50 text-slate-800'
                          }`}
                        >
                          {String.fromCharCode(65 + oi)}. {opt}
                        </button>
                      );
                    })}
                  </div>
                  {hasAnswered && (
                    <p
                      className={`text-xs font-medium ${
                        isRight ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {isRight ? q.feedbackCorrect : q.feedbackWrong}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Summary */}
        <div
          onClick={() => {
            if (scopeMode === 'full') {
              void handlePlayMpiAudio(fullNarrationSentences.length - 1);
            }
          }}
          className={`p-3.5 rounded-xl border text-xs md:text-sm cursor-pointer ${
            scopeMode === 'full' && activeSentenceIdx === fullNarrationSentences.length - 1
              ? 'bg-amber-100 border-amber-400 text-slate-900'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <strong>Rangkuman:</strong> {lesson.summaryNarration}
        </div>
      </article>
    </div>
  );
}
