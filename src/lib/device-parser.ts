export type DeviceCategory = 'Mobile' | 'Tablet' | 'Desktop';

export interface ParsedDeviceSummary {
  deviceType: DeviceCategory;
  osName: string;
  browserName: string;
  deviceLabel: string;
}

const BOT_UA_PATTERN =
  /(bot\b|crawler|spider|slurp|headlesschrome|playwright|puppeteer|phantomjs|selenium|webdriver|lighthouse|pagespeed|pingdom|uptimerobot|vercel-screenshot|vercel|google-inspectiontool|facebookexternalhit|twitterbot|whatsapp|telegrambot|discordbot|slackbot|linkedinbot|curl\/|wget\/|python-requests|axios\/|node-fetch|go-http-client|java\/|ahrefs|semrush|mj12bot|bytespider|gptbot|claudebot|bingpreview)/i;

const INDONESIA_WIB_ZONES = new Set(['Asia/Jakarta', 'Asia/Pontianak']);
const INDONESIA_WITA_ZONES = new Set(['Asia/Makassar', 'Asia/Ujung_Pandang']);
const INDONESIA_WIT_ZONES = new Set(['Asia/Jayapura']);

export function isValidDeviceId(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^[a-zA-Z0-9_-]{8,64}$/.test(trimmed);
}

export function isBotUserAgent(
  userAgentRaw: string | null | undefined,
  isAutomatedFlag?: boolean
): boolean {
  if (isAutomatedFlag === true) return true;
  const ua = (userAgentRaw || '').trim();
  if (!ua) return true;
  return BOT_UA_PATTERN.test(ua);
}

export function sanitizeTimezoneName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (!/^[a-zA-Z0-9_/+.-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function formatTimezoneLabel(ianaTz: string | null | undefined): string | null {
  if (!ianaTz) return null;
  const trimmed = ianaTz.trim();
  if (!trimmed) return null;
  if (INDONESIA_WIB_ZONES.has(trimmed)) return 'WIB';
  if (INDONESIA_WITA_ZONES.has(trimmed)) return 'WITA';
  if (INDONESIA_WIT_ZONES.has(trimmed)) return 'WIT';

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: trimmed,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) {
      return tzPart.replace('GMT', 'UTC');
    }
  } catch {
    // Ignore invalid timezone string
  }
  return trimmed.split('/').pop()?.replace(/_/g, ' ') || trimmed;
}

export function formatCountryLabel(countryCode: string | null | undefined): string | null {
  if (!countryCode) return null;
  const code = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;

  try {
    const displayNames = new Intl.DisplayNames(['id'], { type: 'region' });
    return displayNames.of(code) || code;
  } catch {
    return code;
  }
}

export function buildCountryTimezoneLocation(
  countryCode: string | null | undefined,
  ianaTz: string | null | undefined
): string {
  const country = formatCountryLabel(countryCode);
  const tz = formatTimezoneLabel(ianaTz);

  if (country && tz) return `${country} · ${tz}`;
  if (country) return country;
  if (tz) return tz;
  return 'Tidak diketahui';
}

export function normalizeScreenCategory(
  uaType: DeviceCategory,
  screenWidth?: number | null
): DeviceCategory {
  if (typeof screenWidth !== 'number' || !Number.isFinite(screenWidth) || screenWidth <= 0) {
    return uaType;
  }
  if (uaType === 'Desktop' && screenWidth < 640) {
    return 'Mobile';
  }
  if (uaType === 'Desktop' && screenWidth >= 640 && screenWidth < 1024) {
    return 'Tablet';
  }
  return uaType;
}

export function sanitizeGeoLabel(value: string | null | undefined, maxLen = 80): string | null {
  if (!value) return null;
  let decoded = value.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep original trimmed value if URL decoding fails
  }
  const cleaned = decoded.replace(/[^\p{L}\p{N}\s,.-]/gu, '').trim().slice(0, maxLen);
  return cleaned || null;
}

export function parseUserAgentSummary(
  userAgentRaw: string | null | undefined,
  screenWidth?: number | null
): ParsedDeviceSummary {
  const ua = (userAgentRaw || '').trim();
  if (!ua) {
    return {
      deviceType: normalizeScreenCategory('Desktop', screenWidth),
      osName: 'Tidak Diketahui',
      browserName: 'Browser',
      deviceLabel: 'Perangkat · Browser',
    };
  }

  let osName = 'Lainnya';
  let isTabletHint = false;
  let isMobileHint = false;

  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile/i.test(ua))) {
    osName = 'iPadOS';
    isTabletHint = true;
  } else if (/iPhone|iPod/i.test(ua)) {
    osName = 'iOS';
    isMobileHint = true;
  } else if (/Android/i.test(ua)) {
    osName = 'Android';
    if (/Mobile/i.test(ua)) {
      isMobileHint = true;
    } else {
      isTabletHint = true;
    }
  } else if (/Windows NT/i.test(ua)) {
    osName = 'Windows';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    osName = 'macOS';
  } else if (/CrOS/i.test(ua)) {
    osName = 'ChromeOS';
  } else if (/Linux/i.test(ua)) {
    osName = 'Linux';
  }

  let browserName = 'Browser';
  if (/EdgA|EdgiOS|Edg\//i.test(ua)) {
    browserName = 'Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browserName = 'Opera';
  } else if (/SamsungBrowser/i.test(ua)) {
    browserName = 'Samsung Internet';
  } else if (/FxiOS|Firefox/i.test(ua)) {
    browserName = 'Firefox';
  } else if (/CriOS|Chrome\//i.test(ua) && !/Chromium/i.test(ua)) {
    browserName = 'Chrome';
  } else if (/Safari\//i.test(ua) && !/Chrome|Chromium/i.test(ua)) {
    browserName = 'Safari';
  } else if (/HeadlessChrome/i.test(ua)) {
    browserName = 'Chromium';
  }

  const baseType: DeviceCategory = isTabletHint
    ? 'Tablet'
    : isMobileHint || /Mobile/i.test(ua)
      ? 'Mobile'
      : 'Desktop';

  const deviceType = normalizeScreenCategory(baseType, screenWidth);
  const hardwareHint =
    osName === 'iOS'
      ? 'iPhone'
      : osName === 'iPadOS'
        ? 'iPad'
        : osName === 'Android' && deviceType === 'Mobile'
          ? 'HP Android'
          : osName === 'Android' && deviceType === 'Tablet'
            ? 'Tablet Android'
            : osName;

  return {
    deviceType,
    osName,
    browserName,
    deviceLabel: `${hardwareHint} · ${browserName}`,
  };
}
