'use client';

import { useState } from 'react';
import type { ChartKind, ChartSpec } from '@/lib/types';

interface ChartRendererProps {
  spec: ChartSpec;
  overrideType?: ChartKind;
  svgId?: string;
}

const PALETTE = [
  '#1a73e8',
  '#0f9d58',
  '#e37400',
  '#64748b',
  '#0284c7',
  '#475569',
];

function formatNumber(n: number): string {
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}Jt`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}rb`;
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);
}

export function ChartRenderer({ spec, overrideType, svgId }: ChartRendererProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const activeType = overrideType ?? spec.chartType;
  const data = spec.data.slice(0, 14);

  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 text-sm text-slate-500 dark:border-[#2e3033] dark:text-[#9aa0a6]">
        Tidak ada titik data numerik untuk divisualisasikan.
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const minVal = Math.min(0, ...data.map((d) => d.value));
  const range = maxVal - minVal || 1;
  const totalVal = data.reduce((acc, d) => acc + Math.max(0, d.value), 0) || 1;

  if (activeType === 'donut') {
    const cx = 135;
    const cy = 125;
    const radius = 84;
    const strokeWidth = 28;
    const circumference = 2 * Math.PI * radius;
    let cumulativePct = 0;

    return (
      <div className="space-y-4">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          <svg
            id={svgId}
            viewBox="0 0 270 250"
            className="h-56 w-60 shrink-0"
            role="img"
            aria-label={spec.title}
          >
            {data.map((item, idx) => {
              const pct = Math.max(0, item.value) / totalVal;
              const dashLength = pct * circumference;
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
                  strokeWidth={isHovered ? strokeWidth + 5 : strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer transition-all duration-150"
                />
              );
            })}
            <text
              x={cx}
              y={cy - 4}
              textAnchor="middle"
              className="fill-[#1f1f1f] text-lg font-semibold dark:fill-[#e3e3e3]"
            >
              {hoveredIdx !== null
                ? formatNumber(data[hoveredIdx].value)
                : formatNumber(totalVal)}
            </text>
            <text
              x={cx}
              y={cy + 16}
              textAnchor="middle"
              className="fill-slate-500 text-[11px] dark:fill-[#9aa0a6]"
            >
              {hoveredIdx !== null
                ? data[hoveredIdx].label.slice(0, 16)
                : 'Total Keseluruhan'}
            </text>
          </svg>

          <div className="w-full space-y-2">
            {data.map((item, idx) => {
              const share = ((Math.max(0, item.value) / totalVal) * 100).toFixed(1);
              return (
                <div
                  key={`${item.label}-legend-${idx}`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                    hoveredIdx === idx
                      ? 'bg-slate-100 dark:bg-[#282a2c]'
                      : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                    />
                    <span className="truncate text-slate-700 dark:text-[#e3e3e3]">
                      {item.label}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-[#9aa0a6] shrink-0">
                    {formatNumber(item.value)} ({share}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const width = 560;
  const height = 280;
  const padLeft = 56;
  const padRight = 20;
  const padTop = 24;
  const padBottom = 52;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + range * t);

  const getY = (val: number) => padTop + plotH - ((val - minVal) / range) * plotH;
  const getX = (idx: number) =>
    data.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (data.length - 1)) * plotW;

  return (
    <div className="space-y-2">
      <div className="relative w-full overflow-hidden">
        <svg
          id={svgId}
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={spec.title}
        >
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

          {activeType === 'bar' &&
            data.map((item, idx) => {
              const slotW = plotW / data.length;
              const barW = Math.min(38, Math.max(12, slotW * 0.62));
              const x = padLeft + idx * slotW + (slotW - barW) / 2;
              const yZero = getY(0);
              const yVal = getY(item.value);
              const barH = Math.max(2, Math.abs(yZero - yVal));
              const barY = Math.min(yZero, yVal);
              const active = hoveredIdx === idx;
              return (
                <g
                  key={`bar-${idx}`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx={4}
                    className={
                      active
                        ? 'fill-[#1557b0] dark:fill-[#aecbfa]'
                        : 'fill-[#1a73e8] dark:fill-[#8ab4f8]'
                    }
                  />
                  <text
                    x={x + barW / 2}
                    y={height - padBottom + 16}
                    textAnchor="middle"
                    className="fill-slate-600 text-[10px] dark:fill-[#9aa0a6]"
                  >
                    {item.label.length > 10
                      ? `${item.label.slice(0, 9)}…`
                      : item.label}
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
                  className="fill-[#1a73e8]/15 dark:fill-[#8ab4f8]/15"
                />
              )}
              {data.length > 1 && (
                <path
                  d={data
                    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.value)}`)
                    .join(' ')}
                  fill="none"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="stroke-[#1a73e8] dark:stroke-[#8ab4f8]"
                />
              )}
              {data.map((item, idx) => {
                const cx = getX(idx);
                const cy = getY(item.value);
                const active = hoveredIdx === idx;
                return (
                  <g
                    key={`pt-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={active ? 6 : 4}
                      className="fill-[#1a73e8] stroke-white stroke-2 dark:fill-[#8ab4f8] dark:stroke-[#1e1f20]"
                    />
                    {(data.length <= 8 || idx % 2 === 0) && (
                      <text
                        x={cx}
                        y={height - padBottom + 16}
                        textAnchor="middle"
                        className="fill-slate-600 text-[10px] dark:fill-[#9aa0a6]"
                      >
                        {item.label.length > 10
                          ? `${item.label.slice(0, 9)}…`
                          : item.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* Interactive value readout footer */}
      <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-xs text-slate-600 dark:border-[#2e3033] dark:text-[#9aa0a6]">
        <span>
          {hoveredIdx !== null
            ? data[hoveredIdx].label
            : spec.xLabel
              ? `Sumbu: ${spec.xLabel}`
              : 'Arahkan kursor ke grafik untuk detail nilai'}
        </span>
        <span className="font-mono font-medium text-[#1f1f1f] tabular-nums dark:text-[#e3e3e3]">
          {hoveredIdx !== null
            ? `${formatNumber(data[hoveredIdx].value)}${spec.unit ? ` ${spec.unit}` : ''}`
            : `${data.length} titik data`}
        </span>
      </div>
    </div>
  );
}
