import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCanvasFromMarkdown } from './canvas-parser';

test('parseCanvasFromMarkdown extracts chart canvas block and strips fence from markdown', () => {
  const input = [
    'Berikut ringkasan performa penjualan per wilayah.',
    '',
    '```ilham-canvas',
    JSON.stringify({
      kind: 'chart',
      title: 'Pendapatan per Wilayah',
      summary: 'Jakarta memimpin kontribusi omzet Q1.',
      chart: {
        title: 'Pendapatan Wilayah',
        chartType: 'bar',
        unit: 'Jt Rp',
        data: [
          { label: 'Jakarta', value: 420 },
          { label: 'Surabaya', value: 310 },
        ],
      },
    }),
    '```',
  ].join('\n');

  const parsed = parseCanvasFromMarkdown(input);
  assert.equal(parsed.displayMarkdown, 'Berikut ringkasan performa penjualan per wilayah.');
  assert.ok(parsed.canvas);
  assert.equal(parsed.canvas.kind, 'chart');
  assert.equal(parsed.canvas.chart?.data.length, 2);
  assert.equal(parsed.canvas.chart?.chartType, 'bar');
});

test('parseCanvasFromMarkdown returns clean markdown when no canvas block exists', () => {
  const parsed = parseCanvasFromMarkdown('Halo, ada yang bisa dibantu?');
  assert.equal(parsed.displayMarkdown, 'Halo, ada yang bisa dibantu?');
  assert.equal(parsed.canvas, undefined);
});
