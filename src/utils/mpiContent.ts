import {
  type VectorSceneSpec,
  buildDeterministicVectorScene,
} from './vectorIllustration.ts';
import {
  type Scene3dPreset,
  detect3dScenePreset,
} from './scene3dSpec.ts';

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
  illustrationEngine?: '3d_animated' | 'svg_vector';
  scene3dPreset?: Scene3dPreset;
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

function sanitizeBaseOrigin(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  return /^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/.test(trimmed) ? trimmed : '';
}

/**
 * Exports a clean, standalone HTML5 interactive MPI file containing:
 * - SVG diagrams, interactive simulation, correlated quiz, and Studio AI Gemini Neural TTS audio.
 * - Audio Default: Embedded Studio AI Gemini Neural WAV or live POST /api/tts Free Tier
 *   (with cross-origin Bridge support) — never silently falling back to robotic browser voice.
 */
export function buildMpiStandaloneHtml(
  lesson: MpiLessonPackage,
  svgMarkupByConceptId: Record<string, string>,
  cachedAudioDataUrl?: string | null,
  _posterDataUrlByConceptId?: Record<string, string>,
  apiBaseUrl = '',
): string {
  const safeTitle = escapeHtml(lesson.title);
  const cleanOrigin = sanitizeBaseOrigin(apiBaseUrl);

  const conceptCardStyles = [
    { bg: 'linear-gradient(135deg,#e0f2fe,#f0f9ff)', border: '#7dd3fc', badgeBg: '#0369a1', badgeText: '#ffffff', titleColor: '#0c4a6e' },
    { bg: 'linear-gradient(135deg,#f3e8ff,#fdf2f8)', border: '#d8b4fe', badgeBg: '#6d28d9', badgeText: '#ffffff', titleColor: '#3b0764' },
    { bg: 'linear-gradient(135deg,#ffedd5,#fffbeb)', border: '#fdba74', badgeBg: '#c2410c', badgeText: '#ffffff', titleColor: '#431407' },
    { bg: 'linear-gradient(135deg,#fce7f3,#fff1f2)', border: '#f9a8d4', badgeBg: '#9d174d', badgeText: '#ffffff', titleColor: '#500724' },
  ];

  const conceptsHtml = lesson.concepts
    .map((c, idx) => {
      const st = conceptCardStyles[idx % conceptCardStyles.length];
      const svg = svgMarkupByConceptId[c.id] || '';
      const visualHtml = svg
        ? `<div class="svg-box">${svg}</div>`
        : `<div style="padding:14px;border-radius:14px;background:rgba(255,255,255,0.85);border:2px solid ${st.border};"><p style="margin:0 0 4px;font-size:13px;font-weight:800;color:${st.titleColor};">Fokus Konsep: ${escapeHtml(c.keyTerm)}</p><p style="margin:0;font-size:15px;color:#0f172a;font-weight:600;">${escapeHtml(c.visualFocus || c.sceneHint)}</p></div>`;
      return `<section class="card" style="background:${st.bg};border-color:${st.border};">
        <span class="badge" style="background:${st.badgeBg};color:${st.badgeText};">Konsep ${idx + 1} • ${escapeHtml(c.keyTerm)}</span>
        <h2 class="tts-sentence sd-display" style="cursor:pointer;color:${st.titleColor};">${escapeHtml(c.heading)}</h2>
        ${visualHtml}
        <p class="tts-sentence sd-body" style="cursor:pointer;color:#0f172a;">${escapeHtml(c.narrationText)}</p>
      </section>`;
    })
    .join('\n');

  const safeLessonJson = JSON.stringify({
    title: lesson.title,
    simulation: lesson.simulation,
    quiz: lesson.quiz,
    audioSrc: cachedAudioDataUrl || null,
    apiBase: cleanOrigin,
  }).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — EduZone MPI Interaktif (Studio AI TTS)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Nunito', 'Trebuchet MS', 'Segoe UI', system-ui, sans-serif;
      background: linear-gradient(145deg, #fef9c3 0%, #e0f2fe 34%, #fce7f3 68%, #dcfce7 100%);
      background-attachment: fixed;
      color: #0f172a;
      margin: 0;
      padding: 20px;
      line-height: 1.7;
      font-size: 16px;
    }
    .sd-display, h1, h2 {
      font-family: 'Fredoka', 'Nunito', 'Trebuchet MS', system-ui, sans-serif;
      letter-spacing: -0.01em;
    }
    .sd-body {
      font-family: 'Nunito', 'Trebuchet MS', 'Segoe UI', system-ui, sans-serif;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.72;
      color: #0f172a;
    }
    h1 { font-size: 26px; line-height: 1.28; margin: 8px 0 10px; color: #1e1b4b; }
    h2 { font-size: 21px; line-height: 1.32; margin: 6px 0 12px; color: #1e1b4b; }
    .wrap { max-width: 920px; margin: 0 auto; display: grid; gap: 20px; }
    .card {
      background: #fffdf9;
      border-radius: 22px;
      padding: 22px;
      box-shadow: 0 8px 24px rgba(15,23,42,.08);
      border: 2px solid #fde68a;
    }
    .card-header {
      background: linear-gradient(135deg, #fef9c3, #fef3c7 55%, #ffedd5);
      border-color: #fcd34d;
    }
    .card-sim {
      background: linear-gradient(135deg, #ccfbf1, #e0f2fe 60%, #f0fdf4);
      border-color: #5eead4;
    }
    .card-quiz {
      background: linear-gradient(135deg, #ffedd5, #fff1f2 60%, #fefce8);
      border-color: #fdba74;
    }
    .card-summary {
      background: linear-gradient(135deg, #dcfce7, #ecfdf5);
      border-color: #86efac;
    }
    .player-card { background: #0f172a; color: #f8fafc; border-radius: 20px; padding: 18px; border: 2px solid #1e293b; box-shadow: 0 12px 30px rgba(15,23,42,.22); }
    .badge { display: inline-block; background: #1e1b4b; color: #ffffff; font-family: 'Fredoka', 'Nunito', sans-serif; font-size: 12.5px; font-weight: 600; padding: 5px 12px; border-radius: 12px; margin-bottom: 8px; }
    .svg-box svg { width: 100%; height: auto; border-radius: 14px; display: block; border: 2px solid #93c5fd; background: #fff; }
    .tts-highlight { background: #fde047 !important; color: #0f172a !important; padding: 6px 10px; border-radius: 10px; box-shadow: 0 0 0 2px #ca8a04; transition: all .2s; }
    .btn { background: #4f46e5; color: #fff; border: none; padding: 9px 14px; border-radius: 11px; font-family: 'Nunito', sans-serif; font-size: 13px; font-weight: 800; cursor: pointer; }
    .btn:hover { filter: brightness(1.08); }
    .btn-amber { background: #f59e0b; color: #0f172a; }
    .btn-emerald { background: #059669; color: #fff; }
    .btn-rose { background: #e11d48; color: #fff; }
    .btn-dark { background: #1e293b; color: #f8fafc; border: 1px solid #334155; }
    .btn-sec { background: #e2e8f0; color: #0f172a; }
    .speed-active { background: #6366f1 !important; color: #fff !important; border-color: #818cf8 !important; }
    .quiz-opt { display: block; width: 100%; text-align: left; padding: 11px 14px; margin-top: 8px; border-radius: 12px; border: 2px solid #fde68a; background: #fffbeb; color: #0f172a; cursor: pointer; font-family: 'Nunito', sans-serif; font-size: 15px; font-weight: 700; transition: background-color .15s, border-color .15s; }
    .quiz-opt:hover { background: #e0f2fe; border-color: #7dd3fc; }
    .bridge-box { margin-top: 10px; background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 10px; font-size: 12px; }
    .bridge-input { width: 100%; padding: 6px 8px; border-radius: 8px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; font-size: 11px; margin-top: 4px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="card card-header">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <span class="badge" style="margin:0;background:#431407;color:#ffffff;">${escapeHtml(lesson.subjectLabel)} • ${escapeHtml(lesson.phaseLabel)}</span>
        <span class="badge" style="margin:0;background:#065f46;color:#ffffff;">Studio AI TTS Siap</span>
      </div>
      <h1 class="tts-sentence sd-display" style="cursor:pointer;margin-top:8px;color:#1e1b4b;">${safeTitle}</h1>
      <p class="tts-sentence sd-body" style="cursor:pointer;color:#1f2937;">${escapeHtml(lesson.apersepsi)}</p>
    </header>

    <!-- Pemutar Narasi Audio Studio AI Gemini Neural 7 Kontrol -->
    <section class="player-card" aria-label="Pemutar Narasi Audio EduZone">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <div>
          <strong class="sd-display" style="font-size:15px;">Pemutar Narasi Studio AI — Gemini Neural TTS (Free Tier)</strong>
          <p id="audio-status" style="font-size:12.5px;color:#cbd5e1;margin:2px 0 0;">${cachedAudioDataUrl ? 'Audio Studio AI Gemini Neural tertanam (100% siap offline).' : 'Default: Studio AI Gemini Neural TTS Free Tier (/api/tts). Klik Play untuk memutar.'}</p>
        </div>
        <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
          <select id="tts-engine-select" aria-label="Pilih Mesin Suara" onchange="setMpiEngine(this.value)" style="background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:5px 8px;font-size:11px;font-weight:700;">
            <option value="studio_ai" selected>Studio AI — Gemini Neural (Default Free)</option>
            <option value="browser_manual">Suara Browser Manual (Cadangan Darurat)</option>
          </select>
          <span style="font-size:11px;color:#94a3b8;margin-left:4px;">Kecepatan:</span>
          <button type="button" class="btn btn-dark speed-btn" data-rate="0.75" onclick="setMpiRate(0.75)">0.75x</button>
          <button type="button" class="btn btn-dark speed-btn speed-active" data-rate="1" onclick="setMpiRate(1.0)">1.0x</button>
          <button type="button" class="btn btn-dark speed-btn" data-rate="1.25" onclick="setMpiRate(1.25)">1.25x</button>
          <button type="button" class="btn btn-dark speed-btn" data-rate="1.5" onclick="setMpiRate(1.5)">1.5x</button>
        </div>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button id="btn-play" type="button" class="btn" onclick="playMpiAudio()">▶ Play</button>
        <button id="btn-pause" type="button" class="btn btn-amber" onclick="pauseMpiAudio()">⏸ Pause</button>
        <button id="btn-resume" type="button" class="btn btn-emerald" onclick="resumeMpiAudio()">⏯ Resume</button>
        <button id="btn-stop" type="button" class="btn btn-rose" onclick="stopMpiAudio()">⏹ Stop</button>
        <button id="btn-replay" type="button" class="btn btn-dark" onclick="replayMpiAudio()">↺ Replay</button>
        <button id="btn-prev" type="button" class="btn btn-dark" onclick="prevMpiSentence()">⏮ Previous</button>
        <button id="btn-next" type="button" class="btn btn-dark" onclick="nextMpiSentence()">⏭ Next</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr auto;gap:12px;align-items:center;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span id="audio-clock" style="font-size:11px;font-family:monospace;color:#cbd5e1;white-space:nowrap;flex-shrink:0;">00:00 / 00:00</span>
          <input id="audio-seek" type="range" min="0" max="100" step="0.5" value="0" oninput="seekMpiAudio(this.value)" style="width:100%;" />
        </div>
        <div style="display:flex;align-items:center;gap:6px;min-width:140px;">
          <span style="font-size:11px;color:#cbd5e1;">🔊</span>
          <input id="audio-vol" type="range" min="0" max="1" step="0.05" value="1" oninput="setMpiVolume(this.value)" style="width:100%;" />
        </div>
      </div>

      <details id="mpi-bridge-panel" class="bridge-box">
        <summary style="cursor:pointer;font-weight:700;color:#a5b4fc;">Bridge Studio AI (Jika dibuka di luar domain server &amp; belum ada audio tertanam)</summary>
        <div style="display:grid;gap:6px;margin-top:8px;">
          <label>URL Server EduZone:
            <input id="mpi-bridge-base" type="url" class="bridge-input" placeholder="https://domain-eduzone-anda.app" />
          </label>
          <label>Token Sesi Guru (Sementara):
            <input id="mpi-bridge-token" type="password" class="bridge-input" placeholder="Salin dari tombol Bridge di EduZone" />
          </label>
          <button type="button" class="btn btn-emerald" style="width:fit-content;" onclick="saveBridgeConfig()">Simpan Konfigurasi Bridge</button>
        </div>
      </details>
    </section>

    ${conceptsHtml}

    <section class="card card-sim">
      <span class="badge" style="background:#0f766e;color:#ffffff;">Simulasi Interaktif</span>
      <h2 class="sd-display" style="color:#134e4a;">${escapeHtml(lesson.simulation.title)}</h2>
      <p class="sd-body" style="color:#0f172a;">${escapeHtml(lesson.simulation.instruction)}</p>
      <label style="font-weight:800;font-size:15px;color:#134e4a;">${escapeHtml(lesson.simulation.variableLabel)}: <span id="sim-val"></span> ${escapeHtml(lesson.simulation.unit)}</label>
      <input id="sim-range" type="range" min="0" max="100" value="${lesson.simulation.initialValue}" style="width:100%;margin:10px 0;accent-color:#0f766e;" oninput="updateSim(this.value)" />
      <div id="sim-out" style="padding:14px;border-radius:14px;background:#fffdf9;border:2px solid #5eead4;color:#0f172a;font-weight:600;"></div>
    </section>

    <section class="card card-quiz">
      <span class="badge" style="background:#9a3412;color:#ffffff;">Asesmen Formatif</span>
      <h2 class="sd-display" style="color:#431407;">Latihan Soal Terkorelasi</h2>
      <div id="quiz-root"></div>
    </section>

    <footer class="card card-summary">
      <p class="tts-sentence sd-body" style="cursor:pointer;color:#064e3b;font-weight:700;"><strong class="sd-display">Rangkuman:</strong> ${escapeHtml(lesson.summaryNarration)}</p>
      <p style="font-size:12.5px;color:#065f46;font-weight:700;margin-bottom:0;">Dibuat dengan EduZone MPI Generator — 100% Gratis Tanpa API Berbayar • Created by ANDRIAN, S.S.Gr.</p>
    </footer>
  </div>

  <script>
    const DATA = ${safeLessonJson};
    const BRIDGE_BASE_KEY = 'eduzone_export_bridge_base_v1';
    const BRIDGE_TOKEN_KEY = 'eduzone_export_bridge_token_v1';
    const sentences = Array.from(document.querySelectorAll('.tts-sentence'));
    const weights = sentences.map((el) => Math.max(1, el.textContent.trim().length) + 8);
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    let cursorW = 0;
    const ranges = weights.map((w, i) => {
      const startRatio = cursorW / totalWeight;
      cursorW += w;
      return { startRatio, endRatio: i === weights.length - 1 ? 1 : cursorW / totalWeight };
    });

    let engine = 'studio_ai';
    let activeAudio = null;
    let studioFetchedSrc = DATA.audioSrc || null;
    let abortController = null;
    let isPlaying = false;
    let isPaused = false;
    let currentIdx = 0;
    let rate = 1.0;
    let volume = 1.0;

    function getBridgeBase() {
      try {
        return (window.sessionStorage.getItem(BRIDGE_BASE_KEY) || DATA.apiBase || '').trim().replace(/\\/+$/, '');
      } catch {
        return (DATA.apiBase || '').trim().replace(/\\/+$/, '');
      }
    }
    function getBridgeToken() {
      try {
        return (window.sessionStorage.getItem(BRIDGE_TOKEN_KEY) || '').trim();
      } catch {
        return '';
      }
    }
    function saveBridgeConfig() {
      const baseEl = document.getElementById('mpi-bridge-base');
      const tokenEl = document.getElementById('mpi-bridge-token');
      try {
        if (baseEl) window.sessionStorage.setItem(BRIDGE_BASE_KEY, baseEl.value.trim());
        if (tokenEl) window.sessionStorage.setItem(BRIDGE_TOKEN_KEY, tokenEl.value.trim());
      } catch {}
      document.getElementById('audio-status').textContent = 'Konfigurasi Bridge disimpan. Klik ▶ Play untuk memutar Studio AI Gemini Neural.';
    }
    (function initBridgeInputs() {
      const baseEl = document.getElementById('mpi-bridge-base');
      const tokenEl = document.getElementById('mpi-bridge-token');
      if (baseEl) baseEl.value = getBridgeBase();
      if (tokenEl) tokenEl.value = getBridgeToken();
    })();

    function setMpiEngine(val) {
      engine = val === 'browser_manual' ? 'browser_manual' : 'studio_ai';
      stopMpiAudio(false);
      document.getElementById('audio-status').textContent = engine === 'studio_ai'
        ? 'Mode Aktif: Studio AI Gemini Neural TTS Free Tier.'
        : 'Mode Cadangan Manual: Suara Browser Web Speech.';
    }

    function fmtClock(sec) {
      if (!Number.isFinite(sec) || sec < 0) return '00:00';
      const s = Math.floor(sec);
      return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }
    function setClock(cur, dur) {
      document.getElementById('audio-clock').textContent = fmtClock(cur) + ' / ' + fmtClock(dur);
      if (Number.isFinite(dur) && dur > 0) {
        document.getElementById('audio-seek').value = String((cur / dur) * 100);
      } else {
        document.getElementById('audio-seek').value = '0';
      }
    }
    function highlightSentence(idx) {
      currentIdx = Math.max(0, Math.min(idx, sentences.length - 1));
      sentences.forEach((el, i) => el.classList.toggle('tts-highlight', i === idx));
    }
    function clearHighlights() {
      sentences.forEach((el) => el.classList.remove('tts-highlight'));
    }

    sentences.forEach((el, idx) => {
      el.addEventListener('click', () => playFromSentence(idx));
    });

    function playAudioSource(src, startIdx) {
      activeAudio = new Audio(src);
      activeAudio.playbackRate = rate;
      activeAudio.preservesPitch = true;
      activeAudio.volume = volume;
      activeAudio.onloadedmetadata = () => {
        if (startIdx > 0 && ranges[startIdx] && Number.isFinite(activeAudio.duration)) {
          activeAudio.currentTime = ranges[startIdx].startRatio * activeAudio.duration;
        }
        setClock(activeAudio.currentTime, activeAudio.duration);
      };
      activeAudio.ontimeupdate = () => {
        if (!activeAudio || !Number.isFinite(activeAudio.duration) || activeAudio.duration <= 0) return;
        setClock(activeAudio.currentTime, activeAudio.duration);
        if (!isPlaying || isPaused) return;
        const p = activeAudio.currentTime / activeAudio.duration;
        const found = ranges.findIndex((r, i) => p < r.endRatio || i === ranges.length - 1);
        if (found >= 0) highlightSentence(found);
      };
      activeAudio.onended = () => {
        stopMpiAudio(false);
        document.getElementById('audio-status').textContent = 'Selesai memutar narasi Studio AI Gemini Neural.';
      };
      activeAudio.play();
    }

    async function playFromSentence(idx) {
      stopMpiAudio(false);
      if (!sentences.length) return;
      currentIdx = Math.max(0, Math.min(idx, sentences.length - 1));
      isPlaying = true;
      isPaused = false;
      highlightSentence(currentIdx);

      if (engine === 'browser_manual') {
        if ('speechSynthesis' in window) {
          const speakIdx = (i) => {
            if (!isPlaying || isPaused || i >= sentences.length) {
              if (i >= sentences.length) stopMpiAudio(false);
              return;
            }
            highlightSentence(i);
            const u = new SpeechSynthesisUtterance(sentences[i].textContent || '');
            u.lang = 'id-ID';
            u.rate = rate;
            u.volume = volume;
            u.onend = () => { if (isPlaying && !isPaused) speakIdx(i + 1); };
            window.speechSynthesis.speak(u);
          };
          speakIdx(currentIdx);
          document.getElementById('audio-status').textContent = 'Memutar cadangan manual suara browser.';
        } else {
          document.getElementById('audio-status').textContent = 'Browser tidak mendukung Web Speech API.';
          stopMpiAudio(false);
        }
        return;
      }

      if (studioFetchedSrc) {
        playAudioSource(studioFetchedSrc, currentIdx);
        document.getElementById('audio-status').textContent = 'Memutar suara Studio AI Gemini Neural TTS tersimpan.';
        return;
      }

      const apiBase = getBridgeBase();
      const token = getBridgeToken();
      if (!apiBase && window.location.protocol === 'file:') {
        document.getElementById('mpi-bridge-panel').open = true;
        document.getElementById('audio-status').textContent = 'Belum ada audio tertanam offline. Isi URL Server & Token pada Bridge Studio AI atau pilih Suara Browser Manual.';
        stopMpiAudio(false);
        return;
      }

      try {
        document.getElementById('audio-status').textContent = 'Menghubungi Studio AI Gemini Neural TTS Free Tier (/api/tts)...';
        abortController = new AbortController();
        const rawFull = sentences.map((el) => el.textContent.trim()).filter(Boolean).join(' ').replace(/\\s+/g, ' ').trim();
        const mpiChunks = [];
        if (rawFull.length <= 1800) {
          if (rawFull) mpiChunks.push(rawFull);
        } else {
          const sents = rawFull.match(/[^.!?]+(?:[.!?]+|$)/g) || [rawFull];
          let cur = '';
          for (const s of sents) {
            const p = s.trim();
            if (!p) continue;
            if (!cur) cur = p.slice(0, 1800);
            else if (cur.length + 1 + p.length <= 1800) cur += ' ' + p;
            else { mpiChunks.push(cur); cur = p.slice(0, 1800); }
          }
          if (cur) mpiChunks.push(cur);
        }
        const isCrossOrigin = Boolean(apiBase && apiBase !== window.location.origin);
        const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
        if (token) headers['Authorization'] = 'Bearer ' + token;

        const wavParts = [];
        for (let ci = 0; ci < mpiChunks.length; ci++) {
          if (mpiChunks.length > 1) {
            document.getElementById('audio-status').textContent = 'Menghubungi Studio AI Gemini Neural (' + (ci + 1) + '/' + mpiChunks.length + ')...';
          }
          const res = await fetch(apiBase + '/api/tts', {
            method: 'POST',
            credentials: isCrossOrigin ? 'omit' : 'include',
            headers,
            signal: abortController.signal,
            body: JSON.stringify({
              text: mpiChunks[ci],
              voiceName: 'Puck',
              model: 'gemini-3.8-flash-lite-tts',
              styleKey: 'storyteller',
              expressionLevel: 'natural',
              language: 'id-ID',
              responseFormat: 'binary',
            }),
          });
          if (!res.ok) {
            if (res.status === 401) {
              document.getElementById('mpi-bridge-panel').open = true;
              throw new Error('Autentikasi Bridge diperlukan (401). Masukkan Token Sesi Guru di panel Bridge Studio AI.');
            }
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson.error || 'Kuota / layanan Studio AI Free Tier belum tersedia (HTTP ' + res.status + ').');
          }
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.startsWith('audio/')) {
            wavParts.push(new Uint8Array(await res.arrayBuffer()));
          } else {
            const json = await res.json();
            if (!json.audioBase64) throw new Error(json.error || 'Audio Studio AI tidak tersedia.');
            const bin = atob(json.audioBase64);
            const arr = new Uint8Array(bin.length);
            for (let b = 0; b < bin.length; b++) arr[b] = bin.charCodeAt(b);
            wavParts.push(arr);
          }
        }
        let mergedWav = wavParts[0] || new Uint8Array(0);
        if (wavParts.length > 1) {
          const pcms = wavParts.map((b) => (b.length > 44 ? b.subarray(44) : b));
          const totalPcm = pcms.reduce((s, p) => s + p.byteLength, 0);
          mergedWav = new Uint8Array(44 + totalPcm);
          mergedWav.set(wavParts[0].subarray(0, 44), 0);
          const dv = new DataView(mergedWav.buffer);
          dv.setUint32(4, 36 + totalPcm, true);
          dv.setUint32(40, totalPcm, true);
          let pos = 44;
          for (const p of pcms) { mergedWav.set(p, pos); pos += p.byteLength; }
        }
        studioFetchedSrc = URL.createObjectURL(new Blob([mergedWav], { type: 'audio/wav' }));
        if (!isPlaying || isPaused) return;
        playAudioSource(studioFetchedSrc, currentIdx);
        document.getElementById('audio-status').textContent = 'Memutar suara Studio AI Gemini Neural TTS Free Tier.';
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        document.getElementById('audio-status').textContent = 'Studio AI TTS: ' + (err && err.message ? err.message : 'Gagal menghubungi server TTS.');
        stopMpiAudio(false);
      }
    }

    function playMpiAudio() {
      if (isPaused) { resumeMpiAudio(); return; }
      void playFromSentence(0);
    }
    function pauseMpiAudio() {
      if (!isPlaying || isPaused) return;
      isPaused = true;
      if (activeAudio) activeAudio.pause();
      if ('speechSynthesis' in window) window.speechSynthesis.pause();
      document.getElementById('audio-status').textContent = 'Audio dijeda.';
    }
    function resumeMpiAudio() {
      if (!isPaused) return;
      isPaused = false;
      isPlaying = true;
      if (activeAudio) {
        activeAudio.playbackRate = rate;
        activeAudio.preservesPitch = true;
        activeAudio.volume = volume;
        activeAudio.play();
      } else if ('speechSynthesis' in window && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      document.getElementById('audio-status').textContent = 'Melanjutkan narasi audio.';
    }
    function stopMpiAudio(resetMsg = true) {
      if (abortController) { abortController.abort(); abortController = null; }
      isPlaying = false;
      isPaused = false;
      currentIdx = 0;
      clearHighlights();
      setClock(0, 0);
      if (activeAudio) { activeAudio.ontimeupdate = null; activeAudio.pause(); activeAudio = null; }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      if (resetMsg) document.getElementById('audio-status').textContent = 'Audio dihentikan.';
    }
    function replayMpiAudio() { void playFromSentence(0); }
    function prevMpiSentence() { void playFromSentence(Math.max(0, currentIdx - 1)); }
    function nextMpiSentence() { void playFromSentence(Math.min(sentences.length - 1, currentIdx + 1)); }
    function seekMpiAudio(pct) {
      if (activeAudio && Number.isFinite(activeAudio.duration) && activeAudio.duration > 0) {
        activeAudio.currentTime = (Math.max(0, Math.min(100, Number(pct))) / 100) * activeAudio.duration;
      }
    }
    function setMpiVolume(v) {
      volume = Math.max(0, Math.min(1, parseFloat(v) || 1.0));
      if (activeAudio) activeAudio.volume = volume;
    }
    function setMpiRate(r) {
      rate = parseFloat(r) || 1.0;
      if (activeAudio) { activeAudio.playbackRate = rate; activeAudio.preservesPitch = true; }
      document.querySelectorAll('.speed-btn').forEach((b) => {
        b.classList.toggle('speed-active', parseFloat(b.dataset.rate) === rate);
      });
    }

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
    illustrationEngine: 'svg_vector',
    scene3dPreset: detect3dScenePreset(topic, params.subjectLabel),
  };
}
