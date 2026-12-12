import { isCasualInterjectionOrFollowUpConfirmation } from './gemini';
import type { ChatMode, ChatSource } from './types';

export const ILHAM_DIRECTORY_URL = 'https://ilhamdirectory.my.id';
export const DEFAULT_ILHAM_DIRECTORY_API_URL =
  'https://ilhamdirectory.my.id/api/profiles';
export const ILHAM_BOOST_URL = 'https://ilhamboost.vercel.app/';

export interface DirectoryLinks {
  website: string | null;
  instagram: string | null;
  github: string | null;
  linkedin: string | null;
  whatsapp: string | null;
}

export interface DirectoryProfile {
  id: number;
  slug: string;
  fullName: string;
  aliases: string[];
  headline: string;
  category: string;
  city: string;
  bio: string;
  skills: string[];
  links: DirectoryLinks;
  profileUrl: string;
  updatedAt: string;
}

export interface DirectoryLookupResult {
  consulted: boolean;
  explicitDirectoryQuery: boolean;
  isListingQuery: boolean;
  matchedProfiles: DirectoryProfile[];
  totalDirectoryProfiles: number;
  shouldSkipWebSearch: boolean;
  sources: ChatSource[];
  contextText: string;
  failed: boolean;
}

const DIRECTORY_STOPWORDS = new Set([
  'siapa',
  'siapakah',
  'apa',
  'apakah',
  'itu',
  'ini',
  'yang',
  'dari',
  'di',
  'ke',
  'dan',
  'atau',
  'untuk',
  'dengan',
  'pada',
  'adalah',
  'cari',
  'carikan',
  'tolong',
  'jelaskan',
  'ceritakan',
  'sebutkan',
  'cek',
  'lihat',
  'info',
  'informasi',
  'tentang',
  'mengenai',
  'profil',
  'profile',
  'biodata',
  'biografi',
  'sosok',
  'tokoh',
  'orang',
  'bernama',
  'namanya',
  'nama',
  'panggilan',
  'alias',
  'terdaftar',
  'ada',
  'saja',
  'aja',
  'semua',
  'daftar',
  'list',
  'ilhamdirectory',
  'ilham',
  'directory',
  'direktori',
  'ilhamboost',
  'boost',
  'ig',
  'instagram',
  'github',
  'linkedin',
  'whatsapp',
  'wa',
  'website',
  'web',
  'situs',
  'portofolio',
  'portfolio',
  'kontak',
  'tautan',
  'link',
  'sosmed',
  'keahlian',
  'skill',
  'skills',
  'bidang',
  'profesi',
  'pekerjaan',
  'kerja',
  'peran',
  'jabatan',
  'kota',
  'domisili',
  'tinggal',
  'asal',
  'kategori',
  'bio',
  'nya',
  'dia',
  'beliau',
  'tersebut',
  'dong',
  'nih',
  'kah',
  'ya',
  'sih',
  'coba',
  'mana',
  'dimana',
  'berapa',
  'kapan',
  'lahir',
  'sekolah',
  'hobi',
]);

const LEADING_PERSON_PREFIX_WORDS = new Set([
  'siapa',
  'siapakah',
  'apakah',
  'apa',
  'cari',
  'carikan',
  'tolong',
  'jelaskan',
  'ceritakan',
  'cek',
  'info',
  'informasi',
  'tentang',
  'mengenai',
  'profil',
  'profile',
  'biodata',
  'biografi',
  'sosok',
  'tokoh',
  'kenal',
  'instagram',
  'github',
  'linkedin',
  'whatsapp',
  'website',
  'portofolio',
  'kontak',
  'keahlian',
  'domisili',
  'kota',
  'asal',
]);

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
    .filter((w) => w.length >= 2 && !DIRECTORY_STOPWORDS.has(w));
}

function cleanHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveIlhamDirectoryApiUrl(
  rawUrl = process.env.ILHAMDIRECTORY_API_URL
): string {
  const candidate = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const valid = cleanHttpUrl(candidate);
  if (!valid) {
    return DEFAULT_ILHAM_DIRECTORY_API_URL;
  }
  return valid.replace(/\/+$/, '');
}

/**
 * Normalizes a raw profile object from IlhamDirectory API and strips `avatarUrl`
 * completely so large base64 data URIs never enter LLM context.
 */
export function sanitizeDirectoryProfile(
  raw: unknown,
  apiUrl = DEFAULT_ILHAM_DIRECTORY_API_URL
): DirectoryProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const fullName = typeof obj.fullName === 'string' ? obj.fullName.trim() : '';
  const slug = typeof obj.slug === 'string' ? obj.slug.trim() : '';
  if (!fullName || !slug) return null;

  const aliases = Array.isArray(obj.aliases)
    ? obj.aliases
        .filter((a): a is string => typeof a === 'string')
        .map((a) => a.trim())
        .filter(Boolean)
    : [];

  const skills = Array.isArray(obj.skills)
    ? obj.skills
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const rawLinks =
    obj.links && typeof obj.links === 'object'
      ? (obj.links as Record<string, unknown>)
      : {};

  const links: DirectoryLinks = {
    website: cleanHttpUrl(rawLinks.website),
    instagram: cleanHttpUrl(rawLinks.instagram),
    github: cleanHttpUrl(rawLinks.github),
    linkedin: cleanHttpUrl(rawLinks.linkedin),
    whatsapp: cleanHttpUrl(rawLinks.whatsapp),
  };

  let origin = ILHAM_DIRECTORY_URL;
  try {
    origin = new URL(apiUrl).origin;
  } catch {
    // keep default origin
  }

  const profileUrl =
    cleanHttpUrl(obj.profileUrl) ?? `${origin}/profil/${encodeURIComponent(slug)}`;

  return {
    id: typeof obj.id === 'number' && Number.isFinite(obj.id) ? obj.id : 0,
    slug,
    fullName,
    aliases,
    headline: typeof obj.headline === 'string' ? obj.headline.trim() : '',
    category: typeof obj.category === 'string' ? obj.category.trim() : '',
    city: typeof obj.city === 'string' ? obj.city.trim() : '',
    bio: typeof obj.bio === 'string' ? obj.bio.trim() : '',
    skills,
    links,
    profileUrl,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt.trim() : '',
  };
}

export function isExplicitDirectoryMention(promptText: string): boolean {
  return /\b(ilham\s*directory|ilham\s*boost|direktori\s+ilham|direktori\s+profil|terdaftar\s+di\s+direktori)\b/i.test(
    promptText
  );
}

export function isDirectoryListingQuery(promptText: string): boolean {
  const normalized = normalizeText(promptText);
  if (!normalized) return false;
  return (
    /\b(siapa\s+saja\s+(?:yang\s+)?terdaftar|ada\s+siapa\s+saja|daftar\s+profil|list\s+profil|semua\s+profil|seluruh\s+profil)\b/i.test(
      normalized
    ) ||
    (/\b(siapa\s+saja|daftar|list|semua)\b/i.test(normalized) &&
      isExplicitDirectoryMention(promptText))
  );
}

export function shouldConsultIlhamDirectory(
  promptText: string,
  mode: ChatMode = 'chat',
  _explicitWebSearch = false
): boolean {
  const trimmed = promptText.trim();
  if (!trimmed) return false;

  if (isCasualInterjectionOrFollowUpConfirmation(trimmed)) {
    return false;
  }

  if (isExplicitDirectoryMention(trimmed) || isDirectoryListingQuery(trimmed)) {
    return true;
  }

  // In focused coding/document modes, avoid pulling unrelated directory profiles unless explicitly requested
  if (mode === 'coder' || mode === 'writer') {
    return false;
  }

  // Person, profile, skills, city, or social link queries
  if (
    /\b(siapa|siapakah|profil|biodata|biografi|sosok|tokoh|kenal|orang\s+bernama|developer\s+di|desainer\s+di|pelajar|mahasiswa|keahlian|skill|domisili|tinggal\s+di|kota|asal\s+[a-z]{3,}|portofolio|portfolio|instagram|github|linkedin|whatsapp|ig\s+[a-z]{2,}|wa\s+[a-z]{2,}|kontak\s+[a-z]{2,}|hobi\s+[a-z]{2,}|oshi\s+[a-z]{2,})\b/i.test(
      trimmed
    )
  ) {
    return true;
  }

  // Short direct person-name queries like "Rizky?" or "Budi Santoso"
  const words = trimmed.replace(/[?!.,]+$/g, '').split(/\s+/).filter(Boolean);
  if (
    words.length >= 1 &&
    words.length <= 3 &&
    /^[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,}){0,2}$/.test(trimmed.replace(/[?!.,]+$/g, ''))
  ) {
    return true;
  }

  return false;
}

export function extractDirectorySearchQuery(promptText: string): string {
  if (isDirectoryListingQuery(promptText)) return '';
  const tokens = tokenizeWords(promptText);
  if (tokens.length === 0) return '';
  return tokens.slice(0, 4).join(' ');
}

function extractExplicitMultiWordNames(promptText: string): string[][] {
  const spans: string[][] = [];
  const matches = promptText.matchAll(/\b([A-Z][a-z]{1,}(?:\s+[A-Z][a-z]{1,})+)\b/g);
  for (const match of matches) {
    const rawWords = match[1].split(/\s+/).filter(Boolean);
    const cleaned = rawWords.filter((w) => {
      const lower = w.toLowerCase();
      return (
        !LEADING_PERSON_PREFIX_WORDS.has(lower) &&
        !DIRECTORY_STOPWORDS.has(lower) &&
        w.length >= 2 &&
        !/^(IG|WA|AI|UI|UX|IT|API|URL|SEO|SMK|SMA|SMP|SDN)$/i.test(w)
      );
    });
    if (cleaned.length >= 2) {
      spans.push(cleaned.map((w) => w.toLowerCase()));
    }
  }
  return spans;
}

export function scoreDirectoryProfile(
  promptText: string,
  profile: DirectoryProfile
): { score: number; hasIdentityMatch: boolean } {
  const normalizedPrompt = normalizeText(promptText);
  if (!normalizedPrompt) return { score: 0, hasIdentityMatch: false };

  const searchableText = normalizeText(
    [
      profile.fullName,
      ...profile.aliases,
      profile.slug,
      profile.headline,
      profile.category,
      profile.city,
      ...profile.skills,
      profile.bio,
    ].join(' ')
  );

  // Guard: If the prompt contains an explicit multi-word capitalized person name (e.g. "Rizky Febian"),
  // prevent partial matches like single-name "Rizky" when "febian" is absent from the profile.
  const multiWordNames = extractExplicitMultiWordNames(promptText);
  for (const nameTokens of multiWordNames) {
    const missingToken = nameTokens.some((tok) => !searchableText.includes(tok));
    if (missingToken) {
      return { score: 0, hasIdentityMatch: false };
    }
  }

  const promptTokens = tokenizeWords(promptText);
  if (promptTokens.length === 0) {
    return { score: 0, hasIdentityMatch: false };
  }

  const nameNormalized = normalizeText(profile.fullName);
  const slugNormalized = normalizeText(profile.slug.replace(/-/g, ' '));
  const aliasesNormalized = profile.aliases.map((a) => normalizeText(a)).filter(Boolean);
  const identityTokens = new Set([
    ...tokenizeWords(profile.fullName),
    ...aliasesNormalized.flatMap((a) => tokenizeWords(a)),
    ...tokenizeWords(profile.slug.replace(/-/g, ' ')),
  ]);
  const attributeTokens = new Set([
    ...tokenizeWords(profile.headline),
    ...tokenizeWords(profile.category),
    ...tokenizeWords(profile.city),
  ]);
  const detailTokens = new Set([
    ...profile.skills.flatMap((s) => tokenizeWords(s)),
    ...tokenizeWords(profile.bio),
  ]);

  let score = 0;
  let hasIdentityMatch = false;

  if (nameNormalized && normalizedPrompt.includes(nameNormalized)) {
    score += 12;
    hasIdentityMatch = true;
  }
  if (slugNormalized && slugNormalized !== nameNormalized && normalizedPrompt.includes(slugNormalized)) {
    score += 10;
    hasIdentityMatch = true;
  }
  for (const alias of aliasesNormalized) {
    if (alias.length >= 2 && normalizedPrompt.includes(alias)) {
      score += 11;
      hasIdentityMatch = true;
    }
  }

  for (const token of promptTokens) {
    if (identityTokens.has(token)) {
      score += 6;
      hasIdentityMatch = true;
    } else if (attributeTokens.has(token)) {
      score += 4;
    } else if (detailTokens.has(token)) {
      score += 2;
    }
  }

  return { score, hasIdentityMatch };
}

export function matchDirectoryProfiles(
  promptText: string,
  profiles: DirectoryProfile[],
  options?: {
    maxProfiles?: number;
    mode?: ChatMode;
    explicitWebSearch?: boolean;
  }
): {
  matchedProfiles: DirectoryProfile[];
  shouldSkipWebSearch: boolean;
  isListingQuery: boolean;
} {
  const maxProfiles = options?.maxProfiles ?? 6;
  const listing = isDirectoryListingQuery(promptText);

  const hasExternalUrlInPrompt =
    /https?:\/\/[^\s<>]+/i.test(promptText) ||
    /(?:^|[\s(])(?:www\.)?[a-z0-9-]+\.(?:my\.id|co\.id|or\.id|ac\.id|sch\.id|go\.id|web\.id|id|com|org|net|io|dev|app|ai)(?:[/\s),.?]|$)/i.test(
      promptText
    );
  const asksLiveExternalNews =
    /\b(berita|berita terbaru|cuaca|kurs|harga|skor|hasil pertandingan|cari di google|telusuri|cek internet)\b/i.test(
      promptText
    );

  if (listing) {
    const sortedAll = [...profiles]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, Math.max(maxProfiles, 8));
    const shouldSkipWebSearch =
      sortedAll.length > 0 &&
      !options?.explicitWebSearch &&
      options?.mode !== 'research' &&
      !hasExternalUrlInPrompt &&
      !asksLiveExternalNews;

    return {
      matchedProfiles: sortedAll,
      shouldSkipWebSearch,
      isListingQuery: true,
    };
  }

  const scored = profiles
    .map((profile) => {
      const { score, hasIdentityMatch } = scoreDirectoryProfile(promptText, profile);
      return { profile, score, hasIdentityMatch };
    })
    .filter((item) => item.score >= 5)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.profile.updatedAt.localeCompare(a.profile.updatedAt);
    });

  const matchedProfiles = scored.slice(0, maxProfiles).map((item) => item.profile);
  const top = scored[0];
  const shouldSkipWebSearch =
    Boolean(top) &&
    top.score >= 6 &&
    (top.hasIdentityMatch || isExplicitDirectoryMention(promptText)) &&
    !options?.explicitWebSearch &&
    options?.mode !== 'research' &&
    !hasExternalUrlInPrompt &&
    !asksLiveExternalNews;

  return {
    matchedProfiles,
    shouldSkipWebSearch,
    isListingQuery: false,
  };
}

export function formatDirectoryContextForPrompt(
  result: Pick<
    DirectoryLookupResult,
    'consulted' | 'explicitDirectoryQuery' | 'isListingQuery' | 'matchedProfiles' | 'totalDirectoryProfiles' | 'failed'
  >
): string {
  if (!result.consulted || result.failed) return '';

  if (result.matchedProfiles.length > 0) {
    const profileBlocks = result.matchedProfiles.map((p, idx) => {
      const nonNullLinks = Object.entries(p.links)
        .filter(([, url]) => Boolean(url))
        .map(([platform, url]) => `     - ${platform}: ${url}`)
        .join('\n');

      return [
        `${idx + 1}. Nama Lengkap: ${p.fullName}`,
        p.aliases.length > 0 ? `   Nama Panggilan / Alias: ${p.aliases.join(', ')}` : null,
        p.headline ? `   Profesi / Peran: ${p.headline}` : null,
        p.category ? `   Kategori: ${p.category}` : null,
        p.city ? `   Kota / Domisili: ${p.city}` : null,
        p.skills.length > 0 ? `   Keahlian: ${p.skills.join(', ')}` : null,
        p.bio ? `   Bio Resmi:\n   ${p.bio}` : null,
        `   Halaman Profil Resmi (profileUrl): ${p.profileUrl}`,
        nonNullLinks ? `   Tautan Resmi:\n${nonNullLinks}` : null,
      ]
        .filter(Boolean)
        .join('\n');
    });

    return [
      '[DATA RESMI ILHAMDIRECTORY]',
      `Data berikut diambil langsung secara real-time dari API publik resmi IlhamDirectory (${ILHAM_DIRECTORY_URL}).`,
      'ATURAN WAJIB:',
      '1. Gunakan data IlhamDirectory di bawah ini sebagai sumber utama yang valid saat menjawab pertanyaan mengenai individu/profil tersebut.',
      '2. Dilarang mengarang (halusinasi) bio, sekolah, pekerjaan, kota, keahlian, atau tautan sosial media yang tidak tercantum di bawah ini.',
      '3. Sertakan tautan halaman profil resmi (profileUrl) serta tautan sosial yang tersedia di bawah ini dengan rapi di dalam jawaban.',
      '4. Jangan menuliskan tag "[DATA RESMI ILHAMDIRECTORY]" mentah-mentah ke dalam jawaban.',
      profileBlocks.join('\n\n'),
    ].join('\n');
  }

  if (result.explicitDirectoryQuery) {
    return [
      '[STATUS PENCARIAN ILHAMDIRECTORY]',
      `Pencarian langsung ke API IlhamDirectory (${ILHAM_DIRECTORY_URL}) tidak menemukan profil yang cocok (total profil terdaftar saat ini: ${result.totalDirectoryProfiles}).`,
      `ATURAN WAJIB: Sampaikan dengan jujur bahwa profil tersebut belum terdaftar di IlhamDirectory (jangan mengarang data profil atau tautan), dan informasikan bahwa pendaftaran profil dapat dilakukan melalui IlhamBoost (${ILHAM_BOOST_URL}). Jangan menuliskan tag "[STATUS PENCARIAN ILHAMDIRECTORY]" mentah-mentah ke dalam jawaban.`,
    ].join('\n');
  }

  return [
    '[CATATAN ILHAMDIRECTORY]',
    `Nama atau profil yang ditanyakan belum ditemukan di IlhamDirectory (${ILHAM_DIRECTORY_URL}, ${result.totalDirectoryProfiles} profil terindeks).`,
    `ATURAN: Jika pertanyaan ini membahas tokoh publik/umum dan hasil pencarian web atau Otak IlhamGPT sudah memberikan jawaban terverifikasi, jawablah secara normal tanpa menyarankan pendaftaran IlhamBoost. Namun apabila setelah dicek profil tersebut juga tidak ditemukan di sumber publik/web maupun Otak IlhamGPT, katakan dengan jujur bahwa profil tersebut belum ditemukan di sumber publik maupun IlhamDirectory, dan informasikan bahwa pendaftaran profil dapat dilakukan melalui IlhamBoost (${ILHAM_BOOST_URL}). Jangan menuliskan tag "[CATATAN ILHAMDIRECTORY]" mentah-mentah ke dalam jawaban.`,
  ].join('\n');
}

async function fetchProfilesJson(
  url: string,
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<{ profiles: DirectoryProfile[]; total: number }> {
  const response = await fetchFn(url, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`IlhamDirectory HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    profiles?: unknown[];
    total?: number;
  };
  const rawList = Array.isArray(payload?.profiles) ? payload.profiles : [];
  const profiles = rawList
    .map((item) => sanitizeDirectoryProfile(item, url))
    .filter((item): item is DirectoryProfile => item !== null);

  const total =
    typeof payload?.total === 'number' && Number.isFinite(payload.total)
      ? payload.total
      : profiles.length;

  return { profiles, total };
}

export async function lookupIlhamDirectory(options: {
  promptText: string;
  mode?: ChatMode;
  explicitWebSearch?: boolean;
  fetchFn?: typeof fetch;
  apiUrl?: string;
  timeoutMs?: number;
}): Promise<DirectoryLookupResult> {
  const mode = options.mode ?? 'chat';
  const explicitWebSearch = Boolean(options.explicitWebSearch);
  const explicitDirectoryQuery = isExplicitDirectoryMention(options.promptText);
  const listingQuery = isDirectoryListingQuery(options.promptText);

  if (!shouldConsultIlhamDirectory(options.promptText, mode, explicitWebSearch)) {
    return {
      consulted: false,
      explicitDirectoryQuery,
      isListingQuery: listingQuery,
      matchedProfiles: [],
      totalDirectoryProfiles: 0,
      shouldSkipWebSearch: false,
      sources: [],
      contextText: '',
      failed: false,
    };
  }

  const fetchFn = options.fetchFn ?? fetch;
  const apiUrl = resolveIlhamDirectoryApiUrl(options.apiUrl);
  const timeoutMs = options.timeoutMs ?? 4500;

  try {
    const searchQuery = extractDirectorySearchQuery(options.promptText);
    let profiles: DirectoryProfile[] = [];
    let totalDirectoryProfiles = 0;

    if (!listingQuery && searchQuery) {
      const targetedUrl = `${apiUrl}?q=${encodeURIComponent(searchQuery)}`;
      const targeted = await fetchProfilesJson(targetedUrl, fetchFn, timeoutMs);
      profiles = targeted.profiles;
      totalDirectoryProfiles = targeted.total;
    }

    // Smart fallback: if targeted ?q=... returned 0 profiles (e.g., query had extra words/aliases)
    // or if this is a directory-listing query, fetch full approved list once and match in memory.
    if (profiles.length === 0) {
      const allData = await fetchProfilesJson(apiUrl, fetchFn, timeoutMs);
      profiles = allData.profiles;
      totalDirectoryProfiles = allData.total;
    }

    const matched = matchDirectoryProfiles(options.promptText, profiles, {
      mode,
      explicitWebSearch,
    });

    const sources: ChatSource[] = matched.matchedProfiles.map((p) => ({
      uri: p.profileUrl,
      title: `${p.fullName} — IlhamDirectory`,
    }));

    const resultBase = {
      consulted: true,
      explicitDirectoryQuery,
      isListingQuery: matched.isListingQuery,
      matchedProfiles: matched.matchedProfiles,
      totalDirectoryProfiles,
      shouldSkipWebSearch: matched.shouldSkipWebSearch,
      sources,
      failed: false,
    };

    return {
      ...resultBase,
      contextText: formatDirectoryContextForPrompt(resultBase),
    };
  } catch {
    return {
      consulted: true,
      explicitDirectoryQuery,
      isListingQuery: listingQuery,
      matchedProfiles: [],
      totalDirectoryProfiles: 0,
      shouldSkipWebSearch: false,
      sources: [],
      contextText: '',
      failed: true,
    };
  }
}
