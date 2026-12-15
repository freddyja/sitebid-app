import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initLang, getLang, setLang, t } from '../src/i18n/index.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const runtime = readFileSync(new URL('../src/runtime.js', import.meta.url), 'utf8');
const theme = readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8');

function headerHtml() {
  return html.slice(html.indexOf('<header'), html.indexOf('</header>'));
}

test('v009/v010: the language control is in the main header, outside the collapsed Project details bar', () => {
  const header = headerHtml();
  const seg = header.indexOf('id="langSeg"');
  assert.ok(seg > 0, 'language control is inside <header>');
  const detailsStart = header.indexOf('<details');
  assert.ok(detailsStart < 0 || seg < detailsStart, 'language control is before the Project details <details>');
  assert.match(header, /<div class="brand-row">[\s\S]*id="langSeg"[\s\S]*<details class="client-bar"/);
  assert.equal((html.match(/id="langSeg"/g) || []).length, 1, 'exactly one language control');
});

test('v010: the header language control is a 3-button radiogroup with flags, codes, and full-name labels', () => {
  const m = html.match(/<div class="lang-seg" id="langSeg"[\s\S]*?<\/div>/);
  assert.ok(m);
  assert.match(m[0], /role="radiogroup"/);
  assert.match(m[0], /aria-label="Language"/);
  const buttons = [...m[0].matchAll(/<button type="button" class="lang-btn" role="radio" data-lang="(\w+)" aria-checked="(true|false)" aria-label="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.deepEqual(buttons.map((b) => [b[1], b[3]]), [['en', 'English'], ['es', 'Español'], ['pt', 'Português']]);
  assert.deepEqual(buttons.map((b) => b[2]), ['true', 'false', 'false']);
  for (const b of buttons) {
    assert.match(b[4], /<svg class="flag"[^>]*aria-hidden="true"/);
    assert.match(b[4], new RegExp('<span class="lang-code">' + b[1].toUpperCase() + '</span>'));
    assert.ok(!/<img|href=|emoji/.test(b[4]));
  }
  const svgBytes = [...m[0].matchAll(/<svg[\s\S]*?<\/svg>/g)].reduce((n, x) => n + Buffer.byteLength(x[0]), 0);
  assert.ok(svgBytes <= 3072, 'flags total ' + svgBytes + ' bytes');
});

test('v010: arrow keys move between languages and the focus ring is visible', () => {
  assert.match(runtime, /ArrowRight/);
  assert.match(runtime, /ArrowLeft/);
  assert.match(runtime, /e\.key/);
  assert.match(theme, /\.lang-btn:focus-visible \{ outline:/);
});

test('v010: the hidden #appLang select stays in sync, and the choice persists under sitebid-lang and re-renders text', () => {
  assert.equal((html.match(/id="appLang"/g) || []).length, 1);
  assert.match(html, /<select id="appLang" class="visually-hidden"[^>]*aria-hidden="true"/);
  assert.match(runtime, /getElementById\('appLang'\)/);
  assert.match(runtime, /langSel\.addEventListener\('change', \(\) => setLang\(langSel\.value\)\)/);
  assert.match(runtime, /setLang\(b\.dataset\.lang\)/);
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  setLang('pt');
  assert.equal(store.get('sitebid-lang'), 'pt');
  setLang('en');
  store.set('sitebid-lang', 'es');
  initLang(); // simulates a reload
  assert.equal(getLang(), 'es');
  assert.equal(t('tagline'), 'Cotícelo en la obra.');
  setLang('pt');
  assert.equal(t('tagline'), 'Orce na obra.');
  setLang('en');
});
