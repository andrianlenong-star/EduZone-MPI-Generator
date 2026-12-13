import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYBACK_SPEED_PRESETS,
  VOICE_PERSONAS,
  buildSpeechStyleInstruction,
  buildTtsCacheKey,
  computeSentenceTimeRanges,
  detectTextLanguage,
  findActiveSentenceIndex,
  formatAudioClock,
  getPersonaBrowserPitch,
  normalizeBcp47Lang,
  parseRetryDelaySeconds,
  parseTtsApiResponse,
  pickBestBrowserVoice,
  splitBilingualSegments,
  splitNarrationSentences,
  validateTtsRequestBody,
} from './ttsVoices.ts';

test('validateTtsRequestBody strips HTML tags and defaults invalid voices safely', () => {
  const result = validateTtsRequestBody({
    text: '<h2>Halo Siswa!</h2> <p>Mari belajar <b>ekosistem</b>.</p>',
    voiceName: 'UnknownVoice',
    styleKey: 'storyteller',
    language: 'id-ID',
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.text, 'Halo Siswa! Mari belajar ekosistem.');
    assert.equal(result.data.voiceName, 'Kore');
    assert.equal(result.data.styleKey, 'storyteller');
    assert.equal(result.data.language, 'id-ID');
    assert.ok(result.data.styleInstruction.includes('Indonesian'));
  }
});

test('validateTtsRequestBody rejects empty or overly long text', () => {
  const empty = validateTtsRequestBody({ text: '   <div></div>   ' });
  assert.equal(empty.ok, false);

  const tooLong = validateTtsRequestBody({ text: 'a'.repeat(2005) });
  assert.equal(tooLong.ok, false);
});

test('buildSpeechStyleInstruction generates English instruction for en-GB', () => {
  const instruction = buildSpeechStyleInstruction('studio_narrator', 'en-GB');
  assert.ok(instruction.includes('Cambridge International English'));
  assert.ok(instruction.includes('Avoid robotic'));
});

test('splitNarrationSentences splits paragraphs cleanly and removes HTML', () => {
  const sentences = splitNarrationSentences(
    '<p>Kalimat pertama! Kalimat kedua?</p>\nKalimat ketiga.',
  );
  assert.deepEqual(sentences, [
    'Kalimat pertama!',
    'Kalimat kedua?',
    'Kalimat ketiga.',
  ]);
});

test('parseTtsApiResponse handles non-JSON 404 text from static host gracefully', () => {
  const res404 = parseTtsApiResponse(404, false, 'The page could not be found');
  assert.equal(res404.ok, false);
  assert.ok(res404.error?.includes('404'));

  const resOk = parseTtsApiResponse(
    200,
    true,
    JSON.stringify({ audioBase64: 'UklGRg==', mimeType: 'audio/wav' }),
  );
  assert.equal(resOk.ok, true);
  assert.equal(resOk.audioBase64, 'UklGRg==');
  assert.equal(resOk.mimeType, 'audio/wav');

  const resErr = parseTtsApiResponse(
    500,
    false,
    JSON.stringify({ error: 'GEMINI_API_KEY belum diatur' }),
  );
  assert.equal(resErr.ok, false);
  assert.equal(resErr.error, 'GEMINI_API_KEY belum diatur');
});

test('computeSentenceTimeRanges and findActiveSentenceIndex map progress monotonically', () => {
  const ranges = computeSentenceTimeRanges(['Pendek.', 'Kalimat yang jauh lebih panjang sekali.']);
  assert.equal(ranges.length, 2);
  assert.equal(ranges[0].startRatio, 0);
  assert.equal(ranges[1].endRatio, 1);
  assert.equal(findActiveSentenceIndex(ranges, 0), 0);
  assert.equal(findActiveSentenceIndex(ranges, 0.9), 1);
  assert.equal(findActiveSentenceIndex(ranges, 1), 1);
});

test('pickBestBrowserVoice prioritizes Natural and Google voices over basic local voices', () => {
  const mockVoices = [
    { name: 'Microsoft Andika - Indonesian', lang: 'id-ID', localService: true },
    { name: 'Google Bahasa Indonesia', lang: 'id-ID', localService: false },
    { name: 'Microsoft Gadis Online (Natural) - Indonesian', lang: 'id-ID', localService: false },
    { name: 'Microsoft Ardi Online (Natural) - Indonesian', lang: 'id-ID', localService: false },
    { name: 'Google UK English Female', lang: 'en-GB', localService: false },
  ];

  const pickedFemale = pickBestBrowserVoice(mockVoices, 'id-ID', 'Kore');
  assert.equal(pickedFemale?.name, 'Microsoft Gadis Online (Natural) - Indonesian');

  const pickedMale = pickBestBrowserVoice(mockVoices, 'id-ID', 'Charon');
  assert.equal(pickedMale?.name, 'Microsoft Ardi Online (Natural) - Indonesian');

  const pickedEn = pickBestBrowserVoice(mockVoices, 'en-GB', 'Kore');
  assert.equal(pickedEn?.name, 'Google UK English Female');

  // Even a basic local Indonesian voice (or Android ind-ID) must beat an online Google Malay fallback
  const androidVoices = [
    { name: 'Google Malay Malaysia', lang: 'ms-MY', localService: false },
    { name: 'Indonesian Indonesia', lang: 'ind-ID', localService: true },
  ];
  const pickedAndroidId = pickBestBrowserVoice(androidVoices, 'id-ID', 'Kore');
  assert.equal(pickedAndroidId?.name, 'Indonesian Indonesia');

  // Only fall back to Malay Malaysia when zero Indonesian voices exist
  const noIndonesianVoices = [
    { name: 'Malay Malaysia', lang: 'ms-MY', localService: true },
    { name: 'English United States', lang: 'en-US', localService: true },
  ];
  const pickedFallback = pickBestBrowserVoice(noIndonesianVoices, 'id-ID', 'Kore');
  assert.equal(pickedFallback?.name, 'Malay Malaysia');

  assert.ok(getPersonaBrowserPitch('Charon') < getPersonaBrowserPitch('Zephyr'));
});

test('buildTtsCacheKey differentiates model, promptVersion, voice, language, and normalized text', () => {
  const k1 = buildTtsCacheKey({
    text: 'Halo   dunia',
    model: 'gemini-3.8-flash-lite-tts',
    language: 'id-ID',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    promptVersion: 'v2.1-prosody',
  });
  const k2 = buildTtsCacheKey({
    text: 'Halo dunia',
    model: 'gemini-3.8-flash-lite-tts',
    language: 'id-ID',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    promptVersion: 'v2.1-prosody',
  });
  const k3 = buildTtsCacheKey({
    text: 'Halo dunia',
    model: 'gemini-3.8-flash-tts',
    language: 'id-ID',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    promptVersion: 'v2.1-prosody',
  });
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.equal(parseRetryDelaySeconds('Please retry in 45s'), 45);
});

test('detectTextLanguage and splitBilingualSegments handle English, Indonesian, and mixed sentences accurately', () => {
  assert.equal(
    detectTextLanguage('Welcome to EduZone Interactive Learning Media for Cambridge Science!'),
    'en-GB',
  );
  assert.equal(
    detectTextLanguage('Tumbuhan hijau berperan sebagai produsen melalui fotosintesis.'),
    'id-ID',
  );

  // Cambridge demo sentence with "EduZone" and "Media" must stay 100% en-GB
  assert.deepEqual(
    splitBilingualSegments(
      'Welcome to EduZone Interactive Learning Media for Cambridge Science!',
      'en-GB',
    ),
    [
      {
        text: 'Welcome to EduZone Interactive Learning Media for Cambridge Science!',
        lang: 'en-GB',
      },
    ],
  );

  // Indonesian words with double-e ("seekor", "keempat") must stay 100% id-ID
  assert.deepEqual(
    splitBilingualSegments(
      'Seekor kelinci memakan daun pada tahap keempat.',
      'id-ID',
    ),
    [
      {
        text: 'Seekor kelinci memakan daun pada tahap keempat.',
        lang: 'id-ID',
      },
    ],
  );

  const mixed = splitBilingualSegments(
    'Klik tombol Play untuk mencoba Text-to-Speech di browser.',
    'id-ID',
  );
  assert.deepEqual(mixed, [
    { text: 'Klik tombol', lang: 'id-ID' },
    { text: 'Play', lang: 'en-GB' },
    { text: 'untuk mencoba', lang: 'id-ID' },
    { text: 'Text-to-Speech', lang: 'en-GB' },
    { text: 'di', lang: 'id-ID' },
    { text: 'browser.', lang: 'en-GB' },
  ]);

  const mixedExpanded = splitBilingualSegments(
    'Saya suka makan fried rice dan fresh orange juice di home.',
    'id-ID',
  );
  assert.deepEqual(mixedExpanded, [
    { text: 'Saya suka makan', lang: 'id-ID' },
    { text: 'fried rice', lang: 'en-GB' },
    { text: 'dan', lang: 'id-ID' },
    { text: 'fresh orange juice', lang: 'en-GB' },
    { text: 'di', lang: 'id-ID' },
    { text: 'home.', lang: 'en-GB' },
  ]);

  const quotedEnglish = splitBilingualSegments(
    'Contoh kalimat bahasa Inggris: My name is Rina, nice to meet you!',
    'id-ID',
  );
  assert.deepEqual(quotedEnglish, [
    { text: 'Contoh kalimat bahasa Inggris:', lang: 'id-ID' },
    { text: 'My name is Rina, nice to meet you!', lang: 'en-GB' },
  ]);

  const arabicMixed = splitBilingualSegments(
    'Membaca basmalah: بسم الله الرحمن sebelum belajar.',
    'id-ID',
  );
  assert.deepEqual(arabicMixed, [
    { text: 'Membaca basmalah:', lang: 'id-ID' },
    { text: 'بسم الله الرحمن', lang: 'ar-SA' },
    { text: 'sebelum belajar.', lang: 'id-ID' },
  ]);

  assert.equal(normalizeBcp47Lang('ind-ID'), 'id-ID');
  assert.equal(normalizeBcp47Lang('eng-USA'), 'en-US');
  assert.equal(normalizeBcp47Lang('en_US'), 'en-US');

  const androidEn = pickBestBrowserVoice(
    [
      { name: 'Indonesian Indonesia', lang: 'ind-ID', localService: true },
      { name: 'English India', lang: 'en-IN', localService: true },
      { name: 'English United States', lang: 'eng-USA', localService: true },
    ],
    'en-GB',
    'Kore',
  );
  assert.equal(androidEn?.name, 'English United States');
});

test('VOICE_PERSONAS expose gender labels, PLAYBACK_SPEED_PRESETS cover 0.75x-1.5x, expressionLevel changes style & cache key, and formatAudioClock formats mm:ss', () => {
  assert.ok(VOICE_PERSONAS.some((p) => p.genderLabel === 'Perempuan'));
  assert.ok(VOICE_PERSONAS.some((p) => p.genderLabel === 'Laki-laki'));
  assert.deepEqual([...PLAYBACK_SPEED_PRESETS], [0.75, 1.0, 1.25, 1.5]);

  assert.equal(formatAudioClock(0), '00:00');
  assert.equal(formatAudioClock(75), '01:15');
  assert.equal(formatAudioClock(-4), '00:00');

  const calmInst = buildSpeechStyleInstruction('studio_narrator', 'id-ID', 'calm');
  const expInst = buildSpeechStyleInstruction('studio_narrator', 'id-ID', 'expressive');
  assert.notEqual(calmInst, expInst);
  assert.ok(calmInst.includes('Indonesian elementary school teacher'));

  const validated = validateTtsRequestBody({
    text: 'Mari belajar siklus air.',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    expressionLevel: 'expressive',
    language: 'id-ID',
  });
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.data.expressionLevel, 'expressive');
  }

  const kDefault = buildTtsCacheKey({
    text: 'Halo',
    model: 'gemini-3.8-flash-lite-tts',
    language: 'id-ID',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    promptVersion: 'v2.2-natural-guru',
  });
  const kExp = buildTtsCacheKey({
    text: 'Halo',
    model: 'gemini-3.8-flash-lite-tts',
    language: 'id-ID',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    expressionLevel: 'expressive',
    promptVersion: 'v2.2-natural-guru',
  });
  assert.notEqual(kDefault, kExp);
});




