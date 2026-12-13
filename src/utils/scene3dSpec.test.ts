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

test('buildScene3dSpecFromConcept keeps Kiki and Raka identities consistent across all topics', () => {
  const kiki = CHARACTER_IDENTITIES.kiki;
  const raka = CHARACTER_IDENTITIES.raka;
  assert.equal(kiki.shirtColor, '#facc15');
  assert.equal(kiki.accessory, 'ribbon_buns');
  assert.equal(raka.shirtColor, '#4f46e5');
  assert.equal(raka.accessory, 'explorer_cap');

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
  assert.ok(water.characters.some((c) => c.identityId === 'kiki'));
  assert.ok(water.characters.some((c) => c.identityId === 'raka'));

  assert.equal(eco.preset, 'ecosystems');
  assert.ok(eco.characters.some((c) => c.identityId === 'kiki'));
  assert.ok(eco.characters.some((c) => c.identityId === 'kelinci'));
});

test('idiom "buah tangan = oleh-oleh" renders Kiki carrying gift_box toward Raka with meaningful signboard', () => {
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

  const kikiPlacement = spec.characters.find((c) => c.identityId === 'kiki');
  const rakaPlacement = spec.characters.find((c) => c.identityId === 'raka');
  assert.equal(kikiPlacement?.pose, 'carry_gift');
  assert.equal(kikiPlacement?.heldProp, 'gift_box');
  assert.equal(rakaPlacement?.pose, 'receive_happy');
  assert.equal(spec.cameras.length, 3);
});

test('general classroom & TTS topics route to Pixar-style classroom preset with Budi, classmates, and desk_clasp pose', () => {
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
    subtitle: 'Belajar aktif di kelas bersama karakter 3D EduZone',
    topic: 'Membaca Teks Eksplanasi di Kelas',
    subject: 'Bahasa Indonesia',
    conceptIndex: 0,
  });

  assert.equal(classroomSpec.preset, 'classroom');
  const budi = classroomSpec.characters.find((c) => c.identityId === 'budi');
  assert.ok(budi);
  assert.equal(budi?.pose, 'desk_clasp');
  assert.equal(CHARACTER_IDENTITIES.budi.glasses, true);
  assert.equal(CHARACTER_IDENTITIES.budi.outfitStyle, 'uniform_vest');
  assert.ok(classroomSpec.characters.some((c) => c.identityId === 'kiki'));
  assert.ok(classroomSpec.characters.some((c) => c.identityId === 'raka'));
});

