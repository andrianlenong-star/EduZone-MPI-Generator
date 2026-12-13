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
 *   with Kiki, Raka & Lobi, OrbitControls, RoomEnvironment lighting, and lip-sync.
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
          <span class="badge" style="margin:0;">EduZone 3D PixarArt • Kiki, Raka &amp; Lobi</span>
          <p id="stage-3d-info" style="font-size:12px;color:#475569;margin:4px 0 0;">Memuat panggung 3D PixarArt Three.js (OrbitControls + RoomEnvironment PBR)...</p>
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
        const fullText = sentences.map((el) => el.textContent.trim()).filter(Boolean).join(' ').slice(0, 2000);
        const isCrossOrigin = Boolean(apiBase && apiBase !== window.location.origin);
        const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
        if (token) headers['Authorization'] = 'Bearer ' + token;

        const res = await fetch(apiBase + '/api/tts', {
          method: 'POST',
          credentials: isCrossOrigin ? 'omit' : 'include',
          headers,
          signal: abortController.signal,
          body: JSON.stringify({
            text: fullText,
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
          const blob = await res.blob();
          studioFetchedSrc = URL.createObjectURL(blob);
        } else {
          const json = await res.json();
          if (!json.audioBase64) throw new Error(json.error || 'Audio Studio AI tidak tersedia.');
          studioFetchedSrc = 'data:' + (json.mimeType || 'audio/wav') + ';base64,' + json.audioBase64;
        }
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
        const h = 320;
        const isSpace = DATA.preset === 'solar_system';
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(isSpace ? '#0f172a' : '#dbeafe');
        const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 60);
        camera.position.set(0, 2.25, 6.2);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.96;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        stage.appendChild(renderer.domElement);

        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTex;
        scene.environmentIntensity = 0.55;
        pmrem.dispose();

        scene.add(new THREE.HemisphereLight('#ffffff', isSpace ? '#1e293b' : '#4ade80', 0.65));
        const sun = new THREE.DirectionalLight('#fffbeb', 1.45);
        sun.position.set(4.5, 7, 4.5);
        sun.castShadow = true;
        scene.add(sun);
        const rim = new THREE.DirectionalLight('#bae6fd', 0.55);
        rim.position.set(-4, 3.5, -5);
        scene.add(rim);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.target.set(0, 0.85, 0.2);
        controls.enableDamping = true;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.45;
        controls.minDistance = 3.2;
        controls.maxDistance = 10;
        controls.maxPolarAngle = Math.PI / 2 - 0.06;

        const makeGroundTex = () => {
          const cv = document.createElement('canvas');
          cv.width = 256; cv.height = 256;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = isSpace ? '#1e293b' : '#4ade80';
          ctx.fillRect(0, 0, 256, 256);
          ctx.fillStyle = isSpace ? '#334155' : '#16a34a';
          ctx.globalAlpha = 0.22;
          for (let i = 0; i < 36; i++) {
            ctx.beginPath();
            ctx.arc((i * 53) % 256, (i * 97) % 256, 10 + (i % 4) * 5, 0, Math.PI * 2);
            ctx.fill();
          }
          const t = new THREE.CanvasTexture(cv);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        };

        const ground = new THREE.Mesh(
          new THREE.CylinderGeometry(4.2, 4.5, 0.45, 36),
          new THREE.MeshStandardMaterial({ map: makeGroundTex(), roughness: 0.85 })
        );
        ground.position.y = -0.225;
        ground.receiveShadow = true;
        scene.add(ground);

        const makeEyeTex = (irisHex) => {
          const cv = document.createElement('canvas');
          cv.width = 256; cv.height = 256;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, 256, 256);
          ctx.beginPath(); ctx.arc(128, 128, 34, 0, Math.PI * 2); ctx.fillStyle = irisHex; ctx.fill();
          ctx.beginPath(); ctx.arc(128, 128, 18, 0, Math.PI * 2); ctx.fillStyle = '#090d16'; ctx.fill();
          ctx.beginPath(); ctx.arc(116, 115, 9, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
          ctx.beginPath(); ctx.arc(138, 138, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
          const t = new THREE.CanvasTexture(cv);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        };

        const makeTree = (x, z, s) => {
          const tr = new THREE.Group();
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.16 * s, 0.9 * s, 10), new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.88 }));
          trunk.position.y = 0.45 * s; trunk.castShadow = true; tr.add(trunk);
          const lMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 });
          [[0, 1.15, 0, 0.52], [-0.3, 0.95, 0.12, 0.38], [0.3, 0.98, -0.1, 0.38]].forEach(([px, py, pz, r]) => {
            const p = new THREE.Mesh(new THREE.SphereGeometry(r * s, 14, 12), lMat);
            p.position.set(px * s, py * s, pz * s); p.castShadow = true; tr.add(p);
          });
          tr.position.set(x, 0, z);
          scene.add(tr);
        };
        if (!isSpace) { makeTree(-2.7, -1.5, 1.0); makeTree(2.8, -1.6, 0.9); }

        const makePixarKid = (cfg) => {
          const g = new THREE.Group();
          const skinMat = new THREE.MeshPhysicalMaterial({ color: cfg.skin, roughness: 0.55, clearcoat: 0.08, sheen: 0.25 });
          const shirtMat = new THREE.MeshPhysicalMaterial({ color: cfg.shirt, roughness: 0.75, sheen: 0.4 });
          const pantMat = new THREE.MeshStandardMaterial({ color: cfg.pants, roughness: 0.75 });
          const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.6 });
          const accentMat = new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.48 });

          [-0.13, 0.13].forEach((lx) => {
            const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.2, 8, 10), pantMat);
            leg.position.set(lx, 0.26, 0); leg.castShadow = true; g.add(leg);
            const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.11, 8, 10), accentMat);
            shoe.rotation.x = Math.PI / 2; shoe.position.set(lx, 0.08, 0.04); shoe.castShadow = true; g.add(shoe);
          });

          const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.3, 10, 16), shirtMat);
          torso.position.y = 0.66; torso.scale.set(1.05, 1, 0.88); torso.castShadow = true; g.add(torso);

          const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 8, 10), shirtMat);
          armL.position.set(-0.28, 0.68, 0.04); armL.rotation.z = 0.24; armL.castShadow = true; g.add(armL);
          const armR = armL.clone(); armR.position.set(0.28, 0.74, 0.08); armR.rotation.z = -0.55; g.add(armR);

          const headG = new THREE.Group();
          headG.position.y = 1.16;
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 26, 22), skinMat);
          head.castShadow = true; headG.add(head);

          const eyeMat = new THREE.MeshPhysicalMaterial({ map: makeEyeTex(cfg.eye), roughness: 0.12, clearcoat: 0.9 });
          [-0.105, 0.105].forEach((ex, i) => {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.084, 18, 16), eyeMat);
            eye.position.set(ex, 0.03, 0.24); eye.rotation.y = -Math.PI / 2; headG.add(eye);
            const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.055, 6, 8), hairMat);
            brow.rotation.z = Math.PI / 2 + (i === 0 ? 0.1 : -0.1);
            brow.position.set(ex, 0.125, 0.255); headG.add(brow);
          });
          const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), skinMat);
          nose.position.set(0, -0.02, 0.29); headG.add(nose);

          const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshStandardMaterial({ color: '#9f1239' }));
          mouth.scale.set(1.25, 0.35, 0.45); mouth.position.set(0, -0.085, 0.265); headG.add(mouth);

          const crown = new THREE.Mesh(new THREE.SphereGeometry(0.305, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
          crown.position.set(0, 0.045, -0.055); crown.rotation.x = -0.45; headG.add(crown);

          if (cfg.buns) {
            [-1, 1].forEach((s) => {
              const bun = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), hairMat);
              bun.position.set(s * 0.25, 0.22, -0.06); headG.add(bun);
            });
          } else {
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.315, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), accentMat);
            cap.position.set(0, 0.05, -0.01); cap.rotation.x = -0.18; headG.add(cap);
          }
          g.add(headG);
          g.position.set(cfg.x, 0, 0.35);
          g.rotation.y = cfg.x < 0 ? 0.25 : -0.25;
          scene.add(g);
          return { g, headG, armR, mouth, phase: cfg.x };
        };

        const kiki = makePixarKid({ x: -1.05, skin: '#f6c59f', shirt: '#facc15', pants: '#0284c7', hair: '#2d1e1b', eye: '#2e2459', accent: '#fb7185', buns: true });
        const raka = makePixarKid({ x: 1.05, skin: '#eab38f', shirt: '#4f46e5', pants: '#d97706', hair: '#3e2723', eye: '#3f2a1d', accent: '#10b981', buns: false });

        // Lobi si Kelinci
        const lobi = new THREE.Group();
        const furMat = new THREE.MeshPhysicalMaterial({ color: '#fff7ed', roughness: 0.6, sheen: 0.45 });
        const lobiBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.2, 8, 14), furMat);
        lobiBody.position.y = 0.28; lobiBody.castShadow = true; lobi.add(lobiBody);
        const lobiHead = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 16), furMat);
        lobiHead.position.set(0, 0.58, 0.03); lobiHead.castShadow = true; lobi.add(lobiHead);
        [-1, 1].forEach((s) => {
          const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.26, 8, 10), furMat);
          ear.position.set(s * 0.095, 0.86, 0); ear.rotation.z = s * -0.16; lobi.add(ear);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), new THREE.MeshPhysicalMaterial({ map: makeEyeTex('#1e1b4b'), roughness: 0.12, clearcoat: 0.9 }));
          eye.position.set(s * 0.08, 0.6, 0.19); eye.rotation.y = -Math.PI / 2; lobi.add(eye);
        });
        lobi.position.set(0, 0, 0.95);
        scene.add(lobi);

        badge.textContent = 'EduZone 3D PixarArt Aktif';
        info.textContent = 'Panggung 3D PixarArt interaktif aktif (seret untuk putar kamera; Kiki, Raka & Lobi sinkron lip-sync narasi).';

        const startMs = performance.now();
        (function tick() {
          requestAnimationFrame(tick);
          const t = (performance.now() - startMs) / 1000;
          [kiki, raka].forEach((ch) => {
            ch.g.position.y = Math.abs(Math.sin(t * 2.1 + ch.phase)) * 0.035;
            ch.headG.rotation.y = Math.sin(t * 0.9 + ch.phase) * 0.08;
            ch.armR.rotation.z = -0.55 + Math.sin(t * 2.4 + ch.phase) * 0.18;
            const sy = window.__eduzone3dSpeaking ? 0.45 + Math.abs(Math.sin(t * 13)) * 1.35 : 0.35;
            ch.mouth.scale.set(1.25, sy, 0.45);
          });
          lobi.position.y = Math.abs(Math.sin(t * 2.6)) * 0.045;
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
