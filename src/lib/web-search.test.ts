import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractSignificantTerms,
  extractUrlsAndDomains,
  formatWebResearchContext,
  isIlhamFazrilQuery,
  parseGoogleNewsRss,
  runServerWebResearch,
  selectFocusedPageContent,
  stripHtmlToText,
} from './web-search';

test('extractUrlsAndDomains extracts full URLs and bare public domains while blocking localhost/private hosts', () => {
  const urls = extractUrlsAndDomains(
    'Cek profil di ilhamfazril.my.id dan baca https://nextjs.org/docs serta abaikan http://127.0.0.1/secret'
  );
  assert.deepEqual(urls, ['https://nextjs.org/docs', 'https://ilhamfazril.my.id/']);
});

test('isIlhamFazrilQuery detects creator/profile queries accurately', () => {
  assert.equal(isIlhamFazrilQuery('Siapakah Ilham Fazril Asal Cimahi?'), true);
  assert.equal(isIlhamFazrilQuery('Siapa pembuat IlhamGPT?'), true);
  assert.equal(isIlhamFazrilQuery('Berapa harga emas hari ini?'), false);
});

test('stripHtmlToText extracts title, meta description, and clean body text without scripts', () => {
  const html = `
    <html>
      <head>
        <title>Ilham Fazril &mdash; Web Developer</title>
        <meta name="description" content="Portofolio resmi Ilham Fazril dari Cimahi." />
        <script>console.log("ignore me");</script>
      </head>
      <body><h1>Halo Dunia</h1><p>React &amp; Next.js Developer.</p></body>
    </html>
  `;
  const parsed = stripHtmlToText(html);
  assert.equal(parsed.title, 'Ilham Fazril — Web Developer');
  assert.equal(parsed.description, 'Portofolio resmi Ilham Fazril dari Cimahi.');
  assert.equal(parsed.text.includes('ignore me'), false);
  assert.equal(parsed.text.includes('React & Next.js Developer.'), true);
});

test('parseGoogleNewsRss extracts items safely and skips invalid URLs', () => {
  const xml = `
    <rss><channel>
      <item>
        <title><![CDATA[Harga Emas Antam Turun Hari Ini - Kontan]]></title>
        <link>https://news.google.com/rss/articles/abc123</link>
        <pubDate>Thu, 03 Dec 2026 03:54:06 GMT</pubDate>
        <source url="https://kontan.co.id">Kontan.co.id</source>
      </item>
      <item>
        <title>Blocked Localhost</title>
        <link>http://127.0.0.1/admin</link>
      </item>
    </channel></rss>
  `;
  const hits = parseGoogleNewsRss(xml);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].title, 'Harga Emas Antam Turun Hari Ini - Kontan');
  assert.equal(hits[0].uri, 'https://news.google.com/rss/articles/abc123');
  assert.equal(hits[0].snippet.includes('Kontan.co.id'), true);
});

test('extractSignificantTerms removes question stopwords and formatWebResearchContext builds structured context', () => {
  const terms = extractSignificantTerms('Siapakah Ilham Fazril Asal Cimahi?');
  assert.deepEqual(terms, ['ilham', 'fazril', 'cimahi']);

  const ctx = formatWebResearchContext([
    {
      title: 'Ilham Fazril',
      uri: 'https://ilhamfazril.my.id/',
      snippet: 'Web Developer dari Cimahi.',
      provider: 'direct-url',
    },
  ]);
  assert.equal(ctx.includes('[HASIL PENELUSURAN WEB REAL-TIME]'), true);
  assert.equal(ctx.includes('https://ilhamfazril.my.id/'), true);
});

test('runServerWebResearch skips Tavily/Serper when direct site or free news already satisfies query', async () => {
  let tavilyCalls = 0;
  let serperCalls = 0;

  const directResult = await runServerWebResearch('Siapakah Ilham Fazril?', {
    fetchPage: async (url) => ({
      title: 'Ilham Fazril',
      uri: url,
      snippet: 'Web Developer dari Cimahi',
      provider: 'direct-url',
    }),
    searchTavily: async () => {
      tavilyCalls++;
      return [];
    },
    searchSerper: async () => {
      serperCalls++;
      return [];
    },
  });

  assert.equal(directResult.hits.length, 1);
  assert.equal(tavilyCalls, 0);
  assert.equal(serperCalls, 0);

  const newsResult = await runServerWebResearch('Berita harga emas hari ini', {
    searchWiki: async () => [],
    searchNews: async () => [
      { title: 'Berita 1', uri: 'https://a.com/1', snippet: '1', provider: 'google-news' },
      { title: 'Berita 2', uri: 'https://b.com/2', snippet: '2', provider: 'google-news' },
    ],
    searchTavily: async () => {
      tavilyCalls++;
      return [];
    },
    searchSerper: async () => {
      serperCalls++;
      return [];
    },
  });

  assert.equal(newsResult.hits.length, 2);
  assert.equal(tavilyCalls, 0);
  assert.equal(serperCalls, 0);
});

test('runServerWebResearch calls Tavily first when free sources miss, without wasting Serper unless Tavily is empty', async () => {
  let tavilyCalls = 0;
  let serperCalls = 0;

  const res = await runServerWebResearch('Profil Budi Santoso Bandung', {
    searchWiki: async () => [],
    searchNews: async () => [],
    searchTavily: async () => {
      tavilyCalls++;
      return [
        {
          title: 'Profil Budi Santoso',
          uri: 'https://linkedin.com/in/budisantoso',
          snippet: 'Insinyur di Bandung',
          provider: 'tavily',
        },
      ];
    },
    searchSerper: async () => {
      serperCalls++;
      return [];
    },
  });

  assert.equal(tavilyCalls, 1);
  assert.equal(serperCalls, 0);
  assert.equal(res.hits.length, 1);
  assert.deepEqual(res.providersUsed, ['tavily']);
});

test('stripHtmlToText preserves Schema.org JSON-LD alumniOf and portfolio text beyond 2600 chars', () => {
  const filler = 'Keahlian pemrograman web modern dan arsitektur kode terstruktur. '.repeat(65); // ~4000 chars
  const html = `
    <html>
      <head>
        <title>Portofolio Resmi</title>
        <meta name="keywords" content="Ilham Fazril, SMK Pusdikhubad Cimahi, RPL" />
        <script type="application/ld+json">
          {"@type":"Person","name":"Ilham Fazril","alumniOf":{"@type":"EducationalOrganization","name":"SMK Pusdikhubad Cimahi"}}
        </script>
        <script>console.log("ignore secret js");</script>
      </head>
      <body>
        <main>${filler}</main>
        <section id="pendidikan">
          <h2>Riwayat Pendidikan</h2>
          <p>05 SMK Pusdikhubad Cimahi - Rekayasa Perangkat Lunak (RPL)</p>
        </section>
      </body>
    </html>
  `;
  const parsed = stripHtmlToText(html);
  assert.equal(parsed.text.includes('ignore secret js'), false);
  assert.equal(parsed.text.includes('Alumni/Pendidikan: SMK Pusdikhubad Cimahi'), true);
  assert.equal(parsed.text.includes('Riwayat Pendidikan 05 SMK Pusdikhubad Cimahi'), true);
});

test('selectFocusedPageContent extracts distant education section on very long pages (>14k chars)', () => {
  const intro = 'Profil Pembuka Developer. '.repeat(250);
  const middle = 'Proyek lain tanpa kata kunci pendidikan. '.repeat(400);
  const longText = `${intro}\n${middle}\nRiwayat Pendidikan: Universitas Pendidikan Indonesia (UPI) Bandung Jurusan Ilmu Komputer.`;
  const focused = selectFocusedPageContent(longText, 'Bagaimana riwayat pendidikan dia?', 8000);
  assert.equal(focused.includes('Universitas Pendidikan Indonesia (UPI)'), true);
});

test('runServerWebResearch enriches short Tavily hits using zero-cost full-page fetch', async () => {
  let tavilyCalls = 0;
  let fetchedUrls: string[] = [];

  const res = await runServerWebResearch('Riwayat pendidikan Budi Santoso', {
    searchWiki: async () => [],
    searchNews: async () => [],
    searchTavily: async () => {
      tavilyCalls++;
      return [
        {
          title: 'Budi Santoso — Portfolio',
          uri: 'https://budisantoso.dev/',
          snippet: 'Software Engineer asal Bandung.',
          content: 'Software Engineer asal Bandung.',
          provider: 'tavily',
        },
      ];
    },
    fetchPage: async (url) => {
      fetchedUrls.push(url);
      return {
        title: 'Budi Santoso — Portfolio',
        uri: url,
        snippet: 'Software Engineer asal Bandung.',
        content: 'Software Engineer asal Bandung. Riwayat Pendidikan: S1 Teknik Informatika ITB.',
        provider: 'direct-url',
      };
    },
    searchSerper: async () => [],
  });

  assert.equal(tavilyCalls, 1);
  assert.deepEqual(fetchedUrls, ['https://budisantoso.dev/']);
  assert.equal(res.hits[0].content?.includes('S1 Teknik Informatika ITB'), true);
  assert.equal(res.contextText.includes('DILARANG KERAS'), true);
  assert.equal(res.contextText.includes('ABAIKAN sumber tersebut'), true);
});

test('extractSignificantTerms filters conversational fillers/profanity while keeping genuine animal queries intact', () => {
  assert.deepEqual(extractSignificantTerms('Loh sekarang kan tanggal 6 anjing'), []);
  assert.deepEqual(
    extractSignificantTerms('Jenis hewan anjing peliharaan ramah anak'),
    ['jenis', 'hewan', 'anjing', 'peliharaan', 'ramah', 'anak']
  );
});
