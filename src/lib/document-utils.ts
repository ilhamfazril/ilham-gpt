import type { TableTransformSpec } from './types';

export type DocumentBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullet'; text: string }
  | { type: 'numbered'; index: string; text: string }
  | { type: 'table'; columns: string[]; rows: string[][] }
  | { type: 'code'; language: string; content: string };

export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .trim();
}

export function sanitizeTextForPdf(text: string): string {
  return stripInlineMarkdown(text)
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/•/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, ' ')
    .replace(/\s+\n/g, '\n')
    .trim();
}

export function parseDocumentBlocks(markdown: string): DocumentBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: DocumentBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed || /^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', language: lang, content: codeLines.join('\n') });
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    // Markdown table: header line + separator line (| --- | --- |)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(lines[i + 1].trim())
    ) {
      const splitRow = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => stripInlineMarkdown(c.trim()));

      const columns = splitRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        const rowCells = splitRow(lines[i]);
        if (rowCells.some(Boolean)) {
          const normalized = columns.map((_, idx) => rowCells[idx] ?? '');
          rows.push(normalized);
        }
        i += 1;
      }
      if (columns.length > 0) {
        blocks.push({ type: 'table', columns, rows });
      }
      continue;
    }

    // Bullet item
    const bulletMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      blocks.push({ type: 'bullet', text: bulletMatch[1].trim() });
      i += 1;
      continue;
    }

    // Numbered item
    const numMatch = /^(\d+)[.)]\s+(.+)$/.exec(trimmed);
    if (numMatch) {
      blocks.push({ type: 'numbered', index: numMatch[1], text: numMatch[2].trim() });
      i += 1;
      continue;
    }

    // Paragraph (join consecutive non-special lines)
    const paraLines = [trimmed.replace(/^>\s?/, '')];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('#') ||
        next.startsWith('```') ||
        /^[-*+]\s+/.test(next) ||
        /^\d+[.)]\s+/.test(next) ||
        (next.includes('|') &&
          i + 1 < lines.length &&
          /^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(lines[i + 1].trim()))
      ) {
        break;
      }
      paraLines.push(next.replace(/^>\s?/, ''));
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

export function extractMarkdownTable(markdown: string): {
  columns: string[];
  rows: Record<string, unknown>[];
} | null {
  const blocks = parseDocumentBlocks(markdown);
  const tableBlock = blocks.find((b) => b.type === 'table');
  if (!tableBlock || tableBlock.type !== 'table' || tableBlock.columns.length === 0) {
    return null;
  }

  const rows = tableBlock.rows.map((cells) => {
    const obj: Record<string, unknown> = {};
    tableBlock.columns.forEach((col, idx) => {
      const val = cells[idx] ?? '';
      const numericCandidate = val.replace(/\s+/g, '');
      const asNum =
        /^-?\d+(\.\d+)?$/.test(numericCandidate) && numericCandidate.length < 15
          ? Number(numericCandidate)
          : NaN;
      obj[col] = Number.isFinite(asNum) ? asNum : val;
    });
    return obj;
  });

  return { columns: tableBlock.columns, rows };
}

export function applyTableTransform(
  columns: string[],
  rows: Record<string, unknown>[],
  spec: TableTransformSpec
): {
  columns: string[];
  rows: Record<string, unknown>[];
  removedCount: number;
} {
  let workingCols = [...columns];
  let workingRows = rows.map((row) => ({ ...row }));
  const initialCount = workingRows.length;

  if (spec.trimWhitespace !== false) {
    workingRows = workingRows.map((row) => {
      const cleaned: Record<string, unknown> = {};
      for (const col of workingCols) {
        const val = row[col];
        cleaned[col] = typeof val === 'string' ? val.trim().replace(/\s+/g, ' ') : val;
      }
      return cleaned;
    });
  }

  if (spec.dropEmptyRows !== false) {
    workingRows = workingRows.filter((row) =>
      workingCols.some((col) => {
        const val = row[col];
        return val !== null && val !== undefined && String(val).trim() !== '';
      })
    );
  }

  if (spec.filterContains?.column && spec.filterContains.value) {
    const targetCol =
      workingCols.find(
        (c) => c.toLowerCase() === spec.filterContains!.column.trim().toLowerCase()
      ) ?? spec.filterContains.column;
    const needle = spec.filterContains.value.trim().toLowerCase();
    workingRows = workingRows.filter((row) =>
      String(row[targetCol] ?? '')
        .toLowerCase()
        .includes(needle)
    );
  }

  if (spec.dedupe) {
    const seen = new Set<string>();
    workingRows = workingRows.filter((row) => {
      const key = JSON.stringify(workingCols.map((c) => String(row[c] ?? '').trim()));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  if (spec.sortBy?.column) {
    const sortCol =
      workingCols.find((c) => c.toLowerCase() === spec.sortBy!.column.trim().toLowerCase()) ??
      spec.sortBy.column;
    const asc = spec.sortBy.direction !== 'desc';
    workingRows.sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      const aEmpty = av === null || av === undefined || String(av).trim() === '';
      const bEmpty = bv === null || bv === undefined || String(bv).trim() === '';
      if (aEmpty && bEmpty) return 0;
      if (aEmpty) return 1;
      if (bEmpty) return -1;

      const an = typeof av === 'number' ? av : Number(String(av).replace(/[,\s]/g, ''));
      const bn = typeof bv === 'number' ? bv : Number(String(bv).replace(/[,\s]/g, ''));
      if (Number.isFinite(an) && Number.isFinite(bn)) {
        return asc ? an - bn : bn - an;
      }
      const cmp = String(av).localeCompare(String(bv), 'id', { numeric: true });
      return asc ? cmp : -cmp;
    });
  }

  if (spec.renameColumns && Object.keys(spec.renameColumns).length > 0) {
    const renameMap = spec.renameColumns;
    workingCols = workingCols.map((c) => renameMap[c] || c);
    workingRows = workingRows.map((row) => {
      const next: Record<string, unknown> = {};
      for (const oldCol of columns) {
        const newCol = renameMap[oldCol] || oldCol;
        next[newCol] = row[oldCol];
      }
      return next;
    });
  }

  return {
    columns: workingCols,
    rows: workingRows,
    removedCount: Math.max(0, initialCount - workingRows.length),
  };
}

export async function extractTextFromDocxArrayBuffer(arrayBuffer: ArrayBuffer): Promise<string> {
  const mammothMod = await import('mammoth');
  const mammothApi =
    (mammothMod as unknown as {
      default?: { extractRawText: (input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }> };
      extractRawText?: (input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
    }).default ??
    (mammothMod as unknown as {
      extractRawText: (input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
    });

  const result = await mammothApi.extractRawText({ arrayBuffer });
  return (result.value || '').replace(/\r\n/g, '\n').trim();
}

export async function buildXlsxBlob(
  sheetName: string,
  columns: string[],
  rows: Record<string, unknown>[]
): Promise<Blob> {
  const XLSX = await import('xlsx');
  const normalizedRows =
    rows.length > 0
      ? rows.map((row) => {
          const ordered: Record<string, unknown> = {};
          for (const col of columns) {
            ordered[col] = row[col] ?? '';
          }
          return ordered;
        })
      : [
          Object.fromEntries(columns.map((col) => [col, ''])),
        ];

  const ws = XLSX.utils.json_to_sheet(normalizedRows, { header: columns });
  ws['!cols'] = columns.map((col) => {
    const maxCell = rows.slice(0, 200).reduce((acc, r) => {
      const len = String(r[col] ?? '').length;
      return Math.max(acc, len);
    }, col.length);
    return { wch: Math.min(48, Math.max(12, maxCell + 3)) };
  });

  const safeSheet =
    sheetName.replace(/[\\/?*[\]:]/g, '').trim().slice(0, 31) || 'Data';
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, safeSheet);

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function parseBoldItalicSegments(text: string): Array<{ text: string; bold?: boolean; italics?: boolean }> {
  const clean = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
  const segments: Array<{ text: string; bold?: boolean; italics?: boolean }> = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;

  for (const match of clean.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      segments.push({ text: clean.slice(lastIndex, idx) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      segments.push({ text: token.slice(1, -1), italics: true });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({ text: token.slice(1, -1) });
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex < clean.length) {
    segments.push({ text: clean.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ text: stripInlineMarkdown(text) }];
}

export async function buildDocxBlob(
  title: string,
  markdown: string,
  tableOverride?: { columns: string[]; rows: Record<string, unknown>[] } | null
): Promise<Blob> {
  const docx = await import('docx');
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = docx;

  const blocks = parseDocumentBlocks(markdown);
  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  if (title.trim()) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: title.trim(),
            bold: true,
            size: 32,
          }),
        ],
      })
    );
  }

  const createTableNode = (columns: string[], stringRows: string[][]) => {
    const headerRow = new TableRow({
      tableHeader: true,
      children: columns.map(
        (col) =>
          new TableCell({
            shading: { type: ShadingType.SOLID, color: 'E8F0FE', fill: 'E8F0FE' },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
              bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
              left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
              right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            },
            children: [
              new Paragraph({
                children: [new TextRun({ text: col, bold: true, size: 20 })],
              }),
            ],
          })
      ),
    });

    const bodyRows = stringRows.map(
      (r) =>
        new TableRow({
          children: columns.map(
            (_, idx) =>
              new TableCell({
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
                  bottom: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
                  left: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
                  right: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
                },
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: r[idx] ?? '', size: 20 })],
                  }),
                ],
              })
          ),
        })
    );

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...bodyRows],
    });
  };

  for (const block of blocks) {
    if (block.type === 'heading') {
      const headingMap = {
        1: HeadingLevel.HEADING_1,
        2: HeadingLevel.HEADING_2,
        3: HeadingLevel.HEADING_3,
      };
      children.push(
        new Paragraph({
          heading: headingMap[block.level],
          spacing: { before: 180, after: 100 },
          children: [new TextRun({ text: stripInlineMarkdown(block.text), bold: true })],
        })
      );
    } else if (block.type === 'bullet') {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 80 },
          children: parseBoldItalicSegments(block.text).map(
            (seg) => new TextRun({ text: seg.text, bold: seg.bold, italics: seg.italics, size: 22 })
          ),
        })
      );
    } else if (block.type === 'numbered') {
      children.push(
        new Paragraph({
          indent: { left: 360 },
          spacing: { after: 80 },
          children: [
            new TextRun({ text: `${block.index}. `, bold: true, size: 22 }),
            ...parseBoldItalicSegments(block.text).map(
              (seg) => new TextRun({ text: seg.text, bold: seg.bold, italics: seg.italics, size: 22 })
            ),
          ],
        })
      );
    } else if (block.type === 'table') {
      children.push(createTableNode(block.columns, block.rows));
      children.push(new Paragraph({ text: '', spacing: { after: 100 } }));
    } else if (block.type === 'code') {
      for (const codeLine of block.content.split('\n')) {
        children.push(
          new Paragraph({
            spacing: { after: 40 },
            children: [new TextRun({ text: codeLine || ' ', font: 'Courier New', size: 19 })],
          })
        );
      }
    } else {
      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { after: 120 },
          children: parseBoldItalicSegments(block.text).map(
            (seg) => new TextRun({ text: seg.text, bold: seg.bold, italics: seg.italics, size: 22 })
          ),
        })
      );
    }
  }

  if (tableOverride && tableOverride.columns.length > 0 && tableOverride.rows.length > 0) {
    const stringRows = tableOverride.rows
      .slice(0, 500)
      .map((r) => tableOverride.columns.map((c) => String(r[c] ?? '')));
    children.push(createTableNode(tableOverride.columns, stringRows));
  }

  const doc = new Document({
    sections: [{ children }],
  });

  return Packer.toBlob(doc);
}

export async function buildPdfBlob(
  title: string,
  markdown: string,
  tableOverride?: { columns: string[]; rows: Record<string, unknown>[] } | null
): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;
  let cursorY = 18;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > pageHeight - 16) {
      doc.addPage();
      cursorY = 18;
    }
  };

  if (title.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(25, 28, 32);
    const titleLines = doc.splitTextToSize(sanitizeTextForPdf(title), maxWidth) as string[];
    ensureSpace(titleLines.length * 7 + 4);
    doc.text(titleLines, margin, cursorY);
    cursorY += titleLines.length * 7 + 4;
  }

  const blocks = parseDocumentBlocks(markdown);

  for (const block of blocks) {
    if (block.type === 'heading') {
      const size = block.level === 1 ? 14 : block.level === 2 ? 12.5 : 11.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(size);
      doc.setTextColor(26, 115, 232);
      const lines = doc.splitTextToSize(sanitizeTextForPdf(block.text), maxWidth) as string[];
      ensureSpace(lines.length * 6 + 4);
      cursorY += 2;
      doc.text(lines, margin, cursorY);
      cursorY += lines.length * 6 + 2;
    } else if (block.type === 'bullet' || block.type === 'numbered') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(35, 38, 42);
      const prefix = block.type === 'bullet' ? '- ' : `${block.index}. `;
      const lines = doc.splitTextToSize(
        prefix + sanitizeTextForPdf(block.text),
        maxWidth - 4
      ) as string[];
      ensureSpace(lines.length * 5.2 + 2);
      doc.text(lines, margin + 3, cursorY);
      cursorY += lines.length * 5.2 + 1.5;
    } else if (block.type === 'table') {
      ensureSpace(20);
      autoTable(doc, {
        startY: cursorY,
        head: [block.columns.map(sanitizeTextForPdf)],
        body: block.rows.map((r) => r.map(sanitizeTextForPdf)),
        margin: { left: margin, right: margin },
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.5 },
        headStyles: { fillColor: [26, 115, 232], textColor: 255, fontStyle: 'bold' },
      });
      const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
      cursorY = (lastTable?.finalY ?? cursorY + 20) + 6;
    } else if (block.type === 'code') {
      doc.setFont('courier', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(40, 44, 52);
      const lines = doc.splitTextToSize(sanitizeTextForPdf(block.content), maxWidth - 4) as string[];
      for (const l of lines) {
        ensureSpace(5);
        doc.text(l, margin + 2, cursorY);
        cursorY += 4.5;
      }
      cursorY += 3;
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(35, 38, 42);
      const lines = doc.splitTextToSize(sanitizeTextForPdf(block.text), maxWidth) as string[];
      ensureSpace(lines.length * 5.2 + 3);
      doc.text(lines, margin, cursorY);
      cursorY += lines.length * 5.2 + 2.5;
    }
  }

  if (tableOverride && tableOverride.columns.length > 0 && tableOverride.rows.length > 0) {
    ensureSpace(22);
    autoTable(doc, {
      startY: cursorY,
      head: [tableOverride.columns.map(sanitizeTextForPdf)],
      body: tableOverride.rows.slice(0, 500).map((row) =>
        tableOverride.columns.map((col) => sanitizeTextForPdf(String(row[col] ?? '')))
      ),
      margin: { left: margin, right: margin },
      styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.2 },
      headStyles: { fillColor: [26, 115, 232], textColor: 255, fontStyle: 'bold' },
    });
  }

  return doc.output('blob');
}
