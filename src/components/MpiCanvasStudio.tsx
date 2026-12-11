import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  type TTSLanguage,
  type TTSVoiceName,
  type TtsUsageMonitorSnapshot,
  VOICE_PERSONAS,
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
  getPersistentAudioClip,
  savePersistentAudioClip,
} from '../utils/ttsAudioCache.ts';
import VectorIllustrationRenderer from './VectorIllustrationRenderer.tsx';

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
  const [simValue, setSimValue] = useState<number>(lesson.simulation.initialValue ?? 50);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});

  // Generation & vector refresh state
  const [isGeneratingMpi, setIsGeneratingMpi] = useState<boolean>(false);
  const [mpiError, setMpiError] = useState<string | null>(null);
  const [mpiStatus, setMpiStatus] = useState<string>(
    'Siap menyusun materi MPI + 3 ilustrasi vektor + audio Gemini Neural (Free Tier Resmi).',
  );
  const [isRefreshingVector, setIsRefreshingVector] = useState<boolean>(false);
  const [showAuditDetails, setShowAuditDetails] = useState<boolean>(false);

  // Audio playback state (Gemini Neural TTS Free Tier)
  const [ttsModel, setTtsModel] = useState<FreeTierTtsModel>(TTS_DEFAULT_MODEL);
  const [voiceName, setVoiceName] = useState<TTSVoiceName>('Kore');
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [audioState, setAudioState] = useState<'idle' | 'loading' | 'playing' | 'paused'>(
    'idle',
  );
  const [audioStatus, setAudioStatus] = useState<string>(
    'Klik Putar Narasi MPI untuk mendengar suara Gemini Neural Free Tier.',
  );
  const [audioError, setAudioError] = useState<string | null>(null);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number>(-1);
  const [hasLocalCachedAudio, setHasLocalCachedAudio] = useState<boolean>(false);
  const [cachedAudioBytes, setCachedAudioBytes] = useState<number>(0);
  const [localCacheHits, setLocalCacheHits] = useState<number>(0);

  // Quota & Audit snapshots from server
  const [ttsMonitor, setTtsMonitor] = useState<TtsUsageMonitorSnapshot | null>(null);
  const [mpiMonitor, setMpiMonitor] = useState<MpiMonitorSnapshot | null>(null);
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
  const audioBlobUrlRef = useRef<string | null>(null);
  const cachedAudioBlobRef = useRef<Blob | null>(null);
  const cachedAudioKeyRef = useRef<string | null>(null);
  const speechRateRef = useRef<number>(speechRate);
  const vectorVariantRef = useRef<Record<string, number>>({});
  speechRateRef.current = speechRate;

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
        ? `Materi MPI (${cached.generatedByModel}) & 3 ilustrasi vektor dimuat dari cache lokal (0 panggilan API).`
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
          } | null,
        ) => {
          if (!active || !data) return;
          if (data.monitor) setTtsMonitor(data.monitor);
          if (data.mpiMonitor) setMpiMonitor(data.mpiMonitor);
          if (data.freeTierAudit) setAuditReport(data.freeTierAudit);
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

  const narrationSentences = useMemo(() => {
    const full = buildFullLessonNarration(lesson);
    return splitNarrationSentences(full);
  }, [lesson]);

  const sentenceRanges = useMemo(
    () => computeSentenceTimeRanges(narrationSentences),
    [narrationSentences],
  );

  // Hydrate persisted binary Blob TTS audio from IndexedDB when lesson or TTS options change (survives refresh)
  useEffect(() => {
    let active = true;
    const fullText = buildFullLessonNarration(lesson);
    const cacheKey = buildTtsCacheKey({
      text: fullText,
      model: ttsModel,
      language,
      voiceName,
      styleKey: 'studio_narrator',
      promptVersion: TTS_PROMPT_VERSION,
    });
    cachedAudioBlobRef.current = null;
    cachedAudioKeyRef.current = null;
    setHasLocalCachedAudio(false);
    setCachedAudioBytes(0);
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
          'Klik Putar Narasi MPI untuk mendengar suara Gemini Neural Free Tier.',
        );
      }
    });
    return () => {
      active = false;
    };
  }, [lesson, ttsModel, voiceName, language]);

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
      `Menghubungi Gemini Free Tier (${textModel}) untuk menyusun materi + 3 ilustrasi vektor...`,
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
          ? 'Materi MPI & ilustrasi vektor dimuat dari cache server (0 panggilan API baru).'
          : `Berhasil! Materi MPI, 3 ilustrasi vektor, simulasi, dan kuis dibuat dengan ${textModel} (Free Tier).`,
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

  const handlePlayMpiAudio = async (startSentenceIdx?: number) => {
    const fullText = buildFullLessonNarration(lesson);
    if (!fullText) return;

    if (
      audioState === 'paused' &&
      startSentenceIdx === undefined &&
      audioRef.current?.src
    ) {
      audioRef.current.playbackRate = speechRateRef.current;
      audioRef.current.preservesPitch = true;
      setAudioState('playing');
      setAudioStatus(`Melanjutkan narasi (${ttsModel})...`);
      await audioRef.current.play();
      return;
    }

    const effectiveStartIdx = startSentenceIdx ?? 0;

    stopAllAudio();
    setAudioError(null);
    setAudioState('loading');
    setActiveSentenceIdx(effectiveStartIdx);
    setAudioStatus(`Memeriksa cache audio Blob untuk ${ttsModel}...`);

    const cacheKey = buildTtsCacheKey({
      text: fullText,
      model: ttsModel,
      language,
      voiceName,
      styleKey: 'studio_narrator',
      promptVersion: TTS_PROMPT_VERSION,
    });

    try {
      let audioBlob: Blob | null =
        cachedAudioKeyRef.current === cacheKey ? cachedAudioBlobRef.current : null;
      let usedCache = Boolean(audioBlob);

      if (!audioBlob) {
        const localCached = await getPersistentAudioClip(cacheKey);
        if (localCached) {
          audioBlob = localCached.audioBlob;
          usedCache = true;
        }
      }

      if (usedCache) {
        setLocalCacheHits((c) => c + 1);
      } else {
        setAudioStatus(`Menghubungi Gemini Neural TTS Free Tier (${ttsModel})...`);
        const controller = new AbortController();
        abortControllerRef.current = controller;

        const response = await fetch('/api/tts', {
          method: 'POST',
          credentials: 'include',
          headers: buildApiHeaders(true),
          signal: controller.signal,
          body: JSON.stringify({
            text: fullText.slice(0, 2000),
            voiceName,
            styleKey: 'studio_narrator',
            language,
            model: ttsModel,
            isPublicContent: true,
            responseFormat: 'binary',
          }),
        });
        if (response.status === 401) {
          props.onUnauthorized?.();
        }

        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        const rawMonitorHeader = response.headers.get('x-eduzone-monitor');
        if (rawMonitorHeader) {
          try {
            setTtsMonitor(JSON.parse(rawMonitorHeader) as TtsUsageMonitorSnapshot);
          } catch {
            // Ignore malformed header
          }
        }

        if (response.ok && contentType.startsWith('audio/')) {
          const fetchedBlob = await response.blob();
          if (fetchedBlob.size === 0) {
            throw new Error('Server mengembalikan file audio kosong.');
          }
          const usedModel = response.headers.get('x-eduzone-model') || ttsModel;
          const wasServerCached = response.headers.get('x-eduzone-cached') === 'true';
          const wasDeduped = response.headers.get('x-eduzone-deduplicated') === 'true';
          usedCache = wasServerCached || wasDeduped;

          await savePersistentAudioClip(
            cacheKey,
            fetchedBlob,
            fetchedBlob.type || contentType,
            {
              text: fullText.slice(0, 2000),
              voiceName,
              styleKey: 'studio_narrator',
              language,
              model: usedModel,
              isPublicContent: true,
            },
          );
          audioBlob = fetchedBlob;
        } else {
          const rawText = await response.text();
          const parsed = parseTtsApiResponse(response.status, response.ok, rawText);
          if (parsed.monitor) setTtsMonitor(parsed.monitor);

          if (!parsed.ok || !parsed.audioBase64) {
            throw new Error(
              parsed.error || 'Gagal memuat audio Gemini Neural TTS Free Tier.',
            );
          }

          const saved = await savePersistentAudioClip(
            cacheKey,
            parsed.audioBase64,
            parsed.mimeType || 'audio/wav',
            {
              text: fullText.slice(0, 2000),
              voiceName,
              styleKey: 'studio_narrator',
              language,
              model: parsed.model || ttsModel,
              isPublicContent: true,
            },
          );
          audioBlob = saved?.audioBlob || null;
          usedCache = Boolean(parsed.cached || parsed.deduplicated);
        }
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
      audio.preservesPitch = true;

      const seekStart = () => {
        if (
          effectiveStartIdx > 0 &&
          sentenceRanges[effectiveStartIdx] &&
          Number.isFinite(audio.duration)
        ) {
          audio.currentTime =
            sentenceRanges[effectiveStartIdx].startRatio * audio.duration;
        }
      };

      audio.onloadedmetadata = seekStart;
      audio.ontimeupdate = () => {
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
        const idx = findActiveSentenceIndex(
          sentenceRanges,
          audio.currentTime / audio.duration,
        );
        if (idx >= 0) setActiveSentenceIdx(idx);
      };
      audio.onended = () => {
        stopAllAudio('Selesai membacakan seluruh materi MPI.');
      };
      audio.onerror = () => {
        setAudioError('Browser gagal memutar file audio WAV.');
        stopAllAudio('Gagal memutar audio.');
      };

      setAudioState('playing');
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

  const handleReplayMpiAudio = async () => {
    await handlePlayMpiAudio(0);
  };

  const handleExportHtml = async () => {
    let embeddedDataUrl: string | null = null;
    if (cachedAudioBlobRef.current) {
      try {
        embeddedDataUrl = await blobToDataUrl(cachedAudioBlobRef.current);
      } catch {
        embeddedDataUrl = null;
      }
    }
    const html = buildMpiStandaloneHtml(
      lesson,
      svgMarkupMapRef.current,
      embeddedDataUrl,
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${lesson.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'eduzone-mpi'}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeConcept = lesson.concepts[activeConceptIdx] || lesson.concepts[0];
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

  const firstConceptStartIdx = useMemo(() => {
    const titleAndApersepsi = splitNarrationSentences(
      `${lesson.title} ${lesson.apersepsi}`,
    );
    return titleAndApersepsi.length;
  }, [lesson.title, lesson.apersepsi]);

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
            Materi teks (<code className="font-semibold">{textModel}</code>), audio biner IndexedDB (<code className="font-semibold">{ttsModel}</code>), &amp; AI Vector Engine lokal — tanpa API berbayar.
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
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors"
          >
            <i className="fa-solid fa-file-arrow-down" aria-hidden="true"></i>
            Unduh MPI HTML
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
              Pengaman App (Materi/Vektor):{' '}
              <strong>
                {mpiMonitor
                  ? `${mpiMonitor.remainingDailyRequests}/${mpiMonitor.dailyRequestLimit}`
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
                  ? `${ttsMonitor.remainingDailyRequests}/${ttsMonitor.dailyRequestLimit}`
                  : '8/8'}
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
            Materi tersimpan, audio IndexedDB, dan AI Vector Illustration Engine tetap dapat diputar tanpa biaya.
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
              <strong>Arti Indikator ({mpiMonitor ? `${mpiMonitor.remainingDailyRequests}/${mpiMonitor.dailyRequestLimit}` : '15/15'} &amp; {ttsMonitor ? `${ttsMonitor.remainingDailyRequests}/${ttsMonitor.dailyRequestLimit}` : '8/8'}):</strong>{' '}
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

      {/* Integrated Gemini Neural TTS Bar */}
      <div className="p-4 rounded-xl bg-slate-900 text-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {audioState !== 'playing' ? (
              <button
                type="button"
                onClick={() =>
                  void handlePlayMpiAudio(audioState === 'paused' ? undefined : 0)
                }
                disabled={audioState === 'loading'}
                className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <i
                  className={`fa-solid ${audioState === 'loading' ? 'fa-spinner fa-spin' : 'fa-play'}`}
                  aria-hidden="true"
                ></i>
                {audioState === 'loading'
                  ? 'Menghubungi TTS...'
                  : audioState === 'paused'
                    ? 'Lanjutkan'
                    : 'Putar Narasi MPI'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePauseMpiAudio}
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <i className="fa-solid fa-pause" aria-hidden="true"></i>
                Jeda
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleReplayMpiAudio()}
              disabled={audioState === 'loading'}
              title="Putar ulang narasi dari awal tanpa membuat ulang audio"
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-emerald-300 text-xs font-semibold border border-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <i className="fa-solid fa-rotate-left" aria-hidden="true"></i>
              Putar Ulang
            </button>

            <button
              type="button"
              onClick={() => stopAllAudio('Audio dihentikan.')}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer"
            >
              Berhenti
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Pilih Model Free Tier TTS"
              value={ttsModel}
              onChange={(e) => setTtsModel(e.target.value as FreeTierTtsModel)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium outline-none"
            >
              {FREE_TIER_TTS_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m === 'gemini-3.8-flash-lite-tts'
                    ? `${m} (Utama Free Tier)`
                    : `${m} (Alternatif Free Tier)`}
                </option>
              ))}
            </select>

            <select
              aria-label="Pilih Karakter Suara MPI"
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value as TTSVoiceName)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium outline-none"
            >
              {VOICE_PERSONAS.map((v) => (
                <option key={v.voiceName} value={v.voiceName}>
                  {v.displayName}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              {[0.8, 1.0, 1.2].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => {
                    setSpeechRate(rate);
                    if (audioRef.current) {
                      audioRef.current.playbackRate = rate;
                      audioRef.current.preservesPitch = true;
                    }
                  }}
                  className={`px-2 py-1 rounded text-xs font-semibold cursor-pointer ${
                    speechRate === rate ? 'bg-emerald-500 text-white' : 'text-slate-400'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
          <span>{audioStatus}</span>
          {hasLocalCachedAudio && (
            <span className="px-2 py-0.5 rounded bg-emerald-900/70 border border-emerald-600 text-emerald-200 font-semibold">
              IndexedDB Blob ({Math.max(1, Math.round(cachedAudioBytes / 1024))} KB)
            </span>
          )}
        </div>

        {audioError && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-red-950/80 border border-red-700 text-red-100 text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              <strong>Hard Free Mode — Proses TTS Dihentikan:</strong> {audioError}
            </span>
            <button
              type="button"
              onClick={() => void handlePlayMpiAudio(0)}
              className="px-2.5 py-1 rounded bg-indigo-500 hover:bg-indigo-600 text-white font-semibold cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        )}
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
            onClick={() => handlePlayMpiAudio(0)}
            className={`text-lg font-extrabold text-indigo-950 p-1.5 rounded-lg cursor-pointer transition-colors ${
              activeSentenceIdx === 0 ? 'bg-amber-200 ring-2 ring-amber-400' : ''
            }`}
          >
            {lesson.title}
          </h3>
          <p
            onClick={() => handlePlayMpiAudio(1)}
            className={`text-sm text-slate-700 leading-relaxed p-1.5 rounded-lg cursor-pointer transition-colors ${
              activeSentenceIdx === 1 ? 'bg-amber-200 ring-2 ring-amber-400' : ''
            }`}
          >
            {lesson.apersepsi}
          </p>
        </div>

        {/* Concept Tabs + AI Vector Illustration */}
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
          </div>

          {activeConcept && (
            <div className="space-y-3">
              <VectorIllustrationRenderer
                scene={activeConcept.vectorScene}
                onSvgMarkupReady={(markup) => {
                  svgMarkupMapRef.current[activeConcept.id] = markup;
                }}
              />

              <div
                onClick={() =>
                  handlePlayMpiAudio(firstConceptStartIdx + activeConceptIdx * 2)
                }
                className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                  activeSentenceIdx >= firstConceptStartIdx + activeConceptIdx * 2 &&
                  activeSentenceIdx <= firstConceptStartIdx + activeConceptIdx * 2 + 1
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
          onClick={() => handlePlayMpiAudio(narrationSentences.length - 1)}
          className={`p-3.5 rounded-xl border text-xs md:text-sm cursor-pointer ${
            activeSentenceIdx === narrationSentences.length - 1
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
