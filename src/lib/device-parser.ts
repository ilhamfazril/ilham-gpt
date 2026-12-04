export type DeviceCategory = 'Mobile' | 'Tablet' | 'Desktop';

export interface ParsedDeviceSummary {
  deviceType: DeviceCategory;
  osName: string;
  browserName: string;
  deviceLabel: string;
}

export function isValidDeviceId(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^[a-zA-Z0-9_-]{8,64}$/.test(trimmed);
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
