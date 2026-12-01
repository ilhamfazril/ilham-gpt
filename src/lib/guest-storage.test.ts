import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatConversationAsMarkdown,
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
