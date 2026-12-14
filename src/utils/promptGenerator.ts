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

export const DIRECT_EXECUTION_HEADER = `EXECUTION DIRECTIVE: BUILD THE COMPLETE MPI APPLICATION IMMEDIATELY.

Do not create a proposal, plan, blueprint, outline, or preliminary design document. Do not stop after analyzing the requirements. Directly implement the complete interactive educational application in the current Gemini Canvas workspace. Generate the actual application, functional components, navigation, multimedia, and assessments. Execute the implementation in this response without asking for additional approval.`;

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
[MODE EKSEKUSI LANGSUNG: APLIKASI MPI LENGKAP + FITUR TTS GEMINI NEURAL FREE TIER & EDUZONE 3D ENGINE]
- Bertindaklah sebagai Senior EdTech Web Developer, 3D WebGL Animator (Three.js), dan Spesialis Audio/Voiceover Edukasi Indonesia (100% Free Tier Tanpa API Berbayar).
- LANGSUNG BANGUN seluruh aplikasi MPI utuh yang berfungsi penuh di Gemini Canvas dalam respons ini (bukan rancangan atau potongan kode).
- Mesin Visual & Suara Default WAJIB:
  - **Mesin Visual Tunggal Utama**: **EduZone 3D Animated Illustration Engine (Three.js WebGL PBR)** dengan adegan 3D tematik sesuai topik + **Visualizer Audio Pod Narator 3D** yang berdenyut sinkron suara TTS, pencahayaan 3-titik hangat + HemisphereLight + soft shadows, dan kontrol sudut kamera — TANPA tokoh/maskot karakter manusia maupun hewan (cukup suara narator Studio AI TTS). DILARANG memakai API gambar berbayar maupun ilustrasi kartun 2D pengganti.
  - **Default TTS (Free Tier)**: Gunakan \`POST /api/tts\` yang memanggil **Gemini Neural TTS Free Tier** (\`gemini-3.8-flash-lite-tts\` atau alternatif \`gemini-3.8-flash-tts\` via \`@google/genai\` \`apiVersion: 'v1beta'\` dengan \`speechMetadata.style\` guru SD Indonesia hangat & \`prebuiltVoiceConfig\`), audio WAV 24kHz melalui \`HTMLAudioElement\`, serta cache audio lokal (IndexedDB / Map) agar hemat kuota.
  - **DILARANG menjadikan suara browser (\`window.speechSynthesis\`) sebagai suara default!** Browser TTS hanya boleh menjadi cadangan darurat jika kuota habis atau backend/API tidak tersedia di lingkungan Gemini Canvas (tampilkan keterangan konfigurasi jujur).
  - **Keamanan Kunci API**: Akses \`process.env.GEMINI_API_KEY\` hanya di server backend (\`credentials: 'include'\` + \`X-Requested-With: XMLHttpRequest\`); dilarang menanam API key di frontend.
- Spesifikasi Teknis Fitur TTS & 3D yang LANGSUNG Diimplementasikan:
  1) **Penutur Studio AI Berlabel Gender & Prosodi Guru Indonesia**: Nadia/\`Kore\` (Perempuan — Guru Hangat), Rani/\`Zephyr\` (Perempuan — Pendongeng Ceria), Bima/\`Puck\` (Laki-laki — Pemandu Energik), Arif/\`Charon\` (Laki-laki — Dokumenter Tenang), Dimas/\`Fenrir\` (Laki-laki — Tutor Jelas), serta level ekspresi (\`calm\`, \`natural\`, \`expressive\`) lewat \`speechMetadata.style\`.
  2) **Kontrol Audio Lengkap**: Tombol **Play**, **Pause**, **Resume**, **Stop**, **Replay**, **Previous**, **Next**, Progress bar yang dapat digeser (Seek), waktu berjalan/total (\`00:00 / 00:00\`), slider Volume, tombol Coba Lagi saat kuota habis, dan pemilih kecepatan \`0.75x\` (mendukung preset \`0.8x\`), \`1.0x\`, \`1.25x\`, dan \`1.5x\` dengan \`audio.preservesPitch = true\`.
  3) **Sorotan Kalimat & Sinkronisasi Visualizer 3D**: Single-Request Full-Passage Synthesis + cache audio, highlight kalimat aktif (\`.tts-sentence\` / \`.tts-highlight\`) sinkron \`audio.ontimeupdate\`, klik kalimat untuk melompat, serta animasi gelombang audio pada Visualizer Pod Narator 3D di panggung Three.js.
  4) **Kelengkapan Modul MPI**: Tetap sertakan Halaman Pembuka, Tujuan Pembelajaran, Apersepsi, Materi Lengkap, Simulasi Three.js (hanya jika relevan), Aktivitas Siswa & LKPD Digital, Kuis + Skor + Pembahasan, Kesimpulan, Refleksi, dan Navigasi antarmodul yang semuanya dapat langsung dipakai.
  5) **Cleanup & Kejujuran Integrasi**: Hentikan audio & batalkan \`AbortController\` saat pindah modul/tutup halaman (\`beforeunload\`), serta tampilkan keterangan jujur apabila endpoint \`/api/tts\` membutuhkan konfigurasi server di domain pratinjau Gemini Canvas.
`,
  app_game: `
[MODE EKSEKUSI LANGSUNG: APLIKASI WEB MPI INTERAKTIF LENGKAP (100% FREE TIER & 3D ANIMATED)]
- Bertindaklah sebagai Senior Full-Stack EdTech Developer & 3D WebGL Animator.
- LANGSUNG BANGUN aplikasi web MPI interaktif yang utuh, dapat diklik, dan berfungsi penuh di Gemini Canvas dalam satu respons ini (DILARANG berhenti pada tahap proposal, blueprint, atau daftar fitur).
- Pastikan aplikasi web mencakup secara nyata seluruh alur belajar:
  1) **Halaman Pembuka** ramah siswa SD/SMP + tombol mulai & navigasi antarmodul yang berfungsi penuh.
  2) **Tujuan Pembelajaran & Apersepsi** berbasis kehidupan nyata dengan pemandu narator suara Studio AI TTS (tanpa tokoh/maskot karakter).
  3) **Materi Pembelajaran Lengkap & Bertahap** disertai panggung **EduZone 3D Animated Illustration Engine (Three.js WebGL PBR)** berisi objek/diorama pembelajaran 3D tematik dan Visualizer Audio Narator yang berdenyut sinkron audio, kontrol kamera interaktif — TANPA tokoh karakter manusia/hewan, TANPA API gambar berbayar, dan TANPA ilustrasi kartun vektor 2D.
  4) **Narasi Suara Gemini Neural TTS Free Tier** (\`gemini-3.8-flash-lite-tts\` / \`gemini-3.8-flash-tts\` via \`/api/tts\`, \`speechMetadata.style\` guru Indonesia hangat, \`audio.preservesPitch = true\`) + Audio Player lengkap (**Play, Pause, Resume, Stop, Replay, Previous, Next**, Progress bar/Seek, Volume, kecepatan \`0.75x–1.5x\`, cache audio lokal), dengan \`window.speechSynthesis\` hanya sebagai cadangan opsional dan keterangan konfigurasi jujur bila backend belum aktif.
  5) **Simulasi Interaktif Three.js**: Bangun simulasi/eksperimen 3D interaktif yang nyata **HANYA JIKA RELEVAN** dengan mata pelajaran, kelas, dan topik (jika kurang relevan untuk topik tertentu, fokus pada aktivitas eksplorasi konsep yang sesuai tanpa memaksakan simulasi yang janggal).
  6) **Aktivitas Siswa & LKPD Digital Interaktif**: Lembar kerja digital yang bisa langsung diisi/dikerjakan siswa dengan umpan balik langsung.
  7) **Kuis Evaluasi Otomatis, Skor & Pembahasan Jawaban**: Soal bervariasi dengan penilaian skor otomatis serta pembahasan edukatif untuk jawaban benar maupun salah.
  8) **Kesimpulan & Refleksi Siswa**: Ringkasan konsep inti dan isian refleksi pembelajaran yang dapat disimpan secara lokal.
`,
  presentation: `
[MODE EKSEKUSI LANGSUNG: APLIKASI MPI PRESENTASI INTERAKTIF 3D (TANPA PROPOSAL / OUTLINE SAJA)]
- LANGSUNG BANGUN aplikasi dek presentasi pembelajaran interaktif berbasis web yang langsung berjalan di Gemini Canvas (bukan sekadar outline teks di chat!).
- Setiap slide interaktif wajib berfungsi penuh dengan tombol navigasi Slide Sebelumnya/Berikutnya, daftar modul, Halaman Pembuka, Tujuan, Apersepsi, Materi per slide, Panggung **EduZone 3D Animated Engine (Three.js WebGL PBR + Visualizer Audio Narator tanpa tokoh karakter)** yang kontekstual di tiap bagian, Audio Player **Gemini Neural TTS Free Tier** (Play, Pause, Resume, Stop, Replay, Progress bar, kecepatan), Simulasi Three.js (hanya jika relevan), **LKPD Digital**, **Kuis otomatis + Skor + Pembahasan**, Kesimpulan, dan **Refleksi**.
`,
  module: `
[MODE EKSEKUSI LANGSUNG: MODUL AJAR DIGITAL & LKPD INTERAKTIF 3D (TANPA RANCANGAN)]
- LANGSUNG BANGUN aplikasi web Modul Ajar Digital & LKPD Interaktif lengkap yang siap dipakai mengajar di Gemini Canvas (jangan hanya menghasilkan draf rancangan).
- Wajib berisi seluruh komponen fungsional: Halaman Pembuka, Tujuan Pembelajaran, Apersepsi, Uraian Materi Inti berjenjang dengan ilustrasi **EduZone 3D Animated Illustration Engine (Three.js tematik tanpa tokoh karakter)**, Audio Player **Gemini Neural TTS Free Tier** lengkap (Play, Pause, Resume, Stop, Replay, Progress bar, kecepatan, cache), Simulasi Three.js (hanya jika relevan), **Aktivitas Siswa & LKPD Digital** interaktif yang dapat diisi langsung, **Kuis Formatif + Skor Otomatis + Pembahasan**, Kesimpulan, **Refleksi**, dan navigasi antar-bab penuh.
`,
  video_script: `
[MODE EKSEKUSI LANGSUNG: APLIKASI PEMUTAR CERITA & PEMBELAJARAN ANIMASI 3D INTERAKTIF]
- LANGSUNG BANGUN aplikasi pembelajaran multimedia bergaya tayangan visual 3D interaktif dengan narasi Studio AI yang dapat diputar dan diikuti siswa di Gemini Canvas (bukan sekadar naskah teks statis).
- Wajib menghadirkan adegan pembuka (hook 10 detik) yang memikat dengan **EduZone 3D Animated Illustration Engine (Three.js WebGL PBR tematik + Visualizer Audio Narator tanpa tokoh karakter)**, sinkronisasi animasi visual dengan **Gemini Neural TTS Free Tier** (Play, Pause, Resume, Stop, Replay, Progress bar, kecepatan), kontrol antaradegan/modul, Simulasi Three.js (hanya jika relevan), Aktivitas & **LKPD Digital**, **Kuis + Skor + Pembahasan**, Kesimpulan, dan **Refleksi**.
`,
  quiz: `
[MODE EKSEKUSI LANGSUNG: APLIKASI ASESMEN INTERAKTIF + LKPD + AUDIO 3D LENGKAP]
- LANGSUNG BANGUN aplikasi asesmen dan penguatan konsep interaktif yang langsung dapat dimainkan siswa di Gemini Canvas (bukan daftar soal mentah).
- Wajib mencakup Halaman Pembuka, Tujuan & Apersepsi singkat, Ringkasan Materi + panggung **EduZone 3D Animated Illustration Engine (Three.js tematik tanpa tokoh karakter)**, narasi pembaca soal & pembahasan via **Gemini Neural TTS Free Tier** (Play, Pause, Resume, Stop, Replay, Progress bar, kecepatan), Simulasi Three.js (hanya jika relevan), **LKPD Digital**, minimal 5 soal variatif (Pilihan Ganda, Benar/Salah, Isian Singkat) dengan **penghitungan skor otomatis dan pembahasan jawaban konstruktif**, Kesimpulan, **Refleksi**, serta navigasi antarmodul.
`,
};

export const EXAMPLE_DATA: PromptInput = {
  topic: 'Konsep Dasar Tata Surya (Planet-planet dan Karakteristiknya)',
  audience: 'Siswa SD Kelas 6 / SMP Kelas 7',
  mediaType: 'app_game',
  objective: 'Siswa dapat mengurutkan planet dari yang terdekat dengan matahari dan menyebutkan 1 ciri khas masing-masing planet.',
  tone: 'fun',
  extra: 'Bangun langsung aplikasi MPI lengkap (Halaman Pembuka, Tujuan, Apersepsi, Materi, 3D Three.js Tata Surya + Visualizer Audio Narator tanpa tokoh karakter, Gemini Neural TTS 7 kontrol & 0.75x-1.5x, Simulasi Tata Surya Three.js, LKPD Digital, Kuis ber-skor & pembahasan, Kesimpulan, Refleksi) dengan 100% Free Tier tanpa billing.',
};

export const EXAMPLE_TTS_DATA: PromptInput = {
  topic: 'Fitur TTS Gemini Neural Free Tier & EduZone 3D Animated Engine untuk MPI',
  audience: 'Siswa Sekolah Dasar (SD Kelas 1-6) & Guru',
  mediaType: 'tts_feature',
  objective: 'Langsung membangun MPI lengkap dengan Gemini Neural TTS Free Tier (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts) sebagai default narator guru Indonesia yang alami + Audio Player 7 kontrol lengkap serta EduZone 3D Animated Illustration Engine (Three.js PBR + Visualizer Audio tanpa tokoh karakter) tanpa API berbayar.',
  tone: 'fun',
  extra: 'Langsung implementasikan aplikasi utuh tanpa proposal/blueprint, blokir semua API berbayar, terapkan cache audio, sinkronisasi visualizer audio 3D saat narasi berbunyi, LKPD digital, kuis dengan pembahasan, dan tombol Coba Lagi jika kuota Free Tier habis.',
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

export function sanitizeOriginUrl(raw?: string): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned || !/^https?:\/\//i.test(cleaned)) return '';
  return cleaned;
}

export function generatePromptText(input: PromptInput, apiBaseUrl = ''): string {
  const topic = input.topic.trim();
  const audience = input.audience.trim();
  const objective = input.objective?.trim() || '';
  const toneKey = input.tone;
  const extra = input.extra?.trim() || '';
  const mediaType = input.mediaType;
  const cleanOrigin = sanitizeOriginUrl(apiBaseUrl);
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

  const ttsLang = isCambridge ? 'en-GB' : 'id-ID';
  const serverEndpointPreview = cleanOrigin ? `${cleanOrigin}/api/tts` : '/api/tts';

  let finalPrompt = `${DIRECT_EXECUTION_HEADER}\n\n`;

  finalPrompt += `Anda adalah Senior AI Application Builder, Full-Stack Developer, Instructional Designer berbasis ${curriculumBanner}, 3D WebGL Developer (Three.js), dan Spesialis Audio Edukasi.\n\n`;

  finalPrompt += `⚡ ATURAN WAJIB DIRECT MPI BUILD MODE (HAPUS MODE PERENCANAAN):\n`;
  finalPrompt += `- DILARANG menghasilkan: Rancangan MPI, Proposal MPI, Blueprint aplikasi, Analisis kebutuhan, Struktur halaman sebagai hasil akhir, Daftar fitur yang direncanakan, Wireframe, Pseudocode, Tahapan implementasi, atau penjelasan panjang sebelum membangun aplikasi.\n`;
  finalPrompt += `- DILARANG berhenti setelah membuat analisis, DILARANG meminta persetujuan untuk mulai membangun, dan DILARANG menunggu instruksi kedua.\n`;
  finalPrompt += `- Lakukan analisis topik, jenjang, kompetensi, strategi 3D, TTS, simulasi (jika relevan), LKPD, kuis, dan desain UI secara INTERNAL saja, lalu LANGSUNG HASILKAN KODE APLIKASI MPI LENGKAP YANG BERFUNGSI PENUH dalam respons ini.\n`;
  finalPrompt += `- Jika ada detail kecil yang belum ditentukan, pilih secara otomatis asumsi pedagogis terbaik agar pembangunan tidak tertunda.\n\n`;

  finalPrompt += `🎯 SPESIFIKASI PEMBELAJARAN MPI YANG LANGSUNG DIBANGUN:\n`;
  finalPrompt += `🔹 Topik Materi: ${topic}\n`;
  finalPrompt += `🔹 Target Audiens: ${audience}\n`;
  finalPrompt += `🔹 Kurikulum & ${isCambridge ? 'Stage' : 'Fase'}: ${curriculumPhaseLine}\n`;
  finalPrompt += `🔹 Mata Pelajaran: ${subjectText}\n`;

  if (objective) {
    finalPrompt += `🔹 Tujuan Pembelajaran${isCambridge ? ' (Learning Objectives)' : ''}: ${objective}\n`;
  }

  const toneText = toneDescriptions[toneKey] || toneDescriptions.fun;
  finalPrompt += `🔹 Gaya Bahasa: Gunakan gaya penyampaian yang ${toneText}.\n\n`;

  finalPrompt += `🧩 KOMPONEN APLIKASI MPI NYATA YANG WAJIB BERFUNGSI PENUH (TANPA PLACEHOLDER):\n`;
  finalPrompt += `1. Halaman pembuka interaktif + navigasi antarmodul yang berfungsi penuh (beranda, tujuan, apersepsi, materi, aktivitas/LKPD, kuis, kesimpulan & refleksi).\n`;
  finalPrompt += `2. Tujuan pembelajaran dan Apersepsi pemantik berbasis kehidupan nyata${isCambridge ? ' (selaras Cambridge Inquiry & istilah kunci bilingual)' : ''}.\n`;
  finalPrompt += `3. Materi pembelajaran lengkap dengan sorotan kalimat klik-untuk-melompat (\`.tts-sentence\`).\n`;
  finalPrompt += `4. Ilustrasi **EduZone 3D Animated Illustration Engine (Three.js WebGL PBR)** bergaya diorama edukatif 3D (PixarArt lighting aesthetic) dengan objek pembelajaran tematik dan **Visualizer Audio Pod Narator 3D** yang berdenyut sinkron narasi TTS (TANPA tokoh/maskot karakter manusia maupun hewan — cukup suara narator Studio AI TTS).\n`;
  finalPrompt += `5. Narasi **Gemini Neural TTS Free Tier** + Audio Player lengkap (**Play, Pause, Resume, Stop, Replay, Previous, Next**, Progress bar yang bisa digeser, pengatur kecepatan \`0.75x / 0.8x / 1.0x / 1.25x / 1.5x\` dengan \`preservesPitch = true\`, slider Volume, dan cache audio lokal bila tersedia).\n`;
  finalPrompt += `6. Simulasi interaktif **Three.js** — bangun simulasi 3D interaktif **HANYA JIKA RELEVAN** dengan mata pelajaran, jenjang kelas, dan topik (jangan memaksakan simulasi yang tidak relevan dengan materi).\n`;
  finalPrompt += `7. Aktivitas siswa & **LKPD digital** interaktif yang bisa diisi dan diperiksa langsung.\n`;
  finalPrompt += `8. Kuis asesmen C1–C4, evaluasi otomatis, penghitungan skor, dan **pembahasan jawaban** konstruktif.\n`;
  finalPrompt += `9. Kesimpulan, **Refleksi** pembelajaran siswa, dan panel Bridge konfigurasi jujur apabila backend/token sesi belum terhubung di pratinjau Gemini Canvas.\n\n`;

  finalPrompt += `🎨🎙️ STANDAR VISUAL 3D, AUDIO GEMINI NEURAL & ZERO-COST (100% FREE TIER):\n`;
  finalPrompt += `- VISUAL (WAJIB 3D TEMATIK + AUDIO VISUALIZER ONLY): Gunakan hanya **EduZone 3D Animated Illustration Engine** (Three.js WebGL PBR, adegan 3D edukatif tematik, pencahayaan berkualitas tinggi, ruang belajar dengan meja kayu/buku/jendela bercahaya + Visualizer Audio Pod Narator 3D yang bereaksi terhadap suara TTS, serta simulasi 3D Three.js jika relevan) untuk seluruh ilustrasi utama. **DILARANG menambahkan tokoh atau maskot karakter (manusia, anak kelas, guru berkacamata/rompi, maupun hewan maskot) — cukup suara narator Studio AI Gemini Neural TTS saja.** **DILARANG menggunakan ilustrasi kartun vektor 2D lama, gambar SVG datar, emoji karakter, atau Canvas 2D \`ctx.fillRect\` sebagai pengganti ilustrasi utama.**\n`;
  finalPrompt += `  Resep Implementasi Three.js Wajib (gunakan ESM langsung tanpa bundler):\n`;
  finalPrompt += `  * Import \`THREE\` dari \`https://esm.sh/three@0.187.0\`, \`OrbitControls\` dari \`https://esm.sh/three@0.187.0/examples/jsm/controls/OrbitControls.js\`, dan \`RoomEnvironment\` dari \`https://esm.sh/three@0.187.0/examples/jsm/environments/RoomEnvironment.js\`.\n`;
  finalPrompt += `  * Aktifkan \`ACESFilmicToneMapping\`, \`PCFShadowMap\`, \`PMREMGenerator\` + \`RoomEnvironment\`, \`HemisphereLight\`, \`DirectionalLight\` hangat + rim light.\n`;
  finalPrompt += `  * Bangun adegan 3D edukatif tematik sesuai topik (seperti ruang belajar kayu hangat berjendela cahaya + meja buku catatan + lampu lampion bokeh, atau diorama Tata Surya / Siklus Air / Ekosistem / Pecahan / Alat Laboratorium) lengkap dengan **3D Audio Narrator Pod** (bola kristal berpendar + cincin gelombang + bilah equalizer) yang beranimasi saat suara narator aktif.\n`;
  finalPrompt += `  * Gunakan \`performance.now()\` pada loop \`requestAnimationFrame\` (JANGAN gunakan \`THREE.Clock\` karena usang di Three.js r187).\n`;
  finalPrompt += `- AUDIO DEFAULT (STUDIO AI GEMINI NEURAL FREE TIER — BUKAN SUARA ROBOT BROWSER):\n`;
  finalPrompt += `  * Tetapkan \`engine = 'studio_ai'\` sebagai SATU-SATUNYA default saat halaman dibuka.\n`;
  finalPrompt += `  * Panggil endpoint Studio AI Free Tier \`POST ${serverEndpointPreview}\` (model default \`gemini-3.8-flash-lite-tts\`, alternatif \`gemini-3.8-flash-tts\`, voice \`Kore\`, \`styleKey: 'studio_narrator'\`, \`expressionLevel: 'natural'\`, \`language: '${ttsLang}'\`, \`responseFormat: 'binary'\`), dengan header \`Content-Type: application/json\`, \`X-Requested-With: XMLHttpRequest\`, serta \`Authorization: Bearer <TOKEN_SESI>\` bila lintas domain (\`credentials: sameOrigin ? 'include' : 'omit'\`). Pecah teks panjang (> 1800 karakter) menjadi segmen kalimat lalu gabungkan stream biner \`audio/wav\` menjadi satu audio utuh agar materi panjang tidak terkena batas 2000 karakter, lalu putar melalui \`HTMLAudioElement\` (\`audio.preservesPitch = true\`).\n`;
  finalPrompt += `  * Sertakan panel ringkas **Bridge Koneksi Studio AI** (input URL Server default \`${cleanOrigin || 'https://domain-eduzone-anda.vercel.app'}\` dan input **Token Sesi Guru** tersimpan di \`sessionStorage\`, terbuka otomatis saat lintas domain belum memiliki token) di bagian kontrol audio agar saat dijalankan di domain pratinjau Gemini Canvas (\`gemini.google.com\`), suara Studio AI Gemini Neural tetap berjalan nyata!\n`;
  finalPrompt += `  * **DILARANG keras menyulap \`window.speechSynthesis\` menjadi default atau fallback diam-diam saat Play!** Jika server/token belum diisi atau kuota habis, tampilkan pesan jelas + tombol **Atur Token Bridge** / **Coba Lagi**; sediakan opsi \`Suara Browser\` hanya sebagai pilihan manual eksplisit.\n`;
  finalPrompt += `- BIAYA (Rp0): Dilarang menggunakan layanan/API berbayar, dilarang mengaktifkan Cloud Billing atau auto-fallback berbayar, dan dilarang menanamkan \`GEMINI_API_KEY\` atau password guru di kode frontend.\n\n`;

  if (extra) {
    finalPrompt += `🔹 Catatan/Instruksi Tambahan dari Guru: ${extra}\n\n`;
  }

  const mediaText = mediaInstructions[mediaType] || mediaInstructions.app_game;
  finalPrompt += mediaText;

  finalPrompt += `\n✅ VALIDASI PASCA-BUILD & LAPORAN AKHIR SINGKAT (SETELAH APLIKASI SELESAI DIBANGUN):\n`;
  finalPrompt += `- Periksa pratinjau aplikasi yang Anda hasilkan: pastikan halaman tampil utuh tanpa error, panggung 3D merender lingkungan belajar tematik + visualizer audio narator lengkap tanpa warning dan tanpa tokoh karakter, navigasi antarmodul berjalan, tombol audio (Play/Pause/Resume/Stop/Replay) memanggil \`/api/tts\` Studio AI secara default, kuis menghitung skor dan menampilkan pembahasan, interaksi/LKPD/simulasi bekerja, serta tata letak rapi di layar smartphone maupun desktop. Segera perbaiki jika ada bug.\n`;
  finalPrompt += `- Hanya setelah kode aplikasi selesai dibangun dan tervalidasi, akhiri respons dengan laporan singkat faktual mencakup: Status build, Jumlah modul, Fitur yang berfungsi, Status 3D, Status TTS, Status kuis, Status simulasi, dan Kendala tersisa (jika ada).\n`;

  return finalPrompt;
}

/**
 * Returns complete, production-ready source code for the 100% Free-Tier
 * EduZone 3D Animated Illustration Engine (Three.js PBR Classroom & Narrator Pod, character-free) +
 * Gemini Neural TTS Pro Player (7 controls, 0.75x-1.5x, Seek, Volume, Cross-Origin Bridge).
 */
export function getReadyToUseTTSCode(apiBaseUrl = ''): string {
  const cleanOrigin = sanitizeOriginUrl(apiBaseUrl);
  return `<!-- ========================================================
     MODUL NEURAL AI TTS & EDUZONE 3D ANIMATED ILLUSTRATION ENGINE
     Created by: ANDRIAN, S.S.Gr.
     100% TANPA API BERBAYAR (FREE TIER ONLY):
     - Ilustrasi 3D Utama : EduZone 3D Animated Engine (Three.js WebGL PBR PixarArt lokal)
     - TTS Default        : gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts (/api/tts)
     ======================================================== -->

<!-- ========================================================
     CATATAN AUDIT INTEGRASI GEMINI CANVAS & AUTH LINTAS DOMAIN:
     1) Endpoint /api/tts membutuhkan autentikasi pemilik
        (cookie sesi HttpOnly same-origin + header 'X-Requested-With': 'XMLHttpRequest'
        atau 'Authorization': 'Bearer <token>' untuk pratinjau lintas domain).
     2) JANGAN PERNAH menanamkan GEMINI_API_KEY atau password ke kode frontend/Canvas.
     3) Jika pratinjau dibuka di domain pihak ketiga seperti gemini.google.com (Canvas),
        tempelkan Token Sesi Bridge pada panel "Bridge Studio AI" di bawah (atau atur
        window.EDUZONE_API_BASE + window.EDUZONE_AUTH_TOKEN) agar Studio AI TTS langsung aktif.
     ======================================================== -->

<div id="eduzone-tts-module" class="w-full max-w-4xl mx-auto my-6 p-5 bg-white rounded-2xl shadow-lg border border-indigo-100">
  <!-- Panggung Tunggal Default 3D Animasi EduZone (Three.js PBR + Visualizer Audio Narator Studio AI) -->
  <div class="mb-5 p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 shadow-inner">
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <div>
        <span class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
          EDUZONE 3D ANIMATED ILLUSTRATION ENGINE • PBR LOKAL (0 Biaya API)
        </span>
        <h3 class="text-sm font-bold text-white mt-1">Ruang Belajar 3D &amp; Visualizer Audio Narator Studio AI</h3>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" onclick="eduzone3DEngine.setCamera('hero')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer">Sudut Kelas</button>
        <button type="button" onclick="eduzone3DEngine.setCamera('closeup')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer">Meja &amp; Audio</button>
        <button type="button" onclick="eduzone3DEngine.setCamera('wide')" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold cursor-pointer">Seluruh Kelas</button>
      </div>
    </div>

    <div id="eduzone-3d-stage" class="w-full h-72 rounded-xl overflow-hidden bg-gradient-to-b from-slate-800 to-amber-900 relative">
      <div id="eduzone-3d-status" class="absolute bottom-2 left-2 z-10 px-2.5 py-1 rounded-md bg-slate-900/75 text-[11px] text-slate-100">
        Memuat Ruang Belajar 3D &amp; Visualizer Narator Studio AI...
      </div>
    </div>
  </div>

  <!-- Bar Kontrol Audio Pro (7 Tombol + Seek + Volume + 0.75x-1.5x + Bridge Studio AI) -->
  <div class="p-4 rounded-2xl bg-slate-900 text-slate-100 mb-5 border border-slate-800">
    <div class="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-slate-800">
      <div>
        <h4 class="font-bold text-white text-sm">Narator Studio AI Gemini Neural (Default Free Tier)</h4>
        <p id="tts-status" class="text-xs text-slate-300 mt-0.5">Default aktif: Studio AI Gemini Neural TTS (gemini-3.8-flash-lite-tts)</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <select id="tts-engine-select" onchange="eduzoneNeuralTTS.setEngine(this.value)" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-indigo-400/50 bg-slate-800 text-indigo-200 outline-none cursor-pointer">
          <option value="studio_ai" selected>Studio AI Gemini Neural (Default Free Tier)</option>
          <option value="free_browser">Cadangan Browser (Manual)</option>
        </select>
        <select id="tts-model-select" onchange="eduzoneNeuralTTS.setModel(this.value)" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-slate-800 text-slate-100 outline-none cursor-pointer">
          <option value="gemini-3.8-flash-lite-tts" selected>gemini-3.8-flash-lite-tts (Utama)</option>
          <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts (Alternatif)</option>
        </select>
        <select id="tts-voice-select" onchange="eduzoneNeuralTTS.setVoice(this.value)" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-slate-800 text-slate-100 outline-none cursor-pointer">
          <option value="Kore" selected>Bu Nadia (Perempuan — Guru Hangat)</option>
          <option value="Zephyr">Kak Rani (Perempuan — Pendongeng Ceria)</option>
          <option value="Puck">Kak Bima (Laki-laki — Pemandu Energik)</option>
          <option value="Charon">Pak Arif (Laki-laki — Dokumenter Tenang)</option>
          <option value="Fenrir">Pak Dimas (Laki-laki — Tutor Jelas)</option>
        </select>
        <select id="tts-style-select" onchange="eduzoneNeuralTTS.setExpression(this.value)" class="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-slate-800 text-slate-100 outline-none cursor-pointer">
          <option value="natural" selected>Ekspresi Alami Guru</option>
          <option value="expressive">Ekspresif &amp; Antusias</option>
          <option value="calm">Tenang &amp; Mengayomi</option>
        </select>
      </div>
    </div>

    <!-- Bridge Konfigurasi Lintas Domain (Khusus Pratinjau Gemini Canvas) -->
    <details id="tts-bridge-panel" class="mb-3 p-2.5 rounded-xl bg-slate-800/70 border border-slate-700 text-xs">
      <summary class="cursor-pointer font-semibold text-indigo-300 select-none">
        Bridge Koneksi Studio AI (Untuk Pratinjau Gemini Canvas / Lintas Domain)
      </summary>
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 mt-2.5 items-end">
        <div class="sm:col-span-5">
          <label class="block text-[10px] text-slate-400 mb-1">URL Server EduZone</label>
          <input id="tts-bridge-base" type="url" placeholder="https://domain-eduzone-anda.vercel.app" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs outline-none" />
        </div>
        <div class="sm:col-span-5">
          <label class="block text-[10px] text-slate-400 mb-1">Token Sesi Bridge (Dari Header EduZone)</label>
          <input id="tts-bridge-token" type="password" placeholder="Tempel Token Sesi Guru..." class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs outline-none" />
        </div>
        <div class="sm:col-span-2">
          <button type="button" onclick="eduzoneNeuralTTS.saveBridgeConfig()" class="w-full px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer">
            Simpan
          </button>
        </div>
      </div>
    </details>

    <!-- 7 Tombol Kontrol Transport Audio -->
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <button id="tts-btn-play" onclick="eduzoneNeuralTTS.play()" class="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg cursor-pointer">▶ Play</button>
      <button id="tts-btn-pause" onclick="eduzoneNeuralTTS.pause()" class="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg cursor-pointer">⏸ Pause</button>
      <button id="tts-btn-resume" onclick="eduzoneNeuralTTS.resume()" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg cursor-pointer">⏯ Resume</button>
      <button id="tts-btn-stop" onclick="eduzoneNeuralTTS.stop()" class="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg cursor-pointer">⏹ Stop</button>
      <button id="tts-btn-replay" onclick="eduzoneNeuralTTS.replay()" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold rounded-lg cursor-pointer">↺ Replay</button>
      <button id="tts-btn-prev" onclick="eduzoneNeuralTTS.prev()" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold rounded-lg cursor-pointer">⏮ Previous</button>
      <button id="tts-btn-next" onclick="eduzoneNeuralTTS.next()" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold rounded-lg cursor-pointer">⏭ Next</button>

      <div class="ml-auto flex items-center gap-1.5">
        <span class="text-[11px] text-slate-400">Kecepatan:</span>
        <select id="tts-rate-select" onchange="eduzoneNeuralTTS.setRate(this.value)" class="px-2 py-1 text-xs font-bold rounded-lg border border-slate-700 bg-slate-800 text-slate-100 outline-none cursor-pointer">
          <option value="0.75">0.75x</option>
          <option value="1.0" selected>1.0x</option>
          <option value="1.25">1.25x</option>
          <option value="1.5">1.5x</option>
        </select>
      </div>
    </div>

    <!-- Progress Seek & Volume -->
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
      <div class="sm:col-span-8 flex items-center gap-2">
        <span id="tts-clock" class="text-[11px] font-mono text-slate-300 whitespace-nowrap">00:00 / 00:00</span>
        <input id="tts-seek-slider" type="range" min="0" max="100" step="0.5" value="0" oninput="eduzoneNeuralTTS.seekPercent(this.value)" class="w-full accent-indigo-400 cursor-pointer" />
      </div>
      <div class="sm:col-span-4 flex items-center gap-2">
        <span class="text-[11px] text-slate-300">🔊 Volume</span>
        <input id="tts-volume-slider" type="range" min="0" max="1" step="0.05" value="1" oninput="eduzoneNeuralTTS.setVolume(this.value)" class="w-full accent-emerald-400 cursor-pointer" />
      </div>
    </div>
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

<script type="module">
  // Default Visual 3D: EduZone 3D Animated Illustration Engine (Three.js PBR + Visualizer Audio Narator Studio AI)
  const eduzone3DEngine = (function () {
    let speaking = false;
    let cameraMode = 'hero';


    function makeWoodTexture(THREE, baseHex, grainHex) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = grainHex;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 2;
      for (let y = 14; y < 256; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 32; x <= 256; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.05 + y) * 2.5);
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
      return tex;
    }

    function makePaperTexture(THREE, bgHex) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 192;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bgHex; ctx.fillRect(0, 0, 256, 192);
      ctx.strokeStyle = 'rgba(148,163,184,0.55)'; ctx.lineWidth = 2;
      for (let y = 26; y < 176; y += 20) {
        ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(238, y); ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function makeWindowTexture(THREE) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#93c5fd'); g.addColorStop(0.55, '#dbeafe'); g.addColorStop(1, '#fef3c7');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    async function loadThreeBundle() {
      try {
        const [THREE, orbitMod, envMod] = await Promise.all([
          import('https://esm.sh/three@0.187.0'),
          import('https://esm.sh/three@0.187.0/examples/jsm/controls/OrbitControls.js'),
          import('https://esm.sh/three@0.187.0/examples/jsm/environments/RoomEnvironment.js'),
        ]);
        return { THREE, OrbitControls: orbitMod.OrbitControls, RoomEnvironment: envMod.RoomEnvironment };
      } catch {
        const THREE = await import('https://unpkg.com/three@0.187.0/build/three.module.js');
        return { THREE, OrbitControls: null, RoomEnvironment: null };
      }
    }

    async function boot() {
      const stage = document.getElementById('eduzone-3d-stage');
      const statusEl = document.getElementById('eduzone-3d-status');
      if (!stage) return;
      try {
        const { THREE, OrbitControls, RoomEnvironment } = await loadThreeBundle();
        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#1e293b');
        scene.fog = new THREE.FogExp2('#334155', 0.02);
        const w = stage.clientWidth || 640;
        const h = stage.clientHeight || 288;
        const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 60);
        camera.position.set(0, 1.48, 4.05);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(w, h);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.96;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        stage.appendChild(renderer.domElement);

        if (RoomEnvironment) {
          const pmrem = new THREE.PMREMGenerator(renderer);
          const env = new RoomEnvironment();
          scene.environment = pmrem.fromScene(env, 0.04).texture;
          scene.environmentIntensity = 0.55;
          env.dispose();
          pmrem.dispose();
        }

        const controls = OrbitControls ? new OrbitControls(camera, renderer.domElement) : null;
        if (controls) {
          controls.target.set(0, 1.02, 0.45);
          controls.enablePan = false;
          controls.enableDamping = true;
          controls.minDistance = 2.4;
          controls.maxDistance = 10.5;
          controls.maxPolarAngle = Math.PI / 2 - 0.05;
        }

        scene.add(new THREE.HemisphereLight('#93c5fd', '#7c4a2d', 0.7));
        const sun = new THREE.DirectionalLight('#fffbeb', 1.45);
        sun.position.set(4.5, 7.5, 4.5);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        scene.add(sun);
        const warmFill = new THREE.PointLight('#fed7aa', 2.2, 10, 1.5);
        warmFill.position.set(0, 1.85, 2.8);
        scene.add(warmFill);

        // Lantai & dinding ruang kelas hangat
        const floor = new THREE.Mesh(
          new THREE.CylinderGeometry(6.8, 7.2, 0.5, 40),
          new THREE.MeshStandardMaterial({ map: makeWoodTexture(THREE, '#8f5429', '#5e3214'), roughness: 0.65 })
        );
        floor.position.y = -0.25; floor.receiveShadow = true; scene.add(floor);

        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(11.5, 4.6, 0.24),
          new THREE.MeshStandardMaterial({ color: '#2c3849', roughness: 0.88 })
        );
        wall.position.set(0, 2.25, -3.55); scene.add(wall);

        const winMat = new THREE.MeshBasicMaterial({ map: makeWindowTexture(THREE) });
        const mullMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });
        [-2.35, 0, 2.35].forEach((wx) => {
          const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.4), winMat);
          pane.position.set(wx, 2.35, -3.4); scene.add(pane);
          const mv = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.45, 0.06), mullMat);
          mv.position.set(wx, 2.35, -3.37); scene.add(mv);
        });

        const beamMat = new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        [[-0.8, -0.22], [0.2, -0.14], [1.2, -0.2]].forEach(([bx, rz]) => {
          const beam = new THREE.Mesh(new THREE.ConeGeometry(1.1, 5.0, 14, 1, true), beamMat);
          beam.position.set(bx, 2.05, -0.95); beam.rotation.z = rz; beam.rotation.x = 0.35;
          scene.add(beam);
        });

        // Meja kayu depan + kertas kuning, lembar putih & buku merah
        const deskMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(THREE, '#cf8a49', '#945624'), roughness: 0.58 });
        const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#5a3114', roughness: 0.75 });
        const desk = new THREE.Group();
        desk.position.set(0, 0, 1.48);
        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.09, 0.82), deskMat);
        deskTop.position.y = 0.5; deskTop.castShadow = true; deskTop.receiveShadow = true; desk.add(deskTop);
        const deskMod = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.44, 0.08), darkWoodMat);
        deskMod.position.set(0, 0.22, -0.24); desk.add(deskMod);
        const yPad = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.014, 0.5), new THREE.MeshStandardMaterial({ map: makePaperTexture(THREE, '#fef08a'), roughness: 0.75 }));
        yPad.position.set(-0.08, 0.553, 0.02); desk.add(yPad);
        const wPad = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.014, 0.52), new THREE.MeshStandardMaterial({ map: makePaperTexture(THREE, '#ffffff'), roughness: 0.75 }));
        wPad.position.set(-1.32, 0.553, 0.04); desk.add(wPad);
        const rBook = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.028, 0.46), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.48 }));
        rBook.position.set(1.0, 0.56, 0.03); rBook.rotation.y = -0.14; desk.add(rBook);
        scene.add(desk);

        // Lampion bokeh warna-warni di bagian atas kelas
        const lanternCols = ['#f97316', '#facc15', '#34d399', '#fb7185', '#38bdf8', '#fde047'];
        const lanterns = lanternCols.map((col, idx) => {
          const lg = new THREE.Group();
          lg.position.set(-2.9 + idx * 1.15, 2.45 + (idx % 3) * 0.35, -1.95 - (idx % 2) * 0.45);
          lg.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.1 })));
          lg.add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })));
          scene.add(lg);
          return { lg, baseY: lg.position.y, phase: idx };
        });

        // Visualizer Audio Pod Narator Studio AI di meja kayu
        const narratorPod = new THREE.Group();
        narratorPod.position.set(0, 0.56, 1.48);
        const podBase = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.52, 0.12, 32),
          new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.45 })
        );
        podBase.position.y = 0.06; podBase.castShadow = true; narratorPod.add(podBase);
        const podOrbMat = new THREE.MeshPhysicalMaterial({
          color: '#6366f1',
          emissive: '#4f46e5',
          emissiveIntensity: 0.45,
          roughness: 0.18,
          clearcoat: 0.95,
        });
        const podOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 20), podOrbMat);
        podOrb.position.y = 0.42; podOrb.castShadow = true; narratorPod.add(podOrb);
        const waveRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.36, 0.028, 12, 36),
          new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.7, roughness: 0.25 })
        );
        waveRing.rotation.x = Math.PI / 2; waveRing.position.y = 0.42; narratorPod.add(waveRing);
        const eqBars = [-0.28, -0.14, 0, 0.14, 0.28].map((bx, idx) => {
          const bar = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.035, 0.18, 6, 10),
            new THREE.MeshStandardMaterial({ color: '#a5b4fc', emissive: '#818cf8', emissiveIntensity: 0.45, roughness: 0.28 })
          );
          bar.position.set(bx, 0.22, 0.28);
          narratorPod.add(bar);
          return { bar, phase: idx * 0.85 };
        });
        scene.add(narratorPod);

        if (statusEl) statusEl.textContent = 'Ruang Kelas 3D Aktif • Visualizer Narator Studio AI (Three.js PBR Lokal)';

        const startMs = performance.now();
        function animate() {
          requestAnimationFrame(animate);
          const t = (performance.now() - startMs) / 1000;
          lanterns.forEach((it) => { it.lg.position.y = it.baseY + Math.sin(t + it.phase) * 0.05; });
          podOrb.position.y = 0.42 + Math.sin(t * 2.1) * 0.025;
          podOrb.scale.setScalar(speaking ? 1 + Math.abs(Math.sin(t * 9)) * 0.14 : 1);
          podOrbMat.emissiveIntensity = speaking ? 0.95 : 0.45;
          waveRing.scale.setScalar(speaking ? 1 + Math.abs(Math.sin(t * 7)) * 0.22 : 1);
          waveRing.rotation.z = t * (speaking ? 1.4 : 0.35);
          eqBars.forEach((item) => {
            const amp = speaking ? 0.8 + Math.abs(Math.sin(t * 11 + item.phase)) * 1.45 : 0.45 + Math.abs(Math.sin(t * 2 + item.phase)) * 0.25;
            item.bar.scale.set(1, amp, 1);
          });

          let targetPos = new THREE.Vector3(0, 1.48, 4.05);
          let lookAtTarget = new THREE.Vector3(0, 1.02, 0.45);
          if (cameraMode === 'closeup') {
            targetPos = new THREE.Vector3(0.35, 1.38, 2.85);
            lookAtTarget = new THREE.Vector3(0, 1.08, 0.92);
          } else if (cameraMode === 'wide') {
            targetPos = new THREE.Vector3(-3.2, 2.75, 4.8);
            lookAtTarget = new THREE.Vector3(0, 0.95, -0.2);
          }
          if (controls && cameraMode === 'hero') {
            controls.update();
          } else {
            camera.position.lerp(targetPos, 0.06);
            camera.lookAt(lookAtTarget);
          }
          renderer.render(scene, camera);
        }
        animate();
      } catch {
        if (statusEl) {
          statusEl.textContent = 'WebGL 3D tidak tersedia pada perangkat/pratinjau ini. Aktifkan akselerasi hardware browser untuk menampilkan Ruang Kelas 3D PixarArt.';
        }
      }
    }

    window.addEventListener('DOMContentLoaded', boot);
    return {
      setSpeaking: (val) => { speaking = Boolean(val); },
      setCamera: (mode) => {
        cameraMode = mode === 'closeup' || mode === 'wide' ? mode : 'hero';
      },
    };
  })();

  window.eduzone3DEngine = eduzone3DEngine;
</script>

<script>
  // Controller Default TTS EduZone: Studio AI Gemini Neural Free Tier (/api/tts) + Bridge Lintas Domain + 7 Kontrol
  const eduzoneNeuralTTS = (function () {
    const DEFAULT_API_BASE = '${cleanOrigin}';
    const BRIDGE_BASE_STORAGE = 'eduzone_canvas_bridge_base_v1';
    const BRIDGE_TOKEN_STORAGE = 'eduzone_canvas_bridge_token_v1';

    let engine = 'studio_ai';
    let model = 'gemini-3.8-flash-lite-tts';
    let expressionLevel = 'natural';
    let currentIndex = 0;
    let sentences = [];
    let ranges = [];
    let rate = 1.0;
    let volume = 1.0;
    let voiceName = 'Kore';
    let isPaused = false;
    let isPlaying = false;
    let currentAudio = null;
    let abortController = null;
    let activeUtterance = null;
    let pendingTimer = null;
    const audioCache = new Map();
    const EN_HINTS = new Set(['ecosystem', 'science', 'learning', 'active', 'carnivore', 'herbivore', 'producer', 'consumer', 'water', 'cycle', 'energy', 'food', 'chain', 'english', 'hello', 'the', 'and', 'of', 'in', 'is']);

    function getBridgeApiBase() {
      try {
        const stored = window.sessionStorage.getItem(BRIDGE_BASE_STORAGE) || '';
        return (window.EDUZONE_API_BASE || stored || DEFAULT_API_BASE || '').trim().replace(/\\/+$/, '');
      } catch {
        return (window.EDUZONE_API_BASE || DEFAULT_API_BASE || '').trim().replace(/\\/+$/, '');
      }
    }

    function getBridgeToken() {
      try {
        return (window.EDUZONE_AUTH_TOKEN || window.sessionStorage.getItem(BRIDGE_TOKEN_STORAGE) || '').trim();
      } catch {
        return (window.EDUZONE_AUTH_TOKEN || '').trim();
      }
    }

    function hydrateBridgeInputs() {
      const baseInput = document.getElementById('tts-bridge-base');
      const tokenInput = document.getElementById('tts-bridge-token');
      if (baseInput) baseInput.value = getBridgeApiBase();
      if (tokenInput) tokenInput.value = getBridgeToken();
    }

    function formatClock(sec) {
      if (!Number.isFinite(sec) || sec < 0) return '00:00';
      const s = Math.floor(sec);
      return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }

    function updateClockAndSeek(cur, dur) {
      const clock = document.getElementById('tts-clock');
      const slider = document.getElementById('tts-seek-slider');
      if (clock) clock.textContent = formatClock(cur) + ' / ' + formatClock(dur);
      if (slider && Number.isFinite(dur) && dur > 0) {
        slider.value = String((cur / dur) * 100);
      }
    }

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
      currentIndex = Math.max(0, Math.min(index, Math.max(0, sentences.length - 1)));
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

    function notify3DSpeaking(active) {
      if (window.eduzone3DEngine && typeof window.eduzone3DEngine.setSpeaking === 'function') {
        window.eduzone3DEngine.setSpeaking(active);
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
        updateStatus('Selesai membacakan materi (Mode Browser Manual).');
        return;
      }
      currentIndex = idx;
      highlightAt(idx);
      notify3DSpeaking(true);
      const rawText = (sentences[idx].innerText || '').replace(/<[^>]+>/g, ' ').trim();
      const segments = splitBilingualSegments(rawText);
      const seg = segments[segIdx] || segments[0];
      const utterance = new SpeechSynthesisUtterance(seg.text);
      activeUtterance = utterance;
      const bestVoice = pickBestBrowserVoice(seg.lang);
      utterance.lang = (bestVoice && normalizeLang(bestVoice.lang)) || seg.lang;
      if (bestVoice) utterance.voice = bestVoice;
      utterance.rate = rate;
      utterance.volume = volume;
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
      updateStatus('Membacakan bagian ' + (idx + 1) + ' dari ' + sentences.length + ' (Mode Browser Manual)...');
      window.speechSynthesis.speak(utterance);
    }

    function splitTtsChunks(rawText, maxChars = 1800) {
      const clean = (rawText || '').replace(/\\s+/g, ' ').trim();
      if (!clean) return [];
      if (clean.length <= maxChars) return [clean];
      const parts = clean.match(/[^.!?]+(?:[.!?]+|$)/g) || [clean];
      const out = [];
      let cur = '';
      for (const s of parts) {
        const piece = s.trim();
        if (!piece) continue;
        if (!cur) cur = piece.slice(0, maxChars);
        else if (cur.length + 1 + piece.length <= maxChars) cur += ' ' + piece;
        else { out.push(cur); cur = piece.slice(0, maxChars); }
      }
      if (cur) out.push(cur);
      return out;
    }

    function mergeWavUint8Arrays(chunks) {
      if (chunks.length <= 1) return chunks[0] || new Uint8Array(0);
      const pcms = chunks.map((b) => (b.length > 44 ? b.subarray(44) : b));
      const totalPcm = pcms.reduce((s, p) => s + p.byteLength, 0);
      const out = new Uint8Array(44 + totalPcm);
      out.set(chunks[0].subarray(0, 44), 0);
      const dv = new DataView(out.buffer);
      dv.setUint32(4, 36 + totalPcm, true);
      dv.setUint32(40, totalPcm, true);
      let pos = 44;
      for (const p of pcms) { out.set(p, pos); pos += p.byteLength; }
      return out;
    }

    async function fetchStudioAudio(fullText, signal) {
      const cacheKey = model + '::' + voiceName + '::' + expressionLevel + '::' + fullText;
      if (audioCache.has(cacheKey)) {
        return audioCache.get(cacheKey);
      }
      const apiBase = getBridgeApiBase();
      const token = getBridgeToken();
      const isCrossOrigin = Boolean(apiBase && apiBase !== window.location.origin);
      if (isCrossOrigin && !token) {
        const panel = document.getElementById('tts-bridge-panel');
        if (panel) panel.open = true;
      }
      if (apiBase && (apiBase.includes('ais-dev-') || apiBase.includes('localhost'))) {
        if (window.location.origin !== apiBase) {
          throw new Error('URL Server masih alamat privat (' + apiBase + '). Ganti dengan URL publik Vercel di panel Bridge Koneksi Studio AI.');
        }
      }
      const headers = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (token) {
        headers['Authorization'] = 'Bearer ' + token;
      }
      const chunks = splitTtsChunks(fullText, 1800);
      const wavBuffers = [];
      for (let i = 0; i < chunks.length; i++) {
        if (chunks.length > 1) {
          updateStatus('Menghubungi Studio AI Gemini Neural (' + model + ') bagian ' + (i + 1) + '/' + chunks.length + '...');
        }
        const bodyPayload = JSON.stringify({
          text: chunks[i],
          voiceName,
          model,
          styleKey: 'studio_narrator',
          expressionLevel,
          language: 'id-ID',
          responseFormat: 'binary',
        });
        const fetchOptions = isCrossOrigin
          ? { method: 'POST', credentials: 'omit', headers, signal, body: bodyPayload }
          : { method: 'POST', credentials: 'include', headers, signal, body: bodyPayload };

        const res = await fetch(apiBase + '/api/tts', fetchOptions);
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          if (res.status === 401) {
            const panel = document.getElementById('tts-bridge-panel');
            if (panel) panel.open = true;
            throw new Error('Autentikasi Bridge diperlukan (401). Tempel Token Sesi Guru pada panel Bridge Koneksi Studio AI lalu klik Simpan.');
          }
          throw new Error(errJson.error || 'Sesi/Kuota Free Tier tidak tersedia (HTTP ' + res.status + ').');
        }
        const contentType = res.headers.get('content-type') || '';
        if (contentType.startsWith('audio/')) {
          wavBuffers.push(new Uint8Array(await res.arrayBuffer()));
        } else {
          const data = await res.json();
          if (!data.audioBase64) throw new Error(data.error || 'Gagal menghasilkan audio Gemini Neural.');
          const bin = atob(data.audioBase64);
          const arr = new Uint8Array(bin.length);
          for (let b = 0; b < bin.length; b++) arr[b] = bin.charCodeAt(b);
          wavBuffers.push(arr);
        }
      }
      const combined = mergeWavUint8Arrays(wavBuffers);
      const objectUrl = URL.createObjectURL(new Blob([combined], { type: 'audio/wav' }));
      audioCache.set(cacheKey, objectUrl);
      return objectUrl;
    }

    async function speakAllSentencesStudio(startIdx = 0) {
      const fullText = sentences.map((el) => el.innerText.trim()).filter(Boolean).join(' ');
      if (!fullText) return;

      highlightAt(startIdx);
      updateStatus('Menghubungi Studio AI Gemini Neural TTS Free Tier (' + model + ')...');

      if (abortController) abortController.abort();
      abortController = new AbortController();

      try {
        const audioSrc = await fetchStudioAudio(fullText, abortController.signal);
        if (!isPlaying || isPaused) return;

        const audio = new Audio(audioSrc);
        audio.playbackRate = rate;
        audio.preservesPitch = true;
        audio.volume = volume;
        currentAudio = audio;

        audio.ontimeupdate = function () {
          if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
          updateClockAndSeek(audio.currentTime, audio.duration);
          if (!isPlaying || isPaused) return;
          const progress = audio.currentTime / audio.duration;
          const activeIdx = ranges.findIndex((r, i) => progress < r.endRatio || i === ranges.length - 1);
          if (activeIdx >= 0) {
            highlightAt(activeIdx);
            updateStatus('Studio AI Gemini Neural — bagian ' + (activeIdx + 1) + ' dari ' + sentences.length + '...');
          }
        };

        audio.onloadedmetadata = function () {
          if (Number.isFinite(audio.duration)) {
            if (startIdx > 0 && ranges[startIdx]) {
              audio.currentTime = ranges[startIdx].startRatio * audio.duration;
            }
            updateClockAndSeek(audio.currentTime, audio.duration);
          }
        };

        audio.onended = function () {
          stop(false);
          updateStatus('Selesai membacakan materi (Studio AI Gemini Neural Free Tier).');
        };

        audio.onerror = function () {
          updateStatus('Gagal memutar file audio WAV.');
          stop(false);
        };

        notify3DSpeaking(true);
        await audio.play();
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        updateStatus('Studio AI Belum Terhubung / Kuota: ' + (err && err.message ? err.message : 'Periksa Bridge Koneksi Studio AI lalu klik Play.'));
        stop(false);
      }
    }

    function playFrom(idx) {
      stop(false);
      initSentences();
      if (sentences.length === 0) return;
      isPlaying = true;
      isPaused = false;
      currentIndex = Math.max(0, Math.min(idx, sentences.length - 1));
      if (engine === 'free_browser') {
        pendingTimer = setTimeout(() => speakFreeBrowser(currentIndex, 0), 35);
      } else {
        speakAllSentencesStudio(currentIndex);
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
      notify3DSpeaking(false);
      clearHighlights();
      updateClockAndSeek(0, 0);
      if (resetStatus) updateStatus('Audio dihentikan.');
    }

    initSentences();
    hydrateBridgeInputs();
    if (getBridgeApiBase() && getBridgeApiBase() !== window.location.origin && !getBridgeToken()) {
      const panel = document.getElementById('tts-bridge-panel');
      if (panel) panel.open = true;
    }

    return {
      saveBridgeConfig: function () {
        const baseInput = document.getElementById('tts-bridge-base');
        const tokenInput = document.getElementById('tts-bridge-token');
        const nextBase = (baseInput && baseInput.value ? baseInput.value : '').trim().replace(/\\/+$/, '');
        const nextToken = (tokenInput && tokenInput.value ? tokenInput.value : '').trim();
        try {
          if (nextBase) window.sessionStorage.setItem(BRIDGE_BASE_STORAGE, nextBase);
          else window.sessionStorage.removeItem(BRIDGE_BASE_STORAGE);
          if (nextToken) window.sessionStorage.setItem(BRIDGE_TOKEN_STORAGE, nextToken);
          else window.sessionStorage.removeItem(BRIDGE_TOKEN_STORAGE);
        } catch {}
        updateStatus('Konfigurasi Bridge Studio AI tersimpan. Klik Play untuk mendengar Gemini Neural TTS.');
      },
      play: function () {
        if (isPaused) { this.resume(); return; }
        playFrom(0);
      },
      pause: function () {
        if (!isPlaying || isPaused) return;
        if (engine === 'free_browser' && 'speechSynthesis' in window) {
          window.speechSynthesis.pause(); isPaused = true; notify3DSpeaking(false); updateStatus('Audio dijeda.'); return;
        }
        if (currentAudio) {
          currentAudio.pause(); isPaused = true; notify3DSpeaking(false); updateStatus('Audio dijeda.');
        }
      },
      resume: function () {
        if (!isPaused) return;
        if (engine === 'free_browser' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
          window.speechSynthesis.resume(); isPaused = false; isPlaying = true; notify3DSpeaking(true); updateStatus('Melanjutkan narasi...'); return;
        }
        if (currentAudio) {
          currentAudio.playbackRate = rate; currentAudio.preservesPitch = true; currentAudio.volume = volume;
          currentAudio.play(); isPaused = false; isPlaying = true; notify3DSpeaking(true); updateStatus('Melanjutkan narasi Gemini Neural...');
        }
      },
      stop: function () { stop(true); },
      replay: function () { playFrom(0); },
      prev: function () { playFrom(Math.max(0, currentIndex - 1)); },
      next: function () { playFrom(Math.min(Math.max(0, sentences.length - 1), currentIndex + 1)); },
      seekPercent: function (pct) {
        if (currentAudio && Number.isFinite(currentAudio.duration) && currentAudio.duration > 0) {
          currentAudio.currentTime = (Math.max(0, Math.min(100, Number(pct))) / 100) * currentAudio.duration;
        }
      },
      setVolume: function (v) {
        volume = Math.max(0, Math.min(1, parseFloat(v) || 1.0));
        if (currentAudio) currentAudio.volume = volume;
      },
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
        updateStatus(engine === 'studio_ai' ? 'Mode Studio AI Gemini Neural Free Tier aktif (' + model + ').' : 'Mode Cadangan Browser Manual aktif.');
      },
      setModel: function (nextModel) {
        model = nextModel === 'gemini-3.8-flash-tts' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
        updateStatus('Model TTS Free Tier dipilih: ' + model);
      },
      setVoice: function (newVoice) {
        voiceName = newVoice || 'Kore';
        if (engine === 'studio_ai' && isPlaying) playFrom(0);
      },
      setExpression: function (nextExpr) {
        expressionLevel = nextExpr || 'natural';
        updateStatus('Ekspresi suara disetel: ' + expressionLevel);
      },
    };
  })();

  window.eduzoneNeuralTTS = eduzoneNeuralTTS;
  window.addEventListener('beforeunload', () => eduzoneNeuralTTS.stop());
</script>

<!-- ========================================================
     CONTOH BACKEND EXPRESS 100% FREE TIER (/api/tts)
     TANPA API BERBAYAR / TANPA CLOUD BILLING
     ========================================================
import { GoogleGenAI } from '@google/genai';

const ttsAi = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, apiVersion: 'v1beta' });
const ALLOWED_FREE_TTS = new Set(['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts']);

app.post('/api/tts', async (req, res) => {
  const { text, voiceName = 'Kore', model = 'gemini-3.8-flash-lite-tts', responseFormat } = req.body;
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
          style: 'Speak in warm, friendly Indonesian elementary school teacher voice with crisp articulation, natural comma/period pauses, and encouraging intonation. Avoid robotic cadence.',
        },
      }],
    }],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
    },
  });
  const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (responseFormat === 'binary' && audioBase64) {
    res.setHeader('Content-Type', 'audio/wav');
    return res.send(Buffer.from(audioBase64, 'base64'));
  }
  res.json({ audioBase64, mimeType: 'audio/wav', model });
});
======================================================== -->`;
}
