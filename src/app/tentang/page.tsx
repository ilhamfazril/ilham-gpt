import { ArrowUpRight, Calendar, Globe, Instagram, MessageCircle, User } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicPageFooter, PublicPageHeader } from '@/components/PublicPageHeader';
import { PwaInstallButton } from '@/components/PwaInstallButton';
import { PLATFORM_INFO } from '@/lib/platform-info';

export const metadata: Metadata = {
  title: `Tentang IlhamGPT · Versi ${PLATFORM_INFO.version}`,
  description: `Informasi resmi platform ${PLATFORM_INFO.appName} Versi ${PLATFORM_INFO.version}, tanggal rilis ${PLATFORM_INFO.releaseDate}, serta profil pengembang ${PLATFORM_INFO.creatorName}.`,
  alternates: { canonical: '/tentang' },
};

export default function TentangPage() {
  return (
    <div className="min-h-screen bg-white text-[#1f1f1f] dark:bg-[#131314] dark:text-[#e3e3e3]">
      <PublicPageHeader activePage="tentang" />

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        {/* Intro Section (Opsi 1) */}
        <section className="space-y-5 border-b border-slate-200 pb-12 dark:border-[#2e3033]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
            <span>Tentang Platform</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Versi {PLATFORM_INFO.version}</span>
            <span aria-hidden="true">·</span>
            <span>Rilis {PLATFORM_INFO.releaseDate}</span>
          </div>

          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl text-balance">
            Tentang IlhamGPT
          </h1>

          <div className="max-w-2xl space-y-4 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-[#c4c7c5]">
            <p>
              <strong className="font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">IlhamGPT</strong>{' '}
              adalah platform asisten AI dan ruang kerja digital serbaguna yang dirancang agar
              nyaman digunakan dari ponsel maupun komputer.
            </p>
            <p>
              Dikembangkan dengan fokus pada kemudahan berbahasa Indonesia, daerah Nusantara,
              hingga bahasa global, IlhamGPT menghadirkan percakapan cerdas yang dipadukan dengan{' '}
              <strong className="font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                Panel Canvas
              </strong>{' '}
              interaktif—mulai dari riset web bersumber, analisis data CSV/Excel beserta grafik siap
              unduh, pembuatan serta penyuntingan dokumen (PDF, Word, Excel), membaca foto atau
              tangkapan kamera, hingga pendampingan{' '}
              <strong className="font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                AI Coding
              </strong>{' '}
              langkah demi langkah.
            </p>
            <p>
              Versi{' '}
              <strong className="font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] tabular-nums">
                {PLATFORM_INFO.version}
              </strong>{' '}
              menjadi tonggak rilis resmi pertama dengan fondasi penyimpanan riwayat akun Google,
              dukungan mode tamu, serta antarmuka yang ringan dan responsif.
            </p>
          </div>
        </section>

        {/* Release Specifications */}
        <section
          aria-label="Ringkasan Rilis"
          className="grid grid-cols-1 gap-4 border-b border-slate-200 py-10 sm:grid-cols-3 dark:border-[#2e3033]"
        >
          <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
            <p className="text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">Versi Rilis</p>
            <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums">
              Versi {PLATFORM_INFO.version}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#9aa0a6]">
              Rilis perdana stabil
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
            <p className="text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">Tanggal Rilis</p>
            <p className="mt-1.5 font-display text-xl font-semibold tracking-tight tabular-nums">
              {PLATFORM_INFO.releaseDate}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#9aa0a6]">
              Resmi dipublikasikan
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
            <p className="text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">Pembuat</p>
            <p className="mt-1.5 font-display text-xl font-semibold tracking-tight">
              {PLATFORM_INFO.creatorName}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#9aa0a6]">
              Pengembang Platform
            </p>
          </div>
        </section>

        {/* Creator Profile & Direct Contact Links */}
        <section className="py-10 space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-balance">
              Profil & Kontak Pembuat
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
              Ingin melihat karya lain, berdiskusi, atau menyampaikan masukan langsung terkait
              IlhamGPT? Hubungi atau kunjungi kanal resmi pengembang di bawah ini.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-[#f8fafc] p-6 sm:p-8 dark:border-[#2e3033] dark:bg-[#1e1f20]">
            <div className="flex flex-col gap-6 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e3033]">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#8ab4f8]">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                    {PLATFORM_INFO.creatorName}
                  </h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-[#9aa0a6]">
                    <span>Pembuat & Pengembang IlhamGPT</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Rilis {PLATFORM_INFO.releaseDate}</span>
                    </span>
                  </div>
                </div>
              </div>

              <a
                href={PLATFORM_INFO.portfolioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#1a73e8] px-5 py-2 text-xs font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Kunjungi Portofolio</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-3">
                <a
                  href={PLATFORM_INFO.portfolioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-[#1a73e8]/50 dark:border-[#3c4043] dark:bg-[#131314] dark:hover:border-[#8ab4f8]/60 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Globe className="h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-[#9aa0a6]">
                        Website Portofolio
                      </p>
                      <p className="truncate text-sm font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                        {PLATFORM_INFO.portfolioLabel}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#1a73e8] dark:group-hover:text-[#8ab4f8] transition-colors" />
                </a>

                <a
                  href={PLATFORM_INFO.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-[#1a73e8]/50 dark:border-[#3c4043] dark:bg-[#131314] dark:hover:border-[#8ab4f8]/60 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-[#9aa0a6]">
                        WhatsApp Pembuat
                      </p>
                      <p className="truncate text-sm font-medium tabular-nums text-[#1f1f1f] dark:text-[#e3e3e3]">
                        {PLATFORM_INFO.whatsappNumber}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors" />
                </a>
              </div>

              <div className="flex flex-col gap-3">
                <a
                  href={PLATFORM_INFO.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-[#1a73e8]/50 dark:border-[#3c4043] dark:bg-[#131314] dark:hover:border-[#8ab4f8]/60 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Instagram className="h-4 w-4 shrink-0 text-pink-600 dark:text-pink-400" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-[#9aa0a6]">
                        Instagram Pembuat
                      </p>
                      <p className="truncate text-sm font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                        {PLATFORM_INFO.instagramHandle}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-pink-600 dark:group-hover:text-pink-400 transition-colors" />
                </a>

                <a
                  href={PLATFORM_INFO.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="creator-tiktok-link"
                  className="group flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-[#1a73e8]/50 dark:border-[#3c4043] dark:bg-[#131314] dark:hover:border-[#8ab4f8]/60 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-[#1f1f1f] dark:text-white"
                    >
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07Z" />
                    </svg>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-[#9aa0a6]">
                        TikTok Pembuat
                      </p>
                      <p className="truncate text-sm font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                        {PLATFORM_INFO.tiktokHandle}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#1f1f1f] dark:group-hover:text-white transition-colors" />
                </a>
              </div>
            </div>
          </div>
        </section>

        <PwaInstallButton variant="about" />

        {/* Quiet bottom callout */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-10 dark:border-[#2e3033]">
          <p className="text-sm text-slate-600 dark:text-[#9aa0a6]">
            Pelajari kemampuan lengkap IlhamGPT atau langsung mulai percakapan di ruang kerja.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/fitur"
              className="inline-flex min-h-[42px] items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors whitespace-nowrap shrink-0"
            >
              Lihat Fitur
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
