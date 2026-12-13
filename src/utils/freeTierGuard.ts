export const FREE_TIER_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
] as const;

export const FREE_TIER_TEXT_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
] as const;

export const BLOCKED_PAID_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
  'gemini-2.5-flash-image',
  'gemini-2.0-flash-preview-image-generation',
  'gemini-nano-banana-3',
  'imagen-3.0-generate-002',
  'imagen-3.0-fast-generate-001',
  'imagen-4.0-generate-001',
  'imagen-4.0-ultra-generate-001',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-3-clip-preview',
  'lyria-3-pro-preview',
] as const;

const BLOCKED_PATTERN =
  /(imagen|image|banana|nano[-_]?banana|veo|lyria|carbon|neon|argon|omni|genie)/i;

export type FreeTierTtsModel = (typeof FREE_TIER_TTS_MODELS)[number];
export type FreeTierTextModel = (typeof FREE_TIER_TEXT_MODELS)[number];

const ALLOWED_TTS_SET = new Set<string>(FREE_TIER_TTS_MODELS);
const ALLOWED_TEXT_SET = new Set<string>(FREE_TIER_TEXT_MODELS);
const BLOCKED_PAID_SET = new Set<string>(BLOCKED_PAID_MODELS);

export interface ModelValidationResult<T extends string> {
  ok: true;
  model: T;
}

export interface ModelValidationError {
  ok: false;
  status: 403;
  errorCode: 'MODEL_NOT_ALLOWED_PAID_GUARD';
  error: string;
}

export function assertFreeTierModelAllowed(
  requestedModel: unknown,
  kind: 'tts',
): ModelValidationResult<FreeTierTtsModel> | ModelValidationError;
export function assertFreeTierModelAllowed(
  requestedModel: unknown,
  kind: 'text',
): ModelValidationResult<FreeTierTextModel> | ModelValidationError;
export function assertFreeTierModelAllowed(
  requestedModel: unknown,
  kind: 'image',
): ModelValidationError;
export function assertFreeTierModelAllowed(
  requestedModel: unknown,
  kind: 'tts' | 'text' | 'image',
):
  | ModelValidationResult<FreeTierTtsModel | FreeTierTextModel>
  | ModelValidationError {
  if (kind === 'image') {
    return {
      ok: false,
      status: 403,
      errorCode: 'MODEL_NOT_ALLOWED_PAID_GUARD',
      error:
        'HARD FREE MODE: Pemanggilan API generasi gambar berbayar (Nano Banana / Imagen / Gemini Image) diblokir total. Gunakan AI Vector Illustration Engine lokal.',
    };
  }

  const raw = typeof requestedModel === 'string' ? requestedModel.trim() : '';
  const defaultModel: FreeTierTtsModel | FreeTierTextModel =
    kind === 'tts' ? 'gemini-3.8-flash-lite-tts' : 'gemini-4-hydrogen';

  if (!raw) {
    return { ok: true, model: defaultModel };
  }

  if (BLOCKED_PAID_SET.has(raw) || BLOCKED_PATTERN.test(raw)) {
    return {
      ok: false,
      status: 403,
      errorCode: 'MODEL_NOT_ALLOWED_PAID_GUARD',
      error: `HARD FREE MODE: Model '${raw}' diblokir karena termasuk model berbayar / generasi gambar yang tidak diizinkan. Gunakan model Free Tier resmi saja.`,
    };
  }

  if (kind === 'tts' && ALLOWED_TTS_SET.has(raw)) {
    return { ok: true, model: raw as FreeTierTtsModel };
  }

  if (kind === 'text' && ALLOWED_TEXT_SET.has(raw)) {
    return { ok: true, model: raw as FreeTierTextModel };
  }

  return {
    ok: false,
    status: 403,
    errorCode: 'MODEL_NOT_ALLOWED_PAID_GUARD',
    error: `HARD FREE MODE: Model '${raw}' tidak termasuk daftar putih Free Tier resmi EduZone (${
      kind === 'tts'
        ? FREE_TIER_TTS_MODELS.join(', ')
        : FREE_TIER_TEXT_MODELS.join(', ')
    }). Sistem menghentikan panggilan untuk mencegah biaya.`,
  };
}

export interface FreeTierAuditEntry {
  capability: string;
  model: string;
  tierStatus: 'free_tier_allowed' | 'local_zero_cost' | 'blocked_paid';
  billingRequired: boolean;
  notes: string;
}

export interface FreeTierAuditReport {
  hardFreeMode: true;
  zeroPaidApiMode: true;
  cloudBillingEnabled: false;
  paidFallbackEnabled: false;
  models: FreeTierAuditEntry[];
  blockedModels: readonly string[];
  quotaEstimate: {
    ttsDailyLimit: number;
    mpiAndVectorDailyLimit: number;
    quotaIndicatorMeaning: string;
    officialGoogleLimitsNote: string;
    typicalFullMpiCalls: string;
    cacheSavingsNote: string;
  };
}

export function buildFreeTierAuditReport(
  ttsDailyLimit = 25,
  mpiAndVectorDailyLimit = 15,
): FreeTierAuditReport {
  return {
    hardFreeMode: true,
    zeroPaidApiMode: true,
    cloudBillingEnabled: false,
    paidFallbackEnabled: false,
    models: [
      {
        capability: 'Narasi Suara Neural (Utama)',
        model: 'gemini-3.8-flash-lite-tts',
        tierStatus: 'free_tier_allowed',
        billingRequired: false,
        notes: 'Utama untuk narasi MPI (WAV 24kHz) via v1beta dengan cache biner IndexedDB + deduplikasi.',
      },
      {
        capability: 'Narasi Suara Neural (Alternatif)',
        model: 'gemini-3.8-flash-tts',
        tierStatus: 'free_tier_allowed',
        billingRequired: false,
        notes: 'Alternatif untuk intonasi ekspresif / storytelling dalam batas Free Tier.',
      },
      {
        capability: 'Generator Materi MPI & Adegan Vektor (Utama)',
        model: 'gemini-4-hydrogen',
        tierStatus: 'free_tier_allowed',
        billingRequired: false,
        notes: 'Diizinkan di Free Tier (apiVersion v1beta) dengan batas RPM/RPD proyek AI Studio.',
      },
      {
        capability: 'Generator Materi MPI & Adegan Vektor (Alternatif Ringan)',
        model: 'gemini-3.5-flash-lite',
        tierStatus: 'free_tier_allowed',
        billingRequired: false,
        notes: 'Model Flash-Lite berjejak token paling ringan & cepat di Free Tier jika batas gemini-4-hydrogen padat.',
      },
      {
        capability: 'Renderer Ilustrasi 3D Default (Pengganti Nano Banana & Imagen)',
        model: 'EduZone 3D Animated Illustration Engine (Three.js + WebGL PBR)',
        tierStatus: 'local_zero_cost',
        billingRequired: false,
        notes: 'Merender karakter 3D konsisten (Kiki & Raka) & adegan topik interaktif secara lokal dengan 0 biaya API.',
      },
      {
        capability: 'Renderer Diagram Vektor Cadangan (Mode SVG / Non-WebGL)',
        model: 'EduZone AI Vector Engine (SVG + CSS + HTML Canvas)',
        tierStatus: 'local_zero_cost',
        billingRequired: false,
        notes: 'Mode diagram ilmiah & fallback otomatis jika WebGL tidak tersedia; tetap berfungsi meski API tidak tersedia.',
      },
    ],
    blockedModels: BLOCKED_PAID_MODELS,
    quotaEstimate: {
      ttsDailyLimit,
      mpiAndVectorDailyLimit,
      quotaIndicatorMeaning: `Angka X/${mpiAndVectorDailyLimit} (Materi/Vektor) dan Y/${ttsDailyLimit} (TTS) adalah batas pengaman harian lokal aplikasi (.data/) untuk mencegah pemborosan kuota, bukan kuota mentah dari server Google.`,
      officialGoogleLimitsNote:
        'Kuota asli Gemini API (RPM, TPM, dan RPD yang direset tengah malam waktu Pasifik) diterapkan per proyek di Google AI Studio dan hanya dapat dipantau angkanya secara persis di halaman Rate Limits proyek AI Studio Anda.',
      typicalFullMpiCalls:
        '1 panggilan teks (materi + 3 spesifikasi vektor sekaligus) + 1 panggilan gemini-3.8-flash-lite-tts per bacaan materi = 2 request API untuk konten baru.',
      cacheSavingsNote:
        'Putar ulang audio & buka ulang MPI/ilustrasi memakai cache Blob IndexedDB & localStorage (0 request API tambahan).',
    },
  };
}
