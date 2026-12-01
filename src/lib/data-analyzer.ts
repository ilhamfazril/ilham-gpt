import Papa from 'papaparse';
import type { ChartDataPoint, ChartKind, ChartSpec, ColumnStat, DatasetAnalysis } from './types';

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    // Handle common Indonesian/US numeric formatting safely
    const cleaned = trimmed.replace(/^(Rp|USD|\$|EUR)\s*/i, '').replace(/\s+/g, '');
    // If string has commas as thousand separators like 1,234,567 or 1,234.56
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
      const n = Number(cleaned.replace(/,/g, ''));
      return Number.isFinite(n) ? n : null;
    }
    // If string has dots as thousand separators like 1.234.567
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
      const n = Number(cleaned.replace(/\./g, '').replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    }
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function isLikelyDate(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (s.length < 6 || s.length > 32) return false;
  if (/^\d{4}[-/]\d{1,2}([-/]\d{1,2})?/.test(s)) return true;
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(s)) return true;
  if (/^(Jan|Feb|Mar|Apr|Mei|May|Jun|Jul|Agu|Aug|Sep|Okt|Oct|Nov|Des|Dec)\b/i.test(s)) return true;
  return false;
}

function computeMedian(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

export function buildChartSeries(
  rows: Record<string, unknown>[],
  labelCol: string,
  valueCol: string,
  aggregation: 'sum' | 'avg' | 'count' = 'sum',
  maxPoints = 14
): ChartDataPoint[] {
  const buckets = new Map<string, { sum: number; count: number }>();

  for (const row of rows) {
    const rawLabel = row[labelCol];
    const label = rawLabel === null || rawLabel === undefined || String(rawLabel).trim() === ''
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
    const value = aggregation === 'avg' ? Number((sum / count).toFixed(2)) : Number(sum.toFixed(2));
    points.push({ label, value });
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
  for (const row of cleanRows.slice(0, 100)) {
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

    for (const row of cleanRows) {
      const val = row[col];
      const isEmpty = val === null || val === undefined || (typeof val === 'string' && val.trim() === '');
      if (isEmpty) {
        nullCount += 1;
        continue;
      }
      nonNullCount += 1;
      const str = String(val).trim();
      freqMap.set(str, (freqMap.get(str) ?? 0) + 1);

      const num = toFiniteNumber(val);
      if (num !== null) {
        numericValues.push(num);
      } else if (isLikelyDate(val)) {
        dateMatches += 1;
      }
    }

    let type: ColumnStat['type'] = 'categorical';
    if (nonNullCount > 0 && numericValues.length / nonNullCount >= 0.8) {
      type = 'numeric';
    } else if (nonNullCount > 0 && dateMatches / nonNullCount >= 0.7) {
      type = 'date';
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
        .slice(0, 5)
        .map(([value, count]) => ({ value, count }));
    }

    return stat;
  });

  // Build automatic chart recommendation
  const numericCols = columns.filter((c) => c.type === 'numeric' && !/^(id|no|index)$/i.test(c.name));
  const dateCols = columns.filter((c) => c.type === 'date');
  const catCols = columns.filter((c) => c.type === 'categorical' && c.uniqueCount >= 2 && c.uniqueCount <= 24);

  let recommendedChart: ChartSpec | undefined;
  const valueCol = numericCols[0] ?? columns.find((c) => c.type === 'numeric');
  const labelCol = dateCols[0] ?? catCols[0] ?? columns.find((c) => c.name !== valueCol?.name);

  if (valueCol && labelCol) {
    const chartType: ChartKind = dateCols.length > 0 ? 'line' : 'bar';
    const data = buildChartSeries(cleanRows, labelCol.name, valueCol.name, 'sum', 12);
    if (data.length > 0) {
      recommendedChart = {
        title: `${valueCol.name} berdasarkan ${labelCol.name}`,
        subtitle: `Ringkasan otomatis dari ${cleanRows.length} baris data`,
        chartType,
        xLabel: labelCol.name,
        yLabel: valueCol.name,
        data,
      };
    }
  } else if (catCols[0]) {
    const data = buildChartSeries(cleanRows, catCols[0].name, catCols[0].name, 'count', 10);
    if (data.length > 0) {
      recommendedChart = {
        title: `Distribusi ${catCols[0].name}`,
        subtitle: `Frekuensi kemunculan per kategori`,
        chartType: catCols[0].uniqueCount <= 6 ? 'donut' : 'bar',
        xLabel: catCols[0].name,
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
    allRows: cleanRows.slice(0, 1000),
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

  // Flatten 1-level nested objects so tables remain readable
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

export function buildDatasetPromptContext(dataset: DatasetAnalysis): string {
  const colLines = dataset.columns.map((col) => {
    if (col.type === 'numeric') {
      return `- ${col.name} (numerik): non-null=${col.nonNullCount}, null=${col.nullCount}, min=${col.min}, max=${col.max}, rata-rata=${col.mean}, median=${col.median}, total=${col.sum}`;
    }
    const topStr = (col.topValues ?? []).map((t) => `${t.value} (${t.count})`).join(', ');
    return `- ${col.name} (${col.type}): non-null=${col.nonNullCount}, unik=${col.uniqueCount}${topStr ? `, teratas: ${topStr}` : ''}`;
  });

  const samplePreview = JSON.stringify(dataset.sampleRows.slice(0, 12), null, 2);

  return [
    `KONTEKS DATASET AKTIF: "${dataset.name}"`,
    `Total baris: ${dataset.rowCount}, Total kolom: ${dataset.columns.length}`,
    `Ringkasan statistik kolom:\n${colLines.join('\n')}`,
    `Contoh 12 baris pertama (JSON):\n${samplePreview}`,
  ].join('\n\n');
}
