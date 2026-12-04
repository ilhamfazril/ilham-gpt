import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStandaloneChartSvg, formatChartNumber } from './chart-export';
import type { ChartSpec } from './types';

const SAMPLE_SPEC: ChartSpec = {
  title: 'Grafik Penghasilan Harian & Bonus',
  subtitle: 'Data 1 Minggu Terakhir',
  chartType: 'bar',
  xLabel: 'Hari',
  unit: 'Rp',
  data: [
    { label: 'Senin', value: 180000 },
    { label: 'Selasa', value: 120000 },
    { label: 'Rabu', value: 470000 },
    { label: 'Kamis', value: 410000 },
  ],
};

test('formatChartNumber formats Indonesian scales consistently', () => {
  assert.equal(formatChartNumber(470000), '470.0rb');
  assert.equal(formatChartNumber(2500000), '2.5Jt');
  assert.equal(formatChartNumber(850), '850');
});

test('buildStandaloneChartSvg embeds explicit colors, XML-escaped title, subtitle, and bars without Tailwind class dependencies', () => {
  const { svg, width, height } = buildStandaloneChartSvg(SAMPLE_SPEC, 'bar');
  assert.ok(width > 600 && height > 300);
  assert.equal(svg.includes('xmlns="http://www.w3.org/2000/svg"'), true);
  assert.equal(svg.includes('Grafik Penghasilan Harian &amp; Bonus'), true);
  assert.equal(svg.includes('Data 1 Minggu Terakhir (Rp)'), true);
  assert.equal(svg.includes('fill="#1a73e8"'), true);
  assert.equal(svg.includes('Sumbu: Hari'), true);
  assert.equal(svg.includes('class='), false);
});

test('buildStandaloneChartSvg renders explicit stroke/fill for line and area charts', () => {
  const line = buildStandaloneChartSvg(SAMPLE_SPEC, 'line').svg;
  assert.equal(line.includes('stroke="#1a73e8"'), true);
  assert.equal(line.includes('<circle'), true);

  const area = buildStandaloneChartSvg(SAMPLE_SPEC, 'area').svg;
  assert.equal(area.includes('fill-opacity="0.16"'), true);
  assert.equal(area.includes('stroke="#1a73e8"'), true);
});

test('buildStandaloneChartSvg includes full legend and percentage breakdown for donut charts', () => {
  const donut = buildStandaloneChartSvg(SAMPLE_SPEC, 'donut').svg;
  assert.equal(donut.includes('Total Keseluruhan'), true);
  assert.equal(donut.includes('Senin'), true);
  assert.equal(donut.includes('Rabu'), true);
  assert.equal(donut.includes('(') && donut.includes('%)'), true);
  assert.equal(donut.includes('4 segmen data'), true);
});
