import type { ChartKind, ChartSpec } from './types';

export const CHART_PALETTE = [
  '#1a73e8',
  '#0f9d58',
  '#e37400',
  '#64748b',
  '#0284c7',
  '#475569',
];

export function formatChartNumber(n: number): string {
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}Jt`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}rb`;
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);
}

export function formatChartValueWithUnit(value: number, unit?: string, exact = false): string {
  const numStr = exact
    ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value)
    : formatChartNumber(value);
  const cleanUnit = unit?.trim() ?? '';
  if (!cleanUnit) return numStr;
  if (/^(rp|idr)$/i.test(cleanUnit)) return `Rp ${numStr}`;
  if (cleanUnit === '%') return `${numStr}%`;
  return `${numStr} ${cleanUnit}`;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncateLabel(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1))}…`;
}

export function buildStandaloneChartSvg(
  spec: ChartSpec,
  activeType: ChartKind
): { svg: string; width: number; height: number } {
  const data = spec.data.slice(0, 14);
  const fontFamily = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const monoFamily = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

  const width = 760;
  const cardPadX = 28;
  const headerTop = 34;
  const titleText = escapeXml(truncateLabel(spec.title || 'Visualisasi Grafik', 62));
  const subtitleRaw = [spec.subtitle, spec.unit ? `(${spec.unit})` : ''].filter(Boolean).join(' ');
  const hasSubtitle = subtitleRaw.trim().length > 0;
  const subtitleText = escapeXml(truncateLabel(subtitleRaw, 84));

  const maxDataVal = Math.max(...data.map((d) => d.value), 0);
  const peakIdx = data.findIndex((d) => d.value === maxDataVal);
  const totalSigned = data.reduce((acc, d) => acc + d.value, 0);
  const avgVal = data.length > 0 ? totalSigned / data.length : 0;
  const kpiY = hasSubtitle ? 78 : 58;
  const kpiText = escapeXml(
    `Total: ${formatChartValueWithUnit(totalSigned, spec.unit)}   ·   Rata-rata: ${formatChartValueWithUnit(avgVal, spec.unit)}   ·   Tertinggi: ${data[peakIdx]?.label ?? '-'} (${formatChartValueWithUnit(maxDataVal, spec.unit)})`
  );
  const chartStartY = kpiY + 26;

  const maxVal = Math.max(maxDataVal * 1.12, 1);
  const minVal = Math.min(0, ...data.map((d) => d.value));
  const range = maxVal - minVal || 1;
  const totalVal = data.reduce((acc, d) => acc + Math.max(0, d.value), 0) || 1;

  if (activeType === 'donut') {
    const cx = 170;
    const cy = chartStartY + 128;
    const radius = 84;
    const strokeWidth = 28;
    const circumference = 2 * Math.PI * radius;

    let cumulativePct = 0;
    const arcsSvg = data
      .map((item, idx) => {
        const pct = Math.max(0, item.value) / totalVal;
        const dashLength = pct * circumference;
        const dashOffset = -cumulativePct * circumference;
        cumulativePct += pct;
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        return `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-dasharray="${dashLength.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
      })
      .join('\n  ');

    const legendX = 330;
    const legendRowH = 26;
    const legendStartY = chartStartY + 22;
    const legendSvg = data
      .map((item, idx) => {
        const y = legendStartY + idx * legendRowH;
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        const share = ((Math.max(0, item.value) / totalVal) * 100).toFixed(1);
        const label = escapeXml(truncateLabel(item.label, 24));
        const valText = escapeXml(
          `${formatChartValueWithUnit(item.value, spec.unit)} (${share}%)`
        );
        return `
  <rect x="${legendX}" y="${y - 10}" width="11" height="11" rx="2.5" fill="${color}" />
  <text x="${legendX + 19}" y="${y}" font-family="${fontFamily}" font-size="12" fill="#334155">${label}</text>
  <text x="${width - cardPadX}" y="${y}" text-anchor="end" font-family="${monoFamily}" font-size="12" fill="#475569">${valText}</text>`;
      })
      .join('');

    const contentBottom = Math.max(
      cy + radius + strokeWidth / 2 + 24,
      legendStartY + data.length * legendRowH + 16
    );
    const footerY = contentBottom + 18;
    const height = footerY + 26;
    const leftFooter = escapeXml(spec.xLabel ? `Kategori: ${spec.xLabel}` : 'IlhamGPT Canvas');
    const rightFooter = escapeXml(`${data.length} segmen data`);

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect x="0" y="0" width="${width}" height="${height}" rx="16" fill="#ffffff" />
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="16" fill="none" stroke="#e2e8f0" />
  <text x="${cardPadX}" y="${headerTop}" font-family="${fontFamily}" font-size="18" font-weight="600" fill="#1f1f1f">${titleText}</text>
  ${hasSubtitle ? `<text x="${cardPadX}" y="${headerTop + 21}" font-family="${fontFamily}" font-size="12.5" fill="#64748b">${subtitleText}</text>` : ''}
  <text x="${cardPadX}" y="${kpiY}" font-family="${monoFamily}" font-size="11.5" fill="#475569">${kpiText}</text>
  ${arcsSvg}
  <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-family="${fontFamily}" font-size="19" font-weight="600" fill="#1f1f1f">${escapeXml(formatChartNumber(totalVal))}</text>
  <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-family="${fontFamily}" font-size="11.5" fill="#64748b">Total Keseluruhan</text>
  ${legendSvg}
  <line x1="${cardPadX}" y1="${contentBottom}" x2="${width - cardPadX}" y2="${contentBottom}" stroke="#e2e8f0" stroke-width="1" />
  <text x="${cardPadX}" y="${footerY}" font-family="${fontFamily}" font-size="12" fill="#64748b">${leftFooter}</text>
  <text x="${width - cardPadX}" y="${footerY}" text-anchor="end" font-family="${monoFamily}" font-size="12" font-weight="500" fill="#1f1f1f">${rightFooter}</text>
</svg>`;

    return { svg, width, height };
  }

  // Bar, Line, or Area chart
  const hasLongLabels = data.length > 6 || data.some((d) => d.label.length > 10);
  const padLeft = 76;
  const padRight = 28;
  const plotTop = chartStartY + 18;
  const plotH = 240;
  const plotW = width - padLeft - padRight;
  const axisLabelY = plotTop + plotH + 18;
  const footerLineY = axisLabelY + (hasLongLabels ? 44 : 22);
  const footerTextY = footerLineY + 22;
  const height = footerTextY + 18;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + range * t);
  const getY = (val: number) => plotTop + plotH - ((val - minVal) / range) * plotH;
  const getX = (idx: number) =>
    data.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (data.length - 1)) * plotW;

  const gridSvg = yTicks
    .map((tick, idx) => {
      const y = getY(tick);
      const dash = idx === 0 ? '' : ' stroke-dasharray="4 4"';
      return `<line x1="${padLeft}" x2="${width - padRight}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"${dash} />
  <text x="${padLeft - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${monoFamily}" font-size="11" fill="#64748b">${escapeXml(formatChartNumber(tick))}</text>`;
    })
    .join('\n  ');

  const avgLineY = getY(avgVal);
  const avgLineSvg =
    data.length >= 3 && avgLineY >= plotTop && avgLineY <= plotTop + plotH
      ? `<line x1="${padLeft}" x2="${width - padRight}" y1="${avgLineY.toFixed(1)}" y2="${avgLineY.toFixed(1)}" stroke="#e37400" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="5 4" />`
      : '';

  let seriesSvg = '';
  if (activeType === 'bar') {
    const slotW = plotW / Math.max(1, data.length);
    const barW = Math.min(46, Math.max(16, slotW * 0.58));
    const yZero = getY(0);

    seriesSvg = data
      .map((item, idx) => {
        const x = padLeft + idx * slotW + (slotW - barW) / 2;
        const yVal = getY(item.value);
        const barH = Math.max(2, Math.abs(yZero - yVal));
        const barY = Math.min(yZero, yVal);
        const labelX = x + barW / 2;
        const isPeak = idx === peakIdx && data.length > 2;
        const fill = isPeak ? '#0f9d58' : '#1a73e8';
        const xLabel = escapeXml(truncateLabel(item.label, 16));
        const rotateAttr = hasLongLabels
          ? ` text-anchor="end" transform="rotate(-26 ${labelX.toFixed(1)} ${axisLabelY})"`
          : ` text-anchor="middle"`;
        const valLabelSvg =
          data.length <= 12
            ? `\n  <text x="${labelX.toFixed(1)}" y="${Math.max(plotTop - 6, barY - 6).toFixed(1)}" text-anchor="middle" font-family="${monoFamily}" font-size="10.5" font-weight="600" fill="${isPeak ? '#0f9d58' : '#475569'}">${escapeXml(formatChartNumber(item.value))}</text>`
            : '';

        return `<rect x="${x.toFixed(1)}" y="${barY.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="5" fill="${fill}" />${valLabelSvg}
  <text x="${labelX.toFixed(1)}" y="${axisLabelY}"${rotateAttr} font-family="${fontFamily}" font-size="11" fill="#475569">${xLabel}</text>`;
      })
      .join('\n  ');
  } else {
    const areaPath =
      activeType === 'area' && data.length > 1
        ? `<path d="M ${getX(0).toFixed(1)} ${getY(0).toFixed(1)} ${data
            .map((d, i) => `L ${getX(i).toFixed(1)} ${getY(d.value).toFixed(1)}`)
            .join(' ')} L ${getX(data.length - 1).toFixed(1)} ${getY(0).toFixed(1)} Z" fill="#1a73e8" fill-opacity="0.16" />`
        : '';

    const linePath =
      data.length > 1
        ? `<path d="${data
            .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.value).toFixed(1)}`)
            .join(' ')}" fill="none" stroke="#1a73e8" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" />`
        : '';

    const pointsSvg = data
      .map((item, idx) => {
        const cx = getX(idx);
        const cy = getY(item.value);
        const isPeak = idx === peakIdx && data.length > 2;
        const showLabel = data.length <= 10 || idx % 2 === 0;
        const rotateAttr = hasLongLabels
          ? ` text-anchor="end" transform="rotate(-26 ${cx.toFixed(1)} ${axisLabelY})"`
          : ` text-anchor="middle"`;
        const labelSvg = showLabel
          ? `\n  <text x="${cx.toFixed(1)}" y="${axisLabelY}"${rotateAttr} font-family="${fontFamily}" font-size="11" fill="#475569">${escapeXml(truncateLabel(item.label, 14))}</text>`
          : '';
        const valSvg =
          data.length <= 10 || isPeak
            ? `\n  <text x="${cx.toFixed(1)}" y="${Math.max(plotTop - 6, cy - 10).toFixed(1)}" text-anchor="middle" font-family="${monoFamily}" font-size="10.5" font-weight="600" fill="${isPeak ? '#0f9d58' : '#475569'}">${escapeXml(formatChartNumber(item.value))}</text>`
            : '';
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${isPeak ? '5.5' : '4.5'}" fill="${isPeak ? '#0f9d58' : '#1a73e8'}" stroke="#ffffff" stroke-width="2" />${valSvg}${labelSvg}`;
      })
      .join('\n  ');

    seriesSvg = [areaPath, linePath, pointsSvg].filter(Boolean).join('\n  ');
  }

  const leftFooter = escapeXml(
    spec.xLabel ? `Sumbu: ${spec.xLabel}` : 'Visualisasi Data IlhamGPT'
  );
  const rightFooter = escapeXml(`${data.length} titik data`);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect x="0" y="0" width="${width}" height="${height}" rx="16" fill="#ffffff" />
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="16" fill="none" stroke="#e2e8f0" />
  <text x="${cardPadX}" y="${headerTop}" font-family="${fontFamily}" font-size="18" font-weight="600" fill="#1f1f1f">${titleText}</text>
  ${hasSubtitle ? `<text x="${cardPadX}" y="${headerTop + 21}" font-family="${fontFamily}" font-size="12.5" fill="#64748b">${subtitleText}</text>` : ''}
  <text x="${cardPadX}" y="${kpiY}" font-family="${monoFamily}" font-size="11.5" fill="#475569">${kpiText}</text>
  ${gridSvg}
  ${avgLineSvg}
  ${seriesSvg}
  <line x1="${cardPadX}" y1="${footerLineY}" x2="${width - cardPadX}" y2="${footerLineY}" stroke="#e2e8f0" stroke-width="1" />
  <text x="${cardPadX}" y="${footerTextY}" font-family="${fontFamily}" font-size="12" fill="#64748b">${leftFooter}</text>
  <text x="${width - cardPadX}" y="${footerTextY}" text-anchor="end" font-family="${monoFamily}" font-size="12" font-weight="500" fill="#1f1f1f">${rightFooter}</text>
</svg>`;

  return { svg, width, height };
}

export async function renderChartToPngBlob(
  spec: ChartSpec,
  activeType: ChartKind,
  scale = 3
): Promise<Blob> {
  const { svg, width, height } = buildStandaloneChartSvg(spec, activeType);
  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Gagal merender gambar grafik ke PNG.'));
    image.src = encoded;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Konteks Canvas 2D tidak tersedia di browser.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal menghasilkan file PNG grafik.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1.0
    );
  });
}
