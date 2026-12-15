import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchesCustomer, searchJobs, jobFromPast, normalize } from '../src/history.js';
import { existsSync } from 'node:fs';
import { markSent } from '../src/sent.js';
import { ui as en } from '../src/i18n/en.js';
import { ui as es } from '../src/i18n/es.js';
import { ui as pt } from '../src/i18n/pt.js';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const past = {
  id: 'quote_jose_1', savedAt: '2026-12-01T00:00:00.000Z',
  data: {
    jobId: 'quote_jose_1',
    client: { name: 'José Álvarez', address: '12 Calle Sol, Miami', phone: '(305) 555-0142', email: 'jose@example.com', date: '11/20/2026', consultant: 'Freddy' },
    signatures: { proposal: { name: 'José', at: '2026-12-02T00:00:00.000Z' } },
    rev: 2, revisionLog: [{ rev: 1 }, { rev: 2 }], needsResign: true, sentAt: '2026-12-01T00:00:00.000Z', nudgedAt: 'x',
    projectRooms: [{ instanceId: 'r5', type: 'kitchen', label: 'Kitchen', qty: { 'r5::a': 2, 'r5::custom::0': 1 }, priceOverride: { 'r5::a': 450 }, custom: [{ name: 'Extra', price: 50 }], photos: ['p1'] }],
    photos: ['p1'],
  },
};

test('History: search matches name, phone and address, ignoring case and accents', () => {
  assert.equal(normalize('José ÁLVAREZ'), 'jose alvarez');
  assert.ok(matchesCustomer('jose', past.data.client));
  assert.ok(matchesCustomer('ALVAREZ', past.data.client));
  assert.ok(matchesCustomer('calle sol', past.data.client));
  assert.ok(matchesCustomer('5550142', past.data.client));
  assert.ok(matchesCustomer('305-555', past.data.client));
  assert.ok(!matchesCustomer('garcia', past.data.client));
});

test('History: fuzzy matching allows one typo, and results are newest first', () => {
  assert.ok(matchesCustomer('alverez', past.data.client), 'one-letter typo');
  const older = { id: 'a', savedAt: '2026-11-01T00:00:00.000Z', data: { client: { name: 'Jose Older', phone: '', address: '' } } };
  const other = { id: 'c', savedAt: '2026-12-05T00:00:00.000Z', data: { client: { name: 'Mary Smith', phone: '', address: '' } } };
  const found = searchJobs([older, past, other], 'jos');
  assert.deepEqual(found.map((j) => j.id), ['quote_jose_1', 'a']);
  assert.equal(searchJobs([older, past, other], '').length, 3);
});

test('History: picking a customer fills client details; new job is fresh, unsigned, no photos, today', () => {
  const job = jobFromPast(past, { copyLines: false, today: '12/14/2026' });
  assert.deepEqual([job.client.name, job.client.address, job.client.phone, job.client.email], ['José Álvarez', '12 Calle Sol, Miami', '(305) 555-0142', 'jose@example.com']);
  assert.equal(job.client.date, '12/14/2026');
  assert.equal(job.jobId, null, 'fresh id is assigned on first save');
  assert.equal(job.signatures, undefined);
  // v014: no revision fields on new jobs (the Revise flow is removed).
  assert.equal(job.rev, undefined);
  assert.equal(job.revisionLog, undefined);
  assert.equal(job.photos, undefined);
  assert.equal(job.sentAt, undefined);
  assert.equal(job.nudgedAt, undefined);
  assert.deepEqual(job.projectRooms, []);
  assert.equal(past.data.jobId, 'quote_jose_1', 'the past job is not changed');
});

test('History: "Copy line items" copies rooms with new instance ids and remapped line keys', () => {
  const job = jobFromPast(past, { copyLines: true, today: '12/14/2026' });
  assert.equal(job.projectRooms.length, 1);
  const room = job.projectRooms[0];
  assert.notEqual(room.instanceId, 'r5');
  assert.equal(room.qty[room.instanceId + '::a'], 2);
  assert.equal(room.priceOverride[room.instanceId + '::a'], 450);
  assert.equal(room.qty['r5::a'], undefined);
  assert.equal(room.photos, undefined);
  assert.equal(job.signatures, undefined);
  assert.equal(job.screen, 'review');
  assert.match(read('../src/customer-ui.js'), /id="pastCopy"/);
});

test('History: the picker is wired on a new quote, uses saved device jobs, and strings exist in EN, ES, PT', () => {
  const ui = read('../src/customer-ui.js');
  assert.match(ui, /isNewQuote\(job\) && \(job\.screen === 'discovery' \|\| job\.screen === 'landing'\)/);
  assert.match(ui, /storageGet\('quote-index'\)/);
  assert.match(read('../src/main.js'), /import '\.\/customer-ui\.js';/);
  for (const dict of [en, es, pt]) for (const k of ['past.button', 'past.title', 'past.search', 'past.copy', 'past.none', 'past.empty', 'past.use']) assert.ok(dict[k], k);
});

const H = 3600000;
test('v014: the signature nudge is removed (replaces the v010 nudge-due test)', () => {
  assert.equal(existsSync(new URL('../src/nudge.js', import.meta.url)), false);
});

test('Mark as sent records sentAt; Send, email, text and Share do not (v011)', () => {
  const job = {};
  markSent(job, '2026-12-13T00:00:00.000Z');
  assert.equal(job.sentAt, '2026-12-13T00:00:00.000Z');
  const f = read('../src/features-ui.js');
  assert.equal((f.match(/markSent\(job\);/g) || []).length, 1, 'only the Mark as sent handler stamps sentAt');
  assert.match(f, /id="btnMarkSent"/);
  assert.doesNotMatch(read('../src/runtime.js'), /markSent/);
});

test('v014: no nudge banner, button, dismiss or list badge, and no nudge strings (replaces the v010 nudge wiring test)', () => {
  const ui = read('../src/customer-ui.js');
  assert.doesNotMatch(ui, /nudgeBanner|nudgedAt =|nudgeDismissed = true|nudge-badge/);
  assert.match(read('../src/runtime.js'), /card\.dataset\.jobId = job\.id;/);
  for (const dict of [en, es, pt]) assert.deepEqual(Object.keys(dict).filter((k) => k.startsWith('nudge.')), []);
});
