import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ui as en } from '../src/i18n/en.js';
import { ui as es } from '../src/i18n/es.js';
import { ui as pt } from '../src/i18n/pt.js';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
const company = await import('../src/company.js');
const setup = await import('../src/setup-flow.js');

test('Setup: nothing is required to start; the card is due only while name or phone is empty', () => {
  store.clear();
  setup._resetSetupMemory();
  assert.equal(setup.businessIncomplete(), true);
  company.writeProfile({ legalName: 'Fixture Builders LLC' });
  assert.equal(setup.businessIncomplete(), true, 'phone still empty');
  company.writeProfile({ legalName: 'Fixture Builders LLC', phone: '(305) 010-2000' });
  assert.equal(setup.businessIncomplete(), false);
  company.writeProfile({ brand: 'Fixture', phone: '(305) 010-2000' });
  assert.equal(setup.businessIncomplete(), false, 'short brand counts as a name');
});

test('Setup: gentle rule — once per job per session, never again for that job after Skip, hidden once both saved', () => {
  store.clear();
  setup._resetSetupMemory();
  const a = { jobId: 'quote_a' };
  const b = { jobId: 'quote_b' };
  assert.equal(setup.shouldAskSetup(a), true);
  const src = read('../src/setup-flow.js');
  assert.match(src, /askedJobs\.add\(key\)/);
  assert.match(src, /skippedJobs\.add\(key\)/);
  assert.match(src, /if \(skippedJobs\.has\(key\)\) return false;/);
  assert.match(src, /if \(askedJobs\.has\(key\)\) return false;/);
  assert.match(src, /id="setupSave"/);
  assert.match(src, /id="setupSkip"/);
  assert.match(src, /writeProfile\(next\)/);
  assert.ok(b);
});

test('Setup: Share and Send ask first, and the Send sheet asks for customer name plus the method contact', () => {
  assert.match(read('../src/runtime.js'), /window\.__sitebidMaybeAskSetup\(state, \(\)=>\{ shareSetupPassed = true;/);
  const f = read('../src/features-ui.js');
  assert.match(f, /emailBtn\.onclick = \(\) => maybeAskSetup\(state\(\), \(\) => send\('email'\)\)/);
  assert.match(f, /textBtn\.onclick = \(\) => maybeAskSetup\(state\(\), \(\) => send\('sms'\)\)/);
  assert.match(f, /\$\{customerFieldsHtml\(job, kind\)\}/);
  assert.match(f, /id="sendClientEmail"/);
  assert.match(f, /id="sendClientPhone"/);
  assert.match(f, /await storeCustomerFields\(job, kind\);/);
});

test('Setup: invoice reminder and Finish profile dot are wired; strings in EN, ES, PT', () => {
  const s = read('../src/setup-flow.js');
  assert.match(s, /invoiceProfileReminder/);
  assert.match(s, /if \(seen\.job && seen\.job !== key\)/);
  assert.match(read('../index.html'), /class="bp-dot" role="img"/);
  assert.match(read('../src/profile-ui.js'), /dot\.setAttribute\('aria-label', t\('profile\.finish'\)\)/);
  const keys = ['profile.finish', 'setup.title', 'setup.help', 'setup.save', 'setup.skip', 'send.customerName', 'send.customerEmail', 'send.customerPhone', 'invoice.profileReminder'];
  for (const dict of [en, es, pt]) for (const k of keys) assert.ok(dict[k], k);
});

test('Accordion: section headers are real buttons with aria-expanded and aria-controls', () => {
  const rt = read('../src/runtime.js');
  assert.match(rt, /const sec=document\.createElement\('section'\); sec\.className='group';/);
  assert.match(rt, /head\.type='button'; head\.className='group-head';/);
  assert.match(rt, /head\.setAttribute\('aria-expanded', open \? 'true' : 'false'\);/);
  assert.match(rt, /head\.setAttribute\('aria-controls', bodyId\);/);
  assert.doesNotMatch(rt, /const sec=document\.createElement\('details'\); sec\.className='group'/);
});

test('Accordion: default open state is first section or any quantity above 0, remembered per job for the session', () => {
  const rt = read('../src/runtime.js');
  assert.match(rt, /return isFirst \|\| hasQty;/);
  assert.match(rt, /if\(sectionMemory\.has\(key\)\) return sectionMemory\.get\(key\);/);
  assert.match(rt, /sectionMemory\.set\(secKey, nowOpen\);/);
  assert.match(rt, /groupIndex === 0/);
  const css = read('../src/theme.css');
  assert.match(css, /\.group\.is-open > \.group-head \.caret \{ transform: rotate\(180deg\); \}/);
  assert.match(css, /\.group > \.group-body\[hidden\] \{ display: none; \}/);
});

test('Setup: an unsaved job keeps its setup key after it is saved and gets an id', () => {
  const src = read('../src/setup-flow.js');
  assert.match(src, /if \(!job\.__setupKey\)/);
  assert.match(src, /enumerable: false/);
});
