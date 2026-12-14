import type {
  GenerateContentParameters,
  GoogleGenAI as GoogleGenAIClient,
} from '@google/genai';
import {
  TTS_DEFAULT_MODEL,
  type TtsUsageMonitorSnapshot,
  buildTtsCacheKey,
  parseRetryDelaySeconds,
  validateTtsRequestBody,
} from './ttsVoices.ts';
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
import {
  type TtsConversionStatus,
  type TtsDiagnosticSnapshot,
  type TtsDiagnosticSource,
  normalizeServerTtsAudio,
} from './ttsAudioUtils.ts';

export const TTS_MODEL = TTS_DEFAULT_MODEL;
export const SERVER_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
export const DEFAULT_DAILY_REQUEST_LIMIT = 100;
const MAX_SERVER_AUDIO_CACHE = 50;

// Estimasi biaya per 1 juta token untuk pemantauan anggaran (USD)
const INPUT_COST_PER_1M_USD = 0.5;
const OUTPUT_AUDIO_COST_PER_1M_USD = 12.0;

export interface TtsGeneratorClient {
  models: {
    generateContent: (params: GenerateContentParameters) => Promise<{
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { data?: string; mimeType?: string };
          }>;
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

export interface SynthesizeSpeechOptions {
  client?: TtsGeneratorClient | null;
  now?: () => number;
  cacheTtlMs?: number;
  dailyRequestLimit?: number;
  dailySpendCapUsd?: number;
  rpmLimit?: number;
  quotaStorePath?: string;
}

let cachedTtsAi: GoogleGenAIClient | null = null;
let cachedApiKey: string | undefined;

interface CachedServerAudio {
  audioBuffer: Buffer;
  mimeType: string;
  sourceMimeType: string;
  conversionStatus: TtsConversionStatus;
  sampleRate: number | null;
  channels: number | null;
  bitsPerSample: number | null;
  durationSec: number | null;
  createdAt: number;
  expiresAt: number;
  inputTokens: number;
  outputTokens: number;
}

const serverAudioCache = new Map<string, CachedServerAudio>();
const inFlightSyntheses = new Map<
  string,
  Promise<{ status: number; payload: Record<string, unknown>; binaryBuffer?: Buffer }>
>();

function getConfiguredDailyRequestLimit(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return Math.floor(override);
  }
  const envVal = Number(process.env.TTS_DAILY_REQUEST_LIMIT);
  return Number.isFinite(envVal) && envVal > 0
    ? Math.floor(envVal)
    : DEFAULT_DAILY_REQUEST_LIMIT;
}

function getConfiguredDailySpendCap(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return override;
  }
  const envVal = Number(process.env.TTS_DAILY_SPEND_CAP_USD);
  return Number.isFinite(envVal) && envVal > 0 ? envVal : 2.0;
}

function getConfiguredRpmLimit(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return Math.floor(override);
  }
  const envVal = Number(process.env.TTS_RPM_LIMIT);
  return Number.isFinite(envVal) && envVal > 0 ? Math.floor(envVal) : 30;
}

function pruneExpiredServerCache(nowMs: number) {
  for (const [k, entry] of serverAudioCache.entries()) {
    if (entry.expiresAt <= nowMs) {
      serverAudioCache.delete(k);
    }
  }
}

function buildMonitorSnapshotFromState(
  state: PersistentQuotaState,
  persistenceMode: 'file_atomic' | 'tmp_atomic',
  nowMs: number,
  options?: Pick<
    SynthesizeSpeechOptions,
    'dailyRequestLimit' | 'dailySpendCapUsd' | 'rpmLimit'
  >,
): TtsUsageMonitorSnapshot {
  pruneExpiredServerCache(nowMs);
  const dailyRequestLimit = getConfiguredDailyRequestLimit(options?.dailyRequestLimit);
  return {
    totalRequests: state.totalRequests,
    geminiApiCalls: state.geminiApiCalls,
    dailyRequestLimit,
    remainingDailyRequests: Math.max(0, dailyRequestLimit - state.geminiApiCalls),
    serverCacheHits: state.serverCacheHits,
    deduplicatedHits: state.deduplicatedHits,
    inputTokens: state.inputTokens,
    outputTokens: state.outputTokens,
    estimatedCostUsd: Number(state.estimatedCostUsd.toFixed(6)),
    dailySpendCapUsd: getConfiguredDailySpendCap(options?.dailySpendCapUsd),
    rpmLimit: getConfiguredRpmLimit(options?.rpmLimit),
    activeServerCacheEntries: serverAudioCache.size,
    googleQuotaState: state.googleQuotaState,
    googleResetHintSeconds: state.googleResetHintSeconds,
    persistenceMode,
  };
}

export async function getTtsMonitorSnapshot(
  nowMs = Date.now(),
  options?: Pick<
    SynthesizeSpeechOptions,
    'dailyRequestLimit' | 'dailySpendCapUsd' | 'rpmLimit' | 'quotaStorePath'
  >,
): Promise<TtsUsageMonitorSnapshot> {
  const { state, persistenceMode } = await readQuotaState(
    nowMs,
    options?.quotaStorePath,
  );
  return buildMonitorSnapshotFromState(state, persistenceMode, nowMs, options);
}

export async function resetServerTtsStateForTesting(storePath?: string) {
  serverAudioCache.clear();
  inFlightSyntheses.clear();
  await resetQuotaStoreFile(storePath);
}

function getCachedAudio(key: string, nowMs: number): CachedServerAudio | undefined {
  const hit = serverAudioCache.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt <= nowMs) {
    serverAudioCache.delete(key);
    return undefined;
  }
  serverAudioCache.delete(key);
  serverAudioCache.set(key, hit);
  return hit;
}

function setCachedAudio(key: string, value: CachedServerAudio, nowMs: number) {
  pruneExpiredServerCache(nowMs);
  if (serverAudioCache.has(key)) {
    serverAudioCache.delete(key);
  } else if (serverAudioCache.size >= MAX_SERVER_AUDIO_CACHE) {
    const oldestKey = serverAudioCache.keys().next().value;
    if (oldestKey) serverAudioCache.delete(oldestKey);
  }
  serverAudioCache.set(key, value);
}

export function estimateTtsCostUsd(
  inputTokens: number,
  outputTokens: number,
): number {
  const inCost = (Math.max(0, inputTokens) / 1_000_000) * INPUT_COST_PER_1M_USD;
  const outCost =
    (Math.max(0, outputTokens) / 1_000_000) * OUTPUT_AUDIO_COST_PER_1M_USD;
  return Number((inCost + outCost).toFixed(6));
}

export function sanitizeAndValidateGeminiApiKey(rawKey: string | undefined):
  | { ok: true; apiKey: string }
  | { ok: false; status: number; errorCode: string; error: string } {
  let cleaned = (rawKey || '').trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (!cleaned) {
    return {
      ok: false,
      status: 500,
      errorCode: 'MISSING_API_KEY',
      error:
        'GEMINI_API_KEY belum diatur di server. Tambahkan GEMINI_API_KEY di Settings > Secrets atau Environment Variables hosting.',
    };
  }

  if (/[\u2022*…]/.test(cleaned)) {
    return {
      ok: false,
      status: 400,
      errorCode: 'API_KEY_MASKED',
      error:
        'API Key Gemini di server masih tersensor (mengandung simbol titik "•" atau bintang), sehingga sistem menolaknya sebelum menghubungi Google. Salin ulang GEMINI_API_KEY asli yang lengkap (umumnya diawali "AIza...") lalu simpan di Settings > Secrets atau Environment Variables hosting.',
    };
  }

  for (let i = 0; i < cleaned.length; i++) {
    const code = cleaned.charCodeAt(i);
    if (code <= 32 || code > 255) {
      return {
        ok: false,
        status: 400,
        errorCode: 'API_KEY_INVALID_FORMAT',
        error:
          'Format GEMINI_API_KEY di server mengandung spasi atau karakter khusus tidak valid. Pastikan Anda menyalin API Key Gemini asli yang lengkap tanpa spasi atau simbol tersembunyi.',
      };
    }
  }

  return { ok: true, apiKey: cleaned };
}

async function getTtsAiClient(): Promise<GoogleGenAIClient | null> {
  const keyCheck = sanitizeAndValidateGeminiApiKey(process.env.GEMINI_API_KEY);
  if (!keyCheck.ok) return null;
  const apiKey = keyCheck.apiKey;
  if (!cachedTtsAi || cachedApiKey !== apiKey) {
    const { GoogleGenAI } = await import('@google/genai');
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedTtsAi;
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
    msg.includes('greater than 255') ||
    msg.includes('api key is missing')
  );
}

function extractErrorDetails(
  err: unknown,
  requestedModel: string = TTS_MODEL,
): {
  status: number;
  errorCode: string;
  message: string;
  retryDelaySec: number | null;
} {
  const errObj = err as { status?: number; code?: number; message?: string } | undefined;
  const rawMessage = errObj?.message || 'Terjadi kesalahan saat memproses suara AI.';
  const status =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
        ? errObj.code
        : 500;

  if (
    rawMessage.includes('ByteString') ||
    rawMessage.includes('greater than 255')
  ) {
    return {
      status: 400,
      errorCode: 'API_KEY_INVALID_FORMAT',
      message:
        'API Key Gemini (atau header koneksi ke Google) masih tersensor atau mengandung karakter tidak valid (seperti "•"). Salin ulang GEMINI_API_KEY asli yang lengkap di Settings > Secrets atau Environment Variables hosting.',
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
        'API Key Gemini tidak valid. Periksa pengaturan GEMINI_API_KEY di panel Settings > Secrets atau Environment Variables.',
      retryDelaySec: null,
    };
  }
  if (rawMessage.includes('PERMISSION_DENIED') || status === 403) {
    return {
      status: 403,
      errorCode: 'PERMISSION_DENIED',
      message:
        'Akses Gemini API ditolak (403). Periksa izin proyek Google AI Studio dan GEMINI_API_KEY di Settings > Secrets.',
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
      message: `Kuota Gemini Free Tier sedang habis. Silakan coba kembali setelah kuota tersedia.${waitHint}`,
      retryDelaySec,
    };
  }
  if (rawMessage.includes('UNAVAILABLE') || status === 503) {
    return {
      status: 503,
      errorCode: 'SERVICE_UNAVAILABLE',
      message:
        'Layanan Gemini Neural TTS sedang padat sementara (503). Silakan tunggu beberapa detik lalu klik Coba Lagi.',
      retryDelaySec: null,
    };
  }
  if (rawMessage.includes('NOT_FOUND') || status === 404) {
    return {
      status: 404,
      errorCode: 'MODEL_NOT_FOUND',
      message: `Model suara (${requestedModel}) tidak ditemukan atau belum tersedia untuk endpoint ini.`,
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

async function generateNaturalSpeechWithRetry(
  client: TtsGeneratorClient,
  model: string,
  text: string,
  voiceName: string,
  styleInstruction: string,
  maxAttempts = 2,
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: styleInstruction,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName,
              },
            },
          },
        },
      });
      return response;
    } catch (err) {
      lastError = err;
      const errObj = err as { status?: number; code?: number; message?: string } | undefined;
      const status =
        typeof errObj?.status === 'number'
          ? errObj.status
          : typeof errObj?.code === 'number'
            ? errObj.code
            : 500;
      // Penting: Jangan pernah retry pada HTTP 429 (RESOURCE_EXHAUSTED) atau 4xx lainnya
      const isTransientServerError = status >= 500 && status < 600;
      if (!isTransientServerError || attempt >= maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
  throw lastError;
}

function buildServerDiagnostics(params: {
  hasValidApiKey: boolean;
  activeModel: string;
  monitor: TtsUsageMonitorSnapshot;
  httpStatus: number;
  errorCode: string | null;
  requestDurationMs: number;
  conversionStatus: TtsConversionStatus;
  sourceMimeType: string | null;
  outputMimeType: string | null;
  sampleRate: number | null;
  channels: number | null;
  bitsPerSample: number | null;
  durationSec: number | null;
  byteLength: number | null;
  source: TtsDiagnosticSource;
  timestamp: number;
}): TtsDiagnosticSnapshot {
  return {
    backendOk: true,
    hasValidApiKey: params.hasValidApiKey,
    activeModel: params.activeModel,
    quotaState: params.monitor.googleQuotaState,
    httpStatus: params.httpStatus,
    errorCode: params.errorCode,
    requestDurationMs: Math.max(0, Math.round(params.requestDurationMs)),
    conversionStatus: params.conversionStatus,
    sourceMimeType: params.sourceMimeType,
    outputMimeType: params.outputMimeType,
    sampleRate: params.sampleRate,
    channels: params.channels,
    bitsPerSample: params.bitsPerSample,
    durationSec: params.durationSec,
    byteLength: params.byteLength,
    playbackStatus: params.httpStatus === 200 ? 'ready' : 'api_error',
    source: params.source,
    timestamp: params.timestamp,
  };
}

export async function synthesizeSpeech(
  rawBody: unknown,
  options?: SynthesizeSpeechOptions,
): Promise<{
  status: number;
  payload: Record<string, unknown>;
  binaryBuffer?: Buffer;
}> {
  const wantsBinary =
    Boolean(rawBody && typeof rawBody === 'object') &&
    (rawBody as Record<string, unknown>).responseFormat === 'binary';
  const nowFn = options?.now || (() => Date.now());
  const requestStartMs = Date.now();
  const nowMs = nowFn();
  const storePath = options?.quotaStorePath;

  const arrival = await recordRequestArrival(nowMs, storePath);
  const requestedModel =
    rawBody && typeof rawBody === 'object' && typeof (rawBody as Record<string, unknown>).model === 'string'
      ? String((rawBody as Record<string, unknown>).model)
      : TTS_MODEL;

  // Validasi API key dan input diperiksa SEBELUM menyentuh kuota Gemini (gagal sebelum Gemini tidak dihitung)
  const hasOverrideClient = Boolean(options && 'client' in options);
  const overrideClient = hasOverrideClient ? options?.client : undefined;
  const serverHasValidKey = hasOverrideClient
    ? Boolean(overrideClient)
    : sanitizeAndValidateGeminiApiKey(process.env.GEMINI_API_KEY).ok;

  if (hasOverrideClient && !overrideClient) {
    const monitor = buildMonitorSnapshotFromState(
      arrival.state,
      arrival.persistenceMode,
      nowMs,
      options,
    );
    return {
      status: 500,
      payload: {
        errorCode: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY belum diatur di server. Tambahkan GEMINI_API_KEY di Settings > Secrets atau Environment Variables hosting.',
        monitor,
        diagnostics: buildServerDiagnostics({
          hasValidApiKey: false,
          activeModel: requestedModel,
          monitor,
          httpStatus: 500,
          errorCode: 'MISSING_API_KEY',
          requestDurationMs: Date.now() - requestStartMs,
          conversionStatus: 'error',
          sourceMimeType: null,
          outputMimeType: null,
          sampleRate: null,
          channels: null,
          bitsPerSample: null,
          durationSec: null,
          byteLength: null,
          source: 'error',
          timestamp: nowMs,
        }),
      },
    };
  }
  if (!hasOverrideClient) {
    const keyCheck = sanitizeAndValidateGeminiApiKey(process.env.GEMINI_API_KEY);
    if (!keyCheck.ok) {
      const monitor = buildMonitorSnapshotFromState(
        arrival.state,
        arrival.persistenceMode,
        nowMs,
        options,
      );
      return {
        status: keyCheck.status,
        payload: {
          errorCode: keyCheck.errorCode,
          error: keyCheck.error,
          monitor,
          diagnostics: buildServerDiagnostics({
            hasValidApiKey: false,
            activeModel: requestedModel,
            monitor,
            httpStatus: keyCheck.status,
            errorCode: keyCheck.errorCode,
            requestDurationMs: Date.now() - requestStartMs,
            conversionStatus: 'error',
            sourceMimeType: null,
            outputMimeType: null,
            sampleRate: null,
            channels: null,
            bitsPerSample: null,
            durationSec: null,
            byteLength: null,
            source: 'error',
            timestamp: nowMs,
          }),
        },
      };
    }
  }

  const validation = validateTtsRequestBody(rawBody);
  if (!validation.ok) {
    const monitor = buildMonitorSnapshotFromState(
      arrival.state,
      arrival.persistenceMode,
      nowMs,
      options,
    );
    const errStatus = validation.status ?? 400;
    const errCode = validation.errorCode ?? 'VALIDATION_ERROR';
    return {
      status: errStatus,
      payload: {
        errorCode: errCode,
        error: validation.error,
        monitor,
        diagnostics: buildServerDiagnostics({
          hasValidApiKey: serverHasValidKey,
          activeModel: requestedModel,
          monitor,
          httpStatus: errStatus,
          errorCode: errCode,
          requestDurationMs: Date.now() - requestStartMs,
          conversionStatus: 'error',
          sourceMimeType: null,
          outputMimeType: null,
          sampleRate: null,
          channels: null,
          bitsPerSample: null,
          durationSec: null,
          byteLength: null,
          source: 'error',
          timestamp: nowMs,
        }),
      },
    };
  }

  const {
    text,
    voiceName,
    styleKey,
    expressionLevel,
    language,
    model,
    promptVersion,
    forceRefresh,
    isPublicContent,
    styleInstruction,
  } = validation.data;

  const cacheKey = buildTtsCacheKey({
    text,
    model,
    language,
    voiceName,
    styleKey,
    expressionLevel,
    promptVersion,
  });

  // 1. Server Cache check (hanya lintas pengguna untuk konten publik)
  if (isPublicContent && !forceRefresh) {
    const cached = getCachedAudio(cacheKey, nowMs);
    if (cached) {
      const hitRecord = await recordCacheOrDedupeHit('cache', nowMs, storePath);
      const monitor = buildMonitorSnapshotFromState(
        hitRecord.state,
        hitRecord.persistenceMode,
        nowMs,
        options,
      );
      const diagnostics = buildServerDiagnostics({
        hasValidApiKey: serverHasValidKey,
        activeModel: model,
        monitor,
        httpStatus: 200,
        errorCode: null,
        requestDurationMs: Date.now() - requestStartMs,
        conversionStatus: cached.conversionStatus,
        sourceMimeType: cached.sourceMimeType,
        outputMimeType: cached.mimeType,
        sampleRate: cached.sampleRate,
        channels: cached.channels,
        bitsPerSample: cached.bitsPerSample,
        durationSec: cached.durationSec,
        byteLength: cached.audioBuffer.byteLength,
        source: 'server_cache',
        timestamp: nowMs,
      });
      return {
        status: 200,
        binaryBuffer: wantsBinary ? cached.audioBuffer : undefined,
        payload: {
          ...(wantsBinary
            ? {}
            : { audioBase64: cached.audioBuffer.toString('base64') }),
          mimeType: cached.mimeType,
          voiceName,
          model,
          promptVersion,
          cached: true,
          monitor,
          diagnostics,
        },
      };
    }
  }

  // 2. In-flight Request Deduplication (2 permintaan bersamaan hanya 1 panggilan Gemini)
  // Catatan: isolasi key dedupe privat agar konten privat tetap terpisah dari publik
  const dedupeKey = isPublicContent ? `pub::${cacheKey}` : `priv::${cacheKey}`;
  if (!forceRefresh) {
    const existingFlight = inFlightSyntheses.get(dedupeKey);
    if (existingFlight) {
      const sharedResult = await existingFlight;
      const dedupeRecord = await recordCacheOrDedupeHit(
        'dedupe',
        nowFn(),
        storePath,
      );
      const monitor = buildMonitorSnapshotFromState(
        dedupeRecord.state,
        dedupeRecord.persistenceMode,
        nowFn(),
        options,
      );
      const sharedDiag = sharedResult.payload.diagnostics as
        | TtsDiagnosticSnapshot
        | undefined;
      const diagnostics = sharedDiag
        ? {
            ...sharedDiag,
            source: (sharedResult.status === 200
              ? 'deduplicated'
              : 'error') as TtsDiagnosticSource,
            requestDurationMs: Date.now() - requestStartMs,
            monitor: undefined,
          }
        : undefined;
      if (wantsBinary && sharedResult.binaryBuffer) {
        return {
          status: sharedResult.status,
          binaryBuffer: sharedResult.binaryBuffer,
          payload: {
            mimeType: sharedResult.payload.mimeType,
            voiceName: sharedResult.payload.voiceName,
            model: sharedResult.payload.model,
            promptVersion: sharedResult.payload.promptVersion,
            deduplicated: sharedResult.status === 200,
            monitor,
            diagnostics,
          },
        };
      }
      return {
        status: sharedResult.status,
        payload: {
          ...sharedResult.payload,
          ...(sharedResult.binaryBuffer && !sharedResult.payload.audioBase64
            ? { audioBase64: sharedResult.binaryBuffer.toString('base64') }
            : {}),
          deduplicated: sharedResult.status === 200,
          monitor,
          diagnostics,
        },
      };
    }
  }

  // 3. Atomic Daily Guard Reservation (maks ${DEFAULT_DAILY_REQUEST_LIMIT} panggilan baru/hari, mencakup Force Refresh)
  const dailyRequestLimit = getConfiguredDailyRequestLimit(
    options?.dailyRequestLimit,
  );
  const dailySpendCapUsd = getConfiguredDailySpendCap(options?.dailySpendCapUsd);
  const rpmLimit = getConfiguredRpmLimit(options?.rpmLimit);

  const flightPromise = (async (): Promise<{
    status: number;
    payload: Record<string, unknown>;
    binaryBuffer?: Buffer;
  }> => {
    const callTs = nowFn();
    const reservation = await reserveDailyGeminiSlot(
      callTs,
      { dailyRequestLimit, dailySpendCapUsd, rpmLimit },
      storePath,
    );

    if (!reservation.allowed) {
      const monitor = buildMonitorSnapshotFromState(
        reservation.state,
        reservation.persistenceMode,
        callTs,
        options,
      );
      const code =
        reservation.reason === 'APP_DAILY_LIMIT_REACHED'
          ? 'APP_DAILY_LIMIT_REACHED'
          : reservation.reason === 'APP_SPEND_CAP_REACHED'
            ? 'APP_SPEND_CAP_REACHED'
            : 'APP_RPM_LIMIT';
      const errorMessage =
        reservation.reason === 'APP_DAILY_LIMIT_REACHED'
          ? `Batas penggunaan harian aplikasi tercapai (maksimal ${dailyRequestLimit} permintaan Gemini baru/hari untuk melindungi kuota Free Tier). Anda masih dapat memutar ulang audio dari Pustaka Audio / Cache.`
          : reservation.reason === 'APP_SPEND_CAP_REACHED'
            ? `Batas pengaman pengeluaran harian aplikasi ($${dailySpendCapUsd.toFixed(2)} USD) telah tercapai.`
            : `Perlindungan laju permintaan aktif (maksimal ${rpmLimit} panggilan Gemini/menit). Tunggu sebentar lalu klik Coba Lagi.`;

      return {
        status: 429,
        payload: {
          errorCode: code,
          error: errorMessage,
          monitor,
          diagnostics: buildServerDiagnostics({
            hasValidApiKey: serverHasValidKey,
            activeModel: model,
            monitor,
            httpStatus: 429,
            errorCode: code,
            requestDurationMs: Date.now() - requestStartMs,
            conversionStatus: 'error',
            sourceMimeType: null,
            outputMimeType: null,
            sampleRate: null,
            channels: null,
            bitsPerSample: null,
            durationSec: null,
            byteLength: null,
            source: 'error',
            timestamp: callTs,
          }),
        },
      };
    }

    try {
      const activeClient = hasOverrideClient
        ? overrideClient!
        : await getTtsAiClient();
      if (!activeClient) {
        await releaseReservedGeminiSlot(callTs, nowFn(), storePath);
        const monitor = await getTtsMonitorSnapshot(nowFn(), options);
        return {
          status: 500,
          payload: {
            errorCode: 'MISSING_API_KEY',
            error:
              'GEMINI_API_KEY belum diatur di server. Tambahkan GEMINI_API_KEY di Settings > Secrets atau Vercel Environment Variables.',
            monitor,
            diagnostics: buildServerDiagnostics({
              hasValidApiKey: false,
              activeModel: model,
              monitor,
              httpStatus: 500,
              errorCode: 'MISSING_API_KEY',
              requestDurationMs: Date.now() - requestStartMs,
              conversionStatus: 'error',
              sourceMimeType: null,
              outputMimeType: null,
              sampleRate: null,
              channels: null,
              bitsPerSample: null,
              durationSec: null,
              byteLength: null,
              source: 'error',
              timestamp: nowFn(),
            }),
          },
        };
      }

      const geminiStartMs = Date.now();
      const response = await generateNaturalSpeechWithRetry(
        activeClient,
        model,
        text,
        voiceName,
        styleInstruction,
      );
      const geminiLatencyMs = Date.now() - geminiStartMs;

      const parts = response.candidates?.[0]?.content?.parts || [];
      const inlinePart = parts.find((p) => Boolean(p.inlineData?.data));
      const inlineData = inlinePart?.inlineData;
      const base64Audio = inlineData?.data;
      const rawMimeType = inlineData?.mimeType || 'audio/wav';

      if (!base64Audio) {
        const monitor = await getTtsMonitorSnapshot(nowFn(), options);
        return {
          status: 502,
          payload: {
            errorCode: 'EMPTY_AUDIO_RESPONSE',
            error: 'Server suara AI tidak mengembalikan data audio. Silakan klik Coba Lagi.',
            monitor,
            diagnostics: buildServerDiagnostics({
              hasValidApiKey: serverHasValidKey,
              activeModel: model,
              monitor,
              httpStatus: 502,
              errorCode: 'EMPTY_AUDIO_RESPONSE',
              requestDurationMs: geminiLatencyMs,
              conversionStatus: 'error',
              sourceMimeType: rawMimeType,
              outputMimeType: null,
              sampleRate: null,
              channels: null,
              bitsPerSample: null,
              durationSec: null,
              byteLength: 0,
              source: 'error',
              timestamp: nowFn(),
            }),
          },
        };
      }

      const rawBuffer = Buffer.from(base64Audio, 'base64');
      const normalized = normalizeServerTtsAudio(rawBuffer, rawMimeType);
      const audioBuffer = Buffer.from(
        normalized.audioBytes.buffer,
        normalized.audioBytes.byteOffset,
        normalized.audioBytes.byteLength,
      );
      const mimeType = normalized.mimeType;

      const usageMeta = response.usageMetadata;
      const inputTokens =
        typeof usageMeta?.promptTokenCount === 'number'
          ? usageMeta.promptTokenCount
          : Math.max(1, Math.ceil((text.length + styleInstruction.length) / 4));
      const outputTokens =
        typeof usageMeta?.candidatesTokenCount === 'number'
          ? usageMeta.candidatesTokenCount
          : Math.max(1, Math.ceil(base64Audio.length / 100));

      const costUsd = estimateTtsCostUsd(inputTokens, outputTokens);
      const savedAt = nowFn();

      const updated = await recordGeminiSuccessUsage(
        inputTokens,
        outputTokens,
        costUsd,
        savedAt,
        storePath,
      );

      const ttlMs = options?.cacheTtlMs ?? SERVER_CACHE_TTL_MS;
      if (isPublicContent) {
        setCachedAudio(
          cacheKey,
          {
            audioBuffer,
            mimeType,
            sourceMimeType: rawMimeType,
            conversionStatus: normalized.conversionStatus,
            sampleRate: normalized.sampleRate,
            channels: normalized.channels,
            bitsPerSample: normalized.bitsPerSample,
            durationSec: normalized.durationSec,
            createdAt: savedAt,
            expiresAt: savedAt + ttlMs,
            inputTokens,
            outputTokens,
          },
          savedAt,
        );
      }

      const monitor = buildMonitorSnapshotFromState(
        updated.state,
        updated.persistenceMode,
        savedAt,
        options,
      );
      const diagnostics = buildServerDiagnostics({
        hasValidApiKey: serverHasValidKey,
        activeModel: model,
        monitor,
        httpStatus: 200,
        errorCode: null,
        requestDurationMs: geminiLatencyMs,
        conversionStatus: normalized.conversionStatus,
        sourceMimeType: rawMimeType,
        outputMimeType: mimeType,
        sampleRate: normalized.sampleRate,
        channels: normalized.channels,
        bitsPerSample: normalized.bitsPerSample,
        durationSec: normalized.durationSec,
        byteLength: audioBuffer.byteLength,
        source: 'gemini_api',
        timestamp: savedAt,
      });

      return {
        status: 200,
        binaryBuffer: audioBuffer,
        payload: {
          mimeType,
          voiceName,
          model,
          promptVersion,
          cached: false,
          usage: { inputTokens, outputTokens },
          monitor,
          diagnostics,
        },
      };
    } catch (err) {
      // Permintaan yang gagal sebelum mencapai Gemini (error jaringan lokal) dikembalikan slotnya
      if (isPreApiNetworkFailure(err)) {
        await releaseReservedGeminiSlot(callTs, nowFn(), storePath);
      }

      const { status, errorCode, message, retryDelaySec } = extractErrorDetails(
        err,
        model,
      );
      if (status === 429) {
        await markGoogleQuotaExhausted(retryDelaySec, nowFn(), storePath);
      } else if (status >= 500 && status !== 503) {
        console.error('Gemini TTS generation error:', err);
      }

      const monitor = await getTtsMonitorSnapshot(nowFn(), options);
      const ts = nowFn();
      return {
        status,
        payload: {
          errorCode,
          error: message,
          monitor,
          diagnostics: buildServerDiagnostics({
            hasValidApiKey:
              errorCode === 'API_KEY_INVALID' ||
              errorCode === 'API_KEY_INVALID_FORMAT' ||
              errorCode === 'API_KEY_MASKED' ||
              errorCode === 'MISSING_API_KEY'
                ? false
                : serverHasValidKey,
            activeModel: model,
            monitor,
            httpStatus: status,
            errorCode,
            requestDurationMs: Date.now() - requestStartMs,
            conversionStatus: 'error',
            sourceMimeType: null,
            outputMimeType: null,
            sampleRate: null,
            channels: null,
            bitsPerSample: null,
            durationSec: null,
            byteLength: null,
            source: 'error',
            timestamp: ts,
          }),
        },
      };
    }
  })();

  inFlightSyntheses.set(dedupeKey, flightPromise);
  try {
    const resolved = await flightPromise;
    if (resolved.status === 200 && resolved.binaryBuffer) {
      if (wantsBinary) {
        return {
          status: 200,
          binaryBuffer: resolved.binaryBuffer,
          payload: resolved.payload,
        };
      }
      return {
        status: 200,
        payload: {
          ...resolved.payload,
          audioBase64: resolved.binaryBuffer.toString('base64'),
        },
      };
    }
    return { status: resolved.status, payload: resolved.payload };
  } finally {
    inFlightSyntheses.delete(dedupeKey);
  }
}
