'use client';

import type { User } from 'firebase/auth';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  Tablet,
  UserCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminChartsSection } from '@/components/AdminChartsSection';
import { AdminKnowledgeSection } from '@/components/AdminKnowledgeSection';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import type { AdminChartsData, AdminTimeRange } from '@/lib/admin-analytics';

interface AdminSummary {
  totalVisitors: number;
  totalVisits: number;
  signedInAccountsCount: number;
  signedInDevices: number;
  guestDevices: number;
  totalMessages: number;
  totalDevices: number;
}

interface AdminDeviceRow {
  id: number;
  deviceId: string;
  deviceType: string;
  osName: string;
  browserName: string;
  deviceLabel: string;
  locationLabel: string;
  country: string | null;
  timezone: string | null;
  visitCount: number;
  messageCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  isSignedIn: boolean;
  user: {
    id: number;
    email: string;
    displayName: string | null;
    photoUrl: string | null;
  } | null;
}

interface AdminAccountRow {
  id: number;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  createdAt: string;
  deviceCount: number;
  hasInferredHistoricalDevice: boolean;
  totalVisits: number;
  totalMessages: number;
  lastSeenAt: string | null;
}

interface AdminOverviewResponse {
  databaseConfigured: boolean;
  summary: AdminSummary;
  charts: AdminChartsData;
  topDevices: AdminDeviceRow[];
  devices: AdminDeviceRow[];
  accounts: AdminAccountRow[];
}

type AdminFilterTab = 'all' | 'signed_in' | 'guest' | 'accounts';

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return 'Belum tercatat';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Tidak diketahui';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatClockId(date: Date | null): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

function DeviceCategoryIcon({ type }: { type: string }) {
  if (type === 'Mobile') {
    return <Smartphone className="h-4 w-4 text-slate-500 dark:text-[#9aa0a6] shrink-0" />;
  }
  if (type === 'Tablet') {
    return <Tablet className="h-4 w-4 text-slate-500 dark:text-[#9aa0a6] shrink-0" />;
  }
  return <Laptop className="h-4 w-4 text-slate-500 dark:text-[#9aa0a6] shrink-0" />;
}

export default function AdminDashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const [checkingSession, setCheckingSession] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [pinMode, setPinMode] = useState<'env' | 'db' | 'needs_setup' | null>(null);

  // Kept strictly in React state memory (never localStorage/sessionStorage)
  const [unlockToken, setUnlockToken] = useState<string | null>(null);

  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinSubmitting, setPinSubmitting] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [backgroundSyncing, setBackgroundSyncing] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const [selectedRange, setSelectedRange] = useState<AdminTimeRange>('7d');
  const [liveSyncEnabled, setLiveSyncEnabled] = useState(true);
  const [activeSection, setActiveSection] = useState<'analytics' | 'brain'>('analytics');
  const [knowledgeCount, setKnowledgeCount] = useState<number | null>(null);
  const [filterTab, setFilterTab] = useState<AdminFilterTab>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const inFlightRef = useRef(false);
  const activeUidRef = useRef<string | null>(null);

  const handleUnauthorized = useCallback((reason?: string) => {
    setUnlockToken(null);
    setOverview(null);
    if (reason) {
      setPinError(reason);
    }
  }, []);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('ilhamgpt-theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  };

  const fetchOverview = useCallback(
    async (
      firebaseUser: User,
      activeUnlockToken: string,
      rangeToLoad: AdminTimeRange,
      options?: { silent?: boolean }
    ) => {
      if (inFlightRef.current && options?.silent) return;
      inFlightRef.current = true;

      if (options?.silent) {
        setBackgroundSyncing(true);
      } else {
        setOverviewLoading(true);
        setOverviewError(null);
      }

      try {
        let idToken = await firebaseUser.getIdToken();
        const tzOffset = new Date().getTimezoneOffset();
        const url = `/api/admin/overview?range=${encodeURIComponent(rangeToLoad)}&tzOffset=${encodeURIComponent(String(tzOffset))}`;

        let res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${idToken}`,
            'X-Admin-Unlock': activeUnlockToken,
          },
          cache: 'no-store',
        });

        if (res.status === 401) {
          idToken = await firebaseUser.getIdToken(true);
          res = await fetch(url, {
            headers: {
              Authorization: `Bearer ${idToken}`,
              'X-Admin-Unlock': activeUnlockToken,
            },
            cache: 'no-store',
          });
        }

        const data = (await res.json()) as AdminOverviewResponse & { error?: string };
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            handleUnauthorized(data.error);
          }
          if (!options?.silent) {
            setOverviewError(data.error || 'Gagal memuat data Panel Admin.');
          }
          return;
        }
        setOverview(data);
        setLastSyncedAt(new Date());
      } catch {
        if (!options?.silent) {
          setOverviewError('Tidak dapat terhubung ke server untuk memuat statistik.');
        }
      } finally {
        inFlightRef.current = false;
        setOverviewLoading(false);
        setBackgroundSyncing(false);
      }
    },
    [handleUnauthorized]
  );

  // Real-time 5-second auto-sync while Panel Admin is unlocked and visible
  useEffect(() => {
    if (!user || !unlockToken || !liveSyncEnabled) return;

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void fetchOverview(user, unlockToken, selectedRange, { silent: true });
      }
    }, 5000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchOverview(user, unlockToken, selectedRange, { silent: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, unlockToken, selectedRange, liveSyncEnabled, fetchOverview]);

  const verifyAdminSession = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setIsAdmin(false);
      setPinMode(null);
      setUnlockToken(null);
      setOverview(null);
      setSessionError(null);
      return;
    }

    setCheckingSession(true);
    setSessionError(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/admin/session', {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        isAdmin?: boolean;
        pinMode?: 'env' | 'db' | 'needs_setup';
        error?: string;
      };

      if (!res.ok || !data.isAdmin) {
        setIsAdmin(false);
        setPinMode(null);
        setUnlockToken(null);
        setOverview(null);
        setSessionError(
          data.error || 'Akun Google ini tidak terdaftar sebagai administrator.'
        );
        return;
      }

      setIsAdmin(true);
      setPinMode(data.pinMode ?? 'db');
    } catch {
      setIsAdmin(false);
      setSessionError('Gagal memverifikasi status admin pada server.');
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsub: (() => void) | undefined;

    (async () => {
      try {
        const [{ onAuthStateChanged }, { getFirebaseClient }] = await Promise.all([
          import('firebase/auth'),
          import('@/lib/firebase'),
        ]);
        if (!active) return;
        const client = getFirebaseClient();
        if (!client) {
          setAuthReady(true);
          return;
        }

        unsub = onAuthStateChanged(client.auth, (firebaseUser) => {
          if (!active) return;
          const nextUid = firebaseUser?.uid ?? null;
          const accountChanged = activeUidRef.current !== nextUid;
          activeUidRef.current = nextUid;
          setUser(firebaseUser);
          setAuthReady(true);

          if (accountChanged) {
            setUnlockToken(null);
            setOverview(null);
            setPinInput('');
            setConfirmPinInput('');
            setPinError(null);
            void verifyAdminSession(firebaseUser);
          }
        });
      } catch {
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
      unsub?.();
    };
  }, [verifyAdminSession]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      const [{ signInWithPopup }, { getFirebaseClient }] = await Promise.all([
        import('firebase/auth'),
        import('@/lib/firebase'),
      ]);
      const client = getFirebaseClient();
      if (!client) return;
      await signInWithPopup(client.auth, client.googleAuthProvider);
    } catch {
      // Ignore canceled Google sign-in popups
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const [{ signOut }, { getFirebaseClient }] = await Promise.all([
        import('firebase/auth'),
        import('@/lib/firebase'),
      ]);
      const client = getFirebaseClient();
      if (client) {
        await signOut(client.auth);
      }
    } catch {
      // Ignore signout errors
    }
    setUser(null);
    setIsAdmin(false);
    setUnlockToken(null);
    setOverview(null);
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || pinSubmitting) return;

    const trimmedPin = pinInput.trim();
    if (pinMode === 'needs_setup') {
      if (trimmedPin.length < 6) {
        setPinError('PIN Admin minimal terdiri dari 6 karakter.');
        return;
      }
      if (trimmedPin !== confirmPinInput.trim()) {
        setPinError('Konfirmasi PIN tidak sama. Periksa kembali PIN Anda.');
        return;
      }
    } else if (!trimmedPin) {
      setPinError('Masukkan PIN Admin terlebih dahulu.');
      return;
    }

    setPinSubmitting(true);
    setPinError(null);

    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          action: pinMode === 'needs_setup' ? 'setup' : 'verify',
          pin: trimmedPin,
        }),
      });

      const data = (await res.json()) as {
        unlocked?: boolean;
        unlockToken?: string;
        pinMode?: 'env' | 'db';
        error?: string;
      };

      if (!res.ok || !data.unlocked || !data.unlockToken) {
        setPinError(data.error || 'Gagal memverifikasi PIN Admin.');
        if (res.status === 409) {
          void verifyAdminSession(user);
        }
        return;
      }

      setUnlockToken(data.unlockToken);
      if (data.pinMode) setPinMode(data.pinMode);
      setPinInput('');
      setConfirmPinInput('');
      await fetchOverview(user, data.unlockToken, selectedRange);
    } catch {
      setPinError('Terjadi kendala koneksi saat memverifikasi PIN Admin.');
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleChangeRange = (nextRange: AdminTimeRange) => {
    setSelectedRange(nextRange);
    if (user && unlockToken) {
      void fetchOverview(user, unlockToken, nextRange, { silent: true });
    }
  };

  const filteredDevices = useMemo(() => {
    if (!overview) return [];
    const q = searchTerm.trim().toLowerCase();
    return overview.devices.filter((d) => {
      if (filterTab === 'signed_in' && !d.isSignedIn) return false;
      if (filterTab === 'guest' && d.isSignedIn) return false;
      if (!q) return true;
      const hay = [
        d.deviceLabel,
        d.osName,
        d.browserName,
        d.deviceType,
        d.locationLabel,
        d.user?.email ?? '',
        d.user?.displayName ?? '',
        d.deviceId,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [overview, filterTab, searchTerm]);

  const filteredAccounts = useMemo(() => {
    if (!overview) return [];
    const q = searchTerm.trim().toLowerCase();
    return overview.accounts.filter((a) => {
      if (!q) return true;
      return `${a.email} ${a.displayName ?? ''}`.toLowerCase().includes(q);
    });
  }, [overview, searchTerm]);

  return (
    <div className="min-h-screen bg-white text-[#1f1f1f] dark:bg-[#131314] dark:text-[#e3e3e3]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-[#2e3033] dark:bg-[#131314]/95">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="font-display text-base font-semibold tracking-tight text-[#1f1f1f] dark:text-[#e3e3e3] whitespace-nowrap shrink-0"
          >
            IlhamGPT Admin
          </Link>

          <nav
            aria-label="Navigasi Panel Admin"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-[#9aa0a6]"
          >
            <Link
              href="/"
              className="hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] transition-colors whitespace-nowrap shrink-0"
            >
              Ruang Kerja
            </Link>
            <Link
              href="/fitur"
              className="hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] transition-colors whitespace-nowrap shrink-0"
            >
              Fitur
            </Link>
            <Link
              href="/panduan"
              className="hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3] transition-colors whitespace-nowrap shrink-0"
            >
              Panduan
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="inline-flex md:hidden min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:text-[#e3e3e3] dark:hover:bg-[#1e1f20] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Chat</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#1e1f20]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <GoogleSignInButton
              user={user}
              loading={authLoading}
              syncMode={overview?.databaseConfigured ? 'cloud' : 'local'}
              isDark={isDark}
              isAdmin={isAdmin}
              onSignIn={handleSignIn}
              onSwitchAccount={handleSignIn}
              onSignOut={handleSignOut}
              onToggleTheme={toggleTheme}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {!authReady || checkingSession ? (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-[#f8fafc] p-8 text-center dark:border-[#2e3033] dark:bg-[#1e1f20]">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#1a73e8] dark:text-[#8ab4f8]" />
            <h1 className="mt-4 font-display text-lg font-semibold">
              Memeriksa Sesi Administrator
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-[#9aa0a6]">
              Memvalidasi identitas akun Google dan status keamanan panel admin.
            </p>
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-[#f8fafc] p-6 sm:p-8 dark:border-[#2e3033] dark:bg-[#1e1f20]">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#8ab4f8]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-balance">
              Masuk ke Panel Admin IlhamGPT
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
              Panel ini dilindungi oleh verifikasi dua lapis: akun Google administrator yang terdaftar dan PIN rahasia admin.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authLoading}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1557b0] disabled:opacity-60 dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors whitespace-nowrap"
              >
                {authLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>Masuk dengan Google</span>
              </button>

              <Link
                href="/"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali ke Ruang Kerja</span>
              </Link>
            </div>
          </div>
        ) : !isAdmin ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-[#f8fafc] p-6 sm:p-8 dark:border-[#2e3033] dark:bg-[#1e1f20]">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 dark:border-red-900/50 dark:bg-[#131314] dark:text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-balance">
              Akses Ditolak
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
              {sessionError ||
                'Akun Google yang sedang masuk tidak memiliki izin administrator untuk membuka Panel Admin.'}
            </p>
            <div className="mt-4 text-xs text-slate-500 dark:text-[#9aa0a6]">
              Akun aktif: <span className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">{user.email}</span>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] whitespace-nowrap"
              >
                Ganti Akun Google
              </button>
              <Link
                href="/"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali ke Ruang Kerja</span>
              </Link>
            </div>
          </div>
        ) : !unlockToken ? (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-[#f8fafc] p-6 sm:p-8 dark:border-[#2e3033] dark:bg-[#1e1f20]">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#8ab4f8]">
              <KeyRound className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-xl font-semibold tracking-tight text-balance">
              {pinMode === 'needs_setup'
                ? 'Buat PIN Admin Pertama Kali'
                : 'Verifikasi PIN Admin'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-[#9aa0a6]">
              {pinMode === 'needs_setup'
                ? 'Akun Google Anda terverifikasi sebagai admin. Buat PIN rahasia (minimal 6 karakter) sebagai kunci lapis kedua.'
                : 'Akun Google Anda terverifikasi. Masukkan PIN rahasia admin untuk membuka data pengunjung dan perangkat.'}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-[#9aa0a6]">
              Masuk sebagai <span className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">{user.email}</span>
            </p>

            <form onSubmit={handlePinSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="admin-pin-input"
                  className="block text-xs font-medium text-slate-700 dark:text-[#c4c7c5]"
                >
                  {pinMode === 'needs_setup' ? 'PIN Admin Baru' : 'PIN Admin'}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="admin-pin-input"
                    type={showPin ? 'text' : 'password'}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    autoComplete={pinMode === 'needs_setup' ? 'new-password' : 'current-password'}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-[#1f1f1f] outline-none focus:border-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 hover:text-slate-700 dark:text-[#9aa0a6]"
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {pinMode === 'needs_setup' && (
                <div>
                  <label
                    htmlFor="admin-pin-confirm"
                    className="block text-xs font-medium text-slate-700 dark:text-[#c4c7c5]"
                  >
                    Konfirmasi PIN Admin Baru
                  </label>
                  <input
                    id="admin-pin-confirm"
                    type={showPin ? 'text' : 'password'}
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Ulangi PIN Admin"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#1f1f1f] outline-none focus:border-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
                  />
                </div>
              )}

              {pinError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                >
                  {pinError}
                </div>
              )}

              <button
                type="submit"
                disabled={pinSubmitting}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1557b0] disabled:opacity-60 dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors"
              >
                {pinSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span>
                  {pinMode === 'needs_setup'
                    ? 'Simpan PIN & Buka Panel'
                    : 'Buka Panel Admin'}
                </span>
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Dashboard Header */}
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-[#2e3033]">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl text-balance">
                  Analitik Pengunjung & Akun Pengguna
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-[#9aa0a6]">
                  <span>Admin: {user.email}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {liveSyncEnabled ? 'Live Real-Time (5 dtk)' : 'Live Dijeda'} · Pembaruan terakhir {formatClockId(lastSyncedAt)}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Privasi Terjaga (Tanpa isi chat)</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeSection === 'analytics' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setLiveSyncEnabled((v) => !v)}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] whitespace-nowrap"
                    >
                      {liveSyncEnabled ? (
                        <>
                          <Pause className="h-3.5 w-3.5 text-slate-500" />
                          <span>Jeda Live</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Aktifkan Live</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        unlockToken &&
                        fetchOverview(user, unlockToken, selectedRange)
                      }
                      disabled={overviewLoading}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-[#1f1f1f] hover:bg-slate-50 disabled:opacity-60 dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${overviewLoading || backgroundSyncing ? 'animate-spin' : ''}`}
                      />
                      <span>Muat Ulang</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setUnlockToken(null);
                    setOverview(null);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#1a73e8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] whitespace-nowrap"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Kunci Panel</span>
                </button>
              </div>
            </div>

            {/* Admin Section Switcher: Analitik vs Otak IlhamGPT */}
            <div
              role="tablist"
              aria-label="Bagian Panel Admin"
              className="inline-flex w-full sm:w-auto items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#2e3033] dark:bg-[#1e1f20]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'analytics'}
                onClick={() => setActiveSection('analytics')}
                className={`flex flex-1 sm:flex-initial min-h-[38px] items-center justify-center gap-2 rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeSection === 'analytics'
                    ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#131314] dark:text-[#e3e3e3]'
                    : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Analitik & Perangkat</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'brain'}
                onClick={() => setActiveSection('brain')}
                className={`flex flex-1 sm:flex-initial min-h-[38px] items-center justify-center gap-2 rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeSection === 'brain'
                    ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#131314] dark:text-[#e3e3e3]'
                    : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>
                  Otak IlhamGPT{knowledgeCount !== null ? ` (${knowledgeCount})` : ''}
                </span>
              </button>
            </div>

            <AdminKnowledgeSection
              user={user}
              unlockToken={unlockToken}
              visible={activeSection === 'brain'}
              onCountChange={setKnowledgeCount}
              onUnauthorized={handleUnauthorized}
            />

            {activeSection === 'analytics' && overviewError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
              >
                {overviewError}
              </div>
            )}

            {activeSection === 'analytics' && overview && !overview.databaseConfigured && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
                Database PostgreSQL belum tersambung di lingkungan ini. Hubungkan variabel <span className="font-mono font-medium">DATABASE_URL</span> di Vercel agar riwayat pengunjung, grafik waktu, dan akun Google tersimpan permanen.
              </div>
            )}

            {activeSection === 'analytics' && overviewLoading && !overview ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="h-32 animate-pulse rounded-xl border border-slate-200 bg-[#f8fafc] dark:border-[#2e3033] dark:bg-[#1e1f20]"
                  />
                ))}
              </div>
            ) : activeSection === 'analytics' && overview ? (
              <>
                {/* 5 KPI Summary Strip (All-Time / Keseluruhan) */}
                <section aria-label="Ringkasan statistik keseluruhan">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
                        <span>Total Jumlah Pengunjung</span>
                        <UserCheck className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                      </div>
                      <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
                        {overview.summary.totalVisitors}
                      </p>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-500 tabular-nums dark:text-[#9aa0a6]">
                        {overview.summary.signedInAccountsCount} akun login + {overview.summary.guestDevices} perangkat tamu (keseluruhan)
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
                        <span>Total Kunjungan</span>
                        <Globe className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                      </div>
                      <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
                        {overview.summary.totalVisits}
                      </p>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-[#9aa0a6]">
                        Berapa Kali Semua Orang Mengakses Website Ini, Dihitung Total
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
                        <span>Akun Google Masuk</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
                        {overview.summary.signedInAccountsCount}
                      </p>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-500 tabular-nums dark:text-[#9aa0a6]">
                        Dihitung per akun dari {overview.summary.signedInDevices} sesi perangkat tercatat
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
                        <span>Belum Masuk Google</span>
                        <Users className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      </div>
                      <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
                        {overview.summary.guestDevices}
                      </p>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-[#9aa0a6]">
                        Perangkat akses tamu tanpa login Google
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
                        <span>Total Aktivitas Chat</span>
                        <MessageSquare className="h-4 w-4 text-[#10b981] dark:text-emerald-400" />
                      </div>
                      <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
                        {overview.summary.totalMessages}
                      </p>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-[#9aa0a6]">
                        Total seluruh pesan chat nyata (riwayat & real-time)
                      </p>
                    </div>
                  </div>
                </section>

                {/* Animated Real-Time Bar & Donut Charts */}
                <AdminChartsSection
                  charts={overview.charts}
                  selectedRange={selectedRange}
                  onChangeRange={handleChangeRange}
                  isSyncing={backgroundSyncing}
                />

                {/* Most Active Devices Section */}
                <section
                  aria-label="Perangkat paling sering menggunakan"
                  className="rounded-xl border border-slate-200 bg-white dark:border-[#2e3033] dark:bg-[#1e1f20]"
                >
                  <div className="border-b border-slate-200 px-5 py-4 dark:border-[#2e3033]">
                    <h2 className="font-display text-base font-semibold">
                      Perangkat Paling Sering Menggunakan IlhamGPT
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9aa0a6]">
                      Diurutkan berdasarkan jumlah chat nyata dan frekuensi kunjungan (bot & crawler otomatis disaring).
                    </p>
                  </div>

                  {overview.topDevices.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500 dark:text-[#9aa0a6]">
                      Belum ada aktivitas perangkat manusia yang terekam. Data muncul otomatis saat pengunjung membuka atau mengirim chat di IlhamGPT.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-[#2e3033]">
                      {overview.topDevices.map((dev, index) => (
                        <div
                          key={dev.id}
                          className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-6 shrink-0 font-mono text-xs font-medium text-slate-400 tabular-nums">
                              #{index + 1}
                            </span>
                            <DeviceCategoryIcon type={dev.deviceType} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                                {dev.deviceLabel}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-[#9aa0a6]">
                                <span>{dev.deviceType}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {dev.user ? dev.user.email : 'Belum Masuk Google (Tamu)'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{dev.locationLabel}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 pl-9 sm:pl-0 text-xs tabular-nums shrink-0">
                            <div className="text-right">
                              <span className="font-mono font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                                {dev.messageCount}
                              </span>{' '}
                              <span className="text-slate-500 dark:text-[#9aa0a6]">chat</span>
                            </div>
                            <div className="text-right">
                              <span className="font-mono font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                                {dev.visitCount}
                              </span>{' '}
                              <span className="text-slate-500 dark:text-[#9aa0a6]">kunjungan</span>
                            </div>
                            <div className="hidden md:block text-slate-500 dark:text-[#9aa0a6]">
                              {formatDateTimeId(dev.lastSeenAt)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Filter + Search + Full Table */}
                <section
                  aria-label="Daftar lengkap perangkat dan akun"
                  className="rounded-xl border border-slate-200 bg-white dark:border-[#2e3033] dark:bg-[#1e1f20]"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e3033]">
                    <div
                      role="tablist"
                      aria-label="Filter status perangkat"
                      className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#131314]"
                    >
                      {(
                        [
                          { id: 'all', label: `Semua Perangkat (${overview.devices.length})` },
                          { id: 'signed_in', label: `Masuk Google (${overview.summary.signedInDevices})` },
                          { id: 'guest', label: `Belum Masuk (${overview.summary.guestDevices})` },
                          { id: 'accounts', label: `Email Google (${overview.accounts.length})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={filterTab === tab.id}
                          onClick={() => setFilterTab(tab.id)}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            filterTab === tab.id
                              ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                              : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Cari email, OS, browser, atau zona..."
                        aria-label="Cari perangkat atau email Google"
                        className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-[#1f1f1f] outline-none focus:border-[#1a73e8] dark:border-[#3c4043] dark:bg-[#131314] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
                      />
                    </div>
                  </div>

                  {filterTab === 'accounts' ? (
                    filteredAccounts.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500 dark:text-[#9aa0a6]">
                        Belum ada akun Google yang cocok dengan pencarian Anda.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-[#2e3033]">
                        {filteredAccounts.map((acc) => (
                          <div
                            key={acc.id}
                            className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              {acc.photoUrl && /^https:\/\//i.test(acc.photoUrl) ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={acc.photoUrl}
                                  alt={acc.displayName || acc.email}
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-9 shrink-0 rounded-full object-cover"
                                />
                              ) : (
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1a73e8]/10 text-xs font-semibold text-[#1a73e8] dark:bg-[#8ab4f8]/15 dark:text-[#8ab4f8]">
                                  <Mail className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                                  {acc.email}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-[#9aa0a6]">
                                  <span>{acc.displayName || 'Pengguna Google'}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>Terdaftar {formatDateTimeId(acc.createdAt)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-4 pl-12 sm:pl-0 text-xs tabular-nums shrink-0">
                              <span>
                                <strong className="font-mono">{acc.deviceCount}</strong>{' '}
                                <span className="text-slate-500 dark:text-[#9aa0a6]">
                                  {acc.hasInferredHistoricalDevice
                                    ? 'perangkat (riwayat lama)'
                                    : 'perangkat'}
                                </span>
                              </span>
                              <span>
                                <strong className="font-mono">{acc.totalMessages}</strong>{' '}
                                <span className="text-slate-500 dark:text-[#9aa0a6]">chat</span>
                              </span>
                              <span className="text-slate-500 dark:text-[#9aa0a6]">
                                {acc.lastSeenAt
                                  ? `Aktif ${formatDateTimeId(acc.lastSeenAt)}`
                                  : 'Belum ada aktivitas'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  ) : filteredDevices.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500 dark:text-[#9aa0a6]">
                      Tidak ada perangkat yang cocok dengan filter saat ini.
                    </div>
                  ) : (
                    <>
                      {/* Desktop High-Density Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-[#f8fafc] text-slate-500 dark:border-[#2e3033] dark:bg-[#131314] dark:text-[#9aa0a6]">
                              <th className="px-5 py-3 font-medium">Perangkat</th>
                              <th className="px-4 py-3 font-medium">Status & Email Google</th>
                              <th className="px-4 py-3 font-medium">Negara & Zona Waktu</th>
                              <th className="px-4 py-3 text-right font-medium">Kunjungan</th>
                              <th className="px-4 py-3 text-right font-medium">Total Chat</th>
                              <th className="px-5 py-3 text-right font-medium">Terakhir Aktif</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-[#2e3033]">
                            {filteredDevices.map((dev) => (
                              <tr
                                key={dev.id}
                                className="hover:bg-slate-50/80 dark:hover:bg-[#282a2c]/60 transition-colors"
                              >
                                <td className="px-5 py-3">
                                  <div className="flex items-center gap-2.5">
                                    <DeviceCategoryIcon type={dev.deviceType} />
                                    <div>
                                      <p className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                                        {dev.deviceLabel}
                                      </p>
                                      <p className="font-mono text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                                        {dev.deviceType} · {dev.deviceId.slice(0, 14)}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  {dev.user ? (
                                    <div>
                                      <div className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                        <span>{dev.user.email}</span>
                                      </div>
                                      {dev.user.displayName && (
                                        <p className="pl-5 text-[11px] text-slate-500 dark:text-[#9aa0a6]">
                                          {dev.user.displayName}
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-slate-500 dark:text-[#9aa0a6]">
                                      Belum Masuk Google (Tamu)
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-slate-600 dark:text-[#c4c7c5]">
                                  {dev.locationLabel}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                                  {dev.visitCount}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                                  {dev.messageCount}
                                </td>
                                <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-[#9aa0a6] whitespace-nowrap">
                                  {formatDateTimeId(dev.lastSeenAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Stacked Rows (Zero Horizontal Scroll) */}
                      <div className="divide-y divide-slate-200 md:hidden dark:divide-[#2e3033]">
                        {filteredDevices.map((dev) => (
                          <div key={dev.id} className="space-y-2 p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <DeviceCategoryIcon type={dev.deviceType} />
                                <p className="truncate text-sm font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                                  {dev.deviceLabel}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums dark:text-[#9aa0a6]">
                                {dev.messageCount} chat · {dev.visitCount} kunj.
                              </span>
                            </div>

                            <div className="text-xs">
                              {dev.user ? (
                                <p className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 break-all">
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>{dev.user.email}</span>
                                </p>
                              ) : (
                                <p className="text-slate-500 dark:text-[#9aa0a6]">
                                  Belum Masuk Google (Tamu)
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 tabular-nums dark:text-[#9aa0a6]">
                              <span>{formatDateTimeId(dev.lastSeenAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{dev.locationLabel}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              </>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
