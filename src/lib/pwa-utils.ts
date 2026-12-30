export type InstallButtonStatus = 'hidden' | 'installed' | 'prompt' | 'guide';
export type ManualInstallPlatform = 'ios' | 'inapp' | 'chromium' | 'other';

export const SPLASH_SESSION_KEY = 'ilhamgpt_splash_shown_v1';
export const WELCOME_SEEN_KEY = 'ilhamgpt_welcome_seen_v1';
export const MANIFEST_URL = 'https://ilham-gpt.vercel.app/manifest.webmanifest';

export interface RelatedApplicationLike {
  platform?: string;
  url?: string;
  id?: string;
}

export function isStandaloneMode(win?: {
  matchMedia?: (query: string) => { matches: boolean };
  navigator?: { standalone?: boolean };
}): boolean {
  const target = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!target) return false;
  try {
    if (target.matchMedia?.('(display-mode: standalone)').matches) {
      return true;
    }
  } catch {
    // Ignore matchMedia failures
  }
  return (target.navigator as { standalone?: boolean } | undefined)?.standalone === true;
}

export function isReloadNavigation(perf?: {
  getEntriesByType?: (type: string) => ReadonlyArray<{ type?: string } | PerformanceEntry>;
}): boolean {
  const target = perf ?? (typeof performance !== 'undefined' ? performance : undefined);
  if (!target?.getEntriesByType) return false;
  try {
    const entries = target.getEntriesByType('navigation');
    const first = entries[0] as { type?: string } | undefined;
    return entries.length > 0 && first?.type === 'reload';
  } catch {
    return false;
  }
}

export function parseQueryFlags(search: string): {
  splash: boolean;
  welcome: boolean;
  autostart: boolean;
} {
  const params = new URLSearchParams(search);
  return {
    splash: params.get('splash') === '1',
    welcome: params.get('welcome') === '1',
    autostart: params.get('autostart') === '1',
  };
}

export function stripQueryParams(search: string, keys: string[]): string {
  const params = new URLSearchParams(search);
  let changed = false;
  for (const key of keys) {
    if (params.has(key)) {
      params.delete(key);
      changed = true;
    }
  }
  if (!changed) return search;
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

export function shouldShowSplashIntro(options: {
  standalone: boolean;
  isReload: boolean;
  alreadyShownInSession: boolean;
  search: string;
}): boolean {
  const flags = parseQueryFlags(options.search);
  if (flags.autostart) return false;
  if (options.isReload) return false;
  if (flags.splash) return true;
  if (!options.standalone) return false;
  return !options.alreadyShownInSession;
}

export function shouldShowWelcomeOnboarding(options: {
  standalone: boolean;
  hasSeenWelcome: boolean;
  isLoggedIn: boolean;
  search: string;
}): boolean {
  const flags = parseQueryFlags(options.search);
  if (flags.autostart) return false;
  if (flags.welcome) return true;
  if (!options.standalone) return false;
  if (options.hasSeenWelcome) return false;
  if (options.isLoggedIn) return false;
  return true;
}

export function resolveInstallButtonStatus(options: {
  standalone: boolean;
  installed: boolean;
  hasDeferredPrompt: boolean;
}): InstallButtonStatus {
  if (options.standalone) return 'hidden';
  if (options.installed) return 'installed';
  if (options.hasDeferredPrompt) return 'prompt';
  return 'guide';
}

export function isRelatedAppInstalled(
  apps: RelatedApplicationLike[],
  expectedManifestUrl = MANIFEST_URL
): boolean {
  if (!Array.isArray(apps) || apps.length === 0) return false;
  const targetNormalized = expectedManifestUrl.toLowerCase().replace(/\/+$/, '');
  return apps.some((app) => {
    const appUrl = (app.url ?? '').toLowerCase().replace(/\/+$/, '');
    if (appUrl && (appUrl === targetNormalized || appUrl.includes('ilham-gpt.vercel.app/manifest'))) {
      return true;
    }
    return app.id === '/' && app.platform === 'webapp';
  });
}

export function detectManualInstallPlatform(userAgent = ''): ManualInstallPlatform {
  const ua = userAgent.toLowerCase();
  if (
    /(instagram|fban|fbav|tiktok|bytedance|line\/|twitter|snapchat|whatsapp|micromessenger|wv\))/i.test(
      ua
    )
  ) {
    return 'inapp';
  }
  const isIOS = /iphone|ipad|ipod/.test(ua);
  if (isIOS && /safari/.test(ua) && !/crios|fxios|edgios|opios/.test(ua)) {
    return 'ios';
  }
  if (isIOS) {
    return 'ios';
  }
  if (/chrome|chromium|edg|brave|opera|opr|samsungbrowser/.test(ua)) {
    return 'chromium';
  }
  return 'other';
}

export function cleanUrlQueryParams(keys: string[]): void {
  if (typeof window === 'undefined') return;
  const nextSearch = stripQueryParams(window.location.search, keys);
  if (nextSearch === window.location.search) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  try {
    window.history.replaceState(window.history.state, '', nextUrl);
  } catch {
    // Ignore history restrictions in sandboxed frames
  }
}

export function lockDocumentScroll(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  const html = document.documentElement;
  const body = document.body;
  const scrollY = window.scrollY || window.pageYOffset || 0;

  const prev = {
    htmlOverflow: html.style.overflow,
    htmlOverscroll: html.style.overscrollBehavior,
    bodyOverflow: body.style.overflow,
    bodyOverscroll: body.style.overscrollBehavior,
    bodyPosition: body.style.position,
    bodyTop: body.style.top,
    bodyLeft: body.style.left,
    bodyRight: body.style.right,
    bodyWidth: body.style.width,
  };

  html.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'none';
  body.style.overflow = 'hidden';
  body.style.overscrollBehavior = 'none';
  body.style.position = 'fixed';
  body.style.top = `-${scrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';

  return () => {
    html.style.overflow = prev.htmlOverflow;
    html.style.overscrollBehavior = prev.htmlOverscroll;
    body.style.overflow = prev.bodyOverflow;
    body.style.overscrollBehavior = prev.bodyOverscroll;
    body.style.position = prev.bodyPosition;
    body.style.top = prev.bodyTop;
    body.style.left = prev.bodyLeft;
    body.style.right = prev.bodyRight;
    body.style.width = prev.bodyWidth;
    window.scrollTo(0, scrollY);
  };
}
