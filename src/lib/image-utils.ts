export interface ProcessedImageAttachment {
  name: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
}

export interface StoredAttachmentMeta {
  name: string;
  mimeType: string;
  dataUrl?: string;
}

export const MAX_STORED_THUMBNAIL_DATAURL_CHARS = 95_000;

export function isImageFileLike(file: { name: string; type?: string }): boolean {
  if (file.type && file.type.toLowerCase().startsWith('image/')) {
    return true;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif'].includes(ext);
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: number
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: maxDimension, height: maxDimension };
  }
  const maxSide = Math.max(width, height);
  if (maxSide <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = maxDimension / maxSide;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function serializeAttachmentForDb(
  att?: StoredAttachmentMeta | null
): string | null {
  if (!att || !att.name?.trim()) return null;
  const payload: StoredAttachmentMeta = {
    name: att.name.trim().slice(0, 180),
    mimeType: att.mimeType || 'application/octet-stream',
  };
  if (
    att.dataUrl &&
    att.dataUrl.startsWith('data:image/') &&
    att.dataUrl.length <= MAX_STORED_THUMBNAIL_DATAURL_CHARS
  ) {
    payload.dataUrl = att.dataUrl;
  }
  return JSON.stringify(payload);
}

export function parseAttachmentPayloadJson(
  raw: string | null | undefined
): StoredAttachmentMeta | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAttachmentMeta>;
    if (!parsed || typeof parsed.name !== 'string' || !parsed.name.trim()) {
      return null;
    }
    const mimeType =
      typeof parsed.mimeType === 'string' && parsed.mimeType.trim()
        ? parsed.mimeType.trim()
        : 'application/octet-stream';
    const dataUrl =
      typeof parsed.dataUrl === 'string' &&
      parsed.dataUrl.startsWith('data:image/') &&
      parsed.dataUrl.length <= MAX_STORED_THUMBNAIL_DATAURL_CHARS
        ? parsed.dataUrl
        : undefined;
    return {
      name: parsed.name.trim(),
      mimeType,
      ...(dataUrl ? { dataUrl } : {}),
    };
  } catch {
    return null;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
}

function renderCanvasDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  mimeType: 'image/jpeg' | 'image/webp',
  quality: number
): string {
  const { width, height } = computeScaledDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxDimension
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D tidak tersedia.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL(mimeType, quality);
}

function loadImageElementFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal memuat dimensi gambar.'));
    };
    img.src = url;
  });
}

export async function prepareChatImageAttachment(
  file: File
): Promise<ProcessedImageAttachment | null> {
  if (typeof window === 'undefined') return null;
  const fallbackExt = file.name.split('.').pop()?.toLowerCase() ?? 'jpeg';
  const fallbackMime =
    file.type && file.type.startsWith('image/')
      ? file.type
      : `image/${fallbackExt === 'jpg' ? 'jpeg' : fallbackExt}`;

  try {
    const img = await loadImageElementFromFile(file);

    // 1. Crisp AI analysis resolution (max 1600px JPEG ~120-350KB)
    let analysisDataUrl = renderCanvasDataUrl(img, 1600, 'image/jpeg', 0.86);
    let analysisMime = 'image/jpeg';
    if (!analysisDataUrl.startsWith('data:image/jpeg')) {
      analysisDataUrl = await readFileAsDataUrl(file);
      analysisMime = fallbackMime;
    }

    // 2. Compact persistent thumbnail for localStorage & Neon Postgres (target <= 65KB)
    let previewUrl = renderCanvasDataUrl(img, 640, 'image/webp', 0.74);
    if (!previewUrl.startsWith('data:image/webp') || previewUrl.length > 70_000) {
      previewUrl = renderCanvasDataUrl(img, 640, 'image/jpeg', 0.7);
    }
    if (previewUrl.length > 70_000) {
      previewUrl = renderCanvasDataUrl(img, 480, 'image/jpeg', 0.6);
    }
    if (previewUrl.length > MAX_STORED_THUMBNAIL_DATAURL_CHARS) {
      previewUrl = renderCanvasDataUrl(img, 360, 'image/jpeg', 0.52);
    }

    const base64Data = analysisDataUrl.split(',')[1] || '';
    if (!base64Data) return null;

    return {
      name: file.name,
      mimeType: analysisMime,
      base64Data,
      previewUrl,
    };
  } catch {
    // Graceful fallback if browser cannot decode via Image/Canvas (e.g., HEIC or SVG edge cases)
    const rawDataUrl = await readFileAsDataUrl(file);
    const base64Data = rawDataUrl.split(',')[1] || '';
    if (!base64Data) return null;
    return {
      name: file.name,
      mimeType: fallbackMime,
      base64Data,
      previewUrl: rawDataUrl,
    };
  }
}
