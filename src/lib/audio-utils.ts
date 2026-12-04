import { stripMarkdownForSpeech } from './guest-storage';

export const AUDIO_RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
] as const;

export function pickBestAudioRecorderMimeType(
  isTypeSupported?: (mimeType: string) => boolean
): string {
  if (!isTypeSupported) return '';
  for (const candidate of AUDIO_RECORDER_MIME_CANDIDATES) {
    try {
      if (isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore unsupported probe errors
    }
  }
  return '';
}

export function isAudioFileLike(file: { name: string; type?: string }): boolean {
  if (file.type && file.type.toLowerCase().startsWith('audio/')) {
    return true;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ['mp3', 'wav', 'm4a', 'ogg', 'webm', 'aac', 'flac', 'opus'].includes(ext);
}

export function formatRecordingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function normalizeTranscriptOutput(rawText: string): {
  text: string;
  audible: boolean;
} {
  const cleaned = rawText
    .replace(/^```[\s\S]*?\n|```$/g, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    !cleaned ||
    /\[(?:tidak_terdengar|silent|hening|kosong|noise|inaudible)\]/i.test(cleaned)
  ) {
    return { text: '', audible: false };
  }

  return { text: cleaned, audible: true };
}

export function prepareTextForTts(markdown: string, maxChars = 1400): string {
  const plain = stripMarkdownForSpeech(markdown)
    .replace(/https?:\/\/\S+/g, ' tautan web ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!plain) return '';
  if (plain.length <= maxChars) return plain;

  const sliced = plain.slice(0, maxChars);
  const lastSentenceEnd = Math.max(
    sliced.lastIndexOf('. '),
    sliced.lastIndexOf('! '),
    sliced.lastIndexOf('? ')
  );
  if (lastSentenceEnd > Math.floor(maxChars * 0.5)) {
    return sliced.slice(0, lastSentenceEnd + 1).trim();
  }
  return `${sliced.trim()}...`;
}
