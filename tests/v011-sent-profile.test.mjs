import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

// In-memory localStorage for the profile tests.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};

const { markSent, undoSent, formatSentAt } = await import('../src/sent.js');
const company = await import('../src/company.js');
const { buildBackup } = await import('../src/backup.js');
const { ui: en } = await import('../src/i18n/en.js');
const { ui: es } = await import('../src/i18n/es.js');
const { ui: pt } = await import('../src/i18n/pt.js');

const FIXTURE = { legalName: 'Fixture Builders LLC', brand: 'Fixture', phone: '(305) 010-2000', street: '5 Test Ave', city: 'Miami', state: 'FL', zip: '33101', email: 'office@fixture.example', website: 'fixture.example', license: 'Lic. # FIX-1' };
const H = 3600000;

/* ---------- Mark as sent ---------- */

test('Mark as sent: stamps sentAt once and tapping again does not move it', () => {
  const job = {};
  markSent(job, '2026-12-14T21:41:00.000Z');
  markSent(job, '2026-12-14T23:00:00.000Z');
  assert.equal(job.sentAt, '2026-12-14T21:41:00.000Z');
});

test('Mark as sent: Undo clears the stamp and any old reminder fields, and marking again stamps a new time', () => {
  const job = { sentAt: '2026-12-10T00:00:00.000Z', nudgedAt: '2026-12-12T00:00:00.000Z', nudgeDismissed: true };
  undoSent(job);
  assert.equal(job.sentAt, undefined);
  assert.equal(job.nudgedAt, undefined);
  assert.equal(job.nudgeDismissed, undefined);
  markSent(job, '2026-12-14T21:41:00.000Z');
  assert.equal(job.sentAt, '2026-12-14T21:41:00.000Z');
});

test('Mark as sent: v014 has no signature nudge, so marking as sent starts no reminder', () => {
  // Replaces the v011 test 'the 24-hour nudge clock starts at the Mark as sent time'.
  const job = {};
  markSent(job, '2026-12-14T21:41:00.000Z');
  assert.deepEqual(Object.keys(job), ['sentAt']);
  assert.doesNotMatch(read('../src/customer-ui.js'), /nudgeDue|nudgeBanner|nudge-badge/);
});

test('Mark as sent: send sheet has the button and Undo, saves unsaved quotes, shows the sent state and list chip', () => {
  const f = read('../src/features-ui.js');
  assert.equal((f.match(/\$\{sentControlsHtml\(job\)\}/g) || []).length, 2, 'both send sheets');
  assert.match(f, /id="sentUndo"/);
  assert.match(f, /if \(window\.__sitebidSave\) await window\.__sitebidSave\(true\);/);
  assert.doesNotMatch(f, /window\.__sitebidSave && job\.jobId/);
  assert.match(read('../src/runtime.js'), /const id = state\.jobId \|\| \('quote_'/);
  const c = read('../src/customer-ui.js');
  assert.match(c, /sentStateJob/);
  assert.match(c, /sent-chip/);
});

test('Mark as sent: sent time format and EN, ES, PT strings', () => {
  assert.match(formatSentAt('2026-12-14T21:41:00', 'en'), /Dec 14, 9:41\sPM/);
  for (const dict of [en, es, pt]) for (const k of ['sent.mark', 'sent.state', 'sent.undo', 'sent.chip']) assert.ok(dict[k], k);
  assert.equal(en['sent.state'], 'Sent {when}');
});

/* ---------- Business profile ---------- */

test('Profile: fresh device has an empty profile', () => {
  store.clear();
  const p = company.readProfile();
  assert.ok(company.PROFILE_FIELDS.every((k) => p[k] === ''));
  assert.equal(company.profileIsEmpty(p), true);
});

test('Profile: save and load round trip in the sitebid-settings object', () => {
  store.clear();
  store.set('sitebid-settings', JSON.stringify({ taxRate: 7 }));
  company.writeProfile({ ...FIXTURE, legalName: '  Fixture Builders LLC  ' });
  const saved = JSON.parse(store.get('sitebid-settings'));
  assert.equal(saved.taxRate, 7, 'other settings kept');
  assert.equal(saved.businessProfile.legalName, 'Fixture Builders LLC');
  assert.deepEqual(company.readProfile(), FIXTURE);
  assert.equal(company.COMPANY.address, '5 Test Ave, Miami, FL 33101');
  assert.equal(company.COMPANY.payableTo, 'Fixture Builders LLC');
});

test('Profile: backup round trip carries the profile', () => {
  store.clear();
  company.writeProfile(FIXTURE);
  const backup = JSON.parse(JSON.stringify(buildBackup({ settings: JSON.parse(store.get('sitebid-settings')) })));
  store.clear();
  assert.equal(company.readProfile().legalName, '');
  store.set('sitebid-settings', JSON.stringify(backup.settings));
  assert.deepEqual(company.readProfile(), FIXTURE);
  assert.match(read('../src/features-ui.js'), /if \(backup\.settings\) localStorage\.setItem\(SETTINGS_KEY, JSON\.stringify\(backup\.settings\)\)/);
});

test('Profile: every output reads the profile', () => {
  store.clear();
  company.writeProfile(FIXTURE);
  const sub = company.contactSubHtml();
  for (const v of ['Fixture Builders LLC', '5 Test Ave, Miami, FL 33101', '(305) 010-2000', 'office@fixture.example', 'fixture.example', 'Lic. # FIX-1']) assert.ok(sub.includes(v), v);
  assert.ok(company.altInfoHtml().includes('Fixture Builders LLC'));
  assert.equal(company.scheduleFootHtml(), 'Fixture Builders LLC · (305) 010-2000 · fixture.example');
  assert.ok(company.termsLineHtml().includes('Fixture Builders LLC'));
  assert.ok(company.termsLineHtml().includes('(305) 010-2000'));
  const rt = read('../src/runtime.js');
  assert.equal((rt.match(/altInfoHtml\(\)/g) || []).length, 2);
  assert.equal((rt.match(/scheduleFootHtml\(\)/g) || []).length, 2);
  assert.match(rt, /termsLineHtml\(\)/);
  assert.ok((rt.match(/contactSubHtml\(\)/g) || []).length >= 4);
  assert.match(read('../src/chrome.js'), /telHref\(COMPANY\.phone\)/);
});

test('Profile: tap-to-call link building', () => {
  assert.equal(company.telHref('3050102000'), 'tel:+13050102000');
  assert.equal(company.telHref('13050102000'), 'tel:+13050102000');
  assert.equal(company.telHref('(305) 010-2000'), 'tel:+13050102000');
  assert.equal(company.telHref('+1 305.010.2000'), 'tel:+13050102000');
  assert.equal(company.telHref(''), '');
  assert.equal(company.telHref('   '), '');
  assert.doesNotMatch(read('../src/chrome.js'), /tel:\+1\d/);
});

test('Profile: empty state has no placeholders, no stray separators and no "call ." text', () => {
  store.clear();
  company.refreshCompany();
  assert.equal(company.contactSubHtml(), '');
  assert.equal(company.altInfoHtml(), '');
  assert.equal(company.scheduleFootHtml(), '');
  const terms = company.termsLineHtml();
  assert.doesNotMatch(terms, /call\s*\./i);
  assert.doesNotMatch(terms, /·/);
  const chrome = read('../src/chrome.js');
  assert.match(chrome, /profile\.setup/);
  assert.match(chrome, /no-phone/);
});

test('Profile: light validation only hints and never blocks saving; screen fields and EN, ES, PT strings', () => {
  assert.equal(company.phoneHint('abc'), 'profile.phoneHint');
  assert.equal(company.phoneHint('(305) 010-2000'), '');
  assert.equal(company.emailHint('nope'), 'profile.emailHint');
  store.clear();
  assert.equal(company.writeProfile({ phone: 'abc', email: 'nope' }).phone, 'abc');
  const ui = read('../src/profile-ui.js');
  for (const k of company.PROFILE_FIELDS) assert.ok(ui.includes(k + ':'), k);
  assert.match(read('../index.html'), /settings-row/);
  const keys = ['profile.button', 'profile.title', 'profile.legalName', 'profile.brand', 'profile.phone', 'profile.street', 'profile.city', 'profile.state', 'profile.zip', 'profile.email', 'profile.website', 'profile.license', 'profile.save', 'profile.setup'];
  for (const dict of [en, es, pt]) for (const k of keys) assert.ok(dict[k], k);
});

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|mjs|html|css|json|webmanifest)$/.test(name)) out.push(p);
  }
  return out;
}

test('Guard: no hard-coded 813-555-0142 (any format) or demo company name outside test fixtures', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const files = [...walk(join(root, 'src')), join(root, 'index.html'), ...walk(join(root, 'public'))];
  const bad = [];
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    if (/813\D{0,3}555\D{0,3}0142/.test(s) || /SiteBid Remodeling/.test(s) || /SB-0000142/.test(s) || /Demo Parkway/.test(s)) bad.push(f.slice(root.length));
  }
  assert.deepEqual(bad, []);
});
