export type TtsConversionStatus = 'native_wav' | 'pcm_to_wav' | 'passthrough' | 'error';

export type TtsPlaybackDiagnosticStatus =
  | 'idle'
  | 'ready'
  | 'playing'
  | 'decoded_ok'
  | 'decode_error'
  | 'api_error';

export type TtsDiagnosticSource =
  | 'gemini_api'
  | 'server_cache'
  | 'browser_cache'
  | 'deduplicated'
  | 'error';

export interface TtsDiagnosticSnapshot {
  backendOk: boolean;
  hasValidApiKey: boolean;
  activeModel: string;
  quotaState: 'unknown' | 'available' | 'exhausted';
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
  playbackStatus: TtsPlaybackDiagnosticStatus;
  source: TtsDiagnosticSource;
  timestamp: number;
}

export interface PcmMimeParams {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  isRawPcm: boolean;
}

export interface WavHeaderMetadata {
  isValid: boolean;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  dataByteLength: number;
  durationSec: number;
}

export interface NormalizedTtsAudioResult {
  audioBytes: Uint8Array;
  mimeType: string;
  conversionStatus: TtsConversionStatus;
  sampleRate: number | null;
  channels: number | null;
  bitsPerSample: number | null;
  durationSec: number | null;
  byteLength: number;
  isValid: boolean;
}

export function isRawPcmMimeType(mimeType: string): boolean {
  const lower = (mimeType || '').toLowerCase();
  return (
    /audio\/(l16|l24|pcm|raw)/.test(lower) ||
    /codec=pcm/.test(lower) ||
    lower === 'pcm' ||
    lower === 'l16'
  );
}

export function parsePcmMimeParams(mimeType: string): PcmMimeParams {
  const lower = (mimeType || '').toLowerCase();
  const rateMatch = lower.match(/(?:rate|samplerate|sr)=(\d{4,6})/);
  const chMatch = lower.match(/(?:channels|ch)=([12])/);
  const sampleRate = rateMatch ? Math.max(8000, Math.min(96000, Number(rateMatch[1]))) : 24000;
  const channels = chMatch ? Number(chMatch[1]) : 1;
  const bitsPerSample = /l24/.test(lower) ? 24 : 16;

  return {
    sampleRate,
    channels,
    bitsPerSample,
    isRawPcm: isRawPcmMimeType(lower),
  };
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  if (offset + length > bytes.length) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function writeAscii(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function hasValidRiffWaveHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 44) return false;
  return readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WAVE';
}

export function isOtherContainerAudioMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  const sig4 = readAscii(bytes, 0, 4);
  if (sig4 === 'OggS' || sig4 === 'fLaC') return true;
  if (readAscii(bytes, 0, 3) === 'ID3') return true;
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true;
  return false;
}

export function parseWavHeaderMetadata(bytes: Uint8Array): WavHeaderMetadata {
  if (!hasValidRiffWaveHeader(bytes)) {
    return {
      isValid: false,
      sampleRate: 0,
      channels: 0,
      bitsPerSample: 0,
      dataByteLength: 0,
      durationSec: 0,
    };
  }

  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let foundFmt = false;
  let foundData = false;
  let dataByteLength = 0;

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkSize = readUint32LE(bytes, offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= bytes.length) {
      foundFmt = true;
      channels = Math.max(1, readUint16LE(bytes, bodyStart + 2));
      sampleRate = Math.max(1, readUint32LE(bytes, bodyStart + 4));
      bitsPerSample = Math.max(8, readUint16LE(bytes, bodyStart + 14));
    } else if (chunkId === 'data') {
      foundData = true;
      const remaining = Math.max(0, bytes.length - bodyStart);
      dataByteLength = Math.min(chunkSize > 0 ? chunkSize : remaining, remaining);
      break;
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    if (chunkSize === 0 && chunkId !== 'data') {
      break;
    }
    offset = bodyStart + paddedSize;
  }

  if (!foundData && foundFmt) {
    dataByteLength = Math.max(0, bytes.length - 44);
  }

  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const durationSec =
    byteRate > 0 && dataByteLength > 0
      ? Number((dataByteLength / byteRate).toFixed(3))
      : 0;

  return {
    isValid: foundFmt && dataByteLength > 0 && sampleRate > 0,
    sampleRate,
    channels,
    bitsPerSample,
    dataByteLength,
    durationSec,
  };
}

export function wrapPcm16ToWav(
  pcmBytes: Uint8Array,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16,
): Uint8Array {
  const dataSize = pcmBytes.byteLength;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);

  const output = new Uint8Array(44 + dataSize);
  const view = new DataView(output.buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk length
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  output.set(pcmBytes, 44);
  return output;
}

export function normalizeServerTtsAudio(
  rawBytes: Uint8Array,
  rawMimeType = 'audio/wav',
): NormalizedTtsAudioResult {
  if (rawBytes.length === 0) {
    return {
      audioBytes: rawBytes,
      mimeType: rawMimeType || 'audio/wav',
      conversionStatus: 'error',
      sampleRate: null,
      channels: null,
      bitsPerSample: null,
      durationSec: null,
      byteLength: 0,
      isValid: false,
    };
  }

  if (hasValidRiffWaveHeader(rawBytes)) {
    const meta = parseWavHeaderMetadata(rawBytes);
    return {
      audioBytes: rawBytes,
      mimeType: 'audio/wav',
      conversionStatus: 'native_wav',
      sampleRate: meta.sampleRate,
      channels: meta.channels,
      bitsPerSample: meta.bitsPerSample,
      durationSec: meta.durationSec,
      byteLength: rawBytes.length,
      isValid: meta.isValid,
    };
  }

  const mimeParams = parsePcmMimeParams(rawMimeType);
  const looksLikeHeaderlessPcm =
    mimeParams.isRawPcm ||
    (!isOtherContainerAudioMagic(rawBytes) &&
      rawBytes.length >= 128 &&
      rawBytes.length % 2 === 0);

  if (looksLikeHeaderlessPcm) {
    const wavBytes = wrapPcm16ToWav(
      rawBytes,
      mimeParams.sampleRate,
      mimeParams.channels,
      mimeParams.bitsPerSample,
    );
    const meta = parseWavHeaderMetadata(wavBytes);
    return {
      audioBytes: wavBytes,
      mimeType: 'audio/wav',
      conversionStatus: 'pcm_to_wav',
      sampleRate: meta.sampleRate,
      channels: meta.channels,
      bitsPerSample: meta.bitsPerSample,
      durationSec: meta.durationSec,
      byteLength: wavBytes.length,
      isValid: meta.isValid,
    };
  }

  return {
    audioBytes: rawBytes,
    mimeType: rawMimeType || 'audio/wav',
    conversionStatus: 'passthrough',
    sampleRate: null,
    channels: null,
    bitsPerSample: null,
    durationSec: null,
    byteLength: rawBytes.length,
    isValid: rawBytes.length > 0,
  };
}

export interface BrowserAudioValidationResult {
  valid: boolean;
  reason?: string;
  sampleRate?: number;
  channels?: number;
  durationSec?: number;
  byteLength: number;
}

export async function inspectAudioBlobForBrowser(
  blob: Blob,
): Promise<BrowserAudioValidationResult> {
  if (!blob || blob.size === 0) {
    return { valid: false, reason: 'Audio kosong (0 byte).', byteLength: 0 };
  }

  const lowerType = (blob.type || '').toLowerCase();
  const isWav = !lowerType || lowerType.includes('wav');
  if (!isWav) {
    return { valid: true, byteLength: blob.size };
  }

  try {
    const headSize = Math.min(blob.size, 256);
    const bytes = new Uint8Array(await blob.slice(0, headSize).arrayBuffer());
    if (hasValidRiffWaveHeader(bytes)) {
      const fullBytes =
        blob.size <= 512 * 1024
          ? new Uint8Array(await blob.arrayBuffer())
          : bytes;
      const meta = parseWavHeaderMetadata(fullBytes);
      if (blob.size <= 512 * 1024 && !meta.isValid) {
        return {
          valid: false,
          reason: 'Header WAV ditemukan tetapi data sampel audio kosong.',
          byteLength: blob.size,
        };
      }
      return {
        valid: true,
        sampleRate: meta.sampleRate || 24000,
        channels: meta.channels || 1,
        durationSec: meta.durationSec || undefined,
        byteLength: blob.size,
      };
    }

    // Reject HTML or JSON accidentally served with wrong mime type
    const headAscii = readAscii(bytes, 0, Math.min(16, bytes.length)).trim();
    if (headAscii.startsWith('<') || headAscii.startsWith('{')) {
      return {
        valid: false,
        reason: 'Respons server bukan file audio biner valid (terdeteksi HTML/JSON).',
        byteLength: blob.size,
      };
    }

    return {
      valid: false,
      reason: 'Format WAV tidak memiliki header RIFF/WAVE yang valid.',
      byteLength: blob.size,
    };
  } catch {
    return { valid: true, byteLength: blob.size };
  }
}

export function splitTextIntoTtsChunks(
  rawText: string,
  maxChars = 1800,
): string[] {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const limit = Math.max(200, Math.min(2000, Math.floor(maxChars)));
  if (clean.length <= limit) return [clean];

  const sentences = clean.match(/[^.!?]+(?:[.!?]+|$)/g) || [clean];
  const chunks: string[] = [];
  let current = '';

  const pushHardWrapped = (segment: string) => {
    let remaining = segment.trim();
    while (remaining.length > limit) {
      let cut = remaining.lastIndexOf(' ', limit);
      if (cut < Math.floor(limit * 0.4)) cut = limit;
      chunks.push(remaining.slice(0, cut).trim());
      remaining = remaining.slice(cut).trim();
    }
    if (remaining) {
      current = remaining;
    }
  };

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (!current) {
      if (sentence.length <= limit) {
        current = sentence;
      } else {
        pushHardWrapped(sentence);
      }
    } else if (current.length + 1 + sentence.length <= limit) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = '';
      if (sentence.length <= limit) {
        current = sentence;
      } else {
        pushHardWrapped(sentence);
      }
    }
  }

  if (current) {
    chunks.push(current);
  }
  return chunks;
}

function extractWavPcmSlice(bytes: Uint8Array): {
  pcm: Uint8Array;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
} | null {
  if (!hasValidRiffWaveHeader(bytes)) return null;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataStart = 44;
  let dataLength = Math.max(0, bytes.length - 44);

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkSize = readUint32LE(bytes, offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && bodyStart + 16 <= bytes.length) {
      channels = Math.max(1, readUint16LE(bytes, bodyStart + 2));
      sampleRate = Math.max(1, readUint32LE(bytes, bodyStart + 4));
      bitsPerSample = Math.max(8, readUint16LE(bytes, bodyStart + 14));
    } else if (chunkId === 'data') {
      dataStart = bodyStart;
      const remaining = Math.max(0, bytes.length - bodyStart);
      dataLength = Math.min(chunkSize > 0 ? chunkSize : remaining, remaining);
      break;
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    if (chunkSize === 0 && chunkId !== 'data') break;
    offset = bodyStart + paddedSize;
  }

  return {
    pcm: bytes.subarray(dataStart, dataStart + dataLength),
    sampleRate,
    channels,
    bitsPerSample,
  };
}

export function concatenateWavBytes(chunks: Uint8Array[]): Uint8Array {
  const nonEmpty = chunks.filter((c) => c && c.length > 0);
  if (nonEmpty.length === 0) return new Uint8Array(0);
  if (nonEmpty.length === 1) return nonEmpty[0];

  const extracted = nonEmpty.map((chunk) => extractWavPcmSlice(chunk));
  if (extracted.some((item) => item === null)) {
    // Fallback if non-WAV buffers were passed
    const total = nonEmpty.reduce((sum, item) => sum + item.byteLength, 0);
    const merged = new Uint8Array(total);
    let cursor = 0;
    for (const item of nonEmpty) {
      merged.set(item, cursor);
      cursor += item.byteLength;
    }
    return merged;
  }

  const parts = extracted as Array<{
    pcm: Uint8Array;
    sampleRate: number;
    channels: number;
    bitsPerSample: number;
  }>;
  const first = parts[0];
  const totalPcmBytes = parts.reduce((sum, part) => sum + part.pcm.byteLength, 0);
  const combinedPcm = new Uint8Array(totalPcmBytes);
  let cursor = 0;
  for (const part of parts) {
    combinedPcm.set(part.pcm, cursor);
    cursor += part.pcm.byteLength;
  }

  return wrapPcm16ToWav(
    combinedPcm,
    first.sampleRate,
    first.channels,
    first.bitsPerSample,
  );
}

