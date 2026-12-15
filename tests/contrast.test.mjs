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

const css = fs.readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8');
const rootBlock = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
function token(name) {
  const m = rootBlock.match(new RegExp(name + ':\\s*(#[0-9A-Fa-f]{6})'));
  assert.ok(m, 'token ' + name + ' is a hex color in :root');
  return m[1].toUpperCase();
}

test('v013: Warm contractor key values are in the single :root block (Bold is gone)', () => {
  assert.equal(token('--header-bg'), '#F6E9D5');
  assert.equal(token('--bg'), '#FBF4E8');
  assert.equal(token('--surface'), '#FFFDF8');
  assert.equal(token('--text'), '#2B2118');
  assert.equal(token('--primary'), '#4A2F1D');
  assert.equal(token('--accent'), '#B8431C');
  assert.equal(token('--on-accent'), '#FFFFFF');
  assert.equal(token('--total-bg'), '#FFFDF8');
  assert.equal(token('--total-border'), '#B8431C');
  assert.ok(!/#FF6A13|#06302E|#0B1211/i.test(rootBlock), 'no Bold colors left in :root');
});

test('v010: Sunlight mode is gone and the older greens no longer style status', () => {
  const files = ['../index.html', '../src/theme.css', '../src/chrome.js', '../src/runtime.js', '../src/i18n/en.js', '../src/i18n/es.js', '../src/i18n/pt.js'];
  for (const f of files) {
    const text = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/contrastToggle|data-contrast|sitebid-contrast|"sunlight"|"standardColors"/.test(text), f);
  }
  const theme = css.slice(css.indexOf('older green status colors'));
  assert.ok(theme.includes('var(--success)'), 'status overrides use the success token');
});
