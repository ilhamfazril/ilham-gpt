import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicPageFooter, PublicPageHeader } from '@/components/PublicPageHeader';

export const metadata: Metadata = {
  title: 'Panduan Penggunaan & Tips Praktis',
  description:
    'Panduan lengkap menggunakan IlhamGPT: memilih mode kerja dan kedalaman penalaran, mengunggah foto/kamera/dokumen, mengolah grafik Canvas, serta mengelola riwayat percakapan.',
  alternates: { canonical: '/panduan' },
};

const guides = [
  {
    step: '01',
    heading: 'Memilih Alat Kerja & Kedalaman Penalaran',
    body: 'Klik ikon alat di sebelah kiri kolom ketik untuk memilih mode: Otomatis (diskusi harian cerdas), Riset Web (pencarian info terbaru lengkap dengan tautan sumber), Analisis Data & Grafik (olah CSV/Excel/JSON ke grafik Canvas), Buat & Edit Dokumen (susun atau rapikan PDF, Word .docx, Excel .xlsx), atau AI Coding (pemrograman dan perbaikan error langkah demi langkah). Di sebelah kanan kolom ketik, pilih Cepat untuk respons instan atau Mendalam untuk tugas analisis, dokumen panjang, dan coding kompleks.',
  },
  {
    step: '02',
    heading: 'Mengunggah Foto, Kamera, Dokumen & Input Suara',
    body: 'Ketuk tombol + di kolom pesan untuk Upload Foto dari galeri, Ambil Kamera langsung dari ponsel, atau Upload File (CSV, Excel .xlsx, Word .docx, PDF, JSON). Di komputer, Anda juga bisa langsung menyeret dan menjatuhkan (drag & drop) file ke area chat. Tersedia pula tombol mikrofon untuk dikte suara, serta tombol Salin, Baca Suara, Edit Pertanyaan, dan Buat Ulang di bawah percakapan.',
  },
  {
    step: '03',
    heading: 'Mengelola Panel Canvas & Unduh Hasil Siap Pakai',
    body: 'Saat mengolah data, kode, atau dokumen, Panel Canvas otomatis terbuka di samping (atau ketuk tombol Canvas di bilah atas pada HP). Pada tab Visualisasi, pilih jenis grafik Batang, Garis, Area, atau Donat lalu unduh ke gambar PNG HD atau vektor SVG. Pada tab Tabel Data atau Kode & Dokumen, Anda bisa mencari/menyortir isi tabel lalu mengunduh ke format PDF, Word (.docx), Excel (.xlsx), CSV, atau Markdown.',
  },
  {
    step: '04',
    heading: 'Mode Tamu, Akun Google & Mengelola Riwayat Chat',
    body: 'IlhamGPT dapat langsung digunakan tanpa login lewat Mode Tamu (riwayat tersimpan di browser perangkat Anda), atau masuk menggunakan akun Google agar riwayat percakapan dan dataset tersinkronisasi aman di database cloud akun Anda. Di menu sidebar, Anda dapat mencari riwayat, mengekspor percakapan ke Markdown (.md), mengganti Mode Terang/Gelap, serta menghapus riwayat dengan cara menekan dan menahan (long-press) judul chat di HP atau klik kanan pada komputer.',
  },
];

export default function PanduanPage() {
  return (
    <div className="min-h-screen bg-white text-[#1f1f1f] dark:bg-[#131314] dark:text-[#e3e3e3]">
      <PublicPageHeader activePage="panduan" />

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="space-y-4 border-b border-slate-200 pb-10 dark:border-[#2e3033]">
          <p className="text-xs font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
            Dokumentasi Pengguna
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl text-balance">
            Panduan Praktis Memaksimalkan IlhamGPT
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
            Langkah ringkas memanfaatkan percakapan cerdas, kamera & dokumen, Panel Canvas, serta
            pengelolaan riwayat di ponsel maupun komputer.
          </p>
        </div>

        <section className="divide-y divide-slate-200 dark:divide-[#2e3033]">
          {guides.map((g) => (
            <div key={g.step} className="space-y-2 py-8">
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-10 dark:border-[#2e3033]">
          <p className="text-sm text-slate-600 dark:text-[#9aa0a6]">
            Ingin mengenal informasi rilis v1.0 dan pengembang platform ini?
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/tentang"
              className="inline-flex min-h-[42px] items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors whitespace-nowrap shrink-0"
            >
              Tentang IlhamGPT
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[42px] items-center rounded-full bg-[#1a73e8] px-5 py-2 text-xs font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] transition-colors whitespace-nowrap shrink-0"
            >
              Buka Workspace
            </Link>
          </div>
        </div>
      </main>

      <PublicPageFooter />
    </div>
  );
}
