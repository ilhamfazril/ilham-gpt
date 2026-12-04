import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyTableTransform,
  buildDocxBlob,
  buildPdfBlob,
  buildXlsxBlob,
  extractMarkdownTable,
  parseDocumentBlocks,
  sanitizeTextForPdf,
} from './document-utils';

test('parseDocumentBlocks parses headings, bullets, numbered lists, paragraphs, and tables cleanly', () => {
  const md = `# Laporan Bulanan\n\nRingkasan **penjualan** [detail](https://example.com).\n\n- Poin pertama\n1. Langkah kesatu\n\n| Nama | Nilai |\n| --- | --- |\n| Budi | 90 |\n| Ani | 95 |`;
  const blocks = parseDocumentBlocks(md);
  assert.equal(blocks[0]?.type, 'heading');
  assert.equal(blocks[1]?.type, 'paragraph');
  assert.equal(blocks[2]?.type, 'bullet');
  assert.equal(blocks[3]?.type, 'numbered');
  assert.equal(blocks[4]?.type, 'table');

  const extracted = extractMarkdownTable(md);
  assert.ok(extracted);
  assert.deepEqual(extracted.columns, ['Nama', 'Nilai']);
  assert.equal(extracted.rows[0]?.Nilai, 90);
});

test('applyTableTransform trims whitespace, removes empty/duplicate rows, and sorts numerically & alphabetically', () => {
  const cols = ['Nama', 'Skor'];
  const rows = [
    { Nama: '  Budi  ', Skor: '80' },
    { Nama: '', Skor: '' },
    { Nama: 'Budi', Skor: '80' },
    { Nama: 'Ani', Skor: '100' },
    { Nama: 'Cici', Skor: '90' },
  ];

  const result = applyTableTransform(cols, rows, {
    dropEmptyRows: true,
    dedupe: true,
    trimWhitespace: true,
    sortBy: { column: 'Skor', direction: 'desc' },
  });

  assert.equal(result.removedCount, 2);
  assert.deepEqual(
    result.rows.map((r) => r.Nama),
    ['Ani', 'Cici', 'Budi']
  );
});

test('sanitizeTextForPdf normalizes smart quotes and non-Latin characters cleanly', () => {
  const clean = sanitizeTextForPdf('“Halo” — *Ilham* 🚀');
  assert.equal(clean, '"Halo" - Ilham');
});

test('buildDocxBlob, buildPdfBlob, and buildXlsxBlob produce valid binary document blobs', async () => {
  const md = '## Jadwal Kerja\n\nBerikut rincian tugas:\n- Audit server\n\n| Hari | PIC |\n| --- | --- |\n| Senin | Ilham |';
  const [docxBlob, pdfBlob, xlsxBlob] = await Promise.all([
    buildDocxBlob('Dokumen Uji', md),
    buildPdfBlob('Dokumen Uji', md),
    buildXlsxBlob('Jadwal', ['Hari', 'PIC'], [{ Hari: 'Senin', PIC: 'Ilham' }]),
  ]);

  assert.ok(docxBlob.size > 500);
  assert.ok(pdfBlob.size > 500);
  assert.ok(xlsxBlob.size > 500);
});
