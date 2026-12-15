import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ui as en } from '../src/i18n/en.js';
import { ui as es } from '../src/i18n/es.js';
import { ui as pt } from '../src/i18n/pt.js';
import { duplicateAsDraft, screenForOpenedJob, jobFromPast } from '../src/history.js';
import * as Q from '../src/data/questions.js';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const rt = read('../src/runtime.js');
const html = read('../index.html');
const theme = read('../src/theme.css');

/** A job saved by v012 in the middle of the guided questions. */
const OLD_WIZARD_JOB = {
  client: { name: 'Ana Ruiz', address: '9 Palm Rd', phone: '', email: '', date: '', consultant: '' },
  mode: 'client', screen: 'wizard', jobId: 'quote_ana-ruiz_1', jobStatus: 'Draft',
  discount: { type: 'percent', value: 0 }, commissionPct: 10,
  discoveryAnswers: { budget: 2, timeline: 1 }, discoveryStep: 4, discoveryNotes: { budget: 'Flexible' },
  landingSelection: { kitchen: 1 },
  projectRooms: [{ instanceId: 'kitchen-1-ab12c', baseType: 'kitchen', label: 'Kitchen', qty: { 'kitchen-1-ab12c::k-design': 1 }, priceOverride: {}, subOverride: {}, itemNotes: {}, itemInternalNotes: {}, custom: [], wizardAnswers: { size: 1 }, wizardNotes: { size: 'Galley' }, wizardApplied: {} }],
  activeInstanceId: 'kitchen-1-ab12c',
  wiz: { queue: ['kitchen-1-ab12c'], queueIndex: 0, stepIndex: 3, answers: { size: 1 } },
};

test('Guided questions are gone: no wizard, no guided landing, no Redo questions', () => {
  for (const name of ['function renderDiscovery', 'function renderWizard', 'function redoWizardForInstance', 'btnStartWizard', 'btnSkipToList', 'redoBtn', 'discoverySkip', 'editDiscoveryBtn']) {
    assert.ok(!rt.includes(name), name);
  }
  for (const dict of [en, es, pt]) {
    for (const key of ['landing.start', 'landing.skip', 'redoQuestions', 'questionOf', 'skipHint', 'pickRooms', 'continueScope']) assert.equal(dict[key], undefined, key);
  }
  assert.match(rt, /screen:"landing"/);
  assert.ok(!/screen:'discovery'/.test(rt), 'new jobs start on the price list');
});

test('Old jobs saved in the wizard or discovery open on their rooms; empty ones open the price list', () => {
  assert.equal(screenForOpenedJob(OLD_WIZARD_JOB), 'review');
  assert.equal(screenForOpenedJob({ ...OLD_WIZARD_JOB, screen: 'discovery' }), 'review');
  assert.equal(screenForOpenedJob({ ...OLD_WIZARD_JOB, screen: 'landing-add' }), 'review');
  assert.equal(screenForOpenedJob({ ...OLD_WIZARD_JOB, screen: 'discovery', projectRooms: [] }), 'landing');
  assert.equal(screenForOpenedJob({ ...OLD_WIZARD_JOB, screen: 'project' }), 'project');
  assert.equal(screenForOpenedJob({}), 'landing');
  assert.match(rt, /state\.screen = screenForOpenedJob\(state\);/);
  assert.match(rt, /state\.screen==='discovery' \|\| state\.screen==='wizard'/, 'renderAll also redirects old screens');
});

test('Every section is one full dropdown: no Show all / Show less anywhere', () => {
  assert.equal(Q.PHONE_TILE_LIMIT, undefined);
  for (const dict of [en, es, pt]) { assert.equal(dict['landing.showAll'], undefined); assert.equal(dict['landing.showLess'], undefined); }
  assert.ok(!/show-all|has-more/.test(rt));
  assert.ok(!/show-all|has-more/.test(theme));
  assert.match(rt, /btn\.setAttribute\('aria-expanded', open \? 'true' : 'false'\);/);
  assert.match(rt, /btn\.setAttribute\('aria-controls', bodyId\);/);
  assert.match(rt, /card\.querySelector\('\.type-pick'\)\.onclick = \(\)=> addRoomOfType\(pt\.key\);/);
});

test('Save and resume: autosave on every change, reopen the last job, Saved indicator', () => {
  assert.match(rt, /const LAST_JOB_KEY = 'sitebid-last-job';/);
  assert.match(rt, /renderClientPreview\(\);\n  scheduleAutosave\(\);\n\}/);
  assert.match(rt, /document\.addEventListener\('input', \(\)=> scheduleAutosave\(700\), true\);/);
  assert.match(rt, /if\(last && list\.some\(q=> q\.id===last\)\) await openJob\(last\);/);
  assert.match(html, /id="saveState" role="status" aria-live="polite"/);
  // v014: the Revise flow is gone, so neither autosave nor Save job touches revisions.
  assert.ok(!rt.includes('finishRevision'), 'no Revise flow');
});

test('Duplicate makes a new unsigned draft with the same rooms, quantities and client', () => {
  const signed = {
    ...OLD_WIZARD_JOB, screen: 'review', jobStatus: 'Sold', rev: 3,
    revisionLog: [{ rev: 1, reason: 'x' }], revisionOpen: { open: true }, needsResign: true,
    signatures: { proposal: { name: 'Ana', total: 100 } }, sentAt: '2026-12-10T10:00:00Z', nudgedAt: 'x', nudgeDismissed: true,
    project: { schedule: [1], invoices: [1], payments: [{ amount: 500 }] },
  };
  const d = duplicateAsDraft(signed);
  assert.equal(d.jobId, null);
  assert.equal(d.jobStatus, 'Draft');
  // v014: quotes are unsigned; old signature and revision fields are dropped from the copy.
  for (const k of ['signatures', 'sentAt', 'nudgedAt', 'nudgeDismissed', 'revisionOpen', 'project', 'rev', 'revisionLog', 'needsResign']) assert.equal(d[k], undefined, k);
  assert.deepEqual(d.projectRooms, signed.projectRooms);
  assert.deepEqual(d.client, signed.client);
  assert.equal(d.screen, 'review');
  d.projectRooms[0].qty['kitchen-1-ab12c::k-design'] = 9;
  assert.equal(signed.projectRooms[0].qty['kitchen-1-ab12c::k-design'], 1, 'deep copy');
  assert.match(html, /id="btnDuplicate"[^>]*data-i18n="dup.button"/);
  assert.match(rt, /dupBtn\.onclick = \(\)=> duplicateCurrentJob\(\);/);
});

test('From past customer still works', () => {
  const job = jobFromPast({ data: OLD_WIZARD_JOB }, { copyLines: true, today: '12/14/2026' });
  assert.equal(job.client.name, 'Ana Ruiz');
  assert.equal(job.screen, 'review');
  assert.equal(jobFromPast({ data: OLD_WIZARD_JOB }, {}).screen, 'landing');
  assert.match(read('../src/customer-ui.js'), /job\.screen === 'landing'/);
});

test('Header: row 1 logo and flags, row 2 view switch, Business profile and install; Finish profile dot kept', () => {
  const header = html.slice(html.indexOf('<header class="brand">'), html.indexOf('<details class="client-bar"'));
  const row1 = header.slice(0, header.indexOf('<div class="header-tools">'));
  const row2 = header.slice(header.indexOf('<div class="header-tools">'));
  assert.match(row1, /wordmark-lockup/);
  assert.match(row1, /id="langSeg"/);
  assert.ok(!/mode-toggle|btnInstall|btnBusinessProfileTop/.test(row1));
  assert.match(row2, /class="mode-toggle"/);
  assert.match(row2, /id="btnBusinessProfileTop"/);
  assert.match(row2, /id="btnInstall"/);
  assert.match(row2, /id="btnIosGuide"/);
  assert.match(row2, /class="bp-dot" role="img"/);
  assert.match(theme, /\.header-tools \{ display: flex; flex-wrap: wrap;/);
});

test('Totals panel fixes: readable labels, labelled Edit draws, visible Include photos label', () => {
  assert.match(html, /id="btnEditDraws" type="button" data-i18n="draws\.edit">Edit draws</);
  assert.match(theme, /\.summary-bar \.sum-row \.lbl, \.summary-bar \.discount-row \.lbl/);
  assert.match(theme, /\.summary-bar \.room-price-toggle span, \.summary-bar label\.room-price-toggle \{ color: var\(--text\); \}/);
  assert.match(theme, /\.summary-expanded\.open \{ max-height: min\(70vh, calc\(100vh - var\(--sb-top, 200px\) - 96px\)\)/);
});

test('v013 strings exist in EN, ES and PT', () => {
  const keys = ['pick.title', 'pick.addTitle', 'pick.intro', 'pick.add', 'pick.back', 'room.remove', 'install.short', 'profile.short', 'draws.edit', 'save.saved', 'save.saving', 'dup.button', 'dup.done'];
  for (const k of keys) {
    for (const dict of [en, es, pt]) assert.ok(dict[k] && dict[k].trim(), k);
    assert.notEqual(en[k], es[k], 'es ' + k);
  }
  assert.deepEqual(Object.keys(en).sort(), Object.keys(pt).sort());
});

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|mjs|html|css|json|webmanifest)$/.test(name)) out.push(p);
  }
  return out;
}
test('Guard: no fictional 555-01xx phone numbers, tel: demo links or demo company names in the app or the build', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const files = [...walk(join(root, 'src')), join(root, 'index.html'), ...walk(join(root, 'public'))];
  if (existsSync(join(root, 'dist'))) files.push(...walk(join(root, 'dist')));
  const bad = [];
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    if (/\b\d{3}\D{0,3}555\D{0,3}01\d\d\b/.test(s) || /tel:\+?1?\d{3}555/.test(s) || /SiteBid Remodeling|Demo Parkway|SB-0000142/.test(s)) bad.push(f.slice(root.length));
  }
  assert.deepEqual(bad, []);
});

const squash = (x) => x.replace(/\s+/g, ' ');
test('Phone header stays one compact row: short profile label, icon-only install with a spoken name', () => {
  assert.ok(html.includes('class="bp-label-short" data-i18n="profile.short"'));
  assert.ok(/id="btnInstall"[^>]*data-i18n-aria="install.button"/.test(html));
  const m = theme.indexOf('@media (max-width: 520px)');
  assert.ok(m > 0 && theme.indexOf('.bp-label-short { display: inline; }', m) > m);
  assert.ok(theme.includes('.header-install { width: 44px;'));
});

test('Leaving a job never asks about unsaved changes first: autosave runs before All jobs and New job', () => {
  const r = squash(rt);
  assert.ok(r.includes("document.getElementById('btnLoad').onclick = async ()=>{ await runAutosave();"));
  assert.ok(r.includes("document.getElementById('btnNew').onclick = async ()=>{ await runAutosave();"));
  assert.ok(r.includes('async function jobsNewHandler(){ await runAutosave();'));
});
