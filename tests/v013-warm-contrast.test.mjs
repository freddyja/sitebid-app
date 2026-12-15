import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';

function lin(c) { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }
function rel(hex) {
  const h = hex.replace('#', '');
  return 0.2126 * lin(parseInt(h.slice(0, 2), 16)) + 0.7152 * lin(parseInt(h.slice(2, 4), 16)) + 0.0722 * lin(parseInt(h.slice(4, 6), 16));
}
function contrast(a, b) { const A = rel(a), B = rel(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); }

const css = fs.readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8');
const rootBlock = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
function token(name) {
  const m = rootBlock.match(new RegExp(name + ':\\s*(#[0-9A-Fa-f]{6})'));
  assert.ok(m, 'token ' + name + ' is a hex color in :root');
  return m[1].toUpperCase();
}
const val = (x) => (x.startsWith('--') ? token(x) : x);
const TEXT = 4.5;
const UI = 3;

/** Every palette pair the app uses: [where, foreground, background, minimum]. */
export const PAIRS = [
  ['Body text on page', '--text', '--bg', TEXT],
  ['Body text on cards, sheets, setup card, profile form, Send sheet', '--text', '--surface', TEXT],
  ['Secondary text on page', '--text-secondary', '--bg', TEXT],
  ['Secondary text on cards and sheets', '--text-secondary', '--surface', TEXT],
  ['Header text and tagline on sand header', '--header-text', '--header-bg', TEXT],
  ['Header secondary text (Field quotes, Project details)', '--header-sub', '--header-bg', TEXT],
  ['Wordmark "Site" on header', '--wm-site', '--header-bg', TEXT],
  ['Wordmark "Bid" on header', '--wm-bid', '--header-bg', TEXT],
  ['Inactive flag and view-switch text on toggle track', '--header-text', '--header-toggle-bg', TEXT],
  ['Active flag / Client view: white on terracotta', '--on-accent', '--accent', TEXT],
  ['Business profile and Install buttons', '--header-control-text', '--header-control-bg', TEXT],
  ['"Set up" tag and Finish profile dot on button (text)', '--on-accent', '--accent', TEXT],
  ['Totals panel: grand total amount', '--total-text', '--total-bg', TEXT],
  ['Totals panel: "Project grand total" label and caret', '--total-sub', '--total-bg', TEXT],
  ['Totals panel: room rows, Labor, Materials, Subtotal, Discount, Grand total, Draw rows', '--text', '--total-bg', TEXT],
  ['Totals panel: Draw schedule title and Edit draws button', '--primary', '--total-bg', TEXT],
  ['Include photos / Show room prices label on its box', '--text', '--bg', TEXT],
  ['Accordion section header name', '--text', '--surface', TEXT],
  ['Accordion section total', '--primary', '--surface', TEXT],
  ['Accent buttons (Share, Save, Generate proposal): white on terracotta', '--on-accent', '--accent', TEXT],
  ['Primary buttons: white on brown', '--on-primary', '--primary', TEXT],
  ['Secondary buttons: brown on warm white', '--primary', '--sec-bg', TEXT],
  ['Links on cards', '--link', '--surface', TEXT],
  ['Links on page', '--link', '--bg', TEXT],
  ['Update banner', '--banner-text', '--banner-bg', TEXT],
  ['Saved indicator / success text on success tint', '--success', '--success-bg', TEXT],
  ['Success text on cards', '--success', '--surface', TEXT],
  ['Warning text on warning tint (lock note, invoice reminder)', '--warning', '--warning-bg', TEXT],
  ['Body text on warning tint (nudge, invoice reminder link)', '--text', '--warning-bg', TEXT],
  ['Danger text on cards', '--danger', '--surface', TEXT],
  ['Draft chip', '--chip-draft-text', '--chip-draft-bg', TEXT],
  ['Input, checkbox and select borders on cards (UI)', '--control-border', '--surface', UI],
  ['Input, checkbox and select borders on page (UI)', '--control-border', '--bg', UI],
  ['Header toggle / button outlines on sand header (UI)', '--header-toggle-line', '--header-bg', UI],
  ['Header toggle outline on its track (UI)', '--header-toggle-line', '--header-toggle-bg', UI],
  ['Secondary button outline on page (UI)', '--primary', '--bg', UI],
  ['Totals panel top edge on page (UI)', '--total-border', '--bg', UI],
  ['Header bottom edge vs page (UI)', '--header-line', '--bg', UI],
  ['Focus ring on cards (UI)', '--focus', '--surface', UI],
  ['Focus ring on header (UI)', '--focus', '--header-bg', UI],
];

test('v013 Warm palette: every text pair is AA (4.5:1) and every UI border is 3:1', () => {
  const rows = PAIRS.map(([name, fg, bg, min]) => {
    const ratio = contrast(val(fg), val(bg));
    return { name, fg: val(fg), bg: val(bg), ratio: Math.round(ratio * 100) / 100, min, pass: ratio + 0.001 >= min };
  });
  fs.mkdirSync('/tmp/sitebid-contrast', { recursive: true });
  fs.writeFileSync('/tmp/sitebid-contrast/table-v013.json', JSON.stringify(rows, null, 2));
  assert.deepEqual(rows.filter((r) => !r.pass), [], JSON.stringify(rows.filter((r) => !r.pass), null, 2));
});

test('v013: light only, so phone dark modes cannot invert the palette', () => {
  assert.match(rootBlock, /color-scheme: light;/);
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta name="color-scheme" content="light">/);
  assert.ok(!/prefers-color-scheme:\s*dark/.test(css), 'no dark-scheme overrides in theme.css');
  const base = fs.readFileSync(new URL('../src/base.css', import.meta.url), 'utf8');
  assert.ok(!/prefers-color-scheme:\s*dark/.test(base), 'no dark-scheme overrides in base.css');
});
