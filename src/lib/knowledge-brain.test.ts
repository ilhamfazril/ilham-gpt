import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatKnowledgeContextForPrompt,
  getFallbackDefaultKnowledgeEntries,
  isPlatformOrCreatorQuery,
  matchKnowledgeEntries,
  OFFICIAL_PLATFORM_SOURCE,
  validateKnowledgeInput,
  type KnowledgeEntryRecord,
} from './knowledge-brain';

test('validateKnowledgeInput accepts valid entry and rejects empty or oversized input', () => {
  const valid = validateKnowledgeInput({
    title: 'Profil Budi Santoso',
    keywords: 'budi santoso, siapa budi',
    content: 'Budi Santoso adalah mentor teknologi dari Bandung.',
    category: 'profil',
    isActive: true,
    isCore: false,
  });
  assert.equal(valid.ok, true);

  const shortTitle = validateKnowledgeInput({
    title: 'A',
    keywords: '',
    content: 'Isi valid lebih dari lima karakter.',
    category: 'umum',
  });
  assert.equal(shortTitle.ok, false);

  const shortContent = validateKnowledgeInput({
    title: 'Judul Valid',
    keywords: '',
    content: 'Hai',
    category: 'umum',
  });
  assert.equal(shortContent.ok, false);
});

test('isPlatformOrCreatorQuery detects questions about creator, release date, and version', () => {
  assert.equal(
    isPlatformOrCreatorQuery('Siapa pembuat web ini dan kapan web ini resmi dirilis developer?'),
    true
  );
  assert.equal(isPlatformOrCreatorQuery('Apa versi web IlhamGPT saat ini?'), true);
  assert.equal(isPlatformOrCreatorQuery('Bagaimana cara membuat nasi goreng enak?'), false);
});

test('matchKnowledgeEntries matches default creator/release entry and attaches official source', () => {
  const entries = getFallbackDefaultKnowledgeEntries();
  const result = matchKnowledgeEntries(
    'Siapa pembuat web ini? Kapan web ini resmi dirilis developer?',
    entries
  );

  assert.ok(result.matchedEntries.length >= 1);
  assert.equal(result.officialSource?.uri, OFFICIAL_PLATFORM_SOURCE.uri);
  assert.equal(result.officialSource?.title, 'Sumber Resmi Platform IlhamGPT');
  assert.equal(result.shouldSkipWebSearch, true);

  const formatted = formatKnowledgeContextForPrompt(result.matchedEntries);
  assert.match(formatted, /Ilham Fazril/);
  assert.match(formatted, /06 Desember 2026/);
});

test('matchKnowledgeEntries matches custom person profile added in admin brain', () => {
  const customEntries: KnowledgeEntryRecord[] = [
    ...getFallbackDefaultKnowledgeEntries(),
    {
      id: 99,
      title: 'Profil Raka Pratama',
      keywords: 'raka pratama, siapa raka, profil raka',
      content: 'Raka Pratama adalah desainer UI/UX yang berkolaborasi pada proyek kreatif.',
      category: 'profil',
      isActive: true,
      isCore: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 100,
      title: 'Profil Nonaktif',
      keywords: 'rahasia tidak aktif',
      content: 'Ini tidak boleh muncul.',
      category: 'umum',
      isActive: false,
      isCore: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  const matchRaka = matchKnowledgeEntries('Tolong jelaskan siapa Raka Pratama?', customEntries);
  assert.equal(matchRaka.matchedEntries[0]?.id, 99);
  assert.equal(matchRaka.shouldSkipWebSearch, true);
  assert.equal(matchRaka.officialSource?.title, 'Sumber Resmi Platform IlhamGPT');

  const matchInactive = matchKnowledgeEntries('rahasia tidak aktif', customEntries);
  assert.equal(matchInactive.matchedEntries.length, 0);
});

test('matchKnowledgeEntries preserves web search when user supplies URL or uses research mode', () => {
  const entries = getFallbackDefaultKnowledgeEntries();
  const resResearch = matchKnowledgeEntries('Siapa pembuat web ini?', entries, {
    mode: 'research',
  });
  assert.ok(resResearch.matchedEntries.length >= 1);
  assert.equal(resResearch.shouldSkipWebSearch, false);

  const resWithUrl = matchKnowledgeEntries(
    'Cek portofolio pembuat di https://www.ilhamfazril.my.id/',
    entries
  );
  assert.ok(resWithUrl.matchedEntries.length >= 1);
  assert.equal(resWithUrl.shouldSkipWebSearch, false);

  const resFollowUpToday = matchKnowledgeEntries(
    'Tanggal berapa IlhamGPT rilis — Berarti resmi rilis per hari ini?',
    entries
  );
  assert.ok(resFollowUpToday.matchedEntries.length >= 1);
  assert.equal(resFollowUpToday.shouldSkipWebSearch, true);
});
