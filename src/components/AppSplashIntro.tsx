'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanUrlQueryParams, lockDocumentScroll } from '@/lib/pwa-utils';

const BRAND_ARTWORK_SRC = '/assets/aistudio/1798639399114_56fcf9cb.jpg';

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
      const fadeTimer = window.setTimeout(() => setPhase('fade'), 260);
      const doneTimer = window.setTimeout(() => {
        cleanUrlQueryParams(['splash']);
        onComplete();
      }, 480);
      return () => {
        window.clearTimeout(fadeTimer);
        window.clearTimeout(doneTimer);
        unlockScroll();
      };
    }

    setPhase('intro');
    const revealTimer = window.setTimeout(() => setPhase('reveal'), 180);
    const fadeTimer = window.setTimeout(() => setPhase('fade'), 1600);
    const doneTimer = window.setTimeout(() => {
      cleanUrlQueryParams(['splash']);
      onComplete();
    }, 2000);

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
      className={`fixed inset-0 z-[210] flex items-center justify-center overflow-hidden overscroll-none touch-none bg-[#020411] transition-opacity duration-[400ms] ease-out ${
        phase === 'fade' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex w-full max-w-[360px] items-center justify-center px-2 select-none sm:max-w-[540px] md:max-w-[640px]">
        {/* Animated brand artwork dissolving seamlessly into #020411 */}
        <div
          className={`relative w-full aspect-[2636/1472] transition-[transform,opacity,clip-path] duration-[850ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
            phase === 'intro'
              ? 'scale-[0.9] opacity-0'
              : phase === 'reveal'
                ? 'scale-100 opacity-100'
                : 'scale-[1.03] opacity-100'
          }`}
          style={{
            clipPath: phase === 'intro' ? 'inset(0 58% 0 0)' : 'inset(0 0% 0 0)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BRAND_ARTWORK_SRC}
            alt="IlhamGPT – AI Assistant"
            draggable={false}
            decoding="sync"
            loading="eager"
            className="h-full w-full object-contain pointer-events-none mix-blend-lighten"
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
    </div>,
    document.body
  );
}
