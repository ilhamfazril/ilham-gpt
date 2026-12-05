import { PLATFORM_INFO } from './platform-info';
import type { ChatMode, ChatSource } from './types';

export type KnowledgeCategory = 'platform' | 'profil' | 'panduan' | 'umum';

export interface KnowledgeEntryRecord {
  id: number;
  title: string;
  keywords: string;
  content: string;
  category: KnowledgeCategory;
  isActive: boolean;
  isCore: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeInputPayload {
  title: string;
  keywords: string;
  content: string;
  category: KnowledgeCategory;
  isActive: boolean;
  isCore: boolean;
}

export interface KnowledgeMatchResult {
  matchedEntries: KnowledgeEntryRecord[];
  shouldSkipWebSearch: boolean;
  officialSource: ChatSource | null;
}

export const OFFICIAL_PLATFORM_SOURCE: ChatSource = {
  uri: '/tentang',
  title: 'Sumber Resmi Platform IlhamGPT',
};

const VALID_CATEGORIES = new Set<KnowledgeCategory>([
  'platform',
  'profil',
  'panduan',
  'umum',
]);

const ID_STOPWORDS = new Set([
  'yang',
  'dan',
  'atau',
  'dari',
  'untuk',
  'dengan',
  'pada',
  'adalah',
  'itu',
  'ini',
  'ada',
  'apa',
  'siapa',
  'siapakah',
  'kapan',
  'dimana',
  'bagaimana',
  'kenapa',
  'mengapa',
  'berapa',
  'tolong',
  'bisa',
  'jelaskan',
  'ceritakan',
  'sebutkan',
  'tentang',
  'mengenai',
  'saya',
  'aku',
  'kamu',
  'anda',
  'nya',
  'ya',
  'dong',
  'nih',
  'kah',
  'web',
  'website',
  'situs',
  'platform',
  'aplikasi',
  'secara',
  'resmi',
]);

export function normalizeKnowledgeCategory(raw: unknown): KnowledgeCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw as KnowledgeCategory)) {
    return raw as KnowledgeCategory;
  }
  return 'umum';
}

export function validateKnowledgeInput(
  raw: unknown
): { ok: true; data: KnowledgeInputPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Payload pengetahuan tidak valid.' };
  }
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const keywords = typeof obj.keywords === 'string' ? obj.keywords.trim() : '';
  const content = typeof obj.content === 'string' ? obj.content.trim() : '';
  const category = normalizeKnowledgeCategory(obj.category);
  const isActive = typeof obj.isActive === 'boolean' ? obj.isActive : true;
  const isCore = typeof obj.isCore === 'boolean' ? obj.isCore : false;

  if (title.length < 2 || title.length > 160) {
    return {
      ok: false,
      error: 'Judul topik harus diisi antara 2 sampai 160 karakter.',
    };
  }
  if (keywords.length > 400) {
    return {
      ok: false,
      error: 'Kata kunci maksimal 400 karakter.',
    };
  }
  if (content.length < 5 || content.length > 6000) {
    return {
      ok: false,
      error: 'Isi fakta / jawaban harus antara 5 sampai 6000 karakter.',
    };
  }

  return {
    ok: true,
    data: {
      title,
      keywords,
      content,
      category,
      isActive,
      isCore,
    },
  };
}

export function getDefaultKnowledgeSeeds(): KnowledgeInputPayload[] {
  return [
    {
      title: 'Pembuat, Versi & Tanggal Rilis Resmi IlhamGPT',
      keywords:
        'pembuat web, siapa pembuat, siapa yang membuat, developer, pencipta, pendiri, kapan rilis, kapan resmi dirilis, tanggal rilis, versi web, versi ilhamgpt, tentang ilhamgpt, portofolio pembuat, whatsapp pembuat, instagram pembuat',
      content: `IlhamGPT (Versi ${PLATFORM_INFO.version}) dibuat dan dikembangkan oleh ${PLATFORM_INFO.creatorName}. Website dan platform IlhamGPT resmi dirilis oleh developer pada tanggal ${PLATFORM_INFO.releaseDate}. Informasi resmi dan kontak pengembang: Website Portofolio ${PLATFORM_INFO.portfolioUrl}, WhatsApp ${PLATFORM_INFO.whatsappNumber}, Instagram ${PLATFORM_INFO.instagramHandle} (${PLATFORM_INFO.instagramUrl}).`,
      category: 'platform',
      isActive: true,
      isCore: true,
    },
    {
      title: `Profil Resmi ${PLATFORM_INFO.creatorName}`,
      keywords:
        'ilham fazril, siapa ilham, profil ilham fazril, biodata ilham fazril, kontak ilham fazril, portofolio ilham',
      content: `${PLATFORM_INFO.creatorName} adalah pembuat dan pengembang platform AI IlhamGPT (Versi ${PLATFORM_INFO.version}, dirilis resmi pada ${PLATFORM_INFO.releaseDate}). Situs portofolio resmi ${PLATFORM_INFO.creatorName} beralamat di ${PLATFORM_INFO.portfolioUrl}, WhatsApp resmi ${PLATFORM_INFO.whatsappNumber}, dan akun Instagram resmi ${PLATFORM_INFO.instagramHandle} (${PLATFORM_INFO.instagramUrl}).`,
      category: 'profil',
      isActive: true,
      isCore: false,
    },
  ];
}

export function getFallbackDefaultKnowledgeEntries(): KnowledgeEntryRecord[] {
  const nowIso = new Date().toISOString();
  return getDefaultKnowledgeSeeds().map((seed, idx) => ({
    id: idx + 1,
    ...seed,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeWords(value: string): string[] {
  return normalizeText(value)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !ID_STOPWORDS.has(w));
}

export function isPlatformOrCreatorQuery(promptText: string): boolean {
  const normalized = normalizeText(promptText);
  if (!normalized) return false;
  return /\b(pembuat\s+(?:web|website|situs|platform|ilhamgpt|aplikasi)|siapa\s+(?:pembuat|buat|yang\s+membuat|pencipta|developer|pendiri)|developer\s+(?:web|ini|ilhamgpt)|kapan\s+(?:web|website|situs|ilhamgpt|ini).*(?:rilis|dirilis|diluncurkan|dibuat)|tanggal\s+rilis|resmi\s+dirilis|versi\s+(?:web|website|ilhamgpt|berapa)|tentang\s+ilhamgpt|kontak\s+pembuat|whatsapp\s+pembuat|instagram\s+pembuat|portofolio\s+pembuat)\b/i.test(
    normalized
  );
}

export function scoreKnowledgeEntry(
  promptText: string,
  entry: KnowledgeEntryRecord
): number {
  if (!entry.isActive) return 0;

  const normalizedPrompt = normalizeText(promptText);
  if (!normalizedPrompt) return 0;

  const promptTokens = tokenizeWords(promptText);
  const promptTokenSet = new Set(promptTokens);
  let score = 0;

  // 1. Platform/creator core boost
  if (entry.isCore && isPlatformOrCreatorQuery(promptText)) {
    score += 10;
  }

  // 2. Exact title phrase match
  const normalizedTitle = normalizeText(entry.title);
  if (normalizedTitle && normalizedPrompt.includes(normalizedTitle)) {
    score += 10;
  }

  // 3. Explicit comma/semicolon-separated keyword phrase matches
  const keywordPhrases = entry.keywords
    .split(/[,;\n]+/)
    .map((k) => normalizeText(k))
    .filter((k) => k.length >= 2);

  for (const phrase of keywordPhrases) {
    if (normalizedPrompt.includes(phrase)) {
      score += phrase.includes(' ') ? 8 : 5;
      continue;
    }
    const phraseTokens = tokenizeWords(phrase);
    if (phraseTokens.length > 0) {
      const hitCount = phraseTokens.filter((t) => promptTokenSet.has(t)).length;
      if (hitCount === phraseTokens.length) {
        score += 5;
      } else if (hitCount >= 2) {
        score += 3;
      }
    }
  }

  // 4. Title + content token overlap
  const titleTokens = new Set(tokenizeWords(entry.title));
  let titleHits = 0;
  for (const token of promptTokenSet) {
    if (titleTokens.has(token)) {
      titleHits += 1;
    }
  }
  score += titleHits * 3;

  const contentTokens = new Set(tokenizeWords(entry.content));
  let contentHits = 0;
  for (const token of promptTokenSet) {
    if (contentTokens.has(token)) {
      contentHits += 1;
    }
  }
  score += Math.min(contentHits, 4);

  return score;
}

export function matchKnowledgeEntries(
  promptText: string,
  entries: KnowledgeEntryRecord[],
  options?: {
    maxEntries?: number;
    mode?: ChatMode;
    explicitWebSearch?: boolean;
  }
): KnowledgeMatchResult {
  const maxEntries = options?.maxEntries ?? 4;
  const activeEntries = entries.filter((e) => e.isActive);
  if (activeEntries.length === 0 || !promptText.trim()) {
    return {
      matchedEntries: [],
      shouldSkipWebSearch: false,
      officialSource: null,
    };
  }

  const scored = activeEntries
    .map((entry) => ({
      entry,
      score: scoreKnowledgeEntry(promptText, entry),
    }))
    .filter((item) => item.score >= 5)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.entry.isCore !== a.entry.isCore) return b.entry.isCore ? 1 : -1;
      return b.entry.id - a.entry.id;
    });

  const matchedEntries = scored.slice(0, maxEntries).map((item) => item.entry);
  if (matchedEntries.length === 0) {
    return {
      matchedEntries: [],
      shouldSkipWebSearch: false,
      officialSource: null,
    };
  }

  const hasExternalUrlInPrompt =
    /https?:\/\/[^\s<>]+/i.test(promptText) ||
    /(?:^|[\s(])(?:www\.)?[a-z0-9-]+\.(?:my\.id|co\.id|or\.id|ac\.id|sch\.id|go\.id|web\.id|id|com|org|net|io|dev|app|ai)(?:[/\s),.?]|$)/i.test(
      promptText
    );
  const asksLiveExternalNews =
    /\b(berita|berita terbaru|cuaca|kurs|harga|skor|hasil pertandingan|cari di google|telusuri|cek internet)\b/i.test(
      promptText
    );

  const strongScore = scored[0]?.score ?? 0;
  const shouldSkipWebSearch =
    !options?.explicitWebSearch &&
    options?.mode !== 'research' &&
    !hasExternalUrlInPrompt &&
    !asksLiveExternalNews &&
    strongScore >= 6;

  return {
    matchedEntries,
    shouldSkipWebSearch,
    officialSource: OFFICIAL_PLATFORM_SOURCE,
  };
}

export function formatKnowledgeContextForPrompt(
  entries: KnowledgeEntryRecord[]
): string {
  if (entries.length === 0) return '';

  const blocks = entries.map(
    (entry, idx) =>
      `${idx + 1}. Topik: ${entry.title}\n   Fakta Resmi: ${entry.content}`
  );

  return [
    '[OTAK / KAMUS RESMI PLATFORM ILHAMGPT]',
    'Data berikut berasal dari basis pengetahuan resmi yang dikelola langsung oleh administrator IlhamGPT.',
    'ATURAN WAJIB: Jawablah pertanyaan pengguna dengan berpedoman pada fakta resmi di bawah ini terlebih dahulu secara jelas, lengkap, dan jujur. Jika pengguna mengonfirmasi atau menanyakan hubungan tanggal rilis dengan "hari ini" atau tanggal kalender saat ini, cocokkan tanggal rilis di bawah ini dengan tanggal WIB aktual pada Konteks Waktu Aktual dan jawab konsisten (ya/tidak dengan alasan tepat). Jangan mengarang atau mengubah tanggal, nama, maupun tautan di luar yang tertulis di bawah ini. Jangan menuliskan tag "[OTAK / KAMUS RESMI PLATFORM ILHAMGPT]" mentah-mentah ke dalam jawaban—sampaikan saja informasinya secara alami karena tautan Sumber Resmi Platform IlhamGPT otomatis ditampilkan di bawah jawaban.',
    blocks.join('\n\n'),
  ].join('\n');
}
