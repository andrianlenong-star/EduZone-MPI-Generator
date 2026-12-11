export type MediaType = 'app_game' | 'presentation' | 'module' | 'video_script' | 'quiz' | 'tts_feature';

export type ToneKey = 'fun' | 'formal' | 'storytelling' | 'simple';

export type EducationalPhase =
  | 'fase_a'
  | 'fase_b'
  | 'fase_c'
  | 'umum'
  | 'cambridge_primary'
  | 'cambridge_lower_secondary';

export type SubjectType =
  | 'ipas'
  | 'bahasa_indonesia'
  | 'matematika'
  | 'pancasila'
  | 'bahasa_inggris'
  | 'lainnya'
  | 'cambridge_math'
  | 'cambridge_english'
  | 'cambridge_science'
  | 'cambridge_ict';

export interface PromptInput {
  topic: string;
  audience: string;
  phase?: EducationalPhase;
  subject?: SubjectType;
  mediaType: MediaType;
  objective?: string;
  tone: ToneKey;
  extra?: string;
}

export const phaseLabels: Record<EducationalPhase, string> = {
  fase_a: 'Fase A (Kelas 1 - 2 SD)',
  fase_b: 'Fase B (Kelas 3 - 4 SD)',
  fase_c: 'Fase C (Kelas 5 - 6 SD)',
  umum: 'Umum / Terbuka (SD Kelas 1 - 6)',
  cambridge_primary: 'Cambridge Primary (Stage 1 - 6 / Kelas 1 - 6)',
  cambridge_lower_secondary: 'Cambridge Lower Secondary (Stage 7 - 9 / SMP)',
};

export const subjectLabels: Record<SubjectType, string> = {
  ipas: 'IPAS (Ilmu Pengetahuan Alam & Sosial)',
  bahasa_indonesia: 'Bahasa Indonesia',
  matematika: 'Matematika',
  pancasila: 'Pendidikan Pancasila',
  bahasa_inggris: 'Bahasa Inggris',
  lainnya: 'Mata Pelajaran Lain / Muatan Lokal',
  cambridge_math: 'Mathematics (Math) — Cambridge International Curriculum',
  cambridge_english: 'English — Cambridge International Curriculum',
  cambridge_science: 'Science — Cambridge International Curriculum',
  cambridge_ict: 'ICT (Information & Communication Technology) — Cambridge International Curriculum',
};

export function isCambridgeSelection(subject?: SubjectType, phase?: EducationalPhase): boolean {
  return Boolean(
    (subject && subject.startsWith('cambridge_')) ||
    (phase && phase.startsWith('cambridge_'))
  );
}

export const toneDescriptions: Record<ToneKey, string> = {
  fun: 'menyenangkan, interaktif, memancing rasa ingin tahu, dan menggunakan bahasa yang akrab/ramah',
  formal: 'formal, akademis, menggunakan tata bahasa baku, dan terstruktur dengan rapi',
  storytelling: 'berbasis penceritaan (storytelling) dengan studi kasus atau karakter fiktif untuk memudahkan pemahaman',
  simple: 'sangat sederhana, dijelaskan langkah demi langkah (step-by-step), menggunakan kalimat pendek dan mudah dicerna',
};

export const mediaInstructions: Record<MediaType, string> = {
  tts_feature: `
[INSTRUKSI FORMAT OUTPUT: FITUR TEXT-TO-SPEECH (TTS) GEMINI NEURAL FREE TIER & AI VECTOR ENGINE UNTUK MPI]
- Bertindaklah sebagai Senior EdTech Web Developer dan Spesialis Audio/Voiceover & Ilustrasi Vektor Edukasi (100% Tanpa API Berbayar).
- Buatkan fitur **Text-to-Speech (TTS) Studio AI Gemini Neural Free Tier** sebagai **MESIN SUARA DEFAULT** di MPI (bukan suara Google/browser Web Speech sebagai default!) dan **AI Vector Illustration Engine (SVG + CSS + HTML Canvas)** sebagai **MESIN ILUSTRASI MATERI DEFAULT TANPA BIAYA**.
- Arsitektur 100% Free Tier WAJIB (Tanpa Billing / Tanpa API Gambar Berbayar):
  - **Default TTS (Free Tier)**: Gunakan endpoint backend \`POST /api/tts\` yang memanggil Gemini Neural TTS Free Tier (\`gemini-3.8-flash-lite-tts\` atau alternatif \`gemini-3.8-flash-tts\` via \`@google/genai\` \`apiVersion: 'v1beta'\` dengan \`speechMetadata.style\` & \`prebuiltVoiceConfig\`) untuk menghasilkan audio WAV jernih 24kHz, lalu putar di browser via \`HTMLAudioElement\`.
  - **DILARANG menjadikan suara browser (\`window.speechSynthesis\` / suara Google bawaan Chrome) sebagai suara default!** Browser TTS hanya boleh dipakai sebagai **cadangan darurat (fallback)** jika kuota Free Tier habis atau backend offline.
  - **Default Ilustrasi Materi (100% Gratis Tanpa API Gambar Berbayar)**: DILARANG memakai API gambar berbayar atau model image berbayar. Gunakan Gemini Free Tier (\`gemini-4-hydrogen\`) di endpoint \`POST /api/illustration\` untuk menganalisis materi menjadi spesifikasi JSON terstruktur (tema, komposisi, karakter SD konsisten, elemen edukatif, warna cerah, anotasi), lalu **renderer SVG + CSS + HTML Canvas lokal** menggambar ilustrasi berwarna ramah siswa SD kelas 1-6 secara instan di browser!
  - **Keamanan Biaya & Kunci API**: Akses \`process.env.GEMINI_API_KEY\` dan SDK \`@google/genai\` WAJIB di server backend. Terapkan whitelist model Free Tier, caching lokal + server, serta penghentian aman + tombol Coba Lagi jika kuota Free Tier habis (tanpa auto-upgrade ke Paid Tier).
- Fitur WAJIB memenuhi 5 spesifikasi teknis berikut:
  1) KARAKTER PENUTUR STUDIO AI & PROSODI NATURAL:
     - Sediakan pilihan karakter suara Gemini Neural (Voice Persona: Nadia/\`Kore\`, Rani/\`Zephyr\`, Bima/\`Puck\`, Arif/\`Charon\`, Dimas/\`Fenrir\`) dan gaya narasi (Penutur Profesional, Pendongeng Hangat, Guru Ceria, Dokumenter).
     - Atur \`speechMetadata.style\` agar intonasi memiliki penekanan emosi alami, jeda napas halus di tanda baca, serta pelafalan Bahasa Indonesia (id-ID) maupun istilah Inggris yang fasih (tidak datar/robotik).
  2) BAR KONTROL AUDIO & KECEPATAN TANPA UBAH NADA:
     - Tombol Play (Putar), Pause (Jeda), Stop (Berhenti), dan indikator status (Menghubungi Gemini Free Tier, Menggunakan Cache, Sedang Membacakan, Dijeda, Pemberitahuan Kuota Habis + Tombol Coba Lagi).
     - Kontrol kecepatan bicara \`0.8x\`, \`1.0x\`, dan \`1.2x\` menggunakan \`audio.playbackRate\` dengan \`audio.preservesPitch = true\` agar pitch suara tetap natural.
  3) SOROTAN TEKS REAL-TIME, CACHE & KLIK LOMPAT KALIMAT:
     - Gabungkan kalimat materi menjadi satu permintaan sintetis audio utuh (Single-Request Full-Passage Synthesis) + cache (\`Map\` / IndexedDB) sehingga hemat kuota API Free Tier.
     - Berikan highlight warna kuning lembut (\`bg-amber-100\` / \`border-amber-400\` / class \`tts-highlight\`) yang berpindah sinkron mengikuti event \`audio.ontimeupdate\` serta mendukung klik langsung pada kalimat untuk melompat (\`audio.currentTime\`).
  4) AI VECTOR ILLUSTRATION ENGINE (SVG + CSS + HTML CANVAS) & PEMBERSIHAN TAG HTML:
     - Setiap konsep materi utama tampilkan kartu ilustrasi vektor SVG/Canvas berwarna ramah siswa SD kelas 1-6 dengan karakter konsisten (misal Kiki & Raka), komposisi bervariasi (diagram siklus, perbandingan pecahan, eksperimen lab, adegan ekosistem/tata surya), dan dukungan konsep abstrak.
     - Pembacaan TTS sistematis dari Judul Materi ke tiap paragraf (\`.tts-sentence\`) dengan pembersihan tag HTML (\`<b>\`, \`<i>\`, \`<button>\`) sebelum dikirim ke \`/api/tts\`.
  5) CLEANUP & CADANGAN DARURAT BROWSER (FALLBACK SAJA):
     - Set state default engine di UI ke \`studio_ai\` (\`Studio AI Gemini Neural Free Tier\`). Sediakan \`window.speechSynthesis\` (beserta \`splitBilingualSegments\`, penahan referensi \`activeUtterance\`, dan jeda \`cancel()\`) hanya sebagai cadangan darurat jika pengguna memilihnya saat kuota Free Tier habis.
     - Hentikan pemutaran (\`audio.pause()\` & \`speechSynthesis.cancel()\`), batalkan \`AbortController\`, dan bersihkan sorotan saat berganti submateri/tab atau menutup halaman (\`beforeunload\`).
- Berikan output dalam format:
  A) Kode Backend Server (Express + \`@google/genai\` Free Tier untuk \`POST /api/tts\` dengan \`gemini-3.8-flash-lite-tts\` / \`gemini-3.8-flash-tts\` dan \`POST /api/illustration\` dengan \`gemini-4-hydrogen\` JSON spec) beserta Komponen Frontend SVG/Canvas & TTS lengkap.
  B) Panduan 3 langkah cara menjalankan proyek MPI secara gratis tanpa billing/kartu kredit.
`,
  app_game: `
[INSTRUKSI FORMAT OUTPUT: APLIKASI WEB CANVAS (100% FREE TIER)]
- Bertindaklah sebagai Full-Stack Developer Media Pembelajaran Interaktif yang memprioritaskan efisiensi kuota dan nol biaya API.
- Hasilkan aplikasi web MPI lengkap (Frontend UI modern responsif dengan Tailwind CSS + SVG/HTML Canvas + Backend Express menggunakan \`@google/genai\` Free Tier) agar seluruh fitur AI berjalan nyata tanpa mengekspos API key ke browser.
- Pastikan UI/UX tampak modern, berwarna ramah anak SD kelas 1-6, menarik untuk audiens target, dan responsif (berfungsi baik di HP maupun Laptop).
- Berikan elemen interaktif atau gamifikasi ringan (misalnya: sistem skor, drag & drop, slider simulasi, tombol klik interaktif, atau animasi SVG/CSS) agar belajar tidak membosankan.
- **Narasi Suara Default (WAJIB Gemini Neural TTS Free Tier)**: Gunakan **Studio AI Gemini Neural TTS (\`gemini-3.8-flash-lite-tts\` atau \`gemini-3.8-flash-tts\`)** melalui backend \`POST /api/tts\` (\`apiVersion: 'v1beta'\`, \`speechMetadata.style\`, \`prebuiltVoiceConfig\`, \`audio.preservesPitch = true\`) sebagai **TTS DEFAULT** — JANGAN menjadikan suara Google/browser Web Speech sebagai suara utama! Simpan cache audio agar hemat kuota, tampilkan pemberitahuan + tombol Coba Lagi jika kuota Free Tier habis, dan sediakan \`window.speechSynthesis\` hanya sebagai cadangan opsional.
- **Ilustrasi Materi Default (WAJIB AI Vector Illustration Engine - 0 Biaya)**: DILARANG menggunakan API gambar berbayar. Gunakan Gemini Free Tier (\`gemini-4-hydrogen\`) di \`POST /api/illustration\` untuk menghasilkan spesifikasi JSON adegan edukasi, lalu render secara lokal menggunakan **SVG + CSS + HTML Canvas** dengan karakter konsisten, visual berwarna ramah siswa SD, dan komposisi bervariasi.
- Pastikan tidak ada panggilan ke model berbayar atau fallback berbayar dalam kondisi apa pun.
`,
  presentation: `
[INSTRUKSI FORMAT OUTPUT: OUTLINE PRESENTASI (CANVA/SLIDES + VEKTOR SVG GRATIS)]
- Buatkan struktur materi yang dipecah per-slide (misalnya: Slide 1, Slide 2, dst).
- Untuk setiap slide, wajib cantumkan: 
  1) Judul Slide yang menarik.
  2) Poin-poin utama (Bullet points) teks yang ringkas dan padat.
  3) Spesifikasi Ilustrasi Vektor SVG Lokal (Gratis): Deskripsi tata letak visual, karakter konsisten (Kiki & Raka), palet warna cerah, dan komponen SVG/Canvas yang sesuai konteks pembelajaran SD tanpa perlu API gambar berbayar.
- Tambahkan catatan kaki untuk pembicara (Speaker Notes / naskah narasi **Gemini Neural TTS Free Tier** \`gemini-3.8-flash-lite-tts\`) di bawah setiap slide.
`,
  module: `
[INSTRUKSI FORMAT OUTPUT: MODUL/DOKUMEN (100% FREE TIER)]
- Format hasil akhirnya sebagai dokumen berstruktur rapi menggunakan Markdown.
- Gunakan Heading (H1, H2, H3), *bold*, dan *italic* dengan tepat untuk memudahkan pembacaan (skimming).
- Sertakan bagian-bagian berikut: 
  1) Pendahuluan & Apersepsi (Mengaitkan dengan pengetahuan awal).
  2) Uraian Materi Inti (dibagi menjadi sub-bab, sertakan spesifikasi ilustrasi **AI Vector Illustration Engine SVG/Canvas** untuk tiap konsep visual utama beserta naskah audio **Gemini Neural TTS Free Tier** \`gemini-3.8-flash-lite-tts\`).
  3) Contoh Kasus / Aplikasi di dunia nyata.
  4) Rangkuman / Kesimpulan.
  5) 3-5 Pertanyaan Pemantik untuk diskusi.
`,
  video_script: `
[INSTRUKSI FORMAT OUTPUT: NASKAH VIDEO PEMBELAJARAN (100% FREE TIER)]
- Buatkan naskah video pembelajaran dengan format dua kolom atau terstruktur: [VISUAL / ILUSTRASI VEKTOR SVG-CANVAS] dan [AUDIO / VOICEOVER GEMINI NEURAL FREE TIER].
- Tentukan durasi estimasi video (misalnya: 3-5 menit).
- Bagian [VISUAL / ILUSTRASI VEKTOR SVG-CANVAS] harus menjelaskan adegan animasi SVG/CSS/Canvas lokal yang berwarna dan cocok untuk siswa SD (tanpa API gambar berbayar).
- Bagian [AUDIO / VOICEOVER GEMINI NEURAL FREE TIER] adalah teks yang akan dibacakan oleh narator **Gemini Neural TTS Free Tier (\`gemini-3.8-flash-lite-tts\` / \`gemini-3.8-flash-tts\`)**.
- Pastikan pembukaan (hook) di 10 detik pertama sangat menarik perhatian audiens.
`,
  quiz: `
[INSTRUKSI FORMAT OUTPUT: KUIS INTERAKTIF (100% FREE TIER)]
- Buatkan set asesmen formatif yang terdiri dari minimal 5 pertanyaan.
- Format soal harus bervariasi (Pilihan Ganda, Benar/Salah, dan Isian Singkat).
- YANG PALING PENTING: Untuk setiap soal dan pilihan jawaban, berikan umpan balik (feedback) yang konstruktif. 
  - Jika jawaban benar: Mengapa itu benar?
  - Jika jawaban salah: Jelaskan konsep yang benar tanpa langsung menghakimi.
- Jika berbentuk aplikasi web interaktif, gunakan **Gemini Neural TTS Free Tier (\`gemini-3.8-flash-lite-tts\`)** via \`/api/tts\` sebagai default pembaca soal/feedback dan **AI Vector Illustration Engine (SVG + HTML Canvas)** via \`/api/illustration\` (\`gemini-4-hydrogen\`) sebagai ilustrasi visual soal bergambar tanpa biaya API gambar.
`,
};

export const EXAMPLE_DATA: PromptInput = {
  topic: 'Konsep Dasar Tata Surya (Planet-planet dan Karakteristiknya)',
  audience: 'Siswa SD Kelas 6 / SMP Kelas 7',
  mediaType: 'app_game',
  objective: 'Siswa dapat mengurutkan planet dari yang terdekat dengan matahari dan menyebutkan 1 ciri khas masing-masing planet.',
  tone: 'fun',
  extra: 'Gunakan 100% Free Tier tanpa billing: TTS Gemini Neural (gemini-3.8-flash-lite-tts) sebagai narator default dan AI Vector Illustration Engine (SVG + HTML Canvas + gemini-4-hydrogen) untuk ilustrasi tata surya berwarna.',
};

export const EXAMPLE_TTS_DATA: PromptInput = {
  topic: 'Fitur TTS Gemini Neural Free Tier & AI Vector Illustration Engine untuk MPI',
  audience: 'Siswa Sekolah Dasar (SD Kelas 1-6) & Guru',
  mediaType: 'tts_feature',
  objective: 'Menjadikan Gemini Neural TTS Free Tier (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts) sebagai default narator berintonasi alami dan AI Vector Illustration Engine (SVG + CSS + HTML Canvas) sebagai ilustrasi materi tanpa API berbayar.',
  tone: 'fun',
  extra: 'Wajib 100% gratis tanpa kartu kredit: blokir semua model berbayar, terapkan caching audio & ilustrasi, dan tampilkan tombol Coba Lagi jika kuota Free Tier habis.',
};

export function validatePromptInput(topic: string, audience: string): { isValid: boolean; errorMessage?: string } {
  const trimmedTopic = topic.trim();
  const trimmedAudience = audience.trim();
  if (!trimmedTopic || !trimmedAudience) {
    return {
      isValid: false,
      errorMessage: "Mohon isi 'Topik Materi' dan 'Target Audiens' terlebih dahulu untuk menghasilkan prompt yang akurat.",
    };
  }
  return { isValid: true };
}

export function generatePromptText(input: PromptInput): string {
  const topic = input.topic.trim();
  const audience = input.audience.trim();
  const objective = input.objective?.trim() || '';
  const toneKey = input.tone;
  const extra = input.extra?.trim() || '';
  const mediaType = input.mediaType;
  const isCambridge = isCambridgeSelection(input.subject, input.phase);
  const phaseText = input.phase
    ? phaseLabels[input.phase]
    : isCambridge
      ? phaseLabels.cambridge_primary
      : 'Kurikulum Merdeka SD (Fase A/B/C)';
  const subjectText = input.subject ? subjectLabels[input.subject] : 'IPAS / Terpadu';

  const curriculumBanner = isCambridge
    ? 'Kurikulum Internasional Cambridge (Cambridge International Curriculum)'
    : 'Kurikulum Merdeka di Indonesia';

  const curriculumPhaseLine = isCambridge
    ? `Cambridge International Curriculum - ${phaseText}`
    : `Kurikulum Merdeka - ${phaseText}`;

  let finalPrompt = `Anda adalah seorang Ahli Desain Instruksional (Instructional Designer) dan Pengembang Multimedia Pembelajaran Interaktif (MPI) tingkat lanjut berbasis ${curriculumBanner}.\n\n`;
  finalPrompt += `Tugas Anda adalah merancang dan menghasilkan media pembelajaran interaktif berkualitas tinggi dengan spesifikasi berikut:\n`;
  finalPrompt += `🔹 Topik Materi: ${topic}\n`;
  finalPrompt += `🔹 Target Audiens: ${audience}\n`;
  finalPrompt += `🔹 Kurikulum & ${isCambridge ? 'Stage' : 'Fase'}: ${curriculumPhaseLine}\n`;
  finalPrompt += `🔹 Mata Pelajaran: ${subjectText}\n`;

  if (objective) {
    finalPrompt += `🔹 Tujuan Pembelajaran${isCambridge ? ' (Learning Objectives)' : ''}: ${objective}\n`;
  }

  const toneText = toneDescriptions[toneKey] || toneDescriptions.fun;
  finalPrompt += `🔹 Gaya Bahasa: Gunakan gaya penyampaian yang ${toneText}.\n\n`;

  finalPrompt += `📌 3 PILAR UTAMA MEDIA PEMBELAJARAN INTERAKTIF (WAJIB TERPENUHI):\n`;
  if (isCambridge) {
    finalPrompt += `1. EKSPLORASI KONSEP (CAMBRIDGE INQUIRY): Sajikan materi selaras Cambridge Learning Objectives dengan struktur Apersepsi (pertanyaan pemantik berbasis inkuiri), Konsep Inti (sertakan istilah kunci bahasa Inggris yang tepat), dan Rangkuman Poin Penting.\n`;
    finalPrompt += `2. SIMULASI INTERAKTIF: Sertakan mekanisme aktivitas langsung (slider, tombol aksi, drag-and-drop, atau eksperimen virtual) dengan reaksi visual dan feedback edukatif untuk mendorong active learning.\n`;
    finalPrompt += `3. ASESMEN FORMATIF TERKORELASI: Sajikan soal latihan C1-C4 berstandar Cambridge Assessment yang 100% selaras dengan materi dan simulasi di atas, dilengkapi opsi pengecoh masuk akal serta pembahasan edukatif.\n\n`;
  } else {
    finalPrompt += `1. EKSPLORASI KONSEP: Sajikan bahasa ramah anak dengan struktur Apersepsi (pertanyaan pemantik kehidupan nyata), Konsep Inti, dan Rangkuman Poin Penting.\n`;
    finalPrompt += `2. SIMULASI INTERAKTIF: Sertakan mekanisme aktivitas langsung (slider, tombol aksi, drag-and-drop, atau eksperimen virtual) dengan reaksi visual dan feedback edukatif.\n`;
    finalPrompt += `3. ASESMEN FORMATIF TERKORELASI: Sajikan soal latihan C1-C4 yang 100% selaras dengan materi dan simulasi di atas, dilengkapi opsi pengecoh masuk akal serta pembahasan edukatif.\n\n`;
  }

  finalPrompt += `🎙️🎨 STANDAR 100% GRATIS TANPA API BERBAYAR DI MPI (WAJIB DITERAPKAN):\n`;
  finalPrompt += `- DEFAULT TTS (FREE TIER): Wajib gunakan **Gemini Neural TTS Free Tier (\`gemini-3.8-flash-lite-tts\` atau \`gemini-3.8-flash-tts\`)** melalui backend \`POST /api/tts\` sebagai mesin suara utama/default (JANGAN pakai suara browser Web Speech sebagai default; sediakan hanya sebagai cadangan jika kuota habis). Simpan hasil audio di cache agar tidak berulang.\n`;
  finalPrompt += `- DEFAULT ILUSTRASI MATERI (0 BIAYA): Gunakan **AI Vector Illustration Engine (SVG + CSS + HTML Canvas)** yang ditenagai JSON terstruktur dari **Gemini Free Tier (\`gemini-4-hydrogen\`)** via \`POST /api/illustration\` — DILARANG memanggil API gambar berbayar atau mengaktifkan Cloud Billing / Paid Tier.\n\n`;

  if (extra) {
    finalPrompt += `🔹 Catatan/Instruksi Tambahan dari saya: ${extra}\n\n`;
  }

  const mediaText = mediaInstructions[mediaType] || mediaInstructions.app_game;
  finalPrompt += mediaText;

  return finalPrompt;
}

/**
 * Returns complete, production-ready source code for the 100% Free-Tier
 * Gemini Neural TTS + AI Vector Illustration Engine (SVG + HTML Canvas) module.
 */
export function getReadyToUseTTSCode(): string {
  return `<!-- ========================================================
     MODUL NEURAL AI TTS & AI VECTOR ILLUSTRATION ENGINE EDUZONE MPI
     Created by: ANDRIAN, S.S.Gr.
     100% TANPA API BERBAYAR (FREE TIER ONLY):
     - TTS Default : gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts (/api/tts)
     - Ilustrasi   : AI Vector Engine SVG + Canvas + gemini-4-hydrogen (/api/illustration)
     ======================================================== -->

<div id="eduzone-tts-module" class="w-full max-w-3xl mx-auto my-6 p-5 bg-white rounded-2xl shadow-lg border border-indigo-100">
  <!-- Bar Kontrol Audio -->
  <div class="flex flex-wrap items-center justify-between gap-4 pb-4 mb-4 border-b border-gray-100">
    <div class="flex items-center gap-3">
      <div class="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-200">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"/>
        </svg>
      </div>
      <div>
        <h4 class="font-bold text-gray-800 text-sm">Narator Studio AI Gemini Neural (Free Tier)</h4>
        <p id="tts-status" class="text-xs text-gray-500 font-medium">Default aktif: Studio AI Gemini Neural TTS (gemini-3.8-flash-lite-tts)</p>
      </div>
    </div>

    <!-- Tombol Audio, Karakter Penutur, Model Free Tier & Kecepatan -->
    <div class="flex flex-wrap items-center gap-2">
      <button id="tts-btn-play" onclick="eduzoneNeuralTTS.play()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg flex items-center gap-1.5 transition-all shadow-sm cursor-pointer">
        <svg class="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M4 4l12 6-12 6z"/></svg> Putar
      </button>
      <button id="tts-btn-pause" onclick="eduzoneNeuralTTS.pause()" class="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold rounded-lg flex items-center gap-1.5 transition-all hidden cursor-pointer">
        <svg class="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M5 4h3v12H5zm7 0h3v12h-3z"/></svg> Jeda
      </button>
      <button id="tts-btn-stop" onclick="eduzoneNeuralTTS.stop()" class="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer">
        <svg class="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M4 4h12v12H4z"/></svg> Berhenti
      </button>

      <!-- Pilih Mode Mesin Suara (Default: Studio AI Gemini Neural Free Tier) -->
      <select id="tts-engine-select" onchange="eduzoneNeuralTTS.setEngine(this.value)" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-800 outline-none cursor-pointer">
        <option value="studio_ai" selected>Studio AI Gemini Neural (Default Free Tier)</option>
        <option value="free_browser">Cadangan Browser (Web Speech)</option>
      </select>

      <!-- Pilih Model Free Tier Resmi -->
      <select id="tts-model-select" onchange="eduzoneNeuralTTS.setModel(this.value)" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 bg-gray-50 text-gray-700 outline-none cursor-pointer">
        <option value="gemini-3.8-flash-lite-tts" selected>gemini-3.8-flash-lite-tts (Utama)</option>
        <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts (Alternatif)</option>
      </select>

      <!-- Pilih Penutur Studio AI Gemini Neural -->
      <select id="tts-voice-select" onchange="eduzoneNeuralTTS.setVoice(this.value)" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 bg-gray-50 text-gray-700 outline-none cursor-pointer">
        <option value="Kore" selected>Nadia (Studio Pro)</option>
        <option value="Zephyr">Rani (Ekspresif)</option>
        <option value="Puck">Bima (Energik)</option>
        <option value="Charon">Arif (Dokumenter)</option>
        <option value="Fenrir">Dimas (Tutor Jelas)</option>
      </select>

      <!-- Selector Kecepatan (Pitch Tetap Alami) -->
      <select id="tts-rate-select" onchange="eduzoneNeuralTTS.setRate(this.value)" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 bg-gray-50 text-gray-700 outline-none cursor-pointer">
        <option value="0.8">0.8x (Lambat)</option>
        <option value="1.0" selected>1.0x (Normal)</option>
        <option value="1.2">1.2x (Cepat)</option>
      </select>
    </div>
  </div>

  <!-- Kartu AI Vector Illustration Engine (100% SVG + HTML Canvas Tanpa API Berbayar) -->
  <div class="mb-4 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col gap-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-xs font-bold text-emerald-950">AI Vector Illustration Engine (SVG + Canvas Lokal • Free Tier gemini-4-hydrogen)</span>
      <button type="button" onclick="eduzoneVectorEngine.generate('Ekosistem hutan tropis dengan cahaya matahari, pohon produsen, dan kelinci herbivora untuk siswa SD')" class="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer">
        Buat Ilustrasi Vektor
      </button>
    </div>
    <svg id="eduzone-vector-svg" viewBox="0 0 800 360" class="hidden w-full rounded-lg border border-emerald-200 bg-sky-50"></svg>
    <p id="eduzone-vector-status" class="text-[11px] text-emerald-800">Siap merender ilustrasi vektor berwarna secara lokal dari spesifikasi JSON Free Tier (/api/illustration).</p>
  </div>

  <!-- Area Konten Pembelajaran yang Disorot Otomatis (Klik Kalimat untuk Lompat) -->
  <article id="tts-content-area" class="prose max-w-none text-gray-700 leading-relaxed">
    <h2 class="text-xl font-extrabold text-indigo-900 mb-2 tts-sentence cursor-pointer">
      Mengenal Ekosistem dan Rantai Makanan
    </h2>
    <p class="mb-3 tts-sentence cursor-pointer">
      Ekosistem (ecosystem) adalah hubungan timbal balik antara makhluk hidup dan lingkungan sekitarnya.
    </p>
    <p class="mb-3 tts-sentence cursor-pointer">
      Di dalam ekosistem terdapat produsen seperti tumbuhan hijau yang menghasilkan makanan sendiri melalui fotosintesis.
    </p>
    <p class="tts-sentence cursor-pointer">
      Konsumen memakan tumbuhan, sedangkan carnivore memangsa hewan herbivora untuk menjaga keseimbangan alam.
    </p>
  </article>
</div>

<style>
  .tts-highlight {
    background-color: #fef08a !important;
    color: #1e1b4b !important;
    border-radius: 6px;
    padding: 4px 8px;
    box-shadow: 0 0 0 2px #fde047;
    transition: all 0.2s ease-in-out;
  }
</style>

<script>
  // Controller Default TTS EduZone: Studio AI Gemini Neural Free Tier (/api/tts) + Cadangan Browser (Bilingual ID/EN)
  const eduzoneNeuralTTS = (function () {
    let engine = 'studio_ai';
    let model = 'gemini-3.8-flash-lite-tts';
    let currentIndex = 0;
    let sentences = [];
    let ranges = [];
    let rate = 1.0;
    let voiceName = 'Kore';
    let isPaused = false;
    let isPlaying = false;
    let currentAudio = null;
    let abortController = null;
    let activeUtterance = null;
    let pendingTimer = null;
    const audioCache = new Map();
    const EN_HINTS = new Set(['ecosystem', 'science', 'learning', 'active', 'carnivore', 'herbivore', 'producer', 'consumer', 'water', 'cycle', 'energy', 'food', 'chain', 'english', 'hello', 'the', 'and', 'of', 'in', 'is']);

    function normalizeLang(lang) {
      const cleaned = (lang || '').replace(/_/g, '-').trim();
      const parts = cleaned.split('-');
      const head = (parts[0] || '').toLowerCase();
      if (head === 'ind' || head === 'in') return parts[1] ? 'id-' + parts[1].toUpperCase() : 'id-ID';
      if (head === 'eng') return parts[1] ? 'en-' + parts[1].toUpperCase() : 'en-US';
      return parts[1] ? head + '-' + parts[1].toUpperCase() : head;
    }

    function pickBestBrowserVoice(langCode) {
      if (!('speechSynthesis' in window)) return null;
      const targetPrefix = normalizeLang(langCode).split('-')[0];
      const voices = window.speechSynthesis.getVoices() || [];
      const matching = voices.filter((v) => v.lang && normalizeLang(v.lang).startsWith(targetPrefix));
      const rank = (v) => {
        const n = (v.name || '').toLowerCase();
        return (n.includes('natural') ? 120 : 0) + (n.includes('online') ? 105 : 0) + (n.includes('google') ? 95 : 0) + (v.localService === false ? 25 : 0);
      };
      matching.sort((a, b) => rank(b) - rank(a));
      return matching[0] || null;
    }

    function isLikelyEnglishToken(token) {
      const clean = token.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
      if (!clean) return false;
      if (EN_HINTS.has(clean)) return true;
      return /(tion|sion|ment|ness|ship|able|ible|ght|ough|qu|sh|ch|wh|ph|ee|oo)$/.test(clean);
    }

    function splitBilingualSegments(text) {
      const tokens = text.split(/(\\s+)/).filter(Boolean);
      const segments = [];
      for (const tok of tokens) {
        if (/^\\s+$/.test(tok)) {
          if (segments.length) segments[segments.length - 1].text += tok;
          continue;
        }
        const lang = isLikelyEnglishToken(tok) ? 'en-US' : 'id-ID';
        if (!segments.length || segments[segments.length - 1].lang === lang) {
          if (!segments.length) segments.push({ text: tok, lang });
          else segments[segments.length - 1].text += tok;
        } else {
          segments.push({ text: tok, lang });
        }
      }
      return segments.length ? segments : [{ text, lang: 'id-ID' }];
    }

    function initSentences() {
      const container = document.getElementById('tts-content-area');
      if (!container) return;
      sentences = Array.from(container.querySelectorAll('.tts-sentence'));
      sentences.forEach((el, idx) => {
        if (!el.dataset.ttsBound) {
          el.dataset.ttsBound = '1';
          el.addEventListener('click', () => playFrom(idx));
        }
      });
      const weights = sentences.map((el) => Math.max(1, el.innerText.trim().length) + 8);
      const total = weights.reduce((a, b) => a + b, 0) || 1;
      let cursor = 0;
      ranges = weights.map((w, i) => {
        const startRatio = cursor / total;
        cursor += w;
        return { startRatio, endRatio: i === weights.length - 1 ? 1 : cursor / total };
      });
    }

    function clearHighlights() {
      sentences.forEach((el) => el.classList.remove('tts-highlight'));
    }

    function highlightAt(index) {
      clearHighlights();
      if (index >= 0 && sentences[index]) {
        sentences[index].classList.add('tts-highlight');
        sentences[index].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    function updateStatus(text) {
      const el = document.getElementById('tts-status');
      if (el) el.textContent = text;
    }

    function setButtonsState(state) {
      const btnPlay = document.getElementById('tts-btn-play');
      const btnPause = document.getElementById('tts-btn-pause');
      if (!btnPlay || !btnPause) return;
      if (state === 'playing') {
        btnPlay.classList.add('hidden');
        btnPause.classList.remove('hidden');
      } else {
        btnPlay.classList.remove('hidden');
        btnPause.classList.add('hidden');
      }
    }

    function speakFreeBrowser(idx, segIdx = 0) {
      if (!('speechSynthesis' in window)) {
        updateStatus('Browser tidak mendukung Web Speech API.');
        stop(false);
        return;
      }
      if (idx >= sentences.length) {
        stop(false);
        updateStatus('Selesai membacakan materi.');
        return;
      }
      currentIndex = idx;
      highlightAt(idx);
      const rawText = (sentences[idx].innerText || '').replace(/<[^>]+>/g, ' ').trim();
      const segments = splitBilingualSegments(rawText);
      const seg = segments[segIdx] || segments[0];
      const utterance = new SpeechSynthesisUtterance(seg.text);
      activeUtterance = utterance;
      const bestVoice = pickBestBrowserVoice(seg.lang);
      utterance.lang = (bestVoice && normalizeLang(bestVoice.lang)) || seg.lang;
      if (bestVoice) utterance.voice = bestVoice;
      utterance.rate = rate;
      utterance.onend = function () {
        if (activeUtterance === utterance) activeUtterance = null;
        if (!isPlaying || isPaused) return;
        if (segIdx + 1 < segments.length) speakFreeBrowser(idx, segIdx + 1);
        else speakFreeBrowser(idx + 1, 0);
      };
      utterance.onerror = function (e) {
        if (activeUtterance === utterance) activeUtterance = null;
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        updateStatus('Gagal memutar suara browser: ' + e.error);
        stop(false);
      };
      updateStatus('Membacakan bagian ' + (idx + 1) + ' dari ' + sentences.length + ' (Cadangan Browser)...');
      window.speechSynthesis.speak(utterance);
    }

    async function fetchStudioAudio(fullText, signal) {
      const cacheKey = model + '::' + voiceName + '::' + fullText;
      if (audioCache.has(cacheKey)) {
        return audioCache.get(cacheKey);
      }
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          text: fullText,
          voiceName,
          model,
          styleKey: 'studio_narrator',
          language: 'id-ID',
        }),
      });
      const rawText = await res.text();
      let data = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error('NO_BACKEND');
      }
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Kuota Free Tier habis atau gagal menghasilkan audio.');
      }
      const audioSrc = 'data:' + (data.mimeType || 'audio/wav') + ';base64,' + data.audioBase64;
      audioCache.set(cacheKey, audioSrc);
      return audioSrc;
    }

    async function speakAllSentencesStudio(startIdx = 0) {
      const fullText = sentences.map((el) => el.innerText.trim()).filter(Boolean).join(' ');
      if (!fullText) return;

      highlightAt(startIdx);
      updateStatus('Menghubungi Gemini Neural TTS Free Tier (' + model + ')...');

      if (abortController) abortController.abort();
      abortController = new AbortController();

      try {
        const audioSrc = await fetchStudioAudio(fullText, abortController.signal);
        if (!isPlaying || isPaused) return;

        const audio = new Audio(audioSrc);
        audio.playbackRate = rate;
        audio.preservesPitch = true;
        currentAudio = audio;

        audio.ontimeupdate = function () {
          if (!isPlaying || isPaused || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
          const progress = audio.currentTime / audio.duration;
          const activeIdx = ranges.findIndex((r, i) => progress < r.endRatio || i === ranges.length - 1);
          if (activeIdx >= 0) {
            highlightAt(activeIdx);
            updateStatus('Gemini Neural Free Tier — bagian ' + (activeIdx + 1) + ' dari ' + sentences.length + '...');
          }
        };

        audio.onloadedmetadata = function () {
          if (startIdx > 0 && ranges[startIdx] && Number.isFinite(audio.duration)) {
            audio.currentTime = ranges[startIdx].startRatio * audio.duration;
          }
        };

        audio.onended = function () {
          stop(false);
          updateStatus('Selesai membacakan materi (Gemini Neural Free Tier).');
        };

        audio.onerror = function () {
          updateStatus('Gagal memutar file audio WAV.');
          stop(false);
        };

        await audio.play();
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        updateStatus('Pemberitahuan Kuota / Server: ' + (err && err.message ? err.message : 'Klik Coba Lagi atau gunakan Cadangan Browser.'));
        stop(false);
      }
    }

    function playFrom(idx) {
      stop(false);
      initSentences();
      if (sentences.length === 0) return;
      isPlaying = true;
      isPaused = false;
      setButtonsState('playing');
      if (engine === 'free_browser') {
        pendingTimer = setTimeout(() => speakFreeBrowser(idx, 0), 35);
      } else {
        speakAllSentencesStudio(idx);
      }
    }

    function stop(resetStatus = true) {
      if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
      if (abortController) { abortController.abort(); abortController = null; }
      activeUtterance = null;
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      if (currentAudio) {
        currentAudio.ontimeupdate = null;
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio = null;
      }
      isPlaying = false;
      isPaused = false;
      currentIndex = 0;
      clearHighlights();
      setButtonsState('stopped');
      if (resetStatus) updateStatus('Audio dihentikan.');
    }

    initSentences();

    return {
      play: function () {
        if (engine === 'free_browser') {
          if (isPaused && 'speechSynthesis' in window && window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
            isPaused = false; isPlaying = true; setButtonsState('playing');
            return;
          }
          playFrom(0); return;
        }
        if (isPaused && currentAudio) {
          currentAudio.playbackRate = rate; currentAudio.play();
          isPaused = false; isPlaying = true; setButtonsState('playing');
          return;
        }
        playFrom(0);
      },
      pause: function () {
        if (!isPlaying || isPaused) return;
        if (engine === 'free_browser' && 'speechSynthesis' in window) {
          window.speechSynthesis.pause(); isPaused = true; setButtonsState('paused'); updateStatus('Audio dijeda.'); return;
        }
        if (currentAudio) {
          currentAudio.pause(); isPaused = true; setButtonsState('paused'); updateStatus('Audio dijeda.');
        }
      },
      stop: function () { stop(true); },
      setRate: function (newRate) {
        rate = parseFloat(newRate) || 1.0;
        if (currentAudio) {
          currentAudio.playbackRate = rate;
          currentAudio.preservesPitch = true;
        }
      },
      setEngine: function (nextEngine) {
        stop(true);
        engine = nextEngine === 'free_browser' ? 'free_browser' : 'studio_ai';
        updateStatus(engine === 'studio_ai' ? 'Mode Gemini Neural Free Tier aktif (' + model + ').' : 'Mode Cadangan Browser aktif.');
      },
      setModel: function (nextModel) {
        model = nextModel === 'gemini-3.8-flash-tts' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
        updateStatus('Model TTS Free Tier dipilih: ' + model);
      },
      setVoice: function (newVoice) {
        voiceName = newVoice || 'Kore';
        if (engine === 'studio_ai' && isPlaying) playFrom(0);
      },
    };
  })();

  // Controller Default Ilustrasi Materi Gratis: AI Vector Illustration Engine (/api/illustration -> gemini-4-hydrogen)
  const eduzoneVectorEngine = (function () {
    const vectorCache = new Map();
    function renderSceneToSvg(scene) {
      const svg = document.getElementById('eduzone-vector-svg');
      if (!svg) return;
      const p = scene.palette || { skyTop: '#bae6fd', skyBottom: '#f0f9ff', ground: '#86efac', accent: '#15803d' };
      svg.innerHTML = '';
      const ns = 'http://www.w3.org/2000/svg';
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('width', '800'); rect.setAttribute('height', '360'); rect.setAttribute('fill', p.skyTop);
      svg.appendChild(rect);
      const hill = document.createElementNS(ns, 'path');
      hill.setAttribute('d', 'M0 270 Q 260 230 520 265 T 800 250 L 800 360 L 0 360 Z');
      hill.setAttribute('fill', p.ground);
      svg.appendChild(hill);
      const titleEl = document.createElementNS(ns, 'text');
      titleEl.setAttribute('x', '28'); titleEl.setAttribute('y', '42');
      titleEl.setAttribute('font-size', '20'); titleEl.setAttribute('font-weight', '800');
      titleEl.setAttribute('fill', '#0f172a');
      titleEl.textContent = scene.title || 'Ilustrasi Vektor EduZone';
      svg.appendChild(titleEl);
      (scene.elements || []).slice(0, 6).forEach((el) => {
        const g = document.createElementNS(ns, 'g');
        const cx = ((el.x || 50) / 100) * 800;
        const cy = ((el.y || 50) / 100) * 340;
        const c = document.createElementNS(ns, 'circle');
        c.setAttribute('cx', String(cx)); c.setAttribute('cy', String(cy));
        c.setAttribute('r', '28'); c.setAttribute('fill', el.color || p.accent);
        g.appendChild(c);
        if (el.label) {
          const t = document.createElementNS(ns, 'text');
          t.setAttribute('x', String(cx)); t.setAttribute('y', String(cy + 44));
          t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', '12'); t.setAttribute('font-weight', '700');
          t.setAttribute('fill', '#0f172a');
          t.textContent = el.label;
          g.appendChild(t);
        }
        svg.appendChild(g);
      });
      svg.classList.remove('hidden');
    }
    return {
      generate: async function (conceptText) {
        const statusEl = document.getElementById('eduzone-vector-status');
        if (vectorCache.has(conceptText)) {
          renderSceneToSvg(vectorCache.get(conceptText));
          if (statusEl) statusEl.textContent = 'Ilustrasi vektor dimuat dari cache (0 kuota).';
          return;
        }
        if (statusEl) statusEl.textContent = 'Menganalisis konsep dengan Gemini Free Tier (gemini-4-hydrogen)...';
        try {
          const res = await fetch('/api/illustration', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ concept: conceptText, model: 'gemini-4-hydrogen' }),
          });
          const data = await res.json();
          if (!res.ok || !data.vectorScene) throw new Error(data.error || 'Gagal membuat spesifikasi vektor');
          vectorCache.set(conceptText, data.vectorScene);
          renderSceneToSvg(data.vectorScene);
          if (statusEl) statusEl.textContent = 'Ilustrasi vektor berhasil dirender secara lokal (100% gratis).';
        } catch (err) {
          if (statusEl) statusEl.textContent = 'Pemberitahuan: ' + (err.message || err);
        }
      },
    };
  })();

  window.addEventListener('beforeunload', () => eduzoneNeuralTTS.stop());
</script>

<!-- ========================================================
     CONTOH BACKEND EXPRESS 100% FREE TIER (/api/tts & /api/illustration)
     TANPA API BERBAYAR / TANPA CLOUD BILLING
     ========================================================
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const ttsAi = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, apiVersion: 'v1beta' });

const ALLOWED_FREE_TTS = new Set(['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts']);

app.post('/api/tts', async (req, res) => {
  const { text, voiceName = 'Kore', model = 'gemini-3.8-flash-lite-tts' } = req.body;
  if (!ALLOWED_FREE_TTS.has(model)) {
    return res.status(403).json({ error: 'Model berbayar diblokir. Gunakan Free Tier saja.' });
  }
  const response = await ttsAi.models.generateContent({
    model,
    contents: [{
      role: 'user',
      parts: [{
        text,
        speechMetadata: {
          style: 'Warm, studio-quality Indonesian narrator with natural breathing pauses and expressive human prosody.',
        },
      }],
    }],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
    },
  });
  const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  res.json({ audioBase64, mimeType: 'audio/wav', model });
});

app.post('/api/illustration', async (req, res) => {
  const { concept } = req.body;
  // Analisis konsep oleh Gemini Free Tier -> JSON terstruktur untuk renderer SVG lokal
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: 'Rancang JSON ilustrasi vektor SD kelas 1-6 untuk konsep: ' + concept,
    config: { responseMimeType: 'application/json' },
  });
  res.json({ vectorScene: JSON.parse(response.text || '{}'), model: 'gemini-4-hydrogen' });
});
======================================================== -->`;
}
