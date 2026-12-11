import type { CanvasArtifact, ChartKind } from './types';

export interface ParsedAssistantResponse {
  displayMarkdown: string;
  canvas?: CanvasArtifact;
}

const CANVAS_FENCE_REGEX = /```ilham-canvas\s*\n([\s\S]*?)```/i;

function isValidChartKind(val: unknown): val is ChartKind {
  return val === 'bar' || val === 'line' || val === 'area' || val === 'donut';
}

export function parseCanvasFromMarkdown(rawText: string): ParsedAssistantResponse {
  const match = rawText.match(CANVAS_FENCE_REGEX);
  if (!match) {
    return { displayMarkdown: rawText.trim() };
  }

  const displayMarkdown = rawText.replace(CANVAS_FENCE_REGEX, '').trim();
  const jsonBody = match[1].trim();

  try {
    const parsed = JSON.parse(jsonBody) as Record<string, unknown>;
    const kind = parsed.kind;

    if (kind === 'chart' && parsed.chart && typeof parsed.chart === 'object') {
      const c = parsed.chart as Record<string, unknown>;
      const rawData = Array.isArray(c.data) ? c.data : [];
      const cleanData = rawData
        .filter((d) => d && typeof d === 'object')
        .map((d) => {
          const item = d as Record<string, unknown>;
          return {
            label: String(item.label ?? ''),
            value: Number(item.value ?? 0),
          };
        })
        .filter((d) => d.label && Number.isFinite(d.value));

      const rawQuery =
        c.datasetQuery && typeof c.datasetQuery === 'object'
          ? (c.datasetQuery as Record<string, unknown>)
          : null;
      const datasetQuery = rawQuery
        ? {
            dateFrom: typeof rawQuery.dateFrom === 'string' ? rawQuery.dateFrom.trim() : undefined,
            dateTo: typeof rawQuery.dateTo === 'string' ? rawQuery.dateTo.trim() : undefined,
            weekNumber:
              typeof rawQuery.weekNumber === 'number' && Number.isFinite(rawQuery.weekNumber)
                ? rawQuery.weekNumber
                : undefined,
            lastNDays:
              typeof rawQuery.lastNDays === 'number' && Number.isFinite(rawQuery.lastNDays)
                ? rawQuery.lastNDays
                : undefined,
            firstNDays:
              typeof rawQuery.firstNDays === 'number' && Number.isFinite(rawQuery.firstNDays)
                ? rawQuery.firstNDays
                : undefined,
            filterColumn:
              typeof rawQuery.filterColumn === 'string' ? rawQuery.filterColumn.trim() : undefined,
            filterValue:
              typeof rawQuery.filterValue === 'string' ? rawQuery.filterValue.trim() : undefined,
            granularity:
              rawQuery.granularity === 'day' ||
              rawQuery.granularity === 'week' ||
              rawQuery.granularity === 'month'
                ? (rawQuery.granularity as 'day' | 'week' | 'month')
                : undefined,
          }
        : undefined;

      if (cleanData.length > 0 || datasetQuery) {
        return {
          displayMarkdown,
          canvas: {
            id: `canvas_${Date.now()}`,
            kind: 'chart',
            title: String(parsed.title ?? c.title ?? 'Visualisasi Data'),
            summary: parsed.summary ? String(parsed.summary) : undefined,
            chart: {
              title: String(c.title ?? parsed.title ?? 'Grafik Analisis'),
              subtitle: c.subtitle ? String(c.subtitle) : undefined,
              chartType: isValidChartKind(c.chartType) ? c.chartType : 'bar',
              xLabel: c.xLabel ? String(c.xLabel) : undefined,
              yLabel: c.yLabel ? String(c.yLabel) : undefined,
              unit: c.unit ? String(c.unit) : undefined,
              data: cleanData,
              datasetQuery,
            },
          },
        };
      }
    }

    if (kind === 'table' && parsed.table && typeof parsed.table === 'object') {
      const tbl = parsed.table as Record<string, unknown>;
      const rawRows = Array.isArray(tbl.rows)
        ? tbl.rows.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        : [];
      const rawCols = Array.isArray(tbl.columns)
        ? tbl.columns.map((c) => String(c)).filter(Boolean)
        : rawRows.length > 0
          ? Object.keys(rawRows[0])
          : [];

      if (rawCols.length > 0) {
        return {
          displayMarkdown,
          canvas: {
            id: `canvas_${Date.now()}`,
            kind: 'table',
            title: String(parsed.title ?? 'Tabel Dokumen'),
            summary: parsed.summary ? String(parsed.summary) : undefined,
            table: {
              columns: rawCols,
              rows: rawRows.slice(0, 500),
            },
          },
        };
      }
    }

    if (kind === 'table_transform' && parsed.transform && typeof parsed.transform === 'object') {
      const tr = parsed.transform as Record<string, unknown>;
      const sortRaw =
        tr.sortBy && typeof tr.sortBy === 'object'
          ? (tr.sortBy as Record<string, unknown>)
          : null;
      const filterRaw =
        tr.filterContains && typeof tr.filterContains === 'object'
          ? (tr.filterContains as Record<string, unknown>)
          : null;
      return {
        displayMarkdown,
        canvas: {
          id: `canvas_${Date.now()}`,
          kind: 'table_transform',
          title: String(parsed.title ?? 'Data Dirapikan'),
          summary: parsed.summary ? String(parsed.summary) : undefined,
          tableTransform: {
            trimWhitespace: tr.trimWhitespace !== false,
            dropEmptyRows: tr.dropEmptyRows !== false,
            dedupe: Boolean(tr.dedupe),
            sortBy:
              sortRaw && typeof sortRaw.column === 'string' && sortRaw.column.trim()
                ? {
                    column: sortRaw.column.trim(),
                    direction: sortRaw.direction === 'desc' ? 'desc' : 'asc',
                  }
                : undefined,
            filterContains:
              filterRaw &&
              typeof filterRaw.column === 'string' &&
              typeof filterRaw.value === 'string'
                ? {
                    column: filterRaw.column.trim(),
                    value: filterRaw.value,
                  }
                : undefined,
          },
        },
      };
    }

    if (kind === 'code' && parsed.code && typeof parsed.code === 'object') {
      const codeObj = parsed.code as Record<string, unknown>;
      return {
        displayMarkdown,
        canvas: {
          id: `canvas_${Date.now()}`,
          kind: 'code',
          title: String(parsed.title ?? 'Cuplikan Kode'),
          summary: parsed.summary ? String(parsed.summary) : undefined,
          code: {
            language: String(codeObj.language ?? 'typescript'),
            content: String(codeObj.content ?? ''),
          },
        },
      };
    }

    if (kind === 'report' && typeof parsed.reportMarkdown === 'string') {
      return {
        displayMarkdown,
        canvas: {
          id: `canvas_${Date.now()}`,
          kind: 'report',
          title: String(parsed.title ?? 'Dokumen IlhamGPT'),
          summary: parsed.summary ? String(parsed.summary) : undefined,
          reportMarkdown: parsed.reportMarkdown,
        },
      };
    }
  } catch {
    // If streaming hasn't closed the JSON block yet or JSON is malformed, fall back cleanly
  }

  return { displayMarkdown };
}
