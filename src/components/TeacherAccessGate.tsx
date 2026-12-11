import React, { useState } from 'react';

export type TeacherGateMode =
  | 'checking'
  | 'env_configured'
  | 'claimed'
  | 'needs_setup'
  | 'vercel_env_required';

interface TeacherAccessGateProps {
  mode: TeacherGateMode;
  onAuthenticated: (token: string | null) => void;
}

export default function TeacherAccessGate({
  mode,
  onAuthenticated,
}: TeacherAccessGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    if (mode === 'needs_setup') {
      if (password.length < 6) {
        setErrorMsg('Kata sandi pribadi harus minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi kata sandi tidak cocok.');
        return;
      }
    } else if (!password) {
      setErrorMsg('Masukkan kata sandi akses guru terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const action = mode === 'needs_setup' ? 'setup' : 'login';
      const response = await fetch('/api/auth', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ action, password }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        authenticated?: boolean;
        token?: string;
        error?: string;
      };

      if (!response.ok || !data.authenticated) {
        setErrorMsg(
          data.error ||
            'Akses ditolak. Periksa kembali kata sandi pemilik aplikasi.',
        );
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(typeof data.token === 'string' ? data.token : null);
    } catch {
      setErrorMsg('Gagal menghubungi server autentikasi. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-panel rounded-2xl shadow-xl p-8 max-w-md w-full text-center space-y-3 border-t-4 border-t-indigo-600">
          <i
            className="fa-solid fa-shield-halved text-3xl text-indigo-600 animate-pulse"
            aria-hidden="true"
          ></i>
          <h1 className="text-lg font-bold text-gray-900">
            EduZone Personal Teacher Tool
          </h1>
          <p className="text-xs text-gray-600">
            Memeriksa sesi akses pribadi guru pemilik...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-8">
      <div className="glass-panel rounded-2xl shadow-2xl p-6 md:p-8 max-w-lg w-full border-t-4 border-t-indigo-600 space-y-5">
        <div className="flex items-center gap-4">
          <img
            src="/assets/aistudio/Logo_EduZone_6696d678.png"
            alt="Logo EduZone"
            className="w-14 h-14 rounded-xl shadow-md object-cover bg-slate-900 border border-indigo-200 shrink-0"
          />
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 mb-1">
              <i className="fa-solid fa-user-lock" aria-hidden="true"></i>
              Personal Teacher Tool • Single-User
            </span>
            <h1 className="text-xl md:text-2xl font-extrabold text-gray-900">
              EduZone MPI Generator
            </h1>
            <p className="text-xs text-gray-600">
              Created by: <strong>ANDRIAN, S.S.Gr.</strong>
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
          <p className="font-bold flex items-center gap-1.5">
            <i className="fa-solid fa-shield-halved text-emerald-700" aria-hidden="true"></i>
            Proteksi Akses Guru Pemilik (Free Tier Terkunci)
          </p>
          <p className="leading-relaxed">
            Seluruh API Gemini Free Tier (Materi, TTS Neural, dan Vektor) dilindungi kata sandi di server agar orang lain tidak dapat memakai kuota pribadi Anda.
          </p>
        </div>

        {mode === 'vercel_env_required' ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-2">
            <p className="font-bold">
              Konfigurasi Vercel Diperlukan Sebelum Digunakan
            </p>
            <p>
              Aplikasi terdeteksi berjalan di Vercel, tetapi variabel{' '}
              <code className="bg-amber-100 px-1 py-0.5 rounded font-bold">
                TEACHER_ACCESS_PASSWORD
              </code>{' '}
              belum diatur.
            </p>
            <ol className="list-decimal list-inside space-y-1">
              <li>
                Buka <strong>Vercel Dashboard &rarr; Project &rarr; Settings &rarr; Environment Variables</strong>.
              </li>
              <li>
                Tambahkan <code>TEACHER_ACCESS_PASSWORD</code> dan{' '}
                <code>GEMINI_API_KEY</code>.
              </li>
              <li>
                Klik <strong>Redeploy</strong> pada deployment terbaru Anda.
              </li>
            </ol>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'needs_setup' && (
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950">
                <strong>Aktivasi Pertama Kali:</strong> Buat kata sandi pribadi guru untuk mengunci penggunaan aplikasi dan API server ini. Untuk deployment Vercel, atur juga{' '}
                <code>TEACHER_ACCESS_PASSWORD</code> di Environment Variables Vercel.
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium"
              >
                {errorMsg}
              </div>
            )}

            <div>
              <label
                htmlFor="teacher-access-password"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                {mode === 'needs_setup'
                  ? 'Buat Kata Sandi Pribadi Guru (min. 6 karakter)'
                  : 'Kata Sandi Akses Guru Pemilik'}
              </label>
              <input
                id="teacher-access-password"
                type="password"
                autoComplete={mode === 'needs_setup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi pribadi Anda..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                required
              />
            </div>

            {mode === 'needs_setup' && (
              <div>
                <label
                  htmlFor="teacher-access-password-confirm"
                  className="block text-xs font-bold text-gray-700 mb-1.5"
                >
                  Ulangi Kata Sandi Pribadi Guru
                </label>
                <input
                  id="teacher-access-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                  required
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-sm shadow-md cursor-pointer flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
                  Memverifikasi Akses...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-unlock-keyhole" aria-hidden="true"></i>
                  {mode === 'needs_setup'
                    ? 'Simpan Kata Sandi & Buka Aplikasi'
                    : 'Buka EduZone MPI Generator'}
                </>
              )}
            </button>
          </form>
        )}

        <p className="text-[11px] text-center text-gray-500">
          Penggunaan pribadi (1 guru) &bull; Tanpa pendaftaran banyak akun &bull; Tanpa API berbayar
        </p>
      </div>
    </div>
  );
}
