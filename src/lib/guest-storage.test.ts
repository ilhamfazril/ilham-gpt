import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatConversationAsMarkdown,
  getAccountStorageKey,
  mergeAccountConversations,
  sanitizeConversationForStorage,
  stripMarkdownForSpeech,
} from './guest-storage';
import type { ConversationItem } from './types';

test('stripMarkdownForSpeech removes markdown syntax cleanly for TTS', () => {
  const md = '# Judul\nHalo **IlhamGPT**! Lihat [link](https://example.com) dan `kode`.\n```sql\nSELECT 1;\n```';
  const spoken = stripMarkdownForSpeech(md);
  assert.equal(spoken.includes('**'), false);
  assert.equal(spoken.includes('https://example.com'), false);
  assert.equal(spoken.includes('blok kode tersedia di layar'), true);
});

test('formatConversationAsMarkdown exports conversation with sources', () => {
  const conv: ConversationItem = {
    id: 'local_1',
    title: 'Analisis Penjualan',
    mode: 'research',
    updatedAt: '2026-11-30T10:00:00Z',
    messages: [
      { id: 'u1', role: 'user', content: 'Cek tren ekspor 2026', createdAt: '2026-11-30T10:00:00Z' },
      {
        id: 'a1',
        role: 'assistant',
        content: 'Ekspor tumbuh 8%.',
        sources: [{ title: 'BPS', uri: 'https://bps.go.id' }],
        createdAt: '2026-11-30T10:00:05Z',
      },
    ],
  };

  const md = formatConversationAsMarkdown(conv);
  assert.equal(md.includes('# Analisis Penjualan'), true);
  assert.equal(md.includes('## Pengguna'), true);
  assert.equal(md.includes('[BPS](https://bps.go.id)'), true);
});

test('sanitizeConversationForStorage drops streaming flags and caps dataset rows', () => {
  const rows = Array.from({ length: 120 }, (_, i) => ({ id: i }));
  const conv: ConversationItem = {
    id: 'local_2',
    title: 'Big Data',
    mode: 'analyst',
    updatedAt: '2026-11-30T10:00:00Z',
    messages: [
      { id: 'u1', role: 'user', content: 'Tes', createdAt: '2026-11-30T10:00:00Z' },
      { id: 'a1', role: 'assistant', content: '', isStreaming: true, createdAt: '2026-11-30T10:00:01Z' },
    ],
    dataset: {
      id: 'ds1',
      name: 'big.csv',
      rowCount: 120,
      columns: [],
      sampleRows: rows.slice(0, 10),
      allRows: rows,
    },
  };

  const sanitized = sanitizeConversationForStorage(conv);
  assert.equal(sanitized.messages.length, 1);
  assert.equal(sanitized.dataset?.allRows.length, 80);
});

test('getAccountStorageKey isolates storage per Google uid', () => {
  assert.equal(getAccountStorageKey('uid_abc'), 'ilhamgpt_account_conversations_v1_uid_abc');
  assert.notEqual(getAccountStorageKey('uid_abc'), getAccountStorageKey('uid_xyz'));
});

test('mergeAccountConversations hydrates cloud items from cache and keeps unsynced local chats', () => {
  const cloud: ConversationItem[] = [
    {
      id: 'db_10',
      dbId: 10,
      title: 'Cloud Chat',
      mode: 'chat',
      messages: [],
      updatedAt: '2026-12-01T10:00:00Z',
    },
  ];
  const cached: ConversationItem[] = [
    {
      id: 'db_10',
      dbId: 10,
      title: 'Cloud Chat',
      mode: 'chat',
      messages: [{ id: 'm1', role: 'user', content: 'Halo cloud', createdAt: '2026-12-01T10:00:00Z' }],
      updatedAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'local_99',
      title: 'Offline Chat',
      mode: 'chat',
      messages: [{ id: 'm2', role: 'user', content: 'Belum sinkron', createdAt: '2026-12-01T11:00:00Z' }],
      updatedAt: '2026-12-01T11:00:00Z',
    },
  ];

  const merged = mergeAccountConversations(cloud, cached);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'local_99');
  assert.equal(merged[1].id, 'db_10');
  assert.equal(merged[1].messages.length, 1);
});
