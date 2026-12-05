import type { ChatSource } from './types';
import { validateExternalUrl } from './url-validator';

export interface WebSearchHit {
  title: string;
  uri: string;
  snippet: string;
  content?: string;
  provider: 'direct-url' | 'serper' | 'tavily' | 'google-news' | 'wikipedia';
}

export interface ServerWebResearchResult {
  hits: WebSearchHit[];
  sources: ChatSource[];
  contextText: string;
  providersUsed: string[];
}

interface CachedPageEntry {
  expiresAt: number;
  title: string;
  uri: string;
  description: string;
  fullText: string;
}

const pageCache = new Map<string, CachedPageEntry>();
const PAGE_CACHE_TTL_MS = 10 * 60_000;
const MAX_STORED_PAGE_CHARS = 48_000;
const MAX_CONTEXT_PAGE_CHARS = 14_000;

const COMMON_BARE_DOMAIN_REGEX =
  /(?:^|[\s(])((?:www\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.(?:my\.id|co\.id|or\.id|ac\.id|sch\.id|go\.id|web\.id|biz\.id|id|com|org|net|io|dev|app|ai|xyz|info)(?:\/[^\s),.?]*)?)/gi;

const FULL_URL_REGEX = /https?:\/\/[^\s<>()]+/gi;

const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&nbsp;': ' ',
  '&ndash;': '–',
  '&mdash;': '—',
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&(?:amp|lt|gt|quot|nbsp|ndash|mdash|#39|#x27);/gi, (m) => {
      const lower = m.toLowerCase();
      return ENTITY_MAP[lower] ?? m;
    })
    .replace(/&#(\d+);/g, (_, code) => {
      const num = Number(code);
      return Number.isFinite(num) && num > 0 && num < 0x10ffff
        ? String.fromCodePoint(num)
        : '';
    });
}

export function extractUrlsAndDomains(text: string): string[] {
  const seen = new Set<string>();
  const results: string[] = [];

  const addCandidate = (raw: string) => {
    const cleaned = raw.trim().replace(/[.,;:!?'"`]+$/, '');
    if (!cleaned) return;
    const withProto = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    const check = validateExternalUrl(withProto);
    if (!check.valid || !check.normalizedUrl) return;
    if (!seen.has(check.normalizedUrl)) {
      seen.add(check.normalizedUrl);
      results.push(check.normalizedUrl);
    }
  };

  for (const match of text.matchAll(FULL_URL_REGEX)) {
    addCandidate(match[0]);
  }
  for (const match of text.matchAll(COMMON_BARE_DOMAIN_REGEX)) {
    if (match[1]) {
      addCandidate(match[1]);
    }
  }

  return results.slice(0, 3);
}

export function isIlhamFazrilQuery(text: string): boolean {
  return /\b(ilham\s+fazril|ilhamfazril|ilham\s*gpt)\b|\b(pembuat|pencipta|pendiri|developer|owner)\s+(?:aplikasi\s+|web\s+)?(ilham\s*gpt|web\s+ini|aplikasi\s+ini)\b/i.test(
    text
  );
}

function collectJsonLdFacts(node: unknown, out: string[], depth = 0): void {
  if (!node || depth > 5 || out.length >= 25) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectJsonLdFacts(item, out, depth + 1);
    }
    return;
  }
  if (typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;

  const pushLabel = (label: string, val: unknown) => {
    if (typeof val === 'string' && val.trim()) {
      out.push(`${label}: ${val.trim()}`);
    } else if (Array.isArray(val)) {
      const strs = val
        .map((v) => {
          if (typeof v === 'string') return v.trim();
          if (v && typeof v === 'object' && typeof (v as Record<string, unknown>).name === 'string') {
            return String((v as Record<string, unknown>).name).trim();
          }
          return '';
        })
        .filter(Boolean);
      if (strs.length > 0) out.push(`${label}: ${strs.join(', ')}`);
    } else if (val && typeof val === 'object') {
      const nested = val as Record<string, unknown>;
      const parts = [nested.name, nested.addressLocality, nested.addressRegion, nested.addressCountry]
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
      if (parts.length > 0) out.push(`${label}: ${parts.join(', ')}`);
    }
  };

  pushLabel('Nama', obj.name);
  pushLabel('Profesi/Jabatan', obj.jobTitle);
  pushLabel('Alumni/Pendidikan', obj.alumniOf);
  pushLabel('Instansi/Perusahaan', obj.worksFor);
  pushLabel('Keahlian', obj.knowsAbout);
  pushLabel('Lokasi', obj.address);
  pushLabel('Deskripsi', obj.description);

  if (obj['@graph']) {
    collectJsonLdFacts(obj['@graph'], out, depth + 1);
  }
  if (obj.mainEntity) {
    collectJsonLdFacts(obj.mainEntity, out, depth + 1);
  }
}

function extractStructuredMetaAndJsonLd(html: string): string {
  const facts: string[] = [];
  const keywordsMatch =
    html.match(/<meta[^>]+name=["']keywords["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i) ||
    html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']keywords["'][^>]*>/i);
  if (keywordsMatch?.[1]) {
    const kw = decodeHtmlEntities(keywordsMatch[1].replace(/\s+/g, ' ').trim());
    if (kw) facts.push(`Kata Kunci Halaman: ${kw}`);
  }

  const ldRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(ldRegex)) {
    const rawJson = match[1]?.trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      collectJsonLdFacts(parsed, facts);
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  const unique = Array.from(new Set(facts));
  return unique.length > 0 ? `[Data Terstruktur Situs]\n${unique.join(' | ')}\n\n` : '';
}

export function selectFocusedPageContent(
  fullText: string,
  focusQuery = '',
  maxChars = MAX_CONTEXT_PAGE_CHARS
): string {
  if (fullText.length <= maxChars) {
    return fullText;
  }

  const introBudget = Math.min(4500, Math.floor(maxChars * 0.4));
  const intro = fullText.slice(0, introBudget);
  const tail = fullText.slice(introBudget);

  const lowerFocus = focusQuery.toLowerCase();
  const focusKeywords = [...extractSignificantTerms(focusQuery)];

  if (/\b(pendidikan|sekolah|kuliah|smk|sma|smp|sd|lulus|jurusan|prodi|alumni|akademik|riwayat)\b/i.test(lowerFocus)) {
    focusKeywords.push('pendidikan', 'education', 'sekolah', 'smk', 'sma', 'smp', 'sdn', 'universitas', 'jurusan', 'alumni', 'pkl');
  }
  if (/\b(kerja|pengalaman|karir|karier|profesi|magang|pkl|perusahaan|proyek|project)\b/i.test(lowerFocus)) {
    focusKeywords.push('pengalaman', 'experience', 'pkl', 'magang', 'praktik', 'proyek', 'project', 'karir');
  }
  if (/\b(kontak|hubungi|whatsapp|wa|instagram|ig|email|telepon)\b/i.test(lowerFocus)) {
    focusKeywords.push('hubungi', 'kontak', 'contact', 'whatsapp', 'instagram', 'email');
  }

  const uniqueKeywords = Array.from(new Set(focusKeywords)).filter((k) => k.length >= 2);
  const windows: Array<{ start: number; end: number }> = [];
  const lowerTail = tail.toLowerCase();

  for (const kw of uniqueKeywords) {
    let searchFrom = 0;
    let hitsForKw = 0;
    while (hitsForKw < 2) {
      const idx = lowerTail.indexOf(kw, searchFrom);
      if (idx === -1) break;
      windows.push({
        start: Math.max(0, idx - 250),
        end: Math.min(tail.length, idx + 2400),
      });
      searchFrom = idx + kw.length + 400;
      hitsForKw++;
    }
  }

  if (windows.length === 0) {
    return fullText.slice(0, maxChars);
  }

  // Merge overlapping windows cleanly
  windows.sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [];
  for (const w of windows) {
    const prev = merged[merged.length - 1];
    if (prev && w.start <= prev.end + 120) {
      prev.end = Math.max(prev.end, w.end);
    } else {
      merged.push({ ...w });
    }
  }

  let result = intro;
  for (const w of merged) {
    const remaining = maxChars - result.length - 8;
    if (remaining <= 150) break;
    const chunk = tail.slice(w.start, Math.min(w.end, w.start + remaining));
    if (chunk.trim()) {
      result += `\n...\n${chunk.trim()}`;
    }
  }

  return result.slice(0, maxChars);
}

export function stripHtmlToText(
  html: string,
  maxChars = MAX_CONTEXT_PAGE_CHARS
): {
  title: string;
  description: string;
  text: string;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';

  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i) ||
    html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["'][^>]*>/i) ||
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i);
  const description = descMatch
    ? decodeHtmlEntities(descMatch[1].replace(/\s+/g, ' ').trim())
    : '';

  const structuredHeader = extractStructuredMetaAndJsonLd(html);

  const bodyOnly = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const fullText = `${structuredHeader}${decodeHtmlEntities(bodyOnly)}`.trim();

  return {
    title,
    description,
    text: fullText.slice(0, maxChars),
  };
}

export function parseGoogleNewsRss(xml: string, limit = 5): WebSearchHit[] {
  const hits: WebSearchHit[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;

  for (const match of xml.matchAll(itemRegex)) {
    const itemXml = match[1];
    const titleRaw = itemXml.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    const linkRaw = itemXml.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '';
    const pubDateRaw = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '';
    const sourceRaw = itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '';

    const title = decodeHtmlEntities(
      titleRaw.replace(/^<!\[CDATA\[|\]\]>$/g, '').trim()
    );
    const link = decodeHtmlEntities(linkRaw.trim());
    const source = decodeHtmlEntities(sourceRaw.trim());
    const pubDate = pubDateRaw.trim();

    const check = validateExternalUrl(link);
    if (!title || !check.valid || !check.normalizedUrl) continue;

    hits.push({
      title,
      uri: check.normalizedUrl,
      snippet: [source ? `Media: ${source}` : '', pubDate ? `Tanggal: ${pubDate}` : '']
        .filter(Boolean)
        .join(' · '),
      provider: 'google-news',
    });

    if (hits.length >= limit) break;
  }

  return hits;
}

export async function fetchSafeWebPage(
  rawUrl: string,
  focusQuery = ''
): Promise<WebSearchHit | null> {
  const initial = validateExternalUrl(rawUrl);
  if (!initial.valid || !initial.normalizedUrl) return null;

  const cached = pageCache.get(initial.normalizedUrl);
  if (cached && Date.now() < cached.expiresAt) {
    const focused = selectFocusedPageContent(cached.fullText, focusQuery, MAX_CONTEXT_PAGE_CHARS);
    return {
      title: cached.title,
      uri: cached.uri,
      snippet: cached.description || focused.slice(0, 320),
      content: focused,
      provider: 'direct-url',
    };
  }

  let currentUrl = initial.normalizedUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);

  try {
    let finalRes: Response | null = null;
    for (let hops = 0; hops < 4; hops++) {
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; IlhamGPT-WebResearch/1.0; +https://ilham-gpt.vercel.app)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) break;
        const resolved = new URL(location, currentUrl).toString();
        const check = validateExternalUrl(resolved);
        if (!check.valid || !check.normalizedUrl) return null;
        currentUrl = check.normalizedUrl;
        continue;
      }

      finalRes = res;
      break;
    }

    if (!finalRes || !finalRes.ok) return null;
    const rawBody = await finalRes.text();
    const trimmed = rawBody.slice(0, 400_000);
    const contentType = (finalRes.headers.get('content-type') || '').toLowerCase();

    let title = new URL(currentUrl).hostname;
    let description = '';
    let fullText = '';

    if (contentType.includes('text/html') || trimmed.includes('<html')) {
      const parsed = stripHtmlToText(trimmed, MAX_STORED_PAGE_CHARS);
      if (parsed.title) title = parsed.title;
      description = parsed.description;
      fullText = parsed.text;
    } else {
      fullText = trimmed.slice(0, MAX_STORED_PAGE_CHARS);
      description = fullText.slice(0, 320);
    }

    if (!fullText && !description) return null;

    pageCache.set(initial.normalizedUrl, {
      expiresAt: Date.now() + PAGE_CACHE_TTL_MS,
      title,
      uri: currentUrl,
      description,
      fullText,
    });

    const focusedContent = selectFocusedPageContent(fullText, focusQuery, MAX_CONTEXT_PAGE_CHARS);
    return {
      title,
      uri: currentUrl,
      snippet: description || focusedContent.slice(0, 320),
      content: focusedContent,
      provider: 'direct-url',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchWithSerper(query: string): Promise<WebSearchHit[]> {
  const apiKey = process.env.SERPER_API_KEY?.trim();
  if (!apiKey) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': apiKey,
      },
      body: JSON.stringify({
        q: query,
        gl: 'id',
        hl: 'id',
        num: 6,
      }),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      knowledgeGraph?: { title?: string; description?: string; website?: string };
      organic?: Array<{ title?: string; link?: string; snippet?: string }>;
    };

    const hits: WebSearchHit[] = [];
    if (data.knowledgeGraph?.title && data.knowledgeGraph.website) {
      const check = validateExternalUrl(data.knowledgeGraph.website);
      if (check.valid && check.normalizedUrl) {
        hits.push({
          title: data.knowledgeGraph.title,
          uri: check.normalizedUrl,
          snippet: data.knowledgeGraph.description ?? '',
          provider: 'serper',
        });
      }
    }

    for (const item of data.organic ?? []) {
      if (!item.link || !item.title) continue;
      const check = validateExternalUrl(item.link);
      if (!check.valid || !check.normalizedUrl) continue;
      hits.push({
        title: item.title,
        uri: check.normalizedUrl,
        snippet: item.snippet ?? '',
        provider: 'serper',
      });
    }

    return hits;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchWithTavily(query: string): Promise<WebSearchHit[]> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);

  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: 'basic',
        max_results: 6,
        include_answer: false,
      }),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };

    const hits: WebSearchHit[] = [];
    for (const item of data.results ?? []) {
      if (!item.url || !item.title) continue;
      const check = validateExternalUrl(item.url);
      if (!check.valid || !check.normalizedUrl) continue;
      hits.push({
        title: item.title,
        uri: check.normalizedUrl,
        snippet: (item.content ?? '').slice(0, 600),
        content: (item.content ?? '').slice(0, 1600),
        provider: 'tavily',
      });
    }
    return hits;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

const STOPWORDS_ID = new Set([
  'siapa',
  'siapakah',
  'apa',
  'apakah',
  'dimana',
  'kapan',
  'mengapa',
  'kenapa',
  'bagaimana',
  'gimana',
  'tentang',
  'profil',
  'biodata',
  'biografi',
  'asal',
  'dari',
  'yang',
  'dan',
  'di',
  'ke',
  'untuk',
  'adalah',
  'itu',
  'ini',
  'berita',
  'terbaru',
  'terkini',
  'hari',
  'sekarang',
  'tanggal',
  'bulan',
  'tahun',
  'minggu',
  'resmi',
  'rilis',
  'per',
  'berarti',
  'jadi',
  'loh',
  'lho',
  'kok',
  'kan',
  'emang',
  'memang',
  'bukannya',
  'bukankah',
  'terus',
  'lalu',
  'padahal',
  'owalah',
  'owalahh',
  'oalah',
  'oalahh',
  'wkwk',
  'wkwkwk',
  'haha',
  'dong',
  'sih',
  'nih',
  'aja',
  'saja',
  'iya',
  'tidak',
  'bukan',
  'nggak',
  'gak',
  'anjir',
  'anjrit',
  'bjir',
  'njir',
  'bangsat',
  'bgst',
  'goblok',
  'tolol',
  'kampret',
  'jancok',
  'sialan',
  'cari',
  'carikan',
  'tolong',
  'info',
  'informasi',
  'data',
  'web',
  'website',
  'situs',
  'google',
]);

const CONVERSATIONAL_SLANG_INTERJECTIONS = new Set([
  'anjing',
  'anjg',
  'asu',
  'babi',
  'monyet',
]);

export function extractSignificantTerms(query: string): string[] {
  const tokens = query
    .toLowerCase()
    .replace(/https?:\/\/[^\s]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS_ID.has(w));

  const looksLikeActualAnimalOrBiologyQuery =
    /\b(hewan|binatang|ras|peliharaan|kucing|gigit|rabies|jenis|penyakit|perawatan|makanan)\b/i.test(
      query
    );

  if (looksLikeActualAnimalOrBiologyQuery) {
    return tokens;
  }

  return tokens.filter((w) => !CONVERSATIONAL_SLANG_INTERJECTIONS.has(w));
}

async function searchWikipediaLang(
  query: string,
  lang: 'id' | 'en'
): Promise<WebSearchHit[]> {
  const terms = extractSignificantTerms(query);
  if (terms.length === 0) return [];
  const searchQuery = terms.join(' ');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const endpoint = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      searchQuery
    )}&srlimit=3&format=json&utf8=1`;
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'IlhamGPT-WebResearch/1.0 (https://ilham-gpt.vercel.app)',
      },
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      query?: {
        search?: Array<{ title?: string; snippet?: string }>;
      };
    };

    const hits: WebSearchHit[] = [];
    for (const item of data.query?.search ?? []) {
      if (!item.title) continue;
      const cleanSnippet = decodeHtmlEntities(
        (item.snippet ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      );
      const haystack = `${item.title} ${cleanSnippet}`.toLowerCase();

      // Prevent noisy partial matches when searching multi-word names/subjects
      const matchedTerms = terms.filter((t) => haystack.includes(t));
      const minRequired = terms.length >= 2 ? 2 : 1;
      if (terms.length > 0 && matchedTerms.length < minRequired) {
        continue;
      }

      hits.push({
        title: `${item.title} — Wikipedia`,
        uri: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(
          item.title.replace(/\s+/g, '_')
        )}`,
        snippet: cleanSnippet,
        provider: 'wikipedia',
      });
    }
    return hits;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchGoogleNews(query: string): Promise<WebSearchHit[]> {
  const terms = extractSignificantTerms(query);
  if (terms.length === 0) return [];
  const searchQuery = terms.join(' ');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
      searchQuery
    )}&hl=id&gl=ID&ceid=ID:id`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; IlhamGPT-WebResearch/1.0)',
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const parsed = parseGoogleNewsRss(xml, 6);

    // Filter out off-topic RSS hits that don't actually mention the query terms
    const minRequired = terms.length >= 2 ? 2 : 1;
    return parsed
      .filter((item) => {
        const hay = `${item.title} ${item.snippet}`.toLowerCase();
        const matches = terms.filter((t) => hay.includes(t)).length;
        return matches >= minRequired;
      })
      .slice(0, 5);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export function formatWebResearchContext(hits: WebSearchHit[]): string {
  if (hits.length === 0) return '';

  const blocks = hits.map((hit, idx) => {
    const body = hit.content || hit.snippet;
    return `[${idx + 1}] ${hit.title}\nURL: ${hit.uri}\nKonten Sumber Lengkap:\n${body}`;
  });

  return `[HASIL PENELUSURAN WEB REAL-TIME]
ATURAN KETAT AKURASI (WAJIB DIPATUHI):
1. Baca seluruh isi "Konten Sumber Lengkap" di bawah ini dari awal sampai akhir dengan teliti.
2. Saring relevansi terlebih dahulu: gunakan HANYA sumber yang BENAR-BENAR membahas topik atau subjek yang ditanyakan pengguna. Jika ada sumber hasil pencarian yang melenceng (off-topic), ABAIKAN sumber tersebut dan JANGAN pernah menggunakannya untuk membantah fakta pada [OTAK / KAMUS RESMI PLATFORM ILHAMGPT] atau alur percakapan sebelumnya.
3. DILARANG KERAS mengarang, menebak, atau mengisi detail yang tidak tertulis (seperti nama sekolah, universitas, jurusan, tahun, pekerjaan, organisasi, atau biodata) dari ingatan umum.
4. Anda HANYA diperbolehkan menyatakan belum mengetahui jika detail eksternal yang ditanyakan memang tidak tercantum baik di [OTAK / KAMUS RESMI PLATFORM ILHAMGPT], riwayat fakta percakapan, maupun sumber web yang relevan.
5. Cantumkan rujukan hanya untuk sumber yang benar-benar relevan.

${blocks.join('\n\n---\n\n')}`;
}

export interface WebResearchDeps {
  fetchPage?: (url: string, focusQuery?: string) => Promise<WebSearchHit | null>;
  searchWiki?: (query: string, lang: 'id' | 'en') => Promise<WebSearchHit[]>;
  searchNews?: (query: string) => Promise<WebSearchHit[]>;
  searchTavily?: (query: string) => Promise<WebSearchHit[]>;
  searchSerper?: (query: string) => Promise<WebSearchHit[]>;
}

const searchQueryCache = new Map<string, { expiresAt: number; hits: WebSearchHit[] }>();
const SEARCH_QUERY_CACHE_TTL_MS = 5 * 60_000;

export async function runServerWebResearch(
  query: string,
  deps?: WebResearchDeps
): Promise<ServerWebResearchResult> {
  const fetchPageFn = deps
    ? deps.fetchPage ?? (async () => null)
    : fetchSafeWebPage;
  const searchWikiFn = deps?.searchWiki ?? searchWikipediaLang;
  const searchNewsFn = deps?.searchNews ?? searchGoogleNews;
  const searchTavilyFn = deps?.searchTavily ?? searchWithTavily;
  const searchSerperFn = deps?.searchSerper ?? searchWithSerper;

  const candidateUrls = extractUrlsAndDomains(query);
  const ilhamQuery = isIlhamFazrilQuery(query);
  if (ilhamQuery && !candidateUrls.some((u) => u.includes('ilhamfazril.my.id'))) {
    candidateUrls.push('https://ilhamfazril.my.id');
  }

  const providersUsed: string[] = [];
  const hitMap = new Map<string, WebSearchHit>();

  const addHits = (list: WebSearchHit[]) => {
    for (const h of list) {
      const normalizedKey = h.uri.replace(/\/$/, '').toLowerCase();
      if (!hitMap.has(normalizedKey)) {
        hitMap.set(normalizedKey, h);
        if (!providersUsed.includes(h.provider)) {
          providersUsed.push(h.provider);
        }
      }
    }
  };

  // Stage 1: Direct URLs / Domains (0 API credits, cached 10m)
  if (candidateUrls.length > 0) {
    const directHits = await Promise.all(
      candidateUrls.slice(0, 3).map((u) => fetchPageFn(u, query))
    );
    addHits(directHits.filter((h): h is WebSearchHit => Boolean(h)));

    // If user asked about Ilham Fazril or a specific URL and direct fetch succeeded, save Tavily/Serper credits
    if (hitMap.size > 0 && (ilhamQuery || candidateUrls.length > 0)) {
      const hits = Array.from(hitMap.values()).slice(0, 6);
      return {
        hits,
        sources: hits.map((h) => ({ title: h.title, uri: h.uri })),
        contextText: formatWebResearchContext(hits),
        providersUsed,
      };
    }
  }

  // Stage 2: Zero-key public sources (Wikipedia ID + Google News RSS Indonesia)
  const looksLikeNewsOrCurrent =
    /\b(terbaru|terkini|hari ini|sekarang|saat ini|berita|kabar|update|harga|kurs|cuaca|skor|jadwal|2025|2026|2027)\b/i.test(
      query
    );

  if (!ilhamQuery) {
    const [wikiIdHits, newsHits] = await Promise.all([
      searchWikiFn(query, 'id'),
      looksLikeNewsOrCurrent ? searchNewsFn(query) : Promise.resolve([]),
    ]);
    addHits(wikiIdHits);
    addHits(newsHits);
  }

  // Only consume Tavily / Serper quota if Stage 1 + Stage 2 didn't already give strong coverage
  const hasEnoughFreeResults =
    (looksLikeNewsOrCurrent && hitMap.size >= 2) || (!looksLikeNewsOrCurrent && hitMap.size >= 1);

  if (!hasEnoughFreeResults) {
    const cacheKey = query.trim().toLowerCase();
    const cached = !deps ? searchQueryCache.get(cacheKey) : undefined;
    if (cached && Date.now() < cached.expiresAt) {
      addHits(cached.hits);
    } else {
      // Prefer Tavily first (monthly resetting free credits); fall back to Serper only if Tavily yields nothing
      const tavilyHits = await searchTavilyFn(query);
      if (tavilyHits.length > 0) {
        addHits(tavilyHits);
        if (!deps) {
          searchQueryCache.set(cacheKey, {
            expiresAt: Date.now() + SEARCH_QUERY_CACHE_TTL_MS,
            hits: tavilyHits,
          });
        }
      } else {
        const serperHits = await searchSerperFn(query);
        if (serperHits.length > 0) {
          addHits(serperHits);
          if (!deps) {
            searchQueryCache.set(cacheKey, {
              expiresAt: Date.now() + SEARCH_QUERY_CACHE_TTL_MS,
              hits: serperHits,
            });
          }
        }
      }
    }
  }

  // Stage 2.5: Zero-cost full-page enrichment on top search URLs so portfolio/bio details lower on a page aren't missed
  if (!looksLikeNewsOrCurrent && hitMap.size > 0) {
    const candidatesToEnrich = Array.from(hitMap.entries())
      .filter(([, hit]) => hit.provider !== 'direct-url' && (hit.content?.length ?? 0) < 2500)
      .slice(0, 2);

    if (candidatesToEnrich.length > 0) {
      const enrichedList = await Promise.all(
        candidatesToEnrich.map(async ([key, existing]) => {
          const fullHit = await fetchPageFn(existing.uri, query);
          return { key, fullHit };
        })
      );
      for (const { key, fullHit } of enrichedList) {
        if (fullHit?.content && fullHit.content.length > (hitMap.get(key)?.content?.length ?? 0)) {
          const prev = hitMap.get(key)!;
          hitMap.set(key, {
            ...prev,
            title: prev.title || fullHit.title,
            content: fullHit.content,
          });
        }
      }
    }
  }

  // Stage 3: Final zero-key fallback (Google News RSS + Wikipedia EN) if still empty
  if (hitMap.size === 0 && !ilhamQuery) {
    const [newsFallbackHits, wikiEnHits] = await Promise.all([
      looksLikeNewsOrCurrent ? Promise.resolve([]) : searchNewsFn(query),
      searchWikiFn(query, 'en'),
    ]);
    addHits(newsFallbackHits);
    addHits(wikiEnHits);
  }

  const hits = Array.from(hitMap.values()).slice(0, 6);
  const sources: ChatSource[] = hits.map((h) => ({
    title: h.title,
    uri: h.uri,
  }));

  return {
    hits,
    sources,
    contextText: formatWebResearchContext(hits),
    providersUsed,
  };
}
