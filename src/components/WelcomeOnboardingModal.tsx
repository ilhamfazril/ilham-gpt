'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { lockDocumentScroll } from '@/lib/pwa-utils';
import { GoogleGIcon, IlhamBrandMark } from './IlhamBrandMark';

interface WelcomeOnboardingModalProps {
  visible: boolean;
  signingIn?: boolean;
  onSignIn: () => Promise<void> | void;
  onDismiss: () => void;
}

export function WelcomeOnboardingModal({
  visible,
  signingIn = false,
  onSignIn,
  onDismiss,
}: WelcomeOnboardingModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!visible || !mounted) return;
    const unlockScroll = lockDocumentScroll();

    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismiss();
      }
    };

    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('keydown', handleEsc);
      unlockScroll();
    };
  }, [visible, mounted, onDismiss]);

  if (!mounted || !visible) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-onboarding-title"
      data-testid="welcome-onboarding-modal"
      className="fixed inset-0 z-[200] flex flex-col justify-between overflow-hidden overscroll-none bg-white px-6 text-[#1f1f1f] dark:bg-[#020612] dark:text-[#e3e3e3]"
      style={{
        paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.75rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Top right Skip action */}
      <div className="flex w-full items-center justify-end">
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex min-h-[44px] items-center rounded-full px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
        >
          Lewati
        </button>
      </div>

      {/* Center brand anchor */}
      <div className="mx-auto flex max-w-sm flex-col items-center text-center">
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute h-28 w-28 rounded-full bg-[#3b82f6]/15 blur-2xl dark:bg-[#38bdf8]/22"
          />
          <IlhamBrandMark className="relative h-16 w-16 sm:h-[72px] sm:w-[72px]" />
        </div>

        <div
          aria-hidden="true"
          className="mt-5 h-[2px] w-12 rounded-full bg-gradient-to-r from-[#1a73e8] via-[#38bdf8] to-[#a855f7] opacity-90"
        />

        <h1
          id="welcome-onboarding-title"
          className="mt-5 font-display text-2xl font-semibold tracking-tight text-[#1f1f1f] sm:text-3xl text-balance dark:text-white"
        >
          Masuk ke IlhamGPT
        </h1>
        <p className="mt-2.5 max-w-[300px] text-sm leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
          Simpan riwayat percakapan, analisis data, dan dokumen agar tetap sinkron di semua perangkatmu.
        </p>
      </div>

      {/* Bottom auth actions */}
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3">
        <button
          type="button"
          disabled={signingIn}
          onClick={() => void onSignIn()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-[#1f1f1f] shadow-sm hover:bg-slate-50 disabled:opacity-60 dark:border-white/20 dark:bg-white dark:text-[#111827] dark:hover:bg-slate-100 transition-colors"
        >
          <GoogleGIcon className="h-5 w-5 shrink-0" />
          <span>{signingIn ? 'Memproses...' : 'Lanjutkan dengan Google'}</span>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-[#c4c7c5] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
        >
          Lanjut tanpa akun
        </button>

        <p className="pt-0.5 text-center text-xs text-slate-500 dark:text-[#8e918f]">
          Kamu tetap bisa langsung bertanya tanpa masuk.
        </p>
      </div>
    </div>,
    document.body
  );
}
