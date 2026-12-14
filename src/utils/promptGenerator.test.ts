import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRECT_EXECUTION_HEADER,
  generatePromptText,
  validatePromptInput,
  EXAMPLE_DATA,
  EXAMPLE_TTS_DATA,
  getReadyToUseTTSCode,
  isCambridgeSelection,
  subjectLabels,
  type MediaType,
  type SubjectType,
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

test('generatePromptText places DIRECT_EXECUTION_HEADER at the very top for all media types', () => {
  const mediaTypes: MediaType[] = ['tts_feature', 'app_game', 'presentation', 'module', 'video_script', 'quiz'];
  for (const mediaType of mediaTypes) {
    const prompt = generatePromptText({
      ...EXAMPLE_DATA,
      mediaType,
    });
    assert.ok(prompt.startsWith('EXECUTION DIRECTIVE: BUILD THE COMPLETE MPI APPLICATION IMMEDIATELY.'));
    assert.ok(prompt.startsWith(DIRECT_EXECUTION_HEADER));
    assert.ok(prompt.includes('DIRECT MPI BUILD MODE'));
    assert.ok(prompt.includes('DILARANG menghasilkan: Rancangan MPI, Proposal MPI, Blueprint aplikasi'));
    assert.ok(prompt.includes('DILARANG berhenti setelah membuat analisis'));
    assert.ok(prompt.includes('Halaman pembuka interaktif'));
    assert.ok(prompt.includes('LKPD digital'));
    assert.ok(prompt.includes('pembahasan jawaban'));
    assert.ok(prompt.includes('Refleksi'));
    assert.ok(prompt.includes('HANYA JIKA RELEVAN'));
    assert.ok(prompt.includes('VALIDASI PASCA-BUILD & LAPORAN AKHIR SINGKAT'));
    assert.ok(prompt.includes('Status build, Jumlah modul, Fitur yang berfungsi, Status visual, Status TTS, Status kuis, Status simulasi'));
  }
});

test('generatePromptText generates valid Direct Execution prompt with EXAMPLE_DATA', () => {
  const prompt = generatePromptText(EXAMPLE_DATA);
  assert.ok(prompt.includes('Senior AI Application Builder'));
  assert.ok(prompt.includes('Kurikulum Merdeka di Indonesia'));
  assert.ok(prompt.includes('🔹 Topik Materi: Konsep Dasar Tata Surya (Planet-planet dan Karakteristiknya)'));
  assert.ok(prompt.includes('[MODE EKSEKUSI LANGSUNG: APLIKASI WEB MPI INTERAKTIF LENGKAP (100% FREE TIER & TAMPILAN BERSIH)]'));
});

test('generatePromptText handles tts_feature direct execution instructions', () => {
  const prompt = generatePromptText(EXAMPLE_TTS_DATA);
  assert.ok(prompt.includes('[MODE EKSEKUSI LANGSUNG: APLIKASI MPI LENGKAP + FITUR TTS GEMINI NEURAL FREE TIER & TAMPILAN BERSIH]'));
  assert.ok(prompt.includes('gemini-3.8-flash-lite-tts'));
  assert.ok(prompt.includes('gemini-3.8-flash-tts'));
  assert.ok(prompt.includes('speechMetadata.style'));
  assert.ok(prompt.includes('preservesPitch = true'));
  assert.ok(prompt.includes('0.75x'));
  assert.ok(prompt.includes('0.8x'));
  assert.ok(prompt.includes('DILARANG menjadikan suara browser'));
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

    assert.ok(prompt.startsWith(DIRECT_EXECUTION_HEADER));
    assert.ok(prompt.includes('Kurikulum Internasional Cambridge (Cambridge International Curriculum)'));
    assert.ok(prompt.includes('🔹 Kurikulum & Stage: Cambridge International Curriculum - Cambridge Primary (Stage 1 - 6 / Kelas 1 - 6)'));
    assert.ok(prompt.includes(`🔹 Mata Pelajaran: ${subjectLabels[subject]}`));
    assert.ok(prompt.includes('Cambridge Inquiry'));
    assert.equal(prompt.includes('berbasis Kurikulum Merdeka di Indonesia'), false);
  }
});

test('generatePromptText enforces clean MPI layout and Free Tier TTS without 3D stage, audio visualizer, characters, or paid image APIs', () => {
  const ttsPrompt = generatePromptText(EXAMPLE_TTS_DATA);
  assert.ok(ttsPrompt.includes('TANPA panggung 3D'));
  assert.ok(ttsPrompt.includes('TANPA visualizer audio'));
  assert.equal(ttsPrompt.includes('EduZone 3D Animated Illustration Engine'), false);
  assert.equal(ttsPrompt.includes('eduzone3DEngine'), false);
  assert.equal(ttsPrompt.includes('eduzone-3d-stage'), false);
  assert.equal(ttsPrompt.includes('/api/illustration'), false);
  assert.equal(ttsPrompt.includes('gemini-3.1-flash-lite-image'), false);
  assert.equal(ttsPrompt.includes('Nano Banana'), false);
  assert.equal(/(budi|dino|sari|kiki|raka|lobi)/i.test(ttsPrompt), false);

  const appPrompt = generatePromptText(EXAMPLE_DATA);
  assert.ok(appPrompt.includes('TANPA panggung 3D'));
  assert.ok(appPrompt.includes('gemini-3.8-flash-lite-tts'));
  assert.equal(appPrompt.includes('EduZone 3D Animated Illustration Engine'), false);
  assert.equal(appPrompt.includes('gemini-3.1-flash-lite-image'), false);
  assert.equal(appPrompt.includes('Nano Banana'), false);
});

test('getReadyToUseTTSCode defaults to studio_ai Free Tier TTS with clean layout and no 3D stage or audio visualizer', () => {
  const code = getReadyToUseTTSCode();
  assert.ok(code.includes('MODUL NEURAL AI TTS (100% FREE TIER — TAMPILAN BERSIH)'));
  assert.ok(code.includes('ANDRIAN, S.S.Gr.'));
  assert.ok(code.includes("let engine = 'studio_ai';"));
  assert.ok(code.includes('<option value="studio_ai" selected>'));
  assert.ok(code.includes('/api/tts'));
  assert.ok(code.includes("credentials: 'include'"));
  assert.ok(code.includes("'X-Requested-With': 'XMLHttpRequest'"));
  assert.ok(code.includes('gemini-3.8-flash-lite-tts'));
  assert.ok(code.includes('gemini-3.8-flash-tts'));
  assert.equal(code.includes('eduzone3DEngine'), false);
  assert.equal(code.includes('eduzone-3d-stage'), false);
  assert.equal(code.includes('three.module.js'), false);
  assert.equal(code.includes('https://esm.sh/three@0.187.0'), false);
  assert.equal(code.includes('OrbitControls'), false);
  assert.equal(code.includes('RoomEnvironment'), false);
  assert.equal(code.includes('Visualizer'), false);
  assert.ok(code.includes('tts-bridge-panel'));
  assert.equal(/(budi|dino|sari|kiki|raka|lobi)/i.test(code), false);
  assert.ok(code.includes('eduzoneNeuralTTS.play()'));
  assert.ok(code.includes('eduzoneNeuralTTS.pause()'));
  assert.ok(code.includes('eduzoneNeuralTTS.resume()'));
  assert.ok(code.includes('eduzoneNeuralTTS.stop()'));
  assert.ok(code.includes('eduzoneNeuralTTS.replay()'));
  assert.ok(code.includes('eduzoneNeuralTTS.prev()'));
  assert.ok(code.includes('eduzoneNeuralTTS.next()'));
  assert.ok(code.includes('value="0.75"'));
  assert.ok(code.includes('value="1.25"'));
  assert.ok(code.includes('value="1.5"'));
  assert.ok(code.includes('tts-seek-slider'));
  assert.ok(code.includes('tts-volume-slider'));
  assert.ok(code.includes('CATATAN AUDIT INTEGRASI GEMINI CANVAS & AUTH LINTAS DOMAIN'));
  assert.ok(code.includes('preservesPitch = true'));
  assert.ok(code.includes('tts-highlight'));
  assert.ok(code.includes('splitBilingualSegments'));
  assert.ok(code.includes('activeUtterance'));
  assert.equal(code.includes('eduzoneVectorEngine'), false);
  assert.equal(code.includes('AI Vector Illustration Engine'), false);
  assert.equal(code.includes('/api/illustration'), false);
  assert.equal(code.includes('gemini-3.1-flash-lite-image'), false);
  assert.equal(code.includes('eduzoneNanoBanana'), false);
  assert.ok(code.includes('Fredoka'));
  assert.ok(code.includes('Nunito'));
  assert.ok(code.includes('eduzone-sd-pastel'));
  assert.ok(code.includes('#FEF9C3'));
  assert.ok(code.includes('#1E1B4B'));
  assert.ok(code.includes('<option value="Puck" selected>Kak Bima'));
  assert.ok(code.includes("let voiceName = 'Puck';"));
  assert.ok(code.includes("styleKey: 'storyteller'"));

  const bridgedCode = getReadyToUseTTSCode('https://eduzone.example.com/');
  assert.ok(bridgedCode.includes("const DEFAULT_API_BASE = 'https://eduzone.example.com';"));
  assert.ok(bridgedCode.includes("credentials: 'omit'"));
  assert.ok(bridgedCode.includes("credentials: 'include'"));

  const bridgedPrompt = generatePromptText(EXAMPLE_TTS_DATA, 'https://eduzone.example.com/');
  assert.ok(bridgedPrompt.includes('https://eduzone.example.com/api/tts'));
  assert.ok(bridgedPrompt.includes('Fredoka'));
  assert.ok(bridgedPrompt.includes('Nunito'));
  assert.ok(bridgedPrompt.includes('PASTEL'));
  assert.ok(bridgedPrompt.includes("voice default `Puck`"));
  assert.ok(bridgedPrompt.includes("`styleKey: 'storyteller'`"));
  assert.equal(bridgedPrompt.includes('https://esm.sh/three@0.187.0'), false);
});

