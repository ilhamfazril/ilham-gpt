import Papa from 'papaparse';
import type {
  ChartDataPoint,
  ChartDatasetQuery,
  ChartKind,
  ChartSpec,
  ColumnStat,
  DatasetAnalysis,
} from './types';

export type TimeGranularity = 'day' | 'week' | 'month';
export type SeriesSortMode = 'none' | 'desc' | 'asc';

export interface BuildChartSeriesOptions {
  maxPoints?: number;
  sort?: SeriesSortMode;
  timeGranularity?: TimeGranularity;
}

export interface ResolvedDatasetScope {
  rows: Record<string, unknown>[];
  dateFiltered: boolean;
  categoryFiltered: boolean;
  label: string;
  preferredGranularity?: TimeGranularity;
}

const INDONESIAN_MONTH_MAP: Record<string, number> = {
  jan: 0,
  januari: 0,
  january: 0,
  feb: 1,
  februari: 1,
  february: 1,
  mar: 2,
  maret: 2,
  march: 2,
  apr: 3,
  april: 3,
  mei: 4,
  may: 4,
  jun: 5,
  juni: 5,
  june: 5,
  jul: 6,
  juli: 6,
  july: 6,
  agu: 7,
  agustus: 7,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  okt: 9,
  oktober: 9,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  des: 11,
  desember: 11,
  dec: 11,
  december: 11,
};

const SHORT_MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;

    // Handle accounting negatives like "(15.000)"
    let negative = false;
    let body = trimmed;
    if (/^\(.*\)$/.test(body)) {
      negative = true;
      body = body.slice(1, -1).trim();
    }

    const cleaned = body
      .replace(/^(Rp|IDR|USD|\$|EUR)\s*/i, '')
      .replace(/,-$/g, '')
      .replace(/\s+/g, '');
    if (!cleaned) return null;

    let parsed: number | null = null;
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
      parsed = Number(cleaned.replace(/,/g, ''));
    } else if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
      parsed = Number(cleaned.replace(/\./g, '').replace(',', '.'));
    } else if (/^-?\d+,\d{1,2}$/.test(cleaned)) {
      parsed = Number(cleaned.replace(',', '.'));
    } else {
      parsed = Number(cleaned);
    }

    if (parsed === null || !Number.isFinite(parsed)) return null;
    return negative ? -Math.abs(parsed) : parsed;
  }
  return null;
}

function makeValidUtcDate(year: number, monthIndex: number, day: number): Date | null {
  if (year < 1900 || year > 2100 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, monthIndex, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== monthIndex ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

export function parseFlexibleDate(val: unknown, allowExcelSerial = false): Date | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return new Date(Date.UTC(val.getUTCFullYear(), val.getUTCMonth(), val.getUTCDate()));
  }

  if (typeof val === 'number' && allowExcelSerial && Number.isFinite(val)) {
    // Excel serial dates roughly 1990..2060 (32874..58440)
    if (val >= 25000 && val <= 65000) {
      const utcMs = Date.UTC(1899, 11, 30) + Math.floor(val) * 86_400_000;
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) {
        return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      }
    }
    return null;
  }

  if (typeof val !== 'string') return null;
  const s = val.trim();
  if (s.length < 6 || s.length > 40) return null;

  // ISO YYYY-MM-DD (or with time)
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (isoMatch) {
    return makeValidUtcDate(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  // Year-Month YYYY-MM
  const ymMatch = /^(\d{4})[-/](\d{1,2})$/.exec(s);
  if (ymMatch) {
    return makeValidUtcDate(Number(ymMatch[1]), Number(ymMatch[2]) - 1, 1);
  }

  // DD/MM/YYYY or DD-MM-YYYY (Indonesian default when ambiguous, or MM/DD if second > 12)
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s.*)?$/.exec(s);
  if (dmyMatch) {
    const a = Number(dmyMatch[1]);
    const b = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (b > 12 && a <= 12) {
      return makeValidUtcDate(year, a - 1, b);
    }
    return makeValidUtcDate(year, b - 1, a);
  }

  // "06 Desember 2026" or "6 Des 2026"
  const idDayFirst = /^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})(?:\s.*)?$/.exec(s);
  if (idDayFirst) {
    const month = INDONESIAN_MONTH_MAP[idDayFirst[2].toLowerCase()];
    if (month !== undefined) {
      return makeValidUtcDate(Number(idDayFirst[3]), month, Number(idDayFirst[1]));
    }
  }

  // "Desember 2026" or "Jan 2026" or "December 6, 2026"
  const monthFirstFull = /^([a-zA-Z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (monthFirstFull) {
    const month = INDONESIAN_MONTH_MAP[monthFirstFull[1].toLowerCase()];
    if (month !== undefined) {
      return makeValidUtcDate(Number(monthFirstFull[3]), month, Number(monthFirstFull[2]));
    }
  }
  const monthYear = /^([a-zA-Z]+)\s+(\d{4})$/.exec(s);
  if (monthYear) {
    const month = INDONESIAN_MONTH_MAP[monthYear[1].toLowerCase()];
    if (month !== undefined) {
      return makeValidUtcDate(Number(monthYear[2]), month, 1);
    }
  }

  return null;
}

function isLikelyDate(val: unknown, allowExcelSerial = false): boolean {
  return parseFlexibleDate(val, allowExcelSerial) !== null;
}

function formatUtcDayLabel(d: Date): string {
  return `${String(d.getUTCDate()).padStart(2, '0')} ${SHORT_MONTH_LABELS[d.getUTCMonth()]}`;
}

function formatUtcMonthLabel(d: Date): string {
  return `${SHORT_MONTH_LABELS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function formatIdNumber(n: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);
}

function computeMedian(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function normalizeColToken(name: string): string {
  return name.replace(/[_-]+/g, ' ').toLowerCase().trim();
}

function looksLikeDateColumnName(name: string): boolean {
  const n = normalizeColToken(name);
  return /\b(tanggal|tgl|date|waktu|jam|periode|bulan|minggu|hari|created at|updated at|timestamp)\b/i.test(
    n
  );
}

function scorePrimaryMetricColumnName(name: string): number {
  const n = normalizeColToken(name);
  if (/^(id|no|nomor|index|kode|sku|tahun|year)$/.test(n)) return -10;
  if (
    /\b(pendapatan|omzet|omset|revenue|total harga|total bayar|total penjualan|grand total|subtotal|pemasukan|penjualan|sales|nilai transaksi|nominal|amount)\b/.test(
      n
    )
  ) {
    return 100;
  }
  if (/\btotal\b/.test(n)) return 85;
  if (/\b(profit|laba|margin|keuntungan|gaji|biaya|pengeluaran|expense)\b/.test(n)) return 80;
  if (/\b(harga|price|tarif)\b/.test(n)) return 60;
  if (/\b(qty|kuantitas|jumlah|terjual|unit|pcs|porsi|order|transaksi)\b/.test(n)) return 40;
  return 20;
}

function scoreQuantityColumnName(name: string): number {
  const n = normalizeColToken(name);
  if (/\b(qty|kuantitas|jumlah beli|jumlah terjual|terjual|unit|pcs|porsi|item terjual)\b/.test(n)) {
    return 100;
  }
  if (/\bjumlah\b/.test(n) && !/\b(total|harga|uang|bayar|nominal)\b/.test(n)) {
    return 80;
  }
  return 0;
}

function scoreDimensionColumnName(name: string): number {
  const n = normalizeColToken(name);
  if (/\b(menu|produk|item|barang|makanan|minuman|paket|layanan|jasa|nama produk|nama menu)\b/.test(n)) {
    return 100;
  }
  if (/\b(kategori|category|jenis|tipe|kelompok|segmen)\b/.test(n)) {
    return 85;
  }
  if (/\b(cabang|outlet|toko|kota|wilayah|daerah|region|area|provinsi)\b/.test(n)) {
    return 75;
  }
  if (/\b(metode|pembayaran|payment|channel|platform|kasir|sales|pelanggan|customer)\b/.test(n)) {
    return 65;
  }
  return 30;
}

export function pickPrimaryMetricColumn(columns: ColumnStat[]): ColumnStat | undefined {
  const numericCols = columns.filter((c) => c.type === 'numeric');
  if (numericCols.length === 0) return undefined;
  return [...numericCols].sort((a, b) => {
    const scoreDiff =
      scorePrimaryMetricColumnName(b.name) - scorePrimaryMetricColumnName(a.name);
    if (scoreDiff !== 0) return scoreDiff;
    return (b.sum ?? 0) - (a.sum ?? 0);
  })[0];
}

export function pickQuantityColumn(
  columns: ColumnStat[],
  primaryMetricName?: string
): ColumnStat | undefined {
  const candidates = columns.filter(
    (c) => c.type === 'numeric' && c.name !== primaryMetricName && scoreQuantityColumnName(c.name) > 0
  );
  if (candidates.length === 0) return undefined;
  return [...candidates].sort(
    (a, b) => scoreQuantityColumnName(b.name) - scoreQuantityColumnName(a.name)
  )[0];
}

export function pickDateColumn(columns: ColumnStat[]): ColumnStat | undefined {
  const dateCols = columns.filter((c) => c.type === 'date');
  if (dateCols.length === 0) return undefined;
  return [...dateCols].sort((a, b) => {
    const aHint = looksLikeDateColumnName(a.name) ? 1 : 0;
    const bHint = looksLikeDateColumnName(b.name) ? 1 : 0;
    return bHint - aHint;
  })[0];
}

export function pickDimensionColumns(columns: ColumnStat[]): ColumnStat[] {
  return columns
    .filter(
      (c) =>
        c.type === 'categorical' &&
        c.uniqueCount >= 2 &&
        c.uniqueCount <= 120 &&
        !/^(id|no|nomor|kode|invoice|nota|struk|trx)/i.test(c.name)
    )
    .sort((a, b) => scoreDimensionColumnName(b.name) - scoreDimensionColumnName(a.name));
}

function buildTimeSeriesFromDates(
  rows: Record<string, unknown>[],
  dateCol: string,
  valueCol: string,
  aggregation: 'sum' | 'avg' | 'count',
  granularity: TimeGranularity,
  maxPoints: number
): ChartDataPoint[] {
  const allowSerial = looksLikeDateColumnName(dateCol);
  const datedRows: Array<{ date: Date; row: Record<string, unknown> }> = [];
  for (const row of rows) {
    const parsed = parseFlexibleDate(row[dateCol], allowSerial);
    if (parsed) {
      datedRows.push({ date: parsed, row });
    }
  }
  if (datedRows.length === 0) return [];

  datedRows.sort((a, b) => a.date.getTime() - b.date.getTime());
  const minDateMs = datedRows[0].date.getTime();
  const maxDateMs = datedRows[datedRows.length - 1].date.getTime();

  const buckets = new Map<
    string,
    { label: string; sortKey: number; sum: number; count: number }
  >();

  for (const { date, row } of datedRows) {
    const num = toFiniteNumber(row[valueCol]);
    if (aggregation !== 'count' && num === null) continue;

    let key = '';
    let label = '';
    let sortKey = date.getTime();

    if (granularity === 'month') {
      const y = date.getUTCFullYear();
      const m = date.getUTCMonth();
      key = `${y}-${String(m + 1).padStart(2, '0')}`;
      label = formatUtcMonthLabel(date);
      sortKey = Date.UTC(y, m, 1);
    } else if (granularity === 'week') {
      const dayOffset = Math.floor((date.getTime() - minDateMs) / 86_400_000);
      const weekIdx = Math.floor(dayOffset / 7);
      const weekStart = new Date(minDateMs + weekIdx * 7 * 86_400_000);
      const weekEnd = new Date(Math.min(maxDateMs, minDateMs + (weekIdx * 7 + 6) * 86_400_000));
      key = `w_${weekIdx}`;
      const startMonth = SHORT_MONTH_LABELS[weekStart.getUTCMonth()];
      const endMonth = SHORT_MONTH_LABELS[weekEnd.getUTCMonth()];
      const rangeText =
        startMonth === endMonth
          ? `${weekStart.getUTCDate()}-${weekEnd.getUTCDate()} ${endMonth}`
          : `${weekStart.getUTCDate()} ${startMonth}-${weekEnd.getUTCDate()} ${endMonth}`;
      label = `Mgg ${weekIdx + 1} (${rangeText})`;
      sortKey = weekIdx;
    } else {
      const y = date.getUTCFullYear();
      const m = date.getUTCMonth();
      const d = date.getUTCDate();
      key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      label = formatUtcDayLabel(date);
      sortKey = date.getTime();
    }

    const entry = buckets.get(key) ?? { label, sortKey, sum: 0, count: 0 };
    if (aggregation === 'count') {
      entry.sum += 1;
      entry.count += 1;
    } else if (num !== null) {
      entry.sum += num;
      entry.count += 1;
    }
    buckets.set(key, entry);
  }

  const ordered = Array.from(buckets.values()).sort((a, b) => a.sortKey - b.sortKey);
  const sliced = ordered.length > maxPoints ? ordered.slice(-maxPoints) : ordered;

  return sliced.map((b) => ({
    label: b.label,
    value:
      aggregation === 'avg'
        ? Number((b.sum / Math.max(1, b.count)).toFixed(2))
        : Number(b.sum.toFixed(2)),
  }));
}

export function isMonetaryColumnName(name: string): boolean {
  const n = normalizeColToken(name);
  if (/\b(qty|kuantitas|unit|pcs|porsi|jumlah terjual|jumlah beli)\b/.test(n)) {
    return false;
  }
  return /\b(pendapatan|omzet|omset|revenue|total harga|total bayar|total penjualan|grand total|subtotal|pemasukan|penjualan|sales|nilai transaksi|nominal|amount|harga|price|profit|laba|biaya|pengeluaran|gaji)\b/.test(
    n
  );
}

export function buildChartSeries(
  rows: Record<string, unknown>[],
  labelCol: string,
  valueCol: string,
  aggregation: 'sum' | 'avg' | 'count' = 'sum',
  maxPointsOrOptions: number | BuildChartSeriesOptions = 14
): ChartDataPoint[] {
  const opts: BuildChartSeriesOptions =
    typeof maxPointsOrOptions === 'number'
      ? { maxPoints: maxPointsOrOptions, sort: 'none' }
      : maxPointsOrOptions;
  const maxPoints = opts.maxPoints ?? 14;
  const sortMode: SeriesSortMode = opts.sort ?? 'none';

  if (opts.timeGranularity) {
    const timeSeries = buildTimeSeriesFromDates(
      rows,
      labelCol,
      valueCol,
      aggregation,
      opts.timeGranularity,
      maxPoints
    );
    if (timeSeries.length > 0) {
      return timeSeries;
    }
  }

  const buckets = new Map<string, { sum: number; count: number }>();

  for (const row of rows) {
    const rawLabel = row[labelCol];
    const label =
      rawLabel === null || rawLabel === undefined || String(rawLabel).trim() === ''
        ? 'Tidak diketahui'
        : String(rawLabel).trim();

    const num = toFiniteNumber(row[valueCol]);
    const entry = buckets.get(label) ?? { sum: 0, count: 0 };

    if (aggregation === 'count') {
      entry.sum += 1;
      entry.count += 1;
    } else if (num !== null) {
      entry.sum += num;
      entry.count += 1;
    }

    buckets.set(label, entry);
  }

  const points: ChartDataPoint[] = [];
  for (const [label, { sum, count }] of buckets.entries()) {
    if (count === 0) continue;
    const value =
      aggregation === 'avg' ? Number((sum / count).toFixed(2)) : Number(sum.toFixed(2));
    points.push({ label, value });
  }

  if (sortMode === 'desc') {
    points.sort((a, b) => b.value - a.value);
  } else if (sortMode === 'asc') {
    points.sort((a, b) => a.value - b.value);
  }

  return points.slice(0, maxPoints);
}

export function parseRowsToDataset(
  name: string,
  rawRows: Record<string, unknown>[],
  sourceUrl?: string
): DatasetAnalysis {
  const cleanRows = rawRows
    .filter((r) => r && typeof r === 'object' && !Array.isArray(r))
    .slice(0, 5000);

  if (cleanRows.length === 0) {
    return {
      id: `ds_${Date.now()}`,
      name,
      rowCount: 0,
      columns: [],
      sampleRows: [],
      allRows: [],
      sourceUrl,
    };
  }

  const colNameSet = new Set<string>();
  for (const row of cleanRows.slice(0, 120)) {
    for (const key of Object.keys(row)) {
      if (key.trim()) colNameSet.add(key);
    }
  }
  const colNames = Array.from(colNameSet);

  const columns: ColumnStat[] = colNames.map((col) => {
    let nonNullCount = 0;
    let nullCount = 0;
    const numericValues: number[] = [];
    let dateMatches = 0;
    const freqMap = new Map<string, number>();
    const allowSerialDate = looksLikeDateColumnName(col);

    for (const row of cleanRows) {
      const val = row[col];
      const isEmpty =
        val === null || val === undefined || (typeof val === 'string' && val.trim() === '');
      if (isEmpty) {
        nullCount += 1;
        continue;
      }
      nonNullCount += 1;
      const str = String(val).trim();
      freqMap.set(str, (freqMap.get(str) ?? 0) + 1);

      if (allowSerialDate && isLikelyDate(val, true)) {
        dateMatches += 1;
        continue;
      }

      const num = toFiniteNumber(val);
      if (num !== null) {
        numericValues.push(num);
      } else if (isLikelyDate(val, false)) {
        dateMatches += 1;
      }
    }

    let type: ColumnStat['type'] = 'categorical';
    if (nonNullCount > 0 && dateMatches / nonNullCount >= 0.7) {
      type = 'date';
    } else if (nonNullCount > 0 && numericValues.length / nonNullCount >= 0.8) {
      type = 'numeric';
    }

    const stat: ColumnStat = {
      name: col,
      type,
      nonNullCount,
      nullCount,
      uniqueCount: freqMap.size,
    };

    if (type === 'numeric' && numericValues.length > 0) {
      const sorted = [...numericValues].sort((a, b) => a - b);
      const sum = sorted.reduce((acc, v) => acc + v, 0);
      stat.min = sorted[0];
      stat.max = sorted[sorted.length - 1];
      stat.sum = Number(sum.toFixed(2));
      stat.mean = Number((sum / sorted.length).toFixed(2));
      stat.median = Number(computeMedian(sorted).toFixed(2));
    } else {
      stat.topValues = Array.from(freqMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([value, count]) => ({ value, count }));
    }

    return stat;
  });

  const valueCol = pickPrimaryMetricColumn(columns);
  const dateCol = pickDateColumn(columns);
  const dimCols = pickDimensionColumns(columns);
  const bestDimCol = dimCols[0] ?? columns.find((c) => c.name !== valueCol?.name);

  let recommendedChart: ChartSpec | undefined;

  if (valueCol && dateCol) {
    const allowSerial = looksLikeDateColumnName(dateCol.name);
    const parsedDates = cleanRows
      .map((r) => parseFlexibleDate(r[dateCol.name], allowSerial))
      .filter((d): d is Date => d !== null);
    const spanDays =
      parsedDates.length >= 2
        ? (Math.max(...parsedDates.map((d) => d.getTime())) -
            Math.min(...parsedDates.map((d) => d.getTime()))) /
          86_400_000
        : 0;
    const granularity: TimeGranularity =
      spanDays > 120 ? 'month' : spanDays > 16 ? 'week' : 'day';
    const data = buildChartSeries(cleanRows, dateCol.name, valueCol.name, 'sum', {
      maxPoints: 14,
      timeGranularity: granularity,
    });
    if (data.length > 0) {
      const periodLabel =
        granularity === 'month' ? 'Bulanan' : granularity === 'week' ? 'Mingguan' : 'Harian';
      recommendedChart = {
        title: `Tren ${periodLabel} ${valueCol.name}`,
        subtitle: `Agregasi ${periodLabel.toLowerCase()} dari ${cleanRows.length.toLocaleString('id-ID')} baris data`,
        chartType: data.length >= 7 ? 'area' : 'bar',
        xLabel: `${dateCol.name} (${periodLabel})`,
        yLabel: valueCol.name,
        unit: isMonetaryColumnName(valueCol.name) ? 'Rp' : undefined,
        data,
      };
    }
  } else if (valueCol && bestDimCol) {
    const data = buildChartSeries(cleanRows, bestDimCol.name, valueCol.name, 'sum', {
      maxPoints: 12,
      sort: 'desc',
    });
    if (data.length > 0) {
      recommendedChart = {
        title: `Top ${valueCol.name} berdasarkan ${bestDimCol.name}`,
        subtitle: `Peringkat tertinggi dari ${cleanRows.length.toLocaleString('id-ID')} baris data`,
        chartType: 'bar',
        xLabel: bestDimCol.name,
        yLabel: valueCol.name,
        unit: isMonetaryColumnName(valueCol.name) ? 'Rp' : undefined,
        data,
      };
    }
  } else if (bestDimCol) {
    const data = buildChartSeries(cleanRows, bestDimCol.name, bestDimCol.name, 'count', {
      maxPoints: 10,
      sort: 'desc',
    });
    if (data.length > 0) {
      recommendedChart = {
        title: `Distribusi ${bestDimCol.name}`,
        subtitle: `Frekuensi kemunculan dari ${cleanRows.length.toLocaleString('id-ID')} baris data`,
        chartType: bestDimCol.uniqueCount <= 6 ? 'donut' : 'bar',
        xLabel: bestDimCol.name,
        yLabel: 'Jumlah',
        data,
      };
    }
  }

  return {
    id: `ds_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    rowCount: cleanRows.length,
    columns,
    sampleRows: cleanRows.slice(0, 25),
    allRows: cleanRows,
    recommendedChart,
    sourceUrl,
  };
}

export function parseCsvText(name: string, csvText: string, sourceUrl?: string): DatasetAnalysis {
  const parsed = Papa.parse<Record<string, unknown>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: true,
  });
  return parseRowsToDataset(name, parsed.data ?? [], sourceUrl);
}

export function parseJsonText(name: string, jsonText: string, sourceUrl?: string): DatasetAnalysis {
  const raw = JSON.parse(jsonText);
  let rows: Record<string, unknown>[] = [];

  if (Array.isArray(raw)) {
    rows = raw;
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidateKeys = ['data', 'results', 'items', 'records', 'rows', 'entries', 'products', 'users'];
    for (const key of candidateKeys) {
      if (Array.isArray(obj[key])) {
        rows = obj[key] as Record<string, unknown>[];
        break;
      }
    }
    if (rows.length === 0) {
      for (const val of Object.values(obj)) {
        if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object') {
          rows = val as Record<string, unknown>[];
          break;
        }
      }
    }
    if (rows.length === 0) {
      rows = [obj];
    }
  }

  const flattened = rows.map((row) => {
    if (!row || typeof row !== 'object') return {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        for (const [subK, subV] of Object.entries(v as Record<string, unknown>)) {
          if (subV === null || typeof subV !== 'object') {
            out[`${k}.${subK}`] = subV;
          }
        }
      } else if (Array.isArray(v)) {
        out[k] = v.length <= 3 ? v.map(String).join(', ') : `${v.length} item`;
      } else {
        out[k] = v;
      }
    }
    return out;
  });

  return parseRowsToDataset(name, flattened, sourceUrl);
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatDatasetAsCsv(columns: string[], rows: Record<string, unknown>[]): string {
  const header = columns.map(escapeCsvCell).join(',');
  const body = rows.map((row) => columns.map((col) => escapeCsvCell(row[col])).join(','));
  return [header, ...body].join('\n');
}

interface GroupedDimensionRow {
  label: string;
  count: number;
  primarySum: number;
  qtySum: number;
}

function aggregateDimensionExact(
  rows: Record<string, unknown>[],
  dimCol: string,
  primaryCol?: string,
  qtyCol?: string
): GroupedDimensionRow[] {
  const map = new Map<string, GroupedDimensionRow>();
  for (const row of rows) {
    const raw = row[dimCol];
    const label =
      raw === null || raw === undefined || String(raw).trim() === ''
        ? 'Tidak diketahui'
        : String(raw).trim();
    const entry = map.get(label) ?? { label, count: 0, primarySum: 0, qtySum: 0 };
    entry.count += 1;
    if (primaryCol) {
      const n = toFiniteNumber(row[primaryCol]);
      if (n !== null) entry.primarySum += n;
    }
    if (qtyCol) {
      const q = toFiniteNumber(row[qtyCol]);
      if (q !== null) entry.qtySum += q;
    }
    map.set(label, entry);
  }
  return Array.from(map.values()).sort((a, b) => {
    if (primaryCol && b.primarySum !== a.primarySum) return b.primarySum - a.primarySum;
    if (qtyCol && b.qtySum !== a.qtySum) return b.qtySum - a.qtySum;
    return b.count - a.count;
  });
}

function buildTimeBreakdownLines(
  rows: Record<string, unknown>[],
  dateCol: string,
  primaryCol?: string,
  qtyCol?: string
): string[] {
  const allowSerial = looksLikeDateColumnName(dateCol);
  const dated: Array<{ date: Date; row: Record<string, unknown> }> = [];
  for (const row of rows) {
    const d = parseFlexibleDate(row[dateCol], allowSerial);
    if (d) dated.push({ date: d, row });
  }
  if (dated.length === 0) return [];
  dated.sort((a, b) => a.date.getTime() - b.date.getTime());

  const firstDate = dated[0].date;
  const lastDate = dated[dated.length - 1].date;
  const minMs = firstDate.getTime();
  const metricName = primaryCol ?? qtyCol;

  const lines: string[] = [
    `Rentang Tanggal (${dateCol}): ${firstDate.toISOString().slice(0, 10)} s.d. ${lastDate.toISOString().slice(0, 10)} (${dated.length} baris bertanggal)`,
  ];

  // Monthly breakdown
  const monthBuckets = new Map<
    string,
    { label: string; sortKey: number; count: number; primarySum: number; qtySum: number }
  >();
  // Weekly breakdown (7-day sequential weeks from first date)
  const weekBuckets = new Map<
    number,
    { label: string; count: number; primarySum: number; qtySum: number }
  >();
  // Daily breakdown
  const dayBuckets = new Map<
    string,
    { label: string; sortKey: number; count: number; primarySum: number; qtySum: number }
  >();

  const maxMs = lastDate.getTime();
  for (const { date, row } of dated) {
    const pVal = primaryCol ? toFiniteNumber(row[primaryCol]) ?? 0 : 0;
    const qVal = qtyCol ? toFiniteNumber(row[qtyCol]) ?? 0 : 0;

    const y = date.getUTCFullYear();
    const m = date.getUTCMonth();
    const mKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    const mEntry = monthBuckets.get(mKey) ?? {
      label: formatUtcMonthLabel(date),
      sortKey: Date.UTC(y, m, 1),
      count: 0,
      primarySum: 0,
      qtySum: 0,
    };
    mEntry.count += 1;
    mEntry.primarySum += pVal;
    mEntry.qtySum += qVal;
    monthBuckets.set(mKey, mEntry);

    const weekIdx = Math.floor((date.getTime() - minMs) / (7 * 86_400_000));
    const wStart = new Date(minMs + weekIdx * 7 * 86_400_000);
    const wEnd = new Date(Math.min(maxMs, minMs + (weekIdx * 7 + 6) * 86_400_000));
    const wLabel = `Minggu ${weekIdx + 1} (${formatUtcDayLabel(wStart)} - ${formatUtcDayLabel(wEnd)})`;
    const wEntry = weekBuckets.get(weekIdx) ?? {
      label: wLabel,
      count: 0,
      primarySum: 0,
      qtySum: 0,
    };
    wEntry.count += 1;
    wEntry.primarySum += pVal;
    wEntry.qtySum += qVal;
    weekBuckets.set(weekIdx, wEntry);

    const dKey = date.toISOString().slice(0, 10);
    const dEntry = dayBuckets.get(dKey) ?? {
      label: dKey,
      sortKey: date.getTime(),
      count: 0,
      primarySum: 0,
      qtySum: 0,
    };
    dEntry.count += 1;
    dEntry.primarySum += pVal;
    dEntry.qtySum += qVal;
    dayBuckets.set(dKey, dEntry);
  }

  const formatMetricTail = (item: { count: number; primarySum: number; qtySum: number }) => {
    const parts: string[] = [];
    if (primaryCol) parts.push(`${primaryCol}=${formatIdNumber(item.primarySum)}`);
    if (qtyCol) parts.push(`${qtyCol}=${formatIdNumber(item.qtySum)}`);
    parts.push(`${item.count} transaksi`);
    return parts.join(', ');
  };

  const months = Array.from(monthBuckets.values()).sort((a, b) => a.sortKey - b.sortKey);
  if (months.length > 0) {
    lines.push(
      `Rekap Bulanan Eksak (${metricName || 'Transaksi'}):\n` +
        months.map((m) => `  - ${m.label}: ${formatMetricTail(m)}`).join('\n')
    );
  }

  const weeks = Array.from(weekBuckets.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(0, 16)
    .map(([, w]) => w);
  if (weeks.length > 0) {
    lines.push(
      `Rekap Mingguan Eksak (${weeks.length} minggu penuh termasuk sisa akhir bulan — ${metricName || 'Transaksi'}):\n` +
        weeks.map((w) => `  - ${w.label}: ${formatMetricTail(w)}`).join('\n')
    );
  }

  const days = Array.from(dayBuckets.values()).sort((a, b) => a.sortKey - b.sortKey);
  if (days.length > 0 && days.length <= 35) {
    lines.push(
      `Rekap Harian Eksak (${days.length} hari):\n` +
        days.map((d) => `  - ${d.label}: ${formatMetricTail(d)}`).join('\n')
    );
  } else if (days.length > 35) {
    const topDays = [...days]
      .sort((a, b) => (primaryCol ? b.primarySum - a.primarySum : b.count - a.count))
      .slice(0, 7);
    lines.push(
      `7 Hari Tertinggi:\n` + topDays.map((d) => `  - ${d.label}: ${formatMetricTail(d)}`).join('\n')
    );
  }

  return lines;
}

const ORDINAL_WEEK_MAP: Record<string, number> = {
  '1': 1,
  pertama: 1,
  satu: 1,
  '2': 2,
  kedua: 2,
  dua: 2,
  '3': 3,
  ketiga: 3,
  tiga: 3,
  '4': 4,
  keempat: 4,
  empat: 4,
  '5': 5,
  kelima: 5,
  lima: 5,
};

function isMultiPeriodComparisonPrompt(text: string): boolean {
  const lower = text.toLowerCase();
  if (
    /\b(per\s*(?:1\s*)?minggu|mingguan|tiap\s*minggu|setiap\s*minggu|antar\s*minggu|semua\s*minggu|seluruh\s*minggu|weekly|per\s*bulan|bulanan|tiap\s*bulan|setiap\s*bulan|monthly|sebulan\s*penuh|1\s*bulan\s*penuh|satu\s*bulan\s*penuh)\b/i.test(
      lower
    )
  ) {
    return true;
  }
  if (
    /\b(?:minggu|pekan)\s*(?:ke[-\s]*)?\d+\s*(?:sampai|s\.?d\.?|sd|-|–|dan|hingga)\s*(?:(?:minggu|pekan)\s*(?:ke[-\s]*)?)?\d+/i.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}

export function resolveDatasetScope(
  dataset: DatasetAnalysis,
  userPrompt = '',
  explicitQuery?: ChartDatasetQuery
): ResolvedDatasetScope {
  const baseRows = dataset.allRows.length > 0 ? dataset.allRows : dataset.sampleRows;
  if (baseRows.length === 0) {
    return {
      rows: baseRows,
      dateFiltered: false,
      categoryFiltered: false,
      label: 'Semua data',
    };
  }

  const dateCol = pickDateColumn(dataset.columns);
  const dimCols = pickDimensionColumns(dataset.columns);
  const lower = userPrompt.toLowerCase();

  let workingRows = baseRows;
  let dateFiltered = false;
  let categoryFiltered = false;
  const scopeLabels: string[] = [];
  let preferredGranularity: TimeGranularity | undefined = explicitQuery?.granularity;

  // 1. Time / Date Scope Filtering
  if (dateCol) {
    const allowSerial = looksLikeDateColumnName(dateCol.name);
    const datedEntries: Array<{ ms: number; date: Date; row: Record<string, unknown> }> = [];
    for (const row of baseRows) {
      const d = parseFlexibleDate(row[dateCol.name], allowSerial);
      if (d) {
        datedEntries.push({ ms: d.getTime(), date: d, row });
      }
    }

    if (datedEntries.length > 0) {
      let minMs = datedEntries[0].ms;
      let maxMs = datedEntries[0].ms;
      for (const entry of datedEntries) {
        if (entry.ms < minMs) minMs = entry.ms;
        if (entry.ms > maxMs) maxMs = entry.ms;
      }

      const DAY_MS = 86_400_000;
      const totalSpanDays = Math.round((maxMs - minMs) / DAY_MS) + 1;
      let startMs: number | null = null;
      let endMs: number | null = null;
      let dateScopeLabel = '';

      // 1A. Explicit query from AI ilham-canvas datasetQuery
      if (explicitQuery) {
        const qFrom = explicitQuery.dateFrom
          ? parseFlexibleDate(explicitQuery.dateFrom, true)
          : null;
        const qTo = explicitQuery.dateTo ? parseFlexibleDate(explicitQuery.dateTo, true) : null;
        if (qFrom || qTo) {
          startMs = qFrom ? qFrom.getTime() : minMs;
          endMs = qTo ? qTo.getTime() : maxMs;
          dateScopeLabel = `${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))}`;
        } else if (
          typeof explicitQuery.weekNumber === 'number' &&
          explicitQuery.weekNumber >= 1 &&
          explicitQuery.weekNumber <= 12
        ) {
          const wIdx = Math.floor(explicitQuery.weekNumber) - 1;
          startMs = minMs + wIdx * 7 * DAY_MS;
          endMs = Math.min(maxMs, minMs + (wIdx * 7 + 6) * DAY_MS);
          dateScopeLabel = `Minggu ${wIdx + 1} (${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))})`;
          if (!preferredGranularity || preferredGranularity === 'week') {
            preferredGranularity = 'day';
          }
        } else if (
          typeof explicitQuery.firstNDays === 'number' &&
          explicitQuery.firstNDays >= 1
        ) {
          const days = Math.floor(explicitQuery.firstNDays);
          startMs = minMs;
          endMs = Math.min(maxMs, minMs + (days - 1) * DAY_MS);
          dateScopeLabel = `${days} hari pertama (${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))})`;
          if (days <= 14 && (!preferredGranularity || preferredGranularity === 'week')) {
            preferredGranularity = 'day';
          }
        } else if (
          typeof explicitQuery.lastNDays === 'number' &&
          explicitQuery.lastNDays >= 1
        ) {
          const days = Math.floor(explicitQuery.lastNDays);
          endMs = maxMs;
          startMs = Math.max(minMs, maxMs - (days - 1) * DAY_MS);
          dateScopeLabel = `${days} hari terakhir (${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))})`;
          if (days <= 14 && (!preferredGranularity || preferredGranularity === 'week')) {
            preferredGranularity = 'day';
          }
        }
      }

      // 1B. Deterministic prompt time-range extraction (handles cases where AI forgets datasetQuery)
      if (startMs === null && endMs === null && lower.trim()) {
        const multiCompare = isMultiPeriodComparisonPrompt(lower);
        const minDateObj = new Date(minMs);
        const defaultYear = minDateObj.getUTCFullYear();
        const defaultMonth = minDateObj.getUTCMonth();

        // Explicit ISO date range: 2026-11-01 s/d 2026-11-07
        const isoRangeMatch =
          /(\d{4}-\d{1,2}-\d{1,2})\s*(?:s\.?\/?d\.?|sampai(?:\s+dengan)?|hingga|-|–)\s*(\d{4}-\d{1,2}-\d{1,2})/i.exec(
            lower
          );
        // Indonesian day range with optional month name: "tanggal 1-7 Nov" / "1 sampai 7 november" / "tgl 8-14"
        const dayMonthRangeMatch =
          /(?:(?:tanggal|tgl\.?)\s*)?(\d{1,2})\s*(?:s\.?\/?d\.?|sampai(?:\s+dengan)?|hingga|-|–)\s*(\d{1,2})\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|may|juni|jun|juli|jul|agustus|agu|aug|september|sept?|oktober|okt|oct|november|nov|desember|des|dec)(?:\s+(\d{4}))?/i.exec(
            lower
          );
        const bareDayRangeMatch =
          /(?:tanggal|tgl\.?)\s+(\d{1,2})\s*(?:s\.?\/?d\.?|sampai(?:\s+dengan)?|hingga|-|–)\s*(\d{1,2})\b/i.exec(
            lower
          );

        if (isoRangeMatch) {
          const d1 = parseFlexibleDate(isoRangeMatch[1]);
          const d2 = parseFlexibleDate(isoRangeMatch[2]);
          if (d1 && d2 && d2.getTime() >= d1.getTime()) {
            startMs = d1.getTime();
            endMs = d2.getTime();
            dateScopeLabel = `${formatUtcDayLabel(d1)} - ${formatUtcDayLabel(d2)}`;
          }
        } else if (dayMonthRangeMatch) {
          const day1 = Number(dayMonthRangeMatch[1]);
          const day2 = Number(dayMonthRangeMatch[2]);
          const mIdx = INDONESIAN_MONTH_MAP[dayMonthRangeMatch[3].toLowerCase()];
          const yr = dayMonthRangeMatch[4] ? Number(dayMonthRangeMatch[4]) : defaultYear;
          if (mIdx !== undefined && day1 >= 1 && day2 >= day1) {
            const d1 = makeValidUtcDate(yr, mIdx, day1);
            const d2 = makeValidUtcDate(yr, mIdx, day2);
            if (d1 && d2) {
              startMs = d1.getTime();
              endMs = d2.getTime();
              dateScopeLabel = `${formatUtcDayLabel(d1)} - ${formatUtcDayLabel(d2)}`;
            }
          }
        } else if (bareDayRangeMatch) {
          const day1 = Number(bareDayRangeMatch[1]);
          const day2 = Number(bareDayRangeMatch[2]);
          if (day1 >= 1 && day2 >= day1) {
            const d1 = makeValidUtcDate(defaultYear, defaultMonth, day1);
            const d2 = makeValidUtcDate(defaultYear, defaultMonth, day2);
            if (d1 && d2) {
              startMs = d1.getTime();
              endMs = d2.getTime();
              dateScopeLabel = `${formatUtcDayLabel(d1)} - ${formatUtcDayLabel(d2)}`;
            }
          }
        }

        // Last N days or "1 minggu terakhir" / "seminggu terakhir"
        if (startMs === null && endMs === null) {
          const lastDaysMatch = /\b(\d+)\s*hari\s*(?:terakhir|belakangan)\b/i.exec(lower);
          const firstDaysMatch = /\b(\d+)\s*hari\s*(?:pertama|awal)\b/i.exec(lower);
          const lastWeekMatch =
            /\b(?:(?:1|satu|se)\s*)?(?:minggu|pekan)\s*terakhir\b/i.test(lower);

          if (lastDaysMatch) {
            const n = Number(lastDaysMatch[1]);
            if (n >= 1 && n < totalSpanDays) {
              endMs = maxMs;
              startMs = Math.max(minMs, maxMs - (n - 1) * DAY_MS);
              dateScopeLabel = `${n} hari terakhir (${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))})`;
            }
          } else if (firstDaysMatch) {
            const n = Number(firstDaysMatch[1]);
            if (n >= 1 && n < totalSpanDays) {
              startMs = minMs;
              endMs = Math.min(maxMs, minMs + (n - 1) * DAY_MS);
              dateScopeLabel = `${n} hari pertama (${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))})`;
            }
          } else if (lastWeekMatch && totalSpanDays > 8) {
            endMs = maxMs;
            startMs = Math.max(minMs, maxMs - 6 * DAY_MS);
            dateScopeLabel = `7 hari terakhir (${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))})`;
          }
        }

        // Explicit numbered week ("minggu 1", "minggu ke-2", "pekan kedua", etc.) or "1 minggu saja"
        if (startMs === null && endMs === null && !multiCompare && totalSpanDays > 8) {
          const sanitizedPrompt = lower.replace(/\bhari\s+minggu\b/gi, '');
          const explicitWeekMatch =
            /\b(?:minggu|pekan)\s*(?:ke[-\s]*)?(1|2|3|4|5|pertama|kedua|ketiga|keempat|kelima)\b/i.exec(
              sanitizedPrompt
            );
          const asksSingleWeekOnly =
            /\b(?:(?:1|satu|se)\s*(?:minggu|pekan)\s*(?:pertama|awal|saja|doang)?|(?:hanya|cuma|minta|untuk|selama|buat|grafik|tampilkan|analisis)\s*(?:1|satu|se)\s*(?:minggu|pekan))\b/i.test(
              sanitizedPrompt
            );

          if (explicitWeekMatch) {
            const wNum = ORDINAL_WEEK_MAP[explicitWeekMatch[1].toLowerCase()];
            if (wNum && wNum >= 1) {
              const wIdx = wNum - 1;
              const candidateStart = minMs + wIdx * 7 * DAY_MS;
              if (candidateStart <= maxMs) {
                startMs = candidateStart;
                endMs = Math.min(maxMs, minMs + (wIdx * 7 + 6) * DAY_MS);
                dateScopeLabel = `Minggu ${wNum} (${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))})`;
              }
            }
          } else if (asksSingleWeekOnly) {
            startMs = minMs;
            endMs = Math.min(maxMs, minMs + 6 * DAY_MS);
            dateScopeLabel = `Minggu 1 (${formatUtcDayLabel(new Date(startMs))} - ${formatUtcDayLabel(new Date(endMs))})`;
          }
        }

        // Single-month filter when dataset spans multiple distinct months (>40 days)
        if (startMs === null && endMs === null && totalSpanDays > 40) {
          const singleMonthMatch =
            /\b(?:bulan|khusus|hanya|untuk)\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|may|juni|jun|juli|jul|agustus|agu|aug|september|sept?|oktober|okt|oct|november|nov|desember|des|dec)(?:\s+(\d{4}))?\b/i.exec(
              lower
            );
          if (singleMonthMatch) {
            const mIdx = INDONESIAN_MONTH_MAP[singleMonthMatch[1].toLowerCase()];
            if (mIdx !== undefined) {
              const matchingInMonth = datedEntries.filter(
                (e) =>
                  e.date.getUTCMonth() === mIdx &&
                  (!singleMonthMatch[2] || e.date.getUTCFullYear() === Number(singleMonthMatch[2]))
              );
              if (matchingInMonth.length > 0 && matchingInMonth.length < datedEntries.length) {
                const yr = matchingInMonth[0].date.getUTCFullYear();
                startMs = Date.UTC(yr, mIdx, 1);
                endMs = Date.UTC(yr, mIdx + 1, 0);
                dateScopeLabel = `${SHORT_MONTH_LABELS[mIdx]} ${yr}`;
              }
            }
          }
        }
      }

      if (startMs !== null && endMs !== null && endMs >= startMs) {
        const filtered = datedEntries
          .filter((e) => e.ms >= startMs! && e.ms <= endMs!)
          .map((e) => e.row);
        if (filtered.length > 0 && filtered.length < baseRows.length) {
          workingRows = filtered;
          dateFiltered = true;
          scopeLabels.push(dateScopeLabel || 'Rentang tanggal pilihan');
          const filteredSpan = Math.round((endMs - startMs) / DAY_MS) + 1;
          if (filteredSpan <= 14 && (!preferredGranularity || preferredGranularity === 'week')) {
            preferredGranularity = 'day';
          }
        }
      }
    }
  }

  // 2. Category / Dimension Value Filter
  if (explicitQuery?.filterValue && dimCols.length > 0) {
    const targetVal = explicitQuery.filterValue.trim().toLowerCase();
    const targetCol = explicitQuery.filterColumn
      ? dimCols.find(
          (c) => normalizeColToken(c.name) === normalizeColToken(explicitQuery.filterColumn!)
        )
      : undefined;
    const candidateCols = targetCol ? [targetCol] : dimCols.slice(0, 3);

    for (const col of candidateCols) {
      const exactMatches = workingRows.filter(
        (r) => String(r[col.name] ?? '').trim().toLowerCase() === targetVal
      );
      const matches =
        exactMatches.length > 0
          ? exactMatches
          : workingRows.filter((r) =>
              String(r[col.name] ?? '').trim().toLowerCase().includes(targetVal)
            );
      if (matches.length > 0 && matches.length < workingRows.length) {
        workingRows = matches;
        categoryFiltered = true;
        scopeLabels.push(`${col.name}: ${explicitQuery.filterValue}`);
        break;
      }
    }
  } else if (lower.trim() && dimCols.length > 0) {
    const asksRankingOrAll =
      /\b(paling\s+laku|terlaris|terbanyak|peringkat|ranking|top\s*\d*|semua\s+\w+|tiap\s+\w+|setiap\s+\w+|per\s+(?:menu|produk|item|kategori|cabang|kota|outlet)|bandingkan)\b/i.test(
        lower
      );
    if (!asksRankingOrAll) {
      const matchedValues: Array<{ col: string; value: string; rows: Record<string, unknown>[] }> =
        [];
      for (const dim of dimCols.slice(0, 3)) {
        const grouped = aggregateDimensionExact(workingRows, dim.name);
        for (const item of grouped) {
          if (item.label.length >= 3 && lower.includes(item.label.toLowerCase())) {
            const subRows = workingRows.filter(
              (r) => String(r[dim.name] ?? '').trim().toLowerCase() === item.label.toLowerCase()
            );
            if (subRows.length > 0 && subRows.length < workingRows.length) {
              matchedValues.push({ col: dim.name, value: item.label, rows: subRows });
            }
          }
        }
      }
      if (matchedValues.length === 1) {
        const hit = matchedValues[0];
        workingRows = hit.rows;
        categoryFiltered = true;
        scopeLabels.push(`${hit.col}: ${hit.value}`);
      }
    }
  }

  return {
    rows: workingRows,
    dateFiltered,
    categoryFiltered,
    label: scopeLabels.length > 0 ? scopeLabels.join(' · ') : 'Semua data',
    preferredGranularity,
  };
}

function buildSubsetSummarySection(
  dataset: DatasetAnalysis,
  scope: ResolvedDatasetScope,
  primaryMetric?: ColumnStat,
  qtyCol?: ColumnStat,
  dateCol?: ColumnStat,
  dimCols: ColumnStat[] = []
): string {
  const subRows = scope.rows;
  const parts: string[] = [];

  if (primaryMetric) {
    const nums = subRows
      .map((r) => toFiniteNumber(r[primaryMetric.name]))
      .filter((n): n is number => n !== null);
    const sum = nums.reduce((a, b) => a + b, 0);
    const avg = nums.length > 0 ? sum / nums.length : 0;
    parts.push(
      `Total ${primaryMetric.name} (Filter ${scope.label}) = ${formatIdNumber(sum)} | Rata-rata/baris = ${formatIdNumber(avg)}`
    );
  }
  if (qtyCol) {
    const qSum = subRows
      .map((r) => toFiniteNumber(r[qtyCol.name]) ?? 0)
      .reduce((a, b) => a + b, 0);
    parts.push(`Total ${qtyCol.name} (Filter ${scope.label}) = ${formatIdNumber(qSum)}`);
  }

  for (const dim of dimCols.slice(0, 2)) {
    const grouped = aggregateDimensionExact(subRows, dim.name, primaryMetric?.name, qtyCol?.name);
    if (grouped.length > 1) {
      const topLines = grouped.slice(0, 10).map((item, idx) => {
        const segs: string[] = [];
        if (primaryMetric) segs.push(`${primaryMetric.name}=${formatIdNumber(item.primarySum)}`);
        if (qtyCol) segs.push(`${qtyCol.name}=${formatIdNumber(item.qtySum)}`);
        segs.push(`${item.count} transaksi`);
        return `  ${idx + 1}. ${item.label}: ${segs.join(', ')}`;
      });
      parts.push(`Rekap ${dim.name} dalam filter (${scope.label}):\n${topLines.join('\n')}`);
    }
  }

  if (dateCol) {
    const timeLines = buildTimeBreakdownLines(subRows, dateCol.name, primaryMetric?.name, qtyCol?.name);
    if (timeLines.length > 0) {
      parts.push(timeLines.join('\n\n'));
    }
  }

  return [
    `HASIL FILTER KHUSUS SESUAI PERMINTAAN PENGGUNA (${scope.label} — ${subRows.length} baris dari ${dataset.rowCount} total):`,
    `PENTING: Karena pengguna secara spesifik meminta subset "${scope.label}", WAJIB gunakan angka-angka dan rincian periode/harian di blok filter ini untuk menjawab dan membuat grafik! Jangan mencampuradukkan dengan total 1 bulan penuh kecuali saat diminta membandingkan.`,
    parts.join('\n\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildDatasetPromptContext(
  dataset: DatasetAnalysis,
  userPrompt = ''
): string {
  const rows = dataset.allRows.length > 0 ? dataset.allRows : dataset.sampleRows;
  const colLines = dataset.columns.map((col) => {
    if (col.type === 'numeric') {
      return `- ${col.name} (numerik): non-null=${col.nonNullCount}, null=${col.nullCount}, min=${col.min}, max=${col.max}, rata-rata=${col.mean}, median=${col.median}, total_keseluruhan=${col.sum}`;
    }
    const topStr = (col.topValues ?? []).map((t) => `${t.value} (${t.count}x)`).join(', ');
    return `- ${col.name} (${col.type}): non-null=${col.nonNullCount}, unik=${col.uniqueCount}${topStr ? `, terbanyak: ${topStr}` : ''}`;
  });

  const primaryMetric = pickPrimaryMetricColumn(dataset.columns);
  const qtyCol = pickQuantityColumn(dataset.columns, primaryMetric?.name);
  const dateCol = pickDateColumn(dataset.columns);
  const dimCols = pickDimensionColumns(dataset.columns);

  const scope = resolveDatasetScope(dataset, userPrompt);
  const isScopedSubset = (scope.dateFiltered || scope.categoryFiltered) && scope.rows.length < rows.length;
  const scopedSection = isScopedSubset
    ? buildSubsetSummarySection(dataset, scope, primaryMetric, qtyCol, dateCol, dimCols)
    : '';

  const aggregationSections: string[] = [];

  if (primaryMetric) {
    aggregationSections.push(
      `METRIK UTAMA TERDETEKSI: ${primaryMetric.name} (Total Keseluruhan Eksak = ${formatIdNumber(primaryMetric.sum ?? 0)}, Rata-rata/baris = ${formatIdNumber(primaryMetric.mean ?? 0)})${
        qtyCol
          ? ` | METRIK KUANTITAS: ${qtyCol.name} (Total Keseluruhan Eksak = ${formatIdNumber(qtyCol.sum ?? 0)})`
          : ''
      }`
    );
  }

  // Exact GROUP BY breakdowns for top categorical/product/menu dimensions
  for (const dim of dimCols.slice(0, 3)) {
    const grouped = aggregateDimensionExact(
      rows,
      dim.name,
      primaryMetric?.name,
      qtyCol?.name
    );
    if (grouped.length === 0) continue;

    const totalMetricSum = grouped.reduce((acc, g) => acc + g.primarySum, 0);
    const totalQtySum = grouped.reduce((acc, g) => acc + g.qtySum, 0);
    const topList = grouped.slice(0, 15);
    const remainder = grouped.slice(15);

    const lines = topList.map((item, idx) => {
      const parts: string[] = [];
      if (primaryMetric) {
        const share =
          totalMetricSum > 0 ? ` (${((item.primarySum / totalMetricSum) * 100).toFixed(1)}%)` : '';
        parts.push(`${primaryMetric.name}=${formatIdNumber(item.primarySum)}${share}`);
      }
      if (qtyCol) {
        const qShare =
          totalQtySum > 0 ? ` (${((item.qtySum / totalQtySum) * 100).toFixed(1)}%)` : '';
        parts.push(`${qtyCol.name}=${formatIdNumber(item.qtySum)}${qShare}`);
      }
      parts.push(`${item.count} transaksi`);
      return `  ${idx + 1}. ${item.label}: ${parts.join(', ')}`;
    });

    if (remainder.length > 0) {
      const remPrimary = remainder.reduce((a, r) => a + r.primarySum, 0);
      const remQty = remainder.reduce((a, r) => a + r.qtySum, 0);
      const remCount = remainder.reduce((a, r) => a + r.count, 0);
      lines.push(
        `  ... (${remainder.length} ${dim.name} lainnya): ${
          primaryMetric ? `${primaryMetric.name}=${formatIdNumber(remPrimary)}, ` : ''
        }${qtyCol ? `${qtyCol.name}=${formatIdNumber(remQty)}, ` : ''}${remCount} transaksi`
      );
    }

    let qtyHeaderNote = '';
    if (qtyCol && primaryMetric) {
      const topByQty = [...grouped].sort((a, b) => b.qtySum - a.qtySum).slice(0, 5);
      qtyHeaderNote =
        `\n  Peringkat berdasarkan ${qtyCol.name} terbanyak: ` +
        topByQty.map((x, i) => `${i + 1}) ${x.label} (${formatIdNumber(x.qtySum)})`).join(', ');
    }

    aggregationSections.push(
      `REKAP EKSAK PER ${dim.name.toUpperCase()} (${grouped.length} nilai unik dari seluruh ${rows.length} baris):\n${lines.join('\n')}${qtyHeaderNote}`
    );
  }

  // Exact chronological time breakdowns (Monthly, Weekly, Daily)
  if (dateCol) {
    const timeLines = buildTimeBreakdownLines(
      rows,
      dateCol.name,
      primaryMetric?.name,
      qtyCol?.name
    );
    if (timeLines.length > 0) {
      aggregationSections.push(timeLines.join('\n\n'));
    }
  }

  // Query-specific exact filter summary if the user mentions a specific item/city/month word present in the dataset
  if (userPrompt.trim() && dimCols.length > 0) {
    const lowerPrompt = userPrompt.toLowerCase();
    const matchedFilterHits: string[] = [];
    for (const dim of dimCols.slice(0, 3)) {
      const grouped = aggregateDimensionExact(rows, dim.name, primaryMetric?.name, qtyCol?.name);
      for (const item of grouped) {
        if (item.label.length >= 3 && lowerPrompt.includes(item.label.toLowerCase())) {
          matchedFilterHits.push(
            `- Filter cocok "${item.label}" (kolom ${dim.name}): ${
              primaryMetric ? `${primaryMetric.name}=${formatIdNumber(item.primarySum)}, ` : ''
            }${qtyCol ? `${qtyCol.name}=${formatIdNumber(item.qtySum)}, ` : ''}${item.count} transaksi`
          );
        }
      }
    }
    if (matchedFilterHits.length > 0) {
      aggregationSections.push(
        `RINCIAN SPESIFIK SESUAI PERTANYAAN PENGGUNA:\n${matchedFilterHits.slice(0, 10).join('\n')}`
      );
    }
  }

  const samplePreview = JSON.stringify(dataset.sampleRows.slice(0, 6), null, 2);

  return [
    `KONTEKS DATASET AKTIF: "${dataset.name}"`,
    `Total baris penuh yang dihitung eksak: ${rows.length} (dari ${dataset.rowCount} baris di file), Total kolom: ${dataset.columns.length}`,
    `ATURAN AKURASI MUTLAK: Seluruh angka agregasi di bawah ini dihitung secara deterministik 100% akurat dari SELURUH ${rows.length} baris data. Gunakan angka-angka eksak di bawah ini apa adanya saat menjawab pertanyaan (total, rata-rata, ranking terlaris, rekap mingguan/bulanan, maupun JSON ilham-canvas). DILARANG KERAS menebak, membagi rata angka total antar item, membuang minggu terakhir (seperti Minggu 5 pada bulan 29-31 hari), atau menghitung ulang hanya dari 6 baris contoh di bawah.`,
    scopedSection,
    `Ringkasan statistik kolom:\n${colLines.join('\n')}`,
    aggregationSections.length > 0
      ? `HASIL AGREGASI PENUH & BREAKDOWN EKSAK:\n${aggregationSections.join('\n\n')}`
      : '',
    `Contoh struktur 6 baris pertama (hanya untuk referensi format kolom):\n${samplePreview}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function resolveMetricColumnForChart(
  dataset: DatasetAnalysis,
  chartText: string,
  userPrompt: string
): { column: ColumnStat | undefined; aggregation: 'sum' | 'avg' | 'count' } {
  const numericCols = dataset.columns.filter((c) => c.type === 'numeric');
  const primaryMetric = pickPrimaryMetricColumn(dataset.columns);
  const qtyCol = pickQuantityColumn(dataset.columns, primaryMetric?.name);
  const combined = `${chartText} ${userPrompt}`.toLowerCase();

  const aggregation: 'sum' | 'avg' | 'count' = /\b(rata-rata|rerata|average|avg|mean)\b/i.test(
    chartText
  )
    ? 'avg'
    : /\b(frekuensi|jumlah transaksi|banyak transaksi)\b/i.test(chartText) && !primaryMetric
      ? 'count'
      : 'sum';

  // Exact match by explicit numeric column name in chart yLabel or title
  for (const col of numericCols) {
    const token = normalizeColToken(col.name);
    if (token.length >= 2 && normalizeColToken(chartText).includes(token)) {
      return { column: col, aggregation };
    }
  }

  // Prefer quantity column if chart specifically focuses on qty/unit/porsi without monetary keywords
  const mentionsQty = /\b(qty|kuantitas|unit|porsi|pcs|terjual)\b/i.test(chartText);
  const mentionsMoney = /\b(pendapatan|omzet|omset|revenue|rupiah|rp|penjualan|nilai|sales)\b/i.test(
    chartText
  );
  if (qtyCol && mentionsQty && !mentionsMoney) {
    return { column: qtyCol, aggregation };
  }

  if (qtyCol && !mentionsMoney && /\b(unit|qty|porsi)\b/i.test(userPrompt) && !/\b(pendapatan|omzet|rupiah)\b/i.test(combined)) {
    return { column: qtyCol, aggregation };
  }

  return { column: primaryMetric ?? numericCols[0], aggregation };
}

export function reconcileChartWithDataset(
  chart: ChartSpec,
  dataset: DatasetAnalysis | null | undefined,
  userPrompt = ''
): ChartSpec {
  if (!dataset || dataset.allRows.length === 0) {
    return chart;
  }

  const scope = resolveDatasetScope(dataset, userPrompt, chart.datasetQuery);
  const rows = scope.rows;
  const isScopedSubset = scope.dateFiltered || scope.categoryFiltered;
  const dateCol = pickDateColumn(dataset.columns);
  const dimCols = pickDimensionColumns(dataset.columns);
  const chartText = [chart.title, chart.subtitle, chart.xLabel, chart.yLabel]
    .filter(Boolean)
    .join(' ');
  const labelBlob = chart.data.map((d) => d.label).join(' ');
  const combinedChartAndPrompt = `${chartText} ${labelBlob} ${userPrompt}`;

  const { column: metricCol, aggregation } = resolveMetricColumnForChart(
    dataset,
    `${chart.yLabel ?? ''} ${chart.title} ${chart.subtitle ?? ''}`,
    userPrompt
  );

  // 1. Check if chart represents a categorical dimension from dataset (check label value overlap first)
  let bestDim: ColumnStat | undefined;
  let bestDimScore = 0;

  for (const dim of dimCols) {
    const valSet = new Set<string>();
    for (const r of rows) {
      const v = r[dim.name];
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        valSet.add(String(v).trim().toLowerCase());
      }
    }
    let overlap = 0;
    for (const pt of chart.data) {
      if (valSet.has(pt.label.trim().toLowerCase())) {
        overlap += 1;
      }
    }
    const colToken = normalizeColToken(dim.name);
    const titleHit =
      normalizeColToken(chart.xLabel ?? '').includes(colToken) ||
      normalizeColToken(chart.title).includes(colToken)
        ? 3
        : 0;
    const score = overlap * 4 + titleHit;
    if (score > bestDimScore && (overlap >= 2 || titleHit > 0)) {
      bestDimScore = score;
      bestDim = dim;
    }
  }

  // 2. Check if chart represents a time trend (weeks / months / days)
  const looksWeekly =
    /\b(mingguan|per\s*(?:1\s*)?minggu|weekly)\b/i.test(`${chartText} ${labelBlob}`) ||
    (!scope.dateFiltered && /\b(minggu|mgg|week)\b/i.test(`${chartText} ${labelBlob}`));
  const looksMonthly = /\b(bulan|bulanan|monthly|month|jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des)\b/i.test(
    `${chartText} ${labelBlob}`
  );
  const looksDaily = /\b(hari|harian|tanggal|tgl|daily|day|\d{4}-\d{2}-\d{2})\b/i.test(
    `${chartText} ${labelBlob}`
  );
  const promptWantsMultiWeek = isMultiPeriodComparisonPrompt(userPrompt);
  const isTimeChart =
    Boolean(dateCol) &&
    bestDimScore < 8 &&
    (looksWeekly ||
      looksDaily ||
      (looksMonthly && !bestDim) ||
      /\b(tren|trend|periode|waktu)\b/i.test(chartText) ||
      promptWantsMultiWeek ||
      scope.dateFiltered);

  const scopeNote = isScopedSubset ? ` · ${scope.label}` : '';
  const rowSuffix = isScopedSubset
    ? ` (${rows.length.toLocaleString('id-ID')} baris)`
    : ` dari seluruh ${rows.length.toLocaleString('id-ID')} baris data`;

  if (dateCol && isTimeChart && (metricCol || aggregation === 'count')) {
    const allowSerial = looksLikeDateColumnName(dateCol.name);
    const parsedDates = rows
      .map((r) => parseFlexibleDate(r[dateCol.name], allowSerial))
      .filter((d): d is Date => d !== null);
    const spanDays =
      parsedDates.length >= 2
        ? (Math.max(...parsedDates.map((d) => d.getTime())) -
            Math.min(...parsedDates.map((d) => d.getTime()))) /
          86_400_000
        : 0;

    let granularity: TimeGranularity;
    if (scope.preferredGranularity) {
      granularity =
        scope.dateFiltered && spanDays <= 14 && scope.preferredGranularity === 'week'
          ? 'day'
          : scope.preferredGranularity;
    } else if (scope.dateFiltered && spanDays <= 14) {
      granularity = 'day';
    } else if (promptWantsMultiWeek || (looksWeekly && spanDays > 14)) {
      granularity = 'week';
    } else if (looksMonthly && !looksDaily && spanDays > 45) {
      granularity = 'month';
    } else if (looksDaily) {
      granularity = 'day';
    } else {
      granularity = spanDays > 120 ? 'month' : spanDays > 16 ? 'week' : 'day';
    }

    const valueColName = metricCol?.name ?? dateCol.name;
    const exactSeries = buildChartSeries(
      rows,
      dateCol.name,
      valueColName,
      metricCol ? aggregation : 'count',
      { maxPoints: 14, timeGranularity: granularity }
    );

    if (exactSeries.length > 0) {
      const periodWord =
        granularity === 'month' ? 'Bulanan' : granularity === 'week' ? 'Mingguan' : 'Harian';
      const inferredUnit =
        metricCol && isMonetaryColumnName(metricCol.name)
          ? 'Rp'
          : chart.unit || (qtyColMatchUnit(metricCol?.name) ? 'unit' : undefined);
      return {
        ...chart,
        subtitle: `Agregasi ${periodWord.toLowerCase()} eksak${scopeNote}${rowSuffix}`,
        chartType: chart.chartType === 'donut' ? 'bar' : chart.chartType,
        xLabel:
          scope.dateFiltered && granularity === 'day'
            ? `${dateCol.name} (${periodWord})`
            : chart.xLabel || `${dateCol.name} (${periodWord})`,
        yLabel: chart.yLabel || valueColName,
        unit: inferredUnit,
        data: exactSeries,
        datasetQuery: scope.preferredGranularity
          ? { ...chart.datasetQuery, granularity }
          : chart.datasetQuery,
      };
    }
  }

  // 3. Reconcile categorical dimension chart against scoped dataset rows
  if (bestDim && (metricCol || aggregation === 'count')) {
    const valueColName = metricCol?.name ?? bestDim.name;
    const exactSeries = buildChartSeries(
      rows,
      bestDim.name,
      valueColName,
      metricCol ? aggregation : 'count',
      { maxPoints: 12, sort: 'desc' }
    );
    if (exactSeries.length > 0) {
      const inferredUnit =
        metricCol && isMonetaryColumnName(metricCol.name)
          ? 'Rp'
          : chart.unit || (qtyColMatchUnit(metricCol?.name) ? 'unit' : undefined);
      return {
        ...chart,
        subtitle: `Dihitung eksak${scopeNote}${rowSuffix}`,
        xLabel: chart.xLabel || bestDim.name,
        yLabel: chart.yLabel || valueColName,
        unit: inferredUnit,
        data: exactSeries,
      };
    }
  }

  // Fallback check if combined prompt mentions a specific dimension column even without label overlap
  if (!isTimeChart && dimCols.length > 0 && metricCol) {
    const matchedByPrompt = dimCols.find((d) =>
      normalizeColToken(combinedChartAndPrompt).includes(normalizeColToken(d.name))
    );
    if (matchedByPrompt) {
      const exactSeries = buildChartSeries(
        rows,
        matchedByPrompt.name,
        metricCol.name,
        aggregation,
        { maxPoints: 12, sort: 'desc' }
      );
      if (exactSeries.length > 0) {
        return {
          ...chart,
          subtitle: `Dihitung eksak${scopeNote}${rowSuffix}`,
          xLabel: matchedByPrompt.name,
          yLabel: metricCol.name,
          unit: isMonetaryColumnName(metricCol.name) ? 'Rp' : chart.unit,
          data: exactSeries,
        };
      }
    }
  }

  return chart;
}

function qtyColMatchUnit(name?: string): boolean {
  if (!name) return false;
  return scoreQuantityColumnName(name) > 0;
}

export function buildDatasetChartForPrompt(
  dataset: DatasetAnalysis,
  userPrompt = ''
): ChartSpec | undefined {
  if (!dataset || dataset.allRows.length === 0) return dataset?.recommendedChart;

  const scope = resolveDatasetScope(dataset, userPrompt);
  const rows = scope.rows;
  const isScopedSubset = scope.dateFiltered || scope.categoryFiltered;
  const lower = userPrompt.toLowerCase();
  const primaryMetric = pickPrimaryMetricColumn(dataset.columns);
  const qtyCol = pickQuantityColumn(dataset.columns, primaryMetric?.name);
  const dateCol = pickDateColumn(dataset.columns);
  const dimCols = pickDimensionColumns(dataset.columns);

  const prefersQty =
    Boolean(qtyCol) &&
    /\b(qty|kuantitas|terlaris|paling laku|terbanyak|unit|porsi|item terjual)\b/i.test(lower) &&
    !/\b(pendapatan|omzet|omset|rupiah|rp|revenue|minggu|mingguan|bulan|bulanan|tren)\b/i.test(
      lower
    );
  const metricCol = prefersQty ? qtyCol : primaryMetric ?? qtyCol;

  const wantsMultiWeek = isMultiPeriodComparisonPrompt(lower);
  const wantsMonthly = /\b(bulan|bulanan|per bulan|monthly)\b/i.test(lower);
  const wantsDaily = /\b(hari|harian|per hari|daily)\b/i.test(lower);
  const matchedDim = dimCols.find((d) =>
    normalizeColToken(lower).includes(normalizeColToken(d.name))
  );
  const asksDimRanking =
    Boolean(matchedDim) ||
    /\b(terlaris|paling\s+laku|peringkat|ranking|top\s*\d+)\b/i.test(lower);

  const scopeNote = isScopedSubset ? ` · ${scope.label}` : '';
  const rowSuffix = isScopedSubset
    ? ` (${rows.length.toLocaleString('id-ID')} baris)`
    : ` dari ${rows.length.toLocaleString('id-ID')} baris data`;

  if (
    dateCol &&
    metricCol &&
    (wantsMultiWeek || wantsMonthly || wantsDaily || (scope.dateFiltered && !asksDimRanking) || scope.categoryFiltered)
  ) {
    const allowSerial = looksLikeDateColumnName(dateCol.name);
    const parsedDates = rows
      .map((r) => parseFlexibleDate(r[dateCol.name], allowSerial))
      .filter((d): d is Date => d !== null);
    const spanDays =
      parsedDates.length >= 2
        ? (Math.max(...parsedDates.map((d) => d.getTime())) -
            Math.min(...parsedDates.map((d) => d.getTime()))) /
          86_400_000
        : 0;

    const granularity: TimeGranularity =
      scope.preferredGranularity ??
      (scope.dateFiltered && spanDays <= 14
        ? 'day'
        : wantsMultiWeek
          ? spanDays > 14
            ? 'week'
            : 'day'
          : wantsMonthly && spanDays > 45
            ? 'month'
            : wantsDaily
              ? 'day'
              : spanDays > 120
                ? 'month'
                : spanDays > 16
                  ? 'week'
                  : 'day');

    const data = buildChartSeries(rows, dateCol.name, metricCol.name, 'sum', {
      maxPoints: 14,
      timeGranularity: granularity,
    });
    if (data.length > 0) {
      const periodLabel =
        granularity === 'week' ? 'Mingguan' : granularity === 'month' ? 'Bulanan' : 'Harian';
      return {
        title: `Tren ${periodLabel} ${metricCol.name}${isScopedSubset ? ` (${scope.label})` : ''}`,
        subtitle: `Agregasi ${periodLabel.toLowerCase()} eksak${scopeNote}${rowSuffix}`,
        chartType: data.length >= 7 ? 'area' : 'bar',
        xLabel: `${dateCol.name} (${periodLabel})`,
        yLabel: metricCol.name,
        unit: isMonetaryColumnName(metricCol.name)
          ? 'Rp'
          : qtyColMatchUnit(metricCol.name)
            ? 'unit'
            : undefined,
        data,
      };
    }
  }

  const targetDim = matchedDim ?? (asksDimRanking ? dimCols[0] : undefined);
  if (targetDim && metricCol) {
    const data = buildChartSeries(rows, targetDim.name, metricCol.name, 'sum', {
      maxPoints: 12,
      sort: 'desc',
    });
    if (data.length > 0) {
      return {
        title: `Peringkat ${metricCol.name} per ${targetDim.name}${isScopedSubset ? ` (${scope.label})` : ''}`,
        subtitle: `Dihitung eksak${scopeNote}${rowSuffix}`,
        chartType: 'bar',
        xLabel: targetDim.name,
        yLabel: metricCol.name,
        unit: isMonetaryColumnName(metricCol.name)
          ? 'Rp'
          : qtyColMatchUnit(metricCol.name)
            ? 'unit'
            : undefined,
        data,
      };
    }
  }

  return dataset.recommendedChart;
}

