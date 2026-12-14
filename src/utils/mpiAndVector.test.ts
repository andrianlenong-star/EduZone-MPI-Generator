import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import {
  BLOCKED_PAID_MODELS,
  assertFreeTierModelAllowed,
  buildFreeTierAuditReport,
} from './freeTierGuard.ts';
import {
  buildDeterministicVectorScene,
  detectThemeFromTopic,
  sanitizeVectorSceneSpec,
} from './vectorIllustration.ts';
import {
  buildFullLessonNarration,
  buildMpiStandaloneHtml,
  createOfflineSampleMpiLesson,
} from './mpiContent.ts';
import {
  type MpiTextGeneratorClient,
  generateMpiLesson,
  generateVectorIllustration,
  getMpiMonitorSnapshot,
  resetServerMpiStateForTesting,
} from './mpiServer.ts';
import { applyCorsHeaders } from './vercelHttp.ts';

function createTempMpiStore(label: string): string {
  return path.join(
    os.tmpdir(),
    `eduzone-mpi-test-${label}-${process.pid}-${Date.now()}.json`,
  );
}

test('FreeTierGuard allows verified free-tier models and blocks all paid models with 403', () => {
  const ttsDefault = assertFreeTierModelAllowed(undefined, 'tts');
  assert.equal(ttsDefault.ok, true);
  if (ttsDefault.ok) assert.equal(ttsDefault.model, 'gemini-3.8-flash-lite-tts');

  const ttsAlt = assertFreeTierModelAllowed('gemini-3.8-flash-tts', 'tts');
  assert.equal(ttsAlt.ok, true);
  if (ttsAlt.ok) assert.equal(ttsAlt.model, 'gemini-3.8-flash-tts');

  const textDefault = assertFreeTierModelAllowed(undefined, 'text');
  assert.equal(textDefault.ok, true);
  if (textDefault.ok) assert.equal(textDefault.model, 'gemini-4-hydrogen');

  const textLiteAlt = assertFreeTierModelAllowed('gemini-3.5-flash-lite', 'text');
  assert.equal(textLiteAlt.ok, true);
  if (textLiteAlt.ok) assert.equal(textLiteAlt.model, 'gemini-3.5-flash-lite');

  for (const paidModel of [
    ...BLOCKED_PAID_MODELS,
    'gemini-3.1-flash-image',
    'gemini-3.1-flash-lite-image',
    'gemini-3-pro-image',
    'imagen-3.0-generate-002',
    'custom-image-endpoint',
  ]) {
    const resText = assertFreeTierModelAllowed(paidModel, 'text');
    assert.equal(resText.ok, false);
    if (!resText.ok) {
      assert.equal(resText.status, 403);
      assert.equal(resText.errorCode, 'MODEL_NOT_ALLOWED_PAID_GUARD');
    }

    const resTts = assertFreeTierModelAllowed(paidModel, 'tts');
    assert.equal(resTts.ok, false);
    if (!resTts.ok) {
      assert.equal(resTts.status, 403);
      assert.equal(resTts.errorCode, 'MODEL_NOT_ALLOWED_PAID_GUARD');
    }

    const resImg = assertFreeTierModelAllowed(paidModel, 'image');
    assert.equal(resImg.ok, false);
    assert.equal(resImg.status, 403);
    assert.equal(resImg.errorCode, 'MODEL_NOT_ALLOWED_PAID_GUARD');
  }

  const audit = buildFreeTierAuditReport();
  assert.equal(audit.hardFreeMode, true);
  assert.equal(audit.zeroPaidApiMode, true);
  assert.equal(audit.cloudBillingEnabled, false);
  assert.equal(audit.paidFallbackEnabled, false);
  assert.ok(audit.models.some((m) => m.model === 'gemini-3.5-flash-lite'));
  assert.ok(audit.quotaEstimate.quotaIndicatorMeaning.includes('.data/'));
  assert.ok(audit.quotaEstimate.officialGoogleLimitsNote.includes('Google AI Studio'));
});

test('VectorIllustration sanitizes XSS/out-of-bounds coordinates and detects subjects accurately', () => {
  assert.equal(detectThemeFromTopic('Pecahan 3/4 dan Desimal', 'Matematika'), 'fractions_math');
  assert.equal(detectThemeFromTopic('Siklus Air dan Hujan', 'IPAS'), 'water_cycle');
  assert.equal(detectThemeFromTopic('Planet di Tata Surya', 'Science'), 'solar_system');

  const sanitized = sanitizeVectorSceneSpec(
    {
      title: '<script>alert(1)</script> Pecahan Sederhana',
      theme: 'fractions_math',
      composition: 'split_comparison',
      palette: {
        skyTop: 'javascript:evil()',
        ground: '#fde68a',
      },
      characters: [
        { name: 'Kiki<br>', role: 'kiki', pose: 'pointing', x: -20, y: 999 },
      ],
      elements: [
        {
          kind: 'fraction_pie',
          x: 200,
          y: -10,
          scale: 9,
          color: 'red;position:fixed',
          detail: '3/4',
        },
      ],
    },
    { topic: 'Pecahan' },
  );

  assert.equal(sanitized.title.includes('<script>'), false);
  assert.ok(sanitized.palette.skyTop.startsWith('#'));
  assert.equal(sanitized.characters.length, 0);
  assert.equal(sanitized.elements[0].x, 94);
  assert.equal(sanitized.elements[0].y, 12);
  assert.equal(sanitized.elements[0].scale, 1.8);
  assert.ok(sanitized.elements[0].color.startsWith('#'));

  const deterministic = buildDeterministicVectorScene({
    title: 'Siklus Air SD',
    topic: 'Siklus Air',
  });
  assert.equal(deterministic.theme, 'water_cycle');
  assert.equal(deterministic.characters.length, 0);
  assert.ok(deterministic.elements.length >= 4);
});

test('mpiServer generates full lesson & vector scenes in 1 call, caches 24h, enforces 403 paid guard & 429 zero-retry', async () => {
  const storePath = createTempMpiStore('lesson');
  await resetServerMpiStateForTesting(storePath);
  const nowMs = 1_700_000_000_000;
  let calls = 0;

  const mockClient: MpiTextGeneratorClient = {
    models: {
      generateContent: async () => {
        calls += 1;
        return {
          text: JSON.stringify({
            title: 'Mengenal Pecahan 1/2 dan 3/4',
            apersepsi: 'Pernahkah kamu membagi kue ulang tahun menjadi potongan yang sama besar?',
            concepts: [
              {
                id: 'c1',
                heading: 'Apa itu Pembilang dan Penyebut?',
                narrationText: 'Angka di atas disebut pembilang dan angka di bawah disebut penyebut.',
                keyTerm: 'Pembilang',
                visualFocus: 'Diagram lingkaran 3/4',
                sceneHint: 'Pecahan 3/4 kue',
                vectorScene: {
                  title: 'Mengenal Pecahan 3/4',
                  subtitle: '3 bagian diarsir dari 4 bagian sama besar',
                  theme: 'fractions_math',
                  composition: 'split_comparison',
                  palette: {
                    skyTop: '#fef3c7',
                    skyBottom: '#fffbeb',
                    ground: '#fde68a',
                    accent: '#4f46e5',
                    accentSoft: '#e0e7ff',
                    highlight: '#f97316',
                  },
                  characters: [{ name: 'Kiki', role: 'kiki', pose: 'pointing', x: 16, y: 76 }],
                  elements: [
                    { kind: 'fraction_pie', x: 42, y: 48, scale: 1.2, color: '#4f46e5', detail: '3/4' },
                  ],
                  annotations: [{ text: '3/4 Bagian', x: 42, y: 20 }],
                },
              },
            ],
            simulation: {
              title: 'Simulasi Pembagian Kue',
              instruction: 'Geser nilai pembagian bagian kue.',
              variableLabel: 'Bagian Diambil',
              minLabel: 'Sedikit',
              maxLabel: 'Penuh',
              unit: '%',
              initialValue: 50,
              outcomes: [
                { threshold: 0, label: 'Kurang', effectSummary: 'Baru seperempat bagian.', tone: 'low' },
                { threshold: 50, label: 'Setengah', effectSummary: 'Tepat 1/2 bagian kue!', tone: 'balanced' },
              ],
            },
            summaryNarration: 'Pecahan membantu kita membagi benda secara adil.',
            quiz: [
              {
                id: 'q1',
                question: 'Pada pecahan 3/4, angka 4 disebut apa?',
                options: ['Penyebut', 'Pembilang', 'Hasil kali'],
                correctIndex: 0,
                feedbackCorrect: 'Benar! Angka di bawah disebut penyebut.',
                feedbackWrong: 'Belum tepat, angka bawah adalah penyebut.',
              },
            ],
          }),
        };
      },
    },
  };

  try {
    // 1. Blocked paid model must fail with 403 before touching Gemini
    const paidRes = await generateMpiLesson(
      { topic: 'Pecahan', model: 'gemini-3.1-flash-lite-image' },
      { client: mockClient, now: () => nowMs, quotaStorePath: storePath },
    );
    assert.equal(paidRes.status, 403);
    assert.equal(paidRes.payload.errorCode, 'MODEL_NOT_ALLOWED_PAID_GUARD');
    assert.equal(calls, 0);

    // 2. First Free Tier call succeeds and pads to 3 varied concepts
    const res1 = await generateMpiLesson(
      { topic: 'Pecahan SD', audience: 'Siswa Kelas 4', subject: 'matematika', phase: 'fase_b' },
      { client: mockClient, now: () => nowMs, quotaStorePath: storePath },
    );
    assert.equal(res1.status, 200);
    assert.equal(res1.payload.cached, false);
    assert.equal(calls, 1);
    const lesson = res1.payload.lesson as ReturnType<typeof createOfflineSampleMpiLesson>;
    assert.equal(lesson.concepts.length, 3);
    assert.ok(buildFullLessonNarration(lesson).includes('Mengenal Pecahan'));

    // Standalone HTML export embeds clean SVG, Studio AI Bridge & 7 audio controls without 3D stage or audio visualizer
    const html = buildMpiStandaloneHtml(
      lesson,
      { c1: '<svg><circle /></svg>' },
      'data:audio/wav;base64,UklGRg==',
      { c1: 'data:image/png;base64,iVBORw0KGgo=' },
      'https://eduzone.example.com/',
    );
    assert.ok(html.includes('Mengenal Pecahan'));
    assert.ok(html.includes('<svg><circle /></svg>'));
    assert.ok(html.includes('playMpiAudio()'));
    assert.ok(html.includes('pauseMpiAudio()'));
    assert.ok(html.includes('resumeMpiAudio()'));
    assert.ok(html.includes('stopMpiAudio()'));
    assert.ok(html.includes('replayMpiAudio()'));
    assert.ok(html.includes('prevMpiSentence()'));
    assert.ok(html.includes('nextMpiSentence()'));
    assert.ok(html.includes('setMpiRate(0.75)'));
    assert.ok(html.includes('setMpiRate(1.5)'));
    assert.ok(html.includes('audio-seek'));
    assert.ok(html.includes('audio-vol'));
    assert.ok(html.includes('mpi-bridge-panel'));
    assert.ok(html.includes('https://eduzone.example.com'));
    assert.equal(html.includes('interactive-3d-stage'), false);
    assert.equal(html.includes('bootInteractive3D'), false);
    assert.equal(html.includes('https://esm.sh/three@0.187.0'), false);
    assert.equal(html.includes('RoomEnvironment.js'), false);
    assert.equal(html.includes('OrbitControls.js'), false);
    assert.equal(html.includes('THREE.Clock'), false);
    assert.equal(/(budi|dino|sari|kiki|raka|lobi)/i.test(html), false);
    assert.ok(html.includes('Fredoka'));
    assert.ok(html.includes('Nunito'));
    assert.ok(html.includes('card-header'));
    assert.ok(html.includes('card-sim'));
    assert.ok(html.includes('#fef9c3'));
    assert.ok(html.includes('#1e1b4b'));
    assert.ok(html.includes("voiceName: 'Puck'"));
    assert.ok(html.includes("styleKey: 'storyteller'"));

    // 3. Second identical call hits 24h server cache (0 new calls)
    const res2 = await generateMpiLesson(
      { topic: 'Pecahan SD', audience: 'Siswa Kelas 4', subject: 'matematika', phase: 'fase_b' },
      { client: mockClient, now: () => nowMs + 5000, quotaStorePath: storePath },
    );
    assert.equal(res2.status, 200);
    assert.equal(res2.payload.cached, true);
    assert.equal(calls, 1);

    // 4. Standalone vector endpoint works & uses cache
    const vecRes = await generateVectorIllustration(
      { concept: 'Pecahan 3/4 lingkaran', subject: 'Matematika' },
      { client: mockClient, now: () => nowMs + 6000, quotaStorePath: storePath },
    );
    assert.equal(vecRes.status, 200);
    assert.equal(vecRes.payload.model, 'gemini-4-hydrogen');
    assert.equal(calls, 2);

    // 5. 429 from Google never retries and updates googleQuotaState
    let calls429 = 0;
    const client429: MpiTextGeneratorClient = {
      models: {
        generateContent: async () => {
          calls429 += 1;
          const err = new Error('RESOURCE_EXHAUSTED retryDelay 30s') as Error & { status: number };
          err.status = 429;
          throw err;
        },
      },
    };
    const res429 = await generateVectorIllustration(
      { concept: 'Siklus Air Baru', subject: 'IPAS' },
      { client: client429, now: () => nowMs + 7000, quotaStorePath: storePath },
    );
    assert.equal(res429.status, 429);
    assert.equal(res429.payload.errorCode, 'QUOTA_EXCEEDED');
    assert.equal(calls429, 1);

    const monitor = await getMpiMonitorSnapshot(nowMs + 7000, { quotaStorePath: storePath });
    assert.equal(monitor.zeroPaidApiMode, true);
    assert.equal(monitor.estimatedCostUsd, 0);
    assert.equal(monitor.googleQuotaState, 'exhausted');
  } finally {
    await fs.unlink(storePath).catch(() => {});
  }
});

test('applyCorsHeaders sets wildcard CORS with Bearer Authorization and safe exposed headers', () => {
  const headers: Record<string, string> = {};
  const mockRes = {
    setHeader: (k: string, v: string) => {
      headers[k] = v;
    },
  } as unknown as Parameters<typeof applyCorsHeaders>[1];
  applyCorsHeaders({ headers: { origin: 'https://gemini.google.com' } }, mockRes);
  assert.equal(headers['Access-Control-Allow-Origin'], '*');
  assert.equal(headers['Access-Control-Allow-Credentials'], undefined);
  assert.ok(headers['Access-Control-Allow-Headers'].includes('Authorization'));
  assert.ok(headers['Access-Control-Allow-Headers'].includes('X-Requested-With'));
  assert.ok(headers['Access-Control-Expose-Headers'].includes('X-EduZone-Cached'));
});
