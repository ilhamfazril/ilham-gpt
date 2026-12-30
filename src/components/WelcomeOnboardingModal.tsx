'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { lockDocumentScroll } from '@/lib/pwa-utils';
import { GoogleGIcon } from './IlhamBrandMark';

const BRAND_ARTWORK_SRC = '/assets/aistudio/1798639399114_56fcf9cb.jpg';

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
      className="fixed inset-0 z-[200] flex flex-col justify-between overflow-hidden overscroll-none bg-[#020411] px-6 text-[#e3e3e3]"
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
          className="inline-flex min-h-[44px] items-center rounded-full px-3 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          Lewati
        </button>
      </div>

      {/* Center brand anchor featuring the user's official artwork blended seamlessly */}
      <div className="mx-auto flex w-full max-w-md flex-col items-center text-center">
        <div className="relative flex w-full max-w-[350px] items-center justify-center sm:max-w-[440px]">
          <div className="relative w-full aspect-[2636/1472]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={BRAND_ARTWORK_SRC}
              alt="IlhamGPT – AI Assistant"
              draggable={false}
              decoding="sync"
              loading="eager"
              className="h-full w-full object-contain pointer-events-none select-none mix-blend-lighten"
              style={{
                WebkitMaskImage:
                  'radial-gradient(ellipse 76% 72% at 50% 50%, #000 38%, rgba(0,0,0,0.6) 62%, transparent 94%)',
                maskImage:
                  'radial-gradient(ellipse 76% 72% at 50% 50%, #000 38%, rgba(0,0,0,0.6) 62%, transparent 94%)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 74% 70% at 50% 50%, transparent 48%, #020411 96%)',
              }}
            />
          </div>
        </div>

        <div
          aria-hidden="true"
          className="mt-2 h-[2px] w-12 rounded-full bg-gradient-to-r from-[#38bdf8] via-[#6366f1] to-[#c084fc] opacity-90"
        />

        <h1
          id="welcome-onboarding-title"
          className="mt-5 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl text-balance"
        >
          Masuk ke IlhamGPT
        </h1>
        <p className="mt-2.5 max-w-[300px] text-sm leading-relaxed text-slate-300/85">
          Simpan riwayat percakapan, analisis data, dan dokumen agar tetap sinkron di semua perangkatmu.
        </p>
      </div>

      {/* Bottom auth actions */}
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3">
        <button
          type="button"
          disabled={signingIn}
          onClick={() => void onSignIn()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-full border border-white/20 bg-white px-5 py-3 text-sm font-medium text-[#111827] shadow-sm hover:bg-slate-100 disabled:opacity-60 transition-colors"
        >
          <GoogleGIcon className="h-5 w-5 shrink-0" />
          <span>{signingIn ? 'Memproses...' : 'Lanjutkan dengan Google'}</span>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors"
        >
          Lanjut tanpa akun
        </button>

        <p className="pt-0.5 text-center text-xs text-slate-400">
          Kamu tetap bisa langsung bertanya tanpa masuk.
        </p>
      </div>
    </div>,
    document.body
  );
}
