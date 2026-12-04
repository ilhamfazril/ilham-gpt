'use client';

const DEVICE_STORAGE_KEY = 'ilhamgpt-device-id';
let inMemoryDeviceId: string | null = null;

function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dev_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 14);
  const timePart = Date.now().toString(36);
  return `dev_${timePart}_${randomPart}`;
}

export function getOrCreateClientDeviceId(): string {
  if (inMemoryDeviceId) return inMemoryDeviceId;

  if (typeof window !== 'undefined') {
    try {
      const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
      if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
        inMemoryDeviceId = existing;
        return existing;
      }
      const created = generateDeviceId();
      window.localStorage.setItem(DEVICE_STORAGE_KEY, created);
      inMemoryDeviceId = created;
      return created;
    } catch {
      // Fallback to in-memory ID if storage is restricted
    }
  }

  inMemoryDeviceId = generateDeviceId();
  return inMemoryDeviceId;
}

function resolveClientTimezone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

export async function trackDeviceEvent(
  eventType: 'visit' | 'message',
  getIdToken?: (() => Promise<string | null>) | null
): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const deviceId = getOrCreateClientDeviceId();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (getIdToken) {
      const token = await getIdToken().catch(() => null);
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    await fetch('/api/telemetry/device', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        deviceId,
        eventType,
        screenWidth: window.innerWidth,
        timezone: resolveClientTimezone(),
        isAutomated: typeof navigator !== 'undefined' && navigator.webdriver === true,
      }),
      keepalive: true,
    });
  } catch {
    // Telemetry must never interrupt chat or workspace UX
  }
}
