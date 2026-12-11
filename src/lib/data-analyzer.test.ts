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

test('toFiniteNumber and parseFlexibleDate handle Indonesian currencies, negatives, and date formats', async () => {
  const { toFiniteNumber, parseFlexibleDate } = await import('./data-analyzer');

  assert.equal(toFiniteNumber('Rp 1.500.000'), 1500000);
  assert.equal(toFiniteNumber('IDR 250.000,-'), 250000);
  assert.equal(toFiniteNumber('(12.500)'), -12500);
  assert.equal(toFiniteNumber('$1,250.50'), 1250.5);

  const iso = parseFlexibleDate('2026-12-06');
  assert.ok(iso);
  assert.equal(iso.toISOString().slice(0, 10), '2026-12-06');

  const dmy = parseFlexibleDate('25/12/2026');
  assert.ok(dmy);
  assert.equal(dmy.toISOString().slice(0, 10), '2026-12-25');

  const indo = parseFlexibleDate('6 Des 2026');
  assert.ok(indo);
  assert.equal(indo.toISOString().slice(0, 10), '2026-12-06');

  // Excel serial 46000 -> 2025-12-09
  const excel = parseFlexibleDate(46000, true);
  assert.ok(excel);
  assert.equal(excel.getUTCFullYear(), 2025);
});

test('parseRowsToDataset & buildDatasetPromptContext compute exact totals across >120 rows without averaging out', async () => {
  const { parseRowsToDataset, buildDatasetPromptContext, buildChartSeries } = await import('./data-analyzer');

  // 120 rows across 4 distinct weeks with non-uniform menu revenues & quantities
  const rows: Record<string, unknown>[] = [];
  let expectedTotalRevenue = 0;
  let expectedKopiQty = 0;
  let expectedKopiRev = 0;
  const expectedWeeklyRev = [0, 0, 0, 0];

  for (let i = 0; i < 120; i++) {
    const day = (i % 28) + 1;
    const weekIdx = Math.floor((day - 1) / 7);
    const dateStr = `2026-11-${String(day).padStart(2, '0')}`;

    const isKopi = i % 3 === 0;
    const isMatcha = i % 3 === 1;
    const menu = isKopi ? 'Kopi Aren' : isMatcha ? 'Matcha Latte' : 'Croissant';
    const qty = isKopi ? 5 : isMatcha ? 2 : 1;
    // Skew week 4 sharply upward so weeks are never flat/averaged
    const multiplier = weekIdx === 3 ? 3 : weekIdx + 1;
    const unitPrice = isKopi ? 25000 : isMatcha ? 32000 : 18000;
    const total = qty * unitPrice * multiplier;

    expectedTotalRevenue += total;
    expectedWeeklyRev[weekIdx] += total;
    if (isKopi) {
      expectedKopiQty += qty;
      expectedKopiRev += total;
    }

    rows.push({
      tanggal: dateStr,
      menu,
      qty,
      total_pendapatan: total,
    });
  }

  const ds = parseRowsToDataset('penjualan-nov.csv', rows);
  assert.equal(ds.rowCount, 120);
  assert.equal(ds.allRows.length, 120);

  const weeklySeries = buildChartSeries(ds.allRows, 'tanggal', 'total_pendapatan', 'sum', {
    maxPoints: 10,
    timeGranularity: 'week',
  });
  assert.equal(weeklySeries.length, 4);
  assert.equal(weeklySeries[0].value, expectedWeeklyRev[0]);
  assert.equal(weeklySeries[1].value, expectedWeeklyRev[1]);
  assert.equal(weeklySeries[2].value, expectedWeeklyRev[2]);
  assert.equal(weeklySeries[3].value, expectedWeeklyRev[3]);

  const rankedMenuSeries = buildChartSeries(ds.allRows, 'menu', 'total_pendapatan', 'sum', {
    maxPoints: 10,
    sort: 'desc',
  });
  assert.equal(rankedMenuSeries[0].label, 'Kopi Aren');
  assert.equal(rankedMenuSeries[0].value, expectedKopiRev);

  const context = buildDatasetPromptContext(
    ds,
    'Berapa total pendapatan bulan ini dan menu Kopi Aren paling laku? Buatkan grafik mingguan'
  );
  const fmt = (n: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);
  assert.equal(context.includes(fmt(expectedTotalRevenue)), true);
  assert.equal(context.includes(`Kopi Aren (${fmt(expectedKopiQty)})`), true);
  assert.equal(context.includes(fmt(expectedWeeklyRev[3])), true);
  assert.equal(context.includes('Rekap Mingguan Eksak'), true);
  assert.equal(context.includes('Rekap Bulanan Eksak'), true);
});

test('reconcileChartWithDataset restores partial final Week 5 and overrides incomplete AI chart numbers deterministically', async () => {
  const { parseRowsToDataset, reconcileChartWithDataset } = await import('./data-analyzer');
  const { formatChartValueWithUnit } = await import('./chart-export');

  // Simulate 30-day November dataset (150 rows -> 5 weeks including 29-30 Nov)
  const rows: Record<string, unknown>[] = [];
  let exactTotal = 0;
  for (let i = 0; i < 150; i++) {
    const day = (i % 30) + 1;
    const rev = day >= 29 ? 500000 : 385000;
    exactTotal += rev;
    rows.push({
      tanggal: `2026-11-${String(day).padStart(2, '0')}`,
      menu: i % 2 === 0 ? 'Kopi Susu' : 'Matcha',
      qty: 2,
      total_pendapatan: rev,
    });
  }

  const ds = parseRowsToDataset('penjualan-kedai.csv', rows);
  // Simulate Gemini dropping Week 5 and mistakenly picking donut chart
  const flawedAiChart = {
    title: 'Tren Pendapatan Mingguan',
    chartType: 'donut' as const,
    xLabel: 'Minggu',
    yLabel: 'total_pendapatan',
    data: [
      { label: 'Minggu 1', value: 14000000 },
      { label: 'Minggu 2', value: 13000000 },
      { label: 'Minggu 3', value: 13000000 },
      { label: 'Minggu 4', value: 15000000 },
    ],
  };

  const reconciled = reconcileChartWithDataset(
    flawedAiChart,
    ds,
    'Buatkan grafik penjualan per minggu'
  );

  // Must restore all 5 weeks, convert donut -> bar, attach Rp unit, and match 100% of dataset total!
  assert.equal(reconciled.data.length, 5);
  assert.equal(reconciled.data[4].label, 'Mgg 5 (29-30 Nov)');
  assert.equal(reconciled.chartType, 'bar');
  assert.equal(reconciled.unit, 'Rp');
  const sumReconciled = reconciled.data.reduce((a, p) => a + p.value, 0);
  assert.equal(sumReconciled, exactTotal);
  assert.equal(formatChartValueWithUnit(60700000, 'Rp'), 'Rp 60.7Jt');
});

test('time & category scope filtering handles 1-week, week-2, last-7-days, and single-menu queries on 1-month data', async () => {
  const {
    parseRowsToDataset,
    buildDatasetPromptContext,
    reconcileChartWithDataset,
    buildDatasetChartForPrompt,
  } = await import('./data-analyzer');

  const rows: Record<string, unknown>[] = [];
  let week1Total = 0;
  let week2Total = 0;
  let last7Total = 0;
  let kopiFullMonthTotal = 0;
  let fullMonthTotal = 0;

  for (let day = 1; day <= 30; day++) {
    const kopiRev = day * 100000;
    const matchaRev = day * 50000;
    const dayTotal = kopiRev + matchaRev;
    fullMonthTotal += dayTotal;
    kopiFullMonthTotal += kopiRev;
    if (day <= 7) week1Total += dayTotal;
    if (day >= 8 && day <= 14) week2Total += dayTotal;
    if (day >= 24) last7Total += dayTotal;

    const tanggal = `2026-11-${String(day).padStart(2, '0')}`;
    rows.push({ tanggal, menu: 'Kopi Aren', qty: 2, total_pendapatan: kopiRev });
    rows.push({ tanggal, menu: 'Matcha Latte', qty: 1, total_pendapatan: matchaRev });
  }

  const ds = parseRowsToDataset('penjualan-nov-30.csv', rows);
  const fmt = (n: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);

  // 1. User uploads 1 month data and asks for "1 minggu saja" / "1 minggu pertama"
  const ctxWeek1 = buildDatasetPromptContext(
    ds,
    'Buatkan grafik penjualan untuk 1 minggu pertama saja'
  );
  assert.equal(ctxWeek1.includes('HASIL FILTER KHUSUS SESUAI PERMINTAAN PENGGUNA'), true);
  assert.equal(ctxWeek1.includes(fmt(week1Total)), true);

  const flawedChartWeek1 = {
    title: 'Penjualan 1 Minggu Pertama',
    chartType: 'bar' as const,
    xLabel: 'Minggu',
    yLabel: 'total_pendapatan',
    data: [{ label: 'Minggu 1', value: fullMonthTotal }],
  };
  const reconciledWeek1 = reconcileChartWithDataset(
    flawedChartWeek1,
    ds,
    'Buatkan grafik penjualan untuk 1 minggu pertama saja'
  );
  assert.equal(reconciledWeek1.data.length, 7);
  assert.equal(reconciledWeek1.data[0].label, '01 Nov');
  assert.equal(reconciledWeek1.data[6].label, '07 Nov');
  assert.equal(
    reconciledWeek1.data.reduce((a, p) => a + p.value, 0),
    week1Total
  );

  // 2. Fallback builder for "minta untuk 1 minggu" (without "per minggu") -> 7 daily bars
  const fallbackWeek1 = buildDatasetChartForPrompt(
    ds,
    'Tolong buatkan grafik penjualan untuk 1 minggu saja'
  );
  assert.ok(fallbackWeek1);
  assert.equal(fallbackWeek1.data.length, 7);
  assert.equal(
    fallbackWeek1.data.reduce((a, p) => a + p.value, 0),
    week1Total
  );

  // 3. Explicit "minggu ke-2" -> 08 Nov..14 Nov (7 daily bars)
  const reconciledWeek2 = reconcileChartWithDataset(
    {
      title: 'Penjualan Minggu 2',
      chartType: 'bar' as const,
      data: [{ label: 'Placeholder', value: 1 }],
    },
    ds,
    'Tampilkan grafik penjualan minggu ke-2 saja'
  );
  assert.equal(reconciledWeek2.data.length, 7);
  assert.equal(reconciledWeek2.data[0].label, '08 Nov');
  assert.equal(reconciledWeek2.data[6].label, '14 Nov');
  assert.equal(
    reconciledWeek2.data.reduce((a, p) => a + p.value, 0),
    week2Total
  );

  // 4. "7 hari terakhir" -> 24 Nov..30 Nov
  const reconciledLast7 = reconcileChartWithDataset(
    {
      title: '7 Hari Terakhir',
      chartType: 'area' as const,
      datasetQuery: { lastNDays: 7, granularity: 'day' },
      data: [{ label: 'Placeholder', value: 1 }],
    },
    ds,
    'Grafik penjualan 7 hari terakhir'
  );
  assert.equal(reconciledLast7.data.length, 7);
  assert.equal(reconciledLast7.data[0].label, '24 Nov');
  assert.equal(reconciledLast7.data[6].label, '30 Nov');
  assert.equal(
    reconciledLast7.data.reduce((a, p) => a + p.value, 0),
    last7Total
  );

  // 5. Full-month "per minggu" still preserves all 5 weeks
  const fullWeekly = buildDatasetChartForPrompt(ds, 'Buatkan grafik penjualan per minggu');
  assert.ok(fullWeekly);
  assert.equal(fullWeekly.data.length, 5);
  assert.equal(
    fullWeekly.data.reduce((a, p) => a + p.value, 0),
    fullMonthTotal
  );

  // 6. Category filter + weekly comparison: "grafik penjualan Kopi Aren per minggu"
  const kopiWeekly = buildDatasetChartForPrompt(ds, 'Buatkan grafik penjualan Kopi Aren per minggu');
  assert.ok(kopiWeekly);
  assert.equal(kopiWeekly.data.length, 5);
  assert.equal(
    kopiWeekly.data.reduce((a, p) => a + p.value, 0),
    kopiFullMonthTotal
  );
});

