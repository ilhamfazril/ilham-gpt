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

test('selectModelChain uses flash-lite primary for fast mode and hydrogen primary for deep mode', () => {
  assert.deepEqual(selectModelChain('chat', 'fast'), [
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);
  assert.deepEqual(selectModelChain('chat', 'deep'), [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);
});

test('resolveThinkingLevelForModel uses MINIMAL for flash-lite fast and LOW for hydrogen fast', () => {
  assert.equal(
    resolveThinkingLevelForModel('gemini-3.1-flash-lite', 'fast'),
    ThinkingLevel.MINIMAL
  );
  assert.equal(
    resolveThinkingLevelForModel('gemini-4-hydrogen', 'fast'),
    ThinkingLevel.LOW
  );
  assert.equal(
    resolveThinkingLevelForModel('gemini-3.1-flash-lite', 'deep'),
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

test('classifyGeminiError prevents same-key 429 hammering and allows 503 model fallback', () => {
  const rateLimit = classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED'));
  assert.equal(rateLimit.tag, '429');
  assert.equal(rateLimit.statusCode, 429);
  assert.equal(rateLimit.allowSameKeyModelFallback, false);
  assert.equal(rateLimit.allowAlternateKeyFallback, true);
  assert.equal(rateLimit.retryAfterMs, 5000);

  const unavailable = classifyGeminiError(new Error('503 UNAVAILABLE: high demand'));
  assert.equal(unavailable.tag, '503');
  assert.equal(unavailable.statusCode, 500);
  assert.equal(unavailable.allowSameKeyModelFallback, true);
  assert.equal(unavailable.retryAfterMs, 3000);

  const authErr = classifyGeminiError(new Error('PERMISSION_DENIED: API_KEY_INVALID'));
  assert.equal(authErr.tag, 'auth');
  assert.equal(authErr.statusCode, 400);
  assert.equal(authErr.allowSameKeyModelFallback, false);
});

