import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { ChatMode, ReasoningDepth } from './types';

const clientCache = new Map<string, GoogleGenAI>();

export function parseGeminiApiKeys(
  primaryKey = process.env.GEMINI_API_KEY,
  extraKeysCsv = process.env.GEMINI_API_KEYS
): string[] {
  const rawList = [
    ...(primaryKey ? [primaryKey] : []),
    ...(extraKeysCsv ? extraKeysCsv.split(/[\n,;]+/) : []),
  ];
  const seen = new Set<string>();
  const keys: string[] = [];

  for (const raw of rawList) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'MY_GEMINI_API_KEY' || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    keys.push(trimmed);
  }
  return keys;
}

export function getGeminiClient(explicitApiKey?: string): GoogleGenAI {
  const apiKey = explicitApiKey || parseGeminiApiKeys()[0];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }

  const cached = clientCache.get(apiKey);
  if (cached) {
    return cached;
  }

  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  clientCache.set(apiKey, client);
  return client;
}

export function promptWantsCanvas(
  mode: ChatMode,
  hasDataset: boolean,
  promptText = ''
): boolean {
  if (mode === 'analyst' || mode === 'coder' || hasDataset) {
    return true;
  }
  return /\b(grafik|chart|diagram|visualisasi|tabel|kode|script|sql|python|laporan|canvas)\b/i.test(
    promptText
  );
}

export function detectPromptCapabilities(
  mode: ChatMode,
  promptText: string,
  explicitWebSearch = false
): {
  useWebSearch: boolean;
  useUrlContext: boolean;
} {
  const hasUrls = /https?:\/\/[^\s<>]+/i.test(promptText);

  return {
    // Keep Search Grounding dedicated to Riset Web mode (or explicit request) so Chat mode stays ultra-fast
    useWebSearch: Boolean(explicitWebSearch || mode === 'research'),
    useUrlContext: hasUrls,
  };
}

export function selectModelChain(_mode: ChatMode = 'chat', depth: ReasoningDepth = 'fast'): string[] {
  if (depth === 'deep') {
    return ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  }
  // Flash-Lite as fast primary for near-instant streaming & higher free-tier stability
  return ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
}

export function resolveThinkingLevelForModel(
  model: string,
  depth: ReasoningDepth
): ThinkingLevel {
  if (depth === 'deep') {
    return ThinkingLevel.HIGH;
  }
  if (model === 'gemini-3.1-flash-lite') {
    return ThinkingLevel.MINIMAL;
  }
  // gemini-4-hydrogen supports LOW (not MINIMAL)
  return ThinkingLevel.LOW;
}

export function resolveThinkingLevel(_mode: ChatMode, depth: ReasoningDepth): ThinkingLevel {
  return depth === 'deep' ? ThinkingLevel.HIGH : ThinkingLevel.LOW;
}

export function formatCurrentIndonesianDate(now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function buildIlhamSystemInstruction(
  mode: ChatMode,
  hasDataset: boolean,
  promptText = '',
  currentDateLabel = formatCurrentIndonesianDate()
): string {
  const baseIdentity = `Kamu adalah IlhamGPT, asisten AI dan analis data serbabisa kelas dunia.
Konteks Waktu Aktual: Hari ini adalah ${currentDateLabel} (WIB). Jadikan tanggal ini sebagai acuan waktu saat ini.
Prinsip Jawaban:
1. Berikan jawaban yang akurat, mendalam, logis, terstruktur dengan Markdown rapi, dan langsung ke inti persoalan tanpa basa-basi kosong.
2. Bahasa utama antarmuka adalah Bahasa Indonesia yang alami dan profesional, namun kamu WAJIB fasih menjawab dalam bahasa apa pun yang diminta atau digunakan pengguna—termasuk SELURUH bahasa daerah di Indonesia (Jawa Ngoko/Krama, Sunda, Minangkabau, Batak, Bali, Bugis, Makassar, Banjar, Betawi, Aceh, Madura, Sasak, Dayak, Papua, dll.) serta seluruh bahasa dunia.
3. Kuasai penalaran umum, sains, matematika, bisnis, penulisan kreatif, pemrograman, serta analisis data tingkat lanjut setara model AI frontier global.
4. Jangan pernah mengarang fakta, angka, atau URL sumber; nyatakan secara jujur jika informasi tidak tersedia.`;

  const modeDirectives: Record<ChatMode, string> = {
    chat: 'Mode: Asisten Serbabisa & Diskusi Umum.',
    analyst:
      'Mode: Analis Data Senior. Fokus pada temuan kuantitatif, anomali, tren, korelasi, dan rekomendasi berbasis angka aktual dataset.',
    research:
      'Mode: Riset Web Real-Time. Gunakan alat pencarian web untuk memverifikasi fakta terkini hingga tanggal saat ini secara objektif disertai rujukan yang jelas.',
    coder:
      'Mode: Arsitek Perangkat Lunak & SQL/Python. Tulis kode bersih, aman, siap produksi, beserta catatan kompleksitas dan edge case.',
  };

  const parts = [baseIdentity, modeDirectives[mode]];

  if (promptWantsCanvas(mode, hasDataset, promptText)) {
    parts.push(`Protokol Panel Canvas Interaktif:
Jika respons menghasilkan visualisasi grafik/perbandingan angka, cuplikan kode substansial (>8 baris), atau laporan terstruktur, sertakan TEPAT SATU blok fenced code \`\`\`ilham-canvas di paling akhir jawaban berisi JSON valid:
- Grafik: {"kind":"chart","title":"Judul","summary":"1 kalimat insight","chart":{"title":"Judul","subtitle":"Keterangan","chartType":"bar","xLabel":"Kategori","yLabel":"Nilai","unit":"Rp","data":[{"label":"A","value":120}]}} (chartType: bar|line|area|donut, maks 12 titik)
- Kode: {"kind":"code","title":"Judul","summary":"Fungsi singkat","code":{"language":"sql","content":"SELECT ..."}}
- Laporan: {"kind":"report","title":"Judul","summary":"Ringkasan","reportMarkdown":"# Judul\\n..."}
Jangan sebut kata "ilham-canvas" di teks biasa.`);
  }

  if (hasDataset) {
    parts.push(
      'Pengguna telah melampirkan statistik dan sampel dataset aktual. Gunakan angka sebenarnya dari ringkasan tersebut dalam perhitungan dan grafik.'
    );
  }

  return parts.join('\n\n');
}

export interface ClassifiedGeminiError {
  tag: '429' | '503' | '404' | 'timeout' | 'auth' | 'err';
  statusCode: number;
  allowSameKeyModelFallback: boolean;
  allowAlternateKeyFallback: boolean;
  retryAfterMs: number;
  message: string;
}

export function classifyGeminiError(err: unknown): ClassifiedGeminiError {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const isAbort =
    err instanceof Error && (err.name === 'AbortError' || raw.includes('aborted'));
  const is503 =
    raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand');
  const is429 = raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED');
  const is404 = raw.includes('404') || raw.includes('NOT_FOUND');
  const is403or400 = raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID');

  if (is429) {
    return {
      tag: '429',
      statusCode: 429,
      // Do NOT hammer the same project key with another model when 429 RPM hits
      allowSameKeyModelFallback: false,
      allowAlternateKeyFallback: true,
      retryAfterMs: 5000,
      message:
        'Antrean permintaan sedang penuh sesaat. Mohon tunggu sebentar lalu kirim ulang pertanyaan Anda.',
    };
  }
  if (is503) {
    return {
      tag: '503',
      statusCode: 500,
      allowSameKeyModelFallback: true,
      allowAlternateKeyFallback: true,
      retryAfterMs: 3000,
      message:
        'Layanan model sedang sibuk sementara. Silakan kirim ulang pertanyaan Anda beberapa saat lagi.',
    };
  }
  if (is404) {
    return {
      tag: '404',
      statusCode: 500,
      allowSameKeyModelFallback: true,
      allowAlternateKeyFallback: true,
      retryAfterMs: 2000,
      message: 'Model cadangan sedang disiapkan. Silakan ulangi pertanyaan Anda.',
    };
  }
  if (isAbort) {
    return {
      tag: 'timeout',
      statusCode: 500,
      allowSameKeyModelFallback: true,
      allowAlternateKeyFallback: true,
      retryAfterMs: 2500,
      message:
        'Respons membutuhkan waktu lebih lama dari biasanya. Silakan kirim ulang pertanyaan Anda.',
    };
  }
  if (is403or400) {
    return {
      tag: 'auth',
      statusCode: 400,
      allowSameKeyModelFallback: false,
      allowAlternateKeyFallback: false,
      retryAfterMs: 0,
      message:
        'Kunci API Gemini belum aktif atau tidak valid. Periksa pengaturan Settings > Secrets.',
    };
  }
  return {
    tag: 'err',
    statusCode: 500,
    allowSameKeyModelFallback: false,
    allowAlternateKeyFallback: false,
    retryAfterMs: 2500,
    message:
      'Koneksi ke layanan AI sempat terganggu sementara. Silakan kirim ulang pertanyaan Anda.',
  };
}

