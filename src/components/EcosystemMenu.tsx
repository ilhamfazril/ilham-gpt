'use client';

import { ArrowUpRight, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  clearEcosystemState,
  CURRENT_ECOSYSTEM_ID,
  ECOSYSTEM_PROJECTS,
  type EcosystemProject,
  readEcosystemState,
  writeEcosystemState,
} from '@/lib/ecosystem';
import { lockDocumentScroll } from '@/lib/pwa-utils';

function NineDotsIcon({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <circle cx="5" cy="5" r="2" />
      <circle cx="12" cy="5" r="2" />
      <circle cx="19" cy="5" r="2" />
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="12" cy="19" r="2" />
      <circle cx="19" cy="19" r="2" />
    </svg>
  );
}

export function EcosystemMenu() {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const [lastProjectId, setLastProjectId] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRestoreRef = useRef<number>(0);

  useEffect(() => {
    setMounted(true);

    const mq = window.matchMedia('(min-width: 768px)');
    setIsDesktop(mq.matches);
    const onMqChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener?.('change', onMqChange);

    // Restore state from sessionStorage if user returned after clicking an external project
    const saved = readEcosystemState();
    if (saved.open) {
      pendingScrollRestoreRef.current = saved.scrollTop;
      setLastProjectId(saved.lastProjectId);
      setOpen(true);
    }

    return () => {
      mq.removeEventListener?.('change', onMqChange);
    };
  }, []);

  // Restore scrollTop once panel is mounted and open
  useEffect(() => {
    if (!open || !mounted) return;
    const targetScroll = pendingScrollRestoreRef.current;
    if (targetScroll <= 0) return;

    const raf = window.requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = targetScroll;
      }
      window.requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = targetScroll;
        }
      });
    });

    return () => window.cancelAnimationFrame(raf);
  }, [open, mounted, isDesktop]);

  // Lock body scroll ONLY on mobile bottom sheet (guarded by matchMedia min-width: 768px)
  useEffect(() => {
    if (!open || !mounted) return;
    const desktopNow = window.matchMedia('(min-width: 768px)').matches;
    if (desktopNow) return;
    return lockDocumentScroll();
  }, [open, mounted, isDesktop]);

  const closeAndClear = useCallback(() => {
    setOpen(false);
    setLastProjectId(null);
    pendingScrollRestoreRef.current = 0;
    clearEcosystemState();
  }, []);

  const toggleOpen = useCallback(() => {
    setOpen((prev) => {
      if (prev) {
        clearEcosystemState();
        pendingScrollRestoreRef.current = 0;
        return false;
      }
      writeEcosystemState({ open: true, scrollTop: 0, lastProjectId: null });
      return true;
    });
  }, []);

  // Handle Escape & outside click
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAndClear();
      }
    };

    const onOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      closeAndClear();
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
    };
  }, [open, closeAndClear]);

  const handleScroll = useCallback(() => {
    const top = scrollRef.current?.scrollTop ?? 0;
    pendingScrollRestoreRef.current = top;
    writeEcosystemState({ open: true, scrollTop: top, lastProjectId });
  }, [lastProjectId]);

  const handleProjectClick = useCallback(
    (project: EcosystemProject) => {
      if (project.id === CURRENT_ECOSYSTEM_ID) {
        closeAndClear();
        return;
      }
      // Keep panel OPEN & preserve scrollTop when opening an external project link
      const currentScroll = scrollRef.current?.scrollTop ?? 0;
      pendingScrollRestoreRef.current = currentScroll;
      setLastProjectId(project.id);
      writeEcosystemState({
        open: true,
        scrollTop: currentScroll,
        lastProjectId: project.id,
      });
    },
    [closeAndClear]
  );

  const projectGrid = (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      data-testid="ecosystem-scroll-container"
      className={
        isDesktop
          ? 'max-h-[min(70vh,520px)] overflow-y-auto overscroll-contain p-3'
          : 'flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-2'
      }
    >
      <div className="grid grid-cols-2 gap-2.5">
        {ECOSYSTEM_PROJECTS.map((project, index) => {
          const isCurrent = project.id === CURRENT_ECOSYSTEM_ID;
          const isLastClicked = lastProjectId === project.id && !isCurrent;

          const cardClassName = `group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
            isCurrent
              ? 'border-[#1a73e8]/60 bg-[#f0f4f9] dark:border-[#8ab4f8]/60 dark:bg-[#1a2234]'
              : isLastClicked
                ? 'border-slate-300 bg-slate-50 dark:border-[#5f6368] dark:bg-[#282a2c]'
                : 'border-slate-200/90 bg-white hover:border-[#1a73e8]/45 hover:bg-[#f8fafc] dark:border-[#2e3033] dark:bg-[#1e1f20] dark:hover:border-[#8ab4f8]/45 dark:hover:bg-[#26282b]'
          }`;

          const cardInner = (
            <>
              <div className={`relative aspect-video w-full overflow-hidden ${project.logoBgClass}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={project.logo}
                  alt={project.name}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                />
                {isCurrent && (
                  <span className="absolute right-1.5 top-1.5 rounded-full bg-[#1a73e8] px-2 py-0.5 text-[10px] font-semibold leading-none text-white shadow-xs dark:bg-[#8ab4f8] dark:text-[#041e49]">
                    Aktif
                  </span>
                )}
              </div>

              <div className="flex items-start justify-between gap-1.5 px-2.5 py-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                    {project.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                    {project.subtitle}
                  </p>
                </div>
                {!isCurrent && (
                  <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#1a73e8] dark:group-hover:text-[#8ab4f8] transition-colors" />
                )}
              </div>
            </>
          );

          if (isCurrent) {
            return (
              <button
                key={project.id}
                type="button"
                data-ecosystem-id={project.id}
                data-ecosystem-index={index + 1}
                onClick={() => handleProjectClick(project)}
                className={cardClassName}
              >
                {cardInner}
              </button>
            );
          }

          return (
            <a
              key={project.id}
              href={project.url}
              target="_blank"
              rel="noopener noreferrer"
              data-ecosystem-id={project.id}
              data-ecosystem-index={index + 1}
              onClick={() => handleProjectClick(project)}
              className={cardClassName}
            >
              {cardInner}
            </a>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="relative flex items-center shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        aria-label="Buka Ekosistem Ilham"
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="ecosystem-trigger"
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
          open
            ? 'bg-[#e9eef6] text-[#1a73e8] dark:bg-[#282a2c] dark:text-[#8ab4f8]'
            : 'text-slate-600 hover:bg-slate-100 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
        }`}
      >
        <NineDotsIcon />
      </button>

      {/* Desktop popover */}
      {mounted &&
        open &&
        isDesktop &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="false"
            aria-label="Ekosistem Ilham"
            data-testid="ecosystem-panel"
            className="fixed right-5 top-14 z-[120] w-[368px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#3c4043] dark:bg-[#16171a]"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-[#2e3033]">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                  Ekosistem Ilham
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                  10 platform terhubung dalam satu ekosistem
                </p>
              </div>
              <button
                type="button"
                onClick={closeAndClear}
                aria-label="Tutup Ekosistem Ilham"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:bg-[#282a2c] dark:hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {projectGrid}
          </div>,
          document.body
        )}

      {/* Mobile bottom sheet via portal */}
      {mounted &&
        open &&
        !isDesktop &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex flex-col justify-end">
            <div
              onClick={closeAndClear}
              aria-hidden="true"
              className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            />
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Ekosistem Ilham"
              data-testid="ecosystem-panel"
              className="relative z-10 flex max-h-[84dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl dark:border-[#3c4043] dark:bg-[#16171a]"
              style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
              <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-[#3c4043]" />
              <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-[#2e3033]">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                    Ekosistem Ilham
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#9aa0a6]">
                    10 platform terhubung dalam satu ekosistem
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeAndClear}
                  aria-label="Tutup Ekosistem Ilham"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:bg-[#282a2c] dark:hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {projectGrid}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
