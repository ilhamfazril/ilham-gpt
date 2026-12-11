'use client';

import { useId, useState } from 'react';
import { CHART_PALETTE, formatChartNumber } from '@/lib/chart-export';
import type { ChartKind, ChartSpec } from '@/lib/types';

interface ChartRendererProps {
  spec: ChartSpec;
  overrideType?: ChartKind;
  svgId?: string;
}

const PALETTE = CHART_PALETTE;
const formatNumber = formatChartNumber;

function formatExactNumber(n: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);
}

export function ChartRenderer({ spec, overrideType, svgId }: ChartRendererProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const uid = useId().replace(/:/g, '');
  const activeType = overrideType ?? spec.chartType;
  const data = spec.data.slice(0, 14);

  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 text-sm text-slate-500 dark:border-[#2e3033] dark:text-[#9aa0a6]">
        Tidak ada titik data numerik untuk divisualisasikan.
      </div>
    );
  }

  const maxDataVal = Math.max(...data.map((d) => d.value));
  const minDataVal = Math.min(...data.map((d) => d.value));
  const peakIdx = data.findIndex((d) => d.value === maxDataVal);
  const sumPositive = data.reduce((acc, d) => acc + Math.max(0, d.value), 0);
  const totalSigned = data.reduce((acc, d) => acc + d.value, 0);
  const avgVal = totalSigned / data.length;
  const totalVal = sumPositive || 1;
  const unitSuffix = spec.unit ? ` ${spec.unit}` : '';

  const maxVal = Math.max(maxDataVal * 1.12, 1);
  const minVal = Math.min(0, minDataVal);
  const range = maxVal - minVal || 1;

  const summaryBar = (
    <div className="grid grid-cols-3 gap-3 border-b border-slate-200/80 pb-3 text-xs dark:border-[#2e3033]">
      <div className="min-w-0">
        <p className="text-[11px] text-slate-500 dark:text-[#9aa0a6]">Total</p>
        <p className="mt-0.5 truncate font-mono text-sm font-semibold text-[#1f1f1f] tabular-nums dark:text-[#e3e3e3]">
          {formatNumber(totalSigned)}
          {unitSuffix}
        </p>
      </div>
      <div className="min-w-0">
        <p className="text-[11px] text-slate-500 dark:text-[#9aa0a6]">Rata-rata</p>
        <p className="mt-0.5 truncate font-mono text-sm font-semibold text-[#1f1f1f] tabular-nums dark:text-[#e3e3e3]">
          {formatNumber(avgVal)}
          {unitSuffix}
        </p>
      </div>
      <div className="min-w-0">
        <p className="text-[11px] text-slate-500 dark:text-[#9aa0a6]">Tertinggi</p>
        <p
          className="mt-0.5 truncate font-mono text-sm font-semibold text-[#0f9d58] tabular-nums dark:text-[#34d399]"
          title={`${data[peakIdx]?.label}: ${formatExactNumber(maxDataVal)}${unitSuffix}`}
        >
          {data[peakIdx]?.label} ({formatNumber(maxDataVal)})
        </p>
      </div>
    </div>
  );

  if (activeType === 'donut') {
    const cx = 135;
    const cy = 125;
    const radius = 84;
    const strokeWidth = 30;
    const circumference = 2 * Math.PI * radius;
    let cumulativePct = 0;

    return (
      <div className="space-y-4">
        {summaryBar}
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          <svg
            id={svgId}
            viewBox="0 0 270 250"
            className="h-56 w-60 shrink-0"
            role="img"
            aria-label={spec.title}
          >
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              className="stroke-slate-200/70 dark:stroke-[#2e3033]"
              strokeWidth={strokeWidth}
            />
            {data.map((item, idx) => {
              const pct = Math.max(0, item.value) / totalVal;
              const gap = data.length > 1 ? 2 : 0;
              const dashLength = Math.max(0, pct * circumference - gap);
              const dashOffset = -cumulativePct * circumference;
              cumulativePct += pct;
              const isHovered = hoveredIdx === idx;
              return (
                <circle
                  key={`${item.label}-${idx}`}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={PALETTE[idx % PALETTE.length]}
                  strokeWidth={isHovered ? strokeWidth + 6 : strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                  className="cursor-pointer transition-all duration-150"
                />
              );
            })}
            <text
              x={cx}
              y={cy - 6}
              textAnchor="middle"
              className="fill-[#1f1f1f] font-mono text-lg font-semibold tabular-nums dark:fill-[#e3e3e3]"
            >
              {hoveredIdx !== null
                ? formatNumber(data[hoveredIdx].value)
                : formatNumber(totalVal)}
            </text>
            <text
              x={cx}
              y={cy + 14}
              textAnchor="middle"
              className="fill-slate-500 text-[11px] dark:fill-[#9aa0a6]"
            >
              {hoveredIdx !== null
                ? `${data[hoveredIdx].label.slice(0, 16)} (${((Math.max(0, data[hoveredIdx].value) / totalVal) * 100).toFixed(1)}%)`
                : 'Total Keseluruhan'}
            </text>
          </svg>

          <div className="w-full space-y-2">
            {data.map((item, idx) => {
              const pct = (Math.max(0, item.value) / totalVal) * 100;
              const share = pct.toFixed(1);
              return (
                <button
                  key={`${item.label}-legend-${idx}`}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                  className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                    hoveredIdx === idx ? 'bg-slate-100 dark:bg-[#282a2c]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                      />
                      <span className="truncate font-medium text-slate-700 dark:text-[#e3e3e3]">
                        {item.label}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-slate-600 dark:text-[#9aa0a6]">
                      {formatNumber(item.value)}
                      {unitSuffix} ({share}%)
                    </span>
                  </div>
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-[#2e3033]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(2, pct)}%`,
                        backgroundColor: PALETTE[idx % PALETTE.length],
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const hasLongLabels = data.length > 6 || data.some((d) => d.label.length > 10);
  const width = 580;
  const height = hasLongLabels ? 310 : 284;
  const padLeft = 60;
  const padRight = 24;
  const padTop = 32;
  const padBottom = hasLongLabels ? 74 : 48;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + range * t);
  const getY = (val: number) => padTop + plotH - ((val - minVal) / range) * plotH;
  const getX = (idx: number) =>
    data.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (data.length - 1)) * plotW;

  const avgY = getY(avgVal);
  const barGradId = `bar-grad-${uid}`;
  const barPeakGradId = `bar-peak-${uid}`;
  const areaGradId = `area-grad-${uid}`;

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;
  const activeSharePct = activePoint
    ? ((Math.max(0, activePoint.value) / totalVal) * 100).toFixed(1)
    : '0';

  return (
    <div className="space-y-3">
      {summaryBar}

      <div className="relative w-full overflow-hidden">
        {/* Interactive Floating Tooltip */}
        {activePoint && hoveredIdx !== null && (
          <div
            className="pointer-events-none absolute top-1.5 right-2 z-10 max-w-[230px] rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-md backdrop-blur-xs dark:border-[#3c4043] dark:bg-[#131314]/95"
            role="status"
          >
            <p className="truncate font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
              {activePoint.label}
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#1a73e8] tabular-nums dark:text-[#8ab4f8]">
              {formatExactNumber(activePoint.value)}
              {unitSuffix}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums dark:text-[#9aa0a6]">
              Kontribusi {activeSharePct}% dari total
            </p>
          </div>
        )}

        <svg
          id={svgId}
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={spec.title}
        >
          <defs>
            <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1a73e8" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.88" />
            </linearGradient>
            <linearGradient id={barPeakGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f9d58" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1a73e8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1a73e8" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines */}
          {yTicks.map((tick, idx) => {
            const y = getY(tick);
            return (
              <g key={`tick-${idx}`}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-[#2e3033]"
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[10px] dark:fill-[#9aa0a6]"
                >
                  {formatNumber(tick)}
                </text>
              </g>
            );
          })}

          {/* Average benchmark line */}
          {data.length >= 3 && avgY >= padTop && avgY <= padTop + plotH && (
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={avgY}
              y2={avgY}
              stroke="#e37400"
              strokeOpacity="0.55"
              strokeWidth={1.2}
              strokeDasharray="5 4"
            />
          )}

          {activeType === 'bar' &&
            data.map((item, idx) => {
              const slotW = plotW / data.length;
              const barW = Math.min(40, Math.max(14, slotW * 0.62));
              const x = padLeft + idx * slotW + (slotW - barW) / 2;
              const yZero = getY(0);
              const yVal = getY(item.value);
              const barH = Math.max(3, Math.abs(yZero - yVal));
              const barY = Math.min(yZero, yVal);
              const active = hoveredIdx === idx;
              const isPeak = idx === peakIdx && data.length > 2;
              const labelX = x + barW / 2;
              const labelY = height - padBottom + 14;
              const shortLabel =
                item.label.length > 16 ? `${item.label.slice(0, 15)}…` : item.label;

              return (
                <g
                  key={`bar-${idx}`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={padTop}
                    width={barW}
                    height={plotH}
                    fill="transparent"
                  />
                  <rect
                    x={x}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx={5}
                    fill={
                      active
                        ? '#1557b0'
                        : isPeak
                          ? `url(#${barPeakGradId})`
                          : `url(#${barGradId})`
                    }
                    opacity={hoveredIdx !== null && !active ? 0.65 : 1}
                  />
                  {(data.length <= 10 || active || isPeak) && (
                    <text
                      x={labelX}
                      y={Math.max(padTop - 8, barY - 6)}
                      textAnchor="middle"
                      className={`font-mono text-[9.5px] font-medium tabular-nums ${
                        isPeak
                          ? 'fill-[#0f9d58] dark:fill-[#34d399]'
                          : 'fill-slate-600 dark:fill-[#c4c7c5]'
                      }`}
                    >
                      {formatNumber(item.value)}
                    </text>
                  )}
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor={hasLongLabels ? 'end' : 'middle'}
                    transform={
                      hasLongLabels ? `rotate(-28 ${labelX} ${labelY})` : undefined
                    }
                    className={`text-[10px] ${
                      active
                        ? 'fill-[#1a73e8] font-semibold dark:fill-[#8ab4f8]'
                        : 'fill-slate-600 dark:fill-[#9aa0a6]'
                    }`}
                  >
                    {shortLabel}
                  </text>
                </g>
              );
            })}

          {(activeType === 'line' || activeType === 'area') && (
            <>
              {activeType === 'area' && data.length > 1 && (
                <path
                  d={`M ${getX(0)} ${getY(0)} ${data
                    .map((d, i) => `L ${getX(i)} ${getY(d.value)}`)
                    .join(' ')} L ${getX(data.length - 1)} ${getY(0)} Z`}
                  fill={`url(#${areaGradId})`}
                />
              )}
              {data.length > 1 && (
                <path
                  d={data
                    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.value)}`)
                    .join(' ')}
                  fill="none"
                  strokeWidth={2.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="stroke-[#1a73e8] dark:stroke-[#8ab4f8]"
                />
              )}
              {data.map((item, idx) => {
                const cx = getX(idx);
                const cy = getY(item.value);
                const active = hoveredIdx === idx;
                const isPeak = idx === peakIdx && data.length > 2;
                const showXLabel = data.length <= 10 || idx % 2 === 0 || idx === data.length - 1;
                const labelY = height - padBottom + 14;
                const shortLabel =
                  item.label.length > 14 ? `${item.label.slice(0, 13)}…` : item.label;

                return (
                  <g
                    key={`pt-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                    className="cursor-pointer"
                  >
                    <circle cx={cx} cy={cy} r={14} fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={active ? 6.5 : isPeak ? 5.5 : 4}
                      className={
                        isPeak
                          ? 'fill-[#0f9d58] stroke-white stroke-2 dark:fill-[#34d399] dark:stroke-[#1e1f20]'
                          : 'fill-[#1a73e8] stroke-white stroke-2 dark:fill-[#8ab4f8] dark:stroke-[#1e1f20]'
                      }
                    />
                    {(data.length <= 8 || active || isPeak) && (
                      <text
                        x={cx}
                        y={Math.max(padTop - 8, cy - 10)}
                        textAnchor="middle"
                        className={`font-mono text-[9.5px] font-medium tabular-nums ${
                          isPeak
                            ? 'fill-[#0f9d58] dark:fill-[#34d399]'
                            : 'fill-slate-600 dark:fill-[#c4c7c5]'
                        }`}
                      >
                        {formatNumber(item.value)}
                      </text>
                    )}
                    {showXLabel && (
                      <text
                        x={cx}
                        y={labelY}
                        textAnchor={hasLongLabels ? 'end' : 'middle'}
                        transform={
                          hasLongLabels ? `rotate(-28 ${cx} ${labelY})` : undefined
                        }
                        className="text-[10px] fill-slate-600 dark:fill-[#9aa0a6]"
                      >
                        {shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* Footer guidance & benchmark readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs text-slate-600 dark:border-[#2e3033] dark:text-[#9aa0a6]">
        <span>
          {activePoint
            ? `${activePoint.label} · ${activeSharePct}% kontribusi`
            : spec.xLabel
              ? `Sumbu: ${spec.xLabel} · Garis putus oranye: rata-rata`
              : 'Sentuh atau arahkan kursor ke titik data untuk detail'}
        </span>
        <span className="font-mono font-medium text-[#1f1f1f] tabular-nums dark:text-[#e3e3e3]">
          {activePoint
            ? `${formatExactNumber(activePoint.value)}${unitSuffix}`
            : `${data.length} titik data`}
        </span>
      </div>
    </div>
  );
}
