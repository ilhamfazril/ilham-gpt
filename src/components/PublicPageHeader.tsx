import Link from 'next/link';
import { PLATFORM_INFO } from '@/lib/platform-info';

export type PublicPageKey = 'fitur' | 'panduan' | 'tentang';

interface PublicPageHeaderProps {
  activePage: PublicPageKey;
}

const NAV_ITEMS: Array<{ key: PublicPageKey | 'workspace'; label: string; href: string }> = [
  { key: 'workspace', label: 'Workspace', href: '/' },
  { key: 'fitur', label: 'Fitur', href: '/fitur' },
  { key: 'panduan', label: 'Panduan', href: '/panduan' },
  { key: 'tentang', label: 'Tentang', href: '/tentang' },
];

export function PublicPageHeader({ activePage }: PublicPageHeaderProps) {
  return (
    <div className="border-b border-slate-200 dark:border-[#2e3033]">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="font-display text-lg font-bold tracking-tight text-[#1f1f1f] dark:text-[#e3e3e3] whitespace-nowrap shrink-0"
        >
          {PLATFORM_INFO.appName}
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-[#9aa0a6]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = item.key === activePage;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={
                  isActive
                    ? 'text-[#1f1f1f] dark:text-[#e3e3e3] underline underline-offset-4 whitespace-nowrap shrink-0'
                    : 'hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] transition-colors whitespace-nowrap shrink-0'
                }
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors whitespace-nowrap shrink-0"
          >
            Buka Workspace
          </Link>
        </div>
      </header>

      {/* Mobile navigation strip so phone users can switch cleanly between pages */}
      <nav
        aria-label="Navigasi halaman seluler"
        className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-slate-100 px-4 py-2.5 text-xs font-medium text-slate-600 dark:border-[#2e3033]/70 dark:text-[#9aa0a6]"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = item.key === activePage;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={
                isActive
                  ? 'text-[#1a73e8] dark:text-[#8ab4f8] underline underline-offset-4 whitespace-nowrap shrink-0'
                  : 'hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] whitespace-nowrap shrink-0'
              }
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function PublicPageFooter() {
  return (
    <footer className="border-t border-slate-200 dark:border-[#2e3033]">
      <div className="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:text-[#9aa0a6]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
            {PLATFORM_INFO.appName}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">Versi {PLATFORM_INFO.version}</span>
          <span aria-hidden="true">·</span>
          <span>Dirilis {PLATFORM_INFO.releaseDate}</span>
          <span aria-hidden="true">·</span>
          <span>Oleh {PLATFORM_INFO.creatorName}</span>
        </div>

        <div className="flex items-center gap-4">
          <Link href="/fitur" className="hover:underline whitespace-nowrap shrink-0">
            Fitur
          </Link>
          <Link href="/panduan" className="hover:underline whitespace-nowrap shrink-0">
            Panduan
          </Link>
          <Link href="/tentang" className="hover:underline whitespace-nowrap shrink-0">
            Tentang
          </Link>
        </div>
      </div>
    </footer>
  );
}
