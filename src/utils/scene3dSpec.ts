import type { VectorSceneSpec } from './vectorIllustration.ts';

export type CharacterIdentityId =
  | 'kiki'
  | 'raka'
  | 'kelinci'
  | 'kancil'
  | 'burung'
  | 'penyu';

export type CharacterPose =
  | 'wave'
  | 'carry_gift'
  | 'receive_happy'
  | 'explore'
  | 'present'
  | 'cheer';

export type CharacterHeldProp =
  | 'none'
  | 'gift_box'
  | 'magnifying_glass'
  | 'storybook'
  | 'fraction_tablet';

export interface CharacterIdentitySpec {
  id: CharacterIdentityId;
  displayName: string;
  species: 'human' | 'animal';
  skinColor: string;
  cheekColor: string;
  hairColor: string;
  eyeColor: string;
  shirtColor: string;
  outfitAccentColor: string;
  bottomsColor: string;
  shoeColor: string;
  accessory: 'ribbon_buns' | 'explorer_cap' | 'floppy_ears' | 'tiny_antlers' | 'wing_crest' | 'dome_shell';
  headScale: number;
  bodyHeight: number;
}

export const CHARACTER_IDENTITIES: Record<CharacterIdentityId, CharacterIdentitySpec> = {
  kiki: {
    id: 'kiki',
    displayName: 'Kiki',
    species: 'human',
    skinColor: '#f6c59f',
    cheekColor: '#f48fb1',
    hairColor: '#2d1e1b',
    eyeColor: '#2e2459',
    shirtColor: '#facc15',
    outfitAccentColor: '#fb7185',
    bottomsColor: '#0284c7',
    shoeColor: '#ef4444',
    accessory: 'ribbon_buns',
    headScale: 1.0,
    bodyHeight: 1.52,
  },
  raka: {
    id: 'raka',
    displayName: 'Raka',
    species: 'human',
    skinColor: '#eab38f',
    cheekColor: '#f29489',
    hairColor: '#3e2723',
    eyeColor: '#3f2a1d',
    shirtColor: '#4f46e5',
    outfitAccentColor: '#10b981',
    bottomsColor: '#d97706',
    shoeColor: '#2563eb',
    accessory: 'explorer_cap',
    headScale: 1.02,
    bodyHeight: 1.56,
  },
  kelinci: {
    id: 'kelinci',
    displayName: 'Lobi si Kelinci',
    species: 'animal',
    skinColor: '#fff7ed',
    cheekColor: '#fda4af',
    hairColor: '#f5d0fe',
    eyeColor: '#1e1b4b',
    shirtColor: '#fb923c',
    outfitAccentColor: '#fef3c7',
    bottomsColor: '#fb923c',
    shoeColor: '#f43f5e',
    accessory: 'floppy_ears',
    headScale: 0.92,
    bodyHeight: 0.92,
  },
  kancil: {
    id: 'kancil',
    displayName: 'Kancil Cerdik',
    species: 'animal',
    skinColor: '#d97706',
    cheekColor: '#fca5a5',
    hairColor: '#78350f',
    eyeColor: '#1c1917',
    shirtColor: '#fef3c7',
    outfitAccentColor: '#10b981',
    bottomsColor: '#b45309',
    shoeColor: '#451a03',
    accessory: 'tiny_antlers',
    headScale: 0.95,
    bodyHeight: 1.0,
  },
  burung: {
    id: 'burung',
    displayName: 'Pipit Biru',
    species: 'animal',
    skinColor: '#38bdf8',
    cheekColor: '#fda4af',
    hairColor: '#0284c7',
    eyeColor: '#0f172a',
    shirtColor: '#fef08a',
    outfitAccentColor: '#f97316',
    bottomsColor: '#0284c7',
    shoeColor: '#ea580c',
    accessory: 'wing_crest',
    headScale: 0.85,
    bodyHeight: 0.65,
  },
  penyu: {
    id: 'penyu',
    displayName: 'Toto si Penyu',
    species: 'animal',
    skinColor: '#34d399',
    cheekColor: '#fda4af',
    hairColor: '#065f46',
    eyeColor: '#1e293b',
    shirtColor: '#f59e0b',
    outfitAccentColor: '#10b981',
    bottomsColor: '#047857',
    shoeColor: '#065f46',
    accessory: 'dome_shell',
    headScale: 0.85,
    bodyHeight: 0.72,
  },
};

export type Scene3dPreset =
  | 'water_cycle'
  | 'idiom'
  | 'ecosystems'
  | 'solar_system'
  | 'fable_story'
  | 'fractions_math'
  | 'science_lab';

export interface CharacterPlacement {
  identityId: CharacterIdentityId;
  position: [number, number, number];
  rotationY: number;
  pose: CharacterPose;
  heldProp: CharacterHeldProp;
  scale?: number;
}

export interface CameraViewPreset {
  id: 'hero' | 'characters' | 'overview';
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface Scene3dSpec {
  preset: Scene3dPreset;
  presetLabel: string;
  title: string;
  subtitle: string;
  signboardHeadline: string;
  signboardSubline: string;
  stageIndex: number;
  skyTopColor: string;
  skyBottomColor: string;
  fogColor: string;
  groundColor: string;
  accentColor: string;
  characters: CharacterPlacement[];
  cameras: CameraViewPreset[];
}

export function detect3dScenePreset(
  topic: string,
  subject = '',
): Scene3dPreset {
  const combined = `${topic} ${subject}`.toLowerCase();

  if (
    /siklus\s*air|daur\s*air|water\s*cycle|evaporasi|kondensasi|presipitasi|hujan|penguapan/.test(
      combined,
    )
  ) {
    return 'water_cycle';
  }
  if (
    /idiom|ungkapan|peribahasa|kiasan|buah\s*tangan|oleh-?oleh|rendah\s*hati|banting\s*tulang|besar\s*kepala/.test(
      combined,
    )
  ) {
    return 'idiom';
  }
  if (
    /ekosistem|rantai\s*makanan|jaring\s*makanan|fotosintesis|herbivora|karnivora|produsen|konsumen|habitat|pelestarian/.test(
      combined,
    )
  ) {
    return 'ecosystems';
  }
  if (
    /tata\s*surya|planet|matahari|bumi|orbit|saturnus|bulan|luar\s*angkasa|solar\s*system/.test(
      combined,
    )
  ) {
    return 'solar_system';
  }
  if (
    /fabel|dongeng|cerita\s*(anak|hewan|binatang)|kancil|kelinci|penyu|buaya|tokoh\s*cerita/.test(
      combined,
    )
  ) {
    return 'fable_story';
  }
  if (
    /pecahan|pembilang|penyebut|fraction|geometri|bangun\s*(datar|ruang)|sudut|matematika|perkalian|pembagian/.test(
      combined,
    )
  ) {
    return 'fractions_math';
  }
  return 'science_lab';
}

function getPresetHumanLabel(preset: Scene3dPreset): string {
  switch (preset) {
    case 'water_cycle':
      return 'Diorama 3D Siklus Air';
    case 'idiom':
      return 'Adegan 3D Ungkapan / Idiom';
    case 'ecosystems':
      return 'Habitat 3D Ekosistem';
    case 'solar_system':
      return 'Observatorium 3D Tata Surya';
    case 'fable_story':
      return 'Panggung 3D Cerita Fabel';
    case 'fractions_math':
      return 'Laboratorium 3D Matematika';
    case 'science_lab':
      return 'Studio Eksperimen 3D EduZone';
  }
}

function extractIdiomHighlight(topic: string, title: string): {
  headline: string;
  subline: string;
} {
  const combined = `${topic} ${title}`.toLowerCase();
  if (/buah\s*tangan|oleh-?oleh/.test(combined)) {
    return {
      headline: 'Buah Tangan',
      subline: 'Artinya: Oleh-oleh / Hadiah',
    };
  }
  if (/rendah\s*hati/.test(combined)) {
    return {
      headline: 'Rendah Hati',
      subline: 'Artinya: Tidak Sombong & Ramah',
    };
  }
  if (/banting\s*tulang/.test(combined)) {
    return {
      headline: 'Banting Tulang',
      subline: 'Artinya: Bekerja Keras',
    };
  }
  const cleanTitle = title.replace(/^konsep\s*\d+\s*:\s*/i, '').trim();
  return {
    headline: cleanTitle.slice(0, 22) || 'Ungkapan Bahasa',
    subline: 'Makna Kiasan dalam Kalimat',
  };
}

export interface BuildScene3dParams {
  title: string;
  subtitle: string;
  sceneHint?: string;
  topic: string;
  subject?: string;
  conceptIndex?: number;
  vectorScene?: VectorSceneSpec;
}

export function buildScene3dSpecFromConcept(
  params: BuildScene3dParams,
): Scene3dSpec {
  const stageIndex = Math.max(0, Math.min(2, params.conceptIndex ?? 0));
  const combinedTopic = `${params.topic} ${params.sceneHint || ''} ${params.title}`;
  const preset = detect3dScenePreset(combinedTopic, params.subject || '');

  const baseTitle = params.title || 'Visualisasi 3D Materi';
  const baseSubtitle =
    params.subtitle || 'Ilustrasi animasi 3D edukatif dengan karakter konsisten';

  if (preset === 'water_cycle') {
    const stageLabels = [
      { head: '1. Evaporasi', sub: 'Air Laut Menguap Disinari Matahari' },
      { head: '2. Kondensasi', sub: 'Uap Air Membentuk Awan Sejuk' },
      { head: '3. Presipitasi', sub: 'Hujan Turun Mengalir ke Sungai' },
    ];
    const currentStage = stageLabels[stageIndex] || stageLabels[0];
    return {
      preset,
      presetLabel: getPresetHumanLabel(preset),
      title: baseTitle,
      subtitle: baseSubtitle,
      signboardHeadline: currentStage.head,
      signboardSubline: currentStage.sub,
      stageIndex,
      skyTopColor: stageIndex === 2 ? '#475569' : '#38bdf8',
      skyBottomColor: stageIndex === 2 ? '#cbd5e1' : '#e0f2fe',
      fogColor: stageIndex === 2 ? '#cbd5e1' : '#dbeafe',
      groundColor: '#4ade80',
      accentColor: '#0ea5e9',
      characters: [
        {
          identityId: 'kiki',
          position: [-2.15, 0.05, 1.55],
          rotationY: 0.45,
          pose: 'present',
          heldProp: 'magnifying_glass',
        },
        {
          identityId: 'raka',
          position: [-0.95, 0.05, 1.9],
          rotationY: -0.25,
          pose: 'wave',
          heldProp: 'none',
        },
      ],
      cameras: [
        { id: 'hero', label: 'Sudut Utama', position: [0.3, 3.6, 8.2], target: [0.2, 1.5, 0] },
        { id: 'characters', label: 'Fokus Karakter', position: [-1.4, 2.0, 4.9], target: [-1.5, 1.15, 1.6] },
        { id: 'overview', label: 'Panorama Siklus', position: [5.4, 5.2, 7.6], target: [0, 1.4, 0] },
      ],
    };
  }

  if (preset === 'idiom') {
    const idiomCopy = extractIdiomHighlight(combinedTopic, baseTitle);
    return {
      preset,
      presetLabel: getPresetHumanLabel(preset),
      title: baseTitle,
      subtitle: baseSubtitle,
      signboardHeadline: idiomCopy.headline,
      signboardSubline: idiomCopy.subline,
      stageIndex,
      skyTopColor: '#60a5fa',
      skyBottomColor: '#fef9c3',
      fogColor: '#fef3c7',
      groundColor: '#86efac',
      accentColor: '#f59e0b',
      characters: [
        {
          identityId: 'kiki',
          position: [-1.35, 0, 0.75],
          rotationY: 0.78,
          pose: 'carry_gift',
          heldProp: 'gift_box',
        },
        {
          identityId: 'raka',
          position: [1.35, 0, 0.75],
          rotationY: -0.78,
          pose: 'receive_happy',
          heldProp: 'none',
        },
        {
          identityId: 'burung',
          position: [2.25, 1.65, -0.8],
          rotationY: -0.6,
          pose: 'cheer',
          heldProp: 'none',
        },
      ],
      cameras: [
        { id: 'hero', label: 'Sudut Utama', position: [0, 2.45, 6.2], target: [0, 1.15, 0.4] },
        { id: 'characters', label: 'Momen Hadiah', position: [0, 1.85, 4.1], target: [0, 1.05, 0.75] },
        { id: 'overview', label: 'Halaman Taman', position: [-4.2, 3.8, 6.0], target: [0, 1.0, 0] },
      ],
    };
  }

  if (preset === 'ecosystems') {
    return {
      preset,
      presetLabel: getPresetHumanLabel(preset),
      title: baseTitle,
      subtitle: baseSubtitle,
      signboardHeadline: stageIndex === 0 ? 'Produsen Hijau' : stageIndex === 1 ? 'Herbivora' : 'Keseimbangan',
      signboardSubline: stageIndex === 0 ? 'Tumbuhan Menangkap Cahaya' : stageIndex === 1 ? 'Kelinci Memakan Rumput' : 'Alam Saling Bergantung',
      stageIndex,
      skyTopColor: '#38bdf8',
      skyBottomColor: '#dcfce7',
      fogColor: '#d1fae5',
      groundColor: '#4ade80',
      accentColor: '#10b981',
      characters: [
        {
          identityId: 'kiki',
          position: [-2.2, 0, 1.1],
          rotationY: 0.55,
          pose: 'explore',
          heldProp: 'magnifying_glass',
        },
        {
          identityId: 'raka',
          position: [2.1, 0, 1.2],
          rotationY: -0.5,
          pose: 'present',
          heldProp: 'storybook',
        },
        {
          identityId: 'kelinci',
          position: [-0.35, 0, 1.25],
          rotationY: 0.3,
          pose: 'cheer',
          heldProp: 'none',
        },
        {
          identityId: 'burung',
          position: [0.9, 2.2, -0.5],
          rotationY: -0.4,
          pose: 'cheer',
          heldProp: 'none',
        },
      ],
      cameras: [
        { id: 'hero', label: 'Sudut Utama', position: [0, 2.9, 6.9], target: [0, 1.1, 0.3] },
        { id: 'characters', label: 'Pengamat & Kelinci', position: [-0.7, 1.65, 4.2], target: [-0.6, 0.85, 1.1] },
        { id: 'overview', label: 'Lembah Ekosistem', position: [4.8, 4.4, 6.8], target: [0, 1.1, 0] },
      ],
    };
  }

  if (preset === 'solar_system') {
    return {
      preset,
      presetLabel: getPresetHumanLabel(preset),
      title: baseTitle,
      subtitle: baseSubtitle,
      signboardHeadline: stageIndex === 0 ? 'Matahari Pusat' : stageIndex === 1 ? 'Orbit Planet' : 'Bumi Kita',
      signboardSubline: 'Bintang & 8 Planet Mengorbit Teratur',
      stageIndex,
      skyTopColor: '#0f172a',
      skyBottomColor: '#1e1b4b',
      fogColor: '#172554',
      groundColor: '#334155',
      accentColor: '#f59e0b',
      characters: [
        {
          identityId: 'raka',
          position: [-2.3, 0, 2.1],
          rotationY: 0.5,
          pose: 'present',
          heldProp: 'magnifying_glass',
        },
        {
          identityId: 'kiki',
          position: [2.25, 0, 2.05],
          rotationY: -0.5,
          pose: 'wave',
          heldProp: 'none',
        },
      ],
      cameras: [
        { id: 'hero', label: 'Sudut Utama', position: [0, 3.6, 8.2], target: [0, 1.5, 0] },
        { id: 'characters', label: 'Penjelajah Angkasa', position: [0, 2.0, 5.4], target: [0, 1.2, 1.8] },
        { id: 'overview', label: 'Orbit Penuh', position: [0, 7.6, 7.0], target: [0, 1.2, -0.4] },
      ],
    };
  }

  if (preset === 'fable_story') {
    return {
      preset,
      presetLabel: getPresetHumanLabel(preset),
      title: baseTitle,
      subtitle: baseSubtitle,
      signboardHeadline: stageIndex === 0 ? 'Tokoh Cerita' : stageIndex === 1 ? 'Konflik Cerdik' : 'Pesan Moral',
      signboardSubline: 'Saling Menghargai & Bijaksana',
      stageIndex,
      skyTopColor: '#60a5fa',
      skyBottomColor: '#fef3c7',
      fogColor: '#ecfccb',
      groundColor: '#65a30d',
      accentColor: '#eab308',
      characters: [
        {
          identityId: 'kancil',
          position: [-1.1, 0, 1.0],
          rotationY: 0.65,
          pose: 'present',
          heldProp: 'none',
        },
        {
          identityId: 'penyu',
          position: [1.1, 0, 1.15],
          rotationY: -0.7,
          pose: 'cheer',
          heldProp: 'none',
        },
        {
          identityId: 'burung',
          position: [-2.1, 2.0, -0.4],
          rotationY: 0.6,
          pose: 'cheer',
          heldProp: 'none',
        },
        {
          identityId: 'kiki',
          position: [2.45, 0, 1.55],
          rotationY: -0.65,
          pose: 'wave',
          heldProp: 'storybook',
        },
      ],
      cameras: [
        { id: 'hero', label: 'Sudut Utama', position: [0, 2.7, 6.6], target: [0, 1.1, 0.4] },
        { id: 'characters', label: 'Dialog Tokoh', position: [0, 1.7, 4.2], target: [0, 0.85, 1.0] },
        { id: 'overview', label: 'Hutan Dongeng', position: [-4.5, 4.2, 6.2], target: [0, 1.0, 0] },
      ],
    };
  }

  if (preset === 'fractions_math') {
    return {
      preset,
      presetLabel: getPresetHumanLabel(preset),
      title: baseTitle,
      subtitle: baseSubtitle,
      signboardHeadline: stageIndex === 0 ? 'Pecahan 3/4' : stageIndex === 1 ? 'Bagian Sama' : 'Operasi Hitung',
      signboardSubline: 'Pembilang di Atas, Penyebut di Bawah',
      stageIndex,
      skyTopColor: '#818cf8',
      skyBottomColor: '#fef3c7',
      fogColor: '#e0e7ff',
      groundColor: '#bae6fd',
      accentColor: '#6366f1',
      characters: [
        {
          identityId: 'kiki',
          position: [-1.75, 0, 1.1],
          rotationY: 0.55,
          pose: 'present',
          heldProp: 'fraction_tablet',
        },
        {
          identityId: 'raka',
          position: [1.75, 0, 1.1],
          rotationY: -0.55,
          pose: 'wave',
          heldProp: 'none',
        },
      ],
      cameras: [
        { id: 'hero', label: 'Sudut Utama', position: [0, 2.8, 6.2], target: [0, 1.1, 0.2] },
        { id: 'characters', label: 'Meja Pecahan', position: [0, 2.2, 4.0], target: [0, 1.0, 0.2] },
        { id: 'overview', label: 'Tampak Atas', position: [3.6, 4.8, 5.4], target: [0, 1.0, 0.2] },
      ],
    };
  }

  return {
    preset: 'science_lab',
    presetLabel: getPresetHumanLabel('science_lab'),
    title: baseTitle,
    subtitle: baseSubtitle,
    signboardHeadline: baseTitle.slice(0, 44) || 'Eksperimen Seru',
    signboardSubline: params.subject || 'Pembelajaran Interaktif SD',
    stageIndex,
    skyTopColor: '#38bdf8',
    skyBottomColor: '#fef9c3',
    fogColor: '#e0f2fe',
    groundColor: '#86efac',
    accentColor: '#4f46e5',
    characters: [
      {
        identityId: 'kiki',
        position: [-1.65, 0, 1.15],
        rotationY: 0.5,
        pose: 'explore',
        heldProp: 'magnifying_glass',
      },
      {
        identityId: 'raka',
        position: [1.65, 0, 1.15],
        rotationY: -0.5,
        pose: 'present',
        heldProp: 'storybook',
      },
      {
        identityId: 'kelinci',
        position: [0.0, 0, 1.55],
        rotationY: 0.15,
        pose: 'cheer',
        heldProp: 'none',
      },
    ],
    cameras: [
      { id: 'hero', label: 'Sudut Utama', position: [0, 2.75, 6.4], target: [0, 1.1, 0.3] },
      { id: 'characters', label: 'Fokus Karakter', position: [0, 1.75, 4.2], target: [0, 1.0, 1.2] },
      { id: 'overview', label: 'Studio Belajar', position: [4.4, 4.1, 6.2], target: [0, 1.0, 0.2] },
    ],
  };
}
