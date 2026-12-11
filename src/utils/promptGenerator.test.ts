import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePromptText,
  validatePromptInput,
  EXAMPLE_DATA,
  EXAMPLE_TTS_DATA,
  getReadyToUseTTSCode,
  isCambridgeSelection,
  subjectLabels,
  SubjectType,
} from './promptGenerator.ts';

test('validatePromptInput rejects empty fields', () => {
  const result1 = validatePromptInput('', '');
  assert.equal(result1.isValid, false);
  assert.ok(result1.errorMessage?.includes('Topik Materi'));

  const result2 = validatePromptInput('Fisika', '');
  assert.equal(result2.isValid, false);

  const result3 = validatePromptInput('  Fisika  ', '  SMA  ');
  assert.equal(result3.isValid, true);
});

test('generatePromptText generates valid prompt with EXAMPLE_DATA', () => {
  const prompt = generatePromptText(EXAMPLE_DATA);
  assert.ok(prompt.includes('Ahli Desain Instruksional'));
  assert.ok(prompt.includes('Kurikulum Merdeka di Indonesia'));
  assert.ok(prompt.includes('🔹 Topik Materi: Konsep Dasar Tata Surya (Planet-planet dan Karakteristiknya)'));
  assert.ok(prompt.includes('[INSTRUKSI FORMAT OUTPUT: APLIKASI WEB CANVAS (100% FREE TIER)]'));
});

test('generatePromptText handles tts_feature output instructions', () => {
  const prompt = generatePromptText(EXAMPLE_TTS_DATA);
  assert.ok(prompt.includes('[INSTRUKSI FORMAT OUTPUT: FITUR TEXT-TO-SPEECH (TTS) GEMINI NEURAL FREE TIER & AI VECTOR ENGINE UNTUK MPI]'));
  assert.ok(prompt.includes('gemini-3.8-flash-lite-tts'));
  assert.ok(prompt.includes('speechMetadata.style'));
  assert.ok(prompt.includes('preservesPitch = true'));
  assert.ok(prompt.includes('0.8x'));
});

test('isCambridgeSelection detects Cambridge subjects and phases', () => {
  assert.equal(isCambridgeSelection('cambridge_math'), true);
  assert.equal(isCambridgeSelection('cambridge_english'), true);
  assert.equal(isCambridgeSelection('cambridge_science'), true);
  assert.equal(isCambridgeSelection('cambridge_ict'), true);
  assert.equal(isCambridgeSelection('ipas', 'cambridge_primary'), true);
  assert.equal(isCambridgeSelection('ipas', 'fase_c'), false);
});

test('generatePromptText adapts framing for all 4 Cambridge International Curriculum subjects', () => {
  const cambridgeSubjects: SubjectType[] = [
    'cambridge_math',
    'cambridge_english',
    'cambridge_science',
    'cambridge_ict',
  ];

  for (const subject of cambridgeSubjects) {
    const prompt = generatePromptText({
      topic: 'Fractions and Decimals',
      audience: 'Cambridge Primary Stage 5 Students',
      phase: 'cambridge_primary',
      subject,
      mediaType: 'app_game',
      objective: 'Students understand equivalent fractions interactively.',
      tone: 'fun',
    });

    assert.ok(prompt.includes('Kurikulum Internasional Cambridge (Cambridge International Curriculum)'));
    assert.ok(prompt.includes('🔹 Kurikulum & Stage: Cambridge International Curriculum - Cambridge Primary (Stage 1 - 6 / Kelas 1 - 6)'));
    assert.ok(prompt.includes(`🔹 Mata Pelajaran: ${subjectLabels[subject]}`));
    assert.ok(prompt.includes('CAMBRIDGE INQUIRY'));
    assert.equal(prompt.includes('berbasis Kurikulum Merdeka di Indonesia'), false);
  }
});

test('generatePromptText sets Gemini Neural TTS Free Tier and AI Vector Illustration Engine without paid Nano Banana', () => {
  const ttsPrompt = generatePromptText(EXAMPLE_TTS_DATA);
  assert.ok(ttsPrompt.includes('[INSTRUKSI FORMAT OUTPUT: FITUR TEXT-TO-SPEECH (TTS) GEMINI NEURAL FREE TIER & AI VECTOR ENGINE UNTUK MPI]'));
  assert.ok(ttsPrompt.includes('gemini-3.8-flash-lite-tts'));
  assert.ok(ttsPrompt.includes('gemini-3.8-flash-tts'));
  assert.ok(ttsPrompt.includes('gemini-4-hydrogen'));
  assert.ok(ttsPrompt.includes('AI Vector Illustration Engine'));
  assert.equal(ttsPrompt.includes('gemini-3.1-flash-lite-image'), false);
  assert.equal(ttsPrompt.includes('Nano Banana'), false);
  assert.ok(ttsPrompt.includes('DILARANG menjadikan suara browser'));
  assert.ok(ttsPrompt.includes('speechMetadata.style'));
  assert.ok(ttsPrompt.includes('preservesPitch = true'));
  assert.ok(ttsPrompt.includes('0.8x'));

  const appPrompt = generatePromptText(EXAMPLE_DATA);
  assert.ok(appPrompt.includes('gemini-3.8-flash-lite-tts'));
  assert.ok(appPrompt.includes('gemini-4-hydrogen'));
  assert.ok(appPrompt.includes('/api/illustration'));
  assert.equal(appPrompt.includes('gemini-3.1-flash-lite-image'), false);
  assert.equal(appPrompt.includes('Nano Banana'), false);
});

test('getReadyToUseTTSCode defaults to studio_ai Gemini Neural Free Tier TTS and includes AI Vector Illustration Engine', () => {
  const code = getReadyToUseTTSCode();
  assert.ok(code.includes('MODUL NEURAL AI TTS & AI VECTOR ILLUSTRATION ENGINE EDUZONE MPI'));
  assert.ok(code.includes('ANDRIAN, S.S.Gr.'));
  assert.ok(code.includes("let engine = 'studio_ai';"));
  assert.ok(code.includes('<option value="studio_ai" selected>'));
  assert.ok(code.includes('/api/tts'));
  assert.ok(code.includes('gemini-3.8-flash-lite-tts'));
  assert.ok(code.includes('gemini-3.8-flash-tts'));
  assert.ok(code.includes('/api/illustration'));
  assert.ok(code.includes('gemini-4-hydrogen'));
  assert.ok(code.includes('eduzoneVectorEngine'));
  assert.equal(code.includes('gemini-3.1-flash-lite-image'), false);
  assert.equal(code.includes('eduzoneNanoBanana'), false);
  assert.ok(code.includes('preservesPitch = true'));
  assert.ok(code.includes('tts-highlight'));
  assert.ok(code.includes('splitBilingualSegments'));
  assert.ok(code.includes('activeUtterance'));
});
