import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChartSeries,
  formatDatasetAsCsv,
  parseCsvText,
  parseJsonText,
} from './data-analyzer';

test('parseCsvText detects numeric and categorical columns and computes summary stats', () => {
  const csv = [
    'kota,kategori,pendapatan,unit',
    'Jakarta,Elektronik,15000000,12',
    'Bandung,Elektronik,9000000,8',
    'Surabaya,Furnitur,12000000,5',
    'Jakarta,Furnitur,6000000,3',
  ].join('\n');

  const dataset = parseCsvText('penjualan.csv', csv);
  assert.equal(dataset.rowCount, 4);
  assert.equal(dataset.columns.length, 4);

  const revenueCol = dataset.columns.find((c) => c.name === 'pendapatan');
  assert.ok(revenueCol);
  assert.equal(revenueCol.type, 'numeric');
  assert.equal(revenueCol.min, 6000000);
  assert.equal(revenueCol.max, 15000000);
  assert.equal(revenueCol.sum, 42000000);
  assert.equal(revenueCol.mean, 10500000);
  assert.equal(revenueCol.median, 10500000);

  const cityCol = dataset.columns.find((c) => c.name === 'kota');
  assert.ok(cityCol);
  assert.equal(cityCol.type, 'categorical');
  assert.equal(cityCol.uniqueCount, 3);
  assert.ok(dataset.recommendedChart);
  assert.ok(dataset.recommendedChart.data.length > 0);
});

test('buildChartSeries aggregates values accurately by category', () => {
  const rows = [
    { wilayah: 'Jawa Barat', omzet: 100 },
    { wilayah: 'Jawa Barat', omzet: 150 },
    { wilayah: 'Bali', omzet: 200 },
  ];

  const summed = buildChartSeries(rows, 'wilayah', 'omzet', 'sum');
  assert.deepEqual(summed, [
    { label: 'Jawa Barat', value: 250 },
    { label: 'Bali', value: 200 },
  ]);

  const averaged = buildChartSeries(rows, 'wilayah', 'omzet', 'avg');
  assert.deepEqual(averaged, [
    { label: 'Jawa Barat', value: 125 },
    { label: 'Bali', value: 200 },
  ]);
});

test('parseJsonText extracts nested data arrays and flattens nested objects', () => {
  const payload = JSON.stringify({
    status: 'ok',
    data: [
      { id: 1, meta: { region: 'Medan' }, nilai: 85 },
      { id: 2, meta: { region: 'Makassar' }, nilai: 92 },
    ],
  });

  const ds = parseJsonText('api-response.json', payload);
  assert.equal(ds.rowCount, 2);
  assert.equal(ds.sampleRows[0]['meta.region'], 'Medan');
});

test('formatDatasetAsCsv properly escapes quotes and commas', () => {
  const csv = formatDatasetAsCsv(
    ['nama', 'catatan'],
    [{ nama: 'Produk A, Pro', catatan: 'Harga "Promo"' }]
  );
  assert.equal(csv, 'nama,catatan\n"Produk A, Pro","Harga ""Promo"""');
});
