'use client';

import type { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  Cloud,
  HardDrive,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PwaInstallButton } from './PwaInstallButton';
import { usePwa } from './PwaProvider';

export type AccountSyncMode = 'cloud' | 'local' | 'checking';

interface GoogleSignInButtonProps {
  user: User | null;
  loading: boolean;
  syncMode?: AccountSyncMode;
  isDark?: boolean;
  isAdmin?: boolean;
  onSignIn: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  onToggleTheme?: () => void;
}

export function GoogleSignInButton({
  user,
  loading,
  syncMode = 'local',
  isDark = false,
  isAdmin = false,
  onSignIn,
  onSwitchAccount,
  onSignOut,
  onToggleTheme,
}: GoogleSignInButtonProps) {
  const { installStatus } = usePwa();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [mounted, setMounted] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!menuOpen && !confirmSignOut) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      const insideTrigger = containerRef.current?.contains(target) ?? false;
      const insideMenu = menuRef.current?.contains(target) ?? false;
      if (menuOpen && !insideTrigger && !insideMenu) {
        setMenuOpen(false);
      }
    };

    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setConfirmSignOut(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen, confirmSignOut]);

  if (user) {
    const initial = (user.displayName || user.email || 'U').charAt(0).toUpperCase();
    const displayName = user.displayName?.trim() || 'Pengguna Google';
    const email = user.email?.trim() || '';

    return (
      <div ref={containerRef} className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Menu akun Google"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full ring-2 ring-[#1a73e8]/30 hover:ring-[#1a73e8]/70 dark:ring-[#8ab4f8]/35 dark:hover:ring-[#8ab4f8]/75 transition-all"
        >
          {user.photoURL ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={user.photoURL}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1a73e8] text-xs font-semibold text-white dark:bg-[#8ab4f8] dark:text-[#131314]">
              {initial}
            </span>
          )}
        </button>

        {mounted &&
          menuOpen &&
          createPortal(
            <div className="fixed inset-0 z-[60]">
              <div
                onClick={() => setMenuOpen(false)}
                className="fixed inset-0 z-0 bg-black/30 sm:bg-transparent"
                aria-hidden="true"
              />
              <div
                ref={menuRef}
                role="menu"
                aria-label="Kartu akun Google"
                className="fixed inset-x-3 top-14 z-10 max-h-[calc(100dvh-4.5rem)] overflow-y-auto rounded-3xl border border-slate-200/90 bg-[#e9eef6] p-3 shadow-xl sm:left-auto sm:right-5 sm:top-14 sm:w-[320px] dark:border-[#3c4043] dark:bg-[#282a2c]"
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="truncate pl-1 text-xs font-semibold text-slate-700 dark:text-[#e3e3e3]">
                    Profil Akun
                  </span>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Tutup menu akun"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-black/5 dark:text-[#c4c7c5] dark:hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-2xl bg-white p-3.5 shadow-xs dark:bg-[#1e1f20]">
                  <div className="flex items-center gap-3">
                    {user.photoURL ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={user.photoURL}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        className="h-11 w-11 shrink-0 rounded-full ring-2 ring-[#1a73e8]/30 object-cover dark:ring-[#8ab4f8]/35"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1a73e8] text-base font-semibold text-white dark:bg-[#8ab4f8] dark:text-[#131314]">
                        {initial}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                        {displayName}
                      </p>
                      {email && (
                        <p className="truncate text-xs text-slate-500 dark:text-[#9aa0a6]">
                          {email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-[#2e3033] dark:text-[#9aa0a6]">
                    {syncMode === 'cloud' ? (
                      <>
                        <Cloud className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Riwayat tersinkron ke cloud akun</span>
                      </>
                    ) : syncMode === 'checking' ? (
                      <>
                        <Cloud className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8] shrink-0" />
                        <span>Memeriksa sinkronisasi riwayat...</span>
                      </>
                    ) : (
                      <>
                        <HardDrive className="h-3.5 w-3.5 text-slate-500 dark:text-[#9aa0a6] shrink-0" />
                        <span>Riwayat akun tersimpan di perangkat ini</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-2 overflow-hidden rounded-2xl bg-white divide-y divide-slate-100 shadow-xs dark:bg-[#1e1f20] dark:divide-[#2e3033]">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={loading}
                    onClick={() => {
                      setMenuOpen(false);
                      onSwitchAccount();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 disabled:opacity-60 dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors"
                  >
                    <ArrowLeftRight className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                    <span>Ganti akun Google</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmSignOut(true);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left text-xs font-medium text-red-600 hover:bg-red-50/70 dark:text-red-400 dark:hover:bg-red-950/30 transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Keluar dari akun</span>
                  </button>
                </div>

                {isAdmin && (
                  <div className="mt-2 overflow-hidden rounded-2xl bg-white shadow-xs dark:bg-[#1e1f20]">
                    <Link
                      href="/admin"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left text-xs font-semibold text-[#1a73e8] hover:bg-blue-50/70 dark:text-[#8ab4f8] dark:hover:bg-[#282a2c] transition-colors"
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>Panel Admin</span>
                    </Link>
                  </div>
                )}

                {(onToggleTheme || installStatus !== 'hidden') && (
                  <div className="mt-2 overflow-hidden rounded-2xl bg-white shadow-xs dark:bg-[#1e1f20]">
                    {onToggleTheme && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => onToggleTheme()}
                        className="flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors"
                      >
                        {isDark ? (
                          <Sun className="h-4 w-4 text-slate-500 dark:text-[#9aa0a6]" />
                        ) : (
                          <Moon className="h-4 w-4 text-slate-500" />
                        )}
                        <span>{isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}</span>
                      </button>
                    )}
                    {installStatus !== 'hidden' && (
                      <div
                        className={
                          onToggleTheme
                            ? 'border-t border-slate-100 dark:border-[#2e3033]'
                            : undefined
                        }
                      >
                        <PwaInstallButton
                          variant="account"
                          onAfterClick={() => setMenuOpen(false)}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-2.5 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                  <Link href="/fitur" onClick={() => setMenuOpen(false)} className="hover:underline">
                    Fitur
                  </Link>
                  <span aria-hidden="true">·</span>
                  <Link href="/panduan" onClick={() => setMenuOpen(false)} className="hover:underline">
                    Panduan
                  </Link>
                  <span aria-hidden="true">·</span>
                  <Link href="/tentang" onClick={() => setMenuOpen(false)} className="hover:underline">
                    Tentang
                  </Link>
                </div>
              </div>
            </div>,
            document.body
          )}

        {mounted &&
          confirmSignOut &&
          createPortal(
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="signout-confirm-title"
                className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-[#3c4043] dark:bg-[#1e1f20]"
              >
                <h2
                  id="signout-confirm-title"
                  className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]"
                >
                  Keluar dari akun Google?
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
                  Anda akan keluar dari{' '}
                  <span className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                    {email || displayName}
                  </span>
                  . Riwayat percakapan akun ini tetap aman tersimpan.
                </p>
                <div className="mt-4 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSignOut(false)}
                    className="min-h-[40px] rounded-full px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmSignOut(false);
                      onSignOut();
                    }}
                    className="min-h-[40px] rounded-full bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600 transition-colors"
                  >
                    Keluar
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onSignIn}
      disabled={loading}
      className="gsi-material-button shrink-0 disabled:opacity-60"
    >
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style={{ display: 'block' }}
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </div>
        <span className="gsi-material-button-contents">
          {loading ? 'Memproses...' : 'Masuk'}
        </span>
      </div>
    </button>
  );
}
