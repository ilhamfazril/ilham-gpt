'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanUrlQueryParams, lockDocumentScroll } from '@/lib/pwa-utils';

const BRAND_ARTWORK_SRC = '/assets/aistudio/1798639399114_56fcf9cb.jpg';

interface AppSplashIntroProps {
  visible: boolean;
  onFadeStart?: () => void;
  onComplete: () => void;
}

export function AppSplashIntro({
  visible,
  onFadeStart,
  onComplete,
}: AppSplashIntroProps) {
  const [mounted, setMounted] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [phase, setPhase] = useState<'ready' | 'reveal' | 'fade'>('ready');
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onFadeStartRef = useRef(onFadeStart);
  const onCompleteRef = useRef(onComplete);
  const startedRef = useRef(false);

  useEffect(() => {
    onFadeStartRef.current = onFadeStart;
    onCompleteRef.current = onComplete;
  }, [onFadeStart, onComplete]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock scroll & remove pre-hydration boot flag as soon as splash portal mounts
  useEffect(() => {
    if (!visible || !mounted) return;
    const unlockScroll = lockDocumentScroll();
    delete document.documentElement.dataset.splashBoot;

    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setImageReady(true);
    }

    // Safety fallback so a slow/offline image never stalls the splash
    const readyFallback = window.setTimeout(() => {
      setImageReady(true);
    }, 700);

    return () => {
      window.clearTimeout(readyFallback);
      unlockScroll();
    };
  }, [visible, mounted]);

  // Run silky GPU-only sequence once image is decoded
  useEffect(() => {
    if (!visible || !mounted || !imageReady || startedRef.current) return;
    startedRef.current = true;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setPhase('reveal');
      const fadeTimer = window.setTimeout(() => {
        onFadeStartRef.current?.();
        setPhase('fade');
      }, 260);
      const doneTimer = window.setTimeout(() => {
        cleanUrlQueryParams(['splash']);
        onCompleteRef.current();
      }, 520);
      return () => {
        window.clearTimeout(fadeTimer);
        window.clearTimeout(doneTimer);
      };
    }

    // Trigger reveal on the next frame so initial scale/curtain state always paints first
    const raf = window.requestAnimationFrame(() => {
      setPhase('reveal');
    });

    const fadeTimer = window.setTimeout(() => {
      onFadeStartRef.current?.();
      setPhase('fade');
    }, 1480);

    const doneTimer = window.setTimeout(() => {
      cleanUrlQueryParams(['splash']);
      onCompleteRef.current();
    }, 1920);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible, mounted, imageReady]);

  // Reset guard if splash is hidden and ever shown again
  useEffect(() => {
    if (!visible) {
      startedRef.current = false;
      setPhase('ready');
    }
  }, [visible]);

  if (!mounted || !visible) return null;

  const isRevealed = phase === 'reveal' || phase === 'fade';

  return createPortal(
    <div
      role="status"
      aria-label="IlhamGPT"
      data-testid="app-splash-intro"
      className={`fixed inset-0 z-[210] flex items-center justify-center overflow-hidden overscroll-none touch-none bg-[#020411] transition-opacity duration-[420ms] ease-out ${
        phase === 'fade' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex w-full max-w-[360px] items-center justify-center px-2 select-none sm:max-w-[540px] md:max-w-[640px]">
        <div
          className={`relative w-full aspect-[2636/1472] overflow-hidden will-change-transform transition-[transform,opacity] duration-[820ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isRevealed ? 'scale-100 opacity-100' : 'scale-[0.94] opacity-0'
          }`}
        >
          {/* Official brand artwork — pure mask + vignette (no mix-blend isolation bugs during fade) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={BRAND_ARTWORK_SRC}
            alt="IlhamGPT – AI Assistant"
            draggable={false}
            decoding="async"
            loading="eager"
            onLoad={() => setImageReady(true)}
            onError={() => setImageReady(true)}
            className="h-full w-full object-contain pointer-events-none"
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 76% 72% at 50% 50%, #000 42%, rgba(0,0,0,0.65) 64%, transparent 96%)',
              maskImage:
                'radial-gradient(ellipse 76% 72% at 50% 50%, #000 42%, rgba(0,0,0,0.65) 64%, transparent 96%)',
            }}
          />

          {/* Seamless #020411 perimeter vignette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 74% 70% at 50% 50%, transparent 48%, #020411 96%)',
            }}
          />

          {/* GPU-only soft-edge sliding curtain revealing icon first, then wordmark */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-[-18%] w-[124%] will-change-transform transition-transform duration-[920ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: isRevealed ? 'translateX(100%)' : 'translateX(0%)',
              background:
                'linear-gradient(90deg, transparent 0%, #020411 16%, #020411 100%)',
            }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
