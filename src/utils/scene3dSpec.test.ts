import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_IDENTITIES,
  buildScene3dSpecFromConcept,
  detect3dScenePreset,
} from './scene3dSpec.ts';

test('detect3dScenePreset accurately routes curriculum topics to 3D diorama presets', () => {
  assert.equal(
    detect3dScenePreset('Siklus Air dan Kelestarian Lingkungan', 'IPAS'),
    'water_cycle',
  );
  assert.equal(
    detect3dScenePreset('Mengenal Ungkapan atau Idiom: Buah Tangan', 'Bahasa Indonesia'),
    'idiom',
  );
  assert.equal(
    detect3dScenePreset('Ekosistem dan Rantai Makanan di Sawah', 'IPAS'),
    'ecosystems',
  );
  assert.equal(
    detect3dScenePreset('Konsep Dasar Tata Surya dan Orbit Planet', 'IPAS'),
    'solar_system',
  );
  assert.equal(
    detect3dScenePreset('Cerita Fabel Kancil dan Penyu yang Bijak', 'Bahasa Indonesia'),
    'fable_story',
  );
  assert.equal(
    detect3dScenePreset('Mengenal Pecahan Sederhana 3/4', 'Matematika'),
    'fractions_math',
  );
  assert.equal(
    detect3dScenePreset('Perubahan Wujud Zat Padat dan Cair', 'IPAS'),
    'science_lab',
  );
});

test('buildScene3dSpecFromConcept excludes removed characters and produces character-free 3D scenes across presets', () => {
  const identityKeys = Object.keys(CHARACTER_IDENTITIES);
  for (const removed of ['budi', 'dino', 'sari', 'kiki', 'raka', 'kelinci']) {
    assert.equal(identityKeys.includes(removed), false);
  }

  const water = buildScene3dSpecFromConcept({
    title: 'Tahap Evaporasi',
    subtitle: 'Air menguap karena sinar matahari',
    topic: 'Siklus Air',
    subject: 'IPAS',
    conceptIndex: 0,
  });
  const eco = buildScene3dSpecFromConcept({
    title: 'Produsen Hijau',
    subtitle: 'Tumbuhan menangkap cahaya matahari',
    topic: 'Ekosistem Hutan',
    subject: 'IPAS',
    conceptIndex: 0,
  });

  assert.equal(water.preset, 'water_cycle');
  assert.equal(water.signboardHeadline, '1. Evaporasi');
  assert.equal(water.characters.length, 0);

  assert.equal(eco.preset, 'ecosystems');
  assert.equal(eco.characters.length, 0);
});

test('idiom "buah tangan = oleh-oleh" renders character-free idiom scene with meaningful signboard', () => {
  const spec = buildScene3dSpecFromConcept({
    title: 'Arti Ungkapan Buah Tangan',
    subtitle: 'Ayah pulang membawa buah tangan untuk keluarga',
    topic: 'Ungkapan Bahasa Indonesia: Buah Tangan',
    subject: 'Bahasa Indonesia',
    conceptIndex: 0,
  });

  assert.equal(spec.preset, 'idiom');
  assert.equal(spec.signboardHeadline, 'Buah Tangan');
  assert.ok(spec.signboardSubline.toLowerCase().includes('oleh-oleh'));
  assert.equal(spec.characters.length, 0);
  assert.equal(spec.cameras.length, 3);
});

test('general classroom & TTS topics route to classroom preset without characters', () => {
  assert.equal(
    detect3dScenePreset('Fitur Text-to-Speech (TTS) Interaktif', 'Umum / Teknologi'),
    'classroom',
  );
  assert.equal(
    detect3dScenePreset('Pendidikan Pancasila Gotong Royong', 'PPKN'),
    'classroom',
  );

  const classroomSpec = buildScene3dSpecFromConcept({
    title: 'Membaca Teks Eksplanasi',
    subtitle: 'Belajar aktif di kelas bersama narator audio Studio AI EduZone',
    topic: 'Membaca Teks Eksplanasi di Kelas',
    subject: 'Bahasa Indonesia',
    conceptIndex: 0,
  });

  assert.equal(classroomSpec.preset, 'classroom');
  assert.equal(classroomSpec.characters.length, 0);
});

