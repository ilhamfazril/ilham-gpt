'use client';

import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { buildStandaloneChartSvg, renderChartToPngBlob } from '@/lib/chart-export';
import {
  buildChartSeries,
  formatDatasetAsCsv,
  pickPrimaryMetricColumn,
  type SeriesSortMode,
  type TimeGranularity,
} from '@/lib/data-analyzer';
import {
  buildDocxBlob,
  buildPdfBlob,
  buildXlsxBlob,
  extractMarkdownTable,
} from '@/lib/document-utils';
import type { CanvasArtifact, ChartKind, DatasetAnalysis } from '@/lib/types';
import { ChartRenderer } from './ChartRenderer';

interface CanvasPanelProps {
  artifact: CanvasArtifact | null;
  dataset: DatasetAnalysis | null;
  onClose: () => void;
}

type CanvasTab = 'chart' | 'table' | 'code';

export function CanvasPanel({
  artifact,
  dataset,
  onClose,
}: CanvasPanelProps) {
  const defaultTab: CanvasTab =
    artifact?.kind === 'code' || artifact?.kind === 'report'
      ? 'code'
      : artifact?.kind === 'table' || artifact?.kind === 'table_transform'
        ? 'table'
        : artifact?.chart || dataset?.recommendedChart
          ? 'chart'
          : 'table';

  const [tab, setTab] = useState<CanvasTab>(defaultTab);
  const [chartTypeOverride, setChartTypeOverride] = useState<ChartKind | undefined>(
    undefined
  );
  const [customLabelCol, setCustomLabelCol] = useState<string>('');
  const [customValueCol, setCustomValueCol] = useState<string>('');
  const [customAggregation, setCustomAggregation] = useState<'sum' | 'avg' | 'count'>('sum');
  const [customSort, setCustomSort] = useState<SeriesSortMode>('desc');
  const [customGranularity, setCustomGranularity] = useState<TimeGranularity>('week');

  useEffect(() => {
    setTab(defaultTab);
    setChartTypeOverride(undefined);
    setCustomLabelCol('');
    setCustomValueCol('');
  }, [artifact?.id, defaultTab]);
  const [tableSearch, setTableSearch] = useState('');
  const [sortCol, setSortCol] = useState<string>('');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [copied, setCopied] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);

  const selectedLabelStat = useMemo(
    () => (dataset?.columns ?? []).find((c) => c.name === customLabelCol),
    [dataset, customLabelCol]
  );

  const activeChart = useMemo(() => {
    if (
      dataset &&
      (customLabelCol || customValueCol) &&
      dataset.allRows.length > 0
    ) {
      const effectiveLabelCol =
        customLabelCol ||
        dataset.columns.find((c) => c.type === 'date')?.name ||
        dataset.columns.find((c) => c.type !== 'numeric')?.name ||
        dataset.columns[0]?.name ||
        '';
      const effectiveValueCol =
        customValueCol ||
        pickPrimaryMetricColumn(dataset.columns)?.name ||
        dataset.columns.find((c) => c.type === 'numeric')?.name ||
        effectiveLabelCol;

      if (effectiveLabelCol && effectiveValueCol) {
        const isDateAxis =
          dataset.columns.find((c) => c.name === effectiveLabelCol)?.type === 'date';
        const series = buildChartSeries(
          dataset.allRows,
          effectiveLabelCol,
          effectiveValueCol,
          customAggregation,
          isDateAxis
            ? { maxPoints: 14, timeGranularity: customGranularity }
            : { maxPoints: 12, sort: customSort }
        );
        const aggText =
          customAggregation === 'avg'
            ? 'Rata-rata'
            : customAggregation === 'count'
              ? 'Frekuensi'
              : 'Total';
        return {
          title: `${aggText} ${effectiveValueCol} per ${effectiveLabelCol}`,
          subtitle: isDateAxis
            ? `Agregasi ${customGranularity === 'month' ? 'bulanan' : customGranularity === 'week' ? 'mingguan' : 'harian'} dari ${dataset.rowCount.toLocaleString('id-ID')} baris`
            : `Dihitung eksak dari ${dataset.rowCount.toLocaleString('id-ID')} baris (${dataset.name})`,
          chartType: chartTypeOverride ?? (isDateAxis ? 'area' : 'bar'),
          xLabel: effectiveLabelCol,
          yLabel: effectiveValueCol,
          data: series,
        };
      }
    }
    return artifact?.chart ?? dataset?.recommendedChart ?? null;
  }, [
    artifact,
    dataset,
    customLabelCol,
    customValueCol,
    customAggregation,
    customSort,
    customGranularity,
    chartTypeOverride,
  ]);

  const tableColumns = useMemo(() => {
    if (artifact?.table?.columns?.length) return artifact.table.columns;
    if (dataset?.columns?.length) return dataset.columns.map((c) => c.name);
    return [];
  }, [artifact, dataset]);

  const rawRows = useMemo(() => {
    if (artifact?.table?.rows?.length) return artifact.table.rows;
    if (dataset?.allRows?.length) return dataset.allRows;
    return [];
  }, [artifact, dataset]);

  const processedTableRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list = q
      ? rawRows.filter((row) =>
          tableColumns.some((col) =>
            String(row[col] ?? '')
              .toLowerCase()
              .includes(q)
          )
        )
      : [...rawRows];

    if (sortCol) {
      list.sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        const an = Number(av);
        const bn = Number(bv);
        if (Number.isFinite(an) && Number.isFinite(bn)) {
          return sortAsc ? an - bn : bn - an;
        }
        return sortAsc
          ? String(av ?? '').localeCompare(String(bv ?? ''), 'id', { numeric: true })
          : String(bv ?? '').localeCompare(String(av ?? ''), 'id', { numeric: true });
      });
    }
    return list;
  }, [rawRows, tableColumns, tableSearch, sortCol, sortAsc]);

  const filteredRows = useMemo(
    () => processedTableRows.slice(0, 200),
    [processedTableRows]
  );

  const numericCols = useMemo(
    () => (dataset?.columns ?? []).filter((c) => c.type === 'numeric'),
    [dataset]
  );
  const labelCols = useMemo(
    () => (dataset?.columns ?? []).filter((c) => c.type !== 'numeric'),
    [dataset]
  );

  const getSafeBaseFilename = (fallback = 'ilhamgpt-dokumen') => {
    const raw = (artifact?.title || dataset?.name?.replace(/\.[^.]+$/, '') || fallback)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    return raw || fallback;
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadCsv = () => {
    if (tableColumns.length === 0) return;
    const csv = formatDatasetAsCsv(tableColumns, processedTableRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `${getSafeBaseFilename('ilhamgpt-data')}.csv`);
  };

  const handleDownloadXlsx = async (
    cols: string[],
    rows: Record<string, unknown>[],
    titleLabel?: string
  ) => {
    if (cols.length === 0 || exportingFormat) return;
    setExportingFormat('xlsx');
    try {
      const blob = await buildXlsxBlob(
        titleLabel || artifact?.title || dataset?.name || 'Data',
        cols,
        rows
      );
      triggerBlobDownload(blob, `${getSafeBaseFilename('ilhamgpt-data')}.xlsx`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDownloadTablePdf = async () => {
    if (tableColumns.length === 0 || exportingFormat) return;
    setExportingFormat('table-pdf');
    try {
      const docTitle = artifact?.title || dataset?.name || 'Tabel Data IlhamGPT';
      const blob = await buildPdfBlob(docTitle, artifact?.summary || '', {
        columns: tableColumns,
        rows: processedTableRows,
      });
      triggerBlobDownload(blob, `${getSafeBaseFilename('ilhamgpt-tabel')}.pdf`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDownloadChartSvg = () => {
    if (!activeChart) return;
    const effectiveKind = chartTypeOverride ?? activeChart.chartType;
    const { svg } = buildStandaloneChartSvg(activeChart, effectiveKind);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(blob, `${getSafeBaseFilename('ilhamgpt-grafik')}.svg`);
  };

  const handleDownloadChartPng = async () => {
    if (!activeChart || exportingFormat) return;
    setExportingFormat('chart-png');
    try {
      const effectiveKind = chartTypeOverride ?? activeChart.chartType;
      const blob = await renderChartToPngBlob(activeChart, effectiveKind, 3);
      triggerBlobDownload(blob, `${getSafeBaseFilename('ilhamgpt-grafik')}.png`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const getCodeExtension = (lang: string): string => {
    const clean = lang.trim().toLowerCase();
    const map: Record<string, string> = {
      typescript: 'ts',
      ts: 'ts',
      tsx: 'tsx',
      javascript: 'js',
      js: 'js',
      jsx: 'jsx',
      python: 'py',
      py: 'py',
      php: 'php',
      sql: 'sql',
      html: 'html',
      css: 'css',
      json: 'json',
      go: 'go',
      golang: 'go',
      rust: 'rs',
      rs: 'rs',
      java: 'java',
      kotlin: 'kt',
      kt: 'kt',
      dart: 'dart',
      swift: 'swift',
      cpp: 'cpp',
      'c++': 'cpp',
      c: 'c',
      csharp: 'cs',
      cs: 'cs',
      bash: 'sh',
      sh: 'sh',
      shell: 'sh',
      yaml: 'yaml',
      yml: 'yml',
      markdown: 'md',
      md: 'md',
    };
    return map[clean] ?? 'txt';
  };

  const handleDownloadCodeOrDoc = (content: string) => {
    if (!content) return;
    const isCode = Boolean(artifact?.code);
    const ext = isCode ? getCodeExtension(artifact?.code?.language || '') : 'md';
    const filename = `${getSafeBaseFilename(isCode ? 'ilhamgpt-kode' : 'ilhamgpt-dokumen')}.${ext}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, filename);
  };

  const handleDownloadDocumentPdf = async (content: string) => {
    if (!content || exportingFormat) return;
    setExportingFormat('doc-pdf');
    try {
      const docTitle = artifact?.title || 'Dokumen IlhamGPT';
      const blob = await buildPdfBlob(docTitle, content);
      triggerBlobDownload(blob, `${getSafeBaseFilename('ilhamgpt-dokumen')}.pdf`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDownloadDocumentDocx = async (content: string) => {
    if (!content || exportingFormat) return;
    setExportingFormat('docx');
    try {
      const docTitle = artifact?.title || 'Dokumen IlhamGPT';
      const blob = await buildDocxBlob(docTitle, content);
      triggerBlobDownload(blob, `${getSafeBaseFilename('ilhamgpt-dokumen')}.docx`);
    } finally {
      setExportingFormat(null);
    }
  };

  const codeOrReportContent =
    artifact?.code?.content ??
    artifact?.reportMarkdown ??
    (dataset
      ? `# Ringkasan Dataset: ${dataset.name}\n\n- Total Baris: ${dataset.rowCount}\n- Total Kolom: ${dataset.columns.length}\n\n${dataset.columns
          .map((c) =>
            c.type === 'numeric'
              ? `- **${c.name}** (Numerik): Min ${c.min}, Maks ${c.max}, Rata-rata ${c.mean}, Median ${c.median}`
              : `- **${c.name}** (${c.type}): ${c.uniqueCount} nilai unik`
          )
          .join('\n')}`
      : '');

  const embeddedReportTable = useMemo(() => {
    if (artifact?.code || !codeOrReportContent) return null;
    return extractMarkdownTable(codeOrReportContent);
  }, [artifact?.code, codeOrReportContent]);

  return (
    <aside
      aria-label="Panel Canvas Analisis"
      className="flex h-full w-full flex-col border-l border-slate-200 bg-white dark:border-[#2e3033] dark:bg-[#131314]"
    >
      {/* Canvas Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-[#2e3033]">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
            Panel Canvas
          </p>
          <h2 className="truncate font-display text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
            {artifact?.title || dataset?.name || 'Ruang Kerja Data'}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Kembali ke Mode Chat"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#3c4043] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Chat</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Panel Canvas"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#9aa0a6] dark:hover:bg-[#282a2c] dark:hover:text-[#e3e3e3] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 sm:px-5 dark:border-[#2e3033]">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#1e1f20]">
          <button
            type="button"
            onClick={() => setTab('chart')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'chart'
                ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
            }`}
          >
            Visualisasi
          </button>
          <button
            type="button"
            onClick={() => setTab('table')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'table'
                ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
            }`}
          >
            Tabel Data
          </button>
          <button
            type="button"
            onClick={() => setTab('code')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'code'
                ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
            }`}
          >
            Kode & Dokumen
          </button>
        </div>

        {dataset && (
          <span className="whitespace-nowrap text-xs text-slate-500 tabular-nums dark:text-[#9aa0a6]">
            {dataset.rowCount.toLocaleString('id-ID')} baris · {dataset.columns.length} kolom
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {tab === 'chart' && (
          <div className="space-y-5">
            {activeChart ? (
              <>
                <div className="space-y-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                      {activeChart.title}
                    </h3>
                    {activeChart.subtitle && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#9aa0a6]">
                        {activeChart.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div
                      role="group"
                      aria-label="Pilih tipe grafik"
                      className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1 dark:bg-[#1e1f20]"
                    >
                      {(['bar', 'line', 'area', 'donut'] as ChartKind[]).map((kind) => {
                        const active = (chartTypeOverride ?? activeChart.chartType) === kind;
                        const label =
                          kind === 'bar'
                            ? 'Batang'
                            : kind === 'line'
                              ? 'Garis'
                              : kind === 'area'
                                ? 'Area'
                                : 'Donat';
                        return (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => setChartTypeOverride(kind)}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                                : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <div
                      role="group"
                      aria-label="Unduh grafik"
                      className="inline-flex items-center gap-1.5 shrink-0"
                    >
                      <button
                        type="button"
                        disabled={exportingFormat !== null}
                        onClick={handleDownloadChartPng}
                        title="Unduh grafik PNG berkualitas tinggi"
                        aria-label="Unduh grafik PNG"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a73e8] px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-[#1557b0] disabled:opacity-50 dark:bg-[#8ab4f8] dark:text-[#131314] dark:hover:bg-[#aecbfa] transition-colors whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{exportingFormat === 'chart-png' ? 'Menyiapkan...' : 'Unduh PNG'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadChartSvg}
                        title="Unduh grafik vektor SVG"
                        aria-label="Unduh grafik SVG"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#3c4043] dark:bg-[#282a2c] dark:text-[#e3e3e3] dark:hover:bg-[#333538] transition-colors whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>SVG</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Custom Axis, Aggregation, and Period Switcher when Dataset is loaded */}
                {dataset && labelCols.length > 0 && numericCols.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-[#9aa0a6]">
                      <span>Dimensi (Sumbu X)</span>
                      <select
                        value={customLabelCol}
                        onChange={(e) => setCustomLabelCol(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#1f1f1f] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3]"
                      >
                        <option value="">Otomatis</option>
                        {labelCols.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-[#9aa0a6]">
                      <span>Metrik (Sumbu Y)</span>
                      <select
                        value={customValueCol}
                        onChange={(e) => setCustomValueCol(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#1f1f1f] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3]"
                      >
                        <option value="">Otomatis</option>
                        {numericCols.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {(customLabelCol || customValueCol) && (
                      <>
                        <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-[#9aa0a6]">
                          <span>Perhitungan</span>
                          <select
                            value={customAggregation}
                            onChange={(e) =>
                              setCustomAggregation(e.target.value as 'sum' | 'avg' | 'count')
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#1f1f1f] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3]"
                          >
                            <option value="sum">Total (Jumlah)</option>
                            <option value="avg">Rata-rata</option>
                            <option value="count">Frekuensi Transaksi</option>
                          </select>
                        </label>
                        {selectedLabelStat?.type === 'date' ? (
                          <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-[#9aa0a6]">
                            <span>Periode Tanggal</span>
                            <select
                              value={customGranularity}
                              onChange={(e) =>
                                setCustomGranularity(e.target.value as TimeGranularity)
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#1f1f1f] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3]"
                            >
                              <option value="day">Harian</option>
                              <option value="week">Mingguan</option>
                              <option value="month">Bulanan</option>
                            </select>
                          </label>
                        ) : (
                          <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-[#9aa0a6]">
                            <span>Urutan Data</span>
                            <select
                              value={customSort}
                              onChange={(e) =>
                                setCustomSort(e.target.value as SeriesSortMode)
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#1f1f1f] dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3]"
                            >
                              <option value="desc">Tertinggi ke Terendah</option>
                              <option value="asc">Terendah ke Tertinggi</option>
                              <option value="none">Urutan Asli File</option>
                            </select>
                          </label>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4 dark:border-[#2e3033] dark:bg-[#1e1f20]">
                  <ChartRenderer
                    spec={activeChart}
                    overrideType={chartTypeOverride}
                    svgId="ilhamgpt-canvas-svg"
                  />
                </div>

                {numericCols.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
                      Statistik Eksak Kolom Numerik ({dataset?.rowCount.toLocaleString('id-ID') ?? 0} baris)
                    </h4>
                    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-[#2e3033] dark:border-[#2e3033]">
                      {numericCols.slice(0, 6).map((col) => (
                        <div
                          key={col.name}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                            {col.name}
                          </span>
                          <span className="font-mono text-slate-600 tabular-nums dark:text-[#9aa0a6]">
                            Total {col.sum?.toLocaleString('id-ID')} · Rata-rata{' '}
                            {col.mean?.toLocaleString('id-ID')} · Maks{' '}
                            {col.max?.toLocaleString('id-ID')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex h-60 flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 p-6 text-center dark:border-[#2e3033]">
                <p className="text-sm font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
                  Belum ada visualisasi grafik aktif
                </p>
                <p className="max-w-xs text-xs text-slate-500 dark:text-[#9aa0a6]">
                  Unggah file CSV/Excel/JSON atau minta IlhamGPT membuat grafik perbandingan data.
                </p>
              </div>
            )}
          </div>
        )}

        {tab === 'table' && (
          <div className="space-y-4">
            {tableColumns.length > 0 ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="search"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Cari di dalam tabel..."
                    aria-label="Cari di dalam tabel"
                    className="w-full sm:w-56 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-[#1f1f1f] placeholder:text-slate-400 focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:focus:border-[#8ab4f8]"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={exportingFormat !== null}
                      onClick={() =>
                        handleDownloadXlsx(tableColumns, processedTableRows, artifact?.title)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{exportingFormat === 'xlsx' ? 'Menyiapkan...' : 'Excel (.xlsx)'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={exportingFormat !== null}
                      onClick={handleDownloadTablePdf}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{exportingFormat === 'table-pdf' ? 'Menyiapkan...' : 'PDF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>CSV</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#2e3033]">
                  <table className="w-full border-collapse text-left text-xs tabular-nums">
                    <thead className="bg-slate-50 dark:bg-[#1e1f20]">
                      <tr>
                        {tableColumns.map((col) => (
                          <th
                            key={col}
                            className="border-b border-slate-200 px-3 py-2.5 font-medium text-slate-700 dark:border-[#2e3033] dark:text-[#c4c7c5] whitespace-nowrap"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (sortCol === col) {
                                  setSortAsc((prev) => !prev);
                                } else {
                                  setSortCol(col);
                                  setSortAsc(true);
                                }
                              }}
                              className="inline-flex items-center gap-1 hover:text-[#1f1f1f] dark:hover:text-white"
                            >
                              <span>{col}</span>
                              <ArrowUpDown className="h-3 w-3 opacity-60" />
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#2e3033]">
                      {filteredRows.map((row, rIdx) => (
                        <tr
                          key={`row-${rIdx}`}
                          className="hover:bg-slate-50/80 dark:hover:bg-[#1e1f20]/60"
                        >
                          {tableColumns.map((col) => {
                            const val = row[col];
                            const isNum = typeof val === 'number';
                            return (
                              <td
                                key={`${rIdx}-${col}`}
                                className={`px-3 py-2 text-slate-700 dark:text-[#e3e3e3] whitespace-nowrap ${
                                  isNum ? 'font-mono' : ''
                                }`}
                              >
                                {val === null || val === undefined ? '—' : String(val)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="flex h-60 items-center justify-center rounded-xl border border-slate-200 text-xs text-slate-500 dark:border-[#2e3033] dark:text-[#9aa0a6]">
                Unggah CSV, Excel, atau JSON untuk memeriksa tabel data interaktif.
              </div>
            )}
          </div>
        )}

        {tab === 'code' && (
          <div className="space-y-3">
            {codeOrReportContent ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-[#9aa0a6]">
                    {artifact?.code
                      ? `Bahasa: ${artifact.code.language}`
                      : 'Dokumen & Ringkasan Terstruktur'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {artifact?.code ? (
                      <button
                        type="button"
                        onClick={() => handleDownloadCodeOrDoc(codeOrReportContent)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Unduh</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={exportingFormat !== null}
                          onClick={() => handleDownloadDocumentPdf(codeOrReportContent)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{exportingFormat === 'doc-pdf' ? 'Menyiapkan...' : 'Unduh .pdf'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={exportingFormat !== null}
                          onClick={() => handleDownloadDocumentDocx(codeOrReportContent)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{exportingFormat === 'docx' ? 'Menyiapkan...' : 'Unduh .docx'}</span>
                        </button>
                        {embeddedReportTable && (
                          <button
                            type="button"
                            disabled={exportingFormat !== null}
                            onClick={() =>
                              handleDownloadXlsx(
                                embeddedReportTable.columns,
                                embeddedReportTable.rows,
                                artifact?.title
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>{exportingFormat === 'xlsx' ? 'Menyiapkan...' : 'Unduh .xlsx'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadCodeOrDoc(codeOrReportContent)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>.md</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyText(codeOrReportContent)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3c4043] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c] whitespace-nowrap"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#0f9d58]" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {artifact?.code ? (
                  <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-[#f8fafc] p-4 font-mono text-xs leading-relaxed text-[#1f1f1f] dark:border-[#2e3033] dark:bg-[#1b1c1d] dark:text-[#e3e3e3]">
                    <code>{artifact.code.content}</code>
                  </pre>
                ) : (
                  <div className="ilham-prose rounded-xl border border-slate-200 bg-[#f8fafc] p-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {codeOrReportContent}
                    </ReactMarkdown>
                  </div>
                )}
              </>
            ) : (
              <div className="flex h-60 items-center justify-center rounded-xl border border-slate-200 text-xs text-slate-500 dark:border-[#2e3033] dark:text-[#9aa0a6]">
                Belum ada laporan atau blok kode di Panel Canvas.
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
