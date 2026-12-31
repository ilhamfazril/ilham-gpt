'use client';

import {
  CheckCircle2,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  cleanUrlQueryParams,
  detectManualInstallPlatform,
  type InstallButtonStatus,
  isRelatedAppInstalled,
  isReloadNavigation,
  isStandaloneMode,
  lockDocumentScroll,
  type ManualInstallPlatform,
  type RelatedApplicationLike,
  resolveInstallButtonStatus,
  shouldShowSplashIntro,
  shouldShowWelcomeOnboarding,
  SPLASH_SESSION_KEY,
  WELCOME_SEEN_KEY,
} from '@/lib/pwa-utils';
import { AppSplashIntro } from './AppSplashIntro';
import { WelcomeOnboardingModal } from './WelcomeOnboardingModal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorWithPwa extends Navigator {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<RelatedApplicationLike[]>;
}

interface PwaContextValue {
  isStandalone: boolean;
  installStatus: InstallButtonStatus;
  platform: ManualInstallPlatform;
  showSplash: boolean;
  showWelcome: boolean;
  triggerInstall: () => Promise<void>;
  openInstalledModal: () => void;
  openGuideModal: () => void;
  dismissWelcome: () => void;
  registerAuthState: (opts: {
    loggedIn: boolean;
    authReady: boolean;
    signIn?: () => Promise<void> | void;
    signingIn?: boolean;
  }) => void;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export function usePwa(): PwaContextValue {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    return {
      isStandalone: false,
      installStatus: 'guide',
      platform: 'other',
      showSplash: false,
      showWelcome: false,
      triggerInstall: async () => {},
      openInstalledModal: () => {},
      openGuideModal: () => {},
      dismissWelcome: () => {},
      registerAuthState: () => {},
    };
  }
  return ctx;
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<ManualInstallPlatform>('other');
  const [isOffline, setIsOffline] = useState(false);

  const [installedModalOpen, setInstalledModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  const [showSplash, setShowSplash] = useState(false);
  const [splashFading, setSplashFading] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [welcomeEligible, setWelcomeEligible] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);

  const [authLoggedIn, setAuthLoggedIn] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const signInHandlerRef = useRef<(() => Promise<void> | void) | null>(null);
  const installedViaApiRef = useRef(false);

  const checkRelatedApps = useCallback(async (allowResetIfEmpty: boolean) => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as NavigatorWithPwa;
    if (typeof nav.getInstalledRelatedApps !== 'function') return;
    try {
      const apps = await nav.getInstalledRelatedApps();
      if (isRelatedAppInstalled(apps)) {
        installedViaApiRef.current = true;
        setIsInstalled(true);
      } else if (allowResetIfEmpty || installedViaApiRef.current) {
        installedViaApiRef.current = false;
        setIsInstalled(false);
      }
    } catch {
      // Ignore browser API errors gracefully
    }
  }, []);

  // Register silent auto-update SW + detect standalone/splash/welcome/online state
  useEffect(() => {
    setMounted(true);

    const standalone = isStandaloneMode();
    setIsStandalone(standalone);
    setPlatform(detectManualInstallPlatform(navigator.userAgent));
    setIsOffline(!navigator.onLine);

    // Silent Service Worker registration (no update toast / no forced reload)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((registration) => {
          registration.update().catch(() => {});
        })
        .catch(() => {});
    }

    // Check Splash & Welcome eligibility on initial load
    const search = window.location.search;
    const isReload = isReloadNavigation();
    let alreadyShownSplash = false;
    let hasSeenWelcome = false;
    try {
      alreadyShownSplash = sessionStorage.getItem(SPLASH_SESSION_KEY) === '1';
      hasSeenWelcome = localStorage.getItem(WELCOME_SEEN_KEY) === '1';
    } catch {
      // Ignore storage access failures
    }

    const shouldSplash = shouldShowSplashIntro({
      standalone,
      isReload,
      alreadyShownInSession: alreadyShownSplash,
      search,
    });

    if (shouldSplash) {
      try {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      setShowSplash(true);
    } else {
      delete document.documentElement.dataset.splashBoot;
      setSplashDone(true);
    }

    const shouldWelcome = shouldShowWelcomeOnboarding({
      standalone,
      hasSeenWelcome,
      isLoggedIn: false,
      search,
    });
    setWelcomeEligible(shouldWelcome);

    if (!standalone) {
      void checkRelatedApps(false);
    }

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      // If prompt reappears, app was uninstalled -> reset installed state
      installedViaApiRef.current = false;
      setIsInstalled(false);
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setGuideModalOpen(false);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isStandaloneMode()) {
        void checkRelatedApps(true);
      }
    };

    const onFocus = () => {
      if (!isStandaloneMode()) {
        void checkRelatedApps(true);
      }
    };

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayModeChange = (e: MediaQueryListEvent) => {
      setIsStandalone(e.matches || (navigator as NavigatorWithPwa).standalone === true);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    mediaQuery?.addEventListener?.('change', onDisplayModeChange);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      mediaQuery?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, [checkRelatedApps]);

  // Lock scroll when either install modal is open
  useEffect(() => {
    if (!installedModalOpen && !guideModalOpen) return;
    const unlock = lockDocumentScroll();
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInstalledModalOpen(false);
        setGuideModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('keydown', handleEsc);
      unlock();
    };
  }, [installedModalOpen, guideModalOpen]);

  const dismissWelcome = useCallback(() => {
    setWelcomeDismissed(true);
    setWelcomeEligible(false);
    try {
      localStorage.setItem(WELCOME_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    cleanUrlQueryParams(['welcome', 'splash']);
  }, []);

  const handleSplashFadeStart = useCallback(() => {
    setSplashFading(true);
  }, []);

  const handleSplashComplete = useCallback(() => {
    delete document.documentElement.dataset.splashBoot;
    setShowSplash(false);
    setSplashFading(false);
    setSplashDone(true);
  }, []);

  const registerAuthState = useCallback(
    (opts: {
      loggedIn: boolean;
      authReady: boolean;
      signIn?: () => Promise<void> | void;
      signingIn?: boolean;
    }) => {
      setAuthLoggedIn(opts.loggedIn);
      if (typeof opts.signingIn === 'boolean') {
        setSigningIn(opts.signingIn);
      }
      if (opts.signIn) {
        signInHandlerRef.current = opts.signIn;
      }
      if (opts.loggedIn && welcomeEligible && !welcomeDismissed) {
        const hasForceWelcome =
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('welcome') === '1';
        if (!hasForceWelcome) {
          dismissWelcome();
        }
      }
    },
    [welcomeEligible, welcomeDismissed, dismissWelcome]
  );

  const handleWelcomeSignIn = useCallback(async () => {
    if (signInHandlerRef.current) {
      await signInHandlerRef.current();
    } else {
      setSigningIn(true);
      try {
        const [{ signInWithPopup }, { getFirebaseClient }] = await Promise.all([
          import('firebase/auth'),
          import('@/lib/firebase'),
        ]);
        const client = getFirebaseClient();
        if (client) {
          const cred = await signInWithPopup(client.auth, client.googleAuthProvider);
          if (cred?.user) {
            dismissWelcome();
          }
        }
      } catch {
        // Ignore popup cancel gracefully
      } finally {
        setSigningIn(false);
      }
    }
  }, [dismissWelcome]);

  const installStatus = useMemo(
    () =>
      resolveInstallButtonStatus({
        standalone: isStandalone,
        installed: isInstalled,
        hasDeferredPrompt: Boolean(deferredPrompt),
      }),
    [isStandalone, isInstalled, deferredPrompt]
  );

  const triggerInstall = useCallback(async () => {
    if (installStatus === 'hidden') return;
    if (installStatus === 'installed') {
      setInstalledModalOpen(true);
      return;
    }
    if (installStatus === 'prompt' && deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setIsInstalled(true);
          setDeferredPrompt(null);
        }
      } catch {
        setGuideModalOpen(true);
      }
      return;
    }
    setGuideModalOpen(true);
  }, [installStatus, deferredPrompt]);

  const showWelcome =
    mounted &&
    (splashDone || splashFading) &&
    welcomeEligible &&
    !welcomeDismissed &&
    !(authLoggedIn && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('welcome') !== '1');

  const hideAppShell = showWelcome || (showSplash && !splashFading);

  const value = useMemo<PwaContextValue>(
    () => ({
      isStandalone,
      installStatus,
      platform,
      showSplash,
      showWelcome,
      triggerInstall,
      openInstalledModal: () => setInstalledModalOpen(true),
      openGuideModal: () => setGuideModalOpen(true),
      dismissWelcome,
      registerAuthState,
    }),
    [
      isStandalone,
      installStatus,
      platform,
      showSplash,
      showWelcome,
      triggerInstall,
      dismissWelcome,
      registerAuthState,
    ]
  );

  return (
    <PwaContext.Provider value={value}>
      <div
        id="ilham-app-shell"
        className={hideAppShell ? 'invisible pointer-events-none' : undefined}
        aria-hidden={hideAppShell ? true : undefined}
      >
        {children}
      </div>

      <AppSplashIntro
        visible={showSplash}
        onFadeStart={handleSplashFadeStart}
        onComplete={handleSplashComplete}
      />

      <WelcomeOnboardingModal
        visible={showWelcome}
        signingIn={signingIn}
        onSignIn={handleWelcomeSignIn}
        onDismiss={dismissWelcome}
      />

      {/* Offline-only subtle notice (never shows "Versi baru tersedia") */}
      {mounted && isOffline && !showSplash && !showWelcome && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-[150] -translate-x-1/2 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-[#1e1f20]/95 px-3.5 py-1.5 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-sm whitespace-nowrap"
        >
          <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>Sedang offline</span>
        </div>
      )}

      {/* Installed confirmation modal */}
      {mounted &&
        installedModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            onClick={() => setInstalledModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-installed-title"
              data-testid="pwa-installed-modal"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-[#3c4043] dark:bg-[#1e1f20]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <h2
                    id="pwa-installed-title"
                    className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]"
                  >
                    Aplikasi Terpasang
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInstalledModalOpen(false)}
                  aria-label="Tutup dialog"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#282a2c] dark:hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-[#c4c7c5]">
                Anda telah menginstall aplikasi IlhamGPT di perangkat ini. Anda dapat membukanya langsung dari layar utama kapan saja.
              </p>
              <button
                type="button"
                onClick={() => setInstalledModalOpen(false)}
                className="mt-5 inline-flex min-h-[42px] w-full items-center justify-center rounded-full bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors"
              >
                Mengerti
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Manual 2-step install guide modal */}
      {mounted &&
        guideModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            onClick={() => setGuideModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-guide-title"
              data-testid="pwa-guide-modal"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-[#3c4043] dark:bg-[#1e1f20]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="h-5 w-5 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                  <h2
                    id="pwa-guide-title"
                    className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]"
                  >
                    Pasang Aplikasi IlhamGPT
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideModalOpen(false)}
                  aria-label="Tutup panduan instalasi"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#282a2c] dark:hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3.5 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-[#c4c7c5]">
                {platform === 'ios' ? (
                  <>
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#f8fafc] p-3 dark:bg-[#282a2c]">
                      <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                      <p>
                        <strong className="font-semibold text-[#1f1f1f] dark:text-white">
                          1. Ketuk tombol Bagikan
                        </strong>{' '}
                        di bilah bawah Safari.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#f8fafc] p-3 dark:bg-[#282a2c]">
                      <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                      <p>
                        <strong className="font-semibold text-[#1f1f1f] dark:text-white">
                          2. Pilih Tambah ke Layar Utama
                        </strong>{' '}
                        lalu ketuk Tambah.
                      </p>
                    </div>
                  </>
                ) : platform === 'inapp' ? (
                  <>
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#f8fafc] p-3 dark:bg-[#282a2c]">
                      <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                      <p>
                        <strong className="font-semibold text-[#1f1f1f] dark:text-white">
                          1. Buka di browser utama
                        </strong>{' '}
                        (Chrome atau Safari) lewat menu titik tiga.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#f8fafc] p-3 dark:bg-[#282a2c]">
                      <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                      <p>
                        <strong className="font-semibold text-[#1f1f1f] dark:text-white">
                          2. Pilih Pasang Aplikasi
                        </strong>{' '}
                        atau Tambah ke Layar Utama.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#f8fafc] p-3 dark:bg-[#282a2c]">
                      <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                      <p>
                        <strong className="font-semibold text-[#1f1f1f] dark:text-white">
                          1. Buka menu browser (⋮)
                        </strong>{' '}
                        atau ikon instal di sisi kanan bilah alamat.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#f8fafc] p-3 dark:bg-[#282a2c]">
                      <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                      <p>
                        <strong className="font-semibold text-[#1f1f1f] dark:text-white">
                          2. Pilih Pasang Aplikasi
                        </strong>{' '}
                        / Tambah ke Layar Utama untuk membuka seperti aplikasi.
                      </p>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="mt-5 inline-flex min-h-[42px] w-full items-center justify-center rounded-full bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors"
              >
                Mengerti
              </button>
            </div>
          </div>,
          document.body
        )}
    </PwaContext.Provider>
  );
}
