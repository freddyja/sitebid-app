import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../src/data/catalog.js';
import { projectTotals } from '../src/pricing.js';
import { buildBackup, planRestore, applyRestore } from '../src/backup.js';
import { updateAvailable } from '../src/updates.js';
import { signRecord, pricesLocked, createRevision } from '../src/signature.js';
import { fitSize } from '../src/photos.js';
import { cloudSyncReady, CLOUD_SYNC } from '../src/cloud-sync.js';
import { sendPlan } from '../src/send-client.js';
import { dropBlanketFees } from '../src/data/permit-overlap.js';
import { catalog as plumbing } from '../src/data/scopes/plumbing.js';
import { catalog as electrical } from '../src/data/scopes/electrical.js';

function job(rooms, extra = {}) {
  return {
    commissionPct: 10,
    discount: { type: 'percent', value: 0 },
    projectRooms: rooms,
    ...extra,
  };
}
function room(instanceId, baseType, lines) {
  const qty = {};
  for (const [id, q] of Object.entries(lines)) qty[`${instanceId}::${id}`] = q;
  return { instanceId, baseType, label: baseType, qty, priceOverride: {}, subOverride: {}, custom: [] };
}

test('tax of zero leaves the legacy two-room total unchanged', () => {
  const state = job([
    room('k1', 'kitchen', { 'k-design-fee': 1 }),
    room('b1', 'bathroom', { 'b-design-powder': 1, 'b-structural-plans': 1 }),
  ], { discount: { type: 'percent', value: 10 }, taxRate: 0, taxMode: 'materials' });
  const t = projectTotals(state, CATALOG);
  assert.equal(Math.round(t.grand * 100) / 100, 9714.6);
  assert.equal(t.tax, 0);
  assert.equal(t.amountDue, t.grand);
});

test('materials-only tax uses allowances, and all-lines tax uses the pre-tax total', () => {
  const base = job([
    room('k1', 'kitchen', { 'k-design-fee': 1 }),
    room('b1', 'bathroom', { 'b-structural-plans': 1 }),
  ], { taxRate: 7 });
  const materials = projectTotals({ ...base, taxMode: 'materials' }, CATALOG);
  assert.equal(materials.material, 6000);
  assert.equal(materials.tax, 420);
  assert.equal(materials.amountDue, Math.round((materials.grand + 420) * 100) / 100);
  const all = projectTotals({ ...base, taxMode: 'all' }, CATALOG);
  assert.equal(all.tax, Math.round(all.grand * 0.07 * 100) / 100);
  const none = projectTotals({ ...base, taxMode: 'none', taxRate: 7 }, CATALOG);
  assert.equal(none.tax, 0);
  assert.equal(none.grand, materials.grand);
});

test('backup restore merges by id and does not overwrite without a choice', () => {
  const current = [{ id: 'a', savedAt: '2026-12-01T00:00:00.000Z', data: { client: { name: 'A' }, note: 'device' } }];
  const backup = buildBackup({
    jobs: [
      { id: 'a', savedAt: '2026-12-14T00:00:00.000Z', data: { client: { name: 'A' }, note: 'backup' } },
      { id: 'b', savedAt: '2026-12-14T00:00:00.000Z', data: { client: { name: 'B' } } },
    ],
    settings: { taxRate: 0 },
    photos: [{ id: 'ph1' }],
  });
  assert.equal(backup.backupVersion, 1);
  assert.equal(backup.photos.length, 1);
  const plan = planRestore(current, backup);
  assert.equal(plan.add.length, 1);
  assert.equal(plan.conflicts[0].newer, 'incoming');
  const kept = applyRestore(current, plan, { a: 'current' });
  assert.equal(kept.find((job) => job.id === 'a').data.note, 'device');
  assert.equal(kept.find((job) => job.id === 'b').data.client.name, 'B');
  const taken = applyRestore(current, plan, { a: 'incoming' });
  assert.equal(taken.find((job) => job.id === 'a').data.note, 'backup');
});

test('an update is available only when the build sha differs', () => {
  assert.equal(updateAvailable('abc', { sha: 'abc' }), false);
  assert.equal(updateAvailable('abc', { sha: 'def' }), true);
  assert.equal(updateAvailable('', { sha: 'def' }), false);
  assert.equal(updateAvailable('abc', {}), false);
});

test('a signature locks prices until a revision removes it', () => {
  const state = { signatures: {} };
  assert.equal(pricesLocked(state), false);
  state.signatures.proposal = signRecord({ name: 'Ada', total: 100, at: '2026-12-14T15:00:00.000Z' });
  assert.equal(state.signatures.proposal.name, 'Ada');
  assert.equal(state.signatures.proposal.total, 100);
  assert.equal(pricesLocked(state, 'proposal'), true);
  const revised = createRevision(state, 'proposal');
  assert.equal(pricesLocked(revised, 'proposal'), false);
  assert.equal(pricesLocked(state, 'proposal'), true);
});

test('existing plumbing and electrical prices stay first, and exterior permits suppress the kitchen blanket fees', () => {
  assert.deepEqual(plumbing.groups[0].items.map((item) => item.id), [
    'p-softener', 'p-softener-material', 'p-tank', 'p-tank-material',
    'p-tankless', 'p-tankless-material', 'p-wire-hardwire', 'p-wire-220',
  ]);
  assert.equal(plumbing.groups[0].items[0].cost, 1500);
  assert.equal(plumbing.groups[0].items[2].sub, 1125);
  assert.deepEqual(electrical.groups[0].items.map((item) => item.id), [
    'e-co-detector', 'e-smoke-detector', 'e-surge-whole', 'e-surge-hvac',
    'e-ev-hardwire', 'e-ev-220', 'e-generator',
  ]);
  assert.equal(electrical.groups[0].items[1].cost, 177.78);
  assert.equal(electrical.groups[0].items[1].sub, 80);
  const state = {
    projectRooms: [
      { instanceId: 'k', baseType: 'kitchen', qty: { 'k::k-permit-fees': 1, 'k::k-haul-disposal': 1 }, wizardApplied: { 'k-permit-fees': 1, 'k-haul-disposal': 1 } },
      { instanceId: 'w', baseType: 'windows', qty: { 'w::win-permit': 1 }, wizardApplied: {} },
    ],
  };
  dropBlanketFees(state);
  assert.equal(state.projectRooms[0].qty['k::k-permit-fees'], undefined);
  assert.equal(state.projectRooms[0].qty['k::k-haul-disposal'], undefined);
  const kept = {
    projectRooms: [
      { instanceId: 'k', baseType: 'kitchen', qty: { 'k::k-haul-disposal': 1 }, wizardApplied: {} },
    ],
  };
  dropBlanketFees(kept);
  assert.equal(kept.projectRooms[0].qty['k::k-haul-disposal'], 1);
});

test('photos scale to about 1600px and cloud sync has the public sitebid config and stays off', () => {
  assert.deepEqual(fitSize(3200, 1600), { width: 1600, height: 800 });
  assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 });
  assert.equal(CLOUD_SYNC.enabled, false);
  assert.equal(CLOUD_SYNC.url, 'https://bcktfksytchvmvicyeum.supabase.co');
  assert.ok(CLOUD_SYNC.anonKey.startsWith('sb_publishable_'), 'only the publishable key belongs in source');
  assert.ok(!/service_role|sb_secret_/.test(JSON.stringify(CLOUD_SYNC)));
  assert.equal(cloudSyncReady(), false);
  assert.equal(sendPlan({ canShareFiles: false, email: 'a@b.c', phone: '1' }), 'mailto');
  assert.equal(sendPlan({ canShareFiles: false, email: '', phone: '1' }), 'sms');
});
