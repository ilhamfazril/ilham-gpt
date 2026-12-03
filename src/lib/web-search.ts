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

const pageCache = new Map<string, { expiresAt: number; hit: WebSearchHit }>();
const PAGE_CACHE_TTL_MS = 10 * 60_000;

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
  return /\b(ilham\s+fazril|ilhamfazril|ilhamgpt)\b|\b(pembuat|pencipta|pendiri|developer|owner)\s+(ilham\s*gpt|web\s+ini|aplikasi\s+ini)\b/i.test(
    text
  );
}

export function stripHtmlToText(html: string): {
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

  const bodyOnly = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    title,
    description,
    text: decodeHtmlEntities(bodyOnly).slice(0, 2600),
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

export async function fetchSafeWebPage(rawUrl: string): Promise<WebSearchHit | null> {
  const initial = validateExternalUrl(rawUrl);
  if (!initial.valid || !initial.normalizedUrl) return null;

  const cached = pageCache.get(initial.normalizedUrl);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.hit;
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
    let snippet = '';
    let content = '';

    if (contentType.includes('text/html') || trimmed.includes('<html')) {
      const parsed = stripHtmlToText(trimmed);
      if (parsed.title) title = parsed.title;
      snippet = parsed.description || parsed.text.slice(0, 320);
      content = parsed.text;
    } else {
      snippet = trimmed.slice(0, 320);
      content = trimmed.slice(0, 2600);
    }

    if (!content && !snippet) return null;

    const hit: WebSearchHit = {
      title,
      uri: currentUrl,
      snippet,
      content,
      provider: 'direct-url',
    };

    pageCache.set(initial.normalizedUrl, {
      expiresAt: Date.now() + PAGE_CACHE_TTL_MS,
      hit,
    });
    return hit;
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

export function extractSignificantTerms(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/https?:\/\/[^\s]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS_ID.has(w));
}

async function searchWikipediaLang(
  query: string,
  lang: 'id' | 'en'
): Promise<WebSearchHit[]> {
  const terms = extractSignificantTerms(query);
  const searchQuery = terms.length > 0 ? terms.join(' ') : query.trim();
  if (!searchQuery) return [];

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
  const searchQuery = terms.length > 0 ? terms.join(' ') : query.trim();
  if (!searchQuery) return [];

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
    return parseGoogleNewsRss(xml, 5);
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
    return `[${idx + 1}] ${hit.title}\nURL: ${hit.uri}\nRingkasan/Konten: ${body}`;
  });

  return `[HASIL PENELUSURAN WEB REAL-TIME]\nGunakan informasi faktual dari hasil penelusuran di bawah ini secara objektif. Sebutkan sumber yang relevan dan jangan mengarang detail di luar fakta.\n\n${blocks.join(
    '\n\n'
  )}`;
}

export interface WebResearchDeps {
  fetchPage?: (url: string) => Promise<WebSearchHit | null>;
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
  const fetchPageFn = deps?.fetchPage ?? fetchSafeWebPage;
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
    const directHits = await Promise.all(candidateUrls.slice(0, 3).map((u) => fetchPageFn(u)));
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
