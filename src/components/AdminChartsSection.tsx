'use client';

import { BarChart3, PieChart } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AdminChartsData, AdminTimeRange, DonutSlice } from '@/lib/admin-analytics';

interface AdminChartsSectionProps {
  charts: AdminChartsData;
  selectedRange: AdminTimeRange;
  onChangeRange: (range: AdminTimeRange) => void;
  isSyncing: boolean;
}

const RANGE_OPTIONS: Array<{ id: AdminTimeRange; label: string }> = [
  { id: 'today', label: 'Hari Ini' },
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: 'all', label: 'Keseluruhan' },
];

type BarSeriesFilter = 'both' | 'visits' | 'chats';
type DonutMode = 'auth' | 'device';

function AnimatedDonutSvg({
  slices,
  hoveredId,
  onHoverSlice,
}: {
  slices: DonutSlice[];
  hoveredId: string | null;
  onHoverSlice: (id: string | null) => void;
}) {
  const [revealProgress, setRevealProgress] = useState(0);
  const total = slices.reduce((sum, s) => sum + s.value, 0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setRevealProgress(1));
    return () => cancelAnimationFrame(id);
  }, [slices]);

  const size = 196;
  const strokeWidth = 26;
  const center = size / 2;
  const radius = center - strokeWidth / 2 - 4;
  const circumference = 2 * Math.PI * radius;

  let cumulativeFraction = 0;
  const segments = slices.map((slice) => {
    const fraction = total > 0 ? slice.value / total : 0;
    const dashLength = fraction * circumference * revealProgress;
    const dashOffset = -cumulativeFraction * circumference * revealProgress;
    cumulativeFraction += fraction;
    return {
      ...slice,
      fraction,
      dashLength,
      dashOffset,
    };
  });

  const activeSlice = hoveredId ? segments.find((s) => s.id === hoveredId) ?? null : null;

  return (
    <div className="relative flex items-center justify-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-48 w-48 -rotate-90 select-none"
        role="img"
        aria-label="Grafik donat komposisi pengunjung"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100 dark:text-[#282a2c]"
        />
        {total > 0 &&
          segments.map((seg) =>
            seg.value > 0 ? (
              <circle
                key={seg.id}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={hoveredId === seg.id ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${seg.dashLength} ${circumference}`}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="butt"
                onMouseEnter={() => onHoverSlice(seg.id)}
                onMouseLeave={() => onHoverSlice(null)}
                className="cursor-pointer transition-all duration-700 ease-out"
                style={{
                  opacity: hoveredId && hoveredId !== seg.id ? 0.55 : 1,
                }}
              />
            ) : null
          )}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
        <span className="font-display text-2xl font-semibold tabular-nums text-[#1f1f1f] dark:text-[#e3e3e3]">
          {activeSlice ? activeSlice.value : total}
        </span>
        <span className="mt-0.5 max-w-[110px] truncate text-[11px] font-medium text-slate-500 dark:text-[#9aa0a6]">
          {activeSlice ? activeSlice.label : 'Total Pengunjung'}
        </span>
      </div>
    </div>
  );
}

export function AdminChartsSection({
  charts,
  selectedRange,
  onChangeRange,
  isSyncing,
}: AdminChartsSectionProps) {
  const [barFilter, setBarFilter] = useState<BarSeriesFilter>('both');
  const [donutMode, setDonutMode] = useState<DonutMode>('auth');
  const [hoveredBucketKey, setHoveredBucketKey] = useState<string | null>(null);
  const [hoveredDonutId, setHoveredDonutId] = useState<string | null>(null);
  const [barsAnimated, setBarsAnimated] = useState(false);

  useEffect(() => {
    setBarsAnimated(false);
    const raf = requestAnimationFrame(() => setBarsAnimated(true));
    return () => cancelAnimationFrame(raf);
  }, [charts.range, charts.series.length]);

  const maxBucketValue = useMemo(() => {
    let maxVal = 1;
    for (const point of charts.series) {
      if (barFilter === 'both') {
        maxVal = Math.max(maxVal, point.visits, point.chats);
      } else if (barFilter === 'visits') {
        maxVal = Math.max(maxVal, point.visits);
      } else {
        maxVal = Math.max(maxVal, point.chats);
      }
    }
    return maxVal;
  }, [charts.series, barFilter]);

  const activeDonutSlices =
    donutMode === 'auth' ? charts.authBreakdown : charts.deviceBreakdown;

  const donutTotal = activeDonutSlices.reduce((sum, s) => sum + s.value, 0);
  const hoveredBucket = hoveredBucketKey
    ? charts.series.find((b) => b.key === hoveredBucketKey) ?? null
    : null;

  return (
    <section
      aria-label="Grafik aktivitas dan komposisi pengunjung"
      className="space-y-4"
    >
      {/* Unified Time Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#f8fafc] p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e3033] dark:bg-[#1e1f20]">
        <div>
          <h2 className="font-display text-base font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
            Grafik Real-Time ({charts.rangeLabel})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-[#9aa0a6]">
            {charts.totalVisitsInRange} kunjungan · {charts.totalChatsInRange} chat · {charts.uniqueVisitorsInRange} pengunjung dalam rentang ini
            {isSyncing ? ' · Menyinkronkan...' : ''}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Sortir grafik berdasarkan waktu"
          className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-[#131314]"
        >
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={selectedRange === opt.id}
              onClick={() => onChangeRange(opt.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedRange === opt.id
                  ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                  : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Side-by-Side Animated Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Bar Chart (7/12 width on desktop) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-[#2e3033] dark:bg-[#1e1f20]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
              <h3 className="font-display text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                Grafik Batang Kunjungan & Chat
              </h3>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#131314]">
              {(
                [
                  { id: 'both', label: 'Semua' },
                  { id: 'visits', label: 'Kunjungan' },
                  { id: 'chats', label: 'Chat' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBarFilter(item.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    barFilter === item.id
                      ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                      : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Hover Readout / Legend */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#9aa0a6]">
            <div className="flex items-center gap-4">
              {barFilter !== 'chats' && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#1a73e8]" aria-hidden="true" />
                  <span>Kunjungan</span>
                </span>
              )}
              {barFilter !== 'visits' && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#10b981]" aria-hidden="true" />
                  <span>Aktivitas Chat</span>
                </span>
              )}
            </div>

            <div className="min-h-[18px] font-mono text-[11px] tabular-nums text-[#1f1f1f] dark:text-[#e3e3e3]">
              {hoveredBucket
                ? `${hoveredBucket.label}: ${hoveredBucket.visits} kunjungan · ${hoveredBucket.chats} chat`
                : `Puncak skala: ${maxBucketValue}`}
            </div>
          </div>

          {/* Animated Bars Canvas */}
          {charts.series.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-slate-500 dark:text-[#9aa0a6]">
              Belum ada aktivitas pada rentang waktu ini.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto pb-1">
              <div
                className="flex h-52 items-end gap-1.5 border-b border-slate-200 px-1 pt-4 dark:border-[#2e3033]"
                style={{
                  minWidth: charts.series.length > 14 ? `${charts.series.length * 30}px` : '100%',
                }}
              >
                {charts.series.map((bucket) => {
                  const visitHeightPct =
                    bucket.visits > 0
                      ? Math.max(8, Math.round((bucket.visits / maxBucketValue) * 100))
                      : 0;
                  const chatHeightPct =
                    bucket.chats > 0
                      ? Math.max(8, Math.round((bucket.chats / maxBucketValue) * 100))
                      : 0;
                  const isHovered = hoveredBucketKey === bucket.key;

                  return (
                    <div
                      key={bucket.key}
                      onMouseEnter={() => setHoveredBucketKey(bucket.key)}
                      onMouseLeave={() => setHoveredBucketKey(null)}
                      onClick={() => setHoveredBucketKey(bucket.key)}
                      className={`group flex h-full min-w-[22px] flex-1 cursor-pointer flex-col items-center justify-end gap-1.5 rounded-t-md px-0.5 transition-colors ${
                        isHovered ? 'bg-slate-100/80 dark:bg-[#282a2c]/60' : ''
                      }`}
                    >
                      <div className="flex h-full w-full items-end justify-center gap-1 pb-0.5">
                        {barFilter !== 'chats' && (
                          <div
                            className="w-full max-w-[14px] rounded-t-sm bg-[#1a73e8] transition-all duration-500 ease-out dark:bg-[#8ab4f8]"
                            style={{
                              height: barsAnimated ? `${visitHeightPct}%` : '0%',
                              minHeight: barsAnimated && bucket.visits > 0 ? '4px' : '0px',
                            }}
                            title={`${bucket.label}: ${bucket.visits} kunjungan`}
                          />
                        )}
                        {barFilter !== 'visits' && (
                          <div
                            className="w-full max-w-[14px] rounded-t-sm bg-[#10b981] transition-all duration-500 ease-out dark:bg-emerald-400"
                            style={{
                              height: barsAnimated ? `${chatHeightPct}%` : '0%',
                              minHeight: barsAnimated && bucket.chats > 0 ? '4px' : '0px',
                            }}
                            title={`${bucket.label}: ${bucket.chats} chat`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* X-Axis Labels */}
              <div
                className="mt-2 flex items-center gap-1.5 px-1"
                style={{
                  minWidth: charts.series.length > 14 ? `${charts.series.length * 30}px` : '100%',
                }}
              >
                {charts.series.map((bucket, idx) => {
                  const dense = charts.series.length > 12;
                  const showLabel =
                    !dense ||
                    idx === 0 ||
                    idx === charts.series.length - 1 ||
                    idx % Math.ceil(charts.series.length / 8) === 0;

                  return (
                    <div
                      key={bucket.key}
                      className="min-w-[22px] flex-1 truncate text-center font-mono text-[10px] text-slate-500 tabular-nums dark:text-[#9aa0a6]"
                    >
                      {showLabel ? bucket.label : ''}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Donut Chart (5/12 width on desktop) */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-[#2e3033] dark:bg-[#1e1f20]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
              <h3 className="font-display text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                Grafik Donat Komposisi
              </h3>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#131314]">
              <button
                type="button"
                onClick={() => {
                  setDonutMode('auth');
                  setHoveredDonutId(null);
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  donutMode === 'auth'
                    ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                    : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
                }`}
              >
                Status Akun
              </button>
              <button
                type="button"
                onClick={() => {
                  setDonutMode('device');
                  setHoveredDonutId(null);
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  donutMode === 'device'
                    ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#282a2c] dark:text-[#e3e3e3]'
                    : 'text-slate-600 hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-[#e3e3e3]'
                }`}
              >
                Perangkat
              </button>
            </div>
          </div>

          <div className="my-4 flex items-center justify-center">
            <AnimatedDonutSvg
              slices={activeDonutSlices}
              hoveredId={hoveredDonutId}
              onHoverSlice={setHoveredDonutId}
            />
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-[#2e3033]">
            {activeDonutSlices.map((slice) => {
              const pct =
                donutTotal > 0 ? Math.round((slice.value / donutTotal) * 100) : 0;
              return (
                <button
                  key={slice.id}
                  type="button"
                  onMouseEnter={() => setHoveredDonutId(slice.id)}
                  onMouseLeave={() => setHoveredDonutId(null)}
                  onClick={() =>
                    setHoveredDonutId((prev) => (prev === slice.id ? null : slice.id))
                  }
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-xs transition-colors ${
                    hoveredDonutId === slice.id
                      ? 'bg-slate-100 dark:bg-[#282a2c]'
                      : 'hover:bg-slate-50 dark:hover:bg-[#282a2c]/60'
                  }`}
                >
                  <span className="flex items-center gap-2 text-[#1f1f1f] dark:text-[#e3e3e3]">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden="true"
                    />
                    <span>{slice.label}</span>
                  </span>
                  <span className="font-mono font-medium tabular-nums text-slate-600 dark:text-[#c4c7c5]">
                    {slice.value} ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
