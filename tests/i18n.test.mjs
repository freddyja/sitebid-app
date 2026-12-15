import test from 'node:test';
import assert from 'node:assert/strict';
import { ui as enUi, phrases as enPhrases } from '../src/i18n/en.js';
import { ui as esUi, phrases as esPhrases } from '../src/i18n/es.js';
import { ui as ptUi, phrases as ptPhrases } from '../src/i18n/pt.js';
import { getLang, setLang, withDocLang, t } from '../src/i18n/index.js';
import { formatUsd } from '../src/pricing.js';

function money(html) {
  return [...html.matchAll(/\$[\d,]+\.\d{2}/g)].map((m) => m[0]);
}

test('English, Spanish, and Portuguese use the same keys', () => {
  assert.deepEqual(Object.keys(enUi).sort(), Object.keys(esUi).sort());
  assert.deepEqual(Object.keys(enPhrases).sort(), Object.keys(esPhrases).sort());
  assert.deepEqual(Object.keys(enUi).sort(), Object.keys(ptUi).sort());
  assert.deepEqual(Object.keys(enPhrases).sort(), Object.keys(ptPhrases).sort());
  assert.equal(enUi.tagline, 'Quote it on site.');
  assert.equal(esUi.tagline, 'Cotícelo en la obra.');
  assert.equal(ptUi.tagline, 'Orce na obra.');
  assert.equal(esUi['status.Sold'], 'Vendido');
  assert.equal(ptUi['status.Sold'], 'Vendido');
  assert.equal(ptPhrases.Drywall, 'Gesso acartonado');
  assert.equal(ptPhrases['Which upgrades apply? Set quantities.'], 'Quais melhorias se aplicam? Informe as quantidades.');
  assert.equal(ptPhrases['Full name'], 'Nome completo');
  const same = Object.keys(enPhrases).filter((key) => ptPhrases[key] === enPhrases[key]);
  assert.deepEqual(same, []);
});

test('document language does not change the app language', () => {
  setLang('en');
  const seen = withDocLang('es', () => t('tagline'));
  assert.equal(seen, 'Cotícelo en la obra.');
  assert.equal(getLang(), 'en');
  assert.equal(t('tagline'), 'Quote it on site.');
  const back = withDocLang('en', () => t('pdf.grand'));
  assert.equal(back, 'Grand Total');
  assert.equal(getLang(), 'en');
  const pt = withDocLang('pt', () => t('tagline'));
  assert.equal(pt, 'Orce na obra.');
  assert.equal(getLang(), 'en');
});

test('currency strings stay in US dollars', () => {
  setLang('es');
  assert.equal(formatUsd(9714.6), '$9,714.60');
  setLang('en');
});

function stubDom() {
  function el() {
    const node = {
      style: {}, dataset: {}, value: '', textContent: '', innerHTML: '',
      className: '', id: '', checked: false,
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      options: [{ value: 'Draft', textContent: '' }],
      addEventListener() {},
      setAttribute() {},
      appendChild(c) { return c; },
      querySelector() { return el(); },
      querySelectorAll() { return []; },
      getAttribute() { return ''; },
      closest() { return el(); },
      focus() {}, click() {}, remove() {},
    };
    return node;
  }
  globalThis.document = {
    documentElement: { lang: 'en', dataset: {}, setAttribute() {} },
    body: el(),
    getElementById() { return el(); },
    querySelector() { return el(); },
    querySelectorAll() { return []; },
    createElement() { return el(); },
    addEventListener() {},
  };
  globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
  globalThis.window = { addEventListener() {}, location: { href: 'http://127.0.0.1/' }, opener: null, close() {}, print() {} };
  globalThis.alert = () => {};
  globalThis.confirm = () => true;
}

test('invoice and proposal totals match in English and Spanish', async () => {
  stubDom();
  const { documentsForLangTest } = await import('../src/runtime.js');
  const qty = (instanceId, lines) => {
    const map = {};
    for (const [id, q] of Object.entries(lines)) map[`${instanceId}::${id}`] = q;
    return map;
  };
  const state = {
    commissionPct: 10,
    client: { name: 'Ada Martinez', address: '1 Demo St', phone: '813-555-0142', email: 'ada@example.com', date: '2026-12-14', consultant: 'SiteBid' },
    mode: 'client',
    jobStatus: 'Quoted',
    discount: { type: 'percent', value: 10 },
    projectRooms: [
      { instanceId: 'k1', baseType: 'kitchen', label: 'Kitchen', qty: qty('k1', { 'k-design-fee': 1 }), priceOverride: {}, subOverride: {}, custom: [], itemNotes: {} },
      { instanceId: 'b1', baseType: 'bathroom', label: 'Bathroom', qty: qty('b1', { 'b-design-powder': 1, 'b-structural-plans': 1 }), priceOverride: {}, subOverride: {}, custom: [], itemNotes: {} },
    ],
    project: { schedule: [], invoices: [], payments: [], allowanceActuals: {}, changeOrders: [] },
  };
  const invoice = { id: 'inv1', number: 'SB-1001', amount: 3400.11, label: 'Deposit', date: '2026-12-14' };
  setLang('en');
  const docs = documentsForLangTest(state, invoice);
  assert.equal(getLang(), 'en');
  assert.deepEqual(money(docs.enProposal), money(docs.esProposal));
  assert.deepEqual(money(docs.enInvoice), money(docs.esInvoice));
  assert.ok(docs.enProposal.includes('$9,714.60'));
  assert.ok(docs.esProposal.includes('$9,714.60'));
  assert.ok(docs.enInvoice.includes('$9,714.60'));
  assert.ok(docs.esInvoice.includes('$9,714.60'));
  assert.ok(docs.esProposal.includes('Propuesta de proyecto') || docs.esProposal.includes('Inversión total'));
  assert.ok(docs.esInvoice.includes('Factura'));
  assert.ok(!docs.enProposal.includes('Factura'));
});
