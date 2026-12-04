import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Panduan Penggunaan & Prompt Analisis Data',
  description:
    'Panduan lengkap menggunakan IlhamGPT untuk mengolah file CSV/Excel, membuat & mengedit PDF/Word/Excel, bertanya dalam bahasa daerah Nusantara, dan riset web dengan sitasi.',
  alternates: { canonical: '/panduan' },
};

const guides = [
  {
    step: '01',
    heading: 'Memilih Alat Kerja yang Tepat',
    body: 'Gunakan mode Otomatis untuk diskusi cerdas harian, Riset Web untuk pencarian informasi terbaru beserta tautan sumber, Analisis Data & Grafik untuk mengolah dataset CSV/Excel/JSON ke grafik Canvas, Buat & Edit Dokumen untuk menyusun, mengedit, atau merapikan file PDF, Word (.docx), dan Excel (.xlsx), serta AI Coding untuk pemrograman serta diagnosis error langkah demi langkah.',
  },
  {
    step: '02',
    heading: 'Mengunggah Dokumen, Dataset & Panel Canvas',
    body: 'Klik tombol + atau seret file CSV, Excel (.xlsx), Word (.docx), PDF, atau JSON ke kolom input. IlhamGPT otomatis memproses isi dokumen atau menghitung statistik tiap kolom dan menyiapkan tab Visualisasi, Tabel Data (pencarian, pengurutan, ekspor Excel/PDF/CSV), serta ekspor dokumen ke PDF, Word (.docx), dan Markdown.',
  },
  {
    step: '03',
    heading: 'Mengunduh Grafik & Dokumen Siap Pakai',
    body: 'Pada tab Visualisasi di Panel Canvas, pilih jenis grafik (Batang, Garis, Area, atau Donat) lalu unduh dalam format gambar PNG berkualitas tinggi atau vektor SVG yang tampil seragam lengkap dengan judul dan legenda. Pada tab Tabel Data atau Kode & Dokumen, unduh hasil dalam format PDF, Word (.docx), Excel (.xlsx), CSV, atau Markdown.',
  },
  {
    step: '04',
    heading: 'Menyinkronkan Riwayat ke Cloud SQL dengan Akun Google',
    body: 'Masuk dengan akun Google untuk menyimpan riwayat percakapan dan dataset yang telah dianalisis secara persisten di database PostgreSQL.',
  },
];

export default function PanduanPage() {
  return (
    <div className="min-h-screen bg-white text-[#1f1f1f] dark:bg-[#131314] dark:text-[#e3e3e3]">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 border-b border-slate-200 px-6 py-4 dark:border-[#2e3033]">
        <a
          href="/"
          className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
        >
          IlhamGPT
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-[#9aa0a6]">
          <a
            href="/"
            className="hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] transition-colors whitespace-nowrap shrink-0"
          >
            Workspace Chat
          </a>
          <a
            href="/fitur"
            className="hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] transition-colors whitespace-nowrap shrink-0"
          >
            Fitur
          </a>
          <a
            href="/panduan"
            className="text-[#1f1f1f] dark:text-[#e3e3e3] underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Panduan
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <a
            href="/"
            className="rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors whitespace-nowrap shrink-0"
          >
            Buka Workspace
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-16">
        <div className="space-y-4 border-b border-slate-200 pb-10 dark:border-[#2e3033]">
          <p className="text-xs font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
            Dokumentasi Pengguna
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl text-balance">
            Panduan Praktis Memaksimalkan IlhamGPT
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
            Langkah singkat memanfaatkan ruang kerja percakapan, analisis dataset, pembuatan dokumen, dan AI Coding tanpa hambatan.
          </p>
        </div>

        <section className="divide-y divide-slate-200 dark:divide-[#2e3033]">
          {guides.map((g) => (
            <div key={g.step} className="py-8 space-y-2">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-slate-500 dark:text-[#9aa0a6] tabular-nums">
                  {g.step}.
                </span>
                <h2 className="font-display text-lg font-semibold">{g.heading}</h2>
              </div>
              <p className="pl-7 text-sm leading-relaxed text-slate-700 dark:text-[#c4c7c5]">
                {g.body}
              </p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
