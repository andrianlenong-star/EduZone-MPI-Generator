/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useState, useEffect, useRef } from 'react';
import {
  PromptInput,
  MediaType,
  ToneKey,
  EducationalPhase,
  SubjectType,
  phaseLabels,
  subjectLabels,
  EXAMPLE_DATA,
  EXAMPLE_TTS_DATA,
  validatePromptInput,
  generatePromptText,
  getReadyToUseTTSCode,
  isCambridgeSelection,
} from './utils/promptGenerator.ts';

import TeacherAccessGate, {
  type TeacherGateMode,
} from './components/TeacherAccessGate.tsx';

const LiveTTSDemo = lazy(() => import('./components/LiveTTSDemo.tsx'));
const MpiCanvasStudio = lazy(() => import('./components/MpiCanvasStudio.tsx'));

const FORM_STORAGE_KEY = 'eduzone_form_state_v1';
const TAB_STORAGE_KEY = 'eduzone_active_tab_v1';

type TabKey = 'prompt' | 'code' | 'canvas' | 'demo';

function readStoredForm(): PromptInput | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FORM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PromptInput>;
    if (parsed && typeof parsed.topic === 'string' && typeof parsed.audience === 'string') {
      return {
        topic: parsed.topic,
        audience: parsed.audience,
        phase: parsed.phase && parsed.phase in phaseLabels ? parsed.phase : 'fase_c',
        subject: parsed.subject && parsed.subject in subjectLabels ? parsed.subject : 'ipas',
        mediaType: parsed.mediaType || 'tts_feature',
        objective: parsed.objective || '',
        tone: parsed.tone || 'fun',
        extra: parsed.extra || '',
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function readStoredTab(): TabKey {
  if (typeof window === 'undefined') return 'prompt';
  try {
    const raw = window.localStorage.getItem(TAB_STORAGE_KEY);
    if (raw === 'prompt' || raw === 'code' || raw === 'canvas' || raw === 'demo') {
      return raw;
    }
  } catch {
    // Ignore
  }
  return 'prompt';
}

export default function App() {
  const initialFormRef = useRef<PromptInput | null>(null);
  if (initialFormRef.current === null) {
    initialFormRef.current = readStoredForm() || EXAMPLE_TTS_DATA;
  }
  const initialForm = initialFormRef.current;

  const [topic, setTopic] = useState(initialForm.topic);
  const [audience, setAudience] = useState(initialForm.audience);
  const [phase, setPhase] = useState<EducationalPhase>(initialForm.phase || 'fase_c');
  const [subject, setSubject] = useState<SubjectType>(initialForm.subject || 'ipas');
  const [mediaType, setMediaType] = useState<MediaType>(initialForm.mediaType);
  const [objective, setObjective] = useState(initialForm.objective || '');
  const [tone, setTone] = useState<ToneKey>(initialForm.tone);
  const [extra, setExtra] = useState(initialForm.extra || '');

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isPrivatePreviewOrigin =
    appOrigin.includes('ais-dev-') ||
    appOrigin.includes('localhost') ||
    appOrigin.includes('127.0.0.1');
  const [promptOutput, setPromptOutput] = useState(() =>
    generatePromptText(initialForm, appOrigin),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedBridgeToken, setCopiedBridgeToken] = useState(false);
  const [isHighlighting, setIsHighlighting] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>(() => readStoredTab());
  const [showCurriculumModal, setShowCurriculumModal] = useState(false);

  // Single-user Personal Teacher Tool session state (kept only in React memory)
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authMode, setAuthMode] = useState<TeacherGateMode>('checking');
  const [authToken, setAuthToken] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const codeTextareaRef = useRef<HTMLTextAreaElement>(null);

  const refreshAuthStatus = async () => {
    try {
      const res = await fetch('/api/auth', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        mode?: TeacherGateMode;
        token?: string;
      };
      setIsAuthenticated(Boolean(data.authenticated));
      setAuthMode(data.mode || 'env_configured');
      if (data.authenticated && data.token) {
        setAuthToken(data.token);
      }
    } catch {
      setIsAuthenticated(false);
      setAuthMode('env_configured');
    } finally {
      setAuthChecked(true);
    }
  };

  useEffect(() => {
    void refreshAuthStatus();
  }, []);

  const handleTeacherLogout = async () => {
    setAuthToken(null);
    setIsAuthenticated(false);
    try {
      await fetch('/api/auth', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch {
      // Ignore network error during logout
    }
    await refreshAuthStatus();
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(
        FORM_STORAGE_KEY,
        JSON.stringify({
          topic,
          audience,
          phase,
          subject,
          mediaType,
          objective,
          tone,
          extra,
        } satisfies PromptInput),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [topic, audience, phase, subject, mediaType, objective, tone, extra]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TAB_STORAGE_KEY, activeTab);
    } catch {
      // Ignore
    }
  }, [activeTab]);

  const handleGenerate = (customInput?: PromptInput) => {
    const currentTopic = customInput ? customInput.topic : topic;
    const currentAudience = customInput ? customInput.audience : audience;

    const validation = validatePromptInput(currentTopic, currentAudience);
    if (!validation.isValid) {
      setValidationError(validation.errorMessage || 'Harap lengkapi formulir.');
      return;
    }

    setValidationError(null);

    const inputData: PromptInput = customInput || {
      topic,
      audience,
      phase,
      subject,
      mediaType,
      objective,
      tone,
      extra,
    };

    const generated = generatePromptText(inputData, appOrigin);
    setPromptOutput(generated);

    // Highlight animation
    setIsHighlighting(true);
    setTimeout(() => {
      setIsHighlighting(false);
    }, 400);
  };

  const applyExample = (data: PromptInput) => {
    setTopic(data.topic);
    setAudience(data.audience);
    setPhase(data.phase || 'fase_c');
    setSubject(data.subject || 'ipas');
    setMediaType(data.mediaType);
    setObjective(data.objective || '');
    setTone(data.tone);
    setExtra(data.extra || '');
    setValidationError(null);

    handleGenerate({
      ...data,
      phase: data.phase || 'fase_c',
      subject: data.subject || 'ipas',
    });
  };

  const handleCopyPrompt = async () => {
    if (!promptOutput) {
      setValidationError('Tidak ada prompt yang bisa disalin. Buat prompt terlebih dahulu!');
      return;
    }

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(promptOutput);
      } else if (textareaRef.current) {
        textareaRef.current.select();
        document.execCommand('copy');
        window.getSelection()?.removeAllRanges();
      }
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      if (textareaRef.current) {
        textareaRef.current.select();
        document.execCommand('copy');
        window.getSelection()?.removeAllRanges();
        setCopiedPrompt(true);
        setTimeout(() => setCopiedPrompt(false), 2000);
      }
    }
  };

  const handleCopyCode = async () => {
    const code = getReadyToUseTTSCode(appOrigin);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
      } else if (codeTextareaRef.current) {
        codeTextareaRef.current.select();
        document.execCommand('copy');
        window.getSelection()?.removeAllRanges();
      }
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      if (codeTextareaRef.current) {
        codeTextareaRef.current.select();
        document.execCommand('copy');
        window.getSelection()?.removeAllRanges();
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      }
    }
  };

  const handleCopyBridgeToken = async () => {
    if (!authToken) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(authToken);
      }
      setCopiedBridgeToken(true);
      setTimeout(() => setCopiedBridgeToken(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (!authChecked) {
    return (
      <TeacherAccessGate
        mode="checking"
        onAuthenticated={() => {}}
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <TeacherAccessGate
        mode={authMode}
        onAuthenticated={(token) => {
          setAuthToken(token);
          setIsAuthenticated(true);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-8 flex flex-col items-center">
      {/* Header with Custom Logo and Creator Info */}
      <header className="w-full max-w-6xl mb-8 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-center md:text-left flex-col md:flex-row">
          {/* Neon Logo EduZone */}
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 rounded-2xl blur-sm opacity-70 group-hover:opacity-100 transition duration-300"></div>
            <img
              src="/assets/aistudio/Logo_EduZone_6696d678.png"
              alt="Logo EduZone"
              className="relative w-16 h-16 md:w-20 md:h-20 rounded-2xl shadow-xl object-cover bg-slate-900 border border-white/20"
            />
          </div>

          <div>
            <div className="flex flex-col md:flex-row md:items-baseline gap-2">
              <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight">
                EduZone MPI Prompt
              </h1>
            </div>

            {/* Creator Attribution */}
            <div className="mt-1 flex items-center justify-center md:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200 shadow-xs">
                <i className="fa-solid fa-user-pen text-indigo-600" aria-hidden="true"></i>
                Created by: <strong>ANDRIAN, S.S.Gr.</strong>
              </span>
            </div>

            <p className="text-gray-600 mt-1.5 text-xs md:text-sm font-medium">
              Generator Media Pembelajaran Interaktif (MPI) AI untuk Gemini Canvas, Canva, dan Web App Edukasi.
            </p>
          </div>
        </div>

        {/* Personal Teacher Badge & Session Lock */}
        <div className="mt-2 md:mt-0 flex flex-wrap items-center justify-center gap-2">
          <div className="bg-brand-100 text-brand-700 px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-2 border border-brand-200 shadow-xs">
            <i className="fa-solid fa-user-shield text-brand-600" aria-hidden="true"></i>
            <span>Personal Teacher Tool (Single-User)</span>
          </div>
          {authToken && (
            <button
              type="button"
              onClick={() => void handleCopyBridgeToken()}
              title="Salin Token Sesi sementara untuk menyambungkan Studio AI Gemini Neural TTS di Gemini Canvas"
              className="px-3.5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            >
              <i className={`fa-solid ${copiedBridgeToken ? 'fa-check' : 'fa-link'}`} aria-hidden="true"></i>
              <span>{copiedBridgeToken ? 'Token Bridge Disalin!' : 'Salin Token Bridge Canvas'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleTeacherLogout()}
            title="Kunci aplikasi dan keluar dari sesi guru"
            className="px-3.5 py-2 rounded-full bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <i className="fa-solid fa-lock" aria-hidden="true"></i>
            <span>Kunci Sesi</span>
          </button>
        </div>
      </header>

      {/* Preset Quick Selectors */}
      <section aria-label="Preset Pilihan Cepat" className="w-full max-w-6xl mb-6">
        <div className="glass-panel rounded-xl p-3 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs md:text-sm">
          <div className="flex items-center gap-2 text-gray-700 font-semibold">
            <i className="fa-solid fa-wand-magic-sparkles text-brand-600"></i>
            <span>Preset Rekomendasi:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyExample(EXAMPLE_TTS_DATA)}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <i className="fa-solid fa-volume-high"></i>
              <span>Fitur TTS Interaktif (Audio &amp; Highlight)</span>
            </button>
            <button
              type="button"
              onClick={() => applyExample(EXAMPLE_DATA)}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-gray-700 font-medium border border-gray-300 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-rocket text-purple-600"></i>
              <span>Tata Surya (Web App Canvas)</span>
            </button>
            <button
              type="button"
              onClick={() => applyExample({
                topic: 'Siklus Air dan Kelestarian Lingkungan',
                audience: 'Siswa SD Kelas 5 Kurikulum Merdeka',
                phase: 'fase_c',
                subject: 'ipas',
                mediaType: 'module',
                objective: 'Siswa dapat menjelaskan tahapan evaporasi, kondensasi, presipitasi dan pentingnya hemat air.',
                tone: 'fun',
                extra: 'Langsung bangun aplikasi MPI lengkap tanpa proposal: panggung 3D Siklus Air & Visualizer Audio Narator (Three.js, tanpa tokoh karakter), narasi Gemini Neural TTS Free Tier, simulasi 3D relevan, LKPD digital, kuis ber-skor + pembahasan, kesimpulan & refleksi.',
              })}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-gray-700 font-medium border border-gray-300 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-cloud-showers-heavy text-blue-500"></i>
              <span>Siklus Air (Modul SD)</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCurriculumModal(true)}
              className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold border border-indigo-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-graduation-cap text-indigo-600"></i>
              <span>Panduan Kelas, Kurikulum &amp; Mapel</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <main className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Input Form (7 columns wide) */}
        <section aria-labelledby="form-heading" className="lg:col-span-6 glass-panel rounded-2xl shadow-xl p-6 md:p-7 w-full">
          <h2 id="form-heading" className="text-xl font-bold text-gray-800 mb-6 border-b border-gray-200 pb-4 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <i className="fa-solid fa-sliders text-brand-600" aria-hidden="true"></i> Konfigurasi Media Pembelajaran
            </span>
            <span className="text-xs font-normal text-gray-500">EduZone Framework</span>
          </h2>

          {validationError && (
            <div
              role="alert"
              className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between"
            >
              <span>{validationError}</span>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                className="text-red-500 hover:text-red-700 font-bold ml-2 text-sm cursor-pointer"
                aria-label="Tutup pesan peringatan"
              >
                ✕
              </button>
            </div>
          )}

          <form
            id="promptForm"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              handleGenerate();
            }}
          >
            {/* Topic */}
            <div>
              <label htmlFor="topic" className="block text-sm font-medium text-gray-700 mb-1">
                1. Topik Materi (Apa yang ingin diajarkan?)
              </label>
              <input
                type="text"
                id="topic"
                value={topic}
                onChange={(e) => {
                  setTopic(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Contoh: Fitur Text-to-Speech (TTS) atau Siklus Air SD"
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-shadow outline-none text-sm"
                required
              />
            </div>

            {/* Audience */}
            <div>
              <label htmlFor="audience" className="block text-sm font-medium text-gray-700 mb-1">
                2. Target Audiens (Siapa yang akan belajar?)
              </label>
              <input
                type="text"
                id="audience"
                value={audience}
                onChange={(e) => {
                  setAudience(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Contoh: Siswa Sekolah Dasar Kelas 5 / Pengembang MPI"
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-shadow outline-none text-sm"
                required
              />
            </div>

            {/* Curriculum Phase/Stage and Subject Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="phase" className="block text-sm font-medium text-gray-700 mb-1">
                  Fase / Stage &amp; Jenjang Kelas
                </label>
                <select
                  id="phase"
                  value={phase}
                  onChange={(e) => setPhase(e.target.value as EducationalPhase)}
                  className="w-full px-3 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none bg-white text-gray-800 text-xs md:text-sm font-medium"
                >
                  <optgroup label="Kurikulum Merdeka (Indonesia)">
                    <option value="fase_a">Fase A (Kelas 1 - 2 SD)</option>
                    <option value="fase_b">Fase B (Kelas 3 - 4 SD)</option>
                    <option value="fase_c">Fase C (Kelas 5 - 6 SD)</option>
                    <option value="umum">Umum / Terbuka (SD Kelas 1 - 6)</option>
                  </optgroup>
                  <optgroup label="Cambridge International Curriculum">
                    <option value="cambridge_primary">Cambridge Primary (Stage 1 - 6)</option>
                    <option value="cambridge_lower_secondary">Cambridge Lower Secondary (Stage 7 - 9)</option>
                  </optgroup>
                </select>
              </div>

              <div>
                <label htmlFor="subject" className="block text-sm font-medium text-gray-700 mb-1">
                  Mata Pelajaran (Mapel)
                </label>
                <select
                  id="subject"
                  value={subject}
                  onChange={(e) => {
                    const nextSubject = e.target.value as SubjectType;
                    setSubject(nextSubject);
                    const nextIsCambridge = isCambridgeSelection(nextSubject);
                    const phaseIsCambridge = isCambridgeSelection(undefined, phase);
                    if (nextIsCambridge && !phaseIsCambridge) {
                      setPhase('cambridge_primary');
                    } else if (!nextIsCambridge && phaseIsCambridge) {
                      setPhase('fase_c');
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none bg-white text-gray-800 text-xs md:text-sm font-medium"
                >
                  <optgroup label="Kurikulum Merdeka (Indonesia)">
                    <option value="ipas">IPAS (Alam &amp; Sosial)</option>
                    <option value="bahasa_indonesia">Bahasa Indonesia</option>
                    <option value="matematika">Matematika</option>
                    <option value="pancasila">Pendidikan Pancasila</option>
                    <option value="bahasa_inggris">Bahasa Inggris</option>
                    <option value="lainnya">Lainnya / Muatan Lokal</option>
                  </optgroup>
                  <optgroup label="Cambridge International Curriculum">
                    <option value="cambridge_math">Math (Mathematics — Cambridge)</option>
                    <option value="cambridge_english">English (Cambridge)</option>
                    <option value="cambridge_science">Science (Cambridge)</option>
                    <option value="cambridge_ict">ICT (Computing &amp; ICT — Cambridge)</option>
                  </optgroup>
                </select>
              </div>
            </div>

            {/* Media Type */}
            <div>
              <label htmlFor="mediaType" className="block text-sm font-medium text-gray-700 mb-1">
                3. Jenis Multimedia / Output
              </label>
              <select
                id="mediaType"
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as MediaType)}
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none bg-white text-gray-800 text-sm font-medium"
              >
                <option value="tts_feature">⭐ Direct Build MPI: TTS Gemini Neural (Free Tier) + EduZone 3D Engine (Default)</option>
                <option value="app_game">Direct Build MPI: Web App / Game Interaktif 3D (Three.js + TTS Free Tier)</option>
                <option value="presentation">Direct Build MPI: Slide Presentasi Interaktif 3D (TTS Free Tier + LKPD)</option>
                <option value="module">Direct Build MPI: Modul Ajar &amp; LKPD Digital 3D (TTS Free Tier + Kuis)</option>
                <option value="video_script">Direct Build MPI: Pemutar Cerita &amp; Video Animasi 3D (Narator TTS)</option>
                <option value="quiz">Direct Build MPI: Asesmen Interaktif + Pembahasan &amp; Refleksi 3D</option>
              </select>
            </div>

            {/* Learning Objective */}
            <div>
              <label htmlFor="objective" className="block text-sm font-medium text-gray-700 mb-1">
                4. Tujuan Pembelajaran (Capaian)
              </label>
              <textarea
                id="objective"
                rows={4}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Contoh: Siswa dapat mendengarkan narasi suara dengan penyorotan kalimat otomatis..."
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-shadow outline-none resize-none text-sm"
              ></textarea>
            </div>

            {/* Tone/Style */}
            <div>
              <label htmlFor="tone" className="block text-sm font-medium text-gray-700 mb-1">
                5. Gaya Bahasa &amp; Pendekatan
              </label>
              <select
                id="tone"
                value={tone}
                onChange={(e) => setTone(e.target.value as ToneKey)}
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none bg-white text-gray-800 text-sm"
              >
                <option value="fun">Menyenangkan, Interaktif &amp; Penuh Rasa Ingin Tahu (Fun &amp; Engaging)</option>
                <option value="formal">Formal, Akademis &amp; Terstruktur (High Education)</option>
                <option value="storytelling">Bercerita (Storytelling) berbasis Studi Kasus</option>
                <option value="simple">Sangat Sederhana, Bertahap (Step-by-step) &amp; Mudah Dicerna</option>
              </select>
            </div>

            {/* Additional Custom Instructions */}
            <div>
              <label htmlFor="extra" className="block text-sm font-medium text-gray-700 mb-1">
                6. Instruksi Tambahan (Opsional)
              </label>
              <input
                type="text"
                id="extra"
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                placeholder="Contoh: Tambahkan 7 tombol audio lengkap, kecepatan 0.75x-1.5x, ilustrasi 3D tematik & visualizer narator."
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-shadow outline-none text-sm"
              />
            </div>

            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleGenerate()}
                className="bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white px-6 py-3 rounded-lg font-semibold transition-all flex items-center gap-2 shadow-lg shadow-brand-500/30 cursor-pointer text-sm"
              >
                <i className="fa-solid fa-gears" aria-hidden="true"></i> Buat Prompt Sekarang
              </button>
              <button
                type="button"
                onClick={() => applyExample(EXAMPLE_TTS_DATA)}
                className="bg-gray-100 hover:bg-gray-200 active:scale-[0.98] text-gray-700 px-4 py-3 rounded-lg font-medium transition-all border border-gray-300 text-sm flex items-center gap-2 cursor-pointer"
              >
                <i className="fa-solid fa-lightbulb text-yellow-500" aria-hidden="true"></i> Isi Data Contoh TTS
              </button>
            </div>
          </form>
        </section>

        {/* Right Column: Tabbed Output Panel (6 columns wide) */}
        <section aria-labelledby="result-heading" className="lg:col-span-6 flex flex-col gap-6 w-full">
          {/* Navigation Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-gray-200/80 p-1 rounded-xl shadow-inner text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('prompt')}
              className={`py-2 px-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'prompt'
                  ? 'bg-white text-brand-700 font-bold shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <i className="fa-solid fa-terminal"></i>
              <span>1. Prompt AI</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`py-2 px-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'code'
                  ? 'bg-white text-indigo-700 font-bold shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <i className="fa-solid fa-code"></i>
              <span>2. Kode Modul</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('canvas')}
              className={`py-2 px-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'canvas'
                  ? 'bg-white text-purple-700 font-bold shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <i className="fa-solid fa-wand-magic-sparkles"></i>
              <span>3. MPI Canvas</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('demo')}
              className={`py-2 px-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'demo'
                  ? 'bg-white text-emerald-700 font-bold shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <i className="fa-solid fa-circle-play"></i>
              <span>4. Demo TTS</span>
            </button>
          </div>

          {/* TAB 1: Generated AI Prompt */}
          {activeTab === 'prompt' && (
            <div className="glass-panel rounded-2xl shadow-xl p-6 flex flex-col border-t-4 border-t-brand-500 min-h-[500px]">
              <div className="flex justify-between items-center mb-3">
                <h2 id="result-heading" className="text-lg md:text-xl font-bold text-gray-800 flex items-center gap-2">
                  <i className="fa-solid fa-bolt text-brand-600" aria-hidden="true"></i> Prompt Direct Execution MPI
                </h2>
                {copiedPrompt && (
                  <span
                    id="copyBadge"
                    className="bg-green-100 text-green-700 text-xs px-2.5 py-1 rounded font-bold uppercase tracking-wider transition-opacity animate-pulse"
                  >
                    Tersalin!
                  </span>
                )}
              </div>

              <p className="text-xs text-gray-500 mb-3">
                Tempelkan prompt di bawah ke <strong>Gemini Canvas</strong> agar aplikasi MPI lengkap langsung dibangun otomatis (tanpa tahap proposal/perancangan), atau buka tab <strong>3. MPI Canvas</strong>!
              </p>

              <div className="relative flex-grow flex flex-col">
                <textarea
                  ref={textareaRef}
                  id="promptOutput"
                  readOnly
                  value={promptOutput}
                  className={`w-full flex-grow min-h-[360px] p-4 pr-14 rounded-xl border border-gray-200 text-gray-800 text-xs md:text-sm font-mono leading-relaxed outline-none resize-none transition-colors ${
                    isHighlighting ? 'bg-brand-50' : 'bg-gray-50'
                  }`}
                  placeholder="Hasil prompt akan muncul di sini..."
                ></textarea>

                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  id="copyBtn"
                  aria-label="Salin Prompt"
                  className="absolute top-4 right-4 bg-white hover:bg-gray-100 text-gray-700 p-2.5 rounded-lg shadow-md border border-gray-200 transition-colors tooltip group cursor-pointer"
                >
                  {copiedPrompt ? (
                    <i className="fa-solid fa-check text-green-600" aria-hidden="true"></i>
                  ) : (
                    <i className="fa-regular fa-copy" aria-hidden="true"></i>
                  )}
                  <span className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-gray-800 text-white text-xs py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap">
                    Salin Prompt
                  </span>
                </button>
              </div>

              <div className="mt-4 bg-emerald-50 border border-emerald-200 p-3 rounded-lg flex gap-3 text-xs md:text-sm text-emerald-900">
                <i className="fa-solid fa-shield-halved mt-0.5 shrink-0 text-emerald-700" aria-hidden="true"></i>
                <p>
                  <b>Direct MPI Build Mode • 100% Free Tier &amp; 3D Only:</b> Prompt ini memerintahkan Gemini Canvas langsung membangun aplikasi MPI penuh (pembuka, tujuan, apersepsi, materi 3D <strong>EduZone 3D Animated Engine</strong>, narasi <strong>Gemini Neural TTS Free Tier</strong>, simulasi Three.js bila relevan, LKPD digital, kuis &amp; pembahasan, refleksi) tanpa proposal atau API berbayar.
                </p>
              </div>
              {isPrivatePreviewOrigin && (
                <div className="mt-3 bg-amber-50 border border-amber-300 p-3 rounded-lg flex gap-2.5 text-xs text-amber-950">
                  <i className="fa-solid fa-triangle-exclamation mt-0.5 shrink-0 text-amber-600" aria-hidden="true"></i>
                  <p>
                    <strong>Info Jembatan Studio AI Canvas:</strong> Anda sedang membuka aplikasi dari alamat privat (<code className="bg-amber-100 px-1 rounded">{appOrigin}</code>). Agar Gemini Canvas (<code>gemini.google.com</code>) dapat memanggil suara <strong>Studio AI Gemini Neural TTS</strong> tanpa terblokir login preview, buka EduZone dari URL publik <strong>Vercel</strong> Anda, klik <strong>Salin Token Bridge Canvas</strong> di atas, lalu tempel token tersebut pada panel <strong>Bridge Server Studio AI</strong> di aplikasi hasil Canvas.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Ready-to-Use Free Tier TTS + EduZone 3D Engine Code Module */}
          {activeTab === 'code' && (
            <div className="glass-panel rounded-2xl shadow-xl p-6 flex flex-col border-t-4 border-t-indigo-500 min-h-[500px]">
              <div className="flex justify-between items-center mb-3">
                <div>
                  <h2 className="text-lg md:text-xl font-bold text-gray-800 flex items-center gap-2">
                    <i className="fa-solid fa-code text-indigo-600"></i> Kode Modul TTS Free Tier &amp; EduZone 3D Engine
                  </h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Default aktif: Gemini Neural TTS Free Tier (/api/tts) + EduZone 3D Animated Engine (Three.js PBR + Visualizer Narator), tanpa API berbayar.
                  </p>
                </div>
                {copiedCode && (
                  <span className="bg-green-100 text-green-700 text-xs px-2.5 py-1 rounded font-bold uppercase tracking-wider animate-pulse">
                    Kode Tersalin!
                  </span>
                )}
              </div>

              <div className="relative flex-grow flex flex-col">
                <textarea
                  ref={codeTextareaRef}
                  readOnly
                  value={getReadyToUseTTSCode(appOrigin)}
                  className="w-full flex-grow min-h-[350px] p-4 pt-12 rounded-xl border border-gray-200 bg-slate-900 text-emerald-400 text-xs font-mono leading-relaxed outline-none resize-none"
                ></textarea>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  aria-label="Salin Kode TTS"
                  className="absolute top-3 right-3 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg shadow-md transition-colors text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <i className="fa-solid fa-check text-white"></i> Berhasil Disalin
                    </>
                  ) : (
                    <>
                      <i className="fa-regular fa-copy text-white"></i> Salin Semua Kode
                    </>
                  )}
                </button>
              </div>

              <div className="mt-4 p-3 bg-indigo-50 border border-indigo-100 rounded-lg text-xs text-indigo-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <i className="fa-solid fa-circle-check text-indigo-600"></i> Cara Memasang ke Proyek MPI Gratis Anda:
                </p>
                <ol className="list-decimal list-inside pl-1 space-y-0.5 text-indigo-800">
                  <li>Pasang endpoint Free Tier <code className="bg-indigo-100 px-1 py-0.5 rounded text-indigo-900 font-bold">/api/tts</code> (<code>gemini-3.8-flash-lite-tts</code> / <code>gemini-3.8-flash-tts</code>) dari bagian bawah kode.</li>
                  <li>Tempelkan komponen HTML/JS ke halaman MPI dan beri kelas <code className="bg-indigo-100 px-1 py-0.5 rounded text-indigo-900 font-bold">tts-sentence</code> pada tiap judul atau paragraf materi.</li>
                  <li><strong>EduZone 3D Animated Engine (Three.js PBR)</strong> merender adegan 3D tematik &amp; visualizer audio secara lokal tanpa tokoh karakter, sementara <strong>Gemini Neural TTS Free Tier</strong> menggerakkan 7 tombol audio pro (0.75x–1.5x) tanpa biaya API gambar.</li>
                </ol>
              </div>
            </div>
          )}

          {/* TAB 3: Live Free-Tier MPI Canvas Studio */}
          {activeTab === 'canvas' && (
            <Suspense
              fallback={
                <div className="glass-panel rounded-2xl shadow-xl p-6 min-h-[500px] flex items-center justify-center text-sm text-gray-500">
                  Memuat MPI Canvas &amp; EduZone 3D Animated Illustration Engine...
                </div>
              }
            >
              <MpiCanvasStudio
                topic={topic}
                audience={audience}
                phase={phase}
                subject={subject}
                mediaType={mediaType}
                objective={objective}
                tone={tone}
                extra={extra}
                authToken={authToken}
                onUnauthorized={() => {
                  setAuthToken(null);
                  setIsAuthenticated(false);
                  void refreshAuthStatus();
                }}
              />
            </Suspense>
          )}

          {/* TAB 4: Interactive Live Neural TTS Demo */}
          {activeTab === 'demo' && (
            <Suspense
              fallback={
                <div className="glass-panel rounded-2xl shadow-xl p-6 min-h-[500px] flex items-center justify-center text-sm text-gray-500">
                  Memuat Pemutar Narasi Audio EduZone...
                </div>
              }
            >
              <LiveTTSDemo
                authToken={authToken}
                onUnauthorized={() => {
                  setAuthToken(null);
                  setIsAuthenticated(false);
                  void refreshAuthStatus();
                }}
              />
            </Suspense>
          )}
        </section>
      </main>

      {/* Modal Panduan Jenjang, Kurikulum & Mapel */}
      {showCurriculumModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 md:p-8 border border-gray-100">
            <div className="flex items-center justify-between border-b pb-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
                  <i className="fa-solid fa-graduation-cap text-lg"></i>
                </div>
                <div>
                  <h3 id="modal-title" className="text-lg md:text-xl font-bold text-gray-900">
                    Cakupan Jenjang, Kurikulum &amp; Mata Pelajaran
                  </h3>
                  <p className="text-xs text-gray-500">EduZone MPI Prompt — Kurikulum Merdeka &amp; Cambridge International Curriculum</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCurriculumModal(false)}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer text-lg"
                aria-label="Tutup Panduan"
              >
                ✕
              </button>
            </div>

            <div className="space-y-5 text-xs md:text-sm text-gray-700 leading-relaxed">
              {/* Jenjang & Kelas */}
              <div className="p-4 rounded-xl bg-indigo-50/80 border border-indigo-100">
                <h4 className="font-bold text-indigo-950 mb-2 flex items-center gap-2 text-sm">
                  <i className="fa-solid fa-school text-indigo-600"></i>
                  1. Jenjang &amp; Kelas Sasaran
                </h4>
                <p className="mb-2">
                  Aplikasi ini dirancang khusus untuk jenjang <strong>Sekolah Dasar (SD Kelas 1–6 / Cambridge Primary Stage 1–6)</strong> serta <strong>SMP (Cambridge Lower Secondary Stage 7–9)</strong>:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
                  <div className="p-2.5 bg-white rounded-lg border border-indigo-100 shadow-2xs">
                    <span className="font-bold text-indigo-700 block text-xs">Fase A (Kelas 1 - 2 SD)</span>
                    <span className="text-[11px] text-gray-600 block mt-1">Literasi awal, audio narasi TTS bersuara ramah, visual konkret &amp; gamifikasi ringan.</span>
                  </div>
                  <div className="p-2.5 bg-white rounded-lg border border-indigo-100 shadow-2xs">
                    <span className="font-bold text-indigo-700 block text-xs">Fase B (Kelas 3 - 4 SD)</span>
                    <span className="text-[11px] text-gray-600 block mt-1">Eksplorasi konsep terstruktur, pemahaman paragraf bersorot, dan simulasi interaktif dasar.</span>
                  </div>
                  <div className="p-2.5 bg-white rounded-lg border border-indigo-100 shadow-2xs">
                    <span className="font-bold text-indigo-700 block text-xs">Fase C &amp; Cambridge Stage</span>
                    <span className="text-[11px] text-gray-600 block mt-1">Penalaran kritis, inkuiri ilmiah (Primary Stage 1–6 &amp; Lower Secondary Stage 7–9).</span>
                  </div>
                </div>
              </div>

              {/* Kurikulum */}
              <div className="p-4 rounded-xl bg-purple-50/80 border border-purple-100">
                <h4 className="font-bold text-purple-950 mb-1.5 flex items-center gap-2 text-sm">
                  <i className="fa-solid fa-book-open text-purple-600"></i>
                  2. Kurikulum: Kurikulum Merdeka &amp; Cambridge International
                </h4>
                <p className="mb-2">
                  Mendukung dua kerangka kurikulum utama yang dapat dipilih langsung melalui dropdown:
                </p>
                <ul className="list-disc list-inside space-y-1 text-xs text-gray-700">
                  <li><strong>Kurikulum Merdeka (Indonesia):</strong> Pembelajaran terdiferensiasi (visual, auditori TTS, kinestetik), CP &amp; ATP, serta Profil Pelajar Pancasila.</li>
                  <li><strong>Cambridge International Curriculum:</strong> Selaras Cambridge Learning Objectives, pendekatan berbasis inkuiri (<em>active learning</em>), istilah kunci bilingual, dan asesmen standar internasional.</li>
                </ul>
              </div>

              {/* Mata Pelajaran */}
              <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-100">
                <h4 className="font-bold text-emerald-950 mb-1.5 flex items-center gap-2 text-sm">
                  <i className="fa-solid fa-shapes text-emerald-600"></i>
                  3. Mata Pelajaran yang Didukung
                </h4>
                <p className="text-xs font-semibold text-emerald-800 mt-1 mb-1.5">Kurikulum Merdeka (Indonesia):</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2 bg-white rounded border border-emerald-100 font-medium text-emerald-900">
                    🌿 <strong>IPAS</strong> (Sains &amp; Sosial)
                  </div>
                  <div className="p-2 bg-white rounded border border-emerald-100 font-medium text-emerald-900">
                    📖 <strong>Bahasa Indonesia</strong>
                  </div>
                  <div className="p-2 bg-white rounded border border-emerald-100 font-medium text-emerald-900">
                    🔢 <strong>Matematika</strong>
                  </div>
                  <div className="p-2 bg-white rounded border border-emerald-100 font-medium text-emerald-900">
                    🇮🇩 <strong>Pendidikan Pancasila</strong>
                  </div>
                  <div className="p-2 bg-white rounded border border-emerald-100 font-medium text-emerald-900">
                    🗣️ <strong>Bahasa Inggris</strong>
                  </div>
                  <div className="p-2 bg-white rounded border border-emerald-100 font-medium text-emerald-900">
                    🎨 <strong>Muatan Lokal / Lainnya</strong>
                  </div>
                </div>
                <p className="text-xs font-semibold text-indigo-800 mt-3 mb-1.5">Cambridge International Curriculum:</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 bg-white rounded border border-indigo-200 font-medium text-indigo-950">
                    📐 <strong>Math</strong> (Cambridge)
                  </div>
                  <div className="p-2 bg-white rounded border border-indigo-200 font-medium text-indigo-950">
                    📚 <strong>English</strong> (Cambridge)
                  </div>
                  <div className="p-2 bg-white rounded border border-indigo-200 font-medium text-indigo-950">
                    🔬 <strong>Science</strong> (Cambridge)
                  </div>
                  <div className="p-2 bg-white rounded border border-indigo-200 font-medium text-indigo-950">
                    💻 <strong>ICT</strong> (Cambridge)
                  </div>
                </div>
              </div>

              {/* 3 Pilar Utama MPI */}
              <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-100 text-xs">
                <h4 className="font-bold text-amber-950 mb-1.5 flex items-center gap-2 text-sm">
                  <i className="fa-solid fa-star text-amber-600"></i>
                  4. 3 Pilar Utama MPI EduZone (Wajib Terpenuhi)
                </h4>
                <ol className="list-decimal list-inside space-y-1 text-gray-800">
                  <li><strong>Penjelasan Materi:</strong> Disajikan dengan bahasa ramah anak, apersepsi pemantik, dan analogi konkret.</li>
                  <li><strong>Simulasi Interaktif:</strong> Aktivitas eksplorasi langsung (slider, drag-and-drop, eksperimen virtual).</li>
                  <li><strong>Latihan Soal Terkorelasi:</strong> Asesmen formatif C1-C4 yang selaras 100% materi dilengkapi pembahasan.</li>
                </ol>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowCurriculumModal(false)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-xs md:text-sm cursor-pointer shadow-md"
              >
                Tutup Panduan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer with Creator and EduZone info */}
      <footer className="mt-12 text-center text-gray-500 text-xs md:text-sm pb-8 flex flex-col items-center gap-1">
        <p className="font-semibold text-gray-700">
          EduZone MPI Prompt | Media Pembelajaran Interaktif Edukasi
        </p>
        <p>
          Created by: <strong>ANDRIAN, S.S.Gr.</strong> — Dirancang khusus untuk guru, instruktur, dan pengembang MPI Kurikulum Merdeka &amp; Cambridge International.
        </p>
      </footer>
    </div>
  );
}
