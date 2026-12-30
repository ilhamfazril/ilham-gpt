'use client';

import { CheckCircle2, Download } from 'lucide-react';
import { usePwa } from './PwaProvider';

interface PwaInstallButtonProps {
  variant: 'sidebar' | 'account' | 'about';
  onAfterClick?: () => void;
}

export function PwaInstallButton({ variant, onAfterClick }: PwaInstallButtonProps) {
  const { installStatus, triggerInstall } = usePwa();

  // Standalone mode: hide completely with zero wrapper, border, divider, or spacing gap
  if (installStatus === 'hidden') {
    return null;
  }

  const isInstalled = installStatus === 'installed';
  const label = isInstalled ? 'Aplikasi Terpasang' : 'Pasang Aplikasi';

  const handleClick = () => {
    void triggerInstall();
    onAfterClick?.();
  };

  if (variant === 'account') {
    return (
      <button
        type="button"
        role="menuitem"
        data-testid="pwa-install-btn-account"
        onClick={handleClick}
        className={`flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left text-xs font-medium transition-colors ${
          isInstalled
            ? 'text-emerald-700 hover:bg-emerald-50/70 dark:text-emerald-400 dark:hover:bg-emerald-950/30'
            : 'text-[#1f1f1f] hover:bg-slate-50 dark:text-[#e3e3e3] dark:hover:bg-[#282a2c]'
        }`}
      >
        {isInstalled ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Download className="h-4 w-4 shrink-0 text-slate-500 dark:text-[#9aa0a6]" />
        )}
        <span className="truncate">{label}</span>
      </button>
    );
  }

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        data-testid="pwa-install-btn-sidebar"
        onClick={handleClick}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
          isInstalled
            ? 'text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400 dark:hover:bg-emerald-500/15'
            : 'text-slate-700 hover:bg-slate-200/70 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
        }`}
      >
        {isInstalled ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Download className="h-4 w-4 shrink-0 text-slate-500 dark:text-[#9aa0a6]" />
        )}
        <span className="truncate">{label}</span>
      </button>
    );
  }

  // 'about' variant — renders cleanly as a standalone section only when NOT standalone
  return (
    <section
      aria-label="Pasang Aplikasi"
      data-testid="pwa-install-section-about"
      className="mt-2 mb-8 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-5 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e3033] dark:bg-[#1e1f20]"
    >
      <div className="space-y-1">
        <h2 className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
          {isInstalled ? 'IlhamGPT Sudah Terpasang' : 'Pasang Aplikasi IlhamGPT'}
        </h2>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
          {isInstalled
            ? 'Anda dapat membuka IlhamGPT langsung dari layar utama kapan saja.'
            : 'Pasang ke layar utama perangkat agar lebih cepat dibuka seperti aplikasi native.'}
        </p>
      </div>
      <button
        type="button"
        data-testid="pwa-install-btn-about"
        onClick={handleClick}
        className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
          isInstalled
            ? 'border border-emerald-500/35 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-400/35 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/60'
            : 'bg-[#1a73e8] text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa]'
        }`}
      >
        {isInstalled ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        ) : (
          <Download className="h-4 w-4 shrink-0" />
        )}
        <span>{label}</span>
      </button>
    </section>
  );
}
