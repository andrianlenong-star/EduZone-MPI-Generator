export const VECTOR_THEMES = [
  'ecosystems',
  'water_cycle',
  'solar_system',
  'fractions_math',
  'human_body',
  'civics_pancasila',
  'language_story',
  'energy_physics',
  'general_lab',
] as const;

export const VECTOR_COMPOSITIONS = [
  'split_comparison',
  'cycle_diagram',
  'character_discovery',
  'layered_scene',
  'experiment_bench',
  'step_sequence',
] as const;

export const VECTOR_ELEMENT_KINDS = [
  'sun',
  'cloud',
  'rain',
  'mountain',
  'tree',
  'flower',
  'rabbit',
  'bird',
  'fish',
  'planet',
  'orbit',
  'rocket',
  'fraction_bar',
  'fraction_pie',
  'beaker',
  'magnifying_glass',
  'book',
  'heart',
  'leaf',
  'arrow_cycle',
  'water_wave',
  'arrow_flow',
  'school_board',
  'concept_node',
] as const;

export type VectorTheme = (typeof VECTOR_THEMES)[number];
export type VectorComposition = (typeof VECTOR_COMPOSITIONS)[number];
export type VectorElementKind = (typeof VECTOR_ELEMENT_KINDS)[number];

export interface VectorPalette {
  skyTop: string;
  skyBottom: string;
  ground: string;
  accent: string;
  accentSoft: string;
  highlight: string;
}

export interface VectorCharacterSpec {
  name: string;
  role: 'kiki' | 'raka';
  pose: 'pointing' | 'observing' | 'exploring' | 'celebrating';
  x: number;
  y: number;
  speechBubble?: string;
}

export interface VectorElementSpec {
  kind: VectorElementKind;
  x: number;
  y: number;
  scale: number;
  color: string;
  label?: string;
  rotation?: number;
  detail?: string;
}

export interface VectorAnnotationSpec {
  text: string;
  x: number;
  y: number;
  anchorX?: number;
  anchorY?: number;
}

export interface VectorSceneSpec {
  title: string;
  subtitle: string;
  theme: VectorTheme;
  composition: VectorComposition;
  palette: VectorPalette;
  characters: VectorCharacterSpec[];
  elements: VectorElementSpec[];
  annotations: VectorAnnotationSpec[];
}

const THEME_PALETTES: Record<VectorTheme, VectorPalette> = {
  ecosystems: {
    skyTop: '#bae6fd',
    skyBottom: '#f0f9ff',
    ground: '#86efac',
    accent: '#15803d',
    accentSoft: '#dcfce7',
    highlight: '#facc15',
  },
  water_cycle: {
    skyTop: '#7dd3fc',
    skyBottom: '#e0f2fe',
    ground: '#38bdf8',
    accent: '#0369a1',
    accentSoft: '#e0f2fe',
    highlight: '#fde047',
  },
  solar_system: {
    skyTop: '#0f172a',
    skyBottom: '#1e1b4b',
    ground: '#312e81',
    accent: '#f59e0b',
    accentSoft: '#fef3c7',
    highlight: '#38bdf8',
  },
  fractions_math: {
    skyTop: '#fef3c7',
    skyBottom: '#fffbeb',
    ground: '#fde68a',
    accent: '#4f46e5',
    accentSoft: '#e0e7ff',
    highlight: '#f97316',
  },
  human_body: {
    skyTop: '#ffe4e6',
    skyBottom: '#fff1f2',
    ground: '#fecdd3',
    accent: '#e11d48',
    accentSoft: '#ffe4e6',
    highlight: '#fb923c',
  },
  civics_pancasila: {
    skyTop: '#fee2e2',
    skyBottom: '#fff7ed',
    ground: '#fed7aa',
    accent: '#dc2626',
    accentSoft: '#fef2f2',
    highlight: '#eab308',
  },
  language_story: {
    skyTop: '#ede9fe',
    skyBottom: '#f5f3ff',
    ground: '#ddd6fe',
    accent: '#7c3aed',
    accentSoft: '#ede9fe',
    highlight: '#f59e0b',
  },
  energy_physics: {
    skyTop: '#fef9c3',
    skyBottom: '#ecfeff',
    ground: '#a5f3fc',
    accent: '#0284c7',
    accentSoft: '#e0f2fe',
    highlight: '#f59e0b',
  },
  general_lab: {
    skyTop: '#e0e7ff',
    skyBottom: '#f8fafc',
    ground: '#cbd5e1',
    accent: '#4338ca',
    accentSoft: '#eef2ff',
    highlight: '#10b981',
  },
};

const VALID_THEME_SET = new Set<string>(VECTOR_THEMES);
const VALID_COMPOSITION_SET = new Set<string>(VECTOR_COMPOSITIONS);
const VALID_ELEMENT_SET = new Set<string>(VECTOR_ELEMENT_KINDS);

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  return fallback;
}

function sanitizeLabel(val: unknown, maxLen = 48): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[<>\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function detectThemeFromTopic(topic: string, subject?: string): VectorTheme {
  const t = `${topic} ${subject || ''}`.toLowerCase();
  if (/(tata surya|planet|matahari|bumi|bulan|orbit|roket|bintang|solar)/.test(t)) {
    return 'solar_system';
  }
  if (/(siklus air|evaporasi|kondensasi|presipitasi|hujan|awan|sungai|air|water cycle)/.test(t)) {
    return 'water_cycle';
  }
  if (/(pecahan|matematika|math|fraction|sudut|bangun|hitung|bilangan|geometri)/.test(t)) {
    return 'fractions_math';
  }
  if (/(jantung|paru|darah|pencernaan|pernapasan|organ|tubuh|human body)/.test(t)) {
    return 'human_body';
  }
  if (/(pancasila|gotong royong|warga|musyawarah|persatuan|norma|hak|kewajiban)/.test(t)) {
    return 'civics_pancasila';
  }
  if (/(energi|listrik|cahaya|gaya|magnet|panas|kalor|bunyi|physics|energy)/.test(t)) {
    return 'energy_physics';
  }
  if (/(cerita|dongeng|puisi|kalimat|membaca|english|bahasa|story|grammar)/.test(t)) {
    return 'language_story';
  }
  if (/(ekosistem|fotosintesis|rantai makanan|tumbuhan|hewan|daun|ecosystem|food|plant)/.test(t)) {
    return 'ecosystems';
  }
  return 'general_lab';
}

export function sanitizeVectorSceneSpec(
  raw: unknown,
  fallbackMeta?: { title?: string; subtitle?: string; topic?: string; subject?: string },
): VectorSceneSpec {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const fallbackTheme = detectThemeFromTopic(
    fallbackMeta?.topic || fallbackMeta?.title || '',
    fallbackMeta?.subject,
  );
  const theme: VectorTheme =
    typeof obj.theme === 'string' && VALID_THEME_SET.has(obj.theme)
      ? (obj.theme as VectorTheme)
      : fallbackTheme;

  const composition: VectorComposition =
    typeof obj.composition === 'string' && VALID_COMPOSITION_SET.has(obj.composition)
      ? (obj.composition as VectorComposition)
      : 'character_discovery';

  const basePalette = THEME_PALETTES[theme];
  const rawPalette =
    obj.palette && typeof obj.palette === 'object'
      ? (obj.palette as Record<string, unknown>)
      : {};

  const palette: VectorPalette = {
    skyTop: sanitizeColor(rawPalette.skyTop, basePalette.skyTop),
    skyBottom: sanitizeColor(rawPalette.skyBottom, basePalette.skyBottom),
    ground: sanitizeColor(rawPalette.ground, basePalette.ground),
    accent: sanitizeColor(rawPalette.accent, basePalette.accent),
    accentSoft: sanitizeColor(rawPalette.accentSoft, basePalette.accentSoft),
    highlight: sanitizeColor(rawPalette.highlight, basePalette.highlight),
  };

  const title =
    sanitizeLabel(obj.title, 64) ||
    sanitizeLabel(fallbackMeta?.title, 64) ||
    'Ilustrasi Konsep EduZone';
  const subtitle =
    sanitizeLabel(obj.subtitle, 96) ||
    sanitizeLabel(fallbackMeta?.subtitle, 96) ||
    'Visualisasi edukatif interaktif untuk siswa';

  const rawChars = Array.isArray(obj.characters) ? obj.characters : [];
  const characters: VectorCharacterSpec[] = rawChars
    .slice(0, 2)
    .map((c, idx): VectorCharacterSpec => {
      const ch = c && typeof c === 'object' ? (c as Record<string, unknown>) : {};
      const role = ch.role === 'raka' ? 'raka' : idx === 1 ? 'raka' : 'kiki';
      const validPoses = ['pointing', 'observing', 'exploring', 'celebrating'] as const;
      const pose = validPoses.includes(ch.pose as (typeof validPoses)[number])
        ? (ch.pose as VectorCharacterSpec['pose'])
        : 'pointing';
      return {
        name: sanitizeLabel(ch.name, 20) || (role === 'kiki' ? 'Kiki' : 'Raka'),
        role,
        pose,
        x: clamp(ch.x, 8, 92, idx === 0 ? 18 : 82),
        y: clamp(ch.y, 48, 86, 76),
        speechBubble: sanitizeLabel(ch.speechBubble, 52) || undefined,
      };
    });

  if (characters.length === 0) {
    characters.push({
      name: 'Kiki',
      role: 'kiki',
      pose: 'exploring',
      x: 18,
      y: 76,
    });
  }

  const rawElements = Array.isArray(obj.elements) ? obj.elements : [];
  const elements: VectorElementSpec[] = rawElements
    .slice(0, 14)
    .map((el): VectorElementSpec | null => {
      if (!el || typeof el !== 'object') return null;
      const item = el as Record<string, unknown>;
      const kind: VectorElementKind =
        typeof item.kind === 'string' && VALID_ELEMENT_SET.has(item.kind)
          ? (item.kind as VectorElementKind)
          : 'concept_node';
      return {
        kind,
        x: clamp(item.x, 6, 94, 50),
        y: clamp(item.y, 12, 88, 50),
        scale: clamp(item.scale, 0.5, 1.8, 1),
        color: sanitizeColor(item.color, palette.accent),
        label: sanitizeLabel(item.label, 34) || undefined,
        rotation: clamp(item.rotation, -180, 180, 0),
        detail: sanitizeLabel(item.detail, 24) || undefined,
      };
    })
    .filter((v): v is VectorElementSpec => v !== null);

  if (elements.length === 0) {
    const fallbackScene = buildDeterministicVectorScene({
      title,
      subtitle,
      topic: fallbackMeta?.topic || title,
      subject: fallbackMeta?.subject,
      variantIndex: 0,
    });
    elements.push(...fallbackScene.elements);
  }

  const rawAnnotations = Array.isArray(obj.annotations) ? obj.annotations : [];
  const annotations: VectorAnnotationSpec[] = rawAnnotations
    .slice(0, 4)
    .map((a): VectorAnnotationSpec | null => {
      if (!a || typeof a !== 'object') return null;
      const item = a as Record<string, unknown>;
      const text = sanitizeLabel(item.text, 56);
      if (!text) return null;
      return {
        text,
        x: clamp(item.x, 12, 88, 50),
        y: clamp(item.y, 7, 86, 28),
        anchorX: item.anchorX !== undefined ? clamp(item.anchorX, 10, 90, 50) : undefined,
        anchorY: item.anchorY !== undefined ? clamp(item.anchorY, 12, 88, 50) : undefined,
      };
    })
    .filter((v): v is VectorAnnotationSpec => v !== null);

  return {
    title,
    subtitle,
    theme,
    composition,
    palette,
    characters,
    elements,
    annotations,
  };
}

export function buildDeterministicVectorScene(params: {
  title: string;
  subtitle?: string;
  topic?: string;
  subject?: string;
  variantIndex?: number;
}): VectorSceneSpec {
  const theme = detectThemeFromTopic(params.topic || params.title, params.subject);
  const palette = THEME_PALETTES[theme];
  const variant = (params.variantIndex ?? 0) % 3;

  if (theme === 'water_cycle') {
    return {
      title: params.title,
      subtitle: params.subtitle || 'Perjalanan Air dari Laut ke Awan dan Kembali ke Bumi',
      theme,
      composition: 'cycle_diagram',
      palette,
      characters: [
        { name: 'Kiki', role: 'kiki', pose: 'observing', x: 15, y: 76, speechBubble: 'Lihat uap air naik!' },
      ],
      elements: [
        { kind: 'sun', x: 14, y: 28, scale: 1.0, color: '#facc15', label: 'Panas Matahari' },
        { kind: 'water_wave', x: 34, y: 80, scale: 1.2, color: '#0284c7', label: 'Laut / Sungai' },
        { kind: 'arrow_flow', x: 34, y: 54, scale: 1, color: '#38bdf8', rotation: -90, label: 'Evaporasi' },
        { kind: 'cloud', x: 56, y: 24, scale: 1.15, color: '#ffffff', label: 'Kondensasi' },
        { kind: 'rain', x: 76, y: 45, scale: 1.05, color: '#2563eb', label: 'Presipitasi' },
        { kind: 'mountain', x: 80, y: 72, scale: 1.15, color: '#16a34a' },
      ],
      annotations: [
        { text: '1. Evaporasi: Air menguap', x: 34, y: 40 },
        { text: '2. Kondensasi: Jadi awan', x: 76, y: 8 },
        { text: '3. Presipitasi: Hujan turun', x: 76, y: 26 },
      ],
    };
  }

  if (theme === 'solar_system') {
    return {
      title: params.title,
      subtitle: params.subtitle || 'Planet Mengelilingi Matahari pada Orbitnya',
      theme,
      composition: variant === 1 ? 'step_sequence' : 'layered_scene',
      palette,
      characters: [
        { name: 'Raka', role: 'raka', pose: 'exploring', x: 14, y: 78, speechBubble: 'Ayo urutkan planet!' },
      ],
      elements: [
        { kind: 'sun', x: 24, y: 46, scale: 1.35, color: '#fbbf24', label: 'Matahari' },
        { kind: 'orbit', x: 24, y: 46, scale: 1.4, color: '#818cf8' },
        { kind: 'planet', x: 46, y: 46, scale: 0.7, color: '#60a5fa', label: 'Bumi', detail: 'earth' },
        { kind: 'planet', x: 64, y: 38, scale: 0.65, color: '#f87171', label: 'Mars', detail: 'mars' },
        { kind: 'planet', x: 80, y: 52, scale: 1.1, color: '#fbbf24', label: 'Saturnus', detail: 'ringed' },
        { kind: 'rocket', x: 54, y: 22, scale: 0.9, color: '#f43f5e', rotation: 35 },
      ],
      annotations: [
        { text: 'Pusat Tata Surya', x: 24, y: 25 },
        { text: 'Orbit Planet Teratur', x: 66, y: 20 },
      ],
    };
  }

  if (theme === 'fractions_math') {
    return {
      title: params.title,
      subtitle: params.subtitle || 'Memahami Bagian dari Keseluruhan Secara Visual',
      theme,
      composition: 'split_comparison',
      palette,
      characters: [
        { name: 'Kiki', role: 'kiki', pose: 'pointing', x: 16, y: 76, speechBubble: '3 dari 4 bagian!' },
        { name: 'Raka', role: 'raka', pose: 'celebrating', x: 85, y: 76 },
      ],
      elements: [
        { kind: 'fraction_pie', x: 38, y: 46, scale: 1.25, color: '#4f46e5', label: 'Lingkaran 3/4', detail: '3/4' },
        { kind: 'fraction_bar', x: 66, y: 42, scale: 1.15, color: '#f97316', label: 'Batang 3/4', detail: '3/4' },
        { kind: 'fraction_bar', x: 66, y: 60, scale: 1.15, color: '#10b981', label: 'Batang 1/2', detail: '1/2' },
      ],
      annotations: [
        { text: 'Pembilang = bagian diarsir', x: 38, y: 22 },
        { text: 'Penyebut = total bagian sama besar', x: 66, y: 22 },
      ],
    };
  }

  if (theme === 'ecosystems') {
    return {
      title: params.title,
      subtitle: params.subtitle || 'Produsen, Konsumen, dan Keseimbangan Ekosistem',
      theme,
      composition: variant === 2 ? 'cycle_diagram' : 'character_discovery',
      palette,
      characters: [
        { name: 'Kiki', role: 'kiki', pose: 'observing', x: 16, y: 76, speechBubble: 'Daun membuat energi!' },
      ],
      elements: [
        { kind: 'sun', x: 20, y: 20, scale: 1.05, color: '#facc15', label: 'Cahaya' },
        { kind: 'tree', x: 38, y: 64, scale: 1.2, color: '#16a34a', label: 'Produsen' },
        { kind: 'leaf', x: 46, y: 42, scale: 0.9, color: '#22c55e', label: 'Fotosintesis' },
        { kind: 'arrow_flow', x: 56, y: 66, scale: 0.9, color: '#f59e0b', rotation: 0 },
        { kind: 'rabbit', x: 68, y: 70, scale: 1.05, color: '#f97316', label: 'Herbivora' },
        { kind: 'flower', x: 82, y: 74, scale: 0.85, color: '#ec4899' },
        { kind: 'bird', x: 76, y: 26, scale: 0.9, color: '#0ea5e9', label: 'Konsumen' },
      ],
      annotations: [
        { text: 'Energi mengalir dari tumbuhan ke hewan', x: 54, y: 18 },
      ],
    };
  }

  return {
    title: params.title,
    subtitle: params.subtitle || 'Eksplorasi Konsep Utama Secara Visual',
    theme,
    composition: 'experiment_bench',
    palette,
    characters: [
      { name: 'Kiki', role: 'kiki', pose: 'exploring', x: 14, y: 76, speechBubble: 'Ayo amati bersama!' },
      { name: 'Raka', role: 'raka', pose: 'pointing', x: 86, y: 76 },
    ],
    elements: [
      { kind: 'school_board', x: 50, y: 43, scale: 1.08, color: palette.accent, label: params.title.slice(0, 28) },
      { kind: 'magnifying_glass', x: 39, y: 65, scale: 0.96, color: palette.highlight, label: 'Amati' },
      { kind: 'beaker', x: 53, y: 65, scale: 0.96, color: '#06b6d4', label: 'Simulasi' },
      { kind: 'book', x: 67, y: 65, scale: 0.96, color: '#8b5cf6', label: 'Konsep' },
    ],
    annotations: [
      { text: '1. Pahami Konsep', x: 77, y: 7 },
      { text: '2. Uji Lewat Simulasi', x: 77, y: 15 },
    ],
  };
}
