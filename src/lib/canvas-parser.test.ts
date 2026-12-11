import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCanvasFromMarkdown } from './canvas-parser';

test('parseCanvasFromMarkdown extracts chart canvas block and strips fence from markdown', () => {
  const input = [
    'Berikut ringkasan performa penjualan per wilayah.',
    '',
    '```ilham-canvas',
    JSON.stringify({
      kind: 'chart',
      title: 'Pendapatan per Wilayah',
      summary: 'Jakarta memimpin kontribusi omzet Q1.',
      chart: {
        title: 'Pendapatan Wilayah',
        chartType: 'bar',
        unit: 'Jt Rp',
        data: [
          { label: 'Jakarta', value: 420 },
          { label: 'Surabaya', value: 310 },
        ],
      },
    }),
    '```',
  ].join('\n');

  const parsed = parseCanvasFromMarkdown(input);
  assert.equal(parsed.displayMarkdown, 'Berikut ringkasan performa penjualan per wilayah.');
  assert.ok(parsed.canvas);
  assert.equal(parsed.canvas.kind, 'chart');
  assert.equal(parsed.canvas.chart?.data.length, 2);
  assert.equal(parsed.canvas.chart?.chartType, 'bar');
});

test('parseCanvasFromMarkdown returns clean markdown when no canvas block exists', () => {
  const parsed = parseCanvasFromMarkdown('Halo, ada yang bisa dibantu?');
  assert.equal(parsed.displayMarkdown, 'Halo, ada yang bisa dibantu?');
  assert.equal(parsed.canvas, undefined);
});

test('parseCanvasFromMarkdown extracts table and table_transform canvas blocks', () => {
  const tableMd = [
    'Berikut daftar produk siap unduh sebagai Excel atau PDF.',
    '',
    '```ilham-canvas',
    JSON.stringify({
      kind: 'table',
      title: 'Daftar Inventaris',
      summary: '3 item inventaris aktif.',
      table: {
        columns: ['SKU', 'Nama', 'Stok'],
        rows: [
          { SKU: 'A1', Nama: 'Kertas A4', Stok: 50 },
          { SKU: 'B2', Nama: 'Tinta Hitam', Stok: 12 },
        ],
      },
    }),
    '```',
  ].join('\n');

  const parsedTable = parseCanvasFromMarkdown(tableMd);
  assert.ok(parsedTable.canvas);
  assert.equal(parsedTable.canvas.kind, 'table');
  assert.deepEqual(parsedTable.canvas.table?.columns, ['SKU', 'Nama', 'Stok']);
  assert.equal(parsedTable.canvas.table?.rows.length, 2);

  const transformMd = [
    'Data berhasil dirapikan dan diurutkan.',
    '',
    '```ilham-canvas',
    JSON.stringify({
      kind: 'table_transform',
      title: 'Data Pelanggan Rapi',
      summary: 'Duplikat dihapus dan diurutkan berdasarkan Total.',
      transform: {
        trimWhitespace: true,
        dropEmptyRows: true,
        dedupe: true,
        sortBy: { column: 'Total', direction: 'desc' },
        filterContains: { column: 'Kota', value: 'Bandung' },
      },
    }),
    '```',
  ].join('\n');

  const parsedTransform = parseCanvasFromMarkdown(transformMd);
  assert.ok(parsedTransform.canvas);
  assert.equal(parsedTransform.canvas.kind, 'table_transform');
  assert.equal(parsedTransform.canvas.tableTransform?.dedupe, true);
  assert.deepEqual(parsedTransform.canvas.tableTransform?.sortBy, {
    column: 'Total',
    direction: 'desc',
  });
  assert.deepEqual(parsedTransform.canvas.tableTransform?.filterContains, {
    column: 'Kota',
    value: 'Bandung',
  });
});

test('parseCanvasFromMarkdown preserves optional chart datasetQuery filter metadata', () => {
  const input = [
    'Berikut grafik penjualan khusus Minggu 1.',
    '',
    '```ilham-canvas',
    JSON.stringify({
      kind: 'chart',
      title: 'Penjualan Minggu 1',
      chart: {
        title: 'Tren Harian Minggu 1',
        chartType: 'bar',
        unit: 'Rp',
        datasetQuery: {
          weekNumber: 1,
          granularity: 'day',
          filterColumn: 'menu',
          filterValue: 'Kopi Aren',
        },
        data: [{ label: '01 Nov', value: 150000 }],
      },
    }),
    '```',
  ].join('\n');

  const parsed = parseCanvasFromMarkdown(input);
  assert.ok(parsed.canvas?.chart?.datasetQuery);
  assert.deepEqual(parsed.canvas.chart.datasetQuery, {
    dateFrom: undefined,
    dateTo: undefined,
    weekNumber: 1,
    lastNDays: undefined,
    firstNDays: undefined,
    filterColumn: 'menu',
    filterValue: 'Kopi Aren',
    granularity: 'day',
  });
});

