import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ILHAM_DIRECTORY_API_URL,
  formatDirectoryContextForPrompt,
  ILHAM_BOOST_URL,
  lookupIlhamDirectory,
  matchDirectoryProfiles,
  resolveIlhamDirectoryApiUrl,
  sanitizeDirectoryProfile,
  shouldConsultIlhamDirectory,
} from './ilham-directory';

const SAMPLE_RAW_PROFILES = [
  {
    id: 4,
    slug: 'rizky',
    fullName: 'Rizky',
    aliases: ['Kiki'],
    headline: 'Pelajar',
    category: 'Umum',
    city: 'Cimahi',
    bio: 'Rizky adalah pelajar di SMPN 16 Cimahi yang gemar hiking dan penggemar JKT48.',
    skills: ['Aktif Dalam Ekplorasi Gunung / Hiking', 'Aktif Dalam JKT48'],
    avatarUrl: 'data:image/webp;base64,' + 'A'.repeat(25000),
    links: {
      website: null,
      instagram: 'https://www.instagram.com/rizkyboy270',
      github: null,
      linkedin: null,
      whatsapp: 'https://wa.me/6285795784423',
    },
    profileUrl: 'https://ilhamdirectory.my.id/profil/rizky',
    updatedAt: '2026-12-10T08:03:42.232Z',
  },
];

test('resolveIlhamDirectoryApiUrl falls back safely and trims trailing slash', () => {
  assert.equal(
    DEFAULT_ILHAM_DIRECTORY_API_URL,
    'https://ilhamdirectory.my.id/api/profiles'
  );
  assert.equal(resolveIlhamDirectoryApiUrl(undefined), DEFAULT_ILHAM_DIRECTORY_API_URL);
  assert.equal(resolveIlhamDirectoryApiUrl('not-a-url'), DEFAULT_ILHAM_DIRECTORY_API_URL);
  assert.equal(
    resolveIlhamDirectoryApiUrl('https://custom.directory.id/api/profiles/'),
    'https://custom.directory.id/api/profiles'
  );
});

test('sanitizeDirectoryProfile strips huge avatarUrl and preserves clean profile fields', () => {
  const sanitized = sanitizeDirectoryProfile(SAMPLE_RAW_PROFILES[0]);
  assert.ok(sanitized);
  assert.equal('avatarUrl' in sanitized, false);
  assert.equal(sanitized.fullName, 'Rizky');
  assert.deepEqual(sanitized.aliases, ['Kiki']);
  assert.equal(sanitized.links.instagram, 'https://www.instagram.com/rizkyboy270');
  assert.equal(sanitized.links.github, null);
  assert.equal(sanitized.profileUrl, 'https://ilhamdirectory.my.id/profil/rizky');
});

test('shouldConsultIlhamDirectory targets person/directory questions and skips coding or casual interjections', () => {
  assert.equal(shouldConsultIlhamDirectory('Siapa itu Rizky?', 'chat'), true);
  assert.equal(shouldConsultIlhamDirectory('Siapa saja yang terdaftar di IlhamDirectory?', 'chat'), true);
  assert.equal(shouldConsultIlhamDirectory('Owalahh', 'chat'), false);
  assert.equal(shouldConsultIlhamDirectory('Buatkan fungsi sort array TypeScript', 'coder'), false);
  assert.equal(shouldConsultIlhamDirectory('Jelaskan cara fetch API IlhamDirectory di Next.js', 'coder'), true);
});

test('matchDirectoryProfiles matches single name & aliases accurately without hijacking unrelated multi-word celebrity names', () => {
  const sanitized = SAMPLE_RAW_PROFILES.map((p) => sanitizeDirectoryProfile(p)!);

  const rizkyMatch = matchDirectoryProfiles('Siapa itu Rizky dari Cimahi?', sanitized);
  assert.equal(rizkyMatch.matchedProfiles.length, 1);
  assert.equal(rizkyMatch.matchedProfiles[0]?.slug, 'rizky');
  assert.equal(rizkyMatch.shouldSkipWebSearch, true);

  const aliasMatch = matchDirectoryProfiles('Apa Instagram Kiki?', sanitized);
  assert.equal(aliasMatch.matchedProfiles.length, 1);
  assert.equal(aliasMatch.matchedProfiles[0]?.slug, 'rizky');
  assert.equal(aliasMatch.shouldSkipWebSearch, true);

  // Must NOT hijack "Rizky Febian" into single-name "Rizky"
  const celebrityMatch = matchDirectoryProfiles('Siapa Rizky Febian?', sanitized);
  assert.equal(celebrityMatch.matchedProfiles.length, 0);
  assert.equal(celebrityMatch.shouldSkipWebSearch, false);
});

test('lookupIlhamDirectory runs targeted ?q first, falls back once to full list when 0 hits, and strips avatarUrl from formatted context', async () => {
  const calls: string[] = [];
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('?q=')) {
      // Simulate ?q missing due to alias or multi-word query
      return new Response(JSON.stringify({ profiles: [], total: 1 }), { status: 200 });
    }
    return new Response(
      JSON.stringify({ profiles: SAMPLE_RAW_PROFILES, total: 1, updatedAt: '2026-12-10T08:03:42.232Z' }),
      { status: 200 }
    );
  };

  const result = await lookupIlhamDirectory({
    promptText: 'Apa Instagram Kiki di Cimahi?',
    mode: 'chat',
    fetchFn: mockFetch,
  });

  assert.equal(result.consulted, true);
  assert.equal(result.failed, false);
  assert.equal(calls.length, 2);
  assert.match(calls[0], /\?q=/);
  assert.equal(calls[1], DEFAULT_ILHAM_DIRECTORY_API_URL);
  assert.equal(result.matchedProfiles.length, 1);
  assert.equal(result.sources[0]?.uri, 'https://ilhamdirectory.my.id/profil/rizky');
  assert.equal(result.contextText.includes('data:image/webp;base64'), false);
  assert.match(result.contextText, /SMPN 16 Cimahi/);
  assert.match(result.contextText, /https:\/\/www\.instagram\.com\/rizkyboy270/);
});

test('lookupIlhamDirectory distinguishes explicit directory miss vs general public query miss and handles network errors safely', async () => {
  const emptyFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ profiles: SAMPLE_RAW_PROFILES, total: 1 }), { status: 200 });

  const explicitMiss = await lookupIlhamDirectory({
    promptText: 'Apakah Andi Wijaya sudah terdaftar di IlhamDirectory?',
    mode: 'chat',
    fetchFn: emptyFetch,
  });
  assert.equal(explicitMiss.matchedProfiles.length, 0);
  assert.equal(explicitMiss.explicitDirectoryQuery, true);
  assert.match(explicitMiss.contextText, /belum terdaftar di IlhamDirectory/i);
  assert.equal(explicitMiss.contextText.includes(ILHAM_BOOST_URL), true);

  const generalMissCtx = formatDirectoryContextForPrompt({
    consulted: true,
    explicitDirectoryQuery: false,
    isListingQuery: false,
    matchedProfiles: [],
    totalDirectoryProfiles: 1,
    failed: false,
  });
  assert.match(generalMissCtx, /tokoh publik\/umum/i);
  assert.equal(generalMissCtx.includes(ILHAM_BOOST_URL), true);

  const failingFetch: typeof fetch = async () => {
    throw new Error('Network timeout');
  };
  const gracefulError = await lookupIlhamDirectory({
    promptText: 'Siapa Rizky?',
    mode: 'chat',
    fetchFn: failingFetch,
  });
  assert.equal(gracefulError.consulted, true);
  assert.equal(gracefulError.failed, true);
  assert.equal(gracefulError.matchedProfiles.length, 0);
  assert.equal(gracefulError.contextText, '');
});
