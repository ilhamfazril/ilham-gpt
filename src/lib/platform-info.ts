export interface PlatformDeveloperInfo {
  appName: string;
  version: string;
  releaseDate: string;
  creatorName: string;
  portfolioUrl: string;
  portfolioLabel: string;
  whatsappNumber: string;
  whatsappUrl: string;
  instagramHandle: string;
  instagramUrl: string;
  tiktokHandle: string;
  tiktokUrl: string;
}

export function normalizeExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '#';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export function buildWhatsAppHref(rawPhone: string): string {
  const digitsOnly = rawPhone.replace(/\D/g, '');
  if (!digitsOnly) return '#';
  if (digitsOnly.startsWith('0')) {
    return `https://wa.me/62${digitsOnly.slice(1)}`;
  }
  return `https://wa.me/${digitsOnly}`;
}

export function extractInstagramHandle(rawUrlOrHandle: string): string {
  const trimmed = rawUrlOrHandle.trim();
  if (!trimmed) return '@instagram';
  try {
    const url = new URL(normalizeExternalUrl(trimmed));
    const segment = url.pathname.split('/').filter(Boolean)[0];
    if (segment) {
      return `@${segment.replace(/^@+/, '')}`;
    }
  } catch {
    // Fall back to plain string cleanup
  }
  return `@${trimmed.replace(/^@+/, '')}`;
}

export function buildCleanInstagramUrl(rawUrlOrHandle: string): string {
  const handle = extractInstagramHandle(rawUrlOrHandle).replace(/^@+/, '');
  return `https://www.instagram.com/${handle}`;
}

export function extractTikTokHandle(rawUrlOrHandle: string): string {
  const trimmed = rawUrlOrHandle.trim();
  if (!trimmed) return '@tiktok';
  if (!trimmed.includes('/')) {
    return `@${trimmed.replace(/^@+/, '')}`;
  }
  try {
    const url = new URL(normalizeExternalUrl(trimmed));
    const segment = url.pathname.split('/').filter(Boolean)[0];
    if (segment) {
      return `@${segment.replace(/^@+/, '')}`;
    }
  } catch {
    // Fall back to plain string cleanup
  }
  return `@${trimmed.replace(/^@+/, '')}`;
}

export function buildCleanTikTokUrl(rawUrlOrHandle: string): string {
  const handle = extractTikTokHandle(rawUrlOrHandle).replace(/^@+/, '');
  return `https://www.tiktok.com/@${handle}`;
}

export const PLATFORM_INFO: PlatformDeveloperInfo = {
  appName: 'IlhamGPT',
  version: '1.0',
  releaseDate: '06 Desember 2026',
  creatorName: 'Ilham Fazril',
  portfolioUrl: normalizeExternalUrl('www.ilhamfazril.my.id/'),
  portfolioLabel: 'ilhamfazril.my.id',
  whatsappNumber: '+62-896-0242-1065',
  whatsappUrl: buildWhatsAppHref('+62-896-0242-1065'),
  instagramHandle: extractInstagramHandle('https://www.instagram.com/itzz.hamzzz'),
  instagramUrl: buildCleanInstagramUrl('https://www.instagram.com/itzz.hamzzz'),
  tiktokHandle: extractTikTokHandle('@ilham.dev'),
  tiktokUrl: buildCleanTikTokUrl('@ilham.dev'),
};
