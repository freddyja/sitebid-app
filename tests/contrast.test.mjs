import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';

function lin(c) {
  const x = c / 255;
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}
function rel(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
export function contrast(a, b) {
  const L1 = rel(a);
  const L2 = rel(b);
  const hi = Math.max(L1, L2);
  const lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

const standard = [
  ['text on background', '#111827', '#F4F6F8', 4.5],
  ['text on surface', '#111827', '#FFFFFF', 4.5],
  ['secondary text on background', '#4B5563', '#F4F6F8', 4.5],
  ['secondary text on surface', '#4B5563', '#FFFFFF', 4.5],
  ['white on primary button', '#FFFFFF', '#1F2F4A', 4.5],
  ['white on teal CTA', '#FFFFFF', '#0F766E', 4.5],
  ['navy text on white secondary', '#1F2F4A', '#FFFFFF', 4.5],
  ['Site wordmark on white', '#1F2F4A', '#FFFFFF', 4.5],
  ['Bid wordmark on white', '#0F766E', '#FFFFFF', 4.5],
  ['white on totals navy', '#FFFFFF', '#1F2F4A', 4.5],
  ['success on white', '#15803D', '#FFFFFF', 3],
  ['warning on white', '#B45309', '#FFFFFF', 3],
  ['danger on white', '#B91C1C', '#FFFFFF', 4.5],
  ['draft chip', '#111827', '#E5E7EB', 4.5],
  ['quoted chip', '#115E59', '#CCFBF1', 4.5],
  ['sold chip white on green', '#FFFFFF', '#15803D', 4.5],
  ['in production chip', '#FFFFFF', '#1F2F4A', 4.5],
  ['warranty chip', '#9A3412', '#FEF3C7', 4.5],
  ['not sold chip', '#FFFFFF', '#B91C1C', 4.5],
];

const sunlight = [
  ['black text on white', '#000000', '#FFFFFF', 7],
  ['white on midnight button', '#FFFFFF', '#0B1A30', 7],
  ['dark teal on white', '#00534D', '#FFFFFF', 7],
  ['Bid wordmark dark teal on white', '#00534D', '#FFFFFF', 4.5],
  ['danger on white', '#8B0000', '#FFFFFF', 7],
  ['focus not required as text', '#0050FF', '#FFFFFF', 3],
];

test('standard theme meets WCAG AA', () => {
  const rows = standard.map(([name, fg, bg, min]) => {
    const ratio = contrast(fg, bg);
    return { name, fg, bg, ratio: Math.round(ratio * 100) / 100, min, pass: ratio + 0.001 >= min };
  });
  const fail = rows.filter((r) => !r.pass);
  assert.deepEqual(fail, [], JSON.stringify(rows, null, 2));
  fs.mkdirSync('/tmp/sitebid-contrast', { recursive: true });
  fs.writeFileSync('/tmp/sitebid-contrast/table.json', JSON.stringify({ standard: rows, sunlight: sunlight.map(([name, fg, bg, min]) => {
    const ratio = contrast(fg, bg);
    return { name, fg, bg, ratio: Math.round(ratio * 100) / 100, min, pass: ratio + 0.001 >= min };
  }) }, null, 2));
});

test('high contrast text meets AAA where required', () => {
  const rows = sunlight.map(([name, fg, bg, min]) => ({ name, ratio: contrast(fg, bg), min }));
  for (const row of rows) assert.ok(row.ratio + 0.001 >= row.min, `${row.name} ${row.ratio.toFixed(2)} < ${row.min}`);
});
