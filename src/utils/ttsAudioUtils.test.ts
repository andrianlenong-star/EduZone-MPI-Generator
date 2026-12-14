import test from 'node:test';
import assert from 'node:assert/strict';
import {
  concatenateWavBytes,
  hasValidRiffWaveHeader,
  isRawPcmMimeType,
  normalizeServerTtsAudio,
  parsePcmMimeParams,
  parseWavHeaderMetadata,
  splitTextIntoTtsChunks,
  wrapPcm16ToWav,
} from './ttsAudioUtils.ts';

test('isRawPcmMimeType identifies L16, PCM, and raw mime strings accurately', () => {
  assert.equal(isRawPcmMimeType('audio/L16;codec=pcm;rate=24000'), true);
  assert.equal(isRawPcmMimeType('audio/pcm;rate=16000'), true);
  assert.equal(isRawPcmMimeType('audio/wav'), false);
  assert.equal(isRawPcmMimeType('audio/mpeg'), false);
});

test('parsePcmMimeParams extracts sampleRate, channels, and bitsPerSample', () => {
  const parsed = parsePcmMimeParams('audio/L16;codec=pcm;rate=24000;channels=2');
  assert.equal(parsed.isRawPcm, true);
  assert.equal(parsed.sampleRate, 24000);
  assert.equal(parsed.channels, 2);
  assert.equal(parsed.bitsPerSample, 16);

  const fallback = parsePcmMimeParams('audio/pcm');
  assert.equal(fallback.sampleRate, 24000);
  assert.equal(fallback.channels, 1);
});

test('wrapPcm16ToWav generates valid 44-byte RIFF/WAVE header and duration metadata', () => {
  // 24000 samples * 2 bytes/sample = 48000 bytes -> 1.0 second at 24kHz mono 16-bit
  const pcm = new Uint8Array(48000);
  pcm[0] = 0x10;
  pcm[1] = 0x20;
  const wav = wrapPcm16ToWav(pcm, 24000, 1, 16);

  assert.equal(wav.length, 48044);
  assert.equal(hasValidRiffWaveHeader(wav), true);

  const meta = parseWavHeaderMetadata(wav);
  assert.equal(meta.isValid, true);
  assert.equal(meta.sampleRate, 24000);
  assert.equal(meta.channels, 1);
  assert.equal(meta.bitsPerSample, 16);
  assert.equal(meta.dataByteLength, 48000);
  assert.equal(meta.durationSec, 1);
});

test('normalizeServerTtsAudio converts raw PCM to WAV and preserves native WAV', () => {
  const rawPcm = new Uint8Array(2400); // 0.05s at 24kHz 16-bit mono
  const pcmConverted = normalizeServerTtsAudio(
    rawPcm,
    'audio/L16;codec=pcm;rate=24000',
  );
  assert.equal(pcmConverted.conversionStatus, 'pcm_to_wav');
  assert.equal(pcmConverted.mimeType, 'audio/wav');
  assert.equal(pcmConverted.isValid, true);
  assert.equal(pcmConverted.byteLength, 2444);
  assert.equal(hasValidRiffWaveHeader(pcmConverted.audioBytes), true);

  // Native WAV passed through cleanly
  const nativeConverted = normalizeServerTtsAudio(
    pcmConverted.audioBytes,
    'audio/wav',
  );
  assert.equal(nativeConverted.conversionStatus, 'native_wav');
  assert.equal(nativeConverted.byteLength, 2444);
  assert.equal(nativeConverted.sampleRate, 24000);
});

test('normalizeServerTtsAudio rejects empty payload and passes through small non-PCM mock bytes', () => {
  const empty = normalizeServerTtsAudio(new Uint8Array(0), 'audio/wav');
  assert.equal(empty.conversionStatus, 'error');
  assert.equal(empty.isValid, false);

  // Short mock bytes like "FAKEAUDIO1" used in lightweight unit tests
  const mockBytes = new TextEncoder().encode('FAKEAUDIO1');
  const passthrough = normalizeServerTtsAudio(mockBytes, 'audio/wav');
  assert.equal(passthrough.conversionStatus, 'passthrough');
  assert.equal(passthrough.byteLength, mockBytes.length);
  assert.equal(passthrough.isValid, true);
});

test('splitTextIntoTtsChunks splits >1800 char text cleanly on sentence boundaries and concatenateWavBytes stitches valid WAV', () => {
  const sentence =
    'Belajar sains bersama karakter 3D EduZone sangat menyenangkan dan mudah dipahami siswa SD. ';
  const longText = sentence.repeat(30); // ~2670 chars
  assert.ok(longText.length > 2000);

  const chunks = splitTextIntoTtsChunks(longText, 1800);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length > 0 && chunk.length <= 1800);
  }
  assert.equal(chunks.join(' '), longText.trim());

  const wavA = wrapPcm16ToWav(new Uint8Array(24000), 24000, 1, 16); // 0.5s
  const wavB = wrapPcm16ToWav(new Uint8Array(24000), 24000, 1, 16); // 0.5s
  const merged = concatenateWavBytes([wavA, wavB]);

  assert.equal(hasValidRiffWaveHeader(merged), true);
  const meta = parseWavHeaderMetadata(merged);
  assert.equal(meta.isValid, true);
  assert.equal(meta.sampleRate, 24000);
  assert.equal(meta.channels, 1);
  assert.equal(meta.dataByteLength, 48000);
  assert.equal(meta.durationSec, 1);
});

