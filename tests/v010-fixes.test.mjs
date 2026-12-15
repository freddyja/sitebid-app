import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

test('v010: backup treats a missing quote-index as no saved jobs', () => {
  const src = read('../src/features-ui.js');
  assert.match(src, /storageGet\('quote-index'\)\.catch\(\(\) => null\)/);
  assert.match(read('../src/storage.js'), /throw new Error\('not found: ' \+ key\)/);
});

test('v010: the photo input is cleared after each pick so the same file can be chosen again', () => {
  const src = read('../src/features-ui.js');
  const start = src.indexOf('photoInput.onchange = async () => {');
  const body = src.slice(start, start + 400);
  const clear = body.indexOf("photoInput.value = '';");
  const early = body.indexOf('if (!file || !pendingPhoto) return;');
  assert.ok(clear > 0 && early > 0 && clear < early, 'input.value is reset before any early return');
});

test('v010: line quantity buttons are wired and typed as buttons', () => {
  const src = read('../src/runtime.js');
  // v014: quotes stay unsigned, so the signed-job lock (blockEdit) is gone from the quantity buttons.
  assert.match(src, /plus\.onclick=\(\)=>\{ inst\.qty\[k\]=\(inst\.qty\[k\]\|\|0\)\+1; renderAll\(\); \}/);
  assert.match(src, /minus\.onclick=\(\)=>\{ inst\.qty\[k\]=Math\.max\(0,\(inst\.qty\[k\]\|\|0\)-1\); renderAll\(\); \}/);
  assert.doesNotMatch(src, /blockEdit/);
});

test('v010: Line photo is an aria-hidden camera icon with a translated aria-label', () => {
  const src = read('../src/runtime.js');
  assert.match(src, /cam\.setAttribute\('aria-label', t\('photo\.line'\)\)/);
  assert.match(src, /<svg class="cam-icon"[^>]*aria-hidden="true"/);
  assert.match(src, /fill="currentColor"/);
  assert.ok(!/cam\.textContent=t\('photo\.line'\)/.test(src));
  for (const [f, label] of [['en', 'Line photo'], ['es', 'Foto de la partida'], ['pt', 'Foto do item']]) {
    assert.ok(read('../src/i18n/' + f + '.js').includes('"photo.line": "' + label + '"'), f);
  }
});

test('v010: phone rows can shrink and wrap instead of being clipped by .group', () => {
  const theme = read('../src/theme.css');
  const block = theme.slice(theme.indexOf('keep line rows inside their group'));
  assert.match(block, /@media \(max-width: 640px\)/);
  assert.match(block, /\.item-row > \* \{ min-width: 0; \}/);
  assert.match(block, /overflow-wrap: anywhere/);
  assert.match(block, /\.qty-wrap \{ flex-wrap: wrap;/);
  assert.ok(!/body\s*\{[^}]*overflow-x:\s*hidden/.test(theme), 'no overflow hiding on body');
});

test('v014: version strings say v014', () => {
  assert.match(read('../index.html'), /id="appVersion">v014</);
  assert.match(read('../src/chrome.js'), /id="aboutBuild">v014</);
  assert.match(read('../public/sw.js'), /const CACHE = 'sitebid-v014'/);
  assert.match(read('../vite.config.js'), /version: 'v014'/);
});
