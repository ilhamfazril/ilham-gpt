import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicPageFooter, PublicPageHeader } from '@/components/PublicPageHeader';

export const metadata: Metadata = {
  title: 'Fitur & Kemampuan Unggulan',
  description:
    'Pelajari kemampuan analisis data CSV/Excel otomatis, grafik HD di Panel Canvas interaktif, foto & kamera, dikte suara, buat & edit dokumen PDF/Word/Excel, dan AI Coding di IlhamGPT.',
  alternates: { canonical: '/fitur' },
};

const capabilities = [
  {
    index: '01',
    title: 'Analisis Data Canggih & Panel Canvas',
    summary:
      'Unggah berkas CSV, Excel (.xlsx), atau JSON untuk menghitung statistik deskriptif otomatis (rata-rata, median, nilai minimum/maksimum, deteksi null) dan menghasilkan grafik interaktif (Batang, Garis, Area, Donat) yang dapat diunduh sebagai gambar PNG HD maupun vektor SVG di Panel Canvas.',
    meta: 'CSV, XLSX, JSON · Grafik PNG HD & SVG · Ekspor Laporan',
  },
  {
    index: '02',
    title: 'Multimodal Foto, Kamera & Input Suara',
    summary:
      'Unggah foto dari galeri atau ambil gambar langsung lewat kamera ponsel untuk membaca catatan, soal, tabel, atau dokumen cetak. Dilengkapi pula tombol mikrofon untuk dikte suara cepat serta pemutar suara (Baca Jawaban) agar nyaman diakses dari perangkat apa saja.',
    meta: 'Upload Foto · Kamera Langsung · Dikte & Baca Suara',
  },
  {
    index: '03',
    title: 'Buat & Edit Dokumen serta AI Coding',
    summary:
      'Susun, sunting, rapikan, dan urutkan dokumen maupun spreadsheet langsung ke PDF (.pdf), Word (.docx), Excel (.xlsx), CSV, dan Markdown di Panel Canvas. Mode AI Coding membantu penulisan kode multi-bahasa beserta diagnosis error dan panduan perbaikan langkah demi langkah.',
    meta: 'PDF, Word (.docx), Excel (.xlsx) · Multi-Bahasa Kode · Debugging Terpandu',
  },
  {
    index: '04',
    title: 'Riset Web Bersumber & Bahasa Nusantara',
    summary:
      'Riset Web menghubungkan percakapan ke penelusuran internet terkini lengkap dengan tautan rujukan terverifikasi. Antarmuka berbahasa Indonesia yang jernih mendukung penuh bahasa daerah Nusantara (Jawa, Sunda, Minangkabau, Bali, Batak, Bugis, dan lainnya) hingga bahasa global.',
    meta: 'Pencarian Terkini · Tautan Sumber · Bahasa Daerah & Global',
  },
  {
    index: '05',
    title: 'Penalaran Fleksibel, Mode Tamu & Sinkronisasi Akun',
    summary:
      'Pilih kedalaman jawaban Cepat untuk kebutuhan instan atau Mendalam untuk analisis dan pemrograman kompleks. Gunakan langsung tanpa login lewat Mode Tamu, atau masuk dengan akun Google agar riwayat percakapan dan dataset tersinkronisasi aman.',
    meta: 'Cepat & Mendalam · Mode Tamu · Sinkronisasi Akun Google',
  },
];

export default function FiturPage() {
  return (
    <div className="min-h-screen bg-white text-[#1f1f1f] dark:bg-[#131314] dark:text-[#e3e3e3]">
      <PublicPageHeader activePage="fitur" />

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="space-y-4 border-b border-slate-200 pb-12 dark:border-[#2e3033]">
          <p className="text-xs font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
            Arsitektur & Kemampuan Platform
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl text-balance">
            Ruang kerja AI yang dirancang untuk produktivitas nyata di ponsel dan komputer.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
            IlhamGPT memadukan percakapan cepat, pembacaan foto dan suara, serta ruang kerja
            split-screen Panel Canvas untuk eksplorasi tabel, grafik interaktif, dokumen kantor,
            dan pemrograman.
          </p>
        </div>

        <section className="divide-y divide-slate-200 dark:divide-[#2e3033]">
          {capabilities.map((item) => (
            <article key={item.index} className="grid gap-4 py-10 md:grid-cols-12">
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
            Siap mencoba langsung? Pelajari panduan singkat atau mulai percakapan pertama Anda.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/panduan"
              className="inline-flex min-h-[42px] items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors whitespace-nowrap shrink-0"
            >
              Baca Panduan
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[42px] items-center rounded-full bg-[#1a73e8] px-5 py-2 text-xs font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] transition-colors whitespace-nowrap shrink-0"
            >
              Mulai di IlhamGPT
            </Link>
          </div>
        </div>
      </main>

      <PublicPageFooter />
    </div>
  );
}
