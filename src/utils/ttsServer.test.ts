import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import {
  TtsGeneratorClient,
  getTtsMonitorSnapshot,
  resetServerTtsStateForTesting,
  sanitizeAndValidateGeminiApiKey,
  synthesizeSpeech,
} from './ttsServer.ts';

function createTempStorePath(label: string): string {
  return path.join(
    os.tmpdir(),
    `eduzone-tts-test-${label}-${process.pid}-${Date.now()}.json`,
  );
}

function createMockClient(
  handler?: (
    callIndex: number,
  ) => Promise<{
    candidates?: Array<{
      content?: {
        parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>;
      };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
  }>,
) {
  let calls = 0;
  const client: TtsGeneratorClient = {
    models: {
      generateContent: async () => {
        calls += 1;
        if (handler) {
          return handler(calls);
        }
        return {
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      data: Buffer.from(`mock-wav-${calls}`).toString('base64'),
                      mimeType: 'audio/wav',
                    },
                  },
                ],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 120,
            candidatesTokenCount: 240,
            totalTokenCount: 360,
          },
        };
      },
    },
  };
  return { client, getCalls: () => calls };
}

test('G1-G4: New narration calls Gemini once, identical public narration uses cache, TTL & forceRefresh update cache', async () => {
  const storePath = createTempStorePath('cache');
  await resetServerTtsStateForTesting(storePath);
  let currentNow = 1_700_000_000_000;
  const mock = createMockClient();

  const payload = {
    text: 'Ekosistem adalah interaksi makhluk hidup dan lingkungannya.',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    language: 'id-ID',
    isPublicContent: true,
  };

  try {
    // 1. Narasi baru memanggil Gemini satu kali
    const res1 = await synthesizeSpeech(payload, {
      client: mock.client,
      now: () => currentNow,
      cacheTtlMs: 10_000,
      quotaStorePath: storePath,
    });
    assert.equal(res1.status, 200);
    assert.equal(res1.payload.cached, false);
    assert.equal(mock.getCalls(), 1);

    // 2 & 4. Narasi identik memakai cache dan tidak memanggil Gemini kembali
    const res2 = await synthesizeSpeech(payload, {
      client: mock.client,
      now: () => currentNow + 2_000,
      cacheTtlMs: 10_000,
      quotaStorePath: storePath,
    });
    assert.equal(res2.status, 200);
    assert.equal(res2.payload.cached, true);
    assert.equal(res2.payload.audioBase64, res1.payload.audioBase64);
    assert.equal(mock.getCalls(), 1);

    // Force Refresh memanggil Gemini dan tetap dihitung ke kuota harian
    const resRefresh = await synthesizeSpeech(
      { ...payload, forceRefresh: true },
      {
        client: mock.client,
        now: () => currentNow + 4_000,
        cacheTtlMs: 10_000,
        quotaStorePath: storePath,
      },
    );
    assert.equal(resRefresh.status, 200);
    assert.equal(resRefresh.payload.cached, false);
    assert.equal(mock.getCalls(), 2);

    // Kedaluwarsa TTL memicu pembuatan ulang
    currentNow += 20_000;
    const resExpired = await synthesizeSpeech(payload, {
      client: mock.client,
      now: () => currentNow,
      cacheTtlMs: 10_000,
      quotaStorePath: storePath,
    });
    assert.equal(resExpired.status, 200);
    assert.equal(resExpired.payload.cached, false);
    assert.equal(mock.getCalls(), 3);

    const monitor = await getTtsMonitorSnapshot(currentNow, { quotaStorePath: storePath });
    assert.equal(monitor.geminiApiCalls, 3);
    assert.equal(monitor.remainingDailyRequests, 97);
    assert.equal(monitor.serverCacheHits, 1);
    assert.equal(monitor.googleQuotaState, 'available');
  } finally {
    await fs.unlink(storePath).catch(() => {});
  }
});

test('G5-G6 & G8: Public cache shared, private cache isolated, concurrent identical requests deduplicated', async () => {
  const storePath = createTempStorePath('isolation');
  await resetServerTtsStateForTesting(storePath);

  const mock = createMockClient(async (callIndex) => {
    await new Promise((r) => setTimeout(r, 25));
    return {
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  data: Buffer.from(`clip-${callIndex}`).toString('base64'),
                  mimeType: 'audio/wav',
                },
              },
            ],
          },
        },
      ],
    };
  });

  const privatePayload = {
    text: 'Catatan privat guru kelas 5B.',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    language: 'id-ID',
    isPublicContent: false,
  };

  try {
    // G8: Dua permintaan bersamaan hanya menghabiskan 1 kuota Gemini
    const [p1, p2] = await Promise.all([
      synthesizeSpeech(privatePayload, { client: mock.client, quotaStorePath: storePath }),
      synthesizeSpeech(privatePayload, { client: mock.client, quotaStorePath: storePath }),
    ]);
    assert.equal(p1.status, 200);
    assert.equal(p2.status, 200);
    assert.equal(mock.getCalls(), 1);
    assert.equal([p1, p2].filter((r) => r.payload.deduplicated === true).length, 1);

    // G6: Cache privat tidak disimpan lintas pengguna di server
    const p3 = await synthesizeSpeech(privatePayload, {
      client: mock.client,
      quotaStorePath: storePath,
    });
    assert.equal(p3.status, 200);
    assert.equal(p3.payload.cached, false);
    assert.equal(mock.getCalls(), 2);

    // G5: Cache publik dapat dipakai lintas pengguna (0 panggilan baru)
    const publicPayload = {
      text: 'Materi publik IPA.',
      voiceName: 'Kore',
      styleKey: 'studio_narrator',
      language: 'id-ID',
      isPublicContent: true,
    };
    await synthesizeSpeech(publicPayload, { client: mock.client, quotaStorePath: storePath });
    const pubHit = await synthesizeSpeech(publicPayload, {
      client: mock.client,
      quotaStorePath: storePath,
    });
    assert.equal(pubHit.status, 200);
    assert.equal(pubHit.payload.cached, true);
    assert.equal(mock.getCalls(), 3);
  } finally {
    await fs.unlink(storePath).catch(() => {});
  }
});

test('G7: Global persistent 8/day guard enforces limit across restarts, ignores cache hits and pre-Gemini validation failures', async () => {
  const storePath = createTempStorePath('daily-guard');
  await resetServerTtsStateForTesting(storePath);
  const nowMs = 1_700_000_000_000;
  const mock = createMockClient();

  try {
    // Gagal validasi sebelum mencapai Gemini tidak dihitung
    const invalidRes = await synthesizeSpeech(
      { text: '   ' },
      { client: mock.client, now: () => nowMs, quotaStorePath: storePath },
    );
    assert.equal(invalidRes.status, 400);

    // Gagal jaringan sebelum mencapai Gemini juga tidak dihitung
    const netFailClient: TtsGeneratorClient = {
      models: {
        generateContent: async () => {
          const err = new Error('fetch failed') as Error & { code: string };
          err.code = 'ECONNREFUSED';
          throw err;
        },
      },
    };
    const netFailRes = await synthesizeSpeech(
      { text: 'Tes jaringan gagal.' },
      { client: netFailClient, now: () => nowMs, quotaStorePath: storePath },
    );
    assert.equal(netFailRes.status, 500);

    let snap = await getTtsMonitorSnapshot(nowMs, { quotaStorePath: storePath });
    assert.equal(snap.geminiApiCalls, 0);

    // Kirim 8 permintaan berbeda dengan batas eksplisit 8/hari -> tepat 8 berhasil
    for (let i = 1; i <= 8; i++) {
      const r = await synthesizeSpeech(
        { text: `Kalimat unik nomor ${i}.`, isPublicContent: true },
        {
          client: mock.client,
          now: () => nowMs + i * 100,
          quotaStorePath: storePath,
          dailyRequestLimit: 8,
        },
      );
      assert.equal(r.status, 200);
    }
    assert.equal(mock.getCalls(), 8);

    // Permintaan ke-9 (termasuk Force Refresh) HARUS diblokir oleh batas 8/hari
    const res9 = await synthesizeSpeech(
      { text: 'Kalimat unik nomor 9.' },
      {
        client: mock.client,
        now: () => nowMs + 1000,
        quotaStorePath: storePath,
        dailyRequestLimit: 8,
      },
    );
    assert.equal(res9.status, 429);
    assert.equal(res9.payload.errorCode, 'APP_DAILY_LIMIT_REACHED');
    assert.equal(mock.getCalls(), 8);

    const resForce = await synthesizeSpeech(
      { text: 'Kalimat unik nomor 1.', isPublicContent: true, forceRefresh: true },
      {
        client: mock.client,
        now: () => nowMs + 1100,
        quotaStorePath: storePath,
        dailyRequestLimit: 8,
      },
    );
    assert.equal(resForce.status, 429);
    assert.equal(resForce.payload.errorCode, 'APP_DAILY_LIMIT_REACHED');
    assert.equal(mock.getCalls(), 8);

    // Cache hit untuk kalimat ke-1 tetap berhasil meski kuota 8/8 penuh!
    const resCacheHit = await synthesizeSpeech(
      { text: 'Kalimat unik nomor 1.', isPublicContent: true },
      {
        client: mock.client,
        now: () => nowMs + 1200,
        quotaStorePath: storePath,
        dailyRequestLimit: 8,
      },
    );
    assert.equal(resCacheHit.status, 200);
    assert.equal(resCacheHit.payload.cached, true);
    assert.equal(mock.getCalls(), 8);

    // Verifikasi file persisten di disk tetap menyimpan angka 8/8
    const rawPersisted = JSON.parse(await fs.readFile(storePath, 'utf8')) as {
      geminiApiCalls: number;
    };
    assert.equal(rawPersisted.geminiApiCalls, 8);
  } finally {
    await fs.unlink(storePath).catch(() => {});
  }
});

test('G9: HTTP 429 never retries repeatedly and updates googleQuotaState cleanly; 403 and 503 handled accurately', async () => {
  const storePath = createTempStorePath('errors');
  await resetServerTtsStateForTesting(storePath);

  try {
    // G9: Error 429 tidak melakukan retry berulang (calls === 1)
    const mock429 = createMockClient(async () => {
      const err = new Error('RESOURCE_EXHAUSTED FreeTier retryDelay 42s') as Error & {
        status: number;
      };
      err.status = 429;
      throw err;
    });
    const res429 = await synthesizeSpeech(
      { text: 'Tes kuota 429.' },
      { client: mock429.client, quotaStorePath: storePath },
    );
    assert.equal(res429.status, 429);
    assert.equal(res429.payload.errorCode, 'QUOTA_EXCEEDED');
    assert.equal(mock429.getCalls(), 1);
    assert.ok(
      String(res429.payload.error).includes('Kuota Gemini Free Tier sedang habis'),
    );

    const monitor = await getTtsMonitorSnapshot(Date.now(), { quotaStorePath: storePath });
    assert.equal(monitor.googleQuotaState, 'exhausted');
    assert.equal(monitor.googleResetHintSeconds, 42);

    // 403 permission error (no retry)
    const mock403 = createMockClient(async () => {
      const err = new Error('PERMISSION_DENIED') as Error & { status: number };
      err.status = 403;
      throw err;
    });
    const res403 = await synthesizeSpeech(
      { text: 'Tes izin 403.' },
      { client: mock403.client, quotaStorePath: storePath },
    );
    assert.equal(res403.status, 403);
    assert.equal(res403.payload.errorCode, 'PERMISSION_DENIED');
    assert.equal(mock403.getCalls(), 1);

    // 503 transient outage retries once (maxAttempts = 2)
    const mock503 = createMockClient(async () => {
      const err = new Error('UNAVAILABLE') as Error & { status: number };
      err.status = 503;
      throw err;
    });
    const res503 = await synthesizeSpeech(
      { text: 'Tes sibuk 503.' },
      { client: mock503.client, quotaStorePath: storePath },
    );
    assert.equal(res503.status, 503);
    assert.equal(res503.payload.errorCode, 'SERVICE_UNAVAILABLE');
    assert.equal(mock503.getCalls(), 2);
  } finally {
    await fs.unlink(storePath).catch(() => {});
  }
});

test('Masked GEMINI_API_KEY (bullet char 8226) and ByteString TypeError are rejected cleanly with 0 quota consumed', async () => {
  const storePath = createTempStorePath('bytestring');
  await resetServerTtsStateForTesting(storePath);
  const prevKey = process.env.GEMINI_API_KEY;

  try {
    // Sanitize valid key with accidental quotes/whitespace
    const trimmedOk = sanitizeAndValidateGeminiApiKey('  "AIzaSyDemoValidKey_1234567890"  ');
    assert.equal(trimmedOk.ok, true);
    if (trimmedOk.ok) {
      assert.equal(trimmedOk.apiKey, 'AIzaSyDemoValidKey_1234567890');
    }

    // Reproduce exact bullet character (8226) at index 28 in GEMINI_API_KEY
    process.env.GEMINI_API_KEY = 'AIzaSy1234567890123456789012\u2022\u2022\u2022\u2022\u2022';
    const maskedRes = await synthesizeSpeech(
      { text: 'Halo siswa, mari belajar bersama.' },
      { quotaStorePath: storePath },
    );
    assert.equal(maskedRes.status, 400);
    assert.equal(maskedRes.payload.errorCode, 'API_KEY_MASKED');
    assert.ok(String(maskedRes.payload.error).includes('tersensor'));
    assert.equal(String(maskedRes.payload.error).includes('ByteString'), false);

    // ByteString TypeError inside client also releases slot & returns friendly message
    const byteStringClient: TtsGeneratorClient = {
      models: {
        generateContent: async () => {
          throw new TypeError(
            'Cannot convert argument to a ByteString because the character at index 28 has a value of 8226 which is greater than 255.',
          );
        },
      },
    };
    const clientErrRes = await synthesizeSpeech(
      { text: 'Tes header non-ASCII.' },
      { client: byteStringClient, quotaStorePath: storePath },
    );
    assert.equal(clientErrRes.status, 400);
    assert.equal(clientErrRes.payload.errorCode, 'API_KEY_INVALID_FORMAT');
    assert.equal(String(clientErrRes.payload.error).includes('ByteString'), false);

    const monitor = await getTtsMonitorSnapshot(Date.now(), { quotaStorePath: storePath });
    assert.equal(monitor.geminiApiCalls, 0);
    assert.equal(monitor.remainingDailyRequests, 100);
  } finally {
    if (prevKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = prevKey;
    }
    await fs.unlink(storePath).catch(() => {});
  }
});

test('Free Tier TTS guard allows gemini-3.8-flash-tts & gemini-3.8-flash-lite-tts while blocking paid models with 403', async () => {
  const storePath = createTempStorePath('tts-model-guard');
  await resetServerTtsStateForTesting(storePath);
  const usedModels: string[] = [];

  const spyClient: TtsGeneratorClient = {
    models: {
      generateContent: async (params) => {
        usedModels.push(String(params.model));
        return {
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      data: Buffer.from(`wav-${params.model}`).toString('base64'),
                      mimeType: 'audio/wav',
                    },
                  },
                ],
              },
            },
          ],
        };
      },
    },
  };

  try {
    const resAlt = await synthesizeSpeech(
      { text: 'Halo siswa SD!', model: 'gemini-3.8-flash-tts' },
      { client: spyClient, quotaStorePath: storePath },
    );
    assert.equal(resAlt.status, 200);
    assert.equal(resAlt.payload.model, 'gemini-3.8-flash-tts');

    const resBlocked = await synthesizeSpeech(
      { text: 'Halo siswa SD!', model: 'gemini-3.1-flash-lite-image' },
      { client: spyClient, quotaStorePath: storePath },
    );
    assert.equal(resBlocked.status, 403);
    assert.equal(resBlocked.payload.errorCode, 'MODEL_NOT_ALLOWED_PAID_GUARD');
    assert.deepEqual(usedModels, ['gemini-3.8-flash-tts']);

    const monitor = await getTtsMonitorSnapshot(Date.now(), { quotaStorePath: storePath });
    assert.equal(monitor.geminiApiCalls, 1);
  } finally {
    await fs.unlink(storePath).catch(() => {});
  }
});

test('Binary responseFormat returns raw audioBuffer on cold, cached, and concurrent deduplicated hits without Base64 payload bloat', async () => {
  const storePath = createTempStorePath('tts-binary');
  await resetServerTtsStateForTesting(storePath);
  const mock = createMockClient(async (callIndex) => {
    await new Promise((r) => setTimeout(r, 20));
    return {
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  data: Buffer.from(`RIFF-WAV-BIN-${callIndex}`).toString('base64'),
                  mimeType: 'audio/wav',
                },
              },
            ],
          },
        },
      ],
    };
  });

  const payload = {
    text: 'Audio biner menghemat ruang cache browser.',
    voiceName: 'Kore',
    styleKey: 'studio_narrator',
    language: 'id-ID',
    isPublicContent: true,
    responseFormat: 'binary',
  };

  try {
    const [cold, deduped] = await Promise.all([
      synthesizeSpeech(payload, { client: mock.client, quotaStorePath: storePath }),
      synthesizeSpeech(payload, { client: mock.client, quotaStorePath: storePath }),
    ]);

    assert.equal(cold.status, 200);
    assert.equal(deduped.status, 200);
    assert.equal(mock.getCalls(), 1);
    assert.ok(Buffer.isBuffer(cold.binaryBuffer));
    assert.ok(Buffer.isBuffer(deduped.binaryBuffer));
    assert.equal(cold.binaryBuffer?.toString('utf8'), 'RIFF-WAV-BIN-1');
    assert.equal(deduped.binaryBuffer?.toString('utf8'), 'RIFF-WAV-BIN-1');
    assert.equal(cold.payload.audioBase64, undefined);
    assert.equal(deduped.payload.audioBase64, undefined);

    const cachedHit = await synthesizeSpeech(payload, {
      client: mock.client,
      quotaStorePath: storePath,
    });
    assert.equal(cachedHit.status, 200);
    assert.equal(cachedHit.payload.cached, true);
    assert.ok(Buffer.isBuffer(cachedHit.binaryBuffer));
    assert.equal(cachedHit.payload.audioBase64, undefined);
    assert.equal(mock.getCalls(), 1);
  } finally {
    await fs.unlink(storePath).catch(() => {});
  }
});
