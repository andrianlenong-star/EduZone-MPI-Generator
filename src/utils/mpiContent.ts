import {
  type VectorSceneSpec,
  buildDeterministicVectorScene,
} from './vectorIllustration.ts';

export interface MpiConceptCard {
  id: string;
  heading: string;
  narrationText: string;
  keyTerm: string;
  visualFocus: string;
  sceneHint: string;
  vectorScene: VectorSceneSpec;
}

export interface MpiSimulationOutcome {
  threshold: number;
  label: string;
  effectSummary: string;
  tone: 'low' | 'balanced' | 'high';
}

export interface MpiSimulationSpec {
  title: string;
  instruction: string;
  variableLabel: string;
  minLabel: string;
  maxLabel: string;
  unit: string;
  initialValue: number;
  outcomes: MpiSimulationOutcome[];
}

export interface MpiQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  feedbackCorrect: string;
  feedbackWrong: string;
}

export interface MpiLessonPackage {
  id: string;
  title: string;
  subjectLabel: string;
  phaseLabel: string;
  apersepsi: string;
  concepts: MpiConceptCard[];
  simulation: MpiSimulationSpec;
  summaryNarration: string;
  quiz: MpiQuizQuestion[];
  generatedByModel: string;
  generatedAt: number;
}

export function buildFullLessonNarration(lesson: MpiLessonPackage): string {
  const parts = [
    lesson.title,
    lesson.apersepsi,
    ...lesson.concepts.map((c) => `${c.heading}. ${c.narrationText}`),
    lesson.summaryNarration,
  ];
  return parts
    .map((p) => p.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ');
}

export function buildMpiCacheKey(params: {
  topic: string;
  audience: string;
  phase: string;
  subject: string;
  tone: string;
  objective?: string;
}): string {
  return [
    params.topic.trim().toLowerCase(),
    params.audience.trim().toLowerCase(),
    params.phase,
    params.subject,
    params.tone,
    (params.objective || '').trim().toLowerCase(),
  ].join('::');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Exports a clean, standalone HTML5 interactive MPI file containing the generated
 * lesson, embedded inline SVG vector scenes, interactive simulation, quiz, and
 * voice playback using already-cached audio or local browser fallback.
 */
export function buildMpiStandaloneHtml(
  lesson: MpiLessonPackage,
  svgMarkupByConceptId: Record<string, string>,
  cachedAudioDataUrl?: string | null,
): string {
  const safeTitle = escapeHtml(lesson.title);
  const conceptsHtml = lesson.concepts
    .map((c, idx) => {
      const svg = svgMarkupByConceptId[c.id] || '';
      return `<section class="card">
        <span class="badge">Konsep ${idx + 1} • ${escapeHtml(c.keyTerm)}</span>
        <h2 class="tts-sentence">${escapeHtml(c.heading)}</h2>
        <div class="svg-box">${svg}</div>
        <p class="tts-sentence">${escapeHtml(c.narrationText)}</p>
      </section>`;
    })
    .join('\n');

  const safeLessonJson = JSON.stringify({
    simulation: lesson.simulation,
    quiz: lesson.quiz,
    audioSrc: cachedAudioDataUrl || null,
  }).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — EduZone MPI Gratis</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f1f5f9; color: #0f172a; margin: 0; padding: 24px; }
    .wrap { max-width: 900px; margin: 0 auto; display: grid; gap: 20px; }
    .card { background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 4px 20px rgba(15,23,42,.08); border: 1px solid #e2e8f0; }
    .badge { display: inline-block; background: #e0e7ff; color: #3730a3; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; margin-bottom: 8px; }
    .svg-box svg { width: 100%; height: auto; border-radius: 12px; display: block; border: 1px solid #e2e8f0; }
    .tts-highlight { background: #fef08a; padding: 4px 8px; border-radius: 6px; }
    .btn { background: #4f46e5; color: #fff; border: none; padding: 10px 16px; border-radius: 10px; font-weight: 700; cursor: pointer; }
    .btn-sec { background: #e2e8f0; color: #0f172a; }
    .quiz-opt { display: block; width: 100%; text-align: left; padding: 10px 12px; margin-top: 8px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="card">
      <span class="badge">${escapeHtml(lesson.subjectLabel)} • ${escapeHtml(lesson.phaseLabel)}</span>
      <h1 class="tts-sentence">${safeTitle}</h1>
      <p class="tts-sentence">${escapeHtml(lesson.apersepsi)}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <button class="btn" onclick="playMpiAudio()">Putar Narasi Audio</button>
        <button class="btn btn-sec" onclick="stopMpiAudio()">Berhenti</button>
      </div>
      <p id="audio-status" style="font-size:12px;color:#475569;margin-top:8px;">Siap diputar (100% Free Tier / Offline Cache).</p>
    </header>
    ${conceptsHtml}
    <section class="card">
      <span class="badge">Simulasi Interaktif</span>
      <h2>${escapeHtml(lesson.simulation.title)}</h2>
      <p>${escapeHtml(lesson.simulation.instruction)}</p>
      <label style="font-weight:700;font-size:14px;">${escapeHtml(lesson.simulation.variableLabel)}: <span id="sim-val"></span> ${escapeHtml(lesson.simulation.unit)}</label>
      <input id="sim-range" type="range" min="0" max="100" value="${lesson.simulation.initialValue}" style="width:100%;margin:10px 0;" oninput="updateSim(this.value)" />
      <div id="sim-out" style="padding:12px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;"></div>
    </section>
    <section class="card">
      <span class="badge">Asesmen Formatif</span>
      <h2>Latihan Soal Terkorelasi</h2>
      <div id="quiz-root"></div>
    </section>
    <footer class="card">
      <p class="tts-sentence"><strong>Rangkuman:</strong> ${escapeHtml(lesson.summaryNarration)}</p>
      <p style="font-size:12px;color:#64748b;">Dibuat dengan EduZone MPI Prompt — 100% Gratis Tanpa API Berbayar • Created by ANDRIAN, S.S.Gr.</p>
    </footer>
  </div>
  <script>
    const DATA = ${safeLessonJson};
    let activeAudio = null;
    function updateSim(val) {
      document.getElementById('sim-val').textContent = val;
      const num = Number(val);
      let matched = DATA.simulation.outcomes[0];
      for (const o of DATA.simulation.outcomes) { if (num >= o.threshold) matched = o; }
      document.getElementById('sim-out').innerHTML = '<strong>' + matched.label + '</strong><p style="margin:6px 0 0;">' + matched.effectSummary + '</p>';
    }
    updateSim(${lesson.simulation.initialValue});
    const quizRoot = document.getElementById('quiz-root');
    DATA.quiz.forEach((q, qi) => {
      const box = document.createElement('div');
      box.style.marginBottom = '16px';
      box.innerHTML = '<p><strong>' + (qi + 1) + '. ' + q.question + '</strong></p>';
      const fb = document.createElement('p');
      fb.style.fontSize = '13px';
      q.options.forEach((opt, oi) => {
        const b = document.createElement('button');
        b.className = 'quiz-opt';
        b.textContent = opt;
        b.onclick = () => {
          const ok = oi === q.correctIndex;
          fb.textContent = ok ? q.feedbackCorrect : q.feedbackWrong;
          fb.style.color = ok ? '#15803d' : '#b91c1c';
        };
        box.appendChild(b);
      });
      box.appendChild(fb);
      quizRoot.appendChild(box);
    });
    function playMpiAudio() {
      stopMpiAudio();
      if (DATA.audioSrc) {
        activeAudio = new Audio(DATA.audioSrc);
        activeAudio.preservesPitch = true;
        activeAudio.play();
        document.getElementById('audio-status').textContent = 'Memutar audio Gemini Neural TTS tersimpan.';
        return;
      }
      if ('speechSynthesis' in window) {
        const text = Array.from(document.querySelectorAll('.tts-sentence')).map(e => e.textContent).join('. ');
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'id-ID';
        window.speechSynthesis.speak(u);
        document.getElementById('audio-status').textContent = 'Memutar narasi suara lokal browser.';
      }
    }
    function stopMpiAudio() {
      if (activeAudio) { activeAudio.pause(); activeAudio = null; }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    }
  </script>
</body>
</html>`;
}

export function createOfflineSampleMpiLesson(params: {
  topic: string;
  subjectLabel: string;
  phaseLabel: string;
}): MpiLessonPackage {
  const topic = params.topic.trim() || 'Siklus Air dan Kelestarian Lingkungan';
  return {
    id: `offline-${Date.now()}`,
    title: topic,
    subjectLabel: params.subjectLabel,
    phaseLabel: params.phaseLabel,
    apersepsi: `Pernahkah kamu bertanya-tanya bagaimana konsep ${topic} bekerja di sekitar kita setiap hari?`,
    concepts: [
      {
        id: 'c1',
        heading: `Mengenal Dasar ${topic}`,
        narrationText: `Mari amati bagian utama dari ${topic} secara bertahap agar mudah dipahami oleh semua siswa.`,
        keyTerm: 'Konsep Inti',
        visualFocus: 'Pengenalan komponen utama',
        sceneHint: topic,
        vectorScene: buildDeterministicVectorScene({
          title: `Mengenal ${topic}`,
          subtitle: 'Tahap 1: Amati Komponen Utama',
          topic,
          variantIndex: 0,
        }),
      },
      {
        id: 'c2',
        heading: `Proses & Hubungan dalam ${topic}`,
        narrationText: `Setiap bagian di dalam ${topic} saling terhubung dan bekerja sama menjaga keseimbangan.`,
        keyTerm: 'Proses Alami',
        visualFocus: 'Alur sebab-akibat visual',
        sceneHint: topic,
        vectorScene: buildDeterministicVectorScene({
          title: `Proses ${topic}`,
          subtitle: 'Tahap 2: Alur Interaksi',
          topic,
          variantIndex: 1,
        }),
      },
      {
        id: 'c3',
        heading: `Penerapan Nyata ${topic}`,
        narrationText: `Dengan memahami ${topic}, kita bisa menerapkannya secara bijak dalam kehidupan sehari-hari.`,
        keyTerm: 'Penerapan',
        visualFocus: 'Contoh kehidupan sehari-hari',
        sceneHint: topic,
        vectorScene: buildDeterministicVectorScene({
          title: `Penerapan ${topic}`,
          subtitle: 'Tahap 3: Aksi Nyata Siswa',
          topic,
          variantIndex: 2,
        }),
      },
    ],
    simulation: {
      title: `Simulasi Eksplorasi ${topic}`,
      instruction: 'Geser pengatur di bawah ini untuk melihat perubahan kondisi secara langsung.',
      variableLabel: 'Tingkat Intensitas Faktor Utama',
      minLabel: 'Rendah',
      maxLabel: 'Tinggi',
      unit: '%',
      initialValue: 50,
      outcomes: [
        {
          threshold: 0,
          label: 'Kondisi Awal (Rendah)',
          effectSummary: 'Aktivitas berjalan lambat karena faktor pendorong masih minimal.',
          tone: 'low',
        },
        {
          threshold: 40,
          label: 'Kondisi Ideal (Seimbang)',
          effectSummary: 'Semua komponen bekerja harmonis dan menghasilkan proses yang optimal.',
          tone: 'balanced',
        },
        {
          threshold: 75,
          label: 'Kondisi Maksimal (Tinggi)',
          effectSummary: 'Perubahan berlangsung sangat cepat sehingga perlu keseimbangan lingkungan.',
          tone: 'high',
        },
      ],
    },
    summaryNarration: `Hebat! Kamu telah mempelajari konsep dasar, alur proses, dan penerapan nyata dari ${topic}.`,
    quiz: [
      {
        id: 'q1',
        question: `Apa hal utama yang perlu diperhatikan saat mempelajari ${topic}?`,
        options: [
          'Hubungan antar komponen dan perannya masing-masing',
          'Menghafal tanpa memahami prosesnya',
          'Mengabaikan pengamatan di kehidupan nyata',
        ],
        correctIndex: 0,
        feedbackCorrect: 'Tepat sekali! Memahami hubungan antar komponen membantu kita menguasai konsep secara menyeluruh.',
        feedbackWrong: 'Belum tepat. Coba perhatikan bagaimana tiap bagian saling terhubung dalam prosesnya.',
      },
      {
        id: 'q2',
        question: 'Mengapa simulasi visual penting dalam belajar?',
        options: [
          'Membantu melihat perubahan sebab-akibat secara langsung',
          'Membuat materi tidak perlu dibaca lagi',
          'Menghilangkan semua latihan soal',
        ],
        correctIndex: 0,
        feedbackCorrect: 'Benar! Simulasi memperjelas perubahan sebab-akibat sehingga konsep abstrak lebih mudah dipahami.',
        feedbackWrong: 'Kurang tepat. Simulasi membantu kita melihat dampak perubahan secara langsung.',
      },
    ],
    generatedByModel: 'local-offline-template',
    generatedAt: Date.now(),
  };
}
