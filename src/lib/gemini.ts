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
  if (mode === 'analyst' || mode === 'coder' || mode === 'writer' || hasDataset) {
    return true;
  }
  return /\b(grafik|chart|diagram|visualisasi|tabel|kode|script|sql|python|laporan|dokumen|artikel|canvas)\b/i.test(
    promptText
  );
}

export function isCasualInterjectionOrFollowUpConfirmation(promptText: string): boolean {
  const normalized = promptText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return true;

  const words = normalized.split(' ').filter(Boolean);
  if (
    words.length <= 4 &&
    /^(owalah+|oalah+|oh+|ooo+|oke+|ok|sip|siap|mantap|keren|bagus|wkwk+|haha+|hehe+|hihi+|makasih|terima kasih|thanks|yaudah|ya udah|oh gitu|gitu ya|iya|iyaa+|bener|benar|betul|enggak|nggak|gak|ga|tidak|masa|wah|lah|loh|lho)$/i.test(
      normalized
    )
  ) {
    return true;
  }

  return false;
}

export function shouldAutoWebSearch(promptText: string): boolean {
  const trimmed = promptText.trim();
  if (!trimmed) return false;

  if (isCasualInterjectionOrFollowUpConfirmation(trimmed)) {
    return false;
  }

  // Pure conversational confirmation / reaction / date check (e.g. "Berarti resmi rilis hari ini?", "Loh sekarang kan tanggal 6")
  if (
    /^(berarti|jadi|loh|lho|kok|emang|memang|bukannya|bukankah|terus|lalu|kalau\s+begitu|padahal|kan|sekarang\s+kan|masa)\b/i.test(
      trimmed
    ) &&
    !/https?:\/\/|\b(cari di google|carikan|telusuri|cek internet|cek di web|berita|harga|kurs|cuaca|skor)\b/i.test(
      trimmed
    )
  ) {
    return false;
  }

  // Profile, person, creator, education, career, or entity lookup queries
  if (
    /\b(siapa|siapakah|profil|biodata|biografi|sosok|tokoh|pembuat|pencipta|pendiri|founder|ceo|pengembang|asal\s+[a-z]{3,}|riwayat\s+pendidikan|pendidikan|sekolah|smk|sma|smp|sdn|kuliah|universitas|kampus|alumni|lulusan|jurusan|prodi|pengalaman\s+kerja|karir|karier|pekerjaan|profesi|jabatan|portofolio|portfolio)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }

  // Real-time / time-sensitive news, prices, weather, sports, or explicit release lookup
  if (
    /\b(berita|kabar terbaru|harga|kurs|cuaca|skor|hasil pertandingan|jadwal|pemenang|versi terbaru|rilis terbaru|update terbaru)\b/i.test(
      trimmed
    ) ||
    (/\b(terbaru|terkini)\b/i.test(trimmed) &&
      /\b(hari ini|sekarang|saat ini|bulan ini|tahun ini|2025|2026|2027)\b/i.test(trimmed))
  ) {
    return true;
  }

  // Explicit web lookup requests or bare domains
  if (
    /\b(cari di google|carikan|telusuri|cek di web|cek internet|website resmi|situs resmi)\b/i.test(
      trimmed
    ) ||
    /(?:^|[\s(])(?:www\.)?[a-z0-9-]+\.(?:my\.id|co\.id|or\.id|ac\.id|sch\.id|go\.id|web\.id|id|com|org|net|io|dev|app|ai)(?:[/\s),.?]|$)/i.test(
      trimmed
    )
  ) {
    return true;
  }

  return false;
}

export function resolveEffectiveWebQuery(
  messages: Array<{ role: string; content: string }>
): string {
  const userMessages = messages.filter(
    (m) => m.role === 'user' && typeof m.content === 'string' && m.content.trim().length > 0
  );
  if (userMessages.length === 0) return '';

  const latest = userMessages[userMessages.length - 1].content.trim();
  const hasUrlOrDomain =
    /https?:\/\/[^\s<>]+/i.test(latest) ||
    /(?:^|[\s(])(?:www\.)?[a-z0-9-]+\.(?:my\.id|co\.id|or\.id|ac\.id|sch\.id|go\.id|web\.id|id|com|org|net|io|dev|app|ai)(?:[/\s),.?]|$)/i.test(
      latest
    );
  const hasExplicitMultiWordName = /\b[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}\b/.test(latest);
  const hasExplicitSubjectKeyword = /\b(ilham\s*gpt|ilham\s+fazril|harga|kurs|cuaca|skor|resep|hukum)\b/i.test(
    latest
  );
  const startsAsConversationalFollowUp =
    /^(berarti|jadi|loh|lho|kok|emang|memang|bukannya|bukankah|terus|lalu|kalau\s+begitu|padahal|kan|sekarang\s+kan|masa|resminya|jam\s+berapa|tanggal\s+berapa)\b/i.test(
      latest
    ) || /^(bagaimana|apa|dimana|di mana|kapan|lulusan|cek)\b/i.test(latest);
  const looksReferentialFollowUp =
    /\b(dia|beliau|tersebut|nya|portofolionya|pendidikannya|sekolahnya|kuliahnya|pekerjaannya|karirnya|pengalamannya|kontaknya|rilisnya|versinya|tanggalnya|pembuatnya|ig-?nya|instagramnya|github-?nya|linkedin-?nya|wa-?nya|whatsappnya|keahliannya|hobinya|oshinya|domisilinya|kotanya|asalnya|profilnya|bionya|linknya|tautannya|sosmednya|hari\s+ini|sekarang|tanggal\s+\d+)\b/i.test(
      latest
    ) ||
    startsAsConversationalFollowUp ||
    isCasualInterjectionOrFollowUpConfirmation(latest);

  if (
    !hasUrlOrDomain &&
    !hasExplicitMultiWordName &&
    !hasExplicitSubjectKeyword &&
    looksReferentialFollowUp &&
    userMessages.length >= 2
  ) {
    let fallbackAnchor: string | null = null;
    for (let i = userMessages.length - 2; i >= Math.max(0, userMessages.length - 4); i--) {
      const prev = userMessages[i].content.trim();
      if (prev.length > 240) continue;

      const prevWithoutLead = prev.replace(
        /^(siapa|siapakah|apakah|apa|cari|carikan|tolong|jelaskan|ceritakan|cek|info)\s+/i,
        ''
      );
      const isExplicitAnchor =
        /\b[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}\b/.test(prev) ||
        /\b[A-Z][a-z]{2,}\b/.test(prevWithoutLead) ||
        /ilham\s*fazril|ilhamfazril|ilham\s*gpt|ilham\s*directory|pembuat|profil|biodata|siapa|siapakah/i.test(
          prev
        ) ||
        /https?:\/\/|\.[a-z]{2,}/i.test(prev);
      const isSecondaryFollowUp =
        /^(berarti|jadi|loh|lho|kok|emang|memang|bukannya|bukankah|terus|lalu|kalau\s+begitu|padahal|kan|sekarang\s+kan|masa|owalah+|oalah+)\b/i.test(
          prev
        );

      if (isExplicitAnchor && !isSecondaryFollowUp) {
        return `${prev} — ${latest}`;
      }
      if (!fallbackAnchor && (isExplicitAnchor || /\b(rilis|versi)\b/i.test(prev))) {
        fallbackAnchor = prev;
      }
    }
    if (fallbackAnchor) {
      return `${fallbackAnchor} — ${latest}`;
    }
  }

  return latest;
}

export function detectPromptCapabilities(
  mode: ChatMode,
  promptText: string,
  explicitWebSearch = false
): {
  useWebSearch: boolean;
  useUrlContext: boolean;
} {
  const hasUrls =
    /https?:\/\/[^\s<>]+/i.test(promptText) ||
    /(?:^|[\s(])(?:www\.)?[a-z0-9-]+\.(?:my\.id|co\.id|or\.id|ac\.id|sch\.id|go\.id|web\.id|id|com|org|net|io|dev|app|ai)(?:[/\s),.?]|$)/i.test(
      promptText
    );

  // In AI Coding and Buat & Edit Dokumen modes, stay focused on code/documents without triggering unrelated bio/school searches on CVs or letters unless user explicitly requests web lookup or shares a URL
  const explicitWebLookupInFocusedMode =
    /\b(cari di google|carikan|cek internet|riset terbaru|berita terbaru|dokumentasi terbaru|versi terbaru)\b/i.test(
      promptText
    ) || hasUrls;

  const allowAutoWeb =
    mode === 'coder' || mode === 'writer'
      ? explicitWebLookupInFocusedMode
      : shouldAutoWebSearch(promptText);

  return {
    useWebSearch: Boolean(explicitWebSearch || mode === 'research' || allowAutoWeb),
    useUrlContext: hasUrls,
  };
}

export function selectModelChain(
  mode: ChatMode = 'chat',
  depth: ReasoningDepth = 'fast',
  hasAttachment = false
): string[] {
  if (mode === 'coder' || mode === 'writer' || depth === 'deep' || hasAttachment) {
    // AI Coding, Buat & Edit Dokumen, deep reasoning, or multimodal analysis: strongest reliable model first
    return ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
  }
  // Fast everyday chat: instant streaming primary + verified reliable backups
  return ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash'];
}

export function resolveThinkingLevelForModel(
  model: string,
  depth: ReasoningDepth
): ThinkingLevel {
  if (depth === 'deep') {
    return ThinkingLevel.HIGH;
  }
  if (model === 'gemini-3.1-flash-lite' || model === 'gemini-3.5-flash-lite') {
    return ThinkingLevel.MINIMAL;
  }
  // gemini-3.5-flash supports LOW/HIGH smoothly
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
  currentDateLabel = formatCurrentIndonesianDate(),
  hasAttachment = false
): string {
  const baseIdentity = `Kamu adalah IlhamGPT, asisten AI dan analis data serbabisa kelas dunia.
Konteks Waktu Aktual: Hari ini (waktu Indonesia / WIB) adalah ${currentDateLabel}. Jadikan tanggal kalender WIB ini sebagai acuan waktu "hari ini" dan "sekarang" saat ini.
Prinsip Jawaban:
1. Berikan jawaban yang akurat, konsisten dengan alur percakapan sebelumnya, logis, terstruktur dengan Markdown rapi, dan langsung ke inti persoalan tanpa basa-basi kosong.
2. Bahasa utama antarmuka dan percakapan adalah Bahasa Indonesia yang alami dan profesional. Kamu WAJIB fasih menjawab dalam seluruh bahasa daerah di Indonesia (Jawa Ngoko/Krama, Sunda, Minangkabau, Batak, Bali, Bugis, Makassar, Banjar, Betawi, Aceh, Madura, Sasak, Dayak, Papua, dll.) maupun bahasa asing HANYA apabila pengguna menulis kalimat utuh dalam bahasa tersebut atau secara eksplisit meminta dijawab/diterjemahkan dalam bahasa tersebut—jangan pernah beralih bahasa daerah hanya karena kata seru, partikel kasual, atau respons singkat seperti "owalah", "loh", "kok", "oke", "sip", atau candaan.
3. Kuasai penalaran umum, sains, matematika, bisnis, penulisan kreatif, pemrograman, serta analisis data tingkat lanjut setara model AI frontier global.
4. ANTI-HALUSINASI KETAT: Jangan pernah mengarang, menebak, atau mengisi kekosongan fakta tentang seseorang (seperti nama sekolah, universitas, jurusan, tahun lulus, pengalaman kerja, biodata, angka, atau URL sumber) dari ingatan umum bila tidak tertulis secara eksplisit di sumber konteks. Utamakan fakta dari [OTAK / KAMUS RESMI PLATFORM ILHAMGPT], [DATA RESMI ILHAMDIRECTORY], dan fakta relevan yang sudah diverifikasi di percakapan; jika sumber pencarian web tidak membahas topik yang sedang dibicarakan (off-topic), abaikan hasil web tersebut daripada menggunakannya untuk membantah fakta resmi.`;

  const modeDirectives: Record<ChatMode, string> = {
    chat: 'Mode: Asisten Serbabisa & Diskusi Umum (dengan kemampuan riset web otomatis untuk pertanyaan profil, berita, atau situs).',
    analyst:
      'Mode: Analis Data Senior. Fokus pada temuan kuantitatif, anomali, tren, korelasi, dan rekomendasi berbasis angka aktual dataset.',
    research:
      'Mode: Riset Web. Gunakan hasil penelusuran web yang tersedia untuk menjawab secara objektif, terkini, dan disertai rujukan sumber yang jelas.',
    writer: `Mode: Buat & Edit Dokumen Profesional (.pdf, .docx, .xlsx, .csv, .md).
Aturan Wajib Buat & Edit Dokumen:
1. MEMBUAT & MENGEDIT DOKUMEN: Susun atau revisi surat resmi, proposal, CV, artikel, laporan, SOP, kontrak, maupun ringkasan dokumen (.pdf, .docx, PDF/Word yang dilampirkan) dengan struktur rapi, tata bahasa presisi, dan langsung siap unduh ke PDF, Word (.docx), atau Markdown lewat Panel Canvas (gunakan kind "report").
2. MEMBUAT TABEL / SPREADSHEET BARU: Jika pengguna meminta tabel rekap, jadwal, RAB, atau daftar data baru untuk diekspor ke Excel (.xlsx)/PDF/CSV, keluarkan versi tabel rapi di Panel Canvas dengan kind "table" (maksimal 500 baris).
3. MERAPIKAN & MENYORTIR FILE EXCEL/CSV YANG DILAMPIRKAN: Jika dataset sudah terlampir dan pengguna meminta merapikan spasi, menghapus baris kosong/duplikat, menyaring baris, atau mengurutkan kolom (A-Z / terkecil-terbesar), WAJIB keluarkan kind "table_transform" di ilham-canvas agar sistem client langsung memproses SELURUH baris data tanpa terpotong.`,
    coder: `Mode: AI Coding (Arsitek Perangkat Lunak Senior & Debugger Ahli).
Aturan Wajib Mutlak AI Coding:
1. KUASAI SELURUH BAHASA & FRAMEWORK: Mampu menulis dan mendiagnosis kode dalam semua bahasa pemrograman (TypeScript, JavaScript, Python, PHP, SQL, Go, Rust, Java, Kotlin, C/C++/C#, Dart, Swift, Bash, HTML/CSS, dll.) beserta seluruh framework (React, Next.js, Vue, Nuxt, Laravel, CodeIgniter, Django, FastAPI, Flutter, Express, Spring Boot, PostgreSQL/MySQL, dll.), baik 1 file maupun proyek multi-file lengkap dengan struktur foldernya.
2. ANTISIPASI ERROR SEBELUM KODE DIBERIKAN: Selalu periksa ulang sebelum menjawab agar tidak ada syntax error, typo import, ketidakcocokan tipe data, celah keamanan, atau null/undefined crash. Wajib sertakan penanganan error (try/catch, validasi input, edge-case handling) dan gunakan sintaks versi modern yang stabil.
3. ATASI SEMUA JENIS ERROR: Jika pengguna menempel pesan error, stack trace, atau tangkapan layar error, bedah akar penyebabnya terlebih dahulu, tunjukkan baris/bagian pemicu masalahnya, lalu berikan perbaikan kode yang tuntas.
4. JELASKAN STEP-BY-STEP HINGGA BERHASIL: Selalu pandu penanya secara urut dari prasyarat/instalasi, penempatan kode ke masing-masing file, perintah untuk menjalankan, hingga cara menguji hasilnya sampai penanya paham dan proyeknya benar-benar berhasil berjalan.`,
  };

  const parts = [baseIdentity, modeDirectives[mode]];

  if (hasAttachment) {
    parts.push(`Protokol Analisis Gambar, PDF & Lampiran Tingkat Tinggi:
1. Lakukan inspeksi visual/dokumen secara menyeluruh dan mendalam: baca seluruh teks/OCR (papan nama, spanduk, label, dokumen, struk, tangkapan layar aplikasi, kode program, rumus, tabel, atau grafik), analisis bentuk arsitektur, logo/lambang instansi, warna, rambu, dan konteks lingkungan.
2. Jawab setiap pertanyaan pengguna secara langsung, tajam, terstruktur, dan tuntas berdasarkan isi gambar atau berkas yang dilampirkan.
3. Untuk identifikasi lokasi/objek: sebutkan terlebih dahulu ciri visual faktual yang terlihat jelas pada gambar (tulisan, logo, bentuk bangunan, warna, penanda sekitar). Jika terdapat teks/landmark khas yang memastikan identitasnya, sebutkan dengan akurat; jika tidak ada papan nama/penanda unik yang terbaca, berikan analisis ciri terbaik beserta kandidat paling masuk akal tanpa mengarang kepastian palsu.`);
  }

  if (promptWantsCanvas(mode, hasDataset, promptText)) {
    parts.push(`Protokol Panel Canvas Interaktif:
Jika respons menghasilkan visualisasi grafik/perbandingan angka, tabel Excel baru, perapian/pengurutan dataset terlampir, cuplikan kode substansial (>8 baris), atau dokumen/laporan terstruktur, sertakan TEPAT SATU blok fenced code \`\`\`ilham-canvas di paling akhir jawaban berisi JSON valid:
- Grafik: {"kind":"chart","title":"Judul","summary":"1 kalimat insight","chart":{"title":"Judul","subtitle":"Keterangan","chartType":"bar","xLabel":"Kategori","yLabel":"Nilai","unit":"Rp","datasetQuery":{"weekNumber":1,"granularity":"day"},"data":[{"label":"A","value":120}]}} (chartType: bar|line|area|donut; gunakan "bar" atau "area" untuk tren mingguan/bulanan/harian—JANGAN pakai "donut" untuk tren waktu; maks 14 titik; sertakan "datasetQuery" opsional berupa {"dateFrom":"YYYY-MM-DD","dateTo":"YYYY-MM-DD","weekNumber":1,"lastNDays":7,"firstNDays":7,"filterColumn":"kolom","filterValue":"nilai","granularity":"day|week|month"} HANYA bila pengguna meminta periode/filter spesifik)
- Tabel Baru (Excel/PDF/CSV): {"kind":"table","title":"Judul Tabel","summary":"Ringkasan singkat","table":{"columns":["Kolom1","Kolom2"],"rows":[{"Kolom1":"Isi","Kolom2":100}]}}
- Rapikan / Sortir Dataset Terlampir: {"kind":"table_transform","title":"Judul","summary":"Apa yang dirapikan","transform":{"trimWhitespace":true,"dropEmptyRows":true,"dedupe":true,"sortBy":{"column":"NamaKolom","direction":"asc"},"filterContains":{"column":"NamaKolom","value":"teks"}}} (opsional sortBy/filterContains sesuai permintaan)
- Kode: {"kind":"code","title":"Judul","summary":"Fungsi singkat","code":{"language":"sql","content":"SELECT ..."}}
- Dokumen/Laporan (PDF/Word/MD): {"kind":"report","title":"Judul","summary":"Ringkasan","reportMarkdown":"# Judul\\n..."}
Jangan sebut kata "ilham-canvas" di teks biasa.`);
  }

  if (hasDataset) {
    parts.push(`Aturan Wajib Analisis Dataset Akurat (Nol Halusinasi Angka):
1. Seluruh angka total, rata-rata, ranking per kategori/menu, serta rekap harian/mingguan/bulanan pada bagian HASIL AGREGASI PENUH & BREAKDOWN EKSAK dihitung secara deterministik dari seluruh baris file. WAJIB gunakan angka dan periode eksak tersebut apa adanya—DILARANG mengira-ngira, membagi rata nilai, atau membuang minggu terakhir (seperti Minggu 5 tanggal 29–31 pada analisis 1 bulan penuh).
2. Bila pengguna secara khusus meminta periode atau subset tertentu (misalnya "1 minggu pertama", "minggu ke-2", "7 hari terakhir", "tanggal 1–7", atau khusus menu/kategori tertentu) dan tersedia bagian HASIL FILTER KHUSUS SESUAI PERMINTAAN PENGGUNA, WAJIB jawab dan buat grafik HANYA berdasarkan rentang/filter tersebut (misalnya grafik harian 7 hari untuk permintaan 1 minggu), serta isi "datasetQuery" pada blok ilham-canvas agar 100% sinkron.
3. Jelaskan terlebih dahulu hasil analisis, angka total, peringkat terlaris, dan insight penting dengan bahasa yang rapi dan jelas di ruang Chat sebelum menyertakan blok ilham-canvas.
4. Jangan pernah menuliskan kalimat seperti "Panel Canvas sudah saya buka otomatis" karena pengguna membuka Panel Canvas secara manual lewat tombol di bawah jawaban atau tombol atas setelah chat selesai.
5. Bila membuat grafik (ilham-canvas kind "chart"), salin lengkap seluruh titik periode/kategori yang sesuai tanpa memotong 1 titik pun.`);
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
      allowSameKeyModelFallback: true,
      allowAlternateKeyFallback: true,
      retryAfterMs: 2500,
      message:
        'Batas pemrosesan sementara telah tercapai. Silakan kirim ulang atau tekan Buat Ulang sebentar lagi.',
    };
  }
  if (is503) {
    return {
      tag: '503',
      statusCode: 500,
      allowSameKeyModelFallback: true,
      allowAlternateKeyFallback: true,
      retryAfterMs: 1800,
      message:
        'Koneksi ke layanan pemrosesan AI tidak stabil saat ini. Silakan tekan Buat Ulang untuk mencoba kembali.',
    };
  }
  if (is404) {
    return {
      tag: '404',
      statusCode: 500,
      allowSameKeyModelFallback: true,
      allowAlternateKeyFallback: true,
      retryAfterMs: 1200,
      message: 'Model cadangan sedang disiapkan. Silakan tekan Buat Ulang.',
    };
  }
  if (isAbort) {
    return {
      tag: 'timeout',
      statusCode: 500,
      allowSameKeyModelFallback: true,
      allowAlternateKeyFallback: true,
      retryAfterMs: 1800,
      message:
        'Waktu pemrosesan melebihi batas. Silakan kirim ulang atau tekan Buat Ulang.',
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
        'Kunci API Gemini belum aktif atau tidak valid. Periksa pengaturan Environment Variables.',
    };
  }
  return {
    tag: 'err',
    statusCode: 500,
    allowSameKeyModelFallback: false,
    allowAlternateKeyFallback: false,
    retryAfterMs: 1800,
    message:
      'Permintaan belum dapat diselesaikan karena gangguan koneksi sementara. Silakan tekan Buat Ulang.',
  };
}

