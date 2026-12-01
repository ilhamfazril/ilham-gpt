'use client';

import type { User } from 'firebase/auth';
import { LogOut } from 'lucide-react';

interface GoogleSignInButtonProps {
  user: User | null;
  loading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function GoogleSignInButton({
  user,
  loading,
  onSignIn,
  onSignOut,
}: GoogleSignInButtonProps) {
  if (user) {
    return (
      <div className="flex items-center gap-2.5 shrink-0">
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'Profil Pengguna'}
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-full border border-slate-200 object-cover dark:border-[#3c4043]"
          />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1a73e8] text-xs font-semibold text-white dark:bg-[#8ab4f8] dark:text-[#131314]">
            {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
          </div>
        )}
        <span className="hidden sm:inline max-w-[130px] truncate text-xs font-medium text-slate-700 dark:text-[#c4c7c5]">
          {user.displayName || user.email}
        </span>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Keluar dari akun Google"
          title="Keluar"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#3c4043] dark:text-[#9aa0a6] dark:hover:bg-[#282a2c] dark:hover:text-[#e3e3e3] transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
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
