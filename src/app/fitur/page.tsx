import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Fitur & Kemampuan Unggulan',
  description:
    'Pelajari kemampuan analisis data CSV/Excel otomatis, grafik HD di Panel Canvas interaktif, buat & edit dokumen PDF/Word/Excel, dan AI Coding di IlhamGPT.',
  alternates: { canonical: '/fitur' },
};

const capabilities = [
  {
    index: '01',
    title: 'Analisis Data Canggih & Panel Canvas',
    summary:
      'Unggah berkas CSV, Excel (.xlsx), atau JSON untuk menghitung statistik deskriptif otomatis (rata-rata, median, nilai minimum/maksimum, deteksi null) dan menghasilkan grafik interaktif yang dapat diunduh sebagai PNG HD maupun SVG seragam di Panel Canvas.',
    meta: 'CSV, XLSX, JSON · Grafik PNG HD & SVG · Ekspor Laporan',
  },
  {
    index: '02',
    title: 'Bahasa Indonesia, Daerah Nusantara & Global',
    summary:
      'Antarmuka berbahasa Indonesia yang jernih dengan kemampuan penalaran multibahasa penuh, mulai dari Bahasa Jawa, Sunda, Minangkabau, Bali, Batak, Bugis hingga bahasa bisnis internasional.',
    meta: 'Bahasa Daerah Nusantara · Bahasa Global · Konteks Budaya',
  },
  {
    index: '03',
    title: 'Riset Web dengan Sitasi Sumber',
    summary:
      'Alat Riset Web menghubungkan percakapan ke pencarian internet terkini untuk memverifikasi fakta, profil, berita terbaru, dan data pasar lengkap dengan tautan referensi.',
    meta: 'Pencarian Terkini · Verifikasi Fakta · Tautan Sumber',
  },
  {
    index: '04',
    title: 'Buat & Edit Dokumen serta AI Coding',
    summary:
      'Membuat, mengedit, merapikan, dan mengurutkan dokumen maupun spreadsheet langsung ke PDF (.pdf), Word (.docx), Excel (.xlsx), CSV, dan Markdown di Panel Canvas, serta AI Coding berfokus penuh dengan diagnosis error dan panduan step-by-step.',
    meta: 'PDF, Word (.docx), Excel (.xlsx) · Multi-Bahasa Kode · Antisipasi Error',
  },
];

export default function FiturPage() {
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
            className="text-[#1f1f1f] dark:text-[#e3e3e3] underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Fitur
          </a>
          <a
            href="/panduan"
            className="hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] transition-colors whitespace-nowrap shrink-0"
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
        <div className="space-y-4 border-b border-slate-200 pb-12 dark:border-[#2e3033]">
          <p className="text-xs font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
            Arsitektur & Kemampuan Platform
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl text-balance">
            Kecerdasan buatan yang dirancang untuk analisis data presisi dan keragaman bahasa.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
            IlhamGPT menggabungkan pengalaman diskusi cepat ala Gemini dengan ruang kerja
            split-screen untuk eksplorasi tabel, grafik interaktif, dan sinkronisasi riwayat
            berbasis PostgreSQL.
          </p>
        </div>

        <section className="divide-y divide-slate-200 dark:divide-[#2e3033]">
          {capabilities.map((item) => (
            <article key={item.index} className="py-10 grid gap-4 md:grid-cols-12">
              <div className="md:col-span-4">
                <span className="font-mono text-xs text-slate-500 dark:text-[#9aa0a6] tabular-nums">
                  {item.index}.
                </span>
                <h2 className="mt-1 font-display text-xl font-semibold tracking-tight">
                  {item.title}
                </h2>
              </div>
              <div className="md:col-span-8 space-y-3">
                <p className="text-sm leading-relaxed text-slate-700 dark:text-[#c4c7c5]">
                  {item.summary}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#9aa0a6]">{item.meta}</p>
              </div>
            </article>
          ))}
        </section>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-10 dark:border-[#2e3033]">
          <p className="text-sm text-slate-600 dark:text-[#9aa0a6]">
            Siap mencoba langsung? Unggah dataset pertama Anda atau mulai percakapan.
          </p>
          <a
            href="/"
            className="rounded-full bg-[#1a73e8] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] transition-colors whitespace-nowrap shrink-0"
          >
            Mulai di IlhamGPT
          </a>
        </div>
      </main>
    </div>
  );
}
