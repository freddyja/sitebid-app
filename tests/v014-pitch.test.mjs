import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { CATALOG } from '../src/data/catalog.js';
import * as P from '../src/pricing.js';
import { TRADES, categoryForGroup, inferCategoryFromName, tradeForSectionLine, isMixedSection, tradeSlug } from '../src/trades.js';
import { buildPitch, pitchLines, tradeForCustomLine, setLineNote } from '../src/pitch.js';
import { renderPitchScreen, resetPitchView, showPitchTrade, showPitchPreview, tradePrompt, problemCount } from '../src/pitch-ui.js';
import { duplicateAsDraft, screenForOpenedJob, modeForOpenedJob, jobFromPast, LEGACY_SIGNATURE_FIELDS } from '../src/history.js';
import { ui as en } from '../src/i18n/en.js';
import { ui as es } from '../src/i18n/es.js';
import { ui as pt } from '../src/i18n/pt.js';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const dicts = { en, es, pt };
const tr = (lang) => (k) => (k in dicts[lang] ? dicts[lang][k] : k);

function room(id, baseType, label, qty, extra = {}) {
  const q = {};
  for (const [k, v] of Object.entries(qty)) q[id + '::' + k] = v;
  return Object.assign({ instanceId: id, baseType, label, qty: q, priceOverride: {}, subOverride: {}, itemNotes: {}, itemInternalNotes: {}, custom: [] }, extra);
}
function sampleJob() {
  const kitchen = room('k1', 'kitchen', 'Kitchen', { 'k-wire-interior': 1, 'k-move-plumbing-int': 1, 'k-drywall-100': 20, 'k-microwave': 1, 'k-paint-small': 0 });
  kitchen.itemNotes['k1::k-wire-interior'] = 'Kitchen circuit trips when the microwave runs.';
  kitchen.itemInternalNotes['k1::k-wire-interior'] = 'SECRET-INTERNAL-NOTE sub is Joe';
  kitchen.subOverride['k1::k-wire-interior'] = 123.45;
  const bath = room('b1', 'bathroom', 'Bathroom', { 'b-wire-interior': 2, 'b-toilet-connect': 1 });
  bath.itemNotes['b1::b-toilet-connect'] = 'Toilet shutoff valve leaks.';
  return { mode: 'pitch', screen: 'review', jobId: 'quote_test_1', client: { name: 'Ana' }, discount: { type: 'percent', value: 0 }, commissionPct: 10, projectRooms: [kitchen, bath] };
}

/* ---------- trades ---------- */

test('v014 trades: the budget list order, and the v013 group mapping is unchanged', () => {
  assert.deepEqual(TRADES, ['Design & Permitting','Demo & Prep','Framing & Structural','Drywall','Concrete','Plumbing','Electrical','HVAC','Cabinetry & Countertops','Tile & Flooring','Painting & Finishes','Other']);
  assert.equal(categoryForGroup('Electrical & Fixtures'), 'Electrical');
  assert.equal(categoryForGroup('Plumbing & Fixtures'), 'Plumbing');
  assert.equal(categoryForGroup('Countertops & Backsplash'), 'Cabinetry & Countertops');
  assert.equal(categoryForGroup('Appliances'), 'Other');
  assert.equal(inferCategoryFromName('Install/replace GFI outlet'), 'Electrical');
  const rt = read('../src/runtime.js');
  assert.match(rt, /import \{ categoryForGroup, inferCategoryFromName \} from '\.\/trades\.js';/);
  assert.doesNotMatch(rt, /^function categoryForGroup/m);
});

test('v014 trades: single-trade sections place by section; mixed sections use the name guess', () => {
  assert.equal(tradeForSectionLine('Electrical & Fixtures', 'Run wiring — interior walls', 'Kitchen Remodel'), 'Electrical');
  assert.equal(isMixedSection('Framing, Drywall, Mechanical & Doors'), true);
  assert.equal(tradeForSectionLine('Framing, Drywall, Mechanical & Doors', 'Drywall repair (under 100 SF)', 'Kitchen Remodel'), 'Drywall');
  assert.equal(isMixedSection('Accessories, Trim Out & Close Out'), true);
  assert.equal(tradeForSectionLine('Accessories, Trim Out & Close Out', 'Connect new toilet w/ new shutoff valve', 'Bathroom'), 'Plumbing');
  assert.equal(tradeForSectionLine('Framing, Drywall, Mechanical & Doors', 'Install new A/C register', 'Kitchen Remodel'), 'HVAC');
  for (const [key, r] of Object.entries(CATALOG)) for (const g of r.groups) for (const it of g.items) {
    assert.ok(TRADES.includes(tradeForSectionLine(g.name, it.name, r.title)), key + ' ' + it.id);
  }
});

test('v014 trades: custom lines use saved category, then the price-list section, then the name guess', () => {
  const inst = { instanceId: 'c1', baseType: 'custom', custom: [] };
  assert.equal(tradeForCustomLine(CATALOG, inst, { name: 'Anything', cat: 'HVAC' }), 'HVAC');
  assert.equal(tradeForCustomLine(CATALOG, inst, { name: 'Run wiring — interior walls', fromList: 'k-wire-interior' }), 'Electrical');
  assert.equal(tradeForCustomLine(CATALOG, inst, { name: 'Install faucet' }), 'Plumbing');
  const kit = { instanceId: 'k9', baseType: 'kitchen', custom: [] };
  assert.equal(tradeForCustomLine(CATALOG, kit, { name: 'Odd extra', group: 'Electrical & Fixtures' }), 'Electrical');
});

/* ---------- pitch data ---------- */

test('v014 pitch: trades with selected work only, problem counts, same item in two rooms appears twice', () => {
  const p = buildPitch(sampleJob(), CATALOG);
  const byTrade = Object.fromEntries(p.trades.map((t) => [t.trade, t]));
  assert.deepEqual(p.trades.map((t) => t.trade), ['Drywall', 'Plumbing', 'Electrical', 'Other']);
  assert.equal(byTrade.Electrical.count, 2);
  assert.deepEqual(byTrade.Electrical.lines.map((l) => l.room), ['Kitchen', 'Bathroom']);
  assert.deepEqual(byTrade.Electrical.lines.map((l) => l.name), ['Run wiring — interior walls', 'Run wiring — interior walls']);
  assert.equal(byTrade.Plumbing.count, 2);
  assert.ok(!p.trades.some((t) => t.trade === 'Painting & Finishes'), 'quantity 0 is not selected');
  assert.ok(p.trades.every((t) => t.count === t.lines.length && t.count > 0));
});

test('v014 pitch: line prices are the quoted (locked) client prices and the total matches the quote subtotal', () => {
  const job = sampleJob();
  const p = buildPitch(job, CATALOG);
  for (const l of p.lines) {
    const inst = job.projectRooms.find((r) => r.instanceId === l.instanceId);
    const it = CATALOG[inst.baseType].groups.flatMap((g) => g.items).find((x) => inst.instanceId + '::' + x.id === l.key);
    assert.equal(l.price, P.getEffectivePrice(job, inst, it, l.key, l.qty));
    assert.equal(l.total, l.price * l.qty);
  }
  const T = P.projectTotals(job, CATALOG);
  assert.ok(Math.abs(p.total - (T.labor + T.material)) < 0.01, p.total + ' vs ' + (T.labor + T.material));
  for (const t of p.trades) assert.ok(Math.abs(t.subtotal - t.lines.reduce((s, l) => s + l.total, 0)) < 1e-9);
  // a price override saved on the quote (locked price) is what the pitch shows
  job.projectRooms[0].priceOverride['k1::k-wire-interior'] = 700;
  const locked = buildPitch(job, CATALOG).lines.find((l) => l.key === 'k1::k-wire-interior');
  assert.equal(locked.price, P.getEffectivePrice(job, job.projectRooms[0], CATALOG.kitchen.groups.flatMap((g) => g.items).find((x) => x.id === 'k-wire-interior'), 'k1::k-wire-interior', 1));
});

test('v014 pitch: notes are the client-visible line notes; internal notes and sub costs never appear', () => {
  const job = sampleJob();
  const lines = pitchLines(job, CATALOG);
  const wire = lines.find((l) => l.key === 'k1::k-wire-interior');
  assert.equal(wire.note, 'Kitchen circuit trips when the microwave runs.');
  const json = JSON.stringify(lines);
  assert.doesNotMatch(json, /SECRET-INTERNAL-NOTE|123\.45|"sub"|internal/i);
  const inst = job.projectRooms[0];
  assert.equal(setLineNote(inst, 'k1::k-move-plumbing-int', '  Faucet drips at the base.  '), 'Faucet drips at the base.');
  assert.equal(inst.itemNotes['k1::k-move-plumbing-int'], 'Faucet drips at the base.');
  setLineNote(inst, 'k1::k-move-plumbing-int', '   ');
  assert.equal('k1::k-move-plumbing-int' in inst.itemNotes, false, 'blank note is optional and removed');
});

test('v014 pitch: one translated note prompt per trade, plus trade names, in EN, ES and PT', () => {
  for (const trade of TRADES) {
    const slug = tradeSlug(trade);
    for (const lang of ['en', 'es', 'pt']) {
      assert.ok(dicts[lang]['tradeq.' + slug], lang + ' tradeq.' + slug);
      assert.ok(dicts[lang]['trade.' + slug], lang + ' trade.' + slug);
    }
    assert.notEqual(es['tradeq.' + slug], en['tradeq.' + slug]);
    assert.notEqual(pt['tradeq.' + slug], en['tradeq.' + slug]);
  }
  assert.equal(tradePrompt(tr('es'), 'Plumbing'), '¿Cuál es el problema de plomería?');
  assert.equal(problemCount(tr('en'), 1), '1 problem');
  assert.equal(problemCount(tr('pt'), 3), '3 problemas');
});

/* ---------- pitch screen (rendered HTML through a tiny DOM stub) ---------- */

function stubEl() {
  const el = {
    innerHTML: '', className: '', id: '', dataset: {}, children: [], value: '',
    appendChild(c) { this.children.push(c); return c; },
    querySelector() { return stubEl(); },
    querySelectorAll() { return []; },
    addEventListener() {}, setAttribute() {},
  };
  return el;
}
function renderHtml(job, setup, lang = 'en', extra = {}) {
  globalThis.document = { createElement: () => stubEl() };
  globalThis.window = { scrollTo() {} };
  resetPitchView();
  const main = stubEl();
  const ctxBase = { state: job, catalog: CATALOG, tx: tr(lang), showName: (s) => s, showRoom: (s) => s, fmt: P.formatUsd,
    qtyUnit: (q, u) => q + ' ' + u, totals: P.projectTotals(job, CATALOG), photos: [], includePhotos: false,
    setIncludePhotos() {}, goClientView() {}, share() {}, checkUpdates() {}, rerender() {} };
  renderPitchScreen(main, Object.assign(ctxBase, extra));
  if (setup) { setup(); renderPitchScreen(main, Object.assign(ctxBase, extra)); }
  return main.innerHTML + main.children.map((c) => c.innerHTML).join('');
}

test('v014 pitch screen: trade grid with problem counts, Preview and Check for updates', () => {
  const html = renderHtml(sampleJob());
  assert.match(html, /What needs fixing/);
  assert.match(html, /data-trade="Electrical"[^>]*><span class="trade-name">Electrical<\/span><span class="trade-count">2 problems<\/span>/);
  assert.match(html, /data-trade="Drywall"[^>]*><span class="trade-name">Drywall<\/span><span class="trade-count">1 problem<\/span>/);
  assert.doesNotMatch(html, /Painting &amp; Finishes/);
  assert.match(html, /id="pitchPreviewBtn"/);
  assert.match(html, /id="pitchCheckUpdates"/);
  const esHtml = renderHtml(sampleJob(), null, 'es');
  assert.match(esHtml, /Qué hay que arreglar/);
  assert.match(esHtml, /Electricidad<\/span><span class="trade-count">2 problemas/);
});

test('v014 pitch screen: a trade shows its problems across rooms, each with the trade prompt and the saved note', () => {
  const job = sampleJob();
  const html = renderHtml(job, () => showPitchTrade('Electrical'));
  assert.match(html, /‹ All trades/);
  assert.match(html, /2 problems across rooms/);
  assert.equal((html.match(/class="problem-card"/g) || []).length, 2);
  assert.match(html, /Kitchen · 1 per 10 LF · \$/);
  assert.match(html, /Bathroom · 2 per 10 LF · \$/);
  assert.equal((html.match(/What is the electrical problem\?/g) || []).length, 2);
  assert.match(html, /<textarea class="pitch-note"[^>]*>Kitchen circuit trips when the microwave runs\.<\/textarea>/);
  assert.match(html, /placeholder="Optional"/);
  assert.doesNotMatch(html, /SECRET-INTERNAL-NOTE|123\.45/);
  const ptHtml = renderHtml(job, () => showPitchTrade('Electrical'), 'pt');
  assert.match(ptHtml, /Qual é o problema elétrico\?/);
});

test('v014 pitch preview: grouped by trade with room, quantity and unit, price, quoted note, subtotal and grand total; photos at the end', () => {
  const job = sampleJob();
  const html = renderHtml(job, () => showPitchPreview());
  assert.match(html, /Pitch preview/);
  const order = ['Drywall', 'Plumbing', 'Electrical', 'Other'].map((t) => html.indexOf('data-trade="' + t + '"'));
  assert.ok(order.every((i) => i > 0) && order.every((i, n) => n === 0 || i > order[n - 1]), 'trades in budget order');
  assert.match(html, /<div class="pv-note">“Kitchen circuit trips when the microwave runs\.”<\/div>/);
  assert.match(html, /<div class="pv-note">“Toilet shutoff valve leaks\.”<\/div>/);
  assert.match(html, /Electrical subtotal<\/span><span>\$[\d,]+(\.\d\d)?<\/span>/);
  const p = buildPitch(job, CATALOG);
  assert.match(html, new RegExp('Grand total</span><span>' + P.formatUsd(p.total).replace(/[$.]/g, '\\$&')));
  assert.match(html, /Unsigned quote\. No signature is collected\./);
  assert.match(html, /id="pitchShare"/);
  assert.doesNotMatch(html, /SECRET-INTERNAL-NOTE|123\.45|margin|commission|sub cost/i);
  assert.doesNotMatch(html, /id="pitchPhotos"/);
  const withPhotos = renderHtml(job, () => showPitchPreview(), 'en', { includePhotos: true, photos: [{ dataUrl: 'data:image/png;base64,AAAA', caption: 'Leaky valve' }] });
  assert.ok(withPhotos.indexOf('id="pitchPhotos"') > withPhotos.indexOf('id="pitchGrand"'), 'photos after the totals');
  assert.match(withPhotos, /Leaky valve/);
});

test('v014 pitch preview: discount and tax show when set; empty quote says nothing is selected', () => {
  const job = sampleJob();
  job.discount = { type: 'flat', value: 100 };
  const html = renderHtml(job, () => showPitchPreview());
  assert.match(html, /Work total/);
  assert.match(html, /Discount<\/span><span>-\$100(\.00)?<\/span>/);
  const empty = renderHtml({ projectRooms: [], client: {}, discount: { type: 'percent', value: 0 } });
  assert.match(empty, /No work is selected yet/);
  assert.match(empty, /id="pitchGoClient"/);
});

/* ---------- app wiring ---------- */

test('v014: Pitch sits beside Client view in the header and is translated; Share, Install, flags and updates stay', () => {
  const html = read('../index.html');
  assert.ok(html.indexOf('id="btnPitchMode"') > 0 && html.indexOf('id="btnPitchMode"') < html.indexOf('id="btnClientMode"'));
  assert.match(html, /id="btnInternalMode"/);
  for (const id of ['btnShare', 'btnInstall', 'btnCheckUpdate', 'btnUpdateNow', 'langSeg', 'includePhotos', 'btnPrint', 'btnDuplicate', 'btnEmail', 'btnText']) assert.match(html, new RegExp('id="' + id + '"'), id);
  for (const lang of ['en', 'es', 'pt']) assert.ok(dicts[lang].pitch, lang);
  const rt = read('../src/runtime.js');
  assert.match(rt, /else if\(state\.screen==='review' && state\.mode==='pitch'\)\{ renderPitch\(\); \}/);
  assert.match(rt, /if\(state\.mode==='pitch'\) state\.mode = 'client'; \/\/ v014: a new room opens its price list/);
  const f = read('../src/features-ui.js');
  assert.match(f, /document\.addEventListener\('visibilitychange', \(\) => \{ if \(document\.visibilityState === 'visible'\) checkUpdates\(false\); \}\);/);
  assert.match(f, /checkUpdates\(false\);\n/);
});

test('v014: Client view can add the same note with the trade prompt on selected lines', () => {
  const rt = read('../src/runtime.js');
  assert.match(rt, /if\(!internal && qty>0\) nameCol\.appendChild\(clientNoteButton\(inst, k, it\.name, tradeForItem\(CATALOG, inst, it\.id\), note\)\);/);
  assert.match(rt, /if\(!internal && qty>0\) nameCol\.appendChild\(clientNoteButton\(inst, k, c\.name, tradeForCustomLine\(CATALOG, inst, c\), note\)\);/);
  assert.match(rt, /prompt\(tradePrompt\(t, trade\)/);
});

test('v014: signatures removed entirely: no capture, Sign, Nudge, signed badge or Revise flow', () => {
  assert.equal(existsSync(new URL('../src/signature.js', import.meta.url)), false);
  assert.equal(existsSync(new URL('../src/nudge.js', import.meta.url)), false);
  const html = read('../index.html');
  assert.doesNotMatch(html, /btnSign|btnRevision|signedBadge|sign\.badge/);
  const all = ['../src/runtime.js', '../src/features-ui.js', '../src/customer-ui.js', '../src/pitch-ui.js'].map(read).join('\n');
  assert.doesNotMatch(all, /signPad|signRecord|markSigned|pricesLocked|startRevision|finishRevision|renderRevisionStatus|lockQtyControls|nudgeDue|nudgeBanner|state\.signatures/);
  for (const lang of ['en', 'es', 'pt']) assert.deepEqual(Object.keys(dicts[lang]).filter((k) => /^(sign|rev|nudge)\./.test(k)), [], lang);
  assert.doesNotMatch(read('../src/theme.css'), /signed-badge|nudge-|rev-status|lock-note/);
});

test('v014: an old saved job with a signature loads, is treated as unsigned, and opens on the pitch', () => {
  const old = { ...sampleJob(), mode: 'client', screen: 'review',
    signatures: { proposal: { name: 'Old Client', total: 900, at: '2026-11-01T00:00:00.000Z', image: 'data:image/png;base64,AAAA' } },
    rev: 2, revisionLog: [{ rev: 1 }], needsResign: true, revisionOpen: { open: true }, nudgedAt: 'x' };
  const parsed = JSON.parse(JSON.stringify(old));
  assert.equal(screenForOpenedJob(parsed), 'review');
  assert.equal(modeForOpenedJob(parsed), 'pitch', 'old job with work opens on the pitch');
  assert.equal(modeForOpenedJob({ ...parsed, projectRooms: [] }), 'client');
  assert.equal(modeForOpenedJob({ ...parsed, mode: 'internal' }), 'internal');
  assert.equal(modeForOpenedJob({ ...parsed, appVersion: 'v014', mode: 'client' }), 'client', 'v014 jobs keep their view');
  const p = buildPitch(parsed, CATALOG);
  assert.equal(p.lines.length, 6);
  const d = duplicateAsDraft(parsed);
  for (const k of LEGACY_SIGNATURE_FIELDS) assert.equal(d[k], undefined, k);
  const fresh = jobFromPast({ data: parsed }, { copyLines: true });
  assert.equal(fresh.signatures, undefined);
  const rt = read('../src/runtime.js');
  const open = rt.slice(rt.indexOf('async function openJob'), rt.indexOf('async function duplicateJob'));
  assert.match(open, /state\.mode = modeForOpenedJob\(state\);/);
  assert.doesNotMatch(open, /state\.signatures|migrateRevisions/);
  const proposal = rt.slice(rt.indexOf('function buildProposalBodyHtml'), rt.indexOf('function buildStandaloneProposalHtml'));
  assert.doesNotMatch(proposal, /state\.signatures/);
});

test('v014: guided questions stay removed', () => {
  const rt = read('../src/runtime.js');
  assert.match(rt, /v013: discovery and wizard are gone/);
  assert.doesNotMatch(rt, /function renderDiscovery|function renderWizard/);
});

test('v014: custom-line form labels are translated to Spanish and Portuguese', () => {
  const keys = ['cx.fromList', 'cx.lineItem', 'cx.placeholder', 'cx.unit', 'cx.qty', 'cx.sub', 'cx.price', 'cx.cat', 'cx.pickAuto', 'cx.allowance', 'cx.add', 'cx.added', 'cx.hintCost', 'cx.hintMarkup', 'cx.remove'];
  for (const k of keys) {
    assert.ok(en[k] && es[k] && pt[k], k);
    assert.notEqual(es[k], en[k], 'es ' + k);
    assert.notEqual(pt[k], en[k], 'pt ' + k);
  }
  const rt = read('../src/runtime.js');
  const form = rt.slice(rt.indexOf('function renderCustomAdd'), rt.indexOf('function priceListEntries'));
  for (const k of keys.filter((k) => k !== 'cx.remove')) assert.ok(form.includes("t('" + k + "')"), k);
  assert.doesNotMatch(form, />Line item<|>Unit<|>Qty<|Pick automatically|>Add line</);
});

test('v014: version strings say v014', () => {
  assert.match(read('../index.html'), /id="appVersion">v014</);
  assert.match(read('../public/sw.js'), /sitebid-v014/);
});

/* ---------- contrast for the new pitch colors (WCAG AA) ---------- */
function lum(hex) {
  const c = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('v014: pitch colors meet WCAG AA', () => {
  const theme = read('../src/theme.css');
  for (const [k, v] of [['--header-bg', '#F6E9D5'], ['--bg', '#FBF4E8'], ['--surface', '#FFFDF8'], ['--text', '#2B2118'], ['--accent', '#B8431C']]) assert.match(theme, new RegExp(k + ': ' + v + ';'), k);
  const pairs = [
    ['#2B2118', '#FFFDF8', 4.5], ['#5E4E3E', '#FFFDF8', 4.5], ['#B8431C', '#FFFDF8', 4.5], ['#FFFFFF', '#B8431C', 4.5],
    ['#4A2F1D', '#FFFDF8', 4.5], ['#2B2118', '#F6E9D5', 4.5], ['#2B2118', '#FBF4E8', 4.5], ['#B8431C', '#FBF4E8', 4.5],
    ['#2B2118', '#FFFFFF', 4.5], ['#757575', '#FFFFFF', 4.5], ['#857055', '#FFFFFF', 3], ['#857055', '#FFFDF8', 3], ['#4A2F1D', '#FBF4E8', 4.5],
  ];
  for (const [a, b, need] of pairs) assert.ok(ratio(a, b) >= need, a + ' on ' + b + ' = ' + ratio(a, b).toFixed(2));
});
