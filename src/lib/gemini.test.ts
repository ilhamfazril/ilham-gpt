import assert from 'node:assert/strict';
import test from 'node:test';
import { ThinkingLevel } from '@google/genai';
import {
  buildIlhamSystemInstruction,
  classifyGeminiError,
  detectPromptCapabilities,
  parseGeminiApiKeys,
  promptWantsCanvas,
  resolveEffectiveWebQuery,
  resolveThinkingLevelForModel,
  selectModelChain,
} from './gemini';

test('selectModelChain uses reliable multimodal chain for attachments/deep and instant flash-lite chain for fast chat', () => {
  assert.deepEqual(selectModelChain('chat', 'fast'), [
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
  ]);
  assert.deepEqual(selectModelChain('chat', 'deep'), [
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
  ]);
  assert.deepEqual(selectModelChain('chat', 'fast', true), [
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
  ]);
});

test('resolveThinkingLevelForModel uses MINIMAL for flash-lite models, LOW for 3.5-flash fast, and HIGH for deep', () => {
  assert.equal(
    resolveThinkingLevelForModel('gemini-3.1-flash-lite', 'fast'),
    ThinkingLevel.MINIMAL
  );
  assert.equal(
    resolveThinkingLevelForModel('gemini-3.5-flash-lite', 'fast'),
    ThinkingLevel.MINIMAL
  );
  assert.equal(
    resolveThinkingLevelForModel('gemini-3.5-flash', 'fast'),
    ThinkingLevel.LOW
  );
  assert.equal(
    resolveThinkingLevelForModel('gemini-3.5-flash', 'deep'),
    ThinkingLevel.HIGH
  );
});

test('promptWantsCanvas stays false for casual chat to save prompt tokens', () => {
  assert.equal(promptWantsCanvas('chat', false, 'Halo, apa kabar?'), false);
  assert.equal(promptWantsCanvas('chat', false, 'Buatkan grafik penjualan'), true);
  assert.equal(promptWantsCanvas('analyst', false, 'Analisis singkat'), true);
  assert.equal(promptWantsCanvas('chat', true, 'Ringkas data ini'), true);
});

test('detectPromptCapabilities triggers auto web search for profiles, news, domains, and research mode while keeping casual chat fast', () => {
  const urlCap = detectPromptCapabilities('chat', 'Ringkas https://example.com/berita');
  assert.equal(urlCap.useUrlContext, true);

  const profileCap = detectPromptCapabilities('chat', 'Siapakah Ilham Fazril Asal Cimahi?');
  assert.equal(profileCap.useWebSearch, true);

  const eduCap = detectPromptCapabilities(
    'chat',
    'Oke lupakan saja. Sekarang saya mau informasi riwayat pendidikan Ilham Fazril'
  );
  assert.equal(eduCap.useWebSearch, true);

  const domainCap = detectPromptCapabilities('chat', 'Cek website ilhamfazril.my.id');
  assert.equal(domainCap.useWebSearch, true);
  assert.equal(domainCap.useUrlContext, true);

  const researchCap = detectPromptCapabilities('research', 'Berapa kurs rupiah terbaru hari ini?');
  assert.equal(researchCap.useWebSearch, true);

  const plainCap = detectPromptCapabilities('chat', 'Jelaskan hukum Newton');
  assert.equal(plainCap.useWebSearch, false);
  assert.equal(plainCap.useUrlContext, false);
});

test('resolveEffectiveWebQuery inherits prior person subject on referential follow-ups without leaking into new names', () => {
  const followUp = resolveEffectiveWebQuery([
    { role: 'user', content: 'Siapakah Ilham Fazril?' },
    { role: 'assistant', content: 'Ilham Fazril adalah Web Developer...' },
    { role: 'user', content: 'Bagaimana riwayat pendidikannya?' },
  ]);
  assert.equal(followUp.includes('Ilham Fazril'), true);
  assert.equal(followUp.includes('riwayat pendidikannya'), true);

  const switchedSubject = resolveEffectiveWebQuery([
    { role: 'user', content: 'Siapakah Ilham Fazril?' },
    { role: 'assistant', content: 'Ilham Fazril adalah...' },
    { role: 'user', content: 'Sekarang jelaskan riwayat pendidikan Budi Santoso' },
  ]);
  assert.equal(switchedSubject, 'Sekarang jelaskan riwayat pendidikan Budi Santoso');
});

test('buildIlhamSystemInstruction injects current date context and omits heavy canvas schema on casual chat', () => {
  const casualPrompt = buildIlhamSystemInstruction('chat', false, 'Tes', 'Senin, 30 November 2026');
  const analystPrompt = buildIlhamSystemInstruction('analyst', true, 'Hitung total', 'Senin, 30 November 2026');
  assert.equal(casualPrompt.includes('Senin, 30 November 2026'), true);
  assert.equal(casualPrompt.includes('ilham-canvas'), false);
  assert.equal(analystPrompt.includes('ilham-canvas'), true);
});

test('parseGeminiApiKeys deduplicates and ignores placeholders', () => {
  const keys = parseGeminiApiKeys('key_1', 'key_2, key_1, MY_GEMINI_API_KEY\nkey_3');
  assert.deepEqual(keys, ['key_1', 'key_2', 'key_3']);
});

test('buildIlhamSystemInstruction includes high-level visual protocol when attachment is present', () => {
  const withImg = buildIlhamSystemInstruction('chat', false, 'Dimana ini?', 'Kamis, 4 Desember 2026', true);
  assert.equal(withImg.includes('Protokol Analisis Gambar, PDF & Lampiran Tingkat Tinggi'), true);
});

test('classifyGeminiError allows fallback across independent models and never uses sibuk wording', () => {
  const rateLimit = classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED'));
  assert.equal(rateLimit.tag, '429');
  assert.equal(rateLimit.statusCode, 429);
  assert.equal(rateLimit.allowSameKeyModelFallback, true);
  assert.equal(rateLimit.allowAlternateKeyFallback, true);
  assert.equal(rateLimit.message.toLowerCase().includes('sibuk'), false);

  const unavailable = classifyGeminiError(new Error('503 UNAVAILABLE: high demand'));
  assert.equal(unavailable.tag, '503');
  assert.equal(unavailable.statusCode, 500);
  assert.equal(unavailable.allowSameKeyModelFallback, true);
  assert.equal(unavailable.message.toLowerCase().includes('sibuk'), false);

  const authErr = classifyGeminiError(new Error('PERMISSION_DENIED: API_KEY_INVALID'));
  assert.equal(authErr.tag, 'auth');
  assert.equal(authErr.statusCode, 400);
  assert.equal(authErr.allowSameKeyModelFallback, false);
});

test('coder mode prioritizes gemini-3.5-flash, stays focused without noisy web searches, and includes strict error/step-by-step protocol', () => {
  assert.deepEqual(selectModelChain('coder', 'fast'), [
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
  ]);
  assert.equal(promptWantsCanvas('writer', false, 'Buatkan surat lamaran kerja'), true);

  const codingNormal = detectPromptCapabilities(
    'coder',
    'Buatkan REST API login Laravel terbaru dan perbaiki error 500 ini'
  );
  assert.equal(codingNormal.useWebSearch, false);

  const codingExplicitUrl = detectPromptCapabilities(
    'coder',
    'Cek dokumentasi https://nextjs.org/docs lalu perbaiki route ini'
  );
  assert.equal(codingExplicitUrl.useWebSearch, true);
  assert.equal(codingExplicitUrl.useUrlContext, true);

  const coderInstr = buildIlhamSystemInstruction('coder', false, 'Debug Python');
  assert.equal(coderInstr.includes('ANTISIPASI ERROR SEBELUM KODE DIBERIKAN'), true);
  assert.equal(coderInstr.includes('STEP-BY-STEP'), true);

  const writerInstr = buildIlhamSystemInstruction('writer', true, 'Rapikan Excel ini dan buatkan PDF');
  assert.equal(writerInstr.includes('Buat & Edit Dokumen'), true);
  assert.equal(writerInstr.includes('table_transform'), true);
  assert.equal(writerInstr.includes('"kind":"table"'), true);

  assert.deepEqual(selectModelChain('writer', 'fast'), [
    'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
  ]);

  const writerCv = detectPromptCapabilities(
    'writer',
    'Buatkan CV untuk lulusan SMK jurusan RPL dengan riwayat pekerjaan freelance'
  );
  assert.equal(writerCv.useWebSearch, false);

  const writerWithUrl = detectPromptCapabilities(
    'writer',
    'Edit profil perusahaan ini berdasarkan https://contohperusahaan.co.id lalu buatkan DOCX'
  );
  assert.equal(writerWithUrl.useWebSearch, true);
  assert.equal(writerWithUrl.useUrlContext, true);
});

test('follow-up date confirmations and casual reactions avoid noisy auto web search and preserve anchor context', () => {
  const capConfirm = detectPromptCapabilities('chat', 'Berarti resmi rilis per hari ini?');
  assert.equal(capConfirm.useWebSearch, false);

  const capReaction = detectPromptCapabilities('chat', 'Loh sekarang kan tanggal 6');
  assert.equal(capReaction.useWebSearch, false);

  const capInterjection = detectPromptCapabilities('chat', 'Owalahh');
  assert.equal(capInterjection.useWebSearch, false);

  const anchoredFollowUp = resolveEffectiveWebQuery([
    { role: 'user', content: 'Tanggal berapa IlhamGPT rilis' },
    { role: 'assistant', content: 'IlhamGPT dirilis pada 06 Desember 2026.' },
    { role: 'user', content: 'Berarti resmi rilis per hari ini?' },
    { role: 'assistant', content: 'Ya...' },
    { role: 'user', content: 'Loh sekarang kan tanggal 6' },
  ]);
  assert.equal(anchoredFollowUp.includes('IlhamGPT'), true);
  assert.equal(anchoredFollowUp.includes('tanggal 6'), true);

  const sysInstr = buildIlhamSystemInstruction('chat', false, 'Owalahh', 'Minggu, 6 Desember 2026');
  assert.equal(sysInstr.includes('jangan pernah beralih bahasa daerah hanya karena kata seru'), true);

  const anchoredDirectoryFollowUp = resolveEffectiveWebQuery([
    { role: 'user', content: 'Siapa Rizky?' },
    { role: 'assistant', content: 'Rizky adalah pelajar di SMPN 16 Cimahi.' },
    { role: 'user', content: 'IG-nya apa?' },
  ]);
  assert.equal(anchoredDirectoryFollowUp.includes('Rizky'), true);
  assert.equal(anchoredDirectoryFollowUp.includes('IG-nya'), true);
});


