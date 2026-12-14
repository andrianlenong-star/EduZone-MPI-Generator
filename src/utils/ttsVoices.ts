import {
  FREE_TIER_TTS_MODELS,
  type FreeTierTtsModel,
  assertFreeTierModelAllowed,
} from './freeTierGuard.ts';
import type { TtsDiagnosticSnapshot } from './ttsAudioUtils.ts';

export { FREE_TIER_TTS_MODELS };
export type { FreeTierTtsModel };

export type TTSVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type TTSStyleKey =
  | 'studio_narrator'
  | 'storyteller'
  | 'energetic_teacher'
  | 'calm_documentary';

export type TTSExpressionLevel = 'calm' | 'natural' | 'expressive';

export type TTSLanguage = 'id-ID' | 'en-GB';

export const PLAYBACK_SPEED_PRESETS = [0.75, 1.0, 1.25, 1.5] as const;

export interface VoicePersona {
  voiceName: TTSVoiceName;
  displayName: string;
  genderLabel: 'Perempuan' | 'Laki-laki';
  roleLabel: string;
  description: string;
  badgeColor: string;
}

export interface NarrationStyleOption {
  key: TTSStyleKey;
  label: string;
  description: string;
  instruction: string;
}

export interface ExpressionLevelOption {
  key: TTSExpressionLevel;
  label: string;
  instruction: string;
}

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    voiceName: 'Kore',
    displayName: 'Bu Nadia (Perempuan — Guru Hangat)',
    genderLabel: 'Perempuan',
    roleLabel: 'Guru SD Hangat & Bersahabat',
    description: 'Jernih, lembut, hangat seperti guru favorit yang menjelaskan perlahan.',
    badgeColor: 'bg-indigo-100 text-indigo-800',
  },
  {
    voiceName: 'Zephyr',
    displayName: 'Kak Rani (Perempuan — Pendongeng Ceria)',
    genderLabel: 'Perempuan',
    roleLabel: 'Presenter Interaktif & Ekspresif',
    description: 'Ceria, ekspresif, sangat hidup untuk cerita anak & apersepsi.',
    badgeColor: 'bg-emerald-100 text-emerald-800',
  },
  {
    voiceName: 'Puck',
    displayName: 'Kak Bima (Laki-laki — Pemandu Energik)',
    genderLabel: 'Laki-laki',
    roleLabel: 'Narator Muda & Antusias',
    description: 'Akrab, antusias, cocok untuk gamifikasi dan eksperimen sains.',
    badgeColor: 'bg-amber-100 text-amber-800',
  },
  {
    voiceName: 'Charon',
    displayName: 'Pak Arif (Laki-laki — Dokumenter Tenang)',
    genderLabel: 'Laki-laki',
    roleLabel: 'Narator Tenang & Berwibawa',
    description: 'Resonansi dalam, stabil, menenangkan untuk konsep sains.',
    badgeColor: 'bg-slate-200 text-slate-800',
  },
  {
    voiceName: 'Fenrir',
    displayName: 'Pak Dimas (Laki-laki — Tutor Jelas)',
    genderLabel: 'Laki-laki',
    roleLabel: 'Instruktur Tegas & Terstruktur',
    description: 'Lugas, presisi, ideal untuk penjelasan langkah demi langkah.',
    badgeColor: 'bg-purple-100 text-purple-800',
  },
];

export const NARRATION_STYLES: NarrationStyleOption[] = [
  {
    key: 'studio_narrator',
    label: 'Guru SD Ramah & Hangat',
    description: 'Intonasi manusiawi, jeda napas halus di koma/titik, tidak datar.',
    instruction:
      'Speak as a warm, caring Indonesian elementary school teacher in a studio booth: use gentle conversational cadence, natural breathing pauses at commas and periods, warm smiling tone, and varied pitch inflection so it never sounds robotic or flat.',
  },
  {
    key: 'storyteller',
    label: 'Pendongeng Anak Ekspresif (Storytelling — Default)',
    description: 'Mengalir lembut, penuh penghayatan cerita untuk siswa SD.',
    instruction:
      'Speak like an expressive Indonesian educational storyteller reading to primary students, bringing characters and ideas to life with gentle pitch rises, comforting warmth, and natural storytelling pauses.',
  },
  {
    key: 'energetic_teacher',
    label: 'Guru Ceria & Interaktif',
    description: 'Bersemangat, memotivasi, cocok untuk pembukaan & kuis.',
    instruction:
      'Speak like an enthusiastic, encouraging classroom teacher with bright smiling vocal energy, lively emphasis on key concepts and questions, and natural conversational rhythm.',
  },
  {
    key: 'calm_documentary',
    label: 'Dokumenter Sains Tenang & Jelas',
    description: 'Tempo terukur, jernih, penuh penekanan istilah penting.',
    instruction:
      'Speak like a calm, reassuring educational documentary narrator with steady pacing, crisp articulation of key science terms, and unhurried human breathing pauses.',
  },
];

export const EXPRESSION_LEVELS: ExpressionLevelOption[] = [
  {
    key: 'calm',
    label: 'Tenang & Lembut',
    instruction: 'Keep vocal delivery soft, calm, unhurried, and reassuring for young learners.',
  },
  {
    key: 'natural',
    label: 'Natural Hangat',
    instruction: 'Maintain balanced, warm, natural classroom prosody with gentle inflection.',
  },
  {
    key: 'expressive',
    label: 'Ekspresif & Hidup',
    instruction: 'Use vivid facial-smile warmth, lively pitch variation, and playful curiosity in your voice.',
  },
];

const VALID_VOICE_NAMES = new Set<string>(VOICE_PERSONAS.map((v) => v.voiceName));
const STYLE_MAP = new Map<string, NarrationStyleOption>(
  NARRATION_STYLES.map((s) => [s.key, s]),
);
const EXPRESSION_MAP = new Map<string, ExpressionLevelOption>(
  EXPRESSION_LEVELS.map((e) => [e.key, e]),
);

export const TTS_DEFAULT_MODEL: FreeTierTtsModel = 'gemini-3.8-flash-lite-tts';
export const TTS_ALT_MODEL: FreeTierTtsModel = 'gemini-3.8-flash-tts';
export const TTS_DEFAULT_VOICE: TTSVoiceName = 'Puck';
export const TTS_DEFAULT_STYLE: TTSStyleKey = 'storyteller';
export const TTS_PROMPT_VERSION = 'v2.2-natural-guru';

export interface ValidatedTtsRequest {
  text: string;
  voiceName: TTSVoiceName;
  styleKey: TTSStyleKey;
  expressionLevel: TTSExpressionLevel;
  language: TTSLanguage;
  model: FreeTierTtsModel;
  promptVersion: string;
  forceRefresh: boolean;
  isPublicContent: boolean;
  styleInstruction: string;
}

export interface TtsCacheKeyParams {
  text: string;
  model: string;
  language: TTSLanguage;
  voiceName: TTSVoiceName;
  styleKey: TTSStyleKey;
  expressionLevel?: TTSExpressionLevel;
  promptVersion: string;
}

export function buildTtsCacheKey(params: TtsCacheKeyParams): string {
  const normalizedText = params.text.replace(/\s+/g, ' ').trim();
  const baseParts = [
    params.model,
    params.promptVersion,
    params.language,
    params.voiceName,
    params.styleKey,
    normalizedText,
  ];
  if (params.expressionLevel && params.expressionLevel !== 'natural') {
    baseParts.push(`expr=${params.expressionLevel}`);
  }
  return baseParts.join('::');
}

export function formatAudioClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseRetryDelaySeconds(rawMessage: string): number | null {
  const secMatch = rawMessage.match(/(\d+(?:\.\d+)?)s/);
  if (secMatch) {
    const val = Math.ceil(Number(secMatch[1]));
    if (Number.isFinite(val) && val > 0) return val;
  }
  const minMatch = rawMessage.match(/(\d+)m(\d+(?:\.\d+)?)s/);
  if (minMatch) {
    const total = Number(minMatch[1]) * 60 + Math.ceil(Number(minMatch[2]));
    if (Number.isFinite(total) && total > 0) return total;
  }
  return null;
}

export function buildSpeechStyleInstruction(
  styleKey: TTSStyleKey,
  language: TTSLanguage,
  expressionLevel: TTSExpressionLevel = 'natural',
): string {
  const styleOption = STYLE_MAP.get(styleKey) || NARRATION_STYLES[0];
  const expressionOption = EXPRESSION_MAP.get(expressionLevel) || EXPRESSION_LEVELS[1];
  const languageDirective =
    language === 'en-GB'
      ? 'Deliver in natural, fluent Cambridge International English pronunciation. Avoid robotic cadence.'
      : 'Deliver in authentic, fluent standard Indonesian (Bahasa Indonesia) with warm teacher prosody, natural phrasing across commas/periods, and natural pronunciation of any English terms. Avoid robotic or flat delivery.';
  return `${styleOption.instruction} ${expressionOption.instruction} ${languageDirective}`;
}

export function validateTtsRequestBody(raw: unknown): {
  ok: true;
  data: ValidatedTtsRequest;
} | {
  ok: false;
  status?: number;
  errorCode?: string;
  error: string;
} {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      status: 400,
      errorCode: 'VALIDATION_ERROR',
      error: 'Payload permintaan TTS tidak valid.',
    };
  }

  const body = raw as Record<string, unknown>;
  const modelCheck = assertFreeTierModelAllowed(body.model, 'tts');
  if (!modelCheck.ok) {
    return {
      ok: false,
      status: modelCheck.status,
      errorCode: modelCheck.errorCode,
      error: modelCheck.error,
    };
  }

  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  const cleanText = rawText
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanText) {
    return {
      ok: false,
      status: 400,
      errorCode: 'VALIDATION_ERROR',
      error: 'Teks narasi tidak boleh kosong.',
    };
  }
  if (cleanText.length > 2000) {
    return {
      ok: false,
      status: 400,
      errorCode: 'VALIDATION_ERROR',
      error: 'Teks narasi maksimal 2000 karakter per permintaan.',
    };
  }

  const rawVoice = typeof body.voiceName === 'string' ? body.voiceName : TTS_DEFAULT_VOICE;
  const voiceName: TTSVoiceName = VALID_VOICE_NAMES.has(rawVoice)
    ? (rawVoice as TTSVoiceName)
    : TTS_DEFAULT_VOICE;

  const rawStyle = typeof body.styleKey === 'string' ? body.styleKey : TTS_DEFAULT_STYLE;
  const styleKey: TTSStyleKey = STYLE_MAP.has(rawStyle)
    ? (rawStyle as TTSStyleKey)
    : TTS_DEFAULT_STYLE;

  const rawExpression =
    typeof body.expressionLevel === 'string' ? body.expressionLevel : 'natural';
  const expressionLevel: TTSExpressionLevel = EXPRESSION_MAP.has(rawExpression)
    ? (rawExpression as TTSExpressionLevel)
    : 'natural';

  const rawLang = typeof body.language === 'string' ? body.language : 'id-ID';
  const language: TTSLanguage = rawLang === 'en-GB' ? 'en-GB' : 'id-ID';

  const forceRefresh = body.forceRefresh === true;
  const isPublicContent = body.isPublicContent === true;

  return {
    ok: true,
    data: {
      text: cleanText,
      voiceName,
      styleKey,
      expressionLevel,
      language,
      model: modelCheck.model,
      promptVersion: TTS_PROMPT_VERSION,
      forceRefresh,
      isPublicContent,
      styleInstruction: buildSpeechStyleInstruction(styleKey, language, expressionLevel),
    },
  };
}

export function splitNarrationSentences(rawText: string): string[] {
  const cleaned = rawText
    .replace(/<[^>]*>/g, ' ')
    .replace(/[ \t]+([.,!?;:])/g, '$1')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!cleaned) return [];

  const lines = cleaned
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const sentences: string[] = [];
  for (const line of lines) {
    const parts = line.match(/[^.!?]+[.!?]+|[^.!?]+$/g);
    if (parts) {
      for (const part of parts) {
        const trimmed = part.trim();
        if (trimmed) sentences.push(trimmed);
      }
    }
  }
  return sentences;
}

export type GoogleQuotaState = 'unknown' | 'available' | 'exhausted';

export interface TtsUsageMonitorSnapshot {
  totalRequests: number;
  geminiApiCalls: number;
  dailyRequestLimit: number;
  remainingDailyRequests: number;
  serverCacheHits: number;
  deduplicatedHits: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  dailySpendCapUsd: number;
  rpmLimit: number;
  activeServerCacheEntries: number;
  googleQuotaState: GoogleQuotaState;
  googleResetHintSeconds: number | null;
  persistenceMode: 'file_atomic' | 'tmp_atomic';
}

export interface ParsedTtsApiResult {
  ok: boolean;
  statusCode: number;
  audioBase64?: string;
  mimeType?: string;
  cached?: boolean;
  deduplicated?: boolean;
  model?: string;
  errorCode?: string;
  error?: string;
  monitor?: TtsUsageMonitorSnapshot;
  diagnostics?: TtsDiagnosticSnapshot;
}

export function parseTtsApiResponse(
  status: number,
  ok: boolean,
  rawText: string,
): ParsedTtsApiResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      statusCode: status,
      error: `Server audio mengembalikan respons kosong (HTTP ${status}).`,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as {
      audioBase64?: string;
      mimeType?: string;
      cached?: boolean;
      deduplicated?: boolean;
      model?: string;
      errorCode?: string;
      error?: string;
      monitor?: TtsUsageMonitorSnapshot;
      diagnostics?: TtsDiagnosticSnapshot;
    };
    if (!ok || !parsed.audioBase64) {
      return {
        ok: false,
        statusCode: status,
        errorCode: parsed.errorCode,
        monitor: parsed.monitor,
        diagnostics: parsed.diagnostics,
        error:
          parsed.error ||
          `Server audio gagal memproses permintaan (HTTP ${status}).`,
      };
    }
    return {
      ok: true,
      statusCode: status,
      audioBase64: parsed.audioBase64,
      mimeType: parsed.mimeType || 'audio/wav',
      cached: Boolean(parsed.cached),
      deduplicated: Boolean(parsed.deduplicated),
      model: parsed.model,
      monitor: parsed.monitor,
      diagnostics: parsed.diagnostics,
    };
  } catch {
    if (status === 404) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ENDPOINT_NOT_FOUND',
        error:
          'Endpoint /api/tts tidak ditemukan (404). Pastikan fungsi serverless /api/tts terdeploy dengan benar.',
      };
    }
    return {
      ok: false,
      statusCode: status,
      errorCode: 'INVALID_SERVER_RESPONSE',
      error: `Respons server suara tidak valid (HTTP ${status}). Periksa koneksi backend /api/tts dan konfigurasi GEMINI_API_KEY.`,
    };
  }
}

export interface SentenceTimeRange {
  startRatio: number;
  endRatio: number;
}

export function computeSentenceTimeRanges(
  sentences: string[],
): SentenceTimeRange[] {
  if (sentences.length === 0) return [];
  const weights = sentences.map((s) => Math.max(1, s.trim().length) + 8);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let cursor = 0;
  return weights.map((weight, idx) => {
    const startRatio = cursor / totalWeight;
    cursor += weight;
    const endRatio = idx === sentences.length - 1 ? 1 : cursor / totalWeight;
    return { startRatio, endRatio };
  });
}

export function findActiveSentenceIndex(
  ranges: SentenceTimeRange[],
  progressRatio: number,
): number {
  if (ranges.length === 0) return -1;
  const clamped = Math.max(0, Math.min(1, progressRatio));
  for (let i = 0; i < ranges.length; i++) {
    if (clamped < ranges[i].endRatio || i === ranges.length - 1) {
      return i;
    }
  }
  return ranges.length - 1;
}

export type TTSEngineMode = 'free_browser' | 'studio_ai';

export type BrowserSpeechLanguage =
  | TTSLanguage
  | 'ar-SA'
  | 'ja-JP'
  | 'ko-KR'
  | 'zh-CN';

export interface BrowserVoiceCandidate {
  name: string;
  lang: string;
  localService?: boolean;
}

export function normalizeBcp47Lang(
  rawLang: string | undefined,
  fallback: BrowserSpeechLanguage = 'id-ID',
): string {
  const cleaned = (rawLang || '').trim().replace(/_/g, '-');
  if (!cleaned) return fallback;
  const lower = cleaned.toLowerCase();

  if (
    lower === 'id' ||
    lower === 'id-id' ||
    lower === 'in' ||
    lower === 'in-id' ||
    lower === 'ind' ||
    lower === 'ind-id' ||
    lower.startsWith('ind-')
  ) {
    return 'id-ID';
  }
  if (lower === 'eng-gbr' || lower === 'en-gb') return 'en-GB';
  if (lower === 'eng-usa' || lower === 'eng' || lower === 'en-us') return 'en-US';
  if (lower.startsWith('eng-')) return 'en-US';
  if (lower === 'ara' || lower.startsWith('ara-')) return 'ar-SA';
  if (lower === 'jpn' || lower.startsWith('jpn-')) return 'ja-JP';
  if (lower === 'kor' || lower.startsWith('kor-')) return 'ko-KR';
  if (lower === 'zho' || lower === 'cmn' || lower.startsWith('zho-')) return 'zh-CN';

  const parts = cleaned.split('-');
  if (parts.length === 2) {
    return `${parts[0].toLowerCase()}-${parts[1].toUpperCase()}`;
  }
  return cleaned;
}

export function scoreBrowserVoice(
  voice: BrowserVoiceCandidate,
  targetLang: BrowserSpeechLanguage,
  preferredVoice?: TTSVoiceName,
): number {
  const langLower = (voice.lang || '').toLowerCase().replace(/_/g, '-');
  const nameLower = (voice.name || '').toLowerCase();
  let score = 0;

  const isIndonesianVoice =
    targetLang === 'id-ID' &&
    (langLower === 'id-id' ||
      langLower.startsWith('id-') ||
      langLower === 'id' ||
      langLower === 'in-id' ||
      langLower.startsWith('in-') ||
      langLower.startsWith('ind') ||
      nameLower.includes('indonesian') ||
      nameLower.includes('bahasa indonesia'));

  const isEnglishVoice =
    targetLang === 'en-GB' &&
    (langLower === 'en-gb' ||
      langLower.startsWith('en-') ||
      langLower === 'en' ||
      langLower.startsWith('eng') ||
      nameLower.includes('english'));

  const isArabicVoice =
    targetLang === 'ar-SA' &&
    (langLower.startsWith('ar') ||
      langLower.startsWith('ara') ||
      nameLower.includes('arabic'));

  const isJapaneseVoice =
    targetLang === 'ja-JP' &&
    (langLower.startsWith('ja') ||
      langLower.startsWith('jpn') ||
      nameLower.includes('japanese'));

  const isKoreanVoice =
    targetLang === 'ko-KR' &&
    (langLower.startsWith('ko') ||
      langLower.startsWith('kor') ||
      nameLower.includes('korean'));

  const isChineseVoice =
    targetLang === 'zh-CN' &&
    (langLower.startsWith('zh') ||
      langLower.startsWith('zho') ||
      langLower.startsWith('cmn') ||
      nameLower.includes('chinese') ||
      nameLower.includes('mandarin'));

  if (langLower === targetLang.toLowerCase()) {
    score += 1000;
  } else if (isEnglishVoice) {
    if (
      langLower === 'eng-gbr' ||
      nameLower.includes('united kingdom') ||
      nameLower.includes('uk english') ||
      nameLower.includes('british')
    ) {
      score += 1000;
    } else if (
      langLower === 'en-us' ||
      langLower === 'eng-usa' ||
      nameLower.includes('united states') ||
      nameLower.includes('us english') ||
      nameLower.includes('american')
    ) {
      score += 960;
    } else if (langLower === 'en-au' || nameLower.includes('australia')) {
      score += 930;
    } else {
      score += 900;
    }
  } else if (
    isIndonesianVoice ||
    isArabicVoice ||
    isJapaneseVoice ||
    isKoreanVoice ||
    isChineseVoice
  ) {
    score += 900;
  } else if (targetLang === 'id-ID' && langLower.startsWith('ms')) {
    score += 100;
  } else {
    return -100;
  }

  if (nameLower.includes('natural')) score += 120;
  if (nameLower.includes('google')) score += 95;
  if (
    nameLower.includes('neural') ||
    nameLower.includes('online') ||
    nameLower.includes('enhanced') ||
    nameLower.includes('premium')
  ) {
    score += 70;
  }
  if (voice.localService === false) score += 25;

  const prefersMale =
    preferredVoice === 'Puck' ||
    preferredVoice === 'Charon' ||
    preferredVoice === 'Fenrir';
  const maleHints = ['ardi', 'male', 'ryan', 'george', 'daniel', 'guy', 'davis'];
  const femaleHints = ['gadis', 'female', 'sonia', 'libby', 'damayanti', 'aria', 'jenny'];
  const matchesMale = maleHints.some((hint) => nameLower.includes(hint));
  const matchesFemale = femaleHints.some((hint) => nameLower.includes(hint));

  if (prefersMale && matchesMale) score += 18;
  if (!prefersMale && matchesFemale) score += 18;

  return score;
}

export function pickBestBrowserVoice<T extends BrowserVoiceCandidate>(
  voices: readonly T[],
  targetLang: BrowserSpeechLanguage,
  preferredVoice?: TTSVoiceName,
): T | null {
  let bestVoice: T | null = null;
  let bestScore = -Infinity;

  for (const voice of voices) {
    const score = scoreBrowserVoice(voice, targetLang, preferredVoice);
    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  if (bestScore < 0) return null;
  return bestVoice;
}

export function getPersonaBrowserPitch(voiceName: TTSVoiceName): number {
  switch (voiceName) {
    case 'Kore':
      return 1.03;
    case 'Zephyr':
      return 1.08;
    case 'Puck':
      return 1.05;
    case 'Charon':
      return 0.92;
    case 'Fenrir':
      return 0.96;
    default:
      return 1.0;
  }
}

const INDONESIAN_WORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'adalah',
  'ini', 'itu', 'atau', 'juga', 'tidak', 'bukan', 'bisa', 'dapat', 'akan',
  'sudah', 'telah', 'sedang', 'masih', 'belum', 'dalam', 'oleh', 'sebagai',
  'seperti', 'antara', 'karena', 'sebab', 'jika', 'kalau', 'bila', 'agar',
  'supaya', 'saat', 'ketika', 'lebih', 'sangat', 'hanya', 'semua', 'setiap',
  'tiap', 'kita', 'kami', 'kamu', 'mereka', 'saya', 'anda', 'dia', 'ia',
  'hari', 'apa', 'bagaimana', 'mengapa', 'kenapa', 'siapa', 'kapan', 'mana',
  'selamat', 'datang', 'pagi', 'siang', 'sore', 'malam', 'belajar', 'siswa',
  'murid', 'guru', 'sekolah', 'dasar', 'kelas', 'materi', 'soal', 'latihan',
  'tujuan', 'contoh', 'kalimat', 'kata', 'paragraf', 'bahasa', 'asing',
  'suara', 'narasi', 'tombol', 'klik', 'putar', 'jeda', 'henti', 'berhenti',
  'lanjut', 'lanjutkan', 'cepat', 'kecepatan', 'lambat', 'halus', 'ramah',
  'alam', 'bumi', 'air', 'udara', 'cahaya', 'matahari', 'energi', 'tumbuhan',
  'tanaman', 'daun', 'hewan', 'kelinci', 'hijau', 'makanan', 'rantai',
  'hidup', 'makhluk', 'ekosistem', 'fotosintesis', 'produsen', 'konsumen',
  'herbivora', 'karnivora', 'omnivora', 'kurikulum', 'merdeka', 'pancasila',
  'matematika', 'ipas', 'gratis', 'tanpa', 'batas', 'kuota', 'fitur',
  'gaya', 'penutur', 'teks', 'tulisan', 'tulis', 'sendiri', 'buat', 'salin',
  'simpan', 'hapus', 'ulang', 'coba', 'lagi', 'baru', 'aktif', 'gagal',
  'berhasil', 'selesai', 'tentang', 'melalui', 'menjaga', 'memahami',
  'saling', 'lalu', 'tetap', 'seimbang', 'keseimbangan', 'peran', 'berperan',
  'mengolah', 'memakan', 'membutuhkan', 'menjelajahi', 'membacakan',
  'mendengarkan', 'membaca', 'menulis', 'menggunakan', 'memilih',
  'pembelajaran', 'interaktif', 'edukasi', 'pengetahuan', 'sosial',
  'teknologi', 'simulasi', 'asesmen', 'formatif', 'kualitas', 'intonasi',
  'prosodi', 'napas', 'pengembang', 'perangkat', 'komputer', 'jaringan',
  'halaman', 'daftar', 'pustaka', 'sisa', 'harian', 'otomatis', 'publik',
  'privat', 'khusus', 'umum', 'lainnya', 'satu', 'dua', 'tiga', 'empat',
  'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'banyak',
  'sedikit', 'besar', 'kecil', 'tinggi', 'rendah', 'hangat', 'ceria',
  'tenang', 'jelas', 'alami', 'manusiawi', 'kaku', 'baca', 'dengar',
  'lihat', 'pahami', 'jelaskan', 'sebutkan', 'langit', 'tampak', 'biru',
  'terdiri', 'berbagai', 'warna', 'pelangi', 'tersebar', 'paling', 'luas',
  'bertemu', 'partikel', 'atmosfer', 'tahukah', 'bagian', 'sesuai',
  'digunakan', 'berbahasa', 'inggris', 'dihasilkan', 'ada', 'terdapat',
  'terima', 'kasih', 'mohon', 'harap', 'silakan', 'artinya', 'misal',
  'misalnya', 'berikut', 'pakai', 'memakai', 'gunakan', 'perhatikan',
  'namaku', 'nama', 'umur', 'pilih', 'buka', 'tutup', 'minum', 'makan',
  'tidur', 'jalan', 'lari', 'kerja', 'beli', 'jual', 'bayar', 'main',
  'kirim', 'tempel', 'ubah', 'masuk', 'keluar', 'cari', 'kunci', 'meja',
  'kursi', 'buku', 'pena', 'tas', 'pintu', 'jendela', 'rumah', 'kota',
  'desa', 'negara', 'kucing', 'anjing', 'burung', 'ikan', 'sapi', 'apel',
  'jeruk', 'pisang', 'roti', 'susu', 'teh', 'kopi', 'nasi', 'telur',
  'merah', 'kuning', 'putih', 'hitam', 'cokelat', 'ungu', 'kode', 'oke',
  'fase', 'kafe', 'sate', 'taoge', 'seekor', 'keempat', 'keenam',
  'keesokan', 'koordinasi', 'koordinator', 'koperasi', 'boikot', 'maaf',
  'taat', 'manfaat', 'jemaat', 'syafaat', 'teori', 'allah', 'assalamualaikum',
  'wassalam', 'massa', 'alay', 'santuy', 'cuy', 'sebelum', 'sesudah',
  'setelah', 'selama', 'sejak', 'sampai', 'hingga', 'menuju', 'sambil',
  'serta', 'tetapi', 'namun', 'melainkan', 'padahal', 'sedangkan',
  'walaupun', 'meskipun', 'kecuali', 'mengenai', 'terhadap', 'bagi', 'demi',
]);

const ENGLISH_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'can', 'could',
  'should', 'may', 'might', 'must', 'shall', 'to', 'of', 'in', 'for', 'on',
  'with', 'at', 'by', 'from', 'up', 'down', 'about', 'into', 'over', 'after',
  'under', 'between', 'through', 'during', 'before', 'without', 'against',
  'and', 'or', 'but', 'if', 'while', 'because', 'as', 'until', 'so', 'than',
  'that', 'this', 'these', 'those', 'i', 'me', 'my', 'mine', 'myself',
  'it', 'its', 'itself', 'they', 'them', 'their', 'theirs', 'we', 'our',
  'ours', 'us', 'you', 'your', 'yours', 'he', 'him', 'his', 'she', 'her',
  'hers', 'who', 'what', 'which', 'when', 'where', 'why', 'how', 'all',
  'every', 'each', 'some', 'any', 'no', 'not', 'yes', 'ok', 'okay', 'only',
  'very', 'just', 'more', 'most', 'welcome', 'hello', 'hi', 'hey', 'bye',
  'goodbye', 'good', 'bad', 'best', 'better', 'worst', 'worse', 'great',
  'nice', 'fine', 'cool', 'awesome', 'amazing', 'wonderful', 'morning',
  'afternoon', 'evening', 'night', 'today', 'tomorrow', 'yesterday', 'let',
  'lets', 'learn', 'study', 'explore', 'science', 'math', 'mathematics',
  'english', 'french', 'german', 'spanish', 'arabic', 'japanese', 'chinese',
  'korean', 'foreign', 'native', 'computing', 'cambridge', 'primary',
  'secondary', 'lower', 'stage', 'curriculum', 'interactive', 'voice',
  'voices', 'speech', 'text', 'sentence', 'sentences', 'word', 'words',
  'read', 'speak', 'play', 'pause', 'stop', 'start', 'click', 'button',
  'buttons', 'cache', 'smart', 'studio', 'natural', 'neural', 'browser',
  'server', 'cloud', 'network', 'offline', 'online', 'download', 'upload',
  'file', 'files', 'library', 'history', 'refresh', 'retry', 'error',
  'quota', 'free', 'limit', 'daily', 'reset', 'green', 'blue', 'red',
  'yellow', 'black', 'white', 'orange', 'purple', 'pink', 'brown', 'grey',
  'gray', 'plant', 'plants', 'leaf', 'leaves', 'sunlight', 'water', 'carbon',
  'dioxide', 'oxygen', 'glucose', 'energy', 'food', 'web', 'chain', 'living',
  'organism', 'organisms', 'earth', 'ecosystem', 'photosynthesis',
  'chloroplast', 'chloroplasts', 'inside', 'tiny', 'fresh', 'vital', 'role',
  'keeping', 'balanced', 'thriving', 'student', 'students', 'teacher',
  'teachers', 'school', 'classroom', 'question', 'questions', 'answer',
  'answers', 'example', 'examples', 'feature', 'features', 'prompt',
  'generator', 'thank', 'thanks', 'please', 'sorry', 'excuse', 'open',
  'close', 'closed', 'save', 'delete', 'language', 'languages', 'world',
  'heat', 'light', 'sound', 'force', 'motion', 'matter', 'solid', 'liquid',
  'gas', 'cell', 'cells', 'body', 'human', 'animal', 'animals', 'sun',
  'moon', 'star', 'stars', 'solar', 'system', 'one', 'two', 'three', 'four',
  'five', 'six', 'seven', 'eight', 'nine', 'ten', 'hundred', 'thousand',
  'million', 'first', 'second', 'third', 'next', 'last', 'big', 'small',
  'large', 'little', 'huge', 'tall', 'short', 'long', 'high', 'low', 'fast',
  'slow', 'quick', 'easy', 'hard', 'simple', 'new', 'old', 'young', 'hot',
  'cold', 'warm', 'dry', 'wet', 'clean', 'dirty', 'dark', 'bright', 'full',
  'empty', 'true', 'false', 'right', 'wrong', 'same', 'different', 'real',
  'go', 'goes', 'went', 'gone', 'come', 'came', 'make', 'made', 'take',
  'took', 'give', 'gave', 'get', 'got', 'put', 'set', 'run', 'ran', 'walk',
  'jump', 'swim', 'fly', 'eat', 'ate', 'drink', 'sleep', 'wake', 'say',
  'said', 'tell', 'told', 'ask', 'talk', 'see', 'saw', 'look', 'watch',
  'hear', 'listen', 'feel', 'felt', 'think', 'thought', 'know', 'knew',
  'want', 'need', 'like', 'love', 'hate', 'use', 'used', 'try', 'tried',
  'work', 'help', 'show', 'move', 'live', 'stay', 'keep', 'hold', 'turn',
  'wait', 'follow', 'create', 'build', 'write', 'wrote', 'draw', 'drew',
  'sing', 'buy', 'sell', 'pay', 'meet', 'send', 'sent', 'check', 'select',
  'choose', 'copy', 'paste', 'edit', 'share', 'login', 'logout', 'sign',
  'update', 'install', 'test', 'review', 'name', 'age', 'time', 'day',
  'week', 'month', 'year', 'hour', 'minute', 'life', 'home', 'house',
  'room', 'door', 'window', 'table', 'chair', 'desk', 'bed', 'book', 'pen',
  'pencil', 'paper', 'bag', 'box', 'key', 'car', 'train', 'bike', 'road',
  'street', 'city', 'town', 'country', 'class', 'game', 'games', 'score',
  'level', 'team', 'club', 'music', 'song', 'movie', 'story', 'page',
  'title', 'topic', 'part', 'step', 'list', 'card', 'link', 'code',
  'slide', 'slides', 'chart', 'map', 'image', 'images', 'picture', 'color',
  'colour', 'size', 'speed', 'rate', 'power', 'fire', 'ice', 'rain', 'snow',
  'wind', 'sky', 'tree', 'flower', 'fruit', 'seed', 'root', 'stem', 'apple',
  'banana', 'bread', 'milk', 'tea', 'coffee', 'rice', 'egg', 'fish', 'bird',
  'cat', 'dog', 'cow', 'man', 'woman', 'boy', 'girl', 'child', 'children',
  'kid', 'kids', 'friend', 'friends', 'family', 'mother', 'father', 'mom',
  'dad', 'brother', 'sister', 'people', 'person', 'hand', 'head', 'face',
  'eye', 'eyes', 'ear', 'nose', 'mouth', 'heart', 'brain', 'bone', 'blood',
  'skin', 'computer', 'laptop', 'phone', 'smartphone', 'keyboard', 'mouse',
  'screen', 'printer', 'speaker', 'hardware', 'software', 'website',
  'internet', 'email', 'password', 'user', 'users', 'account', 'design',
  'layout', 'style', 'device', 'service', 'art', 'history', 'biology',
  'chemistry', 'physics', 'geography', 'economics', 'sport', 'sports',
  'accent', 'pronunciation', 'grammar', 'vocabulary', 'meaning', 'translate',
  'dictionary', 'machine', 'artificial', 'intelligence', 'skill', 'skills',
  'settings', 'option', 'options', 'item', 'items', 'value', 'values',
  'type', 'types', 'form', 'note', 'notes', 'idea', 'ideas', 'goal', 'goals',
  'plan', 'rule', 'rules', 'way', 'thing', 'things', 'something', 'anything',
  'nothing', 'everything', 'everyone', 'everybody', 'someone', 'somebody',
  'here', 'there', 'now', 'then', 'always', 'never', 'often', 'sometimes',
  'again', 'already', 'still', 'even', 'also', 'too', 'really', 'actually',
  'maybe', 'probably', 'chair', 'cheese', 'chicken', 'church', 'change',
  'charge', 'cheap', 'chef', 'chemical', 'chest', 'choice', 'chocolate',
  'chrome', 'chapter', 'character', 'challenge', 'chance', 'channel',
  'schedule', 'search', 'match', 'catch', 'lunch', 'branch', 'rich', 'much',
  'such', 'each', 'reach', 'teach', 'research', 'switch', 'kitchen', 'touch',
  'boat', 'coat', 'goat', 'road', 'load', 'soap', 'goal', 'coal', 'toast',
  'board', 'rain', 'brain', 'pain', 'paint', 'mail', 'sail', 'tail', 'fail',
  'nail', 'rail', 'hair', 'fair', 'pair', 'air', 'stair', 'claim', 'explain',
  'contain', 'eat', 'meat', 'seat', 'beat', 'clean', 'mean', 'dream', 'cream',
  'stream', 'break', 'great', 'head', 'dead', 'ready', 'heavy', 'weather',
  'learn', 'early', 'clear', 'near', 'dear', 'fear', 'bear', 'wear', 'pear',
  'tear', 'piece', 'chief', 'brief', 'believe', 'achieve', 'cookie',
  'receive', 'ceiling', 'either', 'neither', 'weight', 'height', 'neighbor',
  'french', 'fries', 'juice', 'fried', 'excel', 'powerpoint', 'microsoft',
  'google', 'youtube', 'docs',
]);

type WordLanguageClass = 'id' | 'en' | 'ar' | 'ja' | 'ko' | 'zh' | 'neutral';

function classifyWordLanguage(rawToken: string): WordLanguageClass {
  if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(rawToken)) return 'ar';
  if (/[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF]/.test(rawToken)) return 'ja';
  if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(rawToken)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(rawToken)) return 'zh';

  const cleaned = rawToken
    .replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '')
    .trim();
  if (!cleaned) return 'neutral';

  if (/^\d+$/.test(cleaned) || /^[A-Z]{2,5}$/.test(cleaned)) {
    return 'neutral';
  }

  const lower = cleaned.toLowerCase();

  if (lower.includes('-')) {
    const parts = lower.split('-').filter(Boolean);
    if (parts.length >= 2) {
      let enVotes = 0;
      let idVotes = 0;
      for (const part of parts) {
        const cls = classifyWordLanguage(part);
        if (cls === 'en') enVotes++;
        else if (cls === 'id') idVotes++;
      }
      if (enVotes > idVotes) return 'en';
      if (idVotes > enVotes) return 'id';
    }
  }

  if (INDONESIAN_WORDS.has(lower)) return 'id';
  if (ENGLISH_WORDS.has(lower)) return 'en';

  if (
    /^(mem|men|meng|meny|ber|ter|peng|peny|per)/.test(lower) ||
    /(nya|kan|lah|kah|tah)$/.test(lower)
  ) {
    return 'id';
  }

  if (
    /(th|sh|wh|ph|ck|qu|tch|dge|igh|ough|augh|eigh|oo|ee)/.test(lower) ||
    /(bb|dd|ff|ll|pp|rr|tt|zz)/.test(lower) ||
    /(ings?|eds?|ments?|ful|less|ous|ness|able|ible|tions?|sions?|tures?|izes?|ized|izing|ises?|ised|ising|ifies?|ified|ology|ologies|ography|aphy|ics)$/.test(
      lower,
    ) ||
    /(ce|ge|ve|ble|ple|cle|gle|tle|dle|ze|que)$/.test(lower) ||
    /[bcdfghjklmnpqrstvwxz]y$/.test(lower) ||
    /(ay|ey|oy|uy|ow|ew|aw|ought|ight|ould|ound|ount|ouse|outh)$/.test(lower) ||
    /^[a-z]+('[a-z]+)$/.test(lower)
  ) {
    return 'en';
  }

  return 'neutral';
}

function mapWordClassToLang(
  cls: WordLanguageClass,
  sentenceHasKana: boolean,
  fallback: BrowserSpeechLanguage,
): BrowserSpeechLanguage {
  switch (cls) {
    case 'id':
      return 'id-ID';
    case 'en':
      return 'en-GB';
    case 'ar':
      return 'ar-SA';
    case 'ja':
      return 'ja-JP';
    case 'ko':
      return 'ko-KR';
    case 'zh':
      return sentenceHasKana ? 'ja-JP' : 'zh-CN';
    default:
      return fallback;
  }
}

export function detectTextLanguage(
  rawText: string,
  fallback: TTSLanguage = 'id-ID',
): TTSLanguage {
  const tokens = rawText.split(/\s+/).filter(Boolean);
  let enCount = 0;
  let idCount = 0;

  for (const token of tokens) {
    const cls = classifyWordLanguage(token);
    if (cls === 'en') enCount++;
    else if (cls === 'id') idCount++;
  }

  if (enCount > 0 && idCount === 0) return 'en-GB';
  if (idCount > 0 && enCount === 0) return 'id-ID';
  if (enCount > idCount * 1.1) return 'en-GB';
  if (idCount > enCount) return 'id-ID';
  return fallback;
}

export interface BilingualSpeechSegment {
  text: string;
  lang: BrowserSpeechLanguage;
}

export function splitBilingualSegments(
  sentence: string,
  fallbackLang: BrowserSpeechLanguage = 'id-ID',
): BilingualSpeechSegment[] {
  const trimmed = sentence.trim();
  if (!trimmed) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const sentenceHasKana = /[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF]/.test(trimmed);
  const baseTextLang: BrowserSpeechLanguage =
    fallbackLang === 'en-GB' || fallbackLang === 'id-ID'
      ? detectTextLanguage(trimmed, fallbackLang)
      : fallbackLang;

  const rawClassified = tokens.map((token) => ({
    token,
    cls: classifyWordLanguage(token),
  }));

  const explicitLangs = new Set<BrowserSpeechLanguage>();
  for (const item of rawClassified) {
    if (item.cls !== 'neutral') {
      explicitLangs.add(
        mapWordClassToLang(item.cls, sentenceHasKana, baseTextLang),
      );
    }
  }

  if (explicitLangs.size <= 1) {
    const singleLang =
      explicitLangs.size === 1 ? Array.from(explicitLangs)[0] : baseTextLang;
    return [{ text: trimmed, lang: singleLang }];
  }

  const findNextExplicitLang = (startIdx: number): BrowserSpeechLanguage | null => {
    for (let j = startIdx; j < rawClassified.length; j++) {
      if (rawClassified[j].cls !== 'neutral') {
        return mapWordClassToLang(
          rawClassified[j].cls,
          sentenceHasKana,
          baseTextLang,
        );
      }
    }
    return null;
  };

  const segments: BilingualSpeechSegment[] = [];
  let currentLang: BrowserSpeechLanguage = baseTextLang;
  let currentTokens: string[] = [];

  for (let i = 0; i < rawClassified.length; i++) {
    const item = rawClassified[i];
    let resolvedLang: BrowserSpeechLanguage;

    if (item.cls !== 'neutral') {
      resolvedLang = mapWordClassToLang(
        item.cls,
        sentenceHasKana,
        baseTextLang,
      );
    } else {
      const prevToken = i > 0 ? rawClassified[i - 1].token : '';
      const startsAfterClauseDelimiter =
        i === 0 ||
        /[:(\["'“‘—,-]$/.test(prevToken) ||
        /^[(\["'“‘]/.test(item.token);
      const nextExplicit = startsAfterClauseDelimiter
        ? findNextExplicitLang(i + 1)
        : null;

      if (nextExplicit && nextExplicit !== currentLang) {
        resolvedLang = nextExplicit;
      } else if (
        (currentLang === 'ar-SA' ||
          currentLang === 'ja-JP' ||
          currentLang === 'ko-KR' ||
          currentLang === 'zh-CN') &&
        /[a-zA-Z]/.test(item.token)
      ) {
        resolvedLang = findNextExplicitLang(i + 1) || baseTextLang;
      } else {
        resolvedLang = currentTokens.length > 0 ? currentLang : baseTextLang;
      }
    }

    if (currentTokens.length === 0) {
      currentLang = resolvedLang;
      currentTokens.push(item.token);
    } else if (resolvedLang === currentLang) {
      currentTokens.push(item.token);
    } else {
      segments.push({
        text: currentTokens.join(' '),
        lang: currentLang,
      });
      currentLang = resolvedLang;
      currentTokens = [item.token];
    }
  }

  if (currentTokens.length > 0) {
    segments.push({
      text: currentTokens.join(' '),
      lang: currentLang,
    });
  }

  return segments.length > 0
    ? segments
    : [{ text: trimmed, lang: baseTextLang }];
}
