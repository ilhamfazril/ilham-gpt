'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanUrlQueryParams, lockDocumentScroll } from '@/lib/pwa-utils';
import { IlhamBrandMark } from './IlhamBrandMark';

interface AppSplashIntroProps {
  visible: boolean;
  onComplete: () => void;
}

export function AppSplashIntro({ visible, onComplete }: AppSplashIntroProps) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<'intro' | 'reveal' | 'fade'>('intro');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!visible || !mounted) return;

    const unlockScroll = lockDocumentScroll();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setPhase('reveal');
      const fadeTimer = window.setTimeout(() => setPhase('fade'), 220);
      const doneTimer = window.setTimeout(() => {
        cleanUrlQueryParams(['splash']);
        onComplete();
      }, 420);
      return () => {
        window.clearTimeout(fadeTimer);
        window.clearTimeout(doneTimer);
        unlockScroll();
      };
    }

    setPhase('intro');
    const revealTimer = window.setTimeout(() => setPhase('reveal'), 360);
    const fadeTimer = window.setTimeout(() => setPhase('fade'), 1420);
    const doneTimer = window.setTimeout(() => {
      cleanUrlQueryParams(['splash']);
      onComplete();
    }, 1820);

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      unlockScroll();
    };
  }, [visible, mounted, onComplete]);

  if (!mounted || !visible) return null;

  return createPortal(
    <div
      role="status"
      aria-label="IlhamGPT"
      data-testid="app-splash-intro"
      className={`fixed inset-0 z-[210] flex items-center justify-center overflow-hidden overscroll-none touch-none bg-white dark:bg-[#020612] transition-opacity duration-[380ms] ease-out ${
        phase === 'fade' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex items-center justify-center select-none px-6">
        {/* Soft radial brand glow behind mark — strictly circular blurred glow, never a box or sheen */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute h-40 w-40 rounded-full bg-[#3b82f6]/18 blur-3xl transition-all duration-700 ease-out dark:bg-[#38bdf8]/22 ${
            phase === 'intro' ? 'scale-75 opacity-60' : 'scale-110 opacity-100 -translate-x-10'
          }`}
        />

        <div className="relative flex items-center gap-2.5 sm:gap-3">
          {/* Mark: starts centered, glides smoothly left to reveal wordmark */}
          <div
            className={`relative z-10 shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              phase === 'intro'
                ? 'translate-x-[76px] scale-95 sm:translate-x-[92px]'
                : 'translate-x-0 scale-100'
            }`}
          >
            <IlhamBrandMark className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-[0_0_16px_rgba(56,189,248,0.28)]" />
          </div>

          {/* Wordmark: revealed cleanly left-to-right via clipPath */}
          <div
            className="overflow-visible transition-[clip-path,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              clipPath: phase === 'intro' ? 'inset(0 100% 0 0)' : 'inset(0 0% 0 0)',
              opacity: phase === 'intro' ? 0 : 1,
            }}
          >
            <span className="block whitespace-nowrap font-display text-3xl font-bold tracking-tight text-[#1f1f1f] sm:text-4xl dark:text-white">
              Ilham
              <span className="bg-gradient-to-r from-[#1a73e8] to-[#8b5cf6] bg-clip-text text-transparent dark:from-[#38bdf8] dark:to-[#c084fc]">
                GPT
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
