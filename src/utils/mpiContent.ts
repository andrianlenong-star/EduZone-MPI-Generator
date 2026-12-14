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
 * - Mode Offline: embedded 3D PNG posters (with gentle CSS motion), SVG diagrams,
 *   interactive simulation, correlated quiz, and embedded Gemini Neural WAV audio.
 * - Mode Online 3D: EduZone 3D Animated Illustration Engine (PixarArt Three.js WebGL PBR)
 *   with adegan 3D tematik, Visualizer Audio Narator Studio AI, OrbitControls, and RoomEnvironment lighting.
 * - Audio Default: Embedded Studio AI Gemini Neural WAV or live POST /api/tts Free Tier
 *   (with cross-origin Bridge support) — never silently falling back to robotic browser voice.
 */
export function buildMpiStandaloneHtml(
  lesson: MpiLessonPackage,
  svgMarkupByConceptId: Record<string, string>,
  cachedAudioDataUrl?: string | null,
  posterDataUrlByConceptId?: Record<string, string>,
  apiBaseUrl = '',
): string {
  const safeTitle = escapeHtml(lesson.title);
  const preset = lesson.scene3dPreset || detect3dScenePreset(lesson.title, lesson.subjectLabel);
  const cleanOrigin = sanitizeBaseOrigin(apiBaseUrl);

  const conceptsHtml = lesson.concepts
    .map((c, idx) => {
      const posterUrl = posterDataUrlByConceptId?.[c.id];
      const svg = svgMarkupByConceptId[c.id] || '';
      const visualHtml =
        posterUrl && posterUrl.startsWith('data:image/')
          ? `<div class="visual-box"><img src="${posterUrl}" alt="Ilustrasi 3D PixarArt ${escapeHtml(c.heading)}" class="poster-img poster-animated" />${svg ? `<details style="margin-top:8px;"><summary style="font-size:12px;color:#4f46e5;cursor:pointer;font-weight:600;">Lihat Diagram SVG Pendukung</summary><div class="svg-box" style="margin-top:8px;">${svg}</div></details>` : ''}</div>`
          : svg
            ? `<div class="svg-box">${svg}</div>`
            : `<div style="padding:14px;border-radius:12px;background:linear-gradient(135deg,#eef2ff,#e0f2fe);border:1px solid #c7d2fe;"><p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#3730a3;">Fokus Visual 3D PixarArt: ${escapeHtml(c.keyTerm)}</p><p style="margin:0;font-size:13px;color:#1e293b;">${escapeHtml(c.visualFocus || c.sceneHint)}</p></div>`;
      return `<section class="card">
        <span class="badge">Konsep ${idx + 1} • ${escapeHtml(c.keyTerm)}</span>
        <h2 class="tts-sentence" style="cursor:pointer;">${escapeHtml(c.heading)}</h2>
        ${visualHtml}
        <p class="tts-sentence" style="cursor:pointer;">${escapeHtml(c.narrationText)}</p>
      </section>`;
    })
    .join('\n');

  const safeLessonJson = JSON.stringify({
    title: lesson.title,
    preset,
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
  <title>${safeTitle} — EduZone MPI Interaktif (3D PixarArt &amp; Studio AI TTS)</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #eef2ff; color: #0f172a; margin: 0; padding: 20px; }
    .wrap { max-width: 920px; margin: 0 auto; display: grid; gap: 20px; }
    .card { background: #fff; border-radius: 18px; padding: 20px; box-shadow: 0 6px 24px rgba(15,23,42,.08); border: 1px solid #e2e8f0; }
    .player-card { background: #0f172a; color: #f8fafc; border-radius: 18px; padding: 18px; border: 1px solid #1e293b; box-shadow: 0 12px 30px rgba(15,23,42,.22); }
    .badge { display: inline-block; background: #e0e7ff; color: #3730a3; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; margin-bottom: 8px; }
    .svg-box svg, .poster-img { width: 100%; height: auto; border-radius: 12px; display: block; border: 1px solid #e2e8f0; }
    @keyframes eduzoneFloat { 0%, 100% { transform: scale(1) translateY(0); } 50% { transform: scale(1.012) translateY(-3px); } }
    .poster-animated { animation: eduzoneFloat 5s ease-in-out infinite; }
    .tts-highlight { background: #fef08a !important; color: #1e1b4b !important; padding: 4px 8px; border-radius: 6px; box-shadow: 0 0 0 2px #fde047; transition: all .2s; }
    .btn { background: #4f46e5; color: #fff; border: none; padding: 8px 13px; border-radius: 10px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn:hover { filter: brightness(1.08); }
    .btn-amber { background: #f59e0b; color: #0f172a; }
    .btn-emerald { background: #059669; color: #fff; }
    .btn-rose { background: #e11d48; color: #fff; }
    .btn-dark { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .btn-sec { background: #e2e8f0; color: #0f172a; }
    .speed-active { background: #6366f1 !important; color: #fff !important; border-color: #818cf8 !important; }
    .quiz-opt { display: block; width: 100%; text-align: left; padding: 10px 12px; margin-top: 8px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; font-weight: 600; }
    .stage-3d { width: 100%; height: 320px; border-radius: 14px; overflow: hidden; background: linear-gradient(180deg, #bae6fd, #dcfce7); position: relative; border: 1px solid #cbd5e1; }
    .bridge-box { margin-top: 10px; background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 10px; font-size: 12px; }
    .bridge-input { width: 100%; padding: 6px 8px; border-radius: 8px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; font-size: 11px; margin-top: 4px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <span class="badge" style="margin:0;">${escapeHtml(lesson.subjectLabel)} • ${escapeHtml(lesson.phaseLabel)}</span>
        <span id="connectivity-badge" class="badge" style="margin:0;background:#ecfdf5;color:#065f46;">Mode Dual 3D Siap</span>
      </div>
      <h1 class="tts-sentence" style="cursor:pointer;margin-top:6px;">${safeTitle}</h1>
      <p class="tts-sentence" style="cursor:pointer;">${escapeHtml(lesson.apersepsi)}</p>
      <p style="font-size:12px;color:#475569;margin-top:8px;">
        <strong>Info Mode Dual:</strong> Panggung <strong>EduZone 3D PixarArt</strong> (Three.js PBR + OrbitControls) &amp; suara <strong>Studio AI Gemini Neural TTS Free Tier</strong> aktif otomatis saat online; audio &amp; poster 3D tertanam siap berjalan 100% offline.
      </p>
    </header>

    <!-- Pemutar Narasi Audio Studio AI Gemini Neural 7 Kontrol -->
    <section class="player-card" aria-label="Pemutar Narasi Audio EduZone">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <div>
          <strong style="font-size:14px;">Pemutar Narasi Studio AI — Gemini Neural TTS (Free Tier)</strong>
          <p id="audio-status" style="font-size:12px;color:#cbd5e1;margin:2px 0 0;">${cachedAudioDataUrl ? 'Audio Studio AI Gemini Neural tertanam (100% siap offline).' : 'Default: Studio AI Gemini Neural TTS Free Tier (/api/tts). Klik Play untuk memutar.'}</p>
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

    <!-- Panggung 3D Interaktif PixarArt (Otomatis fallback bila Offline) -->
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <div>
          <span class="badge" style="margin:0;">EduZone 3D • Adegan Belajar &amp; Visualizer Narator Studio AI</span>
          <p id="stage-3d-info" style="font-size:12px;color:#475569;margin:4px 0 0;">Memuat panggung 3D Three.js (OrbitControls + RoomEnvironment PBR)...</p>
        </div>
        <button type="button" class="btn btn-sec" onclick="bootInteractive3D(true)">Muat Ulang Panggung 3D</button>
      </div>
      <div id="interactive-3d-stage" class="stage-3d" style="display:none;"></div>
    </section>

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
      <p class="tts-sentence" style="cursor:pointer;"><strong>Rangkuman:</strong> ${escapeHtml(lesson.summaryNarration)}</p>
      <p style="font-size:12px;color:#64748b;">Dibuat dengan EduZone MPI Generator — 100% Gratis Tanpa API Berbayar • Created by ANDRIAN, S.S.Gr.</p>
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
    window.__eduzone3dSpeaking = false;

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
      window.__eduzone3dSpeaking = true;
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
              voiceName: 'Kore',
              model: 'gemini-3.8-flash-lite-tts',
              styleKey: 'studio_narrator',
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
      window.__eduzone3dSpeaking = false;
      if (activeAudio) activeAudio.pause();
      if ('speechSynthesis' in window) window.speechSynthesis.pause();
      document.getElementById('audio-status').textContent = 'Audio dijeda.';
    }
    function resumeMpiAudio() {
      if (!isPaused) return;
      isPaused = false;
      isPlaying = true;
      window.__eduzone3dSpeaking = true;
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
      window.__eduzone3dSpeaking = false;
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

    async function bootInteractive3D(manual) {
      const stage = document.getElementById('interactive-3d-stage');
      const info = document.getElementById('stage-3d-info');
      const badge = document.getElementById('connectivity-badge');
      if (!navigator.onLine && !manual) {
        info.textContent = 'Mode Offline aktif: menggunakan poster 3D PixarArt & diagram SVG tertanam.';
        return;
      }
      try {
        const [THREE, { OrbitControls }, { RoomEnvironment }] = await Promise.all([
          import('https://esm.sh/three@0.187.0'),
          import('https://esm.sh/three@0.187.0/examples/jsm/controls/OrbitControls.js'),
          import('https://esm.sh/three@0.187.0/examples/jsm/environments/RoomEnvironment.js'),
        ]);
        stage.style.display = 'block';
        stage.innerHTML = '';
        const w = stage.clientWidth || 640;
        const h = 340;
        const isSpace = DATA.preset === 'solar_system';
        const isClassroom = !isSpace && DATA.preset !== 'water_cycle' && DATA.preset !== 'ecosystem';
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(isSpace ? '#0f172a' : isClassroom ? '#8fbde0' : '#dbeafe');
        const camera = new THREE.PerspectiveCamera(isClassroom ? 38 : 42, w / h, 0.1, 60);
        camera.position.set(0, isClassroom ? 1.82 : 2.25, isClassroom ? 4.45 : 6.2);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = isClassroom ? 1.02 : 0.96;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        stage.appendChild(renderer.domElement);

        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTex;
        scene.environmentIntensity = isClassroom ? 0.62 : 0.55;
        pmrem.dispose();

        scene.add(new THREE.HemisphereLight('#fffdf5', isSpace ? '#1e293b' : isClassroom ? '#6e523a' : '#4ade80', isClassroom ? 0.78 : 0.65));
        const sun = new THREE.DirectionalLight('#fff5db', isClassroom ? 1.75 : 1.45);
        sun.position.set(isClassroom ? -2.2 : 4.5, 7, isClassroom ? -3.5 : 4.5);
        sun.castShadow = true;
        scene.add(sun);
        const rim = new THREE.DirectionalLight(isClassroom ? '#ffedd5' : '#bae6fd', isClassroom ? 0.95 : 0.55);
        rim.position.set(isClassroom ? 1.8 : -4, isClassroom ? 2.4 : 3.5, isClassroom ? 4.2 : -5);
        scene.add(rim);
        if (isClassroom) {
          const heroWarm = new THREE.PointLight('#ffe7c2', 1.35, 9);
          heroWarm.position.set(0, 2.0, 2.5);
          scene.add(heroWarm);
        }

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.target.set(0, isClassroom ? 1.05 : 0.85, isClassroom ? 0.65 : 0.2);
        controls.enableDamping = true;
        controls.autoRotate = !isClassroom;
        controls.autoRotateSpeed = 0.4;
        controls.minDistance = 2.4;
        controls.maxDistance = 10;
        controls.maxPolarAngle = Math.PI / 2 - 0.04;


        const makeWoodTex = (baseHex, stripeHex) => {
          const cv = document.createElement('canvas');
          cv.width = 256; cv.height = 256;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = baseHex;
          ctx.fillRect(0, 0, 256, 256);
          ctx.fillStyle = stripeHex;
          ctx.globalAlpha = 0.22;
          for (let i = 0; i < 18; i++) ctx.fillRect(0, i * 14, 256, 4);
          const t = new THREE.CanvasTexture(cv);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        };


        const lanterns = [];
        if (isClassroom) {
          const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(14, 12),
            new THREE.MeshStandardMaterial({ map: makeWoodTex('#9a6a3f', '#6b4222'), roughness: 0.72 })
          );
          floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

          const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 5.2, 0.2), new THREE.MeshStandardMaterial({ color: '#e2ecf5', roughness: 0.85 }));
          wall.position.set(0, 2.6, -3.9); scene.add(wall);

          const winMat = new THREE.MeshBasicMaterial({ color: '#eef8ff' });
          const mullionMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 });
          [-2.8, 0, 2.8].forEach((wx) => {
            const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.45), winMat);
            pane.position.set(wx, 2.65, -3.76); scene.add(pane);
            const barV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.48, 0.08), mullionMat);
            barV.position.set(wx, 2.65, -3.73); scene.add(barV);
            const barH = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.07, 0.08), mullionMat);
            barH.position.set(wx, 2.75, -3.73); scene.add(barH);
            const beam = new THREE.Mesh(
              new THREE.ConeGeometry(1.15, 5.4, 14, 1, true),
              new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending })
            );
            beam.position.set(wx * 0.75, 2.2, -1.6); beam.rotation.x = 0.72; beam.rotation.z = -0.18; scene.add(beam);
          });

          const lanternColors = ['#fb923c', '#f472b6', '#4ade80', '#facc15', '#38bdf8', '#c084fc'];
          for (let i = 0; i < 10; i++) {
            const c = lanternColors[i % lanternColors.length];
            const orb = new THREE.Mesh(
              new THREE.SphereGeometry(0.14 + (i % 3) * 0.05, 16, 14),
              new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.8, roughness: 0.3 })
            );
            const baseY = 2.55 + (i % 3) * 0.35;
            orb.position.set(-3.4 + i * 0.76, baseY, -2.6 + (i % 2) * 0.9);
            scene.add(orb);
            lanterns.push({ orb, baseY, phase: i * 0.7 });
          }

          const heroDesk = new THREE.Mesh(
            new THREE.BoxGeometry(3.2, 0.12, 0.95),
            new THREE.MeshStandardMaterial({ map: makeWoodTex('#b87943', '#8a5428'), roughness: 0.58 })
          );
          heroDesk.position.set(0, 0.62, 1.48); heroDesk.castShadow = true; heroDesk.receiveShadow = true; scene.add(heroDesk);
          [-1.38, 1.38].forEach((lx) => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.8), new THREE.MeshStandardMaterial({ color: '#6b4222', roughness: 0.75 }));
            leg.position.set(lx, 0.31, 1.48); scene.add(leg);
          });
          [-0.95, -0.25, 0.25].forEach((px, idx) => {
            const paper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.32), new THREE.MeshStandardMaterial({ color: idx === 0 ? '#f8fafc' : '#fde68a', roughness: 0.85 }));
            paper.position.set(px, 0.688, 1.44); paper.rotation.y = (idx - 1) * 0.06; scene.add(paper);
          });
          const redBook = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.34), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 }));
          redBook.position.set(0.95, 0.702, 1.46); redBook.rotation.y = -0.14; scene.add(redBook);

          [-1.35, 1.35].forEach((dx) => {
            const sideDesk = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.09, 0.62), new THREE.MeshStandardMaterial({ map: makeWoodTex('#b87943', '#8a5428'), roughness: 0.62 }));
            sideDesk.position.set(dx, 0.58, 0.2); sideDesk.castShadow = true; scene.add(sideDesk);
          });
        } else {
          const ground = new THREE.Mesh(
            new THREE.CylinderGeometry(4.2, 4.5, 0.45, 36),
            new THREE.MeshStandardMaterial({ map: makeWoodTex(isSpace ? '#1e293b' : '#4ade80', isSpace ? '#334155' : '#16a34a'), roughness: 0.85 })
          );
          ground.position.y = -0.225; ground.receiveShadow = true; scene.add(ground);

          const focalOrb = new THREE.Mesh(
            new THREE.SphereGeometry(isSpace ? 0.65 : 0.45, 28, 24),
            new THREE.MeshStandardMaterial({
              color: isSpace ? '#f59e0b' : '#38bdf8',
              emissive: isSpace ? '#d97706' : '#0284c7',
              emissiveIntensity: isSpace ? 0.85 : 0.25,
              roughness: 0.35,
            })
          );
          focalOrb.position.set(0, isSpace ? 1.35 : 0.95, -0.75);
          focalOrb.castShadow = true;
          scene.add(focalOrb);
        }

        const podGroup = new THREE.Group();
        podGroup.position.set(0, isClassroom ? 0.69 : 0.02, isClassroom ? 1.48 : 0.75);
        const plinth = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.48, 0.11, 28),
          new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.42 })
        );
        plinth.position.y = 0.055; plinth.castShadow = true; podGroup.add(plinth);
        const podMat = new THREE.MeshPhysicalMaterial({
          color: '#6366f1',
          emissive: '#4f46e5',
          emissiveIntensity: 0.45,
          roughness: 0.18,
          clearcoat: 0.9,
        });
        const podOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 20), podMat);
        podOrb.position.y = 0.36; podOrb.castShadow = true; podGroup.add(podOrb);
        const waveRingMat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#38bdf8',
          emissiveIntensity: 0.65,
          roughness: 0.25,
        });
        const waveRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 12, 32), waveRingMat);
        waveRing.rotation.x = Math.PI / 2; waveRing.position.y = 0.36; podGroup.add(waveRing);
        const eqBars = [-0.26, -0.13, 0, 0.13, 0.26].map((bx, bi) => {
          const bar = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.032, 0.16, 6, 10),
            new THREE.MeshStandardMaterial({ color: '#a5b4fc', emissive: '#818cf8', emissiveIntensity: 0.4, roughness: 0.28 })
          );
          bar.position.set(bx, 0.2, 0.26);
          podGroup.add(bar);
          return { bar, phase: bi * 0.9 };
        });
        scene.add(podGroup);

        badge.textContent = isClassroom ? 'EduZone 3D Ruang Kelas Aktif' : 'EduZone 3D Tematik Aktif';
        info.textContent = isClassroom
          ? 'Panggung 3D Ruang Kelas aktif (seret untuk putar kamera; visualizer audio narator sinkron Studio AI TTS).'
          : 'Panggung 3D interaktif aktif (seret untuk putar kamera; visualizer audio narator sinkron Studio AI TTS).';

        const startMs = performance.now();
        (function tick() {
          requestAnimationFrame(tick);
          const t = (performance.now() - startMs) / 1000;
          const speaking = Boolean(window.__eduzone3dSpeaking);
          lanterns.forEach((l) => { l.orb.position.y = l.baseY + Math.sin(t * 1.3 + l.phase) * 0.06; });
          podOrb.position.y = 0.36 + Math.sin(t * 2.1) * 0.025;
          podOrb.scale.setScalar(speaking ? 1 + Math.abs(Math.sin(t * 9)) * 0.14 : 1);
          podMat.emissiveIntensity = speaking ? 0.95 : 0.4;
          waveRing.scale.setScalar(speaking ? 1 + Math.abs(Math.sin(t * 7)) * 0.22 : 1);
          waveRing.rotation.z = t * (speaking ? 1.4 : 0.35);
          eqBars.forEach((item) => {
            const amp = speaking ? 0.8 + Math.abs(Math.sin(t * 11 + item.phase)) * 1.45 : 0.45 + Math.abs(Math.sin(t * 2 + item.phase)) * 0.25;
            item.bar.scale.set(1, amp, 1);
          });
          controls.update();
          renderer.render(scene, camera);
        })();
      } catch {
        badge.textContent = 'Mode Offline (Poster 3D PixarArt)';
        info.textContent = 'Mode Offline: memakai poster 3D PixarArt & diagram SVG tertanam di kartu materi.';
      }
    }
    bootInteractive3D(false);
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
    illustrationEngine: '3d_animated',
    scene3dPreset: detect3dScenePreset(topic, params.subjectLabel),
  };
}
