import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  type GenerateContentParameters,
  type GoogleGenAI as GoogleGenAIClient,
  type Schema,
  Type,
} from '@google/genai';
import {
  type FreeTierAuditReport,
  type FreeTierTextModel,
  assertFreeTierModelAllowed,
  buildFreeTierAuditReport,
} from './freeTierGuard.ts';
import {
  type MpiConceptCard,
  type MpiLessonPackage,
  type MpiQuizQuestion,
  type MpiSimulationOutcome,
  type MpiSimulationSpec,
  buildMpiCacheKey,
} from './mpiContent.ts';
import {
  VECTOR_COMPOSITIONS,
  VECTOR_ELEMENT_KINDS,
  VECTOR_THEMES,
  type VectorSceneSpec,
  detectThemeFromTopic,
  sanitizeVectorSceneSpec,
} from './vectorIllustration.ts';
import { detect3dScenePreset } from './scene3dSpec.ts';
import {
  type PersistentQuotaState,
  markGoogleQuotaExhausted,
  readQuotaState,
  recordCacheOrDedupeHit,
  recordGeminiSuccessUsage,
  recordRequestArrival,
  releaseReservedGeminiSlot,
  reserveDailyGeminiSlot,
  resetQuotaStoreFile,
} from './ttsQuotaStore.ts';
import { sanitizeAndValidateGeminiApiKey } from './ttsServer.ts';
import {
  type GoogleQuotaState,
  parseRetryDelaySeconds,
} from './ttsVoices.ts';
import {
  type EducationalPhase,
  type SubjectType,
  type ToneKey,
  isCambridgeSelection,
  phaseLabels,
  subjectLabels,
  toneDescriptions,
} from './promptGenerator.ts';

export const MPI_DEFAULT_TEXT_MODEL: FreeTierTextModel = 'gemini-4-hydrogen';
export const MPI_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_MPI_DAILY_LIMIT = 15;
const MAX_MPI_SERVER_CACHE = 40;
const MAX_VECTOR_SERVER_CACHE = 80;

export interface MpiTextGeneratorClient {
  models: {
    generateContent: (params: GenerateContentParameters) => Promise<{
      text?: string;
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    }>;
  };
}

export interface MpiGenerationOptions {
  client?: MpiTextGeneratorClient | null;
  now?: () => number;
  cacheTtlMs?: number;
  dailyRequestLimit?: number;
  rpmLimit?: number;
  quotaStorePath?: string;
}

export interface MpiUsageMonitorSnapshot {
  model: FreeTierTextModel;
  totalRequests: number;
  geminiApiCalls: number;
  dailyRequestLimit: number;
  remainingDailyRequests: number;
  serverCacheHits: number;
  deduplicatedHits: number;
  inputTokens: number;
  outputTokens: number;
  rpmLimit: number;
  activeLessonCacheEntries: number;
  activeVectorCacheEntries: number;
  googleQuotaState: GoogleQuotaState;
  googleResetHintSeconds: number | null;
  persistenceMode: 'file_atomic' | 'tmp_atomic';
  hardFreeMode: true;
  zeroPaidApiMode: true;
  estimatedCostUsd: 0;
}

interface CachedMpiEntry {
  lesson: MpiLessonPackage;
  createdAt: number;
  expiresAt: number;
}

interface CachedVectorEntry {
  scene: VectorSceneSpec;
  model: FreeTierTextModel;
  createdAt: number;
  expiresAt: number;
}

const serverLessonCache = new Map<string, CachedMpiEntry>();
const serverVectorCache = new Map<string, CachedVectorEntry>();
const inFlightMpiTasks = new Map<
  string,
  Promise<{ status: number; payload: Record<string, unknown> }>
>();

let cachedTextAi: GoogleGenAIClient | null = null;
let cachedTextApiKey: string | undefined;
let resolvedMpiStorePath: string | null = null;

function resolveMpiQuotaStorePath(overridePath?: string): string {
  if (overridePath) return overridePath;
  if (process.env.MPI_QUOTA_STORE_PATH) return process.env.MPI_QUOTA_STORE_PATH;
  if (resolvedMpiStorePath) return resolvedMpiStorePath;

  const workspacePath = path.join(process.cwd(), '.data', 'mpi-quota-state.json');
  try {
    fsSync.mkdirSync(path.dirname(workspacePath), { recursive: true });
    const probe = path.join(path.dirname(workspacePath), `.mpi-probe-${process.pid}`);
    fsSync.writeFileSync(probe, 'ok', 'utf8');
    fsSync.unlinkSync(probe);
    resolvedMpiStorePath = workspacePath;
    return workspacePath;
  } catch {
    const tmpPath = path.join(os.tmpdir(), 'eduzone-mpi-quota-state.json');
    fsSync.mkdirSync(path.dirname(tmpPath), { recursive: true });
    resolvedMpiStorePath = tmpPath;
    return tmpPath;
  }
}

function getConfiguredMpiDailyLimit(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return Math.floor(override);
  }
  const envVal = Number(process.env.MPI_DAILY_REQUEST_LIMIT);
  return Number.isFinite(envVal) && envVal > 0
    ? Math.floor(envVal)
    : DEFAULT_MPI_DAILY_LIMIT;
}

function getConfiguredMpiRpmLimit(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return Math.floor(override);
  }
  const envVal = Number(process.env.MPI_RPM_LIMIT);
  return Number.isFinite(envVal) && envVal > 0 ? Math.floor(envVal) : 15;
}

function pruneCaches(nowMs: number) {
  for (const [k, v] of serverLessonCache.entries()) {
    if (v.expiresAt <= nowMs) serverLessonCache.delete(k);
  }
  for (const [k, v] of serverVectorCache.entries()) {
    if (v.expiresAt <= nowMs) serverVectorCache.delete(k);
  }
}

function buildMpiMonitorSnapshot(
  state: PersistentQuotaState,
  persistenceMode: 'file_atomic' | 'tmp_atomic',
  nowMs: number,
  options?: Pick<MpiGenerationOptions, 'dailyRequestLimit' | 'rpmLimit'>,
): MpiUsageMonitorSnapshot {
  pruneCaches(nowMs);
  const dailyRequestLimit = getConfiguredMpiDailyLimit(options?.dailyRequestLimit);
  return {
    model: MPI_DEFAULT_TEXT_MODEL,
    totalRequests: state.totalRequests,
    geminiApiCalls: state.geminiApiCalls,
    dailyRequestLimit,
    remainingDailyRequests: Math.max(0, dailyRequestLimit - state.geminiApiCalls),
    serverCacheHits: state.serverCacheHits,
    deduplicatedHits: state.deduplicatedHits,
    inputTokens: state.inputTokens,
    outputTokens: state.outputTokens,
    rpmLimit: getConfiguredMpiRpmLimit(options?.rpmLimit),
    activeLessonCacheEntries: serverLessonCache.size,
    activeVectorCacheEntries: serverVectorCache.size,
    googleQuotaState: state.googleQuotaState,
    googleResetHintSeconds: state.googleResetHintSeconds,
    persistenceMode,
    hardFreeMode: true,
    zeroPaidApiMode: true,
    estimatedCostUsd: 0,
  };
}

export async function getMpiMonitorSnapshot(
  nowMs = Date.now(),
  options?: Pick<
    MpiGenerationOptions,
    'dailyRequestLimit' | 'rpmLimit' | 'quotaStorePath'
  >,
): Promise<MpiUsageMonitorSnapshot> {
  const storePath = resolveMpiQuotaStorePath(options?.quotaStorePath);
  const { state, persistenceMode } = await readQuotaState(nowMs, storePath);
  return buildMpiMonitorSnapshot(state, persistenceMode, nowMs, options);
}

export async function resetServerMpiStateForTesting(storePath?: string) {
  serverLessonCache.clear();
  serverVectorCache.clear();
  inFlightMpiTasks.clear();
  await resetQuotaStoreFile(resolveMpiQuotaStorePath(storePath));
}

async function getTextAiClient(): Promise<GoogleGenAIClient | null> {
  const keyCheck = sanitizeAndValidateGeminiApiKey(process.env.GEMINI_API_KEY);
  if (!keyCheck.ok) return null;
  const apiKey = keyCheck.apiKey;
  if (!cachedTextAi || cachedTextApiKey !== apiKey) {
    const { GoogleGenAI } = await import('@google/genai');
    cachedTextAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedTextApiKey = apiKey;
  }
  return cachedTextAi;
}

function isPreApiNetworkFailure(err: unknown): boolean {
  const e = err as { code?: string; message?: string; status?: number } | undefined;
  if (typeof e?.status === 'number') return false;
  const code = (e?.code || '').toUpperCase();
  const msg = (e?.message || '').toLowerCase();
  return (
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    msg.includes('fetch failed') ||
    msg.includes('network error') ||
    msg.includes('bytestring') ||
    msg.includes('greater than 255')
  );
}

function extractMpiErrorDetails(
  err: unknown,
  requestedModel: string,
): {
  status: number;
  errorCode: string;
  message: string;
  retryDelaySec: number | null;
} {
  const errObj = err as { status?: number; code?: number; message?: string } | undefined;
  const rawMessage =
    errObj?.message || 'Terjadi kesalahan saat memproses materi MPI gratis.';
  const status =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
        ? errObj.code
        : 500;

  if (rawMessage.includes('ByteString') || rawMessage.includes('greater than 255')) {
    return {
      status: 400,
      errorCode: 'API_KEY_INVALID_FORMAT',
      message:
        'API Key Gemini masih tersensor atau mengandung karakter tidak valid. Salin ulang GEMINI_API_KEY asli di Settings > Secrets.',
      retryDelaySec: null,
    };
  }
  if (
    rawMessage.includes('API_KEY_INVALID') ||
    (status === 400 && rawMessage.toLowerCase().includes('api key'))
  ) {
    return {
      status: 400,
      errorCode: 'API_KEY_INVALID',
      message:
        'API Key Gemini tidak valid. Periksa GEMINI_API_KEY di Settings > Secrets atau Environment Variables.',
      retryDelaySec: null,
    };
  }
  if (rawMessage.includes('PERMISSION_DENIED') || status === 403) {
    return {
      status: 403,
      errorCode: 'PERMISSION_DENIED',
      message:
        'Akses Gemini Free Tier ditolak (403). Periksa GEMINI_API_KEY Anda.',
      retryDelaySec: null,
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || status === 429) {
    const retryDelaySec = parseRetryDelaySeconds(rawMessage);
    const waitHint = retryDelaySec
      ? ` Estimasi jeda reset: sekitar ${
          retryDelaySec >= 60
            ? `${Math.ceil(retryDelaySec / 60)} menit`
            : `${retryDelaySec} detik`
        }.`
      : '';
    return {
      status: 429,
      errorCode: 'QUOTA_EXCEEDED',
      message: `Kuota Gemini Free Tier sedang habis. Sistem berhenti aman tanpa memanggil API berbayar. Silakan coba kembali nanti.${waitHint}`,
      retryDelaySec,
    };
  }
  if (rawMessage.includes('UNAVAILABLE') || status === 503) {
    return {
      status: 503,
      errorCode: 'SERVICE_UNAVAILABLE',
      message:
        'Layanan Gemini Free Tier sedang padat sementara (503). Tunggu beberapa detik lalu klik Coba Lagi.',
      retryDelaySec: null,
    };
  }
  if (rawMessage.includes('NOT_FOUND') || status === 404) {
    return {
      status: 404,
      errorCode: 'MODEL_NOT_FOUND',
      message: `Model Free Tier (${requestedModel}) belum tersedia pada endpoint ini.`,
      retryDelaySec: null,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    errorCode: 'INTERNAL_ERROR',
    message: rawMessage,
    retryDelaySec: null,
  };
}

const VECTOR_SCENE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    theme: { type: Type.STRING, enum: [...VECTOR_THEMES] },
    composition: { type: Type.STRING, enum: [...VECTOR_COMPOSITIONS] },
    palette: {
      type: Type.OBJECT,
      properties: {
        skyTop: { type: Type.STRING },
        skyBottom: { type: Type.STRING },
        ground: { type: Type.STRING },
        accent: { type: Type.STRING },
        accentSoft: { type: Type.STRING },
        highlight: { type: Type.STRING },
      },
      required: ['skyTop', 'skyBottom', 'ground', 'accent', 'accentSoft', 'highlight'],
    },
    characters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          role: { type: Type.STRING, enum: ['kiki', 'raka'] },
          pose: {
            type: Type.STRING,
            enum: ['pointing', 'observing', 'exploring', 'celebrating'],
          },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          speechBubble: { type: Type.STRING },
        },
        required: ['name', 'role', 'pose', 'x', 'y'],
      },
    },
    elements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          kind: { type: Type.STRING, enum: [...VECTOR_ELEMENT_KINDS] },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          scale: { type: Type.NUMBER },
          color: { type: Type.STRING },
          label: { type: Type.STRING },
          rotation: { type: Type.NUMBER },
          detail: { type: Type.STRING },
        },
        required: ['kind', 'x', 'y', 'scale', 'color'],
      },
    },
    annotations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
        },
        required: ['text', 'x', 'y'],
      },
    },
  },
  required: [
    'title',
    'subtitle',
    'theme',
    'composition',
    'palette',
    'characters',
    'elements',
    'annotations',
  ],
};

const MPI_LESSON_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    apersepsi: { type: Type.STRING },
    concepts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          heading: { type: Type.STRING },
          narrationText: { type: Type.STRING },
          keyTerm: { type: Type.STRING },
          visualFocus: { type: Type.STRING },
          sceneHint: { type: Type.STRING },
          vectorScene: VECTOR_SCENE_SCHEMA,
        },
        required: [
          'id',
          'heading',
          'narrationText',
          'keyTerm',
          'visualFocus',
          'sceneHint',
          'vectorScene',
        ],
      },
    },
    simulation: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        instruction: { type: Type.STRING },
        variableLabel: { type: Type.STRING },
        minLabel: { type: Type.STRING },
        maxLabel: { type: Type.STRING },
        unit: { type: Type.STRING },
        initialValue: { type: Type.INTEGER },
        outcomes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              threshold: { type: Type.INTEGER },
              label: { type: Type.STRING },
              effectSummary: { type: Type.STRING },
              tone: { type: Type.STRING, enum: ['low', 'balanced', 'high'] },
            },
            required: ['threshold', 'label', 'effectSummary', 'tone'],
          },
        },
      },
      required: [
        'title',
        'instruction',
        'variableLabel',
        'minLabel',
        'maxLabel',
        'unit',
        'initialValue',
        'outcomes',
      ],
    },
    summaryNarration: { type: Type.STRING },
    quiz: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          question: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctIndex: { type: Type.INTEGER },
          feedbackCorrect: { type: Type.STRING },
          feedbackWrong: { type: Type.STRING },
        },
        required: [
          'id',
          'question',
          'options',
          'correctIndex',
          'feedbackCorrect',
          'feedbackWrong',
        ],
      },
    },
  },
  required: ['title', 'apersepsi', 'concepts', 'simulation', 'summaryNarration', 'quiz'],
};

function sanitizeString(raw: unknown, fallback: string, maxLen = 400): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

function sanitizeMpiLessonPayload(
  rawJson: unknown,
  meta: {
    topic: string;
    subjectLabel: string;
    phaseLabel: string;
    model: FreeTierTextModel;
    nowMs: number;
  },
): MpiLessonPackage {
  const obj =
    rawJson && typeof rawJson === 'object'
      ? (rawJson as Record<string, unknown>)
      : {};
  const title = sanitizeString(obj.title, meta.topic, 110);
  const apersepsi = sanitizeString(
    obj.apersepsi,
    `Pernahkah kamu mengamati bagaimana ${meta.topic} bekerja di sekitar kita?`,
    320,
  );
  const summaryNarration = sanitizeString(
    obj.summaryNarration,
    `Hebat! Kamu sudah memahami konsep inti, simulasi, dan penerapan ${meta.topic}.`,
    360,
  );

  const rawConcepts = Array.isArray(obj.concepts) ? obj.concepts : [];
  const concepts: MpiConceptCard[] = rawConcepts.slice(0, 3).map((item, idx) => {
    const c = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const heading = sanitizeString(
      c.heading,
      `Konsep ${idx + 1}: ${meta.topic}`,
      90,
    );
    const narrationText = sanitizeString(
      c.narrationText,
      `Mari kita pelajari bagian penting dari ${meta.topic} dengan pengamatan visual.`,
      340,
    );
    const keyTerm = sanitizeString(c.keyTerm, `Poin ${idx + 1}`, 36);
    const visualFocus = sanitizeString(c.visualFocus, heading, 90);
    const sceneHint = sanitizeString(c.sceneHint, `${meta.topic} ${heading}`, 100);
    return {
      id: `c${idx + 1}`,
      heading,
      narrationText,
      keyTerm,
      visualFocus,
      sceneHint,
      vectorScene: sanitizeVectorSceneSpec(c.vectorScene, {
        title: heading,
        subtitle: visualFocus,
        topic: `${meta.topic} ${sceneHint}`,
        subject: meta.subjectLabel,
      }),
    };
  });

  while (concepts.length < 3) {
    const idx = concepts.length;
    const heading = `Langkah ${idx + 1}: Eksplorasi ${meta.topic}`;
    concepts.push({
      id: `c${idx + 1}`,
      heading,
      narrationText: `Mari mengamati tahapan penting dalam ${meta.topic} secara terstruktur.`,
      keyTerm: `Tahap ${idx + 1}`,
      visualFocus: heading,
      sceneHint: meta.topic,
      vectorScene: sanitizeVectorSceneSpec(null, {
        title: heading,
        subtitle: `Visualisasi Edukasi Tahap ${idx + 1}`,
        topic: meta.topic,
        subject: meta.subjectLabel,
      }),
    });
  }

  const rawSim =
    obj.simulation && typeof obj.simulation === 'object'
      ? (obj.simulation as Record<string, unknown>)
      : {};
  const rawOutcomes = Array.isArray(rawSim.outcomes) ? rawSim.outcomes : [];
  const parsedOutcomes: MpiSimulationOutcome[] = rawOutcomes
    .slice(0, 3)
    .map((o, idx): MpiSimulationOutcome => {
      const item = o && typeof o === 'object' ? (o as Record<string, unknown>) : {};
      const tone =
        item.tone === 'low' || item.tone === 'balanced' || item.tone === 'high'
          ? item.tone
          : idx === 0
            ? 'low'
            : idx === 1
              ? 'balanced'
              : 'high';
      const defaultThreshold = idx === 0 ? 0 : idx === 1 ? 40 : 75;
      const threshold = Number.isFinite(Number(item.threshold))
        ? Math.max(0, Math.min(100, Math.round(Number(item.threshold))))
        : defaultThreshold;
      return {
        threshold,
        label: sanitizeString(item.label, `Level ${idx + 1}`, 56),
        effectSummary: sanitizeString(
          item.effectSummary,
          'Perubahan nilai memengaruhi hasil pengamatan pada simulasi ini.',
          220,
        ),
        tone,
      };
    })
    .sort((a, b) => a.threshold - b.threshold);

  const outcomes: MpiSimulationOutcome[] =
    parsedOutcomes.length >= 2
      ? parsedOutcomes
      : [
          {
            threshold: 0,
            label: 'Kondisi Awal (Rendah)',
            effectSummary: 'Faktor utama masih minimal sehingga proses berjalan lambat.',
            tone: 'low',
          },
          {
            threshold: 40,
            label: 'Kondisi Seimbang (Optimal)',
            effectSummary: 'Semua komponen bekerja harmonis dan efektif.',
            tone: 'balanced',
          },
          {
            threshold: 75,
            label: 'Kondisi Tinggi (Intensif)',
            effectSummary: 'Perubahan berlangsung sangat cepat dan dinamis.',
            tone: 'high',
          },
        ];

  const simulation: MpiSimulationSpec = {
    title: sanitizeString(rawSim.title, `Simulasi Interaktif: ${meta.topic}`, 90),
    instruction: sanitizeString(
      rawSim.instruction,
      'Geser slider di bawah untuk mengamati perubahan konsep secara langsung.',
      180,
    ),
    variableLabel: sanitizeString(rawSim.variableLabel, 'Intensitas Variabel', 60),
    minLabel: sanitizeString(rawSim.minLabel, 'Rendah', 24),
    maxLabel: sanitizeString(rawSim.maxLabel, 'Tinggi', 24),
    unit: sanitizeString(rawSim.unit, '%', 12),
    initialValue: Number.isFinite(Number(rawSim.initialValue))
      ? Math.max(0, Math.min(100, Math.round(Number(rawSim.initialValue))))
      : 50,
    outcomes,
  };

  const rawQuiz = Array.isArray(obj.quiz) ? obj.quiz : [];
  const quiz: MpiQuizQuestion[] = rawQuiz.slice(0, 4).map((q, idx) => {
    const item = q && typeof q === 'object' ? (q as Record<string, unknown>) : {};
    const options = Array.isArray(item.options)
      ? item.options
          .map((opt) => sanitizeString(opt, '', 120))
          .filter(Boolean)
          .slice(0, 4)
      : [];
    while (options.length < 3) {
      options.push(`Pilihan ${options.length + 1}`);
    }
    const rawCorrect = Number(item.correctIndex);
    const correctIndex =
      Number.isInteger(rawCorrect) && rawCorrect >= 0 && rawCorrect < options.length
        ? rawCorrect
        : 0;
    return {
      id: `q${idx + 1}`,
      question: sanitizeString(
        item.question,
        `Pertanyaan ${idx + 1} tentang ${meta.topic}:`,
        200,
      ),
      options,
      correctIndex,
      feedbackCorrect: sanitizeString(
        item.feedbackCorrect,
        'Benar sekali! Jawabanmu sesuai dengan konsep yang telah dipelajari.',
        200,
      ),
      feedbackWrong: sanitizeString(
        item.feedbackWrong,
        'Belum tepat. Perhatikan kembali penjelasan pada kartu konsep di atas.',
        200,
      ),
    };
  });

  if (quiz.length === 0) {
    quiz.push({
      id: 'q1',
      question: `Mengapa penting memahami konsep ${meta.topic}?`,
      options: [
        'Agar dapat menjelaskan proses dan penerapannya secara nyata',
        'Supaya tidak perlu melakukan pengamatan sama sekali',
        'Karena konsep tidak berkaitan dengan kehidupan sehari-hari',
      ],
      correctIndex: 0,
      feedbackCorrect: 'Tepat! Pemahaman konsep membantu kita menerapkannya secara nyata.',
      feedbackWrong: 'Belum tepat. Konsep ini sangat dekat dengan kehidupan sehari-hari.',
    });
  }

  return {
    id: `mpi-${meta.nowMs}`,
    title,
    subjectLabel: meta.subjectLabel,
    phaseLabel: meta.phaseLabel,
    apersepsi,
    concepts,
    simulation,
    summaryNarration,
    quiz,
    generatedByModel: meta.model,
    generatedAt: meta.nowMs,
    illustrationEngine: '3d_animated',
    scene3dPreset: detect3dScenePreset(meta.topic, meta.subjectLabel),
  };
}

function extractTextFromGeminiResponse(response: {
  text?: string;
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}): string {
  if (typeof response.text === 'string' && response.text.trim()) {
    return response.text.trim();
  }
  const parts = response.candidates?.[0]?.content?.parts || [];
  return parts
    .map((p) => p.text || '')
    .join('')
    .trim();
}

async function generateJsonWithSingleTransientRetry(
  client: MpiTextGeneratorClient,
  params: GenerateContentParameters,
  maxAttempts = 2,
) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await client.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      const errObj = err as { status?: number; code?: number } | undefined;
      const status =
        typeof errObj?.status === 'number'
          ? errObj.status
          : typeof errObj?.code === 'number'
            ? errObj.code
            : 500;
      // Never retry on 429 or 4xx
      const isTransient = status >= 500 && status < 600;
      if (!isTransient || attempt >= maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  throw lastErr;
}

export async function generateMpiLesson(
  rawBody: unknown,
  options?: MpiGenerationOptions,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const nowFn = options?.now || (() => Date.now());
  const nowMs = nowFn();
  const storePath = resolveMpiQuotaStorePath(options?.quotaStorePath);

  const arrival = await recordRequestArrival(nowMs, storePath);

  if (!rawBody || typeof rawBody !== 'object') {
    return {
      status: 400,
      payload: {
        errorCode: 'VALIDATION_ERROR',
        error: 'Payload pembuatan MPI tidak valid.',
        monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
      },
    };
  }

  const body = rawBody as Record<string, unknown>;
  const modelCheck = assertFreeTierModelAllowed(body.model, 'text');
  if (!modelCheck.ok) {
    return {
      status: modelCheck.status,
      payload: {
        errorCode: modelCheck.errorCode,
        error: modelCheck.error,
        monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
      },
    };
  }

  const topic = sanitizeString(body.topic, '', 160);
  const audience = sanitizeString(body.audience, 'Siswa SD Kelas 1-6', 120);
  if (!topic) {
    return {
      status: 400,
      payload: {
        errorCode: 'VALIDATION_ERROR',
        error: 'Topik materi tidak boleh kosong.',
        monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
      },
    };
  }

  const hasOverrideClient = Boolean(options && 'client' in options);
  const overrideClient = hasOverrideClient ? options?.client : undefined;
  if (hasOverrideClient && !overrideClient) {
    return {
      status: 500,
      payload: {
        errorCode: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY belum diatur di server. Tambahkan GEMINI_API_KEY di Settings > Secrets (100% Free Tier, tanpa billing).',
        monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
      },
    };
  }
  if (!hasOverrideClient) {
    const keyCheck = sanitizeAndValidateGeminiApiKey(process.env.GEMINI_API_KEY);
    if (!keyCheck.ok) {
      return {
        status: keyCheck.status,
        payload: {
          errorCode: keyCheck.errorCode,
          error: keyCheck.error,
          monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
        },
      };
    }
  }

  const phase = (typeof body.phase === 'string' && body.phase in phaseLabels
    ? body.phase
    : 'fase_c') as EducationalPhase;
  const subject = (typeof body.subject === 'string' && body.subject in subjectLabels
    ? body.subject
    : 'ipas') as SubjectType;
  const tone = (typeof body.tone === 'string' && body.tone in toneDescriptions
    ? body.tone
    : 'fun') as ToneKey;
  const objective = sanitizeString(body.objective, '', 300);
  const extra = sanitizeString(body.extra, '', 240);
  const forceRefresh = body.forceRefresh === true;

  const isCambridge = isCambridgeSelection(subject, phase);
  const phaseLabel = phaseLabels[phase];
  const subjectLabel = subjectLabels[subject];
  const cacheKey = `lesson::${modelCheck.model}::${buildMpiCacheKey({
    topic,
    audience,
    phase,
    subject,
    tone,
    objective,
  })}`;

  if (!forceRefresh) {
    pruneCaches(nowMs);
    const cached = serverLessonCache.get(cacheKey);
    if (cached && cached.expiresAt > nowMs) {
      const hitRecord = await recordCacheOrDedupeHit('cache', nowMs, storePath);
      return {
        status: 200,
        payload: {
          lesson: cached.lesson,
          cached: true,
          monitor: buildMpiMonitorSnapshot(hitRecord.state, hitRecord.persistenceMode, nowMs, options),
          audit: buildFreeTierAuditReport(),
        },
      };
    }

    const pending = inFlightMpiTasks.get(cacheKey);
    if (pending) {
      const shared = await pending;
      const dedupeRecord = await recordCacheOrDedupeHit('dedupe', nowFn(), storePath);
      return {
        status: shared.status,
        payload: {
          ...shared.payload,
          deduplicated: shared.status === 200,
          monitor: buildMpiMonitorSnapshot(
            dedupeRecord.state,
            dedupeRecord.persistenceMode,
            nowFn(),
            options,
          ),
        },
      };
    }
  }

  const dailyRequestLimit = getConfiguredMpiDailyLimit(options?.dailyRequestLimit);
  const rpmLimit = getConfiguredMpiRpmLimit(options?.rpmLimit);

  const taskPromise = (async (): Promise<{
    status: number;
    payload: Record<string, unknown>;
  }> => {
    const callTs = nowFn();
    const reservation = await reserveDailyGeminiSlot(
      callTs,
      { dailyRequestLimit, dailySpendCapUsd: 9999, rpmLimit },
      storePath,
    );

    if (!reservation.allowed) {
      const monitor = buildMpiMonitorSnapshot(
        reservation.state,
        reservation.persistenceMode,
        callTs,
        options,
      );
      return {
        status: 429,
        payload: {
          errorCode: reservation.reason || 'APP_DAILY_LIMIT_REACHED',
          error:
            reservation.reason === 'APP_RPM_LIMIT'
              ? `Pengaman laju permintaan aktif (maks ${rpmLimit}/menit). Tunggu sebentar lalu klik Coba Lagi.`
              : `Batas pengaman harian generasi materi MPI tercapai (${dailyRequestLimit}/hari) untuk menjaga kuota Free Tier. Anda masih dapat membuka MPI yang sudah tersimpan di cache.`,
          monitor,
        },
      };
    }

    try {
      const activeClient = hasOverrideClient
        ? overrideClient!
        : await getTextAiClient();
      if (!activeClient) {
        await releaseReservedGeminiSlot(callTs, nowFn(), storePath);
        return {
          status: 500,
          payload: {
            errorCode: 'MISSING_API_KEY',
            error:
              'GEMINI_API_KEY belum diatur di server. Tambahkan GEMINI_API_KEY di Settings > Secrets.',
            monitor: await getMpiMonitorSnapshot(nowFn(), options),
          },
        };
      }

      const suggestedTheme = detectThemeFromTopic(topic, subjectLabel);
      const languageRule = isCambridge
        ? 'Use clear, child-friendly Cambridge International English (with key scientific/math terms clearly explained).'
        : 'Gunakan Bahasa Indonesia yang ramah anak, hangat, jelas, dan cocok untuk siswa SD kelas 1-6.';

      const userPrompt = [
        `Buatkan paket Media Pembelajaran Interaktif (MPI) lengkap dalam JSON sesuai skema:`,
        `- Topik: ${topic}`,
        `- Audiens: ${audience}`,
        `- Kurikulum/Fase: ${phaseLabel}`,
        `- Mata Pelajaran: ${subjectLabel}`,
        `- Gaya Bahasa: ${toneDescriptions[tone]}`,
        objective ? `- Tujuan Pembelajaran: ${objective}` : '',
        extra ? `- Catatan: ${extra}` : '',
        `- Aturan Bahasa: ${languageRule}`,
        `- Aturan Ilustrasi Vektor (WAJIB 3 konsep dengan komposisi BERBEDA):`,
        `  Setiap konsep memiliki 'vectorScene' terstruktur yang merangkai elemen dari daftar yang diizinkan (theme disarankan: '${suggestedTheme}').`,
        `  Gunakan karakter konsisten 'Kiki' (role: 'kiki') dan/atau 'Raka' (role: 'raka'), koordinat x (10..90), y (15..85), komposisi bervariasi ('split_comparison', 'cycle_diagram', 'character_discovery', 'layered_scene', 'experiment_bench', 'step_sequence'), warna hex cerah, dan label singkat ramah siswa SD.`,
        `  Untuk pecahan matematika, gunakan kind 'fraction_pie' atau 'fraction_bar' dengan detail seperti '3/4' atau '1/2'.`,
        `- Aturan Simulasi: 3 tingkat threshold (0, 40, 75) dengan dampak jelas.`,
        `- Aturan Kuis: 3 soal pilihan ganda (3 opsi per soal) beserta umpan balik benar dan salah yang mendidik.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await generateJsonWithSingleTransientRetry(activeClient, {
        model: modelCheck.model,
        contents: userPrompt,
        config: {
          systemInstruction:
            'Anda adalah Perancang MPI SD & Ilustrator Edukasi Vektor EduZone. Jawab HANYA dalam format JSON valid sesuai schema. Jangan pernah menyebutkan API berbayar.',
          responseMimeType: 'application/json',
          responseSchema: MPI_LESSON_SCHEMA,
        },
      });

      const rawText = extractTextFromGeminiResponse(response);
      if (!rawText) {
        return {
          status: 502,
          payload: {
            errorCode: 'EMPTY_MPI_RESPONSE',
            error: 'Gemini Free Tier tidak mengembalikan konten MPI. Silakan klik Coba Lagi.',
            monitor: await getMpiMonitorSnapshot(nowFn(), options),
          },
        };
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        return {
          status: 502,
          payload: {
            errorCode: 'INVALID_JSON_RESPONSE',
            error: 'Format jawaban AI belum lengkap. Silakan klik Coba Lagi.',
            monitor: await getMpiMonitorSnapshot(nowFn(), options),
          },
        };
      }

      const savedAt = nowFn();
      const lesson = sanitizeMpiLessonPayload(parsedJson, {
        topic,
        subjectLabel,
        phaseLabel,
        model: modelCheck.model,
        nowMs: savedAt,
      });

      const inputTokens =
        typeof response.usageMetadata?.promptTokenCount === 'number'
          ? response.usageMetadata.promptTokenCount
          : Math.max(1, Math.ceil(userPrompt.length / 4));
      const outputTokens =
        typeof response.usageMetadata?.candidatesTokenCount === 'number'
          ? response.usageMetadata.candidatesTokenCount
          : Math.max(1, Math.ceil(rawText.length / 4));

      const updated = await recordGeminiSuccessUsage(
        inputTokens,
        outputTokens,
        0,
        savedAt,
        storePath,
      );

      const ttlMs = options?.cacheTtlMs ?? MPI_CACHE_TTL_MS;
      pruneCaches(savedAt);
      if (serverLessonCache.size >= MAX_MPI_SERVER_CACHE) {
        const oldest = serverLessonCache.keys().next().value;
        if (oldest) serverLessonCache.delete(oldest);
      }
      serverLessonCache.set(cacheKey, {
        lesson,
        createdAt: savedAt,
        expiresAt: savedAt + ttlMs,
      });

      return {
        status: 200,
        payload: {
          lesson,
          cached: false,
          usage: { inputTokens, outputTokens },
          monitor: buildMpiMonitorSnapshot(
            updated.state,
            updated.persistenceMode,
            savedAt,
            options,
          ),
          audit: buildFreeTierAuditReport(),
        },
      };
    } catch (err) {
      if (isPreApiNetworkFailure(err)) {
        await releaseReservedGeminiSlot(callTs, nowFn(), storePath);
      }
      const { status, errorCode, message, retryDelaySec } = extractMpiErrorDetails(
        err,
        modelCheck.model,
      );
      if (status === 429) {
        await markGoogleQuotaExhausted(retryDelaySec, nowFn(), storePath);
      }
      return {
        status,
        payload: {
          errorCode,
          error: message,
          monitor: await getMpiMonitorSnapshot(nowFn(), options),
        },
      };
    }
  })();

  if (!forceRefresh) {
    inFlightMpiTasks.set(cacheKey, taskPromise);
  }
  try {
    return await taskPromise;
  } finally {
    inFlightMpiTasks.delete(cacheKey);
  }
}

export async function generateVectorIllustration(
  rawBody: unknown,
  options?: MpiGenerationOptions,
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const nowFn = options?.now || (() => Date.now());
  const nowMs = nowFn();
  const storePath = resolveMpiQuotaStorePath(options?.quotaStorePath);

  const arrival = await recordRequestArrival(nowMs, storePath);

  if (!rawBody || typeof rawBody !== 'object') {
    return {
      status: 400,
      payload: {
        errorCode: 'VALIDATION_ERROR',
        error: 'Payload ilustrasi vektor tidak valid.',
        monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
      },
    };
  }

  const body = rawBody as Record<string, unknown>;
  const modelCheck = assertFreeTierModelAllowed(body.model, 'text');
  if (!modelCheck.ok) {
    return {
      status: modelCheck.status,
      payload: {
        errorCode: modelCheck.errorCode,
        error: modelCheck.error,
        monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
      },
    };
  }

  const concept = sanitizeString(body.concept || body.prompt || body.topic, '', 200);
  if (!concept) {
    return {
      status: 400,
      payload: {
        errorCode: 'VALIDATION_ERROR',
        error: 'Deskripsi konsep ilustrasi tidak boleh kosong.',
        monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
      },
    };
  }

  const hasOverrideClient = Boolean(options && 'client' in options);
  const overrideClient = hasOverrideClient ? options?.client : undefined;
  if (hasOverrideClient && !overrideClient) {
    return {
      status: 500,
      payload: {
        errorCode: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY belum diatur di server. Tambahkan GEMINI_API_KEY di Settings > Secrets.',
        monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
      },
    };
  }
  if (!hasOverrideClient) {
    const keyCheck = sanitizeAndValidateGeminiApiKey(process.env.GEMINI_API_KEY);
    if (!keyCheck.ok) {
      return {
        status: keyCheck.status,
        payload: {
          errorCode: keyCheck.errorCode,
          error: keyCheck.error,
          monitor: buildMpiMonitorSnapshot(arrival.state, arrival.persistenceMode, nowMs, options),
        },
      };
    }
  }

  const subject = sanitizeString(body.subject, 'Umum SD', 80);
  const audience = sanitizeString(body.audience, 'Siswa SD Kelas 1-6', 80);
  const forceRefresh = body.forceRefresh === true;
  const cacheKey = `vec::${modelCheck.model}::${subject.toLowerCase()}::${concept.toLowerCase()}`;

  if (!forceRefresh) {
    pruneCaches(nowMs);
    const cached = serverVectorCache.get(cacheKey);
    if (cached && cached.expiresAt > nowMs) {
      const hitRecord = await recordCacheOrDedupeHit('cache', nowMs, storePath);
      return {
        status: 200,
        payload: {
          vectorScene: cached.scene,
          model: cached.model,
          cached: true,
          monitor: buildMpiMonitorSnapshot(hitRecord.state, hitRecord.persistenceMode, nowMs, options),
        },
      };
    }

    const pending = inFlightMpiTasks.get(cacheKey);
    if (pending) {
      const shared = await pending;
      const dedupeRecord = await recordCacheOrDedupeHit('dedupe', nowFn(), storePath);
      return {
        status: shared.status,
        payload: {
          ...shared.payload,
          deduplicated: shared.status === 200,
          monitor: buildMpiMonitorSnapshot(
            dedupeRecord.state,
            dedupeRecord.persistenceMode,
            nowFn(),
            options,
          ),
        },
      };
    }
  }

  const dailyRequestLimit = getConfiguredMpiDailyLimit(options?.dailyRequestLimit);
  const rpmLimit = getConfiguredMpiRpmLimit(options?.rpmLimit);

  const taskPromise = (async (): Promise<{
    status: number;
    payload: Record<string, unknown>;
  }> => {
    const callTs = nowFn();
    const reservation = await reserveDailyGeminiSlot(
      callTs,
      { dailyRequestLimit, dailySpendCapUsd: 9999, rpmLimit },
      storePath,
    );

    if (!reservation.allowed) {
      const monitor = buildMpiMonitorSnapshot(
        reservation.state,
        reservation.persistenceMode,
        callTs,
        options,
      );
      return {
        status: 429,
        payload: {
          errorCode: reservation.reason || 'APP_DAILY_LIMIT_REACHED',
          error: `Batas pengaman harian ilustrasi vektor & MPI tercapai (${dailyRequestLimit}/hari). Gunakan ilustrasi yang sudah tersimpan di cache.`,
          monitor,
        },
      };
    }

    try {
      const activeClient = hasOverrideClient
        ? overrideClient!
        : await getTextAiClient();
      if (!activeClient) {
        await releaseReservedGeminiSlot(callTs, nowFn(), storePath);
        return {
          status: 500,
          payload: {
            errorCode: 'MISSING_API_KEY',
            error: 'GEMINI_API_KEY belum diatur di server.',
            monitor: await getMpiMonitorSnapshot(nowFn(), options),
          },
        };
      }

      const suggestedTheme = detectThemeFromTopic(concept, subject);
      const userPrompt = [
        `Analisis konsep pembelajaran berikut lalu rancang spesifikasi ilustrasi vektor berwarna terstruktur untuk renderer SVG lokal:`,
        `- Konsep/Adegan: ${concept}`,
        `- Mata Pelajaran: ${subject}`,
        `- Target Siswa: ${audience}`,
        `- Tema disarankan: ${suggestedTheme}`,
        `- Sertakan 1-2 karakter SD konsisten ('kiki' / 'raka'), 4-8 elemen edukasi yang saling berhubungan (x: 10..90, y: 15..85), komposisi visual bervariasi, warna hex harmonis, serta 2-3 anotasi penjelas singkat.`,
      ].join('\n');

      const response = await generateJsonWithSingleTransientRetry(activeClient, {
        model: modelCheck.model,
        contents: userPrompt,
        config: {
          systemInstruction:
            'Anda adalah Sutradara Ilustrasi Vektor Edukasi SD (100% Free Tier). Output HANYA JSON spesifikasi adegan vektor sesuai schema.',
          responseMimeType: 'application/json',
          responseSchema: VECTOR_SCENE_SCHEMA,
        },
      });

      const rawText = extractTextFromGeminiResponse(response);
      if (!rawText) {
        return {
          status: 502,
          payload: {
            errorCode: 'EMPTY_VECTOR_RESPONSE',
            error: 'AI tidak mengembalikan spesifikasi ilustrasi. Silakan klik Coba Lagi.',
            monitor: await getMpiMonitorSnapshot(nowFn(), options),
          },
        };
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        return {
          status: 502,
          payload: {
            errorCode: 'INVALID_JSON_RESPONSE',
            error: 'Format spesifikasi ilustrasi belum valid. Silakan klik Coba Lagi.',
            monitor: await getMpiMonitorSnapshot(nowFn(), options),
          },
        };
      }

      const scene = sanitizeVectorSceneSpec(parsedJson, {
        title: concept.slice(0, 60),
        subtitle: `Visualisasi Edukasi • ${subject}`,
        topic: concept,
        subject,
      });

      const savedAt = nowFn();
      const inputTokens =
        typeof response.usageMetadata?.promptTokenCount === 'number'
          ? response.usageMetadata.promptTokenCount
          : Math.max(1, Math.ceil(userPrompt.length / 4));
      const outputTokens =
        typeof response.usageMetadata?.candidatesTokenCount === 'number'
          ? response.usageMetadata.candidatesTokenCount
          : Math.max(1, Math.ceil(rawText.length / 4));

      const updated = await recordGeminiSuccessUsage(
        inputTokens,
        outputTokens,
        0,
        savedAt,
        storePath,
      );

      const ttlMs = options?.cacheTtlMs ?? MPI_CACHE_TTL_MS;
      pruneCaches(savedAt);
      if (serverVectorCache.size >= MAX_VECTOR_SERVER_CACHE) {
        const oldest = serverVectorCache.keys().next().value;
        if (oldest) serverVectorCache.delete(oldest);
      }
      serverVectorCache.set(cacheKey, {
        scene,
        model: modelCheck.model,
        createdAt: savedAt,
        expiresAt: savedAt + ttlMs,
      });

      return {
        status: 200,
        payload: {
          vectorScene: scene,
          model: modelCheck.model,
          cached: false,
          usage: { inputTokens, outputTokens },
          monitor: buildMpiMonitorSnapshot(
            updated.state,
            updated.persistenceMode,
            savedAt,
            options,
          ),
        },
      };
    } catch (err) {
      if (isPreApiNetworkFailure(err)) {
        await releaseReservedGeminiSlot(callTs, nowFn(), storePath);
      }
      const { status, errorCode, message, retryDelaySec } = extractMpiErrorDetails(
        err,
        modelCheck.model,
      );
      if (status === 429) {
        await markGoogleQuotaExhausted(retryDelaySec, nowFn(), storePath);
      }
      return {
        status,
        payload: {
          errorCode,
          error: message,
          monitor: await getMpiMonitorSnapshot(nowFn(), options),
        },
      };
    }
  })();

  if (!forceRefresh) {
    inFlightMpiTasks.set(cacheKey, taskPromise);
  }
  try {
    return await taskPromise;
  } finally {
    inFlightMpiTasks.delete(cacheKey);
  }
}

export function getFullFreeTierAuditReport(
  ttsDailyLimit?: number,
  mpiDailyLimit?: number,
): FreeTierAuditReport {
  return buildFreeTierAuditReport(
    ttsDailyLimit ?? 8,
    mpiDailyLimit ?? DEFAULT_MPI_DAILY_LIMIT,
  );
}
